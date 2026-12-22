'use strict';

// The native SSO/proxy follows core-app's SolidInvoice integration. CommonAuth's
// ForwardAuth supplies a fresh audience token on every request, so no entry
// tickets or additional browser session cookies are necessary here.
const http = require('node:http');
const https = require('node:https');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');

const PREFIX = '/solidinvoice';
const hopHeaders = new Set(['host', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-authorization', 'proxy-authenticate', 'te', 'trailer']);

function createGate(options = {}) {
  const upstream = new URL(options.upstream || process.env.SOLIDINVOICE_UPSTREAM || 'http://solidinvoice:8765');
  const issuer = options.issuer || 'http://common.localhost/auth/realms/common';
  const introspection = options.introspection || process.env.KEYCLOAK_INTROSPECTION_URL || 'http://keycloak:8080/auth/realms/common/protocol/openid-connect/token/introspect';
  const clientSecret = options.clientSecret || process.env.SOLIDINVOICE_CLIENT_SECRET || 'solidinvoice-secret';
  const origin = options.origin || process.env.PUBLIC_ORIGIN || 'http://common.localhost';
  const ssoSecret = options.ssoSecret || readFileSync(process.env.COMMON_SSO_SECRET_FILE || '/run/secrets/common_sso_secret', 'utf8').trim();
  if (ssoSecret.length < 32) throw new Error('CommonAuth SSO secret must contain at least 32 characters');
  const sessions = new Map();
  const now = options.now || Date.now;
  const sessionTtl = options.sessionTtl || 30 * 60 * 1000;

  function respond(res, status, error) {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ error }));
  }

  async function authorize(token) {
    const result = await fetch(introspection, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token, client_id: 'solidinvoice', client_secret: clientSecret }),
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
    if (!result.ok) throw new Error('Identity provider unavailable');
    const profile = await result.json();
    const audiences = Array.isArray(profile.aud) ? profile.aud : [profile.aud];
    if (profile.active !== true || profile.iss !== issuer || !audiences.includes('solidinvoice')) {
      throw Object.assign(new Error('A SolidInvoice audience token is required'), { status: 401 });
    }
    if (!profile.sub || !profile.email || profile.email_verified !== true || !profile.preferred_username) {
      throw Object.assign(new Error('A verified CommonAuth account is required'), { status: 403 });
    }
    return profile;
  }

  return http.createServer(async (req, res) => {
    // Require origin-form URLs, not browser-supplied absolute proxy targets.
    if (!req.url.startsWith('/') || req.url.startsWith('//')) return respond(res, 400, 'Invalid request path');
    const url = new URL(req.url, origin);
    if (url.pathname !== PREFIX && !url.pathname.startsWith(`${PREFIX}/`)) return respond(res, 404, 'Not found');
    let path = url.pathname.slice(PREFIX.length) || '/';
    try {
      const token = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '')?.[1];
      if (!token) return respond(res, 401, 'Sign in to CommonAuth first');
      // Validate with Keycloak itself, never trust browser-decoded JWT claims.
      const identity = await authorize(token);
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== origin) {
        return respond(res, 403, 'Invalid origin');
      }
      // Disable native account switching and installer access after bootstrap.
      const decodedPath = decodeURIComponent(path);
      if (/^\/(?:_login_check|api\/login|register|logout|oauth|install|_components\/SystemInstallation)(?:\/|$)/i.test(decodedPath)) {
        return respond(res, 403, 'Use your CommonAuth identity to access SolidInvoice');
      }
      if (path === '/login') path = '/';
      if (url.pathname === PREFIX) {
        res.writeHead(308, { location: `${PREFIX}/${url.search}`, 'cache-control': 'no-store' });
        return res.end();
      }
      for (const [key, session] of sessions) if (session.expires <= now()) sessions.delete(key);
      // Keep native cookies private and isolated by immutable subject AND portal
      // session. Account switches, logout/relogin and browsers never share jars.
      const portalSession = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith('common_session='));
      const sessionKey = createHash('sha256').update(JSON.stringify([identity.sub, portalSession || token])).digest('hex');
      let session = sessions.get(sessionKey);
      if (!session) {
        if (sessions.size >= 1000) return respond(res, 429, 'Too many sessions');
        session = { cookies: new Map(), expires: now() + sessionTtl };
        sessions.set(sessionKey, session);
      }
      session.expires = now() + sessionTtl;
      const headers = {};
      for (const [key, value] of Object.entries(req.headers)) {
        if (!hopHeaders.has(key) && !['authorization', 'cookie', 'forwarded', 'accept-encoding'].includes(key)
          && !key.startsWith('x-forwarded-') && !key.startsWith('x-common-') && !key.startsWith('x-prime-')) headers[key] = value;
      }
      headers.cookie = Array.from(session.cookies, ([key, value]) => `${key}=${value}`).join('; ');
      headers.authorization = `Bearer ${ssoSecret}`;
      headers['x-common-subject'] = identity.sub;
      headers['x-common-email'] = identity.email;
      headers['x-common-username'] = encodeURIComponent(identity.preferred_username);
      headers.host = new URL(origin).host;
      headers['x-forwarded-host'] = new URL(origin).host;
      headers['x-forwarded-proto'] = new URL(origin).protocol.slice(0, -1);
      headers['x-forwarded-prefix'] = PREFIX;
      headers['accept-encoding'] = 'identity';
      const transport = upstream.protocol === 'https:' ? https : http;
      const proxy = transport.request({ hostname: upstream.hostname, port: upstream.port, method: req.method,
        path: `${upstream.pathname.replace(/\/$/, '')}${path}${url.search}`, headers, timeout: 60000 }, (incoming) => {
        const responseHeaders = {};
        for (const [key, value] of Object.entries(incoming.headers)) if (!hopHeaders.has(key)) responseHeaders[key] = value;
        if (responseHeaders.location) {
          const location = new URL(responseHeaders.location, `${origin}${PREFIX}${path}`);
          if ([new URL(origin).host, upstream.host].includes(location.host)) {
            const prefixed = location.pathname === PREFIX || location.pathname.startsWith(`${PREFIX}/`);
            responseHeaders.location = `${prefixed ? '' : PREFIX}${location.pathname}${location.search}${location.hash}`;
          }
        }
        for (const cookie of incoming.headers['set-cookie'] || []) {
          const pair = cookie.split(';', 1)[0];
          const equals = pair.indexOf('=');
          if (equals <= 0) continue;
          const key = pair.slice(0, equals);
          if (/;\s*Max-Age=0(?:;|$)/i.test(cookie)) session.cookies.delete(key);
          else session.cookies.set(key, pair.slice(equals + 1));
        }
        delete responseHeaders['set-cookie'];
        responseHeaders['content-security-policy'] = [...String(responseHeaders['content-security-policy'] || '').split(';').map((part) => part.trim()).filter((part) => part && !/^frame-ancestors\b/i.test(part)), "frame-ancestors 'self'"].join('; ');
        responseHeaders['x-frame-options'] = 'SAMEORIGIN';
        responseHeaders['cache-control'] = 'private, no-store';
        const contentType = String(responseHeaders['content-type'] || '');
        if (/(text\/html|text\/css|javascript)/i.test(contentType) && !responseHeaders['content-encoding']) {
          const chunks = [];
          let bytes = 0;
          incoming.on('data', (chunk) => {
            bytes += chunk.length;
            if (bytes > 20 * 1024 * 1024) incoming.destroy(new Error('Asset too large'));
            else chunks.push(chunk);
          });
          incoming.on('error', () => { if (!res.headersSent) respond(res, 502, 'SolidInvoice response failed'); else res.destroy(); });
          incoming.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8')
              .replace(/((?:src|href|action|poster)\s*=\s*["'])\/(?!\/|solidinvoice(?:\/|["']))/gi, `$1${PREFIX}/`)
              .replace(/(["'])\/(static|build|bundles|images|fonts|css|js)\//g, `$1${PREFIX}/$2/`)
              .replace(/url\(\/(?!\/|solidinvoice\/)/g, `url(${PREFIX}/`);
            delete responseHeaders['content-length'];
            delete responseHeaders.etag;
            res.writeHead(incoming.statusCode, responseHeaders);
            res.end(text);
          });
        } else {
          res.writeHead(incoming.statusCode, responseHeaders);
          incoming.pipe(res);
        }
      });
      proxy.on('timeout', () => proxy.destroy(new Error('timeout')));
      proxy.on('error', () => { if (!res.headersSent) respond(res, 502, 'SolidInvoice is not ready'); else res.destroy(); });
      req.on('aborted', () => proxy.destroy());
      req.pipe(proxy);
    } catch (error) {
      respond(res, error.status || 503, error.status ? error.message : 'Session validation failed. Sign in again or retry.');
    }
  });
}

if (require.main === module) createGate().listen(Number(process.env.PORT || 8080), '0.0.0.0');
module.exports = { createGate, PREFIX };

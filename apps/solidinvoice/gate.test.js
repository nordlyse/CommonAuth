'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { test } = require('node:test');
const { createGate, PREFIX } = require('./gate');

const ORIGIN = 'http://common.localhost';
const ISSUER = `${ORIGIN}/auth/realms/common`;
const SSO_SECRET = 'test-only-sso-secret-at-least-32-characters';
const CLIENT_SECRET = 'test-introspection-client-secret';

function identity(overrides = {}) {
  return {
    active: true,
    iss: ISSUER,
    aud: ['account', 'solidinvoice'],
    sub: 'subject-alice',
    email: 'alice@example.test',
    email_verified: true,
    preferred_username: 'alice',
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
}

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

async function close(server) {
  const closed = new Promise((resolve) => server.close(resolve));
  server.closeAllConnections();
  await closed;
}

// Use actual HTTP on ephemeral loopback ports, not mocked fetch/proxy methods.
async function fixture(t, options = {}) {
  const state = {
    profiles: new Map([['valid-token', identity()]]),
    introspections: [],
    requests: [],
    introspectionStatus: 200,
    invalidIntrospectionJson: false,
    disconnectIntrospection: false,
    respond: (_req, res) => res.end('upstream ok'),
  };
  const introspectionServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = new URLSearchParams(Buffer.concat(chunks).toString());
    state.introspections.push({ method: req.method, headers: req.headers, body });
    if (state.disconnectIntrospection) return req.socket.destroy();
    res.writeHead(state.introspectionStatus, { 'content-type': 'application/json' });
    res.end(state.invalidIntrospectionJson ? 'not JSON' : JSON.stringify(state.profiles.get(body.get('token')) || { active: false }));
  });
  const upstreamServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const recorded = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) };
    state.requests.push(recorded);
    state.respond(recorded, res);
  });
  t.after(() => Promise.all([close(gate), close(upstreamServer), close(introspectionServer)]));
  const introspection = await listen(introspectionServer);
  const upstream = await listen(upstreamServer);
  const gate = createGate({
    upstream: `${upstream}${options.upstreamPath || ''}`,
    introspection,
    issuer: ISSUER,
    origin: ORIGIN,
    ssoSecret: SSO_SECRET,
    clientSecret: CLIENT_SECRET,
    ...options.gate,
  });
  const base = await listen(gate);
  state.upstream = upstream;
  state.request = (path = `${PREFIX}/`, options = {}) => new Promise((resolve, reject) => {
    const headers = { authorization: 'Bearer valid-token', ...options.headers };
    for (const key of Object.keys(headers)) if (headers[key] === undefined) delete headers[key];
    if (options.body !== undefined && headers['content-length'] === undefined) headers['content-length'] = Buffer.byteLength(options.body);
    const req = http.request(base, { path, method: options.method || 'GET', headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        resolve({ status: res.statusCode, headers: res.headers, body, text: body.toString() });
      });
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('Fixture request timed out')));
    req.end(options.body);
  });
  return state;
}

test('requires a bearer token before introspection or upstream access', async (t) => {
  const f = await fixture(t);
  for (const authorization of [undefined, '', 'Basic abc', 'Bearer ']) {
    const response = await f.request(undefined, { headers: { authorization } });
    assert.equal(response.status, 401);
    assert.equal(response.headers['cache-control'], 'no-store');
  }
  assert.equal(f.introspections.length, 0);
  assert.equal(f.requests.length, 0);
});

for (const [name, claims, status] of [
  ['inactive', { active: false }, 401],
  ['expired and inactive', { active: false, exp: 1 }, 401],
  ['wrong audience', { aud: ['account', 'another-app'] }, 401],
  ['missing audience', { aud: undefined }, 401],
  ['wrong issuer', { iss: 'https://untrusted.example/realm' }, 401],
  ['unverified email', { email_verified: false }, 403],
  ['string email verification', { email_verified: 'true' }, 403],
  ['missing subject', { sub: '' }, 403],
  ['missing email', { email: '' }, 403],
  ['missing username', { preferred_username: '' }, 403],
]) {
  test(`rejects ${name} introspection results`, async (t) => {
    const f = await fixture(t);
    f.profiles.set('valid-token', identity(claims));
    const response = await f.request();
    assert.equal(response.status, status);
    assert.equal(f.introspections.length, 1);
    assert.equal(f.requests.length, 0);
  });
}

test('introspection uses confidential client credentials and accepts a string audience', async (t) => {
  const f = await fixture(t);
  f.profiles.set('valid-token', identity({ aud: 'solidinvoice' }));
  assert.equal((await f.request()).status, 200);
  const call = f.introspections[0];
  assert.equal(call.method, 'POST');
  assert.equal(call.headers['content-type'], 'application/x-www-form-urlencoded');
  assert.equal(call.body.get('client_id'), 'solidinvoice');
  assert.equal(call.body.get('client_secret'), CLIENT_SECRET);
  assert.equal(call.body.get('token'), 'valid-token');
});

test('identity-provider errors and invalid JSON fail closed', async (t) => {
  const f = await fixture(t);
  f.introspectionStatus = 503;
  assert.equal((await f.request()).status, 503);
  f.introspectionStatus = 200;
  f.invalidIntrospectionJson = true;
  assert.equal((await f.request()).status, 503);
  f.invalidIntrospectionJson = false;
  f.disconnectIntrospection = true;
  assert.equal((await f.request()).status, 503);
  assert.equal(f.requests.length, 0);
});

test('upstream connection failures return a controlled gateway error', async (t) => {
  const f = await fixture(t);
  f.respond = (_req, res) => res.destroy();
  const response = await f.request();
  assert.equal(response.status, 502);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(JSON.parse(response.text).error, 'SolidInvoice is not ready');
});

test('rejects browser-supplied JWT claims without an active introspection result', async (t) => {
  const f = await fixture(t);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'none', typ: 'JWT' })}.${encode(identity())}.`;
  assert.equal((await f.request(undefined, { headers: { authorization: `Bearer ${token}` } })).status, 401);
  assert.equal(f.introspections[0].body.get('token'), token);
  assert.equal(f.requests.length, 0);
});

test('revalidates every request and rejects a token revoked after successful access', async (t) => {
  const f = await fixture(t);
  const headers = { cookie: 'common_session=browser-a' };
  assert.equal((await f.request(undefined, { headers })).status, 200);
  assert.equal((await f.request(undefined, { headers })).status, 200);
  f.profiles.set('valid-token', { active: false });
  assert.equal((await f.request(undefined, { headers })).status, 401);
  assert.equal(f.introspections.length, 3);
  assert.equal(f.requests.length, 2);
});

test('replaces spoofed identity/proxy headers and never sends browser credentials upstream', async (t) => {
  const f = await fixture(t);
  const response = await f.request(`${PREFIX}/invoices?limit=2`, { headers: {
    cookie: 'common_session=portal-secret; PHPSESSID=attacker-native; arbitrary=secret',
    forwarded: 'host=attacker.test;proto=https',
    'x-forwarded-host': 'attacker.test',
    'x-forwarded-proto': 'https',
    'x-forwarded-prefix': '/attacker',
    'x-forwarded-for': '203.0.113.1',
    'x-common-subject': 'attacker',
    'x-common-email': 'attacker@example.test',
    'x-common-username': 'attacker',
    'x-common-extra': 'untrusted',
    'x-prime-user': 'attacker',
    'accept-encoding': 'gzip, br',
    'accept-language': 'fr-FR,fr;q=0.9,en;q=0.8',
  } });
  assert.equal(response.status, 200);
  const { headers, url } = f.requests[0];
  assert.equal(url, '/invoices?limit=2');
  assert.equal(headers.authorization, `Bearer ${SSO_SECRET}`);
  assert.equal(headers['x-common-subject'], 'subject-alice');
  assert.equal(headers['x-common-email'], 'alice@example.test');
  assert.equal(headers['x-common-username'], 'alice');
  assert.equal(headers.host, 'common.localhost');
  assert.equal(headers['x-forwarded-host'], 'common.localhost');
  assert.equal(headers['x-forwarded-proto'], 'http');
  assert.equal(headers['x-forwarded-prefix'], PREFIX);
  assert.equal(headers.cookie, '');
  assert.equal(headers.forwarded, undefined);
  assert.equal(headers['x-forwarded-for'], undefined);
  assert.equal(headers['x-common-extra'], undefined);
  assert.equal(headers['x-prime-user'], undefined);
  assert.equal(headers['accept-encoding'], 'identity');
  assert.equal(headers['accept-language'], 'fr-FR,fr;q=0.9,en;q=0.8');
});

test('native cookie jars are private and isolated by both subject and portal session', async (t) => {
  const f = await fixture(t);
  let sequence = 0;
  f.respond = (req, res) => {
    if (!req.headers.cookie) res.setHeader('set-cookie', [`NATIVE=session-${++sequence}; Path=/; HttpOnly`, 'CSRF=native-secret; Path=/']);
    res.end('ok');
  };
  f.profiles.set('alice-renewed', identity());
  f.profiles.set('bob', identity({ sub: 'subject-bob', email: 'bob@example.test', preferred_username: 'bob' }));
  const request = (token, session) => f.request(undefined, { headers: { authorization: `Bearer ${token}`, cookie: `common_session=${session}; NATIVE=browser-forgery` } });
  const first = await request('valid-token', 'browser-one');
  assert.equal(first.headers['set-cookie'], undefined);
  await request('valid-token', 'browser-one');
  assert.match(f.requests.at(-1).headers.cookie, /NATIVE=session-1/);
  await request('alice-renewed', 'browser-one');
  assert.match(f.requests.at(-1).headers.cookie, /NATIVE=session-1/);
  await request('valid-token', 'browser-two');
  assert.equal(f.requests.at(-1).headers.cookie, '');
  await request('bob', 'browser-one');
  assert.equal(f.requests.at(-1).headers.cookie, '');
  await request('valid-token', 'browser-one');
  assert.match(f.requests.at(-1).headers.cookie, /NATIVE=session-1/);
  assert.doesNotMatch(f.requests.at(-1).headers.cookie, /browser-forgery|common_session/);
});

test('without a portal cookie native sessions are isolated by token', async (t) => {
  const f = await fixture(t);
  f.profiles.set('second-token', identity());
  f.respond = (_req, res) => { res.setHeader('set-cookie', 'NATIVE=first; Path=/'); res.end('ok'); };
  await f.request();
  await f.request();
  assert.equal(f.requests.at(-1).headers.cookie, 'NATIVE=first');
  await f.request(undefined, { headers: { authorization: 'Bearer second-token' } });
  assert.equal(f.requests.at(-1).headers.cookie, '');
});

test('native cookie deletion and jar expiration are honored', async (t) => {
  let now = 100;
  const f = await fixture(t, { gate: { now: () => now, sessionTtl: 1000 } });
  let cookies = ['NATIVE=first; Path=/', 'OTHER=retained; Path=/'];
  f.respond = (_req, res) => { res.setHeader('set-cookie', cookies); res.end('ok'); };
  await f.request();
  cookies = ['NATIVE=; Max-Age=0; Path=/'];
  await f.request();
  cookies = [];
  await f.request();
  assert.equal(f.requests.at(-1).headers.cookie, 'OTHER=retained');
  now += 1001;
  await f.request();
  assert.equal(f.requests.at(-1).headers.cookie, '');
});

test('unsafe methods require the exact configured origin and preserve valid request bodies', async (t) => {
  const f = await fixture(t);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const origin of [undefined, 'http://attacker.test', `${ORIGIN}.attacker.test`, 'null']) {
      assert.equal((await f.request(`${PREFIX}/invoices`, { method, headers: { origin } })).status, 403);
    }
    const response = await f.request(`${PREFIX}/invoices`, {
      method, headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: '{"amount":123}',
    });
    assert.equal(response.status, 200);
    assert.equal(f.requests.at(-1).method, method);
    assert.equal(f.requests.at(-1).body.toString(), '{"amount":123}');
  }
  assert.equal(f.requests.length, 4);
});

test('safe methods do not require an Origin header', async (t) => {
  const f = await fixture(t);
  for (const method of ['GET', 'HEAD', 'OPTIONS']) {
    assert.equal((await f.request(undefined, { method })).status, 200);
  }
  assert.equal(f.requests.length, 3);
});

test('blocks native authentication, switching and installer endpoints including encoded paths', async (t) => {
  const f = await fixture(t);
  for (const path of ['/_login_check', '/api/login', '/register', '/register/new', '/logout', '/oauth', '/oauth/callback', '/install', '/install/step', '/_components/SystemInstallation', '/INSTALL', '/%69nstall', '/%6Cogout']) {
    assert.equal((await f.request(`${PREFIX}${path}`)).status, 403, path);
  }
  assert.equal(f.requests.length, 0);
  assert.equal((await f.request(`${PREFIX}/login`)).status, 200);
  assert.equal(f.requests.at(-1).url, '/');
});

test('only serves the prefix, rejects absolute-form URLs, and canonicalizes the prefix root', async (t) => {
  const f = await fixture(t);
  for (const path of ['/', '/solidinvoice-other/', '/other/solidinvoice']) {
    assert.equal((await f.request(path)).status, 404);
  }
  for (const path of ['http://attacker.test/solidinvoice/', '//attacker.test/solidinvoice/']) {
    assert.equal((await f.request(path)).status, 400);
  }
  const redirect = await f.request(`${PREFIX}?page=2`);
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.location, `${PREFIX}/?page=2`);
  assert.equal(f.requests.length, 0);
});

test('strips the public prefix and retains an upstream base path and query', async (t) => {
  const f = await fixture(t, { upstreamPath: '/native/' });
  assert.equal((await f.request(`${PREFIX}/invoices/42?download=1&lang=fr`)).status, 200);
  assert.equal(f.requests[0].url, '/native/invoices/42?download=1&lang=fr');
});

test('rewrites local redirects once and leaves external destinations unchanged', async (t) => {
  const f = await fixture(t);
  for (const [location, expected] of [
    ['/invoices?new=1#top', `${PREFIX}/invoices?new=1#top`],
    [`${ORIGIN}/invoices`, `${PREFIX}/invoices`],
    [`${f.upstream}/invoices`, `${PREFIX}/invoices`],
    [`${PREFIX}/invoices`, `${PREFIX}/invoices`],
    [`${ORIGIN}${PREFIX}/invoices`, `${PREFIX}/invoices`],
    ['next?x=1', `${PREFIX}/folder/next?x=1`],
    ['https://external.example/path', 'https://external.example/path'],
  ]) {
    f.respond = (_req, res) => { res.writeHead(302, { location }); res.end(); };
    const response = await f.request(`${PREFIX}/folder/page`);
    assert.equal(response.status, 302);
    assert.equal(response.headers.location, expected, location);
  }
});

test('rewrites HTML asset/form URLs without double prefixing or touching external URLs', async (t) => {
  const f = await fixture(t);
  const input = '<a href="/invoices">x</a><form action=\'/save\'></form><img src="/images/a.png"><video poster="/images/v.png"></video><a href="/solidinvoice/invoices">kept</a><a href="/solidinvoice">root</a><script src="//cdn.example/app.js"></script><a href="https://other.test/">external</a>';
  f.respond = (_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': Buffer.byteLength(input), etag: '"native"', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'x-frame-options': 'DENY' });
    res.end(input);
  };
  const response = await f.request();
  for (const expected of ['href="/solidinvoice/invoices"', "action='/solidinvoice/save'", 'src="/solidinvoice/images/a.png"', 'poster="/solidinvoice/images/v.png"', 'href="/solidinvoice"', 'src="//cdn.example/app.js"', 'href="https://other.test/"']) {
    assert.ok(response.text.includes(expected), expected);
  }
  assert.doesNotMatch(response.text, /solidinvoice\/solidinvoice/);
  assert.equal(response.headers['content-length'], undefined);
  assert.equal(response.headers.etag, undefined);
  assert.equal(response.headers['content-security-policy'], "default-src 'self'; frame-ancestors 'self'");
  assert.equal(response.headers['x-frame-options'], 'SAMEORIGIN');
  assert.equal(response.headers['cache-control'], 'private, no-store');
});

test('rewrites CSS and JavaScript asset paths without double prefixes', async (t) => {
  const f = await fixture(t);
  for (const [type, input, expected] of [
    ['text/css', '.a{background:url(/images/a.png)}.b{src:url(/solidinvoice/fonts/a.woff)}.c{background:url(//cdn.test/a)}', '.a{background:url(/solidinvoice/images/a.png)}.b{src:url(/solidinvoice/fonts/a.woff)}.c{background:url(//cdn.test/a)}'],
    ['application/javascript', 'const a="/build/app.js",b=\'/bundles/vendor.js\',c="/solidinvoice/js/already.js";', 'const a="/solidinvoice/build/app.js",b=\'/solidinvoice/bundles/vendor.js\',c="/solidinvoice/js/already.js";'],
  ]) {
    f.respond = (_req, res) => { res.writeHead(200, { 'content-type': type }); res.end(input); };
    assert.equal((await f.request()).text, expected);
  }
});

test('streams binary responses unchanged with their original length and status', async (t) => {
  const f = await fixture(t);
  const bytes = Buffer.from([0, 255, 128, 1, 2, 10, 13, 60, 47, 105, 109, 103]);
  f.respond = (_req, res) => {
    res.writeHead(206, { 'content-type': 'application/pdf', 'content-length': bytes.length, 'content-range': `bytes 0-${bytes.length - 1}/${bytes.length}`, 'set-cookie': 'NATIVE=hidden; HttpOnly' });
    res.write(bytes.subarray(0, 4));
    setImmediate(() => res.end(bytes.subarray(4)));
  };
  const response = await f.request(`${PREFIX}/invoice.pdf`);
  assert.equal(response.status, 206);
  assert.deepEqual(response.body, bytes);
  assert.equal(Number(response.headers['content-length']), bytes.length);
  assert.equal(response.headers['set-cookie'], undefined);
  assert.equal(response.headers['cache-control'], 'private, no-store');
});

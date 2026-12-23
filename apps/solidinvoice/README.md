# SolidInvoice

[SolidInvoice](https://solidinvoice.co/) is an MIT-licensed invoicing application. CommonAuth pins `solidinvoice/solidinvoice:3.1.4` and serves its native interface at [http://common.localhost/solidinvoice/](http://common.localhost/solidinvoice/). The application is not replaced by a demo page. Each licence stays with the piece it covers. People who use this host are responsible for that use.

## Start and open

Run commands from the repository root:

```bash
docker compose up --build -d
docker compose ps solidinvoice solidinvoice-gate
docker compose logs --tail=100 solidinvoice-init solidinvoice-client solidinvoice solidinvoice-gate
```

Open [http://common.localhost/](http://common.localhost/), sign in as `demo` / `demo` or `admin` / `admin`, and choose **SolidInvoice**. You can also open `/solidinvoice/` while signed in. There is no second application password prompt. The native account email is `demo@common.localhost` or `admin@common.localhost`, and the first name is the portal username, `demo` or `admin`.

On first start:

1. `solidinvoice-init` generates the internal SSO secret and a random installer password in the private `solidinvoice-secrets` named volume. Existing secrets are not overwritten on restart.
2. `solidinvoice-client` registers or updates the Keycloak `solidinvoice` client so existing realms can use the application.
3. The native entrypoint installs the CommonAuth authenticator into the extracted Symfony application, disables native password login, and automatically runs the installer only when the installation marker is absent.
4. The installer writes an SQLite database at `/etc/solidinvoice/solidinvoice.db`, uses the English locale, disables telemetry, and adds an internal bootstrap account at `bootstrap@solidinvoice.invalid`. Its random password is not a portal login credential.
5. The gate waits for the native app's health check and client configuration before serving traffic. The image pull, extraction, installation, and cache clear can make the first start take longer.

`solidinvoice-data` persists the database and installed configuration under `/etc/solidinvoice`. Restarts preserve existing users, companies, configuration, and secrets. Back up both SolidInvoice volumes together. Removing volumes, including with `docker compose down -v`, deletes persistent state and secrets, so do not use it for a routine restart.

## Native SSO and sessions

The integration adapts core-app's native SolidInvoice SSO/proxy pattern to CommonAuth's token exchange:

- Traefik routes `/solidinvoice` through the `common-token` ForwardAuth middleware. The Java token service supplies an exchanged bearer token with the `solidinvoice` audience.
- On **every request**, `gate.js` introspects that token directly with Keycloak. It requires an active token, the expected realm issuer and audience, an immutable subject, a verified email, and a preferred username. It does not trust browser-decoded token claims.
- The gate removes browser-supplied identity, proxy, authorization, and cookie headers before calling the app. It sends the validated identity with an internal shared secret from the private volume.
- `CommonAuthenticator.php` verifies that internal secret on every request. The first request signs the native user in. Later requests keep that native session when the email still matches, so SolidInvoice login listeners do not run again. A session for another email is replaced. The SQLite identity mapping binds a Keycloak subject to an email. Email changes or reuse across subjects require administrative review rather than silent relinking.
- Native SolidInvoice cookies stay in **server-side cookie jars**, isolated by Keycloak subject and CommonAuth portal session. Native `Set-Cookie` headers are not sent to the browser, and browser cookies are not forwarded to the app. Jars expire after 30 minutes of inactivity and are lost when the gate restarts. They are not shared across accounts, browsers, or logout/relogin sessions.

New SSO users are enabled and verified native accounts with a random local password, not a stored CommonAuth password. Provisioning does **not** grant administrator roles or membership in existing billing companies, including for the portal account named `admin`. New users follow SolidInvoice's normal company onboarding flow. The internal bootstrap account is separate from these SSO users. Native password login is disabled, `/login` is redirected internally to the app root, and registration, logout, OAuth, installer, and login-submission paths are blocked by the gate to prevent account switching. Sign out using CommonAuth.

The integration/bootstrap does not add or send invoices, collect payments, or send mail. Those business actions are not part of sign-in or setup. Avoid triggering them during a smoke test.

## Language

The gate forwards the browser's `Accept-Language` header to the native application. In the pinned 3.1.4 image, the native translation directory currently contains only `email.en.yml`, `messages.en.yml`, and `validators.en.yml`. Installation therefore uses `--locale=en`, and the interface falls back to English when the browser requests another language. Forwarding the header does not add translations that the upstream release does not ship.

## Checks

Run the Node tests from the repository root with Node.js 22:

```bash
node --test apps/solidinvoice/*.test.js
```

These are gateway regression checks. For a manual smoke check, wait for the services to be healthy, sign in through the portal, open SolidInvoice, and confirm the native company onboarding page. Check another portal account in a separate browser session to confirm it does not inherit the first account's company access. Do not add or send invoices, collect payments, or send mail as part of this check.

To restart only the native app and gate without removing their volumes:

```bash
docker compose restart solidinvoice solidinvoice-gate
```

## Local-only security limits

This is a local development integration, not a production deployment. It uses HTTP on `common.localhost`, public demo credentials, and a development Keycloak client secret (`solidinvoice-secret`). The native app's port `8765` and gate's port `8080` are internal Docker-network ports, not additional published host ports. Only Traefik should be exposed to the browser.

The internal SSO secret is generated rather than committed, stored with restrictive file permissions, and mounted read-only into the app and gate. The initializer is the only service that writes the secret volume. The Docker network and host remain trust boundaries: containers on the shared network, Docker access, or host compromise must not be treated as untrusted isolation boundaries. The app trusts private-range proxies for forwarded URL handling.

The gate checks the configured origin for unsafe methods, disables native account switching, marks responses private/no-store, and allows framing only from the same origin. These controls do not make this HTTP demo production-ready. Production use requires a separate security review, HTTPS, replacement of demo accounts and development secrets, restricted network access, secure identity lifecycle management, backups, and an upgrade strategy for the native authenticator patch and SQLite data.

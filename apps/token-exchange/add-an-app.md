# Join another application to the shared token

Follow this list so a person who is already signed in on the portal can open a new application without a second password, and so that application uses the same person. The filled Meerkat example is `apps/meerkat/adimlar.md`. The Turkish copy of this list is `apps/token-exchange/yeni-uygulama.md`. The short checklist is `apps/token-exchange/add-an-app-checklist.md`. How the token moves from the portal to an application is in `apps/token-exchange/aciklama.md`.

Order matters. A later step does not work until the one above it is done. Below, `{id}` is the client and button name (`meerkat`), and `{prefix}` is the browser path (`/meerkat`).

The shared token lives in Keycloak. The portal session is the `common_session` cookie, and that cookie is not a JWT. When the button is pressed, token-exchange signs the portal token again for the `{id}` audience. Traefik puts that Bearer value on the application request. Many applications do not treat this Bearer value as the application session. The application builds a local account and a local cookie from `sub`, `preferred_username`, and `email`. Those user fields stay the same from one application to the next. The field that changes per application is `azp`.

The licence must be MIT or Apache-2.0. mdBook on this host is MPL-2.0 and stays because this host serves that application. `KC_HOSTNAME` stays `http://common.localhost/auth`. People who use this host are responsible for that use.

## 1. Identity and address

Pick one `{id}` and one `{prefix}`. They share the same stem: `meerkat` and `/meerkat`.

The application runs on the `common-net` network. It must resolve `common.localhost` through Traefik's network alias. Pointing that name at the host port with `extra_hosts` refuses the connection when Traefik is not listening there.

## 2. Keycloak client

Add a confidential client to the `common` realm. The record belongs in `keycloak/common-realm.json`.

- `clientId`: `{id}`
- Secret: `{id}-secret`
- Standard flow on, direct access grant off
- `fullScopeAllowed`: true
- Redirect URI: the exact address the application returns to from Keycloak. Example: `http://common.localhost{prefix}/api/v1/auth/oidc/callback`
- Web origin: `http://common.localhost`

If the realm was imported earlier, the JSON file alone does not change the running Keycloak. Add the same client to the running realm through the admin API. The master user is `admin` / `admin`, and the server is `http://127.0.0.1:8080/auth`. The credentials do not survive a separate `docker exec` call; both commands belong in one shell.

## 3. Audience list

Add one row to `AudienceCatalog`.

- id: `{id}`
- label: the name shown on the button
- path: `{prefix}/`
- upstream: the container's network name and port, for example `http://{id}:8080`

In `findByRequestPath`, bind requests that start with `{prefix}` to this row. If the application has a second API prefix, such as `/crm-api`, bind that to the same row.

The portal button comes from this list. `GET /session` returns every row as `id`, `label`, and `path`. A button is not written by hand in `home.html`.

On startup, `ExchangePermissionSetup` adds the `exchange-to-{id}` permission for every row. If token-exchange starts while the client is missing from Keycloak, the permission is not added. Add the client first, then restart the token-exchange process. The log must show `Token exchange permission is ready for {id}`.

Restarting token-exchange drops the in-memory portal session. Sign in again at `http://common.localhost/login`.

## 4. Traefik route

Add `!PathPrefix(`{prefix}`)` to the portal router rule. The portal priority is 1, so without this line the request goes to the portal instead of the application.

Add a separate router for the application.

- Rule: `Host(common.localhost) && PathPrefix({prefix})`
- Priority: higher than the portal, for example 50
- Middleware: `common-token@docker`, then `frame@docker`
- Service port: the port the application, or the proxy in front of it, listens on

`common-token` calls `GET /exchange/authorize` and puts the returned Bearer value in the `Authorization` header. With no session the response is 401 and the body is empty. `frame` lets the page appear inside the portal iframe.

## 5. Reflect the same user in the application

One of the two paths is enough. Use the one the application sign-in speaks.

### A. The application sign-in call

Sharkord, CRM, ClearFlask, Alexandrie, and Mentingo use this path. On a button press, `entryUrl` in `home.html` calls the application's sign-in address with the email and display name from the session. The application stores a local cookie or local record. The iframe then opens `{prefix}/`.

The sign-in call differs per application API. What stays common is that a second password form does not open, and the account is the person in the portal session.

### B. The application's Keycloak OIDC round trip

Meerkat uses this path. `entryUrl` opens the iframe directly on the OIDC sign-in, for example `{prefix}/api/v1/auth/oidc/login`. The application sends the browser to Keycloak. While the portal session is still there, Keycloak returns the code to the redirect URI without asking for a password.

The application finds the account in this order:

1. An `oidc_subject` record linked earlier.
2. Otherwise the same email. The application must trust the Keycloak email for this.
3. Otherwise a new account from `preferred_username`. If the portal user is `admin`, the application user is `admin` and the email is `admin@common.localhost`.

The OIDC environment carries at least these values: provider `http://common.localhost/auth/realms/common`, client `{id}`, secret `{id}-secret`, and the redirect URI from step 2. Keep the password form off. Keep `COOKIE_SECURE` off for an http address. If the container starts before Keycloak is ready, discovery fails; start it with `depends_on` after Keycloak is healthy. If it still fails, restart it while Keycloak is up.

## 6. Prefix, cookie, and frame

If the application runs at the root path while the browser is under `{prefix}`, put a proxy in front. Traefik does not strip the prefix. The proxy does.

The proxy does this:

1. Strips the `{prefix}/` prefix and forwards the request to the application.
2. Moves the `Set-Cookie` path under `{prefix}`. Otherwise the state cookie is stored on the root path and the return request does not send it.
3. Rewrites the internal port and the root path inside `Location` to `http://common.localhost{prefix}/`. The application nginx can write the redirect with the port it listens on. `absolute_redirect off` and `port_in_redirect off` keep that port off the public address.
4. Hides `X-Frame-Options: DENY` and `frame-ancestors 'none'`.
5. If the application uses root paths such as `/static` or `/api`, rewrites those addresses in the HTML under `{prefix}` and adds a small script at the start of the page. The script moves the shell address back to the root path, and rewrites remaining root addresses inside `fetch` and `XMLHttpRequest` under `{prefix}`. The upstream `ETag` is not forwarded. Otherwise the browser receives 304 and keeps the old copy of a page whose body changed.

If the application calls `serviceWorker.unregister` on startup, make that call do nothing. The registration it removes is the portal's `prefix-scope.js`. Once that is gone, prefix repair for the other applications stops too.

The proxy can cache the upstream IP at startup. When the application container is replaced, restart the proxy as well. Otherwise the next request returns 502.

## 7. The portal's first address

On every button, `openSystem` first calls `POST /exchange/audiences/{id}`. That warms the token. Then `entryUrl` chooses the iframe address.

If there is no special sign-in, `entryUrl` uses the catalog path `{prefix}/`. No extra function is required.

If the first address is special, add an `{id}` branch inside `entryUrl`.

- Path A: the sign-in call first, then the application's opening path.
- Path B: the OIDC sign-in path. That response is not a document. The service worker must not swallow it.

## 8. Service worker

In `prefix-scope.js`, add `{prefix}` to the `appPrefixes` and `ownedPrefixes` lists.

If the application's router expects `/`, move a shell navigation (`{prefix}/`) back to the root path inside the iframe. Do not do that for real redirects such as the API, CardDAV, or the OIDC callback. Treating those as documents breaks the Keycloak round trip.

Raise the query on the registration address, for example `prefix-scope.js?v=20`. If an old worker is still registered at the same address, the browser does not fetch the new file. Reload the portal page once.

The service worker and the portal page are inside the token-exchange image. When those two files change, rebuild only the token-exchange image. The Mentingo and CRM images stay as they are.

## 9. Start language

The application starts in the browser's local language when that language is one the application includes. Use the first browser language the application can show. If that language is missing, or the application cannot start in it, the application starts in English.

Do not pin the new application to English, or to any other language, while a supported local language is available. If a proxy sits in front, it forwards the browser `Accept-Language` header. A boot script does not write a fixed language when the browser has not chosen one.

## 10. Check

1. Sign in as `admin` / `admin` at `http://common.localhost/login`.
2. The new button is visible. If it is missing, the catalog row or the token-exchange process is stale.
3. The button opens the application without a second password. If a password is requested, the redirect URI, the OIDC address, or the portal session is missing.
4. The application user name is `admin` and the email is `admin@common.localhost`.
5. One page inside the application and one API call return 200. A 404 on root `/api` or `/static` means the prefix script or the service worker did not run.
6. Another application's button still opens. If it does not, the new application removed the portal service worker.
7. The application starts in the browser language when that language is available. Otherwise it starts in English.

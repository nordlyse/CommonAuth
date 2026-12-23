# Shared token checklist

Short list. The detail is in `apps/token-exchange/add-an-app.md`. The Turkish copy is `apps/token-exchange/yeni-uygulama-checklist.md`.

`{id}` is the button and client name (`meerkat`). `{prefix}` is the browser path (`/meerkat`). Keep the order. The licence is MIT or Apache-2.0. mdBook on this host is MPL-2.0. `KC_HOSTNAME` stays as it is. People who use this host are responsible for that use.

## Preparation

- [ ] `{id}` and `{prefix}` share the same stem.
- [ ] The application is on `common-net`. `common.localhost` resolves through the Traefik alias. No `extra_hosts`.

## Keycloak

- [ ] A confidential client `{id}` is in `keycloak/common-realm.json`.
- [ ] Secret `{id}-secret`. Standard flow on, direct access grant off.
- [ ] The redirect URI is the exact address. Web origin is `http://common.localhost`.
- [ ] The same client is also in the running realm. The JSON file alone does not update a realm that already has data.

## Portal token

- [ ] `AudienceCatalog` has a row: id, label, `{prefix}/`, upstream address.
- [ ] `findByRequestPath` binds this prefix, and any second API prefix, to that row.
- [ ] Token-exchange was restarted after the client was added.
- [ ] The log says `Token exchange permission is ready for {id}`.
- [ ] Signed in again at `http://common.localhost/login`. The old session is gone.

## Address

- [ ] The portal rule includes `!PathPrefix({prefix})`.
- [ ] A separate router: `PathPrefix({prefix})`, priority 50, middleware `common-token` then `frame`.

## Same user

Mark one.

- [ ] A: the `home.html` sign-in call stores a local application cookie from the portal email and name. The iframe then opens `{prefix}/`.
- [ ] B: the iframe goes straight to the OIDC sign-in. Keycloak does not ask for a password. The account is stored from `oidc_subject`, otherwise the email, otherwise `preferred_username`.

## Prefix

When the application runs at the root path:

- [ ] The proxy strips `{prefix}/`, moves the cookie path under `{prefix}`, and fixes the port and root path inside `Location`.
- [ ] The frame block is gone. `X-Frame-Options: DENY` is hidden.
- [ ] Root `/static` and `/api` addresses are rewritten under `{prefix}`. The upstream `ETag` is not forwarded.
- [ ] If the application calls `serviceWorker.unregister`, that call does nothing.
- [ ] After the application container is replaced, the proxy is restarted too.

## Page and service worker

- [ ] The button comes from the catalog. No button is written by hand in `home.html`.
- [ ] If the first address is special, an `entryUrl` branch was added. The OIDC callback is not swallowed as a document.
- [ ] `{prefix}` is in both `prefix-scope.js` lists. The registration query was raised (`?v=`).
- [ ] Only the token-exchange image was rebuilt.

## Start language

- [ ] The application starts in the browser language when that language is available. Otherwise it starts in English.
- [ ] A proxy forwards `Accept-Language`. A boot script does not pin a language over an empty choice.

## Last look

- [ ] The button is visible and does not ask for a second password.
- [ ] The person in the application is `admin` / `admin@common.localhost`.
- [ ] One page and one API call return 200.
- [ ] The other application buttons still open.
- [ ] The application starts in the browser language when that language is available. Otherwise it starts in English.

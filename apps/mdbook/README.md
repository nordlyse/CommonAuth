# mdBook

[mdBook](https://github.com/rust-lang/mdBook) builds a book from Markdown files. mdBook is licensed under the Mozilla Public License 2.0. CommonAuth builds a small book with the official mdBook binary and serves those pages at [http://common.localhost/mdbook/](http://common.localhost/mdbook/).

The application has no account form. A signed-in portal session is enough to open it. The portal person is still `admin` or `demo`.

## Start and open

```bash
docker compose up --build -d
docker compose ps mdbook
```

Wait until `mdbook` is healthy. Open [http://common.localhost/](http://common.localhost/), sign in as `demo` / `demo` or `admin` / `admin`, and choose **mdBook**. You can also open `/mdbook/` while signed in. There is no second password prompt. Without a portal session, `/mdbook/` returns 401.

The first image build downloads the official mdBook `0.5.4` binary and builds the book in `apps/mdbook/book`.

## Sign-in

Traefik sends `/mdbook` through `common-token`. Without a portal session the book does not open. mdBook does not keep a login cookie. `mdbook-client` adds the Keycloak `mdbook` client on an existing realm.

The boot script leaves a service worker registration unused so the portal worker can keep repairing prefixes. Root paths stay under `/mdbook`.

## Language

The book and the mdBook reader interface are English. mdBook does not ship translated reader strings. The boot script does not pin a language.

## Licence

mdBook is MPL-2.0. The nginx image that serves the built pages is BSD-2-Clause. Each licence stays with the piece it covers. People who use this host are responsible for that use.

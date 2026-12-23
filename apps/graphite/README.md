# Graphite

[Graphite](https://github.com/GraphiteEditor/Graphite) is a vector and raster graphics editor. The editor software is dual-licensed under MIT or Apache-2.0. CommonAuth serves the official static web build at [http://common.localhost/graphite/](http://common.localhost/graphite/).

The application has no account form. A signed-in portal session is enough to open it. Documents stay in the browser. The portal person is still `admin` or `demo`.

## Start and open

```bash
docker compose up --build -d
docker compose ps graphite
```

Wait until `graphite` is healthy. Open [http://common.localhost/](http://common.localhost/), sign in as `demo` / `demo` or `admin` / `admin`, and choose **Graphite**. You can also open `/graphite/` while signed in. There is no second password prompt. Without a portal session, `/graphite/` returns 401.

The first image build downloads the official static files. The GitHub `latest-stable` release currently has no zip asset, so the build reads the same static editor from `https://editor.graphite.art` and removes the hosted analytics tag.

## Sign-in

Traefik sends `/graphite` through `common-token`. Without a portal session the editor does not open. Graphite does not keep a login cookie. `graphite-client` adds the Keycloak `graphite` client on an existing realm.

Graphite would register a service worker for `/`. The boot script leaves that registration unused so the portal worker can keep repairing prefixes. Root paths such as `/assets` and `/demo-artwork` stay under `/graphite`.

## Language

The editor interface is English. Dates in the About dialog follow the browser locale. The boot script does not pin a language.

## Licence

The editor software is MIT or Apache-2.0. Official Graphite builds also include branding icons. Those icons stay under the Graphite Branding License and are redistributed only as part of the unmodified official editor. Each licence stays with the piece it covers. People who use this host are responsible for that use.

# CommonAuth

CommonAuth lets different applications use the same token.

After a sign-in, that token can still change. A value can be added, a value can be removed, or an existing value can be changed. Those updates stay on the same token, so each application can keep using it.

The browser uses one host, `common.localhost`, the same way core-app keeps its services on one Traefik entry. Keycloak, the sign-in page, and each system are paths on that host. A Java service exchanges the sign-in token for a token aimed at the system you open.

## Stack

- **Traefik 3.0** routes every request on `common.localhost`.
- **Keycloak 26.4.2** holds the realm `common` under `/auth`.
- **token-exchange** in `apps/token-exchange` is the sign-in page and the Java service that swaps tokens.
- **Sharkord**, **CRM**, **ClearFlask**, **Alexandrie**, **Mentingo**, **Meerkat**, **Videocall**, **GlitchTip**, **4ga Boards**, **Doska**, **Poznote**, **Atomic CRM**, **Hoppscotch**, **LibreChat**, **Crumbs**, **SolidInvoice**, **Graphite**, and **mdBook** are the systems behind that host.

## Systems

Open [http://common.localhost](http://common.localhost) and sign in as `demo` / `demo` or `admin` / `admin`. The page lists every system. Choosing one stays on this host and loads that system in the frame. Traefik asks the Java service for a bearer token, and the service exchanges the sign-in token for that system's audience. The frame does not ask for another password.

The machine publishes port `80`. Traefik listens there and forwards each path to the port in the table. Those ports stay on the Docker network. Sharkord also publishes `40000/tcp` and `40000/udp` for voice.

| System | URL | Ports | What it does |
| --- | --- | --- | --- |
| Sign-in page | [http://common.localhost/](http://common.localhost/) | `8080` | One sign-in for every system on this host |
| Keycloak | [http://common.localhost/auth](http://common.localhost/auth) | `8080` | Realm `common`. Console admin is `admin` / `admin` |
| Sharkord | [http://common.localhost/sharkord/](http://common.localhost/sharkord/) | `4991`, `4992`. Host: `40000/tcp`, `40000/udp` | Chat. The same person is signed in |
| CRM | [http://common.localhost/crm/](http://common.localhost/crm/) | `3000`, API `3001` | Comp AI CRM. The same person is signed in. API at `/crm-api` |
| ClearFlask | [http://common.localhost/clearflask/](http://common.localhost/clearflask/) | `9080`, server `8080` | Feedback board. The same person is signed in |
| Alexandrie | [http://common.localhost/alexandrie/](http://common.localhost/alexandrie/) | `8200`, API `8201`, files `9000` | Notes. The same person is signed in. API at `/alexandrie-api`, files at `/alexandrie-files` |
| Mentingo | [http://common.localhost/mentingo/](http://common.localhost/mentingo/) | `8080`, API `3000` | Learning app. The same person is signed in. API at `/mentingo-api` |
| Meerkat | [http://common.localhost/meerkat/](http://common.localhost/meerkat/) | `8080` | CRM. Keycloak OIDC signs in that same person and keeps a Meerkat session |
| Videocall | [http://common.localhost/videocall/](http://common.localhost/videocall/) | `80`, API `8081`, media `8080` | Meetings. Keycloak OIDC signs in that same person. API at `/videocall-api`. The people list shows who is online, and a double-click starts a two-person meeting |
| GlitchTip | [http://common.localhost/glitchtip/](http://common.localhost/glitchtip/) | `8000` | Error tracking. Keycloak OIDC signs in that same person. The profile name is the portal username, `admin` or `demo` |
| 4ga Boards | [http://common.localhost/4gaboards/](http://common.localhost/4gaboards/) | `1337` | Kanban boards. Keycloak OIDC signs in that same person. The account username is the portal username, `admin` or `demo` |
| Doska | [http://common.localhost/doska/](http://common.localhost/doska/) | `80`, API `3000` | Kanban boards. Keycloak OIDC signs in that same person. The account username is the portal username, `admin` or `demo` |
| Poznote | [http://common.localhost/poznote/](http://common.localhost/poznote/) | `80` | Notes. Keycloak OIDC signs in that same person. The account username is the portal username, `admin` or `demo` |
| Atomic CRM | [http://common.localhost/atomiccrm/](http://common.localhost/atomiccrm/) | `80`, auth `9999`, API `3000` | Contacts and deals. The same person is signed in. The account name is the portal username, `admin` or `demo`. API at `/atomiccrm-api` |
| Hoppscotch | [http://common.localhost/hoppscotch/](http://common.localhost/hoppscotch/) | `80` | API client. The same person is signed in. The account name is the portal username, `admin` or `demo`. API at `/hoppscotch/backend` |
| LibreChat | [http://common.localhost/librechat/](http://common.localhost/librechat/) | `3080` | Chat. Keycloak OpenID signs in that same person. The account name is the portal username, `admin` or `demo` |
| Crumbs | [http://common.localhost/crumbs/](http://common.localhost/crumbs/) | `3000` | Notes. Keycloak OIDC signs in that same person. The account name is the portal username, `admin` or `demo` |
| SolidInvoice | [http://common.localhost/solidinvoice/](http://common.localhost/solidinvoice/) | Gate `8080`, app `8765` | Invoicing. Native SSO signs in that same person. The account email is `admin@common.localhost` or `demo@common.localhost`, and the first name is the portal username. A new account follows company onboarding and does not see another person's companies |
| Graphite | [http://common.localhost/graphite/](http://common.localhost/graphite/) | `8080` | Graphics editor. The portal session opens it. Graphite has no account form. Documents stay in the browser. Setup notes are in `apps/graphite/README.md` |
| mdBook | [http://common.localhost/mdbook/](http://common.localhost/mdbook/) | `8080` | Markdown book. The portal session opens it. mdBook has no account form. Setup notes are in `apps/mdbook/README.md` |

Meerkat, Videocall, GlitchTip, 4ga Boards, Doska, Poznote, Hoppscotch, LibreChat, and Crumbs keep a session cookie of that system after sign-in. SolidInvoice keeps its native session cookies on the server, not in the browser, and checks the CommonAuth identity on every request. Its [setup notes](apps/solidinvoice/README.md) explain the integration. Graphite has no application account. The portal session is what opens it, and its [setup notes](apps/graphite/README.md) describe that. mdBook also has no application account. The portal session is what opens it, and its [setup notes](apps/mdbook/README.md) describe that. The steps for another system are in `apps/token-exchange/add-an-app.md`.

Each system starts in the browser language when that system includes the language. If the language is missing, or the system cannot start in it, the system starts in English. SolidInvoice `3.1.4` ships English translations only, so it starts in English. Graphite ships an English interface, so it starts in English. Dates in its About dialog follow the browser locale. mdBook ships an English reader interface, so it starts in English.

A signed-in caller can ask the Java service to call another system with the exchanged token:

```http
POST /exchange/forward
Content-Type: application/json

{"audience":"mentingo","method":"GET","path":"/health"}
```

The path has to start with `/` and stay inside that system.

## Run

Port `80` must be free. Another stack on `app.localhost` can keep running; this one uses `common.localhost`.

```bash
docker compose up --build
```

The first run builds the token exchange service, CRM, Mentingo, Atomic CRM, Graphite, and mdBook. Mentingo and Atomic CRM compile from their upstream repositories and take a long time. The Graphite image downloads the official static editor. Wait for Graphite to become healthy before opening `/graphite/`. The mdBook image downloads the official mdBook binary and builds the book. Wait for mdBook to become healthy before opening `/mdbook/`. The first LibreChat start also pulls its image and takes a long time. The first Crumbs start pulls its image. SolidInvoice pulls the pinned `3.1.4` image, generates private persistent secrets, and automatically installs SQLite on its first start. Wait for the native app to become healthy before opening `/solidinvoice/`. Its data and secrets survive container restarts in named volumes.

Sharkord also publishes `40000/tcp` and `40000/udp` for voice.

## Licences

Each application on this host is MIT or Apache-2.0, except mdBook. Each licence stays with the piece it covers. People who use this host are responsible for that use.

| Application | Licence |
| --- | --- |
| Sharkord | MIT |
| CRM | MIT |
| ClearFlask | Apache-2.0 |
| Alexandrie | MIT |
| Mentingo | MIT |
| Meerkat | MIT |
| Videocall | Apache-2.0 |
| GlitchTip | MIT |
| 4ga Boards | MIT |
| Doska | MIT |
| Poznote | MIT |
| Atomic CRM | MIT |
| Hoppscotch | MIT |
| LibreChat | MIT |
| Crumbs | MIT |
| SolidInvoice | MIT |
| Graphite | MIT or Apache-2.0 |
| mdBook | MPL-2.0 |

Keycloak, Traefik, Spring Boot, Maven, RustFS, MailHog, Bun, LocalStack `0.14.3`, FerretDB, NATS, GoTrue, PostgREST, Node.js, and the AWS CLI are MIT or Apache-2.0. FerretDB keeps LibreChat data on PostgreSQL. The DocumentDB extension inside that image is MIT.

These pieces are not MIT or Apache-2.0. They stay because the selected systems do not run without them:

| Piece | Licence | Why it is here |
| --- | --- | --- |
| Eclipse Temurin | GPL-2.0 with the Classpath Exception | Java runtime for Keycloak and the token service |
| PostgreSQL 17 | PostgreSQL License | Keycloak, CRM, Videocall, GlitchTip, 4ga Boards, Doska, Atomic CRM, Hoppscotch, and LibreChat through FerretDB |
| PostgreSQL 17 with pgvector | PostgreSQL License | Mentingo. The vector extension is part of that image |
| Redis 7.2 | BSD-3-Clause | Mentingo |
| nginx | BSD-2-Clause | Mentingo web image, Graphite static server, mdBook static server, and several application proxies |
| MySQL 8.0 | GPL-2.0 | Alexandrie. Its server only opens a MySQL connection |
| MariaDB 10.5 | GPL-2.0 | ClearFlask search. DynamoDB and S3 run on LocalStack |
| Graphite branding icons | Graphite Branding License | Official Graphite builds include those icons. The editor software stays MIT or Apache-2.0 |
| mdBook | MPL-2.0 | The Markdown book builder. It stays because this host serves that application |

## Repository

- Page: https://github.com/nordlyse/CommonAuth
- Clone: `git@github.com:nordlyse/CommonAuth.git`

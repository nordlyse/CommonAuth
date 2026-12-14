# CommonAuth

CommonAuth lets different applications use the same token.

After a sign-in, that token can still change. A value can be added, a value can be removed, or an existing value can be changed. Those updates stay on the same token, so each application can keep using it.

The browser uses one host, `common.localhost`, the same way core-app keeps its services on one Traefik entry. Keycloak, the sign-in page, and each system are paths on that host. A Java service exchanges the sign-in token for a token aimed at the system you open.

## Stack

- **Traefik 3.0** routes every request on `common.localhost`.
- **Keycloak 26.4.2** holds the realm `common` under `/auth`.
- **token-exchange** in `apps/token-exchange` is the sign-in page and the Java service that swaps tokens.
- **Sharkord**, **CRM**, **ClearFlask**, **Alexandrie**, **Mentingo**, **Meerkat**, **Videocall**, **GlitchTip**, **4ga Boards**, **Doska**, **Poznote**, and **Atomic CRM** are the systems behind that host.

## Systems

Open [http://common.localhost](http://common.localhost) and sign in as `demo` / `demo` or `admin` / `admin`. The page lists every system. Choosing one stays on this host and loads that system in the frame. Traefik asks the Java service for a bearer token, and the service exchanges the sign-in token for that system's audience. The frame does not ask for another password.

| System | URL | What it does |
| --- | --- | --- |
| Sign-in page | [http://common.localhost/](http://common.localhost/) | One sign-in for every system on this host |
| Keycloak | [http://common.localhost/auth](http://common.localhost/auth) | Realm `common`. Console admin is `admin` / `admin` |
| Sharkord | [http://common.localhost/sharkord/](http://common.localhost/sharkord/) | Chat. The same person is signed in. Voice also uses `40000/tcp` and `40000/udp` |
| CRM | [http://common.localhost/crm/](http://common.localhost/crm/) | Comp AI CRM. The same person is signed in. API at `/crm-api` |
| ClearFlask | [http://common.localhost/clearflask/](http://common.localhost/clearflask/) | Feedback board. The same person is signed in |
| Alexandrie | [http://common.localhost/alexandrie/](http://common.localhost/alexandrie/) | Notes. The same person is signed in. API at `/alexandrie-api`, files at `/alexandrie-files` |
| Mentingo | [http://common.localhost/mentingo/](http://common.localhost/mentingo/) | Learning app. The same person is signed in. API at `/mentingo-api` |
| Meerkat | [http://common.localhost/meerkat/](http://common.localhost/meerkat/) | CRM. Keycloak OIDC signs in that same person and keeps a Meerkat session |
| Videocall | [http://common.localhost/videocall/](http://common.localhost/videocall/) | Meetings. Keycloak OIDC signs in that same person. API at `/videocall-api`. The people list shows who is online, and a double-click starts a two-person meeting |
| GlitchTip | [http://common.localhost/glitchtip/](http://common.localhost/glitchtip/) | Error tracking. Keycloak OIDC signs in that same person. The profile name is the portal username, `admin` or `demo` |
| 4ga Boards | [http://common.localhost/4gaboards/](http://common.localhost/4gaboards/) | Kanban boards. Keycloak OIDC signs in that same person. The account username is the portal username, `admin` or `demo` |
| Doska | [http://common.localhost/doska/](http://common.localhost/doska/) | Kanban boards. Keycloak OIDC signs in that same person. The account username is the portal username, `admin` or `demo` |
| Poznote | [http://common.localhost/poznote/](http://common.localhost/poznote/) | Notes. Keycloak OIDC signs in that same person. The account username is the portal username, `admin` or `demo` |
| Atomic CRM | [http://common.localhost/atomiccrm/](http://common.localhost/atomiccrm/) | Contacts and deals. The same person is signed in. The account name is the portal username, `admin` or `demo`. API at `/atomiccrm-api` |

Meerkat, Videocall, GlitchTip, 4ga Boards, Doska, and Poznote keep their own session cookie after the OIDC sign-in. The steps for another system are in `apps/token-exchange/add-an-app.md`.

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

The first run builds the token exchange service, CRM, Mentingo, and Atomic CRM. Mentingo and Atomic CRM compile from their upstream repositories and take a long time.

Sharkord also publishes `40000/tcp` and `40000/udp` for voice.

## Licences

Each application on this host is MIT or Apache-2.0.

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

Keycloak, Traefik, Spring Boot, Maven, RustFS, MailHog, Bun, and LocalStack are MIT or Apache-2.0.

These pieces are not MIT or Apache-2.0. They stay because the selected systems do not run without them:

| Piece | Licence | Why it is here |
| --- | --- | --- |
| Eclipse Temurin | GPL-2.0 with the Classpath Exception | Java runtime for Keycloak and the token service |
| PostgreSQL 17 | PostgreSQL License | Keycloak, CRM, Videocall, GlitchTip, 4ga Boards, Doska, and Atomic CRM |
| PostgreSQL 17 with pgvector | PostgreSQL License | Mentingo. The vector extension is part of that image |
| Redis 7.2 | BSD-3-Clause | Mentingo |
| nginx | BSD-2-Clause | Mentingo web image |
| MySQL 8.0 | GPL-2.0 | Alexandrie. Its server only opens a MySQL connection |
| MariaDB 10.5 | GPL-2.0 | ClearFlask search. DynamoDB and S3 run on LocalStack |

## Repository

- Page: https://github.com/nordlyse/CommonAuth
- Clone: `git@github.com:nordlyse/CommonAuth.git`

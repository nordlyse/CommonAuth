# Sign-in

Open [http://common.localhost/](http://common.localhost/) and sign in as `demo` / `demo` or `admin` / `admin`.

The portal session is the `common_session` cookie. Choosing a system asks the Java service to exchange the portal token for that system's audience. Traefik then puts the exchanged Bearer token on the request.

mdBook has no second password prompt. The portal session is what opens `/mdbook/`.

# CommonAuth

CommonAuth lets different applications use the same token.

The browser uses one host, `common.localhost`. Keycloak, the sign-in page, and each system are paths on that host. A Java service exchanges the sign-in token for a token aimed at the system you open.

This book was built with [mdBook](https://github.com/rust-lang/mdBook). The pages are static files. There is no mdBook account form.

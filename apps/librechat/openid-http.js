// LibreChat rejects HTTP issuers. This host serves Keycloak over HTTP.
const fs = require("fs");

const file = "/app/api/strategies/openidStrategy.js";
const source = fs.readFileSync(file, "utf8");
const marker = "execute: [client.allowInsecureRequests]";

if (source.includes(marker)) {
  console.log("LibreChat OpenID HTTP issuer allowance is already present");
  process.exit(0);
}

const current = `      {
        [client.customFetch]: customFetch,
      },`;
const next = `      {
        [client.customFetch]: customFetch,
        execute: [client.allowInsecureRequests],
      },`;

if (!source.includes(current)) {
  console.error("LibreChat OpenID strategy did not match the expected discovery options");
  process.exit(1);
}

fs.writeFileSync(file, source.replace(current, next));
console.log("LibreChat OpenID discovery now allows the HTTP issuer");

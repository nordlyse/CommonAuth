const keycloak = "http://keycloak:8080/auth";
const realm = keycloak + "/admin/realms/common";

function wait(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

async function adminToken() {
  const response = await fetch(keycloak + "/realms/master/protocol/openid-connect/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=password&client_id=admin-cli&username=admin&password=admin",
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) {
    return "";
  }
  const body = await response.json();
  return body.access_token || "";
}

async function api(token, method, path, body) {
  const response = await fetch(realm + path, {
    method: method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000)
  });
  const text = await response.text();
  return { status: response.status, text: text };
}

async function main() {
  const fs = require("fs");
  const record = JSON.parse(fs.readFileSync("/opt/commonauth/client.json", "utf8"));
  let token = "";
  for (let attempt = 1; attempt <= 60 && !token; attempt++) {
    try {
      token = await adminToken();
    } catch (error) {
      token = "";
    }
    if (!token) {
      await wait(2000);
    }
  }
  if (!token) {
    console.error("Keycloak did not answer");
    process.exit(1);
  }

  const listed = await api(token, "GET", "/clients?clientId=solidinvoice");
  let clients = [];
  try {
    clients = JSON.parse(listed.text);
  } catch (error) {
    clients = [];
  }
  let current = Array.isArray(clients) ? clients[0] : null;
  if (!current) {
    const added = await api(token, "POST", "/clients", record);
    if (added.status < 200 || added.status >= 300) {
      console.error("SolidInvoice client was not added: " + added.status);
      process.exit(1);
    }
    const again = await api(token, "GET", "/clients?clientId=solidinvoice");
    clients = JSON.parse(again.text);
    current = clients[0];
  }
  if (!current || !current.id) {
    console.error("SolidInvoice client was not added");
    process.exit(1);
  }

  current.secret = record.secret;
  current.standardFlowEnabled = true;
  current.directAccessGrantsEnabled = false;
  current.fullScopeAllowed = true;
  current.redirectUris = record.redirectUris;
  current.webOrigins = record.webOrigins;
  current.publicClient = false;
  const saved = await api(token, "PUT", "/clients/" + current.id, current);
  if (saved.status < 200 || saved.status >= 300) {
    console.error("SolidInvoice client was not saved: " + saved.status);
    process.exit(1);
  }
  console.log("SolidInvoice client is ready");
}

main().catch(function (error) {
  console.error(error.message || "SolidInvoice client was not ready");
  process.exit(1);
});

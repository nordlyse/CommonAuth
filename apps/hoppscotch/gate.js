const http = require("http");
const { Client } = require("pg");

const port = 8080;
const databaseUrl = process.env.DATABASE_URL;
const hoppscotch = process.env.HOPPSCOTCH_URL || "http://hoppscotch";

function claims(header) {
  if (!header) {
    return null;
  }
  const raw = header.replace(/^Bearer\s+/i, "");
  const part = raw.split(".")[1];
  if (!part) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch (error) {
    return null;
  }
}

async function latestToken(deviceIdentifier) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const found = await client.query(
      'SELECT token FROM "VerificationToken" WHERE "deviceIdentifier" = $1 ORDER BY "expiresOn" DESC LIMIT 1',
      [deviceIdentifier]
    );
    return found.rows[0] ? found.rows[0].token : null;
  } finally {
    await client.end();
  }
}

async function issue(email) {
  const response = await fetch(hoppscotch + "/backend/v1/auth/signin?origin=app", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email })
  });
  if (!response.ok) {
    return { status: response.status };
  }
  const body = await response.json();
  if (!body.deviceIdentifier) {
    return { status: 502 };
  }
  const token = await latestToken(body.deviceIdentifier);
  if (!token) {
    return { status: 502 };
  }
  return {
    status: 200,
    deviceIdentifier: body.deviceIdentifier,
    token: token
  };
}

const server = http.createServer(async function (request, response) {
  const path = request.url.split("?")[0];
  if (path !== "/session" && path !== "/session/") {
    response.writeHead(404);
    response.end();
    return;
  }
  const identity = claims(request.headers.authorization);
  const email = identity && identity.email;
  if (!email) {
    response.writeHead(400, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "missing email" }));
    return;
  }
  try {
    const issued = await issue(email);
    if (issued.status !== 200) {
      response.writeHead(issued.status, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "sign-in was not ready" }));
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({
      deviceIdentifier: issued.deviceIdentifier,
      token: issued.token
    }));
  } catch (error) {
    response.writeHead(502, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "sign-in was not ready" }));
  }
});

server.listen(port);

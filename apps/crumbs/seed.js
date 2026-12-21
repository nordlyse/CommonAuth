const Database = require("/app/node_modules/better-sqlite3");

const people = [
  { email: "admin@common.localhost", displayName: "admin", role: "admin" },
  { email: "demo@common.localhost", displayName: "demo", role: "user" }
];

function wait(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function tableReady(db) {
  const row = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  return !!row;
}

function addPerson(db, person) {
  const existing = db.prepare("SELECT id, display_name, role FROM users WHERE email = ?").get(person.email);
  if (existing) {
    if (existing.display_name !== person.displayName || existing.role !== person.role) {
      db.prepare("UPDATE users SET display_name = ?, role = ? WHERE id = ?").run(person.displayName, person.role, existing.id);
    }
    return;
  }
  db.prepare(
    "INSERT INTO users (email, display_name, role, password_hash, password_login_enabled, auth_provider, provider_id, created_at) VALUES (?, ?, ?, NULL, 0, 'none', NULL, ?)"
  ).run(person.email, person.displayName, person.role, Math.floor(Date.now() / 1000));
}

async function main() {
  let db = null;
  for (let attempt = 1; attempt <= 60; attempt++) {
    try {
      db = new Database("/data/crumbs.db");
      if (tableReady(db)) {
        break;
      }
      db.close();
      db = null;
    } catch (error) {
      db = null;
    }
    await wait(1000);
  }
  if (!db) {
    console.error("Crumbs database was not ready");
    process.exit(1);
  }
  for (const person of people) {
    addPerson(db, person);
  }
  const rows = db.prepare("SELECT email, display_name, role FROM users ORDER BY id").all();
  db.close();
  console.log("Crumbs accounts are ready: " + rows.map(function (row) {
    return row.display_name + " <" + row.email + ">";
  }).join(", "));
}

main().catch(function (error) {
  console.error(error.message || "Crumbs accounts were not ready");
  process.exit(1);
});

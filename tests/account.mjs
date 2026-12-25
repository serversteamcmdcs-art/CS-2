import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import Database from "better-sqlite3";
const url = "http://127.0.0.1:" + (process.env.PORT || 3000);
const name = "Test" + randomBytes(4).toString("hex"),
  pass = randomBytes(8).toString("hex");
let token = "";
async function api(op, v = {}, status = 200) {
  const r = await fetch(url + "/api/" + op, {
    method: "POST",
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
    },
    body: JSON.stringify(v),
  });
  assert.equal(r.status, status, op);
  return r.json();
}
token = (await api("register", { name, pass })).token;
await api("register", { name, pass }, 409);
await api("login", { name, pass: "wrongpass" }, 401);
await api("settings", { sens: 1.75, aa: false });
await api("skin", { skin: "Кобальт" });
const other = name + "2";
await api("register", { name: other, pass });
await api("friend", { name: other });
token = (await api("login", { name, pass })).token;
const me = await api("me");
assert.equal(me.friends[0].name, other);
assert.equal(me.settings.sens, 1.75);
assert.equal(me.skin, "Кобальт");
assert.equal((await fetch(url + "/data/game.db")).status, 404);
const db = new Database((process.env.DATA_DIR || "data") + "/game.db", {
  readonly: true,
});
assert(
  db
    .prepare("SELECT hash FROM users WHERE name=?")
    .get(name)
    .hash.startsWith("$argon2id$"),
);
assert.equal(db.pragma("journal_mode", { simple: true }), "wal");
db.close();
console.log(
  "PASS register / duplicate / login / Argon2id / settings / skins / friends / private SQLite WAL",
);
if (process.env.FRONTIER_TEST === "isolated") {
  const { execFileSync } = await import("node:child_process");
  assert.equal((await api("admin")).users, undefined);
  execFileSync(process.execPath, ["--import", "tsx", "scripts/admin.ts", name]);
  const admin = await api("admin");
  const otherId = admin.users.find((v) => v.name === other).id;
  assert.equal(
    (await api("admin", { ban: otherId })).users.find((v) => v.id === otherId)
      .banned,
    1,
  );
  await api("login", { name: other, pass }, 400);
  assert.equal(
    (await api("admin", { ban: otherId })).users.find((v) => v.id === otherId)
      .banned,
    0,
  );
  assert((await api("admin", { flag: "smoke" })).disabled.includes("smoke"));
  assert(!(await api("admin", { flag: "smoke" })).disabled.includes("smoke"));
  console.log("PASS roles / ban / unblock / availability");
}

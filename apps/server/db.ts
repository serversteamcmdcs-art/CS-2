import Database from "better-sqlite3";
import fs from "node:fs";
import { randomBytes } from "node:crypto";
import type { Room } from "./room";
export const dir = process.env.DATA_DIR || "data";
for (const d of ["backups", "uploads/avatars", "logs"])
  fs.mkdirSync(dir + "/" + d, { recursive: true });
export const db = new Database(dir + "/game.db");
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
const migrations = [
  `
CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE,hash TEXT,admin INTEGER DEFAULT 0,banned INTEGER DEFAULT 0,avatar TEXT DEFAULT '01',rating INTEGER DEFAULT 1000,k INTEGER DEFAULT 0,d INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,skin TEXT DEFAULT 'Графит',settings TEXT DEFAULT '{}');
CREATE TABLE inventory(uid INTEGER REFERENCES users,skin TEXT,PRIMARY KEY(uid,skin));
CREATE TABLE achievements(uid INTEGER REFERENCES users,title TEXT,PRIMARY KEY(uid,title));
CREATE TABLE friends(uid INTEGER REFERENCES users,other INTEGER REFERENCES users,PRIMARY KEY(uid,other));
CREATE TABLE matches(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,at INTEGER,arena INTEGER,mode TEXT,k INTEGER,d INTEGER,score TEXT,result TEXT);
CREATE INDEX recent ON matches(uid,at DESC);
CREATE INDEX rating_index ON users(rating DESC);
CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
`,
];
db.transaction(() => {
  for (
    let i = Number(db.pragma("user_version", { simple: true }));
    i < migrations.length;
    i++
  ) {
    db.exec(migrations[i]);
    db.pragma("user_version = " + (i + 1));
  }
})();
export const one = (sql: string, ...args: any[]): any =>
  db.prepare(sql).get(...args);
export const all = (sql: string, ...args: any[]): any[] =>
  db.prepare(sql).all(...args);
export const run = (sql: string, ...args: any[]) =>
  db.prepare(sql).run(...args);
export const user = (id: number) =>
  one(
    "SELECT id,name,avatar,k,d,rating,wins,admin,banned,skin,settings FROM users WHERE id=?",
    id,
  );
export function profile(id: number) {
  const u = user(id);
  return {
    ...u,
    settings: JSON.parse(u.settings),
    skins: all("SELECT skin FROM inventory WHERE uid=?", id).map((v) => v.skin),
    medals: all("SELECT title FROM achievements WHERE uid=?", id).map(
      (v) => v.title,
    ),
    friends: all(
      "SELECT id,name,avatar FROM users JOIN friends ON id=other WHERE uid=?",
      id,
    ),
    history: all(
      "SELECT * FROM matches WHERE uid=? ORDER BY at DESC LIMIT 20",
      id,
    ),
  };
}
export const create = db.transaction((name: string, hash: string) => {
  const id = Number(
    run("INSERT INTO users(name,hash) VALUES(?,?)", name, hash).lastInsertRowid,
  );
  for (const skin of ["Графит", "Кобальт"])
    run("INSERT INTO inventory VALUES(?,?)", id, skin);
  return id;
});
export const save = db.transaction((r: Room) => {
  const s = r.state;
  for (const p of r.people) {
    if (p.id < 1 || s.mode === "practice") continue;
    const won = s.score[p.team] > s.score[1 - p.team],
      rated = r.rank && !r.rules.private && r.people.length === 10;
    run(
      "INSERT INTO matches(uid,at,arena,mode,k,d,score,result) VALUES(?,?,?,?,?,?,?,?)",
      p.id,
      Date.now(),
      s.map,
      s.mode,
      p.k,
      p.d,
      s.score.join(" – "),
      s.result,
    );
    run(
      "UPDATE users SET k=k+?,d=d+?,wins=wins+?,rating=max(0,rating+?) WHERE id=?",
      p.k,
      p.d,
      +won,
      rated ? (won ? 20 : -15) : 0,
      p.id,
    );
    for (const [ok, title, skin] of [
      [p.k > 0, "Первое попадание навылет", "Янтарь"],
      [won, "Первая победа", "Неон"],
    ] as const)
      if (ok) {
        run("INSERT OR IGNORE INTO achievements VALUES(?,?)", p.id, title);
        run("INSERT OR IGNORE INTO inventory VALUES(?,?)", p.id, skin);
      }
  }
});
run(
  "INSERT OR IGNORE INTO settings VALUES('jwt',?)",
  randomBytes(48).toString("hex"),
);
export const secret =
  process.env.JWT_SECRET ||
  one("SELECT value FROM settings WHERE key='jwt'").value;
export const disabled: string[] = JSON.parse(
  one("SELECT value FROM settings WHERE key='disabled'")?.value || "[]",
);
export async function backup() {
  const date = new Date().toISOString().slice(0, 13).replace("T", "-");
  await db.backup(dir + "/backups/" + date + ".db");
  const files = fs
    .readdirSync(dir + "/backups")
    .filter((x) => /^\d{4}-\d\d-\d\d-\d\d\.db$/.test(x))
    .sort();
  for (const f of files.slice(0, -48)) fs.unlinkSync(dir + "/backups/" + f);
}

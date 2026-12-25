import "dotenv/config";
import fs from "node:fs";
import Database from "better-sqlite3";
const dir = process.env.DATA_DIR || "data",
  file = process.argv[2],
  path = dir + "/game.db";
if (!/^\d{4}-\d\d-\d\d-\d\d\.db$/.test(file))
  throw Error("npm run restore -- ГГГГ-ММ-ДД-ЧЧ.db");
const source = new Database(dir + "/backups/" + file, { readonly: true });
if (
  source.pragma("integrity_check", { simple: true }) !== "ok" ||
  !source.prepare("SELECT count(*) FROM users").get()
)
  throw Error("Копия повреждена");
await source.backup(path + ".new");
source.close();
if (fs.existsSync(path)) {
  const old = new Database(path);
  await old.backup(dir + "/backups/before-" + Date.now() + ".db");
  old.close();
}
for (const ext of ["-wal", "-shm"]) fs.rmSync(path + ext, { force: true });
fs.renameSync(path + ".new", path);
console.log("База восстановлена");

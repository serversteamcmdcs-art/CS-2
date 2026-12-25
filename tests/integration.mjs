import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
const dir = await mkdtemp(join(tmpdir(), "frontier-"));
const env = {
  FRONTIER_TEST: "isolated",
  ...process.env,
  PORT: process.env.TEST_PORT || "33678",
  HOST: "127.0.0.1",
  DATA_DIR: dir,
};
const run = (...args) =>
  spawn(process.execPath, args, { env, stdio: "inherit" });
const server = run("dist/server.mjs", "--production");
try {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Сервер остановлен");
    try {
      const res = await fetch("http://127.0.0.1:" + env.PORT + "/");
      if (res.ok) break;
    } catch {}
    await delay(100);
  }
  for (const test of [
    "account",
    "network",
    ...(process.argv.includes("--browser") ? ["browser"] : []),
  ]) {
    const [code] = await once(
      run("--import", "tsx", "tests/" + test + ".mjs"),
      "exit",
    );
    if (code !== 0) throw Error(test + " failed");
  }
} finally {
  if (server.exitCode === null) {
    const done = once(server, "exit");
    server.kill();
    await done;
  }
  await rm(dir, { recursive: true, force: true });
}

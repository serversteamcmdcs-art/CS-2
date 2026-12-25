import { decodeSnapshot } from "../packages/protocol/snapshot.ts";
import { WebSocket } from "ws";
import { pack, unpack } from "msgpackr";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:" + (process.env.PORT || 3000);
const delay = (t) => new Promise((r) => setTimeout(r, t));
async function player() {
  const { token } = await (
    await fetch(base + "/api/guest", { method: "POST" })
  ).json();
  let socket = new WebSocket(base.replace("http", "ws") + "/game");
  let q = [],
    send = (m) => socket.send(pack(m));
  socket.on("message", (b) => {
    const m = unpack(b);
    if (m.t === "snap") m.s = decodeSnapshot(m.s);
    q.push(m);
    if (m.t === "ping") send({ t: "pong", now: m.now });
  });
  socket.on("open", () => send({ t: "auth", token }));
  async function next(t) {
    for (let n = 0; n < 200; n++) {
      let m = q.shift();
      if (m?.t === t) return m;
      if (!m) await delay(15);
    }
    throw Error("timeout " + t);
  }
  await next("ready");
  return { send, next, socket, queued: q };
}
const a = await player(),
  b = await player(),
  join = {
    t: "join",
    private: true,
    map: 0,
    bots: 0,
    mins: 2,
    pass: "test",
    code: "",
    level: 0,
    mode: "dm",
  };
a.send(join);
const { code, id } = await a.next("joined");
b.send({ ...join, code, pass: "bad" });
assert((await b.next("error")).text);
await delay(820);
b.send({ ...join, code });
const other = await b.next("joined");
assert.equal(other.code, code);
const p = (s) => s.players.find((p) => p.id === id);
const before = (await b.next("snap")).s;
assert.equal(before.players.length, 2);
assert.notEqual(before.players[0].team, before.players[1].team);
a.send({
  t: "input",
  seq: 1,
  f: 1,
  r: 0,
  yaw: 0,
  pitch: 0,
  jump: false,
  duck: false,
  walk: false,
  fire: true,
  aim: false,
  use: false,
});
await delay(220);
let after;
for (let n = 0; n < 4; n++) after = (await b.next("snap")).s;
assert(p(after).z < p(before).z);
assert(p(after).bag[1].ammo < 30);
a.send({ t: "chat", text: "hello" });
assert.equal((await b.next("chat")).text, "hello");
console.log(
  "PASS 2 WS clients / password / teams / replicated move, shot and chat",
  p(before).z,
  p(after).z,
);
const teammate = await player();
teammate.send({ ...join, code });
const ally = await teammate.next("joined");
const bytes = new Uint8Array(1600).fill(42);
a.send({ t: "pcm", ids: [ally.id, other.id], bytes });
const payload = await teammate.next("pcm");
assert.equal(payload.id, id);
assert.equal(payload.bytes.length, 1600);
assert.equal(payload.bytes[0], 42);
await delay(100);
assert(!b.queued.some((m) => m.t === "pcm"));
console.log("PASS 3 clients / team-only voice relay");
teammate.socket.close();
a.socket.close();
b.socket.close();

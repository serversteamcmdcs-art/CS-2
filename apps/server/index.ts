import { networkInterfaces } from "node:os";
import { encodeSnapshot } from "../../packages/protocol/snapshot";
import "dotenv/config";
import fastify from "fastify";
import limit from "@fastify/rate-limit";
import serve from "@fastify/static";
import { WebSocketServer, WebSocket } from "ws";
import { pack, unpack } from "msgpackr";
import { z } from "zod";
import jwt from "jsonwebtoken";
import { hash, verify } from "@node-rs/argon2";
import { randomInt } from "node:crypto";
import { resolve } from "node:path";
import fs from "node:fs";
import R from "@dimforge/rapier3d-compat";
import { Room } from "./room";
import { packet } from "../../packages/protocol";
import {
  db,
  one,
  all,
  run,
  user,
  create,
  profile,
  backup,
  save,
  secret,
  disabled,
  dir,
} from "./db";
const prod = process.argv.includes("--production");
if (!prod) {
  const { build } = await import("vite");
  await build({ logLevel: "warn" });
}
await R.init();
const app = fastify({ bodyLimit: 16384 });
await app.register(limit, { global: false, max: 35, timeWindow: 60000 });
await app.register(serve, { root: resolve("dist/web"), dotfiles: "deny" });
const log: string[] = [];
function audit(msg: string) {
  const line = new Date().toISOString() + " " + msg;
  log.unshift(line);
  log.splice(80);
  fs.appendFile(dir + "/logs/server.log", line + "\n", () => {});
}
type Account = {
  id: number;
  name: string;
  skin: string;
  admin?: number;
  banned?: number;
};
function account(token: string): Account {
  const v = jwt.verify(token, secret, { algorithms: ["HS256"] }) as Account;
  const u = v.id < 0 ? v : user(v.id);
  if (!u || u.banned) throw Error("Нет доступа");
  return u;
}
const clients = new Map<number, WebSocket>(),
  rooms = new Map<string, Room>();
const send = (s: WebSocket | undefined, m: unknown) => {
  if (s?.readyState === 1 && s.bufferedAmount < 200000) s.send(pack(m));
};
const broadcast = (r: Room, m: unknown) => {
  const b = pack(m);
  for (const p of r.people) {
    const s = clients.get(p.id);
    if (s?.readyState === 1 && s.bufferedAmount < 200000) s.send(b);
  }
};
const locate = (id: number) =>
  [...rooms.values()].find((r) => r.people.some((p) => p.id === id));
const nameSchema = z
  .string()
  .trim()
  .regex(/^[а-яёА-ЯЁa-zA-Z0-9_-]{3,18}$/);
app.post(
  "/api/:op",
  { config: { rateLimit: { max: 60, timeWindow: 60000 } } },
  async (req, res) => {
    const op = (req.params as { op: string }).op;
    const data = req.body as Record<string, unknown>;
    try {
      if (op === "guest" || op === "login" || op === "register") {
        let u: Account;
        if (op === "guest") {
          const id = -randomInt(100000, 1000000000);
          u = { id, name: "Гость" + String(-id).slice(-5), skin: "Графит" };
        } else {
          const name = nameSchema.parse(data.name),
            pass = z.string().min(8).max(128).parse(data.pass);
          const row = one("SELECT id,hash FROM users WHERE name=?", name);
          if (op === "register") {
            if (row) return res.code(409).send({ error: "Имя занято" });
            u = user(create(name, await hash(pass, { algorithm: 2 })));
          } else {
            if (!row || !(await verify(row.hash, pass)))
              return res.code(401).send({ error: "Проверьте ник и пароль" });
            u = user(row.id);
          }
        }
        if (u.banned) throw Error();
        return {
          token: jwt.sign({ id: u.id, name: u.name, skin: u.skin }, secret, {
            expiresIn: "7d",
          }),
        };
      }
      const u = account(req.headers.authorization?.slice(7) || ""),
        id = u.id;
      if (op === "leaders")
        return all(
          "SELECT name,rating,k,d,wins FROM users WHERE banned=0 ORDER BY rating DESC,k DESC LIMIT 50",
        );
      if (id < 0) {
        if (op === "me")
          return {
            ...u,
            k: 0,
            d: 0,
            rating: 1000,
            wins: 0,
            skins: ["Графит"],
            friends: [],
            medals: [],
            history: [],
          };
        return res.code(403).send({ error: "Нужен аккаунт" });
      }
      if (op === "settings") {
        const settings = z
          .record(
            z.string().regex(/^[a-zA-Z0-9]+$/),
            z.union([z.number(), z.string().max(40), z.boolean()]),
          )
          .parse(data);
        run(
          "UPDATE users SET settings=? WHERE id=?",
          JSON.stringify(settings),
          id,
        );
      }
      if (op === "avatar")
        run(
          "UPDATE users SET avatar=? WHERE id=?",
          z.enum(["01", "02", "03", "04"]).parse(data.avatar),
          id,
        );
      if (op === "skin") {
        const skin = z.string().parse(data.skin);
        if (
          disabled.includes(skin) ||
          !one("SELECT 1 FROM inventory WHERE uid=? AND skin=?", id, skin)
        )
          throw Error();
        run("UPDATE users SET skin=? WHERE id=?", skin, id);
      }
      if (op === "friend") {
        const other = one(
          "SELECT id FROM users WHERE name=?",
          nameSchema.parse(data.name),
        );
        if (!other || other.id === id)
          return res.code(404).send({ error: "Игрок не найден" });
        run(
          data.remove
            ? "DELETE FROM friends WHERE uid=? AND other=?"
            : "INSERT OR IGNORE INTO friends VALUES (?,?)",
          id,
          other.id,
        );
      }
      if (op === "admin" && u.admin) {
        if (data.flag) {
          const v = z.string().max(30).parse(data.flag),
            j = disabled.indexOf(v);
          if (j >= 0) disabled.splice(j, 1);
          else disabled.push(v);
          run(
            "INSERT OR REPLACE INTO settings VALUES('disabled',?)",
            JSON.stringify(disabled),
          );
          audit("admin " + id + " toggle " + v);
        }
        if (data.stop) {
          const r = rooms.get(z.string().parse(data.stop));
          if (r) r.closed = true;
        }
        if (data.ban) {
          const target = z.int().positive().parse(data.ban);
          run(
            "UPDATE users SET banned=1-banned WHERE id=? AND admin=0",
            target,
          );
          if (user(target)?.banned) clients.get(target)?.close(4003);
          audit("admin " + id + " ban toggle " + target);
        }
        return {
          disabled,
          online: clients.size,
          users: all(
            "SELECT id,name,banned,admin FROM users ORDER BY id DESC LIMIT 500",
          ),
          rooms: [...rooms.values()].map((r) => ({
            code: r.code,
            map: r.state.map,
            mode: r.state.mode,
            n: r.units.length,
          })),
          mb: Math.round(process.memoryUsage().rss / 1048576),
          uptime: Math.round(process.uptime()),
          log,
        };
      }
      return {
        ...profile(id),
        online: [...clients.keys()].filter((x) => x > 0),
      };
    } catch {
      return res
        .code(400)
        .send({ error: "Проверьте данные или войдите заново" });
    }
  },
);
const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 16384,
  perMessageDeflate: false,
});
app.server.on("upgrade", (req, socket, head) => {
  if (
    req.url !== "/game" ||
    (req.headers.origin &&
      ![`http://${req.headers.host}`, `https://${req.headers.host}`].includes(
        req.headers.origin,
      )) ||
    wss.clients.size >= 200
  )
    return socket.destroy();
  wss.handleUpgrade(req, socket, head, (s) => wss.emit("connection", s, req));
});
wss.on("connection", (s) => {
  let u: Account | undefined,
    r: Room | undefined,
    quota = 140,
    at = performance.now(),
    lastChat = 0,
    stamp = 0,
    joins = 0;
  const authTimer = setTimeout(() => {
    if (!u) s.close();
  }, 6000);
  const beat = setInterval(() => {
    if (stamp && Date.now() - stamp > 45000) s.terminate();
    else if (!stamp) {
      stamp = Date.now();
      send(s, { t: "ping", now: stamp });
    }
  }, 2500);
  function joined(room: Room) {
    r = room;
    const p = r.add(
      u!.id,
      u!.name,
      disabled.includes(u!.skin) ? "Графит" : u!.skin,
    );
    send(s, { t: "joined", id: p.id, code: r.code });
  }
  s.on("error", () => s.terminate());
  s.on("message", (buf, binary) => {
    try {
      const now = performance.now();
      quota = Math.min(140, quota + (now - at) * 0.11) - 1;
      at = now;
      if (quota < 0 || !binary) throw Error();
      const m = packet.parse(unpack(buf as Buffer));
      if (!u) {
        if (m.t !== "auth") throw Error();
        u = account(m.token);
        clients.get(u.id)?.close(4001);
        clients.set(u.id, s);
        send(s, { t: "ready" });
        const old = locate(u.id);
        if (old) joined(old);
        return;
      }
      if (clients.get(u.id) !== s) return;
      const uid = u.id,
        p = r?.units.find((p) => p.id === uid);
      if (m.t === "pong" && stamp === m.now) {
        if (p) p.ping = Math.min(999, Date.now() - stamp);
        stamp = 0;
        return;
      }
      if (m.t === "leave") {
        if (r && p) {
          r.remove(p);
          if (!r.people.length) r.closed = true;
        }
        r = undefined;
        send(s, { t: "left" });
        return;
      }
      if (m.t === "join" && !p) {
        const err = (text: string) => send(s, { t: "error", text });
        if (now - joins < 800 && joins) return err("Подождите секунду");
        joins = now;
        if (uid > 0) u = user(uid);
        let room: Room | undefined;
        if (m.code) {
          room = rooms.get(m.code);
          if (!room || room.closed || room.rules.pass !== m.pass)
            return err("Проверьте код и пароль");
        } else {
          if (disabled.includes(m.mode) || disabled.includes("map" + m.map))
            return err("Режим или карта отключены");
          if (!m.private && m.mode !== "practice") {
            room = [...rooms.values()].find(
              (x) =>
                !x.closed &&
                !x.rules.private &&
                x.state.map === m.map &&
                x.state.mode === m.mode &&
                x.people.length < 10 &&
                (!x.rank || x.state.phase === "buy") &&
                x.state.phase !== "done",
            );
            m.pass = "";
            m.mins = 5;
            m.bots = m.mode === "rank" ? 9 : 5;
            m.level = 1;
          }
          if (m.mode === "practice") m.private = true;
          if (!room) {
            if (rooms.size >= 40) return err("Сервер заполнен");
            room = new Room(m, disabled);
            rooms.set(room.code, room);
          }
        }
        if (room.people.length >= 10) return err("Нет мест");
        joined(room);
        return;
      }
      if (!r || !p) return;
      if (m.t === "pcm") {
        for (const target of r.people)
          if (
            target.team === p.team &&
            target.id !== uid &&
            m.ids.includes(target.id)
          ) {
            send(clients.get(target.id), { t: "pcm", id: uid, bytes: m.bytes });
          }
        return;
      }
      if (m.t === "chat" && now - lastChat > 500) {
        broadcast(r, { t: "chat", name: p.name, text: m.text });
        lastChat = now;
      }
      if (
        m.t === "voice" &&
        r.people.some((q) => q.id === m.id && q.team === p.team)
      )
        send(clients.get(m.id), { t: "voice", id: uid, data: m.data });
      if (
        m.t === "invite" &&
        now - lastChat > 1000 &&
        uid > 0 &&
        one("SELECT 1 FROM friends WHERE uid=? AND other=?", uid, m.id)
      ) {
        send(clients.get(m.id), { t: "invite", name: p.name, code: r.code });
        lastChat = now;
      }
      if (r.handle(p, m) === false)
        send(s, { t: "error", text: "Покупка недоступна" });
    } catch {
      audit("invalid packet " + (u?.id ?? "auth"));
      s.close(4003);
    }
  });
  s.on("close", () => {
    clearTimeout(authTimer);
    clearInterval(beat);
    if (!u || clients.get(u.id) !== s) return;
    clients.delete(u.id);
    const p = r?.people.find((p) => p.id === u!.id);
    if (p && r) {
      p.online = false;
      r.carrier();
      const old = r;
      setTimeout(() => {
        if (old.units.includes(p) && !p.online) old.remove(p);
      }, 30000).unref();
    }
  });
});
let next = performance.now(),
  tick = 0;
setInterval(() => {
  const now = performance.now();
  if (now - next > 250) next = now;
  while (next <= now) {
    next += 1000 / 64;
    tick++;
    for (const [code, r] of rooms) {
      if (r.closed || !r.people.length) {
        for (const p of r.people) send(clients.get(p.id), { t: "left" });
        r.units.splice(0);
        r.dispose();
        rooms.delete(code);
        continue;
      }
      if (
        r.rank &&
        r.rules.private &&
        r.units.length < 2 &&
        r.state.phase === "buy"
      )
        r.state.time = 15;
      r.tick();
      if (r.state.phase === "done" && !r.saved) {
        r.saved = true;
        save(r);
      }
      if (tick % 3 === 0) {
        broadcast(r, {
          t: "snap",
          s: encodeSnapshot(r.state),
          events: r.events,
        });
        r.events = [];
      }
    }
  }
}, 4);
const lan = process.argv.includes("--lan");
await app.listen({
  port: Number(process.env.PORT || 3000),
  host: lan ? "0.0.0.0" : process.env.HOST || "127.0.0.1",
});
console.log("FRONTIER  http://localhost:" + (process.env.PORT || 3000));
if (lan) {
  const port = process.env.PORT || 3000;
  let addresses: string[] = [];
  try {
    addresses = Object.values(networkInterfaces()).flatMap((entries) =>
      (entries ?? [])
        .filter((ip) => ip.family === "IPv4" && !ip.internal)
        .map((ip) => ip.address),
    );
  } catch {
    /* Some restricted hosts allow binding but hide interface information. */
  }
  if (!addresses.length)
    console.log(
      "FRONTIER · телефон  http://<IPv4 компьютера>:" +
        port +
        "  (Windows: ipconfig)",
    );
  for (const ip of addresses)
    console.log("FRONTIER · телефон  http://" + ip + ":" + port);
}
const copy = () => backup().catch((e) => audit("backup " + e.message));
copy();
setInterval(copy, 3600000).unref();
process.once("SIGTERM", () => {
  db.close();
  process.exit();
});

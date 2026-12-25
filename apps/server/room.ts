import R from "@dimforge/rapier3d-compat";
import { randomBytes } from "node:crypto";
import { guns, prices } from "../../packages/game-config/weapons";
import { arenas, type Point } from "../../packages/game-config/maps";
import {
  move,
  hit,
  direction,
  advance,
  wall,
  visible,
} from "../../packages/game-engine";
import {
  dt,
  dist,
  pos,
  eye,
  idle,
  type Vec,
  type Snap,
  type Item,
  type Input,
  type Effect,
  type Player,
} from "../../packages/shared";
import type { Packet } from "../../packages/protocol";
import { Nav } from "./navigation";
export type Rules = Extract<Packet, { t: "join" }>;
const item = (id: string) => ({
  id,
  ammo: guns[id].mag,
  reserve: guns[id].mag * 3,
});
const names = [
  "Кедр",
  "Иней",
  "Шмель",
  "Оникс",
  "Волк",
  "Лис",
  "Гром",
  "Искра",
  "Сокол",
  "Кит",
];
const random = (n: number) => (Math.random() - 0.5) * 2 * n;
class Unit implements Player {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  ground = true;
  duck = false;
  hp = 100;
  armor = 0;
  helmet = false;
  cash = 1000;
  k = 0;
  d = 0;
  yaw = 0;
  pitch = 0;
  slot = 2;
  load = 0;
  action = 0;
  ping = 0;
  seq = 0;
  flash = 0;
  online = true;
  bag: Record<number, Item> = {};
  constructor(
    public id: number,
    public name: string,
    public team: number,
    public bot: boolean,
    public skin: string,
  ) {}
  get held() {
    return this.bag[this.slot];
  }
}
class Control {
  input = { ...idle };
  last = 0;
  next = 0;
  burst = 0;
  prev = 2;
  respawn = 0;
  think = 0;
  notice = 0;
  history: Player[] = [];
  receipt = new Map<number, number>();
  step = 0;
  heard?: Point;
  heardAt = 0;
  target = 0;
}
type Projectile = { body: R.RigidBody; kind: string; owner: Unit; end: number };
export class Room {
  code = randomBytes(4).toString("hex").toUpperCase();
  state: Snap;
  map;
  nav;
  world = new R.World({ x: 0, y: -15, z: 0 });
  units: Unit[] = [];
  controls = new Map<Unit, Control>();
  flying: Projectile[] = [];
  fires = new Map<Effect, Unit>();
  events: object[] = [];
  saved = false;
  closed = false;
  vacant = 0;
  serial = 0;
  constructor(
    public rules: Rules,
    public disabled: string[] = [],
  ) {
    this.map = arenas[rules.map];
    this.nav = new Nav(this.map);
    this.world.timestep = dt;
    for (const b of [...this.map.blocks, { x: 0, z: 0, h: 1, w: 60, d: 60 }])
      this.world.createCollider(
        R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2).setTranslation(
          b.x,
          "type" in b ? b.h / 2 : -0.5,
          b.z,
        ),
      );
    this.state = {
      code: this.code,
      map: rules.map,
      mode: rules.mode,
      now: 0,
      round: 1,
      time: this.rank ? 15 : rules.mins * 60,
      score: [0, 0],
      phase: this.rank ? "buy" : "live",
      attack: 0,
      drops: [],
      effects: [],
      projectiles: [],
      players: this.units,
      device: null,
      carrier: 0,
      result: "",
    };
  }
  get rank() {
    return this.rules.mode === "rank";
  }
  get live() {
    return this.state.phase === "live";
  }
  get now() {
    return this.state.now;
  }
  ctrl(p: Unit) {
    return this.controls.get(p)!;
  }
  get people() {
    return this.units.filter((p) => !p.bot);
  }
  add(id: number, name: string, skin: string, bot = false) {
    const old = this.units.find((p) => p.id === id);
    if (old) {
      old.online = true;
      this.ctrl(old).input = { ...idle, yaw: old.yaw };
      old.seq = 0;
      return old;
    }
    const sizes = [0, 1].map(
      (t) => this.units.filter((p) => p.team === t && !p.bot).length,
    );
    let team =
      bot && this.rules.mode === "practice" ? 1 : sizes[0] <= sizes[1] ? 0 : 1;
    if (bot && this.rules.mode !== "practice")
      team =
        this.units.filter((p) => !p.team).length <= this.units.length / 2
          ? 0
          : 1;
    if (!bot) {
      const sub = this.units.find((p) => p.team === team && p.bot);
      if (sub) this.remove(sub);
    }
    if (this.units.length >= 10) throw Error("Комната заполнена");
    const p = new Unit(id, name, team, bot, skin);
    this.units.push(p);
    this.controls.set(p, new Control());
    this.spawn(p, true);
    if (this.rank && this.live && !bot) p.hp = 0;
    if (!bot && this.units.length === 1) {
      for (let i = 0; i < this.rules.bots; i++)
        this.add(--this.serial, names[i], "Графит", true);
    }
    this.carrier();
    return p;
  }
  remove(p: Unit) {
    this.units.splice(this.units.indexOf(p), 1);
    this.controls.delete(p);
    this.carrier();
  }
  carrier() {
    const s = this.state;
    if (!this.rank) return;
    if (s.device) s.carrier = 0;
    if (
      !s.device &&
      !this.units.some((p) => p.id === s.carrier && p.hp && p.online)
    )
      s.carrier =
        this.units.find((p) => p.team === s.attack && p.hp && p.online)?.id ??
        0;
    for (const p of this.units) {
      if (p.id === s.carrier) p.bag[5] ??= item("device");
      else if (p.bag[5]) {
        if (p.slot === 5) this.equip(p, p.bag[1] ? 1 : p.bag[2] ? 2 : 3);
        delete p.bag[5];
      }
    }
  }
  spawn(p: Unit, fresh = false) {
    const c = this.ctrl(p),
      sign = p.team === this.state.attack ? 1 : -1;
    let x = 0;
    for (const k of [0, 4, -4, 9, -9, 16, -16, 20, -20]) {
      x = k;
      if (
        !this.units.some(
          (v) => v !== p && v.hp && dist(v, { x, z: 21 * sign }) < 2,
        )
      )
        break;
    }
    if (!this.rank)
      x = [0, 5, -5, 10, -10, 17, -17][Math.floor(Math.random() * 7)];
    if (fresh || p.hp <= 0) {
      const primary = p.bot
        ? this.rules.level === 0
          ? "smg"
          : this.rules.level === 2
            ? "storm"
            : "rifle"
        : p.bag[1]?.id || "rifle";
      p.bag = { 2: item("pistol"), 3: item("knife") };
      p.armor = this.rank ? 0 : 100;
      p.helmet = !this.rank;
      if (!this.rank) p.bag[1] = item(primary);
    }
    for (const it of Object.values(p.bag)) Object.assign(it, item(it.id));
    Object.assign(p, {
      x,
      z: sign * 21,
      y: 0,
      yaw: sign === 1 ? 0 : Math.PI,
      pitch: 0,
      hp: 100,
      action: 0,
      load: 0,
      slot: p.bag[1] ? 1 : 2,
      flash: 0,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    Object.assign(c, new Control());
    c.input.yaw = p.yaw;
    if (this.rank && p.bot) this.buy(p, p.cash >= 2700 ? "rifle" : "smg");
  }
  buy(p: Unit, key: string) {
    const c = this.ctrl(p),
      price = prices[key],
      w = guns[key];
    if (
      !p.hp ||
      !Object.hasOwn(prices, key) ||
      key === "knife" ||
      this.disabled.includes(key) ||
      (this.rank && (this.state.phase !== "buy" || price > p.cash))
    )
      return false;
    if (key === "armor") {
      if (p.armor === 100) return false;
      p.armor = 100;
    } else if (key === "helmet") {
      if (p.helmet) return false;
      p.helmet = true;
    } else {
      p.bag[w.slot] = item(key);
      p.slot = w.slot;
      p.load = 0;
      c.receipt.set(w.slot, price);
    }
    if (this.rank) p.cash -= price;
    return true;
  }
  equip(p: Unit, n: number) {
    if (!p.bag[n] || p.slot === n) return;
    const c = this.ctrl(p);
    c.prev = p.slot;
    p.slot = n;
    p.load = 0;
    c.next = Math.max(c.next, this.now + 0.22);
    c.burst = 0;
  }
  reload(p: Unit) {
    const w = guns[p.held.id];
    if (!p.load && p.held.ammo < w.mag && p.held.reserve && w.reload) {
      p.load = this.now + w.reload;
      this.events.push({ ev: "reload", id: p.id, ...pos(p) });
    }
  }
  handle(p: Unit, m: Packet) {
    const c = this.ctrl(p),
      s = this.state;
    if (m.t === "input") {
      if (m.seq <= c.input.seq) return;
      c.input = m;
      c.last = this.now;
      if (m.fire && !m.use && p.hp && this.live) {
        p.yaw = m.yaw;
        p.pitch = m.pitch;
        this.shoot(p);
      }
      return;
    }
    if (!p.hp || (!this.live && s.phase !== "buy")) return;
    switch (m.t) {
      case "buy":
        return this.buy(p, m.key);
      case "sell":
        if (this.rank && s.phase === "buy" && c.receipt.has(p.slot)) {
          p.cash += c.receipt.get(p.slot)!;
          c.receipt.delete(p.slot);
          delete p.bag[p.slot];
          this.equip(p, p.bag[2] ? 2 : 3);
        }
        break;
      case "slot":
        this.equip(p, m.n);
        break;
      case "quick":
        this.equip(p, c.prev);
        break;
      case "reload":
        this.reload(p);
        break;
      case "drop":
        if (p.slot !== 3 && p.slot !== 5 && this.live) {
          if (s.drops.length > 32) s.drops.shift();
          s.drops.push({ ...pos(p), item: p.held });
          delete p.bag[p.slot];
          this.equip(p, 3);
        }
        break;
      case "pickup": {
        const j = s.drops.findIndex(
          (d) =>
            dist(p, d) < 2 &&
            Math.abs(p.y - d.y) < 1.5 &&
            visible(this.map, eye(p), { ...d, y: d.y + 0.3 }),
        );
        if (j >= 0) {
          const d = s.drops.splice(j, 1)[0],
            slot = guns[d.item.id].slot;
          if (p.bag[slot]) s.drops.push({ ...pos(p), item: p.bag[slot] });
          p.bag[slot] = d.item;
          p.load = 0;
          this.equip(p, slot);
        }
      }
    }
  }
  damage(p: Unit, q: Unit, n: number, id: string, part = "body") {
    if (!q.hp || (q.team === p.team && p !== q)) return;
    if (part === "head") n *= 3.7;
    if (part === "leg") n *= 0.7;
    if (q.armor && part !== "leg" && (part !== "head" || q.helmet)) {
      const a = Math.min(q.armor, Math.ceil(n * 0.35));
      q.armor -= a;
      n -= a;
    }
    q.hp = Math.max(0, q.hp - Math.ceil(n));
    this.events.push({
      ev: "hit",
      from: p.id,
      to: q.id,
      head: part === "head",
    });
    if (!q.hp) {
      q.d++;
      if (p !== q) {
        p.k++;
        p.cash = Math.min(16000, p.cash + 300);
        if (!this.rank) this.state.score[p.team]++;
      }
      this.ctrl(q).respawn = this.now + 1;
      this.events.push({
        ev: "kill",
        a: p.name,
        b: q.name,
        gun: id,
        head: part === "head",
      });
      this.carrier();
    }
  }
  shoot(p: Unit) {
    const c = this.ctrl(p),
      it = p.held,
      w = guns[it.id],
      i = c.input;
    if (c.next > this.now || p.load || p.slot === 5) return;
    if (!it.ammo) {
      this.reload(p);
      return;
    }
    if (this.now - c.next > 0.24) c.burst = 0;
    c.next = this.now + w.period;
    const origin = eye(p);
    if (w.slot === 4) {
      const dir = direction(p.yaw, p.pitch + 0.13);
      const body = this.world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(origin.x, origin.y, origin.z)
          .setLinvel(dir.x * 16, dir.y * 16, dir.z * 16)
          .setCcdEnabled(true),
      );
      this.world.createCollider(
        R.ColliderDesc.ball(0.09).setRestitution(0.45).setFriction(0.6),
        body,
      );
      this.flying.push({ body, owner: p, kind: it.id, end: this.now + 1.65 });
      delete p.bag[4];
      this.equip(p, p.bag[1] ? 1 : p.bag[2] ? 2 : 3);
      return;
    }
    if (w.slot < 3 && this.rules.mode !== "practice") it.ammo--;
    const k = Math.min(9, c.burst++),
      spread =
        w.spread * (i.aim ? 0.64 : 1) +
        (p.ground ? Math.hypot(p.vx, p.vz) * 0.004 : 0.065) +
        (it.id === "sniper" && !i.aim ? 0.04 : 0);
    for (let j = 0; j < w.pellets; j++) {
      const dir = direction(
        p.yaw + random(spread) + w.pattern[k] * k,
        p.pitch + random(spread) + w.kick * k * 0.32,
      );
      let length = Math.min(
          w.slot === 3 ? 1.95 : 140,
          wall(this.map, origin, dir),
        ),
        victim: Unit | undefined,
        part = "";
      for (const q of this.units)
        if (q !== p && q.hp && q.team !== p.team) {
          const hist = this.ctrl(q).history,
            back = p.bot ? 0 : Math.min(12, Math.round(p.ping * 0.032) + 3);
          const h = hit(origin, dir, hist[hist.length - back] ?? q);
          if (h.t < length) {
            length = h.t;
            victim = q;
            part = h.part;
          }
        }
      if (j === 0)
        this.events.push({
          ev: "shot",
          id: p.id,
          gun: it.id,
          start: origin,
          end: advance(origin, dir, length),
          hit: !!victim,
        });
      if (victim) this.damage(p, victim, w.damage, it.id, part);
    }
    for (const b of this.units)
      if (b.bot && b.team !== p.team && dist(p, b) < 22) {
        this.ctrl(b).heard = pos(p);
        this.ctrl(b).heardAt = this.now;
      }
  }
  grenades() {
    const s = this.state;
    if (this.flying.length) this.world.step();
    s.projectiles = [];
    for (const g of [...this.flying]) {
      const e = { ...pos(g.body.translation()), kind: g.kind, end: g.end };
      if (this.now < g.end) {
        s.projectiles.push(e);
        continue;
      }
      this.world.removeRigidBody(g.body);
      this.flying.splice(this.flying.indexOf(g), 1);
      e.end = this.now + ({ fire: 6, smoke: 13, decoy: 7 }[e.kind] ?? 0.36);
      s.effects.push(e);
      this.events.push({ ev: "blast", ...e });
      if (e.kind === "fire") this.fires.set(e, g.owner);
      for (const p of this.units)
        if (p.hp && visible(this.map, e, eye(p))) {
          const d = dist(p, e);
          if (e.kind === "frag" && d < 7)
            this.damage(g.owner, p, 115 * (1 - d / 7), e.kind);
          if (e.kind === "flash" && d < 14)
            p.flash = this.now + 3 * (1 - d / 14);
        }
    }
    s.effects = s.effects.filter((e) => {
      if (e.end < this.now) {
        this.fires.delete(e);
        return false;
      }
      if (e.kind === "fire" && Math.floor(this.now * 64) % 8 === 0)
        for (const p of this.units)
          if (dist(p, e) < 3 && visible(this.map, e, eye(p)))
            this.damage(this.fires.get(e)!, p, 7, "fire");
      if (e.kind === "decoy" && Math.floor(this.now * 64) % 17 === 0)
        this.events.push({ ev: "shot", id: 0, gun: "rifle", start: e, end: e });
      return true;
    });
  }
  bot(p: Unit) {
    const c = this.ctrl(p),
      i = c.input,
      s = this.state,
      level = this.rules.level;
    if (c.think > this.now) return;
    c.think = this.now + 0.125;
    const enemies = this.units
      .filter((q) => q.hp && q.team !== p.team)
      .sort((a, b) => dist(p, a) - dist(p, b));
    const q = enemies.find(
      (q) =>
        visible(this.map, eye(p), eye(q)) &&
        !s.effects.some(
          (e) => e.kind === "smoke" && dist(p, e) + dist(q, e) < dist(p, q) + 1,
        ),
    );
    const goal = s.device ?? this.map.sites[Math.abs(p.id) % 2];
    i.use =
      this.rank &&
      (p.id === s.carrier || (!!s.device && p.team !== s.attack)) &&
      dist(goal, p) < (s.device ? 1.9 : 2.9);
    if (!p.held.ammo) {
      if (!p.held.reserve) this.equip(p, p.slot === 1 ? 2 : 3);
      else this.reload(p);
    }
    i.fire = false;
    i.f = 0;
    i.r = 0;
    i.pitch = 0;
    if (i.use || p.flash > this.now) return;
    if (q && !p.load) {
      if (c.target !== q.id) c.notice = this.now + [0.9, 0.45, 0.23][level];
      c.target = q.id;
      const d = dist(p, q),
        err = [0.11, 0.055, 0.022][level];
      i.yaw = Math.atan2(q.x - p.x, p.z - q.z) + random(err);
      i.pitch = Math.atan2(eye(q).y - eye(p).y - 0.38, d) + random(err * 0.55);
      i.fire = this.now >= c.notice;
      i.r = Math.sin(this.now * 2 + p.id) * 0.4;
      if (p.slot === 3) i.f = 1;
      return;
    }
    c.target = 0;
    let dest: Point = this.rank
      ? goal
      : c.heard && this.now - c.heardAt < 3
        ? c.heard
        : (enemies[0] ?? goal);
    if (p.load && q) {
      const cover = this.map.blocks
        .filter((b) => b.h > 1.3 && Math.abs(b.x) < 22 && Math.abs(b.z) < 22)
        .sort((a, b) => dist(p, a) - dist(p, b))[0];
      const dx = cover.x - q.x,
        dz = cover.z - q.z;
      dest =
        Math.abs(dx) > Math.abs(dz)
          ? { x: cover.x + Math.sign(dx) * (cover.w / 2 + 0.9), z: cover.z }
          : { x: cover.x, z: cover.z + Math.sign(dz) * (cover.d / 2 + 0.9) };
    }
    const pt = this.nav.next(p, dest);
    i.yaw = Math.atan2(pt.x - p.x, p.z - pt.z);
    i.f = dist(p, dest) > 0.6 ? 1 : 0;
  }
  end(team: number, why: string) {
    const s = this.state;
    if (this.rank) s.score[team]++;
    const done =
      !this.rank ||
      (Math.max(...s.score) >= 13 && Math.abs(s.score[0] - s.score[1]) >= 2);
    s.result =
      (team < 0 ? "Ничья" : team === 0 ? "Победа «Севера»" : "Победа «Юга»") +
      " · " +
      why;
    s.phase = done ? "done" : "end";
    s.time = done ? 12 : 5;
    for (const p of this.units)
      p.cash = Math.min(16000, p.cash + (team === p.team ? 3200 : 2000));
  }
  reset() {
    const s = this.state;
    s.round++;
    s.phase = "buy";
    s.time = 15;
    s.device = null;
    s.carrier = 0;
    s.drops = [];
    s.effects = [];
    s.projectiles = [];
    s.result = "";
    this.fires.clear();
    for (const g of this.flying) this.world.removeRigidBody(g.body);
    this.flying = [];
    const swap = s.round === 13 || s.round > 24;
    if (swap) s.attack = 1 - s.attack;
    for (const p of this.units) {
      if (swap) p.cash = s.round > 24 ? 10000 : 1000;
      this.spawn(p, swap);
    }
    this.carrier();
  }
  tick() {
    const s = this.state;
    s.now += dt;
    s.time -= dt;
    if (s.phase === "done") {
      if (s.time <= 0) this.closed = true;
      return;
    }
    if (s.phase === "end") {
      if (s.time <= 0) this.reset();
      return;
    }
    if (s.phase === "buy" && s.time <= 0) {
      s.phase = "live";
      s.time = 105;
    }
    for (const p of this.units) {
      const c = this.ctrl(p);
      if (!p.hp) {
        if (!this.rank && this.now >= c.respawn) this.spawn(p);
        continue;
      }
      if (p.bot) this.bot(p);
      const i = c.input;
      if (!p.bot && this.now - c.last > 0.35)
        Object.assign(i, idle, { seq: i.seq, yaw: p.yaw, pitch: p.pitch });
      p.yaw = i.yaw;
      p.pitch = i.pitch;
      p.seq = i.seq;
      if (p.load && p.load <= this.now) {
        const n = Math.min(guns[p.held.id].mag - p.held.ammo, p.held.reserve);
        p.held.ammo += n;
        p.held.reserve -= n;
        p.load = 0;
      }
      if (!this.live) continue;
      move(p, i, this.map, dt, p.slot === 3 ? 6.1 : 5.5);
      c.history.push({ ...p });
      if (c.history.length > 14) c.history.shift();
      if (
        p.ground &&
        !p.duck &&
        !i.walk &&
        Math.hypot(p.vx, p.vz) > 2.8 &&
        c.step < this.now
      ) {
        c.step = this.now + 0.365;
        this.events.push({ ev: "step", ...pos(p), wood: p.y > 0 });
      }
      if (i.fire && !i.use) this.shoot(p);
      const plant =
        p.id === s.carrier && this.map.sites.some((a) => dist(a, p) < 3);
      const stop =
        s.device &&
        p.team !== s.attack &&
        dist(p, s.device) < 2 &&
        visible(this.map, eye(p), { ...s.device, y: s.device.y + 0.2 });
      p.action =
        this.rank &&
        i.use &&
        p.ground &&
        (plant || stop) &&
        Math.hypot(p.vx, p.vz) < 0.5
          ? p.action + dt / (plant ? 3 : 5)
          : 0;
      if (p.action >= 1) {
        if (stop) {
          this.end(1 - s.attack, "Устройство отключено");
          return;
        }
        s.device = pos(p);
        s.time = 40;
        this.carrier();
        p.action = 0;
      }
    }
    if (!this.live) return;
    this.grenades();
    if (!this.rank) {
      if (s.time <= 0)
        this.end(
          Math.sign(s.score[1] - s.score[0]) === 0
            ? -1
            : +(s.score[1] > s.score[0]),
          "Время вышло",
        );
      return;
    }
    if (s.time <= 0)
      this.end(
        s.device ? s.attack : 1 - s.attack,
        s.device ? "Устройство сработало" : "Время вышло",
      );
    else if (!this.units.some((p) => p.team === s.attack && p.hp) && !s.device)
      this.end(1 - s.attack, "Атака остановлена");
    else if (!this.units.some((p) => p.team !== s.attack && p.hp))
      this.end(s.attack, "Защита устранена");
  }
  dispose() {
    this.world.free();
  }
}

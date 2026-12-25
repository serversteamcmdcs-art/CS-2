import R from "@dimforge/rapier3d-compat";
import test from "node:test";
import assert from "node:assert/strict";
import { Room } from "../apps/server/room";
import { idle } from "../packages/shared";
await R.init();
function setup() {
  const r = new Room({
    t: "join",
    mode: "rank",
    map: 0,
    bots: 0,
    mins: 1,
    pass: "",
    code: "",
    level: 0,
    private: true,
  });
  const a = r.add(1, "One", "Графит"),
    b = r.add(2, "Two", "Кобальт");
  return { a, b, r };
}
test("Проверка покупки, возврата, темпа стрельбы и урона", () => {
  const { r, a, b } = setup();
  assert.equal(r.buy(a, "rifle"), false);
  a.cash = 4000;
  assert(r.buy(a, "rifle"));
  assert.equal(a.cash, 1300);
  r.handle(a, { t: "sell" });
  assert.equal(a.cash, 4000);
  r.handle(a, { t: "sell" });
  assert.equal(a.cash, 4000);
  r.buy(a, "rifle");
  r.state.phase = "live";
  assert.equal(r.buy(a, "armor"), false);
  Object.assign(a, { x: 0, z: 22 });
  Object.assign(b, { x: 0, z: 18 });
  for (let i = 0; i < 16; i++) r.tick();
  r.handle(a, { t: "input", ...idle, seq: 1, fire: true });
  r.tick();
  assert.equal(b.hp, 0);
  assert.equal(a.held.ammo, 29);
  r.shoot(a);
  assert.equal(a.held.ammo, 29);
  assert.equal(r.state.phase, "end");
  assert.deepEqual(r.state.score, [1, 0]);
  r.dispose();
});
test("Установка и отключение устройства, смена сторон", () => {
  const { r, a, b } = setup();
  r.state.phase = "live";
  Object.assign(a, r.map.sites[0]);
  Object.assign(b, r.map.sites[0]);
  for (let seq = 1; seq <= 520; seq++) {
    r.handle(seq <= 193 ? a : b, { t: "input", ...idle, seq, use: true });
    r.tick();
    if (seq === 195) assert(r.state.device);
  }
  assert.deepEqual(r.state.score, [0, 1]);
  r.state.round = 12;
  r.reset();
  assert.equal(r.state.attack, 1);
  assert.equal(r.state.carrier, b.id);
  r.dispose();
});
test("Rapier — бросок, полёт, таймер, дым", () => {
  const { r, a } = setup();
  assert(r.buy(a, "smoke"));
  r.state.phase = "live";
  r.shoot(a);
  r.tick();
  assert.equal(r.state.projectiles.length, 1);
  assert(!a.bag[4]);
  for (let i = 0; i < 110; i++) r.tick();
  assert.equal(r.state.effects[0].kind, "smoke");
  assert(r.state.effects[0].y >= 0);
  assert.equal(r.state.projectiles.length, 0);
  r.dispose();
});
test("Симуляция 5 на 5 и выбор победителя в овертайме", () => {
  const r = new Room({
    t: "join",
    mode: "rank",
    map: 2,
    bots: 9,
    mins: 5,
    pass: "",
    code: "",
    level: 1,
    private: false,
  });
  r.add(1, "One", "Графит");
  assert.equal(r.units.filter((v) => v.team === 0).length, 5);
  for (let i = 0; i < 64 * 24; i++) r.tick();
  assert(r.units.some((p) => p.bot && Math.abs(p.z) < 18));
  r.state.score = [12, 12];
  r.end(0, "");
  assert.equal(r.state.phase, "end");
  r.reset();
  r.end(0, "");
  assert.equal(r.state.phase, "done");
  r.dispose();
});
import { encodeSnapshot, decodeSnapshot } from "../packages/protocol/snapshot";
test("Упакованный снимок — все поля, точность до миллиметра", () => {
  const { r, a } = setup();
  a.x = 2.34521;
  const player = decodeSnapshot(encodeSnapshot(r.state)).players[0];
  assert.deepEqual(Object.keys(player).sort(), Object.keys(a).sort());
  assert.equal(a.x, 2.34521);
  assert.equal(player.x, 2.345);
  assert.equal(player.bag[5].id, "device");
  r.dispose();
});

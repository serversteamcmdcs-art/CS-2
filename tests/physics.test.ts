import test from "node:test";
import assert from "node:assert/strict";
import { arenas } from "../packages/game-config/maps";
import { move, hit, wall } from "../packages/game-engine";
import { dt, idle } from "../packages/shared";
for (const a of arenas)
  test(a.name + " — движение, стена, прыжок", () => {
    const p = {
      x: 0,
      z: 21,
      y: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      ground: true,
      duck: false,
    };
    for (let i = 0; i < 160; i++) move(p, { ...idle, f: -1 }, a, dt);
    assert(p.z > 23.5 && p.z < 23.7);
    move(p, { ...idle, jump: true }, a, dt);
    assert(p.y > 0);
    for (let i = 0; i < 80; i++) move(p, idle, a, dt);
    assert.equal(p.y, 0);
    const d = { x: 0, y: 0, z: 1 },
      o = { x: 0, z: 20, y: 1.62 };
    assert.equal(hit(o, d, p).part, "head");
    assert.equal(wall(a, o, d), 4);
  });

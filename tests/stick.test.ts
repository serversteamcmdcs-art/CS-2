import { test } from "node:test";
import assert from "node:assert/strict";
import { stick } from "../apps/client/stick";
test("Джойстик игнорирует дрожание у центра", () => {
  for (const a of [stick(0, 0, 50), stick(2, -3, 50), stick(1, 1, 0)])
    assert.deepEqual(a, { f: 0, r: 0, x: 0, y: 0 });
});
test("Направление, сила и ограничение радиуса джойстика", () => {
  const half = stick(0, -25, 50);
  assert(half.f > 0.4 && half.f < 0.5 && half.r === 0);
  const full = stick(-300, -400, 50);
  assert.equal(full.f, 0.8);
  assert.equal(full.r, -0.6);
  assert.equal(Math.hypot(full.x, full.y), 50);
  assert.equal(stick(0, 50, 50).f, -1);
});

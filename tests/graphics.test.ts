import { test } from "node:test";
import assert from "node:assert/strict";
import { budget, estimate, Resolution, tiers } from "../apps/client/quality";
test("Начальные профили и резервный выбор", () => {
  assert.equal(
    estimate("ANGLE (NVIDIA GeForce GTX 760 Direct3D11)", 16384, 8),
    1,
  );
  assert.equal(estimate("Intel(R) HD Graphics 4600", 8192, 8), 0);
  assert.equal(estimate("SwiftShader", 8192, 16), 0);
  assert.equal(estimate("NVIDIA RTX 4080", 16384, 16), 4);
  assert.equal(estimate("GeForce RTX 5070", 16384, 12), 4);
  assert.equal(estimate("NVIDIA RTX 3060", 16384, 8), 3);
  assert.equal(estimate("AMD Radeon RX 7900 XT", 16384, 16), 4);
  assert.equal(estimate("Intel(R) UHD Graphics 620", 8192, 8), 1);
  assert.equal(estimate("unknown", 8192, 8), 2);
});
test("Лимиты пикселей, включая HiDPI и ультраширокие дисплеи", () => {
  for (const [i, q] of tiers.entries())
    for (const [x, y] of [
      [1920, 1080],
      [4096, 2160],
      [5120, 1440],
      [800, 600],
    ]) {
      const [w, h] = budget(x, y, 2, i, 1.25, 1, 4096);
      assert(w * h <= q.pixels && w <= 4096 && h > 0);
    }
});
test("Автомасштаб игнорирует короткий скачок, снижает нагрузку и восстанавливается", () => {
  const r = new Resolution();
  for (let i = 0; i < 3; i++) r.sample(12, 60, 60);
  assert.equal(r.factor, 1);
  for (let i = 0; i < 20; i++) r.sample(12, 60, 60);
  assert.equal(r.factor, 0.62);
  for (let i = 0; i < 60; i++) r.sample(60, 60, 60);
  assert.equal(r.factor, 1);
});

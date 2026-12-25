import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { Motion } from "../apps/client/motion";
import { guns } from "../packages/game-config/weapons";
import type { Player } from "../packages/shared";
function fixture() {
  const rig = new T.Group(),
    gun = new T.Group(),
    arms = new T.Group(),
    mag = new T.Group(),
    hand = new T.Group();
  rig.add(gun, arms);
  gun.add(mag);
  arms.add(hand);
  mag.userData.base = mag.position.clone();
  hand.userData.home = hand.position.clone();
  gun.userData.Magazine = mag;
  arms.userData.support = hand;
  const motion = new Motion();
  const player = { ground: true, vx: 0, vz: 0, load: 0 } as Player;
  const step = (now: number) =>
    motion.pose(
      rig,
      player,
      "rifle",
      0,
      0,
      now * 1000,
      1 / 60,
      now,
      0,
      0,
      0,
      0,
      1,
    );
  return { player, motion, mag, hand, step };
}
test("Смена магазина и возврат опорной руки после отмены", () => {
  const { player, mag, hand, step } = fixture();
  player.load = 10 + guns.rifle.reload;
  step(10 + guns.rifle.reload * 0.41);
  assert(mag.position.y < -0.2 && hand.position.y < -0.25);
  player.load = 0;
  step(11.1);
  assert.equal(mag.position.length(), 0);
  assert.equal(hand.position.length(), 0);
});
test("Затухание отдачи и движения при приземлении", () => {
  const { motion, player, step } = fixture();
  player.ground = false;
  step(10);
  player.ground = true;
  motion.fire("rifle");
  step(10.016);
  assert(motion.recoil > 0 && motion.land > 0);
  for (let i = 2; i <= 100; i++) step(10 + i / 60);
  assert(Math.abs(motion.recoil) < 0.0001 && motion.land < 0.0001);
});

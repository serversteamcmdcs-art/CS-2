import * as T from "three";
import type { Player } from "../../packages/shared";
import { guns } from "../../packages/game-config/weapons";

const { clamp, smoothstep, damp } = T.MathUtils;
const bell = (v: number, a: number, b: number, c: number, d: number) =>
  smoothstep(v, a, b) * (1 - smoothstep(v, c, d));
export class Motion {
  phase = 0;
  stride = 0;
  land = 0;
  wasAir = false;
  recoil = 0;
  recoilSpeed = 0;
  sway = 0;
  tilt = 0;
  lastYaw = 0;
  lastPitch = 0;
  sinceShot = 100;
  reset() {
    this.land = this.recoilSpeed = this.recoil = this.sway = this.tilt = 0;
    this.wasAir = false;
  }
  fire(id: string) {
    this.recoilSpeed += Math.min(48, 15 + guns[id].kick * 900);
    this.sinceShot = 0;
  }
  pose(
    rig: T.Group,
    player: Player,
    id: string,
    yaw: number,
    pitch: number,
    t: number,
    dt: number,
    now: number,
    ads: number,
    lift: number,
    inspect: number,
    offset: number,
    motion: number,
  ) {
    const w = guns[id],
      long = w.slot === 1;
    const speed = Math.hypot(player.vx, player.vz);
    this.stride = damp(
      this.stride,
      player.ground ? Math.min(1, speed / 5.5) : 0,
      11,
      dt,
    );
    this.phase += speed * dt * 2.67;
    if (this.wasAir && player.ground) this.land = 0.047;
    this.wasAir = !player.ground;
    this.land = damp(this.land, 0, 12, dt);
    const side = player.vx * Math.cos(yaw) + player.vz * Math.sin(yaw);
    this.tilt = damp(
      this.tilt,
      clamp((pitch - this.lastPitch) / Math.max(0.005, dt), -2, 2) * 0.025,
      12,
      dt,
    );
    this.sway = damp(
      this.sway,
      clamp((yaw - this.lastYaw) / Math.max(0.005, dt), -2, 2) * 0.034,
      10,
      dt,
    );
    this.lastYaw = yaw;
    this.lastPitch = pitch;
    this.sinceShot += dt;
    for (let left = dt; left > 0; left -= 0.006) {
      const step = Math.min(left, 0.006);
      this.recoilSpeed += (-680 * this.recoil - 42 * this.recoilSpeed) * step;
      this.recoil = clamp(this.recoil + this.recoilSpeed * step, -0.1, 1.2);
    }
    const k = this.recoil,
      relax = (1 - ads) * motion;
    const bob = this.stride * relax,
      cycle = this.phase;
    const breathing = Math.sin(t * 0.0024) * 0.003 * relax;
    const progress = player.load
      ? clamp(1 - (player.load - now) / w.reload, 0, 1)
      : 0;
    const reload = bell(progress, 0, 0.17, 0.78, 1);
    const checking =
      bell(t - inspect, 0, 430, 1080, 1620) * (1 - ads) * (1 - reload);
    const slash =
      id === "knife"
        ? Math.sin(Math.PI * clamp(this.sinceShot / 0.32, 0, 1))
        : 0;
    const draw = 1 - smoothstep(t - lift, 0, 285);
    rig.position.set(
      (0.202 + offset) * (1 - ads) +
        Math.sin(cycle) * 0.015 * bob -
        0.07 * checking -
        0.28 * slash +
        relax * this.sway * 0.4 +
        0.025 * reload,
      -0.166 -
        0.014 * Math.cos(cycle * 2) * bob -
        0.06 * reload -
        0.34 * draw +
        0.009 * k +
        0.05 * checking +
        breathing -
        this.land * relax -
        0.025 * slash +
        0.018 * ads,
      (long ? (id === "sniper" ? -0.78 : -0.65) : -0.48) +
        k * 0.048 -
        0.05 * ads -
        0.06 * reload -
        0.13 * slash,
    );
    rig.rotation.set(
      0.036 +
        0.102 * k -
        0.26 * reload -
        0.35 * draw -
        0.6 * slash +
        this.tilt * relax,
      0.118 * (1 - ads) -
        checking * 1.03 +
        0.12 * reload +
        0.7 * slash +
        this.sway * relax,
      -0.044 * (1 - ads) +
        0.68 * reload -
        0.13 * draw +
        0.15 * checking -
        0.018 * side * relax +
        0.03 * Math.sin(cycle) * bob,
    );
    const [gun, arms] = rig.children;
    if (!gun || !arms) return;
    const remove = bell(progress, 0.16, 0.38, 0.49, 0.65);
    const bolt =
      bell(this.sinceShot, 0, 0.033, 0.044, 0.106) +
      bell(progress, 0.68, 0.76, 0.78, 0.88);
    const pump = bell(this.sinceShot, 0.07, 0.24, 0.3, 0.46);
    const parts = gun.userData;
    for (const [name, value] of [
      ["Bolt", bolt * 0.046],
      ["Pump", pump * 0.087],
      ["Magazine", remove * 0.235],
    ] as const) {
      const o = parts[name];
      if (!o) continue;
      o.position.copy(o.userData.base);
      if (name === "Magazine") {
        o.position.y -= value;
        o.position.z += value * 0.18;
        o.rotation.z = -remove * 0.18;
      } else o.position.z += value;
    }
    const support = arms.userData.support;
    if (support) {
      const reach = bell(progress, 0, 0.16, 0.62, 0.83);
      support.position.copy(support.userData.home);
      support.position.y -= reach * 0.1 + remove * 0.235;
      support.position.z +=
        reach * (0.1 - support.userData.home.z) + remove * 0.04 + pump * 0.087;
      support.rotation.z = -0.2 * reach;
    }
  }
}
export function glowMap(smoke = false) {
  const image = document.createElement("canvas");
  image.width = image.height = 128;
  const ctx = image.getContext("2d")!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.27, smoke ? "#fffffff8" : "#ffb031aa");
  g.addColorStop(0.65, smoke ? "#ffffffa0" : "#ff832520");
  g.addColorStop(1, "#ffffff00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(image);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

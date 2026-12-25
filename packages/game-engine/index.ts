import { type Arena, type Block } from "../game-config/maps";
import { type Body, type Vec, type Input, dist } from "../shared";
export function overlaps(p: { x: number; z: number }, b: Block, r = 0.32) {
  return Math.abs(p.x - b.x) < b.w / 2 + r && Math.abs(p.z - b.z) < b.d / 2 + r;
}
export function move(p: Body, i: Input, map: Arena, t: number, speed = 5.5) {
  const sin = Math.sin(i.yaw),
    cos = Math.cos(i.yaw);
  p.duck = i.duck;
  const v =
    (speed * (i.duck ? 0.39 : i.walk ? 0.48 : i.aim ? 0.64 : 1)) /
    Math.max(1, Math.hypot(i.f, i.r));
  const alpha = Math.min(1, t * (p.ground ? 17 : 4));
  p.vx += ((i.r * cos + i.f * sin) * v - p.vx) * alpha;
  p.vz += ((i.r * sin - i.f * cos) * v - p.vz) * alpha;
  const ladder = map.ladders.find((l) => dist(p, l) < 0.76);
  if (ladder && i.f > 0 && p.y < 1.8) p.vy = 3.5;
  else if (i.jump && p.ground) p.vy = 5.6;
  p.vy -= 16 * t;
  const step = p.ground ? 0.325 : 0.025;
  for (const a of ["x", "z"] as const) {
    const vel = a === "x" ? "vx" : "vz",
      prev = p[a];
    p[a] += p[vel] * t;
    if (map.blocks.some((b) => b.h > p.y + step && overlaps(p, b))) {
      p[a] = prev;
      p[vel] = 0;
    }
  }
  let floor = 0;
  for (const b of map.blocks)
    if (overlaps(p, b) && b.h <= p.y + step) floor = Math.max(floor, b.h);
  p.y += p.vy * t;
  p.ground = p.y <= floor;
  if (p.ground) {
    p.y = floor;
    p.vy = 0;
  }
}
export const direction = (yaw: number, pitch: number) => ({
  x: Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});
export const advance = (o: Vec, d: Vec, t: number) => ({
  x: o.x + d.x * t,
  y: o.y + d.y * t,
  z: o.z + d.z * t,
});
export function ray(o: Vec, d: Vec, b: Block, base = 0) {
  let lo = 0,
    hi = Infinity;
  for (const a of ["x", "y", "z"] as const) {
    const c = a === "y" ? base + b.h * 0.5 : b[a],
      w = (a === "x" ? b.w : a === "y" ? b.h : b.d) * 0.5;
    const t = (c - w - o[a]) / (d[a] || 1e-10),
      u = (c + w - o[a]) / (d[a] || 1e-10);
    lo = Math.max(lo, Math.min(t, u));
    hi = Math.min(hi, Math.max(t, u));
    if (hi < lo) return Infinity;
  }
  return lo;
}
export function wall(map: Arena, o: Vec, d: Vec) {
  let t = d.y < 0 ? -o.y / d.y : 150;
  for (const b of map.blocks) t = Math.min(t, ray(o, d, b));
  return Math.min(t, 150);
}
export function visible(map: Arena, a: Vec, b: Vec) {
  const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 0.001;
  return (
    wall(map, a, {
      x: (b.x - a.x) / l,
      y: (b.y - a.y) / l,
      z: (b.z - a.z) / l,
    }) >=
    l - 0.02
  );
}
export function hit(o: Vec, d: Vec, p: Body) {
  const h = p.duck ? 1.3 : 1.84;
  let t = Infinity,
    part = "";
  for (const [low, high, w, name] of [
    [0, 0.38, 0.48, "leg"],
    [0.38, 0.79, 0.64, "body"],
    [0.79, 1, 0.41, "head"],
  ] as const) {
    const r = ray(
      o,
      d,
      { x: p.x, z: p.z, w, d: w, h: (high - low) * h, type: name },
      p.y + low * h,
    );
    if (r < t) {
      t = r;
      part = name;
    }
  }
  return { t, part };
}

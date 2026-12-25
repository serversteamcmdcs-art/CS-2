export type Vec = { x: number; y: number; z: number };
export type Body = Vec & {
  vx: number;
  vy: number;
  vz: number;
  ground: boolean;
  duck: boolean;
};
export type Input = {
  seq: number;
  f: number;
  r: number;
  yaw: number;
  pitch: number;
  aim: boolean;
  walk: boolean;
  duck: boolean;
  jump: boolean;
  fire: boolean;
  use: boolean;
};
export const idle: Input = {
  seq: 0,
  f: 0,
  r: 0,
  yaw: 0,
  pitch: 0,
  aim: false,
  walk: false,
  duck: false,
  jump: false,
  fire: false,
  use: false,
};
export type Item = { id: string; ammo: number; reserve: number };
export type Player = Body & {
  id: number;
  name: string;
  team: number;
  hp: number;
  armor: number;
  helmet: boolean;
  cash: number;
  k: number;
  d: number;
  yaw: number;
  pitch: number;
  slot: number;
  bag: Record<number, Item>;
  load: number;
  action: number;
  skin: string;
  bot: boolean;
  ping: number;
  seq: number;
  flash: number;
  online: boolean;
};
export type Drop = Vec & { item: Item };
export type Effect = Vec & { kind: string; end: number };
export type Mode = "dm" | "rank" | "practice";
export type Snap = {
  code: string;
  map: number;
  mode: Mode;
  phase: "buy" | "live" | "end" | "done";
  round: number;
  score: number[];
  attack: number;
  time: number;
  now: number;
  players: Player[];
  drops: Drop[];
  effects: Effect[];
  projectiles: Effect[];
  device: Vec | null;
  carrier: number;
  result: string;
};
export const dist = (
  a: { x: number; z: number },
  b: { x: number; z: number },
) => Math.hypot(a.x - b.x, a.z - b.z);
export const pos = (p: Vec) => ({ x: p.x, y: p.y, z: p.z });
export const eye = (p: Body) => ({
  ...pos(p),
  y: p.y + (p.duck ? 1.06 : 1.61),
});
export const dt = 1 / 64;

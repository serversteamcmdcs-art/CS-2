import type { Player, Snap } from "../shared";
// Wire format v1. Keep server state at full precision. Only quantize the payload.
const fields = [
  "id",
  "name",
  "team",
  "hp",
  "armor",
  "helmet",
  "cash",
  "k",
  "d",
  "yaw",
  "pitch",
  "slot",
  "bag",
  "load",
  "action",
  "skin",
  "bot",
  "ping",
  "seq",
  "flash",
  "online",
  "x",
  "y",
  "z",
  "vx",
  "vy",
  "vz",
  "duck",
  "ground",
] as const satisfies readonly (keyof Player)[];
const scaled = new Set([
  "x",
  "y",
  "z",
  "vx",
  "vy",
  "vz",
  "yaw",
  "pitch",
  "action",
]);
export function encodeSnapshot(s: Snap) {
  return {
    ...s,
    players: s.players.map((p) =>
      fields.map((k) =>
        scaled.has(k) ? Math.round((p[k] as number) * 1000) : p[k],
      ),
    ),
  };
}
export function decodeSnapshot(s: ReturnType<typeof encodeSnapshot>): Snap {
  return {
    ...s,
    players: s.players.map((row) => {
      const p: any = {};
      for (let i = 0; i < fields.length; i++) {
        const k = fields[i];
        p[k] = scaled.has(k) ? (row[i] as number) / 1000 : row[i];
      }
      return p as Player;
    }),
  };
}

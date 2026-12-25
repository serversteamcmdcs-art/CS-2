import { z } from "zod";
const key = z.string().regex(/^[a-z]{1,14}$/);
const bool = z.boolean(),
  axis = z.number().min(-1).max(1);
export const packet = z.discriminatedUnion("t", [
  z.object({ t: z.literal("auth"), token: z.string().max(800) }),
  z.object({
    t: z.literal("join"),
    mode: z.enum(["rank", "dm", "practice"]),
    map: z.int().min(0).max(2),
    bots: z.int().min(0).max(9),
    level: z.int().min(0).max(2),
    private: bool,
    code: z.string().max(8),
    pass: z.string().max(48),
    mins: z.int().min(1).max(30),
  }),
  z.object({
    t: z.literal("input"),
    seq: z.int().min(0).max(2147483647),
    f: axis,
    r: axis,
    yaw: z.number().min(-1e5).max(1e5),
    pitch: z.number().min(-1.56).max(1.56),
    aim: bool,
    walk: bool,
    duck: bool,
    jump: bool,
    fire: bool,
    use: bool,
  }),
  z.object({
    t: z.enum(["reload", "drop", "sell", "leave", "quick", "pickup"]),
  }),
  z.object({ t: z.literal("slot"), n: z.int().min(1).max(5) }),
  z.object({ t: z.literal("buy"), key }),
  z.object({ t: z.literal("chat"), text: z.string().trim().min(1).max(180) }),
  z.object({
    t: z.literal("pcm"),
    ids: z.array(z.int()).min(1).max(9),
    bytes: z.instanceof(Uint8Array).refine((b) => b.byteLength === 1600),
  }),
  z.object({ t: z.literal("voice"), id: z.int(), data: z.string().max(12000) }),
  z.object({ t: z.literal("invite"), id: z.int() }),
  z.object({ t: z.literal("pong"), now: z.number() }),
]);
export type Packet = z.infer<typeof packet>;

import { inputMode, touchMode, read, save } from "./platform";
import { decodeSnapshot } from "../../packages/protocol/snapshot";
import { create } from "zustand";
import { pack, unpack } from "msgpackr";
import type { Snap } from "../../packages/shared";
import { audio } from "./audio";
export const defaults = {
  captureKeys: true,
  quality: 1,
  autoQuality: true,
  post: false,
  target: 45,
  motion: 1,
  adaptive: true,
  scale: 0.75,
  shadows: false,
  aa: false,
  far: 65,
  fps: 90,
  touchSens: 1,
  sens: 1,
  fov: 78,
  color: "#8bff91",
  size: 6,
  offset: 0,
  volume: 0.7,
  steps: 0.8,
  effects: 0.8,
  voice: 0.8,
  forward: "KeyW",
  back: "KeyS",
  left: "KeyA",
  right: "KeyD",
  reload: "KeyR",
  buy: "KeyB",
  use: "KeyE",
  jump: "Space",
  crouch: "ControlLeft",
  walk: "ShiftLeft",
  drop: "KeyG",
  inspect: "KeyF",
  quick: "KeyQ",
  mic: "KeyV",
};
export type Settings = typeof defaults;
function settings(src: Partial<Settings>, base: Settings = defaults): Settings {
  const cfg = { ...base, ...src };
  if (!Number.isInteger(cfg.quality) || cfg.quality < 0 || cfg.quality > 4) {
    cfg.quality = 1;
    cfg.autoQuality = true;
  }
  for (const [k, min, max] of [
    ["scale", 0.5, 1.25],
    ["fps", 30, 240],
    ["far", 45, 160],
    ["target", 30, 144],
    ["motion", 0, 1],
    ["touchSens", 0.3, 2.5],
  ] as const) {
    cfg[k] = Number.isFinite(cfg[k])
      ? Math.min(max, Math.max(min, cfg[k]))
      : defaults[k];
  }
  return cfg;
}
function localSettings() {
  try {
    return settings(JSON.parse(read("settings") || "{}"));
  } catch {
    return { ...defaults };
  }
}
export const use = create(() => ({
  token: read("token"),
  inputMode,
  touch: touchMode(inputMode),
  loadProgress: 0,
  assetError: false,
  software: false,
  me: null as any,
  connected: false,
  id: 0,
  s: null as Snap | null,
  panel: "",
  tab: false,
  chat: false,
  messages: [] as string[],
  feed: [] as string[],
  tip: "",
  invite: "",
  speaking: false,
  cfg: localSettings(),
  loading: false,
  hit: 0,
  hurt: 0,
  watch: 0,
  fps: 0,
  renderInfo: "",
}));
export const get = use.getState,
  set = use.setState;
let timeout: number;
export function toast(tip: string) {
  set({ tip });
  clearTimeout(timeout);
  timeout = window.setTimeout(() => set({ tip: "" }), 3400);
}
export async function api(op: string, data: any = {}) {
  const res = await fetch("/api/" + op, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + get().token,
    },
    body: JSON.stringify(data),
  });
  const r = await res.json();
  if (!res.ok) throw Error(r.error || "Сервер недоступен");
  return r;
}
let ws: WebSocket | undefined;
export function send(m: object) {
  if (ws?.readyState === 1) ws.send(pack(m));
}
const peers = new Map<number, RTCPeerConnection>(),
  audios = new Map<number, HTMLAudioElement>();
let stream: MediaStream | undefined;
let encoder: AudioWorkletNode | undefined,
  source: MediaStreamAudioSourceNode | undefined;
let moduleLoad: Promise<void> | undefined;
const cursor = new Map<number, number>();
async function setupRelay(mic: MediaStream) {
  const ctx = audio.ctx;
  if (!ctx?.audioWorklet) return;
  moduleLoad ??= ctx.audioWorklet.addModule("/voice-worklet.js");
  await moduleLoad;
  if (stream !== mic || encoder) return;
  source = ctx.createMediaStreamSource(mic);
  encoder = new AudioWorkletNode(ctx, "voice-frames");
  encoder.port.onmessage = (e) => {
    if (!pressed || !ws || ws.bufferedAmount > 24000) return;
    const { s, id } = get(),
      me = s?.players.find((v) => v.id === id);
    const ids = s?.players
      .filter(
        (p) =>
          p.online &&
          !p.bot &&
          p.id !== id &&
          p.team === me?.team &&
          peers.get(p.id)?.connectionState !== "connected",
      )
      .map((v) => v.id);
    if (ids?.length) send({ t: "pcm", ids, bytes: e.data });
  };
  source.connect(encoder).connect(ctx.destination);
}
function playFrame(id: number, bytes: Uint8Array) {
  const ctx = audio.ctx;
  if (!ctx || bytes.length !== 1600) return;
  const pcm = new Int16Array(bytes.slice().buffer),
    b = ctx.createBuffer(1, 800, 16000);
  const out = b.getChannelData(0),
    cfg = get().cfg;
  for (let j = 0; j < 800; j++)
    out[j] = (pcm[j] / 32768) * cfg.voice * cfg.volume;
  const when = Math.max(ctx.currentTime + 0.015, cursor.get(id) || 0);
  if (when > ctx.currentTime + 0.3) return;
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.connect(ctx.destination);
  src.start(when);
  cursor.set(id, when + 0.05);
}
function closePeer(id: number) {
  peers.get(id)?.close();
  peers.delete(id);
  audios.get(id)?.pause();
  audios.delete(id);
  cursor.delete(id);
}

async function peer(id: number) {
  if (peers.has(id)) return peers.get(id)!;
  const p = new RTCPeerConnection();
  peers.set(id, p);
  p.onicecandidate = (e) => {
    if (e.candidate)
      send({ t: "voice", id, data: JSON.stringify({ ice: e.candidate }) });
  };
  p.ontrack = (e) => {
    const el = new Audio();
    el.srcObject = e.streams[0];
    el.volume = get().cfg.voice;
    audios.set(id, el);
    el.play().catch(() => {});
  };
  if (stream) for (const track of stream.getTracks()) p.addTrack(track, stream);
  return p;
}
async function signal(id: number, data: string) {
  const v = JSON.parse(data),
    p = await peer(id);
  if (v.ice) await p.addIceCandidate(v.ice);
  else {
    await p.setRemoteDescription(v);
    if (v.type === "offer") {
      await p.setLocalDescription(await p.createAnswer());
      send({ t: "voice", id, data: JSON.stringify(p.localDescription) });
    }
  }
}
let pressed = false;
export async function talk(on: boolean) {
  pressed = on;
  try {
    if (on && !stream) {
      if (!navigator.mediaDevices?.getUserMedia || !audio.ctx) {
        toast("Для микрофона нужны разрешение и HTTPS");
        return;
      }
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!get().s || stream) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = mic;
      setupRelay(mic).catch(() =>
        toast("Резервная голосовая связь недоступна"),
      );
    }
    stream?.getTracks().forEach((t) => (t.enabled = pressed));
    set({ speaking: pressed });
    if (!pressed || !stream) return;
    const { s, id } = get(),
      me = s?.players.find((p) => p.id === id);
    for (const other of s?.players || [])
      if (!other.bot && other.id !== id && other.team === me?.team) {
        if (typeof RTCPeerConnection === "undefined") continue;
        const p = await peer(other.id);
        if (!p.getSenders().some((x) => x.track))
          p.addTrack(stream.getTracks()[0], stream);
        if (!p.localDescription || p.localDescription.type === "answer") {
          await p.setLocalDescription(await p.createOffer());
          send({
            t: "voice",
            id: other.id,
            data: JSON.stringify(p.localDescription),
          });
        }
      }
  } catch {
    toast("Проверьте доступ к микрофону и HTTPS");
    set({ speaking: false });
  }
}
function clear() {
  pressed = false;
  source?.disconnect();
  encoder?.disconnect();
  if (encoder) encoder.port.onmessage = null;
  source = undefined;
  encoder = undefined;
  cursor.clear();
  peers.forEach((p) => p.close());
  peers.clear();
  audios.forEach((a) => a.pause());
  audios.clear();
  stream?.getTracks().forEach((t) => t.stop());
  stream = undefined;
  if (document.pointerLockElement) document.exitPointerLock();
  set({
    s: null,
    panel: "",
    tab: false,
    chat: false,
    speaking: false,
    loading: false,
    id: 0,
    feed: [],
    messages: [],
  });
}
export const hooks = {
  frame: (s: Snap, events: any[]) => {
    window.dispatchEvent(
      new CustomEvent("snapshot", { detail: { s, events } }),
    );
  },
};
export async function login(op = "guest", name = "", pass = "") {
  const r = await api(op, { name, pass });
  save("token", r.token);
  set({ token: r.token });
  await connect();
}
export async function connect() {
  const token = get().token;
  if (!token) return login();
  try {
    const me = await api("me");
    set({ me, cfg: settings(me.settings, get().cfg) });
  } catch {
    save("token", "");
    set({ token: "" });
    if (token) return login();
    return;
  }
  ws?.close();
  const socket = (ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/game",
  ));
  socket.binaryType = "arraybuffer";
  socket.onopen = () => send({ t: "auth", token });
  socket.onclose = (e) => {
    if (ws !== socket) return;
    set({ connected: false, loading: false });
    clear();
    if (e.code === 4001 || e.code === 4003) {
      toast("Сеанс завершён. Войдите заново.");
      return;
    }
    toast("Связь потеряна. Повторное подключение…");
    setTimeout(() => {
      if (ws === socket) connect();
    }, 1600);
  };
  socket.onmessage = (e) => {
    const m = unpack(new Uint8Array(e.data));
    if (m.t === "ready") set({ connected: true });
    if (m.t === "ping") send({ t: "pong", now: m.now });
    // A server-side rejoin has no fresh user gesture. Wait for Resume.
    if (m.t === "joined")
      set({ id: m.id, panel: get().loading ? "" : "pause", loading: false });
    if (m.t === "left") {
      clear();
      api("me").then((me) => set({ me }));
    }
    if (m.t === "error") {
      toast(m.text);
      set({ loading: false });
      if (!get().s && document.pointerLockElement) document.exitPointerLock();
    }
    if (m.t === "invite") {
      set({ invite: m.code });
      toast(m.name + " приглашает в " + m.code);
    }
    if (m.t === "pcm") playFrame(m.id, m.bytes);
    if (m.t === "voice")
      signal(m.id, m.data).catch(() => toast("Голосовая связь недоступна"));
    if (m.t === "chat")
      set({ messages: [...get().messages.slice(-5), m.name + "   " + m.text] });
    if (m.t === "snap") {
      const s: Snap = decodeSnapshot(m.s);
      const local = s.players.find((p) => p.id === get().id);
      for (const [id, p] of peers)
        if (
          !s.players.some(
            (v) => v.id === id && v.online && v.team === local?.team,
          ) ||
          p.connectionState === "failed"
        )
          closePeer(id);
      hooks.frame(s, m.events);
      set({ s });
      for (const v of m.events) {
        if (v.ev === "kill") {
          const line = v.a + "   " + (v.head ? "◎" : "›") + "   " + v.b;
          set({ feed: [...get().feed.slice(-4), line] });
          setTimeout(
            () => set({ feed: get().feed.filter((l) => l !== line) }),
            4700,
          );
        }
        if (v.ev === "hit") {
          if (v.from === get().id) {
            set({ hit: performance.now() });
            audio.play("hit", get().cfg.volume);
          }
          if (v.to === get().id) set({ hurt: performance.now() });
        }
      }
    }
  };
}

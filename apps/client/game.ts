import * as T from "three";
import {
  KeyboardCapture,
  editable,
  intercept,
  type KeyboardAPI,
} from "./keyboard";
import { Finish } from "./post";
import { Motion, glowMap } from "./motion";
import { Resolution, estimate, budget, preset, tiers } from "./quality";
import {
  Operator,
  weapon,
  hands,
  disposeOwned,
  compactModels,
  propAsset,
  mountModel,
  fit,
} from "./models";
import { createMap, lighting } from "./arena";
import { get, set, send, talk, toast, use } from "./state";
import { audio } from "./audio";
import {
  eye,
  idle,
  dt,
  type Player,
  type Snap,
  type Input,
} from "../../packages/shared";
import { move } from "../../packages/game-engine";
import { arenas } from "../../packages/game-config/maps";
import { guns } from "../../packages/game-config/weapons";
export let canvas = document.getElementById("world") as HTMLCanvasElement;
import { Software } from "./software";
import { preload } from "./preload";
import { touchDevice } from "./platform";
function graphics() {
  try {
    if (new URLSearchParams(location.search).get("graphics") === "basic")
      return;
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: true,
      powerPreference: touchDevice ? "default" : "high-performance",
    });
    if (!gl) return;
    const renderer = new T.WebGLRenderer({
      context: gl,
      canvas,
      antialias: false,
      alpha: true,
    });
    renderer.autoClear = false;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.13;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    return renderer;
  } catch {
    return;
  }
}
const renderer = graphics();
function createBasic() {
  let ctx = canvas.getContext("2d");
  if (!ctx) {
    const replacement = document.createElement("canvas");
    replacement.id = "world";
    canvas.replaceWith(replacement);
    canvas = replacement;
    ctx = canvas.getContext("2d");
  }
  if (!ctx) {
    document.body.textContent =
      "Для FRONTIER включите Canvas или WebGL 2 в настройках браузера.";
    throw Error("No canvas");
  }
  return new Software(ctx);
}
const basic = renderer ? undefined : createBasic();
set({ software: !!basic });
const gl = renderer?.getContext();
const info = gl?.getExtension("WEBGL_debug_renderer_info");
const gpu =
  gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
const maxTexture = gl
  ? Math.min(
      gl.getParameter(gl.MAX_TEXTURE_SIZE),
      gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
    )
  : 2048;
const autoTier = basic
  ? 0
  : Math.min(
      touchDevice ? 1 : 4,
      estimate(gpu, maxTexture, navigator.hardwareConcurrency || 6),
    );
function resolvePreset() {
  const cfg = get().cfg;
  if (cfg.autoQuality) set({ cfg: { ...cfg, ...preset(autoTier) } });
  compactModels(get().cfg.quality < 2);
}
resolvePreset();
use.subscribe((v, p) => {
  if (v.cfg !== p.cfg) {
    if (v.cfg.autoQuality && (!p.cfg.autoQuality || v.cfg.quality !== autoTier))
      resolvePreset();
    compactModels(get().cfg.quality < 2);
  }
});
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  toast("Восстановление графики…");
});
canvas.addEventListener("webglcontextrestored", () => {
  set({ cfg: { ...get().cfg, ...preset(0), autoQuality: false } });
  mapId = -1;
  toast("Включён минимальный профиль");
});
const fin = new Finish(),
  motion = new Motion(),
  resolution = new Resolution();
void preload();
use.subscribe((v, p) => {
  if (v.cfg.quality !== p.cfg.quality) void preload();
});
const menu = new T.Scene(),
  showcase = new T.Group();
let hero: Operator | undefined;
menu.add(showcase);
lighting(menu, 1, true);
const rim = new T.PointLight(0xff982d, 8, 5);
rim.position.set(1, 1.9, -0.6);
menu.add(rim);
const blue = new T.PointLight(0x99deff, 3.8, 5);
blue.position.set(-1, 1, -0.55);
menu.add(blue);
// Keep distant depth values distinct. The hands have their own depth pass.
const camera = new T.PerspectiveCamera(42, 1, 0.12, 110),
  view = new T.Scene(),
  vc = new T.PerspectiveCamera(61, 1, 0.025, 3);
view.add(new T.HemisphereLight(0xffffff, 0x93989b, 2.1));
const lamp = new T.DirectionalLight(0xfff0dc, 2);
lamp.position.set(-3, 4, 1);
view.add(lamp);
const rig = new T.Group(),
  muzzle = new T.PointLight(0xff9a32, 0, 1.25);
const flash = new T.Sprite(
  new T.SpriteMaterial({
    map: glowMap(),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  }),
);
flash.scale.set(0.29, 0.19, 1);
view.add(rig, muzzle, flash);
const shotTimes = new Map<number, number>();
const fxSmoke = new T.SpriteMaterial({
  map: glowMap(true),
  color: 0x9ba1a2,
  transparent: true,
  opacity: 0.94,
  depthWrite: false,
});
const fxFlame = new T.SpriteMaterial({
  map: glowMap(),
  color: 0xffac4b,
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
});
const shadowMat = new T.MeshBasicMaterial({
  color: 0x10141c,
  transparent: true,
  opacity: 0.53,
  map: fxSmoke.map,
  depthWrite: false,
});
const shadowGeom = new T.PlaneGeometry(1.34, 1.12);
shadowGeom.rotateX(-Math.PI / 2);
const sight = new T.Frustum(),
  proj = new T.Matrix4(),
  sphere = new T.Sphere(),
  target = new T.Vector3();
const scope = document.createElement("div");
scope.className = "scope";
scope.hidden = true;
document.body.appendChild(scope);
let shadowSetting = false,
  lastShadow = 0,
  eyeHeight = 1.61;

muzzle.position.set(0.13, -0.09, -0.8);
let viewing = "",
  held = "",
  turn = -0.25,
  drag = false,
  scene: T.Scene | undefined,
  mapId = -1,
  room = "",
  quality = -1;
const figs = new Map<number, Operator>(),
  dynamic = new Map<string, T.Object3D>();
const keys = new Set<string>();
let yaw = 0,
  pitch = 0,
  aim = false,
  shoot = false,
  seq = 0,
  pred: Player | undefined,
  pending: Input[] = [],
  lastRound = -1,
  lastShot = 0,
  inspect = 0,
  switched = 0,
  zoom = 0,
  acc = 0,
  lastSnap = 0;
let prev: Snap | undefined, current: Snap | undefined;
export function preview(id = "", skin = "Графит") {
  if (basic) return;
  viewing = id;
  turn = id ? -Math.PI / 2 : -0.25;
  for (const x of [...showcase.children]) disposeOwned(x);
  if (id) {
    const o = weapon(id, skin);
    o.scale.setScalar(
      ({ 2: 3, 3: 2, 4: 4 } as Record<number, number>)[guns[id].slot] || 1.23,
    );
    showcase.add(o);
  }
}
const api = (navigator as Navigator & { keyboard?: KeyboardAPI }).keyboard;
const limited = () =>
  toast(
    "Часть сочетаний доступна браузеру. Если Ctrl+W закрывает вкладку, назначьте приседание на C.",
  );
const keyboard = new KeyboardCapture(
  typeof api?.lock === "function" && typeof api?.unlock === "function"
    ? api
    : undefined,
  limited,
);
let manualLook = false;
const pad = { f: 0, r: 0, duck: false, jump: false, use: false };
export function movePad(f: number, r: number) {
  pad.f = f;
  pad.r = r;
}
export function lookPad(dx: number, dy: number) {
  const k =
    (3.45 / Math.max(300, Math.min(innerWidth, innerHeight))) *
    get().cfg.touchSens *
    (1 - zoom * 0.6);
  yaw += dx * k;
  pitch = T.MathUtils.clamp(pitch - dy * k, -1.55, 1.55);
}
export function holdPad(
  key: "fire" | "jump" | "use" | "mic" | "duck" | "aim",
  on: boolean,
) {
  if (key === "fire") {
    shoot = on;
    if (on && pred && !pred.hp) set({ watch: get().watch + 1 });
  } else if (key === "aim") aim = on;
  else if (key === "mic") {
    void talk(on);
    return;
  } else {
    pad[key] = on;
    if (on && key === "use") send({ t: "pickup" });
  }
  emitInput();
}
export function openChat() {
  set({ chat: true, panel: "" });
  release();
}
export function inspectWeapon() {
  inspect = performance.now();
}
let session = false,
  ownsScreen = false,
  leaving = false,
  generation = 0;
function inControl() {
  const { s, panel, chat, connected } = get();
  return (
    !!s &&
    connected &&
    !leaving &&
    !panel &&
    !chat &&
    !document.hidden &&
    document.hasFocus() &&
    !get().touch &&
    (document.pointerLockElement === canvas || manualLook)
  );
}
function syncKeyboard() {
  void keyboard.sync(
    inControl() && get().cfg.captureKeys && !!document.fullscreenElement,
  );
}
function exitMatchScreen() {
  if (ownsScreen && document.fullscreenElement === document.documentElement) {
    void document.exitFullscreen().catch(() => {});
  }
  ownsScreen = false;
}
function enterMatchScreen() {
  if (!get().cfg.captureKeys) return;
  if (!api?.lock && !get().touch) {
    limited();
    return;
  }
  if (document.fullscreenElement) {
    syncKeyboard();
    return;
  }
  if (
    !document.fullscreenEnabled ||
    !document.documentElement.requestFullscreen
  ) {
    if (!get().touch) limited();
    return;
  }
  const id = generation;
  void document.documentElement
    .requestFullscreen()
    .then(() => {
      if (id !== generation || !session) {
        if (!session && document.fullscreenElement)
          void document.exitFullscreen().catch(() => {});
        return;
      }
      ownsScreen = true;
      syncKeyboard();
    })
    .catch(() => {
      if (id === generation && !get().touch) limited();
    });
}
export function startMatch() {
  generation++;
  session = true;
  leaving = false;
  // Pointer lock must be requested first, before fullscreen consumes the click.
  lock();
  enterMatchScreen();
}
export function lock() {
  audio.start();
  set({ panel: "", chat: false });
  if (get().touch) return;
  if (document.pointerLockElement === canvas) {
    syncKeyboard();
    return;
  }
  manualLook = false;
  if (!canvas.requestPointerLock) {
    fallbackMouse();
    return;
  }
  try {
    canvas.requestPointerLock()?.catch(fallbackMouse);
  } catch {
    fallbackMouse();
  }
}
function fallbackMouse() {
  if (
    !session ||
    leaving ||
    get().touch ||
    get().panel ||
    get().chat ||
    document.pointerLockElement
  )
    return;
  manualLook = true;
  toast(
    "Захват мыши недоступен. Ведите мышью по сцене, ЛКМ — огонь, Esc — меню.",
  );
}
document.addEventListener("pointerlockerror", fallbackMouse);
function resetInput() {
  keys.clear();
  manualLook = false;
  Object.assign(pad, { f: 0, r: 0, jump: false, duck: false, use: false });
  shoot = aim = drag = false;
  if (get().tab) set({ tab: false });
  void talk(false);
  void keyboard.sync(false);
}
function release() {
  resetInput();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  emitInput();
}
function finishControls() {
  generation++;
  session = false;
  leaving = true;
  release();
  exitMatchScreen();
}
export function leaveMatch() {
  finishControls();
  send({ t: "leave" });
}
export function panel(id: string) {
  set({ panel: id });
  release();
}
use.subscribe((v, p) => {
  if (
    (p.connected && !v.connected) ||
    (p.s && !v.s) ||
    (p.loading && !v.loading && !v.s && !v.id)
  ) {
    finishControls();
    if (v.s && !v.panel && !v.chat) set({ panel: "pause" });
    return;
  }
  if (v.s && !p.s) {
    session = true;
    leaving = false;
    syncKeyboard();
  }
});
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) {
    ownsScreen = false;
    if (inControl()) panel("pause");
  }
  syncKeyboard();
});
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === canvas) {
    manualLook = false;
    if (!session || leaving || get().touch || get().panel || get().chat) {
      release();
      return;
    }
    syncKeyboard();
  } else {
    resetInput();
    if (get().s && !get().chat && !get().panel) set({ panel: "pause" });
  }
});
function suspend() {
  if (get().s && !get().panel && !get().chat) panel("pause");
  else resetInput();
}
addEventListener("blur", suspend);
addEventListener("pagehide", suspend);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspend();
});
// Suppress the browser's default action without stopping game dispatch.
// Ctrl+W must still be crouch + forward. Key repeats are covered too.
for (const type of ["keydown", "keyup"] as const) {
  addEventListener(
    type,
    (e) => intercept(e, get().cfg.captureKeys && inControl()),
    {
      capture: true,
      passive: false,
    },
  );
}
addEventListener(
  "wheel",
  (e) => intercept(e, get().cfg.captureKeys && inControl()),
  {
    capture: true,
    passive: false,
  },
);
addEventListener("keydown", (e) => {
  const { s, cfg, chat, panel: open } = get();
  if (!s || chat || leaving || editable(e.target) || e.isComposing) return;
  if (open && (e.ctrlKey || e.altKey || e.metaKey)) return;
  if (e.code === "Tab" && !open) {
    e.preventDefault();
    set({ tab: true });
    return;
  }
  if (e.repeat) return;
  if (e.code === "Escape") {
    if (open) lock();
    else panel("pause");
    return;
  }
  if (e.code === cfg.buy && (!open || open === "buy")) {
    if (open === "buy") lock();
    else panel("buy");
    return;
  }
  if (
    e.code === "Enter" &&
    (!open || (open === "pause" && !(e.target instanceof HTMLButtonElement)))
  ) {
    e.preventDefault();
    set({ chat: true, panel: "" });
    release();
    return;
  }
  if (open) return;
  keys.add(e.code);
  if (/^Digit[1-5]$/.test(e.code)) send({ t: "slot", n: +e.code.slice(-1) });
  if (e.code === "Digit5" && s.carrier === get().id)
    toast("Устройство у вас. Удерживайте E на A или B");
  if (e.code === cfg.use) send({ t: "pickup" });
  if (e.code === cfg.inspect) inspect = performance.now();
  if (e.code === cfg.mic) void talk(true);
  for (const t of ["drop", "reload", "quick"] as const)
    if (e.code === cfg[t]) send({ t });
});
addEventListener("keyup", (e) => {
  keys.delete(e.code);
  if (e.code === "Tab") set({ tab: false });
  if (e.code === get().cfg.mic) void talk(false);
});
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onmousedown = (e) => {
  if (get().touch && get().s) return;
  if (!get().s) {
    drag = true;
    return;
  }
  if (!document.pointerLockElement && !manualLook) {
    lock();
    return;
  }
  if (!e.button) {
    shoot = true;
    emitInput();
    if (pred && !pred.hp) set({ watch: get().watch + 1 });
  }
  if (e.button === 2) aim = true;
};
addEventListener("mouseup", (e) => {
  if (get().touch && get().s) return;
  drag = false;
  if (e.button === 0) shoot = false;
  if (e.button === 2) aim = false;
});
addEventListener("mousemove", (e) => {
  if (drag && !get().s) turn += e.movementX * 0.01;
  if (
    (!document.pointerLockElement && !manualLook) ||
    Math.abs(e.movementX) > 480 ||
    Math.abs(e.movementY) > 360
  )
    return;
  const k = 0.002 * get().cfg.sens * (1 - zoom * 0.55);
  yaw += k * e.movementX;
  pitch = T.MathUtils.clamp(pitch - k * e.movementY, -1.55, 1.55);
});
function input(): Input {
  const c = get().cfg,
    down = (code: string) =>
      keys.has(code) && (!!document.pointerLockElement || manualLook);
  return {
    seq: ++seq,
    yaw,
    pitch,
    fire: shoot,
    aim,
    f: get().touch ? pad.f : +down(c.forward) - +down(c.back),
    r: get().touch ? pad.r : +down(c.right) - +down(c.left),
    walk: down(c.walk),
    jump: pad.jump || down(c.jump),
    duck: pad.duck || down(c.crouch),
    use: pad.use || down(c.use),
  };
}
const effects: { o: T.Object3D; end: number; vel?: T.Vector3 }[] = [];
const particles = new T.SphereGeometry(1, 10, 7),
  brass = new T.MeshStandardMaterial({ color: 0xc9a763 }),
  mark = new T.MeshBasicMaterial({ color: 0x292620 });
function effect(o: T.Object3D, life: number, vel?: T.Vector3) {
  if (!scene || effects.length >= [18, 32, 48, 68, 88][quality]) {
    if (o instanceof T.Line) {
      o.geometry.dispose();
      o.material.dispose();
    }
    return;
  }
  scene.add(o);
  effects.push({ o, end: performance.now() + life, vel });
}
function events(s: Snap, list: any[], me: Player) {
  const cfg = get().cfg;
  for (const e of list) {
    if (e.ev === "step" || e.ev === "reload" || e.ev === "blast")
      audio.play(
        e.ev === "step" ? (e.wood ? "wood" : "stone") : e.ev,
        cfg.volume * (e.ev === "step" ? cfg.steps : cfg.effects),
        e,
        me,
        s.map,
      );
    if (e.ev !== "shot") continue;
    const mine = e.id === me.id;
    audio.play(
      e.gun === "knife" ? "click" : "shot",
      cfg.volume * cfg.effects,
      mine ? undefined : e.start,
      me,
      s.map,
      e.gun,
    );
    shotTimes.set(e.id, performance.now());
    if (mine) {
      motion.fire(e.gun);
      inspect = -3000;
      lastShot = performance.now();
      pitch = Math.min(1.55, pitch + guns[e.gun].kick * 0.47);
    }
    if (basic || e.gun === "knife") continue;
    const v = new T.Vector3().copy(e.start),
      end = new T.Vector3().copy(e.end);
    if (mine) {
      v.y -= 0.15;
      v.x += 0.18 * Math.cos(yaw);
      v.z += 0.18 * Math.sin(yaw);
    }
    if (!e.hit) {
      const hole = new T.Mesh(particles, mark);
      hole.scale.setScalar(0.032);
      hole.position.copy(end);
      effect(hole, 6400);
    }
    const line = new T.Line(
      new T.BufferGeometry().setFromPoints([v, end]),
      new T.LineBasicMaterial({
        color: 0xffc460,
        transparent: true,
        opacity: 0.55,
      }),
    );
    effect(line, 52);
    const shell = new T.Mesh(particles, brass);
    shell.scale.set(0.012, 0.026, 0.012);
    shell.position.copy(v);
    effect(
      shell,
      580,
      new T.Vector3(1.6 * Math.cos(yaw), 1, 1.6 * Math.sin(yaw)),
    );
  }
}
addEventListener("snapshot", (evt: any) => {
  const { s, events: list } = evt.detail as { s: Snap; events: any[] };
  const me = s.players.find((p) => p.id === get().id);
  if (!me) return;
  const reset =
    room !== s.code || lastRound !== s.round || (!pred?.hp && me.hp);
  if (reset) {
    motion.reset();
    zoom = 0;
    eyeHeight = me.duck ? 1.06 : 1.61;
    yaw = me.yaw;
    pitch = me.pitch;
    pending = [];
    lastRound = s.round;
    room = s.code;
  }
  prev = current;
  current = s;
  lastSnap = performance.now();
  pred = { ...me };
  pending = pending.filter((i) => i.seq > me.seq).slice(-16);
  if (s.phase === "live" && me.hp)
    for (const i of pending.slice(-5))
      for (let j = 0; j < 2; j++)
        move(pred, i, arenas[s.map], dt, me.slot === 3 ? 6.1 : 5.5);
  events(s, list, me);
});
function releaseScene() {
  if (!scene) return;
  scene.userData.disposed = true;
  scene.userData.maps?.forEach((t: T.Texture) => t.dispose());
  for (const f of figs.values()) disposeOwned(f.root);
  for (const o of dynamic.values()) disposeOwned(o);
  scene.traverse((o: any) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.isLight) o.shadow?.dispose();
    if (o.geometry && o.geometry !== particles && !o.userData.sharedGeometry) {
      o.geometry.dispose();
      if (o.material.map?.isCanvasTexture) o.material.map.dispose();
    }
    if (o.material && o.material !== brass && o.material !== mark)
      o.material.dispose();
  });
  scene.clear();
  scene = undefined;
  dynamic.clear();
  figs.clear();
  effects.length = 0;
  shotTimes.clear();
  mapId = -1;
  view.environment = null;
}
function newScene(index: number, q: number, shadows: boolean) {
  releaseScene();
  mapId = index;
  quality = q;
  shadowSetting = shadows;
  lastShadow = -1000;
  scene = createMap(index, q, shadows);
  resolution.reset();
  held = "";
  motion.reset();
}
function syncObjects(s: Snap) {
  const seen = new Set<string>();
  function show(key: string, p: T.Vector3Like, gen: () => T.Object3D) {
    seen.add(key);
    let o = dynamic.get(key);
    if (!o) {
      o = gen();
      dynamic.set(key, o);
      scene!.add(o);
    }
    o.position.copy(p);
    return o;
  }
  s.drops.forEach((v, i) => {
    const a = show(i + v.item.id, v, () => weapon(v.item.id));
    a.position.y += 0.21;
    a.rotation.z = 1.39;
  });
  s.projectiles.forEach((v, i) => {
    show("g" + i + v.kind, v, () => weapon(v.kind)).rotation.x = s.now * 9;
  });
  if (s.device) {
    const device = show("device", s.device, () => {
      const o = new T.Group();
      mountModel(propAsset("portable_generator", quality < 2), (m) =>
        o.add(fit(m.scene.clone(), 0.48, 0.33, 0.32)),
      );
      o.add(new T.PointLight(0xff3300, 1, 1.5));
      return o;
    });
    device.position.y += 0.18;
  }
  s.effects.forEach((e) => {
    const smoke = e.kind === "smoke",
      fire = e.kind === "fire";
    if (e.kind === "decoy") return;
    const obj = show("e" + e.kind + e.end + e.x, e, () => {
      const group = new T.Group();
      const count = smoke ? 10 : quality < 2 ? 5 : 10;
      for (let j = 0; j < count; j++) {
        const mesh = new T.Sprite(smoke ? fxSmoke : fxFlame);
        const angle = 2.4 * j,
          r = Math.sqrt(j) * (smoke ? 0.54 : 0.69);
        mesh.position.set(
          Math.sin(angle) * r,
          smoke ? 0.85 + (j % 4) * 0.47 : 0.42,
          Math.cos(angle) * r,
        );
        mesh.scale.set(
          smoke ? 4.7 : fire ? 2.0 : 3.4,
          smoke ? 4.2 : fire ? 2.9 : 3.4,
          1,
        );
        group.add(mesh);
      }
      if (!smoke) group.add(new T.PointLight(0xff8024, 16, 6));
      return group;
    });
    obj.rotation.y = s.now * (smoke ? 0.12 : 0.6);
    obj.scale.setScalar(
      Math.min(1, (e.end - s.now) * 3) *
        (fire ? 1 + Math.sin(s.now * 17) * 0.09 : 1),
    );
  });
  for (const [k, o] of dynamic)
    if (!seen.has(k)) {
      disposeOwned(o);
      dynamic.delete(k);
    }
}
export function spectator(s: Snap, p: Player) {
  const list = s.players.filter((q) => q.hp && q.team === p.team);
  return p.hp ? p : list[get().watch % list.length] || p;
}
function drawGame(s: Snap, t: number, delta: number) {
  const cfg = get().cfg;
  if (!basic) {
    if (
      mapId !== s.map ||
      quality !== cfg.quality ||
      shadowSetting !== cfg.shadows
    )
      newScene(s.map, cfg.quality, cfg.shadows);
    if (scene!.userData.wind) scene!.userData.wind.value = t / 1000;
    const sun = scene!.userData.sun as T.DirectionalLight;
    sun.shadow.autoUpdate = false;
    if (sun.castShadow && t - lastShadow > [0, 0, 160, 66, 32][cfg.quality]) {
      sun.shadow.needsUpdate = true;
      lastShadow = t;
    }
  }
  if (!pred) return;
  acc = Math.min(acc + delta, 0.12);
  while (acc >= dt) {
    acc -= dt;
    const i = input();
    if (pred.hp && s.phase === "live")
      move(pred, i, arenas[s.map], dt, pred.slot === 3 ? 6.1 : 5.5);
  }
  const player = spectator(s, pred),
    id = player.bag[player.slot]?.id || "knife";
  const first = player.id === pred.id;
  const alpha = Math.min(1, (t - lastSnap) / 47);
  zoom = T.MathUtils.damp(
    zoom,
    aim && first && player.hp && !player.load ? 1 : 0,
    17,
    delta,
  );
  camera.fov = cfg.fov * (1 - zoom * (id === "sniper" ? 0.72 : 0.26));
  camera.far = cfg.far;
  camera.updateProjectionMatrix();
  eyeHeight = T.MathUtils.damp(eyeHeight, player.duck ? 1.06 : 1.61, 20, delta);
  camera.position.set(
    player.x,
    player.y +
      eyeHeight +
      cfg.motion *
        (0.012 * motion.stride * Math.sin(motion.phase * 2) -
          motion.land * 0.36) *
        (1 - zoom),
    player.z,
  );
  const yAngle = first ? yaw : player.yaw,
    pAngle = first ? pitch : player.pitch;
  camera.rotation.set(pAngle, -yAngle, 0, "YXZ");
  camera.updateMatrixWorld();
  if (basic) {
    scope.hidden = !(zoom > 0.72 && id === "sniper" && player.hp);
    basic.draw(s, player, camera, t - lastShot < 82, !scope.hidden);
    return;
  }
  if (!renderer) return;
  sight.setFromProjectionMatrix(
    proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  for (const [id, f] of figs)
    if (!s.players.some((p) => p.id === id)) {
      disposeOwned(f.root);
      figs.delete(id);
    }
  for (const p of s.players) {
    let f = figs.get(p.id);
    if (!f) {
      f = new Operator(p.team);
      figs.set(p.id, f);
      const pad = new T.Mesh(shadowGeom, shadowMat);
      pad.position.y = 0.027;
      pad.name = "contact";
      f.root.add(pad);
      scene!.add(f.root);
    }
    sphere.center.set(p.x, p.y + 0.95, p.z);
    sphere.radius = 1.58;
    f.root.visible = p.id !== player.id && sight.intersectsSphere(sphere);
    if (!f.root.visible) continue;
    const old = prev?.players.find((v) => v.id === p.id);
    const previous = old && old.hp && p.hp ? old : p;
    f.root.position
      .copy(previous)
      .lerp(target.set(p.x, p.y, p.z), Math.max(0, alpha));
    const diff = p.yaw - previous.yaw;
    f.root.rotation.y =
      Math.PI -
      previous.yaw -
      Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.max(0, alpha);
    f.root.scale.y = T.MathUtils.damp(
      f.root.scale.y,
      p.duck ? 0.71 : 1,
      20,
      delta,
    );
    const pad = f.root.getObjectByName("contact")!;
    pad.visible = p.ground;
    const d2 = f.root.position.distanceToSquared(camera.position);
    f.root.userData.elapsed = (f.root.userData.elapsed ?? 0) + delta;
    if (d2 > 225 && f.root.userData.elapsed < (d2 > 640 ? 0.08 : 0.04))
      continue;
    f.update(
      f.root.userData.elapsed,
      p.bag[p.slot]?.id || "knife",
      p.skin,
      Math.hypot(p.vx, p.vz) > 0.5,
      !p.hp,
      p.pitch,
      p.vx * Math.cos(p.yaw) + p.vz * Math.sin(p.yaw),
      p.vx * Math.sin(p.yaw) - p.vz * Math.cos(p.yaw),
      !!p.load,
      !p.ground,
      t - (shotTimes.get(p.id) ?? -1000) < 85,
    );
    f.root.userData.elapsed = 0;
  }
  syncObjects(s);
  for (let j = effects.length - 1; j >= 0; j--) {
    const e = effects[j];
    if (t > e.end) {
      e.o.removeFromParent();
      if (e.o instanceof T.Line) {
        e.o.geometry.dispose();
        e.o.material.dispose();
      }
      effects.splice(j, 1);
    } else if (e.vel) {
      e.vel.y -= 10 * delta;
      e.o.position.addScaledVector(e.vel, delta);
      e.o.rotation.x += delta * 12;
    }
  }
  renderer.render(scene!, camera);
  scope.hidden = !(zoom > 0.72 && id === "sniper" && player.hp);
  if (!player.hp || !scope.hidden) return;
  if (held !== id + player.skin) {
    rig.traverse((o: any) => {
      if (o.geometry?.userData.own) o.geometry.dispose();
    });
    for (const o of [...rig.children]) disposeOwned(o);
    rig.add(weapon(id, player.skin), hands(id));
    held = id + player.skin;
    switched = t;
  }
  motion.pose(
    rig,
    player,
    id,
    yAngle,
    pAngle,
    t,
    delta,
    s.now + Math.max(0, t - lastSnap) / 1000,
    zoom,
    switched,
    inspect,
    cfg.offset,
    cfg.motion,
  );
  flash.visible = t - lastShot < 82 && guns[id].slot < 3;
  if (flash.visible) {
    flash.position.set(
      0,
      0.065,
      (
        {
          rifle: -0.43,
          storm: -0.44,
          sniper: -0.6,
          shot: -0.53,
          heavy: -0.48,
          smg: -0.32,
          pistol: -0.11,
        } as Record<string, number>
      )[id] || -0.4,
    );
    flash.position.applyQuaternion(rig.quaternion).add(rig.position);
    flash.material.opacity = Math.max(0, 1 - (t - lastShot) / 83);
  }
  muzzle.intensity = flash.visible ? 1.8 : 0;
  view.environment = scene!.environment;
  renderer.clearDepth();
  renderer.render(view, vc);
}
function emitInput() {
  if (!get().s || !pred) return;
  const i = input();
  send({ t: "input", ...i });
  if (pending.length > 24) pending.shift();
  pending.push(i);
}
setInterval(emitInput, 1000 / 32);
let last = 0,
  measure = 0,
  frames = 0,
  width = 0,
  height = 0,
  next = 0,
  inGame = false,
  refresh = 60,
  measuring = false;
function frame(t: number) {
  requestAnimationFrame(frame);
  const { cfg, s, me, panel } = get();
  if (document.hidden || t < next - 0.5) return;
  const cap = s ? (panel ? Math.min(30, cfg.fps) : cfg.fps) : 30;
  const period = 1000 / cap;
  next = (next && t - next < period ? next : t) + period;
  const delta = Math.max(0, Math.min(0.12, (t - last) / 1000));
  last = t;
  if (!!s !== inGame) {
    measure = t;
    frames = 0;
    resolution.reset();
    inGame = !!s;
  }
  if (measuring !== !!(s && !panel)) {
    measuring = !!(s && !panel);
    measure = t;
    frames = 0;
  }
  if (t - measure >= 1000) {
    const fps = Math.round((frames * 1000) / (t - measure));
    if (s && !panel && cfg.adaptive) {
      refresh = Math.max(refresh, fps);
      resolution.sample(fps, cfg.target, Math.min(cap, refresh));
    }
    set({
      fps,
      renderInfo:
        (basic ? "Canvas" : tiers[cfg.quality].name) +
        " · " +
        width +
        " × " +
        height +
        " · " +
        fps +
        " FPS" +
        (s ? "" : " в меню"),
    });
    frames = 0;
    measure = t;
  }
  frames++;
  const [w, h] = budget(
    innerWidth,
    innerHeight,
    basic ? 1 : devicePixelRatio,
    basic ? 0 : cfg.quality,
    basic
      ? Math.min(1, 510 / Math.max(innerWidth, innerHeight))
      : s
        ? cfg.scale
        : 1,
    s && cfg.adaptive ? resolution.factor : 1,
    maxTexture,
  );
  if (w !== width || h !== height) {
    width = w;
    height = h;
    if (renderer) renderer.setSize(w, h, false);
    else {
      canvas.width = w;
      canvas.height = h;
    }
    camera.aspect = vc.aspect = w / h;
    vc.updateProjectionMatrix();
  }
  if (!renderer) {
    if (s) drawGame(s, t, delta);
    else if (room) {
      canvas.getContext("2d")?.clearRect(0, 0, width, height);
      scope.hidden = true;
      room = "";
      pred = undefined;
      prev = current = undefined;
    }
    return;
  }
  renderer.shadowMap.enabled = cfg.shadows && cfg.quality >= 2 && !!s;
  renderer.clear();
  if (s) {
    fin.begin(renderer, width, height, cfg.aa, cfg.post);
    drawGame(s, t, delta);
    fin.end(renderer);
    return;
  }
  if (scene) {
    releaseScene();
    fin.release();
    scope.hidden = true;
  }
  room = "";
  pred = undefined;
  current = prev = undefined;
  if (!hero && get().loadProgress === 100) {
    hero = new Operator(0, true);
    menu.add(hero.root);
  }
  if (hero) {
    hero.root.visible = !viewing;
    showcase.visible = !!viewing;
    hero.root.rotation.y = turn + Math.sin(t * 0.0005) * 0.045;
    hero.update(delta, "rifle", me?.skin || "Графит");
  }
  showcase.position.y = 1.08;
  showcase.rotation.set(0.11, turn + Math.sin(t * 0.0006) * 0.18, 0.08);
  camera.fov = 34;
  camera.far = 30;
  camera.position.set(-0.39 * camera.aspect, 1.18, 2.99);
  if (innerWidth < 640 && innerHeight > innerWidth)
    camera.position.set(-0.18 * camera.aspect, 1.11, 4.05);
  camera.rotation.set(0, 0, 0);
  camera.updateProjectionMatrix();
  renderer.render(menu, camera);
}
requestAnimationFrame(frame);

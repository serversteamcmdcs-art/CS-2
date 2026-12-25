import type { PerspectiveCamera } from "three";
import { arenas } from "../../packages/game-config/maps";
import type { Player, Snap } from "../../packages/shared";
// Minimal CPU rasterizer for browsers with no usable WebGL2 context.
// Clip convex polygons before projection, then interpolate inverse depth
// across scan lines. The depth test also hides players behind short cover.
type P = [number, number, number];
type Box = [number, number, number, number, number, number, number];
const faces = [
  [0, 1, 3, 2],
  [4, 5, 7, 6],
  [0, 2, 6, 4],
  [1, 3, 7, 5],
  [0, 1, 5, 4],
  [2, 3, 7, 6],
];
function shade(rgb: number, k = 1) {
  const n = (v: number) => Math.min(255, Math.round((v & 255) * k));
  return (255 << 24) | (n(rgb) << 16) | (n(rgb >> 8) << 8) | n(rgb >> 16);
}
function city(i: number) {
  const boxes: Box[] = [];
  const map = arenas[i];
  const accent = parseInt(map.trim.slice(1), 16);
  for (const b of map.blocks) {
    const { x, z, w, d, h, type } = b;
    const house = type === "house" || type === "tower";
    const color = house
      ? [0xe7be96, 0x8999a3, 0xe29b6b][i]
      : type === "container"
        ? 0x42759c
        : type === "barrel"
          ? 0xaf4735
          : 0x956746;
    boxes.push(
      [x, 0, z, w, h, d, color],
      [x, h - 0.1, z, w + 0.02, 0.11, d + 0.02, house ? accent : 0xe9b860],
    );
    if (house && h > 4)
      for (const sign of [-1, 1]) {
        for (let n = 0; n < Math.floor(w / 2); n++)
          boxes.push([
            x - w / 2 + 1 + n * 2,
            2.7,
            z + sign * (d / 2 + 0.03),
            1,
            1.35,
            0.07,
            0x324d5a,
          ]);
        for (let n = 0; n < Math.floor(d / 2); n++)
          boxes.push([
            x + sign * (w / 2 + 0.03),
            2.7,
            z - d / 2 + 1 + n * 2,
            0.07,
            1.35,
            1,
            0x324d5a,
          ]);
      }
  }
  for (const l of map.ladders)
    for (let j = 0; j < 7; j++)
      boxes.push([l.x, j * 0.29, l.z, 0.85, 0.08, 0.2, 0xd49756]);
  for (const b of map.sites)
    for (let j = 0; j < 32; j++)
      boxes.push([
        b.x + 2.9 * Math.cos((j * Math.PI) / 16),
        0,
        b.z + 2.9 * Math.sin((j * Math.PI) / 16),
        0.32,
        0.03,
        0.32,
        0xff8822,
      ]);
  return boxes;
}
export class Software {
  private image!: ImageData;
  private rgb!: Uint32Array;
  private depth!: Float32Array;
  private buildings: Box[] = [];
  private map = -1;
  constructor(private ctx: CanvasRenderingContext2D) {}
  draw(
    s: Snap,
    p: Player,
    cam: PerspectiveCamera,
    flash: boolean,
    scope: boolean,
  ) {
    const ctx = this.ctx,
      { width: w, height: h } = ctx.canvas;
    if (this.image?.width !== w || this.image?.height !== h) {
      this.image = ctx.createImageData(w, h);
      this.rgb = new Uint32Array(this.image.data.buffer);
      this.depth = new Float32Array(w * h);
    }
    if (this.map !== s.map) {
      this.map = s.map;
      this.buildings = city(s.map);
    }
    const zbuf = this.depth,
      pixels = this.rgb;
    zbuf.fill(0);
    const m = cam.matrixWorldInverse.elements,
      f = h * 0.5 * cam.projectionMatrix.elements[5];
    const horizon = h / 2 + Math.tan(cam.rotation.x) * f;
    for (let y = 0; y < h; y++)
      pixels.fill(
        y < horizon
          ? shade(0xb3d4ed, 0.85 + (0.14 * y) / h)
          : shade(0xbba68c, 1 - (0.19 * y) / h),
        y * w,
        (y + 1) * w,
      );
    function transform(x: number, y: number, z: number): P {
      return [
        x * m[0] + y * m[4] + z * m[8] + m[12],
        x * m[1] + y * m[5] + z * m[9] + m[13],
        -(x * m[2] + y * m[6] + z * m[10] + m[14]),
      ];
    }
    function poly(v: P[], color: number) {
      const pts: P[] = [];
      let last = v[v.length - 1];
      function project([x, y, d]: P) {
        pts.push([w / 2 + (x * f) / d, h / 2 - (y * f) / d, 1 / d]);
      }
      for (const pt of v) {
        if (last[2] > 0.07 !== pt[2] > 0.07) {
          const a = (0.07 - last[2]) / (pt[2] - last[2]);
          project([
            last[0] + a * (pt[0] - last[0]),
            last[1] + a * (pt[1] - last[1]),
            0.07,
          ]);
        }
        if (pt[2] > 0.07) project(pt);
        last = pt;
      }
      if (pts.length < 3) return;
      let top = h,
        bottom = 0;
      for (const a of pts) {
        top = Math.min(top, a[1]);
        bottom = Math.max(bottom, a[1]);
      }
      for (let y = Math.max(0, Math.ceil(top)); y < Math.min(h, bottom); y++) {
        let l = Infinity,
          r = -Infinity,
          ld = 0,
          rd = 0;
        let a = pts[pts.length - 1];
        for (const b of pts) {
          if (a[1] <= y !== b[1] <= y) {
            const t = (y - a[1]) / (b[1] - a[1]),
              x = a[0] + t * (b[0] - a[0]),
              d = a[2] + t * (b[2] - a[2]);
            if (x < l) {
              l = x;
              ld = d;
            }
            if (x > r) {
              r = x;
              rd = d;
            }
          }
          a = b;
        }
        if (r <= l) continue;
        const step = (rd - ld) / (r - l),
          start = Math.max(0, Math.ceil(l));
        let d = ld + (start - l) * step;
        for (let x = start; x < Math.min(w, r); x++, d += step) {
          const n = y * w + x;
          if (zbuf[n] < d) {
            zbuf[n] = d;
            pixels[n] = color;
          }
        }
      }
    }
    const eye = cam.position;
    function box(
      x: number,
      y: number,
      z: number,
      bw: number,
      bh: number,
      bd: number,
      color: number,
    ) {
      const [cx, cy, cz] = transform(x, y + bh / 2, z);
      const radius = (bw + bh + bd) / 2;
      if (
        cz + radius <= 0 ||
        Math.abs(cx) - radius > ((cz + radius) * w) / (2 * f) ||
        Math.abs(cy) - radius > ((cz + radius) * h) / (2 * f)
      )
        return;
      const pts: P[] = [];
      for (let a = 0; a < 8; a++)
        pts.push(
          transform(
            x + (a & 1 ? bw : -bw) / 2,
            y + (a & 2 ? bh : 0),
            z + (a & 4 ? bd : -bd) / 2,
          ),
        );
      const show = [
        eye.z < z - bd / 2,
        eye.z > z + bd / 2,
        eye.x < x - bw / 2,
        eye.x > x + bw / 2,
        eye.y < y,
        eye.y > y + bh,
      ];
      for (let j = 0; j < 6; j++)
        if (show[j])
          poly(
            faces[j].map((k) => pts[k]),
            shade(color, [0.72, 0.92, 0.78, 0.85, 0.55, 1.12][j]),
          );
    }
    for (const b of this.buildings) box(...b);
    for (const v of s.players) {
      if (v.id === p.id || !v.hp) continue;
      const k = v.duck ? 0.71 : 1,
        col = v.team ? 0xee622c : 0x248ad5;
      for (const a of [-1, 1])
        box(v.x + a * 0.12, v.y, v.z, 0.18, 0.7 * k, 0.23, 0x25323e);
      box(v.x, v.y + 0.69 * k, v.z, 0.56, 0.78 * k, 0.42, col);
      box(v.x, v.y + 1.47 * k, v.z, 0.38, 0.37 * k, 0.37, 0x233141);
      box(v.x, v.y + 1.55 * k, v.z, 0.39, 0.09 * k, 0.39, col);
      box(
        v.x + Math.sin(v.yaw) * 0.34,
        v.y + 1.2 * k,
        v.z - Math.cos(v.yaw) * 0.34,
        0.19,
        0.15,
        0.23,
        0x1c242c,
      );
    }
    if (s.device)
      box(s.device.x, s.device.y, s.device.z, 0.48, 0.34, 0.32, 0xff3322);
    for (const d of s.drops)
      box(d.x, d.y + 0.08, d.z, 0.57, 0.13, 0.2, 0x263344);
    for (const d of s.projectiles)
      box(d.x, d.y, d.z, 0.14, 0.15, 0.14, 0x37423c);
    for (const e of s.effects)
      if (e.kind !== "decoy") {
        const smoke = e.kind === "smoke";
        box(
          e.x,
          e.y,
          e.z,
          4,
          smoke ? 3.5 : 0.25,
          4,
          smoke ? 0x929ca6 : 0xf98524,
        );
      }
    ctx.putImageData(this.image, 0, 0);
    if (p.hp && !scope) {
      const id = p.bag[p.slot]?.id;
      ctx.save();
      ctx.translate(w * 0.5 + h * 0.12, h * (p.load ? 0.85 : 0.7));
      ctx.scale(h / 300, h / 300);
      ctx.rotate(-0.64);
      ctx.fillStyle = "#1c252e";
      ctx.fillRect(-6, 0, 14, 140);
      ctx.fillStyle = "#435464";
      ctx.fillRect(-11, id === "pistol" ? 55 : 22, 23, 110);
      ctx.fillStyle = "#ffb342";
      ctx.fillRect(-8, 25, 3, 33);
      if (flash) {
        ctx.fillStyle = "#ffcf74";
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

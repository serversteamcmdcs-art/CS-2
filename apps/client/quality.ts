// Physical memory capacity is not exposed by WebGL. The initial tier is a hint,
// actual rendering cost drives the resolution controller.
export const tiers = [
  {
    name: "Минимум · встроенная",
    scale: 0.68,
    pixels: 720 * 480,
    far: 58,
    shadows: false,
    aa: false,
    fps: 45,
    target: 30,
  },
  {
    name: "Низкие · 2 ГБ",
    scale: 0.85,
    pixels: 1280 * 720,
    far: 74,
    shadows: false,
    aa: false,
    fps: 60,
    target: 45,
  },
  {
    name: "Средние",
    scale: 1,
    pixels: 1920 * 1080,
    far: 92,
    shadows: true,
    aa: true,
    fps: 90,
    target: 60,
  },
  {
    name: "Высокие",
    scale: 1,
    pixels: 2560 * 1440,
    far: 110,
    shadows: true,
    aa: true,
    fps: 144,
    target: 90,
  },
  {
    name: "Ультра",
    scale: 1.15,
    pixels: 3840 * 2160,
    far: 155,
    shadows: true,
    aa: true,
    fps: 240,
    target: 120,
  },
];
export function preset(q: number) {
  const { scale, far, shadows, aa, fps, target } = tiers[q] ?? tiers[1];
  return { scale, far, shadows, aa, fps, target, quality: q, post: q >= 3 };
}
export function estimate(name: string, textureSize: number, threads: number) {
  if (
    textureSize < 4096 ||
    /swiftshader|llvmpipe|software|intel.*hd graphics (?:p)?[2345]\d{3}|adreno.*[345]\d\d/i.test(
      name,
    )
  )
    return 0;
  if (
    /gtx\s*(6\d\d|7\d\d|950|960|1050)\b|geforce gt\s*\d|intel.*(uhd|hd graphics)|vega [2368]\b|mali|adreno|radeon.*(r[357] |rx 5[56]0\b)/i.test(
      name,
    ) ||
    textureSize < 8192 ||
    threads <= 4
  )
    return 1;
  if (
    /rtx\s*[45]0[789]\d|rx\s*(79|90)\d\d|apple m[34] max/i.test(name)
  )
    return 4;
  if (/rtx|radeon.*rx\s*[679]\d{3}|apple m[234]|arc.*[ab][57]/i.test(name))
    return 3;
  return 2;
}
export function budget(
  w: number,
  h: number,
  dpr: number,
  q: number,
  scale: number,
  adaptive: number,
  limit = 8192,
) {
  const n =
    Math.min(
      Math.min(1.5, dpr) * scale,
      Math.sqrt(tiers[q].pixels / Math.max(1, w * h)),
      limit / Math.max(1, w, h),
    ) * adaptive;
  return [Math.max(1, Math.floor(w * n)), Math.max(1, Math.floor(h * n))];
}
export class Resolution {
  factor = 1;
  private fast = 0;
  private slow = 0;
  private warmup = 2;
  reset() {
    this.factor = 1;
    this.warmup = 2;
    this.fast = this.slow = 0;
  }
  sample(fps: number, target: number, cap: number) {
    if (this.warmup > 0) {
      this.warmup--;
      return;
    }
    const goal = Math.min(target, cap);
    if (fps < goal * 0.84) {
      this.fast = 0;
      if (++this.slow >= 2) {
        this.factor = Math.max(
          0.62,
          this.factor - (fps < goal * 0.55 ? 0.12 : 0.06),
        );
        this.slow = 0;
      }
    } else if (fps >= Math.min(goal * 1.08, cap * 0.96)) {
      this.slow = 0;
      if (++this.fast >= 4) {
        this.factor = Math.min(1, this.factor + 0.04);
        this.fast = 0;
      }
    } else this.fast = this.slow = 0;
  }
}

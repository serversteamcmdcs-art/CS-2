export type Block = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  type: string;
};
export type Point = { x: number; z: number };
export type Arena = {
  name: string;
  region: string;
  blocks: Block[];
  sites: Point[];
  ladders: Point[];
  wall: string;
  trim: string;
  sky: string;
};
function build(
  n: number,
  name: string,
  region: string,
  wall: string,
  trim: string,
  sky: string,
): Arena {
  const blocks: Block[] = [],
    ladders: Point[] = [];
  function box(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    type = "house",
  ) {
    blocks.push({ x, z, w, d, h, type });
  }
  for (const s of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      box(i * 10, s * 26, 10, 4, 5 + ((i + 4 + s + n) % 3) * 1.6);
      box(s * 26, i * 9.6, 4, 9.6, 5 + ((i + 3 + n) % 4) * 1.3);
    }
    box(s * 9, s * (14 - n), 7 + n, 5, 5 + n);
    box(-s * (16 + n), s * 15, 6, 4 + n, 4.7);
    box(s * (6 + n), -s * 6, 5, 7 + n, 6.6);
    box(-s * 19, s * 5, 3.5, 2.6, 2.6, "container");
    box(s * 15, -s * 1, 2.1, 2.1, 1.85, "crate");
    box(s * 21, -s * 9, 2, 2, 1.3, "crate");
    box(-s * 3, s * 16, 2, 2, 1.7, "crate");
    box(-s * 13, s * 9, 2.4, 2, 1.1, "crate");
    box(s * 2, -s * 10, 1, 1, 1.1, "barrel");
    const x = s * 12,
      z = s * 2;
    box(x, z, 4, 5, 1.8, "deck");
    for (let i = 0; i < 6; i++)
      box(x, z + s * (2.75 + i * 0.5), 2, 0.5, (6 - i) * 0.3, "step");
    ladders.push({ x, z: z - s * 2.85 });
  }
  if (n === 0) {
    box(0, 0, 3.4, 5, 2.8, "tower");
    box(2.6, -1, 1.4, 1.4, 1.4, "crate");
  }
  if (n === 1) {
    for (const s of [-1, 1]) {
      box(s * 2.4, 0, 2.4, 6, 2.7, "container");
      box(s * 21, s * 12, 2, 4, 2.8, "container");
    }
  }
  if (n === 2) {
    box(0, 0, 5, 5, 7, "house");
    for (const s of [-1, 1]) {
      box(s * 20, -s * 5, 5, 1, 1.3, "deck");
      box(s * 2, s * 7, 1.4, 1.4, 1.4, "crate");
    }
  }
  return {
    name,
    region,
    blocks,
    sites: [
      { x: -18, z: -1.6 },
      { x: 18, z: 1.6 },
    ],
    ladders,
    wall,
    trim,
    sky,
  };
}
export const arenas = [
  build(0, "СИРОККО", "Магриб", "#f5cd96", "#347d85", "#ffeed4"),
  build(1, "ДОК 17", "Балтика", "#9badba", "#e8883a", "#c5def2"),
  build(2, "БЕЛЬВЕДЕР", "Адриатика", "#f2af8d", "#537158", "#ffe5cf"),
];

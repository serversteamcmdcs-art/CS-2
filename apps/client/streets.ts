import * as T from "three";
import { type Arena } from "../../packages/game-config/maps";

export function outdoorLight(
  map: Arena,
  light: T.Vector3,
  size: number,
  cast: boolean,
) {
  const el = document.createElement("canvas");
  el.width = el.height = size;
  const ctx = el.getContext("2d")!;
  const k = size / 60;
  ctx.setTransform(k, 0, 0, k, size / 2, size / 2);
  ctx.fillStyle = "white";
  ctx.fillRect(-30, -30, 60, 60);
  // The ground is flat. Project each footprint once, then soften its perimeter.
  if (cast) {
    ctx.fillStyle = "#898989";
    ctx.beginPath();
    for (const b of map.blocks) {
      const x = b.x - b.w / 2,
        z = b.z - b.d / 2,
        x2 = x + b.w,
        z2 = z + b.d,
        dx = (-b.h * light.x) / light.y,
        dz = (-b.h * light.z) / light.y;
      ctx.moveTo(x, z);
      ctx.lineTo(x + dx, z + dz);
      ctx.lineTo(x2 + dx, z + dz);
      ctx.lineTo(x2 + dx, z2 + dz);
      ctx.lineTo(x2, z2);
      ctx.lineTo(x, z2);
      ctx.closePath();
    }
    ctx.fill();
  }
  for (const b of map.blocks) {
    ctx.fillStyle = "rgba(0,0,0,.086)";
    for (let j = 1; j <= 9; j++) {
      const d = 0.011 * j * j;
      ctx.fillRect(
        b.x - b.w / 2 - d,
        b.z - b.d / 2 - d,
        b.w + 2 * d,
        b.d + 2 * d,
      );
    }
  }
  const blurred = document.createElement("canvas");
  blurred.width = blurred.height = size;
  const g = blurred.getContext("2d")!;
  g.filter = "blur(" + Math.max(1, k * 0.08) + "px)";
  g.drawImage(el, 0, 0);
  const tex = new T.CanvasTexture(blurred);
  tex.flipY = false;
  return tex;
}
export function facade(index: number) {
  const el = document.createElement("canvas");
  el.width = 256;
  el.height = 384;
  const c = el.getContext("2d")!;
  c.fillStyle = ["#23404a", "#3a4451", "#26423c"][index];
  c.fillRect(0, 0, 256, 384);
  const glass = c.createLinearGradient(40, 35, 175, 360);
  glass.addColorStop(0, "#122335");
  glass.addColorStop(0.21, "#4d687a");
  glass.addColorStop(0.62, "#284254");
  glass.addColorStop(1, "#101a24");
  c.fillStyle = glass;
  c.fillRect(16, 13, 224, 355);
  c.fillStyle = "#b4cbd626";
  c.beginPath();
  c.moveTo(16, 82);
  c.lineTo(238, 20);
  c.lineTo(238, 154);
  c.lineTo(16, 263);
  c.fill();
  c.fillStyle = index === 1 ? "#273442" : "#b0ada0";
  for (let j = 1; j < (index === 1 ? 4 : 2); j++)
    c.fillRect((256 * j) / (index === 1 ? 4 : 2), 12, 6, 354);
  for (let j = 1; j < 4; j++) c.fillRect(16, j * 93, 224, 6);
  c.fillStyle = "#10121580";
  c.fillRect(0, 0, 256, 35);
  const t = new T.CanvasTexture(el);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
export function streetLines(scene: T.Scene, index: number, q: number) {
  const wires: number[] = [],
    verts: number[] = [],
    colors: number[] = [];
  const palette = ["#dc542c", "#e7b934", "#ebede4", "#267c87", "#bb4832"];
  const flag = (x: number, y: number, z: number, sz: number, col: string) => {
    verts.push(x - sz, y, z, x + sz, y, z, x + 0.06, y - sz * 2.8, z + 0.07);
    const v = new T.Color(col);
    for (let i = 0; i < 3; i++) colors.push(v.r, v.g, v.b);
  };
  for (const side of [-1, 1]) {
    for (const lane of [0, 1]) {
      const z = side * (lane === 0 ? 14 : 5),
        height = lane === 0 ? 4.3 : 4.9;
      for (let strand = 0; strand < (q > 0 ? 2 : 1); strand++) {
        const point = (u: number) => [
          48 * u - 24,
          height +
            strand * 0.45 -
            (0.98 + strand * 0.2) * Math.sin(Math.PI * u),
          z + strand * 0.27 + Math.sin(u * 6.28) * 0.16,
        ];
        for (let i = 0; i < 48; i++) {
          const [x, y, w] = point(i / 48);
          wires.push(x, y, w, ...point((i + 1) / 48));
          if (!strand && index !== 1 && i % 2 === 0 && lane === 0)
            flag(x, y, w, 0.173, palette[(i + 1) % 5]);
        }
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(wires, 3));
  scene.add(
    new T.LineSegments(
      geo,
      new T.LineBasicMaterial({
        color: 0x353436,
        opacity: 0.83,
        transparent: true,
      }),
    ),
  );
  if (!verts.length) return;
  const cloth = new T.BufferGeometry();
  cloth.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  cloth.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  const time = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader =
      "uniform float uTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nif(gl_VertexID%3==2){transformed.z+=sin(position.x+uTime*3.0)*.16; transformed.x+=cos(position.z+uTime*1.8)*.08;}",
      );
  };
  scene.userData.wind = time;
  scene.add(new T.Mesh(cloth, material));
}
export function horizon(scene: T.Scene, index: number, q: number) {
  // Silhouettes beyond the play area have no collision. Merge repeated shapes into a few draws.
  function repeat(
    geometry: T.BufferGeometry,
    color: string,
    transforms: number[][],
  ) {
    const mesh = new T.InstancedMesh(
      geometry,
      new T.MeshLambertMaterial({ color }),
      transforms.length,
    );
    transforms.forEach(([x, y, z, sx, sy, sz], i) =>
      mesh.setMatrixAt(
        i,
        new T.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z),
      ),
    );
    scene.add(mesh);
  }
  const bases: number[][] = [],
    tops: number[][] = [],
    bands: number[][] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      r = 36 + (i % 3) * 3,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r,
      h = 10 + ((7 * i) % 10);
    bases.push([x, h / 2, z, 1.5, h, 1.5]);
    bands.push([x, h - 0.55, z, 1.85, 0.62, 1.85]);
    tops.push([
      x,
      index === 0 ? h : h + 1.35,
      z,
      1.85,
      index === 0 ? 1.55 : 2.8,
      1.85,
    ]);
    if (index === 1)
      for (let j = 0; j < 4; j++)
        bands.push([x, h - 1.6 - 1.8 * j, z, 1.53, 0.85, 1.53]);
  }
  repeat(
    new T.CylinderGeometry(1, 1, 1, index === 2 ? 4 : 12),
    index === 1 ? "#a7afae" : "#c0a281",
    bases,
  );
  repeat(
    new T.CylinderGeometry(1, 1, 1, 12),
    index === 1 ? "#ac523b" : "#d7c19c",
    bands,
  );
  repeat(
    index === 0
      ? new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
      : new T.CylinderGeometry(
          index === 2 ? 0 : 0.45,
          1,
          1,
          index === 2 ? 4 : 12,
        ),
    ["#43827f", "#495463", "#a4432d"][index],
    tops,
  );
}

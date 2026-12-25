import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { createMap } from "../apps/client/arena";
import { arenas } from "../packages/game-config/maps";
import { tiers } from "../apps/client/quality";

type Face = { a: number; b: number; c: number; d: number; id: string };
function checkSurfaces(scene: T.Scene, label: string) {
  // Same-facing, coplanar quads with non-zero shared area compete for depth.
  // A shared edge or two different faces against each other are allowed.
  const planes = new Map<string, Face[]>();
  const epsilon = 0.0001;
  let count = 0;
  for (const o of scene.children) {
    if (!(o instanceof T.InstancedMesh) || o.geometry.type !== "BoxGeometry")
      continue;
    for (let j = 0; j < o.count; j++) {
      const matrix = new T.Matrix4();
      o.getMatrixAt(j, matrix);
      if (Math.abs(matrix.elements[1]) > epsilon) continue; // sloped roofs
      const box = new T.Box3(
        new T.Vector3(-0.5, -0.5, -0.5),
        new T.Vector3(0.5, 0.5, 0.5),
      ).applyMatrix4(matrix);
      const lo = box.min.toArray(),
        hi = box.max.toArray();
      count++;
      for (let k = 0; k < 3; k++)
        for (const sign of [-1, 1]) {
          const offset = sign === 1 ? hi[k] : lo[k];
          if (k === 1 && offset < epsilon) continue; // ground and buried undersides
          const key = [k, sign, Math.round(offset / epsilon)].join("/");
          const faces: Face[] = planes.get(key) ?? [];
          const u = (k + 1) % 3,
            v = (k + 2) % 3;
          const face: Face = {
            a: lo[u],
            b: lo[v],
            c: hi[u],
            d: hi[v],
            id: o.id + "#" + j,
          };
          for (const f of faces) {
            const du = Math.min(f.c, face.c) - Math.max(f.a, face.a);
            const dv = Math.min(f.d, face.d) - Math.max(f.b, face.b);
            if (du > epsilon && dv > epsilon)
              assert.fail(label + " · " + key + " · " + f.id + " / " + face.id);
          }
          faces.push(face);
          planes.set(key, faces);
        }
    }
  }
  assert(count > 100);
}
test("На всех картах и профилях грани стен, окон и ступеней не перекрываются в одной плоскости", (t) => {
  const ctx: object = new Proxy({}, { get: () => () => ctx });
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => ({ getContext: () => ctx }) },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "document", original);
    else Reflect.deleteProperty(globalThis, "document");
  });
  t.mock.method(T.TextureLoader.prototype, "load", () => new T.Texture());
  t.mock.method(GLTFLoader.prototype, "loadAsync", () => new Promise(() => {}));
  t.mock.method(HDRLoader.prototype, "load", () => new T.DataTexture());
  for (const [i, map] of arenas.entries())
    for (const [q, profile] of tiers.entries()) {
      const scene = createMap(i, q);
      checkSurfaces(scene, map.name + " · " + profile.name);
    }
});

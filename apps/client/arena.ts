import * as T from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { arenas } from "../../packages/game-config/maps";
import { mountModel, fit, propAsset } from "./models";
import { outdoorLight, facade, streetLines, horizon } from "./streets";
const tex = new T.TextureLoader(),
  cache = new Map<string, T.Texture>();
const pending = new Map<string, Promise<T.Texture>>();
let sky: T.DataTexture | undefined;
let hdr: Promise<T.DataTexture> | undefined;
function texture(name: string, lite = false) {
  const key = name + lite;
  let t = cache.get(key);
  if (t) return t;
  const url = (lite ? "/lite/" : "/textures/") + name + ".jpg";
  let ok!: (t: T.Texture) => void, fail!: (e: unknown) => void;
  const ready = new Promise<T.Texture>((r, j) => {
    ok = r;
    fail = j;
  });
  pending.set(key, ready);
  t = tex.load(url, ok, undefined, fail);
  if (name.endsWith("diff") || name === "sky") t.colorSpace = T.SRGBColorSpace;
  if (name === "sky") t.mapping = T.EquirectangularReflectionMapping;
  else {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = lite ? 2 : 4;
  }
  cache.set(key, t);
  ready.catch(() => {
    if (cache.get(key) === t) {
      cache.delete(key);
      pending.delete(key);
    }
  });
  return t;
}
function environment() {
  return (hdr ??= new HDRLoader()
    .loadAsync("/textures/kloofendal_48d_partly_cloudy_puresky.hdr")
    .then((t) => (sky = t))
    .catch((e) => {
      hdr = undefined;
      throw e;
    }));
}
export function textureQueue(q: number) {
  const names = [
    "sand",
    "road",
    "paving",
    "brick",
    "stucco",
    "wall",
    "metal",
  ].flatMap((kind) =>
    (q < 2 ? ["diff"] : ["diff", "nor", "rough"]).map((k) => kind + "_" + k),
  );
  if (q < 3) names.push("sky");
  const tasks: (() => Promise<T.Texture>)[] = names.map((name) => () => {
    const small = q < 2 && name !== "sky";
    texture(name, small);
    return pending.get(name + small)!;
  });
  if (q >= 3) tasks.push(environment);
  return tasks;
}
export function lighting(scene: T.Scene, quality: number, menu = false) {
  const sun = new T.DirectionalLight(
    menu ? 0xffdec5 : 0xfff0d7,
    menu ? 3 : 2.55,
  );
  sun.position.set(-26, 27, 18);
  sun.castShadow = quality >= 2 && !menu;
  const c = sun.shadow.camera,
    r = menu ? 3 : 36;
  Object.assign(c, {
    left: -r,
    right: r,
    top: r,
    bottom: -r,
    near: 0.1,
    far: 90,
  });
  c.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar(
    quality === 4 ? 3072 : quality >= 3 ? 2048 : 1024,
  );
  sun.shadow.normalBias = 0.024;
  sun.shadow.bias = -0.0002;
  scene.add(sun, new T.HemisphereLight(0xe4f3ff, 0xd5b292, 1.52));
  function apply(t: T.DataTexture) {
    t.mapping = T.EquirectangularReflectionMapping;
    if (quality >= 1 && !menu) scene.environment = t;
    scene.environmentIntensity = 0.46;
    if (!menu) scene.background = t;
  }
  if (menu) return sun;
  if (quality < 3) scene.background = texture("sky");
  else if (sky) apply(sky);
  else
    void environment()
      .then((t) => {
        if (!scene.userData.disposed) apply(t);
      })
      .catch(() => {
        scene.background = texture("sky");
      });
  return sun;
}
export function sign(
  scene: T.Object3D,
  text: string,
  color: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  angle = 0,
  floor = false,
) {
  const el = document.createElement("canvas");
  el.width = 512;
  el.height = 256;
  const ctx = el.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.font = "900 200px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 140, 494);
  const map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  const o = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  );
  o.position.set(x, y, z);
  o.rotation.set(floor ? -Math.PI / 2 : 0, angle, 0);
  scene.add(o);
  return o;
}
export function createMap(
  index: number,
  quality: number,
  shadows = quality >= 2,
) {
  const m = arenas[index],
    scene = new T.Scene();
  scene.background = new T.Color("#b6d6ef");
  scene.fog = new T.FogExp2(m.sky, 0.014);
  if (quality < 3 && sky) {
    sky.dispose();
    sky = undefined;
    hdr = undefined;
  }
  if (quality < 2)
    for (const [key, t] of cache) {
      if (key.endsWith("false") && key !== "skyfalse") {
        t.dispose();
        cache.delete(key);
        pending.delete(key);
      }
    }
  const sun = lighting(scene, quality),
    lite = quality <= 1;
  sun.castShadow = shadows && !lite;
  scene.userData.sun = sun;
  const floorLight = outdoorLight(
    m,
    sun.position,
    quality === 0 ? 512 : 1024,
    !sun.castShadow,
  );
  const glass = facade(index);
  const dirt = document.createElement("canvas");
  dirt.width = dirt.height = 256;
  const dc = dirt.getContext("2d")!;
  let seed = 323;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  dc.fillStyle = "#fff";
  dc.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 330; i++) {
    dc.fillStyle = "rgba(58,41,24," + rnd() * 0.15 + ")";
    dc.fillRect(rnd() * 256, 0, 1 + rnd() * 6, 2 + Math.pow(rnd(), 4) * 70);
  }
  const dirtMap = new T.CanvasTexture(dirt);
  scene.userData.maps = [glass, dirtMap, floorLight];
  const items = new Map<string, { transform: T.Matrix4; color: T.Color }[]>(),
    mats = new Map<string, T.Material>();
  // Keep trim inside the lot on shared edges. One building must never
  // generate a second set of sills or skirts through its neighbour.
  let lot:
    { left: number; right: number; back: number; front: number } | undefined;
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    kind = "",
    angle = 0,
  ) {
    if (lot && !angle) {
      const left = Math.max(lot.left, x - w / 2),
        right = Math.min(lot.right, x + w / 2);
      const back = Math.max(lot.back, z - d / 2),
        front = Math.min(lot.front, z + d / 2);
      if (right - left < 0.01 || front - back < 0.01) return;
      x = (left + right) / 2;
      w = right - left;
      z = (front + back) / 2;
      d = front - back;
    }
    const floor = w === 90,
      building = kind === "stucco" || kind === "brick";
    const key = kind + (floor ? "floor" : "");
    if (!items.has(key)) {
      items.set(key, []);
      const mat = lite
        ? new T.MeshBasicMaterial()
        : new T.MeshStandardMaterial({
            roughness: 0.82,
            metalness: kind === "metal" ? 0.32 : 0.02,
          });
      if (kind === "window") mat.map = glass;
      else if (kind) {
        mat.map = texture(kind + "_diff", lite);
        if (mat instanceof T.MeshStandardMaterial) {
          mat.normalMap = texture(kind + "_nor");
          mat.roughnessMap = texture(kind + "_rough");
          mat.normalScale.setScalar(0.62);
        }
      }
      mat.customProgramCacheKey = () => key + quality;
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 loc; varying vec3 faceLight; varying vec2 boxUV;\n" +
          shader.vertexShader.replace(
            "#include <uv_vertex>",
            `#include <uv_vertex>
       vec3 sz = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
       loc=(instanceMatrix*vec4(position,1.0)).xyz;boxUV=uv;
       vec3 wn=normalize(mat3(instanceMatrix)*normal);
       faceLight=vec3(.63,.72,.85)+vec3(.99,.85,.68)*max(0.,dot(wn,normalize(vec3(-26.,27.,18.))));
       vec2 tiling=(abs(normal.y)>.5?sz.xz:abs(normal.x)>.5?sz.zy:sz.xy)/3.2;
       #ifdef USE_MAP
       vMapUv*=${kind === "window" ? "vec2(1.0)" : "tiling"};
       #endif
       #ifdef USE_NORMALMAP
       vNormalMapUv*=tiling;
       #endif
       #ifdef USE_ROUGHNESSMAP
       vRoughnessMapUv*=tiling;
       #endif`,
          );
        shader.uniforms.baked = { value: floorLight };
        shader.uniforms.weather = { value: dirtMap };
        shader.fragmentShader =
          "uniform sampler2D baked;uniform sampler2D weather;varying vec3 loc; varying vec3 faceLight;varying vec2 boxUV;\n" +
          shader.fragmentShader.replace(
            "#include <map_fragment>",
            `#include <map_fragment>
       ${lite ? "diffuseColor.rgb*=faceLight;" : ""}
       ${floor ? "diffuseColor.rgb*=mix(vec3(.06,.09,.16),vec3(1.),pow(texture2D(baked,loc.xz/60.+.5).r,2.2));" : ""}
       ${building ? "diffuseColor.rgb*=mix(vec3(.52,.46,.41),vec3(1.0),smoothstep(.0,2.15,loc.y));diffuseColor.rgb*=.69+.31*smoothstep(.0,.17,1.-boxUV.y);diffuseColor.rgb*=texture2D(weather,boxUV).rgb;" : ""}`,
          );
      };
      mats.set(key, mat);
    }
    items.get(key)!.push({
      transform: new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(0, 0, angle)),
        new T.Vector3(w, h, d),
      ),
      color: new T.Color(color),
    });
  }
  const props = new Map<string, T.Matrix4[]>();
  function prop(
    n: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) {
    if (!props.has(n)) props.set(n, []);
    props
      .get(n)!
      .push(
        new T.Matrix4().compose(
          new T.Vector3(x, y + h / 2, z),
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle),
          new T.Vector3(w, h, d),
        ),
      );
  }
  box(
    0,
    -0.15,
    0,
    90,
    0.3,
    90,
    index === 0 ? "#efd9bc" : "#c3cad0",
    ["sand", "road", "paving"][index],
  );
  const accent = m.trim;
  let no = 0;
  for (const b of m.blocks) {
    lot = undefined;
    const { x, z, w, d, h, type } = b;
    if (type === "crate" || type === "barrel" || type === "container") {
      prop(
        type === "crate"
          ? "wooden_crate_01"
          : type === "barrel"
            ? "Barrel_01"
            : "industrial_pastic_container",
        x,
        0,
        z,
        w,
        h,
        d,
      );
      continue;
    }
    const building = type === "house" || type === "tower",
      roof = index === 2 ? "#aa5132" : "#eee0ca";
    // Split each tread at the material seam. Preserve the collision height.
    const bodyHeight = building ? h : h - 0.08;
    box(
      x,
      bodyHeight / 2,
      z,
      w,
      bodyHeight,
      d,
      building
        ? [
            ["#ffd59d", "#ffe1b2", "#f1ac78", "#fee7cb"],
            ["#b0bfd1", "#bb9f87", "#a8afb5", "#838b9b"],
            ["#f4a279", "#eab351", "#edcd95", "#ef8b70"],
          ][index][no % 4]
        : "#a8a094",
      building ? ["stucco", "brick", "stucco"][index] : "wall",
    );
    if (!building) {
      box(x, h - 0.04, z, w, 0.08, d, "#c89e4a");
      continue;
    }
    const adjacent = (sx: number, sz: number) =>
      m.blocks.some((other) => {
        if (other === b || other.type !== "house") return false;
        const dx = other.x - x,
          dz = other.z - z;
        const rx = (w + other.w) / 2,
          rz = (d + other.d) / 2;
        return sx !== 0
          ? Math.abs(sx * dx - rx) < 0.001 && Math.abs(dz) < rz - 0.001
          : Math.abs(sz * dz - rz) < 0.001 && Math.abs(dx) < rx - 0.001;
      });
    const left = adjacent(-1, 0),
      right = adjacent(1, 0),
      back = adjacent(0, -1),
      frontWall = adjacent(0, 1);
    const endX = (side: number) => (side < 0 ? left : right);
    const endZ = (side: number) => (side < 0 ? back : frontWall);
    lot = {
      left: left ? x - w / 2 + 0.016 : -Infinity,
      right: right ? x + w / 2 - 0.016 : Infinity,
      back: back ? z - d / 2 + 0.016 : -Infinity,
      front: frontWall ? z + d / 2 - 0.016 : Infinity,
    };
    box(
      x,
      0.28,
      z,
      w + 0.06,
      0.56,
      d + 0.06,
      index === 1 ? accent : "#978370",
      "wall",
    );
    box(x, 0.6, z, w + 0.09, 0.08, d + 0.09, roof);
    // Use individual posts at the corners, never a second full-length wall.
    if (index < 2)
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          if (endX(sx) && endZ(sz)) continue;
          const px = x + sx * (w / 2 - (endX(sx) ? 0.23 : 0.1));
          const pz = z + sz * (d / 2 - (endZ(sz) ? 0.23 : 0.1));
          box(
            px,
            (h + 0.3) / 2,
            pz,
            0.36,
            h - 0.96,
            0.36,
            index === 0 ? "#d3b795" : "#4b5966",
            index === 0 ? "stucco" : "metal",
          );
        }
    if (index === 0) {
      for (const side of [-1, 1]) {
        if (endZ(side)) continue;
        box(
          x,
          h + 0.24,
          z + (side * d) / 2,
          w,
          0.48,
          0.19,
          "#debd94",
          "stucco",
        );
        for (let j = 0; j < w; j += 1.12)
          box(
            x - w / 2 + j + 0.25,
            h + 0.52,
            z + (side * d) / 2,
            0.41,
            0.18,
            0.22,
            "#ecd4ad",
          );
      }
    } else if (index === 1) {
      box(x, h - 0.96, z, w + 0.13, 0.45, d + 0.13, accent);
    }
    box(x, h - 0.18, z, w + 0.26, 0.25, d + 0.26, roof);
    box(x, h - 0.5, z, w + 0.05, 0.08, d + 0.05, accent);
    if (index === 2)
      for (const s of [-1, 1])
        box(
          x + (s * w) / 4,
          h + 0.44,
          z,
          w * 0.57,
          0.21,
          d + (s < 0 ? 0.28 : 0.34),
          roof,
          "",
          -s * 0.36,
        );
    else {
      box(x - 0.4, h + 0.47, z, 1.7, 0.95, 1.55, "#94958e", "metal");
      if (no % 2 === 0) {
        box(x + 0.8, h + 1.6, z, 0.055, 3.8, 0.055, "#384049");
        for (let i = 0; i < 4; i++)
          box(x + 0.8, h + 3 + i * 0.14, z, 0.8, 0.034, 0.035, "#384049");
      }
    }
    for (const s of [-1, 1]) {
      if (!endZ(s))
        for (let j = 0; j < Math.floor(w / 2.1); j++) {
          const xx = x - w / 2 + 1.3 + 2.1 * j,
            zz = z + s * (d / 2 + 0.055);
          if (h > 4) {
            box(xx, 3.55, zz, 1.24, 1.58, 0.12, accent);
            box(
              xx,
              3.55,
              zz + s * 0.091,
              1.03,
              1.41,
              0.04,
              "#ffffff",
              "window",
            );
            // The vertical mullion is already painted into the pane texture.
            box(xx, 2.77, zz + s * 0.1, 1.41, 0.12, 0.43, roof);
            if (index === 2)
              for (const a of [-1, 1])
                box(xx + a * 0.83, 3.55, zz, 0.38, 1.55, 0.14, accent);
          }
        }
      if (!endX(s) && h > 4)
        for (let j = 0; j < Math.floor(d / 2.2); j++) {
          const xx = x + s * (w / 2 + 0.04),
            zz = z - d / 2 + 1.3 + j * 2.15;
          box(xx, Math.min(3.55, h - 0.98), zz, 0.13, 1.27, 1.2, accent);
          box(
            xx + s * 0.09,
            Math.min(3.55, h - 0.98),
            zz,
            0.05,
            1.09,
            1,
            "#ffffff",
            "window",
          );
          box(xx, Math.min(2.9, h - 1.6), zz, 0.32, 0.11, 1.36, roof);
        }
    }
    if (h > 4) {
      for (const side of [-1, 1]) {
        const az = z + side * (d / 2 + 0.38),
          ax = x + side * (w / 2 + 0.38);
        if (!endZ(side) && (index === 2 || (no % 2 === 1 && quality > 0))) {
          const col = index === 2 ? "#484940" : accent;
          box(x, 2.75, az, w * 0.85, 0.13, 0.8, roof);
          box(x, 3.39, az + side * 0.4, w * 0.85, 0.06, 0.06, col);
          for (let i = 0; i < w * 0.83; i += 0.31)
            box(x - w * 0.42 + i, 3.04, az + side * 0.4, 0.04, 0.68, 0.04, col);
        }
        if (endX(side)) continue;
        if (h >= 6 && quality > 0) {
          for (let j = 0; j < Math.floor(d / 2.2); j++) {
            const zz = z - d / 2 + 1.3 + j * 2.15;
            box(
              ax - side * 0.284,
              5.17,
              zz,
              0.14,
              1.05,
              1.2,
              "#dadaca",
              "window",
            );
            box(ax - side * 0.26, 4.63, zz, 0.33, 0.1, 1.37, roof);
          }
        }
        if ((index === 1 || no % 3 === 1) && quality > 0) {
          box(ax, 2.76, z, 0.86, 0.085, d * 0.86, accent);
          for (let j = 0; j < d * 0.84; j += 0.48)
            box(
              ax,
              2.82,
              z - d * 0.42 + j,
              0.91,
              0.044,
              0.21,
              index === 1 ? "#404955" : "#ffe4b5",
            );
        }
      }
    }
    const side = z > 0 ? -1 : 1,
      front = z + side * (d / 2 + 0.12);
    if (!endZ(side)) {
      if (no % 3 === 0 || Math.abs(z) < 18) {
        prop(
          "rollershutter_door",
          x,
          0,
          front,
          Math.min(w - 0.3, 3.3),
          2.52,
          0.23,
          side > 0 ? 0 : Math.PI,
        );
        if (quality >= 3)
          prop(
            "security_light",
            x,
            2.55,
            front,
            0.48,
            0.26,
            0.3,
            side > 0 ? 0 : Math.PI,
          );
      } else {
        box(x, 1.18, front, 1.5, 2.36, 0.19, "#41474b", "metal");
        box(x, 2.4, front, 1.87, 0.14, 0.56, accent);
      }
    }
    if (Math.abs(x) < 20 && Math.abs(z) < 20) {
      sign(
        scene,
        x < 0 ? "A  ‹" : "›  B",
        index === 1 ? "#ffb25d" : "#9e351d",
        2.45,
        1.42,
        x + (x < 0 ? 1 : -1) * (w / 2 + 0.05),
        1.55,
        z,
        x < 0 ? Math.PI / 2 : -Math.PI / 2,
      );
    }
    if (quality >= 3 && no % 3 === 0)
      prop("portable_generator", x, h, z + 1, 1.45, 0.95, 0.8);
    no++;
  }
  lot = undefined;
  for (const s of [-1, 1]) {
    if (quality >= 2)
      prop(
        "street_lamp_01",
        s * 23.75,
        0,
        -s * 12,
        1.2,
        5.8,
        0.34,
        s < 0 ? 0 : Math.PI,
      );
    for (let i = 0; i < 12; i++) {
      if (quality > 0)
        box(
          i * 8 - 44,
          3,
          s * (33 + (i % 4) * 3),
          7,
          8 + ((i * 7) % 11),
          8,
          "#afa28f",
          "wall",
        );
      if (quality > 0)
        box(
          s * (35.25 + (i % 3) * 3),
          3,
          i * 8 - 43.75,
          9,
          10 + ((i * 3) % 13),
          8,
          "#998e80",
          "wall",
        );
      box(s * 12, 0.009, s * 2 + i * 0.45 - 2.6, 0.19, 0.018, 0.23, "#ffe295");
    }
  }
  for (const l of m.ladders)
    prop("wooden_ladder", l.x, 0, l.z, 0.85, 2.08, 0.22);
  for (const [j, l] of m.sites.entries()) {
    const ring = new T.Mesh(
      new T.RingGeometry(2.85, 3, 64),
      new T.MeshBasicMaterial({
        color: 0xe6782e,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(l.x, 0.016, l.z);
    scene.add(ring);
    sign(scene, j ? "B" : "A", "#e6782e", 4, 3, l.x, 0.022, l.z, 0, true);
  }
  for (const [key, transforms] of items) {
    const obj = new T.InstancedMesh(
      new T.BoxGeometry(),
      mats.get(key),
      transforms.length,
    );
    transforms.forEach((v, i) => {
      obj.setMatrixAt(i, v.transform);
      obj.setColorAt(i, v.color);
    });
    obj.castShadow = true;
    obj.receiveShadow = true;
    scene.add(obj);
  }
  // Repack only the visible instances on low-end hardware. Shadow passes
  // on higher tiers need the complete batch, including off-camera casters.
  const culls: (() => void)[] = [],
    frustum = new T.Frustum(),
    pv = new T.Matrix4();
  if (lite)
    scene.onBeforeRender = (_renderer, _scene, camera) => {
      frustum.setFromProjectionMatrix(
        pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      for (const visit of culls) visit();
    };
  for (const [n, instances] of props) {
    mountModel(propAsset(n, lite), (model) => {
      if (scene.userData.disposed) return;
      const normalized = fit(model.scene.clone(), 1, 1, 1);
      normalized.updateMatrixWorld(true);
      normalized.traverse((child) => {
        if (!(child instanceof T.Mesh)) return;
        const src = child.material as T.MeshStandardMaterial;
        const mat = lite
          ? new T.MeshLambertMaterial({ map: src.map, color: src.color })
          : src.clone();
        if (n === "industrial_pastic_container") {
          mat.color.set("#eaf5fa");
          mat.emissive.set("#151d28");
        }
        const batch = new T.InstancedMesh(
          child.geometry,
          mat,
          instances.length,
        );
        batch.userData.sharedGeometry = true;
        const matrices = instances.map((matrix) =>
          new T.Matrix4().multiplyMatrices(matrix, child.matrixWorld),
        );
        matrices.forEach((matrix, i) => batch.setMatrixAt(i, matrix));
        if (lite) {
          batch.frustumCulled = false;
          child.geometry.computeBoundingSphere();
          const bounds = matrices.map((m) =>
            child.geometry.boundingSphere!.clone().applyMatrix4(m),
          );
          const order = new Int32Array(matrices.length).fill(-1);
          culls.push(() => {
            let count = 0,
              dirty = false;
            for (let j = 0; j < bounds.length; j++) {
              if (!frustum.intersectsSphere(bounds[j])) continue;
              if (order[count] !== j) {
                order[count] = j;
                batch.setMatrixAt(count, matrices[j]);
                dirty = true;
              }
              count++;
            }
            batch.count = count;
            batch.visible = count > 0;
            if (dirty) batch.instanceMatrix.needsUpdate = true;
          });
        }
        batch.castShadow = true;
        batch.receiveShadow = true;
        scene.add(batch);
        sun.shadow.needsUpdate = true;
      });
    });
  }
  streetLines(scene, index, quality);
  horizon(scene, index, quality);
  return scene;
}

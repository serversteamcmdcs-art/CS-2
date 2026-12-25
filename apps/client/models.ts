import * as T from "three";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { guns, skins } from "../../packages/game-config/weapons";
const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();
// Mount decoded models synchronously so the first frame already contains props and hands.
const decoded = new WeakMap<Promise<GLTF>, GLTF>();
export function mountModel(
  pending: Promise<GLTF>,
  attach: (model: GLTF) => void,
) {
  const model = decoded.get(pending);
  if (model) attach(model);
  else void pending.then(attach, () => {}); // The preload queue handles failures and retry.
}
export function asset(url: string) {
  if (!cache.has(url)) {
    const pending = loader.loadAsync("/" + url);
    cache.set(url, pending);
    pending.then(
      (model) => decoded.set(pending, model),
      () => {
        if (cache.get(url) === pending) cache.delete(url);
      },
    );
  }
  return cache.get(url)!;
}
export function propAsset(n: string, lite: boolean) {
  return asset(
    lite ? "lite/" + n + ".glb" : "models/" + n + "/" + n + "_1k.gltf",
  );
}
export function fit(o: T.Object3D, w: number, h: number, d: number) {
  const b = new T.Box3().setFromObject(o),
    s = b.getSize(new T.Vector3()),
    c = b.getCenter(new T.Vector3());
  const group = new T.Group();
  group.add(o);
  o.position.sub(c);
  group.scale.set(w / s.x, h / s.y, d / s.z);
  return group;
}
let liteMode = true;
export function modelQueue(q: number) {
  const lite = q < 2;
  const jobs = new Set([
    "characters/swat.glb",
    "arms/hands.glb",
    "weapons/cookingKnife.glb",
  ]);
  for (const [id, g] of Object.entries(guns)) {
    if (id === "knife" || id === "device") continue;
    jobs.add("lite/" + g.file + ".glb");
    if (!lite) jobs.add("weapons/" + g.file + ".gltf");
  }
  const props = [
    "wooden_crate_01",
    "Barrel_01",
    "industrial_pastic_container",
    "wooden_ladder",
    "rollershutter_door",
    "portable_generator",
  ];
  if (q >= 2) props.push("street_lamp_01");
  if (q >= 3) props.push("security_light");
  return [
    ...Array.from(jobs, (url) => () => asset(url)),
    ...props.map((n) => () => propAsset(n, lite)),
  ];
}
export function compactModels(enabled: boolean) {
  liteMode = enabled;
}
export function weapon(id: string, skin = "Графит", lod = false) {
  const group = new T.Group(),
    g = guns[id];
  if (id === "device") {
    mountModel(propAsset("portable_generator", liteMode), (m) =>
      group.add(fit(m.scene.clone(), 0.3, 0.19, 0.2)),
    );
    return group;
  }
  mountModel(
    asset(
      (liteMode || lod) && id !== "knife"
        ? "lite/" + g.file + ".glb"
        : "weapons/" + g.file + (id === "knife" ? ".glb" : ".gltf"),
    ),
    (m) => {
      const gun = m.scene.clone(),
        low = lod && !!gun.getObjectByName("LOD");
      gun.traverse((o: any) => {
        if (!o.isMesh) return;
        o.visible = low ? o.name === "LOD" : o.name !== "LOD";
        if (g.slot < 3) {
          o.material = o.material.clone();
          o.material.color.set(skins[skin] || "#fff").multiplyScalar(1.7);
          o.material.metalness *= 0.48;
          o.material.roughness = Math.max(0.4, o.material.roughness);
          o.material.userData.own = true;
        }
        o.castShadow = false;
        o.userData.base = o.position.clone();
        if (["Bolt", "Pump", "Magazine"].includes(o.name))
          group.userData[o.name] = o;
      });
      if (id === "knife") {
        gun.rotation.set(0, Math.PI / 2, Math.PI / 2, "YXZ");
        gun.scale.setScalar(0.52);
      }
      if (g.slot === 4) gun.scale.setScalar(1.7);
      group.add(gun);
    },
  );
  return group;
}
export function disposeOwned(object: T.Object3D) {
  object.traverse((o: any) => {
    if (o.material?.userData?.own) o.material.dispose();
    if (o.isSkinnedMesh) o.skeleton?.dispose();
  });
  object.removeFromParent();
}
function pose(root: T.Group, side: string, target: T.Vector3) {
  const a = root.getObjectByName("UpperArm" + side)!,
    b = root.getObjectByName("LowerArm" + side)!,
    c = root.getObjectByName("Wrist" + side)!;
  const v = (o: T.Object3D) => o.getWorldPosition(new T.Vector3());
  const start = v(a),
    end = root.localToWorld(target),
    dir = end.clone().sub(start).normalize();
  const l1 = start.distanceTo(v(b)),
    l2 = v(b).distanceTo(v(c)),
    d = Math.min(l1 + l2 - 0.001, start.distanceTo(end));
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const pole = new T.Vector3(side === "L" ? 1 : -1, -1.7, -0.8).applyQuaternion(
    root.quaternion,
  );
  pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  const elbow = start
    .clone()
    .addScaledVector(dir, along)
    .addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  function rotate(o: T.Object3D, child: T.Object3D, to: T.Vector3) {
    const origin = v(o),
      q = new T.Quaternion().setFromUnitVectors(
        v(child).sub(origin).normalize(),
        to.clone().sub(origin).normalize(),
      );
    const parent = o.parent!.getWorldQuaternion(new T.Quaternion());
    o.quaternion.premultiply(
      parent.clone().invert().multiply(q).multiply(parent),
    );
    o.updateMatrixWorld(true);
  }
  rotate(a, b, elbow);
  rotate(b, c, end);
  const index = root.getObjectByName("Middle1" + side)!;
  rotate(
    c,
    index,
    end
      .clone()
      .add(
        new T.Vector3(
          side === "L" ? -0.06 : 0.055,
          0.055,
          0.05,
        ).applyQuaternion(root.quaternion),
      ),
  );
}

export class Operator {
  root = new T.Group();
  mix?: T.AnimationMixer;
  actions: T.AnimationAction[] = [];
  index = -1;
  hand?: T.Object3D;
  held = new T.Group();
  current = "";
  constructor(
    public team: number,
    public menu = false,
  ) {
    this.root.add(this.held);
    mountModel(asset("characters/swat.glb"), (m) => {
      const fig = clone(m.scene);
      fig.traverse((o: any) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.frustumCulled = false;
        const mat = (o.material = o.material.clone());
        mat.userData.own = true;
        if (mat.name === "Swat")
          mat.color.set(menu ? "#596573" : team ? "#d35430" : "#267ecc");
        if (mat.name === "Swat_Black") mat.color.set("#20242c");
        if (mat.name === "Visor") {
          mat.color.set(menu ? "#ffa836" : team ? "#ff8b38" : "#4be0ff");
          mat.metalness = 0.45;
          mat.roughness = 0.24;
        }
        if (mat.name === "Skin") mat.color.set("#282e35");
      });
      this.root.add(fig);
      this.hand = fig.getObjectByName("WristR");
      this.mix = new T.AnimationMixer(fig);
      this.actions = [
        "Idle_Gun_Pointing",
        "Run_Shoot",
        "Death",
        "Idle_Gun",
        "Run_Left",
        "Run_Right",
        "Run_Back",
        "Walk",
        "Interact",
      ].map((n) =>
        this.mix!.clipAction(
          m.animations.find((v) => v.name.endsWith("|" + n))!,
        ),
      );
      this.actions[2].setLoop(T.LoopOnce, 1).clampWhenFinished = true;
    });
  }
  update(
    dt: number,
    id: string,
    skin: string,
    run = false,
    dead = false,
    pitch = 0,
    strafe = 0,
    forward = 0,
    reload = false,
    air = false,
    fire = false,
  ) {
    if (!this.mix || !this.hand) return;
    const speed = Math.hypot(strafe, forward);
    const idx = dead
      ? 2
      : this.menu
        ? 3
        : reload
          ? 8
          : !run || air
            ? 0
            : speed < 3
              ? 7
              : Math.abs(strafe) > Math.abs(forward)
                ? strafe < 0
                  ? 4
                  : 5
                : forward < 0
                  ? 6
                  : 1;
    if (idx !== this.index) {
      this.actions[this.index]?.fadeOut(0.15);
      this.actions[idx].reset().fadeIn(0.15).play();
      this.index = idx;
    }
    this.actions[idx].timeScale =
      run && !dead && !reload
        ? T.MathUtils.clamp(speed / (idx === 7 ? 2.3 : 5), 0.6, 1.35)
        : 1;
    this.mix.update(dt);
    if (this.current !== id + skin) {
      disposeOwned(this.held);
      this.held = weapon(id, skin, !this.menu);
      this.root.add(this.held);
      this.current = id + skin;
    }
    this.held.visible = !dead;
    if (this.menu) {
      const breath = Math.sin(this.mix.time * 2) * 0.009;
      pose(this.root, "R", new T.Vector3(-0.177, 1.15 + breath, 0.28));
      pose(this.root, "L", new T.Vector3(0.255, 1.075 + breath, 0.29));
      this.held.position.set(0.085, 1.199 + breath, 0.341);
      this.held.rotation.set(-0.31, -1.82, 0.04, "YXZ");
      return;
    }
    if (dead) return;
    const long = guns[id].slot === 1;
    const bounce =
      (run ? 0.022 : 0.004) * Math.sin(this.mix.time * (run ? 14 : 2));
    const charge = reload ? Math.sin(this.mix.time * 5) * 0.07 : 0;
    const line = T.MathUtils.clamp(pitch, -0.9, 0.9);
    this.held.rotation.set(
      line + (fire ? 0.06 : 0) - (reload ? 0.45 : 0),
      Math.PI,
      reload ? 0.38 : 0,
      "YXZ",
    );
    this.held.position.set(
      -0.075,
      1.35 + bounce + Math.sin(line) * 0.3 + charge,
      0.12 + (long ? 0.37 : 0.29) * Math.cos(line) - (fire ? 0.05 : 0),
    );
    const grip = (p: T.Vector3) =>
      p.applyQuaternion(this.held.quaternion).add(this.held.position);
    pose(this.root, "R", grip(new T.Vector3(0.048, -0.09, long ? 0.23 : 0.09)));
    if (long)
      pose(
        this.root,
        "L",
        grip(
          new T.Vector3(
            -0.071,
            reload ? -0.14 : -0.015,
            reload ? 0.12 : -0.028,
          ),
        ),
      );
  }
}
// Split and pose the licensed rig at each wrist. Bake vertex positions for the view model.
const sockets: Record<string, number[]> = {
  rifle: [-0.047, 0.178, 0.065, -0.113],
  storm: [-0.015, 0.179, 0.088, -0.101],
  heavy: [-0.067, 0.228, 0.045, -0.063],
  shot: [0.057, 0.259, 0.057, -0.26],
  smg: [-0.009, 0.2, 0.044, -0.065],
  sniper: [-0.027, 0.315, 0.066, 0.021],
  pistol: [-0.036, 0.074],
};
const handGeometries = new Map<number, T.BufferGeometry>();
const gloves = new T.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.82,
});
export function hands(id: string) {
  const group = new T.Group();
  mountModel(asset("arms/hands.glb"), (m) => {
    const mesh = m.scene.getObjectByProperty(
      "isSkinnedMesh",
      true,
    ) as T.SkinnedMesh;
    if (!mesh) return;
    m.scene.updateMatrixWorld(true);
    for (const sign of [-1, 1]) {
      if (sign < 0 && guns[id].slot !== 1) continue;
      let geom = handGeometries.get(sign);
      if (!geom) {
        geom = mesh.geometry.clone();
        const attr = geom.attributes.position,
          indices: number[] = [],
          colors = new T.BufferAttribute(new Float32Array(attr.count * 3), 3);
        const glove = new T.Color(0x343d47),
          sleeve = new T.Color(0x525e65),
          cuff = new T.Color(0x1e262b);
        const v = new T.Vector3(),
          wrist = new T.Vector3(sign * 4.98, -3.08, -1.96);
        const q = new T.Quaternion().setFromUnitVectors(
          new T.Vector3(sign * 1.35, -1.28, -1.91).normalize(),
          new T.Vector3(sign > 0 ? -0.32 : 0.52, 0.36, -1).normalize(),
        );
        for (let j = 0; j < attr.count; j++) {
          mesh.getVertexPosition(j, v);
          v.applyMatrix4(mesh.matrixWorld)
            .sub(wrist)
            .multiplyScalar(0.078)
            .applyQuaternion(q);
          // Keep the forearm clear of the receiver and close the fingers toward the grip.
          const tint = v.z < 0.014 ? glove : v.z < 0.048 ? cuff : sleeve;
          colors.setXYZ(j, tint.r, tint.g, tint.b);
          if (sign > 0) {
            const x = 0.707 * (v.x + v.y),
              y = 0.707 * (v.y - v.x);
            v.x = x + 0.013 * T.MathUtils.smoothstep(-v.z, 0.025, 0.075);
            v.y =
              y -
              0.038 *
                T.MathUtils.smoothstep(-x, 0.012, 0.045) *
                (1 - T.MathUtils.smoothstep(-v.z, 0.036, 0.07));
            // Roll the distal segments around the front of the grip.
            if (v.z < -0.078) {
              const angle = Math.min(3.45, (-v.z - 0.078) / 0.027);
              const radius = 0.027 + v.x * 0.66;
              v.x = radius * Math.cos(angle) - 0.027;
              v.z = -0.078 - radius * Math.sin(angle);
            }
          } else {
            const curl = T.MathUtils.smoothstep(-v.z, 0.055, 0.14);
            v.x += 0.038 * curl;
            v.y += curl * 0.045;
          }
          if (v.z > 0) {
            v.x += sign * v.z * 0.32;
            v.y -= v.z * 0.24;
          }
          attr.setXYZ(j, v.x, v.y, v.z);
        }
        const index = mesh.geometry.index;
        for (let j = 0; j < (index?.count ?? attr.count); j += 3) {
          const a = index ? index.getX(j) : j;
          if (mesh.geometry.attributes.position.getX(a) * sign > 0)
            indices.push(
              a,
              index ? index.getX(j + 1) : j + 1,
              index ? index.getX(j + 2) : j + 2,
            );
        }
        geom.setAttribute("color", colors);
        geom.setIndex(indices);
        geom.computeVertexNormals();
        geom.computeBoundingSphere();
        geom.computeBoundingBox();
        handGeometries.set(sign, geom);
      }
      const hand = new T.Mesh(geom, gloves);
      hand.name = sign < 0 ? "support" : "trigger";
      const [gy, gz, sy, sz] = sockets[id] || [-0.035, 0.035];
      hand.position.set(
        sign * 0.032,
        sign > 0 ? gy - 0.023 : sy - 0.049,
        sign > 0 ? gz + 0.068 : sz + 0.086,
      );
      hand.userData.home = hand.position.clone();
      group.userData[hand.name] = hand;
      group.add(hand);
    }
  });
  return group;
}

import { visible } from "../../packages/game-engine";
import { arenas } from "../../packages/game-config/maps";
import { eye, type Vec, type Player } from "../../packages/shared";
const samples: Record<string, string> = {
  stone: "footstep_concrete",
  wood: "footstep_wood",
  reload: "impactMetal_light",
  hit: "impactPunch_heavy",
  click: "impactGeneric_light",
  shot: "impactMetal_heavy",
  blast: "impactWood_heavy",
};
class AudioBus {
  ctx?: AudioContext;
  bank: Record<string, AudioBuffer> = {};
  noise?: AudioBuffer;
  start() {
    if (!this.ctx) {
      if (typeof AudioContext === "undefined") return;
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      const ctx = this.ctx;
      const b = (this.noise = ctx.createBuffer(
        1,
        ctx.sampleRate,
        ctx.sampleRate,
      ));
      for (let j = 0; j < b.length; j++)
        b.getChannelData(0)[j] = Math.random() * 2 - 1;
      for (const [k, v] of Object.entries(samples))
        Promise.resolve()
          .then(async () => {
            for (const ext of ["ogg", "wav"]) {
              try {
                const response = await fetch("/sounds/" + v + "_000." + ext);
                if (response.ok)
                  return await ctx.decodeAudioData(
                    await response.arrayBuffer(),
                  );
              } catch {}
            }
            throw Error("audio unavailable");
          })
          .then((b) => (this.bank[k] = b))
          .catch(() => {});
    }
    if (this.ctx.state !== "running") void this.ctx.resume().catch(() => {});
  }
  play(kind: string, volume: number, p?: Vec, me?: Player, map = 0, gun = "") {
    const ctx = this.ctx;
    if (!ctx || !volume) return;
    const gain = ctx.createGain(),
      now = ctx.currentTime;
    gain.gain.value = volume * 0.55;
    if (p && me) {
      const a = eye(me),
        dx = p.x - a.x,
        dz = p.z - a.z,
        dy = p.y - a.y;
      const pan = ctx.createPanner();
      pan.positionX.value = dx * Math.cos(me.yaw) + dz * Math.sin(me.yaw);
      pan.positionY.value = dy;
      pan.positionZ.value = dz * Math.cos(me.yaw) - dx * Math.sin(me.yaw);
      pan.refDistance = 3;
      pan.panningModel = "equalpower";
      if (!visible(arenas[map], a, { ...p, y: p.y + 0.15 })) {
        const f = ctx.createBiquadFilter();
        f.frequency.value = 680;
        gain.connect(f).connect(pan);
        gain.gain.value *= 0.48;
      } else gain.connect(pan);
      pan.connect(ctx.destination);
    } else gain.connect(ctx.destination);
    if (this.bank[kind]) {
      const src = ctx.createBufferSource();
      src.buffer = this.bank[kind];
      src.playbackRate.value = 0.94 + Math.random() * 0.15;
      src.connect(gain);
      src.start();
    }
    if (kind === "shot" || kind === "blast") {
      const src = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        env = ctx.createGain();
      const len =
        kind === "blast"
          ? 0.82
          : gun === "sniper"
            ? 0.5
            : gun === "pistol"
              ? 0.13
              : 0.23;
      src.buffer = this.noise!;
      filter.frequency.setValueAtTime(
        kind === "blast" ? 570 : gun === "pistol" ? 5000 : 3000,
        now,
      );
      filter.frequency.exponentialRampToValueAtTime(110, now + len);
      env.gain.setValueAtTime(1.7, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + len);
      src.connect(filter).connect(env).connect(gain);
      src.start();
      src.stop(now + len);
    }
  }
}
export const audio = new AudioBus();

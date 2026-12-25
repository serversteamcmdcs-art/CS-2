import { modelQueue, hands } from "./models";
import { textureQueue } from "./arena";
import { get, set } from "./state";
let generation = 0;
export async function preload() {
  const current = ++generation;
  if (get().software) {
    set({ loadProgress: 100, assetError: false });
    return;
  }
  const q = get().cfg.quality;
  const queue: (() => Promise<unknown>)[] = [
    ...modelQueue(q),
    ...textureQueue(q),
  ];
  const total = queue.length;
  let count = 0,
    failed = false;
  set({ loadProgress: 0, assetError: false });
  async function worker() {
    while (current === generation && queue.length) {
      const job = queue.shift()!;
      let timer: number | undefined;
      try {
        await Promise.race([
          job(),
          new Promise((_, reject) => {
            timer = window.setTimeout(() => reject(Error("timeout")), 45000);
          }),
        ]);
      } catch {
        failed = true;
      } finally {
        clearTimeout(timer);
      }
      if (current === generation)
        set({
          loadProgress: Math.min(99, Math.floor((++count * 100) / total)),
        });
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  if (current !== generation) return;
  if (!failed) hands("rifle"); // prepare both wrist meshes once, before the first match
  set({ assetError: failed, loadProgress: failed ? 0 : 100 });
}

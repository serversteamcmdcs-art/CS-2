import { encodeSnapshot } from "../packages/protocol/snapshot";
import R from "@dimforge/rapier3d-compat";
import { Room } from "../apps/server/room";
import { pack } from "msgpackr";
await R.init();
for (let map = 0; map < 3; map++) {
  const room = new Room({
    t: "join",
    private: false,
    mode: "dm",
    bots: 9,
    mins: 5,
    level: 1,
    code: "",
    pass: "",
    map,
  });
  room.add(42, "Benchmark", "Графит");
  const times: number[] = [];
  let bytes = 0;
  for (let i = 0; i < 64 * 60; i++) {
    const t = performance.now();
    room.tick();
    if (i % 3 === 0) {
      bytes += pack({
        t: "snap",
        s: encodeSnapshot(room.state),
        events: room.events,
      }).length;
      room.events = [];
    }
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const ms = times.reduce((a, b) => a + b) / times.length;
  console.log(
    room.map.name,
    "avg",
    ms.toFixed(3),
    "ms, p99",
    times[Math.floor(times.length * 0.99)].toFixed(3),
    "ms, max",
    times.at(-1)?.toFixed(3),
    "ms, KiB/s per client",
    (bytes / 60 / 1024).toFixed(1),
  );
  room.dispose();
}

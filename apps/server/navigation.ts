import { type Arena, type Point } from "../../packages/game-config/maps";
import { overlaps } from "../../packages/game-engine";
import { dist } from "../../packages/shared";
const cell = (i: number) => ({ x: (i % 47) - 23, z: Math.floor(i / 47) - 23 });
// Walkable metre grid. Cache reverse breadth-first trees for shared squad targets.
export class Nav {
  nodes = new Set<number>();
  paths = new Map<number, Map<number, number>>();
  constructor(map: Arena) {
    for (let i = 0; i < 47 * 47; i++)
      if (!map.blocks.some((b) => overlaps(cell(i), b, 0.46)))
        this.nodes.add(i);
  }
  nearest(p: Point) {
    let key = Math.round(p.x) + 23 + 47 * (Math.round(p.z) + 23);
    if (this.nodes.has(key)) return key;
    let best = Infinity;
    for (const i of this.nodes) {
      const d = dist(cell(i), p);
      if (d < best) {
        key = i;
        best = d;
      }
    }
    return key;
  }
  next(p: Point, dest: Point) {
    const from = this.nearest(p),
      to = this.nearest(dest);
    if (from === to) return dest;
    let tree = this.paths.get(to);
    if (!tree) {
      tree = new Map([[to, to]]);
      const q = [to];
      for (let j = 0; j < q.length; j++) {
        const i = q[j];
        if (i === from && q.length === 1) break;
        for (const n of [i - 47, i + 47, i - 1, i + 1])
          if (
            this.nodes.has(n) &&
            !tree.has(n) &&
            Math.abs((n % 47) - (i % 47)) < 2
          ) {
            tree.set(n, i);
            q.push(n);
          }
      }
      if (this.paths.size >= 32)
        this.paths.delete(this.paths.keys().next().value!);
      this.paths.set(to, tree);
    }
    return cell(tree.get(from) ?? from);
  }
}

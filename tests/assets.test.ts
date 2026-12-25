import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { guns } from "../packages/game-config/weapons";
test("Файлы моделей и внешние зависимости glTF", () => {
  for (const g of Object.values(guns)) {
    if (g.slot === 5) continue;
    assert(
      existsSync(
        "assets/weapons/" + g.file + (g.slot === 3 ? ".glb" : ".gltf"),
      ),
    );
  }
  const files = readdirSync("assets", {
    recursive: true,
    encoding: "utf8",
  }) as string[];
  for (const f of files) {
    if (f.endsWith(".glb"))
      assert.equal(
        readFileSync(join("assets", f)).toString("ascii", 0, 4),
        "glTF",
      );
    if (!f.endsWith(".gltf")) continue;
    const gltf = JSON.parse(readFileSync(join("assets", f), "utf8"));
    for (const entry of [...(gltf.images || []), ...gltf.buffers])
      if (entry.uri)
        assert(existsSync(join("assets", dirname(f), entry.uri)), entry.uri);
  }
});

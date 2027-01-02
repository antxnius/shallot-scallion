// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { generate, LOCALS, validateKit, validateShape } from "../../src/core/index.ts";
import type { Kit, Node, Shape } from "../../src/core/index.ts";
import { straightLine } from "./fixtures.ts";

const text = readFileSync(new URL("../../docs/KIT-FORMAT.md", import.meta.url), "utf8");
const blocks = [...text.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]) as Record<string, unknown>);

test("every example in KIT-FORMAT.md is valid and builds something", () => {
  const part = (size: [number, number, number], axis: "x" | "y" = "x"): Kit["parts"][string] => ({ mesh: "m", size, axis, tolerance: { length: [0.1, 10], height: [0.1, 10] } });
  const parts: Kit["parts"] = Object.fromEntries(["post", "rail", "railShort", "gate", "stone", "stoneA", "stoneB", "log", "tuft", "plank"].map((n) => [n, part([1, 0.3, 0.2])]));
  let nodes = 0;
  for (const block of blocks) {
    if ("id" in block && "root" in block) {
      const kit = block as Kit;
      assert.deepEqual(validateKit(kit), { ok: true, value: kit });
      for (const length of [4, 7.3, 12, 25]) assert.deepEqual(generate(kit, straightLine(length)).warnings, []);
    } else if (["line", "face", "area", "spot"].includes(block.type as string)) {
      assert.ok(validateShape(block).ok, JSON.stringify(block));
    } else if (block.type) {
      nodes++;
      const node = block as Node;
      const trees: Node = { type: "group", id: "trees", children: [] };
      const kit: Kit = { id: "example", version: "1.0.0", name: { en: "Example" }, shape: "spot", parts, root: { type: "group", children: [trees, node] } };
      const shape: Shape = node.type === "road" ? straightLine(30) : { type: "spot", position: [0, 0, 0], size: [6, 2, 4] };
      kit.shape = shape.type;
      const l = generate(kit, shape);
      assert.ok(l.stats.instances + l.meshes.length > 0, node.type);
      assert.deepEqual(l.warnings, [], node.type);
    } else {
      const kit = { id: "example", version: "1.0.0", name: { en: "Example" }, shape: "line", params: block, parts, root: { type: "group", children: [] } };
      assert.ok(validateKit(kit).ok);
    }
  }
  assert.equal(nodes, 12);
});

test("KIT-FORMAT.md names every variable", () => {
  for (const name of LOCALS) assert.ok(text.includes(`\`${name}\``), name);
});

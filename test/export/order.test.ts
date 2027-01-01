// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Which ground surface lies on top. Run: node --test test/export/order.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Shape, Terrain } from "../../src/core/index.ts";
import { generate, prepareKit } from "../../src/core/index.ts";
import { bottomToTop, partLooks, surfaceHeight, toGlb } from "../../src/export/index.ts";
import type { GlbOptions, Structure } from "../../src/export/index.ts";
import { heapsOf } from "../../src/export/order.ts";
import { builtinKit } from "../../src/kits/index.ts";
import { partLibrary } from "../../src/parts/index.ts";
import { yard } from "./yard.ts";

const hill: Terrain = { height: (x, z) => x * 0.4 + z * z * 0.02 + 30 };
const make = (kit: string, shape: Shape, terrain?: Terrain): Structure => {
  const ready = prepareKit(builtinKit(kit)!);
  return { kit: ready, layout: generate(ready, shape, { seed: 1, terrain }) };
};

test("the height is measured from the ground, also on a hill", () => {
  for (const terrain of [undefined, hill]) {
    const [path, meadow] = yard(terrain);
    assert.deepEqual(path.layout.meshes.map((m) => surfaceHeight(m, terrain)), [20, 30]);
    assert.deepEqual(meadow.layout.meshes.map((m) => surfaceHeight(m, terrain)), [12]);
  }
  const thick = { positions: new Float32Array([0, 0.05, 0, 0, -1, 0]), normals: new Float32Array([0, 1, 0, 1, 0, 0]) };
  assert.equal(surfaceHeight(thick), 50, "the side does not count");
});

test("the higher surface lies on top, and at equal height the later one", () => {
  const list = [{ n: "a", height: 20 }, { n: "b", height: 12 }, { n: "c", height: 20 }, { n: "d", height: 12 }];
  assert.deepEqual(bottomToTop(list).map((s) => s.n), ["b", "d", "a", "c"]);
  assert.equal(list[0].n, "a", "the list itself stays");
});

test("surfaces that touch through others are one heap", () => {
  const at = (x: number, z: number, w = 1) => ({ height: 0, x, mesh: { positions: new Float32Array([x, 0, z, x + w, 0, z + 1]) } as Structure["layout"]["meshes"][number] });
  const heaps = heapsOf([at(8, 0), at(0, 0), at(0.5, 0, 8), at(0, 5), at(20, 0)]);
  assert.deepEqual(heaps.map((h) => h.map((s) => s.x)), [[8, 0, 0.5], [0], [20]]);
});

type Found = { name: string; node: string; id: number; height: number; first: number; centre: number[] };

/** The see-through meshes of a file, in the order in which three.js draws them. */
async function drawn(structures: Structure[], options: Omit<GlbOptions, "library"> = {}): Promise<Found[]> {
  const glb = toGlb(structures, { library: partLibrary, looks: partLooks({ textures: false }), ...options });
  const { scene } = await new GLTFLoader().parseAsync(glb.slice().buffer, "");
  scene.updateMatrixWorld(true);
  const out: Found[] = [];
  scene.traverse((o) => {
    if (!(o instanceof Mesh) || !(o.material as MeshStandardMaterial).transparent) return;
    assert.equal((o.material as MeshStandardMaterial).depthWrite, false, "only the order decides");
    assert.deepEqual(o.getWorldPosition(new Vector3()).toArray(), [0, 0, 0], "three.js sorts by distance first");
    const p = o.geometry.getAttribute("position");
    const index = o.geometry.index!;
    const at = (i: number): number => p.getY(index.getX(i)) - (options.terrain?.height(p.getX(index.getX(i)), p.getZ(index.getX(i))) ?? 0);
    const centre = new Box3().setFromBufferAttribute(p as never).getCenter(new Vector3());
    out.push({ name: (o.material as MeshStandardMaterial).name, node: o.name, id: o.id, height: Math.round(at(index.count - 1) * 1000), first: Math.round(at(0) * 1000), centre: centre.toArray() });
  });
  return out.sort((a, b) => a.id - b.id);
}

test("a GLB lists the path after the meadow, whatever the order of the structures", async () => {
  for (const terrain of [undefined, hill]) {
    for (const mode of ["merged", "instanced"] as const) {
      const [path, meadow] = yard(terrain);
      for (const list of [[path, meadow], [meadow, path]]) {
        const found = await drawn(list, { mode, terrain });
        assert.deepEqual(found.map((f) => f.name), ["grass (soft edge)", "dirt (soft edge)"]);
        // Both surfaces of the path are in one mesh, the upper one last.
        assert.deepEqual(found.map((f) => [f.first, f.height]), [[12, 12], [20, 30]]);
        assert.deepEqual(found[0].centre, found[1].centre, "programs that sort by distance cannot tell them apart");
      }
    }
  }
});

test("surfaces stay with their structure where nothing lies on them", async () => {
  const [path] = yard();
  const far = make("meadow", { type: "area", points: [[50, 0, 0], [60, 0, 0], [60, 0, 9], [50, 0, 9]] });
  const found = await drawn([path, far]);
  assert.deepEqual(found.map((f) => f.node.replace(/_\d+$/, "")).sort(), ["Dirt_path", "Meadow"]);
  const box = new Box3().setFromArray(path.layout.meshes[0].positions);
  assert.deepEqual(found.find((f) => f.name.startsWith("dirt"))!.centre, box.union(new Box3().setFromArray(path.layout.meshes[1].positions)).getCenter(new Vector3()).toArray(), "no bounds of others");
});

test("water counts as see-through, although its edges are not soft", async () => {
  const brook = make("stream-bank", { type: "line", points: [[-8, 0, 2], [8, 0, 2]] });
  assert.ok(brook.layout.meshes.some((m) => m.material === "water" && !m.transparent));
  const [, meadow] = yard();
  const found = await drawn([brook, meadow]);
  assert.deepEqual(found.map((f) => f.name), ["grass (soft edge)", "water"]);
  assert.deepEqual(found[0].centre, found[1].centre);
});

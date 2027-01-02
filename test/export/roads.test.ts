// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { Mesh } from "three";
import type { BufferGeometry, Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { cutIntoSquares } from "../../src/adapters/squares.ts";
import { LayoutView, ThreeAssets } from "../../src/adapters/three.ts";
import { createPlacement, generatePlacement, prepareKit } from "../../src/core/index.ts";
import type { Placement, Vec3 } from "../../src/core/index.ts";
import { partLooks, toGlb } from "../../src/export/index.ts";
import { townRoad } from "../../src/kits/line/town-road.ts";
import { partLibrary } from "../../src/parts/index.ts";
import { hills, joinRoads } from "../../src/project/index.ts";

const kit = prepareKit(townRoad);
const road = (points: Vec3[], params = {}): Placement => createPlacement(kit, { type: "line", points, bends: points.map(() => 12) }, { params: { grass: 0, ...params } });

/** Area and middle of all surfaces. */
function measure(list: readonly { p: ArrayLike<number>; index: ArrayLike<number> }[]): number[] {
  const out = [0, 0, 0, 0];
  for (const { p, index } of list) {
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((d) => p[index[i + k] * 3 + d]));
      const [u, v] = [b.map((x, d) => x - a[d]), c.map((x, d) => x - a[d])];
      const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      out[0] += area;
      for (let d = 0; d < 3; d++) out[d + 1] += (area * (a[d] + b[d] + c[d])) / 3;
    }
  }
  return [out[0], ...out.slice(1).map((v) => v / out[0])];
}

const surfaces = (root: Object3D): { p: ArrayLike<number>; index: ArrayLike<number> }[] => {
  const out: { p: ArrayLike<number>; index: ArrayLike<number> }[] = [];
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry as BufferGeometry;
    const all = g.index!.array;
    out.push({ p: g.getAttribute("position").array, index: all.slice(0, Math.min(all.length, g.drawRange.count)) });
  });
  return out;
};

test("a junction on hills is the same in GLB, three.js and Shallot", async () => {
  const joined = joinRoads([road([[-30, 0, 0], [0, 0, 4], [30, 0, 0]], { end: "turn" }), road([[0, 0, 4], [6, 0, 40]], { surface: "setts" })], [kit], hills);
  const structures = joined.map((p) => ({ kit, layout: generatePlacement(kit, p, { terrain: hills }) }));
  const meshes = structures.flatMap((s) => s.layout.meshes);
  assert.ok(new Set(meshes.map((m) => m.material)).size >= 5);
  const wanted = measure(meshes.map((m) => ({ p: m.positions, index: m.indices })));
  const same = (got: number[], where: string): void => wanted.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 0.01 + v * 1e-4 * Number(i === 0), `${where}: ${got} is not ${wanted}`));

  const looks = partLooks({ textures: false });
  const glb = toGlb(structures, { library: partLibrary, looks });
  const gltf = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer, "");
  same(measure(surfaces(gltf.scene)), "GLB");

  const assets = new ThreeAssets({ library: partLibrary, looks });
  same(measure(structures.flatMap(({ layout }) => {
    const view = new LayoutView(assets, { terrain: hills });
    view.update(layout, kit);
    return surfaces(view.object);
  })), "three.js");

  same(measure(meshes.flatMap((m) => [...cutIntoSquares(m, 16).values()].map((c) => ({ p: c.positions, index: c.indices })))), "Shallot");
});

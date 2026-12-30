// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { InstancedMesh, Matrix4, Mesh, Quaternion, Raycaster, Vector3 } from "three";
import { LayoutView, ThreeAssets } from "../../src/adapters/three.ts";
import type { Kit } from "../../src/core/index.ts";
import { partLooks } from "../../src/export/index.ts";
import { partLibrary } from "../../src/parts/index.ts";
import { kit, near, prepared, structure } from "../export/sample.ts";

const instancedOf = (view: LayoutView): InstancedMesh[] => view.object.children.filter((c) => c instanceof InstancedMesh);

test("matrices match position, rotation and scale", () => {
  const { layout } = structure();
  const view = new LayoutView(new ThreeAssets({ library: partLibrary, looks: partLooks() }));
  view.update(layout, prepared);
  for (const mesh of instancedOf(view)) {
    const part = layout.parts.find((p) => p.part === mesh.name)!;
    assert.equal(mesh.count, part.count);
    const m = new Matrix4();
    for (let i = 0; i < part.count; i++) {
      mesh.getMatrixAt(i, m);
      const e = new Matrix4().compose(new Vector3().fromArray(part.positions, i * 3), new Quaternion().fromArray(part.rotations, i * 4), new Vector3().fromArray(part.scales, i * 3));
      m.elements.forEach((v, k) => assert.ok(near(v, e.elements[k])));
    }
  }
});

test("updates in place and grows when needed", () => {
  const view = new LayoutView(new ThreeAssets({ library: partLibrary }));
  const at = (x: number) => structure({ type: "line", points: [[0, 0, 0], [x, 0, 0]] }).layout;
  view.update(at(10), prepared);
  view.update(at(14), prepared);
  const before = instancedOf(view);
  const surfaces = view.object.children.filter((c) => c instanceof Mesh && !(c instanceof InstancedMesh)) as Mesh[];
  const geometry = surfaces[0].geometry;
  view.update(at(16), prepared);
  assert.deepEqual(instancedOf(view), before, "kept while the reserve lasts");
  view.update(at(15.9), prepared);
  assert.notEqual(geometry, undefined);
  view.update(at(120), prepared);
  assert.notDeepEqual(instancedOf(view), before);
  assert.equal(view.object.children.length, before.length + surfaces.length, "nothing left behind");
  assert.equal(instancedOf(view)[0].count, at(120).parts[0].count);
});

test("identify finds the part under a ray", () => {
  const { layout } = structure({ type: "line", points: [[0, 0, 0], [10, 0, 0]] });
  const view = new LayoutView(new ThreeAssets({ library: partLibrary }));
  view.update(layout, prepared);
  const [hit] = new Raycaster(new Vector3(5, 0.85, 5), new Vector3(0, 0, -1)).intersectObject(view.object);
  const pick = view.identify(hit)!;
  assert.equal(pick.kind, "part");
  assert.ok(["post", "rail"].includes(pick.name));
  assert.ok(layout.nodes.includes(pick.node));
  assert.equal(view.identify({ object: new Mesh() }), null);
});

test("dispose frees every buffer and material exactly once", () => {
  const assets = new ThreeAssets({ library: partLibrary, looks: partLooks() });
  const view = new LayoutView(assets);
  view.update(structure().layout, prepared);
  const alive = new Set<object>();
  for (const child of view.object.children as Mesh[]) {
    for (const item of [child.geometry, child.material, ...(child instanceof InstancedMesh ? [child] : [])] as { addEventListener(t: "dispose", f: () => void): void }[]) {
      alive.add(item);
      item.addEventListener("dispose", () => alive.delete(item));
    }
  }
  view.dispose();
  assert.equal(view.object.children.length, 0);
  assets.dispose();
  assert.equal(alive.size, 0);
});

test("a failing update leaves the old picture", () => {
  const view = new LayoutView(new ThreeAssets({ library: partLibrary }));
  const { layout } = structure();
  view.update(layout, prepared);
  const before = [...view.object.children];
  const broken: Kit = { ...kit, parts: { ...kit.parts, post: { ...kit.parts.post, mesh: "nope" } } };
  assert.throws(() => view.update(structure(undefined, 3).layout, broken), /nope/);
  assert.deepEqual(view.object.children, before);
});

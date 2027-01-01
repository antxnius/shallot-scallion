// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { FrontSide, InstancedMesh, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, NearestMipmapLinearFilter, PerspectiveCamera, Quaternion, Raycaster, SRGBColorSpace, Vector3 } from "three";
import type { MeshStandardMaterial } from "three";
import { LayoutView, ThreeAssets } from "../../src/adapters/three.ts";
import { generate, prepareKit } from "../../src/core/index.ts";
import type { Kit, Layout } from "../../src/core/index.ts";
import { partLooks } from "../../src/export/index.ts";
import { builtinKit } from "../../src/kits/index.ts";
import { createPartLibrary, partLibrary } from "../../src/parts/index.ts";
import { kit, near, prepared, structure } from "../export/sample.ts";
import { yard } from "../export/yard.ts";
import { sampleModels } from "../models/sample.ts";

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

test("see-through surfaces of all views are drawn from bottom to top", () => {
  const assets = new ThreeAssets({ library: partLibrary, looks: partLooks({ textures: false }) });
  for (const terrain of [undefined, { height: (x: number, z: number) => 20 - x * 0.5 + z }]) {
    const meshes = yard(terrain).flatMap(({ layout, kit: own }) => {
      const view = new LayoutView(assets, { terrain });
      view.update(layout, own);
      return (view.object.children as Mesh[]).filter((m) => (m.material as MeshStandardMaterial).transparent);
    });
    assert.ok(meshes.every((m) => m.renderOrder < 0), "before smoke and glass");
    assert.deepEqual(meshes.sort((a, b) => a.renderOrder - b.renderOrder).map((m) => m.name), ["grass", "dirt", "dirt"]);
  }
  const view = new LayoutView(assets);
  view.update(structure().layout, prepared);
  const solid = (view.object.children as Mesh[]).filter((m) => !(m.material as MeshStandardMaterial).transparent);
  assert.ok(solid.length && solid.every((m) => m.renderOrder === 0));
});

/** Like three sorts what is see-through: by renderOrder, then the furthest middle first, then by id. */
function paintedFrom(eye: [number, number, number], at: [number, number, number], meshes: Mesh[]): string[] {
  const camera = new PerspectiveCamera(50, 1.5, 0.1, 500);
  camera.position.set(...eye);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
  const depth = (m: Mesh): number => m.geometry.boundingSphere!.center.clone().project(camera).z;
  return [...meshes].sort((a, b) => a.renderOrder - b.renderOrder || depth(b) - depth(a) || a.id - b.id).map((m) => m.name);
}

test("at equal height the later see-through surface is on top from every side", () => {
  const assets = new ThreeAssets({ library: partLibrary, looks: partLooks({ textures: false }) });
  const area = (id: string, lo: number, hi: number): { layout: Layout; kit: Kit } => {
    const own = builtinKit(id)!;
    return { kit: own, layout: generate(prepareKit(own), { type: "area", points: [[lo, 0, lo], [hi, 0, lo], [hi, 0, hi], [lo, 0, hi]] }, { seed: 1, params: {} }) };
  };
  const flat = (view: LayoutView): Mesh[] => (view.object.children as Mesh[]).filter((m) => (m.material as MeshStandardMaterial).transparent);
  const eyes: [number, number, number][] = [[-25, 5, -25], [15, 5, 15], [-25, 5, 15], [15, 5, -25]];
  const meadow = area("meadow", -20, 20);
  const rubble = area("rubble", -18, -12);
  const views = [meadow, rubble].map(({ layout, kit: own }) => {
    const view = new LayoutView(assets);
    view.update(layout, own);
    return view;
  });
  // Changing the lower one later does not bring it up.
  views[0].update({ ...meadow.layout }, meadow.kit);
  for (const eye of eyes) assert.deepEqual(paintedFrom(eye, [-15, 0, -15], views.flatMap(flat)), ["grass", "gravel"], `${eye}`);

  // The same for two surfaces of one structure. One that it gets later stays below the next structure.
  const both = new LayoutView(assets);
  const after = new LayoutView(assets);
  after.update(meadow.layout, meadow.kit);
  both.update(meadow.layout, meadow.kit);
  both.update({ ...meadow.layout, meshes: [...meadow.layout.meshes, ...rubble.layout.meshes] }, meadow.kit);
  for (const eye of eyes) assert.deepEqual(paintedFrom(eye, [-15, 0, -15], [both, after].flatMap(flat)), ["grass", "gravel", "grass"], `${eye}`);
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

test("textures of paths and grass stay sharp at a low angle", () => {
  const assets = new ThreeAssets({ library: partLibrary, looks: partLooks() });
  const { map } = assets.material("dirt", true) as MeshStandardMaterial;
  assert.ok(map);
  assert.deepEqual([map.magFilter, map.minFilter, map.generateMipmaps], [NearestFilter, LinearMipmapLinearFilter, true]);
  assets.dispose();
});

test("models share two materials and one picture, which arrives later", async (t) => {
  const models = sampleModels();
  let closed = 0;
  let asked = 0;
  const g = globalThis as { createImageBitmap?: unknown };
  const before = g.createImageBitmap;
  t.after(() => { g.createImageBitmap = before; });
  g.createImageBitmap = async (blob: Blob, how: object) => {
    asked++;
    assert.equal(blob.type, "image/png");
    assert.deepEqual(how, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    return { width: 8, height: 4, close: () => closed++ };
  };
  let told = 0;
  const assets = new ThreeAssets({ library: createPartLibrary({ models }), looks: partLooks({ models }), onTexture: () => told++ });
  const [sheet, cut] = ["sheet", "sheet-cut"].map((name) => assets.material(name) as MeshStandardMaterial);
  assert.equal(Boolean(sheet.map), false, "a plain colour until then");
  await assets.ready();
  assert.equal(asked, 1);
  assert.equal(told, 1);
  assert.ok(sheet.map && sheet.map === cut.map);
  const { map } = sheet;
  assert.deepEqual([map.magFilter, map.minFilter, map.generateMipmaps, map.flipY, map.colorSpace], [NearestFilter, NearestMipmapLinearFilter, true, false, SRGBColorSpace]);
  assert.deepEqual([sheet.alphaTest, sheet.side, sheet.transparent, cut.alphaTest, cut.side, cut.transparent], [0, FrontSide, false, 0.5, FrontSide, false]);
  assert.ok(sheet.color.r === 1 && sheet.vertexColors);
  const view = new LayoutView(assets);
  view.update(structure().layout, prepared);
  assert.ok(instancedOf(view).every((m) => m.material === sheet));
  view.dispose();

  // Thrown away while it is still being decoded.
  const early = new ThreeAssets({ library: createPartLibrary({ models }), looks: partLooks({ models }) });
  early.material("sheet");
  const ready = early.ready();
  early.dispose();
  await ready;
  assert.equal(closed, 1);
});

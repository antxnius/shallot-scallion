// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { ShallotStructures } from "../../src/adapters/shallot.ts";
import type { ShallotModule, ShallotOptions, ShallotWorld } from "../../src/adapters/shallot.ts";
import { cutIntoSquares } from "../../src/adapters/squares.ts";
import { Collection, createPlacement, generate } from "../../src/core/index.ts";
import type { Kit, LayoutMesh } from "../../src/core/index.ts";
import { partLooks } from "../../src/export/index.ts";
import { createPartLibrary, partLibrary } from "../../src/parts/index.ts";
import { near, prepared, structure } from "../export/sample.ts";
import { yard } from "../export/yard.ts";
import { sampleModels, sheetPng } from "../models/sample.ts";

// A stand-in for the engine that keeps the books. The real engine is used in examples/shallot.

type Data = Record<string, unknown>;

class Assets {
  items = new Map<number, Data>();
  next = 1;
  add(value: Data): number {
    this.items.set(this.next, value);
    return this.next++;
  }
  remove(handle: number | { material: number }): Data | undefined {
    const key = typeof handle === "number" ? handle : handle.material;
    const old = this.items.get(key);
    assert.ok(old, "removed something unknown");
    this.items.delete(key);
    return old;
  }
  values(): Iterable<Data> {
    return this.items.values();
  }
}

function setup(options: Partial<ShallotOptions> = {}) {
  const alive = new Map<number, Map<unknown, Data>>();
  const resources = new Map<unknown, Assets>();
  const free: number[] = [];
  let next = 1;
  let destroyed = 0;
  let writes = 0;
  let images = 0;
  const component = (name: string) => ({ name });
  const field = (c: unknown, name: string) => ({
    set(eid: number, ...v: number[]) {
      writes++;
      assert.ok(alive.get(eid)?.has(c), `entity ${eid} lacks a component`);
      alive.get(eid)!.get(c)![name] = v;
    },
  });
  const world: ShallotWorld = {
    // Like the real one: the number freed last comes back first.
    create: () => {
      const eid = free.pop() ?? next++;
      alive.set(eid, new Map());
      return eid;
    },
    destroy: (eid) => { assert.ok(alive.delete(eid), "destroyed twice"); free.push(eid); destroyed++; },
    add: (eid, c, values) => { alive.get(eid)!.set(c, { ...(values as Data) }); },
    remove: (eid, c) => { assert.ok(alive.get(eid)!.delete(c)); },
    resource: (d: { create(): Assets }) => {
      if (!resources.has(d)) resources.set(d, d.create());
      return resources.get(d);
    },
    storage: (c) => new Proxy({}, { get: (_, name: string) => field(c, name) }),
  };
  const buffer = () => ({ gone: false, destroy() { this.gone = true; } });
  class Meshes extends Assets {
    override add(value: Data): number {
      const n = (value.vertices as Float32Array).length / 8;
      assert.ok(n > 0 && Number.isInteger(n));
      assert.equal((value.color as Float32Array).length, n * 4);
      assert.ok((value.color as Float32Array).every((v) => v >= 0 && v <= 1));
      assert.ok((value.indices as Uint32Array).every((i) => i < n));
      return super.add({ raw: value, vertices: buffer(), position: buffer(), quant: buffer(), indices: buffer() });
    }
  }
  class Materials extends Assets {
    // The real one returns a handle object too.
    override add(value: Data, options?: Data): number {
      return { material: super.add({ ...value, ...options }) } as unknown as number;
    }
  }
  const make = (f: () => Assets) => ({ create: f });
  const engine = {
    Transform: component("Transform"),
    MeshInstance: component("MeshInstance"),
    MeshMaterial: component("MeshMaterial"),
    BaseColor: component("BaseColor"),
    Body: component("Body"),
    Shape: component("Shape"),
    BodyType: { Static: 0 },
    ShapeKind: { Compound: 1 },
    Meshes: make(() => new Meshes()),
    Materials: make(() => new Materials()),
    Hulls: make(() => new Assets()),
    Compounds: make(() => new Assets()),
    StandardMaterial: (v: Data) => v,
    registerImage: () => ++images,
    resetInterpolation: () => {},
  } satisfies ShallotModule;
  const built = new ShallotStructures(world, engine, { library: partLibrary, ...options });
  const count = (c: unknown) => [...alive.values()].filter((e) => e.has(c)).length;
  const size = (r: unknown) => (resources.get(r)?.items.size ?? 0);
  return { built, world, engine, alive, resources, count, size, images: () => images, writes: () => writes, destroyed: () => destroyed };
}

const straight = (length: number, seed = 1) => structure({ type: "line", points: [[0, 0, 4], [length, 0, 4]] }, seed).layout;

test("instances: one entity per part, only changes are written", () => {
  const { built, engine, count, writes, alive } = setup({ mode: "instances" });
  const a = straight(20);
  built.set("a", a, prepared);
  built.flush();
  assert.equal(count(engine.MeshInstance), a.stats.instances + a.meshes.length);
  const post = a.parts.find((p) => p.part === "post")!;
  const third = [...alive].find(([eid]) => built.owner(eid)?.part === "post" && built.owner(eid)?.index === 2)!;
  assert.deepEqual(third[1].get(engine.Transform)!.translation, [...post.positions.slice(6, 9)]);

  let before = writes();
  built.set("a", structure({ type: "line", points: [[0, 0, 4], [20, 0, 4]] }, 1).layout, prepared);
  assert.equal(writes(), before, "an equal layout writes nothing");

  built.set("a", straight(10), prepared);
  built.flush();
  assert.equal(count(engine.MeshInstance), straight(10).stats.instances + a.meshes.length);
  const pooled = built.stats().pooled;
  assert.ok(pooled > 0);
  before = alive.size;
  built.set("a", a, prepared);
  built.flush();
  assert.equal(alive.size, before, "entities come back from the pool");
  assert.equal(built.stats().pooled, 0);
});

test("merged: few entities, split by map squares, nothing lost", () => {
  const { built, engine, resources, count } = setup({ chunkSize: 16 });
  const a = straight(100);
  built.set("a", a, prepared);
  assert.equal(built.stats().waiting, 7);
  assert.equal(built.flush(3), 4);
  assert.equal(built.flush(), 0);
  assert.equal(built.stats().chunks, 7);
  assert.ok(count(engine.MeshInstance) < a.stats.instances / 2);
  const triangles = [...resources.get(engine.Meshes)!.values()].reduce((n, m) => n + ((m.raw as Data).indices as Uint32Array).length / 3, 0);
  let expected = a.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
  for (const p of a.parts) expected += (p.count * partLibrary.build(prepared.kit.parts[p.part]).indices.length) / 3;
  assert.equal(triangles, expected);
});

test("merged: neighbours share a square and survive a removal", () => {
  const { built, resources, engine } = setup();
  built.set("a", straight(10, 1), prepared);
  built.set("b", structure({ type: "line", points: [[0, 0, 12], [10, 0, 12]] }, 2).layout, prepared);
  built.flush();
  const meshes = resources.get(engine.Meshes)!;
  const before = [...meshes.values()];
  assert.equal(built.stats().chunks, 1);
  built.remove("a");
  built.flush();
  assert.equal(built.stats().structures, 1);
  assert.ok(before.every((m) => (m.vertices as { gone: boolean }).gone), "GPU memory of replaced meshes is freed");
  built.remove("b");
  built.flush();
  assert.equal(built.stats().entities, 0);
  assert.equal(meshes.items.size, 0);
  assert.equal(built.stats().chunks, 0);
});

test("a buffer shared with a living mesh is not freed", () => {
  const { built, resources, engine } = setup();
  built.set("a", straight(10), prepared);
  built.flush();
  const meshes = resources.get(engine.Meshes)!;
  const [first] = meshes.values();
  meshes.items.set(9999, { vertices: first.vertices });
  built.remove("a");
  built.flush();
  assert.equal((first.vertices as { gone: boolean }).gone, false);
});

test("every square is packed on its own if the engine allows it", () => {
  const plain = setup();
  let packed = 0;
  const built = new ShallotStructures(plain.world, { ...plain.engine, flushMeshes: () => packed++ }, { library: partLibrary, chunkSize: 16 });
  built.set("a", straight(100), prepared);
  built.flush();
  assert.equal(packed, 1 + 7);
  built.flush();
  assert.equal(packed, 1 + 7, "nothing to do");
});

test("switching the mode leaves nothing behind", () => {
  const { built, engine, count } = setup();
  const a = straight(20);
  built.set("a", a, prepared, { mode: "instances" });
  built.set("a", a, prepared, { mode: "merged" });
  built.flush();
  assert.equal(count(engine.MeshInstance), built.stats().entities);
  assert.ok(built.stats().entities < a.stats.instances);
  built.set("a", a, prepared, { mode: "instances" });
  built.flush();
  assert.equal(built.stats().chunks, 1, "only for the soft road");
  assert.equal(count(engine.MeshInstance), a.stats.instances + a.meshes.length);
  built.remove("a");
  built.flush();
  assert.deepEqual([built.stats().chunks, built.stats().entities, count(engine.MeshInstance)], [0, 0, 0]);
});

/** Name and bounds of the see-through meshes, in the order in which the engine draws them at equal distance. */
function soft({ alive, resources, engine }: ReturnType<typeof setup>): { name: string; bounds: number[]; top: number }[] {
  const materials = resources.get(engine.Materials)!;
  const meshes = resources.get(engine.Meshes)!;
  return [...alive]
    .filter(([, c]) => c.has(engine.MeshInstance) && (materials.items.get((c.get(engine.MeshMaterial) as { material: number }).material)!.alphaMode as Data)?.kind === "blend")
    .sort(([a], [b]) => a - b)
    .map(([, c]) => {
      const { mesh, cullBounds } = c.get(engine.MeshInstance) as { mesh: number; cullBounds: number[] };
      const { name, vertices, indices } = meshes.items.get(mesh)!.raw as { name: string; vertices: Float32Array; indices: Uint32Array };
      return { name, bounds: cullBounds, top: Math.round(vertices[indices[indices.length - 1] * 8 + 1] * 1000) };
    });
}

test("see-through surfaces are drawn from bottom to top, in both modes and after changes", () => {
  const s = setup({ looks: partLooks({ textures: false }) });
  const [path, meadow] = yard();
  const check = (why: string): void => {
    s.built.flush();
    const list = soft(s);
    assert.ok(list.length >= 2, why);
    // Two squares, north and south of z = 0; the path is only in the southern one.
    const squares = new Map<string, typeof list>();
    for (const m of list) squares.set(m.bounds.join(), [...(squares.get(m.bounds.join()) ?? []), m]);
    for (const group of squares.values()) assert.ok(group.every((m, i) => !i || m.top >= group[i - 1].top), why);
    assert.ok([...squares.values()].some((g) => g.map((m) => m.name).join() === "scallion grass,scallion dirt"), why);
  };
  s.built.set("path", path.layout, path.kit);
  s.built.set("meadow", meadow.layout, meadow.kit);
  check("path first");
  s.built.set("path", path.layout, path.kit, { mode: "instances" });
  check("the path is being dragged");
  s.built.set("path", path.layout, path.kit, { mode: "merged" });
  s.built.set("meadow", meadow.layout, meadow.kit, { mode: "instances" });
  check("the meadow is being dragged");
  s.built.remove("meadow");
  s.built.flush();
  s.built.set("meadow", meadow.layout, meadow.kit);
  check("numbers of entities come back in another order");
});

test("a change in instances mode builds only see-through meshes again", () => {
  const s = setup();
  s.built.set("a", straight(20, 1), prepared);
  s.built.flush();
  const before = new Set(s.resources.get(s.engine.Meshes)!.items.keys());
  const [path] = yard();
  s.built.set("path", path.layout, path.kit, { mode: "instances" });
  s.built.flush();
  const gone = [...before].filter((h) => !s.resources.get(s.engine.Meshes)!.items.has(h));
  assert.equal(gone.length, 1, "the soft road");
});

test("surfaces are cut exactly along the squares", () => {
  const area = (m: LayoutMesh): number => {
    let sum = 0;
    for (let i = 0; i < m.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => m.indices[i + k] * 3);
      const p = m.positions;
      const cross = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
      assert.ok(cross > -1e-6, "still faces up");
      sum += cross / 2;
    }
    return sum;
  };
  for (const mesh of yard({ height: (x, z) => x * 0.3 - z * 0.1 }).flatMap((s) => s.layout.meshes)) {
    const pieces = cutIntoSquares(mesh, 3);
    assert.ok(pieces.size > 2);
    let sum = 0;
    for (const [key, piece] of pieces) {
      const [x, z] = key.split(",").map((v) => Number(v) * 3);
      for (let i = 0; i < piece.positions.length; i += 3) {
        const [px, py, pz] = piece.positions.subarray(i, i + 3);
        assert.ok(px >= x && px <= x + 3 && pz >= z && pz <= z + 3);
        assert.ok(near(py, px * 0.3 - pz * 0.1 + surfaceOffset(mesh), 1e-3), "stays on the slope");
      }
      assert.ok(piece.colors.every((c) => c >= 0 && c <= 1) && piece.indices.every((v) => v < piece.positions.length / 3));
      sum += area(piece);
    }
    assert.ok(near(sum, area(mesh), 1e-2), `${sum} of ${area(mesh)}`);
    assert.equal([...cutIntoSquares(mesh, 1000).values()].reduce((n, m) => n + m.indices.length, 0) >= mesh.indices.length, true);
  }
  // Corners exactly on the edge do not reach into the next square.
  const flat = { ...yard()[0].layout.meshes[0], positions: new Float32Array([0, 0, 0, 0, 0, 3, 3, 0, 0]), indices: new Uint32Array([0, 1, 2]) };
  assert.deepEqual([...cutIntoSquares(flat, 3).keys()], ["0,0"]);
  // A gigantic triangle does not hang anything.
  assert.equal(cutIntoSquares({ ...flat, positions: new Float32Array([0, 0, 0, 0, 0, 1e7, 1e7, 0, 0]) }, 3).size, 1);
});

const surfaceOffset = (mesh: LayoutMesh): number => mesh.positions[1] - mesh.positions[0] * 0.3 + mesh.positions[2] * 0.1;

test("colliders: one body per structure, boxes of equal size share a hull", () => {
  const { built, engine, count, size, resources, alive } = setup({ colliders: true });
  const a = straight(20);
  built.set("a", a, prepared);
  assert.equal(count(engine.Body), 1);
  const [compound] = resources.get(engine.Compounds)!.values();
  assert.equal((compound.hulls as unknown[]).length, a.colliders.length);
  assert.ok(size(engine.Hulls) < a.colliders.length);
  const [eid] = [...alive].find(([, c]) => c.has(engine.Body))!;
  assert.deepEqual(built.owner(eid), { id: "a" });
  built.set("a", straight(40), prepared);
  assert.equal(count(engine.Body), 1);
  assert.equal(size(engine.Compounds), 1);
  built.remove("a");
  assert.equal(count(engine.Body) + size(engine.Compounds) + size(engine.Hulls), 0);
});

test("dispose empties the world", () => {
  const { built, alive, size, engine } = setup({ colliders: true });
  built.set("a", straight(20), prepared, { mode: "instances" });
  built.set("b", straight(30), prepared);
  built.flush();
  built.remove("a");
  built.dispose();
  assert.equal(alive.size, 0);
  for (const r of [engine.Meshes, engine.Materials, engine.Hulls, engine.Compounds]) assert.equal(size(r), 0);
});

test("follows a Collection", () => {
  const { built } = setup({ mode: "instances" });
  const collection = new Collection({ kits: [prepared] });
  collection.set("x", createPlacement(prepared, { type: "line", points: [[0, 0, 0], [10, 0, 0]] }));
  built.apply(collection.update(), (id) => collection.kit(id));
  const before = built.stats().entities;
  collection.change("x", { shape: { type: "line", points: [[0, 0, 0], [20, 0, 0]] } });
  built.apply(collection.update(), (id) => collection.kit(id));
  assert.ok(built.stats().entities > before);
  collection.remove("x");
  built.apply(collection.update(), (id) => collection.kit(id));
  assert.equal(built.stats().structures, 0);
  assert.throws(() => built.apply({ added: [{ id: "y", layout: straight(4) }], changed: [], removed: [], failed: [] }, () => undefined), /no kit/);
});

test("textures are registered once per world, however often it is set up", () => {
  const texture = { width: 1, height: 1, data: new Uint8Array(4) };
  const wood = { texture };
  const looks = Object.fromEntries([...new Set(prepared.kit.parts && Object.values(prepared.kit.parts).map((d) => partLibrary.build(d).material))].map((m) => [m, wood]));
  const { built, world, engine, images } = setup({ looks });
  built.set("a", straight(5), prepared);
  built.flush();
  built.dispose();
  assert.equal(images(), 1);
  for (let i = 0; i < 2; i++) {
    const next = new ShallotStructures(world, engine, { library: partLibrary, looks });
    next.set("a", straight(5), prepared);
    next.flush();
    next.dispose();
  }
  assert.equal(images(), 1);
});

test("models get a cut-out material and hand their picture to the engine", async () => {
  const models = sampleModels();
  const registered: { source: Blob; settings: { sampler: Data } }[] = [];
  const plain = setup();
  const engine = { ...plain.engine, registerImage: (_: unknown, source: Blob, settings: { sampler: Data }) => registered.push({ source, settings }) };
  const built = new ShallotStructures(plain.world, engine, { library: createPartLibrary({ models }), looks: partLooks({ models }) });
  const kit: Kit = { id: "m", version: "1.0.0", name: { en: "M" }, shape: "spot", parts: { wagon: { mesh: "wagon", size: [3, 1.5, 1.6] }, nettle: { mesh: "nettle", size: [0.4, 0.6, 0.4], axis: "y" } }, root: { type: "group", children: [{ type: "part", part: "wagon" }, { type: "part", part: "nettle", offset: [2, 0, 0] }] } };
  built.set("a", generate(kit, { type: "spot", position: [0, 0, 0], size: [4, 2, 2] }), kit);
  built.flush();
  const materials = [...plain.resources.get(engine.Materials)!.values()];
  assert.equal(materials.length, 2);
  assert.deepEqual(materials.map((m) => [m.alphaMode, m.cullMode, m.doubleSided]), [[undefined, undefined, false], [{ kind: "mask", cutoff: 0.5 }, undefined, false]]);
  assert.equal(registered.length, 1, "one picture for both");
  assert.deepEqual(new Uint8Array(await registered[0].source.arrayBuffer()), sheetPng);
  assert.equal(registered[0].source.type, "image/png");
  assert.deepEqual(registered[0].settings, { sampler: { addressModeU: 1, addressModeV: 1, magFilter: 0, minFilter: 0, mipmapFilter: 1 } });
});

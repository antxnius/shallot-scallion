// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { generate, prepareKit } from "../../src/core/index.ts";
import type { Kit, PartDef, PartMesh, Vec3 } from "../../src/core/index.ts";
import { builtinKits } from "../../src/kits/index.ts";
import { ModelError, readModels } from "../../src/models/index.ts";
import type { ModelLibrary } from "../../src/models/index.ts";
import { createPartLibrary, partInfo, partLibrary } from "../../src/parts/index.ts";
import { emptyPng, pack, PER_METRE, sampleGlb, sampleModels, samples, sheetPng } from "./sample.ts";
import type { Change } from "./sample.ts";

const one = samples.slice(0, 1);

function boundsOf(mesh: PartMesh): { min: number[]; max: number[] } {
  const axis = (k: number): number[] => [...mesh.positions].filter((_, i) => i % 3 === k);
  return { min: [0, 1, 2].map((k) => Math.min(...axis(k))), max: [0, 1, 2].map((k) => Math.max(...axis(k))) };
}

function fits(mesh: PartMesh, size: Vec3): void {
  const { min, max } = boundsOf(mesh);
  for (let k = 0; k < 3; k++) {
    const low = k === 1 ? 0 : -size[k] / 2;
    assert.ok(Math.abs(min[k] - low) < 1e-5 && Math.abs(max[k] - low - size[k]) < 1e-5, `axis ${k}: ${min[k]} to ${max[k]} for ${size[k]}`);
  }
}

/** Every triangle has to face the way its normals say. */
function facesOutwards(mesh: PartMesh): void {
  const at = (from: Float32Array, i: number): number[] => [...from.subarray(i * 3, i * 3 + 3)];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(mesh.positions, mesh.indices[i + k]));
    const [e, f] = [b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k])];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const m = at(mesh.normals, mesh.indices[i]);
    const l = Math.hypot(...n);
    assert.ok((n[0] * m[0] + n[1] * m[1] + n[2] * m[2]) / l > 0.99);
  }
}

/** Texture per metre along the grain on the long sides. */
function density(mesh: PartMesh): number {
  const axis = "xyz".indexOf(mesh.axis);
  let [least, most] = [Infinity, 0];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [a, b] = [mesh.indices[i], mesh.indices[i + 1]];
    if (Math.abs(mesh.normals[a * 3 + axis]) > 0.5) continue;
    const [du, d] = [mesh.uvs[b * 2] - mesh.uvs[a * 2], mesh.positions[b * 3 + axis] - mesh.positions[a * 3 + axis]];
    if (Math.abs(d) < 1e-4) continue;
    least = Math.min(least, Math.abs(du / d));
    most = Math.max(most, Math.abs(du / d));
  }
  assert.ok(most - least < 1e-3);
  return most;
}

test("reads names, variants, sizes and the sheet", () => {
  const lib = sampleModels();
  assert.deepEqual(lib.meshes.map((m) => m.mesh), ["post", "rail", "plank", "basket", "wagon", "nettle"]);
  assert.deepEqual(lib.info("post"), { mesh: "post", name: { en: "post.0", de: "post.0 (de)" }, group: "timber", size: [0.14, 1.3, 0.14], axis: "y", material: "sheet", variants: ["0", "1"], collider: "box" });
  assert.equal(lib.info("nettle")!.material, "sheet-cut");
  assert.deepEqual(lib.sheet, { png: sheetPng, width: 8, height: 4 });
  assert.deepEqual(lib.problems, []);
  const [post] = lib.models("post");
  assert.equal(post.indices.length, 36);
  assert.ok(Math.abs(post.colors[1] - 0.5) < 1e-4, "vertex colours stay linear");
  assert.equal(lib.has("toString") || lib.has("__proto__"), false);
});

test("leaves have a back with the same light as the front", () => {
  const [nettle] = sampleModels().models("nettle");
  const n = nettle.indices.length / 2;
  assert.equal(n, 36);
  assert.equal(nettle.normals.length, nettle.positions.length);
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = nettle.indices.subarray(i, i + 3);
    assert.deepEqual([...nettle.indices.subarray(n + i, n + i + 3)], [a, c, b]);
  }
});

test("the sheet can lie beside the file", () => {
  assert.throws(() => readModels(sampleGlb(one, undefined, null), { strict: true }), /no sheet/);
  assert.equal(readModels(sampleGlb(one, undefined, null)).problems.length, 1);
  assert.equal(readModels(sampleGlb(one, undefined, null), { strict: true, sheet: sheetPng }).sheet!.width, 8);
});

test("refuses everything that is not as agreed", () => {
  const cases: [string, Change, RegExp][] = [
    ["an extension", (j) => (j.extensionsRequired = ["KHR_draco_mesh_compression"]), /extensions/],
    ["another file", (j) => (j.buffers[0].uri = "http://example.com/x.bin"), /everything has to be inside/],
    ["an outside picture", (j) => (j.images[0].uri = "sheet.png"), /outside the file/],
    ["a long buffer", (j) => (j.buffers[0].byteLength += 100), /longer than the file/],
    ["two buffers", (j) => j.buffers.push({ byteLength: 4 }), /more than one buffer/],
    ["a view outside", (j) => (j.bufferViews[0].byteOffset = 1e9), /outside the file/],
    ["a negative offset", (j) => (j.bufferViews[0].byteOffset = -4), /outside the file/],
    ["a view that is too long", (j) => (j.bufferViews[0].byteLength = 1e9), /outside the file/],
    ["an accessor beyond its view", (j) => (j.accessors[0].count = 25), /beyond its data/],
    ["a huge accessor", (j) => (j.accessors[0].count = 2 ** 31), /more than/],
    ["a crooked count", (j) => (j.accessors[0].count = 1.5), /empty or has more/],
    ["a wrong stride", (j) => (j.bufferViews[0].byteStride = 2), /stride/],
    ["a stride smaller than an entry", (j) => (j.bufferViews[0].byteStride = 4), /beyond its data/],
    ["sparse data", (j) => (j.accessors[0].sparse = {}), /sparse/],
    ["other numbers", (j) => (j.accessors[0].componentType = 5120), /unsupported type/],
    ["a missing accessor", (j) => (j.meshes[0].primitives[0].attributes.POSITION = 99), /does not exist/],
    ["an accessor with a name", (j) => (j.meshes[0].primitives[0].attributes.POSITION = "length"), /does not exist/],
    ["an index too high", (_, bin) => { bin[24 * 12 + 24 * 12 + 24 * 8 + 24 * 8] = 200; }, /list of triangles/],
    ["not a number", (_, bin) => { bin.set([0, 0, 0xc0, 0x7f]); }, /not finite/],
    ["no normals", (j) => delete j.meshes[0].primitives[0].attributes.NORMAL, /NORMAL is missing/],
    ["no baked shadows", (j) => delete j.meshes[0].primitives[0].attributes.COLOR_0, /COLOR_0 is missing/],
    ["two materials", (j) => j.meshes[0].primitives.push(j.meshes[0].primitives[0]), /exactly one material/],
    ["another material", (j) => (j.materials[0].name = "Material.001"), /"sheet"/],
    ["lines", (j) => (j.meshes[0].primitives[0].mode = 1), /only triangles/],
    ["a turned object", (j) => (j.nodes[0].rotation = [0.7071, 0, 0, 0.7071]), /turned or scaled/],
    ["a scaled object", (j) => (j.nodes[0].scale = [1, 2, 1]), /turned or scaled/],
    ["no properties", (j) => delete j.nodes[0].extras, /properties/],
    ["no size", (j) => (j.nodes[0].extras.size = [1, 0, 1]), /size has to be/],
    ["mixed up axes", (j) => (j.nodes[0].extras.size = [0.14, 0.14, 1.3]), /but size says/],
    ["a wrong axis", (j) => (j.nodes[0].extras.axis = "constructor"), /axis has to be/],
    ["a wrong collider", (j) => (j.nodes[0].extras.collider = "round"), /collider/],
    ["a strange name", (j) => (j.nodes[0].name = "../post"), /mesh name/],
    ["a name twice", (j) => j.nodes.push(j.nodes[0]), /two models/],
    ["a list that is none", (j) => (j.nodes = { length: 1 }), /not a valid list/],
    ["nothing in it", (j) => (j.nodes = []), /no models/],
  ];
  for (const [what, change, message] of cases) {
    const file = sampleGlb(one, change);
    assert.throws(() => readModels(file, { strict: true }), (e) => e instanceof ModelError && message.test(e.message), what);
    // The tolerant way never throws anything else, and never hands out what is broken.
    try {
      const lib = readModels(file);
      assert.ok(lib.problems.length, what);
      for (const m of lib.meshes) for (const x of lib.models(m.mesh)) assert.ok(x.positions.every(Number.isFinite) && x.indices.every((i) => i * 3 < x.positions.length), what);
    } catch (e) {
      assert.ok(e instanceof ModelError, what);
    }
  }
  for (const [w, h] of [[4096, 64], [9000, 64], [0, 8]]) assert.throws(() => readModels(sampleGlb(one, undefined, emptyPng(w, h)), { strict: true }), ModelError);
  assert.throws(() => readModels(sampleGlb(one, undefined, new Uint8Array(100)), { strict: true }), /not a PNG/);
});

test("one bad model does not take the others with it", () => {
  const lib = readModels(sampleGlb(samples, (j) => (j.nodes[0].extras.axis = "w")));
  assert.deepEqual(lib.problems, [{ model: "post.0", message: 'axis has to be "x", "y" or "z"', skipped: true }]);
  assert.equal(lib.models("post").length, 1);
  assert.ok(lib.has("wagon"));
});

test("cut off or scrambled files never do more than fail", () => {
  const file = sampleGlb(samples);
  for (let n = 0; n < file.length; n += 97) assert.throws(() => readModels(file.subarray(0, n)), ModelError, `${n} bytes`);
  let key = 1;
  const next = (max: number): number => (key = (Math.imul(key, 1103515245) + 12345) >>> 0) % max;
  for (let round = 0; round < 400; round++) {
    const bad = file.slice();
    for (let i = 0; i < 1 + (round % 6); i++) bad[next(bad.length)] = next(256);
    try {
      const lib = readModels(bad);
      for (const m of lib.meshes) lib.build({ mesh: m.mesh, size: m.size, axis: m.axis }, true);
    } catch (e) {
      assert.ok(e instanceof ModelError, String(e));
    }
  }
  assert.throws(() => readModels(pack([] as never, new Uint8Array(4))), ModelError);
});

test("a longer piece continues its texture and keeps its place", () => {
  const lib = createPartLibrary({ models: sampleModels() });
  for (const size of [[2.2, 0.1, 0.07], [3.4, 0.12, 0.085], [0.6, 0.1, 0.07], [6, 0.2, 0.1]] as Vec3[]) {
    const mesh = lib.build({ mesh: "rail", size });
    assert.equal(mesh.material, "sheet");
    fits(mesh, size);
    facesOutwards(mesh);
    assert.ok(Math.abs(density(mesh) - PER_METRE) < 1e-4, String(size));
  }
});

test("timber is turned to the axis and side the kit wants", () => {
  const lib = createPartLibrary({ models: sampleModels() });
  // Lying board, board on edge, upright boards facing both ways, and a post along every axis.
  const cases: PartDef[] = [
    { mesh: "plank", size: [2, 0.04, 0.2] },
    { mesh: "plank", size: [2, 0.24, 0.035] },
    { mesh: "plank", size: [0.2, 1.6, 0.05], axis: "y" },
    { mesh: "plank", size: [0.05, 1.6, 0.2], axis: "y" },
    { mesh: "plank", size: [0.2, 0.04, 1.6], axis: "z" },
    { mesh: "post", size: [1.5, 0.14, 0.14], axis: "x" },
    { mesh: "post", size: [0.14, 0.14, 1.5], axis: "z" },
  ];
  for (const def of cases) {
    const mesh = lib.build(def);
    assert.equal(mesh.material, "sheet", JSON.stringify(def));
    assert.equal(mesh.axis, def.axis ?? "x");
    fits(mesh, def.size);
    facesOutwards(mesh);
    assert.ok(Math.abs(density(mesh) - PER_METRE) < 1e-4);
  }
});

test("the ends of a longer piece keep their shape", () => {
  // The upper points of the post become a bevel that is 10 cm high.
  const file = sampleGlb(one, (_, bin) => {
    const p = new Float32Array(bin.buffer, 0, 24 * 3);
    for (let i = 0; i < 24; i++) if (p[i * 3 + 1] > 1 && p[i * 3] > 0) p[i * 3 + 1] -= 0.1;
  });
  const lib = createPartLibrary({ models: readModels(file, { strict: true }) });
  const mesh = lib.build({ mesh: "post", size: [0.14, 2.6, 0.14], axis: "y" });
  const heights = [...new Set([...mesh.positions].filter((_, i) => i % 3 === 1).map((v) => Math.round(v * 1000)))].sort((a, b) => a - b);
  assert.deepEqual(heights, [0, 2500, 2600]);
});

test("the plain mesh is used where no model fits", () => {
  const models = sampleModels();
  const lib = createPartLibrary({ models });
  const same = (def: PartDef): void => assert.deepEqual(lib.build(def), partLibrary.build(def), JSON.stringify(def));
  same({ mesh: "rail", size: [2, 0.8, 0.07] });
  same({ mesh: "post", size: [0.5, 0.34, 0.65], axis: "y", material: "soil" });
  same({ mesh: "basket", size: [0.45, 0.3, 0.45], axis: "y", options: { filled: "bread" } });
  same({ mesh: "tree", size: [3, 4.6, 3], axis: "y" });
  assert.equal(lib.build({ mesh: "basket", size: [0.45, 0.32, 0.45], axis: "y", options: { filled: "apples" } }).material, "sheet");
  assert.equal(lib.build({ mesh: "post", size: [0.14, 1.3, 0.14], axis: "y", options: { top: "flat" } }).material, "sheet", "the top is a small thing");
  // Variants are counted round.
  const post = (variant: number): PartMesh => lib.build({ mesh: "post", size: [0.14, 1.3, 0.14], axis: "y", options: { variant } });
  assert.deepEqual(post(2), post(0));
});

test("the plain look and a library without models are as before", () => {
  for (const lib of [createPartLibrary(), createPartLibrary({ look: "game" }), createPartLibrary({ models: null }), createPartLibrary({ models: sampleModels(), look: "plain" })]) {
    for (const mesh of ["post", "rail", "plank", "basket"]) {
      const { size, axis } = partInfo(mesh)!;
      assert.deepEqual(lib.build({ mesh, size, axis }), partLibrary.build({ mesh, size, axis }));
    }
  }
});

test("names that only exist as a model work in every look", () => {
  const def: PartDef = { mesh: "wagon", size: [3, 1.5, 1.6], material: "wood" };
  assert.equal(partLibrary.has("wagon"), false);
  assert.throws(() => partLibrary.build(def), /load models\/models\.glb first/);
  for (const look of ["game", "plain"] as const) {
    const lib = createPartLibrary({ models: sampleModels(), look });
    assert.ok(lib.has("wagon"));
    assert.equal(lib.build(def).material, "sheet");
    // There is nothing else to use, so it is scaled as far as asked.
    fits(lib.build({ ...def, size: [30, 1.5, 1.6] }), [30, 1.5, 1.6]);
  }
});

test("the look changes neither layouts nor hashes", () => {
  const kit = builtinKits.find((k) => k.id === "post-and-rail-fence") as Kit;
  const before = prepareKit(kit);
  const layout = generate(before, { type: "line", points: [[0, 0, 0], [9, 0, 2]] }, { seed: 3 });
  const lib = createPartLibrary({ models: sampleModels() });
  for (const p of layout.parts) lib.build(kit.parts[p.part]);
  assert.equal(prepareKit(structuredClone(kit)).hash, before.hash);
  assert.equal(generate(kit, { type: "line", points: [[0, 0, 0], [9, 0, 2]] }, { seed: 3 }).hash, layout.hash);
});

/** The real file, if somebody has already made it. It may be half finished, so this only checks what is used of it. */
test("whatever is in models/ can be used without harm", (t) => {
  const file = new URL("../../models/models.glb", import.meta.url);
  if (!existsSync(file)) return t.skip("models/models.glb is not there");
  let lib: ModelLibrary;
  try {
    lib = readModels(readFileSync(file));
  } catch (e) {
    assert.ok(e instanceof ModelError, String(e));
    return t.diagnostic(`models/models.glb cannot be read: ${e.message}`);
  }
  for (const p of lib.problems) t.diagnostic(`${p.model}: ${p.message}`);
  const parts = createPartLibrary({ models: lib });
  for (const { mesh, size, axis } of lib.meshes) {
    const built = parts.build({ mesh, size, axis });
    assert.ok(built.positions.every(Number.isFinite) && built.uvs.every(Number.isFinite), mesh);
  }
});

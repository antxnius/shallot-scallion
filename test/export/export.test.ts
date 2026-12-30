// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from "three";
import type { Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Kit, Shape, ShapeType } from "../../src/core/index.ts";
import { generate, generatePlacement, prepareKit } from "../../src/core/index.ts";
import { encodePng, mergeStructure, PartCache, partLooks, toCsv, toGlb, toJson, toObj } from "../../src/export/index.ts";
import type { TextureImage } from "../../src/export/index.ts";
import { builtinKits } from "../../src/kits/index.ts";
import { partLibrary } from "../../src/parts/index.ts";
import { createPartLibrary } from "../../src/parts/index.ts";
import { sampleModels, sheetPng } from "../models/sample.ts";
import { kit, near, prepared, structure } from "./sample.ts";

type Gltf = {
  asset: { version: string };
  nodes: { name: string; mesh?: number; children?: number[]; extras?: Record<string, unknown> }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  materials: { name: string; alphaMode?: string; pbrMetallicRoughness: { baseColorTexture?: { index: number } } }[];
  accessors: { bufferView: number; componentType: number; count: number; type: string; min?: number[]; max?: number[] }[];
  bufferViews: { byteOffset: number; byteLength: number }[];
  images?: { bufferView: number; mimeType: string }[];
  buffers: { byteLength: number }[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
};

/** Reads the container by the letter of the specification. */
function parse(glb: Uint8Array): { json: Gltf; bin: Uint8Array } {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  assert.equal(view.getUint32(0, true), 0x46546c67);
  assert.equal(view.getUint32(4, true), 2);
  assert.equal(view.getUint32(8, true), glb.length);
  const jsonLength = view.getUint32(12, true);
  assert.equal(jsonLength % 4, 0);
  assert.equal(view.getUint32(16, true), 0x4e4f534a);
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength))) as Gltf;
  const at = 20 + jsonLength;
  if (at === glb.length) return { json, bin: new Uint8Array(0) };
  const binLength = view.getUint32(at, true);
  assert.equal(binLength % 4, 0);
  assert.equal(view.getUint32(at + 4, true), 0x004e4942);
  assert.equal(at + 8 + binLength, glb.length);
  return { json, bin: glb.subarray(at + 8) };
}

function checkAccessors(json: Gltf, bin: Uint8Array): void {
  assert.ok(json.buffers[0].byteLength <= bin.length && bin.length - json.buffers[0].byteLength < 4);
  const width: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const bytes: Record<number, number> = { 5123: 2, 5125: 4, 5126: 4 };
  const read = (i: number): number[] => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    assert.equal(v.byteOffset % 4, 0);
    assert.equal(v.byteLength, a.count * width[a.type] * bytes[a.componentType]);
    assert.ok(v.byteOffset + v.byteLength <= json.buffers[0].byteLength);
    const copy = bin.slice(v.byteOffset, v.byteOffset + v.byteLength).buffer;
    return Array.from(a.componentType === 5126 ? new Float32Array(copy) : a.componentType === 5123 ? new Uint16Array(copy) : new Uint32Array(copy));
  };
  for (const mesh of json.meshes) {
    for (const p of mesh.primitives) {
      const position = json.accessors[p.attributes.POSITION];
      const points = read(p.attributes.POSITION);
      for (let k = 0; k < 3; k++) {
        const axis = points.filter((_, i) => i % 3 === k);
        assert.equal(position.min![k], axis.reduce((a, b) => Math.min(a, b)));
        assert.equal(position.max![k], axis.reduce((a, b) => Math.max(a, b)));
      }
      for (const name of ["NORMAL", "TEXCOORD_0", "COLOR_0"]) assert.equal(json.accessors[p.attributes[name]].count, position.count);
      const normals = read(p.attributes.NORMAL);
      for (let i = 0; i < normals.length; i += 3) assert.ok(near(Math.hypot(normals[i], normals[i + 1], normals[i + 2]), 1, 1e-3));
      assert.ok(read(p.indices).every((i) => i < position.count));
      assert.ok(p.material < json.materials.length);
    }
  }
}

async function load(glb: Uint8Array): Promise<Object3D> {
  const copy = glb.slice().buffer;
  const { scene } = await new GLTFLoader().parseAsync(copy, "");
  scene.updateMatrixWorld(true);
  return scene;
}

/** All triangle corners in world space, sorted so that two scenes can be compared. */
function corners(root: Object3D): number[][] {
  const out: number[][] = [];
  const v = new Vector3();
  const m = new Matrix4();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const position = o.geometry.getAttribute("position");
    const index = o.geometry.index!;
    const count = o instanceof InstancedMesh ? o.count : 1;
    for (let i = 0; i < count; i++) {
      if (o instanceof InstancedMesh) o.getMatrixAt(i, m);
      else m.identity();
      for (let k = 0; k < index.count; k++) {
        v.fromBufferAttribute(position, index.getX(k)).applyMatrix4(m).applyMatrix4(o.matrixWorld);
        out.push([v.x, v.y, v.z].map((c) => Math.round(c * 1e3)));
      }
    }
  });
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
}

test("merged GLB is well-formed and GLTFLoader reads it", async () => {
  const s = structure();
  const glb = toGlb(s, { library: partLibrary, looks: partLooks({ textures: false }) });
  const { json, bin } = parse(glb);
  checkAccessors(json, bin);
  assert.equal(json.extensionsUsed, undefined);
  assert.equal(json.nodes[0].extras?.hash, s.layout.hash);
  assert.ok(json.materials.some((m) => m.name === "dirt (soft edge)" && m.alphaMode === "BLEND"));
  assert.ok(json.materials.some((m) => m.name === "stone" && m.alphaMode === undefined));

  const scene = await load(glb);
  const found = corners(scene);
  const expected = mergeStructure(s, new PartCache(partLibrary)).reduce((n, g) => n + g.indices.length, 0);
  assert.equal(found.length, expected);
  const { min, max } = s.layout.bounds!;
  for (const p of found) for (let k = 0; k < 3; k++) assert.ok(p[k] / 1000 >= min[k] - 0.002 && p[k] / 1000 <= max[k] + 0.002);
  const materials: MeshStandardMaterial[] = [];
  scene.traverse((o) => { if (o instanceof Mesh) materials.push(o.material as MeshStandardMaterial); });
  assert.ok(materials.every((m) => m.vertexColors));
});

test("instanced GLB shows exactly the same triangles", async () => {
  const s = structure();
  const options = { library: partLibrary, looks: partLooks({ textures: false }) };
  const glb = toGlb([s], { ...options, mode: "instanced" });
  const { json, bin } = parse(glb);
  checkAccessors(json, bin);
  assert.deepEqual(json.extensionsRequired, ["EXT_mesh_gpu_instancing"]);
  const scene = await load(glb);
  const instanced: InstancedMesh[] = [];
  scene.traverse((o) => { if (o instanceof InstancedMesh) instanced.push(o); });
  assert.equal(instanced.length, 2);
  assert.ok(instanced.every((m) => m.instanceColor));
  const a = corners(scene);
  const b = corners(await load(toGlb(s, options)));
  assert.equal(a.length, b.length);
  // Rounded to millimetres, a value may fall on either side.
  const sum = (list: number[][], k: number): number => list.reduce((t, p) => t + p[k], 0) / list.length;
  for (let k = 0; k < 3; k++) assert.ok(near(sum(a, k), sum(b, k), 0.05));
  const twice = toGlb([s, structure(undefined, 8)], { ...options, mode: "instanced" });
  assert.equal(parse(twice).json.meshes.filter((m) => m.primitives.length).length, 2 + 2 * s.layout.meshes.length, "parts are stored once");
});

test("textures are embedded as valid PNG files", () => {
  const { json, bin } = parse(toGlb(structure(), { library: partLibrary, looks: partLooks() }));
  assert.ok(json.images!.length >= 3);
  assert.ok(json.materials.every((m) => m.pbrMetallicRoughness.baseColorTexture));
  const looks = partLooks();
  for (const image of json.images!) {
    const v = json.bufferViews[image.bufferView];
    const png = bin.subarray(v.byteOffset, v.byteOffset + v.byteLength);
    const source = looks((image as unknown as { name: string }).name)!.texture as TextureImage;
    assert.deepEqual(decodePng(png), Array.from(source.data));
  }
});

/** Enough of a PNG reader for what encodePng writes. */
function decodePng(png: Uint8Array): number[] {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunks = new Map<string, Uint8Array>();
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    chunks.set(new TextDecoder().decode(png.subarray(at + 4, at + 8)), png.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const header = chunks.get("IHDR")!;
  const width = new DataView(header.buffer, header.byteOffset).getUint32(0);
  const indexed = header[9] === 3;
  const raw = inflateSync(chunks.get("IDAT")!); // also checks the checksum
  const row = indexed ? width : width * 4;
  const palette = chunks.get("PLTE");
  const out: number[] = [];
  for (let at = 0; at < raw.length; at += row + 1) {
    for (let x = 0; x < row; x++) {
      const v = raw[at + 1 + x];
      if (indexed) out.push(palette![v * 3], palette![v * 3 + 1], palette![v * 3 + 2], 255);
      else out.push(v);
    }
  }
  return out;
}

test("PNG with alpha and with many colours", () => {
  const data = Uint8Array.from({ length: 150 * 120 * 4 }, (_, i) => (i * 7919) % 256);
  assert.deepEqual(decodePng(encodePng({ width: 150, height: 120, data })), [...data]);
  assert.throws(() => encodePng({ width: 2, height: 2, data: new Uint8Array(3) }), /RGBA/);
});

test("nothing to export still gives a valid file", async () => {
  const { json } = parse(toGlb([], { library: partLibrary }));
  assert.equal(json.asset.version, "2.0");
  assert.equal((await load(toGlb([], { library: partLibrary }))).children.length, 0);
});

test("a wrong kit or a missing mesh is a readable error", () => {
  const other = prepareKit({ ...kit, parts: { post: { ...kit.parts.post, mesh: "nope" }, rail: kit.parts.rail } });
  assert.throws(() => toGlb({ kit: other, layout: structure().layout }, { library: partLibrary }), /no mesh "nope"/);
  const empty: Kit = { id: "other", version: "1.0.0", name: { en: "Other" }, shape: "line", parts: {}, root: { type: "strip", material: "dirt", width: 1 } };
  assert.throws(() => toGlb({ kit: empty, layout: structure().layout }, { library: partLibrary }), /made with another kit/);
});

test("OBJ has matching counts and valid references", () => {
  const { obj, mtl } = toObj([structure(), structure(undefined, 9)], { library: partLibrary, looks: partLooks(), materialFile: "my fence.mtl" });
  const lines = obj.split("\n");
  const count = (start: string): number => lines.filter((l) => l.startsWith(start)).length;
  const v = count("v ");
  assert.equal(count("vt "), v);
  assert.equal(count("vn "), v);
  assert.equal(count("o "), 2);
  assert.ok(lines.includes("mtllib my_fence.mtl"));
  let highest = 0;
  for (const l of lines.filter((x) => x.startsWith("f "))) for (const c of l.slice(2).split(" ")) highest = Math.max(highest, Number(c.split("/")[0]));
  assert.equal(highest, v);
  assert.ok(!/NaN|Infinity|e-/.test(obj));
  for (const l of lines.filter((x) => x.startsWith("usemtl "))) assert.ok(mtl.includes(`newmtl ${l.slice(7)}\n`));
});

test("JSON keeps every number and can rebuild the structure", () => {
  const s = structure();
  const doc = JSON.parse(JSON.stringify(toJson(s))) as ReturnType<typeof toJson>;
  const out = doc.structures[0];
  assert.deepEqual(new Float32Array(out.parts[0].positions), s.layout.parts[0].positions);
  assert.deepEqual(new Float32Array(out.parts[1].rotations), s.layout.parts[1].rotations);
  assert.deepEqual(new Float32Array(out.surfaces[0].colors), s.layout.meshes[0].colors);
  assert.equal(generatePlacement(prepared, out.placement).hash, s.layout.hash);
});

test("CSV lists parts, surfaces and costs and defuses formulas", () => {
  const s = structure();
  const rows = toCsv(s).trimEnd().split("\r\n");
  const posts = s.layout.parts.find((p) => p.part === "post")!.count;
  assert.ok(rows.includes(`"Test, fence",part,post,Post,${posts},pcs,0.12,1.2,0.12`));
  assert.ok(rows.some((r) => r.includes(",'=1+1,")));
  assert.ok(rows.some((r) => r.startsWith(`"Test, fence",surface,stone`)));
  assert.ok(rows.some((r) => r.startsWith(`"Test, fence",resource,wood`)));
  const german = toCsv(s, { language: "de", separator: ";" });
  assert.ok(german.includes(`Testzaun;part;post;Pfosten;${posts};pcs;0,12;1,2;0,12`));
});

test("part cache builds each part once, by content", () => {
  let built = 0;
  const cache = new PartCache({ has: partLibrary.has, build: (d) => (built++, partLibrary.build(d)) });
  const s = structure();
  mergeStructure(s, cache);
  mergeStructure({ layout: generate(kit, { type: "line", points: [[0, 0, 0], [5, 0, 0]] }), kit }, cache);
  assert.equal(built, 2);
});

test("every built-in kit survives the export", async () => {
  const shapes: Record<ShapeType, Shape> = {
    line: { type: "line", points: [[0, 0, 0], [9, 0, 0], [12, 0, 7]] },
    face: { type: "face", origin: [0, 0, 0], length: 6, height: 2.6, openings: [{ x: 2, y: 0, width: 1, height: 2, kind: "door" }] },
    area: { type: "area", points: [[0, 0, 0], [8, 0, 0], [8, 0, 6], [0, 0, 6]] },
    spot: { type: "spot", position: [0, 0, 0], size: [3, 2.2, 2] },
  };
  const cache = new PartCache(partLibrary);
  for (const k of builtinKits) {
    const s = { kit: prepareKit(k), layout: generate(k, shapes[k.shape], { seed: 1 }) };
    const { json, bin } = parse(toGlb(s, { library: cache, looks: partLooks() }));
    checkAccessors(json, bin);
    const merged = await load(toGlb(s, { library: cache }));
    const instanced = await load(toGlb(s, { library: cache, mode: "instanced" }));
    assert.equal(corners(merged).length, corners(instanced).length, k.id);
    assert.ok(corners(merged).length > 0, k.id);
  }
});

/** A fence of models: known names, and two that only exist as a model. */
const modelKit: Kit = {
  ...kit,
  id: "model-test",
  parts: { ...kit.parts, wagon: { mesh: "wagon", size: [3, 1.5, 1.6], cost: { wood: 20 } }, nettle: { mesh: "nettle", size: [0.4, 0.6, 0.4], axis: "y" } },
  root: { type: "group", children: [kit.root, { type: "part", part: "wagon", offset: [2, 0, 3] }, { type: "part", part: "nettle", offset: [4, 0, 2] }] },
};

test("models are exported with their one sheet", async () => {
  const s = { kit: prepareKit(modelKit), layout: generate(modelKit, { type: "line", points: [[0, 0, 0], [9, 0, 0]] }, { seed: 1 }) };
  const models = sampleModels();
  const library = new PartCache(createPartLibrary({ models }));
  const looks = partLooks({ models });
  assert.throws(() => toGlb(s, { library: partLibrary }), /no mesh "wagon"; .*load models\/models\.glb first/);
  for (const mode of ["merged", "instanced"] as const) {
    const { json, bin } = parse(toGlb(s, { library, looks, mode }));
    checkAccessors(json, bin);
    const material = (name: string) => json.materials.find((m) => m.name === name)! as Gltf["materials"][0] & { alphaCutoff?: number; doubleSided?: boolean };
    const [sheet, cut] = [material("sheet"), material("sheet-cut")];
    assert.deepEqual([sheet.alphaMode, sheet.doubleSided, cut.alphaMode, cut.alphaCutoff, cut.doubleSided], [undefined, undefined, "MASK", 0.5, undefined]);
    assert.equal(sheet.pbrMetallicRoughness.baseColorTexture!.index, cut.pbrMetallicRoughness.baseColorTexture!.index);
    const pictures = json.images!.map((i) => json.bufferViews[i.bufferView]).filter((v) => v.byteLength === sheetPng.length && Buffer.from(sheetPng).equals(bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)));
    assert.equal(pictures.length, 1, "the picture is in there once, byte for byte");
  }
  const merged = await load(toGlb(s, { library }));
  const instanced = await load(toGlb(s, { library, mode: "instanced" }));
  const found = corners(merged);
  assert.equal(found.length, corners(instanced).length);
  assert.ok(toCsv(s).includes(",part,wagon,wagon,1,pcs,3,1.5,1.6"));
  assert.ok(toCsv(s).includes(",resource,wood,wood,"));
});

test("OBJ names the picture of the models and hands it over", () => {
  const s = { kit: prepareKit(modelKit), layout: generate(modelKit, { type: "line", points: [[0, 0, 0], [9, 0, 0]] }, { seed: 1 }) };
  const models = sampleModels();
  const { mtl, image } = toObj(s, { library: createPartLibrary({ models }), looks: partLooks({ models }), imageFile: "my yard.png" });
  assert.deepEqual(image, sheetPng);
  assert.match(mtl, /newmtl sheet\nKd 1 1 1\n.*\n.*\nillum 1\nmap_Kd my_yard\.png\nnewmtl/);
  assert.match(mtl, /map_Kd my_yard\.png\nmap_d my_yard\.png/);
  assert.equal("image" in toObj(structure(), { library: partLibrary, looks: partLooks() }), false);
});

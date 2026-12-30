// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Reads the models made in Blender out of a .glb file.
//
// This is not a general glTF reader. It takes exactly what models/ is made of and refuses the rest.
// The file may come from anywhere, so every size, offset and count is checked before it is used.

import type { Axis, Localized, PartCollider, Range, Vec3 } from "../core/types.ts";
import { isSheet, SHEET_CUT } from "./sheet.ts";
import type { PngImage, SheetMaterial } from "./sheet.ts";

/** One node of the file: a mesh, or one variant of it. */
export type Model = {
  /** Name in kits, e.g. "post". */
  mesh: string;
  /** What follows the first dot in the name of the node, e.g. "1" or "apples". Empty if there is none. */
  variant: string;
  name: Localized;
  group: string;
  /** Size it was made in: [length X, height Y, width Z], origin at the bottom centre. */
  size: Vec3;
  /** Direction of the grain. */
  axis: Axis;
  material: SheetMaterial;
  /** A suggestion for kits; nothing uses it by itself. */
  collider?: PartCollider;
  tolerance?: Range;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  /** Linear RGB. */
  colors: Float32Array;
  /** "sheet-cut": every triangle is in here twice, for the front and the back. */
  indices: Uint32Array;
};

/** Something that is not as it should be. `skipped`: the model was left out. */
export type ModelProblem = { model: string; message: string; skipped: boolean };

export type ModelFile = { models: Model[]; sheet: PngImage | null; problems: ModelProblem[] };

export type ReadOptions = {
  /** Bytes of sheet.png, if the file does not contain the picture. */
  sheet?: Uint8Array;
  /** Throw at the first problem. Otherwise a bad model is left out and listed in `problems`. */
  strict?: boolean;
};

/** The file cannot be used, or in strict mode something in it is wrong. */
export class ModelError extends Error {
  override name = "ModelError";
}

const LIMITS = { file: 64 * 1024 * 1024, json: 16 * 1024 * 1024, items: 65_536, models: 4096, vertices: 200_000, indices: 1_200_000, allVertices: 4_000_000, allIndices: 16_000_000, position: 1000, uv: 10_000, picture: 4096 };
/** The largest edge of the sheet by contract. */
const SHEET_EDGE = 2048;

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;
const isPositive = (v: unknown): v is number => typeof v === "number" && v > 0.0001 && v <= LIMITS.position;

function fail(message: string): never {
  throw new ModelError(message);
}

/** Checks the frame of a .png file and returns its size. The pixels are decoded by whoever shows them. */
export function readPng(png: Uint8Array): PngImage {
  const start = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.length < 57 || start.some((v, i) => png[i] !== v)) fail("the sheet is not a PNG file");
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let at = 8;
  let [width, height, data] = [0, 0, false];
  for (;;) {
    if (at + 12 > png.length) fail("the sheet ends in the middle");
    const length = view.getUint32(at);
    if (length > png.length - at - 12) fail("the sheet ends in the middle");
    const type = String.fromCharCode(png[at + 4], png[at + 5], png[at + 6], png[at + 7]);
    if (at === 8) {
      if (type !== "IHDR" || length !== 13) fail("the sheet has no PNG header");
      [width, height] = [view.getUint32(16), view.getUint32(20)];
      if (!width || !height || width > LIMITS.picture || height > LIMITS.picture) fail(`the sheet has ${width} x ${height} pixels, at most ${SHEET_EDGE} x ${SHEET_EDGE} are allowed`);
    } else if (type === "IDAT") data = true;
    at += 12 + length;
    if (type === "IEND") break;
  }
  if (!data) fail("the sheet has no pixels");
  return { png, width, height };
}

const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const BYTES: Record<number, number> = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };

/** The container and its lists. */
class Source {
  private readonly bin: Uint8Array;
  private readonly view: DataView;
  private readonly json: Json;

  constructor(file: Uint8Array) {
    if (file.length > LIMITS.file) fail(`the file is larger than ${LIMITS.file / 1024 / 1024} MB`);
    if (file.length < 20) fail("the file is too short for a .glb file");
    const head = new DataView(file.buffer, file.byteOffset, file.byteLength);
    if (head.getUint32(0, true) !== 0x46546c67) fail("this is not a .glb file");
    if (head.getUint32(4, true) !== 2) fail("only version 2 of glTF is supported");
    if (head.getUint32(8, true) !== file.length) fail("the file is not complete");
    let json: Uint8Array | null = null;
    let bin: Uint8Array | null = null;
    for (let at = 12, n = 0; at < file.length; n++) {
      if (at + 8 > file.length) fail("a chunk is cut off");
      const length = head.getUint32(at, true);
      const type = head.getUint32(at + 4, true);
      if (length % 4 || length > file.length - at - 8) fail("a chunk is cut off");
      const data = file.subarray(at + 8, at + 8 + length);
      if (n === 0) {
        if (type !== 0x4e4f534a) fail("the file does not start with its description");
        json = data;
      } else if (n === 1 && type === 0x004e4942) bin = data;
      at += 8 + length;
    }
    if (!json || json.length > LIMITS.json) fail("the description in the file is missing or too long");
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
    } catch {
      fail("the description in the file is not valid JSON");
    }
    if (!isObject(parsed)) fail("the description in the file is not an object");
    this.json = parsed;
    if (Array.isArray(parsed.extensionsRequired) && parsed.extensionsRequired.length) fail(`the file needs extensions, which are not supported: ${parsed.extensionsRequired.slice(0, 5).map((e) => String(e).slice(0, 60)).join(", ")}`);
    const buffers = this.list("buffers");
    if (buffers.length > 1) fail("the file has more than one buffer");
    if (buffers.length) {
      if ("uri" in buffers[0]) fail("the file points to other files, everything has to be inside");
      const size = buffers[0].byteLength;
      if (!bin || !isCount(size, bin.length)) fail("the buffer is longer than the file");
      bin = bin.subarray(0, size);
    }
    this.bin = bin ?? new Uint8Array(0);
    this.view = new DataView(this.bin.buffer, this.bin.byteOffset, this.bin.byteLength);
  }

  list(name: string): Json[] {
    const value = this.json[name];
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > LIMITS.items || !value.every(isObject)) fail(`"${name}" is not a valid list`);
    return value;
  }

  item(name: string, index: unknown, what: string): Json {
    const list = this.list(name);
    if (!isCount(index, list.length - 1)) fail(`${what} does not exist`);
    return list[index];
  }

  bytes(index: unknown, what: string): { data: Uint8Array; offset: number; stride: number | undefined } {
    const v = this.item("bufferViews", index, `the data of ${what}`);
    const offset = v.byteOffset ?? 0;
    if (v.buffer !== 0 || !isCount(offset, this.bin.length) || !isCount(v.byteLength, this.bin.length - offset)) fail(`the data of ${what} lies outside the file`);
    const stride = v.byteStride;
    if (stride !== undefined && (!isCount(stride, 252) || stride < 4 || stride % 4)) fail(`the data of ${what} has a wrong stride`);
    return { data: this.bin.subarray(offset, offset + v.byteLength), offset, stride };
  }

  /** Numbers of an accessor, tightly packed. Whole numbers marked as `normalized` become 0 to 1. */
  numbers(index: unknown, what: string, types: string[], components: number[], max: number): { values: Float64Array; width: number } {
    const a = this.item("accessors", index, what);
    const { type, componentType, count } = a;
    if (typeof type !== "string" || !types.includes(type) || typeof componentType !== "number" || !components.includes(componentType)) fail(`${what} has an unsupported type`);
    if ("sparse" in a) fail(`${what} is stored as sparse data, which is not supported`);
    if (!isCount(count, max) || !count) fail(`${what} is empty or has more than ${max} entries`);
    const { data, offset, stride } = this.bytes(a.bufferView, what);
    const width = WIDTH[type];
    const size = BYTES[componentType];
    const step = stride ?? width * size;
    const start = a.byteOffset ?? 0;
    if (step < width * size || !isCount(start, data.length) || (start % size) || (offset % size) || (count - 1) * step + width * size > data.length - start) fail(`${what} reaches beyond its data`);
    const whole = componentType !== 5126;
    const scale = whole && a.normalized === true ? 1 / (2 ** (size * 8) - 1) : 1;
    const values = new Float64Array(count * width);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < width; k++) {
        const at = offset + start + i * step + k * size;
        const v = componentType === 5126 ? this.view.getFloat32(at, true) : componentType === 5125 ? this.view.getUint32(at, true) : componentType === 5123 ? this.view.getUint16(at, true) : this.view.getUint8(at);
        if (!Number.isFinite(v)) fail(`${what} has a number that is not finite`);
        values[i * width + k] = v * scale;
      }
    }
    return { values, width };
  }
}

const NAME = /^([A-Za-z][A-Za-z0-9_-]{0,63})(?:\.([A-Za-z0-9._-]{1,64}))?$/;

/** A short text without control characters. */
function label(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  return value.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim().slice(0, 120) || fallback;
}

const isVector = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every((c) => typeof c === "number" && Number.isFinite(c));

function readCollider(value: unknown): PartCollider {
  // Blender keeps structured properties as text.
  let v = value;
  if (typeof v === "string" && /^[[{]/.test(v)) {
    try {
      v = JSON.parse(v);
    } catch {
      fail("the collider is not valid JSON");
    }
  }
  if (v === "none" || v === "box") return v;
  if (isVector(v, 3)) v = { size: v };
  if (!isObject(v) || !isVector(v.size, 3) || !v.size.every(isPositive)) fail('the collider has to be "none", "box", a size or { size, offset }');
  if (v.offset === undefined) return { size: v.size as Vec3 };
  if (!isVector(v.offset, 3) || v.offset.some((c) => Math.abs(c) > LIMITS.position)) fail("the offset of the collider is not three numbers");
  return { size: v.size as Vec3, offset: v.offset as Vec3 };
}

const isStill = (v: unknown, rest: number[]): boolean => v === undefined || (isVector(v, rest.length) && v.every((c, i) => Math.abs(c - rest[i]) < 1e-4));

/**
 * Leaves and blades are seen from both sides and are lit like the ground below them, whichever side
 * it is. Engines turn the normals round on the back of a double-sided material, which makes it
 * black. So the back gets triangles of its own with the same corners, and the material needs only one side.
 */
function bothSides(indices: Uint32Array): Uint32Array {
  const n = indices.length;
  const out = new Uint32Array(n * 2);
  out.set(indices);
  for (let i = 0; i < n; i += 3) out.set([indices[i], indices[i + 2], indices[i + 1]], n + i);
  return out;
}

type Budget = { vertices: number; indices: number };

function readModel(source: Source, node: Json, budget: Budget, note: (message: string) => void): Model {
  const [, mesh, variant = ""] = NAME.exec(String(node.name)) ?? fail("the name has to be a mesh name, or one with a dot and a variant");
  // The place in the file only sorts the models beside each other. Turning would change them.
  if (!isStill(node.rotation, [0, 0, 0, 1]) || !isStill(node.scale, [1, 1, 1]) || node.matrix !== undefined) fail("the object is turned or scaled; apply this in Blender");
  if (node.skin !== undefined) fail("models with a skeleton are not supported");
  const extras = isObject(node.extras) ? node.extras : fail("the properties size, axis, nameDe, nameEn and group are missing");
  const size = isVector(extras.size, 3) && extras.size.every(isPositive) ? (extras.size as Vec3) : fail("size has to be three numbers above 0, in metres");
  const { axis } = extras;
  if (axis !== "x" && axis !== "y" && axis !== "z") fail('axis has to be "x", "y" or "z"');
  if (typeof extras.nameEn !== "string" || typeof extras.nameDe !== "string") note("a name in English or German is missing");
  if (typeof extras.group !== "string") note("group is missing");
  const en = label(extras.nameEn, mesh);

  const { primitives } = source.item("meshes", node.mesh, "the mesh");
  if (!Array.isArray(primitives) || primitives.length !== 1 || !isObject(primitives[0])) fail("the mesh has to use exactly one material");
  const [p] = primitives as Json[];
  if ((p.mode ?? 4) !== 4) fail("only triangles are supported");
  if (p.targets !== undefined) fail("shape keys are not supported");
  const material = source.item("materials", p.material, "the material").name;
  if (typeof material !== "string" || !isSheet(material)) fail('the material has to be called "sheet" or "sheet-cut"');
  const attributes = isObject(p.attributes) ? p.attributes : fail("the mesh has no data");

  const read = (name: string, types: string[], components: number[]): { values: Float64Array; width: number } => {
    if (attributes[name] === undefined) fail(`${name} is missing`);
    return source.numbers(attributes[name], name, types, components, LIMITS.vertices);
  };
  const positions = Float32Array.from(read("POSITION", ["VEC3"], [5126]).values);
  const count = positions.length / 3;
  if ((budget.vertices += count) > LIMITS.allVertices) fail("all models together have too many vertices");
  const [min, max] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  positions.forEach((v, i) => {
    min[i % 3] = Math.min(min[i % 3], v);
    max[i % 3] = Math.max(max[i % 3], v);
  });
  for (let k = 0; k < 3; k++) {
    // A little may stick out, but this much means that the axes or the size are mixed up.
    const real = max[k] - min[k];
    if (Math.abs(min[k]) > LIMITS.position || Math.abs(max[k]) > LIMITS.position || real > size[k] * 1.4 + 0.05 || real < size[k] * 0.6 - 0.05) fail(`it is ${real.toFixed(3)} m along ${"xyz"[k]}, but size says ${size[k]}`);
    const middle = (min[k] + max[k]) / 2 - (k === 1 ? size[1] / 2 : 0);
    if (Math.abs(middle) > size[k] * 0.35 + 0.05) fail("the origin is not at the bottom centre");
  }

  const normals = Float32Array.from(read("NORMAL", ["VEC3"], [5126]).values);
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (l < 0.5 || l > 2) fail("a normal has no direction");
    for (let k = 0; k < 3; k++) normals[i + k] /= l;
  }
  const uvs = Float32Array.from(read("TEXCOORD_0", ["VEC2"], [5121, 5123, 5126]).values);
  if (uvs.some((v) => Math.abs(v) > LIMITS.uv)) fail("a texture coordinate is far outside the sheet");
  const colors = new Float32Array(count * 3).fill(1);
  if (attributes.COLOR_0 === undefined) note("COLOR_0 is missing, so there are no baked shadows");
  else {
    const { values, width } = read("COLOR_0", ["VEC3", "VEC4"], [5121, 5123, 5126]);
    if (values.length / width !== count) fail("COLOR_0 does not have one entry per vertex");
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) colors[i * 3 + k] = Math.max(0, Math.min(1, values[i * width + k]));
  }
  if (normals.length !== count * 3 || uvs.length !== count * 2) fail("the vertex data have different lengths");

  let indices: Uint32Array;
  if (p.indices === undefined) indices = Uint32Array.from({ length: count }, (_, i) => i);
  else indices = Uint32Array.from(source.numbers(p.indices, "the list of triangles", ["SCALAR"], [5121, 5123, 5125], LIMITS.indices).values);
  if ((budget.indices += indices.length) > LIMITS.allIndices) fail("all models together have too many triangles");
  if (!indices.length || indices.length % 3 || indices.some((i) => i >= count)) fail("the list of triangles is wrong");
  if (material === SHEET_CUT) indices = bothSides(indices);

  const model: Model = { mesh, variant, name: { en, de: label(extras.nameDe, en) }, group: label(extras.group, "misc"), size: [size[0], size[1], size[2]], axis, material, positions, normals, uvs, colors, indices };
  if (extras.collider !== undefined) model.collider = readCollider(extras.collider);
  if (extras.tolerance !== undefined) {
    const t = extras.tolerance;
    if (!isVector(t, 2) || t[0] < 0.1 || t[0] > 1 || t[1] < 1 || t[1] > 10) fail("tolerance has to be two numbers around 1");
    model.tolerance = [t[0], t[1]];
  }
  return model;
}

/** The one picture that all materials use. */
function readSheet(source: Source, options: ReadOptions): PngImage | null {
  const views = new Set<unknown>();
  for (const m of source.list("materials")) {
    if (typeof m.name !== "string" || !isSheet(m.name)) continue;
    const pbr = isObject(m.pbrMetallicRoughness) ? m.pbrMetallicRoughness : {};
    if (!isObject(pbr.baseColorTexture)) continue;
    const texture = source.item("textures", pbr.baseColorTexture.index, "the texture");
    const image = source.item("images", texture.source, "the sheet");
    if (image.uri !== undefined) fail("the sheet lies outside the file");
    if (image.mimeType !== "image/png") fail("the sheet has to be a PNG picture");
    views.add(image.bufferView);
  }
  const [first, ...others] = [...views].map((v) => source.bytes(v, "the sheet").data);
  if (others.some((o) => o.length !== first.length || o.some((v, i) => v !== first[i]))) fail("the materials use different pictures, all models have to share one sheet");
  const png = options.sheet ?? first;
  return png ? readPng(png.slice()) : null;
}

/** Reads a .glb file with models. Throws ModelError if it cannot be used at all. */
export function readModelFile(file: Uint8Array, options: ReadOptions = {}): ModelFile {
  const source = new Source(file);
  const problems: ModelProblem[] = [];
  const report = (model: string, message: string, skipped: boolean): void => {
    if (options.strict) throw new ModelError(model ? `${model}: ${message}` : message);
    problems.push({ model, message, skipped });
  };
  /** Runs one step; a failure is only a problem of this step. */
  const attempt = <T>(model: string, step: () => T): T | null => {
    try {
      return step();
    } catch (e) {
      if (!(e instanceof ModelError)) throw e;
      report(model, e.message, model !== "");
      return null;
    }
  };

  const sheet = attempt("", () => readSheet(source, options));
  if (!sheet && !problems.length) report("", "the file has no sheet, so the models have no texture", false);
  if (sheet && Math.max(sheet.width, sheet.height) > SHEET_EDGE) report("", `the sheet has ${sheet.width} x ${sheet.height} pixels, at most ${SHEET_EDGE} x ${SHEET_EDGE} are allowed`, false);

  const nodes = source.list("nodes").filter((n) => n.mesh !== undefined);
  if (nodes.length > LIMITS.models) fail(`the file has more than ${LIMITS.models} models`);
  const models: Model[] = [];
  const taken = new Set<string>();
  const budget: Budget = { vertices: 0, indices: 0 };
  for (const node of nodes) {
    const name = label(node.name, "(no name)");
    const model = attempt(name, () => {
      if (taken.has(name)) fail("there are two models with this name");
      return readModel(source, node, budget, (message) => report(name, message, false));
    });
    if (!model) continue;
    taken.add(name);
    models.push(model);
  }
  if (!models.length) report("", "the file has no models that can be used", false);
  return { models, sheet, problems };
}

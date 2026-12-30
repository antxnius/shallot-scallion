// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Writes tiny files like the one that Blender makes, for the tests.

import { encodePng } from "../../src/export/index.ts";
import { readModels } from "../../src/models/index.ts";
import type { ModelLibrary } from "../../src/models/index.ts";

type Vec3 = [number, number, number];
type Json = Record<string, any>;

export type SampleModel = { name: string; size: Vec3; axis?: "x" | "y" | "z"; group?: string; material?: "sheet" | "sheet-cut"; extras?: Json; node?: Json };

/** Metres of wood on the whole width of the sheet. */
export const PER_METRE = 0.25;

/** A box with a texture that runs along the grain. */
export function box({ size, axis = "x" }: SampleModel): { positions: number[]; normals: number[]; uvs: number[]; colors: number[]; indices: number[] } {
  const out = { positions: [] as number[], normals: [] as number[], uvs: [] as number[], colors: [] as number[], indices: [] as number[] };
  const grain = "xyz".indexOf(axis);
  for (let k = 0; k < 3; k++) {
    for (const sign of [1, -1]) {
      const [a, b] = [(k + 1) % 3, (k + 2) % 3];
      const base = out.positions.length / 3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, size[1] / 2, 0];
        p[k] += (sign * size[k]) / 2;
        p[a] += (i * size[a]) / 2;
        p[b] += (j * size[b]) / 2;
        out.positions.push(...p);
        out.normals.push(...[0, 1, 2].map((c) => (c === k ? sign : 0)));
        // The two directions of the face: along the grain is u.
        const [u, v] = k === grain ? [p[a], p[b]] : a === grain ? [p[a], p[b]] : [p[b], p[a]];
        out.uvs.push(u * PER_METRE + 0.5, 0.1 + v * 0.05);
        out.colors.push(65535, 32768, 65535, 65535);
      }
      out.indices.push(...(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => i + base));
    }
  }
  return out;
}

export const sheetPng = encodePng({ width: 8, height: 4, data: new Uint8Array(8 * 4 * 4).map((_, i) => (i * 7) % 256) });

/** A picture of any size without its pixels. */
export function emptyPng(width: number, height: number): Uint8Array {
  const png = Buffer.from(sheetPng);
  png.writeUInt32BE(width, 16);
  png.writeUInt32BE(height, 20);
  return new Uint8Array(png);
}

export type Change = (json: Json, bin: Uint8Array) => void;

export function pack(json: Json, bin: Uint8Array): Uint8Array {
  const text = Buffer.from(JSON.stringify(json));
  const textLength = Math.ceil(text.length / 4) * 4;
  const binLength = Math.ceil(bin.length / 4) * 4;
  const out = Buffer.alloc(28 + textLength + binLength);
  out.write("glTF", 0, "latin1");
  [2, out.length, textLength].forEach((v, i) => out.writeUInt32LE(v, 4 + i * 4));
  out.write("JSON", 16, "latin1");
  out.fill(0x20, 20, 20 + textLength);
  text.copy(out, 20);
  out.writeUInt32LE(binLength, 20 + textLength);
  out.write("BIN\0", 24 + textLength, "latin1");
  out.set(bin, 28 + textLength);
  return new Uint8Array(out);
}

export function sampleGlb(models: SampleModel[], change?: Change, png: Uint8Array | null = sheetPng): Uint8Array {
  const chunks: Uint8Array[] = [];
  let length = 0;
  const bufferViews: Json[] = [];
  const accessors: Json[] = [];
  const view = (data: Uint8Array): number => {
    const padded = new Uint8Array(Math.ceil(data.length / 4) * 4);
    padded.set(data);
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.length });
    chunks.push(padded);
    length += padded.length;
    return bufferViews.length - 1;
  };
  const accessor = (data: Float32Array | Uint16Array, type: string, width: number, more: Json = {}): number => {
    accessors.push({ bufferView: view(new Uint8Array(data.buffer)), componentType: data instanceof Float32Array ? 5126 : 5123, count: data.length / width, type, ...more });
    return accessors.length - 1;
  };
  const materials = ["sheet", "sheet-cut"].map((name) => ({ name, pbrMetallicRoughness: png ? { baseColorTexture: { index: 0 } } : {} }));
  const meshes = models.map((m) => {
    const b = box(m);
    return {
      primitives: [
        {
          attributes: { POSITION: accessor(new Float32Array(b.positions), "VEC3", 3), NORMAL: accessor(new Float32Array(b.normals), "VEC3", 3), TEXCOORD_0: accessor(new Float32Array(b.uvs), "VEC2", 2), COLOR_0: accessor(new Uint16Array(b.colors), "VEC4", 4, { normalized: true }) },
          indices: accessor(new Uint16Array(b.indices), "SCALAR", 1),
          material: m.material === "sheet-cut" ? 1 : 0,
        },
      ],
    };
  });
  const nodes = models.map((m, i) => ({ name: m.name, mesh: i, translation: [i * 3, 0, 0], extras: { size: m.size, axis: m.axis ?? "x", nameDe: `${m.name} (de)`, nameEn: m.name, group: m.group ?? "timber", collider: "box", ...m.extras }, ...m.node }));
  const pictures = png ? { images: [{ mimeType: "image/png", bufferView: view(png) }], textures: [{ source: 0 }] } : {};
  const json: Json = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, ...pictures, accessors, bufferViews, buffers: [{ byteLength: length }] };
  const bin = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    bin.set(c, at);
    at += c.length;
  }
  change?.(json, bin);
  return pack(json, bin);
}

export const samples: SampleModel[] = [
  { name: "post.0", size: [0.14, 1.3, 0.14], axis: "y" },
  { name: "post.1", size: [0.16, 1.3, 0.16], axis: "y" },
  { name: "rail", size: [2.2, 0.1, 0.07] },
  { name: "plank", size: [2, 0.04, 0.2] },
  { name: "basket.0", size: [0.45, 0.3, 0.45], axis: "y", group: "goods" },
  { name: "basket.apples", size: [0.45, 0.32, 0.45], axis: "y", group: "goods" },
  { name: "wagon", size: [3, 1.5, 1.6], group: "goods" },
  { name: "nettle", size: [0.4, 0.6, 0.4], axis: "y", group: "plant", material: "sheet-cut" },
];

export const sampleModels = (): ModelLibrary => readModels(sampleGlb(samples), { strict: true });


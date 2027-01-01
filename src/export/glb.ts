// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Binary glTF 2.0 writer without dependencies.

import type { LayoutMesh, PartLibrary, PartMesh, Terrain } from "../core/types.ts";
import { prepareKit } from "../core/validate.ts";
import { asList, Batch, isPng, lookOf, mergeStructure, PartCache, structureName } from "./geometry.ts";
import type { Geometry, MaterialLooks, Structure } from "./geometry.ts";
import { bottomToTop, boxAround, heapsOf, runsOf, surfaceHeight } from "./order.ts";
import { encodePng } from "./png.ts";

export type GlbOptions = {
  library: PartLibrary | PartCache;
  /** Colours, roughness and textures by material name. Without it only vertex colours are used. */
  looks?: MaterialLooks;
  /**
   * "merged" (default): plain meshes, one per material. Works everywhere.
   * "instanced": every part once plus its positions with EXT_mesh_gpu_instancing. Much smaller, but
   * the program that reads the file must know this extension (three.js and Babylon.js do, Blender and
   * Shallot do not).
   */
  mode?: "merged" | "instanced";
  /** The ground the layouts were generated on. Needed on hills, to tell which see-through surface lies on top. */
  terrain?: Terrain;
};

type Json = Record<string, unknown>;

const FLOAT = 5126;
const USHORT = 5123;
const UINT = 5125;
const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;

class Writer {
  readonly json = {
    asset: { version: "2.0", generator: "scallion" } as Json,
    extensionsUsed: undefined as string[] | undefined,
    extensionsRequired: undefined as string[] | undefined,
    scene: 0,
    scenes: [{ nodes: [] as number[] }],
    nodes: [] as Json[],
    meshes: [] as Json[],
    materials: [] as Json[],
    textures: [] as Json[],
    images: [] as Json[],
    samplers: [] as Json[],
    accessors: [] as Json[],
    bufferViews: [] as Json[],
    buffers: [] as Json[],
  };
  private readonly chunks: Uint8Array[] = [];
  private length = 0;
  private readonly looks: MaterialLooks | undefined;
  private readonly materials = new Map<string, number>();
  private readonly textures = new Map<object, number>();

  constructor(looks: MaterialLooks | undefined) {
    this.looks = looks;
  }

  private view(data: Uint8Array, target?: number): number {
    const padding = (4 - (this.length % 4)) % 4;
    if (padding) this.chunks.push(new Uint8Array(padding));
    this.length += padding;
    this.json.bufferViews.push({ buffer: 0, byteOffset: this.length, byteLength: data.byteLength, target });
    this.chunks.push(data);
    this.length += data.byteLength;
    return this.json.bufferViews.length - 1;
  }

  accessor(data: Float32Array | Uint16Array | Uint32Array, type: "SCALAR" | "VEC2" | "VEC3" | "VEC4", more: { target?: number; bounds?: boolean; normalized?: boolean } = {}): number {
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type];
    const out: Json = {
      bufferView: this.view(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), more.target),
      componentType: data instanceof Float32Array ? FLOAT : data instanceof Uint16Array ? USHORT : UINT,
      count: data.length / width,
      type,
      normalized: more.normalized || undefined,
    };
    if (more.bounds) {
      const min = new Array<number>(width).fill(Infinity);
      const max = new Array<number>(width).fill(-Infinity);
      for (let i = 0; i < data.length; i++) {
        min[i % width] = Math.min(min[i % width], data[i]);
        max[i % width] = Math.max(max[i % width], data[i]);
      }
      out.min = min;
      out.max = max;
    }
    this.json.accessors.push(out);
    return this.json.accessors.length - 1;
  }

  private material(name: string, transparent: boolean): number {
    const key = `${name}|${transparent}`;
    const known = this.materials.get(key);
    if (known !== undefined) return known;
    const look = lookOf(this.looks, name);
    let texture: number | undefined;
    if (look.texture) {
      texture = this.textures.get(look.texture);
      if (texture === undefined) {
        this.json.samplers.push(look.smooth ? { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 } : { magFilter: 9728, minFilter: 9986, wrapS: 10497, wrapT: 10497 });
        this.json.images.push({ name, bufferView: this.view(isPng(look.texture) ? look.texture.png : encodePng(look.texture)), mimeType: "image/png" });
        this.json.textures.push({ sampler: this.json.samplers.length - 1, source: this.json.images.length - 1 });
        texture = this.json.textures.length - 1;
        this.textures.set(look.texture, texture);
      }
    }
    const opacity = look.opacity ?? 1;
    const cutoff = look.alphaCutoff;
    const color = look.texture ? [1, 1, 1] : (look.color ?? [1, 1, 1]);
    this.json.materials.push({
      name: transparent ? `${name} (soft edge)` : name,
      pbrMetallicRoughness: {
        baseColorFactor: [...color, opacity].map((v) => Math.max(0, Math.min(1, v))),
        baseColorTexture: texture === undefined ? undefined : { index: texture },
        metallicFactor: look.metallic ?? 0,
        roughnessFactor: look.roughness ?? 0.9,
      },
      alphaMode: transparent || opacity < 1 ? "BLEND" : cutoff !== undefined ? "MASK" : undefined,
      alphaCutoff: transparent || opacity < 1 ? undefined : cutoff,
      doubleSided: look.doubleSided || undefined,
    });
    this.materials.set(key, this.json.materials.length - 1);
    return this.json.materials.length - 1;
  }

  mesh(name: string, geometries: Geometry[]): number {
    const primitives = geometries.map((g) => {
      const colors = new Uint16Array(g.colors.length);
      for (let i = 0; i < colors.length; i++) colors[i] = Math.round(Math.max(0, Math.min(1, g.colors[i])) * 65535);
      const vertices = g.positions.length / 3;
      return {
        attributes: {
          POSITION: this.accessor(g.positions, "VEC3", { target: ARRAY_BUFFER, bounds: true }),
          NORMAL: this.accessor(g.normals, "VEC3", { target: ARRAY_BUFFER }),
          TEXCOORD_0: this.accessor(g.uvs, "VEC2", { target: ARRAY_BUFFER }),
          COLOR_0: this.accessor(colors, "VEC4", { target: ARRAY_BUFFER, normalized: true }),
        },
        indices: this.accessor(vertices < 65536 ? Uint16Array.from(g.indices) : g.indices, "SCALAR", { target: ELEMENT_ARRAY_BUFFER }),
        material: this.material(g.material, g.transparent),
      };
    });
    this.json.meshes.push({ name, primitives });
    return this.json.meshes.length - 1;
  }

  node(node: Json): number {
    this.json.nodes.push(node);
    return this.json.nodes.length - 1;
  }

  finish(): Uint8Array {
    if (this.length) this.json.buffers.push({ byteLength: this.length });
    // glTF does not allow empty lists.
    const json: Json = {};
    for (const [key, value] of Object.entries(this.json)) if (!Array.isArray(value) || value.length) json[key] = value;
    if (!this.json.scenes[0].nodes.length) json.scenes = [{}];
    const text = new TextEncoder().encode(JSON.stringify(json));
    const textLength = Math.ceil(text.length / 4) * 4;
    const binaryLength = Math.ceil(this.length / 4) * 4;
    const total = 12 + 8 + textLength + (binaryLength ? 8 + binaryLength : 0);
    const out = new Uint8Array(total);
    const view = new DataView(out.buffer);
    view.setUint32(0, 0x46546c67, true); // glTF
    view.setUint32(4, 2, true);
    view.setUint32(8, total, true);
    view.setUint32(12, textLength, true);
    view.setUint32(16, 0x4e4f534a, true); // JSON
    out.fill(0x20, 20, 20 + textLength);
    out.set(text, 20);
    if (binaryLength) {
      let at = 20 + textLength;
      view.setUint32(at, binaryLength, true);
      view.setUint32(at + 4, 0x004e4942, true); // BIN
      at += 8;
      for (const chunk of this.chunks) {
        out.set(chunk, at);
        at += chunk.length;
      }
    }
    return out;
  }
}

function partGeometry(mesh: PartMesh): Geometry {
  const n = mesh.positions.length / 3;
  const colors = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) colors[i * 4 + k] = mesh.colors[i * 3 + k];
    colors[i * 4 + 3] = 1;
  }
  return { material: mesh.material, transparent: false, positions: mesh.positions, normals: mesh.normals, uvs: mesh.uvs, colors, indices: mesh.indices };
}

type SeeThrough = { mesh: LayoutMesh; height: number; structure: number };

/**
 * See-through surfaces, in the order and the places where programs draw them from bottom to top.
 * Nothing in a file can demand an order, so this is arranged for what programs go by:
 * - Triangles of one primitive are drawn as they are listed.
 * - three.js draws by the age of the objects, and only primitives of one mesh are always made in
 *   their order. So where surfaces of several structures touch, they go into a mesh of their own.
 * - Shallot and others draw by the distance to the middle of the bounds. So surfaces that touch get the
 *   same bounds, by two vertices that no triangle uses; then the order in the file decides.
 */
function seeThrough(structures: readonly Structure[], looks: MaterialLooks | undefined, terrain: Terrain | undefined): { own: Geometry[][]; shared: Geometry[]; sharedBy: number[] } {
  const own: Geometry[][] = structures.map(() => []);
  const shared: Geometry[] = [];
  const sharedBy = new Set<number>();
  const list: SeeThrough[] = structures.flatMap(({ layout }, structure) => layout.meshes.filter((m) => m.indices.length && isSeeThrough(m, looks)).map((mesh) => ({ mesh, height: surfaceHeight(mesh, terrain), structure })));
  // Surfaces that look the same and lie at the same height may be drawn in any order.
  const kind = ({ mesh, height, structure }: SeeThrough): string => `${height} ${mesh.material} ${mesh.transparent} ${structures[structure].layout.kitHash} ${mesh.node}`;
  for (const heap of heapsOf(bottomToTop(list))) {
    const members = [...new Set(heap.map((s) => s.structure))];
    const mixed = new Set(heap.map(kind)).size > 1;
    const together = mixed && members.length > 1;
    const box = boxAround(heap.map((s) => s.mesh));
    for (const group of together ? [heap] : members.map((n) => heap.filter((s) => s.structure === n))) {
      const geometries = runsOf(group).map(({ material, transparent, surfaces }) => {
        const batch = new Batch(material, transparent);
        for (const { mesh } of surfaces) batch.addSurface(mesh);
        return batch.build();
      });
      const more = mixed && geometries.length > 1 ? geometries.map((g) => withBounds(g, box)) : geometries;
      (together ? shared : own[group[0].structure]).push(...more);
    }
    if (together) for (const n of members) sharedBy.add(n);
  }
  return { own, shared, sharedBy: [...sharedBy].sort((a, b) => a - b) };
}

const isSeeThrough = (mesh: LayoutMesh, looks: MaterialLooks | undefined): boolean => mesh.transparent || (lookOf(looks, mesh.material).opacity ?? 1) < 1;

/** The same triangles, with two unused vertices at the corners of the box if they do not fill it. */
function withBounds(g: Geometry, box: readonly number[]): Geometry {
  if (boxAround([g]).every((v, i) => v === box[i])) return g;
  const grow = (a: Float32Array, more: readonly number[]): Float32Array => {
    const out = new Float32Array(a.length + more.length);
    out.set(a);
    out.set(more, a.length);
    return out;
  };
  return { ...g, positions: grow(g.positions, box), normals: grow(g.normals, [0, 1, 0, 0, 1, 0]), uvs: grow(g.uvs, [0, 0, 0, 0]), colors: grow(g.colors, [0, 0, 0, 0, 0, 0, 0, 0]) };
}

/**
 * Writes one or more structures as a .glb file. Metres, Y up. Every structure is a node. See-through
 * surfaces of several structures that lie on each other are in a common node "surfaces".
 */
export function toGlb(structures: Structure | readonly Structure[], options: GlbOptions): Uint8Array {
  const cache = options.library instanceof PartCache ? options.library : new PartCache(options.library);
  const w = new Writer(options.looks);
  const partMeshes = new Map<PartMesh, number>();
  const all = asList(structures);
  const { own, shared, sharedBy } = seeThrough(all, options.looks, options.terrain);
  all.forEach((s, n) => {
    const { layout } = s;
    const name = structureName(s);
    const extras = { kit: layout.kit, kitVersion: layout.kitVersion, kitHash: layout.kitHash, seed: layout.seed, hash: layout.hash };
    if (options.mode !== "instanced") {
      const merged = [...mergeStructure(s, cache, { surfaces: (m) => !isSeeThrough(m, options.looks) }), ...own[n]];
      if (merged.length) w.json.scenes[0].nodes.push(w.node({ name, mesh: w.mesh(name, merged), extras }));
      return;
    }
    const kit = prepareKit(s.kit);
    const children: number[] = [];
    for (const part of layout.parts) {
      const mesh = cache.get(kit, part.part);
      let index = partMeshes.get(mesh);
      if (index === undefined) partMeshes.set(mesh, (index = w.mesh(part.part, [partGeometry(mesh)])));
      w.json.extensionsUsed = w.json.extensionsRequired = ["EXT_mesh_gpu_instancing"];
      children.push(
        w.node({
          name: part.part,
          mesh: index,
          extensions: {
            EXT_mesh_gpu_instancing: {
              attributes: {
                TRANSLATION: w.accessor(part.positions, "VEC3"),
                ROTATION: w.accessor(part.rotations, "VEC4"),
                SCALE: w.accessor(part.scales, "VEC3"),
                _COLOR_0: w.accessor(part.tints, "VEC3"),
              },
            },
          },
        }),
      );
    }
    layout.meshes.forEach((m, i) => {
      if (m.indices.length && !isSeeThrough(m, options.looks)) children.push(w.node({ name: `${m.material} ${i + 1}`, mesh: w.mesh(m.material, [m]) }));
    });
    if (own[n].length) children.push(w.node({ name: "surfaces", mesh: w.mesh("surfaces", own[n]) }));
    if (children.length) w.json.scenes[0].nodes.push(w.node({ name, children, extras }));
  });
  if (shared.length) w.json.scenes[0].nodes.push(w.node({ name: "surfaces", mesh: w.mesh("surfaces", shared), extras: { structures: sharedBy.map((n) => structureName(all[n])) } }));
  return w.finish();
}


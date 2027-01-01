// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Turns layouts into plain triangle data. Shared by all exports and engine adapters.

import { ScallionError } from "../core/check.ts";
import type { Kit, Layout, LayoutMesh, LayoutPart, PartLibrary, PartMesh, Terrain, Vec3 } from "../core/types.ts";
import { prepareKit } from "../core/validate.ts";
import type { PreparedKit } from "../core/validate.ts";
import { isSheet } from "../models/sheet.ts";
import type { PngImage } from "../models/sheet.ts";
import { bottomToTop, surfaceHeight } from "./order.ts";

/** One generated structure together with the kit it was made with. */
export type Structure = {
  layout: Layout;
  kit: Kit | PreparedKit;
  /** Name in the exported file. Default: name of the kit. */
  name?: string;
};

/** sRGB bytes, RGBA. The first row is v = 0. The texture repeats in both directions. */
export type TextureImage = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };

/** A texture as pixels, or as a .png file that is decoded where it is shown. */
export type Texture = TextureImage | PngImage;

export const isPng = (texture: Texture): texture is PngImage => "png" in texture;

/** How a material looks. Everything is optional; vertex colours are multiplied on top. */
export type MaterialLook = {
  /** Linear RGB, used where there is no `texture`, or none yet. Default white. */
  color?: readonly [number, number, number];
  /** 0 to 1. Default 0.9. */
  roughness?: number;
  /** 0 to 1. Default 0. */
  metallic?: number;
  doubleSided?: boolean;
  /** 0 to 1. Default 1. */
  opacity?: number;
  /** Replaces `color`. Drawn with hard pixels unless `smooth` is set. */
  texture?: Texture;
  smooth?: boolean;
  /** Leave out pixels with less opacity than this, 0 to 1. For leaves; the rest is drawn opaque. */
  alphaCutoff?: number;
};

/** Looks up a material by its name in the palette. */
export type MaterialLooks = ((name: string) => MaterialLook | undefined) | Readonly<Record<string, MaterialLook>>;

export function lookOf(looks: MaterialLooks | undefined, name: string): MaterialLook {
  if (typeof looks === "function") return looks(name) ?? {};
  return looks && Object.hasOwn(looks, name) ? looks[name] : {};
}

/** Triangles sharing one material. */
export type Geometry = {
  material: string;
  transparent: boolean;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  /** Linear RGBA. */
  colors: Float32Array;
  indices: Uint32Array;
};

/** Builds every part of a library once. Share one cache between exports, views and adapters. */
export class PartCache {
  readonly library: PartLibrary;
  private readonly byDefinition = new WeakMap<object, PartMesh>();
  // By content as well: a kit that is edited or loaded again has new objects, but mostly the same parts.
  private readonly byContent = new Map<string, PartMesh>();

  constructor(library: PartLibrary) {
    this.library = library;
  }

  /** With a kit from prepareKit() this is a plain lookup; raw kits are validated on every call. */
  get(kit: Kit | PreparedKit, part: string): PartMesh {
    const { parts } = prepareKit(kit).kit;
    if (!Object.hasOwn(parts, part)) {
      throw new ScallionError("wrong kit", [{ path: `parts.${part}`, message: "the kit has no such part, the layout was made with another kit" }]);
    }
    const def = parts[part];
    let mesh = this.byDefinition.get(def);
    if (mesh) return mesh;
    if (!this.library.has(def.mesh)) {
      throw new ScallionError("missing mesh", [{ path: `parts.${part}.mesh`, message: `the part library has no mesh "${def.mesh}"; if it is a model made in Blender, load models/models.glb first` }]);
    }
    const key = JSON.stringify([def.mesh, def.size, def.axis, def.material, def.options]);
    mesh = this.byContent.get(key);
    if (!mesh) {
      mesh = this.library.build(def);
      if (def.material && def.material !== mesh.material && !isSheet(mesh.material)) mesh = { ...mesh, material: def.material };
      this.byContent.set(key, mesh);
    }
    this.byDefinition.set(def, mesh);
    return mesh;
  }
}

type InstanceJob = { mesh: PartMesh; part: LayoutPart; index: number };
type SurfaceJob = { mesh: LayoutMesh; triangles: ArrayLike<number> | null; used: Uint32Array | null };

/** Collects pieces of one material and writes them into one geometry. */
export class Batch {
  readonly material: string;
  readonly transparent: boolean;
  private readonly instances: InstanceJob[] = [];
  private readonly surfaces: SurfaceJob[] = [];
  private vertices = 0;
  private indexCount = 0;

  constructor(material: string, transparent: boolean) {
    this.material = material;
    this.transparent = transparent;
  }

  addInstance(mesh: PartMesh, part: LayoutPart, index: number): void {
    this.instances.push({ mesh, part, index });
    this.vertices += mesh.positions.length / 3;
    this.indexCount += mesh.indices.length;
  }

  /** Adds a surface, or only some of its triangles given by their numbers. */
  addSurface(mesh: LayoutMesh, triangles: ArrayLike<number> | null = null): void {
    if (!triangles) {
      this.surfaces.push({ mesh, triangles, used: null });
      this.vertices += mesh.positions.length / 3;
      this.indexCount += mesh.indices.length;
      return;
    }
    const seen = new Set<number>();
    for (let i = 0; i < triangles.length; i++) for (let k = 0; k < 3; k++) seen.add(mesh.indices[triangles[i] * 3 + k]);
    this.surfaces.push({ mesh, triangles, used: Uint32Array.from(seen) });
    this.vertices += seen.size;
    this.indexCount += triangles.length * 3;
  }

  /** `origin` is subtracted from all positions. */
  build(origin: Vec3 = [0, 0, 0]): Geometry {
    const n = this.vertices;
    const out: Geometry = {
      material: this.material,
      transparent: this.transparent,
      positions: new Float32Array(n * 3),
      normals: new Float32Array(n * 3),
      uvs: new Float32Array(n * 2),
      colors: new Float32Array(n * 4),
      indices: new Uint32Array(this.indexCount),
    };
    let v = 0;
    let at = 0;
    for (const { mesh, part, index: i } of this.instances) {
      for (let k = 0; k < mesh.indices.length; k++) out.indices[at++] = mesh.indices[k] + v;
      const x = part.rotations[i * 4];
      const y = part.rotations[i * 4 + 1];
      const z = part.rotations[i * 4 + 2];
      const w = part.rotations[i * 4 + 3];
      const m = [
        1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
        2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
        2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
      ];
      const sx = part.scales[i * 3];
      const sy = part.scales[i * 3 + 1];
      const sz = part.scales[i * 3 + 2];
      const px = part.positions[i * 3] - origin[0];
      const py = part.positions[i * 3 + 1] - origin[1];
      const pz = part.positions[i * 3 + 2] - origin[2];
      const count = mesh.positions.length / 3;
      for (let k = 0; k < count; k++, v++) {
        const a = mesh.positions[k * 3] * sx;
        const b = mesh.positions[k * 3 + 1] * sy;
        const c = mesh.positions[k * 3 + 2] * sz;
        out.positions[v * 3] = px + m[0] * a + m[1] * b + m[2] * c;
        out.positions[v * 3 + 1] = py + m[3] * a + m[4] * b + m[5] * c;
        out.positions[v * 3 + 2] = pz + m[6] * a + m[7] * b + m[8] * c;
        // Normals need the inverse scale to stay perpendicular.
        const d = mesh.normals[k * 3] / sx;
        const e = mesh.normals[k * 3 + 1] / sy;
        const f = mesh.normals[k * 3 + 2] / sz;
        const l = Math.sqrt(d * d + e * e + f * f) || 1;
        out.normals[v * 3] = (m[0] * d + m[1] * e + m[2] * f) / l;
        out.normals[v * 3 + 1] = (m[3] * d + m[4] * e + m[5] * f) / l;
        out.normals[v * 3 + 2] = (m[6] * d + m[7] * e + m[8] * f) / l;
        out.uvs[v * 2] = mesh.uvs[k * 2];
        out.uvs[v * 2 + 1] = mesh.uvs[k * 2 + 1];
        for (let j = 0; j < 3; j++) out.colors[v * 4 + j] = mesh.colors[k * 3 + j] * part.tints[i * 3 + j];
        out.colors[v * 4 + 3] = 1;
      }
    }
    for (const { mesh, triangles, used } of this.surfaces) {
      const total = used ? used.length : mesh.positions.length / 3;
      const place = used ? new Map<number, number>() : null;
      for (let k = 0; k < total; k++) {
        const from = used ? used[k] : k;
        place?.set(from, v + k);
        for (let j = 0; j < 3; j++) {
          out.positions[(v + k) * 3 + j] = mesh.positions[from * 3 + j] - origin[j];
          out.normals[(v + k) * 3 + j] = mesh.normals[from * 3 + j];
        }
        for (let j = 0; j < 2; j++) out.uvs[(v + k) * 2 + j] = mesh.uvs[from * 2 + j];
        for (let j = 0; j < 4; j++) out.colors[(v + k) * 4 + j] = mesh.colors[from * 4 + j];
      }
      if (triangles) {
        for (let i = 0; i < triangles.length; i++) for (let k = 0; k < 3; k++) out.indices[at++] = place!.get(mesh.indices[triangles[i] * 3 + k])!;
      } else {
        for (let k = 0; k < mesh.indices.length; k++) out.indices[at++] = mesh.indices[k] + v;
      }
      v += total;
    }
    return out;
  }
}

/** One batch per material; see-through surfaces are kept apart from opaque ones. */
export class BatchSet {
  private readonly batches = new Map<string, Batch>();

  for(material: string, transparent = false): Batch {
    const key = `${material}|${transparent}`;
    let batch = this.batches.get(key);
    if (!batch) this.batches.set(key, (batch = new Batch(material, transparent)));
    return batch;
  }

  build(origin?: Vec3): Geometry[] {
    return [...this.batches.values()].map((b) => b.build(origin)).filter((g) => g.indices.length > 0);
  }
}

/** The surfaces of a layout from bottom to top. */
export const stackedSurfaces = (layout: Layout, terrain?: Terrain | null): { mesh: LayoutMesh; height: number }[] => bottomToTop(layout.meshes.map((mesh) => ({ mesh, height: surfaceHeight(mesh, terrain) })));

/**
 * All triangles of a structure in world coordinates, one geometry per material. Inside a geometry,
 * surfaces lie in the order in which they have to be drawn. `surfaces` leaves some of them out.
 */
export function mergeStructure({ layout, kit }: Structure, cache: PartCache, options: { terrain?: Terrain | null; surfaces?: (mesh: LayoutMesh) => boolean } = {}): Geometry[] {
  const ready = prepareKit(kit);
  const set = new BatchSet();
  for (const part of layout.parts) {
    const mesh = cache.get(ready, part.part);
    const batch = set.for(mesh.material);
    for (let i = 0; i < part.count; i++) batch.addInstance(mesh, part, i);
  }
  for (const { mesh } of stackedSurfaces(layout, options.terrain)) if (options.surfaces?.(mesh) ?? true) set.for(mesh.material, mesh.transparent).addSurface(mesh);
  return set.build();
}

export const asList = (structures: Structure | readonly Structure[]): readonly Structure[] => (Array.isArray(structures) ? structures : [structures as Structure]);

export const structureName = (s: Structure): string => s.name ?? prepareKit(s.kit).kit.name.en;

/** One linear colour channel to sRGB, 0 to 1. */
export function linearToSrgb(v: number): number {
  const c = Math.max(0, Math.min(1, v));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

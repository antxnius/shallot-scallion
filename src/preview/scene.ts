// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Puts structures together to lists of triangles, with a limit on how many there are.

import { ScallionError } from "../core/check.ts";
import type { Axis, Bounds, LayoutMesh, LayoutPart, PartLibrary, PartMesh, Terrain, Vec3 } from "../core/types.ts";
import { isPng, mergeStructure, PartCache } from "../export/geometry.ts";
import type { MaterialLook, Structure } from "../export/geometry.ts";
import { partLooks } from "../export/looks.ts";
import { bottomToTop, surfaceHeight } from "../export/order.ts";
import { isSheet } from "../models/index.ts";
import type { ModelLibrary } from "../models/index.ts";
import { createPartLibrary } from "../parts/index.ts";
import type { PartLook } from "../parts/index.ts";
import { unpackPng } from "./png.ts";
import { levelsOf, paintOf, read, texel } from "./textures.ts";
import type { Paint } from "./textures.ts";

/** With more triangles than this, the largest structures are drawn with boxes. */
export const MAX_TRIANGLES = 1_200_000;

/** "ground" and "soft" lie flat, "soft" has a soft edge. "earth" is the ground itself, if it is not level. */
export type Kind = "part" | "surface" | "ground" | "soft" | "earth";

export type Mesh = Pick<LayoutMesh, "positions" | "normals" | "uvs" | "colors" | "indices">;

export type Drawable = {
  mesh: Mesh;
  kind: Kind;
  paint: Paint;
  /** Place in the list of structures, or -1. */
  structure: number;
  /** Number of the first triangle among all. */
  first: number;
  triangles: number;
};

export type Scene = {
  /** Everything that hides what is behind it. */
  solid: Drawable[];
  /** Laid over the rest one after the other, from bottom to top. */
  flat: Drawable[];
  triangles: number;
  structures: readonly Structure[];
  ground: Terrain;
  /** Height of the ground if it is the same everywhere. */
  level: number | null;
};

export type SceneOptions = { models?: ModelLibrary | null; look?: PartLook; ground?: number | Terrain; focus?: number | null; maxTriangles?: number };

export const terrainOf = (ground: number | Terrain): Terrain => (typeof ground === "number" ? { height: () => ground } : ground);

/** How a surface is drawn, like in the editor. */
function kindOf(m: LayoutMesh): Kind {
  if (m.transparent) return "soft";
  // Upright surfaces are the cores of walls. Pulled forward, they would show through the stones.
  for (let i = 1; i < m.normals.length; i += 3) if (m.normals[i] <= 0.5) return "surface";
  return "ground";
}

function boxMesh([x, y, z]: Vec3, color: readonly number[], axis: Axis, material: string): PartMesh {
  const out = { positions: [] as number[], normals: [] as number[], colors: [] as number[], indices: [] as number[] };
  const size = [x, y, z];
  for (let k = 0; k < 3; k++) {
    for (const sign of [1, -1]) {
      const [a, b] = [(k + 1) % 3, (k + 2) % 3];
      const base = out.positions.length / 3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, y / 2, 0];
        p[k] += (sign * size[k]) / 2;
        p[a] += (i * size[a]) / 2;
        p[b] += (j * size[b]) / 2;
        out.positions.push(...p);
        out.normals.push(...[0, 1, 2].map((c) => (c === k ? sign : 0)));
        out.colors.push(...color);
      }
      out.indices.push(...(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => i + base));
    }
  }
  return {
    positions: Float32Array.from(out.positions),
    normals: Float32Array.from(out.normals),
    uvs: new Float32Array(48),
    colors: Float32Array.from(out.colors),
    indices: Uint32Array.from(out.indices),
    material,
    size: [x, y, z],
    axis,
    tolerance: [0.85, 1.15],
  };
}

/** Triangles of a box. */
const BOX = 12;
/** Material of boxes that have their colour in the vertices. */
const PLAIN = "";
const WHITE: Paint = { color: [1, 1, 1], levels: null, opacity: 1, cut: 0, sheet: false };

/** Average colour of everything visible of a mesh. */
function colorOf(mesh: PartMesh, paint: Paint): number[] {
  const sum = [0, 0, 0];
  let all = 0;
  // A few hundred triangles are enough.
  const step = Math.max(1, Math.floor(mesh.indices.length / 3 / 300)) * 3;
  for (let t = 0; t < mesh.indices.length; t += step) {
    const at = [mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2]];
    const middle = (from: Float32Array, width: number, k: number): number => (from[at[0] * width + k] + from[at[1] * width + k] + from[at[2] * width + k]) / 3;
    read(paint, middle(mesh.uvs, 2, 0), middle(mesh.uvs, 2, 1), 4);
    if (texel[3] < paint.cut) continue;
    for (let k = 0; k < 3; k++) sum[k] += texel[k] * middle(mesh.colors, 3, k);
    all++;
  }
  return sum.map((v) => (all ? v / all : 0.2));
}

/** Gives a box in the average colour for every part. */
class BoxCache extends PartCache {
  private readonly full: PartCache;
  private readonly paint: (material: string) => Paint;
  private readonly boxes = new Map<PartMesh, PartMesh>();

  constructor(full: PartCache, paint: (material: string) => Paint) {
    super(full.library);
    this.full = full;
    this.paint = paint;
  }

  override get(kit: Structure["kit"], part: string): PartMesh {
    const mesh = this.full.get(kit, part);
    let box = this.boxes.get(mesh);
    if (!box) this.boxes.set(mesh, (box = boxMesh(mesh.size, colorOf(mesh, this.paint(mesh.material)), mesh.axis, PLAIN)));
    return box;
  }
}

const trianglesOf = (s: Structure, cache: PartCache): number => {
  let sum = 0;
  for (const p of s.layout.parts) sum += (cache.get(s.kit, p.part).indices.length / 3) * p.count;
  for (const m of s.layout.meshes) sum += m.indices.length / 3;
  return sum;
};

export function boundsOf(structures: readonly Structure[]): Bounds | null {
  const all: Bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const { layout } of structures) {
    for (let k = 0; layout.bounds && k < 3; k++) {
      all.min[k] = Math.min(all.min[k], layout.bounds.min[k]);
      all.max[k] = Math.max(all.max[k], layout.bounds.max[k]);
    }
  }
  return all.max[0] >= all.min[0] ? all : null;
}

/** Uneven ground as a mesh: lines every metre where something stands, further apart the further away. */
function earth(ground: Terrain, { min, max }: Bounds): Mesh {
  const lines = (from: number, to: number): number[] => {
    const inner = Math.max(1, (to - from + 12) / 160);
    const out: number[] = [];
    for (let v = from - 6; v < to + 6 + inner; v += inner) out.push(v);
    for (let step = inner, far = 0; far < 150; ) {
      step *= 1.25;
      far += step;
      out.unshift(out[0] - step);
      out.push(out[out.length - 1] + step);
    }
    return out;
  };
  const [xs, zs] = [lines(min[0], max[0]), lines(min[2], max[2])];
  const count = xs.length * zs.length;
  const mesh: Mesh = { positions: new Float32Array(count * 3), normals: new Float32Array(count * 3), uvs: new Float32Array(count * 2), colors: new Float32Array(count * 4).fill(1), indices: new Uint32Array((xs.length - 1) * (zs.length - 1) * 6) };
  let at = 0;
  zs.forEach((z, j) => {
    xs.forEach((x, i) => {
      const v = (j * xs.length + i) * 3;
      const [dx, dz] = [ground.height(x + 0.5, z) - ground.height(x - 0.5, z), ground.height(x, z + 0.5) - ground.height(x, z - 0.5)];
      const l = Math.sqrt(dx * dx + dz * dz + 1);
      mesh.positions.set([x, ground.height(x, z), z], v);
      mesh.normals.set([-dx / l, 1 / l, -dz / l], v);
      if (!i || !j) return;
      const c = j * xs.length + i;
      const a = c - xs.length;
      mesh.indices.set([a - 1, c - 1, c, a - 1, c, a], at);
      at += 6;
    });
  });
  return mesh;
}

/** What could not be drawn as it is goes to `notes`. */
export function buildScene(structures: readonly Structure[], options: SceneOptions, notes: string[]): Scene {
  const { models = null, look, ground = 0, focus = null, maxTriangles = MAX_TRIANGLES } = options;
  const terrain = terrainOf(ground);
  const looks = partLooks({ models });
  const paints = new Map<string, Paint>([[PLAIN, WHITE]]);
  let sheet: Paint["levels"] | undefined;
  const paint = (name: string): Paint => {
    let p = paints.get(name);
    if (p) return p;
    const found: MaterialLook | undefined = looks(name);
    const texture = found?.texture;
    let levels: Paint["levels"] = null;
    if (texture && !isPng(texture)) levels = levelsOf(texture);
    else if (texture) {
      if (sheet === undefined) {
        try {
          sheet = levelsOf(unpackPng(texture.png));
        } catch (e) {
          sheet = null;
          notes.push(`the models are drawn in one plain colour: ${(e as Error).message}`);
        }
      }
      levels = sheet;
    }
    p = paintOf(found, levels, isSheet(name));
    // Without opacity in the picture nothing can be cut out.
    if (!levels) p.cut = 0;
    paints.set(name, p);
    return p;
  };

  const library = createPartLibrary({ models, look });
  const missing = new Set<string>();
  const safe: PartLibrary = {
    has: () => true,
    build(def) {
      if (library.has(def.mesh)) return library.build(def);
      if (!missing.has(def.mesh)) notes.push(`there is no mesh "${def.mesh}", a box is drawn instead; models made in Blender need the file with them`);
      missing.add(def.mesh);
      return boxMesh(def.size, [0.8, 0.8, 0.8], def.axis ?? "x", "wood");
    },
  };
  const full = new PartCache(safe);
  const coarse = new BoxCache(full, paint);

  const uses = new Map<LayoutPart, number>();
  for (const { layout } of structures) for (const part of layout.parts) uses.set(part, (uses.get(part) ?? 0) + 1);
  const counts = structures.map((s) => trianglesOf(s, full));
  let total = counts.reduce((a, b) => a + b, 0);
  const boxed = new Set<number>();
  const said = notes.length;
  const order = counts.map((_, i) => i).sort((a, b) => Number(a === focus) - Number(b === focus) || counts[b] - counts[a]);
  for (const i of order) {
    if (total <= maxTriangles) break;
    const now = trianglesOf(structures[i], coarse);
    if (now >= counts[i]) continue;
    total += now - counts[i];
    counts[i] = now;
    boxed.add(i);
  }
  if (boxed.size) notes.push(`there is too much to draw it all in detail, so ${boxed.size === 1 ? "1 structure is" : `${boxed.size} structures are`} drawn with plain boxes`);
  // Grass and stones go before walls and roofs.
  const left = new Set<LayoutPart>();
  if (total > maxTriangles) {
    const before = total;
    const parts = order.filter((i) => i !== focus).flatMap((i) => structures[i].layout.parts.map((part) => ({ part, count: part.count * (boxed.has(i) ? BOX : full.get(structures[i].kit, part.part).indices.length / 3), size: Math.max(...part.size) })));
    for (const { part, count } of parts.sort((a, b) => a.size - b.size)) {
      if (total <= maxTriangles) break;
      // The same layout may be drawn for several structures.
      if (left.has(part)) continue;
      left.add(part);
      total -= count * uses.get(part)!;
    }
    if (total < before) notes.push("there is still too much to draw it all, so the smallest parts are left out");
  }
  const gone = new Set<number>();
  if (total > maxTriangles && focus !== null) {
    counts.forEach((_, i) => i !== focus && gone.add(i));
    total = trianglesOf(structures[focus], full);
    if (total <= maxTriangles) boxed.delete(focus);
    else total = counts[focus];
    notes.length = said;
    notes.push("there is far too much to draw it all, so only the structure to look at is drawn");
  }
  if (total > maxTriangles) {
    throw new ScallionError("no picture", [{ path: "structures", message: `even in the plainest way there are ${total} triangles, at most ${maxTriangles} can be drawn${focus === null && structures.length > 1 ? "; focus on one structure or draw fewer at once" : ""}`, code: "too-large" }]);
  }

  const scene: Scene = { solid: [], flat: [], triangles: 0, structures, ground: terrain, level: typeof ground === "number" ? ground : null };
  const put = (to: Drawable[], mesh: Mesh, kind: Kind, p: Paint, structure: number): void => {
    const triangles = mesh.indices.length / 3;
    if (!triangles) return;
    to.push({ mesh, kind, paint: p, structure, first: scene.triangles, triangles });
    scene.triangles += triangles;
  };
  const flat: { mesh: LayoutMesh; kind: Kind; height: number; structure: number }[] = [];
  structures.forEach((s, i) => {
    if (gone.has(i)) return;
    const parts: Structure = { ...s, layout: { ...s.layout, parts: s.layout.parts.filter((p) => !left.has(p)), meshes: [] } };
    for (const g of mergeStructure(parts, boxed.has(i) ? coarse : full)) put(scene.solid, g, "part", paint(g.material), i);
    for (const mesh of s.layout.meshes) {
      const kind = kindOf(mesh);
      if (kind === "surface" && paint(mesh.material).opacity >= 1) put(scene.solid, mesh, kind, paint(mesh.material), i);
      else flat.push({ mesh, kind, height: surfaceHeight(mesh, terrain), structure: i });
    }
  });
  if (scene.level === null) put(scene.solid, earth(terrain, boundsOf(structures) ?? { min: [0, 0, 0], max: [0, 0, 0] }), "earth", WHITE, -1);
  for (const f of bottomToTop(flat)) put(scene.flat, f.mesh, f.kind, paint(f.mesh.material), f.structure);
  return scene;
}

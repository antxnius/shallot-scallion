// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Layout, Vec3 } from "./types.ts";
import { prepareKit } from "./validate.ts";
import type { PreparedKit } from "./validate.ts";
import { qconj, qrot } from "./vec.ts";
import type { Quat } from "./vec.ts";

export type Ray = { origin: Vec3; direction: Vec3; maxDistance?: number };

export type Hit = {
  kind: "part" | "mesh";
  /** Name in kit.parts, or the material of a surface. */
  name: string;
  /** Position in layout.parts or layout.meshes. */
  group: number;
  /** Instance within the part, or triangle within the mesh. */
  index: number;
  /** Id of the kit node. */
  node: string;
  distance: number;
  point: Vec3;
};

/** Distance along the ray to a box around the origin with these half sizes, or Infinity. */
function rayBox(o: Vec3, d: Vec3, half: Vec3): number {
  let near = 0;
  let far = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) {
      if (Math.abs(o[i]) > half[i]) return Infinity;
      continue;
    }
    const a = (-half[i] - o[i]) / d[i];
    const b = (half[i] - o[i]) / d[i];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return Infinity;
  }
  return near;
}

function rayTriangle(o: Vec3, d: Vec3, p: Float32Array, a: number, b: number, c: number): number {
  const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
  const e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
  const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(det) < 1e-12) return Infinity;
  const s = [o[0] - p[a], o[1] - p[a + 1], o[2] - p[a + 2]];
  const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
  if (u < 0 || u > 1) return Infinity;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
  if (v < 0 || u + v > 1) return Infinity;
  const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
  return t >= 0 ? t : Infinity;
}

/**
 * The first part or surface a ray hits, or null. Parts are tested by their box, not their mesh.
 * The direction does not have to be normalised.
 */
export function pickPart(layout: Layout, ray: Ray): Hit | null {
  const { origin: o } = ray;
  const l = Math.sqrt(ray.direction[0] * ray.direction[0] + ray.direction[1] * ray.direction[1] + ray.direction[2] * ray.direction[2]);
  if (!(l > 0) || !layout.bounds) return null;
  const d: Vec3 = [ray.direction[0] / l, ray.direction[1] / l, ray.direction[2] / l];
  const { min, max } = layout.bounds;
  const middle: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const half: Vec3 = [(max[0] - min[0]) / 2 + 0.01, (max[1] - min[1]) / 2 + 0.01, (max[2] - min[2]) / 2 + 0.01];
  let best = ray.maxDistance ?? Infinity;
  if (rayBox([o[0] - middle[0], o[1] - middle[1], o[2] - middle[2]], d, half) > best) return null;
  let hit: Omit<Hit, "distance" | "point"> | null = null;

  layout.parts.forEach((part, group) => {
    const { positions: p, rotations: r, scales: s, size } = part;
    for (let i = 0; i < part.count; i++) {
      const inverse = qconj([r[i * 4], r[i * 4 + 1], r[i * 4 + 2], r[i * 4 + 3]] as Quat);
      const h: Vec3 = [(size[0] * s[i * 3]) / 2, (size[1] * s[i * 3 + 1]) / 2, (size[2] * s[i * 3 + 2]) / 2];
      const a = qrot(inverse, o[0] - p[i * 3], o[1] - p[i * 3 + 1], o[2] - p[i * 3 + 2]);
      const t = rayBox([a[0], a[1] - h[1], a[2]], qrot(inverse, d[0], d[1], d[2]), h);
      if (t < best) {
        best = t;
        hit = { kind: "part", name: part.part, group, index: i, node: layout.nodes[part.nodes[i]] };
      }
    }
  });
  layout.meshes.forEach((mesh, group) => {
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const t = rayTriangle(o, d, mesh.positions, mesh.indices[i] * 3, mesh.indices[i + 1] * 3, mesh.indices[i + 2] * 3);
      if (t < best) {
        best = t;
        hit = { kind: "mesh", name: mesh.material, group, index: i / 3, node: layout.nodes[mesh.node] };
      }
    }
  });
  if (!hit) return null;
  return { ...(hit as Omit<Hit, "distance" | "point">), distance: best, point: [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best] };
}

export type Cost = {
  /** Number of pieces per part. */
  parts: Record<string, number>;
  /** Square metres per surface material. */
  surfaces: Record<string, number>;
  /** Sum of all `cost` entries of parts and surfaces. Round up before charging a player. */
  resources: Record<string, number>;
};

export const emptyCost = (): Cost => ({ parts: {}, surfaces: {}, resources: {} });

export function addCost(sum: Cost, more: Cost): Cost {
  for (const group of ["parts", "surfaces", "resources"] as const) {
    for (const key of Object.keys(more[group])) sum[group][key] = roundCost((sum[group][key] ?? 0) + more[group][key]);
  }
  return sum;
}

function roundCost(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/**
 * What a layout is made of. With the kit, the costs of parts and surfaces are added up too.
 */
export function cost(layout: Layout, kit?: Kit | PreparedKit): Cost {
  const out = emptyCost();
  const ready = kit ? prepareKit(kit) : null;
  const add = (table: Record<string, number> | undefined, factor: number): void => {
    for (const key of Object.keys(table ?? {})) out.resources[key] = (out.resources[key] ?? 0) + table![key] * factor;
  };
  for (const p of layout.parts) {
    out.parts[p.part] = p.count;
    add(ready?.kit.parts[p.part]?.cost, p.count);
  }
  const nodes = ready ? [...ready.nodeIndex.keys()] : [];
  for (const m of layout.meshes) {
    out.surfaces[m.material] = (out.surfaces[m.material] ?? 0) + m.area;
    const node = nodes[m.node];
    if (node?.type === "strip" || node?.type === "fill") add(node.cost, m.area);
    else if (node?.type === "roof") add(node.surface?.cost, m.area);
    else if (node?.type === "road") add([node.pavement, node.kerb, ...node.surfaces, ...(node.line ? [node.line] : [])].find((s) => s.material === m.material)?.cost, m.area);
  }
  for (const table of [out.surfaces, out.resources]) for (const key of Object.keys(table)) table[key] = roundCost(table[key]);
  return out;
}

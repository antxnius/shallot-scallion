// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Finds structures that hang in the air. Pure maths: it needs no picture and no Node.

import type { Layout, Terrain, Vec3 } from "../core/types.ts";
import { qrot } from "../core/vec.ts";
import type { Quat } from "../core/vec.ts";

export type FloatingInput = { layout: Layout; number?: number; name?: string };

export type Floating = {
  /** Place in the list, starting with 1, unless the structure brings its own number. */
  number: number;
  name: string;
  /** Distance from its lowest place to the ground below, in metres, rounded to 1 cm. */
  metres: number;
};

export type FloatingOptions = {
  /** Height of the ground, or hills. Default 0. */
  ground?: number | Terrain;
  /** Gaps up to this many metres do not count. Default 0.06: paths and floors lie a little above the ground. */
  tolerance?: number;
};

/** A box or a triangle: its corners, and the directions in which it can be told apart from others. */
type Solid = { points: Vec3[]; normals: Vec3[]; edges: Vec3[]; min: Vec3; max: Vec3 };

/** Edge of the squares that nearby pieces are looked up in, in metres. */
const CELL = 2;
/** After this much work, about two seconds, structures that are near each other are taken to touch: better silent than wrong. */
const MAX_WORK = 6_000_000;
/** Work for one piece; two are compared for 1. */
const PIECE = 4;

/** A roof often ends a little beside the walls it covers. Its eaves reach below their top, so nobody sees the gap. */
const UNDER_EAVES = 0.35;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function solid(points: Vec3[], normals: Vec3[], edges: Vec3[]): Solid {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let k = 0; k < 3; k++) {
      if (p[k] < min[k]) min[k] = p[k];
      if (p[k] > max[k]) max[k] = p[k];
    }
  }
  return { points, normals, edges, min, max };
}

function* piecesOf({ parts, meshes }: Layout): Generator<Solid> {
  for (const { count, positions: p, rotations: r, scales: s, size } of parts) {
    for (let i = 0; i < count; i++) {
      const q = [r[i * 4], r[i * 4 + 1], r[i * 4 + 2], r[i * 4 + 3]] as Quat;
      const axes: Vec3[] = [qrot(q, 1, 0, 0), qrot(q, 0, 1, 0), qrot(q, 0, 0, 1)];
      const half = [(size[0] * s[i * 3]) / 2, size[1] * s[i * 3 + 1], (size[2] * s[i * 3 + 2]) / 2];
      const points: Vec3[] = [];
      for (let c = 0; c < 8; c++) {
        // The origin is at the bottom centre.
        const [x, y, z] = [c & 1 ? half[0] : -half[0], c & 2 ? half[1] : 0, c & 4 ? half[2] : -half[2]];
        points.push([0, 1, 2].map((k) => p[i * 3 + k] + axes[0][k] * x + axes[1][k] * y + axes[2][k] * z) as Vec3);
      }
      yield solid(points, axes, axes);
    }
  }
  for (const { positions: p, indices } of meshes) {
    for (let t = 0; t < indices.length; t += 3) {
      const points = [0, 1, 2].map((k) => [p[indices[t + k] * 3], p[indices[t + k] * 3 + 1], p[indices[t + k] * 3 + 2]] as Vec3);
      const edges = [sub(points[1], points[0]), sub(points[2], points[1]), sub(points[0], points[2])];
      yield solid(points, [cross(edges[0], edges[1])], edges);
    }
  }
}

const apart = (a: Solid, b: Solid, gap: number): boolean => [0, 1, 2].some((k) => a.min[k] > b.max[k] + gap || b.min[k] > a.max[k] + gap);

/** Whether two solids are no further apart than `gap`: no plane between them leaves more room. */
function touch(a: Solid, b: Solid, gap: number): boolean {
  if (apart(a, b, gap)) return false;
  const split = (axis: Vec3): boolean => {
    const l = Math.sqrt(axis[0] * axis[0] + axis[1] * axis[1] + axis[2] * axis[2]);
    // Parallel edges give no direction.
    if (l < 1e-6) return false;
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of a.points) {
      const v = (p[0] * axis[0] + p[1] * axis[1] + p[2] * axis[2]) / l;
      if (v < a0) a0 = v;
      if (v > a1) a1 = v;
    }
    for (const p of b.points) {
      const v = (p[0] * axis[0] + p[1] * axis[1] + p[2] * axis[2]) / l;
      if (v < b0) b0 = v;
      if (v > b1) b1 = v;
    }
    return a0 > b1 + gap || b0 > a1 + gap;
  };
  if (a.normals.some(split) || b.normals.some(split)) return false;
  return !a.edges.some((e) => b.edges.some((f) => split(cross(e, f))));
}

/** Whether any piece of one structure touches one of the other, which is already held. */
function meet(a: Layout, b: Layout, tolerance: number, budget: { left: number }): boolean {
  const [x, y] = [a.bounds!, b.bounds!];
  const covers = x.max[1] > y.max[1] && x.min[1] < y.max[1];
  const gap = covers ? Math.max(tolerance, UNDER_EAVES) : tolerance;
  for (let k = 0; k < 3; k++) if (x.min[k] > y.max[k] + gap || y.min[k] > x.max[k] + gap) return false;
  // Only what lies where both structures are can touch.
  const both: Solid = solid([[0, 1, 2].map((k) => Math.max(x.min[k], y.min[k]) - gap) as Vec3, [0, 1, 2].map((k) => Math.min(x.max[k], y.max[k]) + gap) as Vec3], [], []);
  // Large pieces would fill very many squares.
  const size = Math.max(CELL, (both.max[0] - both.min[0]) / 64, (both.max[2] - both.min[2]) / 64);
  const range = (s: Solid, k: number): [number, number] => [Math.floor((Math.max(s.min[k], both.min[k]) - gap) / size), Math.floor((Math.min(s.max[k], both.max[k]) + gap) / size)];
  const cells = new Map<string, Solid[]>();
  for (const s of piecesOf(a)) {
    if ((budget.left -= PIECE) < 0) return true;
    if (apart(s, both, 0)) continue;
    const [[x0, x1], [z0, z1]] = [range(s, 0), range(s, 2)];
    for (let i = x0; i <= x1; i++) {
      for (let j = z0; j <= z1; j++) {
        if (--budget.left < 0) return true;
        const key = `${i} ${j}`;
        const list = cells.get(key);
        if (list) list.push(s);
        else cells.set(key, [s]);
      }
    }
  }
  for (const s of piecesOf(b)) {
    if ((budget.left -= PIECE) < 0) return true;
    if (apart(s, both, 0)) continue;
    const [[x0, x1], [z0, z1]] = [range(s, 0), range(s, 2)];
    for (let i = x0; i <= x1; i++) {
      for (let j = z0; j <= z1; j++) {
        for (const other of cells.get(`${i} ${j}`) ?? []) {
          if (--budget.left < 0 || touch(s, other, gap)) return true;
        }
      }
    }
  }
  return false;
}

/** Smallest distance to the ground; below it, it is negative. */
function above(layout: Layout, ground: Terrain | number): number {
  if (typeof ground === "number") return layout.bounds!.min[1] - ground;
  let low = Infinity;
  for (const { points } of piecesOf(layout)) {
    const middle: Vec3 = [0, 0, 0];
    for (const p of points) {
      low = Math.min(low, p[1] - ground.height(p[0], p[2]));
      for (let k = 0; k < 3; k++) middle[k] += p[k] / points.length;
    }
    // A hilltop may reach a long piece between its ends.
    low = Math.min(low, Math.min(...points.map((p) => p[1])) - ground.height(middle[0], middle[2]));
  }
  return low;
}

/**
 * Structures that neither reach the ground nor touch another one that does, directly or over others.
 * The given layouts are not changed. Structures without any parts are left out.
 */
export function findFloating(structures: readonly FloatingInput[], { ground = 0, tolerance = 0.06 }: FloatingOptions = {}): Floating[] {
  const heights = structures.map(({ layout }) => (layout.bounds ? above(layout, ground) : -Infinity));
  const budget = { left: MAX_WORK };
  const held: number[] = [];
  let open: number[] = [];
  heights.forEach((h, i) => {
    if (h > tolerance) open.push(i);
    else if (structures[i].layout.bounds) held.push(i);
  });
  // Whatever is held holds others in turn.
  for (let next = 0; next < held.length && open.length; next++) {
    const { layout } = structures[held[next]];
    open = open.filter((i) => {
      if (!meet(structures[i].layout, layout, tolerance, budget)) return true;
      held.push(i);
      return false;
    });
  }
  return open.map((i) => ({ number: structures[i].number ?? i + 1, name: structures[i].name ?? structures[i].layout.kit, metres: Math.round(heights[i] * 100) / 100 }));
}

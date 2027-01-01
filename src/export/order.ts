// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Which surface lies on top: the one that is higher above the ground, and at equal height the later
// one. Opaque surfaces get this from their depth. See-through ones write no depth, so whoever draws
// them has to draw from bottom to top. The editor, the exports and the adapters all use this rule.

import type { LayoutMesh, Terrain } from "../core/types.ts";

/**
 * Height of a surface above the ground in whole millimetres, the average of its vertices. Without a
 * terrain the ground is at 0. On hills the terrain is needed, or the hill counts as height.
 */
export function surfaceHeight(mesh: Pick<LayoutMesh, "positions" | "normals">, terrain?: Terrain | null): number {
  const { positions: p, normals } = mesh;
  // The sides of thick surfaces do not count. If nothing faces up, everything does.
  for (const least of [0.5, -Infinity]) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < p.length; i += 3) {
      if (!(normals[i + 1] > least)) continue;
      sum += terrain ? p[i + 1] - terrain.height(p[i], p[i + 2]) : p[i + 1];
      count++;
    }
    if (count) return Math.round((sum / count) * 1000);
  }
  return 0;
}

/** Sort surfaces from bottom to top. They have to come in the order of their structures; at equal height it stays. */
export function bottomToTop<T extends { height: number }>(surfaces: readonly T[]): T[] {
  return [...surfaces].sort((a, b) => a.height - b.height);
}

/** Surfaces drawn in one call, from bottom to top. */
export type Run<T> = { material: string; transparent: boolean; surfaces: T[] };

type Drawn = { mesh: LayoutMesh; height: number };

/** Join neighbours of the same material. The surfaces have to be sorted from bottom to top. */
export function runsOf<T extends Drawn>(sorted: readonly T[]): Run<T>[] {
  const runs: Run<T>[] = [];
  for (const s of sorted) {
    const { material, transparent } = s.mesh;
    const last = runs.at(-1);
    if (last && last.material === material && last.transparent === transparent) last.surfaces.push(s);
    else runs.push({ material, transparent, surfaces: [s] });
  }
  return runs;
}

/** Smallest box around surfaces: lowest corner, then highest. */
export function boxAround(meshes: Iterable<Pick<LayoutMesh, "positions">>): [number, number, number, number, number, number] {
  const box: [number, number, number, number, number, number] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const { positions: p } of meshes) {
    for (let i = 0; i < p.length; i++) {
      const k = i % 3;
      if (p[i] < box[k]) box[k] = p[i];
      if (p[i] > box[k + 3]) box[k + 3] = p[i];
    }
  }
  return box;
}

/** Groups of surfaces that touch each other, seen from above, also across others. Keeps the order inside a group. */
export function heapsOf<T extends Drawn>(surfaces: readonly T[]): T[][] {
  const boxes = surfaces.map((s) => boxAround([s.mesh]));
  const parent = surfaces.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  let near: number[] = [];
  for (const i of surfaces.map((_, k) => k).sort((a, b) => boxes[a][0] - boxes[b][0])) {
    near = near.filter((k) => boxes[k][3] >= boxes[i][0]);
    for (const k of near) if (boxes[k][2] <= boxes[i][5] && boxes[k][5] >= boxes[i][2]) parent[root(k)] = root(i);
    near.push(i);
  }
  const heaps = new Map<number, T[]>();
  surfaces.forEach((s, i) => {
    const heap = heaps.get(root(i));
    if (heap) heap.push(s);
    else heaps.set(root(i), [s]);
  });
  return [...heaps.values()];
}

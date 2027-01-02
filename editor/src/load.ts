// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// How much the page has to draw and keep in memory.

import type { Layout, LayoutMesh } from "../../src/index.ts";

export type Load = { pieces: number; triangles: number; vertices: number; draws: number };

/**
 * No more structures are built once one of these is reached, so that a strange file cannot exhaust
 * the graphics card. A link of a few thousand characters can ask for a hundred times as much.
 */
export const MAX_LOAD: Readonly<Load> = { pieces: 600_000, triangles: 14_000_000, vertices: 6_000_000, draws: 200_000 };

const KEYS = Object.keys(MAX_LOAD) as (keyof Load)[];

export const noLoad = (): Load => ({ pieces: 0, triangles: 0, vertices: 0, draws: 0 });

/** A surface that lies on the ground, and not a wall or a roof. */
export function isLying(m: LayoutMesh): boolean {
  for (let i = 1; i < m.normals.length; i += 3) if (m.normals[i] <= 0.5) return false;
  return true;
}

/**
 * Walls and roofs of the same material are drawn together (see Surfaces in scenery.ts), so a house
 * with a hundred of them counts each material once. Surfaces that lie on each other or can be seen
 * through keep their order and may each need a call of their own.
 */
export function loadOf(layout: Layout, triangles: number): Load {
  const together = new Set<string>();
  let single = 0;
  for (const m of layout.meshes) {
    if (m.transparent || isLying(m)) single++;
    else together.add(m.material);
  }
  return { pieces: layout.stats.instances, triangles, vertices: layout.stats.vertices, draws: layout.parts.length + together.size + single };
}

/** Add a structure to the sum, or take it out with sign -1. */
export function addLoad(sum: Load, one: Load, sign: 1 | -1 = 1): void {
  for (const key of KEYS) sum[key] += sign * one[key];
}

export function isFull(sum: Load): boolean {
  return KEYS.some((key) => sum[key] >= MAX_LOAD[key]);
}

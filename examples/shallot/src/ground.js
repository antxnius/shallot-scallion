// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// A rolling field. Structures, ground mesh and collision all use the same height function.

import { dmath, mix, random01 } from "../../../src/index.ts";

/** Half the edge of the field in metres. */
export const HALF = 64;
const STEP = 1;

// Own sine: in multiplayer every computer has to get exactly the same ground, and Math.sin may differ.
/** @type {import("../../../src/index.ts").Terrain} */
export const terrain = {
  height: (x, z) => 0.9 * dmath.sin(x * 0.07) * dmath.cos(z * 0.06) + 0.35 * dmath.sin(x * 0.19 + z * 0.13),
};

export function groundMesh() {
  const n = (HALF * 2) / STEP + 1;
  const heights = new Float32Array(n * n);
  const vertices = new Float32Array(n * n * 8);
  const color = new Float32Array(n * n * 4);
  /** @type {number[]} */
  const indices = [];
  let low = Infinity;
  let high = -Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const at = j * n + i;
      const x = i * STEP - HALF;
      const z = j * STEP - HALF;
      const y = terrain.height(x, z);
      heights[at] = y;
      low = Math.min(low, y);
      high = Math.max(high, y);
      const dx = (terrain.height(x + 0.5, z) - terrain.height(x - 0.5, z)) / 1;
      const dz = (terrain.height(x, z + 0.5) - terrain.height(x, z - 0.5)) / 1;
      const l = Math.sqrt(dx * dx + 1 + dz * dz);
      // position, u, normal, v
      vertices.set([x, y, z, 0, -dx / l, 1 / l, -dz / l, 0], at * 8);
      const patch = dmath.sin(x * 0.31 + 2 * dmath.sin(z * 0.17)) * dmath.sin(z * 0.23 + 2 * dmath.sin(x * 0.13));
      const shade = 0.82 + 0.1 * patch + 0.14 * random01(mix(5, i), j);
      color.set([0.12 * shade, 0.2 * shade, 0.05 * shade, 1], at * 4);
      if (i + 1 < n && j + 1 < n) indices.push(at, at + n, at + 1, at + 1, at + n, at + n + 1);
    }
  }
  return { n, step: STEP, heights, low, high, mesh: { name: "ground", vertices, color, indices: new Uint32Array(indices) } };
}

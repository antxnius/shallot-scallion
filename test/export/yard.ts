// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { generate, prepareKit } from "../../src/core/index.ts";
import type { Params, Shape, Terrain } from "../../src/core/index.ts";
import type { Structure } from "../../src/export/index.ts";
import { builtinKit } from "../../src/kits/index.ts";

/**
 * The part of a farm where a fault was found: the meadow comes after the path and lies 12 mm above
 * the ground, the path 20 and 30 mm. So the path has to stay visible.
 */
export const yardItems: { kit: string; shape: Shape; params: Params; seed: number }[] = [
  { kit: "dirt-path", seed: 7, params: { width: 1.4, grass: 0, stones: 0 }, shape: { type: "line", smooth: true, points: [[0, 0, 0.55], [0.05, 0, 2], [0.35, 0, 4], [0.25, 0, 6], [0, 0, 8]] } },
  { kit: "meadow", seed: 126, params: { grass: 0, flowers: 0, bushes: 0 }, shape: { type: "area", points: [[-5, 0, 10], [7, 0, 10], [7, 0, -9], [-5, 0, -9]], holes: [[[-2.5, 0, -0.5], [2.5, 0, -0.5], [2.5, 0, -3.5], [-2.5, 0, -3.5]]] } },
];

export function yard(terrain?: Terrain): Structure[] {
  return yardItems.map(({ kit, shape, params, seed }) => {
    const ready = prepareKit(builtinKit(kit)!);
    return { kit: ready, layout: generate(ready, shape, { seed, params, terrain }) };
  });
}

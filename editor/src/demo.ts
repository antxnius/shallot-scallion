// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The sample yard: a house, a stall, a fence with a gate, a wall, a path and a small wood.

import type { FaceOpening, Kit, Params, Shape, Vec3 } from "../../src/index.ts";
import { builtinKit, builtinKits } from "../../src/kits/index.ts";
import { emptyProject, makeItem, ready } from "./project.ts";
import type { Item, Project } from "./project.ts";
import { findHouses, roofFor, roofParams } from "./roof.ts";
import { wallBetween } from "./shapes.ts";
import { terrainOf } from "./terrain.ts";
import { defaultParams } from "../../src/index.ts";

/** Flat points [x, z] to a line. */
const at = (...p: [number, number][]): Vec3[] => p.map(([x, z]) => [x, 0, z]);

export function demoProject(name: string): Project {
  const items: Item[] = [];
  /** The first kit that exists is used; a missing one is simply left out. */
  const add = (ids: string[], shape: Shape, seed: number, params: Params = {}): void => {
    const kit: Kit | undefined = ids.map(builtinKit).find((k) => k?.shape === shape.type) ?? builtinKits.find((k) => k.shape === shape.type);
    if (!kit) return;
    items.push(makeItem(kit, shape, seed, { ...defaultParams(ready(kit).kit), ...params }));
  };

  add(["meadow"], { type: "area", points: at([-13, -3], [-7, -4], [-6, 3], [-8, 7], [-13, 6]) }, 11);
  add(["paving"], { type: "area", points: at([-3, -0.5], [6.5, -0.5], [6.5, 4.5], [-3, 4.5]) }, 5);
  add(["dirt-path"], { type: "line", smooth: true, points: at([0.5, 19], [0, 14], [1.4, 9], [1, 4.2]) }, 3);

  // The house: four walls with their fronts outside, going around counter-clockwise.
  const corners = at([-3, -1], [3, -1], [3, -5.5], [-3, -5.5]);
  const doors: FaceOpening[][] = [
    [{ x: 1, y: 0, width: 1, height: 2, kind: "door" }, { x: 3.6, y: 0.9, width: 0.9, height: 0.9, kind: "window" }],
    [{ x: 1.8, y: 0.9, width: 0.9, height: 0.9, kind: "window" }],
    [{ x: 2.6, y: 0.9, width: 0.9, height: 0.9, kind: "window" }],
    [],
  ];
  corners.forEach((a, i) => add(["timber-frame-wall"], { ...wallBetween(a, corners[(i + 1) % 4], 2.5), ...(doors[i].length ? { openings: doors[i] } : {}) }, 20 + i));
  const roof = builtinKit("gable-roof");
  const [house] = findHouses(items, builtinKit, terrainOf("flat"));
  if (roof && house) add([roof.id], roofFor(roof, house, items.map((i) => i.shape), terrainOf("flat")), 8, roofParams(roof, house, {}));

  add(["market-stall"], { type: "spot", position: [4.7, 0, 2.4], angle: -20, size: [2.8, 2.3, 1.8] }, 4);
  add(["wood-pile"], { type: "spot", position: [4.6, 0, -3.4], angle: 90, size: [2.4, 1.2, 0.8] }, 9);

  // Yard: fence in front with a gate at the path, a stone wall behind.
  add(["post-and-rail-fence", "wattle-fence"], { type: "line", points: at([-6.5, 2], [-6.5, 8], [9.5, 8], [9.5, 2]), openings: [{ at: 13.7, width: 1.6, kind: "gate" }] }, 2);
  add(["dry-stone-wall"], { type: "line", points: at([9.5, 2], [9.5, -8.5], [-6.5, -8.5], [-6.5, 2]) }, 6);
  add(["wattle-fence"], { type: "line", points: at([-6.5, -5], [-3.6, -5]) }, 12);

  add(["woodland"], { type: "area", points: at([-14, -20], [2, -22], [14, -18], [13, -11], [-1, -11.5], [-13, -12]) }, 14);
  return { ...emptyProject(), name, items };
}


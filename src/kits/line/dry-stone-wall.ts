// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { fieldGate, fieldGates, mixed, number, tufts, variants, verge, yes } from "./helpers.ts";

export const dryStoneWall: Kit = {
  id: "dry-stone-wall",
  version: "1.0.0",
  name: { en: "Dry stone wall", de: "Trockenmauer" },
  description: { en: "Rough stones in courses without mortar, narrower at the top, with stones on edge as a cap.", de: "Grobe Steine in Lagen ohne Mörtel, nach oben schmaler, mit hochkant gestellten Decksteinen." },
  shape: "line",
  tags: ["wall", "fence", "stone"],
  params: {
    height: number("Height", "Höhe", 0.5, 1.8, 0.1, 1),
    width: number("Thickness", "Dicke", 0.4, 0.7, 0.05, 0.5),
    coping: yes("Stones on edge", "Decksteine", true),
    grass: number("Grass at the foot", "Gras am Fuß", 0, 8, 0.5, 2, "/m²"),
  },
  parts: {
    ...variants("stone", 3, { mesh: "fieldStone", size: [0.44, 0.215, 0.5], tolerance: { length: [0.45, 1.75], height: [0.7, 1.35], width: [0.62, 1.45] }, cost: { stone: 1 } }),
    ...variants("stoneShort", 3, { mesh: "fieldStone", size: [0.24, 0.215, 0.5], tolerance: { length: [0.45, 1.6], height: [0.7, 1.35], width: [0.62, 1.45] }, cost: { stone: 1 } }),
    ...variants("stoneLong", 3, { mesh: "fieldStone", size: [0.75, 0.215, 0.5], tolerance: { length: [0.85, 1.3], height: [0.7, 1.35], width: [0.62, 1.45] }, cost: { stone: 2 } }),
    ...variants("quoin", 3, { mesh: "block", size: [0.56, 0.215, 0.5], tolerance: { height: [0.7, 1.35], width: [0.75, 1.6] }, cost: { stone: 2 } }),
    ...variants("cap", 3, { mesh: "coping", size: [0.13, 0.24, 0.44], axis: "y", tolerance: { length: [0.8, 1.3], height: [0.75, 1.3], width: [0.75, 1.5] }, cost: { stone: 1 } }),
    ...fieldGates,
    ...tufts,
  },
  root: {
    type: "group",
    vars: { layers: "max(2, round(height / 0.21))", layer: "height / max(2, round(height / 0.21))" },
    children: [
      // Dark filling, visible only in the joints.
      { type: "strip", id: "core", material: "stone", color: [0.16, 0.145, 0.12], profile: [["-width * 0.34", 0], ["-width * 0.28", "height - 0.09"], ["width * 0.28", "height - 0.09"], ["width * 0.34", 0]], caps: true, smooth: false, uv: [1, 1] },
      {
        type: "along",
        id: "wall",
        spacing: 2.2,
        post: { type: "group", children: [] },
        corner: {
          type: "repeat",
          id: "quoins",
          count: "layers",
          step: [0, "layer", 0],
          center: false,
          node: mixed("quoin", "quoin", 3, { height: "layer", width: "width * 1.08", rotate: [0, "(mod(index, 2) - 0.5) * bend", 0], jitter: { rotate: [0, 4, 0], shade: 0.14 } }),
        },
        between: { type: "group", id: "barrier", children: [], collider: { size: ["length", "height + coping * 0.15", "width"] } },
        openings: { gate: fieldGate() },
      },
      {
        // Every course follows the ground by itself, so the wall stays upright on slopes.
        type: "repeat",
        id: "courses",
        count: "layers",
        center: false,
        node: {
          type: "along",
          id: "course",
          vars: { course: "index" },
          offset: [0, "course * layer", 0],
          height: "layer",
          spacing: "1.5 + 0.7 * rand(1)",
          between: {
            type: "grid",
            id: "stones",
            mode: "rows",
            cell: [0.44, "height"],
            vary: 0.3,
            node: mixed("stone", ["stone", "stoneShort", "stoneLong"], 3, {
              length: "length",
              height: "height",
              width: "param.width * (1.02 - 0.18 * course / layers)",
              jitter: { position: [0, 0.006, 0.014], rotate: [1.5, 2.5, 1.2], shade: 0.18 },
            }, { rotate: [0, "rand(1) < 0.5 ? 0 : 180", 0] }),
          },
        },
      },
      {
        type: "along",
        id: "coping",
        when: "coping",
        spacing: 0.145,
        margin: [0.07, 0.07],
        offset: [0, "height - 0.05", 0],
        post: mixed("cap", "cap", 3, { height: "0.2 + 0.07 * rand(1)", width: "width * 0.86", length: "0.13 + 0.02 * rand(2)", jitter: { position: [0, 0.01, 0.015], rotate: [2, 5, 7], shade: 0.16 } }),
      },
      verge("grass", "width / 2 + 0.08", 0.25, "grass", 0.8),
    ],
  },
};

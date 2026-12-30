// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { fittingParams, fittings, frameParams, framedWall, timbers } from "./frame.ts";
import { backing, family, group, names } from "./parts.ts";

const TALL = { sizes: [0.33, 0.55, 0.95, 1.6, 2.7], tolerance: [0.76, 1.32] as [number, number] };
const board = family("board", { mesh: "plank", axis: "y", variants: 3, cost: ["wood", 0.02] }, { sizes: [0.2, 0.34], tolerance: [0.62, 1.6] }, TALL, 0.04);
const batten = family("batten", { mesh: "plank", axis: "y", variants: 3, cost: ["wood", 0.02] }, 0.05, TALL, 0.07);

export const barnWall: Kit = {
  id: "barn-wall",
  version: "1.0.0",
  name: { en: "Barn wall", de: "Scheunenwand" },
  description: {
    en: "Upright boards on a wide frame, with battens or open slits between the boards. Keep 0.3 m between openings and to the ends.",
    de: "Senkrechte Bretter auf weitem Rahmen, mit Deckleisten oder offenen Schlitzen. Zwischen Öffnungen und zu den Enden 0,3 m Platz lassen.",
  },
  shape: "face",
  tags: ["wall", "barn", "wood"],
  defaultSize: [8, 3, 0.2],
  params: {
    boardWidth: { type: "number", label: { en: "Board width", de: "Brettbreite" }, min: 0.18, max: 0.34, step: 0.02, default: 0.26, unit: "m" },
    slit: { type: "number", label: { en: "Slit between boards", de: "Schlitz zwischen Brettern" }, min: 0, max: 0.04, step: 0.005, default: 0.01, unit: "m" },
    battens: { type: "boolean", label: { en: "Battens over the joints", de: "Leisten über den Fugen" }, default: false },
    ...frameParams(2.2, 1.6, "ends"),
    ...fittingParams,
  },
  parts: { ...timbers, ...board, ...batten, ...fittings },
  root: framedWall({
    // Wide slits are meant to let light through, narrow ones are not.
    sheet: group({ type: "group", when: "slit < 0.02 || battens", children: [backing("wood", [0.22, 0.17, 0.12], 0.018)] }, {
      type: "grid",
      cell: ["boardWidth", 1000],
      gap: ["slit", 0],
      node: {
        type: "group",
        children: [
          { type: "part", part: names(board), length: "length", height: "height", tile: true, jitter: { shade: 0.14, position: [0, 0, 0.006] } },
          { type: "part", part: names(batten), when: "battens && column < columns - 1", offset: ["(length + slit) / 2", 0, 0], height: "height", tile: true, jitter: { shade: 0.1 } },
        ],
      },
    }),
  }),
};

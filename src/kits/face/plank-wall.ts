// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { fittingParams, fittings, frameParams, framedWall, timbers } from "./frame.ts";
import { backing, family, group, names } from "./parts.ts";

const plank = family(
  "plank",
  { mesh: "plank", variants: 3, cost: ["wood", 0.02] },
  { sizes: [0.28, 0.5, 0.9, 1.6, 2.8], tolerance: [0.7, 1.35] },
  { sizes: [0.13, 0.27], tolerance: [0.6, 1.6] },
  0.05,
);

export const plankWall: Kit = {
  id: "plank-wall",
  version: "1.0.0",
  name: { en: "Plank wall", de: "Bohlenwand" },
  description: {
    en: "Horizontal planks held by posts. Openings get jambs and a header. Keep 0.3 m between openings and to the ends.",
    de: "Waagerechte Bohlen zwischen Pfosten. Öffnungen bekommen Pfosten und Sturz. Zwischen Öffnungen und zu den Enden 0,3 m Platz lassen.",
  },
  shape: "face",
  tags: ["wall", "house", "wood"],
  defaultSize: [5, 2.4, 0.2],
  params: {
    plankHeight: { type: "number", label: { en: "Plank height", de: "Bohlenhöhe" }, min: 0.14, max: 0.26, step: 0.02, default: 0.22, unit: "m" },
    ...frameParams(1.8, 2, "none"),
    ...fittingParams,
  },
  parts: { ...timbers, ...plank, ...fittings },
  root: framedWall({
    // Planks overlap a little and neighbours lie at different depths, so chipped corners leave no holes.
    // The margin makes up for the overlap at both ends of the section.
    sheet: group(backing("wood", [0.22, 0.17, 0.12], 0.018), {
      type: "along",
      spacing: 100000,
      margin: [0.018, 0.018],
      between: {
        type: "grid",
        mode: "rows",
        cell: [2, "plankHeight"],
        stagger: 0.5,
        vary: 0.15,
        minPiece: 0.4,
        node: { type: "part", part: names(plank), offset: [0, 0, "((column + (row % 2) * 2) % 3) * 0.01 - 0.01"], length: "length + 0.05", height: "height + 0.02", tile: true, jitter: { shade: 0.12 } },
      },
    }),
  }),
};

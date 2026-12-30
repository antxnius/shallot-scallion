// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { fittingParams, fittings, frameParams, framedWall, timbers } from "./frame.ts";
import { family, group, names } from "./parts.ts";

const cell = { sizes: [0.35, 0.75, 1.6], tolerance: [0.66, 1.5] as [number, number] };
const plaster = family("plaster", { mesh: "panel", variants: 3, cost: ["clay", 0.05] }, cell, cell, 0.1);
const wattle = family("wattle", { mesh: "wattle", variants: 3, cost: ["branches", 0.05] }, cell, cell, 0.1);
const board = family("board", { mesh: "plank", axis: "y", variants: 3, cost: ["wood", 0.02] }, { sizes: [0.2], tolerance: [0.66, 1.5] }, cell, 0.05);

const sheet = (parts: string[]): Node => ({ type: "part", part: parts, length: "length - 0.06", height: "height", tile: true, jitter: { shade: 0.05 } });

export const timberFrameWall: Kit = {
  id: "timber-frame-wall",
  version: "1.0.0",
  name: { en: "Timber-frame wall", de: "Fachwerkwand" },
  description: {
    en: "Posts, rails and braces with plaster, wattle or boards between them. Openings get jambs and a header. Keep 0.3 m between openings and to the ends.",
    de: "Pfosten, Riegel und Streben, dazwischen Putz, Flechtwerk oder Bretter. Öffnungen bekommen Pfosten und Sturz. Zwischen Öffnungen und zu den Enden 0,3 m Platz lassen.",
  },
  shape: "face",
  tags: ["wall", "house", "wood"],
  defaultSize: [6, 2.6, 0.2],
  params: {
    ...frameParams(1.2, 1.3, "ends"),
    infill: {
      type: "choice",
      label: { en: "Infill", de: "Füllung" },
      options: [
        { value: "plaster", label: { en: "Plaster", de: "Putz" } },
        { value: "wattle", label: { en: "Wattle", de: "Flechtwerk" } },
        { value: "boards", label: { en: "Boards", de: "Bretter" } },
        { value: "none", label: { en: "Open frame", de: "Offener Rahmen" } },
      ],
      default: "plaster",
    },
    ...fittingParams,
  },
  parts: { ...timbers, ...plaster, ...wattle, ...board, ...fittings },
  root: framedWall({
    cell: group(
      { type: "group", when: "infill == 'plaster'", children: [sheet(names(plaster))] },
      { type: "group", when: "infill == 'wattle'", children: [sheet(names(wattle))] },
      {
        type: "along",
        when: "infill == 'boards'",
        spacing: 100000,
        margin: [0.03, 0.03],
        between: { type: "grid", cell: [0.2, 1000], node: { type: "part", part: names(board), length: "length", height: "height", jitter: { shade: 0.1 } } },
      },
    ),
  }),
};

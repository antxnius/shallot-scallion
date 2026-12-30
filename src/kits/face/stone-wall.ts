// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { doorLeaves, fittingParams, fittings, windowFittings } from "./frame.ts";
import { backing, family, group, names, nothing } from "./parts.ts";

const DEPTH = { sizes: [0.42], tolerance: [0.68, 1.5] as [number, number] };
const SPAN = { sizes: [0.17, 0.36, 0.75, 1.3], tolerance: [0.68, 1.47] as [number, number] };
const rock: [string, number] = ["stone", 0.03];

const stone = family("stone", { mesh: "fieldStone", variants: 3, cost: rock }, SPAN, { sizes: [0.1, 0.2, 0.4], tolerance: [0.68, 1.47] }, DEPTH);
const quoin = family("quoin", { mesh: "block", variants: 3, cost: rock }, DEPTH, { sizes: [0.3], tolerance: [0.65, 1.5] }, DEPTH);
const jamb = family("jamb", { mesh: "block", variants: 3, cost: rock }, 0.24, { sizes: [0.24], tolerance: [0.6, 1.72] }, DEPTH);
const lintel = family("lintel", { mesh: "block", variants: 3, cost: rock }, { sizes: [0.6, 1.2, 2.2], tolerance: [0.7, 1.4] }, { sizes: [0.07, 0.15, 0.28], tolerance: [0.55, 1.4] }, DEPTH);

// The wall is as thick as the player wants; frames stand out by a few centimetres.
const courses: Node = {
  type: "grid",
  mode: "rows",
  when: "length >= 0.12",
  cell: ["stoneSize * 1.2", "stoneSize * 0.7"],
  stagger: 0.5,
  vary: 0.2,
  minPiece: "stoneSize * 0.55",
  node: { type: "part", part: names(stone), length: "length", height: "height", width: "thickness", jitter: { shade: 0.14 } },
};
const stones: Node = group(backing("stone", [0.2, 0.18, 0.15], "thickness * 0.6"), courses);
const solid = (...children: Node[]): Node => ({ type: "group", collider: { size: ["length", "height", "thickness"] }, children });
const layers = (height: string, y: number | string, node: Node): Node => ({ type: "stack", offset: [0, y, 0], items: [{ rise: height, node }] });
const beam = (height: string, y: number | string): Node => ({ type: "part", part: names(lintel), offset: [0, y, 0], length: "length + 0.2", height, width: "thickness + 0.03", tile: true, jitter: { shade: 0.08 } });

const pillar = (more: number): Node => ({
  type: "stack",
  vars: { side: `thickness + ${more}` },
  count: "max(1, round(height / 0.32))",
  items: [
    {
      rise: `(height - ${more === 0.05 ? 0 : 0.005}) / count`,
      node: { type: "part", part: names(quoin), length: "side - (index % 2) * 0.01", height: "height", width: "side - (index % 2) * 0.01", jitter: { shade: 0.1 } },
    },
  ],
});
const corner = (more: number): Node => ({ type: "group", collider: { size: [`thickness + ${more}`, "height", `thickness + ${more}`] }, children: [pillar(more)] });

const jambs: Node = {
  type: "repeat",
  when: "height >= 0.15",
  count: 2,
  step: ["length + 0.24", 0, 0],
  node: {
    type: "stack",
    count: "max(1, round(height / 0.27))",
    items: [{ rise: "height / count", node: { type: "part", part: names(jamb), height: "height", width: "thickness + 0.02", jitter: { shade: 0.1 } } }],
  },
};

export const stoneWall: Kit = {
  id: "stone-wall",
  version: "1.0.0",
  name: { en: "Stone wall", de: "Steinwand" },
  description: {
    en: "Rough stones in courses with dressed blocks at corners and around openings. Keep 0.4 m between openings and to the ends.",
    de: "Grobe Steine in Lagen, behauene Quader an Ecken und Öffnungen. Zwischen Öffnungen und zu den Enden 0,4 m Platz lassen.",
  },
  shape: "face",
  tags: ["wall", "house", "stone"],
  defaultSize: [6, 2.8, 0.45],
  params: {
    thickness: { type: "number", label: { en: "Thickness", de: "Dicke" }, min: 0.3, max: 0.58, step: 0.02, default: 0.44, unit: "m" },
    stoneSize: { type: "number", label: { en: "Stone size", de: "Steingröße" }, min: 0.24, max: 0.5, step: 0.02, default: 0.36, unit: "m" },
    ...fittingParams,
  },
  parts: { ...stone, ...quoin, ...jamb, ...lintel, ...fittings },
  root: {
    type: "along",
    id: "courses",
    spacing: 100000,
    start: corner(0.05),
    end: corner(0.03),
    edge: nothing,
    between: solid(stones),
    openings: {
      door: group(jambs, doorLeaves("thickness / 2 + 0.07")),
      window: group(jambs, windowFittings("thickness / 2 + 0.05")),
      gap: jambs,
      over: solid(
        { type: "group", when: "height < 0.34 && height >= 0.04", children: [beam("height", 0)] },
        { type: "group", when: "height >= 0.34", children: [beam("0.22", 0), layers("height - 0.22", 0.22, stones)] },
      ),
      under: solid(
        { type: "group", when: "height < 0.2 && height >= 0.04", children: [beam("height", 0)] },
        { type: "group", when: "height >= 0.2", children: [beam("0.09", "height - 0.09"), layers("height - 0.09", 0, stones)] },
      ),
    },
  },
};

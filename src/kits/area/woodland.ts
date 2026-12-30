// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, PartDef } from "../../core/types.ts";
import { anyOf, plant } from "./plants.ts";

const trunk = (radius: number): Partial<PartDef> => ({ collider: { size: [radius * 2, 2, radius * 2] } });

export const woodland: Kit = {
  id: "woodland",
  version: "1.0.0",
  name: { en: "Woodland", de: "Wald" },
  description: {
    en: "Broadleaf trees and conifers with undergrowth. Trees never stand closer than the minimum distance. Only trunks, stumps and stones have colliders.",
    de: "Laub- und Nadelbäume mit Unterholz. Bäume stehen nie dichter als der Mindestabstand. Nur Stämme, Stümpfe und Steine haben Kollision.",
  },
  shape: "area",
  tags: ["nature", "trees"],
  params: {
    trees: { type: "number", label: { en: "Trees per 100 m²", de: "Bäume je 100 m²" }, min: 0.5, max: 14, step: 0.5, default: 9 },
    treeDistance: { type: "number", label: { en: "Minimum distance", de: "Mindestabstand" }, min: 1.5, max: 6, step: 0.25, default: 2.75, unit: "m" },
    conifers: { type: "number", label: { en: "Share of conifers", de: "Anteil Nadelbäume" }, min: 0, max: 1, step: 0.05, default: 0.35 },
    undergrowth: { type: "number", label: { en: "Undergrowth", de: "Unterholz" }, min: 0, max: 1, step: 0.05, default: 0.5 },
    edgeDistance: { type: "number", label: { en: "Distance to the edge", de: "Abstand zum Rand" }, min: 0.3, max: 4, step: 0.1, default: 0.8, unit: "m" },
    ground: { type: "boolean", label: { en: "Forest floor", de: "Waldboden" }, default: true },
  },
  parts: {
    treeA: plant("tree", [3, 4.6, 3], 0, trunk(0.2)),
    treeB: plant("tree", [3.4, 5.4, 3.2], 1, trunk(0.22)),
    treeC: plant("tree", [2.6, 4, 2.6], 2, trunk(0.18)),
    coniferA: plant("conifer", [2.2, 5.4, 2.2], 0, trunk(0.18)),
    coniferB: plant("conifer", [2.5, 6.4, 2.5], 1, trunk(0.2)),
    stump: plant("stump", [0.6, 0.4, 0.6], 0, { collider: "box" }),
    stone: { mesh: "stone", size: [0.7, 0.45, 0.6], collider: "box", options: { variant: 1 } },
    bush: plant("bush", [1, 0.8, 1], 2),
    tuft: plant("tuft", [0.45, 0.35, 0.45], 1),
  },
  root: {
    type: "group",
    vars: { space: "length * width", fine: "max(0.8, sqrt(space / 6000))" },
    children: [
      { type: "fill", id: "ground", when: "ground", material: "dirt", color: [0.62, 0.7, 0.42], uv: [2, 2], soft: "fine", offset: [0, 0.012, 0] },
      {
        type: "scatter",
        id: "trees",
        density: "min(trees / 100, 6000 / space)",
        minDistance: "treeDistance",
        margin: "edgeDistance",
        node: {
          type: "group",
          jitter: { scale: 0.2, shade: 0.12, rotate: [2, 0, 2] },
          children: [{ type: "choice", options: [{ weight: "1 - conifers", node: anyOf("treeA", "treeB", "treeC") }, { weight: "conifers", node: anyOf("coniferA", "coniferB") }] }],
        },
      },
      {
        type: "scatter",
        id: "litter",
        density: "min(0.03, 1000 / space)",
        minDistance: 2,
        margin: 0.5,
        avoid: [{ node: "trees", distance: 1 }],
        node: { type: "group", jitter: { scale: 0.3, shade: 0.12 }, children: [{ type: "choice", options: [{ node: { type: "part", part: "stump" } }, { node: { type: "part", part: "stone", offset: [0, -0.1, 0] } }] }] },
      },
      {
        type: "scatter",
        id: "bushes",
        density: "min(undergrowth * 0.12, 3000 / space)",
        minDistance: 1.3,
        margin: 0.6,
        avoid: [{ node: "trees", distance: 1 }, { node: "litter", distance: 0.9 }],
        node: { type: "part", part: "bush", offset: [0, -0.09, 0], jitter: { scale: 0.3, shade: 0.15 } },
      },
      {
        type: "scatter",
        id: "grass",
        density: "min(undergrowth * 1.2, 7000 / space)",
        minDistance: 0.4,
        margin: 0.3,
        avoid: [{ node: "trees", distance: 0.4 }, { node: "litter", distance: 0.5 }, { node: "bushes", distance: 0.6 }],
        node: { type: "part", part: "tuft", jitter: { scale: 0.35, shade: 0.18 } },
      },
    ],
  },
};

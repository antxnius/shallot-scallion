// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { anyOf, plant } from "./plants.ts";

export const meadow: Kit = {
  id: "meadow",
  version: "1.0.0",
  name: { en: "Meadow", de: "Wiese" },
  description: {
    en: "Grass, flowers and a few bushes and stones, thinner towards the edge. On large areas the plants spread out so that their number stays limited.",
    de: "Gras, Blumen, einzelne Büsche und Steine, zum Rand hin dünner. Auf großen Flächen rücken die Pflanzen auseinander, damit ihre Zahl begrenzt bleibt.",
  },
  shape: "area",
  tags: ["ground", "nature"],
  params: {
    grass: { type: "number", label: { en: "Grass per square metre", de: "Gras je Quadratmeter" }, min: 0, max: 5, step: 0.25, default: 2.5 },
    flowers: { type: "number", label: { en: "Flowers per square metre", de: "Blumen je Quadratmeter" }, min: 0, max: 1.5, step: 0.05, default: 0.25 },
    bushes: { type: "number", label: { en: "Bushes per 100 m²", de: "Büsche je 100 m²" }, min: 0, max: 10, step: 0.5, default: 1.5 },
    fade: { type: "number", label: { en: "Soft edge", de: "Weicher Rand" }, min: 0, max: 4, step: 0.25, default: 1, unit: "m" },
    ground: { type: "boolean", label: { en: "Grass surface", de: "Grasfläche" }, default: true },
  },
  parts: {
    tuftA: plant("tuft", [0.36, 0.3, 0.36], 0),
    tuftB: plant("tuft", [0.42, 0.24, 0.42], 1),
    tuftC: plant("tuft", [0.3, 0.42, 0.3], 2),
    flowerA: plant("flower", [0.35, 0.35, 0.35], 0),
    flowerB: plant("flower", [0.35, 0.38, 0.35], 1),
    flowerC: plant("flower", [0.32, 0.32, 0.32], 2),
    bushA: plant("bush", [1.1, 0.9, 1], 0),
    bushB: plant("bush", [0.9, 0.7, 0.9], 1),
    stone: { mesh: "stone", size: [0.5, 0.3, 0.42], collider: "box" },
  },
  root: {
    type: "group",
    vars: { space: "length * width", fine: "max(0.8, sqrt(space / 6000))" },
    children: [
      { type: "fill", id: "ground", when: "ground", material: "grass", uv: [2, 2], soft: "max(fine, fade / 2)", offset: [0, 0.012, 0] },
      {
        type: "scatter",
        id: "bushes",
        density: "min(bushes / 100, 1500 / space)",
        minDistance: 1.8,
        margin: 0.6,
        node: { type: "group", jitter: { scale: 0.25, shade: 0.12 }, children: [{ type: "group", offset: [0, -0.09, 0], children: [anyOf("bushA", "bushB")] }] },
      },
      {
        type: "scatter",
        id: "stones",
        density: "min(0.012, 500 / space)",
        minDistance: 2,
        margin: 0.4,
        avoid: [{ node: "bushes", distance: 1.1 }],
        node: { type: "part", part: "stone", offset: [0, -0.08, 0], jitter: { scale: 0.35, shade: 0.12 } },
      },
      {
        type: "scatter",
        id: "flowers",
        density: "min(flowers, 4000 / space)",
        minDistance: 0.35,
        margin: 0.2,
        falloff: "fade",
        avoid: [{ node: "bushes", distance: 0.7 }, { node: "stones", distance: 0.45 }],
        node: { type: "group", jitter: { scale: 0.25, shade: 0.1 }, children: [anyOf("flowerA", "flowerB", "flowerC")] },
      },
      {
        type: "scatter",
        id: "grass",
        density: "min(grass, 11000 / space)",
        minDistance: 0.3,
        margin: 0.2,
        falloff: "fade",
        avoid: [{ node: "bushes", distance: 0.6 }, { node: "stones", distance: 0.4 }, { node: "flowers", distance: 0.2 }],
        node: { type: "group", jitter: { scale: 0.35, shade: 0.15 }, children: [anyOf("tuftA", "tuftB", "tuftC")] },
      },
    ],
  },
};

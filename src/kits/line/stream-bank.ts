// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { flat, mixed, number, tufts, variants, verge } from "./helpers.ts";

const bank = (left: boolean): Node => {
  const s = left ? "-" : "";
  const name = left ? "Left" : "Right";
  const points: [string, string | number][] = [[`${s}(width / 2 - 0.12)`, -0.02], [`${s}(width / 2 + 0.15)`, "bank * 0.65"], [`${s}(width / 2 + 0.45)`, "bank"], [`${s}(width / 2 + 1.05)`, "bank * 0.35"], [`${s}(width / 2 + 1.5)`, -0.05]];
  return {
    type: "group",
    id: `bank${name}`,
    children: [
      { type: "strip", id: `slope${name}`, material: "grass", color: [0.92, 0.9, 0.84], profile: left ? points.reverse() : points, uv: [2, 2], step: 0.8, drape: "each" },
      {
        type: "scatter",
        id: `stones${name}`,
        when: "stones > 0",
        density: "stones",
        offset: [0, 0.02, `${s}(width / 2 + 0.02)`],
        width: 0.4,
        minDistance: 0.24,
        node: mixed(`stone${name}`, ["stone"], 3, { jitter: { shade: 0.15, rotate: [6, 0, 6] } }, { offset: [0, -0.05, 0], jitter: { scale: 0.5 } }),
      },
      {
        type: "scatter",
        id: `reeds${name}`,
        when: "reeds > 0",
        density: "reeds",
        offset: [0, "bank * 0.4", `${s}(width / 2 + 0.12)`],
        width: 0.5,
        minDistance: 0.35,
        avoid: [{ node: `stones${name}`, distance: 0.2 }],
        node: mixed(`reed${name}`, "reed", 2, { jitter: { shade: 0.12 } }, { jitter: { scale: 0.3 } }),
      },
    ],
  };
};

export const streamBank: Kit = {
  id: "stream-bank",
  version: "1.0.0",
  name: { en: "Stream with banks", de: "Bachlauf mit Ufer" },
  description: { en: "Shallow water between low grassy banks with stones and reeds. Needs no trench in the terrain.", de: "Flaches Wasser zwischen niedrigen Grasufern mit Steinen und Schilf. Braucht keinen Graben im Gelände." },
  shape: "line",
  tags: ["water", "ground", "smooth"],
  params: {
    width: number("Width of the water", "Breite des Wassers", 0.6, 6, 0.1, 1.8),
    bank: number("Height of the banks", "Höhe des Ufers", 0.1, 0.6, 0.05, 0.25),
    stones: number("Stones", "Steine", 0, 6, 0.5, 3, "/m²"),
    reeds: number("Reeds", "Schilf", 0, 4, 0.25, 0.75, "/m²"),
    grass: number("Grass", "Gras", 0, 6, 0.5, 2, "/m²"),
  },
  parts: {
    ...variants("stone", 3, { mesh: "stone", size: [0.34, 0.22, 0.28] }),
    ...variants("reed", 2, { mesh: "reed", size: [0.45, 1.1, 0.45], axis: "y" }),
    ...tufts,
  },
  root: {
    type: "group",
    children: [
      { type: "strip", id: "bed", material: "mud", profile: flat("width + 0.4"), uv: [2, 2], step: 0.8, offset: [0, 0.01, 0] },
      { type: "strip", id: "water", material: "water", profile: flat("width + 0.1"), uv: [2, 3], step: 0.8, offset: [0, 0.07, 0] },
      bank(true),
      bank(false),
      { type: "scatter", id: "bedStones", when: "stones > 0", density: "stones * 0.08", width: "width * 0.8", minDistance: 0.6, offset: [0, -0.03, 0], node: mixed("bedStone", "stone", 3, { jitter: { shade: 0.1 } }, { jitter: { scale: 0.4 } }) },
      { type: "group", offset: [0, "bank * 0.6", 0], children: [verge("grass", "width / 2 + 0.75", 0.8, "grass")] },
    ],
  },
};

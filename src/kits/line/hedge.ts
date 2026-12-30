// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { fieldGate, fieldGates, mixed, number, tufts, variants, verge, yes } from "./helpers.ts";

const tolerance = { length: [0.6, 1.55] as [number, number], height: [0.74, 1.35] as [number, number], width: [0.68, 1.5] as [number, number] };
const corner = { length: [0.45, 2.4] as [number, number], height: [0.72, 1.35] as [number, number], width: [0.45, 1.5] as [number, number] };
const ends = { length: [0.64, 1.42] as [number, number], height: [0.72, 1.35] as [number, number], width: [0.64, 1.42] as [number, number] };

export const hedge: Kit = {
  id: "hedge",
  version: "1.0.0",
  name: { en: "Hedge", de: "Hecke" },
  description: { en: "Dense clipped green, closed around corners.", de: "Dichtes, geschnittenes Grün, auch um Ecken geschlossen." },
  shape: "line",
  tags: ["fence", "plant"],
  params: {
    height: number("Height", "Höhe", 0.6, 2.4, 0.1, 1.3),
    width: number("Width", "Breite", 0.5, 1, 0.05, 0.7),
    flowers: yes("Flowers at the foot", "Blumen am Fuß", false),
    grass: number("Grass at the foot", "Gras am Fuß", 0, 8, 0.5, 3, "/m²"),
  },
  parts: {
    ...variants("green", 3, { mesh: "hedge", size: [0.8, 1.3, 0.7], tolerance }),
    ...variants("greenLow", 3, { mesh: "hedge", size: [0.8, 0.75, 0.7], tolerance }),
    ...variants("greenHigh", 3, { mesh: "hedge", size: [0.8, 2, 0.7], tolerance }),
    ...variants("greenShort", 3, { mesh: "hedge", size: [0.5, 1.3, 0.7], tolerance }),
    ...variants("cornerPiece", 3, { mesh: "hedge", size: [0.4, 1.3, 0.7], tolerance: corner }),
    ...variants("cornerLow", 3, { mesh: "hedge", size: [0.4, 0.75, 0.7], tolerance: corner }),
    ...variants("cornerHigh", 3, { mesh: "hedge", size: [0.4, 2, 0.7], tolerance: corner }),
    ...variants("end", 1, { mesh: "bush", size: [0.8, 1.35, 0.8], axis: "y", tolerance: ends }),
    ...variants("endLow", 1, { mesh: "bush", size: [0.8, 0.75, 0.8], axis: "y", tolerance: ends }),
    ...variants("endHigh", 1, { mesh: "bush", size: [0.8, 2.1, 0.8], axis: "y", tolerance: ends }),
    ...variants("flower", 3, { mesh: "flower", size: [0.35, 0.32, 0.35], axis: "y" }),
    gatePost: { mesh: "post", size: [0.16, 1.3, 0.16], axis: "y", collider: "box", cost: { wood: 2 } },
    ...tufts,
    ...fieldGates,
  },
  root: {
    type: "group",
    children: [
      {
        type: "along",
        id: "hedge",
        // Level sections: on a slope the tops form small steps and nothing gapes.
        follow: "step",
        spacing: 0.8,
        // Bushes round off corners and ends.
        post: { type: "group", children: [] },
        // Fills the wedge between both sides, so that the corner looks clipped.
        corner: mixed("corner", ["cornerPiece", "cornerLow", "cornerHigh"], 3, { length: "clamp(width * sin(abs(bend) / 2) * 0.86 + 0.02, 0.18, 0.95)", height: "height * 0.985", width: "width * (1 + max(0.44, cos(bend / 2))) / 2", jitter: { shade: 0.05 } }, { offset: [0, -0.04, "sign(bend) * width * (max(0.44, cos(bend / 2)) - 1) / 4"] }),
        start: mixed("start", ["end", "endLow", "endHigh"], 1, { length: "width * 1.05", height: "height * 0.95", width: "width * 1.05", jitter: { rotate: [0, 180, 0], shade: 0.06 } }),
        end: mixed("end", ["end", "endLow", "endHigh"], 1, { length: "width * 1.05", height: "height * 0.95", width: "width * 1.05", jitter: { rotate: [0, 180, 0], shade: 0.06 } }),
        edge: { type: "part", id: "gatePost", part: "gatePost", jitter: { rotate: [1, 180, 1] } },
        between: {
          type: "group",
          collider: { size: ["length", "height", "width * 0.9"] },
          children: [mixed("green", ["green", "greenLow", "greenHigh", "greenShort"], 3, { length: "length + 0.03", height: "height * (0.96 + 0.07 * rand(1))", width: "width * (0.96 + 0.08 * rand(2))", jitter: { shade: 0.07 } }, { offset: [0, -0.04, 0] })],
        },
        openings: { gate: fieldGate() },
      },
      verge("grass", "width / 2 + 0.05", 0.3, "grass", 0.8),
      { type: "scatter", id: "flowers", when: "flowers", density: 1.6, width: "width + 0.7", minDistance: 0.35, node: mixed("flower", "flower", 3, { jitter: { shade: 0.1 } }, { jitter: { scale: 0.25 } }) },
    ],
  },
};

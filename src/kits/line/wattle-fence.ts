// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { fieldGate, fieldGates, mixed, number, variants } from "./helpers.ts";

export const wattleFence: Kit = {
  id: "wattle-fence",
  version: "1.0.0",
  name: { en: "Wattle fence", de: "Flechtzaun" },
  description: { en: "Rods woven around stakes. Low around a garden, high around a yard.", de: "Ruten, um Pfähle geflochten. Niedrig am Beet, hoch am Hof." },
  shape: "line",
  tags: ["fence", "wood"],
  params: {
    height: number("Height", "Höhe", 0.4, 1.9, 0.1, 1.1),
    spacing: number("Stake distance", "Pfahlabstand", 0.8, 1.4, 0.1, 1.05),
    leaning: number("Leaning", "Schiefe", 0, 6, 0.5, 2, "°"),
  },
  parts: {
    ...variants("stake", 3, { mesh: "pole", size: [0.085, 1.2, 0.085], axis: "y", tolerance: [0.7, 1.35], cost: { wood: 1 } }),
    ...variants("stakeLow", 3, { mesh: "pole", size: [0.075, 0.7, 0.075], axis: "y", tolerance: [0.7, 1.3], cost: { wood: 1 } }),
    ...variants("stakeHigh", 3, { mesh: "pole", size: [0.1, 1.9, 0.1], axis: "y", tolerance: [0.8, 1.25], cost: { wood: 1 } }),
    ...variants("weave", 3, { mesh: "wattle", size: [1.05, 0.4, 0.13], tolerance: { length: [0.6, 1.45], height: [0.75, 1.55] }, cost: { wood: 1 } }),
    ...variants("weaveShort", 3, { mesh: "wattle", size: [0.45, 0.4, 0.13], tolerance: { length: [0.6, 1.4], height: [0.75, 1.55] }, cost: { wood: 0.5 } }),
    ...variants("weaveLong", 3, { mesh: "wattle", size: [1.7, 0.4, 0.13], tolerance: { length: [0.72, 1.3], height: [0.75, 1.55] }, cost: { wood: 1.5 } }),
    gatePost: { mesh: "post", size: [0.14, 1.35, 0.14], axis: "y", tolerance: [0.7, 1.4], collider: "box", cost: { wood: 2 } },
    ...fieldGates,
  },
  root: {
    type: "group",
    vars: { layers: "max(1, round(height / 0.4))", layer: "height / max(1, round(height / 0.4))" },
    children: [
      {
        type: "along",
        id: "fence",
        spacing: "spacing",
        post: mixed("stake", ["stake", "stakeLow", "stakeHigh"], 3, { height: "height + 0.1 + rand(1) * 0.1", jitter: { rotate: ["leaning", 180, "leaning"], shade: 0.12 } }, { offset: [0, -0.03, 0] }),
        edge: { type: "part", id: "gatePost", part: "gatePost", height: "clamp(height + 0.2, 1.1, 1.8)", jitter: { rotate: [1, 180, 1] } },
        between: { type: "group", id: "barrier", children: [], collider: { size: ["length", "height", 0.14] } },
        openings: { gate: fieldGate() },
      },
      {
        // Low bands, each following the ground by itself: no stretched panels, no gaps on slopes.
        type: "repeat",
        id: "bands",
        count: "layers",
        center: false,
        node: {
          type: "along",
          id: "band",
          spacing: "spacing",
          offset: [0, "index * layer", 0],
          between: mixed("weave", ["weave", "weaveShort", "weaveLong"], 3, { length: "length", height: "layer", jitter: { shade: 0.1 } }, { offset: [0, 0, "(rand(1) - 0.5) * 0.02"] }),
        },
      },
    ],
  },
};

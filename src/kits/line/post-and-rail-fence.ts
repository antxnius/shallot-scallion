// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { fieldGate, fieldGates, mixed, number, variants, whole } from "./helpers.ts";

export const postAndRailFence: Kit = {
  id: "post-and-rail-fence",
  version: "1.0.0",
  name: { en: "Post-and-rail fence", de: "Koppelzaun" },
  description: { en: "Hewn posts with split rails, for pastures.", de: "Behauene Pfosten mit gespaltenen Stangen, für Weiden." },
  shape: "line",
  tags: ["fence", "wood"],
  params: {
    height: number("Height", "Höhe", 0.8, 1.7, 0.1, 1.2),
    rails: whole("Rails", "Stangen", 1, 5, 3),
    spacing: number("Post distance", "Pfostenabstand", 1.4, 2.8, 0.1, 2.2),
    crooked: number("Crookedness", "Schiefe", 0, 1, 0.1, 0.5, ""),
  },
  parts: {
    ...variants("post", 3, { mesh: "post", size: [0.15, 1.35, 0.15], axis: "y", tolerance: [0.65, 1.45], collider: "box", cost: { wood: 2 } }),
    ...variants("strong", 2, { mesh: "post", size: [0.2, 1.45, 0.2], axis: "y", tolerance: [0.65, 1.4], collider: "box", cost: { wood: 3 } }),
    ...variants("rail", 3, { mesh: "rail", size: [2.3, 0.11, 0.08], tolerance: [0.7, 1.3], cost: { wood: 1 } }),
    ...variants("railShort", 3, { mesh: "rail", size: [1.1, 0.1, 0.075], tolerance: [0.5, 1.5], cost: { wood: 1 } }),
    ...variants("railLong", 3, { mesh: "rail", size: [3.4, 0.12, 0.085], tolerance: [0.8, 1.3], cost: { wood: 2 } }),
    ...fieldGates,
  },
  root: {
    type: "group",
    children: [
      {
        type: "along",
        id: "fence",
        spacing: "spacing",
        post: mixed("post", "post", 3, { height: "height + 0.15 + (rand(1) - 0.5) * 0.12", jitter: { rotate: ["3 * crooked", 180, "3 * crooked"], shade: 0.12 } }, { offset: [0, -0.05, 0] }),
        corner: mixed("corner", "strong", 2, { height: "height + 0.22", jitter: { rotate: [1, 180, 1], shade: 0.1 } }, { offset: [0, -0.05, 0] }),
        edge: mixed("gatePost", "strong", 2, { height: "height + 0.22", jitter: { rotate: [0.5, 180, 0.5] } }, { offset: [0, -0.05, 0] }),
        between: { type: "group", id: "barrier", children: [], collider: { size: ["length", "height", 0.1] } },
        openings: { gate: fieldGate() },
      },
      {
        // One line per rail: the ends meet the posts on slopes as well.
        type: "repeat",
        id: "rails",
        vars: { gap: "(height - 0.12) / rails" },
        count: "rails",
        center: false,
        node: {
          type: "along",
          id: "railLine",
          spacing: "spacing",
          offset: [0, "(index + 1) * gap - 0.06", 0],
          between: mixed("rail", ["rail", "railShort", "railLong"], 3, {
            length: "length + 0.1",
            jitter: { position: [0.03, "0.035 * crooked", 0.012], rotate: [0, "0.8 * crooked", "1.6 * crooked"], shade: 0.15 },
          }),
        },
      },
    ],
  },
};

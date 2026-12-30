// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { mixed, number, select, variants, yes } from "./helpers.ts";

const side = (sign: string, name: string): Node => ({
  type: "group",
  id: `side${name}`,
  children: [
    {
      type: "along",
      id: `girder${name}`,
      ground: "shape",
      arch: "arch",
      offset: [0, -0.24, `${sign}(width / 2 - 0.2)`],
      spacing: 1.6,
      between: mixed(`girderBeam${name}`, ["girder", "girderShort", "girderLong"], 2, { length: "length + 0.04", jitter: { shade: 0.08 } }),
    },
    {
      type: "along",
      id: `railing${name}`,
      when: `railing == 'both' || railing == '${name === "Left" ? "left" : "right"}'`,
      ground: "shape",
      arch: "arch",
      offset: [0, 0, `${sign}(width / 2 - 0.07)`],
      spacing: 1.6,
      margin: [0.12, 0.12],
      post: mixed(`railPost${name}`, "railPost", 3, { jitter: { rotate: [1.2, 180, 1.2], shade: 0.1 } }, { offset: [0, -0.2, 0] }),
      between: { type: "group", children: [], collider: { size: ["length", 1, 0.08] } },
    },
    {
      type: "repeat",
      id: `rails${name}`,
      when: `railing == 'both' || railing == '${name === "Left" ? "left" : "right"}'`,
      count: 2,
      center: false,
      node: {
        type: "along",
        id: `handrail${name}`,
        ground: "shape",
        arch: "arch",
        offset: [0, "0.46 + 0.42 * index", `${sign}(width / 2 - 0.07)`],
        spacing: 1.6,
        margin: [0.12, 0.12],
        between: mixed(`rail${name}`, ["handrail", "handrailShort", "handrailLong"], 3, { length: "length + 0.1", jitter: { rotate: [0, 0, 0.8], shade: 0.1 } }),
      },
    },
    {
      type: "along",
      id: `piles${name}`,
      when: "piles",
      ground: "shape",
      arch: "arch",
      offset: [0, 0, `${sign}(width / 2 - 0.2)`],
      spacing: 3.2,
      margin: [1, 1],
      post: mixed(`pile${name}`, "pile", 2, { height: "depth", tile: true, jitter: { shade: 0.1 } }, { offset: [0, "-0.22 - depth", 0] }),
    },
  ],
});

export const footbridge: Kit = {
  id: "footbridge",
  version: "1.0.0",
  name: { en: "Footbridge", de: "Steg" },
  description: { en: "Planks on two beams, with railing and piles. It hangs on the drawn heights, not on the ground below.", de: "Bohlen auf zwei Balken, mit Geländer und Pfählen. Folgt den gezeichneten Höhen, nicht dem Boden darunter." },
  shape: "line",
  tags: ["path", "bridge", "wood"],
  params: {
    width: number("Width", "Breite", 0.8, 2.6, 0.1, 1.4),
    arch: number("Arch", "Wölbung", 0, 1.5, 0.05, 0.25),
    railing: select("Railing", "Geländer", [["both", "Both sides", "Beidseitig"], ["left", "Left", "Links"], ["right", "Right", "Rechts"], ["none", "None", "Keins"]], "both"),
    piles: yes("Piles", "Pfähle", true),
    depth: number("Length of the piles", "Länge der Pfähle", 0.5, 5, 0.1, 1.6),
  },
  parts: {
    ...variants("deck", 3, { mesh: "plank", size: [1.4, 0.055, 0.21], tolerance: [0.72, 1.3], cost: { wood: 1 } }),
    ...variants("deckWide", 3, { mesh: "plank", size: [2.2, 0.06, 0.21], tolerance: [0.75, 1.6], cost: { wood: 2 } }),
    ...variants("deckNarrow", 3, { mesh: "plank", size: [0.9, 0.05, 0.21], tolerance: [0.75, 1.25], cost: { wood: 1 } }),
    ...variants("girder", 2, { mesh: "beam", size: [1.6, 0.21, 0.2], tolerance: [0.7, 1.4], cost: { wood: 3 } }),
    ...variants("girderShort", 2, { mesh: "beam", size: [0.75, 0.21, 0.2], tolerance: [0.4, 1.5], cost: { wood: 2 } }),
    ...variants("girderLong", 2, { mesh: "beam", size: [2.3, 0.21, 0.2], tolerance: [0.85, 1.2], cost: { wood: 4 } }),
    ...variants("handrailLong", 3, { mesh: "pole", size: [2.3, 0.08, 0.08], tolerance: [0.85, 1.25], cost: { wood: 1 } }),
    ...variants("railPost", 3, { mesh: "post", size: [0.11, 1.22, 0.11], axis: "y", cost: { wood: 1 } }),
    ...variants("handrail", 3, { mesh: "pole", size: [1.7, 0.08, 0.08], tolerance: [0.7, 1.4], cost: { wood: 1 } }),
    ...variants("handrailShort", 3, { mesh: "pole", size: [0.8, 0.08, 0.08], tolerance: [0.3, 1.5], cost: { wood: 1 } }),
    ...variants("pile", 2, { mesh: "log", size: [0.22, 1.6, 0.22], axis: "y", tolerance: [0.3, 1.45], collider: "box", cost: { wood: 2 } }),
  },
  root: {
    type: "group",
    children: [
      side("-", "Left"),
      side("", "Right"),
      {
        type: "along",
        id: "deckShape",
        ground: "shape",
        arch: "arch",
        spacing: 0.8,
        between: { type: "group", children: [], collider: { size: ["length + 0.05", 0.2, "width"], offset: [0, -0.15, 0], walkable: true } },
      },
      {
        type: "along",
        id: "deck",
        ground: "shape",
        arch: "arch",
        spacing: 0.225,
        margin: [0.1, 0.1],
        between: mixed("deckPlank", ["deck", "deckWide", "deckNarrow"], 3, { length: "width + rand(1) * 0.06 - 0.03", rotate: [0, 90, 0], jitter: { position: [0, 0.005, 0], rotate: [0, 1.4, 0], shade: 0.17 } }, { offset: [0, "-0.02 - mod(segment, 2) * 0.008", 0] }),
        // Planks spread like a fan close the wedge on the outer side of a corner.
        corner: {
          type: "repeat",
          id: "fan",
          vars: { side: "bend > 0 ? 1 : -1", planks: "max(1, ceil(abs(bend) * width * 0.052))" },
          count: "planks",
          center: false,
          node: {
            type: "group",
            vars: { turn: "((index + 0.5) / planks - 0.5) * bend", reach: "width / 2 / max(0.5, cos(abs(bend) / 2 - abs(turn))) - 0.02", long: "max(0.68, reach + width * 0.35)" },
            rotate: [0, "turn", 0],
            children: [mixed("fanPlank", ["deck", "deckWide", "deckNarrow"], 3, { length: "long", rotate: [0, 90, 0], jitter: { shade: 0.17 } }, { offset: [0, "-0.034 + index * 0.003", "side * (reach - long / 2)"] })],
          },
        },
      },
    ],
  },
};

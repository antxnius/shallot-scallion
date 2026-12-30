// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node, PartNode } from "../../core/types.ts";
import { fieldGate, fieldGates, mixed, number, select, variants } from "./helpers.ts";

const TOPS = ["point", "slant", "round", "flat"] as const;
const board: Omit<PartNode, "type" | "part" | "id"> = {
  height: "height - 0.06 + (rand(1) - 0.5) * 0.12 * uneven",
  jitter: { position: [0.006, 0, 0.004], rotate: ["0.8 * uneven", 0, "1.6 * uneven"], shade: 0.18 },
};
const boards = (top: (typeof TOPS)[number]): Node => mixed(`board-${top}`, `${top}`, 3, board, { when: `top == '${top}'`, offset: [0, 0.05, 0.055] });

export const plankFence: Kit = {
  id: "plank-fence",
  version: "1.0.0",
  name: { en: "Plank fence", de: "Bretterzaun" },
  description: { en: "Upright boards on two cross rails; they stay vertical on slopes.", de: "Senkrechte Bretter auf zwei Querriegeln; am Hang bleiben sie im Lot." },
  shape: "line",
  tags: ["fence", "wood"],
  params: {
    height: number("Height", "Höhe", 0.9, 1.9, 0.1, 1.3),
    gap: number("Gap between boards", "Fuge zwischen Brettern", 0, 0.15, 0.01, 0.03),
    top: select("Board tops", "Brettenden", [["point", "Pointed", "Spitz"], ["slant", "Slanted", "Schräg"], ["round", "Round", "Rund"], ["flat", "Flat", "Gerade"]], "point"),
    uneven: number("Unevenness", "Unregelmäßigkeit", 0, 1, 0.1, 0.5, ""),
  },
  parts: {
    ...variants("post", 3, { mesh: "squarePost", size: [0.13, 1.35, 0.13], axis: "y", tolerance: [0.65, 1.5], collider: "box", cost: { wood: 2 } }),
    ...variants("rail", 3, { mesh: "beam", size: [2, 0.09, 0.06], tolerance: [0.7, 1.3], cost: { wood: 1 } }),
    ...variants("railShort", 3, { mesh: "beam", size: [0.95, 0.09, 0.06], tolerance: [0.5, 1.5], cost: { wood: 1 } }),
    ...variants("railLong", 3, { mesh: "beam", size: [2.8, 0.1, 0.065], tolerance: [0.8, 1.25], cost: { wood: 2 } }),
    ...Object.assign({}, ...TOPS.map((top) => variants(top, 3, { mesh: "picket", size: [0.155, 1.3, 0.028], axis: "y", tolerance: [0.58, 1.5], options: { top }, cost: { wood: 0.5 } }))),
    ...fieldGates,
  },
  root: {
    type: "group",
    children: [
      {
        type: "along",
        id: "fence",
        spacing: 2,
        post: mixed("post", "post", 3, { height: "height + 0.05", jitter: { rotate: [0.8, 2, 0.8], shade: 0.1 } }, { offset: [0, -0.03, 0] }),
        between: {
          type: "group",
          collider: { size: ["length", "height", 0.12] },
          children: [
            {
              type: "along",
              id: "boards",
              spacing: "0.155 + gap",
              margin: ["(0.155 + gap) / 2", "(0.155 + gap) / 2"],
              upright: true,
              post: { type: "group", children: TOPS.map(boards) },
            },
          ],
        },
        openings: { gate: fieldGate() },
      },
      {
        type: "repeat",
        id: "rails",
        count: 2,
        center: false,
        node: {
          type: "along",
          id: "railLine",
          spacing: 2,
          offset: [0, "height * (0.2 + 0.52 * index)", 0.01],
          between: mixed("rail", ["rail", "railShort", "railLong"], 3, { length: "length", jitter: { shade: 0.1 } }),
        },
      },
    ],
  },
};

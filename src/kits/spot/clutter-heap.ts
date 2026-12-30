// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";

const turn: Node["jitter"] = { rotate: [0, 18, 0], shade: 0.1 };

export const clutterHeap: Kit = {
  id: "clutter-heap",
  version: "1.0.0",
  name: { en: "Clutter heap", de: "Gerümpel" },
  description: {
    en: "Barrels, crates, sacks and baskets, loosely spread without running into each other. Crates are stacked if the spot is high enough.",
    de: "Fässer, Kisten, Säcke und Körbe, locker verteilt, ohne ineinanderzustecken. Kisten werden gestapelt, wenn der Platz hoch genug ist.",
  },
  shape: "spot",
  tags: ["goods", "town"],
  defaultSize: [2.6, 1.2, 1.8],
  params: {
    amount: { type: "number", label: { en: "Amount", de: "Menge" }, min: 0.2, max: 1.5, step: 0.1, default: 1 },
    barrels: { type: "number", label: { en: "Share of barrels", de: "Anteil Fässer" }, min: 0, max: 1, step: 0.05, default: 0.4 },
  },
  parts: {
    barrelA: { mesh: "barrel", size: [0.56, 0.8, 0.56], axis: "y", collider: "box" },
    barrelB: { mesh: "barrel", size: [0.5, 0.68, 0.5], axis: "y", collider: "box", options: { variant: 1 } },
    crateA: { mesh: "crate", size: [0.6, 0.48, 0.5], collider: "box", walkable: true },
    crateB: { mesh: "crate", size: [0.46, 0.38, 0.42], collider: "box", options: { variant: 1 } },
    crateOpen: { mesh: "crate", size: [0.55, 0.36, 0.45], collider: "box", options: { open: true } },
    sackA: { mesh: "sack", size: [0.42, 0.56, 0.36], axis: "y" },
    sackB: { mesh: "sack", size: [0.4, 0.48, 0.38], axis: "y", options: { variant: 1 } },
    basket: { mesh: "basket", size: [0.42, 0.28, 0.42], axis: "y" },
    basketFull: { mesh: "basket", size: [0.4, 0.3, 0.4], axis: "y", options: { filled: "cabbage", variant: 1 } },
    bucket: { mesh: "bucket", size: [0.32, 0.34, 0.32], axis: "y" },
    pot: { mesh: "pot", size: [0.26, 0.34, 0.26], axis: "y" },
  },
  root: {
    // One pile per cell. Cells are at least 0.8 m wide, larger than anything in them, so nothing touches.
    type: "grid",
    id: "piles",
    plane: "floor",
    when: "min(length, width) >= 0.3",
    vars: { tall: "height" },
    cell: ["length / max(1, floor(length / 0.8))", "width / max(1, floor(width / 0.8))"],
    node: {
      type: "group",
      chance: "min(1, amount * 0.75)",
      scale: "min(1, length / 0.8, width / 0.8, tall / 0.8)",
      jitter: { position: ["max(0, length - 0.8) / 2", 0, "max(0, width - 0.8) / 2"], shade: 0.1 },
      children: [
        {
          type: "choice",
          options: [
            { weight: "barrels", node: { type: "choice", options: [{ node: { type: "part", part: "barrelA", jitter: turn } }, { node: { type: "part", part: "barrelB", jitter: turn } }] } },
            {
              weight: "(1 - barrels) * 0.9",
              node: {
                type: "choice",
                options: [
                  { node: { type: "part", part: "crateOpen", jitter: turn } },
                  {
                    weight: 1.5,
                    node: {
                      type: "group",
                      jitter: turn,
                      children: [
                        { type: "part", part: "crateA" },
                        { type: "part", part: "crateB", when: "tall >= 0.9", chance: 0.6, offset: [0, 0.48, 0], jitter: { rotate: [0, 12, 0], position: [0.05, 0, 0.02] } },
                      ],
                    },
                  },
                ],
              },
            },
            {
              weight: 0.6,
              node: {
                type: "repeat",
                count: 2,
                step: [0.38, 0, "random < 0.5 ? 0.38 : -0.38"],
                node: { type: "choice", jitter: { ...turn, rotate: [0, 180, 0] }, options: ["sackA", "sackB", "basket", "basketFull", "bucket", "pot"].map((part) => ({ node: { type: "part", part } })) },
              },
            },
          ],
        },
      ],
    },
  },
};

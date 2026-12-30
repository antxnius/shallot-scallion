// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";

const tumble: Node["jitter"] = { rotate: [14, 180, 14], scale: 0.3, shade: 0.16 };

export const rubble: Kit = {
  id: "rubble",
  version: "1.0.0",
  name: { en: "Rubble", de: "Trümmer" },
  description: {
    en: "Fallen stones on gravel, larger towards the middle, with a few broken timbers. Only the large stones have colliders.",
    de: "Herabgefallene Steine auf Schotter, zur Mitte hin größer, dazwischen zerbrochene Balken. Nur große Steine haben Kollision.",
  },
  shape: "area",
  tags: ["ground", "stone", "ruin"],
  params: {
    amount: { type: "number", label: { en: "Amount", de: "Menge" }, min: 0.2, max: 2, step: 0.1, default: 1 },
    timbers: { type: "boolean", label: { en: "Broken timbers", de: "Zerbrochene Balken" }, default: true },
    ground: { type: "boolean", label: { en: "Gravel", de: "Schotter" }, default: true },
  },
  parts: {
    big: { mesh: "stone", size: [0.75, 0.5, 0.65], collider: "box" },
    bigBlock: { mesh: "block", size: [0.6, 0.32, 0.4], collider: "box" },
    middle: { mesh: "stone", size: [0.38, 0.26, 0.32], options: { variant: 1 } },
    middleBlock: { mesh: "block", size: [0.36, 0.2, 0.24], options: { variant: 1 } },
    small: { mesh: "fieldStone", size: [0.18, 0.1, 0.14], options: { variant: 2 } },
    timber: { mesh: "beam", size: [1.3, 0.16, 0.16] },
    board: { mesh: "plank", size: [1, 0.04, 0.2], options: { variant: 1 } },
  },
  root: {
    type: "group",
    vars: { space: "length * width", fine: "max(0.5, sqrt(space / 6000))" },
    children: [
      { type: "fill", id: "ground", when: "ground", material: "gravel", uv: [1.5, 1.5], soft: "fine", offset: [0, 0.012, 0] },
      {
        type: "scatter",
        id: "big",
        density: "min(amount * 0.45, 2500 / space)",
        minDistance: 0.95,
        margin: 0.5,
        falloff: 1.2,
        node: {
          type: "group",
          offset: [0, -0.1, 0],
          scale: "0.75 + min(edge, 3) * 0.12",
          jitter: tumble,
          children: [{ type: "choice", options: [{ weight: 2, node: { type: "part", part: "big" } }, { node: { type: "part", part: "bigBlock" } }] }],
        },
      },
      {
        type: "scatter",
        id: "timbers",
        when: "timbers",
        density: "min(amount * 0.07, 400 / space)",
        minDistance: 1.8,
        margin: 0.8,
        node: {
          type: "group",
          offset: [0, 0.05, 0],
          jitter: { rotate: [10, 0, 12], shade: 0.2, scale: 0.15 },
          children: [{ type: "choice", options: [{ node: { type: "part", part: "timber" } }, { node: { type: "part", part: "board" } }] }],
        },
      },
      {
        type: "scatter",
        id: "middle",
        density: "min(amount * 1.6, 5000 / space)",
        minDistance: 0.42,
        margin: 0.25,
        falloff: 0.8,
        avoid: [{ node: "big", distance: 0.5 }],
        node: {
          type: "group",
          offset: [0, -0.05, 0],
          jitter: tumble,
          children: [{ type: "choice", options: [{ weight: 2, node: { type: "part", part: "middle" } }, { node: { type: "part", part: "middleBlock" } }] }],
        },
      },
      {
        type: "scatter",
        id: "small",
        density: "min(amount * 3, 8000 / space)",
        minDistance: 0.2,
        margin: 0.15,
        falloff: 0.4,
        avoid: [{ node: "big", distance: 0.38 }, { node: "middle", distance: 0.22 }],
        node: { type: "part", part: "small", offset: [0, -0.02, 0], jitter: tumble },
      },
    ],
  },
};

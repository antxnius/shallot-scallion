// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node, PartDef } from "../../core/types.ts";
import { family, names } from "../face/parts.ts";

const wood: [string, number] = ["wood", 0.02];
const LONG = { sizes: [0.28, 0.5, 0.9, 1.6, 2.8], tolerance: [0.7, 1.35] as [number, number] };
const DEEP = { sizes: [0.25, 0.45, 0.8], tolerance: [0.72, 1.35] as [number, number] };
const side = family("side", { mesh: "plank", axis: "y", variants: 3, cost: wood }, 0.05, LONG, DEEP);
const board = family("board", { mesh: "plank", variants: 3, cost: wood }, LONG, 0.04, DEEP);

const goods: Record<string, PartDef> = {
  potA: { mesh: "pot", size: [0.24, 0.32, 0.24], axis: "y" },
  potB: { mesh: "pot", size: [0.24, 0.26, 0.24], axis: "y", options: { variant: 1 } },
  potC: { mesh: "pot", size: [0.3, 0.18, 0.3], axis: "y", options: { variant: 2 } },
  basket: { mesh: "basket", size: [0.34, 0.24, 0.34], axis: "y" },
  basketFull: { mesh: "basket", size: [0.34, 0.26, 0.34], axis: "y", options: { filled: "bread" } },
  crate: { mesh: "crate", size: [0.36, 0.26, 0.32], options: { open: true } },
  bucket: { mesh: "bucket", size: [0.28, 0.3, 0.28], axis: "y" },
  apples: { mesh: "produce", size: [0.34, 0.18, 0.32], options: { kind: "apples" } },
  bread: { mesh: "produce", size: [0.34, 0.16, 0.32], options: { kind: "bread" } },
};
const pick = (...parts: string[]): Node => ({ type: "choice", options: parts.map((part) => ({ node: { type: "part", part } })) });

export const shelf: Kit = {
  id: "shelf",
  version: "1.0.0",
  name: { en: "Shelf", de: "Regal" },
  description: {
    en: "Standing shelf with goods that always fit between the boards. Longer shelves get more uprights. Up to 1 m deep.",
    de: "Standregal mit Waren, die immer zwischen die Böden passen. Längere Regale bekommen mehr Seitenteile. Bis 1 m tief.",
  },
  shape: "spot",
  tags: ["furniture", "wood", "goods"],
  defaultSize: [1.6, 1.8, 0.4],
  params: {
    shelves: { type: "integer", label: { en: "Shelves", de: "Böden" }, min: 2, max: 6, default: 4 },
    fullness: { type: "number", label: { en: "Fullness", de: "Füllung" }, min: 0, max: 1, step: 0.05, default: 0.7 },
    wares: {
      type: "choice",
      label: { en: "Goods", de: "Waren" },
      options: [
        { value: "pottery", label: { en: "Pottery", de: "Töpferware" } },
        { value: "food", label: { en: "Food", de: "Lebensmittel" } },
        { value: "mixed", label: { en: "Mixed", de: "Gemischt" } },
      ],
      default: "mixed",
    },
  },
  parts: { ...side, ...board, ...goods },
  root: {
    type: "group",
    when: "length >= 0.4 && height >= 0.3 && width >= 0.19",
    vars: { deep: "min(width, 1.05)", levels: "max(2, min(shelves, floor(height / 0.2) + 1))", gapY: "(height - 0.1) / levels" },
    collider: { size: ["length", "height", "deep"] },
    children: [
      {
        type: "along",
        id: "uprights",
        spacing: 1.2,
        margin: [0.025, 0.025],
        post: { type: "part", part: names(side), height: "height", width: "deep", tile: true, jitter: { shade: 0.08 } },
        between: {
          type: "repeat",
          id: "levels",
          count: "levels",
          step: [0, "gapY", 0],
          center: false,
          offset: [0, 0.06, 0],
          node: {
            type: "group",
            children: [
              { type: "part", part: names(board), when: "length >= 0.2", length: "length", width: "deep - 0.02", tile: true, jitter: { shade: 0.1 } },
              {
                type: "repeat",
                offset: [0, 0.04, 0],
                vars: { places: "max(1, floor((length - 0.06) / 0.38))" },
                count: "places",
                step: ["(length - 0.06) / places", 0, 0],
                node: {
                  type: "group",
                  chance: "fullness",
                  scale: "min(1.15, (gapY - 0.07) / 0.34, (deep - 0.03) / 0.38, (length - 0.06) / places / 0.38)",
                  jitter: { rotate: [0, 10, 0], shade: 0.1 },
                  children: [
                    { type: "group", when: "wares == 'pottery'", children: [pick("potA", "potB", "potC")] },
                    { type: "group", when: "wares == 'food'", children: [pick("apples", "bread", "basketFull", "crate")] },
                    { type: "group", when: "wares == 'mixed'", children: [pick("potA", "potB", "potC", "basket", "basketFull", "crate", "bucket", "bread")] },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
  },
};

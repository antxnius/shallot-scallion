// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { family, names } from "../face/parts.ts";

const wood: [string, number] = ["wood", 0.02];
const THICK = { sizes: [0.12, 0.21], tolerance: [0.62, 1.5] as [number, number] };
const LONG = { sizes: [0.28, 0.5, 0.9, 1.6, 2.8], tolerance: [0.7, 1.35] as [number, number] };
const split = family("split", { mesh: "firewood", variants: 3, cost: wood }, { sizes: [0.34, 0.55], tolerance: [0.72, 1.32] }, THICK, THICK);
const log = family("log", { mesh: "log", variants: 3, cost: wood }, LONG, 0.24, 0.24);
const stake = family("stake", { mesh: "post", axis: "y", variants: 3, options: { top: "flat" }, cost: wood }, 0.08, LONG, 0.08);
const cover = family("cover", { mesh: "plank", material: "bark", variants: 3, cost: wood }, LONG, 0.04, { sizes: [0.26], tolerance: [0.62, 1.55] });

export const woodPile: Kit = {
  id: "wood-pile",
  version: "1.0.0",
  name: { en: "Wood pile", de: "Holzstapel" },
  description: {
    en: "Split firewood between stakes, or round logs in a sloping heap. Best up to 6 x 2 x 2 m.",
    de: "Gespaltenes Brennholz zwischen Pfählen oder runde Stämme als schräger Haufen. Am besten bis 6 x 2 x 2 m.",
  },
  shape: "spot",
  tags: ["wood", "goods"],
  defaultSize: [2.4, 1.2, 0.45],
  params: {
    kind: {
      type: "choice",
      label: { en: "Kind", de: "Art" },
      options: [
        { value: "split", label: { en: "Split firewood", de: "Brennholz" } },
        { value: "logs", label: { en: "Round logs", de: "Rundholz" } },
      ],
      default: "split",
    },
    pieceSize: { type: "number", label: { en: "Piece thickness", de: "Scheitdicke" }, min: 0.12, max: 0.22, step: 0.01, default: 0.15, unit: "m" },
    cover: { type: "boolean", label: { en: "Bark cover", de: "Abdeckung aus Rinde" }, default: false },
  },
  parts: { ...split, ...log, ...stake, ...cover },
  root: {
    type: "group",
    children: [
      {
        type: "group",
        id: "firewood",
        when: "kind == 'split' && length >= 0.4 && height >= 0.15 && width >= 0.26",
        vars: { deep: "max(1, round(width / 0.45))", full: "height - (cover ? 0.05 : 0)" },
        collider: { size: ["length", "height", "width"], walkable: true },
        children: [
          {
            type: "repeat",
            count: "deep",
            step: [0, 0, "width / deep"],
            node: {
              type: "stack",
              items: [
                {
                  rise: "full",
                  node: {
                    type: "along",
                    spacing: 100000,
                    margin: [0.08, 0.08],
                    between: {
                      type: "grid",
                      cell: ["pieceSize", "pieceSize * 0.85"],
                      stagger: 0.5,
                      node: {
                        type: "part",
                        part: names(split),
                        chance: "row == rows - 1 && rows > 2 && !cover ? 0.6 : 1",
                        rotate: [0, "random < 0.5 ? 90 : -90", 0],
                        length: "min(width / deep, 0.72) * 0.96",
                        height: "height * 1.06",
                        width: "clamp(length * 1.04, 0.08, 0.31)",
                        jitter: { rotate: [0, 3, 7], position: [0.008, 0, 0.02], shade: 0.16 },
                      },
                    },
                  },
                },
              ],
            },
          },
          {
            type: "repeat",
            count: 2,
            step: ["length - 0.08", 0, 0],
            node: { type: "repeat", count: "deep", step: [0, 0, "width / deep"], node: { type: "part", part: names(stake), when: "height >= 0.2", height: "full", tile: true, jitter: { shade: 0.1 } } },
          },
          {
            type: "repeat",
            when: "cover",
            vars: { strips: "max(1, round(width / 0.26))" },
            count: "strips",
            step: [0, 0, "width / strips"],
            node: { type: "part", part: names(cover), offset: [0, "height - 0.045 + (index % 2) * 0.004", 0], length: "length", width: "width / strips", tile: true, jitter: { shade: 0.12 } },
          },
        ],
      },
      {
        type: "group",
        id: "logs",
        when: "kind == 'logs' && length >= 0.3 && height >= 0.25 && width >= 0.26",
        vars: { across: "max(1, floor(width / 0.25))", layers: "max(1, min(across, floor((height - 0.24) / 0.21 + 1.001)))" },
        children: [
          {
            type: "stack",
            count: "layers",
            items: [
              {
                rise: 0.21,
                node: {
                  type: "group",
                  vars: { layer: "index" },
                  collider: { size: ["length", 0.23, "(across - layer) * 0.245"], walkable: true },
                  children: [
                    {
                      type: "repeat",
                      count: "across - layer",
                      step: [0, 0, 0.245],
                      node: { type: "part", part: names(log), length: "length * 0.95", tile: true, jitter: { shade: 0.14, position: ["length * 0.02", 0, 0] } },
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    ],
  },
};

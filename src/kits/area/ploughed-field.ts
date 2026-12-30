// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { family, names } from "../face/parts.ts";

const ridge = family("ridge", { mesh: "post", material: "soil", options: { top: "flat" }, variants: 3 }, { sizes: [0.5, 1, 2], tolerance: [0.69, 1.46] }, 0.34, { sizes: [0.65], tolerance: [0.68, 1.45] });

export const ploughedField: Kit = {
  id: "ploughed-field",
  version: "1.0.0",
  name: { en: "Ploughed field", de: "Acker" },
  description: {
    en: "Ridges of soil along the first edge, bare or with crops. Very large fields show flat soil only.",
    de: "Erdwälle entlang der ersten Kante, kahl oder bepflanzt. Sehr große Felder zeigen nur flache Erde.",
  },
  shape: "area",
  tags: ["ground", "farm", "nature"],
  params: {
    furrow: { type: "number", label: { en: "Row spacing", de: "Reihenabstand" }, min: 0.5, max: 0.9, step: 0.05, default: 0.7, unit: "m" },
    crop: {
      type: "choice",
      label: { en: "Crop", de: "Bepflanzung" },
      options: [
        { value: "none", label: { en: "Bare", de: "Kahl" } },
        { value: "cabbage", label: { en: "Cabbage", de: "Kohl" } },
        { value: "grain", label: { en: "Grain", de: "Getreide" } },
      ],
      default: "cabbage",
    },
    plantSpacing: { type: "number", label: { en: "Plant spacing", de: "Pflanzenabstand" }, min: 0.3, max: 1.2, step: 0.05, default: 0.5, unit: "m" },
    angle: { type: "number", label: { en: "Direction", de: "Richtung" }, min: 0, max: 90, step: 5, default: 0, unit: "°" },
  },
  parts: {
    ...ridge,
    cabbageA: { mesh: "crop", size: [0.4, 0.3, 0.4], axis: "y", options: { kind: "cabbage", variant: 0 } },
    cabbageB: { mesh: "crop", size: [0.36, 0.26, 0.36], axis: "y", options: { kind: "cabbage", variant: 1 } },
    grainA: { mesh: "crop", size: [0.36, 0.75, 0.36], axis: "y", options: { kind: "grain", variant: 0 } },
    grainB: { mesh: "crop", size: [0.4, 0.68, 0.4], axis: "y", options: { kind: "grain", variant: 1 } },
  },
  root: {
    type: "group",
    vars: { space: "length * width", single: "space / (furrow * 2) < 5000", fine: "max(0.8, sqrt(space / 6000))", plantGap: "max(plantSpacing, space / (furrow * 9000))" },
    children: [
      { type: "fill", id: "soil", material: "soil", uv: [2, 2], soft: "fine", offset: [0, 0.015, 0] },
      {
        type: "grid",
        id: "ridges",
        when: "single",
        mode: "rows",
        cell: [2, "furrow"],
        stagger: 0.5,
        vary: 0.15,
        minPiece: 0.4,
        angle: "angle",
        node: {
          type: "group",
          children: [
            { type: "part", part: names(ridge), when: "length >= 0.35", offset: [0, -0.2, 0], length: "length + 0.03", width: "width * 0.95", tile: true, jitter: { shade: 0.1, position: [0, 0.02, 0.02] } },
            {
              type: "grid",
              when: "crop != 'none' && length >= 0.35",
              plane: "floor",
              cell: ["plantGap", 1000],
              offset: [0, 0.1, 0],
              node: {
                type: "group",
                chance: 0.94,
                jitter: { position: ["min(0.08, length * 0.2)", 0.02, 0.05], rotate: [0, 180, 0], scale: 0.18, shade: 0.12 },
                children: [
                  { type: "choice", when: "crop == 'cabbage'", options: [{ node: { type: "part", part: "cabbageA" } }, { node: { type: "part", part: "cabbageB" } }] },
                  { type: "choice", when: "crop == 'grain'", options: [{ node: { type: "part", part: "grainA" } }, { node: { type: "part", part: "grainB" } }] },
                ],
              },
            },
          ],
        },
      },
    ],
  },
};

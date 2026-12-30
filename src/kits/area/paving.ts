// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { family, names } from "../face/parts.ts";

const range = { sizes: [0.24, 0.52, 1.15], tolerance: [0.65, 1.5] as [number, number] };
const slab = family("slab", { mesh: "slab", variants: 3, cost: ["stone", 0.03] }, range, 0.08, range);
const cobble = family("cobble", { mesh: "cobble", variants: 3, cost: ["stone", 0.03] }, { sizes: [0.16, 0.32], tolerance: [0.6, 1.6] }, 0.1, { sizes: [0.2], tolerance: [0.6, 1.55] });
const curb = family("curb", { mesh: "block", variants: 3, cost: ["stone", 0.03] }, { sizes: [0.32, 0.62], tolerance: [0.65, 1.5] }, 0.2, 0.18);

const curbs = (id: string, on: "outline" | "holes"): Node => ({
  type: "along",
  id,
  when: "curb && single",
  on,
  spacing: 0.6,
  between: { type: "part", part: names(curb), when: "length >= 0.21", offset: [0, -0.11, -0.09], length: "length", tile: true, jitter: { shade: 0.1, position: [0, 0.006, 0] } },
});

export const paving: Kit = {
  id: "paving",
  version: "1.0.0",
  name: { en: "Paving", de: "Pflaster" },
  description: {
    en: "Slabs or cobbles cut to the outline, on gravel, with an optional curb. Very large areas get a painted surface instead of single stones. No colliders: the ground below carries.",
    de: "Platten oder Kopfsteine, am Umriss zugeschnitten, auf Kies, auf Wunsch mit Randsteinen. Sehr große Flächen bekommen eine gemalte Oberfläche statt einzelner Steine. Ohne Kollision: Der Boden darunter trägt.",
  },
  shape: "area",
  tags: ["ground", "stone", "town"],
  params: {
    pattern: {
      type: "choice",
      label: { en: "Pattern", de: "Muster" },
      options: [
        { value: "rough", label: { en: "Uneven slabs", de: "Ungleiche Platten" } },
        { value: "bond", label: { en: "Even slabs, offset", de: "Gleiche Platten, versetzt" } },
        { value: "cobbles", label: { en: "Cobbles", de: "Kopfsteine" } },
      ],
      default: "rough",
    },
    slabSize: { type: "number", label: { en: "Slab size", de: "Plattengröße" }, min: 0.4, max: 0.9, step: 0.05, default: 0.6, unit: "m" },
    angle: { type: "number", label: { en: "Direction", de: "Richtung" }, min: 0, max: 90, step: 5, default: 0, unit: "°" },
    curb: { type: "boolean", label: { en: "Curb", de: "Randsteine" }, default: true },
  },
  parts: { ...slab, ...cobble, ...curb },
  root: {
    type: "group",
    vars: { space: "length * width", single: "space / (pattern == 'cobbles' ? 0.05 : slabSize * slabSize) < 12000", fine: "max(2, sqrt(space / 4000))" },
    children: [
      { type: "fill", id: "bed", when: "single", material: "gravel", uv: [1.5, 1.5], detail: "fine", offset: [0, 0.01, 0] },
      { type: "fill", id: "painted", when: "!single", material: "cobble", uv: [2, 2], detail: "fine", offset: [0, 0.04, 0] },
      {
        type: "grid",
        id: "slabs",
        when: "single && pattern != 'cobbles'",
        mode: "rows",
        fit: "adjust",
        cell: ["slabSize", "slabSize"],
        gap: [0.025, 0.025],
        stagger: 0.5,
        vary: "pattern == 'rough' ? 0.22 : 0",
        minPiece: "slabSize * 0.45",
        angle: "angle",
        node: {
          type: "part",
          part: names(slab),
          when: "length >= 0.16 && width >= 0.16",
          offset: [0, -0.035, 0],
          length: "length",
          width: "width",
          tile: true,
          jitter: { shade: 0.14, position: [0, 0.008, 0], rotate: [0.6, 0, 0.6] },
        },
      },
      {
        type: "grid",
        id: "cobbles",
        when: "single && pattern == 'cobbles'",
        mode: "rows",
        fit: "adjust",
        cell: [0.25, 0.2],
        gap: [0.015, 0.015],
        stagger: 0.5,
        vary: 0.2,
        minPiece: 0.11,
        angle: "angle",
        node: { type: "part", part: names(cobble), when: "length >= 0.1 && width >= 0.12", offset: [0, -0.045, 0], length: "length", width: "width", tile: true, jitter: { shade: 0.18, position: [0, 0.01, 0] } },
      },
      curbs("curb", "outline"),
      curbs("holeCurb", "holes"),
    ],
  },
};

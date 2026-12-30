// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { family, names } from "../face/parts.ts";

const plank = family(
  "plank",
  { mesh: "plank", variants: 3, collider: "box", walkable: true, cost: ["wood", 0.02] },
  { sizes: [0.28, 0.5, 0.9, 1.6, 2.8], tolerance: [0.7, 1.35] },
  0.05,
  { sizes: [0.16, 0.3], tolerance: [0.62, 1.5] },
);
const trim = family("trim", { mesh: "plank", variants: 3, cost: ["wood", 0.02] }, { sizes: [0.28, 0.5, 0.9, 1.6, 2.8], tolerance: [0.7, 1.35] }, 0.06, 0.16);
const beam = family("beam", { mesh: "beam", variants: 3, cost: ["wood", 0.05] }, { sizes: [0.3, 0.55, 1, 1.9], tolerance: [0.7, 1.4] }, 0.16, 0.14);
const stilt = family("stilt", { mesh: "squarePost", axis: "y", variants: 3, collider: "box", cost: ["wood", 0.05] }, 0.16, { sizes: [0.28, 0.5, 1], tolerance: [0.7, 1.4] }, 0.16);

const trims = (id: string, on: "outline" | "holes"): Node => ({
  type: "along",
  id,
  when: "single",
  on,
  ground: "shape",
  spacing: 2.4,
  offset: [0, "rise", 0],
  between: { type: "part", part: names(trim), when: "length >= 0.2", offset: [0, "(index % 2) * 0.004", -0.08], length: "length", tile: true, jitter: { shade: 0.08 } },
});
/** Beams under the edge, on stilts if there is room. Without room for beams the legs reach up to the boards. */
const rims = (id: string, on: "outline" | "holes"): Node => ({
  type: "along",
  id,
  when: "single",
  on,
  ground: "shape",
  spacing: 2,
  offset: [0, "rise - 0.162", 0],
  post: { type: "part", part: names(stilt), vars: { up: "rise >= 0.2 ? 0 : 0.152", leg: "max(rise - 0.17, drop + 0.05) + up" }, when: "leg >= 0.23", offset: [0, "up - leg", 0], height: "leg", tile: true },
  between: { type: "part", part: names(beam), when: "rise >= 0.2 && length >= 0.21", offset: [0, "(index % 2) * 0.004 - 0.004", -0.07], length: "length", tile: true, jitter: { shade: 0.08 } },
});

export const plankFloor: Kit = {
  id: "plank-floor",
  version: "1.0.0",
  name: { en: "Plank floor", de: "Dielenboden" },
  description: {
    en: "Floorboards cut to the outline, flat on the ground or raised on stilts. It keeps the drawn height instead of following the terrain.",
    de: "Dielen, am Umriss zugeschnitten, flach am Boden oder auf Stelzen. Der Boden bleibt auf der gezeichneten Höhe und folgt nicht dem Gelände.",
  },
  shape: "area",
  tags: ["floor", "house", "wood"],
  params: {
    boardWidth: { type: "number", label: { en: "Board width", de: "Dielenbreite" }, min: 0.16, max: 0.3, step: 0.01, default: 0.22, unit: "m" },
    angle: { type: "number", label: { en: "Direction", de: "Richtung" }, min: 0, max: 90, step: 5, default: 0, unit: "°" },
    rise: { type: "number", label: { en: "Height above the ground", de: "Höhe über dem Boden" }, min: 0, max: 1.4, step: 0.05, default: 0, unit: "m" },
  },
  parts: { ...plank, ...trim, ...beam, ...stilt },
  root: {
    type: "group",
    vars: { space: "length * width", single: "space / (boardWidth * 1.8) < 8000" },
    children: [
      {
        type: "grid",
        id: "boards",
        when: "single",
        mode: "rows",
        fit: "adjust",
        ground: "shape",
        cell: [2.4, "boardWidth"],
        gap: [0.006, 0.006],
        stagger: 0.5,
        vary: 0.2,
        minPiece: 0.4,
        angle: "angle",
        offset: [0, "rise", 0],
        node: { type: "part", part: names(plank), when: "length >= 0.2 && width >= 0.1", length: "length", width: "width", tile: true, jitter: { shade: 0.13 } },
      },
      // Closes the joints from below; the trim hides the steps of the board ends.
      { type: "fill", id: "underlay", when: "single", ground: "shape", material: "wood", color: [0.45, 0.4, 0.36], uv: [1, 1], offset: [0, "rise + 0.025", 0] },
      trims("trim", "outline"),
      trims("holeTrim", "holes"),
      { type: "fill", id: "painted", when: "!single", ground: "shape", material: "wood", uv: [1, 1], thickness: 0.05, offset: [0, "rise + 0.05", 0] },
      rims("rim", "outline"),
      rims("holeRim", "holes"),
      // Legs reach down to the terrain, however far that is.
      {
        type: "grid",
        id: "stilts",
        when: "single",
        ground: "shape",
        cell: [2, 2],
        offset: [0, "rise", 0],
        node: { type: "part", part: names(stilt), vars: { leg: "max(rise, drop + 0.05)" }, when: "leg >= 0.4", offset: [0, "-leg", 0], height: "leg - 0.01", tile: true },
      },
    ],
  },
};

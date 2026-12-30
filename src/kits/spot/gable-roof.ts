// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { family, group, names, slopeVars } from "../face/parts.ts";
import type { Parts } from "../face/parts.ts";

const wood: [string, number] = ["wood", 0.02];
const LONG = { sizes: [0.28, 0.5, 0.9, 1.6, 2.8], tolerance: [0.7, 1.35] as [number, number] };

// Coverings lie in courses. Every piece is longer than its course and reaches under the next one.
const thatch = family("thatch", { mesh: "thatch", variants: 3, cost: ["straw", 0.05] }, { sizes: [0.32, 0.75], tolerance: [0.6, 1.62] }, { sizes: [0.4, 0.75], tolerance: [0.68, 1.4] }, 0.16);
const shingle = family("shingle", { mesh: "shingle", variants: 3, cost: ["wood", 0.01] }, { sizes: [0.15, 0.34], tolerance: [0.6, 1.6] }, { sizes: [0.3, 0.52], tolerance: [0.62, 1.35] }, 0.035);
const tile = family("tile", { mesh: "roofTile", variants: 2, cost: ["clay", 0.01] }, { sizes: [0.15, 0.32], tolerance: [0.6, 1.6] }, { sizes: [0.3, 0.52], tolerance: [0.62, 1.35] }, 0.05);
const board = family("board", { mesh: "plank", variants: 3, cost: wood }, LONG, { sizes: [0.24], tolerance: [0.55, 1.8] }, 0.035);
const verge = family("verge", { mesh: "plank", axis: "y", variants: 3, cost: wood }, 0.05, LONG, 0.2);
const tie = family("tie", { mesh: "beam", variants: 3, cost: wood }, LONG, 0.14, 0.16);
const king = family("king", { mesh: "squarePost", axis: "y", cost: wood }, 0.14, { sizes: [0.28, 0.5, 0.9, 1.6, 2.8], tolerance: [0.7, 1.35] }, 0.15);
const saddle = family("saddle", { mesh: "ridge", variants: 2, cost: ["straw", 0.05] }, { sizes: [0.4, 0.8], tolerance: [0.68, 1.45] }, { sizes: [0.22, 0.45], tolerance: [0.65, 1.5] }, 0.6);
const cap = family("cap", { mesh: "ridgeBoard", variants: 2, cost: wood }, { sizes: [0.4, 0.8, 1.6], tolerance: [0.68, 1.45] }, { sizes: [0.11, 0.23], tolerance: [0.65, 1.5] }, 0.3);

/** Courses of small pieces over a slope. Each piece tips by `dip`, so its lower edge lies on the course below. */
const courses = (id: string, parts: Parts, cell: [number, number], dip: number, lift: number): Node => ({
  type: "grid",
  id,
  when: `covering == '${id}' && detailed`,
  mode: "rows",
  cell,
  stagger: 0.5,
  vary: 0.12,
  minPiece: cell[0] * 0.45,
  node: {
    type: "part",
    part: names(parts),
    when: "length >= 0.09",
    vars: { reach: "row == rows - 1 ? 1 : 1.35" },
    offset: [0, 0, lift],
    rotate: [`-57.3 * ${dip} / max(0.1, height * reach)`, 0, 0],
    length: "length",
    height: "height * reach",
    tile: true,
    jitter: { shade: 0.13, rotate: [0.8, 0, 0.8] },
  },
});

/** Closed triangle under the roof: a prism whose ends are the two gable walls. */
const prism = (material: string, value: string, color: [number, number, number]): Node[] => {
  const wall = (across: "length" | "width", when: string, on: "base" | "left"): Node => ({
    type: "strip",
    when: `gable == '${value}' && ${when}`,
    on,
    offset: [on === "left" ? "length / 2" : 0, 0, 0],
    material,
    color,
    uv: [1.5, 1.5],
    step: 1000,
    smooth: false,
    caps: true,
    profile: [
      [`-${across} / 2 + 0.01`, 0],
      [`-${across} / 2 + 0.01`, "lift - 0.01"],
      [0, "height - 0.02"],
      [`${across} / 2 - 0.01`, "lift - 0.01"],
      [`${across} / 2 - 0.01`, 0],
    ],
  });
  return [wall("width", "length >= width", "base"), wall("length", "length < width", "left")];
};

/** Roof with a covering chosen by the param `covering`. The box height is the height of the ridge. */
export function gableRoof(): Node {
  return {
    type: "roof",
    id: "roof",
    style: "gable",
    pitch: "slopeDeg",
    base: "lift",
    overhang: ["overhangGable", "overhangEaves"],
    surface: { material: "wood", color: [0.75, 0.7, 0.65], thickness: 0.06, uv: [1, 1] },
    collider: true,
    slope: group(
      courses("thatch", thatch, [0.7, 0.5], 0.1, 0.14),
      courses("shingles", shingle, [0.28, 0.32], 0.033, 0.035),
      courses("tiles", tile, [0.25, 0.32], 0.04, 0.045),
      {
        type: "grid",
        id: "boards",
        when: "covering == 'boards' && detailed",
        mode: "rows",
        cell: [2.4, 0.24],
        stagger: 0.5,
        vary: 0.15,
        minPiece: 0.5,
        node: { type: "part", part: names(board), when: "length >= 0.2", offset: [0, 0, 0.035], rotate: [-6, 0, 0], length: "length", height: "height * (row == rows - 1 ? 1 : 1.18)", tile: true, jitter: { shade: 0.13 } },
      },
      {
        type: "repeat",
        id: "verge",
        when: "height >= 0.2",
        count: 2,
        step: ["length + 0.01", 0, 0],
        node: { type: "part", part: names(verge), offset: [0, 0, -0.06], height: "height", tile: true, jitter: { shade: 0.08 } },
      },
    ),
    gable: {
      type: "group",
      when: "gable != 'none' && height >= 0.5 && length >= 0.8",
      children: [
        { type: "part", part: names(tie), offset: [0, "-lift", 0], length: "length - 0.3", tile: true, jitter: { shade: 0.08 } },
        { type: "part", part: names(king), when: "height >= 0.6", offset: [0, "0.1 - lift", 0], height: "height + lift - 0.25", tile: true, jitter: { shade: 0.08 } },
      ],
    },
    ridge: group(
      {
        type: "part",
        part: names(saddle),
        when: "covering == 'thatch' && length >= 0.28",
        vars: { deep: "clamp(0.3 * tan(slopeDeg) + 0.1, 0.15, 0.66)" },
        offset: [0, "0.2 / cos(min(slopeDeg, 60)) - deep + 0.09", 0],
        length: "length",
        height: "deep",
        tile: true,
        jitter: { shade: 0.08 },
      },
      {
        type: "part",
        part: names(cap),
        when: "covering != 'thatch' && length >= 0.28",
        vars: { deep: "clamp(0.15 * tan(slopeDeg) + 0.04, 0.075, 0.34)" },
        offset: [0, "0.06 / cos(min(slopeDeg, 60)) - deep + 0.04", 0],
        length: "length",
        height: "deep",
        tile: true,
        jitter: { shade: 0.08 },
      },
    ),
  };
}

export const gableRoofKit: Kit = {
  id: "gable-roof",
  version: "1.0.0",
  name: { en: "Gable roof", de: "Satteldach" },
  description: {
    en: "Place it on top of the walls, sized from wall centre to wall centre. The height of the spot is the height of the ridge; the pitch follows from it. The ridge runs along the longer side.",
    de: "Auf die Oberkante der Wände setzen, Größe von Wandmitte zu Wandmitte. Die Höhe ist die Firsthöhe, daraus folgt die Dachneigung. Der First läuft entlang der längeren Seite.",
  },
  shape: "spot",
  tags: ["roof", "house"],
  defaultSize: [6, 2, 4],
  params: {
    covering: {
      type: "choice",
      label: { en: "Covering", de: "Deckung" },
      options: [
        { value: "thatch", label: { en: "Thatch", de: "Stroh" } },
        { value: "shingles", label: { en: "Shingles", de: "Schindeln" } },
        { value: "tiles", label: { en: "Clay tiles", de: "Tonziegel" } },
        { value: "boards", label: { en: "Boards", de: "Bretter" } },
      ],
      default: "thatch",
    },
    gable: {
      type: "choice",
      label: { en: "Gable walls", de: "Giebelwände" },
      options: [
        { value: "plaster", label: { en: "Plaster", de: "Putz" } },
        { value: "boards", label: { en: "Boards", de: "Bretter" } },
        { value: "none", label: { en: "Open", de: "Offen" } },
      ],
      default: "plaster",
    },
    wallThickness: { type: "number", label: { en: "Thickness of the walls below", de: "Dicke der Wände darunter" }, min: 0, max: 0.6, step: 0.02, default: 0.2, unit: "m" },
    overhangGable: { type: "number", label: { en: "Overhang at the gables", de: "Überstand am Giebel" }, min: 0, max: 0.8, step: 0.05, default: 0.3, unit: "m" },
    overhangEaves: { type: "number", label: { en: "Overhang at the eaves", de: "Überstand an der Traufe" }, min: 0, max: 0.8, step: 0.05, default: 0.35, unit: "m" },
  },
  parts: { ...thatch, ...shingle, ...tile, ...board, ...verge, ...tie, ...king, ...saddle, ...cap },
  root: {
    type: "group",
    // The underside meets the outer top edge of the walls, which lies half a wall outside the box.
    vars: { ...slopeVars("height", "(min(length, width) + wallThickness) / 2"), lift: "wallThickness / 2 * slopeRise / slopeRun", detailed: "length * width * (1 + slopeRise / slopeRun) < 700" },
    children: [gableRoof(), ...prism("plaster", "plaster", [1, 1, 1]), ...prism("wood", "boards", [0.9, 0.85, 0.8])],
  },
};

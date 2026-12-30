// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Everything the framed walls share: posts, plates, jambs, doors, windows and colliders.
//
// Pieces that meet have different thicknesses, so no two faces lie in the same plane:
// infill 0.10 < brace 0.13 < rail 0.16 < post 0.18 < plate 0.20 < end post 0.21 < start post 0.22.
// Where the end of one wall meets the start of the next, the thicker start post swallows the end
// post. That closes corners of any angle without the walls knowing of each other.

import type { Node, Num, Param } from "../../core/types.ts";
import { family, group, names, nothing, slopeVars } from "./parts.ts";
import type { Parts } from "./parts.ts";

/** Longer than any wall: one span per section between two openings. */
const WHOLE = 100000;

const TIMBER = { sizes: [0.25, 0.39, 0.6, 0.93, 1.45, 2.25, 3.4], tolerance: [0.8, 1.25] as [number, number] };
const wood: [string, number] = ["wood", 0.05];

export const post = family("post", { mesh: "squarePost", axis: "y", variants: 3, cost: wood }, 0.16, TIMBER, 0.18);
const startPost = family("startPost", { mesh: "squarePost", axis: "y", variants: 3, cost: wood }, 0.22, TIMBER, 0.22);
const endPost = family("endPost", { mesh: "squarePost", axis: "y", variants: 3, cost: wood }, 0.21, TIMBER, 0.21);
export const plate = family("plate", { mesh: "beam", variants: 3, cost: wood }, TIMBER, 0.18, 0.2);
export const rail = family("rail", { mesh: "beam", variants: 3, cost: wood }, TIMBER, 0.14, 0.16);
const brace = family("brace", { mesh: "beam", variants: 3, cost: wood }, { sizes: [0.45, 0.8, 1.4, 2.5], tolerance: [0.75, 1.34] }, 0.14, 0.13);
/** Fills the low strip above or below an opening. */
const lintel = {
  ...family("lintelThin", { mesh: "beam", cost: wood }, { sizes: [0.5, 1.2], tolerance: [0.64, 1.56] }, { sizes: [0.07], tolerance: [0.5, 1.45] }, 0.2),
  ...family("lintel", { mesh: "beam", cost: wood }, { sizes: [0.5, 1.2], tolerance: [0.64, 1.56] }, { sizes: [0.15, 0.28], tolerance: [0.66, 1.36] }, 0.2),
};

const leaf = family(
  "door",
  { mesh: "door", axis: "y", variants: 2, cost: ["wood", 0.03] },
  { sizes: [0.62, 0.95, 1.4], tolerance: [0.8, 1.25] },
  { sizes: [1.4, 2.1, 3.1], tolerance: [0.8, 1.25] },
  0.09,
);
const lattice = family("lattice", { mesh: "window", cost: ["wood", 0.05] }, { sizes: [0.5, 0.8], tolerance: [0.78, 1.33] }, { sizes: [0.5, 0.8], tolerance: [0.78, 1.33] }, 0.08);
const shutter = family(
  "shutter",
  { mesh: "shutter", axis: "y", variants: 2, cost: ["wood", 0.03] },
  { sizes: [0.25, 0.42, 0.7], tolerance: [0.76, 1.32] },
  { sizes: [0.5, 0.85, 1.4], tolerance: [0.76, 1.32] },
  0.05,
);

/** Doors, lattices and shutters, also used by the stone wall. */
export const fittings: Parts = { ...leaf, ...lattice, ...shutter };
/** Timbers of every framed wall. */
export const timbers: Parts = { ...startPost, ...endPost, ...post, ...plate, ...rail, ...brace, ...lintel };

export const fittingParams: Record<string, Param> = {
  doors: {
    type: "choice",
    label: { en: "Doors", de: "Türen" },
    options: [
      { value: "open", label: { en: "Standing open", de: "Stehen offen" } },
      { value: "closed", label: { en: "Closed (no collider)", de: "Geschlossen (ohne Kollision)" } },
      { value: "none", label: { en: "Frame only", de: "Nur Rahmen" } },
    ],
    default: "open",
  },
  windows: {
    type: "choice",
    label: { en: "Windows", de: "Fenster" },
    options: [
      { value: "lattice", label: { en: "Lattice", de: "Gitter" } },
      { value: "shutters", label: { en: "Shutters", de: "Läden" } },
      { value: "both", label: { en: "Lattice and shutters", de: "Gitter und Läden" } },
      { value: "none", label: { en: "Frame only", de: "Nur Rahmen" } },
    ],
    default: "both",
  },
};

/** One hinged leaf. side -1 hangs on the left, 1 on the right. `z` is the front of the wall. */
function hinged(parts: string[], side: -1 | 1, leaves: Num, z: Num, turn: number): Node {
  return {
    type: "group",
    // The hinge stands beside the opening, so an open leaf leaves the full width free.
    offset: [side < 0 ? "-length / 2 - 0.06" : "length / 2 + 0.06", 0, z],
    rotate: [0, side < 0 ? -turn : turn - 180, 0],
    vars: { leafWidth: `length / ${leaves} - 0.02` },
    children: [{ type: "part", part: parts, offset: ["leafWidth / 2", 0.02, 0], length: "leafWidth", height: "height - 0.04" }],
  };
}

export function doorLeaves(z: Num): Node {
  const doors = names(leaf);
  return {
    type: "group",
    when: "height >= 1.2 && height <= 3.8 && length >= 0.55 && length <= 3.4",
    vars: { leaves: "length > 1.6 ? 2 : 1" },
    children: [
      { type: "group", when: "doors == 'open'", children: [hinged(doors, -1, "leaves", z, 100), { type: "group", when: "leaves == 2", children: [hinged(doors, 1, "leaves", z, 105)] }] },
      {
        type: "repeat",
        when: "doors == 'closed'",
        count: "leaves",
        step: ["length / leaves", 0, 0],
        node: { type: "part", part: doors, offset: [0, 0.02, 0], length: "length / leaves - 0.02", height: "height - 0.04" },
      },
    ],
  };
}

export function windowFittings(z: Num): Node {
  const wings = names(shutter);
  return group(
    {
      type: "grid",
      when: "(windows == 'lattice' || windows == 'both') && length >= 0.4 && height >= 0.4",
      cell: [0.7, 0.7],
      openings: "ignore",
      node: { type: "part", part: names(lattice), length: "length", height: "height" },
    },
    {
      type: "group",
      when: "(windows == 'shutters' || windows == 'both') && length >= 0.44 && length <= 1.85 && height >= 0.45 && height <= 1.85",
      children: [hinged(wings, -1, 2, z, 110), hinged(wings, 1, 2, z, 115)],
    },
  );
}

/** Hands a different height to the node inside. */
const withHeight = (height: Num, y: Num, node: Node, when?: Num): Node => ({ type: "stack", ...(when === undefined ? {} : { when }), offset: [0, y, 0], items: [{ rise: height, node }] });

/** A straight timber across the current box; `up` 1 rises to the right, -1 to the left. */
export function diagonal(up: Num, z = 0): Node {
  return {
    type: "along",
    spacing: WHOLE,
    // Half a timber of room on all sides, so that the square ends stay inside the box.
    margin: [0.07, 0.07],
    height: "height - 0.14",
    between: {
      type: "part",
      part: names(brace),
      vars: { ...slopeVars("height", "length"), lean: `slopeDeg * (${up})` },
      offset: ["sin(lean) * 0.07", "height / 2 - cos(lean) * 0.07 + 0.07", z],
      rotate: [0, 0, "lean"],
      length: "sqrt(length * length + height * height)",
      tile: true,
      jitter: { shade: 0.08 },
    },
  };
}

export type FrameOptions = {
  /** Fills one cell between two posts and two rails. */
  cell?: Node;
  /** Fills a whole section between two openings, behind the posts. */
  sheet?: Node;
};

/** Root node of a framed wall. The kit needs the params bay, railSpacing, braces, doors and windows. */
export function framedWall({ cell, sheet }: FrameOptions): Node {
  const shade = { shade: 0.08 };
  const beam = (part: Parts, y: Num, length: Num = "length"): Node => ({ type: "part", part: names(part), when: "length >= 0.25", offset: [0, y, 0], length, tile: true, jitter: shade });

  // One field of the frame: cells one above the other with rails between them.
  const field = (braced: boolean): Node => ({
    type: "stack",
    count: "max(1, ceil(height / railSpacing - 0.01))",
    vars: { bay_: "index" },
    items: [
      {
        rise: "height / count",
        node: group(
          // Ends inside the posts, so that nothing shows in the side of an opening.
          { type: "group", when: "index > 0", children: [beam(rail, -0.07, "length - 0.05")] },
          ...(cell ? [{ type: "group", when: "length >= 0.24", children: [cell] } as Node] : []),
          ...(braced
            ? [
                {
                  type: "group",
                  when: "length >= 0.4 && height >= 0.4",
                  children: [
                    { type: "group", when: "braces == 'zigzag'", children: [diagonal("(bay_ + index) % 2 == 0 ? 1 : -1")] },
                    { type: "group", when: "braces == 'cross' && index == 0", children: [diagonal(1), diagonal(-1, 0.004)] },
                  ],
                } as Node,
              ]
            : []),
        ),
      },
    ],
  });

  // Pieces above each other meet without a gap; only the topmost stays below the plate.
  const jambs = (top: Num): Node => ({
    type: "repeat",
    when: "height >= 0.24",
    count: 2,
    step: ["length + 0.16", 0, 0],
    node: { type: "part", part: names(post), height: top, tile: true, jitter: shade },
  });

  // Wall above or below an opening. Too low for a frame, it becomes one solid timber.
  const band = (over: boolean): Node => ({
    type: "group",
    collider: { size: ["length", "height", 0.18] },
    children: [
      { type: "part", part: names(lintel), when: "height < 0.34 && height >= 0.05", length: "length", height: over ? "height - 0.01" : "height", tile: true, misfit: "clamp", jitter: shade },
      {
        type: "group",
        when: "height >= 0.34",
        children: [
          beam(over ? plate : rail, over ? "height - 0.19" : "height - 0.14"),
          beam(over ? rail : plate, 0),
          ...(sheet ? [withHeight("height - 0.06", 0.03, sheet)] : []),
          withHeight("height - 0.1", 0.05, {
            type: "along",
            spacing: "bay",
            start: nothing,
            end: nothing,
            post: { type: "part", part: names(post), height: "height", tile: true, jitter: shade },
            between: field(false),
          }),
        ],
      },
      jambs(over ? "height - 0.02" : "height"),
    ],
  });

  return {
    type: "group",
    children: [
      {
        type: "along",
        id: "section",
        spacing: WHOLE,
        between: {
          type: "group",
          collider: { size: ["length", "height", 0.18] },
          children: [beam(plate, 0), beam(plate, "height - 0.19"), ...(sheet ? [withHeight("height - 0.06", 0.03, sheet, "length >= 0.2")] : [])],
        },
        openings: {
          door: group(jambs("height"), doorLeaves(0.15)),
          window: group(jambs("height"), windowFittings(0.13)),
          gap: jambs("height"),
          over: band(true),
          under: band(false),
        },
      },
      {
        type: "along",
        id: "frame",
        spacing: "bay",
        start: { type: "group", collider: { size: [0.22, "height", 0.22] }, children: [{ type: "part", part: names(startPost), height: "height", tile: true }] },
        end: { type: "group", collider: { size: [0.21, "height", 0.21] }, children: [{ type: "part", part: names(endPost), height: "height - 0.005", tile: true }] },
        edge: nothing,
        post: { type: "part", part: names(post), height: "height - 0.03", tile: true, jitter: shade },
        between: {
          type: "group",
          children: [
            withHeight("height - 0.1", 0.05, field(true)),
            {
              type: "group",
              when: "braces == 'ends' && length >= 0.4 && height >= 0.7 && (index == 0 || index == count - 1)",
              vars: { side: "index == 0 ? -1 : 1" },
              children: [withHeight("height - 0.2", 0.1, diagonal("side"))],
            },
          ],
        },
      },
    ],
  };
}

export const frameParams = (bay: number, railSpacing: number, braces: string): Record<string, Param> => ({
  bay: { type: "number", label: { en: "Post spacing", de: "Pfostenabstand" }, min: 0.8, max: 2.4, step: 0.1, default: bay, unit: "m" },
  railSpacing: { type: "number", label: { en: "Largest rail spacing", de: "Größter Riegelabstand" }, min: 0.8, max: 2, step: 0.1, default: railSpacing, unit: "m" },
  braces: {
    type: "choice",
    label: { en: "Braces", de: "Streben" },
    options: [
      { value: "none", label: { en: "None", de: "Keine" } },
      { value: "ends", label: { en: "At the ends", de: "An den Enden" } },
      { value: "zigzag", label: { en: "Zigzag", de: "Zickzack" } },
      { value: "cross", label: { en: "Crosses below", de: "Kreuze unten" } },
    ],
    default: braces,
  },
});

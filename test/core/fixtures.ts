// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Layout, LayoutPart, Node, Shape, ShapeType, Vec3 } from "../../src/core/index.ts";
import { toleranceOf } from "../../src/core/index.ts";

export const parts: Kit["parts"] = {
  post: { mesh: "post", size: [0.12, 1.2, 0.12], axis: "y", collider: "box", cost: { wood: 1 } },
  rail: { mesh: "rail", size: [2, 0.1, 0.06], cost: { wood: 2 } },
  railShort: { mesh: "rail", size: [1, 0.1, 0.06], cost: { wood: 1 } },
  picket: { mesh: "plank", size: [0.1, 1, 0.03], axis: "y" },
  gate: { mesh: "gate", size: [1.2, 1, 0.08], tolerance: [0.7, 1.4] },
  beam: { mesh: "beam", size: [1, 0.16, 0.16], tolerance: [0.8, 1.25] },
  panel: { mesh: "panel", size: [1, 1, 0.1], tolerance: { length: [0.1, 3], height: [0.1, 4] } },
  slab: { mesh: "slab", size: [0.5, 0.06, 0.5], tolerance: { length: [0.7, 1.3], width: [0.7, 1.3] }, collider: "box", walkable: true },
  bush: { mesh: "bush", size: [0.6, 0.6, 0.6] },
};

export function kitOf(shape: ShapeType, root: Node, more: Partial<Kit> = {}): Kit {
  return { id: "test", version: "1.0.0", name: { en: "Test" }, shape, parts, root, ...more };
}

export const fence: Kit = kitOf(
  "line",
  {
    type: "along",
    id: "fence",
    spacing: "spacing",
    post: { type: "part", id: "post", part: "post", jitter: { rotate: [2, 180, 2], shade: 0.1 } },
    between: {
      type: "group",
      children: [
        { type: "part", id: "low", part: ["rail", "railShort"], length: "length", offset: [0, 0.3, 0], tile: true },
        { type: "part", id: "high", part: ["rail", "railShort"], length: "length", offset: [0, 0.8, 0], tile: true, jitter: { rotate: [0, 0, 1] } },
        {
          type: "along",
          id: "pickets",
          when: "pickets",
          spacing: 0.15,
          upright: true,
          margin: [0.1, 0.1],
          post: { type: "part", part: "picket", jitter: { shade: 0.2, position: [0.01, 0, 0] } },
        },
      ],
    },
    openings: { gate: { type: "part", id: "gate", part: "gate", length: "length" } },
  },
  {
    id: "fence",
    params: {
      spacing: { type: "number", min: 1, max: 3, step: 0.1, default: 2 },
      pickets: { type: "boolean", default: false },
      style: { type: "choice", options: [{ value: "plain" }, { value: "fancy" }], default: "plain" },
    },
  },
);

export const timber: Kit = kitOf(
  "face",
  {
    type: "group",
    children: [
      {
        type: "along",
        id: "frame",
        spacing: 1,
        post: { type: "part", part: "post", tile: true, height: "height" },
        between: { type: "part", id: "infill", part: "panel", length: "length", height: "height" },
        openings: {
          over: { type: "part", id: "over", part: "panel", length: "length", height: "height" },
          under: { type: "part", id: "under", part: "panel", length: "length", height: "height" },
        },
      },
      { type: "grid", id: "stones", mode: "rows", cell: [0.6, 0.3], stagger: 0.5, node: { type: "part", part: "panel", length: "length", height: "height" } },
    ],
  },
  { id: "timber" },
);

export const paving: Kit = kitOf(
  "area",
  {
    type: "group",
    children: [
      { type: "fill", id: "ground", material: "dirt", uv: [2, 2], detail: 2, soft: 0.5, offset: [0, -0.02, 0] },
      { type: "grid", id: "slabs", cell: [0.5, 0.5], gap: [0.03, 0.03], stagger: 0.5, node: { type: "part", part: "slab", jitter: { rotate: [0, 3, 0], shade: 0.15 } } },
      { type: "scatter", id: "bushes", density: 0.3, minDistance: 1, margin: 0.4, falloff: 1, node: { type: "part", part: "bush", jitter: { scale: 0.3 } } },
    ],
  },
  { id: "paving" },
);

export const stall: Kit = kitOf(
  "spot",
  {
    type: "group",
    children: [
      { type: "along", on: "outline", spacing: 3, post: { type: "part", part: "post", tile: true, height: "height" } },
      {
        type: "roof",
        id: "roof",
        style: "gable",
        pitch: 35,
        overhang: [0.3, 0.4],
        surface: { material: "straw", thickness: 0.1 },
        gable: { type: "grid", cell: [0.2, 0.2], mode: "rows", node: { type: "part", part: "panel", length: "length", height: "height" } },
        ridge: { type: "part", part: "beam", length: "length", tile: true },
        collider: true,
      },
    ],
  },
  { id: "stall" },
);

export const road: Kit = kitOf(
  "line",
  {
    type: "group",
    children: [
      { type: "strip", id: "surface", material: "dirt", width: "width", wobble: { amount: 0.4, scale: 3 }, soft: 0.4, uv: [2, 2], collider: true, walkable: true },
      { type: "scatter", id: "grass", density: 0.5, width: "width", node: { type: "part", part: "bush", scale: 0.4 } },
    ],
  },
  { id: "road", params: { width: { type: "number", min: 1, max: 6, step: 0.5, default: 3 } } },
);

export const line = (...points: Vec3[]): Shape => ({ type: "line", points });
export const straightLine = (length: number): Shape => line([0, 0, 0], [length, 0, 0]);
export const area = (...points: [number, number][]): Shape => ({ type: "area", points: points.map(([x, z]) => [x, 0, z]) });

export const examples: [string, Kit, Shape][] = [
  ["fence", fence, { type: "line", points: [[0, 0, 0], [11.3, 0.8, 0], [11.3, 1, 7], [3, 0, 12]], openings: [{ at: 5, width: 1.3, kind: "gate" }] }],
  ["timber", timber, { type: "face", origin: [1, 0, 2], angle: 30, length: 7.3, height: 2.6, openings: [{ x: 1, y: 0, width: 1, height: 2, kind: "door" }, { x: 4, y: 1, width: 1.1, height: 1, kind: "window" }] }],
  ["paving", paving, { type: "area", points: [[0, 0, 0], [9, 0, 1], [8, 0, 8], [2, 0, 6]], holes: [[[3, 0, 3], [4, 0, 3], [4, 0, 4], [3, 0, 4]]] }],
  ["stall", stall, { type: "spot", position: [5, 1, 5], angle: 45, size: [3, 2.2, 2] }],
  ["road", road, { type: "line", points: [[0, 0, 0], [10, 0, 3], [20, 0, -4], [30, 1, 0]], smooth: true }],
];

export function find(l: Layout, name: string): LayoutPart {
  const p = l.parts.find((x) => x.part === name);
  if (!p) throw new Error(`no part ${name} in the layout`);
  return p;
}

export function at(p: LayoutPart, i: number): Vec3 {
  return [p.positions[i * 3], p.positions[i * 3 + 1], p.positions[i * 3 + 2]];
}

export function positionsOf(l: Layout, name: string): Vec3[] {
  const p = l.parts.find((x) => x.part === name);
  return p ? Array.from({ length: p.count }, (_, i) => at(p, i)) : [];
}

/** Largest deviation from the allowed scale over all parts (0 = nothing is stretched too far). */
export function worstStretch(kit: Kit, l: Layout): number {
  let worst = 0;
  for (const p of l.parts) {
    const ranges = toleranceOf(kit.parts[p.part]);
    for (let i = 0; i < p.count * 3; i++) {
      const [lo, hi] = ranges[i % 3];
      worst = Math.max(worst, lo - p.scales[i], p.scales[i] - hi);
    }
  }
  return worst;
}

export function warningCodes(l: Layout): string[] {
  return l.warnings.map((w) => w.code);
}

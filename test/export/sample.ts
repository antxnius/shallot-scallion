// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { generate, prepareKit } from "../../src/core/index.ts";
import type { Kit, LineShape } from "../../src/core/index.ts";
import type { Structure } from "../../src/export/index.ts";

/** Everything the exports have to handle: tilted, scaled and tinted parts, a surface and a soft one. */
export const kit: Kit = {
  id: "export-test",
  version: "1.0.0",
  name: { en: "Test, fence", de: "Testzaun" },
  shape: "line",
  parts: {
    post: { mesh: "post", size: [0.12, 1.2, 0.12], axis: "y", tolerance: [0.7, 1.4], collider: "box", cost: { wood: 1 }, name: { en: "Post", de: "Pfosten" } },
    rail: { mesh: "rail", size: [2, 0.1, 0.06], tolerance: [0.5, 1.5], tint: [0.8, 0.9, 1], cost: { wood: 0.5 }, name: { en: "=1+1", de: "Riegel" } },
  },
  root: {
    type: "group",
    children: [
      { type: "strip", id: "road", material: "dirt", width: 2, soft: 0.4, uv: [2, 2] },
      { type: "strip", id: "edge", material: "stone", width: 0.3, offset: [0, 0.1, 1.5], cost: { stone: 1 } },
      {
        type: "along",
        id: "fence",
        spacing: 2,
        post: { type: "part", part: "post", jitter: { rotate: [4, 180, 4], shade: 0.2 }, height: 1.4 },
        between: { type: "part", part: "rail", length: "length", offset: [0, 0.8, 0], jitter: { shade: 0.2 } },
      },
    ],
  },
};

export const prepared = prepareKit(kit);
export const line: LineShape = { type: "line", points: [[0, 0, 0], [9, 0.8, 1], [12, 0, 9]] };

export function structure(shape: LineShape = line, seed = 7): Structure {
  return { kit: prepared, layout: generate(prepared, shape, { seed }) };
}

export const near = (a: number, b: number, tolerance = 1e-4): boolean => Math.abs(a - b) <= tolerance;

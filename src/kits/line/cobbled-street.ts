// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { flat, mixed, number, tufts, variants, verge, yes } from "./helpers.ts";

const kerb = (sign: string, name: string): Node => ({
  type: "along",
  id: `kerb${name}`,
  when: "kerb",
  offset: [0, -0.1, `${sign}(width / 2 + 0.07)`],
  spacing: 0.5,
  between: mixed(`kerbStone${name}`, "kerb", 3, { length: "length - 0.02", jitter: { position: [0, 0.015, 0.015], rotate: [2, 2, 1], shade: 0.1 } }, { when: "length > 0.28" }),
});

export const cobbledStreet: Kit = {
  id: "cobbled-street",
  version: "1.0.0",
  name: { en: "Cobbled street", de: "Kopfsteinpflaster" },
  description: { en: "Courses of domed stones that follow every bend, with kerb stones.", de: "Reihen gewölbter Steine, die jeder Biegung folgen, mit Bordsteinen." },
  shape: "line",
  tags: ["path", "stone", "ground", "smooth"],
  params: {
    width: number("Width", "Breite", 1, 6, 0.1, 2.6),
    stone: number("Stone size", "Steingröße", 0.2, 0.36, 0.02, 0.28),
    kerb: yes("Kerb stones", "Bordsteine", true),
    missing: number("Missing stones", "Fehlende Steine", 0, 0.4, 0.01, 0.02, ""),
    grass: number("Grass at the edge", "Gras am Rand", 0, 8, 0.5, 1.5, "/m²"),
  },
  parts: {
    ...variants("cobble", 3, { mesh: "cobble", size: [0.28, 0.12, 0.27], tolerance: { length: [0.65, 1.6], width: [0.72, 1.35] }, cost: { stone: 0.1 } }),
    ...variants("cobbleSmall", 3, { mesh: "cobble", size: [0.18, 0.11, 0.2], tolerance: { length: [0.5, 1.35], width: [0.75, 1.5] }, cost: { stone: 0.1 } }),
    ...variants("kerb", 3, { mesh: "block", size: [0.5, 0.24, 0.16], tolerance: [0.6, 1.5], cost: { stone: 0.5 } }),
    ...tufts,
  },
  root: {
    type: "group",
    children: [
      { type: "strip", id: "bed", material: "gravel", color: [0.72, 0.68, 0.62], profile: flat("width + 0.3"), uv: [1.5, 1.5], step: 0.8, soft: 0.12, offset: [0, 0.025, 0] },
      {
        // One course after the other, parallel to the line: corners are mitred, nothing overlaps.
        type: "repeat",
        id: "courses",
        count: "max(3, round(width / stone))",
        center: false,
        node: {
          type: "along",
          id: "course",
          vars: { course: "index", pitch: "width / count" },
          offset: [0, 0, "(course + 0.5) * pitch - width / 2"],
          spacing: "stone * 1.05",
          margin: ["mod(course, 2) * stone * 0.5", 0],
          between: mixed("cobble", ["cobble", "cobbleSmall"], 3, { length: "length - 0.02", width: "pitch - 0.02", jitter: { position: [0.01, 0.012, 0.008], rotate: [4, 5, 4], shade: 0.16 } }, { offset: [0, -0.055, 0], chance: "1 - missing", when: "length > 0.13" }),
        },
      },
      kerb("-", "Left"),
      kerb("", "Right"),
      verge("grass", "width / 2 + 0.3", 0.35, "grass", 0.8),
    ],
  },
};

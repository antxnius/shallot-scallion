// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { flat, mixed, number, tufts, variants, verge, yes } from "./helpers.ts";

export const dirtPath: Kit = {
  id: "dirt-path",
  version: "1.0.0",
  name: { en: "Dirt path", de: "Trampelpfad" },
  description: { en: "Worn earth with uneven edges, grass on both sides and a few stones.", de: "Ausgetretene Erde mit unregelmäßigem Rand, Gras an den Seiten und ein paar Steinen." },
  shape: "line",
  tags: ["path", "ground", "smooth"],
  params: {
    width: number("Width", "Breite", 0.6, 5, 0.1, 1.8),
    ruts: yes("Cart ruts", "Karrenspuren", false),
    grass: number("Grass at the edge", "Gras am Rand", 0, 8, 0.5, 3, "/m²"),
    stones: number("Stones", "Steine", 0, 2, 0.1, 0.4, "/m²"),
  },
  parts: {
    ...tufts,
    ...variants("pebble", 3, { mesh: "stone", size: [0.16, 0.08, 0.13] }),
  },
  root: {
    type: "group",
    children: [
      { type: "strip", id: "earth", material: "dirt", profile: flat("width + 0.4"), uv: [2, 2], step: 0.8, soft: 0.45, wobble: { amount: "min(0.35, width * 0.18)", scale: 1.7 }, offset: [0, 0.02, 0] },
      { type: "strip", id: "trodden", when: "ruts == 0", material: "dirt", color: [0.82, 0.8, 0.78], profile: flat("width * 0.5"), uv: [2, 2], step: 0.8, soft: "width * 0.2", wobble: { amount: "width * 0.08", scale: 2.3 }, offset: [0, 0.03, 0] },
      { type: "strip", id: "rutLeft", when: "ruts", material: "mud", width: 0.34, uv: [2, 2], step: 0.8, soft: 0.12, wobble: { amount: 0.07, scale: 1.3 }, offset: [0, 0.03, "-min(0.65, width * 0.32)"] },
      { type: "strip", id: "rutRight", when: "ruts", material: "mud", width: 0.34, uv: [2, 2], step: 0.8, soft: 0.12, wobble: { amount: 0.07, scale: 1.3 }, offset: [0, 0.03, "min(0.65, width * 0.32)"] },
      { type: "scatter", id: "pebbles", when: "stones > 0", density: "stones", width: "width + 0.2", minDistance: 0.3, node: mixed("pebble", "pebble", 3, { jitter: { shade: 0.12 } }, { offset: [0, -0.02, 0], jitter: { scale: 0.45 } }) },
      verge("grass", "width / 2 + 0.15", 0.55, "grass"),
    ],
  },
};

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { flat, mixed, number, tufts, variants, verge } from "./helpers.ts";

const sleeper = (sign: string, name: string): Node => ({
  type: "along",
  id: `sleeper${name}`,
  offset: [0, -0.16, `${sign}(width * 0.36)`],
  spacing: 2.4,
  between: mixed(`sleeperLog${name}`, ["sleeper", "sleeperShort"], 2, { length: "length + 0.15", tile: true, jitter: { rotate: [0, 1, 0] } }),
});

export const corduroyRoad: Kit = {
  id: "corduroy-road",
  version: "1.0.0",
  name: { en: "Corduroy road", de: "Knüppeldamm" },
  description: { en: "Logs laid side by side across wet ground. Looks best on gentle bends.", de: "Quer gelegte Stämme über nassem Boden. Am schönsten in sanften Bögen." },
  shape: "line",
  tags: ["path", "wood", "ground", "smooth"],
  params: {
    width: number("Width", "Breite", 1.2, 4, 0.1, 2.4),
    log: number("Log distance", "Stammabstand", 0.2, 0.4, 0.01, 0.23),
    ragged: number("Uneven ends", "Ungleiche Enden", 0, 0.4, 0.05, 0.15),
    grass: number("Grass at the edge", "Gras am Rand", 0, 8, 0.5, 2.5, "/m²"),
  },
  parts: {
    ...variants("log", 3, { mesh: "log", size: [2.4, 0.22, 0.22], tolerance: [0.75, 1.25], cost: { wood: 1 } }),
    ...variants("logShort", 3, { mesh: "log", size: [1.5, 0.2, 0.21], tolerance: [0.75, 1.25], cost: { wood: 1 } }),
    ...variants("logLong", 3, { mesh: "log", size: [3.6, 0.24, 0.23], tolerance: [0.8, 1.25], cost: { wood: 2 } }),
    ...variants("sleeper", 2, { mesh: "log", size: [2.4, 0.2, 0.2], tolerance: [0.6, 1.3], cost: { wood: 1 } }),
    ...variants("sleeperShort", 2, { mesh: "log", size: [1.1, 0.2, 0.2], tolerance: [0.5, 1.35], cost: { wood: 1 } }),
    ...tufts,
  },
  root: {
    type: "group",
    children: [
      { type: "strip", id: "mud", material: "mud", profile: flat("width + 0.9"), uv: [2, 2], step: 0.8, soft: 0.4, wobble: { amount: 0.3, scale: 1.8 }, offset: [0, 0.015, 0] },
      sleeper("-", "Left"),
      sleeper("", "Right"),
      {
        type: "along",
        id: "logs",
        spacing: "log",
        cornerAngle: 179,
        margin: ["log / 2", "log / 2"],
        post: mixed("log", ["log", "logShort", "logLong"], 3, {
          length: "width + (rand(1) - 0.5) * ragged",
          rotate: [0, "rand(3) < 0.5 ? 90 : -90", 0],
          jitter: { rotate: [0, 1.5, 0.8], shade: 0.15 },
        }, { offset: [0, -0.09, "(rand(2) - 0.5) * ragged"], jitter: { position: [0.008, 0.012, 0] } }),
        between: { type: "group", id: "deck", children: [], collider: { size: ["length", 0.12, "width"], walkable: true } },
      },
      verge("grass", "width / 2 + 0.35", 0.5, "grass"),
    ],
  },
};

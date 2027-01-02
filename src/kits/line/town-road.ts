// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { mixed, number, select, tufts, yes } from "./helpers.ts";

const ends = (en: string, de: string) => select(en, de, [["straight", "Straight", "Gerade"], ["round", "Round", "Rund"], ["turn", "Turning place", "Wendeplatz"]], "straight");
/** Width of the pavement on one side. */
const pavement = (side: string): string => `(pavement == 'both' || pavement == '${side}' || (pavement == 'auto' && surface != 'earth') ? pavementWidth : 0)`;
const grass = (sign: string, name: string, side: string): Node => ({
  type: "scatter",
  id: `grass${name}`,
  when: "grass > 0",
  offset: [0, 0, `${sign}(width / 2 + ${pavement(side)} + 0.3)`],
  width: 0.45,
  density: "grass",
  minDistance: 0.22,
  node: mixed(`tuft${name}`, "tuft", 3, { jitter: { shade: 0.15 } }, { scale: 0.9, jitter: { scale: 0.35 } }),
});

/** The id is not simply "road", as kits made by users may already have that one. */
export const townRoad: Kit = {
  id: "town-road",
  version: "1.0.0",
  name: { en: "Road", de: "Straße" },
  description: {
    en: "Asphalt, setts or earth, with pavements and kerbs. Roads join by themselves where they meet.",
    de: "Asphalt, Kopfsteinpflaster oder Erde, mit Gehweg und Bordstein. Straßen verbinden sich von selbst, wo sie sich treffen.",
  },
  shape: "line",
  tags: ["road", "street", "path", "ground", "smooth"],
  params: {
    surface: select("Surface", "Belag", [["asphalt", "Asphalt", "Asphalt"], ["setts", "Setts", "Pflaster"], ["earth", "Earth", "Erde"]], "asphalt"),
    width: number("Width", "Breite", 2, 12, 0.1, 5.5),
    pavement: select("Pavement", "Gehweg", [["auto", "To match", "Passend"], ["both", "Both sides", "Beide Seiten"], ["left", "Left", "Links"], ["right", "Right", "Rechts"], ["none", "None", "Ohne"]], "auto"),
    pavementWidth: number("Width of the pavement", "Breite des Gehwegs", 0.8, 4, 0.1, 1.5),
    line: yes("Line in the middle", "Mittelstreifen", true),
    start: ends("Start", "Anfang"),
    end: ends("End", "Ende"),
    grass: number("Grass at the edge", "Gras am Rand", 0, 8, 0.5, 1, "/m²"),
  },
  parts: { ...tufts },
  root: {
    type: "group",
    children: [
      {
        type: "road",
        id: "road",
        width: "width",
        left: pavement("left"),
        right: pavement("right"),
        surfaces: [
          { when: "surface == 'asphalt'", material: "asphalt", uv: [3, 3] },
          { when: "surface == 'setts'", material: "cobble", uv: [2, 2] },
          { material: "dirt", uv: [2, 2], fringe: 0.45 },
        ],
        pavement: { material: "paving", uv: [2, 2] },
        kerb: { material: "stone", color: [1.36, 1.35, 1.34], uv: [1, 1] },
        line: { when: "line && surface == 'asphalt'", material: "plaster", color: [1.2, 1.25, 1.4] },
        start: "start",
        end: "end",
      },
      grass("-", "Left", "left"),
      grass("", "Right", "right"),
    ],
  },
};

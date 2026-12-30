// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { mixed, number, select, variants } from "./helpers.ts";

export const palisade: Kit = {
  id: "palisade",
  version: "1.0.0",
  name: { en: "Palisade", de: "Palisade" },
  description: { en: "Pointed logs side by side, tied by cross logs, with an optional wall walk.", de: "Dicht stehende Spitzpfähle, mit Querhölzern verbunden, auf Wunsch mit Wehrgang." },
  shape: "line",
  tags: ["wall", "fence", "wood", "defence"],
  params: {
    height: number("Height", "Höhe", 1.8, 4, 0.1, 2.8),
    ragged: number("Uneven tops", "Ungleiche Spitzen", 0, 0.5, 0.05, 0.25),
    walk: select("Wall walk", "Wehrgang", [["none", "None", "Keiner"], ["right", "Right side", "Rechte Seite"], ["left", "Left side", "Linke Seite"]], "none"),
  },
  parts: {
    ...variants("stake", 3, { mesh: "stake", size: [0.25, 2.8, 0.25], axis: "y", tolerance: [0.78, 1.25], cost: { wood: 2 } }),
    ...variants("stakeLow", 3, { mesh: "stake", size: [0.24, 1.9, 0.24], axis: "y", tolerance: [0.75, 1.2], cost: { wood: 2 } }),
    ...variants("stakeHigh", 3, { mesh: "stake", size: [0.27, 3.8, 0.27], axis: "y", tolerance: [0.85, 1.2], cost: { wood: 3 } }),
    ...variants("binder", 3, { mesh: "pole", size: [2.4, 0.11, 0.11], tolerance: [0.5, 1.4], cost: { wood: 1 } }),
    ...variants("binderShort", 3, { mesh: "pole", size: [0.95, 0.11, 0.11], tolerance: [0.4, 1.4], cost: { wood: 1 } }),
    ...variants("gatePost", 2, { mesh: "squarePost", size: [0.3, 2.8, 0.3], axis: "y", tolerance: [0.62, 1.45], collider: "box", cost: { wood: 4 } }),
    leaf: { mesh: "door", size: [1.2, 2.2, 0.12], axis: "y", tolerance: { length: [0.75, 1.3], height: [0.65, 1.15] }, collider: "box", cost: { wood: 6, iron: 1 } },
    leafNarrow: { mesh: "door", size: [0.65, 2, 0.11], axis: "y", tolerance: { length: [0.6, 1.4], height: [0.65, 1.25] }, collider: "box", cost: { wood: 4, iron: 1 } },
    lintelShort: { mesh: "beam", size: [1, 0.22, 0.24], tolerance: [0.6, 1.4], cost: { wood: 2 } },
    lintel: { mesh: "beam", size: [2.2, 0.24, 0.26], tolerance: [0.5, 1.5], cost: { wood: 3 } },
    ...variants("walkPost", 2, { mesh: "post", size: [0.16, 1.7, 0.16], axis: "y", tolerance: [0.25, 1.7], collider: "box", options: { top: "flat" }, cost: { wood: 1 } }),
    ...variants("walkBeam", 2, { mesh: "beam", size: [1, 0.13, 0.13], tolerance: [0.8, 1.2], cost: { wood: 1 } }),
    ...variants("walkPlank", 3, { mesh: "plank", size: [2.4, 0.05, 0.22], tolerance: [0.5, 1.4], cost: { wood: 1 } }),
    ...variants("walkPlankShort", 3, { mesh: "plank", size: [1, 0.05, 0.22], tolerance: [0.5, 1.4], cost: { wood: 1 } }),
  },
  root: {
    type: "group",
    vars: { walkSide: "walk == 'left' ? -1 : 1", deck: "height - 1.15", leafHeight: "min(height - 0.35, 2.4)" },
    children: [
      {
        type: "along",
        id: "stakes",
        spacing: 0.215,
        post: mixed("stake", ["stake", "stakeLow", "stakeHigh"], 3, { height: "height + (rand(1) - 0.5) * ragged", jitter: { position: [0.01, 0, 0.02], rotate: [0.6, 180, 0.6], shade: 0.16 } }, { offset: [0, -0.05, 0] }),
        edge: mixed("gatePost", "gatePost", 2, { height: "height" }),
        openings: {
          gate: {
            type: "group",
            children: [
              {
                type: "repeat",
                id: "leaves",
                vars: { leaves: "max(1, ceil((length - 0.3) / 1.4))" },
                count: "leaves",
                step: ["(length - 0.3) / leaves", 0, 0],
                // The second leaf is turned round, so that both have their hinges at the posts.
                node: { type: "part", id: "leaf", part: ["leaf", "leafNarrow"], length: "(length - 0.3) / leaves - 0.02", height: "leafHeight - 0.1", offset: [0, 0.06, 0], rotate: [0, "mod(index, 2) * 180", 0], misfit: "skip" },
              },
              { type: "part", id: "lintel", part: ["lintel", "lintelShort"], length: "length + 0.2", tile: true, offset: [0, "leafHeight", 0] },
            ],
          },
        },
      },
      {
        type: "along",
        id: "barrier",
        spacing: 2.4,
        between: { type: "group", children: [], collider: { size: ["length", "height - 0.2", 0.26] } },
      },
      {
        type: "repeat",
        id: "binding",
        count: 2,
        center: false,
        node: {
          type: "along",
          id: "binderLine",
          spacing: 2,
          offset: [0, "height * (0.28 + 0.44 * index)", 0.16],
          between: mixed("binder", ["binder", "binderShort"], 3, { length: "length + 0.12", jitter: { position: [0, 0.03, 0], rotate: [0, 0, 1], shade: 0.1 } }),
        },
      },
      {
        type: "along",
        id: "walk",
        when: "walk != 'none'",
        spacing: 2,
        offset: [0, 0, "walkSide * 0.72"],
        post: {
          type: "group",
          children: [
            mixed("walkPost", "walkPost", 2, { height: "deck - 0.18" }, { offset: [0, 0, "walkSide * 0.36"] }),
            mixed("walkBeam", "walkBeam", 2, { rotate: [0, 90, 0] }, { offset: [0, "deck - 0.18", 0] }),
          ],
        },
      },
      {
        type: "along",
        id: "walkDeck",
        when: "walk != 'none'",
        spacing: 2,
        offset: [0, "deck - 0.05", "walkSide * 0.72"],
        between: {
          type: "group",
          collider: { size: ["length", 0.1, 0.95], walkable: true },
          children: [{ type: "repeat", id: "planks", count: 4, step: [0, 0, 0.235], node: mixed("walkPlank", ["walkPlank", "walkPlankShort"], 3, { length: "length", jitter: { position: [0, 0.006, 0], shade: 0.15 } }) }],
        },
      },
    ],
  },
};

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node } from "../../core/types.ts";
import { mixed, number, select, variants } from "./helpers.ts";

/** One row of blocks on a face; the face looks towards +Z or -Z. */
const facing = (id: string): Node => ({
  type: "grid",
  id,
  mode: "rows",
  cell: [0.85, "course"],
  stagger: 0.5,
  vary: 0.27,
  gap: [0.012, 0.012],
  node: mixed(`${id}Block`, ["block", "blockShort"], 3, { length: "length", height: "height", jitter: { position: [0, 0, 0.018], rotate: [0.4, 0.5, 0.2], shade: 0.15 } }),
});

/** Corner blocks lie along the wall before and after the corner in turn; their ends stay in the other face. */
const face = (sign: string, name: string): Node => {
  const offset = `${sign}(thickness / 2 - 0.13)`;
  return {
    type: "group",
    id: `face${name}`,
    children: [
      {
        type: "along",
        id: `corners${name}`,
        offset: [0, 0, offset],
        spacing: 50,
        post: { type: "group", children: [] },
        corner: {
          type: "repeat",
          id: `quoins${name}`,
          when: `${sign}bend > 0`,
          count: "courses",
          step: [0, "course", 0],
          center: false,
          node: {
            type: "group",
            vars: { way: "mod(index, 2) * 2 - 1" },
            rotate: [0, "way * bend / 2", 0],
            children: [mixed(`quoin${name}`, "quoin", 3, { height: "course - 0.012", jitter: { shade: 0.12 } }, { offset: ["way * (0.31 - 0.16 * tan(min(abs(bend), 120) / 2))", 0, 0] })],
          },
        },
        openings: {
          // Wall above the gate.
          gate: {
            type: "stack",
            items: [
              { rise: "door + 0.26", node: { type: "group", children: [] } },
              { rise: "param.height - door - 0.26", node: { type: "group", vars: { course: "height / max(1, round(height / 0.42))" }, children: [facing(`over${name}`)] } },
            ],
          },
        },
      },
      {
        // Every course follows the ground by itself, so the wall stays upright on slopes.
        type: "repeat",
        id: `courses${name}`,
        count: "courses",
        center: false,
        node: {
          type: "along",
          id: `course${name}`,
          offset: [0, "index * course", offset],
          height: "course",
          spacing: "2.6 + 0.9 * rand(1)",
          between: facing(`wall${name}`),
        },
      },
    ],
  };
};

/** Blocks across the open end of the wall, between the two faces. */
const endFace = (id: string, inward: string): Node => ({
  type: "repeat",
  id,
  count: "courses",
  step: [0, "course", 0],
  center: false,
  offset: [`${inward}0.12`, 0, 0],
  node: {
    type: "repeat",
    vars: { span: "thickness - 0.25", across: "max(1, round(span / 0.75)) + mod(index, 2)" },
    rotate: [0, 90, 0],
    count: "across",
    step: ["span / across", 0, 0],
    node: mixed(`${id}Block`, ["block", "blockShort"], 3, { length: "span / across - 0.012", height: "course - 0.012", jitter: { rotate: [0.3, 0.5, 0.2], shade: 0.15 } }),
  },
});

/** Parapet with one merlon in a box. */
const battlement = (id: string): Node => ({
  type: "group",
  children: [
    { type: "group", collider: { size: ["length", 0.48, 0.42] }, children: [mixed(`${id}Parapet`, "parapet", 3, { length: "length", tile: true, jitter: { shade: 0.1 } })] },
    {
      type: "group",
      when: "length > 0.9",
      offset: [0, 0.47, 0],
      collider: { size: ["length * 0.56", 0.78, 0.42] },
      children: [
        mixed(`${id}Merlon`, "merlon", 3, { length: "length * 0.56", jitter: { rotate: [0, 0.8, 0], shade: 0.12 } }),
        mixed(`${id}MerlonTop`, "merlon", 3, { length: "length * 0.54", jitter: { rotate: [0, 0.8, 0], shade: 0.12 } }, { offset: [0, 0.33, 0] }),
        mixed(`${id}Cap`, "cap", 3, { length: "length * 0.62", jitter: { shade: 0.1 } }, { offset: [0, 0.66, 0] }),
      ],
    },
  ],
});

const parapet = (sign: string, side: string, name: string): Node => ({
  type: "along",
  id: `top${name}`,
  when: `side == 'both' || side == '${side}'`,
  offset: [0, "height - 0.02", `${sign}(thickness / 2 - 0.21)`],
  spacing: 1.75,
  follow: "step",
  post: { type: "group", children: [] },
  corner: mixed(`pier${name}`, "pier", 2, { rotate: [0, "-bend / 2", 0], jitter: { shade: 0.08 } }),
  between: battlement(`battlement${name}`),
  openings: { gate: { type: "along", id: `gateTop${name}`, spacing: 1.75, between: battlement(`gateBattlement${name}`) } },
});

export const rampart: Kit = {
  id: "rampart",
  version: "1.0.0",
  name: { en: "Rampart with battlements", de: "Wehrmauer mit Zinnen" },
  description: { en: "Thick wall of dressed blocks with a walkable top. Gate openings become a passage with doors.", de: "Dicke Mauer aus behauenen Quadern mit begehbarer Krone. Tor-Öffnungen werden zur Durchfahrt mit Torflügeln." },
  shape: "line",
  tags: ["wall", "stone", "defence"],
  params: {
    height: number("Height of the walkway", "Höhe des Wehrgangs", 2.4, 7, 0.1, 3.8),
    thickness: number("Thickness", "Dicke", 1.2, 3, 0.1, 1.8),
    side: select("Battlements", "Zinnen", [["right", "Right side", "Rechte Seite"], ["left", "Left side", "Linke Seite"], ["both", "Both sides", "Beide Seiten"]], "right"),
  },
  parts: {
    ...variants("block", 3, { mesh: "block", size: [0.85, 0.42, 0.28], tolerance: { length: [0.35, 1.85], height: [0.75, 1.25] }, cost: { stone: 3 } }),
    ...variants("blockShort", 3, { mesh: "block", size: [0.42, 0.42, 0.28], tolerance: { length: [0.42, 1.5], height: [0.75, 1.25] }, cost: { stone: 2 } }),
    ...variants("quoin", 3, { mesh: "block", size: [0.62, 0.42, 0.31], tolerance: { height: [0.75, 1.25] }, cost: { stone: 4 } }),
    ...variants("parapet", 3, { mesh: "block", size: [0.88, 0.48, 0.4], tolerance: [0.5, 1.5], cost: { stone: 4 } }),
    ...variants("merlon", 3, { mesh: "block", size: [0.95, 0.34, 0.4], tolerance: [0.5, 1.6], cost: { stone: 3 } }),
    ...variants("cap", 3, { mesh: "slab", size: [1.05, 0.09, 0.5], tolerance: [0.5, 1.6], cost: { stone: 2 } }),
    ...variants("pier", 2, { mesh: "block", size: [0.56, 1.3, 0.56], axis: "y", collider: "box", cost: { stone: 8 } }),
    ...variants("slab", 3, { mesh: "slab", size: [0.75, 0.07, 0.62], tolerance: { length: [0.5, 1.6], width: [0.6, 1.4] }, cost: { stone: 1 } }),
    leaf: { mesh: "door", size: [1.3, 2.4, 0.14], axis: "y", tolerance: { length: [0.72, 1.35], height: [0.6, 1.25] }, collider: "box", cost: { wood: 8, iron: 2 } },
    leafNarrow: { mesh: "door", size: [0.75, 2.2, 0.12], axis: "y", tolerance: { length: [0.6, 1.3], height: [0.6, 1.35] }, collider: "box", cost: { wood: 5, iron: 1 } },
    ...variants("lintel", 2, { mesh: "beam", size: [2.4, 0.26, 0.3], tolerance: [0.5, 1.6], cost: { wood: 4 } }),
    ...variants("lintelShort", 2, { mesh: "beam", size: [1.1, 0.26, 0.3], tolerance: [0.6, 1.4], cost: { wood: 2 } }),
  },
  root: {
    type: "group",
    vars: { courses: "max(4, round(height / 0.42))", course: "height / max(4, round(height / 0.42))", door: "clamp(height - 1.1, 1.5, 2.9)" },
    children: [
      {
        type: "strip",
        id: "core",
        material: "stone",
        color: [0.42, 0.39, 0.34],
        profile: [["0.14 - thickness / 2", 0], ["0.14 - thickness / 2", "height - 0.02"], ["thickness / 2 - 0.14", "height - 0.02"], ["thickness / 2 - 0.14", 0]],
        caps: true,
        smooth: false,
        step: 3.4,
        uv: [1.5, 1.5],
        collider: true,
        walkable: true,
      },
      face("-", "Left"),
      face("", "Right"),
      { type: "along", id: "ends", spacing: 50, post: { type: "group", children: [] }, start: endFace("startFace", ""), end: endFace("endFace", "-") },
      {
        type: "repeat",
        id: "walkway",
        vars: { lanes: "max(1, round((thickness - 0.1) / 0.62))" },
        count: "lanes",
        center: false,
        node: {
          type: "along",
          id: "lane",
          vars: { lane: "index", pitch: "(thickness - 0.06) / lanes" },
          offset: [0, "height - 0.03", "(lane + 0.5) * pitch - (thickness - 0.06) / 2"],
          spacing: 0.75,
          margin: ["mod(lane, 2) * 0.3", 0],
          between: mixed("slab", "slab", 3, { length: "length - 0.015", width: "pitch - 0.015", jitter: { position: [0, 0.006, 0], shade: 0.12 } }),
          openings: { gate: { type: "along", id: "laneGate", spacing: 0.75, between: mixed("slabGate", "slab", 3, { length: "length - 0.015", width: "pitch - 0.015", jitter: { shade: 0.12 } }) } },
        },
      },
      parapet("", "right", "Right"),
      parapet("-", "left", "Left"),
      {
        // Only for the gate: doors below, wall and beams above.
        type: "along",
        id: "passage",
        spacing: 50,
        openings: {
          gate: {
            type: "stack",
            items: [
              {
                rise: "door",
                node: {
                  type: "repeat",
                  id: "leaves",
                  vars: { leaves: "max(1, ceil(length / 1.7))" },
                  count: "leaves",
                  step: ["length / leaves", 0, 0],
                  node: { type: "part", id: "leaf", part: ["leaf", "leafNarrow"], length: "length / leaves - 0.02", height: "height - 0.04", offset: [0, 0.02, 0], rotate: [0, "mod(index, 2) * 180", 0], misfit: "skip" },
                },
              },
              {
                rise: "param.height - door",
                node: {
                  type: "group",
                  collider: { size: ["length", "height", "thickness"], walkable: true },
                  children: [
                    { type: "repeat", id: "lintels", vars: { beams: "max(2, round(thickness / 0.32))" }, count: "beams", step: [0, 0, "(thickness - 0.3) / (beams - 1)"], node: mixed("lintel", ["lintel", "lintelShort"], 2, { length: "length + 0.3", tile: true, jitter: { shade: 0.1 } }) },
                    { type: "fill", id: "overCore", material: "stone", color: [0.42, 0.39, 0.34], offset: [0, "height - 0.02", 0], thickness: "height - 0.27", uv: [1.5, 1.5] },
                  ],
                },
              },
            ],
          },
        },
      },
    ],
  },
};

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Shorthands for writing kits. They only assemble plain JSON data.

import type { ChoiceNode, Kit, Node, NodeBase, Num, Param, PartDef, PartNode } from "../../core/types.ts";

/** Parts name0, name1, ... that differ only in options.variant. */
export function variants(name: string, count: number, def: PartDef): Kit["parts"] {
  return Object.fromEntries(Array.from({ length: count }, (_, variant) => [`${name}${variant}`, { ...def, options: { ...def.options, variant } }]));
}

/** Random variant of one or several parts. With several names the best fitting size is used. */
export function mixed(id: string, names: string | string[], count: number, part: Omit<PartNode, "type" | "part" | "id"> = {}, common: NodeBase = {}): ChoiceNode {
  const list = typeof names === "string" ? [names] : names;
  return {
    type: "choice",
    id,
    ...common,
    options: Array.from({ length: count }, (_, i) => ({ node: { type: "part", part: list.map((name) => `${name}${i}`), ...part } as Node })),
  };
}

export const number = (en: string, de: string, min: number, max: number, step: number, value: number, unit = "m"): Param => ({ type: "number", label: { en, de }, min, max, step, default: value, unit });
export const whole = (en: string, de: string, min: number, max: number, value: number): Param => ({ type: "integer", label: { en, de }, min, max, default: value });
export const yes = (en: string, de: string, value: boolean): Param => ({ type: "boolean", label: { en, de }, default: value });
export const select = (en: string, de: string, options: [string, string, string][], value: string): Param => ({
  type: "choice",
  label: { en, de },
  options: options.map(([v, e, d]) => ({ value: v, label: { en: e, de: d } })),
  default: value,
});

/** Grass along both sides of a line; `edge` is the distance of the band from the middle. */
export function verge(id: string, edge: string, band: number, density: Num, height = 1): Node {
  const side = (sign: string, name: string): Node => ({
    type: "scatter",
    id: `${id}${name}`,
    when: `(${density}) > 0`,
    offset: [0, 0, `${sign}(${edge})`],
    width: band,
    density,
    minDistance: 0.22,
    node: mixed(`${id}${name}Tuft`, "tuft", 3, { jitter: { shade: 0.15 } }, { scale: height, jitter: { scale: 0.35 } }),
  });
  return { type: "group", children: [side("-", "Left"), side("", "Right")] };
}

export const tufts: Kit["parts"] = variants("tuft", 3, { mesh: "tuft", size: [0.35, 0.28, 0.35], axis: "y" });

/** Field gates; two sizes cover openings from about 0.7 m, wider ones get several leaves. */
export const fieldGates: Kit["parts"] = {
  gate: { mesh: "gate", size: [1.5, 1.05, 0.1], tolerance: [0.75, 1.3], collider: "box", cost: { wood: 5 }, options: { variant: 0 } },
  gateNarrow: { mesh: "gate", size: [0.95, 1.05, 0.1], tolerance: [0.72, 1.25], collider: "box", cost: { wood: 3 }, options: { variant: 1 } },
};
export const fieldGate = (offset: Num = 0.05): Node => ({ type: "part", id: "gate", part: ["gate", "gateNarrow"], length: "length", tile: true, misfit: "skip", offset: [0, offset, 0] });

/** Flat cross-section with points in between, so that wide strips follow uneven ground. */
export const flat = (width: string): [Num, Num][] => [-0.5, -0.25, 0, 0.25, 0.5].map((k): [Num, Num] => [k === 0 ? 0 : `(${width}) * ${k}`, 0]);

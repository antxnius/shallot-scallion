// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Helpers to write part lists. They only save typing: the finished kits are plain data.

import type { Axis, Node, Num, PartDef, Range, Vec3 } from "../../core/types.ts";

export type Parts = Record<string, PartDef>;

/** One dimension of a family: a fixed size, or several sizes that together cover a range. */
type Dimension = number | { sizes: number[]; tolerance: Range };

type FamilyBase = Omit<PartDef, "size" | "axis" | "tolerance" | "cost"> & {
  axis?: Axis;
  /** Number of variants in the part library; the sizes use them in turn. */
  variants?: number;
  /** Building material and how many cubic metres make one unit. */
  cost?: [name: string, volume: number];
};

/**
 * The same piece in several sizes. The generator takes the best fitting one, so every wanted size
 * within the covered range is met without leaving the tolerance.
 */
export function family(prefix: string, base: FamilyBase, x: Dimension, y: Dimension, z: Dimension): Parts {
  const { variants = 1, cost, ...rest } = base;
  const sizes = (d: Dimension): number[] => (typeof d === "number" ? [d] : d.sizes);
  const range = (d: Dimension): Range => (typeof d === "number" ? [1, 1] : d.tolerance);
  const out: Parts = {};
  let n = 0;
  for (const sx of sizes(x)) {
    for (const sy of sizes(y)) {
      for (const sz of sizes(z)) {
        const size: Vec3 = [sx, sy, sz];
        const def: PartDef = { ...rest, size, tolerance: { length: range(x), height: range(y), width: range(z) } };
        if (variants > 1) def.options = { ...rest.options, variant: n % variants };
        if (cost) def.cost = { [cost[0]]: Math.max(0.1, Math.round((sx * sy * sz * 10) / cost[1]) / 10) };
        out[`${prefix}${++n}`] = def;
      }
    }
  }
  return out;
}

/** Names of a family, for the `part` field of a node. */
export const names = (parts: Parts): string[] => Object.keys(parts);

/** Local variables that hold the slope of a rise over a run in degrees as `slopeDeg` (error below 0.1). */
export const slopeVars = (rise: string, run: string): Record<string, string> => ({
  slopeRise: rise,
  slopeRun: run,
  slopeRatio: "min(slopeRise, slopeRun) / max(slopeRise, slopeRun, 0.001)",
  slopeLow: "slopeRatio * 45 + slopeRatio * (1 - slopeRatio) * (14.02 + 3.799 * slopeRatio)",
  slopeDeg: "slopeRise <= slopeRun ? slopeLow : 90 - slopeLow",
});

/** Dark sheet inside a wall. Seen only through joints and chipped corners, where light would shine through. */
export const backing = (material: string, color: [number, number, number], thickness: Num): Node => ({
  type: "along",
  spacing: 100000,
  width: thickness,
  margin: [0.06, 0.06],
  between: { type: "fill", when: "height > 0.1", material, color, offset: [0, "height - 0.04", 0], thickness: "height - 0.06" },
});

export const nothing: Node = { type: "group", children: [] };
export const group = (...children: Node[]): Node => ({ type: "group", children });

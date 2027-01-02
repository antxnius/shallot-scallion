// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// What the "road" node of a kit says about a road, without building it.

import { buildCurve } from "./curve.ts";
import type { Curve } from "./curve.ts";
import { clamp, hypot2 } from "./dmath.ts";
import { evaluate, ExpressionError } from "./expression.ts";
import type { Value } from "./expression.ts";
import { RoadLine } from "./road.ts";
import type { EndStyle } from "./road.ts";
import type { LineShape, Num, Params } from "./types.ts";
import type { PreparedKit } from "./validate.ts";

export interface RoadSize {
  /** Half the carriageway. */
  half: number;
  /** Pavements, seen in the direction of the line. */
  left: number;
  right: number;
  /** Half of everything, on the wider side. */
  side: number;
}

/** The value of an entry of a road node, which may only use parameters. */
export function roadValue(kit: PreparedKit, params: Params, v: Num): Value {
  if (typeof v === "number") return v;
  const ast = kit.expressions.get(v);
  const get = (name: string): Value | undefined => {
    const key = name.startsWith("param.") ? name.slice(6) : name;
    const p = Object.hasOwn(params, key) ? params[key] : undefined;
    return typeof p === "boolean" ? (p ? 1 : 0) : p;
  };
  try {
    const r = ast ? evaluate(ast, { get, rand: () => 0 }) : 0;
    return typeof r === "string" || Number.isFinite(r) ? r : 0;
  } catch (e) {
    if (e instanceof ExpressionError) return 0;
    throw e;
  }
}

/** How wide the roads of a kit are, or null if it makes none. `params` must be complete. */
export function roadSize(kit: PreparedKit, params: Params): RoadSize | null {
  const { road } = kit;
  if (!road) return null;
  const num = (v: Num | undefined, lo: number, hi: number): number => {
    const r = v === undefined ? 0 : roadValue(kit, params, v);
    return Math.round(clamp(typeof r === "number" ? r : 0, lo, hi) * 100) / 100;
  };
  // Like in validateShape(): whole centimetres. Less than the kerb stones is no pavement.
  const pave = (v: Num | undefined): number => {
    const w = num(v, 0, 50);
    return w < 0.4 ? 0 : w;
  };
  const half = num(road.width, 0.5, 50) / 2;
  const [left, right] = [pave(road.left), pave(road.right)];
  return { half, left, right, side: half + Math.max(left, right) };
}

export function endStyle(kit: PreparedKit, params: Params, which: "start" | "end"): EndStyle {
  const v = kit.road?.[which];
  const r = v === undefined ? "straight" : roadValue(kit, params, v);
  return r === "round" || r === "turn" ? r : "straight";
}

/** The curve of a road, longer by the `stretch` of its shape. */
export function roadCurve(shape: LineShape): Curve | null {
  const curve = buildCurve(shape.points, shape.closed === true, shape.smooth === true, shape.bends);
  if (!curve || curve.closed || !shape.stretch) return curve;
  const [a, b] = shape.stretch;
  const n = curve.dirs.length;
  const [d, e] = [curve.dirs[0], curve.dirs[n - 1]];
  const points = curve.points.map((p) => [p[0], p[1], p[2]] as [number, number, number]);
  const [first, last] = [points[0], points[n]];
  const before = a > 0 ? [[first[0] - d[0] * a, first[1], first[2] - d[1] * a] as [number, number, number]] : [];
  const after = b > 0 ? [[last[0] + e[0] * b, last[1], last[2] + e[1] * b] as [number, number, number]] : [];
  const all = [...before, ...points, ...after];
  const at = [0];
  const dirs = [...(a > 0 ? [d] : []), ...curve.dirs, ...(b > 0 ? [e] : [])];
  for (let i = 1; i < all.length; i++) at.push(at[i - 1] + hypot2(all[i][0] - all[i - 1][0], all[i][2] - all[i - 1][2]));
  const k = before.length;
  return {
    ...curve,
    points: all,
    at,
    dirs,
    total: at[at.length - 1],
    ...(curve.bends ? { bends: curve.bends.map((x) => ({ ...x, from: x.from + k, to: x.to + k })) } : {}),
    ...(curve.tangents ? { tangents: [...(k ? [d] : []), ...curve.tangents, ...(after.length ? [e] : [])] } : {}),
  };
}

/** The middle line of a road with this size, or null if the shape has no length. */
export function roadLine(shape: LineShape, size: RoadSize): RoadLine | null {
  const curve = roadCurve(shape);
  return curve && curve.total >= 0.05 ? new RoadLine(curve, size.side) : null;
}

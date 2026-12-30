// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { atan2Deg, hypot2, lerp } from "./dmath.ts";
import type { Vec3 } from "./vec.ts";

/** Polyline with arc length measured horizontally. A closed curve repeats its first point. */
export interface Curve {
  points: Vec3[];
  /** Horizontal distance from the start to each point. */
  at: number[];
  /** Unit horizontal direction of each segment. */
  dirs: [number, number][];
  total: number;
  closed: boolean;
  smooth: boolean;
}

export interface CurvePoint {
  x: number;
  y: number;
  z: number;
  /** Unit horizontal direction of travel (bisector at a corner). */
  dx: number;
  dz: number;
  /** Factor by which a lateral offset grows at a corner so that both sides stay parallel. */
  miter: number;
}

const SAME = 0.005;
const MITER_LIMIT = 2;
/** Long straight stretches may meet at sharper angles before their parallels have to leave the line. */
const MITER_LIMIT_LONG = 4;

function measure(points: Vec3[], closed: boolean, smooth: boolean, fallback?: Curve): Curve {
  const at = [0];
  const dirs: [number, number][] = [];
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0];
    const dz = points[i][2] - points[i - 1][2];
    const l = hypot2(dx, dz);
    at.push(at[i - 1] + l);
    dirs.push(l > 1e-9 ? [dx / l, dz / l] : fallback ? fallback.dirs[i - 1] : [1, 0]);
  }
  return { points, at, dirs, total: at[at.length - 1], closed, smooth };
}

/** Centripetal Catmull-Rom point between b and c (Barry-Goldman form; needs only sqrt). */
function catmull(a: Vec3, b: Vec3, c: Vec3, d: Vec3, u: number): Vec3 {
  const knot = (p: Vec3, q: Vec3): number => Math.max(1e-4, Math.sqrt(hypot2(q[0] - p[0], q[2] - p[2])));
  const t1 = knot(a, b);
  const t2 = t1 + knot(b, c);
  const t3 = t2 + knot(c, d);
  const t = lerp(t1, t2, u);
  const out: Vec3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const a1 = (a[i] * (t1 - t) + b[i] * t) / t1;
    const a2 = (b[i] * (t2 - t) + c[i] * (t - t1)) / (t2 - t1);
    const a3 = (c[i] * (t3 - t) + d[i] * (t - t2)) / (t3 - t2);
    const b1 = (a1 * (t2 - t) + a2 * t) / t2;
    const b2 = (a2 * (t3 - t) + a3 * (t - t1)) / (t3 - t1);
    out[i] = (b1 * (t2 - t) + b2 * (t - t1)) / (t2 - t1);
  }
  return out;
}

const mirror = (p: Vec3, q: Vec3): Vec3 => [2 * p[0] - q[0], 2 * p[1] - q[1], 2 * p[2] - q[2]];

/**
 * Build a curve from drawn points. Points that repeat the previous one are dropped.
 * Returns null if nothing with a length is left.
 */
export function buildCurve(input: readonly Vec3[], closed: boolean, smooth: boolean): Curve | null {
  const pts: Vec3[] = [];
  for (const p of input) {
    const last = pts[pts.length - 1];
    if (!last || hypot2(p[0] - last[0], p[2] - last[2]) > SAME) pts.push([p[0], p[1], p[2]]);
  }
  const same = (a: Vec3, b: Vec3): boolean => hypot2(a[0] - b[0], a[2] - b[2]) <= SAME;
  while (closed && pts.length > 1 && same(pts[0], pts[pts.length - 1])) pts.pop();
  if (pts.length < 2) return null;
  const loop = closed && pts.length >= 3;
  if (!smooth || pts.length < 3) {
    if (loop) pts.push([pts[0][0], pts[0][1], pts[0][2]]);
    return measure(pts, loop, false);
  }
  const n = pts.length;
  const out: Vec3[] = [pts[0]];
  const segments = loop ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const b = pts[i];
    const c = pts[(i + 1) % n];
    const a = i > 0 ? pts[i - 1] : loop ? pts[n - 1] : mirror(b, c);
    const d = loop ? pts[(i + 2) % n] : i + 2 < n ? pts[i + 2] : mirror(c, b);
    const steps = Math.min(24, Math.max(2, Math.ceil(hypot2(c[0] - b[0], c[2] - b[2]) / 0.5)));
    for (let k = 1; k < steps; k++) out.push(catmull(a, b, c, d, k / steps));
    out.push([c[0], c[1], c[2]]);
  }
  return measure(out, loop, true);
}

/** Straight curve between two local points. */
export function straight(a: Vec3, b: Vec3): Curve {
  return measure([a, b], false, false);
}

function segmentAt(c: Curve, s: number): number {
  let lo = 0;
  let hi = c.dirs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (c.at[mid] <= s) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Direction and miter factor where two segments meet. */
function joint(a: [number, number], b: [number, number], limit: number): [number, number, number] {
  const x = a[0] + b[0];
  const z = a[1] + b[1];
  const l = hypot2(x, z);
  if (l < 0.02) return [a[0], a[1], 1]; // full U-turn: no usable bisector
  const dx = x / l;
  const dz = z / l;
  return [dx, dz, Math.min(limit, 1 / Math.max(1e-6, dx * a[0] + dz * a[1]))];
}

/** Segments before and after vertex i with their miter limit, or null at an open end. */
function neighbours(c: Curve, i: number): [[number, number], [number, number], number] | null {
  const n = c.dirs.length;
  const inside = i > 0 && i < n;
  if (!inside && !c.closed) return null;
  const [a, b] = inside ? [i - 1, i] : [n - 1, 0];
  const shorter = Math.min(c.at[a + 1] - c.at[a], c.at[b + 1] - c.at[b]);
  const limit = c.smooth ? MITER_LIMIT : Math.min(MITER_LIMIT_LONG, Math.max(MITER_LIMIT, 1 + shorter / 2));
  return [c.dirs[a], c.dirs[b], limit];
}

export function sampleCurve(c: Curve, s: number): CurvePoint {
  const i = segmentAt(c, s);
  const length = c.at[i + 1] - c.at[i];
  const u = length > 0 ? Math.min(1, Math.max(0, (s - c.at[i]) / length)) : 0;
  const a = c.points[i];
  const b = c.points[i + 1];
  let [dx, dz] = c.dirs[i];
  let miter = 1;
  const vertex = s - c.at[i] < 1e-6 ? i : c.at[i + 1] - s < 1e-6 ? i + 1 : -1;
  const near = vertex >= 0 ? neighbours(c, vertex) : null;
  if (near) [dx, dz, miter] = joint(...near);
  return { x: lerp(a[0], b[0], u), y: lerp(a[1], b[1], u), z: lerp(a[2], b[2], u), dx, dz, miter };
}

/** Vertices where the direction turns by more than the given angle (as cosine). */
export function cornersOf(c: Curve, cosLimit: number): number[] {
  if (c.smooth) return [];
  const out: number[] = [];
  for (let i = 0; i < c.points.length - 1; i++) {
    const near = neighbours(c, i);
    if (near && near[0][0] * near[1][0] + near[0][1] * near[1][1] < cosLimit) out.push(i);
  }
  return out;
}

/** Degrees by which the direction turns at a vertex, positive to the left seen from above. */
export function bendAt(c: Curve, i: number): number {
  const near = neighbours(c, i);
  if (!near) return 0;
  const [a, b] = near;
  return atan2Deg(a[1] * b[0] - a[0] * b[1], a[0] * b[0] + a[1] * b[1]);
}

/** Parallel curve, `side` metres to the right of travel. Keeps the number of points. */
export function offsetCurve(c: Curve, side: number): Curve {
  if (side === 0) return c;
  const points = c.points.map((p, i): Vec3 => {
    const near = neighbours(c, i);
    const [dx, dz, m] = near ? joint(...near) : [...c.dirs[i === 0 ? 0 : i - 1], 1];
    return [p[0] - dz * side * m, p[1], p[2] + dx * side * m];
  });
  return measure(points, c.closed, c.smooth, c);
}

/**
 * Translate a distance on curve `from` to the matching distance on its parallel `to`. On drawn
 * polylines the point is moved at a right angle, so an opening lies at the same place on every
 * parallel; on smooth curves the short segments are scaled, which follows the bend.
 */
export function mapDistance(from: Curve, to: Curve, s: number): number {
  if (from === to) return s;
  const i = segmentAt(from, s);
  const l = from.at[i + 1] - from.at[i];
  const u = l > 0 ? Math.min(1, Math.max(0, (s - from.at[i]) / l)) : 0;
  if (from.smooth) return lerp(to.at[i], to.at[i + 1], u);
  const [dx, dz] = from.dirs[i];
  const a = from.points[i];
  const b = to.points[i];
  const d = (a[0] - b[0]) * dx + (a[2] - b[2]) * dz + u * l;
  return to.at[i] + Math.min(to.at[i + 1] - to.at[i], Math.max(0, d));
}

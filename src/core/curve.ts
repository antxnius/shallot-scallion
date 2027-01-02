// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { atan2Deg, cosDeg, hypot2, lerp, sinDeg, tanDeg } from "./dmath.ts";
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
  /** Only with `bends`: one entry for every drawn corner that turns. */
  bends?: Bend[];
  /** Only with `bends`: exact direction at every point, null where the line turns at once. */
  tangents?: ([number, number] | null)[];
}

/** A corner of a line with `bends`. */
export interface Bend {
  /** Place in the list of the drawn points. */
  point: number;
  /** First and last point of its arc in the curve; the same for a sharp corner. On a closed line `to` may be smaller. */
  from: number;
  to: number;
  /** Degrees by which the line turns, positive to the right in the direction of travel. */
  turn: number;
  /** What became of the wanted radius, and the largest one there is room for. */
  radius: number;
  most: number;
  /** Distance from the drawn corner to where its arc begins. */
  tangent: number;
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

/** Turns above this stay sharp: an arc would need endless room. */
const MAX_TURN = 170;
/** Points that turn less than this and lie in between do not count, so that adding one changes nothing. */
const STRAIGHT = 0.6;

/** Straight pieces and arcs. Of two arcs that want the same piece each gets half, or what the other one leaves. */
function bendLine(input: readonly Vec3[], drawn: readonly number[], closed: boolean, radii: readonly number[]): Curve {
  const turnAt = (a: Vec3, p: Vec3, b: Vec3): number => {
    const [ux, uz, vx, vz] = [p[0] - a[0], p[2] - a[2], b[0] - p[0], b[2] - p[2]];
    return atan2Deg(ux * vz - uz * vx, ux * vx + uz * vz);
  };
  // Leave out points on a straight piece, if their height is no step either.
  const keep: number[] = [];
  const size = input.length;
  for (let i = 0; i < size; i++) {
    const last = keep.length ? input[keep[keep.length - 1]] : closed ? input[size - 1] : null;
    const next = i + 1 < size ? input[i + 1] : closed ? input[keep.length ? keep[0] : 0] : null;
    if (last && next && size - i + keep.length > 3) {
      const l = hypot2(next[0] - last[0], next[2] - last[2]);
      const u = l > 0 ? hypot2(input[i][0] - last[0], input[i][2] - last[2]) / l : 0;
      if (Math.abs(turnAt(last, input[i], next)) < STRAIGHT && Math.abs(lerp(last[1], next[1], u) - input[i][1]) < 0.02) continue;
    }
    keep.push(i);
  }
  const pts = keep.map((i) => input[i]);
  const n = pts.length;
  const loop = closed && n >= 3;
  const at = (i: number): Vec3 => pts[(i + n) % n];
  const inside = (i: number): boolean => loop || (i > 0 && i < n - 1);
  const turns = pts.map((p, i) => (inside(i) ? turnAt(at(i - 1), p, at(i + 1)) : 0));
  const slope = turns.map((t) => (Math.abs(t) < 1e-9 || Math.abs(t) > MAX_TURN ? 0 : tanDeg(Math.abs(t) / 2)));
  const wants = slope.map((s, i) => s * radii[keep[i]]);
  const lengths = pts.map((p, i) => hypot2(at(i + 1)[0] - p[0], at(i + 1)[2] - p[2]));
  const out: Vec3[] = [];
  const tangents: ([number, number] | null)[] = [];
  const bends: Bend[] = [];
  const put = (p: Vec3, t: [number, number] | null): void => {
    const last = out[out.length - 1];
    if (last && hypot2(p[0] - last[0], p[2] - last[2]) < 1e-7) return;
    out.push(p);
    tangents.push(t);
  };
  // A closed line begins in the middle of its first arc.
  let head: (() => void) | null = null;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (!inside(i)) {
      const [a, b] = i === 0 ? [p, at(1)] : [at(i - 1), p];
      const l = hypot2(b[0] - a[0], b[2] - a[2]);
      put([p[0], p[1], p[2]], [(b[0] - a[0]) / l, (b[2] - a[2]) / l]);
      continue;
    }
    const before = lengths[(i - 1 + n) % n];
    const after = lengths[i];
    const room = (l: number, other: number): number => Math.max(l / 2, l - (loop || inside(other) ? wants[(other + n) % n] : 0));
    const most = Math.min(room(before, i - 1), room(after, i + 1));
    const t = Math.min(wants[i], most);
    const u: [number, number] = [(p[0] - at(i - 1)[0]) / before, (p[2] - at(i - 1)[2]) / before];
    const v: [number, number] = [(at(i + 1)[0] - p[0]) / after, (at(i + 1)[2] - p[2]) / after];
    const bend: Bend = { point: drawn[keep[i]], from: out.length, to: out.length, turn: turns[i], radius: 0, most: slope[i] > 0 ? Math.min(500, most / slope[i]) : 0, tangent: 0 };
    bends.push(bend);
    if (t < 0.01) {
      put([p[0], p[1], p[2]], null);
      bend.from = bend.to = out.length - 1;
      continue;
    }
    const r = (bend.radius = t / slope[i]);
    bend.tangent = t;
    const size = Math.abs(turns[i]);
    const side: [number, number] = turns[i] > 0 ? [-u[1], u[0]] : [u[1], -u[0]];
    const start: Vec3 = [p[0] - u[0] * t, lerp(p[1], at(i - 1)[1], t / before), p[2] - u[1] * t];
    const end: Vec3 = [p[0] + v[0] * t, lerp(p[1], at(i + 1)[1], t / after), p[2] + v[1] * t];
    const steps = 2 * Math.min(12, Math.max(1, Math.ceil(Math.max(size / 7.5, (r * size) / 57.3) / 2)));
    const step = (k: number): void => {
      if (k === 0) return put(start, u);
      if (k === steps) return put(end, v);
      const a = (size * k) / steps;
      const [c, s] = [cosDeg(a), sinDeg(a)];
      put([start[0] + r * (s * u[0] + (1 - c) * side[0]), lerp(start[1], end[1], k / steps), start[2] + r * (s * u[1] + (1 - c) * side[1])], [c * u[0] + s * side[0], c * u[1] + s * side[1]]);
    };
    if (loop && i === 0) {
      for (let k = steps / 2; k <= steps; k++) step(k);
      bend.to = out.length - 1;
      head = () => {
        step(0);
        bend.from = out.length - 1;
        for (let k = 1; k <= steps / 2; k++) step(k);
      };
    } else {
      step(0);
      bend.from = out.length - 1;
      for (let k = 1; k <= steps; k++) step(k);
      bend.to = out.length - 1;
    }
  }
  head?.();
  const first = out[0];
  if (loop && hypot2(first[0] - out[out.length - 1][0], first[2] - out[out.length - 1][2]) > 1e-7) put([first[0], first[1], first[2]], tangents[0]);
  return { ...measure(out, loop, false), bends, tangents };
}

/**
 * Build a curve from drawn points. Points that repeat the previous one are dropped.
 * Returns null if nothing with a length is left.
 */
export function buildCurve(input: readonly Vec3[], closed: boolean, smooth: boolean, bends?: readonly number[]): Curve | null {
  const pts: Vec3[] = [];
  const drawn: number[] = [];
  input.forEach((p, i) => {
    const last = pts[pts.length - 1];
    if (last && hypot2(p[0] - last[0], p[2] - last[2]) <= SAME) return;
    pts.push([p[0], p[1], p[2]]);
    drawn.push(i);
  });
  const same = (a: Vec3, b: Vec3): boolean => hypot2(a[0] - b[0], a[2] - b[2]) <= SAME;
  while (closed && pts.length > 1 && same(pts[0], pts[pts.length - 1])) {
    pts.pop();
    drawn.pop();
  }
  if (pts.length < 2) return null;
  const loop = closed && pts.length >= 3;
  if (bends && !smooth) {
    return bendLine(pts, drawn, loop, drawn.map((i) => bends[i] ?? 0));
  }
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
    if (c.tangents?.[i]) continue;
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
  const out = measure(points, c.closed, c.smooth, c);
  return c.tangents ? { ...out, tangents: c.tangents } : out;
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
  if (from.smooth || (from.tangents?.[i] && from.tangents[i + 1])) return lerp(to.at[i], to.at[i + 1], u);
  const [dx, dz] = from.dirs[i];
  const a = from.points[i];
  const b = to.points[i];
  const d = (a[0] - b[0]) * dx + (a[2] - b[2]) * dz + u * l;
  return to.at[i] + Math.min(to.at[i + 1] - to.at[i], Math.max(0, d));
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Shape of roads seen from above: cross-sections, corners and ends. Used both to find out where roads
// join (src/project/roads.ts) and to build them (road-mesh.ts), so that both agree to the last digit.
//
// Places are [x, z]. "Right" is the right hand in the direction of travel: of +x it is +z.

import type { Curve } from "./curve.ts";
import { atan2Deg, clamp, cosDeg, hypot2, lerp, sinDeg, tanDeg } from "./dmath.ts";

export type Flat = [number, number];

/** A road cut off at a right angle, looking away from the junction or end it belongs to. */
export interface Mouth {
  x: number;
  y: number;
  z: number;
  /** Direction away, length 1. */
  dx: number;
  dz: number;
  /** Half the carriageway. */
  half: number;
  /** Pavements, seen along the direction. */
  left: number;
  right: number;
  /**
   * Where the corner on its left or right side begins further in than the mouth itself: cross-sections
   * from the mouth inwards, [x, z, direction x, z, width of the pavement]. The kerb follows them, so
   * that a winding road keeps its shape inside a junction.
   */
  inLeft?: Lead;
  inRight?: Lead;
  /**
   * The next arm leaves the same side of a third road a bit further on. Cross-sections of that road
   * between the two, in the direction of the next arm, with the width of its pavement on their side, and
   * half its carriageway.
   */
  bay?: Lead;
  bayHalf?: number;
}

export type Lead = [number, number, number, number, number][];

/** The way from one mouth to the next: kerb line and outer edge, point by point beside each other. */
export interface Edge {
  kerb: Flat[];
  outer: Flat[];
}

/** Width of the kerb stones, part of the pavement. */
export const KERB = 0.2;
/** Metres behind the pavement in which grass may grow. */
export const VERGE = 0.6;
/** Half the width of the line in the middle. */
export const LINE = 0.06;
/** Longest edge across a road or along a corner. */
export const LANE = 1.25;
/** Bends need this much more radius than half the whole road; tighter ones are built like a corner. */
const SPARE = 0.3;

/** Above this angle between two roads the edge is a longer bend. */
const SOFT = 120;
/** It begins at most this far from where both edges would meet, and has about this radius if the road hardly turns. */
const LONG = 6;
const WIDE = 24;
/** Up to this many degrees a road just goes on as another one, and over this many metres its width may change in a corner. */
const ONWARD = 30;
const TAPER = 1.5;
/** Above this angle a pavement that the other road does not have is brought to an end before the corner is over. */
const LATE = 110;
/** Pieces of each corner of a bay. */
const BAY = 9;

/** Distances from the middle of the points across a carriageway. */
export function laneOffsets(half: number): number[] {
  if (half <= LINE * 2) return [-half, 0, half];
  const n = Math.max(1, Math.ceil((half - LINE) / LANE - 1e-9));
  const right = Array.from({ length: n + 1 }, (_, i) => (i === n ? half : LINE + ((half - LINE) * i) / n));
  return [...right.map((v) => -v).reverse(), ...right];
}

/** Pieces across the paved part of a pavement. */
export const pavePieces = (width: number): number => Math.max(1, Math.ceil((width - KERB) / LANE - 1e-9));

export const mouthPoint = (m: Mouth, offset: number): Flat => [m.x - m.dz * offset, m.z + m.dx * offset];

/** How far the lines through p and q, going against their directions, are from where they meet. */
function meet(p: Flat, d: Flat, q: Flat, e: Flat): [number, number] | null {
  const det = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(det) < 0.01) return null;
  const x = p[0] - q[0];
  const z = p[1] - q[1];
  // p - d a = q - e b
  return [(x * e[1] - z * e[0]) / det, (x * d[1] - z * d[0]) / det];
}

const back = (p: Flat, d: Flat, l: number): Flat => [p[0] - d[0] * l, p[1] - d[1] * l];
const apart = (a: Flat, b: Flat): number => hypot2(a[0] - b[0], a[1] - b[1]);

/** Radius a kerb should have where two roads with these pavements meet. */
export const cornerRadius = (pavement: number): number => 2 + pavement;

/** How far the edge may go on around a road that turns back: behind the place where its middles meet, if they do. */
function tipOf(a: Mouth, b: Mouth): number {
  const k = meet([a.x, a.z], [a.dx, a.dz], [b.x, b.z], [b.dx, b.dz]);
  const halves = a.half + b.half;
  const near = k && Math.min(...k) > 0 && Math.max(...k) < 28 && hypot2(a.x - b.x, a.z - b.z) < halves + Math.max(a.left + b.right, a.right + b.left) + 2;
  return 1.5 * halves + 4 + (near ? Math.max(...k) : 0);
}

/** What a corner lacks if that cannot be worked out. */
export const UNKNOWN = 0.25;

/** The edge between two mouths, and what it lacks. */
export interface Corner {
  edge: Edge;
  /** Metres by which a and b have to be cut off further out, 0 if the corner is clean and round enough. */
  lack: [number, number];
}

/**
 * Two roads side by side that leave a third one on the same side: between them the edge runs in, along
 * the third road and out again. Without that it would run across the third road. `depth` is how far it
 * runs in, `lack` how much the two have to be cut off further out. Null if they are no such roads.
 */
export function bayAt(mouths: readonly Mouth[], i: number, gap: number): { depth: number; lack: [number, number] } | null {
  if (mouths.length < 4 || gap > 70 || gap < -70) return null;
  const k = (i + 1) % mouths.length;
  const [a, b] = [mouths[i], mouths[k]];
  const [p, q] = [mouthPoint(a, a.half), mouthPoint(b, -b.half)];
  const [p2, q2] = [mouthPoint(a, a.half + a.right), mouthPoint(b, -b.half - b.left)];
  const [x, z] = [q2[0] - p2[0], q2[1] - p2[1]];
  const l = hypot2(x, z);
  // Both look at each other across the gap, neither is far behind the other one.
  if (l < 1 || (-x * a.dz + z * a.dx) / l < 0.5 || (-x * b.dz + z * b.dx) / l < 0.5) return null;
  for (let u = 0; u < mouths.length; u++) {
    for (let v = u + 1; v < mouths.length; v++) {
      if (u === i || u === k || v === i || v === k) continue;
      const [m, n] = [mouths[u], mouths[v]];
      if (m.dx * n.dx + m.dz * n.dz > -0.9) continue;
      const [dx, dz] = [m.x - n.x, m.z - n.z];
      const far = hypot2(dx, dz);
      if (far < 1 || (dx * m.dx + dz * m.dz) / far < 0.9) continue;
      const off = (c: Flat): number => ((c[0] - n.x) * -dz + (c[1] - n.z) * dx) / far;
      // Away from the third road, and both to the same side of it.
      const [up, along] = [(-a.dx * dz + a.dz * dx) / far, (-b.dx * dz + b.dz * dx) / far];
      const side = up > 0 ? 1 : -1;
      if (Math.min(up * side, along * side) < 0.3) continue;
      const half = Math.max(m.half, n.half);
      const [away, beside] = [off(p) * side - half, off(q) * side - half];
      const tip = meet(p, [a.dx, a.dz], q, [b.dx, b.dz]);
      if (tip && Math.min(...tip) > 0 && off(back(p, [a.dx, a.dz], tip[0])) * side > half) continue;
      const depth = Math.min(cornerRadius(Math.max(a.right, b.left)), apart(p, q) / 2, l / 2 + Math.min(a.right, b.left));
      return { depth, lack: [Math.max(0, depth - away), Math.max(0, depth - beside)] };
    }
  }
  return null;
}

/** From `from` against d, along the bay and out again to `to`, with both corners rounded. */
function bay(from: Flat, d: Flat, to: Flat, e: Flat, depth: number, straight: number): Flat[] {
  const [u, v] = [back(from, d, depth), back(to, e, depth)];
  const l = apart(u, v);
  const [x, z] = [(v[0] - u[0]) / l, (v[1] - u[1]) / l];
  const t = Math.min(depth, l / 2);
  const out: Flat[] = [];
  for (const [c, one, two] of [[u, d, [x, z]], [v, [-x, -z], e]] as [Flat, Flat, Flat][]) {
    const [s1, s2]: [Flat, Flat] = [[c[0] + one[0] * t, c[1] + one[1] * t], [c[0] + two[0] * t, c[1] + two[1] * t]];
    // A circle between two equal tangents.
    const cos = clamp(-(one[0] * two[0] + one[1] * two[1]), -1, 1);
    const turn = atan2Deg(Math.sqrt(1 - cos * cos), cos);
    const r = t / Math.max(1e-6, tanDeg(turn / 2));
    const side = one[0] * two[1] - one[1] * two[0] > 0 ? 1 : -1;
    const n: Flat = [one[1] * side, -one[0] * side];
    for (let i = 0; i <= BAY; i++) {
      const g = (turn * i) / BAY;
      out.push(i === BAY ? s2 : [s1[0] - one[0] * r * sinDeg(g) - n[0] * r * (1 - cosDeg(g)), s1[1] - one[1] * r * sinDeg(g) - n[1] * r * (1 - cosDeg(g))]);
    }
  }
  const [a, b] = [out[BAY], out[BAY + 1]];
  const between = Array.from({ length: straight - 1 }, (_, i): Flat => [lerp(a[0], b[0], (i + 1) / straight), lerp(a[1], b[1], (i + 1) / straight)]);
  return [from, ...out.slice(0, BAY + 1), ...between, ...out.slice(BAY + 1), to];
}

/**
 * Kerb and outer edge from the right side of `a`, past the junction, to the left side of `b`. `gap` is
 * the angle from a to b towards the right, in degrees. `level` is the part of the wanted radius that has
 * to be reached; with `build` off only `lack` is worked out. Around the outside of a road that turns back
 * the edge goes on for at most `tip` metres, as both sides may meet very far away.
 */
export function cornerBetween(a: Mouth, b: Mouth, gap: number, radius?: number, level = 1, build = true, depth = 0, tip = tipOf(a, b)): Corner {
  if (a.right < 0.05 !== b.left < 0.05 && radius === undefined && !depth) {
    // Only one road has a pavement: it stays in line with its road and ends where the corner gets there.
    // Where the edge hardly turns it would not get there, so the pavement gets narrower to a tip on both sides.
    const w = Math.max(a.right, b.left);
    const [c, d] = [{ ...a, right: w }, { ...b, left: w }];
    if (build) {
      const both = cornerBetween(c, d, gap, radius, 0);
      if (both.lack[0] + both.lack[1] === 0) {
        const atStart = a.right < 0.05;
        const ended = gap > LATE ? endPavement(both.edge, atStart, w) : both.edge;
        return { edge: gap < 180 ? clipPavement(ended, atStart, atStart ? c : a, atStart ? b : d) : ended, lack: cornerBetween({ ...a, right: 0 }, { ...b, left: 0 }, gap, radius, level, false).lack };
      }
    } else if (level > 0.1 && w < 10) {
      // There has to be room for that, unless it gets too tight anyway.
      const [one, two] = [cornerBetween(c, d, gap, radius, level, false).lack, cornerBetween({ ...a, right: 0 }, { ...b, left: 0 }, gap, radius, level, false).lack];
      return { edge: { kerb: [], outer: [] }, lack: [Math.max(one[0], two[0]), Math.max(one[1], two[1])] };
    }
  }
  const d: Flat = [a.dx, a.dz];
  const e: Flat = [b.dx, b.dz];
  const p = mouthPoint(a, a.half);
  const q = mouthPoint(b, -b.half);
  const p2 = mouthPoint(a, a.half + a.right);
  const q2 = mouthPoint(b, -b.half - b.left);
  if (depth) {
    if (!build) return { edge: { kerb: [], outer: [] }, lack: [0, 0] };
    const straight = Math.max(1, Math.ceil(apart(p, q) / LANE));
    return { edge: { kerb: bay(p, d, q, e, depth, straight), outer: bay(p2, d, q2, e, Math.max(0.05, depth - (a.right + b.left) / 2), straight) }, lack: [0, 0] };
  }
  const inner = gap < 180;
  const wide = Math.max(a.right, b.left);
  const cos = clamp(d[0] * e[0] + d[1] * e[1], -1, 1);
  const tan = cos > -0.9999999 ? Math.sqrt(Math.max(0, 1 - cos) / (1 + cos)) : 1e9;
  // Between roads at a sharp angle a large radius would begin far away.
  // On the outside it stays near the place where the middles of both roads meet, however sharp they turn.
  const sin = Math.sqrt(Math.max(0, 1 - cos) / 2);
  const wanted = radius ?? (inner ? cornerRadius(wide) * Math.min(1, 1.5 * tan) : Math.min(cornerRadius(wide) + a.half + b.half, Math.max(a.half, b.half) / Math.max(1e-9, 1 - sin)));
  const k = meet(p, d, q, e);
  const o = meet(p2, d, q2, e);
  // Side by side without touching, each seen from the other one.
  const free = (q2[0] - p2[0]) * -d[1] + (q2[1] - p2[1]) * d[0] > 0.04 && (p2[0] - q2[0]) * e[1] - (p2[1] - q2[1]) * e[0] > 0.04;
  const reach = gap > 270 || (k ? Math.max(k[0], k[1]) : Infinity) < 4 * apart(p, q) + 1;
  const lack: [number, number] = [0, 0];
  // Roads that come closer to each other have nothing but room between them here.
  const closing = free && k !== null && Math.max(k[0], k[1]) < 0;
  // Where a road goes on almost straight the edge is a long soft bend, on the outside around the same middle.
  const plain = wanted / Math.max(tan, 1e-9);
  const bend = Math.min(LONG, WIDE / Math.max(tan, 1e-9)) + (inner ? 0 : (a.half + b.half) / Math.max(tan, 1e-9));
  const soft = radius === undefined && gap > SOFT && gap < 360 - SOFT;
  const tangent = soft ? Math.max(plain, bend) : plain;
  // Of roads with different widths both edges would only meet far away then: the width changes on a short way instead.
  const step = Math.max(Math.abs(a.half - b.half), Math.abs(a.half + a.right - b.half - b.left));
  const taper = radius === undefined && Math.abs(180 - gap) < ONWARD && step > 0.02 && step > TAPER * Math.abs(d[0] * e[1] - d[1] * e[0]);
  if (k && o && (inner || soft) && reach && !closing && !taper) {
    const t = tangent * level + 0.01;
    for (const i of [0, 1] as const) lack[i] = Math.max(0, t - k[i], inner ? 0.02 - o[i] : 0);
    if (inner && !free && lack[0] + lack[1] === 0) lack[0] = lack[1] = UNKNOWN;
  }
  if (k && o && reach && !taper && Math.min(...k, ...o) > 0.01) {
    if (!build) return { edge: { kerb: [], outer: [] }, lack };
    const most = Math.min(k[0], k[1]);
    const t = Math.min(gap > 270 ? Math.max(tangent, most - tip) : tangent, most);
    const [x, x2] = [back(p, d, k[0]), back(p2, d, o[0])];
    const on = (c: Flat, v: Flat, l: number): Flat => [c[0] + v[0] * l, c[1] + v[1] * l];
    const [t1, t2] = [on(x, d, t), on(x, e, t)];
    // The outer arc begins beside the kerb arc, on the side with less room.
    const t3 = clamp(Math.min((t1[0] - x2[0]) * d[0] + (t1[1] - x2[1]) * d[1], (t2[0] - x2[0]) * e[0] + (t2[1] - x2[1]) * e[1]), 0.01, Math.min(o[0], o[1]));
    const [o1, o2] = [on(x2, d, t3), on(x2, e, t3)];
    const turn = 180 - (inner ? gap : 360 - gap);
    const arc = Math.max(1, Math.ceil(turn / 10), Math.ceil((Math.max(t, t3) * tan * turn) / 57.3 / LANE));
    const lead = (u: Flat, v: Flat, u2: Flat, v2: Flat): number => Math.ceil(Math.max(apart(u, v), apart(u2, v2)) / LANE - 1e-6);
    const [n1, n2] = [lead(p, t1, p2, o1), lead(t2, q, o2, q2)];
    const path = (from: Flat, a1: Flat, a2: Flat, to: Flat, r: number): Flat[] => {
      const out: Flat[] = [];
      for (let i = 0; i < n1; i++) out.push([lerp(from[0], a1[0], i / n1), lerp(from[1], a1[1], i / n1)]);
      const side: Flat = inner ? [-d[1], d[0]] : [d[1], -d[0]];
      for (let i = 0; i <= arc; i++) {
        if (i === arc) out.push(a2);
        else {
          const c = cosDeg((turn * i) / arc);
          const s = sinDeg((turn * i) / arc);
          out.push([a1[0] + r * (-s * d[0] + (1 - c) * side[0]), a1[1] + r * (-s * d[1] + (1 - c) * side[1])]);
        }
      }
      for (let i = 1; i <= n2; i++) out.push([lerp(a2[0], to[0], i / n2), lerp(a2[1], to[1], i / n2)]);
      return out;
    };
    return { edge: { kerb: path(p, t1, t2, q, t * tan), outer: path(p2, o1, o2, q2, t3 * tan) }, lack };
  }
  // No corner in front of both: a soft curve that leaves each road in its own direction.
  const turn = Math.min(180, Math.abs(180 - gap));
  const handle = turn < 1 ? 1 / 3 : ((2 / 3) * tanDeg(turn / 4)) / sinDeg(turn / 2);
  const long = Math.max(apart(p, q), apart(p2, q2));
  const n = clamp(Math.ceil((long * (1 + turn / 300)) / LANE), turn < 1 ? 1 : 6, 40);
  const curve = (from: Flat, to: Flat): Flat[] => {
    const h = apart(from, to) * handle;
    const [c1, c2] = [back(from, d, h), back(to, e, h)];
    return Array.from({ length: n + 1 }, (_, i): Flat => {
      const t = i / n;
      const s = 1 - t;
      const [w0, w1, w2, w3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
      return [w0 * from[0] + w1 * c1[0] + w2 * c2[0] + w3 * to[0], w0 * from[1] + w1 * c1[1] + w2 * c2[1] + w3 * to[1]];
    });
  };
  // Straight on, but not in line: there has to be room for the shift.
  const ahead = (p[0] - q[0]) * d[0] + (p[1] - q[1]) * d[1];
  const shift = Math.max(Math.abs((q[0] - p[0]) * -d[1] + (q[1] - p[1]) * d[0]), Math.abs((q2[0] - p2[0]) * -d[1] + (q2[1] - p2[1]) * d[0]));
  // Around the outside of a road that turns back any curve will do.
  const clean = taper ? ahead > 0.2 && ahead >= Math.max(shift * lerp(1, 2.5, level), 2 * level * Math.min(LONG, WIDE / Math.max(tan, 1e-9))) : gap > 270 || (gap < 150 ? free && (!k || closing) : ahead > 0.2 && ahead >= 3 * shift * (1 - Math.min(1, turn / 30)));
  if (!clean) for (const i of [0, 1]) lack[i] = Math.max(lack[i], UNKNOWN);
  return { edge: build ? { kerb: curve(p, q), outer: curve(p2, q2) } : { kerb: [], outer: [] }, lack };
}

/** Cut a pavement off along the outer edge of its own road, seen from the mouth `a` or `b` that has it. */
function clipPavement({ kerb, outer }: Edge, atStart: boolean, a: Mouth, b: Mouth): Edge {
  const [m, o, sign] = atStart ? [b, -b.half - b.left, -1] : [a, a.half + a.right, 1];
  const line = mouthPoint(m, o);
  /** How far inside the line, 0 on it. */
  const inside = (p: Flat): number => ((line[0] - p[0]) * -m.dz + (line[1] - p[1]) * m.dx) * sign;
  const out: Edge = { kerb: [], outer: [] };
  for (let i = 0; i < kerb.length; i++) {
    const [u, v] = [inside(kerb[i]), inside(outer[i])];
    const last = i ? inside(kerb[i - 1]) : u;
    if (i && u > 1e-3 !== last > 1e-3) {
      const t = (last - 1e-3) / (last - u);
      const tip: Flat = [lerp(kerb[i - 1][0], kerb[i][0], t), lerp(kerb[i - 1][1], kerb[i][1], t)];
      out.kerb.push(tip);
      out.outer.push(tip);
    }
    const t = u <= 1e-3 ? 0 : v >= 0 ? 1 : u / (u - v);
    out.kerb.push(kerb[i]);
    out.outer.push([lerp(kerb[i][0], outer[i][0], t), lerp(kerb[i][1], outer[i][1], t)]);
  }
  return out;
}

/** Degrees by which a road turns along a lead, from the mouth inwards. */
function turnOf(m: Mouth, lead: Lead | undefined): number {
  let [sum, x, z] = [0, m.dx, m.dz];
  for (const [, , dx, dz] of lead ?? []) {
    sum += atan2Deg(x * dz - z * dx, x * dx + z * dz);
    [x, z] = [dx, dz];
  }
  return sum;
}

/** The mouth as the corner on its right (1) or left side (-1) sees it. */
function innerMouth(m: Mouth, side: 1 | -1): Mouth {
  const lead = side > 0 ? m.inRight : m.inLeft;
  if (!lead?.length) return m;
  const [x, z, dx, dz, w] = lead[lead.length - 1];
  return { x, y: m.y, z, dx, dz, half: m.half, left: side > 0 ? m.left : w, right: side > 0 ? w : m.right };
}

/** Kerb and outer edge along cross-sections, on their right (1) or left side (-1). */
export function edgeAlong(rows: Lead, half: number, side: 1 | -1): Edge {
  const places = rows.map(([x, z, dx, dz, w]): [Flat, Flat] => {
    const at = { x, y: 0, z, dx, dz, half, left: 0, right: 0 };
    return [mouthPoint(at, side * half), mouthPoint(at, side * (half + w))];
  });
  const out: Edge = { kerb: [], outer: [] };
  places.forEach(([k1, o1], i) => {
    const [k0, o0] = places[Math.max(0, i - 1)];
    const n = i ? Math.max(1, Math.ceil(Math.max(apart(k0, k1), apart(o0, o1)) / LANE - 1e-6)) : 1;
    for (let j = 1; j <= n; j++) {
      out.kerb.push(j === n ? k1 : [lerp(k0[0], k1[0], j / n), lerp(k0[1], k1[1], j / n)]);
      out.outer.push(j === n ? o1 : [lerp(o0[0], o1[0], j / n), lerp(o0[1], o1[1], j / n)]);
    }
  });
  return out;
}

/** The same from a mouth along its lead, without the last place, where the corner begins. */
function leadEdge(m: Mouth, side: 1 | -1): Edge {
  const lead = side > 0 ? m.inRight : m.inLeft;
  if (!lead?.length) return { kerb: [], outer: [] };
  const { kerb, outer } = edgeAlong([[m.x, m.z, m.dx, m.dz, side > 0 ? m.right : m.left], ...lead], m.half, side);
  return { kerb: kerb.slice(0, -1), outer: outer.slice(0, -1) };
}

/** Both leads come to the same cross-section from both sides: the road just goes on between them. */
const goesOn = (a: Mouth, b: Mouth): boolean => hypot2(a.x - b.x, a.z - b.z) < 2e-3 && a.dx * b.dx + a.dz * b.dz < -0.999 && Math.abs(a.half - b.half) < 1e-6;

/** Angle from one mouth to another one that lies less than half a turn to its right. */
const gapTo = (a: Mouth, b: Mouth): number => atan2Deg(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz);

/**
 * The two corners of a bay: from `a` into the third road, and from there to `b`. `gap` is the whole angle
 * from a to b. Where the third road ends at one of them, the edge may run around its end to get there.
 */
export function bayCorners(a: Mouth, b: Mouth, gap: number, half: number, from: Lead[number], to: Lead[number], level: number, build: boolean): [Corner, Corner] {
  const into: Mouth = { x: from[0], y: 0, z: from[1], dx: from[2], dz: from[3], half, left: from[4], right: from[4] };
  const out: Mouth = { x: to[0], y: 0, z: to[1], dx: -to[2], dz: -to[3], half, left: to[4], right: to[4] };
  const gaps = [gapTo(a, into), gapTo(out, b)];
  const bend = atan2Deg(from[2] * to[3] - from[3] * to[2], from[2] * to[2] + from[3] * to[3]);
  for (let more = Math.round((gap + 180 - bend - gaps[0] - gaps[1]) / 360); more > 0; more--) gaps[gaps[0] <= gaps[1] ? 0 : 1] += 360;
  return [cornerBetween(a, into, gaps[0], undefined, level, build), cornerBetween(out, b, gaps[1], undefined, level, build)];
}

/** Angle from mouth `i` to the next one where the corner between them begins, behind their leads. */
export function innerGap(mouths: readonly Mouth[], i: number, gaps: readonly number[]): number {
  const [m, n] = [mouths[i], mouths[(i + 1) % mouths.length]];
  return gaps[i] + turnOf(n, n.inLeft) - turnOf(m, m.inRight);
}

/** The corner from mouth `i` to the next one, along their leads. `gaps` are those of the mouths. */
export function cornerAt(mouths: readonly Mouth[], i: number, gaps: readonly number[], level = 1, build = true): Corner {
  const k = (i + 1) % mouths.length;
  const [m, n] = [mouths[i], mouths[k]];
  const [a, b] = [innerMouth(m, 1), innerMouth(n, -1)];
  const gap = innerGap(mouths, i, gaps);
  const parts: Edge[] = [];
  let lack: [number, number] = [0, 0];
  if (goesOn(a, b)) parts.push({ kerb: [mouthPoint(a, a.half)], outer: [mouthPoint(a, a.half + a.right)] });
  else if (m.bay && m.bay.length > 1) {
    const { bay, bayHalf = m.half } = m;
    const [p, q] = bayCorners(a, b, gap, bayHalf, bay[0], bay[bay.length - 1], level, build);
    const along = edgeAlong(bay, bayHalf, -1);
    parts.push(p.edge, { kerb: along.kerb.slice(1, -1), outer: along.outer.slice(1, -1) }, q.edge);
    lack = [Math.max(...p.lack), Math.max(...q.lack)];
  } else {
    const bay = bayAt(mouths.map((v, j) => (j === i ? a : j === k ? b : v)), i, gap);
    const corner = bay && !build ? { edge: { kerb: [], outer: [] }, lack: bay.lack } : cornerBetween(a, b, gap, undefined, level, build, bay?.depth);
    parts.push(corner.edge);
    lack = corner.lack;
  }
  if (!build) return { edge: { kerb: [], outer: [] }, lack };
  const [before, after] = [leadEdge(m, 1), leadEdge(n, -1)];
  const all = [before, ...parts, { kerb: after.kerb.reverse(), outer: after.outer.reverse() }];
  return { edge: { kerb: all.flatMap((e) => e.kerb), outer: all.flatMap((e) => e.outer) }, lack };
}

/** All edges of a junction, from each mouth to the next one. */
export const edgesOf = (mouths: readonly Mouth[], gaps: readonly number[], level = 1): Edge[] => mouths.map((_, i) => cornerAt(mouths, i, gaps, level).edge);

/** Let a pavement get narrower to a tip at the start or the end of an edge. */
function endPavement(edge: Edge, atStart: boolean, width: number): Edge {
  const { kerb, outer } = edge;
  const at = [0];
  for (let i = 1; i < kerb.length; i++) at.push(at[i - 1] + apart(kerb[i - 1], kerb[i]));
  const total = at[at.length - 1];
  const long = Math.min(width * 2.5, 6, total * 0.7);
  if (!(long > 0.05)) return edge;
  const places = [...at, ...[0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((v) => (atStart ? v * long : total - v * long))].sort((a, b) => a - b).filter((v, i, list) => i === 0 || v - list[i - 1] > 1e-4);
  places[places.length - 1] = total;
  const out: Edge = { kerb: [], outer: [] };
  let i = 1;
  for (const s of places) {
    while (i < at.length - 1 && at[i] < s) i++;
    const u = at[i] > at[i - 1] ? clamp((s - at[i - 1]) / (at[i] - at[i - 1]), 0, 1) : 0;
    const on = (list: readonly Flat[]): Flat => [lerp(list[i - 1][0], list[i][0], u), lerp(list[i - 1][1], list[i][1], u)];
    const [k, o] = [on(kerb), on(outer)];
    const left = clamp((atStart ? s : total - s) / long, 0, 1);
    const part = 1 - (1 - left) * (1 - left);
    out.kerb.push(k);
    out.outer.push([lerp(k[0], o[0], part), lerp(k[1], o[1], part)]);
  }
  return out;
}

/**
 * Angles between mouths that follow each other towards the right, in degrees. Together they are always
 * one full turn: of roads side by side that come closer to each other the angle is below 0.
 */
export function gapsOf(mouths: readonly Mouth[], angle: (x: number, z: number) => number): number[] {
  const turns = mouths.map((m) => angle(m.dx, m.dz));
  const gaps = mouths.map((_, i) => {
    const g = turns[(i + 1) % turns.length] - turns[i];
    return g <= 0 ? g + 360 : g;
  });
  if (mouths.length === 2 && Math.min(...gaps) < 20) {
    // Two roads side by side, as where one turns back: what lies between them is where the other one is.
    const [a, b] = mouths;
    const right = (b.x - a.x) * -a.dz + (b.z - a.z) * a.dx > 0;
    const g = right === gaps[0] < 180 ? gaps[0] : right ? gaps[0] - 360 : gaps[0] + 360;
    return [g, 360 - g];
  }
  for (let sum = gaps.reduce((a, b) => a + b, 0); sum > 361; sum -= 360) gaps[gaps.indexOf(Math.max(...gaps))] -= 360;
  return gaps;
}

// ---------------------------------------------------------------------------------------------
// Cross-sections

export interface Section {
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
}

/** A corner that is too tight for cross-sections; from..to is built in one piece. */
export interface Tight {
  from: number;
  to: number;
  /** The drawn corner itself, without the room it needs. */
  first: number;
  last: number;
  /** Degrees, positive to the right. */
  turn: number;
  radius: number;
  /** There was not enough room for it. */
  crowded: boolean;
}

/** The middle line of a road. Beyond open ends it goes straight on. */
export class RoadLine {
  readonly curve: Curve;
  readonly total: number;
  readonly closed: boolean;
  readonly corners: readonly Tight[];

  constructor(curve: Curve, side: number) {
    this.curve = curve;
    this.total = curve.total;
    this.closed = curve.closed;
    const corners: Tight[] = [];
    for (const b of curve.bends ?? plainBends(curve)) {
      if (Math.abs(b.turn) < 1 || b.radius >= side + SPARE) continue;
      const extra = Math.max(0, Math.min(40, side * tanDeg(Math.min(160, Math.abs(b.turn)) / 2)) + 0.05 - b.tangent);
      const first = curve.at[b.from] - (b.to < b.from ? curve.total : 0);
      const last = curve.at[b.to];
      corners.push({ from: first - extra, to: last + extra, first, last, turn: b.turn, radius: b.radius, crowded: Math.abs(b.turn) > 160 });
    }
    corners.sort((a, b) => a.from - b.from);
    corners.forEach((c, i) => {
      const last = i > 0 ? corners[i - 1] : null;
      if (last && c.from < last.to + 0.02) {
        const middle = (Math.max(c.from, last.from) + Math.min(last.to, c.to)) / 2;
        last.to = middle - 0.01;
        c.from = middle + 0.01;
        last.crowded = c.crowded = true;
      }
      if (!this.closed && (c.from < 0.02 || c.to > this.total - 0.02)) {
        c.from = Math.max(0.02, c.from);
        c.to = Math.min(this.total - 0.02, c.to);
        c.crowded = true;
      }
    });
    if (this.closed && corners.length > 1) {
      const [first, last] = [corners[0], corners[corners.length - 1]];
      if (last.to - this.total > first.from - 0.02) {
        const middle = (last.to - this.total + first.from) / 2;
        last.to = middle + this.total - 0.01;
        first.from = middle + 0.01;
        last.crowded = first.crowded = true;
      }
    }
    this.corners = corners.filter((c) => c.to > c.from);
  }

  /** Distance along a closed line, brought into its length. */
  wrap(s: number): number {
    return this.closed ? s - this.total * Math.floor(s / this.total) : s;
  }

  section(at: number): Section {
    const c = this.curve;
    const s = this.wrap(at);
    let lo = 0;
    let hi = c.dirs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (c.at[mid] <= s) lo = mid;
      else hi = mid - 1;
    }
    const [a, b] = [c.points[lo], c.points[lo + 1]];
    const l = c.at[lo + 1] - c.at[lo];
    const [dx, dz] = c.dirs[lo];
    // Straight on beyond the ends, at the same height.
    const u = l > 0 ? (s - c.at[lo]) / l : 0;
    const v = clamp(u, 0, 1);
    const out = { x: a[0] + (b[0] - a[0]) * u, y: lerp(a[1], b[1], v), z: a[2] + (b[2] - a[2]) * u, dx, dz };
    const [ta, tb] = [c.tangents?.[lo], c.tangents?.[lo + 1]];
    if (ta && tb) {
      const [x, z] = [lerp(ta[0], tb[0], v), lerp(ta[1], tb[1], v)];
      const k = hypot2(x, z);
      if (k > 0.1) [out.dx, out.dz] = [x / k, z / k];
    }
    return out;
  }

  /** The road at `s`, looking along (1) or against (-1) the line. */
  mouth(s: number, way: 1 | -1, half: number, left: number, right: number): Mouth {
    const p = this.section(s);
    return { x: p.x, y: p.y, z: p.z, dx: p.dx * way, dz: p.dz * way, half, left: way > 0 ? left : right, right: way > 0 ? right : left };
  }

  /** Distances between `from` and `to`, in this order, where the line may turn. */
  between(from: number, to: number): number[] {
    const { at } = this.curve;
    const [lo, hi] = [Math.min(from, to) + 1e-3, Math.max(from, to) - 1e-3];
    const out: number[] = [];
    for (let turn = this.closed ? Math.floor(lo / this.total) : 0; turn * this.total < hi && (this.closed || turn === 0); turn++) {
      let [a, b] = [0, at.length];
      while (a < b) {
        const mid = (a + b) >> 1;
        if (at[mid] + turn * this.total <= lo) a = mid + 1;
        else b = mid;
      }
      for (; a < at.length && at[a] + turn * this.total < hi; a++) {
        const s = at[a] + turn * this.total;
        if (!out.length || s - out[out.length - 1] > 1e-3) out.push(s);
      }
    }
    return from > to ? out.reverse() : out;
  }

  /** A corner that is built in one piece lies between two places. */
  turns(from: number, to: number, which: (c: Tight) => boolean = () => true): boolean {
    const [lo, hi] = [Math.min(from, to), Math.max(from, to)];
    return this.corners.some((c) => which(c) && (this.closed ? [0, this.total, -this.total] : [0]).some((k) => c.to + k > lo + 0.01 && c.from + k < hi - 0.01));
  }

  /** The tight corner that `s` lies in, with its distances shifted to where `s` is on a closed line. */
  cornerOf(s: number): Tight | null {
    for (const k of this.closed ? [0, this.total, -this.total].map((v) => v + s - this.wrap(s)) : [0]) {
      for (const c of this.corners) if (s > c.from + k - 0.02 && s < c.to + k + 0.02) return { ...c, from: c.from + k, to: c.to + k, first: c.first + k, last: c.last + k };
    }
    return null;
  }

  /**
   * Cross-sections through a tight corner for one of its edges, seen in direction `way`, on the right (1)
   * or left side (-1) of it: at a sharp corner a single one that points to its tip. `width` is that of the
   * pavement. On the outside they fit to all others, on the inside only to those outside of the corner.
   */
  round(c: Tight, way: 1 | -1, side: 1 | -1, half: number, width: number): Lead {
    const turn = c.turn * way;
    const [one, two] = way > 0 ? [this.section(c.first - 0.01), this.section(c.last + 0.01)] : [this.section(c.last + 0.01), this.section(c.first - 0.01)];
    const [at, end] = way > 0 ? [this.section(c.first), this.section(c.last)] : [this.section(c.last), this.section(c.first)];
    const u: Flat = [one.dx * way, one.dz * way];
    const v: Flat = [two.dx * way, two.dz * way];
    const l = hypot2(u[0] - v[0], u[1] - v[1]) || 1;
    /** Away from the middle of the bend. */
    const out: Flat = [(u[0] - v[0]) / l, (u[1] - v[1]) / l];
    const cos = cosDeg(Math.min(150, Math.abs(turn)) / 2);
    const row = (k: Flat, n: Flat, w: number): Lead[number] => [k[0] - n[0] * half, k[1] - n[1] * half, n[1] * side, -n[0] * side, Math.round(w * 100) / 100];
    const inner = turn > 0 === side > 0;
    if (!inner && c.radius > 0) {
      const list = way > 0 ? [c.first, ...this.between(c.first, c.last), c.last] : [c.last, ...this.between(c.last, c.first), c.first];
      return list.map((s, i) => {
        const p = i === 0 ? { ...at, dx: one.dx, dz: one.dz } : i === list.length - 1 ? { ...end, dx: two.dx, dz: two.dz } : this.section(s);
        return [p.x, p.z, p.dx * way, p.dz * way, width];
      });
    }
    const tangent = c.radius * tanDeg(Math.abs(turn) / 2);
    const tip: Flat = [at.x + u[0] * tangent, at.z + u[1] * tangent];
    const beside = (o: number): Flat => [tip[0] + (out[0] * o) / cos, tip[1] + (out[1] * o) / cos];
    if (!inner) return [row(beside(half), out, width / cos)];
    const radius = c.radius - half;
    if (radius < 0.05) return [row(beside(-half), [-out[0], -out[1]], width / cos)];
    // The kerb is still a bend, the edge behind the pavement hardly any more: just enough to keep its points in order.
    const middle = beside(-c.radius);
    const most = Math.max(0.1, c.radius - half - width);
    const behind = beside(-half - width - most);
    const n = Math.max(2, Math.ceil(Math.abs(turn) / 20));
    return Array.from({ length: n + 1 }, (_, i) => {
      const [co, si] = [cosDeg((turn * i) / n), sinDeg((turn * i) / n)];
      // From the middle to where the bend begins, turned along it.
      const [x, z] = [u[1] * side, -u[0] * side];
      const a: Flat = [x * co - z * si, x * si + z * co];
      const k: Flat = [middle[0] + a[0] * radius, middle[1] + a[1] * radius];
      const o: Flat = [behind[0] + a[0] * most, behind[1] + a[1] * most];
      const w = width > 0.05 ? apart(o, k) : 0;
      return row(k, w > 0.05 ? [(o[0] - k[0]) / w, (o[1] - k[1]) / w] : [-a[0], -a[1]], w);
    });
  }

  /** The nearest place from `s` in direction `way` that does not lie in a tight corner. */
  clear(s: number, way: 1 | -1): number {
    const w = this.wrap(s);
    for (let i = 0; i < this.corners.length; i++) {
      const c = this.corners[way > 0 ? i : this.corners.length - 1 - i];
      for (const k of this.closed ? [0, this.total, -this.total] : [0]) {
        if (w > c.from + k - 0.02 && w < c.to + k + 0.02) return s + (way > 0 ? c.to + k + 0.02 - w : c.from + k - 0.02 - w);
      }
    }
    return s;
  }
}

/** Corners of a line that was drawn without bends. */
function plainBends(c: Curve): { from: number; to: number; turn: number; radius: number; tangent: number }[] {
  const out: { from: number; to: number; turn: number; radius: number; tangent: number }[] = [];
  const n = c.dirs.length;
  for (let i = c.closed ? 0 : 1; i < n; i++) {
    const [a, b] = [c.dirs[(i + n - 1) % n], c.dirs[i]];
    const cos = a[0] * b[0] + a[1] * b[1];
    const sin = a[0] * b[1] - a[1] * b[0];
    // Small steps of a soft curve are no corners.
    if (c.smooth && cos > 0.9) continue;
    if (cos > 0.9998) continue;
    out.push({ from: i, to: i, turn: atan2Deg(sin, cos), radius: 0, tangent: 0 });
  }
  return out;
}


// ---------------------------------------------------------------------------------------------
// Ends

export type EndStyle = "straight" | "round" | "turn";

/** Radius of the turning place at the end of a road. */
export const turnRadius = (half: number): number => Math.max(5, half * 2.2);

/** Radius of the bends that lead into a turning place. */
const neckRadius = (pavement: number): number => Math.max(6, pavement + 3);

/** How much of the road an end takes, measured back from its last point. */
export function endLength(style: EndStyle, half: number, pavement: number): number {
  if (style === "straight") return 0;
  if (style === "round") return half;
  const r = turnRadius(half);
  const f = neckRadius(pavement);
  return Math.sqrt((r + f) * (r + f) - (half + f) * (half + f));
}

/** Kerb and outer edge around an end, from the right side of the mouth to its left. The mouth looks back along the road. */
export function endEdge(m: Mouth, style: EndStyle): Edge {
  // Seen from the mouth: u away from the road, v to its right side.
  const at = (u: number, v: number): Flat => [m.x - m.dx * u - m.dz * v, m.z - m.dz * u + m.dx * v];
  const line: { u: number; v: number; nu: number; nv: number }[] = [];
  const w = m.half;
  const arc = (cu: number, cv: number, r: number, from: number, to: number, out: number, skip: boolean): void => {
    const n = Math.max(3, Math.ceil(Math.abs(to - from) / 10), Math.ceil((Math.abs(to - from) * r) / 57.3 / LANE));
    for (let i = skip ? 1 : 0; i <= n; i++) {
      const a = lerp(from, to, i / n);
      const [c, s] = [cosDeg(a), sinDeg(a)];
      line.push({ u: cu + r * c, v: cv + r * s, nu: c * out, nv: s * out });
    }
  };
  if (style === "turn") {
    const r = turnRadius(w);
    const f = neckRadius(Math.max(m.left, m.right));
    const away = endLength("turn", w, Math.max(m.left, m.right));
    // From the edge of the road in a bend outwards, around the place and back.
    const a = atan2Deg(w + f, away);
    arc(0, w + f, f, -90, -a, -1, false);
    arc(away, 0, r, 180 - a, a - 180, 1, true);
    arc(0, -w - f, f, a, 90, -1, true);
  } else arc(0, 0, w, 90, -90, 1, false);
  const steps = [0];
  for (let i = 1; i < line.length; i++) steps.push(steps[i - 1] + hypot2(line[i].u - line[i - 1].u, line[i].v - line[i - 1].v));
  const total = steps[steps.length - 1] || 1;
  const kerb = line.map((p) => at(p.u, p.v));
  const outer = line.map((p, i) => {
    const t = steps[i] / total;
    const width = lerp(m.right, m.left, t * t * (3 - 2 * t));
    return at(p.u + p.nu * width, p.v + p.nv * width);
  });
  return { kerb, outer };
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { hypot2, lerp } from "./dmath.ts";

/** Polygon point [u, v, height]; the third value is only carried along. */
export type PolyPoint = [number, number, number];
export type Loop = PolyPoint[];

export interface Triangulation {
  points: PolyPoint[];
  /** Triples of indices, counter-clockwise in the (u, v) plane. */
  indices: number[];
  /** The outline or a hole crossed itself or another loop. */
  crossing: boolean;
  /** The triangle budget ran out. */
  truncated: boolean;
}

export function loopArea(loop: Loop): number {
  let sum = 0;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    sum += loop[j][0] * loop[i][1] - loop[i][0] * loop[j][1];
  }
  return sum / 2;
}

/** Drop points that repeat their predecessor. */
export function cleanLoop(loop: Loop): Loop {
  const out: Loop = [];
  for (const p of loop) {
    const q = out[out.length - 1];
    if (!q || hypot2(p[0] - q[0], p[1] - q[1]) > 0.005) out.push(p);
  }
  while (out.length > 1 && hypot2(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.005) out.pop();
  return out;
}

/** Even-odd test for one loop. */
export function insideLoop(loop: Loop, u: number, v: number): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i];
    const b = loop[j];
    if (a[1] > v !== b[1] > v && u < a[0] + ((v - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}

/** Inside the outline and outside every hole. loops[0] is the outline. */
export function insideLoops(loops: Loop[], u: number, v: number): boolean {
  if (!insideLoop(loops[0], u, v)) return false;
  for (let i = 1; i < loops.length; i++) if (insideLoop(loops[i], u, v)) return false;
  return true;
}

export function distanceToLoops(loops: Loop[], u: number, v: number): number {
  let best = Infinity;
  for (const loop of loops) {
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const ax = loop[j][0];
      const ay = loop[j][1];
      const ex = loop[i][0] - ax;
      const ey = loop[i][1] - ay;
      const l2 = ex * ex + ey * ey;
      const t = l2 > 0 ? Math.min(1, Math.max(0, ((u - ax) * ex + (v - ay) * ey) / l2)) : 0;
      const dx = u - ax - ex * t;
      const dy = v - ay - ey * t;
      best = Math.min(best, dx * dx + dy * dy);
    }
  }
  return Math.sqrt(best);
}

interface Edge {
  a: PolyPoint;
  b: PolyPoint;
  loop: number;
}

function edgesOf(loops: Loop[]): Edge[] {
  const out: Edge[] = [];
  loops.forEach((loop, l) => {
    for (let i = 0; i < loop.length; i++) out.push({ a: loop[i], b: loop[(i + 1) % loop.length], loop: l });
  });
  return out;
}

function edgeAt(e: Edge, v: number): PolyPoint {
  const t = (v - e.a[1]) / (e.b[1] - e.a[1]);
  return [lerp(e.a[0], e.b[0], t), v, lerp(e.a[2], e.b[2], t)];
}

/** Pairs of edges between which the row at height v is inside, from left to right. */
function scan(edges: Edge[], loopCount: number, v: number): [Edge, Edge][] {
  const hits: { u: number; e: Edge; i: number }[] = [];
  edges.forEach((e, i) => {
    if (e.a[1] > v !== e.b[1] > v) hits.push({ u: edgeAt(e, v)[0], e, i });
  });
  hits.sort((p, q) => p.u - q.u || p.i - q.i);
  const state = new Array<boolean>(loopCount).fill(false);
  let holes = 0;
  let open: Edge | null = null;
  const out: [Edge, Edge][] = [];
  for (const h of hits) {
    state[h.e.loop] = !state[h.e.loop];
    if (h.e.loop > 0) holes += state[h.e.loop] ? 1 : -1;
    const inside = state[0] && holes === 0;
    if (inside && !open) open = h.e;
    else if (!inside && open) {
      out.push([open, h.e]);
      open = null;
    }
  }
  return out;
}

/** Intervals of u that lie inside at height v. */
export function rowIntervals(loops: Loop[], v: number): [number, number][] {
  return scan(edgesOf(loops), loops.length, v).map(([l, r]) => [edgeAt(l, v)[0], edgeAt(r, v)[0]]);
}

export function intersectIntervals(a: [number, number][], b: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const lo = Math.max(a[i][0], b[j][0]);
    const hi = Math.min(a[i][1], b[j][1]);
    if (hi > lo) out.push([lo, hi]);
    if (a[i][1] < b[j][1]) i++;
    else j++;
  }
  return out;
}

export function cutInterval(list: [number, number][], lo: number, hi: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of list) {
    if (hi <= a || lo >= b) {
      out.push([a, b]);
      continue;
    }
    if (lo > a) out.push([a, lo]);
    if (hi < b) out.push([hi, b]);
  }
  return out;
}

function cross(a: PolyPoint, b: PolyPoint, c: PolyPoint): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function samePoint(a: PolyPoint, b: PolyPoint): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

function properCross(a: PolyPoint, b: PolyPoint, c: PolyPoint, d: PolyPoint): boolean {
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  return d1 > 0 !== d2 > 0 && d3 > 0 !== d4 > 0 && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0;
}

/** p lies on the segment a-b but is not one of its ends. */
function onSegment(p: PolyPoint, a: PolyPoint, b: PolyPoint): boolean {
  if (samePoint(p, a) || samePoint(p, b) || cross(a, b, p) !== 0) return false;
  const t = (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]);
  const l = (b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]);
  return t > 0 && t < l;
}

/** Counts work, one unit is roughly 10 ns. False when there is none left. */
export type Spend = (units: number) => boolean;
const NOTHING = { points: [], indices: [], truncated: true };

/** Slow but unbreakable: cut into horizontal bands between all vertices and crossings. */
function bands(loops: Loop[], maxTriangles: number, spend?: Spend): Pick<Triangulation, "points" | "indices" | "truncated"> {
  const edges = edgesOf(loops);
  if (spend && !spend(edges.length * edges.length)) return NOTHING;
  const levels: number[] = [];
  for (const loop of loops) for (const p of loop) levels.push(p[1]);
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const { a, b } = edges[i];
      const { a: c, b: d } = edges[j];
      if (properCross(a, b, c, d)) {
        const t = cross(c, d, a) / (cross(c, d, a) - cross(c, d, b));
        levels.push(lerp(a[1], b[1], t));
      }
    }
  }
  // Crossings can be as many as pairs of edges, and all edges are looked at in every band.
  if (spend && !spend(levels.length * (20 + edges.length))) return NOTHING;
  levels.sort((p, q) => p - q);
  const points: PolyPoint[] = [];
  const indices: number[] = [];
  let lo = levels[0];
  for (const hi of levels) {
    if (hi - lo < 1e-6) continue;
    for (const [l, r] of scan(edges, loops.length, (lo + hi) / 2)) {
      if (indices.length / 3 + 2 > maxTriangles) return { points, indices, truncated: true };
      const quad = [edgeAt(l, lo), edgeAt(r, lo), edgeAt(r, hi), edgeAt(l, hi)];
      const base = points.length;
      points.push(...quad);
      if (quad[1][0] - quad[0][0] > 1e-7) indices.push(base, base + 1, base + 2);
      if (quad[2][0] - quad[3][0] > 1e-7) indices.push(base, base + 2, base + 3);
    }
    lo = hi;
  }
  return { points, indices, truncated: false };
}

/** The direction from ring position i towards p starts inside the polygon. */
function opensTowards(pts: PolyPoint[], ring: number[], i: number, p: PolyPoint): boolean {
  const a = pts[ring[(i + ring.length - 1) % ring.length]];
  const b = pts[ring[i]];
  const c = pts[ring[(i + 1) % ring.length]];
  return cross(a, b, c) >= 0 ? cross(a, b, p) >= 0 && cross(b, c, p) >= 0 : cross(a, b, p) >= 0 || cross(b, c, p) >= 0;
}

/** Join all holes to the outline with bridges. Returns null if no clean bridge exists. */
function joinHoles(pts: PolyPoint[], rings: number[][]): number[] | null {
  let ring = rings[0];
  const rest = rings.slice(1).sort((a, b) => Math.max(...b.map((i) => pts[i][0])) - Math.max(...a.map((i) => pts[i][0])));
  while (rest.length) {
    const hole = rest.shift()!;
    let start = 0;
    for (let i = 1; i < hole.length; i++) if (pts[hole[i]][0] > pts[hole[start]][0]) start = i;
    const m = pts[hole[start]];
    const order = ring
      .map((v, i) => ({ i, d: hypot2(pts[v][0] - m[0], pts[v][1] - m[1]) }))
      .sort((p, q) => p.d - q.d || p.i - q.i);
    const clear = (v: PolyPoint): boolean => {
      for (const r of [ring, hole, ...rest]) {
        for (let i = 0; i < r.length; i++) {
          const a = pts[r[i]];
          const b = pts[r[(i + 1) % r.length]];
          if (properCross(m, v, a, b) || onSegment(a, m, v) || onSegment(v, a, b) || onSegment(m, a, b)) return false;
        }
      }
      return true;
    };
    const hit = order.find(({ i }) => opensTowards(pts, ring, i, m) && clear(pts[ring[i]]));
    if (!hit) return null;
    const turned = [...hole.slice(start), ...hole.slice(0, start), hole[start]];
    ring = [...ring.slice(0, hit.i + 1), ...turned, ...ring.slice(hit.i)];
  }
  return ring;
}

function clipEars(pts: PolyPoint[], input: number[], spend?: Spend): number[] | null {
  const ring = input.slice();
  const out: number[] = [];
  let i = 0;
  let misses = 0;
  while (ring.length > 3) {
    const n = ring.length;
    i %= n;
    const ia = ring[(i + n - 1) % n];
    const ib = ring[i];
    const ic = ring[(i + 1) % n];
    const a = pts[ia];
    const b = pts[ib];
    const c = pts[ic];
    const area = cross(a, b, c);
    let ear = area > 0;
    if (ear && spend && !spend(n)) return null;
    if (area === 0) {
      ring.splice(i, 1);
      misses = 0;
      continue;
    }
    for (let k = 0; ear && k < n; k++) {
      const p = pts[ring[k]];
      if (samePoint(p, a) || samePoint(p, b) || samePoint(p, c)) continue;
      if (cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0) ear = false;
    }
    if (ear) {
      out.push(ia, ib, ic);
      ring.splice(i, 1);
      misses = 0;
      i++; // skip one vertex: gives rounder triangles than clipping a fan
    } else {
      i++;
      if (++misses > ring.length) return null;
    }
  }
  if (ring.length === 3 && cross(pts[ring[0]], pts[ring[1]], pts[ring[2]]) > 0) out.push(ring[0], ring[1], ring[2]);
  return out;
}

/** Triangulate an outline (loops[0]) with holes. Works for any input, even self-crossing ones. */
export function triangulate(loops: Loop[], maxTriangles = 20000, spend?: Spend): Triangulation {
  const edges = edgesOf(loops);
  let crossing = false;
  if (spend && !spend(edges.length * edges.length)) return { ...NOTHING, crossing };
  for (let i = 0; i < edges.length && !crossing; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      if (properCross(edges[i].a, edges[i].b, edges[j].a, edges[j].b)) {
        crossing = true;
        break;
      }
    }
  }
  const nested = loops.slice(1).every((h, i) => insideLoop(loops[0], h[0][0], h[0][1]) && loops.every((o, k) => k === 0 || k === i + 1 || !insideLoop(o, h[0][0], h[0][1])));
  if (!crossing && nested) {
    const points: PolyPoint[] = [];
    let expected = 0;
    const rings = loops.map((loop, l) => {
      const base = points.length;
      points.push(...loop);
      const area = loopArea(loop);
      expected += l === 0 ? Math.abs(area) : -Math.abs(area);
      const ids = loop.map((_, i) => base + i);
      return area > 0 === (l === 0) ? ids : ids.reverse();
    });
    const ring = joinHoles(points, rings);
    const indices = ring && clipEars(points, ring, spend);
    if (indices && indices.length / 3 <= maxTriangles) {
      let got = 0;
      for (let i = 0; i < indices.length; i += 3) got += cross(points[indices[i]], points[indices[i + 1]], points[indices[i + 2]]) / 2;
      if (Math.abs(got - expected) <= 1e-6 * Math.max(1, expected)) return { points, indices, crossing, truncated: false };
    }
  }
  return { ...bands(loops, maxTriangles, spend), crossing };
}

/** Halve long edges until none is longer than `size`. Returns null if that needs too many points. */
export function refine(input: PolyPoint[], triangles: number[], size: number, maxPoints: number, charge: (points: number) => boolean): { points: PolyPoint[]; indices: number[] } | null {
  const points = input.slice();
  const indices: number[] = [];
  const middle = new Map<number, number>();
  const todo: number[] = [];
  for (let i = triangles.length - 3; i >= 0; i -= 3) todo.push(triangles[i], triangles[i + 1], triangles[i + 2]);
  while (todo.length) {
    const c = todo.pop()!;
    const b = todo.pop()!;
    const a = todo.pop()!;
    const tri = [a, b, c];
    let longest = -1;
    let most = size + 1e-9;
    for (let k = 0; k < 3; k++) {
      const p = points[tri[k]];
      const q = points[tri[(k + 1) % 3]];
      const d = hypot2(p[0] - q[0], p[1] - q[1]);
      if (d > most) {
        most = d;
        longest = k;
      }
    }
    if (longest < 0) {
      indices.push(a, b, c);
      continue;
    }
    const p = tri[longest];
    const q = tri[(longest + 1) % 3];
    const o = tri[(longest + 2) % 3];
    // Both triangles at an edge find the same middle point, so no gaps appear.
    const key = Math.min(p, q) * 4194304 + Math.max(p, q);
    let m = middle.get(key);
    if (m === undefined) {
      if (points.length >= maxPoints || (points.length % 256 === 0 && !charge(256))) return null;
      const u = points[p];
      const v = points[q];
      m = points.push([(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2]) - 1;
      middle.set(key, m);
    }
    todo.push(p, m, o, m, q, o);
  }
  return { points, indices };
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Finds out where roads meet and how far each of them gives way to the junction. The result is stored in
// the shapes (`joins`, `stretch`), so that every road can still be built alone. Only the safe maths of
// the core is used, as all players of a game have to get the same roads.

import { atan2Deg, cosDeg, hypot2, lerp, sinDeg, tanDeg } from "../core/dmath.ts";
import { resolveParams } from "../core/params.ts";
import { fillLoop } from "../core/road-mesh.ts";
import { endStyle, roadLine, roadSize } from "../core/road-kit.ts";
import type { RoadSize } from "../core/road-kit.ts";
import { UNKNOWN, VERGE, bayCorners, cornerAt, edgesOf, endLength, gapsOf, innerGap, laneOffsets, mouthPoint, turnRadius } from "../core/road.ts";
import type { Flat, Lead, Mouth, RoadLine, Section, Tight } from "../core/road.ts";
import { MAX_ARMS, MAX_LEAD, validateShape } from "../core/shape.ts";
import type { LineJoin, LineShape, Params, Placement, RoadArm, Shape, Terrain } from "../core/types.ts";
import type { PreparedKit } from "../core/validate.ts";

/** A road for solveRoads(). */
export type RoadInput = { kit: PreparedKit; params?: Params; shape: Shape };
type Joined = Pick<LineShape, "joins" | "stretch" | "room">;

/** An end this much beside the other road still joins it. */
export const JOIN_MARGIN = 0.25;
const CELL = 16;
/** Steps of work before it gives up, so that no file can stall a program.. */
const MAX_WORK = 4_000_000;
/** The part of it for junctions. With the rest, roads that could not be joined give way to each other. */
const FOR_JUNCTIONS = 0.68;
/** So many pieces can be passed over in one step of work. */
const LOOKS = 16;
/** Metres of a road that share one look at what lies beside them. */
const BESIDE = 2;
/** As many as a shape may have openings, and how many of them junctions may take. */
const MAX_JOINS = 64;
const MAX_JUNCTIONS = 60;
/** How far a road may be cut off, with whole pavements and with shared ones. */
const MAX_CUT = 40;
const MAX_CUT_SHARED = 80;
/** Beyond this, roads at a sharp angle rather share the room for their pavements. */
const FAR_CUT = 25;
/** Roads hardly get longer than they were drawn. */
const MAX_STRETCH = 2.5;
const MAX_NODE = 42;
/** Roads this much above each other have nothing to do with each other. */
const APART = 1;
const LEVELS = [1, 0.75, 0.5, 0.3, 0.1];
/** Kept free between two junctions. */
const BETWEEN = 0.1;
/** Carriageways may overlap this much before one gives way. */
const OVERLAP = 0.1;
/** A road is looked at every half metre, and only every few metres where nothing is near. */
const STEP = 0.5;
const SKIP = 8;
/** Where a road gives way it keeps clear of the other one, but not further than this. */
const CLEAR = 2;
/** Shorter pieces that hang on nothing are left out. */
const SCRAP = 10;
/** But of a road that would disappear completely the longest piece stays if it has this many metres. */
const REST = 3;
/** A rest of a road up to this long may disappear in a junction that needs more room. */
const SWALLOW = 12;
/** By how much a pavement may get narrower per metre. */
const NARROW = 0.3;

interface Road {
  index: number;
  line: RoadLine;
  size: RoadSize;
  /** Parts of the road that belong to junctions, from..to, not wrapped. Widths are those at both ends. */
  cuts: Gap[];
  stretch: [number, number];
  /** Radius of the turning places at its start and end, 0 without one. */
  places: [number, number];
  /** Corners without enough room that no junction could be made of. */
  folds: { lo: number; hi: number; back: boolean }[];
  room: [number, number, number][];
  /** Not all of it was compared with the others, there was too much to do. */
  raw: boolean;
  /** The turning place at its start or end is left out. */
  noTurn: [boolean, boolean];
}

interface Gap {
  from: number;
  to: number;
  join: LineJoin;
  before?: [number, number];
  after?: [number, number];
}

/** One road at a junction, between two places along it. */
interface Pass {
  road: Road;
  lo: number;
  hi: number;
  /** The road ends here instead of going on. */
  first: boolean;
  last: boolean;
  /** It does go on before (-1) or after (1) it, but another road is there. */
  blind?: 1 | -1;
}

interface Arm {
  pass: Pass;
  way: 1 | -1;
  s: number;
}

/**
 * How far every arm is cut off, and where the corners on its left and right side begin. That is often
 * further in, as one of them needs more room than the other, or the road turns on the way.
 */
interface Cuts {
  at: number[];
  left: number[];
  right: number[];
  /** For corners across a third road: the stretch of it between both arms. */
  bays: (Bay | null)[];
  /** Part of their width that the pavements have at every corner, as there may be no room for more. */
  parts: number[];
}

interface Bay {
  pass: Pass;
  way: 1 | -1;
  /** Where the two arms meet the road, and where its edge begins and ends between them. */
  ends: [number, number];
  from: number;
  to: number;
}

interface Junction {
  passes: Pass[];
  arms: Arm[];
  /** Cuts at the smallest and at full radius, and those that were chosen. */
  least: Cuts;
  most: Cuts;
  cuts: Cuts;
  /** What was found at first and became this junction. Empty if it is that itself. */
  meets: readonly Junction[];
  /** The pavements of its roads share the room between them. */
  shared: boolean;
  /** Other roads are near. */
  crowded: boolean;
  /** All corners begin where the roads are cut off. */
  plain: boolean;
  /** The arms where they are cut off, once that is settled. */
  mouths: Mouth[];
}

/** The ground a junction covers, pavements included. */
interface Area {
  j: Junction;
  loop: Flat[];
  box: [number, number, number, number];
  y: number;
}

const NONE: Cuts = { at: [], left: [], right: [], bays: [], parts: [] };
const junction = (passes: Pass[], meets: readonly Junction[] = []): Junction => ({ passes, arms: [], least: NONE, most: NONE, cuts: NONE, meets, shared: false, crowded: false, plain: false, mouths: [] });
const partsOf = (j: Junction): readonly Junction[] => (j.meets.length ? j.meets : [j]);

interface Piece {
  road: Road;
  /** Its place in the list of all pieces. */
  index: number;
  at: number;
  length: number;
  a: Flat;
  b: Flat;
  ya: number;
  yb: number;
  /** At a sharp corner its outer edge goes on beyond both ends, and which pavement lies there. */
  before: number;
  after: number;
  corners: [number, number];
}

class Solver {
  private work = 0;
  /** Steps it may take at the moment, and altogether. */
  private limit: number;
  private readonly budget: number;
  private readonly solved = new Map<string, Cuts | null>();
  private readonly passed = new Map<string, boolean>();
  private readonly strips = new Map<Road, Map<number, Piece[]>>();
  private readonly roads: Road[];
  private readonly cells = new Map<string, Piece[]>();
  private readonly pieces: Piece[] = [];
  private readonly widest: { side: number; pavement: number };
  /** Widths of both pavements at places of roads, as long as no road gives way. */
  private memo: Map<string, [number, number]> | null = new Map();
  private areas = new Map<string, Area[]>();
  private found: Junction[] = [];
  /** Those that no junction could be made of. */
  private readonly lost = new Set<Junction>();

  constructor(roads: Road[], budget: number) {
    this.roads = roads;
    this.budget = budget;
    // The rest is kept, so that roads without a junction can still give way to each other.
    this.limit = budget * FOR_JUNCTIONS;
    this.widest = { side: Math.max(0, ...roads.map((r) => r.size.side)), pavement: Math.max(0, ...roads.map((r) => Math.max(r.size.left, r.size.right))) };
    for (const road of roads) {
      const c = road.line.curve;
      const sharp = new Map(road.line.corners.filter((t) => t.radius === 0 && Math.abs(t.turn) <= 150).map((t) => [t.first, t]));
      for (let i = 0; i < c.dirs.length; i++) {
        const [p, q] = [c.points[i], c.points[i + 1]];
        const piece: Piece = { road, index: this.pieces.length, at: c.at[i], length: c.at[i + 1] - c.at[i], a: [p[0], p[2]], b: [q[0], q[2]], ya: p[1], yb: q[1], before: 0, after: 0, corners: [0, 0] };
        if (piece.length <= 0) continue;
        const tip = (s: number): [number, number] => {
          const t = sharp.get(c.closed && s >= c.total ? 0 : s);
          return t ? [road.size.half * tanDeg(Math.abs(t.turn) / 2), t.turn > 0 ? road.size.left : road.size.right] : [0, 0];
        };
        [piece.before, piece.corners[0]] = tip(c.at[i]);
        [piece.after, piece.corners[1]] = tip(c.at[i + 1]);
        this.pieces.push(piece);
        for (const key of this.along(piece.a, piece.b)) {
          const list = this.cells.get(key);
          if (list) list.push(piece);
          else this.cells.set(key, [piece]);
        }
      }
    }
  }

  private charge(n: number): boolean {
    this.work += n;
    return this.work <= this.limit;
  }

  /** Cells that a piece may touch. */
  private along(a: Flat, b: Flat): Set<string> {
    const out = new Set<string>();
    const n = Math.max(1, Math.ceil(hypot2(b[0] - a[0], b[1] - a[1]) / CELL));
    for (let i = 0; i < n && this.charge(1); i++) {
      const [p, q] = [i / n, (i + 1) / n].map((t): Flat => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      for (let x = Math.floor(Math.min(p[0], q[0]) / CELL); x <= Math.floor(Math.max(p[0], q[0]) / CELL); x++) {
        for (let z = Math.floor(Math.min(p[1], q[1]) / CELL); z <= Math.floor(Math.max(p[1], q[1]) / CELL); z++) out.add(`${x},${z}`);
      }
    }
    return out;
  }

  /** Pieces that may lie within `reach` of a place. */
  private near(x: number, z: number, reach: number): Set<Piece> {
    const out = new Set<Piece>();
    for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) {
      for (let k = Math.floor((z - reach) / CELL); k <= Math.floor((z + reach) / CELL); k++) {
        const list = this.cells.get(`${i},${k}`);
        if (!list || !this.charge(1 + list.length)) continue;
        for (const p of list) out.add(p);
      }
    }
    return out;
  }

  /** Pieces that can reach a pavement of this road around a place. Looked up once every two metres. */
  private beside(road: Road, s: number): readonly Piece[] {
    const key = Math.floor(s / BESIDE);
    let strip = this.strips.get(road);
    if (!strip) this.strips.set(road, (strip = new Map()));
    const known = strip.get(key);
    if (known) return known;
    const m = road.line.section((key + 0.5) * BESIDE);
    const reach = road.size.side + this.widest.pavement * 1.5 + BESIDE / 2 + 0.1;
    const list = [...this.near(m.x, m.z, reach + this.widest.side)].filter((q) => distance(m.x, m.z, q) < reach + q.road.size.half);
    strip.set(key, list);
    return list;
  }

  // --- where roads meet ------------------------------------------------------------------------

  /** The road at s where it meets another one of this width. */
  private pass(road: Road, s: number, other: RoadSize, slant: number): Pass {
    const { line } = road;
    const reach = (other.side + JOIN_MARGIN) / Math.max(0.8, slant);
    // Of a very short road only the nearer end counts.
    const first = !line.closed && s <= reach && s <= line.total / 2;
    const last = !line.closed && !first && line.total - s <= reach;
    return { road, lo: s, hi: s, first, last };
  }

  private meetings(): Junction[] {
    const out: Junction[] = [];
    const add = (p: Piece, sp: number, q: Piece, sq: number): void => {
      const slant = Math.abs(((p.b[0] - p.a[0]) * (q.b[1] - q.a[1]) - (p.b[1] - p.a[1]) * (q.b[0] - q.a[0])) / (p.length * q.length));
      if (out.length < 4000) out.push(junction([this.pass(p.road, sp, q.road.size, slant), this.pass(q.road, sq, p.road.size, slant)]));
    };
    const level = (p: Piece, sp: number, q: Piece, sq: number): boolean => Math.abs(p.ya + ((p.yb - p.ya) * (sp - p.at)) / p.length - q.ya - ((q.yb - q.ya) * (sq - q.at)) / q.length) <= APART;
    /** Places of the same road that are neighbours along it. */
    const same = (p: Piece, sp: number, q: Piece, sq: number): boolean => {
      if (p.road !== q.road) return false;
      const d = Math.abs(sp - sq);
      return Math.min(d, p.road.line.closed ? p.road.line.total - d : d) < p.road.size.side * 3;
    };
    /** The last piece that came across this one. */
    const seen = new Int32Array(this.pieces.length).fill(-1);
    for (const p of this.pieces) {
      const near: Piece[] = [];
      let looks = 0;
      for (const key of this.along(p.a, p.b)) {
        const list = this.cells.get(key) ?? [];
        looks += list.length;
        for (const q of list) {
          if (q.index <= p.index || seen[q.index] === p.index) continue;
          seen[q.index] = p.index;
          near.push(q);
        }
      }
      // Long pieces beside each other come up again in every cell.
      if (!this.charge(Math.max(near.length, looks / LOOKS))) return out;
      for (const q of near) {
        const [ux, uz, vx, vz] = [p.b[0] - p.a[0], p.b[1] - p.a[1], q.b[0] - q.a[0], q.b[1] - q.a[1]];
        const det = ux * vz - uz * vx;
        if (Math.abs(det) < 1e-9 * p.length * q.length) continue;
        const [dx, dz] = [q.a[0] - p.a[0], q.a[1] - p.a[1]];
        const t = (dx * vz - dz * vx) / det;
        const u = (dx * uz - dz * ux) / det;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const [sp, sq] = [p.at + t * p.length, q.at + u * q.length];
        if (!same(p, sp, q, sq) && level(p, sp, q, sq)) add(p, sp, q, sq);
      }
    }
    // Corners of one road that are too close to each other, or to its end, are built like a junction.
    for (const road of this.roads) {
      let last: Pass | null = null;
      let end = 0;
      for (const c of road.line.corners) {
        if (!c.crowded) {
          last = null;
          continue;
        }
        if (last && c.from < end + 0.05) last.hi = c.last;
        else if (out.length < 4000) out.push(junction([(last = { road, lo: c.first, hi: c.last, first: false, last: false })]));
        end = c.to;
      }
    }
    for (const road of this.roads) {
      if (road.line.closed) continue;
      const mine = this.pieces.filter((p) => p.road === road);
      for (const s of [0, road.line.total]) {
        const own = s === 0 ? mine[0] : mine[mine.length - 1];
        const [x, z] = s === 0 ? own.a : own.b;
        const best = new Map<Road, { q: Piece; at: number; d: number }>();
        for (const q of this.near(x, z, 60)) {
          const [vx, vz] = [q.b[0] - q.a[0], q.b[1] - q.a[1]];
          const l = q.length * q.length;
          const t = Math.min(1, Math.max(0, ((x - q.a[0]) * vx + (z - q.a[1]) * vz) / l));
          const [ox, oz] = [x - q.a[0] - vx * t, z - q.a[1] - vz * t];
          const d = hypot2(ox, oz);
          const right = vx * oz - vz * ox > 0;
          const at = q.at + t * q.length;
          if (d > q.road.size.half + (right ? q.road.size.right : q.road.size.left) + JOIN_MARGIN || same(own, s, q, at) || !level(own, s, q, at)) continue;
          const last = best.get(q.road);
          if (!last || d < last.d - 1e-9) best.set(q.road, { q, at, d });
        }
        for (const { q, at } of [...best.values()].sort((a, b) => a.q.road.index - b.q.road.index)) {
          add(own, s, q, at);
          const made = out[out.length - 1].passes[0];
          // This end counts, however short the road is.
          [made.first, made.last] = [s === 0, s !== 0];
        }
      }
    }
    return out;
  }

  // --- junctions -------------------------------------------------------------------------------

  /** Metres along a road from one pass to another, or null if they are not on the same road. */
  private between(a: Pass, b: Pass): number | null {
    if (a.road !== b.road) return null;
    const { closed, total } = a.road.line;
    const gap = Math.max(b.lo - a.hi, a.lo - b.hi);
    return Math.max(0, closed ? Math.min(gap, total - Math.max(a.hi, b.hi) + Math.min(a.lo, b.lo)) : gap);
  }

  /** One junction out of two. Passes of the same road that lie close together become one. */
  private unite(a: Junction, b: Junction, reach: (p: Pass, q: Pass) => number): Junction | null {
    const passes = a.passes.map((p) => ({ ...p }));
    for (const q of b.passes) {
      const p = passes.find((x, i) => x.road === q.road && this.between(x, q)! <= (i < a.passes.length ? reach(a.passes[i], q) : 0));
      // What is left out on one side cannot be part of the way through.
      if (p && (p.blind || q.blind)) return null;
      if (!p) {
        passes.push({ ...q });
        continue;
      }
      let { lo, hi } = q;
      const { closed, total } = p.road.line;
      // On a closed road the shorter way round.
      if (closed && lo - p.hi > total / 2) [lo, hi] = [lo - total, hi - total];
      else if (closed && p.lo - hi > total / 2) [lo, hi] = [lo + total, hi + total];
      p.lo = Math.min(p.lo, lo);
      p.hi = Math.max(p.hi, hi);
      p.first ||= q.first;
      p.last ||= q.last;
    }
    return junction(passes, [...partsOf(a), ...partsOf(b)]);
  }

  private place(j: Junction, arm: Arm, cut: number): Mouth {
    const { road } = arm.pass;
    const { line, size } = road;
    const s = arm.s + arm.way * cut;
    if (!j.shared && !j.crowded) return line.mouth(s, arm.way, size.half, size.left, size.right);
    const leave = (q: Piece, at: number): boolean => (!j.shared && j.passes.some((p) => p.road === q.road)) || this.given(q.road, at);
    // The same places are asked for in every round, and by every junction with the same roads.
    const key = `${road.index} ${s} ${j.shared ? "" : [...new Set(j.passes.map((p) => p.road.index))].sort((a, b) => a - b).join()}`;
    let known = this.memo?.get(key);
    if (!known) {
      known = [this.pavement(road, s, -1, leave), this.pavement(road, s, 1, leave)];
      if (this.work <= this.limit) this.memo?.set(key, known);
    }
    return line.mouth(s, arm.way, size.half, known[0], known[1]);
  }

  /**
   * Width of the pavement at a place along a road, on its right (1) or left side. Where another
   * carriageway is close, both pavements share the room between them. Whole centimetres.
   */
  private pavement(road: Road, s: number, side: 1 | -1, leave?: (q: Piece, at: number) => boolean): number {
    const { line, size } = road;
    const full = side > 0 ? size.right : size.left;
    if (!full) return 0;
    const m = line.section(s);
    const [nx, nz] = [-m.dz * side, m.dx * side];
    const [x, z] = [m.x + nx * size.half, m.z + nz * size.half];
    const reach = full + this.widest.pavement * 1.5;
    let best = full;
    const list = this.beside(road, s);
    if (!this.charge(1 + list.length)) return full;
    for (const q of list) {
      const [ux, uz] = [(q.b[0] - q.a[0]) / q.length, (q.b[1] - q.a[1]) / q.length];
      const [rx, rz] = [x - q.a[0], z - q.a[1]];
      // Lateral place on the other road and distance along it, and how both change along the ray.
      const [o, l, dO, dL] = [ux * rz - uz * rx, ux * rx + uz * rz, ux * nz - uz * nx, ux * nx + uz * nz];
      let [t0, t1] = [0, reach];
      const within = (v: number, d: number, lo: number, hi: number): void => {
        if (Math.abs(d) < 1e-9) {
          if (v < lo || v > hi) t1 = -1;
          return;
        }
        const [a, b] = [(lo - v) / d, (hi - v) / d];
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      };
      within(l, dL, -0.02 - q.before, q.length + 0.02 + q.after);
      const along = t0;
      within(o, dO, -q.road.size.half, q.road.size.half);
      if (t1 < t0) continue;
      const at = q.at + Math.min(q.length, Math.max(0, l + dL * t0));
      if (q.road === road && (this.close(road, s, at) || this.corner(road, s, at, 1.5))) continue;
      if (Math.abs(q.ya + ((q.yb - q.ya) * (at - q.at)) / q.length - m.y) > APART || leave?.(q, at)) continue;
      // Into the end of a road there is no pavement in between.
      const other = t0 > 0 && t0 === along ? q.corners[dL > 0 ? 0 : 1] : dO < 0 ? q.road.size.right : q.road.size.left;
      const cos = t0 > 0 && t0 === along ? Math.abs(dL) : Math.abs(dO);
      const own = other > 0 ? (t0 * cos * full) / (full * cos + other) : t0;
      if (own < full) best = Math.min(best, own - 0.03);
    }
    return Math.max(0, Math.floor(best * 100 + 1e-6) / 100);
  }

  /** Two places of one road that belong together. Behind a corner it could not turn around they do not. */
  private close(road: Road, a: number, b: number): boolean {
    const d = Math.abs(a - b);
    const apart = Math.min(d, road.line.closed ? road.line.total - d : d);
    if (this.corner(road, a, b)) return true;
    if (apart >= Math.min(road.size.side * 3, road.line.closed ? road.line.total / 3 : Infinity)) return false;
    return apart < 0.5 || !road.folds.some(({ lo, hi, back }) => back && Math.min(a, b) <= lo + 0.01 && Math.max(a, b) >= hi - 0.01);
  }

  /**
   * Both places lie in the same tight corner, which is built in one piece, however long its legs are.
   * With `more` the second one may also lie that many times its length behind it.
   */
  private corner(road: Road, a: number, b: number, more = 0): boolean {
    const { closed, total, corners } = road.line;
    // A corner may lie across the start of a closed line: one of its legs is at small distances, the other at large ones.
    const within = (v: number, lo: number, hi: number): boolean => (closed ? [0, total, -total] : [0]).some((k) => v > lo + k && v < hi + k);
    return corners.some((c) => !c.crowded && within(a, c.from - 0.3, c.to + 0.3) && within(b, c.from - 0.3 - more * (c.to - c.from), c.to + 0.3 + more * (c.to - c.from)));
  }

  /** Arms in turn around the junction. */
  private setArms(j: Junction): void {
    const arms: Arm[] = [];
    for (const pass of j.passes) {
      if (!pass.first) arms.push({ pass, way: -1, s: pass.lo });
      if (!pass.last) arms.push({ pass, way: 1, s: pass.hi });
    }
    let [x, z] = [0, 0];
    for (const p of j.passes) {
      const m = p.road.line.section((p.lo + p.hi) / 2);
      [x, z] = [x + m.x / j.passes.length, z + m.z / j.passes.length];
    }
    const far = Math.max(...j.passes.map((p) => p.road.size.side + (p.hi - p.lo) / 2)) + 1;
    const turn = new Map(arms.map((a) => {
      const m = a.pass.road.line.mouth(a.s + a.way * far, a.way, 1, 0, 0);
      return [a, atan2Deg(m.z - z, m.x - x)];
    }));
    j.arms = arms.sort((a, b) => turn.get(a)! - turn.get(b)!);
  }

  /** The same junction is tried again and again with other neighbours. Everything that counts for its own shape. */
  private signature(j: Junction): string {
    const roads = j.passes.map(({ road, lo, hi, first, last }) => `${road.index} ${lo} ${hi} ${first ? 1 : 0}${last ? 1 : 0} ${road.folds.length}`);
    return `${roads.join()};${j.arms.map((a) => `${j.passes.indexOf(a.pass)}${a.way > 0 ? "+" : "-"}`).join("")};${j.shared ? 1 : 0}${j.crowded ? 1 : 0}${j.plain ? 1 : 0};${j.meets.map((m) => m.passes.map((p) => `${p.road.index} ${p.lo}`).join()).join("|")}`;
  }

  /**
   * The nearest place further out where a corner on the right (1) or left side (-1) of an arm may begin.
   * Around the outside of a tight one that can also be right before it or in its bend, as the edge follows
   * the road there.
   */
  private begin({ pass, way, s }: Arm, v: number, side: 1 | -1): number {
    const { line } = pass.road;
    const at = s + way * v;
    const c = line.cornerOf(at);
    if (c && roundable(c) && c.turn * way * side < 0 && (c.radius > 0 || (way > 0 ? at < c.first - 0.1 : at > c.last + 0.1))) return v;
    return (line.clear(at, way) - s) * way;
  }

  /** The arms cut off like this, with the way from there to where their corners begin. */
  private lay(j: Junction, { at, left, right, bays, parts }: Cuts): Mouth[] {
    /** Around tight corners on the way the edge has cross-sections of its own, and none of the usual ones. */
    const around = (arm: Arm, side: 1 | -1, from: number, to: number, width: (t: number) => number): { stops: number[]; fixed: Map<number, Lead> } => {
      const { line, size } = arm.pass.road;
      const stops = [from, ...line.between(arm.s + arm.way * from, arm.s + arm.way * to).map((s) => (s - arm.s) * arm.way), to];
      const fixed = new Map<number, Lead>();
      const special = (c: Tight): boolean => roundable(c) && (c.radius <= 0 || c.turn * arm.way * side > 0);
      for (const t of stops.slice(1, -1)) {
        const c = line.cornerOf(arm.s + arm.way * t);
        if (!c || !special(c)) continue;
        const [a, b] = [(c.from - arm.s) * arm.way, (c.to - arm.s) * arm.way];
        const middle = (a + b) / 2;
        if (!fixed.has(middle)) fixed.set(middle, line.round(c, -arm.way as 1 | -1, -side as 1 | -1, size.half, Math.min(width(a), width(b))).map(([x, z, dx, dz, w]) => [x, z, -dx, -dz, w]));
      }
      // On the outside the usual ones go on up to the bend itself.
      const inside = (t: number): boolean => {
        const c = line.cornerOf(arm.s + arm.way * t);
        if (!c || !special(c)) return false;
        const at = arm.s + arm.way * t;
        return c.turn * arm.way * side > 0 ? at > c.from + 1e-3 && at < c.to - 1e-3 : at > c.first - 0.02 && at < c.last + 0.02;
      };
      return { stops: [from, ...[...stops.slice(1, -1).filter((t) => !inside(t)), ...fixed.keys()].sort((p, q) => q - p), to], fixed };
    };
    const rows = (stops: number[], row: (t: number) => Lead[number], fixed?: ReadonlyMap<number, Lead>): Lead => {
      // Pavements may change their width on the way.
      if (j.shared || j.crowded) {
        stops = stops.flatMap((t, n) => {
          const parts = n && !fixed?.has(t) && !fixed?.has(stops[n - 1]) ? Math.ceil(Math.abs(stops[n - 1] - t) / 2) : 1;
          return Array.from({ length: parts }, (_, u) => (u + 1 < parts ? lerp(stops[n - 1], t, (u + 1) / parts) : t));
        });
      }
      // Those around corners are needed all.
      const own = fixed ? [...fixed.values()].reduce((sum, list) => sum + list.length, 0) : 0;
      const every = Math.ceil((stops.length - 1 - (fixed?.size ?? 0)) / Math.max(1, MAX_LEAD - 1 - own));
      this.charge(stops.length * 2);
      return stops.filter((t, n) => n === 0 || fixed?.has(t) || (stops.length - 1 - n) % every === 0).flatMap((t) => fixed?.get(t) ?? [row(t)]);
    };
    return j.arms.map((arm, i) => {
      const last = (i + at.length - 1) % at.length;
      const [l, r] = [parts[last], parts[i]];
      const place = (t: number): Mouth => scaled(this.place(j, arm, t), l, r);
      const lead = (to: number, side: 1 | -1): Lead | undefined => {
        if (at[i] - to < 0.01) return undefined;
        const width = (t: number): number => (side > 0 ? place(t).right : place(t).left);
        const { stops, fixed } = around(arm, side, at[i], to, width);
        return rows(stops, (t) => {
          const p = place(t);
          return [p.x, p.z, p.dx, p.dz, side > 0 ? p.right : p.left];
        }, fixed).slice(1);
      };
      const [inLeft, inRight] = [lead(left[i], -1), lead(right[i], 1)];
      const b = bays[i];
      const bay = b
        ? rows([b.from, ...b.pass.road.line.between(b.from, b.to), b.to], (s) => {
            const p = this.inBay(j, b, s, parts[i]);
            return [p.x, p.z, p.dx, p.dz, p.left];
          })
        : undefined;
      return { ...place(at[i]), ...(inLeft ? { inLeft } : {}), ...(inRight ? { inRight } : {}), ...(b && bay ? { bay, bayHalf: b.pass.road.size.half } : {}) };
    });
  }

  /** The third road in a bay, looking from the first arm to the second one. */
  private inBay(j: Junction, { pass, way }: Bay, s: number, part: number): Mouth {
    return scaled(this.place(j, { pass, way, s }, 0), part, part);
  }

  /** Where another road meets this one inside a junction, nearest to a place on the other one. */
  private meets(j: Junction, p: Pass, other: Pass, at: number): number | null {
    let [best, far] = [null as number | null, Infinity];
    for (const m of partsOf(j)) {
      for (const x of m.passes) {
        for (const y of m.passes) {
          if (x === y || x.road !== p.road || y.road !== other.road) continue;
          const { closed, total } = p.road.line;
          const s = (closed ? [0, total, -total] : [0]).map((k) => x.lo + k).find((v) => v >= p.lo - 1e-6 && v <= p.hi + 1e-6);
          const d = Math.abs(y.lo - at);
          if (s === undefined || y.lo < other.lo - 1e-6 || y.lo > other.hi + 1e-6 || d >= far) continue;
          [best, far] = [s, d];
        }
      }
    }
    return best;
  }

  /** Two arms that follow each other leave the same side of a third road, or one of them its end. */
  private bayOf(j: Junction, a: Arm, b: Arm): Bay | null {
    if (a.pass === b.pass) return null;
    for (const pass of j.passes) {
      if (pass === a.pass || pass === b.pass || pass.hi - pass.lo < 1) continue;
      const ends = [a, b].map((arm) => this.meets(j, pass, arm.pass, arm.s));
      const [from, to] = ends;
      if (from === null || to === null || Math.abs(to - from) < 1 || pass.road.line.turns(from, to)) continue;
      const way = to > from ? 1 : -1;
      // Both on the left, looking from one to the other. Around its end the edge gets there from everywhere.
      const left = [a, b].map((arm, i) => {
        const [m, n] = [pass.road.line.section(ends[i]!), arm.pass.road.line.section(arm.s)];
        return (m.dx * n.dz - m.dz * n.dx) * way * arm.way < -0.2;
      });
      const end = ends.map((s) => (pass.first && s! < pass.lo + 1) || (pass.last && s! > pass.hi - 1));
      if (!left.every((v, i) => v || end[i])) continue;
      // Where their kerbs meet before they reach it, or hardly inside, they have a corner of their own.
      const [p, q] = [a, b].map((arm, i) => {
        const m = arm.pass.road.line.mouth(arm.s, arm.way, arm.pass.road.size.half, 0, 0);
        return { at: mouthPoint(m, i ? -m.half : m.half), m };
      });
      const det = p.m.dx * q.m.dz - p.m.dz * q.m.dx;
      const t = Math.abs(det) < 1e-6 ? -Infinity : ((q.at[0] - p.at[0]) * q.m.dz - (q.at[1] - p.at[1]) * q.m.dx) / det;
      const c = pass.road.line.section((from + to) / 2);
      const off = (c.dz * (p.at[0] + p.m.dx * t - c.x) - c.dx * (p.at[1] + p.m.dz * t - c.z)) * way;
      if (left[0] && left[1] && t > -Infinity && off > pass.road.size.half - 1 && off < MAX_CUT) continue;
      return { pass, way, ends: [from, to], from: from + way * 0.05, to: to - way * 0.05 };
    }
    return null;
  }

  /** How far every road has to be cut off for this part of the wanted radius, or null if there is no way. */
  private cuts(j: Junction, level: number, start?: Cuts): Cuts | null {
    if (j.arms.length < 2 || j.arms.length > MAX_ARMS || !this.charge(10)) return null;
    const key = `${level};${start ? stamp(start) : ""};${this.signature(j)}`;
    let known = this.solved.get(key);
    if (known === undefined) {
      known = this.cutsOf(j, level, start);
      // Without an answer because the work ran out is no answer.
      if (this.work <= this.limit) this.solved.set(key, known);
    }
    return known;
  }

  private cutsOf(j: Junction, level: number, start?: Cuts, narrow?: readonly number[]): Cuts | null {
    const { arms } = j;
    const n = arms.length;
    const [left, right] = start ? [[...start.left], [...start.right]] : [arms.map(() => 0.05), arms.map(() => 0.05)];
    // Where nothing meets a road on one side, its edge just follows it.
    const whole = arms.map((a, i) => {
      const b = arms[(i + 1) % n];
      const { lo, hi, road } = a.pass;
      if (j.plain || b === a || b.pass !== a.pass || road.line.turns(lo - 0.06, hi + 0.06)) return false;
      right[i] = left[(i + 1) % n] = (lo - hi) / 2;
      return true;
    });
    const parts = narrow ? [...narrow] : start ? [...start.parts] : arms.map(() => 1);
    const bays = start ? start.bays.map((b) => b && { ...b }) : arms.map((a, i) => (j.plain ? null : this.bayOf(j, a, arms[(i + 1) % n])));
    if (!start && !j.plain) {
      // The corner between a side road and the road it leaves begins where they meet, not behind the whole junction.
      arms.forEach((a, i) => {
        const k = (i + 1) % n;
        const b = arms[k];
        if (a.pass === b.pass) return;
        const [p, q] = [this.meets(j, a.pass, b.pass, b.s), this.meets(j, b.pass, a.pass, a.s)];
        if (p !== null && !a.pass.road.line.turns(p, a.s)) right[i] = 0.05 - Math.abs(a.s - p);
        if (q !== null && !b.pass.road.line.turns(q, b.s)) left[k] = 0.05 - Math.abs(b.s - q);
      });
    }
    const slow = arms.map(() => 0);
    const low = arms.map(() => 0);
    for (let round = 0; round < 250; round++) {
      if (!this.charge(n * 12)) return null;
      const at = arms.map((a, i) => {
        // Never in the middle of a tight corner, and none between the two sides.
        const clear = (v: number): number => (a.pass.road.line.clear(a.s + a.way * v, a.way) - a.s) * a.way;
        const last = (i + n - 1) % n;
        if (!whole[i]) right[i] = this.begin(a, right[i], 1);
        if (!whole[last]) left[i] = this.begin(a, left[i], -1);
        const most = clear(Math.max(0.05, left[i], right[i], low[i]));
        for (const [list, fixed] of [[right, whole[i]], [left, whole[last]]] as const) if (!fixed && most - list[i] > 0.01 && (j.plain || a.pass.road.line.turns(a.s + a.way * list[i], a.s + a.way * most, (c) => !roundable(c)))) list[i] = most;
        return most;
      });
      if (Math.max(...at) > (j.shared ? MAX_CUT_SHARED : MAX_CUT)) return null;
      const fit = (m: Mouth, i: number): Mouth => scaled(m, parts[(i + n - 1) % n], parts[i]);
      const outer = arms.map((a, i) => fit(this.place(j, a, at[i]), i));
      const gaps = gapsOf(outer, (x, z) => atan2Deg(z, x));
      let most = 0;
      let none = false;
      arms.forEach((a, i) => {
        if (whole[i]) return;
        const k = (i + 1) % n;
        const b = arms[k];
        const inner = (arm: Arm, u: number, v: number): Mouth => (at[u] - v < 0.01 ? outer[u] : fit(this.place(j, arm, v), u));
        const [p, q] = [inner(a, i, right[i]), inner(b, k, left[k])];
        const mouths = outer.map((m, u): Mouth => (u === i ? { ...m, inRight: [[p.x, p.z, p.dx, p.dz, p.right]] } : u === k ? { ...m, inLeft: [[q.x, q.z, q.dx, q.dz, q.left]] } : m));
        const bay = bays[i];
        let more: number[];
        if (bay) {
          const row = (s: number): Lead[number] => {
            const m = this.inBay(j, bay, s, parts[i]);
            return [m.x, m.z, m.dx, m.dz, m.left];
          };
          const [c1, c2] = bayCorners(p, q, innerGap(mouths, i, gaps), bay.pass.road.size.half, row(bay.from), row(bay.to), level, false);
          more = [c1.lack[0], c2.lack[1]];
          const grow = (v: number): number => (v <= 0 ? 0 : Math.min(2, Math.max(0.02, v)));
          bay.from += bay.way * grow(c1.lack[1]);
          bay.to -= bay.way * grow(c2.lack[0]);
          most = Math.max(most, c1.lack[1], c2.lack[0]);
          if ((bay.to - bay.from) * bay.way < 0.05) {
            // No room between them: narrower pavements, and the corner once more.
            parts[i] = parts[i] > 0.75 ? 0.7 : parts[i] > 0.5 ? 0.4 : parts[i] > 0 ? 0 : -1;
            if (level > LEVELS[LEVELS.length - 1]) return void (none = true);
            if (parts[i] < 0) {
              // Both arms meet before they reach the third road.
              [parts[i], bays[i]] = [1, null];
            } else [bay.from, bay.to] = [bay.ends[0] + bay.way * 0.05, bay.ends[1] - bay.way * 0.05];
            [right[i], left[k], most] = [0.05, 0.05, 1];
            return;
          }
        } else more = [...cornerAt(mouths, i, gaps, level, false).lack];
        if (j.shared) {
          // Near the junction the room is narrow on both sides, only further out it gets wider.
          if (p.right < outer[i].right - 0.05) more[0] = Math.max(more[0], 0.5);
          if (q.left < outer[k].left - 0.05) more[1] = Math.max(more[1], 0.5);
        }
        const big = Math.max(...more);
        most = Math.max(most, big);
        if (big < 1e-6) return;
        // What the carriageways alone lack, however narrow their pavements get on the way.
        const bare = big > 2 && !j.shared && !bay ? cornerAt(mouths.map((m) => bald(m)), i, gaps, level, false).lack : more;
        // Where it is not known how much is missing, the steps get longer after a while.
        slow[i] = more.includes(UNKNOWN) ? slow[i] + 1 : 0;
        // In bends the direction changes on the way, so never far at once.
        const step = (arm: Arm, cut: number, v: number, least: number): number => {
          if (v === UNKNOWN) v *= 1 << Math.min(3, Math.floor(slow[i] / 12));
          return v <= 0 ? 0 : v <= 2 || j.shared ? Math.min(2, Math.max(0.02, v)) : this.straight(arm, cut, v) ? Math.max(2, Math.min(v, least)) : Math.max(2, v / 4);
        };
        right[i] += step(a, right[i], more[0], bare[0]);
        left[k] += step(b, left[k], more[1], bare[1]);
      });
      if (none) return null;
      if (most >= 1e-6) continue;
      const cuts: Cuts = { at, left, right, bays, parts };
      const mouths = this.lay(j, cuts);
      if (!this.sound(mouths)) return null;
      // Behind its cut a road must not run over the other arms, which may reach further.
      const again = this.ahead(j, cuts, mouths);
      if (!again.length) return cuts;
      for (const i of again) low[i] = at[i] + 1;
    }
    return null;
  }

  /** Arms whose roads come back onto the junction behind their cut. */
  private ahead(j: Junction, { at }: Cuts, mouths: Mouth[]): number[] {
    const { loop, box } = this.areaOf({ ...j, mouths });
    return j.arms.flatMap((arm, i) => {
      const { line, size } = arm.pass.road;
      const room = line.closed ? line.total / 2 : arm.way > 0 ? line.total - arm.s : arm.s;
      for (let t = at[i] + 1; t <= Math.min(at[i] + MAX_CUT, room); t++) {
        const m = line.section(arm.s + arm.way * t);
        if (!inBox(box, m.x, m.z, size.side)) break;
        if (!this.charge(4 + loop.length / 20)) return [];
        for (const o of [-size.half + OVERLAP, 0, size.half - OVERLAP]) if (insideOf(loop, m.x - m.dz * o, m.z + m.dx * o)) return [i];
      }
      return [];
    });
  }

  /** The road keeps its direction for this many metres, or is behind its end already. */
  private straight(arm: Arm, cut: number, more: number): boolean {
    const { line } = arm.pass.road;
    const at = arm.s + arm.way * cut;
    const [p, q] = [line.section(at), line.section(at + arm.way * more)];
    const side = (q.x - p.x) * p.dz - (q.z - p.z) * p.dx;
    return p.dx * q.dx + p.dz * q.dz > 1 - 1e-9 && Math.abs(side) < 1e-4;
  }

  /** The outline does not run through itself. */
  private sound(mouths: readonly Mouth[]): boolean {
    const gaps = gapsOf(mouths, (x, z) => atan2Deg(z, x));
    if (!this.charge(200 * mouths.length)) return false;
    const [inner, outer]: [[number, number, number][], [number, number, number][]] = [[], []];
    const put = (list: [number, number, number][], p: Flat): void => {
      const q: [number, number, number] = [p[0] - mouths[0].x, p[1] - mouths[0].z, 0];
      const last = list[list.length - 1];
      if (!last || hypot2(q[0] - last[0], q[1] - last[1]) > 1e-3) list.push(q);
    };
    const edges = edgesOf(mouths, gaps);
    mouths.forEach((m, i) => {
      const edge = edges[i];
      for (const o of laneOffsets(m.half)) put(inner, mouthPoint(m, o));
      for (const p of edge.kerb) put(inner, p);
      put(outer, mouthPoint(m, -m.half - m.left));
      for (const p of edge.outer) put(outer, p);
    });
    const sound = [inner, outer].every((loop) => {
      const [a, b] = [loop[0], loop[loop.length - 1]];
      if (hypot2(a[0] - b[0], a[1] - b[1]) <= 1e-3) loop.pop();
      return fillLoop(loop).sound;
    });
    if (!sound || !this.charge((inner.length * outer.length) / 80)) return false;
    // No pavement lies on the carriageway.
    const loop = inner.map((p): Flat => [p[0], p[1]]);
    return edges.every(({ kerb, outer }) => kerb.every((k, i) => {
      const o = outer[i];
      const [x, z] = [lerp(k[0], o[0], 0.9) - mouths[0].x, lerp(k[1], o[1], 0.9) - mouths[0].z];
      // Where only one road has a pavement, its end runs along the kerb: on the edge is not inside.
      return hypot2(o[0] - k[0], o[1] - k[1]) < 0.1 || ![[0, 0], [0.04, 0], [-0.04, 0], [0, 0.04], [0, -0.04]].every(([u, v]) => insideOf(loop, x + u, z + v));
    }));
  }

  /** By how much an arm would be longer than its road was drawn. */
  private over(arm: Arm, cut: number): number {
    const { line } = arm.pass.road;
    return line.closed ? 0 : cut + BETWEEN - (arm.way > 0 ? line.total - arm.s : arm.s);
  }

  /** Towards an end that hangs on nothing now, a short rest is no road any more. */
  private stump(arm: Arm): boolean {
    const { road } = arm.pass;
    const { line, size } = road;
    const rest = arm.way > 0 ? line.total - arm.s : arm.s;
    if (!this.lost.size || rest >= 2 * SWALLOW || line.closed) return false;
    const others = new Set([...this.lost].filter((m) => m.passes.some((p) => p.road === road && (arm.way > 0 ? p.last : p.first))).flatMap((m) => m.passes.map((p) => p.road)));
    if (!others.size) return false;
    // Unless most of it lies beside the road it cannot be joined to.
    let free = 0;
    for (let t = size.side + 2; t <= rest; t++) {
      const s = arm.s + arm.way * t;
      const m = line.section(s);
      if (!this.charge(4)) return true;
      if (!this.beside(road, s).some((q) => q.road !== road && others.has(q.road) && distance(m.x, m.z, q) < size.half + q.road.size.half)) free++;
    }
    return free < REST + 1;
  }

  /** First with whole pavements. If the roads would have to be cut off far away, with pavements that share the room. */
  private solve(j: Junction): boolean {
    this.setArms(j);
    const stumps = j.arms.filter((a) => this.stump(a) && !a.pass.first && !a.pass.last && !this.beyond(j, a));
    if (stumps.length && this.charge(10)) return this.solve(this.shorten(j, stumps));
    j.crowded = false;
    if (j.arms.length < 2 || j.arms.length > MAX_ARMS) return false;
    // A road that disappears completely has to be a short link between two others.
    const roads = new Set(j.passes.map((p) => p.road));
    if (j.passes.some((p) => p.first && p.last && (roads.size < 3 || p.road.line.total > p.road.size.side * 3))) return false;
    const ways = j.passes.some((p) => p.road.size.side > p.road.size.half) ? [false, true] : [false];
    let best: { least: Cuts; shared: boolean; plain: boolean; over: number } | null = null;
    for (const [shared, plain] of [...ways.map((w) => [w, false]), ...ways.map((w) => [w, true])]) {
      // In a knot of many roads it may be better to cut them all off and go round the outside.
      if (plain && (best || j.passes.length < 3 || j.passes.some((p) => p.hi - p.lo > SWALLOW))) break;
      [j.shared, j.plain] = [shared, plain];
      j.crowded = !shared && this.foreign(j);
      const least = this.cuts(j, LEVELS[LEVELS.length - 1]);
      if (!least) continue;
      if (!this.apart(j, least.at) || !this.passable(j, least)) continue;
      const over = Math.max(...j.arms.map((a, i) => this.over(a, least.at[i])));
      if (!best || over < best.over - 0.5 || (over <= 0 && Math.max(...least.at) < Math.max(...best.least.at) - 3)) best = { least, shared, plain, over };
      if (best.over <= 0.5 && Math.max(...best.least.at) <= FAR_CUT) break;
    }
    if (!best) return false;
    if (best.over > MAX_STRETCH) {
      // A short rest of a road behind the junction disappears in it.
      const { least } = best;
      const short = j.arms.filter((a, i) => this.over(a, least.at[i]) > MAX_STRETCH);
      if (short.some((a) => (a.way > 0 ? a.pass.road.line.total - a.s : a.s) > SWALLOW || a.pass.first || a.pass.last || j.arms.filter((b) => b.pass === a.pass).length < 2 || short.some((b) => b !== a && b.pass === a.pass) || this.beyond(j, a))) return false;
      return this.solve(this.shorten(j, short));
    }
    [j.shared, j.plain] = [best.shared, best.plain];
    j.crowded = !best.shared && this.foreign(j);
    j.least = best.least;
    j.most = this.cuts(j, 1, best.least) ?? best.least;
    return true;
  }

  /** Let roads end in the junction instead of leaving it by these arms. */
  private shorten(j: Junction, arms: readonly Arm[]): Junction {
    const ends = (p: Pass, way: 1 | -1): boolean => arms.some((a) => a.pass === p && a.way === way);
    j.passes = j.passes.map((p) => ({ ...p, first: p.first || ends(p, -1), last: p.last || ends(p, 1) }));
    return j;
  }

  /** Arms on one road that face each other, as on a loop, leave something of the road between them. */
  private apart(j: Junction, cuts: readonly number[]): boolean {
    return j.arms.every((a, i) =>
      j.arms.every((b, k) => {
        const { road } = a.pass;
        if (a.way < 0 || b.way > 0 || b.pass.road !== road) return true;
        let d = b.s - a.s;
        if (road.line.closed && d <= 0) d += road.line.total;
        return d <= 0 || cuts[i] + cuts[k] + BETWEEN <= d;
      }),
    );
  }

  /** Every road comes through the junction in nearly its full width. */
  private passable(j: Junction, cuts: Cuts): boolean {
    const key = `${stamp(cuts)};${this.signature(j)}`;
    let known = this.passed.get(key);
    if (known === undefined) {
      known = this.passableOf(j, cuts);
      if (this.work <= this.limit) this.passed.set(key, known);
    }
    return known;
  }

  private passableOf(j: Junction, cuts: Cuts): boolean {
    const mouths = this.lay(j, cuts);
    const gaps = gapsOf(mouths, (x, z) => atan2Deg(z, x));
    const edges = edgesOf(mouths, gaps, 0);
    const loop = mouths.flatMap((m, i) => [mouthPoint(m, -m.half), ...edges[i].kerb]);
    return j.passes.every((p) => {
      const cut = (way: 1 | -1): number => Math.max(0, ...j.arms.map((a, i) => (a.pass === p && a.way === way ? cuts.at[i] - 0.1 : 0)));
      // Ends are no measure, the other road is there.
      const [from, to] = [p.first ? p.lo + p.road.size.side : p.lo - cut(-1), p.last ? p.hi - p.road.size.side : p.hi + cut(1)];
      for (let s = from; s <= to; s += 1) {
        if (!this.charge(4 + loop.length / 20)) return false;
        const m = p.road.line.section(s);
        for (const o of [-0.65, 0.65]) if (!insideOf(loop, m.x - m.dz * o * p.road.size.half, m.z + m.dx * o * p.road.size.half)) return false;
      }
      return true;
    });
  }

  /** Other roads run close to the junction. */
  private foreign(j: Junction): boolean {
    return j.arms.some((a) => {
      const m = a.pass.road.line.section(a.s);
      return [...this.near(m.x, m.z, FAR_CUT + this.widest.side * 2)].some((q) => !j.passes.some((p) => p.road === q.road));
    });
  }

  /** Something else meets the road behind this arm. */
  private beyond(j: Junction, arm: Arm): boolean {
    const own = new Set(partsOf(j));
    return this.found.some((m) => !own.has(m) && !this.lost.has(m) && m.passes.some((p) => p.road === arm.pass.road && (arm.way > 0 ? p.hi > arm.s : p.lo < arm.s)));
  }

  /** The road goes on behind the junction, by itself or as another one just as wide. */
  private through(j: Junction, p: Pass): boolean {
    if (!p.first && !p.last) return true;
    const mouths = j.arms.map((a) => a.pass.road.line.mouth(a.s, a.way, a.pass.road.size.half, 0, 0));
    const own = mouths.filter((_, i) => j.arms[i].pass === p);
    return own.some((a) => mouths.some((b) => !own.includes(b) && Math.abs(a.half - b.half) < 0.01 && a.dx * b.dx + a.dz * b.dz < -0.94));
  }

  /** The road that gives way first: one that only ends here, of those the narrowest, of those the last. */
  private weakest(passes: readonly Pass[], through: (p: Pass) => boolean): Pass {
    return [...passes].sort((a, b) => Number(through(a)) - Number(through(b)) || a.road.size.half - b.road.size.half || Number(b.first || b.last) - Number(a.first || a.last) || b.road.index - a.road.index || b.lo - a.lo)[0];
  }

  /**
   * The junctions that can be built. Neighbours without room for both become one. Where that is not
   * possible, as many of the places that make it up as can be, one after the other.
   */
  private junctions(): Junction[] {
    const list = new Nearby();
    this.found = this.meetings();
    // The same place found several times, such as three ends at one point.
    for (const found of this.found) {
      let now = found;
      for (;;) {
        const other = list.of(now).find((a) => {
          if (!this.charge(4)) return false;
          const close = nearness(a, now);
          return a.passes.some((p) => now.passes.some((q) => p.road === q.road && this.between(p, q)! <= close(p, q)));
        });
        if (!other) break;
        const close = nearness(other, now);
        list.remove(other);
        now = this.unite(other, now, (p, q) => Math.max(close(p, q), x2(p.road.size.side)))!;
      }
      list.add(now);
    }
    const done = new Nearby();
    /** Put a junction among the others, as one with those that are too close. Returns what was added and what had to go, or null if it does not fit. */
    const put = (start: Junction): { now: Junction; gone: Junction[] } | null => {
      if (start.passes.some((p) => done.count(p.road) >= MAX_JUNCTIONS) || !this.solve(start)) return null;
      const gone = new Set<Junction>();
      for (let now = start; ; ) {
        const other = done.of(now).find((a) => !gone.has(a) && a.passes.some((p) => now.passes.some((q) => p.road === q.road && this.between(p, q)! < this.need(a, now, p, q))));
        if (!other) {
          for (const j of gone) done.remove(j);
          done.add(now);
          return { now, gone: [...gone] };
        }
        if (!this.charge(20)) return null;
        gone.add(other);
        const both = this.unite(other, now, (p, q) => ((p.first && q.first) || (p.last && q.last) ? Infinity : this.need(other, now, p, q)));
        if (!both) return null;
        now = both;
        if (now.passes.some((p) => p.hi - p.lo > MAX_NODE) || !this.solve(now)) return null;
      }
    };
    for (const j of list.all()) {
      if (put(j)) continue;
      // Take it apart, together with the neighbours it does not get along with.
      const parts = new Set(partsOf(j));
      if (this.solve(j)) {
        for (const a of done.of(j)) {
          if (!a.passes.some((p) => j.passes.some((q) => p.road === q.road && this.between(p, q)! < this.need(a, j, p, q)))) continue;
          done.remove(a);
          for (const m of partsOf(a)) parts.add(m);
        }
      }
      const fold = (m: Junction): boolean => m.passes.length === 1;
      // All places where these roads meet may still make one square.
      const roads = new Set([...parts].flatMap((m) => m.passes.map((p) => p.road)));
      const more = new Set(parts);
      if (roads.size > 1) for (const m of this.found) if (m.passes.every((p) => roads.has(p.road))) more.add(m);
      if (more.size > 1 && more.size <= 12) {
        const all = [...more].reduce((a, b) => this.unite(a, b, () => MAX_NODE)!);
        const before = done.of(all).filter((a) => partsOf(a).every((m) => more.has(m)));
        for (const a of before) done.remove(a);
        if (all.passes.every((p) => p.hi - p.lo <= MAX_NODE) && put(all)) continue;
        for (const a of before) {
          done.add(a);
          if (!partsOf(a).every((m) => parts.has(m))) continue;
          done.remove(a);
        }
      }
      // Where only ends meet, hardly anything is missing without the junction.
      const rank = (m: Junction): number => (fold(m) ? 0 : m.passes.every((p) => p.first || p.last) ? 3 : m.passes.some((p) => p.first || p.last) ? 1 : 2);
      // A place where an end lies on another road is found from both sides.
      const same = (a: Junction, b: Junction): boolean => a.passes.length === b.passes.length && a.passes.every((p) => b.passes.some((q) => p.road === q.road && Math.abs(p.lo - q.lo) < 1e-6 && Math.abs(p.hi - q.hi) < 1e-6));
      const places = [...parts].filter((m, i, all) => !all.slice(0, i).some((n) => same(m, n)));
      const order = places.map((m, i) => ({ m, i, size: this.weight(m) })).sort((a, b) => rank(a.m) - rank(b.m) || b.size - a.size || a.i - b.i).map((o) => o.m);
      const one = (m: Junction): ReturnType<typeof put> => put(junction(m.passes.map((p) => ({ ...p })), [m]));
      for (const m of order) if (fold(m) && !one(m)) this.fold(m.passes[0]);
      const real = order.filter((m) => !fold(m));
      // Without a crossing a whole half of a road is missing, where two ends meet hardly anything.
      const value = (m: Junction): number => [1, 3, 4][m.passes.filter((p) => !p.first && !p.last).length] ?? 4;
      /** One after the other. What is left out counts, and with `keep` off all is as before afterwards. */
      const attempt = (list: readonly Junction[], keep: boolean): number => {
        const made: NonNullable<ReturnType<typeof put>>[] = [];
        const out: Junction[] = [];
        for (const m of list) {
          const done = one(m);
          if (done) made.push(done);
          else {
            out.push(m);
            this.lost.add(m);
          }
        }
        if (!keep) {
          for (const { now, gone } of made.reverse()) {
            done.remove(now);
            for (const g of gone) done.add(g);
          }
          for (const m of out) this.lost.delete(m);
        }
        return out.reduce((sum, m) => sum + value(m), 0);
      };
      let [best, least] = [real, real.length > 1 && real.length <= 6 ? attempt(real, false) : 0];
      // Which of them can be built together may depend on which one comes first.
      for (const m of least > 1 ? [...real].reverse() : []) {
        const rest = real.filter((x) => x !== m);
        for (const list of [[m, ...rest], [...rest, m]]) {
          if (list.every((x, i) => x === real[i])) continue;
          const missing = attempt(list, false);
          if (missing < least) [best, least] = [list, missing];
        }
      }
      attempt(best, true);
    }
    for (const m of [...this.lost]) {
      const made = this.halves(m).some((half) => {
        const one = put(half);
        if (!one || this.goesOn(one.now)) return one !== null;
        done.remove(one.now);
        for (const g of one.gone) done.add(g);
        return false;
      });
      if (made) this.lost.delete(m);
    }
    return done.all();
  }

  /** A crossing that cannot be built, with one of its arms left out. The weaker road loses one first. */
  private halves(m: Junction): Junction[] {
    if (m.passes.length !== 2 || m.passes.some((p) => p.first || p.last || p.road.line.closed)) return [];
    const weak = this.weakest(m.passes, () => true);
    return [weak, ...m.passes.filter((p) => p !== weak)].flatMap((p) =>
      ([-1, 1] as const)
        // Nothing else may hang on the part that goes.
        .filter((way) => !this.found.some((f) => f !== m && !this.lost.has(f) && f.passes.some((q) => q.road === p.road && (way < 0 ? q.lo < p.lo && q.hi > p.lo - MAX_CUT : q.hi > p.hi && q.lo < p.hi + MAX_CUT))))
        .map((way) => junction(m.passes.map((q) => (q === p ? { ...q, first: way < 0, last: way > 0, blind: way } : { ...q })), [m])),
    );
  }

  /** Remember a corner that stays as it is, and whether the road runs back beside itself there. */
  private fold({ road, lo, hi }: Pass): void {
    const turn = road.line.corners.reduce((sum, c) => sum + (c.first >= lo - 0.01 && c.last <= hi + 0.01 ? c.turn : 0), 0);
    road.folds.push({ lo, hi, back: !road.line.closed && Math.abs(turn) > 150 });
  }

  /** Metres that two solved junctions need between them on a road they share. */
  private need(a: Junction, b: Junction, p: Pass, q: Pass): number {
    // Only the arms that face each other count. Around a closed road it may be either.
    const way = p.road.line.closed ? 0 : q.lo >= p.hi ? 1 : -1;
    const cut = (j: Junction, x: Pass, to: number): number => Math.max(0, ...j.arms.map((m, n) => (m.pass === x && (!to || m.way === to) ? j.least.at[n] : 0)));
    return cut(a, p, way) + cut(b, q, -way) + BETWEEN;
  }

  private weight(j: Junction): number {
    return j.passes.reduce((sum, p) => sum + p.road.size.half, 0);
  }

  /** Share the room between neighbouring junctions and choose the largest corners that fit. */
  private size(list: readonly Junction[]): void {
    const near = new Nearby();
    for (const j of list) near.add(j);
    for (const j of list) {
      const around = [j, ...near.of(j)];
      const room = j.arms.map((arm, i) => {
        const { road } = arm.pass;
        const { closed, total } = road.line;
        let most = closed ? total / 2 : Infinity;
        for (const other of around) {
          other.arms.forEach((o, k) => {
            if (o.pass.road !== road || o.way === arm.way || (other === j && k === i)) return;
            let d = (o.s - arm.s) * arm.way;
            if (closed && d <= 0) d += total;
            if (d <= 0) return;
            const spare = d - BETWEEN - j.least.at[i] - other.least.at[k];
            most = Math.min(most, Math.max(j.least.at[i] + spare / 2, d - BETWEEN - other.most.at[k]));
          });
        }
        return most;
      });
      const end = j.arms.map((arm) => {
        const { closed, total } = arm.pass.road.line;
        return closed ? Infinity : (arm.way > 0 ? total - arm.s : arm.s) - BETWEEN;
      });
      const fits = (cuts: Cuts, limits: readonly number[]): boolean => cuts.at.every((c, i) => c <= Math.max(limits[i], j.least.at[i]) + 1e-9);
      let best = j.least;
      let inside = false;
      for (const level of LEVELS) {
        const cuts = level === 1 ? j.most : this.cuts(j, level, j.least);
        if (!cuts || !fits(cuts, room)) continue;
        if (!inside) best = cuts;
        inside = true;
        // Rather a smaller corner than a road that is longer than drawn.
        if (fits(cuts, end)) {
          best = cuts;
          break;
        }
      }
      j.cuts = this.rounder(j, best);
    }
  }

  /** Corners that have room for it get their full radius, without the junction getting larger. */
  private rounder(j: Junction, cuts: Cuts): Cuts {
    if (cuts === j.most || j.plain) return cuts;
    const [left, right, bays, parts] = [[...cuts.left], [...cuts.right], [...cuts.bays], [...cuts.parts]];
    let any = false;
    j.arms.forEach((_, i) => {
      const k = (i + 1) % j.arms.length;
      if (j.most.right[i] > cuts.at[i] || j.most.left[k] > cuts.at[k] || (right[i] === j.most.right[i] && left[k] === j.most.left[k])) return;
      [right[i], left[k], bays[i], parts[i], any] = [j.most.right[i], j.most.left[k], j.most.bays[i], j.most.parts[i], true];
    });
    const more = { at: cuts.at, left, right, bays, parts };
    return any && this.sound(this.lay(j, more)) ? more : cuts;
  }

  /** Where a road goes on behind a junction that left out its arm. Further on it gives way to the road that is there. */
  private behind({ road, lo, hi, blind }: Pass, loop: readonly Flat[]): number {
    const { half } = road.size;
    const { total } = road.line;
    const way = blind ?? 1;
    let s = way < 0 ? lo : hi;
    const on = (): boolean => {
      const m = road.line.section(s);
      return [-1, 0, 1].some((o) => insideOf(loop, m.x - m.dz * o * half, m.z + m.dx * o * half));
    };
    while (s > 0 && s < total && this.charge(loop.length / 5) && on()) s += way * STEP;
    return Math.min(total, Math.max(0, s + way * STEP));
  }

  /** Where an arm is left out its road does not begin again inside a sharp corner, as half of one would fold over itself. */
  private goesOn(j: Junction): boolean {
    const blind = j.passes.filter((p) => p.blind);
    if (!blind.length) return true;
    return [j.least, j.most].every((cuts) => {
      const { loop } = this.areaOf({ ...j, mouths: this.lay(j, cuts) });
      return blind.every((p) => {
        const s = this.behind(p, loop);
        return !p.road.line.corners.some((c) => Math.abs(c.turn) > 90 && s > (p.blind! > 0 ? c.from : c.first) && s < (p.blind! > 0 ? c.last : c.to));
      });
    });
  }

  private store(j: Junction): void {
    const round = (v: number): number => Math.round(v * 10000) / 10000 || 0;
    // First make all roads long enough, as the distances are counted from the new start.
    for (const [i, a] of j.arms.entries()) {
      const over = this.over(a, j.cuts.at[i]);
      if (over > 0) a.pass.road.stretch[a.way > 0 ? 1 : 0] = Math.ceil(over * 100) / 100;
    }
    const { mouths } = j;
    const way = (list: Lead): Lead => list.map(([x, z, dx, dz, w]) => [round(x), round(z), Math.round(dx * 100000) / 100000 || 0, Math.round(dz * 100000) / 100000 || 0, w]);
    const arms = mouths.map((m): RoadArm => ({ at: [round(m.x), round(m.y), round(m.z)], dir: [Math.round(m.dx * 100000) / 100000 || 0, Math.round(m.dz * 100000) / 100000 || 0], width: m.half * 2, left: m.left, right: m.right, ...(m.inLeft ? { inLeft: way(m.inLeft) } : {}), ...(m.inRight ? { inRight: way(m.inRight) } : {}), ...(m.bay ? { bay: way(m.bay), bayWidth: m.bayHalf! * 2 } : {}) }));
    const rest = [...j.passes];
    let area: Area | undefined;
    const through = new Set(rest.filter((p) => this.through(j, p)));
    while (rest.length > 1) rest.splice(rest.indexOf(this.weakest(rest, (p) => through.has(p))), 1);
    for (const p of j.passes) {
      const at = (way: 1 | -1): number => j.arms.findIndex((a) => a.pass === p && a.way === way);
      const [a, b] = [at(-1), at(1)];
      const { total } = p.road.line;
      if (p.blind) {
        const edge = this.behind(p, (area ??= this.areaOf(j)).loop);
        const out = edge < SCRAP && p.blind < 0 ? -Infinity : total - edge < SCRAP && p.blind > 0 ? Infinity : edge;
        p.road.cuts.push(p.blind < 0 ? { from: out, to: p.hi, join: { from: 0, to: 0, tight: true } } : { from: p.lo, to: out, join: { from: 0, to: 0, tight: true } });
        const k = p.blind < 0 ? b : a;
        p.road.cuts.push({
          from: p.blind < 0 ? p.lo : p.lo - j.cuts.at[k],
          to: p.blind < 0 ? p.hi + j.cuts.at[k] : p.hi,
          join: { from: 0, to: 0, ...(p === rest[0] ? { arms } : {}) },
          ...(p.blind > 0 ? { before: [mouths[k].right, mouths[k].left] as [number, number] } : { after: [mouths[k].left, mouths[k].right] as [number, number] }),
        });
        continue;
      }
      p.road.cuts.push({
        from: a < 0 ? -Infinity : p.lo - j.cuts.at[a],
        to: b < 0 ? Infinity : p.hi + j.cuts.at[b],
        join: { from: 0, to: 0, ...(p === rest[0] ? { arms } : {}) },
        ...(a < 0 ? {} : { before: [mouths[a].right, mouths[a].left] }),
        ...(b < 0 ? {} : { after: [mouths[b].left, mouths[b].right] }),
      });
    }
  }

  // --- roads that lie on each other ------------------------------------------------------------

  private areaOf(j: Junction): Area {
    const { mouths } = j;
    const gaps = gapsOf(mouths, (x, z) => atan2Deg(z, x));
    const edges = edgesOf(mouths, gaps);
    const loop = mouths.flatMap((m, i) => [mouthPoint(m, -m.half - m.left), ...edges[i].outer]);
    const xs = loop.map((p) => p[0]);
    const zs = loop.map((p) => p[1]);
    return { j, loop, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], y: mouths[0].y };
  }

  private cellsOf(a: Area): string[] {
    const out: string[] = [];
    for (let x = Math.floor(a.box[0] / CELL); x <= Math.floor(a.box[2] / CELL); x++) for (let z = Math.floor(a.box[1] / CELL); z <= Math.floor(a.box[3] / CELL); z++) out.push(`${x},${z}`);
    return out;
  }

  /** Junctions of different roads do not run over each other: first they get smaller, then the weaker one goes. */
  private separate(list: readonly Junction[]): Junction[] {
    const areas = new Set<Area>();
    const put = (a: Area): void => {
      areas.add(a);
      for (const key of this.cellsOf(a)) {
        const known = this.areas.get(key);
        if (known) known.push(a);
        else this.areas.set(key, [a]);
      }
    };
    const drop = (a: Area): void => {
      areas.delete(a);
      for (const key of this.cellsOf(a)) this.areas.set(key, this.areas.get(key)!.filter((b) => b !== a));
    };
    const hit = (a: Area): Area | undefined => {
      const near = new Set(this.cellsOf(a).flatMap((key) => this.areas.get(key) ?? []));
      return this.charge(20 + near.size * 200) ? [...near].find((b) => b !== a && collide(a, b)) : undefined;
    };
    const collide = (a: Area, b: Area): boolean => overlap(a, b) || this.shared(a, b);
    const least = (a: Area): Area => {
      a.j.cuts = a.j.least;
      a.j.mouths = this.lay(a.j, a.j.cuts);
      return this.areaOf(a.j);
    };
    for (const j of list) {
      let now = this.areaOf(j);
      for (let other = hit(now); other; other = hit(now)) {
        drop(other);
        [now, other] = [least(now), least(other)];
        if (!collide(now, other)) {
          put(other);
          // Smaller now, so it can only hit others than before.
          if (hit(now) === other) break;
          continue;
        }
        if (this.weight(other.j) > this.weight(now.j)) now = other;
      }
      put(now);
    }
    return list.filter((j) => [...areas].some((a) => a.j === j));
  }

  /** Both take the same stretch of a road. */
  private shared(a: Area, b: Area): boolean {
    const span = ({ j, loop }: Area, p: Pass): [number, number] => {
      // Behind an end there is nothing more of the road. Where only an arm is left out it goes on, for others to use.
      const cut = (way: 1 | -1): number => (p.blind === way ? Math.abs(this.behind(p, loop) - (way < 0 ? p.lo : p.hi)) : (j.cuts.at[j.arms.findIndex((m) => m.pass === p && m.way === way)] ?? Infinity));
      return [p.lo - cut(-1), p.hi + cut(1)];
    };
    return a.j.passes.some((p) => b.j.passes.some((q) => {
      if (p.road !== q.road) return false;
      const [[a0, a1], [b0, b1]] = [span(a, p), span(b, q)];
      const { closed, total } = p.road.line;
      return (closed ? [0, total, -total] : [0]).some((k) => Math.min(a1, b1 + k) - Math.max(a0, b0 + k) > 0.01);
    }));
  }

  /** The road is left out here because it gives way. */
  private given(road: Road, s: number): boolean {
    const { closed, total } = road.line;
    return road.cuts.some((c) => c.join.tight && (closed ? [0, total, -total] : [0]).some((k) => s + k > c.from && s + k < c.to));
  }

  /** Pavements that were only narrow because of a road that gave way get their width back. True if there are any. */
  private widen(j: Junction): boolean {
    if (!j.shared && !j.crowded) return false;
    const mouths = this.lay(j, j.cuts);
    const same = (p: Lead | undefined, q: Lead | undefined): boolean => (p ?? []).every((v, i) => Math.abs(v[4] - (q?.[i]?.[4] ?? v[4])) < 0.005);
    if (mouths.every((m, i) => Math.abs(m.left - j.mouths[i].left) + Math.abs(m.right - j.mouths[i].right) < 0.005 && same(m.inLeft, j.mouths[i].inLeft) && same(m.inRight, j.mouths[i].inRight))) return false;
    const gaps = gapsOf(mouths, (x, z) => atan2Deg(z, x));
    const clean = mouths.every((_, i) => Math.max(...cornerAt(mouths, i, gaps, 0, false).lack) < 1e-3) && this.sound(mouths);
    if (clean) j.mouths = mouths;
    else {
      // Corners in other places. The junction only gets larger where nothing else is.
      const fits = (v: number, i: number): boolean => {
        const [arm, last] = [j.arms[i], j.cuts.at[i]];
        if (v < last + 1e-6) return true;
        for (let t = last + 0.05; t < v + 0.5; t += STEP) if (this.taken(arm.pass.road, arm.s + arm.way * t)) return false;
        return this.over(arm, v) <= 0;
      };
      const n = j.arms.length;
      let parts = j.arms.map(() => 1);
      let more: Cuts | null = null;
      for (const part of [0.7, 0.4, 0]) {
        more = this.cutsOf(j, LEVELS[LEVELS.length - 1], undefined, parts);
        if (!more || more.at.every(fits)) break;
        const { left, right } = more;
        parts = parts.map((v, i) => (fits(right[i], i) && fits(left[(i + 1) % n], (i + 1) % n) ? v : part));
        more = null;
      }
      if (!more) return false;
      const cuts = { ...more, at: j.cuts.at.map((v, i) => Math.max(v, more.at[i])) };
      const other = this.lay(j, cuts);
      if (!this.sound(other)) return false;
      [j.cuts, j.mouths] = [cuts, other];
      return true;
    }
    return clean;
  }

  /** The place belongs to a junction or is left out, so that the road itself is not there. */
  private taken(road: Road, s: number): boolean {
    const { closed, total } = road.line;
    return road.cuts.some((c) => (s > c.from - 1e-6 && s < c.to + 1e-6) || (closed && ((s + total > c.from - 1e-6 && s + total < c.to + 1e-6) || (s - total > c.from - 1e-6 && s - total < c.to + 1e-6))));
  }

  /** What lies around a place of a road: pieces of roads and junctions of others. */
  private around(road: Road, x: number, z: number, more: number): { pieces: Piece[]; areas: Area[] } {
    const reach = road.size.side + this.widest.side + more;
    const pieces = [...this.near(x, z, reach)].filter((q) => distance(x, z, q) < road.size.side + q.road.size.side + more);
    const areas = new Set<Area>();
    const own = road.size.side + more;
    for (let i = Math.floor((x - own) / CELL); i <= Math.floor((x + own) / CELL); i++) {
      for (let k = Math.floor((z - own) / CELL); k <= Math.floor((z + own) / CELL); k++) {
        for (const a of this.areas.get(`${i},${k}`) ?? []) if (inBox(a.box, x, z, own)) areas.add(a);
      }
    }
    return { pieces, areas: [...areas] };
  }

  /** The place belongs to this junction or lies right behind it, and does not come back to it from elsewhere. */
  private joined(road: Road, { j }: Area, s: number): boolean {
    return j.passes.some((p) => {
      if (p.road !== road) return false;
      const cut = (way: 1 | -1): number => j.cuts.at[j.arms.findIndex((a) => a.pass === p && a.way === way)] ?? 0;
      const [lo, hi] = [p.lo - cut(-1), p.hi + cut(1)];
      const { closed, total } = road.line;
      return (closed ? [0, total, -total] : [0]).some((k) => s + k > lo - 3 && s + k < hi + 3);
    });
  }

  /** Calls `look` for places every half metre along a road, but leaves out those with nothing near. */
  private walk(road: Road, look: (i: number, s: number, m: Section, near: { pieces: Piece[]; areas: Area[]; all: Area[] }) => void): boolean {
    const { line } = road;
    const n = Math.max(1, Math.ceil(line.total / STEP));
    const at = (i: number): number => (line.total * i) / n;
    for (let i = 0; i <= n; i += SKIP) {
      const middle = at(Math.min(n, i + SKIP / 2));
      const m = line.section(middle);
      if (!this.charge(4)) return false;
      const near = this.around(road, m.x, m.z, (SKIP / 2) * STEP + 0.5 + VERGE);
      if (!near.areas.length && near.pieces.every((q) => q.road === road && this.close(road, middle, q.at) && this.close(road, middle, q.at + q.length))) continue;
      for (let k = i; k < Math.min(n + 1, i + SKIP); k++) {
        if (this.taken(road, at(k))) continue;
        if (!this.charge(4)) return false;
        look(k, at(k), line.section(at(k)), { pieces: near.pieces, areas: near.areas.filter((a) => !this.joined(road, a, at(k))), all: near.areas });
      }
    }
    return true;
  }

  /** The weaker road stops where its carriageway would run over another one. Strongest first. */
  private giveWay(road: Road, rank: ReadonlyMap<Road, number>): void {
    const { line, size } = road;
    const n = Math.max(1, Math.ceil(line.total / STEP));
    // 0: free, 1: only pavements meet, 2: the carriageway is taken.
    const state = new Uint8Array(n + 1);
    const across = Math.max(2, Math.ceil((size.half * 2 + size.left + size.right) / 0.75));
    const fine = this.walk(road, (i, s, m, near) => {
      const around = near.pieces.filter((q) => (q.road === road ? !(this.close(road, s, q.at) && this.close(road, s, q.at + q.length)) : rank.get(q.road)! < rank.get(road)!) && distance(m.x, m.z, q) < size.side + q.road.size.side + 0.2);
      const inside = near.areas.filter((a) => Math.abs(a.y - m.y) <= APART && inBox(a.box, m.x, m.z, size.side + 0.1));
      if (!around.length && !inside.length) return;
      if (!this.charge(around.length * 2 + ((around.length + inside.length * 30) * across) / 3)) return;
      const there = (q: Piece, x: number, z: number): boolean => {
        const at = q.at + along(q, x, z);
        // Of one road the later part gives way.
        return !this.taken(q.road, at) && (q.road !== road || (at < s && !this.close(road, s, at)));
      };
      const check = (left: number, right: number, wide: boolean): boolean => {
        for (let k = 0; k <= across; k++) {
          const o = lerp(wide ? -left - 0.05 : -left + OVERLAP, wide ? right + 0.05 : right - OVERLAP, k / across);
          const [x, z] = [m.x - m.dz * o, m.z + m.dx * o];
          if (around.some((q) => covers(q, x, z, m.y, wide) && there(q, x, z)) || inside.some((a) => insideOf(a.loop, x, z))) return true;
        }
        return false;
      };
      state[i] = check(size.half, size.half, false) ? 2 : check(size.half + size.left, size.half + size.right, true) ? 1 : 0;
    });
    if (!fine || this.work > this.limit) road.raw = true;
    if (!state.includes(2)) return;
    const { closed, total } = line;
    const at = (i: number): number => (total * i) / n;
    // Around a closed road from a place that is free, so that no gap lies across the start.
    const first = closed ? state.findIndex((v) => v !== 2) : 0;
    if (first < 0) {
      road.cuts.push({ from: 0, to: total, join: { from: 0, to: 0, tight: true } });
      return;
    }
    const last = first + n;
    const there = (i: number): number => state[closed ? i % n : i];
    const gaps: [number, number][] = [];
    for (let i = first; i <= last; i++) {
      if (there(i) !== 2) continue;
      let [a, b] = [i, i];
      while (b < last && there(b + 1) === 2) b++;
      const most = Math.round(CLEAR / STEP);
      for (let k = 0; k < most && a > first && there(a - 1) === 1; k++) a--;
      let k = b;
      while (k < last && k - b < most && there(k + 1) === 1) k++;
      gaps.push([a === 0 && !closed ? -Infinity : at(a) - STEP, k === n && !closed ? Infinity : at(k) + STEP]);
      i = b;
    }
    // A corner that folds back goes as a whole.
    for (const { lo, hi, back } of road.folds) for (const g of gaps) if (back && g[0] > lo - 1 && g[0] < hi + 1) g[0] = lo - 0.02;
    for (const g of gaps) {
      for (const c of line.corners) {
        if (road.folds.some(({ lo, hi, back }) => back && lo >= c.first - 0.1 && hi <= c.last + 0.1)) continue;
        for (const k of closed ? [0, total, -total, 2 * total] : [0]) {
          if (g[0] > c.from + k && g[0] < c.to + k) g[0] = c.from + k;
          if (g[1] > c.from + k && g[1] < c.to + k) g[1] = c.to + k;
        }
      }
    }
    gaps.sort((p, q) => p[0] - q[0]);
    let merged = gaps.reduce<[number, number][]>((list, g) => {
      const before = list[list.length - 1];
      if (before && (g[0] <= before[1] || this.scrap(road, before[1], g[0]))) before[1] = Math.max(before[1], g[1]);
      else list.push([...g]);
      return list;
    }, []);
    const [one, end] = [merged[0], merged[merged.length - 1]];
    if (closed) {
      // The piece from the last gap to the first one.
      if (one[0] + total <= end[1] || this.scrap(road, end[1], one[0] + total)) {
        if (merged.length > 1) {
          end[1] = Math.max(end[1], one[1] + total);
          merged.shift();
        } else end[1] = end[0] + total;
      }
      // Rather an open piece than no road at all.
      if (end[1] - end[0] >= total - 1e-3 && !road.cuts.length) {
        const free = this.openPiece(road, rank, true) ?? this.openPiece(road, rank, false);
        if (free) merged = [[free[1], free[0] + total]];
      }
    } else {
      if (this.scrap(road, 0, one[0])) one[0] = -Infinity;
      if (this.scrap(road, end[1], total)) end[1] = Infinity;
      // Rather a short piece than no road at all.
      const apart = gaps.reduce<[number, number][]>((list, g) => {
        const before = list[list.length - 1];
        if (before && g[0] <= before[1]) before[1] = Math.max(before[1], g[1]);
        else list.push([...g]);
        return list;
      }, []);
      const free = [0, ...apart.map((g) => g[1])].map((from, i) => [from, apart[i]?.[0] ?? total]).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
      if (merged.length === 1 && one[0] === -Infinity && one[1] === Infinity && !road.cuts.length && free[1] - free[0] >= REST) {
        merged = [...(free[0] > 0 ? [[-Infinity, free[0]] as [number, number]] : []), ...(free[1] < total ? [[free[1], Infinity] as [number, number]] : [])];
      }
    }
    for (const [from, to] of merged) {
      const back = closed && to - from < total ? line.wrap(from) - from : 0;
      road.cuts.push({ from: from + back, to: to + back, join: { from: 0, to: 0, tight: true } });
    }
  }

  /**
   * The longest piece of a closed road that lies neither on itself nor on a stronger road, from..to. With
   * `whole` it has no part of a corner; a small ring may be nothing but corners.
   */
  private openPiece(road: Road, rank: ReadonlyMap<Road, number>, whole: boolean): [number, number] | null {
    const { line, size } = road;
    const { total, corners } = line;
    const n = Math.max(1, Math.ceil(total / STEP));
    const at = (i: number): number => (total * i) / n;
    // Where it turns back it runs beside itself.
    const folds = corners.filter((c) => Math.abs(c.turn) > 120).map((c) => (whole ? [c.first, c.last] : [(c.first + c.last) / 2, (c.first + c.last) / 2]));
    /** Places that cannot be part of it, and for every place those that cannot be part of it together with it. */
    const taken = new Uint8Array(n);
    const clash = Array.from({ length: n }, (): Set<number> => new Set());
    const across = Math.max(2, Math.ceil((size.side * 2) / 0.75));
    for (let i = 0; i < n; i++) {
      const s = at(i);
      if (folds.some(([lo, hi]) => [0, total].some((k) => s + 0.3 > lo + k && s - 0.3 < hi + k))) {
        taken[i] = 1;
        continue;
      }
      const m = line.section(s);
      const near = this.around(road, m.x, m.z, 0.2);
      const areas = near.areas.filter((a) => Math.abs(a.y - m.y) <= APART);
      if (!this.charge(4 + ((near.pieces.length + areas.length * 30) * across) / 3)) return null;
      for (let k = 0; k <= across; k++) {
        const [o, wide] = [lerp(-size.half + OVERLAP, size.half - OVERLAP, k / across), lerp(-size.half - size.left + OVERLAP, size.half + size.right - OVERLAP, k / across)];
        const [x, z, u, v] = [m.x - m.dz * o, m.z + m.dx * o, m.x - m.dz * wide, m.z + m.dx * wide];
        if (areas.some((a) => insideOf(a.loop, x, z))) taken[i] = 1;
        for (const q of near.pieces) {
          if (q.road !== road) {
            if (rank.get(q.road)! < rank.get(road)! && covers(q, x, z, m.y, false) && !this.taken(q.road, q.at + along(q, x, z))) taken[i] = 1;
            continue;
          }
          // Places close to each other along the road do not share the room for their pavements.
          const there = q.at + along(q, u, v);
          const close = this.close(road, s, there);
          const other = close ? there : q.at + along(q, x, z);
          const d = Math.abs(s - other);
          if (Math.min(d, total - d) < 1 || (whole && this.corner(road, s, other)) || !(close ? covers(q, u, v, m.y) : covers(q, x, z, m.y, false))) continue;
          const j = Math.round((other / total) * n) % n;
          clash[i].add(j);
          clash[j].add(i);
        }
      }
    }
    let best: [number, number] | null = null;
    // Twice around, as it may lie across the start.
    for (let from = 0, i = 0; i < 2 * n; i++) {
      if (taken[i % n]) from = i + 1;
      for (const j of clash[i % n]) {
        const last = j < i % n ? i - (i % n) + j : i - (i % n) + j - n;
        from = Math.max(from, last + 1);
      }
      from = Math.max(from, i - n + 2);
      let [a, b] = [at(from), at(i)];
      // A corner is built in one piece or not at all. The straight parts beside it may be there alone.
      for (const c of whole ? corners : []) {
        for (const k of [0, total, 2 * total]) {
          if (a > c.from + k && a < c.last + k) a = c.last + k;
          if (b > c.first + k && b < c.to + k) b = c.first + k;
        }
      }
      if (b - a >= REST && (!best || b - a > best[1] - best[0] + 1e-6)) best = [a, b];
    }
    return best;
  }

  /** What is left between two places is too short to stand alone. */
  private scrap(road: Road, a: number, b: number): boolean {
    const { closed, total } = road.line;
    return b - a < SCRAP && !road.cuts.some((c) => !c.join.tight && (closed ? [-total, 0, total, 2 * total] : [0]).some((k) => c.to + k > a && c.from + k < b));
  }

  /** Narrower pavements where another road runs close by. */
  private narrow(road: Road): [number, number, number][] {
    const { line, size } = road;
    if (size.side <= size.half) return [];
    const list: [number, number, number][] = [];
    const leave = (q: Piece, at: number): boolean => this.taken(q.road, at);
    let any = false;
    const free = (m: Section, side: 1 | -1, areas: readonly Area[], width: number): number => {
      const [nx, nz] = [-m.dz * side, m.dx * side];
      const [x, z] = [m.x + nx * size.half, m.z + nz * size.half];
      let best = width;
      for (const a of areas) {
        if (Math.abs(a.y - m.y) > APART || !this.charge(a.loop.length)) continue;
        a.loop.forEach((p, i) => {
          const q = a.loop[(i + 1) % a.loop.length];
          const [ex, ez] = [q[0] - p[0], q[1] - p[1]];
          const det = nx * ez - nz * ex;
          if (Math.abs(det) < 1e-9) return;
          const t = ((p[0] - x) * ez - (p[1] - z) * ex) / det;
          const u = ((p[0] - x) * nz - (p[1] - z) * nx) / det;
          if (t >= 0 && u >= -0.01 && u <= 1.01) best = Math.min(best, Math.max(0, Math.floor((t - 0.02) * 100) / 100));
        });
      }
      return best;
    };
    const ends = road.cuts.flatMap((c) => [...(c.before ? [[c.from, ...c.before]] : []), ...(c.after ? [[c.to, ...c.after]] : [])] as [number, number, number][]);
    this.walk(road, (_, s, m, near) => {
      const left = free(m, -1, near.areas, this.pavement(road, s, -1, leave));
      const right = free(m, 1, near.areas, this.pavement(road, s, 1, leave));
      list.push([s, left, right]);
    });
    for (const e of ends) list.push([line.wrap(e[0]), e[1], e[2]]);
    list.sort((a, b) => a[0] - b[0]);
    any = list.some((r) => r[1] < size.left - 0.005 || r[2] < size.right - 0.005);
    if (!any) return [];
    // Nothing was looked at where nothing is near: there the pavement is whole.
    const all: [number, number, number][] = [];
    for (const r of list) {
      const last = all[all.length - 1];
      if (last && r[0] - last[0] < 1e-4) {
        last[1] = Math.min(last[1], r[1]);
        last[2] = Math.min(last[2], r[2]);
        continue;
      }
      if (last && r[0] - last[0] > STEP * 1.5) {
        all.push([last[0] + STEP, size.left, size.right]);
        if (r[0] - last[0] > STEP * 3) all.push([r[0] - STEP, size.left, size.right]);
      }
      all.push([...r]);
    }
    // No sudden steps, except at a junction, where the width is fixed.
    const fixed = new Set(ends.map((e) => line.wrap(e[0])));
    for (const way of [1, -1]) {
      for (let i = way > 0 ? 1 : all.length - 2; i >= 0 && i < all.length; i += way) {
        const [now, last] = [all[i], all[i - way]];
        if (fixed.has(now[0]) || this.parted(road, now[0], last[0])) continue;
        for (const k of [1, 2] as const) now[k] = Math.min(now[k], Math.floor((last[k] + NARROW * Math.abs(now[0] - last[0])) * 100 + 1e-6) / 100);
      }
    }
    road.room = simplify(all, fixed, MAX_JOINS).list;
    return all;
  }

  /** Leave the grass out where another road lies behind the pavement. The widths there are larger than it, if there is room. */
  private verge(road: Road, widths: readonly (readonly [number, number, number])[]): void {
    const { line, size } = road;
    const places = this.roads.flatMap((r) => [0, 1].flatMap((i) => (r === road || !r.places[i] || r.noTurn[i] || r.cuts.some((c) => (i ? c.to === Infinity : c.from === -Infinity)) ? [] : [{ m: r.line.section(i ? r.line.total : 0), reach: r.places[i] }])));
    const sides = ([-1, 1] as const).map((side) => ({ side, full: side > 0 ? size.right : size.left }));
    const list: [number, boolean, boolean][] = [];
    this.walk(road, (_, s, m, { pieces, all }) => {
      if (!this.charge(4 * (pieces.length + places.length))) return;
      const near = places.filter((p) => hypot2(p.m.x - m.x, p.m.z - m.z) < p.reach + size.side + VERGE && Math.abs(p.m.y - m.y) <= APART);
      const others = pieces.filter((q) => q.road !== road);
      const [left, right] = sides.map(({ side, full }) =>
        [0.05, VERGE / 2, VERGE].some((v) => {
          const o = (size.half + full + v) * side;
          const [x, z] = [m.x - m.dz * o, m.z + m.dx * o];
          return near.some((p) => hypot2(p.m.x - x, p.m.z - z) < p.reach) || others.some((q) => covers(q, x, z, m.y) && !this.taken(q.road, q.at + along(q, x, z))) || all.some((a) => Math.abs(a.y - m.y) <= APART && inBox(a.box, x, z, 0) && this.charge(a.loop.length / 4) && insideOf(a.loop, x, z));
        }),
      );
      list.push([s, left, right]);
    });
    if (!widths.length && !list.some((r) => r[1] || r[2])) return;
    const free = (s: number, k: 1 | 2): number => {
      const { full } = sides[k - 1];
      const n = widths.findIndex((w) => w[0] > s);
      const [a, b] = [widths[n < 0 ? widths.length - 1 : Math.max(0, n - 1)], widths[n < 0 ? widths.length - 1 : n]];
      const w = a ? lerp(a[k], b[k], b[0] > a[0] ? Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0]))) : 0) : full;
      return w;
    };
    // Every look counts up to the next ones.
    const marks = list.flatMap(([s, left, right]) => (left || right ? [s - STEP, s + STEP] : [])).filter((s) => s > 0 && s < line.total);
    const at = [...new Set([0, line.total, ...widths.map((w) => w[0]), ...marks.flatMap((s) => [s - 1e-3, s + 1e-3])])].sort((a, b) => a - b);
    let i = 0;
    const all = at.map((s): [number, number, number] => {
      while (i < list.length && list[i][0] + STEP < s) i++;
      const [l, r] = sides.map(({ full }, n) => {
        const w = free(s, (n + 1) as 1 | 2);
        let on = false;
        for (let k = i; !on && k < list.length && list[k][0] - STEP <= s; k++) on = list[k][n + 1] === true;
        return w < full - 0.005 || on ? Math.min(w, full) : full + VERGE;
      });
      return [s, l, r];
    });
    const room = simplify(all, new Set(widths.length ? road.room.map((w) => w[0]) : []), MAX_JOINS);
    // With too many places the pavements count more than the grass.
    if (room.exact || !widths.length) road.room = room.list;
  }

  /** A junction or a gap lies between two places of a road. */
  private parted(road: Road, a: number, b: number): boolean {
    return road.cuts.some((c) => Math.min(a, b) <= c.from + 1e-6 && Math.max(a, b) >= c.to - 1e-6);
  }

  /** A turning place that would lie on another road is left out. */
  private turningPlaces(road: Road): void {
    const { line, size } = road;
    for (const i of [0, 1]) {
      const r = road.places[i];
      if (!r || road.cuts.some((c) => (i ? c.to === Infinity : c.from === -Infinity))) continue;
      const m = line.section(i ? line.total : 0);
      const near = this.around(road, m.x, m.z, r);
      // Of its own road only what comes back after the place itself.
      const own = endLength("turn", size.half, size.side - size.half) + 0.1;
      const around = near.pieces.filter((q) => (q.road !== road || (i ? line.total - q.at - q.length : q.at) > own) && distance(m.x, m.z, q) < r + q.road.size.side);
      const areas = near.areas.filter((a) => Math.abs(a.y - m.y) <= APART);
      if (!this.charge(200 + 30 * (around.length + areas.length * 20))) return;
      let hit = false;
      for (let k = 0; k < 90 && !hit; k++) {
        const [x, z] = [m.x + cosDeg(k * 12) * r * (1 - Math.floor(k / 30) / 3), m.z + sinDeg(k * 12) * r * (1 - Math.floor(k / 30) / 3)];
        hit = around.some((q) => covers(q, x, z, m.y) && !q.road.cuts.some((c) => c.join.tight && q.at + along(q, x, z) > c.from && q.at + along(q, x, z) < c.to)) || areas.some((a) => insideOf(a.loop, x, z));
      }
      // Two turning places do not lie on each other either. A road too short for both gets simpler ends anyway.
      for (const other of this.roads) {
        for (const k of [0, 1]) {
          const r2 = other.places[k];
          if (!r2 || (other === road && (k === i || line.total < 2 * endLength("turn", size.half, size.side - size.half) + 0.5)) || other.cuts.some((c) => (k ? c.to === Infinity : c.from === -Infinity))) continue;
          const o = other.line.section(k ? other.line.total : 0);
          hit ||= hypot2(o.x - m.x, o.z - m.z) < r + r2 && Math.abs(o.y - m.y) <= APART;
        }
      }
      if (!this.charge(this.roads.length)) return;
      if (hit) road.noTurn[i] = true;
    }
  }

  /** At most as many joins as a shape may have: gaps with nothing but road between them become one. */
  private fewer(road: Road): void {
    const { cuts } = road;
    cuts.sort((a, b) => a.from - b.from);
    while (cuts.length > MAX_JOINS) {
      let best = -1;
      for (let i = 1; i < cuts.length; i++) if (cuts[i].join.tight && cuts[i - 1].join.tight && (best < 0 || cuts[i].from - cuts[i - 1].to < cuts[best].from - cuts[best - 1].to)) best = i;
      if (best < 0) break;
      cuts[best - 1].to = Math.max(cuts[best - 1].to, cuts[best].to);
      cuts.splice(best, 1);
    }
  }

  // ---------------------------------------------------------------------------------------------

  get used(): number {
    return this.work;
  }

  run(): Joined[] {
    let list = this.junctions();
    this.size(list);
    this.limit = this.budget;
    for (const j of list) j.mouths = this.lay(j, j.cuts);
    list = this.separate(list);
    // Of roads as wide as each other those come first that are joined to all they meet.
    const loose = (r: Road): number => [...this.lost].filter((m) => m.passes.some((p) => p.road === r && (p.first || p.last))).length;
    const order = this.roads.map((r) => ({ r, n: loose(r) })).sort((a, b) => b.r.size.half - a.r.size.half || a.n - b.n || a.r.index - b.r.index).map((o) => o.r);
    const rank = new Map(order.map((r, i) => [r, i]));
    for (let again = true, round = 0; again; round++) {
      this.memo = null;
      for (const road of this.roads) road.cuts = [];
      for (const j of list) this.store(j);
      for (const road of order) this.giveWay(road, rank);
      again = round === 0 && list.filter((j) => this.widen(j)).length > 0;
      if (again) {
        this.areas = new Map();
        list = this.separate(list);
      }
    }
    for (const road of this.roads) this.turningPlaces(road);
    for (const road of this.roads) this.fewer(road);
    const widths = this.roads.map((road) => this.narrow(road));
    this.roads.forEach((road, i) => this.verge(road, widths[i]));
    return this.roads.map((road): Joined => {
      const [a, b] = road.stretch;
      const total = road.line.total + a + b;
      const round = (v: number): number => Math.round(v * 10000) / 10000 || 0;
      // Without a length they only say something: at the start nothing could be joined, just behind it and at the end no turning place.
      const note = (at: number): LineJoin => ({ from: at, to: at, tight: true });
      const raw = [...(road.raw ? [note(0)] : []), ...(road.noTurn[0] ? [note(0.01)] : []), ...(road.noTurn[1] ? [note(round(total))] : [])];
      const joins = road.cuts
        .map(({ from, to, join }): LineJoin => {
          if (road.line.closed) {
            if (to - from >= total - 1e-3) return { ...join, from: 0, to: round(total) };
            const at = (v: number): number => round(v === -Infinity ? 0 : v === Infinity ? total : road.line.wrap(v));
            return { ...join, from: at(from), to: at(to) };
          }
          return { ...join, from: round(Math.max(0, from + a)), to: round(Math.min(total, to + a)) };
        })
        .sort((p, q) => p.from - q.from || p.to - q.to)
        .slice(0, MAX_JOINS - raw.length)
        .concat(raw);
      const room = road.room.map(([at, left, right]): [number, number, number] => [round(Math.min(total, Math.max(0, at + a))), left, right]);
      return { ...(a || b ? { stretch: [a, b] } : {}), ...(joins.length ? { joins } : {}), ...(room.length ? { room } : {}) };
    });
  }
}

/** Leave out entries that lie almost between their neighbours, more and more of them until few enough are left. */
function simplify(list: readonly [number, number, number][], fixed: ReadonlySet<number>, most: number): { list: [number, number, number][]; exact: boolean } {
  for (let slack = 0.02; ; slack *= 2) {
    const keep = new Set([0, list.length - 1]);
    const todo: [number, number][] = [[0, list.length - 1]];
    for (let part = todo.pop(); part; part = todo.pop()) {
      const [a, b] = part;
      let [far, at] = [slack, -1];
      for (let i = a + 1; i < b; i++) {
        const u = (list[i][0] - list[a][0]) / (list[b][0] - list[a][0]);
        const off = fixed.has(list[i][0]) && slack < 1 ? Infinity : Math.max(...[1, 2].map((k) => Math.abs(lerp(list[a][k], list[b][k], u) - list[i][k])));
        if (off > far) [far, at] = [off, i];
      }
      if (at < 0) continue;
      keep.add(at);
      todo.push([a, at], [at, b]);
    }
    if (keep.size <= most || slack > 1e3) return { list: [...keep].sort((a, b) => a - b).slice(0, most).map((i) => list[i]), exact: slack <= 0.02 };
  }
}

/** Everything that makes cuts what they are, as a text. */
const stamp = (c: Cuts): string => `${c.left.join()};${c.right.join()};${c.parts.join()};${c.bays.map((b) => (b ? `${b.from} ${b.to}` : "")).join()}`;

/** With narrower pavements. */
const scaled = (m: Mouth, left: number, right: number): Mouth => {
  const part = (w: number, p: number): number => (p === 1 ? w : w * p < 0.3 ? 0 : Math.round(w * p * 100) / 100);
  return left === 1 && right === 1 ? m : { ...m, left: part(m.left, left), right: part(m.right, right) };
};

/** Without pavements. */
const bald = (m: Mouth): Mouth => {
  const way = (list: Lead): Lead => list.map(([x, z, dx, dz]) => [x, z, dx, dz, 0]);
  return { ...m, left: 0, right: 0, ...(m.inLeft ? { inLeft: way(m.inLeft) } : {}), ...(m.inRight ? { inRight: way(m.inRight) } : {}) };
};

/** The edges of a junction can go around this corner. */
const roundable = (c: Tight): boolean => !c.crowded && Math.abs(c.turn) <= 135;

const x2 = (v: number): number => v * 2;

/** Metres between two places that still count as one. */
function nearness(a: Junction, b: Junction): (p: Pass, q: Pass) => number {
  const twins = a.passes.length === 2 && b.passes.length === 2 && a.passes.every((x) => b.passes.some((y) => y.road === x.road));
  return (p, q) => ((p.first && q.first) || (p.last && q.last) ? Infinity : twins ? x2(p.road.size.side) : 1);
}

/** Junctions in the order they came, found by their roads. */
class Nearby {
  private readonly list = new Set<Junction>();
  private readonly roads = new Map<Road, Set<Junction>>();

  add(j: Junction): void {
    this.list.add(j);
    for (const { road } of j.passes) {
      const known = this.roads.get(road);
      if (known) known.add(j);
      else this.roads.set(road, new Set([j]));
    }
  }

  remove(j: Junction): void {
    this.list.delete(j);
    for (const { road } of j.passes) this.roads.get(road)?.delete(j);
  }

  count(road: Road): number {
    return this.roads.get(road)?.size ?? 0;
  }

  /** All others on the same roads. */
  of(j: Junction): Junction[] {
    const out = new Set(j.passes.flatMap((p) => [...(this.roads.get(p.road) ?? [])]));
    out.delete(j);
    return [...out];
  }

  all(): Junction[] {
    return [...this.list];
  }
}

function along(q: Piece, x: number, z: number): number {
  return Math.min(1, Math.max(0, ((x - q.a[0]) * (q.b[0] - q.a[0]) + (z - q.a[1]) * (q.b[1] - q.a[1])) / (q.length * q.length))) * q.length;
}

function distance(x: number, z: number, q: Piece): number {
  const t = Math.min(1 + q.after / q.length, Math.max(-q.before / q.length, ((x - q.a[0]) * (q.b[0] - q.a[0]) + (z - q.a[1]) * (q.b[1] - q.a[1])) / (q.length * q.length)));
  return hypot2(x - q.a[0] - (q.b[0] - q.a[0]) * t, z - q.a[1] - (q.b[1] - q.a[1]) * t);
}

/** The carriageway of a piece lies over this place, or with `wide` also its pavements. */
function covers(q: Piece, x: number, z: number, y: number, wide = true): boolean {
  const t = ((x - q.a[0]) * (q.b[0] - q.a[0]) + (z - q.a[1]) * (q.b[1] - q.a[1])) / (q.length * q.length);
  if (t < -0.02 - q.before / q.length || t > 1.02 + q.after / q.length || Math.abs(q.ya + (q.yb - q.ya) * t - y) > APART) return false;
  const o = ((q.b[0] - q.a[0]) * (z - q.a[1]) - (q.b[1] - q.a[1]) * (x - q.a[0])) / q.length;
  return o > -q.road.size.half - (wide ? q.road.size.left : 0) && o < q.road.size.half + (wide ? q.road.size.right : 0);
}

const inBox = (b: Area["box"], x: number, z: number, more: number): boolean => x > b[0] - more && x < b[2] + more && z > b[1] - more && z < b[3] + more;

/** Two outlines cover some of the same ground. */
function overlap(a: Area, b: Area): boolean {
  if (Math.abs(a.y - b.y) > APART || a.box[0] >= b.box[2] || b.box[0] >= a.box[2] || a.box[1] >= b.box[3] || b.box[1] >= a.box[3]) return false;
  if (insideOf(a.loop, b.loop[0][0], b.loop[0][1]) || insideOf(b.loop, a.loop[0][0], a.loop[0][1])) return true;
  const side = (p: Flat, q: Flat, r: Flat): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return a.loop.some((p, i) => {
    const q = a.loop[(i + 1) % a.loop.length];
    return b.loop.some((r, k) => {
      const t = b.loop[(k + 1) % b.loop.length];
      return side(p, q, r) * side(p, q, t) < -1e-6 && side(r, t, p) * side(r, t, q) < -1e-6;
    });
  });
}

function insideOf(loop: readonly Flat[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, k = loop.length - 1; i < loop.length; k = i++) {
    const [a, b] = [loop[i], loop[k]];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** The shape without what joinRoads() adds. */
export function withoutJoins<S extends Shape>(shape: S): S {
  if (shape.type !== "line" || !(shape.joins || shape.stretch || shape.room)) return shape;
  const { joins: _joins, stretch: _stretch, room: _room, ...rest } = shape;
  return rest as S;
}

/**
 * The shapes of these structures with junctions where roads meet. Everything that is no road comes back
 * as it is. Junctions that a shape already has are ignored and worked out anew. With a terrain all roads
 * lie on the ground and meet wherever they cross; without one a road may pass above another.
 */
export function joinShapes(list: readonly RoadInput[], terrain?: Terrain): Shape[] {
  const out = list.map((e) => withoutJoins(e.shape));
  const roads: Road[] = [];
  list.forEach((e, index) => {
    if (!e.kit.road) return;
    // Whole centimetres, as they are when the road is built.
    const valid = validateShape(out[index]);
    if (!valid.ok || valid.value.type !== "line") return;
    const { params } = resolveParams(e.kit.kit, e.params ?? {});
    const size = roadSize(e.kit, params);
    const shape: LineShape = terrain ? { ...valid.value, points: valid.value.points.map((p) => [p[0], 0, p[2]]) } : valid.value;
    const line = size && roadLine(shape, size);
    if (!size || !line) return;
    const place = (which: "start" | "end"): number => (!line.closed && endStyle(e.kit, params, which) === "turn" ? turnRadius(size.half) + size.side - size.half : 0);
    roads.push({ index, line, size, cuts: [], stretch: [0, 0], places: [place("start"), place("end")], folds: [], room: [], raw: false, noTurn: [false, false] });
  });
  if (!roads.length) return out;
  // Every group gets its share of the work, the small ones first. What one does not need is left for the next.
  const groups = groupsOf(roads).map((list) => ({ list, size: list.reduce((sum, r) => sum + r.line.total + 20, 0) })).sort((a, b) => a.size - b.size || a.list[0].index - b.list[0].index);
  let [work, size] = [MAX_WORK, groups.reduce((sum, g) => sum + g.size, 0)];
  for (const g of groups) {
    const solver = new Solver(g.list, (work * g.size) / size);
    solver.run().forEach((joined, i) => {
      const { index } = g.list[i];
      if (joined.joins || joined.stretch || joined.room) out[index] = { ...(out[index] as LineShape), ...joined };
    });
    work = Math.max(0, work - solver.used);
    size -= g.size;
  }
  return out;
}

/** Roads that are so far from all others that they can be joined without them, group by group. */
function groupsOf(roads: readonly Road[]): Road[][] {
  const cell = Math.max(32, ...roads.map((r) => 2 * Math.max(r.size.side, ...r.places) + 8));
  const group = roads.map((_, i) => i);
  const root = (i: number): number => {
    while (group[i] !== i) i = group[i] = group[group[i]];
    return i;
  };
  const cells = new Map<string, number>();
  let steps = 0;
  for (const [n, { line }] of roads.entries()) {
    const c = line.curve;
    let last = "";
    for (let i = 0; i < c.dirs.length; i++) {
      const parts = Math.max(1, Math.ceil(((c.at[i + 1] - c.at[i]) / cell) * 2));
      // Too much to look at: all of them together.
      if ((steps += parts) > MAX_WORK / 20) return [[...roads]];
      for (let k = 0; k <= parts; k++) {
        const [p, q, t] = [c.points[i], c.points[i + 1], k / parts];
        const [x, z] = [Math.floor(lerp(p[0], q[0], t) / cell), Math.floor(lerp(p[2], q[2], t) / cell)];
        if (`${x},${z}` === last) continue;
        last = `${x},${z}`;
        for (let u = x - 1; u <= x + 1; u++) {
          for (let v = z - 1; v <= z + 1; v++) {
            const other = cells.get(`${u},${v}`);
            if (other !== undefined) group[root(other)] = root(n);
          }
        }
        cells.set(last, n);
      }
    }
  }
  const out = new Map<number, Road[]>();
  roads.forEach((r, i) => {
    const list = out.get(root(i));
    if (list) list.push(r);
    else out.set(root(i), [r]);
  });
  return [...out.values()];
}

/**
 * Join the roads of a game. Call it with all placements whenever a road is added, changed or removed,
 * and hand the result to Collection.set(), with the same terrain as the Collection has. placeProject()
 * has already done it for the roads of a file.
 */
export function joinRoads<P extends Placement>(placements: readonly P[], kits: Iterable<PreparedKit> | ((id: string) => PreparedKit | undefined), terrain?: Terrain): P[] {
  const table = typeof kits === "function" ? null : new Map([...kits].map((k) => [k.kit.id, k]));
  const find = (id: string): PreparedKit | undefined => (typeof kits === "function" ? kits(id) : table!.get(id));
  const known = placements.map((p) => ({ p, kit: find(p.kit) }));
  const roads = known.filter((e): e is { p: P; kit: PreparedKit } => Boolean(e.kit?.road));
  if (!roads.length) return [...placements];
  const shapes = joinShapes(roads.map(({ p, kit }) => ({ kit, params: p.params, shape: p.shape })), terrain);
  const made = new Map(roads.map(({ p }, i) => [p, shapes[i]]));
  return placements.map((p) => (made.has(p) && made.get(p) !== p.shape ? { ...p, shape: made.get(p)! } : p));
}

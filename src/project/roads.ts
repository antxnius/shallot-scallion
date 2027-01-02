// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Finds out where roads meet and how far each of them gives way to the junction. The result is stored in
// the shapes (`joins`, `stretch`), so that every road can still be built alone. Only the safe maths of
// the core is used, as all players of a game have to get the same roads.

import { atan2Deg, cosDeg, hypot2, lerp, sinDeg } from "../core/dmath.ts";
import { resolveParams } from "../core/params.ts";
import { fillLoop } from "../core/road-mesh.ts";
import { endStyle, roadLine, roadSize } from "../core/road-kit.ts";
import type { RoadSize } from "../core/road-kit.ts";
import { UNKNOWN, bayAt, cornerBetween, edgesOf, endLength, gapsOf, laneOffsets, mouthPoint, turnRadius } from "../core/road.ts";
import type { Flat, Mouth, RoadLine, Section } from "../core/road.ts";
import { MAX_ARMS, validateShape } from "../core/shape.ts";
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
const CLEAR = 12;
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
  cut: number;
}

interface Junction {
  passes: Pass[];
  arms: Arm[];
  /** Cuts at the smallest and at full radius. */
  least: number[];
  most: number[];
  /** What was found at first and became this junction. Empty if it is that itself. */
  meets: readonly Junction[];
  /** The pavements of its roads share the room between them. */
  shared: boolean;
  /** Other roads are near. */
  crowded: boolean;
  /** Pavements of the arms, once they are settled. */
  widths: [number, number][];
}

/** The ground a junction covers, pavements included. */
interface Area {
  j: Junction;
  loop: Flat[];
  box: [number, number, number, number];
  y: number;
}

const junction = (passes: Pass[], meets: readonly Junction[] = []): Junction => ({ passes, arms: [], least: [], most: [], meets, shared: false, crowded: false, widths: [] });
const partsOf = (j: Junction): readonly Junction[] => (j.meets.length ? j.meets : [j]);

interface Piece {
  road: Road;
  at: number;
  length: number;
  a: Flat;
  b: Flat;
  ya: number;
  yb: number;
}

class Solver {
  private work = 0;
  /** Steps it may take at the moment, and altogether. */
  private limit: number;
  private readonly budget: number;
  private readonly solved = new Map<string, number[] | null>();
  private readonly passed = new Map<string, boolean>();
  private readonly strips = new Map<Road, Map<number, Piece[]>>();
  private readonly roads: Road[];
  private readonly cells = new Map<string, Piece[]>();
  private readonly pieces: Piece[] = [];
  private readonly widest: { side: number; pavement: number };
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
      for (let i = 0; i < c.dirs.length; i++) {
        const [p, q] = [c.points[i], c.points[i + 1]];
        const piece: Piece = { road, at: c.at[i], length: c.at[i + 1] - c.at[i], a: [p[0], p[2]], b: [q[0], q[2]], ya: p[1], yb: q[1] };
        if (piece.length <= 0) continue;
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
    const order = new Map(this.pieces.map((p, i) => [p, i]));
    for (const p of this.pieces) {
      const near = new Set<Piece>();
      for (const key of this.along(p.a, p.b)) for (const q of this.cells.get(key) ?? []) if (order.get(q)! > order.get(p)!) near.add(q);
      if (!this.charge(near.size)) return out;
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
    return line.mouth(s, arm.way, size.half, this.pavement(road, s, -1, leave), this.pavement(road, s, 1, leave));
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
      within(l, dL, -0.02, q.length + 0.02);
      const along = t0;
      within(o, dO, -q.road.size.half, q.road.size.half);
      if (t1 < t0) continue;
      const at = q.at + Math.min(q.length, Math.max(0, l + dL * t0));
      if (q.road === road && (this.close(road, s, at) || this.corner(road, s, at, 1.5))) continue;
      if (Math.abs(q.ya + ((q.yb - q.ya) * (at - q.at)) / q.length - m.y) > APART || leave?.(q, at)) continue;
      // Into the end of a road there is no pavement in between.
      const other = t0 > 0 && t0 === along ? 0 : dO < 0 ? q.road.size.right : q.road.size.left;
      const cos = Math.abs(dO);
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
    return corners.some((c) => !c.crowded && (closed ? [0, total, -total] : [0]).some((k) => a > c.from + k - 0.3 && a < c.to + k + 0.3 && b > c.from + k - 0.3 - more * (c.to - c.from) && b < c.to + k + 0.3 + more * (c.to - c.from)));
  }

  /** Arms in turn around the junction. */
  private setArms(j: Junction): void {
    const arms: Arm[] = [];
    for (const pass of j.passes) {
      if (!pass.first) arms.push({ pass, way: -1, s: pass.lo, cut: 0 });
      if (!pass.last) arms.push({ pass, way: 1, s: pass.hi, cut: 0 });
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
    return `${roads.join()};${j.arms.map((a) => `${j.passes.indexOf(a.pass)}${a.way > 0 ? "+" : "-"}`).join("")};${j.shared ? 1 : 0}${j.crowded ? 1 : 0}`;
  }

  /** How far every road has to be cut off for this part of the wanted radius, or null if there is no way. */
  private cuts(j: Junction, level: number, start?: readonly number[]): number[] | null {
    if (j.arms.length < 2 || j.arms.length > MAX_ARMS || !this.charge(10)) return null;
    const key = `${level};${start?.join() ?? ""};${this.signature(j)}`;
    let known = this.solved.get(key);
    if (known === undefined) {
      known = this.cutsOf(j, level, start);
      // Without an answer because the work ran out is no answer.
      if (this.work <= this.limit) this.solved.set(key, known);
    }
    return known && [...known];
  }

  private cutsOf(j: Junction, level: number, start?: readonly number[]): number[] | null {
    const { arms } = j;
    const cuts = start ? [...start] : arms.map(() => 0.05);
    const slow = arms.map(() => 0);
    for (let round = 0; round < 250; round++) {
      if (!this.charge(arms.length * 12)) return null;
      // Never in the middle of a tight corner.
      arms.forEach((a, i) => (cuts[i] = Math.abs(a.pass.road.line.clear(a.s + a.way * cuts[i], a.way) - a.s)));
      if (Math.max(...cuts) > (j.shared ? MAX_CUT_SHARED : MAX_CUT)) return null;
      const mouths = arms.map((a, i) => this.place(j, a, cuts[i]));
      const gaps = gapsOf(mouths, (x, z) => atan2Deg(z, x));
      const more = cuts.map(() => 0);
      mouths.forEach((m, i) => {
        const next = (i + 1) % arms.length;
        const bay = bayAt(mouths, i, gaps[i]);
        const { lack } = bay ?? cornerBetween(m, mouths[next], gaps[i], undefined, level, false);
        more[i] = Math.max(more[i], lack[0]);
        more[next] = Math.max(more[next], lack[1]);
      });
      if (Math.max(...more) < 1e-6) return this.sound(mouths, gaps) ? cuts : null;
      // In bends the direction changes on the way, so never far at once.
      const bare = Math.max(...more) > 2 && !j.shared ? this.bare(mouths, gaps, level) : more;
      // Where it is not known how much is missing, the steps get longer after a while.
      more.forEach((v, i) => {
        slow[i] = v === UNKNOWN ? slow[i] + 1 : 0;
        if (v === UNKNOWN) more[i] = v * (1 << Math.min(3, Math.floor(slow[i] / 12)));
      });
      more.forEach((v, i) => (cuts[i] += v <= 0 ? 0 : v <= 2 || j.shared ? Math.min(2, Math.max(0.02, v)) : this.straight(arms[i], cuts[i], v) ? Math.max(2, Math.min(v, bare[i])) : Math.max(2, v / 4)));
    }
    return null;
  }

  /** What the carriageways alone lack, however narrow their pavements get on the way. */
  private bare(mouths: readonly Mouth[], gaps: readonly number[], level: number): number[] {
    const out = mouths.map(() => 0);
    const narrow = mouths.map((m) => ({ ...m, left: 0, right: 0 }));
    narrow.forEach((m, i) => {
      const next = (i + 1) % narrow.length;
      const { lack } = cornerBetween(m, narrow[next], gaps[i], undefined, level, false);
      out[i] = Math.max(out[i], lack[0]);
      out[next] = Math.max(out[next], lack[1]);
    });
    return out;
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
  private sound(mouths: readonly Mouth[], gaps: readonly number[]): boolean {
    if (!this.charge(400 * mouths.length)) return false;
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
    return [inner, outer].every((loop) => {
      const [a, b] = [loop[0], loop[loop.length - 1]];
      if (hypot2(a[0] - b[0], a[1] - b[1]) <= 1e-3) loop.pop();
      return fillLoop(loop).sound;
    });
  }

  /** By how much an arm would be longer than its road was drawn. */
  private over(arm: Arm, cut: number): number {
    const { line } = arm.pass.road;
    return line.closed ? 0 : cut + BETWEEN - (arm.way > 0 ? line.total - arm.s : arm.s);
  }

  /** Towards an end that hangs on nothing now, a short rest is no road any more. */
  private stump(arm: Arm): boolean {
    const { road } = arm.pass;
    const rest = arm.way > 0 ? road.line.total - arm.s : arm.s;
    return this.lost.size > 0 && rest < 2 * SWALLOW && !road.line.closed && [...this.lost].some((m) => m.passes.some((p) => p.road === road && (arm.way > 0 ? p.last : p.first)));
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
    let best: { least: number[]; shared: boolean; over: number } | null = null;
    for (const shared of ways) {
      j.shared = shared;
      j.crowded = !shared && this.foreign(j);
      const least = this.cuts(j, LEVELS[LEVELS.length - 1]);
      if (!least) continue;
      if (!this.apart(j, least) || !this.passable(j, least)) continue;
      const over = Math.max(...j.arms.map((a, i) => this.over(a, least[i])));
      if (!best || over < best.over - 0.5 || (over <= 0 && Math.max(...least) < Math.max(...best.least) - 3)) best = { least, shared, over };
      if (best.over <= 0.5 && Math.max(...best.least) <= FAR_CUT) break;
    }
    if (!best) return false;
    if (best.over > MAX_STRETCH) {
      // A short rest of a road behind the junction disappears in it.
      const { least } = best;
      const short = j.arms.filter((a, i) => this.over(a, least[i]) > MAX_STRETCH);
      if (short.some((a) => (a.way > 0 ? a.pass.road.line.total - a.s : a.s) > SWALLOW || a.pass.first || a.pass.last || j.arms.filter((b) => b.pass === a.pass).length < 2 || short.some((b) => b !== a && b.pass === a.pass) || this.beyond(j, a))) return false;
      return this.solve(this.shorten(j, short));
    }
    j.shared = best.shared;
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
  private passable(j: Junction, cuts: readonly number[]): boolean {
    const key = `${cuts.join()};${this.signature(j)}`;
    let known = this.passed.get(key);
    if (known === undefined) {
      known = this.passableOf(j, cuts);
      if (this.work <= this.limit) this.passed.set(key, known);
    }
    return known;
  }

  private passableOf(j: Junction, cuts: readonly number[]): boolean {
    const mouths = j.arms.map((a, i) => this.place(j, a, cuts[i]));
    const gaps = gapsOf(mouths, (x, z) => atan2Deg(z, x));
    const edges = edgesOf(mouths, gaps, 0);
    const loop = mouths.flatMap((m, i) => [mouthPoint(m, -m.half), ...edges[i].kerb]);
    return j.passes.every((p) => {
      const cut = (way: 1 | -1): number => Math.max(0, ...j.arms.map((a, i) => (a.pass === p && a.way === way ? cuts[i] - 0.1 : 0)));
      // Ends are no measure, the other road is there.
      const [from, to] = [p.first ? p.lo + p.road.size.side : p.lo - cut(-1), p.last ? p.hi - p.road.size.side : p.hi + cut(1)];
      for (let s = from; s <= to; s += 1) {
        if (!this.charge(loop.length / 5)) return false;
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
  private through(j: Junction, p: Pass, mouths: readonly Mouth[]): boolean {
    if (!p.first && !p.last) return true;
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
    /** Put a junction among the others, as one with those that are too close. What had to go is returned, or null if it does not fit. */
    const put = (start: Junction): Junction[] | null => {
      if (start.passes.some((p) => done.count(p.road) >= MAX_JUNCTIONS) || !this.solve(start)) return null;
      const gone = new Set<Junction>();
      for (let now = start; ; ) {
        const other = done.of(now).find((a) => !gone.has(a) && a.passes.some((p) => now.passes.some((q) => p.road === q.road && this.between(p, q)! < this.need(a, now, p, q))));
        if (!other) {
          for (const j of gone) done.remove(j);
          done.add(now);
          return [...gone];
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
      const rank = (m: Junction): number => (fold(m) ? 0 : m.passes.some((p) => p.first || p.last) ? 1 : 2);
      const order = [...parts].map((m, i) => ({ m, i, size: this.weight(m) })).sort((a, b) => rank(a.m) - rank(b.m) || b.size - a.size || a.i - b.i);
      for (const { m } of order) {
        if (put(junction(m.passes.map((p) => ({ ...p })), [m]))) continue;
        if (fold(m)) this.fold(m.passes[0]);
        else this.lost.add(m);
      }
    }
    for (const m of [...this.lost]) if (this.halves(m).some((half) => put(half))) this.lost.delete(m);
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
    const cut = (j: Junction, x: Pass, to: number): number => Math.max(0, ...j.arms.map((m, n) => (m.pass === x && (!to || m.way === to) ? j.least[n] : 0)));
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
            const spare = d - BETWEEN - j.least[i] - other.least[k];
            most = Math.min(most, Math.max(j.least[i] + spare / 2, d - BETWEEN - other.most[k]));
          });
        }
        return most;
      });
      const end = j.arms.map((arm) => {
        const { closed, total } = arm.pass.road.line;
        return closed ? Infinity : (arm.way > 0 ? total - arm.s : arm.s) - BETWEEN;
      });
      const fits = (cuts: readonly number[], limits: readonly number[]): boolean => cuts.every((c, i) => c <= Math.max(limits[i], j.least[i]) + 1e-9);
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
      j.arms.forEach((a, i) => (a.cut = best[i]));
    }
  }

  private measure(j: Junction): void {
    j.widths = j.arms.map((a) => {
      const m = this.place(j, a, a.cut);
      return [m.left, m.right];
    });
  }

  private store(j: Junction): void {
    const round = (v: number): number => Math.round(v * 10000) / 10000 || 0;
    // First make all roads long enough, as the distances are counted from the new start.
    for (const a of j.arms) {
      const over = this.over(a, a.cut);
      if (over > 0) a.pass.road.stretch[a.way > 0 ? 1 : 0] = Math.ceil(over * 100) / 100;
    }
    const mouths = this.mouths(j);
    const arms = mouths.map((m): RoadArm => ({ at: [round(m.x), round(m.y), round(m.z)], dir: [Math.round(m.dx * 100000) / 100000 || 0, Math.round(m.dz * 100000) / 100000 || 0], width: m.half * 2, left: m.left, right: m.right }));
    const rest = [...j.passes];
    let area: Area | undefined;
    const through = new Set(rest.filter((p) => this.through(j, p, mouths)));
    while (rest.length > 1) rest.splice(rest.indexOf(this.weakest(rest, (p) => through.has(p))), 1);
    for (const p of j.passes) {
      const at = (way: 1 | -1): number => j.arms.findIndex((a) => a.pass === p && a.way === way);
      const [a, b] = [at(-1), at(1)];
      // So much of the road disappears in the junction that it has to be said.
      const { total } = p.road.line;
      if (p.blind) {
        // As far as it would lie on the junction. Further on it gives way to the road that is there.
        const loop = (area ??= this.areaOf(j)).loop;
        const { half } = p.road.size;
        let s = p.blind < 0 ? p.lo : p.hi;
        const on = (): boolean => {
          const m = p.road.line.section(s);
          return [-1, 0, 1].some((o) => insideOf(loop, m.x - m.dz * o * half, m.z + m.dx * o * half));
        };
        while (s > 0 && s < total && this.charge(loop.length / 5) && on()) s += p.blind * STEP;
        const edge = Math.min(total, Math.max(0, s + p.blind * STEP));
        const out = edge < SCRAP && p.blind < 0 ? -Infinity : total - edge < SCRAP && p.blind > 0 ? Infinity : edge;
        p.road.cuts.push(p.blind < 0 ? { from: out, to: p.hi, join: { from: 0, to: 0, tight: true } } : { from: p.lo, to: out, join: { from: 0, to: 0, tight: true } });
        const k = p.blind < 0 ? b : a;
        p.road.cuts.push({
          from: p.blind < 0 ? p.lo : p.lo - j.arms[k].cut,
          to: p.blind < 0 ? p.hi + j.arms[k].cut : p.hi,
          join: { from: 0, to: 0, ...(p === rest[0] ? { arms } : {}) },
          ...(p.blind > 0 ? { before: [mouths[k].right, mouths[k].left] as [number, number] } : { after: [mouths[k].left, mouths[k].right] as [number, number] }),
        });
        continue;
      }
      if (a < 0 && p.lo > p.road.size.side * 1.5) p.road.cuts.push({ from: -Infinity, to: 0, join: { from: 0, to: 0, tight: true } });
      if (b < 0 && total - p.hi > p.road.size.side * 1.5) p.road.cuts.push({ from: total, to: Infinity, join: { from: 0, to: 0, tight: true } });
      p.road.cuts.push({
        from: a < 0 ? -Infinity : p.lo - j.arms[a].cut,
        to: b < 0 ? Infinity : p.hi + j.arms[b].cut,
        join: { from: 0, to: 0, ...(p === rest[0] ? { arms } : {}) },
        ...(a < 0 ? {} : { before: [mouths[a].right, mouths[a].left] }),
        ...(b < 0 ? {} : { after: [mouths[b].left, mouths[b].right] }),
      });
    }
  }

  // --- roads that lie on each other ------------------------------------------------------------

  /** The arms with their cuts and settled widths. */
  private mouths(j: Junction): Mouth[] {
    return j.arms.map((a, i) => {
      const { line, size } = a.pass.road;
      const [left, right] = j.widths[i];
      const m = line.mouth(a.s + a.way * a.cut, a.way, size.half, 0, 0);
      return { ...m, left, right };
    });
  }

  private areaOf(j: Junction): Area {
    const mouths = this.mouths(j);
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
      return this.charge(20 + near.size * 200) ? [...near].find((b) => b !== a && overlap(a, b)) : undefined;
    };
    const least = (a: Area): Area => {
      a.j.arms.forEach((arm, i) => (arm.cut = a.j.least[i]));
      this.measure(a.j);
      return this.areaOf(a.j);
    };
    for (const j of list) {
      let now = this.areaOf(j);
      for (let other = hit(now); other; other = hit(now)) {
        drop(other);
        [now, other] = [least(now), least(other)];
        if (!overlap(now, other)) {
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

  /** The road is left out here because it gives way. */
  private given(road: Road, s: number): boolean {
    return road.cuts.some((c) => c.join.tight && s > c.from && s < c.to);
  }

  /** Pavements that were only narrow because of a road that gave way get their width back. True if there are any. */
  private widen(j: Junction): boolean {
    if (!j.shared && !j.crowded) return false;
    const mouths = j.arms.map((a) => this.place(j, a, a.cut));
    if (mouths.every((m, i) => Math.abs(m.left - j.widths[i][0]) + Math.abs(m.right - j.widths[i][1]) < 0.005)) return false;
    const gaps = gapsOf(mouths, (x, z) => atan2Deg(z, x));
    const clean = mouths.every((m, i) => Math.max(...(bayAt(mouths, i, gaps[i]) ?? cornerBetween(m, mouths[(i + 1) % mouths.length], gaps[i], undefined, 0, false)).lack) < 1e-3) && this.sound(mouths, gaps);
    if (clean) j.widths = mouths.map((m) => [m.left, m.right]);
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
        for (const a of this.areas.get(`${i},${k}`) ?? []) if (inBox(a.box, x, z, own) && !a.j.passes.some((p) => p.road === road)) areas.add(a);
      }
    }
    return { pieces, areas: [...areas] };
  }

  /** Calls `look` for places every half metre along a road, but leaves out those with nothing near. */
  private walk(road: Road, look: (i: number, s: number, m: Section, near: { pieces: Piece[]; areas: Area[] }) => void): boolean {
    const { line } = road;
    const n = Math.max(1, Math.ceil(line.total / STEP));
    const at = (i: number): number => (line.total * i) / n;
    for (let i = 0; i <= n; i += SKIP) {
      const middle = at(Math.min(n, i + SKIP / 2));
      const m = line.section(middle);
      if (!this.charge(4)) return false;
      const near = this.around(road, m.x, m.z, (SKIP / 2) * STEP + 0.5);
      if (!near.areas.length && near.pieces.every((q) => q.road === road && this.close(road, middle, q.at) && this.close(road, middle, q.at + q.length))) continue;
      for (let k = i; k < Math.min(n + 1, i + SKIP); k++) {
        if (this.taken(road, at(k))) continue;
        if (!this.charge(4)) return false;
        look(k, at(k), line.section(at(k)), near);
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
    const at = (i: number): number => (line.total * i) / n;
    const gaps: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      if (state[i] !== 2) continue;
      let [a, b] = [i, i];
      while (b < n && state[b + 1] === 2) b++;
      const most = Math.round(CLEAR / STEP);
      for (let k = 0; k < most && a > 0 && state[a - 1] === 1; k++) a--;
      let k = b;
      while (k < n && k - b < most && state[k + 1] === 1) k++;
      gaps.push([a === 0 ? -Infinity : at(a) - STEP, k === n ? Infinity : at(k) + STEP]);
      i = b;
    }
    // A corner that folds back goes as a whole.
    for (const { lo, hi, back } of road.folds) for (const g of gaps) if (back && g[0] > lo - 1 && g[0] < hi + 1) g[0] = lo - 0.02;
    for (const g of gaps) {
      for (const c of line.corners) {
        if (road.folds.some(({ lo, hi, back }) => back && lo >= c.first - 0.1 && hi <= c.last + 0.1)) continue;
        if (g[0] > c.from && g[0] < c.to) g[0] = c.from;
        if (g[1] > c.from && g[1] < c.to) g[1] = c.to;
      }
    }
    gaps.sort((p, q) => p[0] - q[0]);
    const free = [0, ...gaps.map((g) => g[1])].map((from, i) => [from, gaps[i]?.[0] ?? line.total]).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
    let merged = gaps.reduce<[number, number][]>((list, g) => {
      const last = list[list.length - 1];
      if (last && this.scrap(road, last[1], g[0])) last[1] = Math.max(last[1], g[1]);
      else list.push([...g]);
      return list;
    }, []);
    const [first, last] = [merged[0], merged[merged.length - 1]];
    if (!line.closed) {
      if (this.scrap(road, 0, first[0])) first[0] = -Infinity;
      if (this.scrap(road, last[1], line.total)) last[1] = Infinity;
    }
    // Rather a short piece than no road at all.
    if (!line.closed && merged.length === 1 && merged[0][0] === -Infinity && merged[0][1] === Infinity && !road.cuts.length && free[1] - free[0] >= REST) {
      merged = [...(free[0] > 0 ? [[-Infinity, free[0]] as [number, number]] : []), ...(free[1] < line.total ? [[free[1], Infinity] as [number, number]] : [])];
    }
    for (const [from, to] of merged) road.cuts.push({ from, to, join: { from: 0, to: 0, tight: true } });
  }

  /** What is left between two places is too short to stand alone. */
  private scrap(road: Road, a: number, b: number): boolean {
    return b - a < SCRAP && !road.cuts.some((c) => !c.join.tight && c.to > a && c.from < b);
  }

  /** Narrower pavements where another road runs close by. */
  private narrow(road: Road): void {
    const { line, size } = road;
    if (size.side <= size.half) return;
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
    if (!any) return;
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
    road.room = simplify(all, fixed, MAX_JOINS);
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
    for (const j of list) this.measure(j);
    list = this.separate(list);
    // Of roads as wide as each other those come first that are joined to all they meet.
    const loose = (r: Road): number => [...this.lost].filter((m) => m.passes.some((p) => p.road === r && (p.first || p.last))).length;
    const order = this.roads.map((r) => ({ r, n: loose(r) })).sort((a, b) => b.r.size.half - a.r.size.half || a.n - b.n || a.r.index - b.r.index).map((o) => o.r);
    const rank = new Map(order.map((r, i) => [r, i]));
    for (let again = true, round = 0; again; round++) {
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
    for (const road of this.roads) this.narrow(road);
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
            if (to - from >= total) return { ...join, from: 0, to: round(total) };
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
function simplify(list: readonly [number, number, number][], fixed: ReadonlySet<number>, most: number): [number, number, number][] {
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
    if (keep.size <= most || slack > 1e3) return [...keep].sort((a, b) => a - b).slice(0, most).map((i) => list[i]);
  }
}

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
  const t = along(q, x, z) / q.length;
  return hypot2(x - q.a[0] - (q.b[0] - q.a[0]) * t, z - q.a[1] - (q.b[1] - q.a[1]) * t);
}

/** The carriageway of a piece lies over this place, or with `wide` also its pavements. */
function covers(q: Piece, x: number, z: number, y: number, wide = true): boolean {
  const t = ((x - q.a[0]) * (q.b[0] - q.a[0]) + (z - q.a[1]) * (q.b[1] - q.a[1])) / (q.length * q.length);
  if (t < -0.02 || t > 1.02 || Math.abs(q.ya + (q.yb - q.ya) * t - y) > APART) return false;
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

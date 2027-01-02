// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Finds out where roads meet and how far each of them gives way to the junction. The result is stored in
// the shapes (`joins`, `stretch`), so that every road can still be built alone. Only the safe maths of
// the core is used, as all players of a game have to get the same roads.

import { atan2Deg, cosDeg, hypot2, sinDeg } from "../core/dmath.ts";
import { resolveParams } from "../core/params.ts";
import { fillLoop } from "../core/road-mesh.ts";
import { endStyle, roadLine, roadSize } from "../core/road-kit.ts";
import type { RoadSize } from "../core/road-kit.ts";
import { cornerBetween, gapsOf, laneOffsets, mouthPoint, turnRadius } from "../core/road.ts";
import type { Flat, Mouth, RoadLine } from "../core/road.ts";
import { MAX_ARMS, validateShape } from "../core/shape.ts";
import type { LineJoin, LineShape, Params, Placement, RoadArm, Shape, Terrain } from "../core/types.ts";
import type { PreparedKit } from "../core/validate.ts";

/** A road for solveRoads(). */
export type RoadInput = { kit: PreparedKit; params?: Params; shape: Shape };
type Joined = Pick<LineShape, "joins" | "stretch">;

/** An end this much beside the other road still joins it. */
export const JOIN_MARGIN = 0.25;
const CELL = 16;
/** Steps of work before it gives up, so that no file can stall a program. */
const MAX_WORK = 4_000_000;
/** As many as a shape may have openings. */
const MAX_JOINS = 64;
const MAX_CUT = 40;
const MAX_STRETCH = 15;
const MAX_NODE = 30;
/** Roads this much above each other have nothing to do with each other. */
const APART = 1;
const LEVELS = [1, 0.75, 0.5, 0.3, 0.1];
/** Kept free between two junctions. */
const BETWEEN = 0.3;
/** Roads may overlap this much before one gives way. */
const OVERLAP = 0.1;

interface Road {
  index: number;
  line: RoadLine;
  size: RoadSize;
  /** Parts of the road that belong to junctions, from..to, not wrapped. */
  cuts: { from: number; to: number; join: LineJoin }[];
  stretch: [number, number];
  /** Radius of the turning places at its start and end, 0 without one. */
  places: [number, number];
}

/** One road at a junction, between two places along it. */
interface Pass {
  road: Road;
  lo: number;
  hi: number;
  /** The road ends here instead of going on. */
  first: boolean;
  last: boolean;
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
}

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
  private readonly roads: Road[];
  private readonly cells = new Map<string, Piece[]>();
  private readonly pieces: Piece[] = [];

  constructor(roads: Road[]) {
    this.roads = roads;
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
    return this.work <= MAX_WORK;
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
      if (out.length < 4000) out.push({ passes: [this.pass(p.road, sp, q.road.size, slant), this.pass(q.road, sq, p.road.size, slant)], arms: [], least: [], most: [] });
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
  private unite(a: Junction, b: Junction, reach: (p: Pass, q: Pass) => number): Junction {
    const passes = a.passes.map((p) => ({ ...p }));
    for (const q of b.passes) {
      const p = passes.find((x, i) => x.road === q.road && this.between(x, q)! <= (i < a.passes.length ? reach(a.passes[i], q) : 0));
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
    return { passes, arms: [], least: [], most: [] };
  }

  private place(arm: Arm, cut: number): Mouth {
    const { line, size } = arm.pass.road;
    return line.mouth(arm.s + arm.way * cut, arm.way, size.half, size.left, size.right);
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
      const m = this.place(a, far);
      return [a, atan2Deg(m.z - z, m.x - x)];
    }));
    j.arms = arms.sort((a, b) => turn.get(a)! - turn.get(b)!);
  }

  /** How far every road has to be cut off for this part of the wanted radius, or null if there is no way. */
  private cuts(j: Junction, level: number, start?: readonly number[]): number[] | null {
    const { arms } = j;
    if (arms.length < 2 || arms.length > MAX_ARMS) return null;
    const cuts = start ? [...start] : arms.map(() => 0.05);
    for (let round = 0; round < 250; round++) {
      if (!this.charge(arms.length * 12)) return null;
      // Never in the middle of a tight corner.
      arms.forEach((a, i) => (cuts[i] = Math.abs(a.pass.road.line.clear(a.s + a.way * cuts[i], a.way) - a.s)));
      if (Math.max(...cuts) > MAX_CUT) return null;
      const mouths = arms.map((a, i) => this.place(a, cuts[i]));
      const gaps = gapsOf(mouths, (x, z) => atan2Deg(z, x));
      const more = cuts.map(() => 0);
      mouths.forEach((m, i) => {
        const next = (i + 1) % arms.length;
        const { lack } = cornerBetween(m, mouths[next], gaps[i], undefined, level, false);
        more[i] = Math.max(more[i], lack[0]);
        more[next] = Math.max(more[next], lack[1]);
      });
      if (Math.max(...more) < 1e-6) return this.sound(mouths, gaps) ? cuts : null;
      // In bends the direction changes on the way, so never far at once.
      more.forEach((v, i) => (cuts[i] += v > 0 ? Math.min(2, Math.max(0.02, v)) : 0));
    }
    return null;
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
    mouths.forEach((m, i) => {
      const { edge } = cornerBetween(m, mouths[(i + 1) % mouths.length], gaps[i]);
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

  private solve(j: Junction): boolean {
    this.setArms(j);
    const least = this.cuts(j, LEVELS[LEVELS.length - 1]);
    if (!least) return false;
    j.least = least;
    j.most = this.cuts(j, 1, least) ?? least;
    return true;
  }

  /** The road that gives way first: the narrowest, of those one that only ends here, of those the last. */
  private weakest(passes: readonly Pass[]): Pass {
    return [...passes].sort((a, b) => a.road.size.half - b.road.size.half || Number(b.first || b.last) - Number(a.first || a.last) || b.road.index - a.road.index || b.lo - a.lo)[0];
  }

  /** Solve a junction. If that fails, the weakest road is left out, as long as two remain. */
  private settle(j: Junction): Junction | null {
    let now = j;
    for (;;) {
      if (this.solve(now)) return now;
      if (now.passes.length <= 2) return null;
      const out = this.weakest(now.passes);
      now = { passes: now.passes.filter((p) => p !== out), arms: [], least: [], most: [] };
    }
  }

  private junctions(): Junction[] {
    let list = this.meetings();
    // The same place found several times, such as three ends at one point.
    for (let i = 0; i < list.length; i++) {
      for (let k = i + 1; k < list.length; ) {
        const [a, b] = [list[i], list[k]];
        if (!this.charge(meet(a, b) ? 4 : 0.05)) return [];
        if (!meet(a, b)) {
          k++;
          continue;
        }
        const close = (p: Pass, q: Pass): number => ((p.first && q.first) || (p.last && q.last) ? Infinity : a.passes.length === 2 && b.passes.length === 2 && a.passes.every((x) => b.passes.some((y) => y.road === x.road)) ? x2(p.road.size.side) : 1);
        const shared = a.passes.some((p) => b.passes.some((q) => p.road === q.road && this.between(p, q)! <= close(p, q)));
        if (!shared) {
          k++;
          continue;
        }
        list[i] = this.unite(a, b, (p, q) => Math.max(close(p, q), x2(p.road.size.side)));
        list.splice(k, 1);
        k = i + 1;
      }
    }
    list = list.map((j) => this.settle(j)).filter((j) => j !== null);
    // Junctions whose smallest forms do not fit beside each other become one.
    for (let again = true; again; ) {
      again = false;
      search: for (let i = 0; i < list.length; i++) {
        for (let k = i + 1; k < list.length; k++) {
          const [a, b] = [list[i], list[k]];
          if (!this.charge(meet(a, b) ? 4 : 0.05)) return [];
          if (!meet(a, b)) continue;
          const need = (p: Pass, q: Pass): number => {
            // Only the arms that face each other count. Around a closed road it may be either.
            const way = p.road.line.closed ? 0 : q.lo >= p.hi ? 1 : -1;
            const cut = (j: Junction, x: Pass, to: number): number => Math.max(0, ...j.arms.map((m, n) => (m.pass === x && (!to || m.way === to) ? j.least[n] : 0)));
            return cut(a, p, way) + cut(b, q, -way) + BETWEEN;
          };
          const tight = a.passes.some((p) => b.passes.some((q) => p.road === q.road && this.between(p, q)! < need(p, q)));
          if (!tight) continue;
          const both = this.unite(a, b, (p, q) => need(p, q));
          const fits = both.passes.every((p) => p.hi - p.lo <= MAX_NODE);
          const solved = fits ? this.settle(both) : null;
          list.splice(k, 1);
          // If a road had to be left out, one of the two alone may be as good and is smaller.
          if (solved && (solved.passes.length === both.passes.length || this.weight(solved) > Math.max(this.weight(a), this.weight(b)))) list[i] = solved;
          else if (this.weight(b) > this.weight(a)) list[i] = b;
          again = true;
          break search;
        }
      }
    }
    return list;
  }

  private weight(j: Junction): number {
    return j.passes.reduce((sum, p) => sum + p.road.size.half, 0);
  }

  /** Share the room between neighbouring junctions and choose the largest corners that fit. */
  private size(list: readonly Junction[]): void {
    for (const j of list) {
      const room = j.arms.map((arm, i) => {
        const { road } = arm.pass;
        const { closed, total } = road.line;
        let most = closed ? total / 2 : Infinity;
        for (const other of list) {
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

  private store(j: Junction): void {
    const round = (v: number): number => Math.round(v * 10000) / 10000 || 0;
    // First make all roads long enough, as the distances are counted from the new start.
    for (const a of j.arms) {
      const { line } = a.pass.road;
      if (line.closed) continue;
      const over = a.cut + BETWEEN - (a.way > 0 ? line.total - a.s : a.s);
      if (over > 0) a.pass.road.stretch[a.way > 0 ? 1 : 0] = Math.min(MAX_STRETCH, Math.ceil(over * 100) / 100);
    }
    const mouths = j.arms.map((a) => this.place(a, a.cut));
    const arms = mouths.map((m): RoadArm => ({ at: [round(m.x), round(m.y), round(m.z)], dir: [Math.round(m.dx * 100000) / 100000 || 0, Math.round(m.dz * 100000) / 100000 || 0], width: m.half * 2, left: m.left, right: m.right }));
    const rest = [...j.passes];
    while (rest.length > 1) rest.splice(rest.indexOf(this.weakest(rest)), 1);
    for (const p of j.passes) {
      const cut = (way: 1 | -1): number => j.arms.find((a) => a.pass === p && a.way === way)?.cut ?? 0;
      const from = p.first ? -Infinity : p.lo - cut(-1);
      const to = p.last ? Infinity : p.hi + cut(1);
      p.road.cuts.push({ from, to, join: { from: 0, to: 0, ...(p === rest[0] ? { arms } : {}) } });
    }
  }

  // --- roads that lie on each other ------------------------------------------------------------

  /** The weaker road stops where it would run over another one. */
  private overlaps(list: readonly Junction[]): void {
    const rank = (r: Road): number => -r.size.half * 1e5 + r.index;
    const areas = list.map((j) => {
      const mouths = j.arms.map((a) => this.place(a, a.cut));
      const gaps = gapsOf(mouths, (x, z) => atan2Deg(z, x));
      const loop = mouths.flatMap((m, i) => [mouthPoint(m, -m.half - m.left), ...cornerBetween(m, mouths[(i + 1) % mouths.length], gaps[i]).edge.outer]);
      const xs = loop.map((p) => p[0]);
      const zs = loop.map((p) => p[1]);
      return { j, loop, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], y: mouths[0].y };
    });
    const widest = Math.max(0, ...this.roads.map((r) => r.size.side));
    for (const road of this.roads) {
      const { line, size } = road;
      const own = road.cuts.slice();
      const others = areas.filter((a) => !a.j.passes.some((p) => p.road === road));
      const taken = (r: Road, s: number): boolean => r.cuts.some((c) => c.join.tight !== true && [0, ...(r.line.closed ? [r.line.total, -r.line.total] : [])].some((k) => s + k > c.from - 1e-6 && s + k < c.to + 1e-6));
      const n = Math.max(1, Math.ceil(line.total / 0.5));
      const across = Math.max(2, Math.ceil((size.half * 2 + size.left + size.right) / 0.75));
      let open: number | null = null;
      const close = (to: number): void => {
        if (open !== null) road.cuts.push({ from: open <= 0 ? -Infinity : open, to, join: { from: 0, to: 0, tight: true } });
        open = null;
      };
      for (let i = 0; i <= n; i++) {
        const s = (line.total * i) / n;
        let hit = false;
        if (!own.some((c) => [0, ...(line.closed ? [line.total, -line.total] : [])].some((k) => s + k >= c.from && s + k <= c.to))) {
          const m = line.section(s);
          if (!this.charge(4 + others.length)) return;
          const around = [...this.near(m.x, m.z, size.side + widest)].filter((q) => q.road !== road && rank(q.road) < rank(road) && distance(m.x, m.z, q) < size.side + q.road.size.side);
          const inside = others.filter((a) => m.x > a.box[0] - size.side && m.x < a.box[2] + size.side && m.z > a.box[1] - size.side && m.z < a.box[3] + size.side && Math.abs(a.y - m.y) <= APART);
          if (around.length + inside.length && !this.charge((around.length + inside.length * 30) * across)) return;
          for (let k = 0; k <= across && !hit && around.length + inside.length > 0; k++) {
            const o = -size.half - size.left + OVERLAP + ((size.half * 2 + size.left + size.right - 2 * OVERLAP) * k) / across;
            const [x, z] = [m.x - m.dz * o, m.z + m.dx * o];
            hit = around.some((q) => covers(q, x, z, m.y) && !taken(q.road, q.at + along(q, x, z))) || inside.some((a) => insideOf(a.loop, x, z));
          }
        }
        if (hit) open ??= i === 0 ? 0 : s - 0.5;
        else close(s);
      }
      close(Infinity);
    }
    for (const road of this.roads) this.turningPlaces(road, areas.filter((a) => !a.j.passes.some((p) => p.road === road)).map((a) => a.loop), widest);
  }

  /** A turning place that would lie on another road is left out. */
  private turningPlaces(road: Road, areas: readonly (readonly Flat[])[], widest: number): void {
    const { line, size } = road;
    for (const i of [0, 1]) {
      const r = road.places[i];
      if (!r || road.cuts.some((c) => (i ? c.to === Infinity : c.from === -Infinity))) continue;
      const m = line.section(i ? line.total : 0);
      const around = [...this.near(m.x, m.z, r + widest)].filter((q) => q.road !== road && distance(m.x, m.z, q) < r + q.road.size.side);
      if (!this.charge(200 + 30 * (around.length + areas.length * 20))) return;
      let hit = false;
      for (let k = 0; k < 90 && !hit; k++) {
        const [x, z] = [m.x + cosDeg(k * 12) * r * (1 - Math.floor(k / 30) / 3), m.z + sinDeg(k * 12) * r * (1 - Math.floor(k / 30) / 3)];
        hit = around.some((q) => covers(q, x, z, m.y) && !q.road.cuts.some((c) => c.join.tight && q.at + along(q, x, z) > c.from && q.at + along(q, x, z) < c.to)) || areas.some((a) => insideOf(a, x, z));
      }
      // Two turning places do not lie on each other either.
      for (const other of this.roads) {
        for (const k of [0, 1]) {
          const r2 = other.places[k];
          if (!r2 || (other === road && k === i) || other.cuts.some((c) => (k ? c.to === Infinity : c.from === -Infinity))) continue;
          const o = other.line.section(k ? other.line.total : 0);
          hit ||= hypot2(o.x - m.x, o.z - m.z) < r + r2 && Math.abs(o.y - m.y) <= APART;
        }
      }
      if (!this.charge(this.roads.length)) return;
      const end = Math.min(0.05, line.total / 4);
      if (hit && line.total > size.half) road.cuts.push({ from: i ? line.total - end : -Infinity, to: i ? Infinity : end, join: { from: 0, to: 0, tight: true } });
    }
  }

  // ---------------------------------------------------------------------------------------------

  run(): Joined[] {
    const list = this.junctions();
    this.size(list);
    for (const j of list) this.store(j);
    this.overlaps(list);
    return this.roads.map((road): Joined => {
      const [a, b] = road.stretch;
      const total = road.line.total + a + b;
      const round = (v: number): number => Math.round(v * 10000) / 10000 || 0;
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
        .slice(0, MAX_JOINS);
      return { ...(a || b ? { stretch: [a, b] } : {}), ...(joins.length ? { joins } : {}) };
    });
  }
}

const x2 = (v: number): number => v * 2;

/** One road goes through both. */
function meet(a: Junction, b: Junction): boolean {
  for (const p of a.passes) for (const q of b.passes) if (p.road === q.road) return true;
  return false;
}

function along(q: Piece, x: number, z: number): number {
  return Math.min(1, Math.max(0, ((x - q.a[0]) * (q.b[0] - q.a[0]) + (z - q.a[1]) * (q.b[1] - q.a[1])) / (q.length * q.length))) * q.length;
}

function distance(x: number, z: number, q: Piece): number {
  const t = along(q, x, z) / q.length;
  return hypot2(x - q.a[0] - (q.b[0] - q.a[0]) * t, z - q.a[1] - (q.b[1] - q.a[1]) * t);
}

/** The road of a piece lies over this place. */
function covers(q: Piece, x: number, z: number, y: number): boolean {
  const t = ((x - q.a[0]) * (q.b[0] - q.a[0]) + (z - q.a[1]) * (q.b[1] - q.a[1])) / (q.length * q.length);
  if (t < -0.02 || t > 1.02 || Math.abs(q.ya + (q.yb - q.ya) * t - y) > APART) return false;
  const o = ((q.b[0] - q.a[0]) * (z - q.a[1]) - (q.b[1] - q.a[1]) * (x - q.a[0])) / q.length;
  return o > -q.road.size.half - q.road.size.left && o < q.road.size.half + q.road.size.right;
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
  if (shape.type !== "line" || !(shape.joins || shape.stretch)) return shape;
  const { joins: _joins, stretch: _stretch, ...rest } = shape;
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
    roads.push({ index, line, size, cuts: [], stretch: [0, 0], places: [place("start"), place("end")] });
  });
  if (!roads.length) return out;
  new Solver(roads).run().forEach((joined, i) => {
    const { index } = roads[i];
    if (joined.joins || joined.stretch) out[index] = { ...(out[index] as LineShape), ...joined };
  });
  return out;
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

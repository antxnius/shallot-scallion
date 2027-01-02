// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Builds the surfaces of a road: cross-sections along the line, and patches in one piece for tight
// corners, ends and junctions. Everything that touches uses the same points, so there are no gaps on
// hills either.

import { MeshData } from "./builder.ts";
import type { Builder } from "./builder.ts";
import { atan2Deg, clamp, hypot2, hypot3, lerp } from "./dmath.ts";
import { mix, random01 } from "./hash.ts";
import { loopArea, refine, triangulate } from "./polygon.ts";
import type { Loop } from "./polygon.ts";
import { KERB, LANE, LINE, cornerBetween, edgesOf, endEdge, endLength, gapsOf, laneOffsets, mouthPoint, pavePieces } from "./road.ts";
import type { Edge, EndStyle, Flat, Mouth, RoadLine, Section, Tight } from "./road.ts";
import type { LineJoin, Vec3 } from "./types.ts";
import { qalong } from "./vec.ts";

export interface RoadLook {
  material: string;
  color: Vec3;
  uv: [number, number];
}

export interface RoadPlan {
  out: Builder;
  node: number;
  key: number;
  line: RoadLine;
  half: number;
  left: number;
  right: number;
  surface: RoadLook & { fringe: number };
  pavement: RoadLook;
  kerb: RoadLook;
  dashes: RoadLook | null;
  start: EndStyle;
  end: EndStyle;
  joins: readonly LineJoin[];
  /** Room for the pavements, see LineShape. */
  room: readonly (readonly [number, number, number])[];
  /** Stretches without a road, open on both sides. */
  gaps: readonly (readonly [number, number])[];
  /** Height of the ground, or null if there is none and the drawn heights count. */
  ground: ((x: number, z: number) => number) | null;
}

/** Heights above the ground. */
const ROAD = 0.04;
const PAVE = 0.15;
const FOOT = -0.15;
/** On even ground sections may be this far apart. */
const LONGEST = 8;
const EVEN = 0.003;
const DASH = 3;
/** Free of dashes at both ends of a stretch. */
const CLEAR = 2;

const UP: Vec3 = [0, 1, 0];

/** A mesh with its own normals. Faces are turned so that they look where their normals do. */
class Sheet {
  readonly mesh = new MeshData();
  readonly normals: number[] = [];
  readonly look: RoadLook;

  constructor(look: RoadLook) {
    this.look = look;
  }

  vertex(x: number, y: number, z: number, n: Vec3, u: number, v: number, alpha = 1): number {
    this.normals.push(n[0], n[1], n[2]);
    return this.mesh.vertex([x, y, z], u / this.look.uv[0], v / this.look.uv[1], this.look.color, alpha);
  }

  face(a: number, b: number, c: number): void {
    const p = this.mesh.positions;
    const [ux, uy, uz] = [p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]];
    const [vx, vy, vz] = [p[c * 3] - p[a * 3], p[c * 3 + 1] - p[a * 3 + 1], p[c * 3 + 2] - p[a * 3 + 2]];
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (hypot3(x, y, z) < 1e-7) return;
    const n = this.normals;
    const sum = (k: number): number => n[a * 3 + k] + n[b * 3 + k] + n[c * 3 + k];
    if (x * sum(0) + y * sum(1) + z * sum(2) >= 0) this.mesh.indices.push(a, b, c);
    else this.mesh.indices.push(a, c, b);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.face(a, b, c);
    this.face(a, c, d);
  }

  /** Between two rows of points, which may have different numbers of them. */
  stitch(a: readonly number[], b: readonly number[]): void {
    let [i, k] = [0, 0];
    while (i < a.length - 1 || k < b.length - 1) {
      if (a.length === b.length && i < a.length - 1) {
        this.quad(a[i], a[i + 1], b[i + 1], b[i]);
        i++;
        k++;
      } else if (k >= b.length - 1 || (i < a.length - 1 && (i + 1) * (b.length - 1) <= (k + 1) * (a.length - 1))) this.face(a[i], a[++i], b[k]);
      else this.face(a[i], b[k + 1], b[k++]);
    }
  }
}

/** A place on the kerb line, the outer edge beside it, and the height of the line if there is no ground. */
interface Rim {
  k: Flat;
  o: Flat;
  y: number;
}

interface Cut {
  a: number;
  b: number;
  /** The road ends openly before (after) the cut. */
  openA: boolean;
  openB: boolean;
  corner?: Tight;
}

class RoadBuilder {
  private readonly p: RoadPlan;
  private readonly top: Sheet;
  private readonly edge: Sheet;
  private readonly fringe: Sheet;
  private readonly pave: Sheet;
  private readonly stone: Sheet;
  private readonly paint: Sheet | null;
  private lastRoom = 0;
  /** No turning place at the start or end, something else is there. */
  private readonly noTurn: [boolean, boolean] = [false, false];
  /** Stretches of the line that are no usual road. */
  readonly busy: [number, number][] = [];

  constructor(plan: RoadPlan) {
    this.p = plan;
    this.top = new Sheet(plan.surface);
    this.edge = new Sheet({ ...plan.surface, color: plan.surface.color.map((v) => v * 0.8) as Vec3 });
    this.fringe = new Sheet(plan.surface);
    this.pave = new Sheet(plan.pavement);
    this.stone = new Sheet(plan.kerb);
    this.paint = plan.dashes ? new Sheet(plan.dashes) : null;
  }

  // --- ground ----------------------------------------------------------------------------------

  private height(x: number, z: number, y: number): number {
    return this.p.ground ? this.p.ground(x, z) : y;
  }

  /** From the ground itself: computed from the triangles, a seam between two roads would be seen as a line. */
  private normal(x: number, z: number): Vec3 {
    const g = this.p.ground;
    if (!g) return UP;
    const dx = (g(x - 0.25, z) - g(x + 0.25, z)) * 2;
    const dz = (g(x, z - 0.25) - g(x, z + 0.25)) * 2;
    if (dx === 0 && dz === 0) return UP;
    const l = hypot3(dx, 1, dz);
    return [dx / l, 1 / l, dz / l];
  }

  private flat(sheet: Sheet, at: Flat, y: number, lift: number, alpha = 1, u = at[0], v = at[1]): number {
    return sheet.vertex(at[0], this.height(at[0], at[1], y) + lift, at[1], this.normal(at[0], at[1]), u, v, alpha);
  }

  // --- edges -----------------------------------------------------------------------------------

  /** Upright face along a row of places. */
  private wall(sheet: Sheet, rims: readonly { at: Flat; y: number; top: number; n: Vec3 }[], low: number): void {
    let along = 0;
    let last: [number, number] | null = null;
    rims.forEach((r, i) => {
      if (i) along += hypot2(r.at[0] - rims[i - 1].at[0], r.at[1] - rims[i - 1].at[1]);
      const h = this.height(r.at[0], r.at[1], r.y);
      const now: [number, number] = [sheet.vertex(r.at[0], h + r.top, r.at[1], r.n, r.top, along), sheet.vertex(r.at[0], h + low, r.at[1], r.n, low, along)];
      if (last) sheet.quad(last[0], now[0], now[1], last[1]);
      last = now;
    });
  }

  /** Across a row of places, half of each of its two neighbours; `side` is 1 if that is to the right. */
  private across(row: readonly Flat[], side: 1 | -1, ends: readonly [Flat, Flat]): Flat[] {
    const n = row.length;
    const step = (i: number, by: 1 | -1): Flat | null => {
      for (let k = i + by; k >= 0 && k < n; k += by) {
        const [x, z] = [(row[k][0] - row[i][0]) * by, (row[k][1] - row[i][1]) * by];
        const l = hypot2(x, z);
        if (l > 1e-3) return [x / l, z / l];
      }
      return null;
    };
    return row.map((_, i) => {
      if (i === 0 || i === n - 1) return ends[i === 0 ? 0 : 1];
      const [a, b] = [step(i, -1), step(i, 1)];
      const [x, z] = [(a?.[0] ?? 0) + (b?.[0] ?? 0), (a?.[1] ?? 0) + (b?.[1] ?? 0)];
      const l = hypot2(x, z);
      return l > 1e-3 ? [(-z / l) * side, (x / l) * side] : ends[0];
    });
  }

  /** Away from the carriageway at every place; `side` is 1 if that is to the right of the row. */
  private outward(rims: readonly Rim[], side: 1 | -1, ends?: readonly [Flat, Flat]): Flat[] {
    if (ends) return this.across(rims.map((r) => r.k), side, ends);
    return rims.map((r, i) => {
      const w = hypot2(r.o[0] - r.k[0], r.o[1] - r.k[1]);
      if (w > 0.05) return [(r.o[0] - r.k[0]) / w, (r.o[1] - r.k[1]) / w];
      let [x, z] = [0, 0];
      for (let reach = 1; reach < rims.length && hypot2(x, z) < 1e-4; reach++) {
        const [a, b] = [rims[Math.max(0, i - reach)].k, rims[Math.min(rims.length - 1, i + reach)].k];
        [x, z] = [b[0] - a[0], b[1] - a[1]];
      }
      const l = hypot2(x, z) || 1;
      return [(-z / l) * side, (x / l) * side];
    });
  }

  /**
   * Distances along both rows for the picture of the slabs. At the ends they fit the road; from there
   * they run to the middle, where the two halves meet like slabs cut to fit.
   */
  private lengths(rims: readonly Rim[], half: number): { kerb: number[]; outer: number[] } {
    const out = { kerb: [0], outer: [0] };
    for (let i = 1; i < rims.length; i++) {
      const [a, b] = [rims[i - 1], rims[i]];
      const [kx, kz, ox, oz] = [b.k[0] - a.k[0], b.k[1] - a.k[1], b.o[0] - a.o[0], b.o[1] - a.o[1]];
      let [k, o] = [hypot2(kx, kz), hypot2(ox, oz)];
      // In a bend the joints point to its middle, on straight pieces every slab keeps its size.
      if (kx * ox + kz * oz < 0.9999 * k * o) k = o = (k + o) / 2;
      out.kerb.push(out.kerb[i - 1] + k);
      out.outer.push(out.outer[i - 1] + o);
    }
    for (const row of [out.kerb, out.outer]) {
      const [total, middle] = [row[row.length - 1], row[half]];
      for (let i = half; i < row.length; i++) row[i] = total - row[i];
      row.push(middle);
    }
    return out;
  }

  /** Everything beside the carriageway along a row of places: pavement with kerb, or the bare edge. `ends` are the directions away from it at both ends of a corner. With `round` it is the end of a road, a bend all the way. */
  private side(rims: readonly Rim[], side: 1 | -1, ends?: readonly [Flat, Flat], round = false): void {
    const { fringe } = this.p.surface;
    const out = this.outward(rims, side, ends);
    const widths = rims.map((r) => hypot2(r.o[0] - r.k[0], r.o[1] - r.k[1]));
    const most = Math.max(...widths);
    if (most < 0.05) {
      if (fringe > 0) this.soft(rims, out, fringe);
      else this.wall(this.edge, rims.map((r, i) => ({ at: r.k, y: r.y, top: ROAD, n: [out[i][0], 0, out[i][1]] })), -0.12);
      return;
    }
    const tops = widths.map((w) => ROAD + (PAVE - ROAD) * Math.min(1, w / 0.3));
    this.wall(this.stone, rims.map((r, i) => ({ at: r.k, y: r.y, top: tops[i], n: [-out[i][0], 0, -out[i][1]] })), ROAD - 0.03);
    const far = ends ? this.across(rims.map((r) => r.o), side, ends) : out;
    this.wall(this.stone, rims.map((r, i) => ({ at: r.o, y: r.y, top: tops[i], n: [far[i][0], 0, far[i][1]] })), FOOT);
    const pieces = pavePieces(most);
    const step = rims.map((r, i) => (i ? (hypot2(r.k[0] - rims[i - 1].k[0], r.k[1] - rims[i - 1].k[1]) + hypot2(r.o[0] - rims[i - 1].o[0], r.o[1] - rims[i - 1].o[1])) / 2 : 0));
    const total = step.reduce((a, b) => a + b, 0);
    // The seam lies in the middle of the bend itself, not of the straight pieces beside it.
    const bent = rims.map((r, i) => (i ? step[i] + 100 * Math.abs(hypot2(r.k[0] - rims[i - 1].k[0], r.k[1] - rims[i - 1].k[1]) - hypot2(r.o[0] - rims[i - 1].o[0], r.o[1] - rims[i - 1].o[1])) : 0));
    const middle = bent.reduce((a, b) => a + b, 0) / 2;
    let half = 0;
    if (ends && !round && rims.length > 2) for (let sum = 0; sum < middle - 1e-6; ) sum += bent[++half];
    const corner = half ? this.lengths(rims, half) : null;
    // A whole number of slabs, so that they also fit where the next piece begins.
    const tile = this.p.pavement.uv[1];
    const scale = (!ends || round) && total > tile ? (Math.round(total / tile) * tile) / total : 1;
    let along = 0;
    let last: { stone: number[]; pave: number[] } | null = null;
    rims.forEach((r, i) => {
      along += step[i] * scale;
      const w = widths[i];
      // Seen straight across, also where a row runs at an angle.
      const wide = ends ? Math.min(w, Math.abs((r.o[0] - r.k[0]) * out[i][0] + (r.o[1] - r.k[1]) * out[i][1])) : w;
      const at = (d: number): Flat => (w > 0 ? [lerp(r.k[0], r.o[0], d / w), lerp(r.k[1], r.o[1], d / w)] : r.k);
      const kerb = Math.min(KERB, w);
      // The first and last row have to fit the road they meet.
      const n = (i === 0 || i === rims.length - 1) && w > 0.05 ? pavePieces(w) : pieces;
      const row = (from: number, to: number): { stone: number[]; pave: number[] } => {
        const put = (sheet: Sheet, d: number): number => this.flat(sheet, at(d), r.y, tops[i], 1, w > 0 ? (d / w) * wide : 0, w > 0 ? lerp(from, to, d / w) : from);
        return { stone: [0, kerb].map((d) => put(this.stone, d)), pave: Array.from({ length: n + 1 }, (_, k) => put(this.pave, lerp(kerb, w, k / n))) };
      };
      const m = rims.length;
      const now = corner ? row(corner.kerb[i === half ? m : i], corner.outer[i === half ? m : i]) : row(along, along);
      if (last) {
        this.stone.stitch(last.stone, now.stone);
        this.pave.stitch(last.pave, now.pave);
      }
      last = corner && i === half ? row(corner.kerb[i], corner.outer[i]) : now;
    });
    this.solid(rims, widths);
  }

  /** Earth that runs out into the grass. */
  private soft(rims: readonly Rim[], out: readonly Flat[], width: number): void {
    let last: number[] | null = null;
    rims.forEach((r, i) => {
      const w = width * (0.55 + 0.9 * random01(mix(mix(0x726f, Math.round(r.k[0] * 8)), Math.round(r.k[1] * 8)), 1));
      const far: Flat = [r.k[0] + out[i][0] * w, r.k[1] + out[i][1] * w];
      const now = [this.flat(this.fringe, r.k, r.y, ROAD), this.flat(this.fringe, far, r.y, 0.02, 0)];
      if (last) this.fringe.stitch(last, now);
      last = now;
    });
  }

  /** Boxes to walk on, or feet would sink into the pavement. */
  private solid(rims: readonly Rim[], widths: readonly number[]): void {
    const { out, node } = this.p;
    const middle = (i: number): Vec3 => {
      const [x, z] = [(rims[i].k[0] + rims[i].o[0]) / 2, (rims[i].k[1] + rims[i].o[1]) / 2];
      return [x, this.height(x, z, rims[i].y), z];
    };
    let from = 0;
    for (let i = 1; i < rims.length; i++) {
      const [a, b] = [middle(from), middle(i)];
      const l = hypot2(b[0] - a[0], b[2] - a[2]);
      const next = i + 1 < rims.length ? middle(i + 1) : null;
      if (next) {
        const m = hypot2(next[0] - b[0], next[2] - b[2]);
        const straight = l < 0.01 || m < 0.01 || ((b[0] - a[0]) * (next[0] - b[0]) + (b[2] - a[2]) * (next[2] - b[2])) / (l * m) > 0.995;
        if (straight && l + m <= 4) continue;
      }
      const w = (widths[from] + widths[i]) / 2;
      if (l > 0.05 && w > 0.3) {
        const center: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        out.box(center, qalong(b[0] - a[0], b[1] - a[1], b[2] - a[2]), [0, FOOT, 0], [l, PAVE - FOOT, w], true, node);
      }
      from = i;
    }
  }

  /** The face of a road that simply ends. `way` is 1 at its end and -1 at its start. */
  private close(m: Mouth): void {
    const { fringe } = this.p.surface;
    const n: Vec3 = [-m.dx, 0, -m.dz];
    const lanes = laneOffsets(m.half).map((o) => mouthPoint(m, o));
    if (fringe > 0) this.soft(lanes.map((k) => ({ k, o: k, y: m.y })), lanes.map((): Flat => [-m.dx, -m.dz]), fringe);
    else this.wall(this.edge, lanes.map((at) => ({ at, y: m.y, top: ROAD, n })), -0.12);
    for (const [s, w] of [[1, m.right], [-1, m.left]] as const) {
      if (w <= 0) continue;
      const pieces = pavePieces(w);
      const ends = [0, ...Array.from({ length: pieces + 1 }, (_, i) => lerp(Math.min(KERB, w), w, i / pieces))];
      this.wall(this.stone, ends.map((d) => ({ at: mouthPoint(m, s * (m.half + d)), y: m.y, top: ROAD + (PAVE - ROAD) * Math.min(1, w / 0.3), n })), FOOT);
    }
  }

  // --- pieces ----------------------------------------------------------------------------------

  /** Carriageway and edges between several mouths. */
  private patch(mouths: readonly Mouth[], edges: readonly Edge[], round = false): void {
    const { out, node } = this.p;
    const [x0, z0] = [mouths[0].x, mouths[0].z];
    const loop: Loop = [];
    const put = (p: Flat): void => {
      const last = loop[loop.length - 1];
      const q: [number, number, number] = [p[0] - x0, p[1] - z0, 0];
      if (!last || hypot2(q[0] - last[0], q[1] - last[1]) > 1e-4) loop.push(q);
    };
    const level = (x: number, z: number): number => {
      let [sum, weight] = [0, 0];
      for (const m of mouths) {
        const d = (m.x - x) * (m.x - x) + (m.z - z) * (m.z - z) + 0.01;
        sum += m.y / d;
        weight += 1 / d;
      }
      return sum / weight;
    };
    mouths.forEach((m, i) => {
      for (const o of laneOffsets(m.half)) put(mouthPoint(m, o));
      for (const k of edges[i].kerb.slice(1, -1)) put(k);
    });
    if (loop.length > 1 && hypot2(loop[0][0] - loop[loop.length - 1][0], loop[0][1] - loop[loop.length - 1][1]) <= 1e-4) loop.pop();
    if (!out.charge(node, loop.length * loop.length * 8 + 500)) return;
    const shape = fillLoop(loop);
    let { points, indices } = shape;
    const ground = this.p.ground;
    if (shape.sound && (!ground || !this.isEven(points.map((p): Flat => [p[0] + x0, p[1] + z0])))) {
      const fine = refine(points, indices, LANE * 1.05, Math.max(0, out.room / 4), (n) => out.charge(node, n * 40));
      if (fine) ({ points, indices } = fine);
    }
    if (!out.charge(node, points.length * 20)) return;
    const ids = points.map((p) => {
      const at: Flat = [p[0] + x0, p[1] + z0];
      return this.flat(this.top, at, ground ? 0 : level(at[0], at[1]), ROAD);
    });
    for (let i = 0; i < indices.length; i += 3) this.top.face(ids[indices[i]], ids[indices[i + 1]], ids[indices[i + 2]]);
    edges.forEach((e, i) => {
      const [a, b] = [mouths[i].y, mouths[(i + 1) % mouths.length].y];
      this.side(e.kerb.map((k, j) => ({ k, o: e.outer[j], y: lerp(a, b, j / (e.kerb.length - 1)) })), -1, [[-mouths[i].dz, mouths[i].dx], [mouths[(i + 1) % mouths.length].dz, -mouths[(i + 1) % mouths.length].dx]], round);
    });
  }

  /** All heights lie in one plane that is nearly level between the points. */
  private isEven(places: readonly Flat[]): boolean {
    const g = this.p.ground!;
    let [lo, hi] = [Infinity, -Infinity];
    let [x, z] = [0, 0];
    for (const p of places) {
      const h = g(p[0], p[1]);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      x += p[0] / places.length;
      z += p[1] / places.length;
    }
    const h = g(x, z);
    return Math.max(hi, h) - Math.min(lo, h) < EVEN;
  }

  /** Pavements at a place along the road, narrower where another road is close. */
  private widths(at: number): [number, number] {
    const { room, left, right, line } = this.p;
    if (!room.length) return [left, right];
    const s = line.wrap(at);
    let i = this.lastRoom < room.length && room[this.lastRoom][0] <= s ? this.lastRoom : 0;
    while (i + 1 < room.length && room[i + 1][0] <= s) i++;
    this.lastRoom = i;
    const [a, b] = [room[i], room[Math.min(i + 1, room.length - 1)]];
    const u = b[0] > a[0] ? clamp((s - a[0]) / (b[0] - a[0]), 0, 1) : 0;
    return [Math.min(left, lerp(a[1], b[1], u)), Math.min(right, lerp(a[2], b[2], u))];
  }

  private mouthAt(s: number, way: 1 | -1): Mouth {
    const { line, half } = this.p;
    const [left, right] = this.widths(s);
    return line.mouth(s, way, half, left, right);
  }

  private corner(c: Tight): void {
    const { half } = this.p;
    const [a, b] = [this.mouthAt(c.from, -1), this.mouthAt(c.to, 1)];
    const gaps = gapsOf([a, b], angleOf);
    const radius = (gap: number): number => (gap < 180 ? Math.max(0, c.radius - half) : c.radius > 0 ? c.radius + half : 0);
    this.patch([a, b], [cornerBetween(a, b, gaps[0], radius(gaps[0])).edge, cornerBetween(b, a, gaps[1], radius(gaps[1])).edge]);
  }

  /** Cross-sections from a to b. */
  private stretch(a: number, b: number): void {
    const { line, half, left, right, out, node, ground } = this.p;
    const length = b - a;
    const fringe = this.p.surface.fringe > 0 && (left <= 0 || right <= 0);
    const fixed = [a];
    const dashes: [number, number][] = [];
    if (this.paint && half > LINE * 2 && length >= DASH + 1) {
      // On a short piece a single dash in the middle.
      const clear = Math.min(CLEAR, (length - DASH) / 2);
      const n = Math.max(1, Math.min(Math.round((length - 2 * clear + DASH) / (2 * DASH)), Math.floor((length - 2 * clear + 2) / (DASH + 2))));
      const gap = n > 1 ? (length - 2 * clear - n * DASH) / (n - 1) : 0;
      for (let i = 0; i < n; i++) {
        const s = n > 1 ? a + clear + i * (DASH + gap) : a + (length - DASH) / 2;
        dashes.push([s, s + DASH]);
        fixed.push(s, s + DASH);
      }
    }
    const { at } = line.curve;
    for (const turn of line.closed ? [0, line.total] : [0]) for (const s of [...at, ...this.p.room.map((r) => r[0])]) if (s + turn > a + 0.005 && s + turn < b - 0.005) fixed.push(s + turn);
    fixed.push(b);
    fixed.sort((p, q) => p - q);
    const lanes = laneOffsets(half);
    const each = lanes.length + 20;
    if (!out.charge(node, (length + fixed.length) * (each + (fixed.length > 500 ? 20 : 0)))) return;
    if (Math.max(fixed.length, ground ? length / LONGEST : 0) * lanes.length > out.room) {
      out.warn("limit-vertices", node, () => `more than ${out.limits.maxVertices} surface vertices`);
      return;
    }

    type Station = Section & { s: number; h: number[] };
    const heights = (p: Section): number[] => [-half - left, 0, half + right].map((o) => this.height(p.x - p.dz * o, p.z + p.dx * o, p.y));
    const station = (s: number): Station => {
      const p = line.section(s);
      return { ...p, s, h: heights(p) };
    };
    const rows: Station[] = [station(a)];
    for (let i = 1; i < fixed.length; i++) {
      const [from, to] = [fixed[i - 1], fixed[i]];
      if (to - from < 1e-4) continue;
      const n = Math.max(1, Math.ceil(to - from - 1e-6));
      const steps = Array.from({ length: n }, (_, k) => station(k === n - 1 ? to : from + ((to - from) * (k + 1)) / n));
      // Leave out what lies straight between its neighbours.
      let first = rows[rows.length - 1];
      for (let k = 0; k < n; ) {
        let next = k;
        while (!fringe && next + 1 < n && steps[next + 1].s - first.s <= LONGEST) {
          const end = steps[next + 1];
          const even = steps.slice(k, next + 1).every((m) => m.h.every((h, j) => Math.abs(h - lerp(first.h[j], end.h[j], (m.s - first.s) / (end.s - first.s))) < EVEN));
          if (!even) break;
          next++;
        }
        first = steps[next];
        rows.push(first);
        k = next + 1;
      }
    }

    const place = (p: Section, o: number): Flat => [p.x - p.dz * o, p.z + p.dx * o];
    const middle = lanes.findIndex((o) => o > 0) - 1;
    const row = (sheet: Sheet, p: Station, offsets: readonly number[]): number[] => offsets.map((o) => this.flat(sheet, place(p, o), p.y, ROAD));
    let last = row(this.top, rows[0], lanes);
    let dash = 0;
    for (let i = 1; i < rows.length; i++) {
      const now = row(this.top, rows[i], lanes);
      const m = (rows[i - 1].s + rows[i].s) / 2;
      while (dash < dashes.length && dashes[dash][1] < m) dash++;
      const painted = dash < dashes.length && dashes[dash][0] < m;
      for (let k = 0; k + 1 < lanes.length; k++) if (!painted || k !== middle) this.top.quad(last[k], last[k + 1], now[k + 1], now[k]);
      if (painted && this.paint) this.paint.stitch(row(this.paint, rows[i - 1], [-LINE, LINE]), row(this.paint, rows[i], [-LINE, LINE]));
      last = now;
    }
    for (const side of [1, -1] as const) this.side(rows.map((p) => ({ k: place(p, side * half), o: place(p, side * (half + this.widths(p.s)[side > 0 ? 1 : 0])), y: p.y })), side);
  }

  /** One stretch between two cuts, with its ends. */
  private run(from: number, to: number, start: EndStyle | null, end: EndStyle | null): void {
    const { half, left, right } = this.p;
    let [a, b] = [start, end];
    const wide = Math.max(left, right);
    const turns = (a === "turn" ? 1 : 0) + (b === "turn" ? 1 : 0);
    if (a === "turn" && this.noTurn[0]) a = "round";
    if (b === "turn" && this.noTurn[1]) b = "round";
    const size = (s: EndStyle | null): number => (s ? endLength(s, half, wide) : 0);
    const room = to - from - 0.3;
    // Too short for a turning place: a round end, and then a straight one.
    for (const less of ["round", "straight"] as const) {
      if (size(a) + size(b) <= room) break;
      if (a && size(a) > size(less)) a = less;
      if (size(a) + size(b) > room && b && size(b) > size(less)) b = less;
    }
    const inside = this.corners(from, to);
    const clear = (s: number, way: 1 | -1): number => (way > 0 ? inside : [...inside].reverse()).reduce((v, c) => (v > c.from - 0.02 && v < c.to + 0.02 ? (way > 0 ? c.to + 0.02 : c.from - 0.02) : v), s);
    // Only a round end moves on behind a corner. Without one the corner at the very edge belongs to the road.
    const [s0, s1] = [size(a) > 0 ? clear(from + size(a), 1) : from, size(b) > 0 ? clear(to - size(b), -1) : to];
    const [u, v] = s1 > s0 + 0.05 ? [s0, s1] : [from, to];
    if (s1 <= s0 + 0.05) [a, b] = [a && "straight", b && "straight"];
    for (const [style, s, way] of [[a, u, 1], [b, v, -1]] as const) {
      if (!style) continue;
      const m = this.mouthAt(s, way);
      if (style === "straight") this.close(m);
      else this.patch([m], [endEdge(m, style)], true);
      if (style !== "straight") this.busy.push(way > 0 ? [from, u] : [v, to]);
    }
    if (turns > (a === "turn" ? 1 : 0) + (b === "turn" ? 1 : 0)) this.p.out.warn("road-turn", this.p.node, () => "there is no room for the turning place");
    // Tight corners that lie in between.
    let at = u;
    for (const c of this.corners(u, v)) {
      if (c.from > at + 1e-6) this.stretch(at, c.from);
      this.corner(c);
      at = c.to;
    }
    if (v > at + 1e-6) this.stretch(at, v);
  }

  /** Tight corners completely inside a..b. On a closed line b may lie behind its end. */
  private corners(a: number, b: number): Tight[] {
    const { line } = this.p;
    return (line.closed ? [0, line.total] : [0]).flatMap((k) => line.corners.map((c) => ({ ...c, from: c.from + k, to: c.to + k }))).filter((c) => c.from >= a - 1e-6 && c.to <= b + 1e-6);
  }

  build(): void {
    const { line, joins, gaps: free, out, node } = this.p;
    const { total, closed } = line;
    let cuts: Cut[] = free.filter(([a, b]) => b > a).map(([a, b]) => ({ a, b, openA: true, openB: true }));
    for (const j of joins) {
      if (j.tight && !(Math.abs(j.to - j.from) > 1e-3)) {
        // Nothing is left out, this only carries a message.
        if (!closed && j.from >= total - 1e-3) this.noTurn[1] = true;
        else if (!closed && j.from > 0) this.noTurn[0] = true;
        else out.warn("road-many", node, () => "too many roads meet around here, not all of them could be joined");
        continue;
      }
      const a = closed ? line.wrap(j.from) : clamp(j.from, 0, total);
      let b = closed ? line.wrap(j.to) : clamp(j.to, 0, total);
      // All the way round nothing of it is left.
      if (closed && (b < a || j.to - j.from >= total - 1e-3)) b += total;
      if (b >= a) cuts.push({ a, b, openA: j.tight === true, openB: j.tight === true });
      if (j.tight) out.warn("road-tight", node, () => "two roads meet at too sharp an angle or too close to each other, this one gives way");
      if (!j.arms || j.arms.length < 2) continue;
      const mouths = j.arms.map((m): Mouth => {
        const l = hypot2(m.dir[0], m.dir[1]);
        return { x: m.at[0], y: m.at[1], z: m.at[2], dx: m.dir[0] / l, dz: m.dir[1] / l, half: m.width / 2, left: m.left, right: m.right, inLeft: m.inLeft, inRight: m.inRight, bay: m.bay, bayHalf: (m.bayWidth ?? m.width) / 2 };
      });
      // Corners are made of steps of a fixed length, so work grows with the distance.
      if (!out.charge(node, mouths.reduce((sum, m) => sum + [m, ...[m.inLeft, m.inRight, m.bay].flatMap((l) => (l ?? []).map(([x, z]) => ({ x, z })))].reduce((v, p) => v + hypot2(p.x - m.x, p.z - m.z), 0) + hypot2(m.x - mouths[0].x, m.z - mouths[0].z), 0) * 40)) return;
      const gaps = gapsOf(mouths, angleOf);
      this.patch(mouths, edgesOf(mouths, gaps));
    }
    cuts.sort((p, q) => p.a - q.a || p.b - q.b);
    cuts = cuts.reduce<Cut[]>((list, c) => {
      const last = list[list.length - 1];
      if (last && c.a <= last.b + 0.02) {
        if (c.b > last.b) Object.assign(last, { b: c.b, openB: c.openB });
      } else list.push({ ...c });
      return list;
    }, []);
    // The last one may reach over the start into the first one.
    const tail = cuts[cuts.length - 1];
    while (closed && cuts.length > 1 && cuts[0].a + total <= tail.b + 0.02) {
      const first = cuts.shift()!;
      if (first.b + total > tail.b) Object.assign(tail, { b: first.b + total, openB: first.openB });
    }
    for (const c of cuts) this.busy.push([c.a, c.b]);
    // What would grow beside the pavement would stand on the other road.
    const { room, left, right } = this.p;
    room.forEach((r, i) => {
      const next = room[Math.min(i + 1, room.length - 1)];
      if (Math.min(r[1], next[1]) < left - 0.005 || Math.min(r[2], next[2]) < right - 0.005) this.busy.push([i ? r[0] : 0, i < room.length - 1 ? next[0] : total]);
    });
    const covered = (c: Tight): boolean => cuts.some((j) => [0, total, -total].some((k) => c.first + k >= j.a - 0.05 && c.last + k <= j.b + 0.05));
    if (line.corners.some((c) => c.crowded && !covered(c))) out.warn("sharp-corner", node, () => "there is not enough room for a corner, the road folds there");
    if (!cuts.length) {
      if (!closed) this.run(0, total, this.p.start, this.p.end);
      else {
        // Begin at a tight corner, so that none of them lies across the start.
        const first = line.corners[0]?.from ?? 0;
        this.run(first, first + total, null, null);
      }
    } else {
      cuts.forEach((c, i) => {
        const next = cuts[i + 1] ?? (closed ? { ...cuts[0], a: cuts[0].a + total } : null);
        const to = next ? next.a : total;
        if (to - c.b > 0.02) this.run(c.b, to, c.openB ? "straight" : null, next ? (next.openA ? "straight" : null) : this.p.end);
      });
      if (!closed && cuts[0].a > 0.02) this.run(0, cuts[0].a, this.p.start, cuts[0].openA ? "straight" : null);
    }
    for (const s of [this.top, this.paint, this.fringe, this.edge, this.pave, this.stone]) if (s) out.mesh(s.mesh, s.look.material, node, [], s.normals);
  }
}

const angleOf = (x: number, z: number): number => atan2Deg(z, x);

/**
 * Triangles for an outline that keep every point of it. The general method drops points on straight
 * edges; here the neighbour has them too, and on hills a gap would open beside each.
 */
export function fillLoop(loop: Loop): { points: Loop; indices: number[]; sound: boolean } {
  const n = loop.length;
  const kept: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = loop[kept.length ? kept[kept.length - 1] : n - 1];
    const b = loop[i];
    const c = loop[(i + 1) % n];
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const ahead = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
    if (Math.abs(cross) > 1e-6 * (hypot2(c[0] - a[0], c[1] - a[1]) + 1e-3) || ahead <= 0) kept.push(i);
  }
  const flat = triangulate([kept.map((i) => loop[i])], 4000);
  if (kept.length < 3 || flat.crossing || flat.points.length !== kept.length || Math.abs(loopArea(loop)) < 1e-9) return { points: flat.points, indices: flat.indices, sound: false };
  const indices = flat.indices.map((i) => kept[i]);
  // Every outline edge belongs to one triangle. Give back its points, as a fan from the other corner.
  const edges = new Map<number, number>();
  for (let i = 0; i < indices.length; i++) edges.set(indices[i] * n + indices[i - (i % 3) + ((i + 1) % 3)], i);
  const turned = loopArea(loop) < 0;
  kept.forEach((from, k) => {
    const to = kept[(k + 1) % kept.length];
    const between: number[] = [];
    for (let i = (from + 1) % n; i !== to; i = (i + 1) % n) between.push(i);
    if (!between.length) return;
    const [p, q] = turned ? [to, from] : [from, to];
    const list = turned ? between.reverse() : between;
    const at = edges.get(p * n + q);
    if (at === undefined) return;
    const base = at - (at % 3);
    const tip = indices[base + ((at + 2) % 3)];
    const row = [p, ...list, q];
    indices.splice(base, 3, row[0], row[1], tip);
    edges.set(tip * n + p, base + 2);
    for (let i = 1; i + 1 < row.length; i++) indices.push(row[i], row[i + 1], tip);
    edges.set(q * n + tip, indices.length - 2);
  });
  return { points: loop, indices, sound: true };
}

/** Build a road. Returns the stretches of the line where nothing should grow or stand beside it. */
export function buildRoad(plan: RoadPlan): [number, number][] {
  const b = new RoadBuilder(plan);
  b.build();
  return b.busy;
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Builds the surfaces of a road: cross-sections along the line, and patches in one piece for tight
// corners, ends and junctions. Everything that touches uses the same points, so there are no gaps on
// hills either.

import { MeshData } from "./builder.ts";
import type { Builder } from "./builder.ts";
import { atan2Deg, clamp, cosDeg, hypot2, hypot3, lerp, sinDeg, tanDeg } from "./dmath.ts";
import { mix, random01 } from "./hash.ts";
import { loopArea, refine, triangulate } from "./polygon.ts";
import type { Loop, Spend } from "./polygon.ts";
import { KERB, LANE, LINE, VERGE, cornerBetween, edgeAlong, edgesOf, endEdge, endLength, gapsOf, laneOffsets, mouthPoint, pavePieces } from "./road.ts";
import type { Edge, EndStyle, Flat, Lead, Mouth, RoadLine, Section, Tight } from "./road.ts";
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
/** Less than this is no pavement. */
const PAVED = 0.05;
/** The soft edge of earth begins beside a pavement within this many metres. */
const FADE = 0.8;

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

/** Stretch of a road where nothing should grow or stand, or only on one side and further away from its middle than `free`. */
export type Busy = [from: number, to: number, side?: 1 | -1, free?: number];

/** What other nodes of a kit have to know about the finished road. */
export interface BuiltRoad {
  busy: Busy[];
  /** The road itself lies there, as it may come back beside itself. */
  covers(x: number, z: number): boolean;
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
  private full = false;
  /** No turning place at the start or end, something else is there. */
  private readonly noTurn: [boolean, boolean] = [false, false];
  /** Crowded corners that became one soft line, by where they begin. */
  private readonly smoothed = new Set<number>();
  /** Stretches of the line that are no usual road. */
  readonly busy: Busy[] = [];

  constructor(plan: RoadPlan) {
    this.p = plan;
    this.top = new Sheet(plan.surface);
    this.edge = new Sheet({ ...plan.surface, color: plan.surface.color.map((v) => v * 0.8) as Vec3 });
    this.fringe = new Sheet(plan.surface);
    this.pave = new Sheet(plan.pavement);
    this.stone = new Sheet(plan.kerb);
    this.paint = plan.dashes ? new Sheet(plan.dashes) : null;
  }

  /** There is room for this many more vertices. If not, the road ends here: what comes after it would be thrown away. */
  private fits(more: number): boolean {
    const { out, node } = this.p;
    const used = [this.top, this.edge, this.fringe, this.pave, this.stone, this.paint].reduce((sum, s) => sum + (s?.mesh.count ?? 0), 0);
    this.full ||= used + more > out.room;
    if (this.full) out.warn("limit-vertices", node, () => `more than ${out.limits.maxVertices} surface vertices`);
    return !this.full;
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
   * Slabs in a corner. They follow the kerb, and in a usual bend their joints point to its middle. Where
   * there is no room for that, as in a narrow tip or where the width changes, they would be drawn out:
   * there they go straight on from both sides up to a row of kerb stones where they meet. `at` is a place beside row `i`,
   * `second` counts it to what comes from the far side.
   */
  private slabs(rims: readonly Rim[], out: readonly Flat[], widths: readonly number[]): { seam: number; far: number; place: (i: number, at: Flat, second: boolean) => [number, number] } | null {
    const n = rims.length;
    const far = (a: Flat, b: Flat): number => hypot2(a[0] - b[0], a[1] - b[1]);
    const across = (i: number): number => (rims[i].o[0] - rims[i].k[0]) * out[i][0] + (rims[i].o[1] - rims[i].k[1]) * out[i][1];
    const inside = rims.map((r, i) => (i ? far(r.k, rims[i - 1].k) : 0));
    const steps = rims.map((r, i) => (i ? (inside[i] + far(r.o, rims[i - 1].o)) / 2 : 0));
    const slant = (i: number): boolean => widths[i] > 0.3 && across(i) < widths[i] * 0.985;
    const tight = (i: number): boolean => i > 0 && Math.max(widths[i], widths[i - 1]) > 0.3 && steps[i] > 0.02 && (inside[i] > steps[i] * 1.4 || inside[i] < steps[i] * 0.45);
    // Where the pavement runs out to a tip its slabs just go straight on.
    const most = Math.max(...widths);
    const whole = (i: number, beside: number, wide: number): boolean => widths[i] >= wide * 0.98 && !slant(i) && !tight(i) && !tight(beside);
    let [t0, t1] = [0, n - 1];
    if (widths[0] < PAVED) while (t0 < n - 1 && !whole(t0, t0 + 1, widths[n - 1] < PAVED ? most : widths[n - 1])) t0++;
    if (widths[n - 1] < PAVED) while (t1 > t0 && !whole(t1, t1, widths[0] < PAVED ? most : widths[0])) t1--;
    let [a, b] = [t0, t1];
    while (a < t1 && !slant(a + 1) && !tight(a + 1)) a++;
    const one = a === t1;
    if (one && t0 === 0 && t1 === n - 1) return null;
    while (!one && b > a + 1 && !slant(b - 1) && !tight(b)) b--;
    const at = steps.map(((sum) => (v: number) => (sum += v))(0));
    const kerb = inside.map(((sum) => (v: number) => (sum += v))(0));
    let seam = one ? n - 1 : a;
    while (!one && seam < b && kerb[seam] < (kerb[a] + kerb[b]) / 2) seam++;
    const along = (i: number): Flat => {
      const [x, z] = [-out[i][1], out[i][0]];
      const [p, q] = [rims[Math.max(0, i - 1)].k, rims[Math.min(n - 1, i + 1)].k];
      return (q[0] - p[0]) * x + (q[1] - p[1]) * z < 0 ? [-x, -z] : [x, z];
    };
    const ways = new Map([t0, a, b, t1].map((i) => [i, along(i)]));
    const place = (i: number, p: Flat, second: boolean): [number, number] => {
      const from = one ? clamp(i, t0, t1) : second ? clamp(i, b, t1) : clamp(i, t0, a);
      const v = second || (one && t0 > 0) ? at[from] - at[n - 1] : at[from];
      const [x, z] = [p[0] - rims[from].k[0], p[1] - rims[from].k[1]];
      const way = ways.get(from);
      return [x * out[from][0] + z * out[from][1], way ? v + x * way[0] + z * way[1] : v];
    };
    return { seam, far: b, place };
  }

  /** Everything beside the carriageway along a row of places: pavement with kerb, or the bare edge. `ends` are the directions away from it at both ends of a corner. */
  private side(rims: readonly Rim[], side: 1 | -1, ends?: readonly [Flat, Flat]): void {
    const out = this.outward(rims, side, ends);
    const far = ends ? this.across(rims.map((r) => r.o), side, ends) : out;
    const widths = rims.map((r) => hypot2(r.o[0] - r.k[0], r.o[1] - r.k[1]));
    const paved = (i: number): boolean => Math.max(widths[i - 1], widths[i]) >= PAVED;
    for (let from = 0, to = 1; to < rims.length; from = to, to++) {
      const on = paved(to);
      while (to + 1 < rims.length && paved(to + 1) === on) to++;
      const part = <T>(list: readonly T[]): T[] => list.slice(from, to + 1);
      if (on) this.paved(part(rims), part(out), part(far), part(widths), ends !== undefined);
      else this.bare(part(rims), part(out), from > 0, to + 1 < rims.length);
    }
  }

  /** The edge without a pavement. One may begin where it starts or ends. */
  private bare(rims: readonly Rim[], out: readonly Flat[], before: boolean, after: boolean): void {
    const { fringe } = this.p.surface;
    if (fringe > 0) this.soft(rims, out, fringe, before, after);
    else this.wall(this.edge, rims.map((r, i) => ({ at: r.k, y: r.y, top: ROAD, n: [out[i][0], 0, out[i][1]] })), -0.12);
  }

  /** A pavement with its kerb. It keeps its height up to its very tip, so that both of its faces meet there. */
  private paved(rims: readonly Rim[], out: readonly Flat[], far: readonly Flat[], widths: readonly number[], corner: boolean): void {
    this.wall(this.stone, rims.map((r, i) => ({ at: r.k, y: r.y, top: PAVE, n: [-out[i][0], 0, -out[i][1]] })), ROAD - 0.03);
    this.wall(this.stone, rims.map((r, i) => ({ at: r.o, y: r.y, top: PAVE, n: [far[i][0], 0, far[i][1]] })), FOOT);
    const pieces = pavePieces(Math.max(...widths));
    const step = rims.map((r, i) => (i ? (hypot2(r.k[0] - rims[i - 1].k[0], r.k[1] - rims[i - 1].k[1]) + hypot2(r.o[0] - rims[i - 1].o[0], r.o[1] - rims[i - 1].o[1])) / 2 : 0));
    const total = step.reduce((a, b) => a + b, 0);
    // A whole number of slabs, so that they also fit where the next piece begins. In a bend the joints point to its middle.
    const tile = this.p.pavement.uv[1];
    // On a very short piece one slab is just a bit longer.
    const scale = total > tile ? (Math.round(total / tile) * tile) / total : total > tile / 4 ? (Math.max(1, Math.round((total * 2) / tile)) * tile) / 2 / total : 0;
    const slabs = corner ? this.slabs(rims, out, widths) : null;
    const kerbs = rims.map((r, i) => (i ? hypot2(r.k[0] - rims[i - 1].k[0], r.k[1] - rims[i - 1].k[1]) : 0));
    const long = kerbs.reduce((a, b) => a + b, 0);
    let along = 0;
    let stones = 0;
    let last: { stone: number[]; pave: number[] } | null = null;
    rims.forEach((r, i) => {
      along += step[i] * scale;
      stones = slabs ? stones + (long > tile ? (kerbs[i] * Math.round(long / tile) * tile) / long : kerbs[i]) : scale > 0 ? along : stones + step[i];
      const w = widths[i];
      // Seen straight across, also where a row runs at an angle.
      const wide = corner ? Math.min(w, Math.abs((r.o[0] - r.k[0]) * out[i][0] + (r.o[1] - r.k[1]) * out[i][1])) : w;
      const at = (d: number): Flat => (w > 0 ? [lerp(r.k[0], r.o[0], d / w), lerp(r.k[1], r.o[1], d / w)] : r.k);
      const kerb = Math.min(KERB, w);
      // The first and last row have to fit the road they meet.
      const n = (i === 0 || i === rims.length - 1) && w > 0.05 ? pavePieces(w) : pieces;
      const row = (second: boolean): number[] =>
        Array.from({ length: n + 1 }, (_, k) => {
          const d = lerp(kerb, w, k / n);
          const [u, v] = slabs?.place(i, at(d), second) ?? [w > 0 ? (d / w) * wide : 0, along];
          return this.flat(this.pave, at(d), r.y, PAVE, 1, u, v);
        });
      const now = { stone: [0, kerb].map((d) => this.flat(this.stone, at(d), r.y, PAVE, 1, w > 0 ? (d / w) * wide : 0, stones)), pave: row(slabs !== null && i > slabs.seam) };
      if (last) {
        this.stone.stitch(last.stone, now.stone);
        this.pave.stitch(last.pave, now.pave);
      }
      last = now;
      const next = rims[i + 1];
      if (!slabs || i !== slabs.seam || !next) return;
      // The row of stones between slabs in two directions.
      const part = Math.min(0.5, KERB / Math.max(1e-6, hypot2(next.k[0] - r.k[0], next.k[1] - r.k[1]), hypot2(next.o[0] - r.o[0], next.o[1] - r.o[1])));
      const on = (p: Flat, q: Flat, u: number): Flat => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
      const [w2, y2] = [lerp(w, widths[i + 1], part), lerp(r.y, next.y, part)];
      const rows = [0, part].map((u) => Array.from({ length: n + 1 }, (_, k) => {
        const one = lerp(kerb, w, k / n) / Math.max(w, 1e-6);
        const two = lerp(Math.min(KERB, widths[i + 1]), widths[i + 1], k / n) / Math.max(widths[i + 1], 1e-6);
        return { p: on(on(r.k, r.o, one), on(next.k, next.o, two), u), d: (k / n) * w2 };
      }));
      this.stone.stitch(...(rows.map((list, u) => list.map(({ p, d }) => this.flat(this.stone, p, u ? y2 : r.y, PAVE, 1, u * KERB, d))) as [number[], number[]]));
      last = { stone: now.stone, pave: rows[1].map(({ p }) => this.flat(this.pave, p, y2, PAVE, 1, ...slabs.place(slabs.far, p, true))) };
    });
    this.solid(rims, widths);
  }

  /** Earth that runs out into the grass. Beside a pavement that begins or ends there it gets narrower. */
  private soft(rims: readonly Rim[], out: readonly Flat[], width: number, before = false, after = false): void {
    let last: number[] | null = null;
    const apart = (i: number, end: number): number => hypot2(rims[i].k[0] - rims[end].k[0], rims[i].k[1] - rims[end].k[1]);
    rims.forEach((r, i) => {
      const near = Math.min(before ? apart(i, 0) : FADE, after ? apart(i, rims.length - 1) : FADE);
      const w = Math.min(1, near / FADE) * width * (0.55 + 0.9 * random01(mix(mix(0x726f, Math.round(r.k[0] * 8)), Math.round(r.k[1] * 8)), 1));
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
      if (w < PAVED) continue;
      const pieces = pavePieces(w);
      const ends = [0, ...Array.from({ length: pieces + 1 }, (_, i) => lerp(Math.min(KERB, w), w, i / pieces))];
      this.wall(this.stone, ends.map((d) => ({ at: mouthPoint(m, s * (m.half + d)), y: m.y, top: PAVE, n })), FOOT);
    }
  }

  // --- pieces ----------------------------------------------------------------------------------

  /** The line in the middle of the carriageway from one mouth to another one, with its dashes. */
  private middle(mouths: readonly Mouth[]): { at: Flat; n: Flat; painted: boolean }[] | null {
    if (!this.paint || mouths.length !== 2 || mouths.some((m) => m.half <= LINE * 2 || m.inLeft || m.inRight)) return null;
    const gaps = gapsOf(mouths, angleOf);
    const [i, gap] = gaps[0] <= 180 ? [0, gaps[0]] : [1, gaps[1]];
    // In a sharper corner a bent dash would only look odd.
    if (gap < 125) return null;
    const [a, b] = [mouths[i], mouths[1 - i]].map((m) => ({ ...m, half: 0, left: 0, right: 0 }));
    const { kerb } = cornerBetween(a, b, gap, 1e6).edge;
    const at = [0];
    for (let k = 1; k < kerb.length; k++) at.push(at[k - 1] + hypot2(kerb[k][0] - kerb[k - 1][0], kerb[k][1] - kerb[k - 1][1]));
    const total = at[at.length - 1];
    if (total < 1.2) return null;
    // Where the roads hardly turn there is only room for a shorter dash.
    const dash = Math.min(DASH, total);
    // The roads on both sides stay free of dashes near their ends, so here they may come close to them.
    const n = Math.max(1, Math.round((total + DASH - 2) / (2 * DASH)));
    const clear = n > 1 ? 1 : (total - dash) / 2;
    const space = n > 1 ? (total - 2 * clear - n * dash) / (n - 1) : 0;
    const dashes = Array.from({ length: n }, (_, k): [number, number] => [clear + k * (dash + space), clear + k * (dash + space) + dash]);
    const stops = [...at, ...dashes.flat()].sort((p, q) => p - q).filter((s, k, all) => s >= 0 && s <= total && (k === 0 || s - all[k - 1] > 1e-3));
    stops[stops.length - 1] = total;
    let k = 1;
    const row = stops.map((s): Flat => {
      while (k < at.length - 1 && at[k] < s) k++;
      const u = clamp((s - at[k - 1]) / Math.max(1e-9, at[k] - at[k - 1]), 0, 1);
      return [lerp(kerb[k - 1][0], kerb[k][0], u), lerp(kerb[k - 1][1], kerb[k][1], u)];
    });
    let next = 0;
    // To the right of the way from the first mouth into the road behind it.
    const list = this.across(row, 1, [[a.dz, -a.dx], [-b.dz, b.dx]]).map((n, j) => {
      const s = j ? (stops[j - 1] + stops[j]) / 2 : 0;
      while (next < dashes.length && dashes[next][1] <= s) next++;
      return { at: row[j], n, painted: j > 0 && next < dashes.length && dashes[next][0] < s };
    });
    return i === 0 ? list : list.reverse().map(({ at, n }, j, all) => ({ at, n: [-n[0], -n[1]], painted: j > 0 && all[j - 1].painted }));
  }

  /** Carriageway and edges between several mouths. */
  private patch(mouths: readonly Mouth[], edges: readonly Edge[]): void {
    const { out, node } = this.p;
    const [x0, z0] = [mouths[0].x, mouths[0].z];
    const add = (loop: Loop, p: Flat): void => {
      const last = loop[loop.length - 1];
      const q: [number, number, number] = [p[0] - x0, p[1] - z0, 0];
      if (!last || hypot2(q[0] - last[0], q[1] - last[1]) > 1e-4) loop.push(q);
    };
    const closed = (loop: Loop): Loop => {
      if (loop.length > 1 && hypot2(loop[0][0] - loop[loop.length - 1][0], loop[0][1] - loop[loop.length - 1][1]) <= 1e-4) loop.pop();
      return loop;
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
    const whole: Loop = [];
    mouths.forEach((m, i) => {
      for (const o of laneOffsets(m.half)) add(whole, mouthPoint(m, o));
      for (const k of edges[i].kerb.slice(1, -1)) add(whole, k);
    });
    closed(whole);
    const spend: Spend = (units) => out.charge(node, units);
    if (!this.fits(whole.length * 12) || !out.charge(node, whole.length * whole.length * 8 + 500)) return;
    // With a line in the middle the carriageway is made of two halves beside it.
    const line = this.middle(mouths);
    const halves = line?.length ? this.halves(mouths, edges, line) : [];
    const fills = halves.map((list) => {
      const loop: Loop = [];
      for (const p of list) add(loop, p);
      return fillLoop(closed(loop), spend);
    });
    const split = line !== null && fills.length > 0 && fills.every((f) => f.sound);
    const ground = this.p.ground;
    const even = !ground || this.isEven(whole.map((p): Flat => [p[0] + x0, p[1] + z0]));
    for (const shape of split ? fills : [fillLoop(whole, spend)]) {
      let { points, indices } = shape;
      if (shape.sound && !even) {
        const fine = refine(points, indices, LANE * 1.05, Math.max(0, out.room / 4), (n) => out.charge(node, n * 40));
        if (fine) ({ points, indices } = fine);
      }
      if (!out.charge(node, points.length * 20)) return;
      const ids = points.map((p) => {
        const at: Flat = [p[0] + x0, p[1] + z0];
        return this.flat(this.top, at, ground ? 0 : level(at[0], at[1]), ROAD);
      });
      for (let i = 0; i < indices.length; i += 3) this.top.face(ids[indices[i]], ids[indices[i + 1]], ids[indices[i + 2]]);
    }
    if (split && this.paint) {
      const row = (sheet: Sheet, { at, n }: (typeof line)[number]): number[] => [-LINE, LINE].map((o) => [at[0] + n[0] * o, at[1] + n[1] * o] as Flat).map((p) => this.flat(sheet, p, ground ? 0 : level(p[0], p[1]), ROAD));
      for (let i = 1; i < line.length; i++) {
        const sheet = line[i].painted ? this.paint : this.top;
        sheet.stitch(row(sheet, line[i - 1]), row(sheet, line[i]));
      }
    }
    edges.forEach((e, i) => {
      const [a, b] = [mouths[i].y, mouths[(i + 1) % mouths.length].y];
      this.side(e.kerb.map((k, j) => ({ k, o: e.outer[j], y: lerp(a, b, j / (e.kerb.length - 1)) })), -1, [[-mouths[i].dz, mouths[i].dx], [mouths[(i + 1) % mouths.length].dz, -mouths[(i + 1) % mouths.length].dx]]);
    });
  }

  /** Both sides of the carriageway between two mouths, without the line in the middle. */
  private halves(mouths: readonly Mouth[], edges: readonly Edge[], line: readonly { at: Flat; n: Flat }[]): Flat[][] {
    const beside = (side: 1 | -1): Flat[] => line.map(({ at, n }) => [at[0] + n[0] * LINE * side, at[1] + n[1] * LINE * side]);
    const [a, b] = mouths;
    const lanes = (m: Mouth, side: 1 | -1): Flat[] => laneOffsets(m.half).filter((o) => o * side > 0).map((o) => mouthPoint(m, o));
    // Around each half in turn: out of one mouth along its kerb into the other one, and back beside the line.
    return [
      [...lanes(a, 1), ...edges[0].kerb.slice(1, -1), ...lanes(b, -1), ...beside(-1).reverse()],
      [...lanes(b, 1), ...edges[1].kerb.slice(1, -1), ...lanes(a, -1), ...beside(1)],
    ];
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
    if (this.full) return;
    const { half, line } = this.p;
    const [a, b] = [this.mouthAt(c.from, -1), this.mouthAt(c.to, 1)];
    const gaps = gapsOf([a, b], angleOf);
    const radius = (gap: number): number => (gap < 180 ? Math.max(0, c.radius - half) : c.radius > 0 ? c.radius + half : 0);
    const edges = [cornerBetween(a, b, gaps[0], radius(gaps[0])).edge, cornerBetween(b, a, gaps[1], radius(gaps[1])).edge];
    // Around the outside the edge follows the road, also where that winds close to the corner.
    const side = c.turn > 0 ? -1 : 1;
    const width = (s: number): number => this.widths(s)[side > 0 ? 1 : 0];
    const along = (list: readonly number[]): Lead => list.map((s) => [line.section(s), width(s)] as const).map(([m, w]) => [m.x, m.z, m.dx, m.dz, w]);
    const rows = [...along([c.from, ...line.between(c.from, c.first - 0.02)]), ...line.round(c, 1, side, half, Math.min(width(c.from), width(c.to))), ...along([...line.between(c.last + 0.02, c.to), c.to])];
    const { kerb, outer } = edgeAlong(rows, half, side);
    const both = side < 0 ? [{ kerb, outer }, edges[1]] : [edges[0], { kerb: kerb.reverse(), outer: outer.reverse() }];
    const loop = both.flatMap((e) => e.kerb).map((p): [number, number, number] => [p[0] - a.x, p[1] - a.z, 0]);
    this.patch([a, b], c.from <= c.first && c.to >= c.last && fillLoop(loop, (units) => this.p.out.charge(this.p.node, units)).sound ? both : edges);
  }

  /**
   * Several soft corners without room between them, as from many quick clicks. Each one for itself would
   * leave points in the kerb, so both edges go through in one soft line. False if that is not possible.
   */
  private winding(list: readonly Tight[]): boolean {
    if (this.full || list.length < 2 || list.some((c) => Math.abs(c.turn) > 120)) return false;
    const { line, half, out, node } = this.p;
    // Sharp corners stay sharp as long as there is room between them.
    if (list.every((c) => c.radius <= 0) && list.slice(1).every((c, i) => c.first - list[i].last > 1.3 * (half + Math.max(this.p.left, this.p.right)) * tanDeg(Math.max(Math.abs(c.turn), Math.abs(list[i].turn)) / 2))) return false;
    const [from, to] = [list[0].from, list[list.length - 1].to];
    const n = Math.ceil((to - from) / 0.25);
    if (n < 4 || n > 2000 || !out.charge(node, n * n * 2)) return false;
    const middle: Section[] = [];
    let turn = 0;
    for (let i = 0; i <= n; i++) {
      const s = from + ((to - from) * i) / n;
      // Where the line turns at once, all directions in between.
      for (; turn < list.length && list[turn].first < s; turn++) {
        const c = list[turn];
        if (c.radius > 0) continue;
        const [p, d] = [line.section(c.first), line.section(c.first - 0.01)];
        for (let k = 0, m = Math.ceil(Math.abs(c.turn) / 10); k <= m; k++) {
          const [co, si] = [cosDeg((c.turn * k) / m), sinDeg((c.turn * k) / m)];
          middle.push({ ...p, dx: d.dx * co - d.dz * si, dz: d.dx * si + d.dz * co });
        }
      }
      middle.push(line.section(s));
    }
    const end = middle.length - 1;
    const [a, b] = [this.mouthAt(from, -1), this.mouthAt(to, 1)];
    const edge = (side: 1 | -1): Edge | null => {
      // The line beside the road, without what would lie on the carriageway again.
      const raw: Flat[] = [];
      for (const p of middle) {
        const q: Flat = [p.x - p.dz * half * side, p.z + p.dx * half * side];
        if (middle.every((m) => hypot2(m.x - q[0], m.z - q[1]) > half - 0.03)) raw.push(q);
      }
      const ends = [middle[0], middle[end]].map((p): Flat => [p.x - p.dz * half * side, p.z + p.dx * half * side]);
      const row = [ends[0], ...raw, ends[1]].filter((p, i, all) => i === 0 || i === all.length - 1 || (hypot2(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-3 && hypot2(p[0] - ends[1][0], p[1] - ends[1][1]) > 1e-3));
      const at = [0];
      for (let i = 1; i < row.length; i++) {
        const l = hypot2(row[i][0] - row[i - 1][0], row[i][1] - row[i - 1][1]);
        if (l > 1.5) return null;
        at.push(at[i - 1] + l);
      }
      const total = at[at.length - 1];
      const m = Math.max(4, Math.ceil(total / 0.5));
      let i = 1;
      let kerb = Array.from({ length: m + 1 }, (_, k): Flat => {
        const s = (total * k) / m;
        while (i < row.length - 1 && at[i] < s) i++;
        const u = clamp((s - at[i - 1]) / (at[i] - at[i - 1]), 0, 1);
        return [lerp(row[i - 1][0], row[i][0], u), lerp(row[i - 1][1], row[i][1], u)];
      });
      // Both ends stay where the road goes on.
      const soften = (list: Flat[], times: number): Flat[] => {
        for (let t = 0; t < times; t++) list = list.map((p, k): Flat => (k === 0 || k === m ? p : [(p[0] * 2 + list[k - 1][0] + list[k + 1][0]) / 4, (p[1] * 2 + list[k - 1][1] + list[k + 1][1]) / 4]));
        return list;
      };
      kerb = soften(kerb, 24);
      const away = this.across(kerb, side, [[-middle[0].dz * side, middle[0].dx * side], [-middle[end].dz * side, middle[end].dx * side]]);
      const [w0, w1] = [this.widths(from), this.widths(to)].map((w) => w[side > 0 ? 1 : 0]);
      const wide = (j: number): number => lerp(w0, w1, j / m);
      const outer = kerb.map((k, j): Flat => [k[0] + away[j][0] * wide(j), k[1] + away[j][1] * wide(j)]);
      // What comes too close to another part of the kerb lies between its neighbours instead.
      const ahead = (o: Flat, e: Flat, d: Section, way: number): boolean => hypot2(o[0] - e[0], o[1] - e[1]) > 4 || ((o[0] - e[0]) * d.dx + (o[1] - e[1]) * d.dz) * way > 0.05;
      const good = outer.map((o, j) => j === 0 || j === m || (ahead(o, outer[0], middle[0], 1) && ahead(o, outer[m], middle[end], -1) && kerb.every((k) => hypot2(k[0] - o[0], k[1] - o[1]) > wide(j) - 0.04)));
      for (let j = 1; j < m; j++) {
        if (good[j]) continue;
        let k = j;
        while (!good[k]) k++;
        const [u, v] = [outer[j - 1], outer[k]];
        for (let t = j; t < k; t++) outer[t] = [lerp(u[0], v[0], (t - j + 1) / (k - j + 1)), lerp(u[1], v[1], (t - j + 1) / (k - j + 1))];
        j = k;
      }
      return { kerb, outer: soften(outer, 8) };
    };
    const [right, left] = [edge(1), edge(-1)];
    if (!right || !left) return false;
    // Seen from above the edges go round: along the left side to the end, back along the right side.
    const edges = [{ kerb: left.kerb, outer: left.outer }, { kerb: right.kerb.reverse(), outer: right.outer.reverse() }];
    const sound = (["kerb", "outer"] as const).every((k) => {
      const loop = edges.flatMap((e) => e[k]).map((p): [number, number, number] => [p[0] - a.x, p[1] - a.z, 0]);
      return fillLoop(loop, (units) => out.charge(node, units)).sound;
    });
    if (!sound) return false;
    this.patch([a, b], edges);
    for (const c of list) this.smoothed.add(c.first);
    return true;
  }

  /** Cross-sections from a to b. */
  private stretch(a: number, b: number): void {
    if (this.full) return;
    const { line, half, left, right, out, node } = this.p;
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
    const beside = [left, right].reduce((sum, w) => sum + (w > 0 ? 7 + pavePieces(w) : 2), 0);
    if (!this.fits(Math.max(fixed.length, length / LONGEST) * (lanes.length + beside))) return;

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

    if (!this.fits(rows.length * (lanes.length + beside))) return;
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
    const inside = this.corners(from, to);
    const clear = (s: number, way: 1 | -1): number => (way > 0 ? inside : [...inside].reverse()).reduce((v, c) => (v > c.from - 0.02 && v < c.to + 0.02 ? (way > 0 ? c.to + 0.02 : c.from - 0.02) : v), s);
    // How far it would lie from the end of the road, because there is a corner in its place.
    const off = (s: EndStyle | null, way: 1 | -1): number => {
      const at = way > 0 ? from + size(s) : to - size(s);
      const first = way > 0 ? inside[0] : inside[inside.length - 1];
      if (!first || size(s) === 0) return 0;
      return Math.max(Math.abs(clear(at, way) - at), way > 0 ? at - first.from : first.to - at);
    };
    // Too short for a turning place: a round end, and then a straight one.
    for (const less of ["round", "straight"] as const) {
      const far = less === "round" ? 0.5 : half;
      if (a && size(a) > size(less) && off(a, 1) > far) a = less;
      if (b && size(b) > size(less) && off(b, -1) > far) b = less;
      if (size(a) + size(b) <= room) continue;
      if (a && size(a) > size(less)) a = less;
      if (size(a) + size(b) > room && b && size(b) > size(less)) b = less;
    }
    // Only a round end moves on behind a corner. Without one the corner at the very edge belongs to the road.
    const [s0, s1] = [size(a) > 0 ? clear(from + size(a), 1) : from, size(b) > 0 ? clear(to - size(b), -1) : to];
    const [u, v] = s1 > s0 + 0.05 ? [s0, s1] : [from, to];
    if (s1 <= s0 + 0.05) [a, b] = [a && "straight", b && "straight"];
    for (const [style, s, way] of [[a, u, 1], [b, v, -1]] as const) {
      if (!style) continue;
      const m = this.mouthAt(s, way);
      if (style === "straight") this.close(m);
      else this.patch([m], [endEdge(m, style)]);
      if (style !== "straight") this.busy.push(way > 0 ? [from, u] : [v, to]);
    }
    if (turns > (a === "turn" ? 1 : 0) + (b === "turn" ? 1 : 0)) this.p.out.warn("road-turn", this.p.node, () => "there is no room for the turning place");
    // Tight corners that lie in between.
    let at = u;
    const between = this.corners(u, v);
    for (let i = 0, next = 0; i < between.length; i = next) {
      for (next = i + 1; next < between.length && between[next].from - between[next - 1].to < 0.05; ) next++;
      const list = between.slice(i, next);
      if (list[0].from > at + 1e-6) this.stretch(at, list[0].from);
      if (!this.winding(list)) for (const c of list) this.corner(c);
      at = list[list.length - 1].to;
    }
    if (v > at + 1e-6) this.stretch(at, v);
  }

  /** Tight corners completely inside a..b. On a closed line b may lie behind its end. */
  private corners(a: number, b: number): Tight[] {
    const { line } = this.p;
    return (line.closed ? [0, line.total] : [0]).flatMap((k) => line.corners.map((c) => ({ ...c, from: c.from + k, to: c.to + k, first: c.first + k, last: c.last + k }))).filter((c) => c.from >= a - 1e-6 && c.to <= b + 1e-6);
  }

  /** Tells whether a place lies under the road or its pavements. */
  ground(): (x: number, z: number) => boolean {
    const size = 2;
    const cells = new Map<number, number[]>();
    const keyOf = (x: number, z: number): number => x * 4194304 + z;
    const list = [this.top.mesh, this.pave.mesh];
    // What belongs to a road stands close to its line. Arms of a junction may be drawn from far away.
    const box = [0, 2].map((axis) => this.p.line.curve.points.reduce(([lo, hi], p) => [Math.min(lo, p[axis] - 40), Math.max(hi, p[axis] + 40)], [Infinity, -Infinity]));
    const cell = (v: number, axis: 0 | 1): number => Math.floor(clamp(v, box[axis][0], box[axis][1]) / size);
    list.forEach(({ positions: p, indices }, n) => {
      if (!this.p.out.charge(this.p.node, indices.length * 15)) return;
      for (let i = 0; i < indices.length; i += 3) {
        const [xs, zs] = [0, 2].map((axis) => [0, 1, 2].map((k) => p[indices[i + k] * 3 + axis]));
        const [x0, x1] = [cell(Math.min(...xs), 0), cell(Math.max(...xs), 0)];
        const [z0, z1] = [cell(Math.min(...zs), 1), cell(Math.max(...zs), 1)];
        if (!this.p.out.charge(this.p.node, (x1 - x0 + 1) * (z1 - z0 + 1) * 100)) return;
        for (let x = x0; x <= x1; x++) {
          for (let z = z0; z <= z1; z++) {
            const key = keyOf(x, z);
            const known = cells.get(key);
            if (known) known.push(n, i);
            else cells.set(key, [n, i]);
          }
        }
      }
    });
    const inside = (x: number, z: number): boolean => {
      const near = cells.get(keyOf(Math.floor(x / size), Math.floor(z / size))) ?? [];
      if (!this.p.out.charge(this.p.node, 20 + near.length * 3)) return false;
      for (let j = 0; j < near.length; j += 2) {
        const { positions: p, indices } = list[near[j]];
        const [a, b, c] = [0, 1, 2].map((k) => indices[near[j + 1] + k] * 3);
        const side = (u: number, v: number): number => (p[v] - p[u]) * (z - p[u + 2]) - (p[v + 2] - p[u + 2]) * (x - p[u]);
        const [d, e, f] = [side(a, b), side(b, c), side(c, a)];
        if ((d >= 0 && e >= 0 && f >= 0) || (d <= 0 && e <= 0 && f <= 0)) return true;
      }
      return false;
    };
    // Something as wide as a tuft should not stand half on it either.
    return (x, z) => [[0, 0], [0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06]].some(([u, v]) => inside(x + u, z + v));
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
      if (!j.arms || j.arms.length < 2 || this.full) continue;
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
    const { room, left, right, half } = this.p;
    room.forEach((r, i) => {
      const next = room[Math.min(i + 1, room.length - 1)];
      for (const [side, k, wide] of [[-1, 1, left], [1, 2, right]] as const) {
        const free = Math.min(r[k], next[k]);
        if (free < wide + VERGE - 0.03) this.busy.push([i ? r[0] : 0, i < room.length - 1 ? next[0] : total, side, half + free]);
      }
    });
    const covered = (c: Tight): boolean => cuts.some((j) => [0, total, -total].some((k) => c.first + k >= j.a - 0.05 && c.last + k <= j.b + 0.05));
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
    if (line.corners.some((c) => c.crowded && !covered(c) && ![0, total].some((k) => this.smoothed.has(c.first + k)))) out.warn("sharp-corner", node, () => "there is not enough room for a corner, the road folds there");
    for (const s of [this.top, this.paint, this.fringe, this.edge, this.pave, this.stone]) if (s) out.mesh(s.mesh, s.look.material, node, [], s.normals);
  }
}

const angleOf = (x: number, z: number): number => atan2Deg(z, x);

/**
 * Triangles for an outline that keep every point of it. The general method drops points on straight
 * edges; here the neighbour has them too, and on hills a gap would open beside each.
 */
export function fillLoop(loop: Loop, spend?: Spend): { points: Loop; indices: number[]; sound: boolean } {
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
  const flat = triangulate([kept.map((i) => loop[i])], 4000, spend);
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

export function buildRoad(plan: RoadPlan): BuiltRoad {
  const b = new RoadBuilder(plan);
  b.build();
  let at: ((x: number, z: number) => boolean) | null = null;
  return { busy: b.busy, covers: (x, z) => (at ??= b.ground())(x, z) };
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Small modelling toolbox: closed, flat-shaded low-poly shapes with vertex colours.
// Front faces are counter-clockwise seen from outside.

import { atan2, cos, sin, TAU } from "../core/dmath.ts";
import { mix } from "../core/hash.ts";
import type { Axis, Vec3 } from "../core/types.ts";

export type Color = Vec3;
type Face = { points: Vec3[]; colors: Color[]; grain: Axis };

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec3): Vec3 => {
  const l = Math.sqrt(dot(a, a));
  return l > 1e-12 ? mul(a, 1 / l) : [0, 1, 0];
};

/** Random numbers for one mesh. A running generator is fine here: a mesh is always built as a whole. */
export class Rng {
  private n = 0;
  private readonly key: number;

  constructor(key: number) {
    this.key = key;
  }

  /** 0 to 1, or lo to hi. */
  range(lo = 0, hi = 1): number {
    return lo + ((hi - lo) * mix(this.key, this.n++)) / 4294967296;
  }

  /** -amount to amount */
  signed(amount: number): number {
    return this.range(-amount, amount);
  }
}

const COLUMN: Record<Axis, number> = { x: 0, y: 1, z: 2 };

export class Geo {
  readonly rng: Rng;
  readonly faces: Face[] = [];
  /** Direction of the wood grain for faces added from now on. */
  grain: Axis;
  /** Random brightness per face. */
  mottle = 0.06;

  constructor(rng: Rng, grain: Axis) {
    this.rng = rng;
    this.grain = grain;
  }

  face(points: Vec3[], color: Color | Color[]): void {
    const k = 1 + this.rng.signed(this.mottle);
    const colors = Array.isArray(color[0]) ? (color as Color[]) : points.map(() => color as Color);
    this.faces.push({ points, colors: colors.map((c) => mul(c, k)), grain: this.grain });
  }

  /**
   * Closed skin over a row of rings. The points of a ring run counter-clockwise seen from the
   * end of the row; a ring with one point is a tip. The end faces must be convex.
   */
  loft(rings: Vec3[][], side: Color | ((segment: number, j: number) => Color), start?: Color, end?: Color): void {
    const color = typeof side === "function" ? side : (): Color => side;
    for (let i = 0; i + 1 < rings.length; i++) {
      const a = rings[i];
      const b = rings[i + 1];
      const n = Math.max(a.length, b.length);
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        if (a.length === 1) this.face([a[0], b[k], b[j]], color(i, j));
        else if (b.length === 1) this.face([a[j], a[k], b[0]], color(i, j));
        else this.face([a[j], a[k], b[k], b[j]], color(i, j));
      }
    }
    const first = rings[0];
    const last = rings[rings.length - 1];
    if (first.length > 2) this.face([...first].reverse(), start ?? color(0, 0));
    if (last.length > 2) this.face(last, end ?? color(rings.length - 2, 0));
  }

  /** Straight bar from a to b. `depth` is measured along Z (along Y for bars running along Z). */
  bar(a: Vec3, b: Vec3, thickness: number, depth: number, color: Color, end: Color = color, jitter = 0.04): void {
    const d = unit(sub(b, a));
    const ref: Vec3 = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    const v = unit(sub(ref, mul(d, dot(ref, d))));
    const u = cross(v, d);
    const ring = (c: Vec3): Vec3[] =>
      ([[1, -1], [1, 1], [-1, 1], [-1, -1]] as const).map(([i, j]) =>
        add(c, add(mul(u, (i * thickness * (1 + this.rng.signed(jitter))) / 2), mul(v, (j * depth * (1 + this.rng.signed(jitter))) / 2))),
      );
    const before = this.grain;
    const ax = d.map(Math.abs);
    this.grain = ax[0] >= ax[1] && ax[0] >= ax[2] ? "x" : ax[1] >= ax[2] ? "y" : "z";
    this.loft([ring(a), ring(b)], color, end, end);
    this.grain = before;
  }

  /** Box with slightly uneven corners: centre of the bottom, size. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: Color, jitter = 0.03): void {
    const long = sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2;
    const c: Vec3 = [x, y + sy / 2, z];
    const half: Vec3 = [0, 0, 0];
    half[long] = [sx, sy, sz][long] / 2;
    const [t, d] = long === 0 ? [sy, sz] : long === 1 ? [sx, sz] : [sx, sy];
    this.bar(sub(c, half), add(c, half), t, d, color, color, jitter);
  }

  /** Convex polygon in the XY plane, counter-clockwise seen from +Z, with a thickness along Z. */
  board(outline: [number, number][], z: number, depth: number, color: Color, edge: Color = color): void {
    const back = z - depth / 2;
    const ring = (at: number): Vec3[] => outline.map(([x, y]) => [x, y, at]);
    this.loft([ring(back), ring(back + depth)], edge, color, color);
  }

  /** Thin closed sheet between two grids of the same size; du x dv points away from the front. */
  sheet(front: Vec3[][], back: Vec3[][], color: (i: number, j: number) => Color): void {
    const m = front.length - 1;
    const n = front[0].length - 1;
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        this.face([front[i][j], front[i + 1][j], front[i + 1][j + 1], front[i][j + 1]], color(i, j));
        this.face([back[i][j], back[i][j + 1], back[i + 1][j + 1], back[i + 1][j]], color(i, j));
      }
      this.face([back[i][0], back[i + 1][0], front[i + 1][0], front[i][0]], color(i, 0));
      this.face([front[i][n], front[i + 1][n], back[i + 1][n], back[i][n]], color(i, n - 1));
    }
    for (let j = 0; j < n; j++) {
      this.face([front[0][j], front[0][j + 1], back[0][j + 1], back[0][j]], color(0, j));
      this.face([back[m][j], back[m][j + 1], front[m][j + 1], front[m][j]], color(m - 1, j));
    }
  }

  /** Convex hull of up to about 30 points. */
  hull(points: Vec3[], color: Color | ((normal: Vec3, centre: Vec3) => Color)): void {
    const n = points.length;
    const centre = mul(points.reduce(add), 1 / n);
    const eps = 1e-7;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        for (let k = j + 1; k < n; k++) {
          let normal = cross(sub(points[j], points[i]), sub(points[k], points[i]));
          if (dot(normal, normal) < 1e-14) continue;
          normal = unit(normal);
          if (dot(normal, sub(points[i], centre)) < 0) normal = mul(normal, -1);
          const on: number[] = [];
          let outside = false;
          for (let m = 0; m < n && !outside; m++) {
            const d = m === i || m === j || m === k ? 0 : dot(normal, sub(points[m], points[i]));
            if (d > eps) outside = true;
            else if (d > -eps) on.push(m);
          }
          // Every plane is found once per triple; only its first triple counts.
          if (outside || on[0] !== i || on[1] !== j || on[2] !== k) continue;
          const c = mul(on.map((m) => points[m]).reduce(add), 1 / on.length);
          const u = unit(sub(points[i], c));
          const v = cross(normal, u);
          const polygon = on
            .map((m): [number, Vec3] => {
              const p = sub(points[m], c);
              return [atan2(dot(p, v), dot(p, u)), points[m]];
            })
            .sort((a, b) => a[0] - b[0])
            .map((entry) => entry[1]);
          this.face(polygon, typeof color === "function" ? color(normal, c) : color);
        }
      }
    }
  }

  /** Lumpy ball: hull of points spread evenly over an ellipsoid. */
  blob(c: Vec3, radius: Vec3, count: number, rough: number, color: Color | ((normal: Vec3, centre: Vec3) => Color)): void {
    const points: Vec3[] = [];
    const turn = this.rng.range(0, TAU);
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * i + 1) / count;
      const r = Math.sqrt(1 - y * y);
      const a = turn + i * 2.399963229728653;
      const k = 1 - this.rng.range(0, rough);
      points.push([c[0] + radius[0] * r * cos(a) * k, c[1] + radius[1] * y * k, c[2] + radius[2] * r * sin(a) * k]);
    }
    this.hull(points, color);
  }

  /** Ring around the Y axis. `radius` may depend on the corner. */
  static ring(y: number, rx: number, rz: number, sides: number, radius: (j: number) => number = () => 1, turn = 0): Vec3[] {
    return Array.from({ length: sides }, (_, j) => {
      const a = turn + (j * TAU) / sides;
      return [rx * radius(j) * sin(a), y, rz * radius(j) * cos(a)];
    });
  }

  /** Moves all faces added by `body`. */
  move(body: () => void, change: (p: Vec3) => Vec3): void {
    const first = this.faces.length;
    body();
    for (let i = first; i < this.faces.length; i++) this.faces[i].points = this.faces[i].points.map(change);
  }
}

export type Baked = { positions: Float32Array; normals: Float32Array; uvs: Float32Array; colors: Float32Array; indices: Uint32Array };

export type BakeOptions = {
  size: Vec3;
  /** Metres per texture tile. */
  tile: number;
  /** Texture direction that follows the grain. */
  grainUv: "u" | "v";
  uvShift: [number, number];
  /** Darkening towards the ground, 0 to 1, over the lowest `darkHeight` metres. */
  dark: number;
  darkHeight: number;
  /** Bends normals upwards: softer light for grass. */
  lift: number;
};

/** Fits the faces exactly into the size and writes the arrays. */
export function bake(faces: readonly Face[], o: BakeOptions): Baked {
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const f of faces) {
    for (const p of f.points) {
      for (let c = 0; c < 3; c++) {
        lo[c] = Math.min(lo[c], p[c]);
        hi[c] = Math.max(hi[c], p[c]);
      }
    }
  }
  const base: Vec3 = [-o.size[0] / 2, 0, -o.size[2] / 2];
  const fit = (p: Vec3): Vec3 => p.map((v, c) => base[c] + ((v - lo[c]) / (hi[c] - lo[c])) * o.size[c]) as Vec3;

  const vertices = faces.reduce((n, f) => n + f.points.length, 0);
  const corners = faces.reduce((n, f) => n + (f.points.length - 2) * 3, 0);
  const out: Baked = {
    positions: new Float32Array(vertices * 3),
    normals: new Float32Array(vertices * 3),
    uvs: new Float32Array(vertices * 2),
    colors: new Float32Array(vertices * 3),
    indices: new Uint32Array(corners),
  };
  let v = 0;
  let t = 0;
  for (const f of faces) {
    const points = f.points.map(fit);
    // Newell normal: correct for uneven quads and polygons as well.
    let normal: Vec3 = [0, 0, 0];
    for (let i = 1; i + 1 < points.length; i++) normal = add(normal, cross(sub(points[i], points[0]), sub(points[i + 1], points[0])));
    normal = unit(normal);
    const ax = normal.map(Math.abs);
    const main = ax[0] >= ax[1] && ax[0] >= ax[2] ? 0 : ax[1] >= ax[2] ? 1 : 2;
    const grain = COLUMN[f.grain];
    // Box projection: one texture axis follows the grain, end faces use the other two axes.
    const along = main === grain ? (grain + 1) % 3 : grain;
    const across = 3 - main - along;
    const lit = o.lift > 0 ? unit([normal[0], normal[1] + o.lift, normal[2]]) : normal;
    points.forEach((p, i) => {
      const at = v + i;
      const uv = [p[along] / o.tile + o.uvShift[0], p[across] / o.tile + o.uvShift[1]];
      const shade = o.dark > 0 && p[1] < o.darkHeight ? 1 - o.dark * (1 - p[1] / o.darkHeight) : 1;
      for (let c = 0; c < 3; c++) {
        out.positions[at * 3 + c] = p[c];
        out.normals[at * 3 + c] = lit[c];
        out.colors[at * 3 + c] = Math.min(1, Math.max(0, f.colors[i][c] * shade));
      }
      out.uvs[at * 2] = o.grainUv === "u" ? uv[0] : uv[1];
      out.uvs[at * 2 + 1] = o.grainUv === "u" ? uv[1] : uv[0];
    });
    for (let i = 1; i + 1 < points.length; i++) {
      out.indices[t++] = v;
      out.indices[t++] = v + i;
      out.indices[t++] = v + i + 1;
    }
    v += points.length;
  }
  return out;
}

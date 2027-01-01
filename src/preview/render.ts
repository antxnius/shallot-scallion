// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Draws a scene by day, with the light, the colours and the shadows of the editor. All numbers that
// say how it looks come from editor/src/view.ts; change them there and here together.

import type { Bounds, Vec3 } from "../core/types.ts";
import { parallel } from "./camera.ts";
import type { Camera } from "./camera.ts";
import { makePlane, rows, solve } from "./raster.ts";
import type { Budget, Plane } from "./raster.ts";
import type { Drawable, Scene } from "./scene.ts";
import { bytesOf, encode, linearOf, read, texel } from "./textures.ts";

const length = (v: Vec3): number => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
const unit = (v: Vec3): Vec3 => [v[0] / length(v), v[1] / length(v), v[2] / length(v)];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const SUN: Vec3 = unit([28, 48, 30]);
// A matt surface throws light back in all directions, which leaves 1 / pi of it for each.
const SUNLIGHT = linearOf(0xfff1d6).map((v) => (v * 3) / Math.PI);
const SKYLIGHT = linearOf(0xdde9ee).map((v) => (v * 1.7) / Math.PI);
const EARTHLIGHT = linearOf(0x7d7355).map((v) => (v * 1.7) / Math.PI);
const HAZE = bytesOf(0xc9d3cf);
const HAZE_LIGHT = linearOf(0xc9d3cf);
const ABOVE_LIGHT = linearOf(0x86a9bd);
const GRASS = linearOf(0x7c8a55);
/** Metres between which the haze grows. */
const FOG = [45, 150] as const;

const SHADOW_EDGE = 2048;
/** Flat surfaces win against what lies less than this above them, in metres. */
const LIFT = 0.005;
const LIFT_ON_HILLS = 0.03;
/** The colour of a pixel is as much work as this many looks at the depth. */
const COLOUR = 60;
/** Colour of the lines on the plan. */
const LINE = [238, 238, 205] as const;

export type Picture = {
  width: number;
  height: number;
  /** sRGB, three values per pixel. */
  color: Uint8ClampedArray;
  /** Structure at every pixel, -1 for ground and sky. */
  owner: Int16Array;
};

export class Shadows {
  private readonly camera: Camera;
  private readonly depth: Float32Array;
  private readonly slack: number;

  constructor(scene: Scene, { min, max }: Bounds, budget: Budget) {
    const back = SUN;
    const right = unit(cross([0, 1, 0], back));
    const corners = (visit: (x: number, y: number, z: number) => void): void => {
      for (let i = 0; i < 8; i++) visit(i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]);
    };
    this.camera = parallel(corners, { right, up: cross(back, right), back }, SHADOW_EDGE, SHADOW_EDGE, { left: 2, right: 2, top: 2, bottom: 2 });
    this.slack = 0.02 + 1.5 / this.camera.scale;
    this.depth = new Float32Array(SHADOW_EDGE * SHADOW_EDGE).fill(-Infinity);
    const plane = makePlane();
    for (const d of [...scene.solid, ...scene.flat]) {
      // Soft surfaces throw no shadow. Of parts the side away from the sun counts, so that the lit one has no spots.
      if (d.kind === "soft" || d.kind === "earth") continue;
      for (let t = 0; t < d.triangles; t++) {
        if (!solve(this.camera, d.mesh, t * 3, plane) || (d.kind === "part" && plane.front && !d.paint.cut)) continue;
        rows(plane, budget, (y, from, to) => {
          let near = plane.da * (from + 0.5) + plane.db * (y + 0.5) + plane.dc;
          for (let x = from; x <= to; x++, near += plane.da) {
            const i = y * SHADOW_EDGE + x;
            if (near <= this.depth[i] || (d.paint.cut && isCut(d, t, plane, x + 0.5, y + 0.5))) continue;
            this.depth[i] = near;
          }
        });
      }
    }
  }

  /** How much of the sun reaches a place, 0 to 1. */
  light(px: number, py: number, pz: number): number {
    const { right, up, back, eye, scale, cx, cy } = this.camera;
    const [x, y, z] = [px - eye[0], py - eye[1], pz - eye[2]];
    const u = cx + (right[0] * x + right[1] * y + right[2] * z) * scale - 0.5;
    const v = cy - (up[0] * x + up[1] * y + up[2] * z) * scale - 0.5;
    if (!(u > 0 && v > 0 && u < SHADOW_EDGE - 2 && v < SHADOW_EDGE - 2)) return 1;
    const near = back[0] * x + back[1] * y + back[2] * z + this.slack;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [fu, fv] = [u - i, v - j];
    const at = j * SHADOW_EDGE + i;
    const { depth } = this;
    const top = (depth[at] > near ? 0 : 1 - fu) + (depth[at + 1] > near ? 0 : fu);
    const bottom = (depth[at + SHADOW_EDGE] > near ? 0 : 1 - fu) + (depth[at + SHADOW_EDGE + 1] > near ? 0 : fu);
    return top * (1 - fv) + bottom * fv;
  }
}

/** Shares of the three corners at a pixel, filled by weigh(). */
const share = new Float64Array(3);

function weigh({ a, b, c }: Plane, x: number, y: number): void {
  const p = a[0] * x + b[0] * y + c[0];
  const q = a[1] * x + b[1] * y + c[1];
  const r = a[2] * x + b[2] * y + c[2];
  const sum = p + q + r;
  share[0] = p / sum;
  share[1] = q / sum;
  share[2] = r / sum;
}

function isCut({ mesh, paint }: Drawable, t: number, plane: Plane, x: number, y: number): boolean {
  weigh(plane, x, y);
  const { uvs, indices } = mesh;
  const [i, j, k] = [indices[t * 3] * 2, indices[t * 3 + 1] * 2, indices[t * 3 + 2] * 2];
  read(paint, uvs[i] * share[0] + uvs[j] * share[1] + uvs[k] * share[2], uvs[i + 1] * share[0] + uvs[j + 1] * share[1] + uvs[k + 1] * share[2], 1);
  return texel[3] < paint.cut;
}

// The spots on the meadow, like in the shader of the editor.
const fract = (v: number): number => v - Math.floor(v);

function hash21(px: number, py: number): number {
  let x = fract(px * 123.34);
  let y = fract(py * 345.45);
  const d = x * (x + 34.345) + y * (y + 34.345);
  x += d;
  y += d;
  return fract(x * y);
}

function patches(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let u = x - i;
  let v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const top = hash21(i, j) * (1 - u) + hash21(i + 1, j) * u;
  return top * (1 - v) + (hash21(i, j + 1) * (1 - u) + hash21(i + 1, j + 1) * u) * v;
}

/** Colour of the bare ground. */
function grass(x: number, z: number): void {
  const tone = patches(x * 0.16, z * 0.16) * 0.55 + patches(x * 0.9, z * 0.9) * 0.3 + patches(Math.floor(x * 9) * 0.7, Math.floor(z * 9) * 0.7) * 0.15;
  const k = 0.78 + 0.38 * tone;
  for (let c = 0; c < 3; c++) texel[c] = GRASS[c] * k;
  texel[3] = 1;
}

/** Something behind it can be seen. */
const isClear = (d: Drawable): boolean => d.kind === "soft" || d.paint.opacity < 1;

/** Draws one view, pixel by pixel. */
class Painter {
  readonly color: Uint8ClampedArray;
  /** Number of the triangle plus 1, or 0. */
  readonly seen: Uint32Array;
  private readonly depth: Float32Array;
  private readonly plane = makePlane();
  private readonly camera: Camera;
  private readonly shadows: Shadows;
  private readonly fog: number;
  /** Texture pixels per metre on the triangle, and how much it is turned away. */
  private dense = 0;
  private slope = 1;

  constructor(camera: Camera, shadows: Shadows, fog: number) {
    const size = camera.width * camera.height;
    this.camera = camera;
    this.shadows = shadows;
    this.fog = fog;
    this.color = new Uint8ClampedArray(size * 3);
    this.seen = new Uint32Array(size);
    this.depth = new Float32Array(size).fill(camera.flat ? -Infinity : 0);
  }

  private visible(d: Drawable): boolean {
    return d.kind !== "part" && d.kind !== "earth" ? true : this.plane.front;
  }

  /** First only what is in front, as colours are more work. */
  cover(d: Drawable, budget: Budget): void {
    const { camera, plane, depth, seen } = this;
    const { width } = camera;
    for (let t = 0; t < d.triangles; t++) {
      if (!solve(camera, d.mesh, t * 3, plane) || !this.visible(d)) continue;
      const id = d.first + t + 1;
      rows(plane, budget, (y, from, to) => {
        let near = plane.da * (from + 0.5) + plane.db * (y + 0.5) + plane.dc;
        for (let i = y * width + from, x = from; x <= to; x++, i++, near += plane.da) {
          if (near <= depth[i] || (d.paint.cut && isCut(d, t, plane, x + 0.5, y + 0.5))) continue;
          depth[i] = near;
          seen[i] = id;
        }
      });
    }
  }

  /** What depends on the whole triangle. */
  private measure(d: Drawable, t: number): void {
    const { positions: p, uvs, indices } = d.mesh;
    const level = d.paint.levels?.[0];
    if (!level) return;
    const [i, j, k] = [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]];
    const e: Vec3 = [p[j * 3] - p[i * 3], p[j * 3 + 1] - p[i * 3 + 1], p[j * 3 + 2] - p[i * 3 + 2]];
    const f: Vec3 = [p[k * 3] - p[i * 3], p[k * 3 + 1] - p[i * 3 + 1], p[k * 3 + 2] - p[i * 3 + 2]];
    const n = cross(e, f);
    const area = length(n) || 1e-12;
    const flat = Math.abs((uvs[j * 2] - uvs[i * 2]) * (uvs[k * 2 + 1] - uvs[i * 2 + 1]) - (uvs[k * 2] - uvs[i * 2]) * (uvs[j * 2 + 1] - uvs[i * 2 + 1]));
    this.dense = Math.sqrt((flat * level.width * level.height) / area);
    const { eye, back, flat: map } = this.camera;
    const to: Vec3 = map ? back : unit([eye[0] - p[i * 3], eye[1] - p[i * 3 + 1], eye[2] - p[i * 3 + 2]]);
    this.slope = Math.max(0.02, Math.abs(n[0] * to[0] + n[1] * to[1] + n[2] * to[2]) / area);
  }

  /** Colour of a place on a triangle, laid over what is there. */
  private shade(d: Drawable, t: number, i: number, x: number, y: number): void {
    const { plane, camera } = this;
    weigh(plane, x, y);
    const [p, q, r] = share;
    const { positions: P, normals: N, uvs: U, colors: C, indices } = d.mesh;
    const [a, b, c] = [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]];
    const px = P[a * 3] * p + P[b * 3] * q + P[c * 3] * r;
    const py = P[a * 3 + 1] * p + P[b * 3 + 1] * q + P[c * 3 + 1] * r;
    const pz = P[a * 3 + 2] * p + P[b * 3 + 2] * q + P[c * 3 + 2] * r;
    let nx = N[a * 3] * p + N[b * 3] * q + N[c * 3] * r;
    let ny = N[a * 3 + 1] * p + N[b * 3 + 1] * q + N[c * 3 + 1] * r;
    let nz = N[a * 3 + 2] * p + N[b * 3 + 2] * q + N[c * 3 + 2] * r;
    const l = (plane.front ? 1 : -1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    nx *= l;
    ny *= l;
    nz *= l;
    const away = camera.flat ? 1 : 1 / (plane.da * x + plane.db * y + plane.dc);
    if (d.kind === "earth") grass(px, pz);
    else {
      let lod = 0;
      if (d.paint.levels) {
        const pixel = (this.dense * away) / camera.scale;
        lod = Math.log2(d.paint.sheet ? pixel / this.slope : Math.max(pixel, pixel / this.slope / 4));
      }
      read(d.paint, U[a * 2] * p + U[b * 2] * q + U[c * 2] * r, U[a * 2 + 1] * p + U[b * 2 + 1] * q + U[c * 2 + 1] * r, lod);
      texel[0] *= C[a * 4] * p + C[b * 4] * q + C[c * 4] * r;
      texel[1] *= C[a * 4 + 1] * p + C[b * 4 + 1] * q + C[c * 4 + 1] * r;
      texel[2] *= C[a * 4 + 2] * p + C[b * 4 + 2] * q + C[c * 4 + 2] * r;
      texel[3] = isClear(d) ? texel[3] * d.paint.opacity * (C[a * 4 + 3] * p + C[b * 4 + 3] * q + C[c * 4 + 3] * r) : 1;
    }
    this.put(i, px, py, pz, nx, ny, nz, away);
  }

  /** Light and haze on the colour in `texel`. */
  private put(i: number, px: number, py: number, pz: number, nx: number, ny: number, nz: number, away: number): void {
    const { color, fog } = this;
    let sun = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
    if (sun > 0) sun *= this.shadows.light(px + nx * 0.03, py + ny * 0.03, pz + nz * 0.03);
    else sun = 0;
    const sky = 0.5 + 0.5 * ny;
    let haze = fog ? (away / fog - FOG[0]) / (FOG[1] - FOG[0]) : 0;
    haze = haze <= 0 ? 0 : haze >= 1 ? 1 : haze * haze * (3 - 2 * haze);
    const alpha = texel[3];
    for (let k = 0; k < 3; k++) {
      let v = encode(texel[k] * (SUNLIGHT[k] * sun + SKYLIGHT[k] * sky + EARTHLIGHT[k] * (1 - sky)));
      v += (HAZE[k] - v) * haze;
      const o = i * 3 + k;
      // Like the graphics card: colours are laid over each other as they are on the screen.
      color[o] = alpha >= 1 ? v : color[o] + (v - color[o]) * alpha;
    }
  }

  /** Sky and level ground where nothing else is in front. */
  background(level: number | null): void {
    const { camera, depth, seen, color } = this;
    const { width, height, right, up, back, eye, scale, cx, cy, flat } = camera;
    const nearest = 1 / FOG[1] / this.fog;
    for (let y = 0, i = 0; y < height; y++) {
      const v = -(y + 0.5 - cy) / scale;
      // From the eye through the pixel, one metre along the view.
      const lx = up[0] * v - back[0];
      const ly = up[1] * v - back[1];
      const lz = up[2] * v - back[2];
      for (let x = 0; x < width; x++, i++) {
        const u = (x + 0.5 - cx) / scale;
        const dx = right[0] * u + lx;
        const dy = right[1] * u + ly;
        const dz = right[2] * u + lz;
        if (flat) {
          // The flat camera looks straight down.
          if (level === null || level - eye[1] < depth[i]) continue;
          depth[i] = level - eye[1];
          seen[i] = 0;
          const px = eye[0] + dx + back[0];
          const pz = eye[2] + dz + back[2];
          grass(px, pz);
          this.put(i, px, level, pz, 0, 1, 0, 1);
          continue;
        }
        const near = level === null ? -1 : dy / (level - eye[1]);
        if (near > 0 && near >= depth[i] && eye[1] > level!) {
          depth[i] = near;
          seen[i] = 0;
          if (near > nearest) {
            const px = eye[0] + dx / near;
            const pz = eye[2] + dz / near;
            grass(px, pz);
            this.put(i, px, level!, pz, 0, 1, 0, 1 / near);
          } else for (let k = 0; k < 3; k++) color[i * 3 + k] = HAZE[k];
        } else if (!seen[i]) {
          const rise = Math.min(1, Math.max(0, (dy / Math.sqrt(dx * dx + dy * dy + dz * dz)) * 1.25)) ** 0.7;
          for (let k = 0; k < 3; k++) color[i * 3 + k] = encode(HAZE_LIGHT[k] + (ABOVE_LIGHT[k] - HAZE_LIGHT[k]) * rise);
        }
      }
    }
  }

  /** Colours of everything that is in front. */
  paint(list: readonly Drawable[]): void {
    const { camera, seen, plane } = this;
    const { width } = camera;
    let d: Drawable | undefined;
    let last = 0;
    for (let i = 0; i < seen.length; i++) {
      const id = seen[i];
      if (!id) continue;
      if (id !== last) {
        last = id;
        if (!d || id <= d.first || id > d.first + d.triangles) d = find(list, id)!;
        solve(camera, d.mesh, (id - 1 - d.first) * 3, plane);
        this.measure(d, id - 1 - d.first);
      }
      this.shade(d!, id - 1 - d!.first, i, (i % width) + 0.5, Math.floor(i / width) + 0.5);
    }
  }

  /**
   * Lay a flat surface over everything that is not above it. Opaque ones are only noted, as paint()
   * comes later; the soft ones after them go below those that are further up in the order.
   */
  lay(d: Drawable, budget: Budget, lift: number): void {
    const { camera, plane, depth, seen } = this;
    const { width, flat, eye } = camera;
    const first = d.first + 1;
    const end = d.first + d.triangles;
    const clear = isClear(d);
    for (let t = 0; t < d.triangles; t++) {
      if (!solve(camera, d.mesh, t * 3, plane)) continue;
      // So many metres higher, seen from the eye.
      const height = Math.abs(eye[1] - d.mesh.positions[d.mesh.indices[t * 3] * 3 + 1]);
      const more = flat ? 1 : 1 + lift / Math.max(lift * 10, height);
      const plus = flat ? lift : 0;
      if (clear) this.measure(d, t);
      rows(plane, budget, (y, from, to) => {
        if (clear) budget.left -= (to - from) * COLOUR;
        let near = plane.da * (from + 0.5) + plane.db * (y + 0.5) + plane.dc;
        for (let i = y * width + from, x = from; x <= to; x++, i++, near += plane.da) {
          // Neighbours share their edge, which must not be painted twice.
          if (near * more + plus < depth[i] || (seen[i] >= first && seen[i] <= end) || (seen[i] > end && near <= depth[i])) continue;
          if (near > depth[i]) depth[i] = near;
          seen[i] = first + t;
          if (clear) this.shade(d, t, i, x + 0.5, y + 0.5);
        }
      });
    }
  }

  /** Lines on the plan, over ground and flat surfaces only. */
  grid(scene: Scene, step: number, strong: number, width: number): void {
    const { camera, seen, color } = this;
    const { eye, scale, cx, cy } = camera;
    const earth = scene.solid.find((d) => d.kind === "earth");
    // The flat surfaces have the last numbers, and the earth those before them.
    const low = earth?.first ?? scene.flat[0]?.first ?? Infinity;
    const near = (v: number, size: number): number => Math.abs(v - Math.round(v / size) * size) * scale;
    for (let y = 0, i = 0; y < camera.height; y++) {
      const z = eye[2] + (y + 0.5 - cy) / scale;
      const row = Math.max(near(z, strong) < width * 0.75 ? 0.45 : 0, near(z, step) < width * 0.5 ? 0.18 : 0);
      for (let x = 0; x < camera.width; x++, i++) {
        if (seen[i] && seen[i] <= low) continue;
        const at = eye[0] + (x + 0.5 - cx) / scale;
        const on = Math.max(row, near(at, strong) < width * 0.75 ? 0.45 : 0, near(at, step) < width * 0.5 ? 0.18 : 0);
        if (on) for (let k = 0; k < 3; k++) color[i * 3 + k] += (LINE[k] - color[i * 3 + k]) * on;
      }
    }
  }
}

/** The list is sorted by `first`. */
function find(list: readonly Drawable[], id: number): Drawable | undefined {
  let [low, high] = [0, list.length - 1];
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (list[middle].first < id) low = middle;
    else high = middle - 1;
  }
  return list[low];
}

export type Grid = { step: number; strong: number };

/** `camera` is that of the finished picture; `fine` squared samples are made for every pixel of it. */
export function renderView(scene: Scene, shadows: Shadows, camera: Camera, fine: Camera, budget: Budget, { fog, grid }: { fog: number; grid?: Grid }): Picture {
  const painter = new Painter(fine, shadows, camera.flat ? 0 : fog);
  for (const d of scene.solid) painter.cover(d, budget);
  painter.background(scene.level);
  const lift = scene.level === null ? LIFT_ON_HILLS : LIFT;
  const opaque = scene.flat.filter((d) => !isClear(d));
  for (const d of opaque) painter.lay(d, budget, lift);
  painter.paint([...scene.solid, ...opaque]);
  for (const d of scene.flat) if (isClear(d)) painter.lay(d, budget, lift);
  const n = fine.width / camera.width;
  if (grid) painter.grid(scene, grid.step, grid.strong, n);

  const { width, height } = camera;
  const picture: Picture = { width, height, color: new Uint8ClampedArray(width * height * 3), owner: new Int16Array(width * height).fill(-1) };
  const all = [...scene.solid, ...scene.flat];
  let d: Drawable | undefined;
  for (let y = 0, o = 0; y < height; y++) {
    for (let x = 0; x < width; x++, o++) {
      const from = y * n * fine.width + x * n;
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sum += painter.color[(from + j * fine.width + i) * 3 + k];
        picture.color[o * 3 + k] = sum / (n * n);
      }
      const id = painter.seen[from];
      if (!id) continue;
      if (!d || id <= d.first || id > d.first + d.triangles) d = find(all, id)!;
      picture.owner[o] = d.structure;
    }
  }
  return picture;
}

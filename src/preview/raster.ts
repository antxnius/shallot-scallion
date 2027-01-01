// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Finds out which pixels a triangle covers. Works for cameras with and without a vanishing point.
//
// The corners are (x, y, w) with the pixel at (x / w, y / w). The plane equations of the three shares
// of the corners are solved directly (Olano and Greer 1997), so that triangles reaching behind the
// camera need no cutting.

import { NEAR } from "./camera.ts";
import type { Camera } from "./camera.ts";
import type { Mesh } from "./scene.ts";

/** Ends the work for a picture that would take far too long. */
export class TooMuch extends Error {}

/** Counts pixels looked at, so that hostile structures cannot keep the computer busy. */
export type Budget = { left: number };

/** The share of corner k at a pixel is a[k] * x + b[k] * y + c[k], divided by the sum of all three. */
export type Plane = {
  a: Float64Array;
  b: Float64Array;
  c: Float64Array;
  /** Seen from the front. */
  front: boolean;
  /** Distance that grows towards the eye: 1 / w, or metres for a flat camera. */
  da: number;
  db: number;
  dc: number;
};

export const makePlane = (): Plane => ({ a: new Float64Array(3), b: new Float64Array(3), c: new Float64Array(3), front: true, da: 0, db: 0, dc: 0 });

const corner = new Float64Array(12);

/** Fills the plane for the triangle that starts at `t` in the list. Returns false if there is nothing to see. */
export function solve(c: Camera, mesh: Mesh, t: number, out: Plane): boolean {
  const { positions: p, indices } = mesh;
  let behind = 0;
  for (let k = 0; k < 3; k++) {
    const i = indices[t + k] * 3;
    const x = p[i] - c.eye[0];
    const y = p[i + 1] - c.eye[1];
    const z = p[i + 2] - c.eye[2];
    const side = (c.right[0] * x + c.right[1] * y + c.right[2] * z) * c.scale;
    const rise = (c.up[0] * x + c.up[1] * y + c.up[2] * z) * c.scale;
    const near = c.back[0] * x + c.back[1] * y + c.back[2] * z;
    const w = c.flat ? 1 : -near;
    if (w <= NEAR) behind++;
    corner[k * 4] = c.cx * w + side;
    corner[k * 4 + 1] = c.cy * w - rise;
    corner[k * 4 + 2] = w;
    corner[k * 4 + 3] = near;
  }
  if (behind === 3) return false;
  const [x0, y0, w0, n0, x1, y1, w1, n1, x2, y2, w2, n2] = corner;
  const a0 = y1 * w2 - y2 * w1;
  const b0 = x2 * w1 - x1 * w2;
  const c0 = x1 * y2 - x2 * y1;
  const size = x0 * a0 + y0 * b0 + w0 * c0;
  if (!(Math.abs(size) > 1e-9)) return false;
  const s = 1 / size;
  const { a, b, c: d } = out;
  a[0] = a0 * s;
  b[0] = b0 * s;
  d[0] = c0 * s;
  a[1] = (y2 * w0 - y0 * w2) * s;
  b[1] = (x0 * w2 - x2 * w0) * s;
  d[1] = (x2 * y0 - x0 * y2) * s;
  a[2] = (y0 * w1 - y1 * w0) * s;
  b[2] = (x1 * w0 - x0 * w1) * s;
  d[2] = (x0 * y1 - x1 * y0) * s;
  // y grows downwards in the picture, so the front turns the other way.
  out.front = size < 0;
  const [q0, q1, q2] = c.flat ? [n0, n1, n2] : [1, 1, 1];
  out.da = a[0] * q0 + a[1] * q1 + a[2] * q2;
  out.db = b[0] * q0 + b[1] * q1 + b[2] * q2;
  out.dc = d[0] * q0 + d[1] * q1 + d[2] * q2;
  bounds(c, behind > 0);
  return box[0] <= box[1] && box[2] <= box[3];
}

/** First and last column and row that the triangle may cover. */
const box = new Int32Array(4);

function bounds({ width, height }: Camera, all: boolean): void {
  let [left, right, top, bottom] = [0, width, 0, height];
  if (!all) {
    left = top = Infinity;
    right = bottom = -Infinity;
    for (let k = 0; k < 12; k += 4) {
      const x = corner[k] / corner[k + 2];
      const y = corner[k + 1] / corner[k + 2];
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  const within = (v: number, most: number): number => Math.max(0, Math.min(most + 1, v));
  box[0] = Math.ceil(within(left, width) - 0.5);
  box[1] = Math.floor(Math.min(width, within(right, width)) - 0.5);
  box[2] = Math.ceil(within(top, height) - 0.5);
  box[3] = Math.floor(Math.min(height, within(bottom, height)) - 0.5);
}

/** Calls back for every row of pixels the last solved triangle covers. */
export function rows(plane: Plane, budget: Budget, visit: (y: number, from: number, to: number) => void): void {
  const { a, b, c } = plane;
  const [x0, x1, y0, y1] = box;
  budget.left -= 8 + y1 - y0;
  if (budget.left < 0) throw new TooMuch();
  for (let y = y0; y <= y1; y++) {
    let from = x0;
    let to = x1;
    for (let k = 0; k < 3; k++) {
      const rest = b[k] * (y + 0.5) + c[k];
      if (a[k] > 0) {
        const x = Math.ceil(-rest / a[k] - 0.5);
        if (x > from) from = x;
      } else if (a[k] < 0) {
        const x = Math.floor(-rest / a[k] - 0.5);
        if (x < to) to = x;
      } else if (rest < 0) to = -1;
    }
    if (from > to) continue;
    budget.left -= to - from + 1;
    visit(y, from, to);
  }
}

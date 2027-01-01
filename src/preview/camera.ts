// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Cameras that are placed so that what matters fills the picture.

import type { Vec3 } from "../core/types.ts";

/** Opening angle of the editor's camera from top to bottom, in degrees. */
const ANGLE = 48;
/** Closer than this nothing is drawn, in metres. */
export const NEAR = 0.1;

export type Camera = {
  width: number;
  height: number;
  /** To the right, up, and from the picture to the eye. */
  right: Vec3;
  up: Vec3;
  back: Vec3;
  eye: Vec3;
  /** Flat like a map, without a vanishing point. */
  flat: boolean;
  /** Pixels per metre, at a distance of one metre if it is not flat. */
  scale: number;
  /** Pixel the camera looks at. */
  cx: number;
  cy: number;
};

/** Free space at the edges of the picture, in pixels. */
export type Frame = { left: number; right: number; top: number; bottom: number };

/** Calls back for every point that has to be in the picture. */
export type Points = (visit: (x: number, y: number, z: number) => void) => void;

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Directions for a camera at the compass angle `yaw` and the height angle `pitch`, in radians, like in the editor. */
export function directions(yaw: number, pitch: number): Pick<Camera, "right" | "up" | "back"> {
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  return { back: [sy * cp, sp, cy * cp], right: [cy, 0, -sy], up: [-sy * sp, cp, -cy * sp] };
}

/** Greatest values of the points along some directions. */
function reach(points: Points, axes: Vec3[]): number[] {
  const most = axes.map(() => -Infinity);
  points((x, y, z) => {
    for (let k = 0; k < axes.length; k++) {
      const v = axes[k][0] * x + axes[k][1] * y + axes[k][2] * z;
      if (v > most[k]) most[k] = v;
    }
  });
  return most;
}

/** The nearest place from which all points lie within the frame. */
export function perspective(points: Points, yaw: number, pitch: number, width: number, height: number, frame: Frame): Camera {
  const { right, up, back } = directions(yaw, pitch);
  const scale = height / 2 / Math.tan((ANGLE * Math.PI) / 360);
  const cx = (width + frame.left - frame.right) / 2;
  const cy = (height + frame.top - frame.bottom) / 2;
  // A point is in the picture if it is less far to the side than this, for every metre of distance.
  const tx = (width - frame.left - frame.right) / 2 / scale;
  const ty = (height - frame.top - frame.bottom) / 2 / scale;
  const mix = (a: Vec3, s: number, t: number): Vec3 => [a[0] * s + back[0] * t, a[1] * s + back[1] * t, a[2] * s + back[2] * t];
  const [r, l, u, d, nearest] = reach(points, [mix(right, 1, tx), mix(right, -1, tx), mix(up, 1, ty), mix(up, -1, ty), back]);
  // Along `back`: both sides fit, and nothing is closer than a little before the eye.
  const far = Math.max((r + l) / 2 / tx, (u + d) / 2 / ty, nearest + 1.2);
  const [side, rise] = [(r - l) / 2, (u - d) / 2];
  const eye = [0, 1, 2].map((k) => right[k] * side + up[k] * rise + back[k] * far) as Vec3;
  return { width, height, right, up, back, eye, flat: false, scale, cx, cy };
}

/** Straight view along `back`. */
export function parallel(points: Points, dirs: Pick<Camera, "right" | "up" | "back">, width: number, height: number, frame: Frame): Camera {
  const { right, up, back } = dirs;
  const minus = (a: Vec3): Vec3 => [-a[0], -a[1], -a[2]];
  const [r, l, u, d, near] = reach(points, [right, minus(right), up, minus(up), back]);
  const scale = Math.min((width - frame.left - frame.right) / Math.max(1, r + l), (height - frame.top - frame.bottom) / Math.max(1, u + d));
  const [side, rise] = [(r - l) / 2, (u - d) / 2];
  const eye = [0, 1, 2].map((k) => right[k] * side + up[k] * rise + back[k] * near) as Vec3;
  return { width, height, right, up, back, eye, flat: true, scale, cx: (width + frame.left - frame.right) / 2, cy: (height + frame.top - frame.bottom) / 2 };
}

/** Pixel of a place, or null if it is behind the eye. */
export function project(c: Camera, p: Vec3): [number, number] | null {
  const v: Vec3 = [p[0] - c.eye[0], p[1] - c.eye[1], p[2] - c.eye[2]];
  const away = c.flat ? 1 : -dot(v, c.back);
  if (away < NEAR) return null;
  return [c.cx + (dot(v, c.right) * c.scale) / away, c.cy - (dot(v, c.up) * c.scale) / away];
}

/** The same picture with more pixels. */
export const enlarged = (c: Camera, n: number): Camera => ({ ...c, width: c.width * n, height: c.height * n, scale: c.scale * n, cx: c.cx * n, cy: c.cy * n });

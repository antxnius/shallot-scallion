// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { cosDeg, sinDeg } from "./dmath.ts";

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
/** Quaternion [x, y, z, w]. */
export type Quat = [number, number, number, number];

export const IDENTITY: Quat = [0, 0, 0, 1];

export function qmul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export function qconj(q: Quat): Quat {
  return [-q[0], -q[1], -q[2], q[3]];
}

export function qnorm(q: Quat): Quat {
  const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]);
  return l > 0 ? [q[0] / l, q[1] / l, q[2] / l, q[3] / l] : [0, 0, 0, 1];
}

/** Rotate the vector (x, y, z) by q. */
export function qrot(q: Quat, x: number, y: number, z: number): Vec3 {
  const tx = 2 * (q[1] * z - q[2] * y);
  const ty = 2 * (q[2] * x - q[0] * z);
  const tz = 2 * (q[0] * y - q[1] * x);
  return [
    x + q[3] * tx + q[1] * tz - q[2] * ty,
    y + q[3] * ty + q[2] * tx - q[0] * tz,
    z + q[3] * tz + q[0] * ty - q[1] * tx,
  ];
}

/** Rotation from Euler degrees: yaw (Y) outermost, then pitch about X, then roll about Z. */
export function qeuler(x: number, y: number, z: number): Quat {
  let q: Quat = y !== 0 ? [0, sinDeg(y / 2), 0, cosDeg(y / 2)] : [0, 0, 0, 1];
  if (x !== 0) q = qmul(q, [sinDeg(x / 2), 0, 0, cosDeg(x / 2)]);
  if (z !== 0) q = qmul(q, [0, 0, sinDeg(z / 2), cosDeg(z / 2)]);
  return q;
}

/** Half-angle pair [sin(a/2), cos(a/2)] from a unit vector (cos a, sin a), without trigonometry. */
function half(c: number, s: number): Vec2 {
  if (c > -0.5) {
    const w = Math.sqrt((1 + c) / 2);
    return [s / (2 * w), w];
  }
  const y = Math.sqrt((1 - c) / 2) * (s < 0 ? -1 : 1);
  return [y, s / (2 * y)];
}

/** Yaw that turns +X towards the horizontal unit direction (dx, dz). */
export function qyaw(dx: number, dz: number): Quat {
  const [y, w] = half(dx, -dz);
  return [0, y, 0, w];
}

/** Turn +X towards a 3D direction (not necessarily unit), keeping +Z horizontal. */
export function qalong(dx: number, dy: number, dz: number): Quat {
  const flat = Math.sqrt(dx * dx + dz * dz);
  const len = Math.sqrt(flat * flat + dy * dy);
  if (len === 0) return [0, 0, 0, 1];
  const yaw: Quat = flat > 1e-9 ? qyaw(dx / flat, dz / flat) : [0, 0, 0, 1];
  if (dy === 0) return yaw;
  const [z, w] = half(flat / len, dy / len);
  return qmul(yaw, [0, 0, z, w]);
}

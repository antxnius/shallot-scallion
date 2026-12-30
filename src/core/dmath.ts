// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Deterministic maths. JavaScript only guarantees bit-identical results for + - * / and
// Math.sqrt; the built-in trigonometry may differ between engines. Everything here is built
// from the guaranteed operations, so every machine computes exactly the same numbers.

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
export const DEG = PI / 180;

const HALF_PI = 1.5707963267948966;
// Second half of pi/2 beyond double precision, keeps the reduction exact for moderate angles.
const HALF_PI_LO = 6.123233995736766e-17;

/** Sine for |x| <= pi/4 (Taylor series, error below 1e-16). */
function sinKernel(x: number): number {
  const z = x * x;
  return (
    x *
    (1 -
      (z / 6) *
        (1 -
          (z / 20) *
            (1 - (z / 42) * (1 - (z / 72) * (1 - (z / 110) * (1 - (z / 156) * (1 - z / 210)))))))
  );
}

/** Cosine for |x| <= pi/4. */
function cosKernel(x: number): number {
  const z = x * x;
  return (
    1 -
    (z / 2) *
      (1 -
        (z / 12) *
          (1 - (z / 30) * (1 - (z / 56) * (1 - (z / 90) * (1 - (z / 132) * (1 - (z / 182) * (1 - z / 240)))))))
  );
}

function quadrant(q: number, r: number): number {
  if (q === 0) return sinKernel(r);
  if (q === 1) return cosKernel(r);
  if (q === 2) return -sinKernel(r);
  return -cosKernel(r);
}

/** Sine of an angle in radians. */
export function sin(x: number): number {
  const k = Math.round(x / HALF_PI);
  const r = x - k * HALF_PI - k * HALF_PI_LO;
  return quadrant(k - 4 * Math.floor(k / 4), r);
}

/** Cosine of an angle in radians. */
export function cos(x: number): number {
  const k = Math.round(x / HALF_PI);
  const r = x - k * HALF_PI - k * HALF_PI_LO;
  return quadrant(k + 1 - 4 * Math.floor((k + 1) / 4), r);
}

/** Sine of an angle in degrees; exact at multiples of 90. */
export function sinDeg(d: number): number {
  const k = Math.round(d / 90);
  return quadrant(k - 4 * Math.floor(k / 4), (d - k * 90) * DEG);
}

/** Cosine of an angle in degrees; exact at multiples of 90. */
export function cosDeg(d: number): number {
  const k = Math.round(d / 90);
  return quadrant(k + 1 - 4 * Math.floor((k + 1) / 4), (d - k * 90) * DEG);
}

/** Tangent of an angle in degrees. Infinite angles are the caller's problem. */
export function tanDeg(d: number): number {
  return sinDeg(d) / cosDeg(d);
}

function atanPositive(value: number): number {
  let x = value;
  const flip = x > 1;
  if (flip) x = 1 / x;
  // Two half-angle steps bring x below 0.2, where the series converges quickly.
  x = x / (1 + Math.sqrt(1 + x * x));
  x = x / (1 + Math.sqrt(1 + x * x));
  const z = x * x;
  let sum = 0;
  for (let n = 23; n >= 1; n -= 2) sum = 1 / n - z * sum;
  const a = 4 * x * sum;
  return flip ? HALF_PI - a : a;
}

/** Angle of the vector (x, y) in radians, from -pi to pi. atan2(0, 0) is 0. */
export function atan2(y: number, x: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax === 0 && ay === 0) return 0;
  let a = ax === 0 ? HALF_PI : atanPositive(ay / ax);
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}

export function atan2Deg(y: number, x: number): number {
  return atan2(y, x) / DEG;
}

export function hypot2(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

export function hypot3(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

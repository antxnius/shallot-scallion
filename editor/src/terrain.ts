// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The hills of the editor and the way structures are put on them.

import { buildCurve } from "../../src/core/curve.ts";
import { dmath } from "../../src/index.ts";
import type { AreaShape, FaceShape, Shape, SpotShape, Terrain, Vec3 } from "../../src/index.ts";

/** Gentle fixed hills. They use the maths of the core, so every machine sees the same ones. */
export const hills: Terrain = {
  height(x, z) {
    const a = dmath.sinDeg(x * 7.3 + 40) * dmath.cosDeg(z * 6.1 - 25) * 1.5;
    const b = dmath.sinDeg(x * 3.1 - z * 4.3 + 100) * 1.1;
    const c = dmath.sinDeg(x * 15 + z * 11) * 0.22;
    return a + b + c;
  },
};

const flat: Terrain = { height: () => 0 };

export function terrainOf(kind: "flat" | "hills"): Terrain {
  return kind === "hills" ? hills : flat;
}

/** Unit direction of a wall or spot along its length. */
export function directionOf(angle: number): [number, number] {
  return [dmath.cosDeg(angle), -dmath.sinDeg(angle)];
}

export function faceEnd(s: FaceShape, along = s.length): [number, number] {
  const [dx, dz] = directionOf(s.angle ?? 0);
  return [s.origin[0] + dx * along, s.origin[2] + dz * along];
}

/** Position of a point inside the box of a spot, given in its own directions. */
export function spotPoint(s: SpotShape, along: number, across: number): [number, number] {
  const [dx, dz] = directionOf(s.angle ?? 0);
  return [s.position[0] + dx * along - dz * across, s.position[2] + dz * along + dx * across];
}

/** Ground below a wall or spot: the lowest place, so that nothing hangs in the air. */
export function groundBelow(s: FaceShape | SpotShape, terrain: Terrain): number {
  let low = Infinity;
  if (s.type === "face") {
    const steps = Math.max(1, Math.ceil(s.length));
    for (let i = 0; i <= steps; i++) low = Math.min(low, terrain.height(...faceEnd(s, (s.length * i) / steps)));
  } else {
    for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) low = Math.min(low, terrain.height(...spotPoint(s, a * s.size[0], b * s.size[2])));
  }
  return low;
}

/** Highest ground below an area: a floor that stays level must not disappear in a hill. */
function groundTop(s: AreaShape, terrain: Terrain): number {
  let top = -Infinity;
  for (const loop of [s.points, ...(s.holes ?? [])]) {
    loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length];
      const steps = Math.max(1, Math.min(200, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]))));
      for (let k = 0; k < steps; k++) top = Math.max(top, terrain.height(a[0] + ((b[0] - a[0]) * k) / steps, a[2] + ((b[2] - a[2]) * k) / steps));
    });
  }
  let [x, z] = [0, 0];
  for (const p of s.points) [x, z] = [x + p[0] / s.points.length, z + p[2] / s.points.length];
  return Math.max(top, terrain.height(x, z));
}

/**
 * Common ground of walls that touch each other, and of the roofs and upper walls on top of them.
 * Without it, the walls of a house on a slope would stand at different heights.
 */
export function houseGround(shapes: readonly Shape[], terrain: Terrain): Map<Shape, number> {
  type House = { walls: FaceShape[]; ends: [number, number][]; low: number };
  const houses: House[] = [];
  const upper: (FaceShape | SpotShape)[] = [];
  for (const s of shapes) {
    if (s.type === "spot" && s.position[1] >= 1) upper.push(s);
    if (s.type !== "face") continue;
    if (s.origin[1] >= 1) {
      upper.push(s);
      continue;
    }
    const ends: [number, number][] = [[s.origin[0], s.origin[2]], faceEnd(s)];
    const joined: House = { walls: [s], ends, low: groundBelow(s, terrain) };
    for (let i = houses.length - 1; i >= 0; i--) {
      const h = houses[i];
      if (!h.ends.some((a) => ends.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.35))) continue;
      joined.walls.push(...h.walls);
      joined.ends = [...joined.ends, ...h.ends];
      joined.low = Math.min(joined.low, h.low);
      houses.splice(i, 1);
    }
    houses.push(joined);
  }
  const out = new Map<Shape, number>();
  for (const h of houses) {
    for (const w of h.walls) out.set(w, h.low);
    const xs = h.ends.map((e) => e[0]);
    const zs = h.ends.map((e) => e[1]);
    for (const s of upper) {
      const [x, z] = s.type === "spot" ? [s.position[0], s.position[2]] : faceEnd(s, s.length / 2);
      if (x > Math.min(...xs) - 0.3 && x < Math.max(...xs) + 0.3 && z > Math.min(...zs) - 0.3 && z < Math.max(...zs) + 0.3) out.set(s, Math.min(h.low, out.get(s) ?? Infinity));
    }
  }
  return out;
}

/**
 * The shape with real heights, as handed to generate(). `base` replaces the own ground of a wall or
 * spot; `level` keeps an area flat instead of draping it over the hills.
 */
export function onGround(shape: Shape, terrain: Terrain, base?: number, level = false): Shape {
  const top = level && shape.type === "area" ? groundTop(shape, terrain) : null;
  const lift = (p: Vec3): Vec3 => [p[0], p[1] + (top ?? terrain.height(p[0], p[2])), p[2]];
  if (shape.type === "line") return { ...shape, points: shape.points.map(lift) };
  if (shape.type === "area") return { ...shape, points: shape.points.map(lift), ...(shape.holes ? { holes: shape.holes.map((h) => h.map(lift)) } : {}) };
  const y = base ?? groundBelow(shape, terrain);
  if (shape.type === "face") return { ...shape, origin: [shape.origin[0], shape.origin[1] + y, shape.origin[2]] };
  return { ...shape, position: [shape.position[0], shape.position[1] + y, shape.position[2]] };
}

/** Outline of a shape on the ground, for the guide lines and for finding the nearest place. */
export function footprint(shape: Shape): Vec3[] {
  if (shape.type === "line") return buildCurve(shape.points, shape.closed === true, shape.smooth === true)?.points ?? shape.points;
  if (shape.type === "area") return [...shape.points, shape.points[0]];
  if (shape.type === "face") {
    const [x, z] = faceEnd(shape);
    return [shape.origin, [x, shape.origin[1], z]];
  }
  const [a, b] = [shape.size[0] / 2, shape.size[2] / 2];
  return ([[-a, -b], [a, -b], [a, b], [-a, b], [-a, -b]] as const).map(([u, v]) => {
    const [x, z] = spotPoint(shape, u, v);
    return [x, shape.position[1], z];
  });
}

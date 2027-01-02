// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Moving, turning and changing shapes. All functions return new shapes.

import { buildCurve } from "../../src/core/curve.ts";
import { generate } from "../../src/index.ts";
import type { AreaShape, FaceShape, Kit, LineShape, Params, Shape, Vec3 } from "../../src/index.ts";
import { ready } from "../../src/project/index.ts";
import { faceEnd, footprint } from "./terrain.ts";

const cm = (v: number): number => Math.round(v * 100) / 100 || 0;
const round = (p: Vec3): Vec3 => [cm(p[0]), cm(p[1]), cm(p[2])];
export const distance = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

/** Angle of a wall from a to b. */
export function angleOf(ax: number, az: number, bx: number, bz: number): number {
  const d = (Math.atan2(-(bz - az), bx - ax) * 180) / Math.PI;
  return Math.round((d < 0 ? d + 360 : d) * 100) / 100;
}

export function wallBetween(a: Vec3, b: Vec3, height: number): FaceShape {
  return { type: "face", origin: round(a), angle: angleOf(a[0], a[2], b[0], b[2]), length: Math.max(0.1, cm(distance(a[0], a[2], b[0], b[2]))), height };
}

export function rectangle(a: Vec3, b: Vec3): Vec3[] {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [z0, z1] = [Math.min(a[2], b[2]), Math.max(a[2], b[2])];
  return [round([x0, 0, z0]), round([x1, 0, z0]), round([x1, 0, z1]), round([x0, 0, z1])];
}

function mapPoints(shape: Shape, map: (p: Vec3) => Vec3): Shape {
  const go = (p: Vec3): Vec3 => round(map(p));
  if (shape.type === "line") return { ...shape, points: shape.points.map(go) };
  if (shape.type === "area") {
    return {
      ...shape,
      points: shape.points.map(go),
      ...(shape.holes ? { holes: shape.holes.map((h) => h.map(go)) } : {}),
      ...(shape.avoid ? { avoid: shape.avoid.map((a): Vec3 => { const p = go([a[0], 0, a[1]]); return [p[0], p[2], a[2]]; }) } : {}),
    };
  }
  if (shape.type === "face") return { ...shape, origin: go(shape.origin) };
  return { ...shape, position: go(shape.position) };
}

export function moveShape(shape: Shape, dx: number, dz: number): Shape {
  return mapPoints(shape, (p) => [p[0] + dx, p[1], p[2] + dz]);
}

export function centreOf(shape: Shape): [number, number] {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of footprint(shape)) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    z0 = Math.min(z0, p[2]);
    z1 = Math.max(z1, p[2]);
  }
  return [(x0 + x1) / 2, (z0 + z1) / 2];
}

/** Turn around the middle, counter-clockwise seen from above. */
export function turnShape(shape: Shape, degrees: number): Shape {
  const turn = turnPlace(shape, degrees);
  const out = mapPoints(shape, (p) => {
    const [x, z] = turn(p[0], p[2]);
    return [x, p[1], z];
  });
  return out.type === "face" || out.type === "spot" ? { ...out, angle: ((((out.angle ?? 0) + degrees) % 360) + 360) % 360 } : out;
}

/** Where a place lands when a shape is turned, or mirrored. */
export function turnPlace(shape: Shape, degrees: number): (x: number, z: number) => [number, number] {
  const [cx, cz] = centreOf(shape);
  const a = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return (x, z) => [cx + (x - cx) * c + (z - cz) * s, cz - (x - cx) * s + (z - cz) * c];
}

export function mirrorPlace(shape: Shape): (x: number, z: number) => [number, number] {
  const [cx] = centreOf(shape);
  return (x, z) => [2 * cx - x, z];
}

/** Let a line run the other way or a wall look to the other side, at the same place. */
export function reverseShape(shape: Shape): Shape {
  if (shape.type === "line") {
    const total = lineLength(shape);
    const turned = <T>(list: readonly T[]): T[] => {
      const out = [...list].reverse();
      // A closed line keeps its first point, so that distances still start there.
      if (shape.closed) out.unshift(out.pop()!);
      return out;
    };
    return { ...shape, points: turned(shape.points), ...(shape.bends ? { bends: turned(shape.bends) } : {}), ...(shape.openings ? { openings: shape.openings.map((o) => ({ ...o, at: cm(Math.max(0, total - o.at)) })) } : {}) };
  }
  if (shape.type === "face") {
    const [x, z] = faceEnd(shape);
    return {
      ...shape,
      origin: round([x, shape.origin[1], z]),
      angle: ((shape.angle ?? 0) + 180) % 360,
      ...(shape.openings ? { openings: shape.openings.map((o) => ({ ...o, x: cm(Math.max(0, shape.length - o.x - o.width)) })) } : {}),
    };
  }
  return shape.type === "spot" ? { ...shape, angle: ((shape.angle ?? 0) + 180) % 360 } : shape;
}

/** Mirror left and right around the middle of the shape. */
export function mirrorShape(shape: Shape): Shape {
  const [cx] = centreOf(shape);
  if (shape.type === "face") {
    const [x, z] = faceEnd(shape);
    const turned = reverseShape(shape) as FaceShape;
    return { ...turned, origin: round([2 * cx - x, shape.origin[1], z]), angle: (360 - (shape.angle ?? 0)) % 360 };
  }
  const out = mapPoints(shape, (p) => [2 * cx - p[0], p[1], p[2]]);
  if (out.type === "spot") return { ...out, angle: (360 - (out.angle ?? 0)) % 360 };
  if (out.type === "line") return reverseShape(out);
  if (out.type === "area") return { ...out, points: [...out.points].reverse() };
  return out;
}

export function lineLength(shape: LineShape): number {
  return buildCurve(shape.points, shape.closed === true, shape.smooth === true, shape.bends)?.total ?? 0;
}

/** Length of a line or wall, area of a floor, in words for the user. */
export function measureOf(shape: Shape): { value: number; unit: "m" | "m²" } {
  if (shape.type === "line") return { value: lineLength(shape), unit: "m" };
  if (shape.type === "face") return { value: shape.length, unit: "m" };
  if (shape.type === "spot") return { value: shape.size[0] * shape.size[2], unit: "m²" };
  const size = (loop: Vec3[]): number => Math.abs(loop.reduce((sum, p, i) => { const q = loop[(i + 1) % loop.length]; return sum + p[0] * q[2] - q[0] * p[2]; }, 0)) / 2;
  return { value: size(shape.points) - (shape.holes ?? []).reduce((s, h) => s + size(h), 0), unit: "m²" };
}

/** Nearest place on the footprint: distance along it, distance to it and the place itself. */
export function nearestOn(shape: Shape, x: number, z: number): { at: number; away: number; x: number; z: number } {
  const pts = footprint(shape);
  let best = { at: 0, away: Infinity, x, z };
  let sum = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, , az] = pts[i - 1];
    const [bx, , bz] = pts[i];
    const l = distance(ax, az, bx, bz);
    const u = l > 0 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l * l))) : 0;
    const px = ax + (bx - ax) * u;
    const pz = az + (bz - az) * u;
    const away = distance(x, z, px, pz);
    if (away < best.away) best = { at: sum + l * u, away, x: px, z: pz };
    sum += l;
  }
  return best;
}

export function insideArea(shape: AreaShape, x: number, z: number): boolean {
  let inside = false;
  const pts = shape.points;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, , az] = pts[i];
    const [bx, , bz] = pts[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

/** A shape that shows a kit well: for the gallery, the workshop and the "place it for me" button. */
export function sampleShape(kit: Kit, x = 0, z = 0, small = false): Shape {
  const [l, height, w] = kit.defaultSize ?? [small ? 3.6 : 4, 2.4, small ? 2.6 : 3];
  // Long enough for a soft bend and some of the dashes.
  if (kit.shape === "line" && ready(kit).road) return { type: "line", points: small ? [[x - 11, 0, z + 2], [x + 3, 0, z + 2], [x + 10, 0, z - 8]] : [[x - 14, 0, z + 2], [x + 4, 0, z + 2], [x + 14, 0, z - 10]], bends: [12, 12, 12] };
  if (kit.shape === "line") return { type: "line", points: small ? [[x - 2.5, 0, z + 0.4], [x + 0.8, 0, z + 0.4], [x + 2.4, 0, z - 1.4]] : [[x - 4, 0, z], [x + 4, 0, z]] };
  if (kit.shape === "area") return { type: "area", points: rectangle([x - 2.5, 0, z - 2], [x + 2.5, 0, z + 2]) };
  if (kit.shape === "face") return { type: "face", origin: [cm(x - l / 2), 0, z], angle: 0, length: l, height };
  return { type: "spot", position: [x, 0, z], angle: 0, size: [l, height, w] };
}

const rooms = new WeakMap<Kit, Map<string, number>>();

/** Metres of wall that a kit needs beside a door or window: the least without a warning in a trial wall. */
export function roomBeside(kit: Kit, params: Params): number {
  let known = rooms.get(kit);
  if (!known) rooms.set(kit, (known = new Map()));
  const key = JSON.stringify(params);
  let room = known.get(key);
  if (room === undefined) {
    const fits = (x: number): boolean => {
      const wall: FaceShape = { type: "face", origin: [0, 0, 0], length: 6, height: 2.6, openings: [{ x, y: 0, width: 1, height: 2, kind: "door" }] };
      return !generate(ready(kit), wall, { params }).warnings.some((w) => w.code === "opening-close");
    };
    room = [0.1, 0.2, 0.3].find(fits) ?? 0.4;
    known.set(key, room);
  }
  return room;
}

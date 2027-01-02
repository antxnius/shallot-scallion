// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { Checker } from "./check.ts";
import type { Result } from "./check.ts";
import { atan2Deg } from "./dmath.ts";
import { MAX_COORDINATE, resolveLimits } from "./limits.ts";
import type { AreaShape, FaceOpening, FaceShape, Limits, LineJoin, LineOpening, LineShape, RoadArm, Shape, SpotShape, Vec3 } from "./types.ts";

/** Round to whole centimetres, the precision used for generation and transport. */
export function toCentimetres(v: number): number {
  return Math.round(v * 100) / 100 || 0;
}

/** Bring an angle to 0..359.99 degrees in steps of 0.01. */
export function toAngle(degrees: number): number {
  const c = Math.round((degrees - 360 * Math.floor(degrees / 360)) * 100);
  return (c >= 36000 ? c - 36000 : c) / 100;
}

/** Places and directions of junctions are finer, or a seam would be seen between two roads. */
const fine = (v: number, digits: number): number => Math.round(v * digits) / digits || 0;
/** Most roads that meet in one junction. */
export const MAX_ARMS = 8;
/** Most cross-sections from the edge of a junction to one of its corners. */
export const MAX_LEAD = 24;
const MAX_BEND = 500;
const MAX_ROAD = 100;

const SHAPES = ["line", "face", "area", "spot"] as const;

/**
 * Check a shape from outside and return a clean copy, rounded to centimetres.
 * Generation always works on this copy, so sender and receiver of a placement agree.
 */
export function validateShape(value: unknown, options?: Partial<Limits>): Result<Shape> {
  const limits = resolveLimits(options);
  const c = new Checker();
  const size = limits.maxDimension;
  const cm = (v: unknown, path: string, min: number, max: number): number => toCentimetres(c.number(v, path, min, max));
  const point = (v: unknown, path: string): Vec3 => c.vector(v, path, 3, -MAX_COORDINATE, MAX_COORDINATE).map(toCentimetres) as Vec3;
  const points = (v: unknown, path: string, min: number, max: number): Vec3[] => (c.list(v, path, min, max) ?? []).map((p, i) => point(p, `${path}[${i}]`));
  // The direction is only rounded here. Made to length 1 and rounded again it would change with every check.
  const arm = (value: unknown, path: string): RoadArm | null => {
    const g = c.fields(value, path, ["at", "dir", "width", "left", "right", "inLeft", "inRight", "bay", "bayWidth"]);
    if (!g) return null;
    const dir = c.vector(g.dir, `${path}.dir`, 2, -1, 1).map((v) => fine(v, 100000)) as [number, number];
    if (Math.abs(dir[0]) + Math.abs(dir[1]) < 0.5) c.fail(`${path}.dir`, "must have the length 1");
    const lead = (v: unknown, name: string): [number, number, number, number, number][] =>
      Array.from(c.list(v, `${path}.${name}`, 1, MAX_LEAD) ?? [], (o, i) => {
        const [x, z, dx, dz, w] = c.vector(o, `${path}.${name}[${i}]`, 5, -MAX_COORDINATE, MAX_COORDINATE);
        if (!(Math.abs(dx) + Math.abs(dz) > 0.5 && Math.abs(dx) <= 1 && Math.abs(dz) <= 1)) c.fail(`${path}.${name}[${i}]`, "the direction must have the length 1");
        return [fine(x, 10000), fine(z, 10000), fine(dx, 100000), fine(dz, 100000), toCentimetres(Math.min(MAX_ROAD, Math.max(0, w)))];
      });
    const [inLeft, inRight, bay] = (["inLeft", "inRight", "bay"] as const).map((name) => (g[name] === undefined ? null : lead(g[name], name)));
    return {
      at: c.vector(g.at, `${path}.at`, 3, -MAX_COORDINATE, MAX_COORDINATE).map((v) => fine(v, 10000)) as Vec3,
      dir,
      width: cm(g.width, `${path}.width`, 0.1, MAX_ROAD),
      left: cm(g.left, `${path}.left`, 0, MAX_ROAD),
      right: cm(g.right, `${path}.right`, 0, MAX_ROAD),
      ...(inLeft?.length ? { inLeft } : {}),
      ...(inRight?.length ? { inRight } : {}),
      ...(bay?.length ? { bay, bayWidth: cm(g.bayWidth, `${path}.bayWidth`, 0.1, MAX_ROAD) } : {}),
    };
  };
  const extent = (pts: Vec3[], path: string): void => {
    for (let axis = 0; axis < 3; axis++) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of pts) {
        lo = Math.min(lo, p[axis]);
        hi = Math.max(hi, p[axis]);
      }
      if (hi - lo > size) return c.fail(path, `larger than ${size} m`, "too-large", { max: size });
    }
  };

  const raw = typeof value === "object" && value !== null ? (value as { type?: unknown }).type : undefined;
  const type = c.oneOf(raw, "type", SHAPES);
  if (c.errors.length) return c.result(null as never);

  if (type === "line") {
    const f = c.fields(value, "", ["type", "points", "closed", "smooth", "bends", "openings", "joins", "stretch", "room"]);
    if (!f) return c.result(null as never);
    const shape: LineShape = { type, points: points(f.points, "points", 2, limits.maxPoints) };
    extent(shape.points, "points");
    if (f.closed !== undefined && c.bool(f.closed, "closed")) shape.closed = true;
    if (f.smooth !== undefined && c.bool(f.smooth, "smooth")) shape.smooth = true;
    if (f.openings !== undefined) {
      const list = c.list(f.openings, "openings", 0, limits.maxOpenings) ?? [];
      const openings = list.flatMap((o, i): LineOpening[] => {
        const path = `openings[${i}]`;
        const g = c.fields(o, path, ["at", "width", "kind"]);
        if (!g) return [];
        return [
          {
            at: cm(g.at, `${path}.at`, 0, MAX_COORDINATE),
            width: cm(g.width, `${path}.width`, 0.01, size),
            kind: c.oneOf(g.kind, `${path}.kind`, ["gate", "gap"] as const),
          },
        ];
      });
      if (openings.length) shape.openings = openings;
    }
    if (f.bends !== undefined) {
      if (shape.smooth) c.fail("bends", "not possible together with smooth");
      const list = c.list(f.bends, "bends", shape.points.length, shape.points.length) ?? [];
      shape.bends = Array.from(list, (v, i) => cm(v, `bends[${i}]`, 0, MAX_BEND));
    }
    if (f.stretch !== undefined) {
      const [a, b] = c.vector(f.stretch, "stretch", 2, 0, MAX_ROAD).map((v) => fine(v, 10000));
      if (a || b) shape.stretch = [a, b];
    }
    if (f.room !== undefined) {
      const room = Array.from(c.list(f.room, "room", 0, limits.maxOpenings) ?? [], (o, i): [number, number, number] => {
        const [at, left, right] = c.vector(o, `room[${i}]`, 3, 0, MAX_COORDINATE * 10);
        return [fine(at, 10000), toCentimetres(Math.min(left, MAX_ROAD)), toCentimetres(Math.min(right, MAX_ROAD))];
      });
      if (room.some((r, i) => i > 0 && !(r[0] >= room[i - 1][0]))) c.fail("room", "must be sorted by distance");
      if (room.length) shape.room = room;
    }
    if (f.joins !== undefined) {
      const joins = Array.from(c.list(f.joins, "joins", 0, limits.maxOpenings) ?? [], (o, i): LineJoin | null => {
        const path = `joins[${i}]`;
        const g = c.fields(o, path, ["from", "to", "arms", "tight"]);
        if (!g) return null;
        const at = (v: unknown, name: string): number => fine(c.number(v, `${path}.${name}`, 0, MAX_COORDINATE * 10), 10000);
        const join: LineJoin = { from: at(g.from, "from"), to: at(g.to, "to") };
        if (g.arms !== undefined) join.arms = Array.from(c.list(g.arms, `${path}.arms`, 2, MAX_ARMS) ?? [], (v, k) => arm(v, `${path}.arms[${k}]`)).filter((a) => a !== null);
        if (g.tight !== undefined && c.bool(g.tight, `${path}.tight`)) join.tight = true;
        return join;
      }).filter((j) => j !== null);
      if (joins.length) shape.joins = joins;
    }
    return c.result(shape);
  }

  if (type === "face") {
    const f = c.fields(value, "", ["type", "origin", "angle", "direction", "length", "height", "openings"]);
    if (!f) return c.result(null as never);
    let angle = 0;
    if (f.angle !== undefined) angle = toAngle(c.number(f.angle, "angle", -1e6, 1e6));
    if (f.direction !== undefined) {
      if (f.angle !== undefined) c.fail("direction", "give either angle or direction, not both");
      const [x, z] = c.vector(f.direction, "direction", 2, -MAX_COORDINATE, MAX_COORDINATE);
      if (x === 0 && z === 0) c.fail("direction", "must not be zero");
      angle = toAngle(atan2Deg(-z, x));
    }
    const shape: FaceShape = {
      type,
      origin: point(f.origin, "origin"),
      angle,
      length: cm(f.length, "length", 0.01, size),
      height: cm(f.height, "height", 0.01, size),
    };
    if (f.openings !== undefined) {
      const list = c.list(f.openings, "openings", 0, limits.maxOpenings) ?? [];
      const openings = list.flatMap((o, i): FaceOpening[] => {
        const path = `openings[${i}]`;
        const g = c.fields(o, path, ["x", "y", "width", "height", "kind"]);
        if (!g) return [];
        return [
          {
            x: cm(g.x, `${path}.x`, 0, size),
            y: cm(g.y, `${path}.y`, 0, size),
            width: cm(g.width, `${path}.width`, 0.01, size),
            height: cm(g.height, `${path}.height`, 0.01, size),
            kind: c.oneOf(g.kind, `${path}.kind`, ["door", "window", "gap"] as const),
          },
        ];
      });
      if (openings.length) shape.openings = openings;
    }
    return c.result(shape);
  }

  if (type === "area") {
    const f = c.fields(value, "", ["type", "points", "holes", "avoid"]);
    if (!f) return c.result(null as never);
    const shape: AreaShape = { type, points: points(f.points, "points", 3, limits.maxPoints) };
    extent(shape.points, "points");
    let total = shape.points.length;
    if (f.holes !== undefined) {
      const holes: Vec3[][] = [];
      const list = c.list(f.holes, "holes", 0, 32) ?? [];
      for (let i = 0; i < list.length; i++) {
        const hole = points(list[i], `holes[${i}]`, 3, Math.max(0, limits.maxPoints - total));
        total += hole.length;
        // Together with the outline: a hole far away from it would still be followed by lines.
        extent([...shape.points, ...hole], `holes[${i}]`);
        if (hole.length) holes.push(hole);
      }
      if (holes.length) shape.holes = holes;
    }
    if (f.avoid !== undefined) {
      const list = c.list(f.avoid, "avoid", 0, limits.maxOpenings) ?? [];
      const avoid = list.map((a, i): Vec3 => {
        const p = point(a, `avoid[${i}]`);
        if (p[2] < 0) c.fail(`avoid[${i}][2]`, "the radius must not be negative");
        return p;
      });
      if (avoid.length) shape.avoid = avoid;
    }
    return c.result(shape);
  }

  const f = c.fields(value, "", ["type", "position", "angle", "size"]);
  if (!f) return c.result(null as never);
  const shape: SpotShape = {
    type,
    position: point(f.position, "position"),
    angle: f.angle === undefined ? 0 : toAngle(c.number(f.angle, "angle", -1e6, 1e6)),
    size: c.vector(f.size, "size", 3, 0.01, size).map(toCentimetres) as Vec3,
  };
  return c.result(shape);
}

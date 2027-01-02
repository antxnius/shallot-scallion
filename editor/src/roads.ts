// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Drawing and shaping roads, without a page: bends, places to dock to, and side roads that come along.

import { buildCurve } from "../../src/core/curve.ts";
import type { Curve } from "../../src/core/curve.ts";
import { roadSize } from "../../src/core/road-kit.ts";
import type { RoadSize } from "../../src/core/road-kit.ts";
import { defaultParams } from "../../src/index.ts";
import type { Kit, LineShape, Params, Shape, Vec3 } from "../../src/index.ts";
import { joinShapes, onGround } from "../../src/project/index.ts";
import type { Terrain } from "../../src/index.ts";
import { findKit, ready } from "./project.ts";
import type { Item, Project } from "./project.ts";

/** Radius of a new bend, in metres. Smaller ones are made where there is no room. */
export const NEW_BEND = 12;
/** An end this much beside the other road is still joined; see JOIN_MARGIN in src/project/roads.ts. */
const MARGIN = 0.25;
const MAX_RADIUS = 60;

const cm = (v: number): number => Math.round(v * 100) / 100 || 0;
const far = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

export const isRoad = (kit: Kit | undefined): boolean => !!kit && ready(kit).road !== null;

export const curveOf = (s: LineShape): Curve | null => buildCurve(s.points, s.closed === true, s.smooth === true, s.bends);

function sizeOf(project: Project, item: Item): RoadSize | null {
  const kit = findKit(project, item.kit);
  return kit && item.shape.type === "line" ? roadSize(ready(kit), { ...defaultParams(ready(kit).kit), ...item.params }) : null;
}

// ---------------------------------------------------------------------------------------------
// Points and bends

export const roadShape = (points: Vec3[], closed = false): LineShape => ({ type: "line", points, bends: points.map(() => NEW_BEND), ...(closed ? { closed: true } : {}) });

/** A new point in the list, with a radius if the line has any. */
export function withPoint(s: LineShape, index: number, p: Vec3): LineShape {
  const put = <T>(list: readonly T[], v: T): T[] => [...list.slice(0, index), v, ...list.slice(index)];
  return { ...s, points: put(s.points, p), ...(s.bends ? { bends: put(s.bends, NEW_BEND) } : {}) };
}

export function withoutPoint(s: LineShape, index: number): LineShape {
  const cut = <T>(list: readonly T[]): T[] => list.filter((_, i) => i !== index);
  return { ...s, points: cut(s.points), ...(s.bends ? { bends: cut(s.bends) } : {}) };
}

export function withBend(s: LineShape, index: number | "all", radius: number): LineShape {
  const old = s.bends ?? s.points.map(() => 0);
  return { ...s, bends: old.map((r, i) => (index === "all" || i === index ? radius : r)) };
}

/** What a bend really looks like, and how large it could be. Null if the line does not turn there. */
export function bendAt(s: LineShape, index: number): { radius: number; most: number } | null {
  const b = curveOf(s)?.bends?.find((x) => x.point === index);
  // The neighbours may leave less room than there is now, but never less than is used.
  return b && Math.abs(b.turn) >= 0.6 ? { radius: b.radius, most: Math.min(MAX_RADIUS, Math.max(b.most, b.radius)) } : null;
}

/** The first and last point of an open road. */
export function endOf(s: Shape, index: number): "start" | "end" | null {
  if (s.type !== "line" || s.closed) return null;
  return index === 0 ? "start" : index === s.points.length - 1 ? "end" : null;
}

// ---------------------------------------------------------------------------------------------
// Docking

function nearest(c: Curve, x: number, z: number): { x: number; z: number; away: number; right: boolean; at: number } {
  let best = { x, z, away: Infinity, right: false, at: 0 };
  for (let i = 0; i < c.dirs.length; i++) {
    const [a, b] = [c.points[i], c.points[i + 1]];
    const [dx, dz] = c.dirs[i];
    const l = c.at[i + 1] - c.at[i];
    const t = Math.max(0, Math.min(l, (x - a[0]) * dx + (z - a[2]) * dz));
    const [px, pz] = l > 0 ? [a[0] + ((b[0] - a[0]) * t) / l, a[2] + ((b[2] - a[2]) * t) / l] : [a[0], a[2]];
    const away = far(x, z, px, pz);
    if (away < best.away) best = { x: px, z: pz, away, right: dx * (z - pz) - dz * (x - px) > 0, at: c.at[i] + t };
  }
  return best;
}

/**
 * Where an end docks: the open end or the middle of a road under it. `wanted` is the same place on the
 * grid, so that the end slides along the other road in even steps.
 */
export function dock(project: Project, p: Vec3, wanted: Vec3, reach: number, except: string | null): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let score = Infinity;
  for (const item of project.items) {
    if (item.hidden || item.id === except || item.shape.type !== "line") continue;
    const size = sizeOf(project, item);
    const c = size && curveOf(item.shape);
    if (!c) continue;
    const n = nearest(c, p[0], p[2]);
    const side = Math.max(reach, size.half + (n.right ? size.right : size.left));
    if (n.away > side || n.away >= score) continue;
    score = n.away;
    best = nearest(c, wanted[0], wanted[2]);
    if (c.closed) continue;
    for (const e of [c.points[0], c.points[c.points.length - 1]]) if (far(p[0], p[2], e[0], e[2]) < Math.max(reach, size.half)) best = { x: e[0], z: e[2] };
  }
  return best && { x: cm(best.x), z: cm(best.z) };
}

// ---------------------------------------------------------------------------------------------
// Side roads come along

/** How far the drawn line has moved beside a place. */
function shift(a: LineShape, b: LineShape, x: number, z: number): [number, number] {
  if (a.points.length !== b.points.length) return [0, 0];
  const n = a.points.length;
  let best: [number, number] = [0, 0];
  let near = Infinity;
  for (let i = 0; i < (a.closed ? n : n - 1); i++) {
    const [p, q, r, s] = [a.points[i], a.points[(i + 1) % n], b.points[i], b.points[(i + 1) % n]];
    const l = (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2;
    const t = l > 0 ? Math.max(0, Math.min(1, ((x - p[0]) * (q[0] - p[0]) + (z - p[2]) * (q[2] - p[2])) / l)) : 0;
    const [px, pz] = [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t];
    const d = far(x, z, px, pz);
    if (d >= near) continue;
    near = d;
    best = [r[0] + (s[0] - r[0]) * t - px, r[2] + (s[2] - r[2]) * t - pz];
  }
  return best;
}

/**
 * All shapes after one road got a new one: ends of other roads that lay on it stay on it, and those
 * on these roads too. `before` is the project from before the change.
 */
export function follow(before: Project, id: string, next: Shape): Map<string, Shape> {
  const out = new Map<string, Shape>([[id, next]]);
  const todo = [id];
  for (let one = todo.shift(); one !== undefined; one = todo.shift()) {
    const item = before.items.find((i) => i.id === one);
    const now = out.get(one)!;
    const size = item && sizeOf(before, item);
    if (!size || item.shape.type !== "line" || now.type !== "line") continue;
    const [a, b] = [curveOf(item.shape), curveOf(now)];
    if (!a || !b) continue;
    for (const other of before.items) {
      if (other.hidden || out.has(other.id) || other.shape.type !== "line" || other.shape.closed || !sizeOf(before, other)) continue;
      const { points } = other.shape;
      const moved = points.slice();
      for (const k of [0, points.length - 1]) {
        const [x, y, z] = points[k];
        const n = nearest(a, x, z);
        if (n.away > size.half + (n.right ? size.right : size.left) + MARGIN) continue;
        const [dx, dz] = shift(item.shape, now, n.x, n.z);
        const m = nearest(b, n.x + dx, n.z + dz);
        if (far(m.x, m.z, n.x, n.z) < 0.005) continue;
        moved[k] = [cm(x + m.x - n.x), y, cm(z + m.z - n.z)];
      }
      if (moved.every((p, i) => p === points[i])) continue;
      out.set(other.id, { ...other.shape, points: moved });
      todo.push(other.id);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Settings

/** Settings for the next road: the same as the last one, but with plain ends. */
export function nextParams(kit: Kit, last: Params | null): Params {
  const base = defaultParams(ready(kit).kit);
  return last ? { ...base, ...Object.fromEntries(Object.entries(last).filter(([k]) => Object.hasOwn(base, k) && k !== "start" && k !== "end")) } : base;
}

/** The same road drawn the other way round. */
export const swapEnds = (p: Params): Params => ("start" in p && "end" in p ? { ...p, start: p.end, end: p.start } : p);

/** Settings that do nothing for now. */
export function idle(kit: Kit, params: Params, name: string): boolean {
  if (kit.id !== "town-road") return false;
  const { surface, pavement } = params;
  if (name === "line") return surface !== "asphalt";
  return name === "pavementWidth" && (pavement === "none" || (pavement === "auto" && surface === "earth"));
}

const SURFACES: Record<string, string> = { "dirt-path": "earth", "cobbled-street": "setts", "corduroy-road": "earth" };
export const canBecomeRoad = (kit: Kit): boolean => Object.hasOwn(SURFACES, kit.id);

/** An old path as a road, which can be shaped and joined. */
export function asRoad(item: Item, road: Kit): Item {
  const s = item.shape as LineShape;
  const width = Number(item.params.width ?? 3);
  return {
    ...item,
    kit: road.id,
    params: { ...defaultParams(ready(road).kit), surface: SURFACES[item.kit], width: Math.max(2, Math.min(12, Math.round(width * 10) / 10)), pavement: "none" },
    shape: { ...roadShape(s.points, s.closed), ...(s.smooth ? {} : { bends: s.points.map(() => 0) }) },
  };
}

/** Metres to the side for a copy, so that it lies beside the road. */
export function besideRoad(project: Project, item: Item): [number, number] {
  const size = sizeOf(project, item);
  const s = item.shape;
  if (!size || s.type !== "line") return [1, 1];
  const wide = Math.ceil(size.half * 2 + size.left + size.right + 1);
  const xs = s.points.map((p) => p[0]);
  const zs = s.points.map((p) => p[2]);
  const [w, d] = [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)];
  // Across the direction it mostly runs in. A bent road needs more room to get past itself.
  return w >= d ? [0, Math.ceil(wide + Math.min(d, 20) * 0.3)] : [Math.ceil(wide + Math.min(w, 20) * 0.3), 0];
}

// ---------------------------------------------------------------------------------------------
// Junctions for the picture

type Entry = { id: string; kit: Kit; params: Params; shape: Shape };

/** Shapes of all visible roads with their junctions, as placeProject() makes them. Kept until a road changes. */
export class RoadNet {
  private known: Entry[] = [];
  private terrain: Terrain | null = null;
  private shapes = new Map<string, LineShape>();

  private entries(project: Project): Entry[] {
    return project.items.flatMap((item) => {
      const kit = item.hidden ? undefined : findKit(project, item.kit);
      return kit && isRoad(kit) && item.shape.type === "line" ? [{ id: item.id, kit, params: item.params, shape: item.shape }] : [];
    });
  }

  private join(list: readonly Entry[], terrain: Terrain): Map<string, LineShape> {
    const shapes = joinShapes(list.map((e) => ({ kit: ready(e.kit), params: e.params, shape: onGround(e.shape, terrain, undefined, false) })), terrain);
    return new Map(list.map((e, i) => [e.id, shapes[i] as LineShape]));
  }

  update(project: Project, terrain: Terrain): ReadonlyMap<string, LineShape> {
    const list = this.entries(project);
    const same = terrain === this.terrain && list.length === this.known.length && list.every((e, i) => {
      const k = this.known[i];
      return e.id === k.id && e.kit === k.kit && e.params === k.params && e.shape === k.shape;
    });
    if (!same) {
      const old = this.shapes;
      this.shapes = this.join(list, terrain);
      // The same object for the same road, so that it is not built again.
      for (const [id, s] of this.shapes) {
        const o = old.get(id);
        if (o && terrain === this.terrain && JSON.stringify(o) === JSON.stringify(s)) this.shapes.set(id, o);
      }
      this.known = list;
      this.terrain = terrain;
    }
    return this.shapes;
  }

  /** With one more road that is being drawn. */
  with(project: Project, draft: Entry, terrain: Terrain): { draft: LineShape; changed: Map<string, LineShape> } {
    const now = this.update(project, terrain);
    const all = this.join([...this.known, draft], terrain);
    const changed = new Map([...all].filter(([id, s]) => id !== draft.id && JSON.stringify(s) !== JSON.stringify(now.get(id))));
    return { draft: all.get(draft.id)!, changed };
  }
}

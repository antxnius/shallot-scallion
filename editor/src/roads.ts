// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Drawing and shaping roads, without a page: bends, places to dock to, and side roads that come along.

import { buildCurve } from "../../src/core/curve.ts";
import type { Curve } from "../../src/core/curve.ts";
import { endStyle, roadSize } from "../../src/core/road-kit.ts";
import { turnRadius } from "../../src/core/road.ts";
import type { RoadSize } from "../../src/core/road-kit.ts";
import { defaultParams } from "../../src/index.ts";
import type { Kit, LineOpening, LineShape, Params, Shape, Vec3 } from "../../src/index.ts";
import { joinShapes, onGround } from "../../src/project/index.ts";
import type { Terrain } from "../../src/index.ts";
import { findKit, ready } from "./project.ts";
import type { Item, Project } from "./project.ts";
import { moveShape } from "./shapes.ts";

/** Radius of a new bend, in metres. Smaller ones are made where there is no room. */
export const NEW_BEND = 12;
/** An end this much beside the other road is still joined; see JOIN_MARGIN in src/project/roads.ts. */
const MARGIN = 0.25;
const MAX_RADIUS = 60;
/** A new bend does not run further past its point than this, or a sharp turn would end far from where it was drawn. */
const PAST = 5;

/** A road is not made shorter than this to separate it. */
const SHORTEST = 4;
/** What lies between two roads that are separated. */
const FREE = 0.5;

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

/** The radius a bend gets by itself: large, but smaller the sharper the road turns there. */
export function autoBend(points: readonly Vec3[], closed: boolean, i: number): number {
  const n = points.length;
  if (!closed && (i === 0 || i === n - 1)) return NEW_BEND;
  const [a, p, b] = [points[(i + n - 1) % n], points[i], points[(i + 1) % n]];
  const [ux, uz, vx, vz] = [p[0] - a[0], p[2] - a[2], b[0] - p[0], b[2] - p[2]];
  const turn = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
  const past = 1 / Math.max(1e-3, Math.cos(turn / 2)) - 1;
  return past * NEW_BEND <= PAST + 0.05 ? NEW_BEND : Math.max(0.1, Math.round((PAST / past) * 10) / 10);
}

const autos = (s: LineShape): boolean[] => (s.bends ?? []).map((r, i) => r === autoBend(s.points, s.closed === true, i));

/** Give the marked bends the radius that fits the line as it is now. */
function withAutos(s: LineShape, marks: readonly boolean[]): LineShape {
  return s.bends && marks.includes(true) ? { ...s, bends: s.bends.map((r, i) => (marks[i] ? autoBend(s.points, s.closed === true, i) : r)) } : s;
}

/** A road after its points were moved: bends that nobody has set keep fitting. */
export function retune(old: Shape, next: Shape): Shape {
  if (old.type !== "line" || next.type !== "line" || !old.bends || !next.bends || old.points.length !== next.points.length || (old.points === next.points && old.closed === next.closed)) return next;
  const was = old.bends;
  return withAutos(next, autos(old).map((auto, i) => auto && next.bends![i] === was[i]));
}

export const roadShape = (points: Vec3[], closed = false): LineShape => ({ type: "line", points, bends: points.map((_, i) => autoBend(points, closed, i)), ...(closed ? { closed: true } : {}) });

/** A new point in the list, with a radius if the line has any. */
export function withPoint(s: LineShape, index: number, p: Vec3): LineShape {
  const put = <T>(list: readonly T[], v: T): T[] => [...list.slice(0, index), v, ...list.slice(index)];
  return withAutos({ ...s, points: put(s.points, p), ...(s.bends ? { bends: put(s.bends, NEW_BEND) } : {}) }, put(autos(s), true));
}

export function withoutPoint(s: LineShape, index: number): LineShape {
  const cut = <T>(list: readonly T[]): T[] => list.filter((_, i) => i !== index);
  const { closed, ...rest } = s;
  // Two points make no loop any more, so it gets two ends again.
  return withAutos({ ...rest, ...(closed && s.points.length > 3 ? { closed } : {}), points: cut(s.points), ...(s.bends ? { bends: cut(s.bends) } : {}) }, cut(autos(s)));
}

/**
 * Where a new point between two others goes: on the road, about halfway between the middles of its bends.
 * On a straight piece it changes nothing, so it goes there unless that would be close to one of the points.
 */
export function between(s: Shape, index: number): Vec3 {
  const points = "points" in s ? s.points : [];
  const next = (index + 1) % points.length;
  const [a, b] = [points[index], points[next]];
  const bends = s.type === "line" && s.bends ? curveOf(s)?.bends : undefined;
  const l = far(a[0], a[2], b[0], b[2]);
  const put = (t: number, side = 0): Vec3 => [cm(a[0] + (b[0] - a[0]) * t - (b[2] - a[2]) * side), cm(a[1] + (b[1] - a[1]) * t), cm(a[2] + (b[2] - a[2]) * t + (b[0] - a[0]) * side)];
  if (!(l > 0)) return put(0.5);
  /** Half of a bend: what it takes of the straight piece, its radius, the side it turns to, and its length. */
  const half = (point: number): { tangent: number; radius: number; side: number; long: number } => {
    const x = bends?.find((q) => q.point === point);
    return x && x.tangent > 0 ? { tangent: x.tangent, radius: x.radius, side: Math.sign(x.turn), long: (x.radius * Math.abs(x.turn) * Math.PI) / 360 } : { tangent: 0, radius: 0, side: 0, long: 0 };
  };
  const [p, q] = [half(index), half(next)];
  const straight = Math.max(0, l - p.tangent - q.tangent);
  const total = p.long + straight + q.long;
  const mid = total / 2;
  const on = Math.max(p.long, Math.min(p.long + straight, mid));
  if (on >= total * 0.3 && on <= total * 0.7) return put((p.tangent + on - p.long) / l);
  // On the arc that reaches over the middle, measured from where it touches the straight piece.
  const [arc, along] = mid < p.long ? [p, p.long - mid] : [q, mid - p.long - straight];
  const angle = along / arc.radius;
  const ahead = arc.radius * Math.sin(angle);
  return put(mid < p.long ? (p.tangent - ahead) / l : (l - q.tangent + ahead) / l, (arc.side * arc.radius * (1 - Math.cos(angle))) / l);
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

/** A line that really goes round. With only two points it is built as an open one, whatever a file says. */
export const isLoop = (s: LineShape): boolean => s.closed === true && s.points.length > 2;

/** The first and last point of an open road. */
export function endOf(s: Shape, index: number): "start" | "end" | null {
  if (s.type !== "line" || isLoop(s)) return null;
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
export function dock(project: Project, p: Vec3, wanted: Vec3, reach: number, except: ReadonlySet<string>): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let score = Infinity;
  for (const item of project.items) {
    if (item.hidden || except.has(item.id) || item.shape.type !== "line") continue;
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

/**
 * The road itself and those that come along when it is moved, or when its point `index` is. Nothing
 * docks to them, or the end being dragged would hold on to what it pulls behind it.
 */
export function carried(before: Project, item: Item, index: number | null): Set<string> {
  const { shape } = item;
  const size = sizeOf(before, item);
  if (shape.type !== "line" || !size) return new Set([item.id]);
  if (index === null) return new Set(follow(before, item.id, moveShape(shape, 1, 1)).keys());
  const p = shape.points[index];
  const reach = size.half + Math.max(size.left, size.right) + MARGIN;
  const near = (other: Item): boolean => other.shape.type === "line" && !isLoop(other.shape) && !!p && !!sizeOf(before, other) && [other.shape.points[0], other.shape.points[other.shape.points.length - 1]].some((e) => far(e[0], e[2], p[0], p[2]) <= reach);
  return new Set([item.id, ...before.items.filter((i) => i.id !== item.id && near(i)).map((i) => i.id)]);
}

/**
 * Where an end docks to its own road. `rest` are the points without that end, `first` if it is the start.
 * The piece next to it does not count, a road cannot turn around that tightly.
 */
export function dockSelf(kit: Kit, params: Params, rest: Vec3[], first: boolean, p: Vec3, wanted: Vec3, reach: number): { x: number; z: number } | null {
  const size = rest.length > 1 ? roadSize(ready(kit), { ...defaultParams(ready(kit).kit), ...params }) : null;
  const c = size && curveOf(roadShape(rest));
  if (!c) return null;
  const clear = (size.half * 2 + size.left + size.right) * 1.5;
  const open = (n: { at: number }): boolean => (first ? n.at : c.total - n.at) > clear;
  const n = nearest(c, p[0], p[2]);
  if (n.away > Math.max(reach, size.half) || !open(n)) return null;
  const to = nearest(c, wanted[0], wanted[2]);
  const at = open(to) && to.away < size.half + 1 ? to : n;
  return { x: cm(at.x), z: cm(at.z) };
}

/** Gaps of a line that lost `gone` metres at its start and is `total` long now: they stay where they are in the world. */
function keptGaps(list: readonly LineOpening[], gone: number, total: number): LineOpening[] {
  return list.flatMap((o) => {
    const [from, to] = [Math.max(0, o.at - o.width / 2 - gone), Math.min(total, o.at + o.width / 2 - gone)];
    return to - from < 0.1 ? [] : [{ ...o, at: cm((from + to) / 2), width: cm(to - from) }];
  });
}

/**
 * The road with one end pulled back along its line, until it lies free beside all others and its own
 * middle part. Null if too little of it would be left.
 */
export function pulledBack(project: Project, id: string, end: "start" | "end"): LineShape | null {
  const item = project.items.find((i) => i.id === id);
  const size = item && sizeOf(project, item);
  if (!size || item.shape.type !== "line" || isLoop(item.shape)) return null;
  const s = item.shape;
  const c = curveOf(s);
  if (!c) return null;
  const others = project.items.flatMap((other) => {
    const q = other.hidden || other.id === id ? null : sizeOf(project, other);
    const line = q && curveOf(other.shape as LineShape);
    return q && line ? [{ line, side: q.half + Math.max(q.left, q.right) }] : [];
  });
  const whole = (size.half + Math.max(size.left, size.right)) * 2;
  const wide = whole / 2;
  // The part of its own line that is far enough away to be another road.
  const own = (at: number): { line: Curve; side: number }[] => {
    const keep = c.dirs.flatMap((_, i) => (end === "start" ? c.at[i] - at : at - c.at[i + 1]) > whole * 1.5 ? [i] : []);
    if (!keep.length) return [];
    const [a, b] = [keep[0], keep[keep.length - 1] + 1];
    return [{ line: { ...c, points: c.points.slice(a, b + 1), at: c.at.slice(a, b + 1), dirs: c.dirs.slice(a, b) }, side: wide }];
  };
  for (let back = 0.25; c.total - back >= SHORTEST; back += 0.25) {
    const at = end === "start" ? back : c.total - back;
    const i = Math.max(0, c.at.findIndex((v) => v >= at) - 1);
    const t = (at - c.at[i]) / (c.at[i + 1] - c.at[i] || 1);
    const [p, q] = [c.points[i], c.points[i + 1]];
    const [x, z] = [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t];
    const [dx, dz] = c.dirs[i];
    const list = [...others, ...own(at)];
    const free = [-1, -0.5, 0, 0.5, 1].every((k) => list.every((o) => nearest(o.line, x - dz * wide * k, z + dx * wide * k).away > o.side + FREE));
    if (!free) continue;
    // Points on the part that is gone go too.
    const kept = s.points.map((v, k) => ({ v, k, on: nearest(c, v[0], v[2]).at })).filter((v) => (end === "start" ? v.k > 0 && (v.on > at + 0.5 || v.k === s.points.length - 1) : v.k < s.points.length - 1 && (v.on < at - 0.5 || v.k === 0)));
    const old = s.points[end === "start" ? 0 : s.points.length - 1];
    const fresh = { v: [cm(x), old[1], cm(z)] as Vec3, k: -1, on: at };
    const all = end === "start" ? [fresh, ...kept] : [...kept, fresh];
    const next: LineShape = { ...s, points: all.map((v) => v.v), ...(s.bends ? { bends: all.map((v) => (v.k < 0 ? NEW_BEND : s.bends![v.k])) } : {}) };
    if (!s.openings) return next;
    const total = curveOf(next)?.total ?? c.total;
    const { openings: _old, ...bare } = next;
    const openings = keptGaps(s.openings, end === "start" ? c.total - total : 0, total);
    return openings.length ? { ...bare, openings } : bare;
  }
  return null;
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
 * on these roads too. `before` is the project from before the change. `map` says where a turned or
 * mirrored road has its places now.
 */
export function follow(before: Project, id: string, next: Shape, map?: (x: number, z: number) => [number, number]): Map<string, Shape> {
  const out = new Map<string, Shape>([[id, next]]);
  const todo = [id];
  for (let one = todo.shift(); one !== undefined; one = todo.shift()) {
    const item = before.items.find((i) => i.id === one);
    const now = out.get(one)!;
    const size = item && sizeOf(before, item);
    if (!size || item.shape.type !== "line" || now.type !== "line") continue;
    const [a, b] = [curveOf(item.shape), curveOf(now)];
    if (!a || !b) continue;
    // Without its first or last point the road ends earlier. What lay on the part that is gone stays where it is.
    const fewer = !b.closed && now.points.length < item.shape.points.length;
    for (const other of before.items) {
      if (other.hidden || out.has(other.id) || other.shape.type !== "line" || isLoop(other.shape) || !sizeOf(before, other)) continue;
      const { points } = other.shape;
      const moved = points.slice();
      for (const k of [0, points.length - 1]) {
        const [x, y, z] = points[k];
        const n = nearest(a, x, z);
        if (n.away > size.half + (n.right ? size.right : size.left) + MARGIN) continue;
        if (map && one === id) {
          const [mx, mz] = map(x, z);
          moved[k] = [cm(mx), y, cm(mz)];
          continue;
        }
        const [dx, dz] = shift(item.shape, now, n.x, n.z);
        const m = nearest(b, n.x + dx, n.z + dz);
        if (far(m.x, m.z, n.x, n.z) < 0.005) continue;
        if (fewer && (m.at < 0.01 || m.at > b.total - 0.01) && m.away > size.side) continue;
        moved[k] = [cm(x + m.x - n.x), y, cm(z + m.z - n.z)];
      }
      if (moved.every((p, i) => p === points[i])) continue;
      out.set(other.id, retune(other.shape, { ...other.shape, points: moved }));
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
  const flat = w >= d;
  const step = Math.ceil(wide + Math.min(flat ? d : w, 20) * 0.3);
  const along = Math.ceil((flat ? w : d) + wide);
  const across = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map((k): [number, number] => (flat ? [0, k * step] : [k * step, 0]));
  return freePlace(project, item.kit, item.params, s, [...across, ...(flat ? [[along, 0], [-along, 0]] : [[0, along], [0, -along]]) as [number, number][]]);
}

/** Metres to the side at which a road from the middle of the view does not lie on others. */
export const aroundHere = (project: Project, kit: string, params: Params, shape: LineShape): [number, number] =>
  freePlace(
    project,
    kit,
    params,
    shape,
    Array.from({ length: 81 }, (_, i): [number, number] => [((i % 9) - 4) * 8, (Math.floor(i / 9) - 4) * 8]).sort((a, b) => far(a[0], a[1], 0, 0) - far(b[0], b[1], 0, 0)),
  );

/** The turning places at the ends of a road, which are wider than it. */
function turningPlaces(project: Project, item: Item, size: RoadSize): { x: number; z: number; reach: number }[] {
  const kit = findKit(project, item.kit);
  const s = item.shape;
  if (!kit || s.type !== "line" || isLoop(s)) return [];
  const params = { ...defaultParams(ready(kit).kit), ...item.params };
  const reach = turnRadius(size.half) + Math.max(size.left, size.right);
  return (["start", "end"] as const).flatMap((end) => {
    const p = s.points[end === "start" ? 0 : s.points.length - 1];
    return endStyle(ready(kit), params, end) === "turn" ? [{ x: p[0], z: p[2], reach }] : [];
  });
}

/** The first of these places where the road does not touch another one, otherwise the one where it does so least. */
function freePlace(project: Project, kit: string, params: Params, shape: LineShape, places: readonly [number, number][]): [number, number] {
  const size = sizeOf(project, { id: "", kit, params, shape, seed: 1 });
  const c = size && curveOf(shape);
  if (!c) return places[0];
  const own = size.half + Math.max(size.left, size.right);
  const turns = turningPlaces(project, { id: "", kit, params, shape, seed: 1 }, size);
  const others = project.items.flatMap((item) => {
    const s = item.hidden ? null : sizeOf(project, item);
    const line = s && item.shape.type === "line" ? curveOf(item.shape) : null;
    if (!s || !line) return [];
    const [xs, zs] = [line.points.map((p) => p[0]), line.points.map((p) => p[2])];
    const side = s.half + Math.max(s.left, s.right);
    const ends = turningPlaces(project, item, s);
    const gap = Math.max(own, ...turns.map((p) => p.reach)) + Math.max(side, ...ends.map((p) => p.reach));
    return [{ line, side, turns: ends, box: [Math.min(...xs) - gap, Math.max(...xs) + gap, Math.min(...zs) - gap, Math.max(...zs) + gap] }];
  });
  // One place every two metres is enough, roads are wider.
  const spots: [number, number][] = [];
  for (let i = 0; i < c.dirs.length; i++) {
    const n = Math.max(1, Math.ceil((c.at[i + 1] - c.at[i]) / 2));
    for (let k = 0; k <= n; k++) spots.push([c.points[i][0] + ((c.points[i + 1][0] - c.points[i][0]) * k) / n, c.points[i][2] + ((c.points[i + 1][2] - c.points[i][2]) * k) / n]);
  }
  const near = (x: number, z: number, reach: number): boolean =>
    others.some((o) => x > o.box[0] && x < o.box[1] && z > o.box[2] && z < o.box[3] && (nearest(o.line, x, z).away < reach + o.side || o.turns.some((p) => far(x, z, p.x, p.z) < reach + p.reach)));
  let best = places[0];
  let least = Infinity;
  for (const place of places) {
    let hits = 0;
    for (const [sx, sz] of spots) {
      const [x, z] = [sx + place[0], sz + place[1]];
      if (near(x, z, own) && ++hits >= least) break;
    }
    for (const p of turns) if (near(p.x + place[0], p.z + place[1], p.reach)) hits++;
    if (hits >= least) continue;
    [best, least] = [place, hits];
    if (!hits) break;
  }
  return best;
}

// ---------------------------------------------------------------------------------------------
// Junctions for the picture

type Entry = { id: string; kit: Kit; params: Params; shape: Shape };

/** Metres of a road that are left out because it gives way to another one. */
const missing = (s: LineShape | undefined): number => (s?.joins ?? []).reduce((sum, j) => sum + (j.tight ? j.to - j.from : 0), 0);

/** Roads whose boxes are this close to each other may change each other. */
const NEAR = 30;

/** Shapes of all visible roads with their junctions, as placeProject() makes them. Kept until a road changes. */
export class RoadNet {
  private known: Entry[] = [];
  private terrain: Terrain | null = null;
  private shapes = new Map<string, LineShape>();
  /** What harms() found last, and for which state. */
  private harm: { id: string; shapes: ReadonlyMap<string, LineShape>; found: boolean } | null = null;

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
  with(project: Project, draft: Entry, terrain: Terrain): { draft: LineShape; changed: Map<string, LineShape>; harms: boolean } {
    const now = this.update(project, terrain);
    const all = this.join([...this.known, draft], terrain);
    const changed = new Map([...all].filter(([id, s]) => id !== draft.id && JSON.stringify(s) !== JSON.stringify(now.get(id))));
    return { draft: all.get(draft.id)!, changed, harms: [...changed].some(([id, s]) => missing(s) > missing(now.get(id)) + 0.5) };
  }

  /** Whether another road loses a piece only because of this one. */
  harms(id: string): boolean {
    if (this.harm?.id === id && this.harm.shapes === this.shapes) return this.harm.found;
    const box = (s: LineShape): number[] => [0, 2].flatMap((k) => [Math.min(...s.points.map((p) => p[k])), Math.max(...s.points.map((p) => p[k]))]);
    const own = this.shapes.get(id);
    const mine = own && box(own);
    // Mostly nothing is missing anywhere near, and there is nothing to find out.
    const hurt = [...this.shapes].filter(([other, s]) => {
      if (!mine || other === id || missing(s) <= 0.5) return false;
      const b = box(s);
      return b[0] < mine[1] + NEAR && b[1] > mine[0] - NEAR && b[2] < mine[3] + NEAR && b[3] > mine[2] - NEAR;
    });
    let found = false;
    if (hurt.length && this.terrain) {
      const without = this.join(this.known.filter((e) => e.id !== id), this.terrain);
      found = hurt.some(([other, s]) => missing(s) > missing(without.get(other)) + 0.5);
    }
    this.harm = { id, shapes: this.shapes, found };
    return found;
  }
}

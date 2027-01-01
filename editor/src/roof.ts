// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Finding houses made of walls, and the roof that fits on them.

import type { FaceShape, Kit, Node, Params, Shape, SpotShape, Terrain } from "../../src/index.ts";
import type { Item } from "./project.ts";
import { angleOf, distance } from "./shapes.ts";
import { faceEnd, groundBelow, houseGround } from "./terrain.ts";

/** Ends of walls closer than this touch each other. The same distance as in houseGround. */
const TOUCH = 0.35;
/** How far the walls of one side may be away from a straight line. */
const CROOKED = 0.2;
/** Cosine of the largest error of an angle, about 6 degrees. */
const STRAIGHT = 0.9945;
/** Lower walls are beds and pens, and a shorter side is no house. */
const SMALLEST = 1;
/** Beams and floors between two storeys may be this thick. */
const FLOOR = 0.5;
/** Steps per wall when looking for a way around, so that no project can make this slow. */
const STEPS = 400;
/** Walls looked at per corner, for the same reason. */
const CROWD = 16;

const cm = (v: number): number => Math.round(v * 100) / 100 || 0;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Four closed sides of walls on one storey. */
export type House = {
  /** Middle on the ground. */
  x: number;
  z: number;
  /** Direction of the longer side, 0 to 180. */
  angle: number;
  /** From wall centre to wall centre, `length` along the longer side. */
  length: number;
  width: number;
  /** Real heights of the foot and of the highest wall top. */
  foot: number;
  top: number;
  /** Height of the foot as drawn, without the ground. It tells the storeys apart, also on hills. */
  base: number;
  thickness: number;
};

type Wall = { a: [number, number]; b: [number, number]; length: number; foot: number; top: number; base: number; thickness: number };
/** One wall on the way around, entered at the end `at`; `side` counts the corners so far. */
type Step = { wall: number; at: 0 | 1; side: number };

// ---------------------------------------------------------------------------------------------
// Kits

const raised = (node: Node): boolean => node.type === "roof" && (node.base === undefined || /\bheight\b/.test(String(node.base)));

/** The roof nodes that make up the whole kit, not those on top of something else. */
function roofNodes(node: Node): Node[] {
  return node.type === "roof" ? [node] : node.type === "group" ? node.children.flatMap(roofNodes) : [];
}

/**
 * Whether a kit is a roof to put on walls: it says so by its tag, or it consists of a roof. A roof
 * that begins at the full height of its box stands on posts of its own, like that of a stall.
 */
export function isRoof(kit: Kit): boolean {
  if (kit.shape !== "spot") return false;
  const nodes = roofNodes(kit.root);
  return !nodes.some(raised) && (nodes.length > 0 || kit.tags?.includes("roof") === true);
}

function thicknessOf(item: Item, kit: Kit | undefined): number {
  const param = kit?.params?.thickness;
  if (param?.type === "number") return typeof item.params.thickness === "number" ? item.params.thickness : param.default;
  return kit?.defaultSize?.[2] ?? 0.2;
}

// ---------------------------------------------------------------------------------------------
// Houses

/** Every closed rectangle of visible walls. A side may consist of several walls in a row. */
export function findHouses(items: readonly Item[], kitOf: (id: string) => Kit | undefined, terrain: Terrain): House[] {
  const ground = houseGround(items.map((i) => i.shape), terrain);
  const walls: Wall[] = [];
  for (const item of items) {
    const s = item.shape;
    if (item.hidden || s.type !== "face") continue;
    const foot = s.origin[1] + (ground.get(s) ?? groundBelow(s, terrain));
    walls.push({ a: [s.origin[0], s.origin[2]], b: faceEnd(s as FaceShape), length: s.length, foot, top: foot + s.height, base: s.origin[1], thickness: thicknessOf(item, kitOf(item.kit)) });
  }
  const end = (w: number, at: 0 | 1): [number, number] => (at ? walls[w].b : walls[w].a);
  // Walls above each other are different storeys.
  const beside = (p: Wall, q: Wall): boolean => Math.min(p.top, q.top) - Math.max(p.foot, q.foot) > Math.min(p.top - p.foot, q.top - q.foot) / 2;
  const touching = walls.map((p, i) =>
    ([0, 1] as const).map((at) => {
      const [x, z] = end(i, at);
      return walls.flatMap((q, k) => (k === i || !beside(p, q) ? [] : ([0, 1] as const).filter((e) => distance(x, z, ...end(k, e)) < TOUCH).map((e) => ({ wall: k, at: e })))).slice(0, CROWD);
    }),
  );
  /** Unit direction of a wall on the way around. */
  const heading = ({ wall, at }: { wall: number; at: 0 | 1 }): [number, number] => {
    const [from, to] = [end(wall, at), end(wall, at ? 0 : 1)];
    const l = Math.max(0.01, walls[wall].length);
    return [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
  };

  const out = new Map<string, House>();
  walls.forEach((_, first) => {
    for (const at of [0, 1] as const) {
      let steps = STEPS;
      const way: Step[] = [{ wall: first, at, side: 0 }];
      // Corners come before going straight on: of two rooms side by side, each is found alone.
      const go = (): boolean => {
        const last = way[way.length - 1];
        const [dx, dz] = heading(last);
        const next = touching[last.wall][last.at ? 0 : 1].map((n) => {
          const [ex, ez] = heading(n);
          return { ...n, side: last.side + (dx * ez - dz * ex > STRAIGHT ? 1 : dx * ex + dz * ez > STRAIGHT ? 0 : 9) };
        });
        for (const n of next.filter((s) => s.side <= 4).sort((p, q) => q.side - p.side)) {
          if (n.wall === first && n.at === at && n.side === 4) return true;
          if (steps-- <= 0) return false;
          if (way.some((s) => s.wall === n.wall)) continue;
          way.push(n);
          if (go()) return true;
          way.pop();
        }
        return false;
      };
      if (!go()) continue;
      const key = way.map((s) => s.wall).sort((p, q) => p - q).join();
      if (out.has(key)) continue;
      const house = measure(way, walls, heading);
      if (house) out.set(key, house);
    }
  });
  return [...out.values()];
}

/** The rectangle through the middle of the walls, or null if they are too crooked or too small for it. */
function measure(way: Step[], walls: Wall[], heading: (s: Step) => [number, number]): House | null {
  let [dx, dz] = [0, 0];
  for (const s of way) {
    // Turned back by the corners so far, all walls point the same way.
    let [x, z] = heading(s);
    for (let k = 0; k < s.side % 4; k++) [x, z] = [z, -x];
    dx += x * walls[s.wall].length;
    dz += z * walls[s.wall].length;
  }
  const l = Math.sqrt(dx * dx + dz * dz);
  [dx, dz] = [dx / l, dz / l];
  const lines: number[] = [];
  for (const side of [0, 1, 2, 3]) {
    const own = way.filter((s) => s.side % 4 === side).map((s) => walls[s.wall]);
    const off = ([x, z]: [number, number]): number => (side % 2 ? x * dx + z * dz : z * dx - x * dz);
    const sum = own.reduce((t, w) => t + w.length, 0);
    const line = own.reduce((t, w) => t + ((off(w.a) + off(w.b)) / 2) * w.length, 0) / sum;
    if (own.some((w) => Math.abs(off(w.a) - line) > CROOKED || Math.abs(off(w.b) - line) > CROOKED)) return null;
    lines.push(line);
  }
  const [length, width] = [lines[1] - lines[3], lines[2] - lines[0]];
  const own = way.map((s) => walls[s.wall]);
  const foot = Math.min(...own.map((w) => w.foot));
  const top = Math.max(...own.map((w) => w.top));
  if (!(Math.min(length, width, top - foot) >= SMALLEST)) return null;
  const [u, v] = [(lines[1] + lines[3]) / 2, (lines[0] + lines[2]) / 2];
  const along = length >= width;
  return {
    x: u * dx - v * dz,
    z: u * dz + v * dx,
    angle: (along ? angleOf(0, 0, dx, dz) : angleOf(0, 0, -dz, dx)) % 180,
    length: Math.max(length, width),
    width: Math.min(length, width),
    foot,
    top,
    base: Math.min(...own.map((w) => w.base)),
    thickness: Math.max(...own.map((w) => w.thickness)),
  };
}

// ---------------------------------------------------------------------------------------------
// Pointing at a house

/** A place or direction in the own directions of a house. */
function turned(h: House, x: number, z: number): [number, number] {
  const a = (h.angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return [x * c - z * s, x * s + z * c];
}

/** Whether a place is inside the outline, which lies `out` outside the middle of the walls. */
function inside(h: House, x: number, z: number, out = h.thickness / 2): boolean {
  const [u, v] = turned(h, x - h.x, z - h.z);
  return Math.abs(u) <= h.length / 2 + out && Math.abs(v) <= h.width / 2 + out;
}

/** Whether a place is between the walls, not on them. */
const between = (h: House, x: number, z: number): boolean => inside(h, x, z, -h.thickness / 2);

/** Places spread evenly over a house, given as shares of its length and width. */
function spread(h: House, shares: readonly number[]): [number, number][] {
  const a = (h.angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return shares.flatMap((p) => shares.map((q): [number, number] => [h.x + p * h.length * c + q * h.width * s, h.z - p * h.length * s + q * h.width * c]));
}

const area = (h: House): number => h.length * h.width;
const tall = (h: House): number => h.top - h.foot;

/** Whether all of `o` lies within the walls of `h`, on any storey. */
const within = (o: House, h: House): boolean => area(o) < area(h) && spread(o, [-0.5, 0.5]).every(([x, z]) => inside(h, x, z));

/** Whether `h` has the house `o` standing inside it, on the same floor. */
const holds = (h: House, o: House): boolean => within(o, h) && o.base - h.base < tall(h) / 2 && h.base - o.base < tall(o) / 2;

/** Whether `o` is the next storey on `h`: it begins at the top of its walls and covers more than half of it. */
function standsOn(o: House, h: House): boolean {
  const up = o.base - h.base;
  if (up <= tall(h) / 2 || up > tall(h) + FLOOR) return false;
  const places = spread(h, [-0.375, -0.125, 0.125, 0.375]);
  return places.filter(([x, z]) => inside(o, x, z, 0)).length > places.length / 2;
}

/** The highest storey of the same building. */
function highest(houses: readonly House[], h: House): House {
  const next = houses.filter((o) => standsOn(o, h));
  return next.length ? highest(houses, next.reduce((best, o) => (o.top > best.top ? o : best))) : h;
}

/** The innermost house at a place on the ground. The ground of a yard with a house in it is no house. */
export function houseOver(houses: readonly House[], x: number, z: number): House | null {
  const here = houses.filter((o) => inside(o, x, z));
  if (!here.length) return null;
  const h = here.reduce((best, o) => (area(o) < area(best) ? o : best));
  return between(h, x, z) && houses.some((o) => holds(h, o)) ? null : highest(houses, h);
}

type Place = { x: number; y: number; z: number };

/**
 * The house seen under the pointer, not further away than `far`. The direction has the length 1. Around
 * a yard with houses in it, only the walls count themselves: whoever looks over them means what is inside.
 */
export function houseSeen(houses: readonly House[], from: Place, direction: Place, far = Infinity): House | null {
  const hits: { h: House; enter: number; over: boolean; ground: boolean }[] = [];
  for (const h of houses) {
    const [ou, ov] = turned(h, from.x - h.x, from.z - h.z);
    const [du, dv] = turned(h, direction.x, direction.z);
    const [a, b] = [(h.length + h.thickness) / 2, (h.width + h.thickness) / 2];
    let [enter, leave] = [0, Infinity];
    for (const [o, d, lo, hi] of [[ou, du, -a, a], [ov, dv, -b, b], [from.y, direction.y, h.foot, h.top]]) {
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) leave = -1;
        continue;
      }
      enter = Math.max(enter, Math.min((lo - o) / d, (hi - o) / d));
      leave = Math.min(leave, Math.max((lo - o) / d, (hi - o) / d));
    }
    if (enter > leave || enter >= far) continue;
    const open = (t: number): boolean => between(h, from.x + direction.x * t, from.z + direction.z * t);
    const over = open(enter);
    hits.push({ h, enter, over, ground: over && open(Math.min(leave, far)) });
  }
  const meant = hits.filter(({ h, over, ground }) => {
    if (ground && houses.some((o) => holds(h, o))) return false;
    // A house that looks over the wall is meant even through the wall.
    return !hits.some(({ h: o }) => (over ? within(o, h) : holds(h, o) && o.top > h.top));
  });
  return meant.length ? highest(houses, meant.reduce((best, hit) => (hit.enter < best.enter ? hit : best)).h) : null;
}

// ---------------------------------------------------------------------------------------------
// The roof

/** Height of the ridge above the walls: as steep as the kit shows itself. */
function ridge(kit: Kit, depth: number): number {
  const [l, height, w] = kit.defaultSize ?? [2, 1, 2];
  return Math.max(0.3, cm(Math.round((depth * height) / Math.min(l, w) / 0.05) * 0.05));
}

/**
 * The roof for a house. `quarter` turns it by steps of 90 degrees, which always fit. `shapes` are all
 * shapes of the project: the height is such that the roof sits on the walls once it is one of them.
 */
export function roofFor(kit: Kit, h: House, shapes: readonly Shape[], terrain: Terrain, quarter = 0): SpotShape {
  const size: [number, number] = quarter % 2 ? [h.width, h.length] : [h.length, h.width];
  const roof: SpotShape = { type: "spot", position: [cm(h.x), cm(h.top), cm(h.z)], angle: (h.angle + quarter * 90) % 360, size: [cm(size[0]), ridge(kit, h.width), cm(size[1])] };
  // A trial at a height of an upper storey, as houseGround looks at those only.
  const trial: SpotShape = { ...roof, position: [roof.position[0], Math.max(SMALLEST, h.top - h.foot), roof.position[2]] };
  return { ...roof, position: [roof.position[0], cm(h.top - (houseGround([...shapes, trial], terrain).get(trial) ?? groundBelow(roof, terrain))), roof.position[2]] };
}

/** The settings with the thickness of the walls below, if the kit asks for it. */
export function roofParams(kit: Kit, h: House, params: Params): Params {
  const p = kit.params?.wallThickness;
  return p?.type === "number" ? { ...params, wallThickness: cm(clamp(h.thickness, p.min, p.max)) } : params;
}

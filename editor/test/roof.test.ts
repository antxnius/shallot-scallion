// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Houses made of walls and the roof that fits on them. Run: node --test editor/test/roof.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultParams, generate } from "../../src/index.ts";
import type { FaceShape, Kit, Params, Shape, SpotShape } from "../../src/index.ts";
import { builtinKit, builtinKits } from "../../src/kits/index.ts";
import { demoProject } from "../src/demo.ts";
import { makeItem, ready } from "../src/project.ts";
import type { Item } from "../src/project.ts";
import { findHouses, houseOver, houseSeen, isRoof, roofFor, roofParams } from "../src/roof.ts";
import { wallBetween } from "../src/shapes.ts";
import { hills, houseGround, onGround, terrainOf } from "../src/terrain.ts";

const flat = terrainOf("flat");
const roofKit = builtinKit("gable-roof")!;
const near = (a: number, b: number, what: string, by = 0.02): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);

type Options = { height?: number; y?: number; kit?: string; params?: Params };
function wall(a: [number, number], b: [number, number], { height = 2.5, y = 0, kit = "timber-frame-wall", params }: Options = {}): Item {
  const k = builtinKit(kit)!;
  return makeItem(k, { ...wallBetween([a[0], 0, a[1]], [b[0], 0, b[1]], height), origin: [a[0], y, a[1]] }, 1, { ...defaultParams(ready(k).kit), ...params });
}

/** Walls around a rectangle, turned around the middle. */
function box(x: number, z: number, l: number, w: number, degrees = 0, options: Options = {}): Item[] {
  const a = (degrees * Math.PI) / 180;
  const at = (u: number, v: number): [number, number] => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)];
  const c = [at(-l / 2, w / 2), at(l / 2, w / 2), at(l / 2, -w / 2), at(-l / 2, -w / 2)];
  return c.map((p, i) => wall(p, c[(i + 1) % 4], options));
}

const houses = (items: Item[], terrain = flat): ReturnType<typeof findHouses> => findHouses(items, builtinKit, terrain);
const shapes = (items: Item[]): Shape[] => items.map((i) => i.shape);

test("four walls are a house at any angle, in any order and drawn in any direction", () => {
  for (const degrees of [0, 15, 45, 90, 123, 200, 359]) {
    const [a, b, c, d] = box(3, -2, 7, 5, degrees);
    const s = c.shape as FaceShape;
    const other = { ...c, shape: wallBetween([...wallEnd(s)], s.origin, s.height) };
    const found = houses([d, other, a, b]);
    assert.equal(found.length, 1, `${degrees}`);
    const r = roofFor(roofKit, found[0], shapes([a, b, c, d]), flat);
    near(r.position[0], 3, "x");
    near(r.position[2], -2, "z");
    assert.equal(r.position[1], 2.5);
    near(r.size[0], 7, "length");
    near(r.size[2], 5, "width");
    assert.equal(r.size[1], 2.5);
    const off = ((r.angle! - degrees) % 180 + 180) % 180;
    near(Math.min(off, 180 - off), 0, "angle", 0.3);
  }
});

function wallEnd(s: FaceShape): [number, number, number] {
  const a = ((s.angle ?? 0) * Math.PI) / 180;
  return [s.origin[0] + Math.cos(a) * s.length, 0, s.origin[2] - Math.sin(a) * s.length];
}

test("open, crooked, hidden and very low walls are no house", () => {
  const walls = box(0, 0, 6, 4);
  assert.equal(houses(walls).length, 1);
  assert.equal(houses(walls.slice(1)).length, 0);
  assert.equal(houses([{ ...walls[0], hidden: true }, ...walls.slice(1)]).length, 0);
  assert.equal(houses(box(0, 0, 6, 4, 0, { height: 0.6 })).length, 0);
  assert.equal(houses([wall([0, 0], [6, 0]), wall([6, 0], [5, -4]), wall([5, -4], [1, -4]), wall([1, -4], [0, 0])]).length, 0);
  // A gap of 0.3 m still counts as touching, one of 0.5 m does not.
  const gap = (g: number): Item[] => [wall([0, 0], [6 - g, 0]), ...[[[6, 0], [6, -4]], [[6, -4], [0, -4]], [[0, -4], [0, 0]]].map(([a, b]) => wall(a as [number, number], b as [number, number]))];
  assert.equal(houses(gap(0.3)).length, 1);
  assert.equal(houses(gap(0.5)).length, 0);
});

test("a side may consist of several walls, and the highest wall counts", () => {
  const c: [number, number][] = [[0, 0], [2, 0], [5, 0], [8, 0], [8, -3], [8, -5], [0, -5]];
  const items = c.map((p, i) => wall(p, c[(i + 1) % c.length], { height: i === 4 ? 3.1 : 2.4 }));
  const [h, ...rest] = houses(items);
  assert.equal(rest.length, 0);
  near(h.length, 8, "length");
  near(h.width, 5, "width");
  assert.equal(roofFor(roofKit, h, shapes(items), flat).position[1], 3.1);
});

test("two rooms with a wall between them are two houses, each found under the pointer", () => {
  const items = [wall([0, 0], [4, 0]), wall([4, 0], [9, 0]), wall([9, 0], [9, -4]), wall([9, -4], [4, -4]), wall([4, -4], [0, -4]), wall([0, -4], [0, 0]), wall([4, 0], [4, -4])];
  const found = houses(items);
  assert.equal(found.length, 2);
  near(houseOver(found, 1, -2)!.x, 2, "left");
  near(houseOver(found, 7, -2)!.x, 6.5, "right");
  assert.equal(houseOver(found, 12, 0), null);
});

test("the roof goes to the highest storey", () => {
  const items = [...box(0, 0, 6, 4), ...box(0, 0, 6, 4, 0, { y: 2.5, height: 2.2 })];
  const found = houses(items);
  assert.equal(found.length, 2);
  const h = houseSeen(found, { x: 0, y: 1, z: 20 }, { x: 0, y: 0, z: -1 })!;
  near(h.top, 4.7, "top");
  assert.equal(roofFor(roofKit, h, shapes(items), flat).position[1], 4.7);
});

/** What is seen from a place when looking at another one. The ground is at 0. */
function seen(found: ReturnType<typeof findHouses>, eye: [number, number, number], at: [number, number, number]): ReturnType<typeof houseSeen> {
  const d = at.map((v, i) => v - eye[i]);
  const l = Math.hypot(...d);
  const far = d[1] < 0 ? (eye[1] * l) / -d[1] + 0.01 : Infinity;
  return houseSeen(found, { x: eye[0], y: eye[1], z: eye[2] }, { x: d[0] / l, y: d[1] / l, z: d[2] / l }, far);
}

test("in a walled yard the roof goes to the house that is pointed at", () => {
  const yard = box(0, 0, 30, 20, 0, { kit: "stone-wall", height: 1.5 });
  const eye: [number, number, number] = [0, 14, 28];
  for (const right of [2.5, 3.5]) {
    const two = [...box(-8, 0, 6, 4), ...box(8, 0, 6, 4, 0, { height: right })];
    for (const items of [[...yard, ...two], [...two, ...yard]]) {
      const found = houses(items);
      assert.equal(found.length, 3);
      for (const x of [-8, 8]) {
        for (const at of [[x, 1, 2], [x, 0.2, 2], [x, 2.3, 2], [x, 0, 0]] as [number, number, number][]) near(seen(found, eye, at)!.x, x, `${at}`);
        near(houseOver(found, x, 0)!.x, x, "without pointing");
      }
      for (const [x, z] of [[0, 7], [8, 5], [0, 0], [-8, 6]]) {
        assert.equal(seen(found, eye, [x, 0, z]), null, `ground at ${x}, ${z}`);
        assert.equal(houseOver(found, x, z), null, `ground at ${x}, ${z}`);
      }
      near(seen(found, eye, [0, 1, 10.22])!.length, 30, "the wall of the yard");
      near(seen(found, eye, [0, 1, -9.78])!.length, 30, "its far wall");
      near(seen(found, [8, 1.2, 28], [8, 1.1, 2])!.x, 8, "a house that looks over the wall");
    }
  }
  const [empty] = houses(yard);
  assert.equal(seen([empty], eye, [0, 0, 7]), empty, "without a house in it, it is one itself");
});

test("a yard on a hill is no house either", () => {
  const slope = { height: (x: number) => x * 0.3 };
  const items = [...box(0, 0, 30, 20, 0, { kit: "stone-wall", height: 1.5 }), ...box(8, 0, 6, 4), ...box(-8, 0, 6, 4)];
  const found = houses(items, slope);
  assert.equal(found.length, 3);
  for (const x of [-8, 8]) near(houseOver(found, x, 0)!.x, x, "house");
  assert.equal(houseOver(found, 0, 7), null);
});

test("the walls of a hall mean the hall, even with a room behind them", () => {
  const found = houses([...box(0, 0, 12, 10), ...box(2, 0, 4, 3)]);
  assert.equal(found.length, 2);
  near(seen(found, [2, 1.5, 20], [2, 1, 5])!.length, 12, "hall");
  near(seen(found, [2, 12, 10], [2, 1, 1.5])!.length, 4, "room");
});

test("only a storey that stands on the walls takes the roof", () => {
  const top = (items: Item[]): number => houseOver(houses(items), 1, 1)!.top;
  const low = box(0, 0, 8, 6);
  near(top([...low, ...box(0, 0, 8.6, 6.6, 0, { y: 2.5 })]), 5, "wider");
  near(top([...low, ...box(0, 0, 8, 6, 0, { y: 2.8 }), ...box(0, 0, 7, 5, 0, { y: 5.3 })]), 7.8, "two storeys and a beam between");
  near(top([...box(-2, 0, 4, 6), ...box(2, 0, 4, 6), ...box(0, 0, 8, 6, 0, { y: 2.5 })]), 5, "a hall above two rooms");
  // The roof of the whole house is meant here, not one on the small tower.
  near(top([...low, ...box(-2.5, -1.5, 2, 2, 0, { y: 2.5 })]), 2.5, "a tower beside");
  near(seen(houses([...low, ...box(0, 0, 8, 6, 0, { y: 9 })]), [0, 1, 20], [0, 1, 3])!.top, 2.5, "something far above");
});

test("the house in front is meant, not the ground or the house behind it", () => {
  const found = houses([...box(0, 0, 6, 4, 30), ...box(0, -10, 6, 4)]);
  const eye = { x: 0, y: 1.5, z: 20 };
  near(houseSeen(found, eye, { x: 0, y: 0, z: -1 })!.z, 0, "front");
  near(houseSeen(found, { x: 0, y: 1.5, z: -30 }, { x: 0, y: 0, z: 1 })!.z, -10, "from the other side");
  assert.equal(houseSeen(found, eye, { x: 0, y: 0, z: -1 }, 10), null, "a hill in front");
  assert.equal(houseSeen(found, eye, { x: 0, y: 1, z: 0 }), null, "the sky");
  assert.equal(houseSeen(found, eye, { x: 0, y: 0, z: 1 }), null, "behind the camera");
});

test("the thickness of the walls goes to the roof, within its limits", () => {
  const params = (items: Item[]): Params => roofParams(roofKit, houses(items)[0], defaultParams(ready(roofKit).kit));
  assert.equal(params(box(0, 0, 6, 4)).wallThickness, 0.2);
  assert.equal(params(box(0, 0, 6, 4, 0, { kit: "stone-wall" })).wallThickness, 0.44);
  assert.equal(params(box(0, 0, 6, 4, 0, { kit: "stone-wall", params: { thickness: 0.56 } })).wallThickness, 0.56);
  const without: Kit = { ...roofKit, params: {} };
  assert.deepEqual(roofParams(without, houses(box(0, 0, 6, 4))[0], {}), {});
});

test("quarter turns keep the fit", () => {
  const items = box(1, 1, 7, 5, 20);
  const [h] = houses(items);
  const corners = (r: SpotShape): string[] => {
    const a = (r.angle! * Math.PI) / 180;
    return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([u, v]) => {
      const [x, z] = [(u * r.size[0]) / 2, (v * r.size[2]) / 2];
      return [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)].map((n) => (Math.round(n * 10) / 10 || 0).toFixed(1)).join();
    }).sort();
  };
  const first = corners(roofFor(roofKit, h, shapes(items), flat));
  for (const q of [1, 2, 3]) assert.deepEqual(corners(roofFor(roofKit, h, shapes(items), flat, q)), first);
});

test("on hills the roof sits exactly on the walls, also next to other houses", () => {
  // The boxes around these two turned houses overlap, so houseGround sees the second under both.
  const items = [...box(0, 0, 8, 4, 45), ...box(5.5, 5.5, 8, 4, 45), ...box(20, 9, 6, 5, 10), ...box(20, 9, 6, 5, 10, { y: 2.5 })];
  const found = houses(items, hills);
  assert.equal(found.length, 4);
  for (const h of found) {
    const roof = roofFor(roofKit, h, shapes(items), hills);
    const real = onGround(roof, hills, houseGround([...shapes(items), roof], hills).get(roof)) as SpotShape;
    near(real.position[1], h.top, "height", 0.011);
  }
});

test("only roofs are put on walls: not stalls, but copies of the roof", () => {
  assert.deepEqual(builtinKits.filter(isRoof).map((k) => k.id), ["gable-roof"]);
  assert.ok(isRoof({ ...roofKit, id: "my-roof", tags: [] }), "by its shape");
  assert.ok(isRoof({ ...builtinKit("shelf")!, id: "odd-roof", tags: ["roof"] }), "by its tag");
  const stall: Kit = { ...roofKit, id: "my-stall", tags: [], root: { type: "group", children: [{ type: "roof", style: "gable", base: "height - 0.5" }] } };
  assert.ok(!isRoof(stall));
});

test("many walls at one place do not make the search slow", () => {
  const items = Array.from({ length: 500 }, (_, i) => wall([0, 0], [Math.cos(i * 1.57) * (0.3 + (i % 5)), Math.sin(i * 1.57) * (0.3 + (i % 5))]));
  const start = performance.now();
  houses(items);
  const time = performance.now() - start;
  assert.ok(time < 1500, `${time} ms`);
});

test("the roof of the sample yard is steep and fits its house", () => {
  const { items } = demoProject("Yard");
  const roof = items.find((i) => i.kit === "gable-roof")!;
  const [h] = houses([...items]);
  assert.deepEqual(roof.shape, { type: "spot", position: [0, 2.5, -3.25], angle: 0, size: [6, 2.25, 4.5] });
  assert.deepEqual(roof.shape, roofFor(roofKit, h, shapes([...items]), flat));
  const layout = generate(ready(roofKit), roof.shape, { seed: roof.seed, params: roof.params });
  assert.deepEqual(layout.warnings, []);
  near(layout.bounds!.max[1], 2.5 + 2.25, "ridge with its thatch", 0.5);
});

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { createPlacement, decodePlacement, encodePlacement, generate, prepareKit, validateKit, validateShape } from "../../src/core/index.ts";
import type { Layout, LineShape, Vec3 } from "../../src/core/index.ts";
import { buildCurve } from "../../src/core/curve.ts";
import { fillLoop } from "../../src/core/road-mesh.ts";
import { townRoad } from "../../src/kits/line/town-road.ts";
import { fence, straightLine } from "./fixtures.ts";

const kit = prepareKit(townRoad);
const hills = { height: (x: number, z: number): number => 0.002 * x * z + 0.0015 * x * x - 0.001 * z * z };
const line = (points: Vec3[], more: Partial<LineShape> = {}): LineShape => ({ type: "line", points, ...more });
const codes = (l: Layout): string[] => l.warnings.map((w) => w.code);

test("bends become arcs without a kink, and never larger than there is room for", () => {
  const points: Vec3[] = [[0, 0, 0], [20, 0, 0], [20, 0, 10], [40, 0, 10]];
  const c = buildCurve(points, false, false, [0, 5, 50, 0])!;
  assert.equal(c.bends!.length, 2);
  assert.ok(Math.abs(c.bends![0].radius - 5) < 1e-9);
  // The second one gets what the first leaves of the piece between them.
  assert.ok(Math.abs(c.bends![1].radius - 5) < 1e-9, String(c.bends![1].radius));
  for (let i = 1; i < c.dirs.length; i++) {
    const [a, b] = [c.dirs[i - 1], c.dirs[i]];
    assert.ok(a[0] * b[0] + a[1] * b[1] > Math.cos((7.6 * Math.PI) / 180), `kink at ${c.points[i]}`);
  }
  const ring = buildCurve([[0, 0, 0], [10, 0, 0], [10, 0, 10], [0, 0, 10]], true, false, [5, 5, 5, 5])!;
  assert.ok(Math.abs(ring.total - 2 * Math.PI * 5) < 0.1, String(ring.total));
  assert.deepEqual(ring.points[0], ring.points.at(-1));
});

test("a point on a straight piece changes nothing", () => {
  const a = buildCurve([[0, 0, 0], [20, 0, 0], [20, 0, 20]], false, false, [0, 9, 0])!;
  const b = buildCurve([[0, 0, 0], [7, 0, 0], [20, 0, 0], [20, 0, 12], [20, 0, 20]], false, false, [0, 12, 9, 12, 0])!;
  assert.deepEqual(b.points, a.points);
});

test("bends are checked", () => {
  const good = line([[0, 0, 0], [5, 0, 0], [5, 0, 5]], { bends: [0, 2.004, 0] });
  const r = validateShape(good);
  assert.ok(r.ok && r.value.type === "line");
  assert.deepEqual(r.value.bends, [0, 2, 0]);
  for (const bad of [{ bends: [1] }, { bends: [0, -1, 0] }, { bends: [0, 501, 0] }, { bends: [0, NaN, 0] }, { bends: [0, 1, 0], smooth: true }, { bends: "x" }]) assert.equal(validateShape({ ...good, ...bad }).ok, false, JSON.stringify(bad));
  const arm = { at: [0, 0, 0], dir: [1, 0], width: 5, left: 0, right: 0 };
  for (const joins of [[{ from: 0 }], [{ from: 0, to: 1, arms: [arm] }], [{ from: 0, to: 1, arms: [arm, { ...arm, dir: [0, 0] }] }], [{ from: 0, to: 1, arms: Array(9).fill(arm) }], Array(65).fill({ from: 0, to: 1 })]) {
    assert.equal(validateShape({ ...good, joins }).ok, false, JSON.stringify(joins).slice(0, 80));
  }
});

test("old shapes keep the first format, roads get the second one", () => {
  assert.equal(encodePlacement(createPlacement(fence, straightLine(5)))[1], 1);
  const arms = [[1, 0], [-0.70711, 0.70711], [0, -1]].map((dir, i) => ({ at: [1.2345 * i, 0, 7.0001] as Vec3, dir: dir as [number, number], width: 5.5, left: 1.5, right: 0 }));
  const shape = line([[0, 0, 0], [20, 0, 0], [20, 0, 30]], { bends: [0, 8, 0], stretch: [0, 2.5], joins: [{ from: 0, to: 3.1234, arms }, { from: 12, to: 14.5, tight: true }] });
  const p = createPlacement(kit, shape, { seed: 7 });
  const bytes = encodePlacement(p);
  assert.equal(bytes[1], 2);
  const back = decodePlacement(bytes);
  assert.ok(back.ok);
  assert.deepEqual(back.value, p);
  // What was checked once stays as it is.
  assert.deepEqual(validateShape(p.shape), { ok: true, value: p.shape });
});

test("only a line kit may have one road, in its root, sized by params", () => {
  const road = (townRoad.root as { children: unknown[] }).children[0] as Record<string, unknown>;
  const kits = (root: unknown, more = {}): boolean => validateKit({ ...townRoad, parts: {}, ...more, root }).ok;
  assert.ok(kits(road));
  assert.ok(kits({ type: "group", children: [road] }));
  for (const [what, root] of Object.entries({
    twice: { type: "group", children: [road, { ...road, id: "b" }] },
    deep: { type: "group", children: [{ type: "group", children: [road] }] },
    when: { type: "group", when: "line", children: [road] },
    variable: { ...road, width: "length / 2" },
    random: { ...road, width: "3 + random" },
    offset: { ...road, offset: [0, 0, 1] },
    "no surface": { ...road, surfaces: [] },
  })) assert.equal(kits(root), false, what);
  assert.equal(kits(road, { shape: "area" }), false);
});

test("all ends, surfaces and widths are built on hills, facing up", () => {
  for (const surface of ["asphalt", "setts", "earth"]) {
    for (const end of ["straight", "round", "turn"]) {
      for (const pavement of ["both", "left", "none"]) {
        for (const width of [2, 5.5, 12]) {
          const shape = line([[0, 0, 0], [30, 0, 0], [40, 0, 30]], { bends: [0, 14, 0] });
          const l = generate(kit, shape, { params: { surface, end, pavement, width, start: "round" }, terrain: hills });
          assert.deepEqual(codes(l), [], `${surface} ${end} ${pavement} ${width}`);
          for (const m of l.meshes) for (let i = 0; i < m.normals.length; i++) assert.ok(Number.isFinite(m.normals[i]) && Number.isFinite(m.positions[i]));
          const top = l.meshes[0];
          for (let i = 1; i < top.normals.length; i += 3) assert.ok(top.normals[i] > 0.8);
        }
      }
    }
  }
});

test("an end that does not fit becomes a simpler one", () => {
  const l = generate(kit, line([[0, 0, 0], [3, 0, 0]], { bends: [0, 0] }), { params: { start: "turn", end: "turn" } });
  assert.deepEqual(codes(l), ["road-turn"]);
  assert.ok(l.meshes.length >= 3);
  assert.ok(l.bounds!.max[0] < 8);
});

test("sharp corners keep the full width", () => {
  const l = generate(kit, line([[0, 0, 0], [20, 0, 0], [20, 0, 20]], { bends: [0, 0, 0] }), { params: { grass: 0 } });
  assert.deepEqual(codes(l), []);
  // Outer corner of the pavement, a little rounded.
  assert.ok(l.bounds!.max[0] > 24 && l.bounds!.max[0] < 24.3);
});

test("an outline keeps every point, also on straight edges", () => {
  for (const turned of [false, true]) {
    const loop: [number, number, number][] = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], [3, 2, 0], [2, 2, 0], [0, 2, 0], [0, 1, 0]];
    if (turned) loop.reverse();
    const { points, indices, sound } = fillLoop(loop);
    assert.ok(sound);
    assert.equal(points.length, 8);
    assert.equal(new Set(indices).size, 8);
    assert.equal(indices.length / 3, 6);
    let area = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => points[indices[i + k]]);
      area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    }
    assert.ok(Math.abs(area - 6) < 1e-9);
  }
});

test("hostile joins do not stall or break anything", () => {
  let state = 5;
  const rnd = (n: number): number => (((state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 4294967296) * n);
  const start = performance.now();
  for (let run = 0; run < 60; run++) {
    const arms = Array.from({ length: 2 + Math.floor(rnd(7)) }, () => ({ at: [rnd(40), rnd(3), rnd(40)], dir: [rnd(2) - 1, rnd(1) > 0.5 ? 1 : -1], width: 0.1 + rnd(run % 9 ? 9 : 99), left: rnd(5), right: rnd(run % 7 ? 5 : 99) }));
    const joins = Array.from({ length: 1 + Math.floor(rnd(run % 10 ? 3 : 64)) }, () => ({ from: rnd(60), to: rnd(60), arms: rnd(1) > 0.3 ? arms : undefined, tight: rnd(1) > 0.7 })).map((j) => JSON.parse(JSON.stringify(j)));
    const shape = { type: "line", points: [[0, 0, 0], [20, 0, 0], [20, 0, 20], [0, 0, 20]], bends: [rnd(9), rnd(9), 0, 3], closed: rnd(1) > 0.5, stretch: [rnd(50), 0], joins };
    const r = validateShape(shape);
    assert.ok(r.ok, JSON.stringify(r));
    const l = generate(kit, r.value, { terrain: hills });
    assert.ok(l.stats.vertices <= 200000);
    for (const m of l.meshes) assert.ok(m.positions.every(Number.isFinite) && m.normals.every(Number.isFinite));
  }
  assert.ok(performance.now() - start < 15000);
});

test("junctions with arms far away stop at once", () => {
  for (const far of [300, 5000, 50000]) {
    const arms = Array.from({ length: 8 }, (_, i) => {
      const [x, z] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      return { at: [x * far, 0, z * far] as Vec3, dir: [x, z] as [number, number], width: 100, left: 100, right: 100 };
    });
    const p = createPlacement(kit, line([[0, 0, 0], [1900, 0, 0]], { joins: Array.from({ length: 64 }, (_, k) => ({ from: k * 29, to: k * 29 + 1, arms })) }));
    assert.ok(encodePlacement(p).length < 16384);
    const start = performance.now();
    const found = codes(generate(kit, p.shape));
    assert.ok(found.length && found.every((c) => c === "limit-steps" || c === "limit-vertices"), found.join(" "));
    assert.ok(performance.now() - start < 1500, `${far} m`);
  }
});

test("a junction with few arms far away stops soon too", () => {
  const arms = [
    { at: [17150.5327, 0, 15176.8489] as Vec3, dir: [0.9693, -0.24588] as [number, number], width: 6.51, left: 1.5, right: 1.5 },
    { at: [-8781.4102, 0, 8537.263] as Vec3, dir: [-0.99974, 0.02294] as [number, number], width: 2.74, left: 0, right: 1.5 },
  ];
  const start = performance.now();
  generate(kit, line([[0, 0, 0], [40, 0, 0]], { joins: [{ from: 10, to: 20, arms }] }));
  assert.ok(performance.now() - start < 1000);
});

test("a road ends at the limit for vertices and does not go on computing", () => {
  // Hairpin after hairpin, much longer than a mesh may be.
  const points = Array.from({ length: 200 }, (_, i): Vec3 => [i % 2 ? 900 : -900, 0, i * 7]);
  const start = performance.now();
  const l = generate(kit, line(points, { bends: points.map(() => 3) }));
  assert.ok(codes(l).some((c) => c === "limit-vertices" || c === "limit-steps"), codes(l).join(" "));
  assert.ok(performance.now() - start < 1500);
});

test("gaps leave a way through a road", () => {
  const l = generate(kit, line([[0, 0, 0], [30, 0, 0]], { bends: [0, 0], openings: [{ at: 15, width: 4, kind: "gap" }] }), {});
  assert.deepEqual(codes(l), []);
  for (const m of l.meshes) for (let i = 0; i < m.positions.length; i += 3) assert.ok(Math.abs(m.positions[i] - 15) > 1.99);
});


test("narrower pavements are checked and travel in the share code", () => {
  const shape = (room: unknown): LineShape => ({ type: "line", points: [[0, 0, 0], [20, 0, 0]], bends: [0, 0], room } as LineShape);
  const good = shape([[0, 1.5, 1.5], [10, 0.4, 1.5], [20, 0, 1]]);
  const placed = createPlacement(kit, good);
  const back = decodePlacement(encodePlacement(placed));
  assert.ok(back.ok);
  assert.deepEqual(back.value.shape, placed.shape);
  for (const bad of [[[5, 1, 1], [2, 1, 1]], [[0, -1, 1]], [[0, 1]], [[0, 1, Number.NaN]], "x"]) assert.equal(validateShape(shape(bad)).ok, false, JSON.stringify(bad));
  const width = (s: LineShape): number => Math.min(...generate(kit, s, { params: { grass: 0 } }).meshes.flatMap((m) => [...m.positions].filter((x, i) => i % 3 === 2 && m.positions[i - 2] > 15 && x < 0)));
  // The left pavement ends near there, so only the carriageway and a narrow rest are left.
  assert.ok(width(good) > width(shape(undefined)) + 1);
});

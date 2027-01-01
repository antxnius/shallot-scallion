// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { generate, prepareKit } from "../../src/core/index.ts";
import type { Kit, Layout, Node, Shape, Terrain, Vec3 } from "../../src/core/index.ts";
import { qrot } from "../../src/core/vec.ts";
import type { Quat } from "../../src/core/vec.ts";
import { area, at, examples, fence, find, kitOf, line, paving, positionsOf, road, stall, straightLine, timber, warningCodes, worstStretch } from "./fixtures.ts";

const near = (a: number, b: number, eps = 1e-4): void => assert.ok(Math.abs(a - b) <= eps, `${a} is not near ${b}`);

// If one of these changes, existing structures look different on machines with another version.
// Only update them on purpose, together with a new version number.
const GOLDEN: Record<string, string> = {
  fence: "857324e4f54014aa",
  timber: "131c503180255345",
  paving: "792f0c5abc726dda",
  stall: "4398e8e0cde8eb25",
  road: "c5e5f084fa743419",
};

test("golden hashes", () => {
  const got = Object.fromEntries(examples.map(([name, kit, shape]) => [name, generate(kit, shape, { seed: 7 }).hash]));
  assert.deepEqual(got, GOLDEN);
});

test("same input gives the same output, another seed does not", () => {
  for (const [name, kit, shape] of examples) {
    const a = generate(kit, shape, { seed: 7 });
    const b = generate(prepareKit(JSON.parse(JSON.stringify(kit))), structuredClone(shape), { seed: 7 });
    assert.deepEqual(a, b, name);
    assert.ok(a.stats.instances > 0, name);
    assert.deepEqual(a.warnings, [], name);
  }
  assert.notEqual(generate(fence, straightLine(10), { seed: 1 }).hash, generate(fence, straightLine(10), { seed: 2 }).hash);
});

test("numbers are finite, normals and rotations are normalised, bounds enclose everything", () => {
  for (const [name, kit, shape] of examples) {
    const l = generate(kit, shape);
    for (const p of l.parts) {
      for (const list of [p.positions, p.rotations, p.scales, p.tints]) assert.ok(list.every(Number.isFinite), name);
      for (let i = 0; i < p.count; i++) near(Math.hypot(...p.rotations.subarray(i * 4, i * 4 + 4)), 1, 1e-6);
      assert.equal(p.nodes.length, p.count);
    }
    for (const m of l.meshes) {
      const n = m.positions.length / 3;
      assert.ok(m.positions.every(Number.isFinite) && m.uvs.every(Number.isFinite));
      assert.equal(m.colors.length, n * 4);
      assert.equal(m.uvs.length, n * 2);
      assert.ok(m.indices.every((i) => i < n));
      for (let i = 0; i < n; i++) near(Math.hypot(...m.normals.subarray(i * 3, i * 3 + 3)), 1, 1e-6);
      for (let i = 0; i < n * 3; i++) assert.ok(m.positions[i] >= l.bounds!.min[i % 3] - 1e-3 && m.positions[i] <= l.bounds!.max[i % 3] + 1e-3);
    }
  }
});

test("flat surfaces look up", () => {
  for (const l of [generate(paving, examples[2][2]), generate(road, examples[4][2])]) {
    for (const m of l.meshes) for (let i = 1; i < m.normals.length; i += 3) assert.ok(m.normals[i] > 0.5);
  }
});

test("a straight fence has evenly spaced posts and matching rails", () => {
  const l = generate(fence, straightLine(10));
  assert.deepEqual(positionsOf(l, "post").map((p) => Math.round(p[0] * 1000) / 1000), [0, 2, 4, 6, 8, 10]);
  assert.equal(find(l, "rail").count, 10);
  near(at(find(l, "rail"), 0)[0], 1);
});

test("nothing is stretched beyond its tolerance, at any length", () => {
  for (let cm = 30; cm < 1500; cm += 7) {
    for (const kit of [fence, kitOf("line", { type: "along", spacing: 2, between: { type: "part", part: "rail", length: "length" } })]) {
      const l = generate(kit, line([0, 0, 0], [cm / 100, 0, 0], [cm / 100, 0, 1.7]));
      assert.ok(worstStretch(kit, l) <= 1e-6, `${cm} cm`);
    }
  }
});

test("a misfit is reported instead of stretched", () => {
  const kit = (misfit?: "clamp" | "skip"): Kit => kitOf("line", { type: "along", spacing: 5, between: { type: "part", part: "rail", length: "length", misfit } });
  const clamped = generate(kit(), straightLine(5));
  assert.deepEqual(warningCodes(clamped), ["stretch"]);
  near(find(clamped, "rail").scales[0], 1.15);
  const skipped = generate(kit("skip"), straightLine(5));
  assert.deepEqual(warningCodes(skipped), ["skipped-part"]);
  assert.equal(skipped.stats.instances, 0);
  assert.equal(skipped.bounds, null);
});

test("tiling uses several pieces and picks the best part", () => {
  const kit = kitOf("line", { type: "along", spacing: 100, between: { type: "part", part: ["rail", "railShort"], length: "length", tile: true } });
  const six = generate(kit, straightLine(6.3));
  assert.equal(find(six, "rail").count, 3);
  near(find(six, "rail").scales[0], 1.05);
  const one = generate(kit, straightLine(1.05));
  assert.equal(find(one, "railShort").count, 1);
  assert.deepEqual(one.warnings, []);
});

/** Everything about instance i of a part, for comparisons. */
function snapshot(l: Layout, name: string, i: number): number[] {
  const p = find(l, name);
  return [...p.positions.slice(i * 3, i * 3 + 3), ...p.rotations.slice(i * 4, i * 4 + 4), ...p.scales.slice(i * 3, i * 3 + 3), ...p.tints.slice(i * 3, i * 3 + 3)];
}

test("dragging the last point keeps all finished sections", () => {
  const shape = (x: number): Shape => line([0, 0, 0], [10, 0, 0], [10, 0, 8], [x, 0, 14]);
  const a = generate(fence, shape(14), { seed: 3, params: { pickets: true } });
  for (const x of [14.5, 17, 40]) {
    const b = generate(fence, shape(x), { seed: 3, params: { pickets: true } });
    for (let i = 0; i < 5 + 4; i++) assert.deepEqual(snapshot(a, "post", i), snapshot(b, "post", i));
    for (let i = 0; i < 100; i++) assert.deepEqual(snapshot(a, "picket", i), snapshot(b, "picket", i));
  }
});

test("with fixed spacing, extending a straight line moves nothing", () => {
  const kit = kitOf("line", { type: "along", spacing: 2, fit: "fixed", post: { type: "part", part: "post", jitter: { rotate: [3, 180, 3], shade: 0.2 } } });
  const a = generate(kit, straightLine(11));
  const b = generate(kit, straightLine(57.3));
  for (let i = 0; i < 5; i++) assert.deepEqual(snapshot(a, "post", i), snapshot(b, "post", i));
});

test("with adjusted spacing, random values stay with their post", () => {
  const a = find(generate(fence, straightLine(20)), "post");
  const b = find(generate(fence, straightLine(20.6)), "post");
  assert.deepEqual(a.rotations.slice(0, 40), b.rotations.slice(0, 40));
});

test("moving a far corner keeps scattered and paved parts", () => {
  const shape = (x: number): Shape => area([0, 0], [12, 0], [x, 14], [0, 12]);
  const key = (l: Layout, name: string): Set<string> => new Set(Array.from({ length: find(l, name).count }, (_, i) => snapshot(l, name, i).join()));
  const a = generate(paving, shape(12));
  const b = generate(paving, shape(15));
  for (const name of ["slab", "bush"]) {
    const before = key(a, name);
    const after = key(b, name);
    const kept = [...before].filter((k) => after.has(k)).length;
    assert.ok(kept >= before.size * 0.9, `${name}: ${kept} of ${before.size}`);
  }
});

test("corners get one post, turned along the bisector", () => {
  const kit = kitOf("line", { type: "along", spacing: 2, post: { type: "part", part: "post" }, corner: { type: "part", part: "beam" }, end: { type: "part", part: "bush" } });
  const l = generate(kit, line([0, 0, 0], [6, 0, 0], [6, 0, 6]));
  const corner = find(l, "beam");
  assert.equal(corner.count, 1);
  assert.deepEqual(at(corner, 0), [6, 0, 0]);
  const dir = qrot([...corner.rotations] as Quat, 1, 0, 0);
  near(dir[0], Math.SQRT1_2);
  near(dir[2], Math.SQRT1_2);
  assert.equal(find(l, "post").count, 1 + 2 + 2);
  assert.equal(find(l, "bush").count, 1);
});

test("slight bends are no corners", () => {
  const kit = kitOf("line", { type: "along", spacing: 2, post: { type: "part", part: "post" }, corner: { type: "part", part: "beam" } });
  assert.equal(positionsOf(generate(kit, line([0, 0, 0], [5, 0, 0], [10, 0, 0.5])), "beam").length, 0);
});

test("closed lines have no doubled post", () => {
  for (const extra of [[], [[0, 0, 0] as Vec3]]) {
    const l = generate(fence, { type: "line", closed: true, points: [[0, 0, 0], [6, 0, 0], [6, 0, 6], [0, 0, 6], ...extra] });
    const posts = positionsOf(l, "post").map((p) => p.map((v) => Math.round(v * 100)).join());
    assert.equal(posts.length, 12);
    assert.equal(new Set(posts).size, 12);
    assert.equal(find(l, "rail").count, 24);
  }
  const ring = generate(fence, { type: "line", closed: true, smooth: true, points: [[0, 0, 0], [6, 0, 0], [6, 0, 6], [0, 0, 6]] });
  const posts = positionsOf(ring, "post");
  for (let i = 0; i < posts.length; i++) for (let k = 0; k < i; k++) assert.ok(Math.hypot(posts[i][0] - posts[k][0], posts[i][2] - posts[k][2]) > 1);
});

test("closed line with a gate at its start", () => {
  const l = generate(fence, { type: "line", closed: true, points: [[0, 0, 0], [6, 0, 0], [6, 0, 6], [0, 0, 6]], openings: [{ at: 0.6, width: 1.2, kind: "gate" }, { at: 23.4, width: 1.2, kind: "gap" }] });
  const posts = positionsOf(l, "post").map((p) => p.map((v) => Math.round(v * 100)).join());
  assert.equal(new Set(posts).size, posts.length);
  assert.equal(find(l, "gate").count, 1);
});

test("repeated and nearly equal points change nothing", () => {
  const clean = generate(fence, line([0, 0, 0], [7, 0, 0], [7, 0, 5]));
  const messy = generate(fence, line([0, 0, 0], [0, 0, 0], [7, 0, 0], [7.001, 0, 0], [7, 0, 0], [7, 0, 5], [7, 0, 5]));
  assert.equal(messy.hash, clean.hash);
});

test("shapes without extent give an empty layout and a warning", () => {
  const cases: [Kit, Shape][] = [
    [fence, line([3, 0, 3], [3, 0, 3])],
    [fence, line([3, 0, 3], [3, 5, 3])],
    [paving, area([0, 0], [0, 0], [0, 0])],
    [paving, area([0, 0], [5, 0], [9, 0])],
    [paving, area([0, 0], [5, 0], [0, 0], [5, 0])],
  ];
  for (const [kit, shape] of cases) {
    const l = generate(kit, shape);
    assert.deepEqual(warningCodes(l), ["degenerate-shape"]);
    assert.equal(l.stats.instances + l.meshes.length, 0);
    assert.equal(l.bounds, null);
  }
});

test("lines that double back or cross themselves still work", () => {
  for (const points of [[[0, 0, 0], [10, 0, 0], [0, 0, 0]], [[0, 0, 0], [10, 0, 10], [10, 0, 0], [0, 0, 10]]] as Vec3[][]) {
    for (const kit of [fence, road]) assert.ok(generate(kit, { type: "line", points }).stats.instances > 0);
  }
});

test("gates leave a gap with posts on both sides", () => {
  const l = generate(fence, { type: "line", points: [[0, 0, 0], [12, 0, 0]], openings: [{ at: 6, width: 1.2, kind: "gate" }] });
  assert.equal(find(l, "gate").count, 1);
  near(at(find(l, "gate"), 0)[0], 6);
  const xs: number[] = positionsOf(l, "post").map((p) => p[0]);
  assert.ok(xs.some((x) => Math.abs(x - 5.4) < 1e-4) && xs.some((x) => Math.abs(x - 6.6) < 1e-4));
  const rail = find(l, "rail");
  for (let i = 0; i < rail.count; i++) {
    const half = rail.scales[i * 3];
    const x = rail.positions[i * 3];
    assert.ok(x + half < 5.45 || x - half > 6.55, `rail at ${x}`);
  }
});

test("openings outside the line are reported, overlapping ones are merged", () => {
  const l = generate(fence, { type: "line", points: [[0, 0, 0], [12, 0, 0]], openings: [{ at: 50, width: 1, kind: "gate" }, { at: 5, width: 2, kind: "gap" }, { at: 5.5, width: 2, kind: "gap" }] });
  assert.deepEqual(warningCodes(l), ["skipped-part", "opening-overlap"]);
  assert.ok(positionsOf(l, "post").every((p) => Math.abs(p[0] - 5) > 0.9));
});

test("doors and windows cut the wall and get pieces above and below", () => {
  const shape: Shape = { type: "face", origin: [0, 0, 0], length: 6, height: 3, openings: [{ x: 1, y: 0, width: 1, height: 2, kind: "door" }, { x: 4, y: 1, width: 1, height: 1, kind: "window" }] };
  const l = generate(timber, shape);
  const names = l.nodes;
  const p = find(l, "panel");
  const boxes = Array.from({ length: p.count }, (_, i) => {
    const [x, y] = at(p, i);
    return { node: names[p.nodes[i]], x0: x - p.scales[i * 3] / 2, x1: x + p.scales[i * 3] / 2, y0: y, y1: y + p.scales[i * 3 + 1] };
  });
  assert.equal(boxes.filter((b) => b.node === "over").length, 2);
  assert.equal(boxes.filter((b) => b.node === "under").length, 1);
  for (const b of boxes) {
    for (const [x0, x1, y0, y1] of [[1, 2, 0, 2], [4, 5, 1, 2]]) {
      const w = Math.min(b.x1, x1) - Math.max(b.x0, x0);
      const h = Math.min(b.y1, y1) - Math.max(b.y0, y0);
      assert.ok(w < 0.01 || h < 0.01, `${b.node} covers an opening`);
    }
  }
});

test("rows mode covers the wall exactly, without gaps or overlap", () => {
  const kit = kitOf("face", { type: "grid", mode: "rows", cell: [0.7, 0.4], stagger: 0.5, vary: 0.2, node: { type: "part", part: "panel", length: "length", height: "height" } });
  const l = generate(kit, { type: "face", origin: [0, 0, 0], length: 5, height: 2 });
  const p = find(l, "panel");
  const rows = new Map<number, [number, number][]>();
  for (let i = 0; i < p.count; i++) {
    const y = Math.round(p.positions[i * 3 + 1] * 100);
    rows.set(y, [...(rows.get(y) ?? []), [p.positions[i * 3] - p.scales[i * 3] / 2, p.positions[i * 3] + p.scales[i * 3] / 2]]);
  }
  assert.equal(rows.size, 5);
  for (const row of rows.values()) {
    row.sort((a, b) => a[0] - b[0]);
    near(row[0][0], 0);
    near(row[row.length - 1][1], 5);
    for (let i = 1; i < row.length; i++) near(row[i][0], row[i - 1][1]);
  }
});

test("paving stays inside the outline and out of holes", () => {
  const l = generate(paving, examples[2][2]);
  for (const [x, , z] of [...positionsOf(l, "slab"), ...positionsOf(l, "bush")]) {
    assert.ok(x > 0 && x < 9 && z > 0 && z < 8);
    assert.ok(!(x > 3 && x < 4 && z > 3 && z < 4), "in the hole");
  }
});

test("self-crossing areas are reported and filled", () => {
  const l = generate(paving, area([0, 0], [10, 10], [10, 0], [0, 10]));
  assert.ok(warningCodes(l).includes("self-crossing"));
  near(l.meshes[0].area, 50, 0.01);
  for (const [x, , z] of positionsOf(l, "slab")) assert.ok(z < Math.min(x, 10 - x) || z > Math.max(x, 10 - x) || Math.abs(x - 5) < 5);
});

test("scatter keeps its distances", () => {
  const kit = kitOf("area", {
    type: "group",
    children: [
      { type: "scatter", id: "trees", density: 0.2, minDistance: 1.8, margin: 0.5, node: { type: "part", part: "post" } },
      { type: "scatter", density: 3, avoid: [{ node: "trees", distance: 1 }], node: { type: "part", part: "bush" } },
    ],
  });
  const l = generate(kit, { type: "area", points: [[0, 0, 0], [20, 0, 0], [20, 0, 20], [0, 0, 20]], avoid: [[10, 10, 3]] });
  const trees = positionsOf(l, "post");
  const bushes = positionsOf(l, "bush");
  assert.ok(trees.length > 25, `${trees.length} trees`);
  assert.ok(bushes.length > 600, `${bushes.length} bushes`);
  const d = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[2] - b[2]);
  for (let i = 0; i < trees.length; i++) {
    for (let k = 0; k < i; k++) assert.ok(d(trees[i], trees[k]) >= 1.8 - 1e-4);
    assert.ok(Math.min(trees[i][0], trees[i][2], 20 - trees[i][0], 20 - trees[i][2]) >= 0.5 - 1e-4);
    for (const b of bushes) assert.ok(d(trees[i], b) >= 1 - 1e-4);
  }
  for (const p of [...trees, ...bushes]) assert.ok(d(p, [10, 0, 10]) >= 3 - 1e-4);
});

test("posts stand on the terrain and rails tilt between them", () => {
  const terrain: Terrain = { height: (x) => x * 0.25 };
  const l = generate(fence, line([0, 99, 0], [10, 99, 0]), { terrain });
  for (const [x, y] of positionsOf(l, "post")) near(y, x * 0.25);
  const rail = find(l, "rail");
  const dir = qrot([...rail.rotations.slice(0, 4)] as Quat, 1, 0, 0);
  near(dir[1] / dir[0], 0.25);
  near(rail.scales[0], Math.hypot(2, 0.5) / 2);
  const stepped = generate(kitOf("line", { type: "along", spacing: 2, follow: "step", between: { type: "part", part: "rail", length: "length" } }), straightLine(10), { terrain });
  positionsOf(stepped, "rail").forEach((p, i) => near(p[1], i * 0.5));
  assert.deepEqual([...find(stepped, "rail").rotations.slice(0, 4)].map(Math.abs), [0, 0, 0, 1]);
});

test("pickets stay upright on a slope", () => {
  const l = generate(fence, line([0, 0, 0], [10, 4, 3]), { params: { pickets: true } });
  const p = find(l, "picket");
  for (let i = 0; i < p.count; i++) near(qrot([...p.rotations.slice(i * 4, i * 4 + 4)] as Quat, 0, 1, 0)[1], 1);
});

test("a broken terrain does not break the layout", () => {
  const l = generate(fence, straightLine(10), { terrain: { height: () => NaN } });
  assert.ok(find(l, "post").positions.every(Number.isFinite));
});

test("arches and sagging lines", () => {
  const kit = kitOf("line", { type: "along", spacing: 1, arch: -1, post: { type: "part", part: "post" } });
  const ys = positionsOf(generate(kit, straightLine(10)), "post").map((p) => p[1]);
  near(ys[0], 0);
  near(ys[5], -1);
  near(ys[10], 0);
});

test("strips have the drawn width at corners and close seamlessly", () => {
  const kit = kitOf("line", { type: "strip", material: "stone", width: 2 });
  const l = generate(kit, line([0, 0, 0], [10, 0, 0], [10, 0, 10]));
  near(l.meshes[0].area, 40, 0.01);
  const ring = generate(kit, { type: "line", closed: true, points: [[0, 0, 0], [10, 0, 0], [10, 0, 10], [0, 0, 10]] });
  near(ring.meshes[0].area, 80, 0.01);
  const p = ring.meshes[0].positions;
  assert.deepEqual([...p.slice(0, 6)], [...p.slice(-6)]);
});

test("a closed profile has caps and faces outwards", () => {
  const kit = kitOf("line", { type: "strip", material: "stone", smooth: false, caps: true, profile: [[-0.5, 0], [-0.5, 2], [0.5, 2], [0.5, 0]] });
  const m = generate(kit, straightLine(4)).meshes[0];
  near(m.area, 2 * 8 + 4 + 2 * 2, 0.01);
  for (let i = 0; i < m.positions.length; i += 3) {
    const [x, y, z] = [m.positions[i] - 2, m.positions[i + 1] - 1, m.positions[i + 2]];
    assert.ok(x * m.normals[i] + y * m.normals[i + 1] + z * m.normals[i + 2] > 0);
  }
});

test("roofs close over the walls", () => {
  for (const style of ["gable", "hip", "shed"] as const) {
    const root: Node = { type: "roof", style, pitch: 45, surface: { material: "straw", thickness: 0 } };
    const l = generate(kitOf("spot", root), { type: "spot", position: [0, 0, 0], size: [6, 2, 4] });
    const flat = l.meshes.reduce((a, m) => a + m.area, 0);
    near(flat, 24 * Math.SQRT2, 0.01);
    near(l.bounds!.max[1], style === "shed" ? 6 : 4, 1e-3);
    near(l.bounds!.min[1], 2, 1e-3);
    for (const m of l.meshes) for (let i = 1; i < m.normals.length; i += 3) near(m.normals[i], Math.SQRT1_2, 1e-5);
  }
  const l = generate(stall, examples[3][2]);
  assert.equal(l.colliders.filter((c) => l.nodes[c.node] === "roof").length, 2);
});

test("roof slabs face outwards and gable walls stay under the roof", () => {
  for (const style of ["gable", "hip", "shed"] as const) {
    const kit = kitOf("spot", {
      type: "roof",
      style,
      pitch: 30,
      overhang: [0.5, 0.4],
      surface: { material: "straw", thickness: 0.2 },
      gable: { type: "grid", mode: "rows", cell: [0.3, 0.2], node: { type: "part", part: "panel", length: "length", height: "height" } },
    });
    const l = generate(kit, { type: "spot", position: [0, 0, 0], size: [6, 2, 4] });
    for (const m of l.meshes) {
      const n = m.positions.length / 3;
      const mid = [0, 1, 2].map((k) => Array.from({ length: n }, (_, i) => m.positions[i * 3 + k]).reduce((a, b) => a + b) / n);
      for (let i = 0; i < n * 3; i += 3) assert.ok([0, 1, 2].reduce((a, k) => a + (m.positions[i + k] - mid[k]) * m.normals[i + k], 0) > 0, style);
    }
    const p = l.parts.find((x) => x.part === "panel");
    assert.equal(p === undefined, style === "hip");
    const tan = Math.tan(Math.PI / 6);
    for (let i = 0; p && i < p.count; i++) {
      const [x, y, z] = at(p, i);
      const top = y + p.scales[i * 3 + 1];
      const out = Math.abs(x) > 2.99 ? (style === "shed" ? z : Math.abs(z)) : z;
      assert.ok(top <= 2 + (2 - out) * tan + 0.01, `${style} ${x} ${y} ${z}`);
      assert.ok(Math.abs(Math.abs(x) - 3) < 1e-3 || Math.abs(z + 2) < 1e-3, `${style}: on a wall`);
    }
  }
});

test("roof coverings follow the outline of the slope", () => {
  const kit = kitOf("spot", { type: "roof", style: "hip", pitch: 40, slope: { type: "grid", mode: "rows", cell: [0.5, 0.3], node: { type: "part", part: "panel", length: "length", height: "height" } } });
  const l = generate(kit, { type: "spot", position: [0, 0, 0], size: [6, 2, 4] });
  const p = find(l, "panel");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = at(p, i);
    assert.ok(Math.abs(x) <= 3.001 && Math.abs(z) <= 2.001 && y >= 1.999 && y <= 3.7);
  }
});

test("repeat, stack, choice, chance and variables", () => {
  const kit = kitOf(
    "spot",
    {
      type: "stack",
      vars: { n: "layers" },
      count: "n",
      items: [
        {
          rise: 0.5,
          node: { type: "repeat", vars: { layer: "index" }, count: "n - layer", step: [1, 0, 0], node: { type: "choice", options: [{ weight: 0, node: { type: "part", part: "gate" } }, { weight: 1, node: { type: "part", part: "bush" } }] } },
        },
      ],
    },
    { params: { layers: { type: "integer", min: 1, max: 5, default: 3 } } },
  );
  const l = generate(kit, { type: "spot", position: [0, 0, 0], size: [3, 1, 1] });
  assert.deepEqual(positionsOf(l, "bush"), [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [-0.5, 0.5, 0], [0.5, 0.5, 0], [0, 1, 0]]);
  const maybe = kitOf("line", { type: "along", spacing: 1, post: { type: "part", part: "post", chance: 0.3 } });
  const n = generate(maybe, straightLine(1000)).stats.instances;
  assert.ok(n > 230 && n < 370, `${n}`);
});

test("offset runs parallel to the line", () => {
  const kit = kitOf("line", { type: "along", spacing: 100, offset: [0, 0, 1], post: { type: "part", part: "post" } });
  assert.deepEqual(positionsOf(generate(kit, line([0, 0, 0], [10, 0, 0], [10, 0, 10])), "post").map((p) => p.map(Math.round)), [[0, 0, 1], [9, 0, 1], [9, 0, 10]]);
});

test("choice parameters, warnings for wrong parameters", () => {
  const kit = { ...fence, root: { type: "part", part: "post", when: "style == 'fancy'" } as Node };
  assert.equal(generate(kit, straightLine(1)).stats.instances, 0);
  assert.equal(generate(kit, straightLine(1), { params: { style: "fancy" } }).stats.instances, 1);
  const l = generate(fence, straightLine(1), { params: { spacing: 99, style: "nope", other: 1, pickets: 3 } as never });
  assert.deepEqual(l.params, { spacing: 3, pickets: false, style: "plain" });
  assert.deepEqual(l.warnings.map((w) => [w.code, w.count]), [["param-adjusted", 4]]);
});

test("limits stop generation with a warning, never with a hang", () => {
  const cases: [string, Node, object][] = [
    ["limit-instances", { type: "repeat", count: 1e6, node: { type: "part", part: "bush" } }, { maxInstances: 100 }],
    ["limit-steps", { type: "repeat", count: 1e6, node: { type: "repeat", count: 1e6, node: { type: "group", children: [] } } }, {}],
    ["limit-steps", { type: "stack", count: 1e6, items: [{ rise: 0, node: { type: "group", children: [] } }] }, {}],
    ["limit-steps", { type: "part", part: "post", height: 1e6, tile: true }, { maxSteps: 1000 }],
    ["limit-steps", { type: "grid", cell: [0, 0], node: { type: "part", part: "bush" } }, {}],
    ["spacing", { type: "along", spacing: 0, post: { type: "part", part: "bush" } }, {}],
    ["density-reduced", { type: "scatter", density: 1e6, node: { type: "group", children: [] } }, {}],
    ["limit-vertices", { type: "fill", material: "dirt", detail: 0.1 }, {}],
    ["limit-vertices", { type: "strip", material: "dirt", width: 1, step: 0.05 }, { maxVertices: 100 }],
  ];
  for (const [code, root, limits] of cases) {
    const start = performance.now();
    const l = generate(kitOf("spot", root), { type: "spot", position: [0, 0, 0], size: [500, 500, 500] }, { limits });
    assert.ok(warningCodes(l).includes(code), `${code}: got ${warningCodes(l)}`);
    assert.ok(performance.now() - start < 3000, code);
  }
});

test("expression errors at run time become warnings", () => {
  const l = generate(kitOf("line", { type: "part", part: "post", offset: ["1 / 0", "sqrt(-1)", 0] }), straightLine(1));
  assert.deepEqual(l.warnings.map((w) => [w.code, w.count]), [["expression", 2]]);
  assert.deepEqual(at(find(l, "post"), 0), [0, 0, 0]);
});

test("a 500 m fence takes a few milliseconds", () => {
  const kit = prepareKit(fence);
  const shape = straightLine(500);
  let best = Infinity;
  for (let i = 0; i < 30; i++) {
    const start = performance.now();
    const l = generate(kit, shape, { seed: i });
    best = Math.min(best, performance.now() - start);
    assert.equal(l.stats.instances, 251 + 500);
  }
  assert.ok(best < 15, `${best} ms`);
});

test("openings on a corner line: rows left and right of the line end at the same place", () => {
  const post: Node = { type: "part", part: "post" };
  const shape: Shape = { type: "line", points: [[0, 0, 0], [7, 0, 0], [7, 0, -6]], openings: [{ at: 5, width: 1, kind: "gate" }] };
  for (const side of [-1, 0, 1]) {
    const kit = kitOf("line", { type: "along", offset: [0, 0, side], spacing: 0.5, post });
    const xs: number[] = positionsOf(generate(kit, shape), "post").filter((p) => Math.abs(p[2] + side) < 1e-3 || Math.abs(p[2] - side) < 1e-3).map((p) => p[0]);
    assert.ok(xs.length > 5);
    assert.ok(xs.every((x) => x <= 4.5 + 1e-3 || x >= 5.5 - 1e-3), `side ${side}: ${xs}`);
  }
});

test("bend tells corner posts how far the line turns", () => {
  const post: Node = { type: "part", part: "post", when: "abs(bend) > 1", scale: "abs(bend) / 45" };
  const kit = kitOf("line", { type: "along", spacing: 100, post });
  const l = generate(kit, line([0, 0, 0], [4, 0, 0], [4, 0, -4]));
  assert.equal(positionsOf(l, "post").length, 1);
  near(find(l, "post").scales![0], 2, 1e-3);
});

test("holes of an area can have their own edge", () => {
  const hole: Vec3[] = [[2, 0, 2], [4, 0, 2], [4, 0, 4], [2, 0, 4]];
  const kit = kitOf("area", { type: "along", on: "holes", spacing: 1, post: { type: "part", part: "post" } });
  const outline: Vec3[] = [[0, 0, 0], [6, 0, 0], [6, 0, 6], [0, 0, 6]];
  const spots = positionsOf(generate(kit, { type: "area", points: outline, holes: [hole] }), "post");
  assert.equal(spots.length, 8);
  for (const p of spots) near(Math.max(Math.abs(p[0] - 3), Math.abs(p[2] - 3)), 1, 1e-3);
  assert.equal(generate(kit, { type: "area", points: outline }).stats.instances, 0);
});

test("drop is the height above the terrain", () => {
  const slope: Terrain = { height: (x) => -x / 2 };
  const kit = kitOf("area", { type: "grid", ground: "shape", cell: [2, 2], node: { type: "part", part: "post", offset: [0, "-drop", 0] } });
  const l = generate(kit, area([0, 0], [6, 0], [6, 6], [0, 6]), { terrain: slope });
  assert.ok(l.stats.instances > 3);
  for (const p of positionsOf(l, "post")) near(p[1], -p[0] / 2, 1e-3);
});

test("rows beside a line stay parallel to it, even at a very sharp corner", () => {
  const kit = kitOf("line", { type: "along", offset: [0, 0, 1], spacing: 1, post: { type: "part", part: "post" } });
  const l = generate(kit, line([0, 0, 0], [20, 0, 0], [4.68, 0, -12.86])); // turns by 140 degrees
  const first = positionsOf(l, "post").filter((p) => p[2] > 0);
  assert.ok(first.length > 15);
  for (const p of first.slice(0, 15)) near(p[2], 1, 1e-3);
});

const zigzag = (n: number, width = 2000): Shape => ({ type: "line", points: Array.from({ length: n }, (_, i): Vec3 => [(i % 2) * width, 0, i]) });
const spot = (x: number, z = x): Shape => ({ type: "spot", position: [0, 0, 0], size: [x, 1, z] });

test("long lines with tiny spacing need neither much memory nor time", () => {
  const part: Node = { type: "part", part: "bush" };
  for (const root of [{ type: "along", spacing: 0.01 }, { type: "along", spacing: 0.01, post: part, between: part }] as Node[]) {
    const before = process.memoryUsage().heapUsed;
    const start = performance.now();
    const l = generate(kitOf("line", root), zigzag(256));
    assert.ok(performance.now() - start < 3000);
    // All posts of this line at once would take several gigabytes.
    assert.ok(process.memoryUsage().heapUsed - before < 300e6);
    assert.ok(l.stats.instances <= 20000);
  }
});

test("work inside repeated nodes counts, so nothing hangs", () => {
  const bush: Node = { type: "part", part: "bush" };
  const again = (node: Node): Node => ({ type: "repeat", count: 1e5, step: [0, 0, 0.01], node });
  const long = `(${Array.from({ length: 100 }, () => "t").join("+")})`;
  const cases: [string, Node, Shape][] = [
    ["scatter", again({ type: "scatter", density: 1e6, margin: 1000, node: bush }), spot(50)],
    ["fill", again({ type: "fill", material: "dirt", detail: 0.1 }), spot(2000)],
    ["grid", again({ type: "grid", plane: "floor", mode: "rows", cell: [0.02, 2000], minPiece: 1000, node: bush }), spot(2000)],
    ["along", again({ type: "along", spacing: 0.01, between: { type: "group", children: [] } }), spot(2000)],
    ["parallels", again({ type: "along", spacing: 1e6 }), { ...zigzag(256), smooth: true } as Shape],
    ["strip", again({ type: "strip", material: "dirt", width: 0.1, step: 1e6, collider: true }), zigzag(256)],
    ["expressions", again({ type: "choice", options: Array.from({ length: 64 }, () => ({ weight: long, node: { type: "group", children: [] } })) }), spot(5)],
    ["avoid", { type: "group", children: [{ type: "repeat", count: 40000, node: { type: "group", id: "tree", children: [] } }, { type: "scatter", density: 100, avoid: [{ node: "tree", distance: 20 }], node: bush }] }, spot(40)],
  ];
  for (const [name, root, shape] of cases) {
    const kit = kitOf(shape.type, root);
    const start = performance.now();
    const l = generate(kit, shape);
    const took = performance.now() - start;
    // About a second on a free computer, hours without the budget.
    assert.ok(took < 60000, `${name}: ${took} ms`);
    assert.ok(warningCodes(l).includes("limit-steps"), `${name}: ${warningCodes(l)}`);
    // The work is counted, not measured: the end is the same everywhere.
    if (took < 1500) assert.equal(generate(kit, shape).hash, l.hash, name);
  }
});

test("nested sizes and jitter never give endless numbers", () => {
  const nested = (levels: number, more: object): Node => (levels ? { type: "group", ...more, children: [nested(levels - 1, more)] } : { type: "part", part: "post", jitter: { shade: 1e6 } });
  const finite = (l: Layout): void => {
    for (const p of l.parts) for (const list of [p.positions, p.rotations, p.scales, p.tints]) assert.ok(list.every((v) => Number.isFinite(v) && Math.abs(v) <= 1e6));
    for (const c of l.colliders) assert.ok([...c.center, ...c.half, ...c.rotation].every((v) => Number.isFinite(v) && Math.abs(v) <= 1e6));
    for (const m of l.meshes) assert.ok(m.positions.every((v) => Math.abs(v) <= 1e6));
    if (l.bounds) assert.ok([...l.bounds.min, ...l.bounds.max].every(Number.isFinite));
  };
  for (let seed = 0; seed < 5; seed++) {
    const grown = generate(kitOf("spot", nested(8, { scale: 100, jitter: { scale: 1e6, shade: 1e6 }, tint: [4, 4, 4] })), spot(1), { seed });
    finite(grown);
    assert.equal(grown.stats.instances, 1);
    const far = generate(kitOf("spot", nested(14, { scale: 100, offset: [1e5, 0, 0], collider: { size: [1, 1, 1] } })), spot(1), { seed });
    finite(far);
    assert.equal(far.stats.instances, 0);
    assert.ok(warningCodes(far).includes("skipped-part"));
  }
  const lost = generate(kitOf("spot", { type: "fill", material: "dirt", offset: [1e6, 1e6, 0] }), spot(5));
  finite(lost);
  assert.deepEqual([lost.meshes.length, warningCodes(lost)], [0, ["skipped-part"]]);
  finite(generate(fence, straightLine(5), { terrain: { height: () => 1e300 } }));
});

test("an opening across the start of a closed line keeps its width and is one gate", () => {
  const kit = kitOf("line", {
    type: "along",
    spacing: 1,
    post: { type: "part", part: "post" },
    between: { type: "group", children: [], collider: { size: ["length", 1, 0.1] } },
    openings: { gate: { type: "part", id: "gate", part: "panel", length: "length" } },
  }, { parts: { post: { mesh: "post", size: [0.1, 1, 0.1], axis: "y" }, panel: { mesh: "panel", size: [1, 1, 0.1], tolerance: [0.1, 10] } } });
  const square = (places: number[], width = 2): Layout =>
    generate(kit, { type: "line", closed: true, points: [[5, 0, 0], [10, 0, 0], [10, 0, 10], [0, 0, 10], [0, 0, 0]], openings: places.map((place) => ({ at: place, width, kind: "gate" })) });
  for (const middle of [0, 0.4, 8, 20, 39.5, 40]) {
    const l = square([middle]);
    near(l.colliders.reduce((sum, c) => sum + c.half[0] * 2, 0), 38);
    assert.deepEqual(l.warnings, []);
    const gate = find(l, "panel");
    assert.equal(gate.count, 1);
    assert.ok(l.parts.every((p) => p.positions.every(Number.isFinite)));
    if (middle !== 0 && middle !== 40) continue;
    near(gate.scales[0], 2);
    near(at(gate, 0)[0], 5);
    assert.ok(positionsOf(l, "post").every((p) => Math.abs(p[0] - 5) > 0.99 || p[2] > 1), "a post stands in the gate");
  }
  assert.equal(square([20], 50).colliders.length, 0);
  const strip = generate(kitOf("line", { type: "strip", material: "dirt", width: 1 }), { type: "line", closed: true, points: [[5, 0, 0], [10, 0, 0], [10, 0, 10], [0, 0, 10], [0, 0, 0]], openings: [{ at: 0, width: 2, kind: "gap" }] });
  const p = strip.meshes[0].positions;
  for (let i = 0; i < p.length; i += 3) assert.ok(p[i + 2] > 1 || Math.abs(p[i] - 5) > 0.99);
});

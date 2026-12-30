// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Face, area and spot kits over their whole range of params and many random shapes.

import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_LIMITS, dmath, generate, prepareKit, qconj, qmul, qrot, qyaw, validateKit } from "../src/core/index.ts";
import type { FaceOpening, Kit, Layout, Node, Params, PreparedKit, Quat, Shape, Vec3 } from "../src/core/index.ts";
import { areaKits, meadow, paving, plankFloor, woodland } from "../src/kits/area/index.ts";
import { faceKits, stoneWall, timberFrameWall } from "../src/kits/face/index.ts";
import { gableRoofKit, spotKits } from "../src/kits/spot/index.ts";
import { materials, partLibrary } from "../src/parts/index.ts";

const kits = [...faceKits, ...areaKits, ...spotKits];
const ready = new Map<Kit, PreparedKit>(kits.map((k) => [k, prepareKit(k)]));

/** Small seeded generator, so that a failure can be repeated. */
function randomizer(seed: number) {
  let s = seed;
  const next = (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const range = (a: number, b: number): number => a + (b - a) * next();
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)];
  return { next, range, pick };
}
type Random = ReturnType<typeof randomizer>;
const cm = (v: number): number => Math.round(v * 100) / 100;

/** Random params; every third time only the smallest or largest values. */
function randomParams(kit: Kit, r: Random, extreme: boolean): Params {
  const out: Params = {};
  for (const [name, p] of Object.entries(kit.params ?? {})) {
    if (p.type === "boolean") out[name] = r.next() < 0.5;
    else if (p.type === "choice") out[name] = r.pick(p.options).value;
    else {
      const step = p.step ?? (p.type === "integer" ? 1 : 0.01);
      const n = Math.round((p.max - p.min) / step);
      const k = extreme ? (r.next() < 0.5 ? 0 : n) : Math.floor(r.range(0, n + 1));
      out[name] = Math.round((p.min + k * step) * 1e4) / 1e4;
    }
  }
  return out;
}

/** Wall with openings that keep the documented distance of 0.4 m. */
function randomFace(r: Random): Shape & { type: "face"; openings: FaceOpening[] } {
  const length = cm(r.range(0.5, 14));
  const height = cm(r.range(0.5, 7));
  const openings: FaceOpening[] = [];
  let x = r.range(0.4, 1.5);
  while (x + 0.8 < length) {
    const width = Math.min(r.range(0.4, 3), length - x - 0.4);
    const kind = r.pick(["door", "window", "gap"] as const);
    const y = kind === "door" ? 0 : r.range(0, height * 0.7);
    const h = r.next() < 0.2 ? height - y : r.range(0.1, height - y);
    openings.push({ x: cm(x), y: cm(y), width: cm(width), height: cm(Math.max(0.1, h)), kind });
    x += width + r.range(0.41, 3);
  }
  return { type: "face", origin: [cm(r.range(-9, 9)), cm(r.range(-2, 2)), cm(r.range(-9, 9))], angle: Math.round(r.range(0, 360)), length, height, openings };
}

function randomArea(r: Random, radius = r.range(0.8, 12)): Shape & { type: "area" } {
  const n = 3 + Math.floor(r.range(0, 7));
  const [ox, oz] = [r.range(-20, 20), r.range(-20, 20)];
  const points = Array.from({ length: n }, (_, i): Vec3 => {
    const a = (360 * (i + 0.6 * r.next())) / n;
    const d = radius * r.range(0.4, 1);
    return [cm(ox + dmath.cosDeg(a) * d), 0, cm(oz + dmath.sinDeg(a) * d)];
  });
  return { type: "area", points };
}

function randomSpot(r: Random): Shape & { type: "spot" } {
  return { type: "spot", position: [cm(r.range(-9, 9)), 0, cm(r.range(-9, 9))], angle: Math.round(r.range(0, 360)), size: [cm(r.range(0.4, 8)), cm(r.range(0.3, 4)), cm(r.range(0.3, 4))] };
}

const randomShape = (kit: Kit, r: Random): Shape => (kit.shape === "face" ? randomFace(r) : kit.shape === "area" ? randomArea(r) : randomSpot(r));

function assertFinite(l: Layout, about: string): void {
  for (const p of l.parts) for (const list of [p.positions, p.rotations, p.scales, p.tints]) for (const v of list) if (!Number.isFinite(v)) assert.fail(`${about}: ${p.part} has a value that is not finite`);
  for (const m of l.meshes) for (const list of [m.positions, m.normals, m.uvs, m.colors]) for (const v of list) if (!Number.isFinite(v)) assert.fail(`${about}: a surface has a value that is not finite`);
  for (const c of l.colliders) for (const v of [...c.center, ...c.half, ...c.rotation]) if (!Number.isFinite(v)) assert.fail(`${about}: a collider has a value that is not finite`);
}

function assertLimits(l: Layout, about: string): void {
  assert.ok(l.stats.instances <= DEFAULT_LIMITS.maxInstances, about);
  assert.ok(l.stats.vertices <= DEFAULT_LIMITS.maxVertices, about);
  assert.ok(l.stats.colliders <= DEFAULT_LIMITS.maxColliders, about);
}

type Box = { part: string; node: string; center: Vec3; half: Vec3; rotation: Quat };

/** All parts as oriented boxes. */
function boxes(l: Layout): Box[] {
  return l.parts.flatMap((p) =>
    Array.from({ length: p.count }, (_, i) => {
      const rotation = [...p.rotations.subarray(i * 4, i * 4 + 4)] as Quat;
      const s = p.scales.subarray(i * 3, i * 3 + 3);
      const half: Vec3 = [(p.size[0] * s[0]) / 2, (p.size[1] * s[1]) / 2, (p.size[2] * s[2]) / 2];
      const up = qrot(rotation, 0, half[1], 0);
      const at = p.positions.subarray(i * 3, i * 3 + 3);
      return { part: p.part, node: l.nodes[p.nodes[i]], center: [at[0] + up[0], at[1] + up[1], at[2] + up[2]] as Vec3, half, rotation };
    }),
  );
}

/** The box as seen from a frame: position and rotation relative to it. */
function relative(b: Pick<Box, "center" | "half" | "rotation">, origin: Vec3, q: Quat) {
  const inv = qconj(q);
  const center = qrot(inv, b.center[0] - origin[0], b.center[1] - origin[1], b.center[2] - origin[2]);
  const rotation = qmul(inv, b.rotation);
  const axes = [qrot(rotation, 1, 0, 0), qrot(rotation, 0, 1, 0), qrot(rotation, 0, 0, 1)];
  const reach = [0, 1, 2].map((k) => axes.reduce((sum, a, i) => sum + Math.abs(a[k]) * b.half[i], 0));
  return { center, axes, reach };
}

/** Do an oriented box and an axis-aligned box overlap by more than `slack`? Separating axis test. */
function overlaps(b: ReturnType<typeof relative>, half: Vec3, lo: Vec3, hi: Vec3, slack: number): boolean {
  const mid = lo.map((v, i) => (v + hi[i]) / 2);
  const size = lo.map((v, i) => (hi[i] - v) / 2);
  const d = b.center.map((v, i) => v - mid[i]);
  const unit = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const axes = [...unit, ...b.axes, ...unit.flatMap((u) => b.axes.map((a) => [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]]))];
  for (const raw of axes) {
    const l = Math.sqrt(raw[0] * raw[0] + raw[1] * raw[1] + raw[2] * raw[2]);
    if (l < 1e-3) continue;
    const a = raw.map((v) => v / l);
    const dot = (v: readonly number[]): number => v[0] * a[0] + v[1] * a[1] + v[2] * a[2];
    const reach = size.reduce((s, v, i) => s + Math.abs(a[i]) * v, 0) + b.axes.reduce((s, v, i) => s + Math.abs(dot(v)) * half[i], 0);
    if (Math.abs(dot(d)) > reach - slack) return false;
  }
  return true;
}

/** Signed test and distance of a point to a polygon in the XZ plane. */
function outside(points: Vec3[], x: number, z: number): number {
  let inside = false;
  let near = Infinity;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    if (a[2] > z !== b[2] > z && x < ((b[0] - a[0]) * (z - a[2])) / (b[2] - a[2]) + a[0]) inside = !inside;
    const l = (b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2;
    const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / l)) : 0;
    near = Math.min(near, Math.hypot(a[0] + (b[0] - a[0]) * t - x, a[2] + (b[2] - a[2]) * t - z));
  });
  return inside ? 0 : near;
}

function closest(points: Vec3[]): number {
  let best = Infinity;
  points.forEach((a, i) => points.slice(i + 1).forEach((b) => (best = Math.min(best, Math.hypot(a[0] - b[0], a[2] - b[2])))));
  return best;
}

test("the spec's face, area and spot kits exist", () => {
  assert.deepEqual(faceKits.map((k) => k.id), ["timber-frame-wall", "plank-wall", "barn-wall", "stone-wall"]);
  assert.deepEqual(areaKits.map((k) => k.id), ["paving", "plank-floor", "ploughed-field", "meadow", "woodland", "rubble"]);
  assert.deepEqual(spotKits.map((k) => k.id), ["market-stall", "wood-pile", "shelf", "clutter-heap", "gable-roof"]);
});

for (const kit of kits) {
  test(`${kit.id}: is plain data with German labels and known meshes and materials`, () => {
    assert.deepEqual(JSON.parse(JSON.stringify(kit)), kit);
    const result = validateKit(kit);
    assert.ok(result.ok, JSON.stringify(result.ok ? "" : result.errors));
    assert.ok(kit.name.de && kit.description?.en && kit.description.de);
    if (kit.shape !== "area") assert.ok(kit.defaultSize);
    for (const [name, p] of Object.entries(kit.params ?? {})) {
      assert.ok(p.label?.de, `param ${name} needs a German label`);
      if (p.type === "choice") for (const o of p.options) assert.ok(o.label?.de, `${name}.${o.value} needs a German label`);
    }
    const used = new Set<string>();
    const walk = (v: unknown): void => {
      if (typeof v !== "object" || v === null) return;
      for (const [k, w] of Object.entries(v)) {
        if (k === "material" && typeof w === "string") assert.ok(Object.hasOwn(materials, w), `unknown material ${w}`);
        if (k === "part") for (const name of [w].flat()) used.add(name as string);
        walk(w);
      }
    };
    walk(kit.root as Node);
    for (const [name, def] of Object.entries(kit.parts)) {
      assert.ok(used.has(name), `part ${name} is never used`);
      assert.ok(partLibrary.has(def.mesh), `unknown mesh ${def.mesh}`);
      assert.ok(partLibrary.build(def).indices.length > 0);
    }
  });

  test(`${kit.id}: random shapes and params give a clean result`, () => {
    const r = randomizer(kit.id.length * 7919);
    const prepared = ready.get(kit)!;
    for (let i = 0; i < 200; i++) {
      const shape = randomShape(kit, r);
      const params = randomParams(kit, r, i % 3 === 0);
      const about = `${kit.id} #${i} ${JSON.stringify({ shape, params })}`;
      const l = generate(prepared, shape, { seed: i, params });
      assertFinite(l, about);
      assertLimits(l, about);
      assert.deepEqual(l.warnings, [], about);
    }
  });

  test(`${kit.id}: tiny and huge shapes stay within the limits`, () => {
    const prepared = ready.get(kit)!;
    const r = randomizer(5);
    for (const size of [0.05, 0.1, 0.2, 0.3, 60, 300, 1500]) {
      const params = randomParams(kit, r, true);
      const height = Math.min(size, 60);
      const shape: Shape =
        kit.shape === "face" ? { type: "face", origin: [0, 0, 0], length: size, height }
        : kit.shape === "area" ? { type: "area", points: [[0, 0, 0], [size, 0, 0], [size, 0, size], [0, 0, size]] }
        : { type: "spot", position: [0, 0, 0], size: [size, Math.min(size, 10), Math.min(size, 10)] };
      const l = generate(prepared, shape, { seed: 1, params });
      assertFinite(l, `${kit.id} ${size}`);
      assertLimits(l, `${kit.id} ${size}`);
      // Area kits thin out on their own instead of breaking off at a limit.
      if (kit.shape === "area") assert.deepEqual(l.warnings.filter((w) => w.code.startsWith("limit") || w.code === "density-reduced"), [], `${kit.id} ${size} ${JSON.stringify(params)}`);
    }
  });

  test(`${kit.id}: defaults give a visible result that is the same every time`, () => {
    const [length, height, width] = kit.defaultSize ?? [8, 0, 6];
    const shape: Shape =
      kit.shape === "face" ? { type: "face", origin: [0, 0, 0], length, height }
      : kit.shape === "area" ? { type: "area", points: [[0, 0, 0], [length, 0, 0], [length, 0, width], [0, 0, width]] }
      : { type: "spot", position: [0, 0, 0], size: [length, height, width] };
    const a = generate(kit, shape, { seed: 4 });
    assert.ok(a.stats.instances >= 3);
    assert.deepEqual(a.warnings, []);
    assert.equal(a.hash, generate(ready.get(kit)!, shape, { seed: 4 }).hash);
  });
}

/** Parts that belong into an opening or hang beside it. */
const FITTINGS = /^(door|lattice|shutter)\d/;

for (const kit of faceKits) {
  test(`${kit.id}: openings stay free of parts and colliders, everything stays in the wall`, () => {
    const r = randomizer(77);
    for (let i = 0; i < 120; i++) {
      const shape = randomFace(r);
      const params = randomParams(kit, r, i % 3 === 0);
      const l = generate(ready.get(kit)!, shape, { seed: i, params });
      const about = `${kit.id} #${i} ${JSON.stringify({ shape, params })}`;
      const angle = shape.angle ?? 0;
      const q = qyaw(dmath.cosDeg(angle), -dmath.sinDeg(angle));
      const post = kit === stoneWall ? (params.thickness as number) / 2 + 0.03 : 0.12;
      const solids = [...boxes(l).filter((b) => !FITTINGS.test(b.part)), ...l.colliders.map((c) => ({ part: "collider", center: c.center, half: c.half, rotation: c.rotation }))];
      for (const b of solids) {
        const at = relative(b, shape.origin, q);
        assert.ok(at.center[0] - at.reach[0] > -post && at.center[0] + at.reach[0] < shape.length + post, `${b.part} leaves the wall sideways, ${about}`);
        assert.ok(at.center[1] - at.reach[1] > -0.01 && at.center[1] + at.reach[1] < shape.height + 0.02, `${b.part} leaves the wall in height, ${about}`);
        for (const o of shape.openings) {
          if (overlaps(at, b.half, [o.x, o.y, -1], [o.x + o.width, Math.min(shape.height, o.y + o.height), 1], 0.012)) assert.fail(`${b.part} blocks the ${o.kind} at ${o.x}, ${about}`);
        }
      }
    }
  });

  test(`${kit.id}: an open door leaves the way through free, and the wall beside it is solid`, () => {
    const shape: Shape = { type: "face", origin: [0, 0, 0], length: 6, height: 2.6, openings: [{ x: 2, y: 0, width: 1, height: 2, kind: "door" }] };
    const l = generate(kit, shape, { params: { doors: "open" } });
    const hit = (x: number, y: number): boolean => l.colliders.some((c) => overlaps(relative(c, [0, 0, 0], [0, 0, 0, 1]), c.half, [x - 0.01, y - 0.01, -0.01], [x + 0.01, y + 0.01, 0.01], 0));
    for (let y = 0.05; y < 1.99; y += 0.1) for (let x = 2.02; x < 2.99; x += 0.1) assert.ok(!hit(x, y), `blocked at ${x}, ${y}`);
    for (const [x, y] of [[0.02, 1], [1, 1], [1.95, 1], [3.05, 1], [5.98, 2.5], [2.5, 2.3]]) assert.ok(hit(x, y), `not solid at ${x}, ${y}`);
    for (const b of boxes(l).filter((b) => b.part.startsWith("door"))) {
      assert.ok(!overlaps(relative(b, [0, 0, 0], [0, 0, 0, 1]), b.half, [2, 0.1, -0.1], [3, 1.9, 0.1], 0), "the open door stands in the way");
    }
  });

  test(`${kit.id}: four walls close at the corners`, () => {
    const corners: Vec3[] = [[-3, 0, 2], [3, 0, 2], [3, 0, -2], [-3, 0, -2]];
    const walls = corners.map((origin, i) => generate(kit, { type: "face", origin, angle: 90 * i, length: i % 2 ? 4 : 6, height: 2.6 }));
    walls.forEach((wall, i) => {
      const next = walls[(i + 1) % 4];
      const at = corners[(i + 1) % 4];
      // The start of the next wall covers the end of this one on all sides, up to the top.
      const near = (l: Layout) => l.colliders.filter((c) => Math.hypot(c.center[0] - at[0], c.center[2] - at[2]) < 0.01);
      const [end] = near(wall);
      const [start] = near(next);
      assert.ok(end && start, "both walls have a post at the corner");
      assert.ok(start.half[0] > end.half[0] && start.half[2] > end.half[2]);
      for (const l of [wall, next]) {
        const thick = Math.min(...l.colliders.filter((c) => c.half[0] > 1).map((c) => c.half[2]));
        assert.ok(start.half[0] >= thick, "the post covers the thickness of both walls");
      }
    });
  });
}

test("timber-frame wall: bays are equal within a section and only their number changes with the length", () => {
  const prepared = ready.get(timberFrameWall)!;
  let last = 0;
  for (let length = 2; length <= 12; length = cm(length + 0.13)) {
    const l = generate(prepared, { type: "face", origin: [0, 0, 0], length, height: 2.6 }, { params: { bay: 1.2 } });
    const xs = [...new Set(boxes(l).filter((b) => /^(post|startPost|endPost)\d/.test(b.part)).map((b) => Math.round(b.center[0] * 1000) / 1000))].sort((a, b) => a - b);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.003, `uneven bays at ${length}: ${gaps}`);
    assert.ok(gaps[0] > 0.8 && gaps[0] < 1.6);
    assert.ok(gaps.length >= last, "a longer wall never has fewer bays");
    last = gaps.length;
  }
});

for (const kit of areaKits) {
  test(`${kit.id}: parts stay inside the outline`, () => {
    const r = randomizer(99);
    for (let i = 0; i < 60; i++) {
      const shape = randomArea(r);
      const l = generate(ready.get(kit)!, shape, { seed: i, params: randomParams(kit, r, i % 3 === 0) });
      for (const b of boxes(l)) assert.ok(outside(shape.points, b.center[0], b.center[2]) < 0.12, `${kit.id} #${i}: ${b.part} lies outside by ${outside(shape.points, b.center[0], b.center[2])}`);
      for (const m of l.meshes) for (let k = 0; k < m.positions.length; k += 3) assert.ok(outside(shape.points, m.positions[k], m.positions[k + 2]) < 0.01);
    }
  });
}

test("paving and plank floor: holes stay free", () => {
  const hole: Vec3[] = [[3, 0, 2], [5, 0, 2], [5, 0, 4], [3, 0, 4]];
  for (const kit of [paving, plankFloor]) {
    for (const angle of [0, 35]) {
      const l = generate(kit, { type: "area", points: [[0, 0, 0], [9, 0, 0], [9, 0, 7], [0, 0, 7]], holes: [hole] }, { params: { angle } });
      for (const b of boxes(l)) {
        const slack = 0.02;
        assert.ok(!overlaps(relative(b, [0, 0, 0], [0, 0, 0, 1]), b.half, [3, -1, 2], [5, 3, 4], slack), `${kit.id}: ${b.part} covers the hole`);
      }
    }
  }
});

test("woodland and meadow: minimum distance, edge and avoid circles are respected", () => {
  const r = randomizer(3);
  for (let i = 0; i < 15; i++) {
    const shape = randomArea(r, 25);
    shape.avoid = [[shape.points[0][0] * 0.5, shape.points[0][2] * 0.5, 4]];
    const params = randomParams(woodland, r, false);
    const wood = generate(ready.get(woodland)!, shape, { seed: i, params });
    const trees = boxes(wood).filter((b) => /^(tree|conifer)/.test(b.part));
    // The trunk stands at the bottom centre.
    const feet = wood.parts.filter((p) => /^(tree|conifer)/.test(p.part)).flatMap((p) => Array.from({ length: p.count }, (_, k): Vec3 => [p.positions[k * 3], 0, p.positions[k * 3 + 2]]));
    assert.equal(feet.length, trees.length);
    assert.ok(closest(feet) >= (params.treeDistance as number) - 1e-4);
    for (const p of feet) assert.ok(Math.hypot(p[0] - shape.avoid[0][0], p[2] - shape.avoid[0][1]) >= 4);
    const grass = generate(ready.get(meadow)!, shape, { seed: i, params: { grass: 5 } });
    const tufts = grass.parts.filter((p) => p.part.startsWith("tuft")).flatMap((p) => Array.from({ length: p.count }, (_, k): Vec3 => [p.positions[k * 3], 0, p.positions[k * 3 + 2]]));
    assert.ok(closest(tufts) >= 0.3 - 1e-4);
  }
});

for (const kit of spotKits.filter((k) => k !== gableRoofKit)) {
  test(`${kit.id}: stays within the drawn box`, () => {
    const r = randomizer(41);
    // How far the kit may reach out: [sideways, up].
    const [side, up] = { "market-stall": [0.21, 0.03], "wood-pile": [0.06, 0.12], shelf: [0.06, 0.06], "clutter-heap": [0.12, 0.02] }[kit.id]!;
    for (let i = 0; i < 120; i++) {
      const shape = randomSpot(r);
      const l = generate(ready.get(kit)!, shape, { seed: i, params: randomParams(kit, r, i % 3 === 0) });
      const angle = shape.angle ?? 0;
      const q = qyaw(dmath.cosDeg(angle), -dmath.sinDeg(angle));
      for (const b of [...boxes(l), ...l.colliders.map((c) => ({ part: "collider", ...c }))]) {
        const at = relative(b, shape.position, q);
        const about = `${kit.id} #${i} ${b.part} ${JSON.stringify(shape.size)} at ${at.center.map(cm)} reach ${at.reach.map(cm)}`;
        assert.ok(Math.abs(at.center[0]) + at.reach[0] <= shape.size[0] / 2 + side, about);
        assert.ok(Math.abs(at.center[2]) + at.reach[2] <= shape.size[2] / 2 + side, about);
        assert.ok(at.center[1] - at.reach[1] >= -0.05 && at.center[1] + at.reach[1] <= shape.size[1] + up, about);
      }
    }
  });
}

test("clutter heap: solid goods do not run into each other", () => {
  const r = randomizer(12);
  for (let i = 0; i < 200; i++) {
    const shape = randomSpot(r);
    const l = generate(ready.get(spotKits[3])!, { ...shape, angle: 0, position: [0, 0, 0] }, { seed: i, params: { amount: 1.5 } });
    const solid = boxes(l).filter((b) => /^(barrel|crateA|crateOpen)/.test(b.part));
    solid.forEach((a, k) => {
      for (const b of solid.slice(k + 1)) {
        // Turn everything so that the first box is axis-aligned.
        const at = relative(b, a.center, a.rotation);
        assert.ok(!overlaps(at, b.half, a.half.map((v) => -v) as Vec3, a.half, 0.03), `#${i}: ${a.part} and ${b.part}`);
      }
    });
  }
});

test("gable roof: slopes meet at the ridge, rest on the walls and cover them", () => {
  const r = randomizer(8);
  for (let i = 0; i < 200; i++) {
    const [length, height, width] = [cm(r.range(1.5, 9)), cm(r.range(0.6, 4)), cm(r.range(1.5, 7))];
    const params: Params = { ...randomParams(gableRoofKit, r, i % 3 === 0), gable: "plaster" };
    const l = generate(ready.get(gableRoofKit)!, { type: "spot", position: [0, 0, 0], size: [length, height, width] }, { seed: i, params });
    const along = length >= width ? 0 : 2;
    const across = 2 - along;
    const half = (Math.min(length, width) + (params.wallThickness as number)) / 2;
    const slabs = l.meshes.filter((m) => m.material === "wood");
    const gable = l.meshes.find((m) => m.material === "plaster")!;
    assert.equal(slabs.length, 2);
    // Height of the lowest slab vertex near a distance from the ridge line, by the plane of the underside.
    const slope = height / half;
    for (const m of slabs) {
      let top = -Infinity;
      let ridge = Infinity;
      for (let k = 0; k < m.positions.length; k += 3) {
        if (m.positions[k + 1] > top) {
          top = m.positions[k + 1];
          ridge = Math.abs(m.positions[k + across]);
        }
        const plane = height - Math.abs(m.positions[k + across]) * slope;
        assert.ok(m.positions[k + 1] > plane - 0.02 * (1 + slope), `#${i}: the slab reaches below the walls`);
      }
      assert.ok(ridge < 0.01, `#${i}: the slope ends ${ridge} m before the ridge`);
    }
    for (let k = 0; k < gable.positions.length; k += 3) {
      const plane = height - Math.abs(gable.positions[k + across]) * slope;
      assert.ok(gable.positions[k + 1] <= plane + 0.02 * (1 + slope), `#${i}: the gable wall pokes through the roof`);
      assert.ok(Math.abs(gable.positions[k + along]) <= Math.max(length, width) / 2 + 0.001);
    }
    // The ridge cap sits on the line where both slopes meet, over its full length.
    const caps = boxes(l).filter((b) => /^(saddle|cap)/.test(b.part));
    assert.ok(caps.length > 0);
    const reach = Math.max(...caps.map((b) => b.center[along] + b.half[0]));
    assert.ok(Math.abs(reach - (Math.max(length, width) / 2 + (params.overhangGable as number))) < 0.01);
    for (const b of caps) assert.ok(Math.abs(b.center[across]) < 1e-3);
    assert.equal(l.colliders.length, 2);
  }
});

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { ScallionError, generate, KIT_LIMITS, prepareKit, validateKit, validateShape } from "../../src/core/index.ts";
import type { Kit, Node, Shape } from "../../src/core/index.ts";
import { area, examples, fence, kitOf, line, straightLine } from "./fixtures.ts";

function problems(value: unknown): string[] {
  const r = validateKit(value);
  return r.ok ? [] : r.errors.map((e) => `${e.path}: ${e.message}`);
}

test("valid kits pass and come back as clean copies", () => {
  for (const [, kit] of examples) {
    const r = validateKit(kit);
    assert.ok(r.ok, JSON.stringify(!r.ok && r.errors));
    assert.deepEqual(r.value, kit);
    assert.notEqual(r.value, kit);
  }
});

test("mistakes are reported with their path", () => {
  const base = (root: unknown, more = {}): unknown => ({ ...kitOf("line", root as Node), ...more });
  const cases: [unknown, RegExp][] = [
    [null, /expected an object/],
    [[], /expected an object, got a list/],
    [{}, /^id: /],
    [base({ type: "part", part: "nope" }), /^root\.part: the kit has no part "nope"/],
    [base({ type: "part", part: "toString" }), /^root\.part: the kit has no part/],
    [base({ type: "wat" }), /^root\.type: expected one of part, group/],
    [base({ type: "along" }), /^root\.spacing: is required/],
    [base({ type: "along", spacing: 1, spacign: 2 }), /^root: unknown field "spacign"/],
    [base({ type: "along", spacing: "foo + 1" }), /^root\.spacing: unknown name "foo"/],
    [base({ type: "along", spacing: "1 +" }), /^root\.spacing: bad expression/],
    [base({ type: "along", spacing: NaN }), /^root\.spacing: expected a finite number/],
    [base({ type: "along", spacing: Infinity }), /finite/],
    [base({ type: "along", spacing: 1, on: "top" }), /^root\.on: expected one of path/],
    [base({ type: "along", spacing: 1, offset: [1, 0, 0] }), /^root\.offset\[0\]: must be 0/],
    [base({ type: "along", spacing: 1, between: { type: "group", children: [{ type: "part", part: "x" }] } }), /^root\.between\.children\[0\]\.part/],
    [base({ type: "grid", cell: [1, 1], node: { type: "part", part: "post" } }), /^root: grid needs/],
    [base({ type: "fill", material: "x" }), /^root: fill needs/],
    [base({ type: "roof", style: "gable" }), /^root: roof needs/],
    [base({ type: "group", rotate: [0, 1, 0], children: [] }), /^root\.rotate: not possible directly on a line/],
    [base({ type: "strip", material: "x" }), /needs either width or profile/],
    [base({ type: "scatter", density: 1, node: { type: "part", part: "post" } }), /^root\.width: is required/],
    [base({ type: "group", children: [{ type: "group", id: "a", children: [] }, { type: "group", id: "a", children: [] }] }), /used twice/],
    [base({ type: "scatter", density: 1, width: 1, avoid: [{ node: "ghost", distance: 1 }], node: { type: "part", part: "post" } }), /no node has the id "ghost"/],
    [base({ type: "group", vars: { index: 1 }, children: [] }), /^root\.vars\.index: this name is already taken/],
    [base({ type: "group", children: [] }, { params: { length: { type: "number", min: 0, max: 1, default: 0 } } }), /^params\.length: this name is already taken/],
    [base({ type: "group", children: [] }, { params: { a: { type: "number", min: 0, max: 1, default: 5 } } }), /^params\.a\.default/],
    [base({ type: "group", children: [] }, { params: { a: { type: "choice", options: [{ value: "x" }], default: "y" } } }), /^params\.a\.default/],
    [base({ type: "group", children: [] }, { version: "1" }), /^version: expected MAJOR/],
    [base({ type: "group", children: [] }, { parts: { p: { mesh: "m", size: [1, 0, 1] } } }), /^parts\.p\.size\[1\]: must be between/],
    [base({ type: "group", children: [] }, { parts: { p: { mesh: "m", size: [1, 1, 1], tolerance: [1.1, 1.2] } } }), /must include 1/],
  ];
  for (const [value, want] of cases) assert.ok(problems(value).some((p) => want.test(p)), `${want} not in ${problems(value).join(" | ")}`);
});

test("prototype pollution is refused", () => {
  const text = JSON.stringify(fence);
  for (const bad of ["__proto__", "constructor", "prototype"]) {
    for (const [from, to] of [['"post":{"mesh"', `"${bad}":{"mesh"`], ['"spacing":{', `"${bad}":{`], ['{"type":"along"', `{"${bad}":{"x":1},"type":"along"`]]) {
      assert.ok(text.includes(from));
      assert.ok(problems(JSON.parse(text.replace(from, to))).length > 0, `${bad} in ${from}`);
    }
  }
  assert.equal(({} as Record<string, unknown>).x, undefined);
});

test("oversized kits are refused quickly", () => {
  let deep: Node = { type: "group", children: [] };
  for (let i = 0; i < 5000; i++) deep = { type: "group", children: [deep] };
  const wide = (n: number, inner: Node): Node => ({ type: "group", children: Array.from({ length: n }, () => inner) });
  const start = performance.now();
  assert.ok(problems(kitOf("line", deep)).some((p) => /nested deeper/.test(p)));
  assert.ok(problems(kitOf("line", wide(64, wide(64, wide(64, wide(64, { type: "group", children: [] })))))).some((p) => /more than 512 nodes/.test(p)));
  assert.ok(problems(kitOf("line", wide(1e5, { type: "group", children: [] }))).some((p) => /at most 64/.test(p)));
  assert.ok(problems({ ...fence, parts: Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`p${i}`, fence.parts.post])) }).some((p) => /at most 128/.test(p)));
  assert.ok(problems({ ...fence, name: { en: "x".repeat(1e6) } }).some((p) => /longer than/.test(p)));
  const noisy = Object.fromEntries(Array.from({ length: 1e4 }, (_, i) => [`k${i}`, 1]));
  assert.ok(problems(noisy).length <= KIT_LIMITS.maxErrors);
  assert.ok(performance.now() - start < 1000);
});

test("randomly damaged kits never crash or hang", () => {
  let state = 12345;
  const rnd = (n: number): number => (state = Math.imul(state, 1103515245) + 12345 >>> 0) / 4294967296 * n | 0;
  const junk: unknown[] = [null, -1, 0, 1e9, 1e-9, "", "length / 0", "rand(index)", "height * 1000", [], {}, true, [1], "__proto__", "x".repeat(300), { type: "part", part: "post" }, { type: "group", children: [] }];
  const damage = (value: unknown): void => {
    let at = value as Record<string, unknown>;
    for (;;) {
      const keys = Object.keys(at);
      if (!keys.length) return;
      const key = keys[rnd(keys.length)];
      const next = at[key];
      if (typeof next !== "object" || next === null || rnd(20) === 0) {
        at[key] = typeof next === "number" && rnd(5) > 0 ? next * [0, -1, 0.01, 100, 1e4][rnd(5)] : junk[rnd(junk.length)];
        return;
      }
      at = next as Record<string, unknown>;
    }
  };
  let ran = 0;
  let slowest = 0;
  for (let i = 0; i < 3000; i++) {
    const [, kit, shape] = examples[i % examples.length];
    const k = structuredClone(kit);
    const s = structuredClone(shape);
    damage(k);
    if (i % 3 === 0) damage(s);
    const start = performance.now();
    try {
      const l = generate(k, s, { seed: i });
      ran++;
      for (const p of l.parts) assert.ok(p.positions.every(Number.isFinite) && p.rotations.every(Number.isFinite) && p.scales.every(Number.isFinite));
      for (const m of l.meshes) assert.ok(m.positions.every(Number.isFinite) && m.normals.every(Number.isFinite) && m.uvs.every(Number.isFinite));
    } catch (e) {
      if (!(e instanceof ScallionError)) throw new Error(`run ${i}`, { cause: e });
      assert.ok(e.errors.length > 0);
    }
    slowest = Math.max(slowest, performance.now() - start);
  }
  assert.ok(ran > 200, `only ${ran} kits were still valid`);
  assert.ok(slowest < 3000, `${slowest} ms`);
});

test("shapes are checked", () => {
  const many = Array.from({ length: 300 }, (_, i): [number, number, number] => [i, 0, 0]);
  const cases: [unknown, RegExp][] = [
    [null, /^type/],
    [{ type: "blob" }, /^type: expected one of line, face, area, spot/],
    [{ type: "line", points: [[0, 0, 0]] }, /^points: needs at least 2/],
    [{ type: "line", points: many }, /^points: at most 256/],
    [{ type: "line", points: [[0, 0, 0], [1, NaN, 0]] }, /^points\[1\]\[1\]: expected a finite number/],
    [{ type: "line", points: [[0, 0, 0], [1, 0]] }, /^points\[1\]: needs at least 3/],
    [{ type: "line", points: [[0, 0, 0], [5000, 0, 0]] }, /^points: larger than 2000 m/],
    [{ type: "line", points: [[0, 0, 0], [1e9, 0, 0]] }, /^points\[1\]\[0\]: must be between/],
    [{ type: "line", points: [[0, 0, 0], [1, 0, 0]], extra: 1 }, /unknown field "extra"/],
    [{ type: "line", points: [[0, 0, 0], [1, 0, 0]], openings: [{ at: 0, width: 1, kind: "door" }] }, /^openings\[0\]\.kind/],
    [{ type: "area", points: [[0, 0, 0], [1, 0, 0]] }, /^points: needs at least 3/],
    [{ type: "area", points: many.slice(0, 200), holes: [many.slice(0, 100)] }, /^holes\[0\]: at most 56/],
    [{ type: "face", origin: [0, 0, 0], length: 0, height: 1 }, /^length: must be between/],
    [{ type: "face", origin: [0, 0, 0], length: 1, height: 1, direction: [0, 0] }, /^direction: must not be zero/],
    [{ type: "spot", position: [0, 0, 0], size: [1, 1] }, /^size/],
    [{ type: "line", points: { length: 5 } }, /^points: expected a list/],
  ];
  for (const [shape, want] of cases) {
    const r = validateShape(shape);
    assert.ok(!r.ok && r.errors.some((e) => want.test(`${e.path}: ${e.message}`)), String(want));
  }
});

test("holes count towards the largest dimension, and common problems have a code", () => {
  const points = [[0, 0, 0], [5, 0, 0], [5, 0, 5], [0, 0, 5]];
  const problemsOf = (holes: unknown): unknown => {
    const r = validateShape({ type: "area", points, holes });
    return r.ok ? [] : r.errors.map((e) => [e.path, e.code, e.values]);
  };
  assert.deepEqual(problemsOf([[[1, 0, 1], [2, 0, 1], [2, 0, 2]]]), []);
  assert.deepEqual(problemsOf([[[-1e5, 0, -1e5], [1e5, 0, -1e5], [1e5, 0, 1e5]]]), [["holes[0]", "too-large", { max: 2000 }]]);
  assert.deepEqual(problemsOf([[[9e4, 0, 9e4], [9e4 + 1, 0, 9e4], [9e4, 0, 9e4 + 1]]]), [["holes[0]", "too-large", { max: 2000 }]]);
  assert.deepEqual(problemsOf(Array(33).fill([[1, 0, 1], [2, 0, 1], [2, 0, 2]])), [["holes", "too-many", { max: 32, got: 33 }]]);
});

test("shapes are rounded to centimetres and angles to 0..360", () => {
  const r = validateShape({ type: "face", origin: [1.23456, -0.001, 2], direction: [0, -5], length: 2.005, height: 1 });
  assert.ok(r.ok && r.value.type === "face");
  assert.deepEqual(r.value.origin, [1.23, 0, 2]);
  assert.equal(r.value.angle, 90);
  const again = validateShape(r.value);
  assert.deepEqual(again, r);
  const turned = validateShape({ type: "spot", position: [0, 0, 0], size: [1, 1, 1], angle: -0.001 });
  assert.ok(turned.ok && turned.value.type === "spot" && turned.value.angle === 0);
});

test("generate refuses wrong input with ScallionError", () => {
  assert.throws(() => generate(fence, area([0, 0], [1, 0], [1, 1])), /needs a line, got a area/);
  assert.throws(() => generate(fence, straightLine(5), { seed: -1 }), ScallionError);
  assert.throws(() => generate(fence, straightLine(5), { seed: 1.5 }), ScallionError);
  assert.throws(() => generate({} as Kit, straightLine(5)), ScallionError);
  assert.throws(() => generate(fence, null as unknown as Shape), ScallionError);
});

test("the kit hash covers content, not texts or field order", () => {
  const h = (k: unknown): string => prepareKit(k).hash;
  const reversed = (v: unknown): unknown => (Array.isArray(v) ? v.map(reversed) : typeof v === "object" && v !== null ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reversed(x)])) : v);
  assert.equal(h({ ...fence, name: { en: "Other" }, description: { en: "Text" } }), h(fence));
  assert.equal(h({ ...fence, root: reversed(fence.root) }), h(fence));
  // Variables may use and hide earlier ones, so their order is content.
  const vars = (inner: Record<string, number | string>): Kit => kitOf("spot", { type: "group", vars: { x: 1 }, children: [{ type: "part", part: "post", vars: inner, offset: ["y", 0, 0] }] });
  assert.notEqual(h(vars({ y: "x", x: 5 })), h(vars({ x: 5, y: "x" })));
  assert.equal(h(vars({ x: 5, y: "x" })), h(vars({ x: 5, y: "x" })));
  assert.notEqual(h({ ...fence, version: "1.0.1" }), h(fence));
  assert.notEqual(h({ ...fence, parts: { ...fence.parts, post: { ...fence.parts.post, size: [0.12, 1.3, 0.12] } } }), h(fence));
});

test("a prepared kit cannot be forged or changed", () => {
  const kit = prepareKit(fence);
  assert.equal(prepareKit(kit), kit);
  assert.throws(() => prepareKit({ ...kit }), ScallionError);
  assert.throws(() => {
    (kit.kit.parts.post.size as number[])[0] = 5;
  }, TypeError);
  const own = structuredClone(fence);
  const before = generate(own, straightLine(5)).hash;
  own.parts.post.tint = [0.5, 0.5, 0.5];
  assert.notEqual(generate(own, straightLine(5)).hash, before);
});

test("kit limits can only lower the general ones", () => {
  const kit = (n: number): Kit => ({ ...fence, limits: { maxInstances: n } });
  assert.equal(generate(kit(10), straightLine(100)).stats.instances, 10);
  assert.equal(generate(kit(400000), straightLine(100), { limits: { maxInstances: 20 } }).stats.instances, 20);
  assert.throws(() => generate({ ...fence, limits: { maxPoints: 2 } }, line([0, 0, 0], [1, 0, 0], [2, 0, 0])), /at most 2/);
});

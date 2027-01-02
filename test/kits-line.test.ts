// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { cost, generate, prepareKit, validateKit } from "../src/core/index.ts";
import type { Kit, Layout, LineShape, Params, Vec3 } from "../src/core/index.ts";
import { lineKits } from "../src/kits/line/index.ts";
import { isMaterial, partInfo, partLibrary } from "../src/parts/index.ts";
import { positionsOf } from "./core/fixtures.ts";

const hill = { height: (x: number, z: number): number => 0.002 * x * z + 0.0015 * x * x - 0.001 * z * z };
const line = (points: Vec3[], more: Partial<LineShape> = {}): LineShape => ({ type: "line", points, ...more });
const smooth = (kit: Kit): boolean => kit.tags?.includes("smooth") ?? false;

/** Default params, every param at both ends, every choice. */
function* settings(kit: Kit): Generator<Params> {
  yield {};
  for (const [name, p] of Object.entries(kit.params ?? {})) {
    if (p.type === "choice") for (const o of p.options) yield { [name]: o.value };
    else if (p.type === "boolean") yield { [name]: !p.default };
    else {
      yield { [name]: p.min };
      yield { [name]: p.max };
    }
  }
}

const describe = (l: Layout): string => l.warnings.map((w) => `${w.code} ${w.node}: ${w.message}`).join("\n");

test("all 14 line kits are valid plain JSON with texts in both languages", () => {
  assert.equal(lineKits.length, 14);
  assert.equal(new Set(lineKits.map((k) => k.id)).size, 14);
  for (const kit of lineKits) {
    const result = validateKit(JSON.parse(JSON.stringify(kit)));
    assert.ok(result.ok, `${kit.id}: ${JSON.stringify(result)}`);
    assert.deepEqual(JSON.parse(JSON.stringify(kit)), kit);
    for (const text of [kit.name, kit.description, ...Object.values(kit.params ?? {}).map((p) => p.label)]) assert.ok(text?.en && text.de, kit.id);
  }
});

test("every part and material of the kits exists", () => {
  for (const kit of lineKits) {
    for (const [name, def] of Object.entries(kit.parts)) {
      const info = partInfo(def.mesh);
      assert.ok(info, `${kit.id}.${name}`);
      assert.ok(partLibrary.build(def).indices.length > 0);
      assert.ok(Number(def.options?.variant ?? 0) < info.variants, `${kit.id}.${name}: no such variant`);
    }
    for (const [, material] of JSON.stringify(kit.root).matchAll(/"material":"([^"]+)"/g)) assert.ok(isMaterial(material), `${kit.id}: ${material}`);
  }
});

test("no warnings and nothing stretched, for many lengths and settings", () => {
  for (const raw of lineKits) {
    const kit = prepareKit(raw);
    for (const params of settings(raw)) {
      for (let length = 0.9; length < 13; length += params && Object.keys(params).length ? 1.37 : 0.13) {
        const l = generate(kit, line([[0, 0, 0], [length, 0, 0]]), { seed: 3, params });
        // A short road has no room for a turning place and says so.
        if (/"turn"/.test(JSON.stringify(params)) && length < 12) l.warnings = l.warnings.filter((w) => w.code !== "road-turn");
        assert.equal(describe(l), "", `${raw.id} ${JSON.stringify(params)} ${length.toFixed(2)} m`);
      }
      const bent = line([[0, 0, 0], [9, 0, 0], [14, 0, -7], [2, 0, -12]], { smooth: smooth(raw) });
      for (const terrain of [undefined, hill]) assert.equal(describe(generate(kit, bent, { seed: 5, params, terrain })), "", `${raw.id} ${JSON.stringify(params)} bent`);
    }
  }
});

test("closed loops, corners and curves work", () => {
  for (const kit of lineKits) {
    // A road with pavements is wider than such a small yard.
    const k = kit.id === "town-road" ? 2.5 : 1;
    for (const shape of [line([[0, 0, 0], [8 * k, 0, 0], [8 * k, 0, 6 * k], [0, 0, 6 * k]], { closed: true }), line([[0, 0, 0], [8, 0, 1], [15, 0, 8]], { smooth: true })]) {
      const l = generate(kit, shape, { seed: 1, terrain: hill });
      assert.equal(describe(l), "", kit.id);
      assert.ok(l.stats.instances > 0);
    }
  }
});

test("gates leave the way free and get wings for every usual width", () => {
  for (const kit of lineKits.filter((k) => JSON.stringify(k.root).includes('"gate":'))) {
    for (let width = 0.8; width <= 4; width += 0.1) {
      const l = generate(kit, line([[0, 0, 0], [16, 0, 0]], { openings: [{ at: 8, width, kind: "gate" }] }), { seed: 2 });
      assert.equal(describe(l), "", `${kit.id} ${width.toFixed(1)}`);
      const wings = [...positionsOf(l, "gate"), ...positionsOf(l, "gateNarrow"), ...positionsOf(l, "leaf"), ...positionsOf(l, "leafNarrow")];
      assert.ok(wings.length > 0, `${kit.id} ${width.toFixed(1)}: no gate`);
      for (const p of wings) assert.ok(Math.abs(p[0] - 8) < width / 2, `${kit.id}: gate outside of the opening`);
    }
    // Inside a gap there is neither wall nor collider.
    const gap = generate(kit, line([[0, 0, 0], [16, 0, 0]], { openings: [{ at: 8, width: 3, kind: "gap" }] }), { seed: 2 });
    for (const c of gap.colliders) assert.ok(Math.abs(c.center[0] - 8) > 1.4 || c.half[0] > 5, `${kit.id}: collider in the gap at ${c.center}`);
  }
});

test("walls and fences stay upright and on the ground on a slope", () => {
  const slope = { height: (x: number): number => x * 0.25 };
  for (const [id, part] of [["dry-stone-wall", "cap"], ["post-and-rail-fence", "post"], ["palisade", "stake"]]) {
    const kit = lineKits.find((k) => k.id === id)!;
    const l = generate(kit, line([[0, 0, 0], [12, 0, 0]]), { seed: 4, terrain: slope });
    const tops = [0, 1, 2].flatMap((i) => positionsOf(l, `${part}${i}`));
    assert.ok(tops.length > 3, id);
    for (const p of tops) assert.ok(p[0] > -0.1 && p[0] < 12.1, `${id}: part beyond the end at ${p[0]}`);
    const above = tops.map((p) => p[1] - p[0] * 0.25);
    assert.ok(Math.max(...above) - Math.min(...above) < 0.05, id);
  }
});

test("100 m stay affordable", () => {
  for (const kit of lineKits) {
    const l = generate(kit, line([[0, 0, 0], [100, 0, 0]]), { seed: 1 });
    assert.equal(describe(l), "", kit.id);
    let triangles = l.stats.triangles;
    for (const p of l.parts) triangles += (partLibrary.build(kit.parts[p.part]).indices.length / 3) * p.count;
    assert.ok(l.stats.instances < 6000 && triangles < 200000, `${kit.id}: ${l.stats.instances} parts, ${triangles} triangles`);
    assert.ok(l.stats.colliders < 800, `${kit.id}: ${l.stats.colliders} colliders`);
    assert.ok(cost(l, kit));
  }
});

test("the results are pinned", () => {
  const shape = (kit: Kit): LineShape => line([[0, 0, 0], [9.5, 0.4, 0], [12, 0.4, -6]], smooth(kit) ? { smooth: true } : { openings: [{ at: 4, width: 1.4, kind: "gate" }] });
  // A changed hash means: raise the version of the kit, then update the value.
  const actual = Object.fromEntries(lineKits.map((kit) => [`${kit.id} ${kit.version}`, generate(kit, shape(kit), { seed: 42, terrain: hill }).hash]));
  assert.deepEqual(actual, {
    "cobbled-street 1.0.0": "9ee9c8685c233502",
    "corduroy-road 1.0.0": "5b155d324998b2ec",
    "town-road 1.0.0": "085e8aa8e49a739a",
    "dirt-path 1.0.0": "ecb11b16bf330c31",
    "dry-stone-wall 1.0.0": "e7960feb28d2cfbf",
    "footbridge 1.0.0": "48dacbfcb939eb70",
    "hedge 1.0.0": "81795841b043b238",
    "palisade 1.0.0": "b2c2d12b62e19d8b",
    "plank-fence 1.0.0": "177977e5ac986c3b",
    "post-and-rail-fence 1.0.0": "5a16bef4b19dcc35",
    "rampart 1.0.0": "5c5a1171e1580745",
    "rope-line 1.0.0": "d785ad8b7b79a7de",
    "stream-bank 1.0.0": "784ed78fc19de249",
    "wattle-fence 1.0.0": "342e3fba0911aa46",
  });
});

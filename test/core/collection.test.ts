// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { ScallionError, Collection, cost, createPlacement, generate, pickPart } from "../../src/core/index.ts";
import { fence, line, paving, road, stall, straightLine, timber } from "./fixtures.ts";

const flush = (c: Collection): string => {
  const u = c.update();
  return [...u.added.map((x) => `+${x.id}`), ...u.changed.map((x) => `~${x.id}`), ...u.removed.map((x) => `-${x.id}`), ...u.failed.map((x) => `!${x.id}`)].join(" ");
};

test("a collection reports only what changed", () => {
  const c = new Collection({ kits: [fence, road] });
  c.set("a", createPlacement(fence, straightLine(10)));
  c.set("b", createPlacement(road, straightLine(10)));
  assert.equal(flush(c), "+a +b");
  assert.equal(flush(c), "");
  c.change("a", { seed: 0 });
  assert.equal(flush(c), "");
  c.change("a", { params: { pickets: true } });
  const u = c.update();
  assert.deepEqual(u.changed.map((x) => [x.id, x.change]), [["a", { parts: ["picket"], meshes: false, colliders: false }]]);
  assert.equal(c.get("a")?.params.spacing, 2);
  c.set("x", createPlacement(fence, straightLine(3)));
  c.remove("x");
  c.remove("b");
  assert.equal(flush(c), "-b");
  assert.equal(c.size, 1);
  c.clear();
  assert.equal(flush(c), "-a");
  assert.equal(c.layout("a"), undefined);
});

test("a layout carries the current params and seed, even if it looks the same", () => {
  const c = new Collection({ kits: [timber] });
  c.set("a", createPlacement(timber, { type: "face", origin: [0, 0, 0], length: 4, height: 2 }));
  c.update();
  // This kit has no randomness and no params that show.
  const before = c.layout("a")!;
  c.change("a", { seed: 9 });
  const u = c.update();
  assert.equal(c.layout("a")!.hash, before.hash);
  assert.deepEqual([u.changed.length, c.layout("a")!.seed, c.get("a")!.seed], [0, 9, 9]);
});

test("terrain changes only touch what stands there", () => {
  const c = new Collection({ kits: [fence] });
  c.set("a", createPlacement(fence, straightLine(10)));
  c.set("b", createPlacement(fence, line([100, 0, 0], [110, 0, 0])));
  c.update();
  let hill = 0;
  c.setTerrain({ height: (x) => (x > 50 ? hill : 0) });
  assert.equal(flush(c), "");
  hill = 2;
  c.touch(90, -5, 120, 5);
  assert.equal(flush(c), "~b");
  c.touch(-5, -5, 20, 5);
  assert.equal(flush(c), "");
});

test("a collection refuses what it cannot show", () => {
  const c = new Collection({ kits: [fence], maxPlacements: 1 });
  assert.throws(() => c.set("a", createPlacement(road, straightLine(3))), /no kit "road"/);
  assert.throws(() => c.set("a", { ...createPlacement(fence, straightLine(3)), kitHash: "00000000" }), /kit mismatch/);
  assert.throws(() => c.set("a", {} as never), ScallionError);
  assert.throws(() => c.change("a", {}), /no placement/);
  c.set("a", createPlacement(fence, straightLine(3)));
  assert.throws(() => c.set("b", createPlacement(fence, straightLine(3))), /at most 1/);
  c.update();
  c.addKit({ ...fence, version: "2.0.0" });
  assert.equal(flush(c), "!a");
  assert.ok(c.layout("a"));
});

test("picking finds the nearest part", () => {
  const l = generate({ ...fence, root: { ...fence.root, post: { type: "part", id: "post", part: "post" } } as never }, straightLine(10));
  const hit = pickPart(l, { origin: [4, 0.6, 10], direction: [0, 0, -2] });
  assert.equal(hit?.name, "post");
  assert.equal(hit?.node, "post");
  assert.equal(hit?.index, 2);
  assert.ok(Math.abs(hit!.distance - 9.94) < 1e-4);
  assert.equal(pickPart(l, { origin: [5, 0.35, 10], direction: [0, 0, -1] })?.node, "low");
  assert.equal(pickPart(l, { origin: [5, 0.6, 10], direction: [0, 0, -1] }), null);
  assert.equal(pickPart(l, { origin: [4, 0.6, 10], direction: [0, 0, 1] }), null);
  assert.equal(pickPart(l, { origin: [4, 0.6, 10], direction: [0, 0, 0] }), null);
  assert.equal(pickPart(l, { origin: [4, 0.6, 10], direction: [0, 0, -1], maxDistance: 5 }), null);
  const s = pickPart(generate(road, straightLine(10)), { origin: [5, 10, 0], direction: [0, -1, 0] });
  assert.ok(s && s.point[1] >= 0);
  const c = new Collection({ kits: [stall, fence] });
  c.set("near", createPlacement(fence, line([0, 0, 5], [10, 0, 5])));
  c.set("far", createPlacement(fence, straightLine(10)));
  c.update();
  assert.equal(c.pick({ origin: [4, 0.6, 20], direction: [0, 0, -1] })?.id, "near");
});

test("costs count parts and surfaces", () => {
  const l = generate(fence, straightLine(10));
  assert.deepEqual(cost(l, fence), { parts: { post: 6, rail: 10 }, surfaces: {}, resources: { wood: 26 } });
  const kit = { ...paving, root: { type: "fill", material: "stone", cost: { stone: 2.5 } } as const };
  assert.deepEqual(cost(generate(kit, { type: "area", points: [[0, 0, 0], [4, 0, 0], [4, 0, 3], [0, 0, 3]] }), kit), { parts: {}, surfaces: { stone: 12 }, resources: { stone: 30 } });
  const c = new Collection({ kits: [fence] });
  c.set("a", createPlacement(fence, straightLine(10)));
  c.set("b", createPlacement(fence, straightLine(10)));
  c.update();
  assert.deepEqual(c.cost().resources, { wood: 52 });
});

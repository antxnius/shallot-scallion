// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { demoProject } from "../../editor/src/demo.ts";
import { explain } from "../../editor/src/warnings.ts";
import { generate } from "../../src/core/index.ts";
import type { FaceOpening, Kit, Layout, LineOpening, LineShape, Shape } from "../../src/core/index.ts";
import { builtinKit, builtinKits } from "../../src/kits/index.ts";
import { fence, kitOf, timber } from "./fixtures.ts";

const kit = (id: string): Kit => builtinKit(id)!;
const faces = builtinKits.filter((k) => k.shape === "face");
const wall = (...openings: FaceOpening[]): Shape => ({ type: "face", origin: [0, 0, 0], length: 8, height: 2.6, openings });
const door = (x: number, more: Partial<FaceOpening> = {}): FaceOpening => ({ x, y: 0, width: 1, height: 2, kind: "door", ...more });
const row = (openings: LineOpening[], more: Partial<LineShape> = {}): Shape => ({ type: "line", points: [[0, 0, 0], [12, 0, 0]], openings, ...more });
const gate = (at: number, width = 1.2): LineOpening => ({ at, width, kind: "gate" });

/** Warnings about openings as "code: message". */
const about = (l: Layout): string[] => l.warnings.filter((w) => w.code.startsWith("opening-")).map((w) => `${w.code}: ${w.message}`);

test("a door beyond the end of a wall is reported with its number, and what is left of it", () => {
  for (const k of faces) {
    const l = generate(k, wall(door(2), door(7.6), { x: 5, y: 1, width: 1, height: 2, kind: "window" }));
    const cut = about(l).filter((m) => m.startsWith("opening-cut"));
    assert.deepEqual(cut, [
      "opening-cut: openings[1] (door) reaches 0.6 m beyond the end of the wall; only 0.4 m x 2 m of it was used",
      "opening-cut: openings[2] (window) reaches 0.4 m above the wall; only 1 m x 1.6 m of it was used",
    ]);
    // Being cut at the end is not reported a second time as being close to it.
    assert.ok(!about(l).some((m) => m.startsWith("opening-close")), k.id);
  }
  const lost = generate(faces[0], wall(door(20), door(21))).warnings;
  assert.deepEqual(lost.map((w) => [w.code, w.message]), [
    ["skipped-part", "openings[0] (door) lies outside the wall"],
    ["skipped-part", "openings[1] (door) lies outside the wall"],
  ]);
});

test("the distance to keep follows from the kit: 0.3 m, 0.4 m for the stone wall", () => {
  for (const k of faces) {
    const need = k.id === "stone-wall" ? 0.4 : 0.3;
    for (let cm = 0; cm <= 60; cm += 1) {
      const d = cm / 100;
      const expected = d < need - 0.001;
      const near = (shape: Shape): string[] => about(generate(k, shape));
      assert.equal(near(wall(door(d))).length, expected ? 1 : 0, `${k.id}: ${d} m from the start`);
      assert.equal(near(wall(door(7 - d))).length, expected ? 1 : 0, `${k.id}: ${d} m from the end`);
      assert.equal(near(wall(door(2), door(3 + d))).length, expected ? 1 : 0, `${k.id}: ${d} m between two`);
    }
    assert.deepEqual(about(generate(k, wall(door(3.1), door(2), door(7)))), [
      `opening-close: openings[1] (door) is only 0.1 m from openings[0]; this kit needs ${need} m`,
      `opening-close: openings[2] (door) is only 0 m from the end of the wall; this kit needs ${need} m`,
    ]);
  }
});

test("open shutters in front of the wall need no room in it", () => {
  for (const windows of ["none", "lattice", "shutters", "both"]) {
    const shape = wall(...[2, 3.5].map((x): FaceOpening => ({ x, y: 1, width: 1.2, height: 1, kind: "window" })));
    assert.deepEqual(about(generate(kit("timber-frame-wall"), shape, { params: { windows } })), [], windows);
  }
});

test("openings on each other are reported", () => {
  const window: FaceOpening = { x: 2.5, y: 1, width: 1, height: 1, kind: "window" };
  for (const k of faces) assert.deepEqual(about(generate(k, wall(door(2), window))), ["opening-overlap: openings[1] (window) overlaps openings[0] (door)"]);
  // One above the other: framed walls cannot do that, a plain grid can.
  const stacked = wall({ ...window, y: 0.2, height: 0.8 }, { ...window, y: 1.4, height: 0.8 });
  for (const k of faces) assert.deepEqual(about(generate(k, stacked)), ["opening-overlap: openings[1] (window) lies above or below openings[0] (window); this kit can only place openings side by side"]);
  const grid = kitOf("face", { type: "grid", mode: "rows", cell: [1, 0.2], node: { type: "part", part: "post", misfit: "skip" } });
  assert.deepEqual(about(generate(grid, stacked)), []);
});

test("kits that put nothing beside their openings have no distance to keep", () => {
  const grid = kitOf("face", { type: "grid", mode: "rows", cell: [1, 0.2], node: { type: "part", part: "post", misfit: "skip" } });
  assert.deepEqual(generate(grid, wall(door(0), door(1), door(2.05), door(6.95))).warnings, []);
  for (const id of ["dirt-path", "stream-bank"]) assert.deepEqual(about(generate(kit(id), row([gate(0.7), gate(2)]))), [], id);
  // A post on the edge is also the end post.
  assert.deepEqual(about(generate(timber, wall(door(0), door(1)))), []);
});

test("gates: cut, overlapping and too close", () => {
  for (const k of builtinKits.filter((k) => JSON.stringify(k.root).includes('"gate":'))) {
    assert.deepEqual(about(generate(k, row([gate(0.2), gate(11.9), gate(5), gate(5.8)]))), [
      "opening-cut: openings[0] (gate) reaches 0.4 m beyond the start of the line; only 0.8 m of it was used",
      "opening-cut: openings[1] (gate) reaches 0.5 m beyond the end of the line; only 0.7 m of it was used",
      "opening-overlap: openings[3] (gate) overlaps openings[2] (gate)",
    ], k.id);
    // At the very end or right beside another gate they share a post; with room there is none to share.
    assert.deepEqual(about(generate(k, row([gate(0.6), gate(5), gate(6.2), gate(11.4)]))), [], `${k.id} touching`);
    assert.deepEqual(about(generate(k, row([gate(1.3), gate(5), gate(6.9), gate(10.7)]))), [], `${k.id} with 0.7 m`);
    assert.equal(about(generate(k, row([gate(0.7), gate(5), gate(6.3), gate(11.3)]))).length, 3, `${k.id} with 0.1 m`);
  }
  assert.deepEqual(generate(kit("dirt-path"), row([gate(50)])).warnings.map((w) => w.message), ["openings[0] (gate) lies outside the line"]);
});

test("closed lines are measured across their start", () => {
  const ring = (...openings: LineOpening[]): string[] => about(generate(fence, row(openings, { closed: true, points: [[0, 0, 0], [6, 0, 0], [6, 0, 6], [0, 0, 6]] })));
  assert.deepEqual(ring(gate(0.2), gate(12)), []);
  assert.deepEqual(ring(gate(0.2), gate(23.5)), ["opening-overlap: openings[1] (gate) overlaps openings[0] (gate)"]);
  assert.equal(ring(gate(0.65), gate(23.35))[0]?.split(":")[0], "opening-close");
  assert.match(ring(gate(3, 30))[0], /^opening-cut: openings\[0\] \(gate\) is 30 m wide, the whole line is only 24 m long/);
});

test("the sample yard has nothing to complain about", () => {
  for (const item of demoProject("yard").items) {
    const k = kit(item.kit);
    assert.deepEqual(generate(k, item.shape, { seed: item.seed, params: item.params }).warnings, [], item.kit);
  }
});

test("many openings on one wall are checked quickly and the list stays short", () => {
  const openings = Array.from({ length: 256 }, (_, i) => door((i % 90) * 0.05, { width: 0.1 }));
  const before = performance.now();
  const l = generate(kit("timber-frame-wall"), wall(...openings), { limits: { maxOpenings: 256 } });
  assert.ok(performance.now() - before < 2000);
  assert.ok(about(l).length <= 3 * 256);
  for (const w of l.warnings) assert.ok(w.message.length < 300, w.message);
});

test("the editor has a sentence for each of them", () => {
  const l = generate(kit("timber-frame-wall"), wall(door(7.5), door(2), door(2.5), door(3.6)));
  const texts = explain(l).filter((e) => /openings\[/.test(e.detail));
  assert.equal(texts.length, 3);
  for (const e of texts) assert.ok(e.text.length > 20);
});

test("a gate too close for the parts of a kit is named with the distance it needs", () => {
  const rails = kit("post-and-rail-fence");
  const tight = generate(rails, row([gate(1.1, 1.6)], { points: [[0, 0, 0], [8, 0, 0]] }));
  assert.ok(tight.warnings.some((w) => w.code === "stretch"));
  assert.deepEqual(about(tight), ["opening-close: openings[0] (gate) is only 0.3 m from the start of the line; this kit needs 0.45 m"]);
  const bend: Shape = { type: "line", points: [[0, 0, 0], [8, 0, 0], [8, 0, 8]], openings: [gate(9, 1.4)] };
  assert.deepEqual(about(generate(rails, bend)), ["opening-close: openings[0] (gate) is only 0.3 m from a corner; this kit needs 0.45 m"]);
  // In a corner nothing is left of it on the inside. That says which opening it is, too.
  assert.ok(generate(kit("cobbled-street"), { ...bend, openings: [gate(8.7)] } as Shape).warnings.some((w) => /^openings\[0\] \(gate\) is too close to a corner/.test(w.message)));
});

test("the distance named is enough, and nothing is reported where everything fits", () => {
  const edges = { start: (d: number): number => d, end: (d: number): number => 12 - 1.2 - d, corner: (d: number): number => 6 + d };
  for (const k of builtinKits.filter((k) => k.shape === "line")) {
    const build = (where: keyof typeof edges, d: number): Layout => generate(k, row([gate(edges[where](d) + 0.6)], where === "corner" ? { points: [[0, 0, 0], [6, 0, 0], [6, 0, 6]] } : {}));
    for (const where of Object.keys(edges) as (keyof typeof edges)[]) {
      for (let cm = 5; cm <= 200; cm += 5) {
        const l = build(where, cm / 100);
        const misfit = l.warnings.some((w) => w.code === "stretch");
        const need = Number(/needs ([\d.]+) m$/.exec(about(l)[0] ?? "")?.[1] ?? 0);
        const at = `${k.id}, ${cm} cm from the ${where}`;
        if (misfit) assert.ok(need > cm / 100, at);
        else if (cm >= 30) assert.equal(need, 0, at);
        // The walkway of the rampart begins further in, so that it only shows up with more room.
        if (need && k.id !== "rampart") assert.deepEqual(build(where, need).warnings, [], `${at}: ${need} m`);
      }
    }
  }
});

test("a part that never fits is not blamed on the opening", () => {
  const stiff = kitOf("line", { type: "along", spacing: 2, between: { type: "part", part: "post", length: "length + 50" } });
  const l = generate(stiff, row([gate(1.1)]));
  assert.ok(l.warnings.some((w) => w.code === "stretch"));
  assert.deepEqual(about(l).filter((m) => !m.endsWith("needs 0.3 m")), []);
  assert.deepEqual(about(generate(stiff, row([gate(1.6)]))), []);
});

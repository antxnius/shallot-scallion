// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkParams, createPlacement, defaultParams, resolveParams } from "../../src/core/index.ts";
import { builtinKit, builtinKits } from "../../src/kits/index.ts";
import { fence, straightLine } from "./fixtures.ts";

const wall = builtinKit("timber-frame-wall")!;
const rails = builtinKit("post-and-rail-fence")!;

test("right settings give no problems", () => {
  for (const kit of builtinKits) {
    assert.deepEqual(checkParams(kit, defaultParams(kit)), [], kit.id);
    for (const given of [undefined, {}]) assert.deepEqual(checkParams(kit, given), []);
  }
  assert.deepEqual(checkParams(wall, { bay: 1.234, infill: undefined }), []);
});

test("every wrong setting is named, with the one that was probably meant", () => {
  const found = checkParams(wall, { bay: 9, infill: "stone", bayy: 1, windows: "shutter", rail_spacing: 1, railSpacnig: 1, doors: null, braces: "Ends" });
  assert.deepEqual(found.map((p) => [p.path, p.code, p.values?.suggestion]), [
    ["bay", "out-of-range", undefined],
    ["braces", "bad-option", "ends"],
    ["infill", "bad-option", undefined],
    ["doors", "bad-option", undefined],
    ["windows", "bad-option", "shutters"],
    ["bayy", "unknown-field", "bay"],
    ["rail_spacing", "unknown-field", "railSpacing"],
    ["railSpacnig", "unknown-field", "railSpacing"],
  ]);
  assert.equal(found[0].message, "must be between 0.8 and 2.4, got 9");
  assert.equal(found[5].message, 'the kit has no such parameter; did you mean "bay"?');
  const [far] = checkParams(wall, { colour: "red" });
  assert.equal(far.message, `the kit has no such parameter; it has ${Object.keys(wall.params!).join(", ")}`);
  assert.deepEqual(checkParams(rails, { rails: 2.5 }).map((p) => p.message), ["expected a whole number, got 2.5"]);
  assert.deepEqual(checkParams(rails, { rails: "3", height: Number.NaN }).map((p) => p.code), ["not-number", "not-number"]);
  assert.deepEqual(checkParams(fence, { pickets: 1 }).map((p) => p.code), ["not-boolean"]);
  for (const given of [null, "bay", [1], 7]) assert.deepEqual(checkParams(wall, given).map((p) => [p.path, p.code]), [["", "not-object"]]);
});

test("whatever resolveParams notes is found as well", () => {
  const given = { bay: 9, infill: 3, braces: "x", doors: false, a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7 };
  const { notes } = resolveParams(wall, given);
  const paths = checkParams(wall, given).map((p) => p.path);
  for (const note of notes) assert.ok(paths.includes(note.split(":")[0].replaceAll('"', "")), note);
  assert.equal(paths.length, Object.keys(given).length);
  // createPlacement stays as it was: it replaces what is wrong.
  assert.equal(createPlacement(fence, straightLine(3), { params: { spacing: 99 } }).params.spacing, 3);
});

test("hostile input gives a short answer that still holds the wrong values", () => {
  const given: Record<string, unknown> = { ["x".repeat(1e6)]: 1, ["<b>\n"]: 1, constructor: 1 };
  for (let i = 0; i < 1e5; i++) given[`k${i}`] = i;
  given.bay = 9;
  const before = performance.now();
  const found = checkParams(wall, JSON.parse(JSON.stringify(given)));
  assert.ok(performance.now() - before < 2000);
  assert.equal(found.length, 52);
  assert.equal(found[0].path, "bay");
  assert.equal(found[51].message, "99953 more names the kit does not have");
  for (const p of found) assert.ok(p.path.length + p.message.length < 300);
  assert.deepEqual(checkParams(wall, JSON.parse('{"__proto__": 1, "toString": 2}')).map((p) => p.code), ["unknown-field", "unknown-field"]);
});

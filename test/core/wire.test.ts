// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ScallionError,
  createPlacement,
  decodePlacement,
  encodePlacement,
  fromBase64Url,
  fromShareCode,
  generate,
  generatePlacement,
  matchKit,
  toBase64Url,
  toShareCode,
} from "../../src/core/index.ts";
import type { Placement, Shape } from "../../src/core/index.ts";
import { examples, fence, line, paving, straightLine } from "./fixtures.ts";

test("a placement survives the trip and generates the same", () => {
  const more: typeof examples = [
    ["ring", fence, { type: "line", closed: true, smooth: true, points: [[-99999.99, -5, 0.01], [-99990, 3, 7.77], [-99980, 0, -20]] }],
    ["avoid", examples[2][1], { type: "area", points: [[0, 0, 0], [9, 0, 0], [9, 0, 9]], avoid: [[5, 5, 1.5]] }],
  ];
  for (const [name, kit, shape] of [...examples, ...more]) {
    const placement = createPlacement(kit, shape, { seed: 4294967295 });
    const back = decodePlacement(encodePlacement(placement));
    assert.ok(back.ok, name);
    assert.deepEqual(back.value, placement);
    assert.equal(matchKit(kit, back.value), "same");
    assert.equal(generatePlacement(kit, back.value).hash, generate(kit, shape, { seed: 4294967295 }).hash);
    assert.deepEqual(fromShareCode(toShareCode(placement)), back);
  }
});

test("unrounded input gives the same result on both sides", () => {
  const shape = line([0.12345, 0.0049, 1 / 3], [Math.PI * 4, 0.3333, 7.77777], [20.005, 1.115, -3.14159]);
  const params = { spacing: 1.7654321, pickets: true, style: "fancy" };
  const here = generate(fence, shape, { seed: 5, params });
  const placement = createPlacement(fence, shape, { seed: 5, params });
  const there = decodePlacement(encodePlacement(placement));
  assert.ok(there.ok);
  assert.equal(generatePlacement(fence, there.value).hash, here.hash);
  assert.equal(here.params.spacing, 1.8);
});

test("a simple fence is small", () => {
  assert.ok(encodePlacement(createPlacement(fence, straightLine(20))).length < 80);
});

test("kit differences are detected", () => {
  const placement = createPlacement(fence, straightLine(5));
  assert.equal(matchKit({ ...fence, version: "2.0.0" }, placement), "other-version");
  const changed = { ...fence, parts: { ...fence.parts, post: { ...fence.parts.post, size: [0.2, 1, 0.2] as [number, number, number] } } };
  assert.equal(matchKit(changed, placement), "other-content");
  assert.throws(() => generatePlacement(changed, placement), /kit mismatch/);
  assert.ok(generatePlacement(changed, placement, { force: true }).stats.instances > 0);
  assert.throws(() => generatePlacement(examples[1][1], placement, { force: true }), /kit mismatch/);
});

test("createPlacement refuses what generate would refuse", () => {
  for (const seed of [1.5, -1, NaN, 2 ** 32]) assert.throws(() => createPlacement(fence, straightLine(3), { seed }), /invalid seed: seed/);
  assert.throws(() => createPlacement(paving, straightLine(3)), /invalid shape: type: the kit "paving" needs a/);
});

test("invalid placements are not encoded", () => {
  const good = createPlacement(fence, straightLine(5));
  const bad: Partial<Record<keyof Placement, unknown>>[] = [{ kit: "../x" }, { kitVersion: "1" }, { kitHash: "xyz" }, { seed: -1 }, { seed: 2 ** 32 }, { params: { a: Infinity } }, { params: JSON.parse('{"__proto__":1}') }, { shape: { type: "line", points: [] } as unknown as Shape }];
  for (const b of bad) assert.throws(() => encodePlacement({ ...good, ...b } as Placement), ScallionError, JSON.stringify(b));
});

/** Put a valid checksum on changed bytes, so that the decoder has to look at them. */
function sign(bytes: Uint8Array): Uint8Array {
  let h = 0x42617573;
  const n = bytes.length - 4;
  for (let i = 0; i < n; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
  let m = Math.imul(n | 0, 0xcc9e2d51);
  m = (m << 15) | (m >>> 17);
  h = (h | 0) ^ Math.imul(m, 0x1b873593);
  h = (h << 13) | (h >>> 19);
  h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  const out = bytes.slice();
  new DataView(out.buffer).setUint32(n, h >>> 0);
  return out;
}

test("every single changed byte is noticed", () => {
  const bytes = encodePlacement(createPlacement(fence, straightLine(5)));
  assert.deepEqual(sign(bytes), bytes);
  for (let i = 0; i < bytes.length; i++) {
    const copy = bytes.slice();
    copy[i] ^= 1 + (i % 255);
    assert.equal(decodePlacement(copy).ok, false);
    assert.equal(decodePlacement(bytes.slice(0, i)).ok, false);
  }
  assert.equal(decodePlacement(new Uint8Array(1e6)).ok, false);
  assert.equal(decodePlacement("text" as never).ok, false);
});

test("hostile bytes with a valid checksum are safe", () => {
  let state = 99;
  const rnd = (n: number): number => (state = Math.imul(state, 1103515245) + 12345 >>> 0) / 4294967296 * n | 0;
  const start = performance.now();
  let accepted = 0;
  for (let i = 0; i < 20000; i++) {
    const [, kit, shape] = examples[i % examples.length];
    let bytes = encodePlacement(createPlacement(kit, shape));
    for (let k = 0; k <= rnd(3); k++) bytes[2 + rnd(bytes.length - 6)] = [0, 255, 128, 127, rnd(256)][rnd(5)];
    if (rnd(4) === 0) bytes = bytes.slice(0, 12 + rnd(bytes.length - 12));
    const r = decodePlacement(sign(bytes));
    if (!r.ok) {
      assert.ok(r.errors.length > 0);
      continue;
    }
    accepted++;
    // What is accepted is valid and stable.
    assert.deepEqual(decodePlacement(encodePlacement(r.value)), r);
  }
  assert.ok(accepted > 100);
  // Two seconds on a free computer. Only a hang may fail here, not a busy one.
  assert.ok(performance.now() - start < 60000);
});

test("base64url and share codes", () => {
  for (let n = 0; n < 40; n++) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + n * 31) & 255);
    const text = toBase64Url(bytes);
    assert.equal(text, Buffer.from(bytes).toString("base64url"));
    assert.deepEqual(fromBase64Url(text), bytes);
  }
  for (const bad of ["", "A", "a b", "ä", "====", "AB", "x".repeat(1e6), null as never]) assert.equal(fromShareCode(bad).ok, false);
});

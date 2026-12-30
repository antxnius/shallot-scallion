// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { partLibrary } from "../../src/parts/index.ts";
import { sampleGlb, samples, sheetPng } from "../../test/models/sample.ts";
import { chooseLook, exportLooks, hasMesh, loadModels, meshName, plainCache, style } from "../src/look.ts";

const post = { mesh: "post", size: [0.14, 1.3, 0.14] as [number, number, number], axis: "y" as const };
const material = (): string => style.cache.library.build(post).material;

test("the editor works without models, and goes on if they are damaged", async (t) => {
  t.mock.method(console, "warn", () => {});
  assert.equal(await loadModels(undefined), false);
  assert.equal(style.state, "absent");
  const answers: (() => Promise<Response>)[] = [
    async () => new Response("nothing here", { status: 404 }),
    async () => new Response("<!doctype html>"),
    async () => new Response(sampleGlb(samples).slice(0, 5000)),
    async () => new Response(sampleGlb(samples, undefined, null) as BodyInit),
    async () => { throw new TypeError("no network"); },
  ];
  for (const answer of answers) {
    t.mock.method(globalThis, "fetch", answer);
    assert.equal(await loadModels("models.glb"), false);
    assert.equal(style.state, "failed");
    assert.equal(material(), partLibrary.build(post).material);
  }
  assert.equal(hasMesh("wagon"), false);
});

test("models arrive, and the look can be changed", async (t) => {
  const g = globalThis as { createImageBitmap?: unknown };
  const before = g.createImageBitmap;
  t.after(() => { g.createImageBitmap = before; });
  g.createImageBitmap = async () => ({ width: 8, height: 4 });
  t.mock.method(globalThis, "fetch", async () => new Response(sampleGlb(samples) as BodyInit));
  assert.equal(await loadModels("models.glb"), true);
  assert.equal(style.state, "ready");
  assert.equal(material(), "sheet");
  assert.deepEqual(exportLooks()("sheet")!.texture, { png: sheetPng, width: 8, height: 4 });
  assert.equal(meshName("wagon")!.en, "wagon");
  assert.equal(meshName("post")!.en, "Round post");
  assert.equal(plainCache().library.build(post).material, "wood");

  assert.equal(chooseLook("game"), false, "nothing to do");
  assert.equal(chooseLook("plain"), true);
  assert.equal(material(), "wood");
  assert.equal(plainCache(), style.cache);
  assert.ok(hasMesh("wagon"), "there is no other mesh for it");
  assert.equal(chooseLook("game"), true);
  assert.equal(material(), "sheet");
});

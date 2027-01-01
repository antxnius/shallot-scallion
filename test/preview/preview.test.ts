// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { deflateSync, inflateSync } from "node:zlib";
import { generate, prepareKit } from "../../src/core/index.ts";
import type { Shape, Terrain, Vec3 } from "../../src/core/index.ts";
import { encodePng } from "../../src/export/index.ts";
import { builtinKits } from "../../src/kits/index.ts";
import { readModels } from "../../src/models/index.ts";
import { directions, enlarged, perspective, project } from "../../src/preview/camera.ts";
import { renderPreview } from "../../src/preview/index.ts";
import type { Preview, PreviewStructure } from "../../src/preview/index.ts";
import { packPng, unpackPng } from "../../src/preview/png.ts";
import { renderView, Shadows } from "../../src/preview/render.ts";
import { boundsOf, buildScene, MAX_TRIANGLES } from "../../src/preview/scene.ts";
import { emptyPng, sheetPng } from "../models/sample.ts";

const models = readModels(readFileSync(new URL("../../models/models.glb", import.meta.url)));

function make(id: string, shape: Shape, params = {}, terrain?: Terrain): PreviewStructure {
  const kit = prepareKit(builtinKits.find((k) => k.id === id)!);
  return { kit, layout: generate(kit, shape, { params, terrain, seed: 5 }) };
}
const square = (x: number, z: number, size: number, y = 0): Shape => ({ type: "area", points: [[x, y, z], [x + size, y, z], [x + size, y, z + size], [x, y, z + size]] });
const wall = (origin: Vec3 = [0, 0, 0], angle = 0): PreviewStructure => make("timber-frame-wall", { type: "face", origin, angle, length: 6, height: 2.6 });
const meadow = (y = 0): PreviewStructure => make("meadow", square(-4, -4, 8, y), { grass: 0, flowers: 0, bushes: 0 });
const path = (y = 0): PreviewStructure => make("dirt-path", { type: "line", points: [[-3, y, 0], [3, y, 0]] }, { grass: 0, stones: 0, ruts: false });

const pixelOf = (p: Preview, x: number, y: number): number[] => [...rgbRows(p.png).slice((Math.round(y) * p.width + Math.round(x)) * 3, (Math.round(y) * p.width + Math.round(x)) * 3 + 3)];

/** Pixels of a finished picture. It has no opacity, which the reader for textures refuses. */
function rgbRows(png: Uint8Array): Uint8Array {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const [width, height] = [view.getUint32(16), view.getUint32(20)];
  assert.ok(png[25] === 2 || png[25] === 3, "no opacity");
  const size = png[25] === 2 ? 3 : 1;
  const packed: Uint8Array[] = [];
  let palette: Uint8Array = new Uint8Array();
  for (let at = 8; at < png.length; at += 12 + view.getUint32(at)) {
    const type = Buffer.from(png.subarray(at + 4, at + 8)).toString();
    const data = png.subarray(at + 8, at + 8 + view.getUint32(at));
    if (type === "IDAT") packed.push(data);
    if (type === "PLTE") palette = data;
  }
  const raw = inflateSync(Buffer.concat(packed));
  const row = width * size;
  const out = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const type = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x < size ? 0 : out[y * row + x - size];
      const b = y ? out[(y - 1) * row + x] : 0;
      const c = x < size || !y ? 0 : out[(y - 1) * row + x - size];
      const near = [a, b, c].map((v, k) => [Math.abs(a + b - c - v), k, v]).sort((p, q) => p[0] - q[0] || p[1] - q[1])[0][2];
      out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, near][type];
    }
  }
  return size === 3 ? out : Uint8Array.from([...out].flatMap((i) => [...palette.subarray(i * 3, i * 3 + 3)]));
}

test("compressed PNG files hold the same pixels", () => {
  const data = Uint8Array.from({ length: 70 * 50 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i * i * 7919 + (i >> 3)) % 256));
  const png = packPng({ width: 70, height: 50, data });
  assert.deepEqual([...rgbRows(png)], [...data.filter((_, i) => i % 4 !== 3)]);
  const clear = data.map((v, i) => (i % 4 === 3 ? i % 255 : v));
  assert.deepEqual([...unpackPng(packPng({ width: 70, height: 50, data: clear })).data], [...clear]);
  const smooth = new Uint8Array(200 * 200 * 4).map((_, i) => (i % 4 === 3 ? 255 : ((i >> 2) % 200) + (i % 4)));
  const image = { width: 200, height: 200, data: smooth };
  assert.ok(packPng(image).length * 20 < encodePng(image).length);
});

test("pictures that are not as they should be are refused", () => {
  assert.equal(unpackPng(sheetPng).data.length, 8 * 4 * 4);
  const broken = (change: (png: Uint8Array) => void): Uint8Array => {
    const png = sheetPng.slice();
    change(png);
    return png;
  };
  assert.throws(() => unpackPng(broken((p) => (p[24] = 16))), /8 bits/);
  assert.throws(() => unpackPng(broken((p) => (p[25] = 2))), /RGBA/);
  assert.throws(() => unpackPng(broken((p) => (p[28] = 1))), /interlaced/);
  assert.throws(() => unpackPng(emptyPng(100_000, 100_000)), /at most/);
  assert.throws(() => unpackPng(emptyPng(2000, 2000)), /too few pixels/);
  assert.throws(() => unpackPng(emptyPng(2, 2)), /damaged or too many/);
  // A small file with very many bytes in it ends early.
  const bomb = encodePng({ width: 8, height: 4, data: new Uint8Array(128) }, { deflate: () => deflateSync(new Uint8Array(200_000_000)) });
  assert.throws(() => unpackPng(bomb), /damaged or too many/);
});

test("a damaged sheet leaves plain colours and a note", () => {
  const damaged = { ...models, sheet: { ...models.sheet!, png: emptyPng(1024, 2048) } };
  const preview = renderPreview([make("gable-roof", { type: "spot", position: [0, 0, 0], size: [5, 2, 4] })], { models: damaged, view: "corner", width: 320, height: 240 });
  assert.match(preview.notes.join(), /one plain colour/);
});

test("the camera goes just near enough to show everything", () => {
  const corners: Vec3[] = [[-5, 0, -2], [5, 0, -2], [5, 4, 3], [-5, 4, 3], [0, 9, 0]];
  const frame = { left: 20, right: 20, top: 30, bottom: 20 };
  for (const [yaw, pitch] of [[-0.6, 0.5], [0, 0.2], [2.5, 1.2]]) {
    const camera = perspective((visit) => corners.forEach((p) => visit(...p)), yaw, pitch, 400, 300, frame);
    const seen = corners.map((p) => project(camera, p)!);
    const sides = [Math.min(...seen.map((p) => p[0])) - 20, 380 - Math.max(...seen.map((p) => p[0])), Math.min(...seen.map((p) => p[1])) - 30, 280 - Math.max(...seen.map((p) => p[1]))];
    assert.ok(sides.every((v) => v > -0.01), `${sides}`);
    assert.ok(Math.min(...sides) < 0.01, `${sides}`);
  }
});

test("four views by default, one on request, with their labels inside", () => {
  const list = [wall(), wall([0, 0, 4]), path()];
  const all = renderPreview(list, { models });
  assert.deepEqual([all.width, all.height], [1232, 924]);
  assert.deepEqual(all.views.map((v) => v.view), ["corner", "top", "front", "back"]);
  assert.equal(rgbRows(all.png).length, 1232 * 924 * 3);
  for (const v of all.views) for (const l of v.labels) assert.ok(l.x >= v.x && l.x < v.x + v.width && l.y >= v.y && l.y < v.y + v.height);
  assert.deepEqual([...new Set(all.views.flatMap((v) => v.labels.map((l) => l.number)))].sort(), [1, 2, 3]);
  const one = renderPreview(list, { models, view: "side", width: 400, height: 300, labels: false });
  assert.deepEqual([one.width, one.height, one.views.length, one.views[0].labels.length], [400, 300, 1, 0]);
  assert.deepEqual(one.png, renderPreview(list, { models, view: "side", width: 400, height: 300, labels: false }).png);
});

test("wrong options are readable errors", () => {
  const list = [wall()];
  assert.throws(() => renderPreview(list, { width: 100 }), /width: must be a whole number from 160 to 4096/);
  assert.throws(() => renderPreview(list, { width: 4096, height: 4096 }), /too many pixels/);
  assert.throws(() => renderPreview(list, { view: "under" as "top" }), /corner, back, top/);
  assert.throws(() => renderPreview(list, { focus: 7 }), /no structure number 7/);
  assert.throws(() => renderPreview(list, { ground: NaN }), /finite/);
  assert.throws(() => renderPreview([]), /nothing to draw/);
});

const red = (c: number[]): number => c[0] - c[1];
/** The middle of the plan. Path and meadow cross there. */
const middle = (list: PreviewStructure[], ground?: number | Terrain): number => {
  // A little beside the lines and numbers.
  const p = renderPreview(list, { view: "top", width: 400, height: 400, labels: false, ground });
  return red(pixelOf(p, 34 + (400 - 48) / 2 + 9, 26 + (400 - 50) / 2 + 6));
};

test("surfaces on the ground: the higher one is on top, at equal height the later one", () => {
  assert.ok(middle([path()]) > 15 && middle([meadow()]) < 0);
  // The path lies a little higher by itself, in whatever order.
  assert.ok(middle([path(), meadow()]) > 15);
  assert.ok(middle([meadow(), path()]) > 15);
  assert.ok(middle([meadow(0.1), path()]) < 0);
  const same: PreviewStructure = { kit: path().kit, layout: { ...path().layout, parts: [], meshes: path().layout.meshes.map((m) => ({ ...m, positions: m.positions.map((v, i) => (i % 3 === 1 ? 0.02 : v)) })) } };
  const green: PreviewStructure = { kit: meadow().kit, layout: { ...meadow().layout, parts: [], meshes: meadow().layout.meshes.map((m) => ({ ...m, positions: m.positions.map((v, i) => (i % 3 === 1 ? 0.02 : v)) })) } };
  assert.ok(middle([same, green]) < 0);
  assert.ok(middle([green, same]) > 15);
  // On a hill the height above the ground counts.
  const hill: Terrain = { height: (x, z) => 3 + x * 0.25 + z * 0.1 };
  const on = (s: [string, Shape, object]): PreviewStructure => make(s[0], s[1], s[2], hill);
  const lifted = square(-4, -4, 8) as Extract<Shape, { type: "area" }>;
  const lift = (p: Vec3): Vec3 => [p[0], hill.height(p[0], p[2]), p[2]];
  const hillPath = on(["dirt-path", { type: "line", points: [lift([-3, 0, 0]), lift([3, 0, 0])] }, { grass: 0, stones: 0, ruts: false }]);
  const hillMeadow = on(["meadow", { ...lifted, points: lifted.points.map(lift) }, { grass: 0, flowers: 0, bushes: 0 }]);
  assert.ok(middle([hillPath, hillMeadow], hill) > 15);
});

test("what lies below the ground is hidden", () => {
  const p = (y: number): number => middle([path(y), make("meadow", square(-4, -4, 8, y), { grass: 0, flowers: 0, bushes: 0, ground: false })]);
  assert.ok(p(0) > 15 && p(-0.5) < 0);
});

test("light and shadow are those of the editor", () => {
  const scene = buildScene([wall()], { models }, []);
  const budget = { left: 1e9 };
  const shadows = new Shadows(scene, boundsOf([wall()])!, budget);
  const at = { width: 40, height: 40, ...directions(0, 0.6), flat: false, scale: 45, cx: 20, cy: 20 };
  const look = (target: Vec3): number[] => {
    const camera = { ...at, eye: target.map((v, k) => v + at.back[k] * 6) as Vec3 };
    const { color } = renderView(scene, shadows, camera, enlarged(camera, 2), budget, { fog: 1 });
    const sum = [0, 0, 0];
    color.forEach((v, i) => (sum[i % 3] += v / 1600));
    return sum;
  };
  // Measured in a picture of the editor: grass in the sun and in the shadow.
  const sun = look([3, 0, 30]);
  [135, 149, 88].forEach((v, k) => assert.ok(Math.abs(sun[k] - v) < 9, `${sun}`));
  // The sun stands at +x +z, so the shadow of the wall falls to -z.
  assert.ok(look([2, 0, -2.6])[1] > 0 && shadows.light(3, 0, -0.8) === 0 && shadows.light(3, 0, 2) === 1);
});

test("huge structures become coarser or are refused, and never take forever", () => {
  const forest = make("meadow", square(0, 0, 60));
  const many = Array.from({ length: 30 }, () => forest);
  const notes: string[] = [];
  const scene = buildScene(many, {}, notes);
  assert.ok(scene.triangles <= MAX_TRIANGLES);
  assert.match(notes.join(), /plain boxes.*smallest parts/);
  assert.throws(() => renderPreview(Array.from({ length: 500 }, () => forest)), /focus on one structure/);
  const focused = renderPreview(Array.from({ length: 500 }, () => forest), { focus: 2, view: "top", width: 200, height: 200 });
  assert.match(focused.notes.join(), /only the structure to look at/);
  // Very many layers over each other: the work is counted, not the time.
  const layers = make("dirt-path", { type: "line", points: [[0, 0, 0], [8, 0, 0]] }, { grass: 0, stones: 0 });
  const sheets = Array.from({ length: 3000 }, () => layers);
  assert.throws(() => renderPreview(sheets, { view: "top", width: 1200, height: 900 }), /too many large parts/);
});

test("a structure behind others is shown without them, and says so", () => {
  const list = [make("dry-stone-wall", { type: "line", points: [[-3, 0, 0], [3, 0, 0]] }, {}), make("clutter-heap", { type: "spot", position: [0, 0, -1], angle: 0, size: [0.6, 0.5, 0.6] })];
  const p = renderPreview(list, { models, focus: 2, view: "front", width: 320, height: 240 });
  assert.ok(p.views[0].labels.some((l) => l.number === 2));
  assert.match(p.notes.join(), /structure 2 stands behind/);
});

test("unknown meshes are boxes, and every built-in kit can be drawn", () => {
  const kit = prepareKit({ id: "own", version: "1.0.0", name: { en: "Own" }, shape: "spot", parts: { a: { mesh: "made-in-blender", size: [1, 1, 1] } }, root: { type: "part", part: "a" } });
  const own = { kit, layout: generate(kit, { type: "spot", position: [0, 0, 0], angle: 0, size: [1, 1, 1] }) };
  assert.match(renderPreview([own], { view: "front", width: 160, height: 160 }).notes.join(), /made-in-blender/);
  for (const k of builtinKits) {
    const size = k.defaultSize ?? [3, 2, 2];
    const shapes: Record<string, Shape> = { line: { type: "line", points: [[0, 0, 0], [5, 0, 1]] }, face: { type: "face", origin: [0, 0, 0], length: 4, height: 2.5 }, area: square(0, 0, 4), spot: { type: "spot", position: [0, 0, 0], angle: 0, size } };
    const p = renderPreview([make(k.id, shapes[k.shape])], { models, view: "corner", width: 160, height: 160 });
    assert.deepEqual([p.notes, p.views[0].labels.length], [[], 1], k.id);
  }
});

test("the browser gets nothing of the preview and no Node modules", () => {
  const root = new URL("../../", import.meta.url);
  const files = (dir: string): string[] => readdirSync(new URL(dir, root), { recursive: true }).map((f) => `${dir}${String(f).replaceAll("\\", "/")}`).filter((f) => f.endsWith(".ts"));
  for (const f of [...files("src/"), ...files("editor/src/")]) {
    if (/^src\/(preview|cli)\//.test(f)) continue;
    const text = readFileSync(new URL(f, root), "utf8");
    assert.doesNotMatch(text, /from "[^"]*preview\/(?!floating)|from "node:/, f);
  }
  assert.doesNotMatch(readFileSync(new URL("src/preview/floating.ts", root), "utf8"), /node:/);
});

test("without labels there is only the picture, also in the plan", () => {
  const [clean, full] = [false, true].map((labels) => renderPreview([meadow()], { view: "top", width: 400, height: 400, labels }));
  // The frame of the title begins here; the numbers of the scale have the same colour.
  const ink = pixelOf(full, 2, 2).join();
  const count = (p: Preview): number => {
    const rows = rgbRows(p.png);
    let n = 0;
    for (let i = 0; i < rows.length; i += 3) if (rows.subarray(i, i + 3).join() === ink) n++;
    return n;
  };
  assert.ok(count(full) > 1000);
  assert.equal(count(clean), 0);
});

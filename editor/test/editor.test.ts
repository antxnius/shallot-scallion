// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The parts of the editor that work without a page. Run: node --test editor/test/editor.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultParams, generate, validateKit, validateShape } from "../../src/index.ts";
import type { FaceShape, Layout, LineShape, Shape, Vec3 } from "../../src/index.ts";
import { demoProject } from "../src/demo.ts";
import { locate, pretty, scan } from "../src/json.ts";
import { language, setLanguage } from "../src/i18n.ts";
import { addLoad, isFull, loadOf, MAX_LOAD, noLoad } from "../src/load.ts";
import { problemText } from "../src/problems.ts";
import { emptyProject, findKit, fromFile, fromFragment, makeItem, MAX_ITEMS, ready, refuse, toFile, toFragment } from "../src/project.ts";
import type { Project } from "../src/project.ts";
import { Store } from "../src/store.ts";
import { mirrorShape, reverseShape, roomBeside, sampleShape, turnShape, wallBetween } from "../src/shapes.ts";
import { faceEnd, hills, houseGround, onGround } from "../src/terrain.ts";
import { builtinKits } from "../../src/kits/index.ts";

const near = (a: readonly number[], b: readonly number[], message: string): void => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.03, `${message}: ${a} is not ${b}`));

const wall: FaceShape = { ...wallBetween([1, 0, 2], [5, 0, -1], 2.5), openings: [{ x: 0.5, y: 0, width: 1, height: 2, kind: "door" }] };
const line: LineShape = { type: "line", points: [[0, 0, 0], [6, 0, 0], [6, 0, 4]], openings: [{ at: 2, width: 1, kind: "gate" }] };

test("a wall between two points ends where it was drawn", () => {
  near(faceEnd(wall), [5, -1], "end");
});

test("swapping sides keeps the place of the wall and its door", () => {
  const back = reverseShape(wall) as FaceShape;
  near([back.origin[0], back.origin[2]], [5, -1], "start");
  near(faceEnd(back), [1, 2], "end");
  const door = (s: FaceShape): number[] => faceEnd(s, s.openings![0].x + 0.5);
  near(door(back), door(wall), "door");
});

test("mirroring twice gives the same shape", () => {
  for (const s of [wall, line, { type: "spot", position: [3, 0, 1], angle: 30, size: [2, 2, 1] } as Shape]) {
    const twice = mirrorShape(mirrorShape(s));
    const points = (x: Shape): number[] => (x.type === "face" ? [...x.origin, ...faceEnd(x), x.openings![0].x] : x.type === "line" ? [...x.points.flat(), x.openings![0].at] : x.type === "spot" ? [...x.position, x.angle!] : []);
    near(points(twice), points(s), s.type);
  }
});

test("a mirrored wall is the mirror image, front included", () => {
  const m = mirrorShape(wall) as FaceShape;
  near([m.origin[0], m.origin[2]], [1, -1], "start");
  near(faceEnd(m), [5, 2], "end");
});

test("a new door keeps the distance its wall needs", () => {
  const room = (id: string): number => {
    const kit = builtinKits.find((k) => k.id === id)!;
    return roomBeside(kit, defaultParams(kit));
  };
  assert.deepEqual(["timber-frame-wall", "plank-wall", "barn-wall", "stone-wall"].map(room), [0.3, 0.3, 0.3, 0.4]);
});

test("turning by 90 degrees runs from +X to -Z", () => {
  const t = turnShape({ type: "line", points: [[0, 0, 0], [4, 0, 0]] }, 90) as LineShape;
  near(t.points[0], [2, 0, 2], "start");
  near(t.points[1], [2, 0, -2], "end");
});

test("every kit builds from its sample shape, on flat ground and hills", () => {
  for (const kit of builtinKits) {
    for (const small of [false, true]) {
      const flat = generate(ready(kit), sampleShape(kit, 0, 0, small));
      assert.ok(flat.stats.instances + flat.stats.triangles > 0, kit.id);
    }
    generate(ready(kit), onGround(sampleShape(kit, 10, 10), hills), { terrain: hills });
  }
});

test("the sample yard is complete and every wall stands", () => {
  const p = demoProject("Yard");
  assert.ok(p.items.length >= 13);
  for (const i of p.items) {
    assert.ok(validateShape(i.shape).ok, i.kit);
    const layout = generate(ready(findKit(p, i.kit)!), i.shape, { seed: i.seed, params: i.params });
    assert.deepEqual(layout.warnings, [], i.kit);
  }
});

test("a project survives the way through a file and a link", async () => {
  const kit = builtinKits[0];
  const own = { ...kit, id: "my-kit", name: { en: "Mine" } };
  const p = { ...demoProject("Höfe & <b>"), kits: [own] };
  const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x));
  const file = fromFile(plain(toFile(p)));
  assert.equal(file.skipped, 0);
  assert.deepEqual(file.changedKits, []);
  const link = await fromFragment(await toFragment(file.project));
  assert.deepEqual(plain(toFile(link!.project)), plain(toFile(file.project)));
});

test("damaged files are refused or cleaned", async () => {
  for (const bad of [null, 3, [], {}, { format: "other" }]) assert.throws(() => fromFile(bad));
  const mixed = fromFile({ format: "scallion-project", kits: [null, { id: "__proto__" }], structures: [null, 1, { kit: "constructor" }, { kit: builtinKits[0].id, shape: { type: "line", points: [[0, 0, 0]] } }] });
  assert.equal(mixed.project.items.length, 0);
  assert.equal(mixed.skipped, 6);
  await assert.rejects(fromFragment("#p=%%%"));
  await assert.rejects(fromFragment("#p=AAAA"));
  assert.equal(await fromFragment("#other"), null);
});

test("JSON text is readable, and places in it can be found", () => {
  const value = { a: [1, 2, 3], b: { list: [{ x: 1 }, { x: "ü\"" }], long: Array.from({ length: 60 }, (_, i) => i) } };
  const text = pretty(value);
  assert.deepEqual(JSON.parse(text), value);
  const { places, error } = scan(text);
  assert.equal(error, null);
  assert.ok(text.slice(places.get("b.list[1].x")).startsWith('"ü'));
  assert.equal(locate(places, "b.list[1].missing.deeper"), places.get("b.list[1]"));
  assert.equal(scan('{"a": 1,}').error, 8);
  assert.equal(scan("[1 2]").error, 3);
  for (const kit of builtinKits) assert.deepEqual(JSON.parse(pretty(kit)), JSON.parse(JSON.stringify(kit)));
});

test("hills are gentle enough to build on", () => {
  let steepest = 0;
  for (let x = -100; x < 100; x += 5) for (let z = -100; z < 100; z += 5) steepest = Math.max(steepest, Math.abs(hills.height(x + 1, z) - hills.height(x, z)));
  assert.ok(steepest < 0.45, String(steepest));
  const lifted = onGround(line, hills) as LineShape;
  assert.equal(lifted.points[1][1], hills.height(6, 0));
  assert.deepEqual(line.points[1] satisfies Vec3, [6, 0, 0]);
});

test("the walls and the roof of a house on a slope share one ground, others keep their own", () => {
  const box = [[0, 0], [5, 0], [5, 4], [0, 4]];
  const walls = box.map((a, i) => wallBetween([a[0], 0, a[1]], [box[(i + 1) % 4][0], 0, box[(i + 1) % 4][1]], 2.5));
  const roof: Shape = { type: "spot", position: [2.5, 2.5, 2], angle: 0, size: [6, 2, 5] };
  const other = wallBetween([20, 0, 20], [24, 0, 20], 2);
  const ground = houseGround([...walls, roof, other], hills);
  const level = ground.get(walls[0])!;
  for (const s of [...walls, roof]) assert.equal(ground.get(s), level);
  assert.notEqual(ground.get(other), level);
});

test("a house in a walled yard keeps its own ground on a slope", () => {
  const slope = { height: (x: number): number => x * 0.3 };
  const ring = (x: number, z: number, w: number, d: number, y: number): Shape[] => {
    const c = [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];
    return c.map((a, i) => ({ ...wallBetween([a[0], 0, a[1]], [c[(i + 1) % 4][0], 0, c[(i + 1) % 4][1]], 2.5), origin: [a[0], y, a[1]] }) as Shape);
  };
  const [yard, house, storey] = [ring(-15, -10, 30, 20, 0), ring(5, -2, 6, 4, 0), ring(5, -2, 6, 4, 2.5)];
  const roof: Shape = { type: "spot", position: [8, 5, 0], angle: 0, size: [6, 2, 4] };
  // A wall standing alone in the room carries nothing.
  const alone = wallBetween([7, 0, 0], [9, 0, 0], 2.5);
  for (const list of [[...yard, ...house, alone, ...storey, roof], [roof, ...storey, alone, ...house, ...yard]]) {
    const ground = houseGround(list, slope);
    assert.notEqual(ground.get(house[0]), ground.get(yard[0]));
    for (const s of [...house, ...storey, roof]) assert.equal(ground.get(s), ground.get(house[0]));
  }
});

test("a level floor on hills stays level and above the ground", () => {
  const shape: Shape = { type: "area", points: [[0, 0, 0], [6, 0, 0], [6, 0, 5], [0, 0, 5]] };
  const set = onGround(shape, hills, undefined, true);
  assert.ok(set.type === "area");
  for (const p of set.points) {
    assert.equal(p[1], set.points[0][1]);
    assert.ok(p[1] >= hills.height(p[0], p[2]) - 1e-9);
  }
});

// ---------------------------------------------------------------------------------------------
// Limits, storage and messages

const fenceKit = builtinKits.find((k) => k.id === "post-and-rail-fence")!;
const withShapes = (name: string, ...shapes: Shape[]): Project => ({ ...emptyProject(), name, items: shapes.map((s) => makeItem(fenceKit, s, 1)) });

test("a change that could not be opened again is refused", () => {
  const before = withShapes("a", line);
  const change = (shape: Shape): Project => ({ ...before, items: [{ ...before.items[0], shape }] });
  const openings = (n: number): Shape => ({ type: "line", points: [[0, 0, 0], [200, 0, 0]], openings: Array.from({ length: n }, (_, i) => ({ at: i * 3 + 1, width: 1, kind: "gate" })) });
  assert.equal(refuse(before, change(openings(64))), null);
  assert.deepEqual(refuse(before, change(openings(65))), { key: "tooManyOpenings", n: 64 });
  const area = (holes: number, size = 3): Shape => {
    const ring = (x: number, z: number, r: number, n: number): Vec3[] => Array.from({ length: n }, (_, i): Vec3 => [x + r * Math.cos((i / n) * 2 * Math.PI), 0, z + r * Math.sin((i / n) * 2 * Math.PI)]);
    return { type: "area", points: ring(0, 0, 50, 40), holes: Array.from({ length: holes }, (_, i) => ring((i % 6) * 4 - 10, Math.floor(i / 6) * 4 - 10, 1, size)) };
  };
  assert.equal(refuse(before, change(area(32))), null);
  assert.deepEqual(refuse(before, change(area(33))), { key: "tooManyHoles", n: 32 });
  assert.equal(refuse(before, change(area(30, 8)))?.key, "tooManyPoints");
  assert.equal(refuse(before, change({ type: "line", points: [[0, 0, 0], [5000, 0, 0]] }))?.key, "tooLarge");
  const full = withShapes("b", ...Array<Shape>(MAX_ITEMS).fill(line));
  assert.deepEqual(refuse(full, { ...full, items: [...full.items, makeItem(fenceKit, line, 1)] }), { key: "tooMany", n: MAX_ITEMS });
  assert.equal(refuse(full, { ...full, items: full.items.slice(1) }), null);
});

/** Storage shared by several stores, like tabs of one browser. */
function browser(room = Infinity): Map<string, string> {
  const data = new Map<string, string>();
  const used = (): number => [...data].reduce((n, [k, v]) => n + k.length + v.length, 0);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        const old = data.get(k);
        data.set(k, v);
        if (used() <= room) return;
        if (old === undefined) data.delete(k);
        else data.set(k, old);
        throw new Error("QuotaExceededError");
      },
      removeItem: (k: string) => data.delete(k),
    },
  });
  return data;
}
const nameIn = (data: Map<string, string>): unknown => (JSON.parse(data.get("scallion.project")!) as { name: unknown }).name;
const rename = (s: Store, name: string): boolean => s.update((p) => ({ ...p, name }));

test("closing an old tab does not overwrite the newer work of another one", () => {
  const data = browser();
  const first = new Store();
  first.open();
  first.update(() => withShapes("one", line));
  first.saveNow();
  const second = new Store();
  second.open();
  rename(second, "two");
  second.saveNow();
  first.leave();
  assert.equal(nameIn(data), "two");
  // With changes of its own the first one asks, and keeps its version aside.
  rename(first, "three");
  first.saveNow();
  assert.deepEqual([first.conflict, nameIn(data)], [true, "two"]);
  first.leave();
  assert.deepEqual([nameIn(data), first.previous().map((p) => p.name)], ["two", ["three"]]);
  assert.equal(first.resolve("other")!.project.name, "two");
  assert.deepEqual([first.conflict, first.project.name], [false, "two"]);
  rename(first, "four");
  first.saveNow();
  second.otherTab("scallion.project", data.get("scallion.project")!);
  assert.equal(second.conflict, true);
  second.resolve("mine");
  assert.equal(nameIn(data), "two");
  assert.ok(second.previous().some((p) => p.name === "four"));
});

test("damaged saved work is put aside before anything is stored over it", () => {
  for (const [raw, skipped] of [["{ broken", null], [JSON.stringify({ ...(toFile(withShapes("mine", line, line)) as { structures: unknown[] }), structures: [{ kit: "nope" }, ...(toFile(withShapes("mine", line)) as { structures: unknown[] }).structures] }), 1]] as const) {
    const data = browser();
    data.set("scallion.project", raw);
    const s = new Store();
    const { loaded, damaged, kept } = s.open();
    assert.deepEqual([loaded?.skipped ?? null, damaged, kept], [skipped, true, true]);
    rename(s, "new");
    s.saveNow();
    assert.equal(nameIn(data), "new");
    assert.equal(s.unread(), raw);
    assert.equal(new Store().open().damaged, false);
  }
  const data = browser(300);
  data.set("scallion.project", "x".repeat(200));
  assert.equal(new Store().open().kept, false);
});

test("opening several links in a row keeps the own project", () => {
  browser();
  const s = new Store();
  s.open();
  s.replace(withShapes("own", line), true);
  for (const name of ["link 1", "link 2", "link 3"]) assert.equal(s.replace(withShapes(name, line)), true);
  assert.deepEqual(s.previous().map((p) => [p.name, p.count]), [["own", 1]]);
  // The same after the page was loaded again with an unchanged link project.
  s.saveNow();
  const later = new Store();
  later.open();
  later.replace(withShapes("link 4", line));
  assert.deepEqual(later.previous().map((p) => p.name), ["own"]);
  // Once changed, it is own work too. Only the last few are kept.
  rename(later, "link 4, changed");
  later.replace(withShapes("link 5", line));
  assert.deepEqual(later.previous().map((p) => p.name), ["link 4, changed", "own"]);
  assert.equal(later.previous()[1].open().project.items.length, 1);
  for (let i = 0; i < 9; i++) later.replace(withShapes(`more ${i}`, line), true);
  assert.equal(later.previous().length, 5);
});

test("a mark stays if the page dies while it builds", () => {
  browser();
  const s = new Store();
  s.building(true);
  assert.equal(new Store().wasBuilding(), true);
  s.leave();
  assert.equal(new Store().wasBuilding(), false);
});

test("a kit that killed the page gets no picture any more", () => {
  browser();
  const s = new Store();
  assert.equal(s.mayDraw("a"), true);
  s.drawing("a");
  for (let i = 0; i < 3; i++) {
    const later = new Store();
    assert.deepEqual([later.mayDraw("a"), later.mayDraw("b")], [false, true], `start ${i}`);
    later.drawing("b");
    later.drawing(null);
  }
});

test("own kits without a structure are kept as an earlier project", () => {
  browser();
  const s = new Store();
  s.open();
  const own = { ...fenceKit, id: "my-fence" };
  s.update((p) => ({ ...p, name: "kits", kits: [own] }));
  assert.equal(s.replace(withShapes("other", line)), true);
  assert.deepEqual(s.previous().map((p) => p.name), ["kits"]);
  assert.equal(s.previous()[0].open().project.kits.length, 1);
});

test("triangles, vertices and draw calls count towards the size of a project, not only pieces", () => {
  for (const key of Object.keys(MAX_LOAD) as (keyof typeof MAX_LOAD)[]) {
    const sum = noLoad();
    addLoad(sum, { ...noLoad(), [key]: MAX_LOAD[key] });
    assert.equal(isFull(sum), true, key);
    addLoad(sum, { ...noLoad(), [key]: 1 }, -1);
    assert.equal(isFull(sum), false, key);
  }
});

test("walls of the same material count as one draw call, surfaces on the ground one by one", () => {
  const up = { material: "plaster", normals: new Float32Array([0, 0, 1]) };
  const flat = { material: "setts", normals: new Float32Array([0, 1, 0]) };
  const glass = { ...up, transparent: true };
  const layout = { parts: [{}, {}], meshes: [up, up, { ...up, material: "slate" }, flat, flat, glass, glass], stats: { instances: 9, vertices: 7, triangles: 0 } } as unknown as Layout;
  assert.deepEqual(loadOf(layout, 5), { pieces: 9, triangles: 5, vertices: 7, draws: 2 + 2 + 2 + 2 });
});

test("common mistakes in a kit are explained in German", () => {
  const was = language();
  Object.defineProperty(globalThis, "document", { configurable: true, value: { documentElement: {} } });
  setLanguage("de");
  try {
    const r = validateKit({ ...fenceKit, version: "1", shape: "circle", extra: 1, root: { type: "part", part: "nope", length: "1 +", offset: ["zzz", 0, 0] } });
    assert.ok(!r.ok);
    for (const e of r.errors) {
      const { text } = problemText(e);
      assert.ok(e.code, e.message);
      assert.ok(text && !/[{}]/.test(text) && text !== e.message, text);
    }
  } finally {
    setLanguage(was);
    Reflect.deleteProperty(globalThis, "document");
  }
});

test("dragging is one undo step however long a break is, and can be dropped", () => {
  browser();
  const s = new Store();
  s.open();
  s.update(() => withShapes("one", line));
  const before = s.project;
  s.select(before.items[0].id);
  const now = performance.now;
  let clock = 0;
  performance.now = () => (clock += 5000);
  try {
    const drag = (name: string): boolean => s.update((p) => ({ ...p, name }), "drag", true);
    drag("two");
    drag("three");
    s.undo();
    assert.equal(s.project, before);
    drag("two");
    drag("three");
    s.drop(before, null);
    assert.equal(s.project, before);
    assert.equal(s.canRedo, false);
    s.undo();
    assert.notEqual(s.project, before);
  } finally {
    performance.now = now;
  }
});

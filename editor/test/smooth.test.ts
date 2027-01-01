// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The gliding camera, the shared drawing and the choice of pixels. Run: node --test editor/test/smooth.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { generate } from "../../src/index.ts";
import type { Kit, Layout, Terrain } from "../../src/index.ts";
import { yardItems } from "../../test/export/yard.ts";
import { buildObject, trianglesOf } from "../src/assets.ts";
import { Glide, LIMITS, nearestTurn, wheelZoom } from "../src/camera.ts";
import type { Pose } from "../src/camera.ts";
import { demoProject } from "../src/demo.ts";
import { isSoftware, Pace } from "../src/graphics.ts";
import { findKit, ready } from "../src/project.ts";
import { layersOf, Scenery } from "../src/scenery.ts";
import { moveShape } from "../src/shapes.ts";
import { hills } from "../src/terrain.ts";

const start: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0.6, range: 20 };
const glide = (): Glide => new Glide(start, 96, () => 0);

test("the camera glides the same way at every picture rate, and then rests", () => {
  const after = (rate: number): Pose => {
    const g = glide();
    g.aim({ x: 5, yaw: 1, range: 10 }, 0.1);
    for (let i = 0; i < rate / 5; i++) g.step(1 / rate);
    return g.now;
  };
  const [slow, fast] = [after(30), after(240)];
  for (const key of ["x", "yaw", "range"] as const) assert.ok(Math.abs(slow[key] - fast[key]) < 1e-9, key);
  const g = glide();
  g.aim({ x: 5, range: 10 }, 0.1);
  let steps = 0;
  while (g.step(1 / 60)) steps++;
  assert.ok(steps > 20 && steps < 90, `${steps} steps`);
  assert.deepEqual([g.now.x, g.now.range], [5, 10]);
  assert.equal(g.step(1 / 60), false);
});

test("without movement the camera is there at once, and it keeps its limits", () => {
  const g = glide();
  g.smooth = false;
  g.aim({ x: 500, range: 0.01 }, 0.1);
  g.step(1 / 60);
  assert.deepEqual([g.now.x, g.now.range, g.moving], [96, LIMITS.range[0], false]);
});

test("a drag follows at once and runs out only if the hand was still moving", () => {
  const drag = (pause: number): Glide => {
    const g = glide();
    for (let i = 0; i < 10; i++) {
      g.push({ yaw: 0.02 });
      g.track(i * 16);
    }
    assert.ok(Math.abs(g.now.yaw - 0.2) < 1e-9);
    g.release(9 * 16 + pause);
    while (g.step(1 / 60));
    return g;
  };
  assert.ok(Math.abs(drag(200).now.yaw - 0.2) < 1e-9);
  const far = drag(5).now.yaw;
  assert.ok(far > 0.25 && far < 0.5, `${far}`);
});

test("a stopped camera stays where it is, also on a hill", () => {
  const g = new Glide(start, 96, (x) => x);
  g.aim({ x: 10, range: 5, pitch: 1.5 }, 0.1);
  for (let i = 0; i < 5; i++) g.step(1 / 60);
  assert.ok(g.now.x > 1 && Math.abs(g.now.y - g.now.x) > 0.1, "on the way, and not at the height of the ground yet");
  const there = { ...g.now };
  g.stop();
  assert.equal(g.moving, false);
  assert.equal(g.step(1 / 60), false);
  assert.deepEqual([g.now, g.goal], [there, there]);
});

test("one wheel notch, a trackpad and a pinch zoom by sensible steps", () => {
  const f = (deltaY: number, ctrlKey = false, deltaMode = 0): number => wheelZoom({ deltaY, deltaMode, ctrlKey }).factor;
  assert.ok(f(-100) > 0.85 && f(-100) < 0.93);
  assert.ok(Math.abs(f(100) * f(-100) - 1) < 1e-9);
  assert.ok(f(3, false, 1) > 1.05, "a wheel that counts lines");
  assert.ok(f(-4, true) < f(-4), "a pinch zooms more than scrolling by the same number");
  assert.equal(f(-100, true), f(-100), "Ctrl and a mouse wheel is no pinch");
  assert.ok(Math.abs(nearestTurn(0, 13) - 4 * Math.PI) < 1e-9);
});

const box = (x0: number, z0: number, x1: number, z1: number): THREE.Box3 => new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 0, z1));

test("surfaces keep their order where they cover each other", () => {
  const list = [
    { group: "dirt", box: box(0, 0, 10, 10) },
    { group: "stone", box: box(5, 5, 15, 15) },
    { group: "dirt", box: box(8, 8, 30, 12) },
    { group: "dirt", box: box(100, 100, 120, 110) },
    { group: "dirt", box: box(-5, 0, 4, 4) },
  ];
  assert.deepEqual(layersOf(list), [0, 1, 2, 0, 0]);
});

test("surfaces of any size are sorted quickly, and like small ones", () => {
  // Every surface against every earlier one: slow, but easy to see that it is right.
  const simple = (list: { group: string; box: THREE.Box3 }[]): number[] => {
    const layers: number[] = [];
    for (const { group, box: a } of list) {
      let layer = 0;
      layers.forEach((l, k) => {
        const b = list[k].box;
        if (b.min.x <= a.max.x && b.max.x >= a.min.x && b.min.z <= a.max.z && b.max.z >= a.min.z) layer = Math.max(layer, l + (list[k].group === group ? 0 : 1));
      });
      layers.push(layer);
    }
    return layers;
  };
  const list = [];
  for (let i = 0; i < 300; i++) {
    const at = (n: number): number => ((i * n) % 997) - 500;
    const [x, z, w] = [at(131), at(577), i % 7 === 0 ? 900_000 : i % 5 === 0 ? 700 : 20];
    list.push({ group: `g${i % 3}`, box: box(x - w, z - w, x + w, z + w) });
  }
  const start = performance.now();
  const layers = layersOf(list);
  assert.ok(performance.now() - start < 2000);
  assert.deepEqual(layers, simple(list));
});

/** Materials of the see-through surfaces, in the order in which three.js draws them. */
function order(object: THREE.Object3D): string[] {
  const list = object.children.filter((o): o is THREE.Mesh<THREE.BufferGeometry, THREE.Material> => o instanceof THREE.Mesh && (o.material as THREE.Material).transparent);
  return list.sort((a, b) => a.renderOrder - b.renderOrder || a.id - b.id).map((o) => o.material.name);
}

test("a path stays visible on a meadow that comes later, also on hills and while it is changed", () => {
  const show = (terrain: Terrain | null, live: number, turned = false): string[] => {
    const scenery = new Scenery();
    scenery.terrain = terrain;
    yardItems.forEach(({ kit: id, shape, seed, params }, i) => {
      const kit = findKit(demoProject("test"), id)!;
      scenery.set(id, generate(ready(kit), shape, { seed, params, terrain: terrain ?? undefined }), kit, turned ? 1 - i : i, live === i);
    });
    scenery.flush();
    return order(scenery.object);
  };
  for (const terrain of [null, hills]) {
    for (const live of [-1, 0, 1]) {
      const both = show(terrain, live);
      assert.equal(both[0], "grass");
      assert.ok(both.length > 1 && both.slice(1).every((m) => m === "dirt"), both.join());
      assert.deepEqual(show(terrain, live, true), both, "the list does not matter");
    }
  }
});

test("at the same height the later structure lies on top, and water shares the layers of soft surfaces", () => {
  const scenery = new Scenery();
  const project = demoProject("test");
  const shape = { type: "area", points: [[0, 0, 0], [9, 0, 0], [9, 0, 9], [0, 0, 9]] } as const;
  const put = (id: string, at: number, form: unknown = shape): void => {
    const kit = findKit(project, id)!;
    scenery.set(id, generate(ready(kit), form as never, { seed: 1 }), kit, at, false);
  };
  // Both lie 12 mm above the ground.
  put("meadow", 0);
  put("rubble", 1);
  scenery.flush();
  assert.deepEqual(order(scenery.object), ["grass", "gravel"]);
  scenery.place("meadow", 2);
  scenery.flush();
  assert.deepEqual(order(scenery.object), ["gravel", "grass"]);
  put("stream-bank", 0, { type: "line", points: [[-3, 0, 4], [12, 0, 4]] });
  scenery.flush();
  assert.deepEqual(order(scenery.object), ["gravel", "grass", "water"]);
  const kit = findKit(project, "stream-bank")!;
  assert.ok(order(buildObject(generate(ready(kit), { type: "line", points: [[0, 0, 0], [5, 0, 0]] }), kit)).includes("water"));
});

function meshes(scenery: Scenery): { parts: number; triangles: number; draws: number; sum: string } {
  scenery.flush();
  let [parts, triangles, draws, sum] = [0, 0, 0, 0];
  scenery.object.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    draws++;
    const count = o instanceof THREE.InstancedMesh ? o.count : 1;
    triangles += (count * o.geometry.getIndex()!.count) / 3;
    if (!(o instanceof THREE.InstancedMesh)) return;
    parts += count;
    for (let i = 0; i < count * 16; i++) sum += o.instanceMatrix.array[i] * (1 + (i % 16));
    for (let i = 0; i < count * 3; i++) sum += o.instanceColor!.array[i] * (1 + (i % 3));
  });
  return { parts, triangles, draws, sum: sum.toFixed(1) };
}

test("a village is drawn with few calls, and nothing gets lost while it is changed", () => {
  const project = demoProject("test");
  const built: { id: string; kit: Kit; layout: Layout }[] = [];
  for (let n = 0; n < 6; n++) {
    for (const item of project.items) {
      const kit = findKit(project, item.kit)!;
      built.push({ id: `${item.id} ${n}`, kit, layout: generate(ready(kit), moveShape(item.shape, n * 30 - 75, 0), { seed: item.seed, params: item.params }) });
    }
  }
  const scenery = new Scenery();
  const show = (i: number, live = false): void => scenery.set(built[i].id, built[i].layout, built[i].kit, i, live);
  const total = (list: typeof built): [number, number] => [list.reduce((s, b) => s + b.layout.stats.instances, 0), list.reduce((s, b) => s + trianglesOf(b.layout, b.kit), 0)];
  built.forEach((_, i) => show(i));
  const all = meshes(scenery);
  assert.deepEqual([all.parts, all.triangles], total(built));
  assert.equal(scenery.draws, all.draws);
  const alone = built.reduce((s, b) => s + b.layout.parts.length + b.layout.meshes.length, 0);
  assert.ok(all.draws * 3 < alone, `${all.draws} instead of ${alone}`);

  // Changing one structure leaves the shared meshes of parts it does not have alone.
  const fence = built.findIndex((b) => b.kit.id === "post-and-rail-fence");
  const before = new Set(scenery.object.children);
  show(fence, true);
  scenery.flush();
  const kept = scenery.object.children.filter((o) => before.has(o)).length;
  assert.ok(kept > before.size * 0.8, `${kept} of ${before.size}`);
  show(fence, true);
  assert.deepEqual([meshes(scenery).parts, meshes(scenery).triangles], total(built));
  scenery.settle(built[fence].id);
  assert.deepEqual(meshes(scenery), all);

  // Take away a third, and bring it back.
  const third = built.filter((_, i) => i % 3 === 0);
  for (const b of third) scenery.remove(b.id);
  const rest = meshes(scenery);
  assert.deepEqual([rest.parts, rest.triangles], total(built.filter((b) => !third.includes(b))));
  for (const b of third) show(built.indexOf(b));
  assert.deepEqual([meshes(scenery).parts, meshes(scenery).sum], [all.parts, all.sum]);
  for (const b of built) scenery.remove(b.id);
  assert.deepEqual(meshes(scenery), { parts: 0, triangles: 0, draws: 0, sum: "0.0" });
});

test("pictures lose pixels only while something moves, and only if it helps", () => {
  let now = 0;
  const run = (pace: Pace, gap: (share: number) => number, work = 3): void => {
    for (let i = 0; i < 60; i++) {
      const ms = gap(pace.share);
      pace.picture(ms, work, (now += ms));
    }
  };
  const fast = new Pace();
  run(fast, () => 16.7);
  assert.equal(fast.share, 1);
  const weak = new Pace();
  run(weak, (share) => 60 * share * share);
  assert.ok(weak.share < 1);
  assert.equal(weak.rest(), true);
  assert.equal(weak.share, 1);
  const thirty = new Pace();
  run(thirty, () => 33.3);
  assert.equal(thirty.share, 1, "a display with 30 pictures a second");
  const busy = new Pace();
  run(busy, () => 60, 55);
  assert.equal(busy.share, 1, "the page itself is slow");
});

test("drawing without a graphics card is noticed", () => {
  for (const name of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)", "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)", "llvmpipe (LLVM 15.0.7, 256 bits)"]) assert.ok(isSoftware(name), name);
  for (const name of ["ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)", "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)", "Apple GPU", ""]) assert.ok(!isSoftware(name), name);
});

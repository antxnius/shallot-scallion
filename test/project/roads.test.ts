// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { Collection, createPlacement, generatePlacement, prepareKit, toShareCode, fromShareCode } from "../../src/core/index.ts";
import type { Layout, LineShape, Params, Placement } from "../../src/core/index.ts";
import { builtinKits } from "../../src/kits/index.ts";
import { townRoad } from "../../src/kits/line/town-road.ts";
import { hills, joinRoads, loadProject, readProject, writeProject } from "../../src/project/index.ts";

const kit = prepareKit(townRoad);
const road = (points: [number, number][], params: Params = {}, bends?: number[], more: Partial<LineShape> = {}): Placement =>
  createPlacement(kit, { type: "line", points: points.map(([x, z]) => [x, 0, z]), bends: bends ?? points.map(() => 0), ...more }, { params });
const join = (...list: Placement[]): Placement[] => joinRoads(list, [kit]);
const joinsOf = (p: Placement) => (p.shape as LineShape).joins ?? [];
/** Number of roads at every junction. */
const arms = (list: readonly Placement[]): number[] => list.flatMap((p) => joinsOf(p).flatMap((j) => (j.arms ? [j.arms.length] : [])));
const tight = (list: readonly Placement[]): number => list.flatMap((p) => joinsOf(p).filter((j) => j.tight)).length;
const at = (angle: number, l = 40): [number, number] => [Math.round(l * Math.cos((angle * Math.PI) / 180) * 100) / 100, Math.round(l * Math.sin((angle * Math.PI) / 180) * 100) / 100];

/** Places of a fine grid that lie under more than one upward triangle. */
function layers(list: readonly Layout[]): { covered: number; twice: number } {
  const cells = new Map<string, number>();
  for (const l of list) {
    for (const m of l.meshes) {
      if (m.material === "plaster") continue;
      const p = (i: number): [number, number] => [m.positions[m.indices[i] * 3], m.positions[m.indices[i] * 3 + 2]];
      for (let i = 0; i < m.indices.length; i += 3) {
        const [a, b, c] = [p(i), p(i + 1), p(i + 2)];
        const area = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
        // A sliver 15 m long may turn over when its corners are rounded to what a mesh can hold.
        if (Math.abs(area) < 1e-3 || [0, 1, 2].some((k) => m.colors[m.indices[i + k] * 4 + 3] < 1)) continue;
        assert.ok(area > 0, `${m.material} faces down at ${a}`);
        const side = (s: [number, number], e: [number, number], x: number, z: number): number => ((e[1] - s[1]) * (x - s[0]) - (e[0] - s[0]) * (z - s[1])) / area;
        for (let x = Math.ceil((Math.min(a[0], b[0], c[0]) - 0.137) * 4) / 4 + 0.137; x < Math.max(a[0], b[0], c[0]); x += 0.25) {
          for (let z = Math.ceil((Math.min(a[1], b[1], c[1]) - 0.173) * 4) / 4 + 0.173; z < Math.max(a[1], b[1], c[1]); z += 0.25) {
            if (side(a, b, x, z) > 1e-3 && side(b, c, x, z) > 1e-3 && side(c, a, x, z) > 1e-3) {
              const key = `${Math.round(x * 4 - 0.548)},${Math.round(z * 4 - 0.692)}`;
              cells.set(key, (cells.get(key) ?? 0) + 1);
            }
          }
        }
      }
    }
  }
  return { covered: cells.size, twice: [...cells.values()].filter((n) => n > 1).length };
}

test("crossings, side roads, forks and corners at every usual angle", () => {
  for (let a = 20; a <= 160; a += 10) {
    const [x, z] = at(a);
    const cases: [string, number, Placement[]][] = [
      ["crossing", 4, join(road([[-40, 0], [40, 0]]), road([[-x, -z], [x, z]], { width: 4, surface: "setts" }))],
      ["side road", 3, join(road([[-40, 0], [40, 0]]), road([[0, 0], [x, z]], { pavement: "left" }))],
      ["corner", 2, join(road([[40, 0], [0, 0]]), road([[0, 0], [x, z]]))],
    ];
    for (const [name, count, list] of cases) {
      assert.deepEqual(arms(list), [count], `${name} ${a}`);
      assert.equal(tight(list), 0, `${name} ${a}`);
      const layouts = list.map((p) => generatePlacement(kit, p));
      for (const l of layouts) assert.deepEqual(l.warnings, [], `${name} ${a}`);
      const { covered, twice } = layers(layouts);
      assert.ok(covered > 2000 && twice <= 2, `${name} ${a}: ${twice} of ${covered} places covered twice`);
    }
  }
});

test("five and eight roads at one point, roundabouts, loops", () => {
  const star = (n: number): Placement[] => join(...Array.from({ length: n }, (_, i) => road([[0, 0], at((360 / n) * i + 3)])));
  assert.deepEqual(arms(star(5)), [5]);
  assert.deepEqual(arms(star(8)), [8]);
  for (const r of [9, 15]) {
    const ring = road([[-r, -r], [r, -r], [r, r], [-r, r]], {}, [r, r, r, r], { closed: true });
    const list = join(ring, road([[r, 0], [r + 30, 0]]), road([[-r, 0], [-r - 30, 0]]), road([[0, r], [0, r + 30]]));
    assert.deepEqual(arms(list), [3, 3, 3]);
    assert.equal(tight(list), 0);
    assert.ok(layers(list.map((p) => generatePlacement(kit, p))).twice <= 4);
  }
  // A road that ends on itself, and one that crosses itself.
  assert.deepEqual(arms(join(road([[0, 0], [40, 0], [40, 30], [10, 30], [10, 1]], {}, [0, 8, 8, 8, 0]))), [3]);
  assert.deepEqual(arms(join(road([[0, 0], [40, 30], [40, 0], [0, 30]], {}, [0, 10, 10, 0]))), [4]);
});

test("the road that goes through builds the junction, wherever it is in the list, and of several the widest", () => {
  const [a, b] = [road([[-30, 0], [30, 0]]), road([[0, 0], [0, 30]])];
  assert.ok(joinsOf(join(a, b)[0])[0].arms);
  assert.ok(joinsOf(join(b, a)[1])[0].arms);
  const builder = (...list: Placement[]): number => join(...list).findIndex((p) => joinsOf(p).some((j) => j.arms));
  // A side road does not cut it into pieces, however wide it is.
  const wide = road([[0, 0], [0, 30]], { width: 8 });
  assert.equal(builder(a, wide), 0);
  // The same where the street is made of two roads.
  assert.notEqual(builder(wide, road([[-30, 0], [0, 0]]), road([[0, 0], [30, 2]])), 0);
  assert.equal(builder(a, road([[0, -30], [0, 30]], { width: 8 })), 1);
});

test("neighbouring side roads share the room or become one junction", () => {
  const main = road([[-40, 0], [40, 0]]);
  for (let gap = 0.5; gap < 25; gap += 1.1) {
    const list = join(main, road([[0, 0], [0, 30]]), road([[gap, 0], [gap, -30]]));
    assert.equal(tight(list), 0, `${gap} m`);
    assert.equal(arms(list).reduce((s, n) => s + n, 0), arms(list).length === 1 ? 4 : 6, `${gap} m`);
    assert.ok(layers(list.map((p) => generatePlacement(kit, p))).twice <= 4, `${gap} m`);
  }
});

test("an end anywhere on the other road joins it, one beside it does not", () => {
  const main = road([[-40, 0], [40, 0]]);
  for (const z of [-4, -2, 0, 3, 4.4]) assert.deepEqual(arms(join(main, road([[0, z], [0, 30]]))), [3], String(z));
  for (const z of [4.6, 7]) assert.deepEqual(arms(join(main, road([[0, z], [0, 30]]))), [], String(z));
  // A short piece behind the crossing is kept and made long enough.
  const stub = join(main, road([[0, -5], [0, 30]]));
  assert.deepEqual(arms(stub), [4]);
});

test("roads on top of each other: one gives way, nothing lies there twice", () => {
  const cases = [
    join(road([[0, 0], [40, 0]]), road([[0, 0], [40, 0]])),
    join(road([[0, 0], [40, 0]]), road([[0, 3], [40, 3]])),
    join(road([[-40, 0], [40, 0]]), road([[-40, -3], [40, 3]])),
  ];
  for (const list of cases) {
    assert.ok(tight(list) > 0);
    const layouts = list.map((p) => generatePlacement(kit, p));
    assert.ok(layouts.some((l) => l.warnings.some((w) => w.code === "road-tight")));
    assert.ok(layers(layouts).twice <= 4);
  }
  // Side by side, each with its full width, both stay whole.
  assert.equal(tight(join(road([[0, 0], [40, 0]]), road([[0, 8.5], [40, 8.5]]))), 0);
});

test("a bridge above a road has no junction with it", () => {
  const high = createPlacement(kit, { type: "line", points: [[0, 6, -20], [0, 6, 20]], bends: [0, 0] });
  assert.deepEqual(arms(join(road([[-20, 0], [20, 0]]), high)), []);
});

test("joining again gives the same, and old junctions disappear", () => {
  const list = join(road([[-30, 0], [30, 0]]), road([[0, -30], [0, 30]], { surface: "earth" }));
  assert.deepEqual(join(...list), list);
  const [alone] = join(list[0]);
  assert.equal((alone.shape as LineShape).joins, undefined);
  for (const p of list) assert.deepEqual(fromShareCode(toShareCode(p)), { ok: true, value: p });
});

test("roads meet at the same points on hills", () => {
  const list = join(road([[-30, 0], [30, 0]]), road([[2, 0], [9, 30]], { width: 4 }));
  const [a, b] = list.map((p) => generatePlacement(kit, p, { terrain: hills }));
  const points = (l: Layout): string[] => {
    const m = l.meshes.find((x) => x.material === "asphalt")!;
    return Array.from({ length: m.positions.length / 3 }, (_, i) => [0, 1, 2].map((k) => (Math.round(m.positions[i * 3 + k] * 200) / 200).toFixed(2)).join());
  };
  const shared = new Set(points(a).filter((p) => points(b).includes(p)));
  // Six across a road of 4 m.
  assert.ok(shared.size >= 6, `${shared.size} shared points`);
});

test("project, collection and share code give the same roads, and files hold no junctions", () => {
  const structures = [
    { kit: "town-road", shape: { type: "line", points: [[0, 0, 0], [40, 0, 0]], bends: [0, 0] } },
    { kit: "town-road", params: { surface: "setts" }, shape: { type: "line", points: [[20, 0, 0], [20, 0, 20], [40, 0, 30]], bends: [0, 9, 0] } },
    { kit: "wattle-fence", shape: { type: "line", points: [[0, 0, 9], [9, 0, 9]] } },
  ];
  const { placements, kits, terrain, problems, project } = loadProject({ format: "scallion-project", structures }, builtinKits);
  assert.deepEqual(problems, []);
  assert.deepEqual(arms(placements.map((p) => p.placement)), [3]);
  const collection = new Collection({ kits, terrain });
  for (const { id, placement } of placements) collection.set(id, placement);
  for (const { layout } of collection.update().added) assert.deepEqual(layout.warnings, []);
  const text = JSON.stringify(writeProject(project, builtinKits));
  assert.ok(text.includes('"bends"') && !text.includes('"joins"') && !text.includes('"stretch"'));
  // Junctions in a file are not believed.
  const faked = structures.map((s, i) => (i ? s : { ...s, shape: { ...s.shape, joins: [{ from: 5, to: 30, tight: true }], stretch: [9, 9] } }));
  assert.deepEqual(readProject({ format: "scallion-project", structures: faked }, builtinKits).project.structures[0].shape, project.structures[0].shape);
});

test("many roads and nonsense end in time", () => {
  const grid = Array.from({ length: 40 }, (_, i) => (i % 2 ? road([[i * 20, -20], [i * 20, 800]]) : road([[-20, i * 20], [800, i * 20]])));
  let start = performance.now();
  const joined = join(...grid);
  assert.equal(arms(joined).length, 400);
  assert.ok(performance.now() - start < 20000);
  const knot = Array.from({ length: 60 }, (_, i) => road(Array.from({ length: 60 }, (_, k): [number, number] => [((i * 7919 + k * 104729) % 997) / 10, ((i * 6101 + k * 7907) % 991) / 10])));
  start = performance.now();
  join(...knot);
  assert.ok(performance.now() - start < 20000);
});

test("on hills roads meet where they cross, whatever the heights of their points", () => {
  const [a, b] = [road([[-30, 0], [30, 0]], {}, undefined, { points: [[-30, 9, 0], [30, 0, 0]] }), road([[0, -30], [0, 30]])];
  const joins = (list: Placement[]): number => list.filter((p) => p.shape.type === "line" && p.shape.joins).length;
  assert.equal(joins(joinRoads([a, b], [kit])), 0);
  assert.equal(joins(joinRoads([a, b], [kit], { height: (x) => x / 5 })), 2);
});

test("a side road close to a crossing keeps its own junction", () => {
  const list = join(road([[-40, 0], [40, 0]]), road([[0, 30], [0, -30]], { width: 4.5 }), road([[22, 28], [10, 0]], { width: 4 }));
  const joins = list.map((p) => (p.shape as LineShape).joins ?? []);
  assert.deepEqual(joins.map((j) => j.length), [2, 1, 1]);
  assert.ok(joins.flat().every((j) => !j.tight));
});

const soft = (points: [number, number][], params: Params = {}, more: Partial<LineShape> = {}): Placement => road(points, params, points.map(() => 12), more);
const build = (list: readonly Placement[]): Layout[] => list.map((p) => generatePlacement(kit, p));
/** Metres of a road that are left out. */
const lost = (p: Placement): number => joinsOf(p).reduce((sum, j) => sum + (j.tight ? j.to - j.from : 0), 0);
/** Every place on the middle of a road is covered, apart from where it gives way. */
function covered(list: readonly Placement[], index: number, points: [number, number][]): void {
  const all = build(list);
  for (const [x, z] of points) {
    const hit = all.some((l) =>
      l.meshes.some((m) => {
        for (let i = 0; i < m.indices.length; i += 3) {
          const [a, b, c] = [0, 1, 2].map((k): [number, number] => [m.positions[m.indices[i + k] * 3], m.positions[m.indices[i + k] * 3 + 2]]);
          const area = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
          const side = (s: [number, number], e: [number, number]): number => ((e[1] - s[1]) * (x - s[0]) - (e[0] - s[0]) * (z - s[1])) / area;
          if (Math.abs(area) > 1e-5 && side(a, b) > -1e-3 && side(b, c) > -1e-3 && side(c, a) > -1e-3) return true;
        }
        return false;
      }),
    );
    assert.ok(hit, `road ${index} is missing at ${x}, ${z}`);
  }
}

test("roads side by side share the pavement instead of giving way", () => {
  for (const d of [6, 7, 8, 9]) {
    const list = join(road([[-30, 0], [30, 0]]), road([[-25, d], [25, d]]));
    assert.equal(tight(list), 0, `${d} m`);
    assert.ok(list.every((p) => d > 8.5 || (p.shape as LineShape).room), `${d} m`);
    assert.ok(layers(build(list)).twice <= 6, `${d} m`);
  }
  const sides = join(road([[-30, 0], [30, 0]]), road([[-4, 0], [-4, 30]]), road([[4, 0], [4, 30]]));
  assert.equal(tight(sides), 0);
  assert.deepEqual(arms(sides), [4]);
  // The carriageways themselves do not fit beside each other.
  assert.ok(tight(join(road([[-30, 0], [30, 0]]), road([[-25, 4], [25, 4]]))) > 0);
});

test("flat angles join, and roads hardly get longer than drawn", () => {
  for (const a of [8, 10, 12, 15]) {
    const list = join(road([[-40, 0], [70, 0]]), road([[0, 0], at(a, 70)]));
    assert.deepEqual(arms(list), [3], `${a} degrees`);
    assert.equal(tight(list), 0, `${a} degrees`);
  }
  for (const a of [140, 150, 160, 164]) {
    const list = join(road([[-10, 0], [0, 0]]), road([[0, 0], at(a, 10)]));
    for (const p of list) assert.ok(Math.max(...((p.shape as LineShape).stretch ?? [0])) <= 2.5, `${a} degrees`);
  }
});

test("a road beside itself", () => {
  // Back onto itself at a flat angle.
  const self = join(soft([[-30, -10], [0, -10], [15, 10], [-15, -8]]));
  assert.deepEqual(arms(self), [3]);
  assert.ok(layers(build(self)).twice <= 4);
  for (const gap of [6, 7]) {
    const turn = join(soft([[-20, 0], [0, 0], [0, gap], [-20, gap]]));
    assert.equal(tight(turn), 0, `${gap} m`);
    assert.ok(layers(build(turn)).twice <= 4, `${gap} m`);
  }
  // No room for both halves: one of them stays, and a notice says so.
  for (const points of [[[-20, 0], [0, 0], [0, 5], [-20, 5]], [[0, 0], [40, 0], [0, 2]], [[-15, -10], [10, -10], [-15, -10]]] as [number, number][][]) {
    const list = join(soft(points));
    const layouts = build(list);
    assert.ok(layouts[0].warnings.some((w) => w.code === "road-tight"));
    assert.ok(layers(layouts).twice <= 4);
    assert.ok(lost(list[0]) < 45);
    covered(list, 0, [[points[0][0] + 8, points[0][1]]]);
  }
  // Closed rings without any room in the middle are still built.
  for (const points of [[[-3, -3], [3, -3], [3, 3], [-3, 3]], [[-15, -10], [10, -10], [-15, -10]]] as [number, number][][]) assert.ok(build(join(soft(points, {}, { closed: true })))[0].meshes.length > 0);
});

test("side roads that cross each other close to a narrow main road do not float", () => {
  const cases: [number, [number, number], number, [number, number]][] = [[0, [10.26, 28.19], 14, [-5.28, 22.98]], [0, [6.84, 18.79], 10, [3.16, 18.79]], [0, [19.28, 22.98], 10, [-0.26, 28.19]]];
  for (const width of [4, 5.5]) {
    for (const [a, p, b, q] of cases) {
      const list = join(road([[-50, 0], [60, 0]], { width }), road([[a, 0], p]), road([[b, 0], q]));
      const layouts = build(list);
      const main = joinsOf(list[0]);
      assert.equal(main.length, 1);
      // At least one of them reaches the main road whole. If the other one gives way, it says so.
      const whole = list.slice(1).filter((r) => lost(r) === 0).length;
      assert.ok(whole >= 1);
      assert.equal(layouts.slice(1).some((l) => l.warnings.some((w) => w.code === "road-tight")), whole === 1);
      assert.ok(layers(layouts).twice <= 6);
    }
  }
});

test("in a big town roads still give way to each other", () => {
  const n = 12;
  const town = Array.from({ length: n }, (_, i) => [road([[i * 50, -20], [i * 50, n * 50]]), road([[-20, i * 50], [n * 50, i * 50]])]).flat();
  const list = join(...town, road([[-500, 0], [-460, 0]]), road([[-500, 3], [-460, 3]]));
  assert.equal(arms(list).length, n * n);
  assert.equal(tight(list), 1);
});

test("more side roads than a road can have junctions leave no holes", () => {
  const main = road([[-900, 0], [900, 0]]);
  const list = join(main, ...Array.from({ length: 80 }, (_, i) => road([[-880 + i * 22, -15], [-880 + i * 22, 15]])));
  assert.ok(joinsOf(list[0]).length <= 64);
  covered(list, 0, Array.from({ length: 81 }, (_, i): [number, number] => [-890 + i * 22, 0.4]));
  assert.ok(layers(build(list.slice(-20))).twice <= 4);
});

test("a turning place without room says so, and that no road is missing", () => {
  const codes = (list: Placement[]): string[] => build(list).flatMap((l) => l.warnings.map((w) => w.code));
  for (const l of [3, 5]) assert.deepEqual(codes(join(road([[-l, 0], [l, 0]], { start: "turn", end: "turn" }))), ["road-turn"]);
  for (const l of [9, 10, 11, 12, 13, 14]) assert.deepEqual(codes(join(road([[-35, 0], [35, 0]]), road([[0, 0], [0, l]], { end: "turn" }))), ["road-turn"], `${l} m`);
  assert.deepEqual(codes(join(road([[-35, 0], [35, 0]]), road([[0, 0], [0, 16]], { end: "turn" }))), []);
  // On its own road there is no more room than on another one.
  for (const d of [9, 10, 11, 12]) {
    const list = join(road([[0, 0], [30, 0], [30, d], [-20, d]], { start: "turn" }, [6, 6, 6, 6]));
    assert.equal(codes(list).includes("road-turn"), d < 12, `${d} m`);
    assert.ok(layers(build(list)).twice <= 2, `${d} m`);
  }
});

test("a sharp turn keeps its tip at every angle", () => {
  for (const pavement of ["auto", "none"]) {
    for (const l of [30, 45]) {
      for (let a = 14; a <= 70; a += 4) {
        const radius = Math.round(50 / (1 / Math.sin((a * Math.PI) / 360) - 1)) / 10;
        const list = join(road([[l, 0], [0, 0], at(a, l)], { pavement }, [0, Math.min(12, Math.max(0.1, radius)), 0]));
        assert.equal(tight(list), 0, `${a} degrees, ${l} m`);
        assert.ok(layers(build(list)).twice <= 4, `${a} degrees, ${l} m`);
      }
    }
  }
});

/** Streets right through a town in all directions, a little bent. */
function town(seed: number, n: number, size: number, x = 0): Placement[] {
  let state = seed;
  const rnd = (): number => (state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 4294967296;
  const cm = (v: number): number => Math.round(v * 100) / 100;
  return Array.from({ length: n }, () => {
    const [a, off] = [rnd() * Math.PI, (rnd() - 0.5) * size * 0.8];
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    return soft([-1, -0.33, 0.33, 1].map((t): [number, number] => {
      const o = off + (rnd() - 0.5) * 20;
      return [cm(x + size / 2 + (dx * t * size) / 2 - dz * o), cm(size / 2 + (dz * t * size) / 2 + dx * o)];
    }));
  });
}

/** Parts of roads, such as tufts of grass, that lie on the carriageway or a pavement of any of them. */
function strewn(list: readonly Layout[]): string[] {
  const flat = list.flatMap((l) => l.meshes.flatMap((m) => {
    const out: [number, number][][] = [];
    for (let i = 0; i < m.indices.length; i += 3) {
      const v = [0, 1, 2].map((k) => m.indices[i + k]);
      if (v.every((k) => m.colors[k * 4 + 3] === 1)) out.push(v.map((k): [number, number] => [m.positions[k * 3], m.positions[k * 3 + 2]]));
    }
    return out;
  }));
  // Up to a tenth of a metre over the edge is what leaning blades do anyway.
  const on = (x: number, z: number): boolean => flat.some((t) => t.every(([ax, az], k) => {
    const [ex, ez] = [t[(k + 1) % 3][0] - ax, t[(k + 1) % 3][1] - az];
    return ez * (x - ax) - ex * (z - az) > 0.1 * Math.hypot(ex, ez);
  }));
  return list.flatMap((l) => l.parts.flatMap((g) => Array.from({ length: g.count }, (_, i) => [g.positions[i * 3], g.positions[i * 3 + 2]]))).filter(([x, z]) => on(x, z)).map((p) => p.map((v) => v.toFixed(1)).join("/"));
}

test("grass grows neither on its own road nor on another one or its pavement", () => {
  for (const turn of [100, 130, 150, 160]) {
    const [x, z] = at(turn, 25);
    for (let seed = 1; seed <= 6; seed++) assert.deepEqual(strewn(build(join({ ...road([[-25, 0], [0, 0], [x, z]], { grass: 1 }, [0, 3, 0]), seed }))), [], `${turn}, ${seed}`);
  }
  for (const d of [8.6, 9, 9.4]) assert.deepEqual(strewn(build(join(road([[-30, 0], [30, 0]], { grass: 1 }), road([[-30, d], [30, d]], { grass: 1 })))), [], `${d} m`);
});

test("a pavement that ends has no open kerb", () => {
  /** Area of the walls of pavements that stand upright but have no edge of stone. */
  const open = (list: readonly Layout[]): number => list.flatMap((l) => l.meshes).filter((m) => m.material === "paving").reduce((sum, m) => {
    for (let i = 0; i < m.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((j) => m.positions[m.indices[i + k] * 3 + j]));
      const [e, f] = [b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k])];
      const [nx, ny, nz] = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      const l = Math.hypot(nx, ny, nz);
      if (l > 1e-3 && Math.abs(ny / l) < 0.2) sum += l / 2;
    }
    return sum;
  }, 0);
  for (const side of [{ surface: "earth", width: 3 }, { pavement: "none", width: 4 }] as Params[]) {
    for (const d of [6, 7, 8, 9, 10, 12]) assert.ok(open(build(join(road([[-25, 0], [35, 0]]), road([[0, 0], [0, 20]], side), road([[d, 20], [d, 0]])))) < 0.01, `${d} m`);
  }
});

test("no stretch of a road belongs to two junctions", () => {
  const soft = (...points: [number, number][]): Placement => road(points, {}, points.map(() => 12));
  for (const list of [
    [soft([30, 0], [-6, 0]), soft([-2, 0], [-12.88, 5.07]), soft([1, 0], [-23.62, 4.34])],
    [soft([31.5, 39.5], [-2.5, 52.5]), soft([1.45, 50.99], [-12, 52]), soft([8.29, 48.38], [-7, 53], [-28, 47.5], [-57, 37], [-93.5, 57.5])],
  ]) {
    const joined = join(...list);
    for (const p of joined) {
      const cuts = joinsOf(p).filter((j) => !j.tight).sort((a, b) => a.from - b.from);
      for (let i = 1; i < cuts.length; i++) assert.ok(cuts[i].from >= cuts[i - 1].to - 0.02, JSON.stringify(cuts.map((c) => [c.from, c.to])));
    }
    const { covered: all, twice } = layers(build(joined));
    assert.ok(all > 1000 && twice <= 4, `${twice} of ${all}`);
  }
});

test("a closed road that is almost a line stays as an open one", () => {
  for (const points of [[[0, 0], [20, 0], [40, 0]], [[0, 0], [20, 0], [40, 1]], [[0, 0], [20, 0], [40, 4]], [[0, 0], [40, 0], [20, 3]]] as [number, number][][]) {
    const [l] = build(join(road(points, {}, [12, 12, 12], { closed: true })));
    const { covered: all, twice } = layers([l]);
    assert.ok(all > 3000 && twice <= 4, `${JSON.stringify(points)}: ${twice} of ${all}`);
    assert.ok(l.warnings.some((w) => w.code === "road-tight"));
  }
});

test("irregular towns are joined completely", () => {
  for (const [seed, n, size] of [[1, 12, 300], [2, 16, 300], [3, 16, 300]]) {
    const layouts = build(join(...town(seed, n, size)));
    assert.ok(!layouts.some((l) => l.warnings.some((w) => w.code === "road-many")), `${n} roads`);
    const { covered: all, twice } = layers(layouts);
    assert.ok(twice <= all / 5000, `${n} roads: ${twice} of ${all} places covered twice`);
  }
});

test("a part with too many roads does not spoil the others, and says so", () => {
  const grid = Array.from({ length: 4 }, (_, i) => [road([[980, i * 40], [1140, i * 40]]), road([[1000 + i * 40, -20], [1000 + i * 40, 140]])]).flat();
  const alone = join(...grid);
  assert.equal(arms(alone).length, 16);
  const list = join(...town(4, 60, 500), ...grid);
  assert.deepEqual(list.slice(60), alone);
  assert.ok(build(list.slice(0, 60)).some((l) => l.warnings.some((w) => w.code === "road-many")));
});

test("side roads close to each other on both sides all join", () => {
  for (const gap of [5, 6, 7, 8]) {
    for (const n of [3, 4, 6]) {
      const list = join(road([[-70, 0], [70, 0]]), ...Array.from({ length: n }, (_, i) => road([[i * gap - 30, 0], [i * gap - 30, i % 2 ? 25 : -25]])));
      assert.equal(tight(list), 0, `${n} roads every ${gap} m`);
      assert.ok(layers(build(list)).twice < 0.5, `${n} roads every ${gap} m: twice`);
    }
  }
  assert.equal(tight(join(road([[-40, 0], [40, 0]]), road([[0, 0], [2, 20]]), road([[6, 0], [10, -20]]), road([[14, 0], [30, 20]]), road([[24, 0], [24, -20]]))), 0);
});

test("a road that lies on another one for a part keeps its free part", () => {
  for (const third of [[[6, 14], [4, -14]], [[7, 14], [7, -10]]] as [number, number][][]) {
    const list = join(road([[-14, 0], [14, 0]]), road([[4, -14], [4, 0]]), road(third));
    const length = Math.abs(third[0][1] - third[1][1]);
    // One of the two keeps its whole length, the other one goes where the first one lies.
    const gone = [lost(list[1]), lost(list[2])];
    assert.ok(Math.min(...gone) === 0 && Math.max(...gone) > 0 && Math.max(...gone) < length * 0.6, `${gone} of ${length} m missing`);
    assert.ok(arms(list).includes(4), "the free part joins the crossing");
    assert.ok(layers(build(list)).twice < 0.5);
  }
});

/** Nothing missing, nothing twice, nothing to complain about. */
function clean(list: readonly Placement[], what: string): number {
  assert.equal(tight(list), 0, what);
  const layouts = build(list);
  for (const l of layouts) assert.deepEqual(l.warnings, [], what);
  const { covered, twice } = layers(layouts);
  assert.ok(twice <= 2, `${what}: ${twice} places covered twice`);
  return covered;
}

test("a side road joins a winding road, also beside another crossing", () => {
  const main = road([[-14.5, 1], [-3, -4], [2, 6], [15.52, 2.38]], {}, [12, 12, 12, 12]);
  clean(join(main, road([[-11, 11.5], [-0.45, 1.08]])), "on a bend");
  // A third road that comes too close gives way itself, the first two stay as they are.
  const list = join(main, road([[-7, 13], [-0.3, 1.34]]), road([[-7, -10.5], [-5.64, 10.64]]));
  assert.ok(lost(list[0]) === 0 && lost(list[1]) === 0 && layers(build(list)).twice <= 2);
  for (const x of [-7, -5.5, -4]) {
    const all = join(road([[-16, 0], [16, 0]]), road([[0, -14], [6.42, 0]]), road([[x, -12], [x, 12]]));
    assert.ok(lost(all[0]) === 0 && lost(all[1]) + lost(all[2]) < 9, `crossing at ${x}`);
    assert.ok(layers(build(all)).twice <= 2, `crossing at ${x}`);
  }
});

test("pavements on one side only, at every angle", () => {
  const sides = ["both", "left", "right", "none"];
  for (let a = 25; a <= 155; a += 13) {
    const [x, z] = at(a);
    for (const one of sides) for (const two of sides) {
      clean(join(road([[-40, 0], [40, 0]], { pavement: one }), road([[0, 0], [x, z]], { pavement: two })), `side road ${a} ${one} ${two}`);
      clean(join(road([[-40, 0], [40, 0]], { pavement: one }), road([[-x, -z], [x, z]], { pavement: two, width: 4 })), `crossing ${a} ${one} ${two}`);
    }
  }
});

test("a small roundabout stays round when roads join it", () => {
  for (const [r, width] of [[13, 7], [11, 5.5], [9, 5.5]]) {
    const ring = road([[-r, -r], [r, -r], [r, r], [-r, r]], { width, pavement: "both" }, [r, r, r, r], { closed: true });
    const list = join(ring, ...[0, 90, 180].map((a) => road([at(a, r), at(a, r + 25)])));
    clean(list, `radius ${r}`);
    // The kerb of the island: every paving point inside the ring has the same distance from its middle.
    const island = r - width / 2;
    const inner = build(list).flatMap((l) => l.meshes.filter((m) => m.material === "paving").flatMap((m) => Array.from({ length: m.positions.length / 3 }, (_, i) => Math.hypot(m.positions[i * 3], m.positions[i * 3 + 2])))).filter((d) => d < r - 0.5);
    assert.ok(inner.length > 50);
    assert.ok(Math.max(...inner) < island + 0.1 && Math.min(...inner) > island - 1.8, `radius ${r}: island from ${Math.min(...inner)} to ${Math.max(...inner)}`);
  }
});

test("a closed road is the same whichever point comes first", () => {
  const turned = <T>(list: readonly T[], n: number): T[] => [...list.slice(n), ...list.slice(0, n)];
  const street = road([[-60, 0], [60, 0]], { width: 7 });
  for (const gap of [0, 1.5, 4, 8]) {
    for (const bend of [0, 4, 12]) {
      const points: [number, number][] = [[-20, gap], [20, gap], [20, gap + 40], [-20, gap + 40]];
      const sizes = [0, 1, 2, 3].map((n) => {
        const { covered, twice } = layers(build(join(street, road(turned(points, n), {}, points.map(() => bend), { closed: true }))));
        assert.ok(twice <= 20, `${gap} m, bend ${bend}, from point ${n}: ${twice} places covered twice`);
        return covered;
      });
      assert.ok(Math.max(...sizes) - Math.min(...sizes) < Math.max(...sizes) * 0.02, `${gap} m, bend ${bend}: ${sizes}`);
    }
  }
  const sharp: [number, number][][] = [[[0, 0], [60, 0], [90, 30], [30, 30]], [[0, 0], [56.38, 20.52], [56.38, -20.52]]];
  for (const points of sharp) {
    const sizes = points.map((_, n) => clean(join(road(turned(points, n), {}, undefined, { closed: true })), `sharp, from point ${n}`));
    assert.ok(Math.max(...sizes) - Math.min(...sizes) < 20, `${sizes}`);
  }
});

test("many quick clicks still give a soft road", () => {
  const points: [number, number][] = [[-14, 0], [-11, 2], [-8, -1], [-5, 2], [-2, 0], [1, 3], [5, 1], [9, 5], [14, 0]];
  for (const [bend, width] of [[12, 3], [12, 5.5], [0, 5.5]]) clean(join(road(points, { width, pavement: "both" }, points.map(() => bend))), `bend ${bend}, width ${width}`);
});

test("a road that turns back does not run over its own junction", () => {
  const list = join(road([[44.36, 59.25], [67.92, -18.05]], { width: 9, pavement: "none" }), road([[58.02, 14.42], [20.47, 50.52], [55.62, 23.7], [91.49, 37.38], [101.14, 27.25]], { width: 6.4 }, [18.9, 17.9, 5.7, 1.6, 0]));
  assert.ok(layers(build(list)).twice <= 2);
  // No room for the turning place behind the last corner: the road still ends where it was drawn.
  const [end] = build(join(road([[0, 0], [0, 30], [6, 34]], { end: "turn", width: 7 })));
  assert.deepEqual(end.warnings.map((w) => w.code), ["road-turn"]);
});

/** Roads made by chance, the same every time. Side roads begin on one of the roads before them. */
function chance(seed: number): () => number {
  let state = seed;
  return () => (state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 4294967296;
}
const cm = (v: number): number => Math.round(v * 100) / 100;
function walk(rnd: () => number, from: [number, number], count: number, turn: number): [number, number][] {
  const points = [from];
  let a = rnd() * 2 * Math.PI;
  while (points.length < count) {
    a += (rnd() - 0.5) * turn;
    const [l, [x, z]] = [12 + rnd() * 30, points[points.length - 1]];
    points.push([cm(x + Math.cos(a) * l), cm(z + Math.sin(a) * l)]);
  }
  return points;
}
function smallNet(seed: number): [number, number][][] {
  const rnd = chance(seed);
  const net: [number, number][][] = [];
  for (let i = 0; i < 3; i++) {
    let from: [number, number] = [cm(rnd() * 80), cm(rnd() * 80)];
    const other = net[Math.floor(rnd() * net.length)];
    if (other) {
      const [k, t] = [Math.floor(rnd() * (other.length - 1)), rnd()];
      from = [cm(other[k][0] + (other[k + 1][0] - other[k][0]) * t), cm(other[k][1] + (other[k + 1][1] - other[k][1]) * t)];
    }
    net.push(walk(rnd, from, 3 + Math.floor(rnd() * 2), 2));
  }
  return net;
}
const codes = (list: readonly Layout[]): string[] => list.flatMap((l) => l.warnings.map((w) => w.code));

test("no road reaches far beyond the points it was drawn with", () => {
  for (let seed = 1; seed <= 400; seed++) {
    const rnd = chance(seed * 7919);
    const closed = seed % 4 > 0;
    const points = walk(rnd, [0, 0], 3 + Math.floor(rnd() * 3), 4);
    const [l] = build(join(road(points, {}, points.map((_, i) => (i === seed % points.length ? 0 : [0.7, 3, 12][Math.floor(rnd() * 3)])), closed ? { closed: true } : {})));
    const lines = points.slice(closed ? 0 : 1).map((p, i) => [points[closed ? (i + points.length - 1) % points.length : i], p]);
    let far = 0;
    for (const m of l.meshes) {
      for (let i = 0; i < m.positions.length; i += 3) {
        const [x, z] = [m.positions[i], m.positions[i + 2]];
        far = Math.max(far, Math.min(...lines.map(([a, b]) => {
          const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
          const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
          return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
        })));
      }
    }
    // A corner so sharp that its tip is long is fine, if it says so.
    assert.ok(far < 20 || (far < 40 && l.warnings.length > 0), `seed ${seed}: ${far.toFixed(1)} m`);
  }
});

test("three roads are never too many", () => {
  for (let seed = 1; seed <= 250; seed++) assert.ok(!codes(build(join(...smallNet(seed * 31).map((p) => road(p, {}, p.map(() => 12)))))).includes("road-many"), `seed ${seed}`);
});

test("a road drawn the other way round gives the same notices", () => {
  let other = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const net = smallNet(seed * 57);
    const notices = (turned: number): string => codes(build(join(...net.map((p, i) => road(i === turned ? p.slice().reverse() : p, { pavement: "both" }, p.map(() => 12)))))).sort().join();
    if (notices(seed % 3) !== notices(-1)) other++;
  }
  // Where roads only just fit, rounding may decide otherwise.
  assert.ok(other <= 1, `${other} of 200 nets`);
});

test("roads of different widths go over into each other, at every slight bend", () => {
  for (const [a, b] of [[7, 4], [5.5, 4], [5.5, 5], [5.5, 5.5]]) {
    let before = 0;
    for (let bend = 1; bend <= 20; bend++) {
      const list = join(road([[-30, 0], [0, 0]], { width: a }), road([[0, 0], at(bend, 30)], { width: b, surface: "setts" }));
      clean(list, `${a} to ${b} m, ${bend} degrees`);
      // Metres of the second road that the junction covers with its own surface.
      const now = joinsOf(list[1]).reduce((sum, j) => sum + j.to - j.from, 0);
      assert.ok(now < 8 && now < before + 3.5, `${a} to ${b} m, ${bend} degrees: ${now.toFixed(1)} after ${before.toFixed(1)} m`);
      before = now;
    }
  }
});

test("a side road opposite a corner of two roads, and one close to a sharp corner", () => {
  for (const d of [7, 8, 10, 13]) clean(join(road([[-16, 0], [8, 0]]), road([[8, -14], [8, 0]]), road([[8 - d, 14], [8 - d, 0]])), `${d} m from the corner of two roads`);
  for (const r of [0, 3]) {
    for (const d of [5, 6, 8, 10]) {
      const list = join(road([[-25, 0], [0, 0], [0, 40]], {}, [0, r, 0]), road([[16, d], [0, d]]));
      assert.deepEqual(arms(list), [3], `${d} m from a corner with radius ${r}`);
      clean(list, `${d} m from a corner with radius ${r}`);
    }
  }
});

test("the centre line goes on where two equal roads meet in a slight bend", () => {
  const paint = (l: Layout): [number, number][] => l.meshes.filter((m) => m.material === "plaster").flatMap((m) => Array.from({ length: m.positions.length / 3 }, (_, i): [number, number] => [m.positions[i * 3], m.positions[i * 3 + 2]]));
  for (const bend of [0, 3, 8, 15, 25]) {
    const dots = build(join(road([[-30, 0], [0, 0]]), road([[0, 0], at(bend, 30)]))).flatMap(paint).map(([x, z]) => Math.sign(x) * Math.hypot(x, z)).sort((p, q) => p - q);
    const gap = Math.max(...dots.slice(1).map((v, i) => v - dots[i]));
    assert.ok(dots.length > 0 && gap < 7, `${bend} degrees: ${gap.toFixed(1)} m without a line`);
  }
});

test("a crossing with one arm left out does not cost the road its next junction", () => {
  for (const [a, b] of [
    [[[241, 79], [281, 94], [283, 125]], [[250, 83], [277, 102], [315, 134]]],
    [[[-22, 188], [-43, 143], [-77, 130]], [[-69, 133], [-33, 158], [-29, 204]]],
  ] as [number, number][][][]) {
    const list = join(soft(a), soft(b));
    assert.deepEqual(arms(list), [3, 3]);
    assert.ok(layers(build(list)).twice <= 2);
  }
  // Behind such a crossing the road does not begin again in the middle of a sharp corner.
  const list = join(
    road([[3.4, 56.33], [66.21, 64.04], [33.71, 7.37], [87.94, 44.06]], { width: 4.48, pavement: "both", pavementWidth: 0.83 }, [6.58, 2.38, 10.75, 4.84]),
    road([[80.31, 79.7], [28.04, 81.76], [85.97, 14.96], [39.48, 32.72]], { width: 8.39, pavementWidth: 2.23 }, [10.72, 2.78, 0, 3.38]),
  );
  const { covered, twice } = layers(build(list));
  assert.ok(covered > 1000 && twice < 50, `${twice} of ${covered}`);
});

test("long roads that lie beside each other cannot stall a program", () => {
  const points = (i: number): [number, number][] => Array.from({ length: 250 }, (_, k) => [(k % 2) * 1900, Math.round((k * 0.1 + i) * 100) / 100]);
  const started = performance.now();
  join(...Array.from({ length: 50 }, (_, i) => road(points(i))));
  assert.ok(performance.now() - started < 6000);
});

test("of a flat closed road a piece stays that does not lie on itself", () => {
  for (const [points, width] of [
    [[[12, 2], [-3, 3], [-15, -1], [11, -2]], 7],
    [[[17, 2], [-12, 2], [-15, -5], [5, -3]], 7],
    [[[24, 5], [-22, 4], [-6, -3]], 7],
    [[[26, 0], [-17, 3], [-1, -4]], 5.5],
    [[[11, 7], [-11, 3], [-8, -5]], 5.5],
  ] as [[number, number][], number][]) {
    const { covered, twice } = layers(build(join(road(points, { width, grass: 0 }, points.map(() => 12), { closed: true }))));
    assert.ok(covered > 20 * 16, `${points}: ${covered / 16} m²`);
    assert.ok(twice <= 8, `${points}: ${twice / 16} m² twice`);
  }
});

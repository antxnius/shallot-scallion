// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { terrainOf } from "../../src/project/index.ts";
import type { LineShape, Params, Vec3 } from "../../src/index.ts";
import { aroundHere, asRoad, bendAt, besideRoad, between, carried, curveOf, dock, dockSelf, endOf, follow, idle, isRoad, NEW_BEND, nextParams, pulledBack, retune, RoadNet, roadShape, swapEnds, withBend, withPoint, withoutPoint } from "../src/roads.ts";
import { emptyProject, findKit, fromFragment, makeItem, toFragment } from "../src/project.ts";
import type { Item, Project } from "../src/project.ts";
import { mirrorPlace, mirrorShape, reverseShape, sampleShape, turnPlace, turnShape } from "../src/shapes.ts";

const none = emptyProject();
const kit = findKit(none, "town-road")!;
const line = (...points: [number, number][]): LineShape => roadShape(points.map(([x, z]): Vec3 => [x, 0, z]));
const road = (shape: LineShape, params: Params = {}): Item => makeItem(kit, shape, 1, { ...nextParams(kit, null), ...params });
const project = (...items: Item[]): Project => ({ ...none, items });
const flat = terrainOf("flat");

test("points and bends stay in step", () => {
  const s = { ...line([0, 0], [20, 0], [20, 20]), bends: [1, 2, 3] };
  const more = withPoint(s, 1, [10, 0, 0]);
  assert.deepEqual(more.bends, [1, NEW_BEND, 2, 3]);
  assert.deepEqual(withoutPoint(more, 1), s);
  assert.deepEqual((reverseShape(s) as LineShape).bends, [3, 2, 1]);
  assert.deepEqual((reverseShape({ ...s, closed: true }) as LineShape).bends, [1, 3, 2]);
  assert.equal((mirrorShape(s) as LineShape).bends!.length, 3);
  assert.deepEqual(withBend(s, 1, 0).bends, [1, 0, 3]);
  assert.deepEqual(withBend(s, "all", 5).bends, [5, 5, 5]);
});

test("a new point on a straight piece does not change the road", () => {
  const s = line([0, 0], [40, 0], [40, 40]);
  assert.deepEqual(curveOf(withPoint(s, 1, [14, 0, 0]))!.total, curveOf(s)!.total);
});

test("a bend tells how large it is and could be", () => {
  const s = line([0, 0], [40, 0], [40, 40]);
  const b = bendAt(s, 1)!;
  assert.equal(b.radius, NEW_BEND);
  assert.ok(b.most > NEW_BEND && b.most <= 60);
  assert.equal(bendAt(line([0, 0], [20, 0], [40, 0]), 1), null);
  const tight = bendAt(line([0, 0], [6, 0], [6, 6]), 1)!;
  assert.ok(tight.radius < NEW_BEND && tight.radius <= tight.most);
});

test("an end docks to the middle or the end of another road, not to its corners", () => {
  const p = project(road(line([0, 0], [40, 0], [40, 40])));
  assert.deepEqual(dock(p, [20, 0, 3], [20, 0, 3], 0.5, new Set()), { x: 20, z: 0 });
  assert.deepEqual(dock(p, [0.5, 0, 1], [0.5, 0, 1], 0.5, new Set()), { x: 0, z: 0 });
  const corner = dock(p, [38, 0, 2], [38, 0, 2], 0.5, new Set())!;
  assert.ok(corner.x < 39 && corner.z > 0);
  assert.equal(dock(p, [20, 0, 6], [20, 0, 6], 0.5, new Set()), null);
  assert.equal(dock(p, [20, 0, 1], [20, 0, 1], 0.5, new Set([p.items[0].id])), null);
});

test("side roads come along when a road is shaped, and their side roads too", () => {
  const main = road(line([-40, 0], [0, 0], [40, 0]));
  const side = road(line([20, 0], [20, 30]));
  const far = road(line([20, 30], [60, 30]));
  const own = road(line([-20, 30], [-20, 60]));
  const p = project(main, side, far, own);
  const moved = follow(p, main.id, line([-40, 0], [0, 0], [40, 10]));
  const end = (moved.get(side.id) as LineShape).points[0];
  assert.ok(Math.abs(end[2] - 5) < 0.6, `${end}`);
  assert.deepEqual((moved.get(side.id) as LineShape).points[1], [20, 0, 30]);
  assert.equal(moved.has(far.id), false);
  assert.equal(moved.has(own.id), false);
  const all = follow(p, side.id, line([20, 0], [25, 35]));
  assert.deepEqual((all.get(far.id) as LineShape).points[0], [25, 0, 35]);
});

test("the picture joins roads and keeps what did not change", () => {
  const [a, b, c] = [road(line([-30, 0], [30, 0])), road(line([0, 0], [0, 30])), road(line([-30, 90], [30, 90]))];
  const net = new RoadNet();
  const first = net.update(project(a, b, c), flat);
  assert.equal(first.get(a.id)!.joins?.length, 1);
  const [oldA, oldC] = [first.get(a.id), first.get(c.id)];
  const next = net.update(project(a, { ...b, shape: line([5, 0], [5, 30]) }, c), flat);
  assert.notEqual(next.get(a.id), oldA);
  assert.equal(next.get(c.id), oldC);
  const draft = net.with(project(a, b, c), { id: "draft", kit, params: {}, shape: line([0, 90], [0, 60]) }, flat);
  assert.deepEqual([...draft.changed.keys()], [c.id]);
  assert.equal(draft.draft.joins?.length, 1);
});

test("settings of a road", () => {
  assert.deepEqual(nextParams(kit, { surface: "setts", end: "turn", other: 1 }), { ...nextParams(kit, null), surface: "setts" });
  assert.equal(swapEnds({ start: "round", end: "turn" }).start, "turn");
  assert.equal(idle(kit, { surface: "earth", pavement: "auto" }, "line"), true);
  assert.equal(idle(kit, { surface: "asphalt", pavement: "none" }, "pavementWidth"), true);
  assert.equal(idle(kit, { surface: "asphalt", pavement: "auto" }, "pavementWidth"), false);
  assert.deepEqual([endOf(line([0, 0], [1, 1], [2, 2]), 0), endOf(line([0, 0], [1, 1], [2, 2]), 1), endOf(line([0, 0], [1, 1]), 1)], ["start", null, "end"]);
  const [x, z] = besideRoad(none, road(line([0, 0], [40, 0])));
  assert.ok(x === 0 && z > 8.5);
});

test("an old path can become a road", () => {
  const path = findKit(none, "cobbled-street")!;
  const item = makeItem(path, { type: "line", points: [[0, 0, 0], [10, 0, 0], [10, 0, 10]], smooth: true }, 4);
  const now = asRoad(item, kit);
  assert.equal(now.params.surface, "setts");
  assert.deepEqual(now.shape, line([0, 0], [10, 0], [10, 10]));
  assert.ok(isRoad(findKit(none, now.kit)) && !isRoad(path));
});

test("roads survive a share link, and the sample has a bend", async () => {
  const p = project(road({ ...line([0, 0], [20, 0], [20, 20]), bends: [12, 7.5, 0] }, { surface: "setts" }));
  const back = await fromFragment(await toFragment(p));
  const loaded = "project" in (back as object) ? (back as { project: Project }).project : (back as unknown as Project);
  assert.deepEqual(loaded.items[0].shape, p.items[0].shape);
  assert.equal((sampleShape(kit, 0, 0, false) as LineShape).bends!.length, 3);
});

test("new bends stay near their point, and bends nobody has set keep fitting", () => {
  const past = (s: LineShape, i: number): number => Math.min(...curveOf(s)!.points.map((p) => Math.hypot(p[0] - s.points[i][0], p[2] - s.points[i][2])));
  for (const end of [[0, 2], [0, 20], [20, 30]] as [number, number][]) assert.ok(past(line([0, 0], [40, 0], end), 1) < 5.3, String(end));
  const wide = line([0, 0], [40, 0], [40, 40]);
  const sharp = { ...wide, points: line([0, 0], [40, 0], [0, 8]).points };
  assert.ok((retune(wide, sharp) as LineShape).bends![1] < 2);
  assert.equal((retune(withBend(wide, 1, 7), { ...sharp, bends: [12, 7, 12] }) as LineShape).bends![1], 7);
});

test("the place for a new point lies on the road", () => {
  const s = line([0, 0], [20, 0], [20, 20], [0, 30]);
  for (let i = 0; i < 3; i++) {
    const p = between(s, i);
    const c = curveOf(s)!;
    const more = curveOf(withPoint(s, i + 1, p))!;
    assert.ok(Math.abs(more.total - c.total) < 0.05, `piece ${i}`);
  }
});

test("the place for a new point is on the road and clear of the points beside it, also in short bends", () => {
  const lines = [line([-8, 0], [2, -2], [4, 8]), line([-10, 0], [2, 0], [2, 12]), line([-8, 1.5], [2.5, -3], [2.5, 8.5]), line([0, 0], [6, 0], [6, 6], [12, 6], [12, 0]), { ...line([0, 0], [14, 0], [14, 14], [0, 14]), closed: true }];
  for (let a = 15; a <= 120; a += 15) for (const l of [6, 12, 40]) lines.push(line([-12, 0], [0, 0], [l * Math.cos((a * Math.PI) / 180), l * Math.sin((a * Math.PI) / 180)]));
  for (const s of lines) {
    const c = curveOf(s)!;
    const n = s.points.length;
    for (let i = 0; i < (s.closed ? n : n - 1); i++) {
      const p = between(s, i);
      const away = Math.min(...c.dirs.map(([dx, dz], k) => {
        const [x, z] = [p[0] - c.points[k][0], p[2] - c.points[k][2]];
        const t = Math.max(0, Math.min(c.at[k + 1] - c.at[k], x * dx + z * dz));
        return Math.hypot(x - dx * t, z - dz * t);
      }));
      assert.ok(away < 0.08, `${JSON.stringify(s.points)} ${i}: ${away} m beside the road`);
      for (const q of s.points) assert.ok(Math.hypot(p[0] - q[0], p[2] - q[2]) > 1.2, `${JSON.stringify(s.points)} ${i}: on a point`);
    }
  }
});

test("an end docks to its own road, but not to the piece beside it", () => {
  const rest: Vec3[] = [[0, 0, 0], [30, 0, 0], [30, 0, 20], [10, 0, 20]];
  assert.deepEqual(dockSelf(kit, {}, rest, false, [10, 0, 1], [10, 0, 1], 0.5), { x: 10, z: 0 });
  assert.equal(dockSelf(kit, {}, rest, false, [12, 0, 20], [12, 0, 20], 0.5), null);
  assert.equal(dockSelf(kit, {}, rest, false, [10, 0, 9], [10, 0, 9], 0.5), null);
});

test("side roads come along when a road is turned or mirrored", () => {
  const main = road(line([-20, 0], [20, 0]));
  const side = road(line([10, 0], [10, 30]));
  const p = project(main, side);
  const turned = follow(p, main.id, turnShape(main.shape, 90), turnPlace(main.shape, 90));
  assert.deepEqual((turned.get(side.id) as LineShape).points[0].map((v) => v || 0), [0, 0, -10]);
  const mirrored = follow(p, main.id, mirrorShape(main.shape), mirrorPlace(main.shape));
  assert.deepEqual((mirrored.get(side.id) as LineShape).points, [[-10, 0, 0], [10, 0, 30]]);
});

test("the end of a junction made of ends moves freely, and the others come along", () => {
  const [a, b, c] = [road(line([0, 0], [30, 0])), road(line([0, 0], [-20, 20])), road(line([0, 0], [-20, -20]))];
  const p = project(a, b, c, road(line([-10, 10], [-10, 40])));
  const along = carried(p, a, 0);
  assert.deepEqual([...along].sort(), [a.id, b.id, c.id].sort());
  for (const x of [0.5, 1, 1.5, 2, 3]) assert.equal(dock(p, [x, 0, 0], [x, 0, 0], 0.5, along), null, `${x} m`);
  assert.equal(carried(p, a, 1).size, 1);
  // The whole road takes the side roads of its side roads along too.
  assert.equal(carried(p, a, null).size, 4);
});

test("a joined end is separated by pulling it back", () => {
  const joins = (...items: Item[]): number => [...new RoadNet().update(project(...items), flat).values()].reduce((n, s) => n + (s.joins?.length ?? 0), 0);
  const main = road(line([-40, 0], [40, 0]));
  for (const other of [
    road(line([5, 0], [5, 40])),
    // At a sharp angle, in a bend, and with a point close to the junction.
    road(line([5, 0], [60, 30])),
    road(line([5, 0], [5, 12], [50, 30])),
    road(line([5, 0], [5, 3], [5, 40])),
    // One road after the other.
    road(line([40, 0], [80, 10])),
  ]) {
    const p = project(main, other);
    assert.ok(joins(main, other) > 0);
    const shape = pulledBack(p, other.id, "start")!;
    assert.equal(joins(main, { ...other, shape }), 0, JSON.stringify(shape.points));
    assert.deepEqual(shape.points.at(-1), (other.shape as LineShape).points.at(-1));
    assert.equal(shape.points.length, shape.bends!.length);
    const turned = { ...other, shape: line(...(other.shape as LineShape).points.map((q): [number, number] => [q[0], q[2]]).reverse()) };
    assert.equal(joins(main, { ...turned, shape: pulledBack(project(main, turned), other.id, "end")! }), 0);
  }
  // On its own road, and where nothing would be left.
  const loop = road(line([0, 0], [60, 0], [60, 40], [30, 40], [30, 0]));
  assert.ok(joins(loop) > 0);
  assert.equal(joins({ ...loop, shape: pulledBack(project(loop), loop.id, "end")! }), 0);
  assert.equal(pulledBack(project(main, road(line([0, 0], [0, 7]))), "x", "start"), null);
  const short = road(line([0, 0], [0, 7]));
  assert.equal(pulledBack(project(main, short), short.id, "start"), null);
});

test("a copy of a road with a turning place has room for both", () => {
  const main = road(line([-16, 0], [0, -3], [16, 0]), { end: "turn" });
  const [x, z] = besideRoad(project(main), main);
  const copy = { ...main, id: "copy", shape: line([x - 16, z], [x, z - 3], [x + 16, z]) };
  const shapes = [...new RoadNet().update(project(main, copy), flat).values()];
  const alone = [...new RoadNet().update(project(main), flat).values()];
  assert.equal(JSON.stringify(shapes[0].joins), JSON.stringify(alone[0].joins));
  assert.equal(JSON.stringify(shapes[1].joins), JSON.stringify(alone[0].joins));
});

test("a copy and a sample look for a place beside the roads that are there", () => {
  const main = road(line([0, 0], [40, 0]));
  const first = besideRoad(project(main), main);
  const beside = (x: number, z: number): Item => ({ ...main, id: `${x}/${z}`, shape: line([x, z], [40 + x, z]) });
  const second = besideRoad(project(main, beside(...first)), main);
  assert.notDeepEqual(second, first);
  assert.ok(Math.abs(second[1]) >= Math.abs(first[1]));
  let p = project();
  for (let i = 0; i < 6; i++) {
    const shape = sampleShape(kit) as LineShape;
    const [x, z] = aroundHere(p, kit.id, nextParams(kit, null), shape);
    if (!i) assert.deepEqual([x, z], [0, 0]);
    p = project(...p.items, road({ ...shape, points: shape.points.map((q): Vec3 => [q[0] + x, 0, q[2] + z]) }));
  }
  const shapes = [...new RoadNet().update(p, flat).values()];
  assert.equal(shapes.filter((s) => s.joins?.length).length, 0, "none of them touches another one");
});

test("a loop with two points left is an open road again", () => {
  const ring = roadShape([[-10, 0, -10], [10, 0, -10], [0, 0, 10]], true);
  const s = withoutPoint(ring, 2);
  assert.equal(s.closed, undefined);
  assert.deepEqual(s.bends, [NEW_BEND, NEW_BEND]);
  assert.equal(endOf(s, 0), "start");
  assert.equal(endOf(s, 1), "end");
  assert.equal(withoutPoint(roadShape([[-10, 0, -10], [10, 0, -10], [10, 0, 10], [-10, 0, 10]], true), 0).closed, true);
  // A file may still hold one.
  assert.equal(endOf({ ...s, closed: true }, 1), "end");
  const main = road(line([-10, -30], [-10, 30]));
  const side = road({ ...s, closed: true });
  assert.ok(pulledBack(project(main, side), side.id, "start"));
});

test("a side road stays where it is when the end it lay on is deleted", () => {
  const main = road(line([-20, -4], [0, -4], [20.35, 7.75]));
  const side = road(line([20, -16], [20.35, 7.75]));
  const shape = main.shape as LineShape;
  assert.deepEqual([...follow(project(main, side), main.id, withoutPoint(shape, 2)).keys()], [main.id]);
  assert.deepEqual([...follow(project(main, side), main.id, withoutPoint(shape, 1)).keys()], [main.id]);
  // One on the part that is left still comes along, also when a point in the middle goes.
  const bent = road(line([0, 0], [20, 10], [40, 0], [60, 0]));
  const on = road(line([20, 30], [20, 8]));
  const moved = follow(project(bent, on), bent.id, withoutPoint(bent.shape as LineShape, 1)).get(on.id) as LineShape;
  assert.ok(Math.abs(moved.points[1][2]) < 3, JSON.stringify(moved.points));
  assert.deepEqual([...follow(project(bent, on), bent.id, withoutPoint(bent.shape as LineShape, 3)).keys()], [bent.id]);
});

test("gaps stay at their place when an end is separated", () => {
  const main = road(line([-40, 0], [40, 0]));
  const gaps = (points: [number, number][], at: number[], end: "start" | "end"): [number, number][] => {
    const side = road({ ...line(...points), openings: at.map((v) => ({ at: v, width: 4, kind: "gap" as const })) });
    const s = pulledBack(project(main, side), side.id, end)!;
    return (s.openings ?? []).map((o) => [Math.round((s.points[0][2] + o.at) * 100) / 100, o.width]);
  };
  const [[z, width], ...rest] = gaps([[0, 0], [0, 40]], [1, 30], "start");
  assert.deepEqual([z, width, rest.length], [30, 4, 0]);
  const back = road({ ...line([0, 40], [0, 0]), openings: [{ at: 10, width: 4, kind: "gap" }, { at: 39, width: 2, kind: "gap" }] });
  assert.deepEqual(pulledBack(project(main, back), back.id, "end")!.openings, [{ at: 10, width: 4, kind: "gap" }]);
});

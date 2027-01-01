// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { test } from "node:test";
import { generate, prepareKit } from "../../src/core/index.ts";
import type { Shape, Terrain } from "../../src/core/index.ts";
import { builtinKits } from "../../src/kits/index.ts";
import { findFloating } from "../../src/preview/floating.ts";
import type { FloatingInput } from "../../src/preview/floating.ts";

function make(id: string, shape: Shape, name?: string, terrain?: Terrain): FloatingInput {
  const kit = prepareKit(builtinKits.find((k) => k.id === id)!);
  return { name, layout: generate(kit, shape, { seed: 3, terrain }) };
}
const wall = (x: number, z: number, angle: number, length: number, y = 0): FloatingInput => make("timber-frame-wall", { type: "face", origin: [x, y, z], angle, length, height: 2.6 });
const house = (y = 0): FloatingInput[] => [wall(-3, 2, 0, 6, y), wall(3, 2, 90, 4, y), wall(3, -2, 180, 6, y), wall(-3, -2, 270, 4, y)];
const roof = (y: number, x = 0): FloatingInput => make("gable-roof", { type: "spot", position: [x, y, 0], angle: 0, size: [6.6, 2, 4.8] }, "Roof");

test("a roof on walls stands, one above them or beside them floats", () => {
  assert.deepEqual(findFloating([...house(), roof(2.6)]), []);
  assert.deepEqual(findFloating([roof(2.6), ...house()]), []);
  const high = findFloating([...house(), roof(4)]);
  assert.deepEqual(high.map((f) => [f.number, f.name]), [[5, "Roof"]]);
  assert.ok(Math.abs(high[0].metres - 4) < 0.5, `${high[0].metres}`);
  assert.equal(findFloating([...house(), roof(3.1)]).length, 1);
  assert.equal(findFloating([...house(), roof(2.6, 20)]).length, 1);
  // Close to a wall is not on a wall.
  const jug = make("clutter-heap", { type: "spot", position: [0, 0.5, 2.6], size: [0.5, 0.4, 0.5] });
  assert.equal(findFloating([...house(), jug]).length, 1);
});

test("the boxes around two structures may overlap without them touching", () => {
  // The wood pile stands in the middle of a large ring and hangs in the air.
  const ring = make("palisade", { type: "line", closed: true, points: [[-6, 0, -6], [6, 0, -6], [6, 0, 6], [-6, 0, 6]] });
  const pile = make("wood-pile", { type: "spot", position: [0, 0.5, 0], angle: 30, size: [2, 1, 0.8] });
  assert.deepEqual(findFloating([ring, pile]).map((f) => f.number), [2]);
});

test("a whole house in the air is named completely, and the ground can be elsewhere", () => {
  const up = [...house(1), roof(3.6)];
  assert.deepEqual(findFloating(up).map((f) => f.number), [1, 2, 3, 4, 5]);
  assert.equal(findFloating(up)[0].metres, 1);
  assert.deepEqual(findFloating(up, { ground: 1 }), []);
  assert.deepEqual(findFloating(house(), { ground: 0.5 }), []);
  assert.deepEqual(findFloating([{ ...wall(0, 0, 0, 4, 1), number: 12 }]).map((f) => [f.number, f.name]), [[12, "timber-frame-wall"]]);
});

test("on hills the ground below counts", () => {
  const hill: Terrain = { height: (x) => x * 0.5 };
  const fence = make("wattle-fence", { type: "line", points: [[0, 0, 0], [10, 5, 0]] }, undefined, hill);
  assert.deepEqual(findFloating([fence], { ground: hill }), []);
  // A level wall reaches the slope with one end.
  assert.deepEqual(findFloating([wall(10, 0, 180, 6, 2.5)], { ground: hill }).length, 0);
  const [high] = findFloating([wall(10, 0, 180, 6, 6)], { ground: hill });
  assert.ok(Math.abs(high.metres - 1) < 0.1, `${high.metres}`);
});

test("no built-in kit floats by itself", () => {
  for (const k of builtinKits) {
    const shapes: Record<string, Shape> = {
      line: { type: "line", points: [[0, 0, 0], [8, 0, 0], [12, 0, 6]] },
      face: { type: "face", origin: [0, 0, 0], length: 6, height: 2.6 },
      area: { type: "area", points: [[0, 0, 0], [7, 0, 0], [7, 0, 6], [0, 0, 6]] },
      spot: { type: "spot", position: [0, 0, 0], size: k.defaultSize ?? [3, 2, 2] },
    };
    assert.deepEqual(findFloating([make(k.id, shapes[k.shape])]), [], k.id);
  }
});

test("very many pieces end in time, without false alarms", () => {
  const meadow = (y: number): FloatingInput => make("meadow", { type: "area", points: [[0, y, 0], [60, y, 0], [60, y, 60], [0, y, 60]] });
  const [low, high] = [meadow(0), meadow(0.9)];
  const list = Array.from({ length: 300 }, (_, i) => (i % 2 ? high : low));
  const started = performance.now();
  assert.deepEqual(findFloating(list), []);
  assert.ok(performance.now() - started < 15_000);
});

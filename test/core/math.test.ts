// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { dmath, qalong, qeuler, qmul, qrot, qyaw } from "../../src/core/index.ts";
import { loopArea, triangulate } from "../../src/core/polygon.ts";
import type { Loop } from "../../src/core/polygon.ts";

const near = (a: number, b: number, eps = 1e-12): void => assert.ok(Math.abs(a - b) <= eps, `${a} is not near ${b}`);

test("own trigonometry agrees with the built-in one", () => {
  for (let i = -2000; i <= 2000; i++) {
    const x = i * 0.0173;
    near(dmath.sin(x), Math.sin(x), 1e-14);
    near(dmath.cos(x), Math.cos(x), 1e-14);
    near(dmath.sinDeg(i * 0.7), Math.sin((i * 0.7 * Math.PI) / 180), 1e-13);
    near(dmath.cosDeg(i * 0.7), Math.cos((i * 0.7 * Math.PI) / 180), 1e-13);
    const a = Math.sin(i) * 5;
    const b = Math.cos(i * 1.7) * 3;
    near(dmath.atan2(a, b), Math.atan2(a, b), 1e-14);
  }
  assert.deepEqual([0, 90, 180, 270, 360].map((d) => dmath.cosDeg(d) + 0), [1, 0, -1, 0, 1]);
  assert.equal(dmath.atan2(0, 0), 0);
  near(dmath.atan2(0, -1), Math.PI);
});

test("rotations follow the conventions of the spec", () => {
  const close = (a: number[], b: number[]): void => a.forEach((v, i) => near(v, b[i], 1e-12));
  close(qrot(qyaw(0, 1), 1, 0, 0), [0, 0, 1]);
  close(qrot(qyaw(-1, 0), 1, 0, 0), [-1, 0, 0]);
  close(qrot(qyaw(1, 0), 0, 0, 1), [0, 0, 1]); // +Z is right of travel along +X
  close(qrot(qeuler(0, 90, 0), 1, 0, 0), [0, 0, -1]);
  for (let i = 0; i < 40; i++) {
    const d = [Math.sin(i), Math.cos(i * 2.3), Math.sin(i * 1.1 + 1)];
    const l = Math.hypot(...d);
    const q = qalong(d[0], d[1], d[2]);
    close(qrot(q, 1, 0, 0), d.map((v) => v / l));
    near(qrot(q, 0, 0, 1)[1], 0);
    near(Math.hypot(...qmul(q, q)), 1);
  }
});

function areaOf(points: number[][], indices: number[]): number {
  let sum = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [points[indices[i]], points[indices[i + 1]], points[indices[i + 2]]];
    const area = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    assert.ok(area > -1e-9, "all triangles turn the same way");
    sum += area;
  }
  return sum;
}

test("triangulation covers exactly the outline without its holes", () => {
  const square = (x: number, z: number, s: number): Loop => [[x, z, 0], [x + s, z, 0], [x + s, z + s, 0], [x, z + s, 0]];
  const star: Loop = Array.from({ length: 40 }, (_, i) => {
    const r = i % 2 ? 2 : 6;
    return [r * Math.cos((i * Math.PI) / 20), r * Math.sin((i * Math.PI) / 20), 0];
  });
  const cases: [Loop[], number][] = [
    [[square(0, 0, 10)], 100],
    [[square(0, 0, 10).reverse()], 100],
    [[square(0, 0, 10), square(1, 1, 2), square(5, 1, 2), square(1, 5, 2).reverse(), square(5, 5, 3)], 100 - 4 - 4 - 4 - 9],
    [[star], Math.abs(loopArea(star))],
    // Hole that sticks out, two overlapping holes, hole completely outside.
    [[square(0, 0, 4), square(3, 1, 2)], 16 - 2],
    [[square(0, 0, 10), square(1, 1, 3), square(2, 2, 3)], 100 - 14],
    [[square(0, 0, 4), square(8, 8, 1)], 16],
  ];
  for (const [loops, expected] of cases) {
    const t = triangulate(loops);
    near(areaOf(t.points, t.indices), expected, 1e-6);
  }
});

test("self-crossing outlines are filled by the even-odd rule", () => {
  const bow: Loop = [[0, 0, 0], [4, 4, 0], [4, 0, 0], [0, 4, 0]];
  const t = triangulate([bow]);
  assert.equal(t.crossing, true);
  near(areaOf(t.points, t.indices), 8, 1e-9);
});

test("random polygons never fail or hang", () => {
  const start = performance.now();
  let x = 1;
  const rnd = (): number => ((x = (Math.imul(x, 48271) >>> 0) % 2147483647) % 10000) / 100;
  for (let i = 0; i < 300; i++) {
    const loops: Loop[] = Array.from({ length: 1 + (i % 3) }, () => Array.from({ length: 3 + (i % 20) }, () => [Math.round(rnd()), Math.round(rnd()), 0]));
    const t = triangulate(loops);
    areaOf(t.points, t.indices);
  }
  const wild = triangulate([Array.from({ length: 256 }, () => [rnd(), rnd(), 0])]);
  assert.ok(wild.indices.length / 3 <= 20000);
  assert.ok(performance.now() - start < 5000);
});

function sources(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : path.endsWith(".ts") ? [path] : [];
  });
}

test("core, kits and project files use nothing that may differ between machines", () => {
  const src = join(dirname(fileURLToPath(import.meta.url)), "../../src");
  const files = [...sources(join(src, "core")), ...sources(join(src, "kits")), ...sources(join(src, "project"))];
  assert.ok(files.length > 10);
  const allowed = new Set(["sqrt", "floor", "round", "ceil", "abs", "min", "max", "imul"]);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    assert.ok(text.startsWith("// SPDX-License-Identifier: LicenseRef-MITNC-1.1\n// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE\n"), `${file}: header`);
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    for (const m of code.matchAll(/\bMath\s*(?:\.\s*(\w+)|\[)/g)) assert.ok(m[1] && allowed.has(m[1]), `${file}: Math.${m[1]}`);
    for (const bad of [/\bDate\b/, /\bIntl\b/, /\blocaleCompare\b/, /\btoLocale/, /\*\*/, /\beval\b/, /\bnew Function\b/, /\bcrypto\b/, /\bperformance\b/, /=\s*Math\b(?!\.)/]) {
      assert.ok(!bad.test(code), `${file}: ${bad}`);
    }
  }
});

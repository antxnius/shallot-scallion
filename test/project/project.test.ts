// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Collection, generate, ScallionError } from "../../src/core/index.ts";
import type { Kit, Shape, Terrain, Vec3 } from "../../src/core/index.ts";
import { builtinKit, builtinKits } from "../../src/kits/index.ts";
import { hills, loadProject, MAX_OWN_KITS, MAX_STRUCTURES, placeProject, projectText, readProject, ready, usesHeights, writeProject } from "../../src/project/index.ts";
import type { ProjectProblem } from "../../src/project/index.ts";

const line = (...points: Vec3[]): Shape => ({ type: "line", points });
const fence = { kit: "wattle-fence", shape: line([0, 0, 0], [6, 0, 0]) };
const file = (structures: unknown, more: object = {}): unknown => JSON.parse(JSON.stringify({ format: "scallion-project", structures, ...more }));
const read = (structures: unknown, more?: object) => readProject(file(structures, more), builtinKits);
const own: Kit = { ...builtinKit("wattle-fence")!, id: "my-fence", name: { en: "Mine" } };
const brief = (list: ProjectProblem[]): unknown[] => list.map((p) => [p.kind, p.path, p.leftOut]);

test("a file written by hand needs only the format and structures", () => {
  const { project, problems } = read([fence]);
  assert.deepEqual(problems, []);
  assert.deepEqual([project.name, project.terrain, project.light, project.kits.length], ["", "flat", "day", 0]);
  const [s] = project.structures;
  assert.equal(s.seed, 0);
  assert.deepEqual(Object.keys(s.params), Object.keys(builtinKit("wattle-fence")!.params!));
  const again = JSON.parse(projectText(project, builtinKits)!);
  assert.equal(again.structures[0].kitHash, ready(builtinKit("wattle-fence")!).hash);
  assert.deepEqual(writeProject(readProject(again, builtinKits).project, builtinKits), writeProject(project, builtinKits));
});

test("what is no project throws and says what is missing", () => {
  for (const bad of [null, 3, [], [fence], {}, { structures: [fence] }, { format: "other" }]) {
    assert.throws(() => readProject(bad, builtinKits), (e) => e instanceof ScallionError && /"format": "scallion-project"/.test(e.message));
  }
  assert.deepEqual(brief(read(undefined).problems), [["bad-field", "structures", false]]);
});

test("every structure that is left out is named with the reason", () => {
  const { project, problems, places } = read([
    { kit: "nope", shape: fence.shape, name: "Barn" },
    { kit: "wattle-fence", shape: line([0, 0, 0]) },
    fence,
    { kit: "wattle-fence", shape: { type: "spot", position: [0, 0, 0], size: [1, 1, 1] } },
    { kit: "wattle-fence" },
    { shape: fence.shape },
    null,
    { kit: "constructor", shape: fence.shape },
  ]);
  assert.equal(project.structures.length, 1);
  assert.deepEqual(places, [2]);
  assert.deepEqual(brief(problems), [
    ["unknown-kit", "structures[0].kit", true],
    ["bad-shape", "structures[1].shape", true],
    ["wrong-shape-type", "structures[3].shape.type", true],
    ["bad-shape", "structures[4].shape", true],
    ["bad-structure", "structures[5].kit", true],
    ["bad-structure", "structures[6]", true],
    ["unknown-kit", "structures[7].kit", true],
  ]);
  assert.equal(problems[0].message, 'structure 1 "Barn" (nope) was left out: there is no kit "nope"');
  assert.match(problems[1].message, /^structure 2 \(wattle-fence\) was left out: shape\.points: needs at least 2 entries, got 1$/);
  assert.match(problems[2].message, /needs a shape of type line, not spot/);
});

test("wrong settings are named one by one and the structure stays", () => {
  const { project, problems } = read([
    { kit: "timber-frame-wall", shape: { type: "face", origin: [0, 0, 0], length: 5, height: 2.5 }, params: { bay: 9, infill: "stone", bayy: 1, railSpacing: 1 }, seed: -1, hidden: "yes", colour: "red" },
    { ...fence, params: [1] },
  ]);
  assert.equal(project.structures.length, 2);
  assert.ok(problems.every((p) => !p.leftOut));
  assert.deepEqual(problems.map((p) => p.path), ["structures[0]", "structures[0].params.bay", "structures[0].params.infill", "structures[0].params.bayy", "structures[0].seed", "structures[0].hidden", "structures[1].params"]);
  assert.match(problems[1].message, /^structure 1 \(timber-frame-wall\): bay: must be between .* got 9, using /);
  assert.match(problems[3].message, /did you mean "bay"/);
  assert.match(problems[2].message, /"stone"/);
  assert.equal(project.structures[0].hidden, undefined);
});

test("a kit that has changed since is reported", () => {
  const { project, problems } = read([{ ...fence, kitHash: "00000000" }, { ...fence, kitHash: ready(builtinKit("wattle-fence")!).hash }]);
  assert.equal(project.structures.length, 2);
  assert.deepEqual(brief(problems), [["changed-kit", "structures[0].kitHash", false]]);
});

test("kits in the file are used, but never instead of a given one", () => {
  const thief = { ...own, id: "wattle-fence", params: {} };
  const { project, problems } = read([{ ...fence, kit: "my-fence" }, fence], { kits: [own, thief, own, { id: "__proto__" }] });
  assert.deepEqual(project.kits.map((k) => k.id), ["my-fence"]);
  assert.deepEqual(project.structures.map((s) => s.kit), ["my-fence", "wattle-fence"]);
  assert.deepEqual(brief(problems), [1, 2, 3].map((i) => ["bad-kit", `kits[${i}]`, true]));
  assert.ok(Object.keys(project.structures[1].params).length > 0, "the built-in kit, not the one without parameters");
  const { kits, placements } = placeProject(project, builtinKits);
  const collection = new Collection({ kits });
  for (const p of placements) collection.set(p.id, p.placement);
  assert.equal(collection.update().added.length, 2);
});

test("limits hold", () => {
  const many = read(Array.from({ length: MAX_STRUCTURES + 7 }, () => fence), { kits: Array.from({ length: MAX_OWN_KITS + 2 }, (_, i) => ({ ...own, id: `k${i}` })) });
  assert.deepEqual([many.project.structures.length, many.project.kits.length], [MAX_STRUCTURES, MAX_OWN_KITS]);
  assert.deepEqual(many.problems.map((p) => [p.kind, p.count]), [["too-many-kits", 2], ["too-many-structures", 7]]);
  const noisy = read([{ ...fence, params: Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`p${i}`, 1])), ...Object.fromEntries(Array.from({ length: 20_000 }, (_, i) => [`f${i}`, 1])) }]);
  assert.ok(noisy.problems.length < 100);
  const polluted = readProject(JSON.parse('{"format":"scallion-project","structures":[{"kit":"wattle-fence","shape":{"type":"line","points":[[0,0,0],[6,0,0]]},"params":{"__proto__":{"x":1}},"__proto__":{"hidden":true}}]}'), builtinKits);
  assert.equal(polluted.project.structures[0].hidden, undefined);
  assert.equal(({} as { x?: number }).x, undefined);
});

test("messages carry no control characters from the file", () => {
  const { problems } = read([{ kit: "\u001b[31mred", name: "a\nb\u202e", shape: fence.shape }, { ...fence, params: { "\u001b[2J": 1 } }], { "\u0007": 1 });
  assert.equal(problems.length, 3);
  for (const p of problems) assert.doesNotMatch(p.message + p.path, /[\u0000-\u001f\u007f-\u009f\u202e]/);
});

test("a game loads the file in a few lines and hidden structures stay out", () => {
  const value = file([{ ...fence, name: "Front" }, { ...fence, kit: "nope" }, { ...fence, hidden: true }, { ...fence, kit: "my-fence", seed: 7 }], { kits: [own] });
  const { kits, terrain, placements, problems, project } = loadProject(value, builtinKits);
  const collection = new Collection({ kits, terrain });
  for (const { id, placement } of placements) collection.set(id, placement);
  const { added, failed } = collection.update();
  assert.deepEqual([added.map((a) => a.id), failed.length], [["structure-1", "structure-4"], 0]);
  assert.equal(placements[0].name, "Front");
  assert.equal(problems.length, 1);
  assert.equal(project.structures.filter((s) => s.hidden).length, 1);
  const all = loadProject(value, builtinKits, { hidden: true }).placements;
  assert.deepEqual(all.map((p) => [p.id, p.hidden === true]), [["structure-1", false], ["structure-3", true], ["structure-4", false]]);
});

test("heights are measured from the ground of the game", () => {
  const wall = (x: number, z: number, angle: number, length: number): unknown => ({ kit: "timber-frame-wall", shape: { type: "face", origin: [x, 0, z], angle, length, height: 2.5 } });
  const value = file([wall(0, 4, 0, 6), wall(6, 4, 90, 4), { kit: "gable-roof", shape: { type: "spot", position: [3, 2.5, 2], size: [6.4, 2, 4.4] } }, fence]);
  const slope: Terrain = { height: (x) => x / 10 + 5 };
  const { placements } = loadProject(value, builtinKits, { terrain: slope });
  const y = placements.map(({ placement: { shape: s } }) => (s.type === "face" ? s.origin[1] : s.type === "spot" ? s.position[1] : s.points[1][1]));
  // Both walls and the roof share the lowest ground of the house; the fence follows the slope.
  assert.deepEqual(y, [5, 5, 7.5, 5.6]);
  // Without an own ground it is the one of the editor.
  const onHills = loadProject({ ...(file([fence]) as object), terrain: "hills" }, builtinKits);
  assert.equal(onHills.terrain, hills);
  assert.equal(loadProject(file([fence]), builtinKits).terrain.height(3, 4), 0);
});

test("a ground on which nothing can stand is reported, not thrown", () => {
  const { placements, problems } = loadProject(file([fence, { ...fence, name: "B" }]), builtinKits, { terrain: { height: (_x, z) => (z === 0 ? Number.NaN : 0) } });
  assert.equal(placements.length, 0);
  assert.deepEqual(brief(problems), [["bad-ground", "structures[0]", true], ["bad-ground", "structures[1]", true]]);
  assert.match(problems[1].message, /^structure 2 "B" \(wattle-fence\) was left out/);
});

test("every built-in kit survives the way through file and ground", () => {
  const shapes: Record<string, unknown> = {
    line: { type: "line", points: [[10, 0.2, 10], [18, 0.5, 12]] },
    face: { type: "face", origin: [10, 0, 10], angle: 30, length: 4, height: 2.4 },
    area: { type: "area", points: [[10, 0, 10], [15, 0, 10], [15, 0, 14], [10, 0, 14]] },
    spot: { type: "spot", position: [10, 0, 10], angle: 20, size: [3, 2.4, 3] },
  };
  const { kits, terrain, placements, problems } = loadProject(file(builtinKits.map((k) => ({ kit: k.id, shape: shapes[k.shape] })), { terrain: "hills" }), builtinKits);
  assert.deepEqual(problems, []);
  assert.equal(placements.length, builtinKits.length);
  const collection = new Collection({ kits, terrain });
  for (const { id, placement } of placements) collection.set(id, placement);
  assert.deepEqual(collection.update().failed, []);
  for (const { id, placement: p } of placements) {
    assert.equal(collection.layout(id)!.hash, generate(collection.kit(p.kit)!, p.shape, { seed: p.seed, params: p.params, terrain }).hash);
  }
});

test("the shared code uses nothing that may differ between machines", () => {
  const dir = new URL("../../src/project/", import.meta.url);
  for (const name of readdirSync(dir)) {
    const code = readFileSync(new URL(name, dir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    for (const [, used] of code.matchAll(/\bMath\.(\w+)/g)) assert.ok(["min", "max", "ceil", "floor", "round", "sqrt", "abs"].includes(used), `${name}: Math.${used}`);
    assert.doesNotMatch(code, /\b(Date|Intl|localeCompare|performance|crypto)\b|\*\*/, name);
  }
});

test("only the kits named in the guide use the drawn heights", () => {
  assert.deepEqual(builtinKits.filter(usesHeights).map((k) => k.id).sort(), ["footbridge", "plank-floor"]);
});

test("a saved file is short, and every name in it stays as it is", () => {
  const names = ["Hof [ alt ]", "{ a }  b", 'Tor "Süd" \\ 1', "x\ny", "[ ]"];
  const structures = names.map((name) => ({ kit: "wattle-fence", name, shape: { type: "line", points: [[0, 0, 0], [10.25, 0, 6]] } }));
  const { project } = readProject({ format: "scallion-project", name: "Dorf [ 1 ]", structures }, builtinKits);
  const text = projectText(project, builtinKits)!;
  const again = readProject(JSON.parse(text), builtinKits).project;
  assert.deepEqual(again, project);
  assert.deepEqual(JSON.parse(text), JSON.parse(JSON.stringify(writeProject(project, builtinKits))));
  assert.deepEqual(again.structures.map((s) => s.name), project.structures.map((s) => s.name));
  assert.equal(again.structures[0].name, names[0]);
  assert.match(text, /\[10\.25, 0, 6\]/);
  const farm = readProject(JSON.parse(readFileSync(new URL("../../examples/three/src/farm.scallion", import.meta.url), "utf8")), builtinKits).project;
  assert.ok(projectText(farm, builtinKits)!.length < 0.8 * JSON.stringify(writeProject(farm, builtinKits), null, 1).length);
});

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { main } from "../src/cli/main.ts";
import { builtinKits } from "../src/kits/index.ts";
import { sampleGlb, samples } from "./models/sample.ts";

const dir = mkdtempSync(join(tmpdir(), "scallion-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const example = (name: string): string => fileURLToPath(new URL(`../examples/placements/${name}`, import.meta.url));
const fence = example("fence.json");

function run(...args: string[]): { code: number; out: string; err: string } {
  let out = "";
  let err = "";
  // Without the models that may lie in the repository, so that the result does not depend on them.
  const code = main(args, { out: (t) => (out += `${t}\n`), err: (t) => (err += `${t}\n`) }, null);
  return { code, out, err };
}

function file(name: string, content: unknown): string {
  const path = join(dir, name);
  writeFileSync(path, typeof content === "string" ? content : JSON.stringify(content));
  return path;
}

test("runs as a program and sets the exit code", () => {
  const cli = fileURLToPath(new URL("../src/cli/index.ts", import.meta.url));
  const good = spawnSync(process.execPath, [cli, "list", "--json"], { encoding: "utf8" });
  assert.equal(good.status, 0, good.stderr);
  assert.equal(JSON.parse(good.stdout).length, builtinKits.length);
  assert.equal(spawnSync(process.execPath, [cli, "info", "nope"]).status, 1);
  assert.equal(spawnSync(process.execPath, [cli, "dance"]).status, 2);
});

test("help and version", () => {
  assert.match(run("--help").out, /Usage:/);
  assert.match(run("--version").out, /^\d+\.\d+\.\d+$/m);
  const nothing = run();
  assert.equal(nothing.code, 2);
  assert.match(nothing.err, /no command/);
});

test("list filters and speaks German", () => {
  const { out } = run("list", "--shape", "face", "--lang", "de");
  assert.match(out, /timber-frame-wall\s+face\s+\S+\s+Fachwerkwand/);
  assert.doesNotMatch(out, /dirt-path/);
  assert.equal(run("list", "--shape", "blob").code, 2);
  assert.match(run("list", "--tag", "nothing-has-this").out, /no kits/);
});

test("info shows parameters and suggests kits", () => {
  assert.match(run("info", "post-and-rail-fence").out, /rails \(.*\): 1 to 5/);
  const { code, err } = run("info", "fence");
  assert.equal(code, 1);
  assert.match(err, /did you mean .*wattle-fence/);
});

test("parts lists the library", () => {
  assert.match(run("parts").out, /^post\s/m);
});

test("build writes every format", () => {
  const outs = ["a.glb", "a.obj", "a.json", "a.csv"].map((n) => join(dir, n));
  const { code, out, err } = run("build", fence, ...outs.flatMap((o) => ["--out", o]));
  assert.equal(code, 0, err);
  assert.match(out, /1 structure, \d+ parts/);
  assert.equal(readFileSync(outs[0]).toString("latin1", 0, 4), "glTF");
  assert.match(readFileSync(outs[1], "utf8"), /mtllib a\.mtl/);
  assert.ok(existsSync(join(dir, "a.mtl")));
  const json = JSON.parse(readFileSync(outs[2], "utf8"));
  assert.equal(json.structures[0].placement.kit, "post-and-rail-fence");
  assert.match(readFileSync(outs[3], "utf8"), /^\uFEFFstructure,kind,id/);

  const again = join(dir, "again.json");
  assert.equal(run("build", outs[2], "--out", again).code, 0, "an exported JSON file can be built again");
  assert.equal(JSON.parse(readFileSync(again, "utf8")).structures[0].hash, json.structures[0].hash);
});

test("build never overwrites without --force", () => {
  const path = file("keep.glb", "precious");
  const other = join(dir, "not-written.glb");
  const refused = run("build", fence, "--out", other, "--out", path);
  assert.equal(refused.code, 1);
  assert.match(refused.err, /--force/);
  assert.equal(readFileSync(path, "utf8"), "precious");
  assert.equal(existsSync(other), false);
  file("side.mtl", "precious");
  assert.equal(run("build", fence, "--out", join(dir, "side.obj")).code, 1, "the .mtl beside an .obj counts too");
  assert.equal(run("build", fence, "--out", path, "--force").code, 0);
  assert.notEqual(readFileSync(path, "utf8"), "precious");
});

test("several structures, options and a machine-readable report", () => {
  const path = join(dir, "farm.glb");
  const { code, out } = run("build", example("farm.json"), "--out", path, "--mode", "instanced", "--no-textures", "--json");
  assert.equal(code, 0);
  const report = JSON.parse(out);
  assert.equal(report.structures.length, 4);
  assert.equal(report.files[0].bytes, readFileSync(path).length);
});

test("wrong use is explained and gives exit code 2", () => {
  for (const args of [["build", fence], ["build", fence, "--out", "x.fbx"], ["build", "--out", "x.glb"], ["build", fence, "--out", "x.glb", "--mode", "fast"], ["list", "--force"], ["list", "extra"], ["share", "eat", "x"], ["list", "--wat"], ["build", fence, "--out", "x.glb", "--out", "x.glb"]]) {
    const { code, err } = run(...args);
    assert.equal(code, 2, args.join(" "));
    assert.match(err, /--help/);
  }
});

test("bad files give readable errors and exit code 1", () => {
  const target = join(dir, "never.glb");
  const cases: [string, RegExp][] = [
    [join(dir, "missing.json"), /no such file/],
    [dir, /is a folder/],
    [file("broken.json", "{"), /not valid JSON/],
    [file("nokit.json", { shape: {} }), /"kit" is missing/],
    [file("unknown.json", { kit: "nope", shape: {} }), /unknown kit "nope"/],
    [file("typo.json", { kit: "paving", shape: {}, sede: 1 }), /unknown field "sede"/],
    [file("shape.json", { kit: "paving", shape: { type: "line", points: [[0, 0, 0], [1, 0, 0]] } }), /shape/],
    [file("seed.json", { kit: "dirt-path", seed: -1, shape: { type: "line", points: [[0, 0, 0], [5, 0, 0]] } }), /"seed"/],
    [file("empty.json", []), /no structures/],
  ];
  for (const [path, message] of cases) {
    const { code, err } = run("build", path, "--out", target);
    assert.equal(code, 1, path);
    assert.match(err, message);
  }
  assert.equal(existsSync(target), false);
  assert.match(run("build", fence, "--out", join(dir, "no", "such", "x.glb")).err, /folder does not exist/);
});

test("validate tells kits and placements apart", () => {
  const kit = file("kit.json", { ...builtinKits[0], id: "my-path" });
  assert.match(run("validate", kit).out, /valid kit/);
  assert.match(run("validate", fence).out, /valid placement/);
  const bad = run("validate", file("bad.json", { ...builtinKits[0], shape: "blob" }));
  assert.equal(bad.code, 1);
  assert.match(bad.err, /shape: /);
  const mesh = { id: "m", version: "1.0.0", name: { en: "M" }, shape: "line", parts: { a: { mesh: "nope", size: [1, 1, 1] } }, root: { type: "along", spacing: 1, post: { type: "part", part: "a" } } };
  assert.match(run("validate", file("mesh.json", mesh)).err, /parts\.a\.mesh: .*"nope"/);
  const report = JSON.parse(run("validate", file("mesh2.json", [mesh]), "--json").out);
  assert.equal(report.ok, false);
  assert.equal(report.errors[0].path, "[0].parts.a.mesh");
});

test("own kits can be loaded", () => {
  const kits = file("kits.json", [{ ...builtinKits[0], id: "my-path", name: { en: "Mine\u001b[31m" } }]);
  const { out } = run("list", "--kits", kits);
  assert.match(out, /my-path .*Mine\[31m/, "control characters are removed");
  const placement = file("mine.json", { kit: "my-path", shape: { type: "line", points: [[0, 0, 0], [9, 0, 0]] } });
  assert.equal(run("build", placement, "--out", join(dir, "mine.glb")).code, 1);
  assert.equal(run("build", placement, "--out", join(dir, "mine.glb"), "--kits", kits).code, 0);
});

test("share codes work both ways", () => {
  const code = run("share", "encode", fence).out.trim();
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  const placement = JSON.parse(run("share", "decode", code).out);
  assert.equal(placement.kit, "post-and-rail-fence");
  assert.equal(run("build", code, "--out", join(dir, "shared.glb")).code, 0);
  const saved = join(dir, "decoded.json");
  assert.equal(run("share", "decode", code, "--out", saved).code, 0);
  assert.equal(run("share", "encode", saved).out.trim(), code);
  assert.equal(run("share", "decode", `${code.slice(0, -4)}AAAA`).code, 1);
  assert.equal(run("share", "encode", example("farm.json")).code, 1);
});

test("--strict fails on warnings", () => {
  const tight = file("tight.json", { kit: "post-and-rail-fence", shape: { type: "line", points: [[0, 0, 0], [0.05, 0, 0]] } });
  const target = join(dir, "strict.glb");
  const relaxed = run("build", tight, "--out", join(dir, "relaxed.glb"));
  assert.equal(relaxed.code, 0);
  assert.match(relaxed.err, /warning:/);
  assert.equal(run("build", tight, "--out", target, "--strict").code, 1);
  assert.equal(existsSync(target), false);
});

const wagons = { id: "wagons", version: "1.0.0", name: { en: "Wagons" }, shape: "line", parts: { a: { mesh: "wagon", size: [3, 1.5, 1.6] } }, root: { type: "along", spacing: 4, post: { type: "part", part: "a" } } };

test("models made in Blender are used if they are there", () => {
  const models = join(dir, "own.glb");
  writeFileSync(models, sampleGlb(samples));
  const kit = file("wagons.json", wagons);
  const row = file("row.json", { kit: "wagons", shape: { type: "line", points: [[0, 0, 0], [12, 0, 0]] } });
  assert.match(run("validate", kit).err, /no mesh "wagon".*--models/);
  assert.equal(run("validate", kit, "--models", models).code, 0);
  assert.match(run("build", row, "--kits", kit, "--out", join(dir, "w.glb")).err, /no mesh "wagon"/);
  const target = join(dir, "wagons.obj");
  const { code, out, err } = run("build", row, "--kits", kit, "--models", models, "--out", target, "--out", join(dir, "w.csv"));
  assert.equal(code, 0, err);
  assert.match(out, /wagons\.png/);
  assert.match(readFileSync(join(dir, "wagons.mtl"), "utf8"), /map_Kd wagons\.png/);
  assert.ok(existsSync(join(dir, "wagons.png")));
  // The picture is not written over anything either.
  rmSync(target);
  rmSync(join(dir, "wagons.mtl"));
  assert.match(run("build", row, "--kits", kit, "--models", models, "--out", target).err, /already exists.*wagons\.png/);
  assert.equal(existsSync(target), false);

  const bytes = (look: string): Buffer => {
    const path = join(dir, `${look}.glb`);
    assert.equal(run("build", fence, "--models", models, "--look", look, "--out", path).code, 0);
    return readFileSync(path);
  };
  assert.ok(bytes("game").includes('"sheet"'));
  assert.ok(run("build", fence, "--out", join(dir, "before.glb")).code === 0 && bytes("plain").equals(readFileSync(join(dir, "before.glb"))), "plain is as before");
  assert.match(run("parts", "--models", models).out, /wagon\s+goods\s+3 x 1.5 x 1.6\s+sheet\s+1\s+wagon/);
  assert.equal(JSON.parse(run("parts", "--json", "--models", models).out).at(-1).mesh, "nettle");
});

test("damaged models stop the command only if they were asked for", () => {
  const broken = file("broken.glb", "glTF");
  assert.match(run("build", fence, "--models", broken, "--out", join(dir, "x.glb")).err, /cannot use the models in/);
  assert.match(run("build", fence, "--models", join(dir, "none.glb"), "--out", join(dir, "x.glb")).err, /no such file/);
  assert.match(run("build", fence, "--look", "game", "--out", join(dir, "x.glb")).err, /no models/);
  assert.equal(existsSync(join(dir, "x.glb")), false);
  let err = "";
  assert.equal(main(["build", fence, "--out", join(dir, "x.glb")], { out: () => {}, err: (t) => (err += t) }, pathToFileURL(broken)), 0);
  assert.match(err, /plain meshes are used instead/);
});

// A small form of a farm that was built with the command line: four walls, a roof, a path, a fence and a meadow.
const wall = (origin: number[], angle: number, length: number, openings: object[] = []): object => ({ kit: "timber-frame-wall", shape: { type: "face", origin, angle, length, height: 2.5, openings } });
const farm = (): { format: string; structures: any[] } => ({
  format: "scallion-project",
  structures: [
    { name: "Front", ...wall([-3.5, 0, 0.4], 0, 7, [{ x: 1.2, y: 0.95, width: 0.9, height: 0.9, kind: "window" }, { x: 3, y: 0, width: 1, height: 2, kind: "door" }]), params: { doors: "closed" }, seed: 1 },
    { name: "Right", ...wall([3.4, 0, 0.3], 90, 4.6) },
    { name: "Back", ...wall([3.5, 0, -4.4], 180, 7) },
    { name: "Left", ...wall([-3.4, 0, -4.3], 270, 4.6) },
    { name: "Roof", kit: "gable-roof", shape: { type: "spot", position: [0, 2.5, -2], angle: 0, size: [6.8, 3, 4.8] }, params: { covering: "thatch", wallThickness: 0.2 } },
    { name: "Path", kit: "dirt-path", shape: { type: "line", points: [[0, 0, 0.55], [0.3, 0, 4], [0, 0, 8]], smooth: true }, params: { width: 1.4 } },
    { name: "Fence", kit: "wattle-fence", shape: { type: "line", points: [[-5, 0, 6], [5, 0, 6]], openings: [{ at: 5.2, width: 1.8, kind: "gate" }] } },
    { name: "Grass", kit: "meadow", shape: { type: "area", points: [[-6, 0, 8], [6, 0, 8], [6, 0, -6], [-6, 0, -6]] }, params: { grass: 0, flowers: 0, bushes: 0 } },
  ],
});

test("a project is built without a complaint, with its own kits", () => {
  const good = file("farm.scallion", farm());
  const checked = run("validate", good, "--strict");
  assert.deepEqual([checked.code, checked.err], [0, ""]);
  assert.match(checked.out, /valid project/);
  const own = farm() as ReturnType<typeof farm> & { kits?: object[] };
  own.kits = [{ ...builtinKits.find((k) => k.id === "wattle-fence")!, id: "my-fence", name: { en: "Mine" } }];
  own.structures[6].kit = "my-fence";
  const path = file("own.scallion", own);
  const target = join(dir, "own.json");
  const { code, err } = run("build", path, "--out", target, "--strict");
  assert.deepEqual([code, err], [0, ""]);
  assert.equal(JSON.parse(readFileSync(target, "utf8")).structures[6].placement.kit, "my-fence");
  // The same kit given once more is no fault.
  assert.equal(run("build", path, "--out", target, "--strict", "--force", "--kits", file("my-fence.json", own.kits)).code, 0);
});

test("every wrong setting is named with the number and name of its structure", () => {
  const bad = farm();
  bad.structures[0].params = { bay: 9, infill: "stone", bayy: 1 };
  const expected = [/structure 1 "Front" \(timber-frame-wall\): .*bay: must be between .* got 9, using /, /structure 1 "Front" .*infill: .*"stone"/, /structure 1 "Front" .*bayy: .*did you mean "bay"/];
  // As a project, as a list with the field "structures" and as a plain list.
  for (const [name, content] of [["p.scallion", bad], ["p.json", { structures: bad.structures }], ["p2.json", bad.structures]] as const) {
    const path = file(name, content);
    const target = join(dir, `${name}.csv`);
    const checked = run("validate", path);
    assert.equal(checked.code, 1, name);
    const report = JSON.parse(run("validate", path, "--json").out);
    assert.equal(report.ok, false);
    assert.deepEqual(report.errors.map((e: any) => [e.structure, e.name, e.kit, e.path.split(".").at(-1)]), ["bay", "infill", "bayy"].map((p) => [1, "Front", "timber-frame-wall", p]));
    const strict = run("build", path, "--out", target, "--strict");
    assert.equal(strict.code, 1);
    assert.match(strict.err, /3 warnings and --strict/);
    const json = run("build", path, "--out", target, "--strict", "--json");
    assert.deepEqual([json.code, JSON.parse(json.out).ok, JSON.parse(json.out).warnings.length], [1, false, 3]);
    assert.equal(existsSync(target), false);
    const built = run("build", path, "--out", target);
    assert.equal(built.code, 0);
    for (const text of [checked.err, strict.err, built.err]) for (const e of expected) assert.match(text, e);
  }
});

test("everything that cannot be built is named at once", () => {
  const bad = farm();
  bad.structures[1].shape.length = -2;
  bad.structures[5].kit = "dirt-pth";
  for (const [name, content] of [["q.scallion", bad], ["q.json", bad.structures]] as const) {
    const path = file(name, content);
    for (const { code, err } of [run("validate", path), run("build", path, "--out", join(dir, "q.glb"))]) {
      assert.equal(code, 1);
      assert.match(err, /structure 2 "Right" \(timber-frame-wall\): .*length: must be between/);
      assert.match(err, /structure 6 "Path" \(dirt-pth\): unknown kit "dirt-pth", did you mean dirt-path\?/);
    }
    assert.deepEqual(JSON.parse(run("build", path, "--out", join(dir, "q.glb"), "--json").out).errors.map((e: any) => e.structure), [2, 6]);
  }
  assert.equal(existsSync(join(dir, "q.glb")), false);
});

test("validate shows what the finished structures complain about", () => {
  const late = farm();
  late.structures[0].shape.openings[1].x = 6.5;
  const path = file("late.scallion", late);
  const { code, err } = run("validate", path);
  assert.equal(code, 0);
  assert.match(err, /warning: structure 1 "Front" \(timber-frame-wall\): openings\[1\] \(door\) reaches 0.5 m beyond the end/);
  assert.equal(run("validate", path, "--strict").code, 1);
  const [warning] = JSON.parse(run("validate", path, "--json").out).warnings;
  assert.deepEqual([warning.code, warning.structure, warning.name], ["opening-cut", 1, "Front"]);
});

test("hidden structures stay out, hills become flat and both are said", () => {
  const value = farm();
  value.structures[2].hidden = true;
  // What is wrong with something hidden stops nothing.
  value.structures[3] = { ...value.structures[3], kit: "nope", hidden: true };
  const path = file("hidden.scallion", { ...value, terrain: "hills" });
  const target = join(dir, "hidden.json");
  const { code, err, out } = run("build", path, "--out", target);
  assert.equal(code, 0, err);
  assert.match(out, /^6 structures/);
  assert.match(err, /note: 1 structure is hidden .*structure 3 "Back"/);
  assert.match(err, /note: .*hills.*flat ground/);
  const flat = join(dir, "flat.json");
  run("build", file("flat.scallion", farm()), "--out", flat);
  const hashes = (p: string): string[] => JSON.parse(readFileSync(p, "utf8")).structures.map((s: any) => s.hash);
  const all = hashes(flat);
  assert.deepEqual(hashes(target), [0, 1, 4, 5, 6, 7].map((i) => all[i]));
  // The numbers stay those of the file.
  const legend = JSON.parse(run("validate", path, "--json").out).structures;
  assert.deepEqual(legend.map((s: any) => s.number), [1, 2, 5, 6, 7, 8]);
});

test("a list without the format is built, and how to open it in the program is said", () => {
  const { structures } = farm();
  for (const [name, content, advice] of [["l1.json", structures, /\{ "format": "scallion-project", "structures": \[ \.\.\. \] \} around it/], ["l2.json", { structures }, /Add "format": "scallion-project"/], ["l3.json", { format: "scallion", structures }, /Change it to "format"/]] as const) {
    const path = file(name, content);
    for (const { code, err } of [run("validate", path), run("build", path, "--out", join(dir, `${name}.csv`), "--strict")]) {
      assert.equal(code, 0, err);
      assert.match(err, advice);
    }
  }
  for (const source of [fence, run("share", "encode", fence).out.trim()]) assert.equal(run("validate", source).err, "");
});

test("a picture comes with a legend", () => {
  const path = file("pic.scallion", farm());
  const target = join(dir, "pic.png");
  const { code, out, err } = run("build", path, "--out", target);
  assert.equal(code, 0, err);
  const size = (p: string): number[] => { const b = readFileSync(p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  assert.deepEqual(size(target), [1232, 924]);
  assert.match(out, /^5\s+Roof\s+gable-roof\s+\d/m);
  const one = join(dir, "one.png");
  const report = JSON.parse(run("build", path, "--out", one, "--view", "top", "--focus", "5", "--size", "320x200", "--json").out);
  assert.deepEqual(size(one), [320, 200]);
  assert.deepEqual([report.ok, report.structures.length, report.structures[6].name, report.structures[6].kit], [true, 8, "Fence", "wattle-fence"]);
  const { min, max } = report.structures[6].extent;
  assert.ok(min[0] < -4.9 && min[0] > -5.5 && max[0] > 4.9 && max[0] < 5.5);

  for (const args of [["--view", "up"], ["--focus", "0"], ["--size", "10x10"], ["--size", "big"], ["--ground", "low"]]) assert.equal(run("build", path, "--out", join(dir, "no.png"), ...args).code, 2, args.join(" "));
  assert.equal(run("build", path, "--out", join(dir, "no.glb"), "--view", "top").code, 2);
  assert.match(run("build", path, "--out", join(dir, "no.png"), "--focus", "99").err, /no structure number 99/);
  assert.match(run("build", path, "--out", join(dir, "same.obj"), "--out", join(dir, "same.png")).err, /texture/);
  assert.equal(existsSync(join(dir, "no.png")), false);
});

test("what hangs in the air is a hint and no fault", () => {
  const value = farm();
  value.structures[4].shape.position[1] = 6;
  const path = file("air.scallion", value);
  const { code, err } = run("build", path, "--out", join(dir, "air.csv"), "--strict");
  assert.equal(code, 0);
  assert.match(err, /note: structure 5 "Roof" \(gable-roof\) hangs [\d.]+ m above the ground/);
  const high = file("high.json", { kit: "wood-pile", shape: { type: "spot", position: [0, 12, 0], size: [2, 1, 0.6] } });
  assert.match(run("validate", high).err, /hangs 1\d.* m above/);
  assert.equal(run("validate", high, "--ground", "12").err, "");
});

test("the examples in the help can be built", () => {
  const { out } = run("--help");
  const block = out.slice(out.indexOf("One structure for each"), out.indexOf("Openings are measured"));
  const found = block.split(/^ {2}(?:line|face|area|spot) {2,}/m).slice(1).map((t) => JSON.parse(t));
  assert.deepEqual(found.map((s) => s.shape.type), ["line", "face", "area", "spot"]);
  const { code, err } = run("build", file("help.scallion", { format: "scallion-project", structures: found }), "--out", join(dir, "help.csv"), "--strict");
  assert.deepEqual([code, err], [0, ""]);
  for (const option of ["--view", "--focus", "--size", "--ground", "--strict", '"at"', '"x"']) assert.ok(out.includes(option), option);
  assert.ok(out.split("\n").every((l) => l.length <= 112), "fits into a terminal");
});

test("every kind of input stands on the same ground", () => {
  const line = { kit: "wattle-fence", shape: { type: "line", points: [[0, 1, 0], [6, 1, 0]] } };
  const floor = { kit: "plank-floor", shape: { type: "area", points: [[0, 1, 2], [4, 1, 2], [4, 1, 6], [0, 1, 6]] } };
  const hashes = (source: string, name: string): string[] => {
    const target = join(dir, `ground-of-${name}.json`);
    const { code, err } = run("build", source, "--out", target, "--strict");
    assert.equal(code, 0, err);
    return JSON.parse(readFileSync(target, "utf8")).structures.map((s: any) => s.hash);
  };
  const project = hashes(file("ground.scallion", { format: "scallion-project", structures: [line, floor] }), "project");
  assert.deepEqual(hashes(file("ground-list.json", [line, floor]), "list"), project);
  assert.deepEqual(hashes(file("ground-one.json", line), "one"), [project[0]]);
  const one = file("ground-one.scallion", { format: "scallion-project", structures: [line] });
  const code = run("share", "encode", one).out.trim();
  assert.deepEqual(hashes(code, "code"), [project[0]]);
  assert.equal(run("validate", code).err, "");
});

test("no output replaces a file that is read, not even with --force", () => {
  const source = file("Input.json", { format: "scallion-project", structures: [JSON.parse(readFileSync(fence, "utf8"))] });
  const kits = file("input-kits.json", [{ ...builtinKits[0], id: "my-path" }]);
  const models = join(dir, "input-models.glb");
  writeFileSync(models, sampleGlb(samples));
  const hard = join(dir, "hard.json");
  linkSync(source, hard);
  mkdirSync(join(dir, "sub"));
  const others = [`${dir}/sub/../Input.json`, hard, relative(process.cwd(), source), ...(process.platform === "win32" ? [source.toUpperCase()] : [])];
  const before = [source, kits, models].map((p) => readFileSync(p));
  const cases = [
    ...[source, ...others].map((out) => ["build", source, "--out", join(dir, "fine.glb"), "--out", out]),
    ["build", source, "--kits", kits, "--out", kits],
    ["build", source, "--models", models, "--out", models],
    ["share", "encode", source, "--out", source],
    ["share", "encode", source, "--kits", kits, "--out", kits],
  ];
  for (const args of cases) {
    for (const more of [[], ["--force"]]) {
      const { code, err } = run(...args, ...more);
      assert.equal(code, 2, args.join(" "));
      assert.match(err, /is read by this command/);
    }
  }
  assert.deepEqual([source, kits, models].map((p) => readFileSync(p)), before);
  assert.equal(existsSync(join(dir, "fine.glb")), false);
  // The material beside an .obj is an output too.
  const odd = file("odd.mtl", readFileSync(source, "utf8"));
  assert.equal(run("build", odd, "--out", join(dir, "odd.obj"), "--force").code, 2);
});

test("validate looks at the meshes of a kit that replaces a built-in one", () => {
  const own = structuredClone(builtinKits.find((k) => k.id === "wattle-fence")!) as any;
  for (const part of Object.values<any>(own.parts)) part.mesh = "nope-mesh";
  const kits = file("replaced.json", own);
  const source = file("replaced.scallion", { format: "scallion-project", structures: [{ kit: "wattle-fence", shape: { type: "line", points: [[0, 0, 0], [6, 0, 0]] } }] });
  const { code, err } = run("validate", source, "--kits", kits);
  assert.equal(code, 1);
  assert.match(err, /no mesh "nope-mesh"/);
  assert.equal(run("validate", source).code, 0);
});

test("the example farm is a project that the program can open", () => {
  const { code, out, err } = run("validate", example("farm.json"), "--strict");
  assert.deepEqual([code, err], [0, ""]);
  assert.match(out, /valid project/);
});

test("--no-labels is for pictures only", () => {
  const path = file("clean.scallion", farm());
  const [a, b] = [join(dir, "labels.png"), join(dir, "clean.png")];
  assert.equal(run("build", path, "--out", a, "--size", "400x300").code, 0);
  assert.equal(run("build", path, "--out", b, "--size", "400x300", "--no-labels").code, 0);
  assert.ok(!readFileSync(a).equals(readFileSync(b)));
  assert.equal(run("build", path, "--out", join(dir, "clean.glb"), "--no-labels").code, 2);
});

test("the package offers every part that exists", () => {
  const root = new URL("../", import.meta.url);
  const { exports } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
  assert.ok(exports["./project"] && exports["./preview"]);
  for (const [name, target] of Object.entries<any>(exports)) {
    if (typeof target === "string") continue;
    assert.ok(existsSync(new URL(target.default.replace("./dist/", "src/").replace(/\.js$/, ".ts"), root)), name);
    assert.equal(target.types, target.default.replace(/\.js$/, ".d.ts"));
  }
});

test("a list of roads joins, even if some of them bring junctions along", () => {
  const road = (...points: [number, number][]): object => ({ kit: "town-road", shape: { type: "line", points: points.map(([x, z]) => [x, 0, z]), bends: points.map(() => 0) } });
  const out = join(dir, "roads.json");
  const build = (list: object[]): { layout: { warnings: unknown[] }; placement: { shape: { joins?: { arms?: unknown[] }[] } } }[] => {
    assert.equal(run("build", file("roads-in.json", list), "--out", out, "--force").code, 0);
    return JSON.parse(readFileSync(out, "utf8")).structures;
  };
  const arms = (list: ReturnType<typeof build>): number[] => list.flatMap((s) => (s.placement.shape.joins ?? []).flatMap((j) => (j.arms ? [j.arms.length] : [])));
  const two = build([road([-40, 0], [40, 0]), road([0, 0], [0, 40])]);
  assert.deepEqual(arms(two), [3]);
  assert.deepEqual(arms(build([...two.map((s) => s.placement), road([20, 0], [20, -40])])), [3, 3]);
  // One alone keeps them, as its neighbours are only missing here.
  assert.deepEqual(arms(build([two[0].placement])), [3]);
});

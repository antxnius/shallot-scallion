// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

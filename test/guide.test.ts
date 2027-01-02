// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The guide for AI agents and "scallion setup". Agents copy the examples, so all of them have to work.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Mesh, PerspectiveCamera, Raycaster, Vector3 } from "three";
import { main } from "../src/cli/main.ts";
import { withBlock, withoutBlock } from "../src/cli/setup.ts";
import { createPlacement } from "../src/core/index.ts";
import type { Collider, Shape } from "../src/core/index.ts";
import { builtinKit } from "../src/kits/index.ts";
import { kitList, split } from "./guide-kits.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const guide = join(root, "skills", "scallion");
const pages = ["SKILL.md", ...readdirSync(join(guide, "references")).map((f) => `references/${f}`)];
const textOf = (page: string): string => readFileSync(join(guide, page), "utf8");
const blocksOf = (text: string, language: string): string[] => [...text.matchAll(new RegExp(`\`\`\`${language}\\n([\\s\\S]*?)\`\`\``, "g"))].map((m) => m[1]);

const dir = mkdtempSync(join(tmpdir(), "scallion-guide-"));
after(() => rmSync(dir, { recursive: true, force: true }));

function run(...args: string[]): { code: number; out: string; err: string } {
  let out = "";
  let err = "";
  const code = main(args, { out: (t) => (out += `${t}\n`), err: (t) => (err += `${t}\n`) }, null);
  return { code, out, err };
}

test("every example of the guide is built without a warning or a hint", () => {
  const examples = pages.flatMap((page) => blocksOf(textOf(page), "json").map((text) => ({ page, data: JSON.parse(text) })));
  assert.equal(examples.length, 6);
  const shapes = new Set<string>();
  for (const [i, { page, data }] of examples.entries()) {
    const project = data.structures ? data : { format: "scallion-project", structures: [data] };
    for (const s of project.structures) shapes.add(s.shape.type);
    const file = join(dir, `${i}.scallion`);
    writeFileSync(file, JSON.stringify(project));
    const { code, err } = run("build", file, "--strict", "--out", join(dir, `${i}.glb`));
    assert.deepEqual([code, err], [0, ""], `${page}: ${data.name}`);
  }
  assert.deepEqual([...shapes].sort(), ["area", "face", "line", "spot"]);
});

test("the house of the guide follows its own table", () => {
  const house = blocksOf(textOf("references/house.md"), "json").map((t) => JSON.parse(t)).find((p) => p.name === "House");
  const [W, D, H] = [8, 5, 2.4];
  const walls = house.structures.filter((s: any) => s.shape.type === "face").map(({ shape: s }: any) => [...s.origin, s.angle, s.length, s.height]);
  assert.deepEqual(walls, [[0, 0, D, 0, W, H], [W, 0, D, 90, D, H], [W, 0, 0, 180, W, H], [0, 0, 0, 270, D, H]]);
  const roof = house.structures.find((s: any) => s.shape.type === "spot").shape;
  assert.deepEqual([roof.position, [roof.size[0], roof.size[2]]], [[W / 2, H, D / 2], [W, D]]);
});

test("the guide is short, and its links and commands exist", () => {
  // Every reader pays for it, so only what nearly every job needs stands here. Without head and list.
  assert.ok(split(textOf("SKILL.md"))[0].replace(/^---[\s\S]*?\n---\n/, "").length <= 4100);
  assert.match(textOf("SKILL.md"), /^---\nname: scallion\ndescription: .{50,1024}\n---\n/);
  const help = run("--help").out;
  for (const page of pages) {
    const text = textOf(page);
    for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) if (!/^(https:|#)/.test(link)) assert.ok(existsSync(join(guide, dirname(page), link)), `${page}: ${link}`);
    for (const [, command] of text.matchAll(/`(?:(?:npx|bunx) --no-install )?scallion ([a-z]+)/g)) assert.ok(help.includes(`scallion ${command} `), `${page}: ${command}`);
    for (const [option] of text.matchAll(/--[a-z]+(?:-[a-z]+)*/g)) if (option !== "--no-install") assert.ok(help.includes(option), `${page}: ${option}`);
  }
});

test("the list of kits in the guide is the one of the kits", () => {
  assert.equal(split(textOf("SKILL.md"))[1], kitList(), "run: node test/guide-kits.ts");
});

test("the guide keeps what protects people", () => {
  const text = textOf("SKILL.md");
  for (const sentence of [/Always with `--no-install`/, /a foreign package of the same name may be downloaded/, /read it again first and change only what was asked/, /that deletes their work/, /It does not see wrong\s+places/, /`gate` \(stays shut in the\s+game, nobody gets through\)/, /scallion build yard/, /scallion info <kit>/]) assert.match(text, sentence);
  for (const text of [textOf("SKILL.md"), withBlock("")]) for (const [before] of text.matchAll(/.{0,18}\bscallion (?:build|info|list|validate)\b/g)) assert.match(before, /npx --no-install scallion/);
});

test("a house from the short rule in the guide, other than its example, stands right", () => {
  const rule = textOf("SKILL.md").replace(/\s+/g, " ");
  const walls = [...rule.matchAll(/(front|right|back|left) `\[([^\]]+)\]` (?:angle )?(\d+) (?:length )?([WD])/g)].map(([, , at, angle, length]) => ({ at, angle: Number(angle), length }));
  const roof = /`gable-roof` at `\[([^\]]+)\]`, angle 0, `size` `\[W,R,D\]`/.exec(rule)![1];
  const size: Record<string, number> = { W: 7, D: 5.5, H: 2.6, X: 4, Z: -3 };
  const place = (text: string): number[] => text.split(",").map((term) => term.split("+").reduce((sum, part) => sum + (part === "0" ? 0 : part.split("/").map((p) => size[p] ?? Number(p)).reduce((a, b) => a / b)), 0));
  assert.equal(walls.length, 4);
  // Every wall starts where the last one ended.
  const turn = [[1, 0], [0, -1], [-1, 0], [0, 1]];
  walls.forEach(({ at, angle, length }, i) => {
    const [x, , z] = place(at);
    const [dx, dz] = turn[angle / 90];
    const [nx, , nz] = place(walls[(i + 1) % 4].at);
    assert.deepEqual([x + dx * size[length], z + dz * size[length]], [nx, nz]);
  });
  assert.deepEqual(place(roof), [7.5, 2.6, -0.25]);
  const [, low, high] = /R = ridge above the walls, ([\d.]+) to ([\d.]+) of the shorter side/.exec(rule)!;
  const [, framed, stone] = /`wallThickness` ([\d.]+), over `stone-wall` ([\d.]+)/.exec(rule)!;
  assert.equal(Number(stone), (builtinKit("stone-wall")!.params!.thickness as { default: number }).default);
  const houses = [["timber-frame-wall", framed, low], ["timber-frame-wall", framed, high], ["stone-wall", stone, high]].map(([kit, wallThickness, share]) => [
    ...walls.map(({ at, angle, length }) => ({ kit, shape: { type: "face", origin: place(at), angle, length: size[length], height: size.H } })),
    { kit: "gable-roof", params: { wallThickness: Number(wallThickness) }, shape: { type: "spot", position: place(roof), angle: 0, size: [size.W, Number(share) * size.D, size.D] } },
  ]);
  houses.forEach((structures, i) => {
    const file = join(dir, `rule${i}.scallion`);
    writeFileSync(file, JSON.stringify({ format: "scallion-project", structures }));
    const { code, err } = run("build", file, "--strict", "--out", join(dir, `rule${i}.glb`));
    assert.deepEqual([code, err], [0, ""]);
  });
});

/** The code of three.md by the file names in the first lines. */
const threeFiles = (): Map<string, string> => new Map(blocksOf(textOf("references/three.md"), "ts").map((text) => [/^\/\/ (\w+\.ts)\n/.exec(text)![1], text]));

test("the code of the guide fits Scallion, Shallot and three.js", () => {
  // In dist, which git ignores: only inside of the project does the compiler find the engines.
  mkdirSync(join(root, "dist"), { recursive: true });
  const folder = mkdtempSync(join(root, "dist", "guide-"));
  try {
    const blocks = blocksOf(textOf("references/shallot.md"), "ts");
    assert.equal(blocks.length, 2);
    blocks.forEach((text, i) => writeFileSync(join(folder, `block${i}.ts`), text));
    const three = threeFiles();
    assert.deepEqual([...three.keys()], ["ground.ts", "structures.ts", "game.ts", "build.ts", "pick.ts", "walk.ts", "player.ts", "model.ts"]);
    const [page] = blocksOf(textOf("references/three.md"), "html");
    assert.ok(three.has(/src="\.\/(\w+\.ts)"/.exec(page)![1]));
    for (const [name, text] of three) writeFileSync(join(folder, name), text);
    const source = (path: string): string[] => [join(root, "src", path).replaceAll("\\", "/")];
    const paths = { "@antxnius/scallion": source("index.ts"), "@antxnius/scallion/shallot": source("adapters/shallot.ts"), "@antxnius/scallion/three": source("adapters/three.ts"), "@antxnius/scallion/*": source("*/index.ts") };
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify({ extends: "../../tsconfig.json", compilerOptions: { noUnusedLocals: false, paths }, include: ["*.ts"], exclude: [] }));
    const { stdout } = spawnSync(process.execPath, [join(root, "node_modules", "typescript", "bin", "tsc"), "-p", folder], { encoding: "utf8" });
    // Shallot ships its source, which needs types of Bun that are not installed here.
    const errors = stdout.split("\n").filter((l) => /\berror TS\d+/.test(l) && !l.startsWith("node_modules/@dylanebert/"));
    assert.deepEqual(errors, []);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("the code for three.js loads, builds, picks, collides and cleans up", async (t) => {
  mkdirSync(join(root, "dist"), { recursive: true });
  const folder = mkdtempSync(join(root, "dist", "guide-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  // Node knows neither "?url" nor the names of the package before it is built; the rest stays as it is.
  const names: Record<string, string> = { "": "index.ts", "/three": "adapters/three.ts" };
  const files: Record<string, string> = { modelsUrl: join(root, "models", "models.glb"), yardUrl: join(folder, "yard.scallion") };
  for (const [name, text] of threeFiles()) {
    const code = text
      .replace(/import (\w+) from "[^"]+\?url";/g, (_, id: string) => `const ${id} = ${JSON.stringify(files[id])};`)
      .replace(/"@antxnius\/scallion(\/\w+)?"/g, (_, path = "") => JSON.stringify(pathToFileURL(join(root, "src", names[path] ?? `${path}/index.ts`)).href));
    writeFileSync(join(folder, name), code);
  }
  writeFileSync(files.yardUrl, blocksOf(textOf("references/house.md"), "json").find((b) => JSON.parse(b).name === "House")!);
  t.mock.method(globalThis, "fetch", async (path: string) => new Response(readFileSync(path)));
  const listeners: Record<string, (e: object) => void> = {};
  t.after(() => delete (globalThis as any).addEventListener);
  (globalThis as any).addEventListener = (type: string, f: (e: object) => void) => (listeners[type] = f);
  const load = (name: string): Promise<any> => import(pathToFileURL(join(folder, name)).href);
  const [{ groundMesh, ground }, { collection, structures, sync, views }, { setFence, setWall, setGate, remove, clear }, { pick }, { solids, keepOut, walk: move }, { player, play: playStep, refresh }] = await Promise.all(["ground.ts", "structures.ts", "build.ts", "pick.ts", "walk.ts", "player.ts"].map(load));

  assert.equal(views.size, 6);
  assert.equal(structures.children.length, 6);
  const sheet = groundMesh(20, 1) as Mesh;
  const [heights, normals] = [sheet.geometry.getAttribute("position"), sheet.geometry.getAttribute("normal")];
  for (let i = 0; i < heights.count; i++) assert.ok(Math.abs(heights.getY(i) - ground.height(heights.getX(i), heights.getZ(i))) < 1e-6 && normals.getY(i) > 0.9);

  // Against the front wall from outside, beside the door and through it, into a corner from inside.
  const boxes = solids(collection);
  const walk = (x: number, z: number, dx: number, dz: number): Vector3 => {
    const feet = new Vector3(x, 0, z);
    for (let i = 0; i < 100; i++) {
      feet.add(new Vector3(dx, -0.05, dz));
      keepOut(feet, boxes);
      feet.y = Math.max(feet.y, 0);
    }
    return feet;
  };
  const near = (a: Vector3, b: [number, number, number]): void => assert.ok(a.distanceTo(new Vector3(...b)) < 0.03, `${a.toArray()} instead of ${b}`);
  near(walk(6, 8, 0, -0.1), [6, 0, 5.39]);
  const inside = walk(2, 8, 0, -0.1);
  assert.ok(inside.z > 0.3 && inside.z < 0.5 && inside.y === 0, `${inside.toArray()}`);
  const corner = walk(4, 2.5, 0.1, -0.1);
  assert.ok(corner.x > 7.4 && corner.x < 7.7 && corner.z > 0.3 && corner.z < 0.6, `${corner.toArray()}`);
  // On top of a turned box, and out of its middle.
  const s = Math.SQRT1_2;
  const box = { center: [0, 0.5, 0], half: [2, 0.5, 1], rotation: [0, s, 0, s], walkable: true, node: 0 };
  const top = new Vector3(0.9, 0.9, 1.9);
  keepOut(top, [box]);
  near(top, [0.9, 1, 1.9]);
  const beside = new Vector3(0.8, 0, 0);
  keepOut(beside, [box]);
  near(beside, [1.3, 0, 0]);

  setFence("own", [0, 0, 10], [4, 0, 10]);
  const view = views.get("own");
  const parts = [...view.object.children];
  setFence("own", [0, 0, 10], [4.05, 0, 10]);
  assert.equal(views.get("own"), view);
  assert.ok(parts.some((p) => view.object.children.includes(p)), "buffers are kept");
  const found = pick(new Raycaster(new Vector3(2, 0.6, 14), new Vector3(0, 0, -1)));
  assert.equal(found.id, "own");
  assert.ok(Math.abs(found.point.z - 10) < 0.2);
  assert.ok(solids(collection).length > boxes.length);
  remove("own");

  // Over low things to stand on: the floor in a doorway, a road of logs and a footbridge.
  const boxesOf = (kit: string, shape: Shape): Collider[] => {
    collection.set("test", createPlacement(builtinKit(kit)!, shape));
    sync();
    const found = solids(collection);
    remove("test");
    return found;
  };
  const line: Shape = { type: "line", points: [[30, 0, 5], [30, 0, -3]] };
  const ways: [Collider[], number, number][] = [
    [boxesOf("plank-floor", { type: "area", points: [[0, 0, 0], [8, 0, 0], [8, 0, 5], [0, 0, 5]] }), 2, 1],
    [boxesOf("corduroy-road", line), 30, -3.5],
    [boxesOf("footbridge", line), 30, -3.5],
  ];
  const ahead = (around: Collider[], x: number, speed: number, pictures: number, to: number): { feet: Vector3; fall: number } => {
    const person = { feet: new Vector3(x, 0, 8), fall: 0 };
    for (let i = 0; i < ((8 - to) / speed) * 1.1 * pictures; i++) move(person, 0, -speed, 1 / pictures, around);
    return person;
  };
  for (const [around, x, to] of ways) for (const speed of [1.5, 4, 6]) for (const pictures of [30, 60]) {
    const { feet, fall } = ahead(around, x, speed, pictures, to);
    assert.ok(feet.z < to && fall < 1, `${around.length} boxes, ${speed} m/s, ${pictures} pictures: ${feet.toArray()}`);
  }
  // The head counts too: nobody of 1.7 m walks through a door of 1.5 m, but through one of 1.8 m.
  const door = (height: number): Collider[] => boxesOf("stone-wall", { type: "face", origin: [27, 0, 0], angle: 0, length: 6, height: 2.6, openings: [{ kind: "door", x: 2.5, y: 0, width: 1, height }] });
  assert.ok(ahead(door(1.5), 30, 1.5, 60, -2).feet.z > 0.3);
  assert.ok(ahead(door(1.8), 30, 1.5, 60, -2).feet.z < -2);

  // With the keys through a gate, which is closed, then open, then closed again.
  const fence = createPlacement(builtinKit("wattle-fence")!, { type: "line", points: [[26, 0, 0], [34, 0, 0]], openings: [{ kind: "gate", at: 4, width: 1.6 }] });
  collection.set("yard", fence);
  sync();
  refresh();
  player.feet.set(30, 0, 3);
  const camera = new PerspectiveCamera();
  let time = 0;
  const play = (seconds: number): void => {
    for (let i = 0; i < seconds * 60; i++) playStep(camera, (time += 1000 / 60));
  };
  listeners.keydown({ code: "KeyW" });
  play(2);
  assert.ok(player.feet.z > 0.2, `${player.feet.toArray()}`);
  setGate("yard", 0, true);
  refresh();
  play(1);
  assert.ok(player.feet.z < -1, `${player.feet.toArray()}`);
  assert.ok(Math.abs(camera.position.y - 1.6) < 0.01);
  listeners.keyup({ code: "KeyW" });
  const rest = player.feet.clone();
  play(1);
  assert.ok(player.feet.distanceTo(rest) < 1e-9);
  setGate("yard", 0, false);
  assert.deepEqual(collection.get("yard"), fence);
  remove("yard");

  // A wall built on a hill stands on it.
  ground.height = (x: number) => x * 0.05;
  setWall("wall", [40, 0, 0], 0, 6);
  assert.ok(Math.abs(collection.layout("wall").bounds.min[1] - 2) < 0.05);
  remove("wall");
  assert.equal(views.size, 6);
  assert.equal(pick(new Raycaster(new Vector3(2, 0.6, 14), new Vector3(0, 1, 0))), null);
  clear();
  assert.deepEqual([views.size, structures.children.length, solids(collection).length], [0, 0, 0]);
});

test("--skill prints the guide and where it lies", () => {
  const { code, out } = run("--skill");
  assert.equal(code, 0);
  assert.ok(out.includes(guide));
  assert.ok(out.includes("# Building with Scallion") && out.includes("## Kits"));
  assert.doesNotMatch(out, /^---$/m);
});

test("setup writes only if asked to, and twice is like once", () => {
  const game = mkdtempSync(join(dir, "game-"));
  const note = join(game, "AGENTS.md");
  assert.match(run("setup", game).out, /scallion:start[\s\S]*Nothing was written/);
  assert.ok(!existsSync(note));
  assert.equal(run("setup", game, "--write").code, 0);
  const first = readFileSync(note, "utf8");
  assert.match(run("setup", game, "--write").out, /already in/);
  assert.equal(readFileSync(note, "utf8"), first);
  assert.match(run("setup", game, "--remove").out, /nothing else was in it/);
  assert.ok(!existsSync(note));
  assert.match(run("setup", game, "--remove").out, /nothing was changed/);
  assert.equal(run("setup", game, "--write", "--remove").code, 2);
  assert.equal(run("setup", join(game, "nope")).code, 1);
});

test("the note is short, and its example is built without the guide", () => {
  const note = withBlock("");
  assert.ok(note.length <= 1000);
  const file = join(dir, "note.scallion");
  writeFileSync(file, /^\{[\s\S]*\]\}$/m.exec(note)![0]);
  assert.deepEqual([run("build", file, "--strict", "--out", join(dir, "note.glb"))].map(({ code, err }) => [code, err]), [[0, ""]]);
});

test("setup never touches what others wrote", () => {
  for (const text of ["# Rules\n\nBe kind.\n", "# Rules\r\n\r\nBe kind.\r\n", "no end of line", "\uFEFFwith a mark\n", "\uFEFF", "many lines\n\n\n", "", "\n"]) {
    const added = withBlock(text);
    assert.ok(added.startsWith(text), JSON.stringify(text));
    assert.equal(withBlock(added), added);
    assert.equal(withoutBlock(added), text);
    assert.doesNotMatch(added, text.includes("\r") ? /[^\r]\n/ : /\r/);
  }
  // An editor put the mark before it later.
  const marked = `\uFEFF${withBlock("")}`;
  assert.equal(withBlock(marked), marked);
  assert.equal(withoutBlock(marked), "\uFEFF");
  // Written below it later, and an older text in the block.
  const own = `before\n${withBlock("")}after\n`;
  const older = own.replace("## Scallion", "## Old");
  assert.equal(withBlock(older), own);
  assert.equal(withoutBlock(older), "before\nafter\n");
});

test("setup refuses files it does not understand and leaves them alone", () => {
  const game = mkdtempSync(join(dir, "game-"));
  const note = join(game, "AGENTS.md");
  const whole = withBlock("");
  for (const broken of [whole + whole, whole.replace("<!-- scallion:end -->", ""), `<!-- scallion:end -->\n${whole.replace("<!-- scallion:end -->\n", "")}`]) {
    writeFileSync(note, broken);
    for (const action of ["--write", "--remove"]) assert.match(run("setup", game, action).err, /nothing was changed/);
    assert.equal(readFileSync(note, "utf8"), broken);
  }
  const bytes = Buffer.from([0x41, 0xff, 0x0a]);
  writeFileSync(note, bytes);
  assert.match(run("setup", game, "--write").err, /not UTF-8/);
  assert.deepEqual(readFileSync(note), bytes);
});

test("setup only says what belongs into a CLAUDE.md", () => {
  const game = mkdtempSync(join(dir, "game-"));
  const claude = join(game, "CLAUDE.md");
  writeFileSync(claude, "# Mine\n");
  const { out } = run("setup", game, "--write");
  assert.match(out, /It was not changed[\s\S]*^@AGENTS\.md$/m);
  assert.equal(readFileSync(claude, "utf8"), "# Mine\n");
  writeFileSync(claude, "# Mine\n@AGENTS.md\n");
  assert.doesNotMatch(run("setup", game, "--write").out, /CLAUDE\.md/);
  // It is only searched, so its encoding does not matter.
  rmSync(join(game, "AGENTS.md"));
  const old = Buffer.from([0x23, 0x20, 0x66, 0xfc, 0x72]);
  writeFileSync(claude, old);
  const other = run("setup", game, "--write");
  assert.deepEqual([other.code, other.err], [0, ""]);
  assert.match(other.out, /It was not changed/);
  assert.ok(existsSync(join(game, "AGENTS.md")));
  assert.deepEqual(readFileSync(claude), old);
});

test("the distances of the guide are enough", () => {
  const text = textOf("references/shapes.md").replace(/\s+/g, " ");
  assert.match(text, /keep 0\.5 m to the ends, to corners and to the next gate, with `rampart` 0\.7 m and 1\.2 m to corners/);
  // The short guide gives the same distances, and says from where they are measured.
  const short = textOf("SKILL.md").replace(/\s+/g, " ");
  assert.match(short, /Keep 0\.5 m to ends, corners and other openings \(`rampart` 0\.7 m, at corners 1\.2 m\)/);
  assert.match(short, /`at`: middle of the gate, in metres along the whole line from its first point/);
  assert.match(short, /0 along \+X, 90 along −Z/);
  const fences = ["wattle-fence", "post-and-rail-fence", "plank-fence", "palisade", "hedge", "dry-stone-wall", "rampart"];
  const structures = fences.flatMap((kit) => [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.5, 0.8, 1].map((more) => {
    const [d, c] = kit === "rampart" ? [0.7 + more, 1.2 + more] : [0.5 + more, 0.5 + more];
    const gate = (from: number): object => ({ kind: "gate", at: from + 0.7, width: 1.4 });
    return { kit, name: `${d} m`, shape: { type: "line", points: [[0, 0, 0], [14, 0, 0], [14, 0, 14]], openings: [gate(d), gate(d + 1.4 + d), gate(14 - c - 1.4), gate(14 + c), gate(28 - d - 1.4)] } };
  }));
  const file = join(dir, "distances.scallion");
  writeFileSync(file, JSON.stringify({ format: "scallion-project", structures }));
  assert.deepEqual(run("validate", file, "--strict"), { code: 0, out: `${file} is a valid project\n`, err: "" });
});

test("a house with a floor and a path through the meadow as the guide says", () => {
  const house = blocksOf(textOf("references/house.md"), "json").map((t) => JSON.parse(t)).find((p) => p.name === "House");
  const corners = [[0, 0, 0], [8, 0, 0], [8, 0, 5], [0, 0, 5]];
  const path = [[2, 0, 5.2], [2, 0, 12]];
  const [width, radius] = [1.4, 1.4 / 2 + 0.35];
  const avoid = Array.from({ length: 8 }, (_, i) => [2, 5.2 + i * radius, radius]);
  house.structures = [
    ...house.structures.filter((s: any) => s.name !== "Path"),
    { kit: "plank-floor", shape: { type: "area", points: corners } },
    { kit: "dirt-path", params: { width, grass: 0, stones: 0 }, shape: { type: "line", points: path } },
    { kit: "meadow", params: { grass: 5, flowers: 1.5, bushes: 10 }, shape: { type: "area", points: [[-5, 0, -5], [12, 0, -5], [12, 0, 15], [-5, 0, 15]], holes: [corners], avoid } },
  ];
  const [file, out] = [join(dir, "floor.scallion"), join(dir, "floor.csv")];
  writeFileSync(file, JSON.stringify(house));
  const { code, err } = run("build", file, "--strict", "--out", out, "--out", join(dir, "floor.json"));
  assert.deepEqual([code, err], [0, ""]);
  const meadow = JSON.parse(readFileSync(join(dir, "floor.json"), "utf8")).structures.at(-1);
  const places: number[][] = meadow.parts.flatMap(({ positions: p }: any) => Array.from({ length: p.length / 3 }, (_, i) => p.slice(i * 3, i * 3 + 3)));
  assert.ok(places.length > 500);
  assert.ok(!places.some(([x, , z]) => Math.abs(x - 2) < width / 2 && z > 5 && z < 12), "no plant on the path");
});

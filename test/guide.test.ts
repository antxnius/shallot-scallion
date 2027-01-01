// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The guide for AI agents and "scallion setup". Agents copy the examples, so all of them have to work.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { main } from "../src/cli/main.ts";
import { withBlock, withoutBlock } from "../src/cli/setup.ts";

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
  const house = blocksOf(textOf("SKILL.md"), "json").map((t) => JSON.parse(t)).find((p) => p.name === "House");
  const [W, D, H] = [8, 5, 2.4];
  const walls = house.structures.filter((s: any) => s.shape.type === "face").map(({ shape: s }: any) => [...s.origin, s.angle, s.length, s.height]);
  assert.deepEqual(walls, [[0, 0, D, 0, W, H], [W, 0, D, 90, D, H], [W, 0, 0, 180, W, H], [0, 0, 0, 270, D, H]]);
  const roof = house.structures.find((s: any) => s.shape.type === "spot").shape;
  assert.deepEqual([roof.position, [roof.size[0], roof.size[2]]], [[W / 2, H, D / 2], [W, D]]);
});

test("the guide is short, and its links and commands exist", () => {
  assert.ok(textOf("SKILL.md").split("\n").length <= 150);
  assert.match(textOf("SKILL.md"), /^---\nname: scallion\ndescription: .{50,1024}\n---\n/);
  const help = run("--help").out;
  for (const page of pages) {
    const text = textOf(page);
    for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) if (!/^(https:|#)/.test(link)) assert.ok(existsSync(join(guide, dirname(page), link)), `${page}: ${link}`);
    for (const [, command] of text.matchAll(/`scallion ([a-z]+)/g)) assert.ok(help.includes(`scallion ${command} `), `${page}: ${command}`);
    for (const [option] of text.matchAll(/--[a-z]+(?:-[a-z]+)*/g)) if (option !== "--no-install") assert.ok(help.includes(option), `${page}: ${option}`);
  }
});

test("the code of the guide fits Scallion and Shallot", () => {
  // In dist, which git ignores: only inside of the project does the compiler find Shallot.
  mkdirSync(join(root, "dist"), { recursive: true });
  const folder = mkdtempSync(join(root, "dist", "guide-"));
  try {
    const blocks = blocksOf(textOf("references/shallot.md"), "ts");
    assert.equal(blocks.length, 2);
    blocks.forEach((text, i) => writeFileSync(join(folder, `block${i}.ts`), text));
    const source = (path: string): string[] => [join(root, "src", path).replaceAll("\\", "/")];
    const paths = { "@antxnius/scallion": source("index.ts"), "@antxnius/scallion/shallot": source("adapters/shallot.ts"), "@antxnius/scallion/*": source("*/index.ts") };
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify({ extends: "../../tsconfig.json", compilerOptions: { noUnusedLocals: false, paths }, include: ["*.ts"], exclude: [] }));
    const { stdout } = spawnSync(process.execPath, [join(root, "node_modules", "typescript", "bin", "tsc"), "-p", folder], { encoding: "utf8" });
    // Shallot ships its source, which needs types of Bun that are not installed here.
    const errors = stdout.split("\n").filter((l) => /\berror TS\d+/.test(l) && !l.startsWith("node_modules/@dylanebert/"));
    assert.deepEqual(errors, []);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("--skill prints the guide and where it lies", () => {
  const { code, out } = run("--skill");
  assert.equal(code, 0);
  assert.ok(out.includes(guide));
  assert.ok(out.includes("# Building with Scallion") && out.includes("## The four shapes"));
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
  const house = blocksOf(textOf("SKILL.md"), "json").map((t) => JSON.parse(t)).find((p) => p.name === "House");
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

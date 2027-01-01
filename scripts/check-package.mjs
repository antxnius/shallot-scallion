// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Packs the library as npm would, installs it into an empty project and uses it there. Finds what the
// tests cannot see: files that are missing, or too many. Run after the build: npm run check:package

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_MB = 2;
const root = fileURLToPath(new URL("..", import.meta.url));
const npm = process.env.npm_execpath;
if (!npm || !/npm-cli\.[cm]?js$/.test(npm)) throw new Error('start it with "npm run check:package"');
// What npm hands down about this project must not reach the project in the temporary folder.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(npm_|INIT_CWD$|NODE_PATH$)/i.test(name)));
const run = (args, cwd) => execFileSync(process.execPath, args, { cwd, env, encoding: "utf8", maxBuffer: 1 << 28, windowsHide: true });

const game = realpathSync(mkdtempSync(join(tmpdir(), "scallion-package-")));
try {
  const report = JSON.parse(run([npm, "pack", "--json", "--ignore-scripts", "--pack-destination", game], root));
  const [pack] = Object.values(report);
  const files = pack.files.map((f) => f.path);
  const held = new Set(files);

  const unwanted = files.filter((f) => /\.(exe|map|png|tgz)$|^dist\/(editor|desktop|release)\/|^(editor|src|src-tauri|test|planning)\//.test(f));
  assert.deepEqual(unwanted, [], "these files do not belong into the package");
  assert.ok(pack.size <= MAX_MB * 1e6, `the package has ${(pack.size / 1e6).toFixed(1)} MB, more than ${MAX_MB}`);
  // The compiler does not delete what it wrote for a file that is gone.
  const old = files.filter((f) => /^dist\/.*\.js$/.test(f) && !existsSync(join(root, f.replace(/^dist/, "src").replace(/\.js$/, ".ts"))));
  assert.deepEqual(old, [], "these files have no source any more, delete dist and build again");
  for (const file of files.filter((f) => f.endsWith(".md"))) {
    const text = readFileSync(join(root, file), "utf8").replace(/```[\s\S]*?```/g, "");
    for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|#)/.test(link)) continue;
      const target = posix.join(posix.dirname(file), link.split("#")[0]);
      assert.ok(held.has(target), `${file} links to ${link}, which is not in the package`);
    }
  }

  writeFileSync(join(game, "package.json"), JSON.stringify({ name: "game", version: "1.0.0", private: true, type: "module" }));
  run([npm, "install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", `./${pack.filename}`], game);
  const home = join(game, "node_modules", "@antxnius", "scallion");
  const { exports, version } = JSON.parse(readFileSync(join(home, "package.json"), "utf8"));

  // The game brings three.js for its adapter. A copy, so that nothing has to be downloaded.
  for (const part of ["package.json", "build"]) cpSync(join(root, "node_modules", "three", part), join(game, "node_modules", "three", part), { recursive: true });
  writeFileSync(
    join(game, "imports.js"),
    `import { existsSync } from "node:fs";
for (const name of ${JSON.stringify(Object.keys(exports))}) {
  const id = "@antxnius/scallion" + name.slice(1);
  if (!existsSync(new URL(import.meta.resolve(id)))) throw new Error(id + " does not exist");
  if (/\\.\\w+$/.test(name)) continue;
  if (!Object.keys(await import(id)).length) throw new Error(id + " is empty");
}`,
  );
  run(["imports.js"], game);

  // Exactly as the guide writes it: npx keeps some switches for itself if it is called differently.
  const scallion = (...args) => run([join(dirname(npm), "npx-cli.js"), "--no-install", "scallion", ...args], game);
  assert.equal(scallion("--version").trim(), version);
  assert.match(scallion("list"), /gable-roof/);
  assert.match(scallion("parts"), /MODELS/, "the models were not found");
  assert.ok(scallion("--skill").includes(join(home, "skills", "scallion")), "--skill does not name the folder");
  const guide = readFileSync(join(home, "skills", "scallion", "SKILL.md"), "utf8");
  writeFileSync(join(game, "yard.scallion"), /```json\n([\s\S]*?)```/.exec(guide)[1]);
  scallion("validate", "yard.scallion", "--strict");
  scallion("build", "yard.scallion", "--strict", "--out", "yard.png", "--out", "yard.glb");
  assert.equal(readFileSync(join(game, "yard.png")).toString("latin1", 1, 4), "PNG");
  assert.equal(readFileSync(join(game, "yard.glb")).toString("latin1", 0, 4), "glTF");

  const note = join(game, "AGENTS.md");
  scallion("setup");
  assert.ok(!existsSync(note), "setup wrote without --write");
  scallion("setup", "--write");
  assert.match(readFileSync(note, "utf8"), /scallion --skill/);
  scallion("setup", "--remove");
  assert.ok(!existsSync(note));

  console.log(`The package is fine: ${files.length} files, ${(pack.size / 1e6).toFixed(2)} MB packed, ${(pack.unpackedSize / 1e6).toFixed(1)} MB unpacked.`);
} finally {
  rmSync(game, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

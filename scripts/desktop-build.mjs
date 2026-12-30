// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Builds the desktop program and puts the setup file, the portable program and their checksums into
// dist/release. Arguments go on to "tauri build". Run: npm run desktop:build

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const read = (command, args) => execFileSync(command, args, { cwd: join(root, "src-tauri"), encoding: "utf8", maxBuffer: 1 << 28 });
const { target_directory: target } = JSON.parse(read("cargo", ["metadata", "--format-version", "1", "--no-deps"]));

// The compiler writes the places of all source files into the program. They would show the name of
// the user who built it, so they are replaced. The last match counts, so the longest come last.
const places = [
  [homedir(), "home"],
  [process.env.CARGO_HOME ?? join(homedir(), ".cargo"), "cargo"],
  [root, "scallion"],
  [target, "target"],
];
const flags = places.map(([from, to]) => `--remap-path-prefix=${resolve(from)}=${to}`);

execFileSync(process.execPath, [join(root, "node_modules", "@tauri-apps", "cli", "tauri.js"), "build", ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join("\x1f") },
});

const out = join(root, "dist", "release");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const files = [
  [join(target, "release", "bundle", "nsis", `Scallion_${version}_x64-setup.exe`), `Scallion_${version}_x64-setup.exe`],
  [join(target, "release", "Scallion.exe"), `Scallion_${version}_x64-portable.exe`],
];
const sums = files.map(([from, name]) => {
  copyFileSync(from, join(out, name));
  return `${createHash("sha256").update(readFileSync(from)).digest("hex")}  ${name}\n`;
});
writeFileSync(join(out, "SHA256SUMS.txt"), sums.join(""));
console.log(`\nReady in ${out}\n${sums.join("")}`);

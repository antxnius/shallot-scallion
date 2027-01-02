// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// "scallion setup": a short note in the AGENTS.md of a game, so that AI agents find the guide. Nothing
// is written without --write, and nothing outside the own block is ever changed.

import { existsSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { Failure } from "./source.ts";

/**
 * Lines of the block, from marker to marker. Agents read it in every session, so it is short; but a fence
 * or a wood can be built from it alone, without the guide. A test builds the example.
 */
const BLOCK = [
  '<!-- scallion:start - written by "scallion setup --write", remove it with "scallion setup --remove" -->',
  "## Scallion",
  "",
  "Fences, walls, houses, roofs, paths, floors, fields, meadows, woods and stalls are built with Scallion, by rule and to any",
  "measurements. Write a `.scallion` file, build it in the same reply, then look at the picture (model: add `--out yard.glb`):",
  "`npx --no-install scallion build yard.scallion --out yard.png --strict --force`",
  "",
  '{"format":"scallion-project","structures":[',
  '{"kit":"wattle-fence","shape":{"type":"line","points":[[0,0,0],[10,0,0]],"openings":[{"kind":"gate","at":5,"width":1.4}]}},',
  '{"kit":"woodland","shape":{"type":"area","points":[[0,0,-20],[30,0,-20],[30,0,-2],[0,0,-2]]}}]}',
  "",
  "For anything else, such as a house, other kits or settings, first run `npx --no-install scallion --skill`. Read a `.scallion`",
  "file again before you change it; exported files are results and are not edited.",
  "<!-- scallion:end -->",
];

/** Editors may put a byte order mark before the first line. */
const START = /(?<=^\uFEFF?)<!-- scallion:start\b[^\r\n]*-->/gm;
const END = /^<!-- scallion:end -->/gm;

export type SetupAction = "show" | "write" | "remove";

/** The place of the own block, or null if there is none. */
function find(text: string, file: string): { from: number; to: number } | null {
  const starts = [...text.matchAll(START)];
  const ends = [...text.matchAll(END)];
  if (!starts.length && !ends.length) return null;
  if (starts.length !== 1 || ends.length !== 1 || ends[0].index < starts[0].index) {
    throw new Failure(`${file}: the lines "scallion:start" and "scallion:end" do not form exactly one block. Repair or delete them by hand, nothing was changed`);
  }
  return { from: starts[0].index, to: ends[0].index + ends[0][0].length };
}

/** The text with the block: replaced where it stands, otherwise at the end. */
export function withBlock(text: string, file = "AGENTS.md"): string {
  const eol = /\r\n/.test(text) ? "\r\n" : "\n";
  const block = BLOCK.join(eol);
  const place = find(text, file);
  if (place) return text.slice(0, place.from) + block + text.slice(place.to);
  // A last line without an end stays one, so that --remove can give back the same file.
  const bare = text.replace(/^\uFEFF/, "") !== "" && !text.endsWith("\n");
  return bare ? text + eol + block : text + block + eol;
}

/** The text without the block, exactly as it was before withBlock(). */
export function withoutBlock(text: string, file = "AGENTS.md"): string {
  const place = find(text, file);
  if (!place) return text;
  const before = text.slice(0, place.from);
  const after = text.slice(place.to);
  return after === "" ? before.replace(/\r?\n$/, "") : before + after.replace(/^\r?\n/, "");
}

function read(path: string): string {
  try {
    // Anything that is not plain text could not be written back unchanged.
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
  } catch (e) {
    throw new Failure(`cannot read ${path}: ${e instanceof TypeError ? "it is not UTF-8 text" : (e as Error).message}`);
  }
}

/** Whether a file that is only read for a hint has this text. No encoding may stop the command. */
function mentions(path: string, text: string): boolean {
  try {
    return readFileSync(path, "latin1").replaceAll("\0", "").includes(text);
  } catch {
    return false;
  }
}

function change(path: string, action: () => void): void {
  try {
    action();
  } catch (e) {
    throw new Failure(`cannot write ${path}: ${(e as Error).message}`);
  }
}

/** What to add to a CLAUDE.md, as Claude Code reads that file and not AGENTS.md. Null if nothing is missing. */
function claudeHint(folder: string, agents: string): string | null {
  for (const [name, line] of [["CLAUDE.md", "@AGENTS.md"], [join(".claude", "CLAUDE.md"), "@../AGENTS.md"]]) {
    const path = join(folder, name);
    if (!existsSync(path)) continue;
    if (existsSync(agents) && realpathSync(path) === realpathSync(agents)) return null;
    if (mentions(path, line)) return null;
    return `This project has a ${name}. It was not changed; add this line to it yourself so that Claude Code reads the note too:\n${line}`;
  }
  return null;
}

/** Runs the command in a folder and returns what to tell. */
export function setup(folder: string, action: SetupAction): string {
  if (!existsSync(folder) || !statSync(folder).isDirectory()) throw new Failure(`${folder} is not a folder`);
  const path = join(folder, "AGENTS.md");
  const exists = existsSync(path);
  if (exists && !realpathSync(path).startsWith(realpathSync(folder).replace(/[\\/]$/, "") + sep)) throw new Failure(`${path} is a link to a file outside of this folder, nothing was changed`);
  const text = exists ? read(path) : "";

  if (action === "remove") {
    const rest = withoutBlock(text, path);
    if (rest === text) return `There is no note of Scallion in ${path}, nothing was changed.`;
    if (rest.replace(/^\uFEFF/, "") === "") {
      change(path, () => rmSync(path));
      return `Removed ${path}, nothing else was in it.`;
    }
    change(path, () => writeFileSync(path, rest));
    return `Removed the note of Scallion from ${path}.`;
  }

  const next = withBlock(text, path);
  const hint = claudeHint(folder, path);
  const tell = (first: string): string => [first, ...(hint ? [hint] : [])].join("\n\n");
  if (next === text) return tell(`The note of Scallion is already in ${path}, nothing was changed.`);
  if (action === "show") return tell(`This note would be ${find(text, path) ? "renewed in" : exists ? "added to" : "written to the new file"} ${path}:\n\n${BLOCK.join("\n")}\n\nNothing was written. Run "scallion setup --write" to do it.`);
  change(path, () => writeFileSync(path, next, { flag: exists ? "w" : "wx" }));
  return tell(`${find(text, path) ? "Renewed the note of Scallion in" : exists ? "Added the note of Scallion to" : "Wrote the note of Scallion to the new file"} ${path}.`);
}

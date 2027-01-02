// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// What "build", "validate" and "share" are given: a project, one structure, a list of them or a share
// code. Everything that is wrong is collected, and every message says which structure it is about.

import { existsSync, readFileSync, statSync } from "node:fs";
import { ScallionError, checkParams, createPlacement, fromShareCode, generatePlacement, validatePlacement } from "../core/index.ts";
import type { Layout, Placement, PreparedKit, Problem, Shape, Terrain } from "../core/index.ts";
import { nearest, resolveParams } from "../core/params.ts";
import { plain, titleOf } from "../project/file.ts";
import { MAX_FILE as MAX_PROJECT, PROJECT_FORMAT, joinRoads, loadProject, terrainOf } from "../project/index.ts";

export class Failure extends Error {}

/** Something to tell about the input. The message is a complete sentence with the name of the structure. */
export type Issue = {
  /** Number of the structure, from 1, as in the preview picture. */
  structure?: number;
  name?: string;
  kit?: string;
  code?: string;
  /** Place in the file, e.g. "structures[2].params.bay". */
  path: string;
  message: string;
  /** For warnings of the finished structure: the node of the kit, and how often. */
  node?: string;
  count?: number;
};

export type Entry = { number: number; title: string; name?: string; kit: PreparedKit; placement: Placement; path: string };

export type Source = {
  kind: "project" | "placement";
  entries: Entry[];
  /** Always flat ground at height 0, so that a structure comes out the same from every kind of input. */
  terrain: Terrain;
  /** Structures that cannot be built. */
  errors: Issue[];
  /** Entries that were replaced or not used, such as wrong settings. They can be built, but not as written. */
  wrong: Issue[];
  warnings: Issue[];
  notes: string[];
  /** A list that the program cannot open, and what to do about it. */
  advice?: string;
};

export type Built = Entry & { layout: Layout };

const MAX_FILE = 32 * 1024 * 1024;

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const join = (...parts: string[]): string => parts.filter(Boolean).reduce((a, b) => (a && !b.startsWith("[") ? `${a}.${b}` : a + b), "");

export const problems = (errors: readonly Problem[]): string => errors.map((e) => `  ${e.path || "(whole file)"}: ${e.message}`).join("\n");

function readText(file: string): string {
  let size: number;
  try {
    const info = statSync(file);
    if (info.isDirectory()) throw new Failure(`${file} is a folder, not a file`);
    size = info.size;
  } catch (e) {
    if (e instanceof Failure) throw e;
    throw new Failure(`cannot read ${file}: ${(e as NodeJS.ErrnoException).code === "ENOENT" ? "no such file" : (e as Error).message}`);
  }
  if (size > MAX_FILE) throw new Failure(`${file} is larger than ${MAX_FILE / 1024 / 1024} MB`);
  return readFileSync(file, "utf8").replace(/^\uFEFF/, "");
}

export function readJson(file: string): unknown {
  const text = readText(file);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Failure(`${file} is not valid JSON: ${(e as Error).message}`);
  }
  if (isObject(data) && data.format === PROJECT_FORMAT && text.length > MAX_PROJECT) throw new Failure(`${file} is too large for a project, at most ${MAX_PROJECT} characters are allowed`);
  return data;
}

export const isShareCode = (source: string): boolean => !existsSync(source) && /^[A-Za-z0-9_-]{16,}$/.test(source);

/** Whether a file holds structures. Otherwise it is taken for a kit. */
export function holdsStructures(data: unknown): boolean {
  const one = (v: unknown): boolean => isObject(v) && !("root" in v) && ("kit" in v || "placement" in v);
  if (Array.isArray(data)) return data.some(one);
  return one(data) || (isObject(data) && !("root" in data) && ("structures" in data || data.format === PROJECT_FORMAT));
}

export function unknownKit(kits: ReadonlyMap<string, PreparedKit>, id: string): string {
  const ids = [...kits.keys()];
  const alike = nearest(id, ids);
  const near = [...new Set([...(alike ? [alike] : []), ...ids.filter((k) => id && (k.includes(id) || id.includes(k)))])].slice(0, 5);
  const shown = id.length > 64 ? `${id.slice(0, 64)}...` : id;
  return `unknown kit "${shown}"${near.length ? `, did you mean ${near.join(", ")}?` : "."} Run "scallion list" to see all; own kits need --kits <file>`;
}

function toPlacement(value: unknown, kits: ReadonlyMap<string, PreparedKit>): { kit: PreparedKit; placement: Placement } {
  if (!isObject(value)) throw new Failure('expected an object with "kit" and "shape"');
  if (typeof value.kit !== "string") throw new Failure('"kit" is missing');
  const kit = kits.get(value.kit);
  if (!kit) throw new Failure(unknownKit(kits, value.kit));
  if (!("kitHash" in value) && !("kitVersion" in value)) {
    // Hand-written: no version and hash, so it always uses the kit at hand.
    const unknown = Object.keys(value).filter((k) => !["kit", "shape", "params", "seed", "name"].includes(k));
    if (unknown.length) throw new Failure(`unknown field "${unknown[0]}"`);
    const { params = {}, seed = 0 } = value;
    if (!isObject(params)) throw new Failure('"params" must be an object');
    if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new Failure('"seed" must be a whole number from 0 to 4294967295');
    return { kit, placement: createPlacement(kit, value.shape as Shape, { params: params as Placement["params"], seed }) };
  }
  const { name: _name, ...rest } = value;
  const result = validatePlacement(rest);
  if (!result.ok) throw new ScallionError("not a valid placement", result.errors);
  return { kit, placement: result.value };
}

/** One issue for each problem of an error that was thrown for a structure. */
function issuesOf(e: unknown, about: { number: number; title: string; name?: string; kit?: string; path: string }): Issue[] {
  const { number, title, name, kit, path } = about;
  const base = { structure: number, ...(name ? { name } : {}), ...(kit ? { kit } : {}) };
  if (e instanceof Failure) return [{ ...base, path, message: plain(`${title}: ${e.message}`) }];
  if (!(e instanceof ScallionError)) throw e;
  return e.errors.map((p) => ({ ...base, ...(p.code ? { code: p.code } : {}), path: join(path, p.path), message: plain(`${title}: ${p.path ? `${p.path}: ` : ""}${p.message}`) }));
}

function readProject(data: unknown, kits: ReadonlyMap<string, PreparedKit>): Source {
  // Heights are measured from the ground, so there always has to be one.
  const loaded = loadProject(data, kits.values(), { terrain: terrainOf("flat"), hidden: true });
  const raw = isObject(data) && Array.isArray(data.structures) ? (data.structures as unknown[]) : [];
  const out: Source = { kind: "project", entries: [], terrain: loaded.terrain, errors: [], wrong: [], warnings: [], notes: [] };
  const table = new Map(loaded.kits.map((k) => [k.kit.id, k]));
  const hidden: string[] = [];
  for (const { id, placement, name, hidden: off } of loaded.placements) {
    const number = Number(id.slice("structure-".length));
    const title = titleOf(number - 1, name, placement.kit);
    if (off) hidden.push(title);
    else out.entries.push({ number, title, name, kit: table.get(placement.kit)!, placement, path: `structures[${number - 1}]` });
  }
  for (const p of loaded.problems) {
    const s = p.structure === undefined ? undefined : raw[p.structure];
    const wanted = isObject(s) && typeof s.kit === "string" ? s.kit : undefined;
    const reason = p.kind === "unknown-kit" && wanted !== undefined ? plain(unknownKit(table, wanted)) : p.reason;
    const issue: Issue = {
      ...(p.structure === undefined ? {} : { structure: p.structure + 1 }),
      ...(isObject(s) && typeof s.name === "string" && s.name ? { name: s.name } : {}),
      ...(wanted === undefined ? {} : { kit: wanted }),
      code: p.kind,
      path: p.path,
      message: p.title && reason ? `${p.title}: ${reason}` : p.message,
    };
    // What is hidden is not built anyway.
    if (p.kind === "changed-kit" || (isObject(s) && s.hidden === true)) out.warnings.push(issue);
    else if (p.leftOut && (p.structure !== undefined || p.kind === "too-many-structures")) out.errors.push(issue);
    else out.wrong.push(issue);
  }
  if (hidden.length) out.notes.push(`${hidden.length === 1 ? "1 structure is" : `${hidden.length} structures are`} hidden in the file and left out: ${hidden.slice(0, 5).join(", ")}${hidden.length > 5 ? " and more" : ""}`);
  if (loaded.project.terrain === "hills") out.notes.push("the file was made on hills, but the command line builds on flat ground. A game puts it on its own ground with loadProject()");
  return out;
}

function adviceFor(data: unknown): string | undefined {
  const fix = `"format": "${PROJECT_FORMAT}"`;
  if (Array.isArray(data)) return `a plain list cannot be opened in the program. Write { ${fix}, "structures": [ ... ] } around it`;
  if (!isObject(data) || !Array.isArray(data.structures) || data.format === "scallion-layout") return undefined;
  return `without the right "format" this file cannot be opened in the program. ${"format" in data ? `Change it to ${fix}` : `Add ${fix} next to "structures"`}`;
}

/** `data` is the content of the file, or null for a share code. */
export function readSource(source: string, data: unknown, kits: ReadonlyMap<string, PreparedKit>): Source {
  if (isObject(data) && data.format === PROJECT_FORMAT) return readProject(data, kits);
  const out: Source = { kind: "placement", terrain: terrainOf("flat"), entries: [], errors: [], wrong: [], warnings: [], notes: [] };
  const add = (value: unknown, i: number, path: string): void => {
    // Files written by "build --out x.json" keep the placement in a field of its own.
    const inner = isObject(value) && isObject(value.placement) ? value.placement : value;
    const name = isObject(value) && typeof value.name === "string" && value.name ? value.name : undefined;
    const wanted = isObject(inner) && typeof inner.kit === "string" ? inner.kit : undefined;
    const about = { number: i + 1, title: titleOf(i, name, wanted), name, kit: wanted, path };
    try {
      const { kit, placement } = toPlacement(inner, kits);
      out.entries.push({ number: i + 1, title: about.title, name, kit, placement, path });
      const given = (inner as Record<string, unknown>).params;
      const { params } = resolveParams(kit.kit, given);
      const wrong = checkParams(kit.kit, given).map((p) => ({ ...p, path: join("params", p.path), message: `${p.message}${Object.hasOwn(params, p.path) ? `, using ${String(params[p.path])}` : ""}` }));
      if (wrong.length) out.wrong.push(...issuesOf(new ScallionError("wrong settings", wrong), about));
    } catch (e) {
      out.errors.push(...issuesOf(e, about));
    }
  };
  if (data === null && isShareCode(source)) {
    const result = fromShareCode(source);
    if (!result.ok) throw new Failure(`there is no file with this name, and as a share code it is not valid:\n${problems(result.errors)}`);
    add(result.value, 0, "");
    return out;
  }
  const list = isObject(data) && Array.isArray(data.structures) ? (data.structures as unknown[]) : Array.isArray(data) ? (data as unknown[]) : null;
  if (!list) add(data, 0, "");
  else if (!list.length) out.errors.push({ path: "", message: `${source} has no structures` });
  else list.forEach((v, i) => add(v, i, `${Array.isArray(data) ? "" : "structures"}[${i}]`));
  // One road alone may bring its junctions along, as a game has saved it. Several are all here, so they join again together.
  if (out.entries.length > 1 || !out.entries.some(({ placement: { shape } }) => shape.type === "line" && (shape.joins || shape.stretch || shape.room))) {
    joinRoads(out.entries.map((e) => e.placement), kits.values(), out.terrain).forEach((placement, i) => (out.entries[i].placement = placement));
  }
  out.advice = adviceFor(data);
  return out;
}

/** Generate everything that can be. What cannot is added to the errors, what the kits complain about to the warnings. */
export function buildSource(source: Source): Built[] {
  const replaced = new Set(source.wrong.map((w) => w.structure));
  return source.entries.flatMap((entry) => {
    const { number, title, name, kit, placement, path } = entry;
    let layout: Layout;
    try {
      layout = generatePlacement(kit, placement, { terrain: source.terrain });
    } catch (e) {
      source.errors.push(...issuesOf(e, { ...entry, kit: kit.kit.id }));
      return [];
    }
    for (const w of layout.warnings) {
      // Every wrong setting was already named.
      if (w.code === "param-adjusted" && replaced.has(number)) continue;
      source.warnings.push({ structure: number, ...(name ? { name } : {}), kit: kit.kit.id, code: w.code, path, node: w.node, count: w.count, message: plain(`${title}: ${w.message}${w.count > 1 ? ` (${w.count} times)` : ""}`) });
    }
    return [{ ...entry, layout }];
  });
}

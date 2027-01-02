// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { ScallionError, shorten } from "../core/check.ts";
import type { Problem } from "../core/check.ts";
import { checkParams, resolveParams } from "../core/params.ts";
import { validateShape } from "../core/shape.ts";
import type { Kit, Shape } from "../core/types.ts";
import { validateKit } from "../core/validate.ts";
import { pretty } from "./json.ts";
import { kitTable, ready } from "./kits.ts";
import type { AnyKit } from "./kits.ts";
import { withoutJoins } from "./roads.ts";
import { MAX_FILE, MAX_OWN_KITS, MAX_STRUCTURES, PROJECT_FORMAT, PROJECT_VERSION } from "./types.ts";
import type { ProjectData, ProjectProblem, ProjectProblemKind, ProjectRead, ProjectStructure } from "./types.ts";

const FIELDS = ["format", "version", "name", "terrain", "light", "kits", "structures"];
const STRUCTURE_FIELDS = ["kit", "kitVersion", "kitHash", "shape", "params", "seed", "name", "hidden"];
/** Unknown names reported for one object. */
const MAX_UNKNOWN = 5;
const MAX_NAME = 80;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

/** Files come from strangers and messages end up in terminals: no control characters. */
export const plain = (s: string): string => s.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, " ");

const list = (errors: readonly Problem[], at: string): string => {
  const shown = errors.slice(0, 3).map((e) => `${[at, e.path].filter(Boolean).join(".")}: ${e.message}`);
  return [...shown, ...(errors.length > shown.length ? [`and ${errors.length - shown.length} more`] : [])].join("; ");
};

const unknownIn = (value: Record<string, unknown>, known: readonly string[]): string[] => Object.keys(value).filter((k) => !known.includes(k)).slice(0, MAX_UNKNOWN);

/** How a structure is called in messages: its number, counted from 1, its name and its kit. */
export function titleOf(index: number, name: unknown, kit: unknown): string {
  return plain(`structure ${index + 1}${typeof name === "string" && name ? ` ${shorten(name)}` : ""}${typeof kit === "string" ? ` (${kit.slice(0, 64)})` : ""}`);
}

/**
 * Read a project from untrusted data, usually from JSON.parse. Only "format" and "structures" are
 * needed, and of a structure only "kit" and "shape". Kits in the file are used, but never instead of
 * a given one with the same id. What is broken is left out and named in `problems`; only something
 * that is no project at all throws a ScallionError.
 */
export function readProject(value: unknown, kits: Iterable<AnyKit>): ProjectRead {
  if (!isObject(value) || value.format !== PROJECT_FORMAT) throw new ScallionError("not a project", [{ path: "format", message: `a project file needs "format": "${PROJECT_FORMAT}"` }]);
  const problems: ProjectProblem[] = [];
  const report = (kind: ProjectProblemKind, path: string, message: string, more: Partial<ProjectProblem> = {}): void => {
    problems.push({ kind, path: plain(path), message: plain(message), leftOut: false, ...more });
  };

  for (const key of unknownIn(value, FIELDS)) report("bad-field", "", `the field ${shorten(key)} is not known and not used`);
  if (value.version !== undefined && value.version !== PROJECT_VERSION) report("bad-field", "version", `version ${shorten(value.version)} is not known, the file is read as version ${PROJECT_VERSION}`);
  if (value.name !== undefined && typeof value.name !== "string") report("bad-field", "name", `name: expected text, got ${shorten(value.name)}`);
  const choice = <T extends string>(field: string, options: readonly [T, T]): T => {
    const v = value[field];
    if (v !== undefined && !options.includes(v as T)) report("bad-field", field, `${field}: expected ${options.join(" or ")}, got ${shorten(v)}, using ${options[0]}`);
    return v === options[1] ? options[1] : options[0];
  };
  const terrain = choice("terrain", ["flat", "hills"]);
  const light = choice("light", ["day", "evening"]);
  const entries = (field: string): unknown[] => {
    const v = value[field];
    if (Array.isArray(v)) return v;
    if (v !== undefined || field === "structures") report("bad-field", field, `${field}: expected a list, got ${shorten(v)}`);
    return [];
  };

  const table = kitTable(kits);
  const given = new Set(table.keys());
  const own: Kit[] = [];
  const rawKits = entries("kits");
  // Spread, as forEach() would pass over holes.
  [...rawKits.slice(0, MAX_OWN_KITS)].forEach((raw, i) => {
    const path = `kits[${i}]`;
    const title = `kit ${i + 1}${isObject(raw) && typeof raw.id === "string" ? ` ${shorten(raw.id)}` : ""} was left out`;
    const result = validateKit(raw);
    if (!result.ok) report("bad-kit", path, `${title}: ${list(result.errors, "")}`, { leftOut: true, errors: result.errors });
    else if (given.has(result.value.id)) {
      // The very same kit is not missing.
      if (ready(result.value).hash !== ready(table.get(result.value.id)!).hash) report("bad-kit", path, `${title}: there is already another kit with this id, which is used instead`, { leftOut: true });
    }
    else if (table.has(result.value.id)) report("bad-kit", path, `${title}: the file has an earlier kit with this id`, { leftOut: true });
    else {
      own.push(result.value);
      table.set(result.value.id, result.value);
    }
  });
  if (rawKits.length > MAX_OWN_KITS) report("too-many-kits", "kits", `${rawKits.length - MAX_OWN_KITS} kits were left out: a project holds at most ${MAX_OWN_KITS}`, { leftOut: true, count: rawKits.length - MAX_OWN_KITS });

  const structures: ProjectStructure[] = [];
  const places: number[] = [];
  const rawStructures = entries("structures");
  [...rawStructures.slice(0, MAX_STRUCTURES)].forEach((raw, i) => {
    const path = `structures[${i}]`;
    const title = isObject(raw) ? titleOf(i, raw.name, raw.kit) : titleOf(i, undefined, undefined);
    const leaveOut = (kind: ProjectProblemKind, at: string, why: string, errors?: Problem[]): void =>
      report(kind, at, `${title} was left out: ${why}`, { leftOut: true, structure: i, title, reason: plain(why), ...(errors ? { errors } : {}) });
    const note = (kind: ProjectProblemKind, field: string, message: string, errors?: Problem[]): void =>
      report(kind, field ? `${path}.${field}` : path, `${title}: ${message}`, { structure: i, title, reason: plain(message), ...(errors ? { errors } : {}) });

    if (!isObject(raw)) return leaveOut("bad-structure", path, `expected an object with "kit" and "shape", got ${shorten(raw)}`);
    if (typeof raw.kit !== "string") return leaveOut("bad-structure", `${path}.kit`, '"kit" is missing');
    const found = table.get(raw.kit);
    if (!found) return leaveOut("unknown-kit", `${path}.kit`, `there is no kit ${shorten(raw.kit)}`);
    if (raw.shape === undefined) return leaveOut("bad-shape", `${path}.shape`, '"shape" is missing');
    // Junctions always follow from the roads that are there.
    const shape = validateShape(isObject(raw.shape) ? withoutJoins(raw.shape as Shape) : raw.shape);
    if (!shape.ok) return leaveOut("bad-shape", `${path}.shape`, list(shape.errors, "shape"), shape.errors);
    const kit = ready(found);
    if (shape.value.type !== kit.kit.shape) return leaveOut("wrong-shape-type", `${path}.shape.type`, `the kit needs a shape of type ${kit.kit.shape}, not ${shape.value.type}`);

    for (const key of unknownIn(raw, STRUCTURE_FIELDS)) note("bad-field", "", `the field ${shorten(key)} is not known and not used`);
    if (typeof raw.kitHash === "string" && raw.kitHash !== kit.hash) note("changed-kit", "kitHash", `made with another state of the kit (${shorten(raw.kitHash)}, here is "${kit.hash}"), it may look different`);
    const { params } = resolveParams(kit.kit, raw.params);
    for (const e of checkParams(kit.kit, raw.params)) {
      const using = Object.hasOwn(params, e.path) ? `, using ${String(params[e.path])}` : "";
      note("bad-param", e.path ? `params.${e.path}` : "params", `${e.path || "params"}: ${e.message}${using}`, [e]);
    }
    const good = typeof raw.seed === "number" && Number.isInteger(raw.seed) && raw.seed >= 0 && raw.seed <= 0xffffffff;
    if (!good && raw.seed !== undefined) note("bad-field", "seed", `seed: expected a whole number from 0 to 4294967295, got ${shorten(raw.seed)}, using 0`);
    if (raw.name !== undefined && typeof raw.name !== "string") note("bad-field", "name", `name: expected text, got ${shorten(raw.name)}`);
    if (raw.hidden !== undefined && typeof raw.hidden !== "boolean") note("bad-field", "hidden", `hidden: expected true or false, got ${shorten(raw.hidden)}, using false`);
    const name = text(raw.name, MAX_NAME);
    structures.push({
      kit: kit.kit.id,
      shape: shape.value,
      params,
      seed: good ? (raw.seed as number) : 0,
      ...(name ? { name } : {}),
      ...(raw.hidden === true ? { hidden: true } : {}),
    });
    places.push(i);
  });
  if (rawStructures.length > MAX_STRUCTURES) {
    report("too-many-structures", "structures", `${rawStructures.length - MAX_STRUCTURES} structures were left out: a project holds at most ${MAX_STRUCTURES}`, { leftOut: true, count: rawStructures.length - MAX_STRUCTURES });
  }
  return { project: { name: text(value.name, MAX_NAME), terrain, light, kits: own, structures }, problems, places };
}

/** The content of a project file. Anything with the fields of a project will do; others are not written. */
export function writeProject(project: ProjectData, kits: Iterable<AnyKit>): unknown {
  const table = kitTable(kits, project.kits);
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    name: project.name,
    terrain: project.terrain,
    light: project.light,
    kits: project.kits,
    structures: project.structures.map((s) => {
      const found = table.get(s.kit);
      const kit = found && ready(found);
      return {
        kit: s.kit,
        kitVersion: kit?.kit.version,
        kitHash: kit?.hash,
        shape: withoutJoins(s.shape),
        params: s.params,
        seed: s.seed,
        ...(s.name ? { name: s.name } : {}),
        ...(s.hidden ? { hidden: true } : {}),
      };
    }),
  };
}

/** The text of a project file, easy to read if there is room for it. Null if it could not be opened again. */
export function projectText(project: ProjectData, kits: Iterable<AnyKit>): string | null {
  const file = writeProject(project, kits);
  const readable = pretty(file, "", 140);
  const text = readable.length > MAX_FILE ? JSON.stringify(file) : readable;
  return text.length > MAX_FILE ? null : text;
}

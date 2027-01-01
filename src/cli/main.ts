// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { existsSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ScallionError, cost, fromShareCode, prepareKit, toShareCode, validateKit } from "../core/index.ts";
import type { Kit, Localized, Param, PreparedKit, Problem } from "../core/index.ts";
import { PartCache, partLooks, toCsv, toGlb, toJson, toObj } from "../export/index.ts";
import { builtinKits } from "../kits/index.ts";
import { ModelError, readModels } from "../models/index.ts";
import type { ModelLibrary } from "../models/index.ts";
import { createPartLibrary, partCatalog } from "../parts/index.ts";
import { PREVIEW_SIZE, PREVIEW_VIEWS, findFloating, renderPreview } from "../preview/index.ts";
import type { PreviewView } from "../preview/index.ts";
import { HELP } from "./help.ts";
import { Failure, buildSource, holdsStructures, isShareCode, problems, readJson, readSource, unknownKit } from "./source.ts";
import type { Built, Issue, Source } from "./source.ts";
import { setup } from "./setup.ts";

export type Output = { out(text: string): void; err(text: string): void };

class UsageError extends Error {}

/** Writes all files or none, and never replaces one by accident. */
function writeAll(files: { path: string; data: string | Uint8Array }[], force: boolean): void {
  checkTargets(files.map((f) => f.path), force);
  const written: string[] = [];
  for (const { path, data } of files) {
    const existed = existsSync(path);
    try {
      writeFileSync(path, data, { flag: force ? "w" : "wx" });
      if (!existed) written.push(path);
    } catch (e) {
      for (const p of written) rmSync(p, { force: true });
      const code = (e as NodeJS.ErrnoException).code;
      throw new Failure(`cannot write ${path}: ${code === "ENOENT" ? "the folder does not exist" : code === "EEXIST" ? "it already exists, use --force" : (e as Error).message}`);
    }
  }
}

function checkTargets(paths: readonly string[], force: boolean): void {
  if (new Set(paths.map((p) => resolve(p))).size !== paths.length) throw new UsageError("the same output file is given twice");
  if (force) return;
  const taken = paths.filter((p) => existsSync(p));
  if (taken.length) throw new Failure(`already exists, use --force to overwrite: ${taken.join(", ")}`);
}

/** What a path leads to, however it is written: also through links, short names or other capitals. */
function identity(path: string | URL): string | null {
  try {
    const info = statSync(path, { bigint: true });
    if (!info.isFile()) return null;
    // Some network drives have no numbers for files.
    return info.ino ? `${info.dev}:${info.ino}` : realpathSync.native(path);
  } catch {
    return null;
  }
}

/** What was read is somebody's work. Not even --force replaces it with a result. */
function protectInputs(inputs: readonly (string | URL | null | undefined)[], outputs: readonly string[]): void {
  const read = new Set(inputs.map((p) => (p ? identity(p) : null)));
  for (const path of outputs) {
    const id = identity(path);
    if (id !== null && read.has(id)) throw new UsageError(`${path} is read by this command and is not overwritten, not even with --force. Choose another name for --out`);
  }
}

type Values = {
  help?: boolean;
  version?: boolean;
  json?: boolean;
  force?: boolean;
  strict?: boolean;
  "no-textures"?: boolean;
  "no-labels"?: boolean;
  out?: string[];
  kits?: string[];
  mode?: string;
  look?: string;
  models?: string;
  separator?: string;
  lang?: string;
  shape?: string;
  tag?: string;
  view?: string;
  focus?: string;
  size?: string;
  ground?: string;
  skill?: boolean;
  write?: boolean;
  remove?: boolean;
};

/** Options that make sense for a command, besides --help, --version and --skill. */
const ALLOWED: Record<string, readonly string[]> = {
  list: ["json", "lang", "shape", "tag", "kits"],
  info: ["json", "lang", "kits"],
  validate: ["json", "kits", "models", "strict", "ground"],
  build: ["json", "lang", "kits", "out", "mode", "no-textures", "look", "models", "separator", "strict", "force", "view", "focus", "size", "no-labels", "ground"],
  parts: ["json", "lang", "models"],
  share: ["kits", "out", "force"],
  setup: ["write", "remove"],
};

function parse(args: string[]): { values: Values; positionals: string[] } {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" },
        json: { type: "boolean" },
        force: { type: "boolean", short: "f" },
        strict: { type: "boolean" },
        "no-textures": { type: "boolean" },
        "no-labels": { type: "boolean" },
        out: { type: "string", short: "o", multiple: true },
        kits: { type: "string", multiple: true },
        mode: { type: "string" },
        look: { type: "string" },
        models: { type: "string" },
        separator: { type: "string" },
        lang: { type: "string" },
        shape: { type: "string" },
        tag: { type: "string" },
        view: { type: "string" },
        focus: { type: "string" },
        size: { type: "string" },
        ground: { type: "string" },
        skill: { type: "boolean" },
        write: { type: "boolean" },
        remove: { type: "boolean" },
      },
    });
  } catch (e) {
    throw new UsageError((e as Error).message);
  }
}

function oneOf<T extends string>(option: string, value: string | undefined, allowed: readonly T[], fallback: T): T {
  if (value === undefined) return fallback;
  if (!(allowed as readonly string[]).includes(value)) throw new UsageError(`--${option} must be ${allowed.join(" or ")}, not "${value}"`);
  return value as T;
}

function loadKits(files: readonly string[]): Map<string, PreparedKit> {
  const kits = new Map<string, PreparedKit>();
  for (const kit of builtinKits) kits.set(kit.id, prepareKit(kit));
  for (const file of files) {
    const data = readJson(file);
    for (const [i, raw] of (Array.isArray(data) ? data : [data]).entries()) {
      const result = validateKit(raw);
      if (!result.ok) throw new Failure(`${file}${Array.isArray(data) ? `, kit ${i + 1}` : ""} is not a valid kit:\n${problems(result.errors)}`);
      kits.set(result.value.id, prepareKit(result.value));
    }
  }
  return kits;
}

/** Where the models lie, seen from src/cli and from dist/cli alike. */
const MODELS = new URL("../../models/models.glb", import.meta.url);

/** A file the user names has to be right. The one that comes with Scallion may be missing or damaged. */
function loadModels(values: Values, io: Output, standard: URL | null): ModelLibrary | null {
  const file = values.models ?? standard;
  if (file === null || (values.models === undefined && !existsSync(file))) return null;
  try {
    const models = readModels(readFileSync(file), { strict: values.models !== undefined });
    if (models.problems.length) io.err(`warning: models/models.glb has ${models.problems.length} problems, the first one: ${[models.problems[0].model, models.problems[0].message].filter(Boolean).join(": ")}`);
    return models;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (!(e instanceof ModelError) && code === undefined) throw e;
    const why = code === "ENOENT" ? "no such file" : (e as Error).message;
    if (values.models !== undefined) throw new Failure(`cannot use the models in ${values.models}: ${why}`);
    io.err(`warning: models/models.glb cannot be used, plain meshes are used instead: ${why}`);
    return null;
  }
}

function findKit(kits: Map<string, PreparedKit>, id: string): PreparedKit {
  const kit = kits.get(id);
  if (kit) return kit;
  throw new Failure(unknownKit(kits, id));
}

function describeParam(name: string, p: Param, text: (t: Localized | undefined, fallback: string) => string): string {
  const label = text(p.label, name);
  if (p.type === "boolean") return `${name} (${label}): true or false, default ${p.default}`;
  if (p.type === "choice") return `${name} (${label}): ${p.options.map((o) => o.value).join(" | ")}, default ${p.default}`;
  return `${name} (${label}): ${p.min} to ${p.max}${p.step ? ` in steps of ${p.step}` : ""}${p.unit ? ` ${p.unit}` : ""}, default ${p.default}`;
}

function table(rows: string[][]): string {
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return rows.map((r) => r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(widths[i]))).join("  ").trimEnd()).join("\n");
}

const kb = (n: number): string => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** A file name or a share code. */
const open = (source: string, kits: Map<string, PreparedKit>): Source => readSource(source, isShareCode(source) ? null : readJson(source), kits);

function refuse(source: string, errors: readonly Issue[], what: string): void {
  if (errors.length) throw new Failure(`${source}: ${what}:\n${errors.map((e) => `  ${e.message}`).join("\n")}`);
}

const groundOf = (values: Values): number => {
  if (values.ground === undefined) return 0;
  const ground = values.ground.trim() === "" ? NaN : Number(values.ground);
  if (!Number.isFinite(ground)) throw new UsageError(`--ground must be a height in metres, not "${values.ground}"`);
  return ground;
};

/** Hints that are no fault: they do not count for --strict. */
function notesOf(source: Source, built: readonly Built[], ground: number): string[] {
  const titles = new Map(built.map((b) => [b.number, b.title]));
  const floating = findFloating(built, { ground }).map((f) => `${titles.get(f.number)} hangs ${f.metres} m above the ground and touches nothing that stands on it (ground at ${ground} m, change it with --ground)`);
  return [...source.notes, ...(source.advice ? [source.advice] : []), ...floating];
}

const cm = (v: number): number => Math.round(v * 100) / 100 || 0;

/** Who is who in the picture: number, name, kit and the space it takes, in metres. */
function legendOf(built: readonly Built[], language: "en" | "de") {
  return built.map(({ number, name, kit: { kit }, layout: { bounds } }) => ({
    number,
    name: name ?? (language === "de" ? kit.name.de : undefined) ?? kit.name.en,
    kit: kit.id,
    extent: bounds && { min: bounds.min.map(cm), max: bounds.max.map(cm), size: bounds.min.map((v, k) => cm(bounds.max[k] - v)) },
  }));
}

function legendTable(legend: ReturnType<typeof legendOf>): string {
  const span = (e: (typeof legend)[number]["extent"], k: number): string => (e ? `${e.min[k]} to ${e.max[k]}` : "-");
  return table([["NO", "NAME", "KIT", "SIZE (m)", "X", "Y (up)", "Z"], ...legend.map((l) => [String(l.number), l.name.replace(/\s+/g, " "), l.kit, l.extent ? l.extent.size.join(" x ") : "nothing built", span(l.extent, 0), span(l.extent, 1), span(l.extent, 2)])]);
}

/** Parts of own kits whose mesh does not exist. */
function missingMeshes(built: readonly Built[], library: PartCache["library"]): Issue[] {
  return built.flatMap(({ number, title, name, kit: { kit }, layout, path }) =>
    layout.parts
      .filter((p) => !library.has(p.mesh))
      .map((p) => ({ structure: number, ...(name ? { name } : {}), kit: kit.id, path, message: `${title}: part "${p.part}": the part library has no mesh "${p.mesh}", see "scallion parts"; models made in Blender need --models <file.glb>` })),
  );
}

type PictureOptions = { view?: PreviewView; focus?: number; width?: number; height?: number; labels?: boolean };

function pictureOptions(values: Values, wanted: boolean): PictureOptions {
  for (const option of ["view", "focus", "size", "no-labels"] as const) if (values[option] !== undefined && !wanted) throw new UsageError(`--${option} is for pictures, add --out <file.png>`);
  const out: PictureOptions = { labels: !values["no-labels"] };
  if (values.view !== undefined) out.view = oneOf("view", values.view, PREVIEW_VIEWS, "corner");
  if (values.focus !== undefined) {
    if (!/^[1-9]\d{0,6}$/.test(values.focus)) throw new UsageError(`--focus must be the number of a structure, starting with 1, not "${values.focus}"`);
    out.focus = Number(values.focus);
  }
  if (values.size !== undefined) {
    const [width, height] = (/^(\d{1,5})x(\d{1,5})$/i.exec(values.size) ?? []).slice(1).map(Number);
    const { min, max, maxPixels } = PREVIEW_SIZE;
    if (!(Math.min(width, height) >= min && Math.max(width, height) <= max && width * height <= maxPixels)) {
      throw new UsageError(`--size must be width x height in pixels, e.g. 1232x924, each from ${min} to ${max} and together at most ${maxPixels}, not "${values.size}"`);
    }
    Object.assign(out, { width, height });
  }
  return out;
}

function build(name: string, values: Values, io: Output, standard: URL | null): number {
  const outs = values.out ?? [];
  if (!outs.length) throw new UsageError("build needs --out <file>, e.g. --out fence.glb");
  const mode = oneOf("mode", values.mode, ["merged", "instanced"], "merged");
  const separator = oneOf("separator", values.separator, [",", ";"], ",");
  // Without their texture the models would all be brown, and leaves would be boards.
  const look = oneOf("look", values.look, ["game", "plain"], values["no-textures"] ? "plain" : "game");
  const language = oneOf("lang", values.lang, ["en", "de"], "en");
  const ground = groundOf(values);
  const kinds = outs.map((path) => {
    const kind = extname(path).toLowerCase();
    if (![".png", ".glb", ".obj", ".json", ".csv"].includes(kind)) throw new UsageError(`${path}: use the ending .png, .glb, .obj, .json or .csv`);
    return { path, kind, side: kind === ".obj" ? path.slice(0, -4) : null };
  });
  const picture = pictureOptions(values, kinds.some((k) => k.kind === ".png"));
  for (const { path, side } of kinds) if (side !== null && outs.includes(`${side}.png`)) throw new UsageError(`${side}.png is also the name of the texture of ${path}, choose another name for one of them`);
  const force = values.force ?? false;
  protectInputs([name, ...(values.kits ?? []), values.models ?? standard], kinds.flatMap((k) => (k.side !== null ? [k.path, `${k.side}.mtl`, `${k.side}.png`] : [k.path])));
  checkTargets(kinds.flatMap((k) => (k.side !== null ? [k.path, `${k.side}.mtl`] : [k.path])), force);

  const source = open(name, loadKits(values.kits ?? []));
  const built = buildSource(source);
  const warnings = [...source.wrong, ...source.warnings];
  const notes = notesOf(source, built, ground);
  const legend = legendOf(built, language);
  /** For programs the whole report, also if nothing is written. */
  const report = (ok: boolean, files: { path: string; bytes: number }[]): void => {
    const structures = built.map((b, i) => ({ ...legend[i], hash: b.layout.hash, stats: b.layout.stats, cost: cost(b.layout, b.kit).resources }));
    io.out(JSON.stringify({ ok, files, structures, errors: source.errors, warnings, notes }, null, 2));
  };
  const check = (): void => {
    const strict = values.strict === true && warnings.length > 0;
    if (values.json && (source.errors.length || strict)) report(false, []);
    refuse(name, source.errors, "this cannot be built, nothing was written");
    if (strict) throw new Failure(`${warnings.length === 1 ? "there is 1 warning" : `there are ${warnings.length} warnings`} and --strict is set, nothing was written`);
  };
  if (!values.json) for (const w of warnings) io.err(`warning: ${w.message}`);
  if (!values.json) for (const note of notes) io.err(`note: ${note}`);
  check();
  if (!built.length) throw new Failure(`${name} has no structures to build`);

  const drawn = kinds.some((k) => [".png", ".glb", ".obj"].includes(k.kind));
  const models = drawn ? loadModels(values, io, standard) : null;
  if (values.look === "game" && drawn && !models) throw new Failure("there are no models for --look game, name a file with --models <file.glb>");
  const library = new PartCache(createPartLibrary({ models, look }));
  if (drawn) {
    source.errors.push(...missingMeshes(built, library.library));
    check();
  }
  const structures = built.map((b) => ({ kit: b.kit, layout: b.layout, number: b.number, name: b.name ?? (language === "de" ? b.kit.kit.name.de : undefined) }));
  const files = kinds.flatMap(({ path, kind, side }): { path: string; data: string | Uint8Array }[] => {
    if (kind === ".png") {
      const { png, notes: more } = renderPreview(structures, { models, look, ground, ...picture });
      notes.push(...more);
      if (!values.json) for (const note of more) io.err(`note: ${path}: ${note}`);
      return [{ path, data: png }];
    }
    if (kind === ".glb") return [{ path, data: toGlb(structures, { library, mode, looks: partLooks({ textures: !values["no-textures"], models }) }) }];
    if (kind === ".json") return [{ path, data: `${JSON.stringify(toJson(structures))}\n` }];
    // The byte order mark makes Excel read umlauts correctly.
    if (kind === ".csv") return [{ path, data: `\uFEFF${toCsv(structures, { language, separator })}` }];
    const { obj, mtl, image } = toObj(structures, { library, looks: partLooks({ models }), materialFile: basename(`${side}.mtl`), imageFile: basename(`${side}.png`) });
    return [{ path, data: obj }, { path: `${side}.mtl`, data: mtl }, ...(image ? [{ path: `${side}.png`, data: image }] : [])];
  });
  writeAll(files, force);

  if (values.json) report(true, files.map((f) => ({ path: f.path, bytes: Buffer.byteLength(f.data) })));
  else {
    const instances = built.reduce((n, b) => n + b.layout.stats.instances, 0);
    io.out(`${built.length === 1 ? "1 structure" : `${built.length} structures`}, ${instances} parts`);
    if (kinds.some((k) => k.kind === ".png")) io.out(legendTable(legend));
    for (const f of files) io.out(`wrote ${f.path} (${kb(Buffer.byteLength(f.data))})`);
  }
  return 0;
}

function validateStructures(file: string, data: unknown, values: Values, io: Output, standard: URL | null): number {
  const source = readSource(file, data, loadKits(values.kits ?? []));
  const built = buildSource(source);
  // Parts of built-in kits are always there, so the models are only read if it matters. --kits may
  // replace a built-in kit by another one with the same id.
  const own = built.filter((b) => !builtinKits.some((k) => k.id === b.kit.kit.id && prepareKit(k).hash === b.kit.hash));
  if (own.length) source.errors.push(...missingMeshes(own, createPartLibrary({ models: loadModels(values, io, standard) })));
  const errors = [...source.errors, ...source.wrong];
  const { kind, warnings } = source;
  const notes = notesOf(source, built, groundOf(values));
  const ok = !errors.length && !(values.strict && warnings.length);
  if (values.json) io.out(JSON.stringify({ file, kind, ok, errors, warnings, notes, structures: legendOf(built, "en") }, null, 2));
  else {
    if (errors.length) io.err(`${file} is not a valid ${kind}:\n${errors.map((e) => `  ${e.message}`).join("\n")}`);
    for (const w of warnings) io.err(`warning: ${w.message}`);
    for (const note of notes) io.err(`note: ${note}`);
    if (ok) io.out(`${file} is a valid ${kind}`);
    else if (!errors.length) io.err(`${file} has warnings and --strict is set`);
  }
  return ok ? 0 : 1;
}

function validate(file: string, values: Values, io: Output, standard: URL | null): number {
  const data = isShareCode(file) ? null : readJson(file);
  if (isShareCode(file) || holdsStructures(data)) return validateStructures(file, data, values, io, standard);
  const errors: Problem[] = [];
  const list = Array.isArray(data) ? data : [data];
  if (!list.length) errors.push({ path: "", message: "the list is empty" });
  const library = createPartLibrary({ models: loadModels(values, io, standard) });
  list.forEach((raw, i) => {
    const at = Array.isArray(data) ? `[${i}]` : "";
    const result = validateKit(raw);
    if (!result.ok) errors.push(...result.errors.map((e) => ({ ...e, path: [at, e.path].filter(Boolean).join(".") })));
    else {
      for (const [name, def] of Object.entries(result.value.parts)) {
        if (!library.has(def.mesh)) errors.push({ path: [at, `parts.${name}.mesh`].filter(Boolean).join("."), message: `the part library has no mesh "${def.mesh}", see "scallion parts"; models made in Blender need --models <file.glb>` });
      }
    }
  });
  if (values.json) io.out(JSON.stringify({ file, kind: "kit", ok: !errors.length, errors, warnings: [], notes: [] }, null, 2));
  else if (errors.length) io.err(`${file} is not a valid kit:\n${problems(errors)}`);
  else io.out(`${file} is a valid kit`);
  return errors.length ? 1 : 0;
}

function share(args: string[], values: Values, io: Output): number {
  const [action, value, ...rest] = args;
  if ((action !== "encode" && action !== "decode") || !value || rest.length) throw new UsageError("use: share encode <file.json> or share decode <code>");
  const outs = values.out ?? [];
  if (outs.length > 1) throw new UsageError("share takes only one --out");
  protectInputs([value, ...(values.kits ?? [])], outs);
  let text: string;
  if (action === "encode") {
    const source = open(value, loadKits(values.kits ?? []));
    for (const w of [...source.wrong, ...source.warnings]) io.err(`warning: ${w.message}`);
    for (const note of source.notes) io.err(`note: ${note}`);
    refuse(value, source.errors, "this has no share code");
    if (!source.entries.length) throw new Failure(`${value} has no structures`);
    if (source.entries.length > 1) throw new Failure("a share code holds one structure, the file has several");
    text = toShareCode(source.entries[0].placement);
  } else {
    const result = fromShareCode(value);
    if (!result.ok) throw new Failure(`not a valid share code:\n${problems(result.errors)}`);
    text = JSON.stringify(result.value, null, 2);
  }
  if (outs[0] === undefined) io.out(text);
  else {
    writeAll([{ path: outs[0], data: `${text}\n` }], values.force ?? false);
    io.out(`wrote ${outs[0]}`);
  }
  return 0;
}

function list(values: Values, io: Output, text: (t: Localized | undefined, fallback: string) => string): number {
  const shape = values.shape === undefined ? null : oneOf("shape", values.shape, ["line", "face", "area", "spot"], "line");
  const kits: Kit[] = [...loadKits(values.kits ?? []).values()].map((k) => k.kit).filter((k) => (!shape || k.shape === shape) && (!values.tag || k.tags?.includes(values.tag)));
  if (values.json) io.out(JSON.stringify(kits.map((k) => ({ id: k.id, version: k.version, shape: k.shape, name: k.name, description: k.description, tags: k.tags ?? [] })), null, 2));
  else if (!kits.length) io.out("no kits found");
  else io.out(table([["ID", "SHAPE", "VERSION", "NAME"], ...kits.map((k) => [k.id, k.shape, k.version, text(k.name, k.id)])]));
  return 0;
}

function info(id: string, values: Values, io: Output, text: (t: Localized | undefined, fallback: string) => string): number {
  const ready = findKit(loadKits(values.kits ?? []), id);
  const { kit } = ready;
  if (values.json) {
    io.out(JSON.stringify({ hash: ready.hash, ...kit }, null, 2));
    return 0;
  }
  const lines = [`${text(kit.name, kit.id)} (${kit.id} ${kit.version}, content ${ready.hash})`];
  if (kit.description) lines.push(text(kit.description, ""));
  lines.push(`Shape: ${kit.shape}${kit.defaultSize ? `, usual size ${kit.defaultSize.join(" x ")} m` : ""}`);
  if (kit.tags?.length) lines.push(`Tags: ${kit.tags.join(", ")}`);
  const params = Object.entries(kit.params ?? {});
  lines.push("", params.length ? "Parameters:" : "No parameters.");
  for (const [name, p] of params) lines.push(`  ${describeParam(name, p, text)}`);
  const defs = Object.values(kit.parts);
  const resources = new Set(defs.flatMap((p) => Object.keys(p.cost ?? {})));
  lines.push("", defs.length ? `Parts: ${defs.length}, made from the meshes ${[...new Set(defs.map((p) => p.mesh))].join(", ")}` : "No parts, surfaces only.");
  if (resources.size) lines.push(`Building it costs: ${[...resources].join(", ")}`);
  if (defs.length) lines.push("Sizes and costs of all parts: add --json");
  io.out(lines.join("\n"));
  return 0;
}

function parts(values: Values, io: Output, text: (t: Localized | undefined, fallback: string) => string, standard: URL | null): number {
  const models = loadModels(values, io, standard);
  // Models with a name of their own come after the built-in meshes.
  const own = (models?.meshes ?? []).filter((m) => !partCatalog.some((p) => p.mesh === m.mesh));
  if (values.json) {
    const list = partCatalog.map((p) => (models?.has(p.mesh) ? { ...p, model: models.info(p.mesh) } : p));
    io.out(JSON.stringify([...list, ...own.map((m) => ({ ...m, variants: m.variants.length, model: m }))], null, 2));
    return 0;
  }
  const count = (mesh: string): string => String(models?.models(mesh).length || "-");
  const rows = [...partCatalog, ...own].map((p) => [p.mesh, p.group, p.size.join(" x "), p.material, ...(models ? [count(p.mesh)] : []), text(p.name, p.mesh)]);
  io.out(table([["MESH", "GROUP", "SIZE (m)", "MATERIAL", ...(models ? ["MODELS"] : []), "NAME"], ...rows]));
  return 0;
}

function version(): string {
  const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };
  return pkg.version;
}

/** The guide for AI agents. Like the models it lies next to src and dist. */
const GUIDE = new URL("../../skills/scallion/SKILL.md", import.meta.url);

/** The head of the file is for programs that collect such guides; readers get the folder instead. */
function guide(): string {
  const text = readFileSync(GUIDE, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "").replace(/^(<!--.*-->\n)+/, "").trim();
  return `Guide to Scallion ${version()}. Names of files in it, such as references/shapes.md, start in this folder:\n${fileURLToPath(new URL(".", GUIDE))}\n\n${text}`;
}

function prepare(folders: string[], values: Values, io: Output): number {
  if (folders.length > 1) throw new UsageError("setup takes at most one folder");
  if (values.write && values.remove) throw new UsageError("use either --write or --remove");
  io.out(setup(resolve(folders[0] ?? "."), values.write ? "write" : values.remove ? "remove" : "show"));
  return 0;
}

function run(args: string[], io: Output, standard: URL | null): number {
  const { values, positionals } = parse(args);
  const [command, ...rest] = positionals;
  if (values.version) {
    io.out(version());
    return 0;
  }
  if (values.help || command === "help") {
    io.out(HELP);
    return 0;
  }
  if (values.skill) {
    io.out(guide());
    return 0;
  }
  if (command === undefined) throw new UsageError("no command given");
  if (!Object.hasOwn(ALLOWED, command)) throw new UsageError(`unknown command "${command}"`);
  for (const option of Object.keys(values)) if (!ALLOWED[command].includes(option)) throw new UsageError(`--${option} does nothing for "${command}"`);
  const language = oneOf("lang", values.lang, ["en", "de"], "en");
  const text = (t: Localized | undefined, fallback: string): string => (language === "de" ? (t?.de ?? t?.en) : t?.en) ?? fallback;
  const single = (what: string): string => {
    if (rest.length !== 1) throw new UsageError(`${command} needs exactly one ${what}`);
    return rest[0];
  };
  if ((command === "list" || command === "parts") && rest.length) throw new UsageError(`${command} takes no "${rest[0]}"`);
  switch (command) {
    case "list": return list(values, io, text);
    case "info": return info(single("kit id"), values, io, text);
    case "validate": return validate(single("file or share code"), values, io, standard);
    case "build": return build(single("placement file or share code"), values, io, standard);
    case "parts": return parts(values, io, text, standard);
    case "setup": return prepare(rest, values, io);
    default: return share(rest, values, io);
  }
}

/** Runs one command and returns the exit code. `models` is the file used without --models, if it exists. */
export function main(args: string[], output: Output, models: URL | null = MODELS): number {
  // Names in kits may come from strangers: no control characters for the terminal.
  const clean = (t: string): string => t.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");
  const io: Output = { out: (t) => output.out(clean(t)), err: (t) => output.err(clean(t)) };
  try {
    return run(args, io, models);
  } catch (e) {
    if (e instanceof UsageError) {
      io.err(`scallion: ${e.message}\nRun "scallion --help" for help.`);
      return 2;
    }
    if (e instanceof Failure) io.err(`scallion: ${e.message}`);
    else if (e instanceof ScallionError) io.err(`scallion: ${e.message.split(":")[0]}\n${problems(e.errors)}`);
    else throw e;
    return 1;
  }
}

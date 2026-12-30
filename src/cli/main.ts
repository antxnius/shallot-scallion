// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { parseArgs } from "node:util";
import {
  ScallionError,
  cost,
  createPlacement,
  fromShareCode,
  generatePlacement,
  prepareKit,
  toShareCode,
  validateKit,
  validatePlacement,
} from "../core/index.ts";
import type { Kit, Localized, Param, Placement, PreparedKit, Problem, Shape } from "../core/index.ts";
import { PartCache, partLooks, toCsv, toGlb, toJson, toObj } from "../export/index.ts";
import type { Structure } from "../export/index.ts";
import { builtinKits } from "../kits/index.ts";
import { ModelError, readModels } from "../models/index.ts";
import type { ModelLibrary } from "../models/index.ts";
import { createPartLibrary, partCatalog } from "../parts/index.ts";

export type Output = { out(text: string): void; err(text: string): void };

const HELP = `scallion - fences, walls, paths and roofs from a line, a face or an area

Usage:
  scallion list                         all kits (--shape line|face|area|spot, --tag <tag>)
  scallion info <kit>                   parameters and parts of a kit
  scallion validate <file.json>         check a kit or a placement
  scallion build <placement> --out <f>  write .glb, .obj, .json or .csv; repeat --out for several
  scallion parts                        meshes of the part library
  scallion share encode <file.json>     placement to share code
  scallion share decode <code>          share code to placement (--out <file.json> to save it)

<placement> is a JSON file or a share code. The shortest file is
  { "kit": "<id>", "shape": { "type": "line", "points": [[0,0,0],[10,0,0]] } }
"params" and "seed" may be added; a list or { "structures": [...] } builds several at once.

Options:
  --kits <file.json>   load own kits too (one kit or a list); may be repeated
  --mode <mode>        GLB: "merged" (default) or "instanced" (EXT_mesh_gpu_instancing)
  --no-textures        GLB: plain colours instead of textures
  --look <game|plain>  GLB, OBJ: models made in Blender (default, if they are there) or plain meshes
  --models <file.glb>  use this file with models instead of models/models.glb
  --separator <char>   CSV: "," (default) or ";"
  --lang <en|de>       language of kit and part names
  --json               machine-readable output for list, info, parts, validate and build
  --strict             build: fail if there are warnings
  --force              overwrite existing files
  --version, --help

Exit codes: 0 fine, 1 failed or not valid, 2 wrong usage`;

const MAX_FILE = 32 * 1024 * 1024;

class UsageError extends Error {}
class Failure extends Error {}

const problems = (errors: readonly Problem[]): string => errors.map((e) => `  ${e.path || "(whole file)"}: ${e.message}`).join("\n");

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

function readJson(file: string): unknown {
  const text = readText(file);
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Failure(`${file} is not valid JSON: ${(e as Error).message}`);
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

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
  if (new Set(paths).size !== paths.length) throw new UsageError("the same output file is given twice");
  if (force) return;
  const taken = paths.filter((p) => existsSync(p));
  if (taken.length) throw new Failure(`already exists, use --force to overwrite: ${taken.join(", ")}`);
}

type Values = {
  help?: boolean;
  version?: boolean;
  json?: boolean;
  force?: boolean;
  strict?: boolean;
  "no-textures"?: boolean;
  out?: string[];
  kits?: string[];
  mode?: string;
  look?: string;
  models?: string;
  separator?: string;
  lang?: string;
  shape?: string;
  tag?: string;
};

/** Options that make sense for a command, besides --help and --version. */
const ALLOWED: Record<string, readonly string[]> = {
  list: ["json", "lang", "shape", "tag", "kits"],
  info: ["json", "lang", "kits"],
  validate: ["json", "kits", "models"],
  build: ["json", "lang", "kits", "out", "mode", "no-textures", "look", "models", "separator", "strict", "force"],
  parts: ["json", "lang", "models"],
  share: ["kits", "out", "force"],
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
        out: { type: "string", short: "o", multiple: true },
        kits: { type: "string", multiple: true },
        mode: { type: "string" },
        look: { type: "string" },
        models: { type: "string" },
        separator: { type: "string" },
        lang: { type: "string" },
        shape: { type: "string" },
        tag: { type: "string" },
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
  const near = [...kits.keys()].filter((k) => k.includes(id) || id.includes(k)).slice(0, 5);
  throw new Failure(`unknown kit "${id}"${near.length ? `, did you mean ${near.join(", ")}?` : ""} Run "scallion list" to see all; own kits need --kits <file>`);
}

function toPlacement(value: unknown, kits: Map<string, PreparedKit>, where: string): Placement {
  if (!isObject(value)) throw new Failure(`${where}: expected an object with "kit" and "shape"`);
  if (typeof value.kit !== "string") throw new Failure(`${where}: "kit" is missing`);
  if (!("kitHash" in value) && !("kitVersion" in value)) {
    // Hand-written: no version and hash, so it always uses the kit at hand.
    const unknown = Object.keys(value).filter((k) => !["kit", "shape", "params", "seed", "name"].includes(k));
    if (unknown.length) throw new Failure(`${where}: unknown field "${unknown[0]}"`);
    const { params = {}, seed = 0 } = value;
    if (!isObject(params)) throw new Failure(`${where}: "params" must be an object`);
    if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new Failure(`${where}: "seed" must be a whole number from 0 to 4294967295`);
    return createPlacement(findKit(kits, value.kit), value.shape as Shape, { params: params as Placement["params"], seed });
  }
  const { name: _name, ...rest } = value;
  const result = validatePlacement(rest);
  if (!result.ok) throw new Failure(`${where} is not a valid placement:\n${problems(result.errors)}`);
  return result.value;
}

type Source = { placement: Placement; name?: string };

function readPlacements(source: string, kits: Map<string, PreparedKit>): Source[] {
  if (!existsSync(source) && /^[A-Za-z0-9_-]{16,}$/.test(source)) {
    const result = fromShareCode(source);
    if (!result.ok) throw new Failure(`there is no file with this name, and as a share code it is not valid:\n${problems(result.errors)}`);
    return [{ placement: result.value }];
  }
  const data = readJson(source);
  const list = isObject(data) && Array.isArray(data.structures) ? data.structures : Array.isArray(data) ? data : null;
  const read = (v: unknown, where: string): Source => {
    // Files written by "build --out x.json" keep the placement in a field of its own.
    const inner = isObject(v) && isObject(v.placement) ? v.placement : v;
    const name = isObject(v) && typeof v.name === "string" ? v.name : undefined;
    return { placement: toPlacement(inner, kits, where), name };
  };
  if (!list) return [read(data, source)];
  if (!list.length) throw new Failure(`${source} has no structures`);
  return list.map((v, i) => read(v, `${source}, structure ${i + 1}`));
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

function build(source: string, values: Values, io: Output, standard: URL | null): number {
  const outs = values.out ?? [];
  if (!outs.length) throw new UsageError("build needs --out <file>, e.g. --out fence.glb");
  const mode = oneOf("mode", values.mode, ["merged", "instanced"], "merged");
  const separator = oneOf("separator", values.separator, [",", ";"], ",");
  // Without their texture the models would all be brown, and leaves would be boards.
  const look = oneOf("look", values.look, ["game", "plain"], values["no-textures"] ? "plain" : "game");
  const language = oneOf("lang", values.lang, ["en", "de"], "en");
  const kinds = outs.map((path) => {
    const kind = extname(path).toLowerCase();
    if (![".glb", ".obj", ".json", ".csv"].includes(kind)) throw new UsageError(`${path}: use the ending .glb, .obj, .json or .csv`);
    return { path, kind, side: kind === ".obj" ? path.slice(0, -4) : null };
  });
  const force = values.force ?? false;
  checkTargets(kinds.flatMap((k) => (k.side !== null ? [k.path, `${k.side}.mtl`] : [k.path])), force);

  const kits = loadKits(values.kits ?? []);
  const structures: Structure[] = readPlacements(source, kits).map(({ placement, name }) => {
    const kit = findKit(kits, placement.kit);
    return { kit, name: name ?? (language === "de" ? kit.kit.name.de : undefined), layout: generatePlacement(kit, placement) };
  });
  const warnings = structures.flatMap((s) => s.layout.warnings.map((w) => ({ structure: s.name ?? prepareKit(s.kit).kit.name.en, ...w })));
  if (!values.json) for (const w of warnings) io.err(`warning: ${w.structure}: ${w.message}${w.count > 1 ? ` (${w.count} times)` : ""}`);
  if (values.strict && warnings.length) throw new Failure(`${warnings.length} warnings and --strict is set, nothing was written`);

  const drawn = kinds.some((k) => k.kind === ".glb" || k.kind === ".obj");
  const models = drawn ? loadModels(values, io, standard) : null;
  if (values.look === "game" && drawn && !models) throw new Failure("there are no models for --look game, name a file with --models <file.glb>");
  const library = new PartCache(createPartLibrary({ models, look }));
  const files = kinds.flatMap(({ path, kind, side }): { path: string; data: string | Uint8Array }[] => {
    if (kind === ".glb") return [{ path, data: toGlb(structures, { library, mode, looks: partLooks({ textures: !values["no-textures"], models }) }) }];
    if (kind === ".json") return [{ path, data: `${JSON.stringify(toJson(structures))}\n` }];
    // The byte order mark makes Excel read umlauts correctly.
    if (kind === ".csv") return [{ path, data: `\uFEFF${toCsv(structures, { language, separator })}` }];
    const { obj, mtl, image } = toObj(structures, { library, looks: partLooks({ models }), materialFile: basename(`${side}.mtl`), imageFile: basename(`${side}.png`) });
    return [{ path, data: obj }, { path: `${side}.mtl`, data: mtl }, ...(image ? [{ path: `${side}.png`, data: image }] : [])];
  });
  writeAll(files, force);

  const instances = structures.reduce((n, s) => n + s.layout.stats.instances, 0);
  if (values.json) {
    const report = {
      files: files.map((f) => ({ path: f.path, bytes: Buffer.byteLength(f.data) })),
      structures: structures.map((s) => ({ kit: s.layout.kit, hash: s.layout.hash, stats: s.layout.stats, cost: cost(s.layout, s.kit).resources })),
      warnings,
    };
    io.out(JSON.stringify(report, null, 2));
  } else {
    io.out(`${structures.length === 1 ? "1 structure" : `${structures.length} structures`}, ${instances} parts`);
    for (const f of files) io.out(`wrote ${f.path} (${kb(Buffer.byteLength(f.data))})`);
  }
  return 0;
}

function validate(file: string, values: Values, io: Output, standard: URL | null): number {
  const data = readJson(file);
  let kind = "kit";
  let errors: Problem[] = [];
  if (isObject(data) && !("root" in data) && ("kit" in data || "structures" in data)) {
    kind = "placement";
    try {
      const kits = loadKits(values.kits ?? []);
      for (const { placement } of readPlacements(file, kits)) generatePlacement(findKit(kits, placement.kit), placement);
    } catch (e) {
      if (e instanceof ScallionError) errors = e.errors;
      else if (e instanceof Failure) errors = [{ path: "", message: e.message }];
      else throw e;
    }
  } else {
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
  }
  if (values.json) io.out(JSON.stringify({ file, kind, ok: !errors.length, errors }, null, 2));
  else if (errors.length) io.err(`${file} is not a valid ${kind}:\n${problems(errors)}`);
  else io.out(`${file} is a valid ${kind}`);
  return errors.length ? 1 : 0;
}

function share(args: string[], values: Values, io: Output): number {
  const [action, value, ...rest] = args;
  if ((action !== "encode" && action !== "decode") || !value || rest.length) throw new UsageError("use: share encode <file.json> or share decode <code>");
  const outs = values.out ?? [];
  if (outs.length > 1) throw new UsageError("share takes only one --out");
  let text: string;
  if (action === "encode") {
    const list = readPlacements(value, loadKits(values.kits ?? []));
    if (list.length > 1) throw new Failure("a share code holds one structure, the file has several");
    text = toShareCode(list[0].placement);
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
    case "validate": return validate(single("file"), values, io, standard);
    case "build": return build(single("placement file or share code"), values, io, standard);
    case "parts": return parts(values, io, text, standard);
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

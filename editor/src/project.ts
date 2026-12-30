// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The project: what the user has built. Plain, immutable data; every change makes a new object.

import { ScallionError, defaultParams, prepareKit, resolveParams, validateKit, validateShape } from "../../src/index.ts";
import type { Kit, Params, PreparedKit, Problem, Shape } from "../../src/index.ts";
import { builtinKits } from "../../src/kits/index.ts";

export type Item = {
  readonly id: string;
  readonly kit: string;
  /** Heights are measured from the ground, so a project works with and without hills. */
  readonly shape: Shape;
  readonly params: Params;
  readonly seed: number;
  readonly name?: string;
  readonly hidden?: boolean;
};

export type Project = {
  readonly name: string;
  readonly terrain: "flat" | "hills";
  readonly light: "day" | "evening";
  /** Kits made by the user. */
  readonly kits: readonly Kit[];
  readonly items: readonly Item[];
};

export const MAX_ITEMS = 500;
export const MAX_OWN_KITS = 100;
/** Largest project file or unpacked link in characters. */
export const MAX_FILE = 5_000_000;

export const emptyProject = (): Project => ({ name: "", terrain: "flat", light: "day", kits: [], items: [] });

let counter = 0;
export function newId(): string {
  counter += 1;
  return `s${Date.now().toString(36)}${counter.toString(36)}`;
}

export function newSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

// ---------------------------------------------------------------------------------------------
// Kits

const prepared = new WeakMap<object, PreparedKit>();

/** Validated kits are cached by object, as generation needs them many times a second. */
export function ready(kit: Kit): PreparedKit {
  let p = prepared.get(kit);
  if (!p) {
    p = prepareKit(kit);
    prepared.set(kit, p);
  }
  return p;
}

const builtin = new Map(builtinKits.map((k) => [k.id, k]));

export function findKit(project: Project, id: string): Kit | undefined {
  return builtin.get(id) ?? project.kits.find((k) => k.id === id);
}

export function allKits(project: Project): Kit[] {
  return [...project.kits, ...builtinKits];
}

export function isBuiltin(id: string): boolean {
  return builtin.has(id);
}

/** A free kit id made from a wanted one. */
export function freeKitId(project: Project, wanted: string): string {
  const base = wanted.replace(/-copy\d*$/, "").slice(0, 50);
  for (let i = 1; ; i++) {
    const id = `${base}-copy${i === 1 ? "" : i}`;
    if (!findKit(project, id)) return id;
  }
}

export function makeItem(kit: Kit, shape: Shape, seed: number, params: Params = defaultParams(ready(kit).kit)): Item {
  return { id: newId(), kit: kit.id, shape, params, seed };
}

// ---------------------------------------------------------------------------------------------
// Limits

export type Refusal = { key: "tooMany" | "tooManyOpenings" | "tooManyHoles" | "tooManyPoints" | "tooLarge" | "shapeBad"; n: number };

function refusalOf({ path, code, values }: Problem): Refusal {
  const n = Number(values?.max ?? 0);
  if (code === "too-many") return { key: path === "openings" ? "tooManyOpenings" : path === "holes" ? "tooManyHoles" : "tooManyPoints", n };
  return { key: code === "too-large" || code === "out-of-range" ? "tooLarge" : "shapeBad", n };
}

/**
 * Why a change must not be made: a project that breaks these limits could not be opened again.
 * Only shapes that are new are looked at.
 */
export function refuse(before: Project, after: Project): Refusal | null {
  if (after.items === before.items) return null;
  if (after.items.length > MAX_ITEMS && after.items.length > before.items.length) return { key: "tooMany", n: MAX_ITEMS };
  const known = new Set(before.items.map((i) => i.shape));
  for (const { shape } of after.items) {
    if (known.has(shape)) continue;
    const result = validateShape(shape);
    if (!result.ok) return refusalOf(result.errors[0]);
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Files and links

export type Loaded = { project: Project; /** Things that could not be taken over completely. */ skipped: number; changedKits: string[] };

export function toFile(project: Project): unknown {
  return {
    format: "scallion-project",
    version: 1,
    name: project.name,
    terrain: project.terrain,
    light: project.light,
    kits: project.kits,
    structures: project.items.map((i) => {
      const kit = findKit(project, i.kit);
      return {
        kit: i.kit,
        kitVersion: kit?.version,
        kitHash: kit ? ready(kit).hash : undefined,
        shape: i.shape,
        params: i.params,
        seed: i.seed,
        ...(i.name ? { name: i.name } : {}),
        ...(i.hidden ? { hidden: true } : {}),
      };
    }),
  };
}

/** The text of a project file, easy to read if there is room for it. Null if it could not be opened again. */
export function projectText(project: Project): string | null {
  const file = toFile(project);
  const readable = JSON.stringify(file, null, 1);
  const text = readable.length > MAX_FILE ? JSON.stringify(file) : readable;
  return text.length > MAX_FILE ? null : text;
}

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Read a project from untrusted data. Broken structures are left out, a wrong file throws. */
export function fromFile(value: unknown): Loaded {
  if (!isObject(value) || value.format !== "scallion-project") throw new ScallionError("not a project", []);
  const kits: Kit[] = [];
  let skipped = 0;
  for (const raw of (Array.isArray(value.kits) ? value.kits : []).slice(0, MAX_OWN_KITS)) {
    const result = validateKit(raw);
    if (result.ok && !builtin.has(result.value.id) && !kits.some((k) => k.id === result.value.id)) kits.push(result.value);
    else skipped++;
  }
  const project: Project = {
    name: text(value.name, 80),
    terrain: value.terrain === "hills" ? "hills" : "flat",
    light: value.light === "evening" ? "evening" : "day",
    kits,
    items: [],
  };
  const structures = Array.isArray(value.structures) ? value.structures : [];
  skipped += Math.max(0, structures.length - MAX_ITEMS);
  const items: Item[] = [];
  const changed = new Set<string>();
  for (const raw of structures.slice(0, MAX_ITEMS)) {
    const kit = isObject(raw) && typeof raw.kit === "string" ? findKit(project, raw.kit) : undefined;
    const shape = isObject(raw) ? validateShape(raw.shape) : null;
    if (!isObject(raw) || !kit || !shape?.ok || shape.value.type !== kit.shape) {
      skipped++;
      continue;
    }
    if (typeof raw.kitHash === "string" && raw.kitHash !== ready(kit).hash) changed.add(kit.id);
    const seed = typeof raw.seed === "number" && Number.isInteger(raw.seed) && raw.seed >= 0 && raw.seed <= 0xffffffff ? raw.seed : 0;
    const name = text(raw.name, 80);
    items.push({
      id: newId(),
      kit: kit.id,
      shape: shape.value,
      params: resolveParams(ready(kit).kit, raw.params).params,
      seed,
      ...(name ? { name } : {}),
      ...(raw.hidden === true ? { hidden: true } : {}),
    });
  }
  return { project: { ...project, items }, skipped, changedKits: [...changed] };
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, through: ReadableWritablePair<Uint8Array, BufferSource>, max: number): Promise<Uint8Array> {
  const reader = new Blob([bytes]).stream().pipeThrough(through as ReadableWritablePair<Uint8Array, Uint8Array<ArrayBuffer>>).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new Error("too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

const LINK = "#p=";

/** The whole project as the part of a link after "#". It never reaches a server. */
export async function toFragment(project: Project): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(toFile(project)));
  const packed = await pipe(bytes, new CompressionStream("deflate-raw"), MAX_FILE);
  let binary = "";
  for (const b of packed) binary += String.fromCharCode(b);
  return LINK + btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** The part of a pasted text that holds a whole project, or null. Mail programs may have broken the line. */
export function fragmentIn(text: string): string | null {
  const at = text.indexOf(LINK);
  return at < 0 ? null : text.slice(at).replace(/\s+/g, "");
}

export async function fromFragment(fragment: string): Promise<Loaded | null> {
  if (!fragment.startsWith(LINK)) return null;
  const binary = atob(fragment.slice(LINK.length).replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const plain = await pipe(bytes, new DecompressionStream("deflate-raw"), MAX_FILE);
  return fromFile(JSON.parse(new TextDecoder().decode(plain)));
}

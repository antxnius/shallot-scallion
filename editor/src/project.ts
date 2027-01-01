// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The project: what the user has built. Plain, immutable data; every change makes a new object.

import { defaultParams, validateShape } from "../../src/index.ts";
import type { Kit, Params, Problem, Shape } from "../../src/index.ts";
import { builtinKits } from "../../src/kits/index.ts";
import { MAX_FILE, MAX_STRUCTURES, projectText as textOf, readProject, ready, writeProject } from "../../src/project/index.ts";
import type { ProjectData, ProjectStructure } from "../../src/project/index.ts";

// The file itself is read and written in src/project, which the command line and games use too.
export { MAX_FILE, MAX_OWN_KITS, ready } from "../../src/project/index.ts";

export type Item = ProjectStructure & { readonly id: string };

export type Project = Omit<ProjectData, "structures"> & { readonly items: readonly Item[] };

export const MAX_ITEMS = MAX_STRUCTURES;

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

const dataOf = ({ items, ...rest }: Project): ProjectData => ({ ...rest, structures: items });

export function toFile(project: Project): unknown {
  return writeProject(dataOf(project), builtinKits);
}

/** The text of a project file, easy to read if there is room for it. Null if it could not be opened again. */
export function projectText(project: Project): string | null {
  return textOf(dataOf(project), builtinKits);
}

/** Read a project from untrusted data. Broken structures are left out, a wrong file throws. */
export function fromFile(value: unknown): Loaded {
  const { project, problems, places } = readProject(value, builtinKits);
  const { structures, ...rest } = project;
  const skipped = problems.reduce((n, p) => n + (p.leftOut ? (p.count ?? 1) : 0), 0);
  const kitOf = new Map(places.map((place, i) => [place, structures[i].kit]));
  const changed = new Set(problems.filter((p) => p.kind === "changed-kit").map((p) => kitOf.get(p.structure!)!));
  return { project: { ...rest, items: structures.map((s) => ({ id: newId(), ...s })) }, skipped, changedKits: [...changed] };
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

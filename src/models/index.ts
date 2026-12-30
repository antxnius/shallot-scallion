// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Models made in Blender, by the names that kits use. See docs/SPEC.md for what a file has to contain.

import type { Axis, Localized, PartCollider, PartDef, PartMesh, Range, Vec3 } from "../core/types.ts";
import { partInfo } from "../parts/catalog.ts";
import { fitModel } from "./fit.ts";
import { ModelError, readModelFile } from "./glb.ts";
import type { Model, ModelProblem, ReadOptions } from "./glb.ts";
import type { PngImage, SheetMaterial } from "./sheet.ts";

export { fitModel, ModelError, readModelFile };
export type { Model, ModelFile, ModelProblem, ReadOptions } from "./glb.ts";
export { readPng } from "./glb.ts";
export { isSheet, SHEET, SHEET_CUT } from "./sheet.ts";
export type { PngImage, SheetMaterial } from "./sheet.ts";

export type ModelInfo = {
  mesh: string;
  name: Localized;
  group: string;
  /** Size it was made in; other sizes are fitted. */
  size: Vec3;
  axis: Axis;
  material: SheetMaterial;
  /** Names of the variants in their order. A mesh without variants has one empty name. */
  variants: readonly string[];
  collider?: PartCollider;
  tolerance?: Range;
};

export type ModelLibrary = {
  /** All mesh names, in the order of the file. */
  readonly meshes: readonly ModelInfo[];
  has(mesh: string): boolean;
  info(mesh: string): ModelInfo | undefined;
  models(mesh: string): readonly Model[];
  /**
   * The model for a part definition, fitted to its size. Null if there is none with these options,
   * or if it would have to be scaled too far. `force` takes the nearest one anyway.
   */
  build(def: PartDef, force?: boolean): PartMesh | null;
  /** The picture that all models share. */
  readonly sheet: PngImage | null;
  /** What was wrong with the file. Always empty in strict mode. */
  readonly problems: readonly ModelProblem[];
};

/** Options that change what a thing is, with the words that may stand in the name of a variant. */
const CHOICES: Record<string, readonly string[]> = {
  top: ["flat", "point", "bevel", "slant", "round"],
  open: ["open"],
  filled: ["none", "apples", "bread", "cabbage"],
  kind: ["cabbage", "grain", "apples", "bread", "turnips"],
  stripes: ["red", "blue", "green", "ochre", "none"],
};
/** Options of which any model will do. */
const MINOR = new Set(["top"]);

/** "grain2" and "grain.2" are the words "grain" and "2". */
const wordsOf = (variant: string): string[] => variant.toLowerCase().match(/[a-z]+|\d+/g) ?? [];

/** The variants that show what the options ask for. */
function choose(models: readonly Model[], def: PartDef): readonly Model[] {
  let left = models;
  for (const [option, normal] of Object.entries(partInfo(def.mesh)?.options ?? {})) {
    if (!Object.hasOwn(CHOICES, option)) continue;
    const wanted = def.options?.[option] ?? normal;
    const word = typeof wanted === "string" ? wanted : wanted ? option : "";
    const named = (m: Model): string | undefined => wordsOf(m.variant).find((w) => CHOICES[option].includes(w));
    const exact = left.filter((m) => named(m) === word);
    // A variant without such a word is the usual form.
    const usual = left.filter((m) => named(m) === undefined);
    if (exact.length) left = exact;
    else if (wanted === normal || MINOR.has(option)) left = usual.length ? usual : MINOR.has(option) ? left : [];
    else return [];
  }
  return left;
}

/** Puts models together to a library. The arrays are used as they are and must not change. */
export function createModelLibrary(models: readonly Model[], sheet: PngImage | null, problems: readonly ModelProblem[] = []): ModelLibrary {
  const byMesh = new Map<string, Model[]>();
  for (const m of models) {
    const list = byMesh.get(m.mesh);
    if (list) list.push(m);
    else byMesh.set(m.mesh, [m]);
  }
  const order = (m: Model): number => Number(wordsOf(m.variant).find((w) => /^\d/.test(w)) ?? 0);
  const infos = new Map<string, ModelInfo>();
  for (const [mesh, list] of byMesh) {
    // Blender sorts by name, where 10 comes before 2.
    list.sort((a, b) => order(a) - order(b));
    const [{ name, group, size, axis, material, collider, tolerance }] = list;
    infos.set(mesh, { mesh, name, group, size, axis, material, variants: list.map((m) => m.variant), ...(collider ? { collider } : {}), ...(tolerance ? { tolerance } : {}) });
  }
  return {
    meshes: [...infos.values()],
    has: (mesh) => byMesh.has(mesh),
    info: (mesh) => infos.get(mesh),
    models: (mesh) => byMesh.get(mesh) ?? [],
    build(def, force = false) {
      const all = byMesh.get(def.mesh);
      if (!all) return null;
      let list = choose(all, def);
      if (!list.length) {
        if (!force) return null;
        list = all;
      }
      const number = Number(def.options?.variant ?? 0);
      const variant = Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0;
      return fitModel(list[variant % list.length], def, force);
    },
    sheet,
    problems,
  };
}

/** Reads a .glb file with models, e.g. models/models.glb. Throws ModelError if it cannot be used. */
export function readModels(file: Uint8Array, options: ReadOptions = {}): ModelLibrary {
  const { models, sheet, problems } = readModelFile(file, options);
  return createModelLibrary(models, sheet, problems);
}

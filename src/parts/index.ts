// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Part library: turns a part definition of a kit into a mesh. See README.md for all names.

import { toleranceOf } from "../core/builder.ts";
import { hashString, mix } from "../core/hash.ts";
import type { Axis, PartDef, PartLibrary, PartMesh, Range, Vec3 } from "../core/types.ts";
import type { ModelLibrary } from "../models/index.ts";
import { partInfo } from "./catalog.ts";
import { bake, Geo, Rng } from "./geometry.ts";
import { materials } from "./materials.ts";
import type { MaterialName } from "./materials.ts";
import { recipes } from "./meshes.ts";

export { partCatalog, partInfo } from "./catalog.ts";
export type { PartGroup, PartInfo } from "./catalog.ts";
export { buildTexture, isMaterial, materialNames, materials, srgbToLinear, TEXTURE_SIZE } from "./materials.ts";
export type { Material, MaterialName, Texture } from "./materials.ts";
export { paint } from "./meshes.ts";

const COLUMN: Record<Axis, number> = { x: 0, y: 1, z: 2 };

/**
 * Many parts get more pieces the larger they are, like the sticks of a wattle panel. A kit may ask
 * for parts of a kilometre, which would take all memory. So no part is modelled larger than this many
 * times the longest side in the catalogue; beyond that the finished mesh is stretched.
 */
const LARGEST = 4;

/** What to do about a mesh name that is not known. */
export const UNKNOWN_MESH = "The built-in ones are listed in src/parts/README.md; if it is a model made in Blender, load models/models.glb first.";

function buildPart(def: PartDef): PartMesh {
  const info = partInfo(def.mesh);
  if (!info || !Object.hasOwn(recipes, def.mesh)) throw new Error(`Unknown part mesh "${def.mesh}". ${UNKNOWN_MESH}`);
  const recipe = recipes[def.mesh];
  const options = def.options ?? {};
  const wanted = Number(options.variant ?? 0);
  const variant = Number.isFinite(wanted) ? Math.min(1000, Math.max(0, Math.floor(wanted))) : 0;
  const axis = def.axis ?? info.axis;
  const key = mix(hashString(def.mesh), variant);
  const g = new Geo(new Rng(key), axis);
  const largest = Math.max(...info.size) * LARGEST;
  recipe.build({
    g,
    size: def.size.map((v) => Math.min(v, largest)) as Vec3,
    axis,
    variant,
    pick: (name, values) => values.find((v) => v === options[name]) ?? values[0],
    flag: (name) => options[name] === true || options[name] === 1,
  });
  const material = def.material ?? info.material;
  const known = Object.hasOwn(materials, material) ? materials[material as MaterialName] : undefined;
  const shift = new Rng(mix(key, 77));
  const [dark, darkHeight] = recipe.dark ?? [0, 1];
  const baked = bake(g.faces, {
    size: def.size,
    tile: known?.tile ?? 1,
    grainUv: material === "straw" || material === "water" ? "v" : "u",
    uvShift: [shift.range(), shift.range()],
    dark,
    darkHeight: Math.min(darkHeight, def.size[1]),
    lift: recipe.lift ?? 0,
  });
  const range = toleranceOf(def)[COLUMN[axis]];
  const mesh: PartMesh = { ...baked, material, size: [def.size[0], def.size[1], def.size[2]], axis, tolerance: [range[0], range[1]] as Range };
  if (def.collider !== undefined) mesh.collider = def.collider;
  return mesh;
}

/** Part library without a cache: every call builds a new mesh. */
export const partLibrary: PartLibrary = {
  build: buildPart,
  has: (mesh) => partInfo(mesh) !== undefined,
};

/** "game": the models made in Blender wherever there is a fitting one. "plain": the meshes made by code. */
export type PartLook = "game" | "plain";

export type PartLibraryOptions = {
  /** Models from `readModels()` in "@antxnius/scallion/models". Without them every look is plain. */
  models?: ModelLibrary | null;
  /** Default "game". It only changes the picture: layouts, hashes and share codes stay the same. */
  look?: PartLook;
};

/** Part library that remembers its meshes. Treat the arrays as read-only. */
export function createPartLibrary({ models, look = "game" }: PartLibraryOptions = {}): PartLibrary {
  const cache = new Map<string, PartMesh>();
  const build = (def: PartDef): PartMesh => {
    const info = partInfo(def.mesh);
    // Names that only exist as a model are drawn with it in every look.
    if (models?.has(def.mesh) && (!info || look === "game")) {
      // Whoever asks for another material wants something else than the model.
      const mesh = !info || (def.material ?? info.material) === info.material ? models.build(def, !info) : null;
      if (mesh) return mesh;
    }
    return buildPart(def);
  };
  return {
    has: (mesh) => partLibrary.has(mesh) || models?.has(mesh) === true,
    build(def) {
      const options = Object.entries(def.options ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
      const key = JSON.stringify([def.mesh, def.size, def.axis, def.tolerance, def.material, def.collider, options]);
      let mesh = cache.get(key);
      if (!mesh) cache.set(key, (mesh = build(def)));
      return mesh;
    },
  };
}

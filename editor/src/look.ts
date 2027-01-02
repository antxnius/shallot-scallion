// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Which meshes the editor shows: the models made in Blender or the plain ones made by code. The
// models are a file of their own, which is loaded while the page can already be used.

import { PartCache, partLooks } from "../../src/export/index.ts";
import type { MaterialLook } from "../../src/export/index.ts";
import type { Localized } from "../../src/index.ts";
import { readModels } from "../../src/models/index.ts";
import type { ModelLibrary } from "../../src/models/index.ts";
import { createPartLibrary, partInfo } from "../../src/parts/index.ts";
import type { PartLook } from "../../src/parts/index.ts";

/** "absent": this copy of the editor comes without models. */
export type ModelState = "absent" | "loading" | "ready" | "failed";

type Style = { state: ModelState; look: PartLook; models: ModelLibrary | null; picture: ImageBitmap | null; surfaces: Map<string, ImageBitmap>; cache: PartCache };

export const style: Style = { state: "absent", look: "game", models: null, picture: null, surfaces: new Map(), cache: new PartCache(createPartLibrary()) };

function renew(): void {
  style.cache = new PartCache(createPartLibrary({ models: style.models, look: style.look }));
}

/** Choose the look. Returns whether something looks different now. */
export function chooseLook(look: PartLook): boolean {
  if (look === style.look) return false;
  style.look = look;
  if (!style.models) return false;
  renew();
  return true;
}

export function useModels(models: ModelLibrary, picture: ImageBitmap | null): void {
  Object.assign(style, { state: "ready", models, picture });
  renew();
}

export const hasMesh = (mesh: string): boolean => style.cache.library.has(mesh);

export const meshName = (mesh: string): Localized | undefined => partInfo(mesh)?.name ?? style.models?.info(mesh)?.name;

/** How the materials look in exported files. */
export const exportLooks = (): ((name: string) => MaterialLook | undefined) => partLooks({ models: style.models });

/** Everything as in the plain look. For files that cannot carry the picture of the models. */
export const plainCache = (): PartCache => (style.look === "plain" ? style.cache : new PartCache(createPartLibrary({ models: style.models, look: "plain" })));

/**
 * Load the file with the models. If it is missing or damaged, the editor goes on with plain meshes.
 * Returns whether there are models now.
 */
export async function loadModels(address: string | undefined, surfaces: Readonly<Record<string, string>> = {}): Promise<boolean> {
  if (!address) return false;
  style.state = "loading";
  try {
    const answer = await fetch(address);
    if (!answer.ok) throw new Error(`the server answered ${answer.status}`);
    const models = readModels(new Uint8Array(await answer.arrayBuffer()));
    for (const p of models.problems) console.warn(`models: ${p.model ? `${p.model}: ` : ""}${p.message}`);
    // Without their picture the models would all be brown.
    if (!models.sheet || !models.meshes.length) throw new Error("no models or no texture in the file");
    // The bytes are the colours: nothing may be converted, and see-through pixels keep theirs.
    const picture = await createImageBitmap(new Blob([models.sheet.png as BlobPart], { type: "image/png" }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    // "nameSide" is the picture "name" turned by a quarter, for strips whose picture runs upwards. It needs no file and no memory of its own.
    const turned = (name: string) => /Side(_[nr])?$/.test(name) && name.replace("Side", "") in surfaces;
    const pictures = await Promise.all(Object.entries(surfaces).filter(([name]) => !turned(name)).map(async ([name, from]) => [name, await createImageBitmap(await (await fetch(from)).blob())] as const));
    style.surfaces = new Map(pictures);
    for (const [name, picture] of pictures) if (!/^sheet|Side/.test(name)) style.surfaces.set(name.replace(/(_[nr])?$/, "Side$1"), picture);
    useModels(models, picture);
    return true;
  } catch (e) {
    console.warn("models: not used, plain meshes instead.", e);
    style.state = "failed";
    return false;
  }
}

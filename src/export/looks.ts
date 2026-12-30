// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { isSheet, SHEET, SHEET_CUT } from "../models/sheet.ts";
import type { PngImage, SheetMaterial } from "../models/sheet.ts";
import { buildTexture, isMaterial, materials } from "../parts/index.ts";
import type { MaterialLook } from "./geometry.ts";

const known = new Map<string, MaterialLook>();

/** Weathered wood, for models without their texture. */
const PLAIN_SHEET = [0.2, 0.15, 0.1] as const;

/**
 * The looks of the built-in materials. Unknown names give undefined. With `models` also those of
 * the models made in Blender, which all use the one picture in there.
 */
export function partLooks(options: { textures?: boolean; models?: { readonly sheet: PngImage | null } | null } = {}): (name: string) => MaterialLook | undefined {
  const textures = options.textures ?? true;
  const texture = textures ? (options.models?.sheet ?? undefined) : undefined;
  const sheet: MaterialLook = { color: PLAIN_SHEET, roughness: 0.95, metallic: 0, ...(texture ? { texture } : {}) };
  const sheets: Record<SheetMaterial, MaterialLook> = { [SHEET]: sheet, [SHEET_CUT]: { ...sheet, alphaCutoff: 0.5 } };
  return (name) => {
    if (isSheet(name)) return sheets[name];
    if (!isMaterial(name)) return undefined;
    const key = `${name}|${textures}`;
    let look = known.get(key);
    if (!look) {
      const m = materials[name];
      look = { color: m.color, roughness: m.roughness, metallic: m.metalness, opacity: m.opacity, ...(textures ? { texture: buildTexture(name) } : {}) };
      known.set(key, look);
    }
    return look;
  };
}

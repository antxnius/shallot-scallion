// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { buildTexture, isMaterial, materials } from "../parts/index.ts";
import type { MaterialLook } from "./geometry.ts";

const known = new Map<string, MaterialLook>();

/** The looks of the built-in materials. Unknown names give undefined. */
export function partLooks(options: { textures?: boolean } = {}): (name: string) => MaterialLook | undefined {
  const textures = options.textures ?? true;
  return (name) => {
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

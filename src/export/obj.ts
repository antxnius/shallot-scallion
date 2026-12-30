// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Wavefront OBJ. Old, but read by nearly every 3D program.

import type { PartLibrary } from "../core/types.ts";
import { asList, isPng, linearToSrgb, lookOf, mergeStructure, PartCache, structureName } from "./geometry.ts";
import type { MaterialLooks, Structure } from "./geometry.ts";

export type ObjOptions = {
  library: PartLibrary | PartCache;
  looks?: MaterialLooks;
  /** File name written into the `mtllib` line. Default "scallion.mtl". */
  materialFile?: string;
  /** File name of the picture that models made in Blender use. Default "scallion.png". */
  imageFile?: string;
  /** Write "v x y z r g b" with sRGB colours, as Blender and MeshLab understand it. Default true. */
  vertexColors?: boolean;
};

/** Contents of the files that belong together. `image` is only there if a material uses it. */
export type ObjFiles = { obj: string; mtl: string; image?: Uint8Array };

const n = (v: number): string => String(Math.round(v * 1e5) / 1e5 || 0);
const word = (text: string): string => text.replace(/\s+/g, "_");

/**
 * Returns the text of the .obj and of the .mtl file, and the sheet of the models if they are used.
 * The small textures of the built-in materials are left out. Soft edges are lost: OBJ has no vertex alpha.
 */
export function toObj(structures: Structure | readonly Structure[], options: ObjOptions): ObjFiles {
  const cache = options.library instanceof PartCache ? options.library : new PartCache(options.library);
  const colors = options.vertexColors ?? true;
  const lines = ["# scallion, metres, Y up", `mtllib ${word(options.materialFile ?? "scallion.mtl")}`];
  const materials = new Set<string>();
  let base = 1;
  asList(structures).forEach((s, i) => {
    lines.push(`o ${word(structureName(s))}_${i + 1}`);
    for (const g of mergeStructure(s, cache)) {
      const count = g.positions.length / 3;
      materials.add(g.material);
      for (let k = 0; k < count; k++) {
        let line = `v ${n(g.positions[k * 3])} ${n(g.positions[k * 3 + 1])} ${n(g.positions[k * 3 + 2])}`;
        if (colors) for (let j = 0; j < 3; j++) line += ` ${n(linearToSrgb(g.colors[k * 4 + j]))}`;
        lines.push(line);
      }
      // OBJ counts v upwards, glTF downwards.
      for (let k = 0; k < count; k++) lines.push(`vt ${n(g.uvs[k * 2])} ${n(1 - g.uvs[k * 2 + 1])}`);
      for (let k = 0; k < count; k++) lines.push(`vn ${n(g.normals[k * 3])} ${n(g.normals[k * 3 + 1])} ${n(g.normals[k * 3 + 2])}`);
      lines.push(`usemtl ${word(g.material)}`);
      for (let k = 0; k < g.indices.length; k += 3) {
        const [a, b, c] = [g.indices[k] + base, g.indices[k + 1] + base, g.indices[k + 2] + base];
        lines.push(`f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}`);
      }
      base += count;
    }
  });
  const mtl = ["# scallion"];
  let image: Uint8Array | undefined;
  for (const name of materials) {
    const look = lookOf(options.looks, name);
    // One picture is enough: all models share the same sheet.
    const mapped = look.texture !== undefined && isPng(look.texture) && (image === undefined || image === look.texture.png);
    if (mapped) image = (look.texture as { png: Uint8Array }).png;
    mtl.push(`newmtl ${word(name)}`, `Kd ${(mapped ? [1, 1, 1] : (look.color ?? [1, 1, 1])).map((v) => n(linearToSrgb(v))).join(" ")}`, `Pr ${n(look.roughness ?? 0.9)}`, `Pm ${n(look.metallic ?? 0)}`, "illum 1");
    if (!mapped) continue;
    const file = word(options.imageFile ?? "scallion.png");
    mtl.push(`map_Kd ${file}`);
    if (look.alphaCutoff !== undefined) mtl.push(`map_d ${file}`);
  }
  return { obj: `${lines.join("\n")}\n`, mtl: `${mtl.join("\n")}\n`, ...(image ? { image } : {}) };
}

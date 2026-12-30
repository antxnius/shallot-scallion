// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Wavefront OBJ. Old, but read by nearly every 3D program.

import type { PartLibrary } from "../core/types.ts";
import { asList, linearToSrgb, lookOf, mergeStructure, PartCache, structureName } from "./geometry.ts";
import type { MaterialLooks, Structure } from "./geometry.ts";

export type ObjOptions = {
  library: PartLibrary | PartCache;
  looks?: MaterialLooks;
  /** File name written into the `mtllib` line. Default "scallion.mtl". */
  materialFile?: string;
  /** Write "v x y z r g b" with sRGB colours, as Blender and MeshLab understand it. Default true. */
  vertexColors?: boolean;
};

const n = (v: number): string => String(Math.round(v * 1e5) / 1e5 || 0);
const word = (text: string): string => text.replace(/\s+/g, "_");

/** Returns the text of the .obj and of the .mtl file. Soft edges are lost: OBJ has no vertex alpha. */
export function toObj(structures: Structure | readonly Structure[], options: ObjOptions): { obj: string; mtl: string } {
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
  for (const name of materials) {
    const look = lookOf(options.looks, name);
    mtl.push(`newmtl ${word(name)}`, `Kd ${(look.color ?? [1, 1, 1]).map((v) => n(linearToSrgb(v))).join(" ")}`, `Pr ${n(look.roughness ?? 0.9)}`, `Pm ${n(look.metallic ?? 0)}`, "illum 1");
  }
  return { obj: `${lines.join("\n")}\n`, mtl: `${mtl.join("\n")}\n` };
}

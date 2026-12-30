// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Everything that leaves the page as a file.

import { PartCache, partLooks, toCsv, toGlb, toJson, toObj } from "../../src/export/index.ts";
import type { Structure } from "../../src/export/index.ts";
import { partLibrary } from "../../src/parts/index.ts";
import { language } from "./i18n.ts";

export type Format = "glb" | "glb-small" | "obj" | "json" | "csv";

const cache = new PartCache(partLibrary);

export function download(name: string, data: string | Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** A file name that works on every system. */
export function fileName(text: string): string {
  const clean = text
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return clean || "scallion";
}

/** Write the structures and return the names of the files. */
export function exportAs(format: Format, name: string, structures: Structure[]): string[] {
  const base = fileName(name);
  const looks = partLooks();
  if (format === "glb" || format === "glb-small") {
    const file = format === "glb" ? `${base}.glb` : `${base}-instanced.glb`;
    download(file, toGlb(structures, { library: cache, looks, mode: format === "glb" ? "merged" : "instanced" }), "model/gltf-binary");
    return [file];
  }
  if (format === "obj") {
    // The .obj names its material file, so blanks and special letters are best avoided.
    const mtlName = "scallion.mtl";
    const { obj, mtl } = toObj(structures, { library: cache, looks, materialFile: mtlName });
    download(`${base}.obj`, obj, "text/plain");
    download(mtlName, mtl, "text/plain");
    return [`${base}.obj`, mtlName];
  }
  if (format === "json") {
    download(`${base}-layout.json`, JSON.stringify(toJson(structures)), "application/json");
    return [`${base}-layout.json`];
  }
  const de = language() === "de";
  // The mark at the start tells spreadsheets that this is UTF-8.
  download(`${base}.csv`, `\uFEFF${toCsv(structures, { language: language(), separator: de ? ";" : "," })}`, "text/csv");
  return [`${base}.csv`];
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Everything that leaves the page as a file.

import { partLooks, toCsv, toGlb, toJson, toObj } from "../../src/export/index.ts";
import type { Structure } from "../../src/export/index.ts";
import type { Terrain } from "../../src/index.ts";
import { language } from "./i18n.ts";
import { exportLooks, plainCache, style } from "./look.ts";

export type Format = "glb" | "glb-small" | "obj" | "json" | "csv";
export type FileKind = "project" | "glb" | "obj" | "json" | "csv" | "kit" | "unread";

/** What is written. An .obj file comes with its materials and their picture, which it knows by the names it was given. */
export type Made = { data: string | Uint8Array; materials?: string; image?: Uint8Array; plain?: boolean };
/** Without a name for the picture, an .obj file gets the plain meshes, which need none. `plain` then tells so. */
export type Make = (materialFile?: string, imageFile?: string) => Made;

/** Brings a file to the user and returns the names, or null if the user changed their mind. */
export type Deliver = (kind: FileKind, name: string, make: Make) => Promise<string[] | null>;

// With "application/json" some browsers would add their own ending to a project.
const TYPES: Record<FileKind, string> = { project: "application/octet-stream", glb: "model/gltf-binary", obj: "text/plain", json: "application/json", csv: "text/csv", kit: "application/json", unread: "application/json" };

function download(name: string, data: string | Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

let deliver: Deliver = async (kind, name, make) => {
  // The .obj names its material file, so blanks and special letters are best avoided.
  const materialFile = "scallion.mtl";
  const imageFile = "scallion.png";
  const { data, materials, image } = make(materialFile, imageFile);
  download(name, data, TYPES[kind]);
  if (materials === undefined) return [name];
  download(materialFile, materials, "text/plain");
  if (!image) return [name, materialFile];
  download(imageFile, image, "image/png");
  return [name, materialFile, imageFile];
};

/** The desktop program asks for a place instead of downloading. */
export function setDelivery(other: Deliver): void {
  deliver = other;
}

export function saveAs(kind: FileKind, name: string, data: string): Promise<string[] | null> {
  return deliver(kind, name, () => ({ data }));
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

/** Write the structures and return the names of the files, or null if the user changed their mind. `terrain` is what they stand on. */
export function exportAs(format: Format, name: string, structures: Structure[], terrain: Terrain): Promise<string[] | null> {
  const base = fileName(name);
  const looks = exportLooks();
  const { cache } = style;
  if (format === "glb" || format === "glb-small") {
    const mode = format === "glb" ? "merged" : "instanced";
    return deliver("glb", format === "glb" ? `${base}.glb` : `${base}-instanced.glb`, () => ({ data: toGlb(structures, { library: cache, looks, mode, terrain }) }));
  }
  if (format === "obj") {
    return deliver("obj", `${base}.obj`, (materialFile, imageFile) => {
      const { obj, mtl, image } = toObj(structures, { library: cache, looks, materialFile, imageFile });
      if (!image || imageFile) return { data: obj, materials: mtl, image };
      const plain = toObj(structures, { library: plainCache(), looks: partLooks(), materialFile });
      return { data: plain.obj, materials: plain.mtl, plain: true };
    });
  }
  if (format === "json") return deliver("json", `${base}-layout.json`, () => ({ data: JSON.stringify(toJson(structures)) }));
  const separator = language() === "de" ? ";" : ",";
  // The mark at the start tells spreadsheets that this is UTF-8.
  return deliver("csv", `${base}.csv`, () => ({ data: `\uFEFF${toCsv(structures, { language: language(), separator })}` }));
}

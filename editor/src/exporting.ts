// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Everything that leaves the page as a file.

import { PartCache, partLooks, toCsv, toGlb, toJson, toObj } from "../../src/export/index.ts";
import type { Structure } from "../../src/export/index.ts";
import { partLibrary } from "../../src/parts/index.ts";
import { language } from "./i18n.ts";

export type Format = "glb" | "glb-small" | "obj" | "json" | "csv";
export type FileKind = "project" | "glb" | "obj" | "json" | "csv" | "kit" | "unread";

/** What is written. An .obj file comes with its materials, which it knows by the name it was given. */
export type Made = { data: string | Uint8Array; materials?: string };
export type Make = (materialFile?: string) => Made;

/** Brings a file to the user and returns the names, or null if the user changed their mind. */
export type Deliver = (kind: FileKind, name: string, make: Make) => Promise<string[] | null>;

const cache = new PartCache(partLibrary);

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
  const { data, materials } = make(materialFile);
  download(name, data, TYPES[kind]);
  if (materials === undefined) return [name];
  download(materialFile, materials, "text/plain");
  return [name, materialFile];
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

/** Write the structures and return the names of the files, or null if the user changed their mind. */
export function exportAs(format: Format, name: string, structures: Structure[]): Promise<string[] | null> {
  const base = fileName(name);
  const looks = partLooks();
  if (format === "glb" || format === "glb-small") {
    const mode = format === "glb" ? "merged" : "instanced";
    return deliver("glb", format === "glb" ? `${base}.glb` : `${base}-instanced.glb`, () => ({ data: toGlb(structures, { library: cache, looks, mode }) }));
  }
  if (format === "obj") {
    return deliver("obj", `${base}.obj`, (materialFile) => {
      const { obj, mtl } = toObj(structures, { library: cache, looks, materialFile });
      return { data: obj, materials: mtl };
    });
  }
  if (format === "json") return deliver("json", `${base}-layout.json`, () => ({ data: JSON.stringify(toJson(structures)) }));
  const separator = language() === "de" ? ";" : ",";
  // The mark at the start tells spreadsheets that this is UTF-8.
  return deliver("csv", `${base}.csv`, () => ({ data: `\uFEFF${toCsv(structures, { language: language(), separator })}` }));
}

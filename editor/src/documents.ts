// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Which file the project on screen belongs to, and whether it has changes that are in no file yet.
// Used by the desktop program. Undo can lead back to a project from before a file was opened, so
// every state of the project remembers its own document: saving must never hit the wrong file.

import type { Project } from "./project.ts";

export type Doc = {
  /** Number under which the program knows the file. The page never sees the path. */
  file: number | null;
  /** Name of the file without its ending. */
  name: string;
  /** The project as it is in the file, or as it came without any work of the user. */
  clean: Project | null;
};

/** The stamp tells whether the file was changed elsewhere since it was read or written here. */
export type FileInfo = { file: number; name: string; stamp: string };

const stem = (name: string): string => name.replace(/(\.scallion)?(\.json)?$/i, "");

export class Documents {
  private readonly known = new WeakMap<Project, Doc>();
  /** Per file and not per document: undo can lead to an older document of the same file. */
  private readonly stamps = new Map<number, string>();
  doc: Doc;

  /** `own` is false if the project holds no work of the user, like the sample yard. */
  constructor(project: Project, own: boolean) {
    this.doc = this.begin(project, own);
  }

  /** Another project takes the place of the current one. */
  begin(project: Project, own: boolean, info?: FileInfo): Doc {
    this.doc = { file: info?.file ?? null, name: stem(info?.name ?? ""), clean: own ? null : project };
    if (info) this.stamps.set(info.file, info.stamp);
    this.known.set(project, this.doc);
    return this.doc;
  }

  /** The project was changed, also by undo and redo. */
  follow(project: Project): void {
    const doc = this.known.get(project);
    if (doc) this.doc = doc;
    else this.known.set(project, this.doc);
  }

  /** This state of the project is now in a file. `doc` is the document it belonged to. */
  saved(doc: Doc, project: Project, info: FileInfo): void {
    doc.file = info.file;
    doc.name = stem(info.name);
    this.stamps.set(info.file, info.stamp);
    doc.clean = project;
  }

  /** How the file of the current document looked when it was last read or written here. */
  get stamp(): string | null {
    return this.doc.file === null ? null : (this.stamps.get(this.doc.file) ?? null);
  }

  /** Whether this file was written from here since `stamp` was the stamp of the current document. */
  writtenSince(file: number, stamp: string | null): boolean {
    return this.doc.file === file && this.stamp !== stamp;
  }

  changed(project: Project): boolean {
    const { clean, file } = this.doc;
    if (project === clean) return false;
    return clean !== null || file !== null || project.items.length > 0 || project.kits.length > 0;
  }
}

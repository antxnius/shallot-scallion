// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Problem } from "../core/check.ts";
import type { Kit, Params, Shape } from "../core/types.ts";

/** What the field "format" of every project file says. */
export const PROJECT_FORMAT = "scallion-project";
export const PROJECT_VERSION = 1;

export const MAX_STRUCTURES = 4000;
export const MAX_OWN_KITS = 200;
/** Largest project file or unpacked link in characters. Callers check it before parsing. */
export const MAX_FILE = 20_000_000;

export type ProjectStructure = {
  readonly kit: string;
  /** Heights are measured from the ground, so a project works with and without hills. */
  readonly shape: Shape;
  /** Complete: every parameter of the kit, with an allowed value. */
  readonly params: Params;
  readonly seed: number;
  readonly name?: string;
  /** Not drawn and not exported by the editor. */
  readonly hidden?: boolean;
};

export type ProjectData = {
  readonly name: string;
  readonly terrain: "flat" | "hills";
  readonly light: "day" | "evening";
  /** Kits made by the user. */
  readonly kits: readonly Kit[];
  /** From bottom to top: of two surfaces on the ground, the later one covers the earlier one. */
  readonly structures: readonly ProjectStructure[];
};

export type ProjectProblemKind =
  | "bad-kit"
  | "too-many-kits"
  | "bad-structure"
  | "too-many-structures"
  | "unknown-kit"
  | "bad-shape"
  | "wrong-shape-type"
  /** The kit was changed after the file was written, so the structure may look different. */
  | "changed-kit"
  /** A parameter that the kit does not have, or a value that it does not allow. */
  | "bad-param"
  | "bad-field"
  /** The structure is fine, but cannot stand on this ground. */
  | "bad-ground";

/** Something in a project file that is not right. The message names the structure and the reason. */
export type ProjectProblem = {
  kind: ProjectProblemKind;
  /** Where it is in the file, e.g. "structures[2].params.bay". */
  path: string;
  /** Complete explanation in English. */
  message: string;
  /** The two halves of a message about a structure: how it is called, and what is wrong with it. */
  title?: string;
  reason?: string;
  /** True: this structure or kit is missing now. False: it is there, but not exactly as written. */
  leftOut: boolean;
  /** How many are missing, if there were too many. */
  count?: number;
  /** Place in the list "structures" of the file, from 0. */
  structure?: number;
  /** The single errors of a kit, shape or parameter, with codes for programs that show their own texts. */
  errors?: Problem[];
};

export type ProjectRead = {
  project: ProjectData;
  problems: ProjectProblem[];
  /** For every structure of the project its place in the file, from 0. */
  places: number[];
};

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The two materials of the models made in Blender. All of them share one picture, the sheet.

/** Opaque, front sides only. */
export const SHEET = "sheet";
/** Leaves and the like: pixels with less than half opacity are left out, both sides are drawn. */
export const SHEET_CUT = "sheet-cut";

export type SheetMaterial = typeof SHEET | typeof SHEET_CUT;

/** Sheet materials belong to the UVs of a model: no other material can take their place. */
export const isSheet = (material: string): material is SheetMaterial => material === SHEET || material === SHEET_CUT;

/** A picture as the bytes of a .png file. The first row is v = 0, like in glTF. */
export type PngImage = { png: Uint8Array; width: number; height: number };

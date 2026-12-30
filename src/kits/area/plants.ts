// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Node, PartDef } from "../../core/types.ts";

/** Plants keep their size; variety comes from uniform scaling, which distorts nothing. */
export const plant = (mesh: string, size: [number, number, number], variant: number, more: Partial<PartDef> = {}): PartDef => ({ mesh, size, axis: "y", options: { variant }, ...more });
export const anyOf = (...parts: string[]): Node => ({ type: "choice", options: parts.map((part) => ({ node: { type: "part", part } })) });

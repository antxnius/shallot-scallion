// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { clutterHeap } from "./clutter-heap.ts";
import { gableRoofKit } from "./gable-roof.ts";
import { marketStall } from "./market-stall.ts";
import { shelf } from "./shelf.ts";
import { woodPile } from "./wood-pile.ts";

export const spotKits: Kit[] = [marketStall, woodPile, shelf, clutterHeap, gableRoofKit];
export { clutterHeap, gableRoofKit, marketStall, shelf, woodPile };

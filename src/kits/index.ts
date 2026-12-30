// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../core/types.ts";
import { areaKits } from "./area/index.ts";
import { faceKits } from "./face/index.ts";
import { lineKits } from "./line/index.ts";
import { spotKits } from "./spot/index.ts";

export { areaKits, faceKits, lineKits, spotKits };

/** All kits that ship with Scallion. Plain data; validated by the tests. */
export const builtinKits: readonly Kit[] = [...lineKits, ...faceKits, ...areaKits, ...spotKits];

/** Finds a built-in kit by id. */
export function builtinKit(id: string): Kit | undefined {
  return builtinKits.find((kit) => kit.id === id);
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { meadow } from "./meadow.ts";
import { paving } from "./paving.ts";
import { plankFloor } from "./plank-floor.ts";
import { ploughedField } from "./ploughed-field.ts";
import { rubble } from "./rubble.ts";
import { woodland } from "./woodland.ts";

export const areaKits: Kit[] = [paving, plankFloor, ploughedField, meadow, woodland, rubble];
export { meadow, paving, plankFloor, ploughedField, rubble, woodland };

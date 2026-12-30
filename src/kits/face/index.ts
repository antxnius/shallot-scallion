// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { barnWall } from "./barn-wall.ts";
import { plankWall } from "./plank-wall.ts";
import { stoneWall } from "./stone-wall.ts";
import { timberFrameWall } from "./timber-frame-wall.ts";

export const faceKits: Kit[] = [timberFrameWall, plankWall, barnWall, stoneWall];
export { barnWall, plankWall, stoneWall, timberFrameWall };

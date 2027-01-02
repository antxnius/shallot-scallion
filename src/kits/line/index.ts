// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { cobbledStreet } from "./cobbled-street.ts";
import { corduroyRoad } from "./corduroy-road.ts";
import { dirtPath } from "./dirt-path.ts";
import { dryStoneWall } from "./dry-stone-wall.ts";
import { footbridge } from "./footbridge.ts";
import { hedge } from "./hedge.ts";
import { palisade } from "./palisade.ts";
import { plankFence } from "./plank-fence.ts";
import { postAndRailFence } from "./post-and-rail-fence.ts";
import { rampart } from "./rampart.ts";
import { ropeLine } from "./rope-line.ts";
import { townRoad } from "./town-road.ts";
import { streamBank } from "./stream-bank.ts";
import { wattleFence } from "./wattle-fence.ts";

export const lineKits: readonly Kit[] = [townRoad, dirtPath, cobbledStreet, corduroyRoad, wattleFence, postAndRailFence, plankFence, palisade, hedge, dryStoneWall, rampart, footbridge, streamBank, ropeLine];

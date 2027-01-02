// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The project file (.scallion) without a browser: read it, write it and put it on the ground of a
// game. The editor, the command line and games all use this one reader.

export * from "./types.ts";
export { ready } from "./kits.ts";
export type { AnyKit } from "./kits.ts";
export { projectText, readProject, writeProject } from "./file.ts";
export { hills, houseGround, onGround, terrainOf, usesHeights } from "./ground.ts";
export { joinRoads, joinShapes, withoutJoins } from "./roads.ts";
export type { RoadInput } from "./roads.ts";
export { loadProject, placeProject } from "./place.ts";
export type { LoadedProject, PlacedProject, PlacedStructure, PlaceOptions } from "./place.ts";

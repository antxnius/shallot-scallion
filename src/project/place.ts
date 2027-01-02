// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { ScallionError } from "../core/check.ts";
import type { Placement, Terrain } from "../core/types.ts";
import type { PreparedKit } from "../core/validate.ts";
import { createPlacement } from "../core/wire.ts";
import { readProject, titleOf } from "./file.ts";
import { houseGround, onGround, terrainOf, usesHeights } from "./ground.ts";
import { joinRoads } from "./roads.ts";
import { kitTable, ready } from "./kits.ts";
import type { AnyKit } from "./kits.ts";
import type { ProjectData, ProjectProblem } from "./types.ts";

export type PlaceOptions = {
  /** The ground of the game. Default: the one the file was made on, flat at height 0 or the hills of the editor. */
  terrain?: Terrain;
  /** Also return structures that are hidden in the editor; they are marked. Default false. */
  hidden?: boolean;
};

export type PlacedStructure = {
  /** "structure-1" and so on, counted in the file, so the same for every player. */
  id: string;
  /** With real heights, ready for Collection.set() and the network. */
  placement: Placement;
  name?: string;
  hidden?: boolean;
};

export type PlacedProject = {
  /** All given kits and those in the file, for `new Collection({ kits, terrain })`. */
  kits: PreparedKit[];
  /** Always use this one with the placements. Without any terrain, some kits come out at other heights. */
  terrain: Terrain;
  /** From bottom to top, as in the file. */
  placements: PlacedStructure[];
  /** Structures that cannot stand on this ground. */
  problems: ProjectProblem[];
};

export type LoadedProject = PlacedProject & { project: ProjectData };

/** Put a project on the ground like the editor does. `places`, from readProject(), gives the numbers in the file. */
export function placeProject(project: ProjectData, kits: Iterable<AnyKit>, options: PlaceOptions = {}, places?: readonly number[]): PlacedProject {
  const table = kitTable(kits, project.kits);
  const terrain = options.terrain ?? terrainOf(project.terrain);
  // Hidden walls still carry their roof.
  const houses = houseGround(project.structures.map((s) => s.shape), terrain);
  const placements: PlacedStructure[] = [];
  const problems: ProjectProblem[] = [];
  project.structures.forEach((s, i) => {
    if (s.hidden && !options.hidden) return;
    const index = places?.[i] ?? i;
    try {
      const found = table.get(s.kit);
      if (!found) throw new ScallionError("unknown kit", [{ path: "kit", message: `there is no kit "${s.kit}"` }]);
      const kit = ready(found);
      const shape = onGround(s.shape, terrain, houses.get(s.shape), usesHeights(kit.kit));
      placements.push({
        id: `structure-${index + 1}`,
        placement: createPlacement(kit, shape, { seed: s.seed, params: s.params }),
        ...(s.name ? { name: s.name } : {}),
        ...(s.hidden ? { hidden: true } : {}),
      });
    } catch (e) {
      if (!(e instanceof ScallionError)) throw e;
      const title = titleOf(index, s.name, s.kit);
      const reason = `on this ground it is not possible, ${e.message}`;
      problems.push({ kind: table.has(s.kit) ? "bad-ground" : "unknown-kit", path: `structures[${index}]`, message: `${title} was left out: ${reason}`, title, reason, leftOut: true, structure: index, errors: e.errors });
    }
  });
  const all = [...table.values()].map(ready);
  const joined = joinRoads(placements.map((p) => p.placement), all, terrain);
  placements.forEach((p, i) => (p.placement = joined[i]));
  return { kits: all, terrain, placements, problems };
}

/**
 * Everything a game needs from a project file, in one call:
 *
 *   const { kits, terrain, placements, problems } = loadProject(JSON.parse(text), builtinKits, { terrain: myGround });
 *   const collection = new Collection({ kits, terrain });
 *   for (const { id, placement } of placements) collection.set(id, placement);
 *   // `structures` is new ShallotStructures(world, engine, { library, terrain })
 *   structures.apply(collection.update(), (id) => collection.kit(id));
 *
 * Throws a ScallionError only if `value` is no project. Everything else is in `problems`.
 */
export function loadProject(value: unknown, kits: Iterable<AnyKit>, options: PlaceOptions = {}): LoadedProject {
  const given = [...kits];
  const read = readProject(value, given);
  const placed = placeProject(read.project, given, options, read.places);
  return { ...placed, project: read.project, problems: [...read.problems, ...placed.problems] };
}

<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Into a Shallot game

Written for [Shallot](https://github.com/dylanebert/shallot) 0.11.3. The recommended way is to load the `.scallion` file
itself: the walls are solid, doors can be walked through, and after a change you only save the file again.

## The project file, with collision

This is a whole plugin. Add it to the `plugins` of `runApp`.

```ts
/// <reference types="vite/client" />
import * as shallot from "@dylanebert/shallot";
import { flushMeshes } from "@dylanebert/shallot/mesh";
import { Collection } from "@antxnius/scallion";
import type { Terrain } from "@antxnius/scallion";
import { partLooks } from "@antxnius/scallion/export";
import { builtinKits } from "@antxnius/scallion/kits";
import { readModels } from "@antxnius/scallion/models";
import modelsUrl from "@antxnius/scallion/models/models.glb?url";
import { createPartLibrary } from "@antxnius/scallion/parts";
import { loadProject } from "@antxnius/scallion/project";
import { ShallotStructures } from "@antxnius/scallion/shallot";
import yardUrl from "./yard.scallion?url";

/** The ground of your game. The same function must shape what is drawn and what is solid. */
const ground: Terrain = { height: (_x, _z) => 0 };

const models = readModels(new Uint8Array(await (await fetch(modelsUrl)).arrayBuffer()));
const yard = loadProject(await (await fetch(yardUrl)).json(), builtinKits, { terrain: ground });
for (const p of yard.problems) console.warn(p.message); // what was left out or changed, and why

export const Yard: shallot.Plugin = {
  name: "Yard",
  recovery: "stateless",
  dependencies: [shallot.StandardPhysicsPlugin, shallot.MeshPlugin],
  initialize(world) {
    const collection = new Collection({ kits: yard.kits, terrain: yard.terrain });
    for (const { id, placement } of yard.placements) collection.set(id, placement);
    const structures = new ShallotStructures(world, { ...shallot, flushMeshes }, {
      library: createPartLibrary({ models }),
      looks: partLooks({ models }),
      terrain: yard.terrain,
      colliders: true, // walls, fences and roofs become solid; needs StandardPhysicsPlugin
    });
    structures.apply(collection.update(), (id) => collection.kit(id));
  },
};
```

- Scallion builds no ground. Your game needs one that is drawn and solid, and a light.
- Heights in the file count from the ground, so the same yard also fits on hills if `ground` describes them. Always hand
  on `yard.terrain`, also if it is flat.
- Structures hidden in the program are left out.
- `?url` is for Vite. With another bundler serve both files yourself. If it does not know the ending, copy
  `node_modules/@antxnius/scallion/models/models.glb` into your public folder. Without `models` everything works too, with plain shapes.
- Everybody in a multiplayer game must load the same file, the same version of Scallion and the same ground.

A complete small game to walk around in, on hills:
[examples/shallot](https://github.com/antxnius/shallot-scallion/tree/main/examples/shallot).

## Building while the game runs

Keep `collection` and `structures`. Whenever something was built, changed or removed:

```ts
import type { Collection, Placement } from "@antxnius/scallion";
import type { ShallotStructures } from "@antxnius/scallion/shallot";

export function build(collection: Collection, structures: ShallotStructures, id: string, placement: Placement): void {
  collection.set(id, placement); // or collection.remove(id)
  structures.apply(collection.update(), (kit) => collection.kit(kit));
}
```

`createPlacement(kit, shape, { params, seed })` from `@antxnius/scallion` makes a placement. Over a network only the
placement is sent: [examples/multiplayer.md](https://github.com/antxnius/shallot-scallion/blob/main/examples/multiplayer.md).

- **`merged`** (default) joins everything in a map square of 32 m into one mesh per material. Use it for
  whatever stands still.
- **`instances`** makes one entity per part. Use it for the piece the player is dragging, then switch to
  `merged`: `structures.set(id, layout, kit, { mode: "merged" }); structures.flush();`
- `structures.flush(2)` rebuilds at most two squares per call, to spread the work over several frames.
- `structures.owner(entity)` tells which structure a body or part entity belongs to. To find the exact
  part under the crosshair in merged mode, use `collection.pick(ray)`.

Shallot does not free the graphics memory of removed meshes before the world ends. The adapter frees
the buffers itself once no mesh uses them any more. Meshes packed together share buffers; with
`flushMeshes` every map square gets its own, so that its memory comes back as soon as it is rebuilt.
`flushMeshes` is marked as internal in Shallot 0.11.3. Without it everything works too, but the memory
of the first squares is only freed when all of them have been replaced.

## The simple way: a GLB file

`scallion build yard.scallion --out yard.glb --strict`, then `loadGltfScene` of Shallot. Only for looks: nothing is solid, and
after every change the file has to be built again.

- Use the merged GLB, the default. The instanced one (`--mode instanced`) needs `EXT_mesh_gpu_instancing`, which Shallot
  0.11.3 does not support.
- `loadGltfScene` wants a whole address: `new URL("yard.glb", location.href).href`.

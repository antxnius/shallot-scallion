<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Examples

| Folder | What it shows |
|---|---|
| [shallot](shallot) | A small field to walk around in, made with the [Shallot](https://github.com/dylanebert/shallot) engine: road, fences, wall and paving on uneven ground, with collision. Press B to draw your own fence. |
| [multiplayer.md](multiplayer.md) | How to build together over a network. |
| [placements](placements) | Files for `scallion build`. |

## Shallot example

From the root of the repository, after `npm install`:

```sh
npx vite examples/shallot          # opens a local server, the address is printed
npx vite build examples/shallot    # writes examples/shallot/dist
npx tsc -p examples/shallot        # checks the types
```

It needs a browser with WebGPU. `?view=overview` in the address shows everything from above.

The code is plain JavaScript with type comments, checked with its own `tsconfig.json`: Shallot ships
TypeScript source, which would otherwise have to pass the stricter settings of this repository.

### Using the adapter in your own game

```ts
import * as shallot from "@dylanebert/shallot";
import { flushMeshes } from "@dylanebert/shallot/mesh";
import { Collection } from "@antxnius/scallion";
import { partLooks } from "@antxnius/scallion/export";
import { builtinKits } from "@antxnius/scallion/kits";
import { readModels } from "@antxnius/scallion/models";
import { createPartLibrary } from "@antxnius/scallion/parts";
import { ShallotStructures } from "@antxnius/scallion/shallot";

// Before the game starts. Leave this out, and `models` below, for plain meshes made by code.
const models = readModels(new Uint8Array(await (await fetch("models.glb")).arrayBuffer()));

// In the `initialize` of your plugin:
const collection = new Collection({ kits: builtinKits, terrain });
const structures = new ShallotStructures(world, { ...shallot, flushMeshes }, {
  library: createPartLibrary({ models }),
  looks: partLooks({ models }),
  colliders: true, // needs StandardPhysicsPlugin
});

// Whenever something was built, changed or removed:
collection.set("fence-1", placement);
structures.apply(collection.update(), (id) => collection.kit(id));
```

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

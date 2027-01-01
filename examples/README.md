<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Examples

| Folder | What it shows |
|---|---|
| [shallot](shallot) | A small field to walk around in, made with the [Shallot](https://github.com/dylanebert/shallot) engine: road, fences, wall and paving on uneven ground, with collision. Press B to draw your own fence. |
| [three](three) | A farm from a `.scallion` file, drawn with plain [three.js](https://threejs.org), without a game engine. You can look around, draw your own fences and remove them again. |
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

How to use the adapter in your own game, load a `.scallion` file with collision, or load a GLB instead:
[skills/scallion/references/shallot.md](../skills/scallion/references/shallot.md).

## three.js example

```sh
npx vite examples/three          # opens a local server, the address is printed
npx vite build examples/three    # writes examples/three/dist
npx tsc -p examples/three        # checks the types
```

It needs a browser with WebGL 2. The whole code is in [three/src/main.js](three/src/main.js); nothing is solid in it. Hills,
collision, picking and loading a GLB are explained in
[skills/scallion/references/three.md](../skills/scallion/references/three.md).

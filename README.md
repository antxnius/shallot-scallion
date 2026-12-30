<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

English | [Deutsch](README.de.md)

# Scallion for Shallot

Draw a line and get a fence, a wall or a road. Draw a rectangle and get paving, a field or a wood.
Scallion is a browser editor and a TypeScript library that build low-poly structures for games out of
many small parts, by rule. It is made for the [Shallot](https://github.com/dylanebert/shallot) engine
and also works without it.

Unofficial: not affiliated with or endorsed by the Shallot project.

![The editor with the sample yard](docs/images/yard.png)

- **28 kits**: paths, roads, fences, palisade, hedge, dry stone wall, rampart, footbridge, stream,
  timber-frame, plank, barn and stone walls, paving, floor, field, meadow, woodland, rubble, market
  stall, wood pile, shelf, clutter and a gable roof. They look medieval; nobody has checked them
  against history.
- **Longer means more parts.** Pieces are only scaled within limits set by the kit. If something
  does not fit, the result says so in a warning.
- **Same input, same output.** A multiplayer game only sends the kit, the shape, the settings and a
  seed; every client builds the same thing. See [examples/multiplayer.md](examples/multiplayer.md).
- **Kits are data.** A kit is a JSON file without code, so kits from others can be loaded and are
  checked first. Write your own in the workshop of the editor or with
  [docs/KIT-FORMAT.md](docs/KIT-FORMAT.md).
- **Exports**: GLB (merged or instanced), OBJ, JSON and CSV parts lists. Adapters for three.js and
  the [Shallot](https://github.com/dylanebert/shallot) engine.

## The editor

Needs [Node.js](https://nodejs.org) 24 or newer and a browser with WebGL 2.

```sh
npm install
npm run dev            # prints the address to open
npm run build:editor   # writes static files to dist/editor, for any web server
```

On Windows you can double-click `Scallion starten.cmd` instead.

The editor speaks German and English and also works on a phone. Projects stay in your browser until
you save them as a file or share them as a link; the link contains the whole project and nothing is
uploaded.

| | |
|---|---|
| ![Drawing a rampart](docs/images/draw.png) | ![The yard on hills](docs/images/hills.png) |
| ![Walking through the yard in the evening](docs/images/walk.png) | ![The workshop for own kits](docs/images/workshop.png) |

## The library

The core has no dependencies and runs in browsers and in Node.js. The package is not on npm; build it
with `npm run build` and install the folder, or copy `src`.

```ts
import { generate } from "@antxnius/scallion";
import { builtinKits } from "@antxnius/scallion/kits";

const kit = builtinKits.find((k) => k.id === "wattle-fence")!;
const layout = generate(
  kit,
  { type: "line", points: [[0, 0, 0], [8, 0, 0], [8, 0, 5]], openings: [{ at: 3, width: 1.4, kind: "gate" }] },
  { seed: 7, params: { height: 1.2 } },
);

layout.parts;     // instances per part: positions, rotations, scales, tints
layout.meshes;    // surfaces such as roads and floors
layout.colliders; // boxes for physics
layout.warnings;  // what did not fit
```

Pass `terrain: { height: (x, z) => number }` to follow uneven ground.

## The command line

```sh
npm run build
node dist/cli/index.js list
node dist/cli/index.js build examples/placements/farm.json --out farm.glb --out farm.csv
```

`--help` shows everything.

## Development

`npm run check` runs the type checks, all tests and both builds. How the parts belong together is
described in [docs/SPEC.md](docs/SPEC.md).

## License

MIT + No Capture License (MITNC-1.1), see [LICENSE](LICENSE). It is source-available, not an OSI
open-source license: it excludes certain AI companies and reserves text and data mining rights.

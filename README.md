<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

English | [Deutsch](README.de.md)

# Scallion for Shallot

**Fences, walls and houses for your game, to your own measurements. No modelling.**
Build with the mouse yourself, or let your AI build.

Draw a line and get a fence, a wall or a road. Draw a rectangle and get paving, a field or a wood.
Scallion is a browser editor and a TypeScript library that build low-poly structures for games out of
many small parts, by rule. It is made for the [Shallot](https://github.com/dylanebert/shallot) engine
and also works without it.

Unofficial: not affiliated with or endorsed by the Shallot project.

![The editor with the sample yard](https://raw.githubusercontent.com/antxnius/shallot-scallion/main/docs/images/yard.png)

## Who it is for

For people who make games and need fences, houses and yards **to their own measurements**, without learning to
model. Why not simply use Blender?

- You say how long, how high and where the door goes; Scallion places the parts.
- Easy to change later: move a corner or a door, and everything around it is built anew.
- All pieces share one style and one texture.
- It can also build inside the running game, so players can draw their own fences.

For a single special piece, such as a statue or a ship, Blender stays the better tool. Scallion brings no finished
houses either, and its kits all look medieval.

You can draw with the mouse in the [editor](#the-editor) or the [program for Windows](#the-program-for-windows), or let
an AI build for you [without the window](#building-with-an-ai). Both use the same files.

## What it can do

- **28 kits**: paths, roads, fences, palisade, hedge, dry stone wall, rampart, footbridge, stream,
  timber-frame, plank, barn and stone walls, paving, floor, field, meadow, woodland, rubble, market
  stall, wood pile, shelf, clutter and a gable roof. They look medieval; nobody has checked them
  against history.
- **Longer means more parts.** Pieces are only scaled within limits set by the kit. If something
  does not fit, the result says so in a warning.
- **Same input, same output.** A multiplayer game only sends the kit, the shape, the settings and a
  seed; every client builds the same thing. See [examples/multiplayer.md](https://github.com/antxnius/shallot-scallion/blob/main/examples/multiplayer.md).
- **Kits are data.** A kit is a JSON file without code, so kits from others can be loaded and are
  checked first. Write your own in the workshop of the editor or with
  [docs/KIT-FORMAT.md](docs/KIT-FORMAT.md).
- **Exports**: GLB (merged or instanced), OBJ, JSON and CSV parts lists, and pictures as PNG from the command line. Adapters for three.js and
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
| ![Drawing a rampart](https://raw.githubusercontent.com/antxnius/shallot-scallion/main/docs/images/draw.png) | ![The yard on hills](https://raw.githubusercontent.com/antxnius/shallot-scallion/main/docs/images/hills.png) |
| ![Walking through the yard in the evening](https://raw.githubusercontent.com/antxnius/shallot-scallion/main/docs/images/walk.png) | ![The workshop for own kits](https://raw.githubusercontent.com/antxnius/shallot-scallion/main/docs/images/workshop.png) |

In the menu “View” you choose between “Game style”, which uses the models made in Blender, and
“Plain”, which uses simple shapes made by code.

## The program for Windows

The same editor also comes as a small program with its own window, for Windows 10 and 11 (64 bit). It
opens and saves `.scallion` files directly and works without internet. Download
it from the [latest release](https://github.com/antxnius/shallot-scallion/releases/latest):

- `Scallion_…_x64-setup.exe` installs it for your user account and opens `.scallion` files with a
  double-click.
- `Scallion_…_x64-portable.exe` runs without installing. It needs WebView2 by Microsoft, which most
  Windows computers already have; the setup file fetches it if it is missing. Settings and the
  automatic copy of your project stay in the Windows profile of that computer, in the folders
  `io.github.antxnius.scallion` under `%APPDATA%` and `%LOCALAPPDATA%`; only what you save as a file
  travels along.

**Windows will probably warn you at the first start** (“Windows protected your PC”). The files are
not signed, because a certificate costs money every year, so Windows cannot tell who made them. The
warning does not mean that something was found, and it does not prove the opposite either. Only
download from the page above and compare the checksum with `SHA256SUMS.txt`
(`Get-FileHash <file>` in PowerShell). If it matches and you trust this project, choose “More info”
and “Run anyway”. If you would rather not, start the editor in the browser from the source code as
described above. It can do the same, but needs Node.js.

To build it yourself you need Node.js 24, [Rust](https://rustup.rs) and the C++ build tools of Visual Studio
(“Desktop development with C++”):

```sh
npm install
npm run desktop:build   # writes both files and their checksums to dist/release
npm run desktop:dev     # starts the program while you work on it
```

If the build stops with file errors in a very deep folder, set `CARGO_TARGET_DIR` to a short path.

## Building with an AI

If you make your game together with an AI agent, it can use Scallion without a window: it writes a `.scallion` file,
gets every mistake named, looks at a picture of the result and corrects it. You can open the same file in the program
and go on by hand.

![A farm from four sides, drawn without the interface, with the numbers of the structures](https://raw.githubusercontent.com/antxnius/shallot-scallion/main/docs/images/preview.png)

The package is **not on npm yet**. Until then make it yourself, with Node.js 24 or newer:

```sh
git clone https://github.com/antxnius/shallot-scallion.git
cd shallot-scallion
npm install
npm run build
npm pack                 # writes antxnius-scallion-<version>.tgz
```

Then, in the folder of your game, with the version you got:

```sh
npm install ../shallot-scallion/antxnius-scallion-0.0.6.tgz
npx --no-install scallion setup            # shows a short note for AI agents
npx --no-install scallion setup --write    # puts it into the AGENTS.md of your game; --remove takes it out again
```

After that you can simply say what you want, for example “build a timber-frame house, 8 by 5 metres, with a fence around
it”. The agent finds the guide with `npx --no-install scallion --skill`; it is also good to read for people:
[skills/scallion/SKILL.md](skills/scallion/SKILL.md). `--no-install` keeps `npx` from downloading a foreign package of the same name.

The [license](LICENSE) excludes certain AI companies, but its Section 2(d) lets independent users who are not excluded
themselves send Scallion to AI services for their own purposes.

## The library

The core has no dependencies and runs in browsers and in Node.js. Until the package is on npm, install it as
described [above](#building-with-an-ai), or copy `src`.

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

Some parts also exist as models made in Blender, all in one file with one shared texture. Load it, and
kits, exports and adapters use them; everything else keeps its plain mesh:

```ts
import { partLooks, toGlb } from "@antxnius/scallion/export";
import { readModels } from "@antxnius/scallion/models";
import { createPartLibrary } from "@antxnius/scallion/parts";

const models = readModels(new Uint8Array(await (await fetch("models/models.glb")).arrayBuffer()));
const file = toGlb({ layout, kit }, { library: createPartLibrary({ models }), looks: partLooks({ models }) });
```

`look: "plain"` in `createPartLibrary` turns them off. Layouts and share codes are the same either way.

A project file (`.scallion`) is loaded with `loadProject` from `@antxnius/scallion/project`, see
[the guide for Shallot](skills/scallion/references/shallot.md). `@antxnius/scallion/preview` draws pictures without a browser; it is for
Node.js only. `checkParams(kit, params)` names every setting that a kit does not know or allow.

Pass `terrain: { height: (x, z) => number }` to follow uneven ground.

## The command line

```sh
npm run build
node dist/cli/index.js list
node dist/cli/index.js build examples/placements/farm.json --out farm.glb --out farm.csv
node dist/cli/index.js validate examples/placements/farm.json
node dist/cli/index.js build examples/placements/farm.json --out farm.png
```

It is the same tool as the editor, only without a window, and reads and builds the same `.scallion` files. `validate`
names everything that is wrong, with the number and name of the structure. A `.png` shows the result from four sides,
with the numbers of the structures; `--view`, `--focus` and `--size` change it, `--no-labels` leaves out numbers and
titles. The command line always builds on flat ground and never overwrites a file it reads.

`--help` shows everything, with an example for each shape. The models in `models/` are used if they are there; `--look plain` leaves them out.

## Development

`npm run check` runs the type checks, all tests and both builds, and installs the finished package once into an empty
folder. The casing of the Windows program
has its own tests: `cargo test` in `src-tauri`, after `npm run desktop:page`. How the parts belong together is
described in [docs/SPEC.md](docs/SPEC.md).

## License

MIT + No Capture License (MITNC-1.1), see [LICENSE](LICENSE). It is source-available, not an OSI
open-source license: it excludes certain AI companies and reserves text and data mining rights.

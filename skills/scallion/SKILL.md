---
name: scallion
description: Build fences, walls, houses, roofs, paths, floors, fields and yards for a game to your own measurements with the command "scallion", look at the result as a picture and load it into a game made with Shallot or three.js. Use it whenever such structures are to be built or changed, or when a .scallion file is in the project.
---
<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Building with Scallion

You describe a line, a wall, an area or a spot in metres; a kit fills it with many placed parts by rule. All kits
share one low-poly, medieval-looking style. There are no finished houses: you build to the measurements you need.

**Use it** for fences, walls, houses, roofs, paths, paving, fields, stalls and whatever else `list` shows, above all if
the measurements matter or may change later. **Do not use it** for characters, vehicles, or a single special piece
that no kit makes; model that in Blender or elsewhere.

Run the command from the folder of the game: `npx --no-install scallion …` (Bun: `bunx --no-install scallion …`). The switch
matters: without it a foreign package with the same name might be downloaded if Scallion is not installed.

## The loop

1. `scallion list` shows all kits, `scallion info <kit>` its settings with their limits. Look there, do not guess.
2. Write **one** file, e.g. `yard.scallion`, as shown below.
3. `scallion validate yard.scallion` names everything that is wrong, with number and name of the structure.
4. `scallion build yard.scallion --out yard.png --strict --force` writes nothing if there is a warning.
5. **Open the picture and look at it.** It shows four views; the numbers are the places in the file, the printed list
   gives size and position of each. Look closer with `--view corner|back|top|front|side`, `--focus <number>`, `--size 1600x1200`.
6. Correct the file and go back to 3, until the picture shows what was asked for.

Check in the picture: does the roof sit on the walls, does the path lead to the door, does the gate lie on the path, do
plants grow where somebody has to walk? Nobody warns you about structures that run into each other. Posts, paths and fields
reach a little below 0 in the list, which is meant to be. For a picture to show around, without numbers, add `--no-labels`.

`--json` gives `validate` and `build` as data. `scallion --help` lists all options.

## The file

```json
{
  "format": "scallion-project",
  "name": "Garden",
  "structures": [
    { "name": "Path", "kit": "dirt-path", "params": { "width": 1.2 },
      "shape": { "type": "line", "smooth": true, "points": [[5, 0, 9], [5, 0, 6], [4, 0, 2]] } },
    { "name": "Fence", "kit": "wattle-fence", "params": { "height": 1.2 }, "seed": 7,
      "shape": { "type": "line", "closed": true, "points": [[0, 0, 6], [10, 0, 6], [10, 0, 0], [0, 0, 0]],
                 "openings": [{ "kind": "gate", "at": 5, "width": 1.4 }] } }
  ]
}
```

`"format"` must be there, or the program for people cannot open the file. Of a structure only `kit` and `shape` are
needed. Give every structure a `name`: messages and pictures use it. Another `seed` (a whole number) gives another
random look with the same measurements.

## Coordinates

Metres, Y is up, heights count from the ground (0). In the top view X goes right and **+Z goes down, towards the
viewer**; that is the front. Angles are degrees seen from above, counter-clockwise: 0 runs along +X, 90 along −Z, 180
along −X, 270 along +Z.

## The four shapes

| Shape | What you give | Openings |
|---|---|---|
| `line` | `points`, optional `closed`, `smooth` | `gate` (stays shut in the game, nobody gets through), `gap` (open): **`at` is the middle**, in metres along the line from the first point |
| `face` | `origin` (foot where the wall starts), `angle`, `length`, `height` | `door`, `window`, `gap`: **`x` is the left edge**, in metres from `origin`; `y` is its foot |
| `area` | `points` around it, optional `holes`, `avoid` | |
| `spot` | `position` (middle of the foot), `angle`, `size` `[length, height, depth]` | |

Details and an example of each: [references/shapes.md](references/shapes.md).

## A house to your own measurements

Four walls and a roof. Choose the rectangle first: `W` along X, `D` along Z, wall height `H`, all **from the middle of
one wall to the middle of the opposite one**. Inside is one wall thickness less, outside one more (0.2 m for the framed
walls, the setting `thickness` for `stone-wall`).

1. **Walls.** Go around so that every wall starts exactly where the last one ended, its front outside. With the corner
   at the back left at `(X, Z)`:

   | Wall | `origin` | `angle` | `length` |
   |---|---|---|---|
   | front | `[X, 0, Z+D]` | 0 | W |
   | right | `[X+W, 0, Z+D]` | 90 | D |
   | back | `[X+W, 0, Z]` | 180 | W |
   | left | `[X, 0, Z]` | 270 | D |

   The walls share their corner points and overlap there. That is right: do not shorten or move them.
2. **Openings.** Seen from outside every wall runs from left to right, so `x` counts from its left end **as seen from
   outside**, also at the back. Doors have `y: 0`, windows about 0.9.
3. **Roof.** A `gable-roof` as `spot`: `position` `[X+W/2, H, Z+D/2]`, `size` `[W, R, D]`, the same angle as the front wall,
   and the setting `wallThickness` as thick as the walls. `R` is the height of the ridge **above the walls** and makes the
   pitch: 0.3 times the shorter side gives about 30°, 0.5 times 45°, 0.6 times a steep 50°. The overhang comes on top by
   itself; the ridge runs along the longer side.
4. **Floor, if wanted.** There is none by itself: add a `plank-floor` as `area` over the four corner points of the walls.
5. **Turned house.** Add the same angle `a` to all four walls and the roof. From a wall that starts at `(x, z)` the next
   one starts at `(x + length·cos a, z − length·sin a)`, with `a` of that wall. The roof stands in the middle of two
   opposite corners.

An example: a house 8 m wide and 5 m deep with walls of 2.4 m, its corner at (0, 0), and a path to the door.

```json
{
  "format": "scallion-project",
  "name": "House",
  "structures": [
    { "name": "Front", "kit": "timber-frame-wall",
      "shape": { "type": "face", "origin": [0, 0, 5], "angle": 0, "length": 8, "height": 2.4, "openings": [
        { "kind": "door", "x": 1.5, "y": 0, "width": 1, "height": 2 },
        { "kind": "window", "x": 4.6, "y": 0.9, "width": 1.2, "height": 0.9 }] } },
    { "name": "Right", "kit": "timber-frame-wall",
      "shape": { "type": "face", "origin": [8, 0, 5], "angle": 90, "length": 5, "height": 2.4 } },
    { "name": "Back", "kit": "timber-frame-wall",
      "shape": { "type": "face", "origin": [8, 0, 0], "angle": 180, "length": 8, "height": 2.4 } },
    { "name": "Left", "kit": "timber-frame-wall",
      "shape": { "type": "face", "origin": [0, 0, 0], "angle": 270, "length": 5, "height": 2.4 } },
    { "name": "Roof", "kit": "gable-roof", "params": { "wallThickness": 0.2 },
      "shape": { "type": "spot", "position": [4, 2.4, 2.5], "angle": 0, "size": [8, 2.5, 5] } },
    { "name": "Path", "kit": "dirt-path", "params": { "width": 1.4 },
      "shape": { "type": "line", "smooth": true, "points": [[2, 0, 5.2], [2.2, 0, 8], [1, 0, 12]] } }
  ]
}
```

One roof covers one rectangle. Inner walls, upper storeys, stairs and houses on a slope have no rules yet; say so.

**Distances.** Keep 0.3 m, with `stone-wall` 0.4 m, between two openings and from an opening to the end of a wall; for
gates in lines see shapes.md. A door needs at least 0.55 x 1.2 m to get a leaf; a person wants about 1 x 2 m.

## What lies on top

Of two surfaces on the ground **the higher one** is on top, at equal height the one later in the file. Every kit brings its
own height (a path lies above a meadow), so the order rarely matters. Plants are different: they grow through paths,
houses and gates, and stones of a meadow may lie in a fence. Keep them away with `holes` or `avoid`, see shapes.md.

## Working with the person

The same file opens in the program for people: with a double-click if Scallion for Windows is installed, otherwise with
“Open a file” in Scallion in the browser. Tell them where it lies. **After that, their file is the truth.** Before every
change read it again and change only what was asked for. Keep all other structures and fields. Never write it again from
your first plan or from a script: that deletes their work.
Exported files (`.glb`, `.png`) are results; change the `.scallion` file and build again.

## Into the game

- **Shallot:** load the file with `loadProject()` and the adapter, walls are then solid: [references/shallot.md](references/shallot.md).
- **three.js:** the same way, with a few lines of your own for collision: [references/three.md](references/three.md).
- **Anything else, or only for looks:** `scallion build yard.scallion --out yard.glb --strict`. Without collision.

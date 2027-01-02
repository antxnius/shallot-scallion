---
name: scallion
description: Build fences, walls, houses, roofs, paths, floors, fields and yards for a game to your own measurements with the command "scallion", look at the result as a picture and load it into a game made with Shallot or three.js. Use it whenever such structures are to be built or changed, or when a .scallion file is in the project.
---
<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Building with Scallion

You describe a line, a wall, an area or a spot in metres; a kit fills it with placed parts. Not for characters or vehicles.
Write the file, build it in the same reply, then open the picture:

`npx --no-install scallion build yard.scallion --out yard.png --strict --force`

For a 3D model add `--out yard.glb` to the same command (no collision in it). Always with `--no-install` (Bun: `bunx --no-install`),
otherwise a foreign package of the same name may be downloaded. If Scallion is not found, say so.

```json
{ "format": "scallion-project", "structures": [
  { "name": "Fence", "kit": "wattle-fence", "params": { "height": 1.2 }, "shape": { "type": "line", "points": [[2,0,9],[12,0,9],[12,0,3]], "openings": [{ "kind": "gate", "at": 13, "width": 1.4 }] } },
  { "name": "Wall", "kit": "plank-wall", "shape": { "type": "face", "origin": [3,0,4], "angle": 0, "length": 6, "height": 2.5, "openings": [{ "kind": "door", "x": 1, "y": 0, "width": 1, "height": 2 }, { "kind": "window", "x": 3.5, "y": 0.9, "width": 1, "height": 0.9 }] } },
  { "name": "Wood", "kit": "woodland", "params": { "trees": 6 }, "shape": { "type": "area", "points": [[15,0,0],[30,0,0],[30,0,12],[15,0,12]] } },
  { "name": "Pile", "kit": "wood-pile", "shape": { "type": "spot", "position": [10,0,5], "angle": 90, "size": [2,1.2,0.6] } }
] }
```

- Y is up, +Z towards the viewer. Angles from above, counter-clockwise: 0 along +X, 90 along −Z.
- `at`: middle of the gate, in metres along the whole line from its first point, around corners too. `x`: left edge, in metres from
  `origin`, seen from outside. Neither is a world coordinate. Lines take `gate` (stays shut in the
  game, nobody gets through) and `gap` (open); walls `door`, `window`, `gap`. Keep 0.5 m to ends, corners and other openings
  (`rampart` 0.7 m, at corners 1.2 m).
- Lines may be `"closed": true` (do not repeat the first point) or `"smooth": true` (paths). `town-road`:
  `"bends": [0,12,0]`, radii; roads that meet join.
- `position`: middle of the foot; `size`: length, height, depth. At angle 0 the length runs along X and the front looks to +Z.
- `name`, `params`, `seed` (another number, another random look) may be left out; the defaults are good.

**House** W x D, back left corner (X,Z), wall height H, from wall centre to wall centre. Four walls, fronts outside, sharing their
corners: front `[X,0,Z+D]` angle 0 length W; right `[X+W,0,Z+D]` 90 D; back `[X+W,0,Z]` 180 W; left `[X,0,Z]` 270 D. Roof:
`gable-roof` at `[X+W/2,H,Z+D/2]`, angle 0, `size` `[W,R,D]`, R = ridge above the walls, 0.3 to 0.6 of the shorter side; the
overhang comes by itself; `wallThickness` 0.2, over `stone-wall` 0.44 (its `thickness`). Doors stand open unless `doors` is `closed`. Turned houses, floors:
[references/house.md](references/house.md). Upper storeys, stairs, inner walls and slopes have no rules yet; say so.

**Check.** The command names wrong settings and openings that do not fit; correct them and build again. It does not see wrong
places. Look in the picture: roof on the walls, doors to the outside, gate on the path, nothing growing in paths, houses or gates
(`holes`, `avoid`: [references/shapes.md](references/shapes.md)). If all is right, you are done. Closer: `--view top`,
`--focus <number>`, with `--size 640x480`.

**Changing a file:** people open it in the program and edit it, so read it again first and change only what was asked. Never write it
again from your first plan or a script; that deletes their work. `.glb` and `.png` are results: change the
`.scallion` file and build again. If a changed kit is the only warning, build without `--strict`.

**Into the game:** [Shallot](references/shallot.md), [three.js](references/three.md).

## Kits

All settings; `?` is true or false. Of `trees` about 80 % come up, and with the default `treeDistance` 2.75 at most about 6 per
100 m²; for a denser wood take 1.5. Limits: `npx --no-install scallion info <kit>`.

- line: **town-road** (surface asphalt|setts|earth, width, pavement auto|both|left|right|none, pavementWidth, line?, start straight|round|turn, end straight|round|turn, grass 0-8/m²); **dirt-path** (width, ruts?, grass 0-8/m², stones 0-2/m²); **cobbled-street** (width, stone, kerb?, missing, grass 0-8/m²); **corduroy-road** (width, log, ragged, grass 0-8/m²); **wattle-fence** (height, spacing, leaning); **post-and-rail-fence** (height, rails, spacing, crooked 0-1); **plank-fence** (height, gap, top point|slant|round|flat, uneven 0-1); **palisade** (height, ragged, walk none|right|left); **hedge** (height, width, flowers?, grass 0-8/m²); **dry-stone-wall** (height, width, coping?, grass 0-8/m²); **rampart** (height, thickness, side right|left|both); **footbridge** (width, arch, railing both|left|right|none, piles?, depth); **stream-bank** (width, bank, stones 0-6/m², reeds 0-4/m², grass 0-6/m²); **rope-line** (height, spacing, ropes, sag, hanging none|pennants|lanterns)
- face: **timber-frame-wall** (bay, railSpacing, braces none|ends|zigzag|cross, infill plaster|wattle|boards|none, doors open|closed|none, windows lattice|shutters|both|none); **plank-wall** (plankHeight, bay, railSpacing, braces none|ends|zigzag|cross, doors open|closed|none, windows lattice|shutters|both|none); **barn-wall** (boardWidth, slit, battens?, bay, railSpacing, braces none|ends|zigzag|cross, doors open|closed|none, windows lattice|shutters|both|none); **stone-wall** (thickness, stoneSize, doors open|closed|none, windows lattice|shutters|both|none)
- area: **paving** (pattern rough|bond|cobbles, slabSize, angle, curb?); **plank-floor** (boardWidth, angle, rise); **ploughed-field** (furrow, crop none|cabbage|grain, plantSpacing, angle); **meadow** (grass 0-5/m², flowers 0-1.5/m², bushes 0-10/100m², fade, ground?); **woodland** (trees 0.5-14/100m², treeDistance, conifers 0-1, undergrowth 0-1, edgeDistance, ground?); **rubble** (amount, timbers?, ground?)
- spot: **market-stall** (colour red|blue|green|ochre|none, wares food|pottery|mixed, stock 0-1, counterHeight); **wood-pile** (kind split|logs, pieceSize, cover?); **shelf** (shelves, fullness 0-1, wares pottery|food|mixed); **clutter-heap** (amount, barrels 0-1); **gable-roof** (covering thatch|shingles|tiles|boards, gable plaster|boards|none, wallThickness, overhangGable, overhangEaves)

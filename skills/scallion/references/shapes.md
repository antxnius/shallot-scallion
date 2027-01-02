<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# The four shapes

Every example is one entry for `"structures"` in a `.scallion` file. Metres, Y up. Lengths are rounded to centimetres.

## Line: fences, free-standing walls, paths, hedges, bridges

```json
{ "name": "Fence", "kit": "post-and-rail-fence",
  "shape": { "type": "line", "points": [[0, 0, 0], [8, 0, 0], [8, 0, 5]],
             "openings": [{ "kind": "gate", "at": 10, "width": 1.6 }] } }
```

- A `gate` stays shut in the game, nobody gets through; a `gap` is open.
- `at` is the **middle** of the opening, measured along the whole line. Here the first piece is 8 m long, so 10 lies 2 m
  after the corner: the gate goes from 9.2 to 10.8.
- Gate at a path: walk along the line to the place where the path crosses it and add up the lengths.
- `"closed": true` joins the last point with the first; do not repeat the first point.
- `"smooth": true` makes a curve through the points. Good for paths, wrong for fences with corners.
- Gates in fences, hedges and walls: keep 0.5 m to the ends, to corners and to the next gate, with `rampart` 0.7 m and 1.2 m
  to corners. Roads and bridges need more at corners. If it is too little, `opening-close` names the gate and the distance.
- Lines follow the ground and ignore the Y of their points. Only `footbridge` uses it.

## Roads

```json
{ "name": "Main road", "kit": "town-road",
  "shape": { "type": "line", "points": [[0, 0, 0], [30, 0, 0], [45, 0, 20]], "bends": [0, 15, 0] } }
```

```json
{ "name": "Side road", "kit": "town-road", "params": { "surface": "setts", "width": 4, "end": "turn" },
  "shape": { "type": "line", "points": [[15, 0, 0], [15, 0, -25]], "bends": [0, 0] } }
```

- `bends`: one radius in metres for **every** point, 0 for a sharp corner. The line is straight in between. It does not run
  through a rounded point but cuts the corner. 8 to 20 looks good; what does not fit gets smaller by itself. Not with `smooth`.
- Roads join by themselves: let one end on the middle line of another, or cross it. Nothing else is needed.
- `width` is only the carriageway. A pavement of `pavementWidth` comes on each side (`pavement`: `auto`, `both`, `left`, `right`,
  `none`; `auto` leaves it out on earth). A usual road is 8.5 m wide in all, so walls stay 4.5 m away from its middle.
- Open ends: `start` and `end` are `straight`, `round` or `turn`, a turning place. Keep 7 m free around one.
- `road-tight` means the angle is too sharp or two roads are too close: turn or move one of them.
- `road-turn` means a turning place had no room: move the end away from other roads, or use `round`.

## Face: walls of houses

```json
{ "name": "Wall", "kit": "plank-wall",
  "shape": { "type": "face", "origin": [0, 0, 0], "angle": 0, "length": 6, "height": 2.5, "openings": [
    { "kind": "door", "x": 1, "y": 0, "width": 1, "height": 2 },
    { "kind": "window", "x": 3.5, "y": 0.9, "width": 1, "height": 0.9 }] } }
```

- `x` is the **left edge** of the opening, `y` its foot. The door goes from 1 to 2, the window from 3.5 to 4.5.
- The wall begins at `origin` and runs in the direction of `angle`. Seen from its front it runs from left to right; at
  angle 0 the front looks towards +Z. Doors open to the front.
- The drawn line is the middle of the wall. The height does not include the roof.
- `gap` is a hole without a door or window in it.

## Area: paving, floors, fields, meadows, woods

```json
{ "name": "Meadow", "kit": "meadow",
  "shape": { "type": "area", "points": [[0, 0, 0], [12, 0, 0], [12, 0, 9], [0, 0, 9]],
             "holes": [[[1, 0, 1], [5, 0, 1], [5, 0, 5], [1, 0, 5]]],
             "avoid": [[7, 7, 1], [8.5, 7, 1], [10, 7, 1]] } }
```

- `points` go once around the area in either direction, without repeating the first one.
- `holes` are outlines cut out of it, for the ground under a house or a field. Grass fades out at the edge of a hole as it
  does outside. Make the hole 0.5 m smaller all around than a field in it, or a bare ring stays; under a house take the
  corner points of its walls.
- `avoid` are circles `[x, z, radius]` in which nothing is scattered; the grass surface itself goes on.
  - Along a path: radius = half its width + 0.35, and from one circle to the next at most one radius. For a path 1.4 m wide
    that is 1.05 and 1.05. A smooth path goes exactly through its `points`, so put circles there and between them.
    Move them if the path moves.
  - At a fence or gate: the stones of a `meadow` may lie in it and cannot be turned off. Put a circle on each one you see
    in the view from above.
- Without them, plants stand in paths, houses and gates. No warning tells you.
- Areas follow the ground and ignore the Y of their points. Only `plank-floor` uses it; its setting `rise` adds stilts.

## Spot: roofs, stalls, piles, shelves

```json
{ "name": "Stall", "kit": "market-stall",
  "shape": { "type": "spot", "position": [0, 0, 0], "angle": 180, "size": [3, 2.5, 2] } }
```

- `position` is the middle of the foot, `size` is `[length, height, depth]`, `length` in the direction of `angle`.
- At angle 0 the front looks towards +Z, at 180 towards −Z.
- A spot keeps the height you give. Only a roof should stand above 0; `validate` names what hangs in the air.

## What lies on top

Of two surfaces on the ground **the higher one** is on top, at equal height the one later in the file. Every kit brings its
own height (a path lies above a meadow), so the order rarely matters. Plants are different: they grow through paths,
houses and gates, and stones of a meadow may lie in a fence. Keep them away with `holes` or `avoid`.

Posts, paths and fields reach a little below 0 in the printed list, which is meant to be.

## Own kits

If no kit fits, a new one is a JSON file without code: see [docs/KIT-FORMAT.md](../../../docs/KIT-FORMAT.md). Put it into the
list `"kits"` of the `.scallion` file, then it travels along, or name it with `--kits <file>`.

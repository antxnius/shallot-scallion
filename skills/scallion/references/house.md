<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# A house to your own measurements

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
gates in lines see [shapes.md](shapes.md). A door needs at least 0.55 x 1.2 m to get a leaf; a person wants about 1 x 2 m.

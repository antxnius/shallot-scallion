<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Kit format

A kit is one JSON object: data, never code. This page lists every field. `validateKit(json)` checks a
kit and names each mistake with its path; unknown fields are mistakes, so typos do not go unnoticed.

Metres, degrees, Y up, right-handed. +X points along the line, **+Z to the right of travel**, Y up.
The origin of a part and of every box is its **bottom centre**.

- [Kit](#kit) · [Params](#params) · [Parts](#parts) · [Shapes](#shapes)
- [How nodes work](#how-nodes-work) · [Expressions](#expressions) · [Common fields](#common-fields)
- Nodes: [part](#part) · [group](#group) · [choice](#choice) · [repeat](#repeat) · [stack](#stack) ·
  [along](#along) · [grid](#grid) · [scatter](#scatter) · [strip](#strip) · [fill](#fill) · [roof](#roof)
- [Warnings](#warnings) · [Limits](#limits) · [Rules for stable kits](#rules-for-stable-kits)

In the tables, *Num* is a number or an expression in quotes (`"height * 0.5"`).

## Kit

A complete kit, a simple fence:

```json
{
  "id": "simple-fence",
  "version": "1.0.0",
  "name": { "en": "Simple fence", "de": "Einfacher Zaun" },
  "shape": "line",
  "params": {
    "height": { "type": "number", "label": { "en": "Height", "de": "Höhe" }, "min": 0.8, "max": 1.6, "step": 0.1, "default": 1.2 }
  },
  "parts": {
    "post": { "mesh": "post", "size": [0.12, 1.2, 0.12], "axis": "y", "tolerance": [0.6, 1.4], "collider": "box", "cost": { "wood": 1 } },
    "rail": { "mesh": "rail", "size": [2, 0.1, 0.05], "cost": { "wood": 1 } }
  },
  "root": {
    "type": "along",
    "spacing": 2,
    "post": { "type": "part", "part": "post", "height": "height", "jitter": { "rotate": [2, 180, 2] } },
    "between": {
      "type": "repeat", "count": 2, "step": [0, "height * 0.4", 0], "center": false, "offset": [0, "height * 0.35", 0],
      "node": { "type": "part", "part": "rail", "length": "length", "tile": true }
    }
  }
}
```

| Field | Type | Meaning |
|---|---|---|
| `id` | name, required | Unique id. Names use letters, digits, `_`, `-`, start with a letter, at most 64 characters. |
| `version` | `"1.2.3"`, required | Raise it whenever the result changes. |
| `name`, `description` | `{ "en": "...", "de": "..." }` | `name` is required, `de` is optional. |
| `shape` | `line`, `face`, `area`, `spot`, required | What the player draws. |
| `tags` | list of names | For filters in an editor. |
| `defaultSize` | `[length, height, width]` | Suggested size for a new spot or face. |
| `params` | name to [param](#params) | At most 32. Settings for the player. |
| `parts` | name to [part](#parts), required | At most 128. The output lists parts in this order. |
| `root` | [node](#how-nodes-work), required | The rule. |
| `limits` | see [Limits](#limits) | May only lower the general limits. |

The kit hash covers everything except names, descriptions, labels, tags and `defaultSize`. The order of
fields does not matter, except in `params`, `parts` and `vars`, where it can change the result.

## Params

```json
{
  "spacing": { "type": "number", "min": 1, "max": 3, "step": 0.1, "default": 2, "unit": "m", "label": { "en": "Spacing" } },
  "rails": { "type": "integer", "min": 1, "max": 5, "default": 2 },
  "gate": { "type": "boolean", "default": true },
  "style": { "type": "choice", "options": [{ "value": "plain" }, { "value": "fancy", "label": { "en": "Fancy" } }], "default": "plain" }
}
```

- Values are clamped to `min`..`max` and snapped to `min + k * step`. Default step: 0.01, for integers 1;
  smallest step 0.001. At most 4 decimals.
- In expressions a boolean is 1 or 0 and a choice is text: `"style == 'fancy'"`.
- Names must not contain `-` and must not be a [built-in variable](#expressions).
  Exception: `height` and `width` (and on areas `length`) may be used where the shape has no such size.
  The built-in variable then **starts with the value of the parameter**; boxes further inside still set
  their own. `param.height` always means the parameter.

## Parts

| Field | Default | Meaning |
|---|---|---|
| `mesh` | required | Name in the part library, or of a model in `models/models.glb`. |
| `size` | required | `[length X, height Y, width Z]` in metres. |
| `axis` | `"x"` | Main axis: the one that is fitted and tiled. Use `"y"` for posts and pickets. |
| `tolerance` | `[0.85, 1.15]` | Allowed scale. `[min, max]` is for the main axis. `{ "length": [..], "height": [..], "width": [..] }` sets single axes; unnamed ones keep the default. All other axes are fixed at 1. |
| `options` | | Numbers, texts and booleans for the part library. |
| `material` | | Overrides the material of the mesh. |
| `tint` | | `[r, g, b]`, linear colour multiplier, 0 to 4. |
| `collider` | `"none"` | `"box"` (the part's size) or `{ "size": [x, y, z], "offset": [x, y, z] }`, offset to the bottom centre. |
| `walkable` | `false` | Characters can stand on the collider. |
| `cost` | | Building cost per piece, e.g. `{ "wood": 2 }`. |
| `name` | | Localised name. |

A part is **never** scaled outside its tolerance. If nothing fits, the nearest allowed size is used and
the layout gets a `stretch` warning.

## Shapes

```json
{ "type": "line", "points": [[0, 0, 0], [10, 0, 0], [10, 0, 6]], "closed": false, "smooth": false,
  "openings": [{ "at": 5, "width": 1.2, "kind": "gate" }] }
```
`at` is the **middle** of the opening, measured horizontally from the start. On a closed line an opening may
lie across the start. Kinds: `gate`, `gap`.

Instead of `smooth` a line may have `bends`, one radius in metres for every point, 0 for a sharp corner:
```json
{ "type": "line", "points": [[0, 0, 0], [20, 0, 0], [20, 0, 15]], "bends": [0, 8, 0] }
```
It then consists of straight pieces and arcs without a kink. Arcs get smaller where there is too little room.
Roads also carry `joins`, `stretch` and `room`, which `joinRoads()` works out from all roads; never write them by hand.

```json
{ "type": "face", "origin": [0, 0, 0], "angle": 0, "length": 6, "height": 2.6,
  "openings": [{ "x": 1, "y": 0, "width": 1, "height": 2, "kind": "door" }] }
```
`origin` is the lower corner where the wall starts. `angle` 0 runs along +X, 90 along -Z; `"direction": [x, z]`
may be given instead. `x`, `y` are the **lower left corner** of the opening. Kinds: `door`, `window`, `gap`.
Seen from +Z (the front) the wall runs from left to right.

```json
{ "type": "area", "points": [[0, 0, 0], [8, 0, 0], [8, 0, 6]], "holes": [[[5, 0, 1], [6, 0, 1], [6, 0, 2]]], "avoid": [[2, 1, 0.5]] }
```
`avoid` are circles `[x, z, radius]`, respected by `scatter` only. Self-crossing outlines follow the even-odd rule.

```json
{ "type": "spot", "position": [0, 0, 0], "angle": 45, "size": [3, 2.2, 2] }
```
`size` is `[length, height, width]`.

All lengths are rounded to centimetres, angles to 0.01 degrees. A terrain only affects lines and areas:
they stand on the ground and the drawn heights are ignored (unless `"ground": "shape"`). Faces and spots
always keep their drawn height.

## How nodes work

The root node receives the shape. Every node works in one of three spaces:

| Space | Where | Possible nodes |
|---|---|---|
| line | root of a `line` kit | all except `grid`, `fill`, `roof`; `road` only here |
| area | root of an `area` kit | all except `road` (`grid` is always a floor) |
| box | root of `face` and `spot` kits, and everything inside `along`, `grid`, `scatter`, `roof` | all except `road` |

A box has a position, a rotation and the sizes `length` (X), `height` (Y), `width` (Z). `group`, `choice`,
`repeat` and `stack` pass their space on. In line and area space only a `part` may use `rotate`, `scale`
and the matching jitter; elsewhere put them on nodes inside a box.

Typical pattern: `along` cuts a line into boxes, `grid` fills a box, `part` fits a piece into a cell.

## Expressions

Operators, weakest first: `? :`, `||`, `&&`, `== !=`, `< <= > >=`, `+ -`, `* / %`, unary `- + !`, brackets.
True is 1, false is 0. `%` always gives a result with the sign of the divisor. Text in single quotes can
only be compared. At most 256 characters.

Functions: `min max floor ceil round abs sqrt sign clamp(v,lo,hi) lerp(a,b,t) mod(a,b)`,
`sin cos tan` (degrees), `rand(n)` (random 0 to 1, a different one for each whole number n).

| Variable | Meaning |
|---|---|
| `length`, `height`, `width` | Size of the current box. Line root: `length` is the whole line. Area root: `length`, `width` are the extents along X and Z. |
| `index`, `count` | Number of the item (from 0) and how many there are, from the nearest `along`, `grid`, `repeat`, `stack`, `scatter` or roof. |
| `t` | Position 0 to 1: along the line, through the rows of a grid, or through the items. In `scatter`: strength of the falloff. |
| `random` | Random 0 to 1, fixed for each node and item. |
| `segment` | `along`: number of the section between corners, ends and openings. `roof`: number of the slope or wall. |
| `drop` | `along` with `"follow": "step"`: height difference between both ends of the span. Posts of `along` and cells of `grid` with `"ground": "shape"`: height above the terrain (0 without terrain), for legs that reach the ground. |
| `bend` | Corner posts of `along`: degrees by which the line turns there, positive to the left. `"rotate": [0, "-bend / 2", 0]` lines a piece up with the section before the corner, `"bend / 2"` with the one after. |
| `row`, `column`, `rows`, `columns` | `grid`. On areas with fixed cells `row` and `column` count from the first point and may be negative. |
| `edge` | `scatter`: distance to the edge in metres. |

Plus all params and all `vars` of surrounding nodes. Inner containers replace `index` and friends; keep an
outer value with `"vars": { "layer": "index" }`.

## Common fields

Every node may have these. They are applied in this order:

| Field | Type | Meaning |
|---|---|---|
| `id` | name | Unique. Shows up in warnings and picking, and keeps random values when nodes around it move. **Give ids to all nodes that use randomness.** |
| `vars` | name to Num | Local variables for this node and everything inside. Each may use those before it, so their order counts. |
| `when` | Num | Leave out if 0. |
| `chance` | Num | Probability 0 to 1. |
| `offset` | `[x, y, z]` Num | Shift. On a line z runs parallel to the line and x must be 0 for `along` and `strip`. |
| `jitter.position` | `[x, y, z]` Num | Random shift, plus or minus. |
| `rotate` | `[x, y, z]` Num | Degrees; Y is applied outermost, then X, then Z. |
| `jitter.rotate` | `[x, y, z]` Num | Random rotation, plus or minus. |
| `scale`, `jitter.scale` | Num | Uniform size; jitter 0.1 means 0.9 to 1.1, at most 1. Nested sizes multiply and stay between 0.001 and 1000. Not limited by the tolerance, as nothing is distorted. |
| `tint`, `jitter.shade` | `[r, g, b]`, Num | Colour multiplier and random brightness (0 to 1). |

## part

```json
{ "type": "part", "part": ["rail", "railShort"], "length": "length", "tile": true, "jitter": { "shade": 0.1 } }
```

| Field | Default | Meaning |
|---|---|---|
| `part` | required | Name in `parts`, or a list of up to 16. From a list the best fitting part is used: within tolerance first, then fewest pieces, then least change. |
| `length`, `height`, `width` | | Wanted size. Without it the axis keeps its own size. |
| `tile` | `false` | Place several pieces along the main axis if needed. Centred on X and Z, upwards on Y. |
| `misfit` | `"clamp"` | `"clamp"`: nearest allowed size plus a `stretch` warning. `"skip"`: leave it out plus `skipped-part`. |

With `tile`, lengths between two piece counts may still not fit (one 2 m rail covers 1.7 to 2.3 m, two
cover 3.4 to 4.6 m). Add a shorter part to the list to close such gaps.

## group

```json
{ "type": "group", "children": [{ "type": "part", "part": "post" }],
  "collider": { "size": ["length", "height", 0.2], "offset": [0, 0, 0], "walkable": false } }
```

`children` (at most 64) run in order. `collider` adds one box, bottom centre at the origin: much cheaper
than a collider per stone.

## choice

```json
{ "type": "choice", "options": [{ "weight": 3, "node": { "type": "part", "part": "stoneA" } }, { "weight": 1, "node": { "type": "part", "part": "stoneB" } }] }
```

Picks one option at random. `weight` defaults to 1.

## repeat

```json
{ "type": "repeat", "count": 3, "step": [0, 0.35, 0], "center": false, "node": { "type": "part", "part": "rail" } }
```

`count` required, `step` distance per item, `center` (default true) centres the row on the origin.
`"ring": radius` places the items on a circle instead, +X pointing outwards. Sizes are passed on unchanged.

## stack

```json
{ "type": "stack", "count": 4, "items": [{ "rise": 0.2, "node": { "type": "repeat", "vars": { "layer": "index" }, "count": "4 - layer", "step": [0, 0, 0.2], "node": { "type": "part", "part": "log" } } }] }
```

Layers from bottom to top. `rise` is the height of a layer and becomes `height` inside it. `count` defaults
to the number of items; more layers use the items in turn.

## along

Posts and spans along a line. Works in every space.

```json
{ "type": "along", "spacing": 2, "height": 1.1,
  "post": { "type": "part", "part": "post" },
  "between": { "type": "part", "part": "rail", "length": "length", "offset": [0, 0.8, 0] },
  "openings": { "gate": { "type": "part", "part": "gate", "length": "length" } } }
```

| Field | Default | Meaning |
|---|---|---|
| `spacing` | required | Wanted distance between posts, at least 0.01. |
| `fit` | `"adjust"` | `"adjust"`: whole number of equal spans per section. `"fixed"`: exact spacing, the last span is shorter. |
| `post`, `corner`, `start`, `end`, `edge` | | Node per position. `corner`, `start`, `end` and `edge` (beside openings) default to `post`. |
| `between` | | Node per span, in a box from post to post, X along the span. |
| `openings` | | Nodes by kind: `gate`, `gap`, `door`, `window` fill the opening; `over` and `under` fill the wall above and below on faces. Each gets a box of exactly that size. |
| `on` | see below | Which line to follow. |
| `cornerAngle` | 20 | Sharper turns are corners. Smooth lines have none. |
| `margin` | `[0, 0]` | Free distance at start and end (open lines). |
| `inset` | 0 | Shortens every span at both ends, e.g. by half a post. |
| `follow` | `"tilt"` | On slopes: `"tilt"` leans the span box, `"step"` keeps it level at the lower end (`drop` holds the difference). |
| `ground` | `"terrain"` | `"shape"` ignores the terrain and uses the drawn heights (bridges). |
| `arch` | 0 | Height of an arch in the middle; negative sags (ropes). |
| `upright` | `false` | Keeps posts vertical if the surrounding box is tilted (pickets on a slope). |
| `height`, `width` | inherited | Sizes of the boxes inside. |

Post boxes have `length` = spacing of their section, are upright and turned along the line; at corners
along the bisector. Closed lines have no doubled post.

Lines for `on`: line space `path`; area space `outline` or `holes` (every hole, one after the other; +Z points out of the area); box space `base` (default,
centre line), `top`, `front` (+Z side), `back`, `left`, `right`, `outline` (all four sides). On the sides
and outlines +Z points outwards. Only `path` and `base` have openings.

## grid

Cells on a wall (length by height), a floor (length by width), an area, or a roof slope.

```json
{ "type": "grid", "mode": "rows", "cell": [0.6, 0.3], "stagger": 0.5, "vary": 0.15,
  "node": { "type": "part", "part": "stone", "length": "length", "height": "height" } }
```

| Field | Default | Meaning |
|---|---|---|
| `cell` | required | Wanted size `[along, up]`, on floors `[along, across]`. |
| `node` | required | Runs in a box of the cell's size. |
| `plane` | `"wall"` | `"floor"` uses length by width. Areas are always floors. |
| `mode` | `"cells"` | `"cells"`: equal cells. `"rows"`: every row is cut to its exact ends, openings and slanted outlines; best for planks, stones and shingles. |
| `fit` | `"adjust"`, areas `"fixed"` | `"adjust"` changes the cell so that everything is filled exactly. `"fixed"` keeps it. |
| `gap` | `[0, 0]` | Joint between cells. |
| `stagger` | 0 | Shift of every second row as part of a cell (0.5 = running bond). In `cells` mode this leaves gaps at the ends. |
| `vary` | 0 | `rows`: random cuts, 0 to 0.45 of a cell. |
| `minPiece` | a quarter cell | `rows`: shorter pieces at the ends are merged with their neighbour. |
| `edge` | `"inside"` | `cells`: `"center"` also keeps cells that only have their centre inside. |
| `angle` | 0 | Floors: direction of the rows. |
| `align` | `"edge"` | Areas: angle counts from the first edge, or `"world"` from the X axis so that neighbouring areas match. |
| `openings` | `"skip"` | `"ignore"` builds across doors and windows. |
| `ground` | `"terrain"` | Areas: `"shape"` ignores the terrain. |

In `rows` mode the pieces run from about `minPiece` to 1.5 cells (more with `vary`). Give the part a wide
enough tolerance or offer several lengths, and always use `"length": "length"`.

## scatter

```json
{ "type": "scatter", "id": "grass", "density": 2, "minDistance": 0.4, "margin": 0.2, "falloff": 1,
  "avoid": [{ "node": "trees", "distance": 1.2 }],
  "node": { "type": "part", "part": "tuft", "jitter": { "scale": 0.3 } } }
```

| Field | Default | Meaning |
|---|---|---|
| `density` | required | Wanted items per square metre. An aim, not a promise: `minDistance`, `falloff` and `avoid` reduce it. |
| `node` | required | One per point, upright and randomly turned. |
| `minDistance` | 0 | Guaranteed between items of this node (on lines only approximately in curves). |
| `margin` | 0 | Free distance to the edge, holes and avoid circles. |
| `falloff` | 0 | Density rises from 0 to full over this distance from the edge. |
| `turn` | 180 | Random turn, plus or minus degrees. |
| `width` | | Line space only, required there: width of the band. |
| `avoid` | | Keep away from everything placed by nodes with these ids. They must come **earlier**. For `along`, `grid` and `scatter` their items count, otherwise the position of the node. |
| `ground` | `"terrain"` | `"shape"` ignores the terrain. |

In a box it covers length by width at the bottom.

## strip

A ribbon mesh along a line: paths, streams, ramparts, ropes.

```json
{ "type": "strip", "material": "dirt", "width": 2.5, "uv": [2, 2], "soft": 0.4, "wobble": { "amount": 0.4, "scale": 3 }, "offset": [0, 0.02, 0] }
```

| Field | Default | Meaning |
|---|---|---|
| `material` | required | Name in the material palette. |
| `width` or `profile` | one required | `profile` is the cross-section from left to right, `[side, up]` (2 to 64 points): `[[-1, 0], [0, 0.3], [1, 0]]`. Left to right gives an outside that faces up. |
| `color` | `[1, 1, 1]` | Vertex colour. |
| `uv` | `[1, 1]` | Metres per texture tile `[across, along]`. |
| `step` | 1 | Distance between cross-sections. |
| `soft` | 0 | Fades alpha at both sides. |
| `wobble` | | Uneven edges, up to `amount` metres inwards, changing every `scale` metres (default 2). |
| `smooth` | `true` | `false` gives hard edges between profile segments. |
| `caps` | `false` | Closes both ends of the profile. |
| `drape` | `"each"` | Every edge follows the terrain; `"level"` keeps the cross-section level. |
| `on`, `ground`, `arch` | | As in `along`. |
| `openings` | `"skip"` | `"ignore"` continues through openings. |
| `collider`, `walkable` | `false` | Boxes along the line, up to 4 m long. |
| `cost` | | Per square metre. |

## fill

One surface over an area or the bottom of a box, holes included.

```json
{ "type": "fill", "material": "grass", "uv": [3, 3], "detail": 2, "soft": 0.5 }
```

`material`, `color`, `uv`, `cost` as in `strip`. `detail`: longest triangle edge, needed on uneven terrain
(default 0: as few triangles as possible). `soft`: alpha fades towards the edge; also limits `detail`, so
small values are expensive on large areas. `thickness`: side walls downwards. `angle`: texture direction.
`ground` as above. A fill has no collider.

## road

A road with kerbs, pavements, junctions and ends. Only in `line` kits, once, as root or directly in the root
group (which then may have no `when`, `offset` and the like).

```json
{ "type": "road", "width": 5, "left": 1.5, "right": 1.5,
  "surfaces": [{ "material": "asphalt", "uv": [3, 3] }],
  "pavement": { "material": "paving", "uv": [2, 2] }, "kerb": { "material": "stone" },
  "line": { "material": "plaster" }, "start": "'straight'", "end": "'round'" }
```

| Field | Default | Meaning |
|---|---|---|
| `width` | required | Carriageway, 0.5 to 50 m. |
| `left`, `right` | 0 | Pavements with their kerbs, seen in the direction of the line. Below 0.4 m there is none. |
| `surfaces` | required | The first one whose `when` is not 0 is used. `fringe`: soft edge of this width where there is no pavement. |
| `pavement`, `kerb` | required | `material`, `color`, `uv`, `cost` as in `strip`. |
| `line` | | Dashes along the middle, also with `when`. |
| `start`, `end` | straight | Text `'straight'`, `'round'` or `'turn'` (turning place). Not used where the road joins another one. |

`width`, `left`, `right`, `start`, `end`, `when` and `fringe` may only use parameters: other roads have to know how
wide a road is without building it. Roads of all kits join each other. `scatter` on the same line leaves out junctions,
round ends and turning places.

## roof

Over a box or a rectangular area. The ridge runs along X.

```json
{ "type": "roof", "style": "gable", "pitch": 40, "overhang": [0.3, 0.4],
  "surface": { "material": "straw", "thickness": 0.15 },
  "gable": { "type": "grid", "mode": "rows", "cell": [1, 0.2], "node": { "type": "part", "part": "plank", "length": "length", "height": "height" } } }
```

| Field | Default | Meaning |
|---|---|---|
| `style` | required | `gable`, `hip`, `shed` (low side at +Z). |
| `pitch` | 45 | Degrees, 1 to 80. |
| `base` | `height` | Height of the eaves. |
| `overhang` | `[0, 0]` | `[gable ends, eaves]`. A hip roof uses the second value on all sides. |
| `ridgeAxis` | `"auto"` | `"x"`, `"z"`, or along the longer side. A hip roof always uses the longer side, `auto` on a shed means X. |
| `surface` | | Closed slabs: `material`, `color`, `uv`, `cost`, `thickness` (default 0.1). |
| `slope` | | Node per slope in a box lying on it: `length` along the eaves, `height` up the slope, +Z outwards. A `grid` in it is clipped to the outline. |
| `gable` | | Node per upright wall under the roof (2, for a shed 3), also clipped. |
| `ridge` | | Node in a box along the ridge. |
| `collider`, `walkable` | `false` | One box per slope; approximate on hip roofs. |

## Warnings

`layout.warnings` holds `{ code, node, message, count }`:

| Code | Meaning |
|---|---|
| `stretch` | A part could not be fitted within its tolerance. |
| `skipped-part` | A part or opening was left out, also if it would lie more than 1000 km away or be that large. |
| `opening-cut` | A gate, door or window reaches beyond the end or top and was cut off there. |
| `opening-overlap` | An opening lies on another one, or above it although the kit can only place them side by side. |
| `opening-close` | Too little room beside an opening: most framed walls need 0.3 m, the stone wall 0.4 m. On lines the distance to the ends, corners and other openings follows from the parts of the kit; the message names it. |
| `degenerate-shape` | Nothing to build on, e.g. two equal points. |
| `self-crossing`, `sharp-corner`, `not-rectangular` | The shape is unsuitable; the result may look odd. |
| `road-tight` | Two roads meet at too sharp an angle or lie too close together; this one stops in front of the other. |
| `road-turn` | No room for the turning place, the road has a simpler end. |
| `road-many` | Too many roads for one file, some of them were not joined. |
| `spacing`, `density-reduced` | A value was too extreme and was changed. |
| `expression` | An expression had no usable result; 0 was used. |
| `param-adjusted` | A parameter was unknown, of the wrong type or out of range. |
| `limit-instances`, `limit-vertices`, `limit-colliders`, `limit-steps` | A limit was reached; the result is incomplete. |

The three codes for openings come once for each opening; the message begins with its place in the list, e.g.
`openings[1] (door)`. They never change what is built.

`param-adjusted` only sums up. To refuse wrong settings, ask before building: `checkParams(kit, params)` returns
one problem for each value the kit does not allow and each name it does not have, with the name that was probably
meant.

A good kit gives no warnings with default params on ordinary shapes. Check several lengths.

## Limits

| Limit | Default | Highest |
|---|---|---|
| `maxPoints` (line, or area with holes) | 256 | 1024 |
| `maxOpenings` | 64 | 256 |
| `maxDimension` (metres) | 2000 | 10000 |
| `maxInstances` | 20000 | 500000 |
| `maxVertices` (strips, fills, roofs) | 200000 | 4000000 |
| `maxColliders` | 10000 | 200000 |
| `maxSteps` (nodes visited) | 100000 | 2000000 |

Besides the steps, the computing time inside nodes (rows, scatter candidates, points on a line, expressions)
is counted. The budget grows with `maxSteps`, allows about a second by default and also ends in `limit-steps`.
It is counted in units of work, not by a clock, so it ends at the same place on every machine.

Kit files: 512 nodes, 16 levels, 128 parts, 32 params, 64 list entries. Limits given to `generate()` change
the result once they are reached, so all clients of a game must use the same ones.

## Rules for stable kits

- Random values depend on seed, node id and item, not on the order. Use ids.
- Do not use `count` or `t` for random looks: both change while a line is being drawn.
- `"fit": "fixed"` keeps all posts in place while the end is dragged; `"adjust"` shifts the posts of the
  current section, but their random values stay.
- Raise `version` with every change. The kit hash detects forgotten ones.

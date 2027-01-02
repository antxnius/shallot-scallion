<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Part library

Low-poly meshes made by code, no asset files. Shapes and colours are original; historical accuracy is
unchecked. Kits refer to a mesh by name:

```json
{ "mesh": "post", "size": [0.14, 1.3, 0.14], "axis": "y", "options": { "variant": 1 } }
```

- **Origin**: always the bottom centre. +X is the length, Y is up, +Z is the front. The bounding box is
  exactly the `size` in the kit.
- **Size**: the values below are suggestions. A mesh is built for the size in the kit, so texture and
  details are not stretched. Only `tolerance` scales the finished mesh.
- **Axis**: the core assumes `"x"`. For meshes with another axis, write `axis` in the kit. The wood
  grain follows it. Timber works along any axis.
- **Variants**: `options.variant` counts from 0. Define one part per variant and mix them with a `choice`.
- **Colour**: texture x vertex colour x tint. Use `tint` in the kit or node to change it.
- **Material**: `material` in the kit replaces the material below.
- **Tolerance**: a suggestion for the main axis; a kit has to state it (its default is 0.85 to 1.15).

```ts
import { buildTexture, materials, partCatalog, partLibrary } from "@antxnius/scallion/parts";
const mesh = partLibrary.build(kit.parts.post); // PartMesh: positions, normals, uvs, colors, indices, material
const { width, height, data } = buildTexture("wood"); // 64 x 64 sRGB RGBA
materials.wood.color; // average colour, linear RGB, if you do not use textures
```

## Models made in Blender

`createPartLibrary({ models })` uses the model of the same name instead, if there is one that fits
(see [docs/SPEC.md](../../docs/SPEC.md)). The mesh then has the material `sheet` or `sheet-cut` and
keeps it, whatever `material` says. The mesh made by code stays where

- the size in the kit is too far from the model,
- `material` asks for another material than the one below, like soil for a post, or
- `options` ask for something no model shows. A model shows it if its variant is called like it:
  `basket.apples` is used for `"filled": "apples"`.

Names that exist only as a model work as well, but only where the models are loaded.

## Meshes

### Timber

| Mesh | Size [X, Y, Z] | Axis | Material | Tolerance | Variants | Notes |
|---|---|---|---|---|---|---|
| `post` | [0.14, 1.3, 0.14] | y | wood | 0.7 to 1.3 | 3 | Round post. Hewn trunk. `top`: `flat`, `point` or `bevel`. Default `top: bevel`. |
| `squarePost` | [0.18, 2.4, 0.18] | y | wood | 0.7 to 1.3 | 3 | Square post. Squared timber, upright, cut flat at both ends. |
| `stake` | [0.24, 2.8, 0.24] | y | bark | 0.75 to 1.25 | 3 | Pointed log. Bark with a pale sharpened tip; for palisades. |
| `picket` | [0.12, 1.1, 0.03] | y | wood | 0.7 to 1.3 | 3 | Picket. Flat board. `top`: `point`, `slant`, `round` or `flat`. Default `top: point`. |
| `plank` | [2, 0.04, 0.2] | x | wood | 0.6 to 1.4 | 3 | Plank. Works in any orientation: set `size` and `axis` (`y` for upright boards). For a wall board running along X use e.g. size [2, 0.2, 0.03]. |
| `beam` | [2, 0.18, 0.18] | x | wood | 0.6 to 1.4 | 3 | Beam. Squared timber. Use `axis` `y` for a stud. |
| `brace` | [1.2, 0.3, 0.14] | x | wood | 0.7 to 1.3 | 2 | Curved brace. Curved timber lying along X, bulging upwards. Rotate about Z for a diagonal. |
| `rail` | [2.2, 0.1, 0.07] | x | wood | 0.75 to 1.25 | 3 | Split rail. Cleft, slightly crooked, thinner towards the ends. |
| `pole` | [2, 0.07, 0.07] | x | bark | 0.7 to 1.3 | 3 | Pole. Thin round branch, slightly crooked. `axis` `y` for upright ones. |
| `log` | [2, 0.26, 0.26] | x | bark | 0.75 to 1.25 | 3 | Log. Bark and pale sawn ends. |
| `firewood` | [0.4, 0.13, 0.15] | x | wood | 0.8 to 1.2 | 3 | Split firewood. Cleft quarter log, pale. |
| `stump` | [0.6, 0.4, 0.6] | y | bark | 0.7 to 1.3 | 2 | Tree stump. Flared roots, pale top. |
| `ladder` | [0.5, 2.4, 0.08] | y | wood | 0.85 to 1.15 | 1 | Ladder. Upright; rungs run along X. |

### Walls and fittings

| Mesh | Size [X, Y, Z] | Axis | Material | Tolerance | Variants | Notes |
|---|---|---|---|---|---|---|
| `wattle` | [1, 1, 0.12] | x | bark | 0.75 to 1.25 | 3 | Wattle panel. Rods woven around upright sticks. Both sides alike. |
| `panel` | [1, 1, 0.1] | x | plaster | 0.6 to 1.5 | 3 | Plaster panel. Uneven plaster. Allow height as well: tolerance { length, height }. |
| `door` | [1, 2, 0.09] | y | wood | 0.85 to 1.15 | 2 | Plank door. Front +Z, hinges at -X. Battens, iron bands and ring. |
| `shutter` | [0.45, 0.9, 0.05] | y | wood | 0.8 to 1.2 | 2 | Shutter. Front +Z, hinges at -X. |
| `window` | [0.9, 0.9, 0.1] | x | wood | 0.8 to 1.2 | 2 | Lattice window. Frame with crossing bars, open in between. |
| `gate` | [1.4, 1.1, 0.1] | x | wood | 0.75 to 1.3 | 2 | Field gate. Rails, uprights and a diagonal. Hinges at -X, front +Z. |
| `bracket` | [0.05, 0.28, 0.3] | z | wood | 0.8 to 1.2 | 1 | Shelf bracket. Wall at -Z, carries at the top. |

### Stone

| Mesh | Size [X, Y, Z] | Axis | Material | Tolerance | Variants | Notes |
|---|---|---|---|---|---|---|
| `stone` | [0.5, 0.4, 0.45] | x | stone | 0.7 to 1.3 | 3 | Boulder. Rounded, flat below. For rubble, banks, scattered stones. |
| `fieldStone` | [0.42, 0.2, 0.3] | x | stone | 0.6 to 1.5 | 3 | Wall stone. Blocky rough stone for walls. Allow height as well. |
| `block` | [0.6, 0.3, 0.3] | x | stone | 0.6 to 1.5 | 3 | Dressed block. Nearly square with chipped corners. |
| `coping` | [0.12, 0.26, 0.34] | y | stone | 0.75 to 1.3 | 3 | Coping stone. Flat stone standing on edge, on top of dry stone walls. |
| `cobble` | [0.24, 0.1, 0.2] | x | stone | 0.65 to 1.5 | 3 | Cobble. Domed top; sink it about half into the ground. |
| `slab` | [0.6, 0.07, 0.6] | x | stone | 0.65 to 1.5 | 3 | Paving slab. Flat with broken corners. Allow width as well. |

### Roof

| Mesh | Size [X, Y, Z] | Axis | Material | Tolerance | Variants | Notes |
|---|---|---|---|---|---|---|
| `shingle` | [0.2, 0.42, 0.035] | x | wood | 0.6 to 1.5 | 3 | Shingle. Lies in a slope box: height up the slope, thick butt at the bottom, +Z outwards. |
| `thatch` | [0.6, 0.7, 0.16] | x | straw | 0.6 to 1.5 | 3 | Thatch bundle. Like shingle; ragged lower edge. |
| `roofTile` | [0.2, 0.38, 0.06] | x | clay | 0.7 to 1.4 | 2 | Clay tile. Like shingle; curved. |
| `ridge` | [0.8, 0.28, 0.6] | x | straw | 0.7 to 1.4 | 2 | Thatch ridge. Saddle over the ridge, open below; slopes about 45 degrees. |
| `ridgeBoard` | [1.6, 0.14, 0.3] | x | wood | 0.6 to 1.4 | 2 | Ridge boards. Two boards in a flat V upside down. |

### Plants

| Mesh | Size [X, Y, Z] | Axis | Material | Tolerance | Variants | Notes |
|---|---|---|---|---|---|---|
| `tuft` | [0.35, 0.3, 0.35] | y | leaf | 0.7 to 1.4 | 3 | Grass tuft. 7 to 9 blades. |
| `reed` | [0.45, 1.2, 0.45] | y | leaf | 0.7 to 1.4 | 2 | Reeds. Tall blades and brown heads. |
| `flower` | [0.35, 0.35, 0.35] | y | leaf | 0.7 to 1.4 | 3 | Wild flowers. Variants: yellow, white, blue. |
| `crop` | [0.4, 0.35, 0.4] | y | leaf | 0.7 to 1.4 | 2 | Crop plant. `kind`: `cabbage` or `grain`. Default `kind: cabbage`. |
| `bush` | [1, 0.9, 1] | y | leaf | 0.7 to 1.4 | 3 | Bush. Clumps of leaves. |
| `hedge` | [1, 1.4, 0.7] | x | leaf | 0.75 to 1.3 | 3 | Hedge section. Full to both ends, so sections close up. Allow height as well. |
| `tree` | [3, 4.6, 3] | y | leaf | 0.7 to 1.4 | 3 | Broadleaf tree. Trunk in the centre. Collider about [0.4, 2, 0.4]. |
| `conifer` | [2.2, 5.2, 2.2] | y | leaf | 0.7 to 1.4 | 2 | Conifer. Trunk in the centre. |

### Goods

| Mesh | Size [X, Y, Z] | Axis | Material | Tolerance | Variants | Notes |
|---|---|---|---|---|---|---|
| `crate` | [0.6, 0.5, 0.5] | x | wood | 0.8 to 1.2 | 2 | Crate. Boards with corner battens. `open`: no lid, visible inside. Default `open: false`. |
| `barrel` | [0.56, 0.8, 0.56] | y | wood | 0.85 to 1.15 | 2 | Barrel. Upright, dark hoops. Rotate 90 degrees about Z to lay it down. |
| `basket` | [0.45, 0.3, 0.45] | y | straw | 0.8 to 1.2 | 2 | Basket. Open, visible inside. `filled`: `none`, `apples`, `bread`, `cabbage`. Default `filled: none`. |
| `sack` | [0.42, 0.6, 0.36] | y | cloth | 0.8 to 1.2 | 3 | Sack. Tied neck, slumped. |
| `bucket` | [0.32, 0.34, 0.32] | y | wood | 0.85 to 1.15 | 1 | Bucket. Open, dark hoops. |
| `pot` | [0.28, 0.34, 0.28] | y | clay | 0.8 to 1.2 | 3 | Clay pot. Jug, jar and bowl shapes. |
| `produce` | [0.4, 0.2, 0.35] | x | leaf | 0.8 to 1.2 | 2 | Heap of goods. `kind`: `apples`, `bread`, `cabbage`, `turnips`. Default `kind: apples`. |

### Cloth, rope, light

| Mesh | Size [X, Y, Z] | Axis | Material | Tolerance | Variants | Notes |
|---|---|---|---|---|---|---|
| `awning` | [2.4, 0.5, 1.6] | x | cloth | 0.8 to 1.25 | 2 | Cloth awning. High edge at -Z, sags to the low edge at +Z, scalloped. `stripes`: colour `red`, `blue`, `green`, `ochre` or `none`. Default `stripes: red`. |
| `cloth` | [0.8, 1, 0.06] | x | cloth | 0.8 to 1.25 | 2 | Hanging cloth. Hangs in the XY plane. `stripes` as above. Default `stripes: none`. |
| `pennant` | [0.22, 0.26, 0.02] | y | cloth | 0.8 to 1.25 | 3 | Pennant. Triangle hanging from the top edge; variants red, ochre, blue. |
| `ropeCoil` | [0.18, 0.12, 0.18] | y | rope | 0.8 to 1.25 | 1 | Rope lashing. Three turns around a post. |
| `lantern` | [0.18, 0.3, 0.18] | y | iron | 0.85 to 1.15 | 1 | Lantern. Hangs from the top. The pane is only a pale colour, not a light. |

## Materials

Also for `strip`, `fill` and roof `surface`. There `uv` sets the metres per tile; good values are listed.

| Material | Metres per tile | Notes |
|---|---|---|
| `wood` | 1 | Wood. Grain along u (across a strip) |
| `bark` | 1 | Bark. Grain along u |
| `stone` | 1 | Stone. |
| `cobble` | 2 | Cobbles. Painted cobbles for flat surfaces |
| `plaster` | 2 | Clay plaster. |
| `clay` | 1 | Fired clay. |
| `straw` | 1 | Straw. Stalks along v |
| `cloth` | 0.5 | Cloth. Pale; colour it with `tint` or `color` |
| `rope` | 0.25 | Rope. Diagonal twist |
| `iron` | 1 | Iron. Slightly metallic |
| `leaf` | 1 | Leaves. Nearly white; needs a green `color`. Use `grass` for ground. |
| `grass` | 2 | Grass. |
| `dirt` | 2 | Dirt. |
| `gravel` | 1.5 | Gravel. |
| `soil` | 2 | Tilled soil. |
| `mud` | 2 | Mud. |
| `water` | 3 | Water. Opacity 0.85 |
| `asphalt` | 3 | Asphalt. |
| `paving` | 2 | Paving slabs. |

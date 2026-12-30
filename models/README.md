<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Models

Medieval parts for Scallion, central Europe about 1370. Built in Blender, but completely from code:
no model is shaped by hand, no picture is downloaded. Whoever runs the script gets the same models.

| File | What it is |
|---|---|
| `models.glb` | All models. One node per model, named `barrel` or, with variants, `post.0`, `post.1` |
| `sheet.png` | The one picture all models share (1024 x 2048). It is also inside `models.glb` |
| `blender/scallion-models.blend` | The same models side by side, for looking at. Is overwritten by every build |
| `blender/pieces/*.py` | One file per subject: fences, stones, goods, plants ... **New models go here** |
| `blender/toolkit/` | The workshop: `sheet.py` paints, `craft.py` builds, `solid.py` checks |

## The look

Coarse, but built properly.

- **Big shape first.** The outline must be clear from ten metres. Few, angular faces.
- **Somebody built it.** Ask: what holds it together? How is it used? A rail sits in a hole, a hoop
  presses the staves together, a cart rests on its axle. If you cannot say what a part is for, leave it out.
- **Wear only where it happens.** Pale where hands grip, dark where earth and rain splash. Not
  everything equally crooked.
- **Visible pixels.** 64 to 96 pixels per metre on large things, up to about 150 on things you hold.
  Leaves too: a card of 1.2 m takes a picture of 128 pixels, one of half a metre one of 64.
  Never smooth the picture; games must show it with the filter "nearest" (it is set in the file).
- **Calm surfaces.** Neighbouring pixels are close in tone. Strong dark marks are rare, because a piece
  that is used a hundred times shows its one black spot a hundred times.
- Nothing copied from other games.

## Build

Blender 5.3, in the main folder:

```
blender -b --factory-startup --python-exit-code 1 -P models/blender/build.py
```

It takes a few seconds, lists every model with its triangles and stops with an error if a check fails.
To try out single models without touching the finished files:

```
blender -b --factory-startup -P models/blender/build.py -- barrel post --draft C:/some/folder
```

Pictures (`sheet`: all at one scale, `scene`, `near`, `roof`, `wall`, `fence`, or a model name for a close-up; they read the
`models.glb` in the folder you name, so a mistake in the export shows as well). All but the single close-ups need all models. Judge parts that are
used by the thousand only where they are laid: `roof`, `wall` and `fence` lay them the way the kits do.

```
blender -b --factory-startup -P models/blender/preview.py -- models C:/some/folder sheet scene barrel
```

## Add a model

1. Look up real measurements. Write into a file in `blender/pieces/` (a new file is found by itself):

```python
from toolkit.craft import timber
from toolkit.finish import model


@model("trestle", "Bock", "Trestle", "timber", [.9, .75, .5], tris=(60, 400))
def trestle(m, v):
    # What is it for, what holds it together?
    with m.part("beam"):
        timber(m, (-.45, 0, .70), (.45, 0, .70), .10, .10)
    for i, (x, y) in enumerate(((-.35, -.2), (-.35, .2), (.35, -.2), (.35, .2))):
        with m.part(f"leg.{i}"):
            timber(m, (x, 0, .70), (x, y, 0), .05, .05, up=(1, 0, 0))
    m.joint("leg.*", "beam")      # the legs stand in the beam
    m.joint("leg.*", "leg.*")
```

2. `@model` takes: name, German name, English name, group, size `[length X, height Y, depth Z]`, and
   if needed `axis`, `variants` (then `v` counts from 0), `collider` (`"box"` or `"none"`),
   `material="sheet-cut"` for leaves, and `tris`, the allowed number of triangles. Aim for 12 to 150
   for parts used by the thousand, 60 to 800 for small things, 500 to 3000 for large ones.
3. While building, **Z is up and the front looks towards -Y**. In the finished file Y is up and the front is +Z.
   Metres. The model is moved onto its origin (bottom, centre) and fitted to its size by itself.
4. Give every piece its own `m.part("name")`. The checks need the names.
5. Build a draft, make close-ups, and look at them. Then build everything.

How many variants a kit wants is written in its `variants(...)` or `family(...)` (`src/kits`).

### Which side is which

- `door` and `gate` hang on the left (-X). The gate has two iron eyes there, 30 cm and 81 cm above the
  ground, that drop onto hooks in the post. Its wooden bar slides out to the right (+X).
- `thatch`: left and right edge are equal, so pieces join without a groove. The lower edge of the next
  course should lie at about three quarters of the height; above that the straw is painted in shade.
- `fieldStone` and `coping`: the faces of the wall are front and back (+Z, -Z); towards the joints they are darker.
- `haystack.0` is whole, `haystack.1` has been cut at the front right.

### Tools you will need most

| Tool | For |
|---|---|
| `timber` | squared beams and boards, with worn edges, bend and taper |
| `pole` | round things along a path: branches, pegs, handles |
| `m.loft` | a skin over a row of outlines; nearly everything else is made of it |
| `lathe` | turned and thrown things: bowls, pots |
| `ring_band`, `lashing`, `nail` | hoops, rope, nails |
| `wheel` | spoked wheel with felloes, hub and iron bands |
| `hull_stone` | broken stone; `square`, `cuts` and `spread` decide how rough, `corners` gives another start than a box, `top="lichen"` |
| `straw_course` | one length of thatch as an even skin |
| `yealm`, `tuft_on` | a sheaf or handful of straw, stalks that stick out |
| `basket_wall`, `braid` | wicker with a plaited rim |
| `leaf_ball`, `m.card` | leaves and grass |

Useful settings of `m`: `m.grime = (height, colour factor)` darkens the foot, `m.ground = False` for
parts that do not stand on the ground (stones in a wall, rails), `m.reach` and `m.shade` for the baked shade.
`tone` makes a face darker (below 1) or tints it: `(.8, .5, .4)` turns undyed cloth red. `timber` also takes a
function of the place along the timber, for wood that hands have polished.
`m.loft(..., true=True)` measures the texture anew for every ring: for bodies that bulge, such as a haystack.

Ends of timber: `m.cap` takes weathered discs, or pale ones with `fresh=True` (`timber` and `pole` do that by
themselves for the strip `fresh`). Ends under about 10 cm get small calm discs without cracks.

### Materials on the sheet

`wood`, `fresh`, `dark`, `staves`, `bark`, `twig`, `endgrain`, `straw`, `hay`, `strawEnds`, `wicker`,
`stone`, `clay`, `daub`, `iron`, `ironWorn`, `rope`, `cloth`, `leather`, `earth`, `barkFine`,
`endSmall`, `plait`, `lichen`; leaf pictures `oak`, `hazel`, `grass`, `wisp`. `bark` is for trunks and thick logs,
`barkFine` for everything thinner than about 15 cm. A new strip: add a line **at the end** of the list in `toolkit/layout.py` and
a painting function of the same name in `toolkit/sheet.py`. The strips are full; for new ones
make the sheet wider (`WIDTH` up to 2048, everything is then painted anew) or give up a row of leaf pictures, which still
have nine free places of 128 x 128.

### What the checks say

| Message | Meaning |
|---|---|
| `turned inside out`, `looks inwards` | the outline runs the wrong way round; reverse it |
| `a runs 1.2 cm into b` | move it, or write `m.joint("a", "b")` if it really is joined there |
| `hangs in the air` | the part touches nothing |
| `measures ... instead of ...` | the model misses its size by more than 12 percent |
| `uses the same corner twice` | two points of a face coincide; leave one out |
| `a face ... wide on strip` | the face is larger than the strip; add a ring in between |
| `texture runs over the edge` | the face is larger than the strip; use fewer pixels per metre |

Faces that lie completely inside another part are removed. The shade of corners and gaps is worked
out and stored in the corner colours, so the game multiplies picture and corner colour.

## What is in the file

Every node carries `extras`: `size` [x, y, z], `axis`, `nameDe`, `nameEn`, `group`, `collider`. Each model
has exactly one material: `sheet` (closed, one-sided) or `sheet-cut` (with holes, two-sided).

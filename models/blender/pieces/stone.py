# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Stones for walls, laid dry or in clay."""

from toolkit.craft import hull_stone
from toolkit.finish import model


def shaded(tint):
    """Colour of one stone; faces that look down are a little darker, rain washes the upper ones."""
    return lambda n: tuple(c * (.93 + .07 * n.z) for c in tint)


@model("fieldStone", "Bruchstein", "Wall stone", "stone", [.42, .2, .3], variants=3, collider="box", tris=(12, 150))
def field_stone(m, v):
    # Blocky, so that a wall closes; each variant has one big broken corner the eye can find.
    # One in three has lain on top for long and carries lichen, on its upper side only.
    m.ground = False
    m.shade = .5
    hull_stone(m, (.44, .315, .21), cuts=(8, 10, 7)[v], square=(.42, .55, .30)[v], spread=(.05, .03, .07)[v], flat=1.0,
               top="lichen" if v == 1 else None, tone=shaded(((1, .975, .94), (.94, .945, .94), (.90, .875, .83))[v]))


@model("coping", "Deckstein", "Coping stone", "stone", [[.125, .25, .34], [.11, .28, .33], [.14, .22, .35]], axis="y", variants=3, tris=(12, 150))
def coping(m, v):
    # A flat stone set on its edge across the wall. Its weight holds the top of the wall together.
    # Broad foot, and an upper edge as it broke: high in front, blunt peak, or long and flat.
    m.ground = False
    m.shade = .5
    size = ((.130, .355, .265), (.115, .345, .300), (.146, .365, .232))[v]
    outline = (
        [(-.5, -.5), (.5, -.5), (.49, .02), (.30, .30), (-.12, .5), (-.42, .42)],
        [(-.5, -.5), (.5, -.5), (.46, -.02), (.18, .5), (-.16, .46), (-.47, .08)],
        [(-.5, -.5), (.5, -.5), (.5, .22), (.38, .5), (-.28, .44), (-.5, .10)],
    )[v]
    lean = (.10, -.14, .05)[v]
    corners = [((side * (.5 - .16 * (z + .5)) + lean * (z + .5)) * size[0], y * size[1], z * size[2]) for y, z in outline for side in (-1, 1)]
    hull_stone(m, size, cuts=(5, 4, 5)[v], square=(.35, .25, .4)[v], spread=.035, flat=1.0, corners=corners, top="lichen" if v == 2 else None, joint=.30,
               tone=shaded(((.98, .965, .935), (.90, .895, .88), (1, .97, .92))[v]))

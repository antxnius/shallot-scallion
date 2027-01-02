# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Roofs of straw. The door is in joinery.py."""

from toolkit.craft import straw_course
from toolkit.finish import model


@model("thatch", "Strohbündel", "Thatch bundle", "roof", [.6, .7, .16], variants=3, tris=(60, 200))
def thatch(m, v):
    # One course of rye straw as an even skin. On the roof a hazel rod and willow ties press it onto
    # the lath, a hand's breadth above the edge of the next course, which therefore hides them.
    # Left and right edge are alike, so that pieces join without a groove. Back is -Z.
    m.ground = False
    m.shade = 0                     # the neighbours decide where it is dark; painted in straw_course
    straw_course(m, .60, .70, .16, ends=(10, 11, 9)[v], tone=((1, .99, .96), (.97, .965, .94), (.985, .97, .93))[v])

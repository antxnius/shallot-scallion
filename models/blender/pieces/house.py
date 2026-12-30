# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Doors and roofs."""

import math

from toolkit.craft import nail, pole, straw_course, timber
from toolkit.finish import model
from toolkit.model import V, rgb


@model("door", "Brettertür", "Plank door", "wall", [1, 2, .09], axis="y", variants=2, collider="box", tris=(200, 1000))
def door(m, v):
    # Four split and hewn boards, held by two ledges behind them. The nails go through and are bent
    # over at the back. Hinges at the left (-X), iron straps in front, a wooden grip at the right and
    # a sliding wooden bolt behind it. Variant 1 is older: the wet has eaten the lower ends, and a
    # brace at the back carries the free side.
    m.reach = .3
    m.grime = (.28, (.55, .52, .46))
    x = -.5
    widths = (.27, .22, .275, .235)
    front = -.013
    for i, w in enumerate(widths):
        gap = .005
        low, high = ((.0, .012, .004, .0), (.0, .045, .022, .060))[v][i], (2.0, 1.99, 2.0, 1.985)[i]
        with m.part(f"board.{i}"):
            timber(m, (x + w / 2, front + .015, low), (x + w / 2, front + .015, high), w - gap, .030, up=(0, -1, 0), chamfer=.006,
                   parts=3, tone=((.98, .86, .94, .90), (.84, .92, .80, .88))[v][i], off=(.02, .12))
        x += w
    for i, z in enumerate((.36, 1.56)):
        with m.part(f"ledge.{i}"):
            timber(m, (-.45, front + .044, z), (.45, front + .044, z), .028, .15, chamfer=.008, parts=1, tone=1.0, edge=1.0, off=(0, .1))
        with m.part(f"strap.{i}"):
            # forged flat, wide at the hinge, running out into a point; rolled around the pin at the left
            t = .007
            y = front - t
            outline = [(-.485, .030), (-.485, -.030), (-.10, -.024), (.20, -.015), (.29, 0), (.20, .015), (-.10, .024)]
            pts = [V((a, y, z + b)) for a, b in outline]
            back = [V((a, front + .0005, z + b)) for a, b in outline]
            w_ = m.window("iron", 150, .06)
            m.flat([pts[0], pts[1], pts[2], pts[6]], w_, 1.0, along=(1, 0, 0))
            m.flat([pts[6], pts[2], pts[3], pts[5]], w_, 1.0, along=(1, 0, 0))
            m.flat([pts[5], pts[3], pts[4]], w_, 1.0, along=(1, 0, 0))
            for k in range(1, 7):
                q = (k + 1) % 7
                m.flat([back[k], back[q], pts[q], pts[k]], w_, 1.0)
        with m.part(f"eye.{i}"):
            pole(m, [(-.488, front - .008, z - .038), (-.488, front - .008, z + .038)], .0125, "iron", 150, sides=6, cap="iron")
        for k, a in enumerate((-.40, -.17, .05, .19)):
            with m.part(f"nail.{i}.{k}"):
                nail(m, (a, front - .007, z), (0, -1, 0), .011, "ironWorn", .75)
        for k, a in enumerate((.32, .42)):
            with m.part(f"nail.{i}.{k + 4}"):
                nail(m, (a, front, z + (.03 if k else -.03)), (0, -1, 0), .010)
    with m.part("grip"):
        # bent branch, both feet let into the board; hands have made it pale
        pole(m, [(.375, front + .012, .90), (.375, front - .018, .925), (.375, front - .024, 1.02), (.375, front - .024, 1.12), (.375, front - .018, 1.215), (.375, front + .012, 1.24)],
             [.019, .016, .013, .013, .016, .019], "fresh", 160, sides=6, caps=(False, False), tone=.86, up=(1, 0, 0))
    for i, z in enumerate((.36, 1.56)):                         # the ends of the nails at the back, bent over
        for k, (a, up) in enumerate(((-.38, 0), (-.12, .02), (.08, 0), (.32, -.03), (.42, .03))):
            with m.part(f"clench.{i}.{k}"):
                nail(m, (a, front + .058, z + up), (0, 1, 0), .011, tone=.8)
    y = front + .030
    with m.part("bolt"):
        timber(m, (.21, y + .010, 1.06), (.488, y + .010, 1.06), .018, .050, "wood", 100, chamfer=.006, tone=.98)
    with m.part("boltknob"):
        pole(m, [(.325, y + .012, 1.06), (.325, y + .034, 1.06)], [.011, .014], "fresh", 150, sides=6, caps=(False, True), tone=.82)
    for k, a in enumerate((.255, .425)):
        with m.part(f"keeper.{k}"):                             # two blocks with a notch for the bolt
            timber(m, (a, y + .014, .995), (a, y + .014, 1.125), .040, .028, "wood", 100, up=(0, 1, 0), chamfer=.006, tone=.84)
    if v:
        with m.part("brace"):
            p, q = V((-.34, front + .044, .435)), V((.12, front + .044, 1.485))
            timber(m, p, q, .028, .12, up=(1, 0, 0), chamfer=.008, tone=.94, edge=1.0, slant=(.02, .02))
    for f in m.faces:                                           # the inside of the boards gets little light
        n = (f.points[1] - f.points[0]).cross(f.points[2] - f.points[0])
        if f.part.startswith("board") and n.y > .9 * n.length:
            f.tones = [tuple(c * .74 for c in rgb(t)) for t in f.tones]
    m.joint("bolt*", "*")
    m.joint("brace", "ledge.*")     # let into the ledges
    m.joint("grip", "board.*")
    m.joint("eye.*", "strap.*")
    m.joint("eye.*", "board.*")


@model("thatch", "Strohbündel", "Thatch bundle", "roof", [.6, .7, .16], variants=3, tris=(60, 200))
def thatch(m, v):
    # One course of rye straw as an even skin. On the roof a hazel rod and willow ties press it onto
    # the lath, a hand's breadth above the edge of the next course, which therefore hides them.
    # Left and right edge are alike, so that pieces join without a groove. Back is -Z.
    m.ground = False
    m.shade = 0                     # the neighbours decide where it is dark; painted in straw_course
    straw_course(m, .60, .70, .16, ends=(10, 11, 9)[v], tone=((1, .99, .96), (.97, .965, .94), (.985, .97, .93))[v])

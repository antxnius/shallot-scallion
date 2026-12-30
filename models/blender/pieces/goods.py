# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Containers: barrel and basket."""

import math

from toolkit.craft import basket_wall, braid, circle, pole, ring_band
from toolkit.finish import model
from toolkit.model import TAU, V


@model("barrel", "Fass", "Barrel", "goods", [.56, .8, .56], axis="y", collider="box", tris=(300, 800))
def barrel(m, v):
    # Twelve oak staves, bent and held by hoops of split willow, three at each end. The heads sit in
    # a groove a hand's breadth below the rim. The bung hole is where the belly is widest.
    n = 12
    belly = [(0, .228), (.10, .250), (.27, .268), (.53, .268), (.70, .250), (.80, .228)]
    m.grime = (.12, (.66, .63, .56))
    m.shade = .6

    def radius(z):
        for (a, r), (b, s) in zip(belly, belly[1:]):
            if z <= b:
                return r + (s - r) * (z - a) / (b - a)
        return belly[-1][1]

    def at(r, j, z):
        a = j / n * TAU
        return V((math.cos(a) * r, math.sin(a) * r, z))

    top_in, head = .024, .038
    with m.part("cask"):
        for j in range(n):
            # every stave gets one painted board, so the joints of the picture are the joints of the cask
            w = m.window("staves", 108, 0, row=16 * m.rng.randrange(4))
            wide, tone = 16 / w.density, .90 + m.vary(.09)
            for (z0, r0), (z1, r1) in zip(belly, belly[1:]):
                m.face([at(r0, j, z0), at(r0, j + 1, z0), at(r1, j + 1, z1), at(r1, j, z1)],
                       [w.uv(z0, 0), w.uv(z0, wide), w.uv(z1, wide), w.uv(z1, 0)], tone)
            r, q = belly[-1][1], belly[-1][1] - top_in
            m.face([at(r, j, .8), at(r, j + 1, .8), at(q, j + 1, .8), at(q, j, .8)], [w.uv(.9, 0), w.uv(.9, wide), w.uv(.92, wide), w.uv(.92, 0)], 1.0)
            m.face([at(q, j, .8), at(q, j + 1, .8), at(q, j + 1, .8 - head), at(q, j, .8 - head)], [w.uv(.8, 0), w.uv(.8, wide), w.uv(.76, wide), w.uv(.76, 0)], .75)
        # the heads: boards side by side
        for z, up in ((.8 - head, True), (0, False)):
            r = belly[-1][1] - (top_in if up else 0)
            ring = [at(r, j, z) for j in range(n)]
            if not up:
                ring = ring[::-1]
            w = m.window("staves", 108, 0, row=0)
            uv = [w.uv(p.x + 1, (p.y + r) * 64 / 108 / (2 * r)) for p in ring]
            i, k = 0, n - 1
            while k - i >= 3:
                m.face([ring[i], ring[i + 1], ring[k - 1], ring[k]], [uv[i], uv[i + 1], uv[k - 1], uv[k]], .92)
                i, k = i + 1, k - 1
    for h, z in enumerate((.034, .088, .142, .658, .712, .766)):
        with m.part(f"hoop.{h}"):
            a = [(j / n * TAU) for j in range(n)]
            pts = [V((math.cos(t), math.sin(t), 0)) * (radius(z) - .001) + V((0, 0, z)) for t in a]
            ring_band(m, pts, [V((math.cos(t), math.sin(t), 0)) for t in a], .038, .014, "twig", 140, tone=(.88, 1.0, .84, .86, 1.0, .92)[h])
    with m.part("bung"):
        a = -TAU / 4 + TAU / 24
        d = V((math.cos(a), math.sin(a), 0))
        r = .268 * math.cos(TAU / 24)
        pole(m, [d * (r - .01) + V((0, 0, .40)), d * (r + .026) + V((0, 0, .40))], [.024, .021], "fresh", 150, sides=6, caps=(False, True), tone=.9)
    m.joint("hoop.*", "cask")
    m.joint("bung", "cask")


@model("basket", "Korb", "Basket", "goods", [.45, .3, .45], axis="y", tris=(200, 800))
def basket(m, v):
    # Willow, woven around upright sticks, plaited rim, two handles for two hands.
    m.reach = .3
    profile = [(.150, 0), (.186, .09), (.205, .17), (.203, .235)]
    with m.part("wall"):
        outer, _ = basket_wall(m, profile, sides=12, density=150)
        m.cap(outer[0][::-1], "wicker", 150, .8)
        m.cap([V((x, y, .016)) for x, y in circle(12, .140)], "wicker", 150, .62)
    with m.part("rim"):
        braid(m, [(x, y, .238) for x, y in circle(12, .197)], .019, "plait", 130)
    for s, name in ((1, "a"), (-1, "b")):
        with m.part("handle." + name):
            path = [(s * .200, -.085 * s, .20), (s * .212, -.075 * s, .262), (s * .216, -.03 * s, .288), (s * .216, .03 * s, .288), (s * .212, .075 * s, .262), (s * .200, .085 * s, .20)]
            pole(m, path, .012, "plait", 130, sides=5, tone=.95, caps=(False, False), up=(s, 0, 0))
    m.joint("*", "*")

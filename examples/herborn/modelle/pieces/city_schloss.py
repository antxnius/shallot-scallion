# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Very light pieces for castles: stone window frames, a round arched frieze, a slate dormer, a finial, a gate leaf."""

import math

from pieces.city import box, easy, quad
from toolkit.finish import model

DARK = (.20, .205, .215)
SLATE = (.27, .275, .285)


@model("csSurround", "Fenstergewände aus Stein", "Stone window surround", "town", [1.3, 1.8, .16], tris=(10, 60))
def surround(m, v):
    """Lies around an opening of 1.0 by 1.5 m; the kit gives the colour of the stone."""
    easy(m)
    f, b = -.08, .08
    with m.part("frame"):
        box(m, -.65, -.5, f, b, .15, 1.65, 1.0, "flr", "stone")
        box(m, .5, .65, f, b, .15, 1.65, 1.0, "flr", "stone")
        box(m, -.65, .65, f, b, 1.65, 1.8, 1.0, "flrtd", "stone")
        box(m, -.65, .65, f, b, 0, .15, .95, "flrt", "stone")


@model("csArch", "Rundbogenfries, ein Bogen", "Round arched frieze, one arch", "town", [.6, .55, .26], tris=(10, 80))
def arch(m, v):
    """One arch on a bracket; side by side they carry an upper storey that stands out."""
    easy(m)
    f, b, n, r, c = -.13, .13, 6, .2, .2
    a = [(r * math.cos(math.pi * i / n), c + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    with m.part("arch"):
        for (x, z), (x2, z2) in zip(a, a[1:]):
            quad(m, [(x2, f, z2), (x, f, z), (x, f, .55), (x2, f, .55)], 1.0, "stone", (1, 0, 0))
            quad(m, [(x, f, z), (x2, f, z2), (x2, b, z2), (x, b, z)], .5, "stone", (0, 1, 0))
        for s in (-1, 1):
            x0, x1 = (-.3, -.2) if s < 0 else (.2, .3)
            box(m, x0, x1, f, b, .2, .55, 1.0, "f", "stone")
            quad(m, [(x0, b, 0), (x1, b, 0), (x1, f, .2), (x0, f, .2)], .7, "stone", (1, 0, 0))
            x = x1 if s < 0 else x0
            p = [(x, b, 0), (x, f, .2), (x, b, .2)]
            m.flat(p if s > 0 else p[::-1], m.window("stone", 70, .2), .6, (0, 1, 0))


@model("csDormer", "Schiefergaube, klein", "Small slate dormer", "town", [1.3, 1.5, 1.8], tris=(20, 90))
def dormer(m, v):
    """A small window in the roof with a hipped hood. Its back disappears in the roof."""
    easy(m)
    f, b, h = -.75, .9, .95
    with m.part("cheeks"):
        for s in (-1, 1):
            q = [(s * .5, b, 0), (s * .5, f, 0), (s * .5, f, h), (s * .5, b, h)]
            quad(m, q if s < 0 else q[::-1], SLATE)
        box(m, -.5, -.36, f, b, 0, h, SLATE, "f")
        box(m, .36, .5, f, b, 0, h, SLATE, "f")
        box(m, -.36, .36, f, b, 0, .12, SLATE, "f")
    with m.part("frame"):
        for x0, x1, z0, z1 in ((-.36, -.29, .12, h), (.29, .36, .12, h), (-.29, .29, .12, .19), (-.29, .29, h - .07, h), (-.03, .03, .19, h - .07)):
            box(m, x0, x1, f - .02, f + .05, z0, z1, .95, "f")
    with m.part("glass"):
        quad(m, [(-.29, f + .02, .19), (.29, f + .02, .19), (.29, f + .02, h - .07), (-.29, f + .02, h - .07)], .85, "glass")
    with m.part("hood"):
        g, top, k = -.9, 1.5, -.35
        quad(m, [(-.65, g, h - .05), (.65, g, h - .05), (.02, k, top), (-.02, k, top)], DARK)
        for s in (-1, 1):
            q = [(s * .65, b, h - .05), (s * .65, g, h - .05), (s * .02, k, top), (s * .02, b, top)]
            quad(m, q if s < 0 else q[::-1], DARK, along=(0, 1, 0))
        quad(m, [(-.65, b, h - .05), (.65, b, h - .05), (.65, g, h - .05), (-.65, g, h - .05)], (.12, .12, .13))


@model("csFinial", "Turmspitze aus Blech", "Metal finial", "town", [.34, 1.5, .34], axis="y", tris=(20, 90))
def finial(m, v):
    easy(m)
    rings = [(.11, 0), (.06, .28), (.17, .48), (.17, .58), (.05, .76), (.012, 1.5)]
    n = 6
    at = lambda r, z, i: (r * math.cos(math.tau * (i + .5) / n) / math.cos(math.pi / n) * .985, r * math.sin(math.tau * (i + .5) / n), z)
    with m.part("spike"):
        for (r, z), (r2, z2) in zip(rings, rings[1:]):
            for i in range(n):
                quad(m, [at(r, z, i), at(r, z, i + 1), at(r2, z2, i + 1), at(r2, z2, i)], .9, "paint", (0, 0, 1))


@model("csGate", "Torflügel mit Gitter", "Gate leaf with lattice", "town", [1.6, 2.8, .14], tris=(20, 120))
def gate(m, v):
    """Boards below, an open lattice above. Seen from both sides."""
    easy(m)
    f, b = -.07, .07
    with m.part("leaf"):
        for i in range(4):
            x = -.8 + .4 * i
            box(m, x + .012 * (i > 0), x + .4, f + .03, b - .03, .05, 1.9, (.95, .88, 1.0, .92)[i], "fb")
        box(m, -.8, .8, f, b, 1.9, 2.05, 1.0, "fbtd")
        box(m, -.8, .8, f, b, 2.65, 2.8, 1.0, "fbtd")
        box(m, -.8, .8, f, b, 0, .15, .9, "fbt")
        box(m, -.8, -.68, f, b, .15, 2.65, 1.0, "fblr")
        box(m, .68, .8, f, b, .15, 2.65, 1.0, "fblr")
    with m.part("lattice"):
        for k in range(3):
            x = -.68 + .4533 * k
            for s in (0, 1):
                a, c = (x, x + .4533) if s else (x + .4533, x)
                for y, back in ((-.01 - .012 * s, False), (.01 + .012 * s, True)):
                    w = .05
                    q = [(a - w, y, 2.05), (a + w, y, 2.05), (c + w, y, 2.65), (c - w, y, 2.65)]
                    quad(m, q[::-1] if back else q, .95, along=(0, 0, 1))

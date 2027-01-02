# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Pieces for houses far away, and the half round window of a low gable. Painted parts are white, the kit gives the colour."""

import math

from pieces.city import box, easy, quad
from toolkit.finish import model


@model("rwFar", "Fenster, fern", "Far window", "town", [[1, 1.5, .1]] * 3, variants=3, tris=(10, 60))
def far_window(m, v):
    easy(m)
    w, h, r = .5, 1.5, .075
    with m.part("glass"):
        quad(m, [(-w, -.005, 0), (w, -.005, 0), (w, -.005, h), (-w, -.005, h)], (.9, .8, .95)[v], "glass")
    if v:
        with m.part("curtain"):
            z = (0, 0, .55)[v]
            for s in ((-1, 1) if v == 1 else (0,)):
                a, b = ((-w, -w + .3) if s < 0 else (w - .26, w)) if s else (-w, w)
                quad(m, [(a, -.012, z), (b, -.012, z), (b, -.012, h), (a, -.012, h)], .5, "cloth")
    with m.part("frame"):
        for x0, x1, z0, z1 in ((-w, -w + r, 0, h), (w - r, w, 0, h), (-w, w, h - r, h), (-w, w, 0, r), (-.045, .045, 0, h)):
            box(m, x0, x1, -.05, .05, z0, z1, 1.0, "f" + ("l" if x0 == -w and x1 < 0 else "r" if x1 == w and x0 > 0 else ""))
        box(m, -w + r, w - r, -.04, .05, h * .66, h * .66 + .05, .95, "f")


@model("rwLunette", "Halbrundes Fenster", "Half round window", "town", [[1.7, .9, .14]], variants=1, tris=(60, 700))
def lunette(m, v):
    easy(m)
    n, R, H = 18, .85, .85
    def at(r, a, y, z0=.05):
        return (r * math.cos(a), y, z0 + r * math.sin(a) * H / R)
    arc = [math.pi * i / n for i in range(n + 1)]
    with m.part("glass"):
        for a, b in zip(arc, arc[1:]):
            m.flat([at(0, 0, .02), at(.76, a, .02), at(.76, b, .02)], m.window("glass", 70, .5), .9, (1, 0, 0))
    def band(r0, r1, front, back, tone=1.0):
        for a, b in zip(arc, arc[1:]):
            quad(m, [at(r0, a, front), at(r1, a, front), at(r1, b, front), at(r0, b, front)], tone, along=(-math.sin((a + b) / 2), 0, math.cos((a + b) / 2)))
            quad(m, [at(r1, a, front), at(r1, a, back), at(r1, b, back), at(r1, b, front)], tone * .95, along=(-math.sin((a + b) / 2), 0, math.cos((a + b) / 2)))
            quad(m, [at(r0, b, front), at(r0, b, back), at(r0, a, back), at(r0, a, front)], tone * .8, along=(-math.sin((a + b) / 2), 0, math.cos((a + b) / 2)))
    with m.part("frame"):
        band(.74, .85, -.07, .07)
        band(.69, .745, -.035, .03, .97)
        band(.26, .295, -.02, .03, .97)
        for a in [math.pi * k / 6 for k in range(1, 6)]:
            c, s, t = math.cos(a), math.sin(a), .016
            p = [(c * r + s * t * q, -.02, .05 + (s * r - c * t * q) * H / R) for r, q in ((.29, 1), (.70, 1), (.70, -1), (.29, -1))]
            quad(m, p, .97, along=(c, 0, s))
        box(m, -.85, .85, -.07, .07, 0, .06, 1.0, "flrtd")


def slab(m, x0, x1, y0, y1, h, c, tilt, tone, strip, along):
    """One stone: top and four worn edges. Its foot is in the ground."""
    top = [(x0 + c, y0 + c, h + tilt[0]), (x1 - c, y0 + c, h + tilt[1]), (x1 - c, y1 - c, h + tilt[2]), (x0 + c, y1 - c, h + tilt[3])]
    low = [(x0, y0, h - c * 1.2), (x1, y0, h - c * 1.2), (x1, y1, h - c * 1.2), (x0, y1, h - c * 1.2)]
    foot = [(x, y, 0) for x, y, _ in low]
    quad(m, top, tone, strip, along, 110)
    for i in range(4):
        j = (i + 1) % 4
        g = (1, 0, 0) if i % 2 == 0 else (0, 1, 0)
        quad(m, [low[i], low[j], top[j], top[i]], times(tone, .93), strip, g, 110)
        quad(m, [foot[i], foot[j], low[j], low[i]], times(tone, .7), strip, g, 110)


def times(tone, k):
    return tuple(c * k for c in tone) if isinstance(tone, tuple) else tone * k


def rnd(*k):
    x = math.sin(sum(a * b for a, b in zip(k, (127.1, 311.7, 74.7, 51.3)))) * 43758.5453
    return x - math.floor(x)


@model("rwGutter", "Rinne aus Pflaster", "Gutter of setts", "town", [[1, .05, .48]] * 3, variants=3, tris=(100, 700))
def gutter(m, v):
    easy(m)
    for row in range(3):
        cuts = [-.5]
        while cuts[-1] < .30:
            cuts.append(cuts[-1] + .12 + .09 * rnd(v, row, len(cuts)))
        cuts.append(.5)
        y = -.24 + .16 * row
        for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
            r = [rnd(v, row, i, k) for k in range(6)]
            grey = .66 + .30 * r[5]
            with m.part(f"s{row}_{i}"):
                slab(m, a + .0015, b - .0015, y + .0015, y + .1585, (.05, .043, .05)[row] - .003 * r[1] * ((row, i) != (0, 1)), .007, [.003 * (q - .5) for q in r[2:]], (grey, grey * (.97 + .03 * r[0]), grey * (.93 + .05 * r[1])), "stone", (1, 0, 0))


@model("rwKerb", "Randstein, flach", "Flush kerb", "town", [[1, .07, .14]] * 2, variants=2, tris=(10, 60))
def kerb(m, v):
    easy(m)
    with m.part("kerb"):
        slab(m, -.497, .497, -.07, .07, .07, .012, (0, 0, 0, 0), (.95, .85)[v], "stone", (1, 0, 0))

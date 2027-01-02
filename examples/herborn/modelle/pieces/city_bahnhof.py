# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Light pieces for stations and factories: round-arched windows with their stone frame, a clock, a ball for a gable."""

import math

from pieces.city import box, easy, quad
from toolkit.finish import model


def arc(W, H, n):
    """Outline of a round arch from the lower left over the top to the lower right."""
    R = W / 2
    s = max(0, H - R)
    return [(-R, 0)] + [(-R * math.cos(math.pi * i / n), s + (H - s) * math.sin(math.pi * i / n)) for i in range(n + 1)] + [(R, 0)]


def rim(m, outer, inner, front, back, tone):
    for (a, b), (c, d) in zip(zip(outer, outer[1:]), zip(inner, inner[1:])):
        if math.dist(a, b) < .01:
            continue
        g = (b[0] - a[0], 0, b[1] - a[1])
        quad(m, [(c[0], front, c[1]), (d[0], front, d[1]), (b[0], front, b[1]), (a[0], front, a[1])], tone, along=g)
        quad(m, [(a[0], front, a[1]), (b[0], front, b[1]), (b[0], back, b[1]), (a[0], back, a[1])], tone * .92, along=g)
        quad(m, [(d[0], front, d[1]), (c[0], front, c[1]), (c[0], back, c[1]), (d[0], back, d[1])], tone * .78, along=g)


def half(x, W, H):
    """Height of the arch at x."""
    R = W / 2
    s = H - R
    return s + math.sqrt(max(0, R * R - x * x))


SIZES = ((3.0, 3.0, 3, 1, 12), (6.6, 6.2, 5, 5, 16))


@model("bfArch", "Rundbogenfenster, groß", "Large round-arched window", "town", [[3, 3, .1], [6.6, 6.2, .1]], variants=2, tris=(60, 420))
def arch_window(m, v):
    easy(m)
    W, H, lights, rows, n = SIZES[v]
    c = .07 if v == 0 else .11
    b = .06 if v == 0 else .10
    edge = [(x, z) for x, z in arc(W - .02, H - .01, n)]
    with m.part("glass"):
        for k, ((x0, z0), (x1, z1)) in enumerate(zip(edge, edge[1:])):
            if x1 - x0 < .01:
                continue
            quad(m, [(x0, .01, 0), (x1, .01, 0), (x1, .01, z1), (x0, .01, z0)], (.95, .7, .85, .6)[k % 4], "glass")
    with m.part("frame"):
        o = arc(W, H, n)
        i = [(x, z) for x, z in arc(W - 2 * c, H - c, n)]
        rim(m, o, i, -.05, .05, 1.0)
        box(m, -W / 2 + c, W / 2 - c, -.045, .05, 0, c, .95, "ft")
        for k in range(1, lights):
            x = -W / 2 + W * k / lights
            box(m, x - b / 2, x + b / 2, -.04, .01, c, half(x, W - c, H - c / 2), .97, "flr")
        for k in range(1, rows + 1):
            z = c + (H - c) * k / (rows + 1) if v else H * .52
            w = W / 2 - c / 2
            if z > H - W / 2:
                w = math.sqrt(max(0, w * w - (z - H + W / 2) ** 2))
            t = .022 if v else .035
            box(m, -w, w, -.025, .01, z - t, z + t, .95, "ftd")


@model("bfArchRim", "Steinrahmen eines Rundbogens", "Stone frame of a round arch", "town", [[3.6, 3.3, .2], [7.8, 6.8, .2]], variants=2, tris=(40, 260))
def arch_rim(m, v):
    """Fits around bfArch: 0.3 or 0.6 m broad."""
    easy(m)
    W, H, _, _, n = SIZES[v]
    d = .3 if v == 0 else .6
    with m.part("rim"):
        rim(m, arc(W + 2 * d, H + d, n), arc(W, H, n), -.1, .1, 1.0)


@model("bfClock", "Zifferblatt", "Clock face", "town", [1.4, 1.4, .12], variants=1, tris=(40, 160))
def clock(m, v):
    easy(m)
    n, R = 16, .7
    at = lambda r, k, y: (r * math.cos(math.tau * (k + .5) / n), y, .7 + r * math.sin(math.tau * (k + .5) / n))
    with m.part("face"):
        for k in range(0, n, 2):
            quad(m, [(0, -.03, .7), at(.64, k, -.03), at(.64, k + 1, -.03), at(.64, k + 2, -.03)], 1.0)
    with m.part("rim"):
        for k in range(n):
            quad(m, [at(.62, k, -.06), at(R / math.cos(math.pi / n) * .98, k, -.06), at(R / math.cos(math.pi / n) * .98, k + 1, -.06), at(.62, k + 1, -.06)], .12)
            quad(m, [at(R / math.cos(math.pi / n) * .98, k, -.06), at(R / math.cos(math.pi / n) * .98, k, .06), at(R / math.cos(math.pi / n) * .98, k + 1, .06), at(R / math.cos(math.pi / n) * .98, k + 1, -.06)], .1)
    with m.part("marks"):
        for k in range(12):
            a = math.tau * k / 12
            c, s = math.cos(a), math.sin(a)
            p = lambda r, q: (r * c - q * s, -.036, .7 + r * s + q * c)
            quad(m, [p(.48, .02), p(.48, -.02), p(.58, -.02), p(.58, .02)], .08)
        for a, l, q in ((math.radians(128), .32, .035), (math.radians(40), .5, .025)):
            c, s = math.cos(a), math.sin(a)
            p = lambda r, w: (r * c - w * s, -.045, .7 + r * s + w * c)
            quad(m, [p(-.1, q), p(-.1, -q), p(l, -q * .5), p(l, q * .5)], .05)


@model("bfBall", "Steinkugel", "Stone ball", "town", [.5, .5, .5], axis="y", variants=1, tris=(20, 90))
def ball(m, v):
    easy(m)
    n, rows = 8, 4
    at = lambda i, k: (.25 * math.sin(math.pi * i / rows) * math.cos(math.tau * k / n), .25 * math.sin(math.pi * i / rows) * math.sin(math.tau * k / n), .25 - .25 * math.cos(math.pi * i / rows))
    with m.part("ball"):
        for k in range(n):
            for i in range(rows):
                p = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)]
                if i == 0:
                    p = p[1:]
                if i == rows - 1:
                    p = p[:3]
                if len(p) == 4:
                    quad(m, p, .95)
                else:
                    m.flat(p, m.window("paint", 70, .3), .95, (1, 0, 0))

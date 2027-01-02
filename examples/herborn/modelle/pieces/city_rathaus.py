# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Light pieces for a town hall: sandstone gates, painted coats of arms, tower clock, small dormers, louvres, weather vane, ivy.

Painted pieces are white and get their colour from the kit; coats of arms, clock and vane bring their own colours.
y- is the front, the wall is at y = 0. All coats of arms are invented.
"""

import math

from pieces.city import box, easy, quad
from toolkit.finish import model

GOLD, GOLD2, SILVER, SLATE, IRON = (.80, .48, .08), (.50, .27, .04), (.62, .64, .66), (.035, .038, .042), (.05, .05, .055)
RED, BLUE, GREEN, BLACK, WHITE = (.45, .035, .025), (.06, .16, .42), (.05, .20, .08), (.02, .02, .025), (.80, .78, .72)


def arc(cx, cz, r, n=10, a=0., b=math.pi):
    """From right to left over the top."""
    return [(cx + r * math.cos(a + (b - a) * i / n), cz + r * math.sin(a + (b - a) * i / n)) for i in range(n + 1)]


def front(m, pts, y, tone, strip="paint", along=None, density=70):
    """A flat face that looks to the front; the points may run either way."""
    s = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
    quad(m, [(x, y, z) for x, z in (pts if s > 0 else pts[::-1])], tone, strip, along, density)


def raised(m, pts, y0, y1, tone, strip="paint"):
    """A plate with its edge. pts counter-clockwise seen from the front."""
    front(m, pts, y0, tone, strip)
    for a, b in zip(pts, pts[1:] + pts[:1]):
        quad(m, [(a[0], y0, a[1]), (a[0], y1, a[1]), (b[0], y1, b[1]), (b[0], y0, b[1])], tuple(c * .7 for c in tone) if isinstance(tone, tuple) else tone * .75, strip)


def voussoirs(m, r0, r1, z, yf, yb, n=11):
    """Arch stones with their underside."""
    A, B = arc(0, z, r0, n), arc(0, z, r1, n)
    for i in range(n):
        t = .90 + .10 * m.rng.random()
        mid = math.pi * (i + .5) / n
        d = (math.cos(mid), 0, math.sin(mid))
        quad(m, [(A[i][0], yf, A[i][1]), (B[i][0], yf, B[i][1]), (B[i + 1][0], yf, B[i + 1][1]), (A[i + 1][0], yf, A[i + 1][1])], t, "stone", d)
        quad(m, [(A[i][0], yb, A[i][1]), (A[i][0], yf, A[i][1]), (A[i + 1][0], yf, A[i + 1][1]), (A[i + 1][0], yb, A[i + 1][1])], t * .72, "stone", (0, 1, 0))
        quad(m, [(B[i][0], yf, B[i][1]), (B[i][0], .02, B[i][1]), (B[i + 1][0], .02, B[i + 1][1]), (B[i + 1][0], yf, B[i + 1][1])], t * .9, "stone", (0, 1, 0))


@model("rhArch", "Torbogen aus Sandstein", "Sandstone gate arch", "town", [3.24, 3.65, .44], axis="y", tris=(80, 320))
def gate_arch(m, v):
    """Round arch over jambs, 2.3 wide and 3.2 high inside. Wants the tint of its stone."""
    easy(m)
    r, z = 1.15, 2.05
    with m.part("arch"):
        voussoirs(m, r, 1.60, z, -.09, .33)
    for s in (-1, 1):
        for k, (a, b) in enumerate(((0, .28), (.28, 1.02), (1.02, 1.93))):
            with m.part(f"jamb{s}{k}"):
                out = 1.60 if k != 1 else 1.52
                x0, x1 = sorted((s * r, s * out))
                box(m, x0, x1, -.09 - (.02 if k == 0 else 0), .33, a, b, .90 + .1 * m.rng.random(), "flrt", "stone")
        with m.part(f"impost{s}"):
            x0, x1 = sorted((s * (r - .04), s * 1.62))
            box(m, x0, x1, -.11, .33, 1.93, z + .01, 1.0, "flrtd", "stone")


def leaves(m, r, z, rail, cols, rows):
    """Two leaves below a round arch: boards below, glass with bars above."""
    top = lambda x: z + math.sqrt(max(0, r * r - x * x))
    with m.part("glass"):
        n = 2 * cols
        for i in range(n):
            a, b = -r + 2 * r * i / n, -r + 2 * r * (i + 1) / n
            front(m, [(a, rail), (b, rail), (b, top(b)), (a, top(a))], .03, (.05, .06, .07), "glass", None, 4)
    with m.part("wood"):
        box(m, -r, r, 0, .05, 0, rail, .85, "ft", along=(0, 0, 1))
        box(m, -.07, .07, -.05, .03, 0, z + r - .01, 1.0, "flr")
        box(m, -r, r, -.03, .03, rail - .05, rail + .10, .95, "ftd")
        box(m, -r, r, -.025, .02, 0, .22, .9, "ft")
        for s in (-1, 1):
            x0, x1 = sorted((s * r, s * (r - .10)))
            box(m, x0, x1, -.02, .03, .2, z, .95, "flr")
            x0, x1 = sorted((s * .20, s * (r - .20)))
            box(m, x0, x1, -.02, 0, .36, rail - .2, 1.0, "flrtd", along=(0, 0, 1))
        A, B = arc(0, z, r, 10), arc(0, z, r - .10, 10)
        for i in range(10):
            quad(m, [(B[i][0], -.02, B[i][1]), (A[i][0], -.02, A[i][1]), (A[i + 1][0], -.02, A[i + 1][1]), (B[i + 1][0], -.02, B[i + 1][1])], .95)
        for i in range(1, n):
            x = -r + 2 * r * i / n
            if abs(x) > .05:
                box(m, x - .018, x + .018, 0, .03, rail, top(x) - .05, .9, "flr")
        for k in range(1, rows + 1):
            h = rail + (z + r - rail) * k / (rows + 1)
            w = r if h < z else math.sqrt(max(.01, r * r - (h - z) ** 2)) - .05
            box(m, -w, w, 0, .03, h - .018, h + .018, .9, "ftd")


@model("rhGate", "Bogentor, zweiflügelig", "Arched double gate", "town", [[2.3, 3.2, .10], [1.5, 2.55, .10]], axis="y", variants=2, tris=(80, 320))
def gate(m, v):
    """Fills an arch. 0 wide, 1 narrow. Wants a tint."""
    easy(m)
    leaves(m, *((1.15, 2.05, 1.45, 4, 3), (.75, 1.80, 1.15, 2, 4))[v])


@model("rhPortal", "Renaissance-Portal", "Renaissance portal", "town", [2.9, 3.6, .50], axis="y", tris=(120, 340))
def portal(m, v):
    """Sandstone frame with a round arch (1.5 wide, 2.55 high inside), discs in the spandrels, frieze and cornice."""
    easy(m)
    r, z, W, f = .75, 1.80, 1.20, -.12
    with m.part("arch"):
        A = arc(0, z, r, 10)
        H = 2.86
        for i in range(10):
            a, b = A[i], A[i + 1]
            quad(m, [(b[0], f + .03, b[1]), (a[0], f + .03, a[1]), (a[0], f + .03, H), (b[0], f + .03, H)], .93, "stone", (1, 0, 0))
            quad(m, [(a[0], .33, a[1]), (a[0], f - .02, a[1]), (b[0], f - .02, b[1]), (b[0], .33, b[1])], .7, "stone", (0, 1, 0))
        B = arc(0, z, r + .17, 10)
        for i in range(10):
            quad(m, [(A[i][0], f - .02, A[i][1]), (B[i][0], f - .02, B[i][1]), (B[i + 1][0], f - .02, B[i + 1][1]), (A[i + 1][0], f - .02, A[i + 1][1])], .96 + .06 * (i % 2), "stone", (1, 0, 0))
            quad(m, [(B[i][0], f - .02, B[i][1]), (B[i][0], f + .04, B[i][1]), (B[i + 1][0], f + .04, B[i + 1][1]), (B[i + 1][0], f - .02, B[i + 1][1])], .7, "stone", (0, 1, 0))
    for s in (-1, 1):
        with m.part(f"jamb{s}"):
            x0, x1 = sorted((s * r, s * W))
            box(m, x0, x1, f - .03, .33, 0, .30, .88, "flrt", "stone")
            box(m, x0, x1, f, .33, .30, z - .10, .95, "flr", "stone")
            box(m, *sorted((s * (r + .1), s * (W - .1))), f - .015, f, .50, z - .30, 1.0, "flrtd", "stone")
            box(m, *sorted((s * (r - .03), s * (W + .03))), f - .05, .33, z - .12, z + .02, 1.0, "flrtd", "stone")
        with m.part(f"side{s}"):
            box(m, *sorted((s * (W - .09), s * W)), f - .01, .1, z + .02, 2.90, 1.0, "flr", "stone")
        with m.part(f"disc{s}"):
            c = [(s * .88 + .17 * math.cos(k * math.pi / 4), 2.58 + .17 * math.sin(k * math.pi / 4)) for k in range(8)]
            raised(m, c, f - .005, f + .04, 1.0, "stone")
    with m.part("key"):
        box(m, -.13, .13, f - .07, 0, z + r - .03, 2.90, 1.05, "flrd", "stone")
    with m.part("frieze"):
        box(m, -W, W, f - .01, .1, 2.86, 3.30, .97, "flrd", "stone")
        box(m, -W + .1, W - .1, f - .03, f, 2.96, 3.20, 1.02, "flrtd", "stone")
    with m.part("cornice"):
        box(m, -1.33, 1.33, f - .03, .1, 3.30, 3.42, 1.0, "flrd", "stone")
        box(m, -1.45, 1.45, -.17, .1, 3.42, 3.60, 1.0, "flrtd", "stone")


def helm(m, y, metal):
    """Small helmet with a wreath."""
    front(m, [(-.07, .55), (.07, .55), (.08, .64), (0, .70), (-.08, .64)], y, metal)
    front(m, [(-.045, .595), (.045, .595), (.045, .625), (-.045, .625)], y - .004, BLACK)


def mantle(m, one, two, y):
    """Torn cloth to both sides of helmet and shield: one wavy band, its lobes in two colours."""
    edge = [(.09, .80), (.20, .83), (.19, .74), (.29, .72), (.235, .62), (.305, .56), (.235, .46), (.30, .37), (.235, .30), (.27, .19), (.19, .17), (.19, .08), (.10, .09), (.05, .03)]
    core = [(.03, .70), (.06, .68), (.08, .66), (.10, .62), (.12, .58), (.15, .52), (.17, .44), (.17, .36), (.17, .28), (.15, .22), (.13, .18), (.10, .14), (.06, .12), (0, .08)]
    for s in (-1, 1):
        for i in range(len(edge) - 1):
            p = [core[i], edge[i], edge[i + 1], core[i + 1]]
            front(m, [(s * a, b) for a, b in p], y - .0015 * (i % 3), one if (i // 2) % 2 == 0 else two)


SHIELD = [(0, .06), (.10, .11), (.165, .21), (.18, .33), (.18, .54), (-.18, .54), (-.18, .33), (-.165, .21), (-.10, .11)]


def beast(m, c, d, y, flip):
    """A beast on its hind legs, cut out of a few plates."""
    s = -1 if flip else 1
    P = lambda *q: [(s * x, z) for x, z in q]
    for k, p in enumerate((P((-.10, .28), (.06, .24), (.10, .46), (.03, .58), (-.07, .50)), P((.00, .55), (.12, .52), (.20, .60), (.13, .70), (.02, .69)), P((.06, .46), (.22, .52), (.25, .47), (.08, .39)), P((.07, .40), (.23, .36), (.23, .31), (.06, .33)),
                            P((-.10, .28), (.00, .25), (.05, .08), (-.02, .08), (-.07, .16)), P((.00, .26), (.07, .25), (.17, .17), (.22, .07), (.13, .07), (.08, .15)), P((-.08, .33), (-.20, .40), (-.24, .36), (-.12, .27)), P((-.24, .36), (-.20, .40), (-.15, .58), (-.21, .66), (-.25, .56)))):
        front(m, p, y - .004 * (k % 3), c if k not in (2, 5, 7) else d)
    front(m, P((.10, .62), (.13, .62), (.13, .645), (.10, .645)), y - .014, BLACK)


@model("rhShield", "Gemaltes Wappen", "Painted coat of arms", "town", [.70, .90, .10], axis="y", variants=8, tris=(24, 200))
def shield(m, v):
    """A panel of slate with an invented coat of arms. 0 and 1 golden beasts, 2 to 7 shields with helmet and mantling."""
    easy(m)
    m.shade = .3
    with m.part("panel"):
        quad(m, [(-.35, 0, 0), (.35, 0, 0), (.35, 0, .90), (-.35, 0, .90)], SLATE)
        for x0, x1, z0, z1 in ((-.35, -.325, 0, .9), (.325, .35, 0, .9), (-.325, .325, 0, .025), (-.325, .325, .875, .9)):
            quad(m, [(x0, -.012, z0), (x1, -.012, z0), (x1, -.012, z1), (x0, -.012, z1)], (.30, .05, .035))
        quad(m, [(-.35, .05, 0), (-.3497, .05, 0), (-.3497, .05, .0003)], SLATE)
    z = lambda pts: [(x * 1.12, .03 + q * 1.13) for x, q in pts]
    with m.part("arms"):
        o = m.at((0, 0, .045)) if False else None
        if v < 2:
            beast(m, GOLD, GOLD2, -.03, v == 1)
            return
        field, second, one, two = (((.10, .20, .38), GOLD, SILVER, (.22, .33, .50)), (GOLD, BLACK, (.30, .42, .56), SILVER), ((.38, .06, .05), SILVER, SILVER, (.40, .12, .09)), (SILVER, (.07, .18, .08), (.25, .36, .50), GOLD), ((.09, .17, .10), GOLD, SILVER, (.20, .30, .20)), (WHITE, (.38, .06, .05), SILVER, (.25, .36, .50)))[v - 2]
        mantle(m, one, two, -.02)
        raised(m, z(SHIELD)[:], -.045, -.005, field)
        y = -.049
        if v == 2:                                          # wave bar and two stars
            front(m, z([(-.18, .30), (-.06, .34), (-.06, .40), (-.18, .36)]), y, SILVER)
            front(m, z([(-.06, .34), (.06, .30), (.06, .36), (-.06, .40)]), y, SILVER)
            front(m, z([(.06, .30), (.18, .34), (.18, .40), (.06, .36)]), y, SILVER)
            for x, h in ((-.09, .47), (.09, .47), (0, .20)):
                for t in (0, 60):
                    front(m, z([(x + .045 * math.cos(math.radians(t + 30 + k * 120)), h + .045 * math.sin(math.radians(t + 30 + k * 120))) for k in range(3)]), y - t * .00003, GOLD)
        elif v == 3:                                        # three rings of a mill, as diamonds
            for x, h in ((-.085, .44), (.085, .44), (0, .25)):
                front(m, z([(x, h - .07), (x + .055, h), (x, h + .07), (x - .055, h)]), y, second)
                front(m, z([(x, h - .025), (x + .02, h), (x, h + .025), (x - .02, h)]), y - .004, field)
        elif v == 4:                                        # a slanting bar
            front(m, z([(-.18, .46), (-.18, .36), (.15, .17), (.175, .26)]), y, second)
            front(m, z([(.03, .44), (.13, .44), (.13, .50), (.03, .50)]), y, GOLD)
        elif v == 5:                                        # a tree on a hill
            front(m, z([(-.13, .15), (0, .075), (.13, .15), (.06, .22), (-.06, .22)]), y, second)
            front(m, z([(-.018, .2), (.018, .2), (.018, .34), (-.018, .34)]), y - .002, (.16, .08, .03))
            front(m, z([(-.10, .33), (.10, .33), (.12, .42), (0, .52), (-.12, .42)]), y - .003, second)
        elif v == 6:                                        # a tower
            front(m, z([(-.08, .16), (.08, .16), (.08, .40), (-.08, .40)]), y, second)
            for x in (-.08, -.02, .04):
                front(m, z([(x, .40), (x + .04, .40), (x + .04, .45), (x, .45)]), y, second)
            front(m, z([(-.03, .16), (.03, .16), (.03, .27), (-.03, .27)]), y - .003, BLACK)
        else:                                               # quartered
            front(m, z([(0, .33), (.18, .33), (.18, .54), (0, .54)]), y, second)
            front(m, z([(0, .33), (0, .06), (-.10, .11), (-.165, .21), (-.18, .33)]), y, second)
            front(m, z([(-.13, .42), (-.05, .42), (-.05, .46), (-.13, .46)]), y - .002, GOLD)
            front(m, z([(.05, .20), (.11, .20), (.11, .26), (.05, .26)]), y - .002, GOLD)
    with m.part("helm"):
        pts = [(-.075, .625), (.075, .625), (.085, .72), (0, .765), (-.085, .72)]
        front(m, pts, -.052, SILVER if v % 2 == 0 else GOLD)
        front(m, [(-.05, .675), (.05, .675), (.05, .70), (-.05, .70)], -.056, BLACK)
        for s in (-1, 1):
            front(m, [(s * .01, .76), (s * .05, .745), (s * .10, .85), (s * .03, .865)], -.050, one if s < 0 else two)


@model("rhClock", "Turmuhr", "Tower clock", "town", [1.4, 1.4, .10], axis="y", tris=(80, 320))
def clock(m, v):
    """A square dial, grey green with gold: strokes for the hours, two hands at ten past ten."""
    easy(m)
    m.shade = .3
    c, green, light = .7, (.30, .38, .24), (.42, .49, .32)
    with m.part("dial"):
        box(m, -.7, .7, -.02, .05, 0, 1.4, green, "flrtd")
        front(m, [(.27 * math.cos(k * math.tau / 16), c + .27 * math.sin(k * math.tau / 16)) for k in range(16)], -.024, light)

    def bar(a, r0, r1, w0, w1, y, tone):
        d, n = (math.sin(a), math.cos(a)), (math.cos(a), -math.sin(a))
        front(m, [(d[0] * r0 - n[0] * w0, c + d[1] * r0 - n[1] * w0), (d[0] * r0 + n[0] * w0, c + d[1] * r0 + n[1] * w0), (d[0] * r1 + n[0] * w1, c + d[1] * r1 + n[1] * w1), (d[0] * r1 - n[0] * w1, c + d[1] * r1 - n[1] * w1)], y, tone)
    with m.part("gold"):
        for k in range(12):
            a = k * math.tau / 12
            if k % 3 == 0:
                for s in (-1, 1):
                    bar(a + s * .07, .42, .58, .016, .022, -.025, GOLD)
            else:
                bar(a, .43, .58, .020, .030, -.025, GOLD)
        for k in range(24):
            a, b = k * math.tau / 24, (k + 1) * math.tau / 24
            p = lambda r, t: (r * math.sin(t), c + r * math.cos(t))
            front(m, [p(.625, a), p(.65, a), p(.65, b), p(.625, b)], -.025, GOLD)
            if k % 2 == 0:
                a, b = k * math.tau / 24, (k + 2) * math.tau / 24
                front(m, [p(.265, a), p(.285, a), p(.285, b), p(.265, b)], -.027, GOLD2)
    with m.part("hands"):
        for a, r, w in ((math.radians(-55), .36, .028), (math.radians(60), .55, .020)):
            bar(a, -.14, r * .7, w * .6, w * 1.3, -.045 + w * .2, GOLD)
            bar(a, r * .7, r, w * 1.3, .003, -.045 + w * .2, GOLD)
        front(m, [(.05 * math.cos(k * math.tau / 8), c + .05 * math.sin(k * math.tau / 8)) for k in range(8)], -.05, GOLD)


@model("rhDormer", "Kleine Gaube, Holzwerk", "Small dormer, woodwork", "town", [1.16, 1.42, .30], axis="y", tris=(40, 200))
def small_dormer(m, v):
    """Front of a small dormer with a pediment, the window (0.52 x 0.72, its foot at 0.16) sits in it. Wants a tint."""
    easy(m)
    w, t = .40, .30 / .50
    with m.part("posts"):
        for s in (-1, 1):
            box(m, *sorted((s * .25, s * w)), -.03, .12, 0, .98, 1.0, "flr")
        box(m, -.25, .25, -.03, .12, 0, .16, .95, "f")
        box(m, -.25, .25, -.03, .12, .88, .98, .95, "fd")
        box(m, -.30, .30, -.07, .0, .12, .165, 1.0, "flrtd")
    with m.part("gable"):
        box(m, -.47, .47, -.08, .10, .98, 1.04, 1.0, "flrtd")
        front(m, [(-.42, 1.04), (.42, 1.04), (0, 1.33)], -.03, .9)
    for s in (-1, 1):
        with m.part(f"verge{s}"):
            a, b = (s * .58, 1.02 - .02), (0, 1.02 + .35)
            u = .05
            p = [a, b, (0, b[1] + u), (a[0], a[1] + u)]
            front(m, p, -.15, 1.0)
            q = [(a[0], -.15, a[1]), (b[0], -.15, b[1]), (b[0], .15, b[1]), (a[0], .15, a[1])]
            quad(m, q if s > 0 else q[::-1], .6, along=(0, 1, 0))
            q = [(a[0], -.15, a[1] + u), (b[0], -.15, b[1] + u), (b[0], .15, b[1] + u), (a[0], .15, a[1] + u)]
            quad(m, q[::-1] if s > 0 else q, .5, along=(0, 1, 0))
            q = [(a[0], -.15, a[1]), (a[0], .15, a[1]), (a[0], .15, a[1] + u), (a[0], -.15, a[1] + u)]
            quad(m, q[::-1] if s < 0 else q, .8, along=(0, 1, 0))


@model("rhOval", "Rundes Schallloch", "Round louvre", "town", [.80, .90, .14], axis="y", tris=(60, 220))
def oval(m, v):
    """An oval opening with a broad painted rim and boards in it. Wants a tint."""
    easy(m)
    n = 14
    R = lambda a, b, k: (a * math.cos(k * math.tau / n), .45 + b * math.sin(k * math.tau / n))
    with m.part("rim"):
        for k in range(n):
            a, b, c, d = R(.27, .32, k), R(.37, .42, k), R(.37, .42, k + 1), R(.27, .32, k + 1)
            e, f = R(.40, .45, k), R(.40, .45, k + 1)
            quad(m, [(p[0], -.07, p[1]) for p in (a, b, c, d)], 1.0)
            quad(m, [(b[0], -.07, b[1]), (e[0], 0, e[1]), (f[0], 0, f[1]), (c[0], -.07, c[1])], .85)
            quad(m, [(a[0], .07, a[1]), (a[0], -.07, a[1]), (d[0], -.07, d[1]), (d[0], .07, d[1])], .6)
    with m.part("dark"):
        front(m, [R(.28, .33, k) for k in range(n)], .05, .10)
    with m.part("boards"):
        for k in range(4):
            z = .24 + k * .12
            w = .25 * math.sqrt(max(.05, 1 - ((z + .05 - .45) / .32) ** 2))
            quad(m, [(-w, -.01, z), (w, -.01, z), (w, .05, z + .08), (-w, .05, z + .08)], .55)


@model("rhLouvre", "Schallladen", "Louvred opening", "town", [.52, 1.0, .12], axis="y", tris=(30, 140))
def louvre(m, v):
    """Opening of a bell turret with slanting boards. Wants a tint."""
    easy(m)
    with m.part("dark"):
        front(m, [(-.24, .02), (.24, .02), (.24, .98), (-.24, .98)], .05, .12)
    with m.part("case"):
        for s in (-1, 1):
            box(m, *sorted((s * .21, s * .26)), -.06, .06, 0, 1.0, 1.0, "flr")
        box(m, -.21, .21, -.06, .06, .95, 1.0, 1.0, "fd")
        box(m, -.21, .21, -.06, .06, 0, .05, 1.0, "ft")
    with m.part("boards"):
        for k in range(9):
            z = .06 + k * .099
            quad(m, [(-.21, -.035, z), (.21, -.035, z), (.21, .035, z + .075), (-.21, .035, z + .075)], .9)
            quad(m, [(-.21, -.035, z - .014), (.21, -.035, z - .014), (.21, -.035, z), (-.21, -.035, z)], 1.0)


@model("rhVane", "Wetterfahne mit Spitze", "Weather vane", "town", [1.25, 2.55, .30], axis="y", tris=(60, 300))
def vane(m, v):
    """Lead cone, rod, wrought scrolls and an arrow with a flag."""
    easy(m)
    m.shade = 0
    lead, grey = (.42, .44, .46), (.30, .31, .33)

    def rod(r0, r1, z0, z1, tone, n=5):
        for k in range(n):
            a, b = k * math.tau / n, (k + 1) * math.tau / n
            p = [(r0 * math.cos(a), r0 * math.sin(a), z0), (r0 * math.cos(b), r0 * math.sin(b), z0), (r1 * math.cos(b), r1 * math.sin(b), z1), (r1 * math.cos(a), r1 * math.sin(a), z1)]
            quad(m, p, tone, "paint", (0, 0, 1))

    def both(pts, tone):
        for s in (-.008, .008):
            quad(m, [(x, s, z) for x, z in (pts if s < 0 else pts[::-1])], tone)
    with m.part("cone"):
        rod(.15, .03, 0, .42, lead, 8)
    with m.part("rod"):
        rod(.022, .014, .40, 2.44, grey)
    with m.part("ball"):
        rod(.012, .05, 2.43, 2.49, GOLD), rod(.05, .004, 2.49, 2.55, GOLD)
    with m.part("scrolls"):
        for sx in (-1, 1):
            for cz in (.82, 1.07):
                for k in range(8):
                    a, b = k * math.tau / 8, (k + 1) * math.tau / 8
                    p = lambda r, t: (sx * .13 + r * math.cos(t), cz + r * math.sin(t))
                    both([p(.090, a), p(.115, a), p(.115, b), p(.090, b)], grey)
    with m.part("arrow"):
        both([(-.45, 1.70), (.45, 1.95), (.44, 1.975), (-.46, 1.725)], grey)
        both([(.43, 1.90), (.625, 2.01), (.42, 2.03)], IRON)
        both([(-.60, 1.60), (-.20, 1.72), (-.20, 1.95), (-.42, 1.84), (-.625, 1.90)], grey)
    with m.part("size"):
        for s in (-1, 1):
            quad(m, [(0, s * .15, .1), (.0004, s * .15, .1), (.0004, s * .15, .1004)], lead)


@model("rhFrame", "Fensterzarge, farbig", "Painted window frame", "town", [[1.14, 1.50, .24], [1.90, 1.50, .24]], variants=2, tris=(20, 110))
def frame(m, v):
    """Square timbers (or dressed stone) around one window or two, its foot is the lower edge. Inside 0.9 x 1.26, or twice 0.77 with a post. Wants a tint."""
    easy(m)
    W = (.57, .95)[v]
    a = .12
    for s in (-1, 1):
        with m.part(f"side{s}"):
            box(m, *sorted((s * (W - a), s * W)), -.06, .18, .12, 1.50, .97, "flr")
    with m.part("head"):
        box(m, -W + a, W - a, -.06, .18, 1.38, 1.50, 1.0, "ftd")
    with m.part("foot"):
        box(m, -W, W, -.06, .18, 0, .12, 1.0, "flrtd")
    if v:
        with m.part("post"):
            box(m, -.08, .08, -.055, .18, .12, 1.38, .97, "flr")


@model("rhLattice", "Rautengitter in der Brüstung", "Lozenge net of a parapet", "town", [.80, .70, .10], tris=(20, 120))
def lattice(m, v):
    """Crossing laths as a net of lozenges. Wants a tint."""
    easy(m)
    W, H = .40, .70
    for s in (-1, 1):
        for k, (x0, x1) in enumerate(((-.40, .0667), (-.0667, .40))):
            with m.part(f"lath{s}{k}"):
                f = -.05 if s < 0 else -.042
                p = [(s * x0, 0), (s * x0 + s * .075, 0), (s * x1, H), (s * x1 - s * .075, H)]
                raised(m, p if s > 0 else p[::-1], f, .05, .96)


@model("rhArcade", "Bogenfenster aus Sandstein", "Arched window in sandstone", "town", [2.95, 3.55, .36], axis="y", tris=(60, 320))
def arcade(m, v):
    """One bay of a ground floor of about 1905: sandstone piers, segmental arch, breast wall. Wants the tint of its stone; the window is rhArcadeWindow."""
    easy(m)
    W, r, zc, H = 1.475, 1.10, 1.95, 3.55
    with m.part("wall"):
        n = 10
        top = lambda x: zc + math.sqrt(max(0, r * r - x * x))
        A = arc(0, zc, r, n)
        for i in range(n):
            a, b = A[i], A[i + 1]
            t = .93 + .07 * (i % 2)
            ta, tb = (a[0] * 1.34, H), (b[0] * 1.34, H)
            quad(m, [(a[0], -.06, a[1]), ta and (ta[0], -.06, H), (tb[0], -.06, H), (b[0], -.06, b[1])] if abs(a[0] - b[0]) > 1e-4 else [(a[0], -.06, a[1]), (ta[0], -.06, H), (b[0], -.06, b[1])], t, "stone", (0, 0, 1))
            quad(m, [(a[0], .30, a[1]), (a[0], -.06, a[1]), (b[0], -.06, b[1]), (b[0], .30, b[1])], .72, "stone", (0, 1, 0))
        for s in (-1, 1):
            p = [(s * r, zc), (s * W, zc), (s * W, H), (s * r * 1.34, H)]
            front(m, p, -.06, .96, "stone", (0, 0, 1))
            for k, (a, b) in enumerate(((0, .7), (.7, 1.3), (1.3, zc))):
                box(m, *sorted((s * r, s * W)), -.06, .30, a, b, .92 + .05 * (k % 2), "f" + ("r" if s < 0 else "l"), "stone")
    with m.part("breast"):
        box(m, -r, r, .0, .30, 0, .66, .50, "f", "stone")
        box(m, -r, r, -.05, .30, .66, .78, 1.0, "ftd", "stone")


@model("rhArcadeWindow", "Großes Bogenfenster", "Large arched window", "town", [2.20, 2.27, .12], tris=(60, 260))
def arcade_window(m, v):
    """White frame for the arch of rhArcade, with a broad middle light and bars in the arch. Wants a tint; the glass keeps dark."""
    easy(m)
    r, zc = 1.10, 1.17
    top = lambda x: zc + math.sqrt(max(0, r * r - x * x))
    xs = [-r, -.95, -.72, -.45, -.15, .15, .45, .72, .95, r]
    with m.part("glass"):
        for a, b in zip(xs, xs[1:]):
            front(m, [(a, 0), (b, 0), (b, top(b)), (a, top(a))], .03, (.10, .12, .13), "glass", (1, 0, 0), 4)
    with m.part("frame"):
        A, B = arc(0, zc, r, 10), arc(0, zc, r - .08, 10)
        for i in range(10):
            quad(m, [(B[i][0], -.06, B[i][1]), (A[i][0], -.06, A[i][1]), (A[i + 1][0], -.06, A[i + 1][1]), (B[i + 1][0], -.06, B[i + 1][1])], .97)
        for s in (-1, 1):
            box(m, *sorted((s * (r - .08), s * r)), -.06, .06, 0, zc, .97, "flr")
            box(m, *sorted((s * .55, s * .64)), -.05, .04, 0, 1.40, .97, "flr")
        box(m, -r, r, -.06, .04, 0, .09, .97, "ft")
        box(m, -r + .05, r - .05, -.06, .04, 1.38, 1.48, .97, "ftd")
        for x in (-.60, -.30, 0, .30, .60):
            box(m, x - .016, x + .016, -.02, .03, 1.48, top(x) - .06, .95, "flr")


@model("rhIvy", "Efeu an der Wand", "Ivy on a wall", "plant", [2.1, 2.1, .36], axis="y", variants=2, material="sheet-cut", tris=(150, 340))
def ivy(m, v):
    """Two metres square of climbing leaves, ragged at the edge. 1 looser, for the rim."""
    easy(m)
    rng = m.rng
    n = (80, 56)[v]
    for i in range(n):
        x = ((i * .618034) % 1 - .5) * (1.60 if v == 0 else 1.45)
        z = .32 + 1.38 * (((i + .5) / n + rng.uniform(-.03, .03)) % 1)
        s = rng.uniform(.42, .58)
        y = .10 - rng.uniform(.05, .17)
        a = math.radians(rng.uniform(-70, 70) + 180 * (rng.random() < .45))
        up = (math.sin(a), -.12, math.cos(a))
        side = (math.cos(a), rng.uniform(-.25, .25), -math.sin(a))
        base = (x - up[0] * s / 2, y, z + .02 - up[2] * s / 2)
        t = rng.uniform(.45, .95)
        with m.part(f"twig{i}"):
            m.card(base, up, side, s, s, (("hazel", 0), ("oak", 0), ("oak", 1))[i % 3], (t * .75, t, t * .55), (rng.uniform(-.3, .3), -1, rng.uniform(.1, .5)), bend=.12)
    with m.part("size"):
        for x, y, z, q in ((-1.05, -.18, 0, 1), (1.05, .18, 2.1, -1)):
            e = .0004 * q
            m.face([(x, y, z), (x + e, y, z), (x + e, y, z + e)], [(.001, .001)] * 3, .2)


@model("rhWindow", "Sprossenfenster, leicht", "Window with glazing bars, light", "town", [.85, 1.3, .12], variants=4, tris=(40, 170))
def light_window(m, v):
    """Two wings with three bars each, panes and curtains in one piece. 0 dark, 1 curtains at the sides, 2 half curtain, 3 top light and white cloth."""
    easy(m)
    w, h, r = .425, 1.3, .055
    with m.part("glass"):
        quad(m, [(-w, .035, 0), (w, .035, 0), (w, .035, h), (-w, .035, h)], (.10, .12, .13), "glass", (0, 0, 1))
    if v:
        with m.part("curtain"):
            for a, b, z0, t in {1: ((-w, -.20, 0, .50), (.24, w, 0, .46)), 2: ((-w, w, 0, .44),), 3: ((-w, -.02, 0, .55), (.06, w, 0, .50))}[v]:
                z1 = .62 if v == 2 else h
                n = 4
                for i in range(n):
                    x0, x1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
                    quad(m, [(x0, .030 - .006 * (i % 2), z0), (x1, .030 - .006 * ((i + 1) % 2), z0), (x1, .030 - .006 * ((i + 1) % 2), z1), (x0, .030 - .006 * (i % 2), z1)], t * (1 if i % 2 else .8), "cloth", (0, 0, 1))
    with m.part("frame"):
        for s in (-1, 1):
            box(m, *sorted((s * (w - r), s * w)), -.06, .06, 0, h, .96, "flr")
        box(m, -w + r, w - r, -.06, .05, h - r, h, .97, "fd")
        box(m, -w + r, w - r, -.06, .05, 0, r, .95, "ft")
        box(m, -.045, .045, -.045, .04, r, h - r, 1.0, "flr")
    with m.part("bars"):
        for k in range(1, 4):
            z = r + (h - 2 * r) * k / 4
            t = .03 if v == 3 and k == 3 else .013
            box(m, -w + r, w - r, -.02 - t * .4, .03, z - t, z + t, .95, "ftd")

# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Church and town tower: windows with pointed and round heads, clock, weather vane, small dormer, church door,
the timber filling of a gate tower, ivy. Light pieces, only what can be seen from outside."""

import math

from pieces.city import box, easy, quad
from toolkit.finish import model

STONE = (.80, .68, .58)
DARK = (.10, .11, .13)
RED = (.40, .075, .05)
SLATE = (.13, .14, .155)


def head(a, spring, pointed, n=6, grow=0.0):
    """Right half of the opening from the foot to the apex: [(x, z)]."""
    b = a + grow
    pts = [(b, 0.0), (b, spring)]
    if pointed:
        r = 2 * a + grow
        end = math.acos(a / r)
        pts += [(-a + r * math.cos(end * i / n), spring + r * math.sin(end * i / n)) for i in range(1, n + 1)]
    else:
        pts += [(b * math.cos(math.pi / 2 * i / n), spring + b * math.sin(math.pi / 2 * i / n)) for i in range(1, n + 1)]
    pts[-1] = (0.0, pts[-1][1])
    return pts


def pane(m, half, y, tone, strip="paint"):
    for (x0, z0), (x1, z1) in zip(half, half[1:]):
        if x1 < 1e-6:
            quad(m, [(-x0, y, z0), (x0, y, z0), (0, y, z1)], tone, strip, (1, 0, 0))
        else:
            quad(m, [(-x0, y, z0), (x0, y, z0), (x1, y, z1), (-x1, y, z1)], tone, strip, (1, 0, 0))


def band(m, inner, outer, yi, yo, tone, shade=1.0):
    """A frame between two outlines; it slopes from yo at the outer edge to yi at the inner one."""
    for i in range(len(inner) - 1):
        (a, b), (c, d), (e, f), (g, h) = inner[i], outer[i], outer[i + 1], inner[i + 1]
        t = tuple(q * shade * (.82 + .03 * i) for q in tone)
        quad(m, [(a, yi, b), (c, yo, d), (e, yo, f), (g, yi, h)], t, along=(e - c, 0, f - d))
        quad(m, [(-c, yo, d), (-a, yi, b), (-g, yi, h), (-e, yo, f)], tuple(q * shade for q in tone), along=(e - c, 0, d - f) if abs(f - d) > 1e-6 else (1, 0, 0))


def ribbon(m, pts, w, y, tone):
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        l = math.hypot(x1 - x0, z1 - z0)
        nx, nz = (z1 - z0) / l * w / 2, -(x1 - x0) / l * w / 2
        quad(m, [(x0 - nx, y, z0 - nz), (x0 + nx, y, z0 + nz), (x1 + nx, y, z1 + nz), (x1 - nx, y, z1 - nz)], tone, along=(x1 - x0, 0, z1 - z0))


@model("kwPointed", "Spitzbogenfenster", "Pointed window", "town", [[1.7, 5.6, .14]] * 2, variants=2, tris=(60, 300))
def pointed(m, v):
    easy(m)
    a, s = .66, 4.25
    inner, outer = head(a, s, True), head(a, s, True, grow=.19)
    with m.part("glass"):
        pane(m, inner, -.01, .42 if v == 0 else .62, "glass")
    with m.part("frame"):
        band(m, inner, outer, -.012, -.06, STONE if v == 0 else (.93, .92, .88))
        box(m, -.85, .85, -.14, 0, -.1, .02, STONE, "ftlr")
    with m.part("bars"):
        t = STONE if v == 0 else (1, 1, .97)
        y = -.045
        if v == 0:      # two lancets under a quatrefoil
            box(m, -.045, .045, y, -.01, .02, s - .2, t, "flr")
            for k in (-1, 1):
                half = head(.31, s - .25, True, 3)
                ribbon(m, [(k * .33 + x, z) for x, z in half[1:]], .06, y, t)
                ribbon(m, [(k * .33 - x, z) for x, z in half[1:]], .06, y, t)
            ribbon(m, [(.26 * math.cos(math.pi * i / 4), s + .55 + .26 * math.sin(math.pi * i / 4)) for i in range(9)], .07, y, t)
            for z in (1.0, 2.0, 3.0):
                ribbon(m, [(-a, z), (a, z)], .035, y + .02, (.3, .28, .26))
        else:           # a white wooden grid
            for x in (-.34, 0, .34):
                ribbon(m, [(x, 0), (x, s + (.75 if x else 1.05))], .05, y, t)
            for i in range(9):
                ribbon(m, [(-a, .47 * (i + 1)), (a, .47 * (i + 1))], .045 if i != 8 else .09, y, t)
            half = head(a * .72, s, True, 3)
            for k in (-1, 1):
                ribbon(m, [(k * (.33 - (a * .72 - x) * 1.35), z) for x, z in half[1:]], .05, y, t)


@model("kwRound", "Rundbogenfenster", "Round headed window", "town", [[1.2, 1.75, .12]] * 2, variants=2, tris=(50, 300))
def rounded(m, v):
    easy(m)
    a, s = .46, 1.1
    inner, outer = head(a, s, False), head(a, s, False, grow=.14)
    with m.part("glass"):
        pane(m, inner, -.01, .6 if v == 0 else (.05, .05, .055), "glass" if v == 0 else "paint")
    with m.part("frame"):
        band(m, inner, outer, -.012, -.05, (.78, .74, .68))
        box(m, -.6, .6, -.12, 0, -.05, .04, (.8, .76, .7), "ftlr")
    with m.part("bars"):
        if v == 0:
            ribbon(m, [(0, .04), (0, s + a)], .06, -.045, (1, 1, .97))
            for x in (-.24, .24):
                ribbon(m, [(x, .04), (x, s + .38)], .035, -.04, (1, 1, .97))
            for z in (.4, .75, s):
                ribbon(m, [(-a, z), (a, z)], .07 if z == s else .035, -.042, (1, 1, .97))
        else:
            for i in range(8):
                z = .1 + i * .18
                x = a if z < s else math.sqrt(max(0, a * a - (z - s) ** 2))
                quad(m, [(-x, -.05, z), (x, -.05, z), (x, -.012, z + .12), (-x, -.012, z + .12)], (.17, .17, .18), along=(1, 0, 0))


@model("kwClock", "Turmuhr", "Tower clock", "town", [1.6, 1.6, .11], tris=(60, 300))
def clock(m, v):
    easy(m)
    gold, c = (.78, .55, .13), .8
    ring = lambda r, n=16: [(r * math.sin(2 * math.pi * i / n), c + r * math.cos(2 * math.pi * i / n)) for i in range(n + 1)]
    with m.part("face"):
        p = ring(.8)[::-1]
        for (x0, z0), (x1, z1) in zip(p, p[1:]):
            quad(m, [(0, -.02, c), (x0, -.02, z0), (x1, -.02, z1)], (.035, .035, .04), along=(1, 0, 0))
    with m.part("gold"):
        ribbon(m, ring(.765), .05, -.07, gold)
        ribbon(m, ring(.5), .025, -.07, gold)
        for i in range(12):
            q = math.pi * i / 6
            ribbon(m, [(.53 * math.sin(q), c + .53 * math.cos(q)), (.72 * math.sin(q), c + .72 * math.cos(q))], .085 if i % 3 else .13, -.071, gold)
        ribbon(m, [(.1, c - .1), (-.27, c + .25)], .07, -.09, gold)
        ribbon(m, [(.02, c - .14), (-.04, c + .64)], .05, -.1, gold)
        box(m, -.05, .05, -.11, 0, c - .05, c + .05, gold)


@model("kwFinial", "Turmspitze mit Wetterfahne", "Finial with weather vane", "town", [1.0, 2.6, .36], axis="y", tris=(40, 260))
def finial(m, v):
    easy(m)
    iron, n = (.16, .17, .18), 8
    prof = [(.15, 0), (.07, .25), (.05, .9), (.17, 1.02), (.18, 1.14), (.05, 1.28), (.022, 1.4), (.022, 2.55)]
    with m.part("pole"):
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            k = 4 if r0 < .03 else n
            for i in range(k):
                a, b = 2 * math.pi * i / k, 2 * math.pi * (i + 1) / k
                P = lambda r, q, z: (r * math.cos(q), r * math.sin(q), z)
                quad(m, [P(r0, a, z0), P(r0, b, z0), P(r1, b, z1), P(r1, a, z1)], iron, along=(0, 0, 1))
    with m.part("vane"):
        for s in (-1, 1):
            f = [(-.5, .008 * s, 2.06), (.5, .008 * s, 2.06), (.5, .008 * s, 2.10), (-.5, .008 * s, 2.10)]
            g = [(.18, .009 * s, 2.10), (.5, .009 * s, 2.10), (.42, .009 * s, 2.38), (.18, .009 * s, 2.34)]
            for q in (f, g):
                quad(m, q if s < 0 else q[::-1], (.3, .27, .16), along=(1, 0, 0))


@model("kwDormer", "Dachgaube, klein", "Small dormer", "town", [[1.3, 1.9, 1.5], [.9, .75, .9]], variants=2, tris=(14, 160))
def dormer(m, v):
    """The roof starts at the front edge (y = 0 is the wall face); everything runs back into the slope."""
    easy(m)
    if v == 0:
        w, e, top, back = .42, 1.0, 1.75, 1.45
        with m.part("wall"):
            box(m, -w, w, .1, back, 0, e, SLATE, "lr")
            quad(m, [(-w, .1, 0), (w, .1, 0), (w, .1, e), (-w, .1, e)], RED)
        with m.part("window"):
            quad(m, [(-.27, .095, .22), (.27, .095, .22), (.27, .095, .84), (-.27, .095, .84)], .7, "glass")
            for x in (-.27, 0, .27):
                ribbon(m, [(x, .2), (x, .86)], .06, .09, (.95, .94, .9))
            for z in (.22, .54, .84):
                ribbon(m, [(-.3, z), (.3, z)], .05, .09, (.95, .94, .9))
        with m.part("roof"):        # hipped at the front, with a flare
            o = .65
            A, B, C, D, T = (-o, -.05, e - .06), (o, -.05, e - .06), (o, back, e - .06), (-o, back, e - .06), (0, .55, top)
            quad(m, [A, B, T], tuple(1.25 * c for c in SLATE), along=(1, 0, 0))
            quad(m, [B, C, (0, back, top), T], SLATE, along=(0, 1, 0))
            quad(m, [D, A, T, (0, back, top)], tuple(.9 * c for c in SLATE), along=(0, 1, 0))
            quad(m, [D, C, B, A], tuple(.6 * c for c in RED), along=(1, 0, 0))
            box(m, -.03, .03, .52, .58, top, 1.9, (.2, .2, .21), "flr")
    else:
        back, top, w = .9, .72, .45
        with m.part("wall"):
            quad(m, [(-w + .08, .06, 0), (w - .08, .06, 0), (0, .06, top - .12)], RED, along=(1, 0, 0))
            quad(m, [(-.13, .05, .1), (.13, .05, .1), (.13, .05, .34), (-.13, .05, .34)], .5, "glass")
        with m.part("roof"):
            for s in (-1, 1):
                q = [(s * w, 0, 0), (s * w, back, 0), (0, back, top), (0, 0, top)]
                u = [(s * (w - .09), 0, 0), (s * (w - .09), back, 0), (0, back, top - .12), (0, 0, top - .12)]
                quad(m, q if s > 0 else q[::-1], SLATE, along=(0, 1, 0))
                quad(m, u[::-1] if s > 0 else u, RED, along=(0, 1, 0))
                f = [u[0], q[0], q[3], u[3]]
                quad(m, f if s > 0 else f[::-1], tuple(1.2 * c for c in RED), along=(0, 0, 1))


@model("kwDoor", "Kirchentür", "Church door", "town", [2.1, 3.4, .2], axis="y", tris=(60, 300))
def door(m, v):
    easy(m)
    a, s = .78, 2.32
    inner, outer = head(a, s, False), head(a, s, False, grow=.27)
    wood = (.34, .35, .33)
    with m.part("leaves"):
        quad(m, [(-a, -.01, 0), (a, -.01, 0), (a, -.01, s), (-a, -.01, s)], wood, along=(0, 0, 1))
        for x in (-.41, .41):
            for z0, z1 in ((.2, .8), (1.0, 2.1)):
                quad(m, [(x - .25, -.025, z0), (x + .25, -.025, z0), (x + .25, -.025, z1), (x - .25, -.025, z1)], tuple(1.35 * c for c in wood), along=(0, 0, 1))
        ribbon(m, [(0, 0), (0, s)], .09, -.03, tuple(.75 * c for c in wood))
    with m.part("light"):
        pane(m, inner[1:], -.01, .5, "glass")
        for q in (45, 90, 135):
            ribbon(m, [(0, s), (.74 * math.cos(math.radians(q)), s + .74 * math.sin(math.radians(q)))], .05, -.03, (.9, .9, .86))
        ribbon(m, [(-a, s), (a, s)], .14, -.04, tuple(.8 * c for c in wood))
    with m.part("stone"):
        band(m, inner, outer, -.02, -.11, (.72, .56, .49))
        box(m, -1.05, 1.05, -.2, 0, -.14, .01, (.55, .53, .5), "ftlr")


@model("kwTimber", "Fachwerk im Spitzbogen", "Timber filling of a pointed arch", "town", [4.3, 5.9, .16], tris=(120, 300))
def filling(m, v):
    """The open side of a gate tower, closed with timber framing."""
    easy(m)
    a, s = 2.0, 2.45
    red, y = (.52, .075, .04), -.05
    inner = head(a, s, True)
    with m.part("panel"):
        pane(m, inner, -.01, (.86, .84, .80))
    with m.part("timber"):
        half = head(a - .1, s, True)
        for k in (-1, 1):
            ribbon(m, [(k * x, z) for x, z in half], .2, y, red)
        for z, w in ((.1, .2), (2.62, .22), (2.95, .2)):
            x = a if z < s else -a + math.sqrt(4 * a * a - (z - s) ** 2)
            ribbon(m, [(-x, z), (x, z)], w, y - .01, red)
        ribbon(m, [(-1.1, 4.72), (1.1, 4.72)], .18, y - .01, red)
        for x in (-.62, 0, .62):
            ribbon(m, [(x, .1), (x, 2.62)], .16, y, red)
            ribbon(m, [(x, 2.95), (x, 5.0 if x else 5.75)], .16, y, red)
        for z in (1.0, 2.1):
            ribbon(m, [(-1.95, z), (1.95, z)], .13, y + .005, red)
        ribbon(m, [(-1.75, 3.9), (1.75, 3.9)], .13, y + .005, red)
        for k in (-1, 1):
            ribbon(m, [(k * 1.9, .2), (k * .75, 1.9)], .15, y + .008, red)
            ribbon(m, [(k * 1.85, 3.05), (k * .75, 4.6)], .15, y + .008, red)
    with m.part("glass"):
        for z in (1.07, 3.97):
            for k in (-.31, .31):
                quad(m, [(k - .24, y - .012, z), (k + .24, y - .012, z), (k + .24, y - .012, z + .98), (k - .24, y - .012, z + .98)], .62, "glass")
                ribbon(m, [(k - .2, z), (k - .2, z + .98)], .07, y - .02, (.62, .64, .66))
                ribbon(m, [(k + .2, z), (k + .2, z + .98)], .07, y - .02, (.62, .64, .66))
                ribbon(m, [(k - .24, z + .03), (k + .24, z + .03)], .06, y - .021, (.62, .64, .66))
                ribbon(m, [(k - .24, z + .95), (k + .24, z + .95)], .06, y - .021, (.62, .64, .66))
    with m.part("edge"):
        box(m, -2.14, 2.14, -.16, 0, -.08, .02, (.62, .58, .52), "ftlr")
        outer = head(a, s, True, grow=.14)
        band(m, inner, outer, -.05, -.0605, (.62, .58, .52))


@model("kwIvy", "Efeu an der Wand", "Ivy on a wall", "plant", [[1.95, 1.72, .44]] * 2, variants=2, material="sheet-cut", tris=(60, 240))
def ivy(m, v):
    m.ground = False
    m.reach, m.shade = .2, .5
    with m.part("leaves"):
        for i in range(34):
            x, z = -.68 + 1.36 * ((i * .618034 + .13 * v) % 1), .02 + 1.3 * (i + .5) / 34
            t = .55 + .45 * m.rng.random()
            lean = m.vary(.35)
            m.card((x, -.05 - .1 * m.rng.random(), z), (lean, -.18 - .25 * m.rng.random(), 1), (1, m.vary(.5), m.vary(.3)), .52, .46, (("oak", i), ("hazel", 0))[(i + v) % 2], (t * .62, t * .78, t * .5))

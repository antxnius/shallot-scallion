# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Front doors of old town houses: joinery with raised panels, a light above, stone around it, a worn step.

Everything lies in front of the wall plane y = 0 and reaches a little into it. Door and stone have the same
middle and the same foot: put both at the same place. The door is light on the strip `paint`, the kit gives the colour.
"""

import math

from pieces.real_fenster import easy, quad, rail, ring, round_bar, soil, stile
from toolkit.finish import model

PANE = (.050, .062, .070)
BRASS = (.62, .47, .22)
STEEL = (.30, .30, .31)


def box(m, x0, x1, y0, y1, z0, z1, tone, strip="paint", c=.004, sides="flrtd", density=22):
    """A bar with worn front edges. y0 is the front."""
    if isinstance(tone, tuple):
        metal = tone
        tone = lambda p: metal
    if "f" in sides:
        ring(m, x0, x1, z0, z1, [(0, y0 + c), (c, y0)], tone, density=density, strip=strip)
        quad(m, [(x0 + c, y0, z0 + c), (x1 - c, y0, z0 + c), (x1 - c, y0, z1 - c), (x0 + c, y0, z1 - c)], tone, strip, (0, 0, 1) if z1 - z0 > x1 - x0 else (1, 0, 0), density)
    f = y0 + c
    if "l" in sides:
        quad(m, [(x0, y1, z0), (x0, f, z0), (x0, f, z1), (x0, y1, z1)], tone, strip, (0, 0, 1), density)
    if "r" in sides:
        quad(m, [(x1, f, z0), (x1, y1, z0), (x1, y1, z1), (x1, f, z1)], tone, strip, (0, 0, 1), density)
    if "t" in sides:
        quad(m, [(x0, f, z1), (x1, f, z1), (x1, y1, z1), (x0, y1, z1)], tone, strip, (1, 0, 0), density)
    if "d" in sides:
        quad(m, [(x0, y1, z0), (x1, y1, z0), (x1, f, z0), (x0, f, z0)], tone, strip, (1, 0, 0), density)


def panel(m, x0, x1, z0, z1, y, tone):
    """A raised field in its groove: bead, hollow, slope, flat field."""
    d = min(.075, (x1 - x0) * .24, (z1 - z0) * .24)
    ring(m, x0, x1, z0, z1, [(0, y), (.003, y - .004), (.010, y - .005), (.015, y + .002), (.020, y + .014), (.028, y + .015), (.032, y + .013), (d, y + .003), (d + .003, y - .001)], tone)
    e = d + .003
    quad(m, [(x0 + e, y - .001, z0 + e), (x1 - e, y - .001, z0 + e), (x1 - e, y - .001, z1 - e), (x0 + e, y - .001, z1 - e)], tone, "paint", (0, 0, 1))


def pane(m, x0, x1, z0, z1, y, tone, bars=(), rows=(), lean=.0):
    """Glass behind a small moulding, with glazing bars at the given parts of the width and height."""
    ring(m, x0, x1, z0, z1, [(0, y), (.004, y - .003), (.012, y + .004), (.014, y + .020)], tone)
    xs = [x0 + .014] + [x0 + (x1 - x0) * b for b in bars] + [x1 - .014]
    zs = [z0 + .014] + [z0 + (z1 - z0) * b for b in rows] + [z1 - .014]
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        for j, (c, d) in enumerate(zip(zs, zs[1:])):
            t = ((i * 5 + j * 3) % 7 - 3) * .0016                                   # no pane lies exactly like the next
            quad(m, [(a, y + .020 + t, c), (b, y + .020 - t, c), (b, y + .021 - t, d), (a, y + .021 + t, d)], PANE, "glass", (1, 0, 0))
    for x in xs[1:-1]:
        stile(m, zs[0], zs[-1], [(x - .011, y + .020), (x - .009, y + .004), (x - .004, y), (x + .004, y), (x + .009, y + .004), (x + .011, y + .020)], tone)
    for z in zs[1:-1]:
        rail(m, xs[0], xs[-1], [(y + .020, z - .011), (y + .003, z - .009), (y - .001, z - .004), (y - .001, z + .004), (y + .003, z + .009), (y + .020, z + .011)], tone, ends=False)


def framed(m, x0, x1, z0, z1, y, tone, fields, s=.095):
    """A leaf: stiles and rails flush, between them fields (x0, x1, z0, z1 as parts inside the stiles; kind)."""
    for a, b in ((x0, x0 + s), (x1 - s, x1)):
        quad(m, [(a, y, z0), (b, y, z0), (b, y, z1), (a, y, z1)], tone, "paint", (0, 0, 1))
    rows = sorted({(f[2], f[3]) for f in fields})
    edge = [z0] + [v for r in rows for v in r] + [z1]
    for a, b in zip(edge[::2], edge[1::2]):
        quad(m, [(x0 + s, y, a), (x1 - s, y, a), (x1 - s, y, b), (x0 + s, y, b)], tone, "paint", (1, 0, 0))
    for a, b in rows:
        line = sorted((f for f in fields if (f[2], f[3]) == (a, b)), key=lambda f: f[0])
        cut = [x0 + s] + [v for f in line for v in f[:2]] + [x1 - s]
        for c, d in zip(cut[::2], cut[1::2]):
            if d - c > 1e-4:
                quad(m, [(c, y, a), (d, y, a), (d, y, b), (c, y, b)], tone, "paint", (0, 0, 1))
    for f in fields:
        if f[4] == "panel":
            panel(m, *f[:4], y, tone)
        else:
            pane(m, *f[:4], y, tone, *f[5:])


def lever(m, x, z, y, side, metal=BRASS):
    """A plate with a lever and a keyhole."""
    box(m, x - .019, x + .019, y - .005, y, z - .13, z + .06, metal, "iron", .002, "flrtd", 70)
    round_bar(m, (x, y - .004, z), (x, y - .050, z), .009, metal)
    round_bar(m, (x, y - .046, z), (x + side * .105, y - .050, z - .006), .0085, metal)
    round_bar(m, (x, y - .0055, z - .085), (x, y - .0075, z - .085), .008, (.10, .08, .05))


def pull(m, x, z0, z1, y, metal=BRASS):
    """An upright handle with turned feet."""
    for z in (z0 + .03, z1 - .03):
        round_bar(m, (x, y, z), (x, y - .055, z), .008, metal)
    round_bar(m, (x, y - .055, z0), (x, y - .055, z1), .012, metal, 9)


@model("rdDoor", "Haustür", "Front door", "town", [[1.1, 2.4, .153], [1.1, 2.4, .17], [1.1, 2.4, .153]], axis="y", variants=3, tris=(300, 1900))
def door(m, v):
    """0: one leaf with raised panels, two panes and a light above. 1: two narrow leaves with a light above. 2: boards laid on as
    an arrow, with nails, and a small grille. Wants a tint."""
    easy(m, .32)
    W, H, back = 1.1, 2.4, (.0765, .085, .0765)[v]
    T = soil(.94, .02, reach=.16, dirt=.34)
    top = (2.03, 2.07, 2.05)[v]
    case, y = .055, -.018
    with m.part("case"):
        ring(m, -W / 2, W / 2, 0, H, [(0, back), (0, -.036), (.005, -.041), (.030, -.041), (.036, -.036), (.040, -.028), (.050, -.028), (case, -.022), (case, .02)], T, "rtl")
        rail(m, -W / 2 + case, W / 2 - case, [(.02, top + .006), (-.030, top + .008), (-.046, top + .014), (-.050, top + .024), (-.040, top + .036), (-.034, top + .052), (-.022, top + .060), (.02, top + .062)], T, ends=False)
    a = W / 2 - case - .003
    with m.part("light"):
        pane(m, -a, a, top + .060, H - case, -.012, T, {0: (.25, .5, .75), 1: (.5,), 2: (.333, .667)}[v])
    with m.part("leaf"):
        if v == 0:
            i = a - .1
            framed(m, -a, a, .012, top, y, T, [(-i, -.045, 1.20, 1.90, "glass", (), (.333, .667)), (.045, i, 1.20, 1.90, "glass", (), (.333, .667)), (-i, i, .93, 1.10, "panel"), (-i, -.045, .24, .83, "panel"), (.045, i, .24, .83, "panel")], .1)
            rail(m, -a + .02, a - .02, [(y, .02), (y - .010, .02), (y - .012, .03), (y - .012, .135), (y - .008, .145), (y, .150)], T)
            rail(m, -a + .05, a - .05, [(y, 1.125), (y - .022, 1.130), (y - .030, 1.142), (y - .026, 1.152), (y - .010, 1.162), (y, 1.170)], T)
        elif v == 1:
            for k in (-1, 1):
                x0, x1 = sorted((k * .003, k * a))
                s = .078
                framed(m, x0, x1, .012, top, y, T, [(x0 + s, x1 - s, 1.08, 1.93, "glass", (), (.28, .72)), (x0 + s, x1 - s, .78, .97, "panel"), (x0 + s, x1 - s, .20, .67, "panel")], s)
                rail(m, x0 + .006, x1 - .006, [(y, .02), (y - .009, .02), (y - .010, .03), (y - .010, .115), (y, .125)], T)
                for j in range(4):                                                  # a grille of cast iron before the glass
                    x = x0 + s + .03 + (x1 - x0 - 2 * s - .06) * j / 3
                    round_bar(m, (x, y - .002, 1.10), (x, y - .002, 1.91), .005, (.16, .16, .16), 5, caps=False)
                for z in (1.17, 1.84):
                    round_bar(m, (x0 + s + .012, y - .004, z), (x1 - s - .012, y - .004, z), .005, (.16, .16, .16), 5, caps=False)
            stile(m, .02, top - .004, [(-.021, y), (-.019, y - .012), (-.012, y - .018), (.012, y - .018), (.019, y - .012), (.021, y)], T, caps=True)   # the cover strip
        else:
            n, step = 15, top / 13.0
            quad(m, [(-a, y + .012, .01), (a, y + .012, .01), (a, y + .012, top), (-a, y + .012, top)], .35, "paint", (0, 0, 1))
            for k in (-1, 1):
                for j in range(-5, n):                                              # arrow boards, each with its own shade
                    lo, rise = j * step, .46
                    x0, x1 = .004, a - .002
                    f = lambda x, z: z + rise * (1 - (x - x0) / (x1 - x0))
                    g = .004
                    q = [(x0, f(x0, lo + g)), (x1, f(x1, lo + g)), (x1, f(x1, lo + step - g)), (x0, f(x0, lo + step - g))]
                    q = clip(q, .012, top - .002)
                    if len(q) < 3:
                        continue
                    t = T_shade(T, .90 + .14 * m.rng.random())
                    p = [(k * x, y - .002 * m.rng.random(), z) for x, z in q]
                    w = V2(p)
                    quad(m, p if w else p[::-1], t, "paint", (k * (x1 - x0), 0, -rise))
                    c = (k * (x0 + .05), f(x0 + .05, lo + step / 2)), (k * (x1 - .05), f(x1 - .05, lo + step / 2))
                    for x, z in c:
                        if .03 < z < top - .03:
                            stud(m, x, y - .002, z)
            box(m, -a, a, y - .012, y, .012, .15, T, c=.005, sides="ft")
            box(m, -.10, .10, y - .014, y + .0, 1.50, 1.76, T, c=.005, sides="flrtd")
            quad(m, [(-.072, y - .0145, 1.528), (.072, y - .0145, 1.528), (.072, y - .0145, 1.732), (-.072, y - .0145, 1.732)], (.012, .012, .014), "glass", (1, 0, 0))
            for j in (-1, 0, 1):
                round_bar(m, (j * .036, y - .020, 1.52), (j * .036, y - .020, 1.74), .006, (.14, .14, .14), 6, caps=False)
            round_bar(m, (-.085, y - .020, 1.63), (.085, y - .020, 1.63), .006, (.14, .14, .14), 6, caps=False)
    with m.part("handle"):
        if v == 1:
            pull(m, .060, .98, 1.26, y)
            round_bar(m, (.060, y, .92), (.060, y - .006, .92), .016, BRASS, 9)
        else:
            lever(m, a - .050, 1.04, y, -1, BRASS if v == 0 else (.17, .165, .16))
        if v == 0:                                                                  # the slot for letters
            box(m, -.14, .14, y - .006, y, .985, 1.045, BRASS, "iron", .002, "flrtd", 70)
            box(m, -.115, .115, y - .010, y - .005, 1.000, 1.032, (.50, .38, .18), "iron", .002, "flrtd", 70)


def V2(p):
    """Do these points run so that the face looks to the front?"""
    return sum((a[0] * b[2] - b[0] * a[2]) for a, b in zip(p, p[1:] + p[:1])) > 0


def T_shade(t, k):
    return lambda p: tuple(c * k for c in t(p))


def clip(q, low, high):
    for sign, lim in ((1, low), (-1, -high)):
        out = []
        for (xa, za), (xb, zb) in zip(q, q[1:] + q[:1]):
            a, b = sign * za - lim, sign * zb - lim
            if a >= 0:
                out.append((xa, za))
            if a * b < 0:
                s = a / (a - b)
                out.append((xa + (xb - xa) * s, za + (zb - za) * s))
        q = [p for i, p in enumerate(out) if all(abs(p[0] - o[0]) + abs(p[1] - o[1]) > 2e-3 for o in out[:i])]
    return q


def stud(m, x, y, z, r=.008):
    """A forged nail: a low pyramid with four faces."""
    t = (.16, .155, .15)
    c = [(x - r, y, z), (x, y, z - r), (x + r, y, z), (x, y, z + r)]
    for p, q in zip(c, c[1:] + c[:1]):
        quad(m, [p, q, (x, y - .006, z)], t, "iron", None, 70)


@model("rdDoorStone", "Türgewände", "Stone door surround", "town", [[1.46, 2.6, .174], [1.46, 2.6, .234]], axis="y", variants=2, tris=(60, 700))
def door_stone(m, v):
    """Sandstone jambs and lintel around a door, standing out from the plaster. 0: plain with a chamfer. 1: with ears, a keystone and
    a small cornice. Wants the tint of its stone."""
    easy(m, .4)
    W, H, back, open_, head = 1.46, 2.6, (.087, .117)[v], .545, 2.395
    front = -.075
    T = soil(.95, 0, reach=.22, dirt=.38)

    def stone(x0, x1, z0, z1, f=front, k=1.0):
        g = .0025
        box(m, x0, x1, f, back, z0 + g, z1 - g, lambda p: tuple(c * k for c in T(p)), "stone", .010, "flrtd", 90)
    with m.part("stone"):
        cuts = [0, .30, 1.02, 1.30, 2.02, head]
        for k in (-1, 1):
            for j, (a, b) in enumerate(zip(cuts, cuts[1:])):
                wide = .185 if j % 2 == 0 or v == 1 else .155
                x0, x1 = sorted((k * open_, k * (open_ + (wide if j else .185))))
                stone(x0, x1, a, b, front - (.012 if j == 0 else 0), .92 + .13 * m.rng.random())
        if v == 0:
            stone(-.73, .73, head, H, front - .002)
        else:
            stone(-.73, -.095, head, H - .05, front - .002, .97)
            stone(.095, .73, head, H - .05, front - .002, 1.03)
            stone(-.095, .095, head - .028, H - .05, front - .028, 1.0)
            rail(m, -.73, .73, [(back, H - .05), (front - .012, H - .05), (front - .020, H - .040), (front - .030, H - .032), (front - .040, H - .020), (front - .042, H - .010), (front - .034, H - .004), (back, H)], T, strip="stone", density=90)


@model("rdDoorStep", "Türstufe", "Door step", "town", [1.5, .15, .42], variants=2, tris=(20, 260))
def door_step(m, v):
    """A worn stone step before a door: hollow where everybody treads. 0 one block, 1 two blocks with a joint."""
    easy(m, .35)
    W, H, D = 1.5, .15, .42
    f, b, c, n = -D / 2, D / 2, .014, 10
    t = lambda p: (.96, .95, .93) if p.z > H - .03 else (.74, .72, .69)
    low = lambda x: H - .012 * math.exp(-(x / .30) ** 2)
    with m.part("stone"):
        for a, e in (((-W / 2, W / 2),) if v == 0 else ((-W / 2, .118), (.124, W / 2))):
            xs = [a + (e - a) * i / n for i in range(n + 1)]
            up = [(x, low(x)) for x in xs]
            quad(m, [(a, f, 0), (e, f, 0)] + [(x, f, h - c) for x, h in up[::-1]], t, "stone", (1, 0, 0), 90)
            for (x0, h0), (x1, h1) in zip(up, up[1:]):
                quad(m, [(x0, f, h0 - c), (x1, f, h1 - c), (x1, f + c, h1), (x0, f + c, h0)], t, "stone", (1, 0, 0), 90)
            quad(m, [(x, f + c, h) for x, h in up] + [(e, b, H), (a, b, H)], t, "stone", (1, 0, 0), 90)
            for x, k in ((a, -1), (e, 1)):
                q = [(x, b, 0), (x, f, 0), (x, f, low(x) - c), (x, f + c, low(x)), (x, b, H)]
                quad(m, q if k < 0 else q[::-1], .8, "stone", (0, 1, 0), 90)

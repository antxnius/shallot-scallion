# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Light pieces for houses of about 1850 to 1930: stone window surrounds, balcony, corner stones, tower roofs, dormers, garden fence.
What takes the colour of stone, paint or iron is white; slate is dark by itself."""

import math

from pieces.city import box, easy, quad
from toolkit.finish import model

SLATE = (.19, .2, .215)
CASE = [[1.36, 1.78, .14], [1.36, 2.02, .14], [1.44, 2.02, .28], [1.56, 2.24, .28]]


@model("gzCase", "Fenstergewände aus Stein", "Stone window surround", "town", CASE, variants=4, tris=(20, 150))
def case(m, v):
    """Around an opening 1 m wide and 1.5 m high that begins .12 above the foot. 0 plain, 1 flat arch, 2 straight hood, 3 pediment."""
    easy(m)
    W, H, D = CASE[v]
    f, b = (-.07, .07) if v < 2 else (-.03, .14)
    with m.part("jamb"):
        for s in (-1, 1):
            box(m, *sorted((s * .5, s * .63)), f, b, .12, 1.62, .97, "flr")
        box(m, -.68, .68, f - (.0 if v < 2 else .04), b, 0, .12, 1.0, "flrtd")
    with m.part("head"):
        if v == 0:
            box(m, -.63, .63, f, b, 1.62, 1.78, 1.0, "flrtd")
        elif v == 1:
            n = 7
            arc = [(-.68 + 1.36 * i / n, 1.80 + .22 * (1 - (2 * i / n - 1) ** 2)) for i in range(n + 1)]
            for i, ((x0, z0), (x1, z1)) in enumerate(zip(arc, arc[1:])):
                quad(m, [(x0 * .8, f, 1.62), (x1 * .8, f, 1.62), (x1, f, z1), (x0, f, z0)], (1.0, .86)[i % 2], along=(0, 0, 1))
                quad(m, [(x0, f, z0), (x1, f, z1), (x1, b, z1), (x0, b, z0)], .95)
            for s in (-1, 1):
                p = [(s * .544, f, 1.62), (s * .68, f, 1.80), (s * .68, b, 1.80), (s * .544, b, 1.62)]
                quad(m, p[::-1] if s > 0 else p, .9)
            box(m, -.544, .544, f, b, 1.62, 1.63, .8, "d")
        else:
            box(m, -.63, .63, f, b, 1.62, 1.86, .96, "flrd")
            box(m, -.72, .72, -.14, b, 1.86, 2.02 if v == 2 else 1.95, 1.0, "flrtd")
            if v == 3:
                quad(m, [(-.72, -.05, 1.95), (.72, -.05, 1.95), (0, -.05, 2.2)][:3], .8)
                for s in (-1, 1):
                    a, c = (s * .78, 1.95), (0, 2.24)
                    a2, c2 = (s * .60, 1.95), (0, 2.16)
                    q = [(a[0], -.14, a[1]), (a2[0], -.14, a2[1]), (c2[0], -.14, c2[1]), (c[0], -.14, c[1])]
                    quad(m, q[::-1] if s > 0 else q, 1.0, along=(s * -.78, 0, .29))
                    q = [(a[0], -.14, a[1]), (c[0], -.14, c[1]), (c[0], b, c[1]), (a[0], b, a[1])]
                    quad(m, q[::-1] if s > 0 else q, .97)


@model("gzBalcony", "Balkon mit Eisengitter", "Balcony with iron railing", "town", [2.2, 1.45, 1.0], variants=1, tris=(60, 300))
def balcony(m, v):
    """Stone slab on two brackets, iron bars. The wall is at the back."""
    easy(m)
    with m.part("slab"):
        box(m, -1.1, 1.1, -.5, .5, .34, .5, 1.0, "flrtd", "stone")
        for s in (-.75, .75):
            box(m, s - .09, s + .09, -.25, .5, .17, .34, .9, "flrd", "stone")
            box(m, s - .09, s + .09, .1, .5, 0, .17, .85, "flrd", "stone")
    ink = (.05, .055, .06)
    with m.part("rail"):
        for z in (.58, 1.41):
            box(m, -1.07, 1.07, -.47, -.43, z, z + .04, ink, "fbtd")
            for s in (-1, 1):
                box(m, *sorted((s * 1.07, s * 1.03)), -.428, .5, z, z + .04, ink, "lrtd")
        for i in range(13):
            x = -1.05 + 2.1 * i / 12
            box(m, x - .012, x + .012, -.462, -.438, .5, 1.41, ink, "flr")
        for s in (-1, 1):
            for i in range(5):
                y = -.3 + .17 * i
                box(m, s * 1.05 - .012, s * 1.05 + .012, y, y + .024, .5, 1.41, ink, "fl" if s < 0 else "fr")


@model("gzQuoin", "Eckquader, leicht", "Light corner stones", "town", [.56, 2, .56], axis="y", variants=1, tris=(40, 120))
def quoins(m, v):
    """Corner stones for the right front corner; turned by a quarter for the others. The corner of the wall is .05 inside the front and the right face."""
    easy(m)
    m.loose = ["*"]
    for i in range(6):
        a, b = (.54, .34) if i % 2 else (.34, .54)
        z = i / 3
        with m.part(f"q{i}"):
            box(m, .28 - a, .28, -.28, -.28 + b, z + .008, z + 1 / 3 - .008, (.97, 1.0, .9)[i % 3], "flrtdb")


def turned(m, rows, n, tone, strip="stone", foot=True):
    """A roof with n sides from a list of (radius, height)."""
    half = math.pi / n
    ring = lambda r, z: [(r * math.cos(2 * math.pi * i / n + half), r * math.sin(2 * math.pi * i / n + half), z) for i in range(n)]
    R = [ring(*q) for q in rows]
    for k, (lo, hi) in enumerate(zip(R, R[1:])):
        for i in range(n):
            j = (i + 1) % n
            quad(m, [lo[i], lo[j], hi[j], hi[i]], tuple(c * (1.0, .9, 1.08)[(k + i) % 3] for c in tone), strip)
    if foot:
        for i in range(n):
            quad(m, [(0, 0, rows[0][1]), R[0][(i + 1) % n], R[0][i]], tuple(c * .5 for c in tone), strip)


@model("gzSpire", "Turmdach", "Tower roof", "town", [[1, 1.6, 1]] * 4, axis="y", variants=4, tris=(60, 400))
def spire(m, v):
    """0 round cone with a flared foot, 1 the same with eight sides, 2 bell with lantern, eight sides, 3 low round cap."""
    easy(m)
    n = (16, 8, 8, 16)[v]
    k = .5 / math.cos(math.pi / n) if n == 8 else .5
    rows = [
        [(1, 0), (1, .03), (.80, .16), (.60, .45), (.34, .9), (.06, 1.38)],
        [(1, 0), (1, .03), (.80, .16), (.60, .45), (.34, .9), (.06, 1.38)],
        [(1, 0), (1, .04), (.90, .10), (.86, .32), (.70, .52), (.44, .64), (.34, .68), (.34, 1.02), (.47, 1.05), (.42, 1.17), (.22, 1.30), (.05, 1.38)],
        [(1, 0), (1, .05), (.86, .3), (.55, .75), (.06, 1.38)],
    ][v]
    with m.part("roof"):
        turned(m, [(r * k, z) for r, z in rows], n, SLATE)
    with m.part("tip"):
        turned(m, [(.022, 1.37), (.014, 1.44), (.034, 1.475), (.014, 1.51), (.004, 1.6)], 6, (.3, .32, .33), "paint", False)


@model("gzTip", "Dachspitze mit Kugel", "Roof tip with ball", "town", [.225, 1.3, .26], axis="y", variants=1, tris=(20, 90))
def tip(m, v):
    easy(m)
    with m.part("tip"):
        turned(m, [(.13, 0), (.05, .35), (.035, .62), (.12, .74), (.12, .84), (.03, .95), (.008, 1.3)], 6, (.34, .36, .37), "paint", False)


GAUBE = [[1.6, 1.9, 1.7], [1.5, 2.7, 1.5], [2.3, 1.35, 1.8]]


@model("gzDormer", "Gaube, leicht", "Light dormer", "town", GAUBE, axis="y", variants=3, tris=(12, 60))
def dormer(m, v):
    """Slate all over, the window is set in front. 0 gable, 1 pointed hood, 2 wide and low. Its back half is in the roof."""
    easy(m)
    W, H, D = GAUBE[v]
    w, d, e = W / 2 - .12, D / 2, (1.25, 1.35, 1.15)[v]
    dark, light = SLATE, tuple(c * 1.25 for c in SLATE)
    with m.part("body"):
        box(m, -w, w, -d + .12, d, 0, e, light, "flr", "stone")
    with m.part("roof"):
        o = W / 2
        if v == 0:
            quad(m, [(-w, -d + .12, e), (w, -d + .12, e), (0, -d + .12, H - .05)], light, "stone")
            for s in (-1, 1):
                p = [(s * o, -d, e - .08), (s * o, d, e - .08), (0, d, H), (0, -d, H)]
                quad(m, p if s > 0 else p[::-1], dark, "stone")
                p = [(s * o, -d, e - .08), (0, -d, H), (0, -d, H - .12), (s * (o - .1), -d, e - .08)]
                quad(m, p if s > 0 else p[::-1], (.5, .5, .48), "paint")
                p = [(s * o, -d, e - .08), (s * o, d, e - .08), (s * w, d, e - .08), (s * w, -d, e - .08)]
                quad(m, p[::-1] if s > 0 else p, tuple(c * .5 for c in dark), "stone")
        elif v == 1:
            q = [(-o, -d, e), (o, -d, e), (o, d, e), (-o, d, e)]
            r = [(x * .5, y * .5, e + .38) for x, y, _ in q]
            t = [(x * .02, y * .02, H - .3) for x, y, _ in q]
            for a, b in ((q, r), (r, t)):
                for i in range(4):
                    j = (i + 1) % 4
                    quad(m, [a[i], a[j], b[j], b[i]], dark, "stone")
            quad(m, q[::-1], tuple(c * .5 for c in dark), "stone")
            box(m, -.02, .02, -.02, .02, H - .32, H, (.4, .42, .42), "flrb")
        else:
            box(m, -o, o, -d, -d + .03, e - .02, e + .08, (.5, .5, .48), "flrd")
            quad(m, [(-o, -d, e + .08), (o, -d, e + .08), (o, d, H), (-o, d, H)], dark, "stone")
            for s in (-1, 1):
                p = [(s * w, -d + .1, e - .02), (s * w, d, e - .02), (s * w, d, H - .02), (s * w, -d + .1, e + .08)]
                quad(m, p if s > 0 else p[::-1], light, "stone")


@model("gzRailing", "Zaunfeld", "Fence panel", "town", [[2, .95, .043]] * 2, variants=2, tris=(40, 200))
def railing(m, v):
    """0 iron bars with points, 1 wooden pickets. Seen from both sides."""
    easy(m)
    n, r = ((15, .010), (12, .04))[v]
    with m.part("rails"):
        for z in (.10, .74):
            box(m, -1, 1, .0, .018, z, z + (.035, .07)[v], .9, "fbtd")
    with m.part("bars"):
        for i in range(n):
            x = -1 + 2 * (i + .5) / n
            y0, y1 = ((-.025, .0), (-.025, .0))[v]
            quad(m, [(x - r, y0, 0), (x + r, y0, 0), (x + r, y0, .88), (x - r, y0, .88)], 1.0, along=(0, 0, 1))
            quad(m, [(x - r, y0, .88), (x + r, y0, .88), (x, y0, .95)], 1.0, along=(0, 0, 1))
            quad(m, [(x + r, y1, 0), (x - r, y1, 0), (x - r, y1, .88), (x + r, y1, .88)], .9, along=(0, 0, 1))
            quad(m, [(x + r, y1, .88), (x - r, y1, .88), (x, y1, .95)], .9, along=(0, 0, 1))


@model("gzPier", "Zaunpfeiler aus Stein", "Stone fence pier", "town", [.56, 1.5, .56], axis="y", variants=1, tris=(20, 60))
def pier(m, v):
    easy(m)
    with m.part("pier"):
        box(m, -.23, .23, -.23, .23, 0, 1.3, .95, "flrb", "stone", along=(0, 0, 1))
        box(m, -.28, .28, -.28, .28, 1.28, 1.38, 1.0, "flrbd", "stone")
        q = [(-.28, -.28, 1.38), (.28, -.28, 1.38), (.28, .28, 1.38), (-.28, .28, 1.38)]
        for i in range(4):
            quad(m, [q[i], q[(i + 1) % 4], (0, 0, 1.5)], 1.0, "stone")

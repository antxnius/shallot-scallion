# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Plain tiles in their real size: 18 cm wide, 17 cm showing. One piece holds two by two of them, so that a roof
has no more copies than before. The upper course is shifted by half a tile; in the middle of a slope it reaches
over the neighbour, the pieces at the two gables end flush."""

from toolkit.finish import model
from toolkit.model import V

from pieces.roofs import pick, times

WIDE, SHOW, THICK, STEP, LAP = .18, .17, .018, .0170, .058
SPOTS = ((1792, 33), (1848, 30), (1664, 36), (1856, 3), (752, 3), (1858, 14), (1648, 6))
# Tone of every single tile: fired a little darker or lighter. The last two are rare: one tile put in later, one taken from another roof.
TONES = ((1.0, .95, .98, 1.03), (.96, 1.02, 1.01, .93), (1.05, .90, .97, 1.0), (.93, 1.0, 1.06, .97), (.98, 1.0, .88, 1.02), (1.0, .97, 1.27, .95), (.97, .66, 1.0, 1.02))
HUES = ((.94, .97, 1.0), (.96, .96, .97), (.92, .97, 1.02))
RISE = ((.021, .0035, .0030, .020), (.0225, .0045, .0030, .0215), (.020, .0030, .0050, .0225))


def tile(m, left, course, tone, n, x0=-1.0, x1=1.0, whole=False, sides=""):
    """One tile. x0, x1 from -1 to 1: only this part of its width, for the half ones at the gable."""
    half, foot = WIDE / 2, course * SHOW
    win, hue, rise = pick("clay", *SPOTS[n % len(SPOTS)], .2, 60), times(HUES[n % 3], tone), RISE[n % 3]
    lean = ((0, .001), (.0015, 0), (.0005, .002), (0, 0))[n % 4]
    base = .036 + STEP * course

    def at(t, z):
        out = base - .003 * t * t + (lean[0] * (1 - t) + lean[1] * (1 + t)) / 2 * (1 - z / SHOW)
        return V((left + half + half * t * (1 - .012), -out, foot + z))

    def put(points, tones, smooth=40, across=True):
        m.face(points, [win.uv(p.z - foot, p.x - left) if across else win.uv(.03 + p.y + .07, p.x - left) for p in points], tones, smooth)

    stops = [t for t in (-1, -.42, .42, 1) if x0 < t < x1]
    stops = [x0, *stops, x1]

    def cut(t):
        """Height of the round lower edge."""
        marks = (-1, -.42, .42, 1)
        for (a, b), (p, q) in zip(zip(marks, marks[1:]), zip(rise, rise[1:])):
            if t <= b:
                return p + (q - p) * (t - a) / (b - a)
        return rise[-1]

    dirt = [1 - .36 * abs(t) ** 4 for t in stops]
    edge = [at(t, cut(t)) for t in stops]
    mid = [at(t, SHOW - .032) for t in (x0, x1)]
    top = [at(t, SHOW + LAP) for t in (x0, x1)]
    low_, mid_, top_ = [times(hue, .93 * d) for d in dirt], [times(hue, dirt[0]), times(hue, dirt[-1])], [times(hue, .30)] * 2
    k = len(stops) // 2
    for j in range(len(edge) - 1):
        side = 0 if j < k - (len(stops) % 2 == 0) else 1
        put([edge[j], edge[j + 1], mid[side]], [low_[j], low_[j + 1], mid_[side]])
        if side and (j == 0 or j == k - (len(stops) % 2 == 0)):
            put([edge[j], mid[1], mid[0]], [low_[j], mid_[1], mid_[0]])
    put([mid[0], mid[1], top[1], top[0]], [*mid_, *top_], 0)
    deep = THICK if whole else THICK + .010
    low = [V((p.x, p.y + deep, p.z + .002)) for p in edge]
    for j in range(len(edge) - 1):
        put([low[j], low[j + 1], edge[j + 1], edge[j]], [.34] * 2 + [.64] * 2, 30, False)
    for s in sides:
        i = 0 if s == "l" else -1
        pts, t = [low[i], edge[i], top[i], V((top[i].x, top[i].y + THICK, top[i].z))], [.45, .68, .36, .32]
        m.face(pts if i == 0 else pts[::-1], [win.uv(p.z - foot, p.y + .08) for p in (pts if i == 0 else pts[::-1])], t if i == 0 else t[::-1])
    if whole:
        put([low[-1], low[0], V((top[0].x, top[0].y + THICK, top[0].z)), V((top[1].x, top[1].y + THICK, top[1].z))], .30, 0)


def start(m):
    m.ground = False
    m.shade = 0


@model("plainTiles", "Biberschwänze", "Plain tiles", "roof", [.45, .40, .049], variants=7, tris=(30, 60))
def plain_tiles(m, v):
    """Two by two for the middle of a slope. No sides, no underside: the lower edge reaches down into the tile below."""
    start(m)
    a, b, c, d = TONES[v]
    n = v * 4
    tile(m, -.225, 0, a, n)
    tile(m, -.045, 0, b, n + 1)
    tile(m, -.135, 1, c, n + 2)
    tile(m, .045, 1, d, n + 3)


@model("plainTilesLeft", "Biberschwänze, links", "Plain tiles, left edge", "roof", [.45, .40, .049], variants=2, tris=(40, 110))
def plain_tiles_left(m, v):
    start(m)
    a, b, c, d = TONES[v]
    tile(m, -.225, 0, a, v, whole=True, sides="l")
    tile(m, -.045, 0, b, v + 1)
    tile(m, -.315, 1, 1.0, v + 4, x0=0, whole=True, sides="l")
    tile(m, -.135, 1, c, v + 2)
    tile(m, .045, 1, d, v + 3)


@model("plainTilesRight", "Biberschwänze, rechts", "Plain tiles, right edge", "roof", [.36, .40, .049], variants=2, tris=(40, 110))
def plain_tiles_right(m, v):
    start(m)
    a, b, c, d = TONES[v]
    tile(m, -.18, 0, a, v + 2)
    tile(m, 0, 0, b, v + 3, whole=True, sides="r")
    tile(m, -.09, 1, c, v)
    tile(m, .09, 1, d, v + 1, x1=0, whole=True, sides="r")


@model("plainTilesBoth", "Biberschwänze, schmal", "Plain tiles, narrow strip", "roof", [.36, .40, .040], tris=(40, 130))
def plain_tiles_both(m, v):
    """A whole row of one piece: both ends flush."""
    start(m)
    a, b, c, d = TONES[0]
    tile(m, -.18, 0, a, 0, whole=True, sides="l")
    tile(m, 0, 0, b, 1, whole=True, sides="r")
    tile(m, -.27, 1, d, 2, x0=0, whole=True, sides="l")
    tile(m, -.09, 1, c, 3)
    tile(m, .09, 1, a, 4, x1=0, whole=True, sides="r")


@model("plainTilesStart", "Biberschwänze, Traufe", "Plain tiles, eaves course", "roof", [.36, .23, .023], tris=(20, 60))
def plain_tiles_start(m, v):
    """The short course under the first one, closed, because one looks at it from below."""
    start(m)
    tile(m, -.18, 0, .92, 2, whole=True, sides="l")
    tile(m, 0, 0, .96, 5, whole=True, sides="r")


# ---- slate ---------------------------------------------------------------------------------------
# Split stone: 6 to 8 mm thin, straight edges with small breaks, widths that differ. Same piece as the plain tiles (36 x 34 cm showing,
# four slates), so that one kit lays both; the kit tilts it less, because the courses are thinner.
SLATE, SLATE_STEP = .0075, .0080
CUTS = ((.012, -.016), (-.020, .010), (.004, .022), (-.010, -.020), (.018, .004))
GREYS = ((1.0, .90, .96, 1.07), (.92, 1.05, 1.0, .88), (1.08, .95, .90, 1.0), (.96, 1.0, 1.10, .93), (1.0, .86, 1.04, .98))


def slate(m, x0, x1, course, tone, n, whole=False, sides="", foot=None, show=SHOW):
    """One slate from x0 to x1."""
    foot = course * SHOW if foot is None else foot
    win = pick("concrete", 130 + (n * 397) % 1700, 8 + (n * 23) % 40, .22, 70)
    hue = times(((.84, .87, .92), (.80, .86, .93), (.88, .87, .87), (.83, .88, .90))[(n + n // 4) % 4], tone)
    base, r = .012 + SLATE_STEP * course, ((0, .003), (.004, .001), (.001, .005), (.003, 0), (.002, .002))[n % 5]
    lift = (0, .0012, .0004, .002)[n % 4]
    a, b = x0 + .0012, x1 - .0012

    def at(x, z):
        return V((x, -(base + lift * (1 - z / SHOW)), foot + z))

    def put(points, tones, smooth=0, across=True):
        m.face(points, [win.uv(p.z - foot + .01, p.x - x0 + .01) if across else win.uv(.03 + p.y + .07, p.x - x0 + .01) for p in points], tones, smooth)

    edge = [(a, r[0]), (b, r[1])]
    if n % 3 == 0 and x0 > -.17 and x1 - x0 > .1:
        edge = [(a, r[0] + .014), (a + .019, r[0]), (b, r[1])]                 # a corner broken off
    elif n % 7 == 4:
        edge = [(a, r[0]), (b - .026, r[1]), (b, r[1] + .012)]
    low = [at(*p) for p in edge]
    mid, top = [at(a, show - .03), at(b, show - .03)], [at(a, show + LAP), at(b, show + LAP)]
    k = [times(hue, .95)] * len(low)
    if len(low) == 3:
        put([low[0], low[1], mid[0]], [k[0], k[1], hue])
        put([low[1], low[2], mid[1], mid[0]], [k[1], k[2], hue, hue])
    else:
        put([low[0], low[1], mid[1], mid[0]], [k[0], k[1], hue, hue])
    put([mid[0], mid[1], top[1], top[0]], [hue, hue, times(hue, .34), times(hue, .34)])
    deep = SLATE if whole else SLATE + .008
    under = [V((p.x, p.y + deep, p.z + .001)) for p in low]
    for j in range(len(low) - 1):
        put([under[j], under[j + 1], low[j + 1], low[j]], [times(hue, .42)] * 2 + [times(hue, .78)] * 2, 0, False)
    for s in sides:
        i = 0 if s == "l" else -1
        pts, t = [under[i], low[i], top[i], V((top[i].x, top[i].y + SLATE, top[i].z))], [times(hue, q) for q in (.5, .75, .4, .35)]
        m.face(pts if i == 0 else pts[::-1], [win.uv(p.z - foot + .01, p.y + .08) for p in (pts if i == 0 else pts[::-1])], t if i == 0 else t[::-1])
    if whole:
        put([under[-1], under[0], V((top[0].x, top[0].y + SLATE, top[0].z)), V((top[1].x, top[1].y + SLATE, top[1].z))], times(hue, .32))


@model("slates", "Schiefer", "Slates", "roof", [.45, .40, .023], variants=5, tris=(20, 50))
def slates(m, v):
    start(m)
    a, b, c, d = GREYS[v]
    p, q = CUTS[v]
    n = v * 4
    slate(m, -.225, -.045 + p, 0, a, n)
    slate(m, -.045 + p, .135, 0, b, n + 1)
    slate(m, -.135, .045 + q, 1, c, n + 2)
    slate(m, .045 + q, .225, 1, d, n + 3)


@model("slatesLeft", "Schiefer, links", "Slates, left edge", "roof", [.45, .40, .023], variants=2, tris=(30, 90))
def slates_left(m, v):
    start(m)
    a, b, c, d = GREYS[v]
    p, q = CUTS[v]
    slate(m, -.225, -.045 + p, 0, a, v + 5, whole=True, sides="l")
    slate(m, -.045 + p, .135, 0, b, v + 1)
    slate(m, -.225, -.135, 1, 1.0, v + 7, whole=True, sides="l")
    slate(m, -.135, .045 + q, 1, c, v + 2)
    slate(m, .045 + q, .225, 1, d, v + 3)


@model("slatesRight", "Schiefer, rechts", "Slates, right edge", "roof", [.36, .40, .023], variants=2, tris=(30, 90))
def slates_right(m, v):
    start(m)
    a, b, c, d = GREYS[v]
    p, q = CUTS[v]
    slate(m, -.18, p, 0, a, v + 2)
    slate(m, p, .18, 0, b, v + 8, whole=True, sides="r")
    slate(m, -.09, .09 + q * .4, 1, c, v)
    slate(m, .09 + q * .4, .18, 1, d, v + 10, whole=True, sides="r")


@model("slatesBoth", "Schiefer, schmal", "Slates, narrow strip", "roof", [.36, .40, .018], tris=(30, 110))
def slates_both(m, v):
    start(m)
    a, b, c, d = GREYS[0]
    slate(m, -.18, .01, 0, a, 5, whole=True, sides="l")
    slate(m, .01, .18, 0, b, 1, whole=True, sides="r")
    slate(m, -.18, -.09, 1, d, 7, whole=True, sides="l")
    slate(m, -.09, .085, 1, c, 2)
    slate(m, .085, .18, 1, a, 10, whole=True, sides="r")


@model("slatesStart", "Schiefer, Traufe", "Slates, eaves course", "roof", [.36, .23, .0085], tris=(16, 50))
def slates_start(m, v):
    start(m)
    slate(m, -.18, .004, 0, .9, 5, whole=True, sides="l")
    slate(m, .004, .18, 0, .95, 8, whole=True, sides="r")

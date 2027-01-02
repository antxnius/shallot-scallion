# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Roof covering, office front, concrete edges, railing, street lamp, kerb and road paint.

Parts that are laid by the hundred come out of the kits as ONE variant repeated, so nothing here
carries a mark the eye could find again. What makes them differ is the tint of every single piece."""

import math

from toolkit.craft import circle
from toolkit.finish import model
from toolkit.model import V, Window, rgb
from toolkit.layout import SCALE

# Metal has no grain, and the strips `iron` and `ironWorn` look like asphalt and stained wood when they
# cover a whole rail. Painted and galvanised metal is therefore laid on the calmest part of `plaster`
# (x 150 to 470, y 93 to 147 on the strip), coarse, and gets its colour from the tone.
STEEL = ("plaster", 30)
# Anthracite close to RAL 7016, a step lighter than the colour card: outdoors dust and sky lighten it.
ANTHRACITE = (.073, .083, .094)
ZINC = (.33, .375, .435)                # weathered titanium zinc
GALVANISED = (.25, .28, .335)
CONCRETE = (.600, .600, .615)           # turns the pale plaster grain into grey concrete
RIDGE = ((1856, 3), (752, 3), (1858, 14), (1648, 6))     # places without a spot on `clay`


# ---- small helpers -------------------------------------------------------------------------------

def times(tone, k):
    return tuple(min(1.0, c * k) for c in rgb(tone))


def pick(strip, x, y, room, density=80):
    """A place on the strip chosen by eye: calm, without a spot that would show on every copy."""
    return Window(strip, density * SCALE[strip], x, y, room)


def steel(m):
    """From here on everything laid on STEEL stays on the calm part of the strip."""
    plain = m.window

    def window(strip, density, room, row=None):
        w = plain(strip, density, room, row)
        if (strip, density) == STEEL:
            w.x, w.y = 160 + m.rng.randrange(60), min(93 + m.rng.randrange(8), w.height - room * w.density)
        return w

    m.window = window


def patch(m, grid, win, tone, smooth=0, across=False):
    """A skin over rows of points, rows from below, points from left to right seen from outside.
    The picture follows the surface. across: the strip runs from row to row instead."""
    grid = [[V(p) for p in row] for row in grid]
    mid = len(grid[0]) // 2
    up = [0]
    for a, b in zip(grid, grid[1:]):
        up.append(up[-1] + max((b[mid] - a[mid]).length, 1e-4))
    row = grid[len(grid) // 2]
    side = [0]
    for a, b in zip(row, row[1:]):
        side.append(side[-1] + (b - a).length)

    def uv(i, j):
        return win.uv(up[i], side[j]) if across else win.uv(side[j], up[i])

    for i in range(len(grid) - 1):
        for j in range(len(row) - 1):
            at = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            m.face([grid[a][b] for a, b in at], [uv(a, b) for a, b in at], [tone(a, b) for a, b in at], smooth)


def block(m, lo, hi, strip, density=80, tone=1.0, faces="fblrtd", inset=0.0):
    """A plain block. faces: front, back, left, right, top, down. inset: how much smaller the top is."""
    (x0, y0, z0), (x1, y1, z1), e = lo, hi, inset
    p = {(a, b, c): V(((x0, x1)[a] + (0, e * (1, -1)[a])[c], (y0, y1)[b] + (0, e * (1, -1)[b])[c], (z0, z1)[c])) for a in (0, 1) for b in (0, 1) for c in (0, 1)}
    sides = {"f": ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)), "b": ((1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1)),
             "l": ((0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)), "r": ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)),
             "t": ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)), "d": ((0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0))}
    for k in faces:
        pts = [p[c] for c in sides[k]]
        a, b = (pts[1] - pts[0]).length, (pts[3] - pts[0]).length
        t = tone[k] if isinstance(tone, dict) else tone
        along = pts[1] - pts[0] if a >= b else pts[3] - pts[0]
        m.flat(pts, m.window(strip, density, min(a, b) * 1.02), t, along=along)


def nut(m, at, r, h, tone, sides=6):
    """Head of a bolt, standing up."""
    x, y, z = at
    low, top = ([V((x + a, y + b, z + c)) for a, b in circle(sides, r)] for c in (0, h))
    m.loft([low, top], *STEEL, tone=tone)
    m.cap(top, *STEEL, tone=times(tone, 1.15))


# ---- roof ----------------------------------------------------------------------------------------

TILE_X = (-.125, -.067, .001, .065, .125)          # corners of the cut lower edge


def tile(m, v, whole):
    # Plain tile (Biberschwanz) pressed by hand: 14 to 18 mm thick, lower edge cut as a flat segment.
    # Real ones are 18 x 38 cm; the kit lays them 25 x 43 cm with 32 cm showing, thickness therefore
    # 20 mm, so that the edge keeps its weight. The tile hangs on the batten by its thicker upper end,
    # the lower end rests on the course below. All variants have the same size, because the kit draws them
    # by chance: 0 and 1 are calm, 2 has warped in the kiln.
    # A town has twenty thousand of them, so every triangle has to be seen: the cut edge in four strokes, its
    # thickness, the dome across and the shade below the next course. In the middle of a slope sides and
    # underside are never seen; there the lower edge reaches down into the tile below, so that no gap opens.
    m.ground = False
    m.shade = 0                         # the neighbours make the shade; it is painted in below
    h, wide = .43, .125
    laps, most = .322, .255             # from `laps` up the next course lies on the tile; brightest at `most`
    thick = .022 if whole else .044
    rise = ((.039, .0105, 0, .0100, .037), (.0415, .0110, 0, .0105, .040), (.036, .0112, .0012, .0070, .0425))[v]
    warp = ((.001, -.001), (.0008, -.0006), (.004, -.0035))[v]          # lower left, lower right
    win = pick("clay", *((1792, 33), (1848, 30), (1664, 36))[v], .26, 60)
    hue = (.94, .97, 1.0)               # takes the sweetness out of the red

    def at(x, z):
        """Upper side. Domed across by 4 mm. The upper end stands higher, so that the next course touches it:
        otherwise one looks through under the tiles from the street. Moulds are a little narrower at the top."""
        t = x / wide
        out = .044 + .006 * min(1, z / laps) - .004 * t * t + (warp[0] * (1 - t) + warp[1] * (1 + t)) / 2 * (1 - z / h)
        return V((x * (1 - .018 * z / h), -out, z))

    def put(points, tones, smooth=40, across=True):
        m.face(points, [win.uv(p.z, p.x + wide) if across else win.uv(.03 + p.y + .05, p.x + wide) for p in points], tones, smooth)

    dirt = [1 - .24 * abs(x / wide) ** 3 for x in TILE_X]       # sits in the joint between two tiles
    edge = [at(x, r) for x, r in zip(TILE_X, rise)]
    mid = [at(x, z) for x, z in ((-wide, most + .012), (.004, most - .008), (wide, most))]
    lap, top = ([at(x, z) for x in (-wide, wide)] for z in (laps, h))
    low_, mid_ = ([times(hue, k * d) for d in ds] for k, ds in ((.91, dirt), (1.0, (dirt[0], 1, dirt[-1]))))
    lap_ = times(hue, .42)
    for a, b, c in ((0, 1, "0"), (1, 2, "1"), (2, 3, "1"), (3, 4, "2")):
        put([edge[a], edge[b], mid[int(c)]], [low_[a], low_[b], mid_[int(c)]])
    put([edge[1], mid[1], mid[0]], [low_[1], mid_[1], mid_[0]])
    put([edge[3], mid[2], mid[1]], [low_[3], mid_[2], mid_[1]])
    put([mid[0], mid[1], lap[0]], [mid_[0], mid_[1], lap_])
    put([mid[1], mid[2], lap[1]], [mid_[1], mid_[2], lap_])
    put([mid[1], lap[1], lap[0]], [mid_[1], lap_, lap_])
    put([lap[0], lap[1], top[1], top[0]], [lap_, lap_, times(hue, .34), times(hue, .34)], 0)
    # the thick lower edge, seen from everywhere below: it looks down and the wet keeps it dark
    low = [V((p.x, p.y + thick if whole else 0, p.z + .002)) for p in edge]
    for j in range(4):
        put([low[j], low[j + 1], edge[j + 1], edge[j]], [.46 if whole else .13] * 2 + [.62] * 2, 30, False)     # the part that dips into the tile below is as dark as its shade
    if not whole:
        return
    back = [V((p.x, 0, h)) for p in top]
    for j, (b, f, d, e) in enumerate(((low[0], edge[0], top[0], back[0]), (low[4], edge[4], top[1], back[1]))):   # the sides grow thicker towards the batten
        pts, t = [b, f, d, e], [.50, .70, .36, .32]
        m.face(pts[::-1] if j else pts, [win.uv(p.z, p.y + .06) for p in (pts[::-1] if j else pts)], t[::-1] if j else t)
    for ring in ([low[4], low[0], back[0], back[1]], [low[3], low[1], low[0], low[4]], [low[2], low[1], low[3]]):
        put(ring, .30, 0)


@model("roofTile", "Dachziegel", "Roof tile", "roof", [.25, .43, .05], variants=6, tris=(16, 64))
def roof_tile(m, v):
    """0 to 2 are whole tiles. 3 to 5 are the same tiles without sides and underside, for the middle of a slope only: the
    first and the last ones of a row and the double course at the eaves must be whole (roofTileEnd)."""
    tile(m, v % 3, v < 3)


@model("roofTileEnd", "Dachziegel, Rand", "Roof tile for edges", "roof", [.25, .43, .05], tris=(16, 64))
def roof_tile_end(m, v):
    """Closed all around, for the eaves and the gables, where one sees sides and underside from the street."""
    tile(m, v, True)


@model("ridgeBoard", "Firstziegel", "Ridge tiles", "roof", [[1.6, .13, .3], [1.6, .19, .3]], variants=2, tris=(80, 260))
def ridge_tiles(m, v):
    # Four half-round ridge tiles, 40 cm showing (real: 38 to 42 cm), tapered: the wide end of every
    # tile grips over the narrow end of the one before. They lie in a bed of lime mortar that is
    # smoothed along both feet by trowel, uneven. All ends point the same way, away from the weather.
    m.ground = False
    m.shade = .7
    m.reach = .12
    high = (.130, .190)[v]
    foot, step, lap, thick = .020, .40, .045, .016
    count = 7
    for k in range(4):
        x0 = -.8 + k * step
        x1 = min(.8, x0 + step + lap)
        t = (.97, .90, 1.0, .93)[k]
        lift, lean = (0, -.004, -.001, -.005)[k], (.002, -.003, .003, -.002)[k]
        taper = (x1 - x0) / (step + lap)

        def arch(x, half, rise, dy=0.0):
            return [V((x, math.cos(a) * half + dy, foot + math.sin(a) * rise)) for a in (math.pi * j / (count - 1) for j in range(count))]

        rise = high - foot + lift
        wide, narrow = arch(x0, .140, rise, lean), arch(x1, .140 - .019 * taper, rise - .019 * taper, -lean)
        inner = arch(x0, .140 - thick - .006, rise - thick - .006, lean)      # closes the step to the tile below
        with m.part(f"tile.{k}"):
            # seen from the top: rings from right to left would look inwards, so the arches run back to front
            w = pick("clay", *RIDGE[k], .42, 60)
            skin = [[a[j] for a in (wide, narrow)] for j in range(count)]
            length = [0, x1 - x0]
            arc = [0]
            for a, b in zip(wide, wide[1:]):
                arc.append(arc[-1] + (b - a).length)
            for j in range(count - 1):
                at = [(j, 0), (j + 1, 0), (j + 1, 1), (j, 1)]
                shade = lambda a, b: t * (.80 if b else .98) * (.80 if a in (0, count - 1) else 1)
                m.face([skin[a][b] for a, b in at], [w.uv(length[b], arc[a] * .9) for a, b in at], [shade(a, b) for a, b in at], 50)
                pts = [inner[j], inner[j + 1], wide[j + 1], wide[j]]
                m.face(pts, [w.uv(p.y + .2, p.z) for p in pts], [.45 * t, .45 * t, .66 * t, .66 * t])
    with m.part("plug"):                                    # both ends are closed with mortar, against birds
        m.cap(arch(-.793, .130, high - foot - .010)[::-1], "plaster", 80, tone=(.54, .60, .64))
        m.cap(arch(.7992, .1195, high - foot - .0235, .002), "plaster", 80, tone=(.54, .60, .64))
    # mortar: a hump under the tiles, squeezed out along both feet
    xs = [-.788, -.66, -.50, -.34, -.15, .04, .21, .40, .60, .796]
    rings = []
    for x in xs:
        a, b = m.rng.uniform(-.010, .012), m.rng.uniform(-.010, .012)
        rings.append([V((x, y, z)) for y, z in ((.150, 0), (.1485 - a * .2, .014 + a * .8), (.130, .038 + a), (.07, .060), (-.07, .060), (-.130, .038 + b), (-.1485 + b * .2, .014 + b * .8), (-.150, 0))])
    with m.part("bed"):
        m.loft(rings, "plaster", 80, tone=lambda i, j: times((.72, .80, .86), (.55 if j in (0, 7) else .96) * (.86 + .16 * ((i * 7) % 5) / 4)), free=True, skip=(2, 3, 4, 7))
        # the underside: without it one looks through below the ridge from the street
        m.flat([rings[0][7], rings[0][0], rings[-1][0], rings[-1][7]], m.window("plaster", 64, .31), .42, along=(1, 0, 0))
        for ring in (rings[0][::-1], rings[-1]):
            m.cap(ring, "plaster", 80, tone=(.62, .60, .57))
    m.joint("*", "*")


# ---- office front --------------------------------------------------------------------------------

@model("facadePane", "Fensterband", "Office window", "wall", [2.4, 2.2, .1], variants=3, tris=(40, 220))
def facade_pane(m, v):
    # One bay of a 1970s office front: aluminium frame, a narrow sash to open at the left, one large
    # fixed pane. The columns cover 15 cm at both ends, so the outer frame starts there. Profile 55 mm
    # (usual: 50 to 60), glass 45 mm behind the front of the frame. All bays are built alike; they
    # differ only in what the people behind did with the blinds.
    steel(m)
    m.ground = False
    m.shade = .55
    m.reach = .12
    front, glass, back = -.100, -.055, 0.0
    bottom, top = .065, 2.145                           # clear opening of the frame
    left, right = -.995, .995
    bar = -.395                                          # middle of the post between sash and large pane
    frame = ANTHRACITE
    in_, side_in = times(frame, .72), times(frame, .85)
    with m.part("frame"):
        w = m.window(*STEEL, .2)

        def face(x0, x1, z0, z1, y=front, tone=frame):
            m.flat([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], w, tone, along=(1, 0, 0) if x1 - x0 > z1 - z0 else (0, 0, 1))

        def reveal(x0, x1, z0, z1, y=front, deep=glass):
            for a, b, t in (((x0, z0), (x1, z0), times(frame, 1.15)), ((x1, z0), (x1, z1), side_in), ((x1, z1), (x0, z1), in_), ((x0, z1), (x0, z0), side_in)):
                pts = [(a[0], y, a[1]), (b[0], y, b[1]), (b[0], deep, b[1]), (a[0], deep, a[1])]
                m.flat(pts, w, t, along=(b[0] - a[0], 0, b[1] - a[1]))

        face(-1.2, left, 0, 2.2)
        face(right, 1.2, 0, 2.2)
        face(left, right, 0, bottom, tone=times(frame, 1.06))
        face(left, right, top, 2.2, tone=times(frame, .94))
        face(bar - .028, bar + .028, bottom, top)
        reveal(bar + .028, right, bottom, top)
        # the sash stands 8 mm back in its frame and has a profile of its own
        s0, s1, a = left, bar - .028, .042
        reveal(s0, s1, bottom, top, deep=front + .008)
        y = front + .008
        lighter = times(frame, 1.10)
        face(s0, s0 + a, bottom, top, y, lighter)
        face(s1 - a, s1, bottom, top, y, lighter)
        face(s0 + a, s1 - a, bottom, bottom + a, y, lighter)
        face(s0 + a, s1 - a, top - a, top, y, lighter)
        reveal(s0 + a, s1 - a, bottom + a, top - a, y)
        m.flat([(1.2, back, 0), (-1.2, back, 0), (-1.2, back, 2.2), (1.2, back, 2.2)], pick("plaster", 160, 93, 2.2, 7), times(frame, .8), along=(1, 0, 0))
    panes = ((s0 + a, s1 - a, bottom + a, top - a), (bar + .028, right, bottom, top))
    # blinds: how far down, seen from the top, per pane. 0 = up, only the packet shows
    drop = ((.0, .0), (.0, .46), (1.0, .17))[v]
    cloth = (.255, .262, .275)                            # pale grey slats behind tinted glass
    for k, (x0, x1, z0, z1) in enumerate(panes):
        with m.part(f"pane.{k}"):
            # the glass mirrors the sky above and the street below; the ceiling behind it shows as a
            # slightly paler strip at the top
            strip = Window("glass", 11, (200, 900)[k], 0, 3)
            tilt = (.93, 1.0)[k]

            def sky(x, z):
                t = (z - bottom) / (top - bottom)
                u = (x - x0) / (x1 - x0)
                return times((1, 1, 1), tilt * (.58 + .30 * t + .07 * u))

            stop = z1 - (z1 - z0) * drop[k]
            packet = .035
            if drop[k] < 1:
                zs = [z0, z0 + (stop - z0) * .45, stop - (packet if drop[k] else 0)]
                wall = x0 + (x1 - x0) * (.0, .0, .30)[v] if k else x0
                cols = [x0, wall, x1] if wall > x0 else [x0, (x0 + x1) / 2, x1]
                for i in range(2):
                    for j in range(2):
                        p = [(cols[j], glass, zs[i]), (cols[j + 1], glass, zs[i]), (cols[j + 1], glass, zs[i + 1]), (cols[j], glass, zs[i + 1])]
                        m.face(p, [strip.uv(q[0] + 2, 2.6 - q[2]) for q in p], [times(sky(q[0], q[2]), .84 if wall > x0 and j == 0 else 1) for q in p])
            if drop[k]:
                # slats 8 cm wide, closed; drawn by alternating tone, no single line to find again
                n = max(2, round((z1 - stop) / .16))
                shade = pick("plaster", 170, 100, .3, 8)
                for i in range(n):
                    a0, a1 = z1 - (z1 - stop) * i / n, z1 - (z1 - stop) * (i + 1) / n
                    hang = .78 + .22 * min(1, (i + .5) / max(1, n * .25))           # the lintel shades the top
                    p = [(x0, glass, a1), (x1, glass, a1), (x1, glass, a0), (x0, glass, a0)]
                    m.face(p, [shade.uv(q[0] + 2, (q[2] - a1)) for q in p], [times(cloth, hang * f) for f in (.80, .83, 1.0, .97)])
                if drop[k] < 1:
                    p = [(x0, glass, stop - packet), (x1, glass, stop - packet), (x1, glass, stop), (x0, glass, stop)]
                    m.face(p, [shade.uv(q[0] + 2, q[2] - stop + packet) for q in p], times(cloth, .48))
    m.joint("pane.*", "frame")


@model("facadeSpandrel", "Brüstungsplatte", "Parapet panel", "wall", [2.4, .8, .25], tris=(60, 260))
def facade_spandrel(m, v):
    # Precast concrete panel hung between two columns. 2 cm of air left and right (usual 15 to 20 mm,
    # so that panels can move in the heat), a drip groove under the lower edge, and a folded metal sill
    # on top that slopes outwards and throws the rain clear of the face. Water still runs off at both
    # ends of the sill: there, and only there, the face is a little darker.
    m.ground = False
    m.shade = .8
    m.reach = .10
    half, face, deep = 1.030, -.224, -.180
    top = .772
    xs = [-half, -.975, -.90, -.72, .72, .90, .975, half]
    zs = [.020, .085, .30, .655, .735, top]

    def tone(i, j):
        fall = (.10, .25, .55, .95, 1, 1)[i]
        streak = (.10, .17, .05, 0, 0, .04, .15, .11)[j] * fall
        return (.86, .955, 1, 1, .93, .70)[i] * (1 - streak)

    with m.part("panel"):
        win = pick("plaster", 480, 0, .78, 64)           # the calmest stretch of the strip
        patch(m, [[V((x, face, z)) for x in xs] for z in zs], win, tone)
        w = m.window("plaster", 64, .25)
        for s in (-1, 1):
            p = [V((s * half, y, z)) for y, z in ((face + .016, 0), (deep, 0), (deep, top), (face, top), (face, .020))]
            p = p if s > 0 else [p[i] for i in (1, 0, 4, 3, 2)]
            quads = ((0, 1, 2, 3), (0, 3, 4)) if s > 0 else ((0, 1, 2), (0, 2, 3, 4))
            for q in quads:
                m.flat([p[i] for i in q], w, .62, along=(0, 0, 1))
        # underside with the groove that stops the drops
        under = [(face, .020), (face + .016, 0), (face + .040, 0), (face + .040, .012), (face + .052, .012), (face + .052, 0), (0, 0)]
        for (y0, z0), (y1, z1), t in zip(under, under[1:], (.74, .58, .25, .25, .25, .50)):
            m.flat([(-half, y1, z1), (half, y1, z1), (half, y0, z0), (-half, y0, z0)], w, t, along=(1, 0, 0))
    with m.part("joint"):                                       # behind the gap, and the wall behind all
        for s in (-1, 1):
            a, b = sorted((s * half, s * 1.2))
            m.flat([(a, deep, 0), (b, deep, 0), (b, deep, .79), (a, deep, .79)], w, .34, along=(0, 0, 1))
            m.flat([(a, 0, 0), (b, 0, 0), (b, deep, 0), (a, deep, 0)], w, .40, along=(0, 1, 0))
            e = [(s * 1.2, deep, 0), (s * 1.2, 0, 0), (s * 1.2, 0, .79), (s * 1.2, deep, .79)]
            m.flat(e if s > 0 else e[::-1], w, .6, along=(0, 0, 1))
        m.flat([(1.2, 0, 0), (-1.2, 0, 0), (-1.2, 0, .8), (1.2, 0, .8)], pick("plaster", 240, 0, .8, 62), .8, along=(1, 0, 0))
    with m.part("sill"):
        metal = pick("plaster", 170, 96, .5, 30)
        shape = [(0, .800, .48), (-.118, .800, .52), (-.246, .787, .62), (-.250, .783, .72), (-.250, .757, .56), (-.240, .755, .30), (face + .004, .762, .22)]
        for (y0, z0, t0), (y1, z1, t1) in zip(shape, shape[1:]):
            m.flat([(-1.2, y1, z1), (1.2, y1, z1), (1.2, y0, z0), (-1.2, y0, z0)], metal, [times((.96, .98, 1), t) for t in (t1, t1, t0, t0)], along=(1, 0, 0))
    m.joint("sill", "*")
    m.joint("joint", "panel")


@model("facadePier", "Fassadenstütze", "Facade column", "wall", [.3, 3, .35], axis="y", tris=(50, 200))
def facade_pier(m, v):
    # Precast column, one piece per storey, set on the lower one with an 18 mm joint. Edges broken
    # 12 mm by the strip in the mould. Rain washes the face, dirt stays in and just below the joint.
    m.ground = False
    m.shade = .6
    m.reach = .15
    c = .012

    def ring(z, e=0.0):
        x, y = .15 - e, -.35 + e
        return [V(p + (z,)) for p in ((-x + c, y), (x - c, y), (x, y + c), (x, -e), (-x, -e), (-x, y + c))]

    rings = [ring(0, .020), ring(.018, .020), ring(.018, .006), ring(.030), ring(.30), ring(2.62), ring(2.988), ring(3.0, .006)]
    tones = (.30, .30, .70, .90, .98, 1.0, .88, .70)
    wash = (1, 1, .97, .90, .90, .97)
    m.loft(rings, "plaster", 64, tone=lambda i, j: tones[i] * wash[j], free=True)
    m.cap(rings[-1], "plaster", 64, tone=.5)
    m.cap(rings[0][::-1], "plaster", 64, tone=.4)


# ---- concrete ------------------------------------------------------------------------------------

@model("concreteBeam", "Betonrand", "Concrete edge", "wall", [2, .4, .3], tris=(60, 320))
def concrete_beam(m, v):
    # Edge of a slab or low parapet. A folded zinc cover lies on top, falls to both sides and ends in a
    # drip edge 18 mm in front of the concrete. The covers of two pieces meet under a 60 mm strip, half
    # of it on each piece. Water finds its way through that joint first, so the marks hang below it.
    steel(m)
    m.shade = .7
    m.reach = .12
    m.ground = False
    body, lip, lower, top = .132, .142, .346, .400
    cover = [(.150, .341), (.1425, .352), (lip, .3935), (0, top), (-lip, .3935), (-.1425, .352), (-.150, .341)]
    with m.part("cover"):
        rings = [[V((x, y, z)) for y, z in cover] for x in (-.971, .971)]
        m.loft(rings, *STEEL, tone=lambda i, j: times(ZINC, (.66, .82, .96, 1, .96, .82, .66)[j]), free=True)
        for r in (rings[0][::-1], rings[1]):
            m.cap(r, *STEEL, tone=times(ZINC, .6))
    for s in (-1, 1):
        with m.part(f"strip.{s}"):
            big = [(y * 1.014, z + (.0022 if z > .36 else -.0006)) for y, z in cover]
            a, b = sorted((s * 1.0, s * .970))
            rings = [[V((x, y, z)) for y, z in big] for x in (a, b)]
            m.loft(rings, *STEEL, tone=lambda i, j: times(ZINC, (.66, .80, .92, .96, .92, .80, .66)[j]), free=True)
            for ring in (rings[0][::-1], rings[1]):
                m.cap(ring, *STEEL, tone=times(ZINC, .55))
    xs = [-1, -.965, -.90, -.80, -.58, .58, .80, .90, .965, 1]
    zs = [.016, .12, .27, .325, lower]

    def tone(i, j):
        fall = (.15, .45, .95, 1, 1)[i]
        mark = (.36, .28, .08, .14, 0, 0, .10, .17, .24, .36)[j] * fall
        return (.82, .97, 1, .90, .62)[i] * (1 - mark)

    warm = CONCRETE
    with m.part("body"):
        for s, x, y in ((1, 152, 93), (-1, 152, 93)):
            win = pick("plaster", x, y, .34, 50)
            patch(m, [[V((s * q, -s * body, z)) for q in xs] for z in zs], win, lambda i, j: times(warm, tone(i, j)))
        w = pick("plaster", 152, 93, .3, 50)
        under = [(-body, .016), (-body + .016, 0), (body - .016, 0), (body, .016)]
        for (y0, z0), (y1, z1), t in zip(under, under[1:], (.68, .52, .68)):
            m.flat([(-1, y1, z1), (1, y1, z1), (1, y0, z0), (-1, y0, z0)], w, t, along=(1, 0, 0))
        for s in (-1, 1):
            ring = [V((s, s * y, z)) for y, z in ((body - .016, 0), (body, .016), (body, lower), (-body, lower), (-body, .016), (-body + .016, 0))]
            m.cap(ring, "concrete", 80, tone=.75)
    m.joint("*", "*")


@model("concretePost", "Betonstütze", "Concrete column", "wall", [.35, 3, .35], axis="y", tris=(60, 260))
def concrete_post(m, v):
    # Cast in place. Edges broken 15 mm by a strip in the formwork. 4 cm below the slab lies the joint
    # where the pouring stopped; the head above it is a shade lighter. At the foot rain splashes up
    # and the edges have been knocked off a little, at each corner at another height.
    m.shade = .5
    m.grime = (.42, (.70, .68, .63))
    c, h = .015, .175
    knock = [(.0, .0, .010, .0), (.004, .012, .0, .006), (.0, .003, .0, .004), (0, 0, 0, 0)]

    def ring(z, e=0.0, k=(0, 0, 0, 0)):
        a = h - e
        out = []
        for i, (x, y) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
            b = c + k[i]
            p, q = V((x * (a - b), y * a, z)), V((x * a, y * (a - b), z))
            out += [p, q] if i % 2 == 0 else [q, p]
        return out

    rings = [ring(0), ring(.10, 0, knock[0]), ring(.22, .0008, knock[1]), ring(.48, .0015, knock[2]), ring(1.7, .0025), ring(2.948, .002), ring(2.955, .007), ring(2.962, .0005), ring(3.0, .0005)]
    tones = (.86, .95, .97, .99, 1, .94, .55, .97, .78)
    m.loft(rings, "plaster", 64, tone=lambda i, j: times(CONCRETE, tones[i] * (1 if j % 2 else .97)), free=True)
    m.cap(rings[-1], "plaster", 64, tone=times(CONCRETE, .7))


# ---- steel ---------------------------------------------------------------------------------------

@model("steelPost", "Geländerpfosten", "Railing post", "metal", [.07, 1, .07], axis="y", tris=(30, 140))
def steel_post(m, v):
    # Square tube 42 mm on a welded foot plate, two bolts across the corner. The top is closed by the
    # handrail that is welded on.
    steel(m)
    m.shade = .6
    m.reach = .15
    m.grime = (.10, (.80, .78, .74))
    with m.part("plate"):
        block(m, (-.035, -.035, 0), (.035, .035, .010), *STEEL, {"t": times(ANTHRACITE, 1.1), **{k: times(ANTHRACITE, .9) for k in "fblr"}}, "fblrt", .001)
    with m.part("tube"):
        a, c = .021, .004

        def ring(z, e=0.0):
            return [V((x, y, z)) for x, y in ((a + e - c, -a - e), (a + e, -a - e + c), (a + e, a + e - c), (a + e - c, a + e), (-a - e + c, a + e), (-a - e, a + e - c), (-a - e, -a - e + c), (-a - e + c, -a - e))]

        rings = [ring(.010, .006), ring(.016), ring(1.0)]           # the first ring is the weld
        m.loft(rings, *STEEL, tone=lambda i, j: times(ANTHRACITE, (.75, .95, 1.0)[i]))
        m.cap(rings[-1], *STEEL, tone=ANTHRACITE)
    for k, (x, y) in enumerate(((.0285, -.0285), (-.0285, .0285))):
        with m.part(f"bolt.{k}"):
            nut(m, (x, y, .0095), .0050, .0055, times(ANTHRACITE, 1.35), 6)
    m.joint("tube", "plate")
    m.joint("bolt.*", "*")


@model("steelRail", "Handlauf", "Handrail", "metal", [2, .07, .09], tris=(40, 160))
def steel_rail(m, v):
    # Flat handrail 90 x 45 mm with a rounded back, on a flat bar 44 x 22 mm to which posts and bars
    # are welded. Where hands slide the paint is polished thin: on top and over the front edge.
    steel(m)
    m.ground = False
    m.shade = .5
    m.reach = .06
    outline = [(-.022, 0), (.022, 0), (.022, .024), (.037, .025), (.045, .035), (.045, .050), (.036, .063), (.016, .0695), (-.016, .0695), (-.036, .063), (-.045, .050), (-.045, .035), (-.037, .025), (-.022, .024)]
    worn = (.70, .70, .55, .62, .85, 1.05, 1.55, 2.15, 2.15, 1.60, 1.08, .85, .62, .55)
    use = (1.0, 1.06, .97, 1.0)
    rings = [[V((x, y, z)) for y, z in outline] for x in (-1, -.35, .40, 1)]
    m.loft(rings, *STEEL, tone=lambda i, j: times(ANTHRACITE, worn[j] * use[i]), smooth=45)
    for x, flip in ((-1, True), (1, False)):
        w = m.window(*STEEL, .1)
        ring = [V((x, y, z)) for y, z in outline]
        for idx in ((0, 1, 2, 13), (3, 4, 11, 12), (4, 5, 10, 11), (5, 6, 9, 10), (6, 7, 8, 9)):
            pts = [ring[i] for i in idx]
            m.flat(pts[::-1] if flip else pts, w, times(ANTHRACITE, .8), along=(0, 1, 0))


@model("steelBar", "Geländerstab", "Railing bar", "metal", [.03, .8, .03], axis="y", tris=(8, 16))
def steel_bar(m, v):
    # Round bar, welded to the underside of the handrail; the lower end is ground flat.
    steel(m)
    m.ground = False
    m.shade = 0
    rings = [[V((x, y, z)) for x, y in circle(6, .0161)] for z in (0, .8)]
    m.loft(rings, *STEEL, tone=lambda i, j: times(ANTHRACITE, (.82, 1.0)[i]), smooth=65)
    m.cap(rings[0][::-1], *STEEL, tone=times(ANTHRACITE, .5))


@model("lampPole", "Lampenmast", "Lamp pole", "metal", [.12, 3.2, .12], axis="y", tris=(60, 300))
def lamp_pole(m, v):
    # Eight-sided tapered steel mast, 104 mm at the foot and 60 mm at the top (usual taper: 13 mm per
    # metre). Foot plate on four bolts; the small door in the front face gives access to the fuse, its
    # lower edge 35 cm above the ground, held by one screw.
    steel(m)
    m.shade = .6
    m.reach = .15
    m.grime = (.35, (.78, .76, .72))
    with m.part("plate"):
        block(m, (-.06, -.06, 0), (.06, .06, .014), *STEEL, {"t": times(ANTHRACITE, 1.1), **{k: times(ANTHRACITE, .9) for k in "fblr"}}, "fblrt", .0015)
    r0, r1 = .0555, .0325
    at = lambda z: r0 + (r1 - r0) * z / 3.2
    tone = (.72, .96, 1.0, 1.0, .96)
    with m.part("mast"):
        rings = [[V((x, y, z)) for x, y in circle(8, r)] for z, r in ((.013, r0 + .005), (.022, r0), (.9, at(.9)), (2.2, at(2.2)), (3.2, r1))]
        m.loft(rings, *STEEL, tone=lambda i, j: times(ANTHRACITE, tone[i]), free=True)
        m.cap(rings[-1], *STEEL, tone=ANTHRACITE)
    flat = math.cos(math.pi / 8)
    for name, half, z0, z1, proud, t in (("gap", .0178, .345, .655, .0006, .35), ("door", .0152, .350, .650, .0026, 1.06)):
        with m.part(name):
            y0, y1 = -at(z0) * flat - proud, -at(z1) * flat - proud
            lo, hi = [V((-half, y0, z0)), V((half, y0, z0))], [V((half, y1, z1)), V((-half, y1, z1))]
            pts = lo + hi
            w = m.window(*STEEL, .06)
            m.flat(pts, w, times(ANTHRACITE, t), along=(0, 0, 1))
            inside = [p + V((0, .004, 0)) for p in pts]
            for i in range(4):
                k = (i + 1) % 4
                m.flat([inside[i], inside[k], pts[k], pts[i]], w, times(ANTHRACITE, t * .8))
    with m.part("screw"):
        z = .622
        y = -at(z) * flat - .0026
        ring = [V((a, y - .0022, z + b)) for a, b in circle(5, .0042)]
        foot = [p + V((0, .004, 0)) for p in ring]
        m.loft([foot, ring], *STEEL, tone=times(ANTHRACITE, 1.3))
        m.cap(ring, *STEEL, tone=times(ANTHRACITE, 1.6))
    for k, (x, y) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
        with m.part(f"nut.{k}"):
            nut(m, (x * .0495, y * .0495, .0135), .0072, .010, times(ANTHRACITE, 1.25), 6)
    m.joint("*", "*")


@model("lampHead", "Laterne", "Lantern", "metal", [.3, .45, .3], axis="y", tris=(80, 320))
def lamp_head(m, v):
    # Plain four-sided lantern: a socket slipped over the mast, a base tray, four panes of frosted
    # glass leaning outwards in angle bars, and a folded sheet roof with a vent cap. Panes this shape
    # stay clean because the roof stands 3 cm over them.
    steel(m)
    m.ground = False
    m.shade = .35
    m.reach = .15
    low, high, z0, z1 = .086, .112, .066, .335
    with m.part("socket"):
        rings = [[V((x, y, z)) for x, y in circle(8, r)] for z, r in ((0, .040), (.040, .040), (.054, .060))]
        m.loft(rings, *STEEL, tone=lambda i, j: times(ANTHRACITE, (.8, 1, .8)[i]), free=True)
        m.cap(rings[0][::-1], *STEEL, tone=times(ANTHRACITE, .5))
    with m.part("tray"):
        block(m, (-.097, -.097, .053), (.097, .097, z0), *STEEL, {"t": ANTHRACITE, "d": times(ANTHRACITE, .6), **{k: times(ANTHRACITE, 1.05) for k in "fblr"}}, "fblrtd", -.002)
    at = lambda z: low + (high - low) * (z - z0) / (z1 - z0)
    rim = .013
    for k in range(4):
        with m.at(turn=90 * k):
            with m.part(f"pane.{k}"):
                # a lit room's worth of milk glass: paler in the middle, dust gathers at the lower rim
                w = pick("plaster", 170 + 40 * k, 96, .24, 25)
                zs = (z0 - .002, z0 + .045, .20, z1 + .003)
                grid = [[V((s * (at(z) - .004), -at(z) + .006, z)) for s in (-1, 1)] for z in zs]
                patch(m, grid, w, lambda i, j: times((1, .985, .93), (.74, .90, 1.0, .88)[i]))
            with m.part(f"bar.{k}"):
                w = m.window(*STEEL, .05)
                a, b = at(z0), at(z1)
                # one angle bar at the left corner: a face to the front, a face to the side
                m.flat([(-a, -a, z0), (-a + rim, -a, z0), (-b + rim, -b, z1), (-b, -b, z1)], w, times(ANTHRACITE, 1.05), along=(0, 0, 1))
                m.flat([(-a, -a + rim, z0), (-a, -a, z0), (-b, -b, z1), (-b, -b + rim, z1)], w, times(ANTHRACITE, .95), along=(0, 0, 1))
                m.flat([(-a + rim, -a, z0), (-a + rim, -a + .007, z0), (-b + rim, -b + .007, z1), (-b + rim, -b, z1)], w, times(ANTHRACITE, .6), along=(0, 0, 1))
                m.flat([(-a + .007, -a + rim, z0), (-a, -a + rim, z0), (-b, -b + rim, z1), (-b + .007, -b + rim, z1)], w, times(ANTHRACITE, .6), along=(0, 0, 1))
    with m.part("roof"):
        square = lambda s, z: [V((x * s, y * s, z)) for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
        rings = [square(s, z) for s, z in ((.104, z1 - .002), (.150, z1 - .004), (.150, z1 + .010), (.060, .402), (.034, .408))]
        m.loft(rings, *STEEL, tone=lambda i, j: times(ANTHRACITE, (.45, .7, 1.1, 1.15, .7)[i]), free=True)
        m.cap(rings[0][::-1], *STEEL, tone=times(ANTHRACITE, .5))
        m.cap(rings[-1], *STEEL, tone=times(ANTHRACITE, .7))
    with m.part("vent"):
        rings = [[V((x, y, z)) for x, y in circle(8, r)] for z, r in ((.405, .030), (.425, .030), (.426, .045), (.437, .043), (.45, .012))]
        m.loft(rings, *STEEL, tone=lambda i, j: times(ANTHRACITE, (.6, .6, .8, 1.1, 1.15)[i]), free=True)
        m.cap(rings[-1], *STEEL, tone=times(ANTHRACITE, 1.15))
    m.joint("*", "*")


@model("pipeClamp", "Rohrlager", "Pipe support", "metal", [.15, .75, .5], tris=(100, 520))
def pipe_clamp(m, v):
    # Stands on the ground and carries a pipe of 40 cm: foot plate, upright web with a rib against
    # tipping, lower half shell welded to it, upper half shell bolted on through the ears. Galvanised.
    steel(m)
    m.shade = .6
    m.reach = .2
    m.grime = (.16, (.78, .75, .70))
    grey = GALVANISED
    cz, r, band, fin = .500, .202, .214, .250
    with m.part("foot"):
        block(m, (-.075, -.17, 0), (.075, .17, .014), *STEEL, {"t": grey, **{k: times(grey, .85) for k in "fblr"}}, "fblrt", .001)
    for k, (x, y) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
        with m.part(f"anchor.{k}"):
            nut(m, (x * .052, y * .140, .0135), .011, .013, times(grey, .95))
    with m.part("web"):
        t = .010
        ys = (-.165, -.105, 0, .105, .165)
        head = [cz - math.sqrt(band ** 2 - y * y) + .004 for y in ys]
        foot = [head[0], .012, .012, .012, head[-1]]
        w = m.window(*STEEL, .25)
        for s in (-1, 1):
            for j in range(4):
                pts = [V((s * t, ys[j], foot[j])), V((s * t, ys[j + 1], foot[j + 1])), V((s * t, ys[j + 1], head[j + 1])), V((s * t, ys[j], head[j]))]
                pts = [p for i, p in enumerate(pts) if (p - pts[i - 1]).length > 1e-5]
                pts = pts if s > 0 else pts[::-1]
                m.face(pts, [w.uv(p.y + .3, p.z * .6) for p in pts], [times(grey, .72 if p.z > .2 else .95) for p in pts])
        for j, k in ((0, 1), (4, 3)):
            pts = [V((-t, ys[j], foot[j])), V((-t, ys[k], foot[k])), V((t, ys[k], foot[k])), V((t, ys[j], foot[j]))]
            m.flat(pts if j == 0 else pts[::-1], w, times(grey, .8), along=(0, 0, 1))
    for s in (-1, 1):
        with m.part(f"rib.{s}"):
            a, b = sorted((s * .009, s * .062))
            lo = [V((a, -.006, .012)), V((b, -.006, .012)), V((b, .006, .012)), V((a, .006, .012))]
            x0, x1 = sorted((s * .009, s * .034))
            hi = [V((x0, -.006, .294)), V((x1, -.006, .294)), V((x1, .006, .294)), V((x0, .006, .294))]
            m.loft([lo, hi], *STEEL, tone=times(grey, .85), free=True)
            m.cap(hi, *STEEL, tone=grey)
            m.cap(lo[::-1], *STEEL, tone=grey)
    with m.part("shell"):
        prof = [(-.040, r), (-.040, band), (-.008, band + .002), (-.006, fin), (.006, fin), (.008, band + .002), (.040, band), (.040, r)]
        rings = []
        for k in range(12):
            a = k / 12 * math.tau
            rings.append([V((x, math.cos(a) * q, cz + math.sin(a) * q)) for x, q in prof])
        shade = (.6, .95, .8, 1.05, 1.05, .8, .95, .6)
        m.loft(rings[::-1], *STEEL, loop=True, closed=True, tone=lambda i, j: times(grey, shade[j]), free=True)
    for s in (-1, 1):
        for u in (-1, 1):
            with m.part(f"ear.{s}.{u}"):
                y0, y1 = sorted((s * .206, s * .2495))
                z0, z1 = sorted((cz + u * .003, cz + u * .017))
                block(m, (-.040, y0, z0), (.040, y1, z1), *STEEL, times(grey, .95))
            for e in (-1, 1):
                with m.part(f"bolt.{s}.{u}.{e}"):
                    ring = [V((e * .026 + a, s * .234 + b, cz + u * .0165)) for a, b in circle(6, .0085)]
                    tip = [p + V((0, 0, u * .012)) for p in ring]
                    if u < 0:
                        ring, tip = tip, ring
                    m.loft([ring, tip], *STEEL, tone=times(grey, .8))
                    m.cap(tip if u > 0 else ring[::-1], *STEEL, tone=times(grey, 1.1))
    m.joint("*", "*")


# ---- road ----------------------------------------------------------------------------------------

@model("kerb", "Bordstein", "Kerb stone", "stone", [1, .18, .18], variants=3, collider="box", tris=(60, 220))
def kerb(m, v):
    # Granite kerb, sawn and then flamed. Wheels and feet have rounded the upper edges over their whole
    # length, unevenly. The kit does not turn the stones, so both long sides are made to be the front.
    # Variant 0 is the calm one; 1 has lost a flake at one end, 2 is an older, more hollowed stone.
    m.shade = .35
    m.reach = .10
    xs = (-.5, -.488, -.26, -.02, .25, .488, .5)
    wear = ((.016, .020, .018, .015, .019, .020, .016), (.016, .021, .017, .016, .024, .038, .034), (.024, .026, .020, .029, .034, .024, .022))[v]
    other = ((.015, .019, .015, .018, .016, .019, .015), (.016, .019, .020, .017, .015, .019, .016), (.020, .024, .027, .020, .018, .025, .022))[v]
    sink = ((.003, 0, 0, .0006, 0, 0, .003), (.003, 0, .0008, 0, .001, .002, .006), (.004, .0005, .002, .003, .002, .0005, .004))[v]
    rings = []
    for x, a, b, s in zip(xs, other, wear, sink):
        e = .004 if abs(x) == .5 else 0
        y, z = .09 - e, .18 - s
        rings.append([V((x, p, q)) for p, q in ((y, 0), (y, z - a), (y - a * .36, z - a * .34), (y - a, z), (-y + b, z), (-y + b * .36, z - b * .34), (-y, z - b), (-y, 0))])
    grey = ((.77, .86, 1.0), (.71, .80, .93), (.82, .89, 1.0))[v]
    light = (.60, .96, 1.06, 1.0, 1.0, 1.06, .96, .60)
    m.loft(rings, "stone", 125, tone=lambda i, j: times(grey, light[j] * (.72 if i in (0, 6) else 1)), smooth=42, skip=(7,))
    for ring in (rings[0][::-1], rings[-1]):
        m.cap(ring, "stone", 80, tone=times(grey, .55))


@model("roadMark", "Fahrbahnstrich", "Road marking", "stone", [1.5, .008, .15], tris=(40, 180))
def road_mark(m, v):
    # Thermoplastic paint, 3 to 4 mm thick when laid. The sides are a slope in the colour of the road. Tyres wear it from the edges; nothing in the middle that would show
    # on every dash.
    m.ground = False
    m.shade = 0
    xs = (-.75, -.742, -.60, -.44, -.27, -.09, .10, .26, .43, .59, .741, .75)
    eat = [(.030, .004, .002, .006, .003, .001, .005, .002, .004, .001, .007, .026), (.024, .007, .001, .004, .002, .006, .002, .003, .001, .005, .003, .034)]
    rim, high = .006, .008
    white = (.84, .83, .79)
    tar = (.072, .080, .100)            # asphalt
    w = pick("concrete", 128, 20, .16)
    road = pick("plaster", 160, 100, .2, 40)
    cols = []
    for i, x in enumerate(xs):
        a, b = -.075 + rim + eat[0][i], .075 - rim - eat[1][i]
        x_in = x * (1 - rim / .75)
        cols.append((x, x_in, a, b))
    tops = [[V((q, a + (b - a) * t, high)) for _, q, a, b in cols] for t in (0, .22, .78, 1)]
    wear = (.80, .95, 1.0, .97, 1.0, .98, 1.0, .97, 1.0, .96, .93, .82)
    patch(m, tops, w, lambda i, j: times(white, (.74, 1, 1, .76)[i] * wear[j]))
    for j in range(len(xs) - 1):
        for s, row in ((-1, tops[0]), (1, tops[-1])):
            p = [V((xs[j], s * .075, 0)), V((xs[j + 1], s * .075, 0)), row[j + 1], row[j]]
            p = p if s < 0 else p[::-1]
            m.face(p, [road.uv(q.x + 1, abs(abs(q.y) - .075)) for q in p], [times(tar, 1.35 if q.z > .004 else 1) for q in p])
    for k, x in ((0, -.75), (-1, .75)):
        ends = [row[k] for row in tops]
        ring = [V((x, -.075, 0))] + ends + [V((x, .075, 0))]
        for tri in ((0, 1, 2), (0, 2, 3, 5), (3, 4, 5)):
            p = [ring[i] for i in tri]
            p = p if x > 0 else p[::-1]
            p = p if p[0] is not None else p
            n = (p[1] - p[0]).cross(p[2] - p[0])
            p = p if n.z > 0 else p[::-1]
            m.face(p, [road.uv(q.y + .1, min(.04, abs(q.x - x))) for q in p], [times(tar, 1.35 if q.z > .004 else 1) for q in p])

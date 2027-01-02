# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Whole windows in the three sizes a house asks for. Nothing has to be stretched, so the frame stays
45 mm and the glazing bar 22 mm in all of them (experience values of German windows about 1900 to 1950).

windowSmall, windowTall, windowWide   8 cm deep, the glass is painted and nothing is behind it
casementSmall, casementTall, casementWide   frame and sashes with a piece of the room behind them. The panes are
    NOT part of the model: the kit lays a see-through film into every sash, PANE behind the front of the frame.
"""

import math

from pieces import modern
from pieces.joinery import casement, clamp, drift, mix, pleats, stick, strip_window, times
from toolkit.finish import model
from toolkit.model import V

WHITE = (.62, .76, .90)                                     # cloth seen through glass: duller and cooler
LINEN = (.34, .34, .29)


def whole(m, v, W, H, leaves, bars, life, rail=.05):
    """leaves: borders of the sashes as x; bars: heights of the glazing bars; life: f(leaf) -> what is
    seen behind the glass: None, ("half",), ("side", -1 or 1) or ("shade", height)."""
    m.ground = False
    m.reach, m.shade, m.calm = .10, .85, .85
    base = ((.70, .70, .655), (.70, .675, .60), (.64, .65, .62))[v % 3]
    seed = (1.0, 5.2, 9.4)[v % 3]

    def paint(p, j):
        wet = clamp(1 - (p.z - .02) / .10)
        bare = wet * (.50 + .45 * drift(p * 2.3, seed))
        if j >= 100:
            bare = (.30 if j in (105, 100) else .12) + .35 * drift(p * 3.1, seed + 2)
        t = mix(times(base, 1 - .05 * (1 + drift(p, seed))), (.36, .31, .25), bare)
        return times(t, mix(1, (.80, .77, .70), wet * .8))

    w, a, h, s = W / 2, W / 2 - .045, H - .045, rail
    f, b = -.029, .0415
    for name, k in (("l", -1), ("r", 1)):
        with m.part(f"frame.{name}"):
            o = [(w * k, f), ((a - .002) * k, f), ((a - .007) * k, f + .005), ((a - .007) * k, -.0165), (a * k, -.0165), (a * k, b), (w * k, b)]
            stick(m, "z", o if k < 0 else o[::-1], [0, .05, .13, H * .6, H], paint, ends=(True, True))
    with m.part("frame.head"):
        stick(m, "x", [(f + .001, h - .002), (f + .006, h - .007), (-.0165, h - .007), (-.0165, h), (b - .001, h), (b - .001, H), (f + .001, H)], [-a + .0005, 0, a - .0005], paint)
    with m.part("frame.sill"):
        stick(m, "x", [(-.0365, 0), (b - .001, 0), (b - .001, s), (-.0165, s), (-.0365, s - .012)], [-a + .0005, -a * .3, a * .4, a - .0005], lambda p, j: paint(p, 103 if j == 3 else j))
    m.joint("frame.*", "*")

    z0, z1 = s + .003, h - .002
    span = z1 - z0
    for i, (x0, x1) in enumerate(zip(leaves, leaves[1:])):
        x0, x1 = x0 + (.003 if i == 0 else .001), x1 - (.003 if i == len(leaves) - 2 else .001)
        glow = ((2.7, 1.9, 2.3), (3.0, 2.2, 2.6), (2.0, 2.8, 2.4))[v % 3][i % 3]
        see = lambda z: glow * (.15 + .85 * clamp((z - z0) / span) ** 1.25)
        what = life(i)
        folds = pleats(m, 4, .62)

        def panes(n, p0, p1):
            cloth = None
            if what and what[0] == "half" and n == 0:
                cloth = ("half", p1 - .010, WHITE)
            if what and what[0] == "side":
                k = what[1]
                wall = (x0 if k < 0 else x1) - .0 + (-k) * .044
                # a curtain tied back at two fifths of the height
                reach = lambda z: wall - k * (x1 - x0 - .09) * (.24 + .55 * abs(clamp((z - z0) / span) - .40) ** .8)
                cloth = ("side", (reach, folds, k), WHITE)
            if what and what[0] == "shade":
                cloth = ("shade", (z0 + span * what[1], .004), LINEN)
            return see(p1), see(p0), cloth

        casement(m, f"leaf{i}", x0, x1, z0, z1, [z0 + span * q for q in bars], paint, panes, drip=rail < .06)
        if i:
            with m.part(f"cover{i}"):
                c = leaves[i]
                stick(m, "z", [(c - .017, -.0155), (c - .017, -.024), (c - .010, -.030), (c + .010, -.030), (c + .017, -.024), (c + .017, -.0155)], [z0 + .036, z0 + span * .4, z1 - .006], paint, ends=(True, True))
    m.joint("cover*", "*")


@model("windowSmall", "Kleines Fenster", "Small window", "wall", [.5, .55, .08], variants=3, tris=(200, 900))
def window_small(m, v):
    whole(m, v, .5, .55, [-.205, .205], [.5], lambda i: (None, ("half",), ("shade", .55))[v])


@model("windowTall", "Stehendes Fenster", "Standing window", "wall", [.9, 1.25, .08], variants=3, tris=(300, 1500))
def window_tall(m, v):
    # Two sashes with three panes each, the usual window of a small town house.
    whole(m, v, .9, 1.25, [-.405, 0, .405], [.345, .69], lambda i: (("half",), ("side", (-1, 1)[i]), (None, ("shade", .52))[i])[v])


@model("windowWide", "Ladenfenster", "Shop window", "wall", [1.6, 1.45, .08], variants=2, tris=(300, 1500))
def window_wide(m, v):
    # Three fixed lights with a row of small panes above, as in a shop or a workshop.
    whole(m, v, 1.6, 1.45, [-.755, -.252, .252, .755], [.74], lambda i: ((None, None, None), (("side", -1), None, ("shade", .78)))[v][i], rail=.07)


# ---- windows with a room behind them --------------------------------------------------------------

PANE = .030                                                 # the film lies this far behind the front of the frame
DEEP, WIDER, HIGHER = .60, .44, .01                         # the piece of room: depth, how much wider and higher than the window
# Walls of old rooms: limewash and wallpaper that have gone dull. Seen from the bright street they are nearly black,
# but a warm black, and the side that the light reaches is paler.
ROOMS = ((.185, .155, .118), (.150, .155, .135), (.205, .160, .108), (.165, .145, .130))
CLOTH = ((.52, .49, .42), (.47, .47, .44), (.50, .43, .32), (.40, .42, .42))
CLAY, OAKEN = (.30, .135, .075), (.150, .092, .052)


def calm(m):
    """No stain of the plaster strip inside a room: everything plain is cut from its calmest spot."""
    take = m.window

    def window(strip, density, room, row=None):
        w = take(strip, density, room, row)
        if strip == "plaster":
            w.x, w.y, w.density = 180, 58, min(w.density, 90 / max(room, .1))
        return w

    m.window = window


def old_room(m, W, H, wall, lit=1.0):
    """Splayed sides of a thick old wall, the board of the sill, and the far wall of a dark room."""
    x0, x1, z0, z1 = W / 2 - .040, W / 2 + WIDER / 2, .040, H - .036
    d0, d1, far = .050, .20, DEEP
    w = m.window("plaster", 30, 1.3)
    white = tuple(.30 * lit * c for c in (1.0, .95, .86))   # the splay is limewashed and catches the daylight
    xs = x0 + .055
    dull = lambda t, k: tuple(c * k for c in t)
    with m.part("room"):
        for k in (-1, 1):
            a, b, c = (k * x0, d0), (k * xs, d1), (k * x1, far)
            for (p, q, lo, hi, tp, tq) in ((a, b, z0, z1, white, dull(white, .62)), (b, c, z0, z1 + .02, dull(wall, 1.15), dull(wall, .62))):
                pts = [V((p[0], p[1], lo)), V((q[0], q[1], lo)), V((q[0], q[1], hi)), V((p[0], p[1], hi))]
                t = [dull(tp, .85), dull(tq, .85), tq, tp]
                m.flat(pts if k < 0 else pts[::-1], w, t if k < 0 else t[::-1], along=Z_)
        m.flat([(-x0, d0, z0), (x0, d0, z0), (xs, d1, z0), (-xs, d1, z0)], m.window("fresh", 60, .2), [(.50, .46, .40)] * 2 + [(.27, .24, .20)] * 2, along=X_)     # sill board
        m.flat([(-xs, d1, z0 - .03), (xs, d1, z0 - .03), (x1, far, z0 - .03), (-x1, far, z0 - .03)], w, [dull(wall, .5)] * 2 + [dull(wall, .25)] * 2, along=X_)
        m.flat([(-xs, d1, z1), (xs, d1, z1), (x0, d0, z1), (-x0, d0, z1)], w, [dull(white, .40)] * 2 + [dull(white, .66)] * 2, along=X_)
        m.flat([(-x1, far, z1 + .046), (x1, far, z1 + .046), (xs, d1, z1), (-xs, d1, z1)], w, [dull(wall, 1.0)] * 2 + [dull(wall, 1.5)] * 2, along=X_)
        zs = (z0 - .04, z0 + (z1 - z0) * .45, z1 + .046)
        for (za, ka), (zb, kb) in zip(zip(zs, (.55, 1.0, .72)), zip(zs[1:], (1.0, .72))):           # the daylight falls on the middle of the far wall
            m.flat([(-x1, far, za), (x1, far, za), (x1, far, zb), (-x1, far, zb)], w, [dull(wall, ka * .8), dull(wall, ka * 1.15), dull(wall, kb * 1.15), dull(wall, kb * .8)], along=X_)


X_, Z_ = (1, 0, 0), (0, 0, 1)


def sashes(m, W, H, leaves, bars, v, low=.050, upright=()):
    """Frame, sashes and glazing bars, only what the street sees. Old paint, worn where the rain stands."""
    base = ((.70, .70, .655), (.70, .675, .60), (.64, .65, .62), (.69, .69, .66))[v % 4]
    seed = (1.0, 5.2, 9.4, 3.1)[v % 4]

    def paint(p, j=0):
        wet = clamp(1 - (p.z - .02) / .10)
        bare = wet * (.50 + .45 * drift(p * 2.3, seed))
        if j >= 100:
            bare = (.30 if j in (100, 102) else .12) + .35 * drift(p * 3.1, seed + 2)
        t = mix(times(base, 1 - .05 * (1 + drift(p, seed))), (.36, .31, .25), bare)
        return times(t, mix(1, (.80, .77, .70), wet * .8))

    w, a, h, s, c = W / 2, W / 2 - .042, H - .042, low, .004
    side = lambda p, j: times(paint(p, j), (1, 1.02, .74, .74, .74)[j % 5])
    for name, k in (("l", -1), ("r", 1)):
        with m.part(f"frame.{name}"):
            o = [(w * k, 0), ((a - c) * k, 0), (a * k, c), (a * k, .014)]
            stick(m, "z", o if k < 0 else o[::-1], [0, .10, H], side, skip=(3,))
    with m.part("frame.head"):
        stick(m, "x", [(0, H), (0, h + c), (c, h), (.014, h)], [-a, a], lambda p, j: times(paint(p), (.97, 1, .62, 1)[j % 4]), skip=(3,))
    with m.part("frame.sill"):
        front = [V((x, -.006, z)) for x in (-a, a * .1, a) for z in (0, s - .010)]
        win = strip_window(m, "paint", 90, s, W)
        for i in (0, 2):
            q = [front[i], front[i + 2], front[i + 3], front[i + 1]]
            m.flat(q, win, [paint(p) for p in q], along=X_)
            q = [front[i + 1], front[i + 3], front[i + 3] + V((0, .022, .010)), front[i + 1] + V((0, .022, .010))]
            m.flat(q, win, [paint(p, 102) for p in q], along=X_)
    f, g = .012, PANE + .003                                # front of the sash, plane of the glass
    st, top, rail = .034, .032, .046
    z0, z1 = s + .001, h - .002
    for i, (x0, x1) in enumerate(zip(leaves, leaves[1:])):
        x0, x1 = x0 + (.002 if i == 0 else .0), x1 - (.002 if i == len(leaves) - 2 else .0)
        gx0, gx1, gz0, gz1, p = x0 + st, x1 - st, z0 + rail, z1 - top, .009
        putty = lambda q, j: times(paint(q), (.84, .82, .77)) if j else paint(q)
        with m.part(f"leaf{i}.l"):
            stick(m, "z", [(x0, f), (gx0, f), (gx0 + p, g)], [z0, z0 + .12, z1], putty, skip=(2,))
        with m.part(f"leaf{i}.r"):
            stick(m, "z", [(gx1 - p, g), (gx1, f), (x1, f)], [z0, z0 + .12, z1], lambda q, j: putty(q, 1 - j), skip=(2,))
        with m.part(f"leaf{i}.top"):
            stick(m, "x", [(f + .0005, z1), (f + .0005, gz1), (g, gz1 - p)], [gx0, gx1], lambda q, j: times(putty(q, j), .86 if j == 1 else 1), skip=(2,))
        with m.part(f"leaf{i}.low"):
            stick(m, "x", [(g, gz0 + p), (f + .0005, gz0), (f + .0005, z0)], [gx0, gx1], lambda q, j: putty(q, 1 - j), skip=(2,))
        with m.part(f"leaf{i}.bars"):
            for q_ in bars:
                z = gz0 + (gz1 - gz0) * q_
                stick(m, "x", [(g, z + .011), (f + .003, z + .0035), (f + .003, z - .0035), (g, z - .011)], [gx0, gx1], lambda q, j: times(paint(q), (.90, 1, .70, 1)[j]), skip=(3,))
            for q_ in upright:
                x = gx0 + (gx1 - gx0) * q_
                stick(m, "z", [(x - .011, g), (x - .0035, f + .004), (x + .0035, f + .004), (x + .011, g)], [gz0, gz1], lambda q, j: times(paint(q), (.84, 1, .84, 1)[j]), skip=(3,))
        with m.part(f"leaf{i}.drip"):                       # weather bar: throws the rain off the joint below
            stick(m, "x", [(f, z0 + .036), (-.016, z0 + .014), (-.014, z0 + .006), (f, z0 + .004)], [x0 + .004, (x0 + x1) / 2, x1 - .004], lambda q, j: times(paint(q, 100 + j), (1, 1, .55, 1)[j]), skip=(3,))
        if i:
            with m.part(f"cover{i}"):                       # strip over the joint of two sashes
                c_ = leaves[i]
                stick(m, "z", [(c_ - .017, f), (c_ - .013, .001), (c_ + .013, .001), (c_ + .017, f)], [z0 + .036, z0 + .3 * (z1 - z0), z1], paint, skip=(3,))


def lamp_shade(m, x, d, z, r, lit=True):
    """A small lamp on a table: foot, and a shade of waxed paper that glows."""
    glow = (1.0, .74, .40) if lit else (.42, .38, .30)
    with m.part("lamp"), m.at((x, d, z)):
        from toolkit.craft import lathe
        lathe(m, [(r * .55, 0), (r * .18, .03), (r * .12, r * 1.5)], 6, "plaster", 30, tone=lambda i, j: OAKEN, smooth=50)
        lathe(m, [(r, r * 1.35), (r * .55, r * 2.5)], 9, "plaster", 30, tone=lambda i, j: glow if i == 0 else times(glow, .72), smooth=60)


def chair(m, x, d, z, h):
    """The back of a chair that stands at the window."""
    with m.part("chair"):
        t = (.26, .17, .10)
        for k in (-1, 1):
            modern.box(m, x + k * .19 - .016, x + k * .19 + .016, d, d + .03, z - .02, z + h, t, "flrt")
        for a, b in ((h - .10, h - .015), (h * .42, h * .42 + .05)):
            modern.box(m, x - .175, x + .175, d + .006, d + .024, z + a, z + b, times(t, 1.1), "ftd")


def half_curtain(m, x0, x1, top, z0, tone):
    """Short curtain on a rod across the lower panes."""
    modern.curtain(m, x0, x1, .060, z0, top, tone, max(4, round((x1 - x0) / .07)), .022)
    modern.box(m, x0 - .02, x1 + .02, .058, .068, top - .004, top + .007, (.40, .34, .22), "ftd")


def blind(m, x0, x1, top, stop, tone):
    """Linen blind, let down by hand and never quite level."""
    w = m.window("plaster", 30, x1 - x0)
    lean = m.vary(.008)
    with m.part("blind"):
        m.flat([(x0, .066, stop + .012 - lean), (x1, .066, stop + .012 + lean), (x1, .062, top), (x0, .062, top)], w, [times(tone, .92)] * 2 + [times(tone, .70)] * 2, along=X_)
        m.flat([(x0, .064, stop - lean), (x1, .064, stop + lean), (x1, .064, stop + .013 + lean), (x0, .064, stop + .013 - lean)], w, times(tone, .62), along=X_)


def flowers(m, x, d, z, r, bloom):
    """A pot on the sill board: leaves and some flowers."""
    modern.pot(m, x, d, z, r, r * 1.7, CLAY, 7)
    modern.plant(m, x, d, z + r * 1.6, r * 1.9, r * 2.9, 7, (.060, .115, .045), front=.045)
    w = m.window("plaster", 30, .1)
    for i in range(5):
        a = i * 1.257 + m.vary(.4)
        c = V((x + math.cos(a) * r * 1.2, max(.050, d + math.sin(a) * r * 1.1), z + r * m.rng.uniform(3.2, 4.5)))
        e = r * .36
        with m.part(f"bloom.{x:.2f}.{i}"):
            m.flat([c + V((-e, 0, 0)), c + V((0, 0, -e)), c + V((e, 0, 0)), c + V((0, 0, e))], w, times(bloom, m.rng.uniform(.75, 1.15)))


def far_wall(m, v, W, H):
    """One thing at the far wall, so that the room has a depth to look into: a door, a cupboard, a picture, a shelf."""
    wall, d = ROOMS[v % 4], DEEP - .004
    k = (.10, -.16, .22, -.05)[v % 4]
    dark, wood = tuple(.30 * c for c in wall), (.115, .072, .042)
    if v % 4 == 0:                                          # door that stands open to a dark passage
        modern.box(m, k - .25, k + .25, d - .02, d, .0, H * .80, wood, "f")
        modern.box(m, k - .20, k + .20, d - .024, d - .02, .0, H * .76, dark, "f")
    if v % 4 == 1:                                          # cupboard
        modern.box(m, k - .30, k + .26, d - .12, d, .0, H * .66, wood, "flrt")
        modern.box(m, k - .025, k - .015, d - .123, d - .12, .0, H * .64, dark, "f")
    if v % 4 == 2:                                          # mirror or picture
        modern.box(m, k - .15, k + .13, d - .02, d, H * .50, H * .82, (.30, .22, .11), "f")
        modern.box(m, k - .12, k + .10, d - .024, d - .02, H * .53, H * .79, (.25, .26, .25), "f")
    if v % 4 == 3:                                          # shelf with a few plates
        modern.box(m, k - .32, k + .30, d - .10, d, H * .60, H * .625, wood, "fd")
        for i in range(4):
            x = k - .24 + i * .15
            modern.box(m, x - .05, x + .05, d - .03, d - .02, H * .625, H * .625 + .10, (.40, .385, .35), "f")


def lived(m, v, W, H, leaves, bars, look, low=.050, upright=()):
    """One window with its piece of room. look: f(x0, x1, z0, z1, cloth) puts things into it."""
    modern.setup(m, .55, .22)
    calm(m)
    m.calm = 1.0
    sashes(m, W, H, leaves, bars, v, low, upright)
    old_room(m, W, H, ROOMS[v % 4])
    far_wall(m, v, W, H)
    look(-W / 2 + .045, W / 2 - .045, .042, H - .045, CLOTH[v % 4])


@model("casementSmall", "Kleines Fenster mit Stube", "Small window with room", "wall", [.5 + WIDER, .55 + HIGHER, DEEP + .016], variants=4, tris=(100, 600))
def casement_small(m, v):
    def look(x0, x1, z0, z1, cloth):
        if v == 0:
            flowers(m, .06, .115, z0, .042, (.55, .10, .08))
        if v == 1:
            half_curtain(m, x0, x1, z0 + .27, z0, cloth)
        if v == 2:
            blind(m, x0, x1, z1, z0 + .30, (.40, .385, .33))
        if v == 3:
            modern.curtain(m, x0, x0 + .15, .075, z0, z1, cloth, 3, .03)
            modern.curtain(m, x1 - .10, x1, .075, z0, z1, cloth, 2, .03)
    lived(m, v, .5, .55, [-.208, .208], [.5], look, .045, [.5])


@model("casementTall", "Stehendes Fenster mit Stube", "Standing window with room", "wall", [.9 + WIDER, 1.25 + HIGHER, DEEP + .016], variants=8, tris=(120, 800))
def casement_tall(m, v):
    def look(x0, x1, z0, z1, cloth):
        span = z1 - z0
        if v in (0, 2, 5):                                  # long curtains drawn to the sides
            a, b = ((.20, .17), None, (.14, .22), None, None, (.19, .13))[v]
            modern.curtain(m, x0, x0 + a, .080, z0 + .004, z1 + .01, cloth, 4, .035)
            modern.curtain(m, x1 - b, x1, .080, z0 + .004, z1 + .01, cloth, 4, .035)
        if v == 1:                                          # short curtains across the lower half
            half_curtain(m, x0, x1, z0 + span * .42, z0, cloth)
        if v == 2:                                          # somebody is at home: lamp on a table
            modern.box(m, -.34, .36, .34, .56, z0 + .10, z0 + .13, (.20, .125, .07), "ft")
            lamp_shade(m, .07, .42, z0 + .13, .085)
        if v == 3:                                          # flowers on the sill, a picture on the wall
            flowers(m, -.21, .115, z0, .052, (.62, .12, .10))
            flowers(m, .13, .12, z0, .046, (.66, .50, .46))
            modern.box(m, -.05, .27, .575, .595, .70, 1.02, (.24, .18, .10), "f")
            modern.box(m, -.02, .24, .570, .575, .73, .99, (.10, .12, .11), "f")
        if v == 4:                                          # chair at the window, narrow curtains
            chair(m, .10, .26, z0, .46)
            modern.curtain(m, x0, x0 + .12, .080, z0 + .004, z1 + .01, cloth, 3, .035)
            modern.curtain(m, x1 - .11, x1, .080, z0 + .004, z1 + .01, cloth, 3, .035)
        if v == 5:
            flowers(m, .06, .12, z0, .048, (.60, .42, .10))
        if v == 6:                                          # blind half down
            blind(m, x0, x1, z1, z0 + span * .52, (.40, .375, .31))
        if v == 7:                                          # one curtain drawn across, the other aside
            modern.curtain(m, x0, x0 + .46, .080, z0 + .004, z1 + .01, cloth, 8, .035)
            modern.curtain(m, x1 - .13, x1, .080, z0 + .004, z1 + .01, cloth, 3, .035)
    # Two sashes with three panes each, the usual window of a small town house.
    lived(m, v, .9, 1.25, [-.408, 0, .408], [.345, .69], look)


@model("casementWide", "Ladenfenster mit Laden", "Shop window with shop", "wall", [1.6 + WIDER, 1.45 + HIGHER, DEEP + .016], variants=3, tris=(150, 1100))
def casement_wide(m, v):
    def look(x0, x1, z0, z1, cloth):
        wood = (.19, .125, .075)
        if v == 0:                                          # jugs and bowls on two shelves
            for z in (z0 + .30, z0 + .74):
                modern.box(m, x0 + .02, x1 - .02, .24, .40, z - .022, z, wood, "ftd")
                x = x0 + .12
                while x < x1 - .12:
                    r = m.rng.uniform(.035, .062)
                    if m.rng.random() < .8:
                        modern.pot(m, x, .31, z, r, r * m.rng.uniform(1.4, 3.0), m.rng.choice((CLAY, (.34, .30, .24), (.10, .14, .17), (.22, .11, .06), (.42, .39, .33))), 6)
                    x += r * 2 + m.rng.uniform(.05, .13)
        if v == 1:                                          # bread and a cloth on a board, short curtain behind
            modern.box(m, x0, x1, .09, .34, z0 + .10, z0 + .125, wood, "ft")
            for i in range(6):
                x = x0 + .14 + i * .235 + m.vary(.03)
                with m.part(f"loaf.{i}"), m.at((x, .20 + m.vary(.03), z0 + .125)):
                    from toolkit.craft import lathe
                    r = m.rng.uniform(.068, .088)
                    lathe(m, [(r, 0), (r * 1.04, r * .35), (r * .70, r * .80), (r * .12, r * .95)], 7, "plaster", 30, tone=lambda i_, j: times((.42, .235, .095), (.6, .9, 1.15, 1.25)[i_]), smooth=60)
            modern.curtain(m, x0, x1, .44, z0 + .125, z0 + .66, cloth, 11, .03)
        if v == 2:                                          # workshop: blind on one side, tools on the far wall
            blind(m, x0, x0 + .46, z1, z0 + .62, (.40, .375, .31))
            modern.box(m, x0, x1, .30, .56, z0 + .20, z0 + .25, wood, "ft")
            for i, (x, a, h) in enumerate(((.02, .03, .34), (.15, .05, .26), (.30, .025, .40), (.44, .06, .22), (.58, .03, .32))):
                modern.box(m, x, x + a, .57, .585, 1.12 - h, 1.12, ((.26, .25, .23), (.24, .155, .09))[i % 2], "flr")
            lamp_shade(m, -.12, .42, z0 + .25, .075, False)
    lived(m, v, 1.6, 1.45, [-.758, -.253, .253, .758], [.74], look, .070)

# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""The modern quarter, second part: ground floors one can look into, three different entrances, the trim of the
rendered house, plates with rain marks, and the concrete platform.

The rooms are real rooms: the front models hold only frame, base and sill, the furniture stands behind them as
models of its own and is laid out by the kit. So the room is the same from both sides of a corner.
Places are written as (x, d, z) as in modern.py: d is the depth, 0 the front."""

import math

from pieces.modern import (CALM, TIMBER, WHITE, apart, bells, box, curtain, dim, doors, frame, lathe_at, own, panel,
                           plant, plinth, pot, quad, room, setup, skin, slats)
from pieces.roofs import ANTHRACITE, CONCRETE, GALVANISED, STEEL, ZINC, block, patch, pick, times
from toolkit.craft import circle, lathe
from toolkit.finish import model
from toolkit.model import V

OAK = (.62, .45, .30)                   # oiled oak, as a tone on the pale strip `fresh`
WALNUT = (.34, .235, .165)
BLACK = (.045, .047, .050)              # powder coated steel
PORCELAIN = (.80, .79, .75)
COVERS = [(.33, .10, .07), (.10, .15, .22), (.46, .43, .36), (.12, .19, .14), (.40, .30, .12), (.20, .19, .19), (.50, .48, .44), (.28, .20, .14), (.17, .24, .27), (.42, .20, .11)]


def wood(m, x0, x1, d0, d1, z0, z1, tone=OAK, faces="flrtd"):
    """A board or a post with the grain along its longest side."""
    with own(m, "wood"):
        t = {"f": tone, "b": times(tone, .8), "l": times(tone, .85), "r": times(tone, .85), "t": times(tone, 1.1), "d": times(tone, .55)}
        block(m, (x0, d0, z0), (x1, d1, z1), "fresh", 80, t, faces)


def daylight(m, x0, x1, d, z0, z1):
    """The face that keeps the sun off the glass. Whoever looks through the corner of the shop sees it from inside, as the
    view out of that window: pavement and street, the houses opposite with an uneven top, above them the sky."""
    with own(m, "day", True):
        w = m.window(*CALM, .3)
        put = lambda a, b, lo, hi, t0, t1: m.flat([(b, d, lo), (a, d, lo), (a, d, hi), (b, d, hi)], w, [t0, t0, t1, t1], along=(1, 0, 0))
        street, kerb = z0 + (z1 - z0) * .20, z0 + (z1 - z0) * .26
        put(x0, x1, z0, street, (.25, .25, .24), (.33, .33, .32))
        put(x0, x1, street, kerb, (.42, .42, .40), (.44, .44, .42))
        n = 5
        xs = [x0 + (x1 - x0) * (i + (m.rng.uniform(-.28, .28) if 0 < i < n else 0)) / n for i in range(n + 1)]
        for a, b in zip(xs, xs[1:]):
            top = z0 + (z1 - z0) * m.rng.uniform(.44, .68)
            c = m.rng.choice([(.40, .36, .30), (.34, .33, .31), (.17, .21, .14), (.44, .41, .36), (.21, .25, .17)])
            put(a, b, kerb, top, times(c, .72), c)
            put(a, b, top, z1, (.78, .83, .87), (.90, .95, 1.0))


# ---- ground floor fronts: only what is in the wall -----------------------------------------------------

@model("shopFrame", "Ladenfenster", "Shop window", "wall", [2.4, 3.25, .30], variants=7, tris=(60, 620))
def shop_frame(m, v):
    # Aluminium front of one bay, from the base to under the band. 0 one large pane with three lights above it,
    # 1 the same with the door of the shop at the left, 2 with its roller shutter down, 3 hall front: two panes,
    # 4 the same with blinds let down to eye height, 5 the same with a curtain drawn to one side, 6 door at the right.
    setup(m, .7, .25)
    t = ANTHRACITE
    L, R, z0, zt, z1 = -1.02, 1.02, .30, 2.45, 3.19
    hall, door = v in (3, 4, 5), v in (1, 6)
    plain = box

    def box_(x0, x1, d0, d1, lo, hi, tone, faces):                # mirrored for the door at the right
        if v == 6:
            x0, x1, faces = -x1, -x0, faces.translate(str.maketrans("lr", "rl"))
        plain(m, x0, x1, d0, d1, lo, hi, tone, faces)

    for a, b, s in ((-1.2, L, "frb"), (R, 1.2, "flb")):
        plain(m, a, b, 0, .08, 0 if door else z0, 3.25, t, s)
    plain(m, L, R, 0, .08, z1, 3.25, times(t, .94), "fdb")
    plain(m, L, R, 0, .08, zt - .03, zt + .03, t, "ftdb")
    lights = (0,) if hall else (L + (R - L) / 3, L + (R - L) * 2 / 3)
    for x in lights:
        plain(m, x - .02, x + .02, .01, .07, zt + .03, z1, t, "flrb")
    if hall:
        plain(m, -.025, .025, 0, .08, z0 + .06, zt - .03, t, "flrb")
    inside = (.30, .29, .265)
    if not door:
        plinth(m, -1.2, 1.2, 0, .30)
        quad(m, [(1.2, .285, 0), (-1.2, .285, 0), (-1.2, .285, z0), (1.2, .285, z0)], inside, (1, 0, 0))
        plain(m, L, R, 0, .08, z0, z0 + .06, times(t, 1.06), "ftb")
        plain(m, L - .02, R + .02, .08, .29, z0, z0 + .035, (.42, .41, .385), "tb")     # sill board inside
    else:
        box_(.10, .16, 0, .13, 0, zt - .03, t, "flrb")
        a, b = (.16, 1.2) if v == 1 else (-1.2, -.16)
        plinth(m, a, b, 0, .30)
        quad(m, [(b, .285, 0), (a, .285, 0), (a, .285, z0), (b, .285, z0)], inside, (1, 0, 0))
        box_(.16, R, 0, .08, z0, z0 + .06, times(t, 1.06), "ftb")
        box_(.16, R, .08, .29, z0, z0 + .035, (.42, .41, .385), "tb")
        box_(L - .01, L, 0, .13, 0, zt - .03, t, "flr")
        box_(L, .10, .0, .30, 0, .05, (.30, .30, .31), "ftb")
        a, b = (L + .006, .094) if v == 1 else (-.094, R - .006)
        frame(m, a, b, .062, zt - .038, .085, .070, .125, times(t, 1.15), low=.20, faces="flrtdb")
        box_(.035, .060, .004, .028, .80, 1.55, times(GALVANISED, 1.3), "flrtd")
        for z in (.90, 1.44):
            box_(.040, .055, .026, .072, z, z + .015, times(GALVANISED, 1.4), "flrtd")
    if v == 2:
        w = m.window(*CALM, .2)
        zs = [.36 + i * (2.42 - .36) / 21 for i in range(22)]
        for a, b in zip(zs, zs[1:]):
            c, k = times((.30, .31, .32), m.rng.uniform(.95, 1.03)), a + (b - a) * .55
            m.flat([(L, .050, a), (R, .050, a), (R, .038, k), (L, .038, k)], w, [times(c, .62)] * 2 + [c] * 2, along=(1, 0, 0))
            m.flat([(L, .038, k), (R, .038, k), (R, .050, b), (L, .050, b)], w, [times(c, 1.05)] * 2 + [times(c, .9)] * 2, along=(1, 0, 0))
        quad(m, [(R, .06, .3), (L, .06, .3), (L, .06, 3.2), (R, .06, 3.2)], .12, (1, 0, 0))
        quad(m, [(L, .07, zt), (R, .07, zt), (R, .07, z1), (L, .07, z1)], .05, (1, 0, 0))
        return
    daylight(m, L - .01, R + .01, .03, .06 if door else z0 + .03, z1 + .02)
    if v == 4:
        for a, b in ((L + .01, -.03), (.03, R - .01)):
            slats(m, a, b, .205, zt + .35, 1.52 if a < 0 else 1.34, (.43, .435, .43), pitch=.09)
    if v == 5:
        curtain(m, .46, R + .03, .215, z0 + .05, zt + .55, (.46, .44, .40), 6, .055)


@model("innerWall", "Innenwand", "Inner wall", "wall", [2.4, 3.1, .05], variants=3, tris=(6, 90))
def inner_wall(m, v):
    # What one sees of a room at the back: painted plaster with a skirting board. 1 has a door, 2 is boarded up to
    # the height of a chair back. Darker under the ceiling and in the corners; the colour comes from the kit.
    setup(m, .0, .1)
    w = m.window(*CALM, 1.0)
    low = 1.02 if v == 2 else .09
    for a, b, k0, k1 in ((low, 1.9, .92, 1.0), (1.9, 3.1, 1.0, .72)):
        m.flat([(-1.2, .012, a), (1.2, .012, a), (1.2, .012, b), (-1.2, .012, b)], w, [(.60 * k0,) * 3] * 2 + [(.60 * k1,) * 3] * 2, along=(1, 0, 0))
    if v == 2:
        n = 14
        for i in range(n):
            a = -1.2 + 2.4 * i / n
            wood(m, a + .003, a + 2.4 / n - .003, 0, .02, .09, .98, times(WALNUT, m.rng.uniform(.85, 1.1)), "f")
        wood(m, -1.2, 1.2, -.0, .02, .98, 1.02, times(WALNUT, 1.1), "ft")
        quad(m, [(-1.2, .011, .05), (1.2, .011, .05), (1.2, .011, 1.0), (-1.2, .011, 1.0)], .03, (1, 0, 0))
    box(m, -1.2, 1.2, 0, .02, 0, .09, (.30, .285, .26), "ft")
    if v == 1:
        frame(m, -.52, .52, .0, 2.12, .06, 0, .02, (.42, .41, .39), faces="flrt")
        box(m, -.46, .46, .004, .012, .01, 2.06, (.36, .355, .335), "f")
        box(m, .36, .40, -.0 + .001, .006, 1.02, 1.06, times(GALVANISED, 1.3), "flrtd")
    quad(m, [(-.01, .05, 3.09), (-.011, .05, 3.09), (-.011, .05, 3.1), (-.01, .05, 3.1)], .3, (1, 0, 0))


@model("innerFloor", "Innenboden", "Inner floor", "wall", [1.2, .02, 1.2], variants=3, tris=(2, 60))
def inner_floor(m, v):
    # 0 oak boards 15 cm wide, 1 tiles 30 x 30, 2 plain screed.
    setup(m, .0, .1)
    if v == 0:
        for i in range(8):
            a = -.6 + .15 * i
            t = times(OAK, .42 * m.rng.uniform(.85, 1.12))
            with own(m, "board"):
                m.flat([(a + .002, 0, .02), (a + .148, 0, .02), (a + .148, 1.2, .02), (a + .002, 1.2, .02)], m.window("fresh", 60, .16), t, along=(0, 1, 0))
        quad(m, [(-.6, 0, .012), (.6, 0, .012), (.6, 1.2, .012), (-.6, 1.2, .012)], .03, (1, 0, 0))
    elif v == 1:
        for i in range(4):
            for k in range(4):
                a, b = -.6 + .3 * i, .3 * k
                quad(m, [(a + .003, b + .003, .02), (a + .297, b + .003, .02), (a + .297, b + .297, .02), (a + .003, b + .297, .02)], times((.155, .150, .142), m.rng.uniform(.9, 1.1)), (1, 0, 0))
        quad(m, [(-.6, 0, .012), (.6, 0, .012), (.6, 1.2, .012), (-.6, 1.2, .012)], .05, (1, 0, 0))
    else:
        quad(m, [(-.6, 0, .02), (.6, 0, .02), (.6, 1.2, .02), (-.6, 1.2, .02)], (.17, .175, .18), (1, 0, 0))
    quad(m, [(-.001, .6, 0), (0, .6, 0), (0, .601, 0), (-.001, .601, 0)], .1, (1, 0, 0))


# ---- café ------------------------------------------------------------------------------------------------

def cup(m, x, d, z, r=.040, h=.062, tone=PORCELAIN, handle=0, inside=(.10, .055, .03)):
    with own(m, "cup", True):
        with m.at((x, d, z)):
            lathe(m, [(r * .62, 0), (r, h)], 6, *CALM, tone=lambda i, j: times(tone, (.72, 1.05)[i]), smooth=60)
            m.cap([V((a, b, h)) for a, b in circle(6, r)], *CALM, tone=times(tone, 1.05))
            m.cap([V((a, b, h + .0008)) for a, b in circle(6, r * .8)], *CALM, tone=inside)
    if handle:
        box(m, x + (r if handle > 0 else -r - .018), x + (r + .018 if handle > 0 else -r), d - .005, d + .005, z + h * .3, z + h * .85, times(tone, .85), "flrt")


def chair(m, x, d, turn, tone=WALNUT, z=0.0):
    """Plain café chair: four round legs, a shaped seat, two back posts that lean, two bent rails between them."""
    with m.at((x, d, z), turn):
        t = times(tone, 1.0)
        with own(m, "seat", True):
            ring = lambda q, r: [V((a * r, b * r * .96, q)) for a, b in circle(8, .205 / math.cos(math.pi / 8))]
            m.loft([ring(.435, .94), ring(.455, 1.0), ring(.468, .97)], "fresh", 80, tone=lambda i, j: times(t, (.5, .9, 1.15)[i]), smooth=30)
            m.cap(ring(.468, .97), "fresh", 80, tone=times(t, 1.15))
        for sx in (-1, 1):
            for sd in (-1, 1):
                with own(m, "leg", True):
                    a, b = V((sx * .145, sd * .135, .44)), V((sx * .185, sd * .18, 0))
                    rings = [[p + V((u, q, 0)) for u, q in circle(4, .014)] for p in (b, a)]
                    m.loft(rings, "fresh", 80, tone=times(t, .8), smooth=70)
            with own(m, "back", True):
                a, b = V((sx * .165, .165, .45)), V((sx * .175, .235, .86))
                rings = [[p + V((u, q, 0)) for u, q in circle(4, .013)] for p in (a, b)]
                m.loft(rings, "fresh", 80, tone=times(t, .95), smooth=70)
                m.cap(rings[1], "fresh", 80, tone=t)
        for z0, z1, d0 in ((.60, .645, .190), (.765, .855, .216)):
            with own(m, "rail", True):
                w = m.window("fresh", 80, .1)
                xs = [(-.172, 0), (-.06, .022), (.06, .022), (.172, 0)]
                for (a, e), (b, f) in zip(xs, xs[1:]):
                    m.flat([(a, d0 + e, z0), (b, d0 + f, z0), (b, d0 + f, z1), (a, d0 + e, z1)], w, times(t, 1.05), along=(1, 0, 0), smooth=40)
            with own(m, "rail", True):
                for (a, e), (b, f) in zip(xs, xs[1:]):
                    m.flat([(b, d0 + f + .012, z0), (a, d0 + e + .012, z0), (a, d0 + e + .012, z1), (b, d0 + f + .012, z1)], w, times(t, .85), along=(1, 0, 0), smooth=40)
                    m.flat([(a, d0 + e, z1), (b, d0 + f, z1), (b, d0 + f + .012, z1), (a, d0 + e + .012, z1)], w, times(t, 1.25), along=(1, 0, 0))


@model("cafeTable", "Kaffeehaustisch", "Café table with chairs", "goods", [1.62, .87, .72], variants=2, tris=(200, 760))
def cafe_table(m, v):
    # Round top 62 cm on a cast iron foot with three feet, two chairs, pushed in and turned a little as guests leave
    # them. On 0 two cups, on 1 a cup and a small pot with a sprig.
    setup(m, .6, .25)
    m.ground = True
    top = (.60, .585, .55) if v else times(OAK, .9)
    with own(m, "top", True):
        ring = lambda z, r: [V((x, y, z)) for x, y in circle(14, r)]
        rings = [ring(.715, .29), ring(.722, .310), ring(.742, .310), ring(.746, .304)]
        m.loft(rings, "fresh" if not v else "plaster", 60, tone=lambda i, j: times(top, (.5, .8, 1.0, 1.1)[i]), smooth=30)
        m.cap(rings[-1], "fresh" if not v else "plaster", 60, tone=times(top, 1.1))
    with own(m, "column", True):
        lathe(m, [(.045, .02), (.030, .08), (.022, .14), (.022, .64), (.060, .715)], 8, *STEEL, tone=times(BLACK, 1.2), smooth=40)
    for i in range(3):
        a = i * math.tau / 3 + .4
        with own(m, "foot", True):
            u, s = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0)) * .018
            p = [u * .03 + V((0, 0, .075)), u * .24 + V((0, 0, .02)), u * .24, u * .03]
            for f in ([p[0] - s, p[1] - s, p[1] + s, p[0] + s], [p[1] - s, p[2] - s, p[2] + s, p[1] + s], [p[3] - s, p[2] - s, p[1] - s, p[0] - s], [p[0] + s, p[1] + s, p[2] + s, p[3] + s]):
                m.flat(f, m.window(*STEEL, .05), times(BLACK, 1.1))
    for s, turn, off in ((-1, 90 + (14, -9)[v], (.03, -.04)[v]), (1, -90 + (-7, 21)[v], (-.02, .05)[v])):
        chair(m, s * (.555 if s * (v * 2 - 1) > 0 else .575), off, turn)
    cup(m, -.12, -.05, .747, handle=1)
    with own(m, "saucer", True):
        m.cap([V((-.12 + a, -.05 + b, .7475)) for a, b in circle(8, .068)], *CALM, tone=times(PORCELAIN, .95))
    if v == 0:
        cup(m, .13, .09, .747, handle=-1)
    else:
        pot(m, .08, .12, .747, .035, .07, (.16, .21, .24), 6)
        plant(m, .08, .12, .80, .07, .14, 5)
    for s in (-1, 1):                                             # feet of the chairs fill the box
        box(m, s * .81 - (.002 if s > 0 else 0), s * .81 + (.002 if s < 0 else 0), -.002, 0, 0, .002, BLACK, "f")
        box(m, -.002, 0, s * .36 - (.002 if s > 0 else 0), s * .36 + (.002 if s < 0 else 0), 0, .002, BLACK, "f")


@model("cafeCounter", "Kaffeetheke", "Café counter", "goods", [1.9, 1.52, .66], tris=(260, 1100))
def cafe_counter(m, v):
    # Boarded front on a recessed plinth, stone top that stands out for the guests. On it from the left: till, a glass
    # bell with cake, the espresso machine with warming cups, the grinder. The machine shows its back, as it does.
    setup(m, .6, .3)
    m.ground = True
    W = .93
    box(m, -W + .04, W - .04, .09, .58, 0, .10, BLACK, "flrb")
    n = 11
    for i in range(n):
        a = -W + 2 * W * i / n
        wood(m, a + .002, a + 2 * W / n - .002, .045, .06, .10, 1.06, times(OAK, .72 * m.rng.uniform(.88, 1.08)), "ft")
    quad(m, [(-W, .056, .10), (W, .056, .10), (W, .056, 1.06), (-W, .056, 1.06)], .02, (1, 0, 0))
    for s in (-1, 1):
        a, b = sorted((s * W, s * (W - .02)))
        wood(m, a, b, .045, .62, .10, 1.06, times(OAK, .72), "flrb")
    stone = (.48, .47, .45)
    box(m, -.95, .95, 0, .66, 1.06, 1.10, stone, "flrtbd")
    # till: a small screen on a foot
    box(m, -.82, -.58, .40, .44, 1.17, 1.34, BLACK, "fblrt")
    box(m, -.73, -.67, .42, .48, 1.10, 1.18, BLACK, "fblr")
    # cake on a stand under a bell: the bell is left out, its stand and the cut cake are there
    with m.at((-.28, .30, 1.10)):
        with own(m, "stand", True):
            lathe(m, [(.07, 0), (.018, .02), (.018, .09), (.16, .105), (.165, .115)], 12, *CALM, tone=PORCELAIN, smooth=40)
            m.cap([V((x, y, .115)) for x, y in circle(12, .165)], *CALM, tone=PORCELAIN)
        with own(m, "cake", True):
            pts = [(math.cos(a) * .13, math.sin(a) * .13) for a in [math.radians(20 + k * 29) for k in range(11)]]
            low, high = ([V((x, y, z)) for x, y in [(0, 0)] + pts] for z in (.116, .18))
            m.loft([low, high], *CALM, tone=lambda i, j: ((.20, .11, .06), (.30, .17, .09))[i], free=True)
            w = m.window(*CALM, .2)
            for a, b in zip(high[1:], high[2:]):
                m.flat([high[0], a, b], w, (.44, .36, .26), along=(1, 0, 0))
    # espresso machine
    steel_ = times(GALVANISED, 1.75)
    for x in (.10, .58):
        box(m, x - .02, x + .02, .22, .56, 1.10, 1.14, BLACK, "fblr")
    box(m, .05, .63, .20, .58, 1.14, 1.42, steel_, "fblrtd")
    box(m, .05 + .03, .63 - .03, .196, .20, 1.18, 1.36, times(WALNUT, .9), "f")
    box(m, .04, .64, .19, .59, 1.42, 1.435, times(steel_, .8), "fblrtd")
    for i in range(6):
        for k in range(2):
            x, d = .11 + i * .091, .28 + k * .10
            if (i, k) != (3, 1):
                cup(m, x, d, 1.436)
    # grinder with its funnel
    box(m, .73, .85, .32, .48, 1.10, 1.33, BLACK, "fblrt")
    with m.at((.79, .40, 1.33)):
        with own(m, "funnel", True):
            lathe(m, [(.045, 0), (.075, .11), (.075, .18), (.05, .19)], 8, *CALM, tone=(.16, .11, .075), smooth=40)
            m.cap([V((x, y, .19)) for x, y in circle(8, .05)], *CALM, tone=BLACK)


@model("cupShelf", "Tassenregal", "Shelf with cups", "goods", [1.9, 1.45, .26], tris=(260, 1500))
def cup_shelf(m, v):
    # Three oak boards on steel brackets on a tiled field: cups below where the hand goes, glasses and tins in the
    # middle, bottles and a few jars on top. Gaps where something is in use.
    setup(m, .5, .2)
    for i in range(6):                                            # glazed tiles behind, each row a shade different
        quad(m, [(-.95, .255, i * .24 + .003), (.95, .255, i * .24 + .003), (.95, .255, i * .24 + .237), (-.95, .255, i * .24 + .237)], times((.36, .40, .385), m.rng.uniform(.92, 1.08)), (1, 0, 0))
    quad(m, [(-.95, .2575, 0), (.95, .2575, 0), (.95, .2575, 1.45), (-.95, .2575, 1.45)], .12, (1, 0, 0))
    for z in (.10, .54, .98):
        wood(m, -.93, .93, .02, .25, z, z + .03, times(OAK, .85), "flrtd")
        for x in (-.72, .0, .72):
            box(m, x - .012, x + .012, .05, .25, z - .05, z, BLACK, "flrd")
    x = -.86
    while x < .87:                                                # cups, one on another in places
        if m.rng.random() < .86:
            c = m.rng.choice([PORCELAIN, PORCELAIN, PORCELAIN, (.34, .42, .43)])
            cup(m, x, .12, .131, .046, .07, c)
            if m.rng.random() < .45:
                cup(m, x + .004, .12, .185, .046, .07, c)
        x += m.rng.uniform(.112, .135)
    x = -.85
    while x < .85:
        r, h = m.rng.choice([(.040, .11), (.055, .17), (.055, .17), (.07, .13)])
        c = m.rng.choice([(.50, .53, .52), (.16, .10, .06), (.30, .26, .20), (.13, .20, .17), (.36, .14, .09)])
        if m.rng.random() < .85:
            with own(m, "tin", True):
                with m.at((x + r, .13, .571)):
                    lathe(m, [(r, 0), (r, h), (r * .9, h + .012)], 7, *CALM, tone=lambda i, j: times(c, (.7, 1, 1.2)[i]), smooth=60)
                    m.cap([V((a, b, h + .012)) for a, b in circle(7, r * .9)], *CALM, tone=times(c, .8))
        x += r * 2 + m.rng.uniform(.02, .07)
    x = -.84
    while x < .86:
        h = m.rng.uniform(.26, .32)
        c = m.rng.choice([(.05, .09, .06), (.17, .10, .05), (.30, .33, .32), (.09, .06, .05)])
        if m.rng.random() < .82:
            with own(m, "bottle", True):
                with m.at((x, .13, 1.011)):
                    lathe(m, [(.036, 0), (.036, h * .60), (.013, h * .76), (.013, h)], 6, *CALM, tone=lambda i, j: times(c, (.7, 1.1, 1.3, 1)[i]), smooth=60)
                    m.cap([V((a, b, h)) for a, b in circle(6, .013)], *CALM, tone=(.3, .25, .18))
        x += m.rng.uniform(.085, .15)
    box(m, -.001, .001, 0, .01, .7, .702, .1, "f")
    box(m, -.001, .001, .24, .26, 1.44, 1.45, .1, "f")


@model("pendantLamp", "Hängeleuchte", "Pendant lamp", "metal", [.34, 1.15, .34], axis="y", variants=2, tris=(40, 220))
def pendant_lamp(m, v):
    # Enamelled shade on its cable, white and bright inside. 0 bell, 1 flat plate shade.
    setup(m, .0, .1)
    c = ((.085, .12, .105), (.40, .33, .20))[v]
    glow = (1.0, .93, .74)
    prof = [(.17, 0), (.165, .012), (.120, .10), (.055, .165), (.030, .175), (.026, .23)] if v == 0 else [(.17, 0), (.168, .014), (.09, .055), (.040, .075), (.030, .13)]
    lathe(m, prof, 12, *STEEL, tone=lambda i, j: times(c, (1.6, 1.3, 1.0, 1.1, 1.3, 1.0)[i]), smooth=50)
    with own(m, "inside", True):
        ring = lambda r, z: [V((x, y, z)) for x, y in circle(12, r)][::-1]
        m.loft([ring(.168, .001), ring(.10, .08)], *STEEL, tone=lambda i, j: times(glow, (.82, 1)[i]), smooth=40)
        m.cap(ring(.10, .08), *STEEL, tone=glow)
    with own(m, "cable", True):
        m.loft([[V((x, y, z)) for x, y in circle(3, .005)] for z in (prof[-1][1] - .01, 1.13)], *STEEL, tone=BLACK, smooth=90)
    with own(m, "rose", True):
        lathe(m, [(.045, 1.12), (.045, 1.15)], 8, *STEEL, tone=(.42, .42, .40), smooth=40)
        m.cap([V((x, y, 1.12)) for x, y in circle(8, .045)][::-1], *STEEL, tone=.3)


# ---- bookshop and office -------------------------------------------------------------------------------------

def book_row(m, x0, x1, z, room_, d, tone=None, full=.97):
    """Spines side by side; a few lean, a few lie in a stack, now and then a gap."""
    w = m.window(*CALM, .3)
    x = x0
    family = m.rng.choice(COVERS)
    while x < x1 - .02:
        if m.rng.random() < .16:
            family = m.rng.choice(COVERS)
        u = m.rng.uniform(.018, .048)
        if x + u > x1:
            break
        h = room_ * m.rng.uniform(.66, .93)
        c = times(tone or (family if m.rng.random() < .45 else m.rng.choice(COVERS)), m.rng.uniform(.8, 1.15))
        e = m.rng.uniform(0, .025)
        if m.rng.random() < .035 and x + .2 < x1:                 # lying
            k, up = m.rng.randrange(2, 5), z
            for _ in range(k):
                t, q = m.rng.uniform(.02, .035), m.rng.uniform(.15, .19)
                c = times(m.rng.choice(COVERS), m.rng.uniform(.8, 1.15))
                m.flat([(x, d + e, up), (x + q, d + e, up), (x + q, d + e, up + t), (x, d + e, up + t)], w, [times(c, .8)] * 2 + [c] * 2, along=(1, 0, 0))
                m.flat([(x, d + e, up + t), (x + q, d + e, up + t), (x + q, d + .16, up + t), (x, d + .16, up + t)], w, times(c, .9), along=(1, 0, 0))
                up += t
            x += .2
            continue
        if m.rng.random() < 1 - full:
            x += m.rng.uniform(.05, .13)
            continue
        m.flat([(x, d + e, z), (x + u - .002, d + e, z), (x + u - .002, d + e, z + h), (x, d + e, z + h)], w, [times(c, .65)] * 2 + [c] * 2, along=(0, 0, 1))
        if z + h < 1.75:
            m.flat([(x, d + e, z + h), (x + u - .002, d + e, z + h), (x + u - .002, d + .2, z + h), (x, d + .2, z + h)], w, (.20, .188, .16), along=(0, 1, 0))
        x += u


@model("bookShelf", "Bücherregal", "Bookshelf", "goods", [1.0, 2.25, .30], variants=4, tris=(120, 1100))
def book_shelf(m, v):
    # Tall shelf of oak boards, full of spines; in each one a row with covers to the front. 3 is the shelf of an
    # office: files of one kind in the middle, boxes below, a few books above.
    setup(m, .5, .2)
    t = times(OAK, .62) if v != 3 else (.58, .575, .55)
    board = wood if v != 3 else (lambda m, *a: box(m, *a))
    with m.part("back"):
        quad(m, [(-.48, .285, .08), (.48, .285, .08), (.48, .285, 2.23), (-.48, .285, 2.23)], times(t, .22), (0, 0, 1))
    for s in (-1, 1):
        a, b = sorted((s * .5, s * .476))
        board(m, a, b, 0, .30, 0, 2.25, t, "flr")
    zs = [.08, .44, .80, 1.16, 1.52, 1.88, 2.226]
    for z in zs:
        board(m, -.476, .476, .005, .29, z, z + .024, t, "ftd")
    box(m, -.476, .476, .03, .29, 0, .08, times(t, .5), "f")
    w = m.window(*CALM, .3)
    shown = {0: 2, 1: 3, 2: 2}.get(v, -1)
    for i, (a, b) in enumerate(zip(zs, zs[1:])):
        z, high = a + .025, b - a - .03
        if i == shown:                                            # covers to the front, leaning back
            x = -.44
            while x < .30:
                q, h = m.rng.uniform(.15, .19), high * m.rng.uniform(.74, .88)
                c = m.rng.choice(COVERS)
                m.flat([(x, .06, z), (x + q, .06, z), (x + q, .12, z + h), (x, .12, z + h)], w, [times(c, .85)] * 2 + [c] * 2, along=(1, 0, 0))
                k = h * .58                                       # a paler field where the title would be
                m.flat([(x + q * .2, .0585 + .06 * k / h, z + k), (x + q * .8, .0585 + .06 * k / h, z + k), (x + q * .8, .0585 + .06 * (k + .05) / h, z + k + .05), (x + q * .2, .0585 + .06 * (k + .05) / h, z + k + .05)], w, times(c, 1.9), along=(1, 0, 0))
                x += q + m.rng.uniform(.03, .06)
        elif v == 3 and i in (2, 3, 4):                           # files, all of one make in two colours
            x = -.46
            while x < .36 - .1 * (i == 4):
                c = m.rng.choice([(.055, .06, .065), (.055, .06, .065), (.10, .14, .18)])
                m.flat([(x, .03, z), (x + .074, .03, z), (x + .074, .03, z + .315), (x, .03, z + .315)], w, [times(c, .7)] * 2 + [c] * 2, along=(0, 0, 1))
                m.flat([(x + .014, .0285, z + .17), (x + .060, .0285, z + .17), (x + .060, .0285, z + .28), (x + .014, .0285, z + .28)], w, (.52, .51, .47), along=(0, 0, 1))
                x += .079
        elif v == 3 and i < 2:
            for k in range(2):
                x = -.45 + k * .46
                if (i, k) != (1, 1):
                    box(m, x, x + .42, .03, .28, z, z + .27, (.34, .30, .24), "ftlr")
                    box(m, x + .17, x + .25, .028, .03, z + .15, z + .18, (.05, .05, .05), "f")
        elif v != 3 or i == 5:
            book_row(m, -.47, .47 if v != 3 else .1, z, high, .035, full=.975)


@model("bookTable", "Büchertisch", "Table with books", "goods", [1.5, 1.08, .78], tris=(160, 900))
def book_table(m, v):
    # Display table of a bookshop: stacks with one cover up, two books on small stands, a board with more below.
    setup(m, .5, .3)
    m.ground = True
    for x in (-.69, .64):
        for d in (.04, .69):
            wood(m, x, x + .05, d, d + .05, 0, .74, times(OAK, .7), "fblr")
    wood(m, -.75, .75, 0, .78, .74, .775, times(OAK, .85), "flrtb")
    wood(m, -.69, .69, .06, .72, .18, .20, times(OAK, .6), "ftb")
    w = m.window(*CALM, .3)

    def stack(x, d, z, n, turn):
        with m.at((x, d, z), turn):
            up = 0
            for i in range(n):
                q, l, h = m.rng.uniform(.062, .082), m.rng.uniform(.095, .12), m.rng.uniform(.018, .034)
                c = times(m.rng.choice(COVERS), m.rng.uniform(.85, 1.15))
                box(m, -q, q, -l, l, up, up + h, c, "flrb" + ("t" if i == n - 1 else ""))
                if i == n - 1:
                    quad(m, [(-q * .55, -l * .1, up + h + .0006), (q * .55, -l * .1, up + h + .0006), (q * .55, l * .5, up + h + .0006), (-q * .55, l * .5, up + h + .0006)], times(c, 1.8), (1, 0, 0))
                up += h
    for i in range(6):
        for k in range(2):
            if (i, k) not in ((2, 1), (4, 0)):
                stack(-.60 + i * .235 + m.vary(.015), .22 + k * .32 + m.vary(.02), .775, m.rng.randrange(1, 7), m.vary(7))
    for x, d in ((-.13, .55), (.34, .22)):                        # a book upright on a small stand
        c = m.rng.choice(COVERS)
        m.flat([(x - .08, d, .785), (x + .08, d, .785), (x + .08, d + .07, 1.02), (x - .08, d + .07, 1.02)], w, [times(c, .85)] * 2 + [c] * 2, along=(1, 0, 0))
        m.flat([(x + .08, d + .012, .785), (x - .08, d + .012, .785), (x - .08, d + .082, 1.02), (x + .08, d + .082, 1.02)], w, times(c, .6), along=(1, 0, 0))
        box(m, x - .05, x + .05, d - .03, d + .10, .775, .785, BLACK, "flrtb")
    for i in range(5):
        stack(-.55 + i * .27 + m.vary(.03), .38, .20, m.rng.randrange(3, 9), m.vary(5))
    box(m, -.001, .001, .38, .382, 1.078, 1.08, .1, "f")


@model("officeDesk", "Schreibtisch", "Desk with screen", "goods", [1.6, 1.26, 1.5], variants=2, tris=(160, 800))
def office_desk(m, v):
    # Desk 160 x 75 on two steel frames, screen, keyboard, lamp or papers, and behind it a chair on five castors,
    # turned as it was left. The front (d = 0) is the side of the screen's back.
    setup(m, .5, .3)
    m.ground = True
    top = (.52, .51, .48) if v else times(OAK, .85)
    (box if v else wood)(m, -.80, .80, 0, .75, .72, .745, top, "flrtbd")
    for x in (-.74, .70):
        for d in (.04, .67):
            box(m, x, x + .04, d, d + .04, 0, .72, BLACK, "fblr")
        box(m, x, x + .04, .08, .67, .68, .72, BLACK, "lrd")
    box(m, -.70, .70, .10, .115, .38, .70, times(top, .7), "fb")           # modesty panel
    a = (-.05, .22)[v]
    with m.at((a, .26, 0), (6, -11)[v]):                          # screen
        box(m, -.30, .30, -.02, .015, .88, 1.24, BLACK, "fblrtd")
        quad(m, [(.28, .0155, .90), (-.28, .0155, .90), (-.28, .0155, 1.22), (.28, .0155, 1.22)], [(.30, .36, .40)] * 2 + [(.52, .58, .62)] * 2, (1, 0, 0))
        box(m, -.03, .03, -.05, -.02, .745, 1.04, BLACK, "fblr")
        box(m, -.13, .13, -.10, .08, .745, .757, BLACK, "fblrt")
    box(m, a - .22, a + .22, .46, .59, .745, .762, (.10, .105, .11), "fblrt")
    if v == 0:
        box(m, .42, .66, .22, .52, .745, .80, (.50, .49, .45), "fblrt")     # paper
        cup(m, -.52, .42, .746)
        for p, q, r in (((-.62, .22, .75), (-.62, .30, 1.12), .008), ((-.62, .30, 1.12), (-.42, .36, 1.20), .007)):
            with own(m, "arm", True):
                p, q = V(p), V(q)
                e = (q - p).normalized()
                s = e.cross(V((0, 1, 0))).normalized()
                u = s.cross(e)
                m.loft([[k + s * x * r + u * y * r for x, y in circle(4, 1)] for k in (p, q)], *STEEL, tone=times(BLACK, 1.4), smooth=70)
        box(m, -.68, -.56, .16, .28, .745, .76, BLACK, "fblrt")
        with m.at((-.42, .36, 1.13)):
            with own(m, "shade", True):
                lathe(m, [(.07, 0), (.03, .07), (.015, .09)], 8, *STEEL, tone=times(BLACK, 1.3), smooth=40)
                m.cap([V((x, y, .004)) for x, y in circle(8, .068)][::-1], *STEEL, tone=(.95, .88, .70))
    else:
        for i in range(4):
            box(m, -.66 + i * .012, -.44 + i * .012, .12 + i * .01, .42 + i * .01, .745 + i * .018, .745 + (i + 1) * .018 - .002, times((.50, .49, .45), 1 - .08 * (i % 2)), "fblrt")
        pot(m, .66, .18, .745, .045, .08, (.42, .41, .39), 7)
        plant(m, .66, .18, .81, .11, .2, 7)
    cloth = ((.10, .13, .15), (.16, .16, .155))[v]
    with m.at((a + (.12, -.1)[v], 1.05, 0), (24, -38)[v]):        # chair, its back away from the desk
        for i in range(5):
            b = i * math.tau / 5 + .3
            with own(m, "star", True):
                u, s = V((math.cos(b), math.sin(b), 0)), V((-math.sin(b), math.cos(b), 0)) * .016
                p = [u * .02 + V((0, 0, .12)), u * .28 + V((0, 0, .07)), u * .28 + V((0, 0, .0)), u * .24 + V((0, 0, .0))]
                m.flat([p[0] - s, p[1] - s, p[1] + s, p[0] + s], m.window(*STEEL, .05), times(BLACK, 1.5))
                m.flat([p[1] - s, p[2] - s, p[2] + s, p[1] + s], m.window(*STEEL, .05), times(BLACK, 1.1))
                m.flat([p[3] - s, p[2] - s, p[1] - s, p[0] - s], m.window(*STEEL, .05), times(BLACK, 1.0))
                m.flat([p[0] + s, p[1] + s, p[2] + s, p[3] + s], m.window(*STEEL, .05), times(BLACK, 1.0))
        with own(m, "stem", True):
            m.loft([[V((x, y, z)) for x, y in circle(6, .025)] for z in (.10, .44)], *STEEL, tone=times(BLACK, 1.5), smooth=60)
        for (w_, d_, lo, hi, y0) in ((.235, .225, .44, .52, 0),):
            with own(m, "cushion", True):
                ring = lambda z, k: [V((x * w_ * k, y * d_ * k, z)) for x, y in ((.8, -1), (1, -.8), (1, .8), (.8, 1), (-.8, 1), (-1, .8), (-1, -.8), (-.8, -1))]
                m.loft([ring(lo, .92), ring(lo + .03, 1), ring(hi - .02, 1), ring(hi, .9)], "cloth", 70, tone=lambda i, j: times(cloth, (.5, .8, 1, 1.2)[i]), smooth=40)
                m.cap(ring(hi, .9), "cloth", 70, tone=times(cloth, 1.15))
        with m.at((0, .235, .60), 8, "X"):
            with own(m, "back", True):
                ring = lambda y, k: [V((x * .21 * k, y, .22 + z * .24 * k)) for x, z in ((.75, -1), (1, -.75), (1, .75), (.75, 1), (-.75, 1), (-1, .75), (-1, -.75), (-.75, -1))]
                rows = [ring(.055, .88), ring(.035, 1), ring(.012, 1), ring(-.005, .88)]
                m.loft(rows, "cloth", 70, tone=lambda i, j: times(cloth, (.9, 1, 1, 1.1)[i]), smooth=40)
                m.cap(rows[-1], "cloth", 70, tone=times(cloth, 1.1))
                m.cap(rows[0][::-1], "cloth", 70, tone=times(cloth, .9))
        box(m, -.03, .03, .225, .245, .46, .70, times(BLACK, 1.4), "fblr")
    box(m, -.001, .001, 1.498, 1.5, 0, .002, .1, "fb")
    box(m, -.001, .001, .6, .602, 1.258, 1.26, .1, "f")


@model("floorPlant", "Zimmerpflanze", "House plant on the floor", "goods", [.9, 1.6, .9], variants=2, tris=(60, 420))
def floor_plant(m, v):
    # 0 a rubber tree: three stems with broad leaves; 1 a palm with arching fronds. Both in a plain planter.
    setup(m, .4, .3)
    m.ground = True
    c = ((.40, .39, .365), (.16, .165, .17))[v]
    with own(m, "planter", True):
        sq = lambda z, a: [V((x * a, y * a, z)) for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
        m.loft([sq(0, .15), sq(.38, .175), sq(.38, .155), sq(.33, .15)], *CALM, tone=lambda i, j: times(c, (.75, 1.05, .8, .3)[i]), free=True)
        m.cap(sq(.33, .15), "earth", 60, tone=.35)
    green = ((.038, .075, .036), (.060, .100, .045))[v]
    for s in range(3 if v == 0 else 1):
        a = s * 2.1 + .5
        foot = V((math.cos(a) * .05, math.sin(a) * .05, .33))
        high = (1.02, .82, 1.18)[s] if v == 0 else .25
        head = foot + V((math.cos(a) * .12, math.sin(a) * .12, high))
        with own(m, "stem", True):
            m.loft([[p + V((x, y, 0)) for x, y in circle(4, r)] for p, r in ((foot, .012), (head, .007))], *CALM, tone=(.12, .085, .05), smooth=70)
        n = 9 if v == 0 else 13
        for i in range(n):
            q = (i + 1) / n
            p = foot.lerp(head, .25 + .75 * q) if v == 0 else head
            b = i * 2.4 + s + m.vary(.3)
            out, side = V((math.cos(b), math.sin(b), 0)), V((-math.sin(b), math.cos(b), 0))
            if v == 0:
                l, w_, rise = .25 * m.rng.uniform(.8, 1.15), .058, .10
                mid, tip = p + out * l * .5 + V((0, 0, rise)), p + out * l + V((0, 0, rise * .55))
            else:
                l, w_, rise = .36 * m.rng.uniform(.82, 1.0), .033, .78 * m.rng.uniform(.55, 1.0)
                mid, tip = p + out * l * .62 + V((0, 0, rise)), p + out * l + V((0, 0, rise * .72))
            t = times(green, m.rng.uniform(.7, 1.4))
            w = m.window("cloth", 80, .2)
            for f in ([p - side * .004, p + side * .004, mid + side * w_, mid - side * w_], [mid - side * w_, mid + side * w_, tip]):
                with own(m, "leaf", True):
                    m.flat(f, w, t, along=out)
                with own(m, "leaf", True):
                    m.flat(f[::-1], w, times(t, .75), along=out)
    for x, d, z in ((-.45, 0, 0), (.449, 0, 0), (0, -.45, 0), (0, .449, 0), (0, 0, 1.599)):
        box(m, x, x + .001, d, d + .001, z, z + .001, .1, "f")


# ---- entrances --------------------------------------------------------------------------------------------------

def letter_boxes(m, x0, d, z0, cols, rows, w=.30, h=.16, deep=.04):
    """Flat boxes of brushed metal, each with its flap, lock and a pale plate for the name. No writing."""
    for i in range(cols):
        for k in range(rows):
            x, z = x0 + i * w, z0 + k * h
            t = times(GALVANISED, m.rng.uniform(1.45, 1.6))
            box(m, x + .003, x + w - .003, d, d + deep, z + .003, z + h - .003, t, "flrtd")
            box(m, x + .03, x + w - .03, d - .002, d, z + h * .58, z + h * .80, times(t, .72), "ftd")
            box(m, x + .03, x + .12, d - .0015, d, z + h * .24, z + h * .40, (.60, .59, .55), "f")
            box(m, x + w - .055, x + w - .038, d - .003, d, z + h * .25, z + h * .37, BLACK, "f")


@model("recessEntrance", "Eingang zurückgesetzt", "Recessed entrance", "wall", [2.4, 3.25, 2.1], tris=(200, 1300))
def recess_entrance(m, v):
    # The door stands one metre back in the front, so nobody waits in the rain and no canopy is needed: a niche
    # lined with smooth concrete, a lamp in its ceiling, letter boxes and bells on its left side, a mat let into the
    # floor. One oak door with a long pane, a fixed light beside it and one above.
    setup(m, .8, .5)
    t = ANTHRACITE
    L, R, D, top, base = -1.04, 1.04, 1.0, 2.72, .12
    grey = (.47, .465, .45)
    w = pick("concrete", 420, 4, 1.3, 23)
    # lining: two sides, ceiling, floor; joints of the plates at door height
    for s in (-1, 1):
        x = s * 1.04
        for z0, z1 in ((base, 1.40), (1.412, top)):
            p = [(x, 0, z0), (x, D, z0), (x, D, z1), (x, 0, z1)]
            m.flat(p if s < 0 else p[::-1], w, [times(grey, k) for k in ((.95, .62, .62, .95) if s < 0 else (.95, .62, .62, .95)[::-1])], along=(0, 1, 0))
        p = [(x + s * .012, 0, 1.39), (x + s * .012, D, 1.39), (x + s * .012, D, 1.42), (x + s * .012, 0, 1.42)]
        quad(m, p if s < 0 else p[::-1], .08, (0, 1, 0))
        a, b = sorted((x, s * 1.2))
        box(m, a, b, 0, .05, 0, 3.25, t, "fr" if s < 0 else "fl")
    m.flat([(L, D, top), (R, D, top), (R, 0, top), (L, 0, top)], w, [times(grey, k) for k in (.62, .62, .95, .95)], along=(1, 0, 0))
    box(m, L, R, 0, .05, top, 3.25, t, "fd")                      # fascia of the same metal as the windows
    for x in (-.35, .35):
        box(m, x - .006, x + .006, -.002, 0, top, 3.25, times(t, .35), "f")
    box(m, L, R, 0, D, 0, base, (.34, .335, .32), "ft")
    box(m, L, R, 0, .035, base - .012, base + .001, (.20, .20, .195), "ft")
    box(m, -.52, .62, .44, .90, base + .0004, base + .0015, (.040, .042, .044), "t")
    for i in range(17):                                           # scraper bars of the mat
        x = -.50 + i * .0683
        box(m, x, x + .014, .45, .89, base + .0016, base + .006, times(GALVANISED, 1.1), "flrt")
    with own(m, "lamp", True):
        m.cap([V((x + .02, .5 - y, top - .004)) for x, y in circle(12, .14)], *CALM, tone=(1.0, .96, .84))
        m.cap([V((x + .02, .5 - y, top - .002)) for x, y in circle(12, .165)], *CALM, tone=(.10, .105, .11))
    with m.at((-1.04, 0, 0), 90):                                 # left side: letter boxes and bells
        letter_boxes(m, .12, -.045, .98, 2, 4, .30, .17, .045)
        bells(m, .87, 1.14, -.002, 4)
    # door front at D
    f0, f1 = D, D + .07
    box(m, L, L + .06, f0, f1, base, top, t, "fr")
    box(m, R - .06, R, f0, f1, base, top, t, "fl")
    box(m, L + .06, R - .06, f0, f1, top - .06, top, t, "fd")
    box(m, L + .06, R - .06, f0, f1, 2.30, 2.36, t, "ftd")
    box(m, .27, .33, f0, f1, base, 2.30, t, "flr")
    box(m, .33, R - .06, f0, f1, base, base + .16, times(t, 1.05), "ft")
    dx0, dx1 = L + .066, .264
    oak = times(OAK, .68)
    for a, b, c, e in ((dx0, dx0 + .16, base + .01, 2.292), (dx1 - .16, dx1, base + .01, 2.292), (dx0 + .16, dx1 - .16, base + .01, base + .36), (dx0 + .16, dx1 - .16, 2.14, 2.292)):
        wood(m, a, b, D + .012, D + .07, c, e, times(oak, m.rng.uniform(.92, 1.06)), "flrtd")
    box(m, dx0, dx1, D + .008, D + .012, base + .01, base + .13, times(GALVANISED, 1.3), "flt")      # kick plate
    box(m, dx1 - .095, dx1 - .065, D - .055, D - .028, .92, 1.72, times(BLACK, 1.2), "flrtd")
    for z in (1.02, 1.60):
        box(m, dx1 - .088, dx1 - .072, D - .03, D + .012, z, z + .016, times(BLACK, 1.2), "flrtd")
    box(m, dx1 - .050, dx1 - .030, D + .006, D + .012, 1.10, 1.16, times(GALVANISED, 1.5), "f")
    # Keeps the sun off the pane, which hangs at 1.09; it looks inwards.
    dim(m, L + .01, R - .01, D - .10, base + .02, top - .02)
    room(m, -1.16, 1.16, D + .07, 2.09, .11, 3.0, (.27, .25, .215), (.30, .28, .245), (.17, .155, .135), (.48, .47, .44), .6)
    for i in range(8):                                            # stairs going up at the back
        box(m, -.10, 1.15, 1.58 + i * .06, 2.085, .12 + i * .165, .12 + (i + 1) * .165, times((.30, .29, .28), 1 - i * .03), "ftl")
    box(m, -.12, -.09, 1.56, 1.60, .12, 1.05, BLACK, "flr")
    with own(m, "hand", True):
        m.loft([[p + V((a, 0, b)) for a, b in circle(4, .018)][::-1] for p in (V((-.105, 1.56, 1.06)), V((-.105, 2.05, 2.40)))], *STEEL, tone=times(WALNUT, .9), smooth=60)
    with own(m, "lamp2", True):
        m.cap([V((x - .5, 1.5 - y, 2.99)) for x, y in circle(10, .15)], *CALM, tone=(1.0, .95, .82))


@model("wallCanopy", "Betonvordach auf Wandscheibe", "Concrete canopy on a side wall", "wall", [2.52, 2.78, 1.63], tris=(60, 420))
def wall_canopy(m, v):
    # Cast in one piece: a slab 15 to 17 cm thick that rests on the two columns of the house and, in front, on a wall
    # 18 cm thick at the left, which also keeps the wind off the door. Marks of the formwork: joints of the boards
    # and the plugged holes of the ties. The slab falls to the left, there a spout throws the water clear.
    # d = 1.5 is the front of the columns, the tongue behind it fills the recess up to the door frame.
    setup(m, .6, .5)
    c = times(CONCRETE, .88)
    S = 1.5
    skin_ = lambda x, y, room_: pick("concrete", x, y, room_, 24)
    with m.part("slab"):
        w = skin_(300, 6, 1.2)
        x0, x1, lo, hi = -1.26, 1.26, 2.60, 2.77
        e = .012
        m.flat([(x0 + e, 0, lo + e), (x1 - e, 0, lo + e), (x1 - e, 0, hi - e), (x0 + e, 0, hi - e)], w, [times(c, .86)] * 2 + [times(c, .78)] * 2, along=(1, 0, 0))
        m.flat([(x0 + e, 0, hi - e), (x1 - e, 0, hi - e), (x1 - e, e, hi), (x0 + e, e, hi)], w, times(c, 1.1), along=(1, 0, 0))
        m.flat([(x0 + e, e, lo), (x1 - e, e, lo), (x1 - e, 0, lo + e), (x0 + e, 0, lo + e)], w, times(c, .6), along=(1, 0, 0))
        for s, x in ((-1, x0), (1, x1)):
            p = [(x, S, lo), (x, e, lo), (x, e, hi), (x, S, hi)]
            m.flat(p if s < 0 else p[::-1], w, times(c, .9), along=(0, 1, 0))
            p = [(x, e, lo), (x - s * e, 0, lo + e), (x - s * e, 0, hi - e), (x, e, hi)]
            m.flat(p if s < 0 else p[::-1], w, times(c, 1.05), along=(0, 0, 1))
        m.flat([(x0, e, hi), (x1, e, hi), (x1, S, hi), (x0, S, hi)], w, times(c, .72), along=(1, 0, 0))
        m.flat([(x0, S, lo), (x1, S, lo), (x1, .075, lo), (x0, .075, lo)], w, [times(c, .78)] * 2 + [times(c, .95)] * 2, along=(1, 0, 0))
        m.flat([(x0, .06, lo), (x1, .06, lo), (x1, e, lo), (x0, e, lo)], w, times(c, .95), along=(1, 0, 0))
        m.flat([(x0, .075, lo + .012), (x1, .075, lo + .012), (x1, .06, lo + .012), (x0, .06, lo + .012)], w, times(c, .2), along=(1, 0, 0))      # drip groove
        m.flat([(x1, S, lo), (x0, S, lo), (x0, S, hi), (x1, S, hi)], w, times(c, .6), along=(1, 0, 0))
    with m.part("tongue"):
        box(m, -1.03, 1.03, S - .01, 1.63, lo + .002, hi - .002, times(c, .8), "dt")
    for a, b, d0, d1, f in ((x0, x1, 0, .03, "fblrt"), (x0, x0 + .03, .03, S, "lrt"), (x1 - .03, x1, .03, S, "lrt")):
        with own(m, "cover", True):                               # folded sheet around the top
            box(m, a, b, d0, d1, hi, hi + .01, times(ZINC, .95), f)
    with m.part("wall"):
        a, b, d0, d1 = -1.20, -1.02, .14, S
        w = skin_(980, 4, 1.25)
        joints = [0, .62, 1.24, 1.86, lo]
        for z0, z1 in zip(joints, joints[1:]):
            k = m.rng.uniform(.95, 1.04)
            tone = [times(c, k * (.70 if z0 == 0 else .96))] * 2 + [times(c, k)] * 2
            g = .004
            m.flat([(a, d1, z0 + g), (a, d0 + e, z0 + g), (a, d0 + e, z1 - g), (a, d1, z1 - g)], w, tone, along=(0, 1, 0))
            m.flat([(b, d0 + e, z0 + g), (b, d1, z0 + g), (b, d1, z1 - g), (b, d0 + e, z1 - g)], w, [times(t_, .9) for t_ in tone], along=(0, 1, 0))
            m.flat([(a + e, d0, z0 + g), (b - e, d0, z0 + g), (b - e, d0, z1 - g), (a + e, d0, z1 - g)], w, tone, along=(0, 0, 1))
            m.flat([(a, d0 + e, z0 + g), (a + e, d0, z0 + g), (a + e, d0, z1 - g), (a, d0 + e, z1 - g)], w, [times(t_, 1.1) for t_ in tone], along=(0, 0, 1))
            m.flat([(b - e, d0, z0 + g), (b, d0 + e, z0 + g), (b, d0 + e, z1 - g), (b - e, d0, z1 - g)], w, [times(t_, 1.1) for t_ in tone], along=(0, 0, 1))
    with m.part("core"):                                          # closes the joints of the boards
        box(m, a + .006, b - .006, d0 + .006, d1, 0, lo, times(c, .34), "flr")
    for d in (.42, 1.16):
        for z in (.31, 1.55):
            for s, x in ((-1, a), (1, b)):
                with own(m, "tie", True):
                    ring = [V((x + s * .0008, d + p, z + q)) for p, q in circle(6, .016)]
                    m.cap(ring if s > 0 else ring[::-1], *CALM, tone=times(c, .38))
    with m.part("lamp"):
        box(m, -.20, .40, .74, .86, lo - .012, lo, {"f": .25, "l": .25, "r": .25, "t": .2, "b": .25, "d": (1.0, .95, .82)}, "flrbd")
    with m.part("spout"):
        box(m, x0 - .0, x0 + .05, 1.22, 1.30, hi - .05, hi - .005, times(ZINC, .7), "fbl")


@model("timberDoor", "Haustür mit Briefkästen", "House door with letter boxes", "wall", [1.96, 2.47, .9], tris=(160, 1100))
def timber_door(m, v):
    # Door of a house from the fifties: one painted wooden leaf with a narrow pane and milled grooves, beside it a
    # fixed part with six letter boxes below and glass above. Floor 12 cm above the ground.
    setup(m, .7, .4)
    t = (.56, .55, .51)                                           # frame, grey white
    green = (.105, .145, .125)
    base, mid = .12, .18
    box(m, -.98, .98, 0, .16, 0, base, (.27, .265, .25), "ft")
    box(m, -.98, -.905, 0, .14, base, 2.47, t, "fr")
    box(m, .905, .98, 0, .14, base, 2.47, t, "fl")
    box(m, -.905, .905, 0, .14, 2.395, 2.47, t, "fd")
    box(m, mid, mid + .065, 0, .14, base, 2.395, t, "flr")
    a, b, z0, z1 = -.900, mid - .005, base + .012, 2.390
    g0, g1 = -.20, -.02                                           # the pane in the leaf
    paint = lambda x0, x1, d0, d1, y0, y1, k=1.0, f="flrtd": block(m, (x0, d0, y0), (x1, d1, y1), "paint", 80, {s: times(green, k * {"f": 1, "l": .8, "r": .8, "t": 1.15, "d": .6, "b": .6}[s]) for s in f}, f)
    with m.part("leaf"):
        xs = [a, a + .115]
        while xs[-1] < g0 - .16:
            xs.append(xs[-1] + .113)
        xs[-1] = g0
        for x0, x1 in zip(xs, xs[1:]):                            # boards with a groove between them
            paint(x0 + .003, x1 - .003, .085, .13, z0 + .15, z1, m.rng.uniform(.94, 1.05), "flr")
    with m.part("leaf.2"):
        paint(g1, b, .085, .13, z0 + .15, z1, 1.0, "flr")
        paint(g0 - .003, g1, .085, .13, z1 - .16, z1, 1.0, "fd")
        paint(g0 - .003, g1, .085, .13, z0 + .15, z0 + .46, 1.0, "ft")
        paint(a, b, .078, .13, z0, z0 + .15, .9, "ft")            # weather board at the foot
    with m.part("grooves"):
        quad(m, [(a, .092, z0 + .15), (g0, .092, z0 + .15), (g0, .092, z1), (a, .092, z1)], .02, (0, 0, 1))
    steel_ = times(GALVANISED, 1.7)
    box(m, b - .085, b - .045, .070, .085, 1.02, 1.24, steel_, "flrtd")
    box(m, b - .20, b - .055, .032, .048, 1.165, 1.185, steel_, "flrtdb")      # lever handle
    box(m, b - .075, b - .058, .045, .072, 1.165, 1.185, steel_, "lrtd")
    # fixed part: glass above, boxes below
    s0, s1 = mid + .065, .905
    box(m, s0, s1, .03, .10, base, .62, t, "ft")
    box(m, s0, s1, .03, .10, 1.28, 1.34, t, "ftd")
    letter_boxes(m, s0 + .005, .020, .62, 2, 4, (s1 - s0 - .01) / 2, .165, .08)
    dim(m, g0 - .02, g1 + .02, .004, z0 + .60, z1)
    dim(m, s0, s1, .004, 1.50, 2.40)
    room(m, -.97, .97, .14, .89, .11, 2.46, (.29, .27, .23), (.33, .31, .265), (.17, .15, .13), (.46, .45, .42), .6)
    for i in range(7):
        box(m, -.05, .96, .52 + i * .05, .885, .12 + i * .165, .12 + (i + 1) * .165, times((.27, .26, .25), 1 - i * .03), "ftl")


# ---- trim of the rendered house ---------------------------------------------------------------------------------------

def surround(m, half, hole, band, patched):
    """Band of smooth render around three sides of an opening, edges rounded by the trowel. The picture runs along X
    everywhere, so that only the middle is stretched and the band keeps its width."""
    setup(m, .0, .1)
    c = (.86, .84, .78)
    o, i, top, low = half + band, half, hole + band, 0
    w = pick("plaster", 150, 40, .11, 60)
    e, d = .006, .005
    for s in (-1, 1):
        a, b = sorted((s * o, s * i))
        new = patched and s > 0
        zs = [low, .16, .17, hole] if new else [low, .10, hole]
        for z0, z1 in zip(zs, zs[1:]):
            k = 1.06 if new and z0 == low else .84 if z0 == low else .97
            t0, t1 = times(c, k * (.90 if z0 == low else 1)), times(c, k)
            m.flat([(a + e, d, z0), (b - e, d, z0), (b - e, d, z1), (a + e, d, z1)], w, [t0, t0, t1, t1], along=(1, 0, 0))
            m.flat([(a, .03, z0), (a + e, d, z0), (a + e, d, z1), (a, .03, z1)], w, times(c, .78), along=(1, 0, 0))
            m.flat([(b - e, d, z0), (b, .03, z0), (b, .03, z1), (b - e, d, z1)], w, times(c, .78), along=(1, 0, 0))
    xs = [-o, -i, .1, i, o]
    for x0, x1 in zip(xs, xs[1:]):
        m.flat([(x0, d, hole), (x1, d, hole), (x1, d, top - e), (x0, d, top - e)], w, times(c, .97), along=(1, 0, 0))
        m.flat([(x0, d, top - e), (x1, d, top - e), (x1, .03, top), (x0, .03, top)], w, times(c, 1.1), along=(1, 0, 0))
    m.flat([(-i + e, .03, hole), (i - e, .03, hole), (i - e, d, hole + .0001), (-i + e, d, hole + .0001)], w, times(c, .55), along=(1, 0, 0))
    for s in (-1, 1):
        p = [(s * o, .03, hole), (s * o, d, hole), (s * o, d, top - e), (s * o, .03, top)]
        m.flat(p if s < 0 else p[::-1], w, times(c, .78), along=(0, 0, 1))
    quad(m, [(-.001, 0, hole + .04), (0, 0, hole + .04), (0, 0, hole + .041), (-.001, 0, hole + .041)], c, (1, 0, 0))


@model("windowSurround", "Fensterfasche", "Window surround", "wall", [1.35, 1.555, .03], variants=2, tris=(16, 90))
def window_surround(m, v):
    # 10 cm wide, 2.5 cm thick, around a window 1.15 x 1.40 m; it ends at the lower edge of the metal sill.
    # 1 has a piece that was repaired after a knock.
    surround(m, .575, 1.455, .10, v == 1)


@model("doorSurround", "Türfasche", "Door surround", "wall", [1.80, 2.28, .03], tris=(16, 90))
def door_surround(m, v):
    # The same around a balcony door 1.60 x 2.18 m and, longer, around the door of the house.
    surround(m, .80, 2.18, .10, False)


# ---- plates with rain marks --------------------------------------------------------------------------------------------

def marks(items, base=lambda x, z: 1.0):
    """Dirt washed down a wall. items: (x, half width, top, length, strength): strongest at the top and in the middle."""
    def tone(x, z):
        k = base(x, z)
        for x0, half, top, run, s in items:
            if z <= top + 1e-6:
                k *= 1 - s * max(0, 1 - abs(x - x0) / half) * max(0, 1 - (top - z) / run) ** .8
        return k
    return tone


def cuts_for(items, lo, hi):
    """Where a wall has to be divided so that the marks can be seen on it."""
    xs, zs = set(), set()
    for x0, half, top, run, _ in items:
        xs |= {x0 - half, x0, x0 + half}
        zs |= {top, top - run * .45, top - run}
    return sorted(x for x in xs if lo[0] + .03 < x < hi[0] - .03), sorted(z for z in zs if lo[1] + .05 < z < hi[1] - .03)


SILLS = ([], [(-.94, .055, .745, .42, .17)], [(.90, .05, .745, .66, .20), (.70, .035, .745, .18, .10)], [(-.90, .045, .745, .15, .12), (.96, .05, .745, .33, .17)], [(-.33, .06, .745, .24, .10)])


@model("parapetPlate", "Brüstungsplatte mit Blech", "Parapet plate", "wall", [2.4, .8, .25], variants=5, tris=(40, 320))
def parapet_plate(m, v):
    # Precast plate between two columns: 2 cm of air at both ends, and the joint is open 6 cm deep down to a dark
    # strip. Drip groove below, folded metal sill on top. Rain runs off the sill where it hangs lowest, and that is
    # another place on every plate, or none.
    setup(m, .5, .10)
    half, face, deep, top = 1.030, .026, .088, .772
    items = SILLS[v]
    xc, zc = cuts_for(items, (-half, 0), (half, top))
    xs = sorted({-half, *(-.72, .72), half, *xc})
    zs = sorted({.020, .085, .735, top, *zc})
    zs = [z for i, z in enumerate(zs) if i == 0 or z - zs[i - 1] > .012]
    base = lambda x, z: .84 if z < .03 else .955 if z < .1 else .74 if z > .76 else .93 if z > .73 else 1
    tone = marks(items, base)
    with m.part("panel"):
        win = pick("plaster", 480, 0, .78, 64)
        patch(m, [[V((x, face, z)) for x in xs] for z in zs], win, lambda i, j: tone(xs[j], zs[i]))
        w = m.window("plaster", 64, .25)
        for s in (-1, 1):
            p = [(s * half, .25, 0), (s * half, face + .016, 0), (s * half, face, .020), (s * half, face, top), (s * half, .25, top)]
            for q in ([p[0], p[1], p[2]], [p[0], p[2], p[3], p[4]]):
                m.flat(q if s < 0 else q[::-1], w, .50, along=(0, 0, 1))
        under = [(face, .020), (face + .016, 0), (face + .040, 0), (face + .040, .012), (face + .052, .012), (face + .052, 0), (.25, 0)]
        for (d0, z0), (d1, z1), t in zip(under, under[1:], (.74, .58, .25, .25, .25, .50)):
            m.flat([(-half, d1, z1), (half, d1, z1), (half, d0, z0), (-half, d0, z0)], w, t, along=(1, 0, 0))
    with m.part("joint"):
        for s in (-1, 1):
            a, b = sorted((s * half, s * 1.2))
            quad(m, [(a, deep, 0), (b, deep, 0), (b, deep, .79), (a, deep, .79)], .10, (0, 0, 1))
        quad(m, [(1.2, .25, 0), (-1.2, .25, 0), (-1.2, .25, .8), (1.2, .25, .8)], .6, (1, 0, 0))
    with m.part("sill"):
        metal = pick("plaster", 170, 96, .5, 30)
        shape = [(.25, .800, .48), (.132, .800, .52), (.004, .787, .62), (0, .783, .72), (0, .757, .56), (.010, .755, .30), (face + .004, .762, .22)]
        for (d0, z0, t0), (d1, z1, t1) in zip(shape, shape[1:]):
            m.flat([(-1.2, d1, z1), (1.2, d1, z1), (1.2, d0, z0), (-1.2, d0, z0)], metal, [times((.96, .98, 1), t) for t in (t1, t1, t0, t0)], along=(1, 0, 0))


@model("pierPlate", "Stütze mit offener Fuge", "Column with an open joint", "wall", [.30, 3, .35], axis="y", variants=4, tris=(40, 260))
def pier_plate(m, v):
    # As facadePier, but the joint to the piece below is 2 cm high and 4.5 cm deep, with the grey filler at its
    # bottom. 1 and 2 have a mark of the rain below the joint, 3 is the piece under the parapet: there it is longest.
    setup(m, .5, .12)
    a, b, h, c = .15, .35, 3.0, .012
    ring = lambda z, e=0.0: [V((x, y, z)) for x, y in ((-a + e + c, e), (a - e - c, e), (a - e, e + c), (a - e, b - e * .1), (-a + e, b - e * .1), (-a + e, e + c))]
    rows = [(0, .045, .13), (.020, .045, .13), (.020, .008, .62), (.032, 0, .88), (.30, 0, .98)]
    drop = (0, .55, .28, 1.05)[v]
    rows += [(2.988 - drop, 0, 1.0), (2.988 - drop * .35, 0, .97)] if drop else []
    rows += [(2.988, 0, .88), (h, .008, .62)]
    side = (0, -1, 1, .3)[v]

    def tone(i, j):
        z, _, k = rows[i]
        if drop and j in (0, 1) and z > 2.988 - drop + .001:
            k *= 1 - (.16 if (side < 0) == (j == 0) else .07) * (1 - (2.988 - z) / drop if z < 2.988 else 1) * (1.25 if v == 3 else 1)
        return k

    m.loft([ring(z, e) for z, e, _ in rows], "plaster", 64, tone=tone, free=True)
    m.cap(ring(h, .008), "plaster", 64, tone=.5)
    m.cap(ring(0, .045)[::-1], "plaster", 64, tone=.3)


CAPS = ([(-1.13, .06, .5, .50, .24), (1.10, .05, .5, .30, .16)], [(-.52, .07, .5, .44, .15), (1.14, .05, .5, .5, .20)], [(1.12, .06, .5, .22, .15)], [(-1.14, .055, .5, .36, .18), (.24, .05, .5, .5, .17), (.40, .04, .5, .26, .10)])


@model("parapetWall", "Attika mit Regenspuren", "Parapet with rain marks", "wall", [2.4, .5, .28], variants=4, tris=(20, 240))
def parapet_wall(m, v):
    # Parapet plate, one per bay, 4 cm in front of the columns so that the rain drips clear of them. Water gets
    # through at the joints of the metal cover and where its drip edge is bent: each time at another place.
    setup(m, .5, .10)
    c = .010
    items = CAPS[v]
    xc, zc = cuts_for(items, (-1.19, 0), (1.19, .5))
    xs = sorted({-1.190, -.72, .72, 1.190, *xc})
    zs = sorted({c, .07, .50, *zc})
    skin(m, xs, zs, 0, marks(items, lambda x, z: .97 if z > .05 else .86))
    w = m.window("plaster", 64, .3)
    m.flat([(-1.190, c, 0), (1.190, c, 0), (1.190, 0, c), (-1.190, 0, c)], w, .62, along=(1, 0, 0))
    m.flat([(-1.2, .28, 0), (1.2, .28, 0), (1.2, c, 0), (-1.2, c, 0)], w, .48, along=(1, 0, 0))
    for s in (-1, 1):                                             # half of the joint to the next plate, open 5 cm deep
        p = [(s * 1.190, .05, 0), (s * 1.190, 0, c), (s * 1.190, 0, .5), (s * 1.190, .05, .5)]
        m.flat(p if s > 0 else p[::-1], w, .40, along=(0, 0, 1))
        a, b = sorted((s * 1.190, s * 1.2))
        quad(m, [(a, .05, 0), (b, .05, 0), (b, .05, .5), (a, .05, .5)], .10, (0, 0, 1))
    m.flat([(1.2, .28, 0), (-1.2, .28, 0), (-1.2, .28, .5), (1.2, .28, .5)], w, [.5, .5, .8, .8], along=(1, 0, 0))


RENDER = ([], [(-.605, .055, .80, .55, .17)], [(.605, .05, .80, .34, .15), (-.56, .04, .80, .13, .09)], [(.60, .065, .80, .80, .19)])


@model("rainedWall", "Putzwand mit Regenspuren", "Rendered wall with rain marks", "wall", [2.6, 2.8, .3], variants=4, tris=(40, 320))
def rained_wall(m, v):
    # Bay with a window 1.15 x 1.40 m. A sill leaks at one end, at both, or not at all.
    from pieces.modern import HOLE, rendered
    setup(m, .5, .14)
    items = RENDER[v]
    xc, zc = cuts_for(items, (-1.3, 0), (1.3, 2.8))
    rendered(m, [HOLE], 2.8, marks(items, lambda x, z: .985), xc, [z for z in zc if abs(z - .82) > .03] + ([.80] if items else []))


# ---- platform --------------------------------------------------------------------------------------------------------------

@model("deckSlab", "Terrassenplatte", "Large concrete slab", "stone", [1.0, .05, 1.0], variants=5, collider="box", tris=(10, 40))
def deck_slab(m, v):
    # Concrete slab 1 x 1 m on supports, 8 mm of air all round through which the rain falls. Only the tone differs,
    # and where the puddle dries last.
    setup(m, .0, .1)
    tone = ((.415, .410, .395), (.435, .428, .410), (.395, .390, .378), (.425, .415, .392), (.455, .450, .435))[v]
    e, z = .008, .05
    w = pick("concrete", (180, 730, 420, 1010, 1300)[v], 2, 1.0, 29)
    low = [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]
    top = [(x * (1 - 2 * e), y * (1 - 2 * e)) for x, y in low]
    for i in range(4):
        k = (i + 1) % 4
        along = (low[k][0] - low[i][0], low[k][1] - low[i][1], 0)
        m.flat([(*low[i], z - e), (*low[k], z - e), (*top[k], z), (*top[i], z)], w, times(tone, .62), along=along)
        m.flat([(*low[i], 0), (*low[k], 0), (*low[k], z - e), (*low[i], z - e)], w, times(tone, .4), along=along)
    mid = ((.06, -.12), (-.2, .1), (.15, .2), (-.05, -.05), (.22, -.18))[v]
    dark = (.94, .97, .91, .95, .98)[v]
    for i in range(4):
        k = (i + 1) % 4
        m.flat([(*top[i], z), (*top[k], z), (*mid, z)], w, [tone, tone, times(tone, dark)], along=(1, 0, 0))


@model("copingSeam", "Fuge im Randstein", "Seam in the edge stone", "stone", [.010, .10, .34], tris=(6, 20))
def coping_seam(m, v):
    # Elastic filler between two edge stones, a hair higher than the stone, as it swells in summer.
    setup(m, .0, .1)
    box(m, -.005, .005, 0, .34, 0, .10, (.13, .13, .128), "flrtb")


@model("deckDrain", "Bodenablauf", "Floor drain", "metal", [.34, .012, .34], tris=(30, 200))
def deck_drain(m, v):
    # Steel frame 34 x 34 cm with a grating of flat bars over the shaft.
    setup(m, .0, .1)
    iron = times(GALVANISED, 1.15)
    for a, b, c, d in ((-.17, -.145, 0, .34), (.145, .17, 0, .34), (-.145, .145, 0, .025), (-.145, .145, .315, .34)):
        box(m, a, b, c, d, 0, .012, iron, "fblrt")
    quad(m, [(-.145, .025, .001), (.145, .025, .001), (.145, .315, .001), (-.145, .315, .001)], (.008, .008, .009), (1, 0, 0))
    for i in range(9):
        x = -.130 + i * .0305
        box(m, x - .004, x + .004, .025, .315, .002, .010, times(iron, 1.1), "lrt")
    box(m, -.145, .145, .165, .175, .002, .0098, iron, "fbt")


@model("formPanel", "Deckenuntersicht", "Underside of a slab", "wall", [1.2, .02, 1.2], variants=3, tris=(2, 24))
def form_panel(m, v):
    # The print of a formwork board 120 x 120 in the underside of a slab, with a thin ridge at two sides.
    setup(m, .0, .1)
    c = times(CONCRETE, (.80, .76, .84)[v])
    w = pick("concrete", (200, 860, 1400)[v], 2, 1.2, 25)
    m.flat([(-.6, 1.2, .01), (.6, 1.2, .01), (.6, 0, .01), (-.6, 0, .01)], w, c, along=(1, 0, 0))
    box(m, -.6, .6, 0, .006, 0, .01, times(c, .8), "fbd")
    box(m, -.6, -.594, .006, 1.2, 0, .01, times(c, .8), "lrd")
    quad(m, [(0, .6, .02), (.001, .6, .02), (.001, .601, .02), (0, .601, .02)], c, (1, 0, 0))


@model("kerbSeam", "Fuge im Kantenstein", "Joint of an edging stone", "stone", [.008, .6, .09], tris=(6, 20))
def kerb_seam(m, v):
    # Open joint between two edging stones of one metre: a dark line over top and face.
    setup(m, .0, .1)
    box(m, -.004, .004, 0, .09, 0, .6, (.10, .098, .090), "ft")
    quad(m, [(.004, .089, 0), (-.004, .089, 0), (-.004, .09, .002), (.004, .09, .002)], .1, (1, 0, 0))

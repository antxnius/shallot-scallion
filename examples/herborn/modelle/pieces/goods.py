# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Containers: barrel and basket."""

import math

from pieces.timber import WOODS, skin, times
from toolkit.craft import circle, pole, ring_band, timber
from toolkit.finish import model
from toolkit.model import TAU, V


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


@model("barrel", "Fass", "Barrel", "goods", [.56, .8, .56], axis="y", collider="box", tris=(300, 800))
def barrel(m, v):
    # Twelve oak staves, bent and held by hoops of split willow, three at each end. The heads sit in
    # a groove a hand's breadth below the rim. The bung hole is where the belly is widest.
    n = 12
    belly = [(0, .228), (.10, .250), (.27, .268), (.53, .268), (.70, .250), (.80, .228)]
    m.grime = (.12, (.66, .63, .56))
    m.shade = .6

    def radius(z):
        for (a, r), (b, s) in zip(belly, belly[1:]):
            if z <= b:
                return r + (s - r) * (z - a) / (b - a)
        return belly[-1][1]

    def at(r, j, z):
        a = j / n * TAU
        return V((math.cos(a) * r, math.sin(a) * r, z))

    top_in, head = .024, .038
    with m.part("cask"):
        for j in range(n):
            # every stave gets one painted board, so the joints of the picture are the joints of the cask
            w = m.window("staves", 108, 0, row=16 * m.rng.randrange(4))
            wide, tone = 16 / w.density, .90 + m.vary(.09)
            for (z0, r0), (z1, r1) in zip(belly, belly[1:]):
                m.face([at(r0, j, z0), at(r0, j + 1, z0), at(r1, j + 1, z1), at(r1, j, z1)],
                       [w.uv(z0, 0), w.uv(z0, wide), w.uv(z1, wide), w.uv(z1, 0)], tone)
            r, q = belly[-1][1], belly[-1][1] - top_in
            m.face([at(r, j, .8), at(r, j + 1, .8), at(q, j + 1, .8), at(q, j, .8)], [w.uv(.9, 0), w.uv(.9, wide), w.uv(.92, wide), w.uv(.92, 0)], 1.0)
            m.face([at(q, j, .8), at(q, j + 1, .8), at(q, j + 1, .8 - head), at(q, j, .8 - head)], [w.uv(.8, 0), w.uv(.8, wide), w.uv(.76, wide), w.uv(.76, 0)], .75)
        # the heads: boards side by side
        for z, up in ((.8 - head, True), (0, False)):
            r = belly[-1][1] - (top_in if up else 0)
            ring = [at(r, j, z) for j in range(n)]
            if not up:
                ring = ring[::-1]
            w = m.window("staves", 108, 0, row=0)
            uv = [w.uv(p.x + 1, (p.y + r) * 64 / 108 / (2 * r)) for p in ring]
            i, k = 0, n - 1
            while k - i >= 3:
                m.face([ring[i], ring[i + 1], ring[k - 1], ring[k]], [uv[i], uv[i + 1], uv[k - 1], uv[k]], .92)
                i, k = i + 1, k - 1
    for h, z in enumerate((.034, .088, .142, .658, .712, .766)):
        with m.part(f"hoop.{h}"):
            a = [(j / n * TAU) for j in range(n)]
            pts = [V((math.cos(t), math.sin(t), 0)) * (radius(z) - .001) + V((0, 0, z)) for t in a]
            ring_band(m, pts, [V((math.cos(t), math.sin(t), 0)) for t in a], .038, .014, "twig", 140, tone=(.88, 1.0, .84, .86, 1.0, .92)[h])
    with m.part("bung"):
        a = -TAU / 4 + TAU / 24
        d = V((math.cos(a), math.sin(a), 0))
        r = .268 * math.cos(TAU / 24)
        pole(m, [d * (r - .01) + V((0, 0, .40)), d * (r + .026) + V((0, 0, .40))], [.024, .021], "fresh", 150, sides=6, caps=(False, True), tone=.9)
    m.joint("hoop.*", "cask")
    m.joint("bung", "cask")


def woven(m, n, wall, rim_at, tone=1.0, thick=.014):
    """Wall of willow on n uprights, smooth all round, outside and inside, with an uneven plaited rim.
    wall: (radius, height) from below; rim_at(j): height of the rim at upright j, its radius is that of the last ring."""
    def ring(r, z, last, inset=0.0):
        out = []
        for j in range(n):
            t = (j + .5) / n * TAU
            q = r * (1 + wobble[j] * min(1, z / .12)) - inset
            out.append(V((math.cos(t) * q, math.sin(t) * q, rim_at(j) if last else z)))
        return out
    wobble = [.012 * math.sin(2 * (j + .5) / n * TAU + .7) + m.vary(.006) for j in range(n)]
    outer = [ring(r, z, i == len(wall) - 1) for i, (r, z) in enumerate(wall)]
    inner = [ring(r, max(z, .016), i == len(wall) - 1, thick) for i, (r, z) in enumerate(wall)]
    shade = [m.rng.uniform(.92, 1.06) for _ in range(n)]
    with m.part("wall"):
        m.loft(outer, "wicker", 150, grain="around", tone=lambda i, j: tone * (.84 if i == 0 else 1) * shade[j % n], period=32, row=0, smooth=75)
        m.loft(inner[::-1], "wicker", 150, grain="around", tone=lambda i, j: tone * (.62 + .30 * (1 - i / (len(inner) - 1))), period=32, row=0, smooth=75)
        m.cap(outer[0][::-1], "wicker", 150, .8 * tone)
        m.cap(inner[0], "wicker", 150, .62 * tone)
    with m.part("rim"):
        mid = [(a + b) / 2 for a, b in zip(outer[-1], inner[-1])]
        rings = []
        for j, p in enumerate(mid):
            o = V((p.x, p.y, 0)).normalized()
            k = .0175 * (1 + (.10 if j % 2 else -.06) + m.vary(.04))          # the plait goes over and under
            rings.append([p + o * x + V((0, 0, y + .002)) for x, y in circle(5, k, .5)][::-1])
        m.loft(rings, "plait", 130, loop=True, tone=tone, smooth=60)
    return outer, inner


@model("basket", "Korb", "Basket", "goods", [.45, .3, .45], axis="y", variants=2, tris=(400, 960))
def basket(m, v):
    # Willow, woven around 24 uprights, plaited rim that rises at the handles and has lost its circle with the years.
    m.reach = .3
    n = 24
    low = (.232, .222)[v]
    rim = [low + .007 * math.cos(2 * (j + .5) / n * TAU) + .004 * math.sin(3 * (j + .5) / n * TAU + v) + m.vary(.0022) for j in range(n)]
    woven(m, n, ([(.146, 0), (.172, .045), (.190, .11), (.203, .17), (.203, low)], [(.158, 0), (.186, .05), (.202, .11), (.206, .165), (.196, low)])[v], lambda j: rim[j], (1, .9)[v])
    for s, name in ((1, "a"), (-1, "b")):
        with m.part("handle." + name):
            path = [(s * .196, -.085 * s, .20), (s * .208, -.078 * s, .256), (s * .2125, -.044 * s, .284), (s * .2135, 0, .290), (s * .2125, .044 * s, .284), (s * .208, .078 * s, .256), (s * .196, .085 * s, .20)]
            pole(m, path, .0115, "plait", 130, sides=6, tone=.95, caps=(False, False), up=(s, 0, 0), smooth=70)
    m.joint("*", "*")


# ---- what is for sale on the market ------------------------------------------------------------------------------

def ball(m, centre, r, strip, density, tone, n=8, squash=1.0, tilt=(0, 0), dent=.0, lump=.0, fine=True):
    """Fruit, tuber, roll: a soft ball, open below, where others or the tray hide it. fine: one band more, for those on top."""
    c = V(centre)
    levels = [(-.42, .91), (.28, .96), (.80, .58)] if fine else [(-.30, .95), (.48, .86)]
    knob = [1 + m.vary(lump) for _ in range(n)]
    rings = [[c + V((math.cos(t) * r * q * knob[j], math.sin(t) * r * q * knob[j], h * r * squash)) + V((tilt[0], tilt[1], 0)) * h * r for j, t in enumerate((k + .5) / n * TAU for k in range(n))] for h, q in levels]
    colour = tone if callable(tone) else (lambda i, j: times(tone, ((.66, .96, 1.06) if fine else (.70, 1.0))[i]))
    m.loft(rings, strip, density, grain="around", tone=colour, smooth=75)
    top = c + V((tilt[0] * r, tilt[1] * r, (1 - dent) * r * squash))
    w = m.window(strip, density, r)
    for j in range(n):
        a, b = rings[-1][j], rings[-1][(j + 1) % n]
        m.face([a, b, top], [w.uv(p.x - c.x + r, p.y - c.y + r) for p in (a, b, top)], [colour(len(levels) - 1, j)] * 2 + [times(colour(len(levels) - 1, j), .8 if dent else 1)], 75)
    return rings


HEAPS = [[.50, .115, .32], [.44, .11, .33], [.46, .10, .32]]


@model("greens", "Gemüse", "Vegetables", "goods", HEAPS, axis="x", variants=3, tris=(200, 920))
def greens(m, v):
    # Heaps for a stall, as they lie in a tray: 0 potatoes, 1 carrots in two bunches with their green, 2 apples.
    m.reach, m.shade, m.ground = .10, .85, False
    m.joint("*", "*")
    rng = m.rng
    if v == 0:
        spots = [(x, y, 0) for x in (-.195, -.10, .0, .10, .19) for y in (-.10, .0, .10)] + [(x, y, 1) for x, y in ((-.14, -.045), (-.05, .05), (.05, -.05), (.14, .04), (-.15, .06), (.0, -.005))]
        for i, (x, y, up) in enumerate(spots):
            r = rng.uniform(.041, .052)
            k = rng.uniform(.84, 1.08)
            with m.part(f"potato.{i}"), m.at((x + m.vary(.014), y + m.vary(.012), .036 + up * .050), rng.uniform(0, 180)):
                ball(m, (0, 0, 0), r, "plaster", 90, times((.50, .385, .225), k), n=7, squash=.80, tilt=(m.vary(.2), m.vary(.2)), lump=.10, fine=up > 0)
    elif v == 1:
        for b, (cx, turn) in enumerate(((-.10, 4), (.105, -7))):
            with m.at((cx, 0, 0), turn):
                for i, (x, z) in enumerate(((-.066, .020), (-.022, .020), (.024, .021), (.066, .020), (-.044, .055), (.002, .056), (.045, .055), (-.02, .085), (.022, .084))):
                    long, r = rng.uniform(.145, .175), rng.uniform(.0165, .0205)
                    lean = m.vary(.018)
                    with m.part(f"carrot.{b}.{i}"):
                        rings = [[V((x + px + lean * k, y, z + pz * .9 + .002)) for px, pz in circle(6, q)] for k, y, q in ((0, -.005, r * .62), (.1, -.018, r), (.5, -.018 - long * .5, r * .78), (1, -.018 - long * .86, r * .30))]
                        skin(m, rings, [list(range(6))], "plaster", 90, lambda a, j, s: times((.80, .30, .075), (.80, 1, .96, .82)[a]), smooth=70, axis=1)
                        m.cap(rings[0][::-1], "plaster", 90, (.34, .30, .10))
                        m.cap(rings[-1], "plaster", 90, (.60, .22, .06))
                for i in range(7):                       # the green, tied together
                    x = (i - 3) * .020
                    with m.part(f"leaf.{b}.{i}"):
                        reach, wide, z = rng.uniform(.12, .17), rng.uniform(.022, .032), .045 + .013 * (i % 3)
                        a, c = V((x * .55 - .010, -.006, z)), V((x * .55 + .010, -.006, z + .004))
                        d, e = V((x * 1.5 - wide, reach * .62, z + .020 + m.vary(.010))), V((x * 1.5 + wide, reach * .58, z + .012 + m.vary(.010)))
                        tip = V((x * 2.0 + m.vary(.01), reach, z - .012))
                        w = m.window("hay", 110, .07)
                        for pts in ([a, c, e, d], [d, e, tip]):
                            m.flat(pts, w, times((.34, .56, .16), rng.uniform(.8, 1.1)), along=(0, 1, 0))
                            m.flat([p - V((0, 0, .003)) for p in pts[::-1]], w, (.16, .28, .08), along=(0, 1, 0))
                with m.part(f"tie.{b}"):
                    pole(m, [(-.045, .004, .050), (0, .006, .092), (.045, .004, .050)], .005, "rope", 110, sides=4, tone=.8, cap="rope")
    else:
        for i, (x, y, up) in enumerate([(-.18 + .09 * a, -.11 + .11 * b, 0) for a in range(5) for b in range(3)] + [(-.135 + .09 * a, -.055 + .11 * b, 1) for a in range(4) for b in range(2)]):
            ripe = rng.random()
            skin_ = (.62, .16, .09) if ripe < .55 else (.60, .46, .13) if ripe < .8 else (.44, .50, .16)
            blush = rng.randrange(8)
            with m.part(f"apple.{i}"):
                ball(m, (x + m.vary(.005), y + m.vary(.005), .040 + up * .054), .0445, "plaster", 90,
                     lambda a, j, c=skin_, b=blush, up_=up: times(mix(c, (.62, .45, .14), .45 * max(0, math.cos((j % 8 - b) / 8 * TAU))), ((.72, 1, 1.0) if up_ else (.76, 1))[a]), n=8, squash=.90, tilt=(m.vary(.18), m.vary(.18)), dent=.16, fine=up > 0)


LOAVES = [[.27, .125, .26], [.42, .105, .15], [.34, .08, .26]]


@model("bread", "Brot", "Bread", "goods", LOAVES, axis="x", variants=3, tris=(120, 560))
def bread(m, v):
    # Baked on stone in a wood oven: 0 round loaf with a cross cut into it, 1 long loaf with slanting cuts, 2 a batch of rolls.
    m.reach, m.shade = .07, .8
    m.joint("*", "*")
    crust, pale, flour = (.43, .205, .082), (.72, .50, .27), (.80, .66, .48)
    if v == 0:
        n = 20
        rows = [(0, .100), (.018, .126), (.052, .133), (.085, .117), (.109, .083), (.120, .045)]
        cut = lambda j: j % 5 in (0, 4)
        rings = []
        for i, (z, r) in enumerate(rows):
            ring = []
            for j in range(n):
                t = (j + .5) / n * TAU
                near = cut(j) and i >= 3
                ring.append(V((math.cos(t) * r * (1 + .02 * math.sin(2 * t + 1)), math.sin(t) * r, z + (-.007 if near else .003 if i >= 3 else 0) + m.vary(.0012) * (i > 0))))
            rings.append(ring)
        with m.part("loaf"):
            def tone(i, j):
                if i < 2:
                    return times(crust, (.62, .88)[i])
                return pale if cut(j % n) and i >= 3 else mix(crust, flour, (.0, .0, .12, .38, .55, .50)[i])
            m.loft(rings, "plaster", 90, grain="around", tone=tone, smooth=60)
            m.cap(rings[0][::-1], "plaster", 90, times(crust, .5))
            top = V((0, 0, .118))
            w = m.window("plaster", 90, .1)
            for j in range(n):
                a, b = rings[-1][j], rings[-1][(j + 1) % n]
                m.face([a, b, top], [w.uv(p.x + .05, p.y + .05) for p in (a, b, top)], [tone(5, j), tone(5, j + 1), pale], 60)
    elif v == 1:
        n, rows = 12, 13
        rings = []
        for i in range(rows):
            q = -1 + 2 * i / (rows - 1)
            k = (1 - abs(q) ** 2.6) ** .5 if abs(q) < 1 else .0
            k = max(k, .16)
            ring = []
            for j in range(n):
                t = (j + .5) / n * TAU
                y, z = math.cos(t) * .073 * k, math.sin(t) * .052 * (.35 + .65 * k)
                lift = .007 * math.cos(i * math.pi) if 2 <= j <= 4 and 1 < i < rows - 2 else 0
                ring.append(V((q * .208 + .05 * math.cos(t) * (z > .01) * k, y, max(0, .050 + z + lift))))
            rings.append(ring)
        with m.part("loaf"):
            def tone(i, j):
                up = rings[i][j].z
                if up < .03:
                    return times(crust, .7)
                return pale if i % 2 and 2 <= j % n <= 4 and 1 < i < rows - 2 else mix(crust, flour, .30 if up > .08 else .10)
            skin(m, rings, [list(range(n))], "plaster", 90, lambda i, j, s: tone(i, j), smooth=60)
            m.cap(rings[0][::-1], "plaster", 90, times(crust, .8))
            m.cap(rings[-1], "plaster", 90, times(crust, .8))
    else:
        for i, (x, y, z) in enumerate([(-.115 + .077 * a + .03 * (b % 2), -.085 + .085 * b, .028) for a in range(4) for b in range(3)][:11] + [(-.06, -.03, .066), (.04, .035, .066)]):
            k = m.rng.uniform(.88, 1.14)
            with m.part(f"roll.{i}"):
                ball(m, (x, y, z), .043, "plaster", 90, lambda a, j, k=k: times(mix(crust, flour, ((0, .10, .40) if i > 10 else (.0, .30))[a]), k), n=8, squash=.68, lump=.03, fine=i > 10)


WARE = [[.205, .28, .165], [.27, .11, .27], [.22, .33, .22], [.26, .075, .26], [.135, .11, .095]]


@model("crockery", "Geschirr", "Pottery", "goods", WARE, axis="y", variants=5, tris=(120, 560))
def crockery(m, v):
    # Country pottery: red clay, thrown by hand, dipped into glaze up to a hand's breadth above the foot.
    # 0 jug, 1 bowl, 2 storage jar with a lid, 3 stack of plates, 4 mug. The glaze is pale, so that a tint can make it green, honey or blue.
    m.reach, m.shade = .12, .8
    m.joint("*", "*")
    clay, glaze, deep = (.58, .285, .175), (.80, .72, .56), (.50, .44, .33)
    n = 18

    def thrown(part, rows, colours, at=(0, 0, 0), spout=False, n=n):
        oval = m.rng.uniform(0, TAU)
        rings = []
        for i, (r, z) in enumerate(rows):
            ring = []
            for j in range(n):
                t = (j + .5) / n * TAU
                q = r * (1 + .008 * math.cos(2 * t + oval))
                lip = max(0, math.cos(t)) ** 8 * (.030 if spout and z > rows[-1][1] + .03 else 0)
                ring.append(V(at) + V((math.cos(t) * (q + lip), math.sin(t) * q, z + lip * .3)))
            rings.append(ring)
        run = [m.rng.uniform(-.5, .5) for _ in range(n)]                 # the glaze has run down unevenly
        with m.part(part):
            m.loft(rings, "plaster", 90, grain="around", tone=lambda i, j: times(colours[i], 1 + .03 * run[j % n]), smooth=50)
            m.cap(rings[0][::-1], "plaster", 90, times(clay, .5))
            m.cap(rings[-1], "plaster", 90, times(colours[-1], .8))
        return rings

    if v == 0:
        thrown("jug", [(.052, 0), (.060, .012), (.078, .070), (.081, .120), (.066, .180), (.049, .222), (.050, .252), (.056, .278), (.050, .276), (.044, .235)], [clay, clay, mix(clay, glaze, .7), glaze, glaze, glaze, glaze, times(glaze, 1.12), deep, times(deep, .5)], (.008, 0, 0), True)
        with m.part("handle"):
            pole(m, [(-.038, 0, .244), (-.074, 0, .250), (-.092, 0, .215), (-.086, 0, .160), (-.066, 0, .118)], [.012, .011, .010, .010, .013], "plaster", 90, sides=6, tone=glaze, up=(0, 1, 0), smooth=70, caps=(False, False))
    elif v == 1:
        thrown("bowl", [(.056, 0), (.060, .012), (.098, .045), (.126, .085), (.1335, .106), (.1285, .109), (.112, .078), (.070, .036), (.030, .027)], [clay, clay, mix(clay, glaze, .5), glaze, times(glaze, 1.12), times(glaze, 1.15), glaze, glaze, deep])
    elif v == 2:
        thrown("jar", [(.072, 0), (.080, .012), (.103, .090), (.109, .165), (.098, .225), (.080, .258), (.078, .272), (.087, .282), (.084, .289)], [clay, clay, mix(clay, glaze, .15), mix(clay, glaze, .9), glaze, glaze, times(glaze, .9), times(glaze, 1.1), glaze])
        thrown("lid", [(.088, .288), (.091, .294), (.070, .304), (.024, .311), (.016, .317), (.021, .328), (.012, .331)], [deep, glaze, glaze, glaze, deep, glaze, glaze])
    elif v == 3:
        for k in range(4):
            z = k * .0155
            last = k == 3
            rows = [(.075, z)] * (k in (0, 3)) + [(.118, z + .015), (.1285, z + .023), (.1275, z + .027)] + [(.090, z + .012), (.050, z + .010)] * last
            thrown(f"plate.{k}", rows, [clay] * (k in (0, 3)) + [mix(clay, glaze, .7), glaze, times(glaze, 1.12)] + [glaze, times(glaze, .92)] * last, (m.vary(.004), m.vary(.004), 0))
    else:
        thrown("mug", [(.036, 0), (.040, .010), (.043, .055), (.044, .103), (.0415, .108), (.038, .070)], [clay, mix(clay, glaze, .4), glaze, times(glaze, 1.1), glaze, deep], (.020, 0, 0))
        with m.part("handle"):
            pole(m, [(-.018, 0, .088), (-.046, 0, .086), (-.053, 0, .060), (-.044, 0, .034), (-.018, 0, .028)], .0072, "plaster", 90, sides=5, tone=glaze, up=(0, 1, 0), smooth=70, caps=(False, False))


BOLTS = [[.74, .125, .15], [.40, .21, .30]]
DYES = ((.86, .80, .68), (.20, .27, .36), (.50, .14, .10), (.60, .42, .16), (.28, .36, .22))


@model("fabric", "Stoffballen", "Cloth for sale", "goods", BOLTS, axis="x", variants=2, tris=(60, 360))
def fabric(m, v):
    # 0 linen rolled on a board, the loose end hangs out; pale, for a tint. 1 pile of folded cloths in five colours, folds to the front.
    m.reach, m.shade = .08, .85
    m.joint("*", "*")
    if v == 0:
        pale = (.92, .88, .80)
        def ring(x, k):
            pts = [(math.cos(t) * .061 * (1.06 if abs(math.sin(t)) < .6 else 1), .0605 + math.sin(t) * .0605) for t in ((j + .5) / 14 * TAU for j in range(14))]
            return [V((x + m.vary(.003), (y) * k - .008, (z - .0605) * k + .0605)) for y, z in pts]
        rings = [ring(-.37, .97), ring(-.36, 1), ring(0, 1.01), ring(.36, 1), ring(.37, .97)]
        with m.part("roll"):
            skin(m, rings, [list(range(14))], "cloth", 110, lambda i, j, s: times(pale, (.8, 1, 1, 1, .8)[i]), smooth=60)
            for loop in (rings[0][::-1], rings[-1]):                     # the layers show at the ends as a spiral
                mid = sum(loop, V()) / 14
                half = [mid.lerp(p, .55) for p in loop]
                w = m.window("cloth", 110, .13)
                for j in range(14):
                    q = (j + 1) % 14
                    m.flat([loop[j], loop[q], half[q], half[j]], w, times(pale, .78 if j % 2 else .62), along=(0, 1, 0))
                    m.flat([half[j], half[q], mid], w, times(pale, .44), along=(0, 1, 0))
        with m.part("end"):
            way = [(-.040, .112), (-.064, .075), (-.072, .030), (-.080, .004)]
            rows = [[V((x, y, z + (.003 * math.sin(x * 21) if i > 1 else 0))) for x in (-.355, -.12, .12, .35)] for i, (y, z) in enumerate(way)]
            w = m.window("cloth", 110, .16)
            for i in range(3):
                for k in range(3):
                    q = [rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]]
                    uv = [w.uv(p.x + .4, j) for p, j in zip(q, (.04 * i, .04 * i + .04, .04 * i + .04, .04 * i))]
                    m.face(q, uv, [times(pale, (1, 1.04, .98, .9)[i + (1 if t in (1, 2) else 0)]) for t in range(4)], 60)
                    m.face([p + V((0, .003, 0)) for p in q[::-1]], uv[::-1], times(pale, .6), 60)
    else:
        z = 0
        for k, dye in enumerate((DYES[1], DYES[0], DYES[2], DYES[3], DYES[0], DYES[4])):
            high = (.040, .032, .038, .030, .036, .034)[k]
            dx, dy, turn = m.vary(.010), m.vary(.006), m.vary(2.2)
            wide, deep = .186 - .003 * k, .136 - .002 * k
            with m.part(f"cloth.{k}"), m.at((dx, dy, z), turn):
                prof = [(-deep, high * .22), (-deep - .006, high * .5), (-deep, high * .80), (-deep + .02, high), (deep, high * .96), (deep, .0), (-deep + .02, .0)]
                loops = [[V((x, y, h + (.002 * math.sin(y * 30 + k) if 0 < i < 2 else 0))) for y, h in prof] for i, x in enumerate((wide, 0, -wide))]
                skin(m, loops, [[0, 1, 2, 3], [4], [5, 6]], "cloth", 110, lambda i, j, s: times(dye, .60 if s >= 4 else (.84, .94, 1.0, 1, 1, .8, .7)[j]), smooth=50)
                for loop in (loops[0][::-1], loops[-1]):
                    m.flat(loop, m.window("cloth", 110, .05), times(dye, .78), along=(0, 1, 0))
            z += high - .001


@model("tray", "Steige", "Tray", "goods", [.6, .13, .4], axis="x", variants=2, tris=(90, 260))
def tray(m, v):
    # Flat box of thin spruce boards for fruit and vegetables: four corner posts, two boards on each side, gaps in the floor.
    m.ground = False
    m.reach, m.shade = .15, .9
    m.joint("*", "*")
    wood = lambda k=1.0: times(WOODS["sawn"]["paint"], k * m.rng.uniform(.9, 1.06))
    board = lambda part, a, b, w, h, k=1.0: _board(m, part, a, b, w, h, wood(k))
    for s in (-1, 1):
        for t in (-1, 1):
            board(f"corner.{s}.{t}", (s * .276, t * .176, .004), (s * .276, t * .176, .13), .026, .026, .94)
        for k, z in enumerate((.036, .094)):
            drop = (.004 if v and s > 0 and k else 0)
            board(f"side.{s}.{k}", (-.299, s * .1945, z - drop), (.299, s * .1945, z + drop), .010, (.050, .046)[k])
            board(f"end.{s}.{k}", (s * .2945, -.189, z), (s * .2945, .189, z), .010, (.050, .046)[k], .96)
    for k, y in enumerate((-.140, -.047, .047, .140)):
        board(f"floor.{k}", (-.288, y, .010), (.288, y, .010), .080, .008, .80)


def _board(m, part, a, b, w, h, tone):
    with m.part(part):
        up = (1, 0, 0) if abs(a[2] - b[2]) > .05 else (0, 0, 1)
        timber(m, a, b, w, h, "paint", 80, up=up, chamfer=0, tone=tone)

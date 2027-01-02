# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Light things for streets and parks: trees with few leaves, bushes, hedges, lamps, parked cars, benches, a bus stop.

A town has hundreds of them, so every piece stays below 300 triangles and a tree below 600. Leaves are large
twigs around a dark heart, painted parts are white on the strip `paint` and get their colour in the kit."""

import math
import random

from mathutils import Vector as V

from pieces.city import box, easy, quad
from pieces.plants import BIRCH, BOUGH, HAZEL, LIME, OVAL, UP, leafy, scatter_dir, unit
from toolkit.finish import model

TAU = math.tau
DARK = (.030, .032, .035)


def sheen(m, pts, tone, along=(1, 0, 0), smooth=0, strip="paint"):
    """A painted face without any spots: all of it takes its colour from one place of the strip."""
    if not hasattr(m, "one_place"):
        m.one_place = m.window(strip, .4, .5)
    w, side = m.one_place, V(along)
    n = (V(pts[1]) - V(pts[0])).cross(V(pts[2]) - V(pts[0])).normalized()
    up = n.cross(side)
    m.face([V(p) for p in pts], [w.uv(.03 * V(p).dot(side) + .08, .03 * V(p).dot(up) + .08) for p in pts], tone, smooth)


def into(m, size, parts=None):
    """Brings the model exactly into its box. size: length, height, depth as in the finished file."""
    lo, hi = m.bounds()
    want = (size[0], size[2], size[1])
    for f in m.faces:
        f.points = [V(tuple((p[k] - (lo[k] + hi[k]) / 2) * want[k] / (hi[k] - lo[k]) if k < 2 else max(0, p[2]) * want[2] / hi[2] for k in range(3))) for p in f.points]


def ring(r, z, n, x=0, y=0, turn=.5):
    return [V((x + math.cos((i + turn) / n * TAU) * r, y + math.sin((i + turn) / n * TAU) * r, z)) for i in range(n)]


def tube(m, line, n, strip, tone=1.0, density=70):
    """line: (radius, height, x, y)."""
    rings = [ring(r, z, n, x, y) for r, z, x, y in line]
    m.loft(rings, strip, density, smooth=50, tone=tone if callable(tone) else lambda i, j: tone)


def heart(m, mid, rx, rz, tone, n=7, low=-.75):
    """The dark inside of a crown: no sky shows through its middle."""
    w = m.window("lichen", 40, .3)
    levels = [(low, math.sqrt(max(0, 1 - low * low)) * .92), (-.1, 1.0), (.55, .80), (.98, .15)]
    rows = [[mid + V((math.cos((i + .5 * (k % 2)) / n * TAU) * rx * r, math.sin((i + .5 * (k % 2)) / n * TAU) * rx * r, rz * h)) for i in range(n)] for k, (h, r) in enumerate(levels)]
    with m.part("heart"):
        for k, (a, b) in enumerate(zip(rows, rows[1:])):
            for i in range(n):
                j = (i + 1) % n
                for tri in ((a[i], a[j], b[i]), (a[j], b[j], b[i])) if k % 2 == 0 else ((a[i], a[j], b[j]), (a[i], b[j], b[i])):
                    t = tuple(c * (.55 + .45 * (k + 1) / 3) for c in tone)
                    m.face(list(tri), [w.uv(0, 0), w.uv(.5, 0), w.uv(.25, .25)], t, 0, [unit((p - mid) + V((0, 0, rz * .3))) for p in tri])
        m.face([rows[0][i] for i in (0, 2, 1)], [w.uv(0, 0), w.uv(.3, 0), w.uv(.1, .2)], tuple(c * .4 for c in tone), 0, [V((0, 0, -1))] * 3)


def crown(m, rng, mid, rx, rz, count, size, pictures, low=-.80, lumps=.14, shape=lambda h: 1.0, tint=(1, 1, 1), hang=0.0, dark=.50, loose=7, lit=False, swing=0.0):
    """Twigs on the skin of an egg, in three depths, turned to the light. shape: width of the egg by height (-1 to 1).
    swing: how far the twigs turn sideways. At the outline of a crown a twig that looks straight out is seen edge-on, as a stroke in the sky.
    lit: every leaf also takes light by the way it lies itself. Without that a leaf seen from behind shines pale against the sun."""
    gold = math.pi * (3 - math.sqrt(5))
    phase = [rng.uniform(0, TAU) for _ in range(4)]
    with m.part("leaves"):
        for i in range(count):
            h = 1 - (i + .5) / count * (1 - low)
            a = i * gold + rng.uniform(-.25, .25)
            c = math.sqrt(max(0, 1 - h * h))
            bulge = 1 + lumps * (math.sin(3 * a + phase[0] + 2.2 * h) * .6 + math.sin(2 * a + phase[1] - 3.1 * h) * .5 + math.sin(5 * h + phase[2]) * .25)
            deep = (1.0, .80, .92, .60)[i % 4]
            out = V((math.cos(a) * c, math.sin(a) * c, h))
            wide = shape(h) * bulge
            p = mid + V((out.x * rx * wide, out.y * rx * wide, out.z * rz * (1 + (bulge - 1) * .5))) * deep
            s = size * rng.uniform(.82, 1.18)
            turn = rng.uniform(-1.2, 1.2)
            flat = unit(V((-out.y, out.x, 0)) if c > .2 else V((1, 0, 0)))
            rise = unit(out.cross(flat) * (1 if out.cross(flat).z > 0 else -1))
            grow = unit(rise * (math.cos(turn) - hang) + flat * math.sin(turn) + out * rng.uniform(.15, .55))
            face = unit(out + scatter_dir(rng) * .62 + UP * .25)
            if swing:
                face = unit(out + flat * swing * rng.uniform(.75, 1.25) * (1 if i % 2 else -1) + scatter_dir(rng) * .25 + UP * .2)
            if loose and i % loose == 0:                          # a few short twigs grow straight out: more of them look like spikes
                s *= .7
                grow = unit(out + UP * rng.uniform(.0, .5) + scatter_dir(rng) * .35)
                face = unit(rise * .8 + scatter_dir(rng) * .7 + out * .25)
            # At the underside no twig lies flat: everybody on the ground would see it edge-on, as a black stroke. They are shorter and lean.
            under = max(0, min(1, (-h - .30) / .25))
            if under:
                s *= 1 - .28 * under
                grow = unit(grow * (1 - under) + (out * .5 + flat * math.sin(turn) + UP * .7) * under)
                face = unit(V((face.x, face.y, face.z * (1 - .7 * under))) + scatter_dir(rng) * .5 * under)
            roll, pic = rng.random(), pictures[-1][1]
            for q, one in pictures:
                roll -= q
                if roll <= 0:
                    pic = one
                    break
            sun = .5 + .5 * h
            light = (dark + (1 - dark) * sun ** .8) * (1.0 if deep > .9 else .80 if deep > .8 else .64) * rng.uniform(.90, 1.08)
            hue = (1.10, 1.0, .74) if rng.random() < .22 else (.90, 1.0, .96) if rng.random() < .3 else (1, 1, .92)
            n_ = unit(V((out.x, out.y, max(.12, out.z * .9 + .35))))
            first = len(m.faces)
            leafy(m, p - grow * s * .5, grow, face, s, pic, tuple(min(1, light * x * y) for x, y in zip(hue, tint)), lambda q, n_=n_: n_, flip=i % 2 == 0, width=1.0 if pic in (LIME, HAZEL) else 1.35)
            for f in m.faces[first:] if lit else ():
                own = (f.points[1] - f.points[0]).cross(f.points[2] - f.points[0]).normalized()
                f.normals = [unit((n_ if own.dot(n_) >= 0 else -n_) * .4 + own * .8)] * len(f.points)


def limbs(m, rng, start, mid, rx, rz, n, r, tone=(.72, .74, .66)):
    for i in range(n):
        a = (i + rng.uniform(.2, .8)) / n * TAU
        foot = V((0, 0, start + i * .22))
        tip = mid + V((math.cos(a) * rx * .72, math.sin(a) * rx * .72, rz * rng.uniform(-.1, .45)))
        bend = foot.lerp(tip, .5) + V((0, 0, .10 * rz))
        g = [(foot, r), (bend, r * .62), (tip, r * .2)]
        rows = []
        for p, q in g:
            d = unit(tip - foot)
            u = unit(d.cross(UP))
            w = u.cross(d)
            rows.append([p + u * q * math.cos(k / 3 * TAU) + w * q * math.sin(k / 3 * TAU) for k in range(3)])
        with m.part(f"limb.{i}"):
            m.loft(rows, "bark", 60, smooth=70, tone=lambda i, j: tone)


STREET = [[6.0, 8.4, 6.0], [6.6, 9.8, 6.6], [3.4, 6.4, 3.4], [4.6, 11.5, 4.6], [5.6, 6.2, 5.6], [8.6, 12.4, 8.6]]


def town_tree(m, v, fine=False):
    """A tree of a street or garden. fine: smaller and more twigs, for trees one walks past."""
    rng = random.Random(90 + v)
    m.reach, m.shade = .8, .15
    W, H, _ = STREET[v]
    clear = (3.1, 3.3, 2.5, 1.5, 1.9, 3.9)[v]
    r = (.155, .18, .065, .15, .12, .34)[v]
    rz, rx = (H - clear) / 2, W / 2
    mid = V((0, 0, clear + rz * .98))
    with m.part("trunk"):
        tube(m, [(r * 1.55, 0, 0, 0), (r * 1.08, .32, 0, 0), (r * .8, clear, .04, .02), (r * .25, clear + rz * 1.1, 0, 0)], 6, "bark", lambda i, j: (.74, .76, .68) if i else (.50, .55, .45), 60)
    limbs(m, rng, clear * .86, mid, rx, rz, (3, 3, 2, 0, 3, 3)[v] + (fine and v != 3), r * .42)
    tint = ((.96, 1, .90), (.98, 1, .86), (1, 1, .86), (.84, .92, .84), (1.0, 1, .82), (.80, .92, .76))[v]
    if fine:
        heart(m, mid + V((0, 0, rz * .08)), rx * (.28 if v == 3 else .46 if v == 5 else .36), rz * (.38 if v == 3 else .56 if v == 5 else .42), tuple(a * b for a, b in zip((.15, .22, .07), tint)), 6)
    shape = (lambda h: 1.0 - .18 * max(0, h), lambda h: 1.0 - .10 * max(0, h), lambda h: 1.0 - .25 * max(0, h), lambda h: 1.0 - .32 * max(0, h) + .0 * h, lambda h: 1.0, lambda h: 1.0 - .08 * max(0, h))[v]
    pics = (((.75, LIME), (.25, OVAL)), ((.6, HAZEL), (.4, LIME)), ((.3, OVAL), (.7, LIME)), ((.6, LIME), (.4, BIRCH)), ((.5, OVAL), (.5, HAZEL)), ((.7, HAZEL), (.3, LIME)))[v]
    many, size = (98, 98, 70, 96, 92, 100)[v], (1.95, 2.15, 1.16, 1.75, 1.72, 2.8)[v]
    crown(m, rng, mid, rx, rz, round(many * (6 if fine else 2.1)), size * (.42 if fine else .64), pics, shape=shape, tint=tint, lumps=(.15, .20, .14, .08, .20, .18)[v], low=-.78, loose=0, lit=True, swing=0 if fine else .6)
    if not fine:        # dark leaves inside: against the sky a smooth body would show between the large twigs, as a barrel
        crown(m, rng, mid + V((0, 0, rz * .05)), rx * .52, rz * .62, 22, size * .62, pics, tint=tuple(.62 * c for c in tint), lumps=.10, low=-.85, dark=.45, loose=0, lit=True, swing=.5)
    into(m, STREET[v])


@model("stTree", "Baum, leicht", "Light tree", "plant", STREET, axis="y", variants=6, collider="none", material="sheet-cut", tris=(300, 640))
def street_tree(m, v):
    """0 lime of a street, 1 maple, broad, 2 young tree, 3 slim hornbeam or poplar, 4 low tree of a garden, 5 old chestnut of a park."""
    town_tree(m, v)


@model("stStadtbaum", "Baum mit feinem Laub", "Tree with fine leaves", "plant", STREET, axis="y", variants=6, collider="none", material="sheet-cut", tris=(800, 1500))
def fine_tree(m, v):
    """The same six trees with smaller leaves, for streets and yards where one stands below them."""
    town_tree(m, v, True)


FIRS = [[5.4, 12.0, 5.4]]


@model("stFir", "Nadelbaum, leicht", "Light conifer", "plant", FIRS, axis="y", variants=1, collider="none", material="sheet-cut", tris=(100, 320))
def street_fir(m, v):
    """A full cone from top to bottom: wide hanging boughs on a green body, so that no sky shows through."""
    rng = random.Random(7)
    m.reach, m.shade = .6, .12
    W, H, _ = FIRS[0]
    with m.part("trunk"):
        tube(m, [(.24, 0, 0, 0), (.17, .5, 0, 0), (.13, 1.6, 0, 0)], 5, "bark", (.62, .60, .55), 60)
    w = m.window("lichen", 40, .3)
    body = [[V((math.cos((i + .5 * (k % 2)) / 7 * TAU) * r, math.sin((i + .5 * (k % 2)) / 7 * TAU) * r, z)) for i in range(7)] for k, (r, z) in enumerate([(W * .24, 1.3), (W * .115, H * .5), (.03, H * .86)])]
    with m.part("body"):
        for k, (a, b) in enumerate(zip(body, body[1:])):
            for i in range(7):
                j = (i + 1) % 7
                for tri in ((a[i], a[j], b[i]), (a[j], b[j], b[i])) if k % 2 == 0 else ((a[i], a[j], b[j]), (a[i], b[j], b[i])):
                    m.face(list(tri), [w.uv(0, 0), w.uv(.5, 0), w.uv(.25, .25)], tuple(c * (.7 + .3 * k) for c in (.13, .21, .12)), 0, [unit(V((p.x, p.y, .6))) for p in tri])
    with m.part("leaves"):
        rows = 12
        for k in range(rows):
            t = k / (rows - 1)
            z, reach, n = 1.9 + (H - 2.5) * t, W / 2 * (1 - t) ** .85 + .42, max(5, round(9 - 4 * t))
            for i in range(n):
                a = (i + .5 * (k % 2) + rng.uniform(-.22, .22)) / n * TAU
                out = V((math.cos(a), math.sin(a), 0))
                # The boughs hang like the tiles of a roof: seen from the side they cover the body to the tip.
                grow = unit(out + UP * (-.72 - .34 * t) + scatter_dir(rng) * .10)
                s = 1.28 * reach * rng.uniform(.88, 1.12)
                leafy(m, V((0, 0, z + .25 + rng.uniform(-.15, .15))) + out * reach * .04, grow, unit(UP * .75 + out), s, BOUGH, tuple(c * (.60 + .30 * t + .14 * rng.random()) for c in (.80, .96, .84)), lambda q, o=out: unit(o + UP * .8), flip=i % 2 == 0, width=2.3 if t < .7 else 1.7)
        for d in (V((1, 0, 0)), V((0, 1, 0))):
            leafy(m, V((0, 0, H - 1.15)), UP, d, 1.15, BOUGH, (.8, .95, .85), lambda q: UP, width=.8)
    into(m, FIRS[0])


FOREST = [[9.0, 13.5, 9.0], [7.6, 16.0, 7.6], [8.4, 10.0, 8.4], [5.6, 7.0, 5.6], [20.0, 14.0, 20.0]]


@model("stWaldbaum", "Waldbaum, sehr leicht", "Forest tree, very light", "plant", FOREST, axis="y", variants=5, collider="none", material="sheet-cut", tris=(70, 400))
def forest_tree(m, v):
    """For woods with thousands of trees: a trunk and a full crown of large sprays. 0 broad, 1 tall, 2 low crown that closes the view, 3 undergrowth,
    4 four trees grown together, for the inside of a wood: seen from above its roof is closed."""
    rng = random.Random(700 + v)
    m.reach, m.shade = .9, .12
    W, H, _ = FOREST[v]
    if v == 4:
        for i, (x, y) in enumerate(((-4.9, -4.5), (5.2, -4.8), (-4.4, 5.2), (4.9, 4.6))):
            h, rx, foot = H * (1 if i == 1 else rng.uniform(.80, .94)), rng.uniform(4.9, 5.5), rng.uniform(2.6, 3.8)
            rz, mid, tint = (h - foot) / 2, V((x, y, (h + foot) / 2)), ((.92, 1, .78), (.98, 1, .80), (.84, .97, .78), (.95, 1, .74))[i]
            with m.part(f"trunk.{i}"):
                tube(m, [(.34, 0, x, y), (.20, foot + .5, x + .1, y), (.10, foot + rz * 1.2, x, y)], 4, "bark", (.66, .66, .58), 60)
            crown(m, rng, mid, rx, rz, 24, 3.9, ((.6, LIME), (.4, HAZEL)), shape=lambda h: 1.0 - .12 * max(0, h), tint=tint, lumps=.12, low=-.70, dark=.56, loose=0, lit=True, swing=.5)
            crown(m, rng, mid, rx * .55, rz * .55, 7, 3.2, ((.6, LIME), (.4, HAZEL)), tint=tuple(.62 * c for c in tint), lumps=.05, low=-.8, dark=.5, loose=0, lit=True)
        into(m, FOREST[v])
        return
    clear = (3.4, 5.0, 1.3, .5)[v]
    rz, rx = (H - clear) / 2, W / 2
    mid = V((0, 0, clear + rz))
    r = (.26, .27, .20, .10)[v]
    with m.part("trunk"):
        tube(m, [(r * 1.4, 0, 0, 0), (r * .85, clear * .5 + .3, .05, 0), (r * .5, clear + rz * .8, 0, 0)], 5, "bark", (.66, .66, .58), 60)
    tint = ((.94, 1, .80), (.86, .97, .80), (1, 1, .82), (.92, 1, .76))[v]
    pics = (((.6, LIME), (.4, HAZEL)), ((.5, OVAL), (.5, LIME)), ((.6, HAZEL), (.4, OVAL)), ((.6, HAZEL), (.4, BIRCH)))[v]
    crown(m, rng, mid, rx, rz, (62, 60, 58, 40)[v], (2.8, 2.7, 2.6, 2.2)[v], pics, shape=lambda h: 1.0 - .14 * max(0, h), tint=tint, lumps=.16, low=-.80, dark=.56, loose=0, lit=True, swing=.85)
    if v == 3:          # one stands right beside it: leaves inside, no smooth body
        crown(m, rng, mid, rx * .5, rz * .55, 16, 1.9, pics, tint=tuple(.7 * c for c in tint), lumps=.1, low=-.9, dark=.42, loose=0, lit=True)
    else:               # leaves inside too, up to the top, or the crown looks hollow against the sky
        crown(m, rng, mid + V((0, 0, rz * .16)), rx * .66, rz * .70, 20 if v < 2 else 16, 2.5, pics, tint=tuple(.8 * c for c in tint), lumps=.05, low=-.75, dark=.5, loose=0, lit=True)
        crown(m, rng, mid + V((0, 0, rz * .10)), rx * .34, rz * .48, 9, 2.1, pics, tint=tuple(.55 * c for c in tint), lumps=.05, low=-.9, dark=.5, loose=0, lit=True)
        # Small and high: branches run up into the leaves, nobody sees a closed body from below.
        limbs(m, rng, clear * .9, mid, rx, rz, 3, r * .5, (.60, .60, .52))
    into(m, FOREST[v])


@model("stWipfel", "Baumkronen, fern", "Tree crowns, far away", "plant", [[21.0, 12.0, 21.0]] * 4, axis="y", variants=4, collider="none", material="sheet-cut", tris=(70, 190))
def far_crowns(m, v):
    """Four crowns grown together, for the far part of a wood: turned at will they make a closed roof without rows. 1 with a fir. 2 and 3 are the same
    with smaller leaves, for where real trees stand in front of them."""
    fine, v = v > 1, v % 2
    rng = random.Random(930 + v)
    m.ground, m.reach, m.shade = False, .9, 0
    for i, (x, y) in enumerate(((-5.2, -4.6), (5.4, -5.0), (-4.6, 5.4), (5.0, 4.8))):
        h = 12 * (1 if i == 1 else rng.uniform(.80, .94))
        if v == 1 and i == 1:
            # A closed green cone with boughs on it: without the body single storeys would float in the sky.
            w = m.window("lichen", 40, .3)
            foot, tip = ring(1.0, 1.2, 5, x, y), V((x, y, h * .97))
            with m.part("fir"):
                for q in range(5):
                    tri = (foot[q], foot[(q + 1) % 5], tip)
                    m.face(list(tri), [w.uv(0, 0), w.uv(.5, 0), w.uv(.25, .25)], [(.09, .14, .08), (.09, .14, .08), (.12, .18, .10)], 0, [unit(V((p.x - x, p.y - y, .8))) for p in tri])
                for k in range(5):
                    for j in range(5 if k < 3 else 4):
                        a, t = (j + .5 * (k % 2)) / (5 if k < 3 else 4) * TAU, k / 4
                        out = V((math.cos(a), math.sin(a), 0))
                        leafy(m, V((x, y, 3.4 + (h - 3.9) * t)), unit(out + UP * (-.9 - .35 * t)), unit(UP * .7 + out), 4.3 - 2.9 * t, BOUGH, tuple(c * (.50 + .30 * t) for c in (.70, .88, .76)), lambda q, o=out: unit(o + UP * .8), flip=j == 1, width=2.3 if t < .8 else 1.6)
            continue
        rx, rz = rng.uniform(4.9, 5.6), h * .40
        mid = V((x, y, h - rz))
        tint = ((.92, 1, .78), (.98, 1, .80), (.84, .97, .78), (.95, 1, .72))[(i + v) % 4]
        w = m.window("lichen", 40, .3)          # the dark inside, six faces
        belt = [mid + V((math.cos(q / 3 * TAU) * rx * .55, math.sin(q / 3 * TAU) * rx * .55, 0)) for q in range(3)]
        with m.part(f"heart.{i}"):
            for q in range(3):
                one, two = belt[q], belt[(q + 1) % 3]
                for tri in ((one, two, mid + V((0, 0, rz * .55))), (two, one, mid - V((0, 0, rz * .15)))):
                    m.face(list(tri), [w.uv(0, 0), w.uv(.5, 0), w.uv(.25, .25)], (.19, .28, .09), 0, [unit((p - mid) + V((0, 0, rz * .2))) for p in tri])
        crown(m, rng, mid, rx, rz, 18 if fine else 11, 3.6 if fine else 4.9, ((.6, LIME), (.4, HAZEL)), shape=lambda h: 1.0 - .12 * max(0, h), tint=tint, lumps=.10, low=-.25, dark=.50, loose=0, lit=True)
    low = m.bounds()[0][2]
    for f in m.faces:
        f.points = [p - V((0, 0, low)) for p in f.points]
    into(m, (21.0, 12.0, 21.0))


@model("stKorn", "Korn, dicht", "Grain, dense", "plant", [1.3, .95, 1.1], axis="x", variants=1, collider="none", material="sheet-cut", tris=(16, 48))
def grain(m, v):
    """A broad sheaf of standing grain: rows of it grow into one another."""
    from pieces.plants import FINE, LUSH
    rng = random.Random(77)
    m.reach, m.shade = .3, .10
    with m.part("leaves"):
        for i in range(16):
            a = rng.uniform(0, math.pi)
            face = V((math.cos(a), math.sin(a), 0))
            foot = V((((i * .618) % 1 - .5) * .95, ((i * .382 + .2) % 1 - .5) * .75, -.02))
            leafy(m, foot, unit(UP + V((rng.uniform(-.16, .16), rng.uniform(-.16, .16), 0))), face, rng.uniform(.78, .96), FINE if i % 4 else LUSH, tuple(rng.uniform(.86, 1.0) * c for c in (1, 1, 1)), lambda q, f=face: unit(UP + f * .3), flip=i % 2 == 0, width=1.25)
    into(m, (1.3, .95, 1.1))


@model("stGras", "Hohes Gras, leicht", "Tall grass, light", "plant", [[1.3, .42, 1.1], [1.1, .30, 1.1]], axis="x", variants=2, collider="none", material="sheet-cut", tris=(12, 40))
def light_grass(m, v):
    """An uneven patch of grass for wide meadows."""
    from pieces.plants import FINE, LUSH
    rng = random.Random(87 + v)
    m.reach, m.shade = .2, .10
    size = ((1.3, .42, 1.1), (1.1, .30, 1.1))[v]
    with m.part("leaves"):
        for i in range(12):
            a = rng.uniform(0, math.pi)
            face = V((math.cos(a), math.sin(a), 0))
            q = rng.uniform(.05, .46)
            b = i * 2.4
            foot = V((math.cos(b) * q, math.sin(b) * q, -.015))
            leafy(m, foot, unit(UP + V((math.cos(b), math.sin(b), 0)) * .35), face, size[1] * rng.uniform(.75, 1.25) * (1.25 - q), LUSH if i % 3 else FINE, tuple(rng.uniform(.84, 1.0) * c for c in (1, 1, .92)), lambda q_, f=face: unit(UP * 1.4 + f * .3), flip=i % 2 == 0, width=1.35)
    into(m, size)


SHRUBS = [[1.7, 1.5, 1.7], [2.6, 2.3, 2.4], [1.3, .8, 1.3]]


@model("stBush", "Strauch, leicht", "Light bush", "plant", SHRUBS, axis="y", variants=3, collider="none", material="sheet-cut", tris=(40, 240))
def street_bush(m, v):
    """0 round, 1 tall and loose, 2 low."""
    rng = random.Random(40 + v)
    m.reach, m.shade = .5, .2
    W, H, _ = SHRUBS[v]
    mid = V((0, 0, H * .46))
    heart(m, mid, W * .22, H * .30, (.18, .26, .08), 6, -.9)
    crown(m, rng, mid, W / 2, H * .54, (58, 66, 42)[v], (.74, 1.06, .56)[v], (((.6, LIME), (.4, OVAL)), ((.7, HAZEL), (.3, BIRCH)), ((1, OVAL),))[v], low=-.9, lumps=.2, tint=((.94, 1, .84), (.98, 1, .80), (.90, 1, .88))[v], dark=.42)
    into(m, SHRUBS[v])


@model("stHedge", "Hecke, leicht", "Light hedge", "plant", [[2.0, 1.2, .8]] * 2, axis="x", variants=2, collider="none", material="sheet-cut", tris=(40, 200))
def street_hedge(m, v):
    """Two metres of a cut hedge; a dark box with leaves on it."""
    rng = random.Random(60 + v)
    m.reach, m.shade = .4, .2
    w = m.window("lichen", 50, .3)
    with m.part("inside"):
        x, y, z, c = 1.0, .30, 1.06, (.11, .17, .05)
        for q, k in (([(-x, -y, 0), (x, -y, 0), (x, -y, z), (-x, -y, z)], .8), ([(x, y, 0), (-x, y, 0), (-x, y, z), (x, y, z)], .8), ([(-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)], 1), ([(x, -y, 0), (x, y, 0), (x, y, z), (x, -y, z)], .7), ([(-x, y, 0), (-x, -y, 0), (-x, -y, z), (-x, y, z)], .7)):
            m.face([V(p) for p in q], [w.uv(0, 0), w.uv(1, 0), w.uv(1, .3), w.uv(0, .3)], tuple(k * a for a in c))
    with m.part("leaves"):
        def leaf(p, out, s, k):
            a = rng.uniform(-1.3, 1.3)
            flat = V((1, 0, 0))
            rise = unit(out.cross(flat)) if abs(out.z) > .9 else UP
            grow = unit(rise * math.cos(a) + flat * math.sin(a) + out * rng.uniform(.1, .4))
            hue = (1.06, 1, .74) if rng.random() < .25 else (.92, 1, .88)
            n_ = unit(out + UP * .45)
            leafy(m, p - grow * s * .5, grow, unit(out + scatter_dir(rng) * .3), s, HAZEL if rng.random() < .6 else LIME, tuple(k * rng.uniform(.9, 1.05) * q for q in hue), lambda q: n_, flip=rng.random() < .5)
        for side in (-1, 1):
            for i in range(11):
                leaf(V(((i * .7549 + .1) % 1 * 1.5 - .75, side * .345, .12 + .95 * ((i * .5698 + .2) % 1))), V((0, side, 0)), .70, .52 + .36 * ((i * .5698 + .2) % 1))
        for i in range(7):
            leaf(V(((i * .7549 + .3) % 1 * 1.5 - .75, ((i * .5698) % 1 - .5) * .62, 1.11)), UP, .66, .95)
    into(m, (2.0, 1.2, .8))


@model("stReed", "Uferstauden, leicht", "Light bank plants", "plant", [[1.5, .9, 1.1], [1.7, 1.25, 1.2]], axis="x", variants=2, collider="none", material="sheet-cut", tris=(12, 80))
def reeds(m, v):
    rng = random.Random(80 + v)
    m.reach, m.shade = .3, .2
    from toolkit.layout import CELLS
    with m.part("leaves"):
        for i in range(8):
            a = rng.uniform(0, TAU)
            p = V((rng.uniform(-.5, .5), rng.uniform(-.32, .32), 0))
            h = rng.uniform(.65, 1.0) * (.9, 1.25)[v]
            m.card(p, V((math.cos(a) * .25, math.sin(a) * .25, 1)), V((math.sin(a), -math.cos(a), 0)), .75, h, ("grass" if i % 3 or v == 0 else "flower", 0), tuple(rng.uniform(.75, 1.0) * q for q in ((.95, 1, .62) if i % 2 else (.80, 1, .66))), lambda q: unit(UP + V((math.cos(a), math.sin(a), 0)) * .3), .12, i % 2 == 0)
    into(m, ([1.5, .9, 1.1], [1.7, 1.25, 1.2])[v])


# ---- cars --------------------------------------------------------------------------------------------

CARS = [[4.20, 1.48, 1.78], [4.72, 1.50, 1.82], [5.06, 2.03, 1.96]]


def car(v):
    """Side view of the body and of the cabin: (x, z), from the front over the top to the back. x grows to the rear."""
    if v == 0:
        return [(-2.02, .20), (-2.07, .40), (-2.03, .64), (-1.88, .76), (-1.05, .93), (-.9, .955), (1.80, 1.0), (1.97, .90), (2.07, .62), (2.05, .34), (1.98, .22)], [(-1.06, .93), (-.28, 1.40), (.25, 1.475), (1.15, 1.46), (1.50, 1.38), (1.86, .99)], (-1.30, 1.27), .315
    if v == 1:
        return [(-2.26, .19), (-2.32, .40), (-2.28, .62), (-2.10, .74), (-1.14, .90), (-.98, .93), (2.12, .98), (2.24, .88), (2.325, .60), (2.30, .34), (2.22, .22)], [(-1.16, .90), (-.30, 1.39), (.35, 1.48), (1.50, 1.49), (1.86, 1.42), (2.17, .97)], (-1.42, 1.40), .32
    return [(-2.40, .22), (-2.50, .42), (-2.46, .78), (-2.30, .92), (-1.72, 1.10), (-1.6, 1.13), (2.40, 1.13), (2.46, 1.0), (2.49, .62), (2.48, .36), (2.44, .24)], [(-1.75, 1.08), (-1.02, 1.82), (-.55, 1.98), (1.6, 2.02), (2.32, 1.98), (2.45, 1.10)], (-1.62, 1.50), .34


def sides(v):
    w = CARS[v][2] / 2
    return lambda z, top=False: w * .985 - ((z - .93) * .34 if v < 2 else (z - 1.08) * .11) * (1 if top else 0)


@model("stCar", "Auto, Lack", "Car, paint", "town", CARS, axis="x", variants=3, collider="box", tris=(40, 240))
def car_body(m, v):
    """Parked car without a brand: 0 small, 1 estate, 2 van. Front at -x. Only what is painted."""
    easy(m)
    m.shade = 0
    body, cabin, _, _ = car(v)
    wide = sides(v)

    def skin(line, name, tone, top):
        at = lambda z: wide(z, top)
        with m.part(name):
            for (x, z), (x2, z2) in zip(line, line[1:]):
                a, b = at(z), at(z2)
                up = .97 if abs(z2 - z) < abs(x2 - x) else .86
                sheen(m, [(x, a, z), (x, -a, z), (x2, -b, z2), (x2, b, z2)], tone * up, (0, 1, 0), 32)
            mid = (sum(p[0] for p in line) / len(line), sum(p[1] for p in line) / len(line))
            loop = line + [line[0]]
            for (x, z), (x2, z2) in zip(loop, loop[1:]):
                for s in (-1, 1):
                    q = [(mid[0], s * at(mid[1]), mid[1]), (x, s * at(z), z), (x2, s * at(z2), z2)]
                    if abs((x - mid[0]) * (z2 - mid[1]) - (x2 - mid[0]) * (z - mid[1])) < 1e-4:
                        continue
                    sheen(m, q if s > 0 else q[::-1], tone * .95, (1, 0, 0), 0)
    skin(body, "body", 1.0, False)
    skin(cabin, "cabin", 1.0, True)
    with m.part("shadow"):                    # the dark below a car; it also keeps the box of both halves the same
        X, Z, Y = CARS[v]
        quad(m, [(-X / 2, -Y / 2, 0), (X / 2, -Y / 2, 0), (X / 2, Y / 2, 0), (-X / 2, Y / 2, 0)], (.02, .02, .022), density=.4)


@model("stCarDark", "Auto, Scheiben und Räder", "Car, glass and wheels", "town", CARS, axis="x", variants=3, collider="none", tris=(60, 300))
def car_dark(m, v):
    easy(m)
    body, cabin, axles, r = car(v)
    wide = sides(v)

    def at(z):
        return wide(z, True)

    glass = (.34, .38, .42)
    with m.part("glass"):
        def pane(x, z, x2, z2, t=.10):
            a, b = at(z) - t, at(z2) - t
            n = V((-(z2 - z), 0, x2 - x)).normalized() * .012
            quad(m, [V(p) + n for p in ((x, a, z), (x, -a, z), (x2, -b, z2), (x2, b, z2))], glass, "glass", (0, 1, 0), 4)
        (x0, z0), (x1, z1) = cabin[0], cabin[1]
        pane(x0 + (x1 - x0) * .10, z0 + (z1 - z0) * .10, x0 + (x1 - x0) * .97, z0 + (z1 - z0) * .97)
        (x1, z1), (x0, z0) = cabin[-2], cabin[-1]
        pane(x1 + (x0 - x1) * .08, z1 + (z0 - z1) * .08, x1 + (x0 - x1) * .62, z1 + (z0 - z1) * .62, .14)
        top, low = cabin[2][1] - .12, body[5][1] + .05
        ends = [(cabin[0][0] + .30, cabin[1][0] + .18), (cabin[-1][0] - .28, cabin[-2][0] - .10)]
        cuts = (0, .36, .70, 1) if v < 2 else (0, .30)
        for t0, t1 in zip(cuts, cuts[1:]):
            g = .012
            lo = [ends[0][0] + (ends[1][0] - ends[0][0]) * t for t in (t0 + g, t1 - g)]
            hi = [ends[0][1] + (ends[1][1] - ends[0][1]) * t for t in (t0 + g, t1 - g)]
            for s in (-1, 1):
                q = [(lo[0], s * (at(low) + .012), low), (lo[1], s * (at(low) + .012), low), (hi[1], s * (at(top) + .012), top), (hi[0], s * (at(top) + .012), top)]
                quad(m, q if s < 0 else q[::-1], glass, "glass", (1, 0, 0), 4)
    w = CARS[v][2] / 2
    with m.part("wheels"):
        for x in axles:
            for s in (-1, 1):
                n, y, yi = 10, s * (w - .002), s * (w - .22)
                o = [V((x + math.cos(i / n * TAU) * r, 0, r + math.sin(i / n * TAU) * r)) for i in range(n)]
                mid = V((x, y, r))
                for i in range(n):
                    a, b = o[i], o[(i + 1) % n]
                    k = .62
                    ra, rb = mid + (a - V((x, 0, r))) * k, mid + (b - V((x, 0, r))) * k
                    A, B = V((a.x, y, a.z)), V((b.x, y, b.z))
                    for q, t in (([A, B, rb, ra], (.020, .020, .022)), ([ra, rb, mid], (.42, .43, .45) if i % 2 else (.16, .165, .17))):
                        m.flat(q if s < 0 else q[::-1], m.window("paint", .4, .3), t, (1, 0, 0))
                    if b.z < r * 1.1 or a.z < r * 1.1:
                        q = [A, V((a.x, yi, a.z)), V((b.x, yi, b.z)), B]
                        quad(m, q if s < 0 else q[::-1], (.018, .018, .02), density=.4)
    with m.part("bumper"):
        x, z = body[1]
        for s, tone, lamp in ((-1, DARK, (.80, .82, .82)), (1, DARK, (.50, .018, .014))):
            X = (body[1][0] if s < 0 else body[-3][0]) + s * .012
            q = [(X, -w * .80, .24), (X, w * .80, .24), (X, w * .80, .40), (X, -w * .80, .40)]
            quad(m, q if s > 0 else q[::-1], tone, along=(0, 1, 0), density=.4)
            zl = body[2][1] if s < 0 else body[-4][1]
            for e in (-1, 1):
                X2 = X - s * .02
                q = [(X2, e * w * .58, zl - .03), (X2, e * w * .93, zl - .03), (X2 - s * .05, e * w * .93, zl + .13), (X2 - s * .05, e * w * .58, zl + .13)]
                q = [(p[0] + s * .035, p[1], p[2]) for p in q]
                quad(m, q if s * e > 0 else q[::-1], lamp, along=(0, 1, 0), density=.4)
        quad(m, [(-body[-3][0], w * .9, .20), (body[-3][0], w * .9, .20), (body[-3][0], -w * .9, .20), (-body[-3][0], -w * .9, .20)], (.01, .01, .01), density=.4)
    # The glass does not reach the roof, the wheels not the bumpers: hairs at the edges keep the box of both halves the same.
    X, Z, Y = CARS[v]
    with m.part("aerial"):
        for s in (1, -1):
            q = [(X * .30, 0, Z - .10), (X * .30 + .012, 0, Z - .10), (X * .30 + .012, 0, Z)]
            m.flat([V(p) for p in (q if s > 0 else q[::-1])], m.window("paint", 20, .1), DARK, (0, 0, 1))
        m.flat([V((-.1, 0, 0)), V((.1, 0, 0)), V((0, .1, 0))], m.window("paint", 20, .1), DARK, (1, 0, 0))
        for x in (-X / 2, X / 2):
            m.flat([V(p) for p in ((x, -.2, .28), (x, .2, .28), (x, 0, .30))], m.window("paint", 20, .1), DARK, (0, 1, 0))
        for y in (-Y / 2, Y / 2):
            m.flat([V(p) for p in ((axles[0] - .1, y, .30), (axles[0] + .1, y, .30), (axles[0], y, .32))], m.window("paint", 20, .1), DARK, (1, 0, 0))


# ---- small things of a street ------------------------------------------------------------------------

@model("stLamp", "Straßenleuchte, leicht", "Light street lamp", "town", [[1.5, 6.5, .30]], axis="y", variants=1, tris=(40, 160))
def lamp(m, v):
    """A mast with a flat head that reaches over the road: the road lies at +x."""
    easy(m)
    with m.part("mast"):
        tube(m, [(.085, 0, 0, 0), (.085, 1.1, 0, 0), (.055, 1.15, 0, 0), (.040, 6.30, 0, 0)], 6, "paint", lambda i, j: (.26, .27, .28))
        box(m, -.03, 1.0, -.03, .03, 6.28, 6.34, (.26, .27, .28), "fbtdlr")
    with m.part("head"):
        box(m, .72, 1.42, -.15, .15, 6.33, 6.5, (.30, .31, .32), "fbtlr")
        quad(m, [(.72, .15, 6.33), (1.42, .15, 6.33), (1.42, -.15, 6.33), (.72, -.15, 6.33)], (.85, .84, .76))


@model("stBench", "Bank, leicht", "Light bench", "town", [[1.8, .82, .57]], axis="x", variants=1, collider="box", tris=(40, 160))
def bench(m, v):
    """Looks to the front."""
    easy(m)
    with m.part("iron"):
        for x in (-.68, .68):
            m._part = f'iron.0.{x}'
            box(m, x - .03, x + .03, -.26, .20, .38, .42, DARK, "flrbtd")
            m._part = f'iron.1.{x}'
            box(m, x - .03, x + .03, -.26, -.21, 0, .38, DARK, "flrb")
            m._part = f'iron.2.{x}'
            box(m, x - .03, x + .03, .16, .22, 0, .42, DARK, "flrb")
            m._part = f'iron.3.{x}'
            box(m, x - .03, x + .03, .22, .26, .40, .80, DARK, "flrb")
    with m.part("wood"):
        for y in (-.31, -.15, .01):
            box(m, -.9, .9, y, y + .13, .42, .455, (.95, .92, .86), "fbtdlr", "wood")
        for z in (.54, .70):
            box(m, -.9, .9, .19, .225, z, z + .12, (.95, .92, .86), "fbtdlr", "wood")


@model("stBin", "Papierkorb, leicht", "Light litter bin", "town", [[.42, .95, .42]], axis="y", variants=1, collider="box", tris=(20, 90))
def bin_(m, v):
    easy(m)
    with m.part("bin"):
        tube(m, [(.17, 0, 0, 0), (.20, .10, 0, 0), (.21, .74, 0, 0), (.23, .78, 0, 0), (.23, .82, 0, 0), (.10, .95, 0, 0)], 8, "paint", lambda i, j: .95)
        m.flat([p for p in ring(.10, .95, 8)][:4], m.window("paint", 30, .2), .9, (1, 0, 0))
        r = ring(.10, .95, 8)
        m.flat([r[0], r[3], r[4], r[7]], m.window("paint", 30, .2), .9, (1, 0, 0))
        m.flat([r[4], r[5], r[6], r[7]], m.window("paint", 30, .2), .9, (1, 0, 0))


@model("stShelter", "Wartehäuschen, leicht", "Light bus shelter", "town", [[4.0, 2.5, 1.6]], axis="x", variants=1, collider="none", tris=(60, 280))
def shelter(m, v):
    """Open to the front. Steel, glass and a bench."""
    easy(m)
    steel, glass = (.12, .125, .13), (.80, .88, .90)
    with m.part("steel"):
        for x in (-1.92, -.66, .66, 1.92):
            box(m, x - .035, x + .035, .66, .73, 0, 2.38, steel, "flrb")
        for x in (-1.92, 1.92):
            box(m, x - .035, x + .035, -.52, -.45, 0, 2.38, steel, "flrb")
        box(m, -2.0, 2.0, -.8, .8, 2.38, 2.5, (.34, .35, .36), "fblrtd")
        for z in (.28, 2.2):
            box(m, -1.92, 1.92, .68, .71, z, z + .05, steel, "fbtd")
    with m.part("glass"):
        for a, b in ((-1.88, -.70), (-.62, .62), (.70, 1.88)):
            quad(m, [(a, .69, .33), (b, .69, .33), (b, .69, 2.2), (a, .69, 2.2)], glass, "glass", (1, 0, 0), 30)
            quad(m, [(b, .70, .33), (a, .70, .33), (a, .70, 2.2), (b, .70, 2.2)], glass, "glass", (1, 0, 0), 30)
        for x in (-1.92, 1.92):
            quad(m, [(x - .003, .66, .33), (x - .003, -.45, .33), (x - .003, -.45, 2.2), (x - .003, .66, 2.2)], glass, "glass", (0, 1, 0), 30)
            quad(m, [(x + .003, -.45, .33), (x + .003, .66, .33), (x + .003, .66, 2.2), (x + .003, -.45, 2.2)], glass, "glass", (0, 1, 0), 30)
    with m.part("seat"):
        box(m, -1.3, 1.3, .18, .56, .44, .48, (.95, .9, .82), "fbtdlr", "wood")
        for x in (-1.1, 1.1):
            box(m, x - .03, x + .03, .34, .40, 0, .44, steel, "flrb")


@model("stStop", "Haltestellenschild", "Bus stop sign", "town", [[.46, 2.9, .12]], axis="y", variants=1, tris=(20, 120))
def stop(m, v):
    """A pole with a round sign; nothing is written on it."""
    easy(m)
    with m.part("pole"):
        tube(m, [(.035, 0, 0, 0), (.035, 2.88, 0, 0)], 5, "paint", (.45, .46, .47))
    for s in (-1, 1):
        with m.part("sign"):
            for r, y, tone in ((.23, .05, (.02, .22, .08)), (.185, .056, (.85, .60, .02))):
                o = [V((math.cos((i + .5) / 12 * TAU) * r, s * y, 2.67 + math.sin((i + .5) / 12 * TAU) * r)) for i in range(12)]
                for a, b, c, d in ((0, 1, 2, 3), (0, 3, 4, 11), (4, 5, 10, 11), (5, 6, 9, 10), (6, 7, 8, 9)):
                    q = [o[a], o[b], o[c], o[d]]
                    m.flat(q if s < 0 else q[::-1], m.window("paint", 30, .3), tone, (1, 0, 0))
        with m.part("board"):
            box(m, -.20, .20, .052 if s > 0 else -.06, .06 if s > 0 else -.052, 1.15, 1.75, (.80, .80, .78), "b" if s > 0 else "f")


@model("stRail", "Geländerfeld, leicht", "Light railing", "town", [[2.0, 1.0, .07]], axis="x", variants=1, tris=(40, 220))
def railing(m, v):
    """Two metres of an iron railing with upright bars."""
    easy(m)
    with m.part("rail"):
        box(m, -1, 1, -.035, .035, .95, 1.0, 1.0, "fbtd")
        box(m, -1, 1, -.015, .015, .10, .13, .9, "fbt")
        for i in range(14):
            x = -1 + (i + .5) / 7
            quad(m, [(x - .010, 0, .13), (x + .010, 0, .13), (x + .010, 0, .95), (x - .010, 0, .95)], .85, along=(0, 0, 1))
            quad(m, [(x + .010, .002, .13), (x - .010, .002, .13), (x - .010, .002, .95), (x + .010, .002, .95)], .85, along=(0, 0, 1))
        box(m, -1, -.95, -.025, .025, 0, .95, 1.0, "fblr")


@model("stArch", "Brückenbogen", "Arch of a bridge", "town", [[10, 2.7, 8]], axis="x", variants=1, tris=(40, 300))
def arch(m, v):
    """One opening of a stone bridge: the wall above the flat arch, seen from the front, and its underside that runs 8 m to the back."""
    easy(m)
    L, H, n, W = 10, 2.7, 12, 8
    def low(x):
        return max(0, .55 + 1.45 * math.sqrt(max(0, 1 - (x / 4.55) ** 2))) if abs(x) < 4.55 else 0
    xs = [-4.55 * math.cos(math.pi * i / n) for i in range(n + 1)]
    with m.part("wall"):
        for s in (-1, 1):
            quad(m, [(a, -W / 2, z) for a, z in ((min(s * 5, s * 4.55), 0), (max(s * 5, s * 4.55), 0), (max(s * 5, s * 4.55), 1.35), (min(s * 5, s * 4.55), 1.35))], 1.0, "stone", (1, 0, 0), 60)
            quad(m, [(a, -W / 2, z) for a, z in ((min(s * 5, s * 4.55), 1.35), (max(s * 5, s * 4.55), 1.35), (max(s * 5, s * 4.55), H), (min(s * 5, s * 4.55), H))], 1.0, "stone", (1, 0, 0), 60)
            q = [(s * 4.55, -W / 2, 0), (s * 4.55, W / 2, 0), (s * 4.55, W / 2, .55), (s * 4.55, -W / 2, .55)]
            quad(m, q if s < 0 else q[::-1], .6, "stone", (0, 1, 0), 60)
        for a, b in zip(xs, xs[1:]):
            za, zb = low(a * .9999), low(b * .9999)
            k = H
            if min(za, zb) < 1.3:
                k = 1.35 + .65
                quad(m, [(a, -W / 2, k), (b, -W / 2, k), (b, -W / 2, H), (a, -W / 2, H)], 1.0, "stone", (1, 0, 0), 60)
            quad(m, [(a, -W / 2, za), (b, -W / 2, zb), (b, -W / 2, k), (a, -W / 2, k)], 1.0, "stone", (1, 0, 0), 60)
            quad(m, [(a, W / 2, za), (b, W / 2, zb), (b, -W / 2, zb), (a, -W / 2, za)], .45, "stone", (0, 1, 0), 60)


WOODS = [[30.0, 15.0, 19.0], [30.0, 18.0, 19.0]]


@model("stWaldstueckC", "Waldstück, fern", "Piece of wood, far away", "plant", WOODS, axis="x", variants=2, collider="none", tris=(30, 130))
def piece_of_wood(m, v):
    """A handful of crowns for hills far behind a town: no leaves, only round tops in light and shade. 1 with conifers."""
    rng = random.Random(300 + v)
    m.ground, m.reach, m.shade = False, .5, 0
    m.joint("*", "*")
    w = m.window("lichen", 2, .5)
    L, H, D = WOODS[v]
    places = [(-.36, .10, .80), (-.13, -.16, .96), (.12, .16, .86), (.34, -.08, 1.0), (.0, -.30, .62)]
    for i, (x, y, h) in enumerate(places):
        x, y, h = x * L, y * D, h * H
        fir = v == 1 and i in (1, 3)
        n = 5
        r = rng.uniform(5.2, 6.6) * (.66 if fir else 1)
        rows = [(r * .95, h * .08), (r * 1.12, h * .5), (r * .78, h * .86)] if not fir else [(r, h * .15), (r * .55, h * .55)]
        hue = rng.choice([(.30, .40, .12), (.25, .36, .11), (.36, .42, .13), (.22, .33, .12)]) if not fir else (.13, .23, .11)
        rings = [[V((x + math.cos((k + .5 * (j % 2)) / n * TAU) * a * (rng.uniform(.68, 1.28) if not fir else rng.uniform(.8, 1.2)), y + math.sin((k + .5 * (j % 2)) / n * TAU) * a * (rng.uniform(.68, 1.28) if not fir else rng.uniform(.8, 1.2)), z * rng.uniform(.82, 1.14))) for k in range(n)] for j, (a, z) in enumerate(rows)]
        tip, mid = V((x, y, h)), V((x, y, h * .35))
        light = lambda p: tuple(c * (.34 + .72 * min(1, max(0, p.z / h))) * (.78 + .44 * abs(math.sin(p.x * 7.1 + p.y * 3.7 + p.z))) for c in hue)
        with m.part(f"crown.{i}"):
            def tri(*q):
                m.face(list(q), [w.uv(0, 0), w.uv(.2, 0), w.uv(.1, .2)], [light(p) for p in q], 0, [unit((p - mid) * .6 + (q[1] - q[0]).cross(q[2] - q[0]).normalized() * 4.0 + V((0, 0, 1.0))) for p in q])
            for j, (a, b) in enumerate(zip(rings, rings[1:])):
                for k in range(n):
                    q = (k + 1) % n
                    for t in ((a[k], a[q], b[k]), (a[q], b[q], b[k])) if j % 2 == 0 else ((a[k], a[q], b[q]), (a[k], b[q], b[k])):
                        tri(*t)
            for k in range(n):
                tri(rings[-1][k], rings[-1][(k + 1) % n], tip)
    into(m, WOODS[v])


@model("stHecke", "Hecke, geschnitten", "Cut hedge", "plant", [[2.0, 1.2, .8]] * 2, axis="x", variants=2, collider="none", material="sheet-cut", tris=(40, 200))
def cut_hedge(m, v):
    """Two metres of a cut hedge: a green body with rounded edges, leaves on all sides. The ends are open: the next piece or a bush closes them."""
    rng = random.Random(160 + v)
    m.reach, m.shade = .4, .2
    w = m.window("lichen", 50, .3)
    with m.part("inside"):
        sect = [(-.33, 0), (-.36, .55), (-.31, 1.0), (-.20, 1.09), (.20, 1.09), (.31, 1.0), (.36, .55), (.33, 0)]
        for (a, z), (b, z2) in zip(sect, sect[1:]):
            n = unit(V((0, -(z2 - z), b - a)) * 1.0)
            g = lambda h: tuple((.42 + .58 * h / 1.1) * c for c in (.34, .45, .15))
            m.face([V((.97, a, z)), V((-.97, a, z)), V((-.97, b, z2)), V((.97, b, z2))], [w.uv(0, 0), w.uv(1, 0), w.uv(1, .3), w.uv(0, .3)], [g(z), g(z), g(z2), g(z2)], 0, [n] * 4)
    with m.part("leaves"):
        def leaf(p, out, s, k):
            a = rng.uniform(-1.3, 1.3)
            flat = V((1, 0, 0)) if abs(out.x) < .5 else V((0, 1, 0))
            rise = V((0, 1, 0)) if abs(out.z) > .9 else UP
            grow = unit(rise * math.cos(a) + flat * math.sin(a) + out * rng.uniform(.05, .28))
            hue = (1.06, 1, .74) if rng.random() < .25 else (.92, 1, .88)
            n_ = unit(out * .6 + UP)          # a leaf that stands out over the top is seen from behind: it takes its light from above
            leafy(m, p - grow * s * .5, grow, unit(out + scatter_dir(rng) * .22), s, HAZEL if rng.random() < .6 else LIME, tuple(k * rng.uniform(.9, 1.05) * q for q in hue), lambda q: n_, flip=rng.random() < .5)
        for side in (-1, 1):
            for i in range(15):
                z = .13 + .90 * ((i * .5698 + .2) % 1)
                leaf(V(((i * .7549 + .1) % 1 * 1.7 - .85, side * .375, z)), V((0, side, 0)), .60, .58 + .34 * z)
            for z, y in ((.30, -.14), (.52, .16), (.82, -.06)):
                leaf(V((side * .965, y, z)), V((side, 0, 0)), .62, .58 + .34 * z)
        for i in range(15):
            leaf(V(((i * .7549 + .3) % 1 * 1.8 - .9, ((i * .5698) % 1 - .5) * .60, 1.10)), UP, .58, .95)
    into(m, (2.0, 1.2, .8))


@model("stKuebel", "Pflanzkübel, leicht", "Plant tub, light", "town", [[.9, 1.35, .9], [1.5, .95, .75]], axis="y", variants=2, collider="box", material="sheet-cut", tris=(30, 160))
def tub(m, v):
    """0 round tub with a clipped little tree or bush, 1 long box with low green."""
    rng = random.Random(210 + v)
    m.reach, m.shade = .3, .3
    with m.part("tub"):
        if v == 0:
            tube(m, [(.24, 0, 0, 0), (.33, .44, 0, 0), (.36, .44, 0, 0), (.36, .52, 0, 0), (.30, .52, 0, 0), (.30, .47, 0, 0)], 8, "concrete", (.62, .58, .52), 60)
        else:
            box(m, -.72, .72, -.27, .27, 0, .46, (.40, .31, .23), "flrbt", "wood")
    mid = V((0, 0, .88 if v == 0 else .58))
    heart(m, mid, .26 if v == 0 else .55, .30 if v == 0 else .18, (.13, .19, .06), 6, -.9)
    crown(m, rng, mid, .40 if v == 0 else .66, .44 if v == 0 else .30, 16, .52 if v == 0 else .56, ((.6, LIME), (.4, OVAL)), low=-.7, lumps=.1, tint=(.95, 1, .84))
    into(m, ([.9, 1.35, .9], [1.5, .95, .75])[v])


@model("stBogen", "Brückenbogen, vorgesetzt", "Arch of a bridge, in front of a wall", "town", [[10, 1.0, .12]], axis="x", variants=1, collider="none", tris=(40, 200))
def arch_front(m, v):
    """For water that lies level with the street: a dark opening under a flat arch with its ring of stones, set against the side of a bridge."""
    easy(m)
    n, D = 14, .12
    low = lambda t, r, h: (-r * math.cos(math.pi * t / n), max(0, h * math.sin(math.pi * t / n)) ** .8 if 0 < t < n else 0)
    inner, outer = [low(t, 4.5, .74) for t in range(n + 1)], [low(t, 4.95, 1.0) for t in range(n + 1)]
    outer = [(x, min(1.0, z)) for x, z in outer]
    with m.part("dark"):
        for (a, za), (b, zb) in zip(inner, inner[1:]):
            quad(m, [(a, -.02, 0), (b, -.02, 0), (b, -.02, zb), (a, -.02, za)] if zb > 0 and za > 0 else [(a, -.02, 0), (b, -.02, 0), (b, -.02, max(zb, .001)), (a, -.02, max(za, .001))], .035, "stone", (1, 0, 0), 60)
    with m.part("ring"):
        for i in range(n):
            (a, za), (b, zb), (c, zc), (d, zd) = inner[i], inner[i + 1], outer[i + 1], outer[i]
            k = .8 + .28 * ((i * 7) % 4) / 3
            quad(m, [(a, -D, za), (b, -D, zb), (c, -D, zc), (d, -D, zd)], k, "stone", (1, 0, 0), 60)
            quad(m, [(a, 0, za), (b, 0, zb), (b, -D, zb), (a, -D, za)], .22, "stone", (1, 0, 0), 60)
            quad(m, [(d, -D, zd), (c, -D, zc), (c, 0, zc), (d, 0, zd)], k * 1.1, "stone", (1, 0, 0), 60)


# ---- wood and timber ---------------------------------------------------------------------------------

@model("stStamm", "Langer Stamm", "Long log", "timber", [[5.0, .36, .36]] * 2, axis="x", variants=2, collider="none", tris=(60, 130))
def long_log(m, v):
    """One trunk in one piece for the heaps of a timber yard: thinner to one end, a little bent, both ends sawn."""
    m.ground = False
    m.reach, m.shade = .3, .3
    rng, n = random.Random(510 + v), 9
    lump = [rng.uniform(.95, 1.05) for _ in range(n)]
    rings = []
    for i, x in enumerate((-2.5, -1.3, .1, 1.4, 2.5)):
        r = .18 - .010 * i
        rings.append([V((x, math.cos((k + .5) / n * TAU) * r * lump[k] * rng.uniform(.98, 1.02) + .012 * math.sin(x * .9 + v), math.sin((k + .5) / n * TAU) * r * lump[k] * rng.uniform(.98, 1.02) + .18)) for k in range(n)])
    with m.part("log"):
        m.loft(rings, "bark", 70, smooth=55, tone=(.80, .76, .70) if v else (.72, .70, .66))
        m.cap(rings[-1], "endgrain", 90, .95, fresh=True)
        m.cap(rings[0][::-1], "endgrain", 90, .95, fresh=True)
    into(m, (5.0, .36, .36))


@model("stStrebe", "Strebenpaar, leicht", "Light pair of struts", "town", [[.9, .75, .12], [.9, 2.4, .12], [.9, 2.4, .12]], axis="x", variants=3, tris=(16, 60))
def light_struts(m, v):
    """The pair of struts under a window with few faces: bent a little, with worn edges. 1, 2: one long brace from the sill to the post, leaning left or right."""
    easy(m)
    for s in (-1, 1) if v == 0 else ((-1, 1)[v - 1],):
        rows = []
        for z, x in ((0, .130), (.25, .225), (.50, .320), (.75, .400)) if v == 0 else ((0, -.328), (.6, -.232), (1.2, -.050), (1.8, .160), (2.4, .328)):
            w = .098 if v == 0 else .122
            lo, hi = max(.002 if v == 0 else -.45, x - w), min(.45, x + w)
            rows.append((lo * s, hi * s, z) if s > 0 else (hi * s, lo * s, z))
        with m.part(f"strut{s}"):
            for (a, b, z), (c, d, z2) in zip(rows, rows[1:]):
                k = .014
                quad(m, [(a + k, -.06, z), (b - k, -.06, z), (d - k, -.06, z2), (c + k, -.06, z2)], .90, along=(c - a, 0, z2 - z))
                quad(m, [(a, -.046, z), (a + k, -.06, z), (c + k, -.06, z2), (c, -.046, z2)], 1.0, along=(c - a, 0, z2 - z))
                quad(m, [(b - k, -.06, z), (b, -.046, z), (d, -.046, z2), (d - k, -.06, z2)], .82, along=(c - a, 0, z2 - z))
                quad(m, [(a, .06, z), (a, -.046, z), (c, -.046, z2), (c, .06, z2)], .72, along=(0, 0, 1))
                quad(m, [(b, -.046, z), (b, .06, z), (d, .06, z2), (d, -.046, z2)], .72, along=(0, 0, 1))

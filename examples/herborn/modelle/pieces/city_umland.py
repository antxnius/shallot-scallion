# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""The open country round a town: the tops of a closed wood, for hills far away."""

import math
import random

from mathutils import Vector as V

from toolkit.finish import model

TAU = math.tau
SIZES = [[36.0, 13.0, 16.0], [36.0, 16.0, 16.0]]


@model("stWaldsaum", "Baumkronen eines Waldes, fern", "Tree tops of a wood, far away", "plant", SIZES, axis="x", variants=2, collider="none", tris=(60, 150))
def tree_tops(m, v):
    """A strip of round crowns that stands half in the roof of a wood: open below, softly shaded, no flat facets. 1 with spruces."""
    rng = random.Random(410 + v)
    m.ground, m.reach, m.shade = False, .5, 0
    m.joint("*", "*")
    w = m.window("lichen", 2, .5)
    L, H, D = SIZES[v]
    n, count = 5, 8
    for i in range(count):
        x = ((i + .5) / count - .5) * (L - 7) + rng.uniform(-.9, .9)
        y = (-1, .75, -.35, 1, -.8, .3, -.1, .9)[i] * (D / 2 - 4.2)
        fir = v == 1 and i in (1, 4, 6)
        h = H * (rng.uniform(.84, 1.0) if fir else rng.uniform(.62, .86) if v else rng.uniform(.74, 1.0))
        r = rng.uniform(2.6, 3.2) if fir else rng.uniform(3.7, 4.7)
        hue = (.105, .165, .085) if fir else rng.choice([(.20, .27, .095), (.175, .25, .09), (.235, .29, .11), (.16, .235, .085)])
        rows = [(1.0, .05), (.60, .50)] if fir else [(1.0, .26), (.76, .76)]
        mid = V((x, y, h * (.0 if fir else .30)))
        ph = rng.uniform(0, TAU)
        rings = [[V((x + math.cos(ph + (k + .5 * j) / n * TAU) * r * a * rng.uniform(.86, 1.16), y + math.sin(ph + (k + .5 * j) / n * TAU) * r * a * rng.uniform(.86, 1.16), h * z * rng.uniform(.92, 1.08))) for k in range(n)] for j, (a, z) in enumerate(rows)]
        tip = V((x + rng.uniform(-.5, .5), y, h))
        light = lambda p: tuple(c * (.40 + .78 * min(1, max(0, (p.z / h - .1) / .9))) for c in hue)
        side = lambda p: ((p - mid).normalized() + V((0, 0, .35))).normalized()
        with m.part(f"crown.{i}"):
            def tri(*q):
                m.face(list(q), [w.uv(0, 0), w.uv(.2, 0), w.uv(.1, .2)], [light(p) for p in q], 0, [side(p) for p in q])
            a, b = rings
            for k in range(n):
                q = (k + 1) % n
                tri(a[k], a[q], b[k])
                tri(a[q], b[q], b[k])
                tri(b[k], b[q], tip)
    lo, hi = m.bounds()
    want = (L, D, H)
    for f in m.faces:
        f.points = [V(tuple((p[k] - (lo[k] + hi[k]) / 2) * want[k] / (hi[k] - lo[k]) if k < 2 else (p[2] - lo[2]) * want[2] / (hi[2] - lo[2]) for k in range(3))) for p in f.points]


def put_in(m, want):
    """Brings the model exactly into its box (length, depth, height)."""
    lo, hi = m.bounds()
    for f in m.faces:
        f.points = [V(tuple((p[k] - (lo[k] + hi[k]) / 2) * want[k] / (hi[k] - lo[k]) if k < 2 else (p[2] - lo[2]) * want[2] / (hi[2] - lo[2]) for k in range(3))) for p in f.points]


TOPS = [[34.0, 12.0, 13.0], [34.0, 15.0, 13.0]]


@model("stWaldzug", "Baumwipfel auf einem Hang, fern", "Tree tops on a hill, far away", "plant", TOPS, axis="x", variants=2, collider="none", material="sheet-cut", tris=(60, 130))
def far_tops(m, v):
    """Crowns for a sky line some hundred metres away: a dark heart and a few very large sprays of leaves round it, so the outline is ragged. 1 with spruces."""
    from pieces.plants import BOUGH, HAZEL, LIME, OVAL, UP, leafy, unit
    rng = random.Random(510 + v)
    m.ground, m.reach, m.shade = False, .9, 0
    m.joint("*", "*")
    L, H, D = TOPS[v]
    for i in range(5):
        x = ((i + .5) / 5 - .5) * (L - 7) + rng.uniform(-1, 1)
        y = (-.8, .7, -.3, .9, -.6)[i] * (D / 2 - 4)
        fir = v == 1 and i in (1, 3)
        h = H * (1 if i == 1 else rng.uniform(.74, .96))
        with m.part(f"crown.{i}"):
            if fir:
                for k in range(4):
                    t = k / 3
                    for j in range(2):
                        a = j * math.pi + k * 1.9
                        out = V((math.cos(a), math.sin(a), 0))
                        leafy(m, V((x, y, 1 + (h - 4) * t)) - out * .5, unit(out + UP * (-.35 + .9 * t * t)), unit(UP * .7 + out * .7), 5.2 - 2.9 * t, BOUGH, tuple(c * (.42 + .3 * t) for c in (.70, .88, .78)), lambda q, o=out: unit(o + UP * .6), flip=j == 1, width=2.2)
                continue
            rx, rz = rng.uniform(4.2, 5.0), h * .42
            mid = V((x, y, h - rz * 1.02))
            w = m.window("lichen", 40, .3)          # the dark inside, ten faces
            belt = [mid + V((math.cos(q / 5 * TAU) * rx * .78, math.sin(q / 5 * TAU) * rx * .78, rz * .12)) for q in range(5)]
            for q in range(5):
                a, b = belt[q], belt[(q + 1) % 5]
                for tri, k in (((a, b, mid + V((0, 0, rz * .9))), .9), ((b, a, mid - V((0, 0, rz * .42))), .5)):
                    m.face(list(tri), [w.uv(0, 0), w.uv(.5, 0), w.uv(.25, .25)], tuple(c * k for c in (.080, .122, .036)), 0, [unit((p - mid) + V((0, 0, rz * .2))) for p in tri])
            tint = ((.92, 1, .76), (1, 1, .80), (.82, .96, .76))[i % 3]
            for k in range(6):
                z = (.9, .42, .36, .48, .40, -.1)[k]
                a = k * 1.257 + i + rng.uniform(-.2, .2)
                c = math.sqrt(1 - z * z)
                out = V((math.cos(a) * c, math.sin(a) * c, z))
                p = mid + V((out.x * rx * .8, out.y * rx * .7, out.z * rz * .8))
                flat = unit(V((-out.y, out.x, 0)))
                rise = unit(out.cross(flat) * (1 if out.cross(flat).z > 0 else -1))
                grow = unit(rise + flat * rng.uniform(-.8, .8) + out * .25)
                s = rng.uniform(6.6, 7.8)
                n_ = unit(V((out.x, out.y, out.z + .2)))
                leafy(m, p - grow * s * .5, grow, out, s, (LIME, HAZEL, OVAL)[k % 3], tuple((.36 + .22 * z) * q for q in tint), lambda q, n_=n_: n_, flip=k % 2 == 0, width=1.15)
    put_in(m, (L, D, H))


EDGE = [[24.0, 12.0, 9.0], [24.0, 14.0, 9.0]]


@model("stWaldrand", "Waldrand, leicht", "Edge of a wood, light", "plant", EDGE, axis="x", variants=2, collider="none", material="sheet-cut", tris=(120, 300))
def wood_edge(m, v):
    """Three trees grown into one another with a skirt of bushes: real leaves, for the first row one sees from the town. 1 with a spruce."""
    from pieces.city_strassen import heart, tube
    from pieces.plants import BOUGH, HAZEL, LIME, OVAL, UP, leafy, scatter_dir, unit
    rng = random.Random(620 + v)
    m.reach, m.shade = .8, .15
    L, H, D = EDGE[v]
    gold = math.pi * (3 - math.sqrt(5))
    for i in range(3):
        x, y = (i - 1) * 7.4 + rng.uniform(-.8, .8), (-.7, .9, -.3)[i]
        fir = v == 1 and i == 1
        if fir:
            with m.part("fir"):
                for k in range(11):
                    t = k / 10
                    for j in range(3):
                        a = (j + .5 * (k % 2)) / 3 * TAU + k * .5
                        out = V((math.cos(a), math.sin(a), 0))
                        s = 4.4 * (1 - t) ** .8 + .9
                        leafy(m, V((x, y, 1.0 + (H - 2.2) * t)), unit(out + UP * (-.55 + .3 * t)), unit(UP * .8 + out * .6), s, BOUGH, tuple(c * (.50 + .42 * t) for c in (.70, .88, .80)), lambda q, o=out: unit(o + UP * .8), flip=j == 1, width=1.9)
            continue
        h = H * ((.86, 1.0, .92)[i] if v == 0 else (.72, 1, .80)[i])
        rx, rz = 4.5 + rng.uniform(-.3, .5), h * .40
        mid = V((x, y, h - rz * 1.02))
        with m.part(f"trunk.{i}"):
            tube(m, [(.24, 0, x, y), (.14, mid.z, x, y)], 4, "bark", (.52, .52, .46), 50)
        heart(m, mid, rx * .66, rz * .74, (.105, .160, .045), 5)
        tint = ((.92, 1, .80), (1, 1, .84), (.84, .96, .80))[i]
        with m.part(f"leaves.{i}"):
            for k in range(26):
                z = 1 - (k + .5) / 26 * 1.72
                a = k * gold + rng.uniform(-.2, .2)
                c = math.sqrt(max(0, 1 - z * z))
                out = V((math.cos(a) * c, math.sin(a) * c, z))
                p = mid + V((out.x * rx, out.y * rx * .88, out.z * rz)) * (.92, .80, .98)[k % 3]
                flat = unit(V((-out.y, out.x, 0)) if c > .2 else V((1, 0, 0)))
                rise = unit(out.cross(flat) * (1 if out.cross(flat).z > 0 else -1))
                turn = rng.uniform(-1, 1)
                grow = unit(rise * math.cos(turn) + flat * math.sin(turn) + out * .3)
                s = rng.uniform(3.5, 4.3)
                n_ = unit(V((out.x, out.y, out.z * .9 + .35)))
                lit = (.46 + .54 * (.5 + .5 * z)) * rng.uniform(.88, 1.06)
                leafy(m, p - grow * s * .5, grow, unit(out + scatter_dir(rng) * .4 + UP * .2), s, (LIME, HAZEL, OVAL)[k % 3], tuple(lit * q for q in tint), lambda q, n_=n_: n_, flip=k % 2 == 0, width=1.1)
    with m.part("skirt"):
        for k in range(12):
            x = ((k + .5) / 12 - .5) * (L - 3) + rng.uniform(-.5, .5)
            s = -1 if k % 2 else 1
            out = V((rng.uniform(-.3, .3), s, .2)).normalized()
            leafy(m, V((x, s * rng.uniform(1.6, 3.0), -.1)), unit(UP + V((rng.uniform(-.3, .3), s * .25, 0))), out, rng.uniform(2.3, 3.3), HAZEL if k % 3 else LIME, tuple(q * rng.uniform(.50, .66) for q in (.92, 1, .80)), lambda q, o=out: unit(o + UP * .7), flip=k % 3 == 0, width=1.35)
    put_in(m, (L, D, H))

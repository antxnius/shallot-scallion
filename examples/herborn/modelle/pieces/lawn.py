# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Ground cover and rock: patches of short grass, blades along walls and stairs, ledges and boulders.

A lawn is made of patches about 0.6 m wide that lie close together. A town needs thousands of them, so every triangle has
to show grass: one tuft is ONE triangle, broad at the foot, with its tip between the blades. It shows the dense lower
part of the picture, its slanting sides end the outer blades in points, and there is no upper edge to be seen.
What makes it a meadow and not a heap of cards:
- the light comes from above for every corner, as for the ground itself; no tuft has a dark side;
- the foot of the blades has the colour of the ground, so a patch has no border, only blades that grow out of it;
- the picture keeps nearly its proportions: pressed flat, its blades become broad leaves;
- the tufts stand in all directions and lean a little, so that from nowhere more than a few are seen on edge.
Colours: corner colours times the tint of the kit; corner colours cannot be brighter than the picture, so the kit
multiplies with about (1.28, 1.20, 1.80) where the ground has its plain colour."""

import math

from toolkit.finish import model
from toolkit.layout import CELLS, HEIGHT, LEAVES_TOP, WIDTH
from toolkit.model import V

from .masonry import box, cut, mix, skin, soften, tidy, times
from .plants import TOPS, UP, patch, polar, unit
from .ways import MOSS, press

# Places in the picture of grass: (cell, from, to, foot, top, tone that gives the foot the colour of the ground, tone of the tip).
# The lower third of the green clump is so dense that it becomes one leaf with lobes from a few metres away: start above it,
# where the blades stand apart. The thin blades carry ears from 63 % of the height on: stop below them.
GREEN = ("grass", .02, .48, .34, 1.0, (.64, .62, .74), (.66, .74, .46))
LEFT = ("grass", .02, .34, .30, .98, (.66, .64, .76), (.64, .72, .46))
LOW = ("grass", .00, .48, .16, .74, (.78, .76, .90), (.66, .72, .46))
THIN = ("grass", .54, .98, .20, .66, (.76, .80, .78), (.70, .84, .54))


def light(rng, lean=.10):
    a, b = rng.uniform(-lean, lean), rng.uniform(-lean, lean)
    return lambda p: unit(V((a + p.x * .15, b + p.y * .15, 1)))


def tuft(m, at, az, lean, width, height, place, shade=(1, 1), flip=False, push=0.0, rise=0.0, droop=None):
    """One tuft of blades on one triangle. at: middle of its foot; az: direction it leans to, in degrees; height: of its tip
    above the ground. shade: brightness of (foot, tip), numbers or colours; push: moves the tip sideways, in widths; rise: height of the foot."""
    name, x0, x1, low, top, foot, tip = place
    cx, cy, n = CELLS[name][0]
    o = polar(az, 0)
    side = o.cross(UP)
    foot_at = V((at[0], at[1], rise))
    apex = foot_at + UP * height + o * height * math.tan(math.radians(lean)) + side * width * push if droop is None else V(droop)
    uv = lambda x, y: ((cx + .5 + (n - 1) * x) / WIDTH, 1 - (LEAVES_TOP + cy + n - .5 - (n - 1) * y) / HEIGHT)
    a, b = (x1, x0) if flip else (x0, x1)
    up = light(m.rng)
    pts = [foot_at - side * width / 2, foot_at + side * width / 2, apex]
    bright = lambda c, k: tuple(min(1, q) for q in times(c, k))
    m.face(pts, [uv(a, low), uv(b, low), uv(a + (b - a) * (.5 + push), top)], [bright(foot, shade[0])] * 2 + [bright(tip, shade[1])], 0, [up(p) for p in pts])


def sward(m, size, count, height, tones, places, lean=(6, 34), width=.19, wide=(.88, 1.14)):
    """Tufts spread over an oval, each in another direction. tones: brightness of the tips, number or colour."""
    rng = m.rng
    x, z = size
    turn = rng.uniform(0, 360)
    for i in range(count):
        a, r = math.radians(turn + i * 137.5), math.sqrt((i + .5) / count)
        at = V((math.cos(a) * r * (x / 2 - .05), math.sin(a) * r * (z / 2 - .05), 0))
        place = places[i % len(places)]
        tuft(m, at, turn + i * 77 + rng.uniform(-15, 15), rng.uniform(*lean), width * rng.uniform(*wide) * (place[2] - place[1]) / .46, rng.uniform(*height), place,
             (1, times(tones[i % len(tones)], rng.uniform(.9, 1.08))), rng.random() < .5, rng.uniform(-.15, .15))


def fill_box(m, size):
    """The box is announced a little larger than the blades; stretch them to it exactly."""
    lo, hi = m.bounds()
    want = (size[0], size[2], size[1])
    for f in m.faces:
        f.points = [V([(p[k] - lo[k]) / (hi[k] - lo[k]) * want[k] - (want[k] / 2 if k < 2 else 0) for k in range(3)]) for p in f.points]


def head(m, at, r, kind, tilt, k=1.0):
    """A blossom as one small plate that looks up and a little to the side."""
    rng = m.rng
    f = unit(UP + polar(rng.uniform(0, 360), 0) * tilt)
    s = unit(f.cross(V((.2, .9, .1))))
    u = s.cross(f)
    cx, cy, n = CELLS["wisp"][0]
    x, y = TOPS[kind]
    half = .112
    uv = lambda p, q: ((cx + n * (x + p * half)) / WIDTH, 1 - (LEAVES_TOP + cy + n * (y + q * half)) / HEIGHT)
    ring = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    m.face([V(at) + (s * a + u * b) * r for a, b in ring], [uv(a, -b) for a, b in ring], (k, k, k), 0, [UP] * 4)


def leaves(m, at, az, s, tone, lift):
    """Clover: a spray of small round leaves lying low over the ground."""
    o = polar(az, 0)
    side = o.cross(UP)
    rows = [[V(at) - side * s * .5 + UP * .004, V(at) + side * s * .5 + UP * .004], [V(at) - side * s * .5 + o * s + UP * lift, V(at) + side * s * .5 + o * s + UP * lift]]
    patch(m, rows, ("hazel", 0), lambda i, j: tone if i else tuple(c * .9 for c in tone), lambda p: UP, crop=(.04, .96), flip=m.rng.random() < .5, tall=(.05, .96))


# brightness of the tips
FRESH, SOFT, STRAW = (.96, 1.0, .92), (1.1, 1.06, 1.06), (1.42, 1.2, 1.3)

LAWN = [[.72, .110, .64], [.68, .100, .68], [.74, .120, .62], [.66, .105, .66], [.72, .115, .64], [.70, .125, .66], [.74, .115, .64]]


@model("lawnPatch", "Rasenstück", "Lawn patch", "plant", LAWN, axis="y", variants=7, collider="none", material="sheet-cut", tris=(8, 18))
def lawn_patch(m, v):
    """0 to 2 even, 3 and 4 dry, 5 with daisies, 6 with clover."""
    m.ground, m.shade = False, 0
    rng = m.rng
    x, y, z = LAWN[v]
    with m.part("grass"):
        if v < 3:
            sward(m, (x, z), 14, (y * .6, y), (FRESH, SOFT, SOFT) if v != 1 else (SOFT, FRESH, SOFT), (GREEN, LEFT, LOW, GREEN, THIN))
        elif v < 5:
            sward(m, (x, z), 14, (y * .55, y), (STRAW, SOFT, STRAW), (GREEN, THIN, LEFT, THIN, LOW), lean=(8, 42))
        elif v == 5:
            sward(m, (x, z), 10, (y * .5, y * .80), (FRESH, SOFT), (GREEN, LEFT, LOW))
            for i in range(3):
                head(m, polar(rng.uniform(0, 120) + 120 * i, 0) * rng.uniform(.06, .24) + UP * y * (1, .84, .92)[i], .018, "daisy", .45)
        else:
            sward(m, (x, z), 8, (y * .6, y * .9), (FRESH, SOFT), (GREEN, LEFT, LOW))
            for i in range(3):
                leaves(m, polar(120 * i + 30, 0) * .09, 120 * i + 30 + rng.uniform(-20, 20), .22, (.74, .76, .50), rng.uniform(.045, .07))
            head(m, polar(200, 0) * .17 + UP * y * .9, .012, "yarrow", .2, .92)
    fill_box(m, LAWN[v])


EDGE = [[.62, .24, .40], [.58, .19, .44], [.64, .28, .40]]


@model("lawnEdge", "Rasenrand", "Uncut edge of the lawn", "plant", EDGE, axis="y", variants=3, collider="none", material="sheet-cut", tris=(10, 18))
def lawn_edge(m, v):
    """Where the scythe does not reach: along X runs the wall, at the back (Blender +Y, away from the front) the blades
    are long, towards the front they come down to the height of the lawn."""
    m.ground, m.shade = False, 0
    rng = m.rng
    x, y, z = EDGE[v]
    with m.part("grass"):
        for i in range(14):
            back = i < 8
            t = (i + .5) / 8 if back else (i - 8 + .5) / 6
            at = V(((t - .5) * x * .86 + m.vary(.03), z * (.20 if i % 2 else .34) if back else -z * rng.uniform(.02, .32), 0))
            h = y * ((1, .66, .84, .58, .92, .70, .78, .62)[i] if back else rng.uniform(.36, .50))
            place = (GREEN, THIN, LEFT, GREEN, LEFT)[i % 5] if back else (GREEN, LOW, LEFT)[i % 3]
            az = (90 if i % 3 == 0 else -90) + rng.uniform(-50, 50) if back else rng.uniform(0, 360)
            tuft(m, at, az, rng.uniform(3, 15) if back else rng.uniform(8, 32), (rng.uniform(.17, .23) if back else .19) * (place[2] - place[1]) / .46, h, place, (1, (SOFT, STRAW, FRESH, SOFT, FRESH)[i % 5]), rng.random() < .5, rng.uniform(-.2, .2))
    fill_box(m, EDGE[v])


LIP = [[.74, .24, .46], [.68, .20, .42]]


@model("lawnLip", "Überhängender Rasen", "Turf over an edge", "plant", LIP, axis="y", variants=2, collider="none", material="sheet-cut", tris=(12, 24))
def lawn_lip(m, v):
    """Turf that has grown over the upper edge of a rock: the front blades hang down over it, those behind stand.
    The edge lies 16 cm behind the front of the model and 11 cm up."""
    m.ground, m.shade = False, 0
    rng = m.rng
    x, y, z = LIP[v]
    edge, up = -z / 2 + .16, .11
    with m.part("grass"):
        for i in range(9):                                       # hanging: foot behind the edge, tip in front of it and below
            at = V((((i + .5) / 9 - .5) * (x - .16) + m.vary(.03), edge + rng.uniform(.03, .09), up + rng.uniform(.01, .04)))
            long = rng.uniform(.6, 1)
            tuft(m, at, -90, 0, rng.uniform(.17, .24), 0, (GREEN, LOW, LEFT)[i % 3], (1, (SOFT, FRESH, STRAW)[i % 3]), rng.random() < .5, 0, at[2], at + V((m.vary(.07), -.10 - .12 * long, -.03 - .11 * long)))
        for i in range(9):                                       # standing behind it
            at = V((((i + .5) / 9 - .5) * (x - .2) + m.vary(.03), edge + rng.uniform(.06, z - .24), 0))
            tuft(m, at, rng.uniform(0, 360), rng.uniform(4, 28), rng.uniform(.17, .22), rng.uniform(.5, 1) * (y - up), (LEFT, GREEN, LOW)[i % 3], (1, (SOFT, STRAW, FRESH)[i % 3]), rng.random() < .5, 0, up - .02)
    fill_box(m, LIP[v])


# ---- rock ----------------------------------------------------------------------------------------

def lump(m, name, size, at, turn, tone, base, seed):
    """One broken piece of a bed: corners knocked off, upper front edge worn, a fresh break across one end. About 26 triangles."""
    rng = m.rng
    bm = box(size, .05, m)
    t = size[2]
    for side in (-1, 1):
        cut(bm, V((side * rng.uniform(.5, 1), -rng.uniform(.5, 1), rng.uniform(-.1, .3))), rng.uniform(.03, .11))
    cut(bm, V((m.vary(.35), -1, rng.uniform(.6, 1.3))), rng.uniform(.16, .34) * t)
    if t > .14:
        cut(bm, V((rng.choice((-1, 1)) * rng.uniform(.25, .5), -1, rng.uniform(-.35, .1))), rng.uniform(.03, .07))
    tidy(bm, .025, .07)
    with m.part(name), m.at(at, turn=turn):
        skin(m, bm, size, tone, density=70, smooth=34, like=base, even=.5, aim=.97, pick=seed)


# From below: share of the height, set back in metres, free at the left and at the right (share of the width), cracks (shares of the width).
# Hard beds are thick, stand out and are cracked; the soft ones between them have weathered back a hand's width.
BEDS = (((.42, .00, .00, .03, (.58,)), (.13, .08, .05, .08, ()), (.45, .05, .09, .05, (.37,))),
        ((.55, .00, .00, .02, (.35,)), (.15, .09, .10, .06, ()), (.30, .07, .07, .16, (.62,))),
        ((.34, .00, .00, .04, (.64,)), (.10, .09, .05, .05, ()), (.36, .03, .03, .07, (.28,)), (.20, .12, .16, .14, ())))
LEDGES = [[1.70, .62, .95], [1.25, .52, .80], [2.05, .84, 1.05]]


@model("lawnLedge", "Felsbank", "Ledge in the grass", "stone", LEDGES, variants=3, collider="box", tris=(60, 200))
def lawn_ledge(m, v):
    """Bedrock that looks out of a slope: beds on each other, hard ones cracked, soft ones weathered back. Its foot and its back stay in the ground."""
    m.ground, m.shade, m.reach = True, .8, .4
    m.joint("*", "*")
    m.loose.append("*")
    rng = m.rng
    w, h, d = LEDGES[v]
    base = ((.90, .88, .845), (.93, .885, .815), (.86, .855, .845))[v]
    z = 0
    for i, (share, back, le, ri, cracks) in enumerate(BEDS[v]):
        t, last, hard = share * h, i == len(BEDS[v]) - 1, share > .18
        xs = [-w / 2 + le * w, *(-w / 2 + c * w for c in cracks), w / 2 - ri * w]
        for k, (a, b) in enumerate(zip(xs, xs[1:])):
            # Nobody has laid them in a line: every lump stands out a little differently and is turned a little.
            front = -d / 2 + back + .16 * z + (rng.uniform(0, .09) if hard else .02)
            size = V((b - a + (.05 if cracks else 0), d / 2 - front, t + .03))
            own, low = .92 + rng.random() * .15, z

            def tone(p, n, own=own, last=last, hard=hard, low=low, t=t):
                c = times(base, own * (.90 + .10 * max(0, n.z)) * (1 if hard else .74))
                if n.z < -.3:
                    c = times(c, .5)
                if n.z > .6:
                    c = mix(c, MOSS, .62 if last else .45)
                return times(c, mix((.58, .53, .44), 1, (low + t / 2 + p.z) / (h * .42)))

            lump(m, f"bed.{i}.{k}", size, ((a + b) / 2, (front + d / 2) / 2, z + t / 2 + m.vary(.012)), m.vary(5 if hard else 1), tone, base, i + k + v)
        z += t
    press(m, (w, h, d))


BOULDERS = [[.95, .58, .78], [.62, .40, .52], [1.25, .70, .92]]


@model("lawnBoulder", "Felsblock", "Boulder in the grass", "stone", BOULDERS, variants=3, collider="box", tris=(60, 200))
def lawn_boulder(m, v):
    """A block that came down the slope once: one bed, sometimes with the rest of the next one on it, corners worn round."""
    m.ground, m.shade, m.reach = True, .8, .5
    m.joint("*", "*")
    m.loose.append("*")
    rng = m.rng
    w, h, d = BOULDERS[v]
    base = ((.92, .885, .83), (.88, .87, .845), (.89, .87, .83))[v]
    size = V((w, d, h))
    with m.at(turn=(9, -12, 6)[v], about="Y"):
        bm = box(size, .05, m)
        for sx in (-1, 1):
            for sy in (-1, 1):
                cut(bm, V((sx * rng.uniform(.6, 1.2), sy, m.vary(.35))), w * rng.uniform(.12, .24))
        for a in range(4):
            cut(bm, V((math.cos(a * 1.57 + m.vary(.5)), math.sin(a * 1.57 + m.vary(.5)), rng.uniform(.7, 1.5))), h * rng.uniform(.12, .24))
        cut(bm, V((m.vary(.25), m.vary(.25), 1)), h * .05)
        tidy(bm, .05, .10)
        soften(bm, .030, 24)
        own = .95 + rng.random() * .08

        def tone(p, n):
            c = times(base, own * (.90 + .10 * max(0, n.z)))
            if n.z < -.3:
                c = times(c, .6)
            if n.z > .7:
                c = mix(c, MOSS, .36)
            return times(c, mix((.58, .54, .45), 1, (p.z + h / 2) / (h * .4)))

        with m.part("block"), m.at((0, 0, h / 2), turn=m.vary(20)):
            skin(m, bm, size, tone, density=70, smooth=44, like=base, even=.5, aim=.97, pick=v + 3)
    press(m, (w, h, d))


RUBBLE = [[.34, .18, .26], [.26, .15, .24], [.40, .15, .28]]


@model("lawnRubble", "Bruchstein im Gras", "Broken stone", "stone", RUBBLE, variants=3, collider="none", tris=(14, 44))
def lawn_rubble(m, v):
    """What breaks off a ledge: a flat lump with fresh corners. Small and far down, so it has hardly any faces."""
    m.ground, m.shade, m.reach = True, .7, .3
    rng = m.rng
    w, h, d = RUBBLE[v]
    base = ((.91, .885, .84), (.94, .90, .83), (.87, .86, .84))[v]
    size = V((w, d, h))
    bm = box(size, .07, m)
    for sx, sy in ((-1, -1), (1, -1), (1, 1)):
        cut(bm, V((sx * rng.uniform(.6, 1.3), sy, m.vary(.4))), w * rng.uniform(.12, .24))
    cut(bm, V((m.vary(.8), -1, 1.2)), h * rng.uniform(.25, .4))
    tidy(bm, .025, .08)

    def tone(p, n):
        c = times(base, .90 + .10 * max(0, n.z))
        return times(mix(c, MOSS, .22) if n.z > .7 else c, mix((.62, .58, .50), 1, (p.z + h / 2) / (h * .6)))

    with m.part("lump"), m.at((0, 0, h / 2)):
        skin(m, bm, size, tone, density=90, smooth=32, like=base, even=.5, aim=.97, pick=v + 1)
    press(m, (w, h, d))

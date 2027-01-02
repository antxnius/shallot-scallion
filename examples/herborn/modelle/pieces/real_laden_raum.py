# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""The room behind a shop window: walls with the light of the lamps painted into them, one piece of
furniture per trade, things that hang in the upper part of the window, price cards."""

import math

from pieces.real_laden import BRASS, GOLD, IRON, STEEL, ease, mould, mul, own_size, solid, tube, turned
from pieces.real_laden_mode import CAMEL, CLOTH, CREAM, MOSS, OCHRE, RUST, SAGE, WINE, hx, skin
from pieces.real_laden_schild import DIGIT, sans, strokes, write
from pieces.real_laden_brot import CHEST, DARK, GOLD_, loaf, mix
from pieces.real_laden_ware import GREENS, SPINES, book, leaf, pot, quad, rose, soft, umbel
from toolkit.finish import model
from toolkit.model import TAU, V

WALNUT, OAK = hx("#6b4c35"), hx("#a27c52")


def lamp_light(x, z, top=2.74, base=.36):
    """How bright the wall is at (x, z) under a spot near the ceiling: a clear edge above, a soft fan below."""
    d = top - z
    low = base + .10 * max(0, min(1, z / 2.6))
    if d <= 0:
        return base * .92
    w = .05 + .31 * d ** .72
    return min(1, low + .78 * math.exp(-(abs(x) / w) ** 2.3) * min(1, d / .09) / (1 + (d / 1.15) ** 2.2))


def warm(t):
    """Lamp light is warm, the shade beside it cooler."""
    return (t, t * (.90 + .08 * t), t * (.78 + .16 * t))


@model("rlWall", "Ladenwand im Lampenlicht", "Shop wall in lamplight", "shop", [[1, 2.9, .03] for _ in range(4)], variants=4, tris=(100, 1100))
def rl_wall(m, v):
    """One metre of wall, tiles in length. The light of a spot is painted in. 0: smooth with skirting and picture rail,
    1: the same, lamp further away, 2: white tiles up to 1.5 m, 3: panels up to 1.1 m."""
    ease(m, .65, .06)
    own_size(m, "rlWall", v)
    nx, zs = 12, [0, .25, .55, .85, 1.10, 1.35, 1.60, 1.82, 2.02, 2.20, 2.34, 2.46, 2.55, 2.62, 2.67, 2.71, 2.75, 2.90]
    light = (lambda x, z: lamp_light(x, z)) if v != 1 else (lambda x, z: .5 + .35 * (lamp_light(x, z) - .4) + .12 * z / 2.9)
    low = {2: 1.50, 3: 1.06}.get(v, 0)
    with m.part("wall"):
        w = m.window("paint", 2.5, 1)
        for i in range(nx):
            for a, b in zip(zs, zs[1:]):
                if b <= low:
                    continue
                q = [(-.5 + i / nx, a), (-.5 + (i + 1) / nx, a), (-.5 + (i + 1) / nx, b), (-.5 + i / nx, b)]
                m.face([V((x, 0, z)) for x, z in q], [w.uv(x + .5, z * .8) for x, z in q], [warm(light(x, z)) for x, z in q], 20)
    lit = lambda p: warm(light(p.x, max(.1, p.z)))
    xs = [-.5 + i / 8 for i in range(9)]
    def rail(name, o, t=1.0):                                    # a moulding in eight pieces, so that it takes the light
        with m.part(name):
            for a, b in zip(xs, xs[1:]):
                mould(m, "x", o, a, b, lambda p: mul(lit(p), t), density=4)
    if v != 2:
        rail("skirting", [(0, .125), (-.008, .123), (-.014, .112), (-.018, .100), (-.019, .004), (-.019, 0)][::-1], 1.45)
    if v in (0, 1):
        rail("picture", [(0, 2.335), (-.010, 2.337), (-.022, 2.347), (-.024, 2.357), (-.012, 2.366), (-.006, 2.380), (0, 2.382)], 1.30)
    if v == 2:
        with m.part("tiles"):
            w = m.window("paint", 6, .1)
            r = m.rng
            for j in range(15):
                for i in range(6 if j % 2 else 5):
                    x0 = -.5 + i * .2 - (.1 if j % 2 else 0)
                    a, b = max(-.5, x0 + .0015), min(.5, x0 + .1985)
                    z0, z1 = j * .1 + .0015, j * .1 + .0985
                    t = r.uniform(.90, 1.0)
                    tl, tr = r.uniform(0, .0012), r.uniform(0, .0012)
                    q = [(a, z0, tl), (b, z0, tr), (b, z1, .0006), (a, z1, .0006)]
                    m.face([V((x, -.0062 - y, z)) for x, z, y in q], [w.uv(x + .5, z * .05) for x, z, _ in q], [mul(warm(light(x, z)), t * .96) for x, z, _ in q])
            m.face([V((-.5, -.004, 0)), V((.5, -.004, 0)), V((.5, -.004, 1.5)), V((-.5, -.004, 1.5))], [w.uv(0, 0), w.uv(1, 0), w.uv(1, .05), w.uv(0, .05)], .42)
        rail("trim", [(0, 1.500), (-.014, 1.500), (-.018, 1.508), (-.018, 1.530), (-.010, 1.540), (0, 1.540)], .62)
    if v == 3:
        rail("dado", [(0, 1.050), (-.014, 1.052), (-.024, 1.064), (-.034, 1.070), (-.036, 1.082), (-.030, 1.092), (-.010, 1.098), (0, 1.100)], 1.0)
        with m.part("boards"):
            w = m.window("paint", 3, .3)
            for a, b in zip(xs, xs[1:]):
                q = [(a, .1), (b, .1), (b, 1.06), (a, 1.06)]
                m.face([V((x, -.004, z)) for x, z in q], [w.uv(x + .5, z * .3) for x, z in q], [mul(lit(V((x, 0, z))), .95) for x, z in q])
        for s in (-.25, .25):
            with m.part(f"panel{s}"):
                e = [(.0, -.0045), (.012, -.016), (.024, -.016), (.030, -.006)]
                rings = [[V((s + sx * (.185 - o), y, .59 + sz * (.385 - o))) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for o, y in e]
                m.loft(rings, "paint", 3, grain="around", tone=lambda i, j: mul(lit(rings[i][j]), 1.0), smooth=20)


@model("rlNook", "Ladeneinrichtung", "Shop furnishing", "shop", [[1.60, 2.16, .56], [1.60, 2.10, .60], [1.60, 2.14, .56], [1.60, 2.10, .58], [1.60, 2.12, .52]], axis="y", variants=5, tris=(900, 7000))
def rl_nook(m, v):
    """What stands at the back wall of a shop. 0 fashion: mirror, changing cabin, stool, 1 bakery: counter with till and price board,
    2 flowers: work table with ribbons and wreaths, 3 books: table, globe, pictures, 4 china: sideboard with plates on the wall."""
    ease(m, .6, .14, True)
    own_size(m, "rlNook", v)
    (cabin, counter, florist, reading, sideboard)[v](m)


def picture_frame(m, name, x, y, z, w, h, t=.03, tone=WALNUT, depth=.02):
    with m.part(name):
        rings = [[V((x + sx * (w / 2 - o), y - d, z + sz * (h / 2 - o))) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for o, d in ((0, 0), (0, depth * .7), (.004, depth), (t * .6, depth * .9), (t * .85, depth * .45), (t, depth * .3))]
        m.loft(rings, "paint", 30, grain="around", tone=lambda i, j: mul(tone, (.7, .9, 1.1, 1.05, .8, .9)[i]), smooth=30)


def cabin(m):
    # the mirror, almost as tall as a person
    picture_frame(m, "frame", -.47, .25, 1.02, .62, 1.78, .05, hx("#8d6c45"), .035)
    with m.part("mirror"):
        w = m.window("glass", 20, .3)
        m.face([V((-.47 - .262, .240, .178)), V((-.47 + .262, .240, .178)), V((-.47 + .262, .236, 1.862)), V((-.47 - .262, .236, 1.862))], [w.uv(0, .1), w.uv(.1, .1), w.uv(.1, .3), w.uv(0, .3)], 1.0)
    with m.part("rod"):
        tube(m, [(-.06, .26, 2.08), (-.06, -.16, 2.08), (-.05, -.235, 2.08), (.02, -.26, 2.08), (.78, -.26, 2.08)], .0125, 9, BRASS)
    with m.part("knob"):
        turned(m, [(.004, 2.062), (.020, 2.068), (.024, 2.08), (.020, 2.092), (.004, 2.098)], 10, BRASS, centre=(.790, -.26))
    velvet = hx("#7a3b36")
    for name, x0, x1, n, a in (("curtain", .06, .50, 64, .040),):
        zs = [.035, .30, .75, 1.20, 1.65, 1.95, 2.045]
        p = m.rng.uniform(0, TAU)
        rows = []
        for z in zs:
            k = .55 + .45 * (1 - z / 2.05)
            rows.append([V((x0 + (x1 - x0) * i / n * (1 + .05 * (1 - z / 2)), -.26 + a * k * (math.sin(i / n * TAU * 7.5 + p) + .35 * math.sin(i / n * TAU * 3.2 + z * 1.2 + p)), z)) for i in range(n + 1)])
        for side in (0, 1):
            with m.part(f"{name}{side}"):
                w = m.window(CLOTH, 60, .3)
                for r0, r1 in zip(rows, rows[1:]):
                    for i in range(n):
                        q = [r0[i], r0[i + 1], r1[i + 1], r1[i]]
                        t = [mul(velvet, .62 + .5 * max(0, min(1, (.5 - (c.y + .26) / (2 * a))))) for c in q]
                        if side:
                            q, t = [c + V((0, .002, 0)) for c in q[::-1]], [mul(c, .6) for c in t[::-1]]
                        m.face(q, [w.uv(c.x, w.fold(c.z)) for c in q], t, 70)
    for i in range(9):
        with m.part(f"ring{i}"):
            x = .07 + i * .052
            tube(m, [V((x, -.26 + math.sin(TAU * k / 10) * .021, 2.074 + math.cos(TAU * k / 10) * .021)) for k in range(11)], .0028, 4, BRASS, caps=(False, False), up=(1, 0, 0))
    with m.part("wall"):                                         # partition of the cabin
        solid(m, .775, .80, -.26, .27, 0, 2.06, .004, hx("#cfc4b0"), "paint", 20, axis="z")
    with m.part("seat"):                                         # round stool with a cushion
        turned(m, [(.155, .425), (.172, .435), (.178, .46), (.170, .485), (.13, .50), (.004, .503)], 22, hx("#8c8064"), CLOTH, 60, (-.02, -.05))
    for k in range(4):
        a = TAU * k / 4 + .6
        with m.part(f"leg{k}"):
            tube(m, [(-.02 + math.cos(a) * .15, -.05 + math.sin(a) * .15, 0), (-.02 + math.cos(a) * .11, -.05 + math.sin(a) * .11, .428)], [.011, .016], 7, WALNUT)


def counter(m):
    W, top = 1.58, .96
    c = hx("#d8cdb6")
    with m.part("body"):
        solid(m, -W / 2 + .03, W / 2 - .03, -.235, .10, .08, top - .035, .004, c, "paint", 3, axis="x")
    with m.part("foot"):
        solid(m, -W / 2 + .05, W / 2 - .05, -.205, .09, 0, .085, .003, hx("#4b3a2c"), axis="x")
    for i in range(4):
        x = -W / 2 + .05 + (W - .10) * (i + .5) / 4
        with m.part(f"panel{i}"):
            rings = [[V((x + sx * (.165 - o), -.2355 - d, .50 + sz * (.345 - o))) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for o, d in ((0, 0), (.006, .011), (.020, .011), (.027, .002))]
            m.loft(rings, "paint", 3, grain="around", tone=lambda a, b: mul(c, (.72, 1.06, 1.06, .8)[a]), smooth=20)
    with m.part("top"):
        solid(m, -W / 2, W / 2, -.285, .12, top - .035, top, .010, OAK, "fresh", 80, axis="x")
    # the till: an old one with keys and a drawer
    t = hx("#8a7b62")
    with m.part("till"):
        o = [(.05, top), (.05, top + .30), (-.04, top + .30), (-.07, top + .285), (-.085, top + .16), (-.185, top + .10), (-.19, top)]
        mould(m, "x", o, .32, .66, lambda p: mul(t, .8 + .25 * (p.z - top) / .3), "paint", 20, closed=True, ends=(True, True), smooth=25)
    with m.part("window"):
        solid(m, .36, .62, -.088, -.060, top + .205, top + .268, .003, (.10, .11, .10), axis="x")
    for k, n in enumerate((2, 7)):
        write(m, {2: "S", 7: "E"}[n] if False else "", .03, (.45 + .05 * k, -.0885, top + .222), 0, CREAM) if False else None
    strokes(m, [(.462, top + .250), (.470, top + .254), (.476, top + .246), (.464, top + .225), (.478, top + .225)], .0016, -.0885, CREAM, "n1")
    strokes(m, [(.512, top + .252), (.500, top + .252), (.500, top + .240), (.511, top + .238), (.510, top + .226), (.499, top + .225)], .0016, -.0885, CREAM, "n2")
    for j in range(3):
        for i in range(6):
            with m.part(f"key{j}{i}"):
                x, y, z = .385 + i * .042, -.105 - j * .027, top + .152 - j * .0162
                turned(m, [(.0125, z), (.0125, z + .008), (.010, z + .010), (.001, z + .0105)], 8, CREAM if j else hx("#7c3a34"), centre=(x, y))
    with m.part("drawer"):
        solid(m, .345, .635, -.197, -.188, top + .020, top + .080, .003, mul(t, 1.15), axis="x")
        solid(m, .465, .515, -.205, -.195, top + .045, top + .055, .002, BRASS, axis="x")
    for i, (x, z0) in enumerate(((-.55, 0), (-.57, .092), (-.28, 0))):
        loaf(m, f"loaf{i}", .27 - .02 * i, .135, .105, (CHEST, mix(CHEST, GOLD_, .5), DARK)[i], 3, .5, .35, 2.4, (x + .02 * i, -.09 + .01 * i, top + z0), (8, -14, 62)[i])
    with m.part("paper"):                                        # paper bags in a pile
        for i in range(4):
            solid(m, -.09 + m.vary(.006), .10 + m.vary(.006), -.22, -.03, top + .003 + i * .008, top + .009 + i * .008, .001, hx("#c9a877"), CLOTH, 60, axis="x")
    # the price board on the wall
    picture_frame(m, "board", -.06, .285, 1.72, 1.30, .70, .04, WALNUT, .03)
    with m.part("slate"):
        w = m.window("plaster", 20, .3)
        m.face([V((-.67, .274, 1.41)), V((.55, .274, 1.41)), V((.55, .274, 2.03)), V((-.67, .274, 2.03))], [w.uv(0, 0), w.uv(1, 0), w.uv(1, .3), w.uv(0, .3)], (.030, .034, .031))
    chalk = (.82, .81, .76)
    write(m, "HEUTE FRISCH", .062, (-.06, .2735, 1.935), 0, mul(chalk, (1, .86, .55)), .10, "headline", wild=.001)
    strokes(m, [(-.34, 1.912), (-.06, 1.917), (.24, 1.911)], .0028, .2735, chalk, "rule")
    for k, (what, price) in enumerate((("ROGGENBROT", "4,20"), ("BAUERNBROT", "4,80"), ("DINKELBROT", "5,10"), ("BREZEL", "0,95"), ("SEMMEL", "0,45"), ("STREUSEL", "2,40"))):
        x0, z = (-.63 if k < 3 else .01), 1.795 - .125 * (k % 3)
        write(m, what, .040, (x0, .2735, z), 0, mul(chalk, .9), .11, f"word{k}", centre=False, wild=.0008, turn=m.vary(.6))
        number(m, price, .040, (x0 + .40, .2735, z), mul(chalk, .95), f"price{k}")


ALL = dict(DIGIT, **{"0": [(.26, 1), (.05, .78), (.03, .35), (.24, 0), (.46, .25), (.48, .72), (.26, 1)], "1": [(.05, .74), (.28, 1), (.27, 0)], "4": [(.34, 1), (.02, .34), (.52, .36), (.38, .62), (.37, 0)], "6": [(.42, .98), (.12, .62), (.06, .2), (.28, 0), (.48, .22), (.32, .46), (.09, .30)],
                     "7": [(.02, .98), (.50, .97), (.22, 0)], "8": [(.27, .54), (.08, .76), (.27, 1), (.45, .76), (.27, .54), (.05, .26), (.26, 0), (.49, .26), (.27, .54)], "9": [(.46, .72), (.26, .52), (.07, .74), (.27, 1), (.46, .78), (.42, .3), (.20, 0)], ",": [(.12, .06), (.10, -.10)]})


def number(m, text, size, at, tone, name, thick=.055):
    """A price written by hand."""
    x = at[0]
    for i, c in enumerate(text):
        if c == "1":
            strokes(m, [(x + a * size, at[2] + b * size) for a, b in ALL[c][:2]], size * thick, at[1], tone, f"{name}.{i}a")
            strokes(m, [(x + a * size, at[2] + b * size) for a, b in ALL[c][1:]], size * thick, at[1], tone, f"{name}.{i}b")
        elif c == "4":
            strokes(m, [(x + a * size, at[2] + b * size) for a, b in ALL[c][:3]], size * thick, at[1], tone, f"{name}.{i}a")
            strokes(m, [(x + a * size, at[2] + b * size) for a, b in ALL[c][3:]], size * thick, at[1], tone, f"{name}.{i}b")
        else:
            strokes(m, [(x + a * size, at[2] + b * size) for a, b in ALL[c]], size * thick, at[1], tone, f"{name}.{i}")
        x += size * (.26 if c == "," else .50 if c == "1" else .66)
    return x - at[0]


def wreath(m, name, c, r, tones, n=54, face=(0, -1, 0), blooms=(), thick=.030):
    """Leaves around a ring that hangs on the wall and looks to the street."""
    x, y, z = c
    with m.part(name + ".ring"):
        tube(m, [V((x + math.cos(TAU * i / 18) * r, y, z + math.sin(TAU * i / 18) * r)) for i in range(19)], thick * .45, 5, hx("#5b4632"), caps=(False, False), up=(0, 1, 0))
    for i in range(n):
        a = TAU * i / n + m.vary(.05)
        k = m.rng.uniform(-1, 1)
        p = V((x + math.cos(a) * (r + k * thick * .5), y - thick * .5 * (1 - k * k) - .004, z + math.sin(a) * (r + k * thick * .5)))
        t = V((-math.sin(a), 0, math.cos(a)))                    # along the ring
        o = V((math.cos(a), 0, math.sin(a)))
        d = (t * .8 + o * k * .8 + V((0, -.45, 0))).normalized()
        flat_leaf(m, f"{name}.leaf{i}", p, d, V((0, -1, 0)), m.rng.uniform(.060, .085), m.rng.uniform(.018, .026), mul(m.rng.choice(tones), m.rng.uniform(.85, 1.15)))
    for i, (a, tone) in enumerate(blooms):
        umbel(m, f"{name}.bloom{i}", V((x + math.cos(a) * r, y - thick * 1.1, z + math.sin(a) * r)), .026, tone, 12, .014)


def flat_leaf(m, name, p, d, out, l, w, tone):
    """A pointed leaf with a fold, seen from the side `out`."""
    s = d.cross(out).normalized()
    u = s.cross(d).normalized()
    if u.dot(out) < 0:
        u = -u
    a, b, c = p, p + d * l * .45 - u * .002, p + d * l - u * l * .10
    with m.part(name):
        win = m.window(CLOTH, 60, .05)
        for e in (1, -1):
            q = [a, b + s * e * w / 2 + u * w * .18, c, b]
            if (q[1] - q[0]).cross(q[2] - q[0]).dot(u) < 0:
                q = q[::-1]
            m.face(q, [win.uv(.01 * i, .01 * (i % 2)) for i in range(4)], [mul(tone, k) for k in ((.8, 1.06, 1.1, .86) if e > 0 else (.7, .95, 1.0, .8))], 0)


def florist(m):
    top = .86
    for i in range(4):                                           # table of boards
        with m.part(f"board{i}"):
            solid(m, -.78, .78, -.26 + i * .125, -.26 + i * .125 + .122, top - .034, top, .004, mul(OAK, m.rng.uniform(.85, 1.05)), "wood", axis="x")
    for sx in (-1, 1):
        for y in (-.20, .18):
            with m.part(f"leg{sx}{y}"):
                solid(m, sx * .70 - .032, sx * .70 + .032, y - .032, y + .032, 0, top - .034, .004, mul(OAK, .8), "wood", axis="z")
    with m.part("apron"):
        solid(m, -.67, .67, -.205, -.185, top - .14, top - .035, .004, mul(OAK, .85), "wood", axis="x")
    with m.part("shelf"):
        solid(m, -.74, .74, -.22, .20, .16, .185, .004, mul(OAK, .75), "wood", axis="x")
    zinc = (.50, .51, .51)
    for i, x in enumerate((-.56, -.30, .30, .56)):               # empty buckets below
        with m.part(f"bucket{i}"):
            h = (.30, .26, .33, .24)[i]
            turned(m, [(.080, .186), (.108, .186 + h * .96), (.114, .186 + h), (.110, .186 + h), (.100, .186 + h * .9), (.004, .186 + h * .5)], 16, mul(zinc, (.9, 1, .85, 1.05)[i]), smooth=35, centre=(x, -.02))
    with m.part("rod"):                                          # ribbons on a rod between two posts
        tube(m, [(-.74, .12, top + .24), (-.12, .12, top + .24)], .008, 7, STEEL)
        for x in (-.75, -.11):
            solid(m, x - .012, x + .012, .09, .15, top - .002, top + .27, .003, WALNUT, axis="z")
    for i, c in enumerate(("#8c4148", "#c9a25a", "#7d9080", "#d8c9b4", "#5f6f8a", "#b87f7b", "#6a4f63", "#dfe0d8", "#9c6a48")):
        x, w, r = -.700 + i * .064, .024 + .016 * (i % 3) / 2, .072 - .010 * ((i * 2) % 4)
        for k, (a, b) in enumerate(((x - w / 2, x + w / 2),)):
            t = hx(c, .1)
            with m.part(f"ribbon{i}"):
                ring = lambda q, xx: [V((xx, .12 + math.cos(TAU * j / 16) * q, top + .24 + math.sin(TAU * j / 16) * q)) for j in range(16)]
                rr = [ring(.016, a), ring(r * .97, a), ring(r, a + .002), ring(r, b - .002), ring(r * .97, b), ring(.016, b)]
                if (rr[2][1] - rr[2][0]).cross(rr[3][0] - rr[2][0]).dot(rr[2][0] - V((a, .12, top + .24))) < 0:
                    rr = [q[::-1] for q in rr]
                m.loft(rr, CLOTH, 60, tone=lambda a_, b_, t=t: mul(t, (.5, .8, 1, 1, .8, .5)[a_]), smooth=35)
            with m.part(f"tail{i}"):
                y = .12 - r - .0005
                pts = [(y, top + .24), (y - .002, top + .17), (y - .010, top + .10), (y - .004, top + .05)]
                for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
                    quad(m, [(a + .002, y1, z1), (b - .002, y1, z1), (b - .002, y0, z0), (a + .002, y0, z0)], t, CLOTH, 60, 50)
    with m.part("paper"):                                        # roll of brown paper, a sheet pulled out
        turned(m, [(.004, -.25), (.055, -.25), (.056, -.248), (.056, .248), (.055, .25), (.004, .25)], 16, hx("#b8946a"), CLOTH, 40, density=60) if False else tube(m, [(.05, .02, top + .057), (.62, .02, top + .057)], .056, 16, hx("#b8946a"), CLOTH, density=60)
    with m.part("sheet"):
        rows = [[V((x, y, z)) for x in (.055, .615)] for y, z in ((-.24, top + .003), (-.10, top + .004), (-.035, top + .010), (-.030, top + .030))]
        for a, b in zip(rows, rows[1:]):
            quad(m, [a[0], a[1], b[1], b[0]], hx("#c4a077"), CLOTH, 60, 40)
    for i in range(6):                                           # a bunch that is just being tied
        u = V((-.9, -.1 + .08 * i, .10 + .03 * (i % 3))).normalized()
        b = V((.40, -.17 + .012 * i, top + .016 + .004 * (i % 2)))
        with m.part(f"cut{i}"):
            tube(m, [b, b + u * .30], .0025, 4, GREENS[2], caps=(False, False))
        rose(m, f"rose{i}", b + u * .31, u, .026, hx(("#b5676a", "#e0cdb8", "#c98d78")[i % 3], .05))
        leaf(m, f"cutleaf{i}", b + u * .2, 150 + 20 * i, 20, .06, .034, GREENS[i % 4], 40, 2, .2, (.2, 1, 0))
    wreath(m, "wreathA", (-.42, .262, 1.72), .190, [hx("#7f9078", .1), hx("#93a08a", .1), hx("#6c7f66", .1)], 60, blooms=[(4.2, hx("#d9c3b4", .05)), (4.6, hx("#c99a92", .05)), (5.0, hx("#d9c3b4", .05)), (3.8, hx("#b98a84", .05))])
    wreath(m, "wreathB", (.34, .262, 1.84), .155, [hx("#a58a58", .1), hx("#b89a66", .1), hx("#8d7248", .1)], 50, blooms=[(1.2, hx("#c4784c", .05)), (1.7, hx("#d9b070", .05)), (.7, hx("#8a4a40", .05))])
    for i, (x, z) in enumerate(((-.42, 1.91), (.34, 1.995))):
        with m.part(f"band{i}"):
            quad(m, [(x - .012, .258, z - .02), (x + .012, .258, z - .02), (x + .012, .268, z + .13), (x - .012, .268, z + .13)], (hx("#8c4148"), hx("#d8c9b4"))[i], CLOTH, 60)
    with m.part("vase"):
        turned(m, [(.035, top), (.055, top + .03), (.060, top + .09), (.035, top + .17), (.030, top + .20), (.036, top + .215), (.030, top + .21), (.02, top + .15)], 14, hx("#8fa0a0"), centre=(.70, .10))
    for i in range(9):
        a = i * 2.4
        e = V((.70 + math.cos(a) * .10, .10 + math.sin(a) * .07, top + .36 + .05 * (i % 3)))
        with m.part(f"twig{i}"):
            tube(m, [V((.70, .10, top + .19)), e], .0018, 3, hx("#8a7a54"), caps=(False, False))
        for k in range(4):
            p = V((.70, .10, top + .19)).lerp(e, .55 + .15 * k)
            with m.part(f"bud{i}.{k}"):
                turned(m, [(.001, p.z - .007), (.0075, p.z), (.001, p.z + .008)], 5, hx("#d9cdb4"), CLOTH, centre=(p.x + .006 * (-1) ** k, p.y), smooth=60)


def reading(m):
    with m.part("table"):                                        # round table on a turned foot
        turned(m, [(.004, .700), (.29, .700), (.300, .708), (.300, .726), (.292, .735), (.004, .735)], 28, WALNUT, smooth=30, centre=(-.42, -.0))
    with m.part("foot"):
        turned(m, [(.045, .05), (.055, .10), (.036, .18), (.030, .40), (.045, .52), (.034, .58), (.060, .69), (.060, .70)], 14, mul(WALNUT, .9), smooth=35, centre=(-.42, 0))
    for k in range(3):
        a = TAU * k / 3 + .5
        with m.part(f"claw{k}"):
            tube(m, [(-.42, 0, .13), (-.42 + math.cos(a) * .12, math.sin(a) * .12, .10), (-.42 + math.cos(a) * .25, math.sin(a) * .25, .018)], [.022, .020, .016], 7, mul(WALNUT, .9))
    z = .7355
    k = 0
    for cx, cy, n in ((-.56, -.06, 4), (-.33, .05, 6)):
        zz = z
        for i in range(n):
            w = m.rng.uniform(.018, .040)
            with m.at((cx, cy, zz + w / 2), m.vary(14), "Z"), m.at((-.115, -.08, 0), 90, "Y"):
                book(m, f"pile{k}", .23, .16, w, m.rng.choice(SPINES), True, True)
            zz += w + .0006
            k += 1
    with m.part("lamp"):                                         # reading lamp
        turned(m, [(.055, z), (.058, z + .008), (.020, z + .018), (.008, z + .03), (.007, z + .26), (.004, z + .27)], 12, BRASS, centre=(-.45, -.17), smooth=40)
        turned(m, [(.095, z + .245), (.097, z + .25), (.060, z + .36), (.056, z + .362)], 20, hx("#3f5a4a"), centre=(-.45, -.17), smooth=40)
    with m.part("lampin"):
        turned(m, [(.055, z + .358), (.094, z + .246)], 20, (1, .93, .75), centre=(-.45, -.17), smooth=40)
    # a globe on the ground
    g = V((.20, -.04, .78))
    with m.part("globe"):
        n, k = 24, 14
        rings = []
        for i in range(k + 1):
            a = math.pi * (.02 + .96 * i / k)
            rings.append([g + V((math.cos(TAU * j / n) * math.sin(a) * .17, math.sin(TAU * j / n) * math.sin(a) * .17, -math.cos(a) * .17)) for j in range(n)])
        def land(i, j):
            x, y = TAU * j / n, i / k * math.pi
            s = math.sin(x * 2 + 1.2 * math.sin(y * 2)) + .7 * math.sin(x * 3 + y * 4 + 1) + .5 * math.sin(y * 5 + x)
            return hx("#b39a68", .05) if s > .55 and .12 < i / k < .92 else hx("#c9bfa2", .05) if i in (0, k) else hx("#6f8c90", .05)
        m.loft(rings, "paint", 6, tone=land, smooth=70)
    with m.part("meridian"):
        tube(m, [g + V((math.cos(a) * .185, .0, math.sin(a) * .185)) for a in (math.radians(-90 + 180 * i / 10) for i in range(11))], .0055, 5, BRASS, up=(0, 1, 0))
    with m.part("globefoot"):
        turned(m, [(.15, 0), (.155, .012), (.13, .03), (.030, .05), (.022, .10), (.034, .30), (.022, .42), (.030, .55), (.018, .58), (.012, .60)], 16, WALNUT, smooth=40, centre=(.20, -.04))
    for i, (x, zc, w, h) in enumerate(((-.58, 1.62, .34, .44), (-.14, 1.72, .42, .56), (.34, 1.56, .36, .30), (.36, 1.92, .30, .24))):   # framed prints
        picture_frame(m, f"frame{i}", x, .272, zc, w, h, .024, (WALNUT, hx("#9c7c48"), hx("#3b3632"), WALNUT)[i], .018)
        with m.part(f"mat{i}"):
            quad(m, [(x - w / 2 + .02, .268, zc - h / 2 + .02), (x + w / 2 - .02, .268, zc - h / 2 + .02), (x + w / 2 - .02, .268, zc + h / 2 - .02), (x - w / 2 + .02, .268, zc + h / 2 - .02)], hx("#e6deca"))
        q = w / 2 - .075
        r = h / 2 - .075
        from pieces.real_laden_ware import poly
        P = lambda pts, c, d=1: poly(m, [(x + a * q, .2675 - d * .0005, zc + b * r) for a, b in pts], c, f"art{i}")
        P([(-1, -1), (1, -1), (1, 1), (-1, 1)], hx(("#c9cfc4", "#d8cba8", "#b9c4c8", "#d9cdb0")[i]))
        if i == 0:                                               # a tree
            P([(-.08, -.9), (.08, -.9), (.05, -.1), (-.05, -.1)], hx("#5a4636"), 2)
            P([(math.cos(TAU * j / 11) * (.62 + .12 * (j % 2)), .28 + math.sin(TAU * j / 11) * (.50 + .1 * (j % 2))) for j in range(11)], hx("#5f7450"), 3)
        elif i == 1:                                             # hills with a tower
            P([(-1, -1), (1, -1), (1, -.25), (.3, .05), (-.4, -.30), (-1, -.05)], hx("#7f8a62"), 2)
            P([(.10, -.1), (.30, -.1), (.30, .45), (.20, .72), (.10, .45)], hx("#7c5a4a"), 3)
            P([(-1, -1), (1, -1), (1, -.62), (-.2, -.45), (-1, -.66)], hx("#5d6c4a"), 4)
        elif i == 2:                                             # a ship
            P([(-.6, -.35), (.55, -.35), (.38, -.62), (-.45, -.62)], hx("#5a4030"), 2)
            P([(-.05, -.30), (.50, -.30), (-.02, .75)], hx("#efe8d6"), 3)
            P([(-.12, -.30), (-.50, -.30), (-.10, .55)], hx("#ddd2b8"), 3)
        else:
            P([(math.cos(TAU * j / 14) * .42, math.sin(TAU * j / 14) * .62) for j in range(14)], hx("#a3564a"), 2)
    with m.part("bench"):                                        # bench with a cushion
        solid(m, .46, .78, -.20, .22, .36, .40, .005, WALNUT, axis="x")
        for x in (.49, .75):
            for y in (-.17, .19):
                solid(m, x - .018, x + .018, y - .018, y + .018, 0, .36, .003, WALNUT, axis="z")
    skin(m, "cushion", [[V((.62 + math.copysign(abs(math.cos(a)) ** .5, math.cos(a)) * .152 * k, .01 + math.copysign(abs(math.sin(a)) ** .5, math.sin(a)) * .195 * k, h)) for a in (TAU * j / 20 for j in range(20))] for k, h in ((.90, .402), (1.0, .418), (1.02, .440), (.96, .462), (.72, .474), (.05, .477))], hx("#7c8a72"), CLOTH, 60, density=60)


def sideboard(m):
    from pieces.real_laden_ware import curve3
    c = hx("#7f9196", .1)
    W, top = 1.56, .90
    with m.part("body"):
        solid(m, -W / 2 + .02, W / 2 - .02, -.20, .24, .09, top - .03, .004, c, "paint", 3, axis="x")
    with m.part("plinth"):
        solid(m, -W / 2 + .04, W / 2 - .04, -.18, .24, 0, .095, .003, mul(c, .7), axis="x")
    with m.part("top"):
        solid(m, -W / 2, W / 2, -.235, .25, top - .03, top, .010, OAK, "fresh", 80, axis="x")
    for i in range(4):
        x = -W / 2 + .04 + (W - .08) * (i + .5) / 4
        for name, z, h in (("door", .37, .245), ("drawer", .745, .095)):
            with m.part(f"{name}{i}"):
                rings = [[V((x + sx * (.170 - o), -.2005 - d, z + sz * (h - o))) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for o, d in ((0, 0), (.003, .014), (.028, .014), (.034, .006), (.050, .006), (.056, .012))]
                m.loft(rings, "paint", 3, grain="around", tone=lambda a, b: mul(c, (.5, 1.05, 1.05, .75, .95, 1.05)[a]), smooth=20)
                m.flat(rings[-1], m.window("paint", 3, .1), c, (1, 0, 0))
            with m.part(f"{name}{i}.knob"):
                kx = x + (.13 * (1 if i % 2 == 0 else -1) if name == "door" else 0)
                kz = z + (.10 if name == "door" else 0)
                tube(m, [(kx, -.210, kz), (kx, -.222, kz), (kx, -.230, kz), (kx, -.236, kz)], [.006, .006, .013, .008], 9, BRASS)
    white, blue = hx("#ece8dd", .05), hx("#45597c", .05)
    for i, (x, z, r, rim) in enumerate(((-.52, 1.55, .135, blue), (-.20, 1.72, .165, hx("#7c8d72")), (-.16, 1.34, .105, blue), (.16, 1.52, .120, hx("#a4604c")), (.48, 1.70, .150, blue), (.46, 1.36, .100, hx("#7c8d72")), (-.56, 1.90, .095, hx("#a4604c")), (.14, 1.86, .110, blue), (-.52, 1.25, .095, hx("#7c8d72")))):
        with m.part(f"plate{i}"):                                # plates on the wall
            prof = [(.05, .010), (.60, .010), (.66, .014), (.93, .026), (1.0, .028), (.98, .022), (.62, .003), (.60, 0)]   # seen from the front
            rings = [[V((x + math.cos(TAU * j / 22) * r * q, .250 - y * 1.0, z + math.sin(TAU * j / 22) * r * q)) for j in range(22)] for q, y in prof]
            if (rings[2][1] - rings[2][0]).cross(rings[3][0] - rings[2][0]).y > 0:
                rings = [q[::-1] for q in rings]
            m.loft(rings, "paint", 8, tone=lambda a, b, rim=rim: rim if a in (3, 4) else mul(white, .93 if a < 3 else .8), smooth=40)
            hub = rings[0]                                       # closes the middle, looking into the shop (-y)
            if (hub[7] - hub[0]).cross(hub[14] - hub[0]).y > 0:
                hub = hub[::-1]
            m.flat(hub, m.window("paint", 8, .03), mul(white, .93), (1, 0, 0))
        for j in range(6):
            a = TAU * j / 6 + i
            with m.part(f"sprig{i}.{j}"):
                t = lambda q, rr: V((x + math.cos(a + q) * r * rr, .250 - .010 - .016 * max(0, (rr - .64) / .3) - .0012, z + math.sin(a + q) * r * rr))
                quad(m, [t(0, .70), t(.16, .78), t(0, .88), t(-.16, .78)], rim)
    def cup(x, y, tone, k):
        with m.part(f"cup{k}"):
            turned(m, [(.064, top + .004), (.066, top + .010), (.030, top + .004), (.022, top + .012), (.034, top + .03), (.043, top + .07), (.041, top + .07), (.03, top + .03), (.003, top + .022)], 16, lambda i, j: tone if i in (1, 5, 6) else white, smooth=45, centre=(x, y))
    for k, (x, y) in enumerate(((-.62, -.10), (-.44, -.12), (-.52, .06), (.56, -.10), (.68, .04))):
        cup(x, y, blue if k < 3 else hx("#a4604c"), k)
    with m.part("teapot"):
        z = top
        turned(m, [(.045, z), (.047, z + .006), (.078, z + .045), (.080, z + .070), (.046, z + .118), (.049, z + .125), (.030, z + .139), (.008, z + .143), (.010, z + .153), (.002, z + .164)], 20, lambda i, j: blue if i in (4, 5) else white, smooth=50, centre=(-.22, .0))
        tube(m, curve3([(-.160, 0, z + .040), (-.130, 0, z + .054), (-.118, 0, z + .084), (-.096, 0, z + .108)]), [.020, .019, .017, .015, .013, .011, .0095], 8, white, up=(0, 1, 0))
        tube(m, curve3([(-.284, 0, z + .102), (-.318, 0, z + .112), (-.336, 0, z + .088), (-.324, 0, z + .056), (-.294, 0, z + .040)]), .006, 6, white, up=(0, 1, 0))
    with m.part("bowl"):
        turned(m, [(.055, top), (.055, top + .01), (.085, top + .022), (.124, top + .062), (.140, top + .108), (.133, top + .108), (.116, top + .064), (.080, top + .028), (.003, top + .018)], 22, lambda i, j: hx("#8a9a80") if i > 4 else hx("#c9bfa9"), smooth=45, centre=(.12, .02))
    for k, (a, r) in enumerate(((0, .0), (.5, .07), (2.6, .07), (4.6, .07), (1.6, .05))):
        with m.part(f"apple{k}"):
            z = top + .045 + (.055 if k in (0, 4) else 0)
            turned(m, [(.006, z + .002), (.026, z + .008), (.036, z + .030), (.030, z + .052), (.012, z + .060), (.003, z + .054)], 10, hx(("#a8503c", "#b9a04c", "#9c4a3a", "#c08a4a", "#a8503c")[k]), centre=(.12 + math.cos(a) * r, .02 + math.sin(a) * r), smooth=60)
    with m.part("runner"):                                       # cloth across the top, hangs over the front
        rows = [[V((x, y, z)) for x in (-.02, .26)] for y, z in ((-.243, top - .16), (-.242, top - .02), (-.236, top + .0015), (.20, top + .0015))]
        for a, b in zip(rows, rows[1:]):
            quad(m, [a[0], a[1], b[1], b[0]], hx("#e0d8c6"), CLOTH, 60, 30)


# ---- what hangs in the window -------------------------------------------------------------------------------

@model("rlHang", "Hängende Dekoration", "Hanging decoration", "shop", [[.26, .78, .26], [.40, .86, .09], [.34, .74, .34], [1.20, .34, .04], [.50, .98, .03], [.50, .98, .03], [.30, .80, .30], [.36, .44, .012], [.004, 1, .004]], axis="y", variants=9, tris=(6, 3000))
def rl_hang(m, v):
    """Hangs from its upper end. 0 dried flowers, 1 wreath on a ribbon, 2 jug and cups on cords, 3 row of pennants (1.2 m), 4 poster fashion, 5 poster reading, 6 sheaf of wheat, 7 sign with the word NEU, 8 a single thread of 1 m."""
    ease(m, .7, .06)
    own_size(m, "rlHang", v)
    R = m.rng
    cord = hx("#8a7a5c")
    line = lambda a, b, r=.0016, n="cord": None
    def thread(name, a, b, r=.0016):
        with m.part(name):
            tube(m, [a, b], r, 4, cord, caps=(False, False))
    if v in (0, 6):
        top, knot = .78, .50
        thread("cord", (0, 0, knot), (0, 0, top))
        wheat = v == 6
        with m.part("tie"):
            turned(m, [(.016, knot - .05), (.021, knot - .045), (.021, knot - .015), (.016, knot - .01)], 10, hx("#a8745c") if not wheat else hx("#8c4148"), CLOTH, smooth=40)
        for i in range(34 if not wheat else 30):
            a, q = i * 2.39996, math.sqrt((i + .5) / 34)
            e = V((math.cos(a) * .105 * q, math.sin(a) * .105 * q, R.uniform(.05, .15)))
            b = V((math.cos(a) * .012 * q, math.sin(a) * .012 * q, knot - .03))
            u = (e - b).normalized()
            with m.part(f"stem{i}"):
                tube(m, [V((math.cos(a + 2) * .022 * q, math.sin(a + 2) * .022 * q, knot + .07 + .03 * (i % 3) / 2)), b, e], .0013, 3, hx("#a8975c") if wheat else hx("#8a8556"), caps=(False, False))
            if wheat:
                with m.part(f"ear{i}"):
                    tube(m, [e - u * .01, e + u * .012, e + u * .045, e + u * .066], [.003, .0078, .0062, .001], 5, mul(hx("#c9a661", .05), R.uniform(.85, 1.1)), CLOTH, density=130)
            elif i % 3 == 0:
                umbel(m, f"head{i}", e, .016, (hx("#b0726a", .08), hx("#c9a06c", .08), hx("#9a86a4", .08), hx("#d9cdb4", .08))[i % 4], 8, .012)
            else:
                with m.part(f"head{i}"):
                    tube(m, [e - u * .006, e + u * .006, e + u * .020, e + u * .030], [.003, .0095, .0080, .0015], 6, mul((hx("#c49a5e", .08), hx("#a8605a", .08), hx("#d8c6a4", .08), hx("#8f7a98", .08))[i % 4], R.uniform(.85, 1.1)), CLOTH, density=130)
    elif v == 1:
        wreath(m, "wreath", (0, 0, .20), .155, [hx("#7f9078", .1), hx("#6c7f66", .1), hx("#98a48c", .1)], 56, blooms=[(4.3, hx("#d9c3b4", .05)), (4.75, hx("#c08a80", .05)), (5.15, hx("#d9c3b4", .05))])
        with m.part("band"):
            for s in (0, 1):
                q = [(-.011, -.018, .36), (.011, -.018, .36), (.011, 0, .86), (-.011, 0, .86)]
                quad(m, q if not s else [(x, y + .001, z) for x, y, z in q[::-1]], hx("#a8605a"), CLOTH, 60)
    elif v == 2:
        for i, (x, y, z, c) in enumerate(((-.095, .02, .30, hx("#8fa0a4")), (.085, -.06, .16, hx("#e4ddcc")), (.055, .09, .44, hx("#b0685a")))):
            thread(f"cord{i}", (x, y, z + .10), (x, y, .74))
            with m.part(f"cup{i}"):
                turned(m, [(.026, z), (.030, z + .004), (.050, z + .035), (.055, z + .075), (.053, z + .094), (.050, z + .094), (.050, z + .07), (.03, z + .015), (.004, z + .010)], 16, lambda a, b, c=c: mul(c, .7 if a > 5 else 1), smooth=45, centre=(x, y))
            with m.part(f"ear{i}"):
                tube(m, [(x + .050, y, z + .075), (x + .078, y, z + .078), (x + .086, y, z + .050), (x + .046, y, z + .028)], .0048, 6, c, up=(0, 1, 0))
            with m.part(f"loop{i}"):
                tube(m, [(x - .050, y, z + .092), (x, y, z + .15), (x + .050, y, z + .092)], .0016, 4, cord, caps=(False, False))
    elif v == 3:
        n = 8
        h = lambda x: .34 - .16 * (1 - (x / .6) ** 2)
        with m.part("line"):
            tube(m, [(-.6 + 1.2 * i / 16, 0, h(-.6 + 1.2 * i / 16) - .002) for i in range(17)], .0018, 4, hx("#ded6c4"), caps=(False, False))
        for i in range(n):
            a, b = -.6 + 1.2 * (i + .08) / n, -.6 + 1.2 * (i + .92) / n
            t = hx(("#a8605a", "#d9c493", "#7d9080", "#d8cdb8", "#5f6f8a", "#c48a5a", "#8fa08a", "#b98a88")[i], .1)
            mid = (a + b) / 2
            c = V((mid, -.004 + .010 * math.sin(i * 2.3), h(mid) - .165))
            for s in (0, 1):
                with m.part(f"flag{i}.{s}"):
                    q = [V((a, 0, h(a))), c, V((b, 0, h(b)))]
                    ctr = V((mid, .010 * math.cos(i * 1.7) - .006, h(mid) - .06))
                    for p0, p1 in zip(q, q[1:] + q[:1]):
                        f = [p0, p1, ctr]
                        f = f[::-1] if s else f
                        f = [p + V((0, .0008 * s, 0)) for p in f]
                        w = m.window(CLOTH, 60, .1)
                        m.face(f, [w.uv(p.x + 1, p.z * .3) for p in f], mul(t, .8 if s else 1), 60)
    elif v in (4, 5):
        from pieces.real_laden_ware import poly
        W, H = .50, .70
        for s in (-1, 1):
            thread(f"cord{s}", (s * .20, 0, H), (s * .20, 0, .98))
        base = hx(("#d9cbb2", "#38505a")[v - 4], .05)
        with m.part("sheet"):
            solid(m, -W / 2, W / 2, -.002, .002, .012, H - .012, .0008, base, CLOTH, 40, axis="z")
        for z in (.006, H - .006):
            with m.part(f"stick{z}"):
                tube(m, [(-W / 2 - .002, 0, z), (W / 2 + .002, 0, z)], .007, 8, WALNUT)
        y = -.0026
        P = lambda pts, c, d=0: poly(m, [(a * W / 2, y - d * .0005, .35 + b * .32) for a, b in pts], c, "art")
        if v == 4:                                               # a coat in three colours, a hat
            P([(math.cos(TAU * j / 22) * .78, .10 + math.sin(TAU * j / 22) * .60) for j in range(22)], hx("#b9755c", .05))
            P([(-.16, .36), (.16, .36), (.34, .22), (.42, -.10), (.30, -.14), (.24, .02), (.40, -.80), (-.40, -.80), (-.24, .02), (-.30, -.14), (-.42, -.10), (-.34, .22)], hx("#3e4a5a", .05), 1)
            P([(-.16, .36), (0, .05), (.16, .36), (.05, .40), (-.05, .40)], hx("#e6dccb", .05), 2)
            P([(-.012, .06), (.012, .06), (.03, -.80), (-.03, -.80)], hx("#2b333f", .05), 2)
            P([(math.cos(TAU * j / 14) * .13, .52 + math.sin(TAU * j / 14) * .115) for j in range(14)], hx("#d9b79a", .05), 2)
            P([(-.30, .56), (.30, .60), (.15, .66), (.11, .78), (-.13, .76), (-.15, .64)], hx("#5a4334", .05), 3)
            write(m, "HERBST", .050, (0, y - .0022, .030), 0, hx("#3e4a5a", .05), name="word")
        else:                                                    # an open book below a moon
            P([(.34 + math.cos(TAU * j / 20) * .26, .52 + math.sin(TAU * j / 20) * .20) for j in range(20)], hx("#e6cf94", .05), 1)
            for s in (-1, 1):
                P([(0, -.34), (s * .30, -.24), (s * .74, -.34), (s * .74, -.02), (s * .30, .08), (0, -.02)], hx("#e9e1cc" if s < 0 else "#d9d0b8", .05), 1)
                for k in range(4):
                    P([(s * .10, -.06 - .065 * k), (s * .30, .01 - .065 * k), (s * .66, -.07 - .065 * k), (s * .66, -.085 - .065 * k), (s * .30, -.005 - .065 * k), (s * .10, -.075 - .065 * k)], hx("#6b6a62", .05), 2)
            for k, (a, b) in enumerate(((-.6, .6), (-.3, .78), (-.75, .32), (.0, .42), (.75, .2), (-.1, .18))):
                P([(a + math.cos(TAU * j / 8) * (.035 if j % 2 else .014), b + math.sin(TAU * j / 8) * (.026 if j % 2 else .010)) for j in range(8)], hx("#e6cf94", .05), 1)
            write(m, "LESUNG", .060, (0, y - .0022, .080), 0, hx("#e6cf94", .05), name="word")
    elif v == 8:
        thread("cord", (0, 0, 0), (0, 0, 1), .0014)
    else:
        W, H = .36, .24
        for s in (-1, 1):
            thread(f"cord{s}", (s * .13, 0, H), (0, 0, .44))
        with m.part("card"):
            solid(m, -W / 2, W / 2, -.005, .005, 0, H, .003, hx("#8c4148"), axis="x")
        write(m, "NEU", .125, (0, -.0055, .058), 0, CREAM, name="word")


@model("rlTag", "Preisschild", "Price tag", "shop", [[.085, .055, .032], [.085, .055, .032], [.085, .055, .032], [.12, .085, .036], [.12, .085, .036]], axis="y", variants=5, tris=(30, 700))
def rl_tag(m, v):
    """A folded card with a price written by hand, on a small foot."""
    ease(m, .9, .02)
    own_size(m, "rlTag", v)
    big = v > 2
    w, h = (.120, .085) if big else (.085, .055)
    c = hx(("#eee8d8", "#e9e2cc", "#f0ece0", "#eee8d8", "#33383a")[v], .03)
    a = .014
    with m.part("card"):
        quad(m, [(-w / 2, -a, 0), (w / 2, -a, 0), (w / 2, 0, h), (-w / 2, 0, h)], c)
        quad(m, [(w / 2, a, 0), (-w / 2, a, 0), (-w / 2, 0, h), (w / 2, 0, h)], mul(c, .8))
    with m.at((0, -a - .0006, 0), -math.degrees(math.atan(a / h)), "X"):
        ink = (.10, .09, .10) if v < 4 else (.88, .86, .80)
        text = ("3,20", "18,-", "0,95", "24,90", "49,-")[v]
        k = h * (.42 if not big else .34)
        text_ = text.replace("-", "")
        long = sum(.26 if q == "," else .50 if q == "1" else .66 for q in text_) * k + (.5 * k if "-" in text else 0)
        z = h * (.34 if not big else .24)
        x = number(m, text_, k, (-long / 2, 0, z), ink, "price", .07)
        if "-" in text:
            strokes(m, [(-long / 2 + x, z + k * .42), (-long / 2 + x + k * .5, z + k * .45)], k * .07, 0, ink, "dash")
        if big:                                                  # two lines of small writing
            for j, (p, q) in enumerate(((-.036, .030), (-.028, .022))):
                strokes(m, [(p, h * .80 - j * .009), ((p + q) / 2, h * .81 - j * .009), (q, h * .80 - j * .009)], .0011, 0, mul(ink, 1 if v < 4 else .8), f"line{j}")

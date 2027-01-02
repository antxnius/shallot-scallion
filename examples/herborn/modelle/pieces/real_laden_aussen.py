# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Outside on a shop: awnings of real cloth, corner piers, the seam between house and pavement
(edge stones, weeds), worn paint and the small things that hang on every old house."""

import math

from pieces.real_laden import BRASS, IRON, ease, mould, mul, own_size, solid, tube, turned
from pieces.real_laden_mode import hx
from pieces.real_laden_schild import sans, strokes
from toolkit.finish import model
from toolkit.model import TAU, V

CLOTH = "plaster"
ALU, CAP = (.60, .61, .61), (.16, .165, .17)
WHITE = (.76, .735, .68)
BAND = {1: (WHITE, (.50, .42, .32)), 2: (WHITE, (.33, .070, .058)), 3: (WHITE, (.095, .18, .125))}


def waves_of(m, n=6, lo=1):
    """A wavy line that fits itself after two metres, so that awnings can stand side by side."""
    w = [(k + lo, m.rng.uniform(.4, 1) / (k + 1) ** .5, m.rng.uniform(0, TAU)) for k in range(n)]
    s = sum(a for _, a, _ in w)
    return lambda x: sum(a * math.sin(math.pi * k * x + p) for k, a, p in w) / s


def colour_of(v, x):
    """Plain canvas, or stripes of 12.5 cm."""
    return BAND[v][int(math.floor((x + 1) / .125 + 1e-6)) % 2] if v in BAND else WHITE


class Cloth:
    """The stretched cloth between roller and front rail: 2 m wide, 1.30 m out, falls 0.50 m."""
    W, Y0, Y1, Z0, Z1 = 2.0, .60, -.66, .715, .235

    def __init__(self, m, v):
        self.v, self.ripple, self.streak, self.fine = v, waves_of(m, 5, 2), waves_of(m, 7, 3), waves_of(m, 9, 8)

    def at(self, x, t, off=0.0):
        sag = .034 * (4 * t * (1 - t)) * (1 + .12 * self.ripple(x))
        pull = .0060 * self.ripple(x * 1.0 + .3) * math.sin(math.pi * t) ** 1.2 + .0030 * self.fine(x) * t ** 2 * (1 - t) * 4
        return V((x, self.Y0 + (self.Y1 - self.Y0) * t, self.Z0 + (self.Z1 - self.Z0) * t - sag - pull + off))

    def tone(self, x, t, c=None):
        """Grey where rain runs down and below the case, a little bleached in the middle."""
        c = c or colour_of(self.v, x)
        run = max(0, self.streak(x) * .7 + .3 * self.fine(x))
        k = 1 - .26 * math.exp(-t * 11) - .16 * run * t ** 1.3 - .10 * max(0, t - .86) / .14
        return mul(c, (k, k * (1 - .015 * run), k * (1 - .045 * run * t)))


def columns(v):
    """Places across the cloth: a border of every stripe, and a seam every metre."""
    xs = [-1 + i * .125 for i in range(17)]
    for s in (-1, 0, 1):
        xs += [max(-1, min(1, s - .007)), max(-1, min(1, s + .007))]
    return sorted(set(round(x, 4) for x in xs))


def drop(v):
    """Lower edge of the valance: soft scallops, or straight with a little slack."""
    return (lambda x: .034 * (1 - abs(math.sin(math.pi * (x + 1) / .25)) ** .8)) if v != 4 else (lambda x: .004 * math.sin(math.pi * x * 3))


def valance(m, v, name, y, top, low, tone, ripple, amp=.014, sides=(0, 1), lip=.0):
    """A strip that hangs by itself: it swings a little to and fro, has a hem and a line of stitching above it."""
    n = 64
    xs = [-1 + 2 * i / n for i in range(n + 1)]
    slow = lambda x: .62 * math.sin(math.pi * 4 * x + .6) + .55 * ripple(x) + .25 * math.sin(math.pi * 11 * x + 2)
    def at(x, r, off):                                          # r: 0 above, 1 at the lower edge
        z = top + (low(x) - top) * r
        return V((x, y - amp * slow(x) * r ** .9 - .006 * r + off, z))
    levels = [0, .10, .48, .885, .90, 1.0]
    shade = [.80, 1.0, 1.0, .97, .66, .95]
    for s in sides:
        with m.part(f"{name}{s}"):
            w = m.window(CLOTH, 130, .25)
            for i in range(n):
                xm = (xs[i] + xs[i + 1]) / 2
                for j in range(5):
                    q = [(xs[i], j + 1), (xs[i + 1], j + 1), (xs[i + 1], j), (xs[i], j)]
                    off = lambda j: -.0012 * (j >= 4) + .0022 * s
                    pts = [at(x, levels[r], off(r)) for x, r in q]
                    k = [mul(tone(xm), shade[r if not (j == 4 and r == 4) else 5] * (.5 + .5 * 1) * (1 + .09 * math.cos(math.pi * 4 * x + .6) * levels[r])) for x, r in q]
                    uv = [w.uv(x + 1, levels[r] * .2) for x, r in q]
                    if s:
                        pts, uv, k = pts[::-1], uv[::-1], k[::-1]
                    m.face(pts, uv, k, 50)


@model("rlAwning", "Markise", "Awning", "shop", [[2, .77, 1.42] for _ in range(5)], variants=5, tris=(600, 2400))
def rl_awning(m, v):
    """Two metres of awning, tiles in length: case at the wall, cloth that sags between roller and rail, seams every metre,
    front rail of aluminium, a valance that hangs in soft waves. 0: plain canvas, wants a tint; 1: beige, 2: red, 3: green stripes; 4: plain, straight valance."""
    ease(m, .45, .25)
    own_size(m, "rlAwning", v)
    c = Cloth(m, v)
    xs, rows = columns(v), 10
    with m.part("cloth"):
        w = m.window(CLOTH, 130, .36)
        for a, b in zip(xs, xs[1:]):
            mid = (a + b) / 2
            seam = b - a < .02
            for j in range(rows):
                q = [(a, j + 1), (b, j + 1), (b, j), (a, j)]
                up = lambda x: .0022 if seam and min(abs(x - e) for e in (-1, 0, 1)) < 1e-6 else 0
                m.face([c.at(x, r / rows, up(x)) for x, r in q], [w.uv((r / rows) * 1.36, w.fold(x + 1)) for x, r in q], [mul(c.tone(x, r / rows, colour_of(v, mid)), .90 if seam else 1) for x, r in q], 40)
    valance(m, v, "valance", c.Y1 - .030, c.Z1 - .012, drop(v), lambda x: mul(colour_of(v, x), .95), c.ripple)
    with m.part("rail"):                                         # front rail: a closed profile with a groove that holds the valance
        y, z = c.Y1, c.Z1
        o = [(y + .030, z - .024), (y + .030, z + .010), (y + .010, z + .016), (y - .016, z + .012), (y - .032, z + .002), (y - .036, z - .008), (y - .031, z - .013), (y - .031, z - .019), (y - .035, z - .024)]
        mould(m, "x", o, -1, 1, ALU, density=10, closed=True, smooth=32)
    with m.part("case"):                                         # case at the wall, open below in front
        y, z = c.Y0, c.Z0
        o = [(y + .110, z + .050), (y + .020, z + .050), (y - .030, z + .040), (y - .056, z + .018), (y - .062, z + .008), (y - .056, z + .006), (y - .026, z + .028), (y + .020, z + .038), (y + .110, z + .038)]
        mould(m, "x", o, -1, 1, mul(ALU, 1.02), density=10, closed=True, smooth=35)
    with m.part("roller"):
        o = [(y + .055 + math.cos(TAU * i / 12) * .036, z - .010 + math.sin(TAU * i / 12) * .036) for i in range(12)]
        for a, b in zip(xs, xs[1:]):
            mould(m, "x", o, a, b, mul(colour_of(v, (a + b) / 2), .62), CLOTH, 130, closed=True, smooth=50)


@model("rlAwningLow", "Markise, Unterseite", "Awning, lower side", "shop", [[2, .50, 1.27] for _ in range(5)], variants=5, tris=(60, 700))
def rl_awning_low(m, v):
    """The lower side of the same cloth. A part of its own, because the sun shines through it: give it a tint of 1.5 to 2.5."""
    ease(m, .25, .15)
    own_size(m, "rlAwningLow", v)
    c = Cloth(m, v)
    rows = 7
    xs = columns(v) if v in BAND else [-1, -.5, -.007, .007, .5, 1]
    with m.part("cloth"):
        w = m.window(CLOTH, 130, .36)
        for a, b in zip(xs, xs[1:]):
            seam = b - a < .02
            for j in range(rows):
                q = [(a, j), (b, j), (b, j + 1), (a, j + 1)]
                t = lambda x, r: mul(colour_of(v, (a + b) / 2), (1.18 - .30 * math.exp(-r / rows * 8)) * (.72 if seam else 1))
                pts = [c.at(x, r / rows, -.005) for x, r in q]
                m.face(pts, [w.uv((r / rows) * 1.36, w.fold(x + 1)) for x, r in q], [t(x, r) for x, r in q], 40)


@model("rlAwningIn", "Markise, eingerollt", "Awning, rolled in", "shop", [[2, .33, .25] for _ in range(5)], variants=5, tris=(300, 1900))
def rl_awning_in(m, v):
    """The same awning rolled in: the case, a little cloth, rail and valance. Variants as rlAwning."""
    ease(m, .5, .15)
    own_size(m, "rlAwningIn", v)
    ripple = waves_of(m, 5, 2)
    with m.part("case"):
        o = [(.125, .33), (-.020, .33), (-.070, .318), (-.100, .292), (-.108, .262), (-.101, .262), (-.092, .286), (-.064, .308), (-.020, .318), (.125, .318)]
        mould(m, "x", o, -1, 1, ALU, density=10, closed=True, smooth=35)
    n = 16
    with m.part("roll"):
        o = [(.020 + math.cos(math.radians(a)) * .047, .262 + math.sin(math.radians(a)) * .047) for a in range(-180, 91, 30)]
        for i in range(n):
            a, b = -1 + i * .125, -1 + (i + 1) * .125
            mould(m, "x", o, a, b, mul(colour_of(v, (a + b) / 2), .85), CLOTH, 130, smooth=60)
    with m.part("rail"):
        y, z = -.070, .232
        o = [(y + .030, z - .024), (y + .030, z + .010), (y + .010, z + .016), (y - .016, z + .012), (y - .032, z + .002), (y - .036, z - .008), (y - .031, z - .013), (y - .031, z - .019), (y - .035, z - .024)]
        mould(m, "x", o, -1, 1, ALU, density=10, closed=True, smooth=32)
    valance(m, v, "valance", -.100, .220, drop(v), lambda x: mul(colour_of(v, x), .95), ripple, .009)


@model("rlAwningArm", "Markisenarm", "Awning arm", "shop", [[.46, .44, 1.25], [.46, .44, 1.25], [.03, .11, .14], [.03, .11, .14]], variants=4, tris=(40, 700))
def rl_awning_arm(m, v):
    """0, 1: folding arm, its elbow to the right or to the left; 2, 3: cap at the end of the rail and the case (left, right)."""
    ease(m, .4, .15)
    own_size(m, "rlAwningArm", v)
    if v > 1:
        s = -1 if v == 2 else 1
        with m.part("cap"):
            solid(m, -.011, .011, -.062, .062, 0, .096, .012, CAP, "paint", 10, axis="x")
        with m.part("screw"):
            tube(m, [(s * .010, 0, .05), (s * .0135, 0, .05)], [.009, .007], 8, ALU)
        return
    s = 1 if v == 0 else -1
    a, b, c = V((-s * .18, .535, .40)), V((s * .18, .02, .215)), V((-s * .18, -.585, .012))
    with m.part("bracket"):
        solid(m, a.x - .035, a.x + .035, .585, .612, .31, .47, .005, ALU, "paint", 10, axis="z")
        solid(m, a.x - .024, a.x + .024, .520, .590, .365, .435, .007, ALU, "paint", 10)
    for k, (p, q, r) in enumerate(((a, b, .0225), (b, c, .0185))):
        with m.part(f"arm{k}"):
            tube(m, [p, q], r, 10, mul(ALU, (1, .96)[k]), "paint", 55, 10, squash=.72, up=(0, 0, 1))
    with m.part("elbow"):
        tube(m, [b + V((0, 0, -.030)), b + V((0, 0, -.026)), b + V((0, 0, .026)), b + V((0, 0, .030))], [.028, .034, .034, .028], 12, mul(ALU, .9), "paint", 40, 10)
    with m.part("end"):
        solid(m, c.x - .030, c.x + .030, c.y - .030, c.y + .030, .0, .036, .007, CAP, "paint", 10)
    with m.part("cable"):                                        # the cord of the spring
        tube(m, [a + V((0, -.04, -.028)), a.lerp(b, .5) + V((0, 0, -.034)), b + V((0, .03, -.028))], .0035, 5, CAP)


# ---- piers ------------------------------------------------------------------------------------------------

@model("rlPier", "Pfeilerschicht", "Course of a pier", "shop", [.62, .46, .62], axis="y", variants=12, tris=(30, 420))
def rl_pier(m, v):
    """One course of a pier, stack them and turn each by a quarter at random. 0-2 sandstone with a joint below, 4-6 smooth render with a fine
    groove above, 8-10 plain plaster without a joint; 3, 7, 11 the lowest course of each, splashed and damp."""
    kind, k = v // 4, v % 4
    ease(m, .35, .08)
    foot = k == 3
    R, H = .31, .46
    def splash(p):
        if not foot:
            return 1.0
        a = math.atan2(p.y, p.x)
        edge = .25 + .07 * math.sin(a * 5 + 1) + .05 * math.sin(a * 11)
        t = max(0, 1 - p.z / edge)
        return 1 - .50 * t ** .8 * (.8 + .2 * math.sin(a * 17))
    if kind == 0:
        hue = [(1.0, .985, .955), (.93, .945, .955), (1.0, .955, .90), (.90, .90, .885)][k]
        t = (.94, .84, 1.0, .86)[k]
        with m.part("joint"):
            solid(m, -.298, .298, -.298, .298, 0, .03, .001, (.34, .33, .31), "stone", axis="x")
        strip, density, z0, tone = "stone", 80, .007 + .002 * k, mul(hue, t)
        prof = [(.0, z0), (.0, z0 + .0)]
        c, rows = .008 + .003 * k, [z0, z0 + .010, .10, .22, .34, H - .010, H]
        inset = [.010, 0, 0, 0, 0, 0, .009]
    else:
        strip, density, c = CLOTH, 130, .014
        tone = mul((.56, .56, .545), (1, .985, 1.01, 1)[k]) if kind == 1 else mul((.80, .78, .73), (1, .99, 1.01, 1)[k])
        g = .010 if kind == 1 else 0
        rows = [0, .06, .14, .24, .36, H - .022, H - .012, H - .006, H]
        inset = [0, 0, 0, 0, 0, 0, g * .8, g, g * .2]
    n = 5                                                        # points along each side, for the splashes and a little unevenness
    def ring(z, d, i):
        out = []
        for q in range(4):
            a = math.radians(90 * q)
            for j in range(n + 1):
                s = -1 + 2 * j / n
                x, y = R - d - (c if j in (0, n) else 0) * .0, s * (R - c)
                wob = .0022 * math.sin(s * 5 + q * 2 + z * 9 + v) if 0 < j < n and kind == 0 and 0 < i < len(rows) - 1 else 0
                x -= abs(wob)
                out.append(V((x * math.cos(a) - y * math.sin(a) * (1 - d / R), x * math.sin(a) + y * math.cos(a) * (1 - d / R), z)))
        return out
    rings = [ring(z, d, i) for i, (z, d) in enumerate(zip(rows, inset))]
    def shade(i, j):
        p = rings[i][j]
        low = .62 if inset[i] > .004 and kind == 1 else .92 if inset[i] > .004 else 1
        knock = 1.06 if j % (n + 1) in (0, n) else 1
        return mul(tone, low * knock * splash(p))
    with m.part("stone"):
        m.loft(rings, strip, density, grain="around", tone=shade, smooth=38)
        if kind == 0:
            m.cap(rings[0][::-1], strip, density, tone=mul(tone, .5))
            m.cap(rings[-1], strip, density, tone=mul(tone, .9))


# ---- where the house stands on the pavement ---------------------------------------------------------------

@model("rlKerb", "Randsteine", "Edge stones", "shop", [[1, .05, .17] for _ in range(4)], variants=4, tris=(80, 620))
def rl_kerb(m, v):
    """A metre of small stones along the foot of a house, earth in the joints and heaped up at the wall. Sinks a little into the pavement."""
    ease(m, .5, .06)
    own_size(m, "rlKerb", v)
    R = m.rng
    n = (5, 6, 4, 5)[v]
    cuts = [-.5] + [-.5 + (i + R.uniform(-.18, .18)) / n for i in range(1, n)] + [.5]
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        y0, y1, h = -.085 + R.uniform(0, .012), .060 + R.uniform(-.008, .006), .034 + R.uniform(-.008, .010)
        t = R.uniform(.62, 1.0)
        hue = R.choice(((1, .99, .97), (.95, .98, 1.0), (1, .95, .90)))
        a, b = a + .005, b - .005
        k = .012
        def out(d, z, s=0.0):
            x0, x1, p, q = a + d, b - d, y0 + d, y1 - d
            e = .012 + .004 * i % .01
            return [V((x, y, z + s * (x - (a + b) / 2))) for x, y in ((x0 + e, p), (x1 - e, p), (x1, p + e), (x1, q - e), (x1 - e, q), (x0 + e, q), (x0, q - e), (x0, p + e))]
        tilt = R.uniform(-.04, .04)
        rings = [out(0, 0), out(0, h * .55, tilt * .5), out(.004, h * .85, tilt), out(k, h, tilt)]
        with m.part(f"stone{i}"):
            m.loft(rings, "stone", 80, grain="around", tone=lambda p, q, t=t, hue=hue: mul(hue, t * (.38, .72, 1.0, 1.0)[p]), smooth=50)
            m.cap(rings[-1], "stone", 80, tone=mul(hue, t))
    with m.part("earth"):                                        # the joints, and a low slope against the wall
        xs = [-.5 + i / 10 for i in range(11)]
        w = m.window("earth", 60, .15)
        bump = lambda x: .010 + .012 * abs(math.sin(x * 9 + v)) * (.25 - x * x) * 4
        rows = [(-.085, lambda x: .003), (-.02, lambda x: .016), (.052, lambda x: .020), (.085, lambda x: .024 + bump(x))]
        for (y0, f0), (y1, f1) in zip(rows, rows[1:]):
            for a, b in zip(xs, xs[1:]):
                q = [V((a, y0, f0(a))), V((b, y0, f0(b))), V((b, y1, f1(b))), V((a, y1, f1(a)))]
                m.face(q, [w.uv(p.x + .5, w.fold(p.y + .1)) for p in q], (.50, .48, .44), 50)
    with m.part("size"):
        pass


@model("rlWeed", "Unkraut in der Fuge", "Weeds in a joint", "shop", [[.20, .15, .14], [.19, .10, .13], [.24, .030, .09], [.13, .09, .10]], variants=4, tris=(60, 700))
def rl_weed(m, v):
    """0 a tuft of grass, 1 dandelion with one flower, 2 cushions of moss, 3 a few blades."""
    from pieces.real_laden_ware import leaf, umbel
    ease(m, .5, .06, True)
    own_size(m, "rlWeed", v)
    R = m.rng
    green = [hx(c, .1) for c in ("#5f7040", "#6f8049", "#4d6137", "#82875a")]
    if v in (0, 3):
        for i in range(26 if v == 0 else 11):
            a = R.uniform(0, 360)
            b = V((R.uniform(-.045, .045), R.uniform(-.012, .012), 0))
            leaf(m, f"blade{i}", b, a, R.uniform(58, 86), R.uniform(.07, .16) * (1 if v == 0 else .7), .0055, mul(R.choice(green), R.uniform(.8, 1.15)), R.uniform(20, 75), 3, .25, (.9, 1, .7, 0))
    elif v == 1:
        for i in range(11):
            leaf(m, f"leaf{i}", V((0, 0, .003)), i * 137.5, R.uniform(12, 42), R.uniform(.075, .105), .026, mul(R.choice(green[:3]), R.uniform(.85, 1.1)), 45, 4, .2, (.25, .6, .8, 1, 0))
        with m.part("stalk"):
            tube(m, [(0, 0, 0), (.006, -.004, .05), (.014, -.008, .085)], .0016, 4, hx("#8f9a6a"), caps=(False, False))
        umbel(m, "flower", V((.014, -.008, .088)), .011, hx("#d2a93a", .05), 10, .009)
    else:
        for i in range(9):
            x, y, r = -.10 + .025 * i + R.uniform(-.008, .008), R.uniform(-.018, .018), R.uniform(.014, .028)
            with m.part(f"moss{i}"):
                turned(m, [(r, 0), (r * .92, r * .35), (r * .6, r * .62), (.002, r * .72)], 9, mul(hx("#66703c", .1), R.uniform(.75, 1.15)), "lichen", 60, (x, y))


# ---- worn paint and small things on the wall ---------------------------------------------------------------

@model("rlChip", "Abgeplatzter Lack", "Chipped paint", "shop", [[.11, .16, .002], [.11, .22, .002], [.60, .05, .002], [.60, .05, .002]], variants=4, tris=(20, 420))
def rl_chip(m, v):
    """Thin flakes of bare wood and old primer to lay onto painted joinery: 0, 1 upright for the foot of a post, 2, 3 lying for rails and sills."""
    ease(m, 0)
    own_size(m, "rlChip", v)
    R = m.rng
    W, H = (.055, (.16, .22)[v]) if v < 2 else (.30, .05)
    spots = []
    for i in range(15 if v < 2 else 22):
        z = H * R.random() ** (2.0 if v < 2 else 1.3)
        side = R.choice((-1, 1))
        x = side * W * (1 - .55 * R.random() ** 1.6) if v < 2 else R.uniform(-W, W)
        spots.append((x, z, R.uniform(.0018, .0075) * (1.4 if z < H * .3 else 1)))
    w = m.window("fresh", 80, .05)
    for i, (x, z, r) in enumerate(spots):
        n = R.choice((5, 6, 7))
        p0 = R.uniform(0, TAU)
        rr = [R.uniform(.55, 1.25) for _ in range(n)]
        pts = [(x + math.cos(p0 + TAU * k / n) * r * rr[k] * (1 if v < 2 else 1.9), z + math.sin(p0 + TAU * k / n) * r * rr[k] * (1.9 if v < 2 else 1)) for k in range(n)]
        pts = [(max(-W, min(W, a)), max(0, min(H, b))) for a, b in pts]
        t = R.choice(((.62, .56, .48), (.50, .44, .36), (.74, .71, .66), (.40, .34, .27)))
        with m.part(f"flake{i}"):
            area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
            if abs(area) < 2e-6 or len({(round(a, 4), round(b, 4)) for a, b in pts}) < n:
                continue
            lie = -.0002 - .0011 * R.random()
            f = [V((a, lie, b)) for a, b in pts]
            m.face(f if area > 0 else f[::-1], [w.uv(p.x + .5, p.z * .2) for p in (f if area > 0 else f[::-1])], t)


@model("rlFit", "Kleines an der Hauswand", "Small things on the wall", "shop", [[.34, .42, .12], [.11, .19, .022], [.19, .15, .012], [.17, .25, .085], [.11, 2.0, .05], [.26, .18, .012], [.19, .15, .012], [.19, .15, .012]], axis="y", variants=8, tris=(40, 1500))
def rl_fit(m, v):
    """0 letter box, 1 bell plate, 2 house number, 3 alarm box, 4 cable with a junction box, 5 brass plate."""
    ease(m, .6, .05)
    own_size(m, "rlFit", v)
    if v == 0:
        c = hx("#39463f")
        with m.part("box"):
            o = [(.055, 0), (.055, .40), (-.030, .40), (-.055, .385), (-.055, .010), (-.050, 0)]
            mould(m, "x", o, -.16, .16, c, density=10, closed=True, ends=(True, True), smooth=25)
        with m.part("flap"):
            solid(m, -.170, .170, -.066, .056, .392, .412, .008, mul(c, 1.25), "paint", 10, axis="x")
            solid(m, -.135, .135, -.062, -.054, .318, .366, .004, mul(c, 1.15), "paint", 10, axis="x")
        with m.part("name"):
            solid(m, -.050, .050, -.060, -.054, .235, .262, .002, (.72, .70, .62), "paint", 10, axis="x")
        sans(m, "M. Weber", .020, (0, -.0603, .2425), 0, (.05, .05, .05), resolution=1)
        with m.part("lock"):
            tube(m, [(.0, -.054, .165), (.0, -.060, .165)], [.011, .009], 10, mul(ALUBRIGHT, .9))
    elif v == 1:
        with m.part("plate"):
            solid(m, -.055, .055, -.004, .006, 0, .19, .004, mul(BRASS, 1.05), "paint", 10, axis="z")
        for i, n in enumerate(("Weber", "Praxis", "Lindner")):
            z = .150 - i * .052
            with m.part(f"bell{i}"):
                tube(m, [(.032, -.003, z), (.032, -.008, z), (.032, -.012, z)], [.0125, .0125, .0075], 12, (.72, .70, .64))
            with m.part(f"field{i}"):
                solid(m, -.046, .012, -.0062, -.003, z - .010, z + .010, .001, (.74, .72, .64), "paint", 10, axis="x")
            sans(m, n, .0135, (-.017, -.0064, z - .0045), 0, (.05, .05, .05), name=f"name{i}", resolution=1)
    elif v in (2, 6, 7):                                         # house numbers
        with m.part("plate"):
            solid(m, -.095, .095, -.004, .005, 0, .15, .004, (.030, .060, .130), "paint", 10, axis="x")
        for k, a in enumerate(((-.087, .087, .007, .0095), (-.087, .087, .1405, .143))):
            with m.part(f"rim{k}"):
                solid(m, a[0], a[1], -.0048, -.0035, a[2], a[3], .0003, (.80, .80, .76), "paint", 10, axis="x")
        sans(m, {2: "12", 6: "7", 7: "21"}[v], .135, (0, -.0046, .028), 0, (.82, .82, .78), resolution=3)
    elif v == 3:
        with m.part("box"):
            rings = [[V((x * s, y0, .125 + (z - .125) * s)) for x, z in ((-.080, .03), (.080, .03), (.080, .24), (.050, .25), (-.050, .25), (-.080, .24))] for s, y0 in ((1, .035), (1, -.022), (.92, -.036), (.5, -.040))]
            m.loft(rings, "paint", 10, grain="around", tone=(.70, .68, .62), smooth=40)
            m.cap(rings[-1], "paint", 10, tone=(.70, .68, .62))
        with m.part("light"):
            tube(m, [(0, -.004, .035), (0, -.004, .018), (0, -.004, .002)], [.026, .025, .014], 12, (.62, .24, .05))
        with m.part("slots"):
            for i in range(4):
                solid(m, -.035, .035, -.0420, -.0390, .10 + i * .014, .105 + i * .014, .0008, (.12, .12, .12), "paint", 10, axis="x")
    elif v == 4:
        t = (.42, .41, .38)
        with m.part("cable"):
            tube(m, [(0, .012, 0), (.002, .010, .5), (-.002, .012, 1.0), (.003, .010, 1.5), (0, .012, 2.0)], .0065, 7, t, "paint", density=10)
        for i in range(5):
            with m.part(f"clip{i}"):
                solid(m, -.016, .016, .001, .020, .12 + i * .44, .134 + i * .44, .002, mul(t, .8), "paint", 10, axis="x")
        with m.part("joint"):
            solid(m, -.045, .045, -.022, .020, 1.30, 1.39, .008, (.55, .54, .50), "paint", 10, axis="z")
            for x in (-.03, .03):
                for z in (1.315, 1.375):
                    tube(m, [(x, -.021, z), (x, -.0235, z)], [.005, .004], 6, mul(t, .6))
    else:
        with m.part("plate"):
            solid(m, -.13, .13, -.004, .005, 0, .18, .004, mul(BRASS, .95), "paint", 10, axis="x")
        for x in (-.118, .118):
            for z in (.012, .168):
                with m.part(f"screw{x}{z}"):
                    tube(m, [(x, -.0035, z), (x, -.007, z)], [.005, .004], 7, mul(BRASS, .6))
        sans(m, "HAUS AM MARKT", .026, (0, -.0045, .112), 0, (.07, .05, .03), resolution=2)
        sans(m, "erbaut 1612", .020, (0, -.0045, .070), 0, (.07, .05, .03), name="two", resolution=1)
        strokes(m, [(-.06, .050), (0, .052), (.06, .050)], .0010, -.0046, (.07, .05, .03), "rule")


ALUBRIGHT = (.72, .72, .71)

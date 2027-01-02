# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Bread with real cuts: the crust is pressed in where the knife went, one side of the cut has risen to an ear."""

import math

from pieces.real_laden import ease, mul, own_size, solid, tube
from pieces.real_laden_mode import CLOTH, hx, skin
from toolkit.finish import model
from toolkit.model import TAU, V

DARK, CHEST, GOLD_, PALE, CRUMB, FLOUR = hx("#5a341c", .05), hx("#8a5630", .05), hx("#c48d4e", .05), hx("#dcb57c", .05), hx("#ecd3a4", .03), hx("#efe6d4", .03)


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def bump(x, c, w):
    return math.exp(-((x - c) / w) ** 2)


def loaf(m, name, l, w, h, crust=CHEST, cuts=3, slant=.5, flour=.3, blunt=2.6, at=(0, 0, 0), turn=0, tilt=0, n=14, depth=.10, long=False, top=None, bend=0.0, plain=4):
    """Bread along X, flat below. cuts: how many scores across (slanted), long: one score lengthwise instead.
    blunt: 2 = pointed ends, 6 = square ends. top: what lies on it, a colour for seeds or coarse flour."""
    R = m.rng
    p = [R.uniform(0, TAU) for _ in range(5)]
    half = min(.13, .024 / l * 2) if not long else 0             # half width of a cut, in lengths from -1 to 1
    ts = []
    if cuts and not long:
        c = [(-1 + 2 * (i + .5) / cuts) * .70 + R.uniform(-.02, .02) for i in range(cuts)]
        ts = [q + half * e for q in c for e in (-1.0, -.55, -.1, .45, .8, 1.35)]
    else:
        c = []
        ts = [-.72 + 1.44 * i / 9 for i in range(10)]
    ts = sorted([-.992, -.955, -.88] + ts + [.88, .955, .992])
    ts = [t for i, t in enumerate(ts) if i == 0 or t - ts[i - 1] > .012]
    angles = [TAU * (j + .5) / n for j in range(n)]
    if long:                                                     # columns close to the cut on top
        angles = [math.radians(a) for a in (20, 48, 66, 78, 86, 94, 104, 116, 136, 165, 205, 240, 300, 335)]
    score = [R.uniform(.9, 1.1) for _ in range(8)]
    rings, cols = [], []
    for t in ts:
        k = max(.03, 1 - abs(t) ** blunt) ** .5
        wid = k * (1 + .03 * math.sin(t * 5 + p[0]))
        ring, tone = [], []
        for j, a in enumerate(angles):
            y, z = math.cos(a), math.sin(a)
            up = max(0, min(1, (z - .28) / .45))
            r, pale, ear = 1.0, 0.0, 0.0
            if long:
                side = a - math.pi / 2 - .06 * math.sin(t * 7 + p[1])
                open_ = max(0, 1 - (t / .74) ** 2) ** .5
                dip = bump(side, .02, .17) * open_
                ear = bump(side, -.33, .12) * open_
                r += .07 * ear - depth * 1.5 * dip
                pale = dip
            for i, q in enumerate(c):
                e = (t - q) / half + .25 * math.sin(a * 2 + i)
                dip = bump(e, -.15, .50) * up * score[i]
                e1 = bump(e, .85, .30) * up
                r += .040 * e1 - depth * dip
                pale, ear = max(pale, dip), max(ear, e1)
            r += .015 * math.sin(3 * a + t * 6 + p[2])
            zz = (h * .5 + h * .5 * z * r * (1 if z > 0 else .0)) * (k if z > 0 else 1) if z > 0 else h * .5 * k * (1 + z * .98) * (1 if z > -.5 else 1)
            if z <= 0:
                zz = max(.0, h * .5 * k * (1 - min(1, -z * 1.7)))
            yy = y * w / 2 * wid * (r if z > 0 else (1 - .10 * max(0, -z)))
            fade = 1 - abs(t) ** 4
            ring.append(V((t * l / 2 + slant * yy * fade * (0 if long else 1), yy + bend * (1 - t * t), zz + .0015)))
            side_dark = bump(z, .15, .35)
            col = mix(crust, DARK, .30 * max(0, z) ** 2 + .22 * abs(t) ** 6)
            col = mix(col, GOLD_, .45 * side_dark)
            col = mix(col, PALE, .75 * max(0, min(1, (-z + .05) * 2)))
            dust = flour * max(0, z) ** 1.5 * (.55 + .45 * math.sin(t * 9 + a * 3 + p[3]) * math.sin(a * 5 + p[4]))
            col = mix(col, FLOUR if top is None else top, dust)
            col = mix(col, CRUMB, .95 * pale)
            col = mix(col, DARK, .80 * ear)
            tone.append(col)
        rings.append(ring)
        cols.append(tone)
    with m.at(at, turn, "Z"), m.at((0, 0, 0), tilt, "Y"):
        skin(m, name, rings, lambda i, j: cols[i][j], CLOTH, 62, True, 110, (cols[0][0], cols[-1][0]))


def round_loaf(m, name, d, h, crust=DARK, flour=.50, at=(0, 0, 0), turn=0, n=26, kind="cross"):
    """A large round loaf, floury, torn open in a cross or in rings of the basket it rose in."""
    R = m.rng
    p = R.uniform(0, TAU)
    lev = [(.70, .0), (.95, .10), (1.0, .28), (.965, .48), (.87, .68), (.72, .83), (.55, .925), (.38, .975), (.20, .995), (.06, 1.0)]
    rings, cols = [], []
    for i, (q, z) in enumerate(lev):
        ring, tone = [], []
        for j in range(n):
            a = TAU * j / n
            x, y = math.cos(a) * q, math.sin(a) * q
            if kind == "cross":
                u = min(abs(x + .05 * math.sin(y * 7 + p)), abs(y + .05 * math.sin(x * 6 + p)))
                fade_ = max(0, min(1, (.80 - q) / .35))
                deep = bump(u, 0, .065) * fade_
                lip = bump(u, .15, .05) * fade_
            else:
                deep, lip = 0, 0
            z_ = z * h * (1 - .085 * deep + .022 * lip) + (.012 * math.sin(3 * a + p) * h)
            ring.append(V((x * d / 2, y * d / 2, max(0, z_))))
            col = mix(crust, CHEST, .5 + .5 * math.sin(a * 4 + i * 1.3 + p)) if z > .2 else PALE
            ringy = .5 + .5 * math.cos(q * 34) if kind != "cross" else .75 + .25 * math.sin(a * 9 + i * 2)
            col = mix(col, FLOUR, flour * (z > .12) * ringy)
            col = mix(mix(col, CRUMB, deep), DARK, .8 * lip)
            tone.append(col)
        rings.append(ring)
        cols.append(tone)
    with m.at(at, turn, "Z"):
        skin(m, name, rings, lambda i, j: cols[i][j], CLOTH, 62, True, 110, (PALE, cols[-1][0]))


def slice_(m, name, at, turn, w, h, t=.016):
    """A slice that leans: pale crumb, dark rim."""
    n = 14
    shape = [(math.cos(TAU * j / n) * w / 2, h * .5 + h * .5 * math.copysign(abs(math.sin(TAU * j / n)) ** .7, math.sin(TAU * j / n))) for j in range(n)]
    with m.at(at, turn, "Z"), m.at((0, 0, 0), -17, "X"):
        for s in (1, -1):
            with m.part(f"{name}{s}"):
                win = m.window(CLOTH, 130, .1)
                for a, b in zip(shape, shape[1:] + shape[:1]):
                    q = [V((a[0], -s * t / 2, a[1])), V((b[0], -s * t / 2, b[1])), V((0, -s * t / 2, h * .5))]
                    f = [mix(CHEST, CRUMB, .25), mix(CHEST, CRUMB, .25), mul(CRUMB, .97)]
                    m.face(q if s > 0 else q[::-1], [win.uv(v.x + .2, v.z) for v in (q if s > 0 else q[::-1])], f if s > 0 else f[::-1], 0)
        with m.part(name + ".rim"):
            m.loft([[V((x, -t / 2, z)) for x, z in shape], [V((x, t / 2, z)) for x, z in shape]], CLOTH, 110, tone=CHEST, smooth=60)


def roll(m, name, kind, at, turn, tilt=0, k=1.0):
    """0 round with one cut, 1 double roll, 2 poppy seed, 3 dark grain roll, 4 long milk roll."""
    u = m.rng.uniform(.93, 1.07) * k
    if kind == 0:
        loaf(m, name, .100 * u, .078 * u, .056 * u, mix(GOLD_, CHEST, m.rng.uniform(0, .5)), 1, .1, .22, 2.3, at, turn, tilt, 9, .16, True)
    elif kind == 1:
        loaf(m, name, .108 * u, .074 * u, .052 * u, mix(GOLD_, PALE, .25), 1, 0, .35, 2.4, at, turn, tilt, 9, .22)
    elif kind == 2:
        loaf(m, name, .098 * u, .078 * u, .054 * u, mix(GOLD_, CHEST, .3), 1, .1, .95, 2.3, at, turn, tilt, 9, .15, True, (.10, .10, .12))
    elif kind == 3:
        loaf(m, name, .104 * u, .070 * u, .050 * u, mix(DARK, CHEST, .5), 2, .5, .60, 2.5, at, turn, tilt, 9, .15, False, hx("#c8ab74", .05))
    else:
        loaf(m, name, .140 * u, .056 * u, .046 * u, mix(CHEST, GOLD_, .35), 4, .7, .05, 2.6, at, turn, tilt, 9, .16)


def weave(m, r0, r1, h, rows, staves=18, name="basket", tone=None, liner=True):
    """A woven basket: upright rods, flat bands that run in front of one rod and behind the next, a plaited rim that is not quite round."""
    R = m.rng
    tone = tone or hx("#a87a48", .06)
    n = staves * 2
    wob = [R.uniform(0, TAU) for _ in range(3)]
    def rad(a, z):
        return r0 + (r1 - r0) * (z / h) ** .85 + .004 * math.sin(2 * a + wob[0]) * z / h + .002 * math.sin(3 * a + wob[1])
    at = lambda a, r, z: V((math.cos(a) * r, math.sin(a) * r, z))
    for i in range(staves):
        a = TAU * i / staves
        with m.part(f"{name}.rod{i}"):
            tube(m, [at(a, rad(a, z) - .0035, z) for z in (.004, h * .5, h - .004)], .0032, 4, mul(tone, .62), CLOTH, density=130, caps=(False, False))
    step = h / rows
    for k in range(rows):
        z = step * (k + .5)
        t = mul(tone, R.uniform(.82, 1.14))
        with m.part(f"{name}.band{k}"):
            w = m.window(CLOTH, 130, .1)
            prof = [(-.0005, -.50), (.0034, -.20), (.0034, .20), (-.0005, .50)]
            pts = []
            for j in range(n + 1):
                a = TAU * j / n
                io = math.cos(math.pi * (j + k * 2) / 2) * .0038 if j % 2 == 0 else 0
                zz = z + .0015 * math.sin(a * 3 + k * 1.9 + wob[2])
                pts.append([at(a, rad(a, zz) + io + o, zz + e * step * 1.02) for o, e in prof])
            pts[-1] = pts[0]
            for j in range(n):
                lit = 1.08 if math.cos(math.pi * (j + .5 + k * 2) / 2) > 0 else .80
                for e in range(3):
                    q = [pts[j][e], pts[j + 1][e], pts[j + 1][e + 1], pts[j][e + 1]]
                    m.face(q, [w.uv(.01 * (j % 3), 0), w.uv(.01 * (j % 3) + .01, 0), w.uv(.01 * (j % 3) + .01, .01), w.uv(.01 * (j % 3), .01)], mul(t, lit * (.72, 1.05, .9)[e]), 50)
    for s in range(2):                                           # the rim: two strands wound around each other
        with m.part(f"{name}.rim{s}"):
            q = 36
            line = [at(TAU * j / q, rad(TAU * j / q, h) + .0055 * math.cos(math.pi * j / 2 + math.pi * s), h + .002 + .0055 * math.sin(math.pi * j / 2 + math.pi * s) + .003 * math.sin(TAU * j / q * 2 + wob[1])) for j in range(q + 1)]
            tube(m, line, .0062, 5, mul(tone, (.95, 1.1)[s]), CLOTH, density=130, caps=(False, False))
    with m.part(name + ".bottom"):
        c = [at(TAU * i / 18, r0 - .006, .006) for i in range(18)]
        m.cap(c, CLOTH, 100, mul(tone, .35))
    if liner:                                                    # dark inside
        with m.part(name + ".inside"):
            a = [[at(TAU * i / 18, rad(TAU * i / 18, z) - .0075, z) for i in range(18)][::-1] for z in (.004, h * .5, h - .004)]
            m.loft(a, CLOTH, 100, tone=lambda i, j: mul(tone, (.28, .42, .62)[i]), smooth=60)


def napkin(m, r1, h, c):
    n = 28
    p = m.rng.uniform(0, TAU)
    def ring(r, z, a):
        return [V((math.cos(TAU * j / n) * (r + a * math.sin(j * 1.35 + p)), math.sin(TAU * j / n) * (r + a * math.sin(j * 1.35 + p)), z + a * 2.0 * math.cos(j * .9 + p))) for j in range(n)]
    rings = [ring(r1 - .055, h - .045, 0), ring(r1 - .018, h + .002, .0015), ring(r1 + .002, h + .014, .0015), ring(r1 + .016, h + .002, .003), ring(r1 + .020, h - .035, .007), ring(r1 + .022, h - .060, .010)]
    skin(m, "cloth", rings[::-1], lambda i, j: mul(c, (.80, 1.0, .97, 1.0, .92, .7)[i] * (1 + .07 * math.sin(j * 1.35 + p))), CLOTH, 60, density=130)


@model("rlBread", "Brot", "Bread", "shop", [[.56, .20, .34], [.43, .25, .43], [.40, .66, .40], [.50, .10, .36], [.46, .17, .34], [.50, .13, .30], [.52, .17, .30], [.50, .09, .34]], variants=8, tris=(300, 8000))
def rl_bread(m, v):
    """0 loaves with slanted cuts on a board, 1 rolls in a woven basket with a cloth, 2 long loaves standing in a tall basket, 3 pretzels on a tray,
    4 a round floury loaf with slices, 5 plaited loaf and two small ones, 6 loaves from the tin and a grain loaf, 7 rolls in rows on a wooden tray."""
    ease(m, .6, .10)
    own_size(m, "rlBread", v)
    R = m.rng
    oak = (.95, .85, .70)
    def board(w, d, t=.022, tone=oak):
        with m.part("board"):
            solid(m, -w / 2, w / 2, -d / 2, d / 2, 0, t, .005, tone, "wood", axis="x")
    if v == 0:
        board(.54, .32)
        loaf(m, "a", .30, .135, .105, CHEST, 4, .55, .25, 2.5, (-.095, .070, .020), 9)
        loaf(m, "b", .28, .135, .105, DARK, 1, 0, .55, 2.3, (.115, -.060, .020), -16, long=True)
        loaf(m, "c", .22, .115, .088, mix(CHEST, GOLD_, .4), 3, .6, .15, 2.4, (-.145, -.085, .020), 28)
        loaf(m, "d", .25, .110, .085, mix(CHEST, GOLD_, .15), 3, .5, .5, 2.5, (.01, .035, .108), -30, 2)
    elif v == 1:
        weave(m, .118, .168, .115, 5)
        napkin(m, .163, .112, hx("#e6e0d2"))
        k = 0
        for z, r, c in ((.104, .045, 4), (.106, .108, 7), (.146, .024, 2)):
            for i in range(c):
                a = TAU * i / c + z * 20
                roll(m, f"roll{k}", (0, 0, 3, 2, 0, 1)[k % 6], (math.cos(a) * r, math.sin(a) * r, z + R.uniform(-.005, .005)), R.uniform(0, 180), R.uniform(-14, 14), .92)
                k += 1
    elif v == 2:
        weave(m, .120, .165, .32, 11, 16)
        for i in range(7):
            a = TAU * i / 6 if i < 6 else 0
            r = .084 if i < 6 else 0
            d = V((math.cos(a) * r, math.sin(a) * r, .03))
            with m.at(tuple(d), math.degrees(a), "Z"), m.at((0, 0, 0), R.uniform(4, 11), "Y"), m.at((0, 0, .30 + R.uniform(-.01, .03)), 90, "Y"), m.at((0, 0, 0), R.uniform(-60, 60), "X"):
                loaf(m, f"stick{i}", R.uniform(.53, .60), .064, .054, mix(CHEST, GOLD_, R.uniform(.3, .8)), 4, 1.1, .30, 7, (0, 0, -.027), 0, 0, 10, .13)
    elif v == 3:
        with m.part("tray"):
            solid(m, -.25, .25, -.165, .165, 0, .012, .004, (.62, .60, .56), axis="x")
            for s in (-1, 1):
                solid(m, -.25, .25, s * .165 - .004, s * .165 + .004, .004, .030, .002, (.62, .60, .56), axis="x")
        for i, (x, y, z, a) in enumerate(((-.130, -.074, .030, 8), (.112, -.068, .030, -12), (-.118, .076, .030, -12), (.128, .076, .030, 8), (-.005, .006, .060, 20))):
            pretzel(m, f"pretzel{i}", (x, y, z), a, R.uniform(.96, 1.10))
    elif v == 4:
        board(.44, .32, .024)
        round_loaf(m, "big", .27, .135, at=(-.065, .020, .024), turn=20)
        for i, (x, y, a) in enumerate(((.105, .035, 74), (.130, .010, 66), (.160, -.020, 60))):
            slice_(m, f"slice{i}", (x, y, .026), a, .17, .105)
        with m.part("knife"):
            solid(m, -.11, .06, -.142, -.118, .024, .0265, .0008, (.62, .63, .63), axis="x")
            solid(m, .058, .17, -.141, -.119, .0235, .041, .005, hx("#4a3222"), axis="x")
    elif v == 5:
        board(.48, .28, .020)
        zopf(m, "plait", (-.02, .040, .020), 4, .40)
        loaf(m, "s", .17, .090, .068, CHEST, 3, .6, .2, 2.4, (.145, -.080, .020), -12)
        loaf(m, "t", .16, .088, .070, mix(DARK, CHEST, .5), 1, 0, .75, 2.3, (-.120, -.085, .020), 10, long=True)
    elif v == 6:
        board(.50, .28, .020)
        for i, (x, a, c, top) in enumerate(((-.165, 88, CHEST, None), (.0, 93, mix(DARK, CHEST, .5), hx("#c8ab74", .05)), (.165, 86, mix(CHEST, GOLD_, .6), None))):
            loaf(m, f"tin{i}", .25, .125, (.125, .115, .135)[i], c, (1, 2, 1)[i], .1, (.1, .85, .35)[i], 9, (x, 0, .020), a, n=14, long=i != 1, top=top)
    else:
        board(.48, .32, .016)
        for s, (a, b, y0, y1) in enumerate(((-.24, .24, -.16, -.148), (-.24, .24, .148, .16), (-.24, -.228, -.148, .148), (.228, .24, -.148, .148))):
            with m.part(f"edge{s}"):
                solid(m, a, b, y0, y1, .012, .046, .003, oak, "wood", axis="xxyy"[s])
        for r in range(3):
            for i in range(4):
                roll(m, f"roll{r}{i}", (2, 4, 1)[r], (-.165 + i * .110 + R.uniform(-.006, .006), -.098 + r * .098, .016), (90 if r != 1 else 84) + R.uniform(-10, 10), 0, .98 if r != 1 else .66)


def zopf(m, name, at, turn, l):
    """Three strands, plaited, glazed, with coarse sugar."""
    with m.at(at, turn, "Z"):
        for s in range(3):
            n = 26
            pts, rr, cols = [], [], []
            for i in range(n + 1):
                t = i / n
                k = math.sin(math.pi * (.06 + .88 * t)) ** .55
                a = TAU * (t * 2.15 + s / 3)
                pts.append(V(((t - .5) * l, math.sin(a) * .042 * k, .034 * k + .016 * math.sin(2 * a + .6) * k + .004)))
                rr.append(.030 * k + .003)
            with m.part(f"{name}{s}"):
                tube(m, pts, rr, 9, lambda i, j: mix(mix(CHEST, GOLD_, .45), DARK, max(0, min(.6, (pts[min(i, n)].z - .030) / .035)) * (.6 + .4 * math.cos(TAU * j / 9))), CLOTH, density=110)
        for i in range(44):
            x, y = m.rng.uniform(-.42, .42) * l, m.rng.uniform(-.034, .034)
            z = .078 - 9 * y * y - .18 * (x / l) ** 2 * .2
            grain(m, f"{name}.sugar{i}", V((x, y, z)), V((0, y * 8, 1)).normalized(), m.rng.uniform(.0018, .0034), (.93, .91, .86))


def grain(m, name, p, u, r, tone):
    """One uneven grain: a small pyramid that lies on the crust."""
    a = m.rng.uniform(0, TAU)
    s = u.cross(V((1, .2, .1))).normalized()
    t = u.cross(s)
    ring = [p + (s * math.cos(a + TAU * k / 3) + t * math.sin(a + TAU * k / 3)) * r * m.rng.uniform(.7, 1.3) - u * r * .5 for k in range(3)]
    tip = p + u * r * m.rng.uniform(.5, 1.0) + s * m.rng.uniform(-.4, .4) * r
    with m.part(name):
        w = m.window("paint", 20, .05)
        for k in range(3):
            q = [ring[k], ring[(k + 1) % 3], tip]
            if (q[1] - q[0]).cross(q[2] - q[0]).dot(u) < 0:
                q = [q[1], q[0], q[2]]
            m.face(q, [w.uv(0, 0), w.uv(.01, 0), w.uv(0, .01)], mul(tone, m.rng.uniform(.80, 1.06)))


def pretzel(m, name, at, turn, k=1.0):
    """Chestnut where it is thick, golden at the thin arms, torn open along the belly."""
    R = m.rng
    loop = [(-.030, .040), (-.010, .015), (.014, -.014), (.046, -.036), (.080, -.020), (.092, .020), (.070, .060), (.034, .068), (0, .056), (-.034, .068), (-.070, .060), (-.092, .020), (-.080, -.020), (-.046, -.036), (-.014, -.014), (.010, .015), (.030, .040)]
    n = len(loop)
    g = lambda i: V((*loop[max(0, min(n - 1, i))], (.016 if i in (1, 2, 3) else .0)))
    pts, rr, ss = [], [], []
    for i in range(n - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for t in ((0, .5) if i not in (6, 7, 8, 9) else (0, .33, .67)):
            q = (b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5
            s = (i + t) / (n - 1)
            pts.append(V((q.x * k, -q.y * k, q.z)))
            ss.append(s)
            rr.append((.0062 + .0135 * math.sin(math.pi * s) ** 1.7) * k * R.uniform(.96, 1.05))
    phi0 = 1.02                                                   # the tear looks up and to the front
    rings, cols = [], []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = V((d.y, -d.x, 0)).normalized()                     # to the outside of the loop
        up = V((0, 0, 1))
        s = abs(ss[i] - .5)
        torn = max(0, 1 - (s / .165) ** 2)
        b = .10 + .46 * torn * R.uniform(.72, 1.18)
        b2 = .10 + .42 * torn * R.uniform(.72, 1.18)
        an = [phi0 - b, phi0 - b * .5, phi0 + b2 * .1, phi0 + b2 * .6, phi0 + b2, 2.1, 2.75, 3.5, 4.4, 5.3, 6.05]
        lo = .24 * torn * R.uniform(.7, 1.2)
        rad = [1 + .10 * torn, 1 - lo * .7, 1 - lo * R.uniform(.6, 1.2), 1 - lo * .5, 1 + .13 * torn, 1, 1, 1, .95, .95, 1]
        brown = mix(GOLD_, CHEST, 1 - (s / .5) ** 1.6 * .95)
        col = [mix(brown, DARK, .7 * torn), mix(brown, CRUMB, torn), mix(brown, mul(CRUMB, R.uniform(.88, 1.0)), torn), mix(brown, CRUMB, torn), mix(brown, DARK, .75 * torn), brown, brown, mix(brown, DARK, .25), mix(brown, PALE, .4), mix(brown, PALE, .4), mix(brown, DARK, .2)]
        rings.append([p + (side * math.cos(a) + up * math.sin(a)) * rr[i] * q for a, q in zip(an, rad)])
        cols.append(col)
    with m.at(at, turn, "Z"):
        a, b = rings[0], rings[1]
        if (a[1] - a[0]).cross(b[0] - a[0]).dot(a[0] - pts[0]) < 0:
            rings, cols = [r[::-1] for r in rings], [c[::-1] for c in cols]
        skin(m, name, rings, lambda i, j: cols[i][j], CLOTH, 62, True, 130, (GOLD_, GOLD_))
        mid = (len(pts) - 1) / 2
        for i in range(34):                                       # coarse salt, most of it beside the tear
            q = max(0, min(len(pts) - 1.01, mid + R.gauss(0, 5.2)))
            j = int(q)
            f = q - j
            d = (pts[j + 1] - pts[j]).normalized()
            side = V((d.y, -d.x, 0)).normalized()
            a = phi0 + R.choice((-1, 1)) * R.uniform(.45, 1.15) if R.random() < .8 else phi0 + R.uniform(-.3, .3)
            u = side * math.cos(a) + V((0, 0, 1)) * math.sin(a)
            grain(m, f"{name}.salt{i}", pts[j].lerp(pts[j + 1], f) + u * (rr[j] * (1 - f) + rr[j + 1] * f) * 1.02, u, R.uniform(.0012, .0027), (.95, .94, .90))

# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""What stands in the windows of a bookshop, a bakery, a flower shop, a china shop, and the furniture below it."""

import math

from pieces.real_laden import BRASS, GOLD, IRON, STEEL, ease, mould, mul, solid, tube, turned
from pieces.real_laden_mode import CLOTH, CREAM, hx, limb, mul as _mul, section, skin
from pieces.real_laden_schild import curve, sans, write
from toolkit.craft import basket_wall
from toolkit.finish import model
from toolkit.model import TAU, V

SPINES = [hx(c) for c in ("#5b2f2b", "#7b4a35", "#2e3d4f", "#47604f", "#8b7a58", "#d6cbb2", "#3a3431", "#8f8f88", "#a78c54", "#6a7f8c", "#9a6a5c", "#c2b28d", "#525d3f", "#7c6a77", "#b9b6aa", "#2b3230")]
PAGES = hx("#e4d9bf")


def soft(m, limit=.35):
    """Small goods may be stretched more than a beam."""
    m.fit = lambda size, _=.12, fit=m.fit: fit(size, limit)


def quad(m, pts, tone, strip="paint", density=40, smooth=0):
    w = m.window(strip, density, .1)
    l, h = (V(pts[1]) - V(pts[0])).length, (V(pts[2]) - V(pts[1])).length
    m.face([V(p) for p in pts], [w.uv(0, 0), w.uv(l, 0), w.uv(l, h), w.uv(0, h)][:len(pts)], tone, smooth)


# ---- books -----------------------------------------------------------------------------------------------

def book(m, name, h, d, w, c, band=True, lying=False):
    """Stands on its lower edge, the spine to the front (-Y) at y=0. Rounded spine, covers, pages set back."""
    o = [(w / 2, d), (w / 2, .005), (w * .30, -.002), (-w * .30, -.002), (-w / 2, .005), (-w / 2, d)]
    with m.part(name):
        lo, hi = [V((x, y, 0)) for x, y in o[::-1]], [V((x, y, h)) for x, y in o[::-1]]
        m.loft([lo, hi], "paint", 40, tone=lambda i, j: mul(c, (.72 if i == 0 else 1) * (1.0 if 1 <= j <= 4 else .8)), smooth=50, closed=False)
        k = .0025
        quad(m, [(-w / 2 + k, .006, h - .004), (w / 2 - k, .006, h - .004), (w / 2 - k, d - .005, h - .004), (-w / 2 + k, d - .005, h - .004)], PAGES)
        if lying:
            quad(m, [(w / 2 - k, .006, .004), (-w / 2 + k, .006, .004), (-w / 2 + k, d - .005, .004), (w / 2 - k, d - .005, .004)], PAGES)
    if band:
        t = GOLD if sum(c) < .9 else (.16, .12, .10)
        with m.part(name + ".print"):
            if m.rng.random() < .55:                            # a title plate
                a, b = h * m.rng.uniform(.58, .66), h * m.rng.uniform(.78, .86)
                quad(m, [(-w * .30, -.0028, a), (w * .30, -.0028, a), (w * .30, -.0028, b), (-w * .30, -.0028, b)], m.rng.choice((CREAM, t, mul(c, .5))))
            else:
                for a in (h * .12, h * .80):
                    quad(m, [(-w * .30, -.0028, a), (w * .30, -.0028, a), (w * .30, -.0028, a + .005), (-w * .30, -.0028, a + .005)], t)


def row(m, width, tall=(.18, .285), tag="", y=0, z=0, print_=True, gap=.12):
    """Books side by side, with the irregular heights of a real shelf; here and there one leans."""
    x = -width / 2
    i = 0
    run = None
    while x < width / 2 - .05:
        if run is None or run[0] == 0:
            run = [m.rng.choice((1, 1, 1, 2, 3, 5)), m.rng.choice(SPINES), m.rng.uniform(*tall), m.rng.uniform(.014, .046), m.rng.uniform(.125, .19)]
        run[0] -= 1
        c, h, w, d = run[1:]
        lean = m.rng.random() < gap and x + w + h * .2 < width / 2
        a = m.rng.uniform(7, 15) if lean else m.vary(.4)
        with m.at((x + w / 2 + (h * math.sin(math.radians(a)) * .08 if lean else 0), y + m.vary(.007), z + (w / 2 * math.sin(math.radians(a)) if lean else 0)), a, "Y"):
            book(m, f"book{tag}{i}", h, d, w, mul(c, m.rng.uniform(.85, 1.12)), print_)
        x += w + .0012 + (h * math.sin(math.radians(a)) * .95 if lean else 0)
        i += 1


@model("rlBooks", "Bücherreihe", "Row of books", "shop", [.80, .285, .20], variants=4, tris=(200, 1100))
def rl_books(m, v):
    """Books on their feet, spines to the front."""
    ease(m, .75, .05)
    soft(m)
    row(m, .80)


@model("rlBookPile", "Bücherstapel", "Pile of books", "shop", [[.26, .20, .20], [.27, .14, .20], [.26, .27, .20], [.28, .34, .30]], variants=4, tris=(60, 700))
def rl_book_pile(m, v):
    """Books on top of each other, each a little turned. Variant 3 has one more that leans against the pile."""
    ease(m, .75, .05)
    soft(m, .5)
    z, goal = 0, (.19, .13, .26, .20)[v]
    i = 0
    size = 1.0
    while z < goal:
        w, h, d = m.rng.uniform(.018, .045), m.rng.uniform(.215, .25) * size, m.rng.uniform(.15, .18) * size
        size *= m.rng.uniform(.95, 1.0)
        with m.at((0, 0, z + w / 2), m.vary(9), "Z"), m.at((-h / 2 + m.vary(.01), -d / 2 + m.vary(.008), 0), 90, "Y"):
            book(m, f"book{i}", h, d, w, mul(m.rng.choice(SPINES), m.rng.uniform(.85, 1.12)), lying=True)
        z += w + .0005
        i += 1
    if v == 3:
        with m.at((.03, -.170, 0), -22, "X"):
            cover(m, "lean", 2, .17, .235)


TITLES = ("WALD", "GARTEN", "WINTER", "REISEN", "MEER")


def cover(m, name, k, w, h, d=.028):
    """A book seen from the front with a printed cover. Front at y=-d/2."""
    base = (hx("#dcd6c2"), hx("#566a4e"), hx("#93a5b2"), hx("#a06a4c"), hx("#33495c"))[k]
    with m.part(name):
        solid(m, -w / 2, w / 2, -d / 2, d / 2, 0, h, .003, base, axis="z")
    with m.part(name + ".pages"):
        quad(m, [(-w / 2 + .004, -d / 2 + .003, h + .0006), (w / 2 - .003, -d / 2 + .003, h + .0006), (w / 2 - .003, d / 2 - .003, h + .0006), (-w / 2 + .004, d / 2 - .003, h + .0006)], PAGES)
    y = -d / 2 - .0006
    P = lambda pts, c, q=0, t=name: poly(m, [(x * w, y - q * .0003, z * h) for x, z in pts], c, t)
    if k == 0:                                                  # firs in the mist
        P([(-.5, 0), (.5, 0), (.5, .22), (.1, .27), (-.3, .20), (-.5, .24)], hx("#5d6a5a"), 1)
        for i, x in enumerate((-.36, -.17, .04, .22, .39)):
            s = (.9, 1.25, .8, 1.15, .95)[i]
            P([(x - .10 * s, .16), (x + .10 * s, .16), (x, .16 + .36 * s)], hx("#3c4a3d") if i % 2 else hx("#58685a"), 2 + i % 2)
    elif k == 1:                                                # a round bed of flowers
        for i in range(9):
            a = TAU * i / 9
            cx, cz = math.cos(a) * .24, .36 + math.sin(a) * .17
            P([(cx + math.cos(b) * .075, cz + math.sin(b) * .053) for b in (TAU * q / 6 for q in range(6))], (hx("#d9c27a"), hx("#c98f86"), hx("#e5ddc8"))[i % 3], 1)
        P([(math.cos(b) * .12, .36 + math.sin(b) * .085) for b in (TAU * q / 8 for q in range(8))], hx("#d9c27a"), 2)
    elif k == 2:                                                # hill and moon
        P([(.22 + math.cos(b) * .11, .60 + math.sin(b) * .078) for b in (TAU * q / 12 for q in range(12))], hx("#f0ead8"), 1)
        P([(-.5, 0), (.5, 0), (.5, .20), (.15, .36), (-.2, .24), (-.5, .33)], hx("#e6ebee"), 2)
        P([(-.5, 0), (.5, 0), (.5, .10), (.0, .18), (-.5, .12)], hx("#c6d2da"), 3)
    elif k == 3:
        P([(-.5, 0), (.5, 0), (.5, .30), (-.5, .18)], hx("#4b3a35"), 1)
        P([(-.5, .18), (.5, .30), (.5, .44), (-.5, .26)], hx("#c89a63"), 2)
        P([(-.18 + math.cos(b) * .13, .52 + math.sin(b) * .092) for b in (TAU * q / 12 for q in range(12))], hx("#e6c98a"), 3)
    else:
        for i in range(5):
            z = .08 + i * .10
            P([(-.5, z - .06), (.5, z - .05), (.5, z + .02), (.17, z + .045), (-.16, z), (-.5, z + .04)], mul(hx("#7fa0ad"), 1 - .14 * (4 - i)), 6 - i)
    ink = hx("#2c2c2a") if k in (0, 2) else CREAM
    write(m, TITLES[k], w * (.135 if len(TITLES[k]) < 6 else .115), (0, y - .0002, h * .80), 0, ink, name=name + ".title")
    with m.part(name + ".author"):
        for a, b, z in ((-.20, .20, .93), (-.10, .10, .045)):
            quad(m, [(a * w, y - .0002, z * h), (b * w, y - .0002, z * h), (b * w, y - .0002, z * h + .004), (a * w, y - .0002, z * h + .004)], ink)


def poly(m, pts, tone, name):
    from mathutils.geometry import tessellate_polygon
    v = [V(p) for p in pts]
    w = m.window("paint", 40, .1)
    m.polys = getattr(m, "polys", 0) + 1
    with m.part(f"{name}.art{m.polys}"):
        for t in tessellate_polygon([[V((p.x, p.z, 0)) for p in v]]):
            q = [v[i] for i in t]
            if (q[1] - q[0]).cross(q[2] - q[0]).y > 0:
                q = q[::-1]
            m.face(q, [w.uv(p.x - v[0].x + .2, (p.z - v[0].z) * .3 + .1) for p in q], tone)


@model("rlBookShow", "Buch, aufgestellt", "Book on display", "shop", [.18, .245, .12], axis="y", variants=5, tris=(60, 700))
def rl_book_show(m, v):
    """A book on a small stand of wire, its cover to the street. Invented covers."""
    ease(m, .8, .04)
    soft(m, .4)
    with m.at((0, -.022, .008), -15, "X"):
        cover(m, "cover", v, .175, .240 if v != 3 else .225, .024)
    wire = hx("#4a4a4a")
    for s in (-1, 1):
        with m.part(f"wire{s}"):
            tube(m, [(s * .045, -.052, .016), (s * .045, -.050, .003), (s * .045, .030, .003), (s * .030, .046, .003), (s * .018, .036, .150)], .0018, 4, wire, up=(1, 0, 0))


# ---- bakery ------------------------------------------------------------------------------------------------

CRUST, FLOUR = hx("#bb8a55", .05), hx("#e6d7bb", .05)


def loaf(m, name, l, w, h, tone=CRUST, cuts=3, flour=.35, rings=9, n=12, at=(0, 0, 0), turn=0, tilt=0, ring=False, bend=0.0):
    """Bread along X: bulging, flat below, darker at the edges, with scored crust and flour."""
    p = [m.rng.uniform(0, TAU) for _ in range(4)]
    with m.at(at, turn, "Z"), m.at((0, 0, 0), tilt, "Y"):
        rr = []
        for i in range(rings):
            t = math.sin(math.pi / 2 * (-1 + 2 * (i + .10) / (rings - .80)) * .985)
            k = max(.05, 1 - abs(t) ** 2.6) ** .5
            lump = 1 + .035 * math.sin(i * 1.7 + p[0])
            r = []
            for j in range(n):
                a = TAU * j / n
                y, z = math.cos(a), math.sin(a)
                zz = (.5 + .5 * z * (1 if z > 0 else .88)) * h * k + h * .5 * (1 - k) * .55 if z > -.3 else .004 + h * .5 * (1 - k) * .55
                r.append(V((t * l / 2, y * w / 2 * k * lump + bend * (1 - t * t), zz * (1 + .03 * math.sin(3 * a + i + p[1])))))
            rr.append(r)
        def shade(i, j):
            a = TAU * j / n
            up = max(0, math.sin(a))
            f = flour * up * (.5 + .5 * math.sin(i * 1.3 + j * 2.1 + p[2]))
            c = mul(tone, .66 + .44 * up + .10 * math.sin(i * 2 + j + p[3]))
            return tuple(a_ + (b_ - a_) * f for a_, b_ in zip(c, FLOUR))
        skin(m, name, rr, shade, CLOTH, 70, True, 110, (mul(tone, .7), mul(tone, .7)))
        for q in range(cuts):                                   # the scores opened in the oven
            t = (q + .5) / cuts * 1.5 - .75
            k = (1 - abs(t) ** 2.6) ** .5
            with m.part(f"{name}.cut{q}"):
                top = lambda y: h * k * (.5 + .5 * math.sqrt(max(0, 1 - (2 * y / (w * k)) ** 2))) + h * .5 * (1 - k) * .55 + .0015
                x0, sl, hw = t * l / 2, l * .10, min(.016, l * .035)
                ys = [-.34, -.17, 0, .17, .34]
                pts = [[V((x0 + sl * y / .34 + e * hw * (1 - (abs(y) / .36) ** 2), y * w * k + bend * (1 - t * t), top(y * w * k) + (.0035 if e == 0 else -.001))) for e in (-1, 0, 1)] for y in ys]
                win = m.window(CLOTH, 90, .1)
                for a, b in zip(pts, pts[1:]):
                    for e in (0, 1):
                        m.face([a[e], a[e + 1], b[e + 1], b[e]], [win.uv(0, 0), win.uv(.02, 0), win.uv(.02, .02), win.uv(0, .02)], [mul(hx("#dfc08c", .05), z) for z in ((.75, 1)[e], (1, .75)[e], (1, .75)[e], (.75, 1)[e])], 60)


def basket(m, r0, r1, h, cloth=None, sides=14, name="basket", squash=1.0, tone=.95):
    with m.part(name):
        prof = [(r0, .0), (r0 + (r1 - r0) * .55, h * .5), (r1, h)]
        mark = len(m.faces)
        outer, _ = basket_wall(m, prof, sides, 150, .010, tone)
        for f in m.faces[mark:]:
            f.smooth = 50
        m.cap([V((math.cos(TAU * i / sides) * (r0 - .008), math.sin(TAU * i / sides) * (r0 - .008), .012)) for i in range(sides)], "wicker", 120, .5)
    with m.part(name + ".rim"):
        tube(m, [(math.cos(TAU * i / 20) * (r1 - .004), math.sin(TAU * i / 20) * (r1 - .004), h + .002 * math.sin(i * 2.5)) for i in range(21)], .0085, 5, tone, "wicker", density=150, caps=(False, False))
    if cloth:                                                   # a napkin that hangs over the rim
        n = 20
        def ring(r, z, a):
            return [V((math.cos(TAU * j / n) * (r + a * math.sin(j * 2.2)), math.sin(TAU * j / n) * (r + a * math.sin(j * 2.2)), z + a * 1.8 * math.cos(j * 1.57 + 1))) for j in range(n)]
        rings = [ring(r1 - .055, h - .035, 0), ring(r1 - .014, h + .004, .001), ring(r1 + .004, h + .010, .001), ring(r1 + .013, h - .004, .003), ring(r1 + .016, h - .045, .009)]
        skin(m, name + ".cloth", rings[::-1], lambda i, j: mul(cloth, .84 + .16 * (i > 1)), CLOTH, 60, density=130)


@model("rlCake", "Kuchen", "Cake", "shop", [[.32, .25, .32], [.32, .24, .32], [.30, .20, .30]], variants=3, tris=(300, 2900))
def rl_cake(m, v):
    """On a china stand. 0 ring cake with sugar, 1 cream cake with one piece cut out, 2 small biscuits in a pile."""
    ease(m, .75, .05)
    soft(m)
    china = hx("#ece8de", .05)
    h = .105
    with m.part("stand"):
        turned(m, [(.070, 0), (.072, .004), (.060, .010), (.020, .024), (.015, .050), (.020, .082), (.060, h - .010), (.152, h - .004), (.160, h + .006), (.156, h + .009), (.145, h + .002), (.002, h + .002)], 24, china, smooth=50)
    z = h + .003
    if v == 0:
        n, c = 32, hx("#9c6535", .05)
        prof = [(.100, 0), (.118, .018), (.122, .045), (.108, .080), (.082, .104), (.058, .108), (.038, .096), (.028, .070), (.026, .010)]
        rings = [[V((math.cos(TAU * j / n) * r * (1 + .055 * (j % 4 in (1, 2)) * (r > .05) - .03 * (j % 4 == 0) * (r > .05)), math.sin(TAU * j / n) * r * (1 + .055 * (j % 4 in (1, 2)) * (r > .05) - .03 * (j % 4 == 0) * (r > .05)), z + y)) for j in range(n)] for r, y in prof]
        skin(m, "cake", rings, lambda i, j: tuple(a + (b - a) * (.85 * max(0, min(1, (prof[i][1] - .050) / .04)) * (.7 + .3 * math.sin(j * 1.9 + i))) for a, b in zip(mul(c, .8 if j % 4 == 0 else 1.05), (.93, .91, .87))), CLOTH, 45, density=130)
    elif v == 1:
        n, a0 = 22, 292
        layers = [(0, hx("#6a4428", .05)), (.030, hx("#eadfca", .05)), (.038, hx("#8a5a35", .05)), (.066, hx("#9b3b3a", .05)), (.073, hx("#8a5a35", .05)), (.092, hx("#efe7d8", .05))]
        R = .128
        at = lambda a, r, q: V((math.cos(math.radians(a)) * r, math.sin(math.radians(a)) * r, z + q))
        angles = [a0 + 316 * i / n for i in range(n + 1)]
        prof = [(R, 0), (R + .002, .050), (R, .092), (R - .010, .100), (.002, .100)]
        skin(m, "cake", [[at(a, r, q) for a in angles] for r, q in prof], lambda i, j: mul(hx("#eee6d8", .05), (.85, .95, 1, 1, 1)[i]), CLOTH, 50, False, 130)
        for s, a in ((1, angles[0]), (-1, angles[-1])):
            with m.part(f"cut{s}"):
                for (q0, c), (q1, _) in zip(layers, layers[1:] + [(.0995, None)]):
                    f = [at(a, .002, q0), at(a, R - .002, q0), at(a, R - .002, q1), at(a, .002, q1)]
                    quad(m, f if s > 0 else f[::-1], c, CLOTH, 130)
        for i in range(11):
            a = a0 + 316 * (i + .5) / 11
            p = at(a, .105, .100)
            with m.part(f"cream{i}"):
                turned(m, [(.013, p.z - .001), (.014, p.z + .006), (.009, p.z + .013), (.001, p.z + .021)], 7, hx("#f3ede0", .05), centre=(p.x, p.y))
            with m.part(f"cherry{i}"):
                turned(m, [(.003, p.z + .014), (.008, p.z + .019), (.007, p.z + .026), (.001, p.z + .029)], 7, hx("#7a1f27", .05), centre=(p.x, p.y))
    else:
        k = 0
        for lv, (r, c) in enumerate(((.110, 11), (.070, 7), (.100, 8), (.045, 4), (.02, 2))):
            for i in range(c):
                a = TAU * i / c + lv * .7
                with m.at((math.cos(a) * r, math.sin(a) * r, z + .004 + lv * .0135), m.rng.uniform(0, 360), "Z"), m.at((0, 0, 0), m.rng.uniform(4, 24), "X"):
                    with m.part(f"biscuit{k}"):
                        c_ = mul(m.rng.choice((hx("#b88550", .05), hx("#a06a38", .05), hx("#cba56e", .05))), m.rng.uniform(.9, 1.1))
                        turned(m, [(.022, 0), (.0265, .003), (.025, .009), (.012, .0125), (.001, .013)], 9, c_, CLOTH, density=130)
                k += 1


# ---- plants -----------------------------------------------------------------------------------------------

def leaf(m, name, base, yaw, pitch, l, w, tone, droop=40, n=3, fold=.18, shape=(.0, .85, 1.0, .0), stem=0.0, both=None):
    """One leaf: two halves along a middle rib that bends down. pitch: degrees above the horizon at the base."""
    b = V(base)
    yaw = math.radians(yaw)
    d, s = V((math.cos(yaw), math.sin(yaw), 0)), V((-math.sin(yaw), math.cos(yaw), 0))
    under = []
    with m.part(name):
        win = m.window(CLOTH, 90, w)
        a = math.radians(pitch)
        p = b.copy()
        if stem:
            p2 = p + (d * math.cos(a) + V((0, 0, math.sin(a)))) * stem
            tube(m, [p, p2], .0013, 3, mul(tone, .8), caps=(False, False))
            p = p2
        pts = []
        for i in range(n + 1):
            t = i / n
            q = t * (len(shape) - 1)
            k = min(len(shape) - 2, int(q))
            ww = (shape[k] + (shape[k + 1] - shape[k]) * (q - k)) * w / 2
            up = V((0, 0, 1)) * math.cos(a) - d * math.sin(a)
            pts.append((p.copy(), ww, up))
            p = p + (d * math.cos(a) + V((0, 0, math.sin(a)))) * (l / n)
            a -= math.radians(droop / n)
        for (p0, w0, u0), (p1, w1, u1) in zip(pts, pts[1:]):
            for e in (1, -1):
                q = [p0, p0 + s * e * w0 + u0 * fold * w0, p1 + s * e * w1 + u1 * fold * w1, p1]
                tt = [mul(tone, .78), mul(tone, 1.08), mul(tone, 1.12), mul(tone, .86)]
                keep = [i for i in range(4) if not (i == 1 and w0 < 1e-4) and not (i == 2 and w1 < 1e-4)]
                if len(keep) < 3:
                    continue
                q, tt = [q[i] for i in keep], [tt[i] for i in keep]
                if (q[1] - q[0]).cross(q[2] - q[0]).dot(u0) < 0:
                    q, tt = q[::-1], tt[::-1]
                m.face(q, [win.uv(.01 * i, .01 * (i % 2)) for i in range(len(q))], tt, 80)
                if l > .08 if both is None else both:
                    under.append((q[::-1], tt[::-1]))
    if under:                                                   # one sees the lower side too
        with m.part(name + ".under"):
            for q, tt in under:
                m.face([p - V((0, 0, .0006)) for p in q], [win.uv(.01 * i, .01 * (i % 2)) for i in range(len(q))], [mul(t, .82) for t in tt], 80)


def pot(m, r, h, tone, strip="clay", saucer=True, name="pot", sides=18):
    z = .012 if saucer else 0
    if saucer:
        with m.part(name + ".saucer"):
            turned(m, [(r * .80, 0), (r * 1.05, .012), (r * 1.10, .022), (r * 1.05, .022), (r * .98, .012), (.004, .010)], sides, mul(tone, .9), strip, 40)
    with m.part(name):
        turned(m, [(r * .68, z), (r * .74, z + h * .15), (r * .90, z + h * .76), (r * 1.0, z + h * .77), (r * 1.03, z + h), (r * .94, z + h), (r * .90, z + h * .87)], sides, tone, strip, 35)
    with m.part(name + ".soil"):
        turned(m, [(r * .92, z + h * .87), (r * .5, z + h * .90), (.004, z + h * .91)], 12, hx("#3a3029"), CLOTH, 30, density=130)
    return z + h * .90


GREENS = [hx(c, .12) for c in ("#4d6537", "#5b7340", "#6c8049", "#3f5632", "#7b8c58")]


@model("rlPot", "Topfpflanze", "Plant in a pot", "shop", [[.34, .36, .34], [.56, .50, .56], [.30, .42, .30], [.36, .46, .36], [.40, .40, .40], [.34, .74, .34]], axis="y", variants=6, tris=(500, 4200))
def rl_pot(m, v):
    """0 geranium, 1 plant with long arching leaves, 2 lavender, 3 hydrangea, 4 cyclamen, 5 tall plant with broad leaves."""
    ease(m, .55, .10)
    soft(m, .45)
    R = m.rng
    clay = [(1, .95, .9), (.72, .70, .66), (1, .92, .85), (.62, .68, .70), (.95, .9, .82), (.55, .54, .52)][v]
    strip = "clay" if v in (0, 2, 4) else "paint"
    r, h = ((.085, .135), (.105, .165), (.075, .125), (.095, .150), (.078, .120), (.115, .200))[v]
    if strip == "paint":
        clay = (hx("#c9c4b6"), hx("#7f8f95"), hx("#56524d"))[(v - 1) // 2]
    z = pot(m, r, h, clay, strip)
    top = V((0, 0, z))
    if v == 0:
        for i in range(46):
            a, q = R.uniform(0, 360), R.uniform(.1, 1) ** .6
            base = top + V((math.cos(math.radians(a)) * .02, math.sin(math.radians(a)) * .02, .01 + .075 * (1 - q)))
            leaf(m, f"leaf{i}", base, a + R.uniform(-20, 20), 78 - 62 * q + R.uniform(-8, 8), R.uniform(.045, .060), R.uniform(.055, .070), R.choice(GREENS), 55, 2, .22, (.5, 1, .55), stem=.035 + .085 * q)
        for i in range(6):
            a, q = TAU * i / 6 + R.uniform(-.3, .3), R.uniform(.04, .105)
            p = top + V((math.cos(a) * q, math.sin(a) * q, R.uniform(.125, .19)))
            with m.part(f"stalk{i}"):
                tube(m, [top + V((math.cos(a) * .015, math.sin(a) * .015, .01)), p], .0018, 4, GREENS[2])
            umbel(m, f"flower{i}", p, .034, (hx("#a8404a", .08), hx("#b54a50", .08))[i % 2], 14)
    elif v == 1:
        for i in range(34):
            a = i * 137.5 + R.uniform(-12, 12)
            q = i / 34
            l = R.uniform(.28, .38) * (.75 + .25 * q)
            leaf(m, f"leaf{i}", top + V((math.cos(math.radians(a)) * .018, math.sin(math.radians(a)) * .018, 0)), a, 84 - 34 * q + R.uniform(-5, 5), l, .024, mul(R.choice(GREENS), 1.1), R.uniform(75, 125), 6, .35, (.55, .9, 1, .9, .7, .4, 0))
    elif v == 2:
        for i in range(36):
            a, q = R.uniform(0, TAU), R.uniform(0, 1) ** .6
            b = top + V((math.cos(a) * .035 * q, math.sin(a) * .035 * q, 0))
            e = top + V((math.cos(a) * .115 * q, math.sin(a) * .115 * q, R.uniform(.19, .27) - .05 * q))
            with m.part(f"stem{i}"):
                tube(m, [b, b.lerp(e, .5) + V((0, 0, .012)), e], .0011, 3, GREENS[4], caps=(False, False))
            u = (e - b).normalized()
            with m.part(f"spike{i}"):
                c = mul(R.choice((hx("#6d6391", .08), hx("#7f74a3", .08), hx("#5c527c", .08))), R.uniform(.9, 1.15))
                tube(m, [e - u * .004, e + u * .010, e + u * .026, e + u * .040], [.0042, .0072, .0060, .0012], 4, c, CLOTH, density=130)
            if i < 26:
                leaf(m, f"leaf{i}", b.lerp(e, R.uniform(.02, .22)), math.degrees(a) + R.uniform(-60, 60), R.uniform(35, 75), R.uniform(.05, .075), .006, mul(hx("#8a9a7c"), R.uniform(.85, 1.1)), 30, 2, .2, (.6, 1, 0))
    elif v == 3:
        for i in range(28):
            a = i * 137.5
            q = ((i + .5) / 28) ** .6
            leaf(m, f"leaf{i}", top + V((math.cos(math.radians(a)) * .02, math.sin(math.radians(a)) * .02, .02 + .14 * (1 - q))), a, 62 - 50 * q, R.uniform(.085, .115), .070, R.choice(GREENS[:4]), 60, 3, .25, (.15, .95, .85, 0), stem=.02 + .05 * q)
        for i, (x, y, zz, s) in enumerate(((-.065, -.045, .175, .060), (.060, -.055, .165, .058), (0, .045, .205, .064), (.075, .050, .165, .052), (-.080, .055, .160, .050), (.0, -.105, .125, .050))):
            p = top + V((x, y, zz))
            with m.part(f"stalk{i}"):
                tube(m, [top + V((x * .2, y * .2, 0)), p], .003, 4, GREENS[1])
            umbel(m, f"flower{i}", p, s, (hx("#8fa3c0", .08), hx("#a9a0c2", .08), hx("#b99bb0", .08))[i % 3], 46, .0165, True)
    elif v == 4:
        for i in range(30):
            a, q = i * 137.5, ((i + .5) / 30) ** .6
            leaf(m, f"leaf{i}", top + V((math.cos(math.radians(a)) * .012, math.sin(math.radians(a)) * .012, .005)), a, 66 - 52 * q, R.uniform(.050, .062), .060, R.choice((GREENS[3], GREENS[0], hx("#6f8a72"))), 50, 2, .2, (.55, 1, .15), stem=.045 + .06 * q)
        for i in range(11):
            a, q = TAU * i / 11 * 2.4, R.uniform(.02, .075)
            e = top + V((math.cos(a) * q, math.sin(a) * q, R.uniform(.145, .215)))
            with m.part(f"stem{i}"):
                tube(m, [top, e - V((0, 0, .03)) + V((math.cos(a) * .006, math.sin(a) * .006, 0)), e], .0016, 4, hx("#7c5a52"))
            c = (hx("#c27f95", .05), hx("#e9dfe0", .05), hx("#b0607c", .05))[i % 3]
            for k in range(5):
                leaf(m, f"petal{i}.{k}", e, k * 72 + R.uniform(-10, 10) + i * 20, R.uniform(50, 75), .042, .022, c, -25, 2, .3, (.5, 1, .35), both=True)
    else:
        for s in range(3):
            a = TAU * s / 3
            hgt = (.40, .30, .22)[s]
            pts = [top + V((math.cos(a) * .02, math.sin(a) * .02, -.005)), top + V((math.cos(a) * .035, math.sin(a) * .035, hgt * .5)), top + V((math.cos(a) * .055, math.sin(a) * .05, hgt))]
            with m.part(f"stem{s}"):
                tube(m, pts, [.006, .005, .003], 5, hx("#6b6044"))
            k = (9, 7, 6)[s]
            for i in range(k):
                t = (i + 1) / k
                p = pts[0].lerp(pts[1], t * 2) if t < .5 else pts[1].lerp(pts[2], t * 2 - 1)
                leaf(m, f"leaf{s}.{i}", p, i * 137.5 + s * 50, 58 - 20 * (1 - t) + R.uniform(-10, 10), R.uniform(.135, .175) * (1.05 - .35 * t), .085 * (1.05 - .3 * t), R.choice((GREENS[0], GREENS[3], GREENS[1])), 70, 4, .22, (.1, .8, 1, .7, 0), stem=.035)


def umbel(m, name, p, r, tone, n, s=.017, full=False):
    """A round head of many small blossoms. full: a dense ball of four-petalled blossoms around a dark core."""
    if full:
        with m.part(name + ".core"):
            turned(m, [(.001, p.z - r * .9), (r * .62, p.z - r * .62), (r * .9, p.z), (r * .62, p.z + r * .62), (.001, p.z + r * .9)], 9, mul(tone, .55), centre=(p.x, p.y))
    for i in range(n):
        k = 1 - 1.55 * (i + .5) / n
        a = i * 2.39996
        q = math.sqrt(max(0, 1 - k * k))
        d = V((q * math.cos(a), q * math.sin(a), k))
        side = d.cross(V((0, 0, 1)) if abs(d.z) < .9 else V((1, 0, 0))).normalized()
        up = side.cross(d)
        c = p + d * r * m.rng.uniform(.9, 1.06)
        t = mul(tone, (.72 + .34 * (k * .5 + .5)) * m.rng.uniform(.88, 1.12))
        b = m.rng.uniform(0, TAU)
        with m.part(f"{name}.{i}"):
            win = m.window(CLOTH, 60, .05)
            if full:                                             # two petals up, two down, like a small folded cross
                f = [c + (side * math.cos(b + TAU * j / 4) + up * math.sin(b + TAU * j / 4)) * s * m.rng.uniform(.88, 1.1) + d * (.0035 if j % 2 else -.0035) for j in range(4)]
                if (f[1] - f[0]).cross(f[2] - f[0]).dot(d) < 0:
                    f = f[::-1]
                m.face(f, [win.uv(0, 0), win.uv(.01, 0), win.uv(.01, .01), win.uv(0, .01)], [mul(t, 1.0 if j % 2 else .84) for j in range(4)], 0)
                continue
            ring = [c + (side * math.cos(b + TAU * j / 5) + up * math.sin(b + TAU * j / 5)) * s * (1, .92, 1.05, .95, 1)[j] - d * .0045 for j in range(5)]
            for j in range(5):
                f = [c, ring[j], ring[(j + 1) % 5]]
                if (f[1] - f[0]).cross(f[2] - f[0]).dot(d) < 0:
                    f = f[::-1]
                m.face(f, [win.uv(0, 0), win.uv(.01, 0), win.uv(.01, .01)], [mul(t, .8) if (x - c).length < 1e-6 else t for x in f], 0)


@model("rlBucket", "Schnittblumen im Eimer", "Cut flowers in a bucket", "shop", [[.34, .54, .34], [.34, .50, .34], [.40, .58, .29], [.42, .56, .34]], axis="y", variants=4, tris=(700, 4500))
def rl_bucket(m, v):
    """Zinc bucket. 0 tulips, 1 roses, 2 daisies, 3 eucalyptus and grasses."""
    ease(m, .6, .10, True)
    soft(m, .4)
    R = m.rng
    H = .24
    zinc = (.46, .47, .47)
    with m.part("bucket"):
        turned(m, [(.085, .004), (.088, .0), (.092, .010), (.106, H * .45), (.109, H * .47), (.108, H * .49), (.124, H - .006), (.130, H), (.126, H + .004), (.120, H - .004), (.104, H * .5)], 20, lambda i, j: mul(zinc, .9 + .1 * math.sin(j * 1.9)), smooth=35)
    with m.part("water"):
        turned(m, [(.104, H * .55), (.004, H * .56)], 16, (.05, .06, .05))
    for s in (-1, 1):
        with m.part(f"ear{s}"):
            tube(m, [(s * .118, -.03, H - .02), (s * .140, -.022, H - .016), (s * .145, 0, H - .020), (s * .140, .022, H - .016), (s * .118, .03, H - .02)], .004, 5, mul(zinc, .8))
    n = (16, 12, 14, 11)[v]
    for i in range(n):
        a, q = i * 2.39996, math.sqrt((i + .5) / n)
        b = V((math.cos(a) * .075 * q, math.sin(a) * .075 * q, H * .5))
        e = V((math.cos(a) * (.135 if v < 3 else .16) * q, math.sin(a) * (.135 if v < 3 else .16) * q, R.uniform(.43, .48) - .07 * q * q + (.04 if v > 1 else 0)))
        u = (e - b).normalized()
        mid = b.lerp(e, .55) + V((math.cos(a), math.sin(a), 0)) * -.008
        with m.part(f"stem{i}"):
            tube(m, [b, mid, e], .0026, 4, GREENS[2], caps=(False, False))
        if v == 0:
            c = (hx("#b8484a", .08), hx("#d9a04f", .08), hx("#e5dcd0", .05), hx("#b06a86", .08))[i % 4]
            for k in range(6):
                yaw = k * 60 + i * 31
                leaf(m, f"petal{i}.{k}", e - u * .004, yaw, 32 + 8 * (k % 2), .050, .034, mul(c, R.uniform(.9, 1.1)), -95 - 12 * (k % 2), 2, .35, (.40, 1.05, .30), both=True)
            leaf(m, f"leaf{i}", b.lerp(e, .45), math.degrees(a) + R.uniform(-40, 40), 68, R.uniform(.13, .17), .026, mul(hx("#6f8660", .1), R.uniform(.9, 1.1)), 50, 4, .4, (.7, 1, .8, .45, 0))
        elif v == 1:
            c = (hx("#8e2f3a", .05), hx("#d9b9ae", .05), hx("#e6dcc6", .05), hx("#b5676a", .05))[(i // 4) % 4]
            rose(m, f"rose{i}", e, u, .027, c)
            for k in range(2):
                leaf(m, f"leaf{i}.{k}", b.lerp(e, .55 + .2 * k), math.degrees(a) + k * 150 + R.uniform(-40, 40), 30, .055, .034, GREENS[3 if k else 0], 50, 2, .2, (.2, 1, 0), stem=.012)
        elif v == 2:
            c = hx("#eee9dc", .03)
            side = u.cross(V((0, 0, 1))).normalized() if u.z < .999 else V((1, 0, 0))
            f = (u + V((math.cos(a), math.sin(a), 0)) * .5 + V((0, -.25, 0))).normalized()
            s1 = f.cross(V((0, 0, 1))).normalized()
            s2 = s1.cross(f)
            with m.part(f"daisy{i}"):
                win = m.window(CLOTH, 60, .05)
                for k in range(11):
                    t0 = TAU * k / 11
                    o = lambda ang, rr, l: e + (s1 * math.cos(ang) + s2 * math.sin(ang)) * rr + f * l
                    pp = [o(t0 - .14, .007, .002), o(t0 + .14, .007, .002), o(t0 + .24, .024, .006), o(t0 + .07, .035, .001), o(t0 - .07, .035, .001), o(t0 - .24, .024, .006)]
                    if (pp[1] - pp[0]).cross(pp[2] - pp[0]).dot(f) < 0:
                        pp = pp[::-1]
                    m.face(pp, [win.uv(.01 * j, 0) for j in range(6)], [mul(c, x) for x in ((.8, .8, 1, 1, 1, 1) if True else ())], 0)
            with m.part(f"eye{i}"):
                rr = [[e + f * l + (s1 * math.cos(TAU * j / 8) + s2 * math.sin(TAU * j / 8)) * r for j in range(8)] for r, l in ((.0105, .002), (.0095, .008), (.003, .011))]
                if (rr[0][1] - rr[0][0]).cross(rr[1][0] - rr[0][0]).dot(rr[0][0] - e) < 0:
                    rr = [r[::-1] for r in rr]
                m.loft(rr, CLOTH, 130, tone=hx("#c79a34", .05), smooth=60)
            leaf(m, f"leaf{i}", b.lerp(e, .6), R.uniform(0, 360), 45, .07, .012, GREENS[1], 50, 2, .2, (.4, 1, 0))
        else:
            c = (hx("#8fa39a", .05), hx("#7c9488", .05), hx("#a6ab8a", .05))[i % 3]
            e2 = e + u * .05
            for k in range(9):
                t = .30 + .68 * k / 8
                p = b.lerp(e2, t)
                leaf(m, f"leaf{i}.{k}", p, k * 180 + i * 47 + (k // 2) * 90, 35, .034 * (1.15 - .5 * t), .034 * (1.15 - .5 * t), mul(c, R.uniform(.88, 1.1)), 30, 2, .12, (.5, 1, .35), stem=.006)


def rose(m, name, e, u, r, tone):
    side = u.cross(V((0, -1, .2))).normalized()
    up = side.cross(u)
    for k, (rr, lo, hi, n, sh) in enumerate(((1.0, -.35, .55, 8, 1.0), (.68, -.1, .82, 7, .82), (.34, .1, .86, 5, .62))):
        rings = []
        for t, w in ((0, .55), (.55, 1.0), (1, 1.12 if k == 0 else .92)):
            rings.append([e + u * r * (lo + (hi - lo) * t + .07 * math.sin(j * 2.1 + k) * t) + (side * math.cos(TAU * j / n + k) + up * math.sin(TAU * j / n + k)) * r * rr * w * (1 + .07 * math.sin(j * 2.6 + k)) for j in range(n)])
        if (rings[0][1] - rings[0][0]).cross(rings[1][0] - rings[0][0]).dot(rings[0][0] - e) < 0:
            rings = [q[::-1] for q in rings]
        skin(m, f"{name}.{k}", rings, lambda i, j, s=sh: mul(tone, s * (.75, .95, 1.1)[i]), CLOTH, 50)


# ---- china ---------------------------------------------------------------------------------------------------

@model("rlChina", "Geschirr", "China", "shop", [[.27, .28, .14], [.25, .17, .15], [.24, .072, .15], [.17, .32, .17], [.28, .12, .28], [.19, .22, .14], [.26, .11, .26], [.30, .15, .14]], axis="y", variants=8, tris=(150, 2200))
def rl_china(m, v):
    """0 plate on its edge in a wire stand, 1 teapot, 2 two cups with saucers, 3 tall vase, 4 bowl, 5 jug, 6 pile of plates, 7 three wine glasses in tinted glass."""
    ease(m, .8, .04)
    soft(m, .4)
    white, blue, green = hx("#ece8dd", .05), hx("#45597c", .05), hx("#7c8d72", .05)
    def banded(c, bands):
        return lambda i, j: mul(c if i not in bands else bands[i], 1)
    def plate(r, name, c=white, rim=blue, z=0, n=28, full=True):
        with m.part(name):
            rings = turned(m, [(r * .56, z), (r * .58, z + .003), (r * .95, z + .020), (r, z + .022), (r * .985, z + .025), (r * .90, z + .0215), (r * .62, z + .008), (.003, z + .007)][0 if full else 2:], n, lambda i, j: rim if i + (0 if full else 2) in (4, 5) else c, smooth=50)
            if full:
                m.flat(rings[-1], m.window("paint", 60, .01), c, (1, 0, 0))             # closes the middle
    def handle(pts, r, c, name="handle"):
        with m.part(name):
            tube(m, curve3(pts), r, 7, c, up=(0, 1, 0))
    if v == 0:
        with m.at((0, -.030, .018), 76, "X"), m.at((0, .130, 0)):
            plate(.130, "plate")
            n = 28
            for i in range(12):                                 # painted sprigs on the rim
                a = TAU * i / 12
                with m.part(f"sprig{i}"):
                    t = lambda q, r_: V((math.cos(a + q) * r_, math.sin(a + q) * r_, .0225 + (r_ - .117) * .22))
                    quad(m, [t(-.10, .108), t(0, .102), t(.10, .108), t(0, .115)], blue)
        for s in (-1, 1):
            with m.part(f"wire{s}"):
                tube(m, [(s * .045, -.052, .030), (s * .045, -.052, .003), (s * .045, .040, .003), (s * .035, .058, .004), (s * .022, .022, .135)], .002, 4, BRASS, up=(1, 0, 0))
    elif v == 1:
        c = white
        with m.part("pot"):
            turned(m, [(.045, 0), (.047, .006), (.060, .016), (.078, .045), (.080, .070), (.068, .100), (.046, .118), (.045, .122), (.049, .125), (.047, .130), (.030, .139), (.008, .143), (.006, .147), (.010, .153), (.009, .160), (.002, .164)], 22, banded(c, {7: blue, 8: blue, 13: blue, 14: blue, 3: mul(blue, 1.3)}), smooth=50)
        handle([(-.064, 0, .102), (-.098, 0, .112), (-.116, 0, .088), (-.104, 0, .056), (-.074, 0, .040)], .0062, c)
        with m.part("spout"):
            tube(m, curve3([(.066, 0, .040), (.092, 0, .054), (.104, 0, .084), (.126, 0, .108)]), [.020, .019, .017, .015, .013, .011, .0095], 9, c, up=(0, 1, 0))
    elif v == 2:
        for k, (x, y) in enumerate(((-.055, -.01), (.060, .012))):
            with m.at((x, y, 0), 30 - 75 * k, "Z"):
                plate(.066, f"saucer{k}", rim=green)
                with m.part(f"cup{k}"):
                    turned(m, [(.020, .009), (.022, .014), (.034, .028), (.041, .052), (.043, .070), (.041, .070), (.038, .052), (.028, .024), (.003, .020)], 18, banded(white, {4: green, 5: green}), smooth=50)
                handle([(.039, 0, .060), (.058, 0, .062), (.061, 0, .044), (.036, 0, .032)], .0035, white, f"ear{k}")
    elif v == 3:
        g = hx("#62787a", .05)
        with m.part("vase"):
            turned(m, [(.045, 0), (.048, .006), (.058, .030), (.080, .110), (.082, .150), (.066, .205), (.036, .250), (.032, .275), (.046, .312), (.052, .320), (.047, .320), (.029, .280), (.020, .240)], 24, lambda i, j: mul(g, 1.25 - .05 * i + .08 * math.sin(j * .8 + i)) if i < 11 else mul(g, .3), smooth=50)
    elif v == 4:
        c = hx("#c9bfa9", .05)
        with m.part("bowl"):
            turned(m, [(.055, 0), (.055, .010), (.085, .022), (.124, .062), (.140, .108), (.139, .114), (.133, .113), (.116, .064), (.080, .028), (.003, .018)], 26, lambda i, j: mul(c, 1.05) if i in (4, 5) else mul(hx("#6d7f8a", .05), .8 + .05 * i) if i > 5 else c, smooth=50)
    elif v == 5:
        c = hx("#d6d0c0", .05)
        with m.part("jug"):
            rings = []
            for r, z, lip in ((.048, 0, 0), (.050, .006, 0), (.064, .040, 0), (.070, .080, 0), (.060, .130, 0), (.046, .170, .004), (.048, .200, .016), (.052, .215, .026), (.048, .214, .024), (.040, .190, .010), (.040, .160, 0)):
                rings.append([V((math.cos(a) * r + lip * max(0, math.cos(a)) ** 6, math.sin(a) * r, z + lip * .25 * max(0, math.cos(a)) ** 4)) for a in (TAU * j / 20 for j in range(20))])
            m.loft(rings, "paint", 40, tone=lambda i, j: blue if i in (2,) else mul(c, .45) if i > 8 else c, smooth=50)
            m.cap(rings[0][::-1], "paint", 40, tone=c)
        handle([(-.046, 0, .190), (-.086, 0, .186), (-.100, 0, .140), (-.086, 0, .092), (-.062, 0, .074)], .0068, c)
    elif v == 6:
        for i in range(9):
            with m.at((m.vary(.002), m.vary(.002), 0), m.rng.uniform(0, 90), "Z"):
                plate(.126 if i < 5 else .100, f"plate{i}", rim=blue if i < 5 else green, z=i * .0095 if i < 5 else .043 + (i - 4) * .0095, n=20, full=i in (0, 8))
    else:
        for k, (x, y, c) in enumerate(((-.095, .01, hx("#7d9a8c", .05)), (.0, -.02, hx("#b9a27c", .05)), (.095, .012, hx("#8a9fb0", .05)))):
            with m.part(f"glass{k}"):
                turned(m, [(.034, 0), (.033, .003), (.008, .008), (.0045, .016), (.0045, .070), (.012, .078), (.034, .096), (.039, .118), (.034, .150), (.032, .150), (.036, .118), (.030, .098), (.003, .084)], 16, lambda i, j, c=c: mul(c, 1.25 if i in (8, 9) else 1), smooth=50, centre=(x, y))


def curve3(pts, k=2):
    from pieces.real_laden_mode import _soft
    return _soft(pts, k)


# ---- furniture and lamps --------------------------------------------------------------------------------------

@model("rlStand", "Auslage-Möbel", "Display furniture", "shop", [[.84, .75, .84], [.46, .30, .32], [.44, .46, .44], [.90, .52, .60], [.36, .52, .36]], axis="y", variants=5, tris=(150, 1800))
def rl_stand(m, v):
    """0 round table under a cloth, 1 wooden crate upside down, 2 painted plinth with moulding, 3 three steps of wood, 4 etagere of wood with three plates."""
    ease(m, .6, .12, True)
    soft(m, .6)
    oak = (1, .93, .84)
    if v == 0:
        n = 48
        p = m.rng.uniform(0, TAU)
        def ring(r, z, q):
            return [V((math.cos(a) * (r + q * (.7 * math.sin(11 * a + p) + .4 * math.sin(7 * a + 2 * p))), math.sin(a) * (r + q * (.7 * math.sin(11 * a + p) + .4 * math.sin(7 * a + 2 * p))), z)) for a in (TAU * j / n for j in range(n))]
        lv = [(.405, .006, .030), (.400, .20, .026), (.392, .45, .016), (.388, .66, .006), (.384, .728, .001), (.372, .744, 0), (.20, .7455, 0), (.004, .746, 0)]
        rings = [ring(*q) for q in lv]
        c = hx("#ded6c6", .05)
        skin(m, "cloth", rings, lambda i, j: mul(c, .92 + .13 * (.7 * math.sin(11 * TAU * j / n + p) + .4 * math.sin(7 * TAU * j / n + 2 * p)) * (i < 3)), CLOTH, 60, density=130)
    elif v == 1:
        for i, z in enumerate((.020, .105, .190, .275)):
            for s in (-1, 1):
                with m.part(f"slat{i}{s}"):
                    solid(m, -.23, .23, s * .148 - .007, s * .148 + .007, z - .034 + m.vary(.003), z + .034 if z < .27 else .299, .003, mul(oak, m.rng.uniform(.75, 1)), "wood", axis="x")
                with m.part(f"side{i}{s}"):
                    solid(m, s * .221 - .007, s * .221 + .007, -.139, .139, z - .034 + m.vary(.003), z + .034 if z < .27 else .299, .003, mul(oak, m.rng.uniform(.75, 1)), "wood", axis="y")
        for sx in (-1, 1):
            for sy in (-1, 1):
                with m.part(f"post{sx}{sy}"):
                    solid(m, sx * .200 - .013, sx * .200 + .013, sy * .127 - .013, sy * .127 + .013, .002, .296, .003, mul(oak, .7), "wood", axis="z")
        for i in range(4):
            with m.part(f"top{i}"):
                solid(m, -.212, .212, -.138 + i * .070, -.138 + i * .070 + .064, .286, .2975, .003, mul(oak, m.rng.uniform(.8, 1.05)), "wood", axis="x")
    elif v == 2:
        c = hx("#d5d0c3", .05)
        with m.part("plinth"):
            o = lambda r: [V((x, y, 0)) for x, y in ((r, -r + .004), (r, r - .004), (r - .004, r), (-r + .004, r), (-r, r - .004), (-r, -r + .004), (-r + .004, -r), (r - .004, -r))]
            prof = [(.212, 0), (.212, .050), (.205, .060), (.190, .068), (.188, .395), (.194, .402), (.208, .412), (.218, .424), (.220, .440), (.220, .456), (.216, .460)]
            rings = [[V((p.x, p.y, z)) for p in o(r)] for r, z in prof]
            m.loft(rings, "paint", 60, grain="along", tone=lambda i, j: mul(c, .82 if i < 2 else .9 if i in (3, 5) else 1), free=True)
            m.cap(rings[-1], "paint", 60, tone=c)
        for a in range(4):
            with m.at((0, 0, 0), a * 90, "Z"), m.part(f"panel{a}"):
                for x0, x1, z0, z1 in ((-.150, .150, .100, .112), (-.150, .150, .350, .362), (-.150, -.138, .112, .350), (.138, .150, .112, .350)):
                    solid(m, x0, x1, -.196, -.186, z0, z1, .003, c, axis="x" if x1 - x0 > .1 else "z")
    elif v == 3:
        for i in range(3):
            z, y0, y1 = .16 + i * .17, -.29 + i * .19, -.29 + i * .19 + .205
            with m.part(f"step{i}"):
                solid(m, -.45, .45, y0, y1, z - .024, z, .005, mul(oak, m.rng.uniform(.9, 1.02)), "wood", axis="x")
            with m.part(f"riser{i}"):
                solid(m, -.43, .43, y0 + .016, y0 + .032, max(.004, z - .17), z - .022, .003, mul(oak, .72), "wood", axis="x", ends="")
        for s in (-1, 1):
            for i in range(3):
                with m.part(f"cheek{s}{i}"):
                    solid(m, s * .435 - .011, s * .435 + .011, -.275 + i * .19, .285, .002 + i * .17, .137 + i * .17, .003, mul(oak, .8), "wood", axis="y")
    else:
        w = hx("#6a4c35")
        with m.part("pole"):
            turned(m, [(.085, 0), (.088, .008), (.070, .020), (.016, .034), (.010, .06), (.012, .165), (.010, .18), (.010, .315), (.013, .33), (.009, .345), (.009, .455), (.014, .475), (.018, .495), (.012, .512), (.003, .520)], 14, w)
        for k, (r, z) in enumerate(((.175, .050), (.138, .200), (.100, .350))):
            with m.part(f"plate{k}"):
                turned(m, [(.014, z - .010), (r - .010, z - .010), (r, z - .003), (r, z + .006), (r - .006, z + .009), (r - .012, z), (.012, z)], 24, mul(w, 1.15), "wood" if False else "paint", smooth=40)


@model("rlShelf", "Wandregal, gefüllt", "Wall shelf, filled", "shop", [1.0, 2.1, .32], axis="y", variants=13, tris=(60, 6200))
def rl_shelf(m, v):
    """Dark wooden shelf for the back wall. 0 empty, 1 books, 2 folded clothes, 3 bread, 4 china. 5 to 8 are second versions of 1 to 4.
    9, 10 flower shop (plants, pots, vases), 11 shoe boxes, bags and pullovers, 12 books over a cupboard, some with the cover to the front."""
    extra, v = (v, 0) if v > 8 else (0, v)
    second = v > 4 or extra in (10, 12)
    v = v - 4 if second else v
    ease(m, .45, .10)
    wood = (hx("#8d6f52"), hx("#775c45"))[second]
    zs = (.10, .50, .88, 1.26, 1.64) if v != 1 and extra != 12 else (.10, .47, .80, 1.13, 1.46, 1.77)
    for s in (-1, 1):
        with m.part(f"side{s}"):
            solid(m, s * .488 - .012, s * .488 + .012, -.16, .16, 0, 2.07, .003, mul(wood, .9), "paint", 40, axis="z")
    with m.part("back"):
        w = m.window("paint", 40, 1)
        m.face([V((-.478, .150, .02)), V((.478, .150, .02)), V((.478, .150, 2.06)), V((-.478, .150, 2.06))], [w.uv(0, 0), w.uv(0, .5), w.uv(2, .5), w.uv(2, 0)], mul(wood, 1.25))
    with m.part("crown"):
        solid(m, -.50, .50, -.160, .16, 2.05, 2.10, .008, wood, "paint", 40, axis="x")
    for i, z in enumerate(zs):
        with m.part(f"board{i}"):
            solid(m, -.478, .478, -.152, .150, z - .022, z, .003, mul(wood, 1.05), "paint", 40, axis="x", ends="")
    R = m.rng
    if extra:
        return more_shelves(m, extra, zs, wood)
    for i, z in enumerate(zs):
        if v == 1:
            row(m, .94 if i % 2 else .80, (.17, .275), f"{i}.", -.10 + .02, z, False, .10)
        elif v == 2:
            for k in range(3):
                x = -.31 + k * .31
                zz = z
                from pieces.real_laden_mode import MUTED
                base = R.randrange(len(MUTED))
                for q in range(R.choice((3, 4, 4, 5))):
                    t = R.uniform(.038, .046)
                    c = MUTED[(base + q) % len(MUTED)]
                    with m.part(f"cloth{i}.{k}.{q}"), m.at((x + m.vary(.006), -.005, zz), m.vary(2), "Z"):
                        o = [(.125, t), (-.110, t), (-.126, t * .78), (-.118, t * .5), (-.126, t * .24), (-.110, .002)]
                        m.loft([[V((e * .135, y, b)) for y, b in o] for e in (-1, 1)], CLOTH, 130, tone=lambda a, j, c=c: mul(c, .5 if j == 3 else 1), smooth=50, closed=False)
                        if q == 0 or True:
                            for e in (-1, 1):
                                f = [V((e * .135, y, b)) for y, b in o] + [V((e * .135, .125, .002))]
                                w = m.window(CLOTH, 130, .1)
                                m.face(f if e > 0 else f[::-1], [w.uv(p.y + .2, p.z) for p in (f if e > 0 else f[::-1])], mul(c, .6))
                    zz += t
        elif v == 3:
            if i == 0:                                          # sacks of flour on the lowest board
                for k in range(3):
                    sack(m, f"sack{k}", (-.31 + k * .31, 0, z), .25, .30)
                continue
            n = 6 if (i + second) % 2 else 4
            for k in range(n):
                l = R.uniform(.20, .26) if n == 6 else R.uniform(.19, .215)
                loaf(m, f"loaf{i}.{k}", l, .125, .10, mul(R.choice((CRUST, hx("#8f5d33", .1), hx("#b98a55", .1))), R.uniform(.9, 1.1)), 2, R.uniform(.1, .6), 7, 10, ((k - (n - 1) / 2) * .90 / n, -.02, z), 90 + m.vary(8) if n == 6 else m.vary(6))
        elif v == 4:
            white, blue = hx("#ece8dd", .05), hx("#4d6078", .05)
            for k in range(4):
                x = -.345 + k * .23
                kind = (i * (3 if second else 1) + k * (1 if second else 2)) % 4
                c = R.choice((white, white, hx("#b8c2c0", .05), hx("#cdbfa4", .05), hx("#7d8f92", .05)))
                with m.part(f"ware{i}.{k}"):
                    if kind == 0:
                        for q in range(3):
                            turned(m, [(.05, z + q * .012), (.095, z + .018 + q * .012), (.092, z + .020 + q * .012), (.01, z + .008 + q * .012)], 12, c, centre=(x, 0))
                    elif kind == 1:
                        turned(m, [(.04, z), (.062, z + .05), (.066, z + .10), (.040, z + .17), (.030, z + .20), (.040, z + .225), (.034, z + .222), (.02, z + .17)], 11, c, centre=(x, 0))
                    elif kind == 2:
                        turned(m, [(.04, z), (.075, z + .03), (.092, z + .085), (.088, z + .085), (.06, z + .035), (.01, z + .02)], 12, c, centre=(x, 0))
                    else:
                        for q in (-1, 1):
                            turned(m, [(.025, z), (.036, z + .03), (.040, z + .075), (.037, z + .075), (.02, z + .02)], 9, c, centre=(x + q * .048, -.02 + .03 * q))


def sack(m, name, at, w, h):
    """A full paper sack, folded over at the top."""
    c, n = mul(hx("#d8c8a8", .05), m.rng.uniform(.85, 1.08)), 16
    p = m.rng.uniform(0, TAU)
    lev = [(.86, .84, 0), (1, 1, .05), (1.02, 1.05, .35), (.98, .92, .7), (.93, .50, .9), (.95, .16, .97), (.95, .12, 1.0)]
    rings = [[V((at[0] + math.copysign(abs(math.cos(a)) ** .6, math.cos(a)) * w / 2 * kx * (1 + .02 * math.sin(a * 3 + z * 9 + p)), at[1] + math.copysign(abs(math.sin(a)) ** .7, math.sin(a)) * .11 * ky, at[2] + z * h)) for a in (TAU * j / n for j in range(n))] for kx, ky, z in lev]
    skin(m, name, rings, lambda i, j: mul(c, (.6, .85, 1, .95, .85, 1.05, .9)[i]), CLOTH, 50, density=110, caps=(None, mul(c, .8)))


def more_shelves(m, kind, zs, wood):
    R = m.rng
    if kind in (9, 10):                                         # flower shop
        glaze = [hx(q, .05) for q in ("#7f9196", "#d8cdb8", "#9c5f48", "#5f7464", "#b98f5a", "#e4ddcd")]
        for i, z in enumerate(zs):
            n = (3, 4, 4, 5, 4)[(i + kind) % 5]
            for k in range(n):
                x, y = (k - (n - 1) / 2) * .92 / n + m.vary(.012), m.vary(.03)
                what = (k * 2 + i * 3 + kind) % 5
                c = R.choice(glaze)
                if i == 0 or what == 0:                         # stacked pots
                    for q in range(3 if i else 4):
                        with m.part(f"pots{i}.{k}.{q}"):
                            zz = z + q * .034
                            turned(m, [(.052, zz), (.074, zz + .098), (.080, zz + .100), (.080, zz + .124), (.072, zz + .124), (.060, zz + .05)], 12, mul(hx("#b56f4b", .05), R.uniform(.85, 1.1)), "clay", smooth=35, centre=(x, y))
                elif what in (1, 3):                            # a small plant
                    with m.part(f"pot{i}.{k}"):
                        turned(m, [(.046, z), (.066, z + .085), (.070, z + .086), (.070, z + .105), (.062, z + .105), (.055, z + .092), (.004, z + .092)], 12, lambda a, b, c=c: (.10, .08, .06) if a == 6 else c, smooth=35, centre=(x, y))
                    for q in range(15):
                        leaf(m, f"leaf{i}.{k}.{q}", V((x, y, z + .09)), q * 137.5, R.uniform(25, 80), R.uniform(.09, .15), .034, mul(R.choice(GREENS), R.uniform(.9, 1.2)), R.uniform(20, 60), 2)
                elif what == 2:                                 # a tall vase
                    with m.part(f"vase{i}.{k}"):
                        h = R.uniform(.20, .30)
                        turned(m, [(.038, z), (.058, z + h * .25), (.062, z + h * .5), (.036, z + h * .8), (.030, z + h * .92), (.040, z + h), (.034, z + h * .98), (.02, z + h * .8)], 13, c, smooth=45, centre=(x, y))
                else:                                           # a round bowl
                    with m.part(f"bowl{i}.{k}"):
                        turned(m, [(.04, z), (.078, z + .035), (.088, z + .085), (.080, z + .115), (.074, z + .112), (.07, z + .06), (.01, z + .03)], 14, c, smooth=45, centre=(x, y))
    elif kind == 11:
        from pieces.real_laden_mode import MUTED
        for i, z in enumerate(zs):
            if i % 2 == 0:                                      # boxes with a lid
                for k in range(3):
                    zz = z
                    c = MUTED[(k * 2 + i) % len(MUTED)] if (k + i) % 3 else hx("#d8ccb4", .05)
                    for q in range(3 if k != 1 else 2):
                        h = .095
                        w = R.uniform(.26, .285)
                        with m.at((-.31 + k * .31, -.005, zz), m.vary(3), "Z"), m.part(f"box{i}.{k}.{q}"):
                            solid(m, -w / 2, w / 2, -.12, .12, 0, h, .003, mul(c, .9), CLOTH, 60, axis="x")
                            solid(m, -w / 2 - .003, w / 2 + .003, -.124, .124, h * .62, h + .002, .003, mul(c, 1.1), CLOTH, 60, axis="x")
                            solid(m, -.035, .035, -.1255, -.1235, h * .18, h * .52, .0005, (.86, .83, .75), axis="x")
                        zz += h + .003
                    if k == 1:
                        with m.part(f"hat{i}"):
                            turned(m, [(.125, zz), (.128, zz + .004), (.075, zz + .010), (.070, zz + .07), (.055, zz + .09), (.004, zz + .092)], 16, MUTED[(i + 3) % len(MUTED)], CLOTH, 50, (0, 0))
            else:
                for k in range(3):
                    zz, base = z, R.randrange(len(MUTED))
                    for q in range(R.choice((4, 5, 6))):
                        t, c = R.uniform(.036, .046), MUTED[(base + q) % len(MUTED)]
                        with m.at((-.31 + k * .31 + m.vary(.008), -.005, zz), m.vary(3), "Z"), m.part(f"cloth{i}.{k}.{q}"):
                            o = [(.125, .002), (.125, t), (-.110, t), (-.126, t * .78), (-.118, t * .5), (-.126, t * .24), (-.110, .002)]
                            mould(m, "x", o, -.135, .135, c, CLOTH, 130, ends=(True, True), closed=True, smooth=50)
                        zz += t
    else:
        for i, z in enumerate(zs[2:]):
            if i == 1:                                          # covers to the front
                for k in range(5):
                    c = R.choice(SPINES)
                    with m.at((-.36 + k * .18, -.03, z), -12, "X"), m.part(f"cover{k}"):
                        solid(m, -.070, .070, -.012, .012, 0, .215, .002, c, CLOTH, 60, axis="z")
                        solid(m, -.050, .050, -.0140, -.0110, .125, .185, .0008, (.85, .80, .66), axis="x")
                        solid(m, -.045, .045, -.0140, -.0110, .03, .040, .0008, (.75, .62, .35), axis="x")
            else:
                row(m, .94, (.17, .275), f"{i}.", -.08, z, False, .10)
        for s in (-1, 1):                                       # cupboard doors below
            with m.part(f"leaf{s}"):
                solid(m, *sorted((s * .004, s * .470)), -.164, -.148, .11, zs[2] - .03, .004, mul(wood, 1.1), "paint", 40, axis="z")
            with m.part(f"field{s}"):
                solid(m, *sorted((s * .060, s * .410)), -.170, -.160, .17, zs[2] - .09, .005, mul(wood, 1.2), "paint", 40, axis="z")
            with m.part(f"knob{s}"):
                tube(m, [(s * .030, -.162, .48), (s * .030, -.172, .48), (s * .030, -.178, .48)], [.006, .011, .007], 8, BRASS)


@model("rlLamp", "Ladenlampe", "Shop lamp", "shop", [[.34, .80, .34], [.24, .80, .24], [.080, .20, .090]], axis="y", variants=3, tris=(100, 900))
def rl_lamp(m, v):
    """Hangs from its upper end. 0 enamel shade, 1 globe of opal glass, 2 small spot for the ceiling. The light itself is rlGlow."""
    ease(m, .8, .05)
    m.fit = lambda size, limit=.12, fit=m.fit: fit(size, .5)
    if v < 2:
        with m.part("cord"):
            tube(m, [(0, 0, .25), (0, 0, .78)], .0035, 5, hx("#2c2a28"))
        with m.part("rose"):
            turned(m, [(.012, .765), (.045, .785), (.048, .80), (.002, .8)], 14, hx("#8a7a5c") if v else hx("#31423a"))
    if v == 0:
        c, w = hx("#31423a", .05), (1, .98, .92)
        prof = [(.166, .010), (.170, .006), (.168, .018), (.150, .050), (.100, .095), (.052, .125), (.040, .150), (.036, .200), (.022, .235), (.008, .255)]
        with m.part("shade"):
            turned(m, prof, 24, lambda i, j: w if i == 0 else c, smooth=40)
        with m.part("shade.in"):
            turned(m, [(.036, .145), (.050, .121), (.098, .091), (.148, .046), (.165, .012)], 24, w, smooth=40)
    elif v == 1:
        with m.part("neck"):
            turned(m, [(.050, .205), (.052, .212), (.046, .226), (.016, .236), (.010, .262)], 16, BRASS)
        with m.part("globe"):
            n = 9
            turned(m, [(max(.004, math.sin(math.pi * (.03 + .83 * i / n)) * .115), .112 - math.cos(math.pi * (.03 + .83 * i / n)) * .112) for i in range(n + 1)], 20, (1, .97, .90), smooth=60, density=6)
    else:
        with m.part("base"):
            turned(m, [(.030, .186), (.032, .192), (.030, .20), (.002, .2)], 14, hx("#d8d4ca"))
            tube(m, [(0, 0, .19), (0, 0, .12)], .006, 6, hx("#d8d4ca"))
        with m.at((0, 0, .095), 24, "X"), m.part("can"):
            turned(m, [(.020, .050), (.034, .046), (.038, .030), (.040, -.060), (.037, -.060), (.033, -.040), (.004, -.036)][::-1] if False else [(.037, -.050), (.040, -.060), (.040, .030), (.036, .046), (.020, .052), (.002, .052)], 14, hx("#d8d4ca"))


@model("rlGlow", "Leuchtkörper", "Glowing part of a lamp", "shop", [[.07, .09, .07], [.066, .004, .066], [.32, .13, .32]], axis="y", variants=3, tris=(20, 400))
def rl_glow(m, v):
    """White and plain: give it a tint above 1, then it looks lit. 0 bulb, 1 disc for the spot, 2 the lit inside of the enamel shade."""
    ease(m, 1, .01)
    soft(m, .9)
    if v == 0:
        with m.part("bulb"):
            turned(m, [(.003, 0), (.018, .004), (.031, .018), (.035, .035), (.030, .055), (.016, .075), (.013, .090)], 12, (1, 1, 1), smooth=70)
    elif v == 2:
        with m.part("inside"):
            turned(m, [(.160, .012), (.146, .044), (.097, .088), (.049, .118), (.035, .142)][::-1], 24, lambda i, j: (1, 1 - .02 * i, 1 - .05 * i), smooth=60)
    else:
        with m.part("disc"):
            turned(m, [(.004, 0), (.032, .0005), (.033, .003), (.003, .004)], 14, (1, 1, 1), smooth=20)

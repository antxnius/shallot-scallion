# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""A modern electric regional train without a brand, and the steel of the overhead line.

Every car comes as three pieces with the same box, so that the kit can colour it: the shell (tint: body),
doors and stripe (tint: accent), and everything dark (glass, mask, underframe, bogies; no tint). Nothing lies
on top of anything else: wall, band, panes and doors are cut out of one surface, so nothing can flicker.
Front at +x, z = 0 is the top of the rail.
"""

import math

from pieces.city import easy
from toolkit.finish import model
from toolkit.model import V

TAU = math.tau
HALF = 1.425
#        height, half width, tip of the nose
LEVELS = [(.24, 1.33, 9.52), (.55, HALF, 9.84), (.95, HALF, 9.97), (1.30, HALF, 10.0), (1.42, HALF, 10.0), (1.64, HALF, 9.88), (2.12, HALF, 9.50),
          (2.62, HALF, 9.02), (2.88, 1.398, 8.755), (3.10, 1.33, 8.49), (3.32, 1.215, 8.20), (3.52, 1.04, 7.84), (3.71, .62, 7.20), (3.78, 0, 6.7)]
XB = 6.7                                                     # the nose begins here
PHI = [0, 6, 16, 30, 45, 58, 70, 80, 90]
GREY, ROOF, SKIRT = 1.0, .50, .30
MASK = (.022, .024, .028)
GLASS = ((.10, .125, .15), (.13, .155, .18), (.085, .105, .13), (.115, .14, .16))
LAMP, TAIL = (1.0, .98, .92), (.20, .012, .012)
UNDER = (.050, .048, .046)
LINE = (.06, .062, .066)

CARS = [dict(size=[20, 3.78, 2.85], x0=-10, x1=XB, bogies=(-7.4, 4.95), doors=(-4.7, 2.3), ends=(-10,)),
        dict(size=[17, 3.78, 2.85], x0=-8.5, x1=8.5, bogies=(-5.9, 5.9), doors=(-2.9, 2.9), ends=(-8.5, 8.5))]
SPAN = 1.7                                                    # half the opening for a bogie
DOOR = .76


def put(m, pts, tone, strip="paint", normals=None, smooth=0, uv=None):
    """One lacquered or glass face. About one pixel of the strip per metre: no grain can be seen, and the relief
    still has a direction (with less the light gets grains). uv: places in metres, for a skin of many faces."""
    if not hasattr(m, "places"):
        m.places = {}
    w = m.places.setdefault(strip, m.window(strip, 3 if strip == "glass" else .32, 4))
    p = [V(q) for q in pts]
    if not uv:
        n = (p[1] - p[0]).cross(p[2] - p[0]).normalized()
        a = V((n.y, -n.x, 0))
        a = a.normalized() if a.length > .05 else V((1, 0, 0))
        b = n.cross(a)
        l, h = [q.dot(a) for q in p], [q.dot(b) for q in p]
        uv = [(i + 14, k - min(h) + .5) for i, k in zip(l, h)]
    m.face(p, [w.uv(*q) for q in uv], tone, smooth, normals)


def brick(m, x0, x1, y0, y1, z0, z1, tone, faces="lrnptb", strip="paint"):
    """Box: l -x, r +x, n -y, p +y, t top, b underside."""
    F = dict(l=[(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], r=[(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
             n=[(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], p=[(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
             t=[(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], b=[(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)])
    for k in faces:
        put(m, F[k], tone, strip)


def tube(m, a, b, r, tone, n=5, r2=None, ends=False):
    a, b = V(a), V(b)
    d = (b - a).normalized()
    u = d.orthogonal().normalized()
    w = d.cross(u)
    o = [u * math.cos(TAU * i / n) + w * math.sin(TAU * i / n) for i in range(n)]
    r2 = r if r2 is None else r2
    for i in range(n):
        p, q = o[i], o[(i + 1) % n]
        put(m, [a + p * r, a + q * r, b + q * r2, b + p * r2], tone, normals=[p, q, q, p])
    if ends:
        for c, k in ((a, -1), (b, 1)):
            ring = [c + p * (r if k < 0 else r2) for p in o][::k]
            for i in range(1, n - 1):
                put(m, [ring[0], ring[i], ring[i + 1]], tone)


# ---- the body ------------------------------------------------------------------------------------

def nose_grid():
    """Points and soft normals of the front; rows are levels, columns run from the right side (-y) round the tip."""
    c = []
    for f in PHI:
        t = math.radians(f)
        c.append((math.sin(t) ** (2 / 3) if f else 0, math.cos(t) ** (2 / 3) if f < 90 else 0))
    c = [(x, -y) for x, y in c] + [(x, y) for x, y in c[-2::-1]]
    P = [[V((XB + (tip - XB) * x, w * y, z)) for x, y in c] for z, w, tip in LEVELS]
    N = [[V() for _ in c] for _ in LEVELS]
    for i in range(len(P) - 1):
        for j in range(len(c) - 1):
            q = (P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j])
            n = (q[2] - q[0]).cross(q[3] - q[1])
            for a, b in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)):
                N[a][b] += n
    for i, row in enumerate(N):
        for j in range(len(row)):
            row[j] = row[j].normalized()
        row[0], row[-1] = side_normal(i, -1), side_normal(i, 1)
    return P, N


def side_normal(i, s):
    """Normal of the straight body at a level: the wall is upright, above it the light runs softly to the roof."""
    if 1 <= i <= 7:
        return V((0, s, 0))
    if i == 0:
        return V((0, s, -.25)).normalized()
    if i == len(LEVELS) - 1:
        return V((0, 0, 1))
    n = V()
    for a, b in ((i - 1, i), (i, i + 1)):
        dy, dz = LEVELS[b][1] - LEVELS[a][1], LEVELS[b][0] - LEVELS[a][0]
        n += V((0, dz, -dy)).normalized()
    return V((0, s * n.y, n.z)).normalized()


def nose_kind(level, seg):
    """What the front is made of: piece and tone. seg counts from the side to the middle (0 to 7)."""
    if level == 0:
        return "shell", SKIRT
    if level in (1, 2):
        return ("dark", MASK) if level == 1 and seg == 7 else ("shell", GREY)
    if level == 3:
        return "accent", 1.0
    if level == 4:
        return "dark", MASK
    if level in (5, 6):
        return "glass" if seg != 2 else "dark", MASK if seg == 2 else GLASS[2] if seg > 2 else GLASS[0]
    if level in (7, 8):
        return ("glass", GLASS[2]) if seg > 2 else ("shell", GREY)
    return "shell", GREY if level < 11 else ROOF


def wall(m, s, x0, x1, z0, z1, tone, strip="paint"):
    """A piece of the upright side wall; s: side."""
    q = [(x0, s * HALF, z0), (x1, s * HALF, z0), (x1, s * HALF, z1), (x0, s * HALF, z1)]
    n = [V((0, s, 0))] * 4
    if tone == GREY and strip == "paint":                    # dust from the track, less of it higher up
        f = lambda z: GREY * (.80 + .20 * min(1, max(0, (z - .5) / .7)))
        tone = [f(p[2]) for p in (q if s < 0 else q[::-1])]
    put(m, q if s < 0 else q[::-1], tone, strip, n)


def cuts(car):
    """The side wall from back to front: (from, to, what)."""
    out, x = [], car["x0"]
    for d in sorted(car["doors"]):
        out += [(x, d - DOOR, "wall"), (d - DOOR, d + DOOR, "door")]
        x = d + DOOR
    return out + [(x, car["x1"], "wall")]


def lower(car, x0, x1):
    """The wall below the windows is open above a bogie."""
    xs = sorted({x0, x1, *(x for b in car["bogies"] for x in (b - SPAN, b + SPAN) if x0 < x < x1)})
    return [(a, b, any(abs((a + b) / 2 - c) < SPAN for c in car["bogies"])) for a, b in zip(xs, xs[1:])]


def hairs(m, X, Z, tone=UNDER):
    """Two hidden crumbs in the middle keep the box of all three pieces the same."""
    for z in (0, Z - .02):
        put(m, [(-.01, 0, z), (.01, 0, z), (0, .01, z + .02)], tone)


def finish_box(m, car):
    X, Z, Y = car["size"]
    hairs(m, X, Z)


def lamps(m, q, n, seg, mirror):
    """Narrow lamps in the corner of the mask: white LED bars, the red ones dark beside them."""
    def at(u, w):
        u = 1 - u if mirror else u
        lo, hi = q[0].lerp(q[1], u), q[3].lerp(q[2], u)
        return lo.lerp(hi, w) + (n[0] + n[1]).normalized() * .008
    for u0, u1, w0, w1, tone in {3: [(.45, .95, .30, .80, TAIL)], 4: [(.05, 1.0, .38, .80, LAMP)], 5: [(.0, .30, .38, .80, LAMP)], 7: [(.78, 1.0, .66, .88, LAMP)]}[seg]:
        f = [at(u0, w0), at(u1, w0), at(u1, w1), at(u0, w1)]
        put(m, f[::-1] if mirror else f, tone)


def nose_part(m, want):
    P, N = nose_grid()
    k = len(PHI) - 1
    way = [0]
    for a, b in zip(P[5], P[5][1:]):
        way.append(way[-1] + (b - a).length)
    with m.part("nose"):
        if "dark" in want:                                   # two wipers, parked
            for s in (-1, 1):
                a, b = V((9.90, s * .10, 1.66)), V((9.62, s * .66, 1.84))
                n = V((.72, 0, .69)) * .03
                q = [a + n, b + n, b + n + V((-.025, 0, .025)), a + n + V((-.025, 0, .025))]
                for t in (q, [p - n * .1 for p in q[::-1]]):
                    put(m, t, LINE)
        for i in range(len(LEVELS) - 1):
            for j in range(2 * k):
                kind, tone = nose_kind(i, j if j < k else 2 * k - 1 - j)
                if kind not in want:
                    continue
                q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                if i == len(LEVELS) - 2:
                    q = q[:3]
                if "dark" in want and (i, j if j < k else 2 * k - 1 - j) in ((4, 3), (4, 4), (4, 5), (8, 7)):
                    lamps(m, [P[a][b] for a, b in q], [N[a][b] for a, b in q], (j if j < k else 2 * k - 1 - j), j >= k)
                put(m, [P[a][b] for a, b in q], tone, "glass" if kind == "glass" else "paint", [N[a][b] for a, b in q], uv=[(way[b] + 14, LEVELS[a][0]) for a, b in q])


@model("czShell", "Zug, Wagenkasten", "Train, car body", "town", [c["size"] for c in CARS], axis="x", variants=2, collider="box", tris=(60, 700))
def shell(m, v):
    """0: car with a cab at +x, 1: middle car."""
    easy(m)
    m.shade = 0
    car = CARS[v]
    a, b = car["x0"], car["x1"]
    with m.part("sides"):
        for s in (-1, 1):
            for x0, x1, kind in cuts(car):
                if kind == "door":
                    wall(m, s, x0, x1, .55, .62, SKIRT)
                    continue
                for c, d, open_ in lower(car, x0, x1):
                    lo = .80 if open_ else .55
                    cut = [(c + d) / 2] if d - c > 2 else []
                    for p in cut:
                        wall(m, s, p - .007, p + .007, lo, 1.30, .38)
                    for p, q in zip([c] + [x + .007 for x in cut], [x - .007 for x in cut] + [d]):
                        wall(m, s, p, q, lo, 1.30, GREY)
            # below, the skirt turns in a little
            for c, d, open_ in lower(car, a, b):
                if not open_:
                    q = [(c, s * LEVELS[0][1], .24), (d, s * LEVELS[0][1], .24), (d, s * HALF, .55), (c, s * HALF, .55)]
                    put(m, q if s < 0 else q[::-1], SKIRT)
            for i in range(7, len(LEVELS) - 1):
                (z, y, _), (z2, y2, _) = LEVELS[i], LEVELS[i + 1]
                q, n = [(a, s * y, z), (b, s * y, z), (b, s * y2, z2), (a, s * y2, z2)], [side_normal(i, s)] * 2 + [side_normal(i + 1, s)] * 2
                put(m, q if s < 0 else q[::-1], GREY if i < 11 else ROOF, "paint", n if s < 0 else n[::-1])
    if v == 0:
        nose_part(m, ("shell",))
    finish_box(m, car)


@model("czAccent", "Zug, Türen und Streifen", "Train, doors and stripe", "town", [c["size"] for c in CARS], axis="x", variants=2, tris=(40, 400))
def accent(m, v):
    easy(m)
    m.shade = 0
    car = CARS[v]
    with m.part("sides"):
        for s in (-1, 1):
            for x0, x1, kind in cuts(car):
                if kind == "wall":
                    wall(m, s, x0, x1, 1.30, 1.42, 1)
                    continue
                c = (x0 + x1) / 2
                for e in (-1, 1):                            # two leaves, each with a tall pane
                    u = sorted((c + e * .012, c + e * (DOOR - .035)))
                    g = sorted((c + e * .10, c + e * .60))
                    wall(m, s, u[0], u[1], .62, 1.05, 1)
                    wall(m, s, u[0], u[1], 2.42, 2.585, 1)
                    wall(m, s, u[0], g[0], 1.05, 2.42, 1)
                    wall(m, s, g[1], u[1], 1.05, 2.42, 1)
    if v == 0:
        nose_part(m, ("accent",))
    finish_box(m, car)


def panes(x0, x1):
    """Separate panes as wide as possible, with dark posts between them."""
    e, p = .16, .11
    n = max(1, round((x1 - x0 - 2 * e) / 1.9))
    w = (x1 - x0 - 2 * e - (n - 1) * p) / n
    return [(x0 + e + i * (w + p), x0 + e + i * (w + p) + w) for i in range(n)]


def bogie(m, x):
    steel, tyre, hub = UNDER, (.30, .29, .28), (.10, .09, .082)
    r, n = .42, 16
    with m.part(f"bogie{x}"):
        for ax in (x - 1.1, x + 1.1):
            for s in (-1, 1):
                y, yi = s * .805, s * .700
                o = [(ax + math.cos(TAU * i / n) * r, r + math.sin(TAU * i / n) * r) for i in range(n)]
                k = [(ax + math.cos(TAU * i / n) * r * .84, r + math.sin(TAU * i / n) * r * .84) for i in range(n)]
                for i in range(n):
                    j = (i + 1) % n
                    q = [(o[i][0], y, o[i][1]), (o[j][0], y, o[j][1]), (k[j][0], y, k[j][1]), (k[i][0], y, k[i][1])]
                    put(m, q if s < 0 else q[::-1], tyre)
                    if i % 2 == 0:
                        h = (i + 2) % n
                        q = [(k[i][0], y, k[i][1]), (k[j][0], y, k[j][1]), (k[h][0], y, k[h][1]), (ax, y, r)]
                        put(m, q if s < 0 else q[::-1], hub)
                    q = [(o[i][0], yi, o[i][1]), (o[j][0], yi, o[j][1]), (o[j][0], y, o[j][1]), (o[i][0], y, o[i][1])]
                    put(m, q if s < 0 else q[::-1], hub)
                # axle box and spring outside the wheel
                lo, hi = sorted((s * .96, s * 1.20))
                brick(m, ax - .17, ax + .17, lo, hi, .27, .57, (.085, .08, .075), "lrt" + ("n" if s < 0 else "p"))
        for s in (-1, 1):
            lo, hi = sorted((s * .98, s * 1.10))
            out = "n" if s < 0 else "p"
            brick(m, x - 1.5, x + 1.5, lo, hi, .57, .70, steel, "lrb" + out)
            brick(m, x - .55, x + .55, lo, hi, .36, .57, steel, "lrb" + out)
            tube(m, (x, s * 1.04, .40), (x, s * 1.04, .80), .16, (.10, .098, .095), 6)
            tube(m, (x - .9, s * 1.16, .66), (x - .25, s * 1.16, .66), .045, (.16, .158, .155), 4, ends=True)


@model("czDark", "Zug, Scheiben und Fahrwerk", "Train, glass and running gear", "town", [c["size"] for c in CARS], axis="x", variants=2, tris=(200, 1400))
def dark(m, v):
    easy(m)
    m.reach, m.shade = .5, .6
    car = CARS[v]
    a, b = car["x0"], car["x1"]
    k = 0
    with m.part("band"):
        for s in (-1, 1):
            for x0, x1, kind in cuts(car):
                if kind == "door":
                    c = (x0 + x1) / 2
                    wall(m, s, x0, x0 + .035, .62, 2.62, MASK)        # rubber all round and between the leaves
                    wall(m, s, x1 - .035, x1, .62, 2.62, MASK)
                    wall(m, s, x0 + .035, x1 - .035, 2.585, 2.62, MASK)
                    wall(m, s, c - .012, c + .012, .62, 2.585, MASK)
                    for e in (-1, 1):
                        g = sorted((c + e * .10, c + e * .60))
                        wall(m, s, g[0], g[1], 1.05, 2.42, GLASS[1], "glass")
                    continue
                cab = v == 0 and x1 == b
                P = panes(x0, x1 - (1.75 if cab else 0))
                lo, hi = 1.52, 2.54
                wall(m, s, x0, x1, 1.42, lo, MASK)
                wall(m, s, x0, x1, hi, 2.62, MASK)
                x = x0
                for p, q in P:
                    wall(m, s, x, p, lo, hi, MASK)
                    wall(m, s, p, q, lo, hi, GLASS[(k * 7 + 1) % 4], "glass")
                    k += 1
                    x = q
                wall(m, s, x, x1, lo, hi, MASK)
    with m.part("under"):
        edges = [a] + [e for c in sorted(car["bogies"]) for e in (c - SPAN, c + SPAN)] + [b if v else 8.6]
        for i, (x0, x1) in enumerate(zip(edges, edges[1:])):
            y, z = (1.33, .24) if i % 2 == 0 else (HALF, .80)
            put(m, [(x0, y, z), (x1, y, z), (x1, -y, z), (x0, -y, z)], UNDER if i % 2 == 0 else (.02, .02, .02))
        for i, x in enumerate(edges[1:-1]):
            q = [(x, -1.36, .24), (x, 1.36, .24), (x, HALF, .80), (x, -HALF, .80)]
            put(m, q if i % 2 == 0 else q[::-1], (.025, .025, .025))
    for x in car["ends"]:
        s = 1 if x > 0 else -1
        with m.part(f"end{x}"):
            o = [(x, -y, z) for z, y, _ in LEVELS] + [(x, y, z) for z, y, _ in LEVELS[-2::-1]]
            for i in range(1, len(o) - 1):
                q = [o[0], o[i], o[i + 1]]
                put(m, q[::-1] if s > 0 else q, (.055, .057, .06))
    for x in car["bogies"]:
        bogie(m, x)
    if v == 0:
        nose_part(m, ("dark", "glass"))
        with m.part("plough"):
            o = [(8.0, -1.15), (9.0, -1.0), (9.45, -.45), (9.5, 0), (9.45, .45), (9.0, 1.0), (8.0, 1.15)]
            for (x, y), (x2, y2) in zip(o, o[1:]):
                put(m, [(x, y, .11), (x2, y2, .11), (x2, y2, .26), (x, y, .26)], UNDER)
    finish_box(m, car)


# ---- on the roof and between the cars ------------------------------------------------------------

GEAR = [[3.4, .58, 1.72], [5.0, .48, 1.56], [1.5, .44, 1.3]]


@model("czGear", "Zug, Dachgerät", "Train, roof equipment", "town", GEAR, axis="x", variants=3, tris=(20, 160))
def gear(m, v):
    """0 air conditioning with two fans, 1 long converter box with grilles, 2 small box."""
    easy(m)
    m.shade = .3
    X, Z, Y = GEAR[v]
    x, y, t, c = X / 2, Y / 2, (.62, .62, .66)[v], (.34, .22, .16)[v]
    with m.part("box"):
        o = [(-y, 0), (-y, Z * .5), (-y + c * .75, Z), (y - c * .75, Z), (y, Z * .5), (y, 0)]
        for i, ((p, z), (q, z2)) in enumerate(zip(o, o[1:])):
            k = lambda h: x - .22 * h / Z
            put(m, [(k(z), p, z), (-k(z), p, z), (-k(z2), q, z2), (k(z2), q, z2)][::-1], t * (.86, .93, 1, .93, .86)[i])
        for s in (-1, 1):
            k = lambda h: s * (x - .22 * h / Z)
            a = [[(k(z), p, z) for p, z in r] for r in (o[:2] + o[4:], o[1:5])]
            for q in a:
                put(m, q if s < 0 else q[::-1], t * .84)
    with m.part("grilles"):
        n = (2, 4, 1)[v]
        for s in (-1, 1):
            for i in range(n):
                w = (X - .7) / n
                u0, u1 = -X / 2 + .35 + i * w + .06, -X / 2 + .35 + (i + 1) * w - .06
                q = [(u0, s * (y + .004), Z * .24), (u1, s * (y + .004), Z * .24), (u1, s * (y + .004), Z * .46), (u0, s * (y + .004), Z * .46)]
                put(m, q if s < 0 else q[::-1], .10)
        if v == 0:
            for u in (-.8, .8):
                o = [(u + math.cos(TAU * i / 10) * .40, math.sin(TAU * i / 10) * .40, Z + .004) for i in range(10)]
                for i in range(0, 10, 2):
                    put(m, [(u, 0, Z + .004), o[i], o[i + 1], o[(i + 2) % 10]], .09)


@model("czBellows", "Zug, Faltenbalg", "Train, gangway bellows", "town", [.9, 3.0, 2.56], axis="x", variants=1, tris=(40, 260))
def bellows(m, v):
    easy(m)
    m.shade = .2
    o = [(1.16, 0), (1.28, .12), (1.28, 2.25), (1.12, 2.72), (.7, 3.0)]
    o = [(-y, z) for y, z in o] + [(y, z) for y, z in o[::-1]]
    n = 10
    with m.part("folds"):
        rings = [[(-.45 + .9 * i / n, y * (1 if i % 2 else .955), 1.5 + (z - 1.5) * (1 if i % 2 else .97)) for y, z in o] for i in range(n + 1)]
        for i, (r, q) in enumerate(zip(rings, rings[1:])):
            for j in range(len(o)):
                k = (j + 1) % len(o)
                put(m, [r[j], q[j], q[k], r[k]][::-1], .050 if i % 2 else .028)


@model("czPanto", "Zug, Stromabnehmer", "Train, pantograph", "town", [2.5, 1.80, 1.90], axis="x", variants=1, tris=(60, 420))
def panto(m, v):
    """Raised: stands on the roof, the strips touch the wire 1.8 m above its feet."""
    easy(m)
    m.shade = 0
    steel, red, coal = (.20, .205, .21), (.30, .075, .05), (.05, .05, .055)
    with m.part("frame"):
        for x in (-.75, .55):
            for y in (-.5, .5):
                tube(m, (x, y, 0), (x, y, .26), .075, red, 6, .055)
        for y in (-.5, .5):
            brick(m, -.85, .65, y - .035, y + .035, .26, .33, steel)
        for x in (-.75, .0, .55):
            brick(m, x - .035, x + .035, -.465, .465, .265, .325, steel, "lrtb")
    knee, foot, top = (-1.22, 0, .98), (.48, 0, .36), (.20, 0, 1.68)
    with m.part("arms"):
        tube(m, foot, knee, .055, steel, 6, .045, True)
        tube(m, (.05, -.16, .33), (-1.16, -.05, .88), .018, steel, 4)
        for s in (-1, 1):
            tube(m, (knee[0], s * .05, knee[2]), (top[0], s * .30, top[2]), .030, steel, 5, .022, True)
        tube(m, (knee[0], -.10, knee[2]), (knee[0], .10, knee[2]), .06, steel, 6, ends=True)
        tube(m, (top[0], -.52, top[2]), (top[0], .52, top[2]), .022, steel, 5, ends=True)
        tube(m, (-.62, .22, .30), (-.2, .05, .52), .07, (.28, .28, .28), 6, .06, True)
    with m.part("head"):
        for x in (top[0] - .17, top[0] + .17):
            brick(m, x - .025, x + .025, -.58, .58, 1.755, 1.80, coal)
            for s in (-1, 1):
                tube(m, (x, s * .58, 1.775), (x, s * .82, 1.72), .020, steel, 4)
                tube(m, (x, s * .82, 1.72), (x, s * .945, 1.56), .020, steel, 4, ends=True)
        for s in (-1, 1):
            tube(m, (top[0] - .17, s * .50, 1.76), (top[0] + .17, s * .50, 1.76), .018, steel, 4)
            tube(m, (top[0], s * .50, 1.68), (top[0], s * .50, 1.76), .022, steel, 4)
    with m.part("crumb"):                    # the box reaches 1.25 m to both sides of the middle
        for x in (-1.25, 1.24):
            put(m, [(x, -.005, .0), (x + .01, -.005, .0), (x, .005, .0)], steel)


# ---- overhead line -------------------------------------------------------------------------------

ZINC = (.27, .285, .29)


@model("czTruss", "Gitterträger", "Lattice girder", "town", [3.0, .56, .42], axis="x", variants=1, tris=(40, 130))
def truss(m, v):
    """One field: four angles and a zigzag on all sides. Seen from everywhere."""
    easy(m)
    m.shade = 0
    Z, Y, c = .56, .21, .065
    with m.part("chords"):
        for s in (-1, 1):
            for z in (0, Z - c):
                lo, hi = sorted((s * Y, s * (Y - c)))
                brick(m, -1.5, 1.5, lo, hi, z, z + c, ZINC, "nptb")
    with m.part("bars"):
        t = .024
        for s in (-1, 1):
            for x0, x1, z0, z1 in ((-1.476, -.75, c, Z - c), (-.75, 0, Z - c, c), (0, .75, c, Z - c), (.75, 1.476, Z - c, c)):
                y = s * (Y - .01)
                q = [(x0 - t, y, z0), (x0 + t, y, z0), (x1 + t, y, z1), (x1 - t, y, z1)]
                put(m, q, ZINC)
                put(m, [(x, yy - s * .004, z) for x, yy, z in q[::-1]], ZINC)
        for x0, x1, e in ((-1.5, 0, 1), (0, 1.5, -1)):
            q = [(x0 - t + .03, -e * (Y - .05), Z - .01), (x0 + t + .03, -e * (Y - .05), Z - .01), (x1 + t - .03, e * (Y - .05), Z - .01), (x1 - t - .03, e * (Y - .05), Z - .01)]
            put(m, q, ZINC)
            put(m, [(x, yy, z - .004) for x, yy, z in q[::-1]], ZINC)


@model("czMast", "Stahlmast", "Steel mast", "town", [.62, 8.4, .62], axis="y", variants=1, collider="box", tris=(30, 90))
def mast(m, v):
    """Rolled section on a concrete foot."""
    easy(m)
    m.shade = 0
    with m.part("foot"):
        brick(m, -.31, .31, -.31, .31, 0, .34, (.42, .41, .385), "lrnpt")
    with m.part("mast"):
        H, w, f = 8.4, .15, .018
        for s in (-1, 1):
            lo, hi = sorted((s * w, s * (w - f)))
            brick(m, -w, w, lo, hi, .34, H, ZINC, "lrnpt")
        brick(m, -.009, .009, -w + f, w - f, .34, H, tuple(c * .8 for c in ZINC), "lrt")


@model("czHanger", "Aufhängung des Fahrdrahts", "Support of the contact wire", "town", [.44, 2.16, 1.30], axis="y", variants=1, tris=(30, 140))
def hanger(m, v):
    """From the contact wire (0) up to the girder (2.16). The wire runs 0.20 m beside the middle, towards -y."""
    easy(m)
    m.shade = 0
    dark_, white = (.17, .175, .18), (.33, .12, .08)
    w = -.45                                                 # where the wires are
    with m.part("rope"):
        tube(m, (0, w, 1.24), (0, w, 1.42), .018, dark_, 4)
        tube(m, (0, w, 1.42), (0, w, 1.80), .065, white, 6, ends=True)
        tube(m, (0, w, 1.80), (0, w, 2.10), .022, dark_, 4)
        brick(m, -.08, .08, w - .05, w + .05, 1.235, 1.27, dark_)
        brick(m, -.22, .22, w - .03, w + .03, 2.09, 2.16, dark_, "lrnpb")
    with m.part("drop"):
        tube(m, (0, .55, .28), (0, .55, 2.10), .038, dark_, 6, ends=True)
        tube(m, (0, .55, .42), (0, .20, .36), .055, white, 6, ends=True)
        tube(m, (0, .20, .36), (0, w, .012), .016, dark_, 4, ends=True)
        brick(m, -.22, .22, .51, .59, 2.09, 2.16, dark_, "lrnpb")
        brick(m, -.03, .03, w - .018, w + .018, .0, .05, dark_)
    with m.part("crumb"):
        for y in (-.65, .64):
            put(m, [(-.005, y, 2.15), (.005, y, 2.15), (0, y + .01, 2.16)], dark_)


@model("czDropper", "Hänger", "Dropper wire", "town", [.024, 1, .024], axis="y", variants=1, tris=(4, 12))
def dropper(m, v):
    easy(m)
    m.shade = 0
    with m.part("wire"):
        o = [(-.012, -.012), (.012, -.012), (0, .012)]
        for i in range(3):
            (x, y), (x2, y2) = o[i], o[(i + 1) % 3]
            put(m, [(x, y, 0), (x2, y2, 0), (x2, y2, 1), (x, y, 1)], (.06, .055, .05))

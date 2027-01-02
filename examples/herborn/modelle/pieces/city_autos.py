# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Parked cars without a brand: small car, hatchback, estate, van.

Four skins make a car: the body around its plan line, the deck (bonnet, shoulder), the house with its panes, the
roof. Lamps, panes, grille, door gaps and wheel arches are drawn into the skin and it is cut into triangles along
them, so nothing is stuck on. What takes the paint colour is `stPkwC`, all the rest `stPkwTeileC`. Front at -x."""

import math

from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from toolkit.finish import model
from toolkit.model import V

TAU = math.tau
GAP, RUBBER, PLASTIC, TRIM = (.022, .023, .025), (.013, .013, .014), (.028, .029, .031), (.014, .014, .016)
SEAM = (.20, .20, .20)            # a gap in the paint: the same colour, in the shade
GLASS, RED, RED2, SILVER = (.26, .28, .29), (.30, .006, .008), (.62, .030, .022), (.46, .47, .48)


def curve(pts):
    """Soft line through points (x, value), never beyond them."""
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    d = [(b - a) / (q - p) for a, b, p, q in zip(ys, ys[1:], xs, xs[1:])]
    m = [d[0]] + [0 if a * b <= 0 else 2 * a * b / (a + b) for a, b in zip(d, d[1:])] + [d[-1]]

    def f(x):
        if x <= xs[0]:
            return ys[0] + m[0] * (x - xs[0])
        if x >= xs[-1]:
            return ys[-1] + m[-1] * (x - xs[-1])
        i = next(k for k in range(len(xs) - 1) if x <= xs[k + 1])
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        return (1 + 2 * t) * (1 - t) ** 2 * ys[i] + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * ys[i + 1] + t * t * (t - 1) * h * m[i + 1]
    return f


def inside(p, ring):
    c = False
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]:
            c = not c
    return c


def apart(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy or 1)))
    return math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)


# All measures in metres. belt: height of the shoulder over x; roof: height of the roof over x; house: places around the
# windows from the middle of the windscreen to the middle of the rear window, foot (x, y) and head (x, y);
# panes: side panes, each (x at foot, x at head) of its front and rear edge; seams: gaps of the doors (x below, x above).
TYPES = [
    dict(name="small", L=3.98, W=1.74, H=1.50, axles=(-1.20, 1.30), r=.315, pf=3.5, pr=5.2,
         belt=[(-1.99, .800), (-1.86, .865), (-1.5, .950), (-1.05, 1.005), (-.4, 1.005), (.7, 1.030), (1.4, 1.060), (1.99, 1.070)],
         roof=[(-.36, 1.405), (.1, 1.485), (.5, 1.50), (1.0, 1.490), (1.78, 1.420)],
         house=[((-1.06, 0), (-.34, 0)), ((-1.00, .42), (-.31, .31)), ((-.85, .70), (-.22, .50)), ((-.70, .790), (-.10, .560)), ((.25, .812), (.28, .592)), ((1.05, .800), (1.00, .568)), ((1.56, .755), (1.48, .512)), ((1.80, .63), (1.68, .425)), ((1.885, .34), (1.745, .22)), ((1.90, 0), (1.755, 0))],
         panes=[((-.60, -.06), (.20, .23)), ((.27, .30), (1.42, 1.27))], seams=[(-.74, -.64), (.26, .24), (.98, 1.30)], wheel=5),
    dict(name="hatch", L=4.30, W=1.80, H=1.47, axles=(-1.29, 1.35), r=.325, pf=3.7, pr=5.4,
         belt=[(-2.15, .790), (-2.0, .855), (-1.6, .935), (-1.1, .985), (-.4, .990), (.7, 1.010), (1.5, 1.040), (2.15, 1.050)],
         roof=[(-.30, 1.375), (.15, 1.455), (.55, 1.47), (1.1, 1.458), (1.92, 1.385)],
         house=[((-1.13, 0), (-.28, 0)), ((-1.07, .44), (-.25, .32)), ((-.91, .73), (-.16, .515)), ((-.75, .815), (-.03, .575)), ((.28, .840), (.32, .607)), ((1.15, .828), (1.08, .583)), ((1.70, .785), (1.60, .527)), ((1.95, .66), (1.81, .445)), ((2.045, .36), (1.885, .23)), ((2.06, 0), (1.895, 0))],
         panes=[((-.64, .02), (.24, .28)), ((.31, .35), (1.53, 1.35))], seams=[(-.80, -.69), (.30, .28), (1.02, 1.37)], wheel=10),
    dict(name="estate", L=4.70, W=1.83, H=1.48, axles=(-1.44, 1.37), r=.332, pf=3.7, pr=5.4,
         belt=[(-2.35, .785), (-2.18, .850), (-1.7, .930), (-1.2, .980), (-.5, .985), (.7, 1.000), (1.7, 1.025), (2.35, 1.035)],
         roof=[(-.38, 1.385), (.05, 1.465), (.5, 1.48), (1.3, 1.47), (2.14, 1.41)],
         house=[((-1.23, 0), (-.37, 0)), ((-1.17, .44), (-.34, .32)), ((-1.00, .745), (-.25, .525)), ((-.84, .830), (-.12, .585)), ((.20, .855), (.24, .618)), ((1.20, .846), (1.14, .605)), ((1.95, .800), (1.84, .553)), ((2.16, .67), (2.03, .455)), ((2.245, .36), (2.105, .24)), ((2.26, 0), (2.115, 0))],
         panes=[((-.73, -.07), (.16, .20)), ((.23, .27), (1.05, 1.00)), ((1.13, 1.08), (1.99, 1.80))], seams=[(-.90, -.79), (.22, .20), (1.02, 1.09)], wheel=5),
    dict(name="van", L=5.00, W=1.94, H=1.97, axles=(-1.55, 1.52), r=.338, pf=3.5, pr=6.5,
         belt=[(-2.5, .95), (-2.36, 1.01), (-2.05, 1.085), (-1.65, 1.125), (-1.0, 1.130), (.7, 1.13), (2.5, 1.13)],
         roof=[(-.98, 1.86), (-.5, 1.945), (.1, 1.97), (1.5, 1.97), (2.38, 1.935)],
         house=[((-1.80, 0), (-.97, 0)), ((-1.75, .47), (-.94, .41)), ((-1.62, .79), (-.85, .69)), ((-1.47, .885), (-.72, .765)), ((-.3, .905), (-.25, .805)), ((1.0, .905), (1.0, .810)), ((2.17, .890), (2.13, .795)), ((2.39, .77), (2.33, .69)), ((2.44, .42), (2.375, .37)), ((2.445, 0), (2.38, 0))],
         panes=[((-1.38, -.70), (-.34, -.32))], seams=[(-1.16, -1.44), (-.27, -.27), (.98, .98)], wheel=8),
]


class Car:
    def __init__(self, k):
        self.__dict__.update(k)
        self.van = self.name == "van"
        if self.name != "van":
            k = 1.0
            self.house = [((a, b * k), (c, d * k)) for (a, b), (c, d) in self.house]
        self.hw, self.R = self.W / 2, self.r + .042
        self.beltline, self.roofline = curve(self.belt), curve(self.roof)
        X = self.L / 2
        self.low = curve([(-X, .205), (-X + .35, .180), (self.axles[0] + self.R + .1, .160), (self.axles[1] - self.R - .1, .170), (X - .35, .205), (X, .235)])
        self.cf, self.cr = (X + self.axles[0]) - self.R - .04, (X - self.axles[1]) - self.R - .04
        self.x1, self.x2 = -X + self.cf, X - self.cr
        # side: a foot that stands in, a waist, and the sharp line below the handles (see S)
        self.Sp = curve([(0, .075), (.09, .046), (.20, .026), (.40, .010), (.60, .007), (.78, .006), (.90, .014), (1, .036)])
        if self.van:
            self.Fp = curve([(0, .08), (.12, .02), (.30, 0), (.52, .010), (.72, .040), (.90, .10), (1, .17)])
            self.Rp = curve([(0, .05), (.08, .01), (.22, 0), (.34, .002), (.39, .030), (1, .034)])
        else:
            self.Fp = curve([(0, .10), (.10, .035), (.26, .004), (.48, 0), (.66, .012), (.82, .038), (.93, .075), (1, .125)])
            self.Rp = curve([(0, .10), (.09, .035), (.20, .004), (.40, 0), (.455, .006), (.50, .030), (.66, .022), (.86, .026), (1, .050)])
        self.body, self.parts = [], []
        self.measure()
        self.edgeline = self.line()
        self.rails()
        self.skin()
        self.deck()
        self.cabin()
        self.top()
        if self.name == "estate":
            self.rails_on_top()
        self.wheels()
        self.small()

    # -- faces; every face also on the other side of the car --

    def put(self, to, pts, normals, tone=1.0, strip="paint", both=True):
        keep = [i for i in range(len(pts)) if (V(pts[i]) - V(pts[i - 1])).length > 1.5e-3]
        if len(keep) < 3:
            return
        pts, normals = [V(pts[i]) for i in keep], [V(normals[i]).normalized() for i in keep]
        if isinstance(tone, list):
            tone = [tone[i] for i in keep]
        if (pts[1] - pts[0]).cross(pts[2] - pts[0]).length < 2e-6 and len(pts) == 3:
            return
        n = sum(((pts[i] - pts[0]).cross(pts[i + 1] - pts[0]) for i in range(1, len(pts) - 1)), V())
        if n.dot(sum(normals, V())) < 0:
            pts, normals = pts[::-1], normals[::-1]
            tone = tone[::-1] if isinstance(tone, list) else tone
        if strip == "paint" and isinstance(tone, tuple) and max(tone) < .035:
            strip = "matt"
        to.append((pts, normals, tone, strip))
        if both:
            f = lambda q: V((q.x, -q.y, q.z))
            to.append(([f(p) for p in pts][::-1], [f(p) for p in normals][::-1], tone[::-1] if isinstance(tone, list) else tone, strip))

    def flat(self, to, pts, n, tone=1.0, strip="paint", both=True):
        self.put(to, pts, [n] * len(pts), tone, strip, both)

    # -- the body: u runs around half the car (0 front middle, 1 to 2 side, 3 rear middle), t from the sill to the shoulder --

    def plan(self, u):
        side = lambda x: self.hw * (1 - .040 * abs(x / (self.L / 2)) ** 2.6)
        if u < 1:
            a, Y = u * math.pi / 2, side(self.x1)
            return self.x1 - self.cf * math.cos(a) ** (2 / self.pf), Y * math.sin(a) ** (2 / self.pf)
        if u > 2:
            a, Y = (3 - u) * math.pi / 2, side(self.x2)
            return self.x2 + self.cr * max(0, math.cos(a)) ** (2 / self.pr), Y * max(0, math.sin(a)) ** (2 / self.pr)
        x = self.x1 + (self.x2 - self.x1) * (u - 1)
        return x, side(x)

    def u(self, x):
        if self.x1 <= x <= self.x2:
            return 1 + (x - self.x1) / (self.x2 - self.x1)
        lo, hi = (0, 1) if x < self.x1 else (2, 3)
        for _ in range(30):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if self.plan(mid)[0] < x else (lo, mid)
        return lo

    def uy(self, y, rear=False):
        """The place on the nose or the tail that lies y beside the middle."""
        lo, hi = (0, 1)
        for _ in range(30):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if self.plan(3 - mid if rear else mid)[1] < y else (lo, mid)
        return 3 - lo if rear else lo

    def tz(self, x, z):
        return (z - self.low(x)) / (self.beltline(x) - self.low(x))

    def S(self, u, t):
        h = 1e-3
        (x0, y0), (x1, y1), (x, y) = self.plan(max(0, u - h)), self.plan(min(3, u + h)), self.plan(u)
        nx, ny = -(y1 - y0), x1 - x0
        q = math.hypot(nx, ny)
        nx, ny = (nx / q, ny / q) if 0 < u < 3 else ((-1 if u <= 0 else 1), 0)
        ins = ny * ny * self.Sp(t) + nx * nx * (self.Fp if nx < 0 else self.Rp)(t)
        z = self.low(x) + t * (self.beltline(x) - self.low(x))
        for ax in self.axles:               # the metal comes out a little around the wheels
            d = math.hypot(x - ax, z - self.r)
            ins -= .013 * max(0, 1 - max(0, d - self.R) / .15) ** 1.5 * ny * ny
        ins -= (.011 if not self.van else .007) * max(0, 1 - abs(t - .775) / .11) * ny * ny
        return V((x - nx * ins, y - ny * ins, z))

    def N(self, u, t):
        h, mid = 4e-3, u < .05 or u > 2.95
        u = max(.05, min(2.95, u)) if mid else u
        c = self.S(min(3, u + h), t) - self.S(max(0, u - h), t)
        d = self.S(u, min(1, t + h)) - self.S(u, max(0, t - h))
        n = d.cross(c).normalized()
        return V((n.x, 0, n.z)).normalized() if mid else n

    def measure(self):
        """Length along the plan line, so that the flat drawing of the skin has true measures."""
        self.us, self.ls = [i / 100 for i in range(301)], [0.0]
        for a, b in zip(self.us, self.us[1:]):
            p, q = self.plan(a), self.plan(b)
            self.ls.append(self.ls[-1] + math.hypot(p[0] - q[0], p[1] - q[1]))

    def l(self, u):
        i = min(299, max(0, int(u * 100)))
        return self.ls[i] + (self.ls[i + 1] - self.ls[i]) * (u * 100 - i)

    def back(self, l):
        lo, hi = 0, 300
        while hi - lo > 1:
            mid = (lo + hi) // 2
            lo, hi = (mid, hi) if self.ls[mid] <= l else (lo, mid)
        return (lo + (l - self.ls[lo]) / (self.ls[hi] - self.ls[lo])) / 100

    TALL = .78

    def cut(self, rim, lines, inner, at, kind):
        """Triangles of a drawing. rim: (place, point, normal or None); lines: open or closed rows of places; inner: free
        places; at: place -> (point, normal); kind: place -> (list, tone, strip) or None for a hole."""
        pts, edges = [Vector(r[0]) for r in rim], [(i, (i + 1) % len(rim)) for i in range(len(rim))]
        segs = []
        for row, closed in lines:
            n = len(pts)
            pts += [Vector(p) for p in row]
            edges += [(n + i, n + i + 1) for i in range(len(row) - 1)] + ([(n + len(row) - 1, n)] if closed else [])
            segs += list(zip(row, row[1:] + row[:1] if closed else row[1:]))
        ring = [r[0] for r in rim]
        border = list(zip(ring, ring[1:] + ring[:1]))
        for p in inner:
            if inside(p, ring) and kind(p) and all(apart(p, a, b) > .045 for a, b in segs) and all(apart(p, a, b) > .03 for a, b in border):
                pts.append(Vector(p))
        co, _, faces, orig, _, _ = delaunay_2d_cdt(pts, edges, [], 0, 1e-5)
        made = []
        for c, o in zip(co, orig):
            k = next((i for i in o if i < len(rim)), None)
            p, n = at((c.x, c.y))
            if k is not None:
                p, n = rim[k][1], rim[k][2] or n
            made.append((p, n))
        for f in faces:
            mid = tuple(sum(co[i][k] for i in f) / 3 for k in (0, 1))
            if not inside(mid, ring):
                continue
            what = kind(mid)
            if what:
                to, tone, strip = what
                self.put(to, [made[i][0] for i in f], [made[i][1] for i in f], tone([made[i][0] for i in f]) if callable(tone) else tone, strip)

    def line(self):
        return [(p.x, p.y, p.z) for p in (self.S(i / 40 * 2.2, 1) for i in range(41))]

    def rails(self):
        """The line between body and deck: places that both share, with one normal for both."""
        self.cols = [1 + i * 1.07 / 10 for i in range(11)]       # the same columns as the sharp line below it: even, calm triangles
        self.railu = [0, .24, .46, .66, .85] + self.cols + [2.18, 2.38, 2.62, 3]
        self.rail = [(self.S(u, 1), (self.N(u, 1) + V((0, 0, .55))).normalized()) for u in self.railu]

    # -- drawings on the body --

    def soft(self, pts, step=.20):
        """More places on long edges, so that they follow the round skin."""
        out = []
        for a, b in zip(pts, pts[1:] + pts[:1]):
            n = max(1, math.ceil(math.hypot(a[0] - b[0], a[1] - b[1]) / step))
            out += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
        return out

    def skin(self):
        P, B, T = self.parts, self.body, self.TALL
        q = lambda u, t: (self.l(u), t * T)
        arches, feet = [], []
        n = 17
        for ax in self.axles:
            zs = []
            for s in (-1, 1):                # where the circle meets the lower edge
                lo, hi = 0, math.pi / 2
                for _ in range(30):
                    a = (lo + hi) / 2
                    x, z = ax + s * self.R * math.cos(a), self.r + self.R * math.sin(a) * 1.0
                    lo, hi = lo, hi
                    break
                zs.append(-math.asin(min(.99, (self.r - self.low(ax + s * self.R * .93)) / self.R)))
            a0, a1 = math.pi - zs[0], zs[1]
            arc = [(ax + self.R * math.cos(a0 + (a1 - a0) * i / n), self.r + self.R * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
            arches.append(arc)
        flat = [[q(self.u(x), 0 if i in (0, n) else self.tz(x, z)) for i, (x, z) in enumerate(arc)] for arc in arches]
        lower = [0, .28, .52, .76, 1]
        mid = [self.u((arches[0][-1][0] * (1 - k) + arches[1][0][0] * k)) for k in (.33, .67)]
        rim2 = [q(u, 0) for u in lower] + flat[0] + [q(u, 0) for u in mid] + flat[1] + [q(u, 0) for u in (2, 2.24, 2.48, 2.72, 3)] + [q(3, t) for t in (.20, .42, .51, .66, .82)]
        hole = lambda p: any(math.hypot(self.plan(self.back(p[0]))[0] - ax, self.low(self.plan(self.back(p[0]))[0]) + p[1] / T * (self.beltline(ax) - self.low(ax)) - self.r) < self.R - .004 for ax in self.axles)
        at = lambda p: (self.S(self.back(p[0]), max(0, min(1, p[1] / T))), self.N(self.back(p[0]), max(0, min(1, p[1] / T))))
        rim = []
        for p in rim2:
            a, n_ = at(p)
            rim.append((p, a, n_))
        for u, (p, n_) in list(zip(self.railu, self.rail))[::-1]:
            rim.append((q(u, 1), p, n_))
        for t in (.90, .66, .44, .24):
            a, n_ = at(q(0, t))
            rim.append((q(0, t), a, n_))
        rim = [r for i, r in enumerate(rim) if i == 0 or math.hypot(r[0][0] - rim[i - 1][0][0], r[0][1] - rim[i - 1][0][1]) > .004]
        self.arcs = [[self.S(self.back(p[0]), p[1] / T) for p in row] for row in flat]
        # what is drawn
        R = []                               # (ring, tone, strip), the first that fits counts

        def area(pts, tone, strip="paint", step=.22, edge=True):
            ring = self.soft(pts, step)
            R.append((ring, tone, strip))
            return ring
        lines = []
        van = self.van
        X = self.L / 2
        F = lambda y, z: q(self.uy(y), self.tz(-X + .12, z))
        K = lambda y, z: q(self.uy(y, True), self.tz(X - .10, z))
        U = lambda row: [q(u, t) for u, t in row]
        small_ = {"small": 0, "hatch": 1, "estate": 2}.get(self.name, 3)
        if van:
            lamp = U([(.52, .60), (.76, .64), (.95, .74), (.97, .90), (.80, .905), (.56, .80), (.47, .70)])
            tail = U([(2.13, .44), (2.36, .44), (2.36, .96), (2.13, .97)])
            grille, mouth, pocket = [(0, .58), (.42, .60), (.38, .74), (0, .755)], [(0, .12), (.46, .13), (.42, .30), (0, .31)], [(.60, .14), (.86, .16), (.86, .28), (.64, .31)]
        else:
            k, lo, hi, tip = ((.42, .70, .86, .99), (.38, .725, .855, 1.02), (.36, .72, .85, 1.02))[small_]
            lamp = U([(k, lo + .015), (.62, lo), (.84, lo + .035), (tip - .03, hi - .005), (tip, .915), (.82, .915), (.60, hi + .03), (k - .03, hi)])
            tail = U([[(2.12, .745), (2.34, .66), (2.54, .67), (2.54, .95), (2.32, .955), (2.10, .90)], [(2.04, .80), (2.24, .69), (2.58, .68), (2.66, .74), (2.64, .90), (2.34, .955), (2.03, .92)], [(2.05, .78), (2.26, .64), (2.56, .63), (2.66, .70), (2.64, .88), (2.34, .945), (2.04, .91)]][small_])
            grille = ([(0, .735), (k - .08, .745), (k - .10, .815), (0, .825)], [(0, .60), (.20, .605), (k - .06, .72), (k - .07, .825), (0, .84)], [(0, .575), (.22, .58), (k - .06, .69), (k - .07, .835), (0, .855)])[small_]
            mouth, pocket = ([(0, .13), (.46, .15), (.38, .44), (0, .46)], [(0, .13), (.48, .15), (.42, .31), (0, .325)], [(0, .13), (.50, .15), (.45, .30), (0, .315)])[small_], [(.58, .17), (.90, .21), (.94, .36), (.74, .34)]
        self.lamp, self.tail, self.pocket = lamp, tail, U(pocket)

        def wider(ring, k):
            """The same drawing a little larger: the joint around a lamp."""
            c = (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
            d = [math.hypot(p[0] - c[0], p[1] - c[1]) for p in ring]
            return [(c[0] + (p[0] - c[0]) * (1 + k / r), c[1] + (p[1] - c[1]) * (1 + k / r)) for p, r in zip(ring, d)]
        area(lamp, (.105, .115, .125), "glass", .5)
        area(wider(lamp, .011), GAP, "paint", .5)
        area(tail, RED, "paint", .5)
        area(wider(tail, .009), GAP, "paint", .5)
        area(U(grille), GAP, "paint", .4)
        area(U(mouth), GAP, "paint", .5)
        area(U(pocket), GAP, "paint", .5)
        area(U([(0, 0), (.50, 0), (.92, 0), (.90, .070), (.50, .085), (0, .09)]), PLASTIC, "paint", .4)
        # a dark foot along the whole car
        sill = self.axles[0] + self.R + .03, self.axles[1] - self.R - .03
        e0, e1 = arches[0][-1][0] + .002, arches[1][0][0] - .002
        area([q(self.u(e0), 0), q(self.u(e1), 0), q(self.u(sill[1]), .085), q(self.u(sill[0]), .085)], PLASTIC, "paint", .9)
        area(U([(3, 0), (2.48, 0), (2.10, 0), (2.10, .085), (2.46, .15), (2.60, .215), (3, .215)]), PLASTIC, "paint", .4)
        # gaps between the doors and around the tailgate
        w = .0032

        def gap(row):
            a, b = [], []
            for i, p in enumerate(row):
                d = Vector(row[min(len(row) - 1, i + 1)]) - Vector(row[max(0, i - 1)])
                d = Vector((-d.y, d.x)).normalized() * w
                a.append((p[0] + d.x, p[1] + d.y))
                b.append((p[0] - d.x, p[1] - d.y))
            R.append((a + b[::-1], SEAM, "paint"))
        axr = self.axles[1]
        for i, (xb, xt) in enumerate(self.seams):
            if i == 2 and not van:           # the rear door bends around the wheel
                zz = self.r + math.sqrt(max(0, (self.R + .03) ** 2 - (xb - axr) ** 2)) if abs(xb - axr) < self.R + .03 else .3
                row = [(xb, self.tz(xb, zz)), (xb + (xt - xb) * .55, .74), (xt, .985)]
            else:
                row = [(xb, .095), (xb + (xt - xb) * .10, .42), (xb + (xt - xb) * .5, .74), (xt, .985)]
            gap([q(self.u(x), t) for x, t in row])
        front, rear = self.axles[0] - self.R * .95, self.axles[1] + self.R * .95
        if van:
            gap(U([(2.36, .40), (2.70, .395), (2.995, .395)]))
        else:                                # tailgate, then the joints of both bumpers between wheel and lamp
            gap(U([(2.56, .655), (2.58, .56), (2.64, .530), (3, .530)]))
            gap(U([(.965, lo + .075), (.985, .62), (self.u(front), self.tz(front, self.r + .10))]))
            gap(U([(2.13, .72), (2.10, .60), (self.u(rear), self.tz(rear, self.r + .10))]))
        lines = [(r, True) for r, _, _ in R]
        # the sharp line along the side and the edge of the swelling around the wheels: no triangle lies across them
        for t in (.748, .802):
            lines.append(([q(u, t) for u in self.cols], False))
        # free places that carry the curves
        cols = [.16, .38, .60, .80, .96] + [self.u(x) for x in (self.axles[0] - self.R - .05, self.axles[0] - .18, self.axles[0] + .18, self.axles[0] + self.R + .06, -.2, .3, .75, self.axles[1] - self.R - .06, self.axles[1] - .18, self.axles[1] + .18, self.axles[1] + self.R + .05)] + [2.08, 2.24, 2.42, 2.62, 2.84]
        side, nose, back = [.20, .48], [.48, .66, .92], [.20, .51, .66, .88]
        inner = [q(u, t) for u in cols for t in (side if 1 < u < 2 else nose if u < 1 else back) if not (1 < u < 2 and t == .48) or u in cols[6:12:2]]
        for ax in self.axles:                # the swelling around the wheel
            for i in range(5):
                a = math.radians(16 + i * 148 / 4)
                x, z = ax + (self.R + .075) * math.cos(a), self.r + (self.R + .075) * math.sin(a)
                inner.append(q(self.u(x), self.tz(x, z)))

        def kind(p):
            if hole(p):
                return None
            for ring, tone, strip in R:
                if inside(p, ring):
                    return (B if tone is SEAM else P), tone, strip
            return B, 1.0, "paint"
        self.cut(rim, lines, inner, at, kind)
        self.at, self.q = at, q
        for arc, ax in zip(self.arcs, self.axles):   # the edge turned in, then the dark of the wheel house
            hub = V((ax, 0, self.r))
            for a, b in zip(arc, arc[1:]):
                n = [V((hub.x - p.x, 0, hub.z - p.z)) for p in (a, b)]
                y = self.hw - .26
                self.put(P, [a, b, V((b.x, y, b.z)), V((a.x, y, a.z))], [n[0], n[1], n[1], n[0]], [(.016,) * 3, (.016,) * 3, (.004,) * 3, (.004,) * 3], "matt")
            k, b = self.R + .03, self.hw - .26
            self.flat(P, [V((ax - k, b, .17)), V((ax + k, b, .17)), V((ax + k, b, self.r + k)), V((ax - k, b, self.r + k))], (0, 1, 0), (.004,) * 3)

    # -- bonnet and shoulder --

    def hood(self, x, y):
        """Height of the deck: the shoulder line, and a soft dome that ends at the rail on all sides."""
        y = abs(y)
        c = self.house[0][0][0]
        k, d0 = 1.0, 0.0
        for a, b in zip(self.edgeline, self.edgeline[1:]):        # the ray from the foot of the windscreen through the place
            d = (b[0] - a[0]) * y - (b[1] - a[1]) * (x - c)
            if abs(d) < 1e-9:
                continue
            q = ((b[0] - a[0]) * a[1] + (b[1] - a[1]) * (c - a[0])) / d
            px, py = c + (x - c) * q, y * q
            if q > 0 and min(a[1], b[1]) - 1e-6 <= py <= max(a[1], b[1]) + 1e-6 and min(a[0], b[0]) - 1e-6 <= px <= max(a[0], b[0]) + 1e-6:
                k = 1 / q
                d0 = (a[2] + b[2]) / 2 - self.beltline(px)
                break
        else:
            k = 0 if math.hypot(x - c, y) < .01 else 1
        return self.beltline(x) + .050 * (1 - min(1, k) ** 2.6) * max(0, min(1, 1 - (x - c) / .7)) + d0 * min(1, k) ** 5

    def deck(self):
        # columns of the house: its foot belongs to the deck, its head to the roof
        k = self.house
        self.hs = [0, .5, 1, 1.6, 2, 2.5, 3, 3.5, 4, *((4.6, 5.3) if self.name == "hatch" else (5,)), 6, 6.5, 7, 8, 9] if not self.van else [0, .5, 1, 1.6, 2, 2.5, 3, 4, 5, 6, 6.5, 7, 8, 9]
        ends = lambda a, b: V((2 * a[0] - b[0], -b[1] if a[1] == 0 else 2 * a[1] - b[1], 0))

        def spline(pts):
            P = [V((p[0], p[1], 0)) for p in pts]
            P = [V((P[1].x, -P[1].y, 0))] + P + [V((P[-2].x, -P[-2].y, 0))]

            def f(s):
                i = min(len(pts) - 2, max(0, int(s)))
                t = s - i
                a, b, c, d = P[i:i + 4]
                return (b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5
            return f
        foot, head = spline([a for a, _ in k]), spline([b for _, b in k])
        self.wide = max(b[1] for _, b in k)
        self.up = lambda x, y: self.roofline(x) - (.032 if not self.van else .045) * (abs(y) / self.wide) ** 2.4
        self.foot = lambda s: V((foot(s).x, max(0, foot(s).y), self.hood(foot(s).x, foot(s).y) + .004))
        self.head = lambda s: V((head(s).x, max(0, head(s).y), self.up(head(s).x, head(s).y)))

        nose, cowl = self.rail[0][0].x, self.foot(0).x

        def normal(x, y):
            g, h = self.hood, .03
            x = min(x, cowl - .05) if y < .5 else x
            return V((-(g(x + h, y) - g(x - h, y)) / 2 / h, -(g(x, y + h) - g(x, y - h)) / 2 / h, 1)).normalized()
        rim = [((p.x, p.y), p, n) for p, n in self.rail]
        rim += [((p.x, p.y), p, None) for p in (self.foot(s) for s in self.hs[::-1])]
        rim += [((x, 0), V((x, 0, self.hood(x, 0))), None) for x in (cowl + (nose - cowl) * .45, cowl + (nose - cowl) * .85)]
        inner = []
        for f in (.12, .36, .62, .86):
            x = nose + (cowl - nose) * f
            w = self.S(self.u(x), 1).y
            inner += [(x + (.06 * f if y > .5 else 0), w * y) for y in (.50, .80)]
        # the gap beside the bonnet
        row = []
        for u in [u for u in self.railu if .4 < u < self.u(self.house[3][0][0] + .1)]:
            p = self.S(u, 1)
            n = self.N(u, 1)
            row.append((p.x - n.x * .030, p.y - n.y * .030))
        R = []
        if not self.van:
            a = [(x + .0035, y - .0035) for x, y in row]
            R = [(row + a[::-1], SEAM, "paint")]
        end = self.foot(4).x

        def at(p):
            return V((p[0], p[1], self.hood(*p))), (normal(*p) if p[0] < end else V((0, .25, 1)).normalized())

        def kind(p):
            for ring, tone, strip in R:
                if inside(p, ring):
                    return self.body, tone, strip
            return self.body, 1.0, "paint"
        self.cut(rim, [(r, True) for r, _, _ in R], inner, at, kind)

    # -- the house: panes, posts --

    def cabin(self):
        high = .46 if not self.van else .80
        out = .020 if not self.van else .028
        top = self.hs[-1]

        def side(s):
            a, b = self.foot(max(0, s - .02)).lerp(self.head(max(0, s - .02)), .5), self.foot(min(top, s + .02)).lerp(self.head(min(top, s + .02)), .5)
            d = b - a
            n = V((-d.y, d.x, 0)).normalized()
            return n if 0 < s < top else V((-1 if s <= 0 else 1, 0, 0))

        def G(s, h):
            return self.foot(s).lerp(self.head(s), h) + side(s) * (out * 4 * h * (1 - h))

        def N(s, h):
            e = .03
            a = G(min(top, s + e), h) - G(max(0, s - e), h)
            b = G(s, min(1, h + e)) - G(s, max(0, h - e))
            n = b.cross(a).normalized()
            return n if 0 < s < top else V((n.x, 0, n.z)).normalized()
        self.G, self.NG = G, N
        ss = [i * top / 180 for i in range(181)]
        ls = [0.0]
        for a, b in zip(ss, ss[1:]):
            ls.append(ls[-1] + (G(a, .45) - G(b, .45)).length)

        def l(s):
            i = min(179, int(s / top * 180))
            return ls[i] + (ls[i + 1] - ls[i]) * (s / top * 180 - i)

        def back(v):
            i = next((k for k in range(180) if ls[k + 1] >= v), 179)
            return (i + (v - ls[i]) / (ls[i + 1] - ls[i])) * top / 180
        q = lambda s, h: (l(s), h * high)
        at = lambda p: (G(back(p[0]), max(0, min(1, p[1] / high))), N(back(p[0]), max(0, min(1, p[1] / high))))

        def sx(x, h):
            lo, hi = 2.2, 6.6
            for _ in range(28):
                m = (lo + hi) / 2
                lo, hi = (m, hi) if G(m, h).x < x else (lo, m)
            return lo
        self.headn = [((N(s, 1)) + V((0, 0, .9))).normalized() for s in self.hs]
        rim = [(q(s, 0), self.foot(s), None) for s in self.hs] + [(q(s, 1), self.head(s), n) for s, n in list(zip(self.hs, self.headn))[::-1]]
        R = []
        # windscreen, rear window: glass in a dark frame
        a = 2.30 if not self.van else 2.25
        R.append((self.soft([q(0, .055), q(a - .10, .055), q(a, .12), q(a - .03, .90), q(a - .25, .945), q(0, .945)], .5), GLASS, "glass"))
        R.append((self.soft([q(0, 0), q(a + .06, 0), q(a + .04, .955), q(0, .965)], .5), TRIM, "paint"))
        b0, b1, lo, hi = {"small": (6.85, 6.9, .10, .87), "hatch": (6.85, 6.95, .10, .86), "estate": (6.85, 6.95, .09, .88), "van": (7.15, 7.2, .12, .74)}[self.name]
        R.append((self.soft([q(top, lo), q(b0 + .12, lo), q(b0, lo + .07), q(b1, hi - .07), q(b1 + .12, hi), q(top, hi)], .5), GLASS, "glass"))
        # side: one dark field from the front post to the rear one, the panes inside it
        panes = []
        for (f0, f1), (r0, r1) in self.panes:
            lo, hi = .075, .915
            x = lambda a, b, h: a + (b - a) * h
            first, last = (f0, f1) == self.panes[0][0], (r0, r1) == self.panes[-1][1]
            ring = [(x(f0, f1, lo), lo), (x(r0, r1, lo) - (.10 if last else 0), lo)] + ([(x(r0, r1, lo + .07) - .015, lo + .07), (x(r0, r1, lo + .20), lo + .20)] if last else []) + ([(x(r0, r1, hi - .26), hi - .26), (x(r0, r1, hi - .08) - .03, hi - .08), (x(r0, r1, hi) - .12, hi)] if last else [(x(r0, r1, hi), hi)]) + ([(x(f0, f1, hi) + .05, hi), (x(f0, f1, hi - .10), hi - .10)] if first else [(x(f0, f1, hi), hi)])
            panes.append([q(sx(c, h), h) for c, h in ring])
        for ring in panes:
            R.append((self.soft(ring, .5), GLASS, "glass"))
        (f0, f1), (r0, r1) = self.panes[0][0], self.panes[-1][1]
        g = .030
        x = lambda a, b, h: a + (b - a) * h
        field = [(x(f0, f1, .03) - g - .02, .030), (x(r0, r1, .03) - .07, .030), (x(r0, r1, .11) + .01, .11), (x(r0, r1, .25) + g, .25), (x(r0, r1, .70) + g, .70), (x(r0, r1, .88) + .005, .88), (x(r0, r1, .96) - .10, .960), (x(f0, f1, .96) + .03, .960), (x(f0, f1, .85) - g, .85)]
        if self.name in ("hatch", "estate"):
            R.append((self.soft([q(sx(c, h), h) for c, h in ((x(f0, f1, .03) - g - .02, .012), (x(r0, r1, .03) - .04, .012), (x(r0, r1, .03) - .07, .038), (x(f0, f1, .03) - g, .038))], .9), (.50, .51, .52), "paint"))
        R.append((self.soft([q(sx(c, h), h) for c, h in field], .6), TRIM, "paint"))
        inner = [q(s, h) for s in (2.55, 6.3, 6.65, 6.9) for h in (.33, .66)] + [q(s, .5) for s in (.7, 1.4, 1.9, 8.0)] + ([q(s, h) for s in (4, 5, 6) for h in (.3, .7)] if self.van else [])

        def kind(p):
            for ring, tone, strip in R:
                if inside(p, ring):
                    if strip == "glass":      # a pane is darker below: seats and doors behind it
                        return self.parts, GLASS, "glass"
                    return self.parts, tone, strip
            return self.body, 1.0, "paint"
        self.cut(rim, [(r, True) for r, _, _ in R], inner, at, kind)

    def top(self):
        up, h = self.up, .02

        def normal(x, y):
            return V((-(up(x + h, y) - up(x - h, y)) / 2 / h, -(up(x, y + h) - up(x, y - h)) / 2 / h, 1)).normalized()
        rim = [((self.head(s).x, self.head(s).y), self.head(s), n) for s, n in zip(self.hs, self.headn)]
        a, b = self.head(0).x, self.head(self.hs[-1]).x
        rim += [((x, 0), V((x, 0, up(x, 0))), V((normal(x, 0).x, 0, normal(x, 0).z))) for x in (a + (b - a) * k for k in (.85, .5, .18))]
        inner = [(a + (b - a) * k, self.wide * y) for k in (.15, .7) for y in (.50, .84)]
        self.cut(rim, [], inner, lambda p: (V((p[0], p[1], up(*p))), normal(*p)), lambda p: (self.body, 1.0, "paint"))
        if not self.van:                     # a lip over the rear window with the third brake light
            s = [self.head(k) + V((0, 0, .001)) for k in (self.hs[-1], 8, 7.15)]
            o = [p + V((d, 0, z)) for p, d, z in zip(s, (.085, .080, .045), (-.020, -.022, -.030))]
            for i in (0, 1):
                self.put(self.body, [s[i], s[i + 1], o[i + 1], o[i]], [V((.15, .05, 1))] * 4)
                d = V((-.03, 0, -.022))
                self.flat(self.body, [o[i], o[i + 1], o[i + 1] + d, o[i] + d], (.6, 0, -.5))
            z = o[0] + V((-.012, 0, -.010))
            self.flat(self.parts, [z + V((.004, .13, -.006)), z + V((.004, -.13, -.006)), z + V((.014, -.13, .006)), z + V((.014, .13, .006))], (1, 0, 0), RED, both=False)
        x = b - .20
        c = V((x, 0, up(x, 0) - .002))
        self.flat(self.parts, [c + V((-.07, .0, 0)), c + V((.05, .018, 0)), c + V((.055, 0, .042))], (-.2, 1, .2), PLASTIC)

    def rails_on_top(self):
        x0, x1 = self.head(3.3).x, self.head(6.1).x
        row = [V((x0 + (x1 - x0) * k, 0, 0)) for k in (0, 1)]
        for p in row:
            p.y = self.wide - .075
            p.z = self.up(p.x, p.y)
        for a, b in zip(row, row[1:]):
            s, u = V((0, .016, 0)), V((0, 0, .040))
            self.put(self.parts, [a + u - s, a + u + s, b + u + s, b + u - s], [V((0, 0, 1))] * 4, (.34, .35, .36))
            self.put(self.parts, [a + u + s, a + s, b + s, b + u + s], [V((0, 1, .2))] * 4, (.10, .102, .105))
            self.put(self.parts, [a + u - s, a - s, b - s, b + u - s], [V((0, -1, .2))] * 4, (.10, .102, .105))

    def wheels(self):
        """Tyre with a round shoulder and a belly, a deep bright rim, spokes with a ridge."""
        n, r, m = 20, self.r, self.wheel
        ri, y = r * .705, self.hw - .014
        out = V((0, 1, 0))
        steel = m == 8
        for ax in self.axles:
            ray = lambda a: V((math.cos(a), 0, math.sin(a)))
            at = lambda q, a, d=0.0: V((ax, y - d, r)) + ray(a) * q
            black, wall, edge = (.011,) * 3, (.030, .030, .031), (.017,) * 3
            lip, well = ((.36, .37, .38), (.16, .165, .17)) if steel else ((.66, .67, .68), (.17, .175, .18))

            def band(r0, d0, n0, c0, r1, d1, n1, c1, a, b, strip):
                A, B = ray(a), ray(b)
                self.put(self.parts, [at(r0, a, d0), at(r0, b, d0), at(r1, b, d1), at(r1, a, d1)], [A * n0 + out, B * n0 + out, B * n1 + out, A * n1 + out], [c0, c0, c1, c1], strip)
            for i in range(n):
                a, b = i / n * TAU, (i + 1) / n * TAU
                if math.sin((a + b) / 2) < .05:
                    self.put(self.parts, [at(r, a, .042), at(r, b, .042), at(r, b, .20), at(r, a, .20)], [ray(a), ray(b), ray(b), ray(a)], black, "matt")
                band(r, .042, 3.0, black, r * .945, .006, .55, wall, a, b, "matt")
                band(r * .945, .006, .55, wall, ri, .012, -.55, edge, a, b, "matt")
                band(ri, .006, .25, lip, ri * .90, .040, -1.3, well, a, b, "paint")
            self.flat(self.parts, [at(ri * .95, i / 8 * TAU, .088) for i in range(8)], out, (.010,) * 3, "matt")
            if steel:                          # a cover with one ring of slots
                for i in range(12):
                    a, b = i / 12 * TAU, (i + 1) / 12 * TAU
                    c = (a + b) / 2
                    self.put(self.parts, [at(ri * .30, a, .002), at(ri * .30, b, .002), at(ri * .68, b, .020), at(ri * .68, a, .020)], [out, out, out + ray(b) * .45, out + ray(a) * .45], (.40, .41, .42))
                    self.put(self.parts, [at(ri * .68, c - .17, .020), at(ri * .68, c + .17, .020), at(ri * .93, c + .125, .030), at(ri * .93, c - .125, .030)], [out + ray(c) * .4] * 2 + [out - ray(c) * .2] * 2, (.40, .41, .42))
                self.flat(self.parts, [at(ri * .30, i / 12 * TAU, .002) for i in range(12)], out, (.46, .47, .48))
                continue
            # the brake disc behind the spokes, then the spokes: dished to the hub, each with a ridge and deep sides
            self.flat(self.parts, [at(ri * .62, i / 6 * TAU, .078) for i in range(6)], out, (.13, .132, .135))
            rows = {5: [(i * TAU / 5, .200, .135, 0) for i in range(5)], 10: [(i * TAU / 5, .078, .066, s) for i in range(5) for s in (-1, 1)], 6: [(i * TAU / 6, .165, .100, 0) for i in range(6)]}[m]
            for a, w0, w1, s in rows:
                a += math.pi / 2
                c0, c1 = a + s * .17, a + s * .235          # a pair opens towards the rim
                h, e = ri * .20, ri * .925
                half = lambda w, q: math.asin(min(.9, w * ri / q))
                w0 *= .62
                L0, R0, L1, R1 = at(h, c0 + half(w0, h), .036), at(h, c0 - half(w0, h), .036), at(e, c1 + half(w1, e), .016), at(e, c1 - half(w1, e), .016)
                side = ray(a + math.pi / 2)
                hi, lo_, hub = (.70, .71, .72), (.50, .51, .52), (.42, .43, .44)
                if s:                          # slim: one face
                    self.put(self.parts, [L0, R0, R1, L1], [out - ray(a) * .3 + side * s * .3] * 2 + [out + side * s * .3] * 2, [hub, hub, hi, hi])
                else:                          # broad: two faces that meet in a ridge
                    M0, M1 = (L0 + R0) / 2 + out * .010, (L1 + R1) / 2 + out * .009
                    self.put(self.parts, [L0, M0, M1, L1], [out + side * .55 - ray(a) * .2, out + side * .2 - ray(a) * .2, out + side * .2, out + side * .55], [hub, hub, hi, hi])
                    self.put(self.parts, [M0, R0, R1, M1], [out - side * .2 - ray(a) * .2, out - side * .55 - ray(a) * .2, out - side * .55, out - side * .2], [hub, hub, lo_, lo_])
                for p, q, sgn in ((L0, L1, 1), (R0, R1, -1)) if not s else (((L0, L1, 1),) if s < 0 else ((R0, R1, -1),)):
                    self.put(self.parts, [p, q, q - out * .045, p - out * .035], [side * sgn + out * .25] * 4, [(.15, .155, .16), (.26, .265, .27), (.04, .041, .043), (.04, .041, .043)])
            self.flat(self.parts, [at(ri * .235, i / 8 * TAU, .024) for i in range(8)], out, (.44, .45, .46))
            self.flat(self.parts, [at(ri * .11, i / 4 * TAU, .021) for i in range(4)], out, (.10, .102, .105))

    # -- small things --

    def on(self, pts, lift):
        """Places of the drawing of the body, lifted off the skin."""
        out = []
        for p in pts:
            a, n = self.at(p)
            out.append((a + n * lift, n))
        return [a for a, _ in out], [n for _, n in out]

    def small(self):
        P, B, q, van = self.parts, self.body, self.q, self.van
        mix = lambda a, b, k: (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
        # head lamps: two modules deep in a dark case, a line of light along the lower edge
        L = self.lamp
        n_ = len(L)
        lowline = L[:4] if not van else L[:4]
        mid = (sum(p[0] for p in L) / n_, sum(p[1] for p in L) / n_)
        ends = (mix(mix(L[0], L[-1], .5), mid, .48), mix(mix(L[2], L[5 if not van else 4], .5), mid, .30)) if not van else (mix(L[0], mid, .55), mix(L[3], mid, .55))
        for c in ends:
            for k, tone, lift in ((1, (.26, .27, .285), .003), (.72, (.040, .044, .050), .005)):
                rad = (.037 if not van else .048) * k
                pts, n = self.on([(c[0] + math.cos(i / (8 if k == 1 else 6) * TAU) * rad * 1.15, c[1] + math.sin(i / (8 if k == 1 else 6) * TAU) * rad) for i in range(8 if k == 1 else 6)], lift)
                self.put(P, pts, n, tone)
        for a, b in zip(lowline, lowline[1:]):
            pts, n = self.on([mix(a, mid, .07), mix(b, mid, .07), mix(b, mid, .07 + .16), mix(a, mid, .07 + .16)], .005)
            self.put(P, pts, n, (.80, .82, .84))
        # fog lamps in the side openings of the bumper
        c = tuple(sum(p[k] for p in self.pocket) / 4 for k in (0, 1))
        pts, n = self.on([(c[0] + math.cos(i / 6 * TAU) * .036, c[1] + math.sin(i / 6 * TAU) * .032) for i in range(6)], .004)
        self.put(P, pts, n, (.34, .35, .36))
        # tail lamps: a bright bow in the dark red, the white field below
        L = self.tail
        mid = (sum(p[0] for p in L) / len(L), sum(p[1] for p in L) / len(L))
        row = [L[2], L[3], L[4], L[5]] if not van else [L[2], L[3]]
        for a, b in zip(row, row[1:]) if not van else ():
            pts, n = self.on([mix(a, mid, .14), mix(b, mid, .14), mix(b, mid, .40), mix(a, mid, .40)], .004)
            self.put(P, pts, n, RED2)
        x0, x1, z0, z1 = min(p[0] for p in L), max(p[0] for p in L), min(p[1] for p in L), max(p[1] for p in L)
        fields = ((.40, .78, .24, .42, (.50, .49, .47)),) if not van else ((.18, .82, .06, .30, RED2), (.18, .82, .36, .56, (.50, .49, .47)), (.18, .82, .62, .94, RED2))
        for a, b, c, d, tone in fields:
            box_ = [(x0 + (x1 - x0) * i, z0 + (z1 - z0) * j) for i, j in ((a, c), (b, c), (b, d), (a, d))]
            pts, n = self.on(box_, .005)
            self.put(P, pts, n, tone)
        if not van:                          # reflectors in the rear bumper
            pts, n = self.on([q(u, t) for u, t in ((2.34, .29), (2.50, .29), (2.50, .325), (2.34, .325))], .010)
            self.put(P, pts, n, RED)
        # bars of the grille, a round badge
        g0, g1 = ((.745, .815), (.74, .825), (.72, .835))[('small', 'hatch', 'estate').index(self.name)] if not van else (.60, .74)
        for t in ((g0 * .67 + g1 * .33 + .004), (g0 * .33 + g1 * .67 + .004)):
            u = .27 if not van else .36
            pts, n = self.on([q(0, t - .006), q(u / 2, t - .005), q(u, t - .003), q(u, t + .009), q(u / 2, t + .007), q(0, t + .006)], .006)
            self.put(P, pts, n, (.16, .165, .17))
        for end, t in ((0, (g0 + g1) / 2), (3, .80 if not van else .86)):
            c = self.S(end, t)
            n = self.N(end, t)
            s = V((0, 1, 0))
            e = n.cross(s)
            self.flat(P, [c + n * .012 + s * math.cos(i / 6 * TAU) * .034 + e * math.sin(i / 6 * TAU) * .034 for i in range(6)], n, (.55, .56, .57), both=False)
        # number plates
        for end, t in ((0, {"small": .555, "hatch": .455, "estate": .44}.get(self.name, .44)), (3, .34 if not van else .22)):
            if self.name == "small" or self.name == "estate":
                t = .68 if end else t
            c, n = self.S(end, t), self.N(end, t)
            up = n.cross(V((0, 1, 0)))
            up = up if up.z > 0 else -up
            s = V((0, 1, 0))
            for w, h, lift, tone in ((.272, .064, .014, GAP), (.258, .052, .017, (.80, .80, .77))):
                o = c + n * lift
                self.flat(P, [o - s * w - up * h, o + s * w - up * h, o + s * w + up * h, o - s * w + up * h], n, tone, both=False)
            o = c + n * .0195
            a, b = (.258, .222) if end == 0 else (-.222, -.258)
            self.flat(P, [o + s * a - up * .052, o + s * b - up * .052, o + s * b + up * .052, o + s * a + up * .052], n, (.01, .035, .25), both=False)
            self.flat(P, [o + s * w0 * (1 if end else -1) - up * .018 * k for w0, k in ((-.15, 1), (.16, 1), (.16, -1), (-.15, -1))], n, (.42, .42, .41), both=False)   # letters, too small to read
        # handles: a hollow and a bar in the colour of the car
        doors = [self.seams[1]] + ([self.seams[2]] if not van else [])
        for xb, xt in doors:
            x = xb + (xt - xb) * .68
            t = .775
            for z0, z1, a, b, lift, to, tone in ((t - .030, t + .030, x - .235, x - .055, .003, B, SEAM), (t - .011, t + .020, x - .245, x - .045, .020, B, 1.0)):
                pts, n = self.on([q(self.u(a), z0), q(self.u(b), z0), q(self.u(b), z1), q(self.u(a), z1)], lift)
                self.put(to, pts, n, tone)
                if tone == 1.0:
                    self.put(B, [pts[3], pts[2], pts[2] - n[2] * .018, pts[3] - n[3] * .018], [V((0, .3, 1))] * 4)
        if van:                              # the rail of the sliding door, the gap between the rear doors
            ts = (.38, .58, .80, .99)
            for a, b in zip(ts, ts[1:]):
                a, b = self.S(3, a), self.S(3, b)
                s, o = V((0, .004, 0)), V((.003, 0, .001))
                self.flat(P, [a - s + o, a + s + o, b + s + o, b - s + o], (1, 0, .1), GAP, both=False)
            pts, n = self.on([q(self.u(.98), .80), q(self.u(1.75), .80), q(self.u(1.75), .825), q(self.u(.98), .825)], .003)
            self.put(P, pts, n, GAP)
        # mirrors: a rounded shell
        x = self.panes[0][0][0] + (.11 if not van else .10)
        b = self.S(self.u(x), 1) + V((0, -.02, .030 if not van else .05))
        w, h, d = (.19, .125, .095) if not van else (.18, .25, .10)
        y0 = b.y + .015
        ring = lambda k, xx: [V((xx, y0 + w * (.5 + .5 * k * cy), b.z + h * (.5 + .5 * k * cz))) for cy, cz in ((-1, -.6), (-.55, -1), (.6, -.85), (1, -.3), (.96, .65), (.5, 1), (-.7, 1), (-1, .6))]
        a, c, e = ring(1, x + d * .45), ring(.96, x - d * .1), ring(.55, x - d * .62)
        mid = V((x + d * .2, y0 + w / 2, b.z + h / 2))
        for r0, r1 in ((a, c), (c, e)):
            for i in range(8):
                f = [r0[i], r0[(i + 1) % 8], r1[(i + 1) % 8], r1[i]]
                self.put(B, f, [(p - mid) for p in f])
        self.flat(B, e, (-1, 0, 0))
        self.flat(P, a, (1, 0, 0), GAP)
        self.flat(P, [V((p.x + .002, y0 + w / 2 + (p.y - y0 - w / 2) * .86, b.z + h / 2 + (p.z - b.z - h / 2) * .84)) for p in a], (1, 0, 0), (.30, .33, .36))
        for s in (-1, 1):
            self.flat(P, [V((x + s * .03, b.y - .07, b.z - .035)), V((x + s * .03, y0 + .03, b.z + .022)), V((x + s * .03, y0 + .03, b.z + .055)), V((x + s * .03, b.y - .05, b.z + .025))], (s, 0, 0), PLASTIC)
        # the floor closes the car for the sun, the dark patch ties it to the road
        rim = [self.S(u, 0) for u in (.02, .40, .76, 2.24, 2.60, 2.98)]
        for a, b in zip(rim, rim[1:]):
            self.flat(P, [a, b, V((b.x, 0, b.z)), V((a.x, 0, a.z))], (0, 0, -1), (.004,) * 3)
        X, Y = self.L / 2, self.hw
        o = lambda a, b, c, z: [V((-a + c, 0, z)), V((-a + c, b * .62, z)), V((-a + .42, b, z)), V((a - .36, b, z)), V((a - c, b * .66, z)), V((a - c, 0, z))]
        self.flat(P, o(X - .34, Y - .17, .05, .012), (0, 0, 1), (.004,) * 3)


CARS = [Car(k) for k in TYPES]


def box(faces):
    pts = [p for f in faces for p in f[0]]
    return [V([f(p[k] for p in pts) for k in range(3)]) for f in (min, max)]


def size(faces):
    lo, hi = box(faces)
    return [round(hi.x - lo.x, 4), round(hi.z - lo.z, 4), round(hi.y - lo.y, 4)]


def fill(m, faces, dark=False):
    m.ground, m.reach, m.shade, m.calm = True, .22, .45, .7
    m.joint("*", "*")
    # Every face takes its colour from one small, quite even place of the picture. The place is a few dots wide and laid
    # out straight over the car: with a single dot the light would not know which way is up and the mirror would fray.
    spot = {k: (x / 2048, 1 - y / 2048) for k, (x, y) in {"paint": (503.5, 1744.5), "glass": (975, 1703), "matt": (800.5, 1500.5)}.items()}

    def shine(n):                       # paint shows the bright sky above and the dark street below
        # from straight down to straight up: shade, street, the dark line of the houses, sky
        row = [(-1, .30, .22), (-.5, .62, .30), (-.18, .80, .46), (.02, .72, .32), (.20, .84, .50), (.45, .97, .85), (1, 1, 1)]
        for (a, p, q), (b, p2, q2) in zip(row, row[1:]):
            if n.z <= b:
                t = max(0, (n.z - a) / (b - a))
                return q + (q2 - q) * t if dark else p + (p2 - p) * t
        return 1.0
    with m.part("car"):
        for pts, normals, tone, strip in faces:
            if isinstance(tone, float):
                tone = [shine(n) for n in normals]
            u, v = spot[strip]
            f = sum(normals, V())
            way = (lambda p: (p.x, p.z)) if abs(f.y) >= max(abs(f.x), abs(f.z)) else (lambda p: (p.y, p.z)) if abs(f.x) > abs(f.z) else (lambda p: (p.x, p.y))
            k = (.9 if strip == "glass" else .1) / 2048
            m.face(pts, [(u + way(p)[0] * k, v + way(p)[1] * k) for p in pts], tone, 0, normals)


@model("stPkwD", "Auto, Lack", "Car, paint", "town", [size(c.body) for c in CARS] * 2, axis="x", variants=2 * len(CARS), collider="box", tris=(200, 1500))
def car_body(m, v):
    """The second half has more light and shade in its paint: for black, dark blue and dark grey cars."""
    fill(m, CARS[v % len(CARS)].body, v >= len(CARS))


@model("stPkwTeileD", "Auto, Glas und Räder", "Car, glass and wheels", "town", [size(c.parts) for c in CARS], axis="x", variants=len(CARS), collider="none", tris=(200, 2000))
def car_parts(m, v):
    fill(m, CARS[v].parts)


if __name__ != "__main__":
    import json
    import os
    out = []
    for c in CARS:
        row = {"name": c.name, "L": c.L, "W": c.W, "H": c.H}
        for k, f in (("body", c.body), ("parts", c.parts)):
            lo, hi = box(f)
            row[k] = {"size": size(f), "at": [round((lo.x + hi.x) / 2, 4), round(lo.z, 4), round(-(lo.y + hi.y) / 2, 4)], "tris": sum(len(q[0]) - 2 for q in f)}
        out.append(row)
    if os.environ.get("AUTOS"):
        with open(os.environ["AUTOS"], "w") as f:
            json.dump(out, f)
    print("autos", [(r["name"], r["body"]["tris"], r["parts"]["tris"]) for r in out])

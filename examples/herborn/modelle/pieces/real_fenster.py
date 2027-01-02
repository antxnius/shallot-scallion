# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Windows of old town houses as a joiner makes them: frame, wings, putty, bars, drip rail, hinges.

Three things make one window, all of the same width and height with the same middle. The frame is white on
the strip `paint`, the kit gives the colour. The room (rwGlass...) is what one sees through the panes:
curtains with folds, dark walls, a plant; it is lit like everything else. The panes themselves are real
glass out of the kit (fenster.mjs, windowPanes): they mirror the square and let one look in.
"""

import math
import random

from pieces.joinery import strip_window
from toolkit.finish import model
from toolkit.layout import CELLS, HEIGHT, LEAVES_TOP, STRIPS, WIDTH
from toolkit.model import V, Window

TAU = math.tau


# ---- wood -----------------------------------------------------------------------------------------

class Paint(Window):
    """Painted wood as fine as the picture allows across the grain and drawn out long, so that its veins turn
    into brush strokes along the piece. Always from the calm stretch between two knots."""

    def __init__(self, m, width, length, even=False):
        h = STRIPS["paint"][1]
        across = min(900, (h - 1) / max(width, 1e-4))
        self.long = across if even else min(across * .14, 100, 180 / max(length, 1e-3))
        need, r = length * self.long, m.rng.random()
        x = 192 + (184 - need) * r if need <= 184 else 512 * r
        super().__init__("paint", across, int(x) + 512 * m.rng.randrange(4), m.rng.uniform(0, max(0, h - width * across)), width)

    def uv(self, along, across):
        y = min(max(self.y + across * self.density, 0), self.height)
        return ((self.x + along * self.long) / WIDTH, 1 - (self.top + y) / HEIGHT)


def place_on(m, strip, density, width, length, even=False):
    return Paint(m, width, length, even) if strip == "paint" else strip_window(m, strip, density, width, length)


def quad(m, pts, tone=1.0, strip="paint", along=None, density=22, normals=None, smooth=0, even=False):
    """tone: number, colour or function of the point."""
    pts = [V(p) for p in pts]
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
    if n.length < 1e-9 and len(pts) > 3:
        n = (pts[2] - pts[0]).cross(pts[3] - pts[0])
    n.normalize()
    a = V(along) if along else pts[1] - pts[0]
    a = (a - n * a.dot(n)).normalized()
    b = n.cross(a)
    l, w = [p.dot(a) for p in pts], [p.dot(b) for p in pts]
    win = place_on(m, strip, density, max(w) - min(w), max(l) - min(l), even)
    t = [tone(p) for p in pts] if callable(tone) else tone
    m.face(pts, [win.uv(x - min(l), y - min(w)) for x, y in zip(l, w)], t, smooth, normals)


def sweep(m, lines, tone=1.0, strip="paint", along=None, density=22, soft=.0075):
    """Faces between lines (start, end) that lie side by side. Narrow faces are bevels: the light runs over them
    from one wide face to the next, and the wide ones stay flat."""
    L = [(V(a), V(b)) for a, b in lines]
    ns, wide = [], []
    for (p0, q0), (p1, q1) in zip(L, L[1:]):
        n = (q0 - p0).cross(q1 - q0) + (q1 - p1).cross(p1 - p0)
        ns.append(n.normalized() if n.length > 1e-10 else None)
        wide.append(((p1 - p0).length + (q1 - q0).length) / 2)

    def edge(i, j):
        if not 0 <= j < len(ns) or ns[j] is None or ns[i].dot(ns[j]) < -.3:
            return ns[i]
        a, b = wide[i] < soft, wide[j] < soft
        return (ns[i] + ns[j]).normalized() if a and b else ns[j] if a else ns[i]

    for i, ((p0, q0), (p1, q1)) in enumerate(zip(L, L[1:])):
        if ns[i] is None:
            continue
        lo, hi = edge(i, i - 1), edge(i, i + 1)
        f = [(p0, lo), (q0, lo), (q1, hi), (p1, hi)]
        f = [c for k, c in enumerate(f) if all((c[0] - o[0]).length > 2e-4 for o in f[:k])]
        if len(f) > 2:
            quad(m, [c[0] for c in f], tone, strip, along, density, [c[1] for c in f])


def soil(base, low, high=None, reach=.10, dirt=.20):
    """Rain splashes up and dust lies on the lowest hand's breadth: brown at the foot, clean above."""
    def f(p):
        t = max(0.0, 1 - (p.z - low) / reach)
        t = t * t
        return (base * (1 - dirt * t), base * (1 - dirt * 1.12 * t), base * (1 - dirt * 1.35 * t))
    return f


def ring(m, x0, x1, z0, z1, prof, tone=1.0, sides="brtl", density=22, strip="paint"):
    """A frame with mitred corners. prof: (distance from the outer edge, y) from outside to inside."""
    wear = dict(b=.95, r=1.0, t=.985, l=.99)
    for s in sides:
        lines = [dict(b=((x0 + d, y, z0 + d), (x1 - d, y, z0 + d)), r=((x1 - d, y, z0 + d), (x1 - d, y, z1 - d)),
                      t=((x1 - d, y, z1 - d), (x0 + d, y, z1 - d)), l=((x0 + d, y, z1 - d), (x0 + d, y, z0 + d)))[s] for d, y in prof]
        k = wear[s]
        t = (lambda p, k=k: tuple(c * k for c in tone(p))) if callable(tone) else tone * k
        sweep(m, lines, t, strip, (1, 0, 0) if s in "bt" else (0, 0, 1), density)


def rail(m, x0, x1, prof, tone=1.0, ends=True, strip="paint", density=22):
    """A moulded length along x. prof: (y, z), on the front from below upwards."""
    sweep(m, [((x0, y, z), (x1, y, z)) for y, z in prof], tone, strip, (1, 0, 0), density)
    if ends:
        back = max(p[0] for p in prof)
        for (y0, z0), (y1, z1) in zip(prof, prof[1:]):
            if min(y0, y1) > back - 1e-4 or abs(z1 - z0) < 2e-4:
                continue
            for x, flip in ((x0, False), (x1, True)):
                q = [(x, back, z0), (x, y0, z0), (x, y1, z1), (x, back, z1)]
                q = [p for i, p in enumerate(q) if all((V(p) - V(o)).length > 2e-4 for o in q[:i])]
                if len(q) > 2:
                    quad(m, q[::-1] if flip else q, .9 if not callable(tone) else tone, strip, (0, 0, 1), density)


def stile(m, z0, z1, prof, tone=1.0, strip="paint", density=22, caps=False):
    """A moulded length along z. prof: (x, y), seen from the front from left to right."""
    sweep(m, [((x, y, z1), (x, y, z0)) for x, y in prof], tone, strip, (0, 0, 1), density)
    if caps:
        for z, flip in ((z0, True), (z1, False)):
            q = [(x, y, z) for x, y in prof]
            for i in range(1, len(q) - 1):
                t = [q[0], q[i], q[i + 1]]
                if (V(t[1]) - V(t[0])).cross(V(t[2]) - V(t[0])).length > 1e-7:
                    quad(m, t[::-1] if flip else t, .9 if not callable(tone) else tone, strip, (1, 0, 0), density)


def round_bar(m, a, b, r, tone, sides=7, strip="iron", caps=True, half=False):
    """A round bar or pin with a soft surface."""
    a, b = V(a), V(b)
    d = (b - a).normalized()
    u = V((0, 0, 1)) if abs(d.z) < .9 else V((1, 0, 0))
    s = d.cross(u).normalized()
    t = s.cross(d)
    c = [s * math.cos(i / sides * TAU) + t * math.sin(i / sides * TAU) for i in range(sides)]
    for i in range(sides):
        p, q = c[i], c[(i + 1) % sides]
        quad(m, [a + p * r, b + p * r, b + q * r, a + q * r], tone, strip, d, 70, [p, p, q, q])
    if caps:
        for e, n in ((a, -d), (b, d)):
            for i in range(1, sides - 1):
                f = [e + c[0] * r, e + c[i] * r, e + c[i + 1] * r]
                quad(m, f if (f[1] - f[0]).cross(f[2] - f[0]).dot(n) > 0 else f[::-1], tone, strip, None, 70)


# ---- where everything lies -------------------------------------------------------------------------
# fenster.mjs knows the same numbers for its panes: change both.

FRAME, WING, FOOT, MEET, BAR = .052, .042, .056, .034, .023
Y_FRAME, Y_WING, Y_GLASS, Y_BACK = -.036, -.022, -.004, .030


class Lay:
    """All places of one window: wings with their panes. Used by the frame and by the glass."""

    def __init__(self, W, H, kind="two", bars=2, case=0.0, top=None):
        self.W, self.H, self.kind, self.case = W, H, kind, case
        f = case + FRAME
        self.x0, self.x1, self.z0, self.z1 = -W / 2 + f, W / 2 - f, FRAME + .012 + case * .55, H - f
        self.wings = []
        low, high = self.z0, self.z1
        if top:                                             # a fixed bar with a top light above it
            self.bar = (low + (high - low) * top, low + (high - low) * top + .052)
            self.wing(self.x0, self.x1, self.bar[1], high, "b", 2, 0, .040)
            high = self.bar[0]
        else:
            self.bar = None
        if kind == "one":
            self.wing(self.x0, self.x1, low, high, "b", 2, bars, WING)
        else:
            self.wing(self.x0, .0, low, high, "l", 1, bars, WING, MEET)
            self.wing(.0, self.x1, low, high, "r", 1, bars, WING, MEET)

    def wing(self, x0, x1, z0, z1, hinge, columns, bars, stile_, meet=None):
        g0, g1 = x0 + (meet if hinge == "r" and meet else stile_), x1 - (meet if hinge == "l" and meet else stile_)
        b0, b1 = z0 + (FOOT if z1 - z0 > .5 else stile_), z1 - stile_
        cells = []
        for i in range(columns):
            for k in range(bars + 1):
                c = lambda a, b, n, j: (a + (b - a - BAR * (n - 1)) / n * j + BAR * j, a + (b - a - BAR * (n - 1)) / n * (j + 1) + BAR * j)
                cells.append((*c(g0, g1, columns, i), *c(b0, b1, bars + 1, k)))
        self.wings.append(dict(x0=x0, x1=x1, z0=z0, z1=z1, hinge=hinge, glass=(g0, g1, b0, b1), columns=columns, bars=bars, cells=cells))

    def turn(self, w, angle):
        """Arguments for m.at: the wing opens inwards about its hinge."""
        if w["hinge"] == "l":
            return dict(at=(w["x0"], Y_BACK, 0), turn=angle, about="Z")
        if w["hinge"] == "r":
            return dict(at=(w["x1"], Y_BACK, 0), turn=-angle, about="Z")
        return dict(at=(0, Y_BACK, w["z0"]), turn=-angle, about="X")


class moved:
    """with moved(m, lay, wing, angle): everything inside turns with the wing."""

    def __init__(self, m, lay, w, angle):
        self.m, self.t = m, lay.turn(w, angle)
        self.angle = angle

    def __enter__(self):
        if self.angle:
            p = V(self.t["at"])
            self.a = self.m.at(p, self.t["turn"], self.t["about"])
            self.b = self.m.at(-p)
            self.a.__enter__()
            self.b.__enter__()

    def __exit__(self, *e):
        if self.angle:
            self.b.__exit__(None, None, None)
            self.a.__exit__(None, None, None)


# ---- frame and wings -------------------------------------------------------------------------------

def wing_of(m, w, name, open_=False):
    """One wing: bevelled wood, sloping putty up to the glass, bars, a drip rail at its foot."""
    x0, x1, z0, z1 = w["x0"] + .0015, w["x1"] - .0015, w["z0"] + .0015, w["z1"] - .0015
    g0, g1, b0, b1 = w["glass"]
    y, yg = Y_WING, Y_GLASS
    t = soil(.985 + m.vary(.015), z0)
    # all four sides have their own width, so the ring is laid by hand
    corner = lambda i, d, yy: ((x0, x1, x1, x0)[i] + ((g0, g1, g1, g0)[i] - (x0, x1, x1, x0)[i]) * d, yy, (z0, z0, z1, z1)[i] + ((b0, b0, b1, b1)[i] - (z0, z0, z1, z1)[i]) * d)
    with m.part(name):
        lines = [(0, y + .03 if not open_ else Y_BACK + .006), (0, y + .0025), (.06, y), (.70, y), (.77, y + .0025), (1, yg)]
        if open_:
            lines = [(.8, Y_BACK + .006)] + lines
        for i in range(4):
            j, k = (i + 1) % 4, (.94, 1, .985, .99)[i]
            sweep(m, [(corner(i, d, yy), corner(j, d, yy)) for d, yy in lines], lambda p, k=k: tuple(c * k * (.90 if p.y > yg - .001 and p.y < yg + .001 else 1) for c in t(p)), along=(1, 0, 0) if i % 2 == 0 else (0, 0, 1))
    if not open_:                                           # the rebate behind the joint is dark: no light comes through it
        with m.part(name + ".rebate"):
            yb = y + .026
            for a, b in ((w["x0"] - .004, w["x0"] + .010), (w["x1"] - .010, w["x1"] + .004)):
                quad(m, [(a, yb, w["z0"] - .004), (b, yb, w["z0"] - .004), (b, yb, w["z1"] + .004), (a, yb, w["z1"] + .004)], .035, along=(0, 0, 1))
            for a, b in ((w["z0"] - .004, w["z0"] + .010), (w["z1"] - .010, w["z1"] + .004)):
                quad(m, [(w["x0"], yb, a), (w["x1"], yb, a), (w["x1"], yb, b), (w["x0"], yb, b)], .035)
    n = w["columns"]
    with m.part(name + ".bars"):                            # the bars run a little into the wood and into each other
        yb, h = y + .003, BAR / 2
        prof = [(-h, yg), (-h * .50, yb + .0015), (-h * .36, yb), (h * .36, yb), (h * .50, yb + .0015), (h, yg)]
        for k in range(w["bars"]):
            z = w["cells"][k][3] + h
            rail(m, g0 - .005, g1 + .005, [(yy, z + d) for d, yy in prof], .97, ends=False)
        for c in range(n - 1):
            x = w["cells"][c * (w["bars"] + 1)][1] + h
            stile(m, b0 - .005, b1 + .005, [(x + d, yy - .0012) for d, yy in prof], .98)
    if z1 - z0 > .5:
        with m.part(name + ".drip"):                        # throws the rain off the foot of the wing
            q = z0 + .004
            rail(m, x0 + .004, x1 - .004, [(y + .001, q + .004), (y - .014, q + .004), (y - .024, q + .002), (y - .027, q + .007), (y - .024, q + .013), (y - .006, q + .026), (y + .001, q + .029)], lambda p: (.90, .895, .88) if p.y < y - .01 else (.93, .925, .91))


def frame_of(m, L, open_=(), angle=27, hinges=True):
    """The fixed frame, its drip sill, the wings. open_: numbers of the wings that stand ajar."""
    W, H, c = L.W, L.H, L.case
    y = Y_FRAME
    a0, a1 = -W / 2 + c, W / 2 - c
    zf = c * .55
    t = soil(.975, zf)
    with m.part("frame"):
        e = .003
        prof = [(0, .035), (0, y + e), (e, y), (FRAME - e, y), (FRAME, y + e), (FRAME, Y_BACK)]
        x0, x1, z0, z1 = a0, a1, zf + .012, H - c
        ring(m, x0, x1, z0, z1, prof, t, sides="rtl")
        ring(m, x0, x1, z0, z1, prof[3:], t, sides="b")
    with m.part("sill"):                                    # the lower rail runs out into a sloping sill with a nose
        z = zf + .012 + FRAME
        n = -.08 if not c else y - .022
        rail(m, a0, a1, [(.035, zf), (n + .012, zf), (n + .010, zf + .005), (n + .004, zf + .003), (n, zf + .008), (n, zf + .020), (n + .005, zf + .026), (y - .002, zf + .040), (y, zf + .043), (y, z - .003)],
             lambda p: (.86, .85, .83) if p.y < y - .004 and p.z > zf + .01 else (.92, .915, .90))
    if L.bar:
        with m.part("bar"):                                 # it runs into the frame at both ends and is closed above and below
            b0, b1 = L.bar
            rail(m, L.x0 - .004, L.x1 + .004, [(Y_BACK, b0), (y + .003, b0), (y - .006, b0 + .003), (y - .020, b0 + .006), (y - .022, b0 + .012), (y - .018, b0 + .018), (y - .004, b0 + .028), (y - .002, b1 - .003), (y + .002, b1), (Y_BACK, b1)], .955, ends=True)
    for i, w in enumerate(L.wings):
        o = i in open_
        with moved(m, L, w, angle if o else 0):
            wing_of(m, w, f"wing{i}", o)
    two = [w for w in L.wings if w["hinge"] in "lr"]
    if two:                                                 # the moulding that covers the joint of both wings; it sits on the left one
        k = L.wings.index(two[0])
        o = k in open_
        with moved(m, L, two[0], angle if o else 0):
            with m.part("cover"):
                stile(m, two[0]["z0"] + .03, two[0]["z1"] - .002, [(-.017, Y_WING + .002), (-.0155, Y_WING - .005), (-.0135, Y_WING - .0065), (-.008, Y_WING - .010), (.008, Y_WING - .010), (.0135, Y_WING - .0065), (.0155, Y_WING - .005), (.017, Y_WING + .002)], .985, caps=True)
    if hinges:
        with m.part("hinges"):
            for w in two:
                x = w["x0"] - .004 if w["hinge"] == "l" else w["x1"] + .004
                for z in (w["z0"] + (w["z1"] - w["z0"]) * .13, w["z1"] - (w["z1"] - w["z0"]) * .13):
                    round_bar(m, (x, y - .002, z - .045), (x, y - .002, z + .045), .0075, .86, 6, "paint", caps=False)
                    round_bar(m, (x, y - .002, z + .045), (x, y - .002, z + .052), .0045, .7, 5, "paint")


def easy(m, shade=.28):
    m.ground = False
    m.reach, m.shade, m.calm = .10, shade, 1
    m.joint("*", "*")
    m.loose.append("*")


def moulding(m, W, H, c):
    """Casing of a plastered house: a flat band with an ogee around it, a cornice over it, a sill below it."""
    y = Y_FRAME
    f = -.078
    low = .062
    prof = [(0, .09), (0, f + .030), (.006, f + .022), (.018, f + .016), (.026, f + .015), (.028, f + .020), (c - .020, f + .020), (c - .014, f + .026), (c - .004, f + .030), (c, f + .036), (c, y + .004)]
    with m.part("casing"):
        x, t = W / 2 - .03, soil(.97, low, dirt=.16, reach=.18)
        ring(m, -x, x, low, H - .05, prof, t, sides="t")
        sweep(m, [((x - d, a, low), (x - d, a, H - .05 - d)) for d, a in prof], t, along=(0, 0, 1))
        sweep(m, [((d - x, a, H - .05 - d), (d - x, a, low)) for d, a in prof], t, along=(0, 0, 1))
    with m.part("cornice"):
        z = H - .075
        rail(m, -W / 2, W / 2, [(.09, z), (f + .028, z), (f + .022, z + .008), (f + .020, z + .022), (f + .008, z + .034), (f + .003, z + .042), (f, z + .046), (f, z + .060), (f + .004, z + .064), (.09, H)], .95)
    with m.part("ledge"):
        rail(m, -W / 2, W / 2, [(.09, .0), (f + .03, .0), (f + .024, .014), (f + .008, .020), (f, .026), (f, .046), (f + .006, .052), (y + .0, .068), (.05, .070)], lambda p: (.84, .83, .80) if p.z > .045 else (.92, .91, .885))


SIZES = dict(M=(.85, 1.3), L=(1.0, 1.55), S=(.6, .9))


def plain_frame(size):
    def build(m, v):
        easy(m)
        W, H = SIZES[size]
        L = Lay(W, H, "two", (1 if size == "S" else 2) if v < 2 else 0)
        frame_of(m, L, (1,) if v % 2 else ())
        with m.part("size"):
            span(W, H, m, .28 if v % 2 else .08)
    return build


for _s, _n in (("M", "rwWindow"), ("L", "rwWindowLarge"), ("S", "rwWindowSmall")):
    model(_n, {"M": "Flügelfenster", "L": "Flügelfenster, groß", "S": "Flügelfenster, klein"}[_s], {"M": "Casement window", "L": "Casement window, large", "S": "Casement window, small"}[_s],
          "town", [[*SIZES[_s], d] for d in (.16, .56, .16, .56)], variants=4, tris=(200, 900))(plain_frame(_s))


TOP = dict(W=.85, H=1.45, kind="one", bars=2, top=.66)


@model("rwWindowTop", "Fenster mit Oberlicht", "Window with top light", "town", [[.85, 1.45, .16], [.85, 1.45, .56], [.85, 1.45, .56]], variants=3, tris=(200, 900))
def window_top(m, v):
    """0 closed, 1 top light tilted, 2 lower wing tilted."""
    easy(m)
    L = Lay(**TOP)
    frame_of(m, L, {0: (), 1: (0,), 2: (1,)}[v], (0, 24, 9)[v], hinges=False)
    with m.part("size"):
        span(L.W, L.H, m, .28 if v else .08)


TALL = dict(W=1.05, H=1.7, case=.11, top=.70)


@model("rwWindowTall", "Hohes Fenster mit Bekleidung", "Tall window with casing", "town", [[1.05, 1.7, .18], [1.05, 1.7, .56], [1.05, 1.7, .18]], variants=3, tris=(250, 1000))
def window_tall(m, v):
    """For plastered houses. 0 closed without bars, 1 one wing ajar, 2 closed with bars."""
    easy(m)
    L = Lay(bars=1 if v == 2 else 0, **TALL)
    frame_of(m, L, (2,) if v == 1 else ())
    moulding(m, L.W, L.H, L.case)
    with m.part("size"):
        span(L.W, L.H, m, .28 if v == 1 else .09)


# ---- what one sees through the panes ---------------------------------------------------------------
# Lit by the sun and the sky like everything else. Colours are those of the things themselves (linear).

CLOTH = (.80, .765, .69)                                    # what the strip `plaster` shows on the average


DIM = .25                                                   # the rooms are stored this dark, the kit brightens with 1.6 x 2.5 = 4


class Seen:
    """The room behind a window and everything in it."""

    def __init__(self, m, L, seed):
        self.m, self.L = m, L
        self.rng = random.Random(seed)

    def see(self, pts, colour, pane=None, glass=True, smooth=0, normals=None):
        """colour: (r, g, b), number, function of the point, or a list with one per corner."""
        pts = [V(p) for p in pts]
        cs = [colour(p) for p in pts] if callable(colour) else colour if isinstance(colour, list) else [colour] * len(pts)
        cs = [(c, c, c) if isinstance(c, (int, float)) else c for c in cs]
        top = STRIPS["plaster"][0]                          # very coarse: no grain of sand may show on cloth
        uv = [((1100 + (p.x + p.y) * 30) / WIDTH, 1 - (top + 20 + (p.z + p.y * .5) * 30) / HEIGHT) for p in pts]
        self.m.face(pts, uv, [tuple(min(1, max(.0005, DIM * q / k)) for q, k in zip(c, CLOTH)) for c in cs], smooth, normals)


def span(W, H, m, deep=.28):
    """Two specks at the corners give the mesh the size of the frame, so that both fit the same way."""
    for x, y, z, s in ((-W / 2, -deep, 0, 1), (W / 2, deep, H, -1)):
        d = .0003 * s
        w = m.window("plaster", 40, .2)
        m.face([V((x, y, z)), V((x + d, y + d, z)), V((x + d, y + d, z + d))], [w.uv(0, 0), w.uv(.001, 0), w.uv(.001, .001)], .2)


def room(s, deep=.27, light=1.0, hue=(1.0, .95, .86)):
    """The dark room: white reveals that lose the light within a hand's breadth, a board, dark wall behind."""
    L = s.L
    x0, x1, z0, z1 = L.x0 - .004, L.x1 + .004, L.z0 - .004, L.z1 + .004
    y0, yb = Y_GLASS + .012, deep
    cuts = [y0, y0 + .05, y0 + .13, yb]
    h = z1 - z0
    fall = lambda y: math.exp(-(y - y0) / .075)
    wall = lambda p: tuple(q * light * (.16 + .34 * fall(p.y) * (1 - .35 * (p.z - z0) / h)) for q in hue)
    for a, b in zip(cuts, cuts[1:]):
        for c, d in ((z0, (z0 + z1) / 2), ((z0 + z1) / 2, z1)):
            s.see([(x0, a, c), (x0, b, c), (x0, b, d), (x0, a, d)], wall)
            s.see([(x1, b, c), (x1, a, c), (x1, a, d), (x1, b, d)], wall)
        s.see([(x0, a, z0), (x1, a, z0), (x1, b, z0), (x0, b, z0)], lambda p: tuple(q * light * (.17 + .36 * fall(p.y)) for q in (1, .88, .70)))
        s.see([(x0, b, z1), (x1, b, z1), (x1, a, z1), (x0, a, z1)], lambda p: tuple(q * light * (.15 + .16 * fall(p.y)) for q in hue))
    r, w = s.rng, x1 - x0
    mid = x0 + w * r.uniform(.35, .65)
    back = lambda p: tuple(q * light * (.17 + .06 * (z1 - p.z) / h + .05 * (1 if p.x == mid else 0)) for q in hue)
    for a, b in ((x0, mid), (mid, x1)):
        s.see([(a, yb, z0), (b, yb, z0), (b, yb, z1), (a, yb, z1)], back)
    # far inside: a door that stands open to a lighter room, or a cupboard and a picture
    d = x0 + w * r.uniform(.15, .55)
    if r.random() < .5:
        s.see([(d, yb - .004, z0), (d + w * .26, yb - .004, z0), (d + w * .26, yb - .004, z0 + h * .78), (d, yb - .004, z0 + h * .78)], [.34 * light, .44 * light, .38 * light, .30 * light])
    else:
        s.see([(d, yb - .004, z0), (d + w * .36, yb - .004, z0), (d + w * .36, yb - .004, z0 + h * .34), (d, yb - .004, z0 + h * .34)], tuple(.085 * light * q for q in (1.3, .85, .5)))
        s.see([(d + .04, yb - .004, z0 + h * .52), (d + w * .26, yb - .004, z0 + h * .52), (d + w * .26, yb - .004, z0 + h * .72), (d + .04, yb - .004, z0 + h * .72)], [(.40 * light, .33 * light, .22 * light)] * 2 + [(.33 * light, .31 * light, .27 * light)] * 2)


def gathered(s, x0, x1, z0, z1, y, folds, deep=.014, white=(.60, .59, .56), thin=.62, hem=.035, scallop=0.0, sway=.010):
    """Cloth drawn together on a rod: folds of uneven width that wander a little on their way down."""
    r = s.rng
    w = [r.uniform(.55, 1.5) for _ in range(folds)]
    at, xs = x0, []
    per = 4
    for q in w:
        d = q / sum(w) * (x1 - x0)
        for k in range(per):
            xs.append((at + d * (k / per + (.06 if k % 2 else 0)), k, q))
        at += d
    xs.append((x1, 0, 1))
    drift = [0]
    for _ in xs[1:]:
        drift.append(drift[-1] * .75 + r.uniform(-sway, sway))
    drift[0] = drift[-1] = 0
    shape = (0, -.5, 0, .5)
    shade = (.90, 1.0, .84, thin)                           # thin cloth lets the dark room through where it lies single
    own = [r.uniform(.93, 1.05) for _ in xs]
    rows = [(z1, .55, .80), (z1 - (z1 - z0) * .10, .8, .92), (z0 + hem, 1.1, .98), (z0 + hem * .9, 1.1, 1.07), (z0, 1.15, 1.03)]
    if z1 - z0 < .9 and hem > 0:
        rows = [rows[0], rows[2], rows[4]]
    if hem <= 0:
        rows = [rows[0], rows[1], (z0, 1.1, 1.0)]
    grid = []
    for j, (z, a, l) in enumerate(rows):
        row = []
        t = (z1 - z) / (z1 - z0)
        for i, (x, k, q) in enumerate(xs):
            dz = scallop * (1 if k in (1, 2) else 0) if j == len(rows) - 1 else 0
            p = V((min(x1, max(x0, x + drift[i] * t)), y + shape[k] * deep * a * min(1.2, q), z - dz))
            g = shade[k] if j < len(rows) - 2 or hem <= 0 else 1 - (1 - shade[k]) * .6
            if row and p.x < row[-1][0].x + .0008:          # folds never run into each other
                p.x = row[-1][0].x + .0008
            row.append((p, tuple(c * l * g * own[i] for c in white)))
        grid.append(row)
    n = []                                                  # the light runs softly over the folds
    for row in grid:
        q = []
        for i in range(len(row)):
            a, b = row[max(0, i - 1)][0], row[min(len(row) - 1, i + 1)][0]
            d = b - a
            q.append(V((d.y, -d.x, 0)).normalized())
        n.append(q)
    for j in range(len(grid) - 1):
        a, b = grid[j], grid[j + 1]
        for i in range(len(xs) - 1):
            q = [b[i], b[i + 1], a[i + 1], a[i]]
            if (q[0][0] - q[1][0]).length < 5e-4 or (q[2][0] - q[3][0]).length < 5e-4:
                continue
            s.see([p for p, _ in q], [c for _, c in q], normals=[n[j + 1][i], n[j + 1][i + 1], n[j][i + 1], n[j][i]])


def rod(s, x0, x1, z, y, colour=(.34, .24, .10), r=.006):
    k = ((-r, .0), (-.3 * r, -r), (.5 * r, -r * .8), (r, 0))
    for (a, b), (c, d) in zip(k, k[1:]):
        s.see([(x0, y + b, z + a), (x1, y + b, z + a), (x1, y + d, z + c), (x0, y + d, z + c)], colour)


def handle(s, side=1):
    """The turning handle inside, next to the meeting stile."""
    w = [w for w in s.L.wings if w["hinge"] in "lr"]
    if not w:
        return
    z = (w[0]["z0"] + w[0]["z1"]) / 2
    a, b = sorted((side * (MEET - .004), side * (MEET + .052)))
    y = Y_GLASS + .030
    for z0, z1, c in ((z - .009, z + .001, (.10, .09, .06)), (z + .001, z + .007, (.42, .38, .28))):
        s.see([(a, y, z0), (b, y, z0), (b, y, z1), (a, y, z1)], c)


def leaf_blade(s, foot, tip, width, colour, sag=.02, parts=3):
    """A long leaf, lit from the window, darker towards its foot."""
    a, b = V(foot), V(tip)
    d = b - a
    side = V((d.z, 0, -d.x)).normalized() if abs(d.x) + abs(d.z) > 1e-4 else V((1, 0, 0))
    side = V((side.x, .25 * s.rng.uniform(-1, 1), side.z))
    line = []
    for i in range(parts + 1):
        t = i / parts
        p = a + d * t + V((0, 0, sag * 4 * t * (1 - t)))
        w = width * (math.sin(min(1, t * .85 + .15) * math.pi) ** .7) / 2 + .0006
        line.append((p - side * w, p + side * w, .45 + .6 * t))
    n = [V((-.35, -1, .5)).normalized(), V((.35, -1, .5)).normalized()]
    for (a0, b0, t0), (a1, b1, t1) in zip(line, line[1:]):
        f = [a0, b0, b1, a1]
        c = [tuple(q * t0 for q in colour), tuple(q * t0 * .8 for q in colour), tuple(q * t1 * .8 for q in colour), tuple(q * t1 for q in colour)]
        k = [n[0], n[1], n[1], n[0]]
        if (f[1] - f[0]).cross(f[2] - f[0]).y > 0:
            f, c, k = f[::-1], c[::-1], k[::-1]
        s.see(f, c, normals=k)


def pot(s, x, y, z, r, h, colour):
    n = 8
    out = [V((math.cos(i / n * TAU), math.sin(i / n * TAU), 0)) for i in range(n)]
    bands = [(r * .74, z), (r * .96, z + h * .80), (r * 1.06, z + h * .82), (r * 1.06, z + h)]
    for (ra, za), (rb, zb) in zip(bands, bands[1:]):
        for i in range(n):
            j = (i + 1) % n
            if (i + .5) / n < .5:                            # the far side nobody sees
                continue
            at = lambda k, q, zz: V((x, y, zz)) + out[k] * q
            s.see([at(i, ra, za), at(j, ra, za), at(j, rb, zb), at(i, rb, zb)], tuple(c * (.7 if zb > z + h * .9 else 1) for c in colour), normals=[out[i], out[j], out[j], out[i]])


LOOKS = ["empty", "net", "half", "parted", "blind", "plant", "lamp", "drape", "flat"]


def look(s, v):
    """0 dark room, 1 net curtain, 2 half curtain on a rod, 3 net drawn to both sides, 4 blind, 5 plant, 6 lamp, 7 heavy curtain."""
    L, r = s.L, s.rng
    x0, x1, z0, z1 = L.x0, L.x1, L.z0, L.z1
    w, h = x1 - x0, z1 - z0
    y = Y_BACK + .020
    full = lambda q: max(3, round(w / q))
    name = LOOKS[v]
    if name not in ("net", "flat"):
        room(s, light={"empty": .85, "half": .8, "parted": .95, "blind": .85, "plant": 1.1, "lamp": 1.0, "drape": .8}[name])
    if name == "empty":
        gathered(s, x0, x0 + w * .13, z0, z1, y, 3, .012, hem=0, white=(.46, .45, .41))
    elif name == "net":
        gathered(s, x0 - .004, x1 + .004, z0 - .004, z1 + .004, y, full(.052), .015, hem=.045)
    elif name == "half":
        t = z0 + h * .56
        rod(s, x0, x1, t + .012, y - .010)
        gathered(s, x0, x1, z0 + .012, t + .020, y, full(.050), .012, hem=.05, scallop=.014, white=(.62, .61, .57), thin=.66)
        gathered(s, x0, x1, z1 - h * .17, z1 + .004, y, full(.085), .014, hem=.03, scallop=.012, white=(.58, .57, .53), thin=.64)
    elif name == "parted":
        gathered(s, x0 - .004, x0 + w * .36, z0 - .004, z1 + .004, y, full(.085), .018)
        gathered(s, x1 - w * .30, x1 + .004, z0 - .004, z1 + .004, y, full(.10), .018)
    elif name == "blind":
        t = z0 + h * r.uniform(.42, .5)
        c = (.56, .50, .39)
        s.see([(x0 + .012, y, t), (x1 - .012, y, t), (x1 - .012, y, z1), (x0 + .012, y, z1)], [c, c, tuple(q * .85 for q in c), tuple(q * .85 for q in c)])
        rod(s, x0 + .012, x1 - .012, t, y - .004, (.44, .38, .28), .009)
        s.see([(-.002 + .12, y - .008, t - .13), (.002 + .12, y - .008, t - .13), (.002 + .12, y - .008, t), (-.002 + .12, y - .008, t)], (.30, .28, .24))
        s.see([(.11, y - .008, t - .15), (.13, y - .008, t - .15), (.128, y - .008, t - .13), (.112, y - .008, t - .13)], (.24, .18, .11))
    elif name == "plant":
        gathered(s, x0 - .004, x0 + w * .17, z0, z1, y + .05, 4, .014, hem=0, white=(.52, .51, .47))
        for k, (px, rr, hh) in enumerate(((x0 + w * .66, .058, .105), (x0 + w * .30, .045, .085))):
            pot(s, px, y + .055, z0, rr, hh, ((.36, .14, .07), (.42, .41, .37))[k])
            for i in range(15 if k == 0 else 10):
                a = r.uniform(0, TAU)
                lift, far = (r.uniform(.16, .40), r.uniform(.05, .17)) if k == 0 else (r.uniform(.07, .19), r.uniform(.05, .13))
                g = r.uniform(.75, 1.25)
                with s.m.part(f"leaf{k}.{i}"):
                    leaf_blade(s, (px + math.cos(a) * .012, y + .055, z0 + hh), (px + math.cos(a) * far, y + .055 + math.sin(a) * .045, z0 + hh + lift), .034 if k == 0 else .024, tuple(c * g for c in ((.070, .145, .040), (.10, .17, .07))[k]), sag=lift * .16)
    elif name == "lamp":                                    # a paper globe on its wire
        cx, cz, rr, yy = x0 + w * .58, z0 + h * .70, .115, .17
        rings = [(.0, 1.0), (.5, .87), (.87, .5), (1.0, .0)]
        n = 10
        at = lambda i, q: V((cx + math.cos(i / n * TAU) * rr * q[0], yy - rr * .8 * q[1], cz + math.sin(i / n * TAU) * rr * q[0] * .92))
        nn = lambda i, q: V((math.cos(i / n * TAU) * q[0], -q[1] - .05, math.sin(i / n * TAU) * q[0])).normalized()
        c = (.58, .54, .44)
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                f = [(i, b), (i + 1, b), (i + 1, a), (i, a)] if a[0] else [(i, b), (i + 1, b), (i, a)]
                s.see([at(*q) for q in f], c, normals=[nn(*q) for q in f])
        s.see([(cx - .002, yy, cz + rr * .9), (cx + .002, yy, cz + rr * .9), (cx + .002, yy, z1), (cx - .002, yy, z1)], .03)
        gathered(s, x1 - w * .24, x1 + .004, z0, z1, y, 6, .017, hem=.0, white=(.56, .55, .51))
    elif name == "drape":
        gathered(s, x0 - .004, x0 + w * .30, z0, z1, y + .012, 5, .022, hem=0, white=(.34, .17, .10), thin=.6)
        gathered(s, x1 - w * .24, x1 + .004, z0, z1, y + .012, 4, .022, hem=0, white=(.34, .17, .10), thin=.6)
        gathered(s, x0, x1, z0, z0 + h * .30, y - .006, full(.055), .012, hem=.03, thin=.66)
    elif name == "flat":                                    # only five centimetres deep: for dormers and closed walls
        yb = Y_BACK + .030
        s.see([(x0, yb, z0), (x1, yb, z0), (x1, yb, z1), (x0, yb, z1)], [.16, .12, .09, .11])
        gathered(s, x0 - .004, x0 + w * .34, z0 - .05, z1 + .004, y - .006, full(.10), .015)
        gathered(s, x1 - w * .29, x1 + .004, z0 - .05, z1 + .004, y - .006, full(.12), .015)
    if name not in ("net", "half"):
        handle(s, 1 if v % 2 else -1)


def ajar(s, which):
    """The room behind a window with an open wing: the curtains hang behind the closed ones, one moves in the draught."""
    L = s.L
    room(s, light=1.15, deep=.28)
    z0, z1 = L.z0, L.z1
    for i, w in enumerate(L.wings):
        if i == which or w["hinge"] == "b":
            continue
        gathered(s, w["x0"] + .004, w["x0"] + (w["x1"] - w["x0"]) * .72, z0 - .002, L.bar[0] if L.bar else z1, Y_BACK + .035, 6, .016)
    w = L.wings[which]
    if w["hinge"] != "b":                                   # a net curtain behind, moved by the wind
        gathered(s, w["x1"] - (w["x1"] - w["x0"]) * .45, w["x1"] - .01, z0 + .01, z1, .235, 5, .018, hem=0)
    else:
        gathered(s, L.x0 + .01, L.x0 + (L.x1 - L.x0) * .3, z0 + .01, z1, .245, 5, .016, hem=0)


def glass_model(name, de, en, size, lay, opens):
    """Variants 0 to 8: the looks behind closed wings; after them one for every way the frame stands open."""
    def build(m, v):
        easy(m, .25)
        m.reach = .05
        L = Lay(**lay)
        s = Seen(m, L, seed=hash_(name) + v * 7)
        with m.part("size"):
            span(L.W, L.H, m)
        with m.part("room"):
            if v < len(LOOKS):
                look(s, v)
            else:
                ajar(s, opens[v - len(LOOKS)][0])
    model(name, de, en, "town", [size[0], size[1], .56], variants=len(LOOKS) + len(opens), tris=(20, 900))(build)


def hash_(t):
    n = 5
    for c in t:
        n = (n * 131 + ord(c)) % 100003
    return n


glass_model("rwGlass", "Blick ins Flügelfenster", "View through the casement", (.85, 1.3), dict(W=.85, H=1.3), [(1, 27)])
glass_model("rwGlassLarge", "Blick ins Flügelfenster, groß", "View through the casement, large", (1.0, 1.55), dict(W=1.0, H=1.55), [(1, 27)])
glass_model("rwGlassSmall", "Blick ins Flügelfenster, klein", "View through the casement, small", (.6, .9), dict(W=.6, H=.9, bars=1), [(1, 27)])
glass_model("rwGlassTop", "Blick ins Fenster mit Oberlicht", "View through the window with top light", (.85, 1.45), TOP, [(0, 24), (1, 9)])
glass_model("rwGlassTall", "Blick ins hohe Fenster", "View through the tall window", (1.05, 1.7), dict(bars=0, **TALL), [(2, 27)])


# ---- sills -----------------------------------------------------------------------------------------

@model("rwSill", "Fensterbank", "Window sill", "town", [[1, .07, .16], [1, .09, .2], [1, .05, .2]], variants=3, tris=(16, 120))
def sill_board(m, v):
    """Lies under a window, its nose stands out from the wall. 0 wood (strip paint, wants a tint), 1 sandstone, 2 sheet of zinc."""
    easy(m)
    if v == 0:
        rail(m, -.5, .5, [(.08, 0), (-.055, 0), (-.060, .006), (-.066, .006), (-.070, .0), (-.076, .004), (-.08, .014), (-.08, .030), (-.074, .040), (.02, .068), (.08, .07)], lambda p: (.88, .87, .84) if p.z > .03 else (.97, .96, .94))
    elif v == 1:
        rail(m, -.5, .5, [(.1, 0), (-.07, 0), (-.075, .008), (-.085, .008), (-.09, 0), (-.096, .004), (-.1, .012), (-.1, .050), (-.092, .060), (.03, .086), (.1, .09)], lambda p: (.84, .70, .56) if p.z > .05 else (.95, .78, .62), strip="concrete", density=60)
    else:
        rail(m, -.5, .5, [(-.090, .004), (-.1, 0), (-.1, .003), (-.097, .022), (-.094, .026), (.1, .05)], lambda p: (.98, 1, 1), strip="concrete", density=30, ends=False)
        for x, k in ((-.5, 1), (.485, 1)):                  # the ends are turned up against the plaster
            stile(m, .012, .05, [(x, .1), (x, -.088), (x + .015, -.088), (x + .015, .1)], .85, strip="concrete", density=30)


# ---- shutters --------------------------------------------------------------------------------------
# Wood and iron are two meshes of the same size, so that the colour of the shutter does not stain the iron.
# The back of both is the wall (y = .045); the shutter hangs 3 cm in front of it.

S_W, S_H, S_BACK, S_WALL = .43, 1.3, .010, .045
S_FACE = (-.026, -.026, -.014)                              # the front of stiles or boards
S_BATTENS = (.16, S_H - .25)


@model("rwShutter", "Klappladen", "Shutter", "town", [.43, 1.3, .09], axis="y", variants=6, tris=(60, 560))
def shutter(m, v):
    """Opened against the wall. 0 slats, 1 slats above and a panel below, 2 boards with battens, all with the hinges on the
    left; 3 to 5 the same with the hinges on the right. Wants a tint. The iron is rwShutterIron, same variant, same place."""
    easy(m, .35)
    v %= 3
    W, H, f, b = S_W, S_H, S_FACE[v], S_BACK
    e = .003
    worn = lambda k: soil(k, 0, reach=.16, dirt=.22)
    if v < 2:
        a = .052
        rails = [(0, .085), (.60, .665), (H - .075, H)] if v else [(0, .085), (.62, .68), (H - .075, H)]
        with m.part("stiles"):
            for x0, x1 in ((-W / 2, -W / 2 + a), (W / 2 - a, W / 2)):
                stile(m, 0, H, [(x0, b), (x0, f + e), (x0 + e, f), (x1 - e, f), (x1, f + e), (x1, b)], worn(.97), caps=True)
        with m.part("rails"):                               # they run into the stiles, a hair behind them
            for z0, z1 in rails:
                g = f + .0008
                rail(m, -W / 2 + a - .006, W / 2 - a + .006, [(b, z0), (g + e, z0), (g, z0 + e), (g, z1 - e), (g + e, z1), (b, z1)], worn(.95), ends=False)
        fields = [(rails[i][1], rails[i + 1][0]) for i in range(2)]
        with m.part("slats"):
            for k, (z0, z1) in enumerate(fields):
                x = W / 2 - a
                if v and k == 0:
                    ring(m, -x, x, z0, z1, [(0, f + .004), (.003, f + .012), (.014, f + .016), (.040, f + .016), (.046, f + .013), (.058, f + .006)], worn(.96))
                    for i in range(2):                      # the panel is glued of two boards
                        q0, q1 = (-x + .058) * (1 - i), (x - .058) * i
                        quad(m, [(q0, f + .006, z0 + .058), (q1, f + .006, z0 + .058), (q1, f + .006, z1 - .058), (q0, f + .006, z1 - .058)], worn(.98 - .03 * i), along=(0, 0, 1))
                    continue
                n = round((z1 - z0) / .038)
                for i in range(n):
                    z = z0 + (z1 - z0) * i / n
                    h, t = (z1 - z0) / n * 1.16, .95 + m.vary(.045)
                    q = m.vary(.0012)
                    rail(m, -x - .006, x + .006, [(f + .030, z + .002), (f + .005 + q, z + .000), (f + .003 + q, z + .002), (f + .004 + q, z + .007), (f + .030, z + h)], lambda p, t=t: t if p.y < f + .01 else t * .55, ends=False)
    else:
        cut = [-W / 2, -W / 2 + .098, -W / 2 + .222, -W / 2 + .318, W / 2]      # boards are never of one width
        n, e = 4, .004
        with m.part("tongue"):                              # the joints are closed and full of dirt
            quad(m, [(-W / 2 + .006, f + .0165, .01), (W / 2 - .006, f + .0165, .01), (W / 2 - .006, f + .0165, H - .01), (-W / 2 + .006, f + .0165, H - .01)], .07, along=(0, 0, 1))
        for i in range(n):
            with m.part(f"board{i}"):
                x0, x1 = cut[i] + .0015, cut[i + 1] - .0015
                y = f + .008 + m.vary(.001)
                stile(m, m.rng.uniform(0, .006), H - m.rng.uniform(0, .004), [(x0, b), (x0, y + e), (x0 + e, y), (x1 - e, y), (x1, y + e), (x1, b)], worn(.96 + m.vary(.04)), caps=True)
        with m.part("battens"):
            for z in S_BATTENS:
                rail(m, -W / 2 + .02, W / 2 - .02, [(f + .009, z), (f - .009, z), (f - .012, z + .003), (f - .012, z + .082), (f - .009, z + .085), (f + .009, z + .085)], .95)
    with m.part("size"):
        for x, y, z, q in ((-W / 2, -.045, 0, 1), (W / 2, .045, H, -1)):
            d = .0003 * q
            quad(m, [(x, y, z), (x + d, y + d, z), (x + d, y + d, z + d)], .1)


def iron_at(rng):
    """Wrought iron under old paint: dark grey, a little rust at the edges and where the rain stands."""
    o = rng.uniform(0, 9)
    def f(p):
        t = .5 + .5 * math.sin(p.x * 61 + o) * math.sin(p.z * 47 + o * 2)
        k = .9 + .25 * math.sin(p.z * 90 + p.x * 130 + o)
        return tuple(k * (a + (c - a) * max(0, t - .72) * 2.2) for a, c in zip((.066, .064, .066), (.12, .062, .032)))
    return f


def strap(m, a, ha, b, hb, y, t, tone, tip=None):
    """Flat iron from x = a to x = b (a < b), ha and hb half its width there, t thick, on the wood at y. tip: the end that is pointed."""
    e = .0014
    f = y - t
    L = lambda yy, k, d: ((a[0], yy, a[1] + k * (ha - d)), (b[0], yy, b[1] + k * (hb - d)))
    sweep(m, [L(y, -1, 0), L(f + e, -1, 0), L(f, -1, e), L(f, 1, e), L(f + e, 1, 0), L(y, 1, 0)], tone)
    for p, h, s in ((a, ha, -1), (b, hb, 1)):
        n = s == tip
        if n:                                               # a small leaf at the end
            q = [(p[0], f, p[1] - h), (p[0] + s * h * 1.1, f, p[1] - h * 1.15), (p[0] + s * h * 3.4, f + .0005, p[1]), (p[0] + s * h * 1.1, f, p[1] + h * 1.15), (p[0], f, p[1] + h)]
            quad(m, q if s > 0 else q[::-1], tone)
        else:
            q = [(p[0], y, p[1] - h), (p[0], f, p[1] - h), (p[0], f, p[1] + h), (p[0], y, p[1] + h)]
            quad(m, q[::-1] if s > 0 else q, tone, along=(0, 0, 1))


def nail(m, x, y, z, r, tone=(.10, .097, .095)):
    """A flat round head."""
    n = 6
    rim = [(V((x + math.cos(i / n * TAU) * r, y, z + math.sin(i / n * TAU) * r)), V((math.cos(i / n * TAU), -.7, math.sin(i / n * TAU))).normalized()) for i in range(n)]
    top = (V((x, y - r * .5, z)), V((0, -1, 0)))
    for i in range(n):
        a, b = rim[i], rim[(i + 1) % n]
        f = [a, b, top]
        if (b[0] - a[0]).cross(top[0] - a[0]).y > 0:
            f = [b, a, top]
        quad(m, [p for p, _ in f], tone, normals=[q for _, q in f])


@model("rwShutterIron", "Beschläge am Klappladen", "Ironwork of a shutter", "town", [.43, 1.3, .09], axis="y", variants=6, tris=(60, 620))
def shutter_iron(m, v):
    """Hinges, pins in the wall and the catch below for rwShutter of the same number. Angle irons on the corners of a slatted
    shutter, long straps on the battens of boards. No tint."""
    easy(m, .2)
    s, v = (-1, 1)[v // 3], v % 3                           # the side of the hinges
    W, H = S_W, S_H
    y = S_FACE[v] - (.012 if v == 2 else 0)
    iron = iron_at(m.rng)
    edge = s * (W / 2 + .004)
    bands = [z + .0425 for z in S_BATTENS] if v == 2 else [.0425, H - .0375]
    with m.part("bands"):
        for k, z in enumerate(bands):
            z += m.vary(.002)
            far = s * (W / 2 - (.31 if v == 2 else .135))
            ha, hb = (.017, .0095) if v == 2 else (.013, .0115)
            p, q = ((far, z), (edge, z)) if s > 0 else ((edge, z), (far, z))
            strap(m, p, hb if s > 0 else ha, q, ha if s > 0 else hb, y, .0045, iron, (-s) if v == 2 else None)
            for d in ((.045, .135, .225, .292) if v == 2 else (.040, .080, .120)):
                nail(m, s * (W / 2 - d), y - .0045, z + m.vary(.002), .0055)
            if v < 2:                                       # the other leg of the angle runs along the stile
                up = 1 if k == 0 else -1
                xs = s * (W / 2 - .026)
                z0, z1 = sorted((z + up * .008, z + up * .175))
                h, e, f = .0125, .0014, y - .0045
                stile(m, z0, z1, [(xs - h, y), (xs - h, f + e), (xs - h + e, f), (xs + h - e, f), (xs + h, f + e), (xs + h, y)], iron, caps=True)
                for d in (.07, .115, .16):
                    nail(m, xs, y - .0045, z + up * d, .0055)
    with m.part("pins"):                                    # rolled eye, pin, and the plate that holds it in the wall
        for z in bands:
            round_bar(m, (edge, y + .004, z - .019), (edge, y + .004, z + .019), .0085, iron, 9, "paint")
            round_bar(m, (edge, y + .004, z + .019), (edge, y + .004, z + .030), .0055, iron, 7, "paint")
            round_bar(m, (edge, y + .004, z - .036), (edge, y + .004, z - .019), .0068, iron, 7, "paint")
            round_bar(m, (edge, y + .004, z - .030), (edge, S_WALL, z - .030), .0062, iron, 7, "paint", caps=False)
            strap(m, (edge - .016, z - .030), .030, (edge + .016, z - .030), .030, S_WALL, .004, iron)
            for d in (-.019, .019):
                nail(m, edge, S_WALL - .004, z - .030 + d, .0045)
    with m.part("catch"):                                   # turns over the lower corner and holds the shutter open
        x, z, f = -s * (W / 2 + .006), .060, S_FACE[v] - .004
        round_bar(m, (x, f, z), (x, S_WALL, z), .006, iron, 7, "paint", caps=False)
        h = .008
        stile(m, z - .046, z + .050, [(x - h, f + .002), (x - h, f - .003), (x - h + .0014, f - .0045), (x + h - .0014, f - .0045), (x + h, f - .003), (x + h, f + .002)], iron, caps=True)
        nail(m, x, f - .0045, z, .0065)
    with m.part("size"):
        for x, yy, z, q in ((-W / 2, -.045, 0, 1), (W / 2, .045, H, -1)):
            d = .0003 * q
            quad(m, [(x, yy, z), (x + d, yy + d, z), (x + d, yy + d, z + d)], .1)


# ---- flower box ------------------------------------------------------------------------------------
# Everything is cut from real shapes and not from pictures of plants: the edges stay smooth from far away.

LIGHTER = 1.45                                              # the kit brightens the whole box by this
LEAF_COLOUR = (.209, .274, .146)                            # the middle of the big leaf on the sheet


def dye(c, base):
    return tuple(min(1, q / (b * LIGHTER)) for q, b in zip(c, base))


def leaf(m, at, n, up, size, colour, rng, cup=.10):
    """A round geranium leaf with a wavy rim, its veins from the sheet; `at` is its middle."""
    n, up = V(n).normalized(), V(up)
    up = (up - n * up.dot(n)).normalized()
    side = up.cross(n)
    cx, cy, c = CELLS["crop"][0]
    K, turn = 7, rng.uniform(0, 1)
    pts, uvs, tones, ns = [], [], [], []
    for i in range(K):
        a = (i + turn) / K * TAU
        x, y = math.cos(a), math.sin(a)
        r = size / 2 * (rng.uniform(.88, 1.10) - (.16 if y < -.86 else 0))           # the notch where the stalk comes in
        pts.append(V(at) + (side * x + up * y) * r + n * size * (cup + (.045 if i % 2 else -.045)))
        uvs.append(((cx + c * (.5 + .36 * x)) / WIDTH, 1 - (LEAVES_TOP + cy + c * (.5 - .36 * y)) / HEIGHT))
        k = (.80 + .22 * y) * rng.uniform(.9, 1.1)
        tones.append(dye([q * k for q in colour], LEAF_COLOUR))
        ns.append((n + (side * x + up * y) * -.45 * (1 if cup > 0 else -1) + V((0, 0, .25))).normalized())
    m.face(pts, uvs, tones, 0, ns)


def bloom_uv(rng):
    u, v = rng.uniform(200, 1800), rng.uniform(10, 140)
    return lambda i: ((u + (0, 3, 1)[i]) / WIDTH, 1 - (STRIPS["plaster"][0] + v + (0, 1, 3)[i]) / HEIGHT)


def umbel(m, at, n, r, colour, rng, foot=None, count=20, dry=0):
    """A head of geranium blossoms: half a ball of little five-petalled blossoms, deep red in the gaps, on its own stalk."""
    n = V(n).normalized()
    a = n.cross(V((.31, .9, .29))).normalized()
    b = n.cross(a)
    at = V(at)
    if foot is not None:
        foot = V(foot)
        d = at - foot
        s = d.cross(V((0, -1, .2)))
        s = (s.normalized() if s.length > 1e-5 else V((1, 0, 0))) * .0021
        g = dye((.085, .125, .040), CLOTH)
        uv = bloom_uv(rng)
        f = [foot - s, foot + s, at + s * .8, at - s * .8]
        m.face(f, [uv(0), uv(1), uv(2), uv(0)], [tuple(q * .5 for q in g)] * 2 + [g] * 2, 0, [V((0, -.8, .6))] * 4)
    uv = bloom_uv(rng)
    deep = dye([q * .58 for q in colour], CLOTH)
    R = [at + (a * math.cos(i / 5 * TAU) + b * math.sin(i / 5 * TAU)) * r * .90 - n * r * .22 for i in range(5)]
    for i in range(5):
        p, q = R[i], R[(i + 1) % 5]
        m.face([p, q, at + n * r * .80], [uv(0), uv(1), uv(2)], deep, 0, [(p - at).normalized(), (q - at).normalized(), n])
    for i in range(count):
        h = 1 - (i + .4) / count * 1.22
        w = i * 2.39996 + rng.uniform(-.25, .25)
        o = math.sqrt(max(0, 1 - h * h))
        d = (a * math.cos(w) + b * math.sin(w)) * o + n * h
        p = at + (d - n * (d.dot(n) * .14)) * r * rng.uniform(.93, 1.06)
        q = (d + V((rng.gauss(0, .2), rng.gauss(0, .2), rng.gauss(0, .2)))).normalized()
        u = q.cross(V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
        t = q.cross(u)
        k = rng.uniform(.80, 1.08) * (.72 + .28 * min(1, (h + .25) * 1.2))
        c = [x * k for x in colour]
        if dry and rng.random() < dry:
            c = (.20 * k, .085 * k, .035 * k)
        s = r * rng.uniform(.36, .43)
        light = (d * .85 + q * .35 + V((0, 0, .2))).normalized()
        star = [p + (u * math.cos(x) + t * math.sin(x)) * s * rng.uniform(.88, 1.08) - q * s * .18 for x in (j / 5 * TAU for j in range(5))]     # five petals
        if (star[1] - star[0]).cross(star[2] - star[0]).dot(q) < 0:
            star = star[::-1]
        m.face(star, [uv(0), uv(1), uv(2), uv(1), uv(2)], [dye([x * z for x in c], CLOTH) for z in (1, .86, 1.06, .90, 1.0)], 0, [light] * 5)


REDS = [
    ((.72, .030, .016), (.64, .022, .014), (.78, .065, .030)),          # scarlet
    ((.80, .20, .36), (.84, .40, .54), (.66, .10, .24)),                # pink
    ((.72, .030, .016), (.80, .27, .42), (.84, .80, .76)),              # mixed with white
    ((.36, .008, .022), (.44, .012, .028), (.27, .006, .016)),          # dark red
]
F_SIZE = [[1, .56, .42], [1, .57, .42], [1, .47, .38], [1, .71, .42]]


@model("rwFlowers", "Geranien im Kasten", "Geranium box", "town", F_SIZE * 2 + [F_SIZE[2]], variants=9, material="sheet-cut", tris=(250, 2900))
def geraniums(m, v):
    """Along x, the wall is behind it at y+. 0 scarlet, 1 pink, 2 mixed and upright, 3 dark red, hanging far down; 4 to 7 the same
    with fewer heads and looser, 8 only green. The kit brightens with 1.45."""
    thin, green = 4 <= v < 8, v == 8
    v = 2 if green else v % 4
    easy(m, .32)
    m.reach = .07
    rng = m.rng
    hang = (.20, .22, .10, .36)[v]
    bz = hang + .0                                          # lower edge of the box
    size = F_SIZE[v][1]
    D = F_SIZE[v][2] / 2
    y0, y1, h = D - .20, D - .025, .145                     # the box stands close to the wall
    body = ((.44, .17, .085), (.28, .27, .25), (.17, .11, .07), (.44, .17, .085))[v]
    with m.part("box"):
        s = dict(strip="plaster", density=50)
        rail(m, -.485, .485, [(y1, bz), (y0 + .016, bz), (y0 + .006, bz + h * .80), (y0 - .004, bz + h * .82), (y0 - .004, bz + h - .003), (y0, bz + h), (y0 + .012, bz + h), (y0 + .016, bz + h - .012)], lambda p: tuple(c * (.72 + .28 * (p.z - bz) / h) for c in body), **s)
        quad(m, [(-.48, y0 + .015, bz + h - .014), (.48, y0 + .015, bz + h - .014), (.48, y1, bz + h - .014), (-.48, y1, bz + h - .014)], (.075, .052, .034), strip="plaster")
    with m.part("iron"):
        for x in (-.32, .32):
            rail(m, x - .011, x + .011, [(y1, bz - .006), (y0 - .004, bz - .006), (y0 - .010, bz - .002), (y0 - .010, bz + h * .55), (y0 - .006, bz + h * .55)], (.07, .068, .07), ends=False)
    top = bz + h
    line = [(y1 - .01, top + .10), (y0 + .09, top + .155), (y0 + .01, top + .10), (y0 - .055, top - .02), (y0 - .065, top - .02 - hang * .45), (y0 - .045, top - .05 - hang * .86)]
    if v == 2:
        line = [(y1 - .01, top + .12), (y0 + .09, top + .165), (y0 + .01, top + .125), (y0 - .035, top + .04), (y0 - .045, top - .02), (y0 - .020, top - .07)]

    def skin(a):
        """From the back over the crown to the front and down: place and direction outwards."""
        q = a * (len(line) - 1)
        i = min(int(q), len(line) - 2)
        t = q - i
        p, r_ = line[i], line[i + 1]
        d = (r_[0] - p[0], r_[1] - p[1])
        return p[0] + d[0] * t, p[1] + d[1] * t, V((0, d[1], -d[0])).normalized()

    wave = [rng.uniform(.0, TAU) for _ in range(4)]         # some plants are bigger than others, and there are gaps between them
    full = lambda x: .80 + (.24 if not thin else .32) * math.sin(x * 9 + wave[0]) + .12 * math.sin(x * 21 + wave[1])

    def place(a, x, out):
        y, z, n = skin(a)
        k = full(x)
        c = V((x, y0 + .06, top))
        p = c + (V((x, y, z)) - c) * (k if a > .25 else .6 + .4 * k) + n * out
        end = max(0, abs(x) - .40) / .10
        n = (n + V((math.copysign(end * .8, x), 0, 0)) + V((rng.gauss(0, .22), rng.gauss(0, .12), rng.gauss(0, .2)))).normalized()
        return p, n

    def keep(p, r):
        return V((max(-.5 + r, min(.5 - r, p.x)), min(D - .03, max(p.y, -D + r)), min(size - r, max(r, p.z))))

    with m.part("dark"):                                    # leaves in the shade: nobody looks through the plant
        cols, rows = 7, [0, .2, .42, .62]
        net = [[V((x, *place(a, x, -.085 + .012 * math.sin(i * 2.3 + a * 9))[0].yz)) for i in range(cols + 1) for x in (-.42 + .84 * i / cols,)] for a in rows]
        cx, cy, c = CELLS["crop"][0]
        uv = lambda u, w: ((cx + c * (.27 + .05 * u)) / WIDTH, 1 - (LEAVES_TOP + cy + c * (.42 - .05 * w)) / HEIGHT)
        for j, (A, B) in enumerate(zip(net, net[1:])):
            k = (.9, .8, .6)[j]
            for i in range(cols):
                n = (V(A[i + 1]) - V(B[i])).cross(V(A[i]) - V(B[i + 1])).normalized()
                n = n if n.y < .2 else -n
                m.face([B[i], B[i + 1], A[i + 1], A[i]], [uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1)], dye((.030 * k, .066 * k, .018 * k), LEAF_COLOUR), 0, [(n + V((0, 0, .4))).normalized()] * 4)
    count = (150, 150, 136, 172)[v] - (26 if thin else 0)
    for i in range(count):                                  # from the deep and dark ones to those in the light
        deep = i < count * .36
        a = ((i * .618034 + rng.uniform(0, .06)) % 1) * (.66 if deep else .96) + .01
        x = rng.uniform(-.455, .455)
        out = rng.uniform(-.060, -.030) if deep else rng.uniform(-.020, .018)
        p, d = place(a, x, out)
        s = rng.uniform(.060, .088) * (1 - .30 * max(0, a - .7) / .3)
        g = rng.uniform(.75, 1.2) * (.50 if deep else 1)
        c = (.060, .138, .032) if rng.random() < .78 else (.110, .185, .042)
        u = V((rng.gauss(0, .8), rng.gauss(0, .3), 1 if rng.random() < .55 else -.6))
        with m.part(f"leaf{i}"):
            leaf(m, keep(p, s / 2), d + V((rng.gauss(0, .30), -.1, rng.gauss(0, .30) + .25)), u, s, [q * g for q in c], rng, rng.choice((-.10, .08, .12)))
    if not green:
        reds = REDS[v]
        heads = (17, 16, 15, 20)[v] - (7 if thin else 0)
        for i in range(heads + 3):
            bud = i >= heads
            a = .04 + .80 * ((i * .618034 + rng.uniform(-.05, .05)) % 1)
            x = -.43 + .86 * ((i + rng.uniform(.1, .9)) / heads if not bud else rng.random())
            out = rng.uniform(.030, .062) if not bud else rng.uniform(.04, .07)
            p, d = place(a, x, out)
            r = (rng.uniform(.036, .048) if not bud else .016) * (.94 if v == 3 else 1)
            p = keep(p, r * 1.05)
            d = (d + V((0, -.15, .55 if a < .6 else .30))).normalized()
            c = reds[0 if rng.random() < .6 else rng.randrange(3)] if v != 2 else reds[0 if x < -.14 else 1 if x < .17 else 2]
            with m.part(f"head{i}"):
                umbel(m, p, d, r, c if not bud else (.20, .16, .05), rng, p - d * .085 - V((0, -.02, .035)), 23 if not bud else 5, .5 if not bud and rng.random() < .12 else 0)
    with m.part("size"):
        span(1, size, m, D)


# ---- slates ----------------------------------------------------------------------------------------
# Old German slating: the courses run from the main roof in a hollow curve up to the cheek and around the little roof. All
# slates lie on one smooth surface, a dark skin under them, and the hollow dives under the slates of the main roof, so that
# its outline is where both meet. Made for a roof that climbs 1.4 m per metre; the kit draws it out in the depth for
# other pitches, for a slope stays a slope. The colours are the real ones of the roof: no tint needed.

CLIMB = 1.4


class Skin:
    """The surface the slates lie on. at(z, t): t 0..1 along the cheek, 1..2 through the hollow."""

    def __init__(self, side, xc, R, y0=0.0, climb=CLIMB, sink=.036):
        self.side, self.xc, self.R, self.y0, self.climb, self.sink = side, xc, R, y0, climb, sink

    def shape(self, z):
        yb = z / self.climb + self.sink
        r_ = max(.0, min(self.R, (yb - self.y0) * .85))
        return yb - r_ - self.y0, r_

    def at(self, z, t):
        a, r_ = self.shape(z)
        c = self.xc(z)
        if t <= 1:
            x, y = c, self.y0 + a * t
        else:
            w = min(t - 1, 1) * math.pi / 2
            x, y = c + r_ - r_ * math.cos(w), self.y0 + a + r_ * math.sin(w)
        return V((self.side * x, y, z))

    def length(self, z):
        a, r_ = self.shape(z)
        return a + r_ * math.pi / 2

    def t_of(self, z, l):
        a, r_ = self.shape(z)
        return l / a if l < a else 1 + min(1, (l - a) / max(1e-6, r_ * math.pi / 2))

    def normal(self, z, t):
        e = .004
        lo, hi = (t, t + e) if t < e else (t - e, t) if t > 2 - e else (t - e, t + e)
        u = self.at(z, hi) - self.at(z, lo)
        v = self.at(z + e, t) - self.at(z - e, t)
        n = u.cross(v)
        out = V((self.side, -.9, .9))
        if n.length < 1e-12:
            return out.normalized()
        n.normalize()
        return n if n.dot(out) > 0 else -n


GRAIN = 420                                                 # points of the picture per metre of slate
STONE_W, STONE_H = WIDTH - 120, max(3, STRIPS["concrete"][1] - 2 - .13 * GRAIN)
STONE = (.475, .458, .419)                                  # the rough strip: gives the slates their grain
SLATE = [(.062, .065, .068), (.056, .058, .061), (.072, .075, .078), (.050, .052, .055), (.068, .068, .064), (.063, .063, .069), (.060, .063, .066), (.066, .069, .072), (.061, .066, .062), (.073, .069, .062)]


def slate_colour(rng):
    c, q = rng.choice(SLATE), rng.random()
    k = rng.uniform(.82, 1.18) * (1.6 if q < .06 else 1.25 if q < .13 else .76 if q < .24 else 1)
    return tuple(1.32 * x * k / b for x, b in zip(c, STONE))      # brighter: the rough strip has less sheen than the roof


def courses(m, skin, zs, rng, wide=(.105, .140), rise=.045, tilt=1.3):
    """Course by course. Every slate lies with its upper end on the skin and with its lower end on the course below."""
    H_ = zs[1] - zs[0]
    lift_of = lambda t: rise * (1 - min(1, t / 1.9)) ** 2     # towards the front the courses climb a little
    for k in range(len(zs) - 1):
        z, h = zs[k], zs[k + 1] - zs[k]
        total = skin.length(z)
        flat = skin.shape(z)[0]
        cuts = [0.0]
        while cuts[-1] < total - .02:
            w = rng.uniform(*wide) * (1.22 if cuts[-1] < flat - .1 else 1)
            if len(cuts) == 1:
                w *= rng.uniform(.5, 1)
            cuts.append(min(total, cuts[-1] + w))
            if total - cuts[-1] < .045:
                cuts[-1] = total
        for l0, l1 in zip(cuts, cuts[1:]):
            t0, t1 = skin.t_of(z, l0), skin.t_of(z, l1)
            w = l1 - l0
            if t0 > 1.93:
                continue
            top = h * 1.16
            drop = rng.uniform(-.003, .003)
            a, b = math.radians(rng.gauss(0, tilt)), math.radians(rng.gauss(0, tilt))

            def point(u, q):
                """u across 0..1, q metres above the line of the course. Returns place and normal."""
                t = t0 + (t1 - t0) * u
                zz = max(.002, z + lift_of(t) + q)
                n = skin.normal(zz, t)
                p = skin.at(zz, t) + n * (.0095 * (1 - max(0, q) / top) + .0015 + .0016 * u)
                side = V((-n.y, n.x, 0)).normalized()
                return p, (n + side * a + V((0, 0, 1)) * b).normalized(), n

            r = min(w, .13)
            low = [(0, .13 * r), (.26, 0), (.74, .01 * r), (1, .21 * r)]
            low = [point(u, q + drop + rng.uniform(-.0012, .0012)) for u, q in low]
            up = [point(0, top), point(1, top)]
            c = slate_colour(rng)
            tone = {0: tuple(q * 1.10 for q in c), 1: tuple(q * .74 for q in c)}
            su, sv = rng.uniform(20, STONE_W), rng.uniform(2, STONE_H)
            d = (low[3][0] - low[0][0]).normalized()
            e = low[2][2].cross(d)
            o = low[0][0]
            uv = lambda p: ((su + max(-.01, min(.2, (p - o).dot(d))) * GRAIN) / WIDTH, 1 - (STRIPS["concrete"][0] + sv + min(.13, abs((p - o).dot(e))) * GRAIN) / HEIGHT)
            faces = [([low[0], low[1], up[0]], [0, 0, 1]), ([low[1], low[2], up[1], up[0]], [0, 0, 1, 1]), ([low[2], low[3], up[1]], [0, 0, 1])]
            for f, s in faces:
                if (f[1][0] - f[0][0]).cross(f[2][0] - f[0][0]).dot(low[2][2]) < 0:
                    f, s = f[::-1], s[::-1]
                if (f[1][0] - f[0][0]).cross(f[2][0] - f[0][0]).length > 1e-6:
                    m.face([q[0] for q in f], [uv(q[0]) for q in f], [tone[i] for i in s], 0, [q[1] for q in f])
            for p, q in zip(low, low[1:]):                   # the broken edge
                f = [p[0] - p[2] * .0075, q[0] - q[2] * .0075, q[0], p[0]]
                if (f[1] - f[0]).cross(f[2] - f[0]).dot(up[0][0] - low[0][0]) > 0:
                    f = f[::-1]
                quad(m, f, tuple(x * .62 for x in c), even=True)
    ts = [0, .5, 1, 1.25, 1.5, 1.75, 2]                      # the dark skin under them
    rows = [zs[0] - .012] + zs[2:-1:2] + [zs[-1] + lift_of(0)]
    for z, z1 in zip(rows, rows[1:]):
        for t0, t1 in zip(ts, ts[1:]):
            f = [skin.at(q, t) - skin.normal(q, t) * .005 for q, t in ((z, t0), (z, t1), (z1, t1), (z1, t0))]
            f = [p for i, p in enumerate(f) if all((p - o).length > 4e-4 for o in f[:i])]
            if len(f) < 3 or (f[1] - f[0]).cross(f[2] - f[0]).length < 1e-6:
                continue
            n = skin.normal((z + z1) / 2, (t0 + t1) / 2)
            quad(m, f if (f[1] - f[0]).cross(f[2] - f[0]).dot(n) > 0 else f[::-1], (.020, .021, .022), even=True)


def front_edge(m, skin, zs, thick=.012, up=.045):
    """Closes the slates towards the front, where one would look in under them."""
    for z, z1 in zip(zs[::2], zs[2::2] + ([zs[-1] + up] if len(zs) % 2 == 0 else [])):
        a, b = skin.at(z, 0), skin.at(z1, 0)
        na, nb = skin.normal(max(z, .01), 0), skin.normal(z1, 0)
        f = [a - na * .010, a + na * (thick - .006), b + nb * (thick - .006), b - nb * .010]
        quad(m, f if (f[1] - f[0]).cross(f[2] - f[0]).y < 0 else f[::-1], (.038, .040, .042), along=b - a)


DORMERS = [dict(W=1.10, wins=((0, .80),), q=42), dict(W=1.56, wins=((-.35, .62), (.35, .62)), q=38)]
D_SILL, D_HEAD, D_EAVE, D_OVER, D_NOSE = .20, 1.28, 1.40, .11, .15


def dormer_roof(d):
    t = math.tan(math.radians(d["q"]))
    top = D_EAVE + (d["W"] / 2 + .012) * t + .03
    return t, top


def depth_of(d):
    return D_NOSE + dormer_roof(d)[1] / CLIMB + .02


def _slate_size(d):
    return [d["W"] + 2 * (D_OVER + .36 + .17), round(dormer_roof(d)[1] + .045, 3), round(depth_of(d) + .01, 3)]


@model("rwDormerSlate", "Gaube, Schiefer", "Dormer, slates", "town", [_slate_size(d) for d in DORMERS], variants=2, tris=(500, 6000))
def dormer_slate(m, v):
    """Cheeks, hollow curves and roof of a dormer, for a main roof of 54 degrees; depth times 1.4 / tan(pitch) for others."""
    easy(m, .10)
    d = DORMERS[v]
    rng = m.rng
    t, top = dormer_roof(d)
    W = d["W"]
    eave = top - (W / 2 + D_OVER) * t
    n = 13
    low = [.015 + (D_EAVE - .035) * i / n for i in range(n + 1)]
    n = round((top - eave) / (.100 * math.sin(math.atan(t))))
    high = [eave + (top - .012 - eave) * i / n for i in range(n + 1)]
    for s in (-1, 1):
        with m.part(f"cheek{s}"):
            a = Skin(s, lambda z: W / 2 + .002, .36)
            courses(m, a, low, rng)
            front_edge(m, a, low)
        with m.part(f"roof{s}"):
            a = Skin(s, lambda z: max(.0, (top - z) / t), .30, -D_NOSE)
            courses(m, a, high, rng, rise=0)
            front_edge(m, a, high, .015, 0)
        with m.part(f"soffit{s}"):
            x0, x1 = W / 2, W / 2 + D_OVER
            zz = lambda x: top - x * t - .018
            f = [(s * x0, .0, zz(x0)), (s * x1, .0, zz(x1)), (s * x1, zz(x1) / CLIMB, zz(x1)), (s * x0, zz(x0) / CLIMB, zz(x0))]
            quad(m, f if s > 0 else f[::-1], (.05, .046, .042), even=True)
    with m.part("ridge"):                                   # slates bent over the ridge, each one over the next
        y, end = -D_NOSE - .012, top / CLIMB + .02
        while y < end - .05:
            e = min(end, y + .135 * rng.uniform(.9, 1.1))
            c = slate_colour(rng)
            for s in (-1, 1):
                w = .100
                n = V((s * t, 0, 1)).normalized()
                up = lambda x, h: V((s * x, 0, top + h - x * t))
                A, B = V((0, y, 0)), V((0, e + .012, 0))
                f = [A + up(0, .034), B + up(0, .024), B + up(w, .018), A + up(w, .026)]
                quad(m, f if s < 0 else f[::-1], tuple(q * .95 for q in c), along=(0, 1, 0), even=True)
                f = [A + up(0, .034), A + up(w, .026), A + up(w, .016), A + up(0, .024)]
                quad(m, f if s < 0 else f[::-1], tuple(q * .6 for q in c), even=True)
                f = [A + up(w, .026), B + up(w, .018), B + up(w, .009), A + up(w, .016)]
                quad(m, f if s < 0 else f[::-1], tuple(q * .6 for q in c), even=True)
            y = e
    with m.part("lead"):                                    # lead at the foot, dressed over the slates below
        cols = 7
        xs = [-W / 2 - .05 + (W + .10) * i / cols for i in range(cols + 1)]
        ys = [m.vary(.004) for _ in xs]
        k = [(.15 + m.vary(.015)) for _ in xs]
        lines = [(-.030, .004), (-.028, .010), (-.018, .050), (-.006, .088), (-.002, .095)]
        for (ya, za), (yb, zb) in zip(lines, lines[1:]):
            for i in range(cols):
                f = [(xs[i], ya + ys[i], za), (xs[i + 1], ya + ys[i + 1], za), (xs[i + 1], yb + ys[i + 1] * .5, zb), (xs[i], yb + ys[i] * .5, zb)]
                quad(m, f, [(k[i],) * 3, (k[i + 1],) * 3, (k[i + 1] * 1.15,) * 3, (k[i] * 1.15,) * 3], along=(1, 0, 0))
    with m.part("size"):
        w, h, dd = _slate_size(d)
        for a, b, c, q in ((-w / 2, -D_NOSE - .015, 0, 1), (w / 2, dd - D_NOSE - .015, h, -1)):
            e = .0003 * q
            quad(m, [(a, b, c), (a + e, b + e, c), (a + e, b + e, c + e)], .05)


@model("rwDormerWood", "Gaube, Holzwerk", "Dormer, woodwork", "town", [[round(d["W"] + 2 * D_OVER + .02, 3), round(dormer_roof(d)[1] + .01, 3), .30] for d in DORMERS], variants=2, tris=(150, 700))
def dormer_wood(m, v):
    """Posts, sill, head and the little pediment; wants a tint. The window sits 0.045 behind its face."""
    easy(m)
    d = DORMERS[v]
    t, top = dormer_roof(d)
    W, e = d["W"], .004
    wear = soil(.96, 0, reach=.2, dirt=.15)
    edges = [-W / 2] + [x for c, w in d["wins"] for x in (c - w / 2, c + w / 2)] + [W / 2]
    with m.part("posts"):
        for a, b in zip(edges[::2], edges[1::2]):
            stile(m, 0, D_EAVE, [(a, .12), (a, e), (a + e, 0), (b - e, 0), (b, e), (b, .12)], wear)
    with m.part("rails"):
        for c, w in d["wins"]:
            rail(m, c - w / 2 - .003, c + w / 2 + .003, [(.0012, 0), (.0012, D_SILL - .05)], wear, ends=False)
            rail(m, c - w / 2 - .003, c + w / 2 + .003, [(.12, D_HEAD), (.0012 + e, D_HEAD), (.0012, D_HEAD + e), (.0012, D_EAVE)], .95, ends=False)
        rail(m, edges[1] - .05, edges[-2] + .05, [(.02, D_SILL - .052), (-.046, D_SILL - .052), (-.052, D_SILL - .046), (-.060, D_SILL - .050), (-.066, D_SILL - .040), (-.066, D_SILL - .026), (-.058, D_SILL - .018), (.06, D_SILL + .004)], lambda p: .86 if p.z > D_SILL - .03 else .95)
    with m.part("cornice"):                                 # a small moulding carries the pediment
        z = D_EAVE - .05
        rail(m, -W / 2 - .02, W / 2 + .02, [(.0, z), (-.016, z + .004), (-.022, z + .014), (-.022, z + .022), (-.040, z + .036), (-.055, z + .042), (-.058, z + .048), (-.058, z + .064), (-.052, z + .070), (.0, z + .080)], .96)
    under = lambda x: top - abs(x) * t - .012
    with m.part("pediment"):                                # lying boards, each a finger over the one below
        z, n = D_EAVE + .02, 4
        h = (top - .012 - z) / n
        for i in range(n):
            a, b = z + h * i, z + h * (i + 1)
            xa, xb = (top - .012 - a) / t, max(0, (top - .012 - b) / t)
            k = .95 + m.vary(.03)
            f = [(-xa, -.013, a), (xa, -.013, a), (xb, -.003, b), (-xb, -.003, b)] if xb > .01 else [(-xa, -.013, a), (xa, -.013, a), (0, -.003, b)]
            quad(m, f, k, along=(1, 0, 0))
            if i:
                quad(m, [(-xa, -.003, a + .0005), (xa, -.003, a + .0005), (xa, -.013, a), (-xa, -.013, a)], .35, along=(1, 0, 0))
    with m.part("verge"):
        h = .105 / math.cos(math.atan(t))
        x = W / 2 + D_OVER
        y = -D_NOSE + .025
        for s in (-1, 1):
            up = lambda q, k, yy: V((s * q, yy, under(q) - k))
            bands = [(0, y + .03), (0, y + .003), (.003, y), (.030, y), (.036, y + .008), (h - .009, y + .008), (h - .005, y + .010), (h, y + .016), (h, y + .045)]
            L = [(up(x, k, a), up(0, k, a)) for k, a in bands]
            sweep(m, [(b, a) for a, b in L] if s < 0 else L, lambda p: .97 if p.z > D_EAVE + .1 else .90, along=(s, 0, -t))
            f = [up(x, 0, y), up(x, 0, y + .045), up(x, h, y + .045), up(x, h, y)]      # the plumb cut at the eaves
            n = (f[1] - f[0]).cross(f[2] - f[0])
            quad(m, f if n.x * s > 0 else f[::-1], .8, along=(0, 0, 1))
            f = [up(x, .03, y + .04), up(0, .03, y + .04), up(0, .03, .0), up(x, .03, .0)]   # boards below the slates
            n = (f[1] - f[0]).cross(f[2] - f[0])
            quad(m, f if n.z < 0 else f[::-1], .80, along=(0, 1, 0))
    with m.part("size"):
        for a, b, c, q in ((-W / 2 - D_OVER - .01, -.15, 0, 1), (W / 2 + D_OVER + .01, .15, top + .01, -1)):
            e = .0003 * q
            quad(m, [(a, b, c), (a + e, b + e, c), (a + e, b + e, c + e)], .2)


@model("rwCheek", "Wange mit Schieferkehle", "Cheek with slate hollow", "town", [.72, 2.7, 1.08], axis="y", variants=2, tris=(500, 6000))
def cheek(m, v):
    """One side of a cross gable on a steep roof (70 degrees): the courses sweep from the roof up to the wall. 0 on the right, 1 on the left.
    Its flat side is the wall. Height and depth may be drawn out separately for other pitches."""
    easy(m, .10)
    s = (1, -1)[v]
    H, climb = 2.7, 2.7 / 1.04
    n = 26
    zs = [.015 + (H - .055) * i / n for i in range(n + 1)]
    with m.part("slates"):
        a = Skin(s, lambda z: .004, .52, 0, climb, .014)
        courses(m, a, zs, m.rng, (.115, .155), rise=.035)
        front_edge(m, a, zs, up=.035)
    with m.part("size"):
        for a, b, c, q in ((0, -.02, 0, 1), (.72, 1.06, H, -1)):
            e = .0003 * q
            quad(m, [(s * a, b, c), (s * (a + e), b + e, c), (s * (a + e), b + e, c + e)][::s], .05)

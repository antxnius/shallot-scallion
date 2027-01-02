# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Shop fronts, the joinery and everything that hangs on the wall. True sizes, small broken edges.

Painted wood is white on the strip `paint` and gets its colour from the kit. Brass, iron, stone and
cloth bring their own colour. The front looks towards -Y here, +Z in the program.
"""

import math
import os

from toolkit.craft import circle, frame, lathe, pole
from toolkit.finish import model
from toolkit.model import TAU, V

BRASS, IRON, STEEL = (.56, .40, .17), (.075, .072, .070), (.50, .50, .49)      # all on the strip `paint`
GOLD = (.66, .46, .15)


def ease(m, shade=.7, reach=.25, ground=False):
    m.ground, m.reach, m.shade, m.calm = ground, reach, shade, .8
    m.joint("*", "*")
    m.loose.append("*")


def own_size(m, mesh, v):
    """The size in the file is what was built. Nothing is stretched."""
    from toolkit.finish import REGISTRY
    s = REGISTRY[mesh]["size"]
    s = s[v] if isinstance(s[0], list) else s
    def fit(size, limit=.12, fit=m.fit):
        lo, hi = m.bounds()
        if hi.y - lo.y < 3e-4:                                   # flat as paper: a model needs a little depth
            for f in m.faces[::2]:
                f.points = [V((p.x, p.y - .0004, p.z)) for p in f.points]
            lo, hi = m.bounds()
        s[:] = [round(hi.x - lo.x, 4), round(hi.z - lo.z, 4), round(hi.y - lo.y, 4)]
        print(f"   {mesh}.{v} measures {s[0]:.3f} x {s[1]:.3f} x {s[2]:.3f}, drawn at x {lo.x:.3f} {hi.x:.3f} y {lo.y:.3f} {hi.y:.3f} z {lo.z:.3f}")
        return fit((s[0], s[2], s[1]), 9)
    m.fit = fit


def mul(t, k):
    t = t if isinstance(t, tuple) else (t,) * 3
    return tuple(min(1.0, c * k) for c in t) if isinstance(k, (int, float)) else tuple(min(1.0, c * q) for c, q in zip(t, k))


AX = {"x": lambda s, a, b: V((s, a, b)), "y": lambda s, a, b: V((b, s, a)), "z": lambda s, a, b: V((a, b, s))}


def chamfered(a0, a1, b0, b1, c):
    """Outline of a board with broken edges, counter-clockwise."""
    return [(a1, b0 + c), (a1, b1 - c), (a1 - c, b1), (a0 + c, b1), (a0, b1 - c), (a0, b0 + c), (a0 + c, b0), (a1 - c, b0)]


def solid(m, x0, x1, y0, y1, z0, z1, c=.004, tone=1.0, strip="paint", density=80, axis=None, ends="ab", edge=1.05, skip=()):
    """A block with broken edges on all sides. ends: which ends are closed (a low, b high)."""
    d = dict(x=x1 - x0, y=y1 - y0, z=z1 - z0)
    axis = axis or max(d, key=d.get)
    lo, hi, (a0, a1, b0, b1) = dict(x=(x0, x1, (y0, y1, z0, z1)), y=(y0, y1, (z0, z1, x0, x1)), z=(z0, z1, (x0, x1, y0, y1)))[axis]
    c = min(c, (a1 - a0) * .45, (b1 - b0) * .45, (hi - lo) * .45)
    full, small = chamfered(a0, a1, b0, b1, c), chamfered(a0 + c * .8, a1 - c * .8, b0 + c * .8, b1 - c * .8, c * .5)
    put = AX[axis]
    st = ([(lo, small)] if "a" in ends else []) + [(lo + (c if "a" in ends else 0), full), (hi - (c if "b" in ends else 0), full)] + ([(hi, small)] if "b" in ends else [])
    rings = [[put(s, a, b) for a, b in o] for s, o in st]
    f = tone if callable(tone) else (lambda p: tone)
    for grp, k in (({0, 2, 4, 6}, 1.0), ({1, 3, 5, 7}, edge)):
        m.loft(rings, strip, density, tone=lambda i, j, k=k: mul(f(rings[i][j]), k), free=True, skip=(set(range(8)) - grp) | set(skip))
    if "a" in ends:
        m.cap(rings[0][::-1], strip, density, tone=mul(f(rings[0][0]), .97))
    if "b" in ends:
        m.cap(rings[-1], strip, density, tone=mul(f(rings[-1][0]), .97))


def mould(m, axis, outline, lo, hi, tone=1.0, strip="paint", density=80, closed=False, ends=(False, False), skip=(), smooth=35):
    """A planed moulding: an open or closed outline (a, b) drawn along an axis, counter-clockwise as seen from its far end."""
    put = AX[axis]
    rings = [[put(s, a, b) for a, b in outline] for s in (lo, hi)]
    f = tone if callable(tone) else (lambda p: tone)
    m.loft(rings, strip, density, tone=lambda i, j: f(rings[i][j]), closed=closed, skip=skip, smooth=smooth)
    if ends[0]:
        m.cap(rings[0][::-1], strip, density, tone=f(rings[0][0]))
    if ends[1]:
        m.cap(rings[1], strip, density, tone=f(rings[1][0]))


def tube(m, path, r, n=8, tone=1.0, strip="paint", smooth=70, density=90, caps=(True, True), squash=1.0, up=(0, 0, 1)):
    return pole(m, path, r, strip, density, n, tone, smooth, caps, strip, squash, up)


def turned(m, prof, n=14, tone=1.0, strip="paint", smooth=40, centre=(0, 0), density=60):
    """Turned piece from below, closed at the ends by tiny rings."""
    return lathe(m, prof, n, strip, density, "around", tone, smooth, centre)


def arc(cx, cy, r, a0, a1, n):
    return [(cx + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, cy + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * r) for i in range(n + 1)]


def dirt(height=.30, k=(.70, .66, .60)):
    return lambda p, t=1.0: mul(t, tuple(1 - (1 - c) * max(0, 1 - p.z / height) ** 1.5 for c in k))


# ---- joinery ------------------------------------------------------------------------------------------

@model("rlColumn", "Ladensäule", "Shop column", "shop", [.13, 2.6, .13], axis="y", variants=3, tris=(40, 900))
def rl_column(m, v):
    """Between the panes. 0: square with flutes, rings and a block below, 1: turned, 2: plain with broken edges."""
    ease(m)
    wet = dirt(.35)
    H = 2.6
    if v == 2:
        with m.part("post"):
            solid(m, -.065, .065, -.065, .065, 0, H, .007, lambda p: wet(p), axis="z")
        return
    if v == 1:
        with m.part("foot"):
            solid(m, -.065, .065, -.065, .065, 0, .30, .006, lambda p: wet(p))
        with m.part("head"):
            solid(m, -.065, .065, -.065, .065, H - .16, H, .006)
        with m.part("shaft"):
            p = [(.058, .30), (.062, .315), (.058, .335), (.044, .35), (.040, .38), (.046, .42), (.055, .50), (.057, .56), (.050, .64), (.036, .70), (.045, .715), (.045, .735), (.035, .75),
                 (.037, 1.2), (.034, 2.10), (.032, 2.20), (.043, 2.215), (.043, 2.235), (.032, 2.25), (.031, 2.31), (.038, 2.35), (.054, 2.40), (.060, 2.42), (.060, 2.44)]
            turned(m, [(r, z if z < .8 else z) for r, z in p], 14, lambda i, j: wet(V((0, 0, p[i][1]))), smooth=35)
        return
    with m.part("foot"):
        solid(m, -.065, .065, -.065, .06, 0, .24, .005, lambda p: wet(p), axis="z")
    with m.part("foot.ring"):
        mould_box(m, .065, .24, [(0, 0), (.004, .010), (-.004, .024), (-.010, .030)])
    with m.part("shaft"):
        w, d = .052, .052                                       # three flutes on the front, one on each side
        flute = lambda c, r=.0115, n=4: [(c + math.cos(math.radians(180 + 180 * i / n)) * r, -d + math.sin(math.radians(180 * i / n)) * r * .8) for i in range(n + 1)]
        o = [(w, .055), (-w, .055), (-w, -d + .008), (-w + .008, -d)]
        for c in (-.029, 0, .029):
            o += flute(c)
        o += [(w - .008, -d), (w, -d + .008)]
        z = [.27, .30, 1.0, 1.9, 2.30, 2.33]
        rings = [[V((x, y, q)) for x, y in o] for q in z]
        m.loft(rings, "paint", 80, tone=lambda i, j: mul(wet(rings[i][j]), .80 if rings[i][j].y > -d + .004 and abs(rings[i][j].x) < .045 else 1.0), smooth=32, skip={0})
    for k, z in enumerate((.66, 1.96)):                         # the two rings that hold the eye
        with m.part(f"ring{k}"):
            mould_box(m, .053, z, [(0, 0), (.007, .008), (.009, .020), (.004, .030), (.004, .042), (.009, .050), (.007, .062), (0, .070)])
    with m.part("head.ring"):
        mould_box(m, .053, 2.33, [(0, 0), (.004, .012), (.012, .026), (.012, .034)])
    with m.part("head"):
        solid(m, -.065, .065, -.065, .06, 2.364, H, .005, axis="z")


def mould_box(m, half, z, steps, tone=1.0, strip="paint"):
    """A small moulding that runs around a square post. steps: (how far out, height) from below."""
    rings = [[V((x * (half + o), y * (half + o), z + h)) for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1))] for o, h in steps]
    m.loft(rings, strip, 80, grain="around", tone=tone, smooth=38)
    for r, f in ((rings[0][::-1], .8), (rings[-1], 1.0)):
        m.cap(r, strip, 80, tone=f)


BAR = [(.030, 0), (.030, .045), (.004, .045), (-.006, .041), (-.006, .034), (-.022, .030), (-.030, .0225), (-.030, .010), (-.026, 0)]


@model("rlBar", "Rahmenholz", "Frame bar", "shop", [1, .045, .06], variants=1, tris=(8, 60))
def rl_bar(m, v):
    """Slim wood of a shop window: a nosing in front, a rebate for the pane behind it. Turned on end it is a stile."""
    ease(m, .5)
    with m.part("bar"):
        mould(m, "x", BAR, -.5, .5, closed=True, skip={len(BAR) - 1}, smooth=30)


@model("rlRiser", "Brüstung", "Stall riser", "shop", [[.9, .36, .05], [.9, .36, .038], [.9, .36, .05]], variants=3, tris=(20, 320))
def rl_riser(m, v):
    """Below the pane. 0: raised panel in a frame, 1: upright boards with beads, 2: two narrow panels."""
    ease(m, .8)
    W, H, f, b = .9, .36, -.025, .025
    wet = dirt(.20, (.72, .68, .62))
    if v == 1:
        n = 9
        for i in range(n):
            x0, x1 = -W / 2 + W * i / n, -W / 2 + W * (i + 1) / n
            with m.part(f"board{i}"):
                y = f + .012
                o = [(x0, b), (x0, y + .006), (x0 + .005, y), (x1 - .016, y), (x1 - .014, y + .005), (x1 - .011, y + .005), (x1 - .008, y), (x1 - .003, y + .001), (x1, y + .006), (x1, b)]
                t = 1 - m.rng.random() * .06
                mould(m, "z", o, 0, H, lambda p, t=t: wet(p, t))
        return
    rail = .065
    with m.part("rails"):
        solid(m, -W / 2, W / 2, f, b, 0, rail + .015, .004, lambda p: wet(p), axis="x", ends="")
        solid(m, -W / 2, W / 2, f, b, H - rail, H, .004, axis="x", ends="")
    n = 2 if v == 2 else 1
    st = .07
    xs = [-W / 2 + W * i / n for i in range(n + 1)]
    for i, x in enumerate(xs):
        with m.part(f"stile{i}"):
            a, q = max(-W / 2, x - st / 2), min(W / 2, x + st / 2)
            solid(m, a, q, f + .0005, b, rail + .012, H - rail + .003, .003, lambda p: wet(p), axis="z", ends="")
    for i in range(n):
        x0, x1, z0, z1 = xs[i] + st / 2, xs[i + 1] - st / 2, rail + .015, H - rail
        with m.part(f"panel{i}"):
            levels = [(0, f + .001), (.007, f + .010), (.012, f + .012), (.042, f + .010), (.045, f + .004)]
            rings = [[V((x, y, z)) for x, z in ((x0 + e, z0 + e), (x1 - e, z0 + e), (x1 - e, z1 - e), (x0 + e, z1 - e))] for e, y in levels]
            m.loft([r for r in rings], "paint", 80, grain="around", tone=lambda i, j: wet(rings[i][j], (.92, .80, .84, .97, 1.0)[i]), smooth=12)
            m.flat(rings[-1], m.window("paint", 80, .25), 1.0, (1, 0, 0))


@model("rlDoor", "Ladentür", "Shop door", "shop", [.96, 2.14, .05], axis="y", variants=2, tris=(60, 900))
def rl_door(m, v):
    """The leaf of a shop door without its glass. Hinges left. 0: one large pane, 1: panel below, glazing bars above."""
    ease(m)
    W, H, f, b, st = .96, 2.14, -.025, .025, .105
    wet = dirt(.22, (.74, .70, .64))
    low, mid = .24, (0, .86)[v]
    for s in (-1, 1):
        with m.part(f"stile{s}"):
            a, q = sorted((s * W / 2, s * (W / 2 - st)))
            solid(m, a, q, f, b, 0, H, .005, lambda p: wet(p), axis="z")
    for k, (z0, z1) in enumerate([(0, low), (H - .11, H)] + ([(mid, mid + .13)] if v else [])):
        with m.part(f"rail{k}"):
            solid(m, -W / 2 + st - .002, W / 2 - st + .002, f + .0008, b - .0008, z0, z1, .003, lambda p: wet(p), axis="x", ends="")
    x = W / 2 - st
    lights = [(-x, x, low if not v else mid + .13, H - .11)]
    for x0, x1, z0, z1 in lights:                               # bead that holds the pane, inside and outside
        for k, (y, o) in enumerate(((f, 1), (b, -1))):
            with m.part(f"bead{k}"):
                rings = [[V((a, y + o * d, z)) for a, z in ((x0 + e, z0 + e), (x1 - e, z0 + e), (x1 - e, z1 - e), (x0 + e, z1 - e))] for e, d in ((0, .003), (.006, .004), (.014, .014), (.015, .020))]
                m.loft(rings if o > 0 else rings[::-1], "paint", 80, grain="around", tone=.97, smooth=35)
    if v:
        with m.part("panel"):
            for y, o in ((f, 1), (b, -1)):
                rings = [[V((a, y + o * d, z)) for a, z in ((-x + e, low + e), (x - e, low + e), (x - e, mid - e), (-x + e, mid - e))] for e, d in ((0, .002), (.010, .013), (.055, .011), (.060, .004))]
                m.loft(rings if o > 0 else rings[::-1], "paint", 80, grain="around", tone=lambda i, j: (.95, .82, .97, 1)[i], smooth=12)
                m.flat(rings[-1] if o > 0 else rings[-1][::-1], m.window("paint", 80, .6), 1, (0, 0, 1))
        with m.part("bars"):
            z0, z1 = mid + .13, H - .11
            solid(m, -.011, .011, f + .010, b - .010, z0, z1, .004, axis="z")
            for k in (1, 2):
                z = z0 + (z1 - z0) * k / 3
                solid(m, -x, x, f + .0095, b - .0095, z - .011, z + .011, .004, axis="x")


@model("rlHandle", "Türgriff", "Door handle", "shop", [[.06, .52, .09], [.15, .26, .08], [.30, .075, .018]], axis="y", variants=3, tris=(20, 420))
def rl_handle(m, v):
    """0: brass pull bar, 1: lever on a long plate, 2: letter slot."""
    ease(m, .5)
    worn = (.72, .55, .28)
    if v == 0:
        with m.part("bar"):
            tube(m, [(0, -.028, .03), (0, -.030, .14), (0, -.030, .38), (0, -.028, .49)], [.013, .0135, .0135, .013], 10, lambda i, j: worn if i in (1, 2) else BRASS)
        for z in (.065, .455):
            with m.part(f"foot{z}"):
                tube(m, [(0, .045, z), (0, .040, z), (0, .039, z), (0, -.025, z)], [.030, .030, .011, .010], 10, BRASS)
        for z in (.0, .49):
            with m.part(f"knob{z}"):
                turned(m, [(.004, z), (.015, z + .004), (.018, z + .015), (.015, z + .026), (.004, z + .03)], 10, BRASS, "paint", 60, (0, -.029))
    elif v == 1:
        with m.part("plate"):
            solid(m, -.022, .022, .030, .040, 0, .26, .004, BRASS, "paint", axis="z")
        with m.part("lever"):
            tube(m, [(0, .032, .165), (0, -.022, .165), (.004, -.032, .165), (.016, -.036, .165), (.06, -.036, .163), (.118, -.032, .158), (.125, -.028, .157)], [.010, .010, .0105, .0105, .0095, .0085, .005], 9, lambda i, j: worn if i > 3 else BRASS, up=(0, 0, 1))
        with m.part("key"):
            tube(m, [(0, .031, .07), (0, .024, .07)], [.014, .013], 10, mul(BRASS, .8))
            solid(m, -.0025, .0025, .022, .0245, .055, .072, .0005, (.02, .02, .02), "paint")
        with m.part("size"):
            solid(m, -.025, -.022, .034, .040, .1, .102, .0005, BRASS, "paint")
    else:
        with m.part("plate"):
            solid(m, -.15, .15, .003, .011, 0, .075, .004, BRASS, "paint", axis="x")
        with m.part("flap"):
            solid(m, -.120, .120, -.007, .004, .018, .060, .005, worn, "paint", axis="x")
        for s in (-1, 1):
            with m.part(f"screw{s}"):
                tube(m, [(s * .136, .004, .037), (s * .136, -.0005, .037)], [.006, .0045], 7, mul(BRASS, .7))


# ---- stone ---------------------------------------------------------------------------------------------

@model("rlPlinth", "Sockelplatte", "Plinth slab", "shop", [.9, .16, .11], variants=3, tris=(20, 260))
def rl_plinth(m, v):
    """Slab of stone below a shop window: knocked corners, a dished upper edge, dark where it stands in the wet."""
    ease(m, .6, .15, True)
    W, H, f, b = .9, .16, -.055, .055
    n = 6
    xs = [-W / 2 + .003 + (W - .006) * i / n for i in range(n + 1)]
    rings = []
    for i, x in enumerate(xs):
        e = .010 + m.rng.uniform(0, .006) + (.008 if i in (0, n) and m.rng.random() < .6 else 0)
        top = H - m.rng.uniform(0, .004)
        y = f + m.rng.uniform(0, .004)
        rings.append([V((x, b, top)), V((x, y + e, top)), V((x, y + e * .3, top - e * .35)), V((x, y, top - e)), V((x, y + .001, .05)), V((x, y + .004, 0))])
    tone = lambda i, j: mul((.96, .95, .93), (1.0, 1.05, 1.08, 1.0, .80, .52)[j] * (.97, .90, 1.0)[v])
    with m.part("slab"):
        m.loft(rings, "stone", 80, tone=tone, closed=False, smooth=30)
        for r in (rings[0][::-1], rings[-1]):
            m.cap(r, "stone", 80, tone=.5)


@model("rlStep", "Türschwelle", "Door step", "shop", [1.3, .15, .55], variants=1, tris=(30, 260))
def rl_step(m, v):
    """Threshold of stone, worn hollow where people walk."""
    ease(m, .6, .15, True)
    W, H, D = 1.3, .15, .55
    n = 10
    xs = [-W / 2 + W * i / n for i in range(n + 1)]
    rings = []
    for x in xs:
        hollow = .012 * math.exp(-(x / .28) ** 2)
        top = H - hollow
        o = [(D / 2, top + hollow * .6), (.05, top), (-D / 2 + .05, top - hollow * .15), (-D / 2 + .018, top - .004 - hollow * .3), (-D / 2 + .004, top - .014 - hollow * .3), (-D / 2, top - .030), (-D / 2 + .002, 0)]
        rings.append([V((x, y, z)) for y, z in o])
    with m.part("step"):
        m.loft(rings, "stone", 80, tone=lambda i, j: mul((.95, .94, .92), (.9, 1.02, 1.06, 1.08, 1.0, .92, .55)[j]), closed=False, smooth=35)
        m.cap(rings[0][::-1], "stone", 80, tone=.7)
        m.cap(rings[-1], "stone", 80, tone=.7)


@model("rlMat", "Fußmatte", "Door mat", "shop", [.92, .022, .56], variants=1, tris=(10, 220))
def rl_mat(m, v):
    """Coconut mat in an iron frame, trodden paler in the middle."""
    ease(m, .3, .1)
    with m.part("frame"):
        for a in ((-.46, .46, -.28, -.268), (-.46, .46, .268, .28)):
            solid(m, *a, 0, .018, .002, mul(IRON, 1.6), "paint", axis="x")
        for s in (-1, 1):
            a, b = sorted((s * .46, s * .448))
            solid(m, a, b, -.268, .268, 0, .018, .002, mul(IRON, 1.6), "paint", axis="y", ends="")
    with m.part("mat"):
        xs, ys = (-.446, -.30, -.1, .1, .30, .446), (-.266, -.12, .05, .266)
        w = m.window("daub", 120, .56)
        h = lambda x, y: .022 if abs(x) < .4 and -.2 < y < .2 else .016
        t = lambda x, y: mul((.42, .29, .17), .75 + .5 * math.exp(-(x / .22) ** 2 - ((y + .05) / .2) ** 2))
        for i in range(5):
            for j in range(3):
                q = [(xs[i], ys[j]), (xs[i + 1], ys[j]), (xs[i + 1], ys[j + 1]), (xs[i], ys[j + 1])]
                m.face([V((x, y, h(x, y))) for x, y in q], [w.uv(x + .5, y + .27) for x, y in q], [t(x, y) for x, y in q], 60)


# ---- cloth over the pavement ------------------------------------------------------------------------------

CREAM, GREY = (.90, .86, .76), (.62, .60, .54)


def stripes(v, x):
    """Colour of the cloth at the place x, for the baked patterns."""
    k = int(math.floor(x / .125 + 1e-6)) % 2
    return {1: (CREAM, (.60, .52, .42)), 2: ((.83, .80, .73), (.33, .085, .072)), 3: ((.83, .81, .74), (.11, .20, .14))}[v][k]


@model("rlPane", "Oberlichtscheibe", "Transom pane", "shop", [1, .4, .008], variants=2, tris=(2, 20))
def rl_pane(m, v):
    """A pane that mirrors. Hangs a little out of true."""
    ease(m, 0)
    with m.part("glass"):
        w = m.window("glass", 60, .2)
        t = (.45, .55)[v]
        f = lambda x, z: V((x, (-.004 if v else .004) * (1 if z > .2 else -1), z))
        q = [(-.5, 0), (.5, 0), (.5, .4), (-.5, .4)]
        m.face([f(*p) for p in q], [w.uv(0, 0), w.uv(.5, 0), w.uv(.5, .2), w.uv(0, .2)], t)

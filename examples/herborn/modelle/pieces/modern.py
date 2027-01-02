# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""The modern quarter: windows with a room behind them, shop fronts, entrances, loggias and balconies,
plain walls, parapets with their metal cover, roof equipment, paving, street lamp and steps.

Places are written as (x, d, z): d is the depth into the building, 0 is the front of the piece.
Every window is an open box about 60 cm deep. The pane itself is NOT part of the model: the kit lays a
see-through strip over it, denser towards the top, as the sky is mirrored there.
What carries the colour of the house is a model of its own, so that frames and metal keep theirs."""

import math

from pieces.roofs import ANTHRACITE, CONCRETE, GALVANISED, STEEL, ZINC, block, nut, pick, steel, times
from toolkit.craft import circle, lathe
from toolkit.finish import model
from toolkit.model import V, rgb

WHITE = (.66, .67, .66)                 # window frames of white plastic, a few summers old
DARK = (.060, .066, .072)               # shadow gaps
TIMBER = (.205, .120, .070)             # oiled oak indoors, as a tone on pale plaster
CALM = ("plaster", 30)


# ---- small helpers -------------------------------------------------------------------------------

def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(rgb(a), rgb(b)))


def own(m, kind, always=False):
    """Every loose piece gets a name of its own, so that the checks can tell one from the other."""
    if m._part != "body" and not always:
        return m.part(m._part)
    m.pieces = getattr(m, "pieces", 0) + 1
    return m.part(f"{kind}.{m.pieces}")


def apart(kind, always=False):
    def wrap(f):
        def g(m, *a, **k):
            with own(m, kind, always):
                return f(m, *a, **k)
        return g
    return wrap


def box(m, x0, x1, d0, d1, z0, z1, tone, faces="flrtd", lit=True, inset=0.0):
    """A plain piece. lit: the upper side a little paler, the lower side darker."""
    t = tone if isinstance(tone, dict) or not lit else {"f": rgb(tone), "b": times(tone, .8), "l": times(tone, .9), "r": times(tone, .9), "t": times(tone, 1.12), "d": times(tone, .6)}
    with own(m, "box"):
        block(m, (x0, d0, z0), (x1, d1, z1), *CALM, t, faces, inset)


bar_of = box


def quad(m, pts, tone, along=None, win=None):
    with own(m, "plate"):
        m.flat(pts, win or m.window(*CALM, .5), tone, along=along)


@apart("room")
def room(m, x0, x1, d0, d1, z0, z1, back=None, side=None, floor=None, ceiling=None, falloff=.55):
    """The inside of a box seen from the front. Every side is darker at the far end."""
    w = m.window(*CALM, 1.0)
    far = lambda t: times(t, falloff)
    if back is not None:
        m.flat([(x0, d1, z0), (x1, d1, z0), (x1, d1, z1), (x0, d1, z1)], w, [times(back, .8), times(back, .8), back, back], along=(1, 0, 0))
    if side is not None:
        m.flat([(x0, d0, z0), (x0, d1, z0), (x0, d1, z1), (x0, d0, z1)], w, [side, far(side), far(side), side], along=(0, 0, 1))
        m.flat([(x1, d1, z0), (x1, d0, z0), (x1, d0, z1), (x1, d1, z1)], w, [far(side), side, side, far(side)], along=(0, 0, 1))
    if floor is not None:
        m.flat([(x0, d0, z0), (x1, d0, z0), (x1, d1, z0), (x0, d1, z0)], w, [floor, floor, far(floor), far(floor)], along=(1, 0, 0))
    if ceiling is not None:
        m.flat([(x0, d1, z1), (x1, d1, z1), (x1, d0, z1), (x0, d0, z1)], w, [far(ceiling), far(ceiling), ceiling, ceiling], along=(1, 0, 0))


def frame(m, x0, x1, z0, z1, size, d0, d1, tone, low=None, faces=None):
    """Four bars around an opening: the uprights run through, the rails stand between them."""
    low = low or size
    def box(m, *a):
        with own(m, "bar", True):
            bar_of(m, *a)

    box(m, x0, x0 + size, d0, d1, z0, z1, tone, faces or "fr")
    box(m, x1 - size, x1, d0, d1, z0, z1, tone, faces or "fl")
    box(m, x0 + size, x1 - size, d0, d1, z0, z0 + low, tone, faces or "ft")
    box(m, x0 + size, x1 - size, d0, d1, z1 - size, z1, tone, faces or "fd")


@apart("slats")
def slats(m, x0, x1, d, top, stop, tone, pitch=.08, deep=.040, packet=.05, open_=.0):
    """An outside or inside blind let down from `top` to `stop`: every slat leans, its lower edge in front."""
    n = max(1, round((top - stop - packet) / pitch))
    step = (top - stop - packet) / n
    dim(m, x0, x1, d + deep + .012, stop, top)
    w = m.window(*CALM, .2)
    for i in range(n):
        z1 = top - packet - i * step
        z0 = z1 - step * (1.06 - open_)
        t = times(tone, 1.0 + m.vary(.05))
        m.flat([(x0, d, z0), (x1, d, z0), (x1, d + deep, z1), (x0, d + deep, z1)], w, [times(t, 1.06), times(t, 1.06), times(t, .62), times(t, .62)], along=(1, 0, 0))
    box(m, x0, x1, d - .004, d + deep, top - packet, top, times(tone, .8), "fd")
    box(m, x0, x1, d - .004, d + .012, stop - .022, stop, times(tone, .72), "fd")
    for s in (x0 + (x1 - x0) * .16, x1 - (x1 - x0) * .16):        # the cords
        quad(m, [(s - .003, d - .003, stop), (s + .003, d - .003, stop), (s + .003, d - .003, top - packet), (s - .003, d - .003, top - packet)], times(tone, .55), (0, 0, 1))


@apart("curtain", True)
def curtain(m, x0, x1, d, z0, z1, tone, folds=6, deep=.05, rod=True):
    """Cloth that hangs from a rail. No two folds are as wide or as deep; gathered at the top they are shallow, further
    down they open and drift a little to the side; the hem is not quite level."""
    dim(m, x0, x1, d + deep + .012, z0, z1)
    w = m.window("cloth", 80, .2)
    r = m.rng.uniform
    wide = [r(.55, 1.7) for _ in range(folds)]
    k = (x1 - x0) / sum(wide)
    top, low, x = [], [], x0                                      # (x, depth, tone) along the rail and at the hem
    for i, q in enumerate(wide):
        q *= k
        back, front, lean = r(.72, 1.0), r(.0, .40), r(-.10, .10) * q
        a, b = r(.26, .42), r(.60, .78)
        top += [(x, .62 + .25 * back, .74), (x + q * a, .36 + .3 * front, .97), (x + q * b, .40 + .3 * front, .90)]
        low += [(x + (lean if i else 0), back, .46), (x + q * a + lean, front, 1.02), (x + q * b + lean, front + .10, .93)]
        x += q
    top.append((x1, .8, .72))
    low.append((x1, .85, .55))
    hem = [r(0, .016) for _ in low]
    t1, t0 = z1 - (z1 - z0) * .10, z0
    rows = [[((px, d + deep * pd, t0 + h), pt * .88) for (px, pd, pt), h in zip(low, hem)],
            [((px * .7 + qx * .3, d + deep * (pd * .8 + qd * .2), t1), pt * .6 + qt * .4) for (px, pd, pt), (qx, qd, qt) in zip(low, top)],
            [((qx, d + deep * qd, z1), qt * .94) for qx, qd, qt in top]]
    for a, b in zip(rows, rows[1:]):
        for i in range(len(a) - 1):
            pts = [a[i], a[i + 1], b[i + 1], b[i]]
            m.flat([p for p, _ in pts], w, [times(tone, t) for _, t in pts], along=(0, 0, 1), smooth=75)
    if rod:
        box(m, x0 - .01, x1 + .01, d + deep * .35, d + deep * .35 + .018, z1 - .004, z1 + .016, (.30, .30, .295), "fd")


@apart("pot", True)
def pot(m, x, d, z, r, h, tone, sides=8):
    with m.at((x, d, z)):
        lathe(m, [(r * .62, 0), (r * .80, h * .45), (r, h * .94), (r, h), (r * .86, h), (r * .80, h * .86)], sides, "plaster", 30, tone=lambda i, j: times(tone, (.7, .9, 1, 1.15, 1, .35)[i]), smooth=50)


def plant(m, x, d, z, r, h, n=9, tone=(.055, .105, .040), front=-9.0):
    """A house plant: long leaves that rise from the pot and hang over. Flat blades, seen from both sides.
    front: nothing reaches further forward, there is the pane."""
    keep = lambda p: V((p.x, max(p.y, front), p.z))
    for i in range(n):
        a = i * 2.4 + m.vary(.3)
        out = V((math.cos(a), math.sin(a), 0))
        side = V((-math.sin(a), math.cos(a), 0))
        up = h * m.rng.uniform(.62, 1.0)
        reach = r * m.rng.uniform(.6, 1.0)
        wide = r * .17
        base = V((x, d, z))
        mid = base + out * reach * .45 + V((0, 0, up * .78))
        tip = base + out * reach + V((0, 0, up * m.rng.uniform(.72, 1.0)))
        t = times(tone, m.rng.uniform(.7, 1.35))
        w = m.window("cloth", 80, .2)
        a0, a1, b0, b1 = base - side * wide * .4, base + side * wide * .4, mid - side * wide, mid + side * wide
        a0, a1, b0, b1, tip = (keep(p) for p in (a0, a1, b0, b1, tip))
        for p in ([a0, a1, b1, b0], [b0, b1, tip]):
            if min((p[k] - p[k - 1]).length for k in range(len(p))) < .002:
                continue
            with own(m, "leaf", True):
                m.flat(p, w, t, along=out)
            with own(m, "leaf", True):
                m.flat(p[::-1], w, times(t, .7), along=out)


CLEAN = (140, 36, 2.60, .53)            # the widest spot on the plaster strip without a cloud: x, y in pixels, width, height in metres


@apart("skin")
def skin(m, xs, zs, d, tone, holes=(), back=False, strip="plaster", density=64, x=None):
    """A flat wall with openings. The picture is folded back and forth in both directions, so that it keeps its
    size and goes on without a seam in the next bay; cuts are added where it folds. tone: f(x, z)."""
    px, py, wide, tile = CLEAN if strip == "plaster" else (x, 0, 2.6, .46)
    win = pick(strip, px, py, tile, density)

    def cuts(ends, size, start=0.0):
        lo, hi = min(ends), max(ends)
        k0 = math.floor((lo - start) / size)
        folds = [round(start + k * size, 4) for k in range(k0, k0 + 30)]
        return sorted(set([round(q, 4) for q in ends] + [q for q in folds if lo + .02 < q < hi - .02 and all(abs(q - z) > .02 for z in ends)]))

    def fold(q, mid, size):
        """Position on the picture; mid tells on which side of a fold the face lies."""
        k = math.floor(mid / size)
        t = min(max(q - k * size, 0), size)
        return t if k % 2 == 0 else size - t

    left = -wide / 2
    rows, cols = cuts(zs, tile), cuts(xs, wide, left)
    for z0, z1 in zip(rows, rows[1:]):
        for x0, x1 in zip(cols, cols[1:]):
            mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
            if any(h[0] - 1e-4 < mx < h[1] + 1e-4 and h[2] - 1e-4 < mz < h[3] + 1e-4 for h in holes):
                continue
            p = [(x0, d, z0), (x1, d, z0), (x1, d, z1), (x0, d, z1)]
            uv = [win.uv(fold(q[0] - left, mx - left, wide), fold(q[2], mz, tile)) for q in p]
            t = [tone(q[0], q[2]) if callable(tone) else tone for q in p]
            if back:
                p, uv, t = p[::-1], uv[::-1], t[::-1]
            m.face([V(q) for q in p], uv, t)


def dim(m, x0, x1, d, z0, z1):
    """A face that looks into the room: nobody sees it from the street, but it keeps the sun off the pane, which
    hangs 16 cm further back, and off the room behind it. Without it the shadows of the columns would be drawn on the glass as on a wall."""
    with own(m, "dim", True):
        m.flat([(x1, d, z0), (x0, d, z0), (x0, d, z1), (x1, d, z1)], m.window(*CALM, .3), .2, along=(1, 0, 0))


def setup(m, shade=.6, reach=.35):
    steel(m)
    calm = m.window

    def window(strip, density, room, row=None):
        w = calm(strip, density, room, row)
        if (strip, density) == ("plaster", 64):
            w.x, w.y = 160 + m.rng.randrange(80), min(48, max(0, w.height - room * w.density))
        return w

    m.window = window
    m.ground = False
    m.shade, m.reach = shade, reach
    m.joint("*", "*")
    m.loose.append("*")


# ---- the office window -----------------------------------------------------------------------------

WALLS = ((.150, .145, .135), (.135, .140, .145), (.165, .150, .125), (.150, .150, .150), (.120, .130, .125), (.160, .145, .130))


@model("officeWindow", "Bürofenster", "Office window", "wall", [2.4, 2.2, .73], variants=6, tris=(80, 700))
def office_window(m, v):
    # Aluminium frame 55 mm, at the left a narrow sash to tilt, one large fixed pane. The columns cover
    # 15 to 20 cm at both ends. Behind it 60 cm of room: sill board, ceiling with a strip light, and what
    # the people there have put at the window. All six share the frame to the millimetre.
    setup(m, .75, .30)
    t = ANTHRACITE
    L, R, bar, z0, z1 = -.995, .995, -.395, .065, 2.145
    box(m, -1.2, L, 0, .07, 0, 2.2, t, "fr")
    box(m, R, 1.2, 0, .07, 0, 2.2, t, "fl")
    box(m, L, R, 0, .07, 0, z0, times(t, 1.06), "ft")
    box(m, L, R, 0, .07, z1, 2.2, times(t, .94), "fd")
    box(m, bar - .028, bar + .028, 0, .07, z0, z1, t, "flr")
    s0, s1 = L, bar - .028
    if v == 4:                                                  # tilted: hinged below, the top 15 cm inwards
        from mathutils import Matrix
        with m.at((0, .010, z0), Matrix.Rotation(math.radians(-4.2), 3, "X")):
            frame(m, s0 + .004, s1 - .004, 0, z1 - z0 - .004, .046, 0, .05, times(t, 1.15), faces="flrtd")
    else:
        frame(m, s0, s1, z0, z1, .042, .010, .06, times(t, 1.12))
    # the room
    wall = WALLS[v]
    room(m, -1.16, 1.16, .07, .70, .02, 2.19, wall, times(wall, 1.5), (.10, .095, .09), (.42, .42, .41), .5)
    box(m, -1.10, 1.10, .0715, .32, .030, .055, (.36, .35, .33), "ft")
    x1_curtain = R - .50
    for a, b, low in ((s0 + .02, s1 - .02, z1), (bar + .018, R + .010, {1: z1 - 1.02, 2: z1 - .46, 5: z1 - 1.62}.get(v, z1))):
        low = {2: z0, 5: z1 - .86}.get(v, z1) if a < bar else low       # only where no blind hangs
        if v == 3:
            a, b = max(a, L + .28), min(b, x1_curtain)
        if low > z0 + .1:
            dim(m, a, b, -.03, z0 + .01, low + (.01 if low == z1 else 0))
            if low < z1:                                          # the sun that slips in between that face and the blind
                dim(m, a - .02, b + .02, .21, z0, low + .04)
    lamp = (.9, .9, .86) if v in (1, 3) else (.55, .55, .54)
    box(m, -.75, .85, .38, .50, 2.12, 2.155, {"f": times(lamp, .6), "d": lamp, "l": .2, "r": .2, "t": .2}, "fd")
    cloth = (.43, .435, .43)
    x0, x1 = bar + .028, R
    if v == 0:                                                  # files on a shelf along the back wall
        box(m, -.2, 1.05, .52, .69, .95, .98, (.22, .20, .17), "ftd")
        box(m, -.2, 1.05, .52, .69, 1.33, 1.36, (.22, .20, .17), "ftd")
        x = -.16
        while x < .92:
            w = m.rng.uniform(.05, .085)
            z = .98 if m.rng.random() < 2 else 1.36
            box(m, x, x + w - .006, .55, .68, z, z + .30, m.rng.choice([(.06, .07, .09), (.20, .19, .17), (.12, .05, .045), (.07, .09, .08), (.26, .25, .23)]), "f")
            x += w if m.rng.random() < .85 else .2
    if v == 1:
        slats(m, x0 + .004, x1 - .004, .145, z1 - .002, z1 - 1.02, cloth)
        screen(m, .55, .42)
    if v == 2:
        slats(m, s0 + .046, s1 - .046, .145, z1 - .044, z0 + .06, cloth)
        slats(m, x0 + .004, x1 - .004, .145, z1 - .002, z1 - .46, cloth)
    if v == 3:
        linen = (.50, .47, .41)
        curtain(m, x1 - .52, x1 + .05, .19, .075, 2.17, linen, 7)
        curtain(m, L - .05, L + .26, .19, .075, 2.17, linen, 4)
        box(m, -1.1, 1.1, .20, .215, 2.155, 2.175, (.3, .3, .3), "fd")
    if v == 4:
        pot(m, .52, .30, .056, .09, .15, (.45, .43, .40))
        plant(m, .52, .30, .19, .26, .52, 11, front=.13)
        pot(m, .88, .24, .056, .06, .10, (.20, .11, .075))
        plant(m, .88, .24, .15, .14, .22, 7, (.07, .11, .055), front=.13)
    if v == 5:
        slats(m, s0 + .046, s1 - .046, .145, z1 - .044, z1 - .86, cloth)
        slats(m, x0 + .004, x1 - .004, .145, z1 - .002, z1 - 1.62, cloth, open_=.12)


def screen(m, x, d):
    """The back of a screen on a desk."""
    dark = (.035, .037, .042)
    box(m, x - .28, x + .28, d, d + .03, .30, .64, dark, "flrt")
    box(m, x - .03, x + .03, d + .03, d + .05, .06, .36, dark, "flr")
    box(m, x - .62, x + .45, d - .04, d + .24, .055, .085, (.30, .29, .27), "ftlr")


# ---- ground floor of the office house ---------------------------------------------------------------

@apart("plinth")
def plinth(m, x0, x1, d0, d1, h=.30):
    """Dark precast base: here the rain splashes and bicycles lean. The top slopes outwards."""
    c = (.235, .235, .235)
    w = pick("concrete", 300, 10, .32, 60)
    m.flat([(x0, d0, 0), (x1, d0, 0), (x1, d0, h - .012), (x0, d0, h - .012)], w, [times(c, .62)] * 2 + [c] * 2, along=(1, 0, 0))
    m.flat([(x0, d0, h - .012), (x1, d0, h - .012), (x1, d1, h), (x0, d1, h)], w, times(c, 1.2), along=(1, 0, 0))


def glazing(m, L, R, z0, zt, z1, t, doors=None):
    """Frame of a shop front: uprights, a rail at the height of the door, lights above it."""
    box(m, -1.2, L, 0, .08, z0, 3.25, t, "fr")
    box(m, R, 1.2, 0, .08, z0, 3.25, t, "fl")
    box(m, L, R, 0, .08, z0, z0 + .06, times(t, 1.06), "ft")
    box(m, L, R, 0, .08, zt - .03, zt + .03, t, "ftd")
    box(m, L, R, 0, .08, z1, 3.25, times(t, .94), "fd")
    for x in (L + (R - L) / 3, L + (R - L) * 2 / 3):
        box(m, x - .02, x + .02, .01, .07, zt + .03, z1, t, "flr")


@model("shopFront", "Ladenfront", "Shop front", "wall", [2.4, 3.25, 1.0], variants=5, tris=(120, 1400))
def shop_front(m, v):
    # One bay of a small shop, glass from the base to under the band. Display boards at knee height,
    # a low back panel, above it the lit ceiling of the shop. 3 is the door of the shop, 4 is a shop
    # with its shutter down.
    setup(m, .7, .35)
    t = ANTHRACITE
    L, R, z0, zt, z1 = -1.02, 1.02, .30, 2.45, 3.19
    door = v == 3
    if not door:
        plinth(m, -1.2, 1.2, -.0, .03)
        glazing(m, L, R, z0, zt, z1, t)
    else:
        # door 1.00 x 2.25 at the left, a fixed light beside it on the base
        box(m, -1.2, L, 0, .08, 0, 3.25, t, "fr")
        box(m, R, 1.2, 0, .08, 0, 3.25, t, "fl")
        box(m, L, R, 0, .08, zt - .03, zt + .03, t, "ftd")
        box(m, L, R, 0, .08, z1, 3.25, times(t, .94), "fd")
        for x in (L + (R - L) / 3, L + (R - L) * 2 / 3):
            box(m, x - .02, x + .02, .01, .07, zt + .03, z1, t, "flr")
        box(m, .10, .16, 0, .13, .0, zt - .03, t, "flr")
        box(m, L - .01, L, 0, .13, 0, zt - .03, t, "r")
        plinth(m, .16, 1.2, 0, .03)
        box(m, .16, R, 0, .08, .30, .36, times(t, 1.06), "ft")
        box(m, L, .10, .0, .14, 0, .05, (.30, .30, .31), "ft")
        frame(m, L + .006, .094, .062, zt - .038, .085, .070, .125, times(t, 1.15), low=.20, faces="flrtd")
        # a bar to push, on two feet
        box(m, .035, .060, .004, .028, .80, 1.55, times(GALVANISED, 1.9), "flrtd")
        for z in (.90, 1.44):
            box(m, .040, .055, .026, .072, z, z + .015, times(GALVANISED, 1.4), "flrtd")
    dim(m, L - .01, R + .01, .03, zt + .01, z1 + .02)
    shop = ((.30, .27, .22), (.22, .24, .25), (.27, .22, .17), (.27, .24, .20), (.2, .2, .2))[v]
    floor = .356 if not door else .06
    room(m, -1.16, 1.16, .08, .99, floor if not door else .03, 3.22, times(shop, .75), times(shop, .9), (.24, .21, .17), (.50, .49, .46), .6)
    box(m, -.9, .9, .55, .60, 2.98, 3.02, {"f": .5, "l": .3, "r": .3, "t": .3, "d": (.95, .93, .86)}, "fd")
    for x in (-.62, 0, .62):                                     # spots on a rail
        box(m, x - .035, x + .035, .30, .42, 2.80, 2.94, {"f": .12, "l": .10, "r": .10, "t": .1, "d": (.98, .95, .86)}, "flrd")
    if not door and v != 4:                                      # low panel behind the display
        box(m, -1.15, 1.15, .74, .77, .34, 1.50, (.40, .385, .35), "ft")
    if v == 0:                                                   # pots and bowls on plinths
        for x, h, r, k, c in ((-.66, .42, .15, .36, (.32, .17, .11)), (-.20, .22, .20, .22, (.42, .41, .38)), (.28, .52, .13, .30, (.16, .20, .21)), (.74, .30, .17, .42, (.38, .33, .25))):
            box(m, x - .19, x + .19, .24, .62, .345, .345 + h, (.52, .51, .48), "flrt")
            pot(m, x, .43, .346 + h, r, k, c, 10)
    if v == 1:                                                   # a stepped stand with books
        for k, (d, z) in enumerate(((.20, .46), (.37, .66), (.54, .86))):
            box(m, -.95, .95, d, d + .17, .345, z, (.44, .40, .33), "ft")
            x = -.88
            while x < .74:
                w, h = m.rng.uniform(.13, .19), m.rng.uniform(.19, .27)
                c = m.rng.choice([(.33, .10, .07), (.10, .15, .22), (.46, .43, .36), (.12, .19, .14), (.40, .30, .12), (.20, .19, .19), (.50, .48, .44)])
                lean = [(x, d + .05, z + .004), (x + w, d + .05, z + .004), (x + w, d + .12, z + h), (x, d + .12, z + h)]
                m.flat(lean, m.window(*CALM, .3), c, along=(1, 0, 0))
                m.flat([(x + w, d + .05, z + .004), (x + w, d + .08, z + .004), (x + w, d + .15, z + h), (x + w, d + .12, z + h)], m.window(*CALM, .1), times(c, .6), along=(0, 0, 1))
                x += w + m.rng.uniform(.03, .09)
    if v == 2:                                                   # a café: half curtain on a rod, plants
        curtain(m, -1.06, 1.06, .22, .37, 1.20, (.56, .54, .48), 17, .03)
        box(m, -1.06, 1.06, .23, .245, 1.205, 1.222, (.36, .30, .18), "ftd")
        for x in (-.70, .66):
            box(m, x - .012, x + .012, .44, .46, 2.10, 2.98, (.04, .04, .04), "flr")
            with m.at((x, .45, 1.90)):
                lathe(m, [(.17, 0), (.13, .12), (.04, .20), (.035, .21)], 10, "plaster", 30, tone=(.33, .10, .07), smooth=50)
    if door:                                                     # behind the door: a counter
        box(m, .25, 1.12, .55, .90, .03, 1.02, (.34, .27, .20), "flt")
        box(m, .20, 1.16, .52, .93, 1.02, 1.06, (.46, .44, .40), "flt")
        box(m, -.95, .02, .14, .60, .031, .045, (.07, .07, .07), "ft")
    if v == 4:                                                   # roller shutter, closed for the day
        w = m.window(*CALM, .2)
        zs = [.36 + i * (2.42 - .36) / 21 for i in range(22)]
        for a, b in zip(zs, zs[1:]):
            c = times((.30, .31, .32), m.rng.uniform(.95, 1.03))
            m.flat([(L, .050, a), (R, .050, a), (R, .038, a + (b - a) * .55), (L, .038, a + (b - a) * .55)], w, [times(c, .62)] * 2 + [c] * 2, along=(1, 0, 0))
            m.flat([(L, .038, a + (b - a) * .55), (R, .038, a + (b - a) * .55), (R, .050, b), (L, .050, b)], w, [times(c, 1.05)] * 2 + [times(c, .9)] * 2, along=(1, 0, 0))


@model("lobbyFront", "Foyerfront", "Lobby front", "wall", [2.4, 3.25, 1.0], variants=3, tris=(80, 900))
def lobby_front(m, v):
    # High glazing of an entrance hall: two panes per bay, a rail at the height of the doors. Inside a
    # wall of oak boards, a bench and a plant, or the letter boxes.
    setup(m, .7, .4)
    t = ANTHRACITE
    L, R, z0, zt, z1 = -1.02, 1.02, .30, 2.45, 3.19
    plinth(m, -1.2, 1.2, 0, .03)
    box(m, -1.2, L, 0, .08, z0, 3.25, t, "fr")
    box(m, R, 1.2, 0, .08, z0, 3.25, t, "fl")
    box(m, L, R, 0, .08, z0, z0 + .06, times(t, 1.06), "ft")
    box(m, L, R, 0, .08, z1, 3.25, times(t, .94), "fd")
    box(m, L, R, 0, .08, zt - .025, zt + .025, t, "ftd")
    box(m, -.025, .025, 0, .08, z0 + .06, zt - .025, t, "flr")
    room(m, -1.16, 1.16, .08, .99, .356, 3.22, (.25, .24, .22), (.28, .27, .25), (.20, .19, .17), (.48, .47, .45), .65)
    dim(m, L - .01, R + .01, .03, zt + .01, z1 + .02)
    for x in (-.55, .55):                                        # round lamps in the ceiling
        ring = [V((x + a, .5 - b, 3.215)) for a, b in circle(8, .13)]
        m.cap(ring, *CALM, tone=(.98, .95, .86))
    if v in (0, 2):                                              # boards with open joints
        n = 9
        for i in range(n):
            a = -1.15 + 2.3 * i / n
            box(m, a, a + 2.3 / n - .014, .93, .97, .32, 2.75, times(TIMBER, m.rng.uniform(.9, 1.15)), "flrt")
    if v == 0:
        box(m, -.85, .35, .48, .86, .66, .74, (.34, .25, .17), "ftlrd")
        for x in (-.72, .18):
            box(m, x, x + .05, .52, .82, .32, .66, (.05, .05, .055), "flr")
        box(m, .52, .96, .42, .86, .32, .76, (.20, .20, .20), "flrt")
        plant(m, .74, .64, .74, .42, 1.25, 15, (.05, .09, .04))
    if v == 1:                                                   # letter boxes, 4 by 5
        for i in range(4):
            for k in range(5):
                x, z = -.64 + i * .32, .98 + k * .25
                box(m, x, x + .31, .90, .97, z, z + .24, times(GALVANISED, m.rng.uniform(1.5, 1.7)), "flrtd")
                box(m, x + .05, x + .26, .897, .90, z + .165, z + .185, (.03, .03, .03), "f")
    if v == 2:
        curtain(m, .40, 1.10, .20, .33, 3.20, (.46, .44, .40), 8)


def doors(m, x0, x1, z0, z1, t, depth=.0):
    """Two leaves of glass and metal. They open outwards; each has a bar to pull over most of its height."""
    mid = (x0 + x1) / 2
    for s, (a, b) in ((-1, (x0, mid - .003)), (1, (mid + .003, x1))):
        frame(m, a, b, z0, z1, .075, depth, depth + .055, times(t, 1.12), low=.18, faces="flrtd")
        k = mid + s * .095
        box(m, k - .014, k + .014, depth - .075, depth - .047, z0 + .62, z0 + 1.62, times(GALVANISED, 1.9), "flrtd")
        for z in (z0 + .74, z0 + 1.48):
            box(m, k - .008, k + .008, depth - .05, depth + .002, z, z + .016, times(GALVANISED, 1.4), "flrtd")


def bells(m, x, z, d, rows=4):
    """Panel with intercom, bell buttons with name plates, and a letter slot below. No writing."""
    s = (.33, .335, .34)
    box(m, x - .085, x + .085, d - .012, d, z, z + .46, s, "flrtd")
    w = m.window(*CALM, .1)
    for i in range(6):                                           # the grille you speak into
        box(m, x - .045, x + .045, d - .0135, d - .012, z + .385 + i * .009, z + .389 + i * .009, (.05, .05, .05), "f")
    for i in range(rows):
        for k in (0, 1):
            a = x - .068 + k * .072
            box(m, a, a + .046, d - .0135, d - .012, z + .05 + i * .075, z + .085 + i * .075, (.62, .61, .56), "f")
            box(m, a + .050, a + .064, d - .018, d - .012, z + .058 + i * .075, z + .077 + i * .075, (.16, .16, .17), "flrtd")


@model("entranceBay", "Eingang", "Entrance bay", "wall", [2.4, 3.25, 1.1], tris=(150, 1100))
def entrance_bay(m, v):
    # Double door, clear opening 1.80 x 2.30 m, beside it a steel panel with the bells, above it a light.
    # The floor inside lies 12 cm above the ground; the step in front is a part of its own.
    setup(m, .7, .4)
    t = ANTHRACITE
    L, R, p = -1.02, 1.02, .82
    base = .12
    box(m, -1.2, L + .02, 0, .14, 0, 3.25, t, "fr")
    box(m, p - .04, p, 0, .14, base, 2.47, t, "flr")
    box(m, 1.02, 1.2, 0, .08, 0, 3.25, t, "fl")
    box(m, L + .02, R, 0, .14, 2.42, 2.50, t, "ftd")
    box(m, L + .02, R, 0, .08, 3.19, 3.25, times(t, .94), "fd")
    box(m, -.02, .02, .01, .07, 2.50, 3.19, t, "flr")
    box(m, L + .02, R, 0, .16, 0, base, (.16, .16, .16), "ft")
    box(m, p, 1.02, .012, .05, base, 2.42, times(GALVANISED, .9), "f")
    bells(m, .905, 1.18, .012, 4)
    box(m, .865, .975, .004, .012, 2.05, 2.16, {"f": (.95, .92, .82), "l": .4, "r": .4, "t": .4, "d": .8}, "flrtd")
    doors(m, L + .026, p - .046, base + .008, 2.414, t, .078)
    dim(m, L + .02, p, .002, base + .16, 3.2)
    room(m, -1.16, 1.16, .14, 1.09, .11, 3.22, (.24, .22, .19), (.27, .25, .22), (.19, .18, .165), (.48, .47, .44), .6)
    box(m, -.95, .70, .16, .80, .111, .128, (.045, .045, .045), "ft")               # mat
    ring = [V((a, .55 - b, 3.215)) for a, b in circle(8, .16)]
    m.cap(ring, *CALM, tone=(.98, .95, .86))
    for i in range(7):                                                                # steps going up at the back
        box(m, -.15, 1.15, .70 + i * .05, 1.085, .12 + i * .165, .12 + (i + 1) * .165, times((.27, .26, .25), 1 - i * .03), "ftl")


@model("entranceDoor", "Haustür", "Entrance door", "wall", [1.96, 2.47, .9], tris=(120, 900))
def entrance_door(m, v):
    # The same double door for a wall with a hole. 7 cm frame, floor 12 cm above the ground.
    setup(m, .7, .4)
    t = (.060, .070, .062)                                       # dark green grey
    base = .12
    box(m, -.98, .98, 0, .16, 0, base, (.16, .16, .16), "ft")
    box(m, -.98, -.905, 0, .14, base, 2.47, t, "fr")
    box(m, .905, .98, 0, .14, base, 2.47, t, "fl")
    box(m, -.905, .905, 0, .14, 2.40, 2.47, t, "fd")
    doors(m, -.900, .900, base + .008, 2.395, t, .078)
    room(m, -.97, .97, .14, .89, .11, 2.46, (.25, .235, .20), (.30, .28, .24), (.17, .15, .13), (.46, .45, .42), .6)
    for i in range(7):
        box(m, -.05, .96, .52 + i * .05, .885, .12 + i * .165, .12 + (i + 1) * .165, times((.27, .26, .25), 1 - i * .03), "ftl")


@model("doorCanopy", "Vordach", "Canopy", "wall", [2.36, .95, 1.4], tris=(60, 420))
def canopy(m, v):
    # A flat steel tray that projects 1.3 m, falls 2 degrees to the wall and hangs on two rods from plates
    # above it; the lamp sits in the underside. Everything that carries it can be seen.
    setup(m, .6, .25)
    t = ANTHRACITE
    with m.part("tray"):
        box(m, -1.18, 1.18, 0, 1.4, .0, .13, {"f": t, "b": t, "l": times(t, .95), "r": times(t, .95), "t": times(ZINC, .85), "d": (.44, .44, .43)}, "flrtd")
        box(m, -1.181, 1.181, -.001, .03, .128, .150, times(ZINC, .9), "flrtd")
    with m.part("lamp"):
        box(m, -.45, .45, .58, .70, -.0, .004, {"f": .5, "l": .5, "r": .5, "t": .5, "d": (.95, .92, .82)}, "flrd")
    for s in (-1, 1):
        x = s * .92
        with m.part(f"plate.{s}"):
            box(m, x - .05, x + .05, 1.285, 1.3, .79, .95, times(t, 1.1), "flrtd")
        with m.part(f"rod.{s}"):
            a, b = V((x, .16, .135)), V((x, 1.288, .87))
            d = (b - a).normalized()
            up = V((1, 0, 0)).cross(d)
            rings = [[p + V((1, 0, 0)) * c * .011 + up * q * .011 for c, q in circle(5, 1)] for p in (a, b)]
            m.loft(rings, *STEEL, tone=times(GALVANISED, 1.5), smooth=60)
            m.cap(rings[1], *STEEL, tone=GALVANISED)
        with m.part(f"lug.{s}"):
            box(m, x - .008, x + .008, .10, .22, .13, .175, times(GALVANISED, 1.2), "flrtb")


@model("entryStep", "Eingangsstufe", "Door step", "stone", [2.3, .12, .95], tris=(30, 200))
def door_step(m, v):
    # One block of pale concrete stone, front edges broken, a scraper grating let in before the door.
    setup(m, .4, .15)
    m.ground = True
    c = (.50, .495, .475)
    e = .012
    w = pick("stone", 400, 20, .96, 46)
    with m.part("stone"):
        rings = [[V((s * (1.15 - a), d, z)) for s, d in ((-1, b), (1, b), (1, .95), (-1, .95))] for a, b, z in ((0, 0, 0), (0, 0, .12 - e), (e, e, .12))]
        m.loft(rings, "concrete", 46, tone=lambda i, j: times(c, (.66, 1.0, 1.25)[i]), free=True)
        m.cap(rings[-1], "concrete", 46, tone=c)
    with m.part("grating"):
        box(m, -.48, .48, .48, .86, .1195, .1215, (.040, .042, .044), "flrt")
        for i in range(15):
            a = -.465 + i * .0645
            box(m, a, a + .012, .49, .85, .1215, .1245, times(GALVANISED, 1.15), "flrt")


# ---- walls, columns, parapet: they take the colour of the house ---------------------------------------

def column(m, a, b, h, foot):
    """Precast column with broken edges. foot: height of the dark base, 0 for the upper floors."""
    c = .012
    ring = lambda z, e=0.0: [V((x, y, z)) for x, y in ((-a + e + c, e), (a - e - c, e), (a - e, e + c), (a - e, b - e - c), (a - e - c, b - e), (-a + e + c, b - e), (-a + e, b - e - c), (-a + e, e + c))]
    if foot:
        rows = [(0, 0, .40), (.06, 0, .44), (foot - .020, 0, .50), (foot - .020, .045, .12), (foot, .045, .12), (foot, .006, .66), (foot + .012, 0, .92), (foot + .35, 0, .97), (h - .38, 0, 1.0), (h - .012, 0, .88), (h, .008, .62)]
    else:
        rows = [(0, .045, .13), (.020, .045, .13), (.020, .008, .62), (.032, 0, .88), (.30, 0, .98), (h - .38, 0, 1.0), (h - .012, 0, .88), (h, .008, .62)]
    m.loft([ring(z, e) for z, e, _ in rows], "plaster", 64, tone=lambda i, j: rows[i][2], free=True)
    m.cap(ring(h, .006), "plaster", 64, tone=.5)
    m.cap(ring(0, rows[0][1])[::-1], "plaster", 64, tone=.4)


@model("pierTall", "Erdgeschossstütze", "Ground floor column", "wall", [.3, 3.7, .35], axis="y", tris=(60, 260))
def pier_tall(m, v):
    # As facadePier, one higher storey, with a base of dark concrete 30 cm high and an open joint above it.
    setup(m, .5, .15)
    column(m, .15, .35, 3.7, .30)


@model("cornerPier", "Eckstütze", "Corner column", "wall", [.36, 3, .36], axis="y", tris=(60, 260))
def corner_pier(m, v):
    setup(m, .5, .15)
    column(m, .18, .36, 3.0, 0)


@model("cornerTall", "Eckstütze Erdgeschoss", "Corner column, ground floor", "wall", [.36, 3.7, .36], axis="y", tris=(60, 260))
def corner_tall(m, v):
    setup(m, .5, .15)
    column(m, .18, .36, 3.7, .30)


def panel(m, x, z0, z1, d, deep, tone, strips=None, back=True, cuts=()):
    """A precast plate with broken edges, its sides and its back."""
    c = .012
    strips = strips or [-x + c, -x * .6, x * .6, x - c]
    zs = [z0 + c, z0 + .10, (z0 + z1) / 2, z1 - .08, z1 - c] if z1 - z0 > .5 else [z0 + c, z0 + .10, z1 - .08, z1 - c]
    zs = sorted(zs + [q for q in cuts if all(abs(q - z) > .03 for z in zs)])
    skin(m, strips, zs, d, tone)
    w = m.window("plaster", 64, .06)
    for a, b, n in (((-x, z0 + c), (-x, z1 - c), 0), ((x, z1 - c), (x, z0 + c), 1)):
        s = -1 if n == 0 else 1
        p = [(s * x, d + c, z0 + c), (s * (x - c), d, z0 + c), (s * (x - c), d, z1 - c), (s * x, d + c, z1 - c)]
        m.flat(p if s < 0 else p[::-1], w, .72, along=(0, 0, 1))
        p = [(s * x, deep, z0), (s * x, d + c, z0), (s * x, d + c, z1), (s * x, deep, z1)]
        m.flat(p if s < 0 else p[::-1], w, .45, along=(0, 0, 1))
    m.flat([(-x, d + c, z0), (x, d + c, z0), (x - c, d, z0 + c), (-x + c, d, z0 + c)], w, .66, along=(1, 0, 0))
    m.flat([(-x + c, d, z1 - c), (x - c, d, z1 - c), (x, d + c, z1), (-x, d + c, z1)], w, .95, along=(1, 0, 0))
    m.flat([(-x, deep, z0), (x, deep, z0), (x, d + c, z0), (-x, d + c, z0)], w, .42, along=(1, 0, 0))
    m.flat([(-x, d + c, z1), (x, d + c, z1), (x, deep, z1), (-x, deep, z1)], w, .6, along=(1, 0, 0))
    if back:
        m.flat([(x, deep, z0), (-x, deep, z0), (-x, deep, z1), (x, deep, z1)], pick("plaster", 240, 0, z1 - z0, 20), .7, along=(1, 0, 0))


@model("bayWall", "Wandplatte", "Closed wall bay", "wall", [2.4, 3.0, .25], variants=4, tris=(50, 420))
def bay_wall(m, v):
    # Two precast plates above each other, as high as parapet and window beside them, 2 cm of air on all sides, the
    # joint open 5 cm deep. 1 has the grille of a ventilation shaft in the upper plate and its dust below, 2 and 3
    # have a mark where rain gets over the edge of the plate above.
    from pieces.modern_kit import cuts_for, marks
    setup(m, .25 if v == 1 else .7, .10)
    grille = (.42, .82, 2.25, 2.62)
    c, X = .012, 1.03
    high = ([], [(.52, .07, 2.25, .55, .16), (.76, .05, 2.25, .34, .12)], [(-.98, .05, 2.97, 1.10, .17)], [(.97, .05, 2.97, .70, .15), (-.35, .07, 2.97, .38, .09)])[v]
    low = ([], [], [(-.98, .05, .77, .30, .13)], [])[v]
    for name, a, b, items in (("low", .0, .78, low), ("high", .80, 2.98, high)):
        with m.part(name):
            xc, zc = cuts_for(items, (-X + c, a), (X - c, b))
            base = lambda x, z, a=a: .97 if z > a + .12 else .90
            panel(m, X, a, b, .026, .25, marks(items, base), sorted({-X + c, -X * .6, X * .6, X - c, *xc}), cuts=zc)
    if v == 1:
        with m.part("grille"):
            x0, x1, z0, z1 = grille
            frame(m, x0, x1, z0, z1, .025, .012, .030, (.42, .43, .44), faces="flrtd")
            box(m, x0 + .025, x1 - .025, .024, .027, z0 + .025, z1 - .025, (.06, .06, .06), "f")
            n = 8
            for i in range(n):
                z = z0 + .03 + i * (z1 - z0 - .06) / n
                quad(m, [(x0 + .025, .014, z), (x1 - .025, .014, z), (x1 - .025, .0255, z + .034), (x0 + .025, .0255, z + .034)], [(.42, .43, .44)] * 2 + [(.16, .165, .17)] * 2, (1, 0, 0))
    with m.part("joint"):
        for s in (-1, 1):
            a, b = sorted((s * X, s * 1.2))
            quad(m, [(a, .08, 0), (b, .08, 0), (b, .08, 3.0), (a, .08, 3.0)], .10, (0, 0, 1))
        quad(m, [(-X, .08, .77), (X, .08, .77), (X, .08, .81), (-X, .08, .81)], .10, (1, 0, 0))
        quad(m, [(-X, .0801, 2.97), (X, .0801, 2.97), (X, .0801, 3.0), (-X, .0801, 3.0)], .10, (1, 0, 0))
        quad(m, [(-.001, 0, .79), (0, 0, .79), (0, 0, .791), (-.001, 0, .791)], .1, (1, 0, 0))


@model("stairWall", "Treppenhauswand", "Stair wall", "wall", [2.4, 3.0, .25], tris=(50, 320))
def stair_wall(m, v):
    # Wall on both sides of the window strip of a staircase, which runs through all floors: 1.0 m wide.
    setup(m, .7, .10)
    for s in (-1, 1):
        with m.part(f"plate.{s}"):
            a, b = sorted((s * .52, s * 1.03))
            tone = lambda x, z: .97 if .1 < z < 2.9 else .90
            skin(m, [a + .01, b - .01], [.01, .12, 1.5, 2.88, 2.99], .026, tone)
            w = m.window("plaster", 64, .06)
            for x, q in ((a, -1), (b, 1)):
                p = [(x, .25, .0), (x, .036, .0), (x, .036, 3.0), (x, .25, 3.0)]
                m.flat(p if q < 0 else p[::-1], w, .55 if abs(x) > .6 else .8, along=(0, 0, 1))
                i = x - q * .01
                p = [(x, .036, .0), (i, .026, .01), (i, .026, 2.99), (x, .036, 3.0)]
                m.flat(p if q < 0 else p[::-1], w, .8, along=(0, 0, 1))
            m.flat([(a, .036, 0), (b, .036, 0), (b - .01, .026, .01), (a + .01, .026, .01)], w, .6, along=(1, 0, 0))
            m.flat([(a + .01, .026, 2.99), (b - .01, .026, 2.99), (b, .036, 3.0), (a, .036, 3.0)], w, .8, along=(1, 0, 0))
            m.flat([(b, .25, 0), (a, .25, 0), (a, .25, 3), (b, .25, 3)], w, .6, along=(0, 0, 1))
    with m.part("joint"):
        for s in (-1, 1):
            a, b = sorted((s * 1.03, s * 1.2))
            quad(m, [(a, .08, 0), (b, .08, 0), (b, .08, 3.0), (a, .08, 3.0)], .10, (0, 0, 1))
        quad(m, [(-1.2, 0, 1.49), (-1.199, 0, 1.49), (-1.199, 0, 1.5), (-1.2, 0, 1.5)], .30, (0, 0, 1))


@model("stairGlass", "Treppenhausfenster", "Stair window", "wall", [1.04, 3.0, .75], tris=(60, 400))
def stair_glass(m, v):
    # Glazing of a staircase, one storey, runs on above and below. Behind it the landing at floor height,
    # the landing half a storey higher, and the two flights between them with their railing.
    setup(m, .6, .3)
    t = ANTHRACITE
    box(m, -.52, -.47, 0, .07, 0, 3.0, t, "fr")
    box(m, .47, .52, 0, .07, 0, 3.0, t, "fl")
    for z in (.0, 1.0, 2.0):
        box(m, -.47, .47, 0, .07, z, z + .05, t, "ftd")
    room(m, -.52, .52, .07, .75, 0, 3.0, (.34, .33, .30), (.40, .39, .36), None, None, .6)
    dim(m, -.47, .47, .03, .05, 3.0)
    grey = (.36, .36, .355)
    box(m, -.52, .52, .22, .75, 1.44, 1.60, grey, "ftd")          # half landing, right behind the glass
    for i in range(8):                                             # flight going up to the next floor
        box(m, .02, .50, .56 - i * .0, .74, 1.60 + i * .175, 1.60 + i * .175 + .175, times(grey, .95 - i * .03), "f") if i < 1 else box(m, .02, .50, .56 + i * .02, .74, 1.60 + i * .175, 1.775 + i * .175, times(grey, .95 - i * .05), "ftl")
    for i in range(8):                                             # flight from the floor below
        box(m, -.50, -.02, .58 + (7 - i) * .02, .74, .04 + i * .175, .215 + i * .175, times(grey, .60 + i * .04), "ft")
    for i in range(6):                                             # railing at the landing
        x = -.46 + i * .184
        box(m, x - .007, x + .007, .25, .264, 1.60, 2.50, times(t, 1.2), "flr")
    box(m, -.50, .50, .235, .28, 2.50, 2.54, TIMBER, "ftd")


@model("facadeBand", "Gesimsband", "Band above the ground floor", "wall", [2.4, .45, .25], tris=(20, 200))
def facade_band(m, v):
    # Plate that hides the edge of the first floor slab. It runs in front of the columns' joints only as far
    # as the columns let it: 2 cm of air at both ends.
    setup(m, .7, .10)
    with m.part("plate"):
        panel(m, 1.03, 0, .445, 0, .25, lambda x, z: .97 if z > .08 else .84)
    with m.part("joint"):
        for s in (-1, 1):
            a, b = sorted((s * 1.03, s * 1.2))
            quad(m, [(a, .06, 0), (b, .06, 0), (b, .06, .45), (a, .06, .45)], .10, (0, 0, 1))


@model("atticWall", "Attika", "Parapet", "wall", [2.4, .5, .28], tris=(20, 160))
def attic_wall(m, v):
    # Parapet plate, one per bay, standing 4 cm in front of the columns so that the rain drips clear of
    # them. Water gets in at the joints of the metal cover: below them, and only there, the plate is darker.
    setup(m, .5, .10)
    c = .012
    xs = [-1.194, -1.15, -1.08, -.96, .96, 1.08, 1.15, 1.194]
    zs = [c, .07, .28, .50]

    def tone(x, z):
        ends = max(0, (abs(x) - .96) / .234)
        fall = max(0, min(1, z / .5))
        return (.97 if z > .05 else .86) * (1 - ends ** 1.6 * (.10 + .20 * fall))

    skin(m, xs, zs, 0, tone)
    w = m.window("plaster", 64, .3)
    m.flat([(-1.194, c, 0), (1.194, c, 0), (1.194, 0, c), (-1.194, 0, c)], w, .62, along=(1, 0, 0))
    m.flat([(-1.2, .28, 0), (1.2, .28, 0), (1.2, c, 0), (-1.2, c, 0)], w, .48, along=(1, 0, 0))
    for s in (-1, 1):
        p = [(s * 1.2, .010, 0), (s * 1.194, 0, c), (s * 1.194, 0, .5), (s * 1.2, .010, .5)]
        m.flat(p if s < 0 else p[::-1], w, .42, along=(0, 0, 1))
    m.flat([(1.2, .28, 0), (-1.2, .28, 0), (-1.2, .28, .5), (1.2, .28, .5)], w, [.5, .5, .8, .8], along=(1, 0, 0))


@model("atticCorner", "Attikaecke", "Parapet corner", "wall", [.22, .5, .22], tris=(10, 80))
def attic_corner(m, v):
    setup(m, .4, .10)
    c = .012
    ring = lambda z, e=0.0: [V((x, y, z)) for x, y in ((-.11 + e + c, e), (.11, e), (.11, .22), (-.11 + e, .22), (-.11 + e, e + c))]
    rings = [ring(0, .006), ring(c), ring(.07), ring(.5)]
    m.loft(rings, "plaster", 64, tone=lambda i, j: (.6, .84, .95, .93)[i], free=True)
    m.cap(rings[0][::-1], "plaster", 64, tone=.48)
    m.cap(rings[-1], "plaster", 64, tone=.5)


COVER = [(.34, 0), (.34, .060), (.332, .070), (.17, .083), (.008, .066), (0, .056), (0, 0)]     # depth, height; falls inwards


@model("atticCap", "Attikablech", "Metal cover of a parapet", "metal", [2.4, .09, .34], tris=(30, 200))
def attic_cap(m, v):
    # Folded zinc sheet, 3 cm in front of the parapet on both sides. Two lengths meet under a strip 8 cm
    # wide, half of it on each piece.
    setup(m, .4, .08)
    tones = (.55, .80, .92, 1.0, .92, .80, .55)

    def profile(x, k=0.0):
        return [V((x, .17 + (d - .17) * (1 + k * .012), z + (k * .005 if z > .03 else 0))) for d, z in COVER]

    with m.part("sheet"):
        m.loft([profile(-1.165), profile(1.165)], *STEEL, tone=lambda i, j: times(ZINC, tones[j]), free=True)
        for r in (profile(-1.165)[::-1], profile(1.165)):
            m.cap(r, *STEEL, tone=times(ZINC, .6))
    for s in (-1, 1):
        with m.part(f"strip.{s}"):
            a, b = sorted((s * 1.2, s * 1.16))
            m.loft([profile(a, 1), profile(b, 1)], *STEEL, tone=lambda i, j: times(ZINC, tones[j] * .94), free=True)
            for r in (profile(a, 1)[::-1], profile(b, 1)):
                m.cap(r, *STEEL, tone=times(ZINC, .5))


@model("atticCapCorner", "Attikablech Ecke", "Metal cover, corner", "metal", [.56, .098, .56], tris=(30, 200))
def attic_cap_corner(m, v):
    # The corner is one soldered piece with a seam from corner to corner. It lies over the ends of both
    # lengths. Outer corner at the front left.
    setup(m, .3, .08)
    k, h = .350, .098
    o = .56
    prof = [(0, 0), (0, .062), (.008, .072), (k / 2, .089), (k - .008, .076), (k, .066), (k, 0)]
    w = m.window(*STEEL, .4)
    tones = (.55, .80, .92, 1.0, .92, .80, .55)
    for (a, za), (b, zb), t0, t1 in zip(prof, prof[1:], tones, tones[1:]):
        # leg along X: front side is depth a; leg along Y: mirrored at the diagonal
        p = [V((a, a, za)), V((o, a, za)), V((o, b, zb)), V((b, b, zb))]
        q = [V((y, x, z)) for x, y, z in p][::-1]
        ts = [times(ZINC, t) for t in (t0, t0, t1, t1)]
        for pts, tt in ((p, ts), (q, ts[::-1])):
            if (pts[0] - pts[3]).length < 1e-6:
                continue
            m.flat(pts, w, tt, along=(1, 0, 0) if pts is p else (0, 1, 0))
    end = [V((o, d, z)) for d, z in prof]
    m.cap(end[::-1], *STEEL, tone=times(ZINC, .55))
    m.cap([V((p.y, p.x, p.z)) for p in end], *STEEL, tone=times(ZINC, .55))
    # the seam, a flat ridge of solder along the diagonal
    with m.part("seam"):
        for (a, za), (b, zb) in zip(prof[1:5], prof[2:6]):
            u = .006
            m.flat([(a + u, a - u, za + .0015), (b + u, b - u, zb + .0015), (b - u, b + u, zb + .0015), (a - u, a + u, za + .0015)], w, times(ZINC, .72), along=(1, 1, 0))
    with m.part("top"):
        quad(m, [(.2, .2, h - .001), (.201, .2, h - .001), (.201, .201, h), (.2, .201, h)], ZINC, (1, 0, 0))


# ---- loggia -----------------------------------------------------------------------------------------

def rail(m, x0, x1, d, z0, h, tone=ANTHRACITE, gap=.115, hand=.045, thick=.020):
    """Railing with a lower rail, flat bars welded between both rails, and a handrail."""
    box(m, x0, x1, d, d + .030, z0 + .09, z0 + .115, tone, "fbtd")
    box(m, x0, x1, d - .006, d + .040, z0 + h - hand, z0 + h, times(tone, 1.25), "fbtd")
    n = max(2, math.ceil((x1 - x0) / (gap + thick)))
    for i in range(1, n):
        x = x0 + (x1 - x0) * i / n
        box(m, x - thick * .3, x + thick * .3, d + .006, d + .024, z0 + .115, z0 + h - hand, tone, "flrb")


@model("loggia", "Loggia", "Loggia", "wall", [2.4, 3.0, 1.3], variants=3, tris=(200, 1300))
def loggia(m, v):
    # Outdoor room behind the front: slab with a drip edge, railing between the columns, and 1.2 m further
    # back a door and a window in a light wall. What people keep there differs.
    setup(m, .8, .8)
    pale = (.56, .55, .52)
    t = ANTHRACITE
    grey = (.34, .34, .335)
    box(m, -1.2, 1.2, 0, 1.3, 0, .18, {"f": times(grey, 1.0), "t": times(grey, .9), "d": times(grey, .6), "l": .2, "r": .2}, "ft")
    box(m, -1.2, 1.2, 0, 1.3, 2.84, 3.0, {"f": grey, "d": times(pale, 1.0), "t": .2, "l": .2, "r": .2}, "fd")
    D = 1.06
    x0, x1, z0, z1 = -.95, .80, .24, 2.40
    door = -.02
    w = m.window(*CALM, 1.0)
    for a, b, c, e in ((-1.2, x0, .18, 2.84), (x1, 1.2, .18, 2.84), (x0, x1, z1, 2.84), (x0, x1, .18, z0)):
        m.flat([(a, D, c), (b, D, c), (b, D, e), (a, D, e)], w, pale, along=(1, 0, 0))
    m.flat([(-1.2, 0, .18), (-1.2, D, .18), (-1.2, D, 2.84), (-1.2, 0, 2.84)], w, pale, along=(0, 0, 1))
    m.flat([(1.2, D, .18), (1.2, 0, .18), (1.2, 0, 2.84), (1.2, D, 2.84)], w, pale, along=(0, 0, 1))
    frame(m, x0, x1, z0, z1, .055, D - .004, D + .05, t, faces="flrtd")
    box(m, door - .03, door + .03, D - .004, D + .05, z0 + .055, z1 - .055, t, "flr")
    box(m, door + .03, x1 - .055, D - .004, D + .05, 1.02, 1.08, t, "ftd")
    box(m, door + .03, x1 - .055, D + .01, D + .03, z0 + .055, 1.02, times(t, 1.6), "f")       # panel under the window
    frame(m, x0 + .055, door - .03, z0 + .055, z1 - .055, .06, D + .006, D + .045, times(t, 1.15))
    inner = WALLS[v + 1]
    room(m, x0, x1, D + .05, 1.29, z0, z1, times(inner, 1.1), inner, (.12, .10, .08), (.3, .3, .29), .7)
    if v == 0:
        curtain(m, x0 + .06, x0 + .42, D + .07, z0 + .03, z1 - .03, (.52, .50, .45), 5, .04)
        curtain(m, x1 - .36, x1 - .05, D + .07, 1.08, z1 - .03, (.52, .50, .45), 4, .04)
    if v == 1:
        slats(m, door + .034, x1 - .059, D + .06, z1 - .06, 1.45, (.43, .435, .43))
    if v == 2:
        curtain(m, x0 + .10, x1 - .06, D + .07, z0 + .03, z1 - .03, (.60, .60, .57), 16, .03)
    dim(m, x0, x1, D - .14, z0, z1)
    rail(m, -1.05, 1.05, .07, .18, 1.04)
    wood = (.30, .20, .125)
    if v == 0:                                                   # two folding chairs and a small table
        for x in (-.72, .58):
            box(m, x - .20, x + .20, .45, .82, .60, .625, wood, "flrtd")
            box(m, x - .20, x + .20, .84, .86, .78, 1.02, wood, "flrtb")
            for a in (x - .19, x + .17):
                box(m, a, a + .02, .46, .48, .18, .60, t, "flrb")
                box(m, a, a + .02, .83, .85, .18, 1.0, t, "flrb")
        box(m, -.27, .24, .42, .84, .86, .885, wood, "flrtb")
        box(m, -.03, .0, .62, .65, .18, .86, t, "flrb")
    if v == 1:                                                   # flower box on the rail and a clothes rack folded at the side
        box(m, -.75, .55, .115, .28, .88, 1.05, (.30, .17, .12), "flrtb")
        for x in (-.58, -.25, .08, .40):
            plant(m, x, .20, 1.03, .20, .24, 7, (.07, .115, .05))
    if v == 2:
        box(m, .66, 1.10, .62, .98, .18, .62, (.36, .35, .33), "flrt")
        plant(m, .88, .80, .60, .36, .95, 12, (.055, .10, .045))


# ---- the rendered house -------------------------------------------------------------------------------

HOLE = (-.575, .575, .82, 2.22)             # window of the rendered house, 1.15 x 1.40 m


def rendered(m, holes, H, tone, xs=(), zs=()):
    """A bay of an insulated, rendered wall, 30 cm. Nothing at the ends: the neighbour goes on there."""
    X = sorted({-1.3, 1.3, *xs, *[h[i] for h in holes for i in (0, 1)]})
    Z = sorted({0, H, *zs, *[h[i] for h in holes for i in (2, 3)]})
    skin(m, X, Z, 0, tone, holes)
    skin(m, sorted({-1.3, 1.3, *[h[i] for h in holes for i in (0, 1)]}), sorted({0, H, *[h[i] for h in holes for i in (2, 3)]}), .30, .6, holes, back=True, density=20)
    for x0, x1, z0, z1 in holes:
        room(m, x0, x1, 0, .30, z0, z1, None, .90, None if z0 <= 0 else .7, .62, .8)


def under_sill(edge, top, run):
    """Rain leaves a sill at its two ends; there it marks the render, further down it fades."""
    def tone(x, z):
        if z > top:
            return .985
        near = max(0, 1 - abs(abs(x) - edge) / .055)
        fall = max(0, 1 - (top - z) / run)
        return .985 * (1 - .17 * near * fall ** .8)
    return tone


@model("houseWall", "Putzwand mit Fenster", "Rendered wall, window", "wall", [2.6, 2.8, .3], tris=(40, 320))
def house_wall(m, v):
    setup(m, .5, .14)
    e = .605
    rendered(m, [HOLE], 2.8, under_sill(e, .80, .62), [-e - .055, -e, e, e + .055], [.18, .42, .62, .80])


@model("houseWallDoor", "Putzwand mit Balkontür", "Rendered wall, balcony door", "wall", [2.6, 2.8, .3], tris=(20, 320))
def house_wall_door(m, v):
    setup(m, .5, .14)
    rendered(m, [(-.80, .80, .04, 2.22)], 2.8, .985)


@model("houseWallPlain", "Putzwand", "Rendered wall", "wall", [2.6, 2.8, .3], tris=(4, 120))
def house_wall_plain(m, v):
    setup(m, .0, .14)
    rendered(m, [], 2.8, .985)


@model("houseWallEntry", "Putzwand mit Haustür", "Rendered wall, entrance", "wall", [2.6, 3.4, .3], tris=(20, 320))
def house_wall_entry(m, v):
    # Ground floor bay with the door: the wall runs down to the ground beside it, the base is a part of it.
    setup(m, .5, .14)
    rendered(m, [(-.98, .98, 0, 2.47)], 3.4, lambda x, z: .985 if z > .62 else .985, [], [.60, .62])


def white_frame(m, w, z0, z1, leaves, d=.0, tilt=None):
    """Plastic window: frame 7 cm, sashes 8 cm, 12 mm step between them."""
    from mathutils import Matrix
    c = WHITE
    frame(m, -w, w, z0, z1, .055, d, d + .07, c)
    n = len(leaves) - 1
    for i, (a, b) in enumerate(zip(leaves, leaves[1:])):
        if tilt == i:
            with m.at((0, d + .006, z0 + .05), Matrix.Rotation(math.radians(-6.5), 3, "X")):
                frame(m, a, b, 0, z1 - z0 - .10, .070, 0, .06, times(c, 1.06), faces="flrtd")
                box(m, *(sorted((a + .03, a + .045)) if i else sorted((b - .045, b - .03))), -.03, -.018, .50, .62, times(c, 1.05), "flrtd")
        else:
            frame(m, a, b, z0 + .045, z1 - .045, .070, d - .012, d + .05, times(c, 1.06))
    for z in (z0 + .035, z1 - .046):                             # grey seal all around: a fine dark line
        box(m, -w + .055, w - .055, d - .0045, d + .002, z, z + .011, (.10, .10, .10), "ft" if z < .5 else "fd")


@apart("sill")
def outside_sill(m, w, front, back, top):
    """Folded aluminium sill with upturned ends, 3.5 cm in front of the render."""
    s = times(ZINC, 1.25)
    shape = [(front, top - .055), (front, top - .022), (back, top)]
    win = m.window(*CALM, .3)
    for (d0, z0), (d1, z1), k in zip(shape, shape[1:], (.8, 1.1)):
        m.flat([(-w, d0, z0), (w, d0, z0), (w, d1, z1), (-w, d1, z1)], win, times(s, k), along=(1, 0, 0))
    m.flat([(-w, back, top - .055), (w, back, top - .055), (w, front, top - .055), (-w, front, top - .055)], win, times(s, .4), along=(1, 0, 0))
    for q in (-1, 1):
        a, b = sorted((q * w, q * (w - .022)))
        box(m, a, b, front + .002, back, top - .050, top + .012, times(s, .95), "flrt")


@apart("shutter")
def shutter_box(m, w, z1, stop, d):
    """Roller shutter in its guides, let down to `stop`."""
    c = (.47, .47, .455)
    for s in (-1, 1):
        a, b = sorted((s * w, s * (w - .035)))
        box(m, a, b, d, d + .035, stop - .9 if stop - .9 > .03 else .03, z1, times(WHITE, .95), "flr")
    n = max(1, round((z1 - stop) / .052))
    step = (z1 - stop) / n
    dim(m, -w + .035, w - .035, d + .034, stop, z1)
    win = m.window(*CALM, .1)
    for i in range(n):
        a, b = stop + i * step, stop + (i + 1) * step
        t = times(c, m.rng.uniform(.96, 1.03))
        x = w - .035
        m.flat([(-x, d + .020, a), (x, d + .020, a), (x, d + .010, a + step * .35), (-x, d + .010, a + step * .35)], win, [times(t, .60)] * 2 + [t] * 2, along=(1, 0, 0))
        m.flat([(-x, d + .010, a + step * .35), (x, d + .010, a + step * .35), (x, d + .020, b), (-x, d + .020, b)], win, [times(t, 1.05)] * 2 + [times(t, .95)] * 2, along=(1, 0, 0))
    box(m, -w + .035, w - .035, d + .004, d + .024, stop - .03, stop, times(c, .8), "fd")


@model("houseWindow", "Wohnungsfenster", "Window of a flat", "wall", [1.21, 1.455, .80], variants=6, tris=(120, 1100))
def house_window(m, v):
    # White window with two sashes 1.15 x 1.40, 14 cm back in the wall, metal sill in front, roller shutter.
    # d = 0 is the front edge of the sill, 3.5 cm in front of the render; the frame stands at d = .175.
    setup(m, .7, .25)
    z0, z1, w, F = .055, 1.455, .575, .175
    outside_sill(m, .605, 0, F + .01, z0)
    white_frame(m, w, z0, z1, [-.530, 0, .530], F, tilt=1 if v == 4 else None)
    wall = ((.20, .18, .15), (.17, .18, .18), (.21, .175, .13), (.18, .18, .17), (.16, .175, .165), (.20, .185, .16))[v]
    room(m, -.60, .60, F + .07, .795, z0 - .03, z1, wall, times(wall, 1.5), (.12, .10, .08), (.42, .41, .38), .55)
    box(m, -.60, .60, F + .071, F + .24, z0 - .02, z0 + .02, (.58, .57, .54), "ft")
    net = (.60, .60, .57)
    # In the face of the wall, 17 cm in front of the pane. The lowest 20 cm stay open: there the sun reaches frame and sill.
    dim(m, -w + .01, w - .01, .036, z0 + .20, {2: z0 + .96, 5: z0 + .26}.get(v, z1))
    if v == 0:                                                   # curtains to both sides
        curtain(m, -.56, -.30, F + .10, z0 + .03, z1 - .03, (.50, .44, .35), 4, .035)
        curtain(m, .32, .56, F + .10, z0 + .03, z1 - .03, (.50, .44, .35), 4, .035)
    if v == 1:                                                   # net curtain over the whole window
        curtain(m, -.57, .57, F + .09, z0 + .02, z1 - .02, net, 17, .026)
    if v == 2:                                                   # shutter down by a third
        shutter_box(m, w, z1, z0 + .92, F - .045)
        pot(m, -.28, F + .15, z0 + .021, .06, .11, (.28, .15, .10))
        plant(m, -.28, F + .15, z0 + .12, .15, .26, 8)
    if v == 3:                                                   # things on the sill, a picture on the wall
        pot(m, -.33, F + .15, z0 + .021, .07, .12, (.42, .41, .39))
        plant(m, -.33, F + .15, z0 + .13, .18, .38, 9)
        pot(m, .20, F + .15, z0 + .021, .05, .17, (.16, .21, .24))
        box(m, -.05, .42, .78, .793, .62, 1.05, (.34, .30, .22), "flrtd")
        box(m, -.01, .38, .777, .78, .66, 1.01, (.20, .24, .22), "f")
    if v == 4:
        curtain(m, -.56, -.18, F + .11, z0 + .03, z1 - .03, net, 6, .03)
    if v == 5:                                                   # shutter nearly closed
        shutter_box(m, w, z1, z0 + .24, F - .045)


@model("houseDoorWindow", "Balkontür", "Balcony door", "wall", [1.66, 2.22, .80], variants=4, tris=(80, 1100))
def house_door_window(m, v):
    # Balcony door with a fixed light beside it, 1.60 x 2.18 m, same place in the wall as the windows.
    setup(m, .7, .25)
    z0, z1, w, F = .04, 2.22, .80, .175
    box(m, -.83, .83, 0, F + .01, 0, z0, times(ZINC, 1.1), "ftlrd")
    white_frame(m, w, z0, z1, [-.755, -.02, .755], F)
    wall = ((.20, .18, .15), (.17, .18, .18), (.21, .175, .13), (.18, .18, .17))[v]
    room(m, -.82, .82, F + .07, .795, .01, z1, wall, times(wall, 1.4), (.15, .11, .075), (.42, .41, .38), .55)
    dim(m, -w + .01, w - .01, .036, z0 + .20, z0 + 1.34 if v == 2 else z1)
    if v == 0:
        curtain(m, .42, .80, F + .10, .04, z1 - .03, (.50, .44, .35), 6, .04)
        curtain(m, -.80, -.60, F + .10, .04, z1 - .03, (.50, .44, .35), 4, .04)
    if v == 1:
        curtain(m, -.02, .80, F + .09, .04, z1 - .03, (.60, .60, .57), 13, .026)
    if v == 2:
        shutter_box(m, w, z1, z0 + 1.30, F - .045)
    if v == 3:
        curtain(m, -.80, .80, F + .09, .04, z1 - .03, (.60, .60, .57), 24, .026)


@model("slabBalcony", "Balkon", "Balcony", "wall", [2.44, 1.28, 1.30], variants=4, tris=(200, 1400))
def balcony(m, v):
    # Precast slab, 18 cm at the wall and 15 at the edge, with a drip groove; railing of flat bars standing on
    # the slab, 1.02 m above it. d = 0 is the outer edge.
    setup(m, .6, .4)
    grey = (.46, .46, .45)
    t = ANTHRACITE
    W, D = 1.22, 1.30
    w = pick("concrete", 700, 8, 1.3, 24)
    with m.part("slab"):
        m.flat([(-W, 0, .03), (W, 0, .03), (W, 0, .18), (-W, 0, .18)], w, [times(grey, .8)] * 2 + [grey] * 2, along=(1, 0, 0))
        for s in (-1, 1):
            p = [(s * W, D, .0), (s * W, 0, .03), (s * W, 0, .18), (s * W, D, .18)]
            m.flat(p if s < 0 else p[::-1], w, times(grey, .85), along=(0, 1, 0))
        m.flat([(-W, 0, .18), (W, 0, .18), (W, D, .18), (-W, D, .18)], w, times(grey, .85), along=(1, 0, 0))
        m.flat([(-W, D, 0), (W, D, 0), (W, .05, .029), (-W, .05, .029)], w, times(grey, 1.0), along=(1, 0, 0))
        m.flat([(-W, .05, .029), (W, .05, .029), (W, 0, .03), (-W, 0, .03)], w, times(grey, .35), along=(1, 0, 0))
    a = W - .05
    with m.part("rail"):
        rail(m, -a, a, .05, .18, 1.02)
        for s in (-1, 1):                                        # the two short sides
            with m.at((s * a, 0, 0), 90 if s > 0 else -90):
                x0, x1 = (.05, D - .01) if s > 0 else (-D + .01, -.05)
                rail(m, x0, x1, -.018, .18, 1.02)
        for x, d in ((-a, .065), (a, .065), (0, .065), (-a, D - .03), (a, D - .03)):
            box(m, x - .02, x + .02, d - .02, d + .02, .18, 1.16, times(t, 1.05), "flrb")
            box(m, x - .045, x + .045, d - .035, d + .045, .18, .19, times(t, 1.2), "flrbt")
    if v == 1:                                                   # a sheet tied to the rail from the inside, as a screen
        with m.part("screen"):
            c = (.40, .42, .40)
            win = m.window("cloth", 80, .5)
            n = 10
            for i in range(n):
                p, q = -a + .02 + (2 * a - .04) * i / n, -a + .02 + (2 * a - .04) * (i + 1) / n
                k0, k1 = (.095 if i % 2 else .088), (.088 if i % 2 else .095)
                pts = [(p, k0, .32), (q, k1, .32), (q, k1, 1.10), (p, k0, 1.10)]
                m.flat(pts, win, [times(c, .9)] * 2 + [c] * 2, along=(0, 0, 1))
                with own(m, "cloth", True):
                    m.flat(pts[::-1], win, times(c, .7), along=(0, 0, 1))
    if v == 2:                                                   # flower boxes
        with m.part("box"):
            for x in (-.62, .48):
                box(m, x - .42, x + .42, -.0 + .09, .26, .98, 1.14, (.28, .16, .115), "flrtb")
                for k in range(4):
                    plant(m, x - .31 + k * .205, .175, 1.12, .17, .16, 7, m.rng.choice([(.07, .115, .05), (.09, .12, .055), (.24, .075, .065)]))
    if v in (0, 2):
        wood = (.30, .20, .125)
        with m.part("chair"):
            for x in (-.62,) if v == 0 else (.5,):
                box(m, x - .21, x + .21, .58, .96, .60, .625, wood, "flrtb")
                box(m, x - .21, x + .21, .97, .99, .80, 1.05, wood, "flrtb")
                for q in (x - .20, x + .18):
                    box(m, q, q + .02, .59, .61, .18, .60, t, "flrb")
                    box(m, q, q + .02, .96, .98, .18, 1.04, t, "flrb")
    with m.part("mark"):                                         # keeps all variants in the same box
        box(m, -.01, .01, D - .012, D - .002, 1.27, 1.28, t, "flrt")


@model("housePlinth", "Gebäudesockel", "Base of a rendered house", "wall", [2.6, .6, .082], variants=2, tris=(12, 220))
def house_plinth(m, v):
    # Coarse grey base render, 3 cm in front of the insulated wall, a zinc drip bar on top. Splashing rain has
    # darkened the lowest hand's breadth. Variant 1 has the window of the cellar, steel with a mesh.
    setup(m, .6, .12)
    c = (.300, .295, .285)
    hole = (-.40, .40, .16, .50)
    zs = [0, .10, .24, .57] if v == 0 else [0, .10, .16, .50, .57]
    xs = [-1.3, -.4, .4, 1.3]
    tone = lambda x, z: times(c, .60 if z < .05 else .82 if z < .12 else 1.0)
    skin(m, xs, zs, 0, tone, [hole] if v else (), strip="concrete", density=44, x=520)
    box(m, -1.3, 1.3, -.012, .07, .572, .60, times(ZINC, .85), "ftd")
    if v:
        room(m, *hole[:2], 0, .05, *hole[2:], (.035, .037, .040), times(c, .8), times(c, .8), times(c, .5), .8)
        frame(m, *hole, .03, .030, .05, (.20, .21, .215), faces="flrtd")
        for i in range(1, 10):
            x = hole[0] + .03 + i * .074
            box(m, x - .003, x + .003, .034, .040, .19, .47, (.24, .25, .255), "flr")
    quad(m, [(1.3, .07, 0), (-1.3, .07, 0), (-1.3, .07, .57), (1.3, .07, .57)], .3, (1, 0, 0))


@model("zincPipe", "Fallrohr", "Downpipe", "metal", [.13, 2.8, .17], axis="y", tris=(20, 200))
def downpipe(m, v):
    # Zinc pipe 10 cm, one socket and one clip per storey; the clip holds it 3 cm off the wall.
    setup(m, .4, .15)
    ring = lambda z, r: [V((x, .067 + y, z)) for x, y in circle(8, r)]
    with m.part("pipe"):
        rows = [(0, .050), (2.44, .050), (2.45, .058), (2.53, .058), (2.54, .050), (2.8, .050)]
        m.loft([ring(z, r) for z, r in rows], *STEEL, tone=lambda i, j: times(ZINC, (.9, 1, .7, 1.05, .9, 1)[i]), smooth=50)
        m.cap(ring(0, .05)[::-1], *STEEL, tone=times(ZINC, .4))
        m.cap(ring(2.8, .05), *STEEL, tone=times(ZINC, .4))
    with m.part("clip"):
        rows = [(1.30, .050), (1.301, .0565), (1.329, .0565), (1.33, .050)]
        m.loft([ring(z, r * 1.15) for z, r in rows], *STEEL, tone=times(GALVANISED, 1.2), smooth=50)
        box(m, -.012, .012, .12, .17, 1.305, 1.325, GALVANISED, "flrtd")


# ---- on the roof ----------------------------------------------------------------------------------------

@model("roofStair", "Dachaufbau", "Stair head", "wall", [3.0, 2.55, 2.6], tris=(60, 500))
def roof_stair(m, v):
    # The stairs come out on the roof: small house clad in pale metal sheet, steel door with a lamp, its own
    # roof with a fall and a gutter, standing on a dark upstand against snow.
    setup(m, .6, .4)
    m.ground = True
    c = (.40, .405, .40)
    W, D = 1.42, 2.52
    with m.part("upstand"):
        box(m, -W + .02, W - .02, .06, D - .02, 0, .22, (.075, .075, .078), "fblrt")
    with m.part("walls"):
        n = 9
        for k in range(n):                                        # cladding in sheets, each a shade different
            a, b = -W + 2 * W * k / n, -W + 2 * W * (k + 1) / n
            t = times(c, 1 + m.vary(.03))
            if not -.62 < (a + b) / 2 < .32:
                quad(m, [(a + .004, .04, .20), (b - .004, .04, .20), (b - .004, .04, 2.40), (a + .004, .04, 2.40)], [times(t, .85)] * 2 + [t] * 2, (0, 0, 1))
            quad(m, [(b - .004, D, .20), (a + .004, D, .20), (a + .004, D, 2.40), (b - .004, D, 2.40)], [times(t, .85)] * 2 + [t] * 2, (0, 0, 1))
        for k in range(8):
            a, b = .04 + (D - .04) * k / 8, .04 + (D - .04) * (k + 1) / 8
            for s in (-1, 1):
                t = times(c, 1 + m.vary(.03))
                p = [(s * W, b - .004, .20), (s * W, a + .004, .20), (s * W, a + .004, 2.40), (s * W, b - .004, 2.40)]
                quad(m, p if s < 0 else p[::-1], [times(t, .85)] * 2 + [t] * 2, (0, 0, 1))
        x0, x1 = -W + 2 * W * 3 / n, -W + 2 * W * 5 / n + .316
        quad(m, [(x0, .04, 2.16), (x1, .04, 2.16), (x1, .04, 2.40), (x0, .04, 2.40)], c, (0, 0, 1))
        box(m, -W + .02, W - .02, .066, D - .02, .2001, 2.3999, (.14, .14, .14), "fblr")
    with m.part("door"):
        t = (.155, .165, .170)
        frame(m, x0, x1, .10, 2.16, .05, .02, .09, times(t, .9), faces="flrtd")
        box(m, x0 + .052, x1 - .052, .045, .075, .16, 2.105, t, "f")
        box(m, x1 - .17, x1 - .05 - .02, .012, .03, 1.10, 1.125, times(GALVANISED, 1.6), "flrtd")
        box(m, x1 - .10, x1 - .075, .03, .045, 1.02, 1.20, times(GALVANISED, 1.4), "flrtd")
    with m.part("lamp"):
        box(m, x1 + .14, x1 + .30, -.03, .04, 1.95, 2.09, {"f": (.82, .80, .72), "l": .5, "r": .5, "t": (.1, .1, .1), "d": .9}, "flrtd")
    with m.part("roof"):
        box(m, -1.5, 1.5, -.04, 2.56, 2.40, 2.53, times(ZINC, 1.0), "fblrtd")
        box(m, -1.49, 1.49, -.03, 2.55, 2.53, 2.55, (.085, .085, .088), "fblrt")
    with m.part("step"):
        box(m, x0 - .1, x1 + .1, -.03 - .0, .05, 0, .10, (.33, .33, .32), "flrt")


@model("roofVent", "Lüftungsgerät", "Ventilation unit", "metal", [2.1, 1.25, 1.15], tris=(80, 700))
def roof_vent(m, v):
    # Box of an air handling unit on two beams, so that the water can run under it: service doors with
    # handles, a weather grille for the air coming in, a hood for the air going out.
    setup(m, .6, .4)
    m.ground = True
    c = times(GALVANISED, 1.45)
    for k, d in enumerate((.18, .86)):
        with m.part(f"beam.{k}"):
            box(m, -1.0, .78, d, d + .12, 0, .16, (.30, .30, .295), "fblrt")
    with m.part("box"):
        box(m, -1.0, .78, .04, 1.08, .16, 1.08, c, "fblrtd")
    for k, (a, b) in enumerate(((-.97, -.40), (-.37, .20))):
        with m.part(f"door.{k}"):
            box(m, a, b, .026, .041, .21, 1.03, times(c, 1.06), "flrtd")
            for z in (.36, .86):
                box(m, b - .09, b - .04, .004, .028, z, z + .035, (.05, .05, .055), "flrtd")
    with m.part("grille"):
        frame(m, .25, .75, .24, 1.00, .03, .020, .041, c, faces="flrtd")
        box(m, .28, .72, .036, .039, .27, .97, (.05, .05, .05), "f")
        for i in range(9):
            z = .275 + i * .077
            quad(m, [(.28, .022, z), (.72, .022, z), (.72, .037, z + .066), (.28, .037, z + .066)], [c] * 2 + [times(c, .4)] * 2, (1, 0, 0))
    with m.part("lid"):
        box(m, -1.04, .82, .0, 1.12, 1.08, 1.12, times(ZINC, 1.05), "fblrtd")
    with m.part("hood"):                                          # the duct turns down, so no rain gets in
        prof = [(.78, .84), (.96, .84), (1.10, .62), (1.10, .32), (1.0, .32), (.78, .40)]
        r0 = [V((x, .30, z)) for x, z in prof]
        r1 = [V((x, .84, z)) for x, z in prof]
        m.loft([r0, r1], *STEEL, tone=lambda i, j: times(c, (1.0, 1.05, 1.0, .9, .35, .5)[j]), free=True)
        m.cap(r0[::-1], *STEEL, tone=times(c, .95))
        m.cap(r1, *STEEL, tone=times(c, .95))
    with m.part("cable"):
        box(m, -1.05, -1.0, .48, .56, .55, .72, (.34, .34, .335), "fblrt")
        box(m, -1.035, -1.015, .51, .53, 0, .55, (.06, .06, .06), "fblr")
    with m.part("top"):
        box(m, -.55, -.15, .40, .75, 1.12, 1.25, times(c, .98), "fblrt", inset=.03)


@model("roofPipe", "Entlüftungsrohr", "Vent pipe with hood", "metal", [.36, .95, .36], axis="y", variants=3, tris=(40, 260))
def roof_pipe(m, v):
    # Vent of a bathroom or a drain: collar that seals it to the roof, pipe, and a hood that keeps the rain out.
    # 0 flat hood on three feet, 1 pipe with a cone, 2 twin vent, thicker and turned over.
    setup(m, .4, .2)
    m.ground = True
    c = (times(GALVANISED, 1.25), times(ZINC, .95), (.30, .30, .295))[v]
    r = (.062, .08, .10)[v]
    ring = lambda z, q: [V((x, y, z)) for x, y in circle(8, q)]
    with m.part("collar"):
        rows = [(0, .18), (.012, .18), (.03, r + .05), (.13, r + .012), (.14, r)]
        m.loft([ring(z, q * (1 / math.cos(math.pi / 8) if k < 2 else 1)) for k, (z, q) in enumerate(rows)], *STEEL, tone=lambda i, j: times((.10, .10, .105), (.7, 1, 1.1, 1.2, .8)[i]), smooth=40)
        m.cap(ring(0, .18 / math.cos(math.pi / 8))[::-1], *STEEL, tone=.1)
    with m.part("pipe"):
        m.loft([ring(.12, r), ring(.82, r)], *STEEL, tone=lambda i, j: times(c, (.7, 1)[i]), smooth=50)
        m.cap(ring(.82, r), *STEEL, tone=(.02, .02, .02))
    with m.part("hood"):
        if v == 2:
            rows = [(.74, r + .03), (.75, r + .035), (.90, r + .035), (.95, r * .6)]
        elif v == 1:
            rows = [(.85, .145), (.856, .148), (.95, .012)]
        else:
            rows = [(.875, .12), (.88, .123), (.915, .118), (.95, .05)]
        m.loft([ring(z, q) for z, q in rows], *STEEL, tone=lambda i, j: times(c, (.5, .9, 1.1, 1.15)[min(i, 3)]), smooth=35)
        m.cap(ring(*rows[0])[::-1], *STEEL, tone=times(c, .3))
        m.cap(ring(*rows[-1]), *STEEL, tone=times(c, 1.1))
    for k in range(3):
        a = k * math.tau / 3
        with m.part(f"foot.{k}"):
            x, y = math.cos(a) * (r + .004), math.sin(a) * (r + .004)
            box(m, x - .006, x + .006, y - .006, y + .006, .72, .89, times(c, .8), "fblr")


@model("roofDome", "Lichtkuppel", "Roof light", "wall", [1.2, .48, 1.2], tris=(30, 260))
def roof_dome(m, v):
    # Roof light over an inner room: insulated upstand with a metal sheet, curved shell of milky plastic.
    setup(m, .5, .25)
    m.ground = True
    with m.part("upstand"):
        ring = lambda z, a: [V((x * a, y * a, z)) for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
        m.loft([ring(0, .60), ring(.24, .53)], *STEEL, tone=lambda i, j: (.085, .17)[i], free=True)
        m.cap(ring(.24, .53), *STEEL, tone=.3)
    with m.part("rim"):
        m.loft([ring(.24, .56), ring(.285, .56)], *STEEL, tone=times(GALVANISED, 1.7), free=True)
        m.cap(ring(.24, .56)[::-1], *STEEL, tone=.1)
        m.cap(ring(.285, .56), *STEEL, tone=times(GALVANISED, 1.6))
    with m.part("shell"):
        sq = lambda z, a, c: [V((x, y, z)) for x, y in ((a - c, -a), (a, -a + c), (a, a - c), (a - c, a), (-a + c, a), (-a, a - c), (-a, -a + c), (-a + c, -a))]
        rows = [(.284, .525, .05), (.33, .50, .07), (.40, .41, .10), (.455, .25, .08), (.48, .06, .02)]
        m.loft([sq(*q) for q in rows], *STEEL, tone=lambda i, j: times((.62, .67, .70), (.7, .85, .95, 1.05, 1.1)[i]), smooth=60)
        m.cap(sq(*rows[-1]), *STEEL, tone=(.68, .73, .76))


# ---- street -----------------------------------------------------------------------------------------------

@model("paveSlab", "Gehwegplatte", "Pavement slab", "stone", [.5, .06, .5], variants=5, collider="box", tris=(10, 60))
def pave_slab(m, v):
    # Concrete slab 50 x 50, edges broken 5 mm. Laid by the hundred: only the tone tells them apart; one has lost
    # a corner, one is newer and paler.
    setup(m, .0, .1)
    tone = ((.36, .355, .34), (.375, .365, .35), (.345, .34, .33), (.365, .36, .345), (.42, .415, .40))[v]
    e = .005
    cut = .055 if v == 3 else 0
    low = [(-.25, -.25), (.25, -.25), (.25, .25), (-.25, .25)]
    top = [(x * (1 - e / .25), y * (1 - e / .25)) for x, y in low]
    w = pick("concrete", (180, 730, 420, 1010, 1300)[v], 6, .5, 50)
    for i in range(4):
        k = (i + 1) % 4
        m.flat([(*low[i], .05), (*low[k], .05), (*top[k], .06), (*top[i], .06)], w, times(tone, .62), along=(low[k][0] - low[i][0], low[k][1] - low[i][1], 0))
        m.flat([(*low[i], 0), (*low[k], 0), (*low[k], .05), (*low[i], .05)], w, times(tone, .45), along=(low[k][0] - low[i][0], low[k][1] - low[i][1], 0))
    if cut:
        a, b = top[2]
        pts = [top[0], top[1], (a, b - cut), (a - cut * 1.3, b), top[3]]
        m.flat([(*pts[0], .06), (*pts[1], .06), (*pts[2], .06)], w, tone, along=(1, 0, 0))
        m.flat([(*pts[0], .06), (*pts[2], .06), (*pts[3], .06), (*pts[4], .06)], w, tone, along=(1, 0, 0))
        m.flat([(a, b - cut, .06), (a + e, b + e, .05), (a - cut * 1.3, b, .06)], w, times(tone, .55), along=(1, 0, 0))
    else:
        m.flat([(*p, .06) for p in top], w, [times(tone, k) for k in (.97, 1.0, 1.02, .99)], along=(1, 0, 0))


@model("streetKerb", "Bordstein kurz", "Short kerb stone", "stone", [.5, .22, .15], variants=4, collider="box", tris=(20, 120))
def kerb_stone(m, v):
    # Kerb of concrete 15 cm wide in lengths of half a metre, as used for bends: the road side slopes and has a
    # rounded edge, blackened by tyres at the foot. d = 0 is the side of the road.
    setup(m, .0, .1)
    grey = ((.50, .495, .48), (.53, .525, .505), (.475, .47, .46), (.515, .505, .485))[v]
    wear = ((0, .002, .001, 0), (.001, .004, .002, 0), (0, .001, .006, .002), (.003, .001, .002, .010))[v]
    prof = [(.150, 0), (.150, .212), (.144, .22), (.040, .22), (.022, .212), (.014, .195), (0, .09), (0, 0)]
    light = (.5, .7, .95, 1.06, 1.05, .98, .62, .5)
    rings = []
    for x, q in zip((-.25, -.09, .10, .25), wear):
        rings.append([V((x, d + (q if z > .15 and d < .05 else 0), z - (q * .6 if z > .2 else 0))) for d, z in prof])
    m.loft(rings, "concrete", 60, tone=lambda i, j: times(grey, light[j] * (.93 if i in (0, 3) else 1)), smooth=35, skip=(7,))
    for r in (rings[0][::-1], rings[-1]):
        m.cap(r, "concrete", 60, tone=times(grey, .4))


@model("gutterSlab", "Rinnenplatte", "Gutter slab", "stone", [.5, .06, .3], variants=3, tris=(10, 60))
def gutter_slab(m, v):
    # Row of flat slabs between asphalt and kerb. It lies a finger lower in the middle and is dark there.
    setup(m, .0, .1)
    c = ((.255, .25, .24), (.27, .265, .25), (.24, .235, .23))[v]
    w = pick("concrete", (240, 800, 1400)[v], 30, .3, 60)
    ds = [(0, .06, .95), (.10, .052, .72), (.19, .051, .66), (.30, .06, .85)]
    for (d0, z0, a), (d1, z1, b) in zip(ds, ds[1:]):
        m.flat([(-.246, d0, z0), (.246, d0, z0), (.246, d1, z1), (-.246, d1, z1)], w, [times(c, a)] * 2 + [times(c, b)] * 2, along=(1, 0, 0))
    for s in (-1, 1):
        p = [(s * .25, .30, .0), (s * .25, 0, 0), (s * .246, 0, .06), (s * .246, .30, .06)]
        m.flat(p if s < 0 else p[::-1], w, times(c, .4), along=(0, 1, 0))
    m.flat([(-.25, 0, 0), (.25, 0, 0), (.246, 0, .06), (-.246, 0, .06)], w, times(c, .6), along=(1, 0, 0))
    m.flat([(.25, .30, 0), (-.25, .30, 0), (-.246, .30, .06), (.246, .30, .06)], w, times(c, .6), along=(1, 0, 0))


@model("drainCover", "Straßenablauf", "Road drain", "metal", [.5, .03, .3], tris=(40, 260))
def drain_cover(m, v):
    # Cast iron grating 50 x 30 in the gutter, slots across the run so that no bicycle wheel gets caught.
    setup(m, .0, .1)
    iron = (.095, .090, .085)
    frame_ = lambda a, b, c, d: bar_of(m, a, b, c, d, 0, .03, {"f": times(iron, .8), "b": times(iron, .8), "l": times(iron, .8), "r": times(iron, .8), "t": times(iron, 1.35), "d": .05}, "fblrt")
    for k, q in enumerate(((-.25, -.215, 0, .30), (.215, .25, 0, .30), (-.215, .215, 0, .035), (-.215, .215, .265, .30))):
        with m.part(f"frame.{k}"):
            frame_(*q)
    with m.part("pit"):
        quad(m, [(-.215, .035, .004), (.215, .035, .004), (.215, .265, .004), (-.215, .265, .004)], (.008, .008, .009), (1, 0, 0))
    with m.part("bars"):
        for i in range(8):
            a = -.200 + i * .0525
            box(m, a, a + .030, .035, .265, .006, .027, times(iron, 1.25), "lrt")
        box(m, -.215, .215, .140, .160, .006, .0265, times(iron, 1.2), "fbt")


@model("manhole", "Kanaldeckel", "Manhole cover", "metal", [.78, .012, .78], tris=(40, 300))
def manhole(m, v):
    # Round cover 62 cm in an iron ring, studs worn bright by the tyres, two holes to lift it.
    setup(m, .0, .1)
    iron = (.105, .100, .094)
    n = 20
    ring = lambda r, z: [V((x, y, z)) for x, y in circle(n, r)]
    with m.part("ring"):
        m.loft([ring(.395, 0), ring(.385, .010), ring(.325, .010), ring(.322, .003)], *STEEL, tone=lambda i, j: times(iron, (.8, 1.1, 1.1, .2)[i]), free=True)
    with m.part("lid"):
        top = ring(.318, .010)
        m.loft([ring(.320, .002), top], *STEEL, tone=times(iron, .4), free=True)
        m.cap(top, *STEEL, tone=times(iron, .9))
    with m.part("studs"):
        for r, k in ((.06, 4), (.14, 8), (.22, 13), (.285, 17)):
            for i in range(k):
                a = (i + .5 * (r > .1)) / k * math.tau
                x, y = math.cos(a) * r, math.sin(a) * r
                s = .020
                u, w = V((math.cos(a), math.sin(a), 0)) * s, V((-math.sin(a), math.cos(a), 0)) * s
                p = V((x, y, .012))
                m.flat([p - u - w, p + u - w, p + u + w, p - u + w], m.window(*STEEL, .05), times(iron, 1.9), along=u)


@model("streetLamp", "Straßenleuchte", "Street lamp", "metal", [.16, 4.6, 1.15], axis="y", tris=(80, 420))
def street_lamp(m, v):
    # Plain steel mast 4.5 m, 11 cm at the foot and 6 at the top, set into the ground with a collar; a short arm
    # carries a flat lamp over the kerb. The door for the fuse is 60 cm above the ground. The arm points to -Y.
    setup(m, .5, .2)
    m.ground = True
    t = ANTHRACITE
    y0 = .0
    ring = lambda z, r: [V((x, y0 + y, z)) for x, y in circle(10, r)]
    with m.part("collar"):
        m.loft([ring(0, .078), ring(.02, .078), ring(.035, .060)], *STEEL, tone=times(t, .9), smooth=30)
    with m.part("mast"):
        rows = [(.0, .056), (.35, .0555), (1.10, .054), (1.13, .044), (4.52, .032)]
        m.loft([ring(*q) for q in rows], *STEEL, tone=lambda i, j: times(t, (.7, .95, 1, .9, 1)[i]), smooth=40)
        m.cap(ring(*rows[-1]), *STEEL, tone=t)
    with m.part("door"):
        box(m, -.030, .030, -.0565, -.040, .55, .87, times(t, 1.08), "flrtd")
    with m.part("arm"):
        a, b = V((0, 0, 4.40)), V((0, -.62, 4.50))
        d = (b - a).normalized()
        up = V((1, 0, 0)).cross(d)
        rings = [[p + V((1, 0, 0)) * c * r + up * q * r for c, q in circle(8, 1)][::-1] for p, r in ((a, .026), (b, .024))]
        m.loft(rings, *STEEL, tone=t, smooth=50)
        m.cap(rings[1], *STEEL, tone=t)
        m.cap(rings[0][::-1], *STEEL, tone=t)
    with m.part("head"):
        prof = [(-.072, -.52), (.072, -.52), (.080, -.60), (.080, -1.02), (.055, -1.072), (-.055, -1.072), (-.080, -1.02), (-.080, -.60)]
        low = [V((x, y, 4.475)) for x, y in prof][::-1]
        high = [V((x, y, 4.535)) for x, y in prof][::-1]
        roof = [V((x * .7, -.795 + (y + .795) * .86, 4.565)) for x, y in prof][::-1]
        m.loft([low, high, roof], *STEEL, tone=lambda i, j: times(t, (.9, 1.1, 1.25)[i]), free=True)
        m.cap(low[::-1], *STEEL, tone=times(t, .7))
        m.cap(roof, *STEEL, tone=times(t, 1.25))
    with m.part("glass"):
        box(m, -.055, .055, -1.0, -.66, 4.468, 4.476, {"f": .8, "b": .8, "l": .8, "r": .8, "t": .2, "d": (.95, .94, .88)}, "fblrd")
    with m.part("tip"):
        box(m, -.008, .008, -.72, -.70, 4.56, 4.60, t, "fblrt")


@model("blockStep", "Blockstufe", "Block step", "stone", [.34, .17, 1.5], axis="z", tris=(14, 80))
def stair_step(m, v):
    # Solid precast step between the two stringers: front at -X, 3 cm under the next one, its edge broken, with two
    # rough strips so that nobody slips.
    setup(m, .0, .1)
    c = (.44, .435, .42)
    X, Y = .17, .75
    w = pick("concrete", 900, 20, .4, 46)
    prof = [(-X, 0), (-X, .158), (-X + .010, .17), (X, .17), (X, 0)]
    tones = (.62, .96, 1.08, .80, .5)
    for (x0, z0), (x1, z1), a, b in zip(prof, prof[1:] + prof[:1], tones, tones[1:] + tones[:1]):
        m.flat([(x0, -Y, z0), (x1, -Y, z1), (x1, Y, z1), (x0, Y, z0)], w, [times(c, a), times(c, b), times(c, b), times(c, a)], along=(0, 1, 0))
    for s in (-1, 1):
        p = [(x, s * Y, z) for x, z in prof]
        p = p if s > 0 else p[::-1]
        m.flat([p[0], p[1], p[2]], w, times(c, .7), along=(1, 0, 0))
        m.flat([p[0], p[2], p[3], p[4]], w, times(c, .7), along=(1, 0, 0))
    with m.part("grip"):
        for x in (-X + .030, -X + .055):
            m.flat([(x, -Y + .05, .1704), (x + .012, -Y + .05, .1704), (x + .012, Y - .05, .1704), (x, Y - .05, .1704)], w, (.10, .10, .10), along=(0, 1, 0))


@model("stairStringer", "Treppenwange", "Stringer", "metal", [3.0, .28, .05], tris=(10, 60))
def stringer(m, v):
    # Flat steel 280 x 12 with a flange: carries the steps on angles welded to its inner side.
    setup(m, .0, .1)
    t = ANTHRACITE
    with m.part("web"):
        box(m, -1.5, 1.5, .017, .033, .012, .268, t, "fblr")
    with m.part("flange"):
        box(m, -1.5, 1.5, 0, .05, 0, .012, times(t, .9), "fblrtd")
        box(m, -1.5, 1.5, 0, .05, .268, .28, times(t, 1.2), "fblrtd")


@model("shopAwning", "Markise", "Awning", "wall", [2.3, .62, 1.15], variants=2, tris=(40, 300))
def awning(m, v):
    # Cloth on a roller under the band, held out by two folding arms, with a straight valance. Calm woven colour.
    setup(m, .5, .5)
    c = ((.30, .27, .21), (.13, .17, .155))[v]
    w = m.window("cloth", 60, 1.0)
    n = 8
    with m.part("cloth"):
        for i in range(n):
            a, b = -1.11 + 2.22 * i / n, -1.11 + 2.22 * (i + 1) / n
            t = times(c, 1 + m.vary(.03))
            s = lambda x: -.012 * math.sin((x + 1.11) / 2.22 * math.pi)        # the front bar hangs a little
            p = [(a, .03, .19 + s(a)), (b, .03, .19 + s(b)), (b, 1.08, .55), (a, 1.08, .55)]
            m.flat(p, w, [times(t, 1.1)] * 2 + [t] * 2, along=(0, 1, 0))
            with own(m, "under", True):
                m.flat(p[::-1], w, times(t, .62), along=(0, 1, 0))
            k = .012 if i % 2 else 0
            p = [(a, .028 + k, .0), (b, .028 + (.012 - k), .0), (b, .03, .19 + s(b)), (a, .03, .19 + s(a))]
            m.flat(p, w, [times(t, .95)] * 2 + [t] * 2, along=(0, 0, 1))
            with own(m, "under", True):
                m.flat(p[::-1], w, times(t, .6), along=(0, 0, 1))
    with m.part("bar"):
        box(m, -1.13, 1.13, .046, .080, .150, .180, (.50, .50, .49), "fblrd")
    with m.part("case"):
        box(m, -1.15, 1.15, 1.03, 1.15, .50, .62, (.50, .50, .49), "flrtd")
    for s in (-1, 1):
        with m.part(f"arm.{s}"):
            a, b, q = V((s * .9, 1.05, .50)), V((s * .55, .55, .34)), V((s * .95, .05, .172))
            for p, r in ((a, b), (b, q)):
                d = (r - p).normalized()
                side = d.cross(V((0, 0, 1))).normalized() * .014
                up = V((0, 0, .016))
                ring = lambda e: [e + side - up, e + side + up, e - side + up, e - side - up]
                m.loft([ring(p), ring(r)], *STEEL, tone=(.42, .42, .41), free=True)


@model("pipeFlange", "Rohrflansch", "Pipe flange", "metal", [.09, .56, .56], tris=(60, 460))
def pipe_flange(m, v):
    # Two rings welded to the pipe ends and eight bolts through both, a gasket between them.
    setup(m, .4, .1)
    c = times(GALVANISED, 1.05)
    circ = lambda x, r: [V((x, math.cos(a) * r, .28 + math.sin(a) * r)) for a in ((k + .5) / 16 * math.tau for k in range(16))]
    rows = [(-.030, .20), (-.030, .275), (-.026, .28), (-.005, .28), (-.004, .268), (.004, .268), (.005, .28), (.026, .28), (.030, .275), (.030, .20)]
    m.loft([circ(x, r) for x, r in rows], *STEEL, tone=lambda i, j: times(c, (.7, .95, 1.1, 1, .3, .3, 1, 1.1, .95, .7)[i]), smooth=30)
    for k in range(8):
        a = (k + .5) / 8 * math.tau
        with m.part(f"bolt.{k}"):
            y, z = math.cos(a) * .24, .28 + math.sin(a) * .24
            lo = [V((-.045, y + p, z + q)) for p, q in circle(6, .014)]
            hi = [V((.045, y + p, z + q)) for p, q in circle(6, .014)]
            m.loft([lo, hi], *STEEL, tone=times(c, .8), free=True)
            m.cap(lo[::-1], *STEEL, tone=c)
            m.cap(hi, *STEEL, tone=c)


@model("bayBase", "Sockel einer Wandplatte", "Base of a closed bay", "wall", [2.4, .3, .12], tris=(4, 40))
def bay_base(m, v):
    # The dark base of the columns goes on along a closed bay.
    setup(m, .5, .1)
    plinth(m, -1.2, 1.2, 0, .12)


@model("plinthShort", "Gebäudesockel kurz", "Base beside the door", "wall", [.32, .6, .082], tris=(8, 80))
def plinth_short(m, v):
    setup(m, .6, .12)
    c = (.300, .295, .285)
    skin(m, [-.16, .16], [0, .10, .24, .57], .012, lambda x, z: times(c, .60 if z < .05 else .82 if z < .12 else 1.0), strip="concrete", density=44, x=520)
    box(m, -.16, .16, 0, .082, .572, .60, times(ZINC, .85), "ftdlr")
    for s_ in (-1, 1):
        p = [(s_ * .16, .082, 0), (s_ * .16, .012, 0), (s_ * .16, .012, .572), (s_ * .16, .082, .572)]
        quad(m, p if s_ < 0 else p[::-1], times(c, .7), (0, 0, 1))


@model("bellPanel", "Klingeltafel", "Bell panel", "metal", [.17, .46, .018], tris=(40, 320))
def bell_panel(m, v):
    setup(m, .0, .1)
    bells(m, 0, 0, .018, 4)


@model("railNode", "Geländerknoten", "Railing joint", "metal", [.066, .056, .066], tris=(8, 40))
def rail_node(m, v):
    # Square sleeve over the meeting ends of the handrails, where they are welded to the post.
    setup(m, .0, .1)
    a, e = .033, .004
    ring = lambda z, q: [V((x * (a - q), y * (a - q), z)) for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
    m.loft([ring(0, 0), ring(.052, 0), ring(.056, e)], *STEEL, tone=lambda i, j: times(ANTHRACITE, (.8, 1.1, 1.6)[i]), free=True)
    m.cap(ring(.056, e), *STEEL, tone=times(ANTHRACITE, 1.6))
    m.cap(ring(0, 0)[::-1], *STEEL, tone=times(ANTHRACITE, .5))


@model("deckBeam", "Unterzug", "Beam under a deck", "wall", [3.5, .35, .3], tris=(10, 60))
def deck_beam(m, v):
    # Downstand beam cast with the slab, from column to column.
    setup(m, .0, .1)
    c = .018
    ring = lambda x: [V((x, y, z)) for y, z in ((-.15 + c, 0), (.15 - c, 0), (.15, c), (.15, .35), (-.15, .35), (-.15, c))]
    m.loft([ring(-1.75), ring(1.75)], "plaster", 50, tone=lambda i, j: times(CONCRETE, (.62, .62, .9, .78, .78, .9)[j]), free=True)
    for r in (ring(-1.75)[::-1], ring(1.75)):
        m.cap(r, "plaster", 50, tone=times(CONCRETE, .8))


# ---- house with continuous bands -----------------------------------------------------------------------

@model("bandPanel", "Brüstungsband", "Parapet band", "wall", [2.4, 1.1, .25], tris=(60, 420))
def band_panel(m, v):
    # Parapet of washed concrete with flat vertical ribs, panel against panel over the whole front with a 15 mm
    # joint. A smooth border frames the ribs; the metal sill on top stands 3 cm proud.
    setup(m, .6, .06)
    c = 1.0
    h, x = 1.085, 1.1925
    front, back = .030, .25
    w = m.window("concrete", 50, .46)
    smooth = lambda z: .97 if z > .1 else .88
    skin(m, [-x, x], [.0, .09], front, lambda a, z: .80 if z < .01 else .96)
    skin(m, [-x, x], [1.0, 1.06], front, .95)
    for s_ in (-1, 1):
        a, b = sorted((s_ * x, s_ * (x - .07)))
        skin(m, [a, b], [.09, 1.0], front, .96)
    n = 15
    pitch = 2 * (x - .07) / n
    win = pick("concrete", 560, 2, .92, 64)
    for i in range(n):
        a = -x + .07 + i * pitch
        g, q = .022, .018                                         # half the groove, its depth
        pts = [(a, front + q), (a + g, front + q), (a + g + .012, front), (a + pitch - g - .012, front), (a + pitch - g, front + q), (a + pitch, front + q)]
        for (x0, d0), (x1, d1), t in zip(pts, pts[1:], (.42, .62, .90 * m.rng.uniform(.96, 1.04), .62, .42)):
            m.flat([(x0, d0, .09), (x1, d1, .09), (x1, d1, 1.0), (x0, d0, 1.0)], win, [times(c, t * .92)] * 2 + [times(c, t)] * 2, along=(0, 0, 1))
    w = m.window("plaster", 64, .25)
    m.flat([(-x, back, 0), (x, back, 0), (x, front, 0), (-x, front, 0)], w, .5, along=(1, 0, 0))
    for s_ in (-1, 1):
        p = [(s_ * x, back, 0), (s_ * x, front, 0), (s_ * x, front, h), (s_ * x, back, h)]
        m.flat(p if s_ < 0 else p[::-1], w, .35, along=(0, 0, 1))
        a, b = sorted((s_ * x, s_ * 1.2))
        quad(m, [(a, .06, 0), (b, .06, 0), (b, .06, h), (a, .06, h)], .2, (0, 0, 1))
    quad(m, [(1.2, back, 0), (-1.2, back, 0), (-1.2, back, h), (1.2, back, h)], .6, (1, 0, 0))
    for (d0, z0), (d1, z1), t in zip([(0, 1.045), (0, 1.072)], [(0, 1.072), (.25, 1.10)], (.42, .58)):
        quad(m, [(-1.2, d0, z0), (1.2, d0, z0), (1.2, d1, z1), (-1.2, d1, z1)], times((.9, 1, 1.12), t), (1, 0, 0))
    quad(m, [(-1.2, .031, 1.045), (1.2, .031, 1.045), (1.2, 0, 1.045), (-1.2, 0, 1.045)], .3, (1, 0, 0))


@model("bandCorner", "Brüstungsband Ecke", "Parapet band, corner", "wall", [.42, 1.1, .42], tris=(20, 120))
def band_corner(m, v):
    # Smooth corner stone of the band; outer corner at the front left. Its metal sill runs round the corner.
    setup(m, .5, .08)
    c, o, a = .015, .03, .42
    ring = lambda z: [V((x, y, z)) for x, y in ((o + c, o), (a - .0075, o), (a - .0075, a - .0075), (o, a - .0075), (o, o + c))]
    rows = [(0, .6), (.02, .82), (.10, .95), (1.06, .96)]
    m.loft([ring(z) for z, _ in rows], "plaster", 64, tone=lambda i, j: rows[i][1], free=True)
    m.cap(ring(0)[::-1], "plaster", 64, tone=.45)
    plate = lambda z: [V((x, y, z)) for x, y in ((0, 0), (a, 0), (a, a), (0, a))]
    with m.part("sill"):
        m.loft([plate(1.045), plate(1.072)], *STEEL, tone=times((.9, 1, 1.12), .42), free=True)
        m.cap(plate(1.045)[::-1], *STEEL, tone=.3)
        top = [V((0, 0, 1.072)), V((a, 0, 1.072)), V((a, .25, 1.1)), V((.25, .25, 1.1)), V((.25, a, 1.1)), V((0, a, 1.072))]
        m.flat([top[0], top[1], top[2], top[3]], m.window(*CALM, .3), times((.9, 1, 1.12), .58), along=(1, 0, 0))
        m.flat([top[0], top[3], top[4], top[5]], m.window(*CALM, .3), times((.9, 1, 1.12), .58), along=(0, 1, 0))


@model("windowFin", "Fensterpfosten", "Window post", "metal", [.06, 1.9, .14], axis="y", tris=(8, 30))
def window_fin(m, v):
    # Slim metal post in front of the joint between two windows.
    setup(m, .0, .1)
    box(m, -.03, .03, 0, .14, 0, 1.9, times(ANTHRACITE, 1.35), "flrtd")


@model("roofChimney", "Schornstein", "Chimney", "wall", [1.25, 1.35, .6], tris=(30, 260))
def roof_chimney(m, v):
    # Two flues in one rendered stack, zinc collar at the foot, a concrete plate with a drip edge on top.
    setup(m, .5, .25)
    m.ground = True
    with m.part("collar"):
        box(m, -.60, .60, -.0, .60, 0, .18, times(ZINC, .9), "fblrt", inset=.0)
    with m.part("stack"):
        ring = lambda z: [V((x, y, z)) for x, y in ((.54, .05), (.54, .55), (-.54, .55), (-.54, .05))]
        rows = [(.15, .8), (.45, .95), (1.0, .95), (1.12, .74)]
        m.loft([ring(z) for z, _ in rows], "plaster", 64, tone=lambda i, j: times((.62, .60, .55), rows[i][1]), free=True)
    with m.part("plate"):
        box(m, -.625, .625, -.0, .60, 1.12, 1.20, (.40, .395, .38), "fblrtd")
    for k in (-1, 1):
        with m.part(f"flue.{k}"):
            lathe_at(m, k * .27, .30, 1.19, [(.11, 0), (.11, .15), (.095, .16), (.09, .05)], (.27, .17, .13))


def lathe_at(m, x, d, z, rows, tone):
    with m.at((x, d, z)):
        lathe(m, rows, 10, "plaster", 30, tone=lambda i, j: times(tone, (.8, 1.1, 1, .15)[i]), smooth=50)

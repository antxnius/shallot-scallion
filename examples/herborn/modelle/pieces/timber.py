# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Timber as it is used on a building site and in the yard: squared posts and beams, sawn boards, poles,
logs, garden pickets, wattle, firewood, a stump; and next to them the sack and the plant pot.

The tool keeps the last 1.6 thicknesses of a long part as they are and lengthens only what lies between
(src/models/fit.ts). So nails, pegs, splits and broken corners sit near the ends, the middle is plain.
"""

import math

from toolkit.craft import circle, pole
from toolkit.finish import model
from toolkit.layout import SCALE, STRIPS
from toolkit.model import TAU, V, Window, rgb

# Weathered softwood is never one colour: one piece leans to brown, one to silver grey, one is darker.
TINTS = ((.90, .86, .80), (.84, .84, .82), (.80, .74, .67), (.93, .91, .87))
# The strip `wood` holds only three boards, and the eye finds their knots again at once. These factors
# bring the boards of two other strips to the same weathered colour: three times as many faces.
AGED = {"wood": (1, 1, 1), "fresh": (0.567, 0.639, 0.830), "paint": (0.398, 0.320, 0.245)}


def times(tone, k):
    return tuple(min(1.0, a * b) for a, b in zip(rgb(tone), rgb(k)))


def upright(t, p, q):
    return V((p, q, t))


def lying(t, p, q):
    return V((t, p, q))


# ---- skins -------------------------------------------------------------------------------------

def sharp(m, strip, density, room, widest=0, start=None):
    """Like Model.window, but it keeps the sharpness asked for, unless one single face (`widest`) would
    not fit. start: pixel along and across the strip, to choose a calm piece of it."""
    skip = 9 if strip == "bark" else 0                              # a pale knot sits on the upper edge of the bark
    height = STRIPS[strip][1] - skip
    density = min(density * SCALE[strip], height / max(widest, 1e-3))     # one single face must fit
    free = max(0, height - room * density)
    w = Window(strip, density, m.rng.randrange(2048), skip + int(m.rng.uniform(0, free + .999)), min(room, height / density))
    w.height = skip + height
    if start:
        w.x, w.y = start
    return w


def across_grain(step, axis):
    return step.length if axis is None else math.sqrt(max(0, step.length_squared - step[axis] ** 2))


def pieces(run, rings, most, axis):
    """Cut a run of sides into shorter ones, none wider than `most`."""
    n, out, width = len(rings[0]), [[]], 0
    for j in run:
        w = max(across_grain(r[(j + 1) % n] - r[j], axis) for r in rings)
        if out[-1] and width + w > most:
            out.append([])
            width = 0
        out[-1].append(j)
        width += w
    return out


def skin(m, rings, runs, strip, density=80, tone=1.0, smooth=0, axis=0, flip=False, start=None, loose=None, whole=False):
    """Skin over rings of points, like Model.loft, for pieces whose surface changes along the way.

    runs    groups of neighbouring sides; the picture runs on without a break inside a group
    strip   name, or function (ring, side) -> name, for bark that is gone in places
    tone    number, or function (ring, point, side) -> factor
    flip    picture the other way round, for another face of the same board
    The picture follows the real place along the axis, so crooked cuts do not bend the grain;
    with axis=None it follows the way from ring to ring, for skins that turn over.
    start   place on the strip in pixels (along, across); a list gives every run its own place
    whole   a flat face made of several sides: never run to and fro inside it
    loose   name of the strip that is too narrow to go around: lay it on in several lengths side by
            side. Bark hides the joints; running to and fro would draw faces with two eyes."""
    n, count = len(rings[0]), len(rings)
    way = [0.0]
    for a, b in zip(rings, rings[1:]):
        way.append(way[-1] + (sum(b, V()) / n - sum(a, V()) / n).length)
    pick = strip if callable(strip) else (lambda i, j: strip)
    value = tone if callable(tone) else (lambda i, j, s: tone)
    if loose:
        runs = [part for run in runs for part in pieces(run, rings, STRIPS[loose][1] * .86 / density / SCALE[loose], axis)]
    for number, run in enumerate(runs):
        place = start[number % len(start)] if isinstance(start, list) else start
        width = {j: sum(across_grain(r[(j + 1) % n] - r[j], axis) for r in rings) / count for j in run}
        windows = {}
        for i in range(count - 1):
            across = 0
            for j in run:
                name = pick(i, j)
                if name not in windows:
                    windows[name] = sharp(m, name, density, sum(width.values()), (sum if whole else max)(width.values()) * 1.03, place)
                w, q = windows[name], (j + 1) % n
                a, b = w.fold(across), w.fold(across + width[j])
                if abs(a - b) < width[j] * .4:
                    a, b = w.span(across, width[j])
                pts = [rings[i][j], rings[i][q], rings[i + 1][q], rings[i + 1][j]]
                along = [p[axis] for p in pts] if axis is not None else [way[i], way[i], way[i + 1], way[i + 1]]
                m.face(pts, [w.uv(4 + (-t if flip else t), c) for t, c in zip(along, (a, b, b, a))],
                       [value(i, j, j), value(i, q, j), value(i + 1, q, j), value(i + 1, j, j)], smooth)
                across += width[j]


def sawn_end(m, ring, pith, strip="wood", density=150, tone=1.0, heart=.82, inner=0):
    """The end of a timber. The long grain of the picture is bent around the middle of the tree, which
    gives growth rings. The ring runs counter-clockwise seen from outside; every point of it must be
    in sight of the pith. A crack is simply a point of the ring that lies further in.
    inner: number of points of a circle inside, for squared timber: the saw cuts through round growth
    rings, they never follow the square outline."""
    pith = V(pith)
    n = len(ring)
    normal = V()
    for j in range(n):
        normal += (ring[j] - pith).cross(ring[(j + 1) % n] - pith)
    normal.normalize()
    x = (ring[0] - pith) - normal * (ring[0] - pith).dot(normal)
    x.normalize()
    y = normal.cross(x)
    far = [(p - pith).length for p in ring]
    w = sharp(m, strip, density, max(far), max(far))
    pull = sum(far) / n * .6                                        # the picture is drawn out along the rings: calmer lines
    angles = [math.atan2((p - pith).dot(y), (p - pith).dot(x)) % TAU for p in ring]

    def uv(p):
        a = math.atan2((p - pith).dot(y), (p - pith).dot(x)) % TAU
        return w.uv(pull * abs(a - math.pi), (p - pith).length)     # there and back again: no seam

    centre = w.uv(pull * 1.6, 0)
    tone, core = rgb(tone), times(tone, heart)
    if not inner:
        for a, b in zip(ring, ring[1:] + ring[:1]):
            if (a - pith).cross(b - pith).length > 2e-7:
                m.face([pith, a, b], [centre, uv(a), uv(b)], [core, tone, tone])
        return
    near = min(min(far), *[(a - pith).cross(b - pith).length / max((b - a).length, 1e-6) for a, b in zip(ring, ring[1:] + ring[:1]) if (b - a).length > .02]) * .86
    shift = TAU / inner * .37
    circle_ = [pith + (x * math.cos(shift + k * TAU / inner) + y * math.sin(shift + k * TAU / inner)) * near for k in range(inner)]
    half = times(tone, 1 - (1 - heart) * (1 - near / max(far)))
    for k in range(inner):
        a, b = circle_[k], circle_[(k + 1) % inner]
        m.face([pith, a, b], [centre, uv(a), uv(b)], [core, half, half])
    j = k = 0                                                       # the band between circle and outline
    while j < n or k < inner:
        out = angles[j + 1] if j + 1 < n else TAU + angles[(j + 1) % n] if j < n else 99
        ins = shift + (k + 1) * TAU / inner if k < inner else 99
        o, i = ring[j % n], circle_[k % inner]
        if out <= ins:
            q = ring[(j + 1) % n]
            m.face([i, o, q], [uv(i), uv(o), uv(q)], [half, tone, tone])
            j += 1
        else:
            q = circle_[(k + 1) % inner]
            m.face([i, o, q], [uv(i), uv(o), uv(q)], [half, tone, half])
            k += 1


def spike(m, at, out, size=.0065, tone=.8):
    """Head of a cut nail, or its bent point on the other side: a low crooked pyramid, sunk a little."""
    at, out = V(at), V(out)
    u = out.orthogonal().normalized()
    v = out.cross(u)
    a = m.rng.uniform(0, TAU)
    base = [at - out * .0015 + (u * math.cos(a + k * TAU / 4) + v * math.sin(a + k * TAU / 4)) * size * 1.35 for k in range(4)]
    tip = at + out * size * .42 + u * m.vary(size * .3)
    w = m.window("iron", 150, size * 3)
    for k in range(4):
        m.flat([base[k], base[(k + 1) % 4], tip], w, tone)


# ---- squared timber ----------------------------------------------------------------------------

def rectangle(w, h, worn, marks=()):
    """Cross-section of a squared timber, counter-clockwise, and what its sides are.
    Faces: 0 right, 1 top, 2 left, 3 bottom. worn: how far the four edges behind them are gone
    (number, or two numbers for an edge that is broken off unevenly).
    marks: (face, place 0..1, half opening, depth) of a drying crack; always three points, flat when closed.
    With None for the opening it is a single point, for a face that is not quite flat."""
    x, y = w / 2, h / 2
    c = [k if isinstance(k, tuple) else (k, k) for k in worn]
    ends = [((x, -y + c[3][1]), (x, y - c[0][1])), ((x - c[0][0], y), (-x + c[1][0], y)),
            ((-x, y - c[1][1]), (-x, -y + c[2][1])), ((-x + c[2][0], -y), (x - c[3][0], -y))]
    points, kinds = [], []
    for k, (a, b) in enumerate(ends):
        points.append(a)
        kinds.append(("face", k))
        for face, f, half, depth in marks:
            if face != k:
                continue
            dx, dy = b[0] - a[0], b[1] - a[1]
            long = math.hypot(dx, dy)
            nx, ny = -dy / long, dx / long                      # into the wood
            if half is None:                                    # only a point to bend the face at
                points.append((a[0] + dx * f + nx * depth, a[1] + dy * f + ny * depth))
                kinds.append(("face", k))
                continue
            e = max(half, .0012) / long
            points += [(a[0] + dx * (f - e), a[1] + dy * (f - e)), (a[0] + dx * f + nx * depth, a[1] + dy * f + ny * depth),
                       (a[0] + dx * (f + e), a[1] + dy * (f + e))]
            kinds += [("crack", k), ("crack", k), ("face", k)]
        points.append(b)
        kinds.append(("edge", k))
    return points, kinds


def squared(m, put, axis, stations, strip="wood", density=80, tone=(.9, .9, .9), edge=1.10, pith=(.01, -.012), bark=None, end_tone=.9, flip=False, inner=(0, 0), start=None):
    """A squared timber through stations (t, points, kinds, lean): lean = (per metre of p, per metre of q)
    for a cut that is not square. bark: edge that kept the outside of the tree."""
    rings = [[put(t + p * lean[0] + q * lean[1], p, q) for p, q in points] for t, points, _, lean in stations]
    kinds = stations[0][2]
    n = len(kinds)
    runs = [[j for j in range(n) if kinds[j][1] == k and not (kinds[j][0] == "edge" and k == bark)] for k in range(4)]
    open_ = [[abs_depth(points, j, n) for j in range(n)] for _, points, _, _ in stations]

    base = times(tone, AGED[strip])

    def shade(i, j, s):
        kind = kinds[s][0]
        if kind == "crack" and kinds[(j - 1) % n][0] == "crack" and kinds[j][0] == "crack":
            return times(base, max(.30, 1 - open_[i][j] * 75))      # the bottom of an open crack is black
        return times(base, edge if kind == "edge" else 1)

    skin(m, rings, runs, strip, density, shade, axis=axis, flip=flip, whole=True, start=start)
    if bark is not None:
        skin(m, rings, [[j for j in range(n) if kinds[j] == ("edge", bark)]], "bark", 110, (.80, .74, .66), axis=axis)
    for ring, t, round_ in ((rings[0][::-1], stations[0], inner[0]), (rings[-1], stations[-1], inner[1])):
        mid = sum(ring, V()) / n + put(0, *pith) * 1.0
        mid += put(pith[0] * t[3][0] + pith[1] * t[3][1], 0, 0)
        sawn_end(m, ring, mid, tone=times(tone, end_tone), inner=round_)


def places(strip, v, high, count=4):
    """Places on a strip for the long faces of variant v, `high` pixels across. The photo repeats every 512 pixels
    (2 m), so neighbouring variants start a third of it apart and at the other edge; the worst clouds and the three
    big knots of the strip `wood` lie in the rows left out here (measured)."""
    rows = {"wood": (48, 12, 30, 4), "fresh": (0, 30, 14, 4), "paint": (0, 10, 4, 12)}[strip]
    last = STRIPS[strip][1] - high
    return [((97 + v * 173 + k * 211) % 512, max(0, min(last, rows[(v + k) % 4]))) for k in range(count)]


def abs_depth(points, j, n):
    """How deep point j lies behind the line between its neighbours."""
    (ax, ay), (bx, by), (x, y) = points[j - 1], points[(j + 1) % n], points[j]
    long = math.hypot(bx - ax, by - ay) or 1
    return abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / long


def peg(m, at, out, r=.012, long=.0018, tone=(.66, .62, .57)):
    """A cleft oak peg that holds tenon and mortise together. It is driven in from the front and stands
    out a little, because nobody cuts it off flush."""
    at, out = V(at), V(out)
    u = out.orthogonal().normalized()
    v = out.cross(u)
    a = m.rng.uniform(0, TAU)
    shape = [(math.cos(a + k * TAU / 5 + m.vary(.30)) * q, math.sin(a + k * TAU / 5 + m.vary(.30)) * q) for k, q in ((k, m.rng.uniform(.82, 1.12)) for k in range(5))]
    foot = [at - out * .008 + (u * x + v * y) * r for x, y in shape]
    head = [at + out * long + (u * x + v * y) * r * .84 for x, y in shape]
    w = m.window("wood", 150, .07)
    for k in range(5):
        q = (k + 1) % 5
        m.flat([foot[k], foot[q], head[q], head[k]], w, times(tone, .62), along=out)
    sawn_end(m, head, sum(head, V()) / 5 + u * .002, "wood", 200, tone, .8)


# ---- timber for many copies --------------------------------------------------------------------
# Three woods by colour. Every strip is brought to the same colour, so that variants differ in grain, not in hue.
# grey    silver grey after ten years of rain: bridge, jetty, fences. Corner colours cannot go above 1, so the
#         kits multiply these models with 1.8 (tint of the part).
# sawn    softwood one or two summers old: market stall, crates, trays.
# slat    grey of thin fence slats, full colour without a tint, as other kits use the picket, too.
WOODS = {"grey": {"paint": (.189, .181, .169), "barkFine": (.68, .82, .99), "wood": (.47, .557, .687), "fresh": (.268, .356, .568)},
         "sawn": {"paint": (.560, .432, .272), "fresh": (.800, .845, .910), "wood": (1, 1, 1)},
         "slat": {"paint": (.400, .378, .340), "fresh": (.566, .745, 1.0), "wood": (.993, 1, 1)}}


def outline(w, h, worn, marks=()):
    """Like `rectangle`, but an edge with None stays sharp and costs one point less."""
    points, kinds = rectangle(w, h, [k or 0 for k in worn], marks)
    drop = [j for j, kind in enumerate(kinds) if kind[0] == "edge" and worn[kind[1]] is None]
    return [p for j, p in enumerate(points) if j not in drop], [k for j, k in enumerate(kinds) if j not in drop]


def lumber(m, name, long, high, deep, wood, strip, start, worn=(.005, .005, None, None), put=lying, keep=.32, crack=None, chip=None,
           rough=.0010, lean=(.010, .010), tone=(.86, 1, .96, .84), under=.80, density=80, twist=(0, 0), bow=(0, 0), pith=(.02, -.05),
           rings=(0, 0), flip=False, ends=(True, True), wane=None):
    """A beam or board made of three lengths: two ends that keep their shape and a plain middle.

    worn   the four long edges: right top, left top, left bottom, right bottom; None = sharp
    crack  (face, end 0 or 1, place 0..1, half opening, depth): runs out behind the end piece
    chip   (end, edge, (across, down)): a corner knocked off
    tone   at the four stations; under: lower face, which stays damp
    rings  points of the circle in the end grain, 0 = plain
    wane   edge that is uneven because the log was too thin there"""
    colour = WOODS[wood][strip]
    way = [0, keep, long - keep, long]
    loops, kinds = [], None
    for i, t in enumerate(way):
        end = i in (0, 3)
        c = [None if k is None else (k * m.rng.uniform(.6, 1.6), k * m.rng.uniform(.6, 1.6)) for k in worn]
        if wane is not None:
            c[wane] = (c[wane][0] * m.rng.uniform(1.6, 3.4), c[wane][1] * m.rng.uniform(1.6, 3.4))
        if chip and i == 3 * chip[0]:
            c[chip[1]] = chip[2]
        marks = []
        if crack:
            face, at, place, half, depth = crack
            near = i == 3 * at
            marks = [(face, place + (0 if near else .05 if i == (1 if at == 0 else 2) else .09), half if near else 0, depth if near else 0)]
        pts, kinds = outline(deep * (.992 if end else 1) + m.vary(rough), high * (.992 if end else 1) + m.vary(rough), c, marks)
        turn = twist[0] * (1 - i / 1.5) if i < 1.5 else twist[1] * (i / 1.5 - 1)
        dy, dz = (m.vary(rough) + (0 if end else bow[0]), m.vary(rough) + (0 if end else bow[1]))
        slope = lean[0 if i == 0 else 1] if end else 0
        loops.append([put(t + p * slope, p + dy, q + dz + p * turn) for p, q in pts])
    axis = 2 if put is upright else 0
    n = len(kinds)

    def shade(i, j, s):
        k = tone[i]
        if kinds[s][0] == "crack" and kinds[(j - 1) % n][0] == "crack" and kinds[j][0] == "crack" and crack and i == 3 * crack[1]:
            return times(colour, .32)
        if kinds[s][0] == "edge":
            k *= 1.10
        if under != 1 and kinds[s] == ("face", 3):
            k *= under
        return times(colour, k)

    with m.part(name):
        runs = [[j for j in range(n) if kinds[j][1] == k] for k in range(4)]
        skin(m, loops, runs, strip, density, shade, axis=axis, flip=flip, start=start, whole=True)
        grain = "fresh" if wood == "sawn" else "wood"
        for which, loop, i in ((0, loops[0][::-1], 0), (1, loops[3], 3)):
            if ends[which]:
                mid = sum(loop, V()) / n + put(0, *pith)
                if rings[which]:
                    mid = sum(loop, V()) / n + put(0, max(-deep * .2, min(deep * .2, pith[0])), max(-high * .2, min(high * .2, pith[1])))
                elif abs(pith[1]) > high / 2:                       # heart outside the board: a fan from the nearest point inside
                    mid = sum(loop, V()) / n + put(0, pith[0], math.copysign(high * .30, pith[1]))
                sawn_end(m, loop, mid, grain, tone=times(WOODS[wood][grain], tone[i] * .92), inner=rings[which], heart=.86)
    return loops


def bark_fine(v, k=0):
    """Places for the four faces on the strip `barkFine`: straight grain without knots, never the same twice in 12 m."""
    return [((137 + v * 467 + k * 911 + f * 1021) % 2048, 0) for f in range(4)]


@model("sawnBoard", "Gesägtes Brett", "Sawn board", "timber", [2, .028, .16], variants=4, tris=(28, 90))
def sawn_board(m, v):
    # Spruce from the saw mill, two summers old: honey going grey. Stalls, trays, shelves.
    m.ground = False
    m.reach = .15
    strip = ("paint", "fresh", "paint", "paint")[v]
    start = ([(60, 2), (310, 6), (200, 0), (430, 4)], [(40, 4), (290, 30), (170, 12), (420, 22)], [(250, 8), (500, 0), (110, 4), (380, 10)], [(420, 4), (150, 10), (20, 2), (290, 6)])[v]
    lumber(m, "board", 2, .0245, .159, "sawn", strip, start, worn=(None, None, None, None), twist=((.01, -.01), (-.012, .008), (.006, .012), (-.008, -.012))[v], tone=((.94, 1, .98, .92), (.90, .97, 1, .95), (.96, 1.02, .97, .92), (.90, .95, 1, .96))[v],
           under=.95, flip=v in (1, 2), keep=.26, pith=((.02, -.06), (-.03, .05), (.03, -.05), (.0, .06))[v])
    for k, (x, y) in enumerate((((.030, -.045), (.038, .042), (1.966, -.040), (1.958, .046)), ((.036, -.040), (.028, .046), (1.960, -.046), (1.968, .038)))[v % 2]):
        with m.part(f"nail.{k}"):
            spike(m, (x, y, .0118 + y * ((.01, -.012, .006, -.008), (-.01, .008, .012, -.012))[x > 1][v]), (0, 0, 1), .0048, (.34, .28, .24))
    m.joint("nail.*", "board")


@model("sawnBeam", "Gesägtes Kantholz", "Sawn beam", "timber", [2, .07, .07], variants=3, tris=(30, 110))
def sawn_beam(m, v):
    # Spruce 7 x 7 cm: posts and rails of a market stall, set up and taken down for years, the edges rounded by hands.
    m.ground = False
    m.reach = .15
    strip = ("paint", "fresh", "paint")[v]
    start = ([(20, 4), (270, 10), (150, 20), (400, 16)], [(60, 6), (210, 28), (330, 10), (470, 36)], [(480, 14), (230, 2), (350, 18), (100, 8)])[v]
    lumber(m, "beam", 2, .0690, .0690, "sawn", strip, start, worn=(.005, .004, .005, .004), tone=((.92, 1, .97, .93), (.90, .96, 1, .94), (.94, .98, 1.02, .92))[v], under=.95, flip=v == 1, keep=.18, lean=(0, 0), pith=((.008, .006), (-.010, .004), (.004, -.010))[v])


@model("squarePost", "Kantpfosten", "Square post", "timber", [.15, 2.4, .15], axis="y", variants=3, collider="box", tris=(60, 225))
def square_post(m, v):
    # House posts are 12 to 20 cm square (experience value, half-timbered houses). Hewn or sawn out of
    # the whole trunk, therefore the heart lies inside and every post opens a drying crack on one side.
    # A peg near each end holds the tenon of the sill and of the plate. The foot is dark from the rain.
    # 0 hewn with the broad axe, 1 sawn, 2 hewn from a trunk that was too thin: one edge kept its bark.
    m.grime = (.34, (.60, .57, .50))
    m.reach = .25
    rough = (.0028, .0008, .0022)[v]
    tone = TINTS[v]
    levels = (0, .006, .215, 1.10, 2.19, 2.395, 2.4)
    worn = {0: (.010, .008, .011, .007), 1: (.005, .004, .005, .004), 2: (.008, .006, .007, .009)}[v]
    face = (3, 0, 3)[v]
    crack = {  # per level: place, half opening, depth
        0: [(.47, 0, 0), (.47, 0, 0), (.40, 0, 0), (.50, .0030, .014), (.68, 0, 0), (.70, 0, 0), (.70, 0, 0)],
        1: [(.66, .0020, .010), (.66, .0020, .010), (.60, .0026, .013), (.44, 0, 0), (.44, 0, 0), (.5, 0, 0), (.5, 0, 0)],
        2: [(.40, 0, 0), (.40, 0, 0), (.40, 0, 0), (.48, 0, 0), (.33, .0026, .013), (.27, .0020, .010), (.27, .0020, .010)]}[v]
    stations = []
    for i, t in enumerate(levels):
        end = i in (0, len(levels) - 1)
        c = [k * m.rng.uniform(.6, 1.5) + (.0015 if end else 0) for k in worn]
        if v == 0 and i < 2:
            c[3] = (.030, .019) if i == 0 else (.027, .016)             # corner split off when it was set up
        if v == 1 and i >= 5:
            c[1] = (.013, .020)
        if v == 2:                                                      # wane: wide and uneven
            c[3] = [(.030, .026), (.031, .027), (.036, .030), (.044, .033), (.027, .034), (.020, .024), (.021, .024)][i]
        k = .990 if end else 1
        pts, kinds = rectangle((.1495 + m.vary(rough)) * k, (.1400 + m.vary(rough)) * k, c, [(face, *crack[i])])
        bow = math.sin(t / 2.4 * math.pi) * (.0016, .0006, .0024)[v]
        dx, dy = bow + m.vary(rough) * .5, m.vary(rough) * .5
        stations.append((t, [(p + dx, q + dy) for p, q in pts], kinds, (m.vary(.012), m.vary(.012)) if end else (0, 0)))
    with m.part("post"):
        squared(m, upright, 2, stations, ("paint", "fresh", "wood")[v], (80, 84, 94)[v], tone=tone, flip=v == 1, start=places(("paint", "fresh", "wood")[v], v, 46), inner=(0, 7), pith=((.016, -.010), (-.022, .012), (.012, .020))[v], bark=3 if v == 2 else None)
    pegs = ([(.014, 2.318), (-.030, .084)], [(-.022, 2.332), (.020, .092)], [(.022, 2.322), (.016, .078)])[v]
    for k, (x, z) in enumerate(pegs):
        with m.part(f"peg.{k}"):
            peg(m, (x, -.0697, z), (0, -1, 0), r=.0115 + m.vary(.0012))
    m.joint("peg.*", "post")


@model("beam", "Balken", "Beam", "timber", [2.2, .14, .16], variants=3, collider="box", tris=(60, 225))
def beam(m, v):
    # Plates, rails and joists. The crack of a lying beam starts at the sawn end, where the wood dries
    # first, and runs out along the grain. 0 hewn, 1 sawn, 2 hewn with a waney lower edge.
    m.ground = False
    m.reach = .25
    rough = (.0026, .0007, .0024)[v]
    tone = TINTS[(1, 0, 2)[v]]
    levels = (0, .006, .205, 1.06, 1.995, 2.194, 2.2)
    worn = ((.009, .008, .010, .007), (.004, .005, .004, .004), (.008, .007, .008, .006))[v]
    face = 2                                                            # the side that is seen
    crack = ([(.38, .0026, .014), (.38, .0026, .014), (.45, .0022, .011), (.66, 0, 0), (.55, 0, 0), (.55, 0, 0), (.55, 0, 0)],
             [(.5, 0, 0), (.5, 0, 0), (.5, 0, 0), (.60, 0, 0), (.44, .0022, .010), (.37, .0026, .013), (.37, .0026, .013)],
             [(.58, 0, 0), (.58, 0, 0), (.62, 0, 0), (.48, .0028, .013), (.34, 0, 0), (.5, 0, 0), (.5, 0, 0)])[v]
    stations = []
    for i, t in enumerate(levels):
        end = i in (0, len(levels) - 1)
        c = [k * m.rng.uniform(.6, 1.5) + (.0015 if end else 0) for k in worn]
        if v == 2:
            c[2] = [(.024, .020), (.025, .021), (.030, .026), (.034, .038), (.036, .026), (.030, .022), (.029, .022)][i]
        if v == 0 and i >= 5:
            c[1] = (.021, .013)
        k = .990 if end else 1
        pts, kinds = rectangle((.150 + m.vary(rough)) * k, (.1395 + m.vary(rough)) * k, c, [(face, *crack[i])])
        sag = -math.sin(t / 2.2 * math.pi) * (.0010, .0004, .0018)[v]   # loaded beams settle
        stations.append((t, [(p + m.vary(rough) * .3, q + sag) for p, q in pts], kinds, (m.vary(.014), m.vary(.014)) if end else (0, 0)))
    with m.part("beam"):
        squared(m, lying, 0, stations, ("paint", "fresh", "wood")[v], (86, 80, 92)[v], tone=tone, flip=v != 1, start=places(("paint", "fresh", "wood")[v], v + 1, 46), inner=(7, 7), pith=((.014, .016), (-.02, -.012), (.018, .01))[v], bark=2 if v == 2 else None)
    # the pegs sit beside the crack: nobody bores where the wood is open
    for k, (x, z) in enumerate(([(.078, .042), (2.130, .094)], [(.090, .096), (2.118, .044)], [(.074, .098), (2.112, .044)])[v]):
        with m.part(f"peg.{k}"):
            peg(m, (x, -.0747, z - .07), (0, -1, 0), r=.0115 + m.vary(.0012))
    m.joint("peg.*", "beam")


@model("plank", "Brett", "Plank", "timber", [1.1, .05, .3], variants=4, collider="box", tris=(40, 215))
def plank(m, v):
    # Sawn boards, 3 to 5 cm, nailed with two cut nails at each bearing, a good 5 cm from the end so
    # that the wood does not split; on the other side their points are bent over. Boards dry on one
    # side first: they cup a few millimetres and one corner lifts. 1.1 m long, so that both ends with
    # their nails keep their shape even on the shortest board the kits cut (0.9 m).
    # 0 calm, 1 split from the left end, 2 waney edge, 3 a corner broken off and a split on the right.
    m.ground = False
    m.reach = .2
    tone = ((.90, .87, .82), (.80, .77, .72), (.86, .81, .73), (.84, .84, .82))[v]
    levels = (0, .010, .165, .375, .725, .945, 1.091, 1.1)
    split = ([(.55, None, 0)] * 8,
             [(.36, .0032, .030), (.36, .0030, .028), (.38, .0022, .018), (.40, 0, 0), (.45, 0, 0), (.5, 0, 0), (.5, 0, 0), (.5, 0, 0)],
             [(.45, None, 0)] * 8,
             [(.5, 0, 0), (.5, 0, 0), (.5, 0, 0), (.55, 0, 0), (.60, 0, 0), (.64, .0016, .010), (.66, .0030, .026), (.66, .0032, .028)])[v]
    cup = (.0022, .0035, -.0026, .0030)[v]
    lift = ((.010, -.004), (-.006, .012), (.004, .008), (-.012, .006))[v]   # twist at both ends, per metre of width
    cut = (((.016, 0), (-.010, 0)), ((-.022, 0), (.008, 0)), ((.006, 0), (.024, 0)), ((.012, 0), (-.018, 0)))[v]
    stations = []
    for i, t in enumerate(levels):
        end = i in (0, 7)
        c = [.0032 * m.rng.uniform(.5, 1.8) + (.0015 if end else 0) for _ in range(4)]
        if v == 2:
            c[1] = [(.010, .022), (.011, .023), (.016, .028), (.009, .022), (.014, .030), (.021, .033), (.013, .026), (.013, .025)][i]
        if v == 3 and i < 2:
            c[0] = ((.034, .016), (.018, .010))[i]
        wide = (.2985 if v != 2 else .296) + m.vary(.0012)
        pts, kinds = rectangle(wide * (.990 if end else 1), .0455 * (.94 if end else 1), c, [(1, *split[i])])
        twist = lift[0] * (1 - t / .55) if t < .55 else lift[1] * (t / .55 - 1)
        shaped = []
        for p, q in pts:
            bend = cup * (1 - (2 * p / wide) ** 2) * (1.0 if q > 0 else .6)
            shaped.append((p + m.vary(.0006), q + p * twist - bend))
        stations.append((t, shaped, kinds, cut[i // 4] if end else (0, 0)))
    with m.part("board"):
        squared(m, lying, 0, stations, ("wood", "fresh", "paint", "paint")[v], (80, 74, 60, 62)[v], tone=tone, edge=1.08, flip=v in (1, 2), start=places(("wood", "fresh", "paint", "paint")[v], v, 78), pith=((.02, -.02), (.05, .018), (-.04, -.02), (-.03, .02))[v], bark=1 if v == 2 else None, end_tone=.86)
    nails = ([(.052, -.092), (.061, .084), (1.044, -.080), (1.036, .096)], [(.066, -.084), (.055, .098), (1.042, -.096), (1.050, .078)],
             [(.058, -.100), (.050, .066), (1.046, -.088), (1.034, .060)], [(.070, -.090), (.060, .060), (1.040, -.100), (1.047, .092)])[v]
    for k, (x, y) in enumerate(nails):
        i = 1 if x < .5 else 6
        twist = lift[0] * (1 - x / .55) if x < .55 else lift[1] * (x / .55 - 1)
        bend = cup * (1 - (2 * y / .298) ** 2)
        with m.part(f"nail.{k}"):
            spike(m, (x, y, .02275 + y * twist - bend), (0, 0, 1), .0062)
        with m.part(f"clench.{k}"):
            spike(m, (x + .004, y, -.02275 + y * twist - bend * .6), (0, 0, -1), .0052)
    m.joint("nail.*", "board")
    m.joint("clench.*", "board")


# ---- round wood --------------------------------------------------------------------------------

@model("pole", "Stange", "Pole", "timber", [1.5, .08, .08], variants=3, tris=(40, 220))
def rod(m, v):
    # Thinnings from the wood, 6 to 10 cm: never straight, thicker at the butt (-X), with the stubs of
    # branches cut off. +X is the upper end when it stands: chopped off slanting with two strokes.
    # 0 with its bark, 1 peeled, 2 bark rubbed off on the upper side.
    m.ground = False
    m.reach = .2
    n = 8
    levels = (0, .006, .125, .43, .80, 1.13, 1.385, 1.5)
    bend = (((0, 0), (0, 0), (.002, .001), (.0058, -.003), (.001, -.0055), (-.004, .002), (-.001, .002), (0, 0)),
            ((0, 0), (0, 0), (-.001, .002), (-.005, .005), (-.0065, 0), (.002, -.005), (.003, -.002), (0, 0)),
            ((0, 0), (0, 0), (.001, -.002), (.002, -.006), (-.005, -.002), (-.005, .005), (0, .003), (0, 0)))[v]
    rings = []
    for i, t in enumerate(levels):
        r = (.0365, .0350, .0362)[v] - (.0062, .0036, .0055)[v] * t / 1.5
        if i == 0:
            r *= .93
        ring = []
        for j, (p, q) in enumerate(circle(n, r)):
            k = 1 + m.vary(.045)
            along = t
            if i == 7:                                              # one slanting stroke of the axe, the edge torn a little
                along = t - (r + p * (.8, -.6, .1)[v] + q * (.6, .8, -1)[v]) * (.62, .45, .80)[v] - m.rng.uniform(0, .0025)
            elif 1 < i < 7:
                along += {(6, 2): -.10, (6, 3): .03, (4, 3): -.11, (4, 4): .05, (2, 1): .10, (2, 2): .04}.get((i, j), m.vary(.02)) if v == 2 else m.vary(.02)
            ring.append(V((along, p * k + bend[i][0], q * k + bend[i][1])))
        rings.append(ring)
    bare = {1: lambda i, j: True, 0: lambda i, j: False, 2: lambda i, j: j in (1, 2, 3) and i < 6 and (i, j) not in ((0, 1), (1, 1), (5, 3), (4, 3))}[v]
    tone = ((.78, .72, .64), (.82, .79, .74), (.80, .75, .68))[v]
    with m.part("pole"):
        skin(m, rings, [list(range(n))], lambda i, j: "wood" if bare(i, j) else "bark", 130 if v != 1 else 90,
             lambda i, j, s: times(tone, (1.0 if bare(min(i, 6), s) else .92) * (.9 if i == 0 else 1)), smooth=50, loose="bark")
        sawn_end(m, rings[0][::-1], V((.001, .004, -.003)), tone=(.74, .68, .60))
        mid = sum(rings[-1], V()) / n
        sawn_end(m, rings[-1], mid, "wood", 170, tone=(.98, .93, .86), heart=.8)
    spots = (((.43, 1),), ((.80, 6), (.43, 2)), ((1.13, 5),))[v]
    for k, (t, j) in enumerate(spots):                              # branch stubs, cut close with a billhook
        i = levels.index(t)
        at = (rings[i][j] + rings[i][(j + 1) % n]) / 2
        out = (at - V((t, *bend[i]))).normalized()
        out.x = .25
        out.normalize()
        with m.part(f"stub.{k}"):
            pole(m, [at - out * .012, at + out * .0025, at + out * .007], [.019, .0135, .010], "barkFine", 110, sides=5, tone=times(tone, .9), caps=(False, False), smooth=40)
            u = V((1, 0, 0)).cross(out).normalized()
            w = out.cross(u)
            sawn_end(m, [at + out * .007 + (u * math.cos((a + .5) * TAU / 5) + w * math.sin((a + .5) * TAU / 5)) * .010 for a in range(5)], at + out * .0072, "wood", 200, times(tone, .8), .7)
    m.joint("stub.*", "pole")


@model("log", "Stamm", "Log", "timber", [1.6, .24, .24], variants=2, collider="box", tris=(80, 240))
def log(m, v):
    # Cut to length with the saw and dragged out of the wood: where it scraped over stones the bark is
    # gone, and it is a good centimetre lower there. The ends show growth rings, the heart a little
    # off the middle, and the dark rim of the bark.
    m.ground = False
    m.reach = .3
    n = 11
    levels = (0, .24, .52, .84, 1.14, 1.38, 1.6)
    thick = .011
    # (between two levels, sides) without bark; push moves a corner of the border along the log, so
    # that the bare places run out in tongues, as bark tears along its fibres
    gone = ({(1, 2), (1, 3), (2, 1), (2, 2), (2, 3), (3, 2), (5, 8), (5, 7)},
            {(0, 2), (0, 3), (1, 3), (3, 9), (4, 9), (4, 10), (5, 9)})[v]
    push = ({(1, 3): -.12, (1, 2): .06, (1, 4): .09, (2, 1): -.10, (2, 2): .05, (3, 1): -.02, (3, 2): .0, (3, 3): .02, (3, 4): -.16, (4, 2): -.12, (4, 3): .10, (5, 8): -.14, (5, 7): .06, (5, 9): .07},
            {(1, 2): -.08, (1, 3): .02, (1, 4): .08, (2, 3): -.12, (2, 4): .10, (3, 9): -.14, (3, 10): .02, (4, 9): .0, (4, 10): -.10, (4, 0): .08, (5, 10): .10, (5, 9): .0, (5, 0): -.14})[v]
    lump = [1 + m.vary(.035) for _ in range(n)]
    rings = []
    for i, t in enumerate(levels):
        ring = []
        for j, (p, q) in enumerate(circle(n, .1165 - .006 * t / 1.6)):
            quads = [(i + a, (j + b) % n) in gone for a in (-1, 0) for b in (-1, 0) if 0 <= i + a < len(levels) - 1]
            k = lump[j] + m.vary(.012) - (thick / .115 if all(quads) else thick * .45 / .115 if sum(quads) > 1 else 0)
            bow = math.sin(t / 1.6 * math.pi) * (.004, -.003)[v]
            along = t + (push.get((i, j), m.vary(.03)) if 0 < i < 6 else p * (.03, -.02)[v] + q * (-.02, .035)[v])
            ring.append(V((along, p * k + bow, q * k)))
        rings.append(ring)
    tone = ((.80, .75, .70), (.86, .84, .80))[v]
    with m.part("log"):
        skin(m, rings, [list(range(n))], lambda i, j: "wood" if (i, j) in gone else "bark", 118,
             lambda i, j, s: times(tone, .80 if sum((i + a, (j + b) % n) in gone for a in (-1, 0) for b in (-1, 0)) < 4 else .98) if {(i, s), (i - 1, s)} & gone else tone, smooth=35, loose="bark")
        for ring, sign in ((rings[0][::-1], -1), (rings[-1], 1)):
            mid = sum(ring, V()) / n
            inner = [mid + (p - mid) * (1 - thick / (p - mid).length * m.rng.uniform(.8, 1.3)) + V((-sign * .002, 0, 0)) for p in ring]
            w = m.window("bark", 130, thick * 1.5)
            for j in range(n):
                q = (j + 1) % n
                long = (ring[q] - ring[j]).length
                m.face([ring[j], ring[q], inner[q], inner[j]], [w.uv(j * long, 0), w.uv(j * long + long, 0), w.uv(j * long + long, thick), w.uv(j * long, thick)], times(tone, .55))
            sawn_end(m, inner, mid + V((0, (.016, -.02)[v], .012 * sign)), "fresh", 110, ((.60, .58, .56), (.52, .52, .53))[v], .72)


@model("firewood", "Holzscheit", "Split firewood", "timber", [.34, .12, .2], variants=3, tris=(40, 160))
def firewood(m, v):
    # Cut to a foot's length with the saw, then split with the axe. It splits along the grain, so the
    # section changes a little from end to end and the cleft faces are ridged, not flat. Bark stays on
    # the round side. In a stack one sees only the ends: each of them has its own outline, its own grey
    # and its own drying cracks, which run from the bark towards the heart.
    # 0 quarter, 1 half of a thin log, 2 a thick quarter split once more: only a strip of bark left.
    m.ground = False
    m.reach = .12
    # outlines (y, z), counter-clockwise seen from +X; `barked` are the sides with bark
    first = ([(.094, -.016), (.084, .022), (.052, .050), (.010, .060), (-.034, .016), (-.097, -.052), (-.020, -.058), (.070, -.050)],
             [(.093, -.034), (.090, .010), (.056, .044), (.004, .059), (-.056, .046), (-.094, .004), (-.097, -.036), (-.014, -.056)],
             [(.080, -.058), (.096, -.012), (.092, .034), (.030, .046), (-.040, .060), (-.098, .030), (-.070, -.020), (-.006, -.046)])[v]
    last = ([(.097, -.004), (.074, .034), (.036, .057), (-.006, .057), (-.048, .004), (-.088, -.058), (-.012, -.048), (.076, -.055)],
            [(.098, -.018), (.078, .030), (.036, .055), (-.020, .058), (-.072, .030), (-.096, -.014), (-.084, -.052), (.010, -.047)],
            [(.090, -.050), (.098, .000), (.080, .044), (.016, .052), (-.050, .056), (-.094, .016), (-.078, -.034), (.004, -.058)])[v]
    barked = ({0, 1, 2}, {0, 1, 2, 3, 4}, {0, 1})[v]
    pith = (((-.066, -.036), (-.062, -.040)), ((.004, -.046), (-.002, -.040)), ((-.030, .004), (-.034, .006)))[v]
    # cracks per end: (side of the outline, place on it, how far towards the heart, half width)
    cracks = (([(1, .7, .62, .0016)], [(0, .6, .34, .0012), (2, .3, .50, .0014)]),
              ([(2, .3, .44, .0013)], [(3, .6, .70, .0019)]),
              ([], [(1, .4, .52, .0015)]))[v]
    n = len(first)
    rings = []
    for i, t in enumerate((0, .10, .225, .34)):
        f = t / .34
        ring = []
        for j, (a, b) in enumerate(zip(first, last)):
            p, q = a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f
            if 0 < i < 3 and j not in barked:
                p, q = p + m.vary(.005), q + m.vary(.004)           # fibres tear out
            ring.append(V((t + (p * (.05, -.04, .03)[v] + q * .06 if i == 0 else p * (-.03, .05, -.06)[v] if i == 3 else 0), p, q)))
        rings.append(ring)
    cleft = ((.70, .69, .70), (.62, .62, .65), (.75, .72, .70))[v]
    grey = ((.49, .51, .57), (.60, .61, .66), (.42, .45, .51), (.60, .55, .49), (.47, .49, .55), (.60, .60, .63))
    with m.part("wood"):
        runs = [[j for j in range(n) if j in barked]] + [[j] for j in range(n) if j not in barked]
        skin(m, rings, runs[:1], "bark", 110, (.78, .72, .65), smooth=40, loose="bark")
        skin(m, rings, runs[1:], "fresh", 100, lambda i, j, s: times(cleft, (.82, 1, .96, .86)[i]))
        for side, ring in enumerate((rings[0], rings[-1])):
            sign = 1 if side else -1
            heart = V((sum(p.x for p in ring) / n, *pith[side]))
            loop, wedges = [], []
            for k, p in enumerate(ring):
                loop.append(p)
                for j, f, deep, half in cracks[side]:
                    if j == k:
                        a, b = ring[j], ring[(j + 1) % n]
                        spot, across = a.lerp(b, f), (b - a).normalized() * half
                        wedge = [spot - across, spot.lerp(heart, deep) + across * m.vary(1.5), spot + across]
                        loop += wedge
                        wedges.append((wedge, spot.lerp(heart, .05) + V((-sign * .03, 0, 0))))
            sawn_end(m, loop if side else loop[::-1], heart, "wood" if v == 1 and side else "fresh", (130, 112, 145)[v], times(grey[v * 2 + side], (1.5, 1.45, 1.4) if v == 1 and side else 1), .80)
            # the crack runs a little way into the wood: a dark wedge behind the end face
            w = m.window("dark", 100, .05)
            for wedge, inner in wedges:
                for tri in ([wedge[0], wedge[1], inner], [wedge[1], wedge[2], inner], [wedge[2], wedge[0], inner]):
                    m.flat(tri if side == 0 else tri[::-1], w, .12)


@model("stump", "Baumstumpf", "Tree stump", "timber", [.6, .4, .6], axis="y", collider="box", tris=(150, 420))
def stump(m, v):
    # Felled by hand: first the notch on the side where the tree should fall (front, its floor slopes
    # down and out), then the saw from the back, a little higher. Between them stays the hinge, which tears
    # when the tree goes over: a ragged comb of fibres. The roots run out into the ground.
    m.grime = (.16, (.62, .60, .50))
    n = 16
    cut, top = -.055, .385                                          # where the hinge stands; height of the saw cut
    roots = ((.25, .36, 1.0), (1.50, .30, .85), (2.75, .33, .95), (3.95, .30, .55), (4.95, .34, .95))
    trunk = .190
    rings = []
    for i, z in enumerate((-.0, .045, .12, .235, top)):
        ring = []
        for j in range(n):
            a = (j + .5) / n * TAU
            far = 0
            for at, wide, long in roots:
                d = abs((a - at + math.pi) % TAU - math.pi) / (wide * 1.35)
                far = max(far, long * math.exp(-d * d))
            r = trunk * (1.05, 1.03, 1.0, .97, .93)[i] * (1 + .035 * math.sin(2 * a + 1) + m.vary(.022)) + far * (.135, .098, .046, .014, .004)[i]
            x, y = math.cos(a) * r, math.sin(a) * r
            h = z + (m.vary(.008) if 0 < i < 4 else 0)
            if i == 4 and y < cut:
                h = top - (cut - y) * .46 - .004
            ring.append(V((x, y, h)))
        rings.append(ring)
    tone = (.80, .76, .70)
    with m.part("stump"):
        skin(m, rings, [list(range(n))], "bark", 125, lambda i, j, s: times(tone, (.8, .86, .95, 1, 1)[i]), smooth=45, axis=2, loose="bark")
        m.cap(rings[0][::-1], "earth", 60, .5)
        rim = rings[-1]
        mid = V((.012, cut, top))
        wood, flat = [], .013
        for p in rim:
            d = V((p.x - mid.x, p.y - mid.y, 0))
            q = mid + d * (1 - flat * m.rng.uniform(.8, 1.3) / d.length)
            q.z = top - max(0, cut - q.y) * .46 - .002
            wood.append(q)
        w = m.window("bark", 130, .03)
        for j in range(n):
            q = (j + 1) % n
            long = (rim[q] - rim[j]).length
            m.face([rim[j], rim[q], wood[q], wood[j]], [w.uv(j * long, 0), w.uv(j * long + long, 0), w.uv(j * long + long, .014), w.uv(j * long, .014)], times(tone, .6))
        heart = []
        for j, p in enumerate(wood):                                # darker heartwood in the middle, paler sapwood outside
            q = mid.lerp(p, .56 + m.vary(.03))
            heart.append(q)
        g = m.window("wood", 120, .20)
        way = 0
        for j in range(n):
            q = (j + 1) % n
            long = (wood[q] - wood[j]).length
            out = (wood[j] - mid).length, (wood[q] - mid).length
            inn = (heart[j] - mid).length, (heart[q] - mid).length
            sap, core = (.88, .83, .75), (.66, .60, .52)
            m.face([wood[j], wood[q], heart[q], heart[j]], [g.uv(way, out[0]), g.uv(way + long, out[1]), g.uv(way + long, inn[1]), g.uv(way, inn[0])], [sap, sap, core, core])
            m.face([heart[j], heart[q], mid], [g.uv(way, inn[0]), g.uv(way + long, inn[1]), g.uv(way + long / 2, 0)], [core, core, times(core, .7)])
            way += long
    with m.part("hinge"):                                           # torn fibres
        xs = [-.158, -.131, -.122, -.113, -.090, -.040, -.031, -.022, -.013, -.004, .006, .050, .098, .104, .111, .128, .158]
        hs = [.001, .003, .016, .004, .002, .003, .017, .008, .015, .009, .004, .002, .004, .021, .005, .002, .001]
        w = m.window("fresh", 110, .10)
        for s in (-1, 1):
            for a in range(len(xs) - 1):
                foot = [V((xs[a + k], cut + .008 * s, top - .006)) for k in (0, 1)]
                tip = [V((xs[a + k] + .004, cut + .0015 * s, top + hs[a + k])) for k in (0, 1)]
                quad = [foot[0], foot[1], tip[1], tip[0]] if s < 0 else [foot[1], foot[0], tip[0], tip[1]]
                m.flat(quad, w, [(.30, .30, .30), (.30, .30, .30), (.56, .55, .54), (.56, .55, .54)], along=(0, 0, 1))
    m.joint("hinge", "stump")


# ---- garden and yard ---------------------------------------------------------------------------

@model("picket", "Zaunlatte", "Picket", "timber", [.155, 1.3, .028], axis="y", variants=5, tris=(40, 100))
def picket(m, v):
    # Garden fence: sawn slats, never painted or long washed bare, silver grey; the foot is dark and a little green
    # where it splashes. One man sawed all the heads in the same way, but no two are alike: 0 full and even, 1 flatter
    # with a low right shoulder, 2 a splinter is missing at the left, 3 slanting, 4 worn round.
    m.ground = True
    m.reach = .2
    m.grime = (.16, (.66, .66, .55))
    half = .0775
    cols = (-1, -.46, .40, 1)
    head = ((1.246, 1.292, 1.300, 1.240), (1.254, 1.298, 1.286, 1.204), (1.196, 1.272, 1.300, 1.250), (1.222, 1.280, 1.300, 1.272), (1.230, 1.300, 1.296, 1.222))[v]
    dirt = ((.16, .24, .14, .21), (.20, .12, .25, .15), (.25, .17, .12, .22), (.13, .22, .19, .14), (.19, .13, .17, .26))[v]
    grey = times(WOODS["slat"]["paint"], ((1, 1, 1), (.90, .91, .92), (1.08, 1.07, 1.05), (.97, .95, .91), (1.02, 1.03, 1.05))[v])
    n = len(cols)
    rings = []
    for i in range(3):
        ring = []
        for side in (-1, 1):
            for j in (range(n) if side < 0 else range(n - 1, -1, -1)):
                x = cols[j] * half * (.988 if i == 0 else 1) + (m.vary(.0014) if i == 1 else 0)
                ring.append(V((x, side * (.0118 - (.0014 if abs(cols[j]) == 1 else 0)), (0, dirt[j], head[j])[i])))
        rings.append(ring)
    with m.part("slat"):
        sides = [list(range(n - 1)), [n - 1], list(range(n, 2 * n - 1)), [2 * n - 1]]
        skin(m, rings, sides, "paint", (80, 92, 74, 86, 98)[v], lambda i, j, s: times(grey, ((.60, .60, .55), (.95, .96, .92), (1, 1, 1))[i]), axis=2, flip=v % 2 == 1,
             start=[((60 + v * 307 + k * 131) % 512, (4, 0, 8, 2, 6)[v]) for k in range(4)], whole=True)
        crown = rings[-1]
        w = m.window("wood", 90, .05)
        for j in range(n - 1):
            a, b, c, d = j, j + 1, 2 * n - 2 - j, 2 * n - 1 - j
            m.flat([crown[a], crown[b], crown[c], crown[d]], w, times(WOODS["slat"]["wood"], .80), along=(1, 0, 0))
    for k, (x, z) in enumerate(((-.034, .262), (.031, .274), (-.029, .972), (.036, .981))):
        x, z = x + m.vary(.006), z + m.vary(.005)
        with m.part(f"nail.{k}"):
            spike(m, (x, -.0117, z), (0, -1, 0), .0052, (.50, .42, .38))
    m.joint("nail.*", "slat")


@model("wattle", "Flechtwerk", "Wattle panel", "timber", [1.05, .4, .13], variants=2, tris=(300, 1100))
def wattle(m, v):
    # Hazel and willow rods, 2 to 4 cm, woven around sails a hand's span apart (hurdles have 20 to 30
    # cm). Butt and tip alternate from row to row, or the weave would climb at one side. At both ends
    # the rods pass the fence post in turn in front and behind, in the same order in every variant, so
    # panels join beside and above each other. Here and there a rod ends and the next one begins.
    m.ground = False
    m.reach = .11
    sails = (-.2625, 0, .2625)
    for k, x in enumerate(sails):
        with m.part(f"sail.{k}"):
            lean = m.vary(.004)
            pole(m, [(x + lean, m.vary(.003), 0), (x - lean, m.vary(.003), .4)], [.0215, .0205], "bark", 120, sides=6, tone=(.66, .61, .55), caps=(True, True), smooth=60)
    rows = 12
    # two points per sail, so that a rod lies against it and then crosses over quickly
    steps = [-.525, -.475] + [x + d for x in sails for d in (-.05, .05)] + [.475, .525]
    sways = [.80, 1, -1, -1, 1, 1, -1, -1, 1, .80]                  # 1 in front, -1 behind; the very ends slip into the fence post
    last = len(steps) - 1
    base = [0.0] * len(steps)
    heights, radii = [], []
    for r in range(rows):
        butt = (r + v) % 2
        fat, thin = .0190 + m.vary(.0024), .0138 + m.vary(.0020)
        rad = [(fat + (thin - fat) * i / last) if butt else (thin + (fat - thin) * i / last) for i in range(last + 1)]
        heights.append([b + q for b, q in zip(base, rad)])
        base = [b + 2 * q * .97 for b, q in zip(base, rad)]
        radii.append(rad)
    scale = [.397 / b for b in base]
    tints = ((.80, .72, .62), (.62, .58, .51), (.90, .80, .69), (.56, .53, .48), (.76, .72, .66), (.86, .77, .65))
    for r in range(rows):
        side = -1 if r % 2 == 0 else 1
        tone = times(tints[(r * 5 + v * 3 + m.rng.randrange(2)) % 6], m.rng.uniform(.9, 1.06))
        path = []
        for i, x in enumerate(steps):
            y = side * sways[i] * (.0415 + m.vary(.0035))
            path.append(V((x, y, heights[r][i] * scale[i] + (m.vary(.0045) if 0 < i < last else 0))))
        stop = {0: {3: 7, 8: 3}, 1: {1: 5, 6: 3, 9: 7}}[v].get(r)
        strip = "barkFine" if r % 4 else "twig"
        if strip == "twig":
            tone = times(tone, (.78, .84, .95))
        if stop is None:
            with m.part(f"rod.{r}"):
                pole(m, path, [q * 1.34 for q in radii[r]], strip, 110, sides=4, tone=tone, caps=(False, False), smooth=100)
        else:                                                       # two rods, the butt of one sticks out
            with m.part(f"rod.{r}.a"):
                e = path[stop]
                out = V((.062, path[stop].y * .32, .004))
                pole(m, path[:stop + 1] + [e + out], [q * 1.24 for q in radii[r][:stop + 1]] + [radii[r][stop] * 1.2], strip, 110, sides=5, tone=tone, caps=(False, False), smooth=75, start=.0)
                d = out.normalized()
                u = V((0, 0, 1)).cross(d).normalized()
                w = d.cross(u)
                q = radii[r][stop] * 1.2
                ring = [e + out + (u * math.cos(k * TAU / 5) + w * math.sin(k * TAU / 5)) * q for k in range(5)]
                sawn_end(m, ring, e + out, "fresh", 200, (.74, .67, .57), .8)
            with m.part(f"rod.{r}.b"):
                pole(m, path[stop:], [q * 1.3 for q in radii[r][stop:]], strip, 110, sides=4, tone=times(tone, .9), caps=(True, False), smooth=100)
    m.joint("rod.*", "rod.*")
    m.joint("rod.*", "sail.*")


@model("sack", "Sack", "Sack", "goods", [.44, .6, .38], axis="y", variants=2, collider="box", tris=(250, 860))
def sack(m, v):
    # Coarse linen, filled with grain. What is inside wants to run out flat: the widest place lies a hand's breadth above
    # the floor, the cloth turns under there, and the filled part sinks in above it. Nine folds gather below the cord and
    # fade on the shoulder. 0 tied below the mouth, 1 not quite full: the mouth rolled down and open, grain to be seen.
    m.reach = .22
    m.grime = (.07, (.74, .69, .60))
    n = 18
    tone = ((.90, .84, .73), (.84, .80, .72))[v]
    plait = [m.rng.uniform(.75, 1.25) for _ in range(9)]
    bulge = [m.rng.uniform(-1, 1) for _ in range(3)]

    def ring(z, a, b, square=2.3, folds=0.0, dx=0.0, dy=0.0, lift=0.0, rough=.008):
        out = []
        for j in range(n):
            t = (j + .5) / n * TAU
            c, s = math.cos(t), math.sin(t)
            r = (abs(c) ** square + abs(s) ** square) ** (-1 / square)
            r *= 1 + folds * (1 if j % 2 else -1) * plait[j // 2]
            r *= 1 + (.030 * math.sin(2 * t + bulge[0] * 3) + .022 * math.sin(3 * t + bulge[1] * 3)) * (1 if .01 < z < .42 else .3) + m.vary(rough)
            out.append(V((c * r * a + dx, s * r * b + dy, z + lift * c)))
        return out

    if v == 0:
        rings = [ring(0, .176, .148, 2.6), ring(.018, .206, .176, 2.5), ring(.062, .219, .189, 2.4), ring(.125, .214, .184, 2.3), ring(.205, .196, .168, 2.2, .008, dx=.004),
                 ring(.295, .178, .152, 2.1, .020, dx=.008, lift=.010), ring(.375, .148, .126, 2.1, .060, dx=.012, dy=-.003, lift=.012), ring(.435, .104, .088, 2, .115, dx=.016, dy=-.005, lift=.008),
                 ring(.478, .062, .054, 2, .150, dx=.020, dy=-.008), ring(.502, .041, .038, 2, .10, dx=.022, dy=-.010, rough=0), ring(.518, .042, .039, 2, .10, dx=.023, dy=-.010, rough=0),
                 ring(.545, .070, .060, 2, .15, dx=.030, dy=-.014, lift=.012), ring(.590, .094, .078, 2, .13, dx=.038, dy=-.018, lift=.022), ring(.560, .052, .038, 2, .12, dx=.034, dy=-.016, lift=.012)]
        dark = (.82, .92, 1, 1, .99, 1, 1, .98, .90, .70, .72, .94, 1.05, .45)
        folded = range(6, 12)
    else:
        rings = [ring(0, .178, .150, 2.6), ring(.020, .208, .178, 2.5), ring(.066, .221, .191, 2.4), ring(.135, .215, .185, 2.3), ring(.225, .200, .172, 2.2, .012, dx=-.004, rough=.014),
                 ring(.320, .186, .158, 2.2, .030, dx=-.006, lift=.006, rough=.014), ring(.395, .172, .146, 2.1, .038, dx=-.006, lift=.016), ring(.440, .168, .142, 2.1, .026, dx=-.004, lift=.020),
                 ring(.434, .182, .156, 2.1, .034, dx=-.004, lift=.022, rough=.016), ring(.478, .194, .168, 2.1, .040, dx=-.003, lift=.024, rough=.016), ring(.528, .184, .156, 2.1, .026, dx=-.002, lift=.020, rough=.012), ring(.524, .164, .138, 2.1, .020, dx=-.002, lift=.020), ring(.470, .158, .132, 2.1, .012, lift=.018)]
        dark = (.82, .92, 1, 1, .98, 1, .98, .74, .84, 1.02, 1.06, .90, .55)
        folded = range(4, 7)
    with m.part("sack"):
        skin(m, rings, [list(range(n))], "cloth", 190, lambda i, j, s: times(tone, dark[i] * ((1.06 if j % 2 else .88) if i in folded else 1)), smooth=(75, 70)[v], axis=None)
        m.cap(rings[0][::-1], "cloth", 60, times(tone, .7))
        if v == 0:
            m.cap(rings[-1], "cloth", 60, times(tone, .35))
    if v == 0:
        with m.part("cord"):
            turn = 9
            path = []
            for k in range(turn * 2 + 1):
                a = k / turn * TAU - 1.2
                path.append(V((.0225 + math.cos(a) * .047, -.010 + math.sin(a) * .044, .503 + .013 * k / (turn * 2) + m.vary(.001))))
            path += [path[-1] + V((.010, -.016, -.012)), path[-1] + V((.020, -.040, -.060))]
            pole(m, path, .0062, "rope", 110, sides=4, cap="rope", up=(0, 0, 1), tone=(.66, .63, .60), smooth=100)
        m.joint("cord", "*")
    else:
        with m.part("grain"):
            edge = [p + V((0, 0, .004)) for p in ring(.478, .168, .142, 2.1, .012, lift=.018, rough=0)]
            inner = [V((p.x * .5 + .01, p.y * .5 - .005, .500 + m.rng.uniform(0, .008))) for p in edge[::2]]
            w = m.window("earth", 130, .3)
            uv = lambda p: w.uv(p.x + .3, p.y + .15)
            gold = (1, .80, .50)
            top = V((.014, -.008, .514))
            for k in range(9):
                a, b, c = edge[2 * k], edge[2 * k + 1], edge[(2 * k + 2) % n]
                p, q = inner[k], inner[(k + 1) % 9]
                for three in ((a, b, p), (b, q, p), (b, c, q), (p, q, top)):
                    m.face(list(three), [uv(x) for x in three], [times(gold, .74 if x in edge else 1.0) for x in three], 50)
        m.joint("grain", "*")


@model("pot", "Pflanztopf", "Plant pot", "goods", [.28, .34, .28], axis="y", variants=2, collider="box", tris=(200, 600))
def pot(m, v):
    # Thrown on the wheel, 28 cm across, as gardeners have used them for centuries: a collar below the rim so that
    # it can be gripped and stacked. The walls are porous: water brings lime to the outside, it dries as a pale
    # bloom above the middle; the foot stays damp and dark. The earth has settled below the rim.
    # 0 straight sided with a collar, 1 older: bellied, rolled rim, and a piece of the rim is gone.
    m.grime = (.07, (.62, .62, .48))
    m.reach = .25
    n = 18
    profile = ([(.086, 0), (.092, .008), (.108, .120), (.1215, .232), (.123, .246), (.1365, .250), (.1385, .262), (.1395, .322), (.1355, .338), (.1265, .340), (.1225, .330), (.1190, .285)],
               [(.080, 0), (.087, .010), (.112, .085), (.1290, .165), (.1310, .215), (.1225, .268), (.1190, .290), (.1285, .303), (.1390, .316), (.1370, .334), (.1240, .340), (.1120, .322), (.1120, .285)])[v]
    clay = ((.52, .225, .125), (.44, .20, .118))[v]
    lime = ((.66, .42, .285), (.56, .37, .26))[v]
    lean = (.0022, -.0030)[v]
    rings = []
    oval = m.rng.uniform(0, 3)
    for r, z in profile:
        rings.append([V((math.cos(a) * r * (1 + .008 * math.cos(2 * a + oval)) + lean * z / .34, math.sin(a) * r * (1 + .008 * math.cos(2 * a + oval)), z + .0016 * math.sin(a + 1) * (z > .2))) for a in ((j + .5) / n * TAU for j in range(n))])
    if v == 1:                                                      # the broken place, seen from the front
        for j, drop in ((13, .019), (14, .013)):
            for i in range(9, 12):
                rings[i][j].z = min(rings[i][j].z, .338 - drop + .002 * (i - 9))
        for i in range(9, 12):                                      # steep sides, or it would look like a spout
            for j, k, f in ((12, 13, .72), (15, 14, .60)):
                z = rings[i][j].z
                rings[i][j] = rings[i][j].lerp(rings[i][k], f)
                rings[i][j].z = z
    blot = [m.rng.uniform(0, 1) for _ in range(n)]

    def colour(i, j):
        z = profile[i][1]
        k = math.exp(-((z - .17) / .075) ** 2) * (.25 + .75 * blot[j % n])
        c = tuple(a + (b - a) * k for a, b in zip(clay, lime))
        if v == 1 and i in (9, 10) and j % n in (13, 14):
            return times(clay, 1.25)                                # fresh clay in the break
        return times(c, .55 if i >= len(profile) - 1 else .97 + .06 * blot[(j * 5) % n])

    with m.part("pot"):
        m.loft(rings, "clay", 80, grain="around", tone=colour, smooth=38)
        m.cap(rings[0][::-1], "clay", 80, times(clay, .5))
    with m.part("earth"):
        r0 = profile[-1][0] + .003
        edge = [V((math.cos(a) * r0, math.sin(a) * r0, .300 + m.vary(.004))) for a in ((j + .5) / n * TAU for j in range(n))]
        half = [V((p.x * .55 + m.vary(.006), p.y * .55 + m.vary(.006), .305 + m.rng.uniform(0, .012))) for p in edge[::2]]
        mid = V((.008, -.004, .312))
        w = m.window("earth", 60, .30)
        uv = lambda p: w.uv(p.x + .3, p.y + .15)
        e = len(half)
        for j in range(n):
            q = (j + 1) % n
            h, g = half[j // 2], half[(q // 2) % e]
            if j % 2 == 0:
                tri = [edge[j], edge[q], h]
                m.face(tri, [uv(p) for p in tri], .8)
            else:
                quad = [edge[j], edge[q], g, h]
                m.face(quad, [uv(p) for p in quad], .8)
        for j in range(e):
            tri = [half[j], half[(j + 1) % e], mid]
            m.face(tri, [uv(p) for p in tri], .95)
    m.joint("earth", "pot")

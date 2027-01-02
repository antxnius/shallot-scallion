# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Everything from the eaves upwards on an old house: rafter ends, boarding, verge boards, timbers of the
gable, chimneys with their lead, gutter and downpipe, dormer, roof window, moss.

Sizes are experience values of plain central European houses from about 1750 to 1950 unless another source is
named. Cuts that have to stand plumb depend on the pitch of the roof, and the tool cannot bend a part. So those
pieces come in eight variants, one per step of tan(pitch) in TANS; the kit picks the nearest."""

import math

from pieces.timber import TINTS, peg, rectangle, spike, squared, upright
from toolkit.craft import timber
from toolkit.finish import model
from toolkit.layout import SCALE, STRIPS
from toolkit.model import TAU, V, Window, rgb

# tan(pitch) of the eight variants of rafterTail and vergeBoard: 33, 38, 42, 46, 50, 54.5, 58 and 62 degrees.
TANS = (.66, .77, .90, 1.04, 1.20, 1.40, 1.62, 1.88)
OAK = (.74, .635, .52)                  # oiled and weathered oak of a gable; `squared` has its own tint below it
UNDER = (.70, .60, .50)                 # softwood under the eaves: no rain, no sun, brown instead of grey
STEEL = ("plaster", 30)                 # calm part of `plaster`, see roofs.py
ZINC = (.34, .385, .43)                 # weathered titanium zinc
LEAD = (.125, .138, .158)               # old lead: dull blue grey, white oxide on the edges


# ---- small helpers -------------------------------------------------------------------------------

def times(tone, k):
    return tuple(min(1.0, a * b) for a, b in zip(rgb(tone), rgb(k)))


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(rgb(a), rgb(b)))


def clamp(t):
    return max(0.0, min(1.0, t))


def calm_steel(m):
    """Everything laid on STEEL stays on the calmest part of the strip: no clouds, no scratches."""
    plain = m.window

    def window(strip, density, room, row=None):
        w = plain(strip, density, room, row)
        if (strip, density) == STEEL:
            w.x, w.y = 160 + m.rng.randrange(60), min(93 + m.rng.randrange(8), max(0, w.height - room * w.density))
        return w

    m.window = window


def prism(m, outline, place, lo, hi, strip, density=80, tone=1.0, ends=(True, True), along=None, skip=()):
    """A body with a flat outline [(a, b)] pushed from lo to hi. place(a, b, t) -> point. The outline runs
    counter-clockwise when one looks from hi back to lo. tone: number, colour or f(point)."""
    f = tone if callable(tone) else (lambda p: tone)
    low, high = [place(a, b, lo) for a, b in outline], [place(a, b, hi) for a, b in outline]
    n = len(outline)
    for j in range(n):
        if j in skip:
            continue
        q = (j + 1) % n
        pts = [low[j], low[q], high[q], high[j]]
        grain = along if along is not None else (high[j] - low[j])
        d = V(grain).normalized()
        across = max((pts[a] - pts[0] - d * (pts[a] - pts[0]).dot(d)).length for a in range(4)) if along is not None else (low[q] - low[j]).length
        m.flat(pts, m.window(strip, density, max(.004, across)), [f(p) for p in pts], along=d)
    for end, ring in ((ends[0], low[::-1]), (ends[1], high)):
        if end:
            fan(m, ring, strip, density, f)


def fan(m, ring, strip, density, f, smooth=0):
    """A flat face with any number of corners (convex)."""
    a = (ring[1] - ring[0]).normalized()
    n = V()
    for i in range(1, len(ring) - 1):
        n += (ring[i] - ring[0]).cross(ring[i + 1] - ring[0])
    b = n.normalized().cross(a)
    us, vs = [p.dot(a) for p in ring], [p.dot(b) for p in ring]
    w = m.window(strip, density, max(vs) - min(vs))
    uv = [w.uv(u - min(us), v - min(vs)) for u, v in zip(us, vs)]
    i, j = 0, len(ring) - 1
    while j - i >= 3:
        at = (i, i + 1, j - 1, j)
        m.face([ring[k] for k in at], [uv[k] for k in at], [f(ring[k]) for k in at], smooth)
        i, j = i + 1, j - 1
    if j - i == 2:
        at = (i, i + 1, j)
        m.face([ring[k] for k in at], [uv[k] for k in at], [f(ring[k]) for k in at], smooth)


def slab(m, lo, hi, strip, density=80, tone=1.0, faces="fblrtd", inset=0.0):
    """A plain block. faces: front, back, left, right, top, down. inset: how much smaller the top is."""
    (x0, y0, z0), (x1, y1, z1), e = lo, hi, inset
    p = {(a, b, c): V(((x0, x1)[a] + (0, e * (1, -1)[a])[c], (y0, y1)[b] + (0, e * (1, -1)[b])[c], (z0, z1)[c])) for a in (0, 1) for b in (0, 1) for c in (0, 1)}
    sides = {"f": ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)), "b": ((1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1)),
             "l": ((0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)), "r": ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)),
             "t": ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)), "d": ((0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0))}
    for k in faces:
        pts = [p[c] for c in sides[k]]
        a, b = (pts[1] - pts[0]).length, (pts[3] - pts[0]).length
        t = tone[k] if isinstance(tone, dict) else tone
        along = pts[1] - pts[0] if a >= b else pts[3] - pts[0]
        m.flat(pts, m.window(strip, density, min(a, b) * 1.02), [t(q) for q in pts] if callable(t) else t, along=along)


# ---- timber of the roof --------------------------------------------------------------------------

@model("rafterTail", "Sparrenkopf", "Rafter end", "timber", [.10, 1.0, .12], axis="y", variants=8, tris=(40, 140))
def rafter_tail(m, v):
    """The lower metre of a rafter, 10 x 12 cm. It comes out of the wall and carries the eaves; the gutter
    brackets are screwed to its end, therefore the end is cut plumb. The cut is pale grey and darker below,
    where the drop hangs. Front (-Y) is the upper side, under the boarding."""
    m.ground = False
    m.shade, m.reach = .5, .2
    tan = TANS[v]
    rough = .0016
    stations = []
    for i, t in enumerate((0, .24, .62, 1.0)):
        c = [k * m.rng.uniform(.6, 1.5) for k in (.006, .007, .006, .004)]
        pts, kinds = rectangle(.0995 + m.vary(rough) * .3, .1195, c, [])
        lean = (m.vary(.02), -tan) if i == 0 else (0, 0)
        stations.append((t + (.06 * tan if i == 0 else 0), [(p + m.vary(rough), q + m.vary(rough)) for p, q in pts], kinds, lean))
    with m.part("rafter"):
        squared(m, upright, 2, stations, "fresh", 84, tone=times(UNDER, .94 + .03 * (v % 3)), pith=(.008 - .006 * (v % 3), .012), end_tone=.96)


@model("vergeBoard", "Ortgangbrett", "Verge board", "timber", [[.032, 3.0 + .19 * t, .19] for t in TANS], axis="y", variants=8, tris=(40, 160))
def verge_board(m, v):
    """One board from eaves to ridge, 26 x 190 mm. Lower and upper end are cut plumb: below it ends level
    with the eaves, above two boards meet in a mitre. Nailed through both edges. The lower edge and the foot
    take the water and are darker; old white or brown paint is long gone."""
    m.ground = False
    m.shade, m.reach = .4, .15
    tan, w, d = TANS[v], .026, .19
    low = lambda y: -y * tan + d / 2 * tan          # the cut: lowest at the inner edge (+Y)
    strip = "fresh"
    base = ((.44, .44, .51), (.38, .375, .43), (.47, .47, .54), (.41, .41, .475))[v % 4]
    levels = (0, .30, 1.45, 2.70, 3.0)
    bow = [0, .0015, -.001, .0015, 0]
    ys = (-d / 2, -d / 2 + .010, d / 2 - .008, d / 2)
    def at(i, y, x):
        return V((x + bow[i] * (1 if abs(y) < .05 else .3), y, levels[i] + low(y)))
    def tone(p, k=1.0):
        foot = clamp(1 - (p.z - low(p.y)) / .42)
        edge = clamp((p.y - .01) / .08)
        return times(mix(base, times(base, (.62, .60, .56)), foot * .75 + edge * .35), k)
    with m.part("board"):
        for side in (-1, 1):
            x = side * w / 2
            win = m.window(strip, 80, d * 1.02)
            for i in range(4):
                for a, b in ((0, 1), (1, 2), (2, 3)):
                    e = [.005 if a == 0 else 0, .005 if b == 3 else 0]
                    pts = [at(i, ys[a], x - side * e[0]), at(i, ys[b], x - side * e[1]), at(i + 1, ys[b], x - side * e[1]), at(i + 1, ys[a], x - side * e[0])]
                    k = 1.08 if b - a and a != 1 else 1.0
                    pts = pts if side > 0 else pts[::-1]
                    m.face(pts, [win.uv(p.z + (0 if side > 0 else 3), p.y + d / 2) for p in pts], [tone(p, k) for p in pts], 30)
        for j, y in ((0, ys[0]), (3, ys[3])):
            win = m.window(strip, 80, w)
            for i in range(4):
                pts = [at(i, y, -w / 2 + .005), at(i, y, w / 2 - .005), at(i + 1, y, w / 2 - .005), at(i + 1, y, -w / 2 + .005)]
                pts = pts if j == 0 else pts[::-1]
                m.face(pts, [win.uv(p.z, p.x + w / 2) for p in pts], [tone(p, .9) for p in pts])
        for i in (0, 4):
            win = m.window("wood", 120, w)
            ring = [(a, at(i, ys[a], (-w / 2 + (.005 if a in (0, 3) else 0))), at(i, ys[a], (w / 2 - (.005 if a in (0, 3) else 0)))) for a in range(4)]
            for (_, a0, a1), (_, b0, b1) in zip(ring, ring[1:]):
                pts = [a0, b0, b1, a1] if i == 0 else [a0, a1, b1, b0]
                m.face(pts, [win.uv(p.y + d / 2, p.x + w / 2) for p in pts], (.52, .47, .41) if i == 0 else .5)
    for k, (y, z) in enumerate(((-.055, .10), (.045, .115), (-.06, 2.86), (.05, 2.875))):
        for side in (-1, 1):
            with m.part(f"nail.{k}.{side}"):
                spike(m, (side * (w / 2 + .0002), y, z + low(y)), (side, 0, 0), .0062)
    m.joint("nail.*", "board")


@model("soffitBoard", "Dachschalung", "Roof boarding", "timber", [1.5, .6, .02], variants=2, tris=(20, 90))
def soffit_board(m, v):
    """Four sawn boards, 15 cm wide, nailed across the rafters. One sees them from below between the rafter
    ends. Only the lower side (+Y here) is made."""
    m.ground = False
    m.shade = 0
    edges = ((0, .148, .302, .449, .6), (0, .151, .298, .452, .6))[v]
    for k in range(4):
        z0, z1 = edges[k] + .0015, edges[k + 1] - .0015
        strip = ("wood", "fresh", "wood", "fresh")[(k + v) % 4]
        base = times(UNDER, (.92, .84, 1.0, .88)[(k + 2 * v) % 4]) if strip == "wood" else times((.42, .40, .44), (1.0, .93, .97, .88)[(k + v) % 4])
        with m.part(f"board.{k}"):
            prism(m, [(.010, z0), (.010, z1), (.006, z1 + .0012), (-.010, z1 + .0012), (-.010, z0 - .0012), (.006, z0 - .0012)], lambda a, b, t: V((t, a, b)), -.75, .75, strip, 76, base, ends=(True, True), skip=(3,))
    m.loose.append("board.*")


@model("purlinHead", "Pfettenkopf", "Purlin head", "timber", [.14, .16, .5], axis="z", variants=3, tris=(40, 140))
def purlin_head(m, v):
    """The end of a purlin that comes through the gable and carries the outermost rafters. Lower edge of the
    end chamfered, so that the water drops off; the end grain is grey and split."""
    m.ground = False
    m.shade, m.reach = .5, .25
    stations = []
    for i, t in enumerate((-.25, -.215, -.03, .25)):
        c = [k * m.rng.uniform(.6, 1.5) for k in (.006, .007, .008, .006)]
        pts, kinds = rectangle(.1395, .1595, c, [(0, *[(.45, .002, .011), (.45, .002, .011), (.5, 0, 0), (.5, 0, 0)][i])])
        if i == 0:                                      # the chamfer: the lower corners stand back
            pts = [(p * .99, max(q, -.046)) if q < -.04 else (p * .99, q) for p, q in pts]
        stations.append((t, pts, kinds, (m.vary(.02), 0)))
    with m.part("purlin"):
        # from the front (-Y) backwards; the section is turned so that it still runs counter-clockwise
        squared(m, lambda t, p, q: V((-p, t, q)), 1, stations, "fresh", 84, tone=times(OAK, (1.0, .92, 1.06)[v]), pith=((.01, .012), (-.012, .004), (.004, -.01))[v], end_tone=1.04, inner=(7, 0))


@model("frameTimber", "Fachwerkholz", "Frame timber", "timber", [.14, 1.6, .10], axis="y", variants=3, tris=(60, 220))
def frame_timber(m, v):
    """Post, brace, rail or rafter of a timber frame, seen from the front (-Y). Every end is held by an oak peg
    a good 5 cm from the joint; the kit lets the ends run a few centimetres under the neighbour, as a tenon does.
    0 hewn, with a drying crack; 1 sawn and calm; 2 hewn with a waney edge."""
    m.ground = False
    m.shade, m.reach = .35, .15
    rough = (.0022, .0008, .0020)[v]
    tone = times(OAK, ((1, 1, 1), (.92, .93, .95), (1.07, 1.03, .97))[v])
    crack = {0: [(.40, 0, 0), (.40, 0, 0), (.46, .0026, .012), (.55, .0020, .009), (.6, 0, 0), (.6, 0, 0)],
             1: [(.5, 0, 0)] * 6, 2: [(.62, 0, 0), (.62, 0, 0), (.5, 0, 0), (.40, .0022, .010), (.36, 0, 0), (.36, 0, 0)]}[v]
    stations = []
    for i, t in enumerate((0, .19, .55, 1.05, 1.41, 1.6)):
        c = [k * m.rng.uniform(.6, 1.6) for k in (.005, .005, .007, .007)]
        if v == 2:
            c[2] = (.012, .016, .021, .027, .018, .012)[i]
        pts, kinds = rectangle(.1385 + m.vary(rough), .0985, c, [(3, *crack[i])])
        bow = math.sin(t / 1.6 * math.pi) * (.0030, .0008, -.0035)[v]
        stations.append((t, [(p + bow + m.vary(rough) * .5, q + m.vary(rough) * .4) for p, q in pts], kinds, (m.vary(.02), 0) if i in (0, 5) else (0, 0)))
    with m.part("timber"):
        squared(m, upright, 2, stations, "fresh", (84, 80, 92)[v], tone=tone, flip=v == 2, pith=((.016, .010), (-.02, .012), (.012, .010))[v])
    for k, (x, z) in enumerate((((.016, .062), (-.020, 1.535)), ((-.018, .070), (.014, 1.540)), ((.022, .066), (.010, 1.528)))[v]):
        with m.part(f"peg.{k}"):
            peg(m, (x, -.0488, z), (0, -1, 0), r=.0125 + m.vary(.001), long=.004, tone=(.52, .47, .41))
    m.joint("peg.*", "timber")


@model("claddingBoard", "Schalbrett mit Deckleiste", "Board and batten", "timber", [.23, 2.0, .045], axis="y", variants=5, tris=(30, 140))
def cladding_board(m, v):
    """Upright boarding of a gable: a board 20 cm wide, and a batten 5.5 cm wide over the joint to the next one on
    the right. Lower ends are cut slanting, so that the drop runs to the front edge and falls. Silver grey above,
    browner under the verge, dark at the foot."""
    m.ground = False
    m.shade, m.reach = .5, .06
    strip = "fresh"
    base = ((.41, .425, .50), (.455, .47, .55), (.375, .385, .46), (.43, .44, .505), (.40, .42, .505))[v]
    drop = (.006, 0, .011, .003, .008)[v]

    def tone(p):
        return mix(base, times(base, (.60, .57, .52)), clamp(1 - p.z / .28) * .8)

    plain = m.window

    def window(st, density, room, row=None):
        w = plain(st, density, room, row)
        if st == "fresh" and room > .15:
            w.x = (40, 138, 236, 334, 432)[v]
        return w

    m.window = window
    for name, x0, x1, y0, y1, up, st in (("board", -.115, .085, -.002, .0225, drop, strip), ("batten", .0605, .115, -.0225, -.002, drop * .4 + .004, "fresh")):
        with m.part(name):
            rings = []
            for i, z in enumerate((0, .30, 1.0, 1.70, 2.0)):
                bend = (0, .0008, -.0012, .001, 0)[i] * (1 if name == "board" else 2)
                e = .003
                ring = [(x0 + e, y0), (x1 - e, y0), (x1, y0 + e), (x1, y1), (x0, y1), (x0, y0 + e)]
                rings.append([V((x + bend, y, max(0, z + (up + (y - y0) * .55 if i == 0 else 0)))) for x, y in ring])
            m.loft(rings, st, 82 if st == "wood" else 76, tone=lambda i, j, r=rings, n=name: times(tone(r[i][j]), 1.05 if n == "batten" else 1), free=True, skip=(3,))
            fan(m, rings[0][::-1], "wood", 120, lambda p: (.42, .38, .33))
            fan(m, rings[-1], "wood", 120, lambda p: .5)
    for k, (x, z) in enumerate(((.086, .09), (-.075, .11), (.089, 1.90), (-.07, 1.88))):
        with m.part(f"nail.{k}"):
            spike(m, (x, -.0222 if x > 0 else -.0018, z), (0, -1, 0), .006)
    m.joint("*", "*")


@model("gableVent", "Giebelluke", "Gable louvre", "wall", [.56, .66, .085], tris=(60, 260))
def gable_vent(m, v):
    """Louvre of an unheated loft: a frame 6 cm wide, five slanting slats that keep the rain out, a sill board
    with a drip. It lets the damp of the hay and the washing out."""
    m.ground = False
    m.shade, m.reach = .9, .12
    base = (.30, .31, .37)
    W, H, d = .25, .645, .0425

    def tone(p):
        return times(base, .72 + .28 * clamp(p.z / .25) if p.z < .2 else 1)

    with m.part("sill"):
        prism(m, [(-d, .0), (-d + .070, 0), (d, .0), (d, .030), (-d + .012, .030), (-d, .022)], lambda a, b, t: V((t, a, b)), -.28, .28, "fresh", 90, lambda p: times(base, .95))
    for s in (-1, 1):
        with m.part(f"jamb.{s}"):
            o = [(s * W, -.030), (s * (W - .058), -.030), (s * (W - .062), -.024), (s * (W - .062), d), (s * W, d)]
            prism(m, o[::-1] if s > 0 else o, lambda a, b, t: V((a, b, t)), .030, H - .06, "fresh", 90, tone, ends=(False, True))
    with m.part("head"):
        prism(m, [(-.040, H - .062), (d, H - .062), (d, H + .008), (-.006, H + .015), (-.040, H - .003)], lambda a, b, t: V((t, a, b)), -.265, .262, "fresh", 90, base)
    for k in range(5):
        z = .048 + k * .109 + m.vary(.003)
        with m.part(f"slat.{k}"):
            lean = m.vary(.004)
            prism(m, [(-.022, z), (-.016, z - .004), (.034, z + .078), (.030, z + .084)], lambda a, b, t: V((t, a, b + lean * t)), -.19, .19, "fresh", 90, lambda p: times(base, (1.0 if p.y < 0 else .30) * (.9 + .1 * (k % 2))), ends=(False, False))
    with m.part("dark"):                              # the loft behind it
        m.flat([V((-.19, .040, .03)), V((.19, .040, .03)), V((.19, .040, .585)), V((-.19, .040, .585))], m.window("dark", 64, .56), .12, along=(1, 0, 0))
    m.joint("*", "*")


@model("roofMoss", "Moospolster", "Roof moss", "plant", [[.15, .07, .020], [.11, .09, .018], [.20, .06, .019]], variants=3, tris=(16, 90))
def roof_moss(m, v):
    """Flat cushion that settles where two tiles and the lower edge of the next course meet: there dust stays and
    it dries last. One low body with a ragged outline and three or four humps, never a ball. Back towards +Y."""
    m.ground = False
    m.shade = 0
    n = 10
    wide, tall, high = ((.083, .040, .022), (.068, .052, .020), (.114, .036, .021))[v]
    hue = ((.098, .094, .044), (.080, .084, .040), (.118, .106, .054))[v]
    rim, inner = [], []
    for j in range(n):
        a = (j + m.rng.uniform(-.3, .3)) / n * TAU
        q = m.rng.uniform(.74, 1.0) * (1.0 if j % 2 else .84)
        rim.append(V((math.cos(a) * wide * q, 0, tall + math.sin(a) * tall * q)))
    for j in range(n // 2):
        a = (j * 2 + .5 + m.rng.uniform(-.3, .3)) / n * TAU
        q = m.rng.uniform(.46, .62)
        inner.append(V((math.cos(a) * wide * q, -high * m.rng.uniform(.72, 1.0), tall + math.sin(a) * tall * q)))
    mid = V((wide * m.vary(.12), -high * .74, tall))
    w = m.window("plaster", 60, .12)
    face = lambda pts, t: m.face(pts, [w.uv(p.x + .1, p.z) for p in pts], [times(hue, q) for q in t], 70)
    with m.part("moss"):
        for j in range(n // 2):
            a, b = inner[j], inner[(j + 1) % (n // 2)]
            r0, r1, r2 = rim[j * 2], rim[j * 2 + 1], rim[(j * 2 + 2) % n]
            k = .94 + .12 * ((j * 3) % 5) / 4
            face([a, r0, r1], (k, .45, .5))
            face([a, r1, b], (k, .5, 1.04))
            face([b, r1, r2], (1.04, .5, .45))
            face([mid, a, b], (.82, k, 1.04))
    m.loose.append("moss")


# ---- chimneys ------------------------------------------------------------------------------------

BRICKS = ((.285, .125, .080), (.255, .108, .072), (.315, .150, .095), (.215, .092, .066), (.335, .175, .115), (.235, .115, .085))
CLAY = (.629, .590, .541)               # mean colours of the strips, to ask for a colour and not for a factor
PLASTER = (.827, .794, .715)


def over(colour, strip):
    return tuple(min(1.0, a / b) for a, b in zip(colour, strip))


def quad(m, pts, win, tone, u0=0.0):
    """A flat piece of a wall, upright: pts lower left, lower right, upper right, upper left."""
    o = pts[0]
    a = (pts[1] - pts[0]).normalized()
    b = (pts[1] - pts[0]).cross(pts[3] - pts[0]).normalized().cross(a)
    f = tone if callable(tone) else (lambda p: tone)
    m.face(pts, [win.uv(u0 + (p - o).dot(a), (p - o).dot(b)) for p in pts], [f(p) for p in pts])


def soot(z, top, reach=.55):
    """Smoke runs down from the top, rain washes the rest."""
    return 1 - .34 * clamp((z - top + reach) / reach) ** 1.5


def brickwork(m, a, b, z0, rows, top, high=.077, first=0):
    """Four faces of bricks laid to bond, flush pointed. a, b: size along X and Y."""
    for side in range(4):
        long, deep = (a, b) if side % 2 == 0 else (b, a)
        turn = side * math.pi / 2
        c, s = round(math.cos(turn)), round(math.sin(turn))
        place = lambda u, z, o: V((c * u + s * (deep / 2 + o), s * u - c * (deep / 2 + o), z))
        wm = m.window("plaster", 60, rows * high if rows * high < .8 else .8)
        mortar = lambda p: times(over((.33, .30, .25), PLASTER), soot(p.z, top))
        for lo in range(0, rows, 9):                        # the joints are the wall behind, 2 mm back
            z, zz = z0 + lo * high, z0 + min(rows, lo + 9) * high
            quad(m, [place(-long / 2, z, 0), place(long / 2, z, 0), place(long / 2, zz, 0), place(-long / 2, zz, 0)], wm, mortar)
        n = max(1, round(long / .125))                      # heads of 12.5 cm
        for r in range(rows):
            cuts = [0, n] if n < 3 else sorted({0, n} | set(range(2 - (r + side + first) % 2, n, 2)))
            z = z0 + r * high
            for i, (p, q) in enumerate(zip(cuts, cuts[1:])):
                u0 = -long / 2 + p * long / n + (.0052 if p else 0) + m.vary(.001)
                u1 = -long / 2 + q * long / n - (.0052 if q < n else 0) + m.vary(.001)
                hue = m.rng.choice(BRICKS)
                hue = mix(hue, (.30, .27, .22), .10 + (.35 if m.rng.random() < .10 else 0))       # lime that has run over it
                t = over(hue, CLAY)
                lean = .0022 + m.vary(.0006)
                lo, hi = z + .0055 + m.vary(.001), z + high - .0055 + m.vary(.001)
                win = Window("clay", 80 * SCALE["clay"], 1660 + m.rng.randrange(230), 22 + m.rng.randrange(12), .3)
                quad(m, [place(u0, lo, lean), place(u1, lo, lean), place(u1, hi, lean), place(u0, hi, lean)], win,
                     lambda g: times(t, soot(g.z, top) * (.86 if g.z < z + .02 else 1.04)))


def plate(m, lo, hi, strip, tone, chamfer=.012, slope=.012, density=70):
    """A cover plate: upper edge worn round, its top falls a little to all sides, a dark wet edge below."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    e = chamfer
    ring = lambda i, z: [V((x0 + i, y0 + i, z)), V((x1 - i, y0 + i, z)), V((x1 - i, y1 - i, z)), V((x0 + i, y1 - i, z))]
    rings = [ring(.002, z0), ring(0, z0 + .006), ring(0, z1 - slope - e), ring(e, z1 - slope), ring(min(x1 - x0, y1 - y0) * .33, z1)]
    rings = [[p + V((m.vary(.003), m.vary(.003), m.vary(.002))) for p in r] if 0 < k < 4 else r for k, r in enumerate(rings)]
    k = (.62, .74, .95, 1.06, .98)
    m.loft(rings, strip, density, grain="around", tone=lambda i, j: times(tone, k[i]), smooth=30)
    m.flat(rings[-1], m.window(strip, density, y1 - y0), times(tone, .98), along=(1, 0, 0))
    m.flat(rings[0][::-1], m.window(strip, density, y1 - y0), times(tone, .34), along=(1, 0, 0))


TALL = 2.2


@model("chimneyBrick", "Schornstein, Ziegel", "Brick chimney", "roof", [.60, 2.2, .72], axis="y", tris=(500, 1500))
def chimney_brick(m, v):
    """Brick stack 49 x 61.5 cm (2 by 2.5 bricks), seen for its upper 1.7 m; the foot is inside the roof. Head of two
    courses that stand out, cover plate on four half bricks: the smoke leaves below it, the rain stays out."""
    m.ground = False
    m.reach, m.shade = .06, .6
    a, b, high = .49, .615, .077
    rows = 22
    z0 = TALL - .175 - 2 * high - rows * high
    top = TALL - .17
    with m.part("foot"):
        slab(m, (-a / 2, -b / 2, 0), (a / 2, b / 2, z0), "plaster", 40, over((.33, .30, .25), PLASTER), faces="fblrd")
    with m.part("shaft"):
        brickwork(m, a, b, z0, rows, top)
    z = z0 + rows * high
    for k, o in enumerate((.022, .045)):
        with m.part(f"corbel.{k}"):
            brickwork(m, a + 2 * o, b + 2 * o, z, 1, top, first=k)
            for zz, flip in ((z, True), (z + high, False)):
                c = [V((x, y, zz)) for x, y in ((-a / 2 - o, -b / 2 - o), (a / 2 + o, -b / 2 - o), (a / 2 + o, b / 2 + o), (-a / 2 - o, b / 2 + o))]
                m.flat(c[::-1] if flip else c, m.window("plaster", 60, .72), times(over((.33, .30, .25), PLASTER), .35 if flip else .55), along=(1, 0, 0))
        z += high
    with m.part("mortar"):                                      # weathered fillet of mortar on the head
        o = [[V((sx * (a / 2 + w), sy * (b / 2 + w), zz)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for w, zz in ((.035, z - .002), (-.045, z + .034))]
        m.loft(o, "plaster", 60, tone=over((.27, .25, .215), PLASTER))
        m.flat(o[1], m.window("plaster", 60, .5), .07, along=(1, 0, 0))
    for i, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        with m.part(f"stub.{i}"):
            x, y = sx * (a / 2 - .055), sy * (b / 2 - .065)
            t = over(BRICKS[(i * 2 + 1) % 6], CLAY)
            slab(m, (x - .055, y - .06, z + .0), (x + .055, y + .06, z + .112), "clay", 80, times(t, .62), faces="fblr")
    with m.part("plate"):
        plate(m, (-.30, -.36, z + .110), (.30, .36, TALL), "concrete", (.47, .46, .42))
    m.joint("*", "*")


@model("chimneyPlaster", "Schornstein, verputzt", "Plastered chimney", "roof", [.58, 2.2, .58], axis="y", tris=(200, 1200))
def chimney_plaster(m, v):
    """Small plastered stack 45 x 45 cm with a projecting plate and a clay pot. The plaster is lumpy and stained by
    soot below the plate; at one corner it has come off and shows the bricks."""
    m.ground = False
    m.reach, m.shade = .08, .7
    h, top = .225, TALL - .25
    base = over((.50, .46, .385), PLASTER)
    levels = (0, .62, .95, 1.28, 1.60, top - .075)
    n = 3
    with m.part("shaft"):
        rings = []
        for i, z in enumerate(levels):
            ring = []
            for side in range(4):
                c, s = round(math.cos(side * math.pi / 2)), round(math.sin(side * math.pi / 2))
                for t in (-.90, -.25, .35, .90):
                    o = h + m.vary(.0045) * (1 if i else 0)
                    ring.append(V((c * t * h + s * o, s * t * h - c * o, z)))
            rings.append(ring)
        streak = lambda p: .90 + .10 * math.sin(p.x * 31 + p.y * 23) * clamp((p.z - 1.0) / .9)
        m.loft(rings, "plaster", 55, tone=lambda i, j: times(mix(base, times(base, (.72, .74, .78)), .5 + .5 * math.sin(j * 1.9 + i * 2.3)), soot(levels[i], top, .7) * streak(rings[i][j])), smooth=62)
    with m.part("bare"):                                        # three courses of brick where the plaster fell off
        for r, (w0, w1) in enumerate(((.05, .105), (.0, .235), (.02, .225), (.07, .115), (.0, .05))):
            z = 1.155 + r * .077
            for side in (0, 1):
                hue = over(mix(times(BRICKS[(r * 2 + side) % 6], .95), (.36, .33, .27), .32), CLAY)
                w = (w1, w1 * .72 + .02)[side]
                o = h + .0045
                x0 = h - w
                pts = [(x0, z), (o, z), (o, z + .067), (x0 + .012 * (r % 2), z + .067)]
                win = Window("clay", 80 * SCALE["clay"], 1660 + 40 * r, 24, .3)
                # side 0: front (-Y), side 1: right (+X), both meet at the corner
                q = [V((u, -o, zz)) for u, zz in pts] if side == 0 else [V((o, -u, zz)) for u, zz in (pts[1], pts[0], pts[3], pts[2])]
                quad(m, q, win, lambda g: times(hue, .82 if g.z < z + .02 else 1.0))
    with m.part("neck"):                                        # a band of plaster under the plate
        o = [[V((sx * w, sy * w, z)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for w, z in ((h - .002, top - .085), (h + .022, top - .070), (h + .022, top))]
        m.loft(o, "plaster", 55, grain="around", tone=lambda i, j: times(base, .55 if i == 0 else .74))
    with m.part("plate"):
        plate(m, (-.29, -.29, top - .002), (.29, .29, top + .068), "concrete", (.52, .505, .46), slope=.016)
    with m.part("pot"):                                         # clay pot, 20 cm wide, black inside
        z = top + .050
        prof = ((.118, z), (.112, z + .03), (.100, z + .05), (.094, z + .15), (.104, z + .165), (.104, TALL - .004), (.096, TALL), (.082, TALL - .002), (.080, TALL - .12))
        rings = [[V((math.cos(k / 9 * TAU) * r + .006 * (q - z), math.sin(k / 9 * TAU) * r, q)) for k in range(9)] for r, q in prof]
        pot = over((.30, .165, .115), CLAY)
        shade = (.75, .9, .95, 1.0, 1.05, .82, .62, .3, .10)
        m.loft(rings, "clay", 60, grain="around", tone=lambda i, j: times(pot, shade[i]), smooth=50)
        m.flat(rings[-1], m.window("clay", 60, .2), .04, along=(1, 0, 0))
    m.joint("*", "*")


@model("chimneyStone", "Schornstein, Bruchstein", "Stone chimney", "roof", [1.0, 2.2, .72], axis="y", tris=(500, 1500))
def chimney_stone(m, v):
    """Broad stack of roughly dressed stone, 88 x 60 cm, two flues. Courses 14 to 24 cm high with long and short
    stones at the corners, wide joints of lime mortar; thick stone plate on five stones."""
    m.ground = False
    m.reach, m.shade = .09, .7
    a, b = .88, .60
    top = TALL - .20
    highs = (.18, .21, .17, .23, .16, .20, .18, .22, .15)
    z = top - sum(highs)
    tint = over((.37, .335, .275), (.399, .363, .306))
    with m.part("foot"):
        slab(m, (-a / 2, -b / 2, 0), (a / 2, b / 2, z + .02), "plaster", 40, over((.34, .31, .25), PLASTER), faces="fblrd")
    with m.part("mortar"):
        d = .012
        w = lambda p: times(over((.37, .335, .275), PLASTER), soot(p.z, top))
        for zz0, zz1 in ((z, z + .85), (z + .85, top)):
            slab(m, (-a / 2 + d, -b / 2 + d, zz0), (a / 2 - d, b / 2 - d, zz1), "plaster", 60, w, faces="fblr")
    for r, hh in enumerate(highs):
        for side in range(4):
            long, deep = (a, b) if side % 2 == 0 else (b, a)
            c, s = round(math.cos(side * math.pi / 2)), round(math.sin(side * math.pi / 2))
            place = lambda u, zz, o: V((c * u + s * (deep / 2 + o), s * u - c * (deep / 2 + o), zz))
            reach = (.33, .20)[(r + side) % 2], (.20, .33)[(r + side) % 2]      # corner stones: long and short by turns
            if side % 2:
                reach = reach[0] * .85, reach[1] * .85
            inner = long - sum(reach)
            k = 2 if inner > .42 and r % 3 != 1 else 1
            cuts = [-long / 2, -long / 2 + reach[0], *[-long / 2 + reach[0] + inner * (i + 1) / k + m.vary(.03) for i in range(k - 1)], long / 2 - reach[1], long / 2]
            for i, (p, q) in enumerate(zip(cuts, cuts[1:])):
                corner0, corner1 = i == 0, i == len(cuts) - 2
                g, e = .007, .011
                u0, u1 = p + (0 if corner0 else g), q - (0 if corner1 else g)
                l0, l1 = z + g + m.vary(.003), z + hh - g + m.vary(.003)
                o = m.vary(.004)
                hue = times(tint, m.rng.uniform(.84, 1.10))
                hue = mix(hue, times(hue, m.rng.choice(((1.06, 1, .88), (.92, .98, 1.08)))), .7)
                with m.part(f"stone.{r}.{side}.{i}"):
                    # a flat face with a worn bevel; at the corners of the stack the face runs through
                    f0, f1 = u0 + (.004 if corner0 else e), u1 - (.004 if corner1 else e)
                    face = [place(f0, l0 + e, o), place(f1, l0 + e, o + m.vary(.003)), place(f1, l1 - e, o + m.vary(.003)), place(f0, l1 - e, o)]
                    edge = [place(u0, l0, -d), place(u1, l0, -d), place(u1, l1, -d), place(u0, l1, -d)]
                    win = m.window("stone", 64, l1 - l0)
                    uv = lambda pts: [win.uv((g1 - edge[0]).dot(V((c, s, 0))), g1.z - l0) for g1 in pts]
                    t = lambda g1, k2: times(hue, soot(g1.z, top) * k2)
                    m.face(face, uv(face), [t(g1, 1.0) for g1 in face], 60)
                    for x in range(4):
                        y = (x + 1) % 4
                        if (x == 1 and corner1) or (x == 3 and corner0):
                            pass
                        pts = [edge[x], edge[y], face[y], face[x]]
                        m.face(pts, uv(pts), [t(edge[x], .62), t(edge[y], .62), t(face[y], 1.0), t(face[x], 1.0)], 60)
        z += hh
    with m.part("bed"):
        m.flat([V((-a / 2 + .01, -b / 2 + .01, top + .002)), V((a / 2 - .01, -b / 2 + .01, top + .002)), V((a / 2 - .01, b / 2 - .01, top + .002)), V((-a / 2 + .01, b / 2 - .01, top + .002))], m.window("plaster", 60, .6), .16, along=(1, 0, 0))
    for i, (x, y, w, dd) in enumerate(((-.36, -.20, .13, .17), (.355, -.205, .14, .16), (.36, .20, .13, .17), (-.355, .205, .14, .16), (.0, -.215, .12, .14), (.01, .21, .13, .15))):
        with m.part(f"stub.{i}"):
            slab(m, (x - w / 2, y - dd / 2, top - .001), (x + w / 2, y + dd / 2, top + .122), "stone", 70, times(tint, .58), faces="fblr", inset=.006)
    with m.part("plate"):
        plate(m, (-.5, -.36, top + .118), (.5, .36, TALL), "stone", times(tint, .74), chamfer=.018, slope=.010, density=60)
    m.joint("*", "*")


def lead_size(tan, half, deep, back, side, apron):
    """Outer size of `lead`. The kit works out from the same formulas where the middle of the hole lies."""
    k = math.sqrt(1 + tan * tan)
    low = deep * tan + (apron * tan + .014) / k
    high = deep * tan + (max(.12, (.15 * tan + .010) / k) if back else .11)
    front = deep + (apron + .018 * tan) / k
    rear = max(deep + .006, deep + (.15 - .010 * tan) / k) if back else deep
    return [2 * (half + side), low + high, front + rear]


def lead(m, v, half, deep, back, side, apron, steps):
    """Lead around something that comes out of the roof. The hole is 2 * half wide and 2 * deep long in plan.
    It lies on the plane of the tiles (rise TANS[v] towards +Y) and stands up 9 to 14 cm on the walls."""
    calm_steel(m)
    tan = TANS[v]
    k = math.sqrt(1 + tan * tan)
    n = V((0, -tan / k, 1 / k))                             # out of the roof
    at = lambda x, s, o=0.0: V((x, s / k, s * tan / k)) + n * o         # s: way up along the slope, from the middle
    dull = lambda t: times(LEAD, t)
    d = deep * k
    lip = .032                                              # the crowns of the tiles stand up to 11 mm out of their plane

    def sheet(name, grid, edge):
        """A sheet laid on the tiles: grid[i][j] = (x, s, o); edge: which borders are turned down."""
        pts = [[at(*q) for q in row] for row in grid]
        with m.part(name):
            win = m.window(*STEEL, 1.0)
            rows, cols = len(pts), len(pts[0])
            tone = lambda i, j: dull((1.30 if i == 0 and "low" in edge else .94 + .12 * ((i * 5 + j * 3) % 4) / 3))
            for i in range(rows - 1):
                for j in range(cols - 1):
                    c = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                    m.face([pts[a][b] for a, b in c], [win.uv(pts[a][b].x + 1, i * .1 + (a - i) * .1) for a, b in c], [tone(a, b) for a, b in c], 35)
            runs = []
            if "low" in edge:
                runs.append([pts[0][j] for j in range(cols)])
            if "left" in edge:
                runs.append([pts[i][0] for i in range(rows)][::-1])
            if "right" in edge:
                runs.append([pts[i][-1] for i in range(rows)])
            for run in runs:
                for a, b in zip(run, run[1:]):
                    q = [a - n * lip, b - n * lip, b, a]
                    m.face(q, [win.uv(g * .1, 0) for g in range(4)], [dull(.55), dull(.55), dull(1.25), dull(1.25)])

    wob = lambda: m.vary(.0035)
    w = half + side
    # front: five or more panels, dressed over the tiles
    xs = [-w + 2 * w * j / 6 for j in range(7)]
    sheet("apron", [[(x, -d - apron + (.006 * (1 + math.sin(j * 2.2 + v)) if j != 3 else 0), .018) for j, x in enumerate(xs)], [(x, -d - apron * .45, .021 + wob()) for x in xs], [(x, -d + .004, .022) for x in xs]], ("low", "left", "right"))
    for s in (-1, 1):
        x0, x1 = (half - .004) * s, w * s
        cols = (x1, x0) if s < 0 else (x0, x1)
        rows = [-d, -d * .35, d * .3, d + (.10 if back else .0)]
        sheet(f"flank.{s}", [[(x, r, .022 if abs(x) < half else .020 + wob()) for x in cols] for r in rows], ("left" if s < 0 else "right",))
    if back:
        sheet("back", [[(x, d - .004, .022) for x in xs[::2]], [(x, d + .15, .010 + wob()) for x in xs[::2]]], ())
    # upstands on the walls, 6 mm in front of them
    with m.part("upstand"):
        win = m.window(*STEEL, 1.0)
        o = .006

        def up(pts, t=(.72, .72, 1.28, 1.28)):
            m.face(pts, [win.uv(p.x + p.y + 1, p.z + 1 - int(p.z + 1)) for p in pts], [dull(q) for q in t])

        zf, h = -deep * tan, .14
        up([V((-half - o, -deep - o, zf - .01)), V((half + o, -deep - o, zf - .01)), V((half + o, -deep - o, zf + h)), V((-half - o, -deep - o, zf + h))])
        for s in (-1, 1):
            x = (half + o) * s
            for i in range(steps):
                y0, y1 = -deep - (o if i == 0 else 0) + 2 * deep * i / steps, -deep + 2 * deep * (i + 1) / steps
                # stepped: every piece has a level upper edge, tucked into a joint of the brickwork
                top0 = top1 = y1 * tan + .085
                if steps == 1:
                    top0, top1 = y0 * tan + .11, y1 * tan + .11
                pts = [V((x, y0, y0 * tan - .01)), V((x, y1, y1 * tan - .01)), V((x, y1, top1)), V((x, y0, top0))]
                up(pts if s > 0 else pts[::-1], (.72, .72, 1.28, 1.28) if s > 0 else (1.28, 1.28, .72, .72))
        if back:
            zb = deep * tan
            up([V((half + o, deep + o, zb - .01)), V((-half - o, deep + o, zb - .01)), V((-half - o, deep + o, zb + .12)), V((half + o, deep + o, zb + .12))])
    m.joint("*", "*")
    m.loose.append("*")


@model("chimneyLead", "Schornsteineinfassung", "Chimney flashing", "roof", [lead_size(t, .25, .25, True, .12, .17) for t in TANS], axis="y", variants=8, tris=(60, 260))
def chimney_lead(m, v):
    """Lead flashing of a chimney with a hole of 50 x 50 cm in plan; the kit scales it to the real stack. Stepped
    at the sides: every step is let into a joint of the brickwork."""
    m.ground = False
    m.shade = 0
    lead(m, v, .25, .25, True, .12, .17, 4)


@model("dormerLead", "Gaubeneinfassung", "Dormer flashing", "roof", [lead_size(t, .60, .50, False, .09, .17) for t in TANS], axis="y", variants=8, tris=(40, 260))
def dormer_lead(m, v):
    """Lead at the foot of a dormer 1.2 m wide: an apron in front, a strip along both cheeks."""
    m.ground = False
    m.shade = 0
    lead(m, v, .60, .50, False, .09, .17, 1)


# ---- gutter and downpipe -------------------------------------------------------------------------

def bend(path, r, n, flat=1.0):
    """Rings around a path in the plane X = 0, for pipes. path: [(y, z)]."""
    pts = [V((0, y, z)) for y, z in path]
    rings = []
    for i, p in enumerate(pts):
        a = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        a.normalize()
        u = V((1, 0, 0))
        w = a.cross(u)
        q = r[i] if isinstance(r, (list, tuple)) else r
        rings.append([p + u * math.cos(j / n * TAU) * q + w * math.sin(j / n * TAU) * q for j in range(n)])
    return rings


@model("gutter", "Dachrinne", "Gutter", "metal", [1.6, .101, .15], axis="x", variants=3, tris=(60, 360))
def gutter(m, v):
    """Half-round zinc gutter, 13 cm wide, bead along the front edge, back edge 1 cm higher so that it overflows to
    the front; above it the eaves sheet that runs up under the tiles and closes the gap. Soldered lap at the left end. A ladder has leaned against it here and there: dents of 4 to 8 mm."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    R, n, zc = .065, 9, .078
    dents = ((), ((.18, .007, .16),), ((-.35, .004, .22), (.52, .0055, .13)))[v]
    xs = sorted({-.8, -.765, .8, *([-.2] if not dents else [x + d for x, _, w in dents for d in (-w, 0, w)])})
    sweep = [math.radians(a) for a in (176, 200, 225, 250, 275, 300, 325, 350, 366)]
    rings_out, rings_in = [], []
    for x in xs:
        push = sum(d * max(0, 1 - abs(x - q) / w) for q, d, w in dents)
        grow = .0025 if x < -.76 else 0
        out, inn = [], []
        for i, a in enumerate(sweep):
            # a counts from the front edge (-Y side) below around to the back
            y, z = math.cos(a), math.sin(a)
            front = clamp(-y * .9 + .1) * push
            out.append(V((x, y * (R + grow) + front, zc + z * (R + grow) + front * .4)))
            inn.append(V((x, y * (R - .004) + front, zc + z * (R - .004) + front * .4)))
        out.append(V((x, .068, .1115)))
        inn.append(V((x, .064, .1115)))
        rings_out.append(out)
        rings_in.append(inn)
    tone = lambda p, i: times(ZINC, (.92 + .10 * math.sin(p.x * 7 + v * 2 + i) * .6) * (1.06 if i < 3 else .86 if i in (3, 4, 5) else .92) * (.80 if abs(p.x + .765) < .004 else 1))
    with m.part("shell"):
        win = m.window(*STEEL, .30)
        arc = lambda i: i * .027
        for a in range(len(xs) - 1):
            for i in range(n):
                c = [(a + 1, i), (a, i), (a, i + 1), (a + 1, i + 1)]
                pts = [rings_out[q][j] for q, j in c]
                m.face(pts, [win.uv(p.x + .8, arc(j)) for p, (q, j) in zip(pts, c)], [tone(p, j) for p, (q, j) in zip(pts, c)], 60)
                c = [(a, i), (a + 1, i), (a + 1, i + 1), (a, i + 1)]
                pts = [rings_in[q][j] for q, j in c]
                m.face(pts, [win.uv(p.x + .8, arc(j)) for p, (q, j) in zip(pts, c)], [times(ZINC, (.72, .55, .40, .32, .30, .34, .42, .5, .6, .5)[j]) for q, j in c], 60)
    with m.part("bead"):
        win = m.window(*STEEL, .06)
        rr = .0095
        for a in range(len(xs) - 1):
            p, q = rings_out[a][0] + V((0, -.001, .006)), rings_out[a + 1][0] + V((0, -.001, .006))
            ang = [math.radians(x) for x in (-60, -130, -200, -270, -345)]
            for i, (s, t) in enumerate(zip(ang, ang[1:])):
                f = lambda c, h: c + V((0, math.cos(h) * rr, math.sin(h) * rr))
                pts = [f(q, s), f(p, s), f(p, t), f(q, t)]
                m.face(pts, [win.uv(g.x + .8, .01 * i) for g in pts], times(ZINC, (.80, 1.0, 1.22, 1.15)[i]), 60)
    m.joint("*", "*")
    m.loose.append("*")


@model("gutterEnd", "Rinnenboden", "Gutter end", "metal", [.014, .08, .14], axis="y", tris=(10, 60))
def gutter_end(m, v):
    """The closed end of the gutter, soldered on, with a turned edge."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    ring = [(math.cos(math.radians(a)) * .070, .081 + math.sin(math.radians(a)) * .070) for a in (173, 200, 230, 260, 280, 310, 340, 368)]
    with m.part("end"):
        prism(m, ring, lambda a, b, t: V((t, a, b)), -.007, .007, *STEEL, tone=lambda p: times(ZINC, .9 + 1.2 * (p.z - .05)), along=(0, 1, 0))


@model("gutterBracket", "Rinneneisen", "Gutter bracket", "metal", [.028, .105, .162], axis="y", tris=(40, 140))
def gutter_bracket(m, v):
    """Flat iron 28 x 5 mm bent around the gutter, its back screwed to the end of a rafter. Zinc plated, dull."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    zc, R = .078, .0665
    line = [(.078, .112), (.078, zc + .01)] + [(math.cos(math.radians(a)) * R, zc + math.sin(math.radians(a)) * R) for a in (345, 320, 290, 260, 230, 205, 182)] + [(-.078, zc + .004), (-.080, zc + .016)]
    with m.part("iron"):
        t = .0045
        pts = [V((0, y, z)) for y, z in line]
        rings = []
        for i, p in enumerate(pts):
            a = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            w = V((1, 0, 0)).cross(a)
            rings.append([p + V((-.014, 0, 0)), p + V((.014, 0, 0)), p + V((.014, 0, 0)) - w * t, p + V((-.014, 0, 0)) - w * t])
        m.loft(rings, *STEEL, tone=lambda i, j: times(ZINC, .62 if j < 2 else .74), free=True)
        fan(m, rings[0][::-1], *STEEL, lambda p: times(ZINC, .7))
        fan(m, rings[-1], *STEEL, lambda p: times(ZINC, .8))
    for z in (.098,):
        with m.part(f"screw.{z}"):
            spike(m, (0, .0725, z), (0, -1, 0), .006)
    m.joint("*", "*")


@model("swanNeck", "Schwanenhals", "Downpipe offset", "metal", [.13, .46, .46], axis="y", tris=(120, 400))
def swan_neck(m, v):
    """From the gutter (front, above) back to the wall (below): outlet funnel, two elbows with a soldered seam on
    each, 9 cm pipe. The kit stretches it to the real distance."""
    m.ground = False
    m.shade, m.reach = .25, .1
    calm_steel(m)
    n, r = 9, .044
    path = [(-.165, .46), (-.165, .405), (-.165, .40), (-.165, .345), (-.150, .305), (-.120, .275), (.115, .125), (.150, .098), (.165, .060), (.165, .0)]
    size = [.064, .060, .047, r, r, r, r, r, r, r]
    path = [(y, z) for y, z in path][::-1]
    size = size[::-1]
    with m.part("pipe"):
        rings = bend(path, size, n)
        k = [.95, .92, .82, 1.0, .96, .82, .98, 1.0, 1.06, .7]
        m.loft(rings, *STEEL, tone=lambda i, j: times(ZINC, k[i]), smooth=50)
        for ring in (rings[0][::-1], rings[-1]):
            fan(m, ring, *STEEL, lambda p: .12)
    for i, (y, z, ty, tz) in enumerate(((-.158, .325, .3, -1), (.158, .078, .3, -1))):        # raised seams at the elbows
        with m.part(f"seam.{i}"):
            a = V((0, ty, tz)).normalized()
            w = a.cross(V((1, 0, 0)))
            ring = lambda o, q: [V((0, y, z)) + a * o + V((1, 0, 0)) * math.cos(j / n * TAU) * q - w * math.sin(j / n * TAU) * q for j in range(n)]
            m.loft([ring(.010, r - .002), ring(.007, r + .005), ring(-.007, r + .005), ring(-.010, r - .002)], *STEEL, tone=lambda i, j: times(ZINC, 1.14 if i in (1, 2) else .8), smooth=40)
    m.joint("*", "*")


@model("downpipe", "Fallrohr", "Downpipe", "metal", [.10, 1.5, .10], axis="y", variants=2, tris=(60, 220))
def downpipe(m, v):
    """Zinc downpipe, 9 cm, with a folded seam down the back and the socket of the next length at the top. Variant 1
    has been hit by something a metre above its foot."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    n, r = 10, .045
    zs = [0, .5, 1.0, 1.395, 1.40, 1.49, 1.50] if v == 0 else [0, .34, .50, .66, 1.395, 1.40, 1.49, 1.50]
    rings = []
    for z in zs:
        q = r + (.0045 if 1.40 <= z <= 1.49 else .002 if z == 1.5 else 0)
        ring = []
        for j in range(n):
            a = j / n * TAU
            p = V((math.cos(a) * q, math.sin(a) * q, z))
            if v == 1 and z == .50 and j in (6, 7, 8):       # dent in front and to the right
                p -= V((math.cos(a), math.sin(a), 0)) * (.006, .013, .007)[j - 6]
            ring.append(p)
        rings.append(ring)
    with m.part("pipe"):
        m.loft(rings, *STEEL, tone=lambda i, j: times(ZINC, (1.12 if zs[i] >= 1.40 else .97 + .04 * math.sin(i * 2 + j)) * (.80 if zs[i] in (1.395, 1.50) else 1)), smooth=50)
        fan(m, rings[0][::-1], *STEEL, lambda p: .12)
        fan(m, rings[-1], *STEEL, lambda p: .12)


@model("pipeClip", "Rohrschelle", "Pipe clip", "metal", [.13, .032, .18], axis="y", tris=(40, 160))
def pipe_clip(m, v):
    """Hinged ring that holds the downpipe 3 cm off the wall, on a pin that is driven into it."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    n, r, y0 = 10, .0485, -.038
    with m.part("ring"):
        ring = lambda q, z: [V((math.cos(j / n * TAU) * q, y0 + math.sin(j / n * TAU) * q, z)) for j in range(n)]
        m.loft([ring(r - .004, 0), ring(r + .003, .001), ring(r + .003, .031), ring(r - .004, .032)], *STEEL, tone=lambda i, j: times(ZINC, .72), smooth=40)
    for s in (-1, 1):
        with m.part(f"ear.{s}"):
            slab(m, (s * .056 - .010, y0 - .006, .004), (s * .056 + .010, y0 + .006, .028), *STEEL, times(ZINC, .66))
    with m.part("pin"):
        slab(m, (-.008, y0 + r - .002, .008), (.008, .09, .024), *STEEL, times(ZINC, .5), faces="lrtd")
    m.joint("*", "*")


@model("pipeShoe", "Fallrohrbogen", "Downpipe shoe", "metal", [.10, .22, .20], axis="y", tris=(60, 200))
def pipe_shoe(m, v):
    """The last elbow: throws the water away from the wall, a hand above the ground."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    path = [(.055, .22), (.055, .135), (.045, .095), (.015, .062), (-.085, .020)][::-1]
    rings = bend(path, [.049, .046, .046, .046, .046], 10)
    low = min(p.z for p in rings[0])
    with m.part("pipe"):
        m.loft(rings, *STEEL, tone=lambda i, j: times(ZINC, (1.08, .92, .96, .9, 1.0)[i]), smooth=50)
        inner = [p + (V((0, -.085, .020)) - p) * .10 + V((0, .004, .0015)) for p in rings[0]]
        for j in range(10):
            q = (j + 1) % 10
            pts = [inner[j], inner[q], rings[0][q], rings[0][j]]
            m.face(pts, m_uv(m, pts), [.1, .1, .4, .4])
        fan(m, [p + V((0, .02, .008)) for p in inner][::-1], *STEEL, lambda p: .05)
        fan(m, rings[-1], *STEEL, lambda p: .12)
    m.joint("*", "*")
    m.loose.append("*")


def m_uv(m, pts):
    w = m.window(*STEEL, .1)
    return [w.uv(p.x + .1, p.z) for p in pts]


# ---- openings in the roof ------------------------------------------------------------------------

@model("roofWindow", "Dachluke", "Roof window", "roof", [.72, .10, .96], tris=(80, 500))
def roof_window(m, v):
    """Small iron skylight of a loft, as made from about 1880: zinc apron, frame with one glazing bar, a lifting bar.
    Lies on the tiles: Y of the kit points out of the roof, the lower edge is to the front (-Y here)."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    dark = (.20, .22, .235)
    with m.part("apron"):                                       # sheet dressed over the tiles, turned down at the edge
        xs, ys = (-.36, -.25, .25, .36), (-.48, -.33, .33, .48)
        z = lambda i, j: .030 + (.006 if 0 < i < 3 and 0 < j < 3 else 0) + .002 * ((i * 3 + j * 5) % 3)
        win = m.window(*STEEL, .96)
        P = [[V((x, y, z(i, j))) for j, x in enumerate(xs)] for i, y in enumerate(ys)]
        for i in range(3):
            for j in range(3):
                if i == j == 1:
                    continue
                pts = [P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]]
                m.face(pts, [win.uv(p.x + .4, (p.y + .48) * .5) for p in pts], times(ZINC, .58 + .04 * ((i + 2 * j) % 3)), 30)
        rim = [P[0][j] for j in range(4)] + [P[i][3] for i in (1, 2, 3)] + [P[3][j] for j in (2, 1, 0)] + [P[i][0] for i in (2, 1)]
        for a, b in zip(rim, rim[1:] + rim[:1]):
            pts = [V((a.x, a.y, 0)), V((b.x, b.y, 0)), b, a]
            m.face(pts, [win.uv(p.x + p.y + .9, p.z) for p in pts], [times(ZINC, q) for q in (.35, .35, .8, .8)])
    with m.part("curb"):
        ring = lambda w, h, z: [V((-w, -h, z)), V((w, -h, z)), V((w, h, z)), V((-w, h, z))]
        m.loft([ring(.262, .342, .028), ring(.256, .336, .070)], *STEEL, grain="around", tone=lambda i, j: times(ZINC, (.66, .9)[i]))
    with m.part("frame"):                                       # the leaf, 1 cm wider than the curb
        outer = [ring(.275, .358, .066), ring(.275, .358, .088), ring(.270, .353, .092), ring(.236, .318, .092), ring(.232, .314, .080)]
        m.loft(outer, *STEEL, grain="around", tone=lambda i, j: times(dark, (.5, .95, 1.25, 1.1, .6)[i]))
    with m.part("bar"):
        slab(m, (-.010, -.318, .079), (.010, .318, .091), *STEEL, times(dark, 1.1), faces="lrt")
    for s in (-1, 1):
        with m.part(f"glass.{s}"):
            x0, x1 = (.008, .234) if s > 0 else (-.234, -.008)
            lo, hi = ((.30, .38, .45), (.62, .74, .86)) if s > 0 else ((.25, .32, .39), (.52, .64, .76))
            pts = [V((x0, -.316, .082)), V((x1, -.316, .082)), V((x1, .316, .082)), V((x0, .316, .082))]
            w = m.window("plaster", 60, .24)
            m.face(pts, [w.uv(p.y + .4, p.x - x0) for p in pts], [times(lo, .5), times(lo, .55), times(hi, .62), times(hi, .55)])
    with m.part("handle"):
        slab(m, (-.05, -.385, .070), (.05, -.352, .080), *STEEL, times(dark, .8))
    for s in (-1, 1):
        with m.part(f"hinge.{s}"):
            slab(m, (s * .17 - .03, .345, .070), (s * .17 + .03, .368, .100), *STEEL, times(dark, .9))
    m.joint("*", "*")
    m.loose.append("*")


@model("dormer", "Gaube", "Dormer", "roof", [1.2, 1.67, 1.3], variants=2, tris=(150, 1500))
def dormer(m, v):
    """Front and cheeks of a dormer 1.2 m wide without its roof; the rest is inside the main roof. Posts and lintel of
    planed wood, two sashes with one bar, a sill with a drip, cheeks boarded level. 0 oiled brown, 1 painted long ago."""
    m.ground = False
    m.reach, m.shade = .09, .8
    wood = ((.355, .345, .39), (.47, .52, .66))[v]
    f = -.65
    frame = ((.70, .70, .655), (.66, .655, .60))[v]

    def tone(p):
        return times(wood, .78 + .22 * clamp(p.z / .35))

    for s in (-1, 1):
        with m.part(f"post.{s}"):
            o = [(s * .60, f), (s * .47, f), (s * .47, f + .12), (s * .60, f + .12)]
            prism(m, o[::-1] if s > 0 else o, lambda a, b, t: V((a, b, t)), 0, 1.15, "fresh", 84, tone)
        for k in range(8):                                      # cheek: eight boards, each lapping over the one below
            with m.part(f"cheek.{s}.{k}"):
                z0, z1 = k * .1445 - .004, k * .1445 + .142
                x = s * .588
                lo, hi = x + s * .004, x - s * .012
                pts = [V((lo, f + .118, max(0, z0))), V((lo, .65, max(0, z0))), V((hi, .65, min(1.15, z1 + .012))), V((hi, f + .118, min(1.15, z1 + .012)))]
                under = [V((lo, f + .118, max(0, z0))), V((hi, f + .118, max(0, z0))), V((hi, .65, max(0, z0))), V((lo, .65, max(0, z0)))]
                if s < 0:
                    pts, under = pts[::-1], under[::-1]
                t = times(wood, (.90, 1.0, .84, .95, 1.03, .88, .97, .92)[(k + 3 * (s > 0)) % 8])
                m.flat(pts, m.window("fresh", 80, .16), [times(t, .80) if p.z < z0 + .02 else t for p in pts], along=(0, 1, 0))
                m.flat(under, m.window("fresh", 80, .05), .2, along=(0, 1, 0))
    with m.part("breast"):                                      # below the window
        slab(m, (-.47, f + .012, 0), (.47, f + .05, .17), "fresh", 80, lambda p: times(wood, .70 if p.z < .05 else .9), faces="ft")
    with m.part("sill"):
        prism(m, [(f - .055, .165), (f - .045, .160), (f - .040, .168), (f + .08, .168), (f + .08, .205), (f - .05, .190)], lambda a, b, t: V((t, a, b)), -.50, .50, "fresh", 90, lambda p: times(wood, .92))
    with m.part("lintel"):
        slab(m, (-.47, f + .004, 1.0), (.47, f + .12, 1.15), "fresh", 84, lambda p: times(wood, .96), faces="fd")
    # gable above the lintel: upright boards, cut along the rafters (slope .95, the same number stands in the kit)
    edge = lambda x: 1.15 + max(0, .575 - abs(x)) * .95 - .02
    cuts = (-.56, -.39, -.205, .0, .19, .385, .56)
    for k, (x0, x1) in enumerate(zip(cuts, cuts[1:])):
        with m.part(f"gable.{k}"):
            a, b, y = x0 + .003, x1 - .003, f + .010 + (k % 2) * .005
            t = times(wood, (.94, 1.05, .88, 1.0, .92, 1.04)[k])
            foot = 1.125
            pts = [V((a, y, foot)), V((b, y, foot)), V((b, y, edge(b))), V((a, y, edge(a)))]
            m.flat(pts, m.window("fresh", 80, .2), [times(t, .78 if p.z < 1.13 else 1) for p in pts], along=(0, 0, 1))
            m.flat([V((a, y + .03, foot)), V((b, y + .03, foot)), V((b, y, foot)), V((a, y, foot))], m.window("fresh", 80, .05), .25, along=(1, 0, 0))
    with m.part("dark"):
        m.flat([V((-.47, f + .10, .2)), V((.47, f + .10, .2)), V((.47, f + .10, 1.0)), V((-.47, f + .10, 1.0))], m.window("dark", 64, .8), .25, along=(1, 0, 0))
    # the sashes: outer frame, middle, one bar each
    y = f + .050
    paint = lambda p: times(frame, .80 + .20 * clamp((p.z - .2) / .2))
    for k, (x0, x1, z0, z1) in enumerate(((-.47, -.415, .2, 1.0), (.415, .47, .2, 1.0), (-.038, .038, .2, 1.0), (-.415, -.038, .2, .262), (.038, .415, .2, .262), (-.415, -.038, .945, 1.0), (.038, .415, .945, 1.0))):
        with m.part(f"sash.{k}"):
            slab(m, (x0, y, z0), (x1, y + .03, z1), "paint", 90, paint, faces="flrtd")
    for s in (-1, 1):
        with m.part(f"bar.{s}"):
            slab(m, (min(s * .038, s * .415), y + .004, .625), (max(s * .038, s * .415), y + .03, .650), "paint", 90, paint, faces="ftd")
    for s in (-1, 1):
        for k, (z0, z1) in enumerate(((.262, .625), (.650, .945))):
            with m.part(f"glass.{s}.{k}"):
                x0, x1 = min(s * .038, s * .415), max(s * .038, s * .415)
                pts = [V((x0, y + .016, z0)), V((x1, y + .016, z0)), V((x1, y + .016, z1)), V((x0, y + .016, z1))]
                w = m.window("plaster", 60, .4)
                g = (.9, 1.1)[(k + (s > 0)) % 2]
                lo, hi = ((.060, .075, .09), (.15, .19, .23)) if k == 0 else ((.13, .165, .20), (.30, .38, .46))
                m.face(pts, [w.uv(p.x + 1, p.z - z0) for p in pts], [times(lo, g), times(lo, g), times(hi, g), times(hi, g)])
    m.joint("*", "*")
    m.loose.append("*")


@model("wallLead", "Wandanschluss", "Wall flashing", "roof", [1.0, .17, .17], axis="x", variants=2, tris=(20, 120))
def wall_lead(m, v):
    """Lead strip where a low roof meets a wall: 9 cm up the wall, held by a small mortar fillet, 15 cm down over the
    tiles, its edge dressed by hand."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    xs = [-.5, -.31, -.12, .10, .29, .5]
    lines = []
    for i, x in enumerate(xs):
        w = (0, .006, -.005, .004, -.006, 0)[i] * (1, -1)[v]
        lines.append([V((x, y, z)) for y, z in ((-.085 - w, .0), (-.085 - w, .020), (-.01, .066 + w * .5), (.060, .092), (.070, .100), (.070, .155))])
    with m.part("strip"):
        win = m.window(*STEEL, .30)
        arc = (0, .02, .11, .18, .20, .27)
        for a in range(5):
            for i in range(5):
                c = [(a, i), (a + 1, i), (a + 1, i + 1), (a, i + 1)]
                pts = [lines[p][q] for p, q in c]
                m.face(pts, [win.uv(p.x + .5, arc[q]) for p, (_, q) in zip(pts, c)], [times(LEAD, (.5, 1.30, 1.0, .92, .74, 1.15)[q] * (1 + .05 * math.sin(p * 3 + v))) for p, q in c], 35)
    with m.part("mortar"):
        prism(m, [(.052, .150), (.085, .150), (.085, .170), (.075, .170)], lambda a, b, t: V((t, a, b)), -.5, .5, "plaster", 60, over((.38, .35, .30), PLASTER), ends=(False, False))
    m.joint("*", "*")
    m.loose.append("*")


@model("pipeVent", "Dachentlüfter", "Vent pipe", "roof", [.17, .62, .17], axis="y", tris=(60, 260))
def roof_vent(m, v):
    """Vent of a drain, 10 cm zinc pipe with a small hat on three straps. The lowest 10 cm are inside the roof."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    n = 9
    ring = lambda q, z: [V((math.cos(j / n * TAU) * q, math.sin(j / n * TAU) * q, z)) for j in range(n)]
    with m.part("pipe"):
        k = (.6, .95, 1.0, .8, 1.1, 1.0, .5)
        m.loft([ring(.050, 0), ring(.050, .25), ring(.050, .30), ring(.055, .302), ring(.055, .335), ring(.050, .337), ring(.050, .54)], *STEEL, tone=lambda i, j: times(ZINC, k[i]), smooth=50)
        fan(m, ring(.050, .54), *STEEL, lambda p: .06)
        fan(m, ring(.050, 0)[::-1], *STEEL, lambda p: .1)
    for i in range(3):
        a = i / 3 * TAU + .4
        with m.part(f"strap.{i}"):
            x, y = math.cos(a) * .052, math.sin(a) * .052
            slab(m, (x - .005, y - .005, .50), (x + .005, y + .005, .59), *STEEL, times(ZINC, .7), faces="fblr")
    with m.part("hat"):
        top = V((0, 0, .62))
        a, b = ring(.084, .572), ring(.085, .580)
        m.loft([a, b], *STEEL, tone=times(ZINC, .9))
        win = m.window(*STEEL, .17)
        for j in range(n):
            q = (j + 1) % n
            m.face([b[j], b[q], top], [win.uv(p.x + .09, p.y + .09) for p in (b[j], b[q], top)], times(ZINC, 1.1), 40)
        fan(m, a[::-1], *STEEL, lambda p: .15)
    m.joint("*", "*")


@model("ventCollar", "Bleikragen", "Lead collar", "roof", [.30, .06, .34], tris=(20, 160))
def vent_collar(m, v):
    """Lead sheet with a short upstand around a pipe; lies on the tiles, its upper edge runs under the next course."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    xs, ys = (-.15, -.06, .06, .15), (-.17, -.06, .06, .17)
    with m.part("sheet"):
        z = lambda i, j: .020 + (.004 if 0 < i < 3 and 0 < j < 3 else 0) + .0035 * ((i * 3 + j * 5) % 3) * (i < 2)
        win = m.window(*STEEL, .34)
        P = [[V((x + (.006 if i == 0 and j == 1 else 0), y, z(i, j))) for j, x in enumerate(xs)] for i, y in enumerate(ys)]
        for i in range(3):
            for j in range(3):
                pts = [P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]]
                m.face(pts, [win.uv(p.x + .2, p.y + .17) for p in pts], times(LEAD, .95 + .08 * ((i + 2 * j) % 3)), 30)
        rim = [P[0][j] for j in range(4)] + [P[i][3] for i in (1, 2, 3)] + [P[3][j] for j in (2, 1, 0)] + [P[i][0] for i in (2, 1)]
        for a, b in zip(rim, rim[1:] + rim[:1]):
            pts = [V((a.x, a.y, 0)), V((b.x, b.y, 0)), b, a]
            m.face(pts, [win.uv(p.x + p.y + .4, p.z) for p in pts], [times(LEAD, q) for q in (.5, .5, 1.25, 1.25)])
    with m.part("cone"):
        n = 9
        ring = lambda q, e, zz: [V((math.cos(j / n * TAU) * q, math.sin(j / n * TAU) * q * e, zz)) for j in range(n)]
        m.loft([ring(.082, 1.25, .020), ring(.060, 1.3, .055), ring(.056, 1.3, .060)], *STEEL, tone=lambda i, j: times(LEAD, (.8, 1.0, 1.25)[i]), smooth=50)
    m.joint("*", "*")
    m.loose.append("*")


@model("valleyLead", "Kehlblech", "Valley lead", "roof", [.24, .02, 1.2], axis="z", tris=(10, 80))
def valley_lead(m, v):
    """Lead in the valley between the roof of a dormer and the main roof, 24 cm wide; the tiles of the dormer cover one half."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    ys = (-.6, -.32, -.02, .30, .6)
    with m.part("sheet"):
        win = m.window(*STEEL, .24)
        P = [[V((x + m.vary(.004), y, z + (m.vary(.002) if x else 0))) for x, z in ((-.12, .019), (-.03, .015), (.0, .009), (.03, .015), (.12, .019))] for y in ys]
        for i in range(4):
            for j in range(4):
                pts = [P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]]
                m.face(pts, [win.uv(p.y + .6, p.x + .12) for p in pts], [times(LEAD, (1.2, .95, .7, .95, 1.2)[q]) for q in (j, j + 1, j + 1, j)], 40)
            for j, w in ((0, -1), (4, 1)):
                a, b = P[i][j], P[i + 1][j]
                pts = [V((a.x, a.y, 0)), V((b.x, b.y, 0)), b, a]
                m.face(pts if w > 0 else pts[::-1], [win.uv(p.y + .6, p.z) for p in pts], times(LEAD, .6))
    m.loose.append("*")

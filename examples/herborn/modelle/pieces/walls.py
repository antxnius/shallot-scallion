# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""What makes a wall a house wall: corner stones, surrounds, plinth, threshold, and the traces of weather.

Four kinds of things live here:
- Dressed stones that are bonded into the wall. They stand 11 mm proud of the plaster, their edges are sharp
  (3 to 5 mm), and about one in five has lost a corner. The joint between two of them is closed by `mortarPost`,
  3 mm behind the face. Where plaster meets stone, a `stoneLip` lies over the edge: the plasterer drew it up to
  the stone by hand, so the line wanders.
- Plaster panels in their true size with a fine picture (480 pixels per metre), folded back and forth on the
  calmest piece of the strip. They know where they sit: at the foot, under the eaves, at a corner.
- `wallStone`: a piece of a rubble course with one to three stones that never leave their place.
- Thin skins for a single place (runs below a sill, cracks, mended patches, damp, plaster that has come off).
  Their rim dips into the wall, and there they have the colour of a plain panel: no border can be seen.

Walls are seen from one side only. Backs and hidden ends are left out."""

import math

import bmesh

from pieces.masonry import Clouds, box, cut, mix, skin, tidy, times
from toolkit.craft import nail, pole
from toolkit.finish import model
from toolkit.model import V, rgb

# One quarry, three beds: neighbours differ a little in brightness, hardly in hue.
# Dressed stones use the strip `concrete`: fine and calm like sandstone; `stone` is for what is only hewn.
BEDS = ((1.0, .955, .885), (.915, .885, .835), (.975, .915, .835), (.945, .93, .895))
FINE = ((.98, .895, .765), (.885, .82, .715), (.945, .855, .715), (.93, .88, .785))
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
L, F, B = (-1, 0, 0), (0, -1, 0), (0, 1, 0)


# ---- dressed stone -------------------------------------------------------------------------------

def free(m):
    """Loose single faces are fine in this model: its back is open."""
    m.ground = False
    m.joint("*", "*")
    m.loose.append("*")


def ashlar(m, size, v, chips=(), edges=(), arris=(.003, .005), bed=None, dull=1.0, density=100, pick=0, strip="concrete", drop=(B,), flat=.012):
    """A dressed block around the origin. size: (x, depth, height).
    edges  the arrises that can be seen, as directions; only these are broken
    chips  lost corners: (direction, depth)
    drop   directions of the sides that nobody sees: they are left out
    flat   how far a face may lean: every stone catches the light a little differently
    bed    colour of the stone"""
    size = V(size)
    bm = box(size)
    for e in edges:
        cut(bm, V(e) + V([m.vary(.015) if c == 0 else m.vary(.10) for c in e]), m.rng.uniform(*arris))
    for c, deep in chips:
        cut(bm, V(c), deep)
    tidy(bm, .0015, .02)
    bed = bed or FINE[v % 4]
    gone = [f for f in bm.faces if any(f.normal.dot(V(d)) > .99 for d in drop)]
    bmesh.ops.delete(bm, geom=gone, context="FACES_ONLY")
    bm.normal_update()
    hz = size.z / 2

    def tone(p, n):
        t = bed
        if abs(n.z) > .3 and abs(n.z) < .93:    # upper and lower arris: dust and dirt in the bed joint
            t = times(t, (.80, .775, .73) if n.z < 0 else (.94, .93, .90))
        elif abs(n.z) >= .93:
            t = times(t, .62)
        elif max(abs(n.x), abs(n.y)) < .97:
            t = times(t, (1.02, 1.01, .99))     # upright arris: hands, shoulders and rain
        else:
            t = times(t, .985 if p.z > 0 else .95)
        return times(t, dull)

    start = len(m.faces)
    skin(m, bm, size, tone, strip, density=density, tall=1.1, smooth=0, even=.7, aim=.97, pick=pick + v)
    lean = [V((m.vary(flat), m.vary(flat), m.vary(flat))) for _ in range(6)]
    for f in m.faces[start:]:
        n = (f.points[1] - f.points[0]).cross(f.points[2] - f.points[0]).normalized()
        k = max(range(3), key=lambda i: abs(n[i]))
        if abs(n[k]) > .99:
            f.normals = [(n + lean[2 * k + (n[k] > 0)]).normalized()] * len(f.points)


@model("quoin", "Eckquader", "Corner stone", "stone", [.5, .26, .28], variants=10, tris=(16, 90))
def quoin(m, v):
    """Corner stone: long on one face of the house, its end on the other. Laid in turn, every course ties both
    walls together. 0 to 4: the corner of the house is on the left; 5 to 9: on the right."""
    free(m)
    m.shade = 0
    k, q = 1 if v < 5 else -1, v % 5
    chips = (((-k, -1, 1.2), .030), ((-k, -.9, -1.1), .012), None, ((-k, -1, .15), .007), None)[q]
    ashlar(m, (.5, .28, .26), v, edges=[(-k, -1, 0), (0, -1, 1), (0, -1, -1), (-k, 0, 1), (-k, 0, -1)], chips=[chips] if chips else [], bed=FINE[(0, 2, 1, 3, 2)[q]], pick=(0, 3)[k < 0])


@model("jambStone", "Gewändestein", "Jamb stone", "stone", [.24, .25, .16], variants=6, tris=(14, 90))
def jamb_stone(m, v):
    """Stone beside an opening. Its right side is the reveal, the left one ends in the plaster."""
    free(m)
    m.shade = 0
    chips = (((1, -1, 1.2), .022), None, ((1, -1, .1), .006), None, None, ((1, -.9, -1.2), .013))[v]
    ashlar(m, (.24, .16, .25), v, edges=[(1, -1, 0), (0, -1, 1), (0, -1, -1), (1, 0, 1), (1, 0, -1)], chips=[chips] if chips else [], bed=FINE[(1, 0, 3, 2, 0, 1)[v]], pick=2)


@model("lintelStone", "Sturz", "Lintel", "stone", [1.45, .24, .16], variants=3, tris=(14, 90))
def lintel_stone(m, v):
    """Lies with at least 20 cm on both jambs. Plaster hides the upper edge and the ends; the lower edge is the
    cleanest arris of the house."""
    free(m)
    m.shade = 0
    chips = (((1, -1, -1.6), .016), None, ((-.2, -1, -1.4), .006))[v]
    ashlar(m, (1.45, .16, .24), v, edges=[(0, -1, -1), (1, -1, 0), (-1, -1, 0), (0, -1, 1)], chips=[chips] if chips else [], bed=FINE[(0, 1, 2)[v]], density=88, pick=5)


@model("sillStone", "Sohlbank", "Window sill", "stone", [1.5, .11, .38], variants=3, tris=(40, 240))
def sill_stone(m, v):
    """Sloping top, a nose that stands out 45 mm, and a groove below it: there the water has to drop off.
    The ends show the same section. Nothing behind and below the window."""
    free(m)
    m.shade, m.reach = .7, .12
    w, h = 1.5, .11
    # section, seen from the left end: (y, z); front at y = -.19
    low, nose = -.190, .030
    section = [(.19, h - .002), (-.01, h), (low + .006, h - .022), (low, h - .029), (low + .002, .005), (low + .007, 0), (-.168, 0), (-.164, .010), (-.154, .010), (-.148, 0), (.0, .002)]
    places = [-w / 2, -w * .28, w * .04, w * .30, w / 2]
    bm = bmesh.new()
    rings = []
    for i, x in enumerate(places):
        hollow = (0, .003, .005, .002, 0)[i] + (m.rng.random() * .002 if 0 < i < 4 else 0)
        ring = []
        for j, (y, z) in enumerate(section):
            if j == 2:                          # the arris where elbows and pots have been
                z, y = z - hollow, y + hollow * .8
            if j == 3:
                z -= hollow * .6
            ring.append(bm.verts.new((x, y, z - h / 2)))
        rings.append(ring)
    n = len(section)
    for a, b in zip(rings, rings[1:]):
        for j in range(n - 1):
            bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    for ring, turn in ((rings[0], 1), (rings[-1], -1)):
        bm.faces.new([ring[j] for j in (0, 1, 2, 3, 4, 5, 10)][::-turn])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], ngon_method="BEAUTY")
    bm.normal_update()
    if sum(f.normal.z for f in bm.faces if f.calc_center_median().y > -.1 and f.calc_center_median().z > 0) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.normal_update()
    bed = FINE[(1, 0, 3)[v]]

    def tone(p, n_):
        if n_.z > .5:                           # washed by rain in front, grey dust by the window
            return times(bed, mix((.86, .85, .82), (1.0, 1.0, .99), (-p.y) / .15))
        if n_.z < -.5:
            return times(bed, (.55, .53, .49))
        return times(bed, mix((.80, .78, .73), (.99, .98, .97), (p.z + h / 2) / .07))

    skin(m, bm, V((w, .38, h)), tone, "concrete", density=88, smooth=35, even=.7, aim=.97, pick=v + 1)


@model("plinthStone", "Sockelstein", "Plinth stone", "stone", [.7, .36, .20], variants=8, tris=(12, 90))
def plinth_stone(m, v):
    """The lowest course stands 35 mm in front of the plaster. 0 to 4: its top edge slopes, so that the rain that
    runs down the wall drips off instead of creeping behind it. 5 to 7: stones below such a course, where the
    plinth is higher than one stone: no slope. Hewn more roughly than the corner stones."""
    free(m)
    m.shade = 0
    w, d, h = .7, .20, .36
    bm = box(V((w, d, h)))
    for e in [(0, -1, -1), (-1, -1, 0), (1, -1, 0)] + ([(0, -1, 1)] if v > 4 else []):
        cut(bm, V(e) + V([m.vary(.02) if c == 0 else m.vary(.12) for c in e]), m.rng.uniform(.004, .008))
    if v < 5:
        cut(bm, V((m.vary(.012), -.72, .70)), .030)
    chip = (((1, -1, -.9), .013), ((-1, -1, 1.1), .020), None, None, ((.9, -1, .9), .018), ((-1, -1, -1.2), .014), None, ((1, -1, .8), .015))[v]
    if chip:
        cut(bm, V(chip[0]), chip[1])
    cut(bm, V(((.10, -.14, .07, -.09, .05, -.08, .12, .06)[v], -1, (-.10, .05, .12, -.06, .08, -.1, .05, .1)[v])), .010)      # the face is not quite plane
    tidy(bm, .002, .02)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y > .9 or abs(f.normal.z) > .99], context="FACES_ONLY")
    bm.normal_update()
    bed = times(BEDS[(1, 2, 3, 1, 0, 1, 2, 3)[v]], (.93, .93, .92))

    def tone(p, n):
        up = p.z / h + .5
        t = times(bed, mix((.62, .60, .53), (1, 1, 1), up / .55) if v < 5 else (.90, .89, .85))       # splashed from below
        if n.z > .3:
            t = times(t, (.90, .90, .84))                               # dirt and a breath of moss on the slope
        if abs(n.x) > .3 or n.z < -.3:
            t = times(t, (.72, .69, .64))
        return t

    skin(m, bm, V((w, d, h)), tone, density=100, smooth=20, like=(1.0, 1.0, .97), even=.8, aim=.95, pick=v)


@model("plinthCorner", "Sockelecke", "Plinth corner stone", "stone", [.44, .36, .44], variants=4, tris=(16, 120))
def plinth_corner(m, v):
    """The stone everybody runs into. Corner of the house at front left; slope on both outer sides (2 and 3: none,
    for the courses below)."""
    free(m)
    m.shade = 0
    w, h = .44, .36
    bm = box(V((w, w, h)))
    for e in [(0, -1, -1), (-1, 0, -1), (1, -1, 0), (-1, 1, 0), (-1, -1, 0)] + ([(0, -1, 1), (-1, 0, 1)] if v > 1 else []):
        cut(bm, V(e) + V([m.vary(.02) if c == 0 else m.vary(.12) for c in e]), m.rng.uniform(.004, .009))
    if v < 2:
        cut(bm, V((m.vary(.012), -.72, .70)), .030)
        cut(bm, V((-.72, m.vary(.012), .70)), .030)
    cut(bm, V((-1, -1, (.12, -.2, .2, -.1)[v])), (.030, .042, .02, .03)[v])                # worn round by carts
    cut(bm, V((-1, -.45, (-.5, .25, .3, -.2)[v])), (.014, .010, .01, .012)[v])
    tidy(bm, .002, .02)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y > .9 or f.normal.x > .9 or abs(f.normal.z) > .99], context="FACES_ONLY")
    bm.normal_update()
    bed = times(BEDS[(1, 3, 2, 1)[v]], (.95, .95, .94))

    def tone(p, n):
        up = p.z / h + .5
        t = times(bed, mix((.62, .60, .53), (1, 1, 1), up / .55) if v < 2 else (.90, .89, .85))
        if n.z > .3:
            t = times(t, (.90, .90, .84))
        elif abs(n.x) > .25 and abs(n.y) > .25 and up > .2:
            t = times(t, 1.05)
        return t

    skin(m, bm, V((w, w, h)), tone, density=100, smooth=30, like=(1.0, 1.0, .97), even=.8, aim=.94, pick=v + 2)


@model("doorStone", "Türstein", "Door step", "stone", [1.65, .25, .62], variants=2, collider="box", tris=(60, 260))
def door_stone(m, v):
    """Threshold and step in one slab: the upper 15 cm are the step, the rest reaches into the ground, so that it
    still stands where the ground falls away. In front it reaches 32 cm out of the wall. A hundred years of shoes
    have hollowed it where the door opens (experience value: 5 to 15 mm)."""
    free(m)
    m.shade = 0
    w, d, h = 1.65, .62, .25
    xs = (-w / 2, -w / 2 + .010, -.46, -.17, .12, .43, w / 2 - .010, w / 2)
    ys = (-d / 2, -d / 2 + .012, -.14, .04, d / 2)
    bm = bmesh.new()
    grid = {}
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            worn = math.exp(-((x - (-.03, .04)[v]) / .34) ** 2)
            z = h - worn * (.005, .013, .013, .009, 0)[j] + (m.vary(.0015) if 0 < j < 4 else 0)
            if i in (0, 7) or j == 0:
                z -= .009 + m.rng.random() * .003
            px = x + (m.vary(.004) if 1 < i < 6 else 0)
            py = y + (m.vary(.003) + .005 * worn if j < 2 else 0)
            grid[i, j] = bm.verts.new((px, py, z - h / 2))
    low = {}
    edge = [(0, j) for j in range(4, 0, -1)] + [(i, 0) for i in range(8)] + [(7, j) for j in range(1, 5)]
    for k in edge:
        p = grid[k].co
        low[k] = bm.verts.new((p.x, p.y, -h / 2))
    for i in range(7):
        for j in range(4):
            bm.faces.new([grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]])
    for a, b in zip(edge, edge[1:]):
        bm.faces.new([low[a], low[b], grid[b], grid[a]])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0015)
    bm.normal_update()
    bed = BEDS[(3, 1)[v]]

    def tone(p, n):
        if n.z > .5:                            # polished where feet go, dirt towards the ends and the wall
            path = math.exp(-((p.x - (-.03, .04)[v]) / .40) ** 2)
            return times(bed, mix((.80, .775, .72), (1.04, 1.03, 1.0), path))
        return times(bed, mix((.56, .53, .46), (.92, .91, .88), (p.z + h / 2 - .10) / .10))

    skin(m, bm, V((w, d, h)), tone, density=80, smooth=40, like=(1.0, 1.0, .98), even=.85, aim=.93, pick=v)


# ---- rubble --------------------------------------------------------------------------------------

def rubble_stone(m, x0, x1, z0, z1, top, bed, tone, sides=7, slope=.008, rough=.009):
    """One stone of a rubble wall: an uneven outline that stays inside its place, a broken rim, a nearly flat face.
    top: y of its face; bed: y at which it goes into the mortar."""
    w, h = x1 - x0, z1 - z0
    c = lambda: m.rng.uniform(.05, .17) if m.rng.random() < .6 else m.rng.uniform(.17, .36)
    e = lambda: m.rng.random() * min(rough, h * .07, w * .07)
    o = [(x0 + w * c(), z0 + e()), (x1 - w * c() * .8, z0 + e()), (x1 - e(), z0 + h * c()), (x1 - e(), z1 - h * c() * .9), (x1 - w * c(), z1 - e()), (x0 + w * c(), z1 - e()), (x0 + e(), z1 - h * c()), (x0 + e(), z0 + h * c() * .9)]
    if sides < 8:                               # fewer corners: some run straight through
        for i in m.rng.sample((1, 3, 5, 7), 8 - sides):      # this corner is not cut off
            a, b = m.rng.uniform(0, .09), m.rng.uniform(0, .09)
            o[i] = ((x1 - a * w if i < 4 else x0 + a * w), (z0 + b * h if i in (1, 7) else z1 - b * h))
            o[(i + 1) % 8] = None
        o = [p for p in o if p]
    n = len(o)
    mid = (sum(p[0] for p in o) / n, sum(p[1] for p in o) / n)
    face = []
    for x, z in o:
        dx, dz = mid[0] - x, mid[1] - z
        far = math.hypot(dx, dz)
        k = m.rng.uniform(.6, 1.35) * slope / far
        face.append((x + dx * k, z + dz * k))
    lx, lz = m.vary(.020), m.vary(.020)         # the face leans a little
    front = lambda p: V((p[0], top + lx * (p[0] - mid[0]) + lz * (p[1] - mid[1]), p[1]))
    win = m.window("stone", 112, h + .02)
    uv = lambda p: win.uv(p[0] - x0, p[1] - z0)
    light = lambda p: times(tone, .95 + .09 * (p[1] - z0) / h)
    high, low = [front(p) for p in face], [V((p[0], bed, p[1])) for p in o]
    centre = V((mid[0] + m.vary(.1) * w, 0, mid[1] + m.vary(.1) * h))
    cp = (centre.x, centre.z)
    centre.y = front(cp).y - m.rng.uniform(.001, .005)
    for i in range(n):
        k = (i + 1) % n
        m.face([centre, high[i], high[k]], [uv(cp), uv(face[i]), uv(face[k])], [times(light(cp), 1.02), light(face[i]), light(face[k])], 24)
        m.face([low[i], low[k], high[k], high[i]], [uv(o[i]), uv(o[k]), uv(face[k]), uv(face[i])], [times(tone, .60 if o[i][1] < mid[1] else .72)] * 2 + [times(light(face[k]), .96), times(light(face[i]), .96)], 24)


CELLS = (                                       # places of the stones in a piece of 46 x 27 cm: x0, x1, z0, z1 as parts of it
    ((0, 1, 0, 1),),
    ((0, .44, 0, 1), (.44, 1, 0, 1)),
    ((0, .62, 0, 1), (.62, 1, 0, .48), (.62, 1, .48, 1)),
    ((0, 1, 0, .42), (0, .56, .42, 1), (.56, 1, .42, 1)),
    ((0, .58, 0, 1), (.58, .96, .0, 1)),
    ((0, .40, 0, .55), (0, .40, .55, 1), (.40, 1, 0, 1)),
    ((0, .5, 0, .60), (.5, 1, 0, .60), (0, 1, .60, 1)),
    ((0, .30, 0, 1), (.30, 1, 0, .36), (.30, 1, .36, 1)),
)


NARROW = (((0, 1, 0, .58), (0, 1, .58, 1)), ((0, 1, 0, .38), (0, 1, .38, 1)))      # beside a corner stone there is often only a hand's breadth


@model("wallStone", "Bruchsteine", "Rubble, piece of a course", "stone", [[.46, .27, .03]] * 8 + [[.17, .27, .03]] * 2, variants=10, tris=(20, 90))
def wall_stone(m, v):
    """One to three stones of a rubble wall. They keep half a joint (5 to 9 mm) inside the border of their place, so
    nothing runs into the neighbour. The mortar behind them is a part of its own."""
    free(m)
    m.shade = 0
    w, h = .46 if v < 8 else .17, .27
    for n, (a, b, c, d) in enumerate((CELLS + NARROW)[v]):
        with m.part(f"stone.{n}"):
            g = .0045
            tone = times(m.rng.choice(BEDS + FINE[:2] + ((.86, .85, .83), (.97, .88, .76))), m.rng.uniform(.84, .99))
            rubble_stone(m, a * w - w / 2 + g, b * w - w / 2 - g, c * h + g, d * h - g, -.009 - m.rng.random() * .004, .003, tone, m.rng.choice((5, 6, 6, 7)))
    low = min(p.y for f in m.faces for p in f.points)          # the foremost point of every variant lies 15 mm in front of the middle
    for f in m.faces:
        f.points = [V((p.x, p.y * .015 / -low, p.z)) for p in f.points]
    anchor(m, V((-w / 2, 0, 0)), V((w / 2, 0, h)), .015)


def anchor(m, low, high, y1):
    """Two tiny faces that keep the measures of a model whose outline is uneven. Nobody sees them: they lie in the mortar."""
    w = m.window("plaster", 30, .1)
    with m.part("anchor"):
        for x, z, kx, kz in ((low.x, low.z, 1, 1), (high.x, high.z, -1, -1)):
            p = [V((x, y1, z)), V((x + kx * .001, y1, z)), V((x, y1, z + kz * .001))]
            m.flat(p if kx * kz > 0 else p[::-1], w, .4)


@model("mortarPost", "Fugenmörtel", "Mortar between corner stones", "stone", [.26, .9, .26], axis="y", variants=1, tris=(8, 60))
def mortar_post(m, v):
    """Upright filling behind corner stones or jambs: front and both sides. Placed 3 mm behind their faces."""
    free(m)
    m.shade = 0
    w, h = .26, .9
    zs = (0, .3, .6, .9)
    fine = Fine(.20, .30)
    for name, p, q in (("f", V((-w / 2, -w / 2, 0)), V((w / 2, -w / 2, 0))), ("r", V((w / 2, -w / 2, 0)), V((w / 2, w / 2, 0))), ("l", V((-w / 2, w / 2, 0)), V((-w / 2, -w / 2, 0)))):
        with m.part(name):
            for z0, z1 in zip(zs, zs[1:]):
                pts = [p + V((0, 0, z0)), q + V((0, 0, z0)), q + V((0, 0, z1)), p + V((0, 0, z1))]
                at = [(0, z0), (.19, z0), (.19, z1), (0, z1)]
                m.face(pts, [fine.uv(*s) for s in at], [fine.tone(*s, (.70, .655, .575)) for s in at])


# ---- plaster that knows its place ----------------------------------------------------------------

def damp_foot(z):
    """Colour factor above the plinth at the edges of every foot panel; z in metres, 0 to .4."""
    table = ((0, (.745, .735, .690)), (.04, (.755, .745, .700)), (.107, (.80, .79, .755)), (.187, (.875, .868, .845)), (.267, (.945, .942, .932)), (.333, (.985, .984, .980)), (.40, (1, 1, 1)))
    for (a, p), (b, q) in zip(table, table[1:]):
        if z <= b:
            return mix(p, q, (z - a) / (b - a))
    return (1, 1, 1)


def dusty_top(z):
    """Under the eaves no rain washes the wall: dust and soot stay. z is the distance from the top, 0 to .35."""
    table = ((0, (.84, .825, .795)), (.07, (.875, .865, .84)), (.16, (.935, .93, .915)), (.26, (.985, .983, .978)), (.35, (1, 1, 1)))
    for (a, p), (b, q) in zip(table, table[1:]):
        if z <= b:
            return mix(p, q, (z - a) / (b - a))
    return (1, 1, 1)


class Fine:
    """The calmest piece of the plaster strip, 128 x 96 pixels, laid on fine and folded back and forth like a
    paper fan: 480 pixels per metre, sharp from 2 m away. tx, tz: metres from fold to fold; a face must not
    reach across a fold. What is left of the clouds is taken out with the corner colours."""
    AT, SIZE = (176, 54), (128, 96)             # found by measuring: no scratch, no stain

    def __init__(self, tx=.20, tz=.30):
        self.tx, self.tz = tx, tz
        self.clouds = Clouds("plaster", 7)
        self.aim = self.clouds.mean * .96

    def spot(self, x, z):
        fold = lambda t: 1 - abs(t % 2 - 1)
        return self.AT[0] + fold(z / self.tz) * self.SIZE[0], self.AT[1] + fold(x / self.tx) * self.SIZE[1]

    def uv(self, x, z):
        return self.clouds.uv(*self.spot(x, z))

    def tone(self, x, z, factor=1):
        base = self.aim / self.clouds.at(*self.spot(x, z))
        return tuple(min(1, b * f) for b, f in zip(base, rgb(factor)))


def rows(h, step=.30):
    n = max(1, round(h / step))
    return [h * i / n for i in range(n + 1)]


def field(m, w, h, zs, colour, tx=.20, tz=.30, depth=.02, lean=.045, still=False):
    """A piece of plaster, only its front. Everything that could draw a joint is fixed on the outer edges: they lie
    on one plane, look straight ahead and have one colour; only the inside is trowelled unevenly.
    colour: f(x, z, inside) -> factor; x from the middle."""
    fine = Fine(tx, tz)
    n = round(w / tx)
    xs = [i * tx for i in range(n + 1)]
    grid = {}
    for i, x in enumerate(xs):
        for j, z in enumerate(zs):
            inner, loose = 0 < i < n, 0 < i < n and 0 < j < len(zs) - 1
            px, pz = x - w / 2 + (m.vary(tx * .16) if inner else 0), z + (m.vary(.045) if loose else 0)
            normal = V((m.vary(lean), -1, m.vary(lean))) if loose else V((m.vary(lean) * .5 if inner else 0, -1, 0))
            grid[i, j] = V((px, 0, pz)), normal.normalized(), fine.uv(x, z), fine.tone(x, z, colour(px, pz, inner))
    for i in range(n):
        for j in range(len(zs) - 1):
            four = [grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]]
            if (i + j) % 2:
                four = four[1:] + four[:1]
            m.face([q[0] for q in four], [q[2] for q in four], [q[3] for q in four], normals=[q[1] for q in four])
    with m.part("anchor"):                      # keeps the depth; lies inside the wall
        m.flat([V((0, depth, h / 2)), V((.001, depth, h / 2)), V((0, depth, h / 2 + .001))], m.window("plaster", 30, .1), .4)


PANELS = [(w, h) for w, h, n in ((1.2, .9, 3), (.8, .9, 2), (.4, .9, 1), (1.2, .6, 2), (.8, .6, 1), (.4, .6, 1), (1.2, .3, 1), (.8, .3, 1), (.4, .3, 1)) for _ in range(n)]


@model("wallPanel", "Putzfläche", "Plaster panel, fine", "plaster", [[w, h, .02] for w, h in PANELS], variants=len(PANELS), tris=(4, 60))
def wall_panel(m, v):
    """Plastered wall in pieces of nine sizes, so that nothing is stretched far and the grain stays fine."""
    free(m)
    m.shade = 0
    w, h = PANELS[v]
    a, b = m.rng.random() * 6, m.rng.random() * 6
    far = lambda x, z: (1 - (2 * x / w) ** 2) * (1 - (2 * z / h - 1) ** 2)

    def colour(x, z, inside):
        k = far(x, z) * (.022 * math.sin(x * 6 + a) * math.sin(z * 7 + b) + m.vary(.010)) if inside else 0
        return (1 + k, 1 + k, 1 + k * 1.15)

    field(m, w, h, rows(h), colour)


FEET = (1.2, 1.2, 1.2, 1.2, .8, .8, .4, .4)


@model("panelFoot", "Putzfeld am Boden", "Plaster panel, foot", "plaster", [[w, .4, .02] for w in FEET], variants=len(FEET), tris=(8, 80))
def panel_foot(m, v):
    """The lowest plaster. Rain splashes up from the ground, water climbs in the wall: darker by a quarter
    at the bottom, with an uneven upper border and now and then a pale rim of salt."""
    free(m)
    m.shade = 0
    w = FEET[v]
    seed = m.rng.random() * 6
    rise = (.04, -.05, .06, -.02, .03, -.03, .02, -.02)[v]

    def colour(x, z, inside):
        if not inside or z >= .399:
            return damp_foot(z)
        t = 1 - (2 * abs(x) / w) ** 4
        shift = t * (rise + .05 * math.sin(x * 7 + seed) + .03 * math.sin(x * 17 + seed * 3))
        c = damp_foot(max(0, min(.4, z - shift * (1 - z / .4) * 1.25)))
        salt = math.exp(-((z - .25 - shift) / .035) ** 2) * t * .025
        return tuple(min(1.03, k + salt + m.vary(.008)) for k in c)

    field(m, w, .4, (0, .10, .20, .30, .40), colour)


TOPS = (1.2, 1.2, 1.2, .8, .8, .4)


@model("panelTop", "Putzfeld unter der Traufe", "Plaster panel, eaves", "plaster", [[w, .35, .02] for w in TOPS], variants=len(TOPS), tris=(6, 60))
def panel_top(m, v):
    """Under the eaves: never washed by rain, a little darker and greyer, with a soft lower border."""
    free(m)
    m.shade = 0
    w, h = TOPS[v], .35
    seed = m.rng.random() * 6

    def colour(x, z, inside):
        down = h - z
        if not inside or z <= .001:
            return dusty_top(down)
        t = 1 - (2 * abs(x) / w) ** 4
        return tuple(k + m.vary(.006) for k in dusty_top(max(0, min(h, down - t * (.05 * math.sin(x * 6 + seed) + .03 * math.sin(x * 15 + seed * 2)) * z / h * 1.4))))

    field(m, w, h, (0, .12, .24, .35), colour, tz=.35)


def corner_piece(m, h, zs, colour, bumps, tz=.30):
    """Plastered corner of a house in front of both walls, only its two outer sides. Corner at front left. The
    mason pulls the edge with a wooden float: never sharp, never quite straight."""
    free(m)
    m.shade = 0
    a = .15
    fine = Fine(.20, tz)
    lines = []
    for z, (r, dent) in zip(zs, bumps):
        e = dent * .55
        pts = [(a / 2, -a / 2, a), (-a / 2 + r + .012, -a / 2, r + .012), (-a / 2 + r * .32 + e, -a / 2 + r * .30 + e, .006), (-a / 2, -a / 2 + r + .012, r + .012), (-a / 2, a / 2, a)]
        lines.append([(V((x, y, z)), s) for x, y, s in pts])
    directions = [V(F), V(F), V((-1, -1, 0)).normalized(), V(L), V(L)]
    for j in range(len(zs) - 1):
        for i in range(4):
            four = [(lines[j][i + 1], i + 1, j), (lines[j][i], i, j), (lines[j + 1][i], i, j + 1), (lines[j + 1][i + 1], i + 1, j + 1)]
            pts = [q[0][0] for q in four]
            # the picture is measured from the panel edge towards the corner, so it goes on without a seam
            s = [a - q[0][1] for q in four]
            tones = [fine.tone(k, zs[q[2]], times(colour(p.z), 1 if q[1] in (0, 4) else (1.015 if q[1] == 2 else 1.0))) for k, p, q in zip(s, pts, four)]
            m.face(pts, [fine.uv(k, zs[q[2]]) for k, q in zip(s, four)], tones, normals=[directions[q[1]] for q in four])


@model("panelCorner", "Putzecke", "Plaster corner", "plaster", [.15, .9, .15], variants=3, tris=(20, 80))
def panel_corner(m, v):
    bumps = (((.022, 0), (.022, .002), (.026, .004), (.022, .001), (.022, 0)), ((.022, 0), (.03, .007), (.024, .002), (.021, .001), (.022, 0)), ((.022, 0), (.021, 0), (.022, .001), (.028, .005), (.022, 0)))[v]
    corner_piece(m, .9, (0, .30, (.45, .40, .5)[v], .60, .9), lambda z: 1, bumps)


@model("panelCornerFoot", "Putzecke am Boden", "Plaster corner, foot", "plaster", [.15, .4, .15], variants=2, tris=(20, 80))
def panel_corner_foot(m, v):
    bumps = (((.024, .003), (.026, .006), (.030, .009), (.026, .003), (.022, 0)), ((.022, .001), (.024, .003), (.032, .010), (.026, .003), (.022, 0)))[v]
    corner_piece(m, .4, (0, .10, .20, .30, .4), damp_foot, bumps)


@model("panelCornerTop", "Putzecke unter der Traufe", "Plaster corner, eaves", "plaster", [.15, .35, .15], tris=(20, 80))
def panel_corner_top(m, v):
    corner_piece(m, .35, (0, .12, .24, .35), lambda z: dusty_top(.35 - z), ((.022, 0), (.022, .001), (.022, .001), (.022, 0)), .35)


LIPS = (.27, .27, .27, .27, .12, .12, .12, 1.2, 1.2)


@model("stoneLip", "Putzkante am Stein", "Plaster lip at a stone", "plaster", [[.08, h, .013] for h in LIPS], axis="y", variants=len(LIPS), tris=(8, 120))
def stone_lip(m, v):
    """Plaster drawn up to a dressed stone: it swells by 12 mm over 5 cm and lies over the edge of the stone in an
    uneven line. The stone is on the right (+x). 0 to 3 beside a stone, 4 to 6 short, 7 and 8 along a lintel."""
    free(m)
    m.shade = 0
    h = LIPS[v]
    n = {.27: 4, .12: 2, 1.2: 14}[h]
    fine = Fine(.20, .30)
    zs = [h * i / n + (m.vary(h / n * .28) if 0 < i < n else 0) for i in range(n + 1)]
    if h > 1:
        zs = sorted([z for z in zs if all(abs(z - q) > .03 for q in (.3, .6, .9))] + [.3, .6, .9])
    lines = []
    for i, z in enumerate(zs):
        end = i in (0, len(zs) - 1)
        over = m.rng.uniform(.002, .017) if not end else .008
        lines.append([(-.040, .0065), (-.005 - m.rng.random() * .006, -.0056), (over, -.0065), (over + .0012, -.0040)])
    normals = [V((-.10, -1, 0)).normalized(), V((-.16, -1, 0)).normalized(), V((.05, -1, 0)).normalized(), V((1, -.6, 0)).normalized()]
    for j in range(len(zs) - 1):
        for i in range(3):
            pts = [V((*lines[j][i], zs[j])), V((*lines[j][i + 1], zs[j])), V((*lines[j + 1][i + 1], zs[j + 1])), V((*lines[j + 1][i], zs[j + 1]))]
            at = [(p.x + .10, p.z) for p in pts]
            k = (1, 1.0, 1.0, .90)
            m.face(pts, [fine.uv(*s) for s in at], [fine.tone(*s, k[q]) for s, q in zip(at, (i, i + 1, i + 1, i))], normals=[normals[q] for q in (i, i + 1, i + 1, i)] if i < 2 else None)
    anchor(m, V((-.04, 0, 0)), V((.04, 0, h)), .0065)


# ---- door with its frame -------------------------------------------------------------------------

def door_set(m, v, leaf=True):
    """Door, frame and all, for an opening in stone: 1.02 x 1.90 m, standing on the threshold.
    The frame (75 mm wide, 68 mm deep) is wedged into the opening. A stop runs around behind the leaf, so the
    joint of 4 mm is a dark line and no light comes through. The hinges sit on the frame.
    0: three panels one above the other, 1: boards on a frame of bare oak, 2: two panels and a light of six panes."""
    from pieces import joinery as j             # joinery.py calls this function: import late
    m.ground = False
    m.reach, m.shade, m.calm = .070, 1.0, 1.0
    m.grime = (.20, (.78, .75, .68))
    W, H = 1.02, 1.90
    fw, gap = .075, .004
    f, b = -.034, .034                          # faces of the frame
    a = W / 2 - fw                              # half width of the clear opening in the frame
    seed = (5.1, 7.7, 2.3)[v]
    worn = (.35, .8, .5)[v]
    oak = v == 1                                # frame in bare oak, the others painted like the leaf

    def paint(p):
        low = j.clamp((.70 - p.z) / .68)
        t = j.mix(j.GREEN, j.CHALKY, .14 + (.42 + .25 * worn) * low * low + .26 * j.drift(p * .8, seed))
        hand = j.clamp(1 - math.hypot((p.x - .36) / .09, (p.z - .98) / .18))
        return j.mix(t, (.15, .16, .12), hand * .5)

    def wood(p):
        return j.times((.74, .72, .69), j.mix(.66, 1.0, j.clamp(p.z / .22)))

    def frame(p, k=0):
        if oak:
            return j.times((.44, .49, .62), j.mix((.60, .60, .58), 1 + .10 * j.drift(p, 3), j.clamp(p.z / .35)))
        return j.mix(j.times(paint(p), .84), j.BARE, .55 * j.clamp(1 - p.z / .10) + .10 * j.drift(p * 2.2, seed + 4))

    strip, dens = ("fresh", 80) if oak else ("paint", 80)
    stop = .013                                 # how far the stop reaches behind the leaf
    for name, k in (("l", -1), ("r", 1)):
        with m.part(f"frame.{name}"):
            o = [(W / 2, f), ((a + .004), f), (a, f + .004), (a, .012), (a - stop, .012), (a - stop, b), (W / 2, b)]
            o = [(x * k, y) for x, y in o]
            j.stick(m, "z", o if k < 0 else o[::-1], [0, .10, .35, 1.0, H], lambda p, q: frame(p), strip, dens, ends=(True, True))
    t = H - fw
    with m.part("frame.head"):
        o = [(f + .001, t + .004), (f + .005, t), (.012, t), (.012, t - stop), (b - .001, t - stop), (b - .001, H), (f + .001, H)]
        j.stick(m, "x", o, [-a + .0005, -.1, .15, a - .0005], lambda p, q: j.times(frame(p), .97), strip, dens)
    m.joint("frame.*", "*")
    with m.part("dark"):                        # nobody is at home: a closed plane behind everything
        ring = [V((x, b - .004, z)) for x, z in ((-a - .01, .0), (a + .01, .0), (a + .01, H - .03), (-a - .01, H - .03))]
        w = m.window("plaster", 30, 1.0)
        m.flat(ring, w, .012, along=Z)
        m.flat([p + V((0, .002, 0)) for p in ring[::-1]], w, .10, along=Z)
    m.joint("dark", "*")

    X0, X1, Z0, Z1 = -a + gap, a - gap, .006, t - gap
    lf, lb = f + .005, .010                     # faces of the leaf: 5 mm behind the face of the frame, 39 mm thick
    half = lambda p: j.times(paint(p), .9)
    edge = lambda p, q: j.mix(j.times(paint(p), .85), j.BARE, .12 + .4 * j.clamp((.45 - p.z) / .45) + .22 * j.drift(p * 2.2, seed))

    if v != 1:
        st = .112
        xl, xr = X0 + st, X1 - st
        for name, (p0, p1) in (("l", (X0, xl)), ("r", (xr, X1))):
            with m.part(f"stile.{name}"):
                line = j.tongues(m, p1 - p0, 6, .003, .035, .12)
                j.weathered(m, (p0, lf, Z0), X, Z, Z1 - Z0, line, Z, paint, wood, levels=(.16, .46, .78, 1.18, 1.5), density=62)
                j.stick(m, "z", [(p0, lf), (p1, lf), (p1, lb), (p0, lb)], [Z0, .2, .6, 1.1, Z1], edge, density=62, skip=(0, 2), ends=(True, True))
        d, slit = .0009, .0013
        if v == 0:                              # low panel lying, a narrow one at the lock, a tall one above
            rails = (("low", Z0, .175), ("mid", .575, .675), ("lock", .865, .965), ("top", Z1 - .118, Z1))
        else:
            rails = (("low", Z0, .180), ("lock", .850, .985), ("top", Z1 - .105, Z1))
        for name, z0, z1 in rails:
            with m.part(f"rail.{name}"):
                if name == "low":
                    line = j.tongues(m, xr - xl - 2 * slit, 14, .004, .030, .12)
                    j.weathered(m, (xl + slit, lf + d, z0), X, Z, z1 - z0, line, X, paint, wood, levels=(.07,), density=80)
                j.stick(m, "x", [(lf + d, z0), (lb - d, z0), (lb - d, z1), (lf + d, z1)], [xl + slit, 0, xr - slit], lambda p, q: paint(p), density=80, skip=(1, 3) if name == "low" else (1,))
            for side, xj in enumerate((xl, xr)):
                with m.part(f"tenon.{name}.{side}"):
                    j.stick(m, "x", [(lf + .005, z0 + .01), (lb - .005, z0 + .01), (lb - .005, z1 - .01), (lf + .005, z1 - .01)], [xj - .003, xj + .003], .03, ends=(True, True))
        m.joint("tenon.*", "*")

        def tone(p, i, k, low=False):
            t_ = paint(p)
            if i == 0:
                return j.mix(t_, j.BARE, .24 if k == 0 and low else .05)
            if i == 1:
                return j.times(t_, .62)         # groove: old paint and dust
            if i == 2:
                return j.mix(t_, (.27, .275, .235), .35 if k == 0 else 0)
            return t_

        fields = [(r[2], s[1]) for r, s in zip(rails, rails[1:])]
        if v == 2:
            with m.part("muntin"):
                j.stick(m, "z", [(-.045, lf + d), (.045, lf + d), (.045, lb - d), (-.045, lb - d)], [fields[0][0], .4, fields[0][1]], lambda p, q: paint(p), density=80, skip=(2,))
        for n, (z0, z1) in enumerate(fields):
            if v == 2 and n == 1:
                continue
            for side, (p0, p1) in enumerate(((xl, -.045), (.045, xr)) if v == 2 else ((xl, xr),)):
                with m.part(f"panel.{n}.{side}"):
                    j.rectangle(m, [(0, lf + d), (.010, lf + .0105), (.018, lf + .0105), (.052, lf + .0035)], (p0, p1, z0, z1), lambda p, i, k, n=n: tone(p, i, k, n == 0))
                    # its back, never seen: closes the panel
                    m.flat([V((x, lb - .012, z)) for x, z in ((p1, z0), (p0, z0), (p0, z1), (p1, z1))], m.window("plaster", 30, 1.0), .05, along=Z)
        if v == 2:                              # the light: six panes between narrow bars, the glass in putty
            z0, z1 = fields[1]
            bar, g = .011, lf + .014
            with m.part("putty"):
                j.rectangle(m, [(0, lf + d), (.006, lf + .003), (.014, g)], (xl, xr, z0, z1), lambda p, i, k: j.times(paint(p), (.9, .9, .88) if k else (.72, .70, .64)))
            m.faces = [q for q in m.faces if not (q.part == "putty" and len({round(c.y, 5) for c in q.points}) == 1 and abs(q.points[0].y - g) < 1e-5)]
            xs = [xl + .014, -(xr - xl) / 6, (xr - xl) / 6, xr - .014]
            xs[1:3] = [xl + (xr - xl) / 3, xl + (xr - xl) * 2 / 3]
            zm = (z0 + z1) / 2
            for n, x in enumerate(xs[1:3]):
                with m.part(f"bar.{n}"):
                    j.stick(m, "z", [(x - bar, g), (x - .004, lf + .003), (x + .004, lf + .003), (x + bar, g)], [z0 + .004, zm, z1 - .004], lambda p, q: j.times(paint(p), .96), skip=(3,))
            with m.part("bar.2"):
                j.stick(m, "x", [(lf + .004, zm - .004), (g, zm - bar), (g, zm + bar), (lf + .004, zm + .004)], [xl + .004, 0, xr - .004], lambda p, q: j.times(paint(p), .92), skip=(1,))
            m.joint("bar.*", "*")
            m.joint("putty", "*")
            for n in range(6):
                c, r = n % 3, n // 3
                p0, p1 = xs[c] + (bar if c else 0), xs[c + 1] - (bar if c < 2 else 0)
                q0, q1 = (z0 + .014, zm - bar) if r == 0 else (zm + bar, z1 - .014)
                with m.part(f"glass.{n}"):
                    glow = (1.9, 2.5, 1.7, 2.2, 2.8, 2.0)[n]
                    cloth = ("half", q1 - .05, (.60, .66, .70)) if r == 0 else None
                    j.glass(m, p0, p1, q0, q1, g, glow * (.4 + .6 * r), glow * (.25 + .3 * r), cloth)
                    m.flat([V((x, g + .004, z)) for x, z in ((p1 + .01, q0 - .01), (p0 - .01, q0 - .01), (p0 - .01, q1 + .01), (p1 + .01, q1 + .01))], m.window("glass", 60, .4), .2, along=Z)
            m.joint("glass.*", "*")
        with m.part("drip"):                    # weather bar: throws the rain over the joint onto the step
            z = .022
            j.stick(m, "x", [(lf - .030, z + .010), (lf - .026, z), (lf - .014, z + .005), (lf - .0005, z + .005), (lf - .0005, z + .050), (lf - .024, z + .022)],
                    [X0 + .010, -.25, -.04, .18, X1 - .010], lambda p, q: j.mix(j.times(paint(p), 1.05), j.BARE, (.50 if q in (5, 0) else .22) + .35 * j.drift(p * 2.1, 4.2)), ends=(True, True))
        for k, z in enumerate((.26, .95, 1.60)):        # two sleeves on a pin in the joint, a flap on the frame and one on the leaf
            j.rim(m, f"hinge.{k}", z, f - .006, half=.048, r=.0072, x=X0 - gap / 2)
            with m.part(f"hinge.{k}.flap"):
                for x0, x1, y in ((X0 - .034, X0 - .003, f), (X0 + .001, X0 + .030, lf)):
                    ring = [V((x0, y - .0022, z - .042)), V((x1, y - .0022, z - .042)), V((x1, y - .0022, z + .042)), V((x0, y - .0022, z + .042))]
                    m.flat(ring, m.window("ironWorn", 110, .09), (.25, .23, .20), along=Z)
                    for p, q in zip(ring, ring[1:] + ring[:1]):
                        m.flat([p + V((0, .003, 0)), q + V((0, .003, 0)), q, p], m.window("ironWorn", 110, .01), (.30, .28, .25), along=q - p)
            m.joint(f"hinge.{k}.*", "*")
        j.lever(m, "front", X1 - .052, lf, .98, -1, (.019, .060, .150))
    else:
        widths = [.128, .165, .118, .150, .172, .121]
        total = X1 - X0
        widths = [w * total / sum(widths) for w in widths]
        lb = lf + .026                          # boards 26 mm, tongue and groove with a V
        x = X0
        xs = []
        for i, w in enumerate(widths):
            x0, x1 = x, x + w
            x += w
            xs.append((x0 + x1) / 2)
            k = .93 + m.vary(.07)
            pt, wt = (lambda p, k=k: j.times(paint(p), k)), (lambda p, k=k: j.times(wood(p), k))
            c = .0045
            z0 = Z0 + (.0, .003, .0, .005, .001, .003)[i]
            with m.part(f"board.{i}"):
                line = j.tongues(m, w - 2 * c, 6, .003, .035, .08)
                j.weathered(m, (x0 + c, lf, z0), X, Z, Z1 - z0, line, Z, pt, wt, levels=(.13, .205, .335, .60, 1.05, 1.485, 1.615), density=62)
                j.stick(m, "z", [(x0, lf + c), (x0 + c, lf), (x1 - c, lf), (x1, lf + c), (x1, lb), (x0, lb)], [z0, .25, .8, Z1], lambda p, q, k=k: j.times(edge(p, q), .8 * k), skip=(1, 4), ends=(True, True), cap="wood")
        m.joint("board.*", "board.*")
        for n, z in enumerate((.27, 1.55)):     # long straps, hung on hooks that are driven into the frame
            j.strap(m, f"strap.{n}", X0 - .004, .255 - .03 * n, z, lf, -1, half=(.023, .012), nails=(-.38, -.25, -.06, .08, .205 - .03 * n), thick=.0042, drop=(-.004, .002)[n], tone=.85, eye=(.0080, .030))
            with m.part(f"hook.{n}"):
                xp, yp = X0 + .0008, lf - .0060
                pole(m, [(xp, yp, z - .046), (xp, yp, z - .029)], .0062, "ironWorn", 110, sides=6, cap="ironWorn", tone=(.24, .22, .19))
                ring = [V((x_, f - .004, z_)) for x_, z_ in ((xp - .060, z - .052), (xp + .004, z - .052), (xp + .004, z - .034), (xp - .060, z - .034))]
                m.flat(ring, m.window("ironWorn", 110, .03), (.26, .24, .21), along=X)
                for p, q in zip(ring, ring[1:] + ring[:1]):
                    m.flat([p + V((0, .005, 0)), q + V((0, .005, 0)), q, p], m.window("ironWorn", 110, .01), (.32, .30, .26), along=q - p)
            m.joint(f"hook.{n}", "*")
        with m.part("heads"):                   # clenched nails of the ledges behind
            for z in (.27, .93, 1.55):
                for i, xn in enumerate(xs):
                    for dz in ((-.03, .03) if z == .93 else (.052,)):
                        if not (z == .93 and xn > .3):
                            nail(m, (xn + m.vary(.02), lf - .0002, z + dz + m.vary(.005)), F, .0048, "ironWorn", .50)
        m.joint("heads", "*")
        with m.part("cover"):                   # board across the foot, renewed when it has rotted
            z = .016
            j.stick(m, "x", [(lf - .016, z), (lf - .0005, z), (lf - .0005, z + .115), (lf - .012, z + .110), (lf - .016, z + .104)], [X0 + .012, -.2, .1, X1 - .012],
                    lambda p, q: j.mix(j.times(paint(p), 1.0), j.BARE, .22 + .3 * j.drift(p * 2.1, 4.2) + (.3 if q in (3, 0) else 0)), ends=(True, True), cap="wood")
        m.joint("cover", "*")
        j.lever(m, "front", X1 - .060, lf, .98, -1, (.022, .050, .110))
    m.joint("panel.*", "*")
    m.joint("rail.*", "*")
    m.joint("stile.*", "*")


# ---- other surrounds -----------------------------------------------------------------------------

OAK = (.46, .50, .60)                           # factor on the strip `fresh`: oak that has gone grey-brown


@model("surroundTimber", "Zargenholz", "Surround timber", "timber", [1.3, .15, .16], variants=3, tris=(30, 120))
def surround_timber(m, v):
    """Squared oak: posts, head and sill around an opening in a timber or plastered wall. Hewn and planed on the
    faces, broken edges, a drying crack that runs with the grain; wooden pegs at the ends, where a post is
    tenoned into it. Front, upper and lower side; the back stands in the wall."""
    free(m)
    m.shade, m.reach = 0, .1
    w, h, d = 1.3, .15, .16
    places = [-w / 2, -w * .24, w * .10, w * .31, w / 2]
    sag = [(m.vary(.003), m.vary(.0035)) for _ in places]
    sag[0] = sag[-1] = (0, 0)
    c = (.008, .012, .006)[v]
    o = [(d / 2, 0), (-d / 2 + c, 0), (-d / 2, c), (-d / 2, h - c), (-d / 2 + c, h), (d / 2, h)]
    windows = [m.window("fresh", 78, math.dist(o[j], o[j + 1])) for j in range(5)]
    with m.part("beam"):
        rings = [[V((x, y + a, z + b)) for y, z in o] for x, (a, b) in zip(places, sag)]
        streak = [m.rng.uniform(.90, 1.06) for _ in range(5)]
        for j in range(5):
            room = math.dist(o[j], o[j + 1])
            for i in range(4):
                pts = [rings[i][j + 1], rings[i][j], rings[i + 1][j], rings[i + 1][j + 1]][::-1]
                a, b = places[i] - places[0], places[i + 1] - places[0]
                worn = 1.22 if j in (1, 3) else .98
                under = .74 if j in (0, 1) else 1
                tones = [times(OAK, worn * under * streak[j] * (.86 if abs(p.x) > w * .49 else 1)) for p in pts]
                m.face(pts, [windows[j].uv(b, room), windows[j].uv(b, 0), windows[j].uv(a, 0), windows[j].uv(a, room)], tones, 30)
        for ring, k in ((rings[0], -1), (rings[-1], 1)):
            m.cap(ring[::k], tone=.62)
    with m.part("crack"):                       # drying crack: a long thin wedge, dark
        x0, x1 = ((-.38, .10), (-.08, .44), (-.30, .02))[v]
        z, y = h * (.60, .42, .55)[v], -d / 2 - .0006
        m.flat([V((x0, y, z)), V(((x0 + x1) / 2, y, z - .0028)), V((x1, y, z + .004)), V(((x0 + x1) / 2 + .05, y, z + .0022))], m.window("dark", 80, .01), .30, along=X)
    for n, x in enumerate((-.545, .545)):
        for i, dx in enumerate((-.028, .030)):
            with m.part(f"peg.{n}.{i}"):        # oak pegs stand out a little, hammered in and sawn off
                px, pz = x + dx + m.vary(.005), h * (.36 if i else .64) + m.vary(.006)
                pole(m, [(px, -d / 2 - .0045, pz), (px, -d / 2 + .002, pz)], .0095, "fresh", 100, sides=4, tone=times(OAK, 1.25), cap="endgrain", caps=(True, False))


@model("plasterBand", "Putzfasche", "Plaster band", "plaster", [.16, 1.2, .16], axis="y", variants=3, tris=(20, 100))
def plaster_band(m, v):
    """A smooth band of fine plaster around an opening, 12 mm thick, drawn along a batten: nearly straight,
    edges rounded with the finger, a few shallow dents where the shutters knock. Front and both sides."""
    free(m)
    m.shade = 0
    w, h, d = .16, 1.2, .16
    fine = Fine(.20, .30)
    zs = [0, .15, .30, .44, .60, .77, .90, 1.05, h]
    lines = []
    for i, z in enumerate(zs):
        dent = ((0, .001, .005, .001, 0, .002, 0, 0, 0), (0, .003, .001, .001, .006, .001, 0, .002, 0), (0, 0, .002, 0, .001, .004, .001, 0, 0))[v][i]
        wave = m.vary(.0025) if 0 < i < 8 else 0
        front, r = -d / 2, .005 + dent
        lines.append([V((-w / 2 + wave, d / 2, z)), V((-w / 2 + wave, front + r, z)), V((-w / 2 + wave + r, front, z)), V((w / 2 - r, front, z)), V((w / 2, front + r, z)), V((w / 2, d / 2, z))])
    normals = [V(L), V(L), V((-.3, -1, 0)).normalized(), V((.3, -1, 0)).normalized(), V(X), V(X)]
    way = [.16, .012, .004, .16, .17, .012]
    for i in range(len(zs) - 1):
        for j in range(5):
            pts = [lines[i][j], lines[i][j + 1], lines[i + 1][j + 1], lines[i + 1][j]]
            q = (j, j + 1, j + 1, j)
            m.face(pts, [fine.uv(way[k], zs[i + (n > 1)]) for n, k in enumerate(q)], [fine.tone(way[k], zs[i + (n > 1)], .97 if k in (0, 5) else 1) for n, k in enumerate(q)], normals=[V(F) if j == 2 else normals[k] for k in q])


# ---- thin skins: weather in one place ------------------------------------------------------------

class Broad:
    """The picture for a wide skin: a fold every tx metres, counted from the left border."""

    def __init__(self, w, tx):
        self.fine, self.w = Fine(tx, .30), w

    def uv(self, x, z):
        return self.fine.uv(x + self.w / 2, z)

    def tone(self, x, z, k):
        return self.fine.tone(x + self.w / 2, z, k)


class Long:
    """The same calm piece of the strip, turned: for narrow things up to 26 cm wide that run downwards. Fold every 30 cm."""

    def __init__(self, w):
        self.fine, self.w = Fine(.20, .30), w

    def at(self, x, z):
        return (x + self.w / 2) * (.19 / max(.19, self.w)), z

    def uv(self, x, z):
        return self.fine.uv(*self.at(x, z))

    def tone(self, x, z, k):
        return self.fine.tone(*self.at(x, z), k)


def skin_sheet(m, w, h, d, xs, zs, colour, rim=lambda z: (1, 1, 1), picture=None):
    """A sheet whose rim lies d behind its face, inside the plaster. colour: f(x, z) -> factor;
    rim: colour of the wall around it at that height."""
    picture = picture or Long(w)
    fixed = [.3 * i for i in range(1, 8)]
    zs = sorted([z for z in zs if z in (0, h) or all(abs(z - q) > .025 for q in fixed)] + [q for q in fixed if q < h - .02])
    grid = {}
    for i, x in enumerate(xs):
        for j, z in enumerate(zs):
            edge = i in (0, len(xs) - 1) or j in (0, len(zs) - 1)
            pz = z if edge or z in fixed else z + m.vary(.12) * min(z - zs[j - 1], zs[j + 1] - z)
            px = x if edge else x + m.vary(.22) * min(x - xs[i - 1], xs[i + 1] - x)
            grid[i, j] = V((px, d / 2 if edge else -d / 2, pz)), rim(z) if edge else rgb(colour(px, pz)), (x, z)
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            four = [grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]]
            if (i + j) % 2:
                four = four[1:] + four[:1]
            m.face([q[0] for q in four], [picture.uv(*q[2]) for q in four], [picture.tone(*q[2], q[1]) for q in four], normals=[V(F)] * 4)


def tongues_of(runs, x, down, seed):
    """Darkness of one or two tongues of dirty water. runs: (place, half width, length, strength)."""
    dark = 0
    for x0, half, far, deep in runs:
        t = down / far
        fall = max(0, 1 - t) ** .75
        dark += deep * fall * math.exp(-((x - x0 - .007 * math.sin(down * 11 + seed)) / (half * (.75 + .6 * t))) ** 2)
    return dark


# length, tongues. Long and faint, short and dark, a wide one: no two windows of a house get the same.
RUNS = ((.18, ((-.01, .030, .15, .17), (.045, .018, .10, .12))), (.20, ((.02, .022, .17, .24),)), (.36, ((-.02, .032, .33, .22), (.045, .018, .20, .12))), (.38, ((.01, .024, .35, .13),)),
        (.58, ((.00, .030, .55, .24), (-.05, .016, .36, .14))), (.56, ((-.02, .022, .52, .12), (.03, .016, .30, .09))), (.84, ((.01, .026, .80, .20), (-.045, .016, .34, .12))), (.80, ((-.01, .034, .76, .11),)))


@model("sillRun", "Wasserfahne", "Run below a sill", "plaster", [[.26, r[0], .008] for r in RUNS], variants=len(RUNS), tris=(40, 160))
def sill_run(m, v):
    """Where a sill ends, dusty water runs down the wall: one or two dark tongues that start sharp below the
    stone and lose themselves further down (10 to 80 cm, experience value)."""
    free(m)
    m.shade = 0
    h, runs = RUNS[v]

    def colour(x, z):
        down = h - z
        dark = tongues_of(runs, x, down, v) + .05 * max(0, 1 - down / .07) * max(0, 1 - (x / .12) ** 2)
        return (1 - dark, 1 - dark * 1.01, 1 - dark * 1.10)

    n = max(3, min(6, round(h / .11)))
    zs = [h * (1 - ((n - i) / n) ** 1.15) for i in range(n)] + [h - .012, h]
    skin_sheet(m, .26, h, .008, [-.13, -.085, -.055, -.028, -.004, .020, .046, .080, .13], sorted(zs), colour)


FOOT_RUNS = ((.38, ((-.02, .036, .36, .20), (.055, .020, .24, .12))), (.38, ((.015, .026, .30, .24),)), (.24, ((.0, .030, .22, .16),)), (.16, ((-.01, .026, .13, .20), (.04, .016, .09, .12))))


@model("sillRunFoot", "Wasserfahne am Boden", "Run below a sill, foot", "plaster", [[.26, r[0], .008] for r in FOOT_RUNS], variants=len(FOOT_RUNS), tris=(40, 160))
def sill_run_foot(m, v):
    """The same, but where the wall is already dark from the damp of the ground: its rim has the colours of `panelFoot`.
    Its upper end lies 38 cm above the plinth, just below the sill of a ground floor window."""
    free(m)
    m.shade = 0
    h, runs = FOOT_RUNS[v]
    wall = lambda z: damp_foot(z + .38 - h)

    def colour(x, z):
        dark = tongues_of(runs, x, h - z, v)
        return tuple(c * (1 - dark * k) for c, k in zip(wall(z), (1, 1.01, 1.08)))

    n = 4 if h > .3 else 3
    skin_sheet(m, .26, h, .008, [-.13, -.085, -.055, -.028, -.004, .020, .046, .080, .13], [h * i / n for i in range(n)] + [h - .012, h], colour, wall)


RISES = ((1.5, .72), (1.1, .60), (.8, .66))


@model("dampRise", "Steigende Feuchte", "Rising damp", "plaster", [[w, h, .008] for w, h in RISES], variants=len(RISES), tris=(60, 200))
def damp_rise(m, v):
    """Water that climbs in the wall from the ground, here higher than elsewhere: 30 to 60 cm above the plinth, with
    an uneven border that the salts have bleached. Stands on the plinth, over the foot panels."""
    free(m)
    m.shade = 0
    w, h = RISES[v]
    a = m.rng.random() * 6
    nx, nz = round(w / .125), 7

    def colour(x, z):
        t = max(0, 1 - (2 * abs(x) / w) ** 2.4)
        line = .10 + t * (h - .20) * (.70 + .17 * math.sin(x * 9 + a) + .13 * math.sin(x * 23 + a * 2))
        base = damp_foot(z)
        wet = max(0, min(1, (line - z) / .09 + .5)) * t ** .5
        salt = math.exp(-((z - line - .035) / .030) ** 2) * t * .045
        c = tuple(min(p, q) for p, q in zip(base, mix((.80, .79, .755), (.875, .865, .835), z / max(.1, line))))
        return tuple(p + (q - p) * wet + salt * k for p, q, k in zip(base, c, (1, 1, .97)))

    skin_sheet(m, w, h, .008, [w * i / nx - w / 2 for i in range(nx + 1)], [h * i / nz for i in range(nz + 1)], colour, damp_foot, Broad(w, w / nx * 2))


@model("plasterCrack", "Haarriss", "Hairline crack", "plaster", [[.34, 1.1, .006], [.5, .8, .006], [.9, .36, .006]], variants=3, tris=(12, 80))
def plaster_crack(m, v):
    """A hairline crack, 1 to 2 mm wide, as the house settles: 0 and 1 climb from the corner of an opening, 2 runs
    along the bed of a beam. One branch, and the plaster beside it a little dirty."""
    free(m)
    m.shade = 0
    w, h = ((.34, 1.1), (.5, .8), (.9, .36))[v]
    win = m.window("dark", 80, .01)
    n = (11, 11, 12)[v]
    path = []
    for i in range(n + 1):
        t = i / n
        p = (-w / 2 + w * (t ** 1.3) + m.vary(.022), h * t) if v < 2 else (-w / 2 + w * t, h * (.3 + .25 * math.sin(t * 4)) + m.vary(.020))
        path.append(V((max(-w / 2, min(w / 2, p[0])), 0, max(0, min(h, p[1])))))

    def ribbon(way, wide):
        for i, (p, q) in enumerate(zip(way, way[1:])):
            s = V((q.z - p.z, 0, p.x - q.x)).normalized()
            a, b = (wide * max(.12, 1 - k / (len(way) - 1)) * m.rng.uniform(.6, 1.2) for k in (i, i + 1))
            m.flat([p - s * a, p + s * a, q + s * b, q - s * b][::-1], win, (.55, .50, .43), along=q - p)

    with m.part("crack"):
        ribbon(path, .0013)
    with m.part("branch"):
        s = path[4]
        ribbon([s, s + V((.05, 0, -.02)) * (1 if v != 1 else -1), s + V((.085, 0, .015)) * (1 if v != 1 else -1), s + V((.15, 0, .0)) * (1 if v != 1 else -1)], .0009)
    anchor(m, V((-w / 2, 0, 0)), V((w / 2, 0, h)), .006)


@model("plasterPatch", "Flickstelle", "Mended plaster", "plaster", [[.85, .6, .008], [.55, .75, .008], [1.1, .5, .008]], variants=3, tris=(20, 120))
def plaster_patch(m, v):
    """A place mended years ago: the new plaster lies 2 to 3 mm in front, its tone is a little off, and its border
    shows the strokes of the trowel."""
    free(m)
    m.shade = 0
    w, h = ((.85, .6), (.55, .75), (1.1, .5))[v]
    k = ((.93, .925, .90), (1.045, 1.04, 1.02), (.95, .95, .94))[v]
    n = 14
    rim, inner = [], []
    for i in range(n):
        a = math.tau * (i + m.vary(.25)) / n
        c, s = math.cos(a), math.sin(a)
        r = min(1 / max(1e-6, abs(c)), 1 / max(1e-6, abs(s))) ** .55 * m.rng.uniform(.88, 1.0)
        x, z = max(-1, min(1, c * r)) * w / 2, max(-1, min(1, s * r)) * h / 2
        rim.append((x, z))
        inner.append((x * (1 - .028 / math.hypot(x, z)), z * (1 - .028 / math.hypot(x, z))))

    fine = Fine()
    uv = lambda p: fine.clouds.uv(fine.AT[0] + (p[1] / h + .5) * 126, fine.AT[1] + (p[0] / w + .5) * 94)
    tone = lambda p, f: tuple(min(1, b * q) for b, q in zip(fine.aim / fine.clouds.at(fine.AT[0] + (p[1] / h + .5) * 126, fine.AT[1] + (p[0] / w + .5) * 94), rgb(f)))
    at = lambda p, y: V((p[0], y, p[1] + h / 2))
    mid = (w * .04, -h * .03)
    half = [((p[0] + mid[0]) / 2, (p[1] + mid[1]) / 2) for p in inner]
    for i in range(n):
        j = (i + 1) % n
        out = V((rim[i][0], -.05, rim[i][1])).normalized()
        m.face([at(rim[i], .004), at(rim[j], .004), at(inner[j], -.0035), at(inner[i], -.0035)], [uv(rim[i]), uv(rim[j]), uv(inner[j]), uv(inner[i])], [tone(rim[i], times(k, .93)), tone(rim[j], times(k, .93)), tone(inner[j], k), tone(inner[i], k)], 60)
        q = m.rng.uniform(.99, 1.012)
        if i % 2 == 0:
            j2 = (i + 2) % n
            m.face([at(inner[i], -.0035), at(inner[j], -.0035), at(half[j], -.004), at(half[i], -.004)], [uv(inner[i]), uv(inner[j]), uv(half[j]), uv(half[i])], [tone(inner[i], k), tone(inner[j], k), tone(half[j], times(k, q)), tone(half[i], k)], 60)
            m.face([at(half[i], -.004), at(half[j], -.004), at(half[j2], -.004), at(mid, -.004)], [uv(half[i]), uv(half[j]), uv(half[j2]), uv(mid)], [tone(half[i], k), tone(half[j], times(k, q)), tone(half[j2], k), tone(mid, k)], 60)
        else:
            m.face([at(inner[i], -.0035), at(inner[j], -.0035), at(half[j], -.004), at(half[i], -.004)], [uv(inner[i]), uv(inner[j]), uv(half[j]), uv(half[i])], [tone(inner[i], k), tone(inner[j], k), tone(half[j], k), tone(half[i], times(k, q))], 60)


@model("plasterCloud", "Putzschatten", "Cloud in old plaster", "plaster", [1.9, 1.5, .010], variants=4, tris=(60, 160))
def plaster_cloud(m, v):
    """Old lime paint is never one colour over a whole wall: some places stay damp longer, some were painted
    over. Large soft differences of a few per cent, seen from across the street."""
    free(m)
    m.shade = 0
    w, h, d = 1.9, 1.5, .010
    a, b = m.rng.random() * 6, m.rng.random() * 6
    deep = (-.075, -.045, -.06, -.09)[v]

    def colour(x, z):
        u, t = x / (w / 2), (z / h - .5) * 2
        r = math.sqrt(u * u + t * t) * (1 + .18 * math.sin(math.atan2(t, u) * 3 + a) + .10 * math.sin(math.atan2(t, u) * 5 + b))
        r = max(0, min(1, (1 - r) / .75))
        k = r * r * (3 - 2 * r) * deep * (1 + .5 * math.sin(x * 5 + a) * math.sin(z * 6 + b))
        return (1 + k * .9, 1 + k, 1 + k * 1.2)

    n = 8
    skin_sheet(m, w, h, d, [-w / 2 + w * i / n for i in range(n + 1)], [h * i / 5 for i in range(6)], colour, picture=Broad(w, w / n))


HOLES = (                                       # outline of the place where the plaster is gone, metres from the middle
    ((-.31, -.05), (-.22, -.17), (-.06, -.20), (.07, -.27), (.20, -.22), (.31, -.10), (.28, .03), (.16, .09), (.10, .20), (-.05, .24), (-.17, .15), (-.27, .10)),
    ((-.24, -.20), (-.10, -.26), (.05, -.21), (.14, -.12), (.27, -.10), (.33, .02), (.22, .12), (.07, .10), (-.02, .17), (-.14, .25), (-.24, .14), (-.20, -.02)),
)


@model("plasterLoss", "Putzschaden", "Broken plaster, rim", "plaster", [1.0, .8, .026], variants=2, tris=(60, 260))
def plaster_loss(m, v):
    """Plaster that has come loose and fallen off. Before it falls it stands hollow off the wall: the rim swells
    12 mm forwards, then breaks off. The stones in the hole are the model `lossStones`."""
    free(m)
    m.shade = 0
    w, h, d = 1.0, .8, .026
    look = Fine(.20, .30)
    reach = (0, .02, .035, .16, .27)            # way from the hole outwards on the picture
    hole = [V((x, 0, z + h / 2)) for x, z in HOLES[v]]
    fine = []
    for p, q in zip(hole, hole[1:] + hole[:1]):
        fine += [p, p.lerp(q, .5) + V((m.vary(.016), 0, m.vary(.016)))]
    n = len(fine)
    mid = V((0, 0, h / 2))
    front, back = -d / 2, d / 2

    def out(p, k):
        """The point on the way from the hole to the border of the model; k = 1 is the border."""
        q = p - mid
        t = min((w / 2) / max(1e-6, abs(q.x)), (h / 2) / max(1e-6, abs(q.z)))
        return p.lerp(mid + q * t, k)

    rings = [([p + V((0, back * .9, 0)) for p in fine], .62), ([p + V((0, front + .004, 0)) for p in fine], 1.04), ([out(p, .05) + V((0, front, 0)) for p in fine], 1.02),
             ([out(p, .62) + V((0, front + .004, 0)) for p in fine], (.965, .96, .945)), ([out(p, 1) + V((0, back, 0)) for p in fine], 1)]
    for r, ((a, ta), (b, tb)) in enumerate(zip(rings, rings[1:])):
        for i in range(n):
            k = (i + 1) % n
            pts = [a[k], a[i], b[i], b[k]]
            at = [(x * .20 / 3, reach[r + y]) for x, y in ((i + 1, 0), (i, 0), (i, 1), (i + 1, 1))]
            normal = [((mid - p).normalized() * .8 + V((0, -.5, 0))).normalized() if r == 0 else V(F) for p in pts]
            m.face(pts, [look.uv(*q) for q in at], [look.tone(*q, f) for q, f in zip(at, (ta, ta, tb, tb))], normals=normal)


@model("lossStones", "Mauerwerk im Putzschaden", "Masonry behind broken plaster", "stone", [.78, .62, .024], variants=2, tris=(60, 620))
def loss_stones(m, v):
    """What was under the plaster: small rubble in lime mortar, still with crumbs of plaster on it."""
    m.ground, m.shade, m.reach = False, .5, .05
    w, h, d = .78, .62, .024
    front = -d / 2
    with m.part("mortar"):
        bed = front + .010
        ring = [V((x, bed, z)) for x, z in ((-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h))]
        back = [p + V((0, d - .010, 0)) for p in ring]
        win = m.window("plaster", 60, h)
        m.flat(ring, win, (.52, .48, .41), along=X)
        m.flat(back[::-1], win, .3, along=X)
        for i in range(4):
            k = (i + 1) % 4
            m.flat([back[i], back[k], ring[k], ring[i]], win, .3, along=ring[k] - ring[i])
    z = .004
    n = 0
    for r, high in enumerate((.115, .15, .10, .135, .10)):
        x = -w / 2 + .004
        while x < w / 2 - .05:
            wide = min(m.rng.uniform(.11, .24), w / 2 - .004 - x)
            if w / 2 - .004 - x - wide < .07:
                wide = w / 2 - .004 - x
            with m.part(f"stone.{n}"):
                g = .007
                x0, x1, z0, z1 = x + g, x + wide - g, z + g, z + high - g
                top = front + m.rng.random() * .004
                c = .018
                o = [(x0 + c * m.rng.random(), z0), (x1 - c * m.rng.random(), z0 + .008 * m.rng.random()), (x1, z0 + c), (x1 - .006 * m.rng.random(), z1 - c * m.rng.random() * 1.6), (x1 - c, z1), (x0 + c * m.rng.random() * 1.5, z1 - .008 * m.rng.random()), (x0, z1 - c), (x0 + .005, z0 + c)]
                low = [V((a, bed + .002, b)) for a, b in o]
                mid = V(((x0 + x1) / 2, 0, (z0 + z1) / 2))
                high_ = [V((mid.x + (p.x - mid.x) * .90, top + m.vary(.0015), mid.z + (p.z - mid.z) * .86)) for p in low]
                bedc = times(((.95, .90, .82), (.86, .84, .80), (.98, .90, .78), (.80, .80, .79))[m.rng.randrange(4)], m.rng.uniform(.85, 1.02))
                win = m.window("stone", 90, high)
                face = [win.uv(p.x - x0, p.z - z0) for p in high_]
                centre = V((mid.x, top - .002, mid.z))
                for i in range(8):
                    k = (i + 1) % 8
                    m.face([centre, high_[i], high_[k]], [win.uv(mid.x - x0, mid.z - z0), face[i], face[k]], [times(bedc, 1.03), bedc, bedc], 40)
                    m.face([low[i], low[k], high_[k], high_[i]], [win.uv(low[i].x - x0 + .02, low[i].z - z), win.uv(low[k].x - x0 + .02, low[k].z - z), face[k], face[i]], [times(bedc, .62)] * 2 + [bedc] * 2, 40)
            m.joint(f"stone.{n}", "mortar")
            n += 1
            x += wide
        z += high


@model("shutterDog", "Ladenhalter", "Shutter holdback", "wall", [.030, .125, .085], axis="y", variants=2, tris=(40, 260))
def shutter_dog(m, v):
    """Iron catch beside an open shutter: a spike in the wall, and on it a tongue that swings. Its heavy lower
    end keeps it upright, so that it holds the edge of the leaf until somebody turns it."""
    m.ground, m.shade, m.reach = False, .5, .05
    iron = (.25, .235, .215)
    with m.part("spike"):
        pole(m, [(0, .0425, .062), (0, -.0385, .062)], .0055, "ironWorn", 110, sides=6, cap="ironWorn", tone=iron)
    with m.part("tongue"):
        shape = (((-.006, .125), (-.011, .100), (-.007, .070), (-.010, .060), (-.008, .040), (-.014, .020), (-.009, .0), (.009, .0), (.014, .020), (.008, .040), (.010, .060), (.007, .070), (.011, .100), (.006, .125)),
                 ((-.004, .125), (-.014, .112), (-.008, .090), (-.009, .060), (-.006, .045), (-.006, .020), (-.015, .0), (.015, .0), (.006, .020), (.006, .045), (.009, .060), (.008, .090), (.014, .112), (.004, .125)))[v]
        y0, y1 = -.0425, -.0365
        face, back = [V((x, y0, z)) for x, z in shape], [V((x, y1, z)) for x, z in shape]
        k = len(shape)
        win = m.window("ironWorn", 110, .03)
        for i in range(k // 2 - 1):             # bands from side to side
            a, b = i, k - 1 - i
            m.flat([face[a], face[a + 1], face[b - 1], face[b]], win, times(iron, 1.15), along=Z)
            m.flat([back[b], back[b - 1], back[a + 1], back[a]], win, times(iron, .6), along=Z)
        for i in range(k):
            q = (i + 1) % k
            m.flat([face[q], face[i], back[i], back[q]], win, times(iron, 1.35), along=face[q] - face[i])
    with m.part("head"):
        nail(m, (0, -.0425 + .0006, .062), F, .008, "ironWorn", times(iron, 1.5))
    m.joint("*", "*")


def louvres(m, v):
    """Shutter with slats: lets air through and keeps the sun out. Two stiles, three rails, slats at 40 degrees
    that overlap, so that nobody looks through. Hung on two angle straps. Both sides are seen."""
    from pieces import joinery as j
    m.ground = False
    m.reach, m.shade, m.calm = .05, 1.0, 1.0
    seed, worn = (3.3, 8.8)[v], (.35, .8)[v]
    W, H = .45, 1.25
    f, b = -.0165, .0165

    def paint(p):
        low = j.clamp((.55 - p.z) / .5)
        t = j.mix(j.GREEN, j.CHALKY, .25 + .42 * low * worn + .22 * j.drift(p * 1.3, seed))
        return j.times(j.mix(t, j.BARE, .28 * worn * j.clamp(1 - p.z / .12)), j.mix(1, (.86, .84, .78), j.clamp(1 - p.z / .10)))

    st = .062
    c = .003
    for name, k in (("l", -1), ("r", 1)):
        with m.part(f"stile.{name}"):
            x0, x1 = sorted((k * W / 2, k * (W / 2 - st)))
            o = [(x0, f + c), (x0 + c, f), (x1 - c, f), (x1, f + c), (x1, b - c), (x1 - c, b), (x0 + c, b), (x0, b - c)]
            j.stick(m, "z", o, [0, .12, .4, .8, H], lambda p, q: j.times(paint(p), 1 if q in (1, 5) else .86), density=80, ends=(True, True))
    x0, x1 = -W / 2 + st, W / 2 - st
    rails = ((.004, .100), (.555 + .03 * v, .625 + .03 * v), (H - .078, H - .002))
    for n, (z0, z1) in enumerate(rails):
        with m.part(f"rail.{n}"):
            j.stick(m, "x", [(f + .001, z0), (b - .001, z0), (b - .001, z1), (f + .001, z1)], [x0 + .0005, 0, x1 - .0005], lambda p, q: j.times(paint(p), .97 if q in (1, 3) else .8), density=80)
    for n, (a, e) in enumerate(((rails[0][1], rails[1][0]), (rails[1][1], rails[2][0]))):
        count = round((e - a) / .047)
        step = (e - a) / count
        for i in range(count):
            z = a + step * (i + .5)
            with m.part(f"slat.{n}.{i}"):       # front edge low, back edge high; only three sides can be seen
                up, t = .0265, .0035
                o = [(f + .004, z - up - t), (b - .004, z + up - t), (b - .004, z + up + t), (f + .004, z - up + t)]
                worn_ = j.times(paint(V((.1, 0, z))), .93 + m.vary(.05))
                j.stick(m, "x", o, [x0 + .0005, x1 - .0005], lambda p, q: j.times(worn_, (.62, .95, .92, 1.08)[q]), density=90)
    for n, z in enumerate((.050, H - .040)):    # angle straps: one arm on the rail, one on the stile
        for side, y, out in (("front", f, -1), ("back", b, 1)):
            j.strap(m, f"{side}.{n}", -W / 2 + .004, -.02, z, y, out, half=(.0145, .0100), nails=[-.195, -.10, -.045], thick=.0035, tone=.78, **({"eye": (.0048, .026)} if out < 0 else {}))
    m.joint("*", "*")


def mirror(m):
    """Left becomes right."""
    for f in m.faces:
        f.points = [V((-p.x, p.y, p.z)) for p in f.points][::-1]
        f.uvs, f.tones = f.uvs[::-1], f.tones[::-1]
        if f.normals:
            f.normals = [V((-n.x, n.y, n.z)) for n in f.normals][::-1]


@model("shutterPin", "Ladenkloben", "Shutter hook", "wall", [.013, .060, .060], axis="y", tris=(20, 120))
def shutter_pin(m, v):
    """Hook on which a shutter hangs: a spike driven into the surround, the pin stands up in the eye of the strap."""
    m.ground, m.shade, m.reach = False, .5, .05
    with m.part("pin"):
        pole(m, [(0, -.022, 0), (0, -.022, .060)], .0052, "ironWorn", 110, sides=6, cap="ironWorn", tone=(.27, .25, .22))
    with m.part("spike"):
        pole(m, [(0, -.022, .010), (0, .030, .010)], [.0075, .0068], "ironWorn", 110, sides=6, cap="ironWorn", tone=(.24, .225, .20))
    m.joint("*", "*")

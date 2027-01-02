# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Outside the house: piles and posts of bridges and landing stages, the stones of a brook, clods and
vegetables of a field, and the small things people leave in front of their doors."""

import math

import bmesh

from pieces.timber import TINTS, WOODS, bark_fine, lumber, pot, sawn_end, skin, spike, times, upright
from toolkit.craft import circle, lathe, nail, pole, timber
from toolkit.finish import model
from toolkit.layout import CELLS, HEIGHT, LEAVES_TOP, WIDTH
from toolkit.model import TAU, V, rgb

UP = V((0, 0, 1))
IRON = (.125, .125, .13)            # painted or rusted black iron on the strip `paint`
ZINC = (.50, .52, .53)
GREEN, BLUE, RED, CREAM = (.10, .16, .12), (.16, .22, .28), (.22, .070, .052), (.72, .67, .55)


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(p + (q - p) * t for p, q in zip(rgb(a), rgb(b)))


def polar(azimuth, rise):
    a, b = math.radians(azimuth), math.radians(rise)
    return V((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)))


def net(m, rows, cell, tone=1.0, normal=None, crop=(0, 1), tall=(0, 1), flip=False, smooth=0):
    """A leaf picture on a bent net of points; rows from the stem to the tip, each from left to right."""
    cx, cy, n = CELLS[cell][0]
    x0, x1 = (crop[1], crop[0]) if flip else crop
    r, c = len(rows), len(rows[0])
    at = lambda i, j: ((cx + .5 + (n - 1) * (x0 + (x1 - x0) * j / (c - 1))) / WIDTH, 1 - (LEAVES_TOP + cy + .5 + (n - 1) * (1 - tall[0] - (tall[1] - tall[0]) * i / (r - 1))) / HEIGHT)
    value = tone if callable(tone) else (lambda i, j: tone)
    for i in range(r - 1):
        for j in range(c - 1):
            k = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            pts = [V(rows[a][b]) for a, b in k]
            uv, t = [at(a, b) for a, b in k], [rgb(value(a, b)) for a, b in k]
            keep = [q for q in range(4) if (pts[q] - pts[(q + 1) % 4]).length > 1e-5]
            pts, uv, t = [pts[q] for q in keep], [uv[q] for q in keep], [t[q] for q in keep]
            if normal:                                      # the front has to look to where the light comes from
                mid = sum(pts, V()) / len(pts)
                if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(normal(mid)) < 0:
                    pts, uv, t = pts[::-1], uv[::-1], t[::-1]
            m.face(pts, uv, t, smooth, [normal(p) for p in pts] if normal else None)


def slab_(m, a, b, strip, tone, density=80):
    """A plain box from corner a to corner b."""
    (x0, y0, z0), (x1, y1, z1) = a, b
    p = [V((x, y, z)) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    sides = {"f": (0, 1, 5, 4), "k": (3, 2, 6, 7), "l": (2, 0, 4, 6), "r": (1, 3, 7, 5), "t": (4, 5, 7, 6), "d": (2, 3, 1, 0)}
    long = V((1, 0, 0)) if x1 - x0 >= max(y1 - y0, z1 - z0) else V((0, 0, 1)) if z1 - z0 >= y1 - y0 else V((0, 1, 0))
    for k, i in sides.items():
        pts = [p[j] for j in i]
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
        span = sorted(((pts[1] - pts[0]).length, (pts[2] - pts[1]).length))[0]
        m.flat(pts, m.window(strip, density, span), tone(k) if callable(tone) else tone, along=long if abs(long.dot(n)) < .9 else pts[1] - pts[0])


# ---- piles and posts ---------------------------------------------------------------------------------

def grey(strip, k=1.0):
    """Silver grey wood (see WOODS in timber.py); the kits multiply it with 1.8."""
    return times(WOODS["grey"][strip], k)


@model("deckPlank", "Bohle", "Deck plank", "timber", [2, .05, .2], variants=6, collider="box", tris=(40, 100))
def deck_plank(m, v):
    # Larch, 5 x 20 cm, two nails at every bearing. Rain and boots take the soft wood away: the upper edges are round,
    # the ends darker, because they drink the water. Three grains: straight, straight with knots, a wilder one.
    m.ground = False
    m.reach = .15
    strip = ("barkFine", "paint", "barkFine", "paint", "barkFine", "paint")[v]
    start = {1: [(190, 0), (330, 0), (20, 0), (410, 0)], 3: [(290, 0), (60, 0), (440, 0), (180, 0)], 5: [(470, 0), (110, 0), (250, 0), (30, 0)]}.get(v) or bark_fine(v)
    crack = {1: (1, 1, .62, .0026, .016), 4: (1, 0, .30, .0030, .020)}.get(v)
    chip = {2: (1, 0, (.030, .020)), 5: (0, 1, (.024, .018))}.get(v)
    twist = ((.012, -.008), (-.010, .012), (.006, .010), (-.014, .004), (.010, .010), (-.006, -.012))[v]
    lumber(m, "plank", 2, .049, .199, "grey", strip, start, worn=(.007, .006, None, None), crack=crack, chip=chip, twist=twist, lean=((.02, -.01), (-.03, .01), (.01, .03), (-.01, -.02), (.025, .0), (.0, -.03))[v],
           tone=((.80, 1, .97, .84), (.84, .96, 1, .78), (.78, .93, .96, .82), (.82, 1, .95, .80), (.86, .98, 1.0, .80), (.80, .96, .93, .84))[v], flip=v in (2, 3, 5), pith=((.03, -.09), (-.02, .07), (.05, -.06), (-.04, -.10), (.01, .08), (.02, -.07))[v])
    for k, (x, y) in enumerate((((.060, -.060), (.074, .058), (1.944, -.064), (1.930, .052)), ((.072, -.066), (.058, .050), (1.936, -.050), (1.948, .066)), ((.064, -.050), (.050, .064), (1.926, -.066), (1.940, .058)))[v % 3]):
        turn = twist[0] * .9 if x < 1 else twist[1] * .9
        with m.part(f"nail.{k}"):
            spike(m, (x, y, .0240 + y * turn), (0, 0, 1), .0062, (.34, .26, .21))
    m.joint("nail.*", "plank")


@model("greyBoard", "Verwittertes Brett", "Weathered board", "timber", [1.8, .03, .14], variants=4, tris=(40, 100))
def grey_board(m, v):
    # Boards of railings, braces and gravel boards: 3 x 14 cm, two nails at every end.
    m.ground = False
    m.reach = .15
    strip = ("barkFine", "paint", "barkFine", "paint")[v]
    start = {1: [(200, 8), (420, 4), (60, 6), (300, 2)], 3: [(100, 2), (350, 8), (240, 0), (480, 6)]}.get(v) or bark_fine(v, 3)
    lumber(m, "board", 1.8, .0292, .139, "grey", strip, start, worn=(.004, .004, None, None), crack=(1, 1, .40, .0022, .012) if v == 2 else None, twist=((.01, -.01), (-.02, .01), (.01, .02), (-.01, -.01))[v],
           tone=((.84, 1, .96, .86), (.88, .97, 1, .82), (.82, .94, .97, .86), (.86, 1, .96, .84))[v], under=.92, flip=v in (1, 2), keep=.23, density=84, pith=((.02, -.06), (-.03, .05), (.04, -.05), (-.02, -.08))[v])
    for k, (x, y) in enumerate((((.040, -.040), (.052, .036), (1.758, -.038), (1.748, .040)), ((.050, -.036), (.040, .042), (1.750, -.042), (1.760, .034)))[v % 2]):
        with m.part(f"nail.{k}"):
            spike(m, (x, y, .0142 + y * (.01, -.01)[x > 1] * (1, -1, 1, -1)[v]), (0, 0, 1), .0056, (.34, .26, .21))
    m.joint("nail.*", "board")


@model("greyBeam", "Verwitterter Balken", "Weathered beam", "timber", [2.2, .16, .16], variants=3, collider="box", tris=(60, 130))
def grey_beam(m, v):
    # Main and cross beams of bridge and jetty, hand rails. Drying cracks start at the end grain.
    m.ground = False
    m.reach = .2
    strip = ("barkFine", "paint", "barkFine")[v]
    lumber(m, "beam", 2.2, .159, .159, "grey", strip, [(70, 0), (300, 0), (190, 0), (430, 0)] if v == 1 else bark_fine(v, 7), worn=((.010, .008, .007, .009), (.007, .010, .009, .006), (.009, .009, .006, .008))[v],
           crack=((2, 1, .42, .0030, .020), (1, 0, .55, .0028, .018), None)[v], chip=(None, None, (1, 0, (.026, .018)))[v], wane=(None, 2, None)[v], rough=.0016, keep=.25, tone=((.82, 1, .96, .86), (.86, .96, 1, .82), (.80, .94, .97, .84))[v],
           under=.84, flip=v == 2, pith=((.02, .01), (-.015, .02), (.01, -.02))[v], rings=(6, 6))


def trunk_piece(m, n, line, strip, density, tone, smooth=45, flat=()):
    rings = []
    # the same outline in every variant: the wet and the dry half of a pile have to meet
    lump = [(1.03, .975, 1.01, 1.04, .98, .965, 1.02, .99, 1.035, .96, 1.0)[j] for j in range(n)]
    for z, r, x, y in line:
        rings.append([V((p * lump[j] + x, q * lump[j] + y, z)) for j, (p, q) in enumerate(circle(n, r))])
    skin(m, rings, [list(range(n))], strip, density, lambda i, j, s: tone(i), smooth=smooth, axis=2, loose=strip if strip in ("bark", "barkFine") else None)
    return rings


@model("pile", "Pfahl", "Pile", "timber", [.25, 2, .25], axis="y", variants=3, collider="box", tris=(50, 160))
def pile(m, v):
    # Larch or oak trunk without bark, 20 to 25 cm, driven in. Silver grey above, darker towards the water.
    m.ground = False
    m.reach = .2
    k = (1, .90, 1.06)[v]
    line = [(0, .120, 0, 0), (.5, .120, 0, 0), (1.2, .1195, 0, 0), (1.99, .119, 0, 0), (2.0, .117, 0, 0)]
    with m.part("pile"):
        rings = trunk_piece(m, 10, line, "barkFine", 84, lambda i: times(grey("barkFine", k), (.62, .84, 1, .96, .9)[i]))
        sawn_end(m, rings[-1], sum(rings[-1], V()) / 10 + V((.012, -.008, 0)), tone=grey("wood", .9 * k))
        m.cap(rings[0][::-1], tone=.3)


@model("pileWet", "Pfahl im Wasser", "Pile in water", "timber", [.25, 2, .25], axis="y", variants=2, collider="box", tris=(50, 160))
def pile_wet(m, v):
    # Between the tides: black and slimy, a green band at the upper edge where the sun still reaches the weed.
    m.ground = False
    m.reach = .2
    line = [(0, .120, 0, 0), (1.0, .120, 0, 0), (1.55, .120, 0, 0), (1.86, .120, 0, 0), (1.99, .120, 0, 0), (2.0, .1198, 0, 0)]
    shades = ((.17, .18, .15), (.20, .22, .17), (.24, .27, .18), (.36, .41, .24), (.60, .61, .56), (.62, .62, .60))
    with m.part("pile"):
        rings = trunk_piece(m, 10, line, "barkFine", 84, lambda i: times(grey("barkFine", (1, .9)[v]), shades[i]))
        m.cap(rings[-1], tone=.3)
        m.cap(rings[0][::-1], tone=.2)


@model("mooringPost", "Haltepfahl", "Mooring post", "timber", [.25, 1.3, .25], axis="y", variants=2, collider="box", tris=(80, 260))
def mooring_post(m, v):
    # Head bevelled so that water runs off; a hand's breadth below it the ropes have worn a groove.
    m.ground = False
    m.reach = .2
    k = (.95, 1.04)[v]
    line = [(0, .1175, 0, 0), (.6, .1185, 0, 0), (.98, .117, 0, 0), (1.03, .108, 0, 0), (1.10, .108, 0, 0), (1.15, .118, 0, 0), (1.255, .117, 0, 0), (1.3, .082, 0, 0)]
    with m.part("post"):
        rings = trunk_piece(m, 11, line, "barkFine", 84, lambda i: times(grey("barkFine", k), (.8, 1, .98, .72, .72, 1, 1.0, 1.0)[i]), smooth=35)
        sawn_end(m, rings[-1], sum(rings[-1], V()) / 11 + V((.01, .006, 0)), tone=grey("wood", .95 * k))
        m.cap(rings[0][::-1], tone=.3)


def bolt(m, at, r=.016):
    """Washer and nut of a coach bolt, on a face that looks towards -Y."""
    at = V(at)
    for q, y in ((r * 1.45, .004), (r * .8, .013)):
        front = [at + V((x, -y, z)) for x, z in circle(6, q)]
        back = [at + V((x, .002, z)) for x, z in circle(6, q)]
        m.loft([[V((x, .0, z)) for x, z in ()] or back, front], "ironWorn", 150, tone=(.30, .24, .19))
        m.cap(front, "ironWorn", 150, (.37, .30, .25))


@model("railPost", "Geländerpfosten aus Holz", "Wooden railing post", "timber", [.11, 1.4, .11], axis="y", variants=3, collider="box", tris=(60, 200))
def rail_post(m, v):
    # 11 x 11 cm, bolted to the outside of the main beam with two coach bolts. The head is square: the hand rail lies on it.
    m.ground = False
    m.reach = .25
    strip = ("barkFine", "paint", "barkFine")[v]
    lumber(m, "post", 1.4, .1085, .1085, "grey", strip, [(40, 10), (230, 14), (350, 6), (480, 12)] if v == 1 else bark_fine(v, 5), put=upright, worn=(.007, .008, .006, .009), keep=.19, rough=.0014, lean=(0, 0),
           tone=((.78, .97, 1, .96), (.80, 1, .96, .94), (.76, .92, .97, .95))[v], under=1, crack=(3, 1, .44, .0026, .016) if v == 2 else None, flip=v == 1)
    for k, z in enumerate((.060, .150)):
        with m.part(f"bolt.{k}"):
            bolt(m, (m.vary(.008), -.0535, z))
    m.joint("bolt.*", "post")


def bevelled_head(m, w, c, e, z0, z1, tone):
    """Four slopes: the rain runs off and the end grain stays dry."""
    low = [V((w, -w + c, z0)), V((w, w - c, z0)), V((w - c, w, z0)), V((-w + c, w, z0)), V((-w, w - c, z0)), V((-w, -w + c, z0)), V((-w + c, -w, z0)), V((w - c, -w, z0))]
    top = [V((e, -e, z1)), V((e, e, z1)), V((-e, e, z1)), V((-e, -e, z1))]
    for k in range(4):
        a, b, d = low[2 * k], low[2 * k + 1], low[2 * k - 1]
        g = m.window("wood", 90, .12)
        m.flat([a, b, top[(k + 1) % 4], top[k]], g, times(tone, 1.03), along=(0, 0, 1))
        m.flat([d, a, top[k]], g, times(tone, .95), along=(0, 0, 1))
    m.flat(top, m.window("wood", 90, .05), times(tone, .9))


@model("newelPost", "Endpfosten", "Newel post", "timber", [.15, 1.6, .15], axis="y", variants=3, collider="box", tris=(60, 260))
def newel_post(m, v):
    # Strong post where a railing ends. 0, 1 with a bevelled head and bolts at the foot; 2 plain, for fences.
    m.ground = v == 2
    m.reach = .25
    if v == 2:
        m.grime = (.22, (.62, .60, .50))
    w = .0735
    strip, k = ("barkFine", "paint", "barkFine")[v], (1, .94, .97)[v]
    colour = grey(strip, k)
    with m.part("post"):
        ring = lambda z: [V((x * w, y * w, z)) for x, y in ((1, -.84), (1, .84), (.84, 1), (-.84, 1), (-1, .84), (-1, -.84), (-.84, -1), (.84, -1))]
        loops = [ring(0), ring(.30), ring(1.24), ring(1.535)]
        skin(m, loops, [[j, j + 1] for j in (0, 2, 4, 6)], strip, 84, lambda i, j, s: times(colour, (.80, .97, 1, .98)[i] * (1.08 if s % 2 else 1)), axis=2, flip=v == 1,
             start=[(40, 6), (230, 10), (350, 2), (480, 8)] if v == 1 else bark_fine(v, 2), whole=True)
        m.cap(loops[0][::-1], tone=.3)
        bevelled_head(m, w, .01176, .02, 1.535, 1.6, grey("wood", k))
    if v < 2:
        for q, z in enumerate((.055, .160)):
            with m.part(f"bolt.{q}"):
                bolt(m, (m.vary(.01), -w, z), .018)
        m.joint("bolt.*", "post")


@model("fencePost", "Zaunpfosten", "Fence post", "timber", [.1, 1.3, .1], axis="y", variants=4, collider="box", tris=(50, 110))
def fence_post(m, v):
    # 10 x 10 cm, a good hand higher than the slats. 0, 1 four slopes; 2, 3 one slope that sheds the rain to the back.
    m.grime = (.20, (.62, .62, .52))
    m.reach = .2
    w = .0490
    strip = ("barkFine", "paint", "barkFine", "paint")[v]
    k = (1, .95, .92, 1.03)[v]
    colour = grey(strip, k)
    place = {1: [(70, 6), (250, 12), (380, 2), (500, 10)], 3: [(160, 4), (320, 0), (440, 10), (20, 6)]}.get(v) or bark_fine(v, 11)
    top = 1.265 if v < 2 else 1.255
    c = .006
    with m.part("post"):
        def ring(z, slope=0.0, k=1.0):
            return [V((x * k + m.vary(.0008), y * k + m.vary(.0008), z + y * slope)) for x, y in ((w, -w + c), (w, w - c), (w - c, w), (-w + c, w), (-w, w - c), (-w, -w + c), (-w + c, -w), (w - c, -w))]
        loops = [ring(0), ring(.30), ring(1.10), ring(top, 0 if v < 2 else -.45)]
        skin(m, loops, [[j, j + 1] for j in (0, 2, 4, 6)], strip, 84, lambda i, j, s: times(colour, (.78, .96, 1, .95)[i] * (1.07 if s % 2 else 1)), axis=2, flip=v % 2 == 1, start=place, whole=True)
        if v < 2:
            e, peak = (.014, .010)[v], 1.3
            head = loops[-1]
            tip = [V((e, -e, peak)), V((e, e, peak)), V((-e, e, peak)), V((-e, -e, peak))]
            g = m.window("wood", 90, .09)
            for q in range(4):
                a, b, d = head[2 * q], head[2 * q + 1], head[2 * q - 1]
                m.flat([a, b, tip[(q + 1) % 4], tip[q]], g, grey("wood", 1.03 * k), along=(0, 0, 1))
                m.flat([d, a, tip[q]], g, grey("wood", .95 * k), along=(0, 0, 1))
            m.flat(tip, g, grey("wood", .9 * k))
        else:
            sawn_end(m, loops[-1], sum(loops[-1], V()) / 8 + V((.008, .006, -.0027)), tone=grey("wood", .94 * k))
        m.cap(loops[0][::-1], tone=.3)


# ---- brook ---------------------------------------------------------------------------------------------

def boulder(m, size, seed, moss=0.0, wet=.38, strip="stone", tone=(.86, .85, .82), cuts=2):
    """A stone the water has rolled: a ball pressed flat, a few worn faces, soft edges. Dark and wet at the foot."""
    import mathutils
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    rng = m.rng
    faces = [(V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-.1, 1))).normalized(), rng.uniform(.66, .84)) for _ in range(cuts + 3)]
    for p in bm.verts:
        d = p.co.normalized()
        r = 1 + .16 * mathutils.noise.noise(d * 1.3 + V((seed * 3.1, 0, 0))) + .05 * mathutils.noise.noise(d * 3.4 + V((0, seed * 2.3, 0)))
        for n, far in faces:                                    # worn flat where it lay
            k = d.dot(n) * r
            if k > far:
                r *= (far + (k - far) * .25) / k
        p.co = d * r
        p.co.z = max(p.co.z, -.62)
    bmesh.ops.dissolve_limit(bm, angle_limit=.16, verts=bm.verts[:], edges=bm.edges[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    lo = V([min(p.co[k] for p in bm.verts) for k in range(3)])
    hi = V([max(p.co[k] for p in bm.verts) for k in range(3)])
    full = V((size[0], size[2], size[1]))
    put = lambda q: V([((q[k] - lo[k]) / (hi[k] - lo[k]) - (.5 if k < 2 else 0)) * full[k] for k in range(3)])

    def shade(p):
        h = p.z / full.z
        c = times(tone, .94 + .10 * mathutils.noise.noise(p * 9))
        rim = math.exp(-((h - wet) / .10) ** 2)
        c = mix(times(c, (.43, .43, .40)), c, (h - wet + .05) / .14)
        c = mix(c, (.40, .44, .27), rim * .55)
        return mix(c, (.50, .56, .28), moss * max(0, (h - .62) / .25))

    axes = ((V((0, 1, 0)), V((0, 0, 1))), (V((1, 0, 0)), V((0, 0, 1))), (V((1, 0, 0)), V((0, 1, 0))))
    windows = [m.window(strip, 62, .42) for _ in range(3)]
    for f in bm.faces:
        pts = [put(q.co) for q in f.verts]
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        if n.length < 1e-9:
            continue
        k = max(range(3), key=lambda a: abs(n[a]))
        a, b = axes[k]
        m.face(pts, [windows[k].uv(p.dot(a) + 2, p.z if k < 2 else p.y + full[1] / 2) for p in pts], [shade(p) for p in pts], 55)
    bm.free()


@model("brookStone", "Bachstein", "Brook stone", "stone", [[.42, .24, .32], [.38, .20, .34], [.46, .22, .30], [.34, .26, .30]], variants=4, collider="box", tris=(50, 320))
def brook_stone(m, v):
    m.reach, m.shade = .2, .6
    boulder(m, ([.42, .24, .32], [.38, .20, .34], [.46, .22, .30], [.34, .26, .30])[v], v + 1.7, (.0, .9, .3, .0)[v], tone=((.84, .84, .83), (.80, .79, .74), (.94, .90, .82), (.70, .72, .74))[v])


@model("gravelPatch", "Kiesfleck", "Patch of gravel", "stone", [[.54, .050, .46], [.50, .055, .50]], variants=2, tris=(100, 560))
def gravel_patch(m, v):
    # Pebbles of 3 to 11 cm as the water has sorted them, lying close together in the middle.
    m.ground, m.shade = False, .5
    m.reach = .06
    done = []
    tries = 0
    while len(done) < 34 and tries < 6000:
        tries += 1
        r = m.rng.uniform(.018, .030) if len(done) > 9 else m.rng.uniform(.034, .052)
        a, d = m.rng.random() * TAU, m.rng.random() ** .75
        x, y = math.cos(a) * d * (.27, .24)[v], math.sin(a) * d * (.22, .25)[v]
        if any((x - p) ** 2 + (y - q) ** 2 < ((r + s) * .98) ** 2 for p, q, s in done):
            continue
        done.append((x, y, r))
    for i, (x, y, r) in enumerate(done):
        n = 6 if r > .033 else 4
        tone = m.rng.choice(((.80, .79, .77), (.62, .63, .64), (.94, .90, .82), (.72, .66, .58), (.52, .54, .55)))
        turn, flat = m.rng.random() * TAU, m.rng.uniform(.62, .92)
        h = r * m.rng.uniform(.75, 1.05)
        ring = lambda q, z: [V((x + math.cos(turn) * a * q * r - math.sin(turn) * b * q * r * flat, y + math.sin(turn) * a * q * r + math.cos(turn) * b * q * r * flat, z)) for a, b in circle(n, 1)]
        low, high, top = ring(.82, 0), ring(1, h * .5), V((x + m.vary(r * .2), y + m.vary(r * .2), h * 1.02))
        w = m.window("stone", 70, .16)
        with m.part(f"pebble.{i}"):
            for j in range(n):
                q = (j + 1) % n
                m.face([low[j], low[q], high[q], high[j]], [w.uv(p.x + 1, p.y + .08 - r + .05) for p in (low[j], low[q], high[q], high[j])], [times(tone, .5)] * 2 + [times(tone, .9)] * 2, 60)
                m.face([high[j], high[q], top], [w.uv(p.x + 1, p.y + .08 - r + .05) for p in (high[j], high[q], top)], [times(tone, .9), times(tone, .9), tone], 60)
    m.loose = ["pebble.*"]


# ---- field ---------------------------------------------------------------------------------------------

@model("clod", "Erdbrocken", "Clod of earth", "stone", [[.134, .08, .12], [.105, .07, .10], [.150, .09, .125]], variants=3, tris=(12, 60))
def clod(m, v):
    # Crumbling lump the plough or the spade has left. Colour of the ground picture `soil`.
    m.ground, m.shade = False, .35
    sx, sz, sy = ([.15, .08, .12], [.11, .07, .10], [.18, .09, .13])[v]
    n = 6
    rows = [[V((math.cos((j + .5 + m.vary(.25)) / n * TAU) * sx / 2 * q * m.rng.uniform(.86, 1.08), math.sin((j + .5 + m.vary(.25)) / n * TAU) * sy / 2 * q * m.rng.uniform(.86, 1.08), z * sz + m.vary(.006) * (z > 0))) for j in range(n)] for q, z in ((.86, 0), (1, .42), (.66, .84))]
    top = V((m.vary(.01), m.vary(.01), sz))
    w = m.window("earth", 70, .20, row=14)
    w.x = (900, 1250, 1500)[v]
    tone = (.80, .82, .86)
    uv = lambda p: w.uv(p.x + .1 + p.z * .4, p.y + .1 + p.z * .2)
    with m.part("clod"):
        for a, b, lo, hi in ((rows[0], rows[1], .55, .85), (rows[1], rows[2], .85, 1.0)):
            for j in range(n):
                q = (j + 1) % n
                pts = [a[j], a[q], b[q], b[j]]
                m.face(pts, [uv(p) for p in pts], [times(tone, lo)] * 2 + [times(tone, hi)] * 2, 20)
        for j in range(n):
            pts = [rows[2][j], rows[2][(j + 1) % n], top]
            m.face(pts, [uv(p) for p in pts], tone, 20)
        pts = rows[0][::-1]
        for j in range(1, n - 1):
            m.face([pts[0], pts[j], pts[j + 1]], [uv(pts[0]), uv(pts[j]), uv(pts[j + 1])], .4)


@model("crumbs", "Krümel", "Crumbs of earth", "stone", [[.41, .046, .35], [.38, .048, .38]], variants=2, tris=(80, 260))
def crumbs(m, v):
    # Small broken lumps of 2 to 7 cm, as a hoe leaves them.
    m.ground, m.shade, m.reach = False, .4, .05
    w = m.window("earth", 60, .22, row=10)
    for i in range(17):
        r = m.rng.uniform(.012, .022) if i > 5 else m.rng.uniform(.024, .036)
        a, d = i * 2.4 + m.vary(.4), ((i + .5) / 17) ** .55
        x, y = math.cos(a) * d * (.24, .22)[v], math.sin(a) * d * (.20, .22)[v]
        tone = m.rng.uniform(.70, .95)
        tone = (tone, tone * 1.02, tone * 1.06)
        n = 5 if r > .024 else 4
        ring = lambda q, z: [V((x + p * q * r * m.rng.uniform(.75, 1.15), y + b * q * r * m.rng.uniform(.75, 1.15), z)) for p, b in circle(n, 1, m.rng.random())]
        low, high, tip = ring(1.1, 0), ring(.95, r * .7), V((x + m.vary(r * .3), y + m.vary(r * .3), r * 1.22))
        uv = lambda p: w.uv(p.x + .5, p.y + .11 + (p.y > .11) * -.1)
        with m.part(f"crumb{i}"):
            for j in range(n):
                q = (j + 1) % n
                m.flat([low[j], low[q], high[q], high[j]], m.window("earth", 60, .05), [times(tone, .6)] * 2 + [tone] * 2)
                m.flat([high[j], high[q], tip], m.window("earth", 60, .05), tone)
    m.loose = ["crumb*"]


def bowl_leaf(m, c, az, length, width, rise, droop, tone, wave=.12, rows_=4):
    """A loose cabbage leaf: rises from the stalk, bowl-shaped, the rim hangs over and is wavy."""
    d, s = polar(az, 0), polar(az + 90, 0)
    rows, p, a = [], V(c), math.radians(rise)
    for k in range(rows_):
        t = k / (rows_ - 1)
        w = width * (.55 + 1.5 * t - 1.25 * t * t) / 1.0 / 2 * 1.25
        cup = width * (.05 + .55 * t * (1 - t))
        rows.append([p + s * w + UP * (cup + m.vary(wave * width * .3)), p + s * w * .5 + UP * cup * .3, p - s * w * .5 + UP * cup * .3, p - s * w + UP * (cup + m.vary(wave * width * .3))])
        p = p + (d * math.cos(a) + UP * math.sin(a)) * length / (rows_ - 1)
        a -= math.radians(droop) / (rows_ - 2)
    c0 = V(c)
    net(m, rows, "crop", lambda i, j: times(tone, (.46, .80, 1.0, 1.02)[i] * (1.0 if j in (1, 2) else .95)), lambda x: ((x - c0) * 1.4 + UP * .35).normalized(), tall=(.10, 1), flip=m.rng.random() < .5)


def cabbage_head(m, c, r, look, tone, wraps=5):
    c, look = V(c), V(look).normalized()
    side = look.cross(V((.2, .97, .1))).normalized()
    front = side.cross(look)
    at = lambda a, b, q: c + (side * math.cos(a) + front * math.sin(a)) * math.sin(b) * q - look * math.cos(b) * q * .88
    outward = lambda x: (x - c).normalized()
    with m.part("ball"):
        k = 7
        for j in range(k):
            a0, a1 = TAU * j / k, TAU * (j + 1) / k
            rows = [[at(a0, b, r * .95), at(a1, b, r * .95)] for b in (1.0, 1.75, 2.45, 3.1)]
            net(m, rows, "crop", lambda i, q: times(tone, (.62, .92, 1.08, 1.10)[i]), outward, crop=(.20 + .03 * j, .36 + .03 * j), tall=(.34, .66))
            a0 = m.rng.random() * TAU
    for i in range(wraps):
        with m.part(f"wrap.{i}"):
            a = a0 + TAU * i / wraps + m.vary(.2)
            top, q = m.rng.uniform(2.3, 3.05), r * (1.0 + .045 * (i % 3))
            rows = []
            for k, t in enumerate((0, .34, .68, 1)):
                b = .35 + (top - .35) * t
                w = 1.05 * (.6, 1, .95, .62)[k] / max(.5, math.sin(b)) ** .6
                lift = q * (1, 1, 1, 1 + (m.rng.uniform(.02, .20)))[k]
                rows.append([at(a + w * g, b, lift * (1.0 + .03 * abs(g))) for g in (1, .5, -.5, -1)])
            g = m.rng.uniform(.84, 1.0)
            net(m, rows, "crop", lambda x, y, g=g: times(tone, g * (.50, .80, 1.0, 1.08)[x]), outward, flip=i % 2 == 0)


CABBAGE = [[.62, .31, .62], [.56, .29, .54], [.38, .14, .46], [.60, .30, .60]]


@model("cabbage", "Kohlkopf im Feld", "Cabbage plant", "plant", CABBAGE, axis="y", variants=4, material="sheet-cut", tris=(90, 420))
def cabbage(m, v):
    # Ready for the harvest: head of 20 to 24 cm, the whole plant a good 60 cm across. 0 firm head, 1 a little
    # smaller and leaning, 2 young: still an open rosette, 3 the outer leaves have gone limp and yellow.
    m.reach, m.shade = .2, .8
    rng = m.rng
    tone = ((.93, 1.0, .93), (.86, .96, .90), (.98, 1.0, .80), (1.0, 1.0, .82))[v]
    if v != 2:
        r = (.138, .118, 0, .126)[v]
        cabbage_head(m, (0, 0, (.168, .148, 0, .140)[v]), r, ((.10, -.12, 1), (.35, .1, 1), 0, (-.15, -.2, 1))[v], tone)
    n = (10, 9, 9, 9)[v]
    for i in range(n):
        low = i % 2 == 0
        az = 360 / n * i * (1 if v != 2 else 2.0) + rng.uniform(-14, 14)
        with m.part(f"leaf.{i}"):
            if v == 2:
                k = .55 + .5 * (i / n)
                bowl_leaf(m, polar(az, 0) * .01 + UP * .02, az, .20 * k + .03, .17 * k, 80 - 46 * i / n, 30, times(tone, 1 - .16 * i / n))
            else:
                limp = v == 3 and i in (1, 4, 6)
                t = times(tone, (1.0, .84, .42)) if limp else times(tone, rng.uniform(.84, 1.0))
                k = (1, .90, 0, .96)[v]
                bowl_leaf(m, polar(az, 0) * .02 + UP * (.012 if low else .030), az, k * rng.uniform(.27, .31) * (1 if low else 1.06), k * rng.uniform(.25, .30), 10 if limp else rng.uniform(14, 28) if low else rng.uniform(36, 52), 30 if limp else rng.uniform(26, 50), t)
    for f in m.faces:
        for p in f.points:
            p.z = max(0, p.z)


@model("leek", "Lauch", "Leek", "plant", [[.60, .58, .24], [.49, .46, .19]], axis="y", variants=2, material="sheet-cut", tris=(60, 260))
def leek(m, v):
    # White shank a thumb thick, then flat blue-green leaves that stand in one plane and bend over at half their length.
    m.reach, m.shade = .2, .8
    with m.part("shank"):
        rings = [[V((x, y, z)) for x, y in circle(6, r)] for z, r in ((0, .021), (.10, .020), (.17, .024))]
        m.loft(rings, "plaster", 90, tone=lambda i, j: ((.50, .48, .36), (.72, .78, .58), (.40, .56, .40))[i], smooth=60)
    for i in range((8, 7)[v]):
        side = 1 if i % 2 else -1
        az = (0 if side > 0 else 180) + m.vary(24)
        d, s = polar(az, 0), polar(az + 90, 0)
        h, long = .10 + .016 * i, (.54, .44)[v] * m.rng.uniform(.8, 1.05)
        a, p, rows = math.radians(m.rng.uniform(70, 84)), V((0, 0, h)) + d * .012, []
        for k in range(5):
            w = (.030, .034, .030, .020, .003)[k]
            fold = (.016, .010, .006, .004, 0)[k]
            rows.append([p + s * w + d * fold, p - d * fold * .3, p - s * w + d * fold])
            p = p + (d * math.cos(a) + UP * math.sin(a)) * long / 4
            a -= math.radians((8, 22, 56, 38, 0)[k] * m.rng.uniform(.6, 1.2))
        with m.part(f"leaf.{i}"):
            g = m.rng.uniform(.74, .96)
            net(m, rows, "crop", lambda x, y, g=g: times((.72, .92, .88), g * (.70, .85, 1, 1, 1)[x] * (.86 if y == 1 else 1)), lambda x, d=d: (UP + d * .25).normalized(), crop=(.27, .43), tall=(.35, .68), flip=i % 3 == 0)
    for f in m.faces:
        for p in f.points:
            p.z = max(0, p.z)


# ---- in front of the door ------------------------------------------------------------------------------

@model("gardenBench", "Gartenbank", "Garden bench", "goods", [[1.5, .86, .58], [1.4, .44, .34]], variants=2, collider="box", tris=(200, 900))
def garden_bench(m, v):
    # 0 with a back: seat 42 cm high and 42 deep, back leaning by 12 degrees. 1 a plank on two trestles, as it stands at a house wall.
    m.reach, m.shade = .35, .9
    m.grime = (.08, (.70, .68, .60))
    tone = ((.74, .66, .55), (.82, .80, .76))[v]
    box = lambda name, a, b, w, h, k=1.0, **q: part(name, a, b, w, h, k, q)

    def part(name, a, b, w, h, k, q):
        with m.part(name):
            timber(m, a, b, w, h, tone=times(tone, k * (1 + m.vary(.05))), chamfer=q.pop("chamfer", .005), **q)

    if v == 0:
        for s in (-1, 1):
            x = s * .66
            box(f"front{s}", (x, -.235, 0), (x, -.235, .625), .058, .058, up=(0, -1, 0))
            box(f"back{s}", (x, .165, 0), (x, .285, .86), .050, .060, up=(0, -1, 0), parts=2)
            box(f"bearer{s}", (x, -.262, .365), (x, .232, .350), .045, .075, .92)
            box(f"stretch{s}", (x, -.215, .13), (x, .165, .13), .035, .050, .85)
            box(f"arm{s}", (x, -.285, .640), (x, .255, .655), .075, .030, 1.06)
        for i, y in enumerate((-.205, -.100, .005, .110)):
            box(f"seat{i}", (-.75, y, .418 - .006 * i), (.75, y, .418 - .006 * i), .092, .028, (1.05, 1.0, .97, .95)[i], parts=2, bow=(0, -.003))
        for i, t in enumerate((.60, .715, .825)):
            y = .165 + .12 * t / .86 - .030 - .014
            box(f"rest{i}", (-.745, y, t), (.745, y, t), .088 if i < 2 else .070, .026, (.97, 1.0, 1.06)[i], up=V((0, -.99, -.14)), parts=1)
        m.joint("*", "*")
    else:
        with m.part("plank"):
            timber(m, (-.70, 0, .415), (.70, 0, .415), .325, .050, tone=lambda t: times(tone, 1.04 if .2 < t < .8 else .96), chamfer=.010, parts=4, rough=.002, bow=(0, -.006), off=(0, -.08))
        for s in (-1, 1):
            for k in (-1, 1):
                with m.part(f"leg{s}{k}"):
                    timber(m, (s * .56, k * .145, 0), (s * .50, k * .085, .395), .055, .060, tone=times(tone, .82 + m.vary(.05)), chamfer=.008)
            with m.part(f"cross{s}"):
                timber(m, (s * .535, -.125, .17), (s * .535, .125, .17), .030, .050, tone=times(tone, .78), chamfer=0)
            for k in (-1, 1):
                with m.part(f"wedge{s}{k}"):
                    slab_(m, (s * .498 - .022, k * .082 - .016, .437), (s * .498 + .022, k * .082 + .016, .4415), "wood", times(tone, .62), 120)
        m.joint("*", "*")


def disc_wheel(m, centre, r, w, name="wheel"):
    """Three boards side by side with an iron tyre, axis along Y."""
    c = V(centre)
    n = 14
    ring = lambda q, y: [c + V((math.cos((j + .5) / n * TAU) * q, y, math.sin((j + .5) / n * TAU) * q)) for j in range(n)]
    with m.part(name):
        for y, back in ((-w / 2, False), (w / 2, True)):
            edge = ring(r - .008, y)
            m.cap(edge if not back else edge[::-1], "wood", 84, (.70, .66, .60))
    with m.part(name + ".tyre"):
        o = [(r - .012, -w / 2 - .003), (r, -w / 2 - .002), (r, w / 2 + .002), (r - .012, w / 2 + .003)]
        rings = []
        for j in range(n):
            a = (j + .5) / n * TAU
            d = V((math.cos(a), 0, math.sin(a)))
            rings.append([c + d * q + V((0, y, 0)) for q, y in o])
        m.loft(rings, "ironWorn", 140, closed=True, loop=True, tone=(.50, .40, .32))
    for y, s in ((-w / 2, -1), (w / 2, 1)):                     # two battens hold the boards, a washer holds the axle
        for k in (-1, 1):
            with m.part(f"{name}.batten.{s}{k}"):
                half = math.sqrt(max(0, (r - .03) ** 2 - .075 ** 2))
                slab_(m, (c.x + k * .075 - .020, min(y, y + s * .016), c.z - half), (c.x + k * .075 + .020, max(y, y + s * .016), c.z + half), "wood", (.60, .56, .50), 84)
    m.joint(name + "*", name + "*")


@model("wheelbarrow", "Schubkarre", "Wheelbarrow", "goods", [1.62, .66, .78], collider="box", tris=(300, 1200))
def wheelbarrow(m, v):
    # Wooden garden barrow: two shafts run from the handles to the axle, legs at the point of balance,
    # boards on edge that lean outwards, the front board towers over the wheel.
    m.reach, m.shade = .35, .9
    m.grime = (.10, (.66, .62, .52))
    tone = (.80, .76, .70)
    wheel_x, r = .60, .205
    h = lambda x: .205 + (.60 - x) / 1.4 * .24                  # shafts rise towards the hands
    for s in (-1, 1):
        y0, y1 = s * .085, s * .285                             # close together at the wheel, apart at the hands
        with m.part(f"shaft{s}"):
            timber(m, (.66, y0, h(.66)), (-.60, y1 - s * .01, h(-.60)), .045, .055, tone=times(tone, .92), chamfer=.007, parts=2)
        with m.part(f"grip{s}"):
            pole(m, [(-.58, y1 - s * .012, h(-.58)), (-.66, y1, h(-.66)), (-.81, y1 + s * .014, h(-.81) + .004)], [.021, .020, .019], "fresh", 120, sides=7, tone=(.60, .55, .50), smooth=50)
        with m.part(f"leg{s}"):
            timber(m, (-.33, s * .250, 0), (-.27, s * .235, .44), .045, .050, tone=times(tone, .80), chamfer=.006, up=(0, -1, 0))
        with m.part(f"stay{s}"):
            timber(m, (-.315, s * .240, .10), (-.02, s * .190, .285), .020, .035, tone=times(tone, .70), chamfer=0)
    with m.part("bar"):
        timber(m, (-.318, -.245, .16), (-.318, .245, .16), .035, .035, tone=times(tone, .72), chamfer=0)
    with m.part("axle"):
        pole(m, [(wheel_x, -.125, r), (wheel_x, .125, r)], .014, "ironWorn", 140, sides=6, tone=(.45, .38, .32), cap="ironWorn")
    disc_wheel(m, (wheel_x, 0, r), r, .050)
    for i in range(5):                                          # floor across the shafts
        x = .26 - .145 * i
        w = .158 + .026 * i
        with m.part(f"floor{i}"):
            timber(m, (x, -w, h(x) + .040), (x, w, h(x) + .040), .138, .022, tone=times(tone, (.95, .88, 1.0, .9, .96)[i]), chamfer=0, up=(.17, 0, 1))
    for s in (-1, 1):
        for j in range(2):
            lean = .07 * (j + .5)
            z = .105 + .112 * j
            with m.part(f"side{s}{j}"):
                timber(m, (.325, s * (.150 + lean), h(.325) + z), (-.385, s * (.262 + lean), h(-.385) + z), .022, .108, tone=times(tone, (1.0, .92)[j] + m.vary(.05)), chamfer=.004, up=(0, s * .30, 1))
        with m.part(f"cleat{s}"):
            timber(m, (-.10, s * .222, h(-.10) + .045), (-.10, s * .318, h(-.10) + .272), .040, .022, tone=times(tone, .78), chamfer=0, up=(0, s, -.3))
    for j in range(3):
        with m.part(f"front{j}"):
            x, z = .335 + .035 * j, h(.33) + .075 + .108 * j
            w = .165 + .030 * j
            timber(m, (x, -w, z), (x, w, z), .022, .104, tone=times(tone, (.9, 1.0, .95)[j]), chamfer=.004, up=(.32, 0, 1))
    with m.part("back"):
        timber(m, (-.392, -.285, h(-.39) + .095), (-.392, .285, h(-.39) + .095), .022, .095, tone=times(tone, .9), chamfer=.004)
    m.joint("*", "*")


@model("ladder", "Leiter", "Ladder", "goods", [.48, 3.0, .075], axis="y", variants=2, collider="box", tris=(150, 500))
def ladder(m, v):
    # Two halves of one spruce pole with the flat sides inwards, ash rungs every 27 cm. Wider at the foot.
    m.reach, m.shade = .15, .8
    m.grime = (.20, (.70, .66, .58))
    tone = ((.84, .80, .73), (.74, .72, .69))[v]
    for s in (-1, 1):
        with m.part(f"stile{s}"):
            outline = [(.0, -.036), (.016, -.030), (.028, -.012), (.028, .012), (.016, .030), (.0, .036)]
            rings = []
            for z, x, k in ((0, .205, 1), (1.5, .188, .95), (3.0, .170, .88)):
                ring = [V((s * (x + p * k), q * k, z)) for p, q in outline]
                rings.append(ring if s > 0 else ring[::-1])
            m.loft(rings, "fresh" if v == 0 else "wood", 84, tone=times(tone, .72 if v == 0 else 1), smooth=40)
            m.cap(rings[0][::-1], tone=.6)
            m.cap(rings[-1], tone=.85)
    for i in range(11):
        z = .18 + .268 * i
        x = .205 - .035 * z / 3 + .012
        with m.part(f"rung{i}"):
            pole(m, [(-x, 0, z), (0, -.001, z - .002), (x, 0, z)], [.014, .0165, .014], "wood", 110, sides=6, tone=times((.92, .86, .76), .82 if i in (1, 2, 3, 4) else 1), caps=(False, False), smooth=60)
    m.joint("rung*", "stile*")


@model("wallLamp", "Wandlaterne", "Wall lantern", "metal", [.22, .44, .36], axis="y", tris=(150, 700))
def wall_lamp(m, v):
    # A flat plate on the wall, an arm of square iron with a curved stay, and a small lantern hanging from it.
    # The back of the plate is the plane of the wall.
    m.ground, m.shade = False, .5
    m.reach = .12
    k = lambda f=1.0: times((.115, .125, .12), f)
    iron = ("paint", 90)
    with m.part("plate"):
        slab_(m, (-.032, .165, .16), (.032, .180, .44), *iron[:1], k(), 90)
    with m.part("arm"):
        pole(m, [(0, .168, .405), (0, .02, .420), (0, -.075, .420)], .009, *iron, sides=4, tone=k(1.1), cap="paint")
    with m.part("stay"):
        pole(m, [(0, .168, .225), (0, .115, .245), (0, .060, .305), (0, .030, .370), (0, .018, .415)], .007, *iron, sides=4, tone=k(.95), cap="paint")
    with m.part("hook"):
        pole(m, [(0, -.066, .425), (0, -.066, .366)], .006, *iron, sides=4, tone=k(), cap="paint")
    c = V((0, -.066, 0))
    low, high, z0, z1 = .052, .078, .050, .270
    with m.part("foot"):
        rings = [[c + V((x, y, z)) for x, y in circle(4, r * math.sqrt(2), .5)] for z, r in ((0, .006), (.012, .020), (.020, .020), (.036, .058), (.050, .060))]
        m.loft(rings, *iron, tone=k(), free=True)
        m.cap(rings[-1], *iron, tone=k(.8))
        m.cap(rings[0][::-1], *iron, tone=k(.8))
    at = lambda z: low + (high - low) * (z - z0) / (z1 - z0)
    for q in range(4):
        with m.at((0, -.066, 0), 90 * q):
            with m.part(f"pane{q}"):
                w = m.window("plaster", 90, .12)
                for a, b, ta, tb in ((z0, .11, .80, .97), (.11, .19, .97, 1.0), (.19, z1, 1.0, .86)):
                    p = [(-at(a) + .004, -at(a) + .004, a), (at(a) - .004, -at(a) + .004, a), (at(b) - .004, -at(b) + .004, b), (-at(b) + .004, -at(b) + .004, b)]
                    m.face(p, [w.uv(x + .5, z - z0) for x, _, z in p], [times((1, .95, .80), ta)] * 2 + [times((1, .95, .80), tb)] * 2)
            with m.part(f"bar{q}"):
                a, b, t = at(z0), at(z1), .009
                timber(m, (-a + t / 2, -a + t / 2, z0 - .004), (-b + t / 2, -b + t / 2, z1 + .004), t, t, "paint", 90, up=(0, 1, 0), chamfer=0, tone=k(1.05), ends=(False, False))
    with m.part("roof"):
        ring = lambda s, z: [c + V((x * s, y * s, z)) for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
        rings = [ring(.074, z1), ring(.110, z1 - .004), ring(.110, z1 + .006), ring(.040, .332), ring(.030, .336), ring(.030, .352), ring(.008, .372)]
        m.loft(rings, *iron, tone=lambda i, j: k((.5, .7, 1.15, 1.15, .7, 1, 1.1)[i]), free=True)
        m.cap(rings[0][::-1], *iron, tone=k(.6))
        m.cap(rings[-1], *iron, tone=k())
    m.joint("*", "*")


@model("letterBox", "Briefkasten", "Letter box", "goods", [.38, .40, .15], axis="y", variants=3, tris=(80, 420))
def letter_box(m, v):
    # Sheet steel with a rounded lid that hangs over the slot, a round hole row to see the post, and the
    # open tube for the newspaper below. Back is the wall. Variants: bottle green, oxide red, grey white.
    m.ground, m.shade = False, .6
    m.reach = .15
    c = (GREEN, RED, (.56, .56, .53))[v]
    d0, d1 = .065, -.055                                        # back, front
    with m.part("box"):
        side = [(d0, .115), (d0, .385), (.02, .395), (-.02, .380), (-.045, .350), (d1, .315), (d1, .115)]
        rings = [[V((x, y, z)) for y, z in side] for x in (-.180, .180)]
        m.loft(rings, "paint", 84, tone=lambda i, j: times(c, 1.0), free=True)
        m.cap(rings[0][::-1], "paint", 84, times(c, .95))
        m.cap(rings[1], "paint", 84, times(c, .95))
    with m.part("lid"):                                         # a second skin 5 mm over the first, its lower edge stands off
        line = [(d0 - .002, .393), (.02, .4005), (-.023, .386), (-.050, .355), (-.064, .318), (-.070, .286)]
        inner = [(y + .005, z - .004) for y, z in line][::-1]
        loop = line + inner
        a, b = [V((-.190, y, z)) for y, z in loop], [V((.190, y, z)) for y, z in loop]
        m.loft([a, b], "paint", 84, tone=lambda i, j: times(c, 1.18 if j < 6 else .5), free=True)
        for ring, s in ((a, -1), (b, 1)):
            n = len(line)
            w = m.window("paint", 84, .1)
            for j in range(n - 1):
                p = [ring[j], ring[j + 1], ring[2 * n - 2 - j], ring[2 * n - 1 - j]]
                m.flat(p if s > 0 else p[::-1], w, times(c, 1.0))
    with m.part("door"):
        slab_(m, (-.150, d1 - .004, .135), (.150, d1 + .002, .262), "paint", lambda q: times(c, 1.06 if q == "f" else .6), 84)
    with m.part("lock"):
        pole(m, [(0, d1 - .002, .170), (0, d1 - .010, .170)], .010, "ironWorn", 150, sides=8, tone=(.9, .88, .8), cap="ironWorn")
    with m.part("tube"):                                        # open at both ends, so one sees through it
        n = 10
        o = [[V((x, .006 + p, .055 + q)) for p, q in circle(n, .054)] for x in (-.172, .172)]
        i_ = [[V((x, .006 + p, .055 + q)) for p, q in circle(n, .050)] for x in (-.172, .172)]
        m.loft([o[0], o[1]], "paint", 84, tone=times(c, .95), smooth=50)
        m.loft([i_[1], i_[0]], "paint", 84, tone=times(c, .45), smooth=50)
        w = m.window("paint", 84, .1)
        for a, b, s in ((o[0], i_[0], 1), (o[1], i_[1], -1)):
            for j in range(n):
                q = (j + 1) % n
                p = [a[j], b[j], b[q], a[q]]
                m.flat(p if s > 0 else p[::-1], w, times(c, 1.0))
    if v != 1:
        with m.part("paper"):
            pole(m, [(-.060, .004, .040), (.215 - .030, .002, .042)], .032, "plaster", 90, sides=9, tone=(.80, .79, .75), cap="plaster", smooth=50)
    m.joint("*", "*")


WASH = [[.50, .78, .055], [.64, 1.05, .079], [.43, .96, .10], [1.35, 1.10, .077], [.34, .40, .037]]


@model("washing", "Wäsche", "Washing", "misc", WASH, axis="y", variants=5, tris=(80, 1000))
def washing(m, v):
    # Hangs from the line with pegs. 0 towel, 1 shirt upside down, 2 trousers by the waistband, 3 bed sheet, 4 tea
    # towel. The upper edge sags between the pegs, the folds begin there and open towards the lower edge.
    m.ground, m.shade = False, .35
    m.reach = .2
    white, stripe = (.90, .90, .88), (.34, .42, .50)
    w, h = ((.50, .78), (.82, 1.05), (.44, .96), (1.35, 1.10), (.34, .40))[v]
    top = h - .012

    def sheet(name, x0, x1, z0, z1, folds, deep, colour, cols=9, rows=6, pins=(0, 1), cut=None, shift=0.0, fat=.004, sag=.03, lean=0.0):
        phase = m.rng.random() * TAU
        grid, waves = [], []
        for i in range(rows):
            t = i / (rows - 1)
            line, row = [], []
            for j in range(cols):
                f = j / (cols - 1)
                a, b = (x0, x1) if cut is None else cut(t)
                wave = (math.sin(f * folds * TAU + phase + .7 * (1 - t)) + .40 * math.sin(f * folds * 2.3 * TAU + phase * 2 + t)) / 1.4
                z = z0 + (z1 - z0) * t + .022 * wave * (1 - t) ** 2
                for p, q in zip(pins, pins[1:]):
                    if p <= f <= q and q > p:
                        z -= sag * math.sin((f - p) / (q - p) * math.pi) * t ** 4
                line.append(V((a + (b - a) * f, wave * deep * (.28 + .72 * (1 - t) ** .7) + shift + lean * (1 - t) ** 2, z)))
                row.append(wave)
            grid.append(line)
            waves.append(row)
        thick = lambda i: fat(i / (rows - 1)) if callable(fat) else fat
        half = lambda i, j: thick(i) / 2 * (1 if thick(i) < .012 else .35 + .65 * (1 - abs(2 * j / (cols - 1) - 1) ** 3))
        rings = [[p - V((0, half(i, j), 0)) for j, p in enumerate(line)] + [line[j] + V((0, half(i, j), 0)) for j in range(cols - 1, -1, -1)] for i, line in enumerate(grid)]

        def shade(i, j):
            k = j if j < cols else 2 * cols - 1 - j
            deepness = waves[i][k] if j < cols else -waves[i][k]
            return times(colour(i / (rows - 1), k / (cols - 1)), .88 - .15 * deepness)

        with m.part(name):
            m.loft(rings, "plaster", 60, tone=shade, smooth=75)
            m.cap(rings[0][::-1], "plaster", 60, times(colour(0, .5), .6))
            m.cap(rings[-1], "plaster", 60, times(colour(1, .5), .7))

    if v == 0:
        sheet("cloth", -.245, .245, 0, top, 1.3, .034, lambda t, f: stripe if .12 < t < .30 else white, rows=10, cols=10, pins=(.06, .94))
        pegs = [-.215, .215]
    elif v == 1:
        # Hung by the hem, so the shoulders are below: they slope towards the neck, the sleeves drop from them
        # beside the body and the collar is lowest. Nearly white; the kit gives the colour.
        linen = (.80, .80, .78)
        body = lambda t: (-.255 + .010 * t, .255 - .010 * t)
        sheet("body", 0, 0, .335, top, 1.5, .030, lambda t, f: times(linen, (.94 + .10 * t) * (.90 if abs(f - .5) < .05 and t < .98 else 1)), cut=body, rows=8, cols=13, pins=(.08, .5, .92))
        for s in (-1, 1):
            arm = lambda t, s=s: tuple(sorted((s * (.215 - .050 * t), s * (.318 - .052 * t))))
            sheet(f"sleeve{s}", 0, 0, (.0, .035)[s > 0], .545, .7, .010, lambda t, f: times(linen, (.80 if t < .01 or .12 < t < .16 else .92) + .06 * t), cut=arm, rows=8, cols=6, fat=lambda t: .030 * (1 - t) ** .5 + .006, lean=.020 * s, sag=0)
        with m.part("collar"):
            bend_ = [(-.085, .300), (-.050, .282), (0, .276), (.050, .282), (.085, .300)]
            front = [V((x, -.020, z)) for x, z in bend_] + [V((x * .92, -.020, z + .065)) for x, z in bend_[::-1]]
            back = [V((p.x, .020, p.z)) for p in front]
            m.loft([back, front], "plaster", 60, tone=times(linen, .86), free=True)
            m.cap(front, "plaster", 60, times(linen, .98))
            m.cap(back[::-1], "plaster", 60, times(linen, .92))
        pegs = [-.215, 0, .215]
    elif v == 2:
        # By the waistband; the two legs touch down to the crotch and swing apart below it.
        dark = (.20, .24, .29)
        for s in (-1, 1):
            edge = lambda t, s=s: tuple(sorted((s * (-.004 if t > .68 else .034 * (1 - t / .68)), s * (.212 if t > .6 else .190 + .022 * t / .6))))
            sheet(f"leg{s}", 0, 0, (.0, .020)[s > 0], top, .9, .016, lambda t, f: times(dark, 1.02 + .22 * t + (.25 if t > .95 else 0)), cut=edge, rows=9, cols=7, fat=.052, lean=.020 * s, sag=.006)
        pegs = [-.17, .17]
    elif v == 3:
        cream = (.90, .88, .80)
        sheet("front", -.665, .665, 0, top, 2.4, .042, lambda t, f: cream, rows=7, cols=21, pins=(.035, .35, .665, .965), lean=.012, sag=.04)
        pegs = [-.62, -.2, .22, .62]
    else:
        red = (.52, .16, .13)
        sheet("cloth", -.165, .165, 0, top, 1, .020, lambda t, f: red if t < .01 or .10 < t < .22 else white, rows=10, cols=7, pins=(.08, .92))
        pegs = [-.14, .14]
    for k, x in enumerate(pegs):
        with m.part(f"peg{k}"):
            slab_(m, (x - .006, -.011, top - .045), (x + .006, .011, h), "fresh", (.66, .64, .60), 110)
    m.joint("*", "*")


@model("trellis", "Spalier", "Trellis", "timber", [1.2, 2.1, .05], axis="y", tris=(80, 400))
def trellis(m, v):
    # Laths 30 x 15 mm, the upright ones in front; stands a hand's breadth off the wall on its battens.
    m.reach, m.shade = .1, .7
    m.grime = (.15, (.66, .64, .54))
    for i in range(6):
        x = -.575 + .23 * i
        with m.part(f"up{i}"):
            timber(m, (x, -.0165, .02 * (i % 2)), (x, -.0165, 2.1 - .012 * ((i * 3) % 4)), .030, .016, tone=times((.80, .78, .73), .92 + .08 * (i % 3)), chamfer=0, up=(0, -1, 0))
    for i in range(8):
        z = .17 + .255 * i
        with m.part(f"cross{i}"):
            timber(m, (-.60, 0, z), (.60, 0, z), .016, .030, tone=times((.74, .72, .68), .9 + .05 * (i % 3)), chamfer=0)
    for s in (-1, 1):
        with m.part(f"batten{s}"):
            timber(m, (s * .46, .017, .10), (s * .46, .017, 1.98), .040, .017, tone=(.60, .58, .54), chamfer=0, up=(0, -1, 0))
    m.joint("*", "*")


CLIMBER = [[1.35, 2.3, .34], [1.2, 1.7, .30]]


@model("climber", "Kletterpflanze", "Climbing plant", "plant", CLIMBER, axis="y", variants=2, material="sheet-cut", tris=(200, 1100))
def climber(m, v):
    # Two or three woody stems from one place at the ground fan out over the trellis; leaves look to the light,
    # dense above and thin near the foot, so that the laths can be seen. 1 is younger.
    m.ground, m.shade = False, .7
    m.reach = .25
    w, h, _ = CLIMBER[v]
    rng = m.rng
    stems = [[(0, 0), (-.06, .5), (-.22, 1.1), (-.30, 1.7), (-.20, h - .14)], [(.03, 0), (.10, .42), (.16, .95), (.34, 1.35), (.36, h - .35)], [(-.02, 0), (-.16, .32), (-.38, .62), (-.47, 1.05), (-.46, 1.40)]][:3 if v == 0 else 2]
    if v == 1:
        stems = [[(x * 1.1, z * .74) for x, z in s] for s in stems]
    for k, s in enumerate(stems):
        with m.part(f"stem{k}"):
            pts = [V((x, -.012 - .012 * math.sin(z * 5 + k), z)) for x, z in s]
            pole(m, pts, [.017, .013, .010, .007, .004] if k == 0 else [.011, .009, .007, .005, .003], "bark", 130, sides=5, tone=(.72, .66, .60), caps=(False, False), smooth=60)
    spots = []
    tries = 0
    goal = (104, 64)[v]
    while len(spots) < goal and tries < 4000:
        tries += 1
        s = stems[rng.randrange(len(stems))]
        f = rng.random() ** .62 * (len(s) - 1)
        i = min(int(f), len(s) - 2)
        x = s[i][0] + (s[i + 1][0] - s[i][0]) * (f - i) + rng.gauss(0, .17)
        z = s[i][1] + (s[i + 1][1] - s[i][1]) * (f - i) + rng.gauss(0, .10)
        if abs(x) > w / 2 - .10 or not .25 < z < h - .12 or (z < .7 and rng.random() < .55):
            continue
        if any((x - p) ** 2 + (z - q) ** 2 < .070 ** 2 for p, q in spots):
            continue
        spots.append((x, z))
    light = lambda p: (V((p.x * .35, -1, .55))).normalized()
    for k, (x, z) in enumerate(spots):
        size = rng.uniform(.20, .29)
        y = -.030 - .09 * rng.random() * min(1, z)
        up = V((rng.uniform(-.75, .75) + x * .8, -.20, rng.uniform(.15, 1))).normalized()
        tone = rng.uniform(.72, 1.0) * (.80 + .20 * min(1, z / h * 1.3))
        with m.part(f"leaf{k}"):
            m.card(V((x, y, z)) - up * size * .45, up, V((1, rng.uniform(-.5, .5), 0)), size, size, ("hazel", 0), tone=times((.92, 1, .88), tone), normal=light, flip=rng.random() < .5)
    for k, (x, z) in enumerate([p for p in spots if p[1] > .6][::(6, 8)[v]]):          # a few flowers
        with m.part(f"bloom{k}"):
            up = V((rng.uniform(-.4, .4), -.5, .8)).normalized()
            s = .085
            c = V((x, -.150 - .02 * rng.random(), z))
            net(m, [[c - V((s / 2, 0, 0)), c + V((s / 2, 0, 0))], [c - V((s / 2, 0, 0)) + up * s, c + V((s / 2, 0, 0)) + up * s]], "wisp", (1, .97, .97), light, crop=(.035, .215), tall=(.035, .225), flip=k % 2 == 0)
    m.joint("*", "*")


PLANTED = [[.53, .62, .53], [.46, .62, .46], [.40, .50, .44]]


@model("potPlant", "Topfpflanze", "Potted plant", "goods", PLANTED, axis="y", variants=3, material="sheet-cut", collider="box", tris=(200, 800))
def pot_plant(m, v):
    # The clay pot of this pack with something in it. 0 geranium, 1 lavender, 2 kitchen herbs.
    w, h, _ = PLANTED[v]
    k = (.92, .84, 1.0)[v]
    from mathutils import Matrix
    with m.at(turn=Matrix.Scale(k, 3).to_4x4().to_3x3()):
        pot(m, v % 2)
    m.grime = None
    m.ground = True
    m.shade = .8
    rng = m.rng
    z0 = .30 * k
    dome = lambda p: (V((p.x, p.y, (p.z - z0) * .9)) + UP * .12).normalized()
    if v == 1:
        for i in range(20):
            d = polar(i * 137.5, 0) * (.03 + .07 * (i / 20) ** .5)
            up = (UP + d * rng.uniform(3, 6)).normalized()
            with m.part(f"stalk{i}"):
                c, sd, hh = V((d.x * .6, d.y * .6, z0 - .02)), up.cross(polar(i * 70, 0)).normalized(), rng.uniform(.28, .34)
                net(m, [[c - sd * .05, c + sd * .05], [c - sd * .085 + up * hh, c + sd * .085 + up * hh]], "flower", times((.90, .92, 1.0), rng.uniform(.8, 1)), dome, crop=(.34, .64), tall=(.02, .98), flip=i % 2 == 0)
    else:
        n = (20, 17)[v == 2]
        for i in range(n):
            t = (i + .5) / n
            rise = 82 - 78 * t
            d = polar(i * 137.5, rise)
            s = (.19, .17)[v == 2] * rng.uniform(.85, 1.1)
            base = V((0, 0, z0 - .01)) + V((d.x * .07, d.y * .07, d.z * (.13, .07)[v == 2]))
            with m.part(f"leaf{i}"):
                m.card(base, (d + UP * .35).normalized(), d.cross(UP) + V((rng.uniform(-.4, .4), rng.uniform(-.4, .4), .1)), s, s, (("hazel", "oak")[v == 2], 0), tone=times(((.90, 1, .84), (.78, .95, .74))[v == 2], rng.uniform(.74, 1)), normal=dome, flip=i % 2 == 0)
        if v == 0:
            for i in range(9):
                d = polar(i * 64 + 20, 62 if i % 2 else 44)
                c = V((0, 0, z0 + .02)) + d * rng.uniform(.195, .225)
                with m.part(f"bloom{i}"):
                    s, side = .085, d.cross(UP).normalized()
                    up = (UP + d * .3).normalized()
                    net(m, [[c - side * s / 2, c + side * s / 2], [c - side * s / 2 + up * s, c + side * s / 2 + up * s]], "wisp", (.95, .34, .30), dome, crop=(.77, .97), tall=(.28, .47), flip=i % 2 == 0)
    m.joint("*", "*")


@model("bucket", "Zinkeimer", "Zinc bucket", "goods", [.32, .36, .31], axis="y", tris=(100, 420))
def bucket(m, v):
    # Ten litres: 30 cm across, two beads, water inside, the handle has dropped to one side.
    m.reach = .2
    n = 14
    zinc = lambda f: times(ZINC, f)
    with m.part("wall"):
        prof = [(.100, 0), (.104, .012), (.108, .060), (.113, .064), (.111, .070), (.138, .255), (.144, .262), (.144, .272), (.137, .274), (.134, .262), (.128, .205)]
        rings = [[V((x, y, z)) for x, y in circle(n, r)] for r, z in prof]
        m.loft(rings, "plaster", 84, tone=lambda i, j: zinc((.55, .7, .92, 1.1, .85, 1.0, 1.2, 1.25, 1.0, .6, .45)[i] * (1 + .06 * math.sin(j * 1.7))), smooth=45)
        m.cap(rings[0][::-1], "plaster", 84, zinc(.5))
    with m.part("water"):
        m.cap([V((x, y, .212)) for x, y in circle(n, .1295)], "glass", 60, (.9, .95, .9))
    for s in (-1, 1):
        with m.part(f"ear{s}"):
            slab_(m, (s * .139 - .006, -.018, .225), (s * .139 + .006, .018, .285), "plaster", zinc(.8), 84)
    with m.part("handle"):
        pts = []
        for i in range(9):
            a = math.pi * i / 8
            pts.append(V((math.cos(a) * .147, -.085 * math.sin(a), .272 + .086 * math.sin(a) ** 1.0)))
        pole(m, pts, .0042, "ironWorn", 120, sides=4, tone=.8, cap="ironWorn", smooth=60)
    m.joint("*", "*")


def bend(points, n=3):
    """A curve through these points, n pieces between two of them."""
    p = [V(q) for q in points]
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        for k in range(n):
            t = k / n
            out.append((b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) / 2)
    return out + [p[-1]]


@model("wateringCan", "Gießkanne", "Watering can", "goods", [.55, .42, .20], tris=(150, 600))
def watering_can(m, v):
    # Zinc, ten litres: the spout rises to the height of the rim, or the can would run over.
    m.reach = .2
    n = 12
    zinc = lambda f: times(ZINC, f)
    with m.part("body"):
        prof = [(.098, 0), (.100, .012), (.097, .14), (.096, .262), (.101, .268), (.100, .276), (.094, .276), (.090, .23)]
        rings = [[V((x - .07, y, z)) for x, y in circle(n, r)] for r, z in prof]
        m.loft(rings, "plaster", 84, tone=lambda i, j: zinc((.55, .75, 1.0, 1.02, 1.2, 1.1, .7, .35)[i]), smooth=45)
        m.cap(rings[0][::-1], "plaster", 84, zinc(.5))
        m.cap(rings[-1], "plaster", 84, zinc(.16))
    with m.part("hood"):                                        # half of the opening is covered
        half = [V((-.07 + math.cos(a) * .097, math.sin(a) * .097, .277)) for a in (math.radians(q) for q in (-90, -60, -30, 0, 30, 60, 90))]
        w = m.window("plaster", 84, .2)
        mid = [V((-.07, y, .300)) for y in (-.060, 0, .060)]
        for a, b, c in ((half[0], half[1], mid[0]), (half[1], half[2], mid[0]), (half[2], mid[1], mid[0]), (half[2], half[3], mid[1]), (half[3], half[4], mid[1]), (half[4], mid[2], mid[1]), (half[4], half[5], mid[2]), (half[5], half[6], mid[2])):
            m.flat([a, b, c], w, zinc(1.1))
            m.flat([c - UP * .002, b - UP * .002, a - UP * .002], w, zinc(.4))
    with m.part("spout"):
        pole(m, [(.005, 0, .060), (.10, 0, .135), (.225, 0, .285)], [.030, .022, .014], "plaster", 84, sides=8, tone=zinc(.95), smooth=50, caps=(False, False))
    with m.part("rose"):
        d = V((.64, 0, .77)).normalized()
        a = V((.215, 0, .274))
        rings = []
        for t, r in ((0, .015), (.045, .046), (.055, .046)):
            u = d.cross(V((0, 1, 0))).normalized()
            rings.append([a + d * t + V((0, x * r, 0)) + u * y * r for x, y in circle(10, 1)])
        rings = [r[::-1] for r in rings]
        m.loft(rings, "plaster", 84, tone=lambda i, j: zinc((.9, 1.05, 1.1)[i]), smooth=40)
        m.cap(rings[-1], "plaster", 84, zinc(.62))
    with m.part("brace"):
        pole(m, [(.022, 0, .262), (.190, 0, .262)], .0045, "plaster", 84, sides=4, tone=zinc(.8), caps=(False, False))
    with m.part("handle"):
        pole(m, bend([(-.020, 0, .290), (-.030, 0, .375), (-.095, 0, .410), (-.190, 0, .395), (-.255, 0, .320), (-.245, 0, .190), (-.160, 0, .110)]), .0095, "plaster", 84, sides=5, tone=zinc(.9), smooth=60)
    m.joint("*", "*")


@model("broom", "Besen", "Broom", "goods", [.36, 1.5, .08], axis="y", tris=(60, 360))
def broom(m, v):
    # Stands on its handle's end with the bristles down, worn off slanting.
    m.reach = .15
    with m.part("stick"):
        pole(m, [(0, .002, .115), (.003, 0, .8), (0, 0, 1.5)], [.0135, .0135, .0125], "fresh", 110, sides=7, tone=(.72, .68, .62), smooth=60)
    with m.part("head"):
        timber(m, (-.175, 0, .098), (.175, 0, .098), .065, .036, "fresh", 90, tone=(.58, .50, .42), chamfer=.008)
    n = 7
    for i in range(n):
        x0, x1 = -.170 + .34 * i / n, -.170 + .34 * (i + 1) / n
        lift = .004 + .012 * i / n + m.rng.uniform(0, .006)
        with m.part(f"bristle{i}"):
            top = [V((x0 + .003, -.026, .085)), V((x1 - .003, -.026, .085)), V((x1 - .003, .026, .085)), V((x0 + .003, .026, .085))]
            splay = (i - (n - 1) / 2) * .0025
            low = [V((x0 + splay, -.040, lift)), V((x1 + splay, -.040, lift)), V((x1 + splay, .040, lift)), V((x0 + splay, .040, lift))]
            m.loft([low, top], "straw", 110, tone=lambda a, b: (.50, .40, .30) if a else (.72, .62, .48), free=True)
            m.cap(low[::-1], "strawEnds", 110, .4)
    m.joint("*", "*")


@model("splitLog", "Scheit im Stapel", "Stacked log", "timber", [[.34, .15, .20], [.34, .12, .17], [.34, .13, .22], [.34, .16, .16], [.34, .105, .19]], variants=5, tris=(16, 40))
def split_log(m, v):
    """For stacks: only the ends are ever seen close, so few sides. Quarter, half, round, thin quarter, slab."""
    m.ground, m.shade, m.reach = False, .5, .08
    shape = ([(.10, -.06), (.085, .01), (.03, .065), (-.03, .075), (-.10, -.065)], [(.085, -.05), (.06, .035), (0, .07), (-.06, .035), (-.085, -.05)],
             [(.11, -.055), (.09, .03), (.0, .065), (-.08, .05), (-.11, -.02), (-.04, -.065)], [(.05, -.065), (.08, .0), (.045, .07), (-.045, .075), (-.08, .0), (-.045, -.07)],
             [(.095, -.045), (.07, .03), (-.02, .055), (-.095, .01), (-.08, -.05)])[v]
    bark = ({0, 1, 2}, {0, 1, 2, 3}, {0, 1}, set(range(6)), {0, 1, 2})[v]
    rings = [[V((x, p * k + d, q * k)) for p, q in shape] for x, k, d in ((0, 1, 0), (.34, .96, .004))]
    grey = ((.74, .70, .66), (.72, .72, .74), (.60, .59, .58), (.84, .80, .75), (.60, .59, .60))[v]
    with m.part("log"):
        n = len(shape)
        m.loft(rings, "bark", 80, tone=(.70, .64, .57), skip=set(range(n)) - bark)
        m.loft(rings, "fresh", 80, tone=times(grey, .85), skip=bark, free=True)
        for ring, heart in ((rings[0][::-1], (.02, -.02)), (rings[1], (-.01, -.02))):
            m.cap(ring, density=130, tone=grey, off=heart, fresh=v in (1, 4))


BANK = [[.46, .32, .44], [.36, .20, .38], [.34, .62, .34]]


@model("bankGrass", "Ufergras", "Grass on a bank", "plant", BANK, axis="y", variants=3, material="sheet-cut", tris=(16, 90))
def bank_grass(m, v):
    """Grass that leans over the edge of the water (front). 2 is taller and grows upright: rushes."""
    m.shade, m.reach = .7, .15
    w, h = ((.52, .34), (.44, .30), (.40, .62))[v]
    rng = m.rng
    light = lambda p: (UP + V((p.x * .6, p.y * .6 - .15, 0))).normalized()
    for i in range((8, 6, 7)[v]):
        x = rng.uniform(-.5, .5) * (w - .22)
        y = rng.uniform(-.03, .09)
        lean = rng.uniform(.35, .85) if v < 2 else rng.uniform(.0, .22)
        long = h * rng.uniform(.85, 1.15) * (1.12 if v < 2 else 1)
        side = V((1, rng.uniform(-.7, .7), 0)).normalized()
        rows, p, a = [], V((x, y, 0)), math.radians(84 - 30 * lean)
        for k in range(4):
            half = .11 * (.6, .9, 1.05, 1.1)[k]
            rows.append([p - side * half, p + side * half])
            p = p + (V((side.y * .2, -1, 0)).normalized() * math.cos(a) + UP * math.sin(a)) * long / 3
            a -= math.radians(46 * lean)
        cell, crop = (("grass", (.02, .46)), ("grass", (.50, .98)))[(i + v) % 3 == 2] if v < 2 else ("grass", (.50, .98)) if i % 2 else ("wisp", (.24, .74))
        with m.part(f"blade{i}"):
            net(m, rows, cell, lambda a_, b_, g=rng.uniform(.78, 1.0): times((.96, 1, .90), g * (.52, .80, 1, 1)[a_]), light, crop=crop, tall=(.02, .92), flip=i % 2 == 0)
    for f in m.faces:
        for p in f.points:
            p.z = max(0, p.z)

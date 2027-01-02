# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Dressed stone, plaster, boulders and paving. The helpers at the top are also used by stone.py.

Two things are done here that the other pieces do not need:
- Edges of stone are bevelled and the light runs softly over the bevel, weighted by area. The big faces
  stay flat, the worn edge turns into a soft line instead of a hard fold.
- The sheet is made from photographs and has clouds in it. For parts that lie next to each other by the
  hundred these clouds are measured and taken out again with the corner colours (`Clouds`)."""

import math

import bmesh
import numpy as np

from toolkit import finish
from toolkit.layout import HEIGHT, STRIPS, WIDTH
from toolkit.model import V, rgb

SAFE = 10       # pixels to stay away from the border of a strip: small versions of the picture mix in the neighbour


# ---- the sheet, measured -------------------------------------------------------------------------

class Clouds:
    """Soft light and dark of one strip, linear colours, without the fine grain."""
    known = {}

    def __new__(cls, strip, blur=14):
        if (strip, blur) not in cls.known:
            o = cls.known[(strip, blur)] = super().__new__(cls)
            image = finish.SHEET
            w, h = image.size
            raw = np.empty(w * h * 4, np.float32)
            image.pixels.foreach_get(raw)
            top, height = STRIPS[strip]
            a = raw.reshape(h, w, 4)[::-1][top:top + height, :, :3]
            a = np.where(a > .04045, ((a + .055) / 1.055) ** 2.4, a / 12.92)
            k = np.exp(-np.linspace(-2, 2, 4 * blur + 1) ** 2 / 2 * 1.0)
            k /= k.sum()
            r = 2 * blur
            b = np.pad(a, ((r, r), (0, 0), (0, 0)), "edge")
            b = np.pad(b, ((0, 0), (r, r), (0, 0)), "wrap")
            b = np.apply_along_axis(lambda q: np.convolve(q, k, "valid"), 0, b)
            b = np.apply_along_axis(lambda q: np.convolve(q, k, "valid"), 1, b)
            o.a, o.height, o.top, o.mean = b, height, top, b.mean((0, 1))
            # scratches and holes: spots about 7 pixels wide that are darker or paler than what is around them
            box7 = np.ones(7) / 7
            fine = np.pad(np.pad(a.mean(2), ((3, 3), (0, 0)), "edge"), ((0, 0), (3, 3)), "wrap")
            fine = np.apply_along_axis(lambda q: np.convolve(q, box7, "valid"), 0, fine)
            fine = np.apply_along_axis(lambda q: np.convolve(q, box7, "valid"), 1, fine)
            o.marks = np.abs(fine / b.mean(2) - 1)
        return cls.known[(strip, blur)]

    def at(self, x, y):
        """Colour at pixel (x, y) of the strip."""
        return self.a[min(self.height - 1, max(0, int(round(y)))), int(round(x)) % WIDTH]

    def uv(self, x, y):
        return (x / WIDTH, 1 - (self.top + min(max(y, 0), self.height)) / HEIGHT)

    def calm(self, pick, w, h, like=None, choice=4):
        """Upper left corner of a place w x h pixels that is evenly coloured, without scratches, near the colour `like`.
        The best `choice` lie well apart, `pick` counts through them: no two variants show the same spot."""
        h = int(min(h, self.height - 2 * SAFE))
        w = int(min(w, WIDTH))
        places = []
        for y in range(SAFE, max(SAFE + 1, self.height - SAFE - h + 1), 16):
            for x in range(0, WIDTH, 24):
                part = self.a[y:y + h:10].take(range(x, x + w, 10), 1, mode="wrap") / self.mean
                spots = self.marks[y:y + h:3].take(range(x, x + w, 3), 1, mode="wrap")
                miss = part.std((0, 1)).sum() + 1.5 * float(spots.max()) + 3 * float(spots.mean())
                if like is not None:
                    hue = part.mean((0, 1))
                    miss += 1.2 * np.abs(hue / hue.mean() - np.array(like) / np.mean(like)).sum()
                places.append((miss, x, y))
        places.sort()
        good = []
        for _, x, y in places:
            # the photograph repeats after 512 pixels: the same place one picture further on is no other place
            if all(min((x - a) % 512, (a - x) % 512) > 70 or abs(y - b) > 45 for a, b in good):
                good.append((x, y))
            if len(good) == choice:
                break
        return good[pick % len(good)]


# ---- stone ---------------------------------------------------------------------------------------

def cut(bm, n, depth):
    """Knock off everything beyond a plane that lies `depth` below the farthest point in direction n."""
    n = V(n).normalized()
    far = max(n.dot(v.co) for v in bm.verts)
    res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * (far - depth), plane_no=n, clear_outer=True)
    rim = [g for g in res["geom_cut"] if isinstance(g, bmesh.types.BMEdge)]
    if rim:
        bmesh.ops.contextual_create(bm, geom=rim)


def box(size, crooked=0.0, m=None):
    """A box around the origin; crooked: how far the corners may stand back, as part of the size."""
    bm = bmesh.new()
    pts = []
    for x in (-.5, .5):
        for y in (-.5, .5):
            for z in (-.5, .5):
                k = [1 - m.rng.random() * crooked * 2 if crooked else 1 for _ in range(3)]
                pts.append(bm.verts.new((x * size[0] * k[0], y * size[1] * k[1], z * size[2] * k[2])))
    bmesh.ops.convex_hull(bm, input=pts)
    bmesh.ops.dissolve_limit(bm, angle_limit=.01, verts=bm.verts[:], edges=bm.edges[:])
    return bm


def tidy(bm, least, angle=.03):
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=least)
    bmesh.ops.dissolve_limit(bm, angle_limit=angle, verts=bm.verts[:], edges=bm.edges[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()


def soften(bm, width, least=12):
    """Worn edges: a narrow bevel on every edge that is sharper than `least` degrees."""
    sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(least)]
    bm.normal_update()
    planes = [(f.normal.copy(), max(f.normal.dot(q.co) for q in bm.verts)) for f in bm.faces]
    bmesh.ops.bevel(bm, geom=sharp, offset=width, offset_type="OFFSET", segments=1, profile=.5, affect="EDGES", clamp_overlap=True)
    for q in bm.verts:                          # where short edges meet, the bevel throws up small thorns: press them back
        for n, far in planes:
            q.co -= n * max(0, n.dot(q.co) - far)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=width * .25)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()


AXES = {0: (V((0, 1, 0)), V((0, 0, 1))), 1: (V((1, 0, 0)), V((0, 0, 1))), 2: (V((1, 0, 0)), V((0, 1, 0)))}


def skin(m, bm, size, tone, strip="stone", density=80, tall=1.0, smooth=50, like=None, even=.6, aim=1.0, pick=0):
    """Lay the texture on from the six sides, every face in its own plane, so that slanting faces do not
    get a stretched picture. The middle of a face sits where the plain projection would put it, so
    neighbours still fit together almost exactly.

    tone   function (point, direction) -> colour factor
    tall   more pixels across the strip than along it, for parts that are mostly asked for taller than they are built
    like   colour the place on the strip should have
    even   how much of the clouds on the strip is taken out again, 0 to 1
    aim    brightness that is kept in hand for it
    pick   number of the variant, so that each gets its own place on the strip"""
    clouds = Clouds(strip)
    px = density * 3.2
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], ngon_method="BEAUTY")
    bm.normal_update()
    spots = {}
    for f in bm.faces:
        n = f.normal
        k = max(range(3), key=lambda i: abs(n[i]))
        side = (k, n[k] > 0)
        a, b = AXES[k]
        reach = (V(size).dot(a), V(size).dot(b))
        room = clouds.height - 2 * SAFE
        scale = min(px, room / (reach[1] * 1.04))
        up = min(scale * tall, room / (reach[1] * 1.04))
        spare = min(reach[1] * .2 + .02, room / up - reach[1])          # slanting faces reach further
        if side not in spots:
            spots[side] = clouds.calm(pick + 3 * k + side[1], reach[0] * scale, (reach[1] + spare) * up, like)
        ox, oy = spots[side]
        mid = f.calc_center_median()
        ta, tb = (a - n * a.dot(n)).normalized(), (b - n * b.dot(n)).normalized()
        pts, uvs, tones = [v.co.copy() for v in f.verts], [], []
        for p in pts:
            x = ox + (mid.dot(a) + reach[0] / 2 + (p - mid).dot(ta)) * scale
            y = oy + ((reach[1] + spare) / 2 - mid.dot(b) - (p - mid).dot(tb)) * up
            y = min(max(y, 3), clouds.height - 3)
            uvs.append(clouds.uv(x, y))
            c = clouds.at(x, y) / clouds.mean
            t = rgb(tone(p, n))
            tones.append(tuple(aim * t[i] / (1 + (c[i] - 1) * even) for i in range(3)))
        m.face(pts, uvs, tones, smooth)
    bm.free()


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(rgb(a), rgb(b)))


def times(a, k):
    return tuple(x * y for x, y in zip(rgb(a), rgb(k)))


# ---- plaster -------------------------------------------------------------------------------------

# The calmest piece of the plaster strip: pixels from its left and its upper border, without clouds, cracks and
# holes. Found by measuring; a wall shows the same piece a hundred times, so nothing in it may be recognised.
QUIET_X, QUIET_Y = (156, 304), (52, 150)


@finish.model("panel", "Putzfeld", "Plaster panel", "plaster", [.8, .6, .25], variants=3, tris=(40, 160))
def panel(m, v):
    """A piece of a plastered wall. The wall must look like one surface, so everything that could draw a
    joint is fixed on the outer edges and only the inside of the panel is free:

    - outer edges lie on the box, their light looks straight ahead, their colour is one value
    - the picture runs upwards, and across from both ends to the middle: left and right edge of every variant
      show the same row of pixels, so neighbours go on without a seam. The tool does not lengthen a
      picture that runs across the axis; the edges keep their pixels at every length.
    - what is left of the clouds of the strip is taken out with the corner colours

    The trowel leaves a surface that is a few millimetres uneven (experience value: lime plaster without
    guide battens, 3 to 8 mm on a metre). Here that is light only: normals inside lean by a few degrees."""
    m.ground, m.shade = False, 0
    w, h, d = .8, .6, .25                       # small, so that narrow and low pieces beside windows still use the model
    clouds = Clouds("plaster")
    xs, zs = (-.4, -.22, 0, .22, .4), (0, .2, .4, .6)
    aim = clouds.mean * .96                     # one colour for all outer edges
    lean = (0, 16, -14)[v]                      # the picture lies askew inside, differently in every variant

    def place(p):
        t = 1 - abs(p.x) / (w / 2)              # 0 at the outer edge, 1 in the middle
        bend = lean * math.sin(t * math.pi / 2) ** 2 + (12 if p.x < 0 else -9) * math.sin(t * math.pi)
        x = QUIET_X[0] + (1 - p.z / h) * (QUIET_X[1] - QUIET_X[0]) + bend
        return x, QUIET_Y[0] + t * (QUIET_Y[1] - QUIET_Y[0])

    def colour(spot, life=1.0):
        return tuple(np.minimum(aim / clouds.at(*spot) * life, 1))

    def side(pts, spot):
        m.face(pts, [clouds.uv(*spot(p)) for p in pts], [colour(spot(p)) for p in pts])

    for turn in (0, 180):
        grid = {}
        for i, x in enumerate(xs):
            for j, z in enumerate(zs):
                inside = 0 < i < 4 and 0 < j < 3
                p = V((x + (m.vary(.06) if inside and i != 2 else 0), -d / 2, z + (m.vary(.06) if inside else 0)))
                n = V((m.vary(.05), -1, m.vary(.05))) if inside else V((0, -1, 0))
                grid[i, j] = p, n.normalized(), 1 + m.vary(.03) if inside else 1
        plain = turn == 180                     # the side towards the rooms: two calm fields
        with m.at(turn=turn):
            if plain:
                for a, b in ((-w / 2, 0), (0, w / 2)):
                    pts = [V((a, -d / 2, 0)), V((b, -d / 2, 0)), V((b, -d / 2, h)), V((a, -d / 2, h))]
                    m.face(pts, [clouds.uv(*place(q)) for q in pts], [colour(place(q)) for q in pts], normals=[V((0, -1, 0))] * 4)
            for i in range(0 if plain else 4):
                for j in range(3):
                    four = [grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]]
                    if (i + j) % 2:             # the diagonals change direction
                        four = four[1:] + four[:1]
                    m.face([q[0] for q in four], [clouds.uv(*place(q[0])) for q in four],
                           [colour(place(q[0]), q[2]) for q in four], normals=[q[1] for q in four])
            # The narrow sides go on from the front without a break in the picture. Each half does its own half.
            back = V((0, d / 2, 0))
            for j in range(3):
                a, b = V((w / 2, -d / 2, zs[j])), V((w / 2, -d / 2, zs[j + 1]))
                side([a, a + back, b + back, b], lambda p: (place(p)[0], QUIET_Y[0] + (p.y + d / 2) * 200))
            for i in range(2):                  # top and bottom lie on the next piece
                for z in (0, h):
                    a, b = V((xs[i * 2], -d / 2, z)), V((xs[i * 2 + 2], -d / 2, z))
                    ring = [a, b, b + back, a + back] if z else [b, a, a + back, b + back]
                    side(ring, lambda p: (place(p)[0] + (p.y + d / 2) * (-200 if p.z else 200), place(p)[1]))


# ---- dressed stone -------------------------------------------------------------------------------

@finish.model("block", "Quader", "Dressed block", "stone", [.5, .22, .34], variants=3, collider="box", tris=(60, 220))
def block(m, v):
    """Ashlar. The mason first cuts a flat margin along the edges, checks it with the straightedge and then
    dresses the middle, which stays a few millimetres proud. Bed faces are flat to the edge, they carry.
    Edges break off in transport and setting: a narrow uneven arris all around, a larger broken corner on two stones of three."""
    m.ground, m.shade = False, .6
    size = V((.5, .34, .22))
    bm = box(size)
    for e in [(0, a, b) for a in (-1, 1) for b in (-1, 1)] + [(a, b, 0) for a in (-1, 1) for b in (-1, 1)]:
        cut(bm, V(e) + V([m.vary(.022) if c == 0 else m.vary(.12) for c in e]), m.rng.uniform(.005, .0095))
    for a in (-1, 1):       # edges that run through the wall: worn towards the faces, whole in the middle, or light falls through
        for b in (-1, 1):
            for c in (-1, 1):
                cut(bm, V((a, c * m.rng.uniform(.045, .075), b)), m.rng.uniform(.008, .012))
    # broken corners, flat and wide rather than deep: no light may fall through at the plaster
    chips = (((.5, -1, -1.3), .012, (-1, .5, 1.2), .012), ((-.7, -1, 1.6), .024, (1, .6, -1), .010), ((1, .8, 1.5), .022, (-.5, -.9, -1.4), .012))[v]
    for c, deep in (chips[:2], chips[2:]):
        cut(bm, V(c), deep)
    tidy(bm, .003, .02)
    # Each upright face gets a margin and a dressed middle. Front and back stand a little proud there, the
    # ends stay flat: they touch the neighbour, and a groove through the wall would let light through.
    keys = set()
    for f in [f for f in bm.faces if abs(f.normal.z) < .2 and max(abs(f.normal.x), abs(f.normal.y)) > .985]:
        n, front = f.normal.copy(), abs(f.normal.y) > .9
        across = V((0, 0, 1)).cross(n)
        mid = f.calc_center_bounds()
        ring = list(f.verts)
        w, h = (max(abs((q.co - mid).dot(d)) for q in ring) for d in (across, V((0, 0, 1))))
        inner = {}
        for x in (-1, 1):
            for z in (-1, 1):
                p = mid + across * x * (w - .027 + m.vary(.005)) + V((0, 0, z * (h - .024 + m.vary(.004)))) + n * (.0035 if front else 0)
                inner[x, z] = bm.verts.new(p)
                keys.add(tuple(round(c, 4) for c in p))
        corner = [inner[1 if (q.co - mid).dot(across) > 0 else -1, 1 if q.co.z > mid.z else -1] for q in ring]
        bm.faces.remove(f)
        for i, q in enumerate(ring):
            k = (i + 1) % len(ring)
            bm.faces.new([q, ring[k], corner[k]] if corner[i] is corner[k] else [q, ring[k], corner[k], corner[i]])
        bm.faces.new([inner[c] for c in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    stone_ = ((1.0, .965, .91), (.925, .90, .865), (.985, .93, .855))[v]
    half = size / 2

    def tone(p, n):
        t = stone_
        if abs(n.z) > .3 and abs(n.z) < .93:    # upper and lower arris: dust and dirt in the bed joint
            t = times(t, (.66, .63, .59) if n.z < 0 else (.80, .775, .74))
        elif abs(n.x) > .3 and abs(n.y) > .3:   # upright arris: hands, shoulders and rain
            t = times(t, 1.06)
        elif abs(n.z) < .3:
            if tuple(round(c, 4) for c in p) in keys:
                t = times(t, .97)
            else:
                t = times(t, 1.02 if p.z > 0 else .95)
        return t

    skin(m, bm, size, tone, density=88, tall=1.25, smooth=52, like=(1.03, 1.0, .95), even=.8, aim=.93, pick=v)


# ---- boulders and paving -------------------------------------------------------------------------

@finish.model("stone", "Findling", "Boulder", "stone", [[.34, .20, .28], [.36, .175, .27], [.31, .22, .29]], variants=3, collider="box", tris=(60, 220))
def boulder(m, v):
    """A stone that has lain in the ground for long: blunt all around, one flatter side on top, widest just
    above the earth, which has coloured its foot."""
    m.ground, m.shade, m.reach = True, .55, .12
    size = V(((.34, .28, .20), (.36, .27, .175), (.31, .29, .22))[v])
    bm = box(size)
    hs = size / 2
    for k in range(11):                         # blows from all sides, evenly spread, then shaken; every one leaves a flat
        z = (.86, .62, .74, .50, .34, .55, .18, .05, .40, -.20, -.28)[k]
        a = k * 2.39996 + v * 1.1 + m.vary(.35)
        n = V((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z + m.vary(.10))).normalized()
        egg = math.sqrt(sum((n[i] * hs[i]) ** 2 for i in range(3)))         # an egg would end here
        far = max(n.dot(q.co) for q in bm.verts)
        cut(bm, n, max(0, far - egg * m.rng.uniform(.97, 1.13) * (1 if z > 0 else 1.1)))
    tidy(bm, .022, .16)
    soften(bm, .015, 16)
    for q in bm.verts:
        q.co += V((m.vary(.003), m.vary(.003), m.vary(.003)))
    lo, hi = (V([f(q.co[i] for q in bm.verts) for i in range(3)]) for f in (min, max))
    for q in bm.verts:                          # exactly as large as announced
        q.co = V([((q.co[i] - lo[i]) / (hi[i] - lo[i]) - .5) * size[i] for i in range(3)])
    low, high = -hs.z, hs.z
    bm.normal_update()
    base = ((.97, .935, .875), (.855, .86, .855), (.93, .865, .78))[v]

    def tone(p, n):
        t = (p.z - low) / (high - low)
        c = mix((.43, .37, .29), base, t / .45)                       # earth, splashed up by rain
        c = times(c, .94 + .10 * max(0, n.z))
        if v == 1:                                                      # moss on the side away from the sun
            c = mix(c, (.63, .66, .42), min(.5, (t - .5) * 1.3 * max(0, n.z * .5 + n.y * .8 - n.x * .3)))
        return c

    skin(m, bm, size, tone, density=95, smooth=58, like=base, even=.45, aim=.97, pick=v)


# Outlines of the paving stones, as part of length and depth. No two alike: loaves, wedges, one broken corner.
COBBLES = (
    [(-.5, -.36), (-.40, -.5), (.36, -.49), (.5, -.30), (.48, .36), (.37, .5), (-.35, .48), (-.49, .33)],
    [(-.47, -.40), (-.22, -.5), (.42, -.45), (.5, -.22), (.46, .38), (.28, .5), (-.38, .47), (-.5, .12)],
    [(-.5, -.18), (-.36, -.45), (.28, -.5), (.47, -.40), (.5, .28), (.39, .5), (-.40, .49), (-.48, .36)],
    [(-.48, -.42), (-.34, -.49), (.20, -.47), (.5, -.44), (.47, .20), (.34, .46), (-.28, .5), (-.5, .30)],
    [(-.5, -.34), (-.30, -.5), (.40, -.5), (.49, -.36), (.5, .42), (.16, .48), (-.40, .50), (-.46, .10)],
    [(-.46, -.47), (.05, -.5), (.44, -.38), (.5, -.05), (.45, .44), (.10, .5), (-.42, .44), (-.5, -.10)],
)


def anchor(bm, size):
    """One tiny triangle deep in the ground. It keeps the measured height of a stone whose lower part is left out,
    because nobody can ever see it: kits go on asking for the whole stone."""
    a = min(size) * .04
    bm.faces.new([bm.verts.new(p) for p in ((-a, -a, 0), (0, a, 0), (a, -a, 0))])


@finish.model("cobble", "Pflasterstein", "Cobble", "stone", [.24, .13, .19], variants=12, tris=(20, 60))
def cobble(m, v):
    """Field stone split and set on end, 16 to 20 cm deep and 16 to 32 long, longer side across the street (experience
    value for old village streets). Wheels and feet have worn the top to a low loaf. Joints are full of sand: what
    lies lower than two fingers below the top is the colour of earth.
    0 to 5 are whole stones. 6 to 11 are the same stones for streets: only the head is there, 4 cm of it, because fifteen
    thousand of them lie in a town. Lay those with sand or earth not more than 3.5 cm below their top."""
    whole, v = v < 6, v % 6
    m.ground, m.shade, m.reach = False, .3, .1
    w, d, h = .24, .19, .13
    pts = [V((x * w, y * d, 0)) for x, y in COBBLES[v]]
    bm = bmesh.new()
    rows = []
    for z, s, wild in ((0, .90, 0), (.100, 1, 0), (.1215, .865, .0035)) if whole else ((.090, 1, 0), (.1215, .865, .0035)):
        rows.append([bm.verts.new((p.x * s + m.vary(wild), p.y * s * (.97 if s < 1 else 1) + m.vary(wild), z + m.vary(wild) * .7)) for p in pts])
    for a, b in zip(rows, rows[1:]):
        for j in range(8):
            bm.faces.new((a[j], a[(j + 1) % 8], b[(j + 1) % 8], b[j]))
    top = bm.verts.new((m.vary(.03), m.vary(.02), h))
    for j in range(8):
        bm.faces.new((rows[-1][j], rows[-1][(j + 1) % 8], top))
    bm.faces.new(rows[0][::-1]) if whole else anchor(bm, (w, d, h))
    bm.normal_update()
    # one quarry, but not one bank: grey-blue, grey-brown, one reddish
    base = ((.95, .925, .88), (.865, .875, .885), (.93, .87, .80), (.90, .895, .875), (.83, .825, .82), (.91, .835, .79))[v]

    def tone(p, n):
        return mix((.40, .345, .275), times(base, 1.09 if p.z > .126 else .96), (p.z - .092) / .027)

    skin(m, bm, V((w, d, h)), tone, density=88, smooth=75, like=base, even=.75, aim=.94, pick=v)


@finish.model("slab", "Gehwegplatte", "Paving slab", "stone", [[.62, .07, .50], [.58, .07, .52], [.66, .07, .48], [.60, .07, .50]] * 2, variants=8, tris=(36, 90))
def slab(m, v):
    """A split flagstone. Its sides were struck with the hammer and are never quite straight, the corners are blunt,
    the upper edge is worn round by feet. A shallow step of 3 mm runs over it where the layer broke off. No big
    broken corner: that one would be found again at once on a square with two hundred slabs.
    0 to 3 are whole slabs, also for steps and the top of a wall. 4 to 7 are the same slabs for paving: they have only the
    upper 4 cm and no underside. Lay those with sand or earth not more than 3.5 cm below their top."""
    whole, v = v < 4, v % 4
    m.ground, m.shade = False, .25
    w, d, h = ((.62, .50, .07), (.58, .52, .07), (.66, .48, .07), (.60, .50, .07))[v]
    c = [m.rng.uniform(.012, .026) for _ in range(4)]                           # how blunt the corners are
    dent = lambda: m.rng.uniform(.001, .0065)
    x, y = w / 2, d / 2
    loop = [(-x + c[0], -y), (m.vary(.12), -y + dent()), (x - c[1], -y), (x, -y + c[1] * .8), (x, y - c[2] * .8),
            (x - c[2], y), (m.vary(.12), y - dent()), (-x + c[3], y), (-x, y - c[3] * .8), (-x, -y + c[0] * .8)]
    bm = bmesh.new()
    n = len(loop)

    def ring(z, by, wild=0):
        return [bm.verts.new((p * (1 - 2 * by / w), q * (1 - 2 * by / d), z + m.vary(wild))) for p, q in loop]

    rows = [ring(0, .004) if whole else ring(h - .042, 0), ring(h - .0015, .0095, .0008), ring(h - .0005, .055, .0006)]
    for a, b in zip(rows, rows[1:]):
        for j in range(n):
            bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    bm.faces.new(rows[-1])
    bm.faces.new(rows[0][::-1]) if whole else anchor(bm, (w, d, h))
    # the line of the cleft runs slanting over the slab, one side lies a little lower
    a, shift = ((.35, .06), (-.55, -.05), (1.2, .02), (.1, -.09))[v]
    way = V((math.cos(a + 1.57), math.sin(a + 1.57), 0))
    bm.normal_update()
    lid = [f for f in bm.faces if len(f.verts) > 4 and f.normal.z > .5]
    bmesh.ops.bisect_plane(bm, geom=lid + list(lid[0].edges) + list(lid[0].verts), plane_co=way * shift, plane_no=way)
    for q in bm.verts:
        if q.co.z > h - .003:
            q.co.z += .0005 if q.co.dot(way) <= shift + .002 else -.0022
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.normal_update()
    base = ((1.0, .955, .885), (.865, .86, .85), (.96, .885, .79), (.91, .905, .89))[v]

    def tone(p, nn):
        rim = max(abs(p.x) / x, abs(p.y) / y)
        if nn.z < .5:
            return times(base, mix((.62, .58, .52) if whole else (.55, .485, .395), .80, (p.z - (0 if whole else .030)) / .032))
        return times(base, mix(1.05, .80, (rim - .78) / .2))

    skin(m, bm, V((w, d, h)), tone, density=66, smooth=42, like=(1.01, 1.0, .98), even=.85, aim=.94, pick=v)

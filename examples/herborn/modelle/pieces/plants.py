# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Trees, hedge, bushes, grass, flowers, cabbages. They use the material sheet-cut: leaves are pictures
with holes (leaves.py models and renders them).

Everything here grows: first the wood (trunk, limbs, side branches), then leaf sprays that sit with their stem
foot on a branch. Leaves gather at the outer part of every limb, so that masses and the sky between them
follow from the branches. Sizes are experience values for young town and garden trees: trunk 12 to 18 cm
thick at 4 to 5 m height, lowest limb above 1.2 m, leaves 8 to 12 cm long.
"""

import math
import random

import numpy as np

from toolkit.craft import pole
from toolkit.finish import model
from toolkit.layout import CELLS, HEIGHT, LEAVES_TOP, WIDTH
from toolkit.model import TAU, V

UP = V((0, 0, 1))


# ---- tools ---------------------------------------------------------------------------------------

def unit(v, other=(0, 0, 1)):
    v = V(v)
    return v.normalized() if v.length > 1e-6 else V(other)


def patch(m, rows, cell, tone=1.0, normal=None, smooth=0, crop=(0, 1), flip=False, tall=(0, 1), cut=None, both=False):
    """A leaf picture on a bent net of points. rows: from the stem foot to the tip, each from left to right.
    crop, tall: which part of the picture (0 to 1). normal: function of the point; the light comes from
    there. tone: number, colour, or function (row, column). cut: (half, full) keeps x between -half and
    half and moves what sticks out by `full` to the other end, so that pieces join without a gap.
    both: one skin for each side, four millimetres apart. Engines turn the normal round on the back of a
    face, and grass that should take its light from above would be black from every second direction."""
    name, number = cell
    places = CELLS[name]
    cx, cy, n = places[number % len(places)]
    x0, x1 = cx + .5 + (n - 1) * crop[0], cx + .5 + (n - 1) * crop[1]
    if flip:
        x0, x1 = x1, x0
    r, c = len(rows), len(rows[0])
    rows = [[V(p) for p in row] for row in rows]

    def uv(i, j):
        t = tall[0] + (tall[1] - tall[0]) * i / (r - 1)
        return ((x0 + (x1 - x0) * j / (c - 1)) / WIDTH, 1 - (LEAVES_TOP + cy + n - .5 - (n - 1) * t) / HEIGHT)

    mid = rows[r // 2][c // 2]
    face = (rows[0][-1] - rows[0][0]).cross(rows[-1][c // 2] - rows[0][c // 2])
    turned = normal is not None and face.dot(normal(mid)) < 0
    shade = tone if callable(tone) else (lambda i, j: tone)
    for i in range(r - 1):
        for j in range(c - 1):
            q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            if turned:
                q.reverse()
            corners = [(rows[a][b], uv(a, b), shade(a, b)) for a, b in q]
            if both:
                gap = face.normalized() * (-.002 if turned else .002)
                skins = [[(p + gap, a, b) for p, a, b in corners], [(p - gap, a, b) for p, a, b in reversed(corners)]]
            else:
                skins = [corners] if cut is None else wrap(corners, *cut)
            for piece in skins:
                ps = [k[0] for k in piece]
                m.face(ps, [k[1] for k in piece], [k[2] for k in piece], smooth, [normal(p) for p in ps] if normal else None)


def wrap(corners, half, full):
    """Cut a face at x = -half and x = half and move what sticks out to the other end."""
    def mix(a, b, t):
        rgb = lambda k: (k,) * 3 if isinstance(k, (int, float)) else k
        return (a[0].lerp(b[0], t), tuple(p + (q - p) * t for p, q in zip(a[1], b[1])), tuple(p + (q - p) * t for p, q in zip(rgb(a[2]), rgb(b[2]))))

    def keep(poly, edge, sign):
        out = []
        for a, b in zip(poly, poly[1:] + poly[:1]):
            da, db = (edge - a[0].x) * sign, (edge - b[0].x) * sign
            if da >= 0:
                out.append(a)
            if da * db < 0:
                out.append(mix(a, b, da / (da - db)))
        clean = [p for p, q in zip(out, out[1:] + out[:1]) if (p[0] - q[0]).length > 2e-3]
        area = sum(((clean[i][0] - clean[0][0]).cross(clean[i + 1][0] - clean[0][0]).length for i in range(1, len(clean) - 1)), 0) if len(clean) > 2 else 0
        return clean if area > 1e-4 else []

    for move in (0, -full, full):
        part = [(a + V((move, 0, 0)), b, c) for a, b, c in corners]
        for edge, sign in ((half, 1), (-half, -1)):
            part = keep(part, edge, sign) if part else part
        if part:
            yield part


def spray(m, foot, grow, face, width, height, cell, tone=1.0, normal=None, fold=.16, arch=0.0, lengths=1, crop=(0, 1), flip=False, cut=None, both=False, tall=(0, 1)):
    """One leafy twig. grow: direction of the stem; face: where its leaves look; fold: how far the sides lie
    back behind the stem, in widths; arch: how far the tip hangs, in heights."""
    g = unit(grow)
    side = g.cross(V(face))
    side = side.normalized() if side.length > .05 else unit(g.cross(V((.3, .9, .2))))
    out = side.cross(g)
    if out.dot(V(face)) < 0:
        side, out = -side, -out
    rows = []
    for i in range(lengths + 1):
        t = i / lengths
        c = V(foot) + g * height * t - UP * arch * height * t * t
        if fold:
            rows.append([c - side * width / 2 - out * width * fold, c, c + side * width / 2 - out * width * fold])
        else:
            rows.append([c - side * width / 2, c + side * width / 2])
    patch(m, rows, cell, tone, normal, crop=crop, flip=flip, cut=cut, both=both, tall=tall)


def growth(rng, start, direction, length, parts=4, rise=.3, wander=.10):
    """Path of a branch: it starts in its direction, wanders a little and turns towards the light."""
    p, d = V(start), unit(direction)
    out = [p.copy()]
    for _ in range(parts):
        d = unit(d + UP * rise / parts + V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1) * .6)) * wander)
        p = p + d * length / parts
        out.append(p.copy())
    return out


def along(path, t):
    """Point and direction at the share t of a path."""
    f = max(0, min(.9999, t)) * (len(path) - 1)
    i = int(f)
    return path[i].lerp(path[i + 1], f - i), (path[i + 1] - path[i]).normalized()


def settle(m, low=0.0):
    """Nothing hangs below the foot: otherwise the lowest leaf would stand on the ground and the trunk in the air."""
    for f in m.faces:
        for p in f.points:
            p.z = max(low, p.z)


def centre(m, size):
    """The box is filled to both sides of the trunk, so that the trunk stands on the origin (and in its
    collider) although no crown is even. size: length, height, depth as in the finished file."""
    settle(m)
    for k, full in ((0, size[0]), (1, size[2])):
        for sign in (-1, 1):
            far = max(p[k] * sign for f in m.faces for p in f.points)
            q = full / 2 / far
            if not .80 < q < 1.25:
                raise ValueError(f"the crown reaches {far:.2f} m instead of {full / 2:.2f} m along {'xy'[k]}, side {sign}")
            for f in m.faces:
                for p in f.points:
                    if p[k] * sign > .12:                   # the trunk keeps its shape
                        p[k] = sign * (.12 + (p[k] * sign - .12) * (full / 2 - .12) / (far - .12))


def polar(azimuth, rise):
    a, b = math.radians(azimuth), math.radians(rise)
    return V((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)))


def stem_rings(line, roots, sides):
    rings = []
    for z, r, flare, x, y in line:
        ring = []
        for j in range(sides):
            a = (j + .5) / sides * TAU
            f = max(math.cos((a - b + math.pi) % TAU - math.pi) for b in roots)
            q = r * (1 + .07 * math.sin(a * 3 + roots[0])) + flare * max(0, (f - .55) / .45)
            ring.append(V((math.cos(a) * q + x, math.sin(a) * q + y, z)))
        rings.append(ring)
    return rings


def trunk(m, line, roots, sides=8, density=80, tone=lambda i: 1.0):
    """line: (height, radius, flare, x, y) from the ground up. roots: directions in which the foot runs out."""
    rings = stem_rings(line, roots, sides)
    with m.part("trunk"):
        m.loft(rings, "bark", density, smooth=55, tone=lambda i, j: (.80, .84, .74) if i == 0 else (.95, .96, .90) if i == 1 else tone(i))
        m.cap(rings[-1])
    return [V((x, y, z)) for z, _, _, x, y in line]


def white_stem(m, name, line, roots, sides):
    """Stem of a birch. The bark is one picture from the ground to the top; it darkens softly towards the foot, higher on
    one side than on the other. On it lie the black marks: cracked plates near the ground, broad ones shaped like a
    lying rhomb where a limb has been, and thin lines round the stem. Every mark bends over one edge of the stem."""
    rng = random.Random(f"{name}{line[0][1]}")
    rings = stem_rings(line, roots, sides)
    rise = [rng.uniform(-.16, .22) for _ in range(sides)]

    def tone(i, j):
        t = step(.02, .78, line[i][0] - rise[j % sides] * min(1, line[i][0] * 3))
        k = 1 - .10 * (i % 2) * (j % 3 == 1)
        return tuple(k * (a + (b - a) * t) for a, b in zip((.155, .145, .135), (.83, .81, .76)))

    def skin(z, j):
        for (z0, *_), (z1, *_), a, b in zip(line, line[1:], rings, rings[1:]):
            if z <= z1:
                return a[j % sides].lerp(b[j % sides], (z - z0) / (z1 - z0))
        return rings[-1][j % sides].copy()

    with m.part(name):
        m.loft(rings, "paint", 80, grain="around", smooth=55, tone=tone)
        m.cap(rings[-1])
    top = line[-1][0]
    marks = [(rng.uniform(.06, .74), rng.uniform(.10, .24), rng.uniform(.16, .46), .55) for _ in range(sides + 4)]      # plates
    marks += [(.55 + (top * .62 - .55) * ((i + rng.uniform(0, .9)) / 11) ** 1.1, rng.uniform(.045, .100), rng.uniform(.55, .98), .36) for i in range(11)]
    marks += [(.60 + (top * .60 - .60) * (i + rng.uniform(0, .9)) / 13, rng.uniform(.010, .020), rng.uniform(.40, .95), .50) for i in range(13)]
    w = m.window("bark", 80, .2)
    with m.part(name + ".marks"):
        for i, (z, h, wide, k) in enumerate(marks):
            j = (i * 3 + rng.randrange(2)) % sides
            mid = sum((skin(z, q) for q in range(sides)), V((0, 0, 0))) / sides
            edge, left, right = skin(z, j), skin(z, j - 1), skin(z, j + 1)
            slip = rng.uniform(-.012, .012) if h < .11 else 0
            pts = [skin(z - h * rng.uniform(.35, .6), j), edge.lerp(right, wide * rng.uniform(.7, 1)) + UP * slip, skin(z + h * rng.uniform(.35, .6), j), edge.lerp(left, wide * rng.uniform(.7, 1)) - UP * slip]
            ns = [unit(V((p.x - mid.x, p.y - mid.y, 0))) for p in pts]
            pts = [p + n * .0028 for p, n in zip(pts, ns)]
            uv = [w.uv(0, .05), w.uv(.06, .1), w.uv(0, .15), w.uv(-.06, .1)]
            for q in ((0, 1, 2), (2, 3, 0)):
                m.face([pts[c] for c in q], [uv[c] for c in q], (k, k, k), 0, [ns[c] for c in q])
    m.joint(name, name + ".marks")
    return [V((x, y, z)) for z, _, _, x, y in line]


# ---- tools for crowns ------------------------------------------------------------------------------

TALL = (.022, .962)         # never closer than 6 to 10 pixels to the rim of a cell: smaller versions mix in what is beyond


def picture(name, number, crop, tall=TALL):
    """A picture: cell, part of the cell it fills, and its width per height."""
    return (name, number, crop, (crop[1] - crop[0]) / (tall[1] - tall[0]), tall)


LIME = picture("oak", 0, (.03, .97))
BIRCH = picture("oak", 1, (.02, .48))
OVAL = picture("oak", 1, (.52, .98))
HAZEL = picture("hazel", 0, (.03, .97))
ROBUR = picture("conifer", 0, (.525, .985), (.004, .955))      # lobed oak leaves
BOUGH = picture("conifer", 0, (.008, .462), (.006, .612))      # a whole spruce bough
TUFT_ = picture("conifer", 0, (.008, .490), (.645, .970))      # end of a pine limb


def leafy(m, foot, grow, face, height, pic, tone, normal, flip=False, width=1.0, fold=0, arch=0.0, lengths=1, tall=None):
    """A spray with one of the pictures above."""
    name, number, crop, slim, own = pic
    spray(m, foot, grow, face, height * slim * width, height, (name, number), tone, normal, fold=fold, arch=arch, lengths=lengths, crop=crop, flip=flip, tall=tall or own)


def scatter_dir(rng):
    return unit((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1)))


def pick(rng, pictures):
    roll = rng.random()
    for q, pic in pictures:
        roll -= q
        if roll <= 0:
            break
    return pic


def step(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Crown:
    """Outline of a crown: outer radius for every height and compass direction. profile: list of (share of
    the height, share of the widest radius); lumps: how uneven it is."""

    def __init__(self, rng, foot, top, radii, profile, lumps=.12, lean=(0, 0)):
        self.foot, self.top, self.radii, self.profile, self.lumps, self.lean = foot, top, radii, profile, lumps, lean
        self.p = [rng.random() * TAU for _ in range(4)]
        self.mid = V((lean[0] * .5, lean[1] * .5, foot + (top - foot) * .46))
        self.half = (top - foot) / 2

    def share(self, t):
        for (a, x), (b, y) in zip(self.profile, self.profile[1:]):
            if a <= t <= b:
                q = (t - a) / (b - a)
                return x + (y - x) * (q * q * (3 - 2 * q))
        return 0

    def axis(self, z):
        t = max(0, min(1, (z - self.foot) / (self.top - self.foot)))
        return V((self.lean[0] * t, self.lean[1] * t, z))

    def radius(self, z, a):
        t = (z - self.foot) / (self.top - self.foot)
        if not 0 <= t <= 1:
            return .02
        wave = math.sin(2 * a + self.p[0] + 2.2 * t) + .8 * math.sin(3 * a + self.p[1] - 4 * t) + .6 * math.sin(5 * a + self.p[2] + 7 * t)
        x, y = math.cos(a) / self.radii[0], math.sin(a) / self.radii[1]
        return self.share(t) * (1 + self.lumps * wave * .6) / math.hypot(x, y)

    def deep(self, p):
        """0 on the axis, 1 on the outline."""
        c = self.axis(p.z)
        x, y = p.x - c.x, p.y - c.y
        return math.hypot(x, y) / max(.03, self.radius(min(self.top - .01, max(self.foot + .01, p.z)), math.atan2(y, x)))

    def light(self, p):
        """Direction from the middle of the crown, as on a smooth body of this size."""
        q = p - self.mid - V((self.lean[0], self.lean[1], 0)) * ((p.z - self.mid.z) / (2 * self.half))
        return unit((q.x / self.radii[0] ** 2, q.y / self.radii[1] ** 2, q.z / (self.half * 1.1) ** 2))


# ---- crowns ---------------------------------------------------------------------------------------
# A crown grows as it does outside: limbs leave the trunk one after the other round the stem, each carries side
# branches, and the sprays sit on the outer part of these. So the leaves of one limb make a long sloping mass
# that lies over the next one here and leaves the sky open there; no ball is laid anywhere. What grows in the
# middle of a mass is dark and what stands out of it is light: both follow from how densely the leaves stand.

class Limb:
    """path: points; r: thickness at every point; mother, at: where it begins; bare: share without leaves."""

    def __init__(self, path, mother=None, at=0.0, bare=.4, weight=1.0):
        self.path, self.mother, self.at, self.bare, self.weight = [V(p) for p in path], mother, at, bare, weight
        self.own = [p - self.path[0] for p in self.path]    # the shape alone: it is carried along when the mother is moved
        self.r, self.stem = None, False                     # stem: the leading stem itself, which trunk() has made

    def length(self):
        return sum((b - a).length for a, b in zip(self.path, self.path[1:]))


def on_heart(heart, z):
    for a, b in zip(heart, heart[1:]):
        if z <= b.z:
            return a.lerp(b, max(0, (z - a.z) / max(1e-6, b.z - a.z)))
    return heart[-1].copy()


def scaffold(rng, crown, hearts, count=12, start=1.3, stop=.93, rise=(28, 62), bend=(-6, 8), reach=(.86, 1.0), short=.22, sides=3.2, side=.50, angle=(42, 64), bare=.44, points=4,
             wander=.10, lift=.12, leader=.55, crowd=1.0, first=.30, roll=(-12, 55)):
    """Limbs and side branches. hearts: one or more leading stems. count: limbs; start: height of the lowest; stop:
    share of the crown height at which the highest begins; rise: angle in degrees below and above; bend: how much
    that angle changes along the limb, below and above; short: share of the limbs that stay inside the crown;
    sides: side branches per metre; side: their length, in lengths of the limb; lift: how far their tips turn up."""
    out, a0 = [], rng.uniform(0, 360)
    for i in range(count):
        h = max(0, min(1, (i + .5 + rng.uniform(-.34, .34)) / count)) ** crowd
        heart = hearts[i % len(hearts)]
        z = min(start + (crown.foot + (crown.top - crown.foot) * stop - start) * h, heart[-1].z)
        p = base = on_heart(heart, z)
        az = a0 + i * 137.5 + rng.uniform(-20, 20)
        if len(hearts) > 1:                                 # away from the other stem
            away = base - sum((on_heart(q, z) for q in hearts), V((0, 0, 0))) / len(hearts)
            if away.length > .05:
                d = polar(az, 0) + away.normalized() * .9
                az = math.degrees(math.atan2(d.y, d.x))
        e = rise[0] + (rise[1] - rise[0]) * h + rng.uniform(-9, 9)
        turn = bend[0] + (bend[1] - bend[0]) * h + rng.uniform(-8, 8)
        goal = rng.uniform(.48, .70) if 0 < i < count - 1 and rng.random() < short else rng.uniform(*reach)
        whole = max(.3, crown.radius(max(crown.foot + .1, min(crown.top - .1, z + .3)), math.radians(az)) / math.cos(math.radians(min(70, max(0, e)))))
        line, l, sway = [p.copy()], 0, rng.uniform(-1, 1) * 200 * wander
        while l < whole * 1.5 and (l < .22 or crown.deep(p) < goal) and p.z < crown.top - .04:
            p = p + polar(az + sway * math.sin(l / whole * 4), e + turn * l / whole) * .05
            l += .05
            line.append(p.copy())
        out.append(Limb([line[round(k * (len(line) - 1) / points)] for k in range(points + 1)] if l > .5 else [line[0], line[len(line) // 2], line[-1]], bare=bare))
    for limb in list(out):
        l = limb.length()
        n = max(1, round(l * sides)) if l > .35 else 0
        way = rng.choice((-1, 1))
        for j in range(n):
            u = first + (.95 - first) * (j + rng.uniform(.1, .9)) / n
            p, d = along(limb.path, u)
            way = -way
            s = unit(d.cross(UP), (1, 0, 0))
            up = s.cross(d)
            b, c = math.radians(rng.uniform(*angle)), math.radians(rng.uniform(*roll))
            q = unit(d * math.cos(b) + (s * way * math.cos(c) + up * math.sin(c)) * math.sin(b))
            k = max(.16, l * side * (1.18 - .72 * u) * rng.uniform(.62, 1.2))
            for _ in range(5):
                if crown.deep(p + q * k) < 1.02:
                    break
                k *= .82
            path = [p, p + q * k * .5 + scatter_dir(rng) * k * wander * .5, p + q * k + UP * k * lift]
            out.append(Limb(path if k > max(.55, .36 * max(crown.radii)) else [path[0], path[2]], limb, u, bare=.22))
    if leader:
        for heart in hearts:                                # the stem itself goes on into the crown
            low = on_heart(heart, heart[-1].z * (1 - leader) + start * leader)
            z = crown.top - rng.uniform(.10, .18)
            tip = heart[-1] + V((rng.uniform(-.06, .06), rng.uniform(-.06, .06), max(.05, z - heart[-1].z if heart is hearts[0] else .18)))
            out.append(Limb([low, heart[-1], tip], bare=.15, weight=1.1))
            out[-1].stem = True
    return out


def windows(crown, limbs, size, half, around=.5, allow=.17):
    """Judges a scaffold before a single leaf grows, 0 is best: does it reach the box on all four sides and the top by
    itself, and is there, from eight sides, no single large window in the crown? Many small ones are wanted.
    around: how far the sprays reach from their branch, in metres; allow: radius of a window that may be."""
    bad, spots = 0.0, []
    for q in limbs:
        for k in range(7):
            u = q.bare + (1 - q.bare) * k / 6
            spots.append(tuple(along(q.path, u)[0]))
    spots = np.array(spots)
    for axis in (0, 1):
        for sign in (-1, 1):
            bad += 1.6 * abs(math.log(max(.1, (spots[:, axis] * sign).max() + around * .55) / half[axis]))
    zs = np.linspace(crown.foot + (crown.top - crown.foot) * .16, crown.top - (crown.top - crown.foot) * .16, 12)
    for k in range(8):
        a = math.pi * k / 8
        flat = spots[:, 0] * math.cos(a) + spots[:, 1] * math.sin(a)
        worst = 0
        for z in zs:
            r = .84 * .5 * (crown.radius(z, a) + crown.radius(z, a + math.pi))
            for u in np.linspace(-r, r, 9):
                worst = max(worst, np.sqrt((flat - u) ** 2 + (spots[:, 2] - z) ** 2).min())
        bad += max(0, worst - around * .62 - allow) * 2.2
    return bad


def corners(foot, grow, face, s, slim, twist=0.0, fold=0.0):
    """The points of one card: rows from foot to tip. Its picture keeps its proportions. twist: it is wrung, so that
    it is no flat sheet; fold: both sides lie back behind the stem like an open book (four triangles)."""
    g = unit(grow)
    side = g.cross(V(face))
    side = side.normalized() if side.length > .05 else unit(g.cross(V((.3, .9, .2))))
    out = side.cross(g)
    half = side * s * slim / 2
    if fold:
        back = out * s * slim * fold
        half = half * math.sqrt(max(.2, 1 - 4 * fold * fold))
        return [[foot + g * s * t - half - back * .5, foot + g * s * t + back * .5, foot + g * s * t + half - back * .5] for t in (0, 1)]
    w = out * twist * s * .5
    return [[foot - half - w * -1, foot + half - w], [foot + g * s - half - w, foot + g * s + half + w]]


VIEWS = [(a, math.radians(-12 if abs(a) < 1 else -8), need) for a, need in ((0, .50), (.62, .44), (-.62, .44), (1.15, .27), (-1.15, .27), (1.57, .15), (-1.57, .15))]


def shown(rows, az):
    """How much of a card a walker sees who comes from its side of the tree: the least of seven directions, compared
    with what is wanted there. Below 1 it shows its edge and looks like a tuft of blades."""
    ps = [p for row in rows for p in row]
    if len(ps) == 4:
        tris = ((ps[0], ps[1], ps[3]), (ps[0], ps[3], ps[2]))
    else:
        tris = ((ps[0], ps[1], ps[4]), (ps[0], ps[4], ps[3]), (ps[1], ps[2], ps[5]), (ps[1], ps[5], ps[4]))
    ns = [(b - a).cross(c - a) for a, b, c in tris]
    full = sum(n.length for n in ns)
    worst = 9
    for turn, rise, need in VIEWS:
        v = V((math.cos(az + turn) * math.cos(rise), math.sin(az + turn) * math.cos(rise), math.sin(rise)))
        worst = min(worst, sum(abs(n.dot(v)) for n in ns) / full / need)
    return worst


def sprays(rng, crown, limbs, count, size, pictures, flat=.60, up=.30, folded=.20, tries=10, manner="spray", hang=(1, 2, 2, 3), out=.25, loose=.10):
    """Places and directions of all sprays. They are spread evenly over the leafy lengths of the limbs, turn by turn
    to both sides, and lean out of them by 25 to 75 degrees. Of several positions each takes the one that shows most
    leaves to people on the ground; the worst ones are folded along the stem. Returns (limb, share, corners
    relative to that place, picture, flip)."""
    spots = []
    lengths = [(q, q.length() * (1 - q.bare) * q.weight) for q in limbs]
    total = sum(l for _, l in lengths)
    for q, l in lengths:
        n = max(2, round(count * l / total))
        spots += [(q, 1 if j == 0 else q.bare + (1 - q.bare) * (1 - (j + rng.uniform(-.3, .3)) / n), j) for j in range(n)]
    made, way = [], 1
    for q, u, j in spots:
        p, d = along(q.path, u)
        az = math.atan2(p.y - crown.axis(p.z).y, p.x - crown.axis(p.z).x)
        pic = pick(rng, pictures)
        s = size * rng.uniform(.80, 1.14)
        away = V((math.cos(az), math.sin(az), 0))
        if manner == "hang" and j:
            # a birch twig: leaves the limb outwards, then hangs; two or three pictures in a row make one long strand
            foot, d_ = V((0, 0, 0)), unit(away * rng.uniform(.4, 1.0) + scatter_dir(rng) * .7 + UP * rng.uniform(-.5, .25))
            for k in range(rng.choice(hang)):
                best = None
                for _ in range(tries):
                    face = scatter_dir(rng)
                    grow = unit(d_ + scatter_dir(rng) * .18)
                    rows = corners(foot - grow * s * .04, grow, face, s, pic[3], twist=rng.uniform(.16, .34) * rng.choice((-1, 1)))
                    good = shown(rows, az)
                    if best is None or good > best[0]:
                        best = (good, rows, grow)
                if p.z + foot.z + best[2].z * s < crown.foot * .72:
                    break
                made.append([q, u, best[1], pic, rng.random() < .5])
                foot = foot + best[2] * s * .93
                d_ = unit(-UP + away * rng.uniform(-.05, .28) + scatter_dir(rng) * .10)
                s *= rng.uniform(.84, .98)
            continue
        way, best = -way, None
        for _ in range(tries):
            turn = scatter_dir(rng)
            turn.z = turn.z * flat + up
            turn = unit(turn - d * turn.dot(d))
            side = d.cross(UP)
            if side.length > .2 and turn.dot(side) * way < 0 and rng.random() < .7:
                turn = unit(turn - side * 2 * turn.dot(side) / side.length_squared)
            a = math.radians(rng.uniform(0, 24) if j == 0 else rng.uniform(10, 34) if rng.random() < loose else rng.uniform(32, 82))
            grow = unit(d * math.cos(a) + turn * math.sin(a) + UP * .10 + away * out * rng.random())
            if manner == "brush":
                grow = unit(d * rng.uniform(.25, .75) + UP * rng.uniform(.55, 1.1) + turn * rng.uniform(.1, .7))
            face = unit(away * .55 + UP * .45 + scatter_dir(rng) * .75)
            rows = corners(-grow * s * rng.uniform(.04, .14), grow, face, s, pic[3], twist=rng.uniform(.16, .36) * rng.choice((-1, 1)))
            good = shown(rows, az) * rng.uniform(.9, 1.1)
            if best is None or good > best[0]:
                best = (good, rows, grow, face)
            if good > 1.25:
                break
        made.append([q, u, best[1], pic, rng.random() < .5, best])
    # the ones that show least are folded
    plain = sorted((k for k in made if len(k) > 5), key=lambda k: k[5][0])
    for k in plain[:round(folded * len(plain))]:
        good, rows, grow, face = k[5]
        s = (rows[1][0] + rows[1][1] - rows[0][0] - rows[0][1]).length / 2
        k[2] = corners((rows[0][0] + rows[0][1]) / 2, grow, face, s, k[3][3], fold=.20)
    return [k[:5] for k in made]


def grown(m, size, crown, heart, wood, leaves, others=(), low=.62, soft=.27, tint=(1, 1, 1), hue=.07, bark=(.92, .93, .87), thick=1.0, tip=.0045, density=90, redden=None, search=60):
    """A whole crown on a finished trunk. size: length, height, depth as in the finished file. The limbs are lengthened
    or shortened until the crown fills its box; the sprays go along and are never squeezed.
    low: tone of the leaves deepest inside; soft: how far a leaf counts as a neighbour, in metres (about a third of
    the thickness of a mass); thick: thickness of the limbs; redden: tone of the limbs, if not that of the trunk."""
    rng = random.Random(m.rng.random())
    hearts = [[V(p) for p in heart]] + [[V(p) for p in q] for q in others]
    best = None
    for _ in range(search):                                 # several trees sprout, the best one is kept
        young = scaffold(rng, crown, hearts, **wood)
        good = windows(crown, young, size, (size[0] / 2, size[2] / 2), leaves["size"])
        if best is None or good < best[0]:
            best = (good, young)
    limbs = best[1]
    cards = sprays(rng, crown, limbs, **leaves)
    begin = wood.get("start", 1)
    main = [q for q in limbs if q.mother is None]
    first = {id(q): [p.copy() for p in q.path] for q in main}
    far = {(0, 1): 1.0, (0, -1): 1.0, (1, 1): 1.0, (1, -1): 1.0}
    high = 1.0

    def stretch():
        for q in main:
            old = first[id(q)]
            for i, p in enumerate(old):
                k = i / (len(old) - 1)
                k = (1.0 if q.stem and i == len(old) - 1 else 0.0) if q.stem else min(1, k * 1.8)
                r = V(p)
                for axis in (0, 1):
                    if not q.stem:
                        r[axis] = p[axis] * (far[axis, 1 if p[axis] > 0 else -1] * k + 1 - k)
                r.z = p.z + (p.z - begin) * (high - 1) * k
                q.path[i] = r
        for q in limbs:
            if q.mother is not None:
                p, _ = along(q.mother.path, q.at)
                q.path = [p + o for o in q.own]

    def spread():
        return [[[along(q.path, u)[0] + p for p in row] for row in rows] for q, u, rows, _, _ in cards]

    half, worst = (size[0] / 2, size[2] / 2), 9
    for turn in range(14):
        stretch()
        net = spread()
        flat = [p for rows in net for row in rows for p in row]
        worst = top = max(p.z for p in flat)
        worst = max(top / size[1], size[1] / top)
        for axis in (0, 1):
            for sign in (-1, 1):
                reach = max(p[axis] * sign for p in flat)
                worst = max(worst, reach / half[axis], half[axis] / reach)
                far[axis, sign] = max(.45, min(1.9, far[axis, sign] + (half[axis] - reach) / half[axis] * .9))
        high = max(.6, min(1.5, high + (size[1] - top) / (crown.top - begin) * .9))
        if worst < 1.015:
            break

    # light and shade out of the crowd of leaves
    mids = np.array([sum((p for row in rows for p in row), V((0, 0, 0))) / sum(len(row) for row in rows) for rows in net])
    area = np.array([(rows[0][-1] - rows[0][0]).length * (rows[1][0] - rows[0][0]).length * (.5 if pic[0] == "conifer" and pic is not ROBUR else 1) for rows, (_, _, _, pic, _) in zip(net, cards)])

    def crowd(x):
        d = x[:, None] - mids[None]
        k = area * np.exp(-(d ** 2).sum(-1) / (2 * soft * soft))
        full = k.sum(1)
        return full, (k[..., None] * d).sum(1) / np.maximum(full, 1e-9)[:, None] / soft

    usual = np.percentile(crowd(mids)[0], 80)
    points = np.array([tuple(p) for rows in net for row in rows for p in row])
    full, off = crowd(points)
    over = crowd(points + np.array((0, 0, soft * 1.5)))[0]
    inside = np.clip((.55 * full + .45 * over) / usual, 0, 1.3)
    n = 0
    for (q, u, _, pic, flip), rows in zip(cards, net):
        roll, k = rng.random(), rng.uniform(.93, 1.05)
        own = (1 + hue, 1, 1 - 2.4 * hue) if roll < .18 else (1 - 1.4 * hue, 1, 1) if roll < .40 else (1, 1, .97)
        tones, lights = [], {}
        for i, row in enumerate(rows):
            line = []
            for p in row:
                t = low + (1 - low) * (1 - step(.22, 1.05, inside[n]))
                t *= k * (.93 + .07 * i)
                line.append(tuple(min(1, t * a * b) for a, b in zip(own, tint)))
                lights[tuple(round(x, 5) for x in p)] = unit(V(off[n]) * .95 + crown.light(p) * .28 + UP * .40)
                n += 1
            tones.append(line)
        name, number, crop, _, tall = pic
        with m.part("crown"):
            patch(m, rows, (name, number), lambda i, j: tones[i][j], lambda p: lights.get(tuple(round(x, 5) for x in p)) or unit(crown.light(p) + UP * .4), crop=crop, flip=flip, tall=tall)

    # wood: every limb as thick as what it carries asks for
    for number, q in enumerate(limbs):
        if q.stem:                                          # the last piece of the stem, above the trunk
            with m.part(f"leader.{number}"):
                pole(m, [q.path[1] - (q.path[1] - q.path[0]).normalized() * .12, q.path[1], q.path[2]], [.013 * thick, .011 * thick, tip], "barkFine", density, sides=4, smooth=60, caps=(False, False), tone=tuple(.78 * c for c in (redden or bark)))
            continue
        l = q.length()
        if q.mother is None:
            r0 = thick * (.0085 + .0165 * l)
        else:
            r0 = min(.62 * np.interp(q.at, np.linspace(0, 1, len(q.mother.r)), q.mother.r), thick * (.0045 + .010 * l))
        k = len(q.path) - 1
        q.r = [max(tip * .6, tip + (r0 - tip) * (1 - i / k) ** .85) * (1.25 if i == 0 and q.mother is None else 1) for i in range(k + 1)]
        strip = "bark" if r0 > .045 else "barkFine"
        gain = 1 if strip == "bark" else .82
        later = redden or tuple(.86 * c for c in bark)
        with m.part(f"limb.{number}"):
            pole(m, q.path, q.r, strip, density, sides=6 if r0 > .07 else 5 if r0 > .036 else 4 if r0 > .017 else 3, smooth=60, caps=(False, False),
                 tone=lambda i, j, a=q.mother is None, e=later, g=gain: tuple(c * g for c in (bark if i == 0 and a and not redden else e)))
    print(f"      crown fits its box within {(worst - 1) * 100:.0f} percent, {len(main)} limbs, {len(limbs) - len(main)} side branches, {len(cards)} sprays; window mark {best[0]:.2f}, sides {' '.join('%.2f' % k for k in far.values())}")
    centre(m, size)


TREE = [[3, 4.6, 3], [3.4, 5.4, 3.2], [2.6, 4.0, 2.6]]
OAK = [[6.6, 7.6, 6.2], [7.2, 6.9, 6.0]]
BIRCHES = [[2.5, 6.8, 2.4], [2.2, 5.6, 2.1]]
APPLE = [[3.5, 3.2, 3.3], [3.0, 2.8, 3.1]]
CONIFER = [[2.2, 5.4, 2.2], [2.5, 6.4, 2.5]]
BUSH = [[1.55, 1.3, 1.65], [1.5, 1.3, 1.5], [1.7, 1.12, 1.4]]


LINDEN = dict(sides=2.3, side=.46, bare=.34, first=.24, short=.30, points=3)     # many limbs, leafy far inwards: a dense crown


@model("tree", "Linde", "Lime tree", "plant", TREE, axis="y", variants=3, collider="none", material="sheet-cut", tris=(900, 2700))
def tree(m, v):
    # Limes, fifteen to thirty years old, in a street or garden. The gardener has taken off the lowest limbs.
    # 0 broad and egg-shaped; 1 taller, two leaders with a dent between them, widest above the middle;
    # 2 young, narrow egg with the point on top.
    m.reach, m.shade = .5, .10
    rng = m.rng
    if v == 0:
        line = ((0, .098, .085, 0, 0), (.07, .095, .045, 0, 0), (.24, .088, .012, .005, 0), (.95, .078, 0, .03, .01), (1.9, .064, 0, .06, .02), (2.9, .040, 0, .02, .05), (3.8, .016, 0, -.03, .04))
        heart = trunk(m, line, (.3, 1.9, 3.3, 4.9))
        crown = Crown(rng, 1.22, 4.60, (1.46, 1.46), ((0, .42), (.12, .78), (.36, 1.0), (.62, .88), (.84, .58), (1, .20)), .18)
        grown(m, TREE[v], crown, heart, dict(count=17, start=1.32, rise=(30, 66), **LINDEN), dict(count=610, size=.41, pictures=((.82, LIME), (.18, OVAL))))
    elif v == 1:
        line = ((0, .116, .100, 0, 0), (.08, .112, .055, 0, 0), (.28, .102, .014, 0, 0), (1.1, .092, 0, -.03, .02), (2.1, .080, 0, -.02, .03), (3.1, .050, 0, -.28, .07), (4.4, .018, 0, -.50, .05))
        heart = trunk(m, line, (.9, 2.3, 4.1, 5.6))
        fork = [V(p) for p in ((-.02, .03, 2.05), (.14, .0, 2.6), (.36, -.06, 3.4), (.46, -.08, 4.3))]
        with m.part("fork"):
            pole(m, fork, [.062, .050, .034, .014], "bark", 80, sides=6, smooth=60, caps=(False, False), tone=(.92, .93, .87))
        crown = Crown(rng, 1.60, 5.40, (1.64, 1.54), ((0, .36), (.14, .70), (.46, .98), (.64, 1.0), (.84, .74), (1, .24)), .19)
        grown(m, TREE[v], crown, heart, dict(count=18, start=1.72, rise=(32, 62), **LINDEN), dict(count=620, size=.45, pictures=((.84, LIME), (.16, OVAL))), others=[fork], tint=(.95, .97, .95), soft=.30)
    else:
        line = ((0, .070, .060, 0, 0), (.06, .068, .030, 0, 0), (.20, .062, .008, 0, 0), (.9, .056, 0, -.03, 0), (1.7, .046, 0, .01, -.02), (2.6, .030, 0, .04, .01), (3.4, .012, 0, .01, .03))
        heart = trunk(m, line, (.1, 2.4, 4.2))
        crown = Crown(rng, 1.0, 4.0, (1.24, 1.24), ((0, .46), (.12, .82), (.30, 1.0), (.55, .88), (.80, .62), (1, .26)), .13)
        grown(m, TREE[v], crown, heart, dict(count=16, start=1.02, rise=(36, 68), **LINDEN), dict(count=590, size=.37, pictures=((.78, LIME), (.22, OVAL))), tint=(1.0, 1.0, .92), soft=.24)


@model("birch", "Birke", "Birch", "plant", BIRCHES, axis="y", variants=2, collider="none", material="sheet-cut", tris=(700, 2700))
def birch(m, v):
    # Silver birch: slim, limbs rise steeply, thin twigs hang from them in strands of half a metre to over one metre,
    # sky between them. White bark with black marks above, dark and cracked at the foot. 1 is younger and has two
    # stems from one foot.
    m.reach, m.shade = .5, .10
    rng = m.rng
    dark = (.46, .42, .38)
    look = dict(manner="hang", pictures=((1, BIRCH),), folded=0, flat=.8)
    if v == 0:
        line = ((0, .100, .055, 0, 0), (.12, .090, .018, 0, 0), (.42, .082, .004, .01, 0), (.85, .076, 0, .03, 0), (1.9, .066, 0, .06, .03), (3.2, .050, 0, .01, .07), (4.6, .032, 0, -.06, .05), (5.6, .018, 0, -.01, .02), (6.2, .008, 0, .04, .0))
        heart = white_stem(m, "trunk", line, (.3, 2.5, 4.4), 7)
        crown = Crown(rng, 1.65, 6.75, (1.18, 1.13), ((0, .34), (.12, .70), (.34, 1.0), (.60, .84), (.82, .50), (1, .10)), .20, (.05, 0))
        grown(m, BIRCHES[v], crown, heart, dict(count=17, start=1.9, rise=(46, 70), bend=(-4, 0), sides=1.6, side=.50, angle=(28, 48), short=.25, bare=.34, lift=.05, roll=(-40, 40)), dict(count=350, size=.46, **look), low=.56, soft=.25, redden=dark, thick=.75, tip=.003)
    else:
        line = ((0, .078, .055, 0, 0), (.10, .066, .018, .01, 0), (.40, .058, .003, .05, 0), (.80, .054, 0, .10, .02), (1.6, .047, 0, .20, .04), (2.7, .037, 0, .30, .08), (3.9, .024, 0, .26, .06), (4.9, .010, 0, .28, .02))
        heart = white_stem(m, "trunk", line, (.3, 2.5, 4.4), 7)
        second = ((.02, .052, .03, -.055, -.01), (.16, .050, .008, -.085, -.02), (.50, .045, 0, -.13, -.04), (1.0, .041, 0, -.21, -.07), (1.9, .035, 0, -.33, -.12), (3.0, .025, 0, -.39, -.16), (4.3, .008, 0, -.42, -.14))
        other = white_stem(m, "second", second, (2.9, 4.0), 6)
        m.joint("second", "trunk")
        crown = Crown(rng, 1.30, 5.55, (1.04, .99), ((0, .38), (.14, .76), (.36, 1.0), (.60, .88), (.82, .56), (1, .12)), .20)
        grown(m, BIRCHES[v], crown, heart, dict(count=16, start=1.5, rise=(44, 70), bend=(-4, 0), sides=1.6, side=.50, angle=(28, 48), short=.25, bare=.34, lift=.05, roll=(-40, 40)), dict(count=360, size=.42, **look), others=[other], low=.56, soft=.23, redden=dark, thick=.75, tip=.003, tint=(1, 1, .92))


@model("fruitTree", "Obstbaum", "Fruit tree", "plant", APPLE, axis="y", variants=2, collider="none", material="sheet-cut", tris=(700, 2700))
def fruit_tree(m, v):
    # Old apple tree in a meadow: trunk of one metre, a few crooked limbs that start close together, a crown wider
    # than high and open in the middle, where the gardener cuts. 1 leans and has lost a limb on one side.
    m.reach, m.shade = .5, .10
    rng = m.rng
    wood = dict(wander=.22, short=.14, leader=0, rise=(16, 62), bend=(14, -18), sides=3.4, side=.46, bare=.40, roll=(-25, 60), points=5, stop=.2)
    look = dict(size=.36, pictures=((.66, OVAL), (.34, LIME)), flat=.75)
    if v == 0:
        line = ((0, .125, .075, 0, 0), (.08, .118, .035, 0, 0), (.30, .108, .008, .01, 0), (.70, .104, 0, .04, .02), (1.05, .108, 0, .07, .02), (1.42, .060, 0, .08, .04))
        heart = trunk(m, line, (.3, 1.9, 3.3, 4.9))
        crown = Crown(rng, 1.05, 3.20, (1.70, 1.60), ((0, .56), (.16, .92), (.40, 1.0), (.66, .88), (.86, .60), (1, .30)), .20)
        grown(m, APPLE[v], crown, heart, dict(count=10, start=.98, **wood), dict(count=650, **look), tint=(.94, .97, 1.0), thick=1.25, soft=.26)
    else:
        line = ((0, .110, .070, 0, 0), (.08, .104, .030, 0, 0), (.30, .096, .006, .03, 0), (.70, .092, 0, .11, .02), (.98, .096, 0, .17, .02), (1.30, .052, 0, .20, .04))
        heart = trunk(m, line, (.3, 2.1, 4.4))
        crown = Crown(rng, .92, 2.80, (1.45, 1.50), ((0, .52), (.18, .92), (.42, 1.0), (.68, .86), (.86, .58), (1, .30)), .24)
        grown(m, APPLE[v], crown, heart, dict(count=8, start=.90, **wood), dict(count=580, **look), tint=(.90, .95, .98), thick=1.25, soft=.26)


@model("oak", "Eiche", "Oak", "plant", OAK, axis="y", variants=2, collider="none", material="sheet-cut", tris=(1200, 3000))
def oak(m, v):
    # A tree at the edge of a wood: first limbs above head height, far-reaching crooked lower limbs, lobed leaves
    # in bundles at their ends, sky between the limbs. Variant 1 forks at three metres and is wider than tall.
    m.reach, m.shade = .9, .10
    rng = m.rng
    wood = dict(wander=.20, short=.36, bend=(10, -14), sides=1.45, side=.50, bare=.36, first=.24, points=4, roll=(-20, 62), angle=(44, 70), lift=.16)
    look = dict(size=.70, pictures=((1, ROBUR),), folded=.08, flat=.7)
    if v == 0:
        line = ((0, .285, .26, 0, 0), (.12, .265, .14, 0, 0), (.42, .235, .03, 0, 0), (1.3, .215, 0, .03, 0), (2.7, .185, 0, .03, .05), (3.9, .130, 0, -.08, .05), (5.4, .065, 0, .06, -.02), (6.4, .020, 0, .05, .0))
        heart = trunk(m, line, (.2, 1.5, 2.7, 3.9, 5.2), 9)
        crown = Crown(rng, 2.1, 7.60, (3.22, 3.02), ((0, .50), (.14, .88), (.36, 1.0), (.62, .90), (.84, .62), (1, .26)), .18)
        grown(m, OAK[v], crown, heart, dict(count=16, start=2.35, rise=(14, 62), **wood), dict(count=800, **look), tint=(.95, .97, .90), thick=1.35, soft=.48, density=60, tip=.008)
    else:
        line = ((0, .310, .28, 0, 0), (.12, .290, .15, 0, 0), (.42, .260, .03, 0, 0), (1.3, .238, 0, -.03, .02), (2.6, .210, 0, .02, .02), (3.7, .120, 0, .42, .02), (4.8, .065, 0, .66, .08), (5.8, .020, 0, .70, .08))
        heart = trunk(m, line, (.7, 1.9, 3.3, 4.4, 5.7), 9)
        fork = [V(p) for p in ((-.02, .02, 2.45), (-.36, .0, 3.3), (-.78, -.10, 4.5), (-.95, -.12, 5.6))]
        with m.part("fork"):
            pole(m, fork, [.160, .115, .066, .022], "bark", 60, sides=7, smooth=60, caps=(False, False), tone=(.92, .93, .87))
        crown = Crown(rng, 2.0, 6.90, (3.52, 2.92), ((0, .50), (.16, .90), (.38, 1.0), (.62, .92), (.84, .64), (1, .28)), .22)
        grown(m, OAK[v], crown, heart, dict(count=16, start=2.25, rise=(12, 58), **wood), dict(count=800, **look), others=[fork], tint=(.92, .95, .86), thick=1.35, soft=.48, density=60, tip=.008)


# ---- conifers --------------------------------------------------------------------------------------

def level_leaf(m, foot, grow, look, height, picture, tone, light, flip=False, width=1.0, fold=0, tall=None):
    """A spray whose lower edge is level, whatever its direction (see canopy). look: side for upright ones."""
    g = unit(grow)
    flat = V((g.x, g.y, 0))
    if flat.length < .25:                                   # (nearly) upright or hanging: it takes the wanted side
        flat = V((look[0], look[1], 0))
    side = unit(flat).cross(UP)
    g = unit(g - side * g.dot(side))
    leafy(m, foot, g, side.cross(g), height, picture, tone, light, flip=flip, width=width, fold=fold, tall=tall)


@model("conifer", "Fichte", "Spruce", "plant", CONIFER, axis="y", variants=2, collider="none", material="sheet-cut", tris=(900, 2200))
def conifer(m, v):
    # Spruce, twenty years old. Every branch is one picture, folded along the branch like a roof: its twigs hang
    # down to both sides. From the side one sees the slope, from outside the gable, from above the whole branch.
    # The fold also keeps the picture in place when the tool makes the tree higher: what it would move to one
    # side on the left slope it moves to the other on the right one.
    rng = m.rng
    m.reach, m.shade = .45, .20
    high, wide, first = ((5.4, 1.08, .30), (6.4, 1.22, .42))[v]
    sway = ((.05, .03), (-.06, .04))[v]

    def stem(z):
        t = z / high
        return V((sway[0] * math.sin(t * 4.2), sway[1] * math.sin(t * 3.1 + 1) - sway[1] * .84, z))

    r0 = (.070, .084)[v]
    trunk(m, [(z, r0 * (1 - .93 * (z / high)) + .004, f, *stem(z).xy) for z, f in ((0, .055), (.08, .026), (.28, .004), (1.3, 0), (high * .5, 0), (high * .95, 0))], ((.4, 2.2, 4.0), (1.0, 3.1, 5.2))[v], 6, tone=lambda i: 1 if i < 3 else (.38, .42, .30))
    z, turn, k = first, rng.uniform(0, 360), 0

    def bough(p, az, rise, l, broad, droop, low, tip, arch):
        out = polar(az, 0)

        def light(x):
            return unit(out * .50 + unit(V((x.x - p.x, x.y - p.y, 0))) * .30 + UP * .80)

        # Nothing is pressed flat on the ground: low branches are held up and hang less to the sides.
        rise = max(rise, math.degrees(math.asin(max(-1, min(.5, (.17 - p.z + arch * l) / l)))))
        side = (l + .03) * BOUGH[3] * broad
        droop = max(.10, min(droop, (min(p.z, p.z + l * math.sin(math.radians(rise)) - arch * l) - .05) / side))
        warm = rng.uniform(.94, 1.05)
        tone = lambda i, j: tuple(min(1, (low + (tip - low) * (i / 2 if l > .6 else i)) * (1 if j == 1 else .90) * c) for c in (warm, 1, .96))
        with m.part("green"):
            leafy(m, p - out * .03, polar(az, rise), UP, l + .03, BOUGH, tone, light, flip=rng.random() < .5, width=broad, fold=droop, arch=arch, lengths=2 if l > .6 else 1)

    while z < high - .22:
        t = (z - first) / (high - first)
        reach = (wide * (1 - t) ** .80 + .07) * (.84 + .16 * min(1, t * 10)) * rng.uniform(.90, 1.08)
        count = 8 if t < .35 else 7 if t < .65 else 6 if t < .85 else 5
        turn += 360 / count / 2 + rng.uniform(-9, 9)
        weak = rng.randrange(count)                         # one branch of a whorl stays short
        for i in range(count):
            az = turn + 360 * i / count + rng.uniform(-10, 10)
            l = max(.20, reach * rng.uniform(.82, 1.08) * (.72 if i == weak else 1))
            deep = (.78 + .18 * t) * rng.uniform(.92, 1.08)
            bough(stem(z + rng.uniform(-.07, .07)), az, -12 + 50 * t ** 1.3 + rng.uniform(-7, 7), l, rng.uniform(.98, 1.14) + .12 * t, rng.uniform(.34, .58), deep * .62, deep * 1.14, .10 * (1 - t))
            if i % 2 == k % 2 or t > .45:                  # shorter ones between, in the shade: they hide the stem
                bough(stem(z + rng.uniform(.05, .12)), az + 180 / count, -30 + 40 * t, max(.17, l * rng.uniform(.50, .68)), 1.2, .6, .46 + .2 * t, .74 + .2 * t, .12)
        z += ((.235, .275)[v] - .075 * t) * rng.uniform(.88, 1.12)
        k += 1
    top = stem(high * .965)
    for i in range(3):                                      # the leader
        o = polar(i * 120 + 20, 0)
        with m.part("green"):
            level_leaf(m, top - UP * (.30 - .05 * i), UP + o * .02, o, .28 + high * .03, BOUGH, lambda a_, b_: (.92, .96, .90), lambda x, o=o: unit(o * .5 + UP), flip=i == 1, width=.8)
    centre(m, CONIFER[v])


PINES = [[4.4, 7.4, 4.1], [3.6, 6.2, 3.7]]


@model("pine", "Kiefer", "Pine", "plant", PINES, axis="y", variants=2, collider="none", material="sheet-cut", tris=(900, 2700))
def pine(m, v):
    # Scots pine: long bare trunk, reddish above, crooked limbs only near the top. Their side branches lie in flat
    # plates, and on the outer half of everything stand tufts of needles.
    m.reach, m.shade = .5, .10
    rng = m.rng
    red = (.98, .72, .52)
    wood = dict(wander=.17, sides=3.4, side=.44, bare=.46, points=5, roll=(-14, 26), angle=(38, 62), short=.20, rise=(20, 60), bend=(-6, -4), lift=.20, leader=.3, first=.34)
    look = dict(pictures=((1, TUFT_),), manner="brush", flat=.5, folded=.10)
    if v == 0:
        line = ((0, .145, .09, 0, 0), (.09, .135, .04, 0, 0), (.35, .122, .005, 0, 0), (1.8, .108, 0, .09, .03), (3.4, .092, 0, .05, .11), (4.9, .070, 0, -.10, .08), (6.1, .042, 0, -.05, 0), (6.9, .016, 0, .05, 0))
        heart = trunk(m, line, (.3, 2.2, 4.0), 7, tone=lambda i: (.95, .92, .88) if i < 4 else red)
        crown = Crown(rng, 3.7, 7.40, (2.16, 2.0), ((0, .50), (.20, .94), (.42, 1.0), (.68, .86), (.88, .60), (1, .30)), .26)
        grown(m, PINES[v], crown, heart, dict(count=12, start=3.9, **wood), dict(count=600, size=.265, **look), redden=red, soft=.26, low=.62, thick=.95)
    else:
        line = ((0, .120, .08, 0, 0), (.09, .112, .035, 0, 0), (.35, .102, .005, 0, 0), (1.6, .090, 0, -.14, .03), (2.9, .076, 0, -.30, .02), (4.1, .056, 0, -.26, -.05), (5.2, .032, 0, -.10, 0), (5.8, .012, 0, .0, 0))
        heart = trunk(m, line, (.3, 2.2, 4.0), 7, tone=lambda i: (.95, .92, .88) if i < 4 else red)
        crown = Crown(rng, 2.9, 6.20, (1.76, 1.80), ((0, .46), (.20, .92), (.42, 1.0), (.68, .84), (.88, .60), (1, .30)), .28)
        grown(m, PINES[v], crown, heart, dict(count=10, start=3.0, **wood), dict(count=540, size=.25, **look), redden=red, soft=.25, low=.62, thick=.95, tint=(.96, 1, 1))


# ---- hedge ------------------------------------------------------------------------------------------

def leaf_card(m, foot, grow, face, s, pic, tone, light, flip=False, twist=0.0):
    """One open spray in natural proportion. tone: function of the share of its height."""
    patch(m, corners(V(foot), grow, face, s, pic[3], twist=twist), (pic[0], pic[1]), lambda i, j: tone(i), light, flip=flip, crop=pic[2], tall=pic[4])


def clipped(m, half, high, deep, size, count, ends=(0, 0), seed=77, core=True):
    """A piece of a hedge: hornbeam, cut twice a year. The shears leave a plane that the leaves grow through by
    a hand's breadth. half: half the length of the plane; ends: 1 = closed with leaves at the left, right end,
    0 = goes on in the next piece; there the sprays stand over the end and mix with those of the neighbour.
    The dark inside is a body of its own, at least 12 cm behind the leaves, in the colour of leaves in shade. It
    narrows towards the ground, so that its foot lies in its own shadow and no lit board shows from the side."""
    rng = m.rng
    a = [half - (.16 if e else -.0) for e in ends]
    if core:
        with m.part("inside"):
            w = m.window("lichen", 60, .30)
            b, lo, hi = deep - .15, .09, high - .15      # low enough that no lit ground shows under it
            n = max(.05, b - .11)
            in_ = [.10 if e else 0 for e in ends]
            box = [V((-a[0] + in_[0], -n, lo)), V((a[1] - in_[1], -n, lo)), V((a[1] - in_[1], n, lo)), V((-a[0] + in_[0], n, lo))] + [V((x, y, hi)) for x, y in ((-a[0], -b), (a[1], -b), (a[1], b), (-a[0], b))]
            dark = (.11, .17, .06)
            for q in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)):
                if q == (3, 0, 4, 7) and not ends[0] or q == (1, 2, 6, 5) and not ends[1]:
                    continue
                m.face([box[i] for i in q], [w.uv(0, 0), w.uv(.6, 0), w.uv(.6, .28), w.uv(0, .28)], [tuple(.45 * c for c in dark) if i < 4 else dark for i in q])
    for i in range(max(2, round(half * 4.5))):              # stems, bare near the ground, where no light gets in
        x = -half * .8 + 1.6 * half * (i + .5) / max(2, round(half * 4.5)) + rng.uniform(-.05, .05)
        y = (.10 if i % 2 else -.10) + rng.uniform(-.03, .03)
        with m.part(f"stem.{i}"):
            pole(m, [(x, y, 0), (x + rng.uniform(-.05, .05), y * 1.2, .30)], [.026, .018], "barkFine", 90, sides=4, caps=(False, False), tone=(.62, .60, .55))

    areas = [("front", 2 * half * high), ("back", 2 * half * high), ("top", 2 * half * deep * 2 * 1.15)] + [(n, 2 * deep * high) for n, e in (("left", ends[0]), ("right", ends[1])) if e]
    # The edge between side and top has leaves of its own that look up at half a right angle; without them a dark
    # groove runs along the whole hedge. Short shoots at the foot hide where the dark inside ends.
    rims = [("rimfront", 2 * half * .30), ("rimback", 2 * half * .30)] + [(n, 2 * deep * .30) for n, e in (("rimleft", ends[0]), ("rimright", ends[1])) if e]
    feet = [("footfront", 2 * half * .22), ("footback", 2 * half * .22)] + [(n, 2 * deep * .22) for n, e in (("footleft", ends[0]), ("footright", ends[1])) if e]
    areas += rims + feet
    total = sum(x for _, x in areas)
    with m.part("leaves"):
        for place, area in areas:
            n = round(count * area / total)
            for j in range(n):
                # evenly spread numbers that never line up
                u, w = (j * .754878 + .11 * len(place)) % 1, (j * .569840 + .37) % 1
                layer = rng.choice((0, 1, 1, 2, 2))         # 0 deep inside, 2 outside
                if place.startswith(("rim", "foot")):
                    layer = rng.choice((1, 2))
                back = (rng.uniform(.10, .15), rng.uniform(.035, .075), rng.uniform(0, .022))[layer]
                s = size * rng.uniform(.84, 1.14)
                z = .13 + (high - .16) * w ** .92
                kind, where = ("rim", place[3:]) if place.startswith("rim") else ("foot", place[4:]) if place.startswith("foot") else ("", place)
                if kind:
                    flat = {"front": V((0, -1, 0)), "back": V((0, 1, 0)), "left": V((-1, 0, 0)), "right": V((1, 0, 0))}[where]
                    run = V((-flat.y, flat.x, 0)) * (2 * u - 1) * (half if where in ("front", "back") else deep - .05)
                if kind == "rim":
                    n_ = unit(flat + UP * rng.uniform(.6, 1.5))
                    c, edge = run, n_.dot(flat * (deep if where in ("front", "back") else half) + UP * high) - rng.uniform(.03, .07)
                elif kind == "foot":
                    s *= .66
                    n_ = flat
                    c, edge = run + UP * rng.uniform(.06, .24), (deep if where in ("front", "back") else half) - rng.uniform(.03, .07)
                elif place == "top":
                    n_, c, edge = UP, V(((2 * u - 1) * half, (2 * w - 1) * (deep - .05), 0)), high
                elif place in ("front", "back"):
                    n_ = V((0, -1 if place == "front" else 1, 0))
                    c, edge = V(((2 * u - 1) * half, 0, z)), deep
                else:
                    n_ = V((-1 if place == "left" else 1, 0, 0))
                    c, edge = V((0, (2 * u - 1) * (deep - .03), z)), half
                # Shoots lie in the cut plane, tip a little outwards, and point every way, seldom down. Turned by a
                # third of a right angle at most, so that the hedge shows leaves and not edges of cards.
                a = rng.gauss(0, 1.0) if place != "top" else rng.uniform(0, TAU)
                along = V((n_.y, -n_.x, 0)) if place != "top" else V((1, 0, 0))
                up = UP if place != "top" else V((0, 1, 0))
                grow = unit(up * math.cos(a) + along * math.sin(a) + n_ * rng.uniform(.05, .55))
                face = unit(n_ + scatter_dir(rng) * .42)
                if place == "top":                          # never lying flat: from eye height one would see only edges
                    d = math.radians(rng.uniform(25, 42))
                    grow = unit(V((math.cos(a), math.sin(a), 0)) * math.cos(d) + UP * math.sin(d))
                    face = unit(UP + scatter_dir(rng) * .25)
                elif kind == "rim":
                    side_ = UP.cross(n_)
                    grow = unit((n_.cross(unit(side_)) * math.cos(a) + unit(side_) * math.sin(a)) + n_ * rng.uniform(.1, .5))
                elif kind == "foot":
                    grow = unit(UP * math.cos(a) + UP.cross(n_) * math.sin(a) + n_ * rng.uniform(.0, .3))
                side = unit(grow.cross(face))
                foot = c - grow * s * .5
                far = max((foot + grow * s * q + side * s * .5 * e).dot(n_) for q in (0, 1) for e in (-1, 1))
                foot += n_ * (edge - back - far)            # its outermost corner touches the plane of the shears
                bright = (.58, .80, .98)[layer] * rng.uniform(.90, 1.06) * (.74 + .26 * min(1, z / high * 1.25) if place != "top" and kind != "rim" else 1)
                roll = rng.random()
                hue = (1.06, 1, .80) if roll < .16 else (.90, 1, .98) if roll < .40 else (.97, 1, .95)
                sway = scatter_dir(rng) * .34

                def light(p, n_=n_, sway=sway):
                    rim = V((max(0, abs(p.x) - half + .2) * (1 if p.x > 0 else -1) * (ends[1] if p.x > 0 else ends[0]), 0, 0)) * 2.5
                    return unit(V((0, p.y / deep * .75, max(0, p.z / high - .5) * 1.4 + .62)) + rim + sway + n_ * .15)

                leaf_card(m, foot, grow, face, s, HAZEL if rng.random() < .8 else LIME, lambda t, k=bright, hue=hue: tuple(min(1, k * (.86 + .18 * t) * q) for q in hue), light, flip=rng.random() < .5, twist=rng.uniform(-.12, .12))
        for i in range(max(2, round(half * 9))):            # shoots that have grown since the last cut
            x, y = rng.uniform(-half * .92, half * .92), rng.uniform(-deep * .7, deep * .7)
            s = rng.uniform(.20, .28)
            leaf_card(m, V((x, y, high - .02 - s * .72)), UP + scatter_dir(rng) * .3, polar(rng.uniform(0, 360), 0), s, OVAL, lambda t: tuple((.82 + .18 * t) * q for q in (1, 1, .84)), lambda p: unit(V((0, p.y * 2, 1))), flip=i % 2 == 0)


HEDGE = [[1.16, .78, .70], [1.16, 1.06, .74], [1.16, 1.50, .80]]
HEDGE_END = [[.80, .78, .74], [.80, 1.06, .78], [.82, 1.50, .84]]


def _hedge(h):
    def build(m, v):
        # Nominal length 1 m, the sprays at both ends stand 8 cm over it.
        m.reach, m.shade = .30, .45
        clipped(m, .50, HEDGE[h][1] - .02, HEDGE[h][2] / 2 - .02, (.27, .30, .34)[h], (165, 200, 222)[h])
        box(m, HEDGE[h])
    return build


def _hedge_end(h):
    def build(m, v):
        # Stands at every end, corner and gate; closed all round, a little wider than the hedge.
        m.reach, m.shade = .30, .45
        x, y, z = HEDGE_END[h]
        clipped(m, x / 2 - .02, y - .02, z / 2 - .02, (.27, .30, .34)[h], (165, 200, 222)[h], ends=(1, 1))
        for f in m.faces:                                   # rounded corners
            if f.part == "leaves":
                for p in f.points:
                    a, b = abs(p.x) / (x / 2), abs(p.y) / (z / 2)
                    k = 1 - .16 * max(0, min(a, b) - .45) / .55
                    p.x, p.y = p.x * k, p.y * k
        box(m, HEDGE_END[h])
    return build


def box(m, size):
    """What stands out of the box is pushed back to it, what is missing is stretched."""
    settle(m)
    for k, full in ((0, size[0] / 2), (1, size[2] / 2)):
        for sign in (-1, 1):
            far = max(p[k] * sign for f in m.faces for p in f.points)
            if far < full * .75:                            # too slim: the whole side grows
                for f in m.faces:
                    for p in f.points:
                        if p[k] * sign > 0:
                            p[k] *= full / far
                continue
            for f in m.faces:
                for p in f.points:
                    if p[k] * sign > full * .6:
                        p[k] = sign * (full * .6 + (p[k] * sign - full * .6) * (full * .4) / max(1e-3, far - full * .6))
    far = max(p.z for f in m.faces for p in f.points)
    for f in m.faces:
        for p in f.points:
            if p.z > size[1] * .7:
                p.z = size[1] * .7 + (p.z - size[1] * .7) * size[1] * .3 / (far - size[1] * .7)


for _h, _name, _de, _en in ((0, "hedgeLow", "Hecke, niedrig", "Hedge, low"), (1, "hedge", "Hecke", "Hedge"), (2, "hedgeHigh", "Hecke, hoch", "Hedge, high")):
    model(_name, _de, _en, "plant", HEDGE[_h], axis="x", variants=3, collider="none", material="sheet-cut", tris=(260, 500))(_hedge(_h))
    model(_name + "End", _de + ", Ende", _en + ", end", "plant", HEDGE_END[_h], axis="x", variants=2, collider="none", material="sheet-cut", tris=(260, 500))(_hedge_end(_h))


# ---- bush -------------------------------------------------------------------------------------------

@model("bush", "Busch", "Bush", "plant", BUSH, axis="y", variants=3, material="sheet-cut", tris=(300, 1000))
def bush(m, v):
    # Hazel: many rods from one root. They show in the lower third, lean out further the further outside they stand,
    # and single ones reach over the rest. 0 round, 1 taller on one side, 2 low and spread out.
    rng = m.rng
    m.reach, m.shade = .40, .12
    x, y, z = BUSH[v]
    crown = Crown(rng, .04, y, (x / 2 - .06, z / 2 - .06), ((0, .50), (.22, .90), (.50, 1.0), (.76, .84), (1, .40)), (.16, .30, .18)[v])
    root = [V((0, 0, 0)), V((0, 0, .14))]
    grown(m, BUSH[v], crown, root, dict(count=(12, 11, 13)[v], start=.02, stop=.10, rise=((20, 82), (34, 86), (14, 78))[v], bend=(14, -10), reach=(.84, 1.04), short=.16, sides=2.4, side=.40, bare=.34, angle=(30, 54), points=2, leader=0, first=.34, roll=(-30, 50)),
          dict(count=(290, 285, 290)[v], size=(.32, .32, .30)[v], pictures=((.58, HAZEL), (.42, OVAL)), folded=.06, flat=.8, loose=.16), low=.60, soft=.19, thick=.9, bark=(.72, .70, .64), tint=((1, 1, 1), (.95, .98, .95), (1, 1, .93))[v])


# ---- grass and flowers -------------------------------------------------------------------------------

LUSH = picture("grass", 0, (.02, .48))
FINE = picture("grass", 0, (.52, .98))
SWARD = picture("grass", 0, (.02, .98))
HEADS = {       # the same numbers as in leaves.py: where the picture has its blossoms
    "daisy": [(-.100, .74), (-.045, .90), (.020, .66), (.062, .82), (.112, .56)],
    "knap": [(-.085, .68), (-.020, .90), (.045, .78), (.105, .60)],
    "gold": [(-.110, .60), (-.060, .80), (.000, .70), (.050, .90), (.108, .68)],
}
STEMS = {"daisy": picture("flower", 0, (.028, .342)), "knap": picture("flower", 0, (.343, .657)), "gold": picture("flower", 0, (.658, .972))}
TOPS = {"daisy": (.128, .872), "gold": (.128, .624), "knap": (.872, .872), "yarrow": (.872, .624)}      # middle in the reed cell, from above


def soft(rng, lean=.15):
    """Grass takes its light from above, like the ground around it: no dark side."""
    a, b = rng.uniform(-lean, lean), rng.uniform(-lean, lean)
    return lambda x: unit(V((x.x * .5 + a, x.y * .5 + b, 1)))


def tufty(m, at, az, lean, height, picture, k=1.0, width=1.0, foot=.58, flip=False, hue=(1, 1, .96), fold=.25, tall=TALL):
    """One spray of grass standing at a place, leaning by `lean` degrees to the compass direction az. It is
    folded along its middle like an open book, so that no direction shows it on edge."""
    o = polar(az, 0)
    a = math.radians(lean)
    grow = UP * math.cos(a) + o * math.sin(a)
    tone = lambda i, j: tuple(min(1, k * ((foot * (1.02, 1, .92)[q]) if i == 0 else 1) * hue[q]) for q in range(3))
    level_leaf(m, V((at[0], at[1], -.012)), grow, o, height, picture, tone, soft(m.rng), flip=flip, width=width, fold=fold, tall=tall)


def blossom(m, at, face, r, kind, k=1.0, cup=.28):
    """A flower head: four faces that form a flat bowl, so that it is no line from the side and no plate from above."""
    f = unit(face)
    s = unit(f.cross(V((.2, .9, .1))))
    u = s.cross(f)
    cx, cy, n = CELLS["wisp"][0]
    x, y = TOPS[kind]
    half = .112
    uv = lambda p, q: ((cx + n * (x + p * half)) / WIDTH, 1 - (LEAVES_TOP + cy + n * (y + q * half)) / HEIGHT)
    ring = [(V(at) + (s * a + u * b) * r + f * r * cup, uv(a, -b)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    heart = (V(at), uv(0, 0))
    for p, q in zip(ring, ring[1:] + ring[:1]):
        m.face([p[0], q[0], heart[0]], [p[1], q[1], heart[1]], (k, k, k), 0, [unit(f + UP * .6)] * 3)


TUFT = [[.36, .30, .36], [.42, .24, .42], [.30, .42, .30]]


@model("tuft", "Grasbüschel", "Grass tuft", "plant", TUFT, axis="y", variants=3, material="sheet-cut", tris=(8, 60))
def tuft(m, v):
    # 0 full, 1 low and bent apart, 2 fine and taller. The blades rise from a patch of ground, not from a point.
    rng = m.rng
    m.shade = .12
    x, y, z = TUFT[v]
    for i in range((7, 8, 6)[v]):
        r, az = (.22 + .78 * (i % 3) / 2) * x * .30, 137.5 * i + rng.uniform(-25, 25)
        at = polar(az, 0) * r
        tall = y * (1.03 if i == 0 else rng.uniform(.52, .98))
        lean = (rng.uniform(4, 24), rng.uniform(8, 32), rng.uniform(3, 18))[v]
        with m.part("grass"):
            tufty(m, at, az + rng.uniform(-40, 40), 3 if i == 0 else lean, tall / math.cos(math.radians(lean if i else 3)), (LUSH, LUSH, FINE)[v] if i % 4 else (FINE, LUSH, LUSH)[v], rng.uniform(.88, 1.0), (1.35, 1.9, 1.1)[v], flip=rng.random() < .5)
    box(m, TUFT[v])


MAT = [[.95, .15, .70], [.80, .11, .80], [1.10, .20, .62]]


@model("grassMat", "Grasnarbe", "Low grass", "plant", MAT, axis="y", variants=3, material="sheet-cut", tris=(20, 80))
def grass_mat(m, v):
    # Wide low clump that lies on the ground: short blades in all directions, thin towards an uneven rim.
    rng = m.rng
    m.shade = .10
    x, y, z = MAT[v]
    for i in range((18, 17, 19)[v]):
        a, r = i * 2.39996 + rng.uniform(-.3, .3), math.sqrt((i + .5) / 18) * rng.uniform(.74, 1.0)
        at = V((math.cos(a) * r * x * .44, math.sin(a) * r * z * .42, 0))
        rim = 1 - .45 * r * r
        lean = rng.uniform(2, 26)
        tall = y * rng.uniform(.80, 1.25) * rim / math.cos(math.radians(lean))
        with m.part("grass"):
            tufty(m, at, rng.uniform(0, 360), lean, min(.28, tall), LUSH, rng.uniform(.80, .95), (2.5, 3.0, 2.1)[v], foot=.80, flip=rng.random() < .5, tall=(rng.uniform(.26, .42), TALL[1]))
    box(m, MAT[v])


TALL_GRASS = [[.44, .46, .40], [.36, .54, .38]]


@model("grassTall", "Hohes Gras", "Tall grass", "plant", TALL_GRASS, axis="y", variants=2, material="sheet-cut", tris=(12, 50))
def grass_tall(m, v):
    # Not mown: fine stalks with ears above, blades below.
    rng = m.rng
    m.shade = .12
    x, y, z = TALL_GRASS[v]
    for i in range((10, 9)[v]):
        az = 137.5 * i + rng.uniform(-25, 25)
        high = i % 2 == 0
        lean = rng.uniform(3, 16) if high else rng.uniform(16, 40)
        tall = y * (1.03 if i == 0 else rng.uniform(.74, .98) if high else rng.uniform(.36, .60))
        with m.part("grass"):
            tufty(m, polar(az, 0) * rng.uniform(.02, .12), az, lean, tall, FINE if high else LUSH, rng.uniform(.9, 1.0), 1.0, flip=rng.random() < .5)
    box(m, TALL_GRASS[v])


HERB = [[.34, .30, .32], [.44, .16, .42], [.28, .44, .26]]


@model("herb", "Wildkraut", "Wild herb", "plant", HERB, axis="y", variants=3, material="sheet-cut", tris=(16, 90))
def herb(m, v):
    # What grows at the foot of walls: 0 bushy herb, 1 flat rosette with a few dandelions, 2 upright nettles.
    rng = m.rng
    m.shade = .18
    x, y, z = HERB[v]
    dark = ((.86, .95, .90), (.92, 1.0, .85), (.74, .86, .80))[v]
    with m.part("herb"):
        if v == 1:
            for i in range(13):
                az = 360 * i / 13 * 2.03 + rng.uniform(-12, 12)
                lean = rng.uniform(52, 80) if i < 9 else rng.uniform(20, 45)
                o = polar(az, 0)
                a = math.radians(lean)
                level_leaf(m, o * .01 - UP * .006, UP * math.cos(a) + o * math.sin(a), o, rng.uniform(.17, .23), OVAL, lambda i_, j, k=rng.uniform(.82, .98): tuple(k * c * (.62, 1)[i_] for c in dark), soft(rng), flip=rng.random() < .5, width=1.1)
            for i in range(3):
                o = polar(70 + 130 * i, 0) * rng.uniform(.05, .10)
                top = o * 1.5 + UP * rng.uniform(.11, .155)
                pole(m, [o * .3, top], [.003, .0025], "barkFine", 60, sides=3, caps=(False, False), tone=(.55, .75, .35))
                blossom(m, top, UP + o * 2, .022, "gold")
        else:
            for i in range((12, 11)[v == 2]):
                az = 137.5 * i + rng.uniform(-25, 25)
                lean = rng.uniform(6, 42) if v == 0 else rng.uniform(2, 15)
                tall = y * (1.0 if i == 0 else rng.uniform(.50, .96))
                o = polar(az, 0)
                a = math.radians(3 if i == 0 else lean)
                level_leaf(m, o * rng.uniform(.01, (.07, .08)[v == 2]) - UP * .01, UP * math.cos(a) + o * math.sin(a), o, tall, OVAL if i % 3 or v == 0 else BIRCH, lambda i_, j, k=rng.uniform(.84, 1.0): tuple(k * c * (.55, 1)[i_] for c in dark), soft(rng, .3), flip=rng.random() < .5, width=(1.15, 1.0)[v == 2])
    box(m, HERB[v])


FLOWER = [[.35, .35, .35], [.35, .38, .35], [.32, .32, .32]]


@model("flower", "Blumen", "Meadow flowers", "plant", FLOWER, axis="y", variants=3, material="sheet-cut", tris=(30, 110))
def flower(m, v):
    # 0 ox-eye daisy with a little yarrow, 1 knapweed, 2 hawkbit. Stalks with leaves are pictures, every blossom is a small bowl.
    rng = m.rng
    m.shade = .12
    x, y, z = FLOWER[v]
    kind = ("daisy", "knap", "gold")[v]
    r = (.026, .021, .020)[v]
    with m.part("stems"):
        for i in range(3):
            az = 120 * i + rng.uniform(-20, 20)
            o = polar(az, 0)
            lean = math.radians((4, 12, 16)[i])
            grow = UP * math.cos(lean) + o * math.sin(lean)
            h = y * (1.06, .92, .80)[i]
            foot = o * (.03, .05, .06)[i] - UP * .01
            flip = i == 1
            level_leaf(m, foot, grow, o, h, STEMS[kind], lambda a, b: (.66, .68, .58) if a == 0 else (1, 1, .97), soft(rng), flip=flip, width=1.25)
            side = o.cross(UP)
            for a, t in HEADS[kind]:
                # the same place as in the picture, as spray() lays it
                q = (t - TALL[0]) / (TALL[1] - TALL[0])
                p = foot + unit(grow) * h * q + side * (a * 3 * 1.06 * (-1 if flip else 1)) * h / 3 * 1.25
                blossom(m, p + UP * .004, UP + o * rng.uniform(-.2, .7) + scatter_dir(rng) * .35, r * rng.uniform(.85, 1.15), "yarrow" if v == 0 and i == 2 else kind, rng.uniform(.9, 1))
        for i in range(5):
            tufty(m, polar(72 * i, 0) * rng.uniform(.02, .09), 72 * i + rng.uniform(-30, 30), rng.uniform(14, 40), y * rng.uniform(.38, .60), LUSH, rng.uniform(.9, 1), 1.1, flip=i % 2 == 0)
    box(m, FLOWER[v])


PERENNIAL = [[.56, .62, .54], [.52, .48, .52], [.60, .72, .56], [.50, .36, .50]]


@model("perennial", "Staude", "Garden perennial", "plant", PERENNIAL, axis="y", variants=4, material="sheet-cut", tris=(60, 320))
def perennial(m, v):
    # Garden flowers in a bed: a cushion of leaves, above it stalks with large heads.
    # 0 yarrow, 1 asters, 2 coneflower, 3 marguerites.
    rng = m.rng
    m.reach, m.shade = .25, .30
    x, y, z = PERENNIAL[v]
    kind = ("yarrow", "knap", "gold", "daisy")[v]
    hue = ((.88, .96, .92), (.82, .92, .88), (.92, 1, .86), (.84, .96, .84))[v]
    with m.part("leaves"):
        for i in range(20):
            az = 137.5 * i + rng.uniform(-20, 20)
            o = polar(az, 0)
            far = math.sqrt((i + .5) / 20)
            lean = math.radians(8 + 50 * far + rng.uniform(-8, 8))
            level_leaf(m, o * far * x * .18 - UP * .01, UP * math.cos(lean) + o * math.sin(lean), o, y * rng.uniform(.62, .82) * (1.05 - .25 * far), OVAL if i % 3 else HAZEL, lambda i_, j, k=rng.uniform(.84, .98) * (.72 + .28 * far): tuple(k * c * (.60, 1)[i_] for c in hue), soft(rng, .3), flip=i % 2 == 0, width=1.0 if i % 3 else .7)
    for i in range((15, 20, 13, 18)[v]):
        az = 137.5 * i + rng.uniform(-20, 20)
        o = polar(az, 0)
        far = math.sqrt((i + .5) / 14)
        top = o * far * x * .36 + UP * y * (1.0 - .24 * far * far) * rng.uniform(.74, 1.0)
        with m.part(f"stalk.{i}"):
            pole(m, [o * far * x * .12, top], [.0045, .0035], "barkFine", 60, sides=3, caps=(False, False), tone=(.50, .68, .32))
        with m.part("leaves"):
            blossom(m, top, UP + o * .5 * far + scatter_dir(rng) * .2, (.046, .030, .040, .032)[v] * rng.uniform(.85, 1.1), kind, rng.uniform(.9, 1), cup=(.10, .30, -.30, .18)[v])
    box(m, PERENNIAL[v])


@model("reed", "Schilf", "Reeds", "plant", [.45, 1.2, .45], axis="y", variants=2, material="sheet-cut", tris=(16, 110))
def reed(m, v):
    # Stems stand upright in the water, only the outer ones lean. 0 full, 1 thinner and bent by the wind.
    rng = m.rng
    m.shade = .25
    wind = V((.05, .02, 0)) if v else V((0, 0, 0))
    with m.part("stems"):
        for i in range((9, 7)[v]):
            az = 137.5 * i + rng.uniform(-20, 20)
            d = polar(az, 0)
            h = 1.22 if i == 0 else rng.uniform(.62, 1.08)
            k = rng.uniform(.84, 1.0)
            foot = d * (.02 if i == 0 else rng.uniform(.04, .13))
            side = unit(d.cross(UP))
            grow = unit(UP + d * rng.uniform(.02, .12) + wind * 2)
            grow = unit(grow - side * grow.dot(side))
            w = .30 * h / 1.1
            flip = rng.random() < .5
            # narrow below, wide above: the lower corners of this cell hold the blossoms
            for (t0, t1), crop, c0, c1 in (((TALL[0], .46), (.28, .72), .55, .90), ((.46, TALL[1]), (.04, .96), .90, 1.0)):
                share = crop[1] - crop[0]
                rows = [[foot + grow * h * t + side * w * share * q for q in (-1, 1)] for t in (t0, t1)]
                patch(m, rows, ("wisp", 0), lambda a, b, k=k, c0=c0, c1=c1: tuple(k * (c0, c1)[a] * c for c in (1, 1, .95)), lambda x: unit(V((x.x, x.y, .8))), crop=crop, flip=flip, tall=(t0, t1))
        for i in range(6):                                  # low blades around the foot
            tufty(m, polar(60 * i, 0) * rng.uniform(.05, .13), 60 * i + rng.uniform(-25, 25), rng.uniform(18, 40), rng.uniform(.26, .40), LUSH, .9, 1.1, flip=i % 2 == 0)
    box(m, [.45, 1.2, .45])


# ---- cabbages ---------------------------------------------------------------------------------------

def head(m, name, c, r, turn=None, wraps=4, tone=1.0, squash=.86):
    """A closed head: a ball of the inner leaves, and wrapper leaves laid around it that overlap."""
    rng = m.rng
    look = turn or UP                                       # where the top of the head points
    side = unit(look.cross(V((.2, .97, .1))))
    front = side.cross(look)
    c = V(c)

    def at(a, b, q):                                        # a: around, b: 0 at the stalk to pi at the top
        return c + (side * math.cos(a) + front * math.sin(a)) * math.sin(b) * q - look * math.cos(b) * q * squash

    def light(p):                                           # outward: cards keep their light from both sides, so it has to be given
        return unit(unit(p - c) * .85 + UP * .45)

    with m.part(name):
        # the ball inside shows at the top, where the wrappers end
        ring = 6
        for j in range(ring):
            a0, a1 = TAU * j / ring, TAU * (j + 1) / ring
            rows = [[at(a0, b, r * .93), at(a1, b, r * .93)] for b in (1.15, 1.95, 2.60)]
            patch(m, rows, ("crop", 0), lambda i, k: tuple(tone * x * (.62, .88, 1.0)[i] for x in (1.06, 1.05, .98)), light, smooth=80, crop=(.15 + .02 * j, .32 + .02 * j), tall=(.36, .64))
        a0 = rng.random() * TAU
        tip = c + look * r * .93 * squash
        edge = [at(TAU * j / ring, 2.60, r * .93) for j in range(ring)]
        for j in range(ring):
            p = [edge[j], edge[(j + 1) % ring], tip]
            cx, cy, n = CELLS["crop"][0]
            uv = [((cx + n * x) / WIDTH, 1 - (LEAVES_TOP + cy + n * y) / HEIGHT) for x, y in ((.15 + .02 * j, .64), (.32 + .02 * j, .64), (.24 + .02 * j, .48))]
            m.face(p, uv, [tuple(tone * x for x in (1.0, 1.0, .94))] * 3, 80, [light(x) for x in p])
    for i in range(wraps):
        with m.part(f"{name}.wrap.{i}"):
            a = a0 + TAU * i / wraps + rng.uniform(-.2, .2)
            top = rng.uniform(2.25, 2.95)
            q = r * (1 + .035 * (i % 2))
            span = 1.02
            rows = []
            for k, t in enumerate((0, .36, .70, 1)):
                b = .25 + (top - .25) * t
                w = span * (.55, 1, 1, .9)[k] / max(.45, math.sin(b)) ** .6
                lift = q * (1.0, 1.0, 1.0, 1.0 + rng.uniform(.03, .16))[k]
                rows.append([at(a - w, b, lift * (1.02 if k < 3 else 1.06)), at(a - w / 2, b, lift), at(a + w / 2, b, lift), at(a + w, b, lift * (1.02 if k < 3 else 1.06))])
            g = tone * rng.uniform(.88, 1.0)
            patch(m, rows, ("crop", 0), lambda x, y, g=g: tuple(g * (.50, .74, .95, 1.0)[x] * z for z in (.98, 1, .94)), light, smooth=80, flip=i % 2 == 0)


def outer_leaf(m, c, az, length, width, rise, droop, tone):
    """A loose leaf: rises from the stalk, bowl-shaped, its rim hangs over."""
    d, s = polar(az, 0), polar(az + 90, 0)
    rows = []
    p, a = V(c), math.radians(rise)
    for k in range(4):
        w = width * (.80, .98, 1.0, .74)[k] / 2
        cup = width * (.06, .20, .17, .05)[k]
        rows.append([p - s * w + UP * cup, p.copy(), p + s * w + UP * cup * m.rng.uniform(.6, 1.2)])
        p = p + (d * math.cos(a) + UP * math.sin(a)) * length / 3
        a -= math.radians(droop) / 2
    patch(m, [row[::-1] for row in rows], ("crop", 0), lambda i, j: tuple(tone * (.50, .82, 1.0, .96)[i] * x for x in ((.97, 1, .95) if j == 1 else (1, 1, .95))), lambda x: unit(unit(x - V(c)) * .5 + UP), flip=m.rng.random() < .5, tall=(.20, 1))


@model("crop", "Feldpflanze", "Crop plant", "plant", [[.40, .30, .40], [.36, .26, .36]], axis="y", variants=2, material="sheet-cut", tris=(60, 260))
def crop(m, v):
    # White cabbage before the harvest: head of 20 cm, outer leaves lie open around it.
    # 1 is smaller, the head not yet closed.
    rng = m.rng
    m.reach, m.shade = .16, .85
    r = (.117, .097)[v]
    head(m, "head", (0, 0, (.156, .138)[v]), r, unit(V((.10, -.14, 1))), 4, 1.0, .96)
    for i in range((8, 7)[v]):
        low = i % 2 == 0
        az = 360 / (8, 7)[v] * i + rng.uniform(-12, 12)
        with m.part(f"leaf.{i}"):
            k = (1, .85)[v]
            outer_leaf(m, polar(az, 0) * .012 + UP * (.004 if low else .026), az, k * rng.uniform(.18, .205) * (1 if low else 1.12), k * rng.uniform(.20, .24), rng.uniform(20, 36) if low else rng.uniform(54, 66), rng.uniform(28, 50) if low else 34, rng.uniform(.88, 1.0) * (.94 if low else 1))
    settle(m)


@model("produce", "Kohlköpfe", "Cabbages", "goods", [.4, .2, .35], axis="x", variants=1, material="sheet-cut", tris=(100, 420))
def produce(m, v):
    # Four cut cabbages on a stall, tipped as they were put down; they lean against each other.
    m.reach, m.shade = .14, .9
    for i, (x, y, r, look) in enumerate((
            (-.100, -.070, .095, (-.25, -.45, 1)), (.088, -.082, .088, (.9, -.35, .55)), (-.085, .085, .086, (-.3, .5, .9)), (.098, .080, .096, (.2, .3, 1)))):
        head(m, f"head.{i}", (x, y, r * .93), r, unit(V(look)), 4, (.97, .92, .95, 1.0)[i], .90)

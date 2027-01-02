# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""The basic tool: a Model collects faces, each with its place on the texture sheet.

Blender axes: X to the right, Y away from the viewer, Z up. The front of a model looks towards -Y,
which becomes +Z in the exported file. Everything is in metres.

Faces belong to named parts ("post", "rail.1"). The checks use the names: parts must not run through
each other unless `joint` says that they are joined there.
"""

import math
import random
from contextlib import contextmanager

from mathutils import Matrix, Vector

from .layout import CELLS, HEIGHT, LEAVES_TOP, SCALE, STRIPS, WIDTH

V = Vector
TAU = math.tau
WHITE = (1.0, 1.0, 1.0)


def rgb(tone):
    return (tone, tone, tone) if isinstance(tone, (int, float)) else tuple(tone)


class Window:
    """A piece of one strip. uv(along, across) takes metres."""

    def __init__(self, strip, density, x, y, room):
        self.top, self.height = STRIPS[strip]
        self.strip, self.density, self.x, self.y, self.room = strip, density, x, y, room

    def uv(self, along, across):
        y = min(max(self.y + across * self.density, 0), self.height)
        return ((self.x + along * self.density) / WIDTH, 1 - (self.top + y) / HEIGHT)

    def fold(self, across):
        """Run back and forth inside the strip, so that round things close without a seam."""
        span = min(self.room, self.height / self.density)
        t = across % (2 * span)
        return t if t <= span else 2 * span - t

    def span(self, across, width):
        """Both ends of a face `width` wide. Same as fold, but the face is never folded inside itself."""
        room = min(self.room, self.height / self.density)
        full = self.height / self.density
        if width > full * 1.02:
            raise ValueError(f"a face {width:.2f} m wide on strip {self.strip}, which covers {full:.2f} m: add a ring in between")
        a = self.fold(across)
        if a + width > full and a - width < 0:                  # fits neither way: move it
            a = max(0, full - width)
        b = a + width if a + width <= full and (across % (2 * room) <= room or a - width < 0) else a - width
        return a, max(0, min(b, full))


class Face:
    __slots__ = ("points", "uvs", "tones", "smooth", "normals", "part")

    def __init__(self, points, uvs, tones, smooth, normals, part):
        self.points, self.uvs, self.tones = points, uvs, tones
        self.smooth, self.normals, self.part = smooth, normals, part


class Model:
    def __init__(self, seed):
        self.rng = random.Random(seed)
        self.faces = []
        self.joints = []        # pairs of name patterns that may run into each other
        self.loose = []         # name patterns that need not touch anything
        self.grime = None       # (height, factor): earth and splashing rain near the ground
        self.ground = True      # shade as if standing on the ground
        self.reach = .5         # how far the baked shade looks for neighbours
        self.shade = 1.0        # strength of the baked shade
        self._part = "body"
        self._matrix = Matrix()

    # -- names and places --

    @contextmanager
    def part(self, name):
        old, self._part = self._part, name
        yield
        self._part = old

    @contextmanager
    def at(self, move=(0, 0, 0), turn=None, about="Z"):
        """Everything inside is moved, and turned by `turn` degrees about an axis (or a Matrix)."""
        old = self._matrix
        m = Matrix.Translation(move)
        if isinstance(turn, Matrix):
            m = m @ turn.to_4x4()
        elif turn:
            m = m @ Matrix.Rotation(math.radians(turn), 4, about)
        self._matrix = old @ m
        yield
        self._matrix = old

    def joint(self, a, b):
        self.joints.append((a, b))

    def vary(self, amount):
        return self.rng.uniform(-amount, amount)

    # -- the sheet --

    def window(self, strip, density, room, row=None):
        """Take a random place on a strip that has `room` metres across the grain."""
        height = STRIPS[strip][1]
        density = density * SCALE[strip]        # all numbers in the pieces are in the old scale of about 80 pixels per metre
        if room * density > height:     # does not fit: coarser down to 64 pixels per metre, then it folds
            density = max(min(density, 64), height / room)
        free = height - min(height, room * density)
        y = int(self.rng.uniform(0, free + .999)) if row is None else row
        return Window(strip, density, self.rng.randrange(WIDTH), min(y, free), room)

    # -- faces --

    def face(self, points, uvs, tone=1.0, smooth=0, normals=None):
        """A triangle or quad, counter-clockwise from outside. tone: factor(s) for the colour,
        either one for the face or a list with one per corner. smooth: degrees up to which the
        light runs softly over the edge to the next face (0 = hard edge)."""
        pts = [self._matrix @ V(p) for p in points]
        tones = [rgb(t) for t in tone] if isinstance(tone, list) else [rgb(tone)] * len(pts)
        if normals:
            r = self._matrix.to_3x3()
            normals = [(r @ V(n)).normalized() for n in normals]
        self.faces.append(Face(pts, list(uvs), tones, smooth, normals, self._part))

    def flat(self, points, window, tone=1.0, along=None, smooth=0):
        """A flat face, texture laid on straight. along: direction of the grain."""
        pts = [V(p) for p in points]
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
        a = V(along) if along is not None else pts[1] - pts[0]
        a = (a - n * a.dot(n)).normalized()
        b = n.cross(a)
        us, vs = [p.dot(a) for p in pts], [p.dot(b) for p in pts]
        u0, v0 = min(us), min(vs)
        self.face(pts, [window.uv(u - u0, v - v0) for u, v in zip(us, vs)], tone, smooth)

    def cap(self, ring, material="endgrain", density=140, tone=1.0, off=None, disc=None, fresh=False):
        """Close the end of a timber. The ring runs counter-clockwise seen from outside.
        off: how far the middle of the tree lies outside the middle of this piece, in metres.
        fresh: cut not long ago, pale; otherwise weathered like the rest of the timber.
        Ends under about 10 cm get small calm discs: a crack star on them would only be a blot."""
        pts = [V(p) for p in ring]
        mid = sum(pts, V()) / len(pts)
        n = V()
        for i, p in enumerate(pts):
            n += (p - mid).cross(pts[(i + 1) % len(pts)] - mid)
        n.normalize()
        a = (pts[0] - mid)
        a = (a - n * a.dot(n)).normalized()
        b = n.cross(a)
        flat = [((p - mid).dot(a), (p - mid).dot(b)) for p in pts]
        if material == "endgrain":
            small = max(math.hypot(x, y) for x, y in flat) < .092
            top, size_ = STRIPS["endSmall" if small else "endgrain"]
            ox, oy = off or (0, 0)
            size = max(max(abs(x + ox), abs(y + oy)) for x, y in flat)
            density = min(density, (size_ / 2 - 1) / size)
            half = WIDTH // size_ // 2
            k = (self.rng.randrange(half) if disc is None else disc % half) + (half if fresh else 0)
            uvs = [((k * size_ + size_ / 2 + (x + ox) * density) / WIDTH, 1 - (top + size_ / 2 - (y + oy) * density) / HEIGHT) for x, y in flat]
        else:
            low = min(y for _, y in flat)
            w = self.window(material, density, max(y for _, y in flat) - low)
            uvs = [w.uv(x, y - low) for x, y in flat]
        i, j = 0, len(pts) - 1
        while j - i >= 3:       # strip of quads across the ring
            self.face([pts[i], pts[i + 1], pts[j - 1], pts[j]], [uvs[i], uvs[i + 1], uvs[j - 1], uvs[j]], tone)
            i, j = i + 1, j - 1
        if j - i == 2:
            self.face([pts[i], pts[i + 1], pts[j]], [uvs[i], uvs[i + 1], uvs[j]], tone)

    def loft(self, rings, material, density=80, grain="along", tone=1.0, smooth=0, closed=True, free=False,
             loop=False, period=None, row=None, skip=(), true=False):
        """Skin over a row of rings with the same number of points. Rings run counter-clockwise
        when you look back from the last ring to the first.

        grain  "along" from ring to ring, or "around"
        tone   number, or function (ring, point) -> factor
        closed rings are closed loops; loop: the last ring joins the first
        free   every long side gets its own place on the strip (squared timber)
        period repeat the texture a whole number of times around (wicker)
        skip   long sides to leave out
        true   measure the texture anew for every ring, for bodies that bulge or taper strongly:
               the pixels keep their size, the strokes no longer run on from ring to ring"""
        rings = [[V(p) for p in r] for r in rings]
        n, count = len(rings[0]), len(rings)
        sides = n if closed else n - 1
        width = [sum((r[(j + 1) % n] - r[j]).length for r in rings) / count for j in range(sides)]
        mids = [sum(r, V()) / n for r in rings]
        if grain == "around":   # rows follow the outline, so count its real length
            step = [max((rings[(i + 1) % count][j] - rings[i][j]).length for j in range(n)) for i in range(count if loop else count - 1)]
        else:
            step = [(mids[(i + 1) % count] - mids[i]).length for i in range(count if loop else count - 1)]
            step = [max(s, 1e-4) for s in step]
        along = [0]
        for s in step:
            along.append(along[-1] + s)
        around = [0]
        for w in width:
            around.append(around[-1] + w)
        real = []                       # for `true`: way around, measured in the middle of each band
        for i in range(len(step) if true else 0):
            a, b, row_ = rings[i], rings[(i + 1) % count], [0]
            for j in range(sides):
                row_.append(row_[-1] + ((a[(j + 1) % n] + b[(j + 1) % n]) / 2 - (a[j] + b[j]) / 2).length)
            real.append(row_)
        value = tone if callable(tone) else (lambda i, j: tone)
        if grain == "along":
            windows = [self.window(material, density, w, row) for w in width] if free else None
            # a skin that fits on the strip in one piece is laid around once, with one seam; only
            # thicker things run back and forth, which shows as a mirrored pattern
            fits = around[-1] * density <= STRIPS[material][1]
            one = None if free else self.window(material, density, around[-1] / (2 if closed and not fits else 1), row)
        else:
            one = self.window(material, density, along[-1], row)
            if period:
                px = max(1, round(around[-1] * one.density / period)) * period
                scale = px / (around[-1] * one.density)
                around = [a * scale for a in around]
        for i in range(len(step)):
            k = (i + 1) % count
            for j in range(sides):
                if j in skip:
                    continue
                q = (j + 1) % n
                pts = [rings[i][j], rings[i][q], rings[k][q], rings[k][j]]
                tones = [value(i, j), value(i, q), value(k, q), value(k, j)]
                if true:
                    left, right = (pts[3] - pts[0]).length, (pts[2] - pts[1]).length
                    if grain == "along":
                        a, b = one.span(real[i][j] + i * .23, real[i][j + 1] - real[i][j])
                        uv = [one.uv(along[i], a), one.uv(along[i], b), one.uv(along[i] + right, b), one.uv(along[i] + left, a)]
                    else:
                        a, b = one.span(along[i], (left + right) / 2)
                        uv = [one.uv(real[i][j], a), one.uv(real[i][j + 1], a), one.uv(real[i][j + 1], b), one.uv(real[i][j], b)]
                elif grain == "along":
                    w = windows[j] if free else one
                    a, b = (0, width[j]) if free else (one.fold(around[j]), one.fold(around[j + 1]))
                    if not free and abs(a - b) < width[j] * .3:   # the fold lies inside this side
                        b = a + (width[j] if a + width[j] <= one.height / one.density else -width[j])
                    uv = [w.uv(along[i], a), w.uv(along[i], b), w.uv(along[i + 1], b), w.uv(along[i + 1], a)]
                else:
                    f = one.fold if along[-1] * one.density > one.height else (lambda t: t)
                    lo, hi = f(along[i]), f(along[i + 1])
                    uv = [one.uv(around[j], lo), one.uv(around[j + 1], lo), one.uv(around[j + 1], hi), one.uv(around[j], hi)]
                same = [(pts[a] - pts[(a + 1) % 4]).length < 1e-5 for a in range(4)]
                keep = [a for a in range(4) if not same[a]]
                if len(keep) >= 3:
                    self.face([pts[a] for a in keep], [uv[a] for a in keep], [tones[a] for a in keep], smooth)

    # -- leaves --

    def card(self, base, up, side, width, height, cell, tone=1.0, normal=None, bend=.18, flip=False):
        """A leaf picture on a slightly folded piece of paper. base: middle of the lower edge."""
        base, up, side = V(base), V(up).normalized(), V(side)
        side = (side - up * side.dot(up)).normalized()
        out = side.cross(up)
        name, number = cell
        cx, cy, n = CELLS[name][number % len(CELLS[name])]
        e = .5                                      # half a pixel inside the picture
        x0, x1 = (cx + e) / WIDTH, (cx + n - e) / WIDTH
        y1, y0 = 1 - (LEAVES_TOP + cy + e) / HEIGHT, 1 - (LEAVES_TOP + cy + n - e) / HEIGHT
        if flip:
            x0, x1 = x1, x0
        xm = (x0 + x1) / 2
        fold = out * width * bend
        a, b, c = base - side * width / 2 - fold, V(base), base + side * width / 2 - fold
        top = up * height
        ns = [normal] * 4 if normal is not None and not callable(normal) else None

        # The front must be the side that looks along the wanted normal: engines turn the normal
        # around on the back of a two-sided face, and the leaf would be lit from the wrong side.
        want = normal(base + top / 2) if callable(normal) else normal
        turned = want is not None and side.cross(up).dot(V(want)) < 0

        def put(p, uv):
            if turned:
                p, uv = p[::-1], uv[::-1]
            self.face(p, uv, tone, 0, [normal(q) for q in p] if callable(normal) else ns)

        put([a, b, b + top, a + top], [(x0, y0), (xm, y0), (xm, y1), (x0, y1)])
        put([b, c, c + top, b + top], [(xm, y0), (x1, y0), (x1, y1), (xm, y1)])

    # -- measuring --

    def bounds(self):
        ps = [p for f in self.faces for p in f.points]
        return (V([min(p[k] for p in ps) for k in range(3)]), V([max(p[k] for p in ps) for k in range(3)]))

    def fit(self, size, limit=.12):
        """Bring the model to exactly this size (Blender X, Y, Z) and stand it on its origin.
        A real miss is an error in the model, not something to stretch away. Returns the factors
        and a list of sentences about misses."""
        lo, hi = self.bounds()
        have = hi - lo
        scale = [size[k] / have[k] for k in range(3)]
        misses = ["measures %.3f instead of %.3f along Blender %s" % (have[k], size[k], "XYZ"[k])
                  for k in range(3) if abs(scale[k] - 1) > limit]
        mid = (lo + hi) / 2
        for f in self.faces:
            f.points = [V(((p.x - mid.x) * scale[0], (p.y - mid.y) * scale[1], (p.z - lo.z) * scale[2])) for p in f.points]
        return scale, misses

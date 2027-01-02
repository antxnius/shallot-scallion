# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Timber framing of a rich baroque town house, with its carving and its paint.

Timbers are measured over the joint: the visible face is 1 cm narrower, its sides are painted like the front and
run back into the plaster. The face lies 4 mm behind the front of the box, only pegs stand out.
Plaster belongs 15 to 18 mm behind the front of the box. What is white here takes its colour from the kit,
carving has its own colours and wants no tint.
"""

import math

from toolkit.finish import model
from toolkit.layout import HEIGHT, SCALE, STRIPS, WIDTH
from toolkit.model import V

TAU = math.tau


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


RED, GOLD, GREEN, DARK = lin("#7f403a"), lin("#cfa75e"), lin("#7aa890"), lin("#4a403a")
ROSE, LINE, BARE, CREAM, BLUE = lin("#a85f54"), lin("#2a201b"), lin("#a88d6e"), lin("#d8cfb8"), lin("#7891a8")
ONE = (1, 1, 1)


def mul(c, k):
    return tuple(min(1, x * k) for x in c)


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


class Noise:
    """Smooth random numbers from -1 to 1 along a line or on a face."""

    def __init__(self, m):
        self.t = [m.rng.random() * 2 - 1 for _ in range(256)]

    def __call__(self, x, y=0.0):
        i, k = math.floor(x), math.floor(y)
        f, g = x - i, y - k
        f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
        q = lambda a, b: self.t[(a * 7 + b * 57) & 255]
        return (q(i, k) * (1 - f) + q(i + 1, k) * f) * (1 - g) + (q(i, k + 1) * (1 - f) + q(i + 1, k + 1) * f) * g


# ---- faces ------------------------------------------------------------------------------------------------

def put(m, pts, uvs, tones, smooth=0, normals=None):
    """A face without doubled corners; too small ones are left out."""
    pts = [V(p) for p in pts]
    keep = []
    for i in range(len(pts)):                                          # corners less than a quarter millimetre apart are one
        if all((pts[i] - pts[j]).length > 2.5e-4 for j in keep):
            keep.append(i)
    if len(keep) < 3:
        return
    p = [V(pts[i]) for i in keep]
    if sum(((p[i] - p[0]).cross(p[i + 1] - p[0]).length for i in range(1, len(p) - 1))) < 2e-7:
        return
    if any((p[i] - p[0]).cross(p[i + 1] - p[0]).length < 6e-8 for i in range(1, len(p) - 1)):
        if len(p) != 4:
            return
        p, keep = p[1:] + p[:1], keep[1:] + keep[:1]                    # cut the quad the other way
        if any((p[i] - p[0]).cross(p[i + 1] - p[0]).length < 6e-8 for i in range(1, 3)):
            return
    if len(p) == 4 and (p[1] - p[0]).cross(p[2] - p[0]).dot((p[2] - p[0]).cross(p[3] - p[0])) < 0:      # folded along this line: try the other, else two triangles
        a, b = (p[2] - p[1]).cross(p[3] - p[1]), (p[3] - p[1]).cross(p[0] - p[1])
        if a.dot(b) > 0 and min(a.length, b.length) > 6e-8:
            p, keep = p[1:] + p[:1], keep[1:] + keep[:1]
        else:
            for q in ((0, 1, 2), (0, 2, 3)):
                m.face([p[i] for i in q], [uvs[keep[i]] for i in q], [tones[keep[i]] for i in q], smooth, [normals[keep[i]] for i in q] if normals else None)
            return
    m.face(p, [uvs[i] for i in keep], [tones[i] for i in keep], smooth, [normals[i] for i in keep] if normals else None)


class Skin:
    """A piece of a strip without a seam: runs back and forth across it. All measures in metres."""

    KNOTFREE = 166, 390                                                 # the paint repeats every 512 pixels; this piece of it has no knots

    def __init__(self, m, strip="paint", density=70, calm=None):
        """calm: place along the grain (metres from the start) where the knot-free piece turns back; 1 m to both sides is free of knots."""
        self.top, self.high = STRIPS[strip]
        self.px = density * SCALE[strip]
        self.calm, self.tile = calm, 512 * m.rng.randrange(3)
        self.clean = (self.KNOTFREE[1] - self.KNOTFREE[0]) / self.px if strip == "paint" else 0
        self.phase = m.rng.uniform(0, .3) * self.clean
        self.x, self.room = m.rng.randrange(WIDTH), (self.high - 1) / self.px
        self.y = m.rng.uniform(0, self.room)

    def pair(self, across, width):
        t = (self.y + across) % (2 * self.room)
        a = t if t <= self.room else 2 * self.room - t
        w = min(width, self.room)
        b = a + w if (t <= self.room and a + w <= self.room) or a - w < 0 else a - w
        return a, max(0, min(self.room, b))

    def uv(self, along, a):
        if self.calm is not None:
            return ((self.tile + self.KNOTFREE[1] - abs(along - self.calm) * self.px) / WIDTH, 1 - (self.top + .5 + a * self.px) / HEIGHT)
        x = self.x + along * self.px
        if self.clean:
            t = (self.phase + along) % (2 * self.clean)
            x = self.tile + self.KNOTFREE[0] + min(t, 2 * self.clean - t) * self.px
        return (x / WIDTH, 1 - (self.top + .5 + a * self.px) / HEIGHT)


def grid(m, P, tone, smooth=50, strip="paint", density=70, skip=(), skin=None):
    """P[i][j], i along the grain. tone(i, j, q): colour at a corner, q is the number of the face across."""
    P = [[V(p) for p in r] for r in P]
    n, k = len(P), len(P[0])
    s = skin or Skin(m, strip, density)
    al, ac = [0], [0]
    for i in range(n - 1):
        al.append(al[-1] + (P[i + 1][k // 2] - P[i][k // 2]).length)
    wide = []
    for j in range(k - 1):
        wide.append(max((P[i][j + 1] - P[i][j]).length for i in range(0, n, max(1, n // 5))))
        ac.append(ac[-1] + wide[-1])
    for i in range(n - 1):
        for q in range(k - 1):
            if q in skip:
                continue
            a, b = s.pair(ac[q], wide[q])
            put(m, [P[i][q], P[i + 1][q], P[i + 1][q + 1], P[i][q + 1]], [s.uv(al[i], a), s.uv(al[i + 1], a), s.uv(al[i + 1], b), s.uv(al[i], b)],
                [tone(i, q, q), tone(i + 1, q, q), tone(i + 1, q + 1, q), tone(i, q + 1, q)], smooth)


def clip(m, start, planes, close=()):
    """Cuts all faces from number `start` on along planes (point, direction to keep). Parts whose names begin with one of
    `close` get an end, so that one does not look into them through the joint to the next timber."""
    todo, m.faces = m.faces[start:], m.faces[:start]
    polys = [(f.part, f.smooth, [(p, V((*u, 0)), V(t), V(n) if n is not None else None) for p, u, t, n in zip(f.points, f.uvs, f.tones, f.normals or [None] * len(f.points))]) for f in todo]
    for no, (o, d) in enumerate(planes):
        o, d, cuts, kept = V(o), V(d), {}, []
        for part, smooth, poly in polys:
            far = [(c[0] - o).dot(d) for c in poly]
            out, on = [], []
            for i, c in enumerate(poly):
                j = (i + 1) % len(poly)
                if far[i] >= -1e-6:
                    out.append(c)
                    on.append(far[i] <= 1e-6)
                if (far[i] > 1e-6 and far[j] < -1e-6) or (far[i] < -1e-6 and far[j] > 1e-6):
                    t = far[i] / (far[i] - far[j])
                    out.append(tuple(a.lerp(b, t) if a is not None else None for a, b in zip(c, poly[j])))
                    on.append(True)
            if len(out) < 3:
                continue
            if close and min(far) < -1e-6 and part.startswith(tuple(close)) and ".end" not in part:
                for i in range(len(out)):
                    j = (i + 1) % len(out)
                    if on[i] and on[j] and (out[i][0] - out[j][0]).length > 3e-4:
                        cuts.setdefault(part, []).append((out[i], out[j]))
            kept.append((part, smooth, out))
        for part, edges in cuts.items():
            if len(edges) < 4:
                continue
            pts = [e[k][0] for e in edges for k in (0, 1)]
            mid, sk = sum(pts, V()) / len(pts), Skin(m)
            for a, b in edges:
                if (a[0] - mid).cross(b[0] - mid).length > 1e-6:
                    kept.append((f"{part}.end{no}", 0, [(p, V((*sk.uv(.1 + (p - mid).length, .01 * i), 0)), c[2] * .62, None) for i, (p, c) in enumerate(((b[0], b), (a[0], a), (mid, a)))]))
        polys = kept
    for part, smooth, poly in polys:
        old, m._part = m._part, part
        for i in range(1, len(poly) - 1, 2):
            q = [poly[0], poly[i], poly[i + 1]] + ([poly[i + 2]] if i + 2 < len(poly) else [])
            put(m, [c[0] for c in q], [tuple(c[1][:2]) for c in q], [tuple(c[2]) for c in q], smooth, [c[3] for c in q] if q[0][3] is not None else None)
        m._part = old


def inside(W, H, x0=None, x1=None, z0=0, z1=None):
    return [((-W / 2 if x0 is None else x0, 0, 0), (1, 0, 0)), ((W / 2 if x1 is None else x1, 0, 0), (-1, 0, 0)), ((0, 0, z0), (0, 0, 1)), ((0, 0, H if z1 is None else z1), (0, 0, -1))]


def carve(m, reach=.07, shade=.85):
    m.ground = False
    m.reach, m.shade = reach, shade
    m.joint("*", "*")
    m.loose.append("*")


def ways(path):
    """Direction to the left of a path in the front plane, for every point."""
    out = []
    for i in range(len(path)):
        a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
        dx, dz = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dz) or 1
        out.append((-dz / l, dx / l))
    return out


# ---- timbers ----------------------------------------------------------------------------------------------

FACE, LIP, SEAT, EDGE = .004, .010, .016, .005          # face behind the box, where the fillet begins and ends, how wide it is


class Stick:
    """A hewn and painted timber along a path [(x, z)] in the front plane. Knows its surface, so that pegs,
    axe marks and scars can lie on it."""

    def __init__(self, m, path, w, d, base=.80, name="wood", rough=.004, bevel=.0062, crack=None, flat=True, wave=.0014, face=FACE, fillet=True, colour=None, even=True, width=None, back=None, calm=False):
        self.m, self.path, self.side, self.d = m, path, ways(path), d
        self.f = f = -d / 2 + face
        b = d / 2 if back is None else back
        n = len(path)
        self.l = [0]
        for p, q in zip(path, path[1:]):
            self.l.append(self.l[-1] + math.hypot(q[0] - p[0], q[1] - p[1]))
        L = self.length = self.l[-1]
        N, e = Noise(m), EDGE if fillet else 0
        calm = [min(1, l / .10, (L - l) / .10) if even else 1 for l in self.l]
        c = colour or (lambda l, s: ONE)
        rows, notes = [], []
        self.y, self.tilt = [], []
        for i, l in enumerate(self.l):
            ww = w * (width(l / L) if width else 1)
            k = calm[i]
            aL = ww / 2 - e - k * rough * (.5 + .5 * N(l * 7 + 3, 1)) * (1.9 if N(l * 5, 9) > .55 else 1)
            aR = ww / 2 - e - k * rough * (.5 + .5 * N(l * 7 + 40, 2)) * (1.9 if N(l * 5, 19) > .55 else 1)
            bl = min(LIP - .0008, bevel * (1 + .35 * k * N(l * 9, 3)))
            br = min(LIP - .0008, bevel * (1 + .35 * k * N(l * 9 + 9, 4)))
            y = f + k * wave * (.5 + .5 * N(l * 4.1, 5))
            t = k * wave * 5 * N(l * 3.3, 6)
            self.y.append(y), self.tilt.append(t)
            at = lambda s: y + t * s
            left = [(-aL - e, b), (-aL - e, f + SEAT), (-aL, f + LIP)] if fillet else [(-aL, b)]
            right = [(aR, f + LIP), (aR + e, f + SEAT), (aR + e, b)] if fillet else [(aR, b)]
            a, z = -aL + bl, aR - br
            front = [(a, at(a))]
            if crack:
                x0, x1, s0, gap, deep = crack
                u = (l / L - x0) / (x1 - x0)
                o = max(0, math.sin(max(0, min(1, u)) * math.pi)) ** .6
                sc = s0 * ww + .010 * N(l * 2.6, 8)
                g = gap * o / 2 * (1 + .4 * N(l * 11, 3))
                g, hole = (g, .0002 + deep * o) if g > .0004 else (0, 0)
                front += [((a + sc) / 2, at((a + sc) / 2)), (sc - g, at(sc)), (sc, at(sc) + hole), (sc + g, at(sc)), ((z + sc) / 2, at((z + sc) / 2))]
            else:
                front += [(a + (z - a) * q, at(a + (z - a) * q)) for q in (.33, .67)]
            front += [(z, at(z))]
            rows.append([*left, (-aL, f + bl), *front, (aR, f + br), *right])
            notes.append((aL, aR))
        self.half = notes
        P = [[(p[0] + q[0] * s, y, p[1] + q[1] * s) for s, y in r] for p, q, r in zip(path, self.side, rows)]
        k = len(rows[0])
        g0 = len(left)                          # first face of the side
        split = g0 + 3 if crack else -9

        def tone(i, j, q):
            l, s = self.l[i], rows[i][j][0]
            col = c(l, s)
            if fillet and (q < g0 - 1 or q >= k - g0):                  # the side runs into the plaster: soft shade that breaks off here and there
                return mul(col, base * (.62 + .20 * N(l * 4.3, 31 + (q < g0)) + .08 * N(l * 17, q)))
            soft = calm[i]
            v = base * (1 + .15 * soft * N(l * 1.9, 11) + .09 * soft * N(l * 6, s * 22 + 5))
            if q in (g0 - 1, k - g0 - 1):
                return mul(col, v * .84)
            if q in (g0, k - g0 - 2):                                # worn edges
                worn = max(0, N(l * 5.3 + (17 if q > g0 else 0), 13) - .05) * soft
                return mul(mix(col, BARE if colour else ONE, .45 * worn if colour else 0), v * (1.10 + .42 * worn))
            if crack and q in (split, split + 1):
                x0, x1 = crack[:2]
                u = (l / L - x0) / (x1 - x0)
                o = max(0, math.sin(max(0, min(1, u)) * math.pi)) ** .5
                return mul(col, v * (1 - .84 * o if j == split + 1 else 1 - .30 * o))
            return mul(col, v)

        with m.part(name):
            grid(m, P, tone, 52, skin=Skin(m, calm=1.0) if calm else None)
        self.ends = (P[0], P[-1])
        self.k, self.name, self.base, self.c = k, name, base, c

    def at(self, l, s, lift=.0):
        l = max(0, min(self.length, l))
        i = max(j for j in range(len(self.l) - 1) if self.l[j] <= l + 1e-9)
        t = (l - self.l[i]) / (self.l[i + 1] - self.l[i])
        x, z = (self.path[i][q] + (self.path[i + 1][q] - self.path[i][q]) * t for q in (0, 1))
        nx, nz = (self.side[i][q] + (self.side[i + 1][q] - self.side[i][q]) * t for q in (0, 1))
        y = (self.y[i] + self.tilt[i] * s) * (1 - t) + (self.y[i + 1] + self.tilt[i + 1] * s) * t
        return V((x + nx * s, y - lift, z + nz * s)), V((nz, 0, -nx)), V((nx, 0, nz))

    def caps(self, tone=.55):
        for r, flip in ((self.ends[0], False), (self.ends[1], True)):
            p = [V(r[j]) for j in ((0, 3, 4, self.k - 5, self.k - 4, self.k - 1) if self.k > 10 else range(self.k))]
            n = V((1, 0, 0)) if abs(p[0].x - p[-1].x) < 1e-6 else V((0, 0, 1))
            with self.m.part(self.name + ".cap"):
                self.m.cap(p[::-1] if flip else p, "paint", 60, tone)

    def peg(self, l, s, r=.0125, out=.0038):
        m = self.m
        p, along, up = self.at(l, s)
        turn = m.rng.random() * 6
        ring = lambda q, y, n=7: [p + along * math.cos(turn + TAU * i / n) * q + up * math.sin(turn + TAU * i / n) * q + V((0, y, 0)) for i in range(n)]
        front = self.f - p.y
        tip = front - out + m.rng.random() * .0006
        a, b, c = ring(r, .002), ring(r * .97, tip + .0014), ring(r * .80, tip)
        col = self.c(l, s)
        k = self.base * m.rng.uniform(.88, 1.12)
        with m.part(f"peg{len(m.faces)}"):
            sk = Skin(m)
            for u, v, t, t2 in ((a, b, .35, .95), (b, c, 1.05, 1.05)):
                for i in range(7):
                    j = (i + 1) % 7
                    w = TAU / 7 * r
                    put(m, [u[j], u[i], v[i], v[j]], [sk.uv(.0, .01 + w), sk.uv(.0, .01), sk.uv(.004, .01), sk.uv(.004, .01 + w)], [mul(col, k * t)] * 2 + [mul(col, k * t2)] * 2, 40)
            uv = [sk.uv(.02 + (q - p).dot(along), .02 + (q - p).dot(up)) for q in c]
            put(m, [c[0], c[6], c[5], c[4]], [uv[q] for q in (0, 6, 5, 4)], [mul(col, k)] * 4, 40)
            put(m, [c[0], c[4], c[3], c[1]], [uv[q] for q in (0, 4, 3, 1)], [mul(col, k)] * 4, 40)
            put(m, [c[1], c[3], c[2]], [uv[q] for q in (1, 3, 2)], [mul(col, k)] * 3, 40)

    def mark(self, l, s, long, wide, turn, tone, tilt=(0, 0), lift=.0007, shape=((-1, -.55), (1, -1), (.8, .7), (-.75, 1)), strip="paint"):
        """A flat scar on the surface: axe cut, check, place without paint. tilt turns the light on it."""
        m = self.m
        c, s_ = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        sk, pts, uvs, col = Skin(m, strip), [], [], self.c(l, s) if strip == "paint" else ONE
        for a, b in shape:
            u, v = a * long / 2, b * wide / 2
            p, along, up = self.at(l + u * c - v * s_, s + u * s_ + v * c, lift)
            pts.append(p), uvs.append(sk.uv(u + .5, .03 + v))
        n = (V((0, -1, 0)) + along * tilt[0] + up * tilt[1]).normalized()
        with m.part("marks"):
            put(m, pts, uvs, [mul(col, tone)] * len(pts), 0, [n] * len(pts))

    def adze(self, rows, pitch, keep=.9, lean=None, size=1.0, skip=.035):
        """Notches of the adze, cut across the grain so that a coat of plaster would hold: a flat facet that looks up
        and takes the light, above it the steep dark edge where the blade stopped, and a bright worn rim below."""
        m = self.m
        N, lean = Noise(m), m.rng.uniform(-52, -30) if lean is None else lean
        for r in range(rows):
            l = skip + pitch * m.rng.uniform(.1, .9)
            while l < self.length - skip:
                here, l = l, l + pitch * m.rng.uniform(.50, 1.55)
                if N(here * 2.3, r * 3) * .5 + .5 > keep + m.vary(.25):
                    continue
                i = min(len(self.half) - 1, max(j for j in range(len(self.l)) if self.l[j] <= here + 1e-9))
                lim = min(self.half[i]) - .009
                mid = -lim + 2 * lim * ((r + .5) / rows + m.vary(.24))
                g = (.50 + .80 * m.rng.random() ** 1.3) * size
                a = math.radians(lean + 14 * N(here * 1.7, 7) + m.vary(15))
                e1, e2 = V((math.cos(a), 0, math.sin(a))), V((-math.sin(a), 0, math.cos(a)))
                long, wide = .034 * g * m.rng.uniform(.8, 1.15), .0120 * g * m.rng.uniform(.75, 1.2)
                out = V((0, -1, 0))

                def at(u, v, lift):
                    d = e1 * (u * long) + e2 * (v * wide)
                    _, along, up = self.at(here, mid, 0)
                    return self.at(here + d.dot(along), max(-lim, min(lim, mid + d.dot(up))), lift)[0]

                k = self.base * m.rng.uniform(.94, 1.08)
                col, sk = self.c(here, mid), Skin(m)
                w = lambda q=.13: m.vary(q)
                ends = [at(-1 + w(), .02 + w(), .0005), at(1 + w(), .10 + w(), .0005)]
                low = [at(-.55 + w(), -.86 + w(), .0006), at(.50 + w(), -.92 + w(), .0006)]
                deep = [at(-.58 + w(), .26 + w(.08), .0009), at(.60 + w(), .30 + w(.08), .0009)]
                top = [at(-.50 + w(), .84 + w(), .0006), at(.52 + w(), .78 + w(), .0006)]
                uv = lambda p: sk.uv((p - low[0]).dot(e1) + .5, .05 + (p - low[0]).dot(e2))
                up_, over = (out + e2 * .20).normalized(), (out - e2 * .70).normalized()
                with m.part("marks"):
                    for q, t, n in (([low[0], low[1], deep[1], deep[0]], (1.10, 1.07, .84, .80), up_), ([ends[0], low[0], deep[0]], (1.0, 1.10, .80), up_), ([low[1], ends[1], deep[1]], (1.07, 1.0, .84), up_),
                                    ([deep[0], deep[1], top[1], top[0]], (.44, .48, .86, .80), over), ([ends[0], deep[0], top[0]], (.95, .44, .80), over), ([deep[1], ends[1], top[1]], (.48, .95, .86), over)):
                        put(m, q, [uv(p) for p in q], [mul(col, k * x) for x in t], 0, [n] * len(q))

    def check(self, l, s, long, wide=.0026, turn=0):
        """A fine drying crack."""
        k = self.base * .17
        self.mark(l - long * .24, s, long * .54, wide, turn, k, lift=.0006, shape=((-1, 0), (1, -1), (1, .8), (-.1, .7)))
        self.mark(l + long * .24, s + self.m.vary(.0012), long * .5, wide * .9, turn + self.m.vary(.8), k, lift=.0006, shape=((-1, -.9), (.2, -.8), (1, 0), (-1, .9)))


def straight(m, L, upright, n, halved=False):
    c = [0] + [.5 if halved and i * 2 == n else (i + m.vary(.28)) / n for i in range(1, n)] + [1]
    return [(0, L * t) if upright else (L * (t - .5), .1) for t in c]


def timber(m, v, upright):
    """0, 1: sound timber with a long crack, hardly a notch. 2, 3: hewn all over with the adze. 4, 5: old and split, some notches. Even 2 m, odd 1 m."""
    carve(m, .05, .7)
    L, kind = (2, 1)[v % 2], v // 2
    crack = ((.16, .63, .10, .0042, .0050), (.52, .90, -.16, .0034, .0046), (.08, .95, -.05, .0066, .0054))[kind]
    st = Stick(m, straight(m, L, upright, 12 if L == 2 else 7, True), .2, .16, (.82, .80, .76)[kind], crack=crack, rough=(.0035, .005, .006)[kind], wave=(.0012, .0018, .002)[kind], calm=kind < 2)
    st.caps()
    for i in range((3, 1, 4)[kind] * L - (L == 1)):
        st.check(m.rng.uniform(.15, .85) * L, m.vary(.07), m.rng.uniform(.10, .34), m.rng.uniform(.0016, .003), m.vary(1.2))
    spots = (.075, L - .075) if upright else ((.11, .95, L - .13) if L == 2 else (.11, L - .12))
    for l in spots:
        st.peg(l + m.vary(.008), m.vary(.02) + .022)
        if m.rng.random() < (.35, .2, .6)[kind] or l == spots[0]:
            st.peg(l + m.vary(.012), m.vary(.008) - .034)
    if kind == 1:
        st.adze(4, .088, 1.0)
    elif kind == 2:
        st.adze(3, .105, .66, size=.82)
    for i in range((3, 2, 6)[kind] * L // (1 if L == 2 else 2) + 1):                  # paint gone, a shade paler
        st.mark(m.rng.uniform(.06, .94) * L, m.rng.choice((-1, 1)) * m.rng.uniform(.03, .072), m.rng.uniform(.02, .07), m.rng.uniform(.006, .016), m.vary(7), st.base * m.rng.choice((1.22, .72)), lift=.0005,
                shape=((-1, -.2), (-.3, -1), (.7, -.7), (1, .3)))


@model("rfBeam", "Balken, gehauen", "Hewn beam", "town", [[2, .2, .16], [1, .2, .16]] * 3, variants=6, tris=(60, 1500))
def rf_beam(m, v):
    timber(m, v, False)


@model("rfPost", "Ständer, gehauen", "Hewn post", "town", [[.2, 2, .16], [.2, 1, .16]] * 3, axis="y", variants=6, tris=(60, 1500))
def rf_post(m, v):
    timber(m, v, True)


# ---- carving -----------------------------------------------------------------------------------------------

def ribbon(m, path, half, sect, tones, y0, high, smooth=60, name="cut", skin=None):
    """A shape along a path in the front plane. half(t): half width, sect: [(across -1..1, height 0..1)], tones(t, q, j)."""
    n = len(path)
    side = ways(path)
    P = []
    for i, (p, s) in enumerate(zip(path, side)):
        t = i / (n - 1)
        w, h = half(t), high(t) if callable(high) else high
        P.append([(p[0] + s[0] * w * a, y0 - h * b, p[1] + s[1] * w * a) for a, b in sect])
    with m.part(name):
        grid(m, P, lambda i, j, q: tones(i / (n - 1), q, j), smooth, skin=skin)


ROUND = [(-1, 0), (-.62, .80), (.0, 1), (.62, .80), (1, 0)]
STEM = [(-1, 0), (-.48, .95), (.48, .95), (1, 0)]
BAND = [(-1, 0), (-.66, 1), (-.10, .66), (.52, .95), (1, 0)]     # a carved ribbon: two ridges, one hollow
LEAF = [(-1, .10), (-.52, 1), (0, .34), (.52, 1), (1, .10)]
SMALL = [(-1, .15), (-.30, 1), (.18, .30), (1, .70)]            # a small leaf, turned a little


def curve(p0, p1, p2, p3, n):
    out = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out


def leaf(m, at, turn, long, wide, y0, high, colour=GREEN, bend=25, n=4, lobes=0, name="leaf"):
    """A carved leaf with a vein: starts at `at`, runs towards `turn` degrees and bends on the way."""
    n = 3 if long < .125 and not lobes else n
    p, path = list(at), [tuple(at)]
    for i in range(n):
        a = math.radians(turn + bend * (i + .5) / n)
        p = [p[0] + math.cos(a) * long / n, p[1] + math.sin(a) * long / n]
        path.append(tuple(p))
    k = m.rng.uniform(.90, 1.1)
    half = lambda t: max(.0012, wide / 2 * (math.sin(min(1, t * .88 + .14) * math.pi) ** .75) * (1 + (.22 * math.cos(t * TAU * lobes) if lobes else 0)))
    light = mix(colour, CREAM, .22)
    small = long < .125 and not lobes
    sect = SMALL if small else LEAF
    if small and bend < 0:
        sect = [(-a, b) for a, b in SMALL[::-1]]
    vein = (2 if bend >= 0 else 1) if small else 2
    ribbon(m, path, half, sect, lambda t, q, j: mul(mix(colour, LINE, .55) if j == vein else mix(colour, LINE, .30) if j in (0, len(sect) - 1) else light, k * (.82 + .2 * t)), y0, lambda t: high * (.35 + .65 * math.sin(min(1, t * 1.15) * math.pi * .62)), 75, name)


def volute(m, c, r, turn, way, turns, wide, y0, high, colour=GOLD, n=18, eye=True, tail=None, name="volute", r1=.16):
    """A rolled up ribbon. The outer end lies at angle `turn`; way 1 runs inwards counter-clockwise. tail: points before it."""
    path = list(tail or [])
    n = max(n, round(turns * (24 if r > .07 else 19 if r > .045 else 15)))
    for i in range(n + 1):
        t = i / n
        a = math.radians(turn) + way * t * turns * TAU
        q = r * (1 - (1 - r1) * t ** .82)
        path.append((c[0] + math.cos(a) * q, c[1] + math.sin(a) * q))
    k = m.rng.uniform(.94, 1.06)
    hi = mix(colour, CREAM, .18)
    grow = (lambda t: wide / 2 * (min(1, .45 + t * 2.2) if tail else 1) * (1 - .50 * max(0, t - (.35 if tail else 0)) / (.65 if tail else 1)))
    ribbon(m, path, grow, BAND if wide > .029 else STEM, lambda t, q, j: mul((mix(colour, LINE, .45) if j in (0, 4) else mix(colour, LINE, .16) if j == 2 else hi) if wide > .029 else hi if j in (1, 2) else mix(colour, LINE, .45), k * (.94 + .08 * math.sin(t * 9))), y0, high, 62, name)
    if eye:
        knob(m, c, r * .25, y0, high * 1.25, colour, 6, name + "eye", ((1, 0), (.7, .8)))


def knob(m, c, r, y0, high, colour, n=8, name="knob", rows=((1, 0), (.86, .55), (.45, .95))):
    """A half round button."""
    ring = [[(c[0] + math.cos(TAU * i / n) * r * a, y0 - high * h, c[1] + math.sin(TAU * i / n) * r * a) for i in range(n + 1)] for a, h in rows]
    lit = mix(colour, CREAM, .2)
    with m.part(name):
        sk = Skin(m)
        for a, b, ta, tb in zip(ring, ring[1:], (mix(colour, LINE, .45), colour, lit), (colour, lit, lit)):
            for i in range(n):
                w = TAU * r / n
                u = i * w
                put(m, [a[i], a[i + 1], b[i + 1], b[i]], [sk.uv(u, .01), sk.uv(u + w, .01), sk.uv(u + w, .01 + r * .4), sk.uv(u, .01 + r * .4)], [ta, ta, tb, tb], 75)
        tip = (c[0], y0 - high, c[1])
        for i in range(0, n, 2):
            a, b, d = ring[-1][i], ring[-1][i + 1], ring[-1][(i + 2) % n if i + 2 > n else i + 2]
            put(m, [a, b, d, tip], [sk.uv(.02, .02), sk.uv(.03, .02), sk.uv(.03, .03), sk.uv(.02, .03)], [lit] * 4, 75)


def blossom(m, c, r, y0, high, outer=GOLD, inner=ROSE, petals=8, name="blossom"):
    """A carved rose: hollow petals around a button, with the dark ground between them."""
    turn = m.rng.random() * .3
    for ringno, (r0, r1, w, h, col, off) in enumerate(((.30, 1.0, .86, .72, outer, 0), (.16, .62, .80, 1.0, mix(outer, inner, .35), .5))):
        for i in range(petals):
            a = turn + TAU * (i + off) / petals
            d, s = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
            k = m.rng.uniform(.9, 1.1)
            P = []
            for t, q, lift in ((0, .30, .25), (.5, .84, .70), (.84, 1, 1.0), (1, .52, .62)):
                x = r * (r0 + (r1 - r0) * t)
                e = math.pi / petals * r * (r0 + (r1 - r0) * .85) * w * q * 1.08
                P.append([(c[0] + d[0] * x + s[0] * e * u, y0 - high * h * lift * v, c[1] + d[1] * x + s[1] * e * u) for u, v in ((-1, .55), (-.55, 1), (0, .62), (.55, 1), (1, .55))])
            lit, low = mix(col, CREAM, .15), mix(col, LINE, .5)
            with m.part(f"{name}{ringno}{i}"):
                grid(m, P, lambda i_, j, q: mul(low if i_ == 0 else mix(col, low, .6) if j == 2 else lit if j in (1, 3) else mix(col, low, .35), k), 75)
    knob(m, c, r * .21, y0 - high * .55, high * .62, mix(outer, CREAM, .1), 8, name + "eye")


def board(m, path, half, d, name, rim=.014, sunk=.0085, edge=RED, ground=None, face=.003, notch=None):
    """The timber under a carving: dark line, worn rim, sunk ground. half(t): half width over the joint."""
    f, b = -d / 2 + face, d / 2
    ground = ground or mix(edge, LINE, .38)
    n, N = len(path), Noise(m)
    side = ways(path)
    P, B = [], .006
    for i, (p, s) in enumerate(zip(path, side)):
        w = half(i / (n - 1)) - EDGE
        w1, w2 = w + .002 * N(i * 1.3, 1), w + .002 * N(i * 1.3, 2)
        r = min(rim, w * .4)
        row = [(-w1 - EDGE, b), (-w1 - EDGE, f + SEAT - .001), (-w1, f + LIP), (-w1, f + B), (-w1 + B, f), (-w1 + r, f), (-w1 + r + .005, f + sunk), (w2 - r - .005, f + sunk), (w2 - r, f), (w2 - B, f), (w2, f + B), (w2, f + LIP), (w2 + EDGE, f + SEAT - .001), (w2 + EDGE, b)]
        P.append([(p[0] + s[0] * q, y, p[1] + s[1] * q) for q, y in row])

    def tone(i, j, q):
        if q < 2 or q > 10:
            return mul(mix(edge, LINE, .35), .78 + .22 * N(i * .8, 31 + q))
        k = .92 + .12 * N(i * .9, 7) + .05 * N(i * 2.3, q)
        if q == 6:
            return mul(ground, k * .85)
        if q in (5, 7):
            return mul(mix(edge, LINE, .45), k)
        worn = max(0, N(i * 1.7 + q, 5)) if q in (3, 9) else 0
        return mul(mix(edge, BARE, worn * .6), k * (1.1 if q in (3, 9) else 1))

    with m.part(name):
        grid(m, P, tone, 48)
    return f + sunk


def flatten(m, start, y, d, goal=.0145):
    """Brings the sunk ground at y to `goal` behind the front of the box and presses the relief above it into that space,
    so that plaster lying 18 mm deep never covers the ground."""
    top = min(p.y for q in m.faces[start:] for p in q.points)
    k = goal / (y - top)
    for q in m.faces[start:]:
        q.points = [V((p.x, -d / 2 + goal - (y - p.y) * k, p.z)) if p.y <= y + 1e-6 else p for p in q.points]


def reeds(m, xs, z0, z1, half, y, high, colour, name):
    """Upright rounded reeds on the face of a post, worn on top, rounded at both ends."""
    N = Noise(m)
    top, low = mix(colour, BARE, .16), mix(colour, LINE, .5)
    for k, x in enumerate(xs):
        h, c = half, z1 - z0
        o = m.vary(.0015)
        stops = [0, .35 * h / c, 1.2 * h / c, .36 + m.vary(.05), .68 + m.vary(.05), 1 - 1.2 * h / c, 1 - .35 * h / c, 1]
        end = lambda t: min(1, math.sqrt(max(0, min(t, 1 - t) * c / (1.2 * h))) + .25)
        path = [(x + o * math.sin(t * 5), z0 + c * t) for t in stops]
        P = [[(p[0] - h * end(t) * u, y - high * v * end(t), p[1]) for u, v in ((1, 0), (.55, .85), (-.55, .85), (-1, 0))] for p, t in zip(path, stops)]
        with m.part(f"{name}{k}"):
            grid(m, [r[::-1] for r in P], lambda i, j, q: mul(top if j in (1, 2) else low, 1 + .14 * N(i * 1.3, k * 3 + j)), 75)


def bump(t, at, wide):
    """A soft swelling of 1 around `at`."""
    x = abs(t - at) / wide
    return (.5 + .5 * math.cos(math.pi * x)) if x < 1 else 0


def twisted(m, at, t0, t1, r, y, name, turns=3.2, strands=((GOLD, 1), (RED, .8), (GREEN, 1), (RED, .8)), n=34, way=1, press=.5):
    """A half round cord of carved strands along at(t), sunk to half into the wood."""
    path = [at(t0 + (t1 - t0) * i / n) for i in range(n + 1)]
    side, k = ways(path), 9
    P, C = [], []
    for i, (p, d) in enumerate(zip(path, side)):
        row, col = [], []
        e = min(1, math.sqrt(min(i, n - i) / n * 9) + .45)
        for j in range(k + 1):
            a = -math.pi / 2 + math.pi * j / k
            f = (i / n * turns * way + j / k * .62) * len(strands)
            g = abs((f % 1) - .5) * 2                                     # 0 in the middle of a strand, 1 in the groove
            q = r * e * (1 - .20 * g ** 3)
            row.append((p[0] + d[0] * math.sin(a) * q, y - math.cos(a) * q * press, p[1] + d[1] * math.sin(a) * q))
            c, v = strands[math.floor(f) % len(strands)]
            col.append(mul(mix(mix(c, CREAM, .10 * (1 - g)), LINE, .72 * g ** 4), v))
        P.append(row), C.append(col)
    with m.part(name):
        grid(m, P, lambda i, j, q: C[i][j], 70)


DESIGNS = ("volutes", "acanthus", "cord", "crook", "husks")


@model("rfStrutCarved", "Geschnitzte Strebe", "Carved strut", "town", [.45, .75, .12], variants=10, tris=(200, 2600))
def rf_strut_carved(m, v):
    """A strut carved all over, its edge follows the carving. Even: leans to the left at the top, odd: to the right.
    0/1 two big golden volutes, 2/3 acanthus with golden berries, 4/5 twisted cord, 6/7 crook that ends in leaves, 8/9 husks."""
    carve(m, .05, .95)
    W, H, s, kind = .45, .75, (-1, 1)[v % 2], DESIGNS[v // 2]
    reach = dict(volutes=.146, acanthus=.134, cord=.131, crook=.152, husks=.144)[kind]
    bend = dict(volutes=.6, acanthus=1, cord=.15, crook=.8, husks=.35)[kind]
    at = lambda t: (-s * reach * (bend * math.cos(t * math.pi) + (1 - bend) * (1 - 2 * t)), -.02 + .79 * t)
    path = [at(i / 16) for i in range(17)]
    half = dict(volutes=lambda t: .060 + .040 * (bump(t, .235, .20) + bump(t, .765, .20)) + .020 * (bump(t, 0, .10) + bump(t, 1, .10)),
                acanthus=lambda t: .082 + .012 * math.cos(t * TAU * 2.5),
                cord=lambda t: .078 + .016 * (bump(t, 0, .16) + bump(t, 1, .16)),
                crook=lambda t: .056 + .046 * bump(t, .74, .24) + .040 * bump(t, .18, .30) + .018 * bump(t, 1, .09),
                husks=lambda t: .074 + .012 * abs(math.sin(t * math.pi * 4)))[kind]
    start = len(m.faces)
    red = mul(RED, .98)
    y = board(m, path, half, .12, "board", .0085, .0118, red, mix(red, LINE, .52), face=.0027)      # its sunk ground stays in front of plaster that lies 18 mm deep
    high = .0145
    side = ways([at(i / 100) for i in range(101)])

    def spot(t, q):
        x, z = at(t)
        n = side[max(0, min(100, round(t * 100)))]
        return x + n[0] * q, z + n[1] * q

    def way(t):
        a, b = at(t - .01), at(t + .01)
        return math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))

    gold, green = mix(GOLD, CREAM, .06), mix(GREEN, CREAM, .05)
    if kind == "volutes":
        for t, q, up in ((.235, 1, 1), (.765, -1, -1)):
            c, d, r = spot(t, 0), way(t), .072
            a0 = d - 90 * q                                                # the ribbon comes from the middle of the strut along one edge
            b0 = (c[0] + math.cos(math.radians(a0)) * r, c[1] + math.sin(math.radians(a0)) * r)
            tail = curve(at(.5), spot(.5 - .07 * up, -.020 * q), (b0[0] + math.cos(math.radians(d)) * .075 * up, b0[1] + math.sin(math.radians(d)) * .075 * up), b0, 6)[:-1]
            volute(m, c, r, a0, -1, 1.7, .046, y, high, gold, 40, True, tail, f"volute{t}", .22)
            leaf(m, spot(.5 - .30 * up * .32, .026 * q), d + (90 - 90 * up) + 180 - 20 * q * up, .105, .050, y, high * .85, green, 30 * q, 5, name=f"filler{t}")
        for t, e in ((.045, 1), (.955, -1)):
            for q in (-1, 1):
                leaf(m, spot(t, q * .006), way(.5) + (90 - 90 * e) + 180 + q * 62 * e, .090, .050, y, high * .85, green, q * 20, 4, name=f"foot{t}{q}")
        knob(m, at(.5), .017, y, high * 1.1, ROSE, 10, "heart")
    elif kind == "acanthus":
        for i, (t, q) in enumerate(((-.02, 1), (.16, -1), (.34, 1), (.52, -1), (.70, 1), (.86, -1))):
            leaf(m, spot(t, -q * .030), way(t + .05) + q * 20, .235, .088, y, high, mix(green, GOLD, .10 * (i % 2)), -q * 46, 8, 2, f"leaf{i}")
            leaf(m, spot(t + .10, -q * .050), way(t + .05) - q * 34, .085, .040, y + .001, high * .8, mix(green, LINE, .12), q * 46, 4, name=f"small{i}")
        for i, (t, q) in enumerate(((.13, 1), (.31, -1), (.49, 1), (.67, -1), (.85, 1))):
            knob(m, spot(t, q * .047), .0175, y, high * 1.05, gold, 10, f"berry{i}")
    elif kind == "cord":
        twisted(m, at, .115, .885, .060, y + .002, "cord", 2.6, way=-1, press=.42)
        for e, a, b in (("a", .03, .10), ("b", .90, .97)):
            for k, c in enumerate((gold, green)):
                t = a + (b - a) * (k + .5) / 2 if e == "b" else b - (b - a) * (k + .5) / 2
                n_ = ways([at(t - .01), at(t), at(t + .01)])[1]
                p = at(t)
                ribbon(m, [(p[0] - n_[0] * .066, p[1] - n_[1] * .066), p, (p[0] + n_[0] * .066, p[1] + n_[1] * .066)], lambda q: .0115, ROUND, lambda q, a_, j, c=c: mix(c, CREAM, .1) if 0 < j < 4 else mix(c, LINE, .5), y, high, 70, f"ring{e}{k}")
    elif kind == "crook":
        c, r = spot(.74, 0), .079
        d = way(.74)
        a0 = d + 90 * s
        b0 = (c[0] + math.cos(math.radians(a0)) * r, c[1] + math.sin(math.radians(a0)) * r)
        tail = curve(spot(.06, -.012 * s), spot(.24, -.040 * s), (b0[0] - math.cos(math.radians(d)) * .17, b0[1] - math.sin(math.radians(d)) * .17), b0, 10)[:-1]
        volute(m, c, r, a0, -s, 1.75, .050, y, high, gold, 42, True, tail, "crook", .20)
        for i, (t, q, turn, long) in enumerate(((.00, -1, 20, .17), (.10, 1, 24, .17), (.24, -1, 24, .15), (.34, 1, 24, .14))):
            leaf(m, spot(t, q * s * .006), way(t) + q * s * turn, long, .066, y, high * .9, green if i % 2 else mix(green, GOLD, .18), -q * s * 30, 6, name=f"leaf{i}")
        leaf(m, spot(.93, .0), way(.9) + 40 * s, .07, .036, y, high * .8, green, 20 * s, 4, name="topA")
        leaf(m, spot(.93, .0), way(.9) - 40 * s, .07, .036, y, high * .8, green, -20 * s, 4, name="topB")
    else:
        for i in range(5):                                                 # husks, each grows out of the one below
            t = .015 + .195 * i
            d = way(t + .08)
            c = (gold, mix(ROSE, GOLD, .25), green)[i % 3]
            for q in (1, -1, 0):
                leaf(m, spot(t, 0), d + q * 27, .172 if q else .185, .060 if q else .052, y - (.001 if q == 0 else 0), high * (.85 if q else 1.05), mix(c, CREAM, .05 if q else .12), -q * 34, 6, name=f"husk{i}{q}")
            knob(m, spot(t + .012, 0), .015, y - .002, high, mix(gold, LINE, .1), 8, f"bead{i}")
    flatten(m, start, y, .12)
    clip(m, start, inside(W, H), ("board",))


def sun(m, c, r, y0, high, colour, rays=12, name="sun"):
    """A round boss with shallow rays and a raised middle, as on the crosses of the market."""
    n, k = rays * 2, m.rng.random()
    P = []
    for a, b, lob in ((1.0, -.15, 0), (1.0, .40, 0), (.94, .62, 0), (.88, .40, 0), (.82, .80, 1.1), (.44, .95, 1.1), (.36, .45, 0), (.30, 1.05, 0), (.12, 1.28, 0)):
        P.append([(c[0] + math.cos(TAU * (i + k) / n) * r * a, y0 - high * (b - lob * .5 * (i % 2)), c[1] + math.sin(TAU * (i + k) / n) * r * a) for i in range(n + 1)])
    lit, low = mix(colour, CREAM, .14), mix(colour, LINE, .55)
    with m.part(name):
        grid(m, [list(q) for q in zip(*P)], lambda j, i, q: low if i in (0, 3, 6) else mix(colour, low, .55) if i in (4, 5) and j % 2 else colour if i == 1 else lit, 42)
        t = [V(p) for p in P[-1][:-1]]
        sk = Skin(m)
        tip = V((c[0], y0 - high * 1.3, c[1]))
        for i in range(0, n, 2):
            q = [t[i], t[(i + 1) % n], t[(i + 2) % n], tip]
            put(m, q, [sk.uv(.05 + (p.x - c[0]), .05 + (p.z - c[1])) for p in q], [lit] * 4, 60)


@model("rfStrutX", "Geschweiftes Kreuz mit Blüte", "Carved cross with a blossom", "town", [.9, .75, .12], variants=5, tris=(300, 3700))
def rf_strut_x(m, v):
    """Curved St Andrew's cross, its arms grow wider outwards and leave round fields. 0: acanthus along both edges around a
    golden boss, 1: red arms with pairs of volutes and a rose, 2: laurel, 3: plain red arms with a golden boss. 4: two plain timbers halved into each other, for a tint."""
    carve(m, .05, .95)
    W, H = .9, .75
    start = len(m.faces)
    if v == 4:
        m.reach = .05
        for i, q in enumerate((-1, 1)):
            path = curve((-q * .47, -.03), (-q * .15, .245), (q * .15, .495), (q * .47, .78), 9)
            st = Stick(m, path, .17, .12, (.84, .78)[i], f"arm{i}", .004, crack=(.15, .45, m.vary(.2), .0026, .0044), even=False, face=FACE + .0030 * (1 - i))
            st.check(.2, m.vary(.04), .18, .002, 1)
            st.peg(st.length / 2, m.vary(.012))
        clip(m, start, inside(W, H), ("arm",))
        return
    edge = mul(RED, .98)
    y, n, high = None, 12, .0150
    gold, green = mix(GOLD, CREAM, .05), mix(GREEN, CREAM, .05)
    for a, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        flip = sx * sz
        path = curve((sx * .055, H / 2 + sz * .046), (sx * .17, H / 2 + sz * .140), (sx * .29, H / 2 + sz * .245), (sx * .475, H / 2 + sz * .405), n)
        width = (lambda t: .060 + .085 * t ** 1.6, lambda t: .058 + .094 * bump(t, .82, .60), lambda t: .064 + .052 * t ** 1.7, lambda t: .062 + .062 * t ** 1.5)[v]
        y = board(m, curve((sx * .055, H / 2 + sz * .046), (sx * .17, H / 2 + sz * .140), (sx * .29, H / 2 + sz * .245), (sx * .475, H / 2 + sz * .405), 7), width, .12, f"arm{a}", .0085, .0120, edge, mix(edge, LINE, (.50, .50, .50, .12)[v]), face=.0030)
        side = ways(path)

        def lane(t, w):
            i = max(0, min(n - 1, int(t)))
            f = t - i
            p, q = path[i], path[i + 1]
            d = side[i]
            return p[0] + (q[0] - p[0]) * f + d[0] * w, p[1] + (q[1] - p[1]) * f + d[1] * w

        d = lambda t: math.degrees(math.atan2(path[t + 1][1] - path[t - 1][1], path[t + 1][0] - path[t - 1][0]))
        if v == 0:
            for w in (1, -1):                                               # a long leaf along each edge that curls in at its end, a shorter one behind it
                out = [lane(i, w * (.026 + .0066 * i)) for i in range(1, 10)]
                e, g = out[-1], out[-2]
                dir_ = math.degrees(math.atan2(e[1] - g[1], e[0] - g[0]))
                c = (e[0] + math.cos(math.radians(dir_ - 90 * w)) * .034, e[1] + math.sin(math.radians(dir_ - 90 * w)) * .034)
                volute(m, c, .034, dir_ + 90 * w, -w, .95, .058, y, high, mix(green, GOLD, .06 * (a % 2)), 16, False, out[:-1], f"edge{a}{w}", .42)
                leaf(m, lane(5, w * .050), d(6) + w * 16, .125, .056, y + .001, high * .85, mix(green, LINE, .08), w * 34, 5, name=f"back{a}{w}")
                leaf(m, lane(2.2, w * .020), d(3) + w * 44, .070, .034, y + .001, high * .8, mix(green, CREAM, .1), w * 30, 4, name=f"root{a}{w}")
            leaf(m, lane(3, 0), d(4), .215, .046, y, high * .95, mix(ROSE, GOLD, .25), 0, 6, name=f"tongue{a}")
            for i, r in ((9.3, .0200), (10.9, .0150)):
                knob(m, lane(i, 0), r, y, high, gold, 8, f"bead{a}{i}", ((1, 0), (.75, .8)))
        elif v == 1:
            for w in (1, -1):
                c, r = lane(8.4, w * .057), .052
                e = d(8)
                a0 = e - 90 * w
                b0 = (c[0] + math.cos(math.radians(a0)) * r, c[1] + math.sin(math.radians(a0)) * r)
                tail = curve(lane(1, w * .004), lane(3.5, w * .004), lane(6, w * .002), b0, 6)[:-1]
                volute(m, c, r, a0, w, 1.35, .036, y, high, gold, 26, True, tail, f"roll{a}{w}", .24)
                leaf(m, lane(4, w * .018), d(5) + w * 30, .115, .050, y + .001, high * .85, green, w * 26, 4, name=f"leaf{a}{w}")
            leaf(m, lane(9.3, 0), d(10), .115, .050, y, high, green, 0, 5, name=f"end{a}")
        elif v == 2:
            ribbon(m, [lane(t, 0) for t in range(1, n + 1)], lambda t: .0070, STEM, lambda t, q_, j: mix(GOLD, CREAM, .1) if j in (1, 2) else mix(GOLD, LINE, .45), y, high * .7, 75, f"rib{a}")
            for t, long, wide in ((2, .090, .044), (4, .105, .052), (6, .122, .058), (8, .140, .066)):
                for w in (1, -1):
                    leaf(m, lane(t + .4 * (w > 0), w * .003), d(t) + w * (43 + m.vary(5)), long * m.rng.uniform(.92, 1.06), wide, y, high * .86, mix(GREEN, CREAM, .06) if t % 4 else mix(GREEN, GOLD, .16), -w * 34, 4, name=f"leaf{a}{t}{w}")
        else:
            for w in (1, -1):                                               # only two fine beads along the edges
                ribbon(m, [lane(i, w * (width(i / n) - .030)) for i in range(2, n + 1)], lambda t: .0042, STEM, lambda t, q_, j: mul(edge, 1.15) if j in (1, 2) else mix(edge, LINE, .4), y, high * .62, 60, f"bead{a}{w}")
    r = (.118, .104, .108, .112)[v]
    with m.part("disc"):
        disc = [[(math.cos(-TAU * i / 20) * r * k, yy, H / 2 + math.sin(-TAU * i / 20) * r * k) for i in range(21)] for k, yy in ((1.0, .0), (1.0, y - .002), (.95, y - .005), (.2, y - .005))]
        sk = Skin(m)
        for ra, rb, t in zip(disc, disc[1:], (mix(edge, LINE, .4), mix(edge, LINE, .2), mix(RED, LINE, .55))):
            for i in range(20):
                put(m, [ra[i + 1], ra[i], rb[i], rb[i + 1]], [sk.uv(i * .035 + .035, 0), sk.uv(i * .035, 0), sk.uv(i * .035, .035), sk.uv(i * .035 + .035, .035)], [t] * 4, 40)
    if v in (0, 3):
        sun(m, (0, H / 2), r * .92, y - .004, .0125, gold, (11, 9)[v == 3])
    else:
        blossom(m, (0, H / 2), r * .95, y - .004, .0120, (GOLD, mix(ROSE, CREAM, .1))[v == 1], (ROSE, GOLD)[v == 1], 8)
    flatten(m, start, y, .12)
    clip(m, start, inside(W, H), ("arm",))


@model("rfStrutV", "Strebenpaar", "Pair of struts", "town", ([[.9, .75, .12]] * 4 + [[.47, .75, .12]]) * 2, variants=10, tris=(60, 1700))
def rf_strut_v(m, v):
    """Short struts under a window. 0: V, 1: turned over, 2: one that leans to the left at the top, 3: to the right, 4: two upright studs. 5-9 the same, hewn."""
    hewn, v = v > 4, v % 5
    carve(m, .05, .7)
    W, H = .9, .75
    start = len(m.faces)
    if v < 2:
        lines = [((s * .415, -.04), (s * .115, .79), s) if v else ((s * .115, -.04), (s * .415, .79), s) for s in (-1, 1)]
    elif v < 4:
        q = (-1, 1)[v - 2]
        lines = [((-q * .37, -.04), (q * .37, .79), q)]
    else:
        lines = [((s * .165 + m.vary(.01), -.04), (s * .165 + m.vary(.01), .79), 0) for s in (-1, 1)]
    for i, (a, b, s) in enumerate(lines):
        path = curve(a, (a[0] + (b[0] - a[0]) * .30 + s * .010, .25), (a[0] + (b[0] - a[0]) * .68 + s * .012, .5), b, 8)
        st = Stick(m, path, (.178, .178, .205, .205, .145)[v], .12, m.rng.uniform(.77, .85), f"strut{i}", .004, crack=(.2, .7, m.vary(.2), .0026, .0044), even=False, face=FACE + .0004 * (i + 1))
        st.check(.3, m.vary(.045), .2, .002, 1)
        st.peg(st.length * (.90 if v == 0 else .10), m.vary(.015))
        if hewn:
            st.adze(3, .095, 1.0, skip=.06)
    clip(m, start, inside(W, H), ("strut", "brace"))


@model("rfStrutLong", "Fußstrebe, geschweift", "Curved foot brace", "town", [.9, 2.4, .14], axis="y", variants=4, tris=(100, 1900))
def rf_strut_long(m, v):
    """One long broad brace from the sill to the post, bent only a little. 0 leans to the left at the top, 1 to the right. 2, 3 the same, hewn."""
    hewn, v = v > 1, v % 2
    carve(m, .05, .7)
    W, H, s = .9, 2.4, (-1, 1)[v]
    start = len(m.faces)
    path = curve((-s * .345, -.06), (-s * .20, .75), (s * .08, 1.58), (s * .40, 2.47), 13)
    st = Stick(m, path, .228, .14, .80, "brace", .0055, crack=(.18, .70, .08 * s, .005, .0052), even=False)
    st.peg(.17, .01)
    st.peg(.20, -.05)
    st.peg(st.length - .20, .012)
    if hewn:
        st.adze(4, .10, 1.0, skip=.08)
    for i in range(3):
        st.check(m.rng.uniform(.3, 2.1), m.vary(.08), m.rng.uniform(.12, .3), .0024, m.vary(1.5))
    clip(m, start, inside(W, H), ("strut", "brace"))


@model("rfMann", "Wilder Mann", "Wild man figure", "town", [.9, 2.4, .14], axis="y", variants=4, tris=(200, 4200))
def rf_mann(m, v):
    """The figure of struts that holds a wall. 0: plain, for a tint. 1: dark carved post, gold bands, tulips as head braces.
    2: the same with golden volutes as head braces. 3: plain, straight legs and short arms, for a tint."""
    carve(m, .05, .8)
    W, H, rich = .9, 2.4, v in (1, 2)
    red = (lambda l, s: mul(RED, .95)) if rich else None
    with_ = dict(colour=red, even=False)
    f = -.07
    start = len(m.faces)
    for s in (-1, 1):                                                       # legs
        path = curve((s * .355, -.05), (s * .31, .55), (s * .21, 1.0), (s * .02, 1.58), 10) if v != 3 else curve((s * .355, -.05), (s * .26, .42), (s * .15, .90), (s * .02, 1.46), 8)
        st = Stick(m, path, .200, .14, .80, f"leg{s}", .0045, crack=(.15, .6, .1 * s, .004, .0050), face=FACE + .0012, **with_)
        st.peg(.16, .01 * s)
        st.peg(st.length - .22, -.01)
        st.check(.7, .05 * s, .25, .0022, 1)
    clip(m, start, inside(W, H), ("leg",))
    if not rich:
        for s in (-1, 1):                                                   # arms, cut with a nose below
            n0 = len(m.faces)
            path = curve((s * .02, 1.66), (s * .16, 1.84), (s * .25, 2.05), (s * .385, 2.46), 13) if v == 0 else curve((s * .02, 1.84), (s * .14, 1.98), (s * .25, 2.14), (s * .44, 2.48), 13)
            nose = lambda t: 1 + .30 * bump(t, .46, .34) - .06 * math.sin(t * math.pi)
            st = Stick(m, path, .178, .14, .82, f"arm{s}", .003, face=FACE + .0012, width=nose, even=False)
            st.peg(st.length - .17, .0)
            st.check(.45, .03, .16, .002, 2)
            clip(m, n0, inside(W, H), (f"arm{s}",))
    # both sides end at the post
    half, rest = .5 * .2 - EDGE, m.faces
    m.faces = [q for q in rest if max(abs(p.x) for p in q.points) > half]
    right = [q for q in m.faces if sum(p.x for p in q.points) > 0]
    left = [q for q in m.faces if sum(p.x for p in q.points) <= 0]
    m.faces = right
    clip(m, 0, [((half - .001, 0, 0), (1, 0, 0))], ("leg", "arm"))
    done, m.faces = m.faces, left
    clip(m, 0, [((-half + .001, 0, 0), (-1, 0, 0))], ("leg", "arm"))
    m.faces += done
    if not rich:
        st = Stick(m, straight(m, H, True, 12), .2, .14, .81, "post", .004, crack=(.2, .7, -.08, .0045, .0052))
        for l, q in ((.09, .02), (.10, -.035), (1.43, .02), (1.50, -.03), (1.86, .0), (H - .08, .03)):
            st.peg(l, q)
        st.check(.5, .05, .3)
        st.check(1.9, -.05, .22)
        return
    plan_post(m, H)
    for s in (-1, 1):                                                       # carving instead of arms
        n0 = len(m.faces)
        if v == 1:
            tulip(m, s, curve((s * .05, 1.76), (s * .15, 1.89), (s * .20, 2.05), (s * .335, 2.235), 8), .14, f"{s}")
        else:
            scroll(m, s, (s * .05, 1.74), (s * .275, 2.165), .096, .14, f"{s}")
        clip(m, n0, inside(W, H) + [((s * .0885, 0, 0), (s, 0, 0))], ("stalk",))


def tulip(m, s, path, d, name):
    """A carved flower on a stalk, as a head brace. s: the side it leans to."""
    edge = mix(RED, DARK, .35)
    y = board(m, path, lambda t: .066 + .026 * math.sin(t * math.pi) + .012 * t, d, f"stalk{name}", .0085, .0125, edge, mix(edge, LINE, .5), face=.005)
    n = len(path) - 1
    for t, q, long in ((0, 1, .165), (0, -1, .165), (.36, 1, .175), (.36, -1, .175)):
        k = max(0, round(t * n))
        a, b = path[max(0, k - 1)], path[k + 1]
        turn = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        leaf(m, path[k], turn + q * 24, long * 1.12, .078, y, .0155, mix(GREEN, CREAM, .05), -q * 50, 5, name=f"tl{name}{t}{q}")
    cup = path[-1]
    base = 90 - s * 32
    for q, turn, long in ((0, 0, .17), (1, 30, .165), (-1, -30, .165)):
        start_ = (cup[0] - math.cos(math.radians(base)) * .012, cup[1] - math.sin(math.radians(base)) * .012)
        d_, p, path_ = base + turn, start_, [start_]
        for i in range(6):                                                  # the red wood around the petals, standing a little before the plaster
            a = math.radians(d_ - q * 30 * (i + .5) / 6)
            p = (p[0] + math.cos(a) * (long + .024) / 6, p[1] + math.sin(a) * (long + .024) / 6)
            path_.append(p)
        ribbon(m, path_, lambda t: .053 * math.sin(min(1, t * .84 + .14) * math.pi) ** .6, [(-1, -2.4), (-1, 1), (1, 1), (1, -2.4)], lambda t, q_, j: mix(edge, LINE, .45), y - .0002 * abs(q), .004, 30, f"ground{name}{q}")
        leaf(m, cup, base + turn, long, .078, y - .0045 - .001 * abs(q), .0105, mix(ROSE, CREAM, .06), -q * 30, 7, name=f"cup{name}{q}")


def scroll(m, s, a, c, r, d, name):
    """A big golden volute on a red bracket, as a head brace: from a up to the round middle c."""
    lean = math.degrees(math.atan2(c[1] - a[1], c[0] - a[0]))
    edge = mul(RED, .98)
    far = (c[0] + math.cos(math.radians(lean)) * r * .1, c[1] + math.sin(math.radians(lean)) * r * .1)
    path = curve(a, (a[0] + (c[0] - a[0]) * .30 + s * .035, a[1] + (c[1] - a[1]) * .30), (a[0] + (c[0] - a[0]) * .66 + s * .02, a[1] + (c[1] - a[1]) * .66), far, 9)
    y = board(m, path, lambda t: .060 + .020 * bump(t, 0, .3) + (r - .030) * bump(t, 1, .45), d, f"stalk{name}", .0085, .0125, edge, mix(edge, LINE, .5), face=.005)
    with m.part(f"stalkdisc{name}"):                                        # the round end of the bracket
        rows = [[(c[0] + math.cos(TAU * i / 26) * r * k * 1.22, yy, c[1] + math.sin(TAU * i / 26) * r * k * 1.22) for i in range(27)] for k, yy in ((1.0, d / 2), (1.0, y - .006), (.965, y - .0125), (.91, y - .0125), (.87, y - .0008), (.1, y - .0008))]
        grid(m, [list(q) for q in zip(*rows)], lambda j, i, q: mix(edge, LINE, .3) if q == 0 else mix(edge, LINE, .5) if q >= 4 else edge, 42)
    a0 = lean + 90 * s
    b0 = (c[0] + math.cos(math.radians(a0)) * r * .92, c[1] + math.sin(math.radians(a0)) * r * .92)
    way = (math.cos(math.radians(a0 - 90 * s)), math.sin(math.radians(a0 - 90 * s)))
    tail = curve((a[0] + s * .012, a[1] + .03), (a[0] + s * .02 + way[0] * .10, a[1] + way[1] * .14), (b0[0] - way[0] * .12, b0[1] - way[1] * .12), b0, 7)[:-1]
    volute(m, c, r * .92, a0, -s, 1.7, .050, y - .001, .0155, mix(GOLD, CREAM, .06), 44, True, tail, f"roll{name}", .14)
    for q, long in ((1, .15), (-1, .13)):
        leaf(m, (a[0] + s * .03, a[1] + .055), lean + q * 24, long * 1.15, .068, y, .014, mix(GREEN, CREAM, .05), -q * 40, 5, name=f"rl{name}{q}")


@model("rfKnee", "Kopfband, geschnitzt", "Carved head brace", "town", [.36, .48, .12], axis="y", variants=4, tris=(200, 1500))
def rf_knee(m, v):
    """A short carved brace in the upper corner of a field. 0/1 a tulip that leans to the left or right, 2/3 a golden volute."""
    carve(m, .05, .95)
    W, H, s = .36, .48, (-1, 1)[v % 2]
    n0 = len(m.faces)
    if v < 2:
        tulip(m, s, curve((-s * .165, -.02), (-s * .10, .08), (-s * .05, .17), (s * .045, .300), 8), .12, "")
    else:
        scroll(m, s, (-s * .165, .01), (s * .055, .350), .100, .12, "")
    clip(m, n0, inside(W, H), ("stalk",))


@model("rfPostCarved", "Ständer mit Ranke", "Post with a carved vine", "town", [.24, 2.4, .16], axis="y", variants=3, tris=(400, 3200))
def rf_post_carved(m, v):
    """The broad red post between two windows with a golden vine; its foot is dark with golden and green bands, 0.72 m high.
    0: vine with blue berries, 1: runs the other way, with rosebuds, 2: a golden cord with a volute at the top."""
    carve(m, .05, .95)
    W, H, d, low, s = .24, 2.4, .16, .72, (1, -1, 1)[v]
    edge, gold, green = mul(RED, .98), mix(GOLD, CREAM, .06), mix(GREEN, CREAM, .05)
    path = [(0, low + (H - low) * i / 8) for i in range(9)]
    y = board(m, path, lambda t: W / 2, d, "post", .0105, .0125, edge, mix(edge, LINE, .30), face=.004)
    high = .0150
    z0, z1 = low + .09, H - .30
    if v < 2:
        vine = lambda t: (s * .050 * math.sin(t * TAU * 2.25) * min(1, .35 + t * 3), z0 + (z1 - z0) * t)
        c, r = (s * .012, z1 + .075), .062
        pts = [vine(i / 44) for i in range(44)]
        e = vine(.99)
        tail = pts + curve(e, (e[0] + s * .01, e[1] + .03), (c[0] + s * r, c[1] - .05), (c[0] + s * r, c[1]), 4)[1:-1]
        volute(m, c, r, 0 if s > 0 else 180, s, 1.6, .040, y, high, gold, 36, True, tail, "vine", .22)
        for i in range(5):
            t = (i + .5) / 4.5
            if t > 1:
                continue
            x, z = vine(t)
            q = s * (-1) ** i                                                # on the hollow side of every bend
            if i % 2 == 0:
                oval(m, (-q * .050, z + .022), .030, .050, y, high * 1.05, (mul(BLUE, .92), ROSE)[v], f"berry{i}")
                leaf(m, (x - q * .018, z - .070), 90 + q * 84, .105, .054, y, high * .9, green, -q * 62, 5, name=f"leaf{i}")
            else:
                leaf(m, (x - q * .018, z - .062), 90 + q * 74, .150, .074, y, high * .9, green, -q * 78, 6, name=f"leaf{i}")
                leaf(m, (x - q * .020, z + .050), 90 + q * 88, .078, .044, y, high * .85, mix(green, GOLD, .15), -q * 50, 5, name=f"small{i}")
            leaf(m, (x + q * .010, z - .005), 90 - q * 34, .088, .046, y, high * .8, mix(green, GOLD, .10), q * 40, 5, name=f"side{i}")
        for q in (-1, 1):
            leaf(m, (0, z0 - .01), 90 + q * 46, .10, .046, y, high * .9, (mix(ROSE, CREAM, .05), green)[q > 0], -q * 46, 5, name=f"root{q}")
    else:
        twisted(m, lambda t: (0, z0 + (z1 - .02 - z0) * t), 0, 1, .060, y + .001, "cord", 4.2, ((GOLD, 1), (RED, .8), (GOLD, .92), (GREEN, .95)), 74, -1, .36)
        volute(m, (0, z1 + .085), .076, 250, 1, 1.7, .046, y, high, gold, 42, True, None, "top", .15)
        for q in (-1, 1):
            leaf(m, (q * .006, z0 - .03), 90 + q * 58, .095, .046, y, high * .9, green, -q * 50, 5, name=f"root{q}")
    f = -d / 2 + .004
    banded(m, [(DARK, 0, .20), (GOLD, .20, .232, .009), (GREEN, .232, .335, .006), (GOLD, .335, .367, .009), (DARK, .367, low - .032), (GOLD, low - .032, low, .009)], W / 2 - .008, f, "foot")
    for z2, z3, k in ((.395, low - .055, "a"), (.03, .175, "b")):
        reeds(m, (-.066, -.022, .022, .066), z2, z3, .0165, f + .0008, .0060, DARK, "reed" + k)


def oval(m, c, a, b, y0, high, colour, name):
    """An egg shaped boss in a thin setting."""
    n = 14
    P = [[(c[0] + math.cos(TAU * i / n) * a * k, y0 - high * h, c[1] + math.sin(TAU * i / n) * b * k) for i in range(n + 1)] for k, h in ((1, 0), (.96, .42), (.80, .42), (.72, .66), (.40, .97))]
    lit = mix(colour, CREAM, .18)
    with m.part(name):
        grid(m, [list(q) for q in zip(*P)], lambda j, i, q: mix(GOLD, LINE, .4) if q == 0 else GOLD if q == 1 else mix(colour, LINE, .3) if i == 2 else colour if i == 3 else lit, 60)
        t, sk = [V(p) for p in P[-1][:-1]], Skin(m)
        tip = V((c[0], y0 - high * 1.02, c[1]))
        for i in range(0, n, 2):
            q = [t[i], t[i + 1], t[(i + 2) % n], tip]
            put(m, q, [sk.uv(.05 + p.x - c[0], .06 + (p.z - c[1]) * .5) for p in q], [lit] * 4, 75)


def banded(m, spec, a, f, name):
    """A square post of half width a in bands: (colour, from, to, how far they swell)."""
    r, N = .005, Noise(m)
    for no, (c, z0, z1, *out) in enumerate(spec):
        k = (5 if z1 - z0 > .06 else 4) if out else 1
        rows = [(z0 + (z1 - z0) * (.5 - .5 * math.cos(i / k * math.pi) if out else i / k), (out[0] if out else 0) * math.sin(i / k * math.pi) ** (.6 if z1 - z0 > .06 else 1)) for i in range(k + 1)]
        P = [[(b + .005, .07, z), (b + .005, y + .014, z), (b, y + .009, z), (b, y + r, z), (b - r, y, z), (a * .33, y, z), (-a * .33, y, z), (-b + r, y, z), (-b, y + r, z), (-b, y + .009, z), (-b - .005, y + .014, z), (-b - .005, .07, z)] for z, b, y in ((z, a + o * .8, f - o) for z, o in rows)]
        with m.part(f"{name}{no}"):
            grid(m, P, lambda i, j, q: mul(mix(c, LINE, .35), .8) if q < 2 or q > 8 else mul(mix(c, LINE, .30 if out and i in (0, k) else 0), 1 + .08 * N(rows[i][0] * 5, j * .7) + (.08 if q in (3, 7) else 0)), 45)


def plan_post(m, H):
    """The dark flat post of the figure, with golden and green bands."""
    face = -.07 + .010
    banded(m, [(DARK, 0, .42), (GOLD, .42, .455, .008), (GREEN, .455, .575, .006), (GOLD, .575, .61, .008), (DARK, .61, .98), (ROSE, .98, 1.02, .008), (DARK, 1.02, 1.62),
               (GOLD, 1.62, 1.655, .008), (GREEN, 1.655, 1.755, .007), (GOLD, 1.755, 1.79, .008), (RED, 1.79, H)], .102, face, "post")
    y = face
    for z0, z1, n in ((1.045, 1.595, "a"), (.635, .955, "b"), (.03, .395, "c")):
        reeds(m, (-.046, 0, .046), z0, z1, .0165, y + .0008, .0070, DARK, "reed" + n)
    rose = (0, 2.00)
    blossom(m, rose, .078, y + .001, .0090, GOLD, ROSE, 7, "rose")


# ---- mouldings ---------------------------------------------------------------------------------------------

def profile(rope=False):
    """Section of the jetty cornice: (how far out, height, colour of the way to the next point). From the back of the
    underside over the front to the back of the top. As a joiner planes it: fillet, ovolo, fillet, a wide hollow,
    fillet, round bar, fillet, a big swan's neck, fillet and lip, every step 3 to 8 mm deep with crisp edges."""
    o = [(0, 0, "red"), (.098, 0, "red"), (.103, .004, "red"), (.103, .020, "red")]
    if rope:
        o += [(.094, .022, "dark"), (.094, .066, "dark"), (.140, .068, "gold")]
    else:
        o += [(.110, .022, "gold")]
        for i in range(1, 6):                                                                   # lower ovolo
            a = i / 5 * math.pi / 2
            o.append((.110 + .036 * math.sin(a) ** 1.0, .022 + .046 * (1 - math.cos(a)), "gold"))
        o[-1] = (.146, .066, "step")
    o += [(.152, .068, "gold"), (.152, .082, "gold"), (.146, .084, "cove")]
    for i in range(1, 7):                                                                       # the wide hollow
        a = i / 6 * math.pi / 2
        o.append((.146 + .058 * (1 - math.cos(a)), .084 + .058 * math.sin(a) ** .9, "cove"))
    o[-1] = (.206, .144, "step")
    o += [(.214, .146, "red"), (.214, .152, "red"), (.206, .154, "green")]
    for i in range(1, 7):                                                                       # round green bar
        a = -1.4 + i / 7 * 2.8
        o.append((.204 + .037 * (math.cos(a) - math.cos(1.4)) / (1 - math.cos(1.4)), .183 + .0285 * math.sin(a) / math.sin(1.4), "green"))
    o += [(.206, .213, "step"), (.222, .215, "red"), (.222, .224, "step"), (.234, .226, "gold"), (.234, .236, "gold"), (.240, .238, "gold")]
    for d, z in ((.268, .2385), (.272, .242), (.275, .256), (.281, .270), (.289, .284), (.298, .297), (.308, .306), (.318, .311)):      # a broad sloping face with a slight swan's neck, as on the market
        o.append((d, z, "gold"))
    o += [(.322, .312, "gold"), (.322, .326, "step"), (.335, .328, "rose"), (.340, .332, "rose"), (.340, .347, "rose"), (.335, .352, "top"), (.20, .360, "top"), (0, .360, "top")]
    return o


HUE = dict(red=RED, dark=mix(RED, LINE, .6), cove=mul(RED, .95), green=mul(GREEN, 1.12), gold=mul(mix(mix(GOLD, CREAM, .06), ROSE, .14), 1.38), rose=mul(ROSE, .9), top=mul(RED, .7), step=mix(RED, LINE, .45))


def rope(m, x0, x1, place, r, plain, pitch=.064, name="rope", over=1):
    """A twisted cord, half sunk into the moulding. place(x, out, up) gives the point."""
    n = round((x1 - x0) / pitch)
    p = (x1 - x0) / n
    angles = [math.radians(a) for a in (-112, -56, 0, 56, 112)]
    P = []
    for i in range(-3 * over, 3 * (n + over) + 1):
        q = r * (1 if i % 3 else .74)
        P.append([place(x0 + p * (i // 3 + (0, .30, .70)[i % 3]) + a * p * .30, q * math.cos(a) * 1.05, q * math.sin(a)) for a in angles])
    crest, low = (ONE, (.34, .34, .34)) if plain else (mix(GOLD, CREAM, .12), mix(RED, LINE, .45))
    k = [m.rng.uniform(.84, 1.02) for _ in P]
    with m.part(name):
        grid(m, P, lambda i, j, q: mul(crest if (i % 3) else low, k[i // 3] * (.86 if plain else 1) * (.80 if j in (0, 4) else 1)), 62)


def moulding(m, plain, corner=False, roped=False):
    carve(m, .07, .34)
    o, N = profile(roped), Noise(m)
    W = .34 if corner else 2.0
    D = .17

    def tone_at(l, j, q):
        """Colour on the face q, at the place l along the wall."""
        kind = o[q][2]
        v = 1 + .035 * N(l * 1.1, 3) + .02 * N(l * 2.9, j * .9)
        calm = 1 if corner else min(1, (W / 2 - abs(l)) / .12)
        v = 1 + (v - 1) * calm
        steep = (o[q + 1][0] - o[q][0]) / (math.hypot(o[q + 1][0] - o[q][0], o[q + 1][1] - o[q][1]) or 1)      # 1: looks down, dust and damp stay there
        if plain:
            return mul(ONE, .80 * v * dict(dark=.45, step=.62, cove=.96, top=.85).get(kind, 1))
        c = HUE[kind]
        if kind in ("gold", "green"):
            c = mix(c, CREAM, .03 + .09 * max(0, 1 - steep))                              # bleached where the sun reaches
            c = mul(c, 1 + .30 * max(0, min(steep, 1 - steep) * 2)) if steep > 0 else c      # light thrown back from the street
        return mul(c, v)

    def skin(ls, point, name):
        P = [[point(l, a + (w1[i] if .11 < a < .339 and 0 < z < .35 else 0), z + (w2[i] if .01 < z < .35 else 0)) for a, z, _ in o] for i, l in enumerate(ls)]
        with m.part(name):
            # faces of another colour do not share the light: edges between colours stay crisp through the colour itself
            grid(m, P, lambda i, j, q: tone_at(ls[i], j, q), 26, skin=Skin(m, "plaster", 46))

    rz, rr, ra = .044, .0215, .106
    if not corner:
        ls = [-1] + [-1 + 2 * (i + m.vary(.25)) / 6 if i != 3 else 0 for i in range(1, 6)] + [1]
        w1, w2 = [[0] + [m.vary(.0014) for _ in range(5)] + [0] for _ in range(2)]
        pt = lambda l, a, z: (l, D - a, z)
        skin(ls, pt, "mould")
        n0 = len(m.faces)
        if roped:
            rope(m, -1, 1, lambda x, out, up: (x, D - ra - out, rz + up), rr, plain)
            clip(m, n0, [((-1, 0, 0), (1, 0, 0)), ((1, 0, 0), (-1, 0, 0))])
        for s in (-1, 1):                                                                       # ends
            pts = [V((s, D - a, z)) for a, z, _ in o]
            sk = Skin(m, "paint", 50)
            lid = (lambda p: [sk.uv(q.y + .3, q.z * .55) for q in p])
            back = [V((s, D, z)) for _, z, _ in o]
            with m.part(f"end{s}"):
                for i in range(1, len(o) - 2):
                    q = [back[i], pts[i], pts[i + 1], back[i + 1]]
                    q = q if s < 0 else q[::-1]
                    t = (.5, .5, .5) if plain else mix(RED, LINE, .35)
                    put(m, q, lid(q), [t] * 4)
        edges_ = [j for j in range(1, len(o) - 1) if o[j][2] in ("gold", "rose") and o[j - 1][2] in ("step", "gold", "rose") and abs(o[j + 1][0] - o[j][0]) < .002]
        for i in range(8):                                                                      # the paint has gone at some edges, never as a spot on a face
            j = m.rng.choice(edges_)
            l = m.rng.uniform(-.92, .92)
            a0, b0 = V(pt(l, *o[j][:2])), V(pt(l, *o[j + 1][:2]))
            up = (b0 - a0).normalized()
            out = V((1, 0, 0)).cross(up)
            L_, H_ = m.rng.uniform(.012, .05), m.rng.uniform(.002, .0042)
            q = [a0 + out * .0019 + V((a * L_, 0, 0)) + up * b * H_ for a, b in ((-1, 0), (1, 0), (.4, .8), (-.45, 1))]
            sk = Skin(m, "wood")
            col = (.95,) * 3 if plain else mul(BARE, m.rng.uniform(.85, 1.2))
            with m.part(f"chip{i}"):
                put(m, q, [sk.uv(p.x + 2, .03 + p.z) for p in q], [col] * 4, 0, [out] * 4)
        return
    w1 = w2 = [0, 0, 0]
    P = [[(-.17, D - a, z) for a, z, _ in o], [(-.17 + a, D - a, z) for a, z, _ in o], [(-.17 + a, .17, z) for a, z, _ in o]]
    with m.part("mould"):
        grid(m, P, lambda i, j, q: tone_at(i * .17, j, q), 26, skin=Skin(m, "plaster", 46))
    if not roped:
        return
    n0 = len(m.faces)
    far = -.17 + ra
    rope(m, -.17, far + .03, lambda x, out, up: (x, D - ra - out, rz + up), rr, plain, name="ropeA")
    clip(m, n0, [((-.17, 0, 0), (1, 0, 0)), ((-.17, .17, 0), (-1, -1, 0))])
    n0 = len(m.faces)
    rope(m, -.17, far + .03, lambda y, out, up: (-.17 + ra + out, -y, rz + up), rr, plain, name="ropeB", over=1)
    clip(m, n0, [((0, .17, 0), (0, -1, 0)), ((-.17, .17, 0), (1, 1, 0))])
    q = (-.17 + ra + .012, D - ra - .012)                                                     # a drop covers the joint of the two cords
    with m.part("drop"):
        ring = [[(q[0] + math.cos(TAU * i / 8 - .39) * r, q[1] - math.sin(TAU * i / 8 - .39) * r, rz + z) for i in range(9)] for r, z in ((.004, -.034), (.019, -.020), (.022, .002), (.015, .020), (.004, .028))]
        g = ONE if plain else GOLD
        grid(m, ring, lambda i, j, k: mul(g, .8 if i in (0, 4) else 1), 80)


@model("rfMould", "Gesims, geschnitzt und bemalt", "Carved and painted cornice", "town", [2, .36, .34], variants=2, tris=(300, 1700))
def rf_mould(m, v):
    """0: planed mouldings. 1: the same with a twisted rope in place of the lowest one."""
    moulding(m, False, roped=v == 1)


@model("rfMouldPlain", "Gesims, einfarbig", "Plain cornice", "town", [2, .36, .34], tris=(300, 1700))
def rf_mould_plain(m, v):
    moulding(m, True)


@model("rfMouldCorner", "Gesims, Außenecke", "Cornice, outer corner", "town", [.34, .36, .34], variants=3, tris=(100, 900))
def rf_mould_corner(m, v):
    """The cornice comes along the front and turns to the back on the right. 0: painted like rfMould, 1: for a tint, 2: painted, with the rope."""
    moulding(m, v == 1, True, v == 2)


# ---- corner posts ------------------------------------------------------------------------------------------

def turned_post(m, plain):
    """Square post whose edge is a turned column, standing 15 mm out of both walls. Beams that run to the corner
    vanish behind it. Under the head the scrolls sit low enough to stay free below a cornice that covers 28 cm."""
    carve(m, .07, .95)
    H, A, B = 2.5, .152, .17
    N = Noise(m)
    W = lambda c, k=.8: (k, k, k) if plain else c
    red, gold, green, dark, rose = W(RED), W(GOLD, .86), W(GREEN), W(DARK, .76), W(ROSE, .84)
    line = (.12, .12, .12) if plain else LINE
    Z = dict(foot=.33, base=.50, ring0=.885, ring1=.93, neck=1.74, cap=1.915)

    def tone(c, z, j):
        return mul(c, 1 + .10 * N(z * 4, j * .6) + .06 * N(z * 13, j))

    def body(rows, cols, name, smooth=40, cut=.007):
        """rows (height, out) around the three visible sides, the corner broken and worn."""
        P = []
        for z, o in rows:
            a = A + o
            P.append([(a, B, z), (a, -a + cut, z), (a - cut, -a, z), (-a + .007, -a, z), (-a, -a + .007, z), (-a, B, z)])

        def t(i, j, q):
            c = tone(cols[i], rows[i][0], j)
            if q in (1, 3):
                c = mix(mul(c, 1.12), ONE if plain else BARE, max(0, N(rows[i][0] * 7, 4 + q) - .30) * (.2 if plain else .35))
            return c

        with m.part(name):
            grid(m, P, t, smooth)

    def block(z0, z1, c, name, n=3, cut=.007):
        body([(z0 + (z1 - z0) * i / n, 0) for i in range(n + 1)], [c] * (n + 1), name, 40, cut)

    def torus(z0, z1, out, c, name, n=5, o0=0.0):
        rows = [(z0 + (z1 - z0) * (.5 - .5 * math.cos(i / n * math.pi)), o0 + out * math.sin(i / n * math.pi)) for i in range(n + 1)]
        body(rows, [c] * (n + 1), name, 50)

    def capital(z0, z1, name, up=True):
        h = z1 - z0
        torus(z0, z0 + h * .19, .011, gold, name + "a")
        curve_ = (lambda t: t ** 1.6) if up else (lambda t: (1 - t) ** 1.6)
        rows = [(z0 + h * .19, 0)] + [(z0 + h * (.19 + .56 * t), .001 + .013 * curve_(t)) for t in (0, .25, .5, .75, 1)] + [(z0 + h * .75, 0)]
        body(rows, [mix(green, line, .5), mix(green, line, .30), green, mix(green, W(CREAM, .9), .10), green, mix(green, line, .15), mix(green, line, .4)], name + "b", 50)
        torus(z0 + h * .75, z0 + h * .93, .018 if up else .012, gold, name + "c")
        body([(z0 + h * .93, 0), (z0 + h * .93, .018 if up else .012), (z1, .018 if up else .012), (z1, 0)], [rose] * 4, name + "d", 20)

    block(0, Z["foot"], dark if not plain else red, "foot", 3)
    capital(Z["foot"], Z["base"], "base", False)
    torus(Z["ring0"], Z["ring1"], .016, rose, "ring")
    capital(Z["neck"], Z["cap"], "capital")
    block(Z["cap"], H, red, "head", 4)
    block(Z["base"] - .01, Z["ring0"] + .01, dark, "shaftA", 3, .034)
    block(Z["ring1"] - .01, Z["neck"] + .01, dark, "shaftB", 4, .034)

    # the column at the edge
    c, R = .1165, .052
    C = (c, -c)
    hidden = lambda p: p.x < A - .003 and -p.y < A - .003 and (A - p.x) + (A + p.y) > .038

    def round_(a, r):
        """Radius at angle a: the grooves end before the column meets the faces of the post."""
        off = abs((a + math.pi / 4 + math.pi) % TAU - math.pi)
        w = max(0, min(1, (1.42 - off) / .55))
        return R * .985 + (r - R * .985) * w if r < R * .985 else r

    def turned(rows, cols, name, colour_, smooth=58, twist=0.0):
        """rows (height, [radius per column])"""
        P = []
        for z, rr in rows:
            ring = []
            for j in range(cols + 1):
                a = -TAU * (j % cols) / cols - z * twist + .4
                r = round_(a, rr[j % cols]) if len(rows) > 8 or cols > 20 else rr[j % cols]
                ring.append((C[0] + math.cos(a) * r, C[1] + math.sin(a) * r, z))
            P.append(ring)
        n0 = len(m.faces)
        with m.part(name):
            grid(m, P, colour_, smooth)
        m.faces[n0:] = [q for q in m.faces[n0:] if not all(hidden(p) for p in q.points)]

    for lo, hi, name in ((Z["base"], Z["ring0"], "A"), (Z["ring1"], Z["neck"], "B")):
        a, b = lo + .040, hi - .034
        for n_, rows in (("foot", [(lo, .0505), (lo + .012, .0535), (lo + .024, .0505), (lo + .027, .046), (lo + .033, .046), (lo + .040, .050)]), ("top", [(hi - .034, .050), (hi - .028, .046), (hi - .022, .046), (hi - .012, .0530), (hi, .0530)])):
            turned([(z, [r] * 14) for z, r in rows], 14, f"turn{name}{n_}", lambda i, j, q: mul(gold, .96), 60)
        if name == "B" and not plain:                                       # twisted: four strands, dark in the grooves
            strand, n = (.76, .95, 1.0, .95), 16
            turned([(a + (b - a) * i / n, [R * strand[j % 4] for j in range(16)]) for i in range(n + 1)], 16, "twist",
                   lambda i, j, q: mix(mix(DARK, LINE, .5) if j % 4 == 0 else mix(mix(DARK, BARE, .30), GOLD, .55 + .3 * N(i * .7, j)) if j % 4 == 2 else mix(DARK, BARE, .22), BARE, .25 * max(0, N(i * .9, j))), 66, TAU * .72)
        else:                                                               # fluted
            per, flutes, n = 3, 8, 3 if name == "A" else 6
            cols = per * flutes
            deep = (.34, .34, .34) if plain else mix(RED, LINE, .3)
            rows = [(a + (b - a) * (0 if i == 0 else 1 if i == n + 2 else (.05 + .9 * (i - 1) / n)), [R * (1 if i in (0, n + 2) or j % 3 else .84) * (.99 if j % 3 else 1) for j in range(cols)]) for i in range(n + 3)]
            turned(rows, cols, "flutes" + name, lambda i, j, q: mul(deep if j % 3 == 0 and 0 < i < n + 2 else (.86, .86, .86) if plain else mix(DARK, BARE, .30), 1 + .1 * N(i * 1.1, j * .4)), 50)

    def both(draw):
        """Carving for the front, and its mirror image for the right side."""
        for side in (0, 1):
            n0 = len(m.faces)
            draw(side)
            if side:
                for q in m.faces[n0:]:
                    q.points = [V((-p.y, -p.x, p.z)) for p in q.points][::-1]
                    q.uvs, q.tones = q.uvs[::-1], q.tones[::-1]

    y = -A
    if plain:
        def button(side):
            knob(m, (.0, 2.075), .095, y, .017, (.8, .8, .8), 16, f"button{side}", ((1, 0), (1, .5), (.90, .75), (.80, .45), (.38, .55), (.24, 1)))
            for z0, z1 in ((.06, .27), (.55, .84), (.98, 1.69)):            # sunk panels beside the column, drawn by a raised rim
                w = .10 if z0 > .3 else .125
                x0, x1 = -.045 - w * .62, (-.045 + w * .78) if z0 > .3 else .11
                loop = [(x0, z0), (x1, z0), (x1, z1), (x0, z1), (x0, z0)]
                for (ax, az), (bx, bz) in zip(loop, loop[1:]):
                    ribbon(m, [(ax, az), ((ax + bx) / 2, (az + bz) / 2), (bx, bz)], lambda t: .006, STEM, lambda t, q, j: (.9, .9, .9) if j in (1, 2) else (.45, .45, .45), y + .0005, .007, 40, f"rim{side}{z0}{ax}{az}")
        both(button)
        return

    def carving(side):
        for z0, z1, n in ((Z["ring1"] + .03, Z["neck"] - .03, "A"), (Z["base"] + .03, Z["ring0"] - .03, "B")):
            reeds(m, (-.112, -.066, -.020, .026), z0, z1, .0165, y + .0008, .0085, DARK, f"reed{side}{n}")
        vc, r = (.012, 2.078), .122
        disc = [[(vc[0] + math.cos(TAU * i / 32) * r * k, y - h, vc[1] + math.sin(TAU * i / 32) * r * k) for i in range(33)] for k, h in ((1, -.001), (1, .010), (.965, .0145), (.91, .0145), (.875, .0075), (.08, .0075))]
        with m.part(f"disc{side}"):
            grid(m, [list(q) for q in zip(*disc)], lambda j, i, q: mix(GREEN, LINE, .5) if i in (0, 4) else mix(GREEN, LINE, .30) if i == 5 else mix(GREEN, CREAM, .05), 40)
        volute(m, vc, r * .78, 235, -1, 2.05, .036, y - .0072, .0125, mix(GOLD, CREAM, .06), 64, True, name=f"big{side}", r1=.12)
        leaf(m, (-.085, 1.985), 200, .070, .046, y + .001, .013, GREEN, -60, 5, name=f"curl{side}")
        leaf(m, (-.088, 2.165), 150, .066, .040, y + .001, .013, GREEN, 50, 4, name=f"curlc{side}")
        blossom(m, (0, .165), .088, y + .001, .0158, GOLD, ROSE, 7, f"foot{side}")
        for s in (-1, 1):
            leaf(m, (s * .052, .222), 90 - s * 58, .115, .046, y + .001, .013, GREEN, s * 62, 4, name=f"fa{side}{s}")
            leaf(m, (s * .052, .108), -90 + s * 58, .115, .046, y + .001, .013, GREEN, -s * 62, 4, name=f"fb{side}{s}")
    both(carving)


def corner_post(m, plain):
    """The post, its two visible sides moved out by 8 mm and the relief pressed into the 10 mm that are left of the box:
    so beams and plaster that run on to the corner of the house stay hidden inside it."""
    turned_post(m, plain)
    A, B, far = .152, .160, .170
    top = max(max(p.x, -p.y) for q in m.faces for p in q.points)

    def out(a):
        return a if a <= .10 else a + (B - A) * (a - .10) / (A - .10) if a <= A else B + (a - A) * (far - B) / (top - A)

    for q in m.faces:
        q.points = [V((out(p.x), -out(-p.y), p.z)) for p in q.points]


@model("rfCorner", "Eckständer, geschnitzt", "Carved corner post", "town", [.34, 2.5, .34], axis="y", tris=(600, 5200))
def rf_corner(m, v):
    """Seen from the front and from the right: foot with a rose, fluted and twisted column, capitals, big scrolls."""
    corner_post(m, False)


@model("rfCornerPlain", "Eckständer mit Säule", "Corner post with column", "town", [.34, 2.5, .34], axis="y", tris=(300, 2600))
def rf_corner_plain(m, v):
    corner_post(m, True)


# ---- smaller pieces ----------------------------------------------------------------------------------------

@model("rfHead", "Balkenkopf, profiliert", "Profiled beam end", "town", [.18, .22, .34], variants=2, tris=(40, 320))
def rf_head(m, v):
    """End of a floor beam under a jetty. 0: round and hollow, 1: two rolls."""
    carve(m, .06, .7)
    N = Noise(m)
    if v == 0:
        o = [(.34, .0), (.17, .0)] + [(.17 - .075 * math.sin(a), .075 - .075 * math.cos(a)) for a in (.4, .8, 1.2, 1.57)] + [(.085, .078), (.085, .090)] + [(.015 + .07 * math.cos(a), .090 + .052 * math.sin(a)) for a in (.5, 1.0, 1.57)] + [(.004, .145), (.0, .150), (.0, .214), (.006, .22), (.34, .22)]
    else:
        roll = lambda y, z, r: [(y + r - r * math.sin(a), z + r - r * math.cos(a)) for a in (0, .5, 1.0, 1.57, 2.1)]
        o = [(.34, .0), (.20, .0)] + [(p, q) for p, q in roll(.12, 0, .05)] + [(.098, .085)] + [(p, q) for p, q in roll(.045, .078, .042)] + [(.03, .158), (.004, .160), (.0, .164), (.0, .214), (.006, .22), (.34, .22)]
    x, r = .09, .006
    P = []
    for i, (y, z) in enumerate(o):
        cy, cz = .17, .12                                                     # edges broken towards the middle
        k = math.hypot(y - cy, z - cz) or 1
        iy, iz = y + (cy - y) / k * r * .8, z + (cz - z) / k * r * .8
        if i in (0, len(o) - 1):
            iy = y
        P.append([(-x, iy - .17, iz), (-x + r, y - .17, z), (0, y - .17, z), (x - r, y - .17, z), (x, iy - .17, iz)])
    with m.part("head"):
        grid(m, [r_[::-1] for r_ in P], lambda i, j, q: mul(ONE, .80 * (1 + .1 * N(i * .5, j)) * (1.12 if q in (0, 3) else 1) * (.9 if o[i][1] < .01 else 1)), 46)
    sk = Skin(m, density=52)
    for s, j in ((-1, 0), (1, 4)):
        pts = [V(r_[j]) for r_ in P]
        hub = [V((s * x, .17, z)) for _, _, z in pts]
        with m.part(f"side{s}"):
            for i in range(1, len(pts) - 2):
                q = [hub[i], pts[i], pts[i + 1], hub[i + 1]]
                q = q if s < 0 else q[::-1]
                put(m, q, [sk.uv(p.y + .3, p.z * .9) for p in q], [mul(ONE, .74 + .05 * N(p.y * 20, p.z * 20)) for p in q])
    with m.part("split"):                                                     # cracks in the end grain
        for a, b, t in (((-.02, .212), (-.035, .158), .003), ((.03, .205), (.012, .165), .0022)):
            q = [(a[0], -.1706, a[1]), (b[0] - t, -.1706, b[1]), (b[0] + t * .2, -.1706, b[1] - .004), (a[0] + t, -.1706, a[1] - .01)]
            put(m, q, [sk.uv(0, 0), sk.uv(.01, 0), sk.uv(.01, .01), sk.uv(0, .01)], [(.16,) * 3] * 4)


@model("rfGableTop", "Giebelspitze", "Gable top", "town", [3, 2.6, .16], tris=(300, 2400))
def rf_gable_top(m, v):
    """Tip of a gable of 50 degrees: tie beam, king post, two curved braces, and the rafters at the edge."""
    carve(m, .06, .7)
    W, H, k = 3.0, 2.6, math.tan(math.radians(50))
    roof = [((0, 0, H), (k, 0, -1)), ((0, 0, H), (-k, 0, -1))]
    l = H / math.sin(math.radians(50))
    for s in (-1, 1):                                                         # rafters
        n0 = len(m.faces)
        n = (-s * k / math.hypot(k, 1), -1 / math.hypot(k, 1))
        o = .07
        path = [(s * (H - z) / k + n[0] * o, z + n[1] * o) for z in [.70 + (H + .04 - .70) * i / 10 for i in range(11)]]
        st = Stick(m, path, .14, .16, .78, f"rafter{s}", .004, crack=(.2, .7, .1, .004, .0050), even=False, face=FACE + .0006 * (s + 1))
        st.check(1.2, .02, .25)
        clip(m, n0, inside(W, H) + [((0, 0, 0), (s, 0, 0))] + roof, ("rafter",))
    for s in (-1, 1):                                                         # short posts at the edge and the braces
        n0 = len(m.faces)
        top = H - 1.41 * k
        st = Stick(m, [(s * 1.41, .15 + (top + .1 - .15) * i / 5) for i in range(6)], .18, .16, .82, f"stud{s}", .003, even=False, face=FACE + .003)
        st.peg(.12, .0)
        n1 = len(m.faces)
        path = curve((s * .04, .22), (s * .20, .75), (s * .45, 1.02), (s * .88, 1.62), 9)
        st = Stick(m, path, .165, .16, .80, f"brace{s}", .0045, crack=(.3, .75, .1, .004, .0046), even=False, face=FACE + .003)
        st.peg(.36, .01)
        st.peg(st.length - .32, .0)
        o = 2.6 - .125 * math.hypot(k, 1)
        clip(m, n1, [((s * .088, 0, 0), (s, 0, 0))], ("brace",))
        clip(m, n0, inside(W, H) + [((0, 0, o), (-s * k, 0, -1))])
    n0 = len(m.faces)
    st = Stick(m, [(0, .17 + (H + .03 - .17) * i / 11) for i in range(12)], .2, .16, .82, "king", .004, crack=(.15, .6, -.1, .005, .0052), even=False, face=FACE + .0006)
    st.peg(.10, .025)
    st.peg(.11, -.03)
    st.peg(.62, .0)
    st.check(1.3, .05, .3)
    st.check(1.0, -.05, .24)
    clip(m, n0, inside(W, H) + [((0, 0, 2.6 - .125 * math.hypot(k, 1)), (k, 0, -1)), ((0, 0, 2.6 - .125 * math.hypot(k, 1)), (-k, 0, -1))])
    st = Stick(m, [(3 * (t - .5), .1) for t in [0, .07, .16, .23, .31, .4, .47, .55, .62, .71, .8, .89, 1]], .2, .16, .80, "tie", .005, crack=(.3, .8, .08, .005, .0052))
    st.caps()
    for x in (.09, 1.46, 1.54, 2.90):
        st.peg(x, m.vary(.03))
    for i in range(4):
        st.check(.4 + .7 * i, m.vary(.06), .28)


# ---- casing of a window --------------------------------------------------------------------------------------

def planed(m, n, place, sect, tone, name, L, wave=.0008):
    """A planed board of length L. sect: [(across, out)], place(along, across, out) gives the point."""
    N = Noise(m)
    c = [0] + [(i + m.vary(.2)) / n for i in range(1, n)] + [1]
    P = [[place(t * L, a + (wave * N(t * L * 3, 2) if 0 < k < len(sect) - 1 else 0), o) for k, (a, o) in enumerate(sect)] for t in c]
    with m.part(name):
        grid(m, P, lambda i, j, q: mul(ONE, tone(c[i] * L, j, q) * (1 + .07 * N(c[i] * L * 2.2, j * .4) + .04 * N(c[i] * L * 7, j))), 30, skin=Skin(m, calm=1.0))
    return P


CASING = [(-.065, -.03), (-.065, .024), (-.060, .030), (-.040, .030), (-.0355, .0255), (-.0345, .0165), (-.030, .0135), (.036, .0135), (.040, .0185), (.047, .0215), (.055, .0205), (.061, .0165), (.065, .0085), (.065, -.03)]


@model("rfCaseSide", "Fensterbekleidung, Seite", "Window casing, side", "town", [.13, 1.5, .06], axis="y", variants=2, tris=(60, 500))
def rf_case_side(m, v):
    """Board beside a window: raised edge outside, a bead towards the window. 0: the window is on the right, 1: on the left."""
    carve(m, .05, .8)
    s = (1, -1)[v]
    sect = CASING if s > 0 else [(-a, o) for a, o in CASING[::-1]]
    edge = lambda l, j, q: .80 * (1.16 if (1.12 > .5 and sect[j][1] > .0295) else .74 if sect[j][1] < .0 else .90 if abs(sect[j][0]) < .037 and l < .12 else 1)
    planed(m, 7, lambda l, a, o: (a, -o, l), sect[::-1], lambda l, j, q: edge(l, len(sect) - 1 - j, q), "case", 1.5)
    for z in (.10, .74, 1.40):
        with m.part(f"nail{z}"):
            knob(m, (m.vary(.006), z + m.vary(.02)), .0055, -.0132, .0016, (.42, .42, .42), 6, f"nail{z}", ((1, 0), (.7, .8)))


@model("rfCaseHead", "Fensterbekleidung, Sturz", "Window casing, head", "town", [1, .14, .08], tris=(60, 500))
def rf_case_head(m, v):
    """Board above a window with a small drip moulding along its top."""
    carve(m, .05, .8)
    o = [(0, -.04), (0, .0005), (.004, .0075), (.012, .0100), (.020, .0085), (.026, .0035), (.030, .0035), (.088, .0035), (.092, .0090), (.097, .0150), (.108, .0200), (.113, .0290), (.113, .0330), (.118, .0400), (.129, .0400), (.134, .0360), (.140, .0), (.140, -.04)]
    P = planed(m, 5, lambda l, a, q: (l - .5, -q, a), o, lambda l, j, q: .80 * (.66 if j < 2 else 1.15 if j in (13, 14) else .84 if j in (6, 7) else 1), "case", 1.0)
    for r, flip in ((P[0], False), (P[-1], True)):
        sides(m, r, flip, .04)


@model("rfCaseSill", "Fensterbank, profiliert", "Moulded window sill", "town", [1, .115, .17], tris=(60, 600))
def rf_case_sill(m, v):
    """Moulded sill below a window: sloping top, round nose worn pale, hollow and fillet beneath."""
    carve(m, .06, .9)
    o = [(0, -.085), (0, .006), (.004, .011), (.016, .011), (.020, .015)]
    o += [(.020 + .030 * math.sin(a), .015 + .030 * (1 - math.cos(a))) for a in (.4, .8, 1.2, 1.57)]
    o += [(.052, .050), (.052, .062), (.056, .066), (.061, .078), (.070, .0845), (.080, .085), (.088, .081), (.093, .073), (.115, -.040), (.115, -.085)]
    top = len(o) - 1
    P = planed(m, 7, lambda l, a, q: (l - .5, -q, a), o, lambda l, j, q: .80 * (.62 if j < 3 else .86 if j < 9 else 1.28 if j in (12, 13, 14, 15) else 1.08 if j == 16 else .9), "sill", 1.0, .0006)
    for r, flip in ((P[0], False), (P[-1], True)):
        sides(m, r, flip, .085)
    N = Noise(m)
    for i in range(7):                                                      # where elbows and rain have taken the paint
        l, w = m.rng.uniform(-.42, .42), m.rng.uniform(.015, .05)
        a, b = V((0, -.0785, .0615)), V((0, -.0853, .0715))
        q = [V((l + x * w, 0, 0)) + a.lerp(b, t) + V((0, -.0012, 0)) for x, t in ((-1, .3), (.6, 0), (1, .8), (-.3, 1))]
        sk = Skin(m)
        with m.part(f"worn{i}"):
            put(m, q, [sk.uv(p.x + 1, .03 + p.z * .5) for p in q], [(1.0,) * 3] * 4)


def sides(m, row, flip, back):
    """Closes the end of a moulding along the line behind it."""
    sk, p = Skin(m, "paint", 50), [V(q) for q in row]
    with m.part("end"):
        for i in range(1, len(p) - 2):
            q = [V((p[i].x, back, p[i].z)), p[i], p[i + 1], V((p[i].x, back, p[i + 1].z))]
            put(m, q[::-1] if flip else q, [sk.uv(k.y + .3, k.z * .5) for k in (q[::-1] if flip else q)], [(.56,) * 3] * 4)


# ---- plaster between the timbers -----------------------------------------------------------------------------

PANELS = [[.9, .6, .044], [.9, 1.0, .044], [.9, 1.7, .044]]


@model("rfPanel", "Gefach, gekalkt", "Limed infill panel", "town", PANELS * 4, variants=12, tris=(100, 1100))
def rf_panel(m, v):
    """Plaster between the timbers, laid on by hand: it swells towards the middle and dips at the edge, is a little greyer
    under the beam above and carries the run-off of rain. 0-2 clean, 3-5 streaks from above, 6-8 cracked at a corner,
    9-11 damp at the foot; each low, square and tall. Wants the colour of the wall as tint. The front of the plaster lies
    about 4 mm behind the front of the box."""
    carve(m, .02, 0)
    m.shade = 0
    W, H, D = PANELS[v % 3]
    kind = v // 3
    N, f = Noise(m), -D / 2
    nx, nz = 18, {.6: 9, 1.0: 13, 1.7: 17}[H]
    runs = [(m.rng.uniform(-.40, .40), m.rng.uniform(.012, .055), m.rng.uniform(.16, .50), m.rng.uniform(.35, 1)) for _ in range((2, 8, 3, 3)[kind])]
    xs = [-W / 2, -W / 2 + .006, -W / 2 + .020, -W / 2 + .050] + [-W / 2 + .05 + (W - .1) * i / (nx - 6) for i in range(1, nx - 6)] + [W / 2 - .050, W / 2 - .020, W / 2 - .006, W / 2]
    zs = [0, .006, .020, .050] + [.05 + (H - .1) * i / (nz - 6) for i in range(1, nz - 6)] + [H - .050, H - .020, H - .006, H]

    def rim(d, q):
        """How far the plaster falls back at the edge: a rounded lip, uneven, in places flush."""
        k = max(0, min(1, .75 + .6 * q))
        return .010 * k * math.exp(-d / .010) + .0035 * math.exp(-d / .05)

    def at(x, z):
        d = min(W / 2 - abs(x), .5)
        e = min(z, H - z)
        wave = .0030 * N(x * 3.1 + 5, z * 3.3) + .0016 * N(x * 7.3, z * 6.1 + 9)
        calm = min(1, min(d, e) / .08)
        y = f + .0065 - .003 * calm + wave * calm + rim(d, N(z * 6, 3 if x > 0 else 13)) + rim(e, N(x * 6, 23 if z > H / 2 else 33))
        return x, min(y, D / 2 - .001), z

    def tone(x, z):
        d, e = W / 2 - abs(x), min(z, H - z)
        v_ = .99 + .045 * N(x * 2.1, z * 2.3 + 40) + .026 * N(x * 6, z * 5 + 70)
        side = .16 * math.exp(-d / .022) * max(0, .55 + .8 * N(z * 5, 51 if x > 0 else 61))
        up = .24 * math.exp(-(H - z) / .05) * max(.2, .7 + .6 * N(x * 5, 71))
        low = .15 * math.exp(-z / .05) * max(0, .6 + .8 * N(x * 5, 81))
        dirt = 0
        for a, w, long, k in runs:
            q = (H - z) / long
            if q < 1.05:
                dirt += k * math.exp(-((x - a - .006 * math.sin(z * 20)) / w) ** 2) * max(0, 1 - q) ** .7
        dirt = min(1, dirt) * (.13, .36, .16, .18)[kind]
        damp = (max(0, 1 - z / (.20 + .10 * N(x * 3, 91))) ** 1.3 * .32 if kind == 3 else 0)
        k = v_ * (1 - side) * (1 - up) * (1 - low)
        return tuple(min(1, c * k * 1.0 * (1 - dirt * p) * (1 - damp * q)) for c, p, q in zip((1.0, .995, .985), (1, 1.06, 1.22), (.85, .95, 1.25)))

    P = [[at(x, z) for x in xs[::-1]] for z in zs]
    with m.part("plaster"):
        grid(m, P, lambda i, j, q: tone(xs[::-1][j], zs[i]), 60, strip="plaster", density=58)
    lines = (1, 0, 4, 1)[kind]                                              # hairline cracks, most of them start at a corner of the timber
    for c in range(lines):
        sx, top = m.rng.choice((-1, 1)), m.rng.random() < .6
        p = V((sx * (W / 2 - .03), 0, H - .03 if top else .03)) if c < 3 else V((m.vary(.25), 0, H * m.rng.uniform(.3, .7)))
        d = math.radians((180 if sx > 0 else 0) + (-1 if top else 1) * (-sx if sx > 0 else 1) * m.rng.uniform(25, 60) * (1 if sx < 0 else 1))
        if top:
            d = math.atan2(-abs(math.sin(d)), math.cos(d))
        else:
            d = math.atan2(abs(math.sin(d)), math.cos(d))
        steps, wide = m.rng.randint(5, 9), m.rng.uniform(.0011, .0018)
        for i in range(steps):
            e = d + m.vary(.55)
            q = p + V((math.cos(e), 0, math.sin(e))) * m.rng.uniform(.020, .045)
            if abs(q.x) > W / 2 - .02 or not .02 < q.z < H - .02:
                break
            n_ = V((-math.sin(e), 0, math.cos(e))) * wide * (1 - i / steps * .7)
            four = [V((r.x, at(r.x, r.z)[1] - .0009, r.z)) for r in (p - n_, q - n_ * .8, q + n_ * .8, p + n_)]
            sk = Skin(m, "plaster")
            with m.part("crack"):
                put(m, four, [sk.uv(.01 * k, .01) for k in range(4)], [(.50, .47, .43)] * 4, 0, [V((0, -1, 0))] * 4)
            p = q
    with m.part("back"):                                                    # gives the box its depth
        sk = Skin(m, "plaster")
        put(m, [V((-.01, D / 2, .30)), V((-.01, D / 2, .31)), V((.01, D / 2, .31)), V((.01, D / 2, .30))], [sk.uv(0, 0), sk.uv(0, .01), sk.uv(.01, .01), sk.uv(.01, 0)], [ONE] * 4)


ZINC = lin("#a3a9ab")


@model("rfGutter", "Dachrinne mit Haltern", "Gutter with brackets", "town", [[2, .13, .16], [.5, .08, .5]], variants=2, tris=(60, 900))
def rf_gutter(m, v):
    """Half round zinc gutter with a rolled front edge, a soldered joint and four flat brackets; slightly dented and tarnished.
    1: outer corner, comes along the front and turns to the back on the right."""
    carve(m, .08, .8)
    N, R, n = Noise(m), .068, 9
    z0, y0 = .078, 0.0
    xs = [-1, -.8, -.55, -.3, -.02, .02, .3, .55, .8, 1]
    def ring(x, r):
        calm = min(1, (1 - abs(x)) * 8)
        q = [(y0 - math.cos(math.pi * i / n) * (r + .0016 * calm * N(x * 3, i * .6)), z0 - math.sin(math.pi * i / n) * r) for i in range(n + 1)]
        bead = [(y0 - r - .007 + math.cos(a) * .0085, z0 + .002 + math.sin(a) * .0085) for a in (-.4, -1.7, -3.0, -4.2, -5.4)]
        return bead[::-1] + q if r > .06 else q
    stain = lambda x, j: (1 + .10 * N(x * 2.1, j * .5) + .07 * N(x * 9, j))
    if v == 1:
        c = .1655                                                             # from the middle of the piece to the axis of the gutter
        arm = lambda sec: [[(-.25, -(c - y), z) for y, z in sec], [(c - y, -(c - y), z) for y, z in sec], [(c - y, .25, z) for y, z in sec]]
        with m.part("gutter"):
            grid(m, [r[::-1] for r in arm(ring(1, R))], lambda i, j, q: mul(ZINC, stain(i * .2, j) * (1.08 if j > 9 else .86 if 3 < j < 7 else .95)), 50)
        with m.part("inside"):
            grid(m, arm(ring(1, R - .003)[-10:]), lambda i, j, q: mul(ZINC, .42 * stain(i * .2, j)), 50)
        return
    out = [[(x, y, z) for y, z in ring(x, R)] for x in xs]
    with m.part("gutter"):
        grid(m, [r[::-1] for r in out], lambda i, j, q: mul(ZINC, stain(xs[i], j) * (1.08 if j > 9 else .86 if 3 < j < 7 else .95)), 50, strip="paint", density=70)
    inn = [[(x, y, z) for y, z in ring(x, R - .003)[-10:]] for x in xs]
    with m.part("inside"):
        grid(m, inn, lambda i, j, q: mul(ZINC, .42 * stain(xs[i], j)), 50, strip="paint", density=70)
    for s in (-1, 1):                                                         # closed ends
        arc = [V((s, y, z)) for y, z in ring(s, R - .001)[-10:]]
        arc = arc[::-1] if s > 0 else arc
        sk = Skin(m)
        with m.part(f"end{s}"):
            for i in range(1, 9):
                q = [arc[0], arc[i], arc[i + 1]]
                put(m, q, [sk.uv(p.y + .1, p.z) for p in q], [mul(ZINC, .9)] * 3)
    for x in (-.78, -.26, .27, .77):
        x += m.vary(.02)
        P = [[(x + e, y0 - math.cos(a) * (R + .0035), z0 - math.sin(a) * (R + .0035)) for e in (-.0125, .0125)] for a in [(-.25 + 3.5 * i / 9) for i in range(10)]]
        with m.part(f"holder{x:.2f}"):
            grid(m, [r[::-1] for r in P], lambda i, j, q: mul(ZINC, .66 if i % 3 else .72), 60, strip="paint", density=70)
            b = P[-1]
            grid(m, [b[::-1], [(b[1][0], .0765, .130), (b[0][0], .0765, .130)]], lambda i, j, q: mul(ZINC, .6), 20, strip="paint", density=70)


@model("rfPipe", "Fallrohr", "Downpipe", "town", [.11, 2, .14], axis="y", tris=(100, 500))
def rf_pipe(m, v):
    """Zinc downpipe with a socket and one clip to the wall."""
    carve(m, .06, .8)
    N, n = Noise(m), 12
    rows = [(0, .042), (.7, .042), (1.38, .042), (1.40, .0455), (1.405, .0475), (1.49, .0475), (1.495, .0455), (1.50, .042), (2, .042)]
    P = [[(math.cos(TAU * i / n) * r, -.02 + math.sin(TAU * i / n) * r, z) for i in range(n + 1)] for z, r in rows]
    with m.part("pipe"):
        grid(m, [r[::-1] for r in P], lambda i, j, q: mul(ZINC, .95 + .1 * N(rows[i][0] * 2, (j % n) * .5)), 60, strip="paint", density=70)
    C = [[(math.cos(TAU * i / n) * r, -.02 + math.sin(TAU * i / n) * r, z) for i in range(n + 1)] for z, r in ((.90, .043), (.90, .048), (.925, .048), (.925, .043))]
    with m.part("clip"):
        grid(m, [r[::-1] for r in C], lambda i, j, q: mul(ZINC, .6), 30, strip="paint", density=70)
    for s in (-1, 1):
        with m.part(f"ear{s}"):
            x0, x1 = sorted((s * .046, s * .055))
            put(m, [V((x0, -.035, .90)), V((x1, -.035, .90)), V((x1, -.035, .925)), V((x0, -.035, .925))], [(0.1, .5)] * 4 if False else [Skin(m).uv(.01 * k, .005) for k in range(4)], [mul(ZINC, .6)] * 4)
    with m.part("bolt"):
        sk = Skin(m)
        for dx in (-.006, .006):
            f = 1 if dx > 0 else -1
            q = [V((dx, .02, .906)), V((dx, .07, .906)), V((dx, .07, .919)), V((dx, .02, .919))]
            put(m, q if f > 0 else q[::-1], [sk.uv(k.y + .1, k.z - .9) for k in (q if f > 0 else q[::-1])], [mul(ZINC, .55)] * 4)


@model("rfVerge", "Ortgangbrett", "Verge board", "town", [2, .24, .06], variants=2, tris=(100, 1100))
def rf_verge(m, v):
    """A board at the edge of a roof, its lower edge cut. 0: waves with a point, 1: shallow bows."""
    carve(m, .04, .8)
    N = Noise(m)
    W, per = 2.0, .25
    cut = (((0, .052), (.10, .046), (.18, .030), (.26, .024), (.32, .030), (.36, .018), (.5, .0), (.64, .018), (.68, .030), (.74, .024), (.82, .030), (.90, .046)),
           ((0, .030), (.06, .016), (.16, .006), (.34, .0), (.5, -.0), (.66, .0), (.84, .006), (.94, .016)))[v]
    xs, zs = [], []
    for k in range(8):
        for a, z in cut:
            xs.append(-1 + (k + a) * per), zs.append(max(0, z + m.vary(.0008)))
    xs.append(1), zs.append(cut[0][1])
    zs[0] = cut[0][1]
    bow = lambda x: .0012 * N(x * 3, 2) * min(1, (1 - abs(x)) * 8)
    sect = lambda x, z: [(.03, z), (.004, z), (0, z + .004), (0, .10), (0, .162), (-.008, .168), (-.016, .172), (-.022, .184), (-.022, .196), (-.030, .200), (-.030, .236), (-.026, .24), (.03, .24)]
    P = [[(x, y + bow(x) * (0 if y in (.03, -.030) or k == 3 else 1), q) for k, (y, q) in enumerate(sect(x, z))] for x, z in zip(xs, zs)]
    t = lambda i, j, q: mul(ONE, (.55 if q == 0 else 1.0 if q == 1 else .82) * (1 + .09 * N(xs[i] * 2.3, j * .6) + .05 * N(xs[i] * 9, j)) * (.86 if j < 3 and q > 1 else 1))
    with m.part("board"):
        # the plain upper part needs only few cuts
        keep = sorted({*range(0, len(xs), 6), len(xs) - 1})
        low = [r[:4] for r in P]
        grid(m, low, t, 40)
        high = [P[i][3:] for i in keep]
        grid(m, high, lambda i, j, q: t(keep[i], j + 3, q + 3), 40)
    if v == 0:
        for k in range(8):                                                    # a drilled hole in every tongue
            x = -1 + (k + .5) * per
            for zc, r in ((.050, .0115),):
                c = [V((x + math.cos(TAU * i / 8) * r, -.0011, zc + math.sin(TAU * i / 8) * r)) for i in range(8)]
                sk = Skin(m)
                with m.part(f"hole{k}"):
                    for a in ((0, 1, 2, 3), (0, 3, 4, 7), (4, 5, 6, 7)):
                        put(m, [c[i] for i in a], [sk.uv(c[i].x + 2, .02 + c[i].z - zc) for i in a], [(.07,) * 3] * 4)
    for k in range(5):                                                        # nails of iron, run dark
        x = -.8 + .4 * k + m.vary(.03)
        with m.part(f"nail{k}"):
            knob(m, (x, .118 + m.vary(.006)), .0055, .0005, .0035, (.20, .18, .17), 6, f"nail{k}", ((1, 0), (.7, .8)))


@model("rfCoat", "Wappen mit Rollwerk", "Coat of arms with scrollwork", "town", [.5, .7, .1], axis="y", tris=(300, 3000))
def rf_coat(m, v):
    """An invented coat of arms: a silver river and three golden stars on blue, in a frame of scrolls."""
    carve(m, .06, .95)
    W, H = .5, .7
    # the board behind everything
    half = [(.0, .030), (.045, .045), (.085, .085), (.13, .10), (.165, .14), (.17, .20), (.155, .25), (.185, .30), (.19, .37), (.165, .43), (.185, .48), (.19, .54), (.155, .585), (.10, .60), (.06, .635), (.0, .645)]
    ring = half + [(-x, z) for x, z in half[::-1][1:-1]]
    with m.part("board"):
        sk = Skin(m, density=52)
        n = len(ring)
        back, front, top = ([V((x * k, y, .345 + (z - .345) * k)) for x, z in ring] for k, y in ((1, .066), (1, .018), (.965, .010)))
        for i in range(n):
            j = (i + 1) % n
            for a, b, t in ((back, front, LINE), (front, top, mul(RED, 1.1))):
                put(m, [a[i], a[j], b[j], b[i]], [sk.uv(0, 0), sk.uv(.05, 0), sk.uv(.05, .03), sk.uv(0, .03)], [t] * 4, 40)
        k = len(half)
        for i in range(k - 1):
            a, b = top[i], top[i + 1]
            c, d = top[(n - i) % n], top[(n - i - 1) % n]
            q = [c, a, b, d]
            put(m, q, [sk.uv(p.z, .1 + p.x * .5) for p in q], [mix(RED, LINE, .25)] * 4)
    y = .010
    # the shield, bulging
    def outline(t, k):
        """Right half from below (0) to above (1)."""
        pts = [(0, .165), (.060, .195), (.105, .245), (.126, .310), (.128, .380), (.128, .470), (.126, .505)]
        i = min(5, int(t * 6))
        f = t * 6 - i
        x, z = (pts[i][q] + (pts[i + 1][q] - pts[i][q]) * f for q in (0, 1))
        return x * k, .345 + (z - .345) * k
    rows = 12
    us = (-1, -.93, -.72, -.4, 0, .4, .72, .93, 1)
    P = []
    for i in range(rows + 1):
        x, z = outline(i / rows, 1)
        w = max(x, .004)
        P.append([(w * u, y - .004 - .030 * math.sqrt(max(0, 1 - (u * .96) ** 2)) * (.55 + .45 * math.sin(math.pi * (.12 + .8 * i / rows))), z) for u in us[::-1]])
    wavy = lambda x: .335 + .020 * math.sin(x * 38)
    with m.part("shield"):
        def t(i, j, q):
            x, _, z = P[i][j]
            c = mix(BLUE, CREAM, .1)
            return mul(c, .9 + .12 * i / rows)
        grid(m, P, t, 60)
    surface = lambda x, z: min((abs(z - P[i][4][2]) + 0, i) for i in range(rows + 1))[1]

    def on(x, z, lift):
        i = max(0, min(rows - 1, next((k for k in range(rows) if P[k][4][2] <= z <= P[k + 1][4][2]), rows - 1)))
        f = (z - P[i][4][2]) / (P[i + 1][4][2] - P[i][4][2])
        def row(r):
            r = r[::-1]
            k = next((k for k in range(len(r) - 1) if r[k][0] <= x <= r[k + 1][0]), 0 if x < 0 else len(r) - 2)
            g = (x - r[k][0]) / (r[k + 1][0] - r[k][0])
            return r[k][1] + (r[k + 1][1] - r[k][1]) * g
        return row(P[i]) * (1 - f) + row(P[i + 1]) * f - lift
    with m.part("river"):
        R = []
        xs = [-.128 + .256 * i / 16 for i in range(17)]
        for x in xs:
            z = wavy(x)
            R.append([(x, on(x, z - .030, -.002), z - .030), (x, on(x, z - .026, .004), z - .026), (x, on(x, z, .0055), z), (x, on(x, z + .026, .004), z + .026), (x, on(x, z + .030, -.002), z + .030)])
        grid(m, R, lambda i, j, q: mul(CREAM, .78 if j in (0, 4) else .95 if j != 2 else .82), 60)
    for i, (x, z, r) in enumerate(((-.062, .438, .036), (.062, .438, .036), (0, .245, .038))):
        with m.part(f"star{i}"):
            sk = Skin(m)
            c = V((x, on(x, z, .011), z))
            pts = []
            for k in range(12):
                a, q = TAU * k / 12 + .26 * 0 + math.pi / 2, r if k % 2 == 0 else r * .50
                px, pz = x + math.cos(a) * q, z + math.sin(a) * q
                pts.append(V((px, on(px, pz, .001), pz)))
            for k in range(12):
                a, b = pts[k], pts[(k + 1) % 12]
                put(m, [a, b, c], [sk.uv(0, .01), sk.uv(.02, .01), sk.uv(.01, .03)], [mul(GOLD, .95), mul(GOLD, .95), mix(GOLD, CREAM, .2)] if k % 2 else [mul(GOLD, .8)] * 2 + [GOLD])
    # frame around the shield
    frame_ = [outline(i / 12, 1.06) for i in range(13)]
    loop = frame_ + [(-x, z) for x, z in frame_[::-1][0:-1]]
    ribbon(m, loop, lambda t: .0095, ROUND, lambda t, q, j: mul(mix(GOLD, CREAM, .12) if j in (1, 2, 3) else mix(GOLD, LINE, .4), .98), y, .024, 75, "frame")
    # scrollwork: four big rolls, leaves, a shell above and a drop below
    for s in (-1, 1):
        volute(m, (s * .178, .560), .066, 90 + s * 120, s, 1.45, .030, y + .004, .036, GOLD, 18, True, name=f"up{s}")
        volute(m, (s * .188, .315), .056, 90 + s * 62, -s, 1.35, .026, y + .004, .030, GREEN, 16, True, name=f"mid{s}")
        volute(m, (s * .128, .128), .058, 90 + s * 10, -s, 1.45, .028, y + .004, .036, GOLD, 18, True, name=f"low{s}")
        leaf(m, (s * .175, .395), 90 + s * 6, .12, .045, y + .003, .022, GREEN, -s * 50, 5, name=f"la{s}")
        leaf(m, (s * .150, .225), 90 - s * 40, .085, .036, y + .003, .020, ROSE, s * 60, 4, name=f"lb{s}")
        leaf(m, (s * .02, .575), 90 - s * 22, .115, .044, y - .006, .026, GOLD, -s * 46, 5, name=f"lc{s}")
        leaf(m, (s * .03, .565), 90 - s * 52, .10, .038, y - .004, .022, GREEN, -s * 48, 5, name=f"ld{s}")
        leaf(m, (s * .03, .105), -90 + s * 24, .085, .034, y, .022, GREEN, s * 50, 4, name=f"le{s}")
    leaf(m, (0, .570), 90, .128, .050, y - .010, .030, mix(GOLD, ROSE, .3), 0, 5, name="shell")
    leaf(m, (0, .118), -90, .115, .046, y - .004, .028, GOLD, 0, 5, name="drop")
    knob(m, (0, .572), .020, y - .012, .026, ROSE, 8, "pearl")
    with m.part("size"):                                                      # keeps the outer measures
        pass

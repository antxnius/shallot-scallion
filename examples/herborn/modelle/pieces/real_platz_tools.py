# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Tools for the pieces of a market square: pipes, turned and bevelled things, plates, letters, and a small
workshop for sculpture (a field of distances that is skinned, thinned out and lit from the fine form)."""

import math
import random

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

from toolkit.layout import CELLS, HEIGHT, LEAVES_TOP, STRIPS, WIDTH
from toolkit.model import TAU, V, rgb

UP = V((0, 0, 1))
# calm places of the shared picture for painted or polished things: x, y, width, height in pixels
CALM = {"paint": (136, 1751, 96, 30), "glass": (316, 1699, 96, 26), "iron": (800, 1051, 96, 26), "steel": (952, 1091, 96, 10), "plaster": (1424, 1427, 96, 30), "concrete": (216, 1595, 96, 30)}


def plain(m, ground=True, reach=.25, shade=.8):
    """Everything may touch everything: these things are put together by welders and founders."""
    m.ground, m.reach, m.shade = ground, reach, shade
    m.joint("*", "*")
    m.loose.append("*")


def unit(v, other=(0, 0, 1)):
    v = V(v)
    return v.normalized() if v.length > 1e-7 else V(other)


def mul(a, b):
    a, b = rgb(a), rgb(b)
    return tuple(x * y for x, y in zip(a, b))


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    a, b = rgb(a), rgb(b)
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def step(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _hash(i, j, k, s):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535


def noise(x, y, z=0.0, seed=0):
    """Soft noise, 0 to 1, one bump per metre: scale the place before."""
    i, j, k = math.floor(x), math.floor(y), math.floor(z)
    f, g, h = (t * t * (3 - 2 * t) for t in (x - i, y - j, z - k))
    v = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                v += _hash(i + a, j + b, k + c, seed) * (f if a else 1 - f) * (g if b else 1 - g) * (h if c else 1 - h)
    return v


def rough(x, y, z=0.0, seed=0):
    return (noise(x, y, z, seed) + .5 * noise(x * 2.1, y * 2.1, z * 2.1, seed + 5) + .25 * noise(x * 4.3, y * 4.3, z * 4.3, seed + 9)) / 1.75


# ---- faces -----------------------------------------------------------------------------------------

def face(m, pts, tone=1.0, mat="~paint", smooth=0, normals=None, along=None, density=None):
    """One face. mat "~paint": a calm place of the strip, for painted metal; "paint": the strip with its grain."""
    pts = [V(p) for p in pts]
    if mat[0] == "~":
        x0, y0, w, h = CALM[mat[1:]]
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        a = pts[1] - pts[0]
        if n.length < 1e-12 or a.length < 1e-9:
            uv = [((x0 + w / 2) / WIDTH, 1 - (y0 + h / 2) / HEIGHT)] * len(pts)
        else:
            a.normalize()
            b = n.normalized().cross(a)
            us, vs = [p.dot(a) for p in pts], [p.dot(b) for p in pts]
            d = min(density or 120, (w - 2) / max(1e-6, max(us) - min(us)), (h - 2) / max(1e-6, max(vs) - min(vs)))
            ox, oy = (w - (max(us) - min(us)) * d) * m.rng.random(), (h - (max(vs) - min(vs)) * d) * m.rng.random()
            uv = [((x0 + ox + (u - min(us)) * d) / WIDTH, 1 - (y0 + oy + (v - min(vs)) * d) / HEIGHT) for u, v in zip(us, vs)]
        m.face(pts, uv, tone, smooth, normals)
        return
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
    a = V(along) if along is not None else pts[1] - pts[0]
    a = (a - n * a.dot(n)).normalized()
    b = n.cross(a)
    vs = [p.dot(b) for p in pts]
    us = [p.dot(a) for p in pts]
    win = m.window(mat, density or 80, max(vs) - min(vs))
    m.face(pts, [win.uv(u - min(us), v - min(vs)) for u, v in zip(us, vs)], tone, smooth, normals)


def shell(m, rings, mat="~paint", tone=1.0, smooth=60, closed=True, loop=False, density=None, grain="along", skip=()):
    """Skin over rings. They run counter-clockwise when one looks back from the last to the first."""
    if mat[0] != "~":
        return m.loft(rings, mat, density or 80, grain=grain, tone=tone, smooth=smooth, closed=closed, loop=loop, skip=skip)
    rings = [[V(p) for p in r] for r in rings]
    value = tone if callable(tone) else (lambda i, j: tone)
    n, count = len(rings[0]), len(rings)
    for i in range(count if loop else count - 1):
        k = (i + 1) % count
        for j in range(n if closed else n - 1):
            if j in skip:
                continue
            q = (j + 1) % n
            pts, tones = [rings[i][j], rings[i][q], rings[k][q], rings[k][j]], [value(i, j), value(i, q), value(k, q), value(k, j)]
            keep = [a for a in range(4) if (pts[a] - pts[(a + 1) % 4]).length > 1.5e-4]
            if len(keep) >= 3 and (len(keep) == 4 or len({tuple(round(c, 4) for c in pts[a]) for a in keep}) == 3):
                face(m, [pts[a] for a in keep], [tones[a] for a in keep], mat, smooth, density=density)


def lid(m, ring, tone=1.0, mat="~paint", smooth=0, rise=0.0):
    """Closes a ring (counter-clockwise from outside). rise: domed by this much."""
    ring = [V(p) for p in ring]
    c = sum(ring, V()) / len(ring)
    n = V()
    for a, b in zip(ring, ring[1:] + ring[:1]):
        n += (a - c).cross(b - c)
    if rise:
        c = c + n.normalized() * rise
        for a, b in zip(ring, ring[1:] + ring[:1]):
            face(m, [a, b, c], tone, mat, smooth)
        return
    i, j = 0, len(ring) - 1
    while j - i >= 3:
        face(m, [ring[i], ring[i + 1], ring[j - 1], ring[j]], tone, mat, smooth)
        i, j = i + 1, j - 1
    if j - i == 2:
        face(m, [ring[i], ring[i + 1], ring[j]], tone, mat, smooth)


def frames(path, loop=False, up=None):
    """Side and top along a path, carried on without twisting."""
    n = len(path)
    ds = []
    for i in range(n):
        a, b = (path[i - 1], path[(i + 1) % n]) if loop else (path[max(0, i - 1)], path[min(n - 1, i + 1)])
        ds.append(unit(b - a))
    d = ds[0]
    u = V(up) if up is not None else (UP if abs(d.z) < .9 else V((0, 1, 0)))
    side = unit(u.cross(d), (1, 0, 0))
    out = []
    for i in range(n):
        side = unit(side - ds[i] * side.dot(ds[i]), (1, 0, 0))
        out.append([side.copy(), ds[i].cross(side).normalized()])
    if loop:                                    # share out what is left over, so that the ends meet
        s, t = out[0]
        last = unit(out[-1][0] - ds[0] * out[-1][0].dot(ds[0]))
        a = math.atan2(last.dot(t), last.dot(s))
        for i in range(n):
            k = -a * i / n
            s, t = out[i]
            out[i] = [s * math.cos(k) + t * math.sin(k), t * math.cos(k) - s * math.sin(k)]
    return out


def tube(m, path, r, sides=8, mat="~paint", tone=1.0, smooth=70, caps=(True, True), loop=False, up=None, sect=None, start=.5, density=None, dome=0.0):
    """A pipe or bent bar. r: radius, or one per point. sect: outline [(side, top)] in place of a circle, times r."""
    path = [V(p) for p in path]
    r = [r] * len(path) if isinstance(r, (int, float)) else r
    o = sect or [(math.cos((j + start) / sides * TAU), math.sin((j + start) / sides * TAU)) for j in range(sides)]
    rings = [[p + s * x * q + t * y * q for x, y in o] for p, q, (s, t) in zip(path, r, frames(path, loop, up))]
    shell(m, rings, mat, tone, smooth, True, loop, density)
    if not loop:
        t = tone if callable(tone) else (lambda i, j: tone)
        if caps[0]:
            lid(m, rings[0][::-1], t(0, 0), mat, rise=dome, smooth=smooth if dome else 0)
        if caps[1]:
            lid(m, rings[-1], t(len(path) - 1, 0), mat, rise=dome, smooth=smooth if dome else 0)
    return rings


def curve(pts, per=4, loop=False):
    """A soft line through the points (any number of coordinates)."""
    pts = [tuple(p) for p in pts]
    n, out = len(pts), []
    for i in range(n if loop else n - 1):
        if loop:
            a, b, c, d = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        else:
            b, c = pts[i], pts[i + 1]
            a = pts[i - 1] if i else tuple(2 * x - y for x, y in zip(b, c))
            d = pts[i + 2] if i + 2 < n else tuple(2 * x - y for x, y in zip(c, b))
        for k in range(per):
            t = k / per
            out.append(tuple(.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3) for p, q, r, s in zip(a, b, c, d)))
    return out if loop else out + [pts[-1]]


def turned(m, prof, sides=16, mat="~paint", tone=1.0, smooth=42, centre=(0, 0, 0), shape=None, caps=(False, False), density=None, grain="around", start=.5):
    """Turned things. prof: (radius, height) from below, outside up. shape: function (angle, ring) -> factor."""
    cx, cy, cz = centre
    rings = []
    for i, (r, z) in enumerate(prof):
        ring = []
        for j in range(sides):
            a = (j + start) / sides * TAU
            q = max(r, 1e-6) * (shape(a, i) if shape else 1)
            ring.append(V((cx + math.cos(a) * q, cy + math.sin(a) * q, cz + z)))
        rings.append(ring)
    shell(m, rings, mat, tone, smooth, density=density, grain=grain)
    t = tone if callable(tone) else (lambda i, j: tone)
    if caps[0]:
        lid(m, rings[0][::-1], t(0, 0), mat)
    if caps[1]:
        lid(m, rings[-1], t(len(prof) - 1, 0), mat)
    return rings


def block(m, lo, hi, bevel=.004, mat="~paint", tone=1.0, along=None, skip="", density=None, smooth=50, ends=None):
    """A box with broken edges that catch the light. skip: sides without a face (l r f b d t). tone may be a
    function of the place."""
    lo, hi = V(lo), V(hi)
    b = min(bevel, min(hi[k] - lo[k] for k in range(3)) * .45)
    size = hi - lo
    main = max(range(3), key=lambda k: size[k]) if along is None else along
    value = tone if callable(tone) else (lambda p: tone)
    P = {}
    for s in ((a, c, d) for a in (0, 1) for c in (0, 1) for d in (0, 1)):
        for k in range(3):                      # the corner point that lies in the plane across axis k
            p = V([(hi[q] - (0 if q == k else b)) if s[q] else (lo[q] + (0 if q == k else b)) for q in range(3)])
            P[s, k] = p
    names = {(0, 0): "l", (0, 1): "r", (1, 0): "f", (1, 1): "b", (2, 0): "d", (2, 1): "t"}
    wins = {}

    def put(pts, axis, grain):
        pts = [V(p) for p in pts]
        tones = [value(p) for p in pts]
        if mat[0] == "~":
            face(m, pts, tones, mat, smooth, density=density)
            return
        u, v = grain, 3 - axis - grain
        key = (axis, grain)
        if key not in wins:
            wins[key] = m.window(mat, density or 80, size[v])
        w = wins[key]
        m.face(pts, [w.uv(p[u] - lo[u], p[v] - lo[v]) for p in pts], tones, smooth)

    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        for side in (0, 1):
            if names[axis, side] in skip:
                continue
            c = []
            for a, e in ((0, 0), (1, 0), (1, 1), (0, 1)):
                s = [0, 0, 0]
                s[axis], s[u], s[v] = side, a, e
                c.append(P[tuple(s), axis])
            g = main if main != axis else u
            put(c if side else c[::-1], axis, g)
    for axis in range(3):                       # the twelve edges run along `axis`
        u, v = (axis + 1) % 3, (axis + 2) % 3
        for a in (0, 1):
            for e in (0, 1):
                s0, s1 = [0, 0, 0], [0, 0, 0]
                s0[axis], s1[axis] = 0, 1
                s0[u] = s1[u] = a
                s0[v] = s1[v] = e
                if names[u, a] in skip or names[v, e] in skip:
                    continue
                q = [P[tuple(s0), u], P[tuple(s1), u], P[tuple(s1), v], P[tuple(s0), v]]
                n = (q[1] - q[0]).cross(q[2] - q[0])
                out = V((0, 0, 0))
                out[u], out[v] = (1 if a else -1), (1 if e else -1)
                put(q if n.dot(out) > 0 else q[::-1], u, axis)
    for s in ((a, c, d) for a in (0, 1) for c in (0, 1) for d in (0, 1)):
        if any(names[k, s[k]] in skip for k in range(3)):
            continue
        q = [P[s, 0], P[s, 1], P[s, 2]]
        n = (q[1] - q[0]).cross(q[2] - q[0])
        out = V([1 if c else -1 for c in s])
        put(q if n.dot(out) > 0 else q[::-1], 2, main if main != 2 else 0)


def plate(m, outline, y0, y1, bevel=.004, mat="~paint", tone=1.0, along=(1, 0, 0), density=None, smooth=40, back=True, side=1.0, holes=()):
    """A plate cut out along `outline` [(x, z)], counter-clockwise seen from the front (-Y). y0 is the front."""
    def inset(o, b):
        n, out = len(o), []
        for i in range(n):
            a, p, c = V((*o[i - 1], 0)), V((*o[i], 0)), V((*o[(i + 1) % n], 0))
            e, f = unit(p - a), unit(c - p)
            na, nb = V((-e.y, e.x, 0)), V((-f.y, f.x, 0))
            k = na + nb
            k = k / max(.35, k.length_squared / 2) if k.length > 1e-6 else na
            out.append((p.x + k.x * b, p.y + k.y * b))
        return out
    loops = [list(outline)] + [list(h) for h in holes]
    fronts = [inset(o, bevel) for o in loops]
    flat = [p for f in fronts for p in f]
    tris = tessellate_polygon([[V((x, z, 0)) for x, z in f] for f in fronts])
    value = tone if callable(tone) else (lambda x, z: tone)
    xs, zs = [p[0] for p in outline], [p[1] for p in outline]
    w = None if mat[0] == "~" else m.window(mat, density or 80, (max(zs) - min(zs)) if abs(along[0]) > .5 else max(xs) - min(xs))

    def uv(x, z):
        return w.uv(x - min(xs), z - min(zs)) if abs(along[0]) > .5 else w.uv(z - min(zs), x - min(xs))

    def put(q, tones, sm=smooth, front=True):
        q = [V(p) for p in q]
        if w is None:
            face(m, q, tones, mat, sm, density=density)
        else:
            m.face(q, [uv(p.x, p.z + (0 if front else (p.y - y0))) for p in q], tones, sm)

    for t in tris:
        a, b, c = (flat[i] for i in t)
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-8:
            continue
        q = [a, b, c] if area > 0 else [a, c, b]
        put([(x, y0, z) for x, z in q], [value(x, z) for x, z in q])
        if back:
            put([(x, y1, z) for x, z in q[::-1]], [value(x, z) for x, z in q[::-1]])
    for o, f in zip(loops, fronts):
        n = len(o)
        for i in range(n):
            j = (i + 1) % n
            (ax, az), (bx, bz), (cx, cz), (dx, dz) = o[i], o[j], f[j], f[i]
            ta, tb = value(ax, az), value(bx, bz)
            put([(ax, y0 + bevel, az), (bx, y0 + bevel, bz), (cx, y0, cz), (dx, y0, dz)], [ta, tb, tb, ta], front=False)
            ta, tb = mul(ta, side), mul(tb, side)
            e = y1 - (bevel if back else 0)
            put([(ax, e, az), (bx, e, bz), (bx, y0 + bevel, bz), (ax, y0 + bevel, az)], [ta, tb, tb, ta], front=False)
            if back:
                put([(dx, y1, dz), (cx, y1, cz), (bx, e, bz), (ax, e, az)], [ta, tb, tb, ta], front=False)


def apart(pts, least=3e-4):
    return all((p - q).length > least for i, p in enumerate(pts) for q in pts[:i])


def letters(text, size=.1, spread=1.0, fine=2, bold=0.0):
    """Faces of a line of text: list of polygons [(x, z)], and its width."""
    c = bpy.data.curves.new("text", "FONT")
    c.body, c.size, c.resolution_u, c.space_character = text, size, fine, spread
    c.offset = bold * size
    o = bpy.data.objects.new("text", c)
    bpy.context.scene.collection.objects.link(o)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    vs = [(v.co.x, v.co.y) for v in me.vertices]
    out = []
    for p in me.polygons:
        q = [vs[i] for i in p.vertices]
        area = sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(q, q[1:] + q[:1]))
        if abs(area) > 1e-9:
            out.append(q if area > 0 else q[::-1])
    o.to_mesh_clear()
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(c)
    xs = [x for q in out for x, _ in q] or [0]
    return [[(x - min(xs), z) for x, z in q] for q in out], max(xs) - min(xs)


def write(m, text, x, y, z, size, tone, right=1, centre=False, back=False, mat="~paint", width=None, bold=0.0):
    """Painted letters on a face that looks to -Y (back: to +Y). x, z: lower left corner, or middle."""
    polys, w = letters(text, size, bold=bold)
    k = min(1, width / w) if width else 1
    w *= k
    x0 = x - w / 2 if centre else x
    for q in polys:
        pts = [(x0 + a * k, y, z + b) for a, b in q] if not back else [(2 * x - (x0 + a * k) if centre else x - a * k, y, z + b) for a, b in q]
        keep = [V(p) for p in pts]
        if len(keep) > 4:
            for i in range(1, len(keep) - 1):
                if (keep[i] - keep[0]).cross(keep[i + 1] - keep[0]).length > 1e-7 and apart([keep[0], keep[i], keep[i + 1]]):
                    face(m, [keep[0], keep[i], keep[i + 1]], tone, mat)
        elif (keep[1] - keep[0]).cross(keep[2] - keep[0]).length > 1e-7 and apart(keep):
            face(m, keep, tone, mat)
    return w


# ---- sculpture -----------------------------------------------------------------------------------

class Clay:
    """A field of distances on a grid. Lumps are added with a soft seam (k metres), and cut away the same way."""

    def __init__(self, lo, hi, h):
        self.lo, self.h = np.array(lo, float), h
        self.n = [int(math.ceil((b - a) / h)) + 1 for a, b in zip(lo, hi)]
        self.d = np.full(self.n, 1.0, np.float32)
        self.ax = [self.lo[k] + np.arange(self.n[k]) * h for k in range(3)]

    def near(self, lo, hi):
        """Part of the grid, as slices, and the places in it."""
        s = []
        for k in range(3):
            a = max(0, int((lo[k] - self.lo[k]) / self.h) - 1)
            b = min(self.n[k], int((hi[k] - self.lo[k]) / self.h) + 3)
            s.append(slice(min(a, b), b))
        return tuple(s), np.meshgrid(*(self.ax[k][s[k]] for k in range(3)), indexing="ij")

    def join(self, where, d, k, cut=False, paint=None):
        old = self.d[where]
        if cut:
            a, b = -old, d
        else:
            a, b = old, d
        h = np.clip(.5 + .5 * (a - b) / max(k, 1e-6), 0, 1)
        new = a * (1 - h) + b * h - k * h * (1 - h)
        self.d[where] = -new if cut else new

    def ball(self, c, r, k=.02, turn=None, cut=False, mirror=False):
        """Ellipsoid. turn: a 3x3 matrix whose columns are its axes."""
        r = np.array((r, r, r) if isinstance(r, (int, float)) else r, float)
        for s in ((1, -1) if mirror else (1,)):
            q = np.array((c[0] * s, c[1], c[2]), float)
            R = r.max() + k * 1.5 + self.h * 3
            w, (x, y, z) = self.near(q - R, q + R)
            if not x.size:
                continue
            p = [x - q[0], y - q[1], z - q[2]]
            if turn is not None:
                t = np.array(turn, float)
                if s < 0:
                    t = t * np.array([[-1], [1], [1]])
                p = [p[0] * t[0, a] + p[1] * t[1, a] + p[2] * t[2, a] for a in range(3)]
            a = np.sqrt(sum((p[i] / r[i]) ** 2 for i in range(3)))
            b = np.sqrt(sum((p[i] / r[i] ** 2) ** 2 for i in range(3)))
            self.join(w, a * (a - 1) / np.maximum(b, 1e-6), k, cut)

    def limb(self, path, r, k=.02, cut=False, mirror=False, flat=None):
        """Round cones through the points. flat: (direction, factor) squeezes it across that direction."""
        r = [r] * len(path) if isinstance(r, (int, float)) else list(r)
        for s in ((1, -1) if mirror else (1,)):
            pts = [np.array((p[0] * s, p[1], p[2]), float) for p in path]
            R = max(r) * (flat[1] if flat and flat[1] > 1 else 1) + k * 1.5 + self.h * 3
            w, (x, y, z) = self.near(np.min(pts, 0) - R, np.max(pts, 0) + R)
            if not x.size:
                continue
            best = None
            for a, b, ra, rb in zip(pts, pts[1:], r, r[1:]):
                e = b - a
                t = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1] + (z - a[2]) * e[2]) / max(1e-9, e @ e), 0, 1)
                dx, dy, dz = x - a[0] - e[0] * t, y - a[1] - e[1] * t, z - a[2] - e[2] * t
                if flat:
                    f = np.array(flat[0], float) * (np.array((s, 1, 1)))
                    f /= np.linalg.norm(f)
                    o = dx * f[0] + dy * f[1] + dz * f[2]
                    dx, dy, dz = dx + f[0] * o * (flat[1] - 1), dy + f[1] * o * (flat[1] - 1), dz + f[2] * o * (flat[1] - 1)
                d = np.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t)
                best = d if best is None else np.minimum(best, d)
            self.join(w, best, k, cut)

    def box(self, c, half, k=.01, round_=.01, cut=False, turn=None, mirror=False):
        for s in ((1, -1) if mirror else (1,)):
            q = np.array((c[0] * s, c[1], c[2]), float)
            R = np.linalg.norm(half) + k * 1.5 + self.h * 3
            w, (x, y, z) = self.near(q - R, q + R)
            if not x.size:
                continue
            p = [x - q[0], y - q[1], z - q[2]]
            if turn is not None:
                t = np.array(turn, float)
                if s < 0:
                    t = t * np.array([[-1], [1], [1]])
                p = [p[0] * t[0, a] + p[1] * t[1, a] + p[2] * t[2, a] for a in range(3)]
            e = [np.abs(p[i]) - (half[i] - round_) for i in range(3)]
            d = np.sqrt(sum(np.maximum(a, 0) ** 2 for a in e)) + np.minimum(np.maximum(np.maximum(e[0], e[1]), e[2]), 0) - round_
            self.join(w, d, k, cut)

    def soften(self, times=1):
        d = self.d
        for _ in range(times):
            q = d.copy()
            for ax in range(3):
                q = .25 * np.roll(q, 1, ax) + .5 * q + .25 * np.roll(q, -1, ax)
            d = q
        self.d = d

    def at(self, p, field=None):
        """Values of the field at places (n, 3)."""
        f = self.d if field is None else field
        g = np.clip((p - self.lo) / self.h, 0, np.array(self.n) - 1.001)
        i = g.astype(int)
        t = g - i
        v = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    v = v + f[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2])
        return v

    def slope(self, p):
        e = self.h * .9
        g = np.stack([self.at(p + np.eye(3)[k] * e) - self.at(p - np.eye(3)[k] * e) for k in range(3)], 1)
        return g / np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]

    def skin(self):
        """Corners and triangles of the surface. Every cube of the grid is cut into six tetrahedra, which makes a
        skin without any place where more than two faces meet."""
        d = self.d
        d[0], d[-1], d[:, 0], d[:, -1], d[:, :, 0], d[:, :, -1] = (1,) * 6
        d = np.where(np.abs(d) < self.h * .02, np.where(d < 0, -1, 1) * self.h * .02, d)
        nx, ny, nz = self.n
        inside = d < 0
        cells = np.zeros((nx - 1, ny - 1, nz - 1), int)
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    cells += inside[a:nx - 1 + a, b:ny - 1 + b, c:nz - 1 + c]
        idx = np.argwhere((cells > 0) & (cells < 8))
        flat = lambda i, j, k: (i * ny + j) * nz + k
        corner = np.stack([flat(idx[:, 0] + (q & 1), idx[:, 1] + (q >> 1 & 1), idx[:, 2] + (q >> 2 & 1)) for q in range(8)], 1)
        tets = np.concatenate([corner[:, t] for t in ((0, 1, 3, 7), (0, 3, 2, 7), (0, 2, 6, 7), (0, 6, 4, 7), (0, 4, 5, 7), (0, 5, 1, 7))])
        val = d.ravel()
        at = lambda g: np.stack([g // (ny * nz), g // nz % ny, g % nz], -1).astype(float)
        ins = val[tets] < 0
        n = ins.sum(1)
        order = np.argsort(~ins, axis=1, kind="stable")                 # the ones inside come first
        t = np.take_along_axis(tets, order, 1)
        tris = []
        one, two, three = t[n == 1], t[n == 2], t[n == 3]
        tris.append(np.stack([one[:, [0, 1]], one[:, [0, 2]], one[:, [0, 3]]], 1))
        tris.append(np.stack([three[:, [0, 3]], three[:, [1, 3]], three[:, [2, 3]]], 1))
        tris.append(np.stack([two[:, [0, 2]], two[:, [0, 3]], two[:, [1, 3]]], 1))
        tris.append(np.stack([two[:, [0, 2]], two[:, [1, 3]], two[:, [1, 2]]], 1))
        e = np.concatenate(tris)                                         # (triangle, corner, two ends of the edge: inside, outside)
        p = (at(e[..., 0]) + at(e[..., 1])) / 2
        nrm = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        way = (at(e[..., 1]) - at(e[..., 0])).sum(1)
        turn = (nrm * way).sum(1) < 0
        e[turn] = e[turn][:, ::-1]
        key = np.minimum(e[..., 0], e[..., 1]) * (nx * ny * nz) + np.maximum(e[..., 0], e[..., 1])
        uniq, number = np.unique(key.ravel(), return_inverse=True)
        a, b = uniq // (nx * ny * nz), uniq % (nx * ny * nz)
        va, vb = val[a], val[b]
        co = self.lo + (at(a) + (at(b) - at(a)) * (va / (va - vb))[:, None]) * self.h
        return co, number.reshape(-1, 3)

    def thin(self, count, keep=None):
        """The surface with about `count` triangles: corners and triangles. keep: function of the places -> 0 to 1,
        where the fine form matters most."""
        co, quads = self.skin()
        me = bpy.data.meshes.new("clay")
        me.from_pydata(co.tolist(), [], quads.tolist())
        ob = bpy.data.objects.new("clay", me)
        bpy.context.scene.collection.objects.link(ob)
        mod = ob.modifiers.new("thin", "DECIMATE")
        mod.ratio = count / len(quads)
        if keep:
            g = ob.vertex_groups.new(name="keep")
            w = np.round(np.clip(keep(co), 0, 1), 1)
            for k in np.unique(w):
                if k > 0:
                    g.add(np.nonzero(w == k)[0].tolist(), float(k), "REPLACE")
            mod.vertex_group, mod.invert_vertex_group, mod.vertex_group_factor = "keep", True, 1.0
        done = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        done.calc_loop_triangles()
        v = np.array([p.co[:] for p in done.vertices])
        f = np.array([t.vertices[:] for t in done.loop_triangles])
        ob.to_mesh_clear()
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
        return v, f

    def put(self, m, count, material="stone", tone=1.0, density=70, fine=.75, hollow=(.008, .02, .05), dark=.62, edge=.25, floor=None, keep=None):
        """Bring the surface into the model. fine: how much of the light comes from the fine form (the rest from
        the thinned one); hollow: how far hollows are looked for; dark: how dark they get; edge: how much paler
        ridges are. tone: number, colour, or function (place, direction) -> colour. floor: drop faces below."""
        v, f = self.thin(count, keep)
        n = self.slope(v)
        a, b, c = (v[f[:, i]] for i in range(3))
        flat = np.cross(b - a, c - a)
        good = np.linalg.norm(flat, axis=1) > 4e-8
        if floor is not None:
            good &= ~((v[f][:, :, 2] < floor).all(1))
        own = np.zeros_like(v)
        for i in range(3):
            np.add.at(own, f[:, i], flat)
        own /= np.maximum(np.linalg.norm(own, axis=1), 1e-12)[:, None]
        light = n * fine + own * (1 - fine)
        light /= np.maximum(np.linalg.norm(light, axis=1), 1e-12)[:, None]
        open_ = np.ones(len(v))
        for d in hollow:
            open_ -= np.clip(1 - self.at(v + n * d) / d, 0, 1) * dark / len(hollow)
        ridge = np.clip(-self.at(v - n * .008) / .008, 0, 1)        # a ridge is thin: the field is less deep below it
        open_ *= 1 + edge * (1 - ridge)
        value = tone if callable(tone) else (lambda p, q: tone)
        cols = [tuple(min(1, max(0, k * o)) for k in rgb(value(V(p), V(q)))) for p, q, o in zip(v, n, open_)]
        lo, hi = v.min(0), v.max(0)
        size = hi - lo
        wins = {}
        seen = set()
        for t, ok, fl in zip(f, good, flat):
            if not ok:
                continue
            key3 = [tuple(np.round(v[i], 4)) for i in t]
            if len(set(key3)) < 3:
                continue
            fl = fl / np.linalg.norm(fl)
            k = int(np.argmax(np.abs(fl)))
            u, w = {0: (1, 2), 1: (0, 2), 2: (0, 1)}[k]
            key = (k, fl[k] > 0)
            if key not in wins:
                wins[key] = m.window(material, density, float(min(size[w], STRIPS[material][1] / density / 3.2)))
            win = wins[key]
            lim = win.height / win.density
            vs = [v[i][w] - lo[w] for i in t]
            base = math.floor(min(vs) / lim) * lim if lim < size[w] else 0
            m.face([V(v[i]) for i in t], [win.uv(float(v[i][u] - lo[u]) + 4, float(min(lim, vs[q] - base))) for q, i in enumerate(t)], [cols[i] for i in t], 0, [V(light[i]) for i in t])


def plank(m, size, mat="staves", tone=1.0, density=200, segs=7, bevel=.005, bow=0.0, grey=.55, worn=.12):
    """A slat along x around (0, 0, 0): size (length, width, thickness). Long sides in pieces, so that its ends can go grey, its
    edges light and its top uneven in tone. Every slat has its own place on the picture. bow: rise of the middle."""
    l, w, h = size
    b = min(bevel, w * .3, h * .3)
    o = [(w / 2 - b, -h / 2), (w / 2, -h / 2 + b), (w / 2, h / 2 - b), (w / 2 - b, h / 2), (-w / 2 + b, h / 2), (-w / 2, h / 2 - b), (-w / 2, -h / 2 + b), (-w / 2 + b, -h / 2)]
    xs = [-l / 2, -l / 2 + min(.05, l * .1)] + [l * (-.5 + (i + 1) / (segs - 1)) for i in range(segs - 2)] + [l / 2 - min(.05, l * .1), l / 2]
    xs = sorted(set(round(x, 5) for x in xs))
    seed = m.rng.randrange(1000)

    def value(x, k):
        y, z = o[k]
        end = step(l / 2 - .16, l / 2, abs(x) + .05 * (noise(x * 9, k, 0, seed) - .5))
        c = mul(tone, .82 + .34 * rough(x * 3.1, k * .6, 0, seed))
        c = mix(c, mul(sum(rgb(c)) / 3, (1.02, 1.0, .96)), grey * (.25 + .75 * end))          # sun and rain take the colour out, first at the ends
        c = mul(c, (1 - .35 * end) * (1 if z > 0 else .62))
        return mul(c, 1 + worn * (k in (2, 3, 4, 5)) * noise(x * 7, k, 3, seed) * 2)
    rings = [[V((x, y, z + bow * (1 - (2 * x / l) ** 2))) for y, z in o] for x in xs]
    wide = [m.window(mat, density, max(.012, (V((0, *o[(k + 1) % 8])) - V((0, *o[k]))).length)) for k in range(8)]
    for i in range(len(xs) - 1):
        for k in range(8):
            q = (k + 1) % 8
            d = (V((0, *o[q])) - V((0, *o[k]))).length
            pts = [rings[i][k], rings[i][q], rings[i + 1][q], rings[i + 1][k]]
            uv = [wide[k].uv(x - xs[0], s) for x, s in ((xs[i], 0), (xs[i], d), (xs[i + 1], d), (xs[i + 1], 0))]
            m.face(pts, uv, [value(xs[i], k), value(xs[i], q), value(xs[i + 1], q), value(xs[i + 1], k)], 50)
    lid(m, rings[0][::-1], mul(value(xs[0], 3), .55))
    lid(m, rings[-1], mul(value(xs[-1], 3), .55))


def weave(m, rings, tone=1.0, inner=None, density=240, rows_per=1):
    """Basket work: every step between two rings is one band of the picture `wicker`, light and dark by turns, as the rods
    go over and under the stakes. rings: counter-clockwise, from below. inner: how far the inside lies behind, in metres."""
    rings = [[V(p) for p in r] for r in rings]
    n = len(rings[0])
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        high = sum((b[j] - a[j]).length for j in range(n)) / n
        for back in ((False, True) if inner else (False,)):
            win = m.window("wicker", density, high)
            u = 0
            for j in range(n):
                q = (j + 1) % n
                l = (a[q] - a[j]).length
                pts = [a[j], a[q], b[q], b[j]]
                uv = [win.uv(u, 0), win.uv(u + l, 0), win.uv(u + l, high), win.uv(u, high)]
                k = lambda c: (1.12 if (c + i) % 2 else .66) * (.9 + .2 * noise(c * .7, i, 0, 3))
                t = [mul(tone, k(j)), mul(tone, k(q)), mul(tone, k(q) * .92), mul(tone, k(j) * .92)]
                if back:
                    c = sum(a, V()) / n
                    pts = [p + unit(V((c.x - p.x, c.y - p.y, 0))) * inner for p in pts]
                    m.face(pts[::-1], uv[::-1], [mul(x, .55) for x in t[::-1]], 40)
                else:
                    m.face(pts, uv, t, 40)
                u += l


# ---- leaves and blossoms -------------------------------------------------------------------------

def cell_uv(name, number, x, y):
    cx, cy, n = CELLS[name][number]
    return ((cx + .5 + (n - 1) * x) / WIDTH, 1 - (LEAVES_TOP + cy + .5 + (n - 1) * y) / HEIGHT)


def round_leaf(m, foot, grow, face_, size, tone, light, cup=.22, droop=.0):
    """A round leaf (the cabbage picture, small): two halves folded along the middle rib."""
    g = unit(grow)
    s = unit(g.cross(V(face_)), (1, 0, 0))
    o = s.cross(g)
    if o.dot(V(face_)) < 0:
        s, o = -s, -o
    foot = V(foot)
    w = size * .5
    a, b = foot, foot + g * size - o * size * droop
    up = o * size * cup
    L0, L1, R0, R1 = a - s * w + up, b - s * w + up, a + s * w + up, b + s * w + up
    for pts, xs in (((L0, a, b, L1), (.02, .5, .5, .02)), ((a, R0, R1, b), (.5, .98, .98, .5))):
        uv = [cell_uv("crop", 0, x, y) for x, y in zip(xs, (.985, .985, .015, .015))]
        n = unit(light)
        t = tone if isinstance(tone, list) else [tone, tone, mul(tone, 1.25), mul(tone, 1.25)]
        m.face(list(pts), uv, t, 0, [n] * 4)


def umbel(m, at, face_, r, tone, light, cup=.3, petals=6, rng=None):
    """A head of small blossoms: a cut-out picture in the middle, single petals around and on top of it."""
    rng = rng or m.rng
    f = unit(face_)
    s = unit(f.cross(V((.2, .9, .1))))
    u = s.cross(f)
    turn = rng.random() * TAU
    s, u = s * math.cos(turn) + u * math.sin(turn), u * math.cos(turn) - s * math.sin(turn)
    at = V(at)
    x0, y0, half = .872, .624, .112
    uv = lambda p, q: cell_uv("wisp", 0, x0 + p * half, y0 + q * half)
    ring = [(at + (s * a + u * b) * r - f * r * cup, uv(a, -b)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    n = unit(light)
    for p, q in zip(ring, ring[1:] + ring[:1]):
        m.face([p[0], q[0], at], [p[1], q[1], uv(0, 0)], [mul(tone, .9), mul(tone, .9), tone], 0, [n] * 3)
    for i in range(petals):
        a = TAU * (i + rng.random() * .7) / max(1, petals)
        d = s * math.cos(a) + u * math.sin(a)
        c = at + d * r * rng.uniform(.45, .95) - f * r * cup * rng.uniform(.0, .9) + f * r * .10
        w = r * rng.uniform(.28, .42)
        k = unit(d + f * rng.uniform(-.4, .9) + s * rng.uniform(-.5, .5))
        e = unit(k.cross(f + d * .3), (1, 0, 0))
        b = c - f * w * .22                     # blunt petals, wider in front than behind
        q = [b - e * w * .24, b + e * w * .24, c + k * w * .74 + e * w * .36, c + k * w * .74 - e * w * .36]
        t = mul(tone, rng.uniform(.8, 1.05))
        t = tuple(min(1, x) for x in t)
        face(m, q, [mul(t, .30), mul(t, .30), mul(t, .44), mul(t, .40)], "~paint", 0, [n] * 4)


# ---- age ------------------------------------------------------------------------------------------

def weather(m, seed=1, vary=.30, scale=5.0, dust=.12, high=.35, dirt=(.30, .27, .22), drip=0.0, only=None):
    """Nothing in the street has one even colour: soft patches, splashing water and dust near the ground, drips."""
    for f in m.faces:
        if only and not only(f):
            continue
        out = []
        for p, t in zip(f.points, f.tones):
            k = 1 - vary / 2 + vary * rough(p.x * scale, p.y * scale, p.z * scale, seed)
            if drip:
                k *= 1 - drip * step(.52, .80, noise(p.x * 23, p.y * 23, p.z * 2.5, seed + 3))
            c = mul(t, k)
            if dust:
                c = mix(c, dirt, dust * step(high, 0, p.z) * (.5 + noise(p.x * 9, p.y * 9, p.z * 9, seed + 7)))
            out.append(tuple(min(1.0, max(0.0, x)) for x in c))
        f.tones = out


def spiral(cx, cz, r0, r1, a0, turn, n, y=0.0):
    """Points of a spiral in the plane X-Z. Angles in degrees; turn > 0 runs counter-clockwise seen from the front."""
    return [(cx + math.cos(math.radians(a0 + turn * i / n)) * (r0 + (r1 - r0) * i / n), y, cz + math.sin(math.radians(a0 + turn * i / n)) * (r0 + (r1 - r0) * i / n)) for i in range(n + 1)]


def bar(w, t):
    """Outline of a flat bar: w to the side, t upwards (for tube, with r = 1)."""
    return [(w / 2, -t / 2), (w / 2, t / 2), (-w / 2, t / 2), (-w / 2, -t / 2)]


def ball(m, c, r, tone=1.0, mat="~paint", sides=10, rows=5, flat=1.0, half=False):
    """A round knob."""
    lo = 0 if half else -90
    prof = [(math.cos(math.radians(lo + (90 - lo) * i / rows)) * r, math.sin(math.radians(lo + (90 - lo) * i / rows)) * r * flat) for i in range(rows + 1)]
    prof = [(max(q, .0006), z) for q, z in prof]
    turned(m, prof, sides, mat, tone, 80, c, caps=(not half, True))

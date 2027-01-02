# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Bodies that are fused from simple muscles, and cloth that really hangs (Blender's cloth simulation).

fuse()   joins closed shapes into one soft skin (limbs grow out of the trunk, no ball at the shoulder)
drape()  lets a garment fall over a body. The result is kept in real_laden_tuch.npz and only computed
         again when the garment changes: a simulation takes up to half a minute.
Put.cloth() makes it light: few triangles, but the normals and the dark valleys of the fine cloth.
"""

import hashlib
import math
import os
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

V = Vector
TAU = math.tau
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "real_laden_tuch.npz")
_store = None


# ---- simple closed shapes: (points, faces) --------------------------------------------------------------

def soft(pts, k=3):
    pts = [V(p) for p in pts]
    if len(pts) < 3:
        return pts
    out = []
    g = lambda i: pts[i] if 0 <= i < len(pts) else (pts[0] * 2 - pts[1] if i < 0 else pts[-1] * 2 - pts[-2])
    for i in range(len(pts) - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for j in range(k):
            t = j / k
            out.append((b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    return out + [pts[-1]]


def loft(rings):
    """Closed body over rings with the same number of points (counter-clockwise from the last ring)."""
    n = len(rings[0])
    v = [p for r in rings for p in r]
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)]
    for ring, flip in ((0, True), (len(rings) - 1, False)):
        v.append(sum(rings[ring], V()) / n)
        c = len(v) - 1
        for j in range(n):
            a, b = ring * n + j, ring * n + (j + 1) % n
            f.append((b, a, c) if flip else (a, b, c))
    return v, f


def chain(pts, radii, n=16, k=3, grow=0.0, flat=1.0, up=(0, 1, 0)):
    """A limb: round ends, soft line, radii along it."""
    line = soft(pts, k)
    rr = [p.x + grow for p in soft([(r, 0, 0) for r in radii], k)] if len(radii) > 2 else [radii[0] + grow + (radii[-1] - radii[0]) * i / (len(line) - 1) for i in range(len(line))]
    rings = []
    def ring(c, d, r):
        u = V(up)
        s = d.cross(u)
        s = s.normalized() if s.length > 1e-4 else V((1, 0, 0))
        t = s.cross(d).normalized()
        return [c + s * math.cos(TAU * j / n) * r + t * math.sin(TAU * j / n) * r * flat for j in range(n)]
    d0, d1 = (line[1] - line[0]).normalized(), (line[-1] - line[-2]).normalized()
    for a in (80, 55, 28):
        rings.append(ring(line[0] - d0 * rr[0] * math.sin(math.radians(a)), d0, rr[0] * math.cos(math.radians(a))))
    for i, p in enumerate(line):
        rings.append(ring(p, (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized(), rr[i]))
    for a in (28, 55, 80):
        rings.append(ring(line[-1] + d1 * rr[-1] * math.sin(math.radians(a)), d1, rr[-1] * math.cos(math.radians(a))))
    return fix(loft(rings))


def ball(c, r, n=16, m=10):
    rx, ry, rz = r if isinstance(r, tuple) else (r,) * 3
    c = V(c)
    return fix(loft([[c + V((math.cos(TAU * j / n) * rx * math.sin(a), math.sin(TAU * j / n) * ry * math.sin(a), -rz * math.cos(a))) for j in range(n)] for a in (math.pi * (i + .3) / (m - .4) for i in range(m))]))


def volume(v, f):
    return sum(v[q[0]].cross(v[q[i]]).dot(v[q[i + 1]]) for q in f for i in range(1, len(q) - 1))


def fix(s):
    v, f = s
    return (v, [q[::-1] for q in f]) if volume(v, f) < 0 else s


# ---- meshes in Blender -----------------------------------------------------------------------------------

def _object(v, f, name="tuch"):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in v], [], [tuple(int(i) for i in q) for q in f])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _drop(ob):
    me = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)


def _read(ob):
    """(points, faces) after all modifiers."""
    bpy.context.view_layer.update()
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", v)
    f = [tuple(p.vertices) for p in me.polygons]
    e.to_mesh_clear()
    return v.reshape(-1, 3), f


def fuse(shapes, voxel=.010, smooth=6, target=None):
    """One skin around all shapes."""
    v, f = [], []
    for a, b in shapes:
        f += [tuple(i + len(v) for i in q) for q in b]
        v += list(a)
    ob = _object(v, f)
    r = ob.modifiers.new("r", "REMESH")
    r.mode, r.voxel_size, r.adaptivity = "VOXEL", voxel, 0
    if smooth:
        s = ob.modifiers.new("s", "SMOOTH")
        s.factor, s.iterations = .5, smooth
    if target:
        t = ob.modifiers.new("t", "TRIANGULATE")
        d = ob.modifiers.new("d", "DECIMATE")
        d.ratio = 1
        n = len(_read(ob)[1])
        d.ratio = min(1, target / n)
    out = _read(ob)
    _drop(ob)
    p = [V(q) for q in out[0]]
    if volume(p, out[1]) < 0:
        out = out[0], [q[::-1] for q in out[1]]
    return out


def cut(mesh, planes):
    """Clean cuts. planes: (point, normal, where): what lies on the side of the normal goes, as far as where(centre of face) says."""
    v, f = mesh
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in v]
    for q in f:
        bm.faces.new([vs[i] for i in q])
    for point, normal, where in planes:
        normal = V(normal).normalized()
        faces = [q for q in bm.faces if where is None or where(q.calc_center_median())]
        geom = faces + list({e for q in faces for e in q.edges}) + list({w for q in faces for w in q.verts})
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=V(point), plane_no=normal, dist=.0008)
        gone = [q for q in bm.faces if (q.calc_center_median() - V(point)).dot(normal) > 1e-5 and (where is None or where(q.calc_center_median()))]
        bmesh.ops.delete(bm, geom=gone, context="FACES")
    loose = [w for w in bm.verts if not w.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    # only the largest piece stays
    seen, best = set(), []
    for q in bm.faces:
        if q in seen:
            continue
        todo, piece = [q], []
        seen.add(q)
        while todo:
            a = todo.pop()
            piece.append(a)
            for e in a.edges:
                for b in e.link_faces:
                    if b not in seen:
                        seen.add(b)
                        todo.append(b)
        if len(piece) > len(best):
            best = piece
    keep = set(best)
    bmesh.ops.delete(bm, geom=[q for q in bm.faces if q not in keep], context="FACES")
    bmesh.ops.delete(bm, geom=[w for w in bm.verts if not w.link_faces], context="VERTS")
    bm.verts.index_update()
    out = np.array([tuple(w.co) for w in bm.verts], np.float32), [tuple(w.index for w in q.verts) for q in bm.faces]
    bm.free()
    return out


def normals_of(v, f):
    n = np.zeros_like(v)
    tri = np.array([(q[0], q[i], q[i + 1]) for q in f for i in range(1, len(q) - 1)])
    c = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]])
    for k in range(3):
        np.add.at(n, tri[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def neighbours(n, f):
    a = np.array([(q[i], q[(i + 1) % len(q)]) for q in f for i in range(len(q))])
    a = np.concatenate([a, a[:, ::-1]])
    a = np.unique(a, axis=0)
    return a[:, 0], a[:, 1], np.maximum(np.bincount(a[:, 0], minlength=n), 1)


def smoothed(v, f, k, w=.5):
    i, j, c = neighbours(len(v), f)
    out = v.astype(np.float64).copy()
    for _ in range(k):
        s = np.zeros_like(out)
        np.add.at(s, i, out[j])
        out += (s / c[:, None] - out) * w
    return out


def _load():
    global _store
    if _store is None:
        _store = {}
        if os.path.exists(CACHE):
            with np.load(CACHE) as z:
                _store = {k: z[k] for k in z.files}
    return _store


def drape(name, garment, body, pin, frames=60, thick=.006, **how):
    """The garment falls over the body. pin(point) -> 0 loose .. 1 held. how: settings of the cloth."""
    v, f = garment
    p = dict(mass=.3, tension=15, bending=.6, grow=.03, quality=6, damping=6, self_=False, friction=12, air=1.5)
    p.update(how)
    w = [float(max(0, min(1, pin(V(q))))) for q in v]
    mark = hashlib.md5(repr((name, len(v), np.round(v.mean(0), 4).tolist(), np.round(v.std(0), 4).tolist(), round(sum(w), 1), np.round(body[0].mean(0), 3).tolist(), frames, thick, sorted(p.items()))).encode()).hexdigest()[:10]
    store = _load()
    key = f"{name}-{mark}"
    if key in store and len(store[key]) == len(v):
        return store[key].astype(np.float32), f
    t0 = time.time()
    scene = bpy.context.scene
    scene.frame_set(1)
    scene.frame_end = frames + 5
    b = _object(*body, "koerper")
    b.modifiers.new("c", "COLLISION")
    b.collision.thickness_outer, b.collision.cloth_friction, b.collision.use_culling = thick, p["friction"], False
    g = _object(v, f, "stoff")
    grp = g.vertex_groups.new(name="pin")
    for i, x in enumerate(w):
        if x > 0:
            grp.add([i], x, "REPLACE")
    mod = g.modifiers.new("cloth", "CLOTH")
    s = mod.settings
    s.quality, s.mass, s.air_damping = p["quality"], p["mass"], p["air"]
    s.tension_stiffness = s.compression_stiffness = p["tension"]
    s.shear_stiffness, s.bending_stiffness = p["tension"] * .4, p["bending"]
    s.tension_damping = s.compression_damping = s.shear_damping = p["damping"]
    s.bending_damping = .5
    s.vertex_group_mass = "pin"
    s.shrink_min = -p["grow"]
    c = mod.collision_settings
    c.use_collision, c.distance_min, c.collision_quality = True, thick, 3
    c.use_self_collision = p["self_"]
    c.self_distance_min = .004
    mod.point_cache.frame_start, mod.point_cache.frame_end = 1, frames + 5
    for k in range(1, frames + 1):
        scene.frame_set(k)
    out, _ = _read(g)
    _drop(g)
    _drop(b)
    scene.frame_set(1)
    far = float(np.abs(out - v).max())
    print(f"   cloth {name}: {len(v)} points, {frames} steps, {time.time() - t0:.0f} s, moved up to {far:.2f} m")
    if not np.isfinite(out).all() or far > .8:
        raise ValueError("the cloth flew away: " + name)
    for old in [q for q in store if q.rsplit("-", 1)[0] == name]:
        del store[old]
    store[key] = out.astype(np.float32)
    np.savez_compressed(CACHE, **store)
    return out, f


class Skin:
    """A finished surface: for putting it into the model, and for finding places on it (buttons, lapels)."""

    def __init__(self, mesh, relief=.0035, base=14, polish=1):
        v, f = mesh
        v = smoothed(v, f, polish, .35) if polish else v.astype(np.float64)
        self.v, self.f = v, f
        self.n = normals_of(v, f)
        flat = smoothed(v, f, base, .5)
        h = ((v - flat) * self.n).sum(1) / relief                 # folds: hills above, valleys below
        self.h = np.clip(h, -1.6, 1)
        self.tree = BVHTree.FromPolygons([tuple(p) for p in v], f)

    def hit(self, start, direction, off=0.0):
        """The place where a ray meets the cloth, moved out by off. None if it misses."""
        p, n, _, _ = self.tree.ray_cast(V(start), V(direction).normalized())
        if p is None:
            return None
        return p + (n if n.dot(V(direction)) < 0 else -n) * off

    def front(self, x, z, off=0.0):
        return self.hit((x, -1.5, z), (0, 1, 0), off)

    def round(self, z, angle, off=0.0, r=.8, centre=(0, 0)):
        d = V((math.cos(angle), math.sin(angle), 0))
        return self.hit(V((centre[0], centre[1], z)) + d * r, -d, off)

    def light(self, target, keep=None):
        """Fewer triangles, with the normals and folds of the fine surface: (points, faces, normals, folds)."""
        ob = _object(self.v, self.f)
        ob.modifiers.new("t", "TRIANGULATE")
        d = ob.modifiers.new("d", "DECIMATE")
        n = len(_read(ob)[1])
        d.ratio = min(1, target / max(1, n))
        v, f = _read(ob)
        _drop(ob)
        from mathutils.kdtree import KDTree
        tree = KDTree(len(self.v))
        for i, p in enumerate(self.v):
            tree.insert(tuple(p), i)
        tree.balance()
        n, h = [], []
        for p in v:
            near = tree.find_n(tuple(p), 3)
            w = [1 / (q[2] + .002) for q in near]
            n.append((sum((V(self.n[q[1]]) * k for q, k in zip(near, w)), V())).normalized())
            h.append(sum(self.h[q[1]] * k for q, k in zip(near, w)) / sum(w))
        if keep:
            f = [q for q in f if keep(sum((V(v[i]) for i in q), V()) / len(q))]
        return [V(p) for p in v], f, n, h


def put(m, name, light, tone, strip="plaster", density=130, deep=.20, lift=.05, inside=None, turn_uv=False):
    """A light surface into the model. tone: colour or f(point) -> colour. inside: f(centre) says where one also sees the back."""
    from pieces.real_laden import mul
    v, f, n, h = light
    w = m.window(strip, density, .3)
    col = tone if callable(tone) else (lambda p: tone)
    c = [mul(col(p), 1 + (lift * q if q > 0 else deep * q)) for p, q in zip(v, h)]
    def uv(p, k):                                                # laid around like a tube
        a = math.atan2(p.y, p.x) * .17
        return w.uv(p.z + 5, w.fold(a + 2)) if not turn_uv else w.uv(a + 5, w.fold(p.z + .0))
    with m.part(name):
        for q in f:
            pts = [v[i] for i in q]
            if min((a - b).length for a, b in zip(pts, pts[1:] + pts[:1])) < .0012 or (pts[1] - pts[0]).cross(pts[2] - pts[0]).length < 2e-7:
                continue
            m.face(pts, [uv(p, 0) for p in pts], [c[i] for i in q], 0, [n[i] for i in q])
    if inside:
        with m.part(name + ".in"):
            for q in f:
                pts = [v[i] - n[i] * .003 for i in q][::-1]
                mid = sum(pts, V()) / len(pts)
                if not inside(mid) or min((a - b).length for a, b in zip(pts, pts[1:] + pts[:1])) < .0012 or (pts[1] - pts[0]).cross(pts[2] - pts[0]).length < 2e-7:
                    continue
                m.face(pts, [uv(p, 0) for p in pts], mul(col(mid), .42), 0, [-n[i] for i in q[::-1]])


def ribbon(m, name, rows, tone, strip="plaster", density=130, smooth=45, closed=False):
    """A strip over rows of points (each from left to right as seen from outside, rows from below upwards). Places without cloth (None) are left out."""
    from pieces.real_laden import mul
    w = m.window(strip, density, .1)
    with m.part(name):
        for a, b in zip(rows, rows[1:] + (rows[:1] if closed else [])):
            for i in range(len(a) - 1):
                q = [a[i], a[i + 1], b[i + 1], b[i]]
                if any(p is None for p in q) or min((x - y).length for x, y in zip(q, q[1:] + q[:1])) < .0008:
                    continue
                t = tone(i, q) if callable(tone) else tone
                m.face(q, [w.uv(0, 0), w.uv(.02, 0), w.uv(.02, .02), w.uv(0, .02)], t, smooth)

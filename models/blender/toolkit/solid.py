# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Looks at the parts of a model as solid bodies: removes hidden faces, bakes the shade into the
corner colours and finds mistakes (faces turned inside out, parts in the air or inside each other)."""

import math
from fnmatch import fnmatch

from mathutils import Vector
from mathutils.bvhtree import BVHTree

from .layout import CELLS, HEIGHT, LEAVES_TOP, STRIPS, WIDTH

V = Vector


def key(p):
    return (round(p.x, 4), round(p.y, 4), round(p.z, 4))


class Body:
    """All faces of one part."""

    def __init__(self, name, faces):
        self.name, self.faces = name, faces
        self.points, self.index, self.polys = [], {}, []
        for f in faces:
            self.polys.append([self._add(p) for p in f.points])
        self.tree = BVHTree.FromPolygons(self.points, self.polys)
        edges = {}
        for poly in self.polys:
            for a, b in zip(poly, poly[1:] + poly[:1]):
                edges[(a, b)] = edges.get((a, b), 0) + 1
        self.double = [e for e, n in edges.items() if n > 1]            # two faces on the same side of an edge
        self.closed = not self.double and all((b, a) in edges for a, b in edges)
        self.volume = 0.0
        for poly in self.polys:
            for i in range(1, len(poly) - 1):
                a, b, c = (self.points[k] for k in (poly[0], poly[i], poly[i + 1]))
                self.volume += a.dot(b.cross(c)) / 6
        self.lo = V([min(p[k] for p in self.points) for k in range(3)])
        self.hi = V([max(p[k] for p in self.points) for k in range(3)])

    def _add(self, p):
        k = key(p)
        if k not in self.index:
            self.index[k] = len(self.points)
            self.points.append(p.copy())
        return self.index[k]

    def near(self, other, gap):
        return all(self.lo[k] - gap <= other.hi[k] and other.lo[k] - gap <= self.hi[k] for k in range(3))

    def inside(self, p, depth=0.0):
        """Is the point inside this closed body, at least `depth` below its skin?"""
        if not self.closed or not all(self.lo[k] <= p[k] <= self.hi[k] for k in range(3)):
            return False
        votes = 0
        for d in (V((.31, .87, .38)), V((-.72, .13, .68)), V((.11, -.45, -.89))):
            hits, q = 0, p.copy()
            for _ in range(60):
                hit, _, _, far = self.tree.ray_cast(q, d)
                if hit is None:
                    break
                hits += 1
                q = hit + d * 1e-5
            votes += hits % 2
        if votes < 2:
            return False
        return not depth or self.tree.find_nearest(p)[3] > depth


def bodies(model):
    groups = {}
    for f in model.faces:
        groups.setdefault(f.part, []).append(f)
    return [Body(name, faces) for name, faces in groups.items()]


def cull(model, solids):
    """Drop faces that lie completely inside another part (tenons, ends inside a hub)."""
    gone = set()
    for body in solids:
        others = [o for o in solids if o is not body and o.closed and o.near(body, 0)]
        if not others:
            continue
        for f in body.faces:
            mid = sum(f.points, V()) / len(f.points)
            probe = [mid] + [p.lerp(mid, .02) for p in f.points]
            if any(all(o.inside(p) for p in probe) for o in others):
                gone.add(id(f))
    model.faces = [f for f in model.faces if id(f) not in gone]
    return len(gone)


def _joined(model, a, b):
    return any((fnmatch(a, x) and fnmatch(b, y)) or (fnmatch(b, x) and fnmatch(a, y)) for x, y in model.joints)


def problems(model, solids, foliage=False):
    """List of sentences, empty if all is well. Call it before `cull`."""
    out = []
    for b in solids:
        if b.closed and b.volume <= 0:
            out.append(f"{b.name}: turned inside out")
        if b.double and not foliage:
            out.append(f"{b.name}: {len(b.double)} edges with faces turned against each other")
        for f in b.faces:
            for i in range(1, len(f.points) - 1):
                area = (f.points[i] - f.points[0]).cross(f.points[i + 1] - f.points[0]).length / 2
                if area < 2e-8:
                    out.append(f"{b.name}: face without area")
    if foliage:
        return out
    # open shells (hoops, bands) have no volume to judge by: on the whole they must look away from
    # the solid part they lie on
    for b in solids:
        near = [o for o in solids if o is not b and o.closed and o.near(b, .03)]
        if b.closed or not near:
            continue
        away = total = 0.0
        for f in b.faces:
            n = (f.points[1] - f.points[0]).cross(f.points[2] - f.points[0])
            mid = sum(f.points, V()) / len(f.points)
            if any(o.inside(mid) for o in near):
                continue
            spot = min((o.tree.find_nearest(mid) for o in near), key=lambda hit: hit[3])[0]
            away += n.dot((mid - spot).normalized())
            total += n.length
        if away < -.2 * total:
            out.append(f"{b.name}: looks inwards")
    touching = {b.name: set() for b in solids}
    for i, a in enumerate(solids):
        for b in solids[i + 1:]:
            if not a.near(b, .006):
                continue
            pairs = a.tree.overlap(b.tree)
            joined = _joined(model, a.name, b.name)
            if pairs or joined:
                touching[a.name].add(b.name)
                touching[b.name].add(a.name)
            elif any((q := b.tree.find_nearest(p, .006)[3]) is not None and q < .006 for p in a.points) or \
                    any((q := a.tree.find_nearest(p, .006)[3]) is not None and q < .006 for p in b.points):
                touching[a.name].add(b.name)
                touching[b.name].add(a.name)
            if pairs and not joined:
                deep = 0.0
                for x, y in ((a, b), (b, a)):
                    for poly in {p[0] if x is a else p[1] for p in pairs}:
                        ps = [x.points[k] for k in x.polys[poly]]
                        for s, t in zip(ps, ps[1:] + ps[:1]):
                            for k in range(7):
                                q = s.lerp(t, k / 6)
                                if y.closed and y.inside(q):
                                    deep = max(deep, y.tree.find_nearest(q)[3])
                if deep > .003:
                    out.append(f"{a.name} runs {deep * 100:.1f} cm into {b.name}")
    # everything must hang together or stand on the ground
    ground = min(b.lo.z for b in solids)
    first = max(solids, key=lambda b: abs(b.volume))
    seen, todo = {first.name}, [first.name]
    while todo:
        for n in touching[todo.pop()]:
            if n not in seen:
                seen.add(n)
                todo.append(n)
    for b in solids:
        if b.name not in seen and b.lo.z > ground + .01 and not any(fnmatch(b.name, p) for p in model.loose):
            out.append(f"{b.name}: hangs in the air")
    return out


def uv_problems(model):
    """Every face must stay inside one strip or one leaf picture."""
    out = set()
    for f in model.faces:
        ys = [(1 - v) * HEIGHT for _, v in f.uvs]
        lo, hi = min(ys), max(ys)
        if lo >= LEAVES_TOP - .01:
            xs = [u * WIDTH for u, _ in f.uvs]
            if not any(x <= min(xs) and max(xs) <= x + n and y <= lo - LEAVES_TOP and hi - LEAVES_TOP <= y + n for places in CELLS.values() for x, y, n in places):
                out.add(f"{f.part}: leaf picture crosses its border")
        elif not any(y - .01 <= lo and hi <= y + h + .01 for y, h in STRIPS.values()):
            out.add(f"{f.part}: texture runs over the edge of a strip ({lo:.0f} to {hi:.0f})")
    return sorted(out)


def _directions(n):
    golden = math.pi * (3 - math.sqrt(5))
    out = []
    for i in range(n):                          # evenly spread, more of them straight up (cosine)
        r = math.sqrt((i + .5) / n)
        out.append((r * math.cos(i * golden), r * math.sin(i * golden), math.sqrt(1 - r * r)))
    return out


RAYS = _directions(72)


def bake(model):
    """Multiply the shade of near surfaces into the corner tones."""
    points, polys = [], []
    for f in model.faces:
        polys.append(list(range(len(points), len(points) + len(f.points))))
        points += f.points
    tree = BVHTree.FromPolygons(points, polys)
    reach, cache = model.reach, {}
    for f in model.faces:
        n = (f.points[1] - f.points[0]).cross(f.points[2] - f.points[0]).normalized()
        mid = sum(f.points, V()) / len(f.points)
        side = n.orthogonal().normalized()
        top = n.cross(side)
        for i, p in enumerate(f.points):
            k = key(p) + key(n) + key((mid - p).normalized())
            if k not in cache:
                to_mid = mid - p
                q = p + to_mid * min(.12, .02 / max(to_mid.length, 1e-6)) + n * .0015
                dark = 0.0
                for x, y, z in RAYS:
                    d = side * x + top * y + n * z
                    hit, hn, _, far = tree.ray_cast(q, d, reach)
                    if model.ground and d.z < -1e-3:
                        g = max(q.z, 0) / -d.z
                        if g < reach and (hit is None or g < far):
                            hit, far = q, g
                            dark += (1 - far / reach) ** 1.5 * .75
                            continue
                    if hit is not None:
                        dark += (1 - far / reach) ** 1.5
                cache[k] = 1 - min(.62, dark / len(RAYS) * model.shade)
            a = cache[k]
            # shade is a little warm, light that bounces off wood and earth
            f.tones[i] = tuple(t * a ** e for t, e in zip(f.tones[i], (.92, 1.0, 1.06)))


def grime(model):
    if not model.grime:
        return
    height, factor = model.grime
    for f in model.faces:
        for i, p in enumerate(f.points):
            t = max(0.0, 1 - p.z / height)
            f.tones[i] = tuple(c * (1 - (1 - k) * t) for c, k in zip(f.tones[i], factor))

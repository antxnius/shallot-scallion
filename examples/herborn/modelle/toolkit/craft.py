# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""What a carpenter, cooper, basket maker or mason would make: the building blocks for models.

Every function adds faces to the current part of the Model `m`. All faces look outwards.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from .model import TAU, V, rgb
from .sheet import WICKER_PERIOD


def frame(direction, up=(0, 0, 1)):
    """Two directions across `direction`: side and top."""
    d = V(direction).normalized()
    u = V(up)
    if abs(d.dot(u.normalized())) > .99:
        u = V((0, 1, 0)) if abs(d.y) < .9 else V((1, 0, 0))
    side = u.cross(d).normalized()
    return side, d.cross(side).normalized()


def circle(n, r, start=.5, squash=1.0):
    return [(math.cos((j + start) / n * TAU) * r, math.sin((j + start) / n * TAU) * r * squash) for j in range(n)]


def box_outline(w, h, chamfer=0.0):
    a, b, c = w / 2, h / 2, chamfer
    if not c:
        return [(a, -b), (a, b), (-a, b), (-a, -b)]
    return [(a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c), (-a + c, -b), (a - c, -b)]


def section(centre, side, top, outline, scale=1.0):
    return [V(centre) + side * x * scale + top * y * scale for x, y in outline]


def timber(m, a, b, width, height, material="wood", density=80, up=(0, 0, 1), chamfer=.012, parts=1, bow=(0, 0),
           taper=1.0, tone=1.0, edge=1.12, ends=(True, True), slant=(0, 0), off=(.0, .0), rough=0.0):
    """A squared timber or board from a to b.

    chamfer  broken edges; 0 for thin boards that are used by the thousand
    parts    number of lengths (needed for bow, rough and good shading)
    bow      how far the middle leaves the straight line (side, top)
    taper    size of the end at b compared with a
    tone     number, or function of the place along the timber (0 at a, 1 at b): paler where hands grip
    edge     the broken edges are worn and therefore lighter
    slant    how far the cut at each end leans, in metres
    off      where the heart of the tree lies, seen from the middle of the timber
    rough    unevenness of the hewn faces in metres"""
    a, b = V(a), V(b)
    d = b - a
    side, top = frame(d, up)
    outline = box_outline(width, height, chamfer)
    rings = []
    for i in range(parts + 1):
        t = i / parts
        c = a + d * t + (side * bow[0] + top * bow[1]) * math.sin(t * math.pi)
        s = 1 + (taper - 1) * t
        ring = section(c, side, top, [(x * s, y * s) for x, y in outline])
        if rough and 0 < i < parts:
            sx, sy = m.vary(rough), m.vary(rough)
            ring = [p + side * sx + top * sy for p in ring]
        lean = slant[0] if i == 0 else slant[1] if i == parts else 0
        if lean:
            ring = [p + d.normalized() * lean * y / height * 2 for p, (x, y) in zip(ring, outline)]
        rings.append(ring)
    at = tone if callable(tone) else (lambda t: tone)

    def shade(factor):
        return lambda i, j: tuple(min(1.0, c * factor) for c in rgb(at(i / parts)))

    if chamfer:                                 # broad faces a little darker than the worn edges between them
        for group, k in (({0, 2, 4, 6}, 1 / max(1, edge)), ({1, 3, 5, 7}, 1)):
            m.loft(rings, material, density, tone=shade(k), free=True, skip=set(range(8)) - group)
    else:
        m.loft(rings, material, density, tone=shade(1), free=True)
    if ends[0]:
        m.cap(rings[0][::-1], off=off, tone=at(0), fresh=material == "fresh")
    if ends[1]:
        m.cap(rings[-1], off=off, tone=at(1), fresh=material == "fresh")
    return rings


def pole(m, path, radius, material="twig", density=110, sides=6, tone=1.0, smooth=0, caps=(True, True), cap="endgrain",
         squash=1.0, up=(0, 0, 1), start=.5):
    """A round piece along a path: branch, rod, rung, peg. radius: number or one per point."""
    path = [V(p) for p in path]
    radius = [radius] * len(path) if isinstance(radius, (int, float)) else radius
    rings = []
    for i, p in enumerate(path):
        d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        side, top = frame(d, up)
        rings.append(section(p, side, top, circle(sides, 1, start, squash), radius[i]))
    m.loft(rings, material, density, tone=tone, smooth=smooth)
    if caps[0]:
        m.cap(rings[0][::-1], cap, tone=tone if not callable(tone) else tone(0, 0), fresh=material == "fresh")
    if caps[1]:
        m.cap(rings[-1], cap, tone=tone if not callable(tone) else tone(len(path) - 1, 0), fresh=material == "fresh")
    return rings


def lathe(m, profile, sides, material, density=100, grain="around", tone=1.0, smooth=0, centre=(0, 0), start=.5, wobble=0.0):
    """Turned or thrown round things. profile: (radius, height) from below, outside up, inside down."""
    k = [1 + m.vary(wobble) for _ in range(sides)]
    rings = [[V((centre[0] + x * k[j], centre[1] + y * k[j], z)) for j, (x, y) in enumerate(circle(sides, max(r, 1e-6), start))] for r, z in profile]
    m.loft(rings, material, density, grain=grain, tone=tone, smooth=smooth)
    return rings


def ring_band(m, points, outward, height, thick, material, density=140, tone=1.0, ridge=0.0):
    """A hoop lying on a closed row of points. Its back is left out, nobody sees it.
    outward: directions away from the axis, one per point. ridge: rounds the outside."""
    rings = []
    for p, o in zip(points, outward):
        p, o = V(p), V(o)
        up = V((0, 0, height / 2))
        if ridge:
            ring = [p - up, p + o * thick - up * .55, p + o * (thick + ridge), p + o * thick + up * .55, p + up]
        else:
            ring = [p - up, p + o * thick - up, p + o * thick + up, p + up]
        rings.append(ring)
    rings.reverse()
    m.loft(rings, material, density, closed=False, loop=True, tone=(lambda i, j: tone) if isinstance(tone, (list, tuple)) else tone)


def lashing(m, centre, axis, half, turns=3, thick=.012, material="rope", density=150, tone=1.0, tail=.07, cross=False, front=(0, -1, 0)):
    """Rope wound tightly around something, every turn pressed against the next, with a loose end.
    axis: direction of the wound timber. half: (side, top) half width and height of what is inside;
    make it a little smaller than the timber, so that the rope lies on and no light gets through.
    cross: the last turn runs slanting back over the others and holds them. front: where that is."""
    d = V(axis).normalized()
    top = V(front) - d * V(front).dot(d)
    side, top = frame(d, top)
    c = V(centre)
    corners = 8
    path, inside = [], []

    def at(k, height, lift):
        a = k / corners * TAU + math.pi / 8 + math.pi / 2       # starts at the front
        # a rounded box: rope lies flat on the sides and turns at the corners
        x, y = math.cos(a), math.sin(a)
        q = min(1 / max(abs(x), abs(y)), 1.24)
        path.append(c + side * x * q * (half[0] + thick * .5 + lift) + top * y * q * (half[1] + thick * .5 + lift) + d * height)

    total = turns * corners
    pitch = thick * 1.02
    for k in range(total + 1):
        at(k, (k / total - .5) * turns * pitch, 0)
    if cross:                                   # once more around, lying on top, down across the front
        for k in range(1, corners + 1):
            t = min(1, k / 3)
            at(total + k, (.5 - t) * turns * pitch, thick * .95)
    if tail:
        end = path[-1]
        out = (end - c - d * (end - c).dot(d)).normalized()
        path += [end + out * thick * .9 + side * thick * .8 + V((0, 0, -tail * .4)), end + out * thick * .5 + side * thick * 1.2 + V((0, 0, -tail))]
    pole(m, path, thick * .72, material, density, sides=4, tone=tone, cap=material, up=d)


def nail(m, at, normal, size=.011, material="iron", tone=.95):
    """Head of a hand-forged nail: a low four-sided point that sits on the surface."""
    n = V(normal).normalized()
    side, top = frame(n)
    c = V(at)
    base = [c + side * x * size + top * y * size - n * .001 for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
    tip = c + n * size * .55
    w = m.window(material, 150, size * 2)
    for i in range(4):
        m.flat([base[i], base[(i + 1) % 4], tip], w, tone)


def wheel(m, centre, radius, felloes=6, spokes=2, rim=(.075, .055), hub=(.095, .26), dish=.03, material="wood", part="wheel"):
    """A spoked wheel, axis along Y. Felloes are the curved pieces of the rim; every one carries
    `spokes` spokes, tenoned into felloe and hub. rim: (depth, width), hub: (radius, length)."""
    cx, cy, cz = centre
    depth, width = rim
    per = 3                                     # flat pieces per felloe
    n = felloes * per
    with m.at(centre):
        for f in range(felloes):
            with m.part(f"{part}.felloe.{f}"):
                tone = .84 + m.rng.random() * .13
                rings = []
                for i in range(per + 1):
                    # three millimetres between two felloes: the joint shows as a dark line
                    a = (f * per + i) / n * TAU + (.0015 if i == 0 else -.0015 if i == per else 0) / radius
                    c, s = math.cos(a), math.sin(a)
                    ro, ri = radius, radius - depth
                    b = .008
                    outline = [(ri, -width / 2), (ro - b, -width / 2), (ro, -width / 2 + b), (ro, width / 2 - b), (ro - b, width / 2), (ri, width / 2)]
                    rings.append([V((r * c, y, r * s)) for r, y in outline])
                # the tread is rounded and dark with earth
                m.loft(rings, material, 110, tone=lambda i, j, t=tone: t * (.72 if j in (2, 3) else 1), smooth=0)
                m.cap(rings[0][::-1], tone=.5)
                m.cap(rings[-1], tone=.5)
            with m.part(f"{part}.dowel.{f}"):   # a flat dowel holds two felloes together and closes the joint
                a = f * per / n * TAU
                d, across = V((math.cos(a), 0, math.sin(a))), V((-math.sin(a), 0, math.cos(a)))
                mid = d * (radius - depth / 2)
                ring = [d * x * (depth / 2 - .003) + V((0, y * (width / 2 - .003), 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                m.loft([[mid - across * .004 + p for p in ring], [mid + across * .004 + p for p in ring]], "dark", 120, tone=.45)
        count = felloes * spokes
        r0, r1 = hub[0] * .8, radius - depth + .012
        for k in range(count):
            with m.part(f"{part}.spoke.{k}"):
                a = (k + .5) / count * TAU
                d = V((math.cos(a), 0, math.sin(a)))
                side = V((0, 1, 0))
                across = d.cross(side)
                rings = []
                for r, w, t in ((r0, .046, .026), ((r0 + r1) * .5, .036, .022), (r1, .030, .024)):
                    y = -dish * (1 - (r - r0) / (r1 - r0))
                    rings.append([d * r + side * (y + p * w / 2) + across * q * t / 2 for p, q in ((1, 0), (.35, 1), (-.35, 1), (-1, 0), (-.35, -1), (.35, -1))])
                m.loft(rings, material, 120, tone=.92 + m.vary(.06))
        with m.part(f"{part}.hub"):
            r, l = hub
            prof = [(.036, -l / 2), (r * .74, -l / 2), (r * .80, -l * .30), (r, -l * .16), (r, l * .10), (r * .82, l * .26), (r * .78, l / 2), (.036, l / 2)]
            rings = [[V((math.cos(t) * q, y, math.sin(t) * q)) for t in ((j + .5) / 10 * TAU for j in range(10))][::-1] for q, y in prof]
            m.loft(rings[1:-1], material, 120, tone=.95)
            m.cap(rings[1][::-1], tone=.9)
            m.cap(rings[-2], tone=.9)
        for y, q in ((-l * .40, .775), (l * .40, .795)):      # iron bands keep the hub from splitting
            with m.part(f"{part}.band.{'a' if y < 0 else 'b'}"):
                ring = []
                for t in ((j + .5) / 10 * TAU for j in range(10)):
                    o = V((math.cos(t), 0, math.sin(t)))
                    rr = r * q
                    ring.append([o * rr + V((0, y + .016, 0)), o * (rr + .007) + V((0, y + .016, 0)),
                                 o * (rr + .007) + V((0, y - .016, 0)), o * rr + V((0, y - .016, 0))])
                m.loft(ring[::-1], "iron", 150, closed=False, loop=True)
    m.joint(f"{part}.spoke.*", f"{part}.*")
    m.joint(f"{part}.dowel.*", f"{part}.*")
    m.joint(f"{part}.band.*", f"{part}.hub")


def hull_stone(m, size, cuts=9, material="stone", density=90, flat=.9, tone=1.0, square=.5, spread=.05, corners=None, top=None, joint=.45):
    """A broken stone: a box with crooked corners, then corners and edges knocked off by straight cuts.

    flat    1 keeps the six faces nearly as they are (for walls), lower gives a rounder boulder
    square  how deep the cuts go, 0 to 1 (0 = hardly)
    spread  crookedness of the box
    corners points to start from instead of a box, around the origin
    top     other strip for faces that look up, for example "lichen"
    joint   how much darker a stone gets where it goes back into the joints: at its lower edge and
            away from the two faces of the wall (front and back). The joints then draw the wall."""
    sx, sy, sz = (s / 2 for s in size)
    bm = bmesh.new()
    if corners is None:
        corners = [(x * sx, y * sy, z * sz) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    pts = [bm.verts.new([c * (1 - m.rng.random() * spread * 2) for c in p]) for p in corners]
    bmesh.ops.convex_hull(bm, input=pts)
    spots = [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    edges = [(0, a, b) for a in (-1, 1) for b in (-1, 1)] + [(a, 0, b) for a in (-1, 1) for b in (-1, 1)] + [(a, b, 0) for a in (-1, 1) for b in (-1, 1)]
    m.rng.shuffle(spots)
    m.rng.shuffle(edges)
    order = [c for pair in zip(edges, spots) for c in pair] + edges[8:]
    for c in order[:cuts]:
        n = V((c[0] / sx, c[1] / sy, c[2] / sz))
        n = V((n.x + m.vary(.35) / sx, n.y + m.vary(.35) / sy, n.z + m.vary(.35) / sz)).normalized()
        far = max(n.dot(v.co) for v in bm.verts)
        depth = min(sx, sy, sz) * (.12 + square * m.rng.uniform(.15, .55)) * (2 - flat)
        res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * (far - depth), plane_no=n, clear_outer=True)
        rim = [g for g in res["geom_cut"] if isinstance(g, bmesh.types.BMEdge)]
        if rim:
            bmesh.ops.contextual_create(bm, geom=rim)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=min(size) * .02)
    bmesh.ops.dissolve_limit(bm, angle_limit=.03, verts=bm.verts[:], edges=bm.edges[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], ngon_method="BEAUTY")
    bm.normal_update()

    def shade(p, n):
        inward = min(1, max(0, (.92 - abs(p.y) / sy) / .5))
        low = max(0, min(1, (-p.z / sz - .1) / .9))
        k = (1 - joint * inward) * (1 - joint * .55 * low)
        if n.z > .6:                                            # the upper side lies in the light
            k = max(k, .9)
        return tuple(c * k for c in rgb(tone(n) if callable(tone) else tone))

    faces = [([v.co.copy() for v in f.verts], f.normal.copy()) for f in bm.faces]
    bm.free()
    up = [f for f in faces if top and f[1].z > .6]
    boxed_skin(m, [f for f in faces if f not in up], size, material, density, shade)
    if up:
        boxed_skin(m, up, size, top, density, shade)


def boxed_skin(m, faces, size, material, density, tone, smooth=0):
    """Lay the texture on from the six sides of a box; neighbouring faces stay in one piece.
    tone: number, or function (point, direction the face looks to) -> factor."""
    axes = {0: (V((0, 1, 0)), V((0, 0, 1))), 1: (V((1, 0, 0)), V((0, 0, 1))), 2: (V((1, 0, 0)), V((0, 1, 0)))}
    windows = {}
    for pts, n in faces:
        k = max(range(3), key=lambda a: abs(n[a]) * (1.0 if a != 2 else .98))
        key = (k, n[k] > 0)
        a, b = axes[k]
        if key not in windows:
            windows[key] = m.window(material, density, abs(V(size).dot(b)) * 1.02)
        w = windows[key]
        half = V(size).dot(b) * .51
        t = [tone(p, n) for p in pts] if callable(tone) else tone
        m.face(pts, [w.uv(p.dot(a) + 8, p.dot(b) + half) for p in pts], t, smooth)


def yealm(m, top, bottom, width, thick, butt, density=90, tone=1.0, sides=7, ragged=.03, side_dir=(1, 0, 0)):
    """A handful of straw, combed straight, pressed flat at a third of its length and cut off
    raggedly at the bottom. butt: thickness at the lower end, where the cut stalks show."""
    top, bottom = V(top), V(bottom)
    d = bottom - top
    s = V(side_dir).normalized()
    out = s.cross(d.normalized())
    rings = []
    for t, w, h in ((0, .94, .72), (.30, .92, .62), (1, 1.0, 1.0)):
        c = top + d * t
        hh = (thick + (butt - thick) * t) * h
        ring = []
        for j, (x, y) in enumerate(circle(sides, 1, .5)):
            q = c + s * x * width / 2 * w + out * y * hh / 2
            if t == 1:
                q += d.normalized() * (ragged * (1 if j % 2 else -1) + m.vary(ragged * .5))
            ring.append(q)
        rings.append(ring)
    m.loft([r[::-1] for r in rings], "straw", density, tone=lambda i, j: tone * (.94 if i == 0 else .86 if i == 1 else 1))
    m.cap(rings[-1][::-1], "strawEnds", density * 1.3, tone=tone * .95)
    m.cap(rings[0], "strawEnds", density * 1.3, tone=tone * .8)
    return rings


def straw_course(m, width, height, thick, ends=10, density=90, tone=1.0, wave=.010, cover=.52):
    """One length of a thatched roof: straw laid as an even skin, not as single bundles. Built from
    x = -width/2 to width/2, z = 0 (lower edge) to height, back at y = 0, front towards -Y.
    Left and right edge are equally thick everywhere, so that the next piece goes on without a groove.
    The lower edge is cut by eye: `ends` uneven ends. cover: from here up the next course lies on it."""
    # borders between the straw ends: uneven widths, whole pattern as wide as the piece
    w = [m.rng.uniform(.6, 1.5) for _ in range(ends)]
    xs = [-width / 2]
    for q in w:
        xs.append(xs[-1] + q / sum(w) * width)
    xs[-1] = width / 2
    phase = m.rng.random() * TAU

    def front(x, z):
        """Thickness: thin at the top, thickest just above the cut edge, slightly wavy in between."""
        t = z / height
        deep = thick * (1.05 - .66 * t)
        if t < .17:                                             # combed round towards the cut
            deep = thick * (.50 + .438 * math.sin(min(1, t / .17) * math.pi / 2))
        inner = math.sin((x / width + .5) * math.pi)            # nothing at both sides
        return -(deep + wave * inner * math.sin(x / width * 9 + phase) * (1 - t))

    drop = [m.rng.uniform(0, 1) ** 1.3 * .034 for _ in range(ends)]
    lean = [m.vary(.010) for _ in range(ends)]
    shade = [1 - m.rng.random() * .035 for _ in range(ends)]
    win = m.window("straw", density, width)
    rows = [.07 * height, .17 * height, .42 * height, cover * height * 1.04, height]
    dark = {0: .93, 1: 1.0, 2: 1.0, 3: .70, 4: .55}                     # the next course shades this one
    back = .045
    low_window = m.window("strawEnds", density, .2)
    for k in range(ends):
        a, b = xs[k], xs[k + 1]
        za, zb = max(0, drop[k] + lean[k]), max(0, drop[k] - lean[k])
        cut = [V((a, front(a, 0), za)), V((b, front(b, 0), zb))]
        prev, tones = cut, [(.70, .67, .62)] * 2                # rain runs off here: greyer and darker
        for i, z in enumerate(rows):
            line = [V((a, front(a, z), z)), V((b, front(b, z), z))]
            t = [tuple(c * dark[i] * shade[k] for c in rgb(tone))] * 2
            pts = [prev[0], prev[1], line[1], line[0]]
            m.face(pts, [win.uv(height - p.z, p.x + width / 2) for p in pts], [tones[0], tones[1], t[1], t[0]], 50)
            prev, tones = line, t
        # the cut: one looks onto the ends of the stalks
        inner = [V((a, 0, back)), V((b, 0, back))]
        pts = [inner[0], inner[1], cut[1], cut[0]]
        m.face(pts, [low_window.uv(p.x + 1, .012 - p.y) for p in pts], [.50, .50, .72, .72])
        if k:                                                   # step to the end next to it
            z0 = last
            if abs(z0 - za) > 1e-3:
                p, q, r = V((a, front(a, 0), max(z0, za))), V((a, front(a, 0), min(z0, za))), V((a, 0, back))
                pts = [p, r, q] if z0 > za else [p, q, r]
                m.face(pts, [win.uv(height - c.z, -c.y) for c in pts], .6)
        last = zb
    # sides and top close the piece for those who see the end of a roof
    for x, flip in ((-width / 2, False), (width / 2, True)):
        z0 = max(0, drop[0] + lean[0]) if not flip else last
        line = [V((x, front(x, 0), z0))] + [V((x, front(x, z), z)) for z in rows]
        inside = [V((x, 0, back))] + [V((x, 0, z)) for z in rows]
        for i in range(len(rows)):
            pts = [inside[i], line[i], line[i + 1], inside[i + 1]]
            pts = pts[::-1] if flip else pts
            m.face(pts, [win.uv(height - p.z, -p.y) for p in pts], .80)
    for k in range(ends):
        a, b = xs[k], xs[k + 1]
        m.face([V((a, front(a, height), height)), V((b, front(b, height), height)), V((b, 0, height)), V((a, 0, height))],
               [low_window.uv(p + 1, q) for p, q in ((a, .06), (b, .06), (b, .01), (a, .01))], .55)
    pts = [V((width / 2, 0, back)), V((-width / 2, 0, back)), V((-width / 2, 0, height)), V((width / 2, 0, height))]
    m.face(pts, [win.uv(height - p.z, p.x + width / 2) for p in pts], .6)


def tuft_on(m, at, out, down, length, width, thick, material, density=80, tone=1.0):
    """A few stalks standing off a surface: a flat wedge that breaks up a too clean outline."""
    p, o, d = V(at), V(out).normalized(), V(down).normalized()
    s = d.cross(o).normalized()
    a, b = p - s * width / 2, p + s * width / 2
    top = p + o * thick
    tip = p + d * length + o * thick * 1.3
    w = m.window(material, density, width)
    tone = V(rgb(tone))
    m.flat([a, top, tip], w, tone, along=d)
    m.flat([top, b, tip], w, tone * .9, along=d)
    m.flat([a, tip, b], w, tone * .5, along=d)
    m.flat([a, b, top], w, tone, along=d)


def basket_wall(m, profile, sides=12, density=150, thick=.014, tone=1.0):
    """Woven wall, outside and inside. profile: (radius, height) from below."""
    def skin(prof, inside):
        rings = [[V((x, y, z)) for x, y in circle(sides, r)] for r, z in prof]
        if inside:
            rings = rings[::-1]
        m.loft(rings, "wicker", density, grain="around", tone=(lambda i, j: tone * (.62 + .30 * (1 - i / (len(rings) - 1)))) if inside else tone,
               period=WICKER_PERIOD, row=0)
        return rings
    outer = skin(profile, False)
    inner = [(r - thick, z + (thick if i == 0 else 0)) for i, (r, z) in enumerate(profile)]
    skin(inner, True)
    return outer, inner


def braid(m, points, radius, material="wicker", density=150, tone=1.0, sides=4):
    """A thick plaited rim on a closed row of points."""
    pts = [V(p) for p in points]
    n = len(pts)
    mid = sum(pts, V()) / n
    rings = []
    for p in pts:
        o = (p - mid)
        o.z = 0
        o.normalize()
        rings.append([p + o * x + V((0, 0, y)) for x, y in circle(sides, radius, .5)][::-1])
    m.loft([r for r in rings], material, density, loop=True, tone=tone)


def leaf_ball(m, centre, radius, cards, cell, size, tone=(.55, 1.0), squash=.8, lift=.25, seed_dir=None, crown=None):
    """One clump of a crown: leaf cards on a flattened ball, growing outwards and up.
    The light falls on the clump as on a soft ball (own normals), not on single cards.
    crown: (centre, radius) of the whole tree; leaves deep inside become darker."""
    c = V(centre)
    golden = math.pi * (3 - math.sqrt(5))
    turn = m.rng.random() * TAU
    for i in range(cards):
        z = 1 - (i + .5) / cards * 1.72             # none grow straight down
        r = math.sqrt(max(0, 1 - z * z))
        a = i * golden + turn + m.vary(.25)
        d = V((math.cos(a) * r, math.sin(a) * r, z))
        depth = m.rng.uniform(.50, .84)
        s = size * m.rng.uniform(.82, 1.15)
        base = c + V((d.x, d.y, d.z * squash)) * radius * depth
        up = (d + V((0, 0, lift)) + V((m.vary(.4), m.vary(.4), m.vary(.3)))).normalized()
        # the picture should not be seen edge-on from outside: lean the card against its direction
        side = up.cross(V((m.vary(1), m.vary(1), m.vary(1))) + V((0, 0, .6)))
        if side.length < .1:
            side = up.cross(V((1, .3, 0)))
        lean = up * .55 + side.normalized().cross(up) * m.rng.choice((-1, 1)) * .75
        low, high = tone
        t = low + (high - low) * min(1, max(0, (z + .75) / 1.35)) * m.rng.uniform(.92, 1.06)
        base = base - lean.normalized() * s * .40
        if crown:
            q = (base + lean.normalized() * s * .5 - V(crown[0]))
            q = V((q.x / crown[1][0], q.y / crown[1][1], q.z / crown[1][2]))
            t *= .55 + .45 * min(1, max(0, (q.length - .25) / .6))
        t = min(1.0, t)
        big = V(crown[0]) if crown else c

        def light(p, c=c, big=big):
            return ((p - c).normalized() + (p - big).normalized() * .35 + V((0, 0, .35))).normalized()

        warm = m.rng.random()
        colour = (t, t, t * .92) if warm < .75 else (t * .98, t * .90, t * .70)
        m.card(base, lean, side, s, s, (cell, m.rng.randrange(8)), tone=colour, normal=light, flip=m.rng.random() < .5)

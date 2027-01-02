# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Everything one walks on or along: kerbs, cut slabs, steps, rock, and the green that grows in between.

Cobble, slab, wall stone and coping are in masonry.py and stone.py."""

import math

import bmesh

from toolkit.finish import model
from toolkit.model import TAU, V

from .masonry import box, cut, mix, skin, soften, tidy, times
from .plants import FINE, LUSH, patch
from .stone import drop_under, wear

MOSS = (.52, .60, .34)


def outline_body(points, low, rings, top=None, close=False):
    """A body with an upright outline: `points` (x, y) counter-clockwise, `low` its lower end, then rings as
    (height, inwards in metres, unevenness function or None). Ends in a fan to `top` (x, y, z) or a flat face."""
    bm = bmesh.new()
    n = len(points)
    pts = [V((x, y)) for x, y in points]

    def inset(d):
        if not d:
            return pts
        out = []
        for i, p in enumerate(pts):
            a, b = (p - pts[i - 1]).normalized(), (pts[(i + 1) % n] - p).normalized()
            na, nb = V((-a.y, a.x)), V((-b.y, b.x))
            k = (na + nb) / max(.35, 1 + na.dot(nb))
            out.append(p + k * d)
        return out

    rows = [[bm.verts.new((p.x, p.y, low)) for p in pts]]
    for z, d, wild in rings:
        rows.append([bm.verts.new((p.x + (wild() if wild else 0), p.y + (wild() if wild else 0), z + (wild() * .6 if wild else 0))) for p in inset(d)])
    for a, b in zip(rows, rows[1:]):
        for j in range(n):
            bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    if top:
        t = bm.verts.new(top)
        for j in range(n):
            bm.faces.new((rows[-1][j], rows[-1][(j + 1) % n], t))
    else:
        bm.faces.new(rows[-1])
    if close:
        bm.faces.new(rows[0][::-1])
    bm.normal_update()
    return bm


def press(m, size):
    """Bring grown things exactly to the announced box (kit axes: length, height, depth)."""
    lo, hi = m.bounds()
    want = (size[0], size[2], size[1])
    for f in m.faces:
        f.points = [V([(p[k] - lo[k]) / (hi[k] - lo[k]) * want[k] for k in range(3)]) for p in f.points]


# ---- kerb ----------------------------------------------------------------------------------------

def kerb(m, v, wedge, seed):
    """Sandstone kerb, roughly squared: real old ones are 12 to 18 cm wide, 25 to 30 cm high and 40 to 100 cm
    long (experience value). Wheels have rounded the edge towards the street, the back stays rough in the ground."""
    m.ground, m.shade = False, .4
    size = V((.62, .15, .26))
    bm = box(size)
    cut(bm, V((m.vary(.03), -1, 1)), .020 + .006 * (v % 3))                     # the edge wheels run against
    cut(bm, V((m.vary(.04), 1, .9)), .010)
    for s in (-1, 1):
        cut(bm, V((s, -.25 * s, 1)), m.rng.uniform(.006, .011))
        if wedge:                                                               # cut towards the centre of the bend
            cut(bm, V((s, wedge * math.tan(math.radians(1.9)), 0)), .0001)
    if v % 3 == 1:
        cut(bm, V((1, -1, 1.5)), .035)
    tidy(bm, .003, .02)
    wear(bm, .006, 28, lambda c, ns: c.z > .06 and max(n.z for n in ns) > .5)      # only the rim of the upper side
    drop_under(bm)
    base = ((.99, .955, .895), (.90, .885, .86), (.96, .90, .82))[v % 3]

    def tone(p, n):
        t = (p.z + size.z / 2) / size.z                                         # the upper third shows
        c = times(base, mix((.50, .45, .38), 1.0, (t - .55) / .28))
        if n.y < -.3 and n.z < .3:
            c = times(c, .92)
        elif n.z > .3 and n.y < -.1:
            c = times(c, 1.05)
        if n.y > .2:
            c = mix(c, MOSS, .28)
        return c

    skin(m, bm, size, tone, density=80, smooth=46, like=base, even=.75, aim=.95, pick=seed)


@model("kerbStone", "Bordstein", "Kerb stone", "stone", [.62, .26, .15], variants=3, tris=(24, 90))
def kerb_stone(m, v):
    kerb(m, v, 0, v)


@model("kerbWedge", "Bordstein, Bogen", "Kerb stone for bends", "stone", [.62, .26, .15], variants=2, tris=(24, 90))
def kerb_wedge(m, v):
    """For bends: both ends are cut towards the centre. 0 stands on the inner side, its back is 10 mm shorter than
    the front along the street; 1 stands on the outer side, there the front is the shorter one."""
    kerb(m, v * 2, (1, -1)[v], v + 1)


@model("edgeStone", "Randstein", "Edging stone", "stone", [.62, .20, .09], variants=3, tris=(20, 48))
def edge_stone(m, v):
    """Low border of a gravel strip: a narrow stone dug in, of which a hand's width at most looks out. Only its upper
    11 cm are there, below them lies earth on both sides."""
    m.ground, m.shade = False, .35
    w, d, h = .62, .09, .20
    bm = bmesh.new()
    section = ((-.5, -.11), (-.5, -.016), (-.36, -.001), (.33, 0), (.5, -.019), (.5, -.11))
    rows = []
    for x in (-w / 2, m.vary(.11), w / 2):
        bend = 0 if abs(x) > .3 else m.vary(.004)
        rows.append([bm.verts.new((x, y * d * (1 if abs(y) == .5 else m.rng.uniform(.9, 1.06)) + (bend if z > -.1 else 0), h + z - (m.rng.uniform(0, .005) if z > -.1 and bend == 0 else 0))) for y, z in section])
    for a, b in zip(rows, rows[1:]):
        for j in range(5):
            bm.faces.new((b[j], b[j + 1], a[j + 1], a[j]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1][::-1])
    a = .004
    bm.faces.new([bm.verts.new(p) for p in ((-a, -a, 0), (0, a, 0), (a, -a, 0))])      # keeps the height of the whole stone
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.normal_update()
    base = ((.97, .935, .875), (.885, .87, .845), (.94, .885, .81))[v]

    def tone(p, n):
        if n.z > .5:
            return times(base, 1.05 if abs(p.y) < .034 else .93)
        return mix((.42, .365, .295), times(base, .88), (p.z - .135) / .05)

    skin(m, bm, V((w, d, h)), tone, density=80, smooth=50, like=base, even=.75, aim=.95, pick=v)


# ---- cut slabs -----------------------------------------------------------------------------------

CUTS = (.06, .35, .50, .68, .86)


@model("slabCut", "Zugeschnittene Platte", "Cut paving slab", "stone", [.5, .07, .5], axis="y", variants=10, tris=(16, 120))
def slab_cut(m, v):
    """A slab cut to a slanting border. The back is 1 long, the front only CUTS of it; variants 5 to 9 are the
    same seen in a mirror. Scaled freely in both directions, so any angle can be met."""
    m.ground, m.shade = False, .3
    r, mirror = CUTS[v % 5], v > 4
    pts = [(-.25, -.25), (-.25 + .5 * r, -.25), (.25, .25), (-.25, .25)]
    if mirror:
        pts = [(-x, y) for x, y in pts][::-1]
    bm = outline_body(pts, 0, [(.062, 0, None), (.0692, .006, lambda: m.vary(.0012))], top=(m.vary(.03) + sum(p[0] for p in pts) / 4, 0, .07))
    base = ((.97, .935, .88), (.90, .875, .835), (.94, .905, .85))[(v + v // 5) % 3]
    size = V((.5, .5, .07))

    def tone(p, n):
        if n.z < .3:
            return times(base, mix((.50, .45, .37), .84, (p.z - .03) / .035))
        if p.z < .0685:
            return times(base, .80)
        return times(base, 1.03 if p.z > .0698 else .95)

    skin(m, bm, size, tone, density=70, smooth=40, like=(1.01, 1.0, .98), even=.85, aim=.95, pick=v)


# ---- steps ---------------------------------------------------------------------------------------

@model("stepStone", "Blockstufe", "Block step", "stone", [[1.15, .17, .38], [1.15, .17, .38], [1.15, .17, .38]], variants=3, collider="box", tris=(60, 260))
def step_stone(m, v):
    """A step from one block: 17 cm high, 38 deep, of which the next step covers a few centimetres. Shoes wear
    the front edge round and a shallow hollow into the middle, 6 to 12 mm after a few hundred years."""
    m.ground, m.shade = False, .5
    size = V((1.15, .38, .17))
    hx, hy, hz = size / 2
    worn = (.011, .007, .009)[v]
    off = (.05, -.10, 0)[v]
    xs = [-hx, -hx * .78, -hx * .36, 0, hx * .36, hx * .78, hx]

    def dip(x):
        t = (x / hx - off) / .8
        return worn * max(0, 1 - t * t) ** 1.5

    # cross-section from the lower front edge over the nose to the back: (y, z, how much of the wear it takes)
    section = [(-hy + .004, -hz, 0), (-hy, -hz + .02, 0), (-hy, hz - .030, 0), (-hy + .007, hz - .009, .7), (-hy + .026, hz, 1.25), (-hy + .16, hz, 1), (hy, hz, .25), (hy, -hz, 0)]
    bm = bmesh.new()
    rows = []
    for i, x in enumerate(xs):
        row = []
        for j, (y, z, w) in enumerate(section):
            end = i in (0, len(xs) - 1)
            px = x + (m.vary(.004) if not end else 0) - (math.copysign(.007, x) if end and j in (3, 4) else 0)
            py = y + (m.vary(.0035) if 1 <= j <= 2 and not end else 0) + (.9 * dip(x) if j == 3 else .5 * dip(x) if j == 4 else 0)
            row.append(bm.verts.new((px, py, z - w * dip(x) + (m.vary(.0016) if j == 5 else 0))))
        rows.append(row)
    k = len(section)
    for a, b in zip(rows, rows[1:]):
        for j in range(k):
            q = (j + 1) % k
            bm.faces.new((a[j], b[j], b[q], a[q]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if v == 1:
        cut(bm, V((-1, -1, 1.1)), .030)
    if v == 2:
        cut(bm, V((1, -1, .8)), .016)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.normal_update()
    base = ((.97, .935, .875), (.905, .885, .85), (.95, .90, .835))[v]

    def tone(p, n):
        c = base
        if n.z > .5:
            walk = max(0, 1 - ((p.x / hx - off) / .75) ** 2)
            c = times(c, .87 + .17 * walk)
            if p.y > hy * .25:                                                  # dirt in the corner below the next step
                c = times(c, .80)
            if abs(p.x) > hx * .7:
                c = mix(c, MOSS, .16)
        elif n.y < -.5:
            c = times(c, mix((.70, .67, .60), .97, (p.z + hz) / .07))
        return c

    skin(m, bm, size, tone, density=80, smooth=42, like=base, even=.8, aim=.94, pick=v)


# ---- rock ----------------------------------------------------------------------------------------

@model("rockFace", "Felsstufe", "Rock ledge", "stone", [[1.60, 1.10, .95], [1.45, .95, .90], [1.75, 1.25, 1.00]], variants=3, collider="box", tris=(200, 1300))
def rock_face(m, v):
    """Bedrock that looks out of a bank: layers of 10 to 50 cm lie on each other, all with the same lean. The soft
    thin ones have weathered back, the hard thick ones stand out and have lost their corners. Cracks are rare and
    never above each other, otherwise the eye sees masonry. The lowest layer and the back stay in the ground."""
    m.ground, m.shade, m.reach = True, .8, .5
    m.joint("*", "*")
    m.loose.append("*")
    w, h, d = ((1.60, 1.10, .95), (1.45, .95, .90), (1.75, 1.25, 1.00))[v]
    lean = (6, -8, 4)[v]
    # thickness, how far the front stands back (share of the depth), left end, right end, crack (share, or None)
    layers = (((.42, .06, .00, .05, None), (.12, .20, .04, .02, None), (.34, .02, .10, .22, .62), (.10, .26, .16, .20, None), (.17, .22, .05, .34, None)),
              ((.16, .16, .03, .00, None), (.44, .00, .00, .12, .30), (.11, .24, .10, .08, None), (.27, .16, .26, .02, None)),
              ((.36, .05, .02, .00, .70), (.13, .22, .00, .06, None), (.46, .00, .06, .00, None), (.11, .25, .20, .10, None), (.22, .18, .02, .30, .36)))[v]
    base = ((.90, .88, .845), (.93, .885, .815), (.86, .855, .845))[v]
    z = 0
    with m.at(turn=lean, about="Y"):
        for i, (t, back, le, ri, crack) in enumerate(layers):
            up = (z + t / 2) / h
            left, right = -w / 2 + le * w * .6, w / 2 - ri * w * .6
            xs = [left, right] if crack is None else [left, left + (right - left) * crack, right]
            thick = t > .2
            for k, (a, b) in enumerate(zip(xs, xs[1:])):
                front = -d / 2 * (1 - .38 * up - 1.3 * back - (.16 if k % 2 else 0))
                size = V((b - a + (.01 if crack else 0), d / 2 - front, t + .03))
                bm = box(size, .020, m)
                r = .5 + t
                # the ends break off slanting, so that no layer stops at a right angle
                cut(bm, V((-1, -m.rng.uniform(.5, 1.2), m.vary(.5))), m.rng.uniform(.10, .22) * (r if k == 0 else .35))
                cut(bm, V((1, -m.rng.uniform(.5, 1.2), m.vary(.5))), m.rng.uniform(.10, .22) * (r if k == len(xs) - 2 else .35))
                cut(bm, V((m.vary(.25), -1, 1.1)), .055 * r * m.rng.uniform(.7, 1.5))
                cut(bm, V((m.vary(.5), -1, .35)), .035 * r * m.rng.uniform(.6, 1.4))
                cut(bm, V((m.vary(.5), -1, -1)), .040 * r * m.rng.uniform(.6, 1.4))
                if thick:                                                       # a break runs across the face
                    cut(bm, V((.55, -1, m.vary(.3))), .05 * m.rng.uniform(.7, 1.4))
                    cut(bm, V((-.45, -1, m.vary(.3))), .05 * m.rng.uniform(.7, 1.4))
                    cut(bm, V((m.rng.choice((-1, 1)), -1, 1)), .12 * m.rng.uniform(.7, 1.3))
                for side in (-1, 1):
                    cut(bm, V((side, m.vary(.3), 1)), .035 * r * m.rng.uniform(.6, 1.6))
                tidy(bm, .016, .05)
                soften(bm, .016 if thick else .010, 22)
                own = .93 + m.rng.random() * .12
                last = i == len(layers) - 1

                def tone(p, n, own=own, last=last, t=t, up=up, thick=thick):
                    c = times(base, own * (.90 + .10 * max(0, n.z)) * (1 if thick else .86))
                    if n.z < -.3:
                        c = times(c, .6)
                    if n.z > .6:
                        c = mix(c, MOSS, .55 if last else .38)
                    c = times(c, mix((.62, .56, .47), 1, (up * h + p.z) / .28))
                    return c

                with m.part(f"ledge.{i}.{k}"), m.at(((a + b) / 2, (front + d / 2) / 2, z + t / 2), turn=m.vary(4)):
                    skin(m, bm, size, tone, density=70, smooth=42, like=base, even=.5, aim=.97, pick=i + k + v)
            z += t
    press(m, (w, h, d))


# ---- green ---------------------------------------------------------------------------------------

def spray(m, path, side, width, picture, tone, normal, flip=False, cup=.25, foot=.55):
    """Grass or leaves on a strip that bends along `path`, folded along its middle so that it is never seen on edge."""
    name, number, crop = picture[:3]
    s = V(side).normalized()
    rows = []
    for i, p in enumerate(path):
        p = V(p)
        along = (V(path[min(i + 1, len(path) - 1)]) - V(path[max(i - 1, 0)])).normalized()
        out = s.cross(along)
        rows.append([p - s * width / 2 - out * width * cup, p, p + s * width / 2 - out * width * cup])
    last = len(path) - 1
    patch(m, rows, (name, number), lambda i, j: tuple(min(1, c * (foot + (1 - foot) * min(1, i / last * 1.6))) for c in tone), normal, crop=crop, flip=flip)


@model("grassLip", "Grasnarbe", "Turf edge", "plant", [.62, .36, .46], variants=3, collider="none", material="sheet-cut", tris=(60, 220))
def grass_lip(m, v):
    """Turf that has grown over the top of a wall: the front blades lean out over the edge and hang down, the ones
    behind stand up and lean a little. The edge of the wall lies 12 cm behind the front of the model, 15 cm up."""
    rng = m.rng
    m.shade = .1
    n = 15
    for i in range(n):
        x = (-.5 + (i + .5) / n) * .48 + m.vary(.02)
        long = rng.uniform(.8, 1.15)
        drift = m.vary(.06)
        kind = i % 5
        if kind in (0, 2):                                                     # over the edge and down
            path = [(x, .05, .15), (x + drift * .4, -.03, .215 * (.9 + .1 * long)), (x + drift, -.10 * long, .17), (x + drift * 1.5, -.135 * long, .17 - .15 * long)]
        elif kind in (1, 3):                                                   # leaning out
            path = [(x, .06 + m.vary(.03), .14), (x + drift * .6, -.01, .14 + .13 * long), (x + drift * 1.4, -.10 * long, .14 + .17 * long)]
        else:                                                                  # upright behind
            path = [(x, .14 + m.vary(.05), .12), (x + drift, .12, .12 + .13 * long), (x + drift * 1.6, .07 + m.vary(.03), .12 + .23 * long)]
        t = rng.uniform(.58, .76)
        warm = rng.random()
        tone = (t, t, t * .94) if warm < .75 else (t, t * .93, t * .74)
        spray(m, path, (1, m.vary(.5), m.vary(.1)), rng.uniform(.17, .24), LUSH if i % 4 else FINE, tone, lambda p: V((p.x * .4, -.35, 1)).normalized(), flip=rng.random() < .5)
    press(m, (.62, .36, .46))


WEEDS = [[.34, .30, .30], [.30, .16, .28], [.36, .40, .30], [.24, .12, .24]]


@model("weed", "Unkraut", "Weeds", "plant", WEEDS, axis="y", variants=4, collider="none", material="sheet-cut", tris=(24, 140))
def weed(m, v):
    """What grows by itself at the foot of a wall: a nettle, a flat rosette, tall grass with ears, young grass."""
    rng = m.rng
    m.shade = .1
    count, low, high, lean, width = ((5, .17, .28, .30, .74), (6, .13, .17, 0, 0), (5, .26, .40, .30, .56), (4, .09, .13, .55, .95))[v]
    for i in range(count):
        a = i * 2.4 + m.vary(.4)
        o = V((math.cos(a), math.sin(a), 0))
        s = V((-o.y, o.x, 0))
        long = rng.uniform(low, high)
        light = lambda p: V((p.x * .8, p.y * .8, 1)).normalized()
        if v == 1:                                                              # dock: leaves rise and hang over
            rise = (.9, .55)[i % 2]
            t = rng.uniform(.66, .86)
            path = [o * .01, o * long * .5 + V((0, 0, long * .55 * rise + .01)), o * long + V((0, 0, long * (.75 if i % 2 == 0 else .2) * rise + .01))]
            spray(m, path, s, .074, ("crop", 0, (.06, .94)), (t * .95, t, t * .80), light, flip=i % 2 == 0, cup=.18, foot=.7)
            continue
        t = rng.uniform(.68, .88)
        picture, tone = (("hazel", 0, (.03, .97)), (t * .92, t, t * .78)) if v == 0 else (FINE if v == 2 and i % 2 == 0 else LUSH, (t, t, t * .94))
        start = o * rng.uniform(.01, .05)
        path = [start, start + o * long * lean * .4 + V((0, 0, long * .55)), start + o * long * lean * 1.1 + V((0, 0, long))]
        spray(m, path, s + V((m.vary(.5), m.vary(.5), 0)), long * width, picture, tone, light, flip=i % 2 == 0)
    press(m, WEEDS[v])


@model("jointMoss", "Moos in der Fuge", "Moss in a joint", "plant", [.30, .016, .045], variants=3, tris=(16, 70))
def joint_moss(m, v):
    """Cushions of moss in a joint between two stones: a low, torn line of olive green, dark along the edges."""
    m.ground, m.shade = False, 0
    n = 5
    w = m.window("hay", 120, .05)
    rows = []
    for i in range(n + 1):
        x = (i / n - .5) * .30 + (m.vary(.014) if 0 < i < n else 0)
        fat = ((.28, .95, .62, 1, .55, .25), (.25, .70, 1, .50, .92, .30), (.30, 1, .48, .80, 1, .22))[v][i] * m.rng.uniform(.88, 1.08)
        y = m.vary(.006)
        rows.append([V((x, y - .0225 * fat, 0)), V((x, y + m.vary(.005), .012 * fat + .003)), V((x, y + .0225 * fat, 0))])
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        for j in range(2):
            pts = [a[j], b[j], b[j + 1], a[j + 1]]
            t = [(.46, .54, .30) if k == 1 else (.29, .30, .185) for k in (j, j, j + 1, j + 1)]
            shade = .8 + .4 * m.rng.random()
            m.face(pts, [w.uv(p.x + .2, p.y + .024) for p in pts], [tuple(c * shade for c in q) for q in t], 75)
    press(m, (.30, .016, .045))


@model("pebble", "Kiesel", "Pebble", "stone", [[.060, .034, .046], [.052, .030, .044], [.070, .032, .050]], variants=3, tris=(10, 40))
def pebble(m, v):
    """Gravel and chips: few corners, because there are hundreds of them."""
    m.ground, m.shade = False, .2
    size = V(((.060, .046, .034), (.052, .044, .030), (.070, .050, .032))[v])
    k = 5 + v % 2
    pts = []
    for i in range(k):
        a = (i + m.vary(.25)) / k * TAU
        pts.append((math.cos(a) * size.x / 2, math.sin(a) * size.y / 2))
    bm = outline_body(pts, 0, [(size.z * .62, 0, None)], top=(m.vary(.006), m.vary(.006), size.z))
    for i, q in enumerate(bm.verts):
        if i < k:
            q.co.x *= .8
            q.co.y *= .8
    base = ((.95, .92, .87), (.82, .80, .78), (.93, .85, .74))[v]
    skin(m, bm, size, lambda p, n: times(base, .78 + .25 * max(0, n.z)), density=110, smooth=60, like=base, even=.6, aim=.97, pick=v)
    press(m, (size.x, size.z, size.y))

# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""What the joiner brings to a house: windows, shutters, doors, crates and the awning of a shop.

Painted wood is made of two strips: `paint`, tinted, and `wood` where the paint is gone. Both lie in
the same plane with a ragged line between them (`weathered`), so nothing flickers in the distance.
Vertical things stand on z = 0, the front looks to -Y.
"""

import math

from toolkit.craft import nail, pole, timber
from toolkit.finish import model
from toolkit.model import V, Window, rgb

# Linear colours on the strip `paint`. One family for shutters and doors, because a house repeats them.
GREEN = (.094, .130, .102)          # bottle green where eaves and frame protect it
CHALKY = (.190, .215, .176)         # the same paint after ten summers: paler, greyer
BARE = (.300, .245, .185)           # weathered wood, as a tone on `paint`
SKY = (.088, .094, .098)            # what old glass mirrors of the sky, as a tone on `plaster`: grey, hardly blue
CALM = (180, 60)                    # a spot of the plaster strip without cloud or scratch, 120 x 88 pixels
DIRT = (.60, .55, .47)              # factor: splashing water and dust


def clamp(t):
    return max(0.0, min(1.0, t))


def mix(a, b, t):
    t = clamp(t)
    a, b = rgb(a), rgb(b)
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def times2(a, k):
    return tuple(x * y for x, y in zip(rgb(a), rgb(k)))


def times(a, k):
    a, k = rgb(a), rgb(k)
    return tuple(min(1.0, x * y) for x, y in zip(a, k))


def drift(p, seed=0.0):
    """Slow change over a surface, -1 to 1: no two places of a painted wall are equally faded."""
    return (math.sin(p.x * 7.1 + p.z * 3.3 + seed * 1.7) + math.sin(p.x * -4.3 + p.z * 8.9 + seed * 2.9 + 1.3) + math.sin(p.z * 15.7 + p.x * 11.0 + seed * 4.1)) / 3


class Grain(Window):
    """The strip `paint` laid on longer than wide. At its own proportion the brushed and cracked paint
    looks like veins in marble; drawn out along the wood it reads as grain under paint."""

    LONG = .5

    def uv(self, along, across):
        return super().uv(along * self.LONG, across)


def strip_window(m, material, density, width, length):
    """A place on the strip. The knots of `paint` come back every 512 pixels; on white wood that is
    repeated by the hundred they would be marks to recognise it by, so most pieces (m.calm) are cut
    from the calm stretch between them, pixel 192 to 376, or at least without the largest knot."""
    w = m.window(material, density, width)
    if material == "paint" and m.rng.random() < getattr(m, "calm", 0):
        need = length * w.density * Grain.LONG
        if need <= 230:
            slack = 184 - need
            w.x = int(192 + (slack * m.rng.random() if slack > 30 else slack / 2 + m.vary(18))) + 512 * m.rng.randrange(1, 3)
        elif need <= 470:                       # long boards: at least past the big knot at 380 to 420
            w.x = int(420 + (472 - need) * m.rng.random()) + 512 * m.rng.randrange(0, 2)
    if material == "paint":
        w.__class__ = Grain
    return w


PLACE = {"x": lambda s, a, b: V((s, a, b)), "y": lambda s, a, b: V((b, s, a)), "z": lambda s, a, b: V((a, b, s))}


def stick(m, axis, outline, at, tone, material="paint", density=105, skip=(), ends=(False, False), cap=None, shift=None, smooth=0):
    """A moulded length of wood. outline: corners across the grain, counter-clockwise: (y, z) for
    axis x, (z, x) for y, (x, y) for z. at: places along the grain, rising. tone: f(point, side).
    shift: f(place) -> (da, db) moves the outline, for wood that has sagged."""
    place = PLACE[axis]
    rings = []
    for s in at:
        da, db = shift(s) if shift else (0, 0)
        rings.append([place(s, a + da, b + db) for a, b in outline])
    n = len(outline)
    f = tone if callable(tone) else (lambda p, j: tone)
    for j in range(n):
        if j in skip:
            continue
        q = (j + 1) % n
        width = math.hypot(outline[q][0] - outline[j][0], outline[q][1] - outline[j][1])
        w = strip_window(m, material, density, width, at[-1] - at[0])
        for i in range(len(at) - 1):
            pts = [rings[i][j], rings[i][q], rings[i + 1][q], rings[i + 1][j]]
            a, b = at[i] - at[0], at[i + 1] - at[0]
            m.face(pts, [w.uv(a, 0), w.uv(a, width), w.uv(b, width), w.uv(b, 0)], [f(p, j) for p in pts], smooth)
    for end, ring in ((ends[0], rings[0][::-1]), (ends[1], rings[-1])):
        if end:
            m.cap(ring, cap or material, density if (cap or material) != "endgrain" else 140, tone=f(sum(ring, V()) / n, -1))
    return rings


def patch(m, pts, window, grain, origin, tone, smooth=0):
    """A flat face whose texture is measured from `origin`, so that neighbours continue the picture."""
    pts = [V(p) for p in pts]
    n = V()
    for i in range(1, len(pts) - 1):
        n += (pts[i] - pts[0]).cross(pts[i + 1] - pts[0])
    a = V(grain)
    b = n.normalized().cross(a)
    f = tone if callable(tone) else (lambda p: tone)
    m.face(pts, [window.uv((p - origin).dot(a), (p - origin).dot(b)) for p in pts], [f(p) for p in pts], smooth)


def tongues(m, width, columns, low, high, tall=.25):
    """The ragged line up to which the paint is gone. Water creeps up in the grain: a low uneven edge,
    now and then a narrow sliver that leans with the grain. Returns [(place, height)]."""
    xs, hs = [0.0], [low + (high - low) * .3 * m.rng.random()]
    for _ in range(columns):
        h = low + (high - low) * .35 * m.rng.random() ** 1.5
        if m.rng.random() < tall:               # a sliver: steep on one side, running out on the other
            a, b = m.rng.uniform(.35, .6), m.rng.uniform(.9, 1.5)
            peak = low + (high - low) * m.rng.uniform(.5, .9)
            steps = [(.65 * a, .42), (a, 1), (a + .25 * b, .80), (a + .55 * b, .34), (a + b, 0)]
            if m.rng.random() < .5:
                steps = [((a + b) - x, q) for x, q in steps[::-1]][1:] + [(a + b, 0)]
            x0 = xs[-1]
            xs += [x0 + x for x, _ in steps]
            hs += [h + (peak - h) * q for _, q in steps]
        else:
            xs.append(xs[-1] + m.rng.uniform(.6, 1.8))
            hs.append(h)
    k = width / xs[-1]
    return [(x * k, h) for x, h in zip(xs, hs)]


def weathered(m, corner, right, up, height, line, grain, paint, wood, levels=(), foot=None, density=80):
    """A flat painted face, bare below the ragged `line`. corner: lower left, seen from outside.
    grain: direction of the wood. paint, wood: f(point) -> tone. levels: heights where the tone of
    the paint is set anew. foot: heights of the lower edge itself, for ends eaten by the wet."""
    right, up, grain = V(right), V(up), V(grain)
    corner = V(corner)
    width = line[-1][0]
    along = abs(right.dot(grain)) > .5
    room = height if along else width
    origin = corner + (right * width if right.dot(grain) < -.5 else V())
    n = right.cross(up)
    if not along and m.rng.random() < .5:       # turned end for end, as the boards come from the pile
        grain = -grain
        origin = corner + up * height
    b = n.cross(grain)
    if b.dot(right if not along else up) < 0:               # measured from the other side: uv must not go below zero
        origin = origin + (up * height if along else right * width)
    wp = strip_window(m, "paint", density, room, width if along else height)
    ww = m.window("wood", density, room)
    thin = lambda p: mix(paint(p), (.25, .235, .19), .55)       # next to the bare wood the paint is worn thin
    foot = foot or [0.0] * len(line)
    at = lambda s, t: corner + right * s + up * t
    top = [max(h, f + .0) for (_, h), f in zip(line, foot)]
    first = max(top) + .018 if levels else height
    for i in range(len(line) - 1):
        (s0, _), (s1, _) = line[i], line[i + 1]
        h0, h1, f0, f1 = top[i], top[i + 1], foot[i], foot[i + 1]
        low = [at(s0, f0), at(s1, f1)] + ([at(s1, h1)] if h1 > f1 + 1e-4 else []) + ([at(s0, h0)] if h0 > f0 + 1e-4 else [])
        if len(low) > 2:
            patch(m, low, ww, grain, origin, wood)
        edge = (at(s0, h0), at(s1, h1))
        patch(m, [*edge, at(s1, first), at(s0, first)], wp, grain, origin, lambda p, e=edge: thin(p) if min((p - q).length for q in e) < 1e-6 else paint(p))
    rows = [first] + [z for z in levels if z > first + .01] + [height] if levels else []
    for z0, z1 in zip(rows, rows[1:]):
        patch(m, [at(0, z0), at(width, z0), at(width, z1), at(0, z1)], wp, grain, origin, paint)
    return top


def strap(m, name, x0, x1, z, y, out, half=(.021, .012), nails=(), thick=.0035, drop=0.0, tone=.9, eye=None):
    """Hinge strap forged out of flat iron: broad at the eye, hammered thinner towards a round tip.
    y: the wood it lies on, out: -1 in front, 1 at the back."""
    tone = times(tone, (.245, .225, .200))      # forged, oiled, a breath of rust
    with m.part(f"{name}.strap"):
        mid = (x0 + x1) / 2
        tip = x1 - half[1] * 1.3
        shape = [(x0, -half[0]), (mid, -(half[0] + half[1]) / 2), (tip, -half[1]), (x1 - .003, -half[1] * .45), (x1, half[1] * .2), (tip, half[1]), (mid, (half[0] + half[1]) / 2), (x0, half[0])]
        slope = lambda x: drop * (x - x0) / (x1 - x0)
        face = [V((x, y + out * thick, z + b + slope(x))) for x, b in shape]
        back = [V((x, y - out * .0006, z + b + slope(x))) for x, b in shape]
        if out > 0:
            face, back = face[::-1], back[::-1]
        w = m.window("ironWorn", 110, half[0] * 2.2)
        for a, b, c, d in ((0, 1, 6, 7), (1, 2, 5, 6), (2, 3, 4, 5)):
            m.flat([face[a], face[b], face[c], face[d]], w, tone, along=(1, 0, 0))
        n = len(face)
        for k in range(n):
            q = (k + 1) % n
            if shape[k][0] == shape[q][0] == x0 and out < 0:
                continue
            m.flat([back[k], back[q], face[q], face[k]], w, times(tone, 1.25), along=face[q] - face[k])
    for k, x in enumerate(nails):
        with m.part(f"{name}.nail.{k}"):
            nail(m, (x, y + out * (thick - .0005), z + slope(x) + (.003 if k % 2 else -.003)), (0, out, 0), .0065, "ironWorn", (.34, .32, .29))
    if eye:
        with m.part(f"{name}.eye"):
            r, half_ = eye
            pole(m, [(x0 + r * .6, y + out * r * .7, z - half_), (x0 + r * .6, y + out * r * .7, z + half_)], r, "ironWorn", 110, sides=6, cap="ironWorn", tone=tone)
    m.joint(f"{name}.*", "*")


# ---- window ------------------------------------------------------------------------------------

def pleats(m, n, low=.70):
    """Brightness of the borders between the folds of a curtain: hill and valley in turn."""
    return [(1.0 - m.rng.random() * .10) if i % 2 else low + m.vary(.07) for i in range(n + 1)]


def glass(m, x0, x1, z0, z1, y, top, low, cloth=None):
    """One pane with what is seen in it. The sky is mirrored in the upper half, the street in the lower;
    every old pane stands a little differently, so each has its own brightness. Cloth behind the glass
    lies in the plane of the glass: cloth = (kind, f) with f(z) -> x of its free edge, or its height."""
    bright = max(rgb(top)) > 1                  # clear sky in the pane: the strip `glass` is too dark for it
    w = m.window("plaster", 60, x1 - x0) if bright else m.window("glass", 60, x1 - x0)
    if bright:                                  # glass is smooth: no stain of the plaster may show on it
        w.x, w.y, w.density = *CALM, min(w.density, 88 / (x1 - x0), 120 / (z1 - z0))
    if bright:
        top, low = times2(top, SKY), times2(low, SKY)
    span = z1 - z0
    sky = lambda p: mix(low, top, clamp((p.z - z0) / span) ** 1.5)

    def put(pts, win, tone):
        pts = [V((x, y, z)) for x, z in pts]
        m.face(pts, [win.uv(p.z - z0, p.x - x0) for p in pts], [tone(p) for p in pts])

    def rows(a, b, za, zb):
        zs = [za, za + (zb - za) * .55, zb]
        for p, q in zip(zs, zs[1:]):
            put([(a, p), (b, p), (b, q), (a, q)], w, sky)

    if not cloth:
        return rows(x0, x1, z0, z1)
    c = m.window("cloth", 80, x1 - x0)
    kind, f, white = cloth
    if kind == "half":                          # short curtain on a rod across the lower panes
        n = max(4, round((x1 - x0) / .024))
        steps = [m.rng.uniform(.35, 1.0) if m.rng.random() < .6 else m.rng.uniform(1.1, 2.0) for _ in range(n)]
        xs = [x0 + (x1 - x0) * sum(steps[:i]) / sum(steps) for i in range(n + 1)]
        k = pleats(m, n, .74)
        hang = m.vary(.004)                     # the rod is never quite level
        tops = [f + hang * (i / n - .5) - (.0016 if i % 2 else 0) for i in range(n + 1)]
        for i in range(n):
            shade = {round(xs[i], 5): k[i], round(xs[i + 1], 5): k[i + 1]}
            tone = lambda p, s=shade: times(white, s[round(p.x, 5)] * (.80 + .20 * (p.z - z0) / span))
            put([(xs[i], z0), (xs[i + 1], z0), (xs[i + 1], tops[i + 1]), (xs[i], tops[i])], c, tone)
            put([(xs[i], tops[i]), (xs[i + 1], tops[i + 1]), (xs[i + 1], z1), (xs[i], z1)], w, lambda p: times(low, .8))
    elif kind == "side":                        # long curtain drawn to the side where the wall is
        zs = [z0, z0 + span * .5, z1]
        n = 4
        k = f[1]
        for p, q in zip(zs, zs[1:]):
            edge = (f[0](p), f[0](q))
            wall = x0 if f[2] < 0 else x1
            for i in range(n):
                a, b = [(wall + (e - wall) * i / n, wall + (e - wall) * (i + 1) / n) for e in edge]
                pts = [(a[0], p), (a[1], p), (b[1], q), (b[0], q)]
                s = [k[i], k[i + 1], k[i + 1], k[i]]
                if f[2] > 0:
                    pts, s = pts[::-1], s[::-1]
                vs = [V((x, y, z)) for x, z in pts]
                m.face(vs, [c.uv(v.z - z0, v.x - x0) for v in vs], [times(white, t) for t in s])
            pts = [(edge[0], p), (x1, p), (x1, q), (edge[1], q)] if f[2] < 0 else [(x0, p), (edge[0], p), (edge[1], q), (x0, q)]
            put(pts, w, sky)
    elif kind == "shade":                       # linen blind, let down by hand and never quite level
        cut = lambda x: max(z0, min(z1, f[0] + f[1] * (x - x0) / (x1 - x0)))
        a, b = cut(x0), cut(x1)
        hem = .010
        c = m.window("plaster", 80, x1 - x0)    # smooth stiff linen
        if max(a, b) <= z0 + 1e-6:
            put([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], c, lambda p: times(white, .82 + .18 * (p.z - z0) / span))
        elif min(a, b) >= z1 - 1e-6:
            rows(x0, x1, z0, z1)
        else:
            put([(x0, a + hem), (x1, b + hem), (x1, z1), (x0, z1)], c, lambda p: times(white, .9 + .1 * (p.z - a) / (z1 - a)))
            put([(x0, a), (x1, b), (x1, b + hem), (x0, a + hem)], c, lambda p: times(white, .62))
            put([(x0, z0), (x1, z0), (x1, b), (x0, a)], w, lambda p: times(low, .45 if p.z > z0 + .01 else .9))


def casement(m, name, x0, x1, z0, z1, bars, paint, panes, drip=True):
    """A glazed sash: stiles run through, rails are tenoned between them, the glass lies in putty.
    Front of the wood at y = -.015, thickness 32 mm (usual for small house windows before 1950)."""
    st, top, low = .036, .034, .046             # widths of stile, top rail and bottom rail
    f, b = -.015, .017
    c = .003
    gx0, gx1, gz0, gz1 = x0 + st, x1 - st, z0 + low, z1 - top
    for side, (a, e) in (("l", (x0, gx0)), ("r", (gx1, x1))):
        with m.part(f"{name}.stile.{side}"):
            stick(m, "z", [(a, f), (e - c, f), (e, f + c), (e, b), (a, b)] if side == "l" else [(a, f + c), (a + c, f), (e, f), (e, b), (a, b)],
                  [z0, z0 + .05, (z0 + z1) / 2, z1], paint, ends=(True, True))
    d = .0008                                   # the rails stand back by a shaving: the joint shows
    with m.part(f"{name}.rail.top"):
        stick(m, "x", [(f + d, gz1 + c), (f + d + c, gz1), (b - d, gz1), (b - d, z1), (f + d, z1)], [gx0, (gx0 + gx1) / 2, gx1], paint)
    with m.part(f"{name}.rail.low"):
        stick(m, "x", [(f + d, z0), (b - d, z0), (b - d, gz0), (f + d + c, gz0), (f + d, gz0 - c)], [gx0, (gx0 + gx1) / 2, gx1], paint)
    # putty: a bevel all around, from the edge of the wood down to the glass
    g, p = -.005, .008
    with m.part(f"{name}.putty"):
        o = [(gx0, gz0), (gx1, gz0), (gx1, gz1), (gx0, gz1)]
        i = [(gx0 + p, gz0 + p), (gx1 - p, gz0 + p), (gx1 - p, gz1 - p), (gx0 + p, gz1 - p)]
        for k in range(4):
            q = (k + 1) % 4
            pts = [V((o[k][0], f + c + .001, o[k][1])), V((o[q][0], f + c + .001, o[q][1])), V((i[q][0], g, i[q][1])), V((i[k][0], g, i[k][1]))]
            w = strip_window(m, "paint", 80, .014, (pts[1] - pts[0]).length)
            m.flat(pts, w, [times(paint(t, 90), (.86, .84, .79) if k else (.66, .62, .55)) for t in pts], along=pts[1] - pts[0])
    edges = [gz0 + p]
    for n, z in enumerate(bars):                # glazing bars: a narrow nose between two bevels of putty
        with m.part(f"{name}.bar.{n}"):
            stick(m, "x", [(f + .002, z - .0035), (g, z - .011), (b - .004, z - .009), (b - .004, z + .009), (g, z + .011), (f + .002, z + .0035)],
                  [gx0 + .002, (gx0 + gx1) / 2, gx1 - .002], lambda q, j: times(paint(q, j), (.84, .82, .77) if j == 4 else 1))
        edges += [z - .011, z + .011]
    edges.append(gz1 - p)
    for n in range(0, len(edges), 2):
        with m.part(f"{name}.glass.{n // 2}"):
            top_, low_, cloth = panes(n // 2, edges[n], edges[n + 1])
            glass(m, gx0 + p, gx1 - p, edges[n], edges[n + 1], g, top_, low_, cloth)
            q = [V((x, g + .005, z)) for x, z in ((gx1, edges[n] - .008), (gx0, edges[n] - .008), (gx0, edges[n + 1] + .008), (gx1, edges[n + 1] + .008))]
            m.flat(q, m.window("glass", 60, .4), [(.6, .6, .6)] * 2 + [(.95, .95, .95)] * 2, along=(0, 0, 1))
    if drip:                                    # weather bar: throws the rain off the joint below
        with m.part(f"{name}.drip"):
            z = z0 + .004
            stick(m, "x", [(-.0385, z + .009), (-.034, z), (-.027, z + .004), (f - .0005, z + .004), (f - .0005, z + .034), (-.037, z + .017)],
                  [x0 + .004, x0 + (x1 - x0) * .36, x0 + (x1 - x0) * .7, x1 - .004], lambda q, j: paint(q, 100 + j), ends=(True, True))
    m.joint(f"{name}.*", f"{name}.*")


@model("window", "Fenster", "Window", "wall", [.8, .5, .08], variants=3, tris=(300, 1500))
def window(m, v):
    # A lying window of a small house: fixed frame with a rebate, two casements that open inwards, the
    # right one carries the strip that covers the joint. Sizes: frame 45 mm, casement wood 36 mm,
    # glazing bars 22 mm (experience values of German farmhouse windows about 1900).
    # Houses get the same joinery in every window and differ by how people live behind it:
    # 0 short curtains, 1 curtains drawn aside, 2 blind half down on the right, left casement ajar.
    m.ground = False
    m.reach, m.shade, m.calm = .10, .85, .85
    base = ((.70, .70, .655), (.70, .675, .60), (.64, .65, .62))[v]
    seed = (1.0, 5.2, 9.4)[v]

    def paint(p, j):
        wet = clamp(1 - (p.z - .02) / .10)                  # rain stands on everything near the sill
        bare = wet * (.50 + .45 * drift(p * 2.3, seed))
        if j >= 100:                                        # weather bar: its nose has lost most of its paint
            bare = (.30 if j in (105, 100) else .12) + .35 * drift(p * 3.1, seed + 2)
        t = mix(times(base, 1 - .05 * (1 + drift(p, seed))), (.36, .31, .25), bare)
        return times(t, mix(1, (.80, .77, .70), wet * .8))

    a, h, s = .355, .455, .050                              # clear opening of the frame: half width, top, sill
    f, b = -.029, .0415
    for name, k in (("l", -1), ("r", 1)):
        with m.part(f"frame.{name}"):
            o = [(.400 * k, f), ((a - .007 + .005) * k, f), ((a - .007) * k, f + .005), ((a - .007) * k, -.0165), (a * k, -.0165), (a * k, b), (.400 * k, b)]
            stick(m, "z", o if k < 0 else o[::-1], [0, .05, .13, .32, .5], paint, ends=(True, True))
    with m.part("frame.head"):
        stick(m, "x", [(f + .001, h - .002), (f + .006, h - .007), (-.0165, h - .007), (-.0165, h), (b - .001, h), (b - .001, .5), (f + .001, .5)], [-a + .0005, 0, a - .0005], paint)
    with m.part("frame.sill"):
        stick(m, "x", [(-.0365, 0), (b - .001, 0), (b - .001, s), (-.0165, s), (-.0365, s - .012)], [-a + .0005, -.12, .15, a - .0005], lambda p, j: paint(p, 103 if j == 3 else j))
    m.joint("frame.*", "*")

    bars = (.262, .262, .262)[v]
    white = (.62, .76, .90)                                 # cloth seen through glass: duller and cooler

    def panes(side):
        def at(n, z0, z1):
            # upper panes mirror the sky, lower ones what stands opposite
            glow = ((2.5, 1.7), (2.9, 2.0), (1.8, 2.6))[v][side]
            top, low = (glow, glow * .55) if n else (min(1, glow * .40), glow * .17)
            cloth = None
            if v == 0 and n == 0:
                cloth = ("half", z1 - (.007, .012)[side], white)
            if v == 1:
                k = -1 if side == 0 else 1
                wall = .36 * k
                wide = (.115, .085)[side]
                reach = lambda z: wall - k * wide * (1.15 - .62 * clamp((.30 - z) / .16) ** .7)
                cloth = ("side", (reach, folds[side], k), white)
            if v == 2 and side == 1:
                cloth = ("shade", (.232, .006), (.34, .34, .29))
            return top, low, cloth
        return at

    folds = [pleats(m, 4, .62), pleats(m, 4, .62)]
    z0, z1 = s + .003, h - .002
    if v == 2:
        # two centimetres open and held by the hook: the air of a mild morning
        with m.at((-.352, .017, 0), 2.9):
            with m.at((.352, -.017, 0)):
                casement(m, "left", -.352, -.001, z0, z1, [bars], paint, panes(0))
    else:
        casement(m, "left", -.352, -.001, z0, z1, [bars], paint, panes(0))
    with m.at((.352, 0, .30), (.10, -.18, .12)[v], "Y"):    # hangs a little on its hinges
        with m.at((-.352, 0, -.30)):
            casement(m, "right", .001, .352, z0, z1, [bars], paint, panes(1))
            with m.part("right.cover"):
                stick(m, "z", [(-.017, -.0155), (-.017, -.024), (-.010, -.030), (.010, -.030), (.017, -.024), (.017, -.0155)], [z0 + .036, .15, .30, z1 - .006], paint, ends=(True, True))
    m.joint("right.*", "*")
    m.joint("left.*", "*")


# ---- shutter -----------------------------------------------------------------------------------

def calm_line(m, width, low, high):
    """The border of the paint on a board that is looked after: nearly level, a little higher at one end."""
    a, b = m.rng.uniform(low, high), m.rng.uniform(low, high)
    return [(0, a), (width * m.rng.uniform(.3, .45), (a * 2 + b) / 3 + m.vary(.003)), (width * m.rng.uniform(.6, .8), (a + b * 2) / 3 + m.vary(.003)), (width, b)]


@model("shutter", "Fensterladen", "Shutter", "wall", ([[.42, .85, .05]] * 3 + [[.45, 1.25, .048]] * 2) * 2, axis="y", variants=10, tris=(200, 1000))
def shutter(m, v):
    # 0 to 2 boarded, 3 and 4 with louvres (town.js draws only from 0 to 2). 5 to 9 are the same five with the
    # hinges on the other side, so that both leaves of a window can show their backs when they stand open.
    if v > 4:
        from pieces.walls import mirror
        shutter(m, v - 5)
        return mirror(m)
    if v > 2:
        from pieces.walls import louvres
        return louvres(m, v - 3)
    # Boards side by side, nailed through onto two ledges at the back, hung on two long straps. Both
    # sides are seen: closed the front, folded back against the wall the back. All three are of the same
    # kind, because a window takes any two of them as a pair; they differ in the number and width of
    # the boards, in the brace and in what sun and rain have left of the paint.
    # Boards 20 mm, ledges 17 mm, straps 4 mm iron (experience values).
    m.ground = False
    m.reach, m.shade, m.calm = .050, 1.0, 1.0
    seed = (2.0, 6.1, 11.3)[v]
    widths = ((.150, .118, .152), (.098, .122, .092, .108), (.128, .168, .124))[v]
    lows = ((.0, .0035, .0), (.002, .0, .007, .001), (.0, .0, .004))[v]
    highs = ((.85, .85, .8475), (.848, .85, .85, .846), (.85, .8465, .85))[v]
    worn = (.55, .95, .30)[v]                                   # how much paint the weather has taken
    f, b = -.016, .003                                          # faces of the boards
    joints = [.118, .715]                                       # height of ledges and straps

    def paint(p):
        low = clamp((.42 - p.z) / .40)
        sun = .28 + .50 * low * worn + .22 * drift(p * 1.6, seed)
        t = mix(GREEN, CHALKY, sun)                             # the lowest hand's breadth is chalky and thin, not torn
        return times(mix(t, BARE, .30 * worn * clamp(1 - p.z / .13) ** 1.5), mix(1, (.86, .84, .78), clamp(1 - p.z / .10)))

    def wood(p):
        return times((.72, .71, .69), mix(.72, 1.0, clamp(p.z / .10)))

    x = -.21
    boards = []
    for i, w in enumerate(widths):
        x0, x1 = x, x + w
        x += w
        z0, z1 = lows[i], highs[i]
        boards.append((x0, x1))
        k = V(rgb(.93 + m.vary(.07)))
        pt, wt = (lambda p, k=k: times(paint(p), k)), (lambda p, k=k: times(wood(p), k))
        c = .0045                                               # planed edges: the joint shows as a V
        with m.part(f"board.{i}"):
            high = .014 + .034 * worn
            line = calm_line(m, x1 - x0 - 2 * c, .003, high * .25 + .002)
            nibble = [m.rng.random() * .0012 for _ in line]     # a straight saw cut, a little worn
            weathered(m, (x0 + c, f, z0), (1, 0, 0), (0, 0, 1), z1 - z0, line, (0, 0, 1), pt, wt, levels=(.098, .138, .175, .45, .655, .695, .735), foot=nibble)
            e_ = .0028
            line = calm_line(m, x1 - x0 - 2 * e_, .002, high * .2 + .002)
            weathered(m, (x1 - e_, b, z0), (-1, 0, 0), (0, 0, 1), z1 - z0, line, (0, 0, 1), lambda p: times(pt(p), .92), wt, levels=(.077, .159, .36, .502, .655, .674, .756))
            edge = lambda p, j: mix(times(CHALKY, .95), BARE, .25 + .9 * clamp((.40 - p.z) / .4) * worn + .35 * drift(p * 3, seed + i))
            o = [(x0, f + c), (x0 + c, f), (x1 - c, f), (x1, f + c), (x1, b - e_), (x1 - e_, b), (x0 + e_, b), (x0, b - e_)]
            dull = lambda p, j: times(edge(p, j), .45 if j in (4, 6) else .8)
            stick(m, "z", o, [z0, z0 + .12, z0 + .34, z1], dull, skip=(1, 5))
            for z, up in ((z0, -1), (z1, 1)):                   # saw cuts
                ring = [V((a, y, z)) for a, y in o]
                m.cap(ring if up > 0 else ring[::-1], "endgrain", tone=.55 if up < 0 else .80)
    for n, z in enumerate(joints):
        with m.part(f"ledge.{n}"):
            h, d = .036, .0150
            x0, x1 = -.200 + m.vary(.004), .198 + m.vary(.004)
            tilt = m.vary(.004)
            o = [(b, -h), (b + d - .004, -h), (b + d, -h + .005), (b + d, h - .007), (b + d - .006, h), (b, h)]
            stick(m, "x", o, [x0, -.06, .07, x1], lambda p, j: mix(times(paint(p), .96), BARE, (.45 if j in (3, 1) else .0) + .22 * drift(p * 3, seed + n)),
                  ends=(True, True), skip=(5,), shift=lambda s: (0, z + tilt * s / .2))
            for k, (a, e) in enumerate(boards):
                if k % 2 == n % 2 or len(boards) == 3:
                    nail(m, ((a + e) / 2 + m.vary(.02), b + d, z + (.018 if k % 2 else -.018)), (0, 1, 0), .0045, "ironWorn", .55)
    if v != 0:                                                  # brace: foot on the hinge side, carries the free corner
        with m.part("brace"):
            p, q = V((-.155, b, joints[0] + .037)), V((.150, b, joints[1] - .037))
            hw, d = .029, .0135
            ring = [V((p.x - hw * .9, 0, p.z)), V((p.x + hw * .9, 0, p.z)), V((q.x + hw * .9, 0, q.z)), V((q.x - hw * .9, 0, q.z))]
            out, back = [r + V((0, b + d, 0)) for r in ring], [r + V((0, b, 0)) for r in ring]
            w = strip_window(m, "paint", 80, .07, (q - p).length)
            g = (q - p).normalized()
            four = [out[1], out[0], out[3], out[2]]             # one face: stays straight when the shutter is made longer
            m.flat(four, w, [times(paint(c), .97) for c in four], along=g)
            for a, e in ((1, 2), (3, 0)):
                m.flat([back[a], out[a], out[e], back[e]], w, [times(mix(paint(c), BARE, .3), .9) for c in (back[a], out[a], out[e], back[e])], along=g)
        m.joint("brace", "*")
    for n, z in enumerate(joints):
        xs = [a + (e - a) * .5 for a, e in boards][: len(boards)]
        strap(m, f"front.{n}", -.205, .150 - .02 * n, z, f, -1, half=(.0155, .0085), nails=[-.178] + xs[1:-1] + [.118 - .02 * n], thick=.0035, drop=(-.003, .0)[n], tone=.80, eye=(.0048, .024))
        strap(m, f"back.{n}", -.205, -.02, z, b + .0150, 1, half=(.0145, .0100), nails=[-.165, -.045], thick=.0035, tone=.75)
    m.joint("board.*", "ledge.*")


# ---- door --------------------------------------------------------------------------------------

def lever(m, name, x, y, z, out, plate, towards=-1):
    """Lever on a long plate with keyhole. x, z: middle of the spindle; out: -1 front, 1 back."""
    w_, above, below = plate
    with m.part(f"{name}.plate"):
        c = .006
        shape = [(-w_ + c, -below), (w_ - c, -below), (w_, -below + c), (w_, above - c), (w_ - c, above), (-w_ + c, above), (-w_, above - c), (-w_, -below + c)]
        face = [V((x + a * (1 if out < 0 else -1), y + out * .003, z + b)) for a, b in shape]
        back = [V((p.x, y - out * .0006, p.z)) for p in face]
        m.cap(face, "ironWorn", 120, tone=(.30, .32, .30))
        for k in range(8):
            q = (k + 1) % 8
            m.flat([back[k], back[q], face[q], face[k]], m.window("ironWorn", 120, .006), (.46, .45, .42), along=face[q] - face[k])
    with m.part(f"{name}.neck"):
        pole(m, [(x, y, z), (x, y + out * .006, z), (x, y + out * .016, z)], [.0115, .0100, .0072], "ironWorn", 120, sides=7, cap="ironWorn", tone=(.50, .49, .46))
    with m.part(f"{name}.grip"):                # drop-forged: round at the neck, flatter and thicker at the end
        h = y + out * .0165
        pole(m, [(x - towards * .008, h, z), (x + towards * .016, h + out * .0015, z + .001), (x + towards * .055, h, z + .0015), (x + towards * .092, h, z - .001), (x + towards * .108, h - out * .003, z - .005)],
             [.0068, .0072, .0068, .0076, .0062], "ironWorn", 120, sides=6, cap="ironWorn", tone=(.72, .72, .69), smooth=50)
    with m.part(f"{name}.keyhole"):
        zk, yy = z - below * .58, y + out * .0036
        s = 1 if out < 0 else -1
        ring = [V((x + a * s, yy, zk + b)) for a, b in ((-.0022, -.010), (.0022, -.010), (.0022, .002), (.0045, .006), (.0, .0115), (-.0045, .006), (-.0022, .002))]
        m.cap(ring, "iron", 120, tone=.10)
    m.joint(f"{name}.*", "*")


def rim(m, name, z, y, half=.045, r=.0068, x=-.468):
    """Knuckles of a lift-off hinge: two sleeves on one pin, with a dark joint between."""
    with m.part(f"{name}.pin"):
        pole(m, [(x, y, z - half), (x, y, z - .001)], r, "ironWorn", 120, sides=7, cap="ironWorn", tone=(.27, .25, .22))
        pole(m, [(x, y, z + .001), (x, y, z + half)], r * .96, "ironWorn", 120, sides=7, cap="ironWorn", tone=(.27, .25, .22))
    m.joint(f"{name}.*", "*")


def rectangle(m, rings, side, tone, inner=None):
    """Mitred mouldings around a panel. rings: (inset, y) from outside in, on the rectangle `side`
    (x0, x1, z0, z1); the last ring is closed by the field. Front for rising..., see `flip`."""
    x0, x1, z0, z1 = side
    flip = inner == "back"
    corners = []
    for d, y in rings:
        c = [V((x0 + d, y, z0 + d)), V((x1 - d, y, z0 + d)), V((x1 - d, y, z1 - d)), V((x0 + d, y, z1 - d))]
        corners.append([c[1], c[0], c[3], c[2]] if flip else c)
    for i in range(len(rings) - 1):
        for k in range(4):
            q = (k + 1) % 4
            pts = [corners[i][k], corners[i][q], corners[i + 1][q], corners[i + 1][k]]
            along = pts[1] - pts[0]
            w = strip_window(m, "paint", 100, .05, along.length)
            m.flat(pts, w, [tone(p, i, k) for p in pts], along=along)
    a, b, c, d = corners[-1]
    w = strip_window(m, "paint", 62, abs(b.x - a.x), (d - a).length)
    cut = [0, .22, .6, 1]
    for s, t in zip(cut, cut[1:]):              # field in one piece: the grain runs on over the cuts
        patch(m, [a.lerp(d, s), b.lerp(c, s), b.lerp(c, t), a.lerp(d, t)], w, (0, 0, 1), b, lambda p: tone(p, len(rings), 0))


@model("door", "Haustür", "House door", "wall", [[.95, 2.1, .09]] * 2 + [[1.02, 1.9, .093], [1.02, 1.9, .087], [1.02, 1.9, .093]], axis="y", variants=5, collider="box", tris=(300, 1700))
def door(m, v):
    # 0 and 1 are leaves without a frame. 2 to 4 are whole doors with frame, hinges and a dark plane behind.
    if v > 1:
        from pieces.walls import door_set
        return door_set(m, v - 2)
    # Hangs on the left (-X) and opens towards the front, so both sides are seen. Leaf 40 mm with a
    # rebate all around: the front half laps over the frame by 10 mm and keeps out the draught.
    # Lever at 1.05 m (usual height). Iron and weather bar stay within the 25 mm left on each side.
    # 0: framed, stiles through, rails tenoned, four raised panels. 1: boarded, ledged and braced.
    m.reach, m.shade, m.calm = .070, 1.0, 1.0
    m.grime = (.16, (.80, .77, .70))
    f, b = -.020, .020
    X0, X1 = -.470, .475
    seed = (3.3, 8.8)[v]
    worn = (.45, .85)[v]

    def paint(p):
        low = clamp((.75 - p.z) / .7)
        t = mix(GREEN, CHALKY, .16 + (.50 + .25 * worn) * low * low + .32 * drift(p * .8, seed))
        hand = clamp(1 - math.hypot((p.x - .39) / .10, (p.z - 1.0) / .20))      # fingers around the handle
        return mix(t, (.15, .16, .12), hand * .5)

    def wood(p):
        return times((.72, .70, .67), mix(.66, 1.0, clamp(p.z / .20)))

    half = lambda p: times(paint(p), .9)
    if v == 0:
        st = .118
        xl, xr = X0 + st, X1 - st
        lap = .010
        for name, (a, e), k in (("l", (X0, xl), 0), ("r", (xr, X1), 1)):
            with m.part(f"stile.{name}"):
                c = .003
                o = [(a, f), (e, f), (e, b), (a + lap, b), (a + lap, 0), (a, 0)] if k == 0 else [(a, f), (e, f), (e, 0), (e - lap, 0), (e - lap, b), (a, b)]
                line = tongues(m, e - a, 7, .004, .075, .25)
                weathered(m, (a, f, 0), (1, 0, 0), (0, 0, 1), 2.1, line, (0, 0, 1), paint, wood, levels=(.20, .50, .82, 1.24, 1.55), density=62)
                edge = lambda p, j: mix(paint(p), BARE, .15 + .5 * clamp((.5 - p.z) / .5) + .25 * drift(p * 2.2, seed))
                back = 2 if k == 0 else 4
                stick(m, "z", o, [0, .12, .5, 1.0, 1.25, 2.1], lambda p, j, b=back: mix(half(p), BARE, .5 * clamp(1 - p.z / .12)) if j == b else edge(p, j), density=62, skip=(0,), ends=(True, True))
        d, slit = .0009, .0013
        for n, (z0, z1) in enumerate(((.01, .23), (.91, 1.06), (1.99, 2.085))):
            for side, xj in enumerate((xl, xr)):
                with m.part(f"tenon.{n}.{side}"):
                    stick(m, "x", [(f + .005, z0), (b - .005, z0), (b - .005, z1), (f + .005, z1)], [xj - .003, xj + .003], .03, ends=(True, True))
        m.joint("tenon.*", "*")
        rails = [("low", 0, .235), ("lock", .905, 1.065), ("top", 1.985, 2.1)]
        for name, z0, z1 in rails:
            with m.part(f"rail.{name}"):
                back = b - d if name != "top" else b - d
                if name == "low":
                    line = tongues(m, xr - xl - 2 * slit, 16, .006, .060, .25)
                    weathered(m, (xl + slit, f + d, z0), (1, 0, 0), (0, 0, 1), z1 - z0, line, (1, 0, 0), paint, wood, levels=(.11,), density=80)
                    stick(m, "x", [(f + d, z0), (back, z0), (back, z1), (f + d, z1)], [xl + slit, 0, xr - slit], lambda p, j: half(p), skip=(3,))
                elif name == "lock":
                    stick(m, "x", [(f + d, z0), (back, z0), (back, z1), (f + d, z1)], [xl + slit, 0, xr - slit], lambda p, j: paint(p), density=80)
                else:
                    stick(m, "x", [(f + d, z0), (back, z0), (back, z1 - lap), (0, z1 - lap), (0, z1), (f + d, z1)], [xl + slit, 0, xr - slit], lambda p, j: paint(p), density=80)
        for n, (z0, z1) in enumerate(((.235, .905), (1.065, 1.985))):
            with m.part(f"muntin.{n}"):
                g = .051
                stick(m, "z", [(-g, f + d), (g, f + d), (g, b - d), (-g, b - d)], [z0, z0 + .18, z1], lambda p, j: paint(p), density=80)
            for side, (a, e) in enumerate(((xl, -g), (g, xr))):
                with m.part(f"panel.{n}.{side}"):
                    # bevel of the frame, groove, slope of the raised panel, field. Dust lies on the lower slopes
                    def tone(p, i, k):
                        t = paint(p)
                        if i == 0:
                            return mix(t, BARE, .28 if k == 0 and n == 0 else .05)
                        if i == 1:
                            return times(t, .66)                                # groove: old paint and dust
                        if i == 2:
                            return mix(t, (.27, .275, .235), .45 if k == 0 else 0)
                        return t
                    z = (.235, 1.065)[n]
                    rectangle(m, [(0, f + d), (.011, f + .0105), (.019, f + .0105), (.056, f + .0035)], (a, e, z0, z1), tone)
                    rectangle(m, [(0, b - d), (.011, b - .0100), (.050, b - .0045)], (a, e, z0, z1), lambda p, i, k: times(tone(p, 5, k), .92 if i else .80), "back")
        with m.part("drip"):                    # weather bar, screwed on, renewed from time to time; the most worn piece
            z = .030
            stick(m, "x", [(f - .0235, z + .012), (f - .019, z), (f - .010, z + .006), (f - .0005, z + .006), (f - .0005, z + .058), (f - .020, z + .026)],
                  [X0 + .012, -.28, -.05, .16, .30, X1 - .010], lambda p, j: mix(times(CHALKY, 1.0), BARE, (.62 if j in (5, 0) else .38) + .50 * drift(p * 2.1, 4.2)), ends=(True, True))
        for k, z in enumerate((.30, 1.06, 1.82)):
            rim(m, f"hinge.{k}", z, f - .0065)
        lever(m, "front", .417, f, 1.05, -1, (.019, .060, .150))
        lever(m, "back", .417, b, 1.05, 1, (.019, .060, .150))
    else:
        widths = (.168, .222, .176, .205, .174)
        f, b = -.0195, .0045                    # boards 24 mm, tongue and groove with a V
        x = X0
        for i, w in enumerate(widths):
            x0, x1 = x, x + w
            x += w
            k = .94 + m.vary(.06)
            pt, wt = (lambda p, k=k: times(paint(p), k)), (lambda p, k=k: times(wood(p), k))
            c = .005
            z0 = (.0, .004, .0, .009, .002)[i]
            with m.part(f"board.{i}"):
                line = tongues(m, w - 2 * c, 8, .006, .085, .13)
                foot = [m.rng.random() * .009 for _ in line]
                weathered(m, (x0 + c, f, z0), (1, 0, 0), (0, 0, 1), 2.1 - z0, line, (0, 0, 1), pt, wt, levels=(.190, .285, .34, .60, 1.05, 1.5, 1.79, 1.90), foot=foot, density=62)
                line = tongues(m, w - 2 * c, 6, .004, .06, .14)
                weathered(m, (x1 - c, b, z0), (-1, 0, 0), (0, 0, 1), 2.1 - z0, line, (0, 0, 1), lambda p: times(pt(p), .9), wt, levels=(.16, .48, .66, .84, 1.26, 1.44, 1.65, 1.925), density=62)
                edge = lambda p, j: mix(times(paint(p), .8), BARE, .10 + .7 * clamp((.5 - p.z) / .5) + .3 * drift(p * 2.4, seed + i))
                o = [(x0, f + c), (x0 + c, f), (x1 - c, f), (x1, f + c), (x1, b - c), (x1 - c, b), (x0 + c, b), (x0, b - c)]
                stick(m, "z", o, [z0, .25, .7, 2.1], lambda p, j: times(edge(p, j), .55 if j in (4, 6) else .85), skip=(1, 5), ends=(True, True), cap="wood")
        for n, z in enumerate((.235, 1.05, 1.845)):
            with m.part(f"ledge.{n}"):
                h, t = .065, .0255
                o = [(b, z - h), (b + t - .006, z - h), (b + t, z - h + .006), (b + t, z + h - .006), (b + t - .006, z + h), (b, z + h)]
                stick(m, "x", o, [X0 + .018, -.1, .15, .288 if n == 1 else X1 - .018], lambda p, j: mix(half(p), BARE, .25 if j == 3 else 0), density=80, skip=(5,), ends=(True, True))
        for n, (z0, z1) in enumerate(((.30, .985), (1.115, 1.78))):
            with m.part(f"brace.{n}"):          # foot on the hinge side: pressed, not pulled
                hw, t = .062, .0240
                p, q = V((-.36, 0, z0)), V((.34, 0, z1))
                ring = [V((p.x - hw, 0, z0)), V((p.x + hw, 0, z0)), V((q.x + hw, 0, z1)), V((q.x - hw, 0, z1))]
                out, back = [r + V((0, b + t, 0)) for r in ring], [r + V((0, b, 0)) for r in ring]
                w = strip_window(m, "paint", 80, .13, (q - p).length)
                m.flat([out[1], out[0], out[3], out[2]], w, [times(half(c), .97) for c in (out[1], out[0], out[3], out[2])], along=q - p)
                for a, e in ((1, 2), (3, 0)):
                    m.flat([back[a], out[a], out[e], back[e]], w, [times(mix(paint(c), BARE, .2), .85) for c in (back[a], out[a], out[e], back[e])], along=q - p)
        for n, z in enumerate((.235, 1.845)):
            strap(m, f"strap.{n}", -.462, .285 - .03 * n, z, f, -1, half=(.024, .013), nails=(-.425, -.30, -.10, .09, .235 - .03 * n), thick=.0045, drop=(-.004, .002)[n], tone=.85, eye=(.0085, .042))
        for n, z in enumerate((.235, 1.05, 1.845)):     # clenched nails that hold the boards to the ledges
            with m.part(f"heads.{n}"):
                x = X0
                for i, w in enumerate(widths):
                    for dz in ((-.035, .035) if n == 1 else (.046,)):
                        px = x + w * .5 + m.vary(.03)
                        if not (n == 1 and px > .36):
                            nail(m, (px, f - .0002, z + dz + m.vary(.006)), (0, -1, 0), .0050, "ironWorn", .50)
                    x += w
        m.joint("heads.*", "*")
        lever(m, "front", .405, f, 1.05, -1, (.022, .050, .110))
        with m.part("lock"):                    # box lock screwed onto the inside
            timber(m, (.300, b + .008, 1.03), (.458, b + .008, 1.03), .016, .112, "ironWorn", 90, chamfer=.002, tone=(.25, .24, .22))
        lever(m, "back", .395, b + .016, 1.05, 1, (.011, .012, .014))
        m.joint("lock", "*")
    m.joint("panel.*", "*")


# ---- crate -------------------------------------------------------------------------------------

@model("crate", "Lattenkiste", "Slatted crate", "goods", [.55, .42, .42], collider="box", tris=(300, 1000))
def crate(m, v):
    # Crate for apples and potatoes, open at the top. Four posts stand in the corners, the boards of the
    # two ends are nailed on first, then the long slats over their edges, last the floor from below. The
    # gaps let air through. Upper board of each end: a slot for the fingers. Slats 11 mm thick,
    # sawn, never planed (experience values of crates from the market).
    m.reach, m.shade = .30, .95
    m.grime = (.10, (.80, .76, .68))
    L, W, H, t = .275, .210, .42, .011

    def tone(i):
        return (.98, .84, 1.0, .90, .78, .95, .88, 1.0, .82, .93)[i % 10]

    def slat(name, a, b, height, thick, k, up=(0, 0, 1), bow=0.0, lean=0.0, material="wood"):
        with m.part(name):
            a, b = V(a), V(b)
            timber(m, a + V((0, 0, lean)), b - V((0, 0, lean)), thick, height, material, 95, up=up, chamfer=0, parts=3, bow=(bow, m.vary(.0015)), tone=lambda s: k * (.93 if s in (0, 1) else 1),
                   taper=1 + m.vary(.05), off=(m.vary(.05), m.vary(.05)))

    for i, (x, y) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        with m.part(f"post.{i}"):
            px, py = x * (L - t - .0165), y * (W - t - .0165)
            timber(m, (px, py, .0112), (px, py, H - (.0, .004, .002, .006)[i]), .032, .032, "wood", 90, up=(0, 1, 0), chamfer=.004, parts=2, tone=(.80, .86, .76, .84)[i])
    rows = [(.058, .082), (.155, .080), (.250, .084), (.349, .088)]     # middle and height of the slats
    n = 0
    for side in (-1, 1):
        for i, (z, h) in enumerate(rows):
            zz, hh = z + m.vary(.003), h + m.vary(.005)
            y = side * (W - t / 2)
            fresh = False
            slat(f"long.{side}.{i}", (-L + m.rng.random() * .004, y, zz), (L - m.rng.random() * .004, y, zz), hh, t, tone(n) * (.74 if fresh else 1), bow=m.vary(.0022), lean=m.vary(.0025), material="fresh" if fresh else "wood")
            n += 1
            for k, x in enumerate((-1, 1)):
                with m.part(f"nails.{side}.{i}.{k}"):
                    for dz in (-.018, .020):
                        nail(m, (x * (L - t - .0165) + m.vary(.004), side * (W - .0004), zz + dz + m.vary(.004)), (0, side, 0), .0036, "ironWorn", .48)
    for side in (-1, 1):
        x = side * (L - t / 2 - .0008)
        y = W - t - .0012
        for i, (z, h) in enumerate(((.072, .108), (.187, .104))):
            slat(f"end.{side}.{i}", (x, -y, z), (x, y, z), h + m.vary(.004), t, tone(n + 3), lean=m.vary(.002))
            n += 1
            with m.part(f"nails.e.{side}.{i}"):
                for a in (-1, 1):
                    nail(m, (side * (L - .0010), a * (W - t - .0165), z + m.vary(.02)), (side, 0, 0), .0036, "ironWorn", .48)
        with m.part(f"grip.{side}"):            # upper board with a sawn slot, its edge polished by hands
            z0, z1 = .256, .392
            zs, hz, hy, r = .342, .0145, .050, .011
            hole = [(hy, zs - hz + r), (hy, zs + hz - r), (hy - r, zs + hz), (-hy + r, zs + hz), (-hy, zs + hz - r), (-hy, zs - hz + r), (-hy + r, zs - hz), (hy - r, zs - hz)]
            outer = [(y, z0), (y, z1), (y, z1), (-y, z1), (-y, z1), (-y, z0), (-y, z0), (y, z0)]
            w1, w2 = m.window("wood", 95, .14), m.window("wood", 95, .14)
            k0 = tone(n + 5)
            at = lambda q, s: V((x + s * t / 2, q[0], q[1]))
            for s, w in ((1, w1), (-1, w2)):
                for k in range(8):
                    j = (k + 1) % 8
                    pts, loose = [], [outer[k], outer[j], hole[j], hole[k]]
                    for q in loose:
                        if q not in pts:
                            pts.append(q)
                    vs = [at(q, s) for q in pts]
                    if s < 0:
                        vs = vs[::-1]
                    tones = [k0 * (1.0 if any((p - at(h, s)).length < 1e-6 for h in hole) else .90) for p in vs]
                    m.face(vs, [w.uv(p.y + y, p.z - z0) for p in vs], tones)
            for k in range(8):
                j = (k + 1) % 8
                m.flat([at(hole[k], 1), at(hole[j], 1), at(hole[j], -1), at(hole[k], -1)], w1, .96, along=(0, 1, 0))
            o = [(y, z0), (y, z1), (-y, z1), (-y, z0)]
            for k in range(4):
                j = (k + 1) % 4
                m.flat([at(o[k], 1), at(o[k], -1), at(o[j], -1), at(o[j], 1)], w2, .85, along=(0, 1, 0) if k % 2 else (0, 0, 1))
            for a in (-1, 1):
                for z in (.285, .368):
                    nail(m, (side * (L - .0012), a * (W - t - .0165), z + m.vary(.005)), (side, 0, 0), .0036, "ironWorn", .48)
    ys = [-.158, -.055, .052, .158]
    for i, y in enumerate(ys):
        slat(f"floor.{i}", (-L + .002, y, .0056), (L - .002, y, .0056), .092 + m.vary(.004), .011, tone(i + 2) * .9, up=(0, 1, 0))
    for a in ("post.*", "long.*", "end.*", "grip.*", "floor.*", "nails.*"):
        m.joint(a, "*")


# ---- awning ------------------------------------------------------------------------------------

@model("awning", "Markise", "Awning", "misc", [2.4, .5, 2.4], variants=3, tris=(600, 1400))
def awning(m, v):
    # Canvas on a frame of sawn spruce: a rail behind, a rail in front, two sloping arms between them and a lighter rafter in
    # the middle, all flush on top. The cloth is sewn from twelve lengths, lies on the frame and sags 4 to 5 cm between the
    # arms. In front it is one piece with the valance, a single strip that falls in soft folds from seam to seam and has a hem.
    # Colours are those of linen with faded dye: 0 red, 1 blue, 2 ochre. A tint of 1.4 makes it bright.
    m.ground = False
    m.reach, m.shade = .30, .85
    lengths = 12
    wide = 2.4 / lengths
    back, front = 1.155, -1.155                       # outer faces of the two rails
    high, low = .492, .232
    arms, middle = 1.09, .0
    linen = (1, .965, .88)
    dyed = ((.72, .235, .195), (.300, .405, .515), (.78, .50, .20))[v]
    deep = ((.046, .041), (.040, .050), (.050, .044))[v]
    faded = [1 - .07 * m.rng.random() for _ in range(lengths)]
    hang = [.004 + .009 * m.rng.random() for _ in range(lengths + 1)]
    fold = [(1 if k % 2 else -1) * m.rng.uniform(.010, .024) for k in range(lengths + 1)]
    fold[0], fold[-1], hang[0], hang[-1] = 0, 0, .004, .004

    def height(x, t):
        """Top of the cloth; t runs from 0 in front to 1 behind."""
        z = low + (high - low) * t
        if abs(x) > arms:
            return z - max(0, abs(x) - arms - .035) * .34
        s, d = (x + arms) / (middle + arms), deep[0]
        if x > middle:
            s, d = (x - middle) / (arms - middle), deep[1]
        tight = math.sin(math.pi * clamp(t)) ** .75      # the rails hold it
        z -= d * math.sin(math.pi * clamp(s)) * (.16 * (1 - t) ** 6 + tight)
        return z - .004 * math.sin(s * math.tau * 1.5 + v) * tight * (1 - t)

    seam = .0045
    fine, kind = [], []                                 # columns of the upper side: every length in two halves, a narrow seam between
    for i in range(lengths):
        a = -1.2 + i * wide
        fine += [a + (seam if i else 0), a + wide / 2]
        kind += [(i, "cloth"), (i, "cloth")]
        if i < lengths - 1:
            fine.append(a + wide - seam)
            kind.append((i, "seam"))
    fine.append(1.2)
    coarse = [-1.2 + i * wide for i in range(lengths + 1)]
    ts = [0, .10, .28, .50, .74, 1]
    drops = [0, .5, .90, 1]                             # valance: edge of the rail, middle, seam of the hem, lower edge

    def column(x, under):
        off = -.006 if under else 0
        col = [V((x, front + (back - front) * t, height(x, t) + off)) for t in ts[::-1]]
        k = (x + 1.2) / wide
        n = min(lengths - 1, int(k + 1e-6))
        f = k - n
        bulge, hem = fold[n] * (1 - f) + fold[n + 1] * f, hang[n] * (1 - f) + hang[n + 1] * f
        top = height(x, 0) + off
        for s in drops[1:]:
            col.append(V((x, front - .010 - bulge * s ** .8 - .006 * s + (.005 if under else 0), (top - .010) * (1 - s) + hem * s)))
        return col

    def paint(x, r, n, k):
        base = times(dyed if n % 2 else linen, faded[n])
        if k == "seam":
            base = times(mix(linen, dyed, .5), .62)
        if r >= len(ts) + 1:                            # the hem is double cloth
            base = times(base, .86)
        t = ts[::-1][r] if r < len(ts) else 0
        return times(base, 1 - .07 * clamp(1 - abs(t - .28) / .25) * clamp(1 - abs(abs(x) - .5) / .4))      # dust where the water stands last

    tops, unders = [column(x, False) for x in fine], [column(x, True) for x in coarse]
    along = [0]
    for a, b in zip(tops[1], tops[1][1:]):
        along.append(along[-1] + (b - a).length)
    count = len(along)
    wins = [m.window("cloth", 84, wide) for _ in range(lengths)]
    with m.part("cloth"):
        for cols, xs, under in ((tops, fine, False), (unders, coarse, True)):
            for i in range(len(xs) - 1):
                n, k = (i, "cloth") if under else kind[i]
                a, b = xs[i] + 1.2 - n * wide, xs[i + 1] + 1.2 - n * wide
                for r in range(count - 1):
                    pts = [cols[i][r], cols[i][r + 1], cols[i + 1][r + 1], cols[i + 1][r]]
                    uv = [wins[n].uv(along[q], c) for q, c in ((r, a), (r + 1, a), (r + 1, b), (r, b))]
                    tone = [paint(x, q, n, k) for x, q in ((xs[i], r), (xs[i], r + 1), (xs[i + 1], r + 1), (xs[i + 1], r))]
                    if under:                           # light comes through the cloth, warm and weaker
                        pts, uv, tone = pts[::-1], uv[::-1], [times(c, (.74, .68, .58)) for c in tone[::-1]]
                    m.face(pts, uv, tone, 40)
        w = m.window("cloth", 84, .02)                  # the thickness of the cloth at the edges
        for i in range(lengths):
            a, b = unders[i], unders[i + 1]
            left, right = tops[min(range(len(fine)), key=lambda j: abs(fine[j] - coarse[i]))], tops[min(range(len(fine)), key=lambda j: abs(fine[j] - coarse[i + 1]))]
            m.flat([right[-1], left[-1], a[-1], b[-1]], w, times(linen, .62))
            m.flat([left[0], right[0], b[0], a[0]], w, times(linen, .62))
        for one, two, turn in ((tops[0], unders[0], 1), (tops[-1], unders[-1], -1)):
            for r in range(count - 1):
                m.flat([one[r], two[r], two[r + 1], one[r + 1]][::turn], w, times(linen, .66))

    def bar(name, a, b, w, h, tone=1.0):
        """Spruce bar; a and b are the middle of its upper side."""
        with m.part(name):
            timber(m, V(a) - V((0, 0, h / 2)), V(b) - V((0, 0, h / 2)), w, h, "paint", 80, chamfer=.004, parts=1, tone=times((.58, .45, .285), tone))
    gap = .0075
    slope = (high - low) / (back - front)
    at = lambda y: low + slope * (y - front) - gap
    bar("rail.front", (-1.122, front + .034, at(front + .009)), (1.122, front + .034, at(front + .009)), .050, .070)
    bar("rail.back", (-1.122, back - .034, at(back - .059)), (1.122, back - .034, at(back - .059)), .050, .070, .92)
    for name, x, w, h in (("arm.left", -arms, .050, .070), ("arm.right", arms, .050, .070), ("rafter", middle, .040, .050)):
        y0, y1 = front + .052, back - .052
        bar(name, (x, y0, at(y0)), (x, y1, at(y1)), w, h, .95)
    m.joint("*", "*")


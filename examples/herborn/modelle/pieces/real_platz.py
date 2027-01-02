# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""The market fountain: basin of sandstone slabs, water, carved column, lion with a shield, spouts, geraniums."""

import math

import numpy as np

from pieces.real_platz_tools import UP, Clay, bar, block, curve, face, lid, mix, mul, noise, plain, rough, shell, step, tube, turned, unit
from pieces.real_platz_sculpt import lion_clay, mask_clay
from toolkit.finish import model
from toolkit.layout import HEIGHT, WIDTH
from toolkit.model import TAU, V, rgb

# Sandstone as it stands in the rain for two hundred years, as factors for the strip `stone`
GREY, WARM, BLACK, ALGAE, PALE = (.70, .72, .74), (.86, .79, .69), (.27, .265, .26), (.33, .39, .22), (1.0, .99, .97)


def weathered(p, n, seed=0, soot=.5, moss=.3):
    """Colour of old sandstone at a place p that looks to n."""
    k = rough(p.x * 3.1, p.y * 3.1, p.z * 2.2, seed)
    c = mix(GREY, WARM, step(.35, .75, rough(p.x * 1.7, p.y * 1.7, p.z * 1.7, seed + 3)))
    c = mix(c, PALE, max(0, n.z) * .35 * step(.3, .7, k))
    streak = rough(p.x * 9, p.y * 9, p.z * 1.3, seed + 7)
    c = mix(c, BLACK, soot * step(.48, .82, streak) * (1 - .6 * max(0, n.z)))
    c = mix(c, ALGAE, moss * step(.50, .75, rough(p.x * 4, p.y * 4, p.z * 4, seed + 11)) * (.5 + .5 * max(0, n.z)))
    return mul(c, .85 + .3 * k)


# ---- lion ------------------------------------------------------------------------------------------

SHIELD = [(-.135, .400), (-.060, .385), (0, .400), (.060, .385), (.135, .400), (.140, .30), (.132, .205), (.098, .120), (.045, .058), (0, .030), (-.045, .058), (-.098, .120), (-.132, .205), (-.140, .30)]


@model("rpLion", "Löwe mit Schild", "Lion with shield", "town", [.52, .98, .68], axis="y", variants=1, tris=(4000, 8000))
def lion(m, v):
    """Sandstone lion, sitting, one paw on a shield. Looks to the front."""
    plain(m, ground=False, reach=.10, shade=.55)
    c = lion_clay(Clay)
    d = c.d
    # the shield: a slab bent like a saddle, with a raised rim and a bar with three balls, leaning against the leg
    def shield(x, z):
        return -.305 + .55 * x * x + (z - .2) * .10
    X, Y, Z = np.meshgrid(*c.ax, indexing="ij")
    o = np.array(SHIELD[::-1])
    inside = np.full(X.shape[0:1] + X.shape[2:], -9.0, np.float32)
    px, pz = X[:, 0, :] - .03, Z[:, 0, :]
    best, sign = np.full(px.shape, 9.0), np.zeros(px.shape, bool)
    for (ax, az), (bx, bz) in zip(o, np.roll(o, -1, 0)):
        ex, ez = bx - ax, bz - az
        t = np.clip(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez), 0, 1)
        best = np.minimum(best, np.hypot(px - ax - ex * t, pz - az - ez * t))
        sign ^= ((az > pz) != (bz > pz)) & (px < (bx - ax) * (pz - az) / (bz - az + 1e-12) + ax)
    flat = np.where(sign, -best, best)                                                   # distance to the outline
    rim = np.where(np.abs(flat + .010) < .010, .017, 0)
    # the charge: a town gate with battlements, as on many a coat of arms, and two stars beside it
    tower = (np.abs(px) < .056) & (pz > .105) & (pz < .250)
    tower |= (np.abs(px) < .076) & (pz >= .245) & (pz < .282)
    for x in (-.057, 0, .057):
        tower |= (np.abs(px - x) < .0185) & (pz >= .28) & (pz < .318)
    gate = (np.abs(px) < .019) & (pz < .155) | (np.hypot(px, pz - .155) < .019)
    rim = np.maximum(rim, np.where(tower & ~gate, .019, 0))
    for x in (-.092, .092):
        rim = np.maximum(rim, np.sqrt(np.maximum(0, .016 ** 2 - (px - x) ** 2 - (pz - .200) ** 2)) * .9)
    rim = np.where(flat < 0, rim, 0)
    front = shield(px, pz)[:, None, :]
    dy = np.abs(Y - front + rim[:, None, :] / 2) - .016 - rim[:, None, :] / 2
    slab = np.maximum(dy, flat[:, None, :])
    where = (slice(None),) * 3
    c.join(where, slab.astype(np.float32), .007)
    c.box((0, .010, .008), (.245, .325, .022), .006, .008)                               # plinth

    def tone(p, n):
        k = mul(weathered(p, n, 21, .42, .16), 1.18)
        k = mix(k, PALE, .55 * step(.62, .92, p.z) * max(0, n.z + .3))                    # bleached by rain on top
        streak = step(.52, .80, noise(p.x * 30, p.y * 30, p.z * 2.4, 27)) * (1 - abs(n.z))
        k = mix(k, BLACK, .30 * streak * step(.95, .55, p.z))                             # dark runs under mane and paws
        spot = step(.66, .74, noise(p.x * 34, p.y * 34, p.z * 34, 29)) * step(-.3, .5, n.z)
        k = mix(k, (.98, .90, .62) if noise(p.x * 9, p.y * 9, p.z * 9, 31) > .5 else (.80, .84, .72), .55 * spot)      # lichen
        k = mix(k, ALGAE, .5 * step(.16, .02, p.z) * rough(p.x * 7, p.y * 7, 0, 33))
        return mix(k, BLACK, .40 * max(0, -n.z))

    def fine(p):                                # where the triangles are needed: face, then shield, mane and paws
        face_ = np.clip(1.35 - np.hypot(np.hypot(p[:, 0], p[:, 1] + .23), p[:, 2] - .785) / .125, 0, 1)
        arms = .55 * ((p[:, 1] < -.24) & (p[:, 2] < .45))
        mane = .30 * (p[:, 2] > .55)
        return np.maximum(face_, np.maximum(arms, mane))
    with m.part("lion"):
        c.put(m, 7600, tone=tone, density=84, fine=.85, hollow=(.006, .014, .035), dark=.95, edge=.50, floor=-.012, keep=fine)


# ---- basin, step, water ------------------------------------------------------------------------------

SIDES = (8, 6, 24)                              # the variants: octagon, hexagon, round
WIDE = 1 / math.cos(math.pi / 6)                # a hexagon is wider over its corners


def around(n, joints, fine, edge, gap, rng):
    """Places round a basin with n sides: (side, place on the side from -1 to 1, kind, number of the slab).
    joints: for every side the places of its joints. kind: 0 plain, 1 corner, 2 bottom of a joint, 3 rim of a joint."""
    out, slab = [], 0
    for k in range(n):
        marks = [(-1, 1)]
        if edge:
            marks += [(-1 + edge, 0), (1 - edge, 0)]
        for j in joints[k]:
            marks += [(j - gap, 3), (j, 2), (j + gap, 3)]
        marks.sort()
        full = []
        for (a, ka), (b, kb) in zip(marks, marks[1:] + [(1, 1)]):
            full.append((a, ka))
            n_ = max(1, math.ceil((b - a) / fine - .2))
            full += [(a + (b - a) * i / n_, 0) for i in range(1, n_)]
        for a, kind in full:
            if kind == 2:
                slab += 1
            out.append((k, a, kind, slab))
    return out


def ringwall(m, n, zones, places, tone, seed, start=0.0, wear=.007, groove=.012, lift=None, mats={}):
    """Skins a wall of stone slabs round the axis. zones: rows of (distance of the side from the axis, height),
    each with its own place on the picture."""
    half = math.pi / n
    rng = m.rng
    last = places[-1][3]
    slabs = {s: (rng.random() * 8, rng.random() * .25, rng.uniform(.84, 1.08)) for s in range(last + 1)}

    def at(k, s, kind, r, z, slab):
        if kind == 1 and n < 12:
            r -= .006
        if kind == 2:
            r -= groove
        a = start + k * 2 * half
        p = V((math.cos(a), math.sin(a), 0)) * r + V((-math.sin(a), math.cos(a), 0)) * (s * math.tan(half) * r)
        q = (rough(p.x * 2.3, p.y * 2.3, z * 2.3, seed) - .5) * wear * 2 + (noise(p.x * 11, p.y * 11, z * 11, seed + 1) - .5) * wear
        d = V((p.x, p.y, 0)).normalized()
        p += d * q
        p.z = z + (lift(slab, p) if lift and z > .04 else 0) + (-groove * .8 if kind == 2 and lift and z > .05 else 0)
        return p

    for zi, zone in enumerate(zones):
        up = [0]
        for (r, z), (r2, z2) in zip(zone, zone[1:]):
            up.append(up[-1] + math.hypot(r2 - r, z2 - z))
        mat = mats.get(zi, "stone")
        lim = 9 if up[-1] <= .61 else max(u for u in up if u <= .61)     # turns round at a row of points
        win = m.window(mat, 80, min(up[-1], .61))
        tall = lambda t: t if t <= lim else 2 * lim - t
        grid = []
        for c, (k, s, kind, slab) in enumerate(places + places[:1]):
            line = []
            for i, (r, z) in enumerate(zone):
                line.append(at(k, s, kind, r, z, slab % (last + 1)))
            grid.append(line)
        for c in range(len(places)):
            a, b = places[c], places[(c + 1) % len(places)]
            mark = a[3]                                         # from the bottom of a joint on, the next slab begins
            ox, oy, k_ = slabs[mark]
            way = lambda pl, r: (pl[0] * 2 + pl[1] + (2 * n if pl is b and c == len(places) - 1 else 0)) * math.tan(half) * r
            for i in range(len(zone) - 1):
                q = [grid[c][i], grid[c + 1][i], grid[c + 1][i + 1], grid[c][i + 1]]
                r = zone[i][0]
                u0, u1 = way(a, r) + ox, way(b, r) + ox
                uv = [win.uv(u0, tall(up[i])), win.uv(u1, tall(up[i])), win.uv(u1, tall(up[i + 1])), win.uv(u0, tall(up[i + 1]))]
                nn = (q[1] - q[0]).cross(q[2] - q[0]).normalized()
                tones = [mul(tone(p, nn, zi), k_ * (.30 if pl[2] == 2 else 1)) for p, pl in zip(q, (a, b, b, a))]
                m.face(q, uv, tones, 50)


def joints_of(n, rng, per=2):
    if n >= 12:
        return [[0.0] if k % 3 == 1 else [] for k in range(n)]
    return [[rng.uniform(-.62, -.22), rng.uniform(.20, .66)] if per == 2 or k % 2 else [rng.uniform(-.4, .4)] for k in range(n)]


BASIN = [[5.5, .78, 5.5], [5.5 * WIDE, .78, 5.5], [5.5, .78, 5.5]]
WATERLINE = .665


@model("rpBasin", "Brunnenbecken", "Fountain basin", "town", BASIN, axis="x", variants=3, tris=(1500, 5600))
def basin(m, v):
    """Large sandstone slabs, 37 cm thick at the rim, bulging wall, hollow moulding under the rim.
    0 octagon, 1 hexagon, 2 round. The inside is painted as in many towns, and green where the water stands."""
    plain(m, reach=.35, shade=.9)
    n = SIDES[v]
    zones = [[(2.590, 0), (2.606, .035), (2.640, .16), (2.668, .30), (2.676, .41), (2.664, .50), (2.640, .545), (2.612, .572)],
             [(2.612, .572), (2.614, .590), (2.690, .600), (2.734, .606)],
             [(2.734, .606), (2.748, .618), (2.750, .690), (2.746, .752), (2.732, .770)],
             [(2.732, .770), (2.710, .779), (2.570, .783), (2.430, .778), (2.404, .768)],
             [(2.404, .768), (2.394, .745), (2.392, .690), (2.394, .655), (2.420, .600), (2.430, .33)]]

    def tone(p, nn, zone):
        z, a = p.z, math.atan2(p.y, p.x)
        c = weathered(p, nn, 3, .45, .25)
        if zone == 0:
            run = rough(a * 14, 3, z * .5, 31)                                           # rain runs down in streaks
            c = mix(c, BLACK, .75 * step(.50, .80, run) * (.35 + .65 * step(0, .5, z)))
            c = mix(c, WARM, .5 * step(.45, .75, rough(a * 5, 7, z * 1.5, 41)))
            c = mix(c, ALGAE, .7 * step(.16, .0, z) * step(.3, .6, rough(a * 9, 1, z * 3, 51)))
            c = mul(c, .72 + .28 * step(0, .10, z))
        elif zone == 1:
            c = mul(c, .42)
        elif zone == 2:
            c = mix(c, BLACK, .55 * step(.45, .8, rough(a * 11, 5, z * 2, 61)))
        elif zone == 3:
            c = mix(c, PALE, .30)
            c = mix(c, BLACK, .30 * step(.5, .8, rough(p.x * 5, p.y * 5, 0, 71)))
        else:
            paint = mix((.17, .31, .26), (.33, .45, .39), rough(a * 8, 2, z * 6, 81))         # old paint, faded and chalky
            worn = step(.42, .70, rough(a * 13, 4, z * 9, 83))
            c = mix(paint, mul(c, (.56, .54, .50)), worn * .85)
            c = mix(c, (.62, .62, .57), .6 * step(.018, .004, abs(z - .70 - .012 * rough(a * 17, 8, 0, 87))))   # lime line
            wet = step(.755, .70, z + .02 * rough(a * 20, 6, 0, 85))
            c = mix(c, (.10, .15, .09), wet * .60)
            if z < .672:
                c = (.05, .10, .065)
        return c
    with m.part("basin"):
        ringwall(m, n, zones, around(n, joints_of(n, m.rng), .34 if n < 12 else 1.0, .014 if n < 12 else 0, .0055 if n < 12 else .02, m.rng), tone, 3, start=math.pi / 2, mats={4: "plaster"})


EDGED = 7.24                                    # the step with the row of larger stones around it
STEP = [[EDGED, .135, EDGED], [EDGED * WIDE, .135, EDGED], [EDGED, .135, EDGED]]


def edging(m, points, closed, rng, wide=.155, long=(.17, .25), top=.030, tone=(.60, .59, .58), foot=.012):
    """A row of larger granite stones along a line (x, y), with the fine dirt between them: how a paving ends properly."""
    pts = [V((*p, 0)) for p in points]
    legs = list(zip(pts, pts[1:] + pts[:1])) if closed else list(zip(pts, pts[1:]))
    with m.part("edging"):
        for a, b in legs:
            d, l = (b - a).normalized(), (b - a).length
            o = V((d.y, -d.x, 0))
            n = max(1, round(l / (sum(long) / 2)))
            cuts = [0] + [(i + rng.uniform(-.14, .14)) / n * l for i in range(1, n)] + [l]
            q = [a - o * (wide / 2 + .006), a + o * (wide / 2 + .006), b + o * (wide / 2 + .006), b - o * (wide / 2 + .006)]
            face(m, [p + UP * .016 for p in q], (.28, .26, .23), "earth", 0, along=d)
            for s0, s1 in zip(cuts, cuts[1:]):
                g0, g1 = rng.uniform(.004, .009), rng.uniform(.004, .009)
                w0, w1 = wide / 2 * rng.uniform(.88, 1.0), wide / 2 * rng.uniform(.88, 1.0)
                lo = [a + d * (s0 + g0) + o * -w0, a + d * (s0 + g0) + o * w1, a + d * (s1 - g1) + o * w0, a + d * (s1 - g1) + o * -w1]
                mid = sum(lo, V()) / 4
                h, tilt = top + rng.uniform(-.004, .004), V((rng.uniform(-.03, .03), rng.uniform(-.03, .03), 0))
                up = [mid + (p - mid) * rng.uniform(.80, .88) + UP * (h + (p - mid).dot(tilt)) for p in lo]
                lo = [p + UP * foot for p in lo]
                k = mul(mix(tone, rng.choice(((.48, .48, .50), (.72, .66, .58), (.60, .52, .48), (.66, .67, .68))), rng.random() * .8), rng.uniform(.82, 1.12))
                face(m, up, [mul(k, rng.uniform(.92, 1.08)) for _ in up], "stone", 55, along=d)
                for i in range(4):
                    j = (i + 1) % 4
                    face(m, [lo[i], lo[j], up[j], up[i]], [mul(k, .42), mul(k, .42), mul(k, .86), mul(k, .86)], "stone", 55, along=lo[j] - lo[i])


@model("rpBasinStep", "Brunnenstufe", "Step round the fountain", "town", STEP, axis="x", variants=3, tris=(900, 4200))
def basin_step(m, v):
    """Broad flags round the basin, none at quite the same height, grass in the joints."""
    plain(m, reach=.3, shade=.8)
    n = SIDES[v]
    zones = [[(3.372, .121), (3.20, .125), (2.92, .129), (2.62, .131), (2.45, .131)], [(3.392, 0), (3.400, .055), (3.394, .108), (3.372, .121)]]
    rng = m.rng
    tilt = {}

    def lift(slab, p):
        if slab not in tilt:
            tilt[slab] = (rng.uniform(-.004, .003), rng.uniform(-.002, .002), rng.uniform(-.002, .002))
        a, b, c = tilt[slab]
        return a + b * p.x + c * p.y

    def tone(p, nn, zone):
        r, a = math.hypot(p.x, p.y), math.atan2(p.y, p.x)
        c = mix((.60, .60, .60), (.72, .70, .66), rough(p.x * 2, p.y * 2, 0, 101))
        c = mix(c, (.40, .39, .37), .6 * step(.45, .8, rough(p.x * 5, p.y * 5, 0, 103)))
        if zone == 0:
            c = mix(c, (.26, .29, .20), .8 * step(2.84, 2.60, r + .18 * rough(a * 20, 3, 0, 105)))      # damp along the wall
        else:
            c = mix(c, (.20, .26, .12), .75 * step(.07, .0, p.z) * step(.35, .6, rough(a * 22, 1, 0, 107)))
            c = mul(c, .8)
        return c
    with m.part("step"):
        ringwall(m, n, zones, around(n, joints_of(n, rng, 1), .42 if n < 12 else 1.0, .012 if n < 12 else 0, .0055 if n < 12 else .02, rng), tone, 9, start=math.pi / 2, wear=.011, groove=.020, lift=lift)
    far = EDGED / 2 - .108                      # right up against the step
    edging(m, [(math.cos(a) * far / math.cos(math.pi / n), math.sin(a) * far / math.cos(math.pi / n)) for a in (math.pi / 2 + (2 * k - 1) * math.pi / n for k in range(n))], True, rng, wide=.21, long=(.18, .27))


REACH = 1.56                                    # where the jets meet the water, in the basin of 5.5 m
WATER = [[4.86, .03, 4.86], [4.86 * WIDE, .03, 4.86], [4.86, .03, 4.86]] * 2
LEVEL = (1373, 1698, 12, 9)                     # the most level place on the strip `glass`: here only the waves given below are seen


@model("rpWater", "Brunnenwasser", "Fountain water", "town", WATER, axis="x", variants=6, tris=(1500, 7000))
def water(m, v):
    """The surface: clear water over a painted floor, with waves that end at the walls. 0 to 2 (octagon, hexagon, round)
    with rings where four jets fall in, 3 to 5 the same without jets. Wants a tint of 3 times the colour of the paint."""
    plain(m, ground=False, reach=.05, shade=0)
    n, falls = SIDES[v % 3], v < 3
    half = math.pi / n
    rng = m.rng
    jets = [V((math.cos(a) * REACH, math.sin(a) * REACH, 0)) for a in (0, math.pi / 2, math.pi, -math.pi / 2)] if falls else []
    # waves: direction, length, steepness, phase. Short ones are as short as the net of points can carry.
    swell = [(rng.random() * TAU, l, k, rng.random() * TAU) for l, k in ((1.9, .020), (1.25, .026), (.86, .030), (.66, .034), (.54, .036), (.47, .034))]

    def slope(x, y):
        sx = sy = 0
        wx, wy = x + .10 * math.sin(y * 2.9 + 1), y + .10 * math.sin(x * 3.3)
        for a, l, k, f in swell:
            c, s = math.cos(a), math.sin(a)
            g = k * (1 if falls else .6) * math.cos((wx * c + wy * s) / l * TAU + f)
            sx, sy = sx + c * g, sy + s * g
        for j in jets:
            dx, dy = x - j.x, y - j.y
            r = math.hypot(dx, dy)
            if r > 1e-4:
                g = .30 * math.exp(-r / .17) * math.cos(r / .088 * TAU) + .060 * math.exp(-r / .75) * math.cos(r / .46 * TAU + 1)
                sx, sy = sx + dx / r * g, sy + dy / r * g
        return sx, sy

    def high(x, y):
        h = sum(.00035 * l / TAU * 60 * k / .03 * math.sin((x * math.cos(a) + y * math.sin(a)) / l * TAU + f) for a, l, k, f in swell)
        return max(-.0135, min(.0135, h))

    def tile(p):
        x0, y0, w, h = LEVEL
        return ((x0 + w * (.5 + .48 * p.x / 2.9)) / WIDTH, 1 - (y0 + h * (.5 + .48 * p.y / 2.9)) / HEIGHT)

    def wall(p):                                # distance from the wall
        a = math.atan2(p.y, p.x) - math.pi / 2
        k = round(a / (2 * half)) * 2 * half
        return 2.43 - p.length * math.cos(a - k)

    def floor(p):
        """The painted floor as one sees it through the water: deeper tone in the middle, silt and algae along the wall and
        round the foot, worn spots, the joints of the floor slabs."""
        d, r = wall(p), max(abs(p.x), abs(p.y))
        k = .62 + .70 * rough(p.x * 1.3, p.y * 1.3, 0, 7)
        k *= .36 + .64 * step(.0, .42, d + .10 * (noise(p.x * 3, p.y * 3, 0, 15) - .5))                 # the wall keeps the light away
        k *= .52 + .48 * step(.46, .74, r)
        silt = step(.50, .78, rough(p.x * 1.7, p.y * 1.7, 4, 9)) * .55 + .45 * step(.5, .1, d)
        a = math.atan2(p.y, p.x)
        seam = min(abs(((a / TAU * n + .5) % 1) - .5) / n * TAU * p.length, abs(p.length - 1.42))
        k *= 1 - .34 * step(.080, .0, seam)
        pale = step(.62, .84, rough(p.x * 2.6, p.y * 2.6, 9, 19))
        c = mix((.94, .93, .90), (1.0, .70, .44), silt * .8)                                            # silt: less blue, browner
        c = mix(c, (1.0, 1.0, 1.0), pale * .5)
        return tuple(min(1, k * x) for x in c)
    from mathutils import Vector
    from mathutils.geometry import delaunay_2d_cdt
    edge, per = [], max(1, round((132 if falls else 84) / n))
    for k in range(n):
        a = math.pi / 2 + k * 2 * half
        for i in range(per):
            s = -1 + 2 * i / per
            edge.append(V((math.cos(a), math.sin(a), 0)) * 2.43 + V((-math.sin(a), math.cos(a), 0)) * (s * math.tan(half) * 2.43))
    pts = list(edge)
    rows = (.014, .036, .058, .080, .102, .124, .148, .176, .210, .250, .300)
    for j in jets:
        pts.append(j.copy())
        for i, r in enumerate(rows):
            q = (8, 12, 16, 18, 20, 20, 20, 20, 20, 20, 20)[i]
            pts += [j + V((math.cos((c + .5 * (i % 2)) / q * TAU) * r, math.sin((c + .5 * (i % 2)) / q * TAU) * r, 0)) for c in range(q)]
    d, row, y = .112 if falls else .165, 0, -2.43
    while y < 2.43:
        x = -2.9 + (row % 2) * d / 2
        while x < 2.9:
            p = V((x + rng.uniform(-.014, .014), y + rng.uniform(-.014, .014), 0))
            hidden = max(abs(p.x), abs(p.y)) < .30
            if wall(p) > d * .55 and all((p - j).length > .365 for j in jets) and (not hidden or (row % 3 == 0 and round((x + 2.9) / d) % 3 == 0)):
                pts.append(p)
            x += d
        y += d * .866
        row += 1
    co, _, tris, *_ = delaunay_2d_cdt([Vector((p.x, p.y)) for p in pts], [], [list(range(len(edge)))], 1, 1e-5)
    flat = [V((c.x, c.y, .015 + high(c.x, c.y))) for c in co]
    lights = [unit(V((-slope(c.x, c.y)[0], -slope(c.x, c.y)[1], 1))) for c in co]
    tones = [floor(p) for p in flat]
    with m.part("water"):
        for t in tris:
            a, b, c = (flat[i] for i in t)
            if (b - a).cross(c - a).z < 0:
                t = t[::-1]
            if abs((b - a).cross(c - a).z) > 1e-7:
                m.face([flat[i] for i in t], [tile(flat[i]) for i in t], [tones[i] for i in t], 0, [lights[i] for i in t])
        # the box is filled exactly to both heights, whatever the waves do
        for p, z in ((V((.05, .02, 0)), 0.0), (V((-.05, .02, 0)), .03)):
            a = V((p.x, p.y, z))
            face(m, [a, a + V((.01, 0, 0)), a + V((.0, .01, 0))], .1, "~glass")


# ---- spouts and jets -----------------------------------------------------------------------------

@model("rpSpout", "Wasserspeier", "Fountain spout", "town", [.66, .125, .062], axis="x", variants=1, tris=(150, 950))
def spout(m, v):
    """Forged pipe that comes out of the mouth of a mask (x = -0.33), rises a little and bends down. Dark bronze, green
    and chalky where it is wet."""
    plain(m, ground=False, reach=.08, shade=.6)
    dark, green, chalk = (.056, .046, .034), (.10, .19, .145), (.34, .36, .32)

    def col(x, z, j=0):
        c = mix(dark, green, .80 * step(-.05, .28, x) * (.35 + .65 * rough(x * 23, z * 23 + j, 1, 5)))
        return mix(c, chalk, .55 * step(.24, .32, x) * step(.4, .7, rough(x * 31, j * 1.7, 2, 9)))
    path = curve([(-.330, 0, .030), (-.20, 0, .040), (-.02, 0, .078), (.15, 0, .100), (.27, 0, .084), (.318, 0, .050)], 4)
    with m.part("pipe"):
        r = [.0150] * (len(path) - 3) + [.0155, .0172, .0205]
        rings = tube(m, path, r, 11, tone=lambda i, j: col(path[i][0], path[i][2], j), caps=(False, False))
        end = [V(p) for p in rings[-1]]
        mid = sum(end, V()) / len(end)
        inner = [mid + (p - mid) * .74 for p in end]
        deep = [p - unit(V(path[-1]) - V(path[-2])) * .03 for p in inner]
        shell(m, [end, inner, deep], tone=lambda i, j: (.12, .16, .13) if i < 2 else .01, smooth=20)
        lid(m, deep, .01)
    for x0, r0 in ((-.262, .031), (-.025, .0225), (.205, .0215)):        # collars, the first one closes the mouth
        k = min(range(len(path) - 1), key=lambda i: abs(path[i][0] - x0))
        a, d = V(path[k]), unit(V(path[k + 1]) - V(path[k]))
        with m.part(f"ring{x0}"):
            tube(m, [a - d * .012, a - d * .007, a + d * .007, a + d * .012], [r0 * .76, r0, r0, r0 * .76], 12, tone=(.075, .066, .050), smooth=40)
    with m.part("leaf"):                        # a forged leaf on the back of the bend
        top = [V(p) + UP * .0165 for p in path]
        k = [i for i, p in enumerate(path) if -.02 < p[0] < .30]
        half = [0, .010, .014, .012, .009, .0065, .004, .002, 0]
        half = [half[min(len(half) - 1, round(i * (len(half) - 1) / max(1, len(k) - 1)))] for i in range(len(k))]
        for (i, w0), (j, w1) in zip(zip(k, half), zip(k[1:], half[1:])):
            for s in (1, -1):
                q = [top[i] + UP * .004, top[i] + V((0, s * w0, -.003)), top[j] + V((0, s * w1, -.003)), top[j] + UP * .004]
                q = [p for n_, p in enumerate(q) if n_ == 0 or (p - q[n_ - 1]).length > 1e-4]
                if len(q) > 2:
                    face(m, q if s < 0 else q[::-1], col(top[i].x, .1), smooth=40)


JET = [.78, 1.30, .36]


@model("rpJet", "Wasserstrahl", "Water jet", "town", JET, axis="y", variants=2, tris=(250, 2100))
def jet(m, v):
    """Falls from the upper edge at x = -0.39 in a bow to the surface at x = 0.20: a thin thread that soon tears into streaks
    and drops, as the eye sees falling water; below, foam, bubbles and drops. Wants a tint of 12 (4 at the part, 3 at the node): the strip is dark."""
    plain(m, ground=False, reach=.05, shade=0)
    rng = m.rng
    H, x0, x1 = 1.30, -.39, .20
    foam = (.056, .070, .080)

    def at(t):                                  # t: share of the time of falling
        return V((x0 + (x1 - x0) * t, .005 * math.sin(t * 9 + v), H - .012 - (H - .02) * (.16 * t + .84 * t * t)))

    def thread(t0, t1, r0, r1, n, light, sides=5):
        path = [at(t0 + (t1 - t0) * i / n) + V((rng.uniform(-.0012, .0012) * (1 + 3 * t0), rng.uniform(-.0015, .0015) * (1 + 3 * t0), 0)) for i in range(n + 1)]
        r = [max(.0004, (r0 + (r1 - r0) * i / n) * rng.uniform(.82, 1.18)) for i in range(n + 1)]
        tube(m, path, r, sides, "~glass", lambda i, j: tuple(light * (.45 + .55 * (((i * 2 + j * 3) % 5) > 1)) * c for c in (.93, 1, 1)), 80, density=60)
    with m.part("water"):
        thread(0, .30, .0066, .0050, 8, .62, 6)
        t = .285                                # from here on it has holes, and a second thread runs beside it
        while t < .985:
            l = rng.uniform(.020, .070) * (1.15 - .75 * t)
            r = (.0050 - .0022 * t) * rng.uniform(.65, 1.10)
            thread(t, min(.992, t + l), r * .35, r * .30, 3, rng.uniform(.55, 1.0), 4)
            t += l * (rng.uniform(.60, .95) + .55 * max(0, t - .5))
        for i in range(16):                     # drops that fly beside it
            t = rng.uniform(.35, .99)
            p = at(t) + V((rng.gauss(0, .010), rng.gauss(0, .010), 0)) * (.4 + t)
            d = unit(at(min(1, t + .01)) - at(t))
            q, l = rng.uniform(.0012, .0026), rng.uniform(.004, .013)
            tube(m, [p - d * l, p, p + d * l * .7], [q * .2, q, q * .4], 4, "~glass", .9, 80, density=60)
    with m.part("water"):
        c = V((x1, 0, .010))
        for i in range(26):                     # drops thrown up
            a, q = rng.random() * TAU, abs(rng.gauss(0, .065)) + .008
            q = min(q, .165)
            if i < 4:                           # four drops mark the size of the splash
                a, q = i * TAU / 4, .176
            p = c + V((math.cos(a) * q, math.sin(a) * q, rng.uniform(.0, .075) * max(.05, 1 - q * 5) + .003))
            s = rng.uniform(.0014, .0042)
            tube(m, [p - UP * s, p, p + UP * s * 1.3], [s * .2, s, s * .2], 4, "~paint", foam, 80, caps=(False, False), density=60)
        for k in range(12):                     # a bell of thrown water where the thread dives in
            a, q = rng.random() * TAU, rng.uniform(.006, .030)
            d = V((math.cos(a), math.sin(a), 0))
            tube(m, [c + d * q * .3 - UP * .006, c + d * q * .8 + UP * rng.uniform(.010, .030), c + d * q * 1.5 + UP * rng.uniform(.012, .045)], [.0045, .0030, .0006], 4, "~paint", mul(foam, rng.uniform(.7, 1.0)), 80, caps=(False, False), density=60)
        for i in range(52):                     # bubbles that drift outwards: many near the jet, few further away
            a, q = rng.random() * TAU, min(.172, abs(rng.gauss(0, .062)) + .004)
            s = rng.uniform(.0030, .0095) * (1.15 - q * 3.5)
            p = c + V((math.cos(a) * q, math.sin(a) * q, .0035))
            o = [p + V((math.cos(j / 5 * TAU + a) * s * rng.uniform(.7, 1.2), math.sin(j / 5 * TAU + a) * s * rng.uniform(.7, 1.2), 0)) for j in range(5)]
            k = rng.uniform(.45, 1.0)
            for j in (1, 2, 3):
                face(m, [o[0], o[j], o[j + 1]], mul(foam, k), "~paint", 0, [UP] * 3)


# ---- column --------------------------------------------------------------------------------------

def square(half, z, b=.012, parts=3):
    """A square ring with broken corners, counter-clockwise from above."""
    out = []
    for k in range(4):
        a = k * TAU / 4
        n, t = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        for i in range(parts + 1):
            out.append(n * half + t * ((half - b) * (2 * i / parts - 1)) + UP * z)
    return out


def worn(rings, seed, amount=.004):
    return [[p + V(((noise(p.x * 13, p.y * 13, p.z * 13, seed) - .5), (noise(p.x * 13, p.y * 13, p.z * 13, seed + 1) - .5), 0)) * amount * 2 for p in r] for r in rings]


def stones(m, rings, tone, smooth=42, seed=5, amount=.004, density=80):
    rings = worn(rings, seed, amount)
    def value(i, j):
        r = rings[i]
        p = r[j % len(r)]
        return tone(p, unit(V((p.x, p.y, 0))))
    m.loft(rings, "stone", density, grain="around", tone=value, smooth=smooth)
    return rings


@model("rpColumnFoot", "Brunnensäule, Fuß", "Fountain column, foot", "town", [1.0, .66, 1.0], axis="y", variants=1, tris=(200, 1100))
def column_foot(m, v):
    """Two steps and a moulded base. The water stands 15 cm up on it; below that it is painted and green."""
    plain(m, ground=False, reach=.25)
    prof = [(.50, 0), (.50, .10), (.498, .15), (.497, .20), (.488, .222), (.455, .236), (.425, .242), (.420, .262), (.420, .345), (.412, .362), (.385, .380), (.352, .398), (.334, .425), (.322, .455), (.330, .470), (.340, .490), (.334, .512), (.312, .528), (.300, .540), (.298, .600), (.296, .66)]

    def tone(p, n):
        c = weathered(p, n, 13, .45, .45)
        if p.z < .375:
            paint = mix((.17, .31, .26), (.35, .47, .41), rough(p.x * 9, p.y * 9, p.z * 9, 81))
            c = mix(paint, mul(c, (.56, .54, .50)), step(.42, .70, rough(p.x * 12, p.y * 12, p.z * 9, 83)) * .85)
            c = mix(c, (.10, .15, .09), .75 * step(.235, .165, p.z + .03 * rough(p.x * 20, p.y * 20, 0, 85)))
        return mul(c, .9)
    with m.part("foot"):
        rings = [square(h, z, .010 + .006 * (h > .4), 4) for h, z in prof]
        rings = worn(rings, 5, .004)
        value = lambda o: lambda i, j: tone(rings[i + o][j % len(rings[0])], unit(V((rings[i + o][j % len(rings[0])].x, rings[i + o][j % len(rings[0])].y, 0))))
        m.loft(rings[:11], "plaster", 80, grain="around", tone=value(0), smooth=38)
        m.loft(rings[10:], "stone", 80, grain="around", tone=lambda i, j: weathered(rings[i + 10][j % len(rings[0])], unit(rings[i + 10][j % len(rings[0])]), 13, .45, .45), smooth=38)
        m.cap(rings[-1], "stone", 80, .5)


@model("rpColumnShaft", "Brunnensäule, Schaft", "Fountain column, shaft", "town", [.60, .90, .60], axis="y", variants=1, tris=(150, 900))
def column_shaft(m, v):
    """Square shaft, a little thinner at the top, with a sunk field on every side."""
    plain(m, ground=False, reach=.2)

    def tone(p, n):
        c = weathered(p, n, 17, .55, .35)
        return mix(c, ALGAE, .45 * step(.5, .0, p.z) * step(.35, .65, rough(p.x * 7, p.y * 7, p.z * 2, 19)))
    w = lambda z: .300 - .028 * z / .9
    with m.part("shaft"):
        stones(m, [square(w(z), z, .016, 4) for z in (0, .05, .09)], tone)
        # the fields: frame, slope, ground, for each side
        zs, fr, deep = (.09, .145, .46, .775, .82), .052, .014
        for k in range(4):
            a = k * TAU / 4
            n, t = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
            P = lambda s, z, d=0: n * (w(z) - d + (noise(s * 20 + k * 3, z * 9, 0, 5) - .5) * .006 * (d == 0 and abs(s) < .99)) + t * (s * (w(z) - .016)) + UP * z
            f = lambda q, sm=35: m.face(q, [win.uv((p.dot(t)) + .5 + k, p.z - (.26 if max(x.z for x in q) > .62 else 0)) for p in q], [tone(p, n) for p in q], sm)
            win = m.window("stone", 80, .625)
            win.y = 0
            e = lambda z: 1 - fr / (w(z) - .016)
            i = lambda z: e(z) - .016 / w(z)
            f([P(-1, zs[0]), P(-e(zs[1]), zs[1]), P(-e(zs[3]), zs[3]), P(-1, zs[4])][::1] if 0 else [P(-1, zs[0]), P(-e(zs[1]), zs[1]), P(-e(zs[2]), zs[2]), P(-1, zs[2])])
            f([P(-1, zs[2]), P(-e(zs[2]), zs[2]), P(-e(zs[3]), zs[3]), P(-1, zs[4])])
            f([P(e(zs[1]), zs[1]), P(1, zs[0]), P(1, zs[2]), P(e(zs[2]), zs[2])])
            f([P(e(zs[2]), zs[2]), P(1, zs[2]), P(1, zs[4]), P(e(zs[3]), zs[3])])
            f([P(-1, zs[0]), P(1, zs[0]), P(e(zs[1]), zs[1]), P(-e(zs[1]), zs[1])])
            f([P(-e(zs[3]), zs[3]), P(e(zs[3]), zs[3]), P(1, zs[4]), P(-1, zs[4])])
            z1, z3, zi, zj = zs[1], zs[3], zs[1] + .016, zs[3] - .016
            f([P(-e(z1), z1), P(e(z1), z1), P(i(zi), zi, deep), P(-i(zi), zi, deep)])
            f([P(-i(zj), zj, deep), P(i(zj), zj, deep), P(e(z3), z3), P(-e(z3), z3)])
            for s in (1, -1):
                q = [P(s * i(zi), zi, deep), P(s * e(z1), z1), P(s * e(zs[2]), zs[2]), P(s * i(zs[2]), zs[2], deep)]
                f(q if s > 0 else q[::-1])
                q = [P(s * i(zs[2]), zs[2], deep), P(s * e(zs[2]), zs[2]), P(s * e(z3), z3), P(s * i(zj), zj, deep)]
                f(q if s > 0 else q[::-1])
            mid = [(P(-i(z), z, deep), P(0, z, deep), P(i(z), z, deep)) for z in (zi, zs[2], zj)]
            for lo, hi in zip(mid, mid[1:]):
                for c in (0, 1):
                    f([lo[c], lo[c + 1], hi[c + 1], hi[c]])
            # broken corner between this side and the next
            n2 = t
            q = []
            for z in (zs[0], zs[2], zs[4]):
                q.append((n * w(z) + t * (w(z) - .016) + UP * z, n * (w(z) - .016) + t * w(z) + UP * z))
            for lo, hi in zip(q, q[1:]):
                f([lo[0], lo[1], hi[1], hi[0]], 42)
        stones(m, [square(h, z, .016, 4) for h, z in ((w(.82), .82), (w(.85), .85), (.285, .862), (.298, .874), (.298, .893), (.290, .90))], tone)


@model("rpColumnHead", "Brunnensäule, Kopf", "Fountain column, head", "town", [.87, .90, .87], axis="y", variants=1, tris=(4000, 10500))
def column_head(m, v):
    """A swelling block with a carved face on every side, whose mouth holds the spout; above it a band of scrolls
    and the slab for the figure."""
    plain(m, ground=False, reach=.14, shade=.6)
    tone = lambda p, n: mix(weathered(p, n, 23, .55, .25), PALE, .25 * step(.7, .9, p.z) * max(0, n.z))

    def vase(z):                                # half width of the block
        pts = [(0, .300), (.03, .318), (.07, .335), (.16, .345), (.25, .325), (.34, .278), (.42, .238), (.50, .215), (.56, .212)]
        for (a, x), (b, y) in zip(pts, pts[1:]):
            if z <= b:
                t = (z - a) / (b - a)
                return x + (y - x) * t * t * (3 - 2 * t) * .5 + (y - x) * t * .5
        return pts[-1][1]
    # the mask of one side, as relief on a field that is then bent onto the block: x across, y towards us, z up
    c = mask_clay(Clay)
    with m.part("faces"):
        from toolkit.model import Model
        v_, f_ = c.thin(1850, lambda p: np.clip(1.25 - np.hypot(p[:, 0], p[:, 2] - .20) / .11, 0, 1) * .8 * (p[:, 1] < -.02))
        nrm = c.slope(v_)
        hollow = 1 - sum(np.clip(1 - c.at(v_ + nrm * d) / d, 0, 1) for d in (.005, .012, .028)) / 3 * .78
        keep = [t for t in f_ if (v_[t][:, 1] < .004).all() and (np.abs(v_[t][:, 0]) < .176).all() and (v_[t][:, 2] > -.004).all() and (v_[t][:, 2] < .425).all()]
        for k in range(4):
            a = k * TAU / 4
            n, t = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
            win = m.window("stone", 80, .46)

            def bend(p):
                z = p[2] + .025
                w = vase(z)
                return n * (w - .002 - p[1]) + t * p[0] + UP * z
            for tri in keep:
                pts = [bend(v_[i]) for i in tri]
                if (pts[1] - pts[0]).cross(pts[2] - pts[0]).length < 6e-8 or len({tuple(round(x, 4) for x in p) for p in pts}) < 3:
                    continue
                ns = [unit(t * nrm[i][0] - n * nrm[i][1] + UP * (nrm[i][2] + .25 * -nrm[i][1] * (vase(v_[i][2]) - vase(v_[i][2] + .05)) * 20 * .5)) for i in tri]
                flat = (v_[list(tri)][:, 1] > -.0015).all()
                if flat and (np.abs(v_[list(tri)][:, 0]) > .0).all() and False:
                    continue
                cols = [mul(tone(p, q), float(hollow[i])) for p, q, i in zip(pts, ns, tri)]
                m.face(pts, [win.uv(float(v_[i][0]) + .3 + k, float(v_[i][2]) + .02) for i in tri], cols, 0, ns)
    with m.part("block"):
        zs = (0, .018, .05, .10, .16, .22, .28, .34, .40, .455, .50, .535)
        stones(m, [square(vase(z), z, .030, 4) for z in zs], tone, 50, amount=.003)
        prof = [(.212, .535), (.240, .548), (.252, .562), (.250, .578), (.236, .590), (.244, .600), (.262, .625), (.268, .655), (.262, .690), (.246, .712), (.252, .722),
                (.285, .738), (.318, .756), (.338, .778), (.345, .790), (.382, .798), (.386, .806), (.386, .885), (.378, .896), (.360, .900)]
        rings = stones(m, [square(h, z, .014, 4) for h, z in prof], tone, 40, amount=.004)
        m.cap(rings[-1], "stone", 80, (.6, .58, .55))
    with m.part("scrolls"):
        for k in range(4):
            with m.at(turn=90 * k):
                for i in range(3):
                    x = (i - 1) * .158
                    path = []
                    for q in range(15):
                        a = math.radians(200 - q * 38)
                        r = .056 * (1 - q / 18)
                        path.append((.268 + .004 * (q / 14), x + math.cos(a) * r, .655 + math.sin(a) * r))
                    if i < 2:                   # the band runs on to the next scroll
                        path = [(.258, x + .158 - .050, .610), (.262, x + .05, .604)][::1][:0] + path
                    tube(m, path, [.0135 - .0045 * q / 14 for q in range(len(path))], 4, "stone", lambda a_, b_: (.66, .62, .57), 70, caps=(True, True), up=(1, 0, 0))
                    with m.at((.270, x, .655)):
                        tube(m, [(-.01, 0, 0), (.010, 0, 0), (.016, 0, 0)], [.014, .013, .006], 7, "stone", (.66, .62, .57), 70, caps=(False, True))


# ---- wreath of geraniums --------------------------------------------------------------------------

RED, CORAL, PINK, ROSE = (1.0, .085, .03), (1.0, .20, .065), (.95, .30, .42), (.95, .60, .66)


def bloom(m, at, out, r, hue, root, rng, florets=15, green=(.20, .36, .09)):
    """A head of geranium: half a ball of single florets, each with its own slant, on a stalk that comes out of the leaves."""
    at, f = V(at), unit(out)
    s = unit(f.cross(V((.3, .9, .2))))
    u = f.cross(s)
    stalk = [V(root), V(root).lerp(at, .55) + s * r * rng.uniform(-.3, .3), at - f * r * .25]
    tube(m, stalk, [.0022, .0020, .0024], 3, tone=green, smooth=80, caps=(False, False))
    n = 6                                       # the inside: dark, so that no light falls through
    ring = [at + (s * math.cos(j / n * TAU) + u * math.sin(j / n * TAU)) * r * .74 - f * r * .18 for j in range(n)]
    tip = at + f * r * .52
    for j in range(n):
        face(m, [ring[j], ring[(j + 1) % n], tip], [mul(hue, .30), mul(hue, .30), mul(hue, .48)], "~paint", 0, [unit(ring[j] - at + f * .3), unit(ring[(j + 1) % n] - at + f * .3), f])
    golden = math.pi * (3 - math.sqrt(5))
    turn = rng.random() * TAU
    for i in range(florets):
        z = 1 - 1.16 * (i + .5) / florets       # from the crown down to a little below the widest place
        q = math.sqrt(max(0, 1 - z * z))
        a = turn + i * golden + rng.uniform(-.2, .2)
        d = unit((s * math.cos(a) + u * math.sin(a)) * q + f * z)
        c = at + d * r * rng.uniform(.80, 1.06) * (1 if z > 0 else .92)
        k = unit(d + V((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))) * .28)
        e = unit(k.cross(V((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1)))), (1, 0, 0))
        g = k.cross(e)
        w = r * rng.uniform(.34, .46)
        t = mul(hue, rng.uniform(.78, 1.12) * (.66 + .34 * step(-.2, .5, z)))
        t = tuple(min(1, x) for x in t)
        light = unit(k + d * .8)
        for j in range(5):                      # five petals with a notch between them, the eye of the flower deep
            b = j / 5 * TAU + turn
            l = w * rng.uniform(1.02, 1.26)
            p, q = (c + (e * math.cos(b + s_) + g * math.sin(b + s_)) * l + k * w * rng.uniform(.10, .30) for s_ in (-.53, .53))
            face(m, [c, p, q], [mul(t, .42), mul(t, rng.uniform(.88, 1.0)), mul(t, rng.uniform(.88, 1.0))], "~paint", 0, [light] * 3)


def geraniums(m, place, heads, hues, head=(.030, .042), twigs=0, twig=(.16, .26), green=1.0, florets=15, apart=1.5, stalk=.07, up=.55):
    """A mass of geraniums. place(rng, blossom): a random point on the mass, its direction outwards and how deep it lies (0
    inside to 1). Twigs with many small leaves make the green; heads stand on stalks a little above it, none touches another."""
    rng = m.rng
    with m.part("twigs"):
        from pieces.plants import HAZEL, LIME, leafy
        for i in range(twigs):
            p, out, k = place(rng, False)
            side = unit(out.cross(V((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1)))), (1, 0, 0))
            grow = unit(side * rng.uniform(.5, 1) + UP * rng.uniform(-.5, .35) + out * rng.uniform(.15, .8))
            s = rng.uniform(*twig)
            n_ = unit(out + UP * .35)
            t = mul(mul(mix((.56, .92, .38), (.74, .98, .50), rng.random()), green), (.34 + .56 * k) * rng.uniform(.85, 1.12))
            look = unit(out + V((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))) * .45)
            leafy(m, p - grow * s * .5 - out * .015, grow, look, s, LIME if i % 3 else HAZEL, lambda i_, j_, t=t: mul(t, .70 + .30 * i_), lambda q, n_=n_: n_, flip=rng.random() < .5, fold=.12)
    with m.part("heads"):
        spots, tries = [], 0
        while len(spots) < heads and tries < heads * 60:
            tries += 1
            p, out, k = place(rng, True)
            r = rng.uniform(*head)
            f = unit(out + UP * up + V((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))) * .20)
            c = p + f * rng.uniform(.25, 1.0) * stalk * .5
            if any((c - q).length < (r + w) * apart * .5 for q, w in spots):
                continue
            spots.append((c, r))
            hue, roll = hues[0][1], rng.random()
            for share, h in hues:
                roll -= share
                if roll <= 0:
                    hue = h
                    break
            bloom(m, c, f, r, mul(hue, rng.uniform(.80, 1.0)), p - out * stalk - UP * .01, rng, florets)


RIMS = [[.94, .55, .50], [.94, .55, .50]]


@model("rpFlowerBox", "Blumenkasten am Brunnen", "Flower box of a fountain", "town", RIMS, axis="x", variants=2, material="sheet-cut", tris=(1500, 4200))
def flower_box(m, v):
    """A box of 80 cm on two forged brackets, full of geraniums: 25 cm high, and trailing in front. The wall is at the back.
    0 red and coral, 1 pink and white."""
    plain(m, ground=False, reach=.10, shade=.45)
    wood = (.30, .17, .09)
    with m.part("box"):                         # boards of larch, oiled, with a strip on top
        block(m, (-.40, -.115, .130), (.40, .075, .300), .004, "fresh", lambda p: mul(wood, .78 + .5 * rough(p.x * 5, p.y * 9, p.z * 14, 3 + v)), along=0, skip="t", density=70)
        for a, b in (((-.412, -.130, .288), (.412, -.108, .312)), ((-.412, .066, .288), (.412, .088, .312)), ((-.412, -.108, .288), (-.392, .066, .312)), ((.392, -.108, .288), (.412, .066, .312))):
            block(m, a, b, .003, "fresh", mul(wood, 1.15), density=70)
        face(m, [(-.39, -.107, .286), (.39, -.107, .286), (.39, .066, .286), (-.39, .066, .286)], (.16, .13, .10), "earth", along=(1, 0, 0))
    for s in (-1, 1):
        with m.part(f"bracket{s}"):
            iron = (.046, .044, .042)
            tube(m, [(s * .27, .108, .030), (s * .27, .108, .290)], 1, 4, tone=iron, smooth=30, sect=bar(.026, .007), up=(0, 1, 0))
            tube(m, [(s * .27, .108, .122), (s * .27, -.118, .122), (s * .27, -.126, .150), (s * .27, -.126, .186)], 1, 4, tone=iron, smooth=30, sect=bar(.026, .007), up=(0, 0, 1))
            tube(m, curve([(s * .27, .106, .040), (s * .27, .050, .052), (s * .27, .000, .084), (s * .27, -.050, .118)], 3), 1, 4, tone=iron, smooth=50, sect=bar(.016, .007), up=(0, 0, 1))
    hill = [(m.rng.uniform(-.34, .34), m.rng.uniform(.030, .085)) for _ in range(4)]

    def place(rng, blossom):
        while True:
            x = rng.uniform(-.43, .43)
            b = math.radians(rng.triangular(-100, 110, 25) if blossom else rng.uniform(-110, 125))   # 0: to the front, 90: up
            k = rng.uniform(.45, 1) if not blossom else 1
            end = math.sqrt(max(0, 1 - (abs(x) / .47) ** 4))
            lump = sum(h * math.exp(-((x - c) / .11) ** 2) for c, h in hill)
            if b >= 0:                          # the mass above the box
                y, z = -.035 - math.cos(b) * (.150 + .4 * lump) * k * end, .300 + math.sin(b) * (.135 + lump) * k * (.45 + .55 * end)
            else:                               # what trails in front of it
                hang = -math.degrees(b) / 110 * (.055 + .17 * step(.35, .75, noise(x * 6 + 7 * v, 2, 0, 91)))
                y, z = -.145 - rng.uniform(.0, .045) * k, .300 - hang
            if y > .085 or (blossom and noise(x * 8, b * 2 + 5, 0, 77 + v) < .30):
                continue
            return V((x, y, z)), unit(V((x * .5, -math.cos(b), max(-.1, math.sin(b)) + .1))), (k - .45) / .55 if not blossom else 1.0
    hues = [((.55, CORAL), (.45, RED)), ((.50, ROSE), (.30, PINK), (.20, (.85, .80, .76)))][v]
    geraniums(m, place, 19, hues, head=(.029, .040), twigs=150, twig=(.13, .21), florets=14)

# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""What a clothes shop shows: figures, busts, clothes on hangers and on a rail, piles, shoes, bags, hats.

Bodies and clothes are skins over cross sections of a real figure (1.80 m, size 38 or 48). Cloth gets
its folds from waves that grow towards the hem; the valleys are darker.
"""

import math

from pieces.real_laden import BRASS, IRON, STEEL, ease, mul, solid, tube, turned
from pieces.real_laden_schild import curve
from toolkit.finish import model
from toolkit.model import TAU, V

CLOTH = "plaster"


def hx(s, dull=.22):
    """A colour, always a little greyer than written: daylight makes it stronger again."""
    c = [int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    g = .3 * c[0] + .59 * c[1] + .11 * c[2]
    c = [x + (g - x) * dull for x in c]
    return tuple(round(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4, 4) for x in c)


INK, NAVY, DENIM, SKY, SAGE, MOSS, RUST, OCHRE, ROSE, WINE, CAMEL, SAND, CREAM, GREY, COAL = (hx(c) for c in (
    "#2c2f36", "#33415c", "#566b86", "#9db4c4", "#8fa08a", "#5d6a48", "#96594a", "#b3935a", "#bd9c96", "#67383f", "#a58a6a", "#cdbba0", "#ece4d2", "#9a9b99", "#3b3b3d"))
MUTED = (NAVY, DENIM, SKY, SAGE, MOSS, RUST, OCHRE, ROSE, WINE, CAMEL, SAND, CREAM, GREY, COAL)

# height: half width, depth in front, depth behind
WOMAN = [(.84, .070, .055, .070), (.88, .150, .080, .100), (.95, .176, .088, .126), (1.02, .166, .094, .114), (1.10, .134, .088, .086), (1.16, .121, .083, .077), (1.24, .130, .088, .080), (1.32, .145, .096, .088),
         (1.38, .155, .092, .092), (1.43, .164, .074, .090), (1.465, .148, .058, .080), (1.49, .100, .049, .066), (1.515, .060, .045, .056), (1.56, .049, .046, .050), (1.63, .046, .046, .046)]
MAN = [(.84, .080, .065, .080), (.88, .150, .090, .105), (.95, .165, .095, .122), (1.03, .158, .096, .108), (1.12, .150, .096, .094), (1.20, .156, .100, .092), (1.30, .172, .110, .098), (1.38, .184, .106, .102),
       (1.44, .196, .082, .098), (1.48, .176, .066, .086), (1.51, .110, .056, .070), (1.535, .068, .052, .060), (1.58, .057, .053, .056), (1.66, .054, .054, .054)]


def at(keys, z):
    if z <= keys[0][0]:
        return keys[0][1:]
    for a, b in zip(keys, keys[1:]):
        if z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return tuple(p + (q - p) * t for p, q in zip(a[1:], b[1:]))
    return keys[-1][1:]


def bust_of(z, x, amp):
    """What the breast adds in front at height z."""
    if not amp:
        return 0
    k = math.exp(-((z - 1.305) / (.045 if z < 1.305 else .070)) ** 2)
    return amp * k * (math.exp(-((x - .072) / .048) ** 2) + math.exp(-((x + .072) / .048) ** 2))


def section(rx, f, b, n, z, amp=0, cx=0, cy=0, fold=None, a0=0.0, a1=360.0, closed=True, power=.92):
    """Cross section, counter-clockwise from above. fold(angle) -> outward shift in metres."""
    out = []
    for j in range(n if closed else n + 1):
        t = math.radians(a0 + (a1 - a0) * j / n)
        c, s = math.cos(t), math.sin(t)
        x = math.copysign(abs(c) ** power, c) * rx
        y = math.copysign(abs(s) ** power, s) * (b if s > 0 else f)
        if s < 0:
            y -= bust_of(z, x, amp) * abs(s) ** .5
        if fold:
            k = fold(t)
            x, y = x + c * k, y + s * k
        out.append(V((cx + x, cy + y, z)))
    return out


def skin(m, name, rings, tone, strip=CLOTH, smooth=75, closed=True, density=120, caps=(None, None)):
    """tone: colour, or f(ring, point) -> colour. caps: colour of the closing face below and above."""
    with m.part(name):
        f = tone if callable(tone) else (lambda i, j: tone)
        m.loft(rings, strip, density, tone=f, smooth=smooth, closed=closed)
        for ring, t, flip in ((rings[0], caps[0], True), (rings[-1], caps[1], False)):
            if t is not None:
                mid = sum(ring, V()) / len(ring)
                w = m.window(strip, 60, .1)
                r = ring[::-1] if flip else ring
                for a, b in zip(r, r[1:] + r[:1]):
                    m.face([a, b, mid], [w.uv(0, 0), w.uv(.02, 0), w.uv(.01, .02)], t, smooth if t != (.05, .05, .05) else 0)


def limb(m, name, pts, radii, tone, n=9, strip="paint", k=2, caps=(None, None), wrinkle=0.0, flat=1.0, density=8):
    """A limb or a sleeve along a soft line. wrinkle: folds of cloth in the bends."""
    line = [V(p) for p in _soft(pts, k)]
    rr = [r[0] for r in _soft([(r, 0, 0) for r in radii], k)]
    if wrinkle:
        rr = [r * (1 + wrinkle * (math.sin(i * 2.4 + len(name)) * .6 + m.vary(.5))) for i, r in enumerate(rr)]
    top = max(rr)
    from toolkit.craft import circle, frame
    rings = []
    for i, p in enumerate(line):
        d = line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]
        side, up = frame(d, (0, 1, 0))
        rings.append([p + side * x * rr[i] + up * y * rr[i] * flat for x, y in circle(n, 1)])
    f = tone if callable(tone) else (lambda i, j: mul(tone, (.82 + .18 * min(1, rr[i] / top * (1 if not wrinkle else 1))) if wrinkle else 1))
    skin(m, name, rings, f, strip, 75, True, density, caps)
    return rings


def _soft(pts, k):
    pts = [V(p) for p in pts]
    if len(pts) < 3 or k < 2:
        return pts
    out = []
    g = lambda i: pts[i] if 0 <= i < len(pts) else (pts[0] * 2 - pts[1] if i < 0 else pts[-1] * 2 - pts[-2])
    for i in range(len(pts) - 1):
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for j in range(k):
            t = j / k
            out.append((b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    return out + [pts[-1]]


SKIN = hx("#d8cdbf")
DARK = (.05, .05, .05)


def head(m, keys, tone=SKIN, turn=0.0):
    """A plain egg with chin and the hint of a nose, as shop figures have."""
    top = keys[-1][0]
    rings = []
    for t in (-.985, -.90, -.74, -.52, -.26, 0, .26, .50, .70, .86, .96, .996):
        q = math.sqrt(max(.006, 1 - abs(t) ** 2.15))
        jaw = 1 - .20 * max(0, -t)
        rings.append(section(.075 * q * jaw, .094 * q + (.008 if t == -.26 else .003 if t == 0 else 0), .096 * q * (1 - .28 * max(0, -t)), 14, top + .045 + t * .118, cy=-.012 - .012 * max(0, -t), power=1))
    a = math.radians(turn)
    rings = [[V((p.x * math.cos(a) - p.y * math.sin(a), p.x * math.sin(a) + p.y * math.cos(a), p.z)) for p in r] for r in rings]
    skin(m, "head", rings, tone, "paint", 80, density=8, caps=(tone, tone))


def hand(m, name, wrist, d, tone, n=7):
    """Flat hand with closed fingers along the direction d, a thumb in front."""
    w, d = V(wrist), V(d).normalized()
    limb(m, name, [w - d * .085, w - d * .02, w + d * .03, w + d * .075, w + d * .125, w + d * .170], [.023, .022, .029, .036, .030, .010], tone, n, k=1, flat=.48, caps=(None, tone))
    limb(m, name + ".thumb", [w + d * .03 + V((0, -.016, 0)), w + d * .07 + V((0, -.038, 0)), w + d * .105 + V((0, -.040, 0))], [.012, .011, .005], tone, 5, k=1, caps=(None, tone))


POSES = {
    "rest": [[(.166, .006, 1.43), (.208, .012, 1.32), (.232, .020, 1.18), (.240, -.004, 1.06), (.238, -.045, .94)], [(-.166, .006, 1.43), (-.205, .016, 1.32), (-.236, .030, 1.18), (-.252, .0, 1.06), (-.250, -.050, .945)]],
    "hip": [[(.166, .006, 1.43), (.212, .012, 1.32), (.232, .020, 1.18), (.238, -.004, 1.06), (.234, -.045, .94)], [(-.166, .006, 1.43), (-.235, .020, 1.335), (-.318, .045, 1.215), (-.262, -.010, 1.12), (-.190, -.075, 1.055)]],
}
ARM = [.046, .043, .034, .034, .022]


def figure(m, keys, pose="rest", step=.05, legs=1, skin_tone=SKIN, wide=1.0, bare=False):
    """Body, head, arms, legs, glass stand. Gives back the lines of arms and legs for the clothes."""
    arms = [[(x * wide, y, z + (.02 if wide > 1 else 0)) for x, y, z in a] for a in POSES[pose]]
    shins = [[(.086, 0, .90), (.088, -.004, .70), (.084, -.008, .49), (.082, .016, .33), (.080, .022, .17), (.080, .020, .085)],
             [(-.086, 0, .90), (-.092, -.004 - step * .4, .70), (-.092, -.010 - step, .49), (-.092, .012 - step, .33), (-.094, .020 - step, .17), (-.094, .020 - step, .085)]]
    zs = [k[0] for k in keys]
    skin(m, "body", [section(*at(keys, q), 18, q) for q in zs if q > 1.36], skin_tone, "paint", 80, density=8)
    head(m, keys, skin_tone, 8 if pose == "hip" else -5)
    for s, a in enumerate(arms):
        if bare:
            limb(m, f"arm{s}", a[1:], ARM[1:], skin_tone)
        hand(m, f"hand{s}", a[-1], V(a[-1]) - V(a[-2]) if pose == "rest" or s == 0 else V((.55, -.20, -.55)), skin_tone)
    if legs < 9:
        for s, a in enumerate(shins):
            limb(m, f"leg{s}", a[legs:], [.084, .073, .050, .052, .036, .031][legs:], skin_tone, 10)
    with m.part("stand"):
        turned(m, [(.155, 0), (.160, .004), (.158, .010), (.02, .012), (.010, .014)], 20, STEEL, smooth=40)
        tube(m, [(.0, .06, .010), (.0, .06, .30), (.05, .045, .34)], .008, 8, STEEL)
    return arms, shins


def foot(m, name, x, y, tone, heel=.0, sole=COAL, shaft=0.0, n=9):
    """A shoe with its toe towards the viewer. heel: height, shaft: height of a boot."""
    lift = lambda t: heel * max(0, 1 - (max(0, t - .18) / .42)) ** 1.0 if t > .18 else heel
    st = [(0, .012, .030), (.03, .026, .068), (.12, .031, .070), (.30, .030, .060), (.50, .035, .058), (.68, .043, .047), (.82, .042, .036), (.93, .032, .028), (1.0, .010, .018)]
    rings = []
    for t, w, h in st:
        yy, zb = y + .075 - .255 * t, lift(t)
        rings.append([V((x + a * w, yy, zb + .006 + b * h)) for a, b in ((-.9, 0), (.9, 0), (1.06, .30), (.92, .66), (.48, .95), (0, 1.0), (-.48, .95), (-.92, .66), (-1.06, .30))])
    skin(m, name, rings, lambda i, j: mul(tone, .72 if j < 2 else 1), "paint", 65, density=40, caps=(tone, tone))
    with m.part(name + ".sole"):
        low = [[V((x + a * (w + .003), y + .077 - .260 * t, lift(t) + b)) for a, b in ((-.9, 0), (.9, 0), (1.0, .008), (-1.0, .008))] for t, w, h in st]
        m.loft(low, "paint", 40, tone=sole, smooth=30)
        m.cap(low[0][::-1], "paint", 40, tone=sole)
        m.cap(low[-1], "paint", 40, tone=sole)
    if heel > .01:
        with m.part(name + ".heel"):
            solid(m, x - .016, x + .016, y + .035, y + .072, 0, heel + .002, .004, sole, axis="z")
    if shaft:
        limb(m, name + ".shaft", [(x, y + .032, .05 + heel), (x, y + .034, .11 + heel), (x, y + .036, shaft * .6), (x, y + .034, shaft)], [.040, .041, .050, .054], tone, 10, caps=(None, DARK), wrinkle=.02)


def waves(m, k, amp, turn=0.0):
    """Irregular folds around a body: several waves together, different each time."""
    p = [m.rng.uniform(0, TAU) for _ in range(4)]
    return lambda t, q=1.0: amp * q * (.62 * math.sin(k * t + p[0]) + .34 * math.sin((k + 2) * t + p[1]) + .26 * math.sin((k - 3) * t + p[2]))


def around(m, name, levels, tone, n=30, fold=None, amp=0, closed=True, a0=0, a1=360, hem=True, pattern=None, density=130):
    """Cloth around a body. levels: (z, half width, front, back, strength of the folds)."""
    rings = [section(w, f, b, n, z, amp if z > 1.15 else 0, fold=(lambda t, q=q: fold(t, q)) if fold and q else None, closed=closed, a0=a0, a1=a1) for z, w, f, b, q in levels]
    def shade(i, j):
        z, w, f, b, q = levels[i]
        p = rings[i][j]
        t = math.radians(a0 + (a1 - a0) * j / n)
        base = math.hypot(math.cos(t) * w, math.sin(t) * (b if math.sin(t) > 0 else f))
        d = (math.hypot(p.x, p.y) - base) / .03 if fold and q else 0
        c = pattern(p, t) if pattern else tone
        return mul(c, .90 + .22 * max(-1.4, min(.5, d)))
    skin(m, name, rings, shade, closed=closed, density=density, smooth=60)
    if hem and closed:                                          # one looks a little way in below the hem
        r0 = rings[0]
        mid = sum(r0, V()) / len(r0)
        skin(m, name + ".in", [[mid + (p - mid) * .55 + V((0, 0, .10)) for p in r0], [mid + (p - mid) * .985 + V((0, 0, .002)) for p in r0], r0], mul(tone, .22))
    return rings


def over(keys, z, ease_=.010):
    w, f, b = at(keys, z)
    return (z, w + ease_, f + ease_, b + ease_)


def sleeves(m, arms, tone, upto, r0=.056, r1=.050, wrinkle=.05, cuff=None):
    """Sleeves over the arms, up to the share `upto` of the arm."""
    for s, a in enumerate(arms):
        line = _soft(a, 2)
        k = max(3, int(round((len(line) - 1) * upto)))
        q = line[0]
        d = 1 if s == 0 else -1
        pts = [V((q.x - d * .050, q.y, q.z - .012)), V((q.x - d * .012, q.y, q.z - .014)), V((q.x + d * .017, q.y, q.z - .030)), V((q.x + d * .032, q.y + .002, q.z - .062))] + [p for p in line[1:k + 1] if p.z < q.z - .085]
        n = len(pts)
        rr = [r0 * .80, r0 * .94, r0, r0] + [r0 + (r1 - r0) * i / (n - 1) for i in range(4, n)]
        limb(m, f"sleeve{s}", pts, rr, tone, 10, CLOTH, 1, (None, mul(tone, .2)), wrinkle, density=130)
        if cuff:
            d = (pts[-1] - pts[-2]).normalized()
            limb(m, f"cuff{s}", [pts[-1] - d * .035, pts[-1] + d * .004], [rr[-1] + .003] * 2, cuff, 11, CLOTH, 1, (cuff, mul(tone, .2)), density=130)


def collar(m, z, r, tone, y=-.0, high=.040):
    """A turned down collar."""
    n = 14
    a0, a1 = 290, 290 + 320
    rings = [section(r * k, r * k * .95 + d, r * k, n, z + h, cy=y, closed=False, a0=a0, a1=a1) for k, h, d in ((1.25, -.010, .012), (1.13, high * .9, .004), (1.05, high, 0), (1.0, high * .2, 0))]
    skin(m, "collar", rings[::-1][::-1], tone, closed=False, smooth=50)


def solid_buckle(m, p):
    with m.part("buckle"):
        x, y, z = p
        solid(m, x - .016, x + .016, y - .006, y + .002, z - .013, z + .013, .003, BRASS)


def trousers(m, K, legs, tone, waist, slim=1.0, fly=True):
    """Each leg is one skin from the waist to the shoe; above the crotch it is half of the body."""
    N = 8                                                       # points on the outer half, the inner side has as many
    for s, a in enumerate(legs):
        d = 1 if s == 0 else -1
        rings = []
        line = _soft([(x, y, z) for x, y, z in a[:-1]] + [(a[-1][0], a[-1][1] - .004, .050)], 2)
        rr = [q[0] for q in _soft([(r * slim, 0, 0) for r in (.090, .086, .073, .070, .067, .072)], 2)]
        low = [(p, r * (1 + .035 * math.sin(i * 2.3 + s) * (i > 2))) for i, (p, r) in enumerate(zip(line, rr)) if p.z < .80]
        for p, r in low[::-1]:
            rings.append([V((p.x + d * math.cos(t) * r, p.y + math.sin(t) * r * 1.04, p.z)) for t in (math.radians(-90 + 180 * j / N) for j in range(2 * N))])
        for z, e in ((.835, .6), (.875, .92), (.93, 1), (.99, 1), (1.05, 1), (waist, 1)):
            w, f, b = at(K, z) if z > .88 else at(K, .88)
            w, f, b = w + .012, f + .012, b + .012
            ring = []
            for j in range(2 * N):
                t = math.radians(-90 + 180 * j / N)
                c, q = math.cos(t), math.sin(t)
                y = q * (b if q > 0 else f)
                if j <= N:
                    ring.append(V((d * abs(c) ** .92 * w, y, z)))
                else:                                           # the inner side closes towards the crotch
                    ring.append(V((d * (1 - e) * .034 * abs(c), y, z)))
            rings.append(ring)
        if d < 0:
            rings = [r[::-1] for r in rings]
        skin(m, f"trouser{s}", rings, lambda i, j, k=len(low): mul(tone, .93 + .10 * math.sin(i * 2.3 + s) * (i < k - 2) - (.25 if (j > N if d > 0 else j < N - 1) else 0)), closed=True, density=130, smooth=70, caps=(mul(tone, .15), None))
    f, b = at(K, waist)[1:]
    if not fly:
        return
    with m.part("fly"):
        solid(m, -.009, .009, -f - .0155, -f - .006, waist - .030, waist - .010, .003, mul(tone, 1.5))


def coat(m, tone, levels, gap, button):
    """Open in front: a skin outside, one inside, lapels, a thin edge between them."""
    n = 28
    f = waves(m, 8, .018)
    a0 = lambda z: 270 + (gap if z > button else gap * (1 + .9 * (button - z) / .4))
    out = [section(w, fr, b, n, z, .012 if z > 1.2 else 0, fold=(lambda t, q=q: f(t, q)) if q else None, closed=False, a0=a0(z), a1=270 + 360 - (a0(z) - 270)) for z, w, fr, b, q in levels]
    skin(m, "coat", out, lambda i, j: mul(tone, 1 if 0 < j < n else .86), closed=False, density=130, smooth=60)
    inner = [[V((p.x * .965, p.y * .965, p.z)) for p in r] for r in out]
    skin(m, "coat.in", [r[::-1] for r in inner], mul(tone, .45), closed=False)
    with m.part("coat.edge"):
        w = m.window(CLOTH, 130, .1)
        for side in (0, -1):
            for i in range(len(out) - 1):
                q = [inner[i][side], out[i][side], out[i + 1][side], inner[i + 1][side]]
                q = q if side == 0 else q[::-1]
                if min((a - b).length for a, b in zip(q, q[1:] + q[:1])) > 1e-4:
                    m.face(q, [w.uv(0, 0), w.uv(.01, 0), w.uv(.01, .05), w.uv(0, .05)], mul(tone, .9))
    top = [i for i, l in enumerate(levels) if l[0] >= button - .001]
    for side, s in ((0, 1), (-1, -1)):                          # lapels lie on the front edge
        with m.part(f"lapel{side}"):
            w = m.window(CLOTH, 130, .1)
            edge = [out[i][side] + V((0, -.004, 0)) for i in top]
            j = 3 if side == 0 else -4
            wide = [0] + [.5 + .5 * math.sin(math.pi * min(1, k / (len(top) - 1) * .8)) for k in range(1, len(top))]
            far = [e + (out[i][j] - out[i][side]) * q + V((0, -.010, 0)) for e, i, q in zip(edge, top, wide)]
            for k in range(len(top) - 1):
                q = [edge[k], far[k], far[k + 1], edge[k + 1]]
                q = [p for n_, p in enumerate(q) if n_ == 0 or (p - q[n_ - 1]).length > .0115 or n_ in (2, 3)]
                q = q if s > 0 else q[::-1]
                m.face(q, [w.uv(0, 0), w.uv(.03, 0), w.uv(.03, .05), w.uv(0, .05)][:len(q)], mul(tone, 1.06), 40)


def bag_on(m, p, tone, k=1.0, name="bag", flap=True):
    """Handbag: a soft block with a flap, a clasp, a handle."""
    x, y, z = p
    W, H, D = .26 * k, .20 * k, .095 * k
    o = []
    for i, (h, w, d) in enumerate(((0, .88, .80), (.012, .97, .96), (.06, 1.0, 1.0), (.13, .96, .88), (.185, .90, .60), (.20, .86, .42))):
        o.append([V((x + a * W / 2 * w, y + b * D / 2 * d, z + h * k)) for a, b in ((1, -.72), (1, .72), (.90, 1), (-.90, 1), (-1, .72), (-1, -.72), (-.90, -1), (.90, -1))])
    skin(m, name, o, lambda i, j: mul(tone, (.78, .9, 1, 1, .95, .9)[i]), "paint", 50, density=40, caps=(mul(tone, .6), tone))
    if flap:
        rows = [[V((x + a, y - q, z + h * k)) for a in (-W * .44, W * .44)] for h, q in ((.205, .0), (.196, D * .27), (.16, D * .47), (.11, D * .53), (.085, D * .525))]
        with m.part(name + ".flap"):
            w = m.window("paint", 40, .2)
            for a, b in zip(rows, rows[1:]):
                m.face([b[0], b[1], a[1], a[0]], [w.uv(0, 0), w.uv(.1, 0), w.uv(.1, .05), w.uv(0, .05)], mul(tone, 1.12), 50)
        with m.part(name + ".clasp"):
            solid(m, x - .012 * k, x + .012 * k, y - D * .58, y - D * .50, z + .088 * k, z + .112 * k, .003, BRASS)
    tube(m, [V((x - W * .32, y, z + .19 * k)), V((x - W * .28, y, z + .27 * k)), V((x - W * .12, y, z + .315 * k)), V((x + W * .12, y, z + .315 * k)), V((x + W * .28, y, z + .27 * k)), V((x + W * .32, y, z + .19 * k))], .0065 * k, 6, mul(tone, .8), up=(0, 1, 0))


# ---- clothes without a figure --------------------------------------------------------------------------------

def hung(m, name, tone, kind, n=26, rows=9, sleeve=9, wood=hx("#a07850"), fine=True, stripe=None, neck=None):
    """A garment on a hanger. Height zero is the top of the shoulders, the front looks to -Y.
    kind: (length, half width at the shoulder, at the waist, at the hem, length of the sleeves, strength of the folds)."""
    L, ws, ww, wh, arm, q = kind
    f = waves(m, 1, 1)
    p = [m.rng.uniform(0, TAU) for _ in range(3)]
    def wave(x, depth, z):
        t = min(1, max(0, (-z - .10) / (L - .1)))
        return q * t ** .8 * (.55 * math.sin(x * 46 + p[0] + z * 2.2) + .35 * math.sin(x * 71 + p[1]) + .3 * math.sin(x * 27 + p[2] - z * 3))
    zs = [0, -.016, -.048, -.072] + [-.072 - (L - .072) * i / (rows - 4) for i in range(1, rows - 3)]
    rings = []
    for z in zs[::-1]:
        t = (-z - .085) / (L - .085)
        w = ws * (.38 + .62 * min(1, (-z / .070)) ** 1.05) if z > -.085 else (ws + (ww - ws) * min(1, t * 2.2) if t < .455 else ww + (wh - ww) * (t - .455) / .545)
        d = .020 + .028 * min(1, -z / .12) + .010 * max(0, t)
        ring = []
        for j in range(n):
            a = TAU * j / n
            c, s = math.cos(a), math.sin(a)
            x = math.copysign(abs(c) ** .8, c) * w
            y = math.copysign(abs(s) ** .55, s) * d * (1 - .25 * abs(c) ** 4)
            ring.append(V((x, y + wave(x, d, z) * abs(s) ** .5 * (1 if s < 0 else .7), z)))
        rings.append(ring)
    lo = q * .9 + 1e-4
    def shade(i, j):
        r = rings[i][j]
        s = math.sin(TAU * j / n)
        k = wave(r.x, 0, r.z) / lo * (1 if s < 0 else -1)       # towards the viewer is bright
        return mul(tone, .92 - .16 * k)
    if stripe:                                                  # knitted stripes: one band each
        for i in range(len(rings) - 1):
            c = stripe if (len(rings) - i) % 2 and i < len(rings) - 4 else tone
            skin(m, f"{name}{i}", rings[i:i + 2], lambda a, j, i=i, c=c: mul(c, .92 - .16 * wave(rings[i + a][j].x, 0, rings[i + a][j].z) / lo * (1 if math.sin(TAU * j / n) < 0 else -1)), density=130, smooth=60, caps=(mul(tone, .18) if i == 0 else None, mul(tone, .25) if i == len(rings) - 2 else None))
    else:
        skin(m, name, rings, shade, density=130, smooth=60, caps=(mul(tone, .18), mul(tone, .25)))
    def front(x, z, off):                                       # a point just in front of the cloth
        w = ws * (.38 + .62 * min(1, (-z / .070)) ** 1.05)
        c = min(.98, abs(x) / w) ** 1.25
        return V((x, -(.020 + .028 * min(1, -z / .12)) * math.sqrt(1 - c * c) ** .55 * (1 - .25 * c ** 4) - off, z))
    if neck:
        wide, deep, col = neck
        edge = [(math.cos(a) * wide, -.003 - math.sin(a) ** .8 * deep) for a in (math.pi * i / 10 for i in range(11))]
        with m.part(name + ".neck"):
            w = m.window(CLOTH, 60, .1)
            pts = [front(x, z, .0035) for x, z in edge]
            for a, b in zip(pts, pts[1:]):
                top = [V((q.x, -.016, .002)) for q in (b, a)]
                m.face([a, b, top[0], top[1]][::-1], [w.uv(0, 0), w.uv(.01, 0), w.uv(.01, .01), w.uv(0, .01)], mul(tone, .22))
        with m.part(name + ".rim"):
            tube(m, [p + V((0, -.001, 0)) for p in pts], .0048, 5, mul(tone, 1.12), up=(0, 1, 0))
        if col:
            with m.part(name + ".collar"):
                w = m.window(CLOTH, 130, .1)
                for s in (-1, 1):
                    flap = [front(s * .003, -deep - .002, .010), front(s * wide, -.004, .008), front(s * (wide + .018), -.030, .013), front(s * .050, -deep - .034, .015)]
                    m.face(flap if s < 0 else flap[::-1], [w.uv(0, 0), w.uv(.05, 0), w.uv(.05, .04), w.uv(0, .04)], mul(tone, 1.14))
    for s in (-1, 1):
        x = ws * .93
        if arm > .3:
            pts = [(s * (x - .075), 0, -.066), (s * (x - .012), 0, -.082), (s * (x + .020), .002, -.15), (s * (x + .034), .0, -.15 - (arm - .1) * .5), (s * (x + .026), -.006, -.05 - arm)]
            rr = [.030, .040, .048, .043, .035]
        else:
            pts = [(s * (x - .075), 0, -.066), (s * (x - .012), 0, -.084), (s * (x + .024), 0, -.125), (s * (x + .046), 0, -.05 - arm)]
            rr = [.030, .042, .054, .058]
        limb(m, f"{name}.sleeve{s}", pts, rr, tone, sleeve, CLOTH, 2 if fine else 1, (None, mul(tone, .2)), .06, .62, 130)
    with m.part(name + ".hanger"):
        tube(m, [(-ws * .55, 0, -.018), (0, 0, .022), (ws * .55, 0, -.018)], .009, 6, wood, up=(0, 1, 0))
        tube(m, [(0, 0, .02), (0, 0, .055), (.006, 0, .075), (.022, 0, .090), (.034, 0, .078), (.032, 0, .064)], .0026, 5, STEEL, up=(0, 1, 0))


HUNG = {
    "blouse": (.66, .205, .190, .215, .20, .017), "dress": (1.02, .190, .170, .275, .16, .030), "knit": (.62, .210, .205, .215, .55, .010),
    "shirt": (.76, .225, .215, .220, .22, .014), "coat": (1.02, .225, .215, .245, .60, .018), "child": (.62, .150, .140, .230, .12, .024),
}


@model("rlHanger", "Kleid am Bügel", "Clothes on a hanger", "shop", [[.56, .78, .16], [.50, 1.13, .18], [.56, .80, .16], [.58, .88, .14], [.60, 1.13, .17], [.42, .73, .17]], axis="y", variants=6, tris=(300, 1900))
def rl_hanger(m, v):
    """0 blouse, 1 summer dress, 2 striped pullover, 3 shirt, 4 coat, 5 dress for a child. Hook at the top."""
    ease(m, .7, .12)
    m.fit = lambda size, limit=.12, fit=m.fit: fit(size, .5)
    kind = ("blouse", "dress", "knit", "shirt", "coat", "child")[v]
    tone = (hx("#cdb3ab"), hx("#96685c"), hx("#e6dfd0"), hx("#9aabb8"), hx("#9c8768"), hx("#a9b79c"))[v]
    hung(m, kind, tone, HUNG[kind], 26 if v != 2 else 22, 9 if v != 2 else 19, stripe=NAVY if v == 2 else None, neck=((.070, .070, True), (.082, .085, False), (.080, .050, False), (.066, .058, True), (.072, .115, True), (.060, .050, False))[v])
    d = .052
    if v in (3, 4, 0):                                          # button facing and buttons
        L = HUNG[kind][0]
        with m.part("buttons"):
            for i in range(6 if v != 4 else 4):
                z = (-.135 if v == 4 else -.095) - i * (L - .16) / 6
                tube(m, [(.0, -.045, z), (.0, -.0605, z)], [.007, .006], 6, mul(tone, 1.5) if v == 4 else CREAM)
    if v in (1, 5):
        L, ws, ww, wh, *_ = HUNG[kind]
        skin(m, "waist", [section(ww * 1.02, .060, .060, 22, z, power=.6) for z in (-.43 * L / 1.02 - .016, -.43 * L / 1.02 + .016)], mul(tone, .62))


@model("rlRail", "Kleiderständer", "Clothes rail", "shop", [1.36, 1.52, .62], variants=2, tris=(1500, 6000))
def rl_rail(m, v):
    """A rail of steel tube on castors, full of clothes that hang side by side."""
    ease(m, .8, .15, True)
    W, H = 1.30, 1.50
    with m.part("frame"):
        for s in (-1, 1):
            tube(m, [(s * W / 2, 0, .07), (s * W / 2, 0, H)], .0125, 8, STEEL)
            tube(m, [(s * W / 2, -.24, .06), (s * W / 2, .24, .06)], .0125, 8, STEEL)
            for y in (-.24, .24):
                tube(m, [(s * W / 2 - .012, y, .025), (s * W / 2 + .012, y, .025)], .025, 10, IRON)
        tube(m, [(-W / 2, 0, H - .004), (W / 2, 0, H - .004)], .0125, 8, STEEL)
        tube(m, [(-W / 2, 0, .07), (W / 2, 0, .07)], .010, 8, STEEL)
    colours = [(CREAM, SAND, CREAM, ROSE, ROSE, RUST, WINE, OCHRE, SAGE, MOSS, SKY, DENIM, NAVY, NAVY, COAL), (COAL, NAVY, GREY, CREAM, CREAM, SKY, DENIM, SAGE, SAND, CAMEL, CAMEL, RUST, WINE, COAL, GREY)][v]
    x = -W / 2 + .075
    for i, c in enumerate(colours):
        L = m.rng.uniform(.62, .80) if (i + v) % 4 else m.rng.uniform(.95, 1.08)
        k = m.rng.uniform(.9, 1.06)
        arm = m.rng.choice((.18, .5, .55))
        with m.at((x, m.vary(.012), H - .085), 90 + m.vary(9), "Z"):
            with m.at((0, 0, 0), m.vary(2), "Y"):
                hung(m, f"piece{i}", mul(c, m.rng.uniform(.85, 1.08)), (L, .20 * k, .19 * k, .20 * k, arm, .007), 12, 7, 6, fine=False)
        x += (W - .15) / (len(colours) - 1) * m.rng.uniform(.9, 1.1)


@model("rlFold", "Stapel Pullover", "Folded pullovers", "shop", [[.34, .30, .30], [.34, .21, .30], [.34, .25, .30]], variants=3, tris=(100, 900))
def rl_fold(m, v):
    """Knitwear in a pile, every piece folded a little differently."""
    ease(m, .8, .06)
    m.fit = lambda size, limit=.12, fit=m.fit: fit(size, .3)
    sets = ((NAVY, DENIM, SKY, CREAM, SAND, CAMEL, RUST), (WINE, ROSE, CREAM, GREY, COAL), (MOSS, SAGE, CREAM, OCHRE, RUST, WINE))[v]
    z = 0
    for i, c in enumerate(sets):
        t = m.rng.uniform(.037, .046)
        w, d = .300 + m.vary(.012), .262 + m.vary(.012)
        with m.part(f"piece{i}"), m.at((m.vary(.008), m.vary(.008), z), m.vary(3.5), "Z"):
            o = [(d / 2, 0), (d / 2, t), (-d / 2 + .020, t), (-d / 2 + .006, t * .90), (-d / 2, t * .74), (-d / 2 + .003, t * .56), (-d / 2 + .010, t * .50), (-d / 2 + .003, t * .44), (-d / 2 + .001, t * .26), (-d / 2 + .007, t * .08), (-d / 2 + .020, 0)]
            xs = [-w / 2, -w / 2 + .012, -w / 6, w / 6, w / 2 - .012, w / 2]
            rings = [[V((x, y * (.985 if k in (0, 5) else 1), t / 2 + (b - t / 2) * (.72 if k in (0, 5) else 1) + (.002 * math.sin(k * 2 + i) if b > t * .6 else 0))) for y, b in o] for k, x in enumerate(xs)]
            tone = lambda a, j, c=c: mul(c, .45 if j == 6 else .8 if a in (0, 5) else 1)
            m.loft(rings, CLOTH, 150, tone=tone, smooth=50)
            m.cap(rings[0][::-1], CLOTH, 150, tone=mul(c, .62))
            m.cap(rings[-1], CLOTH, 150, tone=mul(c, .62))
        z += t * .97


@model("rlShoes", "Schuhe", "Pair of shoes", "shop", [[.23, .13, .29], [.24, .085, .29], [.25, .30, .29], [.24, .09, .29]], variants=4, tris=(200, 1400))
def rl_shoes(m, v):
    """A pair, one a little ahead of the other. 0 pumps, 1 loafers, 2 boots, 3 trainers."""
    ease(m, .7, .06)
    m.fit = lambda size, limit=.12, fit=m.fit: fit(size, .4)
    tone = (hx("#8c2f34"), hx("#7a5236"), hx("#4a3226"), hx("#e4e1da"))[v]
    for s in (-1, 1):
        with m.at((s * .060, -.014 * s, 0), s * 6, "Z"):
            foot(m, f"shoe{s}", 0, 0, tone, (.055, .016, .026, .010)[v], (hx("#8c2f34"), hx("#3a2a20"), COAL, hx("#f0ede6"))[v], .27 if v == 2 else 0)
            if v != 2:                                          # the opening, dark inside, with a light lining
                h = (.055, .016, 0, .010)[v]
                for k, (r, z, c) in enumerate(((1.0, 0, mul(tone, .8)), (.80, .0015, hx("#3a2c22")))):
                    with m.part(f"open{s}{k}"):
                        pts = [V((math.cos(a) * .024 * r, .022 + math.sin(a) * .058 * r, h * (1 - .25 * (math.sin(a) < -.3)) + .0775 - .007 * (math.sin(a) < 0) * -math.sin(a) + z)) for a in (TAU * i / 12 for i in range(12))]
                        mid = sum(pts, V()) / 12
                        w = m.window("paint", 30, .05)
                        for a, b in zip(pts, pts[1:] + pts[:1]):
                            m.face([a, b, mid], [w.uv(0, 0), w.uv(.01, 0), w.uv(.01, .01)], c)
            if v == 3:
                for i in range(4):
                    with m.part(f"lace{s}{i}"):
                        y = -.045 - i * .018
                        tube(m, [(-.018, y, .078 - i * .005), (.0, y - .004, .083 - i * .005), (.018, y, .078 - i * .005)], .0028, 5, hx("#8b93a0"), up=(0, 1, 0))


@model("rlBag", "Handtasche", "Handbag", "shop", [[.26, .32, .11], [.33, .42, .14], [.22, .27, .10]], axis="y", variants=3, tris=(100, 700))
def rl_bag(m, v):
    """0 satchel with a flap, 1 large shopper, 2 small evening bag."""
    ease(m, .7, .06)
    m.fit = lambda size, limit=.12, fit=m.fit: fit(size, .4)
    bag_on(m, (0, 0, 0), (hx("#8f5b3a"), hx("#3f5263"), hx("#7a3038"))[v], (1, 1.28, .84)[v], flap=v != 1)
    if v == 1:
        for s in (-1, 1):
            with m.part(f"ring{s}"):
                solid(m, s * .106 - .008, s * .106 + .008, -.064, -.050, .215, .245, .003, BRASS)


@model("rlHat", "Hut auf dem Ständer", "Hat on a stand", "shop", [[.36, .46, .38], [.32, .42, .34]], axis="y", variants=2, tris=(200, 900))
def rl_hat(m, v):
    """0 straw hat with a ribbon, 1 felt hat."""
    ease(m, .7, .1)
    m.fit = lambda size, limit=.12, fit=m.fit: fit(size, .4)
    z = (.30, .28)[v]
    with m.part("stand"):
        turned(m, [(.075, 0), (.078, .006), (.070, .016), (.018, .026), (.011, .05), (.010, z - .03), (.05, z + .02), (.06, z + .05), (.004, z + .08)], 14, hx("#5d4836"))
    tone, strip = ((hx("#d9c08c"), "staves"), (hx("#6a5344"), CLOTH))[v]
    R = (.180, .155)[v]
    def brim(r, zz, n=24, sx=1.0, sy=1.10):
        return [V((math.cos(a) * r * sx, math.sin(a) * r * sy, zz + (.016 * math.cos(2 * a) + .008 * math.sin(a + 1)) * (r / R) ** 3 * (1 if v == 0 else 1.6))) for a in (TAU * i / n for i in range(n))]
    prof = [(.086, z + .004), (R * .985, z - .004), (R, z), (R * .985, z + .004), (.100, z + .010), (.092, z + .018), (.088, z + .060), (.080, z + .098), (.060, z + .116), (.030, z + .110 if v else z + .120), (.004, z + .100 if v else z + .121)]
    rings = [brim(r, q, sx=1 if r > .12 else .92) for r, q in prof]
    skin(m, "hat", rings, lambda i, j: mul(tone if v or strip != "staves" else hx("#e6cf9c"), .6 if i == 0 else 1 - .08 * (i % 2) * (v == 0)), CLOTH, 50, density=130)
    band = [brim(r, q, sx=.92) for r, q in ((.0945, z + .018), (.0935, z + .030), (.0915, z + .050))]
    skin(m, "ribbon", band, (hx("#2f3c50"), hx("#8a3b36"))[v], CLOTH, 50)


@model("rlBust", "Schneiderbüste", "Dress form", "shop", [[.40, 1.56, .36], [.44, 1.56, .36], [.42, 1.56, .36]], axis="y", variants=3, tris=(500, 3000))
def rl_bust(m, v):
    """Linen body on a turned stand of wood. 0 bare with a tape measure, 1 with a waistcoat-like jacket, 2 with a blouse and a necklace."""
    ease(m, .75, .14)
    m.fit = lambda size, limit=.12, fit=m.fit: fit(size, .3)
    K, lift = WOMAN, .0
    linen = hx("#cfc2a8")
    zs = [.88, .95, 1.02, 1.10, 1.16, 1.24, 1.29, 1.32, 1.345, 1.38, 1.43, 1.465, 1.49, 1.515, 1.545]
    skin(m, "body", [section(*at(K, z), 22, z, .030) for z in zs], lambda i, j: mul(linen, .86 if j in (5, 6, 16, 17) else 1), CLOTH, 80, caps=(mul(linen, .5), None))
    wood = hx("#5d4836")
    with m.part("neck"):
        turned(m, [(.050, 1.543), (.052, 1.548), (.050, 1.556), (.018, 1.562), (.012, 1.572), (.018, 1.582), (.016, 1.594), (.004, 1.60)], 14, wood)
    with m.part("pole"):
        turned(m, [(.020, .15), (.030, .17), (.034, .20), (.022, .24), (.017, .30), (.016, .70), (.022, .74), (.026, .78), (.018, .82), (.018, .90)], 12, wood)
    for k in range(3):
        a = TAU * k / 3 + .5
        d = V((math.cos(a), math.sin(a), 0))
        limb(m, f"leg{k}", [d * .015 + V((0, 0, .20)), d * .09 + V((0, 0, .17)), d * .15 + V((0, 0, .07)), d * .195 + V((0, 0, .018))], [.016, .015, .013, .014], wood, 7, caps=(None, wood))
    if v == 0:
        t = hx("#c9b065")
        pts = [(.075, .06, 1.50), (.10, -.02, 1.472), (.088, -.090, 1.40), (.084, -.138, 1.31), (.070, -.112, 1.20), (.062, -.112, 1.08), (.060, -.118, .97)]
        limb(m, "tape", pts, [.010] * 7, t, 4, flat=.15, caps=(t, t))
        limb(m, "tape2", [(-x, y, z + .01) for x, y, z in pts[:5]], [.010] * 5, t, 4, flat=.15, caps=(t, t))
    elif v == 1:
        c = hx("#59443a")
        around(m, "blouse", [(.92, .186, .104, .136, .4), (1.02, .178, .106, .124, .2), (1.16, .134, .094, .088, .2), (1.30, .154, .104, .098, .1), (1.38, .164, .100, .102, 0), (1.43, .172, .084, .098, 0), (1.465, .156, .068, .088, 0), (1.49, .106, .058, .074, 0)], hx("#e9e3d6"), 26, waves(m, 9, .008), .030)
        coat(m, c, [(.90, .206, .122, .152, .5), (1.02, .194, .118, .138, .2), (1.16, .148, .106, .102, 0), (1.30, .168, .122, .112, 0), (1.38, .180, .114, .116, 0), (1.44, .186, .094, .110, 0), (1.478, .160, .078, .094, 0), (1.505, .094, .066, .078, 0)], 16, 1.14)
        for s in (-1, 1):
            limb(m, f"arm{s}", [(s * .105, .004, 1.420), (s * .155, .004, 1.420), (s * .188, .006, 1.375), (s * .206, .008, 1.27)], [.040, .050, .056, .055], c, 11, CLOTH, 2, (None, mul(c, .2)), .05, density=130)
    else:
        c = hx("#9fb0a2")
        around(m, "blouse", [(.90, .200, .120, .150, 1), (1.02, .186, .114, .132, .8), (1.14, .150, .102, .098, .6), (1.24, .150, .102, .096, .4), (1.32, .160, .108, .100, .2), (1.39, .170, .100, .104, 0), (1.435, .174, .082, .098, 0), (1.468, .152, .066, .086, 0), (1.488, .116, .058, .076, 0)], c, 28, waves(m, 6, .016), .030)
        for s in (-1, 1):
            limb(m, f"arm{s}", [(s * .105, .004, 1.420), (s * .155, .004, 1.420), (s * .190, .006, 1.375), (s * .211, .008, 1.29)], [.040, .050, .059, .064], c, 11, CLOTH, 2, (None, mul(c, .2)), .07, density=130)
        ring = [(math.cos(math.radians(a)) * .088, math.sin(math.radians(a)) * .076 - .012 - .030 * max(0, -math.sin(math.radians(a))), 1.495 - .060 * max(0, -math.sin(math.radians(a))) ** 2) for a in range(0, 361, 24)]
        with m.part("chain"):
            tube(m, ring, .0058, 5, hx("#b07a3a"))

# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Shop figures. The body is fused from muscles, the clothes are draped over it (real_laden_tuch.py);
lapels, collars, buttons and seams are then laid onto the finished cloth."""

import math

import numpy as np

from pieces.real_laden import BRASS, STEEL, ease, mul, own_size, solid, tube, turned
from pieces.real_laden_mode import CAMEL, COAL, CREAM, MAN, WOMAN, at, bag_on, foot, hx, section
from pieces.real_laden_tuch import Skin, ball, chain, cut, drape, fix, fuse, loft, put, ribbon, smoothed, soft
from toolkit.finish import model
from toolkit.model import TAU, V

SKIN = hx("#d9d2c6", .1)


def trunk(keys, grow=0.0, z0=.84, z1=1.60, amp=.028, n=30):
    zs = [z0 + (z1 - z0) * i / 26 for i in range(27)]
    return fix(loft([section(w + grow, f + grow, b + grow, n, z, amp if z > 1.15 else 0) for z in zs for w, f, b in [at(keys, z)]]))


def shell(levels, n=34, amp=0.0):
    """A garment as a body: levels (z, half width, front, back), from below."""
    out = []
    zs = [q[0] for q in levels]
    steps = int((zs[-1] - zs[0]) / .03) + 1
    keys = [tuple(q) for q in levels]
    for i in range(steps + 1):
        z = zs[0] + (zs[-1] - zs[0]) * i / steps
        out.append(section(*at(keys, z), n, z, amp if z > 1.15 else 0))
    return fix(loft(out))


LEG_W = ([(.088, .0, .92), (.090, -.006, .70), (.084, -.012, .49), (.082, .012, .34), (.080, .020, .17), (.080, .022, .09)], [.086, .074, .052, .054, .037, .032])
LEG_M = ([(.095, .0, .94), (.100, -.006, .72), (.098, -.012, .50), (.098, .014, .34), (.098, .022, .17), (.098, .024, .09)], [.090, .080, .058, .058, .040, .036])


def legs_of(leg, step):
    """Two legs, the left one a step ahead."""
    pts, r = leg
    k = lambda z: max(0, 1 - z / .92)
    return [([V(p) for p in pts], r), ([V((-x, y - step * k(z) ** .8, z + (.0 if z > .2 else 0))) for x, y, z in pts], r)]


def body_of(keys, arms, legs, grow=0.0, hands=True):
    s = [trunk(keys, grow)]
    for a, r in arms:
        s.append(chain(a, r, grow=grow))
    for a, r in legs:
        s.append(chain(a, r, grow=grow))
        x, y, _ = a[-1]
        s.append(chain([(x, y + .03, .045), (x, y - .08, .040), (x, y - .16, .028)], [.040, .042, .030], grow=grow))
    for d in (1, -1):                                            # the pelvis between trunk and legs
        s.append(ball((d * .070, .010, .90), (.095, .105, .085)))
    return s


def hand(wrist, d, back, thumb, k=1.0, curl=16, spread=5):
    """Hand with closed fingers: back: where the back of the hand looks, thumb: the side of the thumb."""
    w, d = V(wrist), V(d).normalized()
    b = (V(back) - d * V(back).dot(d)).normalized()
    t = V(thumb)
    t = (t - d * t.dot(d) - b * t.dot(b)).normalized()
    s = [chain([w - d * .05, w, w + d * .025], [.024, .021, .023], n=14, flat=.80, up=b)]
    s.append(chain([w + d * .015, w + d * .050, w + d * .085], [.024 * k, .036 * k, .036 * k], n=18, flat=.40, up=b))
    for i, (off, l, r) in enumerate(((.027, .070, .0092), (.0095, .079, .0096), (-.0085, .073, .0092), (-.0255, .057, .0080))):
        p = w + d * (.086 - .004 * abs(i - 1)) * k + t * off * k
        a = math.radians(curl * (.5 + .22 * i))
        e = (d + t * math.radians(spread) * (1 - i) * .5).normalized()
        pts = [p - d * .02, p]
        for q, share in enumerate((.42, .32, .26)):
            e = (e * math.cos(a) - b * math.sin(a)).normalized()
            pts.append(pts[-1] + e * l * k * share)
        s.append(chain(pts, [r * k, r * k, r * .96 * k, r * .90 * k, r * .74 * k], n=10, k=2, up=b))
    p = w + d * .022 * k + t * .020 * k - b * .004
    s.append(chain([p - d * .01, p + d * .026 * k + t * .016 * k - b * .006, p + d * .056 * k + t * .019 * k - b * .012, p + d * .080 * k + t * .014 * k - b * .015], [.014 * k, .0125 * k, .0100 * k, .0072 * k], n=10, k=2, up=b))
    return s


def neck(m, z, r, tone=hx("#8a6a48"), cy=.004):
    """The figures have no head: the neck ends under a turned cap of wood, as on good dress forms."""
    with m.part("cap"):
        turned(m, [(r * .96, z - .012), (r * 1.04, z - .006), (r * 1.06, z), (r * .98, z + .006), (r * .80, z + .012), (r * .42, z + .018), (r * .20, z + .021), (r * .22, z + .026), (r * .27, z + .034), (r * .20, z + .043), (.001, z + .046)], 22, tone, smooth=50, centre=(0, cy))


def flesh(m, name, mesh, target, keep=None, tone=SKIN):
    put(m, name, Skin(mesh, base=6, polish=1).light(target, keep), tone, "paint", 8, deep=.10, lift=.04)


def plate(m, y=.07):
    """Round steel plate with a rod that holds the calf."""
    with m.part("stand"):
        turned(m, [(.165, 0), (.170, .003), (.168, .009), (.022, .011), (.012, .016), (.002, .0165)], 24, STEEL, smooth=40)
    with m.part("prop"):
        tube(m, [(-.0, .0, .010), (.0, .01, .26), (.03, .03, .31), (.070, .040, .32)], .0065, 8, STEEL)


def buttons(m, skin, x, zs, r, tone, name="button"):
    for i, z in enumerate(zs):
        p, q = skin.front(x, z, -.001), skin.front(x, z, .0035)
        if p is not None:
            with m.part(f"{name}{i}"):
                tube(m, [p, q], [r, r * .86], 9, tone)


def seam(m, name, pts, tone, w=.0022):
    """A dark line of stitching on the cloth: pts already lie on it."""
    rows = [[p + V((0, 0, -w)), p + V((0, 0, w))] if p is not None else [None, None] for p in pts]
    ribbon(m, name, rows, mul(tone, .55))


def edge_of(skin, s, zs):
    """Where the front edge of an open coat really runs after it has fallen: x for every height, smoothed."""
    xs = []
    for z in zs:
        x = next((k * .003 for k in range(1, 60) if (p := skin.front(s * k * .003, z)) is not None and p.y < -.045), None)
        xs.append(x)
    good = [x for x in xs if x is not None]
    xs = [x if x is not None else (good[0] if i < len(xs) / 2 else good[-1]) for i, x in enumerate(xs)]
    for _ in range(3):
        xs = [xs[0]] + [(a + b * 2 + c) / 4 for a, b, c in zip(xs, xs[1:], xs[2:])] + [xs[-1]]
    return xs


def lapels(m, skin, gap, button, top, tone, wide=.078, notch=.70, strip="plaster", low_gap=0.0):
    """Turned back fronts of a coat, laid over the edge where the cloth really ends."""
    n = 15
    zs = [button + .006 + (top - button - .006) * i / n for i in range(n + 1)]
    for s in (1, -1):
        rows = []
        for i, (z, g) in enumerate(zip(zs, edge_of(skin, s, zs))):
            t = i / n
            w = wide * (math.sin(math.pi * .5 * min(1, t / notch)) ** .8 if t <= notch else max(.34, .62 - (t - notch) * 1.1)) + .004
            at_ = [skin.front(s * (g + .006 + w * k), z + .008 * k, .0) for k in (0, .32, .72, 1)]
            last = None
            for k, p in enumerate(at_):                          # over a hole the lapel keeps its line
                at_[k] = p if p is not None and p.y < -.03 else (V((s * (g + .006 + w * (0, .32, .72, 1)[k]), last.y, z)) if last else None)
                last = at_[k] or last
            if at_[0] is None:
                continue
            b = at_[0]
            row = [b + V((-s * .010, .010, 0)), b + V((-s * .010, -.004, 0)), b + V((-s * .004, -.0085, 0))] + [p + V((0, -o, 0)) for p, o in zip(at_[1:], (.0100, .0085, .0060))] + [at_[3] + V((s * .0012, .003, 0))]
            rows.append(row if s > 0 else row[::-1])
        last_ = len(rows[0]) - 2
        ribbon(m, f"lapel{s}", rows, lambda i, q, s=s: mul(tone, .60 if (i == last_ if s > 0 else i == 0) else 1.06), strip)


def round_collar(m, skin, z, r, tone, high=.036, fall=.050, front=30, name="collar", strip="plaster", cy=.008, tip=0.0, squash=.95, ends=True):
    """Collar that is folded over, open in front. front: degrees from the middle where it starts. tip: how far the points reach down."""
    n = 26
    rows = []
    for i in range(n + 1):
        a = math.radians(-90 + front + (360 - 2 * front) * i / n)
        c, s = math.cos(a), math.sin(a)
        back = .5 + .5 * s                                       # 0 in front, 1 at the nape
        k = max(0, 1 - min(i, n - i) / 4.0)
        R = lambda q: V((c * (r + q), cy + s * (r + q) * squash, 0))
        out = R(fall * (.9 + .25 * k))
        if tip:
            zo = z + high * .05 - tip * k ** 1.4
            out = R(fall * .55 + .012 * k)
        else:
            h = skin.hit(V((out.x, out.y, z + .25)), (0, 0, -1))
            zo = min(max((h.z if h is not None else z - .03) + .005, z - .040), z + high * .5)
        lean = -.010 * (1 - back)
        rows.append([V((out.x, out.y, zo - .003)), V((out.x, out.y, zo + .002)), (R(fall * .52) if not tip else R(fall * .36)) + V((0, 0, z + high * (.74 + .1 * back))), R(.007) + V((0, 0, z + high * (1 + .12 * back) + lean)), R(-.001) + V((0, 0, z + high * (.98 + .12 * back) + lean)), R(-.004) + V((0, 0, z - .022))])
    for _ in range(2):                                           # the lower edge runs in one line
        for j in (0, 1):
            zz = [q[j].z for q in rows]
            for i in range(1, n):
                rows[i][j].z = (zz[i - 1] + 2 * zz[i] + zz[i + 1]) / 4
    cols = [[row[j] for row in rows] for j in range(6)]
    ribbon(m, name, cols, lambda i, q: tone, strip, smooth=60)
    if ends:                                                     # the two front edges
        for row, f in ((rows[0], 1), (rows[-1], -1)):
            with m.part(f"{name}.end{f}"):
                w = m.window(strip, 130, .1)
                q = [row[1], row[2], row[3], row[5]]
                q = q if f < 0 else q[::-1]
                m.face([V(p) for p in q], [w.uv(0, 0), w.uv(.02, 0), w.uv(.02, .02), w.uv(0, .02)], mul(tone, .8))


def sleeve_seam(m, skin, a, tone, k, s):
    """Where the sleeve is set in: the line around the armhole, felt for from inside."""
    c = V((s * (abs(a[0].x) - .012), a[0].y, a[0].z - .035))
    n = V((s, 0, .22)).normalized()
    u = V((-n.z * s, 0, abs(n.x)))
    rows = []
    for i in range(25):
        g = math.radians(-125 + 250 * i / 24)
        e = u * math.cos(g) + V((0, 1, 0)) * math.sin(g)
        p, q, _, d = skin.tree.ray_cast(c, e)
        ok = p is not None and d < k
        o = (e if ok and q.dot(e) < 0 else q) if ok else None
        rows.append([p + o * .0012 - n * .0013, p + o * .0012 + n * .0013] if ok else [None, None])
    good = [r for r in rows if r[0] is not None]
    if len(good) > 4:
        out = (good[2][0] - good[1][0]).cross(good[1][1] - good[1][0]).dot(good[1][0] - c)
        rows = rows if out < 0 else rows[::-1]
        ribbon(m, f"seam{s}", rows, mul(tone, .66))


def arms_w(el, er, wl, wr):
    """Arms of the woman: elbows and wrists left and right."""
    r = [.047, .041, .0345, .036, .0235]
    out = []
    for s, e, w in ((1, el, wl), (-1, er, wr)):
        a = V((s * .158, .006, 1.418))
        e, w = V(e), V(w)
        out.append(([a, a.lerp(e, .5) + V((s * .008, 0, .006)), e, e.lerp(w, .35) + V((s * .002, 0, 0)), w], r))
    return out


def sleeve(arm, upto, r0, r1, extra=0.0):
    """Cloth around an arm up to a share of its length (0 to 4 along the points), inside the shoulder at the start."""
    pts, _ = arm
    line = soft(pts, 6)
    k = int(round(upto * 6))
    q = line[:k + 1]
    n = len(q)
    return chain([p for p in q], [r0 + (r1 - r0) * i / (n - 1) for i in range(n)], k=1, n=18), q


def end_cut(q, r=.075, back=0.0):
    """The plane that cuts a sleeve off square at its end: only what belongs to the sleeve, not the side of the body next to it."""
    d = (q[-1] - q[-2]).normalized()
    p = q[-1] - d * back
    return (p, d, lambda c, p=p, d=d: (c - p).length < .14 and (c - p).dot(d) > -.03 and ((c - p) - d * (c - p).dot(d)).length < r + .012)


def scarf(m, z, tone, lay=.10):
    """A knitted scarf, twice around the neck, one long end in front."""
    s = []
    for h, r, y, k in ((.0, .088, -.016, 0), (.034, .080, -.006, 2.2)):
        ring = [(math.cos(TAU * i / 12 + k) * r, y + math.sin(TAU * i / 12 + k) * r * 1.02, z + h + .016 * math.sin(TAU * i / 12 + k) + .007 * math.sin(i * 2.1 + k)) for i in range(13)]
        s.append(chain(ring, [.026 + .004 * math.sin(i * 1.9 + k) for i in range(13)], n=12, k=2, flat=1.25, up=(0, 0, 1)))
    s.append(chain([(.030, -.106, z + .010), (.040, -.130, z - .055), (.048, -.150, z - .16), (.046, -.146, z - .30), (.052, -.138, z - .42)], [.030, .038, .046, .050, .054], n=16, k=4, flat=.36, up=(0, 1, 0)))
    s.append(chain([(-.006, -.102, z + .012), (-.014, -.124, z - .05), (-.026, -.142, z - .14), (-.032, -.140, z - .25)], [.028, .036, .044, .048], n=16, k=4, flat=.36, up=(0, 1, 0)))
    v, f = fuse(s, .0075, 3)
    a = np.arctan2(v[:, 1] + .01, v[:, 0])
    ring = v[:, 2] > z - .035                                    # folds along the scarf: lengthwise on the ends, around on the neck
    w = np.where(ring, np.sin(v[:, 2] * 420 + 2.0 * np.sin(a * 2)) * .0030 + np.sin(v[:, 2] * 250 + a * 3) * .002, np.sin(v[:, 0] * 260 + np.sin(v[:, 2] * 22) * 1.3) * .0034)
    from pieces.real_laden_tuch import normals_of
    v = v + normals_of(v, f) * w[:, None]
    put(m, "scarf", Skin((v, f), relief=.0025, base=10, polish=1).light(1100), tone, deep=.38)
    for cx, zz in ((.052, z - .42), (-.032, z - .25)):           # fringes
        for i in range(9):
            x = cx + (i - 4) * .0105
            with m.part(f"fringe{cx}{i}"):
                tube(m, [(x, -.138, zz + .012), (x + m.vary(.003), -.137, zz - .030), (x + m.vary(.006), -.134, zz - .062)], [.0036, .0030, .0022], 4, mul(tone, m.rng.uniform(.7, 1)), "plaster")


@model("rlFigure", "Schaufensterfigur", "Shop figure", "shop", [[.60, 1.78, .58], [.58, 1.78, .46], [.72, 1.84, .42], [.66, 1.78, .46]], axis="y", variants=4, tris=(1200, 9900))
def rl_figure(m, v):
    """0: summer dress with a belt, 1: blouse, long skirt and scarf, 2: man in shirt, tie and jacket, 3: open coat over pullover and jeans, hands in the pockets."""
    ease(m, .55, .14)
    own_size(m, "rlFigure", v)
    (dress, blouse, suit, coat)[v](m)


def shoes(m, legs, tone, heel, sole, shaft=0.0):
    for s, (a, _) in enumerate(legs):
        foot(m, f"shoe{s}", a[-1].x, a[-1].y, tone, heel, sole, shaft)


def dress(m):
    K = WOMAN
    arms = arms_w((.228, .026, 1.135), (-.232, .030, 1.135), (.262, -.045, .905), (-.270, -.060, .912))
    legs = legs_of(LEG_W, .075)
    body = fuse(body_of(K, arms, legs), .011, 5)
    c = hx("#7f93a8", .1)
    levels = [(.585, .345, .315, .325), (.80, .262, .235, .250), (1.00, .186, .150, .166), (1.10, .142, .104, .108), (1.16, .130, .093, .088), (1.24, .140, .099, .091), (1.31, .156, .107, .099), (1.38, .166, .103, .103), (1.43, .173, .084, .100), (1.47, .150, .068, .088), (1.50, .100, .056, .070)]
    sl = [sleeve(a, 1.05, .056, .071) for a in arms]
    g = fuse([shell(levels, 40, .030)] + [q[0] for q in sl], .0125, 5)
    g = cut(g, [((0, 0, .60), (0, 0, -1), None), ((0, -.075, 1.422), (0, -.62, .78), lambda p: p.z > 1.37 and abs(p.x) < .13), ((0, .05, 1.470), (0, .25, .97), lambda p: p.z > 1.43 and abs(p.x) < .13)] + [end_cut(q[1]) for q in sl])
    pin = lambda p: 1.0 if 1.125 < p.z < 1.185 and abs(p.x) < .16 else .9 if p.z > 1.42 and abs(p.x) < .17 else .12 if p.z > 1.185 and abs(p.x) < .17 else 0
    s = Skin(drape("kleid", g, body, pin, 75, .007, mass=.22, bending=.25, grow=.035, tension=12, self_=True), .0045)
    put(m, "dress", s.light(3000), c, deep=.30)
    flesh(m, "body", body, 2600, lambda p: 1.585 > p.z > 1.40 and abs(p.x) < .14 or abs(p.x) > .185 and .88 < p.z < 1.34 or p.z < .72 and p.z > .055)
    for (a, _), sd in zip(arms, (1, -1)):
        d = a[-1] - a[-2]
        flesh(m, f"hand{sd}", fuse(hand(a[-1], d + V((0, -.02, -.05)), (sd, -.25, 0), (-sd * .25, -1, 0)), .0036, 2), 420)
        sleeve_seam(m, s, a, c, .10, sd)
    neck(m, 1.585, at(K, 1.58)[0])
    n = 30                                                       # the belt lies on the cloth
    rows = []
    for z, off in ((1.137, .0005), (1.139, .004), (1.168, .004), (1.170, .0005)):
        rows.append([s.round(z, TAU * i / n, off) for i in range(n + 1)])
    belt = hx("#8a5a3c", .1)
    ribbon(m, "belt", rows, belt, "paint", 30, 40)
    p = s.front(.0, 1.1535, .007)
    with m.part("buckle"):
        for a in ((-.019, -.015, -.017, .017), (.015, .019, -.017, .017), (-.017, .017, .013, .017), (-.017, .017, -.017, -.013)):
            solid(m, p.x + a[0], p.x + a[1], p.y - .002, p.y + .003, p.z + a[2], p.z + a[3], .001, BRASS)
    shoes(m, legs, hx("#9a7452"), .045, hx("#5a4636"))
    plate(m)


def blouse(m):
    K = WOMAN
    arms = arms_w((.232, .028, 1.135), (-.240, .040, 1.145), (.268, -.055, .910), (-.222, -.165, 1.055))
    legs = legs_of(LEG_W, -.03)
    body = fuse(body_of(K, arms, legs), .011, 5)
    c, k = hx("#e4dccb"), hx("#86604e")
    sl = [sleeve(a, 3.86, .061, .043) for a in arms]
    lv = [(1.06, .170, .125, .130), (1.14, .158, .112, .108), (1.24, .162, .112, .106), (1.32, .170, .118, .110), (1.39, .176, .108, .112), (1.44, .178, .084, .104), (1.48, .148, .068, .088), (1.515, .078, .058, .066)]
    g = fuse([shell(lv, 36, .028)] + [q[0] for q in sl], .0120, 4)
    g = cut(g, [((0, 0, 1.085), (0, 0, -1), lambda p: abs(p.x) < .175 and p.y > -.14), ((0, 0, 1.495), (0, -.25, .97), lambda p: p.z > 1.44 and abs(p.x) < .12)] + [end_cut(q[1]) for q in sl])
    pin = lambda p: 1.0 if (p.z > 1.445 or p.z < 1.125) and abs(p.x) < .165 and p.y > -.13 else 0
    s = Skin(drape("bluse", g, body, pin, 60, .006, mass=.18, bending=.2, grow=.055, tension=12), .0040)
    put(m, "blouse", s.light(2300), c, deep=.24)
    sk = [(.30, .268, .245, .250), (.60, .232, .205, .218), (.85, .205, .160, .182), (.98, .192, .128, .152), (1.07, .162, .108, .112), (1.13, .138, .097, .095), (1.17, .132, .093, .090)]
    g = cut(fuse([shell(sk, 40)], .0130, 3), [((0, 0, .325), (0, 0, -1), None), ((0, 0, 1.150), (0, 0, 1), None)])
    t = Skin(drape("rock", g, body, lambda p: 1.0 if p.z > 1.115 else 0, 70, .008, mass=.35, bending=.5, grow=.03, tension=15, self_=True), .0055)
    put(m, "skirt", t.light(1500), k, "cloth", 130, deep=.36)
    n = 30
    ribbon(m, "band", [[t.round(z, TAU * i / n, o) for i in range(n + 1)] for z, o in ((1.112, .001), (1.113, .006), (1.146, .008), (1.149, .001))], mul(k, .85), "cloth")
    for i, (a, r) in enumerate(legs):                            # boots up to the calf
        flesh(m, f"shaft{i}", fuse([chain(a, r, grow=.010)], .010, 3), 420, lambda p: .075 < p.z < .46, hx("#4a3428"))
    for (a, _), sd in zip(arms, (1, -1)):
        d = a[-1] - a[-2]
        flesh(m, f"hand{sd}", fuse(hand(a[-1], d + V((0, -.01, -.05)) if sd > 0 else d + V((.03, -.02, -.05)), (sd, -.25, 0) if sd > 0 else (-.8, -.2, .6), (-sd * .25, -1, 0) if sd > 0 else (.2, -.3, 1)), .0036, 2), 420)
        sleeve_seam(m, s, a, c, .10, sd)
        e = (a[-1] - a[-2]).normalized()                         # cuffs
        q = a[-1] - e * .045
        u = e.cross(V((0, 1, 0))).normalized()
        w = u.cross(e)
        ring = lambda h, r: [q + e * h + (u * math.cos(TAU * i / 14) + w * math.sin(TAU * i / 14)) * r for i in range(15)]
        rows = [ring(h, r) for h, r in ((.050, .030), (.050, .0375), (.003, .0385), (.001, .034))]
        ribbon(m, f"cuff{sd}", rows if (rows[1][1] - rows[1][0]).cross(rows[2][0] - rows[1][0]).dot(rows[1][0] - q) > 0 else [r[::-1] for r in rows], c)
    with m.part("placket"):
        pass
    rows = [[s.front(x, 1.14 + .30 * i / 10, .0022) for x in (-.013, .013)] for i in range(11)]
    ribbon(m, "facing", rows, mul(c, 1.03))
    buttons(m, s, 0, [1.17 + .062 * i for i in range(4)], .0055, hx("#8a7a62"))
    flesh(m, "nape", body, 2600, lambda p: 1.50 < p.z < 1.588)
    neck(m, 1.588, at(K, 1.58)[0])
    scarf(m, 1.490, hx("#8a5148"))
    a = arms[1][0]
    p = a[-2].lerp(a[-1], .45)
    bag_on(m, (p.x, p.y, p.z - .345), hx("#6b4c38"), 1.0)
    shoes(m, legs, hx("#4a3428"), .03, COAL)
    plate(m)


def arms_m():
    r = [.056, .051, .043, .043, .029]
    out = []
    for s in (1, -1):
        a, e, w = V((s * .166, .008, 1.436)), V((s * .268, .030, 1.150)), V((s * .288, -.050, .905))
        out.append(([a, a.lerp(e, .5) + V((s * .012, 0, .008)), e, e.lerp(w, .35) + V((s * .002, 0, 0)), w], r))
    return out


def pants(m, name, K, legs, body, tone, grow, hem, waist, strip="plaster", crease=False):
    s = [shell([(.815, .030, .045, .060), (.84, .095, .078, .100), (.875, .145, .102, .128)] + [(z, w + grow, f + grow, b + grow) for z in (.93, .97, 1.02, waist + .03) for w, f, b in [at(K, max(z, .93))]])]
    for a, r in legs:
        q = [V(p) for p in a[:-1]] + [V((a[-1].x, a[-1].y - .006, .070)), V((a[-1].x, a[-1].y - .008, .02))]
        s.append(chain(q, [r[0] + grow + .004, r[1] + grow + .004, hem + .004, hem, hem, hem + .002, hem + .004], k=3, n=20))
    g = fuse(s, .0125, 9)
    g = cut(g, [((0, 0, .045), (0, 0, -1), None), ((0, 0, waist), (0, 0, 1), None)])
    v, f = drape(name, g, body, lambda p: 1.0 if p.z > waist - .06 else 0, 60, .006, mass=.35, bending=.7, grow=.045, tension=18)
    flat = smoothed(v, f, 90, .5)                                # the seat hangs smooth: no dents where the legs meet
    k = np.clip((.125 - np.abs(v[:, 0])) / .05, 0, 1) * np.clip((v[:, 2] - .74) / .07, 0, 1) * np.clip((waist - .01 - v[:, 2]) / .05, 0, 1)
    v = v + (flat - v) * k[:, None]
    v, f = cut((v, f), [((0, 0, .082), (0, 0, -1), None)])       # a clean hem
    t = Skin((v, f), .0045)
    t.h = np.where((np.abs(t.v[:, 0]) < .11) & (t.v[:, 2] > .74), np.clip(t.h, -.25, .4), t.h)
    def col(p):
        return tone
    put(m, name, t.light(1900), col, strip, deep=.34)
    return t


def suit(m):
    K = MAN
    arms = arms_m()
    legs = legs_of(LEG_M, .07)
    body = fuse(body_of(K, arms, legs), .0115, 5)
    shirt, cloth, trous, tie = hx("#dfe3e6"), hx("#45505e"), hx("#a3937a"), hx("#6f3038")
    pants(m, "hose", K, legs, body, trous, .016, .084, 1.08)
    sh = Skin(fuse([shell([(1.02, .170, .112, .116), (1.15, .162, .110, .104), (1.28, .180, .120, .108), (1.38, .192, .117, .112), (1.45, .190, .090, .104), (1.50, .130, .070, .084), (1.535, .066, .060, .064), (1.565, .060, .056, .060)], 30)], .012, 3))
    put(m, "shirt", sh.light(420, lambda p: abs(p.x) < .125 and p.y < .03 and p.z > 1.06), shirt)
    neck(m, 1.600, at(K, 1.58)[0] * .97)
    flesh(m, "nape", body, 2600, lambda p: 1.53 < p.z < 1.60)
    round_collar(m, sh, 1.545, at(K, 1.55)[0] + .003, shirt, .026, .030, 11, "shirtcollar", cy=.004, tip=.034)
    gap = lambda z: .004 + .066 * max(0, (z - 1.155) / .35) ** .85 if z > 1.155 else .004 + .060 * ((1.155 - z) / .30) ** 1.5
    sl = [sleeve(a, 3.80, .069, .052) for a in arms]
    lv = [(.80, .205, .145, .165), (.90, .208, .146, .168), (1.00, .200, .143, .156), (1.12, .184, .135, .130), (1.20, .186, .137, .124), (1.32, .204, .142, .128), (1.40, .212, .130, .132), (1.45, .198, .108, .122), (1.495, .150, .088, .104), (1.540, .088, .074, .084)]
    g = fuse([shell(lv, 40)] + [q[0] for q in sl], .0125, 4)
    knots = [.80, .95, 1.05, 1.155, 1.25, 1.35, 1.45, 1.56]
    planes = [((0, 0, .835), (0, 0, -1), lambda p: abs(p.x) < .235 and p.y > -.17), ((0, .01, 1.522), (0, -.15, .99), lambda p: p.z > 1.48 and abs(p.x) < .12)] + [end_cut(q[1]) for q in sl]
    g = cut(g, planes)
    g = opening(g, gap, knots)
    pin = lambda p: 1.0 if p.z > 1.44 and abs(p.x) < .19 else .7 if abs(p.z - 1.155) < .02 and abs(p.x) < .03 and p.y < 0 else .05 if p.z > 1.20 and abs(p.x) < .19 else 0
    s = Skin(drape("jacke", g, body, pin, 65, .010, mass=.45, bending=1.6, grow=.035, tension=22), .0050)
    near = lambda p: p.y < 0 and abs(p.x) < .13 and (p.z < 1.20 or p.z > 1.16) or p.z < .90
    put(m, "jacket", s.light(3000), cloth, "cloth", 130, deep=.34, inside=near)
    lapels(m, s, gap, 1.165, 1.475, cloth, .082, .74, "cloth")
    round_collar(m, s, 1.515, .074, cloth, .040, .046, 36, strip="cloth", cy=.010)
    for z in (1.155, 1.065):
        buttons(m, s, .004 + (.012 if z < 1.1 else 0) + gap(z), [z], .0095, hx("#2c2622"), f"button{z}")
    for sd, (a, _) in zip((1, -1), arms):
        sleeve_seam(m, s, a, cloth, .12, sd)
        flesh(m, f"hand{sd}", fuse(hand(a[-1] + V((0, -.006, -.012)), a[-1] - a[-2] + V((0, 0, -.06)), (sd, -.3, 0), (-sd * .3, -1, 0), 1.10), .0040, 2), 420)
        rows = [[s.front(sd * x, z + (x - .13) * .10, o) for x in ((.085, .115, .145, .172) if sd > 0 else (.172, .145, .115, .085))] for z, o in ((.955, .0005), (.956, .0065), (.998, .0055), (1.001, .0005))]
        ribbon(m, f"pocket{sd}", rows, mul(cloth, .96), "cloth")
    rows = [[s.front(x, z + (x - .11) * .1, o) for x in (.088, .110, .132)] for z, o in ((1.345, .0005), (1.346, .004), (1.362, .004), (1.3635, .0005))]
    ribbon(m, "breast", rows, mul(cloth, .95), "cloth")
    # the tie: knot and blade
    rows = []
    for i in range(12):
        t = i / 11
        z = 1.512 - .375 * t
        w = .016 - .004 * math.sin(math.pi * min(1, t * 6)) + .024 * t
        f = sh.front(0, z, .010)
        e = [sh.front(x, z, .005) for x in (-w, w)]
        rows.append([e[0], V((-w * .45, f.y, z)), V((w * .45, f.y, z)), e[1]] if f is not None and None not in e else [None] * 4)
    ribbon(m, "tie", rows[::-1], lambda i, q: mul(tie, 1 + .22 * (int((q[0].z + q[0].x * .6) / .022) % 2)), "plaster")
    with m.part("knot"):
        p = sh.front(0, 1.522, .0)
        o = [[V((p.x + x * w, p.y - .001 - .014 * d, p.z + h)) for x, d in ((-1, .1), (-.6, .9), (.6, .9), (1, .1))] for h, w in ((-.018, .0115), (-.004, .0165), (.014, .0185))]
        m.loft(o, "plaster", 130, tone=mul(tie, .95), smooth=60, closed=False)
    shoes(m, legs, hx("#5a3c28"), .018, hx("#2c211a"))
    plate(m)


def opening(mesh, gap, zs):
    """Cuts the front open along a curve: gap(z) on both sides of the middle."""
    planes = []
    for a, b in zip(zs, zs[1:]):
        ga, gb = gap(a), gap(b)
        for s in (1, -1):
            d = V((s * (gb - ga), 0, b - a)).normalized()
            n = V((-s * d.z, 0, s * d.x)) if True else None
            planes.append((V((s * ga, 0, a)), n, lambda p, a=a, b=b, s=s: a <= p.z < b and p.y < -.02 and 0 <= p.x * s < .14))
    return cut(mesh, planes)


def coat(m):
    K = WOMAN
    arms = arms_w((.292, .085, 1.180), (-.292, .085, 1.180), (.196, -.090, 1.000), (-.196, -.090, 1.000))
    legs = legs_of(LEG_W, .085)
    body = fuse(body_of(K, arms, legs), .011, 5)
    knit, wool, jeans = hx("#ddd5c2"), hx("#b0946f"), hx("#5a6b80")
    pants(m, "jeans", K, legs, body, jeans, .010, .066, 1.05)
    kn = [(.92, .200, .128, .156), (1.05, .172, .116, .120), (1.15, .152, .108, .102), (1.24, .154, .108, .100), (1.32, .164, .114, .104), (1.40, .172, .098, .106), (1.45, .164, .078, .094), (1.49, .104, .062, .076), (1.52, .066, .058, .064), (1.56, .060, .055, .059)]
    g = cut(fuse([shell(kn, 36, .028)], .0115, 3), [((0, 0, .945), (0, 0, -1), None), ((0, 0, 1.535), (0, 0, 1), None)])
    kk = Skin(drape("strick", g, body, lambda p: 1.0 if p.z > 1.44 else 0, 45, .007, mass=.3, bending=.5, grow=.05, tension=10), .0040)
    put(m, "knit", kk.light(900, lambda p: p.y < .05), knit, deep=.24)
    r = at(K, 1.56)[0]
    with m.part("rollneck"):
        turned(m, [(r + .010, 1.512), (r + .013, 1.535), (r + .014, 1.556), (r + .011, 1.574), (r + .005, 1.580), (r - .002, 1.574), (r - .002, 1.560)], 26, lambda i, j: mul(knit, (.9, 1.0)[j % 2] * (.8 if i == 0 else 1)), "plaster", 60, (0, .004))
    flesh(m, "nape", body, 2600, lambda p: 1.56 < p.z < 1.592)
    neck(m, 1.592, at(K, 1.58)[0])
    gap = lambda z: .038 + .020 * max(0, (z - 1.25) / .25) + .045 * max(0, (1.25 - z) / .70) ** 1.2
    sl = [sleeve(a, 3.96, .068, .056) for a in arms]
    lv = [(.50, .268, .215, .235), (.72, .246, .196, .215), (.90, .226, .170, .192), (1.02, .206, .150, .164), (1.15, .182, .134, .130), (1.28, .182, .134, .120), (1.37, .194, .130, .124), (1.43, .196, .106, .116), (1.48, .158, .088, .100), (1.515, .088, .072, .080)]
    g = fuse([shell(lv, 42)] + [q[0] for q in sl], .0130, 4)
    g = cut(g, [((0, 0, .525), (0, 0, -1), None), ((0, .01, 1.498), (0, -.15, .99), lambda p: p.z > 1.46 and abs(p.x) < .12)])
    g = opening(g, gap, [.50, .65, .80, .95, 1.10, 1.25, 1.38, 1.55])
    pin = lambda p: 1.0 if p.z > 1.43 and abs(p.x) < .17 else .8 if abs(abs(p.x) - .19) < .05 and abs(p.z - .985) < .035 and p.y < -.05 else .04 if p.z > 1.25 and abs(p.x) < .17 else 0
    s = Skin(drape("mantel", g, body, pin, 70, .012, mass=.5, bending=1.2, grow=.03, tension=20), .0055)
    put(m, "coat", s.light(3000), wool, "cloth", 130, deep=.36, inside=lambda p: p.y < .02 and abs(p.x) < .16 or p.z < .66)
    lapels(m, s, gap, 1.13, 1.455, wool, .084, .72, "cloth")
    round_collar(m, s, 1.492, .078, wool, .046, .052, 40, strip="cloth", cy=.008)
    for sd in (1, -1):
        sleeve_seam(m, s, arms[0 if sd > 0 else 1][0], wool, .11, sd)
        rows = [[s.front(sd * (.118 + .012 * i + k), .940 + .0185 * i * 1.0, o) for k, o in ((-.014, .0005), (-.013, .007), (.011, .0075), (.013, .0005))] for i in range(6)]
        ribbon(m, f"pocket{sd}", rows if sd > 0 else [r[::-1] for r in rows], mul(wool, 1.0), "cloth")
    for z in (.90, 1.02, 1.14):
        buttons(m, s, gap(z) + .022, [z], .0125, hx("#4a3524"), f"button{z}")
    shoes(m, legs, hx("#e6e2da"), .012, hx("#d8d4ca"))
    plate(m)

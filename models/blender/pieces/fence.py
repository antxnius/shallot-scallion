# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Fences and gates: posts, rails, pointed logs, the field gate and rope lashings."""

import math

from toolkit.craft import circle, lashing, nail, pole, timber
from toolkit.finish import model
from toolkit.model import TAU, V

DAMP = (.20, (.62, .60, .52))   # earth and splashing rain on the lowest 20 cm


@model("post", "Pfosten", "Post", "timber", [.14, 1.3, .14], axis="y", variants=3, collider="box", tris=(30, 150))
def post(m, v):
    m.grime = (.30, (.55, .53, .47))
    if v == 0:
        # hewn square with the axe, top cut slanting so that rain runs off
        outline = [(.063, -.036), (.063, .040), (.034, .062), (-.036, .060), (-.065, .036), (-.064, -.040), (-.030, -.062), (.036, -.060)]
        rings = []
        for z, k, dx, dy in ((0, 1.06, 0, 0), (.16, 1.03, .001, 0), (.62, 1.0, .006, -.003), (1.06, .96, .002, .003), (1.22, .95, 0, .004)):
            rings.append([V((x * k + dx, y * k + dy, z + (.08 * (1 - (x * .5 + y + .09) / .18) if z > 1.2 else 0))) for x, y in outline])
        broad = {0, 2, 4, 6}
        for sides, tone in ((broad, .86), ({1, 3, 5, 7}, 1.0)):
            m.loft(rings, "wood", 90, tone=tone, free=True, skip=set(range(8)) - sides)
        m.cap(rings[-1], off=(.01, .015), density=160)
        m.cap(rings[0][::-1], density=160)
    elif v == 1:
        # a young trunk without its bark, pointed with four strokes of the axe
        rings = []
        for z, r, dx, dy in ((0, .074, 0, 0), (.14, .072, 0, 0), (.55, .069, -.007, .004), (.98, .065, .003, .002), (1.12, .064, .004, 0)):
            rings.append([V((x + dx, y + dy, z + (.030 * math.cos(j * math.pi) if z > 1.1 else 0))) for j, (x, y) in enumerate(circle(8, r))])
        m.loft(rings, "wood", 90, tone=.95)
        tip = [V((.006 + x, y, 1.3 - .012 * abs(x) * 40)) for x, y in circle(4, .013, 0)]
        w = m.window("fresh", 150, .10)
        last = rings[-1]
        for q in range(4):          # flat cuts, wood still pale
            a, b, c = last[q * 2], last[(q * 2 + 1) % 8], last[(q * 2 + 2) % 8]
            m.flat([a, b, c, tip[(q + 1) % 4]], w, .86, along=(0, 0, 1))
            m.flat([a, tip[(q + 1) % 4], tip[q]], w, .80, along=(0, 0, 1))
        m.cap(tip, density=160, tone=.8, fresh=True)
        m.cap(rings[0][::-1], density=160)
    else:
        # split from a thick log: two flat cleft faces, bark still on the round side
        outline = [(.062, -.010), (.050, .036), (.018, .062), (-.026, .058), (-.064, .010), (-.020, -.060), (.016, -.064)]
        rings = []
        for z, k, dx, dy in ((0, 1.05, 0, 0), (.18, 1.02, .002, 0), (.55, 1.0, -.005, .004), (.95, .95, .004, .002), (1.27, .92, .008, -.002)):
            rings.append([V((x * k + dx, y * k + dy, z + (.03 * x / .06 if z > 1.2 else 0))) for x, y in outline])
        bark = {0, 1, 2}
        m.loft(rings, "barkFine", 90, skip=set(range(7)) - bark, tone=.90)
        m.loft(rings, "wood", 90, skip=bark, free=True, tone=.92)
        m.cap(rings[-1], off=(-.02, -.04), density=160)
        m.cap(rings[0][::-1], off=(-.02, .04), density=160)


@model("rail", "Spaltstange", "Split rail", "timber", [2.2, .1, .07], variants=3, tris=(30, 150))
def rail(m, v):
    # Split with wedges out of a straight log. The ends are thinned to fit into the holes of the posts.
    # Bark is only left as a narrow strip on the underside, and not on every rail.
    m.ground = False
    outline = [
        [(.030, -.028), (.034, .012), (.006, .046), (-.030, .022), (-.030, -.034)],
        [(.032, -.030), (.030, .030), (-.004, .042), (-.032, .020), (-.026, -.036)],
        [(.026, -.034), (.034, -.004), (.024, .038), (-.024, .042), (-.032, -.018), (-.008, -.040)],
    ][v]
    spine = [
        [(-1.1, .55, .60, 0, -.004), (-.92, .92, .95, 0, 0), (-.35, 1.0, 1.02, .006, .007), (.30, 1.0, 1.0, -.004, .009), (.90, .9, .92, .003, -.002), (1.1, .52, .58, 0, -.006)],
        [(-1.1, .56, .55, 0, .008), (-.90, .95, .9, 0, .005), (-.25, 1.0, 1.0, -.007, -.008), (.42, .98, 1.02, .003, -.006), (.93, .9, .95, 0, .004), (1.1, .5, .56, 0, .010)],
        [(-1.1, .52, .56, 0, .002), (-.94, .9, .94, 0, .003), (-.45, 1.0, .98, .004, -.004), (.15, 1.0, 1.0, .007, .002), (.88, .92, .95, 0, .006), (1.1, .54, .55, 0, .003)],
    ][v]
    n = len(outline)
    rings = [[V((x, y * a * .97 + dy, z * b * 1.13 + dz)) for y, z in outline] for x, a, b, dy, dz in spine]
    bark = ({4}, set(), {4, 5})[v]
    if bark:
        m.loft(rings, "barkFine", 90, skip=set(range(n)) - bark, tone=.85, free=True)
    m.loft(rings, "wood", 90, skip=bark, free=True, tone=lambda i, j: .97 if i in (0, 5) else (.90, .95, .86)[v])
    m.cap(rings[0][::-1], off=(.05, 0), density=160)
    m.cap(rings[-1], off=(.05, 0), density=160)


@model("stake", "Spitzpfahl", "Pointed log", "timber", [.24, 2.8, .24], axis="y", variants=3, collider="box", tris=(40, 150))
def stake(m, v):
    # 0 fresh point, 1 longer point gone grey, 2 point off the middle, bark gone from one side
    m.grime = (.45, (.55, .53, .47))
    n = 8
    lean = ((.012, -.008), (-.010, .012), (.008, .010))[v]
    tx, ty = ((0, 0), (0, 0), (.034, -.012))[v]
    k = [1 + m.vary(.05) for _ in range(n)]
    base = (2.34, 2.42, 2.28)[v]
    rings = []
    for z, r in ((0, .118), (.35, .114), (1.25, .110), (2.0, .104), (base, .101)):
        s = math.sin(z / 2.8 * math.pi)
        # where the axe took the bark off, the border runs up and down
        rings.append([V((x * k[j] + lean[0] * s, y * k[j] + lean[1] * s, z + ((-.07 if j % 2 else .05) if z == base else 0))) for j, (x, y) in enumerate(circle(n, r))])
    bare = {5, 6} if v == 2 else set()
    m.loft(rings, "bark", 80, tone=(.95, .88, .92)[v], skip=bare)
    if bare:
        m.loft(rings, "wood", 80, tone=.92, skip=set(range(n)) - bare)
    # four long cuts make the point; it is blunt so that it lasts
    tip = [V((x + tx, y + ty, 2.78)) for x, y in circle(n, .030)]
    cut = "wood" if v == 1 else "fresh"
    m.loft([rings[-1], tip], cut, 90, free=True, tone=lambda i, j: ((.78, .80, .82), (.90, .90, .90), (.70, .77, .84))[v] if j % 2 else ((.88, .90, .92), (.96, .96, .96), (.78, .86, .95))[v])
    m.cap(tip, density=160, tone=.85, fresh=v != 1)
    m.cap(rings[0][::-1])


@model("gate", "Gattertor", "Field gate", "timber", [[1.4, 1.1, .1], [.95, 1.1, .1]], variants=2, collider="box", tris=(100, 700))
def gate(m, v):
    # Hinge side left (-X). Two forged straps grip the heel; their eyes drop onto iron hooks in the
    # gate post, so the gate can be lifted off. Rails go through the uprights and are pegged. The
    # brace carries the free end: it leans from the foot of the hinge side up to the top rail.
    # At the head a wooden bar slides through the upright into a hole in the other post.
    m.reach = .3
    half = (.70, .475)[v]
    xh, xl, xs = -half + .078, half - .068, half - .250         # heel, head and the small upright of the bar
    with m.part("heel"):
        timber(m, (xh, 0, 0), (xh, 0, 1.1), .085, .080, up=(0, -1, 0), parts=2, tone=.95)
    with m.part("head"):
        timber(m, (xl, 0, .03), (xl, 0, 1.04), .068, .074, up=(0, -1, 0), parts=2, tone=.92)
    for i, (z, h) in enumerate(((.18, .105), (.43, .085), (.68, .090), (.95, .095))):
        a, b = V((xh - .045, 0, z + m.vary(.008))), V((xl + .036, 0, z + m.vary(.008)))
        tone = .90 - .06 * (i % 2)
        if i == 3:
            tone = lambda t: .80 if t < .70 else 1.0            # hands grip the top rail near the head
        with m.part(f"rail.{i}"):
            timber(m, a, b, .030, h, chamfer=.008, parts=6 if i == 3 else 2, tone=tone, bow=(0, m.vary(.008)), off=(0, .1))
        for x, up in ((xh, "heel"), (xl, "head")):
            with m.part(f"peg.{i}.{up}"):
                front = -.040 if up == "heel" else -.037
                pole(m, [(x + .008, front + .01, z), (x + .008, front - .006, z)], .010, "fresh", 150, sides=4, caps=(False, True), tone=.85)
    foot, tip = V((xh + .040, -.0275, .10)), V((xl - .040, -.0275, .99))
    with m.part("brace"):
        timber(m, foot, tip, .024, .080, up=(0, 0, 1), chamfer=.007, parts=2, tone=.86, off=(0, .1), slant=(-.028, -.028))
    for k, z in enumerate((.183, .43, .68, .95)):
        with m.part(f"nail.{k}"):
            nail(m, foot.lerp(tip, (z - .10) / .89) + V((0, -.012, 0)), (0, -1, 0), .012)
    # the bar: runs between the two upper rails, in the plane of the gate
    with m.part("upright"):
        timber(m, (xs, .002, .70), (xs, .002, .93), .026, .055, up=(1, 0, 0), chamfer=0, tone=.84, ends=(False, False))
    with m.part("bar"):
        timber(m, (xs - .07, .002, .805), (half, .002, .805), .020, .042, chamfer=.006, parts=3, tone=lambda t: .98 if .2 < t < .9 else .86)
    with m.part("knob"):
        pole(m, [(xs + .085, -.004, .805), (xs + .085, -.046, .805)], [.011, .013], "fresh", 150, sides=6, caps=(False, True), tone=.80)
    for i, z in enumerate((.30, .815)):
        with m.part(f"strap.{i}"):
            front, back, end = -.0405, .0405, xh + .038
            t = .006
            path = [V((end, front, z)), V((xh - .046, front, z)), V((xh - .046, back, z)), V((end, back, z))]
            out = [V((0, -1, 0)), V((-1, -1, 0)), V((-1, 1, 0)), V((0, 1, 0))]
            w = m.window("iron", 150, .05)
            run = 0
            for (p, o), (q, u) in zip(zip(path, out), zip(path[1:], out[1:])):
                h = V((0, 0, .019))
                a, b = p + o * t, q + u * t
                long = (q - p).length
                m.face([a + h, b + h, b - h, a - h], [w.uv(run, 0), w.uv(run + long, 0), w.uv(run + long, .038), w.uv(run, .038)])
                m.face([p + h, q + h, b + h, a + h], [w.uv(run, 0), w.uv(run + long, 0), w.uv(run + long, t), w.uv(run, t)])
                m.face([a - h, b - h, q - h, p - h], [w.uv(run, 0), w.uv(run + long, 0), w.uv(run + long, t), w.uv(run, t)], .7)
                run += long
            for y, s in ((front, -1), (back, 1)):
                pts = [V((end, y, z - .019)), V((end, y, z + .019)), V((end, y + s * t, z + .019)), V((end, y + s * t, z - .019))]
                m.flat(pts if s < 0 else pts[::-1], w)
        with m.part(f"nail.s{i}"):
            nail(m, (xh + .016, front - t, z), (0, -1, 0), .010, "ironWorn", .75)
        with m.part(f"eye.{i}"):
            pole(m, [(xh - .062, 0, z - .026), (xh - .062, 0, z + .026)], .016, "iron", 150, sides=6, cap="iron")
    m.joint("rail.*", "h*")
    m.joint("peg.*", "h*")
    m.joint("brace", "h*")          # let into both uprights
    m.joint("upright", "rail.*")
    m.joint("bar", "head")
    m.joint("bar", "upright")
    m.joint("knob", "bar")
    m.joint("eye.*", "*")
    m.joint("strap.*", "*")
    m.joint("nail.*", "brace")


@model("ropeCoil", "Seilwicklung", "Rope lashing", "misc", [.18, .12, .18], axis="y", tris=(60, 400))
def rope_coil(m, v):
    # Four tight turns on a post 14 to 15 cm thick, held by a fifth that runs slanting over them.
    m.ground = False
    lashing(m, (0, 0, .07), (0, 0, 1), (.067, .067), turns=4, thick=.0132, tail=.056, cross=True)

# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""What stands on fields."""

import math

from toolkit.craft import circle, lashing, pole, tuft_on
from toolkit.finish import model
from toolkit.model import TAU, V


@model("haystack", "Heuschober", "Haystack", "goods", [3.0, 3.3, 3.0], axis="y", variants=2, collider="box", tris=(300, 3000))
def haystack(m, v):
    # Hay trodden down around a pole, on a bed of logs so that it stays dry, combed downwards so that
    # rain runs off. Two straw ropes with billets of wood at their ends lie over the top and hold it
    # in the wind. It has settled: it leans, one side sags, the weather side is flat.
    # 0 is whole. From 1 somebody has cut off the front right with the hay knife, straight down from
    # the roof to the ground, slab by slab. In the cut the layers lie flat, as they were trodden down.
    m.reach = .35
    m.shade = .85
    outline = [(.13, 1.30), (.30, 1.37), (.85, 1.41), (1.35, 1.37), (1.90, 1.22), (2.30, 1.02), (2.66, .76), (2.92, .47), (3.10, .17)]

    def radius(a, z):
        for (z0, r0), (z1, r1) in zip(outline, outline[1:]):
            if z <= z1 + 1e-6:
                r = r0 + (r1 - r0) * max(0, z - z0) / (z1 - z0)
                break
        body = math.sin(min(1, z / 3.1) * math.pi) ** .6
        r *= 1 + body * (.035 * math.sin(2 * a + .6) + .022 * math.sin(3 * a + 2.1))
        sag = max(0, math.cos(a - 3.5))                         # low and fat on this side
        r *= 1 + sag * (.07 * max(0, 1 - (z / 1.6) ** 2) - .05 * max(0, 1 - ((z - 2.2) / .7) ** 2))
        flat = max(0, math.cos(a - 1.9)) ** 3                   # wind and rain have pressed the shoulder in
        return r * (1 - flat * .11 * max(0, 1 - ((z - 1.9) / 1.2) ** 2))

    def lean(z):
        return V((-.13 * (z / 3.1) ** 1.4, .03 * (z / 3.1) ** 1.4, 0))

    def on(a, z, out=0.0):
        r = radius(a, z) + out
        return V((math.cos(a) * r, math.sin(a) * r, z)) + lean(z)

    # The cut is one upright plane, `near` metres from the middle.
    middle, near, half = math.radians(-46), .42, math.radians(71)
    a0, a1 = middle - half, middle + half
    n, inner = (13, 10) if v else (22, 0)                       # flat sides outside the cut and across it
    angles = [a1 + (TAU - 2 * half) * k / n for k in range(n + 1)] + [a0 + 2 * half * k / inner for k in range(1, inner)] if v else [TAU * k / n for k in range(n)]
    size = len(angles)
    in_cut = set(range(n, size))

    def cut_height(a):
        """Where the plane of the cut comes out of the roof of the stack."""
        want, low, high = near / math.cos(a - middle), 1.4, 3.05
        for _ in range(30):
            z = (low + high) / 2
            low, high = (z, high) if radius(a, z) > want else (low, z)
        return z

    lip = 1.90
    levels = [.13, .30, .85, 1.35, lip, 2.30, 2.66, 2.92, 3.10]
    rings = []
    for i, z in enumerate(levels):
        ring = []
        for k, a in enumerate(angles):
            at, back = z, 0
            a = (a + math.pi) % TAU - math.pi
            if v and (k >= n or k in (0, 1, n - 1)):            # the two next to the cut lead over to it
                if z >= lip:
                    e = cut_height(a) if k >= n or k == 0 else 1.74
                    at = e + (z - lip) / (levels[-1] - lip) * (levels[-1] - e)
                elif k > n:                                     # the knife leaves it nearly flat
                    back = min(0, near / math.cos(a - middle) - radius(a, z) + m.vary(.025))
            elif i < len(levels) - 1:                           # courses of hay do not end in level lines
                at = z + (.09 if k % 2 else -.09) * (1 if i % 2 else -1) * (.6 if i > 5 else 1) + m.vary(.03)
            if i == 0:
                at = z + m.vary(.03) + .06                      # frayed lower edge
            ring.append(on(a, at, back))
        rings.append(ring)
    with m.part("hay"):
        def outside(i, j):                                      # bleached by the sun on top, damp below
            t = (.60, .82, .93, .96, .98, 1.0, 1.0, 1.0, .9)[i]
            return (t, t * .97, t * .90)
        low = levels.index(lip)
        m.loft(rings[:low + 1], "hay", 72, skip=in_cut, smooth=40, tone=outside, true=True)
        m.loft(rings[low:], "hay", 72, smooth=40, tone=lambda i, j: outside(i + low, j), true=True)
        m.cap(rings[0][::-1], "hay", 64, .5)
        m.cap(rings[-1], "hay", 72)
        if v:                                                   # still a little green inside
            wall = rings[:low]
            for f in (1 / 3, 2 / 3, 1):                         # the upper part is taller than the strip
                wall.append([p.lerp(q, f) + (V((0, 0, m.vary(.03))) if f < 1 and k > n else V()) for k, (p, q) in enumerate(zip(rings[low - 1], rings[low]))])
            m.loft(wall, "hay", 72, grain="around", skip=set(range(size)) - in_cut, true=True,
                   tone=lambda i, j: ((.58, .60, .50), (.80, .82, .68), (.92, .94, .79), (.90, .91, .76), (.94, .95, .80), (.92, .93, .78), (.84, .85, .72))[i])
    if v:                                                       # what fell down while cutting
        with m.part("heap"):
            c = V((math.cos(math.radians(-50)) * 1.05, math.sin(math.radians(-50)) * 1.05, 0))
            low_ = [c + V((x * (1 + m.vary(.2)), y * (1 + m.vary(.2)) * .75, 0)) for x, y in circle(9, .34)]
            mid = [c + V((x + .03, y * .7, .09 + m.vary(.03))) for x, y in circle(9, .15)]
            m.loft([low_, mid], "hay", 72, tone=(.80, .86, .64), smooth=30, true=True)
            m.cap(mid, "hay", 72, (.90, .94, .72))
    for k, (a, z, long) in enumerate(((.75, .34, .24), (.92, .30, .20), (1.45, .30, .22), (2.3, .36, .24), (2.45, .30, .20), (3.3, .32, .25))):
        with m.part(f"tuft.{k}"):                               # loose hay at the foot
            p = on(a, z, -.02)
            out = V((math.cos(a), math.sin(a), 0))
            tuft_on(m, p, out, on(a, z - .15) - on(a, z), long * .7, .34, .03, "hay", 72, (.90, .88, .78))
    with m.part("pole"):
        top = lean(3.1)
        pole(m, [top + V((0, 0, 2.95)), top + V((-.02, 0, 3.32))], [.050, .040], "wood", 100, sides=6)
    for i in range(5):
        with m.part(f"log.{i}"):
            y = -.88 + i * .44
            half = math.sqrt(1.22 ** 2 - y * y) + (.16 if i % 2 else .05)
            shift = m.vary(.05)
            pole(m, [(-half + shift, y, .075), (shift, y + .02, .078), (half + shift, y, .075)], [.078, .074, .068], "barkFine", 90, sides=6, tone=.85)
    for i, deg in enumerate((45, 105, 168, 228) if v else (24, 110, 200, 290)):               # ropes, one end each; the billets pull them tight
        a = math.radians(deg)
        with m.part(f"rope.{i}"):
            path = [top + V((math.cos(a) * .055, math.sin(a) * .055, 3.13))] + [on(a + .05 * math.sin(k * 2 + i), z, .008) for k, z in enumerate((3.02, 2.80, 2.48, 2.12, 1.80, 1.52))]
            pole(m, path, .023, "rope", 90, sides=5, cap="rope", tone=(.92, .90, .80))
        with m.part(f"billet.{i}"):
            across = V((-math.sin(a), math.cos(a), 0))
            c = on(a, 1.47, .035)
            pole(m, [c - across * .21, c + across * .20 + V((0, 0, .02 * (-1) ** i))], [.044, .040], "barkFine", 90, sides=6, tone=.9)
    with m.part("tie"):
        lashing(m, top + V((-.012, 0, 3.15)), (0, 0, 1), (.042, .042), turns=2, thick=.026, density=100, tail=0)
    for a, b in (("rope.*", "*"), ("billet.*", "*"), ("tuft.*", "*"), ("pole", "*"), ("log.*", "*"), ("heap", "*"), ("tie", "*")):
        m.joint(a, b)

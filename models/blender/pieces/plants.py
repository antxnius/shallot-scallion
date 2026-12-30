# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Trees, bushes and grass. They use the material sheet-cut: leaves are pictures with holes."""

import math

from toolkit.craft import circle, leaf_ball, pole
from toolkit.finish import model
from toolkit.model import TAU, V


@model("oak", "Eiche", "Oak", "plant", [[6.6, 7.6, 6.2], [7.2, 6.9, 6.0]], axis="y", variants=2, collider="none", material="sheet-cut", tris=(800, 3000))
def oak(m, v):
    # A tree at the edge of a wood: straight trunk, first limbs above head height. The crown is built
    # from broad, flat clumps that reach into each other, with a few gaps where sky and limbs show.
    # Variant 1 forks at three metres into two trunks and is wider than it is tall.
    m.reach = .9
    m.shade = .8
    n = 10
    trunk = (
        ((0, .285, .26, 0, 0), (.10, .265, .15, 0, 0), (.34, .238, .05, 0, 0), (1.1, .215, 0, .03, 0), (2.1, .200, 0, .02, .04), (3.1, .180, 0, -.05, .05), (4.2, .135, 0, -.02, 0), (5.4, .075, 0, .08, -.02)),
        ((0, .310, .28, 0, 0), (.10, .290, .16, 0, 0), (.36, .262, .05, 0, 0), (1.1, .240, 0, -.03, .02), (2.1, .228, 0, -.02, .02), (2.95, .215, 0, .02, .0), (3.9, .125, 0, .42, .02), (5.0, .070, 0, .72, .10)),
    )[v]
    with m.part("trunk"):
        roots = ((.2, 1.5, 2.7, 3.9, 5.2), (.7, 1.9, 3.3, 4.4, 5.7))[v]
        rings = []
        for z, r, flare, dx, dy in trunk:
            ring = []
            for j in range(n):
                a = (j + .5) / n * TAU
                f = max(math.cos((a - b + math.pi) % TAU - math.pi) for b in roots)
                q = r + flare * max(0, (f - .80) / .20)
                ring.append(V((math.cos(a) * q + dx, math.sin(a) * q + dy, z)))
            rings.append(ring)
        m.loft(rings, "bark", 80, smooth=50, tone=.95)
        m.cap(rings[-1])
    limbs = (
        [((-.03, .05, 2.9), (.75, -.25, 3.35), (1.65, -.35, 3.95), .085), ((-.05, .05, 3.2), (-.75, .25, 3.75), (-1.55, .35, 4.35), .080), ((-.04, .03, 3.6), (.10, .80, 4.2), (.15, 1.45, 4.9), .070),
         ((-.02, .02, 4.1), (-.25, -.75, 4.6), (-.35, -1.35, 5.1), .070), ((.0, .0, 4.6), (.55, .2, 5.3), (1.0, .35, 5.8), .055)],
        [((.0, .0, 2.75), (-.50, .05, 3.65), (-1.05, .0, 4.75), .150), ((-.30, .03, 3.3), (-1.25, .35, 3.80), (-2.10, .50, 4.10), .075), ((.25, .0, 3.5), (1.10, -.30, 3.90), (2.05, -.35, 4.20), .080),
         ((.40, .02, 3.8), (.45, .85, 4.3), (.40, 1.50, 4.7), .065), ((-.60, .05, 3.9), (-.75, -.70, 4.3), (-.80, -1.40, 4.6), .065)],
    )[v]
    for i, (a, b, c, r) in enumerate(limbs):
        with m.part(f"limb.{i}"):
            pole(m, [a, b, c], [r, r * .8, r * .45], "bark", 80, sides=6, smooth=50, caps=(False, True), tone=.9)
    crown = (((0, 0, 5.0), (2.9, 2.7, 2.7)), ((0, 0, 4.7), (3.1, 2.7, 2.3)))[v]
    clumps = (
        [((1.80, -.40, 4.35), 1.18, 52), ((-1.70, .35, 4.65), 1.25, 56), ((.25, 1.45, 4.95), 1.20, 46), ((-.30, -1.35, 5.05), 1.20, 52), ((1.20, .40, 5.60), 1.20, 52), ((-.75, .20, 6.10), 1.20, 52), ((.25, -.20, 6.65), 1.0, 40)],
        [((2.15, -.35, 4.35), 1.20, 54), ((-2.15, .45, 4.30), 1.20, 54), ((.45, 1.45, 4.80), 1.20, 46), ((-.80, -1.35, 4.75), 1.20, 50), ((1.05, -.20, 5.35), 1.25, 54), ((-1.05, .15, 5.45), 1.25, 54), ((.10, .10, 5.95), 1.0, 40)],
    )[v]
    for i, (c, r, k) in enumerate(clumps):
        with m.part(f"leaves.{i}"):
            leaf_ball(m, c, r, k, "oak", 1.18, tone=(.42, 1.0), squash=.70, crown=crown)


@model("bush", "Busch", "Bush", "plant", [[1.55, 1.3, 1.65], [1.5, 1.3, 1.5], [1.7, 1.12, 1.4]], axis="y", variants=3, material="sheet-cut", tris=(100, 800))
def bush(m, v):
    # Hazel: many stems from one root. 0 round, 1 taller on one side, 2 low and spread out.
    m.reach = .4
    lean = ((0, 0), (.10, .04), (0, 0))[v]
    high = (.70, .78, .52)[v]
    for i in range(6):
        a = i / 6 * TAU + m.vary(.3)
        d = V((math.cos(a), math.sin(a), 0))
        wide = 1.25 if v == 2 else 1
        with m.part(f"stem.{i}"):
            pole(m, [d * .05, d * .17 * wide + V((lean[0] * .4, lean[1] * .4, .32)), d * .30 * wide + V((*lean, high))], [.018, .014, .008], "twig", 110, sides=4, caps=(False, False))
    clumps = (
        [((.22, -.10, .62), .38, 17), ((-.24, .06, .58), .38, 17), ((.03, .20, .74), .36, 14), ((-.02, -.24, .48), .34, 13)],
        [((.26, .02, .74), .40, 19), ((-.20, .10, .52), .36, 15), ((.05, -.24, .46), .34, 13), ((.12, .20, .62), .34, 13)],
        [((.36, -.06, .46), .36, 16), ((-.36, .04, .48), .37, 16), ((.0, .16, .56), .36, 14), ((.02, -.22, .38), .32, 13)],
    )[v]
    for i, (c, r, k) in enumerate(clumps):
        with m.part(f"leaves.{i}"):
            leaf_ball(m, c, r, k, "hazel", .52, tone=(.55, 1.0), crown=((0, 0, .45), (.60, .60, .55)))


@model("tuft", "Grasbüschel", "Grass tuft", "plant", [[.50, .40, .50], [.60, .40, .60], [.46, .46, .46]], axis="y", variants=3, material="sheet-cut", tris=(8, 60))
def tuft(m, v):
    # 0 dense, 1 bent apart, 2 thin and tall
    m.shade = 0
    n = (4, 5, 3)[v]
    for i in range(n):
        a = i / n * TAU + m.vary(.3)
        d = V((math.cos(a), math.sin(a), 0))
        side = V((-d.y, d.x, 0))
        out = (.45, .60, .30)[v]
        with m.part(f"blade.{i}"):
            # leans outwards; its front is the outside
            m.card(d * .05, d * out + V((0, 0, 1)), side, .46, .46 * m.rng.uniform(.88, 1.0), ("grass", i + v), tone=(.95, .95, .88), normal=(d.x * .9, d.y * .9, 1), flip=i % 2 == 0)

# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""The lime tree of a market square, 9 to 10 m: clear trunk above the heads, limbs that rise, dense crown."""

import random

from mathutils import Vector as V

from pieces.plants import BIRCH, LIME, LINDEN, OVAL, Crown, grown, stem_rings
from toolkit.finish import model
from toolkit.layout import HEIGHT, LEAVES_TOP, STRIPS

WHOLE = [[6.4, 9.2, 6.2], [5.2, 10.6, 5.0], [5.6, 8.2, 5.8]]
SQUARE = [[6.4, 6.711, 6.2], [5.2, 7.585, 5.0], [5.6, 6.027, 5.8]]                # the leaves alone; where they begin stands in the kit
WOOD = [[5.403, 8.673, 5.268], [4.317, 10.124, 4.036], [4.813, 7.762, 5.066]]


TWIGS = ((.28, LIME), (.42, BIRCH), (.30, OVAL))               # leaves of 7 to 10 cm, on twigs of 60 cm
WOODY = {**LINDEN, "bare": .30, "side": .62}


def trunk(m, line, roots, sides):
    """The bark goes around exactly once, without mirroring. Where its two ends meet, the trunk has a fold."""
    rings = [[V(p) for p in r] for r in stem_rings(line, roots, sides)]
    for (z, radius, _, x, y), ring in zip(line, rings):
        ring[0] = ring[0].lerp(V((x, y, ring[0].z)), .085)
    way = sum((r[(j + 1) % sides] - r[j]).length for r in rings for j in range(sides)) / len(rings)
    groove = {0: .50, 1: .86, sides - 1: .86}
    with m.part("trunk"):
        m.loft(rings, "bark", STRIPS["bark"][1] / way * .995, smooth=55,
               tone=lambda i, j: tuple(c * groove.get(j % sides, 1) * (.86 if i == 0 else 1) for c in (.92, .95, .85)))
        m.cap(rings[-1])
    return [V((x, y, z)) for z, _, _, x, y in line]


def bounds(m, name, v):
    """Prints where this half of the tree lies: the kit needs the numbers to put both halves together."""
    lo, hi = [min(p[k] for f in m.faces for p in f.points) for k in range(3)], [max(p[k] for f in m.faces for p in f.points) for k in range(3)]
    print(f"      BOUNDS {name}.{v} size [{hi[0] - lo[0]:.3f}, {hi[2] - lo[2]:.3f}, {hi[1] - lo[1]:.3f}] middle x {(hi[0] + lo[0]) / 2:.3f} z {-(hi[1] + lo[1]) / 2:.3f} foot {lo[2]:.3f}")


def is_leaf(f):
    return (1 - f.uvs[0][1]) * HEIGHT >= LEAVES_TOP


@model("rpTree", "Platzlinde, Laub", "Lime tree of a square, leaves", "plant", SQUARE, axis="y", variants=3, collider="none", material="sheet-cut", tris=(3000, 6200))
def tree_leaves(m, v):
    """Lime tree with the crown raised, as towns cut them: the leaves. 0 broad, 1 tall and narrower, 2 younger and round."""
    square_tree(m, v)
    m.faces = [f for f in m.faces if is_leaf(f)]
    bounds(m, "leaves", v)


@model("rpTreeWood", "Platzlinde, Stamm und Äste", "Lime tree of a square, wood", "plant", WOOD, axis="y", variants=3, collider="none", material="sheet-cut", tris=(700, 3200))
def tree_wood(m, v):
    """Trunk and limbs that belong to rpTree. Stands in rpTreeGrate; alone it is the tree in winter."""
    square_tree(m, v)
    m.faces = [f for f in m.faces if not is_leaf(f)]
    bounds(m, "wood", v)


def square_tree(m, v):
    m.rng = random.Random(4711 + v)             # leaves and wood must come from the same tree
    m.reach, m.shade = .6, .10
    rng = m.rng
    if v == 0:
        line = ((0, .245, .060, 0, 0), (.06, .225, .038, 0, 0), (.20, .195, .016, .005, 0), (.55, .172, .004, .01, 0), (1.3, .158, 0, .03, .01), (2.4, .148, 0, .05, .03), (3.6, .125, 0, .02, .07), (5.2, .085, 0, -.05, .05), (6.9, .040, 0, .03, .02), (7.8, .016, 0, .05, 0))
        heart = trunk(m, line, (.3, 1.9, 3.3, 4.9), sides=14)
        crown = Crown(rng, 2.35, 9.1, (2.95, 2.85), ((0, .62), (.10, .88), (.34, 1.0), (.58, .96), (.78, .78), (.92, .52), (1, .28)), .09)
        grown(m, WHOLE[v], crown, heart, dict(count=25, start=2.5, rise=(14, 62), **WOODY), dict(count=2450, size=.60, pictures=TWIGS, folded=.03), low=.50, soft=.40, hue=.085, thick=1.0, search=30)
    elif v == 1:
        line = ((0, .225, .055, 0, 0), (.06, .205, .034, 0, 0), (.20, .178, .012, 0, 0), (.60, .158, .003, -.01, .01), (1.4, .146, 0, -.04, .02), (2.6, .134, 0, -.03, .05), (4.0, .112, 0, .03, .03), (6.0, .078, 0, .04, -.03), (8.2, .036, 0, 0, -.02), (9.3, .014, 0, -.03, 0))
        heart = trunk(m, line, (.9, 2.5, 4.1, 5.6), sides=14)
        crown = Crown(rng, 2.55, 10.5, (2.38, 2.28), ((0, .58), (.10, .86), (.34, 1.0), (.60, .95), (.80, .75), (.93, .48), (1, .26)), .09)
        grown(m, WHOLE[v], crown, heart, dict(count=26, start=2.7, rise=(26, 68), **WOODY), dict(count=2450, size=.58, pictures=TWIGS, folded=.03), low=.50, soft=.38, hue=.085, thick=1.0, tint=(.96, 1.0, .92), search=30)
    else:
        line = ((0, .190, .048, 0, 0), (.06, .172, .030, 0, 0), (.20, .150, .010, 0, .005), (.60, .132, .003, .01, .02), (1.3, .122, 0, .05, .01), (2.3, .114, 0, .03, -.03), (3.4, .092, 0, -.03, -.02), (4.8, .060, 0, -.02, .03), (6.2, .030, 0, .03, .02), (7.0, .013, 0, .02, 0))
        heart = trunk(m, line, (.5, 2.1, 3.6, 5.2), sides=12)
        crown = Crown(rng, 2.15, 8.1, (2.62, 2.70), ((0, .50), (.12, .84), (.38, 1.0), (.62, .93), (.82, .68), (.94, .40), (1, .20)), .15, lean=(.20, -.12))
        grown(m, WHOLE[v], crown, heart, dict(count=23, start=2.2, rise=(18, 64), **WOODY), dict(count=2200, size=.56, pictures=TWIGS, folded=.03), low=.52, soft=.38, hue=.085, thick=1.0, tint=(1.0, 1.0, .94), search=30)

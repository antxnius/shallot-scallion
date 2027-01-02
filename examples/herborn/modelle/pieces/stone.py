# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Stones for walls, laid dry or in clay."""

import math

import bmesh

from toolkit.finish import model
from toolkit.model import V

from .masonry import box, cut, mix, skin, tidy, times

MOSS = (.62, .645, .43)


def joint_shade(p, n, half, strength=.45):
    """A stone gets darker where it goes back into the joints: at its lower edge and away from the two
    faces of the wall (front and back). The joints then draw the wall."""
    inward = min(1, max(0, (.92 - abs(p.y) / half.y) / .5))
    low = max(0, min(1, (-p.z / half.z - .1) / .9))
    k = (1 - strength * inward) * (1 - strength * .55 * low)
    return max(k, .86) if n.z > .6 else k       # the upper side lies in the light


def wear(bm, width, least, seen):
    """Worn edges as in `soften`, but only where somebody can look: `seen(edge middle, face normals)` decides.
    A wall has thousands of stones, and most edges of a stone lie inside the wall."""
    bm.normal_update()
    sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(least) and seen((e.verts[0].co + e.verts[1].co) / 2, [f.normal for f in e.link_faces])]
    planes = [(f.normal.copy(), max(f.normal.dot(q.co) for q in bm.verts)) for f in bm.faces]
    bmesh.ops.bevel(bm, geom=sharp, offset=width, offset_type="OFFSET", segments=1, profile=.5, affect="EDGES", clamp_overlap=True)
    for q in bm.verts:
        for n, far in planes:
            q.co -= n * max(0, n.dot(q.co) - far)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=width * .25)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()


def drop_under(bm, limit=-.97):
    """The underside lies on the next stone."""
    bm.normal_update()
    low = min(q.co.z for q in bm.verts)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < limit and f.calc_center_median().z < low + .012], context="FACES")


@model("fieldStone", "Bruchstein", "Wall stone", "stone", [.42, .2, .3], variants=3, collider="box", tris=(50, 110))
def field_stone(m, v):
    """Broken from a bank: two nearly even bed faces, so that a wall closes, rough ends, and one big broken
    corner the eye can find. Front and back were broken out of different layers and differ in colour, so a
    turned stone is another stone. One in three has lain on top for long and has moss along its upper edge.
    Worn edges only around the two faces of the wall: everything further in lies in the dark of the joint."""
    m.ground, m.shade = False, .5
    size = V((.435, .31, .208))
    half = size / 2
    bm = box(size, (.045, .03, .055)[v], m)
    big = (((1, -1, 1), .050), ((-1.1, -.5, .9), .036), ((-.9, -1, 1.1), .058))[v]
    cut(bm, V(big[0]), big[1])
    for side in (-1, 1):                        # a face never breaks in one plane: a blunt ridge runs across it
        lean = (.30, -.22, .16)[v] * side
        cut(bm, V((lean, side, m.vary(.12))), .018)
        cut(bm, V((-lean * .4 + m.vary(.05), side, (.20, .28, -.24)[v])), .008)
    for c, deep in (((.15, -1, .9), .016), ((-.2, -1, -.9), .013), ((1, -.9, .1), .020), ((-1, -.8, -.1), .018), ((.1, 1, 1), .020), ((1, 1, -.2), .026), ((-1, 1, .3), .030))[:(5, 4, 5)[v]]:
        cut(bm, V((c[0] + m.vary(.25), c[1] + m.vary(.2), c[2] + m.vary(.25))), deep * m.rng.uniform(.6, 1.5))
    tidy(bm, .020, .10)
    wear(bm, .008, 38, lambda c, ns: abs(c.y) > half.y * .6 and c.z > -half.z * .75 and sum(abs(n.y) > .45 for n in ns) == 1)
    drop_under(bm)
    warm, cool = (((.99, .945, .87), (.90, .89, .865)), ((.865, .87, .865), (.93, .90, .85)), ((.94, .865, .765), (.85, .81, .765)))[v]

    def tone(p, n):
        c = mix(warm, cool, p.y / size.y + .5)
        if v == 1:                              # moss sits where the rain stays: along the upper edge, thinning out downwards
            c = mix(c, MOSS, min(.6, max(0, (p.z / half.z - .35) * .95)) * (.55 + .45 * max(-.9, p.x / half.x)))
        return times(c, joint_shade(p, n, half))

    skin(m, bm, size, tone, density=95, smooth=40, like=(warm, (1, 1, 1), warm)[v], even=.45, aim=.98, pick=v)


@model("coping", "Deckstein", "Coping stone", "stone", [[.125, .25, .34], [.11, .28, .33], [.14, .22, .35]], axis="y", variants=3, tris=(40, 110))
def coping(m, v):
    """A flat stone set on its edge across the wall. Its weight holds the top of the wall together.
    Broad foot, and an upper edge as it broke: high in front, blunt peak, or long and flat."""
    m.ground, m.shade = False, .5
    size = V(((.127, .345, .255), (.112, .335, .288), (.143, .355, .225))[v])
    half = size / 2
    outline = (
        [(-.5, -.5), (.5, -.5), (.49, .02), (.30, .30), (-.12, .5), (-.42, .42)],
        [(-.5, -.5), (.5, -.5), (.46, -.02), (.18, .5), (-.16, .46), (-.47, .08)],
        [(-.5, -.5), (.5, -.5), (.5, .22), (.38, .5), (-.28, .44), (-.5, .10)],
    )[v]
    lean = (.10, -.14, .05)[v]
    bm = bmesh.new()
    pts = [bm.verts.new(((side * (.5 - .16 * (z + .5)) + lean * (z + .5)) * size.x, y * size.y, z * size.z)) for y, z in outline for side in (-1, 1)]
    bmesh.ops.convex_hull(bm, input=pts)
    bmesh.ops.dissolve_limit(bm, angle_limit=.01, verts=bm.verts[:], edges=bm.edges[:])
    for c, deep in (((1, -.5, .9), .022), ((-1, .4, .8), .015), ((.8, 1, .2), .018), ((-.9, -1, .3), .014))[:(3, 2, 3)[v]]:
        cut(bm, V((c[0] + m.vary(.3), c[1] + m.vary(.3), c[2] + m.vary(.3))), deep * m.rng.uniform(.6, 1.4))
    tidy(bm, .014, .08)
    wear(bm, .007, 38, lambda c, ns: c.z > -half.z * .1 and (abs(c.y) > half.y * .5 or c.z > half.z * .5))
    drop_under(bm)
    base = ((.95, .925, .885), (.865, .865, .855), (.96, .90, .82))[v]

    def tone(p, n):
        up = p.z / size.z + .5
        c = times(base, .96 + .10 * max(0, n.z))                       # rain washes the top
        if v == 2:
            c = mix(c, MOSS, min(.55, max(0, (up - .6) * 1.3)) * (.5 + .5 * max(-.8, p.y / half.y)))
        return times(c, (1 - .42 * max(0, .62 - up) / .62) * (1 if abs(n.x) < .6 else .86))

    skin(m, bm, size, tone, density=95, smooth=45, like=base, even=.45, aim=.98, pick=v)

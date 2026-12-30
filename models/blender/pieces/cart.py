# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Things that roll."""

from toolkit.craft import box_outline, nail, pole, section, timber, wheel
from toolkit.finish import model
from toolkit.model import V


@model("handcart", "Handkarren", "Handcart", "goods", [2.26, .92, 1.18], collider="box", tris=(800, 3000))
def handcart(m, v):
    # Pulled or pushed by the two shafts (+X). They are one piece from the grips to the tail and lie
    # on the axle. The bed boards lie across them; stakes stand in the shafts and hold the side
    # boards, which can be lifted out. Two legs keep it level when nobody holds it.
    m.reach = .45
    m.grime = (.42, (.70, .67, .60))
    ax, r = -.28, .42                                       # axle: place and height
    sy = .265                                               # shafts left and right of the middle
    sz = r + .036 + .036                                    # middle of the shafts
    for s, n in ((-1, "l"), (1, "r")):
        with m.part(f"shaft.{n}"):
            timber(m, (-.94, s * sy, sz), (.90, s * sy, sz), .058, .072, "wood", 90, parts=4, tone=.95, edge=1.14, ends=(True, False))
            # the same timber goes on: shaved round towards the grips, and pale where the hands go
            worn = ((.43, .50, .66), (.60, .64, .74), (.86, .86, .86), (.90, .90, .90), (.86, .86, .86))
            rings = [section((x, s * sy, sz + up), V((0, 1, 0)), V((0, 0, 1)), box_outline(w, h, c)) for x, up, w, h, c in
                     ((.90, 0, .058, .072, .012), (.99, .002, .050, .058, .013), (1.09, .004, .041, .043, .012), (1.27, .008, .039, .040, .0115), (1.31, .009, .044, .046, .013))]
            m.loft(rings, "fresh", 120, tone=lambda i, j: worn[i])
            m.cap(rings[-1], tone=.85, fresh=True)
        with m.part(f"leg.{n}"):
            timber(m, (.60, s * sy, sz - .02), (.66, s * (sy + .015), 0), .045, .045, "wood", 100, up=(1, 0, 0), chamfer=.009, tone=.9, taper=.85)
        for k, x in enumerate((-.84, -.27, .30)):
            with m.part(f"stake.{n}.{k}"):
                timber(m, (x, s * sy, sz), (x, s * (sy + .035), .92 - (.012 if k == 1 else 0)), .042, .034, "wood", 110, up=(0, 1, 0), chamfer=.007, tone=.96, taper=.8)
        for k, z in enumerate((.618, .748)):
            with m.part(f"side.{n}.{k}"):
                t = (z - sz) / (.92 - sz) * .035
                y = sy + t - .017 - .012
                timber(m, (-.905, s * y, z), (.365, s * y, z), .020, .128 - .006 * k, "wood", 90, chamfer=0, parts=2, tone=(.88, .97)[k] - .05 * (s > 0), off=(0, .1))
    with m.part("bar"):
        timber(m, (.74, -sy, sz), (.74, sy, sz), .044, .036, "wood", 100, chamfer=.008, tone=.95)
    for k in range(8):                                      # bed boards, laid across the shafts
        x = -.86 + k * .163
        with m.part(f"bed.{k}"):
            w = (.155, .150, .157, .148, .156, .152, .157, .149)[k]
            timber(m, (x, -.312 - .008 * (k % 3), sz + .052), (x, .312 + .006 * (k % 2), sz + .052), w, .024, "wood", 90, chamfer=0, tone=(.95, .84, .90, .80, .93, .86, .97, .83)[k], off=(0, .12))
            for s in (-1, 1) if k % 2 == 0 else ():             # nailed to both shafts
                nail(m, (x, s * .288, sz + .064), (0, 0, 1), .010, tone=.85)

    def inside(z):                                          # inner face of the leaning side boards
        return sy + (z - sz) / (.92 - sz) * .035 - .039

    # Front and tail board drop from above between two cleats, which are nailed to the side boards.
    low, high = sz + .066, sz + .27
    for n, x in (("front", .335), ("tail", -.875)):
        with m.part(f"board.{n}"):
            y0, y1 = inside(low) - .002, inside(high) - .002
            ring = [[V((x + dx, y, z)) for y, z in ((-y0, low), (y0, low), (y1, high), (-y1, high))] for dx in (-.010, .010)]
            m.loft(ring, "wood", 90, grain="around", tone=.8)
            m.flat(ring[1], m.window("wood", 90, .22), .92, along=(0, 1, 0))
            m.flat(ring[0][::-1], m.window("wood", 90, .22), .86, along=(0, 1, 0))
        for s in (-1, 1):
            for k, dx in enumerate((-.0225, .0225)):
                with m.part(f"cleat.{n}.{s}.{k}"):
                    timber(m, (x + dx, s * (inside(low) - .010), low), (x + dx, s * (inside(high) - .010), high + .008), .022, .020, "wood", 100, up=(0, 1, 0), chamfer=0, tone=.97)
    with m.part("axle"):
        timber(m, (ax, -.33, r), (ax, .33, r), .070, .072, "dark", 100, chamfer=.010, tone=1.0)
    for s, n in ((-1, "l"), (1, "r")):
        with m.part(f"arm.{n}"):
            pole(m, [(ax, s * .32, r), (ax, s * .59, r)], [.030, .026], "dark", 120, sides=8, caps=(False, True))
        with m.part(f"linchpin.{n}"):
            pole(m, [(ax, s * .574, r + .055), (ax, s * .574, r - .045)], .007, "iron", 150, sides=4, cap="iron")
        with m.at((ax, s * .455, r), turn=None if s < 0 else 180):
            wheel(m, (0, 0, 0), r, part=f"wheel{n.upper()}", hub=(.085, .215), rim=(.072, .052))
        with m.part(f"pin.{n}"):                            # wooden pin: shaft on axle
            pole(m, [(ax + .13, s * sy, sz + .02), (ax + .13, s * sy, sz + .07)], .012, "fresh", 150, sides=4, caps=(False, True))
        m.joint(f"arm.{n}", "*")
        m.joint(f"linchpin.{n}", "*")
    m.joint("cleat.*", "side.*")
    m.joint("shaft.*", "leg.*")
    m.joint("shaft.*", "bar")
    m.joint("shaft.*", "axle")
    m.joint("stake.*", "*")
    m.joint("pin.*", "*")

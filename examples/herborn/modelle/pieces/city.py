# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Light pieces for whole streets: a house front takes dozens of them, a town tens of thousands.

Only what can be seen from the street is there, nothing has a back. Everything painted is white on the
strip `paint`, so the kit gives the colour. Glass is a piece of its own, because a tint would stain it.
"""

import math

from pieces.joinery import strip_window
from toolkit.finish import model
from toolkit.model import V

NEAR = -.001


def quad(m, pts, tone=1.0, strip="paint", along=None, density=70):
    pts = [V(p) for p in pts]
    a = V(along) if along else pts[1] - pts[0]
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
    a = (a - n * a.dot(n)).normalized()
    b = n.cross(a)
    l = [p.dot(a) for p in pts]
    w = [p.dot(b) for p in pts]
    m.flat(pts, strip_window(m, strip, density, max(w) - min(w), max(l) - min(l)), tone, a)


def box(m, x0, x1, y0, y1, z0, z1, tone=1.0, faces="flrtd", strip="paint", along=None, density=70):
    """y0 is the front. f front, l left, r right, t top, d underside, b back."""
    g = along or ((1, 0, 0) if x1 - x0 >= z1 - z0 else (0, 0, 1))
    F = dict(f=[(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], b=[(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
             l=[(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], r=[(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
             t=[(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], d=[(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)])
    shade = dict(f=1, b=.9, l=.93, r=.93, t=1, d=.72)
    for k in faces:
        t = tone if isinstance(tone, tuple) else (tone,) * 3
        side = k in "td" and abs(g[2]) > .5 or k in "lr" and abs(g[0]) > .5
        quad(m, F[k], tuple(c * shade[k] for c in t), strip, (0, 1, 0) if side else g, density)


def easy(m):
    m.ground = False
    m.reach, m.shade, m.calm = .12, .6, .7
    m.joint("*", "*")


def beam(m, L, h, d, upright, lean=.0):
    """A squared timber without its back: a broad face, two worn edges, two sides."""
    c = .018
    f, b = -d / 2, d / 2
    o = [(-h / 2, b), (-h / 2, f + c), (-h / 2 + c, f), (h / 2 - c, f), (h / 2, f + c), (h / 2, b)]
    tone = (.88, 1.0, .97, 1.06, .90)
    for i, ((a, y), (a2, y2)) in enumerate(zip(o, o[1:])):
        t = min(1, tone[i] * .95)
        if upright:
            quad(m, [(a, y, 0), (a2, y2, 0), (a2, y2, L), (a, y, L)], t, along=(0, 0, 1), density=60)
        else:
            z, z2 = a + h / 2, a2 + h / 2
            quad(m, [(-L / 2, y2, z2), (-L / 2, y, z), (L / 2, y, z), (L / 2, y2, z2)], t * (1, 1, 1, 1, 1)[i], along=(1, 0, 0), density=60)
    ends = [(p + h / 2 if not upright else p, y) for p, y in o]
    if upright:
        return
    for s in (-1, 1):
        q = [(s * L / 2, y, z) for z, y in ends]
        q = [q[0], q[2], q[3], q[5]]
        quad(m, q if s < 0 else q[::-1], .86, along=(0, 0, 1), density=60)


@model("townBeam", "Balken, leicht", "Light beam", "town", [[2, .18, .14], [1, .18, .14]], variants=2, tris=(6, 40))
def town_beam(m, v):
    easy(m)
    with m.part("beam"):
        beam(m, (2, 1)[v], .18, .14, False)


@model("townPost", "Ständer, leicht", "Light post", "town", [[.18, 2, .14], [.18, 1, .14]], axis="y", variants=2, tris=(6, 40))
def town_post(m, v):
    easy(m)
    with m.part("post"):
        beam(m, (2, 1)[v], .18, .14, True)


@model("townHead", "Balkenkopf, leicht", "Light beam head", "town", [.17, .17, .24], variants=1, tris=(6, 40))
def town_head(m, v):
    easy(m)
    with m.part("head"):
        o = [(-.12, .17), (-.12, .09), (-.085, .035), (-.03, 0), (.12, 0)]     # rounded below, as carpenters cut them
        x = .085
        for (y, z), (y2, z2) in zip(o, o[1:]):
            quad(m, [(-x, y2, z2), (x, y2, z2), (x, y, z), (-x, y, z)], .95 if z2 > .05 else .8, along=(1, 0, 0))
        quad(m, [(-x, -.12, .17), (x, -.12, .17), (x, .12, .17), (-x, .12, .17)], 1)
        for s in (-1, 1):
            for p in ([(.12, 0), (.12, .17), (-.03, .17), (-.03, 0)], [(-.03, 0), (-.03, .17), (-.12, .17), (-.12, .09)]):
                q = [(s * x, y, z) for y, z in p]
                quad(m, q if s < 0 else q[::-1], .85, along=(0, 1, 0))


@model("townCross", "Geschweiftes Kreuz", "Curved cross", "town", [1, .8, .1], variants=2, tris=(20, 160))
def town_cross(m, v):
    """The curved St Andrew's cross under the windows. 0: plain arcs, 1: with a boss in the middle."""
    easy(m)
    W, H, w = 1.0, .8, .105
    for n, s in enumerate((-1, 1)):
        pts = []
        for i in range(7):
            t = i / 6
            bend = math.sin(t * math.tau) * .085
            pts.append((s * (t - .5) * (W - .10) + s * bend * .9, t * H - bend * .9))
        y = -.05 + n * .006
        with m.part(f"arm{n}"):
            edge = []
            for i, (x, z) in enumerate(pts):
                a, b = pts[max(0, i - 1)], pts[min(6, i + 1)]
                dx, dz = b[0] - a[0], b[1] - a[1]
                l = math.hypot(dx, dz)
                nx, nz = dz / l * w / 2 * 1.15, -dx / l * w / 2 * 1.15
                if i in (0, 6):
                    k = w * .75
                    edge.append(((max(-.5, min(.5, x - k)), z), (max(-.5, min(.5, x + k)), z)))
                else:
                    p, q = (x + nx, z + nz), (x - nx, z - nz)
                    edge.append((p, q) if p[0] < q[0] else (q, p))
            for (a, b), (c, d) in zip(edge, edge[1:]):
                quad(m, [(a[0], y, a[1]), (b[0], y, b[1]), (d[0], y, d[1]), (c[0], y, c[1])], .97, along=(d[0] - a[0], 0, d[1] - a[1]))
                quad(m, [(a[0], .05, a[1]), (a[0], y, a[1]), (c[0], y, c[1]), (c[0], .05, c[1])], .8, along=(0, 0, 1))
                quad(m, [(b[0], y, b[1]), (b[0], .05, b[1]), (d[0], .05, d[1]), (d[0], y, d[1])], .8, along=(0, 0, 1))
    if v:
        with m.part("boss"):
            r, n = .13, 8
            c = [(math.cos((i + .5) / n * math.tau) * r, math.sin((i + .5) / n * math.tau) * r + H / 2) for i in range(n)]
            for i in range(0, n, 2):
                a, b, d = c[i], c[(i + 1) % n], c[(i + 2) % n]
                quad(m, [(a[0], -.0495, a[1]), (b[0], -.0495, b[1]), (d[0], -.0495, d[1]), (0, -.05, H / 2)], 1)


# ---- windows ---------------------------------------------------------------------------------------

def frame_of(m, W, H, leaves, bars, case=.075, sash=.045, deep=.10):
    """Casing on the wall, sashes a little behind it. leaves: how many, bars: glazing bars per leaf."""
    f = -deep / 2
    with m.part("case"):
        box(m, -W / 2, -W / 2 + case, f, deep / 2, 0, H, .96, "flr")
        box(m, W / 2 - case, W / 2, f, deep / 2, 0, H, .96, "flr")
        box(m, -W / 2 + case, W / 2 - case, f, deep / 2, H - case, H, .97, "fd")
        box(m, -W / 2 + case, W / 2 - case, f, deep / 2, H - .001, H, .97, "t")
        box(m, -W / 2 + case, W / 2 - case, f - 0, deep / 2, 0, case * 1.1, .92, "ft")
    y, back = f + .035, f + .062
    a, top, low = W / 2 - case, H - case, case * 1.1
    w = 2 * a / leaves
    for i in range(leaves):
        x0, x1 = -a + i * w, -a + (i + 1) * w
        with m.part(f"leaf{i}"):
            box(m, x0, x0 + sash, y, back, low, top, .99, "fr")
            box(m, x1 - sash, x1, y, back, low, top, .99, "fl")
            box(m, x0 + sash, x1 - sash, y, back, top - sash, top, .99, "fd")
            box(m, x0 + sash, x1 - sash, y, back, low, low + sash, .96, "ft")
            for k in range(1, bars + 1):
                z = low + sash + (top - low - 2 * sash) * k / (bars + 1)
                box(m, x0 + sash, x1 - sash, y + .006, back, z - .014, z + .014, .97, "fd")


def glass_of(m, W, H, v, leaves=2, warm=False):
    """What one sees in a pane by day: the sky in the upper part, dark rooms below, often white cloth."""
    sky, room = (.34, .42, .52), (.030, .034, .040)
    n = 4
    shine = ((.9, .55, .30, .14, .06), (.35, .30, .20, .12, .08), (.10, .16, .28, .42, .55), (.5, .2, .1, .05, .05))[v % 4]
    with m.part("glass"):
        for i in range(leaves):
            x0, x1 = -W / 2 + i * W / leaves, -W / 2 + (i + 1) * W / leaves
            k = 1 - .22 * ((i + v) % 2)
            for j in range(n):
                z0, z1 = H * j / n, H * (j + 1) / n
                t = [tuple(r + (s - r) * shine[n - q] * k * g for s, r in zip(sky, room)) for q, g in ((j, 1), (j, .8), (j + 1, .8), (j + 1, 1))]
                w = m.window("plaster", 60, .2)
                w.x, w.y = 180, 60
                pts = [(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)]
                m.face([V(p) for p in pts], [w.uv(0, 0), w.uv(.1, 0), w.uv(.1, .1), w.uv(0, .1)], t)
    cloth = (.50, .53, .55)
    y = -.006

    def sheet(x0, x1, z0, z1, a=1.0, b=.8):
        w = m.window("plaster", 60, .2)
        w.x, w.y = 180, 60
        m.face([V((x0, y, z0)), V((x1, y, z0)), V((x1, y, z1)), V((x0, y, z1))], [w.uv(0, 0), w.uv(.1, 0), w.uv(.1, .1), w.uv(0, .1)], [tuple(c * k for c in cloth) for k in (a, b, b, a)])

    with m.part("cloth"):
        if v % 4 == 1:                                          # half curtains
            for i in range(4):
                x = -W / 2 + W * i / 4
                sheet(x + .004, x + W / 4 - .004, .05, H * .46, .95 - .2 * (i % 2), .72 + .2 * (i % 2))
        if v % 4 == 2:                                          # cloth on both sides
            for s in (-1, 1):
                for i in range(2):
                    a, b = sorted((s * (W / 2 - i * W * .085), s * (W / 2 - (i + 1) * W * .085)))
                    sheet(a, b, .02, H - .02, .95 - .25 * i, .7 + .15 * i)
        if v % 4 == 3:                                          # a blind, half down
            sheet(-W / 2 + .01, W / 2 - .01, H * .55, H - .01, .85, .8)


@model("townWindow", "Stadtfenster", "Town window", "town", [[.9, 1.35, .1], [.9, 1.35, .1], [.62, .95, .1]], variants=3, tris=(30, 160))
def town_window(m, v):
    """0: two leaves with two bars each, 1: two plain leaves, 2: small with one bar."""
    easy(m)
    frame_of(m, *((.9, 1.35), (.9, 1.35), (.62, .95))[v], 2, (2, 0, 1)[v], case=(.075, .085, .06)[v], sash=(.042, .05, .035)[v])


@model("townGlass", "Fensterglas", "Window glass", "town", [.76, 1.2, .012], variants=4, tris=(4, 60))
def town_glass(m, v):
    easy(m)
    m.shade = 0
    m.loose.append("*")
    with m.part("edge"):                                        # keeps the thickness of the piece the same for all
        quad(m, [(-.38, -.006, 0), (-.37, -.006, 0), (-.37, -.006, .01), (-.38, -.006, .01)], .1)
        quad(m, [(.37, .006, 0), (.38, .006, 0), (.38, .006, .01), (.37, .006, .01)], .1)
    glass_of(m, .76, 1.2, v)


@model("townShutter", "Stadtladen", "Town shutter", "town", [.45, 1.35, .05], axis="y", variants=1, tris=(10, 90))
def town_shutter(m, v):
    easy(m)
    with m.part("shutter"):
        W, H, f = .45, 1.35, -.025
        for a, b in ((-W / 2, -W / 2 + .06), (W / 2 - .06, W / 2)):
            box(m, a, b, f, .025, 0, H, 1, "flr")
        for z0, z1 in ((0, .07), (.64, .71), (H - .07, H)):
            box(m, -W / 2 + .06, W / 2 - .06, f, .025, z0, z1, 1, "ftd")
        for a, b in ((.07, .64), (.71, H - .07)):
            n = 6
            for i in range(n):
                z0, z1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
                quad(m, [(-W / 2 + .06, f + .012, z0), (W / 2 - .06, f + .012, z0), (W / 2 - .06, f + .032, z1), (-W / 2 + .06, f + .032, z1)], [.95, .95, .55, .55][0] if i % 2 else .82)


# ---- ground floor ------------------------------------------------------------------------------------

@model("townDoor", "Stadttür", "Town door", "town", [1.15, 2.5, .16], axis="y", variants=3, tris=(20, 160))
def town_door(m, v):
    """0: panels and a light above, 1: two leaves, 2: glazed shop door."""
    easy(m)
    W, H, f = 1.15, 2.5, -.08
    top = (2.08, 2.38, 2.08)[v]
    with m.part("case"):
        box(m, -W / 2, -W / 2 + .1, f, .08, 0, H, .95, "flr")
        box(m, W / 2 - .1, W / 2, f, .08, 0, H, .95, "flr")
        box(m, -W / 2 + .1, W / 2 - .1, f, .08, H - .1, H, .95, "fdt")
        if v != 1:
            box(m, -W / 2 + .1, W / 2 - .1, f + .01, .08, top, top + .07, .92, "fdt")
    a, y = W / 2 - .1, f + .06
    dark = (.05, .06, .07)
    with m.part("light"):
        if v != 1:
            quad(m, [(-a, y + .02, top + .07), (a, y + .02, top + .07), (a, y + .02, H - .1), (-a, y + .02, H - .1)], (.30, .36, .42), "glass")
    with m.part("leaf"):
        leaves = [(-a, a)] if v != 1 else [(-a, -.004), (.004, a)]
        for x0, x1 in leaves:
            s = .11 if v != 1 else .08
            zs = {0: (.14, .80, .92, 1.35, 1.45, 1.96), 1: (.14, .95, 1.07, 2.26), 2: (.28, 1.98)}[v]
            box(m, x0, x0 + s, y, .08, 0.01, top, .9, "fr")
            box(m, x1 - s, x1, y, .08, 0.01, top, .9, "fl")
            cuts = [0.01] + list(zs) + [top]
            for z0, z1 in zip(cuts[::2], cuts[1::2]):
                box(m, x0 + s, x1 - s, y, .08, z0, z1, .9, "ftd")
            for k, (z0, z1) in enumerate(zip(zs[::2], zs[1::2])):
                see = v == 2 or (v == 0 and k == 2) or (v == 1 and k == 1)
                quad(m, [(x0 + s, y + .03, z0), (x1 - s, y + .03, z0), (x1 - s, y + .03, z1), (x0 + s, y + .03, z1)], (.16, .19, .22) if see else .78, "glass" if see else "paint", (1, 0, 0) if see else (0, 0, 1))
    with m.part("handle"):
        box(m, a - .1, a - .07, y - .03, y + .01, 1.0, 1.16, (.45, .38, .24), "flrt")


@model("townShop", "Schaufenster", "Shop window", "town", [2, 2.5, .3], variants=2, tris=(20, 200))
def town_shop(m, v):
    """Frame of a shop window: panelled foot, slim posts, a row of small lights above."""
    easy(m)
    W, H, f = 2.0, 2.5, -.15
    low, high = (.42, .30)[v], (2.02, 2.16)[v]
    with m.part("foot"):
        box(m, -W / 2, W / 2, f, .15, 0, .10, .55, "flrt")
        box(m, -W / 2, W / 2, f + .02, .15, .10, low, .88, "flr")
        box(m, -W / 2, W / 2, f - 0, .15, low, low + .05, 1, "flrtd")
        for i in range(2):
            c = (-.5, .5)[i]
            quad(m, [(c - .36, f + .019, .17), (c + .36, f + .019, .17), (c + .36, f + .019, low - .07), (c - .36, f + .019, low - .07)], .68)
    with m.part("posts"):
        for x0, x1 in ((-W / 2, -W / 2 + .07), (W / 2 - .07, W / 2)) + (((-.025, .025),) if v else ()):
            box(m, x0, x1, f + .01, .15, low + .05, H - .05, .97, "flr")
        box(m, -W / 2 + .07, W / 2 - .07, f + .012, .15, high, high + .055, .97, "ftd")
        box(m, -W / 2, W / 2, f, .15, H - .05, H, .97, "flrtd")
        if not v:
            for i in range(1, 6):
                x = -W / 2 + W * i / 6
                box(m, x - .014, x + .014, f + .02, .15, high + .055, H - .05, .97, "flr")


@model("townGoods", "Auslage", "Shop display", "town", [1.9, 2.1, .5], variants=3, tris=(20, 240))
def town_goods(m, v):
    """Behind the glass: a lit room with things for sale. The pane itself is only the cool mirror in front."""
    easy(m)
    m.shade = .5
    W, H, f, b = 1.9, 2.1, -.25, .25
    warm = ((.62, .52, .38), (.50, .48, .45), (.58, .46, .34))[v]

    def plain(pts, tones):
        w = m.window("plaster", 60, .2)
        w.x, w.y = 180, 60
        m.face([V(p) for p in pts], [w.uv(0, 0), w.uv(.1, 0), w.uv(.1, .1), w.uv(0, .1)], tones)

    t = lambda k: tuple(c * k for c in warm)
    with m.part("room"):
        plain([(-W / 2, b, 0), (W / 2, b, 0), (W / 2, b, H), (-W / 2, b, H)], [t(.22), t(.22), t(.62), t(.62)])
        plain([(-W / 2, b, 0), (-W / 2, b, H), (-W / 2, f, H), (-W / 2, f, 0)][::-1], [t(.12), t(.3), t(.5), t(.2)])
        plain([(W / 2, b, 0), (W / 2, b, H), (W / 2, f, H), (W / 2, f, 0)], [t(.2), t(.5), t(.3), t(.12)])
        plain([(-W / 2, f, 0), (W / 2, f, 0), (W / 2, b, 0), (-W / 2, b, 0)], [t(.5)] * 2 + [t(.3)] * 2)
        plain([(-W / 2, b, H), (W / 2, b, H), (W / 2, f, H), (-W / 2, f, H)], [t(.8)] * 2 + [t(.4)] * 2)
    hues = ((.45, .07, .05), (.60, .48, .20), (.06, .16, .30), (.62, .60, .55), (.10, .26, .12), (.50, .22, .08), (.20, .08, .16))
    rng = m.rng
    with m.part("goods"):
        if v == 1:                                                                  # clothes on two stands
            for i in range(5):
                x = -.75 + i * .37 + rng.uniform(-.04, .04)
                h = rng.uniform(.55, .85)
                z = rng.uniform(.55, .7)
                c = hues[rng.randrange(7)]
                box(m, x - .17, x + .17, -.02, .1, z, z + h, c, "flrt")
                box(m, x - .09, x + .09, .0, .09, .05, z, tuple(q * .5 for q in hues[rng.randrange(7)]), "flr")
                box(m, x - .06, x + .06, .0, .1, z + h, z + h + .17, (.5, .42, .35), "flrt")
        else:                                                                       # shelves and a table
            for s, z in enumerate((.5, .95, 1.4)):
                box(m, -W / 2 + .05, W / 2 - .05, .08, .24, z, z + .03, (.35, .26, .17), "ftd")
                x = -W / 2 + .1
                while x < W / 2 - .25:
                    w, h = rng.uniform(.08, .24), rng.uniform(.10, .32)
                    c = hues[rng.randrange(7)]
                    box(m, x, x + w, .09, .2, z + .03, z + .03 + h, c, "flt")
                    x += w + rng.uniform(.03, .22)
            for i in range(4):
                x = -.7 + .45 * i
                c = hues[rng.randrange(7)]
                box(m, x - .13, x + .13, -.16, .02, .0, rng.uniform(.18, .42), c, "flrt")
    m.loose.append("*")


@model("townAwning", "Markise", "Awning", "town", [2, .75, 1.3], variants=2, tris=(20, 200))
def town_awning(m, v):
    """Cloth from the wall out over the pavement, with a wavy edge. 1: striped."""
    easy(m)
    W, n = 2.0, 10
    for i in range(n):
        x0, x1 = -W / 2 + W * i / n, -W / 2 + W * (i + 1) / n
        k = .42 if v and i % 2 else 1.0
        t = (1, 1, 1) if k == 1 else (.30, .30, .30)
        xm = (x0 + x1) / 2
        s = "cloth" if 0 else "paint"
        with m.part("cloth"):
            quad(m, [(x0, -.65, .18), (x1, -.65, .18), (x1, .65, .75), (x0, .65, .75)], t, s, (0, 1, 0))
            quad(m, [(x1, -.64, .16), (x0, -.64, .16), (x0, .65, .73), (x1, .65, .73)], tuple(c * .62 for c in t), s, (0, 1, 0))
            quad(m, [(x0, -.65, .06), (xm, -.65, 0), (x1, -.65, .06), (x1, -.65, .18)], tuple(c * .93 for c in t), s, (1, 0, 0))
            quad(m, [(x0, -.65, .06), (x1, -.65, .18), (x0, -.65, .18), (x0 + .0005, -.65, .12)], tuple(c * .93 for c in t), s, (1, 0, 0))
    m.loose.append("*")


@model("townFlowers", "Blumenkasten", "Flower box", "town", [1, .345, .31], variants=2, tris=(40, 320))
def town_flowers(m, v):
    """Geraniums hanging over a brown box: leaves below, blossoms above and in front."""
    easy(m)
    m.shade = .9
    with m.part("box"):
        box(m, -.5, .5, -.06, .12, .06, .22, (.16, .09, .05), "flrtd")
    rng = m.rng
    red = ((.62, .025, .02), (.72, .07, .06)) if not v else ((.62, .10, .22), (.75, .55, .58))
    for i in range(46):
        leaf = i < 20
        x, a = rng.uniform(-.46, .46), rng.uniform(0, 1)
        y, z = -.02 - .11 * math.sin(a * 3.1), .05 + .31 * (1 - a) if not leaf else .03 + .28 * (1 - a)
        r = rng.uniform(.035, .055) if not leaf else rng.uniform(.045, .065)
        c = (rng.uniform(.05, .09), rng.uniform(.14, .22), .03) if leaf else red[rng.randrange(2)]
        up = V((rng.uniform(-.5, .5), rng.uniform(-1, -.2), rng.uniform(.2, 1))).normalized()
        side = up.cross(V((0, 0, 1))).normalized() * r
        o = up.cross(side).normalized() * r
        p = V((x, y - (.0 if leaf else .025), z))
        with m.part(f"f{i}"):
            quad(m, [p - side - o, p + side - o * .6, p + side * .8 + o, p - side * .8 + o * .8], c)
    m.loose.append("*")


@model("townLamp", "Altstadtlaterne", "Old town lamp", "town", [.5, 3.7, .354], axis="y", variants=1, tris=(40, 260))
def town_lamp(m, v):
    m.reach, m.shade = .15, .6
    m.joint("*", "*")
    dark = (.045, .055, .050)

    def ring(r, n=6):
        return [(math.cos((i + .5) / n * math.tau) * r, math.sin((i + .5) / n * math.tau) * r) for i in range(n)]

    with m.part("pole"):
        prof = [(.11, 0), (.11, .35), (.07, .45), (.055, .9), (.04, 2.9), (.07, 2.98), (.045, 3.05)]
        for (r, z), (r2, z2) in zip(prof, prof[1:]):
            a, b = ring(r), ring(r2)
            for i in range(6):
                j = (i + 1) % 6
                quad(m, [(*a[i], z), (*a[j], z), (*b[j], z2), (*b[i], z2)], dark)
    with m.part("lantern"):
        for (r, z), (r2, z2), t in (((.12, 3.05), (.20, 3.42), (.72, .66, .50)), ((.25, 3.42), (.10, 3.60), dark), ((.05, 3.6), (.02, 3.7), dark), ((.045, 3.04), (.12, 3.05), dark), ((.20, 3.42), (.25, 3.42), dark)):
            a, b = ring(r, 4 if t is not dark or r > .09 else 4), ring(r2, 4)
            for i in range(4):
                j = (i + 1) % 4
                quad(m, [(*a[i], z), (*a[j], z), (*b[j], z2), (*b[i], z2)], t)
        for i in range(4):
            a, b = ring(.125, 4)[i], ring(.205, 4)[i]
            for k in range(2):
                s = V((-a[1], a[0], 0)).normalized() * .012
                p, q = V((*a, 3.05)), V((*b, 3.42))
                quad(m, [p - s, p + s, q + s, q - s] if k else [p + s, p - s, q - s, q + s], dark)
    m.fit_sloppy = True
    with m.part("arms"):
        box(m, -.25, .25, -.012, .012, 2.86, 2.885, dark, "fbtd")


@model("townParasol", "Sonnenschirm", "Parasol", "town", [3, 2.7, 3], axis="y", variants=1, tris=(20, 200))
def town_parasol(m, v):
    easy(m)
    n, R = 8, 1.5 / math.cos(math.pi / 8)
    c = [(math.cos((i + .5) / n * math.tau) * R, math.sin((i + .5) / n * math.tau) * R) for i in range(n)]
    with m.part("cloth"):
        for i in range(n):
            a, b = c[i], c[(i + 1) % n]
            A, B = (a[0] * .5, a[1] * .5), (b[0] * .5, b[1] * .5)
            t = .94 + .06 * (i % 2)
            quad(m, [(*a, 2.12), (*b, 2.12), (*B, 2.46), (*A, 2.46)], t)
            quad(m, [(*A, 2.46), (*B, 2.46), (B[0] * .02, B[1] * .02, 2.66), (A[0] * .02, A[1] * .02, 2.66)], t)
            quad(m, [(*b, 2.1), (*a, 2.1), (A[0] * .02, A[1] * .02, 2.6), (B[0] * .02, B[1] * .02, 2.6)], .55)
            quad(m, [(a[0], a[1], 1.95), (b[0], b[1], 1.95), (*b, 2.12), (*a, 2.12)], t * .92)
    with m.part("pole"):
        box(m, -.025, .025, -.025, .025, 0.06, 2.7, (.32, .22, .13), "flrb")
        box(m, -.28, .28, -.28, .28, 0, .07, (.30, .30, .29), "flrbt")
    m.loose.append("*")


@model("townTable", "Kaffeehaustisch mit Stühlen", "Café table with chairs", "town", [1.9, .9, .665], axis="y", variants=2, tris=(40, 400))
def town_table(m, v):
    """A small round table and two chairs, as they stand in front of every café."""
    easy(m)
    m.ground, m.shade = True, .6
    wood, dark = (.34, .19, .085), (.050, .046, .042)
    n = 8
    c = [(math.cos((i + .5) / n * math.tau) * .36, math.sin((i + .5) / n * math.tau) * .36) for i in range(n)]
    with m.part("table"):
        for i in range(0, n, 2):
            a, b, d = c[i], c[(i + 1) % n], c[(i + 2) % n]
            quad(m, [(*a, .74), (*b, .74), (*d, .74), (0, 0, .7401)], wood)
        for i in range(n):
            a, b = c[i], c[(i + 1) % n]
            quad(m, [(*a, .70), (*b, .70), (*b, .74), (*a, .74)], tuple(q * .7 for q in wood))
        box(m, -.025, .025, -.025, .025, .03, .71, dark, "flrb")
        box(m, -.22, .22, -.03, .03, 0, .035, dark, "flrbt")
        box(m, -.03, .03, -.22, .22, 0, .034, dark, "flrbt")
    for s in (-1, 1):
        with m.part(f"chair{s}"):
            x = s * .72
            seat = wood if v else dark
            box(m, x - .21, x + .21, -.21, .21, .42, .46, seat, "flrbtd")
            for dx in (-.19, .19):
                for dy in (-.19, .19):
                    box(m, x + dx - .014, x + dx + .014, dy - .014, dy + .014, 0, .42 if dx * s < 0 else .9, dark, "flrb")
            a, b = sorted((x + s * .19 - .012, x + s * .19 + .012))
            box(m, a, b, -.18, .18, .60, .86, seat, "flrbtd", along=(0, 1, 0))
    m.loose.append("*")


@model("townSign", "Ausleger", "Hanging sign", "town", [.1, .95, .9], axis="y", variants=1, tris=(20, 120))
def town_sign(m, v):
    """Wrought iron arm with an oval board, stands out from the wall. The wall is behind it."""
    easy(m)
    iron, gold = (.05, .05, .05), (.45, .33, .12)
    with m.part("arm"):
        box(m, -.015, .015, -.42, .45, .86, .89, iron, "flrtd")
        for i in range(4):
            t0, t1 = i / 4, (i + 1) / 4
            p = lambda t: (.45 - .6 * t, .45 + .42 * math.sin(t * math.pi / 2))
            (y0, z0), (y1, z1) = p(t0), p(t1)
            for x, o in ((-.008, 1), (.008, -1)):
                q = [(x, y0, z0), (x, y0, z0 + .03), (x, y1, z1 + .03), (x, y1, z1)]
                quad(m, q[::-1] if o > 0 else q, iron)
    with m.part("board"):
        n, r = 10, .27
        c = [(math.cos(i / n * math.tau) * r - .15, math.sin(i / n * math.tau) * .36 + .42) for i in range(n)]
        for x, o in ((-.02, -1), (.02, 1)):
            for k, t in ((1.0, gold), (.86, 1.0)):
                e = [((y + .15) * k - .15, (z - .42) * k + .42) for y, z in c]
                xx = x * (1 if k == 1 else 1.3)
                for i in range(1, n - 2, 2):
                    q = [(xx, *e[0]), (xx, *e[i]), (xx, *e[i + 1]), (xx, *e[i + 2])]
                    quad(m, q if o > 0 else q[::-1], t)
    with m.part("size"):
        box(m, -.05, .05, .44, .45, .40, .95, iron, "flr")
    m.loose.append("*")

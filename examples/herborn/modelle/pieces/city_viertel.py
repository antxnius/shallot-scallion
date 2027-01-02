# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Very light pieces for the newer quarters of a town: windows, doors, garage doors, balconies, shop fronts, dormers.

Painted parts are white, the kit gives the colour. The front looks to -Y, nothing has a back."""

from pieces.city import box, easy, quad
from toolkit.finish import model
from toolkit.model import V

GLASS = (.80, .86, .92)
DARK = (.075, .085, .095)


def frame(m, W, H, r, d, bars=(), sill=True, tone=1.0):
    """Four bars with their outer sides, upright bars at `bars`, a sill below."""
    f = -d / 2
    with m.part("frame"):
        box(m, -W / 2, -W / 2 + r, f, d / 2, 0, H, tone, "fl")
        box(m, W / 2 - r, W / 2, f, d / 2, 0, H, tone, "fr")
        box(m, -W / 2 + r, W / 2 - r, f, d / 2, H - r, H, tone, "f")
        quad(m, [(-W / 2, f, H), (W / 2, f, H), (W / 2, d / 2, H), (-W / 2, d / 2, H)], tone)
        box(m, -W / 2 + r, W / 2 - r, f, d / 2, 0, r, tone, "f" if sill else "fd")
        for x, w in bars:
            box(m, x - w / 2, x + w / 2, f, d / 2, r, H - r, tone, "f")


def pane(m, x0, x1, z0, z1, y, tone=GLASS, name="glass"):
    """Modern glass is even: the whole pane takes one point of the picture, so that it mirrors without waves."""
    with m.part(name):
        w = m.window("glass", 70, .2)
        m.face([V((x0, y, z0)), V((x1, y, z0)), V((x1, y, z1)), V((x0, y, z1))], [w.uv(0, 0), w.uv(.01, 0), w.uv(.01, .01), w.uv(0, .01)], tone)


def cloth(m, x0, x1, z0, z1, y=-.012, tone=.62, strip="cloth"):
    with m.part("cloth"):
        quad(m, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], tone, strip)


@model("vkWindow", "Fenster, sehr leicht", "Very light window", "town", [[1.1, 1.4, .1]] * 8, variants=8, tris=(10, 60))
def vk_window(m, v):
    """0: two leaves, 1: two leaves with curtains, 2: one leaf with the roller blind half down, 3: one leaf. 4 to 7: the same with a dark frame."""
    easy(m)
    dark, v = v > 3, v % 4
    W, H = 1.1, 1.4
    frame(m, W, H, .075, .1, ((0, .09),) if v < 2 else (), tone=DARK if dark else 1.0)
    pane(m, -W / 2, W / 2, 0, H, -.005)
    if v == 1:
        cloth(m, -W / 2, -W / 2 + .30, 0, H)
        cloth(m, W / 2 - .30, W / 2, 0, H, tone=.55)
    if v == 2:
        cloth(m, -W / 2, W / 2, H * .55, H, -.02, .78, "paint")


@model("vkWide", "Breites Fenster, sehr leicht", "Very light wide window", "town", [[2.2, 1.4, .1]] * 6, variants=6, tris=(10, 60))
def vk_wide(m, v):
    """0: three panes, 1: a wide and a narrow one with curtains, 2: four panes with an outside blind. 3 to 5: the same with a dark frame."""
    easy(m)
    dark, v = v > 2, v % 3
    W, H = 2.2, 1.4
    frame(m, W, H, .07, .1, (((-.37, .08), (.37, .08)), ((.45, .09),), ((-.55, .07), (0, .07), (.55, .07)))[v], tone=DARK if dark else 1.0)
    pane(m, -W / 2, W / 2, 0, H, -.005)
    if v == 1:
        cloth(m, -W / 2, -W / 2 + .45, 0, H)
        cloth(m, W / 2 - .3, W / 2, 0, H, tone=.55)
    if v == 2:
        cloth(m, -W / 2, W / 2, H * .62, H, -.02, .70, "paint")


@model("vkDoor", "Haustür, sehr leicht", "Very light front door", "town", [[1.2, 2.3, .14]] * 2, axis="y", variants=2, tris=(10, 70))
def vk_door(m, v):
    """0: a leaf with a narrow light and a pane beside it, 1: panelled leaf with a light above."""
    easy(m)
    W, H, f = 1.2, 2.3, -.07
    with m.part("frame"):
        box(m, -W / 2, -W / 2 + .08, f, .07, 0, H, 1, "flr")
        box(m, W / 2 - .08, W / 2, f, .07, 0, H, 1, "flr")
        box(m, -W / 2 + .08, W / 2 - .08, f, .07, H - .08, H, 1, "ftd")
    if v == 0:
        pane(m, .22, W / 2 - .08, 0, H - .08, .0)
        with m.part("leaf"):
            box(m, -W / 2 + .08, .24, -.02, .07, 0, H - .08, .72, "fr")
        pane(m, -.05, .08, .35, 1.95, -.024, name="slit")
    else:
        pane(m, -W / 2 + .08, W / 2 - .08, 1.95, H - .08, .0)
        with m.part("leaf"):
            box(m, -W / 2 + .08, W / 2 - .08, -.02, .07, 0, 1.97, .72, "ft")
            for z0, z1 in ((.15, .85), (1.0, 1.8)):
                for s in (-1, 1):
                    a, b = sorted((s * .05, s * .42))
                    quad(m, [(a, -.024, z0), (b, -.024, z0), (b, -.024, z1), (a, -.024, z1)], .55)
    with m.part("step"):
        box(m, -W / 2, W / 2, f - .0, .07, 0, .04, (.35, .34, .33), "ft")


@model("vkGarage", "Garagentor, sehr leicht", "Very light garage door", "town", [2.5, 2.2, .1], variants=1, tris=(10, 60))
def vk_garage(m, v):
    easy(m)
    W, H, f = 2.5, 2.2, -.05
    with m.part("frame"):
        box(m, -W / 2, -W / 2 + .07, f, .05, 0, H, .9, "flr")
        box(m, W / 2 - .07, W / 2, f, .05, 0, H, .9, "flr")
        box(m, -W / 2 + .07, W / 2 - .07, f, .05, H - .08, H, .9, "ftd")
    with m.part("leaf"):
        n = 5
        for i in range(n):
            z0, z1 = (H - .08) * i / n, (H - .08) * (i + 1) / n
            quad(m, [(-W / 2 + .07, -.005, z0 + .02), (W / 2 - .07, -.005, z0 + .02), (W / 2 - .07, -.005, z1), (-W / 2 + .07, -.005, z1)], .97, along=(1, 0, 0))
            quad(m, [(-W / 2 + .07, .0, z0), (W / 2 - .07, .0, z0), (W / 2 - .07, -.005, z0 + .02), (-W / 2 + .07, -.005, z0 + .02)], .42, along=(1, 0, 0))


@model("vkBalcony", "Balkon, sehr leicht", "Very light balcony", "town", [[3, 1.15, 1.3]] * 2, variants=2, tris=(10, 120))
def vk_balcony(m, v):
    """The floor reaches from 0 to .15, above it a parapet (0) or bars (1). The wall is behind it."""
    easy(m)
    W, D, H = 3.0, 1.3, 1.15
    f, b = -D / 2, D / 2
    with m.part("slab"):
        box(m, -W / 2, W / 2, f, b, 0, .15, (.55, .54, .52), "flrtd", "plaster")
    with m.part("rail"):
        if v == 0:
            box(m, -W / 2, W / 2, f, f + .05, .2, H, 1, "fbt", "plaster")
            for s in (-1, 1):
                x = s * (W / 2 - .025)
                box(m, x - .025, x + .025, f + .05, b, .2, H, .93, "lrt", "plaster")
        else:
            box(m, -W / 2, W / 2, f, f + .05, H - .05, H, 1, "fbtd")
            for s in (-1, 1):
                x = s * (W / 2 - .025)
                box(m, x - .025, x + .025, f + .05, b, H - .05, H, 1, "lrt")
                for i in range(1, 4):
                    y = f + D * i / 4
                    box(m, x - .012, x + .012, y - .012, y + .012, .15, H - .05, .9, "lr")
            for i in range(13):
                x = -W / 2 + .012 + (W - .024) * i / 12
                box(m, x - .012, x + .012, f + .012, f + .036, .15, H - .05, .95, "fb")


@model("vkShop", "Ladenfront, sehr leicht", "Very light shop front", "town", [[2.4, 2.8, .3]] * 2, variants=2, tris=(10, 120))
def vk_shop(m, v):
    """The frame alone, glass and room are vkGoods. 0: shop window with a foot and a light above, 1: glass wall down to the floor."""
    easy(m)
    W, H, f, b = 2.4, 2.8, -.15, .15
    low = (.35, .08)[v]
    with m.part("frame"):
        box(m, -W / 2, -W / 2 + .07, f, b, 0, H, 1, "flr")
        box(m, W / 2 - .07, W / 2, f, b, 0, H, 1, "flr")
        box(m, -W / 2 + .07, W / 2 - .07, f, b, H - .09, H, 1, "fd")
        box(m, -W / 2 + .07, W / 2 - .07, f, b, 0, low, .9, "ft")
        quad(m, [(-W / 2, f, H), (W / 2, f, H), (W / 2, b, H), (-W / 2, b, H)], 1)
        if v:
            box(m, -.03, .03, f + .02, b, low, H - .09, 1, "flr")
            box(m, -W / 2 + .07, W / 2 - .07, f + .02, b, 2.05, 2.11, 1, "f")
        else:
            box(m, -W / 2 + .07, W / 2 - .07, f + .02, b, 2.3, 2.35, 1, "fd")


@model("vkGoods", "Auslage, sehr leicht", "Very light shop display", "town", [[2.4, 2.8, .1]] * 4, variants=4, tris=(2, 90))
def vk_goods(m, v):
    """Behind vkShop: 0 to 2 a warm room with things in front of it, 3 a plain pane."""
    easy(m)
    m.shade = .3
    W, H, f, b = 2.4, 2.8, -.05, .05
    low = .33 if v < 3 else .07
    a = W / 2 - .05
    if v == 3:
        pane(m, -W / 2, W / 2, 0, H, .0, (.72, .82, .90))
        with m.part("edge"):
            quad(m, [(-W / 2, f, 0), (-W / 2 + .01, f, 0), (-W / 2 + .01, f, .01), (-W / 2, f, .01)], .1)
            quad(m, [(W / 2 - .01, b, 0), (W / 2, b, 0), (W / 2, b, .01), (W / 2 - .01, b, .01)], .1)
        return

    def plain(pts, tones):
        w = m.window("plaster", 60, .2)
        w.x, w.y = 180, 60
        m.face([V(p) for p in pts], [w.uv(0, 0), w.uv(.1, 0), w.uv(.1, .1), w.uv(0, .1)], tones)

    warm = ((.40, .32, .22), (.34, .33, .31), (.38, .28, .19))[v]
    t = lambda k: tuple(c * k for c in warm)
    with m.part("room"):
        plain([(-W / 2, b, 0), (W / 2, b, 0), (W / 2, b, H), (-W / 2, b, H)], [t(.10), t(.10), t(.9), t(.9)])
    hues = ((.45, .07, .05), (.60, .48, .20), (.06, .16, .30), (.62, .60, .55), (.10, .26, .12), (.50, .22, .08), (.20, .08, .16), (.66, .62, .50), (.30, .36, .40))
    rng = m.rng
    with m.part("goods"):
        if v == 1:
            for i in range(4):
                x = -.8 + i * .53
                z = low + rng.uniform(.3, .45)
                c = hues[rng.randrange(9)]
                h = rng.uniform(.6, .85)
                box(m, x - .18, x + .18, f, .04, z, z + h, c, "flr")
                box(m, x - .07, x + .07, f + .02, .04, z + h, z + h + .16, (.42, .34, .28), "f")
                box(m, x - .09, x + .09, f + .02, .04, low - .3, z, tuple(q * .5 for q in c), "f")
        else:
            for s, z in enumerate((low, low + .62, low + 1.22)):
                box(m, -a, a, f, .04, z - .04, z, (.35, .26, .17), "ft")
                x = -a + .06
                while x < a - .35:
                    w = rng.uniform(.14, .38)
                    box(m, x, x + w, f + .01, .04, z, z + rng.uniform(.14, .42), hues[rng.randrange(9)], "f")
                    x += w + rng.uniform(.03, .22)
    m.loose.append("*")


@model("vkDormer", "Gaube, sehr leicht", "Very light dormer", "town", [[1.5, 1.9, 2]] * 2, axis="y", variants=2, tris=(8, 40))
def vk_dormer(m, v):
    """0: small gable, 1: lean-to roof. Walls and roof without the window; the back end lies in the roof."""
    easy(m)
    W, D, E, H = 1.3, 2.0, 1.3, 1.9
    f, b, w, o = -D / 2 + .1, D / 2, W / 2, .1
    with m.part("walls"):
        if v == 0:
            quad(m, [(-w, f, 0), (w, f, 0), (w, f, E), (-w, f, E)], 1)
            m.flat([(-w, f, E), (w, f, E), (0, f, H - .06)], m.window("paint", 70, .9), 1, (1, 0, 0))
        else:
            quad(m, [(-w, f, 0), (w, f, 0), (w, f, H - .32), (-w, f, H - .32)], 1)
        top = E if v == 0 else H - .32
        for s in (-1, 1):
            q = [(s * w, f, 0), (s * w, b, 0), (s * w, b, top), (s * w, f, top)]
            quad(m, q if s > 0 else q[::-1], .9)
    with m.part("roof"):
        if v == 0:
            for s in (-1, 1):
                x, z = s * (w + o), E - o * (H - E) / w
                q = [(x, f - .1, z), (x, b, z), (0, b, H), (0, f - .1, H)]
                quad(m, q if s > 0 else q[::-1], .85, along=(0, 1, 0))
                e = [(x, f - .1, z - .08), (x, f - .1, z), (0, f - .1, H), (0, f - .1, H - .1)]
                quad(m, e[::-1] if s < 0 else e, .6)
        else:
            quad(m, [(-w - o, f - .1, H - .32), (w + o, f - .1, H - .32), (w + o, b, H), (-w - o, b, H)], .85, along=(1, 0, 0))
            quad(m, [(-w - o, f - .1, H - .42), (w + o, f - .1, H - .42), (w + o, f - .1, H - .32), (-w - o, f - .1, H - .32)], .6)
            for s in (-1, 1):
                q = [(s * (w + o), f - .1, H - .42), (s * (w + o), b, H - .1), (s * (w + o), b, H), (s * (w + o), f - .1, H - .32)]
                quad(m, q if s > 0 else q[::-1], .6)


@model("vkBrace", "Fachwerkfigur, sehr leicht", "Very light timber figure", "town", [[1, 1, .04]] * 3, variants=3, tris=(2, 30))
def vk_brace(m, v):
    """Flat timbers in a field of 1 by 1 m: 0 a cross, 1 two struts leaning together, 2 one strut."""
    easy(m)
    w = .085
    with m.part("timber"):
        for i, (a, b) in enumerate((((-.5, .5), (.5, -.5)), ((-.48, -.08), (.48, .08)), ((-.45, .45),))[v]):
            y = -.02 + .004 * i
            lo, hi = (max(-.5, a - w), min(.5, a + w)), (max(-.5, b - w), min(.5, b + w))
            p = [(lo[0], y, 0), (lo[1], y, 0), (hi[1], y, 1), (hi[0], y, 1)]
            quad(m, p, .97, along=(hi[0] - lo[0], 0, 1))
            quad(m, [(lo[1], y, 0), (lo[1], .02, 0), (hi[1], .02, 1), (hi[1], y, 1)], .75, along=(0, 0, 1))
            quad(m, [(lo[0], .02, 0), (lo[0], y, 0), (hi[0], y, 1), (hi[0], .02, 1)], .75, along=(0, 0, 1))


@model("vkSkylight", "Dachfenster, sehr leicht", "Very light roof window", "town", [.9, 1.3, .08], axis="y", variants=1, tris=(8, 30))
def vk_skylight(m, v):
    easy(m)
    frame(m, .9, 1.3, .07, .08, sill=False, tone=DARK)
    pane(m, -.45, .45, 0, 1.3, -.02)

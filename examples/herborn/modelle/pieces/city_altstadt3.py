# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Second set of very light pieces for the old town: shop displays, plain panes, awnings, signs, bars and far windows.

Painted parts are white, the kit gives the colour. The front looks to -Y, nothing has a back."""

from pieces.city import box, easy, quad
from toolkit.finish import model
from toolkit.model import V


def even(m, pts, tones, strip="plaster"):
    """A surface without any pattern: all corners take (nearly) the same point of the picture. One tone, or one for each corner."""
    w = m.window(strip, 60, .2)
    w.x, w.y = 180, 60
    e = .002
    uv = [w.uv(0, 0), w.uv(e, 0), w.uv(e, e), w.uv(0, e)][:len(pts)]
    m.face([V(p) for p in pts], uv, tones)


def calm(m, x0, x1, z0, z1, y, tone):
    """Glass that mirrors without waves or grain."""
    w = m.window("glass", 70, .2)
    e = .03
    m.face([V((x0, y, z0)), V((x1, y, z0)), V((x1, y, z1)), V((x0, y, z1))], [w.uv(.5, .5), w.uv(.5 + e, .5), w.uv(.5 + e, .5 + e), w.uv(.5, .5 + e)], tone)


def k(c, f):
    return tuple(q * f for q in c)


HUES = dict(wine=(.26, .045, .05), navy=(.05, .08, .16), sand=(.50, .42, .30), cream=(.62, .58, .48), moss=(.13, .18, .10), rust=(.40, .16, .07), slate=(.17, .20, .23), ochre=(.48, .33, .10), rose=(.48, .26, .24), black=(.05, .05, .055), wood=(.26, .17, .10))


@model("vkAuslageB", "Auslage, sehr leicht", "Very light shop display", "town", [[2.4, 2.8, .1]] * 6, variants=6, tris=(2, 110))
def vk_auslage(m, v):
    """Behind vkShop. 0 shelves with parcels and jars, 1 dresses and coats, 2 dark room behind plain glass, 3 baskets on a counter, 4 coats and a poster, 5 a poster and plants."""
    easy(m)
    m.shade = .3
    W, H, f, b = 2.4, 2.8, -.05, .05
    low = .33
    rng = m.rng
    # the room: dark at the floor, warm and brighter below the ceiling, the light falls off to one side
    warm = ((.40, .32, .22), (.42, .36, .29), (.11, .12, .13), (.44, .34, .20), (.36, .33, .30), (.30, .28, .25))[v]
    top, mid = (.95, .50) if v != 2 else (1.25, .70)
    with m.part("room"):
        for z0, z1, t0, t1 in ((0, 1.1, .16, mid), (1.1, H, mid, top)):
            even(m, [(-W / 2, b, z0), (W / 2, b, z0), (W / 2, b, z1), (-W / 2, b, z1)], [k(warm, t0), k(warm, t0 * .8), k(warm, t1 * .8), k(warm, t1)])
        if v == 2:
            box(m, -W / 2, W / 2, f, b, 0, .02, .1, "f")
            # a slanting reflection keeps the dark pane from looking like a board
            even(m, [(-.75, b - .012, low), (-.25, b - .012, low), (.55, b - .012, H), (.0, b - .012, H)], [k(warm, .45), k(warm, .40), k(warm, 1.28), k(warm, 1.32)])

    def body(x, hue, kind, h):
        """A dress form: shoulders, waist, hem, split down the middle so that one half lies in the shade."""
        c, z = HUES[hue], low + .42
        sh, wa, he = ((.19, .125, .235), (.215, .185, .22), (.20, .15, .17))[kind]
        zs = (z, z + h * .55, z + h * .93, z + h)
        xs = (he, wa, sh, .055)
        for s, t in ((-1, 1.25), (1, .75)):
            for i in range(3):
                q = [(x, f, zs[i]), (x + s * xs[i], f + .03, zs[i]), (x + s * xs[i + 1], f + .03, zs[i + 1]), (x, f, zs[i + 1])]
                u = (k(c, t * .95), k(c, t * .7), k(c, t * .8), k(c, t * 1.05))
                even(m, q if s > 0 else q[::-1], list(u if s > 0 else u[::-1]))
            if kind:
                q = [(x + s * (sh + .015), f + .02, z + h * .30), (x + s * (sh + .075), f + .035, z + h * .32), (x + s * sh, f + .03, z + h * .93), (x + s * (sh - .07), f + .02, z + h * .90)]
                even(m, q if s > 0 else q[::-1], k(c, t * .62))
        even(m, [(x - .045, f + .01, z + h), (x + .045, f + .01, z + h), (x + .04, f + .01, z + h + .09), (x - .04, f + .01, z + h + .09)], (.42, .34, .26))
        even(m, [(x - .012, f + .03, low), (x + .012, f + .03, low), (x + .012, f + .03, z), (x - .012, f + .03, z)], (.10, .09, .08))

    with m.part("goods"):
        if v == 1:
            for i, (x, hue, kind, h) in enumerate(((-.82, "wine", 0, .98), (-.28, "sand", 1, .92), (.30, "moss", 0, 1.0), (.84, "navy", 2, .86))):
                body(x, hue, kind, h)
        elif v == 4:
            body(-.80, "slate", 1, .95)
            body(-.26, "cream", 0, 1.0)
            body(.92, "rust", 1, .92)
            box(m, .12, .62, f + .02, b, low + .55, low + 1.25, HUES["ochre"], "f")
            even(m, [(.17, f + .015, low + .60), (.57, f + .015, low + .60), (.57, f + .015, low + .98), (.17, f + .015, low + .98)], HUES["cream"])
        elif v == 0:
            for z in (low, low + .58, low + 1.14):
                box(m, -1.13, 1.13, f, b, z - .035, z, HUES["wood"], "ft")
                x = -1.05
                while x < .9:
                    w, h = rng.uniform(.10, .30), rng.uniform(.14, .38)
                    even(m, [(x, f + .02, z), (x + w, f + .02, z), (x + w, f + .02, z + h), (x, f + .02, z + h)], k(HUES[rng.choice(sorted(set(HUES) - {"black", "wood"}))], rng.uniform(.55, .95)))
                    x += w + rng.uniform(.03, .20)
        elif v == 3:
            box(m, -1.13, 1.13, f, b, low + .28, low + .36, HUES["wood"], "ft")
            even(m, [(-1.13, f + .03, 0), (1.13, f + .03, 0), (1.13, f + .03, low + .28), (-1.13, f + .03, low + .28)], k(HUES["wood"], .55))
            for i in range(5):
                x = -.88 + i * .44 + rng.uniform(-.03, .03)
                w, h = rng.uniform(.15, .19), rng.uniform(.10, .16)
                even(m, [(x - w * .8, f + .015, low + .36), (x + w * .8, f + .015, low + .36), (x + w, f + .015, low + .36 + h), (x - w, f + .015, low + .36 + h)], (.34, .22, .11))
                c = HUES[("ochre", "rust", "sand", "ochre", "wine")[i]]
                even(m, [(x - w, f + .02, low + .36 + h), (x + w, f + .02, low + .36 + h), (x + w * .5, f + .02, low + .36 + h + .10), (x - w * .5, f + .02, low + .36 + h + .10)], k(c, .9))
            for i in range(3):
                x = -.7 + i * .7
                even(m, [(x - .13, f + .03, 2.02), (x + .13, f + .03, 2.02), (x + .05, f + .03, 2.2), (x - .05, f + .03, 2.2)], (.80, .66, .36))
        elif v == 5:
            even(m, [(-.78, f + .02, low + .30), (-.02, f + .02, low + .30), (-.02, f + .02, low + 1.38), (-.78, f + .02, low + 1.38)], HUES["cream"])
            even(m, [(-.72, f + .015, low + .74), (-.08, f + .015, low + .74), (-.08, f + .015, low + 1.32), (-.72, f + .015, low + 1.32)], k(HUES["wine"], 1.3))
            for z in (.44, .56):
                even(m, [(-.66, f + .015, low + z), (-.20, f + .015, low + z), (-.20, f + .015, low + z + .05), (-.66, f + .015, low + z + .05)], HUES["slate"])
            for x, s in ((.38, 1.0), (.88, 1.25)):
                even(m, [(x - .09, f + .01, low), (x + .09, f + .01, low), (x + .12, f + .01, low + .22), (x - .12, f + .01, low + .22)], HUES["rust"])
                for a in (-.20, -.07, .07, .20):
                    even(m, [(x + a * .25 - .03, f + .005, low + .2), (x + a * .25 + .03, f + .005, low + .2), (x + a * s * 1.3, f + .005, low + .2 + (.62 - abs(a)) * s)], k(HUES["moss"], 1.5 - abs(a) * 3))
    m.loose.append("*")


@model("vkScheibeB", "Glasscheibe, ruhig", "Calm pane", "town", [2.4, 2.8, .02], variants=1, tris=(2, 10))
def vk_scheibe(m, v):
    easy(m)
    m.shade = .3
    calm(m, -1.2, 1.2, 0, 2.8, -.01, (.60, .70, .78))
    with m.part("edge"):
        even(m, [(-1.2, .01, 0), (-1.19, .01, 0), (-1.19, .01, .01), (-1.2, .01, .01)], .1)
        even(m, [(1.19, .01, 2.79), (1.2, .01, 2.79), (1.2, .01, 2.8), (1.19, .01, 2.8)], .1)
    m.loose.append("*")


@model("vkMarkise", "Markise, sehr leicht", "Very light awning", "town", [[2.4, .8, 1.1]] * 2, variants=2, tris=(6, 50))
def vk_markise(m, v):
    """Cloth from the wall out over the pavement with a short valance. 1: striped."""
    easy(m)
    W, f, b, n = 2.4, -.55, .55, (1, 6)[v]
    with m.part("cloth"):
        for i in range(n):
            x0, x1 = -W / 2 + W * i / n, -W / 2 + W * (i + 1) / n
            t = (1, 1, 1) if i % 2 == 0 else (.36, .36, .36)
            quad(m, [(x0, f, .18), (x1, f, .18), (x1, b, .8), (x0, b, .8)], t, "paint", (0, 1, 0))
            quad(m, [(x0, f, 0), (x1, f, 0), (x1, f, .18), (x0, f, .18)], k(t, .9), "paint", (1, 0, 0))
        quad(m, [(W / 2, f + .01, .17), (-W / 2, f + .01, .17), (-W / 2, b, .78), (W / 2, b, .78)], .45, "paint", (0, 1, 0))
        quad(m, [(W / 2, f + .01, 0), (-W / 2, f + .01, 0), (-W / 2, f + .01, .17), (W / 2, f + .01, .17)], .45, "paint", (1, 0, 0))
    m.loose.append("*")


@model("vkAusleger", "Ladenschild am Haus, sehr leicht", "Very light hanging sign", "town", [[.068, .7, .9], [.068, .78, .9]], axis="y", variants=2, tris=(10, 60))
def vk_ausleger(m, v):
    """A bar from the wall and a board below it, to be read along the street. 0 square, 1 a shield that gets narrow."""
    easy(m)
    with m.part("bar"):
        box(m, -.015, .015, -.45, .45, .74, .78, (.06, .06, .065), "lrftd")
    with m.part("board"):
        if v == 0:
            box(m, -.03, .03, -.40, .22, .08, .68, 1, "lrf")
            for s in (-1, 1):
                q = [(s * .034, .15, .18), (s * .034, -.33, .18), (s * .034, -.33, .58), (s * .034, .15, .58)]
                quad(m, q if s < 0 else q[::-1], (.80, .68, .42))
        else:
            for s in (-1, 1):
                q = [(s * .03, .05, .0), (s * .03, -.23, .0), (s * .03, -.40, .68), (s * .03, .22, .68)]
                quad(m, q if s < 0 else q[::-1], 1)
                q = [(s * .034, .02, .14), (s * .034, -.20, .14), (s * .034, -.30, .58), (s * .034, .12, .58)]
                quad(m, q if s < 0 else q[::-1], (.80, .68, .42))
            quad(m, [(-.03, -.23, 0), (.03, -.23, 0), (.03, -.40, .68), (-.03, -.40, .68)], .8)
    m.loose.append("*")


@model("vkLeiste", "Leiste, sehr leicht", "Very light bar", "town", [[1, .18, .14]] * 2, variants=2, tris=(4, 20))
def vk_leiste(m, v):
    """Front, top and underside of a bar: gutters and the boards along a gable. 1: with ends."""
    easy(m)
    box(m, -.5, .5, -.07, .07, 0, .18, 1, "ftdlr" if v else "ftd", along=(1, 0, 0), density=60)


@model("vkFensterB", "Fenster, fern und ruhig", "Far window, calm", "town", [[1, 1.5, .1]] * 4, variants=4, tris=(10, 60))
def vk_fenster(m, v):
    """0 dark room, 1 curtains at both sides, 2 blind half down, 3 net curtain over the lower half. Glass without waves."""
    easy(m)
    w, h, r = .5, 1.5, .075
    with m.part("glass"):
        calm(m, -w, w, 0, h, -.005, (.72, .78, .82))
    if v:
        with m.part("curtain"):
            for a, b, z0, z1, t in (((-w, -w + .27, 0, h, .50), (w - .24, w, 0, h, .44)), ((-w, w, h * .55, h, .66),), ((-w, w, 0, h * .46, .52),))[v - 1]:
                even(m, [(a, -.012, z0), (b, -.012, z0), (b, -.012, z1), (a, -.012, z1)], [k((1, .97, .90), t * q) for q in (.8, .8, 1, 1)])
    with m.part("frame"):
        for x0, x1, z0, z1 in ((-w, -w + r, 0, h), (w - r, w, 0, h), (-w, w, h - r, h), (-w, w, 0, r), (-.045, .045, 0, h)):
            box(m, x0, x1, -.05, .05, z0, z1, 1.0, "f" + ("l" if x0 == -w and x1 < 0 else "r" if x1 == w and x0 > 0 else "d" if z0 == 0 and x0 == -w else ""))
        box(m, -w + r, w - r, -.04, .05, h * .66, h * .66 + .05, .95, "f")


@model("vkPfosten", "Pfosten, sehr leicht", "Very light post", "town", [[.18, 2, .14]], axis="y", variants=1, tris=(4, 20))
def vk_pfosten(m, v):
    """Front and both sides of an upright timber or a down pipe."""
    easy(m)
    box(m, -.09, .09, -.07, .07, 0, 2, 1, "flr", along=(0, 0, 1), density=60)


@model("vkLeisteLang", "Lange Leiste, sehr leicht", "Long bar, very light", "town", [[6, .18, .14]] * 2, variants=2, tris=(4, 20))
def vk_leiste_lang(m, v):
    """The same bar six metres long: one piece for a whole eave or gable. 1: with ends."""
    easy(m)
    box(m, -3, 3, -.07, .07, 0, .18, 1, "ftdlr" if v else "ftd", along=(1, 0, 0), density=60)

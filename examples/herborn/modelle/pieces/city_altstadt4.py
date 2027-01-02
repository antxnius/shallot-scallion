# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""The light windows and doors of the newer quarters once more, with glass that mirrors without grain, and balconies without gaps.

The older panes took a single point of the shared picture: the relief then turns at random from pixel to pixel and the line
where the mirrored ground begins falls apart into grains (see city_gzneu.py). Curtains are plain cloth, without the wood-like stripes."""

from pieces.city import box, easy
from pieces.city_altstadt3 import even
from pieces.city_gzneu import calm
from pieces.city_viertel import DARK, frame, quad
from toolkit.finish import model

GLASS = (.80, .86, .92)
LINEN = (.60, .575, .53)


def pane(m, x0, x1, z0, z1, y, tone=GLASS, name="glass"):
    with m.part(name):
        calm(m, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], tone)


def cloth(m, x0, x1, z0, z1, y=-.012, t=1.0):
    with m.part("cloth"):
        even(m, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], [tuple(c * t * q for c in LINEN) for q in (.72, .80, 1, .92)])


def blind(m, x0, x1, z0, z1, t=.66):
    """Slats of a roller blind: a few soft steps of light and dark."""
    with m.part("cloth"):
        even(m, [(x0, -.02, z0), (x1, -.02, z0), (x1, -.02, z1), (x0, -.02, z1)], [(t * q, t * q, t * q * .97) for q in (1, 1, .84, .84)])
        even(m, [(x0, -.026, z0), (x1, -.026, z0), (x1, -.026, z0 + .035), (x0, -.026, z0 + .035)], (t * .55,) * 3)


@model("vkWindowC", "Fenster, sehr leicht, ruhiges Glas", "Very light window, calm glass", "town", [[1.1, 1.4, .1]] * 8, variants=8, tris=(10, 60))
def window(m, v):
    """0: two leaves, 1: two leaves with curtains, 2: one leaf with the roller blind half down, 3: one leaf. 4 to 7: the same with a dark frame."""
    easy(m)
    dark, v = v > 3, v % 4
    W, H = 1.1, 1.4
    frame(m, W, H, .075, .1, ((0, .09),) if v < 2 else (), tone=DARK if dark else 1.0)
    pane(m, -W / 2, W / 2, 0, H, -.005)
    if v == 1:
        cloth(m, -W / 2, -W / 2 + .30, 0, H)
        cloth(m, W / 2 - .26, W / 2, 0, H, t=.9)
    if v == 2:
        blind(m, -W / 2, W / 2, H * .55, H)


@model("vkWideC", "Breites Fenster, sehr leicht, ruhiges Glas", "Very light wide window, calm glass", "town", [[2.2, 1.4, .1]] * 6, variants=6, tris=(10, 60))
def wide(m, v):
    """0: three panes, 1: a wide and a narrow one with curtains, 2: four panes with an outside blind. 3 to 5: the same with a dark frame."""
    easy(m)
    dark, v = v > 2, v % 3
    W, H = 2.2, 1.4
    frame(m, W, H, .07, .1, (((-.37, .08), (.37, .08)), ((.45, .09),), ((-.55, .07), (0, .07), (.55, .07)))[v], tone=DARK if dark else 1.0)
    pane(m, -W / 2, W / 2, 0, H, -.005)
    if v == 1:
        cloth(m, -W / 2, -W / 2 + .40, 0, H)
        cloth(m, W / 2 - .28, W / 2, 0, H, t=.9)
    if v == 2:
        blind(m, -W / 2, W / 2, H * .62, H, .60)


@model("vkDoorC", "Haustür, sehr leicht, ruhiges Glas", "Very light front door, calm glass", "town", [[1.2, 2.3, .14]] * 2, axis="y", variants=2, tris=(10, 70))
def door(m, v):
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
        box(m, -W / 2, W / 2, f, .07, 0, .04, (.35, .34, .33), "ft")


@model("vkSkylightC", "Dachfenster, sehr leicht, ruhiges Glas", "Very light roof window, calm glass", "town", [.9, 1.3, .08], axis="y", variants=1, tris=(8, 30))
def skylight(m, v):
    easy(m)
    frame(m, .9, 1.3, .07, .08, sill=False, tone=DARK)
    pane(m, -.45, .45, 0, 1.3, -.02)


@model("vkBalconyC", "Balkon, sehr leicht, geschlossene Ecken", "Very light balcony, closed corners", "town", [[3, 1.15, 1.3]] * 2, variants=2, tris=(10, 120))
def balcony(m, v):
    """The parapet (0) hangs in front of the floor slab and meets at the corners; the bars (1) stand on the slab. The wall is behind it."""
    easy(m)
    W, D, H = 3.0, 1.3, 1.15
    f, b, i = -D / 2, D / 2, .05 if v == 0 else 0
    with m.part("slab"):
        box(m, -W / 2 + i, W / 2 - i, f + i, b, 0, .15, (.55, .54, .52), "td" if v == 0 else "flrtd", "plaster")
    with m.part("rail"):
        if v == 0:
            z = -.0
            box(m, -W / 2, W / 2, f, f + i, z, H, 1, "flrtd", "plaster")
            quad(m, [(W / 2 - i, f + i, .15), (-W / 2 + i, f + i, .15), (-W / 2 + i, f + i, H), (W / 2 - i, f + i, H)], .86, "plaster")
            for s in (-1, 1):
                x = s * (W / 2 - i / 2)
                box(m, x - i / 2, x + i / 2, f + i, b, z, H, .97, "lrtd", "plaster")
        else:
            box(m, -W / 2, W / 2, f, f + .05, H - .05, H, 1, "fbtdlr")
            for s in (-1, 1):
                x = s * (W / 2 - .025)
                box(m, x - .025, x + .025, f + .05, b, H - .05, H, 1, "lrtd")
                for k in range(1, 4):
                    y = f + D * k / 4
                    box(m, x - .012, x + .012, y - .012, y + .012, .15, H - .05, .9, "lr")
            for k in range(13):
                x = -W / 2 + .012 + (W - .024) * k / 12
                box(m, x - .012, x + .012, f + .012, f + .036, .15, H - .05, .95, "fb")

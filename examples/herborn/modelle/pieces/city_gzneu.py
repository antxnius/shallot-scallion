# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Calm glass for the houses of about 1900, the station and the train, and dormers whose roof can be seen from below.

Glass mirrors along the relief of the shared picture. A pane that takes a single point of it has no direction there any more:
the relief then turns at random from pixel to pixel and the mirrored edges fall apart into grains. A pane that takes a whole
piece gets waves of several degrees. So every pane here is laid over the three flattest pixels of the strip, never over less."""

from pieces import city_bahnhof as station
from pieces import city_zug as train
from pieces.city import box, easy, quad
from toolkit.finish import model
from toolkit.model import V

SHEET, CALM = 2048, (1004.5, 1698.5, 3)                    # place and size in pixels


def calm(m, pts, tone, normals=None):
    """A pane over the calm place of the glass strip, upright like the rest of the sheet."""
    p = [V(q) for q in pts]
    n = (p[1] - p[0]).cross(p[2] - p[0]).normalized()
    a = V((-n.y, n.x, 0))
    a = a.normalized() if a.length > .05 else V((1, 0, 0))
    b = n.cross(a)
    l, h = [q.dot(a) for q in p], [q.dot(b) for q in p]
    u, v = max(max(l) - min(l), 1e-6), max(max(h) - min(h), 1e-6)
    x, y, k = CALM
    m.face(p, [((x + k * (i - min(l)) / u) / SHEET, 1 - (y + k * (j - min(h)) / v) / SHEET) for i, j in zip(l, h)], tone, 0, normals)


def with_calm(module, name, body, m, v):
    """Runs a model of another file with its glass laid calmly."""
    old = getattr(module, name)

    def new(m, pts, tone=1.0, strip="paint", *rest, **more):
        if strip == "glass":
            calm(m, pts, tone, more.get("normals", rest[0] if rest and name == "put" else None))
        else:
            old(m, pts, tone, strip, *rest, **more)
    setattr(module, name, new)
    try:
        body(m, v)
    finally:
        setattr(module, name, old)


@model("gzWindow", "Fenster um 1900, leicht", "Window of about 1900, light", "town", [[1, 1.5, .1]] * 3, variants=3, tris=(10, 60))
def window(m, v):
    """0: dark, 1: curtains at both sides, 2: blind half down."""
    easy(m)
    w, h, r = .5, 1.5, .075
    with m.part("glass"):
        calm(m, [(-w, -.005, 0), (w, -.005, 0), (w, -.005, h), (-w, -.005, h)], (.9, .8, .95)[v])
    if v:
        with m.part("curtain"):
            z = (0, 0, .55)[v]
            for s in ((-1, 1) if v == 1 else (0,)):
                a, b = ((-w, -w + .3) if s < 0 else (w - .26, w)) if s else (-w, w)
                quad(m, [(a, -.012, z), (b, -.012, z), (b, -.012, h), (a, -.012, h)], .5, "cloth")
    with m.part("frame"):
        for x0, x1, z0, z1 in ((-w, -w + r, 0, h), (w - r, w, 0, h), (-w, w, h - r, h), (-w, w, 0, r), (-.045, .045, 0, h)):
            box(m, x0, x1, -.05, .05, z0, z1, 1.0, "f" + ("l" if x0 == -w and x1 < 0 else "r" if x1 == w and x0 > 0 else ""))
        box(m, -w + r, w - r, -.04, .05, h * .66, h * .66 + .05, .95, "f")


@model("bfArchB", "Rundbogenfenster, groß, ruhiges Glas", "Large round-arched window, calm glass", "town", [[3, 3, .1], [6.6, 6.2, .1]], variants=2, tris=(60, 420))
def arch_window(m, v):
    with_calm(station, "quad", station.arch_window, m, v)


@model("czDarkB", "Zug, Scheiben und Fahrwerk, ruhiges Glas", "Train, glass and running gear, calm glass", "town", [c["size"] for c in train.CARS], axis="x", variants=2, tris=(200, 1400))
def dark(m, v):
    with_calm(train, "put", train.dark, m, v)


GAUBE = [[1.6, 1.9, 1.7], [1.5, 2.7, 1.5], [2.3, 1.35, 1.8]]
SLATE = (.19, .2, .215)


@model("gzDormerB", "Gaube, leicht, mit Untersicht", "Light dormer, closed from below", "town", GAUBE, axis="y", variants=3, tris=(12, 70))
def dormer(m, v):
    """Slate all over, the window is set in front. 0 gable, 1 pointed hood, 2 wide and low. Its back half is in the roof.
    The roof hangs over in front and at the sides, so it has an underside there."""
    easy(m)
    W, H, D = GAUBE[v]
    w, d, e = W / 2 - .12, D / 2, (1.25, 1.35, 1.15)[v]
    dark, light, below = SLATE, tuple(c * 1.25 for c in SLATE), (.20, .195, .185)
    o = W / 2
    with m.part("body"):
        box(m, -w, w, -d + .12, d, 0, e, light, "flr", "stone")
    with m.part("roof"):
        if v == 0:
            quad(m, [(-w, -d + .12, e), (w, -d + .12, e), (0, -d + .12, H - .05)], light, "stone")
            for s in (-1, 1):
                def side(p, tone, strip="stone"):
                    quad(m, p if s > 0 else p[::-1], tone, strip)
                side([(s * o, -d, e - .08), (s * o, d, e - .08), (0, d, H), (0, -d, H)], dark)
                side([(s * o, -d, e - .08), (0, -d, H), (0, -d, H - .12), (s * (o - .1), -d, e - .08)], (.5, .5, .48), "paint")
                side([(s * w, -d, e - .08), (s * w, d, e - .08), (s * o, d, e - .08), (s * o, -d, e - .08)], below, "paint")
                # the boards under the slope, from the edge in front to the gable wall
                side([(s * (o - .1), -d, e - .08), (0, -d, H - .12), (0, -d + .121, H - .12), (s * (o - .1), -d + .121, e - .08)], below, "paint")
        elif v == 1:
            q = [(-o, -d, e), (o, -d, e), (o, d, e), (-o, d, e)]
            r = [(x * .5, y * .5, e + .38) for x, y, _ in q]
            t = [(x * .02, y * .02, H - .3) for x, y, _ in q]
            for a, b in ((q, r), (r, t)):
                for i in range(4):
                    j = (i + 1) % 4
                    quad(m, [a[i], a[j], b[j], b[i]], dark, "stone")
            quad(m, q[::-1], tuple(c * .5 for c in dark), "stone")
            box(m, -.02, .02, -.02, .02, H - .32, H, (.4, .42, .42), "flrb")
        else:
            quad(m, [(-o, -d, e - .02), (o, -d, e - .02), (o, -d, e + .08), (-o, -d, e + .08)], (.5, .5, .48), "paint")
            quad(m, [(-o, -d, e + .08), (o, -d, e + .08), (o, d, H), (-o, d, H)], dark, "stone")
            # the underside follows the roof, level in front
            quad(m, [(-o, d, H - .1), (o, d, H - .1), (o, -d, e - .02), (-o, -d, e - .02)], below, "paint")
            for s in (-1, 1):
                p = [(s * w, -d + .12, e - .02), (s * w, d, e - .02), (s * w, d, H - .02), (s * w, -d + .12, e + .08)]
                quad(m, p if s > 0 else p[::-1], light, "stone")
                p = [(s * o, -d, e - .02), (s * o, d, H - .1), (s * o, d, H), (s * o, -d, e + .08)]
                quad(m, p if s > 0 else p[::-1], (.5, .5, .48), "paint")

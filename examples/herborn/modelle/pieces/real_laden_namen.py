# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Names of the shops as a sign painter would set them: every trade its own letters and its own order,
gold with a dark edge, lighter above and worn here and there. And what stands on the panes."""

import math

from pieces.real_laden import ease, mul, own_size
from pieces.real_laden_schild import curve, letters, sans, strokes, write
from toolkit.finish import model
from toolkit.model import TAU, V

EDGE = (.115, .085, .055)


def sheen(m, low=0.0, high=1.0):
    """Leaf gold: light above, a darker belt below the middle, a little light again at the foot."""
    def f(h):
        t = max(0, min(1, (h - low) / (high - low)))
        k = .80 + .28 * t - .22 * math.exp(-((t - .40) / .13) ** 2) + .10 * math.exp(-((t - .08) / .10) ** 2)
        return (k, k * (.97 + .03 * t), k * (.90 + .10 * t))
    return f


def gilded(m, text, size, x, z, name, edge=.034, thick=.007, **style):
    """One line of letters with a dark edge that lies behind them. x: middle."""
    sh = style.get("shear", 0)
    small = size < .08
    write(m, text, size, (x, 0, z), .0018, EDGE, name=name + ".edge", grow=edge / .10 * .05 * 2, flat=True, k=1 if small else 2, **style)
    write(m, text, size, (x, -.0019, z), thick, sheen(m), name=name, flat=small, k=1 if small else 2, **style)


def rule(m, x0, x1, z, name, r=.0022, swell=True):
    """A painted line that grows towards its middle."""
    from pieces.real_laden_ware import poly
    k = 1.9 if swell else 1
    n = 8 if swell else 1
    up = [(x0 + (x1 - x0) * i / n, r * (1 + (k - 1) * math.sin(math.pi * i / n))) for i in range(n + 1)]
    poly(m, [(x, -.004, z - h) for x, h in up] + [(x, -.004, z + h) for x, h in up[::-1]], (.95, .93, .86), name)


def diamond(m, x, z, r, name):
    from pieces.real_laden_ware import poly
    poly(m, [(x - r, -.004, z), (x, -.004, z - r * 1.3), (x + r, -.004, z), (x, -.004, z + r * 1.3)], (1, .98, .9), name)


def width(text, size, **s):
    return (letters(text, s.get("pen"), s.get("gap", .075))[1] * s.get("stretch", 1) + s.get("shear", 0)) * size


DECO = dict(pen=.088, gap=.20)
SLAB = dict(pen=.158, slab=True, gap=.085)
ROMAN = dict(hair=.072)
SLANT = dict(hair=.070, shear=.20, gap=.060)
BOLD = dict(pen=.170, gap=.080, stretch=.94)
SIZE = [[2.70, .24, .010], [3.15, .24, .010], [2.25, .24, .010], [2.45, .24, .010], [2.92, .24, .010], [1.72, .24, .010], [2.28, .24, .010], [2.48, .24, .010], [2.95, .24, .010], [2.35, .24, .010]]


@model("rlName", "Ladenname", "Name of a shop", "shop", SIZE, variants=10, tris=(200, 7000))
def rl_name(m, v):
    """The whole lettering of a fascia board, 24 cm high. White with shading, wants a tint. 0 fashion, 1 books, 2 bakery, 3 flowers, 4 china,
    5 café, 6 inn, 7 leather, 8 tea, 9 gifts."""
    ease(m, .25, .03)
    own_size(m, "rlName", v)
    if v == 0:                                                   # wide thin letters, small line between two rules
        a = "ADELE KORN"
        gilded(m, a, .142, 0, .088, "a", .040, **DECO)
        w = width(a, .142, **DECO) / 2
        b = dict(pen=.11, gap=.17)
        gilded(m, "MODE AM MARKT", .040, 0, .018, "b", .05, .004, **b)
        q = width("MODE AM MARKT", .040, **b) / 2 + .05
        for s in (-1, 1):
            rule(m, *sorted((s * q, s * w)), .037, f"rule{s}")
    elif v == 1:                                                 # classic roman capitals, name to the right of it
        a = "BUCHHANDLUNG"
        gilded(m, a, .150, -.0, .078, "a", **ROMAN)
        w = width(a, .150, **ROMAN) / 2
        gilded(m, "WILHELM ARNDT", .044, 0, .008, "b", .05, .004, hair=.085, gap=.15)
        q = width("WILHELM ARNDT", .044, gap=.15) / 2 + .06
        for s in (-1, 1):
            diamond(m, s * q, .030, .011, f"gem{s}")
            rule(m, *sorted((s * (q + .04), s * w * .98)), .030, f"rule{s}", .0016, False)
    elif v == 2:                                                 # heavy slab letters, small word above
        a = "BÄCKEREI"
        gilded(m, a, .148, 0, .0, "a", .045, **SLAB)
        w = width(a, .148, **SLAB) / 2
        b = dict(pen=.12, gap=.14)
        gilded(m, "HOLLER", .044, .0, .196, "b", .05, .004, **b)
        q = width("HOLLER", .044, **b) / 2 + .05
        for s in (-1, 1):
            rule(m, *sorted((s * q, s * (w - .02) if s > 0 else -w * .46)), .217, f"rule{s}")
    elif v == 3:                                                 # leaning letters
        a = "BLUMENHAUS"
        gilded(m, a, .146, -.02, .086, "a", **SLANT)
        b = dict(SLANT, hair=.09, gap=.12)
        gilded(m, "ROSA SOMMER", .052, .34, .010, "b", .05, .004, **b)
        w = width(a, .146, **SLANT) / 2
        q = .34 - width("ROSA SOMMER", .052, **b) / 2 - .05
        from pieces.real_laden_schild import strokes as line
        pts = [(-w, .020), (-w * .72, .052), (-w * .45, .018), (-w * .15, .046), (q, .030)]
        vine(m, pts)
    elif v == 4:
        a = "PORZELLAN & GLAS"
        s4 = dict(hair=.072, stretch=.88, gap=.060)
        gilded(m, a, .140, 0, .088, "a", **s4)
        gilded(m, "SEIT 1904", .044, 0, .014, "b", .05, .004, hair=.085, gap=.15) if False else gilded(m, "H. KRAMER", .046, 0, .012, "b", .05, .004, hair=.085, gap=.15)
        w, q = width(a, .140, **s4) / 2, width("H. KRAMER", .046, gap=.15) / 2 + .05
        for s in (-1, 1):
            rule(m, *sorted((s * q, s * w * .8)), .035, f"rule{s}")
    elif v == 5:
        gilded(m, "CAFÉ", .165, -.345, .010, "a", .045, **dict(DECO, pen=.11))
        for z, t in ((.100, "AM ALTEN"), (.020, "BRUNNEN")):
            gilded(m, t, .062, .325, z, t, .05, .005, pen=.12, gap=.17)
    elif v == 6:
        gilded(m, "GASTHAUS", .150, 0, .080, "a", .045, **dict(SLAB, stretch=.95))
        gilded(m, "ZUM ALTEN TOR", .046, 0, .010, "b", .05, .004, pen=.13, slab=True, gap=.13)
    elif v == 7:
        gilded(m, "LEDERWAREN", .150, 0, .080, "a", .045, **BOLD)
        gilded(m, "R. BECKER", .046, 0, .010, "b", .05, .004, pen=.14, gap=.14)
    elif v == 8:
        gilded(m, "TEE & GEWÜRZE", .140, 0, .080, "a", **ROMAN)
        gilded(m, "KONTOR AM MARKT", .044, 0, .010, "b", .05, .004, hair=.09, gap=.14)
    else:
        gilded(m, "GESCHENKE", .148, -.02, .082, "a", **SLANT)
        gilded(m, "MARTHA STEIN", .050, .0, .010, "b", .05, .004, **dict(SLANT, hair=.09, gap=.12))
    for f in m.faces:                                            # worn: small places where the gold has gone
        if ".edge" in f.part:
            continue
        for i, p in enumerate(f.points):
            a = math.sin(p.x * 41 + v) * math.sin(p.z * 67 + p.x * 13 + v * 2)
            if a > .86:
                f.tones[i] = mul(f.tones[i], .62)


def vine(m, pts):
    """A thin stem with leaves."""
    from pieces.real_laden_ware import poly
    strokes(m, pts, .0032, -.004, (.95, .95, .88), "stem")
    line = curve(pts, 4)
    for i in range(2, len(line) - 1, 2):
        (x, z), (a, b) = line[i], line[i + 1]
        l = math.dist((x, z), (a, b)) or 1
        dx, dz = (a - x) / l, (b - z) / l
        s = 1 if i % 4 else -1
        ux, uz = dx * .75 - dz * s * .66, dz * .75 + dx * s * .66
        nx, nz = -uz, ux
        q = [(x, z), (x + ux * .016 + nx * .0065, z + uz * .016 + nz * .0065), (x + ux * .036, z + uz * .036), (x + ux * .016 - nx * .0065, z + uz * .016 - nz * .0065)]
        area = sum(q[j][0] * q[(j + 1) % 4][1] - q[(j + 1) % 4][0] * q[j][1] for j in range(4))
        poly(m, [(c, -.0045, d) for c, d in (q if area > 0 else q[::-1])], (.95, .95, .88), f"leaf{i}")


@model("rlGlassText", "Schrift auf der Scheibe", "Lettering on a pane", "shop", [[.84, .26, .002], [.92, .30, .002], [.80, .34, .002], [.90, .28, .002], [.86, .26, .002], [.50, .34, .002]], variants=6, tris=(100, 5200))
def rl_glass_text(m, v):
    """Flat and thin, painted on the pane. White, wants a tint. 0 fashion, 1 books, 2 bakery with an ear of wheat, 3 flowers, 4 china, 5 a monogram in a wreath."""
    from pieces.real_laden_ware import poly
    ease(m, 0)
    own_size(m, "rlGlassText", v)
    T = lambda t, s, x, z, n, **k: write(m, t, s, (x, 0, z), .0006, (1, 1, 1), name=n, **k)
    def small(t, s, x, z, n, lean=0.0):
        mark = len(m.faces)
        sans(m, t, s, (0, 0, 0), 0, (1, 1, 1), name=n, resolution=1)
        for f in m.faces[mark:]:
            f.points = [V((p.x + x + p.z * lean, p.y, p.z + z)) for p in f.points]
    def ring(x, z, rx, rz, r, n, k=30):
        for i in range(k):
            a, b = TAU * i / k, TAU * (i + 1) / k
            P = lambda q, e: (x + math.cos(q) * (rx + e), -.0006, z + math.sin(q) * (rz + e))
            poly(m, [P(a, -r), P(a, r), P(b, r), P(b, -r)][::-1], (1, 1, 1), f"{n}{i % 2}")
    if v == 0:
        T("DAMEN", .070, -.24, .15, "a", **DECO)
        T("HERREN", .070, .20, .15, "b", **DECO)
        small("Kleider, Mäntel, Wäsche nach Maß", .052, 0, .055, "c", .20)
        strokes(m, [(-.22, .020), (0, .022), (.22, .020)], .0016, -.0006, (1, 1, 1), "rule")
    elif v == 1:
        T("ANTIQUARIAT", .080, 0, .20, "a", hair=.065)
        small("Romane   Reisen   Kunst", .060, 0, .115, "b")
        small("Landkarten und alte Stiche", .052, 0, .035, "c", .22)
    elif v == 2:
        T("TÄGLICH FRISCH" if "Ö" in "" else "FRISCHES BROT", .066, 0, .03, "a", pen=.14, slab=True, gap=.09)
        for s in (-1, 1):                                        # two ears of wheat
            pts = [(s * .02, .125), (s * .09, .165), (s * .17, .235), (s * .22, .315)]
            strokes(m, pts, .0022, -.0006, (1, 1, 1), f"stalk{s}")
            line = curve(pts, 4)
            for i in range(3, len(line) - 1):
                (x, z), (a, b) = line[i], line[i + 1]
                l = math.dist((x, z), (a, b))
                dx, dz = (a - x) / l, (b - z) / l
                for e in (-1, 1):
                    ux, uz = dx * .82 - dz * e * .57, dz * .82 + dx * e * .57
                    q = [(x, z), (x + ux * .014 - uz * .006, z + uz * .014 + ux * .006), (x + ux * .034, z + uz * .034), (x + ux * .014 + uz * .006, z + uz * .014 - ux * .006)]
                    poly(m, [(c, -.0006, d) for c, d in q][::-1], (1, 1, 1), f"corn{s}{i}{e}")
    elif v == 3:
        T("STRAUSS UND KRANZ", .058, 0, .17, "a", hair=.075, shear=.20, gap=.07)
        small("Hochzeit   Garten   Grabschmuck", .050, 0, .090, "b", .20)
        vine(m, [(-.34, .030), (-.18, .052), (0, .022), (.18, .050), (.34, .028)])
        for f in m.faces:
            f.points = [V((p.x, max(-.0006, p.y), p.z)) for p in f.points]
    elif v == 4:
        T("TAFEL UND KÜCHE", .062, 0, .17, "a", hair=.070, gap=.09)
        small("Service   Gläser   Töpferware", .052, 0, .085, "b")
        small("Wir packen auch Geschenke ein", .044, 0, .020, "c", .22)
    else:
        ring(0, .17, .165, .165, .0022, "ringA")
        ring(0, .17, .150, .150, .0010, "ringB")
        T("A", .135, -.045, .112, "a", hair=.060)
        T("K", .135, .052, .092, "b", hair=.060)

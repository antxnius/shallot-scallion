# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Signs of the shops: lettering as real geometry, hanging signs on wrought iron, blackboard, plates.

The serif letters are drawn here stroke by stroke like with a broad pen. The sans letters come from
Inter, which Blender brings along (SIL Open Font License).
"""

import math
import os

import bpy
from mathutils.geometry import tessellate_polygon

from pieces.real_laden import BRASS, GOLD, IRON, ease, mould, mul, solid, tube, turned
from toolkit.finish import model
from toolkit.model import TAU, V

TEXTS = ["MODE AM MARKT", "BUCHHANDLUNG", "BÄCKEREI", "BLUMENHAUS", "PORZELLAN & GLAS", "CAFÉ", "GASTHAUS", "LEDERWAREN", "TEE & GEWÜRZE", "GESCHENKE"]
SANS = ["Mode am Markt", "Buchhandlung am Markt", "Bäckerei", "Blumenhaus", "Porzellan & Glas", "Café", "Gasthaus", "Lederwaren", "Tee & Gewürze", "Geschenke"]
STEM, HAIR = .140, .052


def ellipse(cx, cy, rx, ry, a0, a1, n):
    return [(cx + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * rx, cy + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * ry) for i in range(n + 1)]


def _glyphs():
    s, h = "s", "h"
    stem = lambda x, a=0, b=1: ([(x, a), (x, b)], s)
    thin = lambda x, a=0, b=1: ([(x, a), (x, b)], h)
    low = [(.17, .53), (.40, .53), (.555, .455), (.60, .28), (.545, .10), (.40, .03), (.17, .03)]
    bowl = [(.17, .97), (.37, .97), (.525, .89), (.565, .72), (.525, .55), (.37, .47), (.17, .47)]
    G = {
        "A": (.78, [([(.11, 0), (.40, 1)], h), ([(.365, 1), (.665, 0)], s), ([(.20, .32), (.57, .32)], h)], [(.11, 0, .24), (.665, 0, .29)]),
        "B": (.69, [stem(.17), ([(.17, .97), (.35, .97), (.49, .90), (.53, .75), (.49, .60), (.35, .53), (.17, .53)], "n"), (low, "n")], [(.15, 0, .24), (.15, 1, .24)]),
        "C": (.76, [(ellipse(.43, .5, .34, .475, 47, 313, 18), "n"), ([(.665, .93), (.665, .70)], h)], []),
        "D": (.83, [stem(.17), ([(.17, .97), (.38, .97), (.58, .88), (.685, .70), (.705, .5), (.685, .30), (.58, .12), (.38, .03), (.17, .03)], "n")], [(.15, 0, .24), (.15, 1, .24)]),
        "E": (.65, [stem(.17), ([(.17, .974), (.545, .974)], h), ([(.17, .52), (.44, .52)], h), ([(.17, .026), (.56, .026)], h), ([(.545, .99), (.55, .79)], h), ([(.44, .61), (.44, .43)], h), ([(.56, .01), (.575, .22)], h)], [(.15, 0, .24), (.15, 1, .24)]),
        "F": (.61, [stem(.17), ([(.17, .974), (.545, .974)], h), ([(.17, .50), (.44, .50)], h), ([(.545, .99), (.55, .78)], h), ([(.44, .59), (.44, .41)], h)], [(.17, 0, .30), (.15, 1, .24)]),
        "G": (.84, [(ellipse(.43, .5, .34, .475, 47, 300, 18), "n"), ([(.665, .93), (.665, .70)], h), stem(.68, .045, .42)], [(.68, .42, .29)]),
        "H": (.88, [stem(.17), stem(.70), ([(.17, .52), (.70, .52)], h)], [(.17, 0, .29), (.17, 1, .29), (.70, 0, .29), (.70, 1, .29)]),
        "I": (.36, [stem(.18)], [(.18, 0, .29), (.18, 1, .29)]),
        "K": (.80, [stem(.17), ([(.22, .40), (.61, 1)], h), ([(.33, .55), (.685, 0)], s)], [(.17, 0, .29), (.17, 1, .29), (.60, 1, .22), (.69, 0, .26)]),
        "L": (.64, [stem(.17), ([(.17, .026), (.545, .026)], h), ([(.545, .01), (.565, .25)], h)], [(.15, 0, .24), (.17, 1, .29)]),
        "M": (1.02, [thin(.15), ([(.19, 1), (.50, .06)], s), ([(.495, .06), (.80, 1)], h), stem(.845)], [(.15, 0, .22), (.13, 1, .22), (.845, 0, .29), (.87, 1, .22)]),
        "N": (.87, [thin(.15), ([(.19, 1), (.69, .03)], s), thin(.715)], [(.15, 0, .22), (.13, 1, .22), (.715, 1, .22)]),
        "O": (.87, [(ellipse(.435, .5, .355, .475, 0, 360, 24), "n")], []),
        "P": (.67, [stem(.17), (bowl, "n")], [(.17, 0, .30), (.15, 1, .24)]),
        "R": (.76, [stem(.17), (bowl, "n"), ([(.37, .48), (.645, 0)], s)], [(.17, 0, .29), (.15, 1, .24), (.655, 0, .24)]),
        "S": (.60, [([(.485, .78), (.44, .91), (.31, .972), (.17, .925), (.11, .78), (.17, .645), (.30, .54), (.43, .44), (.50, .29), (.455, .12), (.31, .028), (.16, .06), (.085, .20)], [.05, .055, .05, .075, .11, .135, .15, .15, .125, .085, .05, .055, .05]), ([(.50, .93), (.49, .71)], h), ([(.075, .07), (.085, .29)], h)], []),
        "T": (.72, [stem(.36), ([(.06, .974), (.66, .974)], h), ([(.06, .99), (.045, .76)], h), ([(.66, .99), (.675, .76)], h)], [(.36, 0, .30)]),
        "U": (.86, [stem(.17, .33, 1), ([(.17, .34), (.185, .17), (.28, .05), (.43, .016), (.58, .05), (.67, .17), (.685, .34)], [.14, .135, .10, .06, .05, .052, .052]), thin(.685, .33, 1)], [(.17, 1, .29), (.685, 1, .22)]),
        "J": (.50, [([(.33, 1), (.33, .30), (.30, .10), (.20, .015), (.08, .03), (.04, .14)], [.14, .14, .13, .09, .07, .09])], [(.33, 1, .29)]),
        "V": (.80, [([(.12, 1), (.42, 0)], s), ([(.40, 0), (.66, 1)], h)], [(.12, 1, .28), (.66, 1, .22)]),
        "Y": (.78, [([(.12, 1), (.39, .46)], s), ([(.39, .46), (.64, 1)], h), ([(.39, 0), (.39, .48)], s)], [(.12, 1, .27), (.64, 1, .21), (.39, 0, .29)]),
        "W": (1.14, [([(.12, 1), (.36, 0)], s), ([(.345, 0), (.57, 1)], h), ([(.535, 1), (.775, 0)], s), ([(.76, 0), (1.00, 1)], h)], [(.12, 1, .27), (.53, 1, .22), (1.0, 1, .20)]),
        "Z": (.70, [([(.09, .974), (.58, .974)], h), ([(.545, .96), (.125, .04)], s), ([(.09, .026), (.61, .026)], h), ([(.09, .99), (.08, .78)], h), ([(.61, .01), (.62, .24)], h)], []),
        "&": (.92, [([(.80, .03), (.60, .24), (.42, .46), (.26, .68), (.22, .84), (.30, .95), (.41, .95), (.47, .84), (.41, .70), (.26, .57), (.12, .42), (.085, .24), (.16, .08), (.32, .03), (.50, .10), (.63, .27), (.71, .50)], [.12, .14, .145, .13, .09, .055, .055, .08, .06, .07, .11, .14, .12, .06, .05, .05, .05])], [(.72, .50, .22)]),
        " ": (.34, [], []),
    }
    dots = [([(.27, 1.12), (.27, 1.215)], "d"), ([(.52, 1.12), (.52, 1.215)], "d")]
    G["Ä"] = (G["A"][0], G["A"][1] + dots, G["A"][2])
    G["Ü"] = (G["U"][0], G["U"][1] + dots, G["U"][2])
    G["Ö"] = (G["O"][0], G["O"][1] + [([(.31, 1.12), (.31, 1.215)], "d"), ([(.56, 1.12), (.56, 1.215)], "d")], G["O"][2])
    G["Q"] = (G["O"][0], G["O"][1] + [([(.46, .20), (.60, .04), (.80, -.14)], [.06, .12, .05])], [])
    G["."] = (.26, [([(.13, .0), (.13, .12)], "d")], [])
    G["-"] = (.44, [([(.07, .44), (.37, .44)], h)], [])
    G["É"] = (G["E"][0], G["E"][1] + [([(.30, 1.07), (.42, 1.23)], h)], G["E"][2])
    return G


GLYPH = _glyphs()
DIGIT = {"0": [(.26, 1), (.05, .78), (.03, .35), (.24, 0), (.46, .25), (.48, .72), (.26, 1)], "1": [(.05, .74), (.28, 1), (.27, 0)], "2": [(0, .8), (.25, 1), (.5, .8), (.35, .45), (0, 0), (.55, 0)], "3": [(0, .9), (.35, 1), (.5, .75), (.2, .52), (.5, .28), (.3, 0), (0, .1)], "4": [(.34, 1), (.02, .34), (.52, .36), (.38, .62), (.37, 0)],
         "5": [(.5, 1), (.08, 1), (.05, .55), (.35, .62), (.52, .3), (.3, 0), (0, .08)], "6": [(.42, .98), (.12, .62), (.06, .2), (.28, 0), (.48, .22), (.32, .46), (.09, .30)], "7": [(.02, .98), (.50, .97), (.22, 0)], "8": [(.27, .54), (.08, .76), (.27, 1), (.45, .76), (.27, .54), (.05, .26), (.26, 0), (.49, .26), (.27, .54)], "9": [(.46, .72), (.26, .52), (.07, .74), (.27, 1), (.46, .78), (.42, .3), (.20, 0)], ",": [(.12, .06), (.10, -.10)]}


def curve(pts, k=2):
    """A softer line through the same points."""
    if len(pts) < 3:
        return pts
    ring = math.dist(pts[0], pts[-1]) < 1e-6
    out = []
    n = len(pts) - 1
    at = lambda i: pts[i % n] if ring else (pts[i] if 0 <= i <= n else (2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]) if i < 0 else (2 * pts[n][0] - pts[n - 1][0], 2 * pts[n][1] - pts[n - 1][1]))
    for i in range(n):
        a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2)
        for j in range(k):
            t = j / k
            out.append(tuple(.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3) for q in (0, 1)))
    return out + [pts[-1]]


def letters(text, pen=None, gap=.075, grow=0.0, slab=False, hair=None, k=None):
    """Every letter as flat pieces: lists of cross lines (left, right), from one end of a stroke to the other.
    pen: all strokes equally wide. slab: pen with square feet. grow: everything wider by this, for an outline. hair: thickness of the thin strokes."""
    thin = hair or HAIR
    x, out = 0.0, []
    for ch in text:
        adv, strokes, serifs = GLYPH[ch]
        for pts, kind in strokes:
            soft = len(pts) > 2
            line = (curve(pts, k) if k else curve(pts)) if soft else pts
            rows = []
            for i, p in enumerate(line):
                a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
                if soft and math.dist(line[0], line[-1]) < 1e-6 and i in (0, len(line) - 1):
                    a, b = line[-2], line[1]
                dx, dy = b[0] - a[0], b[1] - a[1]
                l = math.hypot(dx, dy)
                dx, dy = dx / l, dy / l
                if pen:
                    w = pen
                elif isinstance(kind, list):
                    t = i / (len(line) - 1) * (len(kind) - 1)
                    q = min(len(kind) - 2, int(t))
                    w = kind[q] + (kind[q + 1] - kind[q]) * (t - q)
                elif kind == "n":
                    w = thin + (STEM - thin) * abs(dy) ** 1.6
                else:
                    w = dict(s=STEM, h=thin, d=.095)[kind]
                if kind == "d" and pen:
                    w = pen * 1.15
                w += grow
                if soft or abs(dy) < .5:
                    nx, ny = -dy * w / 2, dx * w / 2
                else:                                           # straight strokes are cut off level
                    nx, ny = -w / 2 / abs(dy) * (1 if dy > 0 else -1), 0
                rows.append(((x + p[0] + nx, p[1] + ny), (x + p[0] - nx, p[1] - ny)))
            if grow:                                            # an outline also goes past the ends
                for e, o in ((0, 1), (-1, -2)):
                    (a, b), (c, d) = rows[e], rows[o]
                    mx, my = (a[0] + b[0] - c[0] - d[0]) / 2, (a[1] + b[1] - c[1] - d[1]) / 2
                    l = math.hypot(mx, my) or 1
                    if math.dist(rows[0][0], rows[-1][0]) > 1e-6:
                        rows[e] = tuple((q[0] + mx / l * grow / 2, q[1] + my / l * grow / 2) for q in (a, b))
            out.append(rows)
        if not pen or slab:
            for sx, sy, w in serifs:
                d = 1 if sy < .7 and not (ch == "G" or ch == "&") else -1
                a, b = w / 2, STEM * .42
                g = grow / 2
                if slab:
                    out.append([((x + sx - a * 1.02 - g, sy + d * y), (x + sx + a * 1.02 + g, sy + d * y)) for y in (-g, .105 + g)])
                else:
                    f = (thin - HAIR) * .9
                    out.append([((x + sx - q - g, sy + d * y), (x + sx + q + g, sy + d * y)) for q, y in ((a, -g), (a, .030 + f + g), (a * .62, .042 + f + g), (b, .085 + f + g))])
        x += adv + gap
    return out, x - gap


def write(m, text, size, at=(0, 0, 0), thick=.005, tone=GOLD, pen=None, name="letter", centre=True, wild=0.0, turn=None, shear=0.0, stretch=1.0, gap=.075, grow=0.0, slab=False, hair=None, k=None, flat=False):
    """Lettering in the XZ plane that looks to -Y. size: height of the capitals. tone: a colour, or f(height from 0 to 1) -> colour.
    shear: leans to the right, stretch: wider or narrower letters. k: steps of a curve. flat: no sides, for small or thin letters."""
    pieces, wide = letters(text, pen, gap, grow, slab, hair, k)
    wide *= stretch
    lean = lambda p: ((p[0] * stretch + shear * p[1]), p[1])
    pieces = [[(lean(a), lean(b)) for a, b in rows] for rows in pieces]
    ox = -(wide + shear) * size / 2 if centre else 0
    hue = tone if callable(tone) else (lambda h: tone)
    w = m.window("paint", 20, .1)
    with m.at(at, turn, "Y"):
        for k, rows in enumerate(pieces):
            jx, jz = m.vary(wild), m.vary(wild)
            P = lambda p, y: V((ox + p[0] * size + jx, y, p[1] * size + jz))
            with m.part(f"{name}{k}"):
                flip = None
                for (a, b), (c, d) in zip(rows, rows[1:]):
                    q = [a, b, d, c]
                    area = sum(q[i][0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * q[i][1] for i in range(4))
                    if abs(area) < 1e-7:
                        continue
                    flip = area < 0 if flip is None else flip
                    if flip:
                        q = q[::-1]
                    uv = [w.uv(p[0] * size, p[1] * size * .3) for p in q]
                    m.face([P(p, -thick) for p in q], uv, [hue(p[1]) for p in q])
                if thick > .0015 and not flat:
                    loop = [r[0] for r in rows] + [r[1] for r in rows[::-1]]
                    if sum(loop[i][0] * loop[(i + 1) % len(loop)][1] - loop[(i + 1) % len(loop)][0] * loop[i][1] for i in range(len(loop))) < 0:
                        loop = loop[::-1]
                    ring = math.dist(rows[0][0], rows[-1][0]) < 1e-6 and len(rows) > 2
                    for a, b in zip(loop, loop[1:] + loop[:1]):
                        if math.dist(a, b) > 1e-4 and not (ring and any({a, b} == {r[0], r[1]} for r in (rows[0], rows[-1]))):
                            m.face([P(a, 0), P(b, 0), P(b, -thick), P(a, -thick)], [w.uv(0, 0), w.uv(.01, 0), w.uv(.01, .01), w.uv(0, .01)], mul(hue(a[1]), .7))
    return wide * size


_FONT = None


def sans(m, text, size, at=(0, 0, 0), thick=.0, tone=1.0, align="CENTER", name="sans", resolution=2, turn=None, line=1.15):
    """Inter as geometry. size: height of a line; capitals are 0.73 of it."""
    global _FONT
    if _FONT is None or _FONT not in list(bpy.data.fonts):
        _FONT = bpy.data.fonts.load(os.path.join(bpy.utils.system_resource("DATAFILES", path="fonts"), "Inter.woff2"))
    c = bpy.data.curves.new("t", "FONT")
    c.body, c.font, c.size, c.resolution_u, c.extrude, c.align_x, c.space_line = text, _FONT, size, resolution, thick, align, line
    ob = bpy.data.objects.new("t", c)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    w = m.window("paint", 20, .1)
    with m.at(at, turn, "Y"):
        used = []                                               # letters touch in single corners: keep such faces in different parts
        for p in me.polygons:
            if True:
                q = [me.vertices[i].co for i in p.vertices]
                n = (q[1] - q[0]).cross(q[2] - q[0])
                if n.length < 1e-10 or p.normal.z < -.5 or len({(round(v.x, 4), round(v.y, 4), round(v.z, 4)) for v in q}) < len(q):
                    continue
                pts = [V((v.x, -v.z - .0002, v.y)) for v in q]
                if thick == 0 and p.normal.z < 0:
                    pts = pts[::-1]
                if min((b - a).length * (c - a).length for a, b, c in zip(pts, pts[1:], pts[2:])) < 1e-9 or n.length < 6e-8:
                    continue
                key = [(round(v.x, 4), round(v.y, 4), round(v.z, 4)) for v in pts]
                edges = set(zip(key, key[1:] + key[:1]))
                k = next((i for i, e in enumerate(used) if not e & edges), len(used))
                used[k:] = used[k:] or [set()]
                used[k] |= edges
                with m.part(f"{name}{k}"):
                    m.face(pts, [w.uv(.01 * (i % 3), .01 * (i % 2)) for i in range(len(pts))], mul(tone, 1 if p.normal.z > .5 or thick == 0 else .7))
    bpy.data.objects.remove(ob)


def widths():
    return [letters(t)[1] * .2 for t in TEXTS]


@model("rlText", "Schrift, Antiqua", "Lettering, serif", "shop", [[round(w - .002, 3), .2, .006] for w in widths()], variants=len(TEXTS), tris=(60, 5000))
def rl_text(m, v):
    """Gold letters with serifs, capitals 20 cm high."""
    ease(m, .25, .03)
    write(m, TEXTS[v], .2, thick=.006, tone=(1, 1, 1))
    m.fit = lambda size, limit=.12: ([1, 1, 1], [])          # letters with accents reach higher; nothing is stretched


@model("rlTextSans", "Schrift, Grotesk", "Lettering, sans", "shop", [[w, .2, .006] for w in (1.391, 2.180, .758, 1.089, 1.451, .408, .826, 1.046, 1.364, .996)], variants=len(SANS), tris=(60, 6000))
def rl_text_sans(m, v):
    """Plain letters, capitals 20 cm high. White, wants a tint."""
    ease(m, .25, .03)
    sans(m, SANS[v], .2 / .727, thick=.003, tone=(1, 1, 1), resolution=2)
    for f in m.faces:
        f.points = [V((p.x, p.y - .003, p.z)) for p in f.points]


    m.fit = lambda size, limit=.12: ([1, 1, 1], [])


# ---- hanging signs ----------------------------------------------------------------------------------------

def scroll(cy, cz, r0, r1, a0, turns, n=14):
    """A spiral of iron in the plane that stands out from the wall: points (0, y, z)."""
    return [V((0, cy + math.cos(math.radians(a0) + t * TAU * turns) * (r0 + (r1 - r0) * t), cz + math.sin(math.radians(a0) + t * TAU * turns) * (r0 + (r1 - r0) * t))) for t in (i / n for i in range(n + 1))]


def flat_shape(m, pts, x, tone, out):
    """A flat closed shape (y, z) on the side `out` of the board."""
    w = m.window("paint", 30, .2)
    cy, cz = pts[0]
    uv = lambda p: w.uv(p[0] - cy + 1, (p[1] - cz) * .2 + .1)
    for t in tessellate_polygon([[V((y, z, 0)) for y, z in pts]]):
        q = [pts[i] for i in t]
        pp = [V((x, *p)) for p in q]
        if (pp[1] - pp[0]).cross(pp[2] - pp[0]).x * out < 0:
            q, pp = q[::-1], pp[::-1]
        m.face(pp, [uv(p) for p in q], tone)


def relief(m, path, r, x, tone, out, closed=False, sides=5, squash=.55):
    """A raised line on the board: path (y, z)."""
    p = [V((x + out * .002, y, z)) for y, z in path]
    tube(m, p, r, sides, tone, up=(1, 0, 0), squash=1)


def emblem(m, v, x, out, cy, cz):
    """The trade in gold, both sides of the board. 0 dress hanger with a dress, 1 book, 2 pretzel, 3 tulip, 4 jug, 5 cup."""
    g = GOLD
    at = lambda pts, s=1.0: [(cy + y * s, cz + z * s) for y, z in pts]
    if v == 2:
        pts = [(-.055, -.105), (-.01, -.06), (.045, .005), (.095, .055), (.105, .095), (.07, .115), (.02, .10), (0, .085)]
        half = [(.050, -.100), (.018, -.052), (-.040, .008), (-.092, .052), (-.118, .012), (-.100, -.050), (-.050, -.098), (0, -.112)]
        loop = [(-.045, .055), (-.015, .02), (.02, -.02), (.062, -.045), (.110, -.030), (.128, .025), (.100, .080), (.050, .092), (0, .075), (-.050, .092), (-.100, .080), (-.128, .025), (-.110, -.030), (-.062, -.045), (-.02, -.02), (.015, .02), (.045, .055)]
        loop = [(y * 1.25, -z * 1.25 + .01) for y, z in loop]
        line = curve(loop, 2)
        n = len(line)
        tube(m, [V((x + out * (.004 + .010 * (i % 2 == 0 and abs(i - n / 2) > n * .36)), cy + y, cz + z)) for i, (y, z) in enumerate(line)], [.011 + .010 * math.sin(math.pi * i / (n - 1)) ** .7 for i in range(n)], 7, g, up=(1, 0, 0))
    elif v == 1:
        for s in (-1, 1):
            flat_shape(m, at([(0, -.085), (s * .05, -.065), (s * .14, -.085), (s * .14, .085), (s * .05, .105), (0, .085)]), x + out * .003, mul(g, .97 if s > 0 else .85), out)
            for k in range(4):
                relief(m, at([(s * .022, .055 - k * .035), (s * .065, .070 - k * .035), (s * .122, .056 - k * .035)]), .0035, x + out * .003, (.10, .07, .05), out, sides=4)
        relief(m, at([(0, -.095), (0, .095)]), .005, x + out * .003, mul(g, .6), out)
    elif v == 0:
        relief(m, at([(0, .100), (-.014, .118), (0, .134), (.016, .124)]), .005, x, g, out)
        relief(m, at([(-.095, .062), (0, .100), (.095, .062)]), .006, x, g, out)
        flat_shape(m, at([(0, .088), (.045, .074), (.085, .040), (.060, .012), (.042, .022), (.036, -.03), (.088, -.125), (.03, -.138), (-.03, -.132), (-.088, -.125), (-.036, -.03), (-.042, .022), (-.060, .012), (-.085, .040), (-.045, .074)]), x + out * .003, g, out)
    elif v == 3:
        relief(m, at([(0, -.13), (.006, -.05), (0, .01)]), .006, x, (.16, .26, .12), out)
        for s in (-1, 1):
            flat_shape(m, at([(0, -.11), (s * .045, -.06), (s * .085, .0), (s * .04, -.02), (s * .006, -.07)]), x + out * .003, (.17, .28, .13), out)
        flat_shape(m, at([(0, .0), (.035, .012), (.055, .05), (.058, .115), (.028, .075), (0, .125), (-.028, .075), (-.058, .115), (-.055, .05), (-.035, .012)]), x + out * .003, (.52, .09, .07), out)
    elif v == 4:
        flat_shape(m, at([(-.045, -.11), (.045, -.11), (.072, -.06), (.075, .0), (.05, .055), (.046, .10), (.062, .125), (-.046, .118), (-.05, .055), (-.075, .0), (-.072, -.06)]), x + out * .003, g, out)
        relief(m, at([(-.05, .09), (-.10, .08), (-.118, .03), (-.100, -.03), (-.07, -.045)]), .008, x, g, out)
        for z in (-.06, .055):
            relief(m, at([(-.066, z), (.066, z)]), .004, x + out * .003, mul(g, .5), out, sides=4)
    else:
        flat_shape(m, at([(-.085, .045), (-.078, -.01), (-.045, -.065), (.045, -.065), (.078, -.01), (.085, .045)]), x + out * .003, g, out)
        relief(m, at([(.080, .030), (.120, .030), (.126, -.005), (.100, -.030), (.066, -.030)]), .007, x, g, out)
        relief(m, at([(-.11, -.085), (.11, -.085)]), .006, x, g, out)
        for s in (-.03, .012, .05):
            relief(m, at([(s, .065), (s - .012, .085), (s + .008, .105), (s - .004, .130)]), .004, x, g, out, sides=4)


@model("rlSign", "Ausleger, geschmiedet", "Hanging sign, wrought iron", "shop", [[.046, .88, 1.15], [.046, .88, 1.15], [.080, .88, 1.15], [.046, .88, 1.15], [.046, .88, 1.15], [.046, .88, 1.15]], axis="y", variants=6, tris=(300, 3000))
def rl_sign(m, v):
    """Arm of wrought iron with scrolls, a painted board on two hooks, the trade on both sides in gold.
    0 fashion, 1 books, 2 bakery, 3 flowers, 4 inn and china, 5 café. The wall is at the back."""
    ease(m, .45, .08)
    iron = (.95, .95, .95)
    wall, top = .5, 1.05
    bar = lambda p, r, **k: tube(m, p, r, 6, iron, "iron", 50, 90, **k)
    with m.part("plate"):
        solid(m, -.022, .022, wall - .012, wall, .62, 1.14, .003, iron, "iron", axis="z")
    with m.part("arm"):
        bar([(0, wall + .15, top), (0, wall + .15, top - .33), (0, wall - .005, top - .33)][:1] + [(0, wall - .005, top), (0, .1, top + .004), (0, -.40, top), (0, -.455, top + .012), (0, -.485, top + .042), (0, -.470, top + .070), (0, -.445, top + .062), (0, -.445, top + .045)], [.011, .011, .011, .010, .009, .008, .007, .006, .006])
    with m.part("stay"):                                        # goes on into the wall, for a storey that juts out
        bar([(0, wall + .15, .69), (0, wall - .006, .69)], .010)
    with m.part("brace"):                                       # the big S below the arm
        a = [V((0, wall - .008, .70)), V((0, wall - .05, .78)), V((0, wall - .16, .90)), V((0, .22, .975)), V((0, .08, 1.02)), V((0, -.02, top - .006))]
        bar(a, .008)
        bar(scroll(wall - .105, .80, .095, .018, 200, -1.25), .0065)
        bar(scroll(wall - .30, .985, .058, .012, 120, -1.2), .0055)
        bar(scroll(wall - .10, .995, .050, .012, 90, 1.2), .005)
    with m.part("crest"):                                       # light ornament above the arm
        bar(scroll(.26, top + .060, .060, .012, 250, 1.3), .005)
        bar(scroll(.10, top + .050, .046, .010, 290, -1.3), .005)
        for k in range(3):
            d = (-.05 + .05 * k)
            bar([(0, .18, top + .004), (0, .18 + d * .5, top + .060), (0, .18 + d, top + .10)], [.004, .008, .0015])
    cy, cz, ry, rz = -.20, .56, .235, .285
    for y in (cy - .12, cy + .12):
        with m.part(f"hook{y}"):
            bar([(0, y, top - .004), (.004, y, top - .05), (0, y, top - .085), (0, y, cz + rz * .8)], .0045)
    with m.part("board"):
        n = 28
        if v in (1, 3):                                         # a shield-like board with cut corners, else an oval
            out = []
            for a0, (sy, sz) in zip((0, 90, 180, 270), ((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for i in range(7):
                    t = math.radians(a0 + 15 * i)
                    k = .065
                    out.append((cy + sy * ry - (abs(math.sin(t)) if sy * sz > 0 else abs(math.sin(t))) * 0 - sy * k * (1 - abs(math.cos(t))) * 0 - sy * k * abs(math.sin(t + (0 if sy * sz > 0 else 0))), cz + sz * rz - sz * k * abs(math.cos(t))))
            n = len(out)
        else:
            out = [(cy + math.cos(i / n * TAU) * ry, cz + math.sin(i / n * TAU) * rz) for i in range(n)]
        face = ((.055, .095, .075), (.060, .075, .12), (.24, .050, .042), (.78, .74, .62), (.055, .095, .075), (.085, .060, .045))[v]
        ring = lambda k, x: [V((x, cy + (y - cy) * k, cz + (z - cz) * k)) for y, z in out]
        for s in (1, -1):
            r = [ring(1, 0), ring(1.0, s * .011), ring(.975, s * .0155), ring(.945, s * .0155), ring(.935, s * .009), ring(.05, s * .009)]
            tones = [mul(GOLD, .6), GOLD, GOLD, GOLD, mul(face, .6), face]
            m.loft(r[::-1] if s > 0 else r, "paint", 40, grain="around", tone=lambda i, j, s=s: tones[5 - i if s > 0 else i], smooth=30)
    for s in (1, -1):
        with m.part(f"emblem{s}"):
            emblem(m, v, s * .010, s, cy, cz)


# ---- boards and plates ---------------------------------------------------------------------------------------

@model("rlBoard", "Kundenstopper, Tafel", "Blackboard, standing", "shop", [.62, 1.12, .56], axis="y", variants=6, tris=(200, 7000))
def rl_board(m, v):
    """A folding board of oak with chalk on both sides. 0 bakery, 1 café, 2 fashion, 3 books, 4 flowers, 5 china."""
    ease(m, .6, .15, True)
    oak = (.95, .86, .74)
    lean = 12.5
    for s in (1, -1):
        with m.at((0, 0, 0), 180 if s < 0 else None, "Z"):
            with m.at((0, -.262, 0), -lean, "X"):
                W, H = .62, 1.14
                for k, (a, b) in enumerate(((-W / 2, -W / 2 + .045), (W / 2 - .045, W / 2))):
                    with m.part(f"stile{s}{k}"):
                        solid(m, a, b, -.011, .011, 0, H, .004, lambda p: mul(oak, .6 + .4 * min(1, p.z / .15)), "wood", axis="z")
                for k, (z0, z1) in enumerate(((.16, .215), (H - .07, H - .005))):
                    with m.part(f"rail{s}{k}"):
                        solid(m, -W / 2 + .043, W / 2 - .043, -.0105, .0105, z0, z1, .003, oak, "wood", axis="x", ends="")
                with m.part(f"slate{s}"):
                    w = m.window("plaster", 60, .3)
                    x, z0, z1 = W / 2 - .045, .215, H - .07
                    wipe = [(m.rng.uniform(-.18, .18), m.rng.uniform(.35, .95), m.rng.uniform(.05, .11), m.rng.uniform(.02, .04), m.rng.uniform(-.5, .5)) for _ in range(6)]
                    def f(p):                                    # wiped with a dry cloth: grey clouds that lean
                        k = 1 + .5 * max(0, math.sin(p[0] * 9 + 1) * math.sin(p[1] * 7))
                        for cx, cz, rx, rz, lean_ in wipe:
                            dx, dz = p[0] - cx, p[1] - cz
                            k += 1.5 * math.exp(-((dx + dz * lean_) / rx) ** 2 - ((dz - dx * lean_) / rz) ** 2)
                        return mul((.036, .038, .036), k)
                    nx, nz = 10, 16
                    xs, zs = [-x + 2 * x * i / nx for i in range(nx + 1)], [z0 + (z1 - z0) * i / nz for i in range(nz + 1)]
                    for i in range(nx):
                        for j in range(nz):
                            q = [(xs[i], zs[j]), (xs[i + 1], zs[j]), (xs[i + 1], zs[j + 1]), (xs[i], zs[j + 1])]
                            m.face([V((a, -.004, b)) for a, b in q], [w.uv(a + .5, (b - z0) * .6) for a, b in q], [f(p) for p in q], 30)
                chalk = (.80, .80, .76)
                y = -.0045
                words = [("FRISCH", "AUS DEM OFEN"), ("KAFFEE", "& KUCHEN"), ("NEUE WARE", "IM LADEN"), ("BÜCHER", "UND KARTEN"), ("BLUMEN", "AUS DEM GARTEN"), ("GESCHIRR", "AUS ALLER WELT")][v]
                layout, script = v % 3, dict(pen=.085, wild=.0015) if v % 2 == 0 else dict(pen=.070, wild=.0012, shear=.24, stretch=.88, gap=.10)   # three orders, two hands
                colour = ((1, .86, .55), (.72, .84, .95), (.96, .70, .62))[layout]
                line = lambda pts, r, t, n: strokes(m, pts, r, y, t, n)
                fit_ = lambda text, size, most: size * min(1, most / (letters(text, script["pen"], script.get("gap", .075))[1] * script.get("stretch", 1) * size))
                def say(text, size, x, z, t, n, turn=0, centre=True, most=.48):
                    q = fit_(text, size, most)
                    write(m, text, q, (x, y, z), 0, t, name=n, centre=centre, turn=turn + m.vary(.8), **script)
                def price(text, q, x, z, n):
                    for i, c in enumerate(text):
                        for j, pts in enumerate((DIGIT[c][:2], DIGIT[c][1:]) if c == "1" else (DIGIT[c][:3], DIGIT[c][3:]) if c == "4" else (DIGIT[c],)):
                            line([(x + (a + b * script.get("shear", 0)) * q, z + b * q) for a, b in pts], q * .062, mul(chalk, .92), f"{n}.{i}{j}")
                        x += q * (.28 if c == "," else .50 if c == "1" else .68)
                kx, kz, kk = ((0, .53, 1.0), (0, .865, 1.05), (.125, .315, .62))[layout]
                D = lambda pts, r, t, n: strokes(m, [(x_ * kk + kx, (z_ - .53) * kk + kz) for x_, z_ in pts], r * (.6 + .4 * kk), y, t, n)
                goods = (("ROGGENBROT", "4,20"), ("SEMMEL", "0,45"), ("APFELKUCHEN", "3,20")), (("KAKAO", "3,80"), ("TEE", "2,90"), ("WAFFEL", "4,50")), (("SCHUHE", "79,00"), ("TASCHE", "48,50"), ("HOSE", "64,90"), ("HEMD", "36,00"), ("GÜRTEL", "19,80")), (("ROMANE", "12,00"), ("KARTEN", "1,80"), ("KALENDER", "9,50")), (("TULPEN", "6,90"), ("ROSE", "2,60"), ("KRÄUTER", "3,40")), (("TELLER", "14,00"), ("TASSE", "8,70"), ("SCHALE", "17,50"), ("KANNE", "39,00"), ("BECHER", "6,30"))
                if layout == 0:                                 # large heading, picture in the middle, small prices
                    say(words[0], .092, 0, .88, chalk, f"chalkA{s}", -1.5)
                    say(words[1], .060, .005, .778, mul(chalk, colour), f"chalkB{s}", .8)
                    line([(-.20, .745), (-.05, .752), (.08, .744), (.20, .750)], .004, chalk, f"line{s}")
                    rows_, size_, top_ = goods[v][:3], .030, .395
                elif layout == 1:                               # picture above, words below it, one price in a frame
                    say(words[0], .078, 0, .630, mul(chalk, colour), f"chalkA{s}", 1.2)
                    say(words[1], .050, 0, .555, chalk, f"chalkB{s}", -1)
                    line([(-.19, .345), (.19, .350), (.195, .490), (-.185, .485), (-.192, .340)], .0032, mul(chalk, colour), f"frame{s}")
                    say("HEUTE", .036, -.10, .405, chalk, f"today{s}", 0)
                    price(goods[v][0][1], .066, .015, .385, f"big{s}")
                    rows_, size_, top_ = goods[v][1:3], .024, .300
                else:                                           # a list from top to bottom
                    say(words[0], .070, -.235, .955, mul(chalk, colour), f"chalkA{s}", .5, False)
                    say(words[1], .038, -.235, .895, chalk, f"chalkB{s}", -.5, False)
                    line([(-.235, .872), (-.02, .876), (.235, .870)], .0035, mul(chalk, colour), f"line{s}")
                    line([(-.235, .863), (-.02, .866), (.12, .862)], .0020, chalk, f"lineB{s}")
                    rows_, size_, top_ = goods[v], .034, .800
                if v == 1:                                      # a cup with steam
                    D([(-.09, .60), (-.085, .50), (-.05, .445), (.03, .445), (.065, .50), (.07, .60), (-.09, .602)], .0045, chalk, f"cup{s}")
                    D([(.066, .575), (.115, .58), (.12, .52), (.060, .49)], .004, chalk, f"ear{s}")
                    D([(-.14, .425), (-.02, .412), (.12, .425)], .004, chalk, f"dish{s}")
                    for k, a in enumerate((-.05, .0, .045)):
                        D([(a, .625), (a - .015, .65), (a + .012, .675), (a - .004, .70)], .003, chalk, f"steam{s}{k}")
                elif v == 0:                                    # a loaf
                    D([(-.16, .46), (-.15, .56), (-.08, .625), (.06, .63), (.14, .57), (.155, .46), (-.162, .458)], .0045, (.80, .66, .42), f"loaf{s}")
                    for k in range(3):
                        D([(-.09 + .08 * k, .50), (-.06 + .08 * k, .59)], .004, chalk, f"cut{s}{k}")
                elif v == 3:                                    # an open book
                    for e in (-1, 1):
                        D([(0, .47), (e * .06, .495), (e * .16, .475), (e * .165, .60), (e * .07, .625), (0, .595)], .0042, chalk, f"page{s}{e}")
                    D([(0, .468), (0, .598)], .004, chalk, f"back{s}")
                elif v == 4:                                    # three tulips
                    for q, (a, z) in enumerate(((-.10, .60), (0, .63), (.10, .595))):
                        D([(a * .3, .44), (a * .6, .52), (a, z)], .0038, (.52, .68, .46), f"stalk{s}{q}")
                        D([(a, z), (a - .032, z + .022), (a - .030, z + .066), (a - .010, z + .045), (a, z + .070), (a + .010, z + .045), (a + .030, z + .066), (a + .032, z + .022), (a + .004, z + .001)], .0038, (.84, .56, .52) if q != 1 else (.86, .76, .46), f"bloom{s}{q}")
                elif v == 5:                                    # a jug
                    D([(-.05, .45), (-.085, .51), (-.06, .575), (-.055, .625), (-.085, .645), (.055, .64), (.055, .575), (.085, .51), (.05, .45), (-.05, .448)], .0045, chalk, f"jug{s}")
                    D([(.055, .615), (.115, .61), (.12, .55), (.082, .525)], .004, chalk, f"ear{s}")
                    D([(-.078, .52), (-.02, .508), (.04, .522), (.08, .512)], .0035, (.60, .70, .82), f"wave{s}")
                else:
                    D([(.0, .69), (.0, .47)], .006, chalk, f"arrow{s}")
                    D([(-.06, .53), (.0, .465), (.06, .535)], .006, chalk, f"head{s}")
                for k, (what, cost) in enumerate(rows_):        # prices, written quickly
                    z = top_ - size_ * 2.25 * k
                    say(what, size_, -.232, z, mul(chalk, .88), f"word{s}{k}", 0, False, .27)
                    price(cost, size_, .218 - sum(.28 if c == "," else .50 if c == "1" else .68 for c in cost) * size_, z, f"price{s}{k}")
    with m.part("hinge"):
        tube(m, [(-.24, 0, 1.108), (.24, 0, 1.108)], .008, 6, mul(IRON, 2))


def strokes(m, pts, r, y, tone, name):
    """A chalk line of uneven strength in the XZ plane."""
    line = curve(pts, 3)
    w = m.window("plaster", 60, .1)
    with m.part(name):
        rows = []
        for i, p in enumerate(line):
            a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
            l = math.dist(a, b) or 1
            k = r * m.rng.uniform(.65, 1.15)
            nx, nz = -(b[1] - a[1]) / l * k, (b[0] - a[0]) / l * k
            rows.append((V((p[0] + nx, y, p[1] + nz)), V((p[0] - nx, y, p[1] - nz))))
        for (a, b), (c, d) in zip(rows, rows[1:]):
            t = mul(tone, m.rng.uniform(.75, 1))
            if min((b - a).cross(d - a).length, (d - b).cross(c - b).length, (d - a).cross(c - b).length, (b - a).cross(c - a).length) > 4e-7:              # where the line turns on the spot there is nothing to draw
                m.face([a, b, d, c], [w.uv(0, 0), w.uv(.01, 0), w.uv(.01, .01), w.uv(0, .01)], t)


@model("rlHours", "Öffnungszeiten", "Opening hours", "shop", [[.24, .32, .010], [.30, .25, .0008]], variants=2, tris=(60, 6000))
def rl_hours(m, v):
    """0: a small enamel plate, 1: only white letters, for the pane of the door."""
    ease(m, .2, .02)
    text = "Mo – Fr  9 – 18 Uhr\nSa  9 – 14 Uhr"
    if v == 0:
        with m.part("plate"):
            solid(m, -.12, .12, -.004, .005, 0, .32, .003, (.035, .060, .105), axis="z")
        with m.part("rim"):
            for a in ((-.112, .112, .010, .0125), (-.112, .112, .3075, .310)):
                m.face([V((a[0], -.0045, a[2])), V((a[1], -.0045, a[2])), V((a[1], -.0045, a[3])), V((a[0], -.0045, a[3]))], [m.window("paint", 20, .1).uv(0, 0)] * 2 + [m.window("paint", 20, .1).uv(.1, .01)] * 2, .9)
        sans(m, "Öffnungszeiten", .030, (0, -.0045, .245), 0, .92, resolution=2)
        sans(m, text, .0225, (0, -.0045, .165), 0, .92, name="lines", resolution=1, line=1.5)
        sans(m, "und nach Vereinbarung", .0165, (0, -.0045, .055), 0, .85, name="small", resolution=1)
        for s in (-1, 1):
            for z in (.022, .298):
                with m.part(f"screw{s}{z}"):
                    tube(m, [(s * .104, -.003, z), (s * .104, -.006, z)], [.004, .003], 6, BRASS)
    else:
        sans(m, "Öffnungszeiten", .038, (0, 0, .20), 0, .95, resolution=2)
        sans(m, text, .028, (0, 0, .115), 0, .95, name="lines", resolution=1, line=1.5)
        with m.part("size"):
            w = m.window("paint", 20, .1)
            for z in (0, .248):
                m.face([V((-.15, -.001, z)), V((.15, -.001, z)), V((.15, -.001, z + .002)), V((-.15, -.001, z + .002))], [w.uv(0, 0), w.uv(.1, 0), w.uv(.1, .01), w.uv(0, .01)], .95)


@model("rlMenu", "Speisekarte im Kasten", "Menu case", "shop", [.50, .578, .11], axis="y", variants=1, tris=(100, 4000))
def rl_menu(m, v):
    """A glazed case of brass with two sheets and a small roof, for the wall beside an inn."""
    ease(m, .8, .08)
    W, H = .46, .56
    g = mul(BRASS, .62)
    with m.part("back"):
        solid(m, -W / 2, W / 2, .030, .045, 0, H, .002, (.05, .085, .060), axis="z")
    for k, a in enumerate(((-W / 2, W / 2, 0, .030), (-W / 2, W / 2, H - .030, H), (-W / 2, -W / 2 + .030, .028, H - .028), (W / 2 - .030, W / 2, .028, H - .028))):
        with m.part(f"frame{k}"):
            solid(m, a[0], a[1], -.030, .032, a[2], a[3], .006, g, axis="xxzz"[k])
    with m.part("roof"):
        solid(m, -W / 2 - .02, W / 2 + .02, -.062, .045, H, H + .018, .006, g, axis="x")
        tube(m, [(-W / 2 + .03, -.040, H - .004), (W / 2 - .03, -.040, H - .004)], .012, 8, (.92, .88, .76))
    for s in (-1, 1):
        x0, x1 = (-.190, -.006) if s < 0 else (.006, .190)
        with m.part(f"sheet{s}"):
            w = m.window("plaster", 60, .3)
            for z0, z1, y0, y1 in ((.045, .28, .026, .029), (.28, .515, .029, .026)):
                m.face([V((x0, y0, z0)), V((x1, y0, z0)), V((x1, y1, z1)), V((x0, y1, z1))], [w.uv(0, z0), w.uv(.2, z0), w.uv(.2, z1), w.uv(0, z1)], (.92, .89, .80))
        y = .0245
        write(m, "GASTHAUS" if False else "TAGESKARTE"[:0] or ("KARTE" if s < 0 else "WEINE"), .020, ((x0 + x1) / 2, y, .478), 0, (.20, .05, .04), None, f"head{s}")
        with m.part(f"lines{s}"):
            w = m.window("paint", 20, .1)
            z = .455
            for k in range(17):
                if k % 6 == 5:
                    z -= .010
                z -= .0215
                a = x0 + .016
                b = a + m.rng.uniform(.055, .115)
                for l, r in ((a, b), (x1 - .034, x1 - .016)):
                    m.face([V((l, y, z)), V((r, y, z)), V((r, y, z + .0055)), V((l, y, z + .0055))], [w.uv(0, 0), w.uv(.01, 0), w.uv(.01, .01), w.uv(0, .01)], (.16, .14, .13))
    with m.part("lock"):
        tube(m, [(W / 2 - .015, -.028, .28), (W / 2 - .015, -.036, .28)], .008, 8, BRASS)

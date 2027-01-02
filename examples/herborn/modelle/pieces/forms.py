# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""What the other forms of an old house need: cut tiles and lead for hips and valleys, beam ends, braces and
plaster panels for an upper floor that stands out over the lane, and the dressed stone of the tower on the hill.

Roofs of these forms have the same pitch on both sides of a valley. Then every valley and every hip runs at 45
degrees in plan, and ONE cut tile, scaled along its width, fits every pitch."""

import math

from pieces.roofing import LEAD, OAK, STEEL, UNDER, calm_steel, clamp, fan, mix, prism, slab, times
from pieces.timber import peg, rectangle, squared, upright
from pieces.walls import FINE, ashlar, free
from toolkit.craft import lathe, nail, pole
from toolkit.finish import model
from toolkit.layout import SCALE
from toolkit.model import TAU, V, Window, rgb


# ---- tiles cut at hips and valleys -----------------------------------------------------------------

CUT = ((.24, .33), (.24, .33), (.30, .43), (.30, .43))          # width, height of the four cut tiles


@model("tileCut", "Dachziegel, geschnitten", "Cut roof tile", "roof", [[w, h, .05] for w, h in CUT], variants=4, tris=(8, 40))
def tile_cut(m, v):
    """The last piece of a course where two roofs meet. Seen from outside: 0 hip on the right, 1 hip on the left
    (the tip points up, ridge tiles cover the cut), 2 valley on the right, 3 valley on the left (the tip points
    down, the cut edge lies open beside the lead). Same thickness, colour and shade as `roofTile`."""
    m.ground = False
    m.shade = 0
    w, h = CUT[v]
    hip, s = v < 2, (1, -1)[v % 2]
    laps, thick = .322, .022
    hue = (.94, .97, 1.0)
    win = Window("clay", 60 * SCALE["clay"], (1792, 1848, 1664, 1792)[v], (33, 30, 36, 33)[v], .32)

    def at(x, z, back=0.0):
        """x from the upright edge (0) to the cut (w)"""
        out = .044 + .006 * min(1, z / laps)
        return V((s * (x - w / 2), -out + back, z))

    def tone(z, k=1.0):
        return times(hue, k * (.91 + .09 * clamp(z / .2) if z < laps + .001 else .42 if z < .36 else .34))

    def put(pts, tones, across=True):
        pts, tones = (pts, tones) if s > 0 else (pts[::-1], tones[::-1])
        m.face(pts, [win.uv(p.z, p.x + w / 2) if across else win.uv(.03 + p.y + .05, p.x + w / 2) for p in pts], tones, 0)

    with m.part("tile"):
        if hip:                                                         # upright edge left, tip at the top
            a, b, c, d = at(0, 0), at(w, .002), at(.012, h), at(0, h)
            put([a, b, c, d], [tone(0), tone(0), tone(.30), tone(.30)])
            low = [at(0, .002, thick), at(w, .004, thick)]
            put([low[0], low[1], b, a], [(.46,) * 3] * 2 + [(.62,) * 3] * 2, False)
            put([b, low[1], V((c.x, 0, h)), c], [(.5,) * 3] * 4, False)
            put([c, V((c.x, 0, h)), V((d.x, 0, h)), d], [(.3,) * 3] * 4, False)
        else:                                                           # tip at the bottom, cut edge free
            q = w * laps / h
            a, b = at(0, .006), at(.020, 0)
            e0, e1 = at(0, laps), at(q + .012, laps)
            t0, t1 = at(0, h), at(w, h)
            put([a, b, e1, e0], [tone(0), tone(0), tone(.25), tone(.25)])
            put([e0, e1, t1, t0], [tone(.33), tone(.33), tone(.4), tone(.4)])
            put([at(0, .008, thick), at(.020, .002, thick), b, a], [(.46,) * 3] * 2 + [(.62,) * 3] * 2, False)
            # the cut: paler than the old skin, the saw went through the clay
            for p, r in ((b, e1), (e1, t1)):
                put([p, V((p.x, p.y + thick, p.z)), V((r.x, r.y + thick, r.z)), r], [times((.80, .74, .70), .9)] * 4, False)
            put([t1, V((t1.x, 0, h)), V((t0.x, 0, h)), t0], [(.3,) * 3] * 4, False)


@model("valleyTray", "Kehlblech, gekantet", "Valley gutter", "roof", [.46, .15, 1.2], axis="z", tris=(30, 140))
def valley_tray(m, v):
    """Open valley: a sheet of lead folded once, 23 cm to each side, its edges turned up under the tiles. The next
    sheet above laps over the lower one. A low welt in the middle keeps the water of one roof from washing
    under the tiles of the other. V of 0.65 : 1; the kit scales the height with the pitch."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    half, deep = .23, .15
    ys = (-.6, -.30, .0, .29, .575, .6)                     # -Y is the lower end
    line = ((-half, deep + .0), (-half + .012, deep - .012), (-.10, .066), (-.012, .008), (0, .030), (.012, .008), (.10, .066), (half - .012, deep - .012), (half, deep))
    with m.part("sheet"):
        win = m.window(*STEEL, .5)
        rows = []
        for i, y in enumerate(ys):
            lift = (.006, .003, .002, .001, 0, 0)[i]        # the lower end lies on the sheet below
            rows.append([V((x, y, max(0, z + lift + (m.vary(.0025) if 0 < i < 5 and abs(x) > .05 else 0)))) for x, z in line])
        k = (1.35, 1.0, .92, .70, 1.05, .70, .92, 1.0, 1.35)
        for i in range(5):
            for j in range(8):
                pts = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]
                edge = (1.45 if i == 0 else 1.0, 1.0)
                m.face(pts, [win.uv(p.y + .6, p.x + half) for p in pts], [times(LEAD, k[j] * edge[0]), times(LEAD, k[j + 1] * edge[0]), times(LEAD, k[j + 1]), times(LEAD, k[j])], 30)
        for j in range(8):                                   # the turned edge of the lower end
            a, b = rows[0][j], rows[0][j + 1]
            pts = [V((a.x, a.y, max(0, a.z - .008))), V((b.x, b.y, max(0, b.z - .008))), b, a]
            if (pts[0] - pts[3]).length > .001 and (pts[1] - pts[2]).length > .001:
                m.face(pts, [win.uv(p.x + half, .01 * n) for n, p in enumerate(pts)], times(LEAD, .6))
    m.loose.append("*")


@model("hipKnot", "Gratanfänger", "Hip junction", "roof", [.46, .20, .40], tris=(60, 260))
def hip_knot(m, v):
    """Where the ridge meets two hips: three ridge tiles end here. The mason closes the star between them with one
    wide tile, hand-shaped and bedded in mortar. +X is the ridge, the hips run down to -X."""
    m.ground = False
    m.shade = .5
    m.reach = .12
    hue = (.92, .94, .98)
    n = 9

    def ring(x, half, rise, drop=0.0):
        return [V((x, -math.cos(math.pi * j / (n - 1)) * half, math.sin(math.pi * j / (n - 1)) * rise - drop * abs(math.cos(math.pi * j / (n - 1))) + .05)) for j in range(n)]

    with m.part("cap"):
        rings = [ring(.23, .150, .150), ring(.08, .158, .147), ring(-.06, .168, .125, .010), ring(-.16, .140, .070, .030), ring(-.225, .060, .012, .04)]
        win = Window("clay", 60 * SCALE["clay"], 1856, 3, .5)
        k = (.80, .98, 1.0, .92, .80)
        for i in range(4):
            for j in range(n - 1):
                pts = [rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]]
                t = [k[i], k[i], k[i + 1], k[i + 1]]
                side = [.82 if a in (0, n - 1) else 1 for a in (j, j + 1, j + 1, j)]
                m.face(pts, [win.uv(.23 - p.x, j * .05 + (.05 if q in (1, 2) else 0)) for q, p in enumerate(pts)], [times(hue, a * b) for a, b in zip(t, side)], 50)
        m.cap(rings[0][::-1], "plaster", 80, tone=(.45, .40, .36))
        m.cap(rings[-1], "plaster", 80, tone=(.45, .40, .36))
    with m.part("bed"):
        low = [(.225, .17), (.0, .195), (-.12, .195), (-.23, .10)]
        pts = [V((x, y, z)) for z in (0.0, .062) for x, y in low]
        bed = [V((x * (1 if z == 0 else .97), y * s * (1 if z == 0 else .86), z + (m.vary(.008) if z else 0))) for z in (0, .062) for s, seq in ((1, low), (-1, low[::-1])) for x, y in seq]
        a, b = bed[:8], bed[8:]
        m.loft([a, b], "plaster", 80, tone=lambda i, j: times((.72, .80, .86), .55 if i == 0 else .95), free=True)
        fan(m, b, "plaster", 80, lambda p: times((.72, .80, .86), .8))
    m.joint("*", "*")


@model("cheekLead", "Blei an der Gaubenwange", "Lead along a wall", "roof", [.16, .15, .9], axis="z", variants=2, tris=(20, 120))
def cheek_lead(m, v):
    """Lead between tiles and a wall that stands on the roof: one leg lies on the tiles, the other stands against
    the wall and is let into it in steps. Wall at -X, -Y is the lower end; variant 1 is the other hand."""
    m.ground = False
    m.shade = 0
    calm_steel(m)
    s = (1, -1)[v]
    ys = [-.45, -.15, .15, .45]
    with m.part("sheet"):
        win = m.window(*STEEL, .5)

        def put(pts, tones, flat=30):
            pts = [V((s * p[0], p[1], p[2])) for p in pts]
            if s < 0:
                pts, tones = pts[::-1], tones[::-1]
            m.face(pts, [win.uv(p.y + .5, abs(p.x) + p.z) for p in pts], [times(LEAD, t) for t in tones], flat)
        for i in range(3):
            a, b = ys[i], ys[i + 1]
            lift = .004
            put([(-.08, a, .012), (.0, a, .010 + lift), (.0, b, .010), (-.08, b, .012)], [.75, 1.0, 1.0, .75])
            put([(.0, a, .010 + lift), (.08, a, .0), (.08, b, .0), (.0, b, .010)], [1.0, 1.35, 1.35, 1.0])
            # upright leg, its top edge in steps of 30 cm; the next sheet laps over the lower one
            x = -.072
            put([(x, a, .012), (x, b, .012), (x, b, .10), (x, a, .15)], [.7, .7, 1.05, 1.2])
            put([(x, a, .15), (x, b, .10), (-.08, b, .10), (-.08, a, .15)], [1.5, 1.5, 1.2, 1.2])
            put([(x + .003, a, .012), (x, a, .012), (x, a, .15), (x + .003, a, .15)], [.5] * 4)
    m.loose.append("*")


# ---- upper floor of timber ---------------------------------------------------------------------------

@model("infill", "Gefach, verputzt", "Plastered panel of a timber frame", "plaster", [.9, .9, .026], variants=3, tris=(12, 60))
def infill(m, v):
    """Plaster between the timbers, drawn up to them by hand: a flat cushion, at the rim a hair crack where the
    wood has shrunk away. Each panel was done on its own, so each stands a little differently."""
    free(m)
    m.shade = 0
    w = h = .9
    win = m.window("plaster", 62, .9)
    a = .034
    rim = [(-w / 2, 0), (0, 0), (w / 2, 0), (w / 2, h / 2), (w / 2, h), (0, h), (-w / 2, h), (-w / 2, h / 2)]
    inner = [(-w / 2 + a, a), (m.vary(.05), a * 1.2), (w / 2 - a, a), (w / 2 - a * .9, h / 2 + m.vary(.05)), (w / 2 - a, h - a), (m.vary(.05), h - a * .9), (-w / 2 + a, h - a), (-w / 2 + a * 1.1, h / 2)]
    mid = (m.vary(.08), h / 2 + m.vary(.08))
    low, high = .015, -.004
    P = lambda q, y: V((q[0], y, q[1]))
    ys = [high + m.vary(.0025) for _ in inner]
    tone = lambda q: (.965 - .07 * clamp(1 - q[1] / .3)) * (1 + .012 * v)
    with m.part("plaster"):
        for i in range(8):
            j = (i + 1) % 8
            pts = [P(rim[i], low), P(rim[j], low), P(inner[j], ys[j]), P(inner[i], ys[i])]
            m.face(pts, [win.uv(p.x + w / 2, p.z) for p in pts], [(.50, .47, .43), (.50, .47, .43), tone(inner[j]), tone(inner[i])], 0)
        for i in range(0, 8, 2):
            k, j = (i - 1) % 8, (i + 1) % 8
            pts = [P(inner[k], ys[k]), P(inner[i], ys[i]), P(inner[j], ys[j]), P(mid, -.011)]
            m.face(pts, [win.uv(p.x + w / 2, p.z) for p in pts], [tone(inner[k]), tone(inner[i]), tone(inner[j]), 1.0], 40)


@model("joistHead", "Balkenkopf", "Joist end", "timber", [.17, .2, .62], axis="z", variants=3, tris=(40, 140))
def joist_head(m, v):
    """End of a floor joist that carries the storey standing out above it. The lower corner is cut off in a quarter
    round, the end grain is grey, split and has run dark."""
    m.ground = False
    m.shade, m.reach = .6, .25
    stations = []
    for i, t in enumerate((-.31, -.285, -.235, -.19, .31)):
        c = [k * m.rng.uniform(.6, 1.5) for k in (.006, .007, .009, .007)]
        pts, kinds = rectangle(.1695, .1995, c, [(0, *[(.45, .003, .014), (.45, .003, .014), (.47, .002, .008), (.5, 0, 0), (.5, 0, 0)][i])])
        cutoff = (-.030, -.062, -.088, -.0999, -.0999)[i]
        pts = [(p, max(q, cutoff)) if q < 0 else (p, q) for p, q in pts]
        stations.append((t, pts, kinds, (m.vary(.02), 0)))
    with m.part("joist"):
        squared(m, lambda t, p, q: V((-p, t, q)), 1, stations, "fresh", 84, tone=times(OAK, (1.0, .92, 1.05)[v]), pith=((.01, .012), (-.014, .004), (.006, -.012))[v], end_tone=.92, inner=(7, 0))


@model("kneeBrace", "Knagge auf Kragstein", "Bracket under an upper floor", "timber", [.14, .74, .36], axis="y", variants=2, tris=(60, 260))
def knee_brace(m, v):
    """Grown crooked and hewn to fit: takes the load of the joist back into the wall. Its foot stands on a stone
    that is bonded into the wall, so that no wood has its end grain in wet plaster. Wall at the back (+Y)."""
    m.ground = False
    m.shade, m.reach = .45, .2
    path = [(.112, .125), (.100, .24), (.066, .37), (.012, .50), (-.058, .63), (-.100, .74)]
    wide = (.118, .124, .132, .136, .140, .140)
    deep = (.125, .132, .142, .146, .142, .136)
    rings = []
    for i, (y, z) in enumerate(path):
        a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
        d = V((0, b[0] - a[0], b[1] - a[1])).normalized()
        n = V((0, d.z, -d.y))                                   # towards the wall
        x, q, c = wide[i] / 2 * (1 + m.vary(.02)), deep[i] / 2, .009 + m.rng.random() * .006
        ring = [(-x, -q + c), (-x + c, -q), (x - c, -q), (x, -q + c), (x, q), (-x, q)]
        pts = [V((px, y, z)) + n * py for px, py in ring]
        if i == 0:
            pts = [V((p.x, min(p.y, .18), .125)) for p in pts]
        if i == len(path) - 1:
            pts = [V((p.x, max(p.y, -.18), .74)) for p in pts]
        rings.append([V((p.x, min(p.y, .18), p.z)) for p in pts])
    with m.part("brace"):
        m.loft(rings, "fresh", 84, tone=lambda i, j: times(OAK, ((1.02, .94)[v]) * (.84 if i == 0 else .95 + .08 * ((i * 3 + j) % 3) / 2) * (1.10 if j in (0, 1, 2) else 1)), free=True)
    with m.part("corbel"):
        bed = FINE[(0, 3)[v]]
        f = lambda p: times(bed, (.66 if p.z < .05 else .93) if p.y < .15 else .5)
        prism(m, [(.18, 0), (.18, .135), (.022, .135), (.016, .128), (.020, .088), (.060, .030), (.110, 0)], lambda a, b, t: V((t, a, b)), -.07, .07, "concrete", 100, f)
    for k, (y, z) in enumerate(((.050, .30), (-.075, .585))):
        with m.part(f"peg.{k}"):
            peg(m, (-.0655, y + .03, z), (-1, 0, 0), r=.012, long=.003, tone=(.52, .47, .41))
    m.joint("*", "*")


# ---- the tower ---------------------------------------------------------------------------------------

def arched(m, v, wide, high, w, spring, back, courses, seed=0, proud=.0):
    """Rectangular frame of dressed stone around a round-arched opening. Front at y = -back/2."""
    r, front, rear = w / 2, -back / 2, back / 2
    zs = [0]
    for k in range(courses):
        zs.append(spring * (k + 1) / courses + (m.vary(.03) if k < courses - 1 else 0))
    g = .004
    for s in (-1, 1):
        for k in range(courses):
            long = (.0, .045)[(k + (s > 0) + seed) % 2]                 # bonded: long and short in turn
            x0, x1 = s * r, s * (wide / 2 - .045 + long)
            lo, hi = min(x0, x1), max(x0, x1)
            with m.part(f"jamb.{s}.{k}"):
                size = (hi - lo, back, zs[k + 1] - zs[k] - 2 * g)
                with m.at(((lo + hi) / 2, 0, (zs[k] + zs[k + 1]) / 2)):
                    ashlar(m, size, k + (s > 0) * 2 + seed, edges=[(-s, -1, 0), (0, -1, 1), (0, -1, -1), (s, -1, 0)], pick=k, flat=.01)
    # Head: seven voussoirs whose outer ends are cut to the rectangle of the frame; mortar 4 mm behind their faces.
    top, half, many = high, wide / 2, 7
    arc = lambda a: (-math.cos(a) * r, spring + math.sin(a) * r)
    out = lambda a: (lambda t: (-math.cos(a) * t, spring + math.sin(a) * t))(min(half / max(abs(math.cos(a)), 1e-6), (top - spring) / max(math.sin(a), 1e-6)))
    corner = math.atan2(top - spring, half)
    P = lambda q, y: V((q[0], y, q[1]))

    def side(a, b):
        ring = [arc(a), arc(b), out(b)] + [(-half if c < math.pi / 2 else half, top) for c in (corner, math.pi - corner) if a + 1e-4 < c < b - 1e-4] + [out(a)]
        return ring[::-1]

    for k in range(many):
        a0, a1 = math.pi * k / many, math.pi * (k + 1) / many
        am, d = (a0 + a1) / 2, .0028 / r
        bed = FINE[(seed + k * 3 + 1) % 4]
        steps = [a0 + d, am, a1 - d]
        with m.part(f"arch.{k}"):
            ring = [q for pair in zip(steps, steps[1:]) for q in side(*pair)]
            x0, z0 = min(q[0] for q in ring), min(q[1] for q in ring)
            win = m.window("concrete", 90, max(q[1] for q in ring) - z0)
            f = lambda p: times(bed, .97 if (V((p.x, 0, p.z - spring))).length > r + .02 else .86)
            for a, b in zip(steps, steps[1:]):
                pts = [P(q, front) for q in side(a, b)]
                for t in ([pts] if len(pts) == 4 else [pts[:4], [pts[0], pts[3], pts[4]]]):
                    m.face(t, [win.uv(p.x - x0, p.z - z0) for p in t], [f(p) for p in t], 0)
                q = [P(arc(b), front), P(arc(a), front), P(arc(a), rear), P(arc(b), rear)][::-1]
                m.face(q, [win.uv(p.y + back, abs(p.x)) for p in q], [times(bed, .9 if p.y < 0 else .55) for p in q], 50)
        with m.part(f"mortar.{k}"):
            pts = [P(q, front + .004) for q in side(a0, a1)]
            win = m.window("plaster", 60, .3)
            for t in ([pts] if len(pts) == 4 else [pts[:4], [pts[0], pts[3], pts[4]]]):
                m.face(t, [win.uv(p.x - x0, min(.3, p.z - z0)) for p in t], (.56, .52, .46), 0)
    for s in (-1, 1):                                                   # outer sides and top, as far as they stand out of the wall
        q = [V((s * half, front, spring + g)), V((s * half, rear, spring + g)), V((s * half, rear, top)), V((s * half, front, top))]
        m.flat(q if s > 0 else q[::-1], m.window("concrete", 90, back), times(FINE[seed % 4], .8), along=(0, 0, 1))
    m.flat([V((-half, front, top)), V((half, front, top)), V((half, rear, top)), V((-half, rear, top))], m.window("concrete", 90, back), times(FINE[seed % 4], .9), along=(1, 0, 0))


def sill_block(m, wide, back, out, bed, high=.1):
    """Sill with a slope and a nose; its top is at z = 0."""
    f = lambda p: times(bed, .6 if p.z < -high + .01 else 1.0 if p.y < -back / 2 else .9)
    with m.part("sill"):
        prism(m, [(back / 2, -high), (back / 2, .015), (-back / 2 + .02, .0), (-back / 2 - out, -.030), (-back / 2 - out, -high + .012), (-back / 2 - out + .02, -high)],
              lambda a, b, t: V((t, a, b)), -wide / 2, wide / 2, "concrete", 90, f)


@model("belfryWindow", "Schallfenster", "Belfry opening with louvres", "stone", [1.06, 1.62, .36], tris=(150, 900))
def belfry_window(m, v):
    """Opening of a bell stage: a stone frame with a round arch, seven slanting oak boards that let the sound out and
    down and keep the rain away, and the dark behind them."""
    free(m)
    m.shade, m.reach = .5, .2
    back = .30
    with m.at((0, .03, .10)):
        arched(m, v, 1.0, 1.52, .62, 1.02, back, 4)
        sill_block(m, 1.06, back, .05, FINE[1])
        base = (.33, .335, .385)
        for k in range(8):
            z = .05 + k * .155
            half = .31 if z + .05 < 1.02 else math.sqrt(max(.0016, .31 ** 2 - (z + .05 - 1.02) ** 2))
            with m.part(f"slat.{k}"):
                lean = m.vary(.006)
                prism(m, [(-.085, z), (-.077, z - .006), (.06, z + .112), (.052, z + .122)], lambda a, b, t: V((t, a, b + lean * t)), -half, half, "fresh", 90, lambda p, q=.94 + .1 * ((k * 5) % 3) / 2: times(base, (1.0 if p.y < 0 else .25) * q), ends=(False, False))
        with m.part("dark"):
            m.flat([V((-.34, .10, 0)), V((.34, .10, 0)), V((.34, .10, 1.34)), V((-.34, .10, 1.34))], m.window("dark", 64, .68), .10, along=(0, 0, 1))


@model("towerWindow", "Turmfenster", "Small tower window", "stone", [.66, 1.16, .34], variants=2, tris=(100, 700))
def tower_window(m, v):
    """Narrow light for a stair: round arch, old glass in lead, one iron bar. 0 with glass, 1 a little wider panes."""
    free(m)
    m.shade, m.reach = .5, .2
    back = .28
    with m.at((0, .03, .10)):
        arched(m, v, .60, 1.06, .32, .72, back, 3, seed=v)
        sill_block(m, .66, back, .05, FINE[v])
        with m.part("glass"):
            n = 4
            for i in range(2):
                for k in range(n):
                    x0, x1 = (-.17, 0) if i == 0 else (0, .17)
                    z0, z1 = .9 * k / n, .9 * (k + 1) / n
                    t = m.vary(.02)
                    glow = (1.3, 2.0, 1.6, 2.4, 1.5, 1.9, 2.2, 1.4)[(i * 4 + k * 3 + v) % 8]
                    pts = [V((x0, .03 + t * .2, z0)), V((x1, .03 - t * .2, z0)), V((x1, .03 + t * .1, z1)), V((x0, .03 - t * .1, z1))]
                    m.flat(pts, m.window("glass", 60, .2), (.16 * glow, .18 * glow, .2 * glow), along=(0, 0, 1))
        with m.part("lead"):
            for a, b in (((-.17, .225), (.17, .225)), ((-.17, .45), (.17, .45)), ((-.17, .675), (.17, .675)), ((0, .0), (0, .9))):
                o = .006
                lo = V((min(a[0], b[0]) - (o if a[0] == b[0] else 0), .020, min(a[1], b[1]) - (o if a[1] == b[1] else 0)))
                hi = V((max(a[0], b[0]) + (o if a[0] == b[0] else 0), .030, max(a[1], b[1]) + (o if a[1] == b[1] else 0)))
                slab(m, lo, hi, "ironWorn", 110, (.10, .11, .12), faces="flrt")
        for k, z in enumerate((.30, .58)):
            with m.part(f"bar.{k}"):
                slab(m, V((-.17, -.055, z)), V((.17, -.037, z + .018)), "ironWorn", 110, (.19, .16, .14), faces="ftdb")


@model("towerDoor", "Turmportal", "Tower door", "stone", [1.6, 2.72, .50], tris=(300, 1400))
def tower_door(m, v):
    """Door at the foot of the tower: stone frame with a round arch, one step, a leaf of wide oak boards in the rebate,
    two long straps, a ring."""
    free(m)
    m.shade, m.reach = .6, .3
    back = .40
    with m.part("step"):
        with m.at((0, -.06, .07)):
            ashlar(m, (1.56, .38, .14), 1, edges=[(0, -1, 1), (-1, -1, 0), (1, -1, 0), (1, 0, 1), (-1, 0, 1)], bed=FINE[1], dull=.9)
    with m.at((0, .05, .14)):
        arched(m, v, 1.6, 2.58, 1.02, 1.62, back, 5)
        oak = (.40, .36, .33)
        y = .02
        xs = [-.52, -.30, -.10, .13, .33, .52]
        top = lambda x: 1.62 + math.sqrt(max(0, .52 ** 2 - x * x))
        for k in range(5):
            x0, x1 = xs[k] + .003, xs[k + 1] - .003
            q = (.94, 1.06, .98, 1.03, .92)[k]
            f = lambda p: times(oak, q * (.62 + .38 * clamp(p.z / .35)))
            with m.part(f"board.{k}"):
                zs = (.012, .9, None)
                for a in range(2):
                    z0, l, r = zs[a], zs[a + 1] or top(x0), zs[a + 1] or top(x1)
                    pts = [V((x0 + .006, y, z0)), V((x1 - .006, y, z0)), V((x1 - .006, y, r)), V((x0 + .006, y, l))]
                    m.flat(pts, m.window("fresh", 70, .24), [f(p) for p in pts], along=(0, 0, 1))
                    for x, d in ((x0, 1), (x1, -1)):                    # the groove between two boards
                        pts = [V((x, y + .008, z0)), V((x + d * .006, y, z0)), V((x + d * .006, y, l if d > 0 else r)), V((x, y + .008, l if d > 0 else r))]
                        m.flat(pts if d > 0 else pts[::-1], m.window("fresh", 90, .02), times(oak, .45), along=(0, 0, 1))
        with m.part("dark"):
            m.flat([V((-.55, y + .012, 0)), V((.55, y + .012, 0)), V((.55, y + .012, 2.2)), V((-.55, y + .012, 2.2))], m.window("dark", 64, .68), .10, along=(0, 0, 1))
        iron = (.17, .155, .145)
        for k, z in enumerate((.42, 1.52)):
            with m.part(f"strap.{k}"):
                prism(m, [(-.50, z - .030), (.20, z - .022), (.30, z - .034), (.36, z), (.30, z + .034), (.20, z + .022), (-.50, z + .030)], lambda a, b, t: V((a, t, b)), y, y - .007, "ironWorn", 110, iron, ends=(False, True))
            for i, x in enumerate((-.42, -.22, 0.0, .18, .30)):
                with m.part(f"nail.{k}.{i}"):
                    nail(m, (x, y - .007, z), (0, -1, 0), .012, "ironWorn", .28)
        with m.part("plate"):
            slab(m, V((.335, y - .006, .86)), V((.405, y, 1.10)), "ironWorn", 110, iron, faces="flrtd")
        with m.part("ring"):
            c, r = V((.37, y - .016, .965)), .048
            pole(m, [c + V((math.sin(a) * r, -.006 * (1 - math.cos(a)), math.cos(a) * r)) for a in [TAU * i / 8 for i in range(9)]], .0065, "ironWorn", 110, sides=4, tone=.24, caps=(False, False))


def course_profile(v):
    """(out, z) from the wall at the bottom round to the wall at the top: 0 string course, 1 set-off where the thicker
    base ends, 2 cornice under the eaves."""
    return (
        [(0, 0), (.035, .004), (.045, .035), (.085, .075), (.100, .082), (.100, .128), (.092, .136), (0, .17)],
        [(.12, 0), (.215, .0), (.222, .012), (.222, .070), (.212, .082), (0, .24)],
        [(0, 0), (.045, .004), (.052, .045), (.085, .065), (.140, .125), (.165, .135), (.165, .190), (.155, .20), (0, .215)],
    )[v]


COURSE = ([1.1, .17, .10], [1.1, .24, .222], [1.1, .215, .165])
CORNER = ([.40, .17, .40], [.52, .24, .52], [.465, .215, .465])


def course_tone(bed, p, high):
    return times(bed, .66 if p.z < .01 else .80 if p.z < high * .35 else 1.0 if p.z < high * .8 else .88)


@model("stringCourse", "Gurtgesims", "String course", "stone", COURSE, variants=3, tris=(10, 60))
def string_course(m, v):
    """One stone of a moulding that runs around the tower. The wall is at the back (+Y); joints are 6 mm."""
    free(m)
    m.shade = 0
    line, half, deep = course_profile(v), .55 - .0012, COURSE[v][2] / 2
    high = COURSE[v][1]
    with m.part("stone"):
        for k, (x0, x1, bed) in enumerate(((-half, -.0012, FINE[v % 4]), (.0012, half, FINE[(v + 2) % 4]))):
            run = 0
            win = m.window("concrete", 90, .5)
            for a, b in zip(line, line[1:]):
                pts = [V((x0, deep - a[0], a[1])), V((x1, deep - a[0], a[1])), V((x1, deep - b[0], b[1])), V((x0, deep - b[0], b[1]))]
                long = (pts[3] - pts[0]).length
                m.face(pts, [win.uv(p.x + .6, run + (long if i > 1 else 0)) for i, p in enumerate(pts)], [course_tone(bed, p, high) for p in pts], 0)
                run += long
        # end faces close the silhouette where two stones differ
    with m.part("anchor"):
        w = m.window("plaster", 30, .1)
        for x, s in ((-.55, 1), (.55, -1)):
            p = [V((x, deep, .01)), V((x + s * .001, deep, .01)), V((x, deep, .011))]
            m.flat(p if s > 0 else p[::-1], w, .4)


@model("stringCorner", "Gurtgesims, Ecke", "Corner of a string course", "stone", CORNER, variants=3, tris=(16, 90))
def string_corner(m, v):
    """The same moulding around a corner, cut from one block. Corner of the wall: inside, towards -X and +Y."""
    free(m)
    m.shade = 0
    line, high = course_profile(v), CORNER[v][1]
    far = max(o for o, _ in line)
    s = CORNER[v][0] - far                                          # length of both arms behind the corner of the wall
    c = (s - far) / 2
    with m.part("stone"):
        win = m.window("concrete", 90, .5)
        bed = FINE[(v + 1) % 4]
        run = 0
        for a, b in zip(line, line[1:]):
            long = math.hypot(a[0] - b[0], a[1] - b[1])
            for side in (0, 1):
                if side == 0:
                    pts = [V((-s + .0012, -a[0], a[1])), V((a[0], -a[0], a[1])), V((b[0], -b[0], b[1])), V((-s + .0012, -b[0], b[1]))]
                else:
                    pts = [V((a[0], -a[0], a[1])), V((a[0], s - .0012, a[1])), V((b[0], s - .0012, b[1])), V((b[0], -b[0], b[1]))]
                pts = [V((p.x + c, p.y - c, p.z)) for p in pts]
                m.face(pts, [win.uv((p.x if side == 0 else p.y) + .5, run + (long if i > 1 else 0)) for i, p in enumerate(pts)], [course_tone(bed, p, high) for p in pts], 0)
            run += long
    with m.part("anchor"):
        w = m.window("plaster", 30, .1)
        m.flat([V((-s + c, s - c, .01)), V((-s + c + .001, s - c, .01)), V((-s + c, s - c, .011))], w, .4)


@model("towerFinial", "Turmspitze mit Fahne", "Finial with vane", "metal", [.62, 1.75, .26], axis="y", tris=(80, 500))
def tower_finial(m, v):
    """Top of the tower: a lead hood over the point of the rafters, an iron rod, a copper ball that has gone dull, and a
    plain vane that turns on the rod."""
    m.ground = False
    m.shade = .2
    with m.part("hood"):
        lathe(m, [(.130, 0), (.128, .02), (.075, .20), (.046, .38), (.030, .46), (.014, .47)], 8, STEEL[0], STEEL[1], tone=lambda i, j: times(LEAD, (1.3, 1.1, 1.0, 1.1, 1.3, 1.2)[i] * (.94 + .1 * (j % 2))), smooth=40, start=.5)
    with m.part("rod"):
        pole(m, [V((0, 0, .44)), V((0, 0, 1.75))], .011, "ironWorn", 110, sides=5, tone=(.20, .18, .165))
    with m.part("ball"):
        r, c = .075, .78
        lathe(m, [(.012, c - r), (.052, c - r * .72), (r, c), (.052, c + r * .72), (.012, c + r)], 10, STEEL[0], STEEL[1], tone=lambda i, j: times((.33, .30, .22), (.7, .85, 1.0, 1.15, 1.2)[i]), smooth=70)
    with m.part("vane"):
        t, z = .004, 1.40
        shape = [(.02, z - .085), (.27, z - .10), (.31, z - .035), (.235, z), (.31, z + .035), (.27, z + .10), (.02, z + .085)]
        for y, flip in ((-t, False), (t, True)):
            for quad_ in ((0, 1, 2, 3), (3, 4, 5, 6), (0, 3, 6)):
                pts = [V((shape[i][0], y, shape[i][1])) for i in quad_]
                m.flat(pts[::-1] if flip else pts, m.window("ironWorn", 110, .2), (.21, .185, .165), along=(1, 0, 0))
    with m.part("point"):
        slab(m, V((-.27, -.006, 1.392)), V((.0, .006, 1.408)), "ironWorn", 110, (.20, .18, .165))
        m.flat([V((-.31, -.006, 1.40)), V((-.24, -.006, 1.365)), V((-.24, -.006, 1.435))], m.window("ironWorn", 110, .1), (.21, .185, .165))
        m.flat([V((-.24, .006, 1.435)), V((-.24, .006, 1.365)), V((-.31, .006, 1.40))], m.window("ironWorn", 110, .1), (.21, .185, .165))
    m.joint("*", "*")
    m.loose.append("*")

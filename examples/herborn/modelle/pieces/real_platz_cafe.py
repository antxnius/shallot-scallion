# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Street cafe: tables, two kinds of chairs, large parasol with its weight, menu board, clipped box, crockery."""

import math

from pieces.plants import HAZEL, LIME, leafy
from pieces.real_platz_street import CAST, DARK, ZINC
from pieces.real_platz_tools import UP, ball, bar, block, curve, face, lid, mix, mul, noise, plain, plank, plate, rough, shell, spiral, step, tube, turned, unit, weather, write
from toolkit.finish import model
from toolkit.model import TAU, V

ALU = (.50, .51, .51)


def sheet(m, grid, thick, mat, tone, density=80, under=.55, smooth=60):
    """A bent panel: rows of points, skinned on both sides and round the edge. Its front is the side from which rows
    (going on) and columns turn counter-clockwise."""
    grid = [[V(p) for p in r] for r in grid]
    R, C = len(grid), len(grid[0])

    def normal(i, j):
        a = grid[min(R - 1, i + 1)][j] - grid[max(0, i - 1)][j]
        b = grid[i][min(C - 1, j + 1)] - grid[i][max(0, j - 1)]
        return unit(b.cross(a))
    low = [[grid[i][j] - normal(i, j) * thick for j in range(C)] for i in range(R)]
    wide = max(sum((r[j + 1] - r[j]).length for j in range(C - 1)) for r in grid)
    win = None if mat[0] == "~" else m.window(mat, density, min(wide, .9))
    bands = None
    if mat == "wicker":                         # every step is its own band of the picture, so that the rods stay as fine as they are
        bands = [m.window(mat, 240, sum((grid[i + 1][j] - grid[i][j]).length for j in range(C)) / C) for i in range(R - 1)]
    value = tone if callable(tone) else (lambda i, j: tone)
    cols = [0]
    for j in range(C - 1):
        cols.append(cols[-1] + sum((r[j + 1] - r[j]).length for r in grid) / R)
    across = mat == "wicker"                    # the weave lies crosswise
    rows = [0]
    for i in range(R - 1):
        rows.append(rows[-1] + sum((grid[i + 1][j] - grid[i][j]).length for j in range(C)) / C)
    lim = 9 if win is None else win.height / win.density

    def put(q, ij, k):
        tones = [mul(value(*c), k) for c in ij]
        if win is None:
            face(m, q, tones, mat, smooth)
        elif bands:
            i0 = min(i for i, _ in ij)
            high = sum((grid[i0 + 1][j] - grid[i0][j]).length for j in range(C)) / C
            m.face(q, [bands[i0].uv(cols[j], high * (i - i0)) for i, j in ij], tones, smooth)
        else:
            long, side = (cols, rows) if across else (rows, cols)
            pl = [(long[j if across else i], side[i if across else j]) for i, j in ij]
            base = min(b for _, b in pl)
            shift = math.floor(base / lim + 1e-6) * lim if max(b for _, b in pl) > lim else 0
            m.face(q, [win.uv(a, min(lim, b - shift)) for a, b in pl], tones, smooth)
    for i in range(R - 1):
        for j in range(C - 1):
            ij = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            put([grid[a][b] for a, b in ij], ij, 1)
            put([low[a][b] for a, b in ij[::-1]], ij[::-1], under)
    rim = [(0, j) for j in range(C)] + [(i, C - 1) for i in range(1, R)] + [(R - 1, j) for j in range(C - 2, -1, -1)] + [(i, 0) for i in range(R - 2, 0, -1)]
    for a, b in zip(rim, rim[1:] + rim[:1]):
        q = [low[a[0]][a[1]], low[b[0]][b[1]], grid[b[0]][b[1]], grid[a[0]][a[1]]]
        face(m, q, mul(value(*a), .8), "~paint" if win is None else mat, 0, density=density)


# ---- tables and chairs ----------------------------------------------------------------------------

@model("rpTable", "Bistrotisch", "Bistro table", "town", [[.74, .735, .74], [.72, .735, .72]], axis="x", variants=2, tris=(300, 1700))
def table(m, v):
    """Pressed wood top with a metal band on a cast column with four feet. 0 round, 1 square with rounded corners."""
    plain(m, reach=.2)
    n = 32
    if v == 0:
        ring = lambda q, z: [V((math.cos(j / n * TAU) * .37 * q, math.sin(j / n * TAU) * .37 * q, z)) for j in range(n)]
    else:
        def ring(q, z):
            out = []
            for k in range(4):
                for i in range(8):
                    a = (k * 90 + i / 7 * 90) * math.pi / 180
                    cx, cy = (.30 * (1 if k in (0, 3) else -1), .30 * (1 if k in (0, 1) else -1))
                    out.append(V(((cx + math.cos(a) * .06) * q, (cy + math.sin(a) * .06) * q, z)))
            return out
    with m.part("top"):
        shell(m, [ring(.97, .702), ring(.995, .704), ring(1, .708), ring(1, .729), ring(.992, .7335), ring(.972, .735)], tone=mul(ALU, .85), smooth=30)
        top = ring(.972, .735)
        bands = 5
        # cut into bands as wide as the strip allows, so that the picture is not stretched
        span = .74 / bands
        for b in range(bands):
            y0, y1 = -.37 + b * span, -.37 + (b + 1) * span
            poly = [V(p) for p in top]
            for lim_, sign in ((y0, 1), (y1, -1)):
                new = []
                for p, q in zip(poly, poly[1:] + poly[:1]):
                    dp, dq = (p.y - lim_) * sign, (q.y - lim_) * sign
                    if dp >= 0:
                        new.append(p)
                    if (dp > 0 > dq) or (dp < 0 < dq):
                        new.append(p.lerp(q, dp / (dp - dq)))
                poly = new
            win = m.window("staves", 160, span)
            shade_ = m.rng.uniform(.82, 1.12)
            keep = [p for k, p in enumerate(poly) if (p - poly[k - 1]).length > 2e-4]
            i, j = 0, len(keep) - 1
            order = []
            while j - i >= 2:
                order.append((keep[i], keep[i + 1], keep[j]))
                i += 1
                if j - i >= 2:
                    order.append((keep[i], keep[j - 1], keep[j]))
                    j -= 1
            for t in order:
                if (t[1] - t[0]).cross(t[2] - t[0]).length > 1e-7:
                    m.face(list(t), [win.uv(p.x + .4, p.y - y0) for p in t], [mul((1.0, .84, .66), shade_ * (.80 + .36 * rough(p.x * 6, p.y * 6, 0, 3 + v)) * (1.22 - .30 * step(.28, .37, p.length if v == 0 else max(abs(p.x), abs(p.y))))) for p in t], 0)
        lid(m, ring(.97, .702)[::-1], (.10, .09, .08))
    with m.part("column"):
        turned(m, [(.036, .080), (.040, .095), (.030, .108), (.026, .125), (.026, .60), (.030, .625), (.044, .640), (.044, .652), (.028, .662), (.028, .688)], 14, tone=CAST, smooth=40, caps=(True, True))
        for k in range(2):
            with m.at((0, 0, 0), 90 * k + 45):
                block(m, (-.24, -.016, .684), (.24, .016, .702), .003, tone=CAST)
    for k in range(4):
        with m.part(f"foot{k}"), m.at((0, 0, 0), 90 * k + 45):
            p = curve([(.010, 0, .112), (.09, 0, .100), (.20, 0, .050), (.285, 0, .022), (.315, 0, .018)], 3)
            tube(m, p, 1, 6, tone=CAST, smooth=50, sect=[(.022, -.010), (.022, .004), (.010, .012), (-.010, .012), (-.022, .004), (-.022, -.010)], up=(0, 0, 1))
            turned(m, [(.022, 0), (.022, .010), (.012, .014)], 10, tone=DARK, smooth=40, centre=(.305, 0, 0), caps=(True, True))
    weather(m, 51 + v, .28, 7, .30, .15)


@model("rpChairWicker", "Korbstuhl", "Wicker chair", "town", [.572, .879, .642], axis="y", variants=2, tris=(700, 2600))
def chair_wicker(m, v):
    """Terrace chair: aluminium pipe, woven seat and back, wooden slats on the arms. 0 dark brown weave, 1 light weave."""
    plain(m, reach=.2)
    weave = [(.58, .50, .46), (1, 1, 1)][v]
    for s in (-1, 1):
        with m.part(f"frame{s}"):
            X = s * .262
            p = curve([(X, -.285, .012), (X, -.255, .30), (X, -.238, .565), (X, -.205, .628), (X, -.10, .645), (X, .10, .640), (X * .985, .225, .625)], 4)
            tube(m, p, .0128, 8, tone=ALU, smooth=70)
            p = curve([(X * .97, .325, .012), (X * .97, .245, .28), (X * .965, .205, .44), (X * .955, .250, .66), (X * .93, .292, .845)], 4)
            tube(m, p, .0128, 8, tone=ALU, smooth=70)
            tube(m, [(X * .99, -.262, .395), (X * .97, .222, .385)], .0110, 7, tone=ALU, smooth=70)
            for y, z in ((-.286, 0), (.326, 0)):
                turned(m, [(.0155, 0), (.0160, .020), (.0135, .026)], 8, tone=DARK, smooth=40, centre=(X if y < 0 else X * .97, y, z), caps=(True, True))
        with m.part(f"arm{s}"):
            with m.at((s * .262, -.02, .656), -1, "X"):
                block(m, (-.024, -.170, -.006), (.024, .185, .010), .004, "staves", lambda p: mul((1.0, .88, .70), 1.15 - .35 * step(.10, .18, abs(p.y))), along=1, density=170)
    with m.part("cross"):
        tube(m, [(-.262, -.262, .395), (.262, -.262, .395)], .0110, 7, tone=ALU, smooth=70)
        tube(m, [(-.25, .300, .838), (-.12, .318, .852), (.12, .318, .852), (.25, .300, .838)], .0120, 8, tone=ALU, smooth=70)
    shade = lambda a, b: (lambda i, j: mul(weave, (.74 + .30 * noise(i * .9 + a, j * .9 + b, 0, 5)) * (1.12 if (i + j) % 2 else .88)))
    with m.part("seat"):                        # hollow in the middle, rolled down in front
        cols = [-.248, -.19, -.115, -.04, .04, .115, .19, .248]
        rows = [(-.292, .368), (-.298, .400), (-.275, .421), (-.20, .428), (-.05, .420), (.10, .414), (.215, .414)]
        grid = [[(x, y, z - .016 * (1 - (x / .25) ** 2) * (1 if i > 2 else 0)) for x in cols] for i, (y, z) in enumerate(rows)]
        sheet(m, grid, .012, "wicker", shade(1, 2))
    with m.part("back"):
        rows = [(.205, .425), (.219, .49), (.232, .55), (.247, .615), (.262, .68), (.277, .742), (.290, .80), (.302, .868)]
        grid = [[(x * (1 - .05 * i / 7), y + .035 * (1 - (x / .25) ** 2) - .006, z + (.012 * (1 - (x / .25) ** 2) if i == 7 else 0)) for x in cols] for i, (y, z) in enumerate(rows)]
        sheet(m, grid, .012, "wicker", shade(5, 9))
    weather(m, 55 + v, .18, 9, .25, .15)


@model("rpChairFold", "Klappstuhl", "Folding chair", "town", [.454, .851, .528], axis="y", variants=3, tris=(600, 2000))
def chair_fold(m, v):
    """Garden chair of flat steel with slats, as in every beer garden. 0 oiled wood, 1 green, 2 white paint."""
    plain(m, reach=.2)
    rng = m.rng
    wood, mat = [((1.0, .86, .66), "staves"), ((.045, .135, .070), "paint"), ((.86, .85, .80), "paint")][v]
    steel = mul(CAST, .9) if v != 2 else (.40, .40, .38)
    for s in (-1, 1):
        with m.part(f"side{s}"):
            A = curve([(s * .212, -.245, .006), (s * .212, -.02, .30), (s * .212, .115, .50), (s * .212, .195, .70), (s * .212, .225, .848)], 4)
            tube(m, A, 1, 4, tone=steel, smooth=50, sect=bar(.024, .007), up=(1, 0, 0))
            B = curve([(s * .200, .265, .006), (s * .200, .06, .27), (s * .200, -.10, .405), (s * .200, -.185, .436)], 4)
            tube(m, B, 1, 4, tone=steel, smooth=50, sect=bar(.022, .007), up=(1, 0, 0))
            tube(m, [(s * .190, -.205, .434), (s * .190, .13, .428)], 1, 4, tone=steel, smooth=0, sect=bar(.006, .022), up=(0, 0, 1))
            with m.at((s * .206, .0285, .315), 90, "Y"):
                turned(m, [(.010, -.012), (.010, .012)], 8, tone=mul(ZINC, .8), smooth=30, caps=(True, True))
    with m.part("bars"):
        for y, z in ((-.18, .088), (.205, .088), (.085, .452)):
            tube(m, [(-.212, y, z), (.212, y, z)], .0055, 6, tone=steel, smooth=60)
    n = 0
    spots = [(-.205, .446, 8), (-.150, .447, 0), (-.095, .445, -1), (-.040, .443, -1), (.015, .441, -1), (.070, .439, 0)]
    for y, z, t in spots:
        n += 1
        with m.part(f"slat{n}"), m.at((rng.uniform(-.002, .002), y, z), t + rng.uniform(-.6, .6), "X"):
            k = mul(wood, rng.uniform(.86, 1.06))
            plank(m, (.444, .041, .015), mat, k, density=170 if v == 0 else 110, segs=6, bevel=.0035, grey=.22 if v == 0 else .10, worn=.12 if v == 0 else .25)
            for sx in (-.190, .190):
                turned(m, [(.005, .0075), (.0035, .0092)], 6, tone=mul(ZINC, .5), smooth=60, centre=(sx, 0, 0), caps=(False, True))
    for y, z in ((.150, .625), (.203, .790)):
        n += 1
        with m.part(f"slat{n}"):
            H = .088 if z > .7 else .062
            k = mul(wood, rng.uniform(.9, 1.05))
            grid = [[(x, y + .020 * (1 - (x / .225) ** 2) - .012 + .018 * q, z + q * H * .5 + (.008 * (1 - (x / .225) ** 2) if z > .7 and q > 0 else 0)) for x in (-.225, -.12, 0, .12, .225)] for q in (-1, -.88, .88, 1)]
            sheet(m, grid, .014, mat, lambda i, j, k=k: mul(k, (.88 if i in (0, 3) else 1) * (.90 if j in (0, 4) else 1.05)), 150 if v == 0 else 110, .8, 40)
    weather(m, 61 + v, .24, 6, .25, .15)


# ---- parasol ---------------------------------------------------------------------------------------

RIBS = 8


CLOTH = ("cloth", "valance", "cap", "tie")


@model("rpParasol", "Sonnenschirm, Tuch", "Parasol, cloth", "town", [[2.781, .772, 2.781], [.447, 1.469, .421]], axis="x", variants=2, tris=(500, 4200))
def parasol_cloth(m, v):
    """The cloth of a 3 m parasol: 0 open, sagging between the ribs, 1 closed and tied. Wants a tint for its colour."""
    parasol(m, v)
    m.faces = [f for f in m.faces if f.part in CLOTH]


@model("rpParasolFrame", "Sonnenschirm, Gestell", "Parasol, frame", "town", [[2.716, 2.699, 2.716], [.064, 2.539, .064]], axis="y", variants=2, tris=(200, 1600))
def parasol_frame(m, v):
    """Pole, ribs and stays for rpParasol."""
    parasol(m, v)
    m.faces = [f for f in m.faces if f.part not in CLOTH]


def parasol(m, v):
    """Large market parasol of heavy cotton, 3 m. 0 open: cloth sags between the ribs, loose valance, wind cap.
    1 closed and tied. Wants a tint for the colour of the cloth; wood and iron are nearly untouched by it."""
    plain(m, reach=.30, shade=.55)
    cloth = (1, 1, 1)
    with m.part("pole"):
        turned(m, [(.024, .0), (.024, 1.12), (.030, 1.125), (.030, 1.19), (.024, 1.195), (.024, 2.42)], 12, "fresh", (.62, .52, .42), 40, density=62, grain="along")
        turned(m, [(.032, 1.12), (.033, 1.125), (.033, 1.195), (.032, 1.20)], 12, tone=mul(ZINC, .9), smooth=40, caps=(True, True))
        ball(m, (0, 0, 2.66 if v == 0 else 2.50), .030, (.42, .28, .17), sides=10, rows=5, flat=1.3)
    if v == 1:
        rng = m.rng
        prof = [(.035, 2.49), (.070, 2.44), (.088, 2.30), (.098, 2.05), (.108, 1.80), (.098, 1.62), (.116, 1.40), (.150, 1.18), (.168, 1.02)]
        rows = []
        for i, (r, z) in enumerate(prof):
            deep = .08 + .22 * step(0, 8, i) * (.55 if i == 5 else 1)
            rows.append([V((math.cos(j / 32 * TAU) * r * (1 + deep * (1 if j % 4 in (1, 2) else -1) * (.8 + .4 * noise(j * .7, i * .5, 0, 3))), math.sin(j / 32 * TAU) * r * (1 + deep * (1 if j % 4 in (1, 2) else -1) * (.8 + .4 * noise(j * .7, i * .5, 0, 3))), z + (.03 * noise(j * .5, 3, 0, 4) if i == len(prof) - 1 else 0))) for j in range(32)])
        with m.part("cloth"):
            shell(m, rows[::-1], "~plaster", lambda i, j: mul((.53, .48, .40), .66 if j % 4 in (0, 3) else 1), 70)
            lid(m, rows[0], (.40, .36, .30))
            shell(m, [[V((p.x * .9, p.y * .9, p.z)) for p in rows[-2]], [V((p.x * .95, p.y * .95, p.z + .003)) for p in rows[-1]]], "~plaster", (.22, .20, .17), 70)
        with m.part("tie"):
            shell(m, [[V((math.cos(j / 24 * TAU) * r, math.sin(j / 24 * TAU) * r, z)) for j in range(24)] for r, z in ((.112, 1.595), (.118, 1.60), (.118, 1.64), (.112, 1.645))], tone=(.5, .48, .44), smooth=40)
        return
    apex, hem, R = 2.58, 2.06, 1.50
    tip = lambda k: V((math.cos(k * TAU / RIBS + TAU / 16) * R, math.sin(k * TAU / RIBS + TAU / 16) * R, hem))
    top = V((0, 0, apex))

    def at(k, s, t):
        """Place on the cloth between rib k and the next: s across 0 to 1, t from the top (0) to the hem (1)."""
        a, b = tip(k), tip((k + 1) % RIBS)
        rib = lambda e: top.lerp(e, t) - UP * (.055 * math.sin(math.pi * t) * -1)      # the ribs bow upwards
        p = rib(a).lerp(rib(b), s)
        sag = 4 * s * (1 - s)
        inward = V((p.x, p.y, 0))
        fold = .004 * math.sin(s * 9 + k * 3) * t * sag
        p -= UP * (.085 * sag * math.sin(math.pi * min(1, t * .86)) + fold)
        p -= inward * (.055 * sag * t * t)
        return p
    S = (0, .035, .17, .34, .5, .66, .83, .965, 1)
    T = (.085, .26, .46, .64, .80, .92, 1)
    COTTON = (.53, .48, .40)                    # the cloth is heavy and calm: seen from a step away it has no weave

    def light(k, s, t):                         # the light follows the sagging cloth, but stops at every seam
        s0, s1, t0, t1 = max(0, s - .03), min(1, s + .03), max(.02, t - .03), min(1, t + .03)
        return unit((at(k, s, t1) - at(k, s, t0)).cross(at(k, s1, t) - at(k, s0, t)) * -1)

    def dirt(p, s, t):
        c = .90 + .16 * rough(p.x * 1.6, p.y * 1.6, 0, 9) - .13 * step(.030, 0, min(s, 1 - s)) - .10 * step(.25, 0, t) - .07 * step(.86, 1, t) * rough(p.x * 5, p.y * 5, 0, 19)
        return mul(COTTON, c)
    with m.part("cloth"):
        for k in range(RIBS):
            for i in range(len(T) - 1):
                for j in range(len(S) - 1):
                    c = [(S[j], T[i + 1]), (S[j + 1], T[i + 1]), (S[j + 1], T[i]), (S[j], T[i])]
                    q = [at(k, *x) for x in c]
                    n_ = [light(k, *x) for x in c]
                    n_ = [x if x.z > 0 else -x for x in n_]
                    face(m, q, [dirt(p, *x) for p, x in zip(q, c)], "~plaster", 0, n_)
                    face(m, [p - UP * .004 for p in q[::-1]], [mul(COTTON, (.60 + .16 * x[1]) * (.86 if min(x[0], 1 - x[0]) < .01 else 1)) for x in c[::-1]], "~plaster", 0, [-x for x in n_[::-1]])
    with m.part("valance"):                     # hangs from the hem: four even scallops on every panel, bound at the edge
        for k in range(RIBS):
            n = 20
            hang = []
            for j in range(n + 1):
                s = j / n
                i = max(a for a in range(len(S) - 1) if S[a] <= s + 1e-9)
                p = at(k, S[i], 1).lerp(at(k, S[i + 1], 1), (s - S[i]) / (S[i + 1] - S[i]))     # exactly along the hem
                o = unit(V((p.x, p.y, 0)))
                edge = min(1, 5 * min(s, 1 - s))
                wave = math.sin(s * math.pi * 8 + k) * .007 * edge
                f = (s * 4) % 1
                drop = .112 + .046 * math.sqrt(max(0, 1 - (2 * f - 1) ** 2))
                if j % 5 == 0:
                    drop = .112
                hang.append([p, p + o * (.006 + wave * .5) - UP * .070, p + o * (-.002 + wave) - UP * (drop - .012), p + o * (-.003 + wave) - UP * drop])
            for j in range(n):
                for i in range(3):
                    q = [hang[j][i + 1], hang[j + 1][i + 1], hang[j + 1][i], hang[j][i]]
                    t_ = mul(COTTON, .97 - .04 * i if i < 2 else .70)
                    face(m, q, t_, "~plaster", 60)
                    if i < 2:
                        face(m, [p - unit(V((p.x, p.y, 0))) * .003 for p in q[::-1]], mul(COTTON, .58), "~plaster", 60)
    with m.part("cap"):                         # wind cap over the opening at the top
        rows = []
        for r, z in ((.30, 2.475), (.20, 2.545), (.10, 2.598), (.030, 2.622)):
            rows.append([V((math.cos((j + .5) / 16 * TAU) * r * (1 - .05 * (j % 2 == 0)), math.sin((j + .5) / 16 * TAU) * r * (1 - .05 * (j % 2 == 0)), z)) for j in range(16)])
        shell(m, rows, "~plaster", lambda i, j: mul(COTTON, .97 if j % 2 else .84), 50)
        shell(m, [[p - UP * .004 for p in r] for r in rows[::-1]], "~plaster", mul(COTTON, .5), 50)
    with m.part("ribs"):
        for k in range(RIBS):
            d = unit(V((tip(k).x, tip(k).y, 0)))
            path = [at(k, 0, t) - UP * (.030 + .006 * t) for t in (.05, *T[1:-1], .975)]
            tube(m, path, 1, 4, tone=(.36, .25, .15), smooth=40, sect=bar(.013, .022), up=(0, 0, 1))
            tube(m, [d * .040 + UP * 1.98, at(k, 0, .50) - UP * .044], 1, 4, tone=(.36, .25, .15), smooth=0, sect=bar(.014, .018), up=(0, 0, 1))
        turned(m, [(.046, 1.94), (.050, 1.95), (.050, 2.0), (.044, 2.01)], 12, tone=(.34, .23, .14), smooth=30, caps=(True, True))
        turned(m, [(.042, 2.50), (.048, 2.51), (.048, 2.56), (.042, 2.57)], 12, tone=(.34, .23, .14), smooth=30, caps=(True, True))


@model("rpParasolFoot", "Schirmständer", "Parasol foot", "town", [.92, .418, .92], axis="x", variants=1, tris=(200, 900))
def parasol_foot(m, v):
    """Steel cross weighed down with four concrete slabs, a sleeve with a clamping screw."""
    plain(m, reach=.2)
    for i, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        with m.part(f"slab{i}"), m.at((a * .238, b * .238, .022), m.rng.uniform(-1, 1)):
            k = m.rng.uniform(.85, 1.05)
            block(m, (-.215, -.215, 0), (.215, .215, .048), .005, "concrete", lambda p, k=k: mul((.88, .86, .82), k * (.8 + .4 * rough(p.x * 7 + 3, p.y * 7, 0, 5))), along=0)
    with m.part("cross"):
        block(m, (-.46, -.020, .002), (.46, .020, .050), .003, tone=mul(ZINC, .75))
        block(m, (-.020, -.46, .003), (.020, .46, .051), .003, tone=mul(ZINC, .75))
        turned(m, [(.055, .045), (.055, .055), (.033, .062), (.031, .42), (.027, .42), (.027, .30)], 14, tone=mul(ZINC, .8), smooth=35)
        tube(m, [(.028, 0, .34), (.085, 0, .34)], .0085, 6, tone=DARK)
        tube(m, [(.080, 0, .315), (.080, 0, .365)], .009, 6, tone=DARK, dome=.004)
    weather(m, 71, .3, 6, .4, .2)


# ---- menu board -----------------------------------------------------------------------------------

@model("rpMenuBoard", "Aufsteller mit Tafel", "Menu board", "town", [.655, 1.133, .602], axis="x", variants=2, tris=(1200, 6000))
def menu_board(m, v):
    """Folding board with black slate paint, written in chalk, both sides. 0 dishes, 1 coffee and cake."""
    plain(m, reach=.2)
    texts = [[("Heute", .105), ("Linsensuppe   6,50", .050), ("Käsespätzle   11,80", .050), ("Forelle blau   16,90", .050), ("Apfelstrudel   4,90", .050)],
             [("Kaffee & Kuchen", .072), ("Pflaumenkuchen   3,80", .047), ("Käsetorte   3,90", .047), ("Kännchen Kaffee   4,60", .047), ("Eis im Becher   ab 3,20", .047)]][v]
    wood = (.66, .48, .36)
    rng = m.rng
    for side in (0, 1):
        with m.at((0, 0, 0), 180 * side), m.at((0, -.290, 0), -13.2, "X"):
            with m.part(f"frame{side}"):
                for s in (-1, 1):
                    block(m, (s * .305 - .0225, -.012, .0), (s * .305 + .0225, .012, 1.16), .004, "wood", mul(wood, rng.uniform(.9, 1.1)), along=2, density=140)
                for z in (.24, 1.105):
                    block(m, (-.2825, -.010, z - .0225), (.2825, .010, z + .0225), .003, "wood", mul(wood, rng.uniform(.9, 1.1)), along=0, density=140)
            with m.part(f"board{side}"):
                n = 6
                for i in range(n):              # chalk dust wiped across the slate
                    for j in range(n):
                        P = lambda a, b: V((-.284 + .568 * a / n, -.003, .26 + .825 * b / n))
                        q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]
                        t = [mul((.040, .042, .042), .7 + 1.4 * noise(p.x * 5 + side * 9, p.z * 2.2, 0, 7 + v) ** 2) for p in q]
                        face(m, q, t, "~paint")
                        face(m, [p + V((0, .007, 0)) for p in q[::-1]], (.05, .05, .05), "~paint")
            with m.part(f"chalk{side}"):
                z = .955
                for i, (text, size) in enumerate(texts):
                    k = rng.uniform(.56, .78)
                    write(m, text, rng.uniform(-.008, .008), -.0042, z, size, (k, k * .98, k * .92), centre=True, width=.52, bold=.004)
                    z -= .175 if i == 0 else .120
                # a line under the heading
                face(m, [(-.20, -.0042, .917), (.19, -.0042, .923), (.19, -.0042, .928), (-.20, -.0042, .921)], (.55, .54, .50))
    with m.part("chain"):
        for s in (-1, 1):
            tube(m, [(s * .305, -.20, .42), (s * .305, -.07, .385), (s * .305, .07, .385), (s * .305, .20, .42)], .0025, 4, tone=mul(ZINC, .8))
    weather(m, 73 + v, .18, 6, .30, .2, only=lambda f: "chalk" not in f.part)


# ---- box tree in a pot -----------------------------------------------------------------------------

@model("rpBoxTree", "Buchsbaum im Topf", "Box tree in a pot", "town", [[.741, 1.181, .712], [.682, 1.533, .664]], axis="y", variants=2, material="sheet-cut", tris=(1200, 5000))
def box_tree(m, v):
    """Clipped box in a clay pot. 0 ball on a short stem, 1 cone."""
    plain(m, reach=.16, shade=.6)
    rng = m.rng
    with m.part("pot"):
        prof = [(.150, 0), (.158, .008), (.190, .22), (.200, .285), (.216, .290), (.224, .298), (.226, .345), (.220, .352), (.204, .352), (.200, .335), (.196, .310)]
        tone = lambda i, j: mul(mix((.95, .50, .33), (.80, .60, .48), rough(j * .5, prof[i][1] * 9, 0, 5 + v)), (.35 if i > 8 else 1) * (1 - .45 * step(.08, 0, prof[i][1])))
        turned(m, prof, 22, "plaster", tone, 40, caps=(True, False))
        turned(m, [(.198, .31), (.10, .322), (.01, .326)], 22, "earth", (.6, .58, .55), 60, caps=(False, True))
    if v == 0:
        with m.part("stem"):
            tube(m, [(0, 0, .31), (.012, .005, .45), (-.004, 0, .62)], [.020, .017, .016], 7, "bark", .9, 70, caps=(False, False), density=90)
        C, r = V((0, 0, .82)), .30
        out = lambda a, b: (V((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b))), C)
        surface = lambda a, b: C + out(a, b)[0] * r * (1 + .05 * math.sin(3 * a + b * 4) + .04 * math.sin(5 * b + a))
    else:
        surface = lambda a, b: V((math.cos(a), math.sin(a), 0)) * (.285 * (1 - b) ** .68 * (1 + .04 * math.sin(3 * a + b * 9)) * min(1, .62 + 5 * b) + .010) + UP * (.36 + 1.18 * b)
    with m.part("core"):
        rows = []
        if v == 0:
            for k in range(7):
                b = math.radians(-80 + k * 160 / 6)
                rows.append([C + (surface(j / 14 * TAU, b) - C) * .80 for j in range(14)])
        else:
            for k in range(8):
                rows.append([V((surface(j / 14 * TAU, k / 7.4).x * .78, surface(j / 14 * TAU, k / 7.4).y * .78, .37 + 1.14 * k / 7.4)) for j in range(14)])
        shell(m, rows, "~paint", (.040, .085, .022), 70)
        lid(m, rows[-1], (.040, .085, .022))
        lid(m, rows[0][::-1], (.03, .05, .018))
    with m.part("leaves"):
        for i in range(620):
            a = rng.random() * TAU
            if v == 0:
                b = math.asin(rng.uniform(-.97, 1))
                p, n = surface(a, b), out(a, b)[0]
            else:
                b = 1 - math.sqrt(rng.random())
                p = surface(a, b)
                n = unit(V((math.cos(a), math.sin(a), .28)))
            d = unit(n + V((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))) * .50)
            g = unit(unit(d.cross(V((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1)))), (1, 0, 0)) * .9 + n * .55 + UP * .2)
            s = rng.uniform(.085, .135)
            k = rng.uniform(.62, 1.0) * (.72 + .28 * step(-.6, .5, n.z))
            t = mul(mix((.50, .78, .36), (.66, .92, .42), rng.random()), k)
            leafy(m, p - g * s * .55 - n * .012, g, d, s, LIME if i % 2 else HAZEL, lambda i_, j_, t=t: mul(t, .78 + .30 * i_), lambda q, n=n: n, flip=rng.random() < .5, width=1.15)


# ---- on the table ----------------------------------------------------------------------------------

@model("rpTableware", "Gedeck", "Tableware", "town", [[.477, .167, .389], [.392, .252, .346]], axis="x", variants=2, tris=(700, 3600))
def tableware(m, v):
    """What stands on a cafe table. 0 two cups, spoons, sugar, ashtray. 1 two glasses, a bottle of water, the menu."""
    plain(m, reach=.06, shade=.7)
    china, brown = (.90, .89, .86), (.060, .024, .010)

    def cup(x, y, turn, full):
        with m.part(f"cup{x}"), m.at((x, y, 0), turn):
            turned(m, [(.030, 0), (.034, .003), (.060, .009), (.072, .015), (.070, .017), (.040, .009), (.02, .008)], 18, tone=china, smooth=50, caps=(True, True))
            turned(m, [(.021, .008), (.023, .012), (.034, .030), (.040, .056), (.041, .066), (.039, .066), (.037, .056), (.035, .050 if full else .020)], 18, tone=china, smooth=50)
            turned(m, [(.0358, .051 if full else .021), (.02, .051 if full else .021)], 18, tone=brown if full else mul(brown, 2), smooth=0, caps=(False, True))
            tube(m, curve([(.038, 0, .055), (.058, 0, .056), (.060, 0, .036), (.034, 0, .026)], 3), .0036, 6, tone=china, smooth=70)
            tube(m, [(-.055, .030, .016), (-.010, .052, .016)], .0018, 4, tone=ALU)
            ball(m, (-.003, .055, .0165), .009, ALU, sides=8, rows=3, flat=.35)
    if v == 0:
        cup(-.165, -.11, 30, True)
        cup(.160, .10, 200, False)
        with m.part("sugar"):
            turned(m, [(.030, 0), (.036, .010), (.037, .055), (.034, .060), (.030, .085), (.010, .105), (.006, .110)], 14, tone=(.78, .78, .76), smooth=50, centre=(-.02, .085, 0), caps=(True, True))
            tube(m, [(-.02, .085, .108), (-.012, .080, .128)], .004, 6, tone=ALU)
        with m.part("vase"):
            turned(m, [(.022, 0), (.028, .012), (.026, .040), (.013, .066), (.014, .078), (.011, .078), (.010, .060)], 12, tone=(.16, .26, .34), smooth=50, centre=(.045, -.02, 0))
            for a, h in ((20, .150), (140, .162), (260, .140)):
                c, s = math.cos(math.radians(a)) * .022, math.sin(math.radians(a)) * .022
                tube(m, [(.045, -.02, .066), (.045 + c * .5, -.02 + s * .5, .11), (.045 + c, -.02 + s, h)], .0015, 4, tone=(.10, .20, .05))
                for k in range(7):
                    b = k / 7 * TAU
                    o = V((.045 + c, -.02 + s, h))
                    d, t = V((math.cos(b), math.sin(b), .25)), V((-math.sin(b), math.cos(b), 0))
                    for w in (1, -1):
                        q = [o, o + d * .010 - t * .005, o + d * .018, o + d * .010 + t * .005]
                        face(m, q if w > 0 else [p - UP * .0006 for p in q[::-1]], (.86, .80, .76) if a != 140 else (.74, .25, .30), smooth=0)
                ball(m, (.045 + c, -.02 + s, h), .0045, (.70, .46, .05), sides=6, rows=2)
        with m.part("ash"):
            turned(m, [(.040, 0), (.046, .004), (.047, .026), (.042, .027), (.038, .010)], 16, tone=(.20, .21, .21), smooth=40, centre=(-.20, .15, 0), caps=(True, True))
        with m.part("bill"):
            with m.at((.17, -.13, 0), 24):
                block(m, (-.032, -.055, .0), (.032, .055, .0022), .0008, tone=(.86, .85, .80))
    else:
        for x, y, h in ((-.15, -.10, .055), (.15, .08, .085)):
            with m.part(f"glass{x}"), m.at((x, y, 0)):
                turned(m, [(.046, 0), (.047, .003), (.046, .005)], 16, tone=(.55, .50, .42), smooth=30, caps=(True, True))
                juice, rim = ((.66, .27, .025), (.80, .42, .06)) if x < 0 else ((.34, .17, .075), (.78, .68, .54)), (.50, .56, .56)
                fill = h + .030
                turned(m, [(.026, .005), (.029, .012), (.0295, .020)], 14, tone=(.42, .47, .47), smooth=60, caps=(True, False))
                turned(m, [(.0295, .020), (.0325, fill - .018), (.0328, fill)], 14, tone=lambda i, j, c=juice: c[0] if i < 1 else mix(c[0], c[1], .5) if i < 2 else c[1], smooth=60)
                turned(m, [(.0328, fill), (.0345, .132), (.0335, .134), (.0318, fill + .002)], 14, tone=lambda i, j, c=rim: mul(c, .9 if i != 2 else 1.5), smooth=60)
                turned(m, [(.0318, fill + .002), (.01, fill + .002)], 14, tone=juice[1], smooth=0, caps=(False, True))
        with m.part("bottle"):
            turned(m, [(.030, 0), (.034, .006), (.034, .130), (.030, .152), (.016, .192), (.013, .205), (.013, .232), (.015, .234), (.015, .248), (.010, .252)], 14, "~glass", (.45, 1, .55), 50, centre=(.01, .09, 0), caps=(True, True))
            turned(m, [(.0346, .045), (.0346, .105)], 14, tone=(.78, .78, .72), smooth=50, centre=(.01, .09, 0))
        with m.part("menu"):                    # folded card, standing
            for s in (-1, 1):
                with m.at((.03, -.10, 0), 18), m.at((0, s * .035, 0), s * 15, "X"):
                    block(m, (-.055, -.0008, 0), (.055, .0008, .150), .0005, tone=(.30, .045, .035))
                    if s < 0:
                        for i, w in enumerate((.030, .034, .026, .032)):
                            face(m, [(-w, -.0013, .112 - i * .020), (w, -.0013, .112 - i * .020), (w, -.0013, .116 - i * .020), (-w, -.0013, .116 - i * .020)], (.80, .72, .50))
        with m.part("coaster"):
            with m.at((-.14, .14, 0), 15):
                block(m, (-.045, -.045, 0), (.045, .045, .0016), .0006, tone=(.66, .60, .48))

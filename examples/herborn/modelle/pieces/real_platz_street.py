# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Street furniture of an old town: cast lamp with several arms, signpost, bench, planter, litter bin,
bicycle stand, two bicycles, bollard, hydrant, iron tree grate."""

import math

from mathutils import Matrix

from pieces.real_platz import CORAL, PINK, RED, ROSE, edging, geraniums
from pieces.real_platz_tools import UP, ball, bar, block, curve, face, lid, mix, mul, noise, plain, plank, plate, rough, shell, spiral, step, tube, turned, unit, weather, weave, write
from toolkit.finish import model
from toolkit.model import TAU, V

CAST = (.050, .052, .054)                       # the grey-black of old iron paint
ZINC = (.40, .415, .42)
DARK = (.022, .023, .024)


# ---- lamp ------------------------------------------------------------------------------------------

@model("rpLampBase", "Laternenmast, Fuß", "Lamp post, foot", "town", [.46, 1.25, .46], axis="y", variants=1, tris=(600, 2200))
def lamp_base(m, v):
    """Cast foot: stepped plinth, fluted bell, rings."""
    plain(m, reach=.16)
    n = 24
    flute = lambda lo, hi: (lambda a, i: 1 - (.055 if lo <= i <= hi and round((a / TAU) * n - .5) % 2 else 0))
    prof = [(.222, 0), (.230, .012), (.230, .060), (.218, .074), (.196, .082), (.190, .100), (.196, .118), (.190, .132), (.168, .146), (.158, .168), (.150, .30), (.136, .44), (.126, .52),
            (.128, .535), (.146, .548), (.150, .566), (.144, .584), (.122, .600), (.110, .622), (.106, .66), (.110, .80), (.118, .90), (.112, .935), (.098, .955), (.100, .966), (.116, .978), (.118, .994), (.110, 1.008),
            (.092, 1.022), (.083, 1.05), (.079, 1.13), (.082, 1.142), (.092, 1.152), (.093, 1.168), (.084, 1.180), (.070, 1.192), (.066, 1.21), (.064, 1.25)]
    with m.part("foot"):
        turned(m, prof, n, tone=CAST, smooth=34, shape=lambda a, i: flute(9, 12)(a, i) * flute(19, 21)(a, i), caps=(False, True))
    with m.part("door"):                        # the little door for the fuses
        plate(m, [(-.040, .67), (.040, .67), (.040, .84), (.020, .862), (-.020, .862), (-.040, .84)], -.122, -.085, .004, tone=mul(CAST, 1.15), back=False)
        ball(m, (.024, -.124, .75), .006, mul(CAST, 1.6), sides=6, rows=3)
    for k in range(4):                          # bolts
        a = (k + .5) * TAU / 4
        with m.part(f"bolt{k}"):
            turned(m, [(.013, .066), (.013, .080), (.008, .085)], 6, tone=mul(CAST, 1.5), smooth=0, centre=(math.cos(a) * .208, math.sin(a) * .208, 0), caps=(False, True))
    weather(m, 3, .35, 6, .45, .30)


@model("rpLampShaft", "Laternenmast, Rohr", "Lamp post, shaft", "town", [.15, 2.1, .15], axis="y", variants=1, tris=(150, 900))
def lamp_shaft(m, v):
    """Slender tapered pipe with a ring at a third and a capital at the top."""
    plain(m, ground=False, reach=.1)
    prof = [(.064, 0), (.061, .30), (.059, .58), (.061, .588), (.070, .598), (.072, .612), (.066, .626), (.058, .634), (.056, .66), (.052, 1.2), (.048, 1.74), (.049, 1.752), (.060, 1.764), (.063, 1.780), (.058, 1.796),
            (.050, 1.808), (.050, 1.84), (.056, 1.90), (.068, 1.95), (.074, 1.975), (.075, 1.995), (.066, 2.010), (.054, 2.02), (.050, 2.05), (.050, 2.10)]
    with m.part("pipe"):
        turned(m, prof, 14, tone=CAST, smooth=40, caps=(False, True))
    weather(m, 5, .30, 4, 0)


@model("rpLampArm", "Laternenarm", "Lamp arm", "town", [.638, .54, .116], axis="x", variants=1, tris=(500, 2200))
def lamp_arm(m, v):
    """One arm with cast scrolls. Starts at the post (left end, x = -0.35) and carries a lantern on a cup whose top
    lies at the upper edge, 7 cm from the right end."""
    plain(m, ground=False, reach=.08, shade=.6)
    X, top = .62, .44                           # place of the cup, height of the bar; x = 0 is the axis of the post
    with m.part("bar"):
        block(m, (.045, -.011, top - .012), (X, .011, top + .012), .004, tone=CAST, smooth=40)
        block(m, (.040, -.028, .02), (.062, .028, top + .05), .005, tone=CAST)
        for z in (.08, .36):
            ball(m, (.066, 0, z), .010, mul(CAST, 1.4), sides=6, rows=3)
    fine = bar(.016, .007)
    lines = [
        curve([(.064, 0, .05), (.13, 0, .07), (.24, 0, .17), (.34, 0, .30), (.44, 0, .385)], 4) + spiral(.435, .345, .042, .010, 85, -420, 15)[1:],
        spiral(.155, .345, .012, .068, 300, 430, 16) + curve([(.205, 0, .29), (.215, 0, .22), (.185, 0, .15), (.135, 0, .125)], 3)[1:] + spiral(.135, .150, .025, .008, 270, -330, 9)[1:],
        spiral(.30, .385, .006, .034, 120, -390, 12),
        spiral(.545, .385, .008, .034, 40, 420, 12),
    ]
    for i, line in enumerate(lines):
        with m.part(f"scroll{i}"):
            tube(m, line, 1, 4, tone=CAST, smooth=50, sect=fine, up=(0, 1, 0))
    for x, z in ((.395, .352), (.262, .205), (.155, .345), (.545, .385)):        # cast rosettes where the bars meet
        with m.part(f"rose{x}"):
            for s in (1, -1):
                with m.at((x, 0, z), 90 * s, "X"):
                    turned(m, [(.016, .004), (.016, .011), (.008, .016)], 8, tone=mul(CAST, 1.2), smooth=40, caps=(False, True))
    with m.part("cup"):
        prof = [(.004, .30), (.014, .312), (.019, .330), (.012, .350), (.010, .362), (.022, .378), (.030, .395), (.030, .415), (.022, .428), (.022, .452), (.034, .466), (.036, .480), (.026, .492), (.022, .51), (.026, .530), (.060, .545), (.060, .56)]
        turned(m, prof, 12, tone=CAST, smooth=45, centre=(X, 0, 0), caps=(False, True))
    weather(m, 7, .35, 9, 0)


@model("rpLampTip", "Laternenmast, Spitze", "Lamp post, tip", "town", [.13, .46, .13], axis="y", variants=1, tris=(80, 500))
def lamp_tip(m, v):
    """Ends the post where no lantern stands on top."""
    plain(m, ground=False, reach=.05)
    prof = [(.050, 0), (.050, .10), (.062, .112), (.065, .128), (.056, .142), (.036, .155), (.030, .18), (.034, .21), (.050, .24), (.056, .27), (.048, .305), (.028, .335), (.018, .355), (.024, .372), (.024, .386), (.012, .410), (.003, .46)]
    with m.part("tip"):
        turned(m, prof, 12, tone=CAST, smooth=45)
    weather(m, 9, .3, 9, 0)


HEX = [(math.cos(math.radians(60 * k + 30)), math.sin(math.radians(60 * k + 30))) for k in range(6)]


def hexa(r, z):
    return [V((x * r, y * r, z)) for x, y in HEX]


@model("rpLantern", "Laterne", "Lantern", "town", [.521, .98, .583], axis="y", variants=1, tris=(900, 3000))
def lantern(m, v):
    """Six-sided town lantern, wider at the top: bars, roof in two tiers, palmettes at the corners, pine cone.
    The panes are a mesh of their own (rpLanternGlass), so that a game can let them glow."""
    plain(m, ground=False, reach=.08, shade=.5)
    lo, hi, z0, z1 = .125, .235, .145, .565
    with m.part("foot"):
        turned(m, [(.055, 0), (.058, .010), (.040, .022), (.030, .045), (.034, .065), (.060, .085), (.085, .098)], 12, tone=CAST, smooth=45)
        shell(m, [hexa(.085, .098), hexa(.122, .112), hexa(.140, .122), hexa(.140, .138), hexa(.132, .147), hexa(.112, .147)], tone=CAST, smooth=20)
        lid(m, hexa(.112, .147), mul(CAST, .6))
    for k in range(6):
        with m.part(f"post{k}"):
            x, y = HEX[k]
            tube(m, [(x * lo, y * lo, z0 - .002), (x * hi, y * hi, z1 + .002)], 1, 4, tone=CAST, smooth=0, sect=[(.008, -.010), (.008, .010), (-.008, .010), (-.008, -.010)], up=(x, y, 0), caps=(False, False))
    for r, z in ((lo, z0 + .008), (hi - .002, z1 - .010)):
        with m.part(f"rail{z:.2f}"):
            o, i = r + .006, r - .012
            shell(m, [hexa(i, z - .010), hexa(o, z - .010), hexa(o + .003, z + .010), hexa(i + .003, z + .010)], tone=mul(CAST, .9), smooth=0, loop=True)
    with m.part("roof"):
        rings = [(.205, .558), (.262, .562), (.278, .572), (.278, .590), (.266, .598), (.236, .612), (.196, .640), (.160, .678), (.128, .706), (.122, .716), (.132, .722), (.134, .736), (.120, .748), (.088, .768), (.062, .800), (.046, .822)]
        shell(m, [hexa(r, z) for r, z in rings], tone=mul(CAST, 1.1), smooth=16)
        lid(m, hexa(.205, .558)[::-1], mul(CAST, .5))
        lid(m, hexa(.046, .822), CAST)
        turned(m, [(.046, .818), (.052, .826), (.052, .834), (.034, .842), (.020, .854), (.019, .866), (.030, .874), (.030, .882), (.022, .890), (.034, .908), (.036, .926), (.028, .950), (.014, .970), (.002, .980)], 10, tone=CAST, smooth=50, caps=(True, True))
    fan = [(-.020, 0), (.020, 0), (.018, .018), (.034, .022), (.036, .036), (.024, .042), (.026, .058), (.012, .062), (0, .078), (-.012, .062), (-.026, .058), (-.024, .042), (-.036, .036), (-.034, .022), (-.018, .018)]
    for k in range(6):                          # palmettes, leaning outwards
        with m.part(f"palm{k}"), m.at((HEX[k][0] * .268, HEX[k][1] * .268, .588), 60 * k + 30 + 90), m.at((0, 0, 0), 14, "X"):
            plate(m, fan, -.006, .005, .003, tone=mul(CAST, 1.25), smooth=60)
    for k in range(6):                          # small cresting in the middle of every side
        with m.part(f"crest{k}"), m.at((math.cos(math.radians(60 * k)) * .236, math.sin(math.radians(60 * k)) * .236, .594), 60 * k + 90), m.at((0, 0, 0), 8, "X"):
            plate(m, [(-.030, 0), (.030, 0), (.026, .014), (.012, .020), (0, .036), (-.012, .020), (-.026, .014)], -.004, .004, .002, tone=mul(CAST, 1.15), smooth=60)
    weather(m, 11, .35, 9, 0)


@model("rpLanternGlass", "Laternenglas", "Lantern panes", "town", [.398, .41, .46], axis="y", variants=1, tris=(40, 400))
def lantern_glass(m, v):
    """Six panes of pale cathedral glass, a little darker towards the bars. Give it an own light at night."""
    plain(m, ground=False, reach=.05, shade=0)
    lo, hi, z0, z1 = .1235 * .985, .2335 * .985, 0, .41
    with m.part("panes"):
        for k in range(6):
            a0, a1, b0, b1 = hexa(lo, z0)[k], hexa(lo, z0)[(k + 1) % 6], hexa(hi, z1)[k], hexa(hi, z1)[(k + 1) % 6]
            P = lambda s, t: (a0 + (a1 - a0) * s) * (1 - t) + (b0 + (b1 - b0) * s) * t
            S, T = (0, .18, .5, .82, 1), (0, .12, .5, .86, 1)
            glow = lambda s, t: mul((.80, .745, .62), .40 + .60 * step(0, .30, min(s, 1 - s) * 1.5) * step(0, .24, t) * (1 - .55 * step(.80, 1, t)) * (.86 + .24 * noise(s * 4 + k * 7, t * 6)))
            for i in range(4):
                for j in range(4):
                    q = [(S[i], T[j]), (S[i + 1], T[j]), (S[i + 1], T[j + 1]), (S[i], T[j + 1])]
                    face(m, [P(*c) for c in q], [glow(*c) for c in q], "~paint")


@model("rpPoleFlowers", "Blumenampel am Mast", "Flower basket on a post", "town", [[1.126, .847, 1.10], [1.136, .806, 1.07]], axis="x", variants=2, material="sheet-cut", tris=(1500, 5000))
def pole_flowers(m, v):
    """Half a ball of hanging petunias and ivy geraniums round a post. 0 pink, 1 red."""
    plain(m, ground=False, reach=.10, shade=.35)
    with m.part("core"):
        turned(m, [(.10, .14), (.20, .20), (.27, .32), (.29, .42), (.20, .48), (.04, .49)], 12, tone=(.040, .070, .022), smooth=60, caps=(True, True))

    def place(rng, blossom):
        while True:
            a = rng.random() * TAU
            b = math.radians(rng.triangular(-80, 85, 10))
            k = rng.uniform(.72, 1) if not blossom else rng.uniform(.96, 1.06)
            bulge = 1 + .14 * math.sin(3 * a + v) + .12 * math.sin(5 * a + 2)
            d = V((math.cos(a), math.sin(a), 0))
            tail = .18 * max(0, math.sin(4 * a + 1.3 + v)) * max(0, -math.sin(b))
            p = d * (.42 * math.cos(b) * bulge * k + .05) + UP * (.44 + (.26 if b > 0 else .30) * math.sin(b) * bulge * k - tail)
            if blossom and noise(a * 5, b * 2 + 3, 0, 51 + v) < .36:
                continue
            return p, unit(d * math.cos(b) + UP * math.sin(b)), (k - .72) / .28 if not blossom else 1.0
    geraniums(m, place, 34, [((.55, PINK), (.45, ROSE)), ((.7, RED), (.3, CORAL))][v], head=(.027, .038), twigs=210, twig=(.15, .24), florets=11)


# ---- signpost --------------------------------------------------------------------------------------

@model("rpSignPole", "Wegweiser-Mast", "Signpost pole", "town", [.10, 3.3, .10], axis="y", variants=1, tris=(60, 400))
def sign_pole(m, v):
    """Galvanised pipe, 6 cm, in a sleeve, with a plastic cap."""
    plain(m, reach=.1)
    with m.part("pipe"):
        turned(m, [(.050, 0), (.050, .075), (.046, .085), (.031, .088), (.0305, .5), (.0302, 1.2), (.030, 2.2), (.030, 3.275)], 14, tone=lambda i, j: mul(DARK, 2) if i < 3 else ZINC, smooth=30)
        turned(m, [(.0325, 3.262), (.0325, 3.285), (.026, 3.297), (.010, 3.30)], 14, tone=mul(DARK, 1.6), smooth=40, caps=(True, True))
    weather(m, 13, .25, 5, .30, .6, drip=.15)


TOWNS = [("LERCHENMÜHL", "14 km", (.55, .06, .05), (.75, .55, .08)), ("TANNWERDER", "326 km", (.04, .15, .42), (.78, .76, .70)), ("EICHENFURT", "87 km", (.05, .24, .09), (.76, .56, .10)),
         ("BIRKENSTETT", "1.140 km", (.74, .55, .07), (.06, .06, .07)), ("MOHNHAUSEN", "9 km", (.52, .05, .06), (.78, .76, .72)), ("AHORNSBRÜCK", "613 km", (.05, .20, .45), (.74, .54, .08))]


@model("rpSignBoard", "Wegweiser-Schild", "Signpost board", "town", [.745, .17, .075], axis="x", variants=6, tris=(500, 3200))
def sign_board(m, v):
    """Arrow board of white painted sheet metal with an invented town and its arms, written on both sides. Points to the
    right; the pipe stands 5.5 cm from the left end (x = -0.345)."""
    plain(m, ground=False, reach=.05, shade=.5)
    name, far, field, sign = TOWNS[v]
    L, H = .745, .17
    white, ink = (.90, .90, .87), (.030, .030, .034)
    with m.part("sheet"):
        o = [(.012, 0), (L - .075, 0), (L - .066, .004), (L, H / 2 - .004), (L, H / 2 + .004), (L - .066, H - .004), (L - .075, H), (.012, H), (0, H - .012), (0, .012)]
        plate(m, o, -.0025, .0025, .0008, tone=lambda x, z: mix(white, (.52, .50, .44), .35 * step(.35, 0, x) * step(.0, H, z) + .25 * step(.03, 0, z)), side=.55, smooth=0)
    for back in (False, True):
        y = .0031 if back else -.0031
        s = -1 if back else 1
        with m.part(f"text{back}"):
            x0 = .135 if not back else L - .085
            write(m, name, x0, y, .088, .068, ink, back=back, bold=.012, width=.50)
            write(m, far, (.135 + .30) if not back else L - .085 - .22, y, .026, .046, ink, back=back, width=.24)
            cx = .078 if not back else .078
            for k, (c, q) in enumerate(((ink, 1.0), (field, .90))):
                sh = [(-.036, .056), (.036, .056), (.036, .005), (.026, -.026), (0, -.050), (-.026, -.026), (-.036, .005)]
                pts = [V((cx + a * q, y - s * .0002 * k, .083 + b * q)) for a, b in sh]
                if back:
                    pts = pts[::-1]
                lid(m, pts[::-1], c)
            yy = y - s * .0006
            emblem = [[(-.030, -.008), (.030, .020), (.030, .034), (-.030, .006)], [(-.006, -.040), (.006, -.040), (.006, .046), (-.006, .046)], [(-.030, .0), (.030, .0), (.030, .046), (-.030, .046)],
                      [(0, -.034), (.022, .004), (0, .042), (-.022, .004)], [(-.030, .030), (0, .004), (.030, .030), (0, .018)], [(-.030, -.012), (.030, -.012), (.030, .006), (-.030, .006)]][v]
            q = [V((cx + a, yy, .083 + b)) for a, b in emblem]
            face(m, q if not back else q[::-1], sign)
    with m.part("clamps"):                      # two bands round the pipe, screwed through the sheet
        for z in (.040, .130):
            ring = [(.055 + math.cos(a) * .0325, .034 + math.sin(a) * .0325, z) for a in (math.radians(-62 + k * 304 / 10) for k in range(11))]
            inner = [V((.055 + (x - .055) * .94, .034 + (y - .034) * .94, 0)) for x, y, _ in ring]
            for i in range(10):
                p, q = V(ring[i]), V(ring[i + 1])
                face(m, [p - UP * .009, q - UP * .009, q + UP * .009, p + UP * .009], mul(ZINC, .9), smooth=40)
                p, q = inner[i], inner[i + 1]
                face(m, [p + UP * (z + .0085), q + UP * (z + .0085), q + UP * (z - .0085), p + UP * (z - .0085)], mul(ZINC, .5), smooth=40)
            for x in (.026, .084):
                with m.at((x, -.003, z), 90, "X"):
                    turned(m, [(.006, 0), (.006, .003), (.003, .005)], 6, tone=mul(ZINC, .8), smooth=30, caps=(False, True))
    weather(m, 15 + v, .12, 6, 0, drip=.06)


# ---- bench -----------------------------------------------------------------------------------------

@model("rpBench", "Sitzbank", "Bench", "town", [1.846, .858, .695], axis="x", variants=2, tris=(900, 4200))
def bench(m, v):
    """Cast iron sides with scrolls, slats of oiled hardwood screwed on. 0 warm, 1 greyed by the weather."""
    plain(m, reach=.25)
    rng = m.rng
    wood = [(1.0, .86, .70), (.86, .84, .82)][v]
    mat = ["staves", "wood"][v]
    seat = curve([(-.285, .405), (-.255, .438), (-.15, .436), (.0, .420), (.10, .418)], 3)
    back = [(.155, .485), (.190, .600), (.225, .715), (.255, .825)]
    for side in (-1, 1):
        x = side * .76
        with m.part(f"side{side}"):
            P = lambda pts: [(x, y, z) for y, z in pts]
            flat = bar(.011, .040)
            iron = mul(CAST, 1.0)
            tube(m, P(curve([(-.262, .428), (-.235, .33), (-.262, .20), (-.300, .09), (-.290, .03), (-.335, .010)], 4)), 1, 4, tone=iron, smooth=50, sect=bar(.040, .016), up=(0, 1, 0))      # front leg
            tube(m, P(curve([(-.275, .418), (-.15, .412), (.0, .398), (.12, .402)], 3)), 1, 4, tone=iron, smooth=50, sect=bar(.040, .018), up=(0, 0, 1))                                  # under the seat
            tube(m, P(curve([(.300, .010), (.262, .03), (.235, .12), (.165, .26), (.120, .38), (.150, .50), (.205, .68), (.262, .848)], 4)), 1, 4, tone=iron, smooth=50, sect=bar(.040, .018), up=(0, 1, 0))
            tube(m, P(curve([(-.285, .095), (-.16, .17), (.0, .19), (.195, .175)], 3)), 1, 4, tone=iron, smooth=50, sect=bar(.022, .012), up=(0, 0, 1))                                    # stretcher
            arm = curve([(.190, .630), (.06, .655), (-.10, .660), (-.225, .645), (-.275, .612)], 3)
            curl = [(y, z) for y, _, z in spiral(-.243, .600, .036, .010, 165, 330, 9)]
            tube(m, P(arm[:-1] + curl), 1, 4, tone=iron, smooth=60, sect=bar(.046, .014), up=(0, 0, 1))
            tube(m, P(curve([(-.225, .640), (-.215, .56), (-.245, .49), (-.235, .43)], 3)), 1, 4, tone=iron, smooth=60, sect=bar(.030, .012), up=(0, 1, 0))
            tube(m, P([(y, z) for y, _, z in spiral(-.06, .295, .012, .085, 90, 400, 16)]), 1, 4, tone=iron, smooth=60, sect=bar(.018, .008), up=(1, 0, 0)) if 0 else None
            for cy, cz, r0, a, t in ((-.125, .290, .088, -30, 420), (.055, .290, .080, 210, -420)):                # scrolls between seat and stretcher
                tube(m, P([(y, z) for y, _, z in spiral(cy, cz, r0, .012, a, t, 15)]), 1, 4, tone=iron, smooth=60, sect=[(.008, -.0045), (.008, .0045), (-.008, .0045), (-.008, -.0045)], up=(1, 0, 0))
            for y, z in ((-.335, .006), (.300, .006)):
                block(m, (x - .030, y - .030, 0), (x + .030, y + .030, .014), .004, tone=iron)
    n = 0
    for (y, z), turn in [((-.262, .440), 24), ((-.188, .4525), 3), ((-.112, .4495), -2), ((-.036, .4415), -6), ((.040, .4365), -3)] + [((y - .018, z), 73) for y, z in back]:
        n += 1
        with m.part(f"slat{n}"), m.at((rng.uniform(-.004, .004), y, z), turn + rng.uniform(-.7, .7), "X"):
            plank(m, (1.84, .064, .028), mat, mul(wood, rng.uniform(.84, 1.12)), density=[170, 130][v], segs=6, bevel=.006, bow=-rng.uniform(0, .003), grey=[.30, .55][v])
            for sx in (-.76, .76):              # coach bolts
                turned(m, [(.0095, .0135), (.0085, .0165), (.004, .0185)], 8, tone=mul(ZINC, .55), smooth=60, centre=(sx, 0, 0), caps=(False, True))
    weather(m, 17 + v, .28, 4, .35, .22)


# ---- planter ---------------------------------------------------------------------------------------

@model("rpPlanter", "Pflanzkübel", "Planter", "town", [[1.269, .977, 1.246], [1.294, .89, 1.274], [1.272, .943, 1.268]], axis="x", variants=3, material="sheet-cut", tris=(1800, 6300))
def planter(m, v):
    """Round bowl of washed concrete, 1.1 m across, on a set-back foot, full of summer flowers. 0 red, 1 pink and white,
    2 yellow and orange."""
    plain(m, reach=.20, shade=.6)
    rng = m.rng
    with m.part("bowl"):
        prof = [(.40, 0), (.40, .035), (.44, .040), (.475, .060), (.520, .16), (.546, .30), (.552, .42), (.550, .470), (.538, .490), (.505, .498), (.478, .492), (.466, .475), (.462, .43)]

        def tone(i, j):
            r, z = prof[i]
            a = j / 28 * TAU
            c = mix((.86, .84, .80), (.66, .64, .59), rough(math.cos(a) * 3, math.sin(a) * 3, z * 5, 31 + v))
            c = mix(c, (.30, .30, .27), .6 * step(.50, .80, rough(math.cos(a) * 8, math.sin(a) * 8, z * 1.2, 33 + v)) * step(.05, .5, z))
            c = mix(c, (.34, .38, .24), .6 * step(.14, .02, z) * rough(a * 3, 0, 0, 35 + v) * 1.6)
            return mul(c, (.25 if i < 2 else .5 if i > 10 else 1) * .64)
        turned(m, prof, 28, "concrete", tone, 40)
        turned(m, [(.462, .43), (.30, .445), (.05, .45)], 28, "earth", (.3, .3, .3), 60, caps=(False, True))
    hues = [((.65, RED), (.35, CORAL)), ((.5, ROSE), (.3, PINK), (.2, (.95, .90, .84))), ((.6, (1.0, .62, .04)), (.4, (1.0, .30, .03)))][v]
    hill = [(rng.uniform(-.30, .30), rng.uniform(-.30, .30), rng.uniform(.05, .11)) for _ in range(6)]

    def height(x, y):
        r = math.hypot(x, y)
        h = .21 * math.sqrt(max(0, 1 - (r / .60) ** 2)) + sum(k * math.exp(-((x - a) ** 2 + (y - b) ** 2) / .045) for a, b, k in hill) * step(.58, .35, r)
        return .47 + h

    with m.part("core"):
        rows = [[V((math.cos(j / 20 * TAU) * r, math.sin(j / 20 * TAU) * r, height(math.cos(j / 20 * TAU) * r, math.sin(j / 20 * TAU) * r) - .125)) for j in range(20)] for r in (.50, .42, .32, .20, .08)]
        shell(m, rows, tone=(.030, .060, .018), smooth=60)
        lid(m, rows[-1], (.034, .066, .020))

    def place(rng, blossom):
        while True:
            a, r = rng.random() * TAU, .61 * math.sqrt(rng.random())
            x, y = math.cos(a) * r, math.sin(a) * r
            k = rng.uniform(.74, 1.02) if not blossom else rng.uniform(1, 1.05)
            z = .46 + (height(x, y) - .46) * k
            if r > .50:
                z = height(x, y) - rng.random() * (.16 if not blossom else .10) + .02
            if blossom and noise(x * 7, y * 7, 0, 61 + v) < .34:
                continue
            out = unit(V((x * 1.4, y * 1.4, .45)))
            return V((x, y, z)), out, (k - .74) / .28 if not blossom else 1.0
    geraniums(m, place, 42, hues, head=(.030, .042), twigs=390, twig=(.14, .23), green=.62, florets=14, apart=1.35)
    weather(m, 19 + v, .10, 5, .35, .16, only=lambda f: f.part == "bowl")


# ---- bin, bollard, hydrant, stand -----------------------------------------------------------------

@model("rpBin", "Abfallkorb", "Litter bin", "town", [.44, 1.02, .444], axis="y", variants=1, tris=(700, 2600))
def bin_(m, v):
    """Drum of flat steel bars round a liner, with a domed lid on three stays."""
    plain(m, reach=.15)
    tone = mul(CAST, 1.15)
    with m.part("liner"):
        turned(m, [(.170, .05), (.172, .72), (.168, .735), (.160, .735), (.156, .60)], 18, "~paint", mul(ZINC, .42), 40, caps=(True, False))
        turned(m, [(.156, .60), (.02, .58)], 18, "~paint", (.010, .010, .010), 40, caps=(False, True))
    with m.part("bars"):
        n = 26
        for k in range(n):
            a = k / n * TAU
            with m.at((0, 0, 0), math.degrees(a)):
                block(m, (.186, -.0145, .075), (.192, .0145, .755), .002, tone=mul(tone, m.rng.uniform(.9, 1.12)), skip="l", smooth=0)
    for z0, z1, r in ((.055, .095, .196), (.40, .425, .196), (.725, .765, .198)):
        with m.part(f"ring{z0}"):
            shell(m, [[V((math.cos(j / 26 * TAU) * q, math.sin(j / 26 * TAU) * q, z)) for j in range(26)] for q, z in ((r - .012, z0), (r - .002, z0), (r, z0 + .002), (r, z1 - .002), (r - .002, z1), (r - .030, z1))], tone=tone, smooth=40)
    with m.part("foot"):
        turned(m, [(.155, 0), (.160, .008), (.120, .020), (.060, .030), (.055, .060)], 16, tone=tone, smooth=40, caps=(True, True))
    for k in range(3):
        a = (k + .25) / 3 * TAU
        with m.part(f"stay{k}"):
            c, s = math.cos(a) * .172, math.sin(a) * .172
            tube(m, [(c, s, .74), (c, s, .90)], .008, 6, tone=tone, caps=(False, False))
    with m.part("lid"):
        turned(m, [(.190, .885), (.215, .882), (.222, .888), (.222, .900), (.212, .912), (.175, .945), (.115, .972), (.045, .986), (.030, .990), (.026, 1.0), (.016, 1.012), (.003, 1.02)], 22, tone=mul(tone, 1.1), smooth=50)
        turned(m, [(.190, .885), (.10, .90), (.01, .905)][::-1], 22, tone=mul(tone, .4), smooth=50) if 0 else lid(m, [V((math.cos(-j / 22 * TAU) * .190, math.sin(-j / 22 * TAU) * .190, .885)) for j in range(22)], mul(tone, .4))
    weather(m, 23, .35, 7, .35, .25, drip=.10)


@model("rpBollard", "Poller", "Bollard", "town", [.20, .98, .20], axis="y", variants=1, tris=(150, 900))
def bollard(m, v):
    """Old town bollard of cast iron with rings and a flattened ball."""
    plain(m, reach=.12)
    prof = [(.100, 0), (.100, .022), (.088, .034), (.072, .042), (.066, .060), (.064, .30), (.060, .62), (.058, .70), (.060, .706), (.071, .714), (.074, .726), (.071, .738), (.058, .746), (.054, .760), (.054, .800),
            (.060, .808), (.070, .816), (.070, .828), (.056, .836), (.046, .846), (.058, .860), (.070, .884), (.073, .908), (.066, .936), (.046, .960), (.020, .976), (.004, .980)]
    with m.part("post"):
        turned(m, prof, 16, tone=mul(CAST, .9), smooth=42)
    weather(m, 25, .40, 7, .50, .28, drip=.08)


@model("rpHydrant", "Hydrant", "Hydrant", "town", [.31, .98, .292], axis="y", variants=1, tris=(600, 2400))
def hydrant(m, v):
    """Pillar hydrant: black foot with a flange, red pillar, two capped outlets, white and red bands under the hood."""
    plain(m, reach=.12)
    red, pale = (.36, .022, .018), (.66, .63, .57)
    with m.part("foot"):
        turned(m, [(.098, 0), (.096, .15), (.100, .165), (.135, .170), (.137, .176), (.137, .194), (.133, .200), (.100, .203)], 18, tone=(.030, .031, .033), smooth=35)
    with m.part("pillar"):
        turned(m, [(.128, .200), (.131, .206), (.131, .222), (.126, .228), (.092, .232), (.088, .245), (.086, .60), (.088, .74), (.094, .748), (.108, .756), (.110, .775), (.104, .784), (.090, .790)], 18, tone=red, smooth=35)
        bands = [(.088, .790), (.088, .815), (.088, .815), (.088, .838), (.088, .838), (.088, .861), (.094, .866), (.097, .874), (.096, .890), (.080, .922), (.048, .944), (.022, .950), (.021, .968), (.014, .976), (.002, .98)]
        for i, (a, b) in enumerate(zip(bands, bands[1:])):
            if a != b:
                turned(m, [a, b], 18, tone=pale if i in (0, 4) else red, smooth=50)
    for k in range(8):                          # bolts of the flange
        a = (k + .5) / 8 * TAU
        with m.part(f"bolt{k}"):
            turned(m, [(.009, .220), (.009, .236), (.005, .240)], 6, tone=mul(ZINC, .7), smooth=0, centre=(math.cos(a) * .113, math.sin(a) * .113, 0), caps=(False, True))
    for k, (turn, z, r) in enumerate(((0, .655, .040), (180, .655, .040), (270, .42, .050))):
        with m.part(f"outlet{k}"), m.at((0, 0, z), turn), m.at((0, 0, 0), 90, "Y"):
            turned(m, [(r + .010, .070), (r + .010, .098), (r, .104), (r - .004, .112)], 14, tone=red, smooth=35)
            turned(m, [(r + .006, .110), (r + .010, .114), (r + .010, .140), (r + .002, .150), (r * .5, .155)], 14, tone=mul(ZINC, 1.25), smooth=35, caps=(True, True), shape=lambda a, i: 1)
            for s in (1, -1):
                block(m, (-.008, s * (r + .012) - .010, .118), (.008, s * (r + .012) + .010, .136), .003, tone=mul(ZINC, 1.2))
    weather(m, 27, .45, 8, .50, .45, drip=.28)


@model("rpBikeStand", "Anlehnbügel", "Bicycle stand", "town", [.86, .82, .10], axis="x", variants=1, tris=(80, 700))
def bike_stand(m, v):
    """Bow of galvanised pipe, 48 mm, on two plates."""
    plain(m, reach=.12)
    path = [(-.38, 0, .004)] + [(-.38 + .10 - .10 * math.cos(a), 0, .696 + .10 * math.sin(a)) for a in (math.radians(18 * k) for k in range(6))]
    path += [(-x, y, z) for x, y, z in path[::-1]]
    with m.part("bow"):
        tube(m, path, .024, 10, tone=mul(ZINC, 1.1), smooth=70)
    for s in (-1, 1):
        with m.part(f"plate{s}"):
            block(m, (s * .38 - .05, -.05, 0), (s * .38 + .05, .05, .008), .002, tone=mul(ZINC, .9))
            for a, b in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
                turned(m, [(.008, .007), (.008, .015), (.004, .018)], 6, tone=mul(ZINC, .7), smooth=0, centre=(s * .38 + a * .034, b * .034, 0), caps=(False, True))
    weather(m, 29, .28, 7, .35, .2, drip=.1)


# ---- bicycles --------------------------------------------------------------------------------------

R = .342                                        # wheel with tyre
REAR, FRONT, CRANK = V((-.46, 0, R)), V((.64, 0, R)), V((-.02, 0, .285))


def wheel(m, at, turn, seed, tone=(.018, .018, .019)):
    n = 26
    with m.part("tyre"):
        ring = [(at.x + math.cos(k / n * TAU) * (R - .019), 0, at.z + math.sin(k / n * TAU) * (R - .019)) for k in range(n)]
        tube(m, ring, .0185, 6, tone=tone, smooth=80, loop=True, up=(0, 1, 0))
        ring = [(at.x + math.cos(k / n * TAU) * (R - .046), 0, at.z + math.sin(k / n * TAU) * (R - .046)) for k in range(n)]
        tube(m, ring, 1, 4, tone=mul(ZINC, 1.35), smooth=50, loop=True, sect=[(.011, -.010), (.011, .010), (-.011, .010), (-.011, -.010)], up=(0, 1, 0))
    with m.part("spokes"):
        for k in range(20):
            a = (k + .3) / 20 * TAU
            s = 1 if k % 2 else -1
            b = a + (.9 if k % 4 < 2 else -.9) * .35
            p, q = V((at.x + math.cos(b) * .024, s * .026, at.z + math.sin(b) * .024)), V((at.x + math.cos(a) * (R - .055), s * .003, at.z + math.sin(a) * (R - .055)))
            tube(m, [p, q], .0014, 3, tone=mul(ZINC, 1.2), smooth=80, caps=(False, False))
        with m.at(at, 90, "X"):
            turned(m, [(.008, -.050), (.008, -.034), (.022, -.032), (.022, -.026), (.012, -.022), (.012, .022), (.022, .026), (.022, .032), (.008, .034), (.008, .050)], 8, tone=mul(ZINC, .9), smooth=40, caps=(True, True))


def guard(m, at, a0, a1, tone, n=12):
    """Mudguard: a curved strip over the wheel, with both sides."""
    r = R + .016
    rows = []
    for k in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * k / n)
        c, s = math.cos(a), math.sin(a)
        rows.append([V((at.x + c * q, y, at.z + s * q)) for q, y in ((r - .012, -.026), (r + .001, -.018), (r + .005, 0), (r + .001, .018), (r - .012, .026))])
    with m.part(f"guard{at.x:.1f}{a0}"):
        for a, b in zip(rows, rows[1:]):
            for j in range(4):
                q = [a[j], a[j + 1], b[j + 1], b[j]]
                n_ = (q[1] - q[0]).cross(q[2] - q[0])
                if n_.dot(q[0] - at) < 0:
                    q = q[::-1]
                face(m, q, tone, smooth=80)
                face(m, [p - unit(V((p.x - at.x, 0, p.z - at.z))) * .0018 for p in q[::-1]], mul(tone, .5), smooth=80)


def saddle(m, x, z, tone):
    rows = []
    for t, w, d, up in ((0, .020, .012, -.006), (.06, .068, .030, .006), (.20, .084, .046, .012), (.38, .070, .040, .004), (.58, .036, .030, -.002), (.80, .019, .026, .001), (.95, .014, .022, .002), (1.0, .006, .010, -.004)):
        px = x - .12 + .27 * t
        rows.append([V((px, y * w, z + up + h * d)) for y, h in ((1, -.55), (.92, -.1), (.55, .28), (0, .30), (-.55, .28), (-.92, -.1), (-1, -.55), (0, -.5))])
    with m.part("saddle"):
        shell(m, rows[::-1] if (rows[0][1] - rows[0][0]).cross(rows[1][0] - rows[0][0]).dot(V((0, 1, 0))) < 0 else rows, tone=tone, smooth=70)
        order = rows[0] if 1 else None
        lid(m, rows[0][::-1] if (rows[0][1] - rows[0][0]).cross(rows[0][2] - rows[0][0]).x > 0 else rows[0], tone)
        lid(m, rows[-1] if (rows[-1][1] - rows[-1][0]).cross(rows[-1][2] - rows[-1][0]).x > 0 else rows[-1][::-1], tone)


def bicycle(m, city, paint):
    chrome, black = mul(ZINC, 1.35), (.024, .024, .026)
    P = lambda *pts: [V(p) for p in pts]
    T = lambda path, r, tone=paint, sides=7, **k: tube(m, path, r, sides, tone=tone, smooth=70, caps=(False, False), **k)
    seat_top, seat_foot = V((-.205, 0, .76 if not city else .60)), CRANK
    head0, head1 = V((.455, 0, .665)), V((.395, 0, .835 if not city else .870))
    axis = unit(head1 - head0)
    wheel(m, REAR, 0, 1)
    with m.part("frame"):
        T(P(seat_foot - unit(seat_top - seat_foot) * .0, seat_top), .0155)
        T(P(head0 - axis * .012, head1 + axis * .010), .0195, sides=8)
        if city:                                # low step-through: two bent pipes
            T(curve([head0 + axis * .035, (.30, 0, .47), (.14, 0, .330), CRANK], 4), .0190)
            T(curve([head1 - axis * .045, (.27, 0, .64), (.10, 0, .47), (-.085, 0, .445)], 4), .0140)
        else:
            T(P(head1 - axis * .030, seat_top - V((0, 0, .030))), .0140)
            T(P(head0 + axis * .022, CRANK), .0175)
        for s in (1, -1):
            y = s * .058
            T([CRANK + V((-.02, s * .030, 0)), V((-.20, s * .050, .30)), REAR + V((.0, y, 0))], .0090, sides=6)
            T([seat_top + V((0, s * .016, -.045)), V((-.28, s * .046, .62 if not city else .52)), REAR + V((.0, y, 0))], .0075, sides=6)
        with m.at(CRANK, 90, "X"):
            turned(m, [(.021, -.036), (.021, .036)], 10, tone=black, smooth=30, caps=(True, True))
    with m.part("post"):
        top = seat_top + unit(seat_top - seat_foot) * (.15 if not city else .30)
        T([seat_top - unit(seat_top - seat_foot) * .03, top], .0125, chrome, 8)
        turned(m, [(.019, 0), (.019, .020)], 8, tone=black, centre=(seat_top.x, 0, seat_top.z - .012), caps=(True, True))
    saddle(m, top.x - .01, top.z + .030, (.030, .026, .022) if not city else (.085, .045, .022))
    with m.part("drive"):                       # chainring, cranks, pedals, chain
        side = -.046                            # the chain runs on the right of the rider, that is -Y
        with m.at(CRANK + V((0, side, 0)), 90, "X"):
            turned(m, [(.088, -.002), (.090, 0), (.088, .002)], 24, tone=mul(ZINC, .55), smooth=20, caps=(True, True), shape=lambda a, i: 1 + .02 * (round(a / TAU * 24 - .5) % 2))
        with m.at(REAR + V((0, side, 0)), 90, "X"):
            turned(m, [(.038, -.010), (.040, 0), (.032, .010)], 14, tone=mul(ZINC, .45), smooth=20, caps=(True, True))
        a = math.radians(-35)
        d = V((math.cos(a), 0, math.sin(a)))
        for s in (-1, 1):
            e = CRANK + d * (.17 * -s)
            y = s * .062
            tube(m, [CRANK + V((0, y, 0)) + d * (.012 * s), e + V((0, y + s * .010, 0))], 1, 4, tone=mul(ZINC, .9), smooth=30, sect=bar(.022, .012), up=(0, 1, 0))
            block(m, e + V((-.045, y + s * .060 - .040, -.011)), e + V((.045, y + s * .060 + .040, .011)), .004, tone=black)
        if city:                                # full chain guard
            o = []
            for k in range(7):
                b = math.radians(90 - k * 30 + 0)
                o.append((CRANK.x + math.cos(b) * .108, CRANK.z + math.sin(b) * .108))
            for k in range(6):
                b = math.radians(270 - k * 36)
                o.append((REAR.x + .02 + math.cos(b) * .060, REAR.z + math.sin(b) * .060))
            plate(m, o[::-1], side - .014, side + .012, .005, tone=black, smooth=40)
        else:
            for s, r0, r1 in ((1, .040, .090), (-1, .040, .090)):
                T([REAR + V((0, side, s * r0)), CRANK + V((0, side, s * r1))], .0038, mul(ZINC, .35), 4)
    guard(m, REAR, 35 if city else 50, 200, paint if city else black, 14)
    with m.part("rack"):                        # luggage rack and its stays
        z = .715
        for s in (1, -1):
            T([V((-.245, s * .030, z - .02)), V((-.30, s * .058, z)), V((-.66, s * .058, z)), V((-.70, s * .030, z))], .005, black, 5)
            T([V((-.56, s * .058, z)), REAR + V((0, s * .064, .01))], .0045, black, 5)
        for x in (-.34, -.46, -.58, -.70):
            T([V((x, -.056 if x > -.69 else -.03, z)), V((x, .056 if x > -.69 else .03, z))], .0042, black, 4)
        block(m, (-.716, -.036, z - .034), (-.704, .036, z + .012), .004, tone=black)          # rear light: housing, domed lens, reflector
        with m.at((-.716, 0, z - .011), -90, "Y"):
            lens = [(.0235, 0), (.0240, .004), (.0215, .010), (.0130, .0145), (.0035, .0160)]
            turned(m, lens, 14, tone=lambda i, j: mul((.55, .012, .010), (.55, .75, 1.0, 1.25, 1.5)[i] * (1.15 if j % 2 else .85)), smooth=70, caps=(False, True), shape=lambda a, i: 1 + .30 * abs(math.sin(a)) ** 4)
        block(m, (-.719, -.011, z + .016), (-.712, .011, z + .026), .002, tone=(.62, .05, .03))
    with m.part("prop"):                        # side stand, folded out to the left (+Y)
        T([V((-.30, .050, .285)), V((-.325, .175, .012))], .008, mul(ZINC, .7), 6)
    steer = math.radians(13 if city else -9)
    rot = Matrix.Rotation(steer, 3, axis)
    with m.at(head0 - rot @ head0, rot):
        wheel(m, FRONT, 0, 2)
        with m.part("fork"):
            crown = head0 - axis * .018
            for s in (1, -1):
                T([crown + V((0, s * .030, 0)), crown + V((.030, s * .046, -.055)), crown + V((.090, s * .050, -.20)), FRONT + V((0, s * .050, 0))], .0100, paint, 6)
            T([crown + V((0, -.034, 0)), crown + V((0, .034, 0))], .014, paint, 6)
        guard(m, FRONT, 35, 155, paint if city else black, 10)
        with m.part("bar"):
            st = head1 + axis * (.085 if city else .045)
            T([head1, st], .0125, chrome, 8)
            fw = V((.055 if not city else .035, 0, .012))
            T([st - axis * .01, st + fw], .0125, chrome, 7)
            if city:
                half = [(0, 0), (.06, .02), (.16, .055), (.24, .035), (.275, -.04), (.285, -.13)]
                line = lambda s: [st + fw + V((x_, s * y_, .045 * step(.0, .16, y_))) for y_, x_ in half]
            else:
                half = [(0, 0), (.10, .004), (.20, -.012), (.30, -.045)]
                line = lambda s: [st + fw + V((x_, s * y_, .012 * step(.0, .16, y_))) for y_, x_ in half]
            l, r_ = line(1), line(-1)
            path = [V(p) for p in curve([tuple(p) for p in l[::-1]] + [tuple(p) for p in r_[1:]], 2)]
            T(path, .0112, chrome, 7)
            for q in (path, path[::-1]):        # grips, brake levers
                e, f = q[0], q[2]
                g = unit(f - e)
                tube(m, [e - g * .006, e + g * .004, e + (f - e) * .9, f + g * .004], [.014, .0168, .0160, .0145], 8, tone=(.030, .028, .026), smooth=50)
                T([f + g * .030, f + g * .03 + V((.050, 0, -.018)), e + g * .035 + V((.060, 0, -.028))], .0045, mul(ZINC, .8), 4)
            cable = curve([path[3] + V((.02, 0, -.01)), st + V((.15, .03, -.02)), head0 + V((.10, .02, .02)), head0 + V((.03, .03, -.05))], 4)
            T(cable, .0028, black, 3)
            # bell
            ball(m, path[len(path) // 2 + 2] + V((0, 0, .012)), .020, chrome, sides=8, rows=3, half=True)
        with m.part("lamp"):
            c = head0 + axis * .03 + V((.095, 0, .0))
            T([head0 + axis * .03, c], .006, black, 5)
            with m.at(c, 90, "Y"):
                turned(m, [(.008, -.040), (.028, -.022), (.036, .004), (.037, .018)], 10, tone=black, smooth=50, caps=(True, False))
                turned(m, [(.037, .018), (.034, .022), (.012, .026)], 10, tone=(.78, .78, .74), smooth=50, caps=(False, True))
        if city:                                # wicker basket on the handlebar
            with m.part("basket"):
                b0 = head1 + V((.20, 0, -.085))
                ring = lambda w, d, z_: [b0 + V((x * d, y * w, z_)) for x, y in [(math.copysign(abs(math.cos(a)) ** .55, math.cos(a)), math.copysign(abs(math.sin(a)) ** .55, math.sin(a))) for a in ((k + .5) / 16 * TAU for k in range(16))]]
                size = lambda t: (.135 + .037 * t, .100 + .032 * t, .235 * t)
                band = [ring(size(i / 6)[0] + .0022 * (i % 2), size(i / 6)[1] + .0022 * (i % 2), size(i / 6)[2]) for i in range(7)]
                weave(m, band, (.90, .78, .60), inner=.007)
                lid(m, [V((b0.x + (p.x - b0.x) * .95, p.y * .95, b0.z + .005)) for p in band[0]], (.40, .32, .22), "wicker")
                lid(m, band[0][::-1], (.5, .45, .4), "wicker")
                for z, w in ((.236, .0095), (.222, .0060), (.004, .0070)):     # plaited border above, below a ring
                    q = ring(size(z / .235)[0] + .002, size(z / .235)[1] + .002, z)
                    tube(m, q, w, 5, "wicker", lambda i, j: (1.0, .86, .66) if (i + j) % 2 else (.52, .42, .30), 50, loop=True, density=240)
                for k in range(0, 16, 2):       # stakes
                    a_, b_ = band[0][k], band[6][k]
                    d = unit(V((a_.x - b0.x, a_.y, 0)))
                    tube(m, [a_ + d * .002, a_.lerp(b_, .5) + d * .004, b_ + d * .002], .0032, 3, tone=(.20, .125, .058), smooth=60, caps=(False, False))


@model("rpBikeCity", "Fahrrad, Damenrad", "Bicycle, step-through", "town", [1.793, 1.026, .598], axis="x", variants=2, collider="none", tris=(2000, 5200))
def bike_city(m, v):
    """City bicycle on its side stand: step-through frame, guards, chain case, basket. 0 dark green, 1 cream."""
    plain(m, reach=.12, shade=.6)
    with m.at((0, 0, 0), 4, "X"):
        bicycle(m, True, [(.035, .085, .060), (.52, .47, .36)][v])
    weather(m, 41 + v, .25, 8, .30, .35)


@model("rpBikeTour", "Fahrrad, Herrenrad", "Bicycle, diamond frame", "town", [1.799, .951, .609], axis="x", variants=2, collider="none", tris=(1800, 5000))
def bike_tour(m, v):
    """Touring bicycle on its side stand: diamond frame, straight handlebar. 0 blue-black, 1 dark red."""
    plain(m, reach=.12, shade=.6)
    with m.at((0, 0, 0), 4, "X"):
        bicycle(m, False, [(.040, .060, .095), (.22, .020, .018)][v])
    weather(m, 45 + v, .25, 8, .35, .35)


# ---- tree grate -----------------------------------------------------------------------------------

@model("rpTreeGrate", "Baumscheibe", "Tree grate", "town", [1.98, .035, 1.98], axis="x", variants=1, tris=(900, 3400))
def tree_grate(m, v):
    """Cast grate in two halves with rays and two rings; dark earth shows through."""
    plain(m, reach=.06, shade=.7)
    iron, n = (.060, .050, .042), 40
    circle = lambda r, z, k=n: [V((math.cos(j / k * TAU) * r, math.sin(j / k * TAU) * r, z)) for j in range(k)]
    with m.part("earth"):
        shell(m, [circle(.79, .004), circle(.50, .005), circle(.24, .008), circle(.05, .012)], "earth", (.55, .52, .48), 60)
        lid(m, circle(.05, .012), (.5, .47, .44), "earth")
    for r0, r1 in ((.262, .300), (.505, .535), (.745, .800)):
        with m.part(f"ring{r0}"):
            shell(m, [circle(r1, 0), circle(r1, .032), circle(r1 - .003, .035), circle(r0 + .003, .035), circle(r0, .032), circle(r0, .002)], tone=iron, smooth=30)
    with m.part("rays"):
        for k in range(36):
            a = k / 36 * TAU
            for r0, r1, w in ((.298, .507, .0085), (.533, .747, .013)):
                if abs(((k * 10) % 180) - 90) < 1:
                    w = .024
                d, t = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
                w2 = w * (1.25 if r0 > .4 else 1.35)
                q = [d * r0 - t * w, d * r1 - t * w2, d * r1 + t * w2, d * r0 + t * w]
                hi = [p + UP * .033 for p in q]
                lo = [p + UP * .004 for p in q]
                face(m, hi, iron)
                face(m, [lo[0], lo[1], hi[1], hi[0]], mul(iron, .6))
                face(m, [lo[2], lo[3], hi[3], hi[2]], mul(iron, .6))
    with m.part("split"):
        for s in (-1, 1):
            face(m, [(-.0025, s * .27 - .03 * (s < 0) * 0, .0354), (.0025, s * .27, .0354), (.0025, s * .795, .0354), (-.0025, s * .795, .0354)][:: s], (.006, .006, .006))
    edging(m, [(math.cos(j / 16 * TAU) * .905, math.sin(j / 16 * TAU) * .905) for j in range(16)], True, m.rng, wide=.15, long=(.16, .22), top=.026)
    weather(m, 47, .6, 6, 0, only=lambda f: f.part.startswith("ring") or f.part == "rays")


# ---- ground --------------------------------------------------------------------------------------

@model("rpSettRow", "Reihe großer Pflastersteine", "Row of larger setts", "town", [1.0, .035, .17], axis="x", variants=3, tris=(40, 160))
def sett_row(m, v):
    """One metre of a row of larger granite stones: edge of a paving, three side by side make a gutter."""
    plain(m, reach=.10, shade=.5)
    edging(m, [(-.5, 0), (.5, 0)], False, m.rng, wide=.158, long=(.17, .24), top=.031, foot=0)
    high = max(p.z for f in m.faces for p in f.points)
    for f in m.faces:
        f.points = [V((p.x, p.y, p.z * .035 / high)) for p in f.points]


@model("rpLitter", "Herabgefallene Blätter", "Fallen leaves", "town", [[1.30, .022, 1.20], [1.30, .022, 1.20]], axis="x", variants=2, material="sheet-cut", tris=(60, 700))
def litter(m, v):
    """Fallen leaves of the lime tree, loosely spread over a square metre: single leaves and two or three in a heap."""
    plain(m, ground=False, reach=.05, shade=.3)
    rng = m.rng
    from toolkit.layout import CELLS, HEIGHT as H_, LEAVES_TOP, WIDTH as W_
    # single leaves on the picture of the twig `oak` 0, as shares of the cell: middle, half size
    single = [(.415, .145, .070, .075), (.235, .245, .075, .095), (.865, .195, .070, .090), (.445, .300, .065, .070), (.335, .435, .085, .085), (.840, .695, .075, .065), (.155, .605, .088, .065), (.260, .775, .085, .055)]
    spots = [V((rng.gauss(0, .24), rng.gauss(0, .22), 0)) for _ in range(6)]
    with m.part("leaves"):
        for i in range(46):
            c = rng.choice(spots) + V((rng.gauss(0, .10), rng.gauss(0, .10), 0)) if rng.random() < .6 else V((rng.uniform(-.62, .62), rng.uniform(-.57, .57), 0))
            if i < 4:
                c = V(((-.60, .60, .1, -.2)[i], (.1, -.2, .55, -.55)[i], 0))
            c = V((max(-.60, min(.60, c.x)), max(-.55, min(.55, c.y)), 0))
            cx, cy, hx, hy = rng.choice(single)
            a, s = rng.random() * TAU, rng.uniform(.030, .042)
            e, g = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
            lift = [rng.uniform(.002, .018) for _ in range(4)] if i > 3 else [.022, .004, .0005, .010]
            x0, y0, n = CELLS["oak"][0]
            hue = rng.choice(((1.0, .78, .22), (.95, .60, .18), (.72, .46, .20), (.85, .95, .30), (.50, .34, .18)))
            P = [c + e * x * s + g * y * s * hy / hx + UP * lift[q] for q, (x, y) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1)))]
            uv = [((x0 + (cx + x * hx) * n) / W_, 1 - (LEAVES_TOP + y0 + (cy - y * hy) * n) / H_) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            t = mul(mul(hue, (1.0, 1.0, 1.0)), rng.uniform(.55, 1.0))
            m.face([P[0], P[1], P[2]], uv[:3], t, 0, [UP] * 3)
            m.face([P[0], P[2], P[3]], [uv[0], uv[2], uv[3]], mul(t, .85), 0, [UP] * 3)

# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""The carved figures of the fountain as fields of distances: the lion, and the mask with the open mouth.
Only numbers here; real_platz.py makes the surface. Front is -Y, +X is the left paw of the lion."""

import math

import numpy as np


def unit_(v):
    v = np.array(v, float)
    return v / max(1e-9, np.linalg.norm(v))


NECK = np.array((0, -.055, .735))               # here the head turns
HEAD = np.array((0, -.125, .805))               # middle of the head before it is tilted
TILT = math.radians(13)                         # it looks down at the people


def nod(p):
    """A place of the upright head, tilted forwards."""
    c, s = math.cos(TILT), math.sin(TILT)
    q = np.array(p, float) - NECK
    return NECK + np.array((q[0], q[1] * c + q[2] * -s, q[1] * s + q[2] * c))


def head_turn(extra=0.0, yaw=0.0):
    """Axes of an ellipsoid of the head, as columns."""
    a = TILT + extra
    c, s = math.cos(a), math.sin(a)
    R = np.array(((1, 0, 0), (0, c, -s), (0, s, c)))
    k, l = math.cos(yaw), math.sin(yaw)
    return R @ np.array(((k, -l, 0), (l, k, 0), (0, 0, 1)))


def lion_clay(Clay, h=.0062):
    c = Clay((-.29, -.39, -.02), (.29, .36, 1.02), h)
    rng = np.random.RandomState(5)
    # ---- body, sitting upright
    c.limb([(0, .14, .20), (0, .075, .38), (0, .0, .55), (0, -.035, .69)], [.160, .145, .140, .12], .05)
    c.ball((0, -.080, .50), (.118, .100, .170), .05)                                     # chest
    c.ball((.125, .075, .180), (.088, .170, .155), .030, mirror=True)                    # haunches
    c.ball((.155, .01, .215), (.060, .115, .095), .03, mirror=True)
    c.limb([(.165, .12, .07), (.178, -.03, .045), (.178, -.17, .045)], [.060, .045, .050], .022, mirror=True)
    for x in (-.036, -.012, .012, .036):                                                 # toes and claws
        c.limb([(.178 + x, -.165, .055), (.178 + x * 1.12, -.225 + abs(x) * .6, .036)], [.0235, .0215], .005, mirror=True)
        c.limb([(.178 + x * 1.15, -.240 + abs(x) * .6, .036), (.178 + x * 1.15, -.258 + abs(x) * .6, .022)], [.008, .004], .003, mirror=True)
    c.ball((.122, -.050, .52), (.072, .088, .125), .035, mirror=True)                    # shoulders
    # the right leg (-X) stands, the left one holds the shield
    c.limb([(-.122, -.08, .50), (-.118, -.15, .34), (-.104, -.17, .20), (-.094, -.205, .07)], [.066, .056, .043, .042], .03)
    c.limb([(-.120, -.10, .36), (-.114, -.150, .30)], [.058, .050], .02)
    c.ball((-.101, -.190, .195), (.040, .038, .045), .015)
    c.limb([(.122, -.08, .50), (.145, -.14, .405), (.118, -.215, .392), (.085, -.262, .395)], [.066, .056, .046, .043], .025)
    for x in (-.033, -.011, .011, .033):
        c.limb([(-.094 + x, -.205, .058), (-.094 + x * 1.15, -.258 + abs(x) * .6, .036)], [.0235, .0210], .005)
        c.limb([(-.094 + x * 1.18, -.272 + abs(x) * .6, .036), (-.094 + x * 1.18, -.290 + abs(x) * .6, .022)], [.008, .004], .003)
        c.limb([(.080 + x, -.268, .412), (.080 + x * 1.1, -.315, .388), (.080 + x * 1.15, -.322, .350)], [.0205, .0195, .0130], .004)
        c.limb([(.080 + x * 1.15, -.324, .345), (.080 + x * 1.15, -.328, .322)], [.007, .003], .003)
    for i in range(4):                                                                   # ribs
        c.limb([(.155, .045 + .022 * i, .46 - .036 * i), (.138, .120 + .012 * i, .400 - .034 * i)], [.007, .005], .010, cut=True, mirror=True)
    c.limb([(.196, -.055, .235), (.218, .05, .318), (.190, .165, .300)], [.007, .009, .006], .012, cut=True, mirror=True)
    # tail: round the haunch, its tuft lies on it
    c.limb([(0, .285, .07), (.10, .300, .050), (.205, .215, .055), (.238, .10, .085), (.230, .01, .135), (.208, -.01, .195)], [.026, .024, .021, .020, .020, .020], .010)
    for s in (-1, 0, 1):
        c.limb([(.208, -.01, .190), (.204 + .004 * s, .004 + .026 * s, .245), (.190, .020 + .044 * s, .300)], [.018, .024, .006], .005)

    # ---- mane: first the mass, then locks in three sizes that flow away from the face
    c.ball((0, -.030, .760), (.145, .120, .165), .03)
    c.ball((0, -.030, .630), (.150, .135, .150), .04)

    def lock(p, flow, out, length, thick, curl, k=.004, strands=True):
        """One lock: a long drop with a swing, divided by one or two grooves. Its root sinks into the mass."""
        p, flow, out = np.array(p, float), unit_(flow), unit_(out)
        across = unit_(np.cross(flow, out))
        path, r = [], []
        for i in range(10):
            t = i / 9
            path.append(p + flow * length * t + out * thick * (.80 * math.sin(math.pi * min(1, t * 1.05)) - .35 + .45 * t) + across * curl * length * .40 * t * t * (1.4 - .4 * t))
            r.append(thick * (.45 + .55 * min(1, t / .28)) * (1 if t < .45 else 1 - .86 * ((t - .45) / .55) ** 1.4))
        if not strands:
            c.limb([tuple(q) for q in path], r, k)
            return
        for side, size, late in ((-.46, .66, 0), (.42, .70, .10)):                       # two strands lie side by side: a clean crease between them
            c.limb([tuple(q + across * s * side * (1 - .5 * i / 9) + flow * length * late * i / 9 + out * s * (.10 if side > 0 else 0)) for i, (q, s) in enumerate(zip(path, r))], [s * size for s in r], .0025)
    # large ones behind and at the sides of the neck, medium ones above them, small ones round the face
    for row, (n, radius, high, back, length, thick, drop) in enumerate(((15, .145, .150, .035, .150, .0300, 1.0), (16, .136, .146, -.030, .120, .0235, .85), (18, .112, .120, -.082, .082, .0165, .6))):
        for i in range(n):
            a = math.radians(-78) + (TAU_ - math.radians(24)) * (i + .5 * (row % 2)) / n + rng.uniform(-.05, .05)
            x, z = math.cos(a), math.sin(a)
            p = nod((HEAD[0] + x * radius, back, HEAD[2] - .01 + z * high))
            flow = (x * (.85 if z > 0 else .55), .62 if z > 0 else .30, z * .50 - drop * (.55 + .35 * abs(x)))
            if z > .75:                         # on top they lie backwards
                flow = (x * .9, .95, -.12)
            lock(p, flow, (x, -.35, z * .9), length * rng.uniform(.88, 1.15), thick * rng.uniform(.92, 1.08), 1 if (i + row) % 2 else -1, strands=row < 2)
    c.ball((0, -.075, .585), (.118, .098, .145), .03)
    for row in range(5):                                                                 # on the chest, like tiles from below upwards
        r = 4 - row
        n = (8, 7, 6, 5, 3)[r]
        for i in range(n):
            x = (i - (n - 1) / 2) * .037
            z = .695 - r * .052 + rng.uniform(-.006, .006)
            y = -.168 + 3.2 * x * x + .0045 * r * r - .004 * (r == 0)
            lock((x, y, z), (x * 1.6, .04 + .05 * (r > 2), -1), (x * 4, -1, .1), .120 * rng.uniform(.9, 1.15), .0215, 1 if x + .001 * (r % 2) > 0 else -1, strands=False, k=.0025)
    for row in range(4):                                                                 # and down the back
        r = 3 - row
        n = 7 - r % 2
        for i in range(n):
            a = math.radians(-72 + 144 * i / (n - 1)) + rng.uniform(-.05, .05)
            z = .800 - r * .078
            p = (math.sin(a) * .152, -.030 + math.cos(a) * (.142 + .010 * r), z)
            lock(p, (math.sin(a) * .1, .10, -1), (math.sin(a), math.cos(a), .1), .140 * rng.uniform(.9, 1.1), .0290, 1 if (i + r) % 2 else -1)

    for x, curl in ((-.022, -1), (.022, 1), (0, 1)):                                     # the lock over the forehead
        lock(nod((HEAD[0] + x, -.135 - .012 * (x == 0), HEAD[2] + .088)), (x * 14, .55, .55), (x * 5, -.8, .6), .085, .0185, curl)

    # ---- head: F(across, forwards, up) from the middle of the head
    F = lambda x, f, z: tuple(nod((HEAD[0] + x, HEAD[1] - f, HEAD[2] + z)))
    R = head_turn()
    ball = lambda p, r, k=.01, **more: c.ball(F(*p), r, k, turn=more.pop("turn", R), **more)
    limb = lambda pts, r, k=.006, **more: c.limb([F(*p) for p in pts], r, k, **more)
    ball((0, 0, 0), (.096, .104, .100), .012)                                            # skull
    ball((.040, .052, .062), (.046, .042, .040), .018, mirror=True)                      # two bumps of the forehead
    limb([(0, .100, .095), (0, .108, .060)], [.006, .008], .012, cut=True)
    ball((.066, .060, -.012), (.036, .050, .036), .016, mirror=True)                     # cheek bones
    limb([(.0135, .078, .052), (.0150, .125, .034), (.0165, .168, .016)], [.0255, .0230, .0205], .012, mirror=True)     # broad bridge of the nose
    ball((.0345, .142, -.022), (.0420, .0500, .0320), .010, mirror=True)                 # the two cushions of the upper lip
    limb([(.050, .120, -.030), (.066, .085, -.046), (.070, .055, -.066)], [.026, .021, .014], .010, mirror=True)        # lips run down to the corners
    limb([(0, .040, -.080), (0, .100, -.090), (0, .142, -.083)], [.046, .040, .027], .012)     # lower jaw
    limb([(.060, .078, -.070), (.046, .130, -.060), (0, .172, -.052), (-.046, .130, -.060), (-.060, .078, -.070)], [.0085, .0125, .0140, .0125, .0085], .004, cut=True)      # the open mouth
    ball((0, .130, -.062), (.034, .050, .012), .004, cut=True)
    limb([(.0235, .164, -.040), (.0240, .164, -.066)], [.0065, .0025], .002, mirror=True)      # fangs
    limb([(.0190, .150, -.078), (.0200, .152, -.058)], [.0060, .0020], .002, mirror=True)
    limb([(0, .200, -.008), (0, .192, -.040)], [.0045, .0040], .004, cut=True)           # groove under the nose
    limb([(-.030, .172, .034), (0, .186, .031), (.030, .172, .034)], [.0032, .0036, .0032], .006, cut=True)     # upper edge of the nose
    limb([(.0130, .182, .010), (.0235, .174, .010)], [.0175, .0140], .006, mirror=True)  # wings of the nose
    ball((.0165, .197, .004), (.0078, .010, .0058), .003, cut=True, mirror=True)         # nostrils
    for z, f in ((-.012, .158), (-.024, .160), (-.036, .152)):                           # rows of whiskers
        limb([(.040, f + .018, z), (.066, f - .018, z - .004)], [.0026, .0020], .002, cut=True, mirror=True)
    ball((.0480, .1160, .0300), (.0265, .0250, .0190), .004, cut=True, mirror=True)      # eye sockets
    ball((.0470, .0830, .0290), (.0215, .0215, .0190), .002, mirror=True)                # eyeballs
    limb([(.0245, .1040, .0270), (.0350, .1090, .0405), (.0530, .1040, .0425), (.0700, .0860, .0290)], [.0052, .0062, .0062, .0048], .002, mirror=True)      # upper lids
    limb([(.0260, .1030, .0220), (.0420, .1040, .0115), (.0590, .0960, .0130), (.0700, .0850, .0230)], [.0046, .0056, .0054, .0044], .002, mirror=True)      # lower lids
    ball((.0455, .1060, .0275), (.0070, .0085, .0076), .001, cut=True, mirror=True)      # pupils, drilled
    limb([(.0150, .1230, .0530), (.0330, .1230, .0660), (.0560, .1080, .0770), (.0820, .0720, .0640)], [.0125, .0150, .0150, .0100], .005, mirror=True)      # brows, drawn together
    limb([(.0060, .1260, .0780), (.0055, .1300, .0560)], [.0040, .0040], .006, cut=True, mirror=True)      # frown
    for s in (1, -1):                                                                    # ears between the locks
        c.ball(F(.102 * s, -.002, .092), (.029, .018, .034), .006, turn=head_turn(0, -.5 * s))
        c.ball(F(.105 * s, .017, .089), (.017, .013, .021), .005, turn=head_turn(0, -.5 * s), cut=True)
        for q in (-.007, .006):
            limb([((.101 + q) * s, .010, .070), ((.104 + q) * s, .014, .088), ((.106 + q * 1.3) * s, .012, .106)], [.0045, .0055, .002], .003)
        for i in range(3):                                                               # tufts at the cheeks
            limb([(.078 * s, .050 - .012 * i, -.020 - .018 * i), (.100 * s, .040 - .014 * i, -.050 - .018 * i), (.104 * s, .028 - .012 * i, -.088 - .016 * i)], [.016, .0155, .004], .004)
    for x, l, t in ((0, .088, .0185), (.022, .074, .0160), (-.022, .074, .0160), (.042, .060, .0140), (-.042, .060, .0140)):      # beard
        limb([(x, .118 - abs(x) * .6, -.095), (x * 1.15, .112 - abs(x) * .6, -.100 - l * .5), (x * .9 + .006 * (1 if x >= 0 else -1), .088 - abs(x) * .6, -.100 - l)], [t * .8, t, t * .2], .004)
    return c


TAU_ = 2 * math.pi


def mask_clay(Clay, h=.0055):
    """A bearded face with a round open mouth that holds the pipe. x across, -y towards us, z up; the ground is y = 0.
    The mouth is at z = .150, its hole .030 wide."""
    c = Clay((-.19, -.13, -.02), (.19, .05, .44), h)
    c.box((0, .03, .21), (.5, .030, .5), .001, .0)
    c.ball((0, .006, .220), (.098, .070, .128), .012)                                    # face
    c.ball((0, .000, .290), (.082, .062, .052), .015)                                    # forehead
    c.ball((.050, -.050, .192), (.032, .028, .027), .010, mirror=True)                   # cheeks, blown up
    c.limb([(0, -.058, .276), (0, -.078, .240), (0, -.100, .207)], [.013, .0155, .0200], .008)      # nose
    c.ball((.0185, -.082, .202), (.0125, .0150, .0110), .004, mirror=True)
    c.ball((.0095, -.102, .190), (.0055, .0090, .0050), .002, cut=True, mirror=True)
    c.ball((.0400, -.074, .245), (.0250, .0200, .0140), .003, cut=True, mirror=True)     # eyes
    c.ball((.0400, -.046, .244), (.0170, .0150, .0140), .002, mirror=True)
    c.limb([(.0200, -.058, .246), (.0400, -.066, .2570), (.0620, -.050, .244)], [.0040, .0052, .0040], .002, mirror=True)
    c.limb([(.0200, -.058, .240), (.0400, -.065, .2310), (.0620, -.050, .240)], [.0036, .0046, .0036], .002, mirror=True)
    c.ball((.0390, -.0640, .2440), (.0050, .0060, .0052), .001, cut=True, mirror=True)
    c.limb([(.0100, -.070, .262), (.0380, -.076, .278), (.0780, -.048, .262)], [.0110, .0140, .0080], .005, mirror=True)      # brows
    for z in (.300, .315):
        c.limb([(-.045, -.055, z - .004), (0, -.062, z), (.045, -.055, z - .004)], [.0035, .0042, .0035], .005, cut=True)
    # mouth: a ring of lips, wide open
    ring = [(math.cos(a) * .0385, -.066 - .004 * abs(math.sin(a)), .150 + math.sin(a) * .0310) for a in np.linspace(0, TAU_, 17)]
    c.limb(ring, [.0115] * 17, .006)
    c.ball((0, -.070, .150), (.0290, .0700, .0225), .003, cut=True)
    flat = ((0, 1, 0), 1.9)
    for layer in (1, 0):                                                                 # a crown of broad leaves, one row behind the other
        for i in range(-5 - layer, 6):
            a = math.radians(90 - 23.5 * (i + .5 * layer))
            far, lift = (.070, -.016) if layer else (.052, -.034)
            d, e = np.array((math.cos(a), 0, math.sin(a))), np.array((-math.sin(a), 0, math.cos(a)))
            p = np.array((0, lift, .238)) + d * np.array((.080, 0, .092))
            bow = (.004 if i % 2 else -.004)
            leaf = [p, p + d * far * .45 + e * bow + (0, -.012, 0), p + d * far * .80 + e * bow * 2 + (0, -.010, 0), p + d * far * 1.06 + e * bow * 2 + (0, .004, 0)]
            c.limb([tuple(q) for q in leaf], [.0190, .0245, .0165, .0040], .002, flat=flat)
            c.limb([tuple(q + np.array((0, -s / 1.9, 0))) for q, s in zip(leaf[:3], (.019, .0245, .0165))], [.0026, .0030, .0022], .003, cut=True)
    c.ball((0, .002, .085), (.080, .050, .075), .012)                                    # mass of the beard
    for s in (1, -1):
        for i in range(5):                                                               # its strands, each with a swing, all run to one point
            x = (.0095 + .0195 * i)
            wave = .007 * (1 if i % 2 else -1)
            path = [(x * s, -.052 + .0075 * i, .122 + .014 * i), ((x * 1.14 + wave) * s, -.064 + .0095 * i, .092 + .013 * i), ((x * 1.10 - wave) * s, -.056 + .0090 * i, .058 + .013 * i), ((x * .80 + wave * .6) * s, -.034 + .005 * i, .020 + .014 * i), ((x * .60) * s, -.018, .000 + .013 * i)]
            c.limb(path, [.0100, .0130, .0125, .0085, .0030], .0025)
        c.limb([(.010 * s, -.086, .186), (.034 * s, -.082, .184), (.062 * s, -.066, .168), (.086 * s, -.046, .156), (.104 * s, -.034, .166), (.104 * s, -.030, .180)], [.0085, .0110, .0120, .0100, .0070, .0040], .003)      # moustache, its ends turned up
        c.limb([(.022 * s, -.084, .176), (.048 * s, -.074, .158), (.070 * s, -.056, .138), (.086 * s, -.040, .128)], [.0070, .0095, .0080, .0030], .0025)
    return c

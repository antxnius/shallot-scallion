# SPDX-License-Identifier: LicenseRef-MITNC-1.1
# Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

"""Paints the texture sheet pixel by pixel. Needs numpy only, same picture on every run.

How the paint works: every strip starts as a field of brightness (0 dark, 1 light), built from big
patches first, then single strokes (grain, cracks, stalks) laid on top one after another. At the end
the brightness is cut into a few steps and each step gets one colour of a small palette. No fine
noise over everything: calm places next to busy ones are what makes it look like a material.
"""

import math
import struct
import zlib

import numpy as np

from .layout import CELL, CELLS, GUTTER, HEIGHT, LEAVES_TOP, STRIPS, WIDTH

W = WIDTH


# ---- helpers -----------------------------------------------------------------------------------

def hexes(text):
    return np.array([[int(c[i:i + 2], 16) for i in (0, 2, 4)] for c in text.split()], np.float32) / 255


def noise(h, nx, cell_y, seed, w=W):
    """Soft noise, about -1 to 1. Repeats left to right; nx waves across, one wave per cell_y rows."""
    ny = max(1, int(math.ceil(h / cell_y))) + 1
    a = np.random.default_rng(seed).random((ny + 1, nx)) * 2 * np.pi
    gx, gy = np.cos(a), np.sin(a)
    y, x = np.mgrid[0:h, 0:w]
    px, py = (x + .5) / w * nx, (y + .5) / cell_y
    i, j = px.astype(int), py.astype(int)
    u, v = px - i, py - j
    s, t = u * u * (3 - 2 * u), v * v * (3 - 2 * v)

    def dot(di, dj):
        return gx[j + dj, (i + di) % nx] * (u - di) + gy[j + dj, (i + di) % nx] * (v - dj)

    top = dot(0, 0) * (1 - s) + dot(1, 0) * s
    low = dot(0, 1) * (1 - s) + dot(1, 1) * s
    return ((top * (1 - t) + low * t) * 1.55).astype(np.float32)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def steps(palette, n=11):
    """A palette with n colours in between, still few enough to see the steps."""
    at = np.linspace(0, len(palette) - 1, n)
    return np.stack([np.interp(at, range(len(palette)), palette[:, k]) for k in range(3)], -1).astype(np.float32)


def paint(value, palette):
    """Brightness to colour: one flat colour per step."""
    palette = steps(palette)
    n = len(palette)
    return palette[np.clip((value * n).astype(int), 0, n - 1)]


def dabs(h, seed, run, rows=1):
    """Short level dabs of paint: random brightness held for about `run` pixels, -1 to 1.
    Breaks up the borders between two steps so that they do not look like lines on a map."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, W), np.float32)
    for y in range(0, h, rows):
        ends = rng.random(W) < 1 / run
        val = rng.triangular(-1, 0, 1, W)
        out[y:y + rows] = val[np.cumsum(ends)]
    return out


def two(value, a, b, mask):
    return np.where(mask[..., None], paint(value, a), paint(value, b))


def stroke(v, rng, x, y, length, amount, slope=0.0, wave=None, thick=1):
    """One line of grain: starts and ends soft, follows `wave` up and down."""
    h = v.shape[0]
    xs = np.arange(length)
    fade = np.minimum(1, np.minimum(xs + 1, length - xs) / max(1.0, length * .18))
    col = (x + xs) % W
    row = y + xs * slope
    if wave is not None:
        row = row + wave[col]
    row = np.floor(row + .5).astype(int)
    for k in range(thick):
        ok = (row + k >= 0) & (row + k < h)
        v[row[ok] + k, col[ok]] += amount * fade[ok]


# ---- wood --------------------------------------------------------------------------------------

def wood_value(h, seed, knots=5, splits=9, busy=1.0, hewn=0.0):
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:W].astype(np.float32)
    # the year rings meander slowly along the timber
    bend = noise(h, 5, h, seed + 1) * 3.0 + noise(h, 13, h / 2, seed + 2) * 1.2
    knot = np.zeros((h, W), np.float32)
    spots = []
    for i in range(knots):
        kx = (i + rng.uniform(.15, .85)) / knots * W
        ky = rng.uniform(5, h - 5)
        r = rng.uniform(1.7, 3.2)
        spots.append((kx, ky, r))
        dx = (x - kx + W / 2) % W - W / 2
        dy = y - ky
        # grain steps aside around a knot
        bend += np.sign(dy) * -r * 1.7 * np.exp(-(dx / (r * 5)) ** 2) * np.exp(-np.abs(dy) / (r * 2.4))
        d = np.hypot(dx / (r * 1.5), dy / r)
        knot = np.maximum(knot, smooth(1.25, .45, d)) - np.where((d > 1.0) & (d < 1.65), .28, 0) * (dy > 0)
    # one tone per ring, neighbours alike
    ring = rng.normal(0, 1, h + 40)
    ring = np.convolve(ring, [.25, .5, .25], "same")
    row = np.clip(np.round(y + bend + 20), 0, h + 39).astype(int)
    v = .56 + ring[row] * .10
    v += noise(h, 7, 30, seed + 3) * .13                       # broad light and dark places
    where = noise(h, 9, 26, seed + 4)                          # where the grain is lively
    wave = [-bend[min(h - 1, int(q)), :] for q in np.linspace(0, h - 1, 12)]
    for _ in range(int(h * 9 * busy)):
        px, py = int(rng.integers(W)), rng.uniform(0, h)
        if where[int(py), px] < rng.uniform(-.5, .7):
            continue
        dark = rng.random() < .62
        amount = -rng.uniform(.08, .24) if dark else rng.uniform(.06, .17)
        stroke(v, rng, px, py + bend[int(py), px], int(rng.triangular(8, 18, 80)), amount,
               wave=wave[int(py / h * 11.99)])
    if hewn:  # flat bites of the axe across the timber
        for band in range(0, h, 16):
            px = rng.uniform(0, 30)
            while px < W - 14:
                n = int(rng.uniform(16, 38))
                yy = np.arange(band, min(h, band + 16))
                for r_ in yy:
                    cut = int(px + (r_ - band) * .35)
                    v[r_, np.arange(cut, cut + n) % W] += np.linspace(-.5, .5, n) * hewn
                    v[r_, cut % W] -= hewn * .7
                px += n
    v += dabs(h, seed + 6, 5) * .11 * (1 + .6 * np.clip(where, -1, 1)) + dabs(h, seed + 7, 30) * .05
    v -= np.clip(knot, 0, 1) * .34                             # brown, not black: it repeats on every rail
    v += np.clip(-knot, 0, 1) * .6
    for _ in range(splits):  # drying cracks: a dark line, light on its lower lip
        px, py, n = int(rng.integers(W)), rng.uniform(3, h - 3), int(rng.uniform(26, 120))
        wv = wave[int(py / h * 11.99)] * .6
        stroke(v, rng, px, py, n, -.50, slope=rng.uniform(-.012, .012), wave=wv)
        stroke(v, rng, px + 3, py + 1, max(8, n - 6), .20, wave=wv)
    return np.clip(v, 0, .999)


def wood(h):
    v = wood_value(h, 11, knots=6, splits=13)
    grey = noise(h, 6, 34, 17) + dabs(h, 18, 24) * .55 > -.24
    return two(v, hexes("3b3129 4f4238 65564a 7b6b5b 8f7e6b a1917c b1a28c"),
               hexes("3b2e23 523f2f 6a533e 80664b 93785a a48a6a b29a7a"), grey)


def fresh(h):
    v = wood_value(h, 23, knots=5, splits=5, busy=.8, hewn=.13)
    warm = noise(h, 7, 30, 24) + dabs(h, 25, 20) * .5 > .15
    return two(v * .9 + .1, hexes("6f4a2b 8f6440 a97b50 bd9062 cda576 dab88b"),
               hexes("6b4d31 8a6847 a4825b b8986e c8ac82 d5bf97"), warm)


def dark(h):
    v = wood_value(h, 37, knots=5, splits=8, busy=.9)
    return paint(v, hexes("211a15 2f251d 3e3127 4d3e31 5d4c3c 6d5a48"))


def staves(h):
    v = wood_value(h, 41, knots=4, splits=3, busy=.8)
    rng = np.random.default_rng(43)
    for b in range(h // 16):
        v[b * 16:b * 16 + 16] += rng.uniform(-.10, .08)
        v[b * 16] = v[b * 16] * .25 + .03                      # joint
        v[b * 16 + 15] = np.minimum(v[b * 16 + 15], v[b * 16 + 15] * .5 + .12)
        v[b * 16 + 1] += .13                                   # worn edge catches the light
    return paint(np.clip(v, 0, .999), hexes("2c2119 453425 5f4933 775d42 8c7151 9f8462 b09674"))


def bark(h):
    # Long plates that lock into each other. The furrows between them are narrow, and dark but never
    # black, so that a piece of one furrow on a thin timber does not look like peeling paint.
    warp = noise(h, 17, 22, 51) * 5 + noise(h, 48, 12, 52) * 2.2
    gap, plate = cells(h, 13, 13, 53, warp)
    gap2, _ = cells(h, 40, 24, 54, warp)

    def pixels(d):                                             # distance to the border, in pixels
        return d / np.sqrt(((np.roll(d, -1, 1) - np.roll(d, 1, 1)) / 2) ** 2 + np.gradient(d, axis=0) ** 2 + 1e-3)

    gap, gap2 = pixels(gap), pixels(gap2)
    v = .60 + (plate - .5) * .16 + noise(h, 11, 26, 55) * .10 + dabs(h, 63, 7) * .13 + dabs(h, 64, 22) * .06
    v = np.where(gap2 < .55, v - .12, v)                       # fine cracks in the plates
    wide = .55 + 1.1 * smooth(-.4, .6, noise(h, 21, 14, 60))
    v = np.where(gap < wide + 1, v - .13, v)
    deep = gap < wide
    v = np.where(deep, .17 + dabs(h, 65, 5) * .09, v)
    v = np.where(np.roll(deep, 1, 0) & ~deep, v + .15, v)      # upper edge of a plate catches the light
    c = paint(np.clip(v, 0, .999), hexes("41352a 54463a 6a5b4b 7c6b59 8d7b67 9d8b76 ab9a84"))
    moss = (noise(h, 9, 34, 57) + dabs(h, 58, 5) * .5 > .80) & ~deep
    return np.where(moss[..., None], paint(np.clip(v, 0, .999), hexes("424029 505032 5f5f3b 6d6d45 7b7b50 89885e")), c)


def bark_fine(h):
    """Young wood: grey-brown skin, cracks one or two pixels wide, never much darker than the rest."""
    rng = np.random.default_rng(251)
    v = .60 + noise(h, 13, 16, 252) * .14 + dabs(h, 253, 9) * .11 + dabs(h, 254, 30) * .06
    wave = noise(h, 24, h, 255)[0] * 2
    for _ in range(330):
        x, y, n = int(rng.integers(W)), rng.uniform(0, h), int(rng.uniform(7, 30))
        a = rng.uniform(.16, .34)
        stroke(v, rng, x, y, n, -a, wave=wave)
        stroke(v, rng, x + 1, y + 1, n, a * .35, wave=wave)
    for _ in range(60):                                        # small scars across the grain
        x, y = int(rng.integers(W)), int(rng.integers(h - 4))
        v[y:y + 3, x] -= .20
    return paint(np.clip(v, 0, .999), hexes("4f453a 62564a 746758 857666 958673 a39580"))


def twig(h):
    rng = np.random.default_rng(61)
    v = .55 + noise(h, 16, 10, 62) * .12 + dabs(h, 67, 9) * .13
    for _ in range(220):
        stroke(v, rng, int(rng.integers(W)), rng.uniform(0, h), int(rng.uniform(10, 46)), rng.uniform(-.17, .14))
    for _ in range(26):                                        # buds and scars sit across the rod
        px, py = int(rng.integers(W)), int(rng.integers(h - 5))
        v[py:py + int(rng.integers(3, 6)), px] = .12
        v[py:py + 3, (px + 1) % W] += .2
    return paint(np.clip(v, 0, .999), hexes("3f3024 57442f 6f583d 866c4c 9a8060 ac9474"))


def endgrain(h):
    return discs(h, 71, 3.1, crack=True)


def end_small(h):
    return discs(h, 91, 4.2, crack=False)


def discs(h, seed, ringw, crack):
    """Sawn or cut ends. Weathered on the left half of the strip, freshly cut on the right half."""
    out = np.zeros((h, W, 3), np.float32)
    n = W // h
    old, new = hexes("4b3f34 645545 796856 8b7965 9b8973 a99882"), hexes("6b4d31 8a6847 a4825b b8986e c8ac82 d5bf97")
    for c in range(n):
        rng = np.random.default_rng(seed + c)
        y, x = np.mgrid[0:h, 0:h].astype(np.float32)
        ox, oy = h / 2 - .5 + rng.uniform(-1, 1), h / 2 - .5 + rng.uniform(-1, 1)
        a = np.arctan2(y - oy, x - ox)
        r = np.hypot(x - ox, y - oy) * (1 + .05 * np.sin(a * 2 + c) + .03 * np.sin(a * 5 + c * 2))
        tone = rng.uniform(-.06, .06, 40)
        v = .62 + tone[np.clip((r / ringw).astype(int), 0, 39)] - np.where((r / ringw) % 1 < .34, .13 if crack else .10, 0)
        v -= np.where(r < h * .22, .07, 0)                     # heartwood
        v += noise(h, 3, h / 4, seed + 100 + c, h) * .06
        if crack:
            w0 = rng.uniform(0, 6.28)
            for s in range(1 + c % 2):                         # one or two drying cracks from the middle
                reach = rng.uniform(14, 26)
                da = np.abs((a - w0 - s * 2.6 + np.pi) % (2 * np.pi) - np.pi) * r
                v = np.where((da < .62) & (r < reach) & (r > 1), .16, v)
        out[:, c * h:(c + 1) * h] = paint(np.clip(v, 0, .999), old if c < n // 2 else new)
    return out


# ---- straw, wicker -----------------------------------------------------------------------------

def stalks(h, seed, palette, count, length, slope, spread, gaps):
    """Stalks lie on top of each other, all nearly of one colour. spread: difference between stalks;
    gaps: number of short dark places where one looks in between them."""
    rng = np.random.default_rng(seed)
    v = np.full((h, W), .52, np.float32)
    big = noise(h, 9, 30, seed + 2) * .05                      # hardly any large patches: they would repeat on a roof
    for i in range(count + gaps):
        px, py = int(rng.integers(W)), rng.uniform(-1, h)
        gap = i >= count
        n = int(rng.uniform(*length) * (.35 if gap else 1))
        tone = .20 + rng.uniform(0, .10) if gap else .58 + rng.normal(0, spread)
        xs = np.arange(n)
        col = (px + xs) % W
        row = np.floor(py + (xs - n / 2) * rng.normal(0, slope)).astype(int)
        ok = (row >= 0) & (row < h)
        v[row[ok], col[ok]] = tone + big[row[ok], col[ok]]
    return paint(np.clip(v, 0, .999), palette)


def straw(h):
    return stalks(h, 101, hexes("59472c 6f5b39 88714a 9c8458 ab9365 b9a274 c7b286"), 3600, (16, 70), .010, .085, 170)


def hay(h):
    return stalks(h, 111, hexes("4e462f 61573f 74694d 867b5a 958a67 a49975 b2a784"), 3400, (7, 24), .10, .080, 120)


def straw_ends(h):
    rng = np.random.default_rng(121)
    v = np.full((h, W), .30, np.float32) + noise(h, 20, 9, 122) * .10
    for y in range(0, h, 2):                                   # stalk ends in loose rows, 2 pixels each
        x = int(rng.integers(3))
        while x < W - 2:
            if rng.random() < .82:
                t = rng.uniform(.45, .85)
                v[y, x:x + 2] = t
                v[min(h - 1, y + 1), x:x + 2] = t - .14
            x += int(rng.integers(2, 4)) + 1
    return paint(np.clip(v, 0, .999), hexes("4a3b26 5f4d31 776140 8c754d a1895c b39c6e"))


WICKER_PERIOD = 16


def wicker(h):
    # Every rod runs in front of one stake and behind the next; the row below does the opposite.
    # Where a rod dives behind, the bulge of the rod below swells up into the gap.
    rng = np.random.default_rng(131)
    v = np.zeros((h, W), np.float32)
    rods = h // 4
    tones = rng.uniform(-.09, .09, rods + 1)
    x = np.arange(W)

    def lift(r):
        return np.sin(((x + (WICKER_PERIOD // 2 if r % 2 else 0)) % WICKER_PERIOD + .5) / WICKER_PERIOD * np.pi)

    for r in range(rods):
        up, low = lift(r), lift(r + 1)
        base = .36 + .32 * up + tones[r]
        v[r * 4] = np.where(up > .30, base + .10, .34)
        v[r * 4 + 1] = base + .05
        v[r * 4 + 2] = base - .08
        v[r * 4 + 3] = np.where(low > .80, .36 + .32 * low + tones[r + 1] + .08, np.where(up > .8, .28, .34))
    v += dabs(h, 133, 4) * .08 + noise(h, 9, 12, 132) * .10
    return paint(np.clip(v, 0, .999), hexes("33261a 4d3a27 695136 846946 9c8059 b0956c"))


# ---- stone, clay, iron -------------------------------------------------------------------------

def cells(h, nx, ny, seed, warp=0):
    """Irregular fields: distance to the border between two fields and one random number per field."""
    rng = np.random.default_rng(seed)
    jx, jy, val = rng.random((3, ny + 2, nx))
    y, x = np.mgrid[0:h, 0:W].astype(np.float32)
    px, py = x / W * nx, np.clip((y + warp) / h * ny + 1, 0, ny + 1.99)
    i, j = px.astype(int), py.astype(int)
    d1 = np.full((h, W), 9., np.float32)
    d2, num = d1.copy(), np.zeros((h, W), np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            q, p = np.clip(j + b, 0, ny + 1), (i + a) % nx
            d = np.hypot(i + a + .5 + (jx[q, p] - .5) * .9 - px, j + b + .5 + (jy[q, p] - .5) * .9 - py)
            near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d))
            num = np.where(near, val[q, p], num)
            d1 = np.minimum(d1, d)
    return d2 - d1, num


def stone_value(h, seed):
    """Faces where pieces broke off: calm planes 8 to 15 pixels wide in larger, just as calm ones."""
    rng = np.random.default_rng(seed)
    warp = noise(h, 40, 12, seed + 1) * 1.5
    _, large = cells(h, 24, max(2, h // 32), seed + 2, warp)
    gap, small = cells(h, 86, max(3, h // 11), seed + 3, warp)
    v = .57 + (large - .5) * .17 + (small - .5) * .14 + noise(h, 9, 44, seed + 4) * .08 + dabs(h, seed + 5, 2, 2) * .018
    some = noise(h, 40, 14, seed + 6) > .15                    # chips along a few edges only:
    upper = np.roll(small, 1, 0) != small
    v = np.where(some & upper & (small > .55), v + .11, v)     # light where they look up ...
    v = np.where(some & (np.roll(small, -1, 0) != small) & (small < .40), v - .11, v)   # ... dark below
    return v, large, rng


def stone(h):
    v, large, _ = stone_value(h, 141)
    grey = hexes("45423c 57534c 69645c 79746b 88837a 979289 a5a097")
    warm = hexes("474138 5a5348 6c6457 7c7365 8b8274 9a9082 a89e90")
    return two(np.clip(v, 0, .999), warm, grey, noise(h, 8, 50, 148) + (large - .5) * .8 > .42)


def lichen(h):
    v, _, _ = stone_value(h, 261)
    c = paint(np.clip(v, 0, .999), hexes("4a473e 5c594e 6d695d 7d796c 8b877a 989488"))
    spots = noise(h, 34, 13, 262) + dabs(h, 263, 2, 2) * .40 > .30
    return np.where(spots[..., None], paint(np.clip(v, 0, .999), hexes("505141 60614f 6e705c 7c7d69 8a8a77")), c)


def clay(h):
    rng = np.random.default_rng(161)
    v = .55 + noise(h, 8, 20, 162) * .10 + dabs(h, 165, 14) * .09
    v += np.repeat(rng.normal(0, .035, h)[:, None], W, 1)       # lines of the potter's wheel
    v = np.where(noise(h, 11, 14, 163) + noise(h, 60, 6, 164) * .4 > .62, v - .2, v)
    return paint(np.clip(v, 0, .999), hexes("4d2c1e 6b3f2a 875238 9d6546 b07a58 bf8d6b"))


def daub(h):
    rng = np.random.default_rng(171)
    v = .60 + noise(h, 9, 34, 172) * .17 + dabs(h, 174, 4) * .09
    for _ in range(300):
        x, y, n = int(rng.integers(W)), rng.uniform(0, h), int(rng.uniform(4, 13))
        s = rng.uniform(-.8, .8)
        stroke(v, rng, x, y, n, rng.choice([-.17, .19]), slope=s)
    for _ in range(9):
        stroke(v, rng, int(rng.integers(W)), rng.uniform(5, h - 5), int(rng.uniform(20, 60)), -.5, slope=rng.uniform(-.4, .4))
    return paint(np.clip(v, 0, .999), hexes("5a4a36 77654b 917e60 a69373 b7a685 c6b697"))


def iron(h):
    rng = np.random.default_rng(181)
    v = .46 + noise(h, 14, 20, 182) * .14 + dabs(h, 185, 3, 2) * .17 + dabs(h, 186, 3) * .08
    for _ in range(900):                                       # hammer marks, blocks of 2 x 2 and 3 x 2
        x, y = int(rng.integers(W)), int(rng.integers(h))
        v[y:y + 2, np.arange(x, x + int(rng.integers(2, 4))) % W] += rng.uniform(-.16, .15)
    c = paint(np.clip(v, 0, .999), hexes("262423 34312f 43403d 524f4c 635f5b 76726d"))
    rust = noise(h, 18, 15, 183) + dabs(h, 184, 3) * .5 > .80
    return np.where(rust[..., None], paint(np.clip(v, 0, .999), hexes("33241c 463025 5a3d2d 6d4b36 7f5a41")), c)


def iron_worn(h):
    rng = np.random.default_rng(191)
    v = .55 + noise(h, 20, 8, 192) * .12 + dabs(h, 193, 4) * .14
    for _ in range(150):
        stroke(v, rng, int(rng.integers(W)), rng.uniform(0, h), int(rng.uniform(4, 20)), rng.uniform(-.2, .2))
    return paint(np.clip(v, 0, .999), hexes("55524f 6b6865 827f7c 989593 adabaa"))


def rope(h):
    y, x = np.mgrid[0:h, 0:W]
    p = (x + y * 1) % 8                                        # strands run slanting around the rope
    v = np.choose(p, [.16, .38, .58, .74, .80, .68, .52, .34]).astype(np.float32)
    v += noise(h, 40, 6, 201) * .13
    return paint(np.clip(v, 0, .999), hexes("52402a 6b5637 836a45 9d8359 b0976e c0a980"))


def plait(h):
    """Two bundles of willow rods laid over each other, in the colours of the wicker."""
    y, x = np.mgrid[0:h, 0:W]
    a, b = (x + y) % 16, (x - y) % 16
    over = (x // 8 + y // 8) % 2 == 0
    v = np.where(over, .74 - np.abs(a - 7.5) * .035, .62 - np.abs(b - 7.5) * .035)
    v = np.where(over & (a % 4 == 0) | ~over & (b % 4 == 0), v - .13, v)
    v = v + noise(h, 40, 6, 271) * .10 + dabs(h, 272, 4) * .05
    return paint(np.clip(v, 0, .999), hexes("3c2f20 523f2b 695136 846946 9c8059 b0956c"))


def cloth(h):
    y, x = np.mgrid[0:h, 0:W]
    v = .60 + noise(h, 8, 30, 211) * .12 + noise(h, 30, 60, 212) * .06 + dabs(h, 214, 4) * .09
    v += np.where((x + y) % 4 < 2, .045, -.045)                # twill
    return paint(np.clip(v, 0, .999), hexes("6a6052 857a69 9d917e b0a591 c0b6a2 cec5b3"))


def leather(h):
    rng = np.random.default_rng(221)
    v = .5 + noise(h, 12, 16, 222) * .13 + dabs(h, 223, 4) * .14
    for _ in range(170):
        stroke(v, rng, int(rng.integers(W)), rng.uniform(0, h), int(rng.uniform(4, 16)), rng.uniform(-.2, .2), slope=rng.uniform(-.5, .5))
    return paint(np.clip(v, 0, .999), hexes("2d1d13 432c1d 593c28 704e35 866145 9a7657"))


def earth(h):
    rng = np.random.default_rng(231)
    v = .5 + noise(h, 16, 16, 232) * .13 + dabs(h, 233, 3) * .16
    for _ in range(700):
        x, y = int(rng.integers(W)), int(rng.integers(h))
        v[y:y + 2, np.arange(x, x + 3) % W] += rng.uniform(-.2, .2)
    return paint(np.clip(v, 0, .999), hexes("2f241a 433526 584733 6d5a42 806c51"))


# ---- leaves, with transparent background --------------------------------------------------------

class Leaves:
    def __init__(self, seed, n=CELL):
        self.n = n
        self.rgb = np.zeros((n, n, 3), np.float32)
        self.a = np.zeros((n, n), bool)
        self.rng = np.random.default_rng(seed)

    def put(self, mask, colour):
        self.rgb[mask] = colour[mask] if colour.ndim == 3 else colour
        self.a |= mask

    def line(self, p, q, r, colour):
        y, x = np.mgrid[0:self.n, 0:self.n] + .5
        dx, dy = q[0] - p[0], q[1] - p[1]
        u = np.clip(((x - p[0]) * dx + (y - p[1]) * dy) / max(1e-6, dx * dx + dy * dy), 0, 1)
        self.put(np.hypot(x - p[0] - u * dx, y - p[1] - u * dy) < r * (1 - .5 * u) + .15, colour)

    def leaf(self, x0, y0, ang, length, palette, tone, lobes):
        """One leaf, base at x0, y0. lobes 0 gives a plain round leaf."""
        y, x = np.mgrid[0:self.n, 0:self.n] + .5
        ca, sa = math.cos(ang), math.sin(ang)
        u = ((x - x0) * ca + (y - y0) * sa) / length
        s = (-(x - x0) * sa + (y - y0) * ca) / length
        uc = np.clip(u, 0, 1)
        if lobes:
            half = .34 * np.sin(np.pi * uc ** 1.45) ** .6 * (1 - .40 * (.5 + .5 * np.cos(2 * np.pi * (uc * lobes - .10))) ** 1.6)
        else:
            half = .36 * np.sin(np.pi * uc ** .85) ** .8
        mask = (u > 0) & (u < 1) & (np.abs(s) < half)
        side = np.where(s * (1 if ca >= 0 else -1) < 0, .09, -.08)   # upper half towards the sky
        v = tone + side + (uc - .5) * .10
        v = np.where(np.abs(s) * length < .55, v + .22, v)            # rib
        edge = mask & (np.abs(s) > half - 1.1 / length) & (side < 0)
        v = np.where(edge, v - .16, v)
        self.put(mask, paint(np.clip(v, 0, .999), palette))


OAK = hexes("323c21 45522b 5a6935 71803f 87954f 9ca863 b1ba79")
HAZEL = hexes("334021 45542c 586a37 6b7c43 7f8f52 94a264")


def spray(seed, palette, size, lobes, twigs, n=CELL, each=8):
    """A twig that fills its square: the twig comes from the bottom, leaves lie in layers.
    n: pixels of the square, each: leaves per twig."""
    c = Leaves(seed, n)
    k = n / 128
    rng = c.rng
    wood_ = hexes("4c3a28")[0]
    tips = []
    for i in range(twigs):
        a = -math.pi / 2 + (i / (twigs - 1) - .5) * 2.7 + rng.uniform(-.12, .12)
        p = ((64 + rng.uniform(-3, 3)) * k, (122 - abs(math.sin(a)) * 14) * k)
        far = rng.uniform(48, 64) * (1.35 if abs(a + math.pi / 2) < .75 else 1) * k
        q = (np.clip(p[0] + math.cos(a) * far, 14 * k, 114 * k), np.clip(p[1] + math.sin(a) * far * 1.25, 14 * k, 112 * k))
        thick = max(.8, 1.4 * k)
        c.line((64 * k, 127 * k), p, thick, wood_)
        c.line(p, q, thick, wood_)
        for _ in range(each):
            f = rng.uniform(.18, 1.0)
            tips.append((p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, a, f))
    order = rng.permutation(len(tips))
    for rank, i in enumerate(order):
        x, y, a, f = tips[i]
        t = rank / len(order)
        ang = a + rng.uniform(-1.25, 1.25)
        long = rng.uniform(*size)
        ex, ey = x + math.cos(ang) * long, y + math.sin(ang) * long
        if not (2 < ex < n - 2 and 2 < ey < n - 2):
            continue
        c.leaf(x, y, ang, long, palette, .25 + .42 * t + rng.uniform(-.06, .06), lobes)
    return c


def grass(seed, n=64, blades=15, tall=1.0, lean_by=1.0):
    """Few broad blades, two or three pixels wide, dark at the foot and light at the tip."""
    c = Leaves(seed, n)
    rng = c.rng
    pal = hexes("35401f 47532a 5a6735 6d7b42 818e52 95a064")
    y, x = np.mgrid[0:n, 0:n] + .5
    for i in range(blades):
        t = i / blades
        off = (i * .618 % 1 - .5) * 2                          # spread evenly, drawn in mixed order
        x0 = n / 2 + off * n * .20
        lean = off * rng.uniform(.5, 1.0) * lean_by + rng.uniform(-.15, .15)
        long = n * tall * rng.uniform(.55, .96) * (1 - .22 * abs(lean))
        u = np.clip((n - y) / long, 0, 1)
        mid = x0 + lean * n * .26 * u ** 1.8
        half = np.where(u < .7, 1.6, 1.05)                     # never thinner than two pixels
        m = (np.abs(x - mid) < half) & (n - y < long)
        v = .10 + .22 * t + .52 * u + rng.uniform(-.05, .05)
        c.put(m, paint(np.clip(v, 0, .999), pal))
    return c


def wisp(seed):
    """Loose stalks, for frayed edges of straw and hay."""
    c = Leaves(seed)
    pal = hexes("5f4b2c 7c643b 977d4c ae945d c1a872 d2bc8a")
    for i in range(60):
        x0 = 64 + c.rng.uniform(-52, 52)
        n = c.rng.uniform(50, 118)
        q = (np.clip(x0 + c.rng.uniform(-22, 22), 3, 125), 127 - n)
        c.line((x0, 127), q, .55, pal[int(c.rng.integers(6))])
    return c


def bleed(rgb, a, rounds=24):
    """Leaf colour also behind the holes, or mipmaps get dark rims."""
    rgb, a = rgb.copy(), a.copy()
    for _ in range(rounds):
        s, n = np.zeros_like(rgb), np.zeros(a.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            m = np.roll(a, (dy, dx), (0, 1))
            s += np.roll(rgb, (dy, dx), (0, 1)) * m[..., None]
            n += m
        new = ~a & (n > 0)
        rgb[new] = s[new] / n[new][:, None]
        a |= new
    rgb[~a] = rgb[a].mean(0)
    return rgb


# ---- the sheet ---------------------------------------------------------------------------------

PAINTERS = dict(wood=wood, fresh=fresh, dark=dark, staves=staves, bark=bark, twig=twig, endgrain=endgrain, straw=straw,
                hay=hay, strawEnds=straw_ends, wicker=wicker, stone=stone, clay=clay, daub=daub, iron=iron,
                ironWorn=iron_worn, rope=rope, cloth=cloth, leather=leather, earth=earth,
                barkFine=bark_fine, endSmall=end_small, plait=plait, lichen=lichen)


def build():
    img = np.zeros((HEIGHT, WIDTH, 4), np.uint8)
    img[..., :3], img[..., 3] = (96, 84, 68), 255
    for name, (y, h) in STRIPS.items():
        px = (np.clip(PAINTERS[name](h), 0, 1) * 255 + .5).astype(np.uint8)
        assert px.shape == (h, WIDTH, 3), name
        img[y:y + h, :, :3] = px
        img[y - GUTTER:y, :, :3] = px[0]
        img[y + h:y + h + GUTTER, :, :3] = px[-1]
    pictures = {
        "oak": [spray(301 + i, OAK, (22, 31), 3.0, 7) for i in range(4)],
        "hazel": [spray(321 + i, HAZEL, (15, 20), 0, 5, 64, 8) for i in range(4)],
        "wisp": [wisp(331)],
        "grass": [grass(341), grass(342), grass(343, blades=12, lean_by=1.5), grass(344, blades=11, tall=1.0)],
    }
    img[LEAVES_TOP:, :, 3] = 0
    for name, places in CELLS.items():
        for (x, y, n), pic in zip(places, pictures[name]):
            y += LEAVES_TOP
            img[y:y + n, x:x + n, :3] = (bleed(pic.rgb, pic.a) * 255 + .5).astype(np.uint8)
            img[y:y + n, x:x + n, 3] = pic.a * 255
    return img


def write_png(path, img):
    h, w, _ = img.shape
    rows = np.zeros((h, w * 4 + 1), np.uint8)
    flat = img.reshape(h, w * 4)
    rows[0, 1:] = flat[0]
    rows[1:, 0] = 2                                            # filter "up": difference to the row above
    rows[1:, 1:] = flat[1:] - flat[:-1]

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
                + chunk(b"sRGB", b"\0") + chunk(b"IDAT", zlib.compress(rows.tobytes(), 9)) + chunk(b"IEND", b""))


if __name__ == "__main__":
    import sys
    write_png(sys.argv[1], build())

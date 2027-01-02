"""trackBed (second version; the first is kept in hb/vor-runde2-zug): broken stone with four concrete sleepers, 4.2 m across, 2.4 m along (made from numbers, no photo).
Unlike the one of surfaces-bahnhof.py the stones are small, sharp and grey, each one with a face that is lit or not."""
import os
import re
import numpy as np
src = open((os.environ["HERBORN_ARBEIT"]+"/hb/surfaces-bahnhof.py"), encoding="utf8").read()
exec(src[:src.index("n = (1024, 1024)")])
def facets(cy, cx, n, seed):
    """Stones with a flat face each, leaning its own way: brightness, height, distance to the edge."""
    h, w = n; g = np.random.default_rng(seed); py, px = g.uniform(.08, .92, (2, cy, cx)); tone, a, top = g.uniform(0, 1, (cy, cx)), g.uniform(0, 2 * np.pi, (cy, cx)), g.uniform(0, .8, (cy, cx))
    Y, X = np.mgrid[0:h, 0:w]; Y = (Y + .5) * cy / h; X = (X + .5) * cx / w; iy, ix = Y.astype(int), X.astype(int)
    d1 = np.full(n, 9.); d2 = np.full(n, 9.); T = np.zeros(n); H = np.zeros(n); L = np.zeros(n)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            b, c = iy + j, ix + i; q = (b % cy, c % cx); dy, dx = Y - b - py[q], X - c - px[q]; d = np.abs(dx) * .55 + np.abs(dy) * .55 + np.hypot(dx, dy) * .6
            near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); T = np.where(near, tone[q], T); L = np.where(near, np.cos(a[q] - 2.2), L)
            H = np.where(near, top[q] + .9 * (dx * np.cos(a[q]) + dy * np.sin(a[q])), H); d1 = np.minimum(d1, d)
    return np.clip((d2 - d1) * 3.2, 0, 1), T, H, L
n = (1024, 1024)
e, t, hh, lean = facets(56, 98, n, 11); e2, t2, h2, lean2 = facets(40, 70, n, 23); soft = fbm((4, 4), 8, n)
big = (t2 > .62) * (e2 > .1); e = np.where(big, e2, e); t = np.where(big, t2 * 1.5 - .75, t); hh = np.where(big, h2 + .5, hh); lean = np.where(big, lean2, lean)
warm = noise((9, 15), 77, n)
base = np.array([.44, .41, .375]) + warm[..., None] * np.array([.035, .008, -.02]); c = base * (.70 + .42 * t + .17 * lean + .12 * soft)[..., None] * (.52 + .48 * np.sqrt(e))[..., None]
h = np.sqrt(e) * .55 + hh * .7
y = (np.arange(1024) + .5) / 1024 * 2.4; x = (np.arange(1024) + .5) / 1024 * 4.2 - 2.1
d = np.abs((y % .6) - .3)[:, None]; a = np.abs(x)[None, :]
stray = (t > .5) * (fbm((20, 34), 51, n, 2) > .30)                       # single stones lie on the edge of a sleeper
inside = np.minimum(np.clip((.13 - d) / .010, 0, 1), np.clip((1.30 - a) / .010, 0, 1)); deep = np.minimum(np.clip((.10 - d) / .02, 0, 1), np.clip((1.24 - a) / .02, 0, 1)); inside = inside * (1 - stray * (1 - deep)); rim = np.minimum(np.clip((.165 - d) / .04, 0, 1), np.clip((1.34 - a) / .04, 0, 1))
grain = fbm((60, 110), 30, n, 3); wood = np.array([.50, .485, .455]) * (.93 + .07 * grain + .12 * soft)[..., None]
plate = ((np.abs(a - .7525) < .17) * (d < .10)).astype(float); clip = ((np.abs(np.abs(a - .7525) - .115) < .035) * (d < .05)).astype(float)
wood = wood * (1 - .35 * plate[..., None]) * (1 - .45 * clip[..., None]); rust = np.exp(-((a - .7525) / .30) ** 2)[..., None]
c = c * (1 - .40 * rim[..., None] * (1 - inside[..., None])); c = c * (1 - inside[..., None]) + wood * inside[..., None]; c = c * (1 - rust * np.array([.10, .20, .28]))
c = c * (1 - .16 * np.exp(-(a / .35) ** 2)[..., None])                   # oil and dust in the middle of the track
h = h * (1 - inside) + (1.5 + .25 * plate + .3 * clip + .05 * grain) * inside
put("trackBed", c, h, .88 + .05 * soft, 1.5)

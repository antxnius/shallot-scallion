"""Pictures for railway and factory, made from numbers (no photo): python surfaces-bahnhof.py
trackBed    ballast with four concrete sleepers, 4.2 m across, 2.4 m along the line (for strips: u across, v along)
ribbedSheet trapezoidal metal sheet, nearly white, 1 m across the profile, 1.2 m along: ribs run across the profile (upright on walls, down the slope on roofs)"""
import os
import numpy as np
from PIL import Image
OUT = (os.environ["HERBORN_ARBEIT"]+"/hb/prog/models/surfaces/")

def noise(cells, seed, n):
    cy, cx = cells; h, w = n
    g = np.random.default_rng(seed).uniform(-1, 1, (cy, cx)); y = np.arange(h) * cy / h; x = np.arange(w) * cx / w
    y0 = y.astype(int); x0 = x.astype(int); f = lambda t: t * t * (3 - 2 * t); fy = f(y - y0)[:, None]; fx = f(x - x0)[None, :]
    a = g[y0 % cy][:, x0 % cx]; b = g[y0 % cy][:, (x0 + 1) % cx]; c = g[(y0 + 1) % cy][:, x0 % cx]; d = g[(y0 + 1) % cy][:, (x0 + 1) % cx]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
def fbm(cells, seed, n, o=4):
    v = 0; k = 1; s = 0
    for i in range(o): v = v + noise((cells[0] * 2 ** i, cells[1] * 2 ** i), seed + i, n) * k; s += k; k *= .55
    return v / s
def stones(cy, cx, n, seed):
    """Broken stones: nearest and second nearest point of a shaken grid, seamless."""
    h, w = n; g = np.random.default_rng(seed); py, px = g.uniform(.1, .9, (2, cy, cx)); tone = g.uniform(0, 1, (cy, cx))
    Y, X = np.mgrid[0:h, 0:w]; Y = (Y + .5) * cy / h; X = (X + .5) * cx / w; iy, ix = Y.astype(int), X.astype(int)
    d1 = np.full(n, 9.); d2 = np.full(n, 9.); t = np.zeros(n)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            a, b = iy + j, ix + i; d = np.hypot(a + py[a % cy, b % cx] - Y, b + px[a % cy, b % cx] - X)
            near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); t = np.where(near, tone[a % cy, b % cx], t); d1 = np.minimum(d1, d)
    return np.clip((d2 - d1) * 2.2, 0, 1), t
def put(name, c, height, rough, relief, q=86):
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * relief; gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * relief
    n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    orm = np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1)
    for suffix, a in (("", c), ("_n", n * .5 + .5), ("_r", orm)):
        Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT + name + suffix + ".jpg", quality=q)
    print(name, [round(float(x) * 255) for x in c.mean((0, 1))])

n = (1024, 1024)                                                     # rows: along 2.4 m, columns: across 4.2 m
e, t = stones(44, 76, n, 5); soft = fbm((4, 4), 8, n)
base = np.array([.43, .385, .34]); c = base * (.55 + .75 * t + .18 * soft)[..., None] * (.35 + .65 * np.sqrt(e))[..., None]
h = np.sqrt(e) * .8
y = (np.arange(1024) + .5) / 1024 * 2.4; x = (np.arange(1024) + .5) / 1024 * 4.2 - 2.1
d = np.abs((y % .6) - .3)[:, None]; a = np.abs(x)[None, :]
inside = np.minimum(np.clip((.135 - d) / .012, 0, 1), np.clip((1.30 - a) / .012, 0, 1)); rim = np.minimum(np.clip((.155 - d) / .03, 0, 1), np.clip((1.32 - a) / .03, 0, 1))
grain = fbm((60, 110), 30, n, 3); wood = np.array([.60, .575, .535]) * (.93 + .07 * grain + .10 * soft)[..., None]
plate = ((np.abs(a - .7525) < .14) * (d < .11)).astype(float); wood = wood * (1 - .45 * plate[..., None]) ; rust = np.exp(-((a - .7525) / .28) ** 2)[..., None]
c = c * (1 - .55 * rim[..., None] * (1 - inside[..., None])); c = c * (1 - inside[..., None]) + wood * inside[..., None]; c = c * (1 - rust * np.array([.10, .22, .30]))
h = h * (1 - inside) + (1.2 + .25 * plate + .05 * grain) * inside
put("trackBed", c, h, .86 + .06 * soft, 2.0)

n = (512, 512); v = (np.arange(512) + .5) / 512 * 6 % 1                # six ribs along 1.2 m
up = np.clip(np.minimum(v - .12, .62 - v) / .07, 0, 1)[:, None] * np.ones((1, 512)); soft = fbm((3, 5), 3, n)
lit = 1 - .16 * (1 - up) - .10 * ((v > .62) & (v < .72))[:, None]
put("ribbedSheet", np.clip(lit * (.93 + .03 * soft), 0, 1)[..., None] * np.array([1, 1, .995]), up * 3, .5 + .05 * soft, .9)

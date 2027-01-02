"""Pictures for the shop fronts, made from numbers (no photo): python surfaces-laden.py [OUTDIR]
ladenLack    painted joinery, nearly white, satin; the brush ran along the strip
ladenGlasA/B what a shop window mirrors: sky, the houses opposite, the street. For strips that are mostly see-through.
ladenDielen  oak floor boards of a shop
All are laid out for strips: the picture's u runs across the profile (from its first point), v along the line."""
import os
import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
S = (os.environ["HERBORN_ARBEIT"]+"/hb")
OUT = (sys.argv[1] if len(sys.argv) > 1 else S + "/prog/models/surfaces") + "/"

def noise(cells, seed, n):
    cy, cx = cells; h, w = n
    g = np.random.default_rng(seed).uniform(-1, 1, (cy, cx)); y = np.arange(h) * cy / h; x = np.arange(w) * cx / w
    y0 = y.astype(int); x0 = x.astype(int); f = lambda t: t * t * (3 - 2 * t); fy = f(y - y0)[:, None]; fx = f(x - x0)[None, :]
    a = g[y0 % cy][:, x0 % cx]; b = g[y0 % cy][:, (x0 + 1) % cx]; c = g[(y0 + 1) % cy][:, x0 % cx]; d = g[(y0 + 1) % cy][:, (x0 + 1) % cx]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
def fbm(cells, seed, n, o=4):
    v = 0; k = 1; s = 0
    for i in range(o):
        c = (cells[0] * 2 ** i, cells[1] * 2 ** i)
        if c[0] > n[0] or c[1] > n[1]: break
        v = v + noise(c, seed + i, n) * k; s += k; k *= .55
    return v / s
def put(name, up, height, rough, size, relief):
    """up: picture as one sees it on an upright strip (rows from the top down, columns along the line)."""
    turn = lambda a: np.swapaxes(a, 0, 1)[::-1]                       # columns along -> v (from below), rows down -> u
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * relief; gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * relief
    # u runs down, v to the right: relief in those directions
    n = np.stack([-gy, -gx, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    orm = np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1)
    for suffix, a, q in (("", np.clip(up, 0, 1), 90), ("_n", n * .5 + .5, 92), ("_r", orm, 88)):
        im = Image.fromarray((np.clip(turn(a), 0, 1) * 255 + .5).astype(np.uint8)); im.resize(size, Image.LANCZOS).save(OUT + name + suffix + ".jpg", quality=q, subsampling=0)
    print(name, [round(float(x) * 255) for x in up.mean((0, 1))])

def lack():
    n = (768, 1024)
    brush = fbm((192, 3), 3, n, 3); grain = fbm((96, 2), 9, n, 3); spots = fbm((7, 9), 21, n, 5); fine = fbm((90, 120), 30, n, 3)
    t = .925 + .010 * brush + .010 * grain + .026 * spots + .010 * fine
    dirt = np.clip(fbm((5, 4), 41, n, 5) - .30, 0, 1)
    c = t[..., None] * np.array([1.0, .992, .972]) * (1 - dirt[..., None] * np.array([.14, .16, .20]))
    r = np.clip(.46 + .09 * spots + .05 * brush + .5 * dirt, .25, .9)
    put("ladenLack", c, .5 * brush + .5 * grain + .2 * fine, r, (768, 1024), .32)

def reflex(name, seed):
    """8 m along, 2.6 m high. The mirrored houses stand 15 m away, so they look a quarter of their size."""
    W, H = 2048, 666; g = np.random.default_rng(seed); px = W / 8
    sky = np.zeros((H, W, 3)); y = np.linspace(0, 1, H)[:, None, None]
    sky[:] = np.array([.56, .70, .86]) * (1 - y) + np.array([.93, .94, .93]) * y
    cloud = np.clip(fbm((3, 6), seed + 1, (H, W), 5) * 1.5 + .1, 0, 1)[..., None]; sky = sky * (1 - cloud * .75) + np.array([.99, .98, .96]) * cloud * .75
    im = Image.fromarray((sky * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    Y = lambda m: H - m * px                                          # metres above the lower edge
    x = 0.0; kinds = list(g.permutation(5)); ground = .30
    houses = []
    while x < 8 - .9:
        w = min(8 - x, g.uniform(1.35, 2.15)); w = 8 - x if 8 - x - w < .9 else w; houses.append((x, w, kinds[len(houses) % 5], g.uniform(1.35, 1.85))); x += w
    for x, w, k, eave in houses:
        wall, trim, win = [((226, 220, 206), (112, 58, 52), 1), ((216, 190, 140), (232, 228, 218), 0), ((104, 112, 124), (226, 226, 222), 0), ((206, 206, 200), (88, 62, 48), 1), ((196, 158, 138), (236, 232, 222), 0)][k]
        gable = g.random() < .6; top = eave + (w * .42 if gable else .38)
        a, b = x * px, (x + w) * px
        roof = (76, 82, 92) if g.random() < .7 else (126, 84, 68)
        if gable: d.polygon([(a, Y(eave)), (b, Y(eave)), ((a + b) / 2, Y(top))], fill=wall if k != 2 else (92, 100, 112)); d.line([(a - 4, Y(eave) + 4), ((a + b) / 2, Y(top)), (b + 4, Y(eave) + 4)], fill=roof, width=9)
        else: d.polygon([(a, Y(eave)), (b, Y(eave)), (b - .12 * px, Y(top)), (a + .12 * px, Y(top))], fill=roof)
        d.rectangle([a, Y(eave), b, Y(ground)], fill=wall)
        d.rectangle([a, Y(ground + .42), b, Y(ground)], fill=tuple(int(c * .45) for c in wall)); d.rectangle([a, Y(ground + .46), b, Y(ground + .41)], fill=trim)
        if g.random() < .6: d.polygon([(a + .2 * px, Y(ground + .40)), (b - .2 * px, Y(ground + .40)), (b - .12 * px, Y(ground + .29)), (a + .12 * px, Y(ground + .29))], fill=(236, 232, 222) if g.random() < .6 else (176, 84, 70))
        rows = int((eave - ground - .46) / .36); n = max(2, int(w / .36)); step = w / n
        for r in range(rows + (1 if gable else 0)):
            z = ground + .55 + r * .38; m = n if r < rows else max(0, int(n * .4))
            if win:
                d.rectangle([a, Y(z - .07), b, Y(z - .10)], fill=trim)
                for i in range(n + 1): q = a + i * step * px; d.rectangle([q - 2, Y(z + .30), q + 2, Y(z - .07)], fill=trim)
            for i in range(m):
                c = x + w / 2 + (i - (m - 1) / 2) * step; l, rr = (c - .085) * px, (c + .085) * px
                d.rectangle([l - 3, Y(z + .25) - 3, rr + 3, Y(z) + 3], fill=(238, 236, 230) if trim[0] < 150 else trim); d.rectangle([l, Y(z + .25), rr, Y(z)], fill=(52, 60, 72) if g.random() < .7 else (120, 136, 152)); d.line([((l + rr) / 2, Y(z + .25)), ((l + rr) / 2, Y(z))], fill=(232, 230, 224), width=3)
    d.rectangle([0, Y(ground), W, H], fill=(172, 166, 154))
    for i in range(260): q = g.uniform(0, W); z = g.uniform(0, ground); d.ellipse([q - 9, Y(z) - 2, q + 9, Y(z) + 2], fill=tuple(int(v) for v in np.array([172, 166, 154]) * g.uniform(.86, 1.1)))
    for q in (g.uniform(.5, 3.5), g.uniform(4.5, 7.5)):                # a lamp post, a small tree, a parasol
        d.rectangle([q * px - 3, Y(1.45), q * px + 3, Y(.2)], fill=(60, 64, 66)); d.rectangle([q * px - 9, Y(1.58), q * px + 9, Y(1.45)], fill=(214, 206, 180))
    q = g.uniform(1, 7)
    for i in range(70): t = g.normal(0, .26, 2); c = (q + t[0], 1.05 + t[1]); s = g.uniform(8, 20); d.ellipse([c[0] * px - s, Y(c[1]) - s, c[0] * px + s, Y(c[1]) + s], fill=tuple(int(v * g.uniform(.7, 1.2)) for v in (84, 104, 60)))
    d.rectangle([q * px - 5, Y(.9), q * px + 5, Y(.2)], fill=(70, 58, 48))
    im = im.filter(ImageFilter.GaussianBlur(5.5)); a = np.asarray(im).astype(float) / 255
    dy = (fbm((3, 22), seed + 50, (H, W), 2) * 8).astype(int); dx = (fbm((5, 30), seed + 60, (H, W), 2) * 10).astype(int)      # glass is never quite flat
    yy, xx = np.mgrid[0:H, 0:W]; a = a[np.clip(yy + dy, 0, H - 1), (xx + dx) % W]
    l = a.mean(-1, keepdims=True); a = l + (a - l) * .5; a = np.clip(.47 + (a - .5) * 1.35, 0, 1)
    wave = fbm((2, 9), seed + 70, (H, W), 2); smear = np.clip(fbm((4, 12), seed + 80, (H, W), 5), 0, 1)
    put(name, a, wave, np.clip(.22 + .20 * smear, .1, .5), (512, 1536), .6)

def pane(name, seed):
    """The lie of a pane, for what it mirrors: level down to eye height, below that leaning up to 10 degrees, so that the street
    stays out of the lower part and sky and houses come in. Coarse on purpose: the steps of 8 bits then become soft waves.
    u = 1 is the lower edge of the pane (uv across = height of the pane), v along."""
    U, W = 48, 192; u = (np.arange(U) + .5) / U; t = np.clip((u - .30) / .70, 0, 1); lean = -.165 * t * t * (3 - 2 * t)
    wave = np.random.default_rng(seed).normal(0, 1, (W, U)); soft = lambda a, k: sum(np.roll(a, i, 0) for i in range(-k, k + 1)) / (2 * k + 1)
    wave = soft(soft(wave, 7), 7); wave = (wave + np.roll(wave, 1, 1) + np.roll(wave, 2, 1) + np.roll(wave, 3, 1)) / 4; wave /= np.abs(wave).max()
    x = lean[None, :] + .006 * wave; y = .007 * np.roll(wave, 40, 0); n = np.stack([x, y, np.sqrt(1 - x * x - y * y)], -1)
    Image.fromarray((np.clip(n * .5 + .5, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT + name + "_n.jpg", quality=100, subsampling=0)
    print(name + "_n", n.shape)

def dielen():
    n = (1024, 1024); g = np.random.default_rng(8); rows = 8; a = np.zeros((*n, 3)); h = np.zeros(n); yy, xx = np.mgrid[0:1024, 0:1024]
    grain = fbm((180, 3), 5, n, 3); fine = fbm((256, 24), 6, n, 2)
    for r in range(rows):
        y0, y1 = r * 128, (r + 1) * 128; cut = g.uniform(0, 1024); m = (yy >= y0) & (yy < y1)
        for i, (lo, hi) in enumerate(((cut, cut + 560), (cut + 560, cut + 1024))):
            k = m & ((((xx - lo) % 1024) < (hi - lo))); t = g.uniform(.82, 1.1); hue = g.uniform(-.03, .03)
            a[k] = np.array([.50 + hue, .355, .225 - hue]) * t; e = np.minimum(np.minimum(yy - y0, y1 - 1 - yy), np.minimum((xx - lo) % 1024, (hi - lo) - (xx - lo) % 1024)); h[k] = np.clip(e[k] / 3, 0, 1)
    a = a * (1 + .16 * grain + .08 * fine)[..., None] * (.45 + .55 * h)[..., None]
    put("ladenDielen", a, h * .8 + .15 * grain, np.clip(.48 - .1 * grain + .3 * (1 - h), .2, 1), (1024, 1024), 1.2)

if __name__ == "__main__":
    for n, f in dict(ladenLack=lack, ladenGlasA=lambda: (reflex("ladenGlasA", 11), pane("ladenGlasA", 5)), ladenGlasB=lambda: (reflex("ladenGlasB", 29), pane("ladenGlasB", 6)), ladenDielen=dielen).items():
        if len(sys.argv) < 3 or n in sys.argv[2:]: f()

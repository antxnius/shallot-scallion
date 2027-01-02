"""Two pictures of my own, made from numbers: asphaltStadt (the asphalt without its broad crack, the thin ones paler) and waldDach (a closed wood from above)."""
import numpy as np
from PIL import Image, ImageFilter
D = "prog/models/surfaces/"
# ---- asphalt ----
S = 2048
def load(n): return np.asarray(Image.open(D + n).convert("RGB")).astype(np.float32)
x = np.arange(S)
def smooth(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def heal(img):
    out = img.copy()
    w = (smooth(120, 175, x) * (1 - smooth(325, 380, x)))[None, :, None]       # the broad crack
    src = np.roll(np.roll(img, -430, axis=1), 517, axis=0)                     # a clean piece of the same picture, 430 dots to the right
    a, b = img[:, 400:1000].mean((0, 1)), src[:, 120:380].mean((0, 1))
    return out * (1 - w) + (src - b + img[:, 100:400].mean((0, 1)) * .0 + a) * w
base = heal(load("asphalt.jpg"))
g = base.mean(2)
soft = np.asarray(Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))).astype(np.float32)
wide = np.asarray(Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(40))).astype(np.float32)
crack = smooth(10, 26, wide - soft)[..., None]
base = base * (1 - .62 * crack) + wide[..., None] * .62 * crack
Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).save(D + "asphaltStadt.jpg", quality=88)
for k in ("_n", "_r"):
    m = heal(load(f"asphalt{k}.jpg")); mean = m.mean((0, 1)); m = m * (1 - .6 * crack) + mean * .6 * crack
    Image.fromarray(np.clip(m, 0, 255).astype(np.uint8)).save(D + f"asphaltStadt{k}.jpg", quality=86)
# ---- wood from above: round crowns in several heights, light from above, dark between them ----
N, M = 1024, 72.0                                                             # dots, metres
rng = np.random.default_rng(5)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) * (M / N)
H = np.full((N, N), -2.0, np.float32); C = np.zeros((N, N, 3), np.float32); L = np.zeros((N, N), np.float32)
pts = []
for r0, r1, n in ((4.6, 6.2, 60), (3.2, 4.6, 170), (2.0, 3.2, 420)):
    for _ in range(n * 30):
        if sum(1 for p in pts if p[3] == r0) >= n: break
        p = rng.uniform(0, M, 2); r = rng.uniform(r0, r1)
        if all(np.hypot((p[0] - q[0] + M / 2) % M - M / 2, (p[1] - q[1] + M / 2) % M - M / 2) > .62 * (r + q[2]) for q in pts): pts.append((p[0], p[1], r, r0))
for px, py, r, r0 in pts:
    dx, dy = (xx - px + M / 2) % M - M / 2, (yy - py + M / 2) % M - M / 2
    d, a = np.hypot(dx, dy), np.arctan2(dy, dx); ph = rng.uniform(0, 6.28, 3); fir = rng.random() < .24
    edge = r * (1 + .10 * np.sin(5 * a + ph[0]) + .07 * np.sin(9 * a + ph[1]))
    t = d / edge; h = np.where(t < 1, (r * .75 * np.sqrt(np.clip(1 - t * t, 0, 1)) if not fir else r * 1.3 * (1 - t)) + rng.uniform(0, 1.2) + .28 * np.sin(d * 5 + ph[2]) * np.sin(a * 7 + ph[0]), -9)
    top = h > H; hue = np.array((.19, .27, .15) if fir else [(.31, .40, .17), (.27, .37, .15), (.34, .41, .18), (.25, .35, .15), (.36, .40, .19)][rng.integers(5)]) * rng.uniform(.88, 1.1)
    side = .86 + .30 * np.clip(-(dx * .55 + dy * .75) / r, -1, 1)
    H[top] = h[top]; C[top] = hue; L[top] = ((.42 + .62 * np.sqrt(np.clip(1 - t * t, 0, 1))) * side)[top]
leaf = rng.normal(0, 1, (N, N)).astype(np.float32); leaf = (leaf + np.roll(leaf, 1, 0) + np.roll(leaf, 1, 1) + np.roll(leaf, 1, (0, 1))) / 2
img = C * L[..., None] * (1 + .10 * leaf[..., None]); img[H < -1] = (.045, .065, .035)
Image.fromarray(np.clip(img * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6)).save(D + "waldDach.jpg", quality=86)

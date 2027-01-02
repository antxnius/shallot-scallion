# The picture of the lawn: short blades seen from above, drawn here from numbers. python surfaces-wiese.py OUTDIR
# One side is 3.4 m, as the program lays it. Nothing in it stands out (no flower, no bare spot), so that nobody sees it repeat.
import sys, math, random
import numpy as np
from PIL import Image, ImageDraw
N, S, METRES = 2048, 2, 3.4; M = N * S; px = M / METRES; rnd = random.Random(8); g = np.random.default_rng(8)
def blur(a, r):
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None] * 2 * np.pi, np.fft.fftfreq(a.shape[1])[None, :] * 2 * np.pi
    return np.real(np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * np.exp(-(fy ** 2 + fx ** 2) * r * r / 2)[(...,) + (None,) * (a.ndim - 2)], axes=(0, 1)))
def field(r):                                                                                    # smooth and seamless, one value on every 1.3 cm
    a = blur(g.normal(0, 1, (256, 256)), r); return (a / a.std()).tolist()
lean_x, lean_y, tone, dry = field(5), field(5), field(3.5), field(9)
im = Image.new("RGB", (M, M), (40, 50, 22)); d = ImageDraw.Draw(im); COUNT = 300000
GREEN = [(96, 116, 50), (84, 106, 44), (108, 126, 58), (92, 118, 56), (114, 128, 62)]; STRAW = [(150, 142, 88), (136, 126, 74), (126, 110, 66)]
for i in range(COUNT):
    x, y, q = rnd.uniform(0, M), rnd.uniform(0, M), i / COUNT; j, k = int(y / M * 256) % 256, int(x / M * 256) % 256
    a = math.atan2(lean_y[j][k] * .8 + rnd.gauss(0, 1), lean_x[j][k] * .8 + rnd.gauss(0, 1)); l = rnd.uniform(.028, .075) * px; w = rnd.uniform(.0013, .0024) * px; bend = rnd.gauss(0, .55)
    c = rnd.choice(STRAW if rnd.random() < .035 + .05 * max(0, dry[j][k]) else GREEN); f = (.42 + .66 * q) * (1 + .09 * tone[j][k]) * rnd.uniform(.86, 1.14)
    u, v = math.cos(a), math.sin(a); u2, v2 = math.cos(a + bend), math.sin(a + bend); m = (x + u * l * .5, y + v * l * .5); t = (m[0] + u2 * l * .5, m[1] + v2 * l * .5)
    foot, tip = tuple(int(z * f * .82) for z in c), tuple(int(min(255, z * f * 1.14)) for z in c)
    lower = [(x - v * w, y + u * w), (x + v * w, y - u * w), (m[0] + v * w * .9, m[1] - u * w * .9), (m[0] - v * w * .9, m[1] + u * w * .9)]; upper = [lower[3], lower[2], t]
    for ox in ((0,) if 200 < x < M - 200 else (-M, 0, M)):
        for oy in ((0,) if 200 < y < M - 200 else (-M, 0, M)):
            if i % 3 == 0: d.polygon([(p[0] + ox + 3, p[1] + oy + 4) for p in lower[:2] + [t]], fill=tuple(int(z * .55) for z in foot))    # its shadow
            d.polygon([(p[0] + ox, p[1] + oy) for p in lower], fill=foot); d.polygon([(p[0] + ox, p[1] + oy) for p in upper], fill=tip)
a = np.asarray(im.resize((N, N), Image.LANCZOS)).astype(float); low = blur(a, 55); a = a * a.mean((0, 1)) / low     # the same brightness and colour everywhere
a = a * np.array([93, 109, 52]) / a.mean((0, 1)); Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f"{sys.argv[1]}/lawn.jpg", quality=88); print("lawn", a.mean((0, 1)).round(), a.std((0, 1)).round())

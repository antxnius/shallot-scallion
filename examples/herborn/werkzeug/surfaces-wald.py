# Two pictures for the wood. python surfaces-wald.py boden OUTDIR  |  python surfaces-wald.py dach PICTURE OUTDIR
# boden: old leaves, moss and twigs, drawn here from numbers. dach: the roof of the wood, from a picture that the program took straight from above
# (area "light-wood", kind "tops", fine, crowns close together), made seamless and even.
import sys, math, random
import numpy as np
from PIL import Image, ImageDraw
def blur(a, r):
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None] * 2 * np.pi, np.fft.fftfreq(a.shape[1])[None, :] * 2 * np.pi
    return np.real(np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * np.exp(-(fy ** 2 + fx ** 2) * r * r / 2)[(...,) + (None,) * (a.ndim - 2)], axes=(0, 1)))
def save(out, name, a):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f"{out}/{name}.jpg", quality=90); print(name, a.mean((0, 1)).round())
if sys.argv[1] == "boden":
    N, S = 1024, 2; rnd = random.Random(5); g = np.random.default_rng(5); M = N * S                          # 6 m across, leaves of 6 to 11 cm
    im = Image.new("RGB", (M, M), (44, 36, 24)); d = ImageDraw.Draw(im); px = M / 6
    patch = blur(g.normal(0, 1, (256, 256)), 14); patch /= patch.std(); moss = lambda x, y: patch[int(y / M * 256) % 256, int(x / M * 256) % 256]
    tones = [(104, 76, 44), (88, 64, 38), (120, 92, 56), (72, 54, 34), (96, 82, 48), (134, 104, 64), (80, 50, 30)]; green = [(62, 78, 34), (74, 92, 40), (52, 68, 32)]
    for i in range(26000):
        x, y, a, l = rnd.uniform(0, M), rnd.uniform(0, M), rnd.uniform(0, math.tau), rnd.uniform(.03, .055) * px; w = l * rnd.uniform(.38, .6); q = i / 26000
        c = rnd.choice(green if moss(x, y) + rnd.gauss(0, .8) > 1.5 else tones); k = (.48 + .52 * q) * rnd.uniform(.85, 1.15); c = tuple(int(v * k) for v in c)
        pts = [(math.cos(t) * l * (1 if abs(math.cos(t)) < .9 else 1.15), math.sin(t) * w) for t in [j / 9 * math.tau for j in range(9)]]; u, v = math.cos(a), math.sin(a)
        for ox in (-M, 0, M):
            for oy in (-M, 0, M):
                if -99 < x + ox < M + 99 and -99 < y + oy < M + 99:
                    place = lambda p: (x + ox + p[0] * u - p[1] * v, y + oy + p[0] * v + p[1] * u)
                    d.polygon([(p[0] + 2, p[1] + 3) for p in map(place, pts)], fill=tuple(int(z * .45) for z in c)); d.polygon([place(p) for p in pts], fill=c); d.line([place((-l, 0)), place((l, 0))], fill=tuple(int(z * .78) for z in c), width=2)
    for i in range(70):                                                                                         # thin twigs
        x, y, a, l = rnd.uniform(0, M), rnd.uniform(0, M), rnd.uniform(0, math.tau), rnd.uniform(.1, .4) * px; t = rnd.uniform(.6, 1)
        for ox in (-M, 0, M):
            for oy in (-M, 0, M):
                p, q = (x + ox, y + oy), (x + ox + math.cos(a) * l, y + oy + math.sin(a) * l); d.line([(p[0] + 2, p[1] + 3), (q[0] + 2, q[1] + 3)], fill=(20, 16, 10), width=5); d.line([p, q], fill=tuple(int(v * t) for v in (96, 80, 62)), width=4)
    a = np.asarray(im.resize((N, N), Image.LANCZOS)).astype(float); low = blur(a.mean(2, keepdims=True), 90); save(sys.argv[2], "waldboden", a * a.mean() / low)
else:
    a = np.asarray(Image.open(sys.argv[2]).convert("RGB")).astype(float); n = a.shape[0]; c = int(n * .36); N = 1024                                    # the middle, crowns seen from straight above
    a = a[n // 2 - c:n // 2 + c, n // 2 - c:n // 2 + c]; n = a.shape[0]; e = n // 5; w = n - e; t = np.linspace(0, 1, e); t = t * t * (3 - 2 * t)
    left = a[:, :e] * t[None, :, None] + a[:, w:] * (1 - t)[None, :, None]; a = np.concatenate([left, a[:, e:w]], 1)
    top = a[:e] * t[:, None, None] + a[w:] * (1 - t)[:, None, None]; a = np.concatenate([top, a[e:w]], 0)
    a = np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((N, N), Image.LANCZOS)).astype(float); low = blur(a.mean(2, keepdims=True), 110); save(sys.argv[3], "laubdach", a * a.mean() / low)

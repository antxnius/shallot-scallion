// Ground plans of houses and how deep two of them stand in one another.
const rad = (d) => (d * Math.PI) / 180;
/** The ground plan of a house: corners in the order front left, front right, back right, back left. */
export function plan(s, grow = true) {
  const { position: [x, , z], angle, size: [l, , w] } = s.shape, p = s.params ?? {}, n = (p.floors ?? 3) - 1, j = grow ? (p.jetty ?? 0) * n : 0, jx = grow && p.jettySide ? (p.jetty ?? 0) * n : 0;
  const c = Math.cos(rad(angle)), q = Math.sin(rad(angle)); return [[-l / 2, w / 2 + j], [l / 2 + jx, w / 2 + j], [l / 2 + jx, -w / 2], [-l / 2, -w / 2]].map(([a, b]) => [x + a * c + b * q, z - a * q + b * c]);
}
/** How deep two convex plans stand in one another, and in which direction. */
export function depth(a, b) { let best = [Infinity, null]; for (const p of [a, b]) for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length], k = Math.hypot(x1 - x0, y1 - y0); if (k < 1e-6) continue; const n = [(y1 - y0) / k, -(x1 - x0) / k], f = (r) => r.map((v) => v[0] * n[0] + v[1] * n[1]), A = f(a), B = f(b), d = Math.min(Math.max(...A) - Math.min(...B), Math.max(...B) - Math.min(...A)); if (d < best[0]) best = [d, n]; } return best; }
/** Sides of houses that are open to the eye for more than `least` of their face: [name, side, share, gap]. Sides: 1 right, 2 back, 3 left. */
export function openWalls(houses, least = 0.22) {
  const body = houses.map((s) => { const p = { pitch: 50, roof: s.kit === "distant-house" ? "side" : "front", ...s.params }, { size: [l, h, w] } = s.shape; return { s, p: plan(s), eaves: p.roof === "mansard" ? h * 0.6 : h - Math.tan(rad(p.pitch)) * (p.roof === "front" ? l : w) * 0.5, top: h }; });
  const inside = (p, x, z) => p.every(([x0, z0], i) => { const [x1, z1] = p[(i + 1) % p.length]; return (x1 - x0) * (z - z0) - (z1 - z0) * (x - x0) < 0; }), out = [];
  for (const b of body) for (const side of [1, 2, 3]) { const [a, c] = [b.p[side], b.p[(side + 1) % 4]], l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = [-(c[1] - a[1]) / l, (c[0] - a[0]) / l], eaves = Math.max(2, b.eaves); let free = 0;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) { const t = (i + 0.5) / 10, y = ((j + 0.5) / 6) * eaves; free += !body.some((o) => o !== b && y < (o.eaves + o.top) / 2 && [0.15, 0.7].some((d) => inside(o.p, a[0] + (c[0] - a[0]) * t + n[0] * d, a[1] + (c[1] - a[1]) * t + n[1] * d))); }
    if (free / 60 > least) out.push([b.s.name, side, free / 60]); }
  return out;
}

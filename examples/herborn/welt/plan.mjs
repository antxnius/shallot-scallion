// Ground plans of houses and how deep two of them stand in one another.
const rad = (d) => (d * Math.PI) / 180;
/** The ground plan of a house: corners in the order front left, front right, back right, back left. */
export function plan(s, grow = true) {
  const { position: [x, , z], angle, size: [l, , w] } = s.shape, p = s.params ?? {}, n = (p.floors ?? 3) - 1, j = grow ? (p.jetty ?? 0) * n : 0, jx = grow && p.jettySide ? (p.jetty ?? 0) * n : 0;
  const c = Math.cos(rad(angle)), q = Math.sin(rad(angle)); return [[-l / 2, w / 2 + j], [l / 2 + jx, w / 2 + j], [l / 2 + jx, -w / 2], [-l / 2, -w / 2]].map(([a, b]) => [x + a * c + b * q, z - a * q + b * c]);
}
/** How deep two convex plans stand in one another, and in which direction. */
export function depth(a, b) { let best = [Infinity, null]; for (const p of [a, b]) for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length], k = Math.hypot(x1 - x0, y1 - y0); if (k < 1e-6) continue; const n = [(y1 - y0) / k, -(x1 - x0) / k], f = (r) => r.map((v) => v[0] * n[0] + v[1] * n[1]), A = f(a), B = f(b), d = Math.min(Math.max(...A) - Math.min(...B), Math.max(...B) - Math.min(...A)); if (d < best[0]) best = [d, n]; } return best; }

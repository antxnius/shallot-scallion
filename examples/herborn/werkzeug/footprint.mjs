// footprint.mjs INDEX... : official outline, heights and smallest turned rectangle of buildings (numbers of map-core.jpg), ready for shapes.
// x = metres east of the market, z = minus metres north. angle = spot angle in degrees (0: front looks to +Z = south, 90: to +X = east).
import { readFileSync } from "node:fs";
export const buildings = JSON.parse(readFileSync(new URL("../daten/buildings.json", import.meta.url), "utf8"));
export function rect(points) {
  let best = null;
  points.forEach((a, i) => { const b = points[(i + 1) % points.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.6) return; const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of points) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0), u = (u0 + u1) / 2, v = (v0 + v1) / 2; if (!best || area < best.area - 0.01) best = { area, x: u * ux - v * uz, z: u * uz + v * ux, length: u1 - u0, width: v1 - v0, angle: (-Math.atan2(uz, ux) * 180) / Math.PI }; });
  return best;
}
export const outline = (i) => { const r = buildings[i].ground[0].map((p) => [p[0], -p[1]]); r.pop(); return r; };
if (process.argv[1].endsWith("footprint.mjs")) for (const i of process.argv.slice(2).map(Number)) { const b = buildings[i], r = rect(outline(i)); console.log(i, `eaves ${b.eave} ridge ${b.ridge} roofType ${b.roofType} measured ${b.measuredHeight} ground ${b.base}`, "\n  rect", Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v * 100) / 100])), "\n  outline", JSON.stringify(outline(i).map((p) => p.map((q) => Math.round(q * 100) / 100)))); }

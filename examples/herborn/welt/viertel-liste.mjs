// Which buildings of the plan are open? By the real ground plans of what stands in the market file.
import { readFileSync } from "node:fs"; import { buildings, rect, outline } from "../werkzeug/footprint.mjs"; import { plan } from "./plan.mjs"; import { inside } from "./haeuser.mjs";
const p = JSON.parse(readFileSync(new URL("../markt.scallion", import.meta.url), "utf8"));
export const marketHouses = p.structures.filter((s) => /house/.test(s.kit)).map((s) => ({ ...s, pts: plan(s) }));
export const addr = JSON.parse(readFileSync(new URL("../daten/addresses.json", import.meta.url), "utf8"));
export const area = (p) => { let a = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }); return Math.abs(a / 2); };
export const info = buildings.map((b, i) => { const pts = outline(i), r = rect(pts); const c = [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length]; 
  // share of the outline covered by the market's houses (sample points)
  let n = 0, hit = 0; const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]); const near = marketHouses.filter((s) => Math.hypot(s.shape.position[0] - c[0], s.shape.position[2] - c[1]) < 45);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); for (let u = 0.5; u < 12; u++) for (let v = 0.5; v < 12; v++) { const x = x0 + ((x1 - x0) * u) / 12, z = z0 + ((z1 - z0) * v) / 12; if (!inside(pts, x, z)) continue; n++; if (near.some((s) => inside(s.pts, x, z))) hit++; }
  return { i, b, pts, r, c, A: area(pts), fill: r ? area(pts) / r.area : 1, built: n ? hit / n : 1, name: addr[i]?.a?.[0], H: b.ridge, E: b.eave, t: +b.roofType, f: String(b.function) }; });
if (process.argv[1].endsWith("viertel-liste.mjs")) { const open = info.filter((o) => o.built < 0.35); console.log("open", open.length, "tall+big", open.filter((o) => o.H > 4.6 && o.A > 22).length);
  for (const o of open.filter((o) => o.c[0] > -245 && o.c[0] < 505 && o.c[1] > -305 && o.c[1] < 265 && (o.H > 4.6 ? o.A > 12 : o.A > 22)).sort((a, b) => b.A - a.A)) console.log(o.i, o.c.map(Math.round).join(","), "A" + Math.round(o.A), "f" + o.fill.toFixed(2), "E" + o.E, "H" + o.H, o.t, o.f.slice(6), o.pts.length, o.name ?? "", o.built ? "b" + o.built.toFixed(2) : ""); }

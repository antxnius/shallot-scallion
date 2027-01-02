// check.mjs [kit file] : are the kits valid, what do they cost? uses the program's own code
export const core = await import(new URL("../../../src/index.ts", import.meta.url).href);
const { loadOf } = await import(new URL("../../../editor/src/load.ts", import.meta.url).href);
const { readModels } = await import(new URL("../../../src/models/index.ts", import.meta.url).href);
const { joinRoads } = await import(new URL("../../../src/project/index.ts", import.meta.url).href);
/** The same structures with the junctions of their roads, as the program shows them. */
export function joined(structures, kits) { const byId = new Map(kits.map((k) => [k.id, core.prepareKit(k)])), is = (s) => byId.get(s.kit)?.road, mine = structures.filter(is), list = joinRoads(mine.map((s) => core.createPlacement(byId.get(s.kit), s.shape, { seed: s.seed, params: s.params })), [...byId.values()]), shapes = new Map(mine.map((s, i) => [s, list[i].shape])); return structures.map((s) => (shapes.has(s) ? { ...s, shape: shapes.get(s) } : s)); }
import { readFileSync } from "node:fs";
export const models = readModels(new Uint8Array(readFileSync(new URL("../../../models/local/models.glb", import.meta.url))));
export function valid(kit) { const r = core.validateKit(kit); if (!r.ok) { console.log(kit.id, r.errors.length, "mistakes"); for (const e of r.errors.slice(0, 6)) console.log("  ", e.path, e.message); } return r.ok; }
// What the program itself draws: models from the file, everything else from its own small library.
const { createPartLibrary } = await import(new URL("../../../src/parts/index.ts", import.meta.url).href); const library = createPartLibrary({ models, look: "game" });
const tri = new Map();
export function cost(kit, shape, params, seed = 5) {
  const l = core.generate(kit, shape, { seed, params }); let pieces = 0, triangles = l.stats.triangles; const missing = new Set();
  for (const p of l.parts) { const d = kit.parts[p.part], k = d.mesh + (d.options?.variant ?? 0); if (!tri.has(k)) { const m = models.has(d.mesh) ? models.build(d) : library.build(d); tri.set(k, m ? m.indices.length / 3 : 12); if (!m) missing.add(d.mesh); } pieces += p.count; triangles += tri.get(k) * p.count; }
  return { pieces, draws: loadOf(l, 0).draws, triangles: Math.round(triangles), surfaces: l.stats.triangles, missing: [...missing], warnings: l.warnings.map((w) => `${w.code} ${w.node} ${w.message} x${w.count}`) };
}
if (process.argv[1].endsWith("check.mjs")) {
  const { stadthaus } = await import("./stadthaus.mjs");
  if (valid(stadthaus)) for (const [size, params] of [[[7, 14, 10], {}], [[7, 14, 10], { style: "slate", ground: "shop" }], [[14, 16, 11], { roof: "side", floors: 4, ornament: "rich", left: "windows", right: "windows", dormers: 3 }]]) console.log(JSON.stringify(cost(stadthaus, { type: "spot", position: [0, 0, 0], angle: 0, size }, params)));
}

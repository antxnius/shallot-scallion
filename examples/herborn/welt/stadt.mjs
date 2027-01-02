// The whole town: the finished market and the parts of the helpers. PARTS=rathaus,kirche takes only some of them.
import * as markt from "./markt.mjs"; import { existsSync } from "node:fs";
const ALL = ["rathaus", "kirche", "schloss", "bahnhof", "gruenderzeit", "viertel", "strassen"], want = process.env.PARTS?.split(",") ?? ALL;
const parts = []; for (const n of want) if (existsSync(new URL(`./${n}.mjs`, import.meta.url))) parts.push([n, await import(`./${n}.mjs`)]); else console.log("missing part", n);
// A building belongs to one part only.
const owner = new Map(); for (const [n, m] of parts) for (const c of m.covers ?? []) { if (owner.has(c)) console.log(`building ${c} is built by ${owner.get(c)} and ${n}`); owner.set(c, n); }
const gone = new Set(parts.flatMap(([, m]) => m.replaces ?? [])), names = new Set(markt.structures.map((s) => s.name)); for (const g of gone) if (!names.has(g)) console.log("to replace, but not in the market:", g);
const byId = new Map(); for (const [n, m] of [["markt", markt], ...parts]) for (const k of m.kits) { const had = byId.get(k.id); if (!had) byId.set(k.id, [k, n]); else if (JSON.stringify(had[0]) !== JSON.stringify(k)) { const same = JSON.stringify({ ...had[0], solid: 0 }) === JSON.stringify({ ...k, solid: 0 }); if (!same) console.log(`kit ${k.id} differs between ${had[1]} and ${n}, the first one is used`); } }
export const kits = [...byId.values()].map(([k]) => k), structures = [...markt.structures.filter((s) => !gone.has(s.name)), ...parts.flatMap(([, m]) => m.structures)];
export const hole = markt.hole;

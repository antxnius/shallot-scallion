// overlap.mjs NAME [min] : which structures stand inside one another? Ground plans as the kits really build them (with jetties), in metres.
const m = await import(`./${process.argv[2] ?? "markt"}.mjs`), min = Number(process.argv[3] ?? 0.03);
import { plan, depth } from "./plan.mjs";
const houses = m.structures.filter((s) => s.shape.type === "spot" && (/^(old-town|distant|modern|town-street|flat)/.test(s.kit)||s.kit==="historic-villa"||/office|hall|villa/.test(s.kit))), out = [];
for (let i = 0; i < houses.length; i++) for (let j = i + 1; j < houses.length; j++) { const [d] = depth(plan(houses[i]), plan(houses[j])); if (d > min) out.push([d, houses[i].name, houses[j].name]); }
out.sort((a, b) => b[0] - a[0]); console.log(`${houses.length} Häuser, ${out.length} Paare ineinander (mehr als ${min} m), davon über 1 m: ${out.filter((o) => o[0] > 1).length}, über 0,3 m: ${out.filter((o) => o[0] > 0.3).length}`);
for (const [d, a, b] of out.slice(0, 90)) console.log("  " + d.toFixed(2), a, "|", b);

// gang-ost-overlap.mjs NAME [min] : like overlap.mjs, for every building with a ground plan of its own (town hall, church, school, gates, farm): which stand inside one another? Ground plans as the kits really build them (with jetties), in metres.
const m = await import(`./${process.argv[2] ?? "markt"}.mjs`), min = Number(process.argv[3] ?? 0.03);
import { plan, depth } from "./plan.mjs";
const houses = m.structures.filter((s) => s.shape.type === "spot" && /house|hall|church|turret|town-tower|stone-range/.test(s.kit)), out = [];
/** "Schloss, Nordbau" and "Schloss, Südbau" are parts of one building and may reach into one another. */
const own = (s) => /^(.+?), /.exec(s.name ?? "")?.[1];
for (let i = 0; i < houses.length; i++) for (let j = i + 1; j < houses.length; j++) { if (own(houses[i]) && own(houses[i]) === own(houses[j])) continue; const [d] = depth(plan(houses[i]), plan(houses[j])); if (d > min) out.push([d, houses[i].name, houses[j].name]); }
out.sort((a, b) => b[0] - a[0]); console.log(`${houses.length} Häuser, ${out.length} Paare ineinander (mehr als ${min} m), davon über 1 m: ${out.filter((o) => o[0] > 1).length}, über 0,3 m: ${out.filter((o) => o[0] > 0.3).length}`);
for (const [d, a, b] of out.slice(0, 90)) console.log("  " + d.toFixed(2), a, "|", b);

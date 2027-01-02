// Round 3, step 7 (third walk of the critics): node runde3-7.mjs reads fern-/viertel-vor-runde3-3.json and writes fern.json and viertel.json.
import { readFileSync, writeFileSync } from "node:fs";
const read = (n) => JSON.parse(readFileSync(new URL(n, import.meta.url), "utf8")), F = read("./fern-vor-runde3-3.json"), V = read("./viertel-vor-runde3-3.json");
const fern = (n) => F.find((s) => s.name === n), vier = (n, kit) => V.structures.find((s) => s.name === n && (!kit || s.kit === kit)), set = (s, p) => Object.assign(s.params, p);
// The wing of the Hohe Schule: timber down to the ground, two storeys under a steep roof, its front to the yard.
set(fern("Haus 286"), { floors: 2, pitch: 49, wall: "white", wood: "red", doorSide: 2, axes0: 4, axes1: 2, axes2: 5, axes3: 2, free3: 0.29, ground: "door", door: 0.55, paint: "green", dormers: 3, ornament: "crosses", gable: "timber", base: "rubble", bay: 1.2, from: 0 });
// It ends where the corner tower begins, as on the official plan: nothing stands in one another.
Object.assign(fern("Haus 286").shape, { position: [-41.05, 0, 52.87], size: [12.4, 11.83, 8.9] });
// Free towers on a tiny ground plan: stairs, hoses, lifts. One narrow window for each storey on two opposite sides, a door, the rest is wall.
const TOWERS = { "Haus 606": { front: 3, second: "stone", above: 3 }, "Haus 177": { front: 0 }, "Haus 1166": { front: 1 }, "Haus 577": { front: 3, above: 3 } };
for (const [n, p] of Object.entries(TOWERS)) { const s = vier(n); set(s, { windows: "single", windowHeight: 0.75, sill: 1.3, bay: 9, ground: "door", few: 0, accent: "top", above: 2, balconies: false, ...p }); { const back = 2 ** ((s.params.front + 2) % 4); s.params.closed = 15 - 2 ** s.params.front - back; s.params.closedGround = back; } if (s.params.second === s.params.wall || !p.second) s.params.second = s.params.wall === "sand" ? "stone" : "grey"; }
// The large hall: a hall, not a house.
{ const s = vier("Haus 444"); s.kit = "factory-hall"; s.params = { roof: "gable", rise: 2.5, covering: "sheet", wall: "cream", piers: true, bay: 6.2, winWidth: 3.6, winHeight: 1.3, sill: 5.4, lines: 1, trim: "anthracite", gates: 3, gateWidth: 3.6, gatePaint: "grey", skylights: true, overhang: 0.25 }; }
// A strip of timber between two plastered parts of the same house.
set(vier("Haus 1204"), { walls: "plaster", gable: "slate", bay: 2.95, axis: 2.95 });
writeFileSync(new URL("./fern.json", import.meta.url), JSON.stringify(F)); writeFileSync(new URL("./viertel.json", import.meta.url), JSON.stringify(V));

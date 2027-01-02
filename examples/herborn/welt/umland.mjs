// What lies around the town wall: roads out, fields, orchards, a farm, a pond and the wood that closes the view. All on flat ground, every line with few points.
import * as strassen from "./strassen.mjs"; import { line, area, meadow, trees, single, bushes, reeds, grass, hedge, bench, bed, yard, house, spot, structures, kits } from "./anlegen.mjs";
const R = (v) => Math.round(v * 10) / 10;

const C = [-20, -10], polar = (r, a) => [R(C[0] + r * Math.cos((a * Math.PI) / 180)), R(C[1] + r * Math.sin((a * Math.PI) / 180))], far = ([x, z]) => Math.hypot(x - C[0], z - C[1]);

// ---- roads: see strassen.mjs and strassen-linien.json ----
structures.push(...strassen.structures); kits.push(...strassen.kits);
await import("./gaerten.mjs");

// ---- the wood: a closed ring. Its edge is a line with bays and headlands, real trees stand behind it, and far out only crowns, which nobody sees from below ----
/** How far the wood stays away, by direction: 0 is east, 90 south. Uneven on purpose. */
const RIM = [[0, 196], [14, 178], [30, 204], [43, 214], [56, 192], [66, 180], [80, 183], [93, 196], [107, 210], [119, 196], [131, 178], [145, 200], [157, 216], [169, 200], [180, 178], [194, 194], [206, 208], [218, 192], [230, 180], [244, 182], [258, 188], [272, 204], [284, 212], [296, 196], [307, 178], [320, 192], [333, 206], [345, 186], [360, 196]];
const edge = (a) => { const w = ((a % 360) + 360) % 360, i = RIM.findIndex(([q]) => q > w), [p, q] = [RIM[i - 1], RIM[i]], t = (w - p[0]) / (q[0] - p[0]); return p[1] + (q[1] - p[1]) * t * t * (3 - 2 * t); };
const angleOf = ([x, z]) => (Math.atan2(z - C[1], x - C[0]) * 180) / Math.PI, toward = (a, near) => a + 360 * Math.round((near - a) / 360);
const arc = (r, a, b, step) => { const n = Math.max(1, Math.round(Math.abs(b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => { const w = a + ((b - a) * i) / n; return polar(typeof r === "function" ? r(w) : r, w); }); };
const curve = (p) => { const q = []; for (let i = 0; i + 1 < p.length; i++) { const [a, b, c, d] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]]; for (let k = 0; k < 12; k++) { const t = k / 12; q.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t))); } } return [...q, p.at(-1)]; };
// Each part has one road in its middle. The road turns inside the wood and ends on a clearing, where it has somewhere to go.
const PARTS = [["Ostwald", "Oststraße", -60, 35], ["Südwald", "Südstraße", 35, 155], ["Nordwestwald", "Nordstraße", 155, 300]];
/** Near the clearings and the roads in the wood the simple trees and the mere crowns stay farther out: nobody should stand before them. */
const DEEP = (a) => 262 + 44 * Math.max(...[-13, 75, 240].map((w) => { const d = ((a - w + 540) % 360) - 180; return Math.exp(-((d / 19) ** 2)); }));
/** The clearings: middle and radius. */
export const CLEARING = {};
for (const [name, street, from, to] of PARTS) {
  const middle = (from + to) / 2, way = strassen.middle(street), end = way.at(-1), before = way.at(-9), l0 = Math.hypot(end[0] - before[0], end[1] - before[1]), u = [(end[0] - before[0]) / l0, (end[1] - before[1]) / l0], mid = [end[0] + u[0] * 5, end[1] + u[1] * 5], radius = 12.5; CLEARING[name] = { mid, u };
  /** The open line of this part, k metres further into the wood: the rim, one side of the road, round the clearing, the other side, the rim. */
  const inner = (k, step) => { const d = 6.5 + k, r = radius + k, n = [-u[1], u[0]], sides = [-1, 1].map((s) => { const out = []; for (let i = 0; i < way.length - 1; i += 1) { const p = way[i], q = way[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, at = [p[0] - ((q[1] - p[1]) / l) * d * s, p[1] + ((q[0] - p[0]) / l) * d * s]; if (far(at) < edge(angleOf(at)) + k) { out.length = 0; continue; } if (Math.hypot(at[0] - mid[0], at[1] - mid[1]) < r + 1.5) break; if (!out.length || Math.hypot(at[0] - out.at(-1)[0], at[1] - out.at(-1)[1]) > 13) out.push(at); } return out; });
    const [aL, aR] = [-1, 1].map((s) => toward(angleOf(sides[s < 0 ? 0 : 1][0]), middle) + (s * 3 * 57.3) / 190), round = [-118, -72, -26, 26, 72, 118].map((w) => { const f = (w * Math.PI) / 180; return [mid[0] + r * (Math.cos(f) * u[0] + Math.sin(f) * n[0]), mid[1] + r * (Math.cos(f) * u[1] + Math.sin(f) * n[1])]; });
    return [...arc((w) => edge(w) + k, from, aL, step), ...sides[0], ...round, ...sides[1].reverse(), ...arc((w) => edge(w) + k, aR, to, step)].map((p) => p.map(R)); };
  line("light-wood-edge", name + ", Waldrand", inner(0, 11).reverse(), { spacing: 8, firs: 0.05, grass: 0.6, bushes: 0.7 }, { smooth: true });
  // The parts reach a little into one another, so that no bare lane stays between them.
  const lap = (r, s) => (s * 3 * 57.3) / r, closed = (list) => [polar(edge(from) + 6, from + lap(190, -1)), ...list.slice(1, -1), polar(edge(to) + 6, to + lap(190, 1))];
  area("light-wood", name, [...closed(inner(6, 13)), ...arc(DEEP, to + lap(262, 1), from + lap(262, -1), 14)], { room: 78, firs: 0.1, bushes: 0, under: 0.65, closed: 0.85 });
}
const ring = (name, cuts, r0, r1, step, params) => cuts.forEach((from, i) => { const to = cuts[i + 1] ?? cuts[0] + 360, lap = (r, w, s) => (s * 4 * 57.3) / (typeof r === "function" ? r(w) : r); area("light-wood", `${name} ${i + 1}`, [...arc(r0, from + lap(r0, from, -1), to + lap(r0, to, 1), step), ...arc(r1, to + lap(r1, to, 1), from + lap(r1, from, -1), step)], params); });
ring("Tiefer Wald", [-20, 100, 220], (w) => DEEP(w) - 13, (w) => DEEP(w) + 20, 11, { room: 172, size: 1.2, firs: 0.1, bushes: 0, under: 0.14, closed: 0.9 });
// The leaves grow larger from ring to ring, so that no border shows from above: the first crowns are as fine as the trees before them.
ring("Waldkronen", [10, 130, 250], (w) => DEEP(w) + 14, 362, 11, { kind: "tops", size: 1.15, firs: 0.1, fine: true, curtain: true });
ring("Waldkronen außen", [70, 190, 310], 346, 514, 12, { kind: "tops", size: 1.8, room: 50, firs: 0.1 });
// Farther out larger crowns. The camera can go 571 m from the middle to every side: also from there the wood reaches on into the haze.
const outer = (w) => 571 / Math.max(Math.abs(Math.cos((w * Math.PI) / 180)), Math.abs(Math.sin((w * Math.PI) / 180))) + 105;
ring("Ferne Waldkronen", [-50, 70, 190], 498, (w) => outer(w) + 12 * Math.sin(w / 5.3), 6, { kind: "tops", size: 2, room: 92, firs: 0.1 });
ring("Waldkronen am Horizont", [-20, 100, 220], (w) => outer(w) - 36, (w) => outer(w) + 190 + 20 * Math.sin(w / 4.1), 6, { kind: "tops", size: 2, room: 170, firs: 0.1 });
// The program opens a place with its middle in view and lets a walk begin nine metres before it. This last ring decides where that middle is: a walk begins
// on the market, with the fountain and the town hall before the eye.
const MIDDLE = [5.1, -20.4];
[0, 60, 120, 180, 240, 300].forEach((a, i) => area("light-wood", `Wald am Horizont ${i + 1}`, [...arc((w) => outer(w) + 120, a - 0.3, a + 60.3, 6), ...arc(1850, a + 60, a, 6).map(([x, z]) => [x - C[0] + MIDDLE[0], z - C[1] + MIDDLE[1]])], { kind: "far", size: 2 }));

// The clearings at the ends of the roads: a place for timber, a hut in the wood, a place to rest.
const at = ([name, along, across]) => { const { mid, u } = CLEARING[name]; return [mid[0] + u[0] * along - u[1] * across, mid[1] + u[1] * along + u[0] * across]; }, heading = (name) => { const { u } = CLEARING[name]; return (Math.atan2(-u[0], -u[1]) * 180) / Math.PI; };
/** The last metres of the road open like a funnel into the place. `points` is its far side, from left to right seen from the road. */
const place = (label, name, points) => { const [, street] = PARTS.find(([q]) => q === name), { breite } = strassen.roads.find((r) => r.name === street), way = strassen.middle(street).slice(-11, -1);
  const side = (s, less) => way.map((p, i) => { const q = way[i + 1] ?? strassen.middle(street).at(-1), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, t = i / (way.length - 1), h = breite / 2 - 0.2 + (5.6 - breite / 2) * t * t * (3 - 2 * t) - less; return [p[0] - ((q[1] - p[1]) / l) * h * s, p[1] + ((q[0] - p[0]) / l) * h * s, h]; }).filter((p, i) => (less ? p[2] > breite / 2 + 0.15 : i % 3 === 0)).map(([x, z]) => [x, z]);
  const far = (less) => points.map(([a, b]) => at([name, a - (a > 0 ? less : 0), b - Math.sign(b) * less]));
  yard(label, [...side(-1, 0), ...far(0), ...side(1, 0).reverse()], 1.2, 1.2, 0.045);
  // The soft edge lets the rim of the road show through as a fine line, so a piece without one lies over it.
  yard(`${label}, Mitte`, [...side(-1, 1.25), ...far(1.25), ...side(1, 1.25).reverse()], 1.2, 0, 0.048); }, pile = (name, along, across, turn, size, params) => spot("wood-pile", "Holzstapel", at([name, along, across]), heading(name) + turn, size, params);
const logs = (name, along, across, turn, size) => spot("light-logs", "Baumstämme", at([name, along, across]), heading(name) + turn, size);
place("Holzplatz", "Ostwald", [[-2, -7], [2, -7.5], [6, -5], [7.4, 1], [4, 6.6], [-2, 7]]);
logs("Ostwald", 5.6, -3.4, 12, [5.4, 1.7, 2.1]); logs("Ostwald", 6.6, 3.4, -14, [5, 1.4, 1.9]); logs("Ostwald", -0.4, 6.4, 82, [4.6, 1.2, 1.7]);
place("Platz an der Waldhütte", "Nordwestwald", [[-2, -6.5], [1, -6.6], [5, -5.5], [5.6, 4], [1, 6.5], [-2, 6.5]]);
house("Waldhütte", at(["Nordwestwald", 5.8, 0]), heading("Nordwestwald"), [7, 5.6, 5], { floors: 1, pitch: 46, style: "timber", from: 0, wall: "sand", axes0: 2, axes1: 1, axes2: 1, axes3: 1, gable: "timber", ground: "door", door: 0.5, paint: "green", attic: 1 }); pile("Nordwestwald", 2.2, 7.4, -84, [3, 1.3, 0.5], { cover: true }); bench(at(["Nordwestwald", 0, -6.8]), heading("Nordwestwald") + 80);
place("Rastplatz im Wald", "Südwald", [[-2, -6.8], [1, -7], [6, -5.4], [7.6, 0], [6, 5.4], [1, 7], [-2, 6.8]]);
single("Alte Kastanie am Rastplatz", [at(["Südwald", 2.5, 0])], "old", { size: 0.9, pit: 2.6 }); bench(at(["Südwald", 7, -3.4]), heading("Südwald") + 22); bench(at(["Südwald", 7, 3.4]), heading("Südwald") - 22); bench(at(["Südwald", -1, 7.2]), heading("Südwald") - 88);

single("Einzelne Bäume vor dem Wald 2", [[-188, 62], [-176, 8], [-186, -62], [-132, -85.5], [-93.5, -102]], "maple"); single("Einzelne Bäume vor dem Wald 3", [[-136, -142], [60, -164], [112, -138], [152, -104]], "lime", { fine: false });

// ---- along the roads ----
trees("Linden am Nordtor", [[-26.5, -108], [-29, -127]], "lime", { fine: true, spacing: 9.5, loose: 0.6 }); trees("Linden an der Nordstraße", [[-40, -147], [-58.5, -162]], "lime", { fine: true, spacing: 10.5, loose: 0.6, others: 0.15 }); trees("Linden an der Oststraße", [[114, -86], [127, -86.6], [141, -86]], "lime", { fine: true, spacing: 10.5, loose: 0.6, others: 0.15 }); trees("Linden am Südtor", [[75.5, 57.5], [88, 77]], "lime", { fine: true, spacing: 10.5, loose: 0.5 }); trees("Linden an der Südstraße", [[90.5, 99], [89, 115], [75, 138]], "lime", { fine: true, spacing: 10.5, loose: 0.6, others: 0.15 });

// ---- north: fields between the path and the wood, and a farm ----
const GRAIN = { gap: 1.1, apart: 1.2, size: 1.2, ridge: 0.05, rim: true }, ROOTS = { gap: 1.05, ridge: 0.13, rim: true }, PLOUGHED = { gap: 1, ridge: 0.14, rim: true };
bed("Kornfeld", [[-11, -128.6], [8, -128.8], [36.5, -127.6]], 21, "grain", GRAIN); bed("Kartoffelacker", [[38, -127.2], [46, -126.6], [53.5, -125.6]], 20, "potato", { ...ROOTS, apart: 1.4 });
hedge("Hecke am Kornfeld", [[-25.5, -142], [-8, -141], [14, -141.6], [38, -139.6], [56.5, -138]], 1.5); bushes("Sträucher in der Hecke am Kornfeld", [[-24, -142], [14, -141.6], [55, -138]], { spacing: 6.5, loose: 0.5, gaps: 0.25, size: 1.1 }); 
bed("Acker an der Nordstraße", [[-104, -135.4], [-87, -141.4], [-68, -147.4]], 15, "none", PLOUGHED); hedge("Hecke an der Nordstraße", [[-117, -140], [-104, -144.5], [-86, -151.5], [-66, -159]], 1.4); 
// The yard reaches from the path to the walls of the three buildings; its edge runs under them.
yard("Hof", [[69.6, -112.1], [75, -110.5], [82.4, -107.4], [89.2, -103.2], [93.6, -100.2], [96, -102.6], [100, -111], [98, -119], [95, -128], [80.6, -124.6], [77.4, -131], [70.4, -133.6], [70.5, -128], [71, -118]], 1, 1.2, 0.055);
spot("wood-pile", "Brennholz am Schuppen", [97.67, -109.97], -66, [1.9, 1.4, 0.5], { cover: true }); bed("Blumen am Bauernhaus 1", [[75.2, -122.8], [73.6, -126.3]], 0.9, "flowers", { kerb: true, ridge: 0.05 }); bed("Blumen am Bauernhaus 2", [[72.3, -129.4], [70.6, -133.1]], 0.9, "flowers", { kerb: true, ridge: 0.05 }); line("post-and-rail-fence", "Zaun am Hof", [[95, -133.1], [106, -127.6], [108, -113.6], [98.5, -101.4]], {});
house("Bauernhaus", [68.5, -126], 114, [13, 10.4, 8.4], { floors: 2, pitch: 50, style: "timber", from: 0, axes0: 5, axes1: 2, axes2: 2, axes3: 2, gable: "timber", ground: "door", door: 0.5, paint: "green", ornament: "struts", attic: 2 });
house("Scheune", [86.2, -130.5], 24, [17, 10.2, 9], { floors: 2, pitch: 48, style: "timber", from: 1, wall: "sand", axes0: 3, axes1: 2, axes2: 3, axes3: 2, gable: "timber", ground: "barn", door: 0.3, paint: "brown", chimney: false, attic: 0 });
house("Schuppen", [99, -114], -66, [9, 5.6, 5], { floors: 1, pitch: 42, style: "plaster", wall: "sand", axes0: 1, axes1: 1, axes2: 2, axes3: 1, ground: "barn", door: 0.5, paint: "brown", chimney: false, attic: 0 });
bench([82.7, -114.2], -130); hedge("Hecke am Bauerngarten", [[66.5, -115.5], [58.5, -119], [55.5, -130]], 1.1); bed("Bauerngarten 1", [[65.8, -117.6], [60.6, -120]], 2.2, "flowers"); bed("Bauerngarten 2", [[61.4, -123], [59, -129.4]], 2.4, "mixed"); single("Apfelbäume am Hof", [[61, -137], [70, -143], [80, -141]], "low");

// Where an earth path leaves a gravel road, the gravel runs out over the first metres of the path.
const mouth = (name, x, z, dx, dz, l = 6) => area("ground-surface", name, [[-2.6, -2], [l * 0.55, -1.9], [l, -0.9], [l, 0.9], [l * 0.55, 1.9], [-2.6, 2]].map(([a, b]) => [x + dx * a - dz * b, z + dz * a + dx * b]), { kind: "gravel", lift: 0.05, bright: 1.22, soft: 1.2 });
mouth("Kies am Kirchweg", -151, -14.2, -0.96, -0.28, 4); mouth("Kies an der Nordstraße 1", -13.3, -114.8, 1, 0.04); mouth("Kies an der Nordstraße 2", -32.5, -138.3, -1, -0.04); mouth("Kies an der Oststraße 1", 105.6, -82.7, -0.57, -0.82); mouth("Kies an der Oststraße 2", 109.3, -74, 0.25, 0.97); mouth("Kies an der Südstraße 1", 85.5, 97.9, 0.56, -0.83); mouth("Kies an der Südstraße 2", 61.6, 125.7, -1, 0.03);

// ---- east: orchard and pasture on both sides of the path ----
[[93, -32, 32], [104, -47, 42], [130, -44, 46], [141, -36, 20]].forEach(([x, a, b], i) => trees(`Obstwiese Ost ${i + 1}`, [[x, a], [x + 1.5, (a + b) / 2], [x, b]], "low", { spacing: 9.5, loose: 1.8, gaps: 0.12, others: 0.15 })); 
bushes("Sträucher an der Ostmauer", [[85, 20], [81.5, 31]], { spacing: 1.7, loose: 0.8, size: 1.2 }); bushes("Sträucher am Ostturm", [[86.6, -8], [87.4, -18]], { spacing: 1.8, loose: 0.9, size: 1.2 }); bench([117, -12], 90); bed("Acker im Südosten", [[119.5, 68], [110.5, 83.5], [99, 99.5]], 15, "none", PLOUGHED); hedge("Hecke am Südostacker", [[128, 72], [119.5, 88], [107.5, 105], [99, 112]], 1.3);

// ---- south: a pasture with its fence, fields behind the path ----
line("post-and-rail-fence", "Koppel", [[-58, 95], [-12, 83], [34, 84], [38, 118], [-54, 119]], {}, { closed: true }); bushes("Sträucher am Zaun", [[-61, 99], [-59.5, 110]], { spacing: 1.7, loose: 0.9, size: 1.2 });
bed("Kornfeld im Süden", [[-21, 141.5], [-2, 142], [24, 141.1]], 24, "grain", GRAIN); bed("Acker im Süden", [[-58, 140], [-40, 141], [-22.6, 141.4]], 24, "none", PLOUGHED); bed("Rübenfeld im Süden", [[25.6, 141.9], [35, 141], [44, 139.3]], 20.6, "beet", { ...ROOTS, apart: 1.25 }); bed("Kornfeld im Südwesten", [[-98, 134.4], [-78, 137.6], [-59.6, 139.2]], 19, "grain", GRAIN);
hedge("Hecke am Südfeld", [[-121, 141], [-100, 147.5], [-58, 153.4], [-20, 156], [14, 155.6], [44, 151]], 1.5); bushes("Sträucher in der Hecke am Südfeld", [[-119, 141.8], [-100, 147.5], [-58, 153.4], [-20, 156], [14, 155.6], [43, 151.2]], { spacing: 7.5, loose: 0.5, gaps: 0.25, size: 1.1 }); 
bench([2, 124.6], 0); 

// ---- west: orchard, meadows, a pond with reeds ----
[-162, -172.5].forEach((x, i) => trees(`Obstwiese West ${i + 1}`, [[x, -4], [x + 1, 28], [x + 3, 60]], "low", { spacing: 9.5, loose: 1.8, gaps: 0.12, others: 0.15 })); 
bushes("Sträucher an der Westmauer", [[-131.4, 26], [-129.8, 38]], { spacing: 1.7, loose: 0.9, size: 1.2 }); 
/** The pond: points on an uneven outline, k metres further out. The bank is wide where the path reaches the water. */
const pond = (k) => Array.from({ length: 28 }, (_, i) => { const w = (i * Math.PI) / 14, r = 1 + 0.16 * Math.sin(2 * w + 0.6) + 0.1 * Math.sin(3 * w + 2) + 0.05 * Math.sin(5 * w); return [-113 + (16 * r + k) * Math.cos(w), -95 + (10 * r + k) * Math.sin(w)]; });
// Bank and water both have a soft edge: then the program always draws the water on top, also from far away.
area("ground-surface", "Teichufer", pond(3), { kind: "earth", lift: 0.012, bright: 0.75, soft: 2.6 }); area("ground-surface", "Teich", pond(0.5), { kind: "water", lift: 0.04, soft: 0.7 }); area("ground-surface", "Platz am Teich", Array.from({ length: 14 }, (_, i) => { const w = (i * Math.PI) / 7, r = 1 + 0.07 * Math.sin(3 * w + 1); return [-111.8 + 6.3 * r * Math.cos(w), -81.6 + 3.2 * r * Math.sin(w)]; }), { kind: "gravel", lift: 0.055, soft: 1 });
// Reeds stand in thick clumps with open water between them, grass all around the bank except at the place with the bench.
const shore = pond(0.2), bank = pond(1.7); for (const [i, [a, b]] of [[9, 12], [14, 18], [20, 23], [25, 28]].entries()) reeds(`Schilf am Teich ${i + 1}`, [...shore, ...shore].slice(a, b), { spacing: 0.6, loose: 0.9, gaps: 0.1, size: 0.95 + 0.1 * (i % 2) }); grass("Ufergras am Teich", [...bank, ...bank].slice(9, 34), { spacing: 0.75, loose: 0.8, size: 1.3 });
bushes("Sträucher am Teich", [[-132.4, -99], [-131.6, -91]], { kind: "mixed", spacing: 1.7, loose: 0.9, size: 1.2 }); bench([-109.4, -80.4], 180); 
single("Alte Bäume vor der Stadt", [[38, -104], [83.6, -113.4], [112, -106], [126, -96], [146, 18], [138, 58], [121, 68], [101, 60], [96, 150], [23, 109], [8, 97], [-40, 107], [-113, 107], [-122, 128], [-140, 84], [-137, 64], [-168, -26], [-170, -50], [-152, -112], [-82, -112], [-66, -106]], "old"); 

// ---- meadows: every piece reaches from one way, wall or wood to the next, so that no bare lawn stays between them ----
const MOWN = { tall: 0.12, flowers: 0.25, size: 1, soft: 5, falloff: 0 }, HAY = { ...MOWN, lawn: "hay", tall: 0.55, flowers: 0.25, size: 1.1, soft: 7 }, WILD = { ...MOWN, lawn: "wild", tall: 0.5, flowers: 0.35, size: 1.15, soft: 7 };
// Between the town wall and the ring of paths.
meadow("Wiese vor dem Nordtor", [[-14, -99.5], [20, -98], [47, -90.5], [76, -65.5], [102, -82.5], [93, -97], [81, -105], [68, -108], [-14, -111.5]], 15, MOWN);
meadow("Obstwiese im Osten", [[82, -61.5], [105.5, -76.5], [118.5, -28], [117.8, 15], [113, 52], [87, 94], [84, 76], [66, 51], [77, 33], [85, 2], [86, -30]], 15, { ...MOWN, flowers: 0.4 });
meadow("Wiese an der Südstraße", [[48, 66], [62, 57], [71, 66], [78, 84], [78.5, 102], [68, 122.5], [44, 123.5], [41, 86]], 19, { ...HAY, flowers: 0.35 });
meadow("Wiese vor der Südmauer", [[39, 67], [39, 123.5], [-62, 122.5], [-114, 109], [-129, 94.5], [-117, 95], [-84, 97], [-62, 87], [-30, 75], [6, 77]], 15, MOWN);
meadow("Heuwiese im Westen", [[-131.5, -5.5], [-152, -12], [-153.5, 10], [-140.5, 52], [-131, 88], [-119, 90], [-128, 50], [-133, 5]], 19, HAY);
meadow("Wiese vor der Nordmauer", [[-20.5, -99], [-21, -116], [-32.5, -135.5], [-60, -136.5], [-130, -114], [-142, -104], [-149.5, -76], [-149.8, -30], [-148, -16.5], [-132, -11.5], [-131, -37], [-105, -57], [-81, -64], [-77, -86], [-51, -97]], 15, { ...MOWN, flowers: 0.35 }, [[[-149, -74.9], [-132, -76.9], [-119, -80.5], ...pond(3.6).filter((_, i) => i > 8 && i % 2 === 1), ...pond(3.6).filter((_, i) => i < 6 && i % 2 === 0), [-104.5, -81], [-107, -77.8], [-113, -77], [-118, -77.8], [-132, -74.3], [-149, -72.5]]]);
// Between the paths and the wood.
meadow("Heuwiese vor dem Wald im Norden", [[-26.5, -142.5], [14, -142.1], [57, -138.8], [61, -141], [63, -169], [79, -180], [37, -216], [-19, -215], [-66, -194], [-50, -169], [-35, -155]], 19, HAY);
meadow("Wiese an der Nordstraße", [[-34.5, -141], [-61, -141.5], [-63, -161.5], [-86, -154.5], [-120, -142.5], [-113, -127], [-128, -121], [-146, -130], [-168, -130], [-135, -157], [-97, -182], [-88, -183], [-66, -171.5], [-47, -156]], 19, HAY);
meadow("Heuwiese im Westen am Wald", [[-154.5, -18], [-154.5, -106], [-134, -122], [-146, -131], [-170, -130], [-203, -104], [-210, -58], [-201, -17]], 19, HAY);
meadow("Obstwiese im Westen", [[-157.5, -10], [-201, -11], [-217, 32], [-213, 80], [-178, 112], [-136, 132], [-101.5, 131.5], [-100.5, 123], [-80, 126], [-66, 127], [-76, 124.8], [-100, 118.8], [-128, 112.5], [-146, 54], [-158.5, 12]], 15, { ...MOWN, flowers: 0.35 });
meadow("Waldwiese im Süden", [[-121, 141.5], [-100, 148], [-58, 153.9], [-20, 156.5], [14, 156], [44.5, 151.4], [34, 177], [24, 173], [-20, 189], [-68, 195], [-109, 171], [-133, 138]], 19, WILD);
meadow("Waldwiese im Südosten", [[85, 106.5], [97, 101.5], [99.5, 114], [109.5, 106.5], [121, 89.5], [130, 73], [152, 86], [152, 110], [117, 146], [64, 157], [52, 177], [47, 172], [62, 146]], 19, WILD);
meadow("Heuwiese im Osten", [[113, -74], [146, -74], [163, -66], [168, -54], [170, -30], [160, 28], [163, 68], [153, 84], [131, 70], [124, 62], [120.5, 54], [124.5, -26]], 19, HAY);
meadow("Waldwiese im Nordosten", [[111, -85], [148, -83.5], [165, -77], [150, -122], [109, -148], [82, -175], [66, -169], [62, -144], [70, -146], [98, -138], [110, -128], [110, -112], [103, -101]], 19, WILD);

// ---- inside the old town: lanterns beside the streets, a place to sit on the Kornmarkt ----
const lanterns = (street, points) => line("light-lamps", "Laternen " + street, points, { kind: "old", at: "points", tall: 3.7, back: 0, lift: 0.02 });
lanterns("Hauptstraße Nord", [[-20.2, -82.5], [-7.2, -66.6]]); lanterns("Bahnhofstraße", [[38.7, -37.3], [60.6, -48.4]]); lanterns("Hauptstraße Süd", [[31.9, 9.2], [46, 17.2], [48.3, 37.4]]); lanterns("Kornmarkt", [[-7.7, 28.8], [9.5, 30], [13.9, 39.4]]);
lanterns("Schuhmarkt", [[-45, -19.6], [-57.6, -36.2]]); lanterns("Mühlgasse", [[-47.8, -43], [-50, -3.4]]); lanterns("Schulhofstraße", [[-24.8, 19.6], [-51.6, 21.8]]);
// Kornmarkt, Schuhmarkt and Mühlgasse: slabs in front of the houses and a gutter of setts beside them, as on the market.
const gutters = (name, points, wide = 1.3) => line("pavement-gutter", "Gehweg " + name, points, { wide, drains: 11, dirt: 0, ends: true });
gutters("am Kornmarkt, Westseite", [[-3.3, 46], [-5.9, 38.6], [-7.7, 31.6], [-9.3, 26.8], [-10.4, 17.9]]); // The east side runs on over the mouth of the lane. The slabs reach a little under the houses, which do not stand in one line.
gutters("am Kornmarkt, Ostseite", [[1.3, 9.9], [3.3, 17.3], [5.9, 26.1], [8.6, 29.4], [12.1, 36.6], [17.3, 47]], 1.6);
gutters("an der Mühlgasse", [[-50.2, 6.2], [-50.6, -0.8], [-51.5, -8.6], [-53, -19.2], [-54.1, -29]]);
single("Linde am Kornmarkt", [[-1.2, 21.5]], "lime", { size: 0.85, pit: 2.2 }); bench([-3.1, 22.4], 75); bench([0.8, 20.8], 255); single("Linde am Schuhmarkt", [[-47.4, -15]], "lime", { size: 0.8, pit: 2.2 }); bench([-47, -13], 0);
single("Baum am Kornmarkt Süd", [[11.2, 43.8]], "lime", { size: 0.8, pit: 2.2 }); bench([9.4, 43.8], -90);
const used = new Set(structures.map((s) => s.kit)), own = kits.filter((k) => used.has(k.id)); export { structures, own as kits };

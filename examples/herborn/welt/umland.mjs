// What lies around the town wall: roads out, fields, orchards, a farm, a pond and the belt of wood that closes the view. All on flat ground, every line with few points.
import { readFileSync } from "node:fs"; import { builtinKits } from "../../../src/kits/index.ts"; import * as land from "./boden.mjs"; import { fern } from "./fern.mjs";
const R = (v) => Math.round(v * 10) / 10, P = (points) => points.map(([x, z]) => [x, 0, z]), out = []; let seed = 1;
const line = (kit, name, points, params = {}, more = {}) => out.push({ kit, name, seed: seed++, shape: { type: "line", closed: false, points: P(points), ...more }, params });
const area = (kit, name, points, params = {}) => out.push({ kit, name, seed: seed++, shape: { type: "area", points: P(points) }, params });
const spot = (kit, name, [x, z], angle, size, params = {}) => out.push({ kit, name, seed: seed++, shape: { type: "spot", position: [x, 0, z], angle, size }, params });
const rect = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];

// ---- roads: the middle lines also serve the road kits to come ----
export const roads = JSON.parse(readFileSync(new URL("./strassen-linien.json", import.meta.url), "utf8"));
// Inside the wall the paving is the street. Field paths first: where they meet a road, the road lies on top.
for (const art of ["feldweg", "kies"]) for (const r of roads.filter((q) => q.art === art)) line("park-path", r.name, r.punkte, { wide: r.breite, lift: art === "kies" ? 0.05 : 0.04 }, { smooth: r.weich });

// ---- the belt of wood ----
const C = [-20, -10], polar = (r, a) => { const w = (a * Math.PI) / 180, k = r + 9 * Math.sin(2 * w + 1) + 5 * Math.sin(5 * w + 2) + 2.5 * Math.sin(3 * w + r); return [R(C[0] + k * Math.cos(w)), R(C[1] + k * Math.sin(w))]; };
/** A line around the town from one angle to the other (0 east, 90 south), a point about every 20 degrees. */
const arc = (r, a, b) => { const n = Math.max(2, Math.round((b - a) / 20)); return Array.from({ length: n + 1 }, (_, i) => polar(r, a + ((b - a) * i) / n)); };
/** The roads as fine points, to leave a gap in a row where one passes. */
const curve = (p) => { const q = []; for (let i = 0; i + 1 < p.length; i++) { const [a, b, c, d] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]]; for (let k = 0; k < 24; k++) { const t = k / 24; q.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t))); } } return q; };
const ways = roads.filter((r) => r.art !== "pflaster").flatMap((r) => curve(r.punkte)), clear = ([x, z], d) => ways.every(([u, v]) => Math.hypot(u - x, v - z) > d);
function row(name, r, d, put) { const ok = Array.from({ length: 360 }, (_, a) => clear(polar(r, a), d)); const from = ok.findIndex((v, a) => v && !ok[(a + 359) % 360]); let n = 1; for (let a = from; a < from + 360; ) { if (!ok[a % 360]) { a++; continue; } let b = a; while (ok[(b + 1) % 360] && b + 1 < from + 360) b++; if (b - a > 5) put(`${name} ${n++}`, arc(r, a, b)); a = b + 1; } }
const wood = (kind, spacing, size, vary = 0.3) => (name, points) => line("light-trees", name, points, { kind, spacing, size, vary }, { smooth: true });
const shrub = (kind, spacing, size) => (name, points) => line("light-bushes", name, points, { kind, spacing, size }, { smooth: true });
const mass = (spacing, size, firs) => (name, points) => line("wood-row", name, points, { near: true, spacing, size, firs }, { smooth: true });
row("Waldrand", 182, 4, shrub("mixed", 2.3, 1.5)); row("Waldmantel", 188, 12, mass(15, 1, 0.2)); row("Wald vorn", 192, 6, wood("maple", 12, 1.15)); row("Wald, alte Bäume", 200, 7, wood("old", 14, 1.25)); row("Wald, Mitte", 207, 13, mass(16, 1.4, 0.4)); row("Wald, Tannen", 217, 7, wood("fir", 9, 1.45)); row("Wald hinten", 227, 15, mass(18, 1.6, 0.35)); row("Wald außen", 241, 17, mass(20, 1.5, 0.6));
// ---- beyond it, seen only from above: fields and strips of wood up to the end of the ground ----
const far = (name, spacing, size) => (_, points) => line("wood-row", name, points, { near: true, spacing, size, firs: 0.4 }, { smooth: true });
row("Ferner Wald", 425, 22, far("Ferner Wald", 24, 1.7));
const PATCH = [[18, 300, 46, 30, "earth"], [40, 345, 60, 34, "lawn"], [66, 330, 50, 40, "earth"], [118, 320, 64, 36, "lawn"], [140, 360, 54, 30, "earth"], [162, 300, 44, 34, "lawn"], [188, 340, 66, 38, "earth"], [214, 350, 58, 34, "lawn"], [262, 310, 60, 36, "earth"], [284, 350, 64, 40, "lawn"], [308, 305, 50, 32, "earth"], [334, 335, 60, 36, "lawn"], [352, 320, 44, 30, "earth"]];
PATCH.forEach(([a, r, w, d, kind], i) => { const t = (a * Math.PI) / 180, [cx, cz] = [C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)], turn = t + Math.PI / 2 + 0.25 * Math.sin(i * 2.4), c = Math.cos(turn), q = Math.sin(turn), pt = (u, v) => [R(cx + u * c - v * q), R(cz + u * q + v * c)];
  const field = [pt(-w / 2, -d / 2), pt(w / 2, -d / 2 - 4), pt(w / 2 + 5, d / 2), pt(-w / 2, d / 2)]; if (field.every((p) => clear(p, 6))) area("ground-surface", kind === "earth" ? "Ferner Acker" : "Ferne Wiese", field, { kind, lift: 0.02, bright: kind === "earth" ? 1.1 : 1.35 }); const edge = [pt(-w / 2, d / 2 + 14), pt(0, d / 2 + 17), pt(w / 2 + 6, d / 2 + 13)]; if (edge.every((p) => clear(p, 16))) line("wood-row", "Feldgehölz", edge, { near: true, spacing: 19, size: 1.2, firs: 0.25 }, { smooth: true }); });

// ---- along the roads ----
const trees = (name, points, kind, params = {}) => line("light-trees", name, points, { kind, ...params }, { smooth: true }), single = (name, points, kind, params = {}) => line("light-trees", name, points, { kind, at: "points", vary: 0.2, ...params });
const bushes = (name, points, params = {}) => line("light-bushes", name, points, { kind: "mixed", ...params }, { smooth: true }), hedge = (name, points, high = 1.3) => line("light-hedge", name, points, { high });
const bench = (at, angle) => spot("light-street-things", "Bank am Weg", at, angle, [1.9, 1, 0.8], { kind: "bench" });
trees("Linden am Nordtor", [[-27, -107], [-30, -128], [-51, -163]], "lime", { spacing: 11 }); trees("Linden an der Oststraße", [[89, -77.5], [110, -87], [142, -84]], "lime", { spacing: 11 }); trees("Linden am Südtor", [[76, 57], [90, 78], [93, 108], [76, 142]], "lime", { spacing: 11 });

// ---- north: fields and a farm ----
area("ploughed-field", "Kornfeld", rect(0, -147, 30, 24), { crop: "grain", plantSpacing: 0.9 }); area("ploughed-field", "Krautfeld", rect(36, -147, 14, 24), { crop: "cabbage", plantSpacing: 0.8 });
hedge("Hecke am Kornfeld", [[-5, -120], [-5, -152], [54, -152], [54, -122]]);
const house = (name, at, angle, size, params) => spot("distant-house", name, at, angle, size, { bay: 1.3, trim: "white", wood: "brown", covering: "slate", ...params });
area("ground-surface", "Hof", [[65, -110.5], [90, -98.5], [98, -122], [75, -134]], { kind: "gravel", lift: 0.03, bright: 1.15 });
house("Bauernhaus", [68.5, -126], 114, [13, 10.4, 8.4], { floors: 2, pitch: 50, style: "timber", from: 0, axes0: 5, axes1: 2, axes2: 2, axes3: 2, gable: "timber", ground: "door", door: 0.5, paint: "green", ornament: "struts" });
house("Scheune", [86.2, -130.5], 24, [17, 10.2, 9], { floors: 2, pitch: 48, style: "timber", from: 1, wall: "sand", axes0: 2, axes1: 0, axes2: 0, axes3: 0, gable: "timber", ground: "gate", door: 0.3, paint: "brown", chimney: false, attic: 1 });
house("Schuppen", [99, -114], -66, [9, 5.6, 5], { floors: 1, pitch: 42, style: "plaster", wall: "sand", axes0: 2, axes1: 0, axes2: 0, axes3: 0, ground: "gate", door: 0.4, paint: "brown", chimney: false, attic: 0 });
single("Bäume am Hof", [[82, -115], [105, -125]], "old"); hedge("Hecke am Hof", [[61, -116], [57, -130], [64, -139]], 1.1);
single("Alte Bäume im Norden", [[40, -105], [112, -104], [125, -92]], "old");

// ---- east: orchard on both sides of the path ----
[[94, -34, 30], [106, -48, 38], [131, -42, 44], [142, -36, 36]].forEach(([x, a, b], i) => trees(`Obstwiese Ost ${i + 1}`, [[x, a], [x + 1.5, (a + b) / 2], [x, b]], "low", { spacing: 10, vary: 0.2 }));
bushes("Sträucher an der Ostmauer", [[85, 8], [80, 26], [73, 41]], { spacing: 4, size: 1.1 }); bench([116.6, -12], 90); single("Nussbaum am Ostweg", [[101, 62], [122, 66]], "old");

// ---- south: a pasture with its fence, fields behind the path ----
line("post-and-rail-fence", "Koppel", [[-58, 95], [-12, 83], [34, 84], [38, 118], [-54, 119]], {}, { closed: true }); single("Bäume auf der Koppel", [[-40, 106], [8, 98], [24, 108]], "old"); bushes("Sträucher am Zaun", [[-62, 101], [-60, 112], [-66, 118]], { spacing: 2.6, size: 1.2 });
area("ploughed-field", "Kornfeld im Süden", rect(-18, 133, 34, 20), { crop: "grain", plantSpacing: 0.9 }); area("ploughed-field", "Acker im Süden", rect(-50, 133, 26, 20), { crop: "none" }); hedge("Hecke am Südfeld", [[-54, 132], [-54, 157], [19, 157], [19, 132]]);
bench([2, 126], 180);

// ---- west: orchard, a pond with reeds ----
[-162, -173].forEach((x, i) => trees(`Obstwiese West ${i + 1}`, [[x, 0], [x + 1, 30], [x + 3, 62]], "low", { spacing: 10, vary: 0.2 })); hedge("Hecke im Westen", [[-154.5, 70], [-180, 72]]);
single("Alte Bäume im Südwesten", [[-136, 66], [-139, 84], [-118, 122], [-104, 132]], "old"); bushes("Sträucher an der Westmauer", [[-131, 20], [-128.5, 42], [-123, 66]], { spacing: 4.5, size: 1.1 });
/** An oval of 16 points, a little uneven, for the pond and its bank. */
const oval = (k) => Array.from({ length: 16 }, (_, i) => { const w = (i * Math.PI) / 8, r = k + 0.06 * Math.sin(3 * w) + 0.05 * Math.cos(2 * w + 1); return [R(-113 + 14 * r * Math.cos(w)), R(-93 + 10 * r * Math.sin(w))]; });
area("ground-surface", "Teichufer", oval(1.07), { kind: "gravel", lift: 0.015, bright: 0.75 }); area("ground-surface", "Teich", oval(1), { kind: "water", lift: 0.03 });
bushes("Schilf am Teich", [[-99.5, -99], [-107, -104], [-117, -104.5], [-125.5, -100.5]], { kind: "low", spacing: 0.9 }); bushes("Sträucher am Teich", [[-130, -93], [-126.5, -85.5]], { kind: "tall", spacing: 2.8 }); single("Weiden am Teich", [[-97, -101], [-131, -87]], "slim", { size: 0.9 }); bench([-113, -78], 0);
single("Alte Bäume im Nordwesten", [[-84, -112], [-70, -104], [-150, -118], [-168, -62], [-172, -34]], "old");

// ---- inside the wall: churchyard, castle garden, gardens along the wall ----
hedge("Hecke am Kirchhof", [[-122, 13], [-78, 13]], 1.1);
[21, 31].forEach((z, i) => trees(`Schlossgarten ${i + 1}`, [[-118, z], [-82, z + 1]], "low", { spacing: 9 }));
single("Bäume am Schloss", [[-80, 84], [-58, 74], [-118, 44]], "old", { size: 0.95 }); bushes("Sträucher am Schloss", [[-79, 45], [-82, 52], [-80.5, 60]], { spacing: 3 });
area("ground-surface", "Schlosshof", [[-98, 44], [-98, 80], [-113, 72], [-119, 60], [-110, 46]], { kind: "gravel", lift: 0.03, bright: 1.1 }); bench([-116.2, 57], 75);
bushes("Büsche an der Kirche", [[-110.5, -14], [-105, -15]], { kind: "low", spacing: 1.4 }); bushes("Büsche an der Kirche", [[-99.3, -16], [-94, -17]], { kind: "low", spacing: 1.4 });
single("Bäume an der Hohen Schule", [[-31.5, 56.6], [-25.5, 56]], "slim", { size: 0.85 }); bushes("Büsche an der Hohen Schule", [[-33.6, 53.4], [-26.4, 53.9]], { spacing: 1.5, size: 0.8 }); spot("wood-pile", "Holzstoß am Schuppen", [101.2, -109.1], 24, [3, 1.4, 0.9]);
// Hedges frame the paving of the old town; behind them lie gardens.
hedge("Gartenhecke Nord", [[-71.9, -40], [-71.9, -52.4], [-60.6, -72.9], [-46.4, -85], [-24, -95]], 1); hedge("Gartenhecke Nordost 1", [[-10, -95], [14.2, -85], [26, -83.4]], 1); hedge("Gartenhecke Nordost 2", [[50, -77.8], [68.3, -66.2]], 1); hedge("Gartenhecke Ost", [[67, -37], [67, 4], [69, 30], [66.2, 42]], 1); hedge("Gartenhecke Süd", [[48, 55.4], [24.2, 63.5], [-8.2, 63.5], [-22.2, 58], [-52.6, 59], [-64.6, 31]], 1);
[[71, -24], [71, -12], [72, 0]].forEach(([x, z], i) => area("ploughed-field", `Gemüsebeet ${i + 1}`, rect(x, z, 5, 8), { crop: "cabbage", plantSpacing: 0.7 })); trees("Obstbäume an der Ostmauer", [[73, -50], [75, -40], [74, -31]], "low", { spacing: 9 }); trees("Obstbäume an der Südmauer", [[-50, 69], [-30, 65.5], [-10, 67.5], [18, 67]], "low", { spacing: 12 }); trees("Obstbäume im Norden", [[-68, -68], [-58, -80], [-40, -90]], "low", { spacing: 11 }); single("Bäume im Nordosten", [[22, -89.5], [50, -81]], "maple");
bushes("Sträucher in den Gärten", [[78, 8], [76, 18], [72.5, 27]], { spacing: 3 });
// ---- inside the old town: lanterns beside the streets, a place to sit on the Kornmarkt and behind the town hall ----
const lanterns = (street, points) => line("light-lamps", "Laternen " + street, points, { kind: "old", at: "points", tall: 3.7, back: 0, lift: 0.03 });
lanterns("Hauptstraße Nord", [[-12.5, -56.5], [-8.3, -61.5], [-17.2, -66.8], [-14.6, -90]]); lanterns("Bahnhofstraße", [[25.4, -32.9], [39.1, -38.5], [58.6, -54]]); lanterns("Hauptstraße Süd", [[26.1, -10.3], [32.6, 9.2], [45.5, 17.4], [46.8, 30.8], [58, 38.6]]); lanterns("Kornmarkt", [[-3.5, 10.7], [1.4, 21.6], [-2.8, 30.6], [6.3, 42.3]]);
lanterns("Schuhmarkt", [[-29, -28.7], [-45.8, -23.3], [-59.1, -34.7]]); lanterns("Mühlgasse", [[-53.9, -37.6], [-55.8, -51], [-51.8, -13.4], [-49.4, 4.7]]); lanterns("Schulhofstraße", [[-23.3, 18.8], [-38.5, 18.5], [-51.5, 19.9]]);
single("Baum am Kornmarkt Süd", [[7.4, 35.5], [21.5, 51.5]], "lime", { size: 0.75 }); bench([4.6, 33], -75); bench([5.9, 38.3], -75); single("Bäume hinter dem Rathaus", [[28, -66], [57, -71]], "lime", { size: 0.75 }); bench([30.8, -66.5], 90);
export const structures = out, kits = [...land.kits, fern, ...builtinKits.filter((k) => out.some((s) => s.kit === k.id))];

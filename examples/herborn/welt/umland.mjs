// What lies around the town wall: roads out, fields, orchards, a farm, a pond and the wood that closes the view. All on flat ground, every line with few points.
import { readFileSync } from "node:fs"; import { line, area, path, meadow, trees, single, bushes, reeds, hedge, bench, bed, yard, house, structures, kits } from "./anlegen.mjs";
const R = (v) => Math.round(v * 10) / 10;

const C = [-20, -10], polar = (r, a) => [R(C[0] + r * Math.cos((a * Math.PI) / 180)), R(C[1] + r * Math.sin((a * Math.PI) / 180))], far = ([x, z]) => Math.hypot(x - C[0], z - C[1]);

// ---- roads: the middle lines also serve the road kits to come ----
export const roads = JSON.parse(readFileSync(new URL("./strassen-linien.json", import.meta.url), "utf8"));
// Inside the wall the paving is the street. Field paths first: where they meet a road, the road lies on top.
for (const art of ["feldweg", "kies"]) for (const r of roads.filter((q) => q.art === art)) path(r.name, r.punkte, r.breite, art === "feldweg" ? 0.04 : r.breite > 4 ? 0.05 : far(r.punkte[0]) < 105 ? 0.022 : 0.045);
await import("./gaerten.mjs");

// ---- the wood: three parts between the roads, with bays and headlands. Real trees in front, only the tops behind ----
/** How far the wood stays away, by direction: 0 is east, 90 south. Uneven on purpose. */
const RIM = [[0, 190], [10, 181], [22, 196], [33, 212], [44, 203], [54, 187], [64, 182], [80, 180], [92, 190], [104, 205], [115, 198], [126, 183], [138, 190], [150, 207], [163, 196], [175, 181], [187, 189], [200, 203], [212, 197], [224, 184], [236, 180], [247, 181], [258, 183], [270, 194], [282, 205], [294, 196], [306, 181], [318, 189], [330, 201], [340, 186], [352, 183], [360, 190]];
const road = (name) => roads.find((r) => r.name === name).punkte;
/** One side of a road from the edge of the wood outwards: d metres to its right (plus) or left (minus). */
const side = (points, d, from, to) => { const q = points.slice(1).map((b, i) => { const a = points[i], e = points[i + 2] ?? b, l = Math.hypot(e[0] - a[0], e[1] - a[1]); return [R(b[0] - ((e[1] - a[1]) / l) * d), R(b[1] + ((e[0] - a[0]) / l) * d)]; }); return q.filter((p, i) => far(points[i + 1]) > from && far(points[i + 1]) < to); };
const PARTS = [["Ostwald", "Oststraße", "Südstraße", -11, 65], ["Südwestwald", "Südstraße", "Nordstraße", 76, 246], ["Nordwald", "Nordstraße", "Oststraße", 258, 337]];
for (const [name, first, last, from, to] of PARTS) {
  const rim = RIM.flatMap(([a, r]) => [[a, r], [a - 360, r]]).filter(([a]) => a > from && a < to).sort((a, b) => a[0] - b[0]), A = road(first), B = road(last);
  const back = []; for (let a = to - 4; a > from + 4; a -= 16) back.push(polar(232, a));
  // Along the roads the trees stand back a little; the last bends lie inside the wood.
  area("light-wood", name, [...rim.map(([a, r]) => polar(r, a)), ...side(B, -5, 192, 231), ...back, ...side(A, 5, 192, 231).reverse()], { room: 94, size: 1.25, firs: 0.07, bushes: 0.5 });
  // Behind them dense crowns close the view; far out only tops, which are seen from above alone.
  const ring = (r, step) => { const q = []; for (let a = from + 3; a < to - 3; a += step) q.push(polar(r, a)); return [...q, polar(r, to - 3)]; };
  area("light-wood", name + ", Kronen", [...ring(232, 15), ...side(B, -10, 228, 300), ...ring(300, 15).reverse(), ...side(A, 10, 228, 300).reverse()], { kind: "crowns", firs: 0.1 });
  area("light-wood", name + ", Wipfel", [...ring(312, 15), ...side(B, -16, 312, 400), ...ring(470, 15).reverse(), ...side(A, 16, 312, 400).reverse()], { kind: "tops", size: 1.5, firs: 0.1 });
}
single("Einzelne Bäume vor dem Wald 1", [[146, 18], [138, 58], [126, 92], [96, 150]], "old"); single("Einzelne Bäume vor dem Wald 2", [[-98, 150], [-138, 128], [-188, 62], [-190, 8], [-186, -62]], "maple"); single("Einzelne Bäume vor dem Wald 3", [[-130, -142], [60, -164], [112, -138], [152, -104]], "lime");
bushes("Sträucher vor dem Wald 1", [[150, 44], [146, 50], [138, 70]], { spacing: 3.4, size: 1.2 }); bushes("Sträucher vor dem Wald 2", [[-162, 96], [-150, 108], [-146, 112]], { spacing: 3, size: 1.3 }); bushes("Sträucher vor dem Wald 3", [[72, -152], [84, -156]], { spacing: 2.8, size: 1.2 });

// ---- along the roads ----
trees("Linden am Nordtor", [[-26.5, -108], [-29.5, -128], [-49, -158]], "lime", { spacing: 10 }); trees("Linden an der Oststraße", [[114, -86], [127, -86.6], [141, -86]], "lime", { spacing: 10 }); trees("Linden am Südtor", [[76, 57.5], [89, 79], [91, 107], [75, 138]], "lime", { spacing: 10 });

// ---- north: fields between the path and the wood, and a farm ----
bed("Kornfeld", [[-2, -133.5], [31, -133]], 24, "grain", { gap: 1.1, apart: 1.5, ridge: 0.05, size: 1.55 }); bed("Kartoffelacker", [[35, -132.5], [53, -132.2]], 24, "herbs", { gap: 1.1, apart: 1.3, ridge: 0.14, size: 2 });
bushes("Hecke am Kornfeld", [[-4, -149], [20, -150.5], [44, -148], [57, -147]], { spacing: 2.6, size: 1.05 }); meadow("Feldrain im Norden", [[-9, -118.5], [56, -114.5], [56, -119], [-9, -120.5]], 6, { flowers: 0.5 }); meadow("Wiese vor dem Wald im Norden", [[-20, -152], [20, -154], [58, -151], [60, -166], [20, -178], [-24, -172]], 30);
bed("Acker an der Nordstraße", [[-110, -144], [-74, -156]], 15, "none", { gap: 1.1, ridge: 0.16 }); meadow("Wiese an der Nordstraße", [[-66, -142], [-34, -142.5], [-48, -160], [-72, -152]], 16, { lawn: "hay" });
yard("Hof", [[74, -107], [88, -100.8], [95, -103], [98.6, -108.4], [94.6, -117.5], [95.2, -129.4], [80.5, -122.6], [76.4, -127.4], [70.4, -133.4], [74.6, -121], [73, -113]]);
house("Bauernhaus", [68.5, -126], 114, [13, 10.4, 8.4], { floors: 2, pitch: 50, style: "timber", from: 0, axes0: 5, axes1: 2, axes2: 2, axes3: 2, gable: "timber", ground: "door", door: 0.5, paint: "green", ornament: "struts", attic: 2 });
house("Scheune", [86.2, -130.5], 24, [17, 10.2, 9], { floors: 2, pitch: 48, style: "timber", from: 1, wall: "sand", axes0: 2, axes1: 0, axes2: 0, axes3: 0, gable: "timber", ground: "gate", door: 0.3, paint: "brown", chimney: false, attic: 1 });
house("Schuppen", [99, -114], -66, [9, 5.6, 5], { floors: 1, pitch: 42, style: "plaster", wall: "sand", axes0: 2, axes1: 0, axes2: 0, axes3: 0, ground: "gate", door: 0.4, paint: "brown", chimney: false, attic: 0 });
single("Hofbaum", [[83.6, -113.4]], "old", { size: 0.9 }); bench([81.2, -109.6], 200); hedge("Hecke am Bauerngarten", [[66.5, -115.5], [58.5, -119], [55.5, -130]], 1.1); bed("Bauerngarten 1", [[65.8, -117.6], [60.6, -120]], 2.2, "flowers"); bed("Bauerngarten 2", [[61.4, -123], [59, -129.4]], 2.4, "mixed"); single("Apfelbäume am Hof", [[61, -137], [70, -143], [80, -141]], "low"); single("Alte Bäume im Norden", [[38, -104], [112, -106], [126, -96]], "old");

// ---- east: orchard and pasture on both sides of the path ----
[[93, -32, 32], [104, -47, 42], [130, -44, 46], [141, -36, 20]].forEach(([x, a, b], i) => trees(`Obstwiese Ost ${i + 1}`, [[x, a], [x + 1.5, (a + b) / 2], [x, b]], "low", { spacing: 9.5 })); meadow("Obstwiese im Osten, Gras", [[90, -44], [113, -52], [116, 8], [108, 52], [88, 46]], 24, { flowers: 0.45 }); meadow("Heuwiese im Osten", [[122, -52], [140, -60], [150, -30], [150, 18], [132, 54], [116, 56], [124, 10]], 22, { lawn: "hay", flowers: 0.2 });
bushes("Sträucher an der Ostmauer", [[87, 12], [82, 29], [74, 43]], { spacing: 4.2, size: 1.1 }); bench([117, -12], 90); single("Nussbaum am Ostweg", [[101, 60], [121, 68]], "old"); bed("Acker im Südosten", [[98, 92], [112, 112]], 16, "none", { gap: 1.1, ridge: 0.16 }); hedge("Hecke am Südostacker", [[107, 84], [121, 104]], 1.2);

// ---- south: a pasture with its fence, fields behind the path ----
line("post-and-rail-fence", "Koppel", [[-58, 95], [-12, 83], [34, 84], [38, 118], [-54, 119]], {}, { closed: true }); single("Bäume auf der Koppel", [[-40, 107], [8, 97], [23, 109]], "old"); meadow("Koppel, Gras", [[-56, 96], [-12, 85], [32, 86], [36, 116], [-52, 117]], 26, { flowers: 0.25 }); bushes("Sträucher am Zaun", [[-62, 101], [-60, 112], [-66, 118]], { spacing: 2.6, size: 1.2 });
bed("Kornfeld im Süden", [[-14, 141], [18, 141]], 20, "grain", { gap: 1.1, apart: 1.5, ridge: 0.05, size: 1.55 }); bed("Acker im Süden", [[-50, 140.5], [-18, 141]], 19, "none", { gap: 1.1, ridge: 0.16 }); bed("Rübenfeld im Süden", [[22, 141], [45, 140.5]], 19, "herbs", { gap: 1.1, apart: 1.3, ridge: 0.14, size: 1.9 }); bushes("Hecke am Südfeld", [[-54, 153], [-20, 155], [14, 154], [30, 153]], { spacing: 2.5, size: 1.05 }); meadow("Feldrain im Süden", [[-54, 124.5], [0, 125.8], [60, 124], [60, 121], [0, 122], [-54, 121]], 7, { flowers: 0.5 });
bench([2, 125.8], 0); meadow("Wiese am Südtor", [[88, 66], [104, 62], [112, 64], [94, 88], [91, 90]], 14, { flowers: 0.45 });

// ---- west: orchard, meadows, a pond with reeds ----
[-162, -172.5].forEach((x, i) => trees(`Obstwiese West ${i + 1}`, [[x, -4], [x + 1, 28], [x + 3, 60]], "low", { spacing: 9.5 })); meadow("Obstwiese im Westen, Gras", [[-154, -6], [-178, -8], [-178, 30], [-172, 66], [-153, 62]], 22, { flowers: 0.45 }); meadow("Heuwiese im Westen", [[-134, 2], [-146, 4], [-146, 54], [-136, 84], [-128, 52]], 20, { lawn: "hay", flowers: 0.25 }); meadow("Wiese im Nordwesten", [[-133, -14], [-146, -20], [-151, -52], [-146, -70], [-118, -72], [-106, -60], [-131, -38]], 22, { flowers: 0.4 });
single("Alte Bäume im Südwesten", [[-137, 64], [-140, 84], [-118, 110], [-100, 134]], "old"); bushes("Sträucher an der Westmauer", [[-133, 22], [-130.5, 42], [-125, 68]], { spacing: 4.5, size: 1.1 }); bed("Acker im Südwesten", [[-118, 134], [-74, 138]], 15, "none", { gap: 1.1, ridge: 0.16 }); meadow("Wiese am Schlossturm", [[-120, 97], [-82, 100], [-64, 96], [-66, 119], [-90, 119], [-128, 103]], 22, { flowers: 0.4 });
/** The pond: 24 points on a soft uneven outline, k times as large. */
const pond = (k) => Array.from({ length: 24 }, (_, i) => { const w = (i * Math.PI) / 12, r = 1 + 0.13 * Math.sin(2 * w + 0.6) + 0.07 * Math.sin(3 * w + 2); return [-113 + (15 * r + k) * Math.cos(w), -93.5 + (9.5 * r + k) * Math.sin(w)]; });
area("ground-surface", "Teichufer", pond(1.6), { kind: "earth", lift: 0.03, bright: 0.95 }, [pond(-0.3)]); area("ground-surface", "Teich", pond(0), { kind: "water", lift: 0.012 });
const shore = pond(-0.1); reeds("Schilf am Teich 1", shore.slice(13, 19), { spacing: 1.1 }); reeds("Schilf am Teich 2", shore.slice(20, 24), { spacing: 1.2 }); reeds("Schilf am Teich 3", shore.slice(8, 11), { spacing: 1.4 }); const grass = pond(1.5); reeds("Ufergras am Teich", [...grass.slice(1, 5)], { spacing: 2.2, size: 0.7 });
bushes("Sträucher am Teich", [[-134.5, -99], [-133, -90]], { kind: "tall", spacing: 2.8 }); single("Weiden am Teich", [[-93.5, -102], [-132, -85.5]], "maple", { size: 0.9 }); bench([-112, -78.2], 180); meadow("Wiese am Teich", [[-138, -88], [-128, -110], [-106, -116], [-90, -106], [-90, -84], [-97, -90], [-100, -102], [-114, -107], [-130, -100]], 14, { flowers: 0.5 });
single("Alte Bäume im Nordwesten", [[-82, -112], [-66, -106], [-152, -112], [-170, -50], [-168, -26]], "old"); meadow("Wiese vor der Nordmauer", [[-70, -98], [-48, -102], [-26, -101], [-30, -134], [-64, -132], [-96, -118]], 24, { flowers: 0.4 }); meadow("Wiese vor dem Nordtor", [[-10, -100], [20, -99], [46, -93], [62, -80], [84, -76], [92, -90], [60, -109], [10, -111], [-12, -112]], 24, { flowers: 0.4 });

// ---- inside the old town: lanterns beside the streets, a place to sit on the Kornmarkt ----
const lanterns = (street, points) => line("light-lamps", "Laternen " + street, points, { kind: "old", at: "points", tall: 3.7, back: 0, lift: 0.02 });
lanterns("Hauptstraße Nord", [[-20.2, -82.5], [-7.2, -66.6]]); lanterns("Bahnhofstraße", [[39.1, -36.4], [60.6, -48.4]]); lanterns("Hauptstraße Süd", [[32.7, 9.2], [46, 17.2], [48.3, 37.4]]); lanterns("Kornmarkt", [[-8.6, 29.8], [8.6, 30.2], [14.6, 41.3]]);
lanterns("Schuhmarkt", [[-45, -19.6], [-57.6, -36.2]]); lanterns("Mühlgasse", [[-47.8, -43], [-51.2, -3.4]]); lanterns("Schulhofstraße", [[-24.4, 19.2], [-51.6, 21.8]]);
single("Baum am Kornmarkt Süd", [[10, 45]], "lime", { size: 0.8 }); bench([7.9, 45], -90); bench([10, 47.2], 0);
const used = new Set(structures.map((s) => s.kit)), own = kits.filter((k) => used.has(k.id)); export { structures, own as kits };

// The town wall with its gates and towers, and the paving of the streets inside. Everything stands on flat ground and has few points.
import { wall, tower } from "./kirche.mjs"; import { ground } from "./boden.mjs";
const R = (v) => Math.round(v * 100) / 100, P = (points) => points.map(([x, z]) => [x, 0, z]);
/** The corners, clockwise from the north gate. */
export const CORNERS = [[-17, -96], [20, -95], [46, -88], [76, -62], [83, -30], [82, 2], [74, 32], [61, 50], [38, 64], [6, 74], [-30, 72], [-62, 84], [-84, 94], [-116, 92], [-125, 50], [-130, 5], [-128, -36], [-104, -54], [-78, -62], [-74, -84], [-50, -94]];
const GATES = { 0: ["Nordtor", 16], 3: ["Leonhardsturm", 19], 7: ["Südtor", 15] }, N = CORNERS.length;
/** Round towers: name, height, diameter, and how far up the ivy goes. */
const ROUND = { 2: ["Gartenturm", 11, 4.6, 0.6], 5: ["Ostturm", 12.5, 5.4, 0], 9: ["Speckturm", 13, 5.4, 0.35], 12: ["Schlossturm", 12, 5.4, 0], 14: ["Westturm", 11, 4.6, 0.5], 17: ["Eckturm", 14, 5.4, 0], 20: ["Bleichturm", 11.5, 4.8, 0.45] };
/** The wall ends in the cheek of a gate tower, outside its passage; a round tower hides the joint. */
const towards = (a, b, d = 3) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [R(a[0] + ((b[0] - a[0]) * d) / l), R(a[1] + ((b[1] - a[1]) * d) / l)]; };
const pieces = []; let run = []; for (let i = 0; i <= N; i++) { run.push(i % N); if ((GATES[i % N] || ROUND[i % N]) && run.length > 1) { pieces.push(run); run = [i % N]; } }
/** The small gate at the end of the church lane. */
const CHURCH_GATE = [-129, -8];
// Every stretch has its own height and top: the wall was built by many generations.
const LOOK = [[4.3, "slate"], [3.9, "slabs"], [4.6, "walk"], [4.1, "slate"], [4.4, "slate"], [3.9, "slabs"], [4.5, "walk"], [4, "slabs"], [4.2, "slate"], [4.5, "walk"]];
const walls = pieces.map((q, i) => { const c = q.map((k) => CORNERS[k]), points = [GATES[q[0]] ? towards(c[0], c[1]) : c[0], ...c.slice(1, -1), GATES[q.at(-1)] ? towards(c.at(-1), c.at(-2)) : c.at(-1)]; let at = 0, gate;
  for (let k = 1; k < points.length; k++) { const [a, b] = [points[k - 1], points[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = ((CHURCH_GATE[0] - a[0]) * (b[0] - a[0]) + (CHURCH_GATE[1] - a[1]) * (b[1] - a[1])) / l, off = Math.abs((CHURCH_GATE[0] - a[0]) * (b[1] - a[1]) - (CHURCH_GATE[1] - a[1]) * (b[0] - a[0])) / l; if (t > 0 && t < l && off < 1.5) gate = R(at + t); at += l; }
  const [height, coping] = gate ? [4.2, "slate"] : LOOK[i % LOOK.length];
  return { kit: "rubble-wall", name: `Stadtmauer ${i + 1}`, seed: i + 1, shape: { type: "line", closed: false, points: P(points), ...(gate ? { openings: [{ at: gate, width: 2.6, kind: "gate" }] } : {}) }, params: { height, thick: 1, stone: "warm", coping, spring: 1.7, arch: 1.2, ivy: gate ? 0 : 0.14, piers: coping === "walk" ? 9 : gate ? 0 : 13 } }; });
const spot = (name, [x, z], angle, size, params, seed) => ({ kit: "town-tower", name, seed, shape: { type: "spot", position: [x, 0, z], angle: R(angle), size }, params });
const turn = (i) => { const a = CORNERS[(i + N - 1) % N], b = CORNERS[i + 1]; return (Math.atan2(a[1] - b[1], b[0] - a[0]) * 180) / Math.PI; };
const gates = Object.entries(GATES).map(([i, [name, high]]) => spot(name, CORNERS[i], turn(+i), [7, high, 6.4], { plan: "square", stone: "warm", roof: "hip", pitch: 60, overhang: 0.2, head: "none", gate: 3.6, gateHeight: 4.2, slits: 2, dormers: 1, finial: 0.8 }, +i + 1));
const towers = Object.entries(ROUND).map(([i, [name, high, wide, ivy]]) => spot(name, CORNERS[i], 0, [wide, high, wide], { plan: "round", stone: "warm", roof: "cone", pitch: 58, head: "none", slits: 2, finial: 1, ivy, ivyAt: (+i * 0.37) % 1 }, +i));

// ---- paving: only streets and squares. It reaches a little under the fronts of the houses and ends at the gates ----
/** The worn paving of the market has its own place in the middle: [-34, -58] to [30, 8]. */
const STREETS = {
  "Hauptstraße Nord": [[-18.7, -92.8], [-20.2, -86], [-21.4, -77.5], [-20.4, -70.5], [-19.3, -63.5], [-18.4, -58], [-0.5, -58], [-2.2, -61.2], [-5, -68.8], [-10.4, -70], [-12.9, -78.5], [-13.7, -86], [-15.3, -92.8]],
  "Bahnhofstraße": [[30, -44], [57, -55.6], [72.4, -62], [74.3, -58.8], [64.5, -52.5], [60.5, -47.4], [49.5, -41.3], [37, -34.8], [30, -31.5]],
  "Hauptstraße Süd": [[30, -7.5], [32, -6], [35.3, -2.5], [44.3, 11.3], [48.6, 17], [53.2, 25.2], [57.3, 34.5], [60.2, 46.4], [57.5, 48.8], [50.3, 42.3], [46.4, 38.4], [44.6, 33.8], [43, 29.8], [39.8, 22.6], [36, 16.5], [34, 12], [30, 10.5]],
  "Kornmarkt": [[-10, 8], [3, 8], [5.4, 16.5], [7.3, 25.5], [10.6, 32.3], [15, 39.5], [17.2, 42.6], [20.3, 48.8], [12.8, 53.2], [12.5, 51.6], [-3.2, 54.4], [-4.9, 52.4], [-5.6, 46.5], [-8.2, 39], [-9.2, 32.5], [-11.2, 27.4], [-12.8, 17.4]],
  "Gasse zum Südtor": [[20.3, 48.8], [27, 52.3], [41.5, 51.3], [53.6, 45.3], [55.9, 47.4], [42.5, 54.3], [27, 55.6], [12.8, 53.2]],
  "Schulhofstraße": [[-10, 8], [-12.8, 17.4], [-18.6, 18.8], [-27.6, 21], [-36.6, 21.8], [-49.4, 23], [-58, 23.7], [-62.5, 22.9], [-65.6, 21.6], [-65.2, 19.8], [-60, 17.2], [-52, 14.5], [-44, 12.9], [-34, 13.6], [-21.4, 12.9], [-14, 10.7]],
  "Mühlgasse Süd": [[-44, 12.9], [-52, 14.5], [-52, 0], [-53.2, -8.5], [-54.6, -17], [-55.8, -28.8], [-46.3, -28.8], [-45.4, -17.5], [-45.2, -9], [-44.6, -1]],
  "Schuhmarkt": [[-34, -31], [-34, -20.2], [-36.5, -19.3], [-45.4, -17.5], [-46.3, -28.8], [-40.3, -29]],
  "Mühlgasse Nord": [[-46.3, -28.8], [-55.8, -28.8], [-64, -30], [-69.6, -31.6], [-70.4, -34.2], [-65, -36.9], [-57.4, -37.6], [-58, -47.5], [-57.6, -55], [-55.6, -60.2], [-53.2, -60.4], [-50.6, -57.5], [-49, -54], [-47.4, -46.5], [-46.9, -34.5]],
};
const area = (name, points, lift = 0.034) => ({ kit: "ground-surface", name, seed: 1, shape: { type: "area", points: P(points) }, params: { kind: "setts", lift } });
/** Through the gate the paving is as wide as the passage and ends at the outer face of the tower. */
const passage = (i, [name]) => { const [x, z] = CORNERS[i], w = (turn(i) * Math.PI) / 180, c = Math.cos(w), q = Math.sin(w), at = (a, b) => [R(x + a * c + b * q), R(z - a * q + b * c)]; return area("Pflaster im " + name, [at(-1.8, 3.25), at(1.8, 3.25), at(1.8, -3.25), at(-1.8, -3.25)], 0.042); };
const paving = [...Object.entries(STREETS).map(([name, points]) => area("Pflaster " + name, points)), ...Object.entries(GATES).map(([i, g]) => passage(+i, g))];
export const kits = [wall, tower, ground], structures = [...paving, ...walls, ...gates, ...towers];

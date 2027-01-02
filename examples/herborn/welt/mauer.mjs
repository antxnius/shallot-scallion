// The town wall with its gates and towers, and the paving of the streets inside. Everything stands on flat ground and has few points.
import { wall, tower } from "./kirche.mjs"; import { ground } from "./boden.mjs";
const R = (v) => Math.round(v * 100) / 100, P = (points) => points.map(([x, z]) => [x, 0, z]);
/** The corners, clockwise from the north gate. */
export const CORNERS = [[-17, -96], [20, -95], [46, -88], [76, -62], [83, -30], [82, 2], [74, 32], [61, 50], [38, 64], [6, 74], [-30, 72], [-62, 84], [-84, 94], [-116, 92], [-125, 50], [-130, 5], [-128, -36], [-104, -54], [-78, -62], [-74, -84], [-50, -94]];
const GATES = { 0: ["Nordtor", 16], 3: ["Leonhardsturm", 19], 7: ["Südtor", 15] }, N = CORNERS.length;
/** Round towers: name, height, diameter. */
const ROUND = { 2: ["Gartenturm", 11, 4.6], 5: ["Ostturm", 12.5, 5.4], 9: ["Speckturm", 13, 5.4], 12: ["Schlossturm", 12, 5.4], 14: ["Westturm", 11, 4.6], 17: ["Eckturm", 14, 5.4], 20: ["Bleichturm", 11.5, 4.8] };
/** The wall ends in the cheek of a gate tower, outside its passage; a round tower hides the joint. */
const towards = (a, b, d = 2.5) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [R(a[0] + ((b[0] - a[0]) * d) / l), R(a[1] + ((b[1] - a[1]) * d) / l)]; };
const pieces = []; let run = []; for (let i = 0; i <= N; i++) { run.push(i % N); if ((GATES[i % N] || ROUND[i % N]) && run.length > 1) { pieces.push(run); run = [i % N]; } }
/** The small gate at the end of the church lane. */
const CHURCH_GATE = [-129, -8];
// Every stretch has its own height and top: the wall was built by many generations.
const LOOK = [[4.3, "slate"], [3.9, "slabs"], [4.6, "walk"], [4.1, "slate"], [4.4, "slate"], [3.9, "slabs"], [4.5, "walk"], [4, "slabs"], [4.2, "slate"], [4.5, "walk"]];
const walls = pieces.map((q, i) => { const c = q.map((k) => CORNERS[k]), points = [GATES[q[0]] ? towards(c[0], c[1]) : c[0], ...c.slice(1, -1), GATES[q.at(-1)] ? towards(c.at(-1), c.at(-2)) : c.at(-1)]; let at = 0, gate;
  for (let k = 1; k < points.length; k++) { const [a, b] = [points[k - 1], points[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = ((CHURCH_GATE[0] - a[0]) * (b[0] - a[0]) + (CHURCH_GATE[1] - a[1]) * (b[1] - a[1])) / l, off = Math.abs((CHURCH_GATE[0] - a[0]) * (b[1] - a[1]) - (CHURCH_GATE[1] - a[1]) * (b[0] - a[0])) / l; if (t > 0 && t < l && off < 1.5) gate = R(at + t); at += l; }
  const [height, coping] = gate ? [4.2, "slate"] : LOOK[i % LOOK.length];
  return { kit: "rubble-wall", name: `Stadtmauer ${i + 1}`, seed: i + 1, shape: { type: "line", closed: false, points: P(points), ...(gate ? { openings: [{ at: gate, width: 2.6, kind: "gate" }] } : {}) }, params: { height, thick: 1, stone: "warm", coping, spring: 1.7, arch: 1.2,  piers: coping === "walk" ? 9 : gate ? 0 : 13 } }; });
const spot = (name, [x, z], angle, size, params, seed) => ({ kit: "town-tower", name, seed, shape: { type: "spot", position: [x, 0, z], angle: R(angle), size }, params });
const turn = (i) => { const a = CORNERS[(i + N - 1) % N], b = CORNERS[i + 1]; return (Math.atan2(a[1] - b[1], b[0] - a[0]) * 180) / Math.PI; };
const gates = Object.entries(GATES).map(([i, [name, high]]) => spot(name, CORNERS[i], turn(+i), [7, high, 6.4], { plan: "square", stone: "warm", roof: "hip", pitch: 60, overhang: 0.2, head: "none", gate: 3.6, gateHeight: 4.2, slits: 2, dormers: 1, finial: 0.8 }, +i + 1));
const towers = Object.entries(ROUND).map(([i, [name, high, wide]]) => spot(name, CORNERS[i], 0, [wide, high, wide], { plan: "round", stone: "warm", roof: "cone", pitch: 58, head: "none", slits: 2, finial: 1 }, +i));

/** The fine paving of the market ends behind the houses and straight across the streets that leave it. */
export const MARKET = [[-34, -50], [-17.5, -51.5], [0, -58.7], [9, -51], [18, -43.5], [27, -45.2], [32.6, -29.5], [36.2, -4.3], [23.5, 4.5], [20, 8], [-34, 8]];
// ---- paving: one piece from house to house, the same setts as on the market, so that no seam crosses a street. Its edge runs under the houses, along walls
// and hedges or through the gates; where a garden path begins (strassen-linien.json), it is one straight line from wall to wall ----
const TOWN = [[-18.9, -99.1], [-15.1, -99.1], [-13.6, -92.4], [-7, -90.5], [-7, -83.7], [-7.4, -83.6], [-6.2, -80.8], [-5.8, -79], [1.6, -73.9], [3.6, -71.8], [14, -62], [16.9, -60.8], [26.3, -51.7], [44, -53], [57.2, -54.7], [60.2, -56], [64.9, -58.4], [72.8, -62.5], [77.4, -65.4], [79.6, -62.2], [74.2, -58.2], [70.8, -55], [67, -51.8], [61, -46.9], [50.5, -40.8], [36, -35.4], [33.4, -28.6], [36, -15], [47, -4.5], [55, 15], [53, 25.2], [57.7, 34], [59.3, 38], [60, 42.6], [60.8, 45.4], [65.3, 51.8], [62.3, 54.2], [56.4, 49.8], [42.6, 55], [27, 56.2], [12.8, 53.6], [-3.6, 55.2], [-25.4, 51.4], [-30, 23.4], [-57.4, 23.9], [-66.1, 23.2], [-66.9, 19.3], [-61.4, 16.3], [-52.8, 13.4], [-52.3, 6.9], [-55.5, 3.5], [-57.8, -2], [-61, -12], [-62, -20], [-67.6, -28.3], [-71.3, -28], [-73.4, -36.4], [-69.8, -37.8], [-58.4, -48], [-58.2, -60.1], [-51.4, -60.95], [-51, -58.6], [-49.3, -54.4], [-45, -53.6], [-40, -53.6], [-29.5, -58.6], [-29.2, -61.8], [-25, -68], [-28.9, -75], [-28.2, -78], [-28, -82], [-26, -89.4], [-20.6, -92.6]];
const paving = { kit: "ground-surface", name: "Pflaster der Altstadt", seed: 1, shape: { type: "area", points: P(TOWN), holes: [P(MARKET)] }, params: { kind: "setts", lift: 0.01, brim: 0.01 } };
export const kits = [wall, tower, ground], structures = [paving, ...walls, ...gates, ...towers];

// The town wall with its gates and towers, and the paving of the old town inside. Everything stands on flat ground and has few points.
import { wall, tower } from "./kirche.mjs"; import { ground } from "./boden.mjs";
const R = (v) => Math.round(v * 100) / 100, P = (points) => points.map(([x, z]) => [x, 0, z]);
/** The corners, clockwise from the north gate. */
export const CORNERS = [[-17, -96], [20, -95], [46, -88], [76, -62], [83, -30], [82, 2], [74, 32], [61, 50], [38, 64], [6, 74], [-30, 72], [-62, 84], [-84, 94], [-116, 92], [-125, 50], [-130, 5], [-128, -36], [-104, -54], [-78, -62], [-74, -84], [-50, -94]];
const GATES = { 0: ["Nordtor", 16], 3: ["Leonhardsturm", 19], 7: ["Südtor", 15] }, ROUND = { 9: "Speckturm", 12: "Schlossturm", 17: "Eckturm" }, N = CORNERS.length;
/** The wall ends in the cheek of a gate tower, outside its passage. */
const towards = (a, b, d = 3) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [R(a[0] + ((b[0] - a[0]) * d) / l), R(a[1] + ((b[1] - a[1]) * d) / l)]; };
const pieces = []; let run = []; for (let i = 0; i <= N; i++) { const p = CORNERS[i % N]; run.push(p); if (GATES[i % N] && run.length > 1) { pieces.push(run); run = [p]; } }
/** The small gate at the end of the church lane. */
const CHURCH_GATE = [-129, -8];
const walls = pieces.map((q, i) => { const points = [towards(q[0], q[1]), ...q.slice(1, -1), towards(q.at(-1), q.at(-2))]; let at = 0, gate;
  for (let k = 1; k < points.length; k++) { const [a, b] = [points[k - 1], points[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = ((CHURCH_GATE[0] - a[0]) * (b[0] - a[0]) + (CHURCH_GATE[1] - a[1]) * (b[1] - a[1])) / l, off = Math.abs((CHURCH_GATE[0] - a[0]) * (b[1] - a[1]) - (CHURCH_GATE[1] - a[1]) * (b[0] - a[0])) / l; if (t > 0 && t < l && off < 1.5) gate = R(at + t); at += l; }
  return { kit: "rubble-wall", name: `Stadtmauer ${i + 1}`, seed: i + 1, shape: { type: "line", closed: false, points: P(points), ...(gate ? { openings: [{ at: gate, width: 2.6, kind: "gate" }] } : {}) }, params: { height: 4.2, thick: 1, stone: "warm", coping: "slate", spring: 1.7, arch: 1.2 } }; });
const spot = (name, [x, z], angle, size, params, seed) => ({ kit: "town-tower", name, seed, shape: { type: "spot", position: [x, 0, z], angle: R(angle), size }, params });
const gates = Object.entries(GATES).map(([i, [name, high]]) => { const a = CORNERS[(+i + N - 1) % N], b = CORNERS[+i + 1]; return spot(name, CORNERS[i], (Math.atan2(a[1] - b[1], b[0] - a[0]) * 180) / Math.PI, [7, high, 6.4], { plan: "square", stone: "warm", roof: "hip", pitch: 60, overhang: 0.2, head: "none", gate: 3.6, gateHeight: 4.2, slits: 2, dormers: 1, finial: 0.8 }, +i + 1); });
const towers = Object.entries(ROUND).map(([i, name], k) => spot(name, CORNERS[i], 0, [5.4, [13, 12, 14][k], 5.4], { plan: "round", stone: "warm", roof: "cone", pitch: 58, head: "none", slits: 2, finial: 1 }, +i));
/** One paved area for streets and yards, with a hole for the worn paving of the market. */
const HOLE = [[-34, -58], [30, -58], [30, 8], [-34, 8]];
const PAVED = [[-20.3, -97], [-13.7, -97], [14, -84], [44, -80], [75.2, -65.4], [78.8, -59.9], [66, -38], [66, 4], [68, 30], [64.3, 48.7], [59.3, 53.1], [24, 62], [-8, 62], [-22, 57], [-52, 58], [-64, 30], [-70, 8], [-71, -52], [-60, -72], [-46, -84]];
const paving = [{ kit: "ground-surface", name: "Altstadtpflaster", seed: 1, shape: { type: "area", points: P(PAVED), holes: [P(HOLE)] }, params: { kind: "setts" } }];
export const kits = [wall, tower, ground], structures = [...paving, ...walls, ...gates, ...towers];

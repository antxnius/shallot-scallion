// Every street, road and path of the town, drawn with the road kit of the program: few points, a radius for every bend, junctions by themselves.
// The kit is the one of the program (src/kits/line/town-road.ts) with the surfaces of this world, inside the wall all streets are one paving (mauer.mjs).
import { readFileSync } from "node:fs"; import { num, pick, P as part } from "./stadthaus.mjs"; import { townRoad } from "../../../src/kits/line/town-road.ts"; import { buildCurve } from "../../../src/core/curve.ts";
const [road, left, right] = townRoad.root.children, P = townRoad.params;
/** Same colour and size as the paving of the market (platz.mjs) and the yards (boden.mjs), so that no seam shows where they meet. */
const SURFACES = [["setts", "Pflaster", "Setts", { material: "setts", color: [0.84, 0.835, 0.825], uv: [8, 8] }], ["gravel", "Kies", "Gravel", { material: "gravel", color: [0.98, 0.95, 0.89], uv: [3.2, 3.2], fringe: 0.3 }], ["earth", "Erde", "Earth", { material: "earth", color: [1, 1.1, 1.2], uv: [5, 5], fringe: 0.45 }]];
export const street = { ...townRoad, id: "herborn-street", name: { en: "Street of the old town", de: "Straße in Herborn" }, description: { en: "Setts, gravel or earth, with the surfaces of this town. Streets join by themselves where they meet.", de: "Pflaster, Kies oder Erde mit den Belägen dieser Stadt. Straßen verbinden sich von selbst, wo sie sich treffen." },
  params: { ...P, surface: pick("setts", "Belag", "Surface", SURFACES.map(([k, de, en]) => [k, de, en])), width: num(1, 12, 0.1, 4, "Breite", "Width", "m"), pavement: { ...P.pavement, default: "none" }, line: { ...P.line, default: false }, grass: { ...P.grass, default: 0 }, middle: num(0, 1, 0.05, 0, "Gras in der Mitte", "Grass in the middle") },
  parts: { ...townRoad.parts, ...Object.fromEntries([0, 1].map((v) => ["blade" + v, part("stGras", [[1.3, 0.42, 1.1], [1.1, 0.3, 1.1]][v], "x", { variant: v }, { length: [0.3, 2], height: [0.3, 2], width: [0.3, 2] })]))},
  root: { ...townRoad.root, children: [{ ...road, surfaces: SURFACES.map(([k, , , look]) => ({ when: `surface == '${k}'`, ...look })), pavement: { material: "slabs", uv: [2.4, 2.4], color: [0.8, 0.79, 0.77] }, kerb: { material: "ashlar", color: [0.62, 0.6, 0.57], uv: [1.3, 1.3] }, line: { when: "line && surface == 'setts'", material: "plaster" } }, left, right,
    // It keeps off both ends, where the way runs into another one.
    { type: "along", id: "blades", when: "middle > 0", spacing: 0.8, margin: [7, 7], cornerAngle: 180, post: { type: "choice", when: "rand(7) < middle * 1.4", offset: [0, 0.03, "0.5 * (rand(5) - 0.5)"], options: [0, 1].map((v) => ({ node: { type: "part", part: "blade" + v, scale: "0.45 + 0.25 * random", rotate: [0, "360 * random", 0], tint: [1.3, 1.34, 1.02], jitter: { shade: 0.12 } } })) } }] } };
/** name, belag, breite, punkte, bogen (radius at every point). */
export const roads = JSON.parse(readFileSync(new URL("./strassen-linien.json", import.meta.url), "utf8"));
const shape = (r) => ({ type: "line", points: r.punkte.map(([x, z]) => [x, 0, z]), bends: r.bogen });
export const structures = roads.map((r, i) => ({ kit: street.id, name: r.name, seed: 700 + i, shape: shape(r), params: { surface: r.belag, width: r.breite, grass: r.gras ?? 0, middle: r.mitte ?? (r.belag === "earth" ? 0.6 : 0) } }));
/** The middle line as it is built, one point on every `step` metres. */
export function middle(name, step = 1.7) { const c = buildCurve(shape(roads.find((r) => r.name === name)).points, false, false, roads.find((r) => r.name === name).bogen), n = Math.round(c.total / step), out = []; let i = 0;
  for (let k = 0; k <= n; k++) { const s = (c.total * k) / n; while (i < c.dirs.length - 1 && c.at[i + 1] < s) i++; const t = (s - c.at[i]) / (c.at[i + 1] - c.at[i] || 1); out.push([0, 2].map((e) => c.points[i][e] + (c.points[i + 1][e] - c.points[i][e]) * t)); } return out; }
export const kits = [street];

// Short helpers for everything green: each call places one structure. gaerten.mjs (inside the wall) and umland.mjs (outside) use them.
import { builtinKits } from "../../../src/kits/index.ts"; import * as land from "./boden.mjs"; import * as green from "./gruen.mjs"; import { fern } from "./fern.mjs";
export const structures = [], kits = [...land.kits, ...green.kits, fern, ...builtinKits];
const R = (v) => Math.round(v * 10) / 10, P = (points) => points.map(([x, z]) => [R(x), 0, R(z)]); let seed = 1;
export const line = (kit, name, points, params = {}, more = {}) => structures.push({ kit, name, seed: seed++, shape: { type: "line", closed: false, points: P(points), ...more }, params });
export const area = (kit, name, points, params = {}, holes) => structures.push({ kit, name, seed: seed++, shape: { type: "area", points: P(points), ...(holes ? { holes: holes.map(P) } : {}) }, params });
export const spot = (kit, name, [x, z], angle, size, params = {}) => structures.push({ kit, name, seed: seed++, shape: { type: "spot", position: [x, 0, z], angle, size }, params });
export const path = (name, points, wide, lift = 0.05) => line("park-path", name, points, { wide, lift }, { smooth: true });
export const trees = (name, points, kind, params = {}) => line("light-trees", name, points, { kind, vary: 0.2, ...params }, { smooth: true }), single = (name, points, kind, params = {}) => points.length === 1 ? spot("light-tree", name, points[0], 0, [6, 9, 6], { kind, ...params }) : line("light-trees", name, points, { kind, at: "points", vary: 0.2, ...params });
export const bushes = (name, points, params = {}) => line("light-bushes", name, points, { kind: "mixed", ...params }, { smooth: true }), reeds = (name, points, params = {}) => bushes(name, points, { kind: "reed", ...params }), grass = (name, points, params = {}) => bushes(name, points, { kind: "grass", ...params });
export const hedge = (name, points, high = 1.3) => line("light-hedge", name, points, { high }), stones = (name, points, high = 1.2) => line("light-hedge", name, points, { kind: "wall", high, stone: "brown" });
export const bench = (at, angle) => spot("light-street-things", "Bank", at, angle, [1.9, 1, 0.8], { kind: "bench" });
/** A bed or a field: its middle line, the width, what grows there. */
export const bed = (name, points, wide, plant, params = {}) => line("garden-rows", name, points, { wide, plant, ...(plant === "cabbage" ? { apart: 0.75 } : plant === "flowers" ? { gap: 0.45, apart: 0.75, ridge: 0.05 } : {}), ...params }, points.length > 2 ? { smooth: true } : {});
export const meadow = (name, points, room, params = {}) => area("light-meadow", name, points, { room, lawn: "green", ...params }), graves = (name, points, params = {}) => line("grave-stones", name, points, params);
export const yard = (name, points, bright = 1.1, soft = 0.5) => area("ground-surface", name, points, { kind: "gravel", lift: 0.03, bright, ...(soft ? { soft } : {}) });
/** A mown lawn inside the paving. */
export const lawn = (name, points) => area("ground-surface", name, points, { kind: "lawn", lift: 0.02, soft: 0.4 });
export const house = (name, at, angle, size, params) => spot("distant-house", name, at, angle, size, { bay: 1.3, trim: "white", wood: "brown", covering: "slate", ...params });

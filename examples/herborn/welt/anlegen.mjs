// Short helpers for everything green: each call places one structure. gaerten.mjs (inside the wall) and umland.mjs (outside) use them.
import { builtinKits } from "../../../src/kits/index.ts"; import * as land from "./boden.mjs"; import * as green from "./gruen.mjs"; import { fern } from "./fern.mjs";
export const structures = [], kits = [...land.kits, ...green.kits, fern, ...builtinKits];
const R = (v) => Math.round(v * 10) / 10, P = (points) => points.map(([x, z]) => [R(x), 0, R(z)]); let seed = 1;
export const line = (kit, name, points, params = {}, more = {}) => structures.push({ kit, name, seed: seed++, shape: { type: "line", closed: false, points: P(points), ...more }, params });
export const area = (kit, name, points, params = {}, holes) => structures.push({ kit, name, seed: seed++, shape: { type: "area", points: P(points), ...(holes ? { holes: holes.map(P) } : {}) }, params });
export const spot = (kit, name, [x, z], angle, size, params = {}) => structures.push({ kit, name, seed: seed++, shape: { type: "spot", position: [x, 0, z], angle, size }, params });
export const trees = (name, points, kind, params = {}) => line("light-trees", name, points, { kind, vary: 0.2, fine: false, ...params }, { smooth: true }), single = (name, points, kind, params = {}) => points.length === 1 ? spot("light-tree", name, points[0], 0, [6, 9, 6], { kind, ...params }) : line("light-trees", name, points, { kind, at: "points", vary: 0.2, ...params });
export const bushes = (name, points, params = {}) => line("light-bushes", name, points, { kind: "mixed", ...params }, { smooth: true }), reeds = (name, points, params = {}) => bushes(name, points, { kind: "reed", ...params }), grass = (name, points, params = {}) => bushes(name, points, { kind: "grass", ...params });
export const hedge = (name, points, high = 1.3) => line("light-hedge", name, points, { high }), stones = (name, points, high = 1.2) => line("light-hedge", name, points, { kind: "wall", high, stone: "brown" });
export const bench = (at, angle) => spot("light-street-things", "Bank", at, angle, [1.9, 1, 0.8], { kind: "bench" });
/** A bed or a field: its middle line, the width, what grows there. */
export const bed = (name, points, wide, plant, params = {}) => line("garden-rows", name, points, { wide, plant, ...(plant === "cabbage" ? { apart: 0.75 } : plant === "flowers" ? { gap: 0.45, apart: 0.9, ridge: 0.05 } : {}), ...params }, points.length > 2 ? { smooth: true } : {});
export const meadow = (name, points, room, params = {}, holes) => area("light-meadow", name, points, { room, lawn: "none", tall: 0.1, size: 0.75, soft: 4, ...params }, holes), graves = (name, points, params = {}) => line("grave-stones", name, points, params);
export const yard = (name, points, bright = 1.1, soft = 0.5, lift = 0.03) => area("ground-surface", name, points, { kind: "gravel", lift, bright, ...(soft ? { soft } : {}) });
/** A lawn inside the paving, with a stone edge. */
export const lawn = (name, points) => area("light-meadow", name, points, { kerb: true, lawn: "green", soft: 4, room: 4, size: 0.45, tall: 0, flowers: 0.25, falloff: 0.5 });
export const house = (name, at, angle, size, params) => spot("distant-house", name, at, angle, size, { bay: 1.3, trim: "white", wood: "brown", covering: "slate", ...params });

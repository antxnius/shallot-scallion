// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// What stands in the field: nothing but kit ids and shapes, as it would be stored or sent.

import { createPlacement } from "../../../src/index.ts";
import { builtinKit } from "../../../src/kits/index.ts";
import { terrain } from "./ground.js";

/** @typedef {import("../../../src/index.ts").Shape} Shape */
/** @typedef {import("../../../src/index.ts").Params} Params */

/** @param {string} kit @param {Shape} shape @param {number} seed @param {Params} [params] */
export function place(kit, shape, seed, params) {
  const found = builtinKit(kit);
  if (!found) throw new Error(`there is no built-in kit "${kit}"`);
  return createPlacement(found, shape, { seed, params });
}

/**
 * Four walls and a roof. Walls and roofs do not follow the ground, so the floor height is chosen here.
 * @param {number} x @param {number} z corner with the lowest x and z
 * @returns {[string, import("../../../src/index.ts").Placement][]}
 */
function house(x, z) {
  const [length, width, height] = [6, 4, 2.6];
  const y = Math.min(terrain.height(x, z), terrain.height(x + length, z), terrain.height(x, z + width), terrain.height(x + length, z + width));
  /** @param {number} px @param {number} pz @param {number} angle @param {number} size @param {import("../../../src/index.ts").FaceShape["openings"]} openings @returns {Shape} */
  const wall = (px, pz, angle, size, openings) => ({ type: "face", origin: [px, y, pz], angle, length: size, height, openings });
  // The front of a wall is on the right of its direction, so walk around the house with the inside on the left.
  return [
    ["house south", place("timber-frame-wall", wall(x, z + width, 0, length, [{ x: 1.2, y: 1, width: 0.8, height: 0.8, kind: "window" }, { x: 4, y: 1, width: 0.8, height: 0.8, kind: "window" }]), 11)],
    ["house east", place("timber-frame-wall", wall(x + length, z + width, 90, width, []), 12)],
    ["house north", place("timber-frame-wall", wall(x + length, z, 180, length, []), 13)],
    ["house west", place("timber-frame-wall", wall(x, z, 270, width, [{ x: 1.5, y: 0, width: 1, height: 2, kind: "door" }]), 14)],
    ["house roof", place("gable-roof", { type: "spot", position: [x + length / 2, y + height, z + width / 2], size: [length, 2.4, width] }, 15)],
  ];
}

/** @returns {[string, import("../../../src/index.ts").Placement][]} */
export function village() {
  return [
    ["road", place("dirt-path", { type: "line", smooth: true, points: [[-40, 0, 8], [-18, 0, 4], [0, 0, 6], [20, 0, 1], [44, 0, 4]] }, 1)],
    ["fence", place("post-and-rail-fence", { type: "line", points: [[-22, 0, 0], [-4, 0, 1], [8, 0, 0], [8, 0, -14], [-22, 0, -14]], closed: true, openings: [{ at: 24, width: 1.6, kind: "gate" }] }, 2)],
    ["wattle", place("wattle-fence", { type: "line", points: [[14, 0, -3], [22, 0, -4], [27, 0, -10]] }, 3)],
    ["stones", place("dry-stone-wall", { type: "line", points: [[-26, 0, 12], [-8, 0, 11], [6, 0, 12], [14, 0, 9]] }, 4)],
    ["paving", place("paving", { type: "area", points: [[16, 0, 8], [26, 0, 7], [27, 0, 15], [17, 0, 16]] }, 5)],
    ["stall", place("market-stall", { type: "spot", position: [21, terrain.height(21, 12), 12], angle: 180, size: [2.6, 2.4, 1.8] }, 6)],
    ["trees", place("woodland", { type: "area", points: [[-40, 0, -22], [30, 0, -20], [34, 0, -46], [-36, 0, -48]] }, 7)],
    ...house(28, 9),
  ];
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The ground and how structures stand on it. The rules are in src/project, so that the command line
// and games put a project on the ground exactly like the editor.

import { buildCurve } from "../../src/core/curve.ts";
import type { Shape, Vec3 } from "../../src/index.ts";
import { faceEnd, spotPoint } from "../../src/project/ground.ts";

export { directionOf, faceEnd, groundBelow, hills, houseGround, onGround, spotPoint, terrainOf } from "../../src/project/ground.ts";

/** Outline of a shape on the ground, for the guide lines and for finding the nearest place. */
export function footprint(shape: Shape): Vec3[] {
  if (shape.type === "line") return buildCurve(shape.points, shape.closed === true, shape.smooth === true, shape.bends)?.points ?? shape.points;
  if (shape.type === "area") return [...shape.points, shape.points[0]];
  if (shape.type === "face") {
    const [x, z] = faceEnd(shape);
    return [shape.origin, [x, shape.origin[1], z]];
  }
  const [a, b] = [shape.size[0] / 2, shape.size[2] / 2];
  return ([[-a, -b], [a, -b], [a, b], [-a, b], [-a, -b]] as const).map(([u, v]) => {
    const [x, z] = spotPoint(shape, u, v);
    return [x, shape.position[1], z];
  });
}

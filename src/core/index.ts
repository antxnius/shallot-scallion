// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

export * from "./types.ts";
export { ScallionError } from "./check.ts";
export type { Problem, ProblemCode, Result } from "./check.ts";
export { DEFAULT_LIMITS, HARD_LIMITS, KIT_LIMITS, MAX_COORDINATE, resolveLimits } from "./limits.ts";
export { LOCALS, prepareKit, validateKit } from "./validate.ts";
export type { PreparedKit } from "./validate.ts";
export { validateShape } from "./shape.ts";
export { checkParams, defaultParams, resolveParams } from "./params.ts";
export { generate } from "./generate.ts";
export { toleranceOf } from "./builder.ts";
export { addCost, cost, emptyCost, pickPart } from "./query.ts";
export type { Cost, Hit, Ray } from "./query.ts";
export { Collection, diffLayouts } from "./collection.ts";
export type { CollectionChanges, CollectionOptions, LayoutChange } from "./collection.ts";
export {
  createPlacement,
  decodePlacement,
  encodePlacement,
  fromBase64Url,
  fromShareCode,
  generatePlacement,
  matchKit,
  toBase64Url,
  toShareCode,
  validatePlacement,
  WIRE_FORMAT,
} from "./wire.ts";
export type { KitMatch } from "./wire.ts";
export { FUNCTIONS, parseExpression, ExpressionError } from "./expression.ts";
export * as dmath from "./dmath.ts";
export { hashString, mix, random01 } from "./hash.ts";
export { IDENTITY, qalong, qconj, qeuler, qmul, qnorm, qrot, qyaw } from "./vec.ts";

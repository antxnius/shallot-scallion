// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Limits } from "./types.ts";

export const DEFAULT_LIMITS: Readonly<Limits> = Object.freeze({
  maxPoints: 256,
  maxOpenings: 64,
  maxDimension: 2000,
  maxInstances: 20000,
  maxVertices: 200000,
  maxColliders: 10000,
  maxSteps: 100000,
});

/** Upper bounds even for callers that raise the limits. */
export const HARD_LIMITS: Readonly<Limits> = Object.freeze({
  maxPoints: 1024,
  maxOpenings: 256,
  maxDimension: 10000,
  maxInstances: 500000,
  maxVertices: 4000000,
  maxColliders: 200000,
  maxSteps: 2000000,
});

/** Fixed limits for kit files. */
export const KIT_LIMITS = Object.freeze({
  maxNodes: 512,
  maxNesting: 16,
  maxParts: 128,
  maxParams: 32,
  maxOptions: 32,
  maxText: 2000,
  maxListLength: 64,
  maxErrors: 50,
});

/** Largest coordinate in metres. */
export const MAX_COORDINATE = 100000;

/** Nothing may be placed further out than this, or be larger. */
export const MAX_REACH = 1000000;

/**
 * Budget for work inside a node that is not a step of its own (grid rows, scatter candidates, points
 * on a line, expressions). One unit is roughly 10 ns, so the default limits allow about a second.
 */
export function maxWork(limits: Limits): number {
  return 1e7 + limits.maxSteps * 900;
}

/** Combine limits: `options` replaces the defaults, `kit` may only lower the result. */
export function resolveLimits(options?: Partial<Limits>, kit?: Partial<Limits>): Limits {
  const out: Limits = { ...DEFAULT_LIMITS };
  for (const key of Object.keys(DEFAULT_LIMITS) as (keyof Limits)[]) {
    const o = options?.[key];
    if (typeof o === "number" && o >= 0) out[key] = Math.min(HARD_LIMITS[key], Math.floor(o));
    const k = kit?.[key];
    if (typeof k === "number" && k >= 0) out[key] = Math.min(out[key], Math.floor(k));
  }
  return out;
}

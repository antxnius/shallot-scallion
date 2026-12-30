// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { shorten } from "./check.ts";
import type { Kit, NumberParam, Param, Params, ParamValue } from "./types.ts";

/** Parameters are kept with four decimals, which is also what travels over the network. */
export function roundParam(v: number): number {
  return Math.round(v * 10000) / 10000 || 0;
}

export function stepOf(p: NumberParam): number {
  return p.step ?? (p.type === "integer" ? 1 : 0.01);
}

function snap(p: NumberParam, v: number): number {
  const step = stepOf(p);
  return roundParam(Math.max(p.min, Math.min(p.max, p.min + Math.round((v - p.min) / step) * step)));
}

export function defaultOf(p: Param): ParamValue {
  return p.type === "number" || p.type === "integer" ? snap(p, p.default) : p.default;
}

export function defaultParams(kit: Kit): Params {
  return resolveParams(kit, {}).params;
}

/**
 * Fill in defaults and bring every value into its allowed range and step.
 * Wrong or unknown entries never fail; they are reported in `notes`.
 */
export function resolveParams(kit: Kit, given: unknown): { params: Params; notes: string[] } {
  const params: Params = {};
  const notes: string[] = [];
  const defs = kit.params ?? {};
  const input = (typeof given === "object" && given !== null && !Array.isArray(given) ? given : {}) as Params;
  for (const name of Object.keys(defs)) {
    const p = defs[name];
    const v: unknown = Object.hasOwn(input, name) ? input[name] : undefined;
    let ok = v === undefined;
    params[name] = defaultOf(p);
    if (p.type === "boolean") {
      if (typeof v === "boolean") {
        params[name] = v;
        ok = true;
      }
    } else if (p.type === "choice") {
      if (typeof v === "string" && p.options.some((o) => o.value === v)) {
        params[name] = v;
        ok = true;
      }
    } else if (typeof v === "number" && Number.isFinite(v)) {
      params[name] = snap(p, v);
      ok = v >= p.min && v <= p.max;
    }
    if (!ok) notes.push(`${name}: ${shorten(v)} is not allowed, using ${String(params[name])}`);
  }
  let unknown = 0;
  for (const name of Object.keys(input)) {
    if (!Object.hasOwn(defs, name) && unknown++ < 5) notes.push(`${shorten(name)}: the kit has no such parameter`);
  }
  return { params, notes };
}

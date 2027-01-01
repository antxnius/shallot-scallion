// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { isSafeId, shorten } from "./check.ts";
import type { Problem } from "./check.ts";
import { KIT_LIMITS } from "./limits.ts";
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

/** Number of letters to change, add, leave out or swap with the next one to get from one word to the other. */
function difference(a: string, b: string): number {
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let k = 1; k <= b.length; k++) {
      let best = Math.min(last[k] + 1, row[k - 1] + 1, last[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
      if (i > 1 && k > 1 && a[i - 1] === b[k - 2] && a[i - 2] === b[k - 1]) best = Math.min(best, before[k - 2] + 1);
      row.push(best);
    }
    before = last;
    last = row;
  }
  return last[b.length];
}

/** The word that was probably meant, or undefined. Capitals, "-" and "_" do not count. */
export function nearest(word: string, known: readonly string[]): string | undefined {
  // Names and values have at most 64 letters, see isSafeId().
  if (word.length > 64) return undefined;
  const plain = (s: string): string => s.toLowerCase().replace(/[-_ ]/g, "");
  const wanted = plain(word);
  let best: string | undefined;
  let least = Infinity;
  for (const k of known) {
    const d = difference(wanted, plain(k));
    if (d < least && d <= Math.max(1, Math.floor(Math.min(wanted.length, k.length) / 3))) {
      least = d;
      best = k;
    }
  }
  return best;
}

/**
 * Every wrong entry of `given`, one problem each with the name of the parameter as `path`: names the
 * kit does not have and values it does not allow. `values.suggestion` holds the name or option that was
 * probably meant. Empty if all is well. resolveParams() and generate() replace the same entries
 * silently or with a note, this function is for callers that want to refuse them.
 *
 * Numbers between two steps are fine, they are rounded. Wrong values of known parameters always come
 * first and are never left out; of unknown names the first 50 are listed and the rest are counted.
 */
export function checkParams(kit: Kit, given: unknown): Problem[] {
  if (given === undefined) return [];
  if (typeof given !== "object" || given === null || Array.isArray(given)) {
    return [{ path: "", message: `expected an object with parameters, got ${shorten(given)}`, code: "not-object", values: { got: shorten(given) } }];
  }
  const out: Problem[] = [];
  const defs = kit.params ?? {};
  const names = Object.keys(defs);
  const input = given as Record<string, unknown>;
  for (const path of names) {
    const p = defs[path];
    const v = Object.hasOwn(input, path) ? input[path] : undefined;
    if (v === undefined) continue;
    const got = shorten(v);
    if (p.type === "boolean") {
      if (typeof v !== "boolean") out.push({ path, message: `expected true or false, got ${got}`, code: "not-boolean", values: { got } });
    } else if (p.type === "choice") {
      const options = p.options.map((o) => o.value);
      if (typeof v === "string" && options.includes(v)) continue;
      const suggestion = typeof v === "string" ? nearest(v, options) : undefined;
      const message = `expected one of ${options.join(", ")}, got ${got}${suggestion ? `; did you mean "${suggestion}"?` : ""}`;
      out.push({ path, message, code: "bad-option", values: { options: options.join(", "), got, ...(suggestion ? { suggestion } : {}) } });
    } else if (typeof v !== "number" || !Number.isFinite(v)) out.push({ path, message: `expected a number, got ${got}`, code: "not-number", values: { got } });
    else if (v < p.min || v > p.max) out.push({ path, message: `must be between ${p.min} and ${p.max}, got ${v}`, code: "out-of-range", values: { min: p.min, max: p.max, got: v } });
    else if (p.type === "integer" && !Number.isInteger(v)) out.push({ path, message: `expected a whole number, got ${v}`, code: "not-number", values: { got: v } });
  }
  const unknown = Object.keys(input).filter((name) => !Object.hasOwn(defs, name));
  let listed = false;
  for (const name of unknown.slice(0, KIT_LIMITS.maxErrors)) {
    const suggestion = nearest(name, names);
    let hint = suggestion ? `; did you mean "${suggestion}"?` : "";
    if (!hint && !listed) {
      hint = names.length ? `; it has ${names.join(", ")}` : "; it has none at all";
      listed = true;
    }
    out.push({ path: isSafeId(name) ? name : shorten(name), message: `the kit has no such parameter${hint}`, code: "unknown-field", values: { name: shorten(name), ...(suggestion ? { suggestion } : {}) } });
  }
  const rest = unknown.length - KIT_LIMITS.maxErrors;
  if (rest > 0) out.push({ path: "", message: `${rest} more names the kit does not have`, code: "too-many", values: { max: KIT_LIMITS.maxErrors, got: unknown.length } });
  return out;
}

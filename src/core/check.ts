// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { KIT_LIMITS } from "./limits.ts";

/** Kind of a common problem, for programs that show their own texts. */
export type ProblemCode =
  | "not-object"
  | "not-list"
  | "not-number"
  | "not-boolean"
  | "not-text"
  | "unknown-field"
  | "bad-name"
  | "bad-option"
  | "bad-version"
  | "bad-expression"
  | "unknown-variable"
  | "unknown-part"
  | "out-of-range"
  | "too-few"
  | "too-many"
  | "too-long"
  | "too-large"
  | "missing"
  | "duplicate";

export interface Problem {
  /** Where the problem is, e.g. "root.children[2].spacing". */
  path: string;
  /** Complete explanation in English. */
  message: string;
  code?: ProblemCode;
  /** The numbers and names in the message. */
  values?: Record<string, string | number>;
}

export type Result<T> = { ok: true; value: T } | { ok: false; errors: Problem[] };

/** Thrown by generate() and friends when input is not valid. */
export class ScallionError extends Error {
  readonly errors: Problem[];

  constructor(what: string, errors: Problem[]) {
    super(`${what}: ${errors.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message)).join("; ")}`);
    this.name = "ScallionError";
    this.errors = errors;
  }
}

export function unwrap<T>(what: string, result: Result<T>): T {
  if (!result.ok) throw new ScallionError(what, result.errors);
  return result.value;
}

type Fields = Record<string, unknown>;

const FORBIDDEN = new Set(["__proto__", "constructor", "prototype", "toString", "valueOf", "hasOwnProperty"]);
const ID = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

export function isSafeId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value) && !FORBIDDEN.has(value);
}

export function shorten(value: unknown): string {
  if (typeof value === "string") return `"${value.length > 40 ? `${value.slice(0, 40)}...` : value}"`;
  if (value === null || typeof value === "number" || typeof value === "boolean" || value === undefined) return String(value);
  return Array.isArray(value) ? "a list" : `a value of type ${typeof value}`;
}

/** Collects errors while reading untrusted data field by field. */
export class Checker {
  readonly errors: Problem[] = [];

  fail(path: string, message: string, code?: ProblemCode, values?: Problem["values"]): void {
    if (this.errors.length < KIT_LIMITS.maxErrors) this.errors.push({ path, message, ...(code ? { code } : {}), ...(values ? { values } : {}) });
  }

  /** Own enumerable fields of an object, without a prototype. Unknown names are errors. */
  fields(value: unknown, path: string, allowed: readonly string[]): Fields | null {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      this.fail(path, `expected an object, got ${shorten(value)}`, "not-object", { got: shorten(value) });
      return null;
    }
    const out: Fields = Object.create(null);
    let unknown = 0;
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) {
        if (unknown++ < 5) this.fail(path, `unknown field ${shorten(key)}`, "unknown-field", { name: shorten(key) });
      } else if ((value as Fields)[key] !== undefined) out[key] = (value as Fields)[key];
    }
    return out;
  }

  /** Entries of a name-to-value table. */
  entries(value: unknown, path: string, max: number): [string, unknown][] {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      this.fail(path, `expected an object, got ${shorten(value)}`, "not-object", { got: shorten(value) });
      return [];
    }
    const keys = Object.keys(value);
    if (keys.length > max) {
      this.fail(path, `at most ${max} entries, got ${keys.length}`, "too-many", { max, got: keys.length });
      return [];
    }
    return keys.flatMap((key): [string, unknown][] => {
      if (isSafeId(key)) return [[key, (value as Fields)[key]]];
      this.fail(path, `name ${shorten(key)} is not allowed (letters, digits, _ and -, starting with a letter)`, "bad-name", { got: shorten(key) });
      return [];
    });
  }

  list(value: unknown, path: string, min: number, max: number): unknown[] | null {
    if (!Array.isArray(value)) this.fail(path, `expected a list, got ${shorten(value)}`, "not-list", { got: shorten(value) });
    else if (value.length < min) this.fail(path, `needs at least ${min} entries, got ${value.length}`, "too-few", { min, got: value.length });
    else if (value.length > max) this.fail(path, `at most ${max} entries, got ${value.length}`, "too-many", { max, got: value.length });
    else return value;
    return null;
  }

  number(value: unknown, path: string, min: number, max: number): number {
    if (typeof value !== "number" || !Number.isFinite(value)) this.fail(path, `expected a finite number, got ${shorten(value)}`, "not-number", { got: shorten(value) });
    else if (value < min || value > max) this.fail(path, `must be between ${min} and ${max}, got ${value}`, "out-of-range", { min, max, got: value });
    else return value === 0 ? 0 : value;
    return Math.max(min, Math.min(max, 0));
  }

  bool(value: unknown, path: string): boolean {
    if (typeof value !== "boolean") this.fail(path, `expected true or false, got ${shorten(value)}`, "not-boolean", { got: shorten(value) });
    return value === true;
  }

  text(value: unknown, path: string, max: number): string {
    if (typeof value !== "string") this.fail(path, `expected text, got ${shorten(value)}`, "not-text", { got: shorten(value) });
    else if (value.length > max) this.fail(path, `longer than ${max} characters`, "too-long", { max });
    else return value;
    return "";
  }

  id(value: unknown, path: string): string {
    if (isSafeId(value)) return value;
    this.fail(path, `expected a name (letters, digits, _ and -, starting with a letter), got ${shorten(value)}`, "bad-name", { got: shorten(value) });
    return "";
  }

  oneOf<T extends string>(value: unknown, path: string, options: readonly T[]): T {
    if (options.includes(value as T)) return value as T;
    this.fail(path, `expected one of ${options.join(", ")}, got ${shorten(value)}`, "bad-option", { options: options.join(", "), got: shorten(value) });
    return options[0];
  }

  vector(value: unknown, path: string, size: number, min: number, max: number): number[] {
    const list = this.list(value, path, size, size);
    return Array.from({ length: size }, (_, i) => (list ? this.number(list[i], `${path}[${i}]`, min, max) : Math.max(min, 0)));
  }

  result<T>(value: T): Result<T> {
    return this.errors.length ? { ok: false, errors: this.errors } : { ok: true, value };
  }
}

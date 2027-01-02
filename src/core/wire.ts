// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Compact binary form of a placement, for the network and for share codes.
//
//   magic 0xB5 | format | kit id | version (3 numbers) | kit hash (4 bytes) | seed
//   | shape | params | checksum (4 bytes)
//
// Lengths are whole centimetres, points are stored as differences. Numbers are LEB128 varints,
// signed ones zigzag encoded. Junctions of roads are finer: tenths of a millimetre. The decoder treats every byte as hostile.

import { ScallionError, isSafeId, unwrap } from "./check.ts";
import type { Problem, Result } from "./check.ts";
import { checkSeed, checkShapeType, generate } from "./generate.ts";
import { hex8, mix } from "./hash.ts";
import { KIT_LIMITS, resolveLimits } from "./limits.ts";
import { resolveParams, roundParam } from "./params.ts";
import { MAX_ARMS, MAX_LEAD, validateShape } from "./shape.ts";
import type { GenerateOptions, Kit, Layout, Limits, LineJoin, Params, Placement, RoadArm, Shape, Vec3 } from "./types.ts";
import { prepareKit } from "./validate.ts";
import type { PreparedKit } from "./validate.ts";

/** Written format. Roads with bends or junctions need the second one, everything else stays as it was. */
export const WIRE_FORMAT = 1;
const WIRE_ROADS = 2;
/** Largest accepted message in bytes. */
export const MAX_WIRE_BYTES = 16384;

const MAGIC = 0xb5;
const SHAPES = ["line", "face", "area", "spot"] as const;
const LINE_KINDS = ["gate", "gap"] as const;
const FACE_KINDS = ["door", "window", "gap"] as const;

class WireError extends Error {}

class Writer {
  readonly bytes: number[] = [];

  uint(v: number): void {
    let rest = v;
    while (rest >= 128) {
      this.bytes.push((rest % 128) + 128);
      rest = Math.floor(rest / 128);
    }
    this.bytes.push(rest);
  }

  int(v: number): void {
    this.uint(v < 0 ? -2 * v - 1 : 2 * v);
  }

  cm(v: number): void {
    this.int(Math.round(v * 100));
  }

  fine(v: number, digits: number): void {
    this.int(Math.round(v * digits));
  }

  text(s: string): void {
    this.uint(s.length);
    for (let i = 0; i < s.length; i++) this.bytes.push(s.charCodeAt(i));
  }

  word(v: number): void {
    this.bytes.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  }

  points(list: readonly Vec3[]): void {
    this.uint(list.length);
    const last = [0, 0, 0];
    for (const p of list) {
      for (let i = 0; i < 3; i++) {
        const c = Math.round(p[i] * 100);
        this.int(c - last[i]);
        last[i] = c;
      }
    }
  }
}

class Reader {
  readonly bytes: Uint8Array;
  at = 0;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  byte(): number {
    if (this.at >= this.bytes.length) throw new WireError("the data ends too early");
    return this.bytes[this.at++];
  }

  uint(max = 9007199254740991): number {
    let value = 0;
    let factor = 1;
    for (let i = 0; i < 8; i++) {
      const b = this.byte();
      value += (b & 127) * factor;
      if (b < 128) {
        if (b === 0 && i > 0) throw new WireError("a number is not in its shortest form");
        if (value > max) throw new WireError("a number is too large");
        return value;
      }
      factor *= 128;
    }
    throw new WireError("a number is too long");
  }

  int(): number {
    const v = this.uint();
    return v % 2 === 1 ? -(v + 1) / 2 : v / 2;
  }

  cm(): number {
    return this.int() / 100;
  }

  text(): string {
    const n = this.uint(64);
    let s = "";
    for (let i = 0; i < n; i++) s += String.fromCharCode(this.byte());
    return s;
  }

  word(): number {
    return ((this.byte() << 24) | (this.byte() << 16) | (this.byte() << 8) | this.byte()) >>> 0;
  }

  /** Read a count first and make sure that many entries can still follow. */
  count(max: number, bytesEach: number): number {
    const n = this.uint(max);
    if (n * bytesEach > this.bytes.length - this.at) throw new WireError("the data ends too early");
    return n;
  }

  points(max: number): Vec3[] {
    const n = this.count(max, 3);
    const last = [0, 0, 0];
    return Array.from({ length: n }, (): Vec3 => {
      for (let i = 0; i < 3; i++) last[i] += this.int();
      return [last[0] / 100, last[1] / 100, last[2] / 100];
    });
  }

  pick<T>(options: readonly T[]): T {
    return options[this.uint(options.length - 1)];
  }
}

function checksum(bytes: ArrayLike<number>, length: number): number {
  let h = 0x42617573;
  for (let i = 0; i < length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
  return mix(h, length);
}

const isRoad = (s: Shape): boolean => s.type === "line" && Boolean(s.bends || s.joins || s.stretch || s.room);

function writeShape(w: Writer, s: Shape): void {
  w.uint(SHAPES.indexOf(s.type));
  switch (s.type) {
    case "line":
      w.uint((s.closed ? 1 : 0) + (s.smooth ? 2 : 0) + (s.bends ? 4 : 0) + (s.joins ? 8 : 0) + (s.stretch ? 16 : 0) + (s.room ? 32 : 0));
      w.points(s.points);
      w.uint(s.openings?.length ?? 0);
      for (const o of s.openings ?? []) {
        w.cm(o.at);
        w.cm(o.width);
        w.uint(LINE_KINDS.indexOf(o.kind));
      }
      for (const r of s.bends ?? []) w.cm(r);
      if (s.stretch) for (const v of s.stretch) w.fine(v, 10000);
      if (s.room) {
        w.uint(s.room.length);
        let last = 0;
        for (const [at, left, right] of s.room) {
          const v = Math.round(at * 10000);
          w.uint(v - last);
          last = v;
          w.cm(left);
          w.cm(right);
        }
      }
      if (s.joins) w.uint(s.joins.length);
      for (const j of s.joins ?? []) {
        w.uint((j.tight ? 1 : 0) + 2 * (j.arms?.length ?? 0));
        w.fine(j.from, 10000);
        w.fine(j.to, 10000);
        // Measured from the first arm, which makes the numbers short.
        let last = [0, 0, 0];
        for (const a of j.arms ?? []) {
          const at = a.at.map((v) => Math.round(v * 10000));
          at.forEach((v, i) => w.int(v - last[i]));
          last = at;
          for (const v of a.dir) w.fine(v, 100000);
          for (const v of [a.width, a.left, a.right]) w.cm(v);
          for (const lead of [a.inLeft ?? [], a.inRight ?? [], a.bay ?? []]) {
            w.uint(lead.length);
            let from = [at[0], at[2]];
            for (const [x, z, dx, dz, wide] of lead) {
              const to = [x, z].map((v) => Math.round(v * 10000));
              to.forEach((v, i) => w.int(v - from[i]));
              from = to;
              w.fine(dx, 100000);
              w.fine(dz, 100000);
              w.cm(wide);
            }
          }
          if (a.bay) w.cm(a.bayWidth ?? a.width);
        }
      }
      break;
    case "face":
      w.points([s.origin]);
      w.uint(Math.round((s.angle ?? 0) * 100));
      w.cm(s.length);
      w.cm(s.height);
      w.uint(s.openings?.length ?? 0);
      for (const o of s.openings ?? []) {
        for (const v of [o.x, o.y, o.width, o.height]) w.cm(v);
        w.uint(FACE_KINDS.indexOf(o.kind));
      }
      break;
    case "area":
      w.points(s.points);
      w.uint(s.holes?.length ?? 0);
      for (const h of s.holes ?? []) w.points(h);
      w.points(s.avoid ?? []);
      break;
    case "spot":
      w.points([s.position]);
      w.uint(Math.round((s.angle ?? 0) * 100));
      for (const v of s.size) w.cm(v);
      break;
  }
}

function readShape(r: Reader, limits: Limits, format: number): Shape {
  const type = r.pick(SHAPES);
  const single = (): Vec3 => {
    const p = r.points(1);
    if (p.length !== 1) throw new WireError("a position is missing");
    return p[0];
  };
  if (type === "line") {
    const flags = r.uint(format === WIRE_ROADS ? 63 : 3);
    const shape: Shape = { type, points: r.points(limits.maxPoints) };
    if (flags & 1) shape.closed = true;
    if (flags & 2) shape.smooth = true;
    const n = r.count(limits.maxOpenings, 3);
    if (n) shape.openings = Array.from({ length: n }, () => ({ at: r.cm(), width: r.cm(), kind: r.pick(LINE_KINDS) }));
    if (flags & 4) shape.bends = shape.points.map(() => r.cm());
    if (flags & 16) shape.stretch = [r.int() / 10000, r.int() / 10000];
    if (flags & 32) {
      let at = 0;
      shape.room = Array.from({ length: r.count(limits.maxOpenings, 3) }, (): [number, number, number] => {
        at += r.uint();
        return [at / 10000, r.cm(), r.cm()];
      });
    }
    if (flags & 8) {
      shape.joins = Array.from({ length: r.count(limits.maxOpenings, 3) }, (): LineJoin => {
        const head = r.uint(2 * MAX_ARMS + 1);
        const join: LineJoin = { from: r.int() / 10000, to: r.int() / 10000 };
        if (head & 1) join.tight = true;
        const last = [0, 0, 0];
        if (head > 1) {
          join.arms = Array.from({ length: head >> 1 }, (): RoadArm => {
            for (let i = 0; i < 3; i++) last[i] += r.int();
            const arm: RoadArm = { at: [last[0] / 10000, last[1] / 10000, last[2] / 10000], dir: [r.int() / 100000, r.int() / 100000], width: r.cm(), left: r.cm(), right: r.cm() };
            for (const name of ["inLeft", "inRight", "bay"] as const) {
              const from = [last[0], last[2]];
              const lead = Array.from({ length: r.uint(MAX_LEAD) }, (): [number, number, number, number, number] => {
                for (let i = 0; i < 2; i++) from[i] += r.int();
                return [from[0] / 10000, from[1] / 10000, r.int() / 100000, r.int() / 100000, r.cm()];
              });
              if (lead.length) arm[name] = lead;
            }
            if (arm.bay) arm.bayWidth = r.cm();
            return arm;
          });
        }
        return join;
      });
    }
    return shape;
  }
  if (type === "face") {
    const shape: Shape = { type, origin: single(), angle: r.uint(35999) / 100, length: r.cm(), height: r.cm() };
    const n = r.count(limits.maxOpenings, 5);
    if (n) shape.openings = Array.from({ length: n }, () => ({ x: r.cm(), y: r.cm(), width: r.cm(), height: r.cm(), kind: r.pick(FACE_KINDS) }));
    return shape;
  }
  if (type === "area") {
    const shape: Shape = { type, points: r.points(limits.maxPoints) };
    const n = r.count(32, 10);
    if (n) shape.holes = Array.from({ length: n }, () => r.points(limits.maxPoints));
    const avoid = r.points(limits.maxOpenings);
    if (avoid.length) shape.avoid = avoid;
    return shape;
  }
  return { type, position: single(), angle: r.uint(35999) / 100, size: [r.cm(), r.cm(), r.cm()] };
}

/** Build a placement for a kit: rounds the shape, fills in all parameters and adds the kit hash. */
export function createPlacement(kit: Kit | PreparedKit, shape: Shape, options: Pick<GenerateOptions, "seed" | "params" | "limits"> = {}): Placement {
  const ready = prepareKit(kit);
  const seed = options.seed ?? 0;
  checkSeed(seed);
  const clean = unwrap("invalid shape", validateShape(shape, options.limits));
  checkShapeType(ready, clean);
  return {
    kit: ready.kit.id,
    kitVersion: ready.kit.version,
    kitHash: ready.hash,
    shape: clean,
    params: resolveParams(ready.kit, options.params).params,
    seed,
  };
}

const VERSION = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/;

/** Check a placement that arrived as JSON. */
export function validatePlacement(value: unknown, limits?: Partial<Limits>): Result<Placement> {
  const errors: Problem[] = [];
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  if (!isSafeId(v.kit)) errors.push({ path: "kit", message: "expected a kit id" });
  if (typeof v.kitVersion !== "string" || !VERSION.test(v.kitVersion)) errors.push({ path: "kitVersion", message: "expected MAJOR.MINOR.PATCH" });
  if (typeof v.kitHash !== "string" || !/^[0-9a-f]{8}$/.test(v.kitHash)) errors.push({ path: "kitHash", message: "expected 8 hex digits" });
  if (typeof v.seed !== "number" || !Number.isInteger(v.seed) || v.seed < 0 || v.seed > 4294967295) {
    errors.push({ path: "seed", message: "expected a whole number from 0 to 4294967295" });
  }
  const params: Params = {};
  if (typeof v.params !== "object" || v.params === null || Array.isArray(v.params)) errors.push({ path: "params", message: "expected an object" });
  else {
    const names = Object.keys(v.params);
    if (names.length > KIT_LIMITS.maxParams) errors.push({ path: "params", message: `at most ${KIT_LIMITS.maxParams} entries` });
    else {
      for (const name of names) {
        const p = (v.params as Record<string, unknown>)[name];
        if (!isSafeId(name)) errors.push({ path: "params", message: "a name is not allowed" });
        else if (typeof p === "boolean") params[name] = p;
        else if (typeof p === "number" && Math.abs(p) <= 1e6) params[name] = roundParam(p);
        else if (isSafeId(p)) params[name] = p;
        else errors.push({ path: `params.${name}`, message: "expected a number, true, false or a name" });
      }
    }
  }
  const shape = validateShape(v.shape, limits);
  if (!shape.ok) errors.push(...shape.errors.map((e) => ({ path: e.path ? `shape.${e.path}` : "shape", message: e.message })));
  if (errors.length || !shape.ok) return { ok: false, errors };
  return {
    ok: true,
    value: { kit: v.kit as string, kitVersion: v.kitVersion as string, kitHash: v.kitHash as string, shape: shape.value, params, seed: v.seed as number },
  };
}

/** Encode a placement. Throws ScallionError if it is not valid. */
export function encodePlacement(placement: Placement, limits?: Partial<Limits>): Uint8Array {
  const p = unwrap("invalid placement", validatePlacement(placement, limits));
  const w = new Writer();
  w.bytes.push(MAGIC, isRoad(p.shape) ? WIRE_ROADS : WIRE_FORMAT);
  w.text(p.kit);
  for (const n of p.kitVersion.split(".")) w.uint(Number(n));
  w.word(Number.parseInt(p.kitHash, 16));
  w.uint(p.seed);
  writeShape(w, p.shape);
  const names = Object.keys(p.params);
  w.uint(names.length);
  for (const name of names) {
    const v = p.params[name];
    w.text(name);
    if (typeof v === "boolean") w.uint(v ? 1 : 0);
    else if (typeof v === "number") {
      w.uint(2);
      w.int(Math.round(v * 10000));
    } else {
      w.uint(3);
      w.text(v);
    }
  }
  w.word(checksum(w.bytes, w.bytes.length));
  if (w.bytes.length > MAX_WIRE_BYTES) throw new ScallionError("invalid placement", [{ path: "", message: `larger than ${MAX_WIRE_BYTES} bytes` }]);
  return new Uint8Array(w.bytes);
}

/** Decode a placement from untrusted bytes. Never throws. */
export function decodePlacement(bytes: Uint8Array, options?: Partial<Limits>): Result<Placement> {
  const fail = (message: string): Result<Placement> => ({ ok: false, errors: [{ path: "", message }] });
  if (!(bytes instanceof Uint8Array)) return fail("expected bytes");
  if (bytes.length < 12) return fail("the data is too short");
  if (bytes.length > MAX_WIRE_BYTES) return fail(`larger than ${MAX_WIRE_BYTES} bytes`);
  if (bytes[0] !== MAGIC) return fail("this is not a placement");
  if (bytes[1] !== WIRE_FORMAT && bytes[1] !== WIRE_ROADS) return fail(`format ${bytes[1]} is not supported`);
  const end = bytes.length - 4;
  if (new Reader(bytes.subarray(end)).word() !== checksum(bytes, end)) return fail("the checksum does not match, the data is damaged");
  try {
    const r = new Reader(bytes.subarray(0, end));
    r.at = 2;
    const kit = r.text();
    const kitVersion = [r.uint(999999), r.uint(999999), r.uint(999999)].join(".");
    const kitHash = hex8(r.word());
    const seed = r.uint(4294967295);
    const shape = readShape(r, resolveLimits(options), bytes[1]);
    const params: Params = {};
    const n = r.count(KIT_LIMITS.maxParams, 3);
    for (let i = 0; i < n; i++) {
      const name = r.text();
      if (!isSafeId(name) || Object.hasOwn(params, name)) return fail("a parameter name is not allowed");
      const tag = r.uint(3);
      params[name] = tag < 2 ? tag === 1 : tag === 2 ? r.int() / 10000 : r.text();
    }
    if (r.at !== end) return fail("unexpected data at the end");
    return validatePlacement({ kit, kitVersion, kitHash, shape, params, seed }, options);
  } catch (e) {
    if (e instanceof WireError) return fail(e.message);
    throw e;
  }
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const DIGITS = new Map([...ALPHABET].map((c, i) => [c, i]));

/** Base64url without padding. */
export function toBase64Url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += ALPHABET[n >>> 18] + ALPHABET[(n >>> 12) & 63];
    if (i + 1 < bytes.length) out += ALPHABET[(n >>> 6) & 63];
    if (i + 2 < bytes.length) out += ALPHABET[n & 63];
  }
  return out;
}

/** Returns null if the text is not base64url. */
export function fromBase64Url(text: string): Uint8Array | null {
  if (text.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let bits = 0;
  let size = 0;
  let at = 0;
  for (const c of text) {
    const d = DIGITS.get(c);
    if (d === undefined) return null;
    bits = ((bits << 6) | d) & 0xffff;
    size += 6;
    if (size >= 8) {
      size -= 8;
      out[at++] = (bits >>> size) & 255;
    }
  }
  return (bits & ((1 << size) - 1)) === 0 ? out : null;
}

/** Placement as short text for links and chat. */
export function toShareCode(placement: Placement, limits?: Partial<Limits>): string {
  return toBase64Url(encodePlacement(placement, limits));
}

/** Read a share code from untrusted text. Never throws. */
export function fromShareCode(code: string, limits?: Partial<Limits>): Result<Placement> {
  const text = typeof code === "string" ? code.trim() : "";
  const bytes = text.length > 0 && text.length <= MAX_WIRE_BYTES * 1.4 ? fromBase64Url(text) : null;
  return bytes ? decodePlacement(bytes, limits) : { ok: false, errors: [{ path: "", message: "this is not a share code" }] };
}

export type KitMatch = "same" | "other-kit" | "other-version" | "other-content";

/** Compare the kit a placement was made with to the local one. Only "same" gives equal results. */
export function matchKit(kit: Kit | PreparedKit, placement: Placement): KitMatch {
  const ready = prepareKit(kit);
  if (ready.kit.id !== placement.kit) return "other-kit";
  if (ready.kit.version !== placement.kitVersion) return "other-version";
  return ready.hash === placement.kitHash ? "same" : "other-content";
}

/** Generate a received placement. Throws ScallionError if the local kit differs, unless `force` is set. */
export function generatePlacement(kit: Kit | PreparedKit, placement: Placement, options: Pick<GenerateOptions, "terrain" | "limits"> & { force?: boolean } = {}): Layout {
  const ready = prepareKit(kit);
  const match = matchKit(ready, placement);
  if (match === "other-kit" || (match !== "same" && !options.force)) {
    throw new ScallionError("kit mismatch", [
      { path: "kit", message: `made with ${placement.kit} ${placement.kitVersion} (${placement.kitHash}), here is ${ready.kit.id} ${ready.kit.version} (${ready.hash})` },
    ]);
  }
  return generate(ready, placement.shape, { seed: placement.seed, params: placement.params, terrain: options.terrain, limits: options.limits });
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Hashing and keyed randomness. There is no running random generator on purpose: every random
// value is a pure function of (seed, node, index), so adding parts never reshuffles others.

/** Mix a value into a 32-bit key. */
export function mix(key: number, value: number): number {
  let h = Math.imul(value | 0, 0xcc9e2d51);
  h = (h << 15) | (h >>> 17);
  h = (key | 0) ^ Math.imul(h, 0x1b873593);
  h = (h << 13) | (h >>> 19);
  h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** 32-bit hash of a string (over UTF-16 code units). */
export function hashString(text: string, seed = 0x811c9dc5): number {
  let h = seed | 0;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return mix(h, text.length);
}

/** Random number in [0, 1) for a key and a channel. */
export function random01(key: number, channel: number): number {
  return mix(key, channel) / 4294967296;
}

/** Random number in [-1, 1) for a key and a channel. */
export function randomSigned(key: number, channel: number): number {
  return mix(key, channel) / 2147483648 - 1;
}

export function hex8(v: number): string {
  return (v >>> 0).toString(16).padStart(8, "0");
}

/** Incremental 64-bit content hash (two independent 32-bit lanes). */
export class Hasher {
  a = 0x243f6a88;
  b = 0x85a308d3;

  int(v: number): this {
    this.a = Math.imul(this.a ^ v, 0x01000193) ^ (this.a >>> 15);
    this.b = Math.imul(((this.b << 5) | (this.b >>> 27)) ^ v, 0x9e3779b1);
    return this;
  }

  text(s: string): this {
    return this.int(hashString(s)).int(s.length);
  }

  /** Hashes the exact bits, with -0 counted as 0. */
  floats(values: Float32Array): this {
    const bits = new Int32Array(values.buffer, values.byteOffset, values.length);
    this.int(values.length);
    for (let i = 0; i < bits.length; i++) this.int(bits[i] === -2147483648 ? 0 : bits[i]);
    return this;
  }

  ints(values: ArrayLike<number>): this {
    this.int(values.length);
    for (let i = 0; i < values.length; i++) this.int(values[i]);
    return this;
  }

  hex(): string {
    return hex8(mix(this.a, this.b)) + hex8(mix(this.b, this.a));
  }
}

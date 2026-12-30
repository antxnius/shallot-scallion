// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Small PNG writer. The pixels are stored without compression: the textures are tiny, and this
// needs no zlib, so it runs in browsers and Node alike.

import type { TextureImage } from "./geometry.ts";

let table: Uint32Array | undefined;

function crc(data: Uint8Array, from: number, to: number): number {
  if (!table) {
    table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = from; i < to; i++) c = table[(c ^ data[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(data.length + 8, crc(out, 4, data.length + 8));
  return out;
}

function zlibStored(data: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(data.length / 65535));
  const out = new Uint8Array(2 + blocks * 5 + data.length + 4);
  out.set([0x78, 0x01]);
  let at = 2;
  for (let i = 0; i < blocks; i++) {
    const part = data.subarray(i * 65535, (i + 1) * 65535);
    out.set([i === blocks - 1 ? 1 : 0, part.length & 255, part.length >>> 8, ~part.length & 255, (~part.length >>> 8) & 255], at);
    out.set(part, at + 5);
    at += 5 + part.length;
  }
  let a = 1;
  let b = 0;
  for (const v of data) {
    a = (a + v) % 65521;
    b = (b + a) % 65521;
  }
  new DataView(out.buffer).setUint32(at, ((b << 16) | a) >>> 0);
  return out;
}

export function encodePng(image: TextureImage): Uint8Array {
  const { width, height, data } = image;
  const pixels = width * height;
  if (!(pixels > 0) || data.length !== pixels * 4) throw new Error(`texture: expected ${width} x ${height} RGBA pixels, got ${data.length} bytes`);
  // Up to 256 opaque colours fit into a palette, a quarter of the size.
  const palette = new Map<number, number>();
  for (let i = 0; i < data.length && palette.size <= 256; i += 4) {
    if (data[i + 3] !== 255) {
      palette.clear();
      break;
    }
    const color = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    if (!palette.has(color)) palette.set(color, palette.size);
  }
  const indexed = palette.size > 0 && palette.size <= 256;
  const row = indexed ? width : width * 4;
  const raw = new Uint8Array((row + 1) * height); // every row starts with filter type 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (indexed) raw[y * (row + 1) + 1 + x] = palette.get((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])!;
      else for (let k = 0; k < 4; k++) raw[y * (row + 1) + 1 + x * 4 + k] = data[i + k];
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, indexed ? 3 : 6, 0, 0, 0], 8);
  const chunks = [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), chunk("IHDR", header)];
  if (indexed) chunks.push(chunk("PLTE", Uint8Array.from([...palette.keys()].flatMap((c) => [c >>> 16, (c >>> 8) & 255, c & 255]))));
  chunks.push(chunk("IDAT", zlibStored(raw)), chunk("IEND", new Uint8Array(0)));
  const out = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

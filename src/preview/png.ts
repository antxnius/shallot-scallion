// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Reads and writes PNG files with the zlib of Node. Nothing that runs in a browser may import this.

import { deflateSync, inflateSync } from "node:zlib";
import { encodePng } from "../export/png.ts";
import type { TextureImage } from "../export/geometry.ts";
import { readPng } from "../models/index.ts";

export const packPng = (image: TextureImage): Uint8Array => encodePng(image, { deflate: (raw) => deflateSync(raw, { level: 5 }) });

/** Pixels of a picture with 8 bits per channel, RGBA, not interlaced. The file may come from anywhere. */
export function unpackPng(png: Uint8Array): TextureImage {
  // Checks the signature, the size of the picture and the length of every chunk.
  const { width, height } = readPng(png);
  if (png[24] !== 8 || png[25] !== 6) throw new Error("only pictures with 8 bits per channel and opacity (RGBA) can be read");
  if (png[26] || png[27]) throw new Error("the picture is packed in an unknown way");
  if (png[28]) throw new Error("interlaced pictures cannot be read");
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const packed: Uint8Array[] = [];
  for (let at = 8; ; ) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (type === "IDAT") packed.push(png.subarray(at + 8, at + 8 + length));
    if (type === "IEND") break;
    at += 12 + length;
  }
  const row = width * 4;
  const size = (row + 1) * height;
  let raw: Uint8Array;
  try {
    // A small file may unpack to gigabytes, so it ends where the picture ends.
    raw = inflateSync(Buffer.concat(packed), { maxOutputLength: size });
  } catch {
    throw new Error("the pixels of the picture are damaged or too many");
  }
  if (raw.length !== size) throw new Error("the picture has too few pixels");
  const data = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const from = y * (row + 1);
    const to = y * row;
    const filter = raw[from];
    if (filter > 4) throw new Error(`row ${y} of the picture has an unknown filter`);
    for (let x = 0; x < row; x++) {
      const a = x < 4 ? 0 : data[to + x - 4];
      const b = y ? data[to + x - row] : 0;
      const c = x < 4 || !y ? 0 : data[to + x - row - 4];
      let guess = 0;
      if (filter === 1) guess = a;
      else if (filter === 2) guess = b;
      else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) {
        const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
        guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      data[to + x] = raw[from + 1 + x] + guess;
    }
  }
  return { width, height, data };
}

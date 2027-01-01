// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Colours and textures, read the way the graphics card reads them for the editor.

import { linearToSrgb } from "../export/geometry.ts";
import type { MaterialLook, TextureImage } from "../export/geometry.ts";

/** sRGB byte to linear light. */
export const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));

const STEPS = 8192;
const ENCODED = Float32Array.from({ length: STEPS + 1 }, (_, i) => linearToSrgb(i / STEPS) * 255);
/** Linear light to sRGB, 0 to 255. */
export const encode = (v: number): number => ENCODED[v <= 0 ? 0 : v >= 1 ? STEPS : (v * STEPS + 0.5) | 0];

export type Rgb = [number, number, number];
/** sRGB, 0 to 255 */
export const bytesOf = (hex: number): Rgb => [hex >> 16, (hex >> 8) & 255, hex & 255];
export const linearOf = (hex: number): Rgb => bytesOf(hex).map((v) => LINEAR[v]) as Rgb;

type Level = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };

/** What the editor takes for a material it has no texture for. */
const UNKNOWN = linearOf(0xb9a98c);

export type Paint = {
  /** Linear; used without `levels`. */
  color: readonly [number, number, number];
  /** The texture, and smaller and smaller versions of it. */
  levels: Level[] | null;
  opacity: number;
  /** Pixels with less opacity than this, 0 to 1, are left out. */
  cut: number;
  /** The sheet lies in rows, so it only repeats sideways, and is read without regard to the slope. */
  sheet: boolean;
};

/** Each pixel is the average of four, in linear light. */
function smaller(from: Level): Level {
  const width = Math.max(1, from.width >> 1);
  const height = Math.max(1, from.height >> 1);
  const data = new Uint8Array(width * height * 4);
  const right = from.width > 1 ? 4 : 0;
  const below = from.height > 1 ? from.width * 4 : 0;
  const { data: d } = from;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * 2 * from.width + x * 2) * 4;
      const o = (y * width + x) * 4;
      for (let k = 0; k < 3; k++) data[o + k] = encode((LINEAR[d[i + k]] + LINEAR[d[i + k + right]] + LINEAR[d[i + k + below]] + LINEAR[d[i + k + right + below]]) / 4) + 0.5;
      data[o + 3] = (d[i + 3] + d[i + 3 + right] + d[i + 3 + below] + d[i + 3 + right + below] + 2) >> 2;
    }
  }
  return { width, height, data };
}

export function levelsOf(image: TextureImage): Level[] {
  const levels: Level[] = [image];
  for (let last = levels[0]; last.width > 1 || last.height > 1; levels.push(last)) last = smaller(last);
  return levels;
}

export const paintOf = (look: MaterialLook | undefined, levels: Level[] | null, sheet: boolean): Paint => ({
  color: look?.color ?? UNKNOWN,
  levels,
  opacity: look?.opacity ?? 1,
  cut: look?.alphaCutoff ?? 0,
  sheet,
});

/** Filled by read(): linear red, green and blue, and the opacity. */
export const texel = new Float64Array(4);

function add(level: Level, u: number, v: number, share: number, clamp: boolean): void {
  let x = Math.floor((u - Math.floor(u)) * level.width);
  let y = Math.floor((clamp ? (v < 0 ? 0 : v) : v - Math.floor(v)) * level.height);
  if (x >= level.width) x = level.width - 1;
  if (y >= level.height) y = level.height - 1;
  const i = (y * level.width + x) * 4;
  const { data } = level;
  texel[0] += LINEAR[data[i]] * share;
  texel[1] += LINEAR[data[i + 1]] * share;
  texel[2] += LINEAR[data[i + 2]] * share;
  texel[3] += (data[i + 3] / 255) * share;
}

/** Nearest pixel between the two levels that fit. `lod` 0 is the full texture, 1 half of it. */
export function read(paint: Paint, u: number, v: number, lod: number): void {
  const { levels } = paint;
  if (!levels) {
    texel[0] = paint.color[0];
    texel[1] = paint.color[1];
    texel[2] = paint.color[2];
    texel[3] = 1;
    return;
  }
  texel[0] = texel[1] = texel[2] = texel[3] = 0;
  const last = levels.length - 1;
  if (!(lod > 0)) return add(levels[0], u, v, 1, paint.sheet);
  if (lod >= last) return add(levels[last], u, v, 1, paint.sheet);
  const low = Math.floor(lod);
  add(levels[low], u, v, 1 - lod + low, paint.sheet);
  add(levels[low + 1], u, v, lod - low, paint.sheet);
}

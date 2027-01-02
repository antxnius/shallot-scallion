// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Shared materials with small procedural textures. The final colour is
// texture x vertex colour x instance tint. Without textures use `color` instead of the texture.

import type { Localized, Vec3 } from "../core/types.ts";
import { mix } from "../core/hash.ts";

export type MaterialName =
  | "wood"
  | "bark"
  | "stone"
  | "cobble"
  | "plaster"
  | "clay"
  | "straw"
  | "cloth"
  | "rope"
  | "iron"
  | "leaf"
  | "grass"
  | "dirt"
  | "gravel"
  | "soil"
  | "mud"
  | "water"
  | "asphalt"
  | "paving";

export type Material = {
  id: MaterialName;
  name: Localized;
  /** Average colour of the texture, linear RGB. */
  color: Vec3;
  /** 0 to 1 */
  roughness: number;
  metalness: number;
  /** Below 1 the material is drawn transparent. */
  opacity: number;
  /** Metres covered by one texture tile on parts; strips and fills set their own `uv`. */
  tile: number;
};

/** sRGB bytes, RGBA, row 0 is v = 0. Repeats seamlessly. Draw with nearest filtering. */
export type Texture = { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> };

export const TEXTURE_SIZE = 64;

type Rgb = [number, number, number];
type Recipe = {
  name: Localized;
  roughness: number;
  metalness?: number;
  opacity?: number;
  tile: number;
  /** sRGB shades from dark to light. The pattern picks one per pixel. */
  shades: Rgb[];
  /** 0 to 1 at pixel (x, y); must repeat every 64 pixels. */
  pattern: (x: number, y: number, key: number) => number;
};

const S = TEXTURE_SIZE;
const wrap = (v: number, n: number): number => ((v % n) + n) % n;
const noise = (key: number, x: number, y: number): number => mix(mix(key, x), y) / 4294967296;

/** Smooth noise that repeats after 64 pixels; px, py are the cell sizes (divisors of 64). */
function smooth(key: number, x: number, y: number, px: number, py: number): number {
  const cx = Math.floor(x / px);
  const cy = Math.floor(y / py);
  let fx = x / px - cx;
  let fy = y / py - cy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number): number => noise(key, wrap(cx + i, S / px), wrap(cy + j, S / py));
  const a = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
  const b = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
  return a + (b - a) * fy;
}

/** Cells around random points; returns [distance to the border, random value of the cell]. */
function cells(key: number, x: number, y: number, size: number): [number, number] {
  const n = S / size;
  const cx = Math.floor(x / size);
  const cy = Math.floor(y / size);
  let first = 1e9;
  let second = 1e9;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = wrap(cx + i, n);
      const gy = wrap(cy + j, n);
      const dx = (cx + i + 0.2 + 0.6 * noise(key, gx, gy)) * size - x;
      const dy = (cy + j + 0.2 + 0.6 * noise(key + 1, gx, gy)) * size - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < first) {
        second = first;
        first = d;
        id = noise(key + 2, gx, gy);
      } else if (d < second) second = d;
    }
  }
  return [second - first, id];
}

const speckle = (x: number, y: number, k: number): number => 0.55 * smooth(k, x, y, 16, 16) + 0.25 * smooth(k + 1, x, y, 4, 4) + 0.2 * noise(k + 2, x, y);

/** Fine-grained variant for large surfaces: big spots would show the repetition. */
const ground = (x: number, y: number, k: number): number => 0.2 * smooth(k, x, y, 16, 16) + 0.35 * smooth(k + 1, x, y, 4, 4) + 0.45 * noise(k + 2, x >> 1, y >> 1);

const recipes: Record<MaterialName, Recipe> = {
  wood: {
    name: { en: "Wood", de: "Holz" },
    roughness: 0.9,
    tile: 1,
    shades: [[112, 82, 56], [140, 105, 72], [158, 121, 84], [172, 134, 95], [184, 147, 107]],
    // Grain runs along u.
    pattern: (x, y, k) => 0.5 * smooth(k, x, y, 32, 4) + 0.35 * smooth(k + 1, x, y, 16, 2) + 0.15 * noise(k + 2, x >> 2, y),
  },
  bark: {
    name: { en: "Bark", de: "Rinde" },
    roughness: 1,
    tile: 1,
    shades: [[72, 56, 43], [94, 74, 57], [114, 92, 71], [131, 108, 85], [146, 123, 98]],
    pattern: (x, y, k) => 0.65 * smooth(k, x, y, 8, 4) + 0.35 * noise(k + 1, x >> 2, y >> 1),
  },
  stone: {
    name: { en: "Stone", de: "Stein" },
    roughness: 0.95,
    tile: 1,
    shades: [[118, 114, 106], [139, 135, 126], [155, 151, 141], [168, 164, 154], [180, 176, 166]],
    pattern: speckle,
  },
  cobble: {
    name: { en: "Cobbles", de: "Kopfsteinpflaster" },
    roughness: 0.95,
    tile: 2,
    shades: [[70, 62, 52], [106, 101, 92], [128, 123, 113], [145, 140, 130], [160, 155, 144]],
    pattern: (x, y, k) => {
      const [border, id] = cells(k, x, y, 8);
      return border < 1.3 ? 0.05 : 0.35 + 0.4 * id + 0.2 * noise(k + 5, x >> 1, y >> 1);
    },
  },
  plaster: {
    name: { en: "Clay plaster", de: "Lehmputz" },
    roughness: 1,
    tile: 2,
    shades: [[186, 170, 140], [204, 189, 158], [215, 201, 171], [223, 210, 182], [230, 219, 193]],
    pattern: (x, y, k) => 0.7 * smooth(k, x, y, 16, 8) + 0.3 * noise(k + 1, x >> 1, y >> 1),
  },
  clay: {
    name: { en: "Fired clay", de: "Gebrannter Ton" },
    roughness: 0.85,
    tile: 1,
    shades: [[136, 74, 50], [156, 88, 60], [171, 101, 70], [184, 114, 81]],
    pattern: speckle,
  },
  straw: {
    name: { en: "Straw", de: "Stroh" },
    roughness: 1,
    tile: 1,
    shades: [[132, 104, 56], [160, 130, 74], [181, 151, 91], [197, 168, 107], [211, 184, 124]],
    // Stalks run along v (up the slope).
    pattern: (x, y, k) => 0.6 * smooth(k, x, y, 2, 16) + 0.4 * noise(k + 1, x, y >> 3),
  },
  cloth: {
    name: { en: "Cloth", de: "Stoff" },
    roughness: 1,
    tile: 0.5,
    shades: [[206, 198, 180], [222, 215, 198], [232, 226, 211], [240, 235, 222]],
    pattern: (x, y, k) => 0.5 * (((x >> 1) + (y >> 1)) & 1) + 0.5 * smooth(k, x, y, 16, 16),
  },
  rope: {
    name: { en: "Rope", de: "Seil" },
    roughness: 1,
    tile: 0.25,
    shades: [[120, 97, 62], [156, 130, 88], [180, 154, 108], [198, 173, 126]],
    pattern: (x, y, k) => 0.8 * (wrap(x + y, 16) / 16) + 0.2 * noise(k, x, y),
  },
  iron: {
    name: { en: "Iron", de: "Eisen" },
    roughness: 0.65,
    metalness: 0.4,
    tile: 1,
    shades: [[62, 60, 58], [76, 74, 72], [89, 87, 85], [102, 99, 96]],
    pattern: speckle,
  },
  leaf: {
    name: { en: "Leaves", de: "Laub" },
    roughness: 1,
    tile: 1,
    // Nearly neutral: the green comes from the vertex colours.
    shades: [[150, 156, 140], [186, 192, 172], [212, 217, 198], [232, 236, 218], [248, 250, 236]],
    pattern: (x, y, k) => 0.45 * noise(k, x >> 2, y >> 2) + 0.3 * noise(k + 1, x >> 1, y >> 1) + 0.25 * smooth(k + 2, x, y, 16, 16),
  },
  grass: {
    name: { en: "Grass", de: "Gras" },
    roughness: 1,
    tile: 2,
    shades: [[76, 96, 46], [92, 113, 55], [106, 127, 64], [120, 140, 74], [137, 153, 86]],
    pattern: (x, y, k) => 0.25 * smooth(k, x, y, 16, 16) + 0.3 * smooth(k + 1, x, y, 4, 4) + 0.45 * noise(k + 2, x, y >> 1),
  },
  dirt: {
    name: { en: "Dirt", de: "Erde" },
    roughness: 1,
    tile: 2,
    shades: [[106, 82, 57], [124, 98, 69], [138, 111, 80], [150, 123, 91], [164, 138, 106]],
    pattern: ground,
  },
  gravel: {
    name: { en: "Gravel", de: "Schotter" },
    roughness: 1,
    tile: 1.5,
    shades: [[92, 82, 68], [120, 111, 96], [139, 131, 117], [156, 149, 135], [172, 166, 152]],
    pattern: (x, y, k) => {
      const [border, id] = cells(k, x, y, 4);
      return border < 0.8 ? 0.1 : 0.25 + 0.7 * id;
    },
  },
  soil: {
    name: { en: "Tilled soil", de: "Ackerboden" },
    roughness: 1,
    tile: 2,
    shades: [[70, 50, 35], [86, 63, 45], [100, 75, 54], [114, 87, 64]],
    pattern: (x, y, k) => 0.5 * smooth(k, x, y, 8, 8) + 0.5 * noise(k + 1, x >> 1, y >> 1),
  },
  mud: {
    name: { en: "Mud", de: "Schlamm" },
    roughness: 0.55,
    tile: 2,
    shades: [[74, 60, 44], [86, 71, 53], [98, 82, 62], [110, 93, 72]],
    pattern: (x, y, k) => 0.4 * smooth(k, x, y, 16, 8) + 0.6 * smooth(k + 1, x, y, 4, 2),
  },
  water: {
    name: { en: "Water", de: "Wasser" },
    roughness: 0.2,
    opacity: 0.85,
    tile: 3,
    shades: [[52, 82, 88], [62, 95, 100], [74, 108, 112], [92, 126, 128], [128, 158, 156]],
    // Ripples run along v, the direction of a strip.
    pattern: (x, y, k) => 0.7 * smooth(k, x, y, 4, 16) + 0.3 * smooth(k + 1, x, y, 2, 8),
  },
  asphalt: {
    name: { en: "Asphalt", de: "Asphalt" },
    roughness: 1,
    tile: 3,
    shades: [[83, 81, 78], [87, 85, 82], [90, 88, 85], [94, 92, 88]],
    // Fine grain with soft patches. Larger spots would look like boards from close by.
    pattern: (x, y, k) => 0.4 * smooth(k, x, y, 16, 16) + 0.6 * noise(k + 1, x, y),
  },
  paving: {
    name: { en: "Paving slabs", de: "Gehwegplatten" },
    roughness: 1,
    tile: 2,
    shades: [[132, 126, 115], [156, 150, 138], [165, 159, 147], [173, 167, 155], [181, 175, 163]],
    // Slabs of 16 pixels, every second row is shifted by half a slab. No joint lies on the edge of the picture.
    pattern: (x, y, k) => {
      const row = wrap(y + 8, S) >> 4;
      const at = wrap(x + 4 + (row & 1) * 8, S);
      if (y % 16 === 8 || at % 16 === 0) return 0;
      return 0.3 + 0.5 * noise(k, at >> 4, row) + 0.2 * noise(k + 1, x >> 1, y >> 1);
    },
  },
};

const names = Object.keys(recipes) as MaterialName[];
const textures = new Map<MaterialName, Texture>();

export function isMaterial(name: string): name is MaterialName {
  return Object.hasOwn(recipes, name);
}

/** 64 x 64 pixels for a material. The same object is returned every time: do not change it. */
export function buildTexture(name: MaterialName): Texture {
  const cached = textures.get(name);
  if (cached) return cached;
  const { shades, pattern } = recipes[name];
  const key = mix(0x7e47, names.indexOf(name));
  const values = new Float64Array(S * S);
  let lo = 1;
  let hi = 0;
  for (let i = 0; i < values.length; i++) {
    const v = pattern(i % S, Math.floor(i / S), key);
    values[i] = v;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const data = new Uint8ClampedArray(S * S * 4);
  for (let i = 0; i < values.length; i++) {
    const v = (values[i] - lo) / (hi - lo);
    const shade = shades[Math.min(shades.length - 1, Math.floor(v * shades.length))];
    data[i * 4] = shade[0];
    data[i * 4 + 1] = shade[1];
    data[i * 4 + 2] = shade[2];
    data[i * 4 + 3] = 255;
  }
  const texture = { width: S, height: S, data };
  textures.set(name, texture);
  return texture;
}

/** sRGB byte to linear 0..1, a polynomial fit without Math.pow (error below 0.002). */
export function srgbToLinear(byte: number): number {
  const c = byte / 255;
  return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878);
}

function average(name: MaterialName): Vec3 {
  const { data } = buildTexture(name);
  const sum: Vec3 = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += srgbToLinear(data[i + c]);
  const n = data.length / 4;
  return [sum[0] / n, sum[1] / n, sum[2] / n];
}

export const materials = Object.fromEntries(
  names.map((id) => {
    const { name, roughness, metalness = 0, opacity = 1, tile } = recipes[id];
    let color: Vec3 | undefined;
    const material: Material = {
      id,
      name,
      get color() {
        return (color ??= average(id));
      },
      roughness,
      metalness,
      opacity,
      tile,
    };
    return [id, material];
  }),
) as Record<MaterialName, Material>;

export const materialNames: readonly MaterialName[] = names;

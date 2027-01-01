// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The shapes of the part library. Every builder models a part roughly in its final size; the
// result is then fitted exactly into it. Names, sizes and notes are in catalog.ts.

import { clamp, cos, lerp, PI, sin, TAU } from "../core/dmath.ts";
import type { Axis, Vec3 } from "../core/types.ts";
import type { Color } from "./geometry.ts";
import { add, Geo, mul } from "./geometry.ts";
import type { MaterialName } from "./materials.ts";
import { materials, srgbToLinear } from "./materials.ts";

export type BuildInput = {
  g: Geo;
  size: Vec3;
  axis: Axis;
  variant: number;
  /** Text option, checked against the allowed values; the first one is the default. */
  pick: <T extends string>(name: string, values: readonly T[]) => T;
  flag: (name: string) => boolean;
};

export type MeshRecipe = {
  build: (input: BuildInput) => void;
  /** Darkening near the ground: strength and height in metres. */
  dark?: [number, number];
  /** Bends normals upwards, for thin plants. */
  lift?: number;
};

/** Vertex colour that gives the wanted sRGB colour together with the texture of a material. */
export function paint(material: MaterialName, hex: string): Color {
  const base = materials[material].color;
  const byte = (i: number): number => srgbToLinear(Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16));
  return [clamp(byte(0) / base[0], 0, 1), clamp(byte(1) / base[1], 0, 1), clamp(byte(2) / base[2], 0, 1)];
}

const memo = new Map<string, Color>();
const tone = (material: MaterialName) => (hex: string): Color => {
  const key = material + hex;
  let c = memo.get(key);
  if (!c) memo.set(key, (c = paint(material, hex)));
  return c;
};
const wood = tone("wood");
const bark = tone("bark");
const stone = tone("stone");
const leaf = tone("leaf");
const cloth = tone("cloth");
const straw = tone("straw");
const clay = tone("clay");
const rope = tone("rope");
const iron = tone("iron");
const plaster = tone("plaster");

const WOOD = ["#8a6b4c", "#7d6147", "#94765a"] as const;
const PALE = "#b8986c";
const BARK = ["#66503d", "#5b493a", "#715a45"] as const;
const STONE = ["#8c867a", "#7f7a70", "#969082"] as const;
const METAL = "#3b3835";

const of = <T>(list: readonly T[], i: number): T => list[i % list.length];

/** Turns coordinates (along, u, v) into x, y, z so that u x v points along the axis. */
const place = (axis: Axis, l: number, u: number, v: number): Vec3 => (axis === "x" ? [l, u, v] : axis === "y" ? [v, l, u] : [u, v, l]);

/** Length, u and v size of a part for an axis. */
const extents = (axis: Axis, s: Vec3): [number, number, number] => (axis === "x" ? [s[0], s[1], s[2]] : axis === "y" ? [s[1], s[2], s[0]] : [s[2], s[0], s[1]]);

/** Round, slightly crooked timber. `stations`: [position 0..1, radius factor]. */
function trunk(i: BuildInput, sides: number, stations: [number, number][], side: Color | ((segment: number) => Color), start: Color, end: Color, crook: number): void {
  const { g, axis } = i;
  const [length, du, dv] = extents(axis, i.size);
  const corner = Array.from({ length: sides }, () => 1 - g.rng.range(0, 0.16));
  const turn = g.rng.range(0, TAU);
  const rings = stations.map(([t, r], s) => {
    const cu = s === 0 || s === stations.length - 1 ? 0 : g.rng.signed(crook) * du;
    const cv = s === 0 || s === stations.length - 1 ? 0 : g.rng.signed(crook) * dv;
    return corner.map((k, j) => {
      const a = turn + (j * TAU) / sides;
      return place(axis, t * length, cu + (du / 2) * r * k * cos(a), cv + (dv / 2) * r * k * sin(a));
    });
  });
  g.loft(rings, typeof side === "function" ? side : (): Color => side, start, end);
}

/** Squared timber with worn edges. */
function timber(i: BuildInput, color: Color, end: Color): void {
  const { g, axis } = i;
  const [length, du, dv] = extents(axis, i.size);
  const wear = Math.min(du, dv) * 0.13;
  const ring = (t: number): Vec3[] => {
    const hu = (du / 2) * (1 - g.rng.range(0, 0.05));
    const hv = (dv / 2) * (1 - g.rng.range(0, 0.05));
    const c = wear * g.rng.range(0.6, 1.4);
    return ([[hu - c, hv], [-hu + c, hv], [-hu, hv - c], [-hu, -hv + c], [-hu + c, -hv], [hu - c, -hv], [hu, -hv + c], [hu, hv - c]] as const).map(([u, v]) => place(axis, t * length, u, v));
  };
  g.loft([ring(0), ring(g.rng.range(0.35, 0.65)), ring(1)], color, end, end);
}

/** Flat board with uneven saw cuts. */
function plank(i: BuildInput, color: Color, end: Color): void {
  const { g, axis } = i;
  const [length, du, dv] = extents(axis, i.size);
  const wide = Math.max(du, dv);
  const cut = Math.min(wide * 0.09, length * 0.03);
  const signs = [[1, -1], [1, 1], [-1, 1], [-1, -1]] as const;
  const skew = [g.rng.signed(cut), g.rng.signed(cut)];
  const ring = (t: number, s: number): Vec3[] => {
    const ku = 1 - g.rng.range(0, 0.07);
    const kv = 1 - g.rng.range(0, 0.07);
    return signs.map(([u, v]) => place(axis, t * length + (du > dv ? u : v) * s, (u * du * ku) / 2, (v * dv * kv) / 2));
  };
  g.loft([ring(0, skew[0]), ring(g.rng.range(0.3, 0.7), 0), ring(1, skew[1])], color, end, end);
}

/** Blocky stone: a box with uneven corners, some of them broken off. */
function block(g: Geo, c: Vec3, s: Vec3, uneven: number, chipped: number, color: Color): void {
  const points: Vec3[] = [];
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        const corner: Vec3 = [
          c[0] + (x * s[0] * (1 - g.rng.range(0, uneven))) / 2,
          c[1] + (y * s[1] * (1 - g.rng.range(0, uneven))) / 2,
          c[2] + (z * s[2] * (1 - g.rng.range(0, uneven))) / 2,
        ];
        if (g.rng.range() < chipped) {
          const k = Math.min(...s) * g.rng.range(0.18, 0.42);
          points.push(add(corner, [-x * k * g.rng.range(0.6, 1.3), 0, 0]), add(corner, [0, -y * k * g.rng.range(0.6, 1.3), 0]), add(corner, [0, 0, -z * k * g.rng.range(0.6, 1.3)]));
        } else points.push(corner);
      }
    }
  }
  g.hull(points, (n) => mul(color, n[1] > 0.7 ? 1 : n[1] < -0.5 ? 0.75 : 0.9));
}

/** Leaf colour: dark below, light on top. */
const foliage = (dark: Color, light: Color, lo: number, hi: number) => (n: Vec3, c: Vec3): Color => {
  const t = clamp(0.55 * ((c[1] - lo) / (hi - lo)) + 0.45 * (n[1] * 0.5 + 0.5), 0, 1);
  return [lerp(dark[0], light[0], t), lerp(dark[1], light[1], t), lerp(dark[2], light[2], t)];
};

/** Bent blade with a triangular section. */
function blade(g: Geo, x: number, z: number, height: number, width: number, lean: number, angle: number, low: Color, high: Color): void {
  const dx = sin(angle);
  const dz = cos(angle);
  const ring = (y: number, out: number, w: number): Vec3[] =>
    // Counter-clockwise seen from above; the wide side faces outwards.
    ([[-w, 0], [0, w * 0.5], [w, 0]] as const).map(([side, thick]) => [x + dx * (out + thick) + dz * side, y, z + dz * (out + thick) - dx * side]);
  g.loft([ring(0, 0, width / 2), ring(height * 0.55, lean * 0.35, width * 0.42), [[x + dx * lean, height, z + dz * lean]]], (s) => (s === 0 ? low : high));
}

function tuftOf(g: Geo, s: Vec3, count: number, width: number, low: Color, high: Color): void {
  const r = Math.min(s[0], s[2]) / 2;
  for (let i = 0; i < count; i++) {
    const a = (i * TAU) / count + g.rng.signed(0.35);
    const inner = i % 3 === 0;
    const d = r * (inner ? 0.08 : g.rng.range(0.15, 0.35));
    blade(g, d * sin(a), d * cos(a), s[1] * (inner ? g.rng.range(0.85, 1) : g.rng.range(0.55, 0.85)), width, r * (inner ? 0.25 : g.rng.range(0.4, 0.65)), a, low, high);
  }
}

/** Trunk standing on the ground with flared roots. */
function standing(g: Geo, height: number, radius: number, sides: number, color: Color, top: Color, flare: number, lean = 0): void {
  const roots = Array.from({ length: sides }, (_, j) => (j % 2 ? 1 : flare) * g.rng.range(0.9, 1.05));
  const even = Array.from({ length: sides }, () => g.rng.range(0.88, 1));
  const shift = (ring: Vec3[], k: number): Vec3[] => ring.map((p) => [p[0] + lean * k, p[1], p[2] + lean * 0.4 * k]);
  g.loft(
    [
      Geo.ring(0, radius, radius, sides, (j) => roots[j]),
      shift(Geo.ring(height * 0.22, radius * 0.85, radius * 0.85, sides, (j) => even[j]), 0.1),
      shift(Geo.ring(height, radius * 0.72, radius * 0.72, sides, (j) => even[j]), 1),
    ],
    color,
    color,
    top,
  );
}

/** Vessel with a rim: outside up, over the rim and down to the inner bottom. */
function vessel(g: Geo, profile: [number, number][], sides: number, wall: number, floor: number, color: (segment: number, j: number) => Color, inside: Color, bottom: Color): void {
  const [topR, topY] = profile[profile.length - 1];
  const low = profile.reduce((r, p) => (p[1] <= floor ? p[0] : r), profile[0][0]);
  const rings = profile.map(([r, y]) => Geo.ring(y, r, r, sides));
  rings.push(Geo.ring(topY, topR - wall, topR - wall, sides), Geo.ring(floor, (low - wall) * 0.95, (low - wall) * 0.95, sides));
  const outer = profile.length - 1;
  g.loft(rings, (s, j) => (s < outer ? color(s, j) : s === outer ? color(outer - 1, j) : inside), bottom, inside);
}

const STRIPES = { none: "#e6dfcd", red: "#a4473b", blue: "#4d6788", green: "#5f7a50", ochre: "#c08f3e" } as const;
type Stripe = keyof typeof STRIPES;

function goods(g: Geo, kind: "apples" | "bread" | "cabbage" | "turnips", y: number, rx: number, rz: number, height: number, color: (hex: string) => Color): void {
  const looks = {
    apples: { hex: ["#a8402f", "#b3682f", "#8f9a3c"], r: [0.05, 0.045, 0.05] as Vec3, n: 9 },
    turnips: { hex: ["#d9cdb8", "#a9718c", "#cdbfa6"], r: [0.055, 0.055, 0.055] as Vec3, n: 9 },
    bread: { hex: ["#a8743e", "#94622f", "#b9854c"], r: [0.11, 0.05, 0.065] as Vec3, n: 10 },
    cabbage: { hex: ["#7f9a55", "#93a968", "#6f8c4e"], r: [0.09, 0.08, 0.09] as Vec3, n: 12 },
  }[kind];
  const [ax, ay, az] = looks.r;
  let level = y;
  let sx = rx;
  let sz = rz;
  for (let layer = 0; layer < 3 && level + ay < y + height + ay * 0.5; layer++) {
    const nx = Math.max(1, Math.floor((sx * 2) / (ax * 2)));
    const nz = Math.max(1, Math.floor((sz * 2) / (az * 2)));
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const x = (i - (nx - 1) / 2) * ax * 2;
        const z = (j - (nz - 1) / 2) * az * 2;
        if ((x * x) / (rx * rx) + (z * z) / (rz * rz) > 1) continue;
        const k = g.rng.range(0.88, 1.08);
        g.blob([x + g.rng.signed(ax * 0.15), level + ay * k * 0.92, z + g.rng.signed(az * 0.15)], [ax * k, ay * k, az * k], looks.n, 0.08, color(of(looks.hex, Math.floor(g.rng.range(0, 3)))));
      }
    }
    level += ay * 1.35;
    sx -= ax;
    sz -= az;
    if (sx < ax || sz < az) break;
  }
}

export const recipes: Record<string, MeshRecipe> = {
  // ------------------------------------------------------------------------------------------
  // Timber

  post: {
    dark: [0.35, 0.25],
    build(i) {
      const top = i.pick("top", ["bevel", "flat", "point"]);
      const c = wood(of(WOOD, i.variant));
      const bevel = Math.min(0.15, (i.size[0] * 0.25) / i.size[1]);
      const tip = Math.min(0.4, (i.size[0] * 1.3) / i.size[1]);
      const stations: [number, number][] =
        top === "flat" ? [[0, 1], [0.5, 0.95], [1, 0.9]] : top === "point" ? [[0, 1], [0.5, 0.95], [1 - tip, 0.92], [1, 0.14]] : [[0, 1], [0.5, 0.95], [1 - bevel, 0.93], [1, 0.62]];
      trunk(i, 6, stations, (s) => (top !== "flat" && s === 2 ? wood(PALE) : c), c, wood(PALE), 0.06);
    },
  },
  squarePost: { dark: [0.25, 0.25], build: (i) => timber(i, wood(of(WOOD, i.variant)), wood(PALE)) },
  stake: {
    dark: [0.4, 0.4],
    build(i) {
      const tip = Math.min(0.4, (i.size[0] * 1.7) / i.size[1]);
      const c = bark(of(BARK, i.variant));
      trunk(i, 7, [[0, 1], [0.45, 0.97], [1 - tip, 0.92], [1, 0.08]], (s) => (s === 2 ? bark(PALE) : c), c, bark(PALE), 0.05);
    },
  },
  picket: {
    dark: [0.3, 0.2],
    build(i) {
      const [w, h, d] = i.size;
      const x = w / 2;
      const top = i.pick("top", ["point", "slant", "round", "flat"]);
      const r = i.g.rng;
      const outline: [number, number][] = [[-x * r.range(0.86, 1), 0], [x * r.range(0.86, 1), 0]];
      if (top === "point") outline.push([x, h - w * 0.75], [r.signed(x * 0.2), h], [-x, h - w * 0.75 + r.signed(w * 0.12)]);
      else if (top === "slant") outline.push([x, h - w * 0.55], [-x, h]);
      else if (top === "round") outline.push([x, h - w * 0.5], [x * 0.55, h - w * 0.12], [0, h], [-x * 0.55, h - w * 0.12], [-x, h - w * 0.5]);
      else outline.push([x, h - r.range(0, 0.02)], [-x, h]);
      i.g.board(outline, 0, d, wood(of(WOOD, i.variant)), wood("#7a5d42"));
    },
  },
  plank: { build: (i) => plank(i, wood(of(WOOD, i.variant)), wood(PALE)) },
  beam: { build: (i) => timber(i, wood(of(["#6f543c", "#64492f", "#7a5e45"], i.variant)), wood("#a5855d")) },
  brace: {
    build(i) {
      const { g, size } = i;
      const [l, h, d] = size;
      const thick = Math.min(h * 0.6, d);
      const rise = h - thick;
      const n = 5;
      const bend = i.variant % 2 ? 1.4 : 1;
      const rings = Array.from({ length: n + 1 }, (_, k): Vec3[] => {
        const t = k / n;
        const a = 2 * t - 1;
        const y = rise * (1 - a * a * (bend === 1 ? 1 : Math.abs(a)));
        const w = 1 - g.rng.range(0, 0.06);
        return [[t * l, y + thick * w, -d / 2], [t * l, y + thick * w, d / 2], [t * l, y, (d / 2) * w], [t * l, y, (-d / 2) * w]];
      });
      g.loft(rings, wood("#6f543c"), wood(PALE), wood(PALE));
    },
  },
  rail: {
    build(i) {
      // Cleft from a trunk: flat faces and one rounded side.
      const { g, axis } = i;
      const [l, du, dv] = extents(axis, i.size);
      const c = wood(of(WOOD, i.variant));
      const rings = [[0, 0.72], [0.3, 1], [0.68, 0.95], [1, 0.7]].map(([t, r], s) => {
        const cu = s % 3 ? g.rng.signed(0.14) * du : 0;
        const cv = s % 3 ? g.rng.signed(0.16) * dv : 0;
        const k = (): number => r * g.rng.range(0.9, 1);
        return ([[0.5, -0.32], [0.42, 0.34], [0, 0.5], [-0.45, 0.3], [-0.48, -0.36]] as const).map(([u, v]) => place(axis, t * l, cu + u * du * k(), cv + v * dv * k()));
      });
      g.loft(rings, (_, j) => (j === 1 || j === 2 ? mul(c, 0.8) : c), wood(PALE), wood(PALE));
    },
  },
  pole: {
    build(i) {
      const c = bark(of(["#7a6450", "#6d5743", "#86705a"], i.variant));
      trunk(i, 5, [[0, 1], [0.33, 0.95], [0.68, 0.9], [1, 0.78]], c, bark(PALE), bark(PALE), 0.12);
    },
  },
  log: {
    build(i) {
      const c = bark(of(BARK, i.variant));
      trunk(i, 8, [[0, 1], [0.5, 0.97], [1, 0.93]], c, bark(PALE), bark("#a88a62"), 0.04);
    },
  },
  firewood: {
    build(i) {
      const { g, axis } = i;
      const [l, du, dv] = extents(axis, i.size);
      const shape = of([[[0.5, -0.5], [0.35, 0.3], [-0.1, 0.5], [-0.5, -0.42]], [[0.5, 0.05], [0.1, 0.5], [-0.5, 0.35], [-0.3, -0.5]], [[0.5, -0.2], [0.2, 0.5], [-0.42, 0.4], [-0.5, -0.4]]] as const, i.variant);
      const ring = (t: number): Vec3[] => shape.map(([u, v]) => place(axis, t * l + g.rng.signed(l * 0.02), u * du * g.rng.range(0.9, 1), v * dv * g.rng.range(0.9, 1)));
      g.loft([ring(0), ring(1)], (_, j) => (j === 1 ? wood("#6a523c") : wood("#ab8a60")), wood("#c0a073"), wood("#c0a073"));
    },
  },
  stump: {
    dark: [0.3, 0.2],
    build(i) {
      const r = Math.min(i.size[0], i.size[2]) / 2;
      standing(i.g, i.size[1], r, 8, bark(of(BARK, i.variant)), bark("#b39469"), 1.35);
    },
  },
  ladder: {
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const t = Math.min(0.07, w * 0.15);
      for (const s of [-1, 1]) g.bar([(s * (w - t)) / 2, 0, 0], [(s * (w - t)) / 2, h, 0], t, d, wood(WOOD[0]), wood(PALE));
      const n = Math.max(2, Math.round(h / 0.3));
      for (let k = 0; k < n; k++) {
        const y = ((k + 0.5) * h) / n + g.rng.signed(0.015);
        g.bar([-w / 2 + t * 0.5, y, 0], [w / 2 - t * 0.5, y, 0], 0.04, d * 0.6, wood(WOOD[2]));
      }
    },
  },

  // ------------------------------------------------------------------------------------------
  // Walls and fittings

  wattle: {
    dark: [0.3, 0.2],
    build(i) {
      const { g, size } = i;
      const [l, h, d] = size;
      const sticks = Math.max(2, Math.round(l / 0.34));
      const rods = Math.max(3, Math.min(10, Math.round(h / 0.062)));
      const step = h / rods;
      const amp = d * 0.19;
      g.grain = "y";
      for (let k = 0; k < sticks; k++) {
        const x = ((k + 0.5) / sticks - 0.5) * l;
        const r = d * 0.17;
        g.loft([Geo.ring(0, r, r, 5), Geo.ring(h, r * 0.85, r * 0.85, 5)].map((ring) => ring.map((p): Vec3 => [p[0] + x, p[1], p[2]])), bark("#4f3f31"), undefined, bark(PALE));
      }
      g.grain = "x";
      const colors = ["#7d6650", "#6c5641", "#8c755b", "#776049"].map(bark);
      for (let row = 0; row < rods; row++) {
        const y = (row + 0.5) * step;
        const c = of(colors, Math.floor(g.rng.range(0, 4)));
        // Each rod reaches over its neighbours, so that the weave is closed. The outer ones end level
        // with the panel, as another one may stand on top.
        const outer = row === 0 || row === rods - 1;
        const thick = step * g.rng.range(0.74, 0.84);
        const [up, down] = [row === rods - 1 ? step / 2 : thick, row === 0 ? step / 2 : thick];
        const sway = outer ? amp * 0.5 : amp;
        const ring = (x: number, z: number, lift: number, scale: number): Vec3[] =>
          ([[up, 0], [up * 0.45, d * 0.25], [-down * 0.45, d * 0.25], [-down, 0], [-down * 0.45, -d * 0.25], [up * 0.45, -d * 0.25]] as const).map(([u, v]) => [x, y + lift + u, z + v * scale]);
        const rings: Vec3[][] = [];
        for (let k = 0; k <= sticks + 1; k++) {
          const inner = k > 0 && k <= sticks;
          const x = k === 0 ? -l / 2 : inner ? ((k - 0.5) / sticks - 0.5) * l : l / 2;
          const z = inner ? ((k + row + i.variant) % 2 ? sway : -sway) : 0;
          // Thin ends stay inside the post, also where the fence turns a corner.
          rings.push(ring(x, z, inner && !outer ? g.rng.signed(step * 0.08) : 0, inner ? 1 : 0.6));
        }
        g.loft(rings, (_, j) => (j === 2 || j === 3 ? mul(c, 0.72) : c), bark(PALE), bark(PALE));
      }
    },
  },
  panel: {
    dark: [0.12, 0.25],
    build(i) {
      const { g, size } = i;
      const [l, h, d] = size;
      g.mottle = 0.025;
      const n = 3;
      const grid = (z: number): Vec3[][] =>
        Array.from({ length: n + 1 }, (_, a) =>
          Array.from({ length: n + 1 }, (_, b): Vec3 => {
            const rim = a === 0 || b === 0 || a === n || b === n;
            const wobble = rim ? 0 : 0.05;
            return [(a / n - 0.5 + g.rng.signed(wobble)) * l, (b / n + g.rng.signed(wobble)) * h, z * (rim ? 0.93 : 0.93 + g.rng.range(0, 0.07))];
          }),
        );
      const c = plaster(of(["#dccfb1", "#d6c7a6", "#e0d5ba"], i.variant));
      g.sheet(grid(d / 2), grid(-d / 2), () => c);
    },
  },
  door: {
    dark: [0.25, 0.3],
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const n = Math.max(3, Math.round(w / 0.22));
      const thick = d * 0.5;
      for (let k = 0; k < n; k++) {
        const x = ((k + 0.5) / n - 0.5) * w;
        g.box(x, k % 2 ? h * 0.004 : 0, -d * 0.1 + g.rng.signed(d * 0.03), (w / n) * 0.97, h * (k % 2 ? 0.99 : 1), thick, wood(of(["#7b5d41", "#6e5238", "#86684a"], k + i.variant)), 0.02);
      }
      for (const y of [0.18, 0.8]) {
        g.box(0, h * y - 0.06, -d * 0.4, w * 0.88, 0.12, d * 0.2, wood("#634a33"));
        g.box(-w * 0.1, h * y - 0.03, d * 0.2, w * 0.78, 0.06, d * 0.14, wood(METAL), 0.02);
      }
      if (i.variant % 2) g.bar([-w * 0.34, h * 0.24, -d * 0.4], [w * 0.34, h * 0.74, -d * 0.4], 0.11, d * 0.18, wood("#634a33"));
      g.board([[w * 0.32, h * 0.44], [w * 0.38, h * 0.44], [w * 0.4, h * 0.47], [w * 0.38, h * 0.5], [w * 0.32, h * 0.5], [w * 0.3, h * 0.47]], d * 0.33, d * 0.34, wood(METAL));
    },
  },
  shutter: {
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const n = Math.max(2, Math.round(w / 0.16));
      for (let k = 0; k < n; k++) g.box(((k + 0.5) / n - 0.5) * w, 0, -d * 0.2, (w / n) * 0.96, h * (k % 2 ? 1 : 0.985), d * 0.6, wood(of(["#7b5d41", "#86684a", "#6e5238"], k + i.variant)), 0.02);
      for (const y of [0.2, 0.78]) g.box(0, h * y - 0.035, d * 0.3, w * 0.9, 0.07, d * 0.4, wood("#5f4731"));
    },
  },
  window: {
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const f = Math.min(0.09, w * 0.14, h * 0.14);
      const c = wood("#6a5039");
      for (const s of [-1, 1]) g.box((s * (w - f)) / 2, 0, 0, f, h, d * 0.94, c, 0.02);
      g.box(0, 0, 0, w - f * 1.6, f, d, c, 0.02);
      g.box(0, h - f, 0, w - f * 1.6, f, d * 0.94, c, 0.02);
      const bar = Math.min(0.045, f * 0.5);
      const across = i.variant % 2 ? 2 : 1;
      for (let k = 1; k <= 2; k++) g.box((k / 3 - 0.5) * w, f * 0.8, 0, bar, h - f * 1.6, d * 0.3, wood("#7d6147"));
      for (let k = 1; k <= across; k++) g.box(0, (k / (across + 1)) * h - bar / 2, 0, w - f * 1.6, bar, d * 0.42, wood("#7d6147"));
    },
  },
  gate: {
    dark: [0.2, 0.2],
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const c = wood(of(WOOD, i.variant));
      const u = Math.min(0.11, w * 0.1);
      for (const s of [-1, 1]) g.box((s * (w - u)) / 2, 0, 0, u, h * (s < 0 ? 1 : 0.93), d * 0.7, c, 0.04);
      const rows = Math.max(2, Math.round(h / 0.3));
      for (let k = 0; k < rows; k++) {
        const y = h * (0.1 + (0.76 * k) / (rows - 1));
        g.bar([-w / 2 + u * 0.4, y, d * 0.12], [w / 2 - u * 0.4, y + g.rng.signed(0.012), d * 0.12], Math.min(0.09, (h / rows) * 0.42), d * 0.36, of([c, wood(WOOD[2]), wood(WOOD[0])], k), wood(PALE));
      }
      const [a, b] = i.variant % 2 ? [0.86, 0.1] : [0.1, 0.86];
      g.bar([-w / 2 + u * 0.8, h * a, -d * 0.28], [w / 2 - u * 0.8, h * b, -d * 0.28], 0.085, d * 0.4, wood("#74583e"), wood(PALE));
      for (const y of [0.16, 0.78]) g.box(-w / 2 + w * 0.11, h * y - 0.02, d * 0.4, w * 0.2, 0.045, d * 0.2, wood(METAL), 0.02);
    },
  },
  bracket: {
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const t = Math.min(0.05, h * 0.2, d * 0.2);
      const c = wood("#6f543c");
      g.box(0, 0, -d / 2 + t / 2, w, h, t, c);
      g.box(0, h - t, 0, w * 0.96, t, d, c);
      g.grain = "y";
      const a = h * 0.12;
      const e = d / 2 - t * 0.6;
      const s = -d / 2 + t * 0.9;
      const x = w * 0.36;
      // Diagonal strut in the YZ plane.
      const ring = (at: number): Vec3[] => [[at, a, s], [at, h - t * 0.9, e - t], [at, h - t * 0.9, e], [at, a - t * 0.4, s + t * 0.4]];
      g.loft([ring(-x), ring(x)], c);
    },
  },

  // ------------------------------------------------------------------------------------------
  // Stone

  stone: {
    dark: [0.25, 0.12],
    build(i) {
      const { g, size } = i;
      const points: Vec3[] = [];
      const n = 15;
      const turn = g.rng.range(0, TAU);
      for (let k = 0; k < n; k++) {
        const y = 1 - (2 * k + 1) / n;
        const r = Math.sqrt(1 - y * y);
        const a = turn + k * 2.399963;
        const s = 1 - g.rng.range(0, 0.22);
        // Push the points outwards to get a blockier shape than a ball.
        const boxy = 1 / (0.45 + 0.55 * Math.max(Math.abs(r * cos(a)), Math.abs(y), Math.abs(r * sin(a))));
        points.push([(size[0] / 2) * r * cos(a) * s * boxy, Math.max(-size[1] * 0.3 - g.rng.range(0, 0.004), (size[1] / 2) * y * s * boxy), (size[2] / 2) * r * sin(a) * s * boxy]);
      }
      const c = stone(of(STONE, i.variant));
      g.hull(points, (normal) => mul(c, normal[1] > 0.5 ? 1 : 0.88));
    },
  },
  fieldStone: { build: (i) => block(i.g, [0, 0, 0], i.size, 0.24, 0.45, stone(of(STONE, i.variant))) },
  block: { build: (i) => block(i.g, [0, 0, 0], i.size, 0.06, 0.28, stone(of(STONE, i.variant))) },
  coping: {
    build(i) {
      const [w, h, d] = i.size;
      const r = i.g.rng;
      const c = stone(of(STONE, i.variant));
      const outline: [number, number][] = [[-d / 2, 0], [d / 2, 0], [d * r.range(0.42, 0.5), h * r.range(0.5, 0.65)], [d * r.range(0.15, 0.32), h * r.range(0.86, 1)], [-d * r.range(0.1, 0.3), h], [-d / 2, h * r.range(0.45, 0.65)]];
      // Outline in the ZY plane; extruded along X: u = Y, v = Z.
      const ring = (x: number, k: number): Vec3[] => [...outline].reverse().map(([z, y]) => [x, y * k, z * k + r.signed(0.01)]);
      i.g.loft([ring(-w / 2, r.range(0.9, 0.97)), ring(0, 1), ring(w / 2, r.range(0.88, 0.96))], c);
    },
  },
  cobble: {
    build(i) {
      const { g, size } = i;
      const [l, h, d] = size;
      const n = 6;
      const turn = PI / 6 + g.rng.signed(0.15);
      const k = Array.from({ length: n }, () => g.rng.range(0.9, 1.06));
      const c = stone(of(["#878175", "#7a756b", "#928a7d"], i.variant));
      const ring = (y: number, r: number): Vec3[] =>
        Geo.ring(y, (l / 2) * r, (d / 2) * r, n, (j) => k[j], turn).map((p) => [clamp(p[0], (-l / 2) * 0.95 * r, (l / 2) * 0.95 * r), p[1], clamp(p[2], (-d / 2) * 0.95 * r, (d / 2) * 0.95 * r)]);
      const tip = ring(h, 0.55).map((p): Vec3 => [p[0], h * g.rng.range(0.94, 1), p[2]]);
      g.loft([ring(0, 0.92), ring(h * 0.6, 1), tip], (s) => (s === 0 ? mul(c, 0.62) : mul(c, 0.86)), mul(c, 0.5), c);
    },
  },
  slab: {
    build(i) {
      const { g, size } = i;
      const [l, h, d] = size;
      const r = g.rng;
      const outline: [number, number][] = [];
      for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) {
        const cx = (x * l) / 2;
        const cz = (z * d) / 2;
        const cut = r.range() < 0.6 ? Math.min(l, d) * r.range(0.08, 0.24) : 0;
        if (cut === 0) outline.push([cx, cz]);
        // Order: counter-clockwise seen from above.
        else if (x * z > 0) outline.push([cx - x * cut, cz], [cx, cz - z * cut]);
        else outline.push([cx, cz - z * cut], [cx - x * cut, cz]);
      }
      const c = stone(of(["#a09a8c", "#948f83", "#aaa394"], i.variant));
      const edge = Math.min(0.02, h * 0.3);
      const ring = (y: number, inset: number): Vec3[] => outline.map(([x, z]) => [x * (1 - inset / l), y, z * (1 - inset / d)]);
      g.loft([ring(0, 0), ring(h - edge, 0), ring(h, edge * 3)], (s) => mul(c, s === 0 ? 0.6 : 0.85), mul(c, 0.5), c);
    },
  },

  // ------------------------------------------------------------------------------------------
  // Roof

  shingle: {
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const cut = h * 0.05;
      const ring = (y: number, thick: number, k: number): Vec3[] => {
        const a = y === 0 ? g.rng.range(0, cut) : 0;
        const b = y === 0 ? g.rng.range(0, cut) : 0;
        return [[-w * 0.5 * k, y + a, -d / 2 + thick], [w * 0.5 * k, y + b, -d / 2 + thick], [w * 0.5 * k, y + b, -d / 2], [-w * 0.5 * k, y + a, -d / 2]];
      };
      g.grain = "y";
      g.loft([ring(0, d, 0.98), ring(h, d * 0.3, 0.94)], wood(of(["#857161", "#786455", "#927c69"], i.variant)), wood("#5b4838"));
    },
  },
  thatch: {
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const n = Math.max(3, Math.round(w / 0.16));
      g.grain = "y";
      for (let k = 0; k < n; k++) {
        const x = ((k + 0.5) / n - 0.5) * w;
        const half = (w / n) * 0.56;
        const x0 = Math.max(-w / 2, x - half);
        const x1 = Math.min(w / 2, x + half);
        const low = k === i.variant % n ? 0 : g.rng.range(0, h * 0.09);
        const out = d * (k === (i.variant + 1) % n ? 1 : g.rng.range(0.82, 1));
        const ring = (y: number, t: number, slant: number): Vec3[] => [[x0, y, -d / 2 + t], [x1, y + slant, -d / 2 + t], [x1, y + slant, -d / 2], [x0, y, -d / 2]];
        g.loft([ring(low, out, g.rng.range(0, h * 0.04)), ring(h * 0.5, out * 0.85, 0), ring(h, d * 0.35, 0)], straw(of(["#b3965a", "#a4884f", "#bfa268"], k + i.variant)), straw("#7d6536"));
      }
    },
  },
  roofTile: {
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const n = 4;
      const t = d * 0.3;
      const grid = (lift: number): Vec3[][] =>
        Array.from({ length: n + 1 }, (_, a) => {
          const x = a / n - 0.5;
          const z = -d / 2 + (d - t) * (1 - 4 * x * x) + lift;
          return [[x * w, 0, z], [x * w * 0.92, h, z - d * 0.12]];
        });
      const c = clay(of(["#a5603f", "#97553a"], i.variant));
      g.sheet(grid(t), grid(0), () => c);
    },
  },
  ridge: {
    build(i) {
      const { g, size } = i;
      const [l, h, d] = size;
      const n = Math.max(3, Math.round(l / 0.2));
      const t = h * 0.3;
      const across = 4;
      // Rows run from back to front: dz x dx points up.
      const top: Vec3[][] = [];
      const below: Vec3[][] = [];
      for (let a = 0; a <= across; a++) {
        const z = a / across - 0.5;
        const y = (h - t) * (1 - 2 * Math.abs(z)) + t;
        const rim = a === 0 || a === across;
        top.push([]);
        below.push([]);
        for (let b = 0; b <= n; b++) {
          const ragged = rim ? g.rng.range(0.86, 1) : 1;
          const x = (b / n - 0.5) * l;
          const bump = a === across / 2 && b > 0 && b < n ? g.rng.range(-0.06, 0) * h : 0;
          top[a].push([x, y + bump - (rim ? t * 0.35 : 0), z * d * ragged]);
          below[a].push([x, y - t, z * d * ragged * 0.96]);
        }
      }
      g.grain = "y";
      g.sheet(top, below, (_, b) => straw(of(["#a98b50", "#b99b60", "#9d8148"], b + i.variant)));
      g.grain = "x";
      for (const s of [-1, 1]) g.bar([-l / 2, h * 0.72, s * d * 0.17], [l / 2, h * 0.72, s * d * 0.17], h * 0.09, d * 0.04, straw("#7c6238"));
    },
  },
  ridgeBoard: {
    build(i) {
      const { g, size } = i;
      const [l, h, d] = size;
      const t = Math.min(0.035, h * 0.3);
      const c = wood(of(WOOD, i.variant + 1));
      for (const s of [-1, 1]) {
        const ring = (x: number): Vec3[] => {
          const low = g.rng.range(0, h * 0.06);
          const points: Vec3[] = [[x, h, 0], [x, low + t, (s * d) / 2], [x, low, s * (d / 2 - t)], [x, h - t * 1.4, 0]];
          return s > 0 ? points : points.reverse();
        };
        g.loft([ring(-l / 2 + g.rng.range(0, 0.02)), ring(l / 2 - g.rng.range(0, 0.02))], s > 0 ? c : mul(c, 0.92), wood(PALE), wood(PALE));
      }
    },
  },

  // ------------------------------------------------------------------------------------------
  // Plants

  tuft: {
    dark: [0.35, 0.12],
    lift: 0.7,
    build(i) {
      tuftOf(i.g, i.size, 7 + i.variant, Math.min(i.size[0], i.size[2]) * 0.09, leaf(of(["#5f7738", "#58703a", "#6b7d3a"], i.variant)), leaf(of(["#8a9f50", "#7e9850", "#9aa556"], i.variant)));
    },
  },
  reed: {
    dark: [0.3, 0.3],
    lift: 0.8,
    build(i) {
      const { g, size } = i;
      tuftOf(g, [size[0], size[1] * 0.85, size[2]], 8, size[0] * 0.07, leaf("#5e7442"), leaf("#8c9a58"));
      for (let k = 0; k < 3 + i.variant; k++) {
        const a = k * 2.2 + g.rng.range(0, 1);
        const x = size[0] * 0.14 * sin(a);
        const z = size[2] * 0.14 * cos(a);
        const top = size[1] * (k === 0 ? 1 : g.rng.range(0.8, 0.95));
        const w = size[0] * 0.014;
        const at = (y: number, r: number): Vec3[] => Geo.ring(y, r, r, 4).map((p) => [p[0] + x * (1 + (y / size[1]) * 0.6), y, p[2] + z * (1 + (y / size[1]) * 0.6)]);
        g.loft([at(0, w), at(top * 0.78, w), at(top * 0.8, w * 3), at(top * 0.95, w * 2.6), at(top, w * 0.6)], (s) => (s === 0 ? leaf("#7f8a4e") : leaf("#6d4c30")));
      }
    },
  },
  flower: {
    dark: [0.3, 0.12],
    lift: 0.8,
    build(i) {
      const { g, size } = i;
      tuftOf(g, [size[0] * 0.8, size[1] * 0.6, size[2] * 0.8], 5, size[0] * 0.07, leaf("#5f7738"), leaf("#7f964b"));
      const petal = leaf(of(["#d8b23c", "#e6e2d2", "#6f7fb8"], i.variant));
      for (let k = 0; k < 4; k++) {
        const a = k * 1.7 + g.rng.signed(0.3);
        const r = size[0] * g.rng.range(0.15, 0.36);
        const h = size[1] * (k === 0 ? 0.92 : g.rng.range(0.6, 0.85));
        blade(g, 0.3 * r * sin(a), 0.3 * r * cos(a), h, size[0] * 0.035, 0.7 * r, a, leaf("#637a3c"), leaf("#74894a"));
        const s = size[0] * 0.085;
        g.blob([r * sin(a), h, r * cos(a)], [s, s * 0.7, s], 7, 0.1, petal);
      }
    },
  },
  crop: {
    dark: [0.3, 0.1],
    lift: 0.4,
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      if (i.pick("kind", ["cabbage", "grain"]) === "grain") {
        for (let k = 0; k < 8; k++) {
          const a = k * 2.4 + g.rng.range(0, 0.5);
          const r = w * 0.32 * Math.sqrt((k + 0.3) / 8);
          const top = h * (k === 0 ? 0.98 : g.rng.range(0.8, 0.95));
          const lean = w * g.rng.range(0.04, 0.12);
          const x = r * sin(a);
          const z = r * cos(a) * (d / w);
          blade(g, x, z, top, w * 0.035, lean, a, leaf("#98904c"), leaf("#bfa75a"));
          g.blob([x + lean * sin(a), top * 0.9, z + lean * cos(a)], [w * 0.035, h * 0.12, w * 0.035], 7, 0.05, leaf("#cba955"));
        }
        return;
      }
      const inner = leaf(of(["#93a968", "#8a7f92"], i.variant));
      const outer = leaf(of(["#64814a", "#5d6a5e"], i.variant));
      g.blob([0, h * 0.6, 0], [w * 0.28, h * 0.4, d * 0.28], 14, 0.08, foliage(outer, inner, h * 0.2, h));
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6 + g.rng.signed(0.2);
        const c = cos(a);
        const s = sin(a);
        const y = h * g.rng.range(0.5, 0.75);
        const at = (out: number, side: number, up: number): Vec3 => [s * out * w + c * side * w, up, c * out * d - s * side * d];
        g.hull([at(0.1, 0, 0), at(0.3, 0.17, y * 0.55), at(0.3, -0.17, y * 0.55), at(0.5, 0.09, y), at(0.5, -0.09, y * 0.94), at(0.36, 0.01, y * 0.45)], outer);
      }
    },
  },
  bush: {
    dark: [0.35, 0.3],
    lift: 0.25,
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const paintIt = foliage(leaf(of(["#3d5230", "#44562c", "#38502f"], i.variant)), leaf(of(["#7c9350", "#8c9a4c", "#6d8d4f"], i.variant)), 0, h);
      g.mottle = 0.12;
      g.blob([0, h * 0.55, 0], [w * 0.33, h * 0.45, d * 0.33], 14, 0.15, paintIt);
      const n = 4 + (i.variant % 2);
      for (let k = 0; k < n; k++) {
        const a = (k * TAU) / n + g.rng.signed(0.35);
        const r = g.rng.range(0.24, 0.29);
        g.blob([sin(a) * w * 0.25, h * g.rng.range(0.26, 0.46), cos(a) * d * 0.25], [w * r, h * g.rng.range(0.26, 0.34), d * r], 12, 0.18, paintIt);
      }
    },
  },
  hedge: {
    dark: [0.45, 0.4],
    lift: 0.25,
    build(i) {
      const { g, size } = i;
      const [l, h, d] = size;
      const low = leaf("#3a4f2c");
      const high = leaf(of(["#718a48", "#6e8849", "#748b48"], i.variant));
      g.mottle = 0.16;
      const profile = [[0, -0.34], [0.35, -0.42], [0.78, -0.38], [0.94, -0.2], [0.95, 0.2], [0.78, 0.38], [0.35, 0.42], [0, 0.34]] as const;
      const n = Math.max(3, Math.round(l / 0.28));
      const rings = Array.from({ length: n + 1 }, (_, a) => {
        const rim = a === 0 || a === n;
        return profile.map(([y, z]): Vec3 => {
          const k = rim ? 0 : 0.06;
          return [(a / n - 0.5 + (rim ? 0 : g.rng.signed(0.06) / n)) * l, Math.max(0, (y + (y > 0 ? g.rng.signed(k) : 0)) * h), (z + g.rng.signed(k)) * d];
        });
      });
      g.loft(rings, (_, j) => {
        const t = (profile[j][0] + profile[(j + 1) % 8][0]) / 2;
        return [lerp(low[0], high[0], t), lerp(low[1], high[1], t), lerp(low[2], high[2], t)];
      });
      const tint = foliage(low, high, 0, h);
      const clumps = Math.max(3, Math.round(l * h * 5));
      for (let k = 0; k < clumps; k++) {
        const x = ((k + 0.5) / clumps - 0.5) * l * 0.78;
        const side = k % 3 === 0 ? 0 : k % 3 === 1 ? 1 : -1;
        const y = side === 0 ? h * 0.92 : h * g.rng.range(0.3, 0.8);
        const r = g.rng.range(0.1, 0.15);
        g.blob([x, Math.min(y, h - r * 0.8), side * d * 0.32], [Math.min(r * 1.6, l * 0.11), r * 1.3, d * 0.18], 9, 0.2, tint);
      }
    },
  },
  tree: {
    dark: [0.25, 0.5],
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const r = Math.min(w, d) * 0.075;
      const lean = w * g.rng.signed(0.04);
      const wooden = leaf(of(["#6b5642", "#5f4d3c", "#75604a"], i.variant));
      standing(g, h * 0.58, r, 7, wooden, wooden, 1.5, lean);
      for (const [a, y] of [[g.rng.range(0, 3), 0.36], [g.rng.range(3, 6), 0.43]]) {
        const from: Vec3 = [lean * 0.5, h * y, 0];
        g.bar(from, [from[0] + sin(a) * w * 0.24, h * (y + 0.16), cos(a) * d * 0.24], r * 0.7, r * 0.7, wooden);
      }
      g.mottle = 0.1;
      const tint = foliage(leaf(of(["#3f5a30", "#4b5d2c", "#395631"], i.variant)), leaf(of(["#7f9a50", "#94a04c", "#6f9353"], i.variant)), h * 0.35, h);
      g.blob([lean, h * 0.76, 0], [w * 0.31, h * 0.24, d * 0.31], 18, 0.14, tint);
      const n = 4 + (i.variant % 3);
      for (let k = 0; k < n; k++) {
        const a = (k * TAU) / n + g.rng.signed(0.3);
        const s = g.rng.range(0.2, 0.26);
        g.blob([lean + sin(a) * w * 0.25, h * g.rng.range(0.5, 0.7), cos(a) * d * 0.25], [w * s, h * g.rng.range(0.13, 0.17), d * s], 14, 0.16, tint);
      }
    },
  },
  conifer: {
    dark: [0.25, 0.5],
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      standing(g, h * 0.3, w * 0.075, 6, leaf("#5e4a39"), leaf("#5e4a39"), 1.35);
      const tiers = 4 + (i.variant % 2);
      const low = leaf("#2f4a32");
      const high = leaf(of(["#547250", "#4f7048"], i.variant));
      for (let k = 0; k < tiers; k++) {
        const t = k / tiers;
        const y = h * (0.14 + 0.8 * t);
        const r = 0.5 * (1 - t * 0.86);
        const top = k === tiers - 1 ? h : y + (h * 0.8 * 1.75) / tiers;
        const sides = 8;
        const wide = Array.from({ length: sides }, (_, j) => (j % 2 ? 0.8 : 1) * g.rng.range(0.9, 1));
        const turn = g.rng.range(0, 1);
        const skirt = Geo.ring(y, w * r, d * r, sides, (j) => wide[j], turn).map((p, j): Vec3 => [p[0], p[1] - (j % 2 ? 0 : h * 0.025), p[2]]);
        const c: Color = [lerp(low[0], high[0], 0.4 + t * 0.6), lerp(low[1], high[1], 0.4 + t * 0.6), lerp(low[2], high[2], 0.4 + t * 0.6)];
        g.loft([[[0, y + h * 0.05, 0]], skirt, [[g.rng.signed(w * 0.01), top, 0]]], (s) => (s === 0 ? mul(low, 0.7) : c));
      }
    },
  },

  // ------------------------------------------------------------------------------------------
  // Goods

  crate: {
    dark: [0.2, 0.1],
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const t = Math.min(0.03, w * 0.06);
      const open = i.flag("open");
      const n = Math.max(2, Math.round(h / 0.17));
      const tones = ["#93734f", "#85664a", "#a08058"].map(wood);
      const c = (): Color => of(tones, Math.floor(g.rng.range(0, 3)));
      const rim = open ? h : h - t;
      for (let k = 0; k < n; k++) {
        const y = (k * rim) / n;
        const s = (rim / n) * 0.93;
        for (const z of [-1, 1]) g.box(0, y, z * (d / 2 - t), w - t, s, t, c());
        for (const x of [-1, 1]) g.box(x * (w / 2 - t), y, 0, t, s, d - t * 2.6, c());
      }
      for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(x * (w / 2 - t * 1.2), 0, z * (d / 2 - t * 0.6), t * 2.4, h * (open ? 1 : 0.98), t * 1.2, wood("#6c5139"));
      if (open) {
        g.box(0, t * 0.4, 0, w - t * 2.4, t, d - t * 2.4, wood("#5d4632"));
        return;
      }
      g.box(0, t, 0, w - t * 2.5, h - t * 2.5, d - t * 2.5, wood("#3d2f23"));
      const m = Math.max(2, Math.round(d / 0.17));
      for (let k = 0; k < m; k++) g.box(0, h - t, ((k + 0.5) / m - 0.5) * d, w, t, (d / m) * 0.94, c());
      if (i.variant % 2) g.bar([-w * 0.42, h * 0.1, d / 2], [w * 0.42, h * 0.86, d / 2], 0.06, t * 1.2, wood("#6c5139"));
    },
  },
  barrel: {
    dark: [0.2, 0.12],
    build(i) {
      const { g, size } = i;
      const [w, h] = size;
      const r = w / 2;
      const stations: [number, number, boolean][] = [[0, 0.8, false], [0.1, 0.87, true], [0.17, 0.91, false], [0.36, 0.985, true], [0.43, 1, false], [0.57, 1, true], [0.64, 0.985, false], [0.83, 0.91, true], [0.9, 0.87, false], [1, 0.8, false]];
      const rings = stations.map(([y, k]) => Geo.ring(y * h, r * k, r * k, 10));
      rings.push(Geo.ring(h, r * 0.7, r * 0.7, 10), Geo.ring(h * 0.96, r * 0.69, r * 0.69, 10));
      const staves = Array.from({ length: 10 }, (_, j) => wood(of(["#8a6644", "#7b5a3c", "#96724e"], j * 2 + i.variant)));
      g.loft(rings, (s, j) => (s < 9 && stations[s][2] ? wood(METAL) : s > 9 ? wood("#5c4430") : staves[j]), wood("#5c4430"), wood("#8f6e4b"));
      if (i.variant % 2) g.box(0, h * 0.95, 0, r * 0.16, h * 0.05, r * 0.16, wood("#c0a073"));
    },
  },
  basket: {
    dark: [0.25, 0.1],
    build(i) {
      const { g, size } = i;
      const [w, h] = size;
      const r = w / 2;
      const filled = i.pick("filled", ["none", "apples", "bread", "cabbage"]);
      const rim = filled === "none" ? h : h * 0.78;
      const a = straw("#a3814a");
      const b = straw("#86683a");
      g.grain = "y";
      vessel(g, [[r * 0.72, 0], [r * 0.82, rim * 0.3], [r * 0.9, rim * 0.6], [r * 0.93, rim * 0.86], [r, rim * 0.88], [r, rim]], 10, r * 0.14, rim * (filled === "none" ? 0.12 : 0.7), (s, j) => (s >= 3 ? straw("#93733f") : (s + j) % 2 ? a : b), straw("#5f4a29"), b);
      if (filled !== "none") goods(g, filled, rim * 0.7, r * 0.8, r * 0.8, h - rim * 0.7, (hex) => straw(hex));
      if (filled === "none" && i.variant % 2) {
        // Handle: a flat arch over the opening.
        const n = 6;
        const arch = Array.from({ length: n + 1 }, (_, k): Vec3[] => {
          const t = (k / n) * PI;
          const x = -cos(t) * r * 0.94;
          const y = rim * 0.85 + sin(t) * h * 0.7;
          const nx = -cos(t) * 0.02;
          const ny = sin(t) * 0.02;
          return [[x + nx, y + ny, -0.018], [x + nx, y + ny, 0.018], [x - nx, y - ny, 0.018], [x - nx, y - ny, -0.018]];
        });
        g.loft(arch, b);
      }
    },
  },
  sack: {
    dark: [0.2, 0.15],
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const n = 8;
      const lump = Array.from({ length: n }, () => g.rng.range(0.9, 1.05));
      const ring = (y: number, k: number, dx = 0): Vec3[] => Geo.ring(y * h, (w / 2) * k, (d / 2) * k, n, (j) => lump[j] * g.rng.range(0.96, 1.02)).map((p) => [p[0] + dx * w, p[1], p[2]]);
      const lean = g.rng.signed(0.06);
      const c = cloth(of(["#a8916a", "#9a8562", "#b39d78"], i.variant));
      g.loft([ring(0, 0.82), ring(0.12, 1), ring(0.45, 0.97), ring(0.7, 0.72, lean * 0.5), ring(0.8, 0.27, lean), ring(0.84, 0.25, lean), ring(1, 0.5, lean * 1.4)], (s) => (s === 4 ? cloth("#6d5636") : c), c, cloth("#77654a"));
    },
  },
  bucket: {
    build(i) {
      const [w, h] = i.size;
      const r = w / 2;
      vessel(i.g, [[r * 0.78, 0], [r * 0.83, h * 0.2], [r * 0.85, h * 0.32], [r * 0.94, h * 0.72], [r * 0.96, h * 0.84], [r, h]], 9, r * 0.13, h * 0.1, (s, j) => (s === 1 || s === 3 ? wood(METAL) : wood(of(WOOD, j))), wood("#5a4331"), wood("#6c5139"));
    },
  },
  pot: {
    build(i) {
      const [w, h] = i.size;
      const r = w / 2;
      const profiles: [number, number][][] = [
        [[0.55, 0], [0.92, 0.25], [1, 0.45], [0.8, 0.7], [0.45, 0.85], [0.5, 1]],
        [[0.65, 0], [0.95, 0.2], [1, 0.55], [0.85, 0.8], [0.8, 0.88], [0.9, 1]],
        [[0.45, 0], [0.75, 0.3], [0.93, 0.7], [1, 0.9], [1, 1]],
      ];
      const v = i.variant % 3;
      const c = clay(of(["#a0613f", "#8f5b42", "#ad7350"], v));
      const band = v === 1 ? 2 : 1;
      vessel(i.g, profiles[v].map(([a, b]): [number, number] => [a * r, b * h]), 9, r * 0.1, h * (v === 2 ? 0.35 : 0.6), (s) => (s === band ? mul(c, 0.8) : c), clay("#4a2c20"), c);
    },
  },
  produce: {
    build(i) {
      const kind = i.pick("kind", ["apples", "bread", "cabbage", "turnips"]);
      goods(i.g, kind, 0, i.size[0] / 2, i.size[2] / 2, i.size[1], leaf);
    },
  },

  // ------------------------------------------------------------------------------------------
  // Cloth, rope, light

  awning: {
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const color = i.pick<Stripe>("stripes", ["red", "blue", "green", "ochre", "none"]);
      g.mottle = 0.03;
      const n = Math.max(4, Math.round(w / 0.3 / 2) * 2);
      const m = 4;
      const drop = Math.min(0.18, h * 0.35);
      const sag = Math.min(0.12, h * 0.2);
      // Rows run from back to front: dz x dx points up.
      const grid = (shift: number): Vec3[][] =>
        Array.from({ length: m + 1 }, (_, a) => {
          const t = a / m;
          return Array.from({ length: n + 1 }, (_, b): Vec3 => {
            const s = b / n;
            const y = lerp(h, drop, t) - sag * 4 * t * (1 - t) * (0.7 + 1.2 * s * (1 - s));
            return [(s - 0.5) * w, y - shift, (t - 0.5) * (d - 0.02)];
          });
        });
      const stripe = (b: number): Color => cloth(b % 2 ? STRIPES.none : STRIPES[color]);
      g.sheet(grid(0), grid(0.012), (_, b) => stripe(b + i.variant));
      for (let b = 0; b < n; b++) {
        const x0 = (b / n - 0.5) * w;
        const x1 = ((b + 1) / n - 0.5) * w;
        const x = (x0 + x1) / 2;
        const q = (x1 - x0) / 4;
        g.board([[x - q, drop * 0.12], [x, 0], [x + q, drop * 0.12], [x1, drop * 0.5], [x1, drop], [x0, drop], [x0, drop * 0.5]], d / 2 - 0.006, 0.012, stripe(b + i.variant));
      }
    },
  },
  cloth: {
    build(i) {
      const { g, size } = i;
      const [w, h, d] = size;
      const color = i.pick<Stripe>("stripes", ["none", "red", "blue", "green", "ochre"]);
      g.mottle = 0.04;
      const n = Math.max(4, Math.round(w / 0.16 / 2) * 2);
      const t = Math.min(0.012, d * 0.3);
      const phase = g.rng.range(0, 1);
      const hem = Array.from({ length: n + 1 }, () => g.rng.range(0, h * 0.04));
      const grid = (front: number): Vec3[][] =>
        Array.from({ length: n + 1 }, (_, a) =>
          [0, 0.45, 1].map((v, b): Vec3 => [(a / n - 0.5) * w, b === 0 ? hem[a] : v * h, (d / 2 - t) * sin((a + phase) * 1.9) * (1 - v * 0.8) + front]),
        );
      g.sheet(grid(t), grid(0), (a) => cloth(color === "none" ? "#d9d0ba" : (a + i.variant) % 2 ? STRIPES.none : STRIPES[color]));
    },
  },
  pennant: {
    build(i) {
      const [w, h, d] = i.size;
      const c = cloth(of([STRIPES.red, STRIPES.ochre, STRIPES.blue], i.variant));
      const t = Math.min(0.006, d * 0.4);
      // Two halves meet in a soft fold.
      const ring = (z: number): Vec3[] => [[-w / 2, h, z], [i.g.rng.signed(w * 0.06), 0, z + d - t], [w / 2, h, z]];
      const back = ring(-d / 2);
      i.g.loft([back, back.map((p): Vec3 => [p[0], p[1], p[2] + t])], c);
    },
  },
  ropeCoil: {
    build(i) {
      const [w, h] = i.size;
      const r = w / 2;
      const rings: Vec3[][] = [];
      for (let k = 0; k <= 6; k++) rings.push(Geo.ring((k / 6) * h, r * (k % 2 ? 1 : 0.86), r * (k % 2 ? 1 : 0.86), 8, undefined, k * 0.2));
      i.g.loft(rings, (s) => mul(rope("#a98f63"), s % 2 ? 0.8 : 1), rope("#7d6742"), rope("#7d6742"));
    },
  },
  lantern: {
    build(i) {
      const { g, size } = i;
      const [w, h] = size;
      const r = w / 2;
      const c = iron("#514d49");
      const square = (y: number, k: number): Vec3[] => Geo.ring(y * h, r * k * 1.41421356, r * k * 1.41421356, 4, undefined, PI / 4);
      g.loft([square(0, 0.86), square(0.07, 0.86)], c);
      g.loft([square(0.06, 0.62), square(0.64, 0.62)], iron("#ffffff"));
      for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(x * r * 0.68, h * 0.05, z * r * 0.68, r * 0.17, h * 0.6, r * 0.17, c, 0.01);
      g.loft([square(0.63, 1), square(0.67, 1), square(0.86, 0.22)], c);
      g.box(0, h * 0.84, 0, r * 0.12, h * 0.16, r * 0.4, c, 0.01);
    },
  },
};

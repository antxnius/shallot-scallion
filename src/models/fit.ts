// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Fits a model to the size a kit asks for. Along the grain the texture goes on instead of being
// stretched, and the ends keep their shape: a longer post has the same tip, not a longer one.

import { toleranceOf } from "../core/builder.ts";
import type { Axis, PartDef, PartMesh, Vec3 } from "../core/types.ts";
import type { Model } from "./glb.ts";

/** How far a model may be scaled. Beyond this it would look wrong, and the plain mesh is used. */
const ACROSS = [0.3, 3.2] as const;
/** The same along the grain, if the texture can go on. */
const ALONG = [0.08, 5] as const;
/** Timber that fits this well is not rolled onto its other side. */
const GOOD = 1.8;

const AXES = ["x", "y", "z"] as const;

/** Where the axes of the kit come from: number of the axis in the model and direction. */
type Turn = readonly (readonly [from: number, sign: 1 | -1])[];

const STILL: Turn = [[0, 1], [1, 1], [2, 1]];
/** Brings an axis of the model onto another one. +Z stays in front where it can. */
const TURNS: Record<string, Turn> = {
  xy: [[1, -1], [0, 1], [2, 1]],
  yx: [[1, 1], [0, -1], [2, 1]],
  xz: [[2, -1], [1, 1], [0, 1]],
  zx: [[2, 1], [1, 1], [0, -1]],
  yz: [[0, 1], [2, -1], [1, 1]],
  zy: [[0, 1], [2, 1], [1, -1]],
};
/** A quarter turn around an axis: the upper side of a board comes to the front. */
const ROLLS: Record<Axis, Turn> = {
  x: [[0, 1], [2, -1], [1, 1]],
  y: [[2, 1], [1, 1], [0, -1]],
  z: [[1, -1], [0, 1], [2, 1]],
};

const both = (first: Turn, then: Turn): Turn => then.map(([from, sign]) => [first[from][0], (first[from][1] * sign) as 1 | -1]);

/** What is needed to know about a model before it can be scaled. */
type Facts = {
  /** Change of u per metre along the grain, for every vertex. */
  grain: Float32Array;
  /** The texture runs along the grain on most of the model. */
  continues: boolean;
};

const known = new WeakMap<Model, Facts>();

/** Looks at the texture of every connected piece of the surface. */
function factsOf(model: Model): Facts {
  let facts = known.get(model);
  if (facts) return facts;
  const { positions: p, uvs, indices } = model;
  const axis = AXES.indexOf(model.axis);
  const count = p.length / 3;
  const parent = Uint32Array.from({ length: count }, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < indices.length; i += 3) {
    parent[root(indices[i + 1])] = root(indices[i]);
    parent[root(indices[i + 2])] = root(indices[i]);
  }
  const sum = new Float64Array(count);
  const areas = new Float64Array(count);
  let [running, total] = [0, 0];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    const e = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]);
    const f = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]);
    const cross = (v: number[], w: number[]): number[] => [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]];
    const n = cross(e, f);
    const nn = n[0] * n[0] + n[1] * n[1] + n[2] * n[2];
    if (nn < 1e-20) continue;
    const area = Math.sqrt(nn);
    const [one, two] = [cross(f, n)[axis] / nn, cross(n, e)[axis] / nn];
    const change = (at: 0 | 1): number => (uvs[b * 2 + at] - uvs[a * 2 + at]) * one + (uvs[c * 2 + at] - uvs[a * 2 + at]) * two;
    const [u, v] = [change(0), change(1)];
    const piece = root(a);
    sum[piece] += u * area;
    areas[piece] += area;
    // End faces lie across the grain and say nothing about it.
    if (1 - (n[axis] * n[axis]) / nn < 0.1) continue;
    total += area;
    if (Math.abs(u) > 2 * Math.abs(v)) running += area;
  }
  const grain = new Float32Array(count);
  for (let i = 0; i < count; i++) grain[i] = areas[root(i)] ? sum[root(i)] / areas[root(i)] : 0;
  facts = { grain, continues: total > 0 && running / total > 0.6 };
  known.set(model, facts);
  return facts;
}

/** How badly the model fits: the largest factor by which an axis has to be scaled, up or down. */
function misfit(model: Model, turn: Turn, size: Vec3): number {
  return Math.max(...turn.map(([from], k) => Math.abs(Math.log(size[k] / model.size[from]))));
}

function turnFor(model: Model, axis: Axis, size: Vec3): Turn {
  const first = axis === model.axis ? STILL : TURNS[model.axis + axis];
  const rolled = both(first, ROLLS[axis]);
  // A door must not lie on its side, but a plank has no wrong side.
  const free = axis !== model.axis || model.group === "timber";
  if (!free || (axis === model.axis && misfit(model, first, size) <= Math.log(GOOD))) return first;
  return misfit(model, rolled, size) < misfit(model, first, size) - 1e-6 ? rolled : first;
}

/**
 * The mesh for a part definition, or null if the model would have to be scaled too far.
 * With `force` it is built anyway, for names that have no plain mesh.
 */
export function fitModel(model: Model, def: PartDef, force = false): PartMesh | null {
  const axis = def.axis ?? "x";
  const turn = turnFor(model, axis, def.size);
  const { grain, continues } = factsOf(model);
  const along = AXES.indexOf(model.axis);

  // Everything up to the last step happens in the axes of the model.
  const target: Vec3 = [0, 0, 0];
  turn.forEach(([from], k) => (target[from] = def.size[k]));
  const scale = target.map((v, k) => v / model.size[k]);
  if (!force && scale.some((s, k) => (k === along && continues ? s < ALONG[0] || s > ALONG[1] : s < ACROSS[0] || s > ACROSS[1]))) return null;

  const [before, after] = [model.size[along], target[along]];
  const others = [0, 1, 2].filter((k) => k !== along);
  const thick = Math.max(...others.map((k) => model.size[k]));
  const cross = Math.sqrt(scale[others[0]] * scale[others[1]]);
  /** Length of the ends that keep their shape. They only get thicker or thinner with the rest. */
  const end = continues ? Math.min(thick * 1.6, before * 0.35) : 0;
  const keep = end > 0 && end * cross * 2 < after * 0.9;
  const low = along === 1 ? 0 : -before / 2;
  const lowAfter = along === 1 ? 0 : -after / 2;
  const move = (v: number): number => {
    const t = v - low;
    if (!keep) return lowAfter + (t * after) / before;
    if (t <= end) return lowAfter + t * cross;
    if (t >= before - end) return lowAfter + after - (before - t) * cross;
    return lowAfter + end * cross + ((t - end) * (after - 2 * end * cross)) / (before - 2 * end);
  };

  const { positions: p, normals: n, uvs, indices } = model;
  const count = p.length / 3;
  const moved = new Float64Array(count);
  for (let i = 0; i < count; i++) moved[i] = move(p[i * 3 + along]);
  // The scale along the grain differs from place to place, and the normals depend on it.
  const [sums, weights] = [new Float64Array(count), new Float64Array(count)];
  if (keep) {
    for (let i = 0; i < indices.length; i += 3) {
      const three = [indices[i], indices[i + 1], indices[i + 2]];
      const was = three.map((v) => p[v * 3 + along]);
      const extent = Math.max(...was) - Math.min(...was);
      if (extent < 1e-6) continue;
      const is = three.map((v) => moved[v]);
      const s = (Math.max(...is) - Math.min(...is)) / extent;
      for (const v of three) {
        sums[v] += s * extent;
        weights[v] += extent;
      }
    }
  }

  const out: PartMesh = {
    positions: new Float32Array(count * 3),
    normals: new Float32Array(count * 3),
    uvs: new Float32Array(uvs),
    colors: model.colors.slice(),
    indices: indices.slice(),
    material: model.material,
    size: [def.size[0], def.size[1], def.size[2]],
    axis,
    tolerance: [...toleranceOf(def)[AXES.indexOf(axis)]] as [number, number],
  };
  const at = [0, 0, 0];
  const to = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      at[k] = k === along ? moved[i] : p[i * 3 + k] * scale[k];
      to[k] = n[i * 3 + k] / (k === along && weights[i] ? sums[i] / weights[i] : scale[k]);
    }
    at[1] -= target[1] / 2;
    const l = Math.sqrt(to[0] * to[0] + to[1] * to[1] + to[2] * to[2]) || 1;
    turn.forEach(([from, sign], k) => {
      out.positions[i * 3 + k] = at[from] * sign + (k === 1 ? def.size[1] / 2 : 0);
      out.normals[i * 3 + k] = (to[from] * sign) / l;
    });
    out.uvs[i * 2] += grain[i] * (moved[i] - p[i * 3 + along]);
  }
  if (def.collider !== undefined) out.collider = def.collider;
  return out;
}

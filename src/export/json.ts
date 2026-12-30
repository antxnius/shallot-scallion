// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Layouts as readable JSON, for engines without an adapter.

import type { Collider, Layout, Placement, Vec3, Warning } from "../core/types.ts";
import { asList, structureName } from "./geometry.ts";
import type { Structure } from "./geometry.ts";

export type JsonPart = {
  part: string;
  mesh: string;
  size: Vec3;
  count: number;
  /** 3 values per instance; rotations 4 as x, y, z, w. Tints are linear RGB. */
  positions: number[];
  rotations: number[];
  scales: number[];
  tints: number[];
};

export type JsonSurface = { material: string; transparent: boolean; positions: number[]; normals: number[]; uvs: number[]; colors: number[]; indices: number[] };

export type JsonStructure = {
  name: string;
  /** Enough to build the structure again. */
  placement: Placement;
  parts: JsonPart[];
  surfaces: JsonSurface[];
  colliders: Pick<Collider, "center" | "half" | "rotation" | "walkable">[];
  bounds: Layout["bounds"];
  stats: Layout["stats"];
  warnings: Warning[];
  hash: string;
};

export type JsonDocument = { format: "scallion-layout"; formatVersion: 1; units: "metres"; up: "y"; structures: JsonStructure[] };

/** Shortest decimal that still gives exactly the same 32 bit number. */
function short(v: number): number {
  for (let digits = 4; digits < 9; digits++) {
    const s = Number(v.toPrecision(digits));
    if (Math.fround(s) === v) return s;
  }
  return Number(v.toPrecision(9));
}

const list = (a: ArrayLike<number>): number[] => Array.from(a, short);

export function toJson(structures: Structure | readonly Structure[]): JsonDocument {
  return {
    format: "scallion-layout",
    formatVersion: 1,
    units: "metres",
    up: "y",
    structures: asList(structures).map((s) => {
      const l = s.layout;
      return {
        name: structureName(s),
        placement: { kit: l.kit, kitVersion: l.kitVersion, kitHash: l.kitHash, shape: l.shape, params: l.params, seed: l.seed },
        parts: l.parts.map((p) => ({
          part: p.part,
          mesh: p.mesh,
          size: p.size,
          count: p.count,
          positions: list(p.positions),
          rotations: list(p.rotations),
          scales: list(p.scales),
          tints: list(p.tints),
        })),
        surfaces: l.meshes.map((m) => ({
          material: m.material,
          transparent: m.transparent,
          positions: list(m.positions),
          normals: list(m.normals),
          uvs: list(m.uvs),
          colors: list(m.colors),
          indices: Array.from(m.indices),
        })),
        colliders: l.colliders.map(({ center, half, rotation, walkable }) => ({ center, half, rotation, walkable })),
        bounds: l.bounds,
        stats: l.stats,
        warnings: l.warnings,
        hash: l.hash,
      };
    }),
  };
}

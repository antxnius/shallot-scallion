// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Cuts surfaces along the squares of the map.

import type { LayoutMesh } from "../core/types.ts";

/** A triangle over more squares than this is not cut, and belongs to the square of its middle. */
const MANY = 4096;

type Piece = { positions: number[]; normals: number[]; uvs: number[]; colors: number[]; indices: number[]; known: Map<number, number> };

/**
 * The part of a surface in every square, by "x,z". No piece reaches into the square of another, so
 * pieces of different squares never cover each other and may be drawn in any order.
 */
export function cutIntoSquares(mesh: LayoutMesh, size: number): Map<string, LayoutMesh> {
  const { positions: p, normals, uvs, colors, indices } = mesh;
  const pieces = new Map<string, Piece>();
  const pieceAt = (x: number, z: number): Piece => {
    const key = `${x},${z}`;
    let piece = pieces.get(key);
    if (!piece) pieces.set(key, (piece = { positions: [], normals: [], uvs: [], colors: [], indices: [], known: new Map() }));
    return piece;
  };
  const whole = (piece: Piece, corners: readonly number[]): void => {
    for (const v of corners) {
      let at = piece.known.get(v);
      if (at === undefined) {
        piece.known.set(v, (at = piece.positions.length / 3));
        piece.positions.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
        piece.normals.push(normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]);
        piece.uvs.push(uvs[v * 2], uvs[v * 2 + 1]);
        piece.colors.push(colors[v * 4], colors[v * 4 + 1], colors[v * 4 + 2], colors[v * 4 + 3]);
      }
      piece.indices.push(at);
    }
  };
  for (let i = 0; i < indices.length; i += 3) {
    const corners = [indices[i], indices[i + 1], indices[i + 2]];
    const xs = corners.map((v) => p[v * 3]);
    const zs = corners.map((v) => p[v * 3 + 2]);
    const x0 = Math.floor(Math.min(...xs) / size);
    const z0 = Math.floor(Math.min(...zs) / size);
    // A corner on the far edge still belongs to this square.
    const x1 = Math.max(x0, Math.ceil(Math.max(...xs) / size) - 1);
    const z1 = Math.max(z0, Math.ceil(Math.max(...zs) / size) - 1);
    if (x0 === x1 && z0 === z1) {
      whole(pieceAt(x0, z0), corners);
      continue;
    }
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > MANY) {
      whole(pieceAt(Math.floor((xs[0] + xs[1] + xs[2]) / 3 / size), Math.floor((zs[0] + zs[1] + zs[2]) / 3 / size)), corners);
      continue;
    }
    // Position, normal, uv and colour of every corner in one list, so that all are cut alike.
    const full = corners.map((v) => [...p.subarray(v * 3, v * 3 + 3), ...normals.subarray(v * 3, v * 3 + 3), ...uvs.subarray(v * 2, v * 2 + 2), ...colors.subarray(v * 4, v * 4 + 4)]);
    for (let x = x0; x <= x1; x++) {
      const column = cut(cut(full, 0, x * size, 1), 0, (x + 1) * size, -1);
      for (let z = z0; z <= z1 && column.length; z++) {
        const shape = cut(cut(column, 2, z * size, 1), 2, (z + 1) * size, -1);
        if (shape.length < 3) continue;
        const piece = pieceAt(x, z);
        const first = piece.positions.length / 3;
        for (const c of shape) {
          const l = Math.sqrt(c[3] * c[3] + c[4] * c[4] + c[5] * c[5]) || 1;
          piece.positions.push(c[0], c[1], c[2]);
          piece.normals.push(c[3] / l, c[4] / l, c[5] / l);
          piece.uvs.push(c[6], c[7]);
          piece.colors.push(c[8], c[9], c[10], c[11]);
        }
        for (let k = 2; k < shape.length; k++) piece.indices.push(first, first + k - 1, first + k);
      }
    }
  }
  const out = new Map<string, LayoutMesh>();
  for (const [key, piece] of pieces) {
    // Mostly everything lies in one square, and nothing has to be copied.
    if (pieces.size === 1 && piece.indices.length === indices.length) out.set(key, mesh);
    else out.set(key, { ...mesh, positions: new Float32Array(piece.positions), normals: new Float32Array(piece.normals), uvs: new Float32Array(piece.uvs), colors: new Float32Array(piece.colors), indices: new Uint32Array(piece.indices) });
  }
  return out;
}

/** What is left of a convex shape above (`side` 1) or below (-1) a limit on one axis. */
function cut(shape: readonly number[][], axis: number, limit: number, side: 1 | -1): number[][] {
  const out: number[][] = [];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length];
    const da = (a[axis] - limit) * side;
    const db = (b[axis] - limit) * side;
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const t = da / (da - db);
      const c = a.map((v, k) => v + (b[k] - v) * t);
      c[axis] = limit;
      out.push(c);
    }
  });
  // Only an edge or a corner touches the limit.
  return out.some((c) => (c[axis] - limit) * side > 0) ? out : [];
}

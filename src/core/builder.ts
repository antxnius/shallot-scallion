// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { Hasher } from "./hash.ts";
import { MAX_REACH, maxWork } from "./limits.ts";
import type { Bounds, Collider, Kit, Layout, LayoutMesh, LayoutPart, Limits, PartDef, Range, Vec3, Warning, WarningCode } from "./types.ts";
import { qrot } from "./vec.ts";
import type { Quat } from "./vec.ts";

interface PartList {
  name: string;
  def: PartDef;
  positions: number[];
  rotations: number[];
  scales: number[];
  tints: number[];
  nodes: number[];
}

/** Growing mesh in world space. */
export class MeshData {
  positions: number[] = [];
  uvs: number[] = [];
  colors: number[] = [];
  indices: number[] = [];

  get count(): number {
    return this.positions.length / 3;
  }

  vertex(p: Vec3, u: number, v: number, color: Vec3, alpha = 1): number {
    this.positions.push(p[0], p[1], p[2]);
    this.uvs.push(u, v);
    this.colors.push(color[0], color[1], color[2], alpha);
    return this.positions.length / 3 - 1;
  }
}

/** Allowed scale for [length, height, width]. */
export function toleranceOf(def: PartDef): [Range, Range, Range] {
  const out: [Range, Range, Range] = [
    [1, 1],
    [1, 1],
    [1, 1],
  ];
  const main = def.axis === "y" ? 1 : def.axis === "z" ? 2 : 0;
  out[main] = [0.85, 1.15];
  const t = def.tolerance;
  if (Array.isArray(t)) out[main] = t;
  else if (t) {
    if (t.length) out[0] = t.length;
    if (t.height) out[1] = t.height;
    if (t.width) out[2] = t.width;
  }
  return out;
}

/** Collects the output of a generation run and enforces the limits. */
export class Builder {
  readonly limits: Limits;
  readonly nodeIds: readonly string[];
  steps = 0;
  private work = 0;
  private readonly maxWork: number;
  /** Set once a limit is reached; generation then winds down. */
  stopped = false;
  private readonly parts = new Map<string, PartList>();
  private readonly meshes: LayoutMesh[] = [];
  private readonly colliders: Collider[] = [];
  private readonly warnings = new Map<string, Warning>();
  private instances = 0;
  private vertices = 0;
  private readonly min: Vec3 = [Infinity, Infinity, Infinity];
  private readonly max: Vec3 = [-Infinity, -Infinity, -Infinity];

  constructor(kit: Kit, nodeIds: readonly string[], limits: Limits) {
    this.limits = limits;
    this.maxWork = maxWork(limits);
    this.nodeIds = nodeIds;
    for (const name of Object.keys(kit.parts)) {
      this.parts.set(name, { name, def: kit.parts[name], positions: [], rotations: [], scales: [], tints: [], nodes: [] });
    }
  }

  /** Equal warnings of one node are counted. `about` keeps those apart that concern different things. */
  warn(code: WarningCode, node: number, message: () => string, about = ""): void {
    const id = this.nodeIds[node] ?? "";
    const key = `${code} ${id} ${about}`;
    const old = this.warnings.get(key);
    if (old) old.count++;
    else this.warnings.set(key, { code, node: id, message: message(), count: 1 });
  }

  /** Count one unit of work. Returns false when generation has to stop. */
  step(node: number): boolean {
    if (this.stopped) return false;
    if (++this.steps <= this.limits.maxSteps) return true;
    this.warn("limit-steps", node, () => `stopped after ${this.limits.maxSteps} steps`);
    this.stopped = true;
    return false;
  }

  /** Count work inside a node, see maxWork(). Returns false when generation has to stop. */
  charge(node: number, units: number): boolean {
    if (this.stopped) return false;
    this.work += units;
    if (this.work <= this.maxWork) return true;
    this.warn("limit-steps", node, () => "stopped, the kit needs too much computing time for this shape");
    this.stopped = true;
    return false;
  }

  /** False, with a warning, for places and sizes no world can have. Also catches NaN. */
  private inReach(node: number, values: readonly number[]): boolean {
    for (const v of values) {
      if (v >= -MAX_REACH && v <= MAX_REACH) continue;
      this.warn("skipped-part", node, () => `too far away or too large (more than ${MAX_REACH} m)`);
      return false;
    }
    return true;
  }

  private grow(x: number, y: number, z: number, ex = 0, ey = 0, ez = 0): void {
    const { min, max } = this;
    if (x - ex < min[0]) min[0] = x - ex;
    if (y - ey < min[1]) min[1] = y - ey;
    if (z - ez < min[2]) min[2] = z - ez;
    if (x + ex > max[0]) max[0] = x + ex;
    if (y + ey > max[1]) max[1] = y + ey;
    if (z + ez > max[2]) max[2] = z + ez;
  }

  instance(name: string, p: Vec3, q: Quat, scale: Vec3, tint: Vec3, node: number): void {
    if (this.stopped) return;
    if (this.instances >= this.limits.maxInstances) {
      this.warn("limit-instances", node, () => `more than ${this.limits.maxInstances} parts`);
      this.stopped = true;
      return;
    }
    const list = this.parts.get(name);
    if (!list) return;
    const { def } = list;
    if (!this.inReach(node, [...p, ...q, def.size[0] * scale[0], def.size[1] * scale[1], def.size[2] * scale[2]])) return;
    this.instances++;
    list.positions.push(p[0], p[1], p[2]);
    list.rotations.push(q[0], q[1], q[2], q[3]);
    list.scales.push(scale[0], scale[1], scale[2]);
    const own = def.tint;
    if (own) list.tints.push(tint[0] * own[0], tint[1] * own[1], tint[2] * own[2]);
    else list.tints.push(tint[0], tint[1], tint[2]);
    list.nodes.push(node);

    const hx = (def.size[0] * scale[0]) / 2;
    const hy = (def.size[1] * scale[1]) / 2;
    const hz = (def.size[2] * scale[2]) / 2;
    const [x, y, z, w] = q;
    // Rotation matrix, used for the box around the turned part.
    const m00 = 1 - 2 * (y * y + z * z);
    const m01 = 2 * (x * y - z * w);
    const m02 = 2 * (x * z + y * w);
    const m10 = 2 * (x * y + z * w);
    const m11 = 1 - 2 * (x * x + z * z);
    const m12 = 2 * (y * z - x * w);
    const m20 = 2 * (x * z - y * w);
    const m21 = 2 * (y * z + x * w);
    const m22 = 1 - 2 * (x * x + y * y);
    const abs = Math.abs;
    this.grow(
      p[0] + m01 * hy,
      p[1] + m11 * hy,
      p[2] + m21 * hy,
      abs(m00) * hx + abs(m01) * hy + abs(m02) * hz,
      abs(m10) * hx + abs(m11) * hy + abs(m12) * hz,
      abs(m20) * hx + abs(m21) * hy + abs(m22) * hz,
    );

    const collider = def.collider;
    if (collider && collider !== "none") {
      const size = collider === "box" ? def.size : collider.size;
      const offset = collider === "box" ? undefined : collider.offset;
      this.box(
        p,
        q,
        [(offset?.[0] ?? 0) * scale[0], (offset?.[1] ?? 0) * scale[1], (offset?.[2] ?? 0) * scale[2]],
        [size[0] * scale[0], size[1] * scale[1], size[2] * scale[2]],
        def.walkable === true,
        node,
      );
    }
  }

  /** Collider with its bottom centre at `offset` in the frame (p, q). */
  box(p: Vec3, q: Quat, offset: Vec3, size: Vec3, walkable: boolean, node: number): void {
    if (this.colliders.length >= this.limits.maxColliders) {
      this.warn("limit-colliders", node, () => `more than ${this.limits.maxColliders} colliders, the rest is not solid`);
      return;
    }
    const c = qrot(q, offset[0], offset[1] + size[1] / 2, offset[2]);
    if (!this.inReach(node, [p[0] + c[0], p[1] + c[1], p[2] + c[2], ...size, ...q])) return;
    this.colliders.push({
      center: [p[0] + c[0], p[1] + c[1], p[2] + c[2]],
      half: [size[0] / 2, size[1] / 2, size[2] / 2],
      rotation: [q[0], q[1], q[2], q[3]],
      walkable,
      node,
    });
  }

  /** Vertices that may still be added. */
  get room(): number {
    return this.limits.maxVertices - this.vertices;
  }

  /** Add a finished mesh; computes normals if none are given. `seams` are pairs of vertices that share their normal. */
  mesh(data: MeshData, material: string, node: number, seams: [number, number][] = [], normals?: readonly number[]): void {
    if (data.indices.length === 0) return;
    if (data.count > this.room) {
      this.warn("limit-vertices", node, () => `more than ${this.limits.maxVertices} surface vertices`);
      return;
    }
    const { positions: p, indices } = data;
    if (!this.inReach(node, p)) return;
    const n = new Array<number>(p.length).fill(0);
    let area = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3;
      const b = indices[i + 1] * 3;
      const c = indices[i + 2] * 3;
      const ux = p[b] - p[a];
      const uy = p[b + 1] - p[a + 1];
      const uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a];
      const vy = p[c + 1] - p[a + 1];
      const vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy;
      const y = uz * vx - ux * vz;
      const z = ux * vy - uy * vx;
      area += Math.sqrt(x * x + y * y + z * z) / 2;
      for (const k of [a, b, c]) {
        n[k] += x;
        n[k + 1] += y;
        n[k + 2] += z;
      }
    }
    for (const [a, b] of seams) {
      for (let k = 0; k < 3; k++) n[a * 3 + k] = n[b * 3 + k] = n[a * 3 + k] + n[b * 3 + k];
    }
    if (normals) for (let i = 0; i < n.length; i++) n[i] = normals[i];
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]);
      if (l > 1e-12) {
        n[i] /= l;
        n[i + 1] /= l;
        n[i + 2] /= l;
      } else n[i + 1] = 1;
      this.grow(p[i], p[i + 1], p[i + 2]);
    }
    let transparent = false;
    for (let i = 3; i < data.colors.length; i += 4) if (data.colors[i] < 1) transparent = true;
    this.vertices += data.count;
    this.meshes.push({
      node,
      material,
      positions: new Float32Array(p),
      normals: new Float32Array(n),
      uvs: new Float32Array(data.uvs),
      colors: new Float32Array(data.colors),
      indices: new Uint32Array(indices),
      transparent,
      area,
    });
  }

  finish(head: Pick<Layout, "kit" | "kitVersion" | "kitHash" | "seed" | "shape" | "params">): Layout {
    const parts: LayoutPart[] = [];
    const hash = new Hasher().text(head.kitHash);
    for (const list of this.parts.values()) {
      if (list.nodes.length === 0) continue;
      const part: LayoutPart = {
        part: list.name,
        mesh: list.def.mesh,
        size: [list.def.size[0], list.def.size[1], list.def.size[2]],
        count: list.nodes.length,
        positions: new Float32Array(list.positions),
        rotations: new Float32Array(list.rotations),
        scales: new Float32Array(list.scales),
        tints: new Float32Array(list.tints),
        nodes: new Uint16Array(list.nodes),
      };
      parts.push(part);
      hash.text(part.part).floats(part.positions).floats(part.rotations).floats(part.scales).floats(part.tints).ints(part.nodes);
    }
    let triangles = 0;
    for (const m of this.meshes) {
      triangles += m.indices.length / 3;
      hash.int(m.node).text(m.material).floats(m.positions).floats(m.normals).floats(m.uvs).floats(m.colors).ints(m.indices);
    }
    for (const c of this.colliders) {
      hash.int(c.node).int(c.walkable ? 1 : 0).floats(new Float32Array([...c.center, ...c.half, ...c.rotation]));
    }
    const empty = this.min[0] > this.max[0];
    const bounds: Bounds | null = empty ? null : { min: this.min, max: this.max };
    return {
      ...head,
      parts,
      meshes: this.meshes,
      colliders: this.colliders,
      nodes: [...this.nodeIds],
      bounds,
      stats: {
        instances: this.instances,
        vertices: this.vertices,
        triangles,
        colliders: this.colliders.length,
        steps: Math.min(this.steps, this.limits.maxSteps),
      },
      warnings: [...this.warnings.values()],
      hash: hash.hex(),
    };
  }
}

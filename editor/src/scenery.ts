// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Draws all structures with few calls. Equal parts of all structures share one instanced mesh, and
// surfaces of the same material share one mesh. A structure that is being changed is drawn on its
// own ("live"), so that nothing shared has to be touched while it is dragged.

import * as THREE from "three";
import { writeMatrices } from "../../src/adapters/three.ts";
import { bottomToTop, surfaceHeight } from "../../src/export/index.ts";
import type { Kit, Layout, LayoutMesh, LayoutPart, Terrain } from "../../src/index.ts";
import { lookOf, material, partGeometry, partLook, surface, surfaceGeometry } from "./assets.ts";
import type { Look } from "./assets.ts";

/** With more triangles than this, a shared mesh is split into squares, so that what is out of sight costs nothing. */
const SPLIT = 24_000;
const SQUARE = 48;

const square = (x: number, z: number): string => `${Math.floor(x / SQUARE)} ${Math.floor(z / SQUARE)}`;

function sphereAround(boxes: Iterable<THREE.Box3>, out: THREE.Sphere): THREE.Sphere {
  const all = new THREE.Box3();
  for (const box of boxes) all.union(box);
  return all.getBoundingSphere(out);
}

function instances(geometry: THREE.BufferGeometry, look: THREE.Material, capacity: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, look, capacity);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.boundingSphere = new THREE.Sphere();
  return mesh;
}

/** Tell the graphics card which instances changed, from one to before the other. */
function changed(mesh: THREE.InstancedMesh, from: number, to: number): void {
  for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
    if (to > from) attribute.addUpdateRange(from * attribute.itemSize, (to - from) * attribute.itemSize);
    attribute.needsUpdate = true;
  }
}

type Chunk = { from: number; count: number; box: THREE.Box3 };
type Pieces = { count: number; matrices: Float32Array; tints: Float32Array };

/** One instanced mesh with the pieces of several structures, one after the other. */
class Batch {
  mesh: THREE.InstancedMesh;
  readonly chunks = new Map<string, Chunk>();
  private readonly parent: THREE.Object3D;

  constructor(parent: THREE.Object3D, geometry: THREE.BufferGeometry, look: THREE.Material, capacity: number) {
    this.parent = parent;
    this.mesh = instances(geometry, look, capacity);
    this.mesh.count = 0;
    parent.add(this.mesh);
  }

  add(id: string, pieces: Pieces, box: THREE.Box3): void {
    const from = this.mesh.count;
    const to = from + pieces.count;
    if (to > this.mesh.instanceMatrix.count) {
      const old = this.mesh;
      this.mesh = instances(old.geometry, old.material as THREE.Material, Math.ceil(to * 1.4) + 4);
      (this.mesh.instanceMatrix.array as Float32Array).set((old.instanceMatrix.array as Float32Array).subarray(0, from * 16));
      (this.mesh.instanceColor!.array as Float32Array).set((old.instanceColor!.array as Float32Array).subarray(0, from * 3));
      this.parent.remove(old);
      this.parent.add(this.mesh);
      old.dispose();
    }
    const { mesh } = this;
    (mesh.instanceMatrix.array as Float32Array).set(pieces.matrices, from * 16);
    (mesh.instanceColor!.array as Float32Array).set(pieces.tints, from * 3);
    mesh.count = to;
    changed(mesh, from, to);
    this.chunks.set(id, { from, count: pieces.count, box });
    this.measure();
  }

  remove(id: string): void {
    const gone = this.chunks.get(id);
    if (!gone) return;
    this.chunks.delete(id);
    const { mesh } = this;
    const end = gone.from + gone.count;
    (mesh.instanceMatrix.array as Float32Array).copyWithin(gone.from * 16, end * 16, mesh.count * 16);
    (mesh.instanceColor!.array as Float32Array).copyWithin(gone.from * 3, end * 3, mesh.count * 3);
    mesh.count -= gone.count;
    for (const chunk of this.chunks.values()) if (chunk.from > gone.from) chunk.from -= gone.count;
    changed(mesh, gone.from, mesh.count);
    this.measure();
  }

  /** The pieces of one structure. They are only valid until the batch changes. */
  take(id: string): Pieces {
    const { from, count } = this.chunks.get(id)!;
    return { count, matrices: (this.mesh.instanceMatrix.array as Float32Array).subarray(from * 16, (from + count) * 16), tints: (this.mesh.instanceColor!.array as Float32Array).subarray(from * 3, (from + count) * 3) };
  }

  private measure(): void {
    sphereAround([...this.chunks.values()].map((c) => c.box), this.mesh.boundingSphere!);
  }

  dispose(): void {
    this.parent.remove(this.mesh);
    this.mesh.dispose();
  }
}

/** All pieces of one part: a single batch, or one per square if there are many triangles. */
class Pool {
  readonly batches = new Map<string, Batch>();
  private readonly where = new Map<string, string>();
  private pieces = 0;
  private split = false;
  private readonly parent: THREE.Object3D;
  private readonly geometry: THREE.BufferGeometry;
  private readonly look: THREE.Material;

  constructor(parent: THREE.Object3D, geometry: THREE.BufferGeometry, look: THREE.Material) {
    this.parent = parent;
    this.geometry = geometry;
    this.look = look;
  }

  get empty(): boolean {
    return this.where.size === 0;
  }

  add(id: string, pieces: Pieces, box: THREE.Box3): void {
    this.pieces += pieces.count;
    this.put(id, pieces, box);
    this.arrange();
  }

  private put(id: string, pieces: Pieces, box: THREE.Box3): void {
    const key = this.split ? square((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2) : "";
    let batch = this.batches.get(key);
    if (!batch) this.batches.set(key, (batch = new Batch(this.parent, this.geometry, this.look, pieces.count)));
    batch.add(id, pieces, box);
    this.where.set(id, key);
  }

  remove(id: string): void {
    const key = this.where.get(id);
    const batch = key === undefined ? undefined : this.batches.get(key);
    if (!batch) return;
    this.pieces -= batch.chunks.get(id)!.count;
    this.where.delete(id);
    batch.remove(id);
    if (!batch.chunks.size) {
      batch.dispose();
      this.batches.delete(key!);
    }
    this.arrange();
  }

  /** Split or join when it pays. There is a gap between both, so that it does not go back and forth. */
  private arrange(): void {
    const triangles = (this.pieces * this.geometry.getIndex()!.count) / 3;
    const split = triangles > (this.split ? SPLIT / 2 : SPLIT);
    if (split === this.split) return;
    this.split = split;
    const old = [...this.batches.values()];
    this.batches.clear();
    for (const batch of old) for (const [id, chunk] of batch.chunks) this.put(id, batch.take(id), chunk.box);
    for (const batch of old) batch.dispose();
  }
}

type Flat = { uid: number; id: string; order: number; index: number; height: number; mesh: LayoutMesh; look: Look; clear: boolean; box: THREE.Box3; live: boolean };

function boxOf(m: LayoutMesh): THREE.Box3 {
  return new THREE.Box3().setFromArray(m.positions);
}

/** One geometry out of several surfaces, in their order. That is also the order in which they are drawn. */
function joined(list: Flat[]): THREE.BufferGeometry {
  if (list.length === 1) return surfaceGeometry(list[0].mesh);
  const count = list.reduce((n, f) => n + f.mesh.positions.length / 3, 0);
  const all = { positions: new Float32Array(count * 3), normals: new Float32Array(count * 3), uvs: new Float32Array(count * 2), colors: new Float32Array(count * 4), indices: new Uint32Array(list.reduce((n, f) => n + f.mesh.indices.length, 0)) };
  let [vertex, index] = [0, 0];
  for (const { mesh: m } of list) {
    all.positions.set(m.positions, vertex * 3);
    all.normals.set(m.normals, vertex * 3);
    all.uvs.set(m.uvs, vertex * 2);
    all.colors.set(m.colors, vertex * 4);
    for (const i of m.indices) all.indices[index++] = i + vertex;
    vertex += m.positions.length / 3;
  }
  return surfaceGeometry(all);
}

/**
 * Sort surfaces into groups that can be drawn in one call each. Surfaces lie flat on each other, and
 * the upper one has to be drawn later. So each group belongs to a layer, and a surface that covers
 * one of another group lies in a higher layer. The list has to be sorted from bottom to top.
 */
export function layersOf(list: { group: string; box: THREE.Box3 }[]): number[] {
  const CELL = 16;
  // A surface over more cells than this is compared with all others instead of being put into cells.
  const MANY = 1024;
  const wide: number[] = [];
  const cells = new Map<string, number[]>();
  const layers: number[] = [];
  list.forEach(({ group, box: { min, max } }, i) => {
    let layer = 0;
    const seen = new Set<number>();
    const look = (k: number): void => {
      if (seen.has(k)) return;
      seen.add(k);
      const b = list[k].box;
      if (b.min.x > max.x || b.max.x < min.x || b.min.z > max.z || b.max.z < min.z) return;
      layer = Math.max(layer, layers[k] + (list[k].group === group ? 0 : 1));
    };
    const [x0, x1, z0, z1] = [min.x, max.x, min.z, max.z].map((v) => Math.floor(v / CELL));
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > MANY) {
      for (let k = 0; k < i; k++) look(k);
      wide.push(i);
      layers.push(layer);
      return;
    }
    wide.forEach(look);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const key = `${x} ${z}`;
        const others = cells.get(key);
        if (!others) {
          cells.set(key, [i]);
          continue;
        }
        others.forEach(look);
        others.push(i);
      }
    }
    layers.push(layer);
  });
  return layers;
}

/** The surfaces of all structures. */
class Surfaces {
  readonly groups = new Map<string, { members: string; mesh: THREE.Mesh }>();
  private readonly flats = new Map<string, Flat[]>();
  private stale = false;
  private uid = 0;
  private readonly parent: THREE.Object3D;

  constructor(parent: THREE.Object3D) {
    this.parent = parent;
  }

  set(id: string, meshes: readonly LayoutMesh[], order: number, live: boolean, terrain: Terrain | null): void {
    this.remove(id);
    if (!meshes.length) return;
    const flats = meshes.map((mesh, index): Flat => {
      const look = lookOf(mesh);
      return { uid: ++this.uid, id, order, index, height: surfaceHeight(mesh, terrain), mesh, look, clear: material(mesh.material, look).transparent, box: boxOf(mesh), live };
    });
    this.flats.set(id, flats);
    this.stale = true;
  }

  remove(id: string): void {
    if (this.flats.delete(id)) this.stale = true;
  }

  change(id: string, to: Partial<Pick<Flat, "order" | "live">>): void {
    for (const flat of this.flats.get(id) ?? []) {
      Object.assign(flat, to);
      this.stale = true;
    }
  }

  /** Bring the groups up to date. Only groups with other members than before are made again. */
  flush(): void {
    if (!this.stale) return;
    this.stale = false;
    const all = bottomToTop([...this.flats.values()].flat().sort((a, b) => a.order - b.order || a.index - b.index));
    const triangles = new Map<string, number>();
    const kind = (f: Flat): string => `${f.look} ${f.mesh.material}`;
    for (const f of all) if (!f.live) triangles.set(kind(f), (triangles.get(kind(f)) ?? 0) + f.mesh.indices.length / 3);
    const wanted = new Map<string, { list: Flat[]; layer: number }>();
    // See-through surfaces of every kind lie on each other, so they share their layers.
    for (const sort of ["surface", "ground", "clear"] as const) {
      const list = all.filter((f) => (f.clear ? "clear" : f.look) === sort);
      const groups = list.map((f) => (f.live ? `${kind(f)} live ${f.id} ${f.index}` : `${kind(f)} ${triangles.get(kind(f))! > SPLIT ? square((f.box.min.x + f.box.max.x) / 2, (f.box.min.z + f.box.max.z) / 2) : ""}`));
      // Upright surfaces are not laid on each other, so their order does not matter.
      const layers = sort === "surface" ? list.map(() => 0) : layersOf(list.map((f, i) => ({ group: groups[i], box: f.box })));
      list.forEach((f, i) => {
        const key = `${groups[i]} | ${layers[i]}`;
        const group = wanted.get(key);
        if (group) group.list.push(f);
        else wanted.set(key, { list: [f], layer: layers[i] });
      });
    }
    for (const [key, group] of this.groups) {
      const next = wanted.get(key);
      if (next && next.list.map((f) => f.uid).join() === group.members) continue;
      this.parent.remove(group.mesh);
      group.mesh.geometry.dispose();
      this.groups.delete(key);
    }
    for (const [key, { list, layer }] of wanted) {
      if (this.groups.has(key)) continue;
      const mesh = surface(joined(list), list[0].mesh);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 1 + layer;
      mesh.geometry.boundingSphere = sphereAround(list.map((f) => f.box), new THREE.Sphere());
      this.parent.add(mesh);
      this.groups.set(key, { members: list.map((f) => f.uid).join(), mesh });
    }
  }
}

/** The parts of a structure that is being changed. Its buffers are used again while it is dragged. */
class LiveParts {
  readonly meshes = new Map<string, THREE.InstancedMesh>();
  private readonly parent: THREE.Object3D;

  constructor(parent: THREE.Object3D) {
    this.parent = parent;
  }

  update(layout: Layout, kit: Kit, box: THREE.Box3): void {
    const names = new Set(layout.parts.map((p) => p.part));
    for (const name of [...this.meshes.keys()]) if (!names.has(name)) this.drop(name);
    for (const part of layout.parts) {
      const geometry = partGeometry(kit.parts[part.part]);
      let mesh = this.meshes.get(part.part);
      if (mesh && (mesh.geometry !== geometry || mesh.instanceMatrix.count < part.count)) {
        this.drop(part.part);
        mesh = undefined;
      }
      if (!mesh) {
        mesh = instances(geometry, material(partLook(kit.parts[part.part]), "part"), Math.ceil(part.count * 1.4) + 4);
        this.meshes.set(part.part, mesh);
        this.parent.add(mesh);
      }
      writeMatrices(part, mesh.instanceMatrix.array as Float32Array);
      (mesh.instanceColor!.array as Float32Array).set(part.tints);
      mesh.count = part.count;
      changed(mesh, 0, part.count);
      box.getBoundingSphere(mesh.boundingSphere!);
    }
  }

  private drop(name: string): void {
    const mesh = this.meshes.get(name)!;
    this.parent.remove(mesh);
    mesh.dispose();
    this.meshes.delete(name);
  }

  dispose(): void {
    for (const name of [...this.meshes.keys()]) this.drop(name);
  }
}

type Shown = { layout: Layout; kit: Kit; box: THREE.Box3; order: number; live: LiveParts | null; pools: string[] };

/** Everything visible of the project. */
export class Scenery {
  readonly object = new THREE.Group();
  /** The ground the layouts were generated on. Set it before set(). */
  terrain: Terrain | null = null;
  private readonly shown = new Map<string, Shown>();
  private readonly pools = new Map<string, Pool>();
  private readonly surfaces = new Surfaces(this.object);

  has(id: string): boolean {
    return this.shown.has(id);
  }

  /** Show a structure, or its new state. */
  set(id: string, layout: Layout, kit: Kit, order: number, live: boolean): void {
    const old = this.shown.get(id);
    const keep = live ? (old?.live ?? null) : null;
    if (old) this.release(old, id, keep);
    const box = new THREE.Box3();
    // Some meshes reach a little over the size of their part.
    if (layout.bounds) box.set(new THREE.Vector3(...layout.bounds.min), new THREE.Vector3(...layout.bounds.max)).expandByScalar(0.6);
    const now: Shown = { layout, kit, box, order, live: live ? (keep ?? new LiveParts(this.object)) : null, pools: [] };
    this.shown.set(id, now);
    if (now.live) now.live.update(layout, kit, box);
    else this.share(id, now);
    this.surfaces.set(id, layout.meshes, order, live, this.terrain);
  }

  private share(id: string, s: Shown): void {
    // Two parts of one kit may look the same, so the name belongs to the entry.
    for (const part of s.layout.parts) s.pools.push(this.pool(s.kit, part, `${id} ${part.part}`, s.box));
  }

  private pool(kit: Kit, part: LayoutPart, entry: string, box: THREE.Box3): string {
    const def = kit.parts[part.part];
    const geometry = partGeometry(def);
    const look = partLook(def);
    const key = `${geometry.id} ${look}`;
    let pool = this.pools.get(key);
    if (!pool) this.pools.set(key, (pool = new Pool(this.object, geometry, material(look, "part"))));
    const matrices = new Float32Array(part.count * 16);
    writeMatrices(part, matrices);
    pool.add(entry, { count: part.count, matrices, tints: part.tints }, box);
    return key;
  }

  /** Let go of the pieces. The buffers in `keep` are used again. */
  private release(s: Shown, id: string, keep: LiveParts | null): void {
    if (s.live !== keep) s.live?.dispose();
    s.pools.forEach((key, i) => {
      const pool = this.pools.get(key)!;
      pool.remove(`${id} ${s.layout.parts[i].part}`);
      if (pool.empty) this.pools.delete(key);
    });
    s.pools = [];
  }

  remove(id: string): void {
    const s = this.shown.get(id);
    if (!s) return;
    this.release(s, id, null);
    this.surfaces.remove(id);
    this.shown.delete(id);
  }

  /** The place in the project: of surfaces at the same height, the one of the later structure lies on top. */
  place(id: string, order: number): void {
    const s = this.shown.get(id);
    if (!s || s.order === order) return;
    s.order = order;
    this.surfaces.change(id, { order });
  }

  /** A structure is no longer being changed: share its parts with the others. The picture stays the same. */
  settle(id: string): void {
    const s = this.shown.get(id);
    if (!s?.live) return;
    s.live.dispose();
    s.live = null;
    this.share(id, s);
    this.surfaces.change(id, { live: false });
  }

  /** To be called before every picture. */
  flush(): void {
    this.surfaces.flush();
  }

  /** How many calls the graphics card gets if everything is in sight, without shadows. */
  get draws(): number {
    this.flush();
    let n = this.surfaces.groups.size;
    for (const pool of this.pools.values()) n += pool.batches.size;
    for (const s of this.shown.values()) n += s.live?.meshes.size ?? 0;
    return n;
  }
}

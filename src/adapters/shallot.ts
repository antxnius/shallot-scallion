// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Puts layouts into a Shallot world. Written against @dylanebert/shallot 0.11.3.
//
// The engine is passed in instead of imported: this file then works without Shallot installed (tests,
// servers), and there can never be two copies of the engine in one game.

import type { CollectionChanges } from "../core/collection.ts";
import type { Collider, Kit, Layout, LayoutMesh, LayoutPart, PartLibrary, PartMesh, Terrain, Vec3 } from "../core/types.ts";
import { prepareKit } from "../core/validate.ts";
import type { PreparedKit } from "../core/validate.ts";
import { Batch, BatchSet, isPng, lookOf, PartCache } from "../export/geometry.ts";
import type { Geometry, MaterialLook, MaterialLooks, Texture } from "../export/geometry.ts";
import { bottomToTop, boxAround, runsOf, surfaceHeight } from "../export/order.ts";
import { cutIntoSquares } from "./squares.ts";

type Any = any;

/** The part of a Shallot World that is used. */
export type ShallotWorld = {
  create(): number;
  destroy(eid: number): void;
  add(eid: number, component: Any, values?: Any): void;
  remove(eid: number, component: Any): void;
  resource(declaration: Any): Any;
  storage(component: Any): Any;
};

/** What is needed from the engine: `import * as shallot from "@dylanebert/shallot"`. */
export type ShallotModule = {
  Transform: Any;
  MeshInstance: Any;
  MeshMaterial: Any;
  BaseColor: Any;
  Meshes: Any;
  Materials: Any;
  StandardMaterial: (values: Any) => Any;
  registerImage: (world: Any, source: Any, settings: Any) => number;
  resetInterpolation: (world: Any, eid: number) => void;
  Body: Any;
  BodyType: { Static: number };
  Shape: Any;
  ShapeKind: { Compound: number };
  Hulls: Any;
  Compounds: Any;
  /** From "@dylanebert/shallot/mesh". Optional; lets every map square free its own graphics memory. */
  flushMeshes?: (world: Any) => void;
};

/**
 * "instances": one entity per part. Quick to change; for the structure being drawn, and small ones.
 * "merged": all parts in one mesh per map square and material. Far fewer entities and draw calls;
 * for everything that stands still.
 * See-through surfaces are always merged: only together can they be drawn from bottom to top.
 */
export type ShallotMode = "instances" | "merged";

export type ShallotOptions = {
  library: PartLibrary | PartCache;
  looks?: MaterialLooks;
  /** Own material handles from `world.resource(Materials).add(...)`. The base colour is multiplied by the tint only in merged mode. */
  material?: (name: string, transparent: boolean) => object | undefined;
  /** Default "merged". Can be set for every structure. */
  mode?: ShallotMode;
  /** Edge of the map squares for merged structures in metres. Default 32. */
  chunkSize?: number;
  /** The ground the layouts were generated on. Needed on hills, to tell which see-through surface lies on top. */
  terrain?: Terrain;
  /** Create static bodies from the colliders of the kits. Needs a physics plugin. Default false. */
  colliders?: boolean;
  /** Entities kept for reuse after parts were removed. Default 2048. */
  poolSize?: number;
};

export type ShallotOwner = { id: string; part?: string; index?: number };

type Surface = { eid: number; handle: number };
type PartGroup = { eids: number[]; mesh: PartMesh; part: LayoutPart };
type SoftPiece = { mesh: LayoutMesh; height: number };
type CellContent = { parts: Map<number, number[]>; surfaces: Map<number, number[]>; soft: SoftPiece[] };
type Entry = {
  /** Later structures have higher numbers. */
  order: number;
  layout: Layout;
  kit: PreparedKit;
  mode: ShallotMode;
  groups: Map<string, PartGroup>;
  surfaces: Surface[];
  cells: Map<string, CellContent>;
  meshes: PartMesh[];
  body: { eid: number; compound: number; hulls: string[] } | null;
};
type Chunk = { x: number; z: number; members: Set<string>; surfaces: Surface[]; soft: Surface[] };
type Sphere = readonly [number, number, number, number];
type MaterialEntry = { handle: Any; own: boolean; color: readonly [number, number, number]; opacity: number };

/**
 * Shallot cannot give images back before the world ends, and a new registration always takes new
 * memory. So every texture is registered once per world, however many ShallotStructures there are.
 */
const worldImages = new WeakMap<object, Map<Texture, Map<boolean, number>>>();

export class ShallotStructures {
  private readonly engine: ShallotModule;
  private readonly world: ShallotWorld;
  private readonly cache: PartCache;
  private readonly options: ShallotOptions;
  private readonly chunkSize: number;
  private readonly entries = new Map<string, Entry>();
  private readonly chunks = new Map<string, Chunk>();
  /** Squares to build again: all of it, or only the see-through surfaces. */
  private readonly dirty = new Map<string, "all" | "soft">();
  private made = 0;
  private readonly pool: number[] = [];
  private readonly partHandles = new Map<PartMesh, number>();
  private readonly materials = new Map<string, MaterialEntry>();
  private readonly hulls = new Map<string, { handle: number; users: number }>();
  private readonly owners = new Map<number, ShallotOwner>();

  constructor(world: ShallotWorld, engine: ShallotModule, options: ShallotOptions) {
    this.world = world;
    this.engine = engine;
    this.options = options;
    this.cache = options.library instanceof PartCache ? options.library : new PartCache(options.library);
    this.chunkSize = options.chunkSize ?? 32;
    if (!(this.chunkSize > 0)) throw new RangeError("chunkSize must be above 0");
  }

  /**
   * Adds a structure or replaces the one with this id. Call flush() afterwards, once for all changes.
   * Call it from a plugin's `initialize` or from a system outside the draw group.
   */
  set(id: string, layout: Layout, kit: Kit | PreparedKit, options: { mode?: ShallotMode } = {}): void {
    const ready = prepareKit(kit);
    // May throw if a part is missing; nothing has been changed yet then.
    const meshes = layout.parts.map((p) => this.cache.get(ready, p.part));
    const mode = options.mode ?? this.options.mode ?? "merged";
    let entry = this.entries.get(id);
    if (entry?.layout === layout && entry.mode === mode) return;
    if (entry && entry.mode !== mode) {
      this.clearVisuals(id, entry);
      entry.mode = mode;
    }
    const collidersChanged = !entry || !sameColliders(entry.layout.colliders, layout.colliders);
    if (!entry) {
      entry = { order: this.made++, layout, kit: ready, mode, groups: new Map(), surfaces: [], cells: new Map(), meshes, body: null };
      this.entries.set(id, entry);
    }
    entry.layout = layout;
    entry.kit = ready;
    entry.meshes = meshes;
    if (mode === "instances") this.syncInstances(id, entry);
    this.syncCells(id, entry);
    if (this.options.colliders && collidersChanged) this.syncBody(id, entry);
  }

  remove(id: string): boolean {
    const entry = this.entries.get(id);
    if (!entry) return false;
    this.clearVisuals(id, entry);
    this.clearBody(entry);
    this.entries.delete(id);
    return true;
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  /** Takes over what Collection.update() reports, then calls flush(). */
  apply(changes: CollectionChanges, kit: (id: string) => Kit | PreparedKit | undefined, options: { mode?: ShallotMode } = {}): void {
    for (const { id } of changes.removed) this.remove(id);
    for (const { id, layout } of [...changes.added, ...changes.changed]) {
      const found = kit(layout.kit);
      if (!found) throw new Error(`no kit "${layout.kit}" for structure "${id}"`);
      this.set(id, layout, found, { mode: options.mode ?? this.entries.get(id)?.mode });
    }
    this.flush();
  }

  /**
   * Builds the merged meshes that are out of date. With `maxChunks` only that many, to spread the
   * work over several frames; returns how many are left.
   */
  flush(maxChunks = Infinity): number {
    let done = 0;
    if (this.dirty.size) this.engine.flushMeshes?.(this.world);
    for (const [key, what] of this.dirty) {
      if (done >= maxChunks) break;
      this.dirty.delete(key);
      this.rebuildChunk(key, what === "all");
      // Meshes packed together share buffers; packed on their own they can also be freed on their own.
      this.engine.flushMeshes?.(this.world);
      done++;
    }
    return this.dirty.size;
  }

  /** Which structure an entity belongs to, e.g. after a physics ray hit. Merged meshes and see-through surfaces give undefined. */
  owner(eid: number): ShallotOwner | undefined {
    return this.owners.get(eid);
  }

  stats(): { structures: number; entities: number; pooled: number; chunks: number; bodies: number; waiting: number } {
    let entities = 0;
    let bodies = 0;
    for (const e of this.entries.values()) {
      for (const g of e.groups.values()) entities += g.eids.length;
      entities += e.surfaces.length;
      if (e.body) bodies++;
    }
    for (const c of this.chunks.values()) entities += c.surfaces.length + c.soft.length;
    return { structures: this.entries.size, entities, pooled: this.pool.length, chunks: this.chunks.size, bodies, waiting: this.dirty.size };
  }

  /**
   * Removes everything this object has put into the world, except the textures: they stay registered
   * until the world ends and are used again by the next ShallotStructures in the same world.
   */
  dispose(): void {
    for (const id of [...this.entries.keys()]) this.remove(id);
    this.flush();
    for (const eid of this.pool.splice(0)) this.world.destroy(eid);
    for (const handle of this.partHandles.values()) this.freeMesh(handle);
    this.partHandles.clear();
    const materials = this.world.resource(this.engine.Materials);
    for (const m of this.materials.values()) if (m.own) materials.remove(m.handle);
    this.materials.clear();
  }

  // -- Materials and meshes ---------------------------------------------------------------------

  private material(name: string, transparent: boolean): MaterialEntry {
    const key = `${name}|${transparent}`;
    let entry = this.materials.get(key);
    if (entry) return entry;
    const custom = this.options.material?.(name, transparent);
    if (custom) entry = { handle: custom, own: false, color: [1, 1, 1], opacity: 1 };
    else {
      const look: MaterialLook = lookOf(this.options.looks, name);
      const color = look.texture ? ([1, 1, 1] as const) : (look.color ?? ([1, 1, 1] as const));
      const opacity = look.opacity ?? 1;
      const values = this.engine.StandardMaterial({
        baseColor: [...color, opacity],
        perceptualRoughness: look.roughness ?? 0.9,
        metallic: look.metallic ?? 0,
        doubleSided: look.doubleSided ?? false,
        ...(look.texture ? { baseColorTexture: this.image(look.texture, look.smooth ?? false) } : {}),
      });
      const handle = this.world.resource(this.engine.Materials).add(values, {
        ...(transparent || opacity < 1 ? { alphaMode: { kind: "blend" } } : look.alphaCutoff !== undefined ? { alphaMode: { kind: "mask", cutoff: look.alphaCutoff } } : {}),
        ...(look.doubleSided ? { cullMode: "none" } : {}),
      });
      entry = { handle, own: true, color, opacity };
    }
    this.materials.set(key, entry);
    return entry;
  }

  private image(texture: Texture, smooth: boolean): number {
    let images = worldImages.get(this.world);
    if (!images) worldImages.set(this.world, (images = new Map()));
    let kinds = images.get(texture);
    if (!kinds) images.set(texture, (kinds = new Map()));
    let id = kinds.get(smooth);
    if (id === undefined) {
      const filter = smooth ? 1 : 0;
      let source: Any;
      // The engine decodes .png files itself, in the background, and makes the smaller levels of both.
      if (isPng(texture)) source = new Blob([texture.png as BlobPart], { type: "image/png" });
      else {
        const { width, height, data } = texture;
        const levels = [new Uint8Array(data)];
        source = () => ({ format: "rgba8unorm", width, height, levels });
      }
      id = this.engine.registerImage(this.world, source, {
        sampler: { addressModeU: 1, addressModeV: 1, magFilter: filter, minFilter: filter, mipmapFilter: 1 },
      });
      kinds.set(smooth, id);
    }
    return id;
  }

  private addMesh(name: string, g: Pick<Geometry, "positions" | "normals" | "uvs" | "colors" | "indices">): number {
    const n = g.positions.length / 3;
    const vertices = new Float32Array(n * 8);
    const width = g.colors.length / n; // parts have RGB, everything else RGBA
    const color = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      vertices[i * 8] = g.positions[i * 3];
      vertices[i * 8 + 1] = g.positions[i * 3 + 1];
      vertices[i * 8 + 2] = g.positions[i * 3 + 2];
      vertices[i * 8 + 3] = g.uvs[i * 2];
      vertices[i * 8 + 4] = g.normals[i * 3];
      vertices[i * 8 + 5] = g.normals[i * 3 + 1];
      vertices[i * 8 + 6] = g.normals[i * 3 + 2];
      vertices[i * 8 + 7] = g.uvs[i * 2 + 1];
      for (let k = 0; k < 4; k++) color[i * 4 + k] = k < width ? Math.max(0, Math.min(1, g.colors[i * width + k])) : 1;
    }
    return this.world.resource(this.engine.Meshes).add({ name, vertices, indices: g.indices, color });
  }

  /**
   * Shallot keeps the GPU memory of removed meshes until the world ends. Meshes added in the same
   * frame share their buffers, so these can be freed as soon as no other mesh uses them.
   */
  private freeMesh(handle: number): void {
    const meshes = this.world.resource(this.engine.Meshes);
    const mesh = meshes.remove(handle);
    if (!mesh || mesh.pending) return;
    for (const other of meshes.values()) if (other.vertices === mesh.vertices) return;
    for (const buffer of [mesh.vertices, mesh.position, mesh.quant, mesh.indices]) buffer?.destroy();
  }

  private partHandle(mesh: PartMesh): number {
    let handle = this.partHandles.get(mesh);
    if (handle === undefined) this.partHandles.set(mesh, (handle = this.addMesh("scallion part", mesh)));
    return handle;
  }

  private seeThrough(mesh: LayoutMesh): boolean {
    return mesh.transparent || this.material(mesh.material, mesh.transparent).opacity < 1;
  }

  private addSurface(g: Geometry | LayoutMesh, position: Vec3, eid = this.world.create(), cullBounds?: Sphere): Surface {
    const handle = this.addMesh(`scallion ${g.material}`, g);
    this.world.add(eid, this.engine.Transform, { translation: position });
    this.world.add(eid, this.engine.MeshInstance, cullBounds ? { mesh: handle, cullBounds } : { mesh: handle });
    this.world.add(eid, this.engine.MeshMaterial, this.material(g.material, g.transparent).handle);
    return { eid, handle };
  }

  private dropSurfaces(list: Surface[]): void {
    for (const { eid, handle } of list.splice(0)) {
      this.owners.delete(eid);
      this.world.destroy(eid);
      this.freeMesh(handle);
    }
  }

  // -- One entity per part ----------------------------------------------------------------------

  private syncInstances(id: string, entry: Entry): void {
    const { layout } = entry;
    const wanted = new Set(layout.parts.map((p) => p.part));
    for (const [name, group] of entry.groups) {
      if (wanted.has(name)) continue;
      for (const eid of group.eids) this.park(eid);
      entry.groups.delete(name);
    }
    layout.parts.forEach((part, i) => {
      let group = entry.groups.get(part.part);
      if (group && group.mesh !== entry.meshes[i]) {
        for (const eid of group.eids) this.park(eid);
        group = undefined;
      }
      this.syncGroup(id, entry, part, entry.meshes[i], group);
    });
    this.dropSurfaces(entry.surfaces);
    for (const mesh of layout.meshes) {
      if (!mesh.indices.length || this.seeThrough(mesh)) continue;
      const surface = this.addSurface(mesh, [0, 0, 0]);
      this.owners.set(surface.eid, { id });
      entry.surfaces.push(surface);
    }
  }

  private syncGroup(id: string, entry: Entry, part: LayoutPart, mesh: PartMesh, group: PartGroup | undefined): void {
    const { engine, world } = this;
    const old = group?.part;
    const eids = group?.eids ?? [];
    while (eids.length > part.count) this.park(eids.pop()!);
    const kept = eids.length;
    const material = this.material(mesh.material, false);
    const handle = this.partHandle(mesh);
    const c = material.color;
    for (let i = kept; i < part.count; i++) {
      const spare = this.pool.pop();
      const eid = spare ?? world.create();
      if (spare === undefined) world.add(eid, engine.Transform);
      world.add(eid, engine.MeshMaterial, material.handle);
      world.add(eid, engine.BaseColor);
      world.add(eid, engine.MeshInstance, { mesh: handle });
      this.owners.set(eid, { id, part: part.part, index: i });
      eids.push(eid);
    }
    const t = world.storage(engine.Transform);
    const color = world.storage(engine.BaseColor).color;
    const { positions: p, rotations: r, scales: s, tints } = part;
    for (let i = 0; i < part.count; i++) {
      const eid = eids[i];
      const fresh = i >= kept || !old;
      if (fresh || differs(old.positions, p, i, 3) || differs(old.rotations, r, i, 4) || differs(old.scales, s, i, 3)) {
        t.translation.set(eid, p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
        t.rotation.set(eid, r[i * 4], r[i * 4 + 1], r[i * 4 + 2], r[i * 4 + 3]);
        t.scale.set(eid, s[i * 3], s[i * 3 + 1], s[i * 3 + 2]);
        engine.resetInterpolation(world, eid); // jump there, do not glide
      }
      if (fresh || differs(old.tints, tints, i, 3)) color.set(eid, c[0] * tints[i * 3], c[1] * tints[i * 3 + 1], c[2] * tints[i * 3 + 2], material.opacity);
    }
    entry.groups.set(part.part, { eids, mesh, part });
  }

  /** Keeps an entity for later. Without a mesh it is neither drawn nor culled. */
  private park(eid: number): void {
    this.owners.delete(eid);
    if (this.pool.length >= (this.options.poolSize ?? 2048)) {
      this.world.destroy(eid);
      return;
    }
    this.world.remove(eid, this.engine.MeshInstance);
    this.pool.push(eid);
  }

  // -- Merged squares ---------------------------------------------------------------------------

  private mark(key: string, what: "all" | "soft"): void {
    if (what === "all" || !this.dirty.has(key)) this.dirty.set(key, what);
  }

  private syncCells(id: string, entry: Entry): void {
    const { layout } = entry;
    const what = entry.mode === "merged" ? "all" : "soft";
    const size = this.chunkSize;
    const cells = new Map<string, CellContent>();
    const cellAt = (key: string): CellContent => {
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = { parts: new Map(), surfaces: new Map(), soft: [] }));
      return cell;
    };
    const put = (kind: "parts" | "surfaces", group: number, index: number, x: number, z: number): void => {
      const cell = cellAt(`${Math.floor(x / size)},${Math.floor(z / size)}`);
      const list = cell[kind].get(group);
      if (list) list.push(index);
      else cell[kind].set(group, [index]);
    };
    if (what === "all") layout.parts.forEach((part, k) => {
      for (let i = 0; i < part.count; i++) put("parts", k, i, part.positions[i * 3], part.positions[i * 3 + 2]);
    });
    layout.meshes.forEach((mesh, k) => {
      const { positions: p, indices } = mesh;
      if (this.seeThrough(mesh)) {
        const height = surfaceHeight(mesh, this.options.terrain);
        for (const [key, piece] of cutIntoSquares(mesh, size)) cellAt(key).soft.push({ mesh: piece, height });
        return;
      }
      if (what === "soft") return;
      for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
        put("surfaces", k, i / 3, (p[a] + p[b] + p[c]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3);
      }
    });
    for (const key of entry.cells.keys()) {
      this.mark(key, what);
      if (!cells.has(key)) this.chunks.get(key)?.members.delete(id);
    }
    for (const key of cells.keys()) {
      this.mark(key, what);
      let chunk = this.chunks.get(key);
      if (!chunk) {
        const [x, z] = key.split(",").map(Number);
        this.chunks.set(key, (chunk = { x: x * size, z: z * size, members: new Set(), surfaces: [], soft: [] }));
      }
      chunk.members.add(id);
    }
    entry.cells = cells;
  }

  private rebuildChunk(key: string, all: boolean): void {
    const chunk = this.chunks.get(key);
    if (!chunk) return;
    if (all) this.rebuildSolid(key, chunk);
    this.rebuildSoft(key, chunk);
    if (!chunk.members.size) this.chunks.delete(key);
  }

  private rebuildSolid(key: string, chunk: Chunk): void {
    const old = chunk.surfaces.splice(0);
    const set = new BatchSet();
    for (const id of chunk.members) {
      const entry = this.entries.get(id);
      const cell = entry?.cells.get(key);
      if (!entry || !cell) continue;
      for (const [k, list] of cell.parts) {
        const mesh = entry.meshes[k];
        const batch = set.for(mesh.material);
        for (const i of list) batch.addInstance(mesh, entry.layout.parts[k], i);
      }
      for (const [k, triangles] of cell.surfaces) {
        const mesh = entry.layout.meshes[k];
        const all = triangles.length * 3 === mesh.indices.length;
        set.for(mesh.material, mesh.transparent).addSurface(mesh, all ? null : triangles);
      }
    }
    // Relative to the corner of the square: exact even far away from the centre of the map.
    const origin: Vec3 = [chunk.x, 0, chunk.z];
    for (const g of set.build(origin)) chunk.surfaces.push(this.addSurface(g, origin));
    this.dropSurfaces(old);
  }

  /**
   * The engine draws see-through meshes by the distance to the middle of their bounds, and those at the
   * same distance by the number of their entity. So all of a square get the same bounds, and from
   * bottom to top ever higher numbers.
   */
  private rebuildSoft(key: string, chunk: Chunk): void {
    const old = chunk.soft.splice(0);
    const entries = [...chunk.members].map((id) => this.entries.get(id)).filter((e) => e !== undefined);
    entries.sort((a, b) => a.order - b.order);
    const pieces = bottomToTop(entries.flatMap((e) => e.cells.get(key)?.soft ?? []));
    if (pieces.length) {
      const origin: Vec3 = [chunk.x, 0, chunk.z];
      const box = boxAround(pieces.map((s) => s.mesh));
      const [x, y, z] = [0, 1, 2].map((k) => (box[k + 3] - box[k]) / 2);
      const bounds: Sphere = [box[0] + x - origin[0], box[1] + y, box[2] + z - origin[2], Math.sqrt(x * x + y * y + z * z)];
      const runs = runsOf(pieces);
      const eids = runs.map(() => this.world.create()).sort((a, b) => a - b);
      runs.forEach(({ material, transparent, surfaces }, i) => {
        const batch = new Batch(material, transparent);
        for (const { mesh } of surfaces) batch.addSurface(mesh);
        chunk.soft.push(this.addSurface(batch.build(origin), origin, eids[i], bounds));
      });
    }
    this.dropSurfaces(old);
  }

  private clearVisuals(id: string, entry: Entry): void {
    for (const group of entry.groups.values()) for (const eid of group.eids) this.park(eid);
    entry.groups.clear();
    this.dropSurfaces(entry.surfaces);
    for (const key of entry.cells.keys()) {
      this.chunks.get(key)?.members.delete(id);
      this.mark(key, entry.mode === "merged" ? "all" : "soft");
    }
    entry.cells = new Map();
  }

  // -- Colliders --------------------------------------------------------------------------------

  /** One static body per structure; a compound costs the physics engine one entry however many boxes it has. */
  private syncBody(id: string, entry: Entry): void {
    const { engine, world } = this;
    const old = entry.body;
    entry.body = null;
    const { colliders } = entry.layout;
    if (colliders.length) {
      const hulls = world.resource(engine.Hulls);
      const keys: string[] = [];
      const children = colliders.map((c) => {
        // The engine needs some thickness; whole millimetres let equal boxes share one hull.
        const half = c.half.map((v) => Math.max(0.01, Math.round(v * 1000) / 1000));
        const key = half.join(",");
        let hull = this.hulls.get(key);
        if (!hull) this.hulls.set(key, (hull = { handle: hulls.add({ name: "scallion box", halfExtents: half }), users: 0 }));
        hull.users++;
        keys.push(key);
        return { hull: hull.handle, transform: { position: [...c.center], rotation: unit(c.rotation) } };
      });
      const compound = world.resource(engine.Compounds).add({ name: `scallion ${entry.layout.kit}`, hulls: children });
      const eid = world.create();
      world.add(eid, engine.Transform);
      world.add(eid, engine.Body, { type: engine.BodyType.Static });
      world.add(eid, engine.Shape, { kind: engine.ShapeKind.Compound, geometry: compound });
      this.owners.set(eid, { id });
      entry.body = { eid, compound, hulls: keys };
    }
    if (old) this.dropBody(old);
  }

  private clearBody(entry: Entry): void {
    if (entry.body) this.dropBody(entry.body);
    entry.body = null;
  }

  private dropBody(body: NonNullable<Entry["body"]>): void {
    const { engine, world } = this;
    this.owners.delete(body.eid);
    world.destroy(body.eid);
    world.resource(engine.Compounds).remove(body.compound);
    for (const key of body.hulls) {
      const hull = this.hulls.get(key)!;
      if (--hull.users) continue;
      world.resource(engine.Hulls).remove(hull.handle);
      this.hulls.delete(key);
    }
  }
}

function differs(a: Float32Array, b: Float32Array, i: number, width: number): boolean {
  for (let k = i * width; k < (i + 1) * width; k++) if (a[k] !== b[k]) return true;
  return false;
}

function sameColliders(a: readonly Collider[], b: readonly Collider[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((c, i) => {
    const d = b[i];
    return c.center.every((v, k) => v === d.center[k]) && c.half.every((v, k) => v === d.half[k]) && c.rotation.every((v, k) => v === d.rotation[k]);
  });
}

function unit(q: readonly number[]): number[] {
  const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1;
  return q.map((v) => v / l);
}

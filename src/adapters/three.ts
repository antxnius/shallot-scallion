// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Shows layouts with three.js: one InstancedMesh per part, updated in place.

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DynamicDrawUsage,
  FrontSide,
  Group,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  NearestMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  Texture,
} from "three";
import type { Material, Object3D } from "three";
import type { Kit, Layout, LayoutMesh, LayoutPart, PartLibrary, PartMesh, Terrain } from "../core/types.ts";
import { prepareKit } from "../core/validate.ts";
import type { PreparedKit } from "../core/validate.ts";
import { isPng, lookOf, PartCache } from "../export/geometry.ts";
import type { MaterialLooks, Texture as LookTexture } from "../export/geometry.ts";
import { surfaceHeight } from "../export/order.ts";

export type ThreeAssetsOptions = {
  library: PartLibrary | PartCache;
  looks?: MaterialLooks;
  /** Supply own materials. They have to use vertex colours. The caller disposes them. */
  material?: (name: string, transparent: boolean) => Material | undefined;
  /** Called when a texture that had to be decoded first has arrived. Draw again then. */
  onTexture?: () => void;
};

/** Geometry, materials and textures shared by any number of views. */
export class ThreeAssets {
  private readonly cache: PartCache;
  private readonly options: ThreeAssetsOptions;
  private readonly geometries = new Map<PartMesh, BufferGeometry>();
  private readonly materials = new Map<string, Material>();
  private readonly owned = new Set<Material>();
  private readonly textures = new Map<LookTexture, Texture>();
  private readonly waiting = new Map<Texture, Set<MeshStandardMaterial>>();
  private readonly loads: Promise<void>[] = [];

  constructor(options: ThreeAssetsOptions) {
    this.options = options;
    this.cache = options.library instanceof PartCache ? options.library : new PartCache(options.library);
  }

  part(kit: Kit | PreparedKit, name: string): PartMesh {
    return this.cache.get(kit, name);
  }

  geometry(mesh: PartMesh): BufferGeometry {
    let g = this.geometries.get(mesh);
    if (!g) {
      g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(mesh.positions, 3));
      g.setAttribute("normal", new BufferAttribute(mesh.normals, 3));
      g.setAttribute("uv", new BufferAttribute(mesh.uvs, 2));
      g.setAttribute("color", new BufferAttribute(mesh.colors, 3));
      g.setIndex(new BufferAttribute(mesh.indices, 1));
      this.geometries.set(mesh, g);
    }
    return g;
  }

  material(name: string, transparent = false): Material {
    const key = `${name}|${transparent}`;
    let m = this.materials.get(key);
    if (!m) {
      m = this.options.material?.(name, transparent);
      if (!m) {
        const look = lookOf(this.options.looks, name);
        const opacity = look.opacity ?? 1;
        const blend = transparent || opacity < 1;
        const texture = look.texture ? this.texture(look.texture, look.smooth ?? false) : null;
        const later = texture ? this.waiting.get(texture) : undefined;
        const map = later ? null : texture;
        const made = new MeshStandardMaterial({
          name,
          color: map || !look.color ? new Color(1, 1, 1) : new Color(...look.color),
          map,
          roughness: look.roughness ?? 0.9,
          metalness: look.metallic ?? 0,
          opacity,
          vertexColors: true,
          transparent: blend,
          // A see-through surface must not hide what is drawn after it.
          depthWrite: !blend,
          side: look.doubleSided ? DoubleSide : FrontSide,
          alphaTest: blend ? 0 : (look.alphaCutoff ?? 0),
        });
        later?.add(made);
        this.owned.add(made);
        m = made;
      }
      this.materials.set(key, m);
    }
    return m;
  }

  private texture(image: LookTexture, smooth: boolean): Texture {
    let t = this.textures.get(image);
    if (!t) {
      if (isPng(image)) {
        t = new Texture();
        t.flipY = false;
        const load = this.decode(image.png, t);
        // A damaged picture leaves the plain colour; ready() tells about it.
        load.catch(() => {});
        this.loads.push(load);
      } else {
        t = new DataTexture(new Uint8Array(image.data), image.width, image.height, RGBAFormat);
        t.needsUpdate = true;
      }
      t.colorSpace = SRGBColorSpace;
      t.wrapS = t.wrapT = RepeatWrapping;
      t.magFilter = smooth ? LinearFilter : NearestFilter;
      // Paths and grass would be smeared into streaks at a low angle without going smoothly between their sizes.
      // The picture of the models lies in rows, which would run into each other that way.
      t.minFilter = smooth || !isPng(image) ? LinearMipmapLinearFilter : NearestMipmapLinearFilter;
      t.generateMipmaps = true;
      this.textures.set(image, t);
    }
    return t;
  }

  /** Until the picture is decoded, its materials show their plain colour. */
  private async decode(png: Uint8Array, texture: Texture): Promise<void> {
    const users = new Set<MeshStandardMaterial>();
    this.waiting.set(texture, users);
    // Servers and tests have no pictures.
    if (typeof createImageBitmap !== "function") return;
    // The bytes are the colours: nothing may be converted, and see-through pixels keep theirs.
    const picture = await createImageBitmap(new Blob([png as BlobPart], { type: "image/png" }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    if (!this.waiting.delete(texture)) return picture.close();
    texture.image = picture;
    texture.needsUpdate = true;
    for (const m of users) {
      m.map = texture;
      m.color.set(1, 1, 1);
      m.needsUpdate = true;
    }
    this.options.onTexture?.();
  }

  /** Resolves when all textures asked for so far can be drawn. Rejects if one is damaged. */
  async ready(): Promise<void> {
    await Promise.all(this.loads);
  }

  /** Frees everything. Dispose the views first. */
  dispose(): void {
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.owned) m.dispose();
    for (const t of this.textures.values()) {
      t.dispose();
      if (typeof ImageBitmap === "function" && t.image instanceof ImageBitmap) t.image.close();
    }
    this.waiting.clear();
    this.loads.length = 0;
    this.geometries.clear();
    this.materials.clear();
    this.owned.clear();
    this.textures.clear();
  }
}

/**
 * See-through surfaces are drawn from bottom to top by their `renderOrder`, in all views alike; at equal
 * height the view made later wins, and inside a view the later surface. No two may have the same number,
 * as three would then sort by the distance to the camera. Height, view and surface share the 53 bits of
 * a whole number. All are below 0, so that other see-through things (smoke, glass) are drawn after them.
 */
function orderOf(height: number, view: number, surface: number): number {
  return (Math.max(-HEIGHTS, Math.min(HEIGHTS - 1, height)) - HEIGHTS) * VIEWS * SURFACES + view * SURFACES + Math.min(SURFACES - 1, surface);
}
/** Millimetres up and down, about 4 km. */
const HEIGHTS = 2 ** 22;
const VIEWS = 2 ** 22;
const SURFACES = 2 ** 8;
/** Views made so far. */
let made = 0;

export type ThreePick = { kind: "part" | "mesh"; name: string; index: number; node: string };

type PartView = { mesh: InstancedMesh; capacity: number; source: PartMesh; layout: LayoutPart };

/** One structure. Add `object` to the scene and call update() whenever the layout changes. */
export class LayoutView {
  readonly object = new Group();
  private readonly assets: ThreeAssets;
  private readonly parts = new Map<string, PartView>();
  private surfaces: Mesh<BufferGeometry, Material>[] = [];
  private layout: Layout | null = null;
  private readonly castShadow: boolean;
  private readonly receiveShadow: boolean;
  private readonly terrain: Terrain | undefined;
  private readonly number = made++ % VIEWS;

  /** On hills, `terrain` is needed to tell which see-through surface lies on top. */
  constructor(assets: ThreeAssets, options: { castShadow?: boolean; receiveShadow?: boolean; terrain?: Terrain } = {}) {
    this.assets = assets;
    this.castShadow = options.castShadow ?? true;
    this.receiveShadow = options.receiveShadow ?? true;
    this.terrain = options.terrain;
  }

  /** Shows this layout. Meshes and buffers are kept where the size allows it, so this is cheap enough for dragging. */
  update(layout: Layout, kit: Kit | PreparedKit): void {
    if (layout === this.layout) return;
    // Resolve everything first: if a part is missing, the old picture stays complete.
    const ready = prepareKit(kit);
    const sources = layout.parts.map((p) => this.assets.part(ready, p.part));
    const wanted = new Set(layout.parts.map((p) => p.part));
    for (const [name, view] of this.parts) if (!wanted.has(name)) this.dropPart(name, view);
    layout.parts.forEach((part, i) => this.updatePart(part, sources[i]));
    this.updateSurfaces(layout.meshes);
    this.layout = layout;
  }

  private dropPart(name: string, view: PartView): void {
    this.object.remove(view.mesh);
    view.mesh.dispose();
    this.parts.delete(name);
  }

  private updatePart(part: LayoutPart, source: PartMesh): void {
    let view = this.parts.get(part.part);
    if (view && (view.capacity < part.count || view.source !== source)) {
      this.dropPart(part.part, view);
      view = undefined;
    }
    if (!view) {
      // Some room to grow, so that dragging does not create new buffers all the time.
      const capacity = this.layout ? Math.ceil(part.count * 1.5) + 8 : part.count;
      const mesh = new InstancedMesh(this.assets.geometry(source), this.assets.material(source.material), capacity);
      mesh.name = part.part;
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.instanceColor.setUsage(DynamicDrawUsage);
      mesh.castShadow = this.castShadow;
      mesh.receiveShadow = this.receiveShadow;
      view = { mesh, capacity, source, layout: part };
      this.parts.set(part.part, view);
      this.object.add(mesh);
    }
    view.layout = part;
    const { mesh } = view;
    mesh.count = part.count;
    writeMatrices(part, mesh.instanceMatrix.array as Float32Array);
    (mesh.instanceColor!.array as Float32Array).set(part.tints);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.boundingBox = null;
  }

  private updateSurfaces(meshes: readonly LayoutMesh[]): void {
    while (this.surfaces.length > meshes.length) {
      const old = this.surfaces.pop()!;
      this.object.remove(old);
      old.geometry.dispose();
    }
    meshes.forEach((m, i) => {
      let view = this.surfaces[i];
      if (!view) {
        view = new Mesh(new BufferGeometry(), this.assets.material(m.material, m.transparent));
        view.receiveShadow = this.receiveShadow;
        this.surfaces.push(view);
        this.object.add(view);
      }
      view.name = m.material;
      view.material = this.assets.material(m.material, m.transparent);
      view.renderOrder = view.material.transparent ? orderOf(surfaceHeight(m, this.terrain), this.number, i) : 0;
      view.castShadow = this.castShadow && !m.transparent;
      const same = view.geometry.getAttribute("position")?.array.length === m.positions.length && view.geometry.index?.array.length === m.indices.length;
      if (!same) {
        // The size of a GPU buffer is fixed, so other sizes need a new geometry.
        view.geometry.dispose();
        view.geometry = new BufferGeometry();
      }
      const g = view.geometry;
      for (const [name, data, width] of [["position", m.positions, 3], ["normal", m.normals, 3], ["uv", m.uvs, 2], ["color", m.colors, 4]] as const) {
        if (same) {
          const attribute = g.getAttribute(name) as BufferAttribute;
          (attribute.array as Float32Array).set(data);
          attribute.needsUpdate = true;
        } else g.setAttribute(name, new BufferAttribute(data.slice(), width));
      }
      if (same) {
        (g.index!.array as Uint32Array).set(m.indices);
        g.index!.needsUpdate = true;
      } else g.setIndex(new BufferAttribute(m.indices.slice(), 1));
      g.computeBoundingSphere();
      g.boundingBox = null;
    });
  }

  /** What a hit of three's Raycaster belongs to. Null if the object is not part of this view. */
  identify(hit: { object: Object3D; instanceId?: number; faceIndex?: number | null }): ThreePick | null {
    if (!this.layout) return null;
    for (const [name, view] of this.parts) {
      if (view.mesh !== hit.object || hit.instanceId === undefined) continue;
      return { kind: "part", name, index: hit.instanceId, node: this.layout.nodes[view.layout.nodes[hit.instanceId]] };
    }
    const surface = this.surfaces.indexOf(hit.object as Mesh<BufferGeometry, Material>);
    if (surface < 0) return null;
    const mesh = this.layout.meshes[surface];
    return { kind: "mesh", name: mesh.material, index: hit.faceIndex ?? 0, node: this.layout.nodes[mesh.node] };
  }

  /** Removes the view from its parent and frees its buffers. The shared assets stay. */
  dispose(): void {
    for (const [name, view] of [...this.parts]) this.dropPart(name, view);
    this.updateSurfaces([]);
    this.object.removeFromParent();
    this.layout = null;
  }
}

/** Column-major 4 x 4 matrices, 16 values per instance. */
export function writeMatrices(part: LayoutPart, out: Float32Array): void {
  for (let i = 0; i < part.count; i++) {
    const x = part.rotations[i * 4];
    const y = part.rotations[i * 4 + 1];
    const z = part.rotations[i * 4 + 2];
    const w = part.rotations[i * 4 + 3];
    const sx = part.scales[i * 3];
    const sy = part.scales[i * 3 + 1];
    const sz = part.scales[i * 3 + 2];
    const o = i * 16;
    out[o] = (1 - 2 * (y * y + z * z)) * sx;
    out[o + 1] = 2 * (x * y + z * w) * sx;
    out[o + 2] = 2 * (x * z - y * w) * sx;
    out[o + 3] = 0;
    out[o + 4] = 2 * (x * y - z * w) * sy;
    out[o + 5] = (1 - 2 * (x * x + z * z)) * sy;
    out[o + 6] = 2 * (y * z + x * w) * sy;
    out[o + 7] = 0;
    out[o + 8] = 2 * (x * z + y * w) * sz;
    out[o + 9] = 2 * (y * z - x * w) * sz;
    out[o + 10] = (1 - 2 * (x * x + y * y)) * sz;
    out[o + 11] = 0;
    out[o + 12] = part.positions[i * 3];
    out[o + 13] = part.positions[i * 3 + 1];
    out[o + 14] = part.positions[i * 3 + 2];
    out[o + 15] = 1;
  }
}

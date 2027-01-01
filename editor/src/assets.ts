// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Turns the part library and layouts into three.js objects.

import * as THREE from "three";
import type { Kit, Layout, LayoutMesh, PartDef, PartMesh } from "../../src/index.ts";
import { bottomToTop, surfaceHeight } from "../../src/export/index.ts";
import { isSheet, SHEET_CUT } from "../../src/models/index.ts";
import { buildTexture, isMaterial, materials as palette } from "../../src/parts/index.ts";
import { hasMesh, style } from "./look.ts";

/** A plain box, used if the library does not know a mesh or cannot build it. */
function boxMesh(def: PartDef): PartMesh {
  const [x, y, z] = def.size;
  const box = new THREE.BoxGeometry(x, y, z).translate(0, y / 2, 0);
  const take = (name: string): Float32Array => new Float32Array(box.getAttribute(name).array);
  const count = box.getAttribute("position").count;
  return {
    positions: take("position"),
    normals: take("normal"),
    uvs: take("uv"),
    colors: new Float32Array(count * 3).fill(0.8),
    indices: new Uint32Array(box.getIndex()!.array),
    material: "wood",
    size: def.size,
    axis: def.axis ?? "x",
    tolerance: [0.85, 1.15],
  };
}

let meshes = new WeakMap<PartDef, PartMesh>();

export function partMesh(def: PartDef): PartMesh {
  let mesh = meshes.get(def);
  if (!mesh) {
    try {
      mesh = hasMesh(def.mesh) ? style.cache.library.build(def) : boxMesh(def);
    } catch {
      mesh = boxMesh(def);
    }
    meshes.set(def, mesh);
  }
  return mesh;
}

export function isMissing(mesh: string): boolean {
  return !hasMesh(mesh);
}

let geometries = new WeakMap<PartDef, THREE.BufferGeometry>();
let made: THREE.BufferGeometry[] = [];

export function partGeometry(def: PartDef): THREE.BufferGeometry {
  let g = geometries.get(def);
  if (!g) {
    const m = partMesh(def);
    g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(m.uvs, 2));
    g.setAttribute("color", new THREE.BufferAttribute(m.colors, 3));
    g.setIndex(new THREE.BufferAttribute(m.indices, 1));
    geometries.set(def, g);
    made.push(g);
  }
  return g;
}

/**
 * Forget all meshes because the look has changed. What is on screen has to be built again; then call
 * the returned function to free the old ones.
 */
export function forgetMeshes(): () => void {
  const old = made;
  made = [];
  meshes = new WeakMap();
  geometries = new WeakMap();
  for (const [key, m] of cache) {
    // Made before the picture was there.
    if (!isSheet(m.name) || m.map) continue;
    m.dispose();
    cache.delete(key);
  }
  return () => old.forEach((g) => g.dispose());
}

let sheet: THREE.Texture | null = null;

/** The picture of the models. It lies in rows of different materials, which only repeat sideways. */
function sheetTexture(): THREE.Texture | null {
  if (sheet || !style.picture) return sheet;
  sheet = new THREE.Texture(style.picture);
  sheet.flipY = false;
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.wrapS = THREE.RepeatWrapping;
  sheet.magFilter = THREE.NearestFilter;
  sheet.minFilter = THREE.NearestMipmapLinearFilter;
  sheet.needsUpdate = true;
  return sheet;
}

const textures = new Map<string, THREE.DataTexture>();

function texture(name: string): THREE.Texture | null {
  if (isSheet(name)) return sheetTexture();
  if (!isMaterial(name)) return null;
  let t = textures.get(name);
  if (!t) {
    const { width, height, data } = buildTexture(name);
    t = new THREE.DataTexture(new Uint8Array(data), width, height, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    textures.set(name, t);
  }
  return t;
}

export type Look = "part" | "surface" | "ground" | "soft";
const cache = new Map<string, THREE.MeshLambertMaterial>();

/** Shared materials: one per name in the palette and kind of use. */
export function material(name: string, look: Look): THREE.MeshLambertMaterial {
  const key = `${name} ${look}`;
  let m = cache.get(key);
  if (!m) {
    const known = isMaterial(name) ? palette[name] : null;
    const opacity = known?.opacity ?? 1;
    const map = texture(name);
    const cut = name === SHEET_CUT;
    m = new THREE.MeshLambertMaterial({ name, map, vertexColors: true, color: map ? 0xffffff : 0xb9a98c, side: look === "part" ? THREE.FrontSide : THREE.DoubleSide, alphaTest: cut ? 0.5 : 0 });
    if (look === "soft" || opacity < 1) {
      m.transparent = true;
      m.opacity = opacity;
      m.depthWrite = false;
    }
    if (look === "ground" || look === "soft") {
      // These lie flat on the ground; this keeps the ground from shining through.
      m.polygonOffset = true;
      m.polygonOffsetFactor = -1;
      m.polygonOffsetUnits = -2;
    }
    cache.set(key, m);
  }
  return m;
}

type SurfaceData = Pick<LayoutMesh, "positions" | "normals" | "uvs" | "colors" | "indices">;

export function surfaceGeometry(m: SurfaceData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(m.uvs, 2));
  g.setAttribute("color", new THREE.BufferAttribute(m.colors, 4));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  return g;
}

/** How a surface is drawn. */
export function lookOf(m: LayoutMesh): Look {
  if (m.transparent) return "soft";
  // Upright surfaces are the cores of walls. Pulled forward, they would show through the stones.
  for (let i = 1; i < m.normals.length; i += 3) if (m.normals[i] <= 0.5) return "surface";
  return "ground";
}

export function surface(geometry: THREE.BufferGeometry, like: LayoutMesh): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material(like.material, lookOf(like)));
  mesh.receiveShadow = true;
  mesh.castShadow = !like.transparent;
  return mesh;
}

/** The name of the material a part is drawn with. */
export function partLook(def: PartDef): string {
  const { material: own } = partMesh(def);
  return isSheet(own) ? own : (def.material ?? own);
}

/** Everything of one structure: an instanced mesh per part, a mesh per surface. */
export function buildObject(layout: Layout, kit: Kit): THREE.Group {
  const group = new THREE.Group();
  const matrix = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  for (const part of layout.parts) {
    const def = kit.parts[part.part];
    const inst = new THREE.InstancedMesh(partGeometry(def), material(partLook(def), "part"), part.count);
    for (let i = 0; i < part.count; i++) {
      matrix.compose(p.fromArray(part.positions, i * 3), q.fromArray(part.rotations, i * 4), s.fromArray(part.scales, i * 3));
      inst.setMatrixAt(i, matrix);
    }
    inst.instanceColor = new THREE.InstancedBufferAttribute(part.tints, 3);
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
  }
  bottomToTop(layout.meshes.map((m) => ({ m, height: surfaceHeight(m) }))).forEach(({ m }, i) => {
    const mesh = surface(surfaceGeometry(m), m);
    mesh.renderOrder = 1 + i;
    group.add(mesh);
  });
  return group;
}

export function disposeObject(group: THREE.Object3D): void {
  group.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    else if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}

export function trianglesOf(layout: Layout, kit: Kit): number {
  let sum = 0;
  for (const p of layout.parts) sum += (partMesh(kit.parts[p.part]).indices.length / 3) * p.count;
  for (const m of layout.meshes) sum += m.indices.length / 3;
  return sum;
}

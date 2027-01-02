// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Turns the part library and layouts into three.js objects.

import * as THREE from "three";
import type { Kit, Layout, LayoutMesh, PartDef, PartMesh } from "../../src/index.ts";
import { bottomToTop, surfaceHeight } from "../../src/export/index.ts";
import { isSheet, SHEET_CUT } from "../../src/models/index.ts";
import { buildTexture, isMaterial, materials as palette } from "../../src/parts/index.ts";
import { isLying } from "./load.ts";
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
    if ((!isSheet(m.name) && !style.surfaces.has(m.name)) || (m.map && isSheet(m.name))) continue;
    m.dispose();
    cache.delete(key);
  }
  return () => old.forEach((g) => g.dispose());
}

/** Pictures at least this wide are photographs or finely painted, and have no pixels to show. */
const FINE = 2048;

let sheet: THREE.Texture | null = null;

/** The picture of the models. It lies in rows of different materials, which only repeat sideways. */
function sheetTexture(): THREE.Texture | null {
  if (sheet || !style.picture) return sheet;
  sheet = new THREE.Texture(style.picture);
  sheet.flipY = false;
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.wrapS = THREE.RepeatWrapping;
  const fine = style.picture.width >= FINE;
  sheet.magFilter = fine ? THREE.LinearFilter : THREE.NearestFilter;
  sheet.minFilter = fine ? THREE.LinearMipmapLinearFilter : THREE.NearestMipmapLinearFilter;
  sheet.anisotropy = fine ? 8 : 1;
  sheet.needsUpdate = true;
  return sheet;
}

const textures = new Map<string, THREE.DataTexture>();
/** Pictures of surfaces that belong to the pack. */
const pictures = new Map<string, THREE.Texture>();

/** The same picture turned by a quarter: it lies on the graphics card only once. */
function quarterTurn(p: THREE.Texture): THREE.Texture {
  const t = p.clone();
  t.matrixAutoUpdate = false;
  t.matrix.set(0, -1, 1, 1, 0, 0, 0, 0, 1);
  return t;
}

/** The name of the picture that this one is a turned copy of. */
function upright(name: string): string | null {
  const base = name.replace(/Side(_[nr])?$/, "$1");
  return base !== name && style.surfaces.get(base) === style.surfaces.get(name) ? base : null;
}

function texture(name: string): THREE.Texture | null {
  if (isSheet(name)) return sheetTexture();
  const own = style.surfaces.get(name);
  if (own) {
    let p = pictures.get(name);
    const base = upright(name);
    if (!p && base) {
      p = quarterTurn(texture(base)!);
      pictures.set(name, p);
    }
    if (!p) {
      p = new THREE.Texture(own);
      p.colorSpace = THREE.SRGBColorSpace;
      p.wrapS = p.wrapT = THREE.RepeatWrapping;
      p.anisotropy = 16;
      p.needsUpdate = true;
      pictures.set(name, p);
    }
    return p;
  }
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

/** The picture of a surface that belongs to the pack, or null without one. */
export const ownPicture = (name: string): THREE.Texture | null => (style.surfaces.has(name) ? texture(name) : null);

/** Relief and roughness of a material: pictures with numbers in them instead of colours. */
function data(name: string): THREE.Texture | null {
  const own = style.surfaces.get(name.replace("sheet-cut", "sheet"));
  if (!own) return null;
  let p = pictures.get(name);
  const base = upright(name);
  if (!p && base) {
    p = quarterTurn(data(base)!);
    pictures.set(name, p);
  }
  if (!p) {
    p = new THREE.Texture(own);
    p.wrapS = p.wrapT = THREE.RepeatWrapping;
    p.anisotropy = 16;
    p.needsUpdate = true;
    pictures.set(name, p);
  }
  return p;
}

export type Look = "part" | "surface" | "ground" | "soft";
const cache = new Map<string, THREE.MeshStandardMaterial>();
/** Glass mirrors nothing until the place has been looked at. */
export const NOTHING = new THREE.CubeTexture(typeof document === "undefined" ? [] : Array.from({ length: 6 }, () => Object.assign(document.createElement("canvas"), { width: 1, height: 1 })));
NOTHING.needsUpdate = true;
/** The place as glass sees it. */
export const mirror: { value: THREE.CubeTexture | THREE.Texture } = { value: NOTHING };

/** Where the mirrored picture was taken. */
export const mirrorFrom = { value: new THREE.Vector3() };

/**
 * From far away a face is smaller than a pixel, and the middle of the pixel lies beside it. Read there, colour and
 * picture run far past their own values: black and white dots in every window. So they are read inside the face.
 */
const within = (chunk: string): string => chunk.replace(/varying vec/g, "centroid varying vec");

/**
 * Very smooth places of the shared picture are glass: they mirror the place around them. The
 * mirrored picture hangs on the walls of a box as large as a market square, so that every pane
 * shows its own part of it. A pane to look through is all glass. Plain glass is dark
 * and flat: in it the sharp picture of trees would look like dirt, so it shows a soft one.
 */
function mirroring(m: THREE.MeshStandardMaterial, pane = false): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.mirror = mirror;
    shader.uniforms.mirrorFrom = mirrorFrom;
    for (const at of ["vertex", "fragment"] as const) {
      const key = `${at}Shader` as const;
      for (const chunk of ["uv", "color", "normal"] as const) shader[key] = shader[key].replace(`#include <${chunk}_pars_${at}>`, within(THREE.ShaderChunk[`${chunk}_pars_${at}`]));
    }
    // Inside the face, but how fast the picture runs is not measured there: at the seam of two triangles the
    // places jump, and a dotted line would cross every pane. A second, plain value gives the size.
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPlainUv;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvPlainUv = uv;");
    for (const [chunk, map, at] of [["map_fragment", "map", "vMapUv"], ["roughnessmap_fragment", "roughnessMap", "vRoughnessMapUv"], ["metalnessmap_fragment", "metalnessMap", "vMetalnessMapUv"], ["normal_fragment_maps", "normalMap", "vNormalMapUv"]] as const)
      shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, THREE.ShaderChunk[chunk].replaceAll(`texture2D( ${map}, ${at} )`, `textureGrad( ${map}, ${at}, dFdx( vPlainUv ), dFdy( vPlainUv ) )`));
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replaceAll("vNormalMapUv", "vPlainUv"));
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vPlainUv; uniform samplerCube mirror; uniform vec3 mirrorFrom;
        vec3 mirrored(vec3 toEye, vec3 n, float away, float calm) {
          vec3 from = (inverse(viewMatrix) * vec4(-vViewPosition, 1.0)).xyz - mirrorFrom;
          vec3 d = inverseTransformDirection(reflect(-toEye, n), viewMatrix);
          vec3 room = vec3(19.0, 70.0, 19.0);
          vec3 far = (sign(d) * max(room, abs(from) + 4.0) - from) / (d + sign(d) * 1e-5);
          if (d.y < 0.0) far.y = (-mirrorFrom.y - from.y) / (d.y - 1e-5);
          // The size of the picture is chosen here: inside a branch the graphics card guesses it wrong, and far windows sparkle.
          vec3 c = textureLod(mirror, from + d * max(0.1, min(far.x, min(far.y, far.z))), clamp(log2(max(away, 1.0) / 18.0), calm, 6.0)).rgb;
          return min(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.7), vec3(1.5));
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        `${pane ? "{" : "if (roughnessFactor < 0.16) {"}
          vec3 toEye = normalize(vViewPosition); float away = length(vViewPosition);
          float part = mix(0.10, 1.0, pow(1.0 - clamp(abs(dot(normal, toEye)), 0.0, 1.0), 4.6));
          ${pane ? "outgoingLight = mirrored(toEye, normal, away, 0.0); diffuseColor.a = min(1.0, part * 1.25);" : "part *= mix(1.0, 0.45, smoothstep(70.0, 260.0, away)); outgoingLight = min(outgoingLight, vec3(mix(3.0, 0.8, smoothstep(30.0, 140.0, away)))) * (1.0 - part) + mirrored(toEye, normal, away, 3.0) * part;"}
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => (pane ? "pane" : "glass");
}

/** Shared materials: one per name in the palette and kind of use. */
export function material(name: string, look: Look): THREE.MeshStandardMaterial {
  const key = `${name} ${look}`;
  let m = cache.get(key);
  if (!m) {
    const known = isMaterial(name) ? palette[name] : null;
    const opacity = known?.opacity ?? 1;
    const map = texture(name);
    const cut = name === SHEET_CUT;
    const relief = data(`${name}_n`);
    const rough = data(`${name}_r`);
    m = new THREE.MeshStandardMaterial({ roughness: rough ? 1 : (known?.roughness ?? 0.85), metalness: 0, normalMap: relief, normalScale: new THREE.Vector2(1, -1), roughnessMap: rough, aoMap: rough, name, map, vertexColors: true, color: map ? 0xffffff : 0xb9a98c, side: look === "part" ? THREE.FrontSide : THREE.DoubleSide, alphaTest: cut ? 0.5 : 0 });
    const pane = name.startsWith("ladenGlas");
    if (isSheet(name) || pane) mirroring(m, pane);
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
  return isLying(m) ? "ground" : "surface";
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

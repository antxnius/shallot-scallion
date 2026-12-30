// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The 3D view: ground, light, camera and the structures of the project.

import * as THREE from "three";
import { ScallionError, generate, pickPart } from "../../src/index.ts";
import type { FaceShape, Kit, Layout, Shape, SpotShape, Terrain, Vec3 } from "../../src/index.ts";
import { buildObject, disposeObject, trianglesOf } from "./assets.ts";
import { addLoad, isFull, loadOf, noLoad } from "./load.ts";
import type { Load } from "./load.ts";
import { findKit, ready } from "./project.ts";
import type { Item, Project } from "./project.ts";
import { usesHeights } from "./shapes.ts";
import { store } from "./store.ts";
import { footprint, groundBelow, houseGround, onGround, terrainOf } from "./terrain.ts";

const GROUND = 160;
/** Milliseconds to build at once: when something changes, and in every frame while a project is built. */
const SLICE_NOW = 60;
const SLICE_FRAME = 30;
/** Milliseconds between two pictures while a project is built. */
const PICTURE_PAUSE = 250;

export type Built = {
  item: Item;
  kit: Kit;
  terrain: string;
  base: number | undefined;
  layout: Layout;
  object: THREE.Group;
  load: Load;
};

/** Why a structure is not shown: its shape, its kit is unknown, the project is too large, or it waits. */
export type Failure = { why: "shape" | "kit" | "many" | "held"; detail: string };

/** What a structure is built from. */
type Source = Pick<Built, "item" | "kit" | "terrain" | "base">;

const sameSource = (a: Source, b: Source): boolean => a.base === b.base && a.kit === b.kit && a.terrain === b.terrain && a.item.shape === b.item.shape && a.item.params === b.item.params && a.item.seed === b.item.seed;

export type Handle = {
  position: THREE.Vector3;
  kind: "point" | "add" | "opening" | "turn" | "size";
  active?: boolean;
  /** For screen readers and tooltips the editor has its own controls; this is only for dragging. */
  drag: { on: string; index: number };
};

const HANDLE_COLOR = { point: 0xf6f2e4, add: 0x9fc3d6, opening: 0xeab84f, turn: 0xeccb85, size: 0xf6f2e4 };

export class View {
  readonly canvas: HTMLCanvasElement;
  readonly built = new Map<string, Built>();
  /** Structures that could not be built, with the reason. */
  readonly failed = new Map<string, Failure>();
  /** Set while a project is built over several frames. */
  progress: { done: number; total: number } | null = null;
  /** Building over several frames goes on, or has ended if `progress` is null. */
  onProgress: () => void = () => {};
  readonly camera = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
  terrain: Terrain = terrainOf("flat");
  /** Called before every picture while something moves. */
  onFrame: ((seconds: number) => boolean) | null = null;
  handles: Handle[] = [];

  readonly target = new THREE.Vector3(0, 0.6, 0);
  yaw = -0.6;
  pitch = 0.62;
  range = 19;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly sun = new THREE.DirectionalLight();
  private readonly sky = new THREE.HemisphereLight();
  private readonly dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 24), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false }));
  private readonly structures = new THREE.Group();
  private readonly overlay = new THREE.Group();
  private readonly guide = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
  private readonly handleMesh: THREE.InstancedMesh;
  private readonly marker: THREE.Mesh;
  private ground: THREE.Mesh | null = null;
  private readonly grid = { value: 0 };
  private readonly gridSize = { value: 0.5 };
  private draft: { object: THREE.Group; layout: Layout; kit: Kit } | null = null;
  private terrainKind = "";
  private houses = new Map<Shape, number>();
  private project: Project | null = null;
  private queue: Source[] = [];
  private order = new Map<string, number>();
  /** Not to be built until resume(). */
  private readonly held = new Set<string>();
  /** Shapes that cannot be built, so that they are not tried again and again. */
  private readonly tried = new Map<string, Source>();
  private readonly load = noLoad();
  private lastPicture = 0;
  private light = "";
  private dirty = true;
  private last = 0;
  private coarse = false;
  private pan: { from: THREE.Vector3; to: THREE.Vector3; range: [number, number]; start: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.guide.renderOrder = 900;
    this.guide.frustumCulled = false;
    this.handleMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }), 1600);
    this.handleMesh.renderOrder = 1000;
    this.handleMesh.frustumCulled = false;
    this.handleMesh.count = 0;
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, side: THREE.DoubleSide }));
    this.marker.renderOrder = 1001;
    this.marker.visible = false;
    this.overlay.add(this.guide, this.handleMesh, this.marker);
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome, this.structures, this.overlay, this.sun, this.sun.target, this.sky);
    canvas.addEventListener("webglcontextrestored", () => this.redraw(true));
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    requestAnimationFrame(this.tick);
  }

  // -------------------------------------------------------------------------------------------
  // Drawing on demand

  redraw(shadows = false): void {
    this.dirty = true;
    if (shadows) this.renderer.shadowMap.needsUpdate = true;
  }

  private readonly tick = (now: number): void => {
    requestAnimationFrame(this.tick);
    const seconds = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.onFrame?.(seconds)) this.dirty = true;
    if (this.pan) this.stepPan(now);
    if (document.hidden) return;
    if (this.queue.length) this.carryOn();
    // A picture of a large project takes a while, so there are few of them while it is built.
    if (!this.dirty || (this.progress && now - this.lastPicture < PICTURE_PAUSE)) return;
    this.dirty = false;
    this.lastPicture = now;
    this.placeSun();
    this.placeHandles();
    this.dome.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  };

  private resize(): void {
    const { clientWidth: w, clientHeight: height } = this.canvas;
    if (!w || !height) return;
    this.renderer.setPixelRatio(this.coarse ? Math.min(1, 300 / height) : Math.min(2, devicePixelRatio));
    this.renderer.setSize(w, height, false);
    this.camera.aspect = w / height;
    this.camera.updateProjectionMatrix();
    this.redraw();
  }

  setCoarse(on: boolean): void {
    if (on === this.coarse) return;
    this.coarse = on;
    this.canvas.classList.toggle("coarse", on);
    this.resize();
  }

  setShadows(on: boolean): void {
    if (this.sun.castShadow === on) return;
    this.sun.castShadow = on;
    this.redraw(true);
  }

  setGrid(on: boolean, size: number): void {
    const value = on ? 1 : 0;
    if (this.grid.value === value && this.gridSize.value === size) return;
    this.grid.value = value;
    this.gridSize.value = size;
    this.redraw();
  }

  // -------------------------------------------------------------------------------------------
  // Light and ground

  setLight(kind: "day" | "evening"): void {
    if (kind === this.light) return;
    this.light = kind;
    const day = kind === "day";
    const haze = new THREE.Color(day ? 0xc9d3cf : 0xb08a7c);
    const above = new THREE.Color(day ? 0x86a9bd : 0x4a5278);
    this.scene.background = haze;
    const heights = this.dome.geometry.getAttribute("position");
    const colors = new Float32Array(heights.count * 3);
    for (let i = 0; i < heights.count; i++) haze.clone().lerp(above, Math.min(1, Math.max(0, heights.getY(i) * 1.25)) ** 0.7).toArray(colors, i * 3);
    this.dome.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.scene.fog = new THREE.Fog(haze, day ? 45 : 24, day ? 150 : 110);
    this.sun.color.set(day ? 0xfff1d6 : 0xffa565);
    this.sun.intensity = day ? 3 : 2.9;
    this.sky.color.set(day ? 0xdde9ee : 0x9297bd);
    this.sky.groundColor.set(day ? 0x7d7355 : 0x5a4c50);
    this.sky.intensity = day ? 1.7 : 1.9;
    this.redraw(true);
  }

  private placeSun(): void {
    const day = this.light === "day";
    // The shadow map follows the place looked at, in steps, so that shadows do not crawl.
    const size = Math.max(14, Math.min(55, this.range * 1.1));
    const step = size / 6;
    const [x, z] = [Math.round(this.target.x / step) * step, Math.round(this.target.z / step) * step];
    const cam = this.sun.shadow.camera;
    if (this.sun.target.position.x !== x || this.sun.target.position.z !== z || Math.abs(cam.right - size) > size * 0.12 || !cam.userData.set || cam.userData.set !== this.light) {
      this.sun.target.position.set(x, 0, z);
      this.sun.position.set(x + (day ? 28 : -46), day ? 48 : 21, z + (day ? 30 : 26));
      Object.assign(cam, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 160 });
      cam.userData.set = this.light;
      cam.updateProjectionMatrix();
      this.sun.target.updateMatrixWorld();
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private setTerrain(kind: "flat" | "hills"): void {
    if (kind === this.terrainKind) return;
    this.terrainKind = kind;
    this.terrain = terrainOf(kind);
    this.ground?.geometry.dispose();
    const cells = kind === "hills" ? GROUND : 1;
    const g = new THREE.PlaneGeometry(GROUND * 2, GROUND * 2, cells * (kind === "hills" ? 2 : 1), cells * (kind === "hills" ? 2 : 1)).rotateX(-Math.PI / 2);
    const p = g.getAttribute("position");
    if (kind === "hills") {
      for (let i = 0; i < p.count; i++) p.setY(i, this.terrain.height(p.getX(i), p.getZ(i)));
      g.computeVertexNormals();
    }
    if (!this.ground) {
      const m = new THREE.MeshLambertMaterial({ color: 0x7c8a55, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
      m.onBeforeCompile = (shader) => {
        shader.uniforms.gridOn = this.grid;
        shader.uniforms.gridSize = this.gridSize;
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGround;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position;");
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
            varying vec3 vGround;
            uniform float gridOn;
            uniform float gridSize;
            float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
            float patches(vec2 p) {
              vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
              return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
            }
            float gridLine(vec2 p, float size) {
              vec2 g = abs(fract(p / size - 0.5) - 0.5) * size;
              vec2 w = fwidth(p) * 1.1;
              vec2 l = (1.0 - smoothstep(w * 0.5, w * 1.5, g)) * clamp(size / (w * 6.0) - 0.4, 0.0, 1.0);
              return max(l.x, l.y);
            }`,
          )
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
            float tone = patches(vGround.xz * 0.16) * 0.55 + patches(vGround.xz * 0.9) * 0.3 + patches(floor(vGround.xz * 9.0) * 0.7) * 0.15;
            diffuseColor.rgb *= mix(0.78, 1.16, tone);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.93, 0.8), gridOn * (gridLine(vGround.xz, gridSize) * 0.1 + gridLine(vGround.xz, 5.0) * 0.12));`,
          );
      };
      this.ground = new THREE.Mesh(g, m);
      this.ground.receiveShadow = true;
      this.scene.add(this.ground);
    } else this.ground.geometry = g;
    this.redraw(true);
  }

  // -------------------------------------------------------------------------------------------
  // Structures

  /**
   * Bring the picture in line with the project. Only what changed is built again. A large project is
   * built over several frames, so that the page always answers; see `progress`, stop() and resume().
   */
  sync(project: Project): void {
    this.setTerrain(project.terrain);
    this.setLight(project.light);
    this.houses = project.terrain === "hills" ? houseGround(project.items.map((i) => i.shape), this.terrain) : new Map();
    this.project = project;
    this.order = new Map(project.items.map((item, i) => [item.id, i + 1]));
    this.queue = [];
    let changed = false;
    for (const id of [...this.built.keys()]) {
      if (this.order.has(id)) continue;
      this.remove(id);
      changed = true;
    }
    for (const map of [this.failed, this.tried]) for (const id of [...map.keys()]) if (!this.order.has(id)) map.delete(id);
    for (const id of this.held) if (!this.order.has(id)) this.held.delete(id);

    for (const item of project.items) {
      const kit = findKit(project, item.kit);
      if (!kit) {
        this.failed.set(item.id, { why: "kit", detail: item.kit });
        continue;
      }
      const source: Source = { item, kit, terrain: project.terrain, base: this.houses.get(item.shape) };
      const old = this.built.get(item.id);
      const tried = this.tried.get(item.id);
      if (old && sameSource(old, source)) {
        old.item = item;
        this.failed.delete(item.id);
        this.tried.delete(item.id);
        if (this.arrange(old)) changed = true;
      } else if (tried && sameSource(tried, source)) continue;
      else if (this.held.has(item.id) && item.id !== store.selected) this.failed.set(item.id, { why: "held", detail: "" });
      else this.queue.push(source);
    }
    // What the user is working on comes first.
    const first = this.queue.findIndex((s) => s.item.id === store.selected);
    if (first > 0) this.queue.unshift(...this.queue.splice(first, 1));
    if (this.queue.length && this.work(SLICE_NOW)) changed = true;
    this.redraw(changed);
    const total = this.progress ? Math.max(this.progress.total, this.queue.length) : this.queue.length;
    const before = this.progress;
    this.progress = this.queue.length ? { done: total - this.queue.length, total } : null;
    if (this.progress || before) this.onProgress();
  }

  /** Build for some milliseconds, at least one structure. Returns whether the picture has changed. */
  private work(time: number): boolean {
    const end = performance.now() + time;
    let changed = false;
    do {
      const source = this.queue.shift()!;
      const { item, kit, base } = source;
      const old = this.built.get(item.id);
      if (isFull(this.load) && !old) {
        this.failed.set(item.id, { why: "many", detail: "" });
        continue;
      }
      try {
        const layout = generate(ready(kit), onGround(item.shape, this.terrain, base, usesHeights(kit)), { seed: item.seed, params: item.params, terrain: this.terrain });
        this.remove(item.id);
        const built: Built = { ...source, layout, object: buildObject(layout, kit), load: loadOf(layout, trianglesOf(layout, kit)) };
        this.structures.add(built.object);
        this.built.set(item.id, built);
        addLoad(this.load, built.load);
        this.arrange(built);
        this.failed.delete(item.id);
        this.held.delete(item.id);
        this.tried.delete(item.id);
        changed = true;
      } catch (e) {
        // An invalid shape in the middle of an edit keeps the last good picture.
        if (!(e instanceof ScallionError)) throw e;
        this.failed.set(item.id, { why: "shape", detail: e.message });
        this.tried.set(item.id, source);
      }
    } while (this.queue.length && performance.now() < end);
    return changed;
  }

  private carryOn(): void {
    if (this.work(SLICE_FRAME)) this.redraw(true);
    this.progress = this.queue.length ? { done: this.progress!.total - this.queue.length, total: this.progress!.total } : null;
    this.onProgress();
  }

  /** Stop building. What is missing waits for resume(). */
  stop(): void {
    for (const { item } of this.queue) {
      this.held.add(item.id);
      this.failed.set(item.id, { why: "held", detail: "" });
    }
    this.queue = [];
    this.progress = null;
    this.redraw(true);
    this.onProgress();
  }

  /** Do not build the structures of this project before resume() is called. */
  hold(project: Project): void {
    for (const item of project.items) this.held.add(item.id);
  }

  resume(): void {
    this.held.clear();
    // A small project is complete at once, so tell the page in any case.
    if (this.project) this.sync(this.project);
    store.notify();
  }

  /** How many visible structures are missing for a reason. */
  missing(why: Failure["why"]): number {
    let n = 0;
    for (const item of this.project?.items ?? []) if (!item.hidden && this.failed.get(item.id)?.why === why) n++;
    return n;
  }

  /** Visibility and drawing order of a structure. Returns whether it was shown or hidden. */
  private arrange(b: Built): boolean {
    const visible = !b.item.hidden;
    const changed = b.object.visible !== visible;
    b.object.visible = visible;
    const order = this.order.get(b.item.id) ?? 0;
    for (const child of b.object.children) child.renderOrder = order;
    return changed;
  }

  private remove(id: string): void {
    const old = this.built.get(id);
    if (!old) return;
    this.structures.remove(old.object);
    disposeObject(old.object);
    addLoad(this.load, old.load, -1);
    this.built.delete(id);
  }

  /** Show something that is not yet part of the project. Returns the layout, or null if nothing can be built. */
  showDraft(kit: Kit | null, shape?: Shape, options: { seed?: number; params?: Item["params"] } = {}): Layout | null {
    const old = this.draft;
    this.draft = null;
    if (kit && shape) {
      try {
        const layout = generate(ready(kit), onGround(shape, this.terrain, undefined, usesHeights(kit)), { ...options, terrain: this.terrain });
        const object = buildObject(layout, kit);
        for (const child of object.children) child.renderOrder = 800;
        this.structures.add(object);
        this.draft = { object, layout, kit };
      } catch (e) {
        if (!(e instanceof ScallionError)) throw e;
      }
    }
    if (old) {
      this.structures.remove(old.object);
      disposeObject(old.object);
    }
    if (old || this.draft) this.redraw(true);
    return this.draft?.layout ?? null;
  }

  /** Numbers for everything visible. */
  counts(): { parts: number; triangles: number; draws: number } {
    let [parts, triangles, draws] = [0, 0, 0];
    for (const b of this.built.values()) {
      if (b.item.hidden) continue;
      parts += b.layout.stats.instances;
      triangles += b.load.triangles;
      draws += b.load.draws;
    }
    return { parts, triangles, draws };
  }

  // -------------------------------------------------------------------------------------------
  // Guides and handles

  /** Outlines of the selected or drawn shape. */
  setGuides(lines: { points: Vec3[]; color: number }[]): void {
    const positions: number[] = [];
    const colors: number[] = [];
    const color = new THREE.Color();
    for (const line of lines) {
      color.set(line.color);
      for (let i = 1; i < line.points.length; i++) {
        const [a, b] = [line.points[i - 1], line.points[i]];
        const steps = this.terrainKind === "hills" ? Math.max(1, Math.min(200, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2])))) : 1;
        for (let k = 0; k < steps; k++) {
          for (const u of [k / steps, (k + 1) / steps]) {
            const x = a[0] + (b[0] - a[0]) * u;
            const z = a[2] + (b[2] - a[2]) * u;
            positions.push(x, a[1] + (b[1] - a[1]) * u + this.terrain.height(x, z) + 0.05, z);
            colors.push(color.r, color.g, color.b);
          }
        }
      }
    }
    this.guide.geometry.dispose();
    this.guide.geometry = new THREE.BufferGeometry();
    this.guide.geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    this.guide.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    this.guide.visible = positions.length > 0;
    this.redraw();
  }

  /** Height of the ground a wall or spot stands on. */
  groundOf(shape: FaceShape | SpotShape): number {
    return this.houses.get(shape) ?? groundBelow(shape, this.terrain);
  }

  outline(shape: Shape, color: number): { points: Vec3[]; color: number }[] {
    const out = [{ points: footprint(shape), color }];
    if (shape.type === "area") for (const hole of shape.holes ?? []) out.push({ points: [...hole, hole[0]], color });
    return out;
  }

  setHandles(handles: Handle[]): void {
    this.handles = handles;
    this.redraw();
  }

  setMarker(x: number | null, z = 0, y?: number): void {
    this.marker.visible = x !== null;
    if (x !== null) this.marker.position.set(x, (y ?? this.terrain.height(x, z)) + 0.06, z);
    this.redraw();
  }

  /** Size of one screen pixel in metres at a place. */
  pixel(at: THREE.Vector3): number {
    return (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.distanceTo(at)) / Math.max(1, this.canvas.clientHeight);
  }

  private placeHandles(): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    this.handleMesh.count = Math.min(1600, this.handles.length);
    this.handles.slice(0, 1600).forEach((handle, i) => {
      const r = this.pixel(handle.position) * (handle.active ? 10 : handle.kind === "add" ? 5 : 7.5);
      this.handleMesh.setMatrixAt(i, m.compose(handle.position, q, new THREE.Vector3(r, r, r)));
      this.handleMesh.setColorAt(i, color.set(handle.active ? 0x2f6d93 : HANDLE_COLOR[handle.kind]));
    });
    this.handleMesh.instanceMatrix.needsUpdate = true;
    if (this.handleMesh.instanceColor) this.handleMesh.instanceColor.needsUpdate = true;
    if (this.marker.visible) this.marker.scale.setScalar(this.pixel(this.marker.position) * 12);
  }

  handleAt(x: number, y: number, radius: number): Handle | null {
    let best: Handle | null = null;
    let near = radius;
    const rect = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector3();
    for (const handle of this.handles) {
      v.copy(handle.position).project(this.camera);
      if (v.z > 1) continue;
      const d = Math.hypot(((v.x + 1) / 2) * rect.width + rect.left - x, ((1 - v.y) / 2) * rect.height + rect.top - y) + (handle.kind === "add" ? radius * 0.25 : 0);
      if (d < near) {
        near = d;
        best = handle;
      }
    }
    return best;
  }

  // -------------------------------------------------------------------------------------------
  // Picking

  ray(x: number, y: number): THREE.Ray {
    const rect = this.canvas.getBoundingClientRect();
    const caster = new THREE.Raycaster();
    caster.setFromCamera(new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2), this.camera);
    return caster.ray;
  }

  /** Where a screen position hits the ground, or null when it points at the sky. */
  groundAt(x: number, y: number): Vec3 | null {
    const { origin: o, direction: d } = this.ray(x, y);
    const limit = GROUND * 0.95;
    let before = 0;
    let t = 0;
    for (let i = 0; i < 700; i++) {
      const height = o.y + d.y * t - this.terrain.height(o.x + d.x * t, o.z + d.z * t);
      if (height <= 0.001) {
        let [lo, hi] = [before, t];
        for (let k = 0; k < 24; k++) {
          const mid = (lo + hi) / 2;
          if (o.y + d.y * mid - this.terrain.height(o.x + d.x * mid, o.z + d.z * mid) > 0) lo = mid;
          else hi = mid;
        }
        const [px, pz] = [o.x + d.x * hi, o.z + d.z * hi];
        return Math.abs(px) > limit || Math.abs(pz) > limit ? null : [px, 0, pz];
      }
      before = t;
      t += this.terrainKind === "hills" ? Math.max(0.15, height * 0.5) : d.y < 0 ? height / -d.y + 1e-4 : 1e4;
      if (t > 600) return null;
    }
    return null;
  }

  /** The structure under the pointer. */
  pick(x: number, y: number): string | null {
    const { origin: o, direction: d } = this.ray(x, y);
    const ground = this.groundAt(x, y);
    let best = ground ? Math.hypot(o.x - ground[0], o.y - this.terrain.height(ground[0], ground[2]), o.z - ground[2]) + 0.3 : 400;
    let id: string | null = null;
    for (const b of this.built.values()) {
      if (b.item.hidden) continue;
      const hit = pickPart(b.layout, { origin: [o.x, o.y, o.z], direction: [d.x, d.y, d.z], maxDistance: best });
      if (hit) {
        best = hit.distance;
        id = b.item.id;
      }
    }
    return id;
  }

  // -------------------------------------------------------------------------------------------
  // Camera

  placeCamera(): void {
    this.pitch = Math.max(0.06, Math.min(1.56, this.pitch));
    this.range = Math.max(1.5, Math.min(120, this.range));
    const limit = GROUND * 0.6;
    this.target.x = Math.max(-limit, Math.min(limit, this.target.x));
    this.target.z = Math.max(-limit, Math.min(limit, this.target.z));
    this.target.y = this.terrain.height(this.target.x, this.target.z) + 0.6;
    const flat = Math.cos(this.pitch) * this.range;
    const [x, z] = [this.target.x + Math.sin(this.yaw) * flat, this.target.z + Math.cos(this.yaw) * flat];
    this.camera.position.set(x, Math.max(this.target.y + Math.sin(this.pitch) * this.range, this.terrain.height(x, z) + 0.4), z);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    this.redraw();
  }

  orbit(dx: number, dy: number): void {
    this.yaw -= dx * 0.006;
    this.pitch += dy * 0.005;
    this.placeCamera();
  }

  shift(dx: number, dy: number): void {
    const k = this.pixel(this.target);
    const across = dx * k;
    const deep = (dy * k) / Math.max(0.35, Math.sin(this.pitch));
    this.target.x -= Math.cos(this.yaw) * across + Math.sin(this.yaw) * deep;
    this.target.z -= -Math.sin(this.yaw) * across + Math.cos(this.yaw) * deep;
    this.placeCamera();
  }

  zoom(factor: number): void {
    this.range *= factor;
    this.placeCamera();
  }

  /** Look at one structure, or at everything. */
  frame(id: string | null, smooth = true): void {
    const box = new THREE.Box3();
    for (const b of this.built.values()) {
      if ((id && b.item.id !== id) || (!id && b.item.hidden) || !b.layout.bounds) continue;
      box.expandByPoint(new THREE.Vector3(...b.layout.bounds.min)).expandByPoint(new THREE.Vector3(...b.layout.bounds.max));
    }
    // What is still being built counts with its outline.
    for (const item of this.project?.items ?? []) {
      if (this.built.has(item.id) || (id ? item.id !== id : item.hidden)) continue;
      for (const [x, y, z] of footprint(item.shape)) box.expandByPoint(new THREE.Vector3(x, y + this.terrain.height(x, z), z));
    }
    if (box.isEmpty()) box.set(new THREE.Vector3(-6, 0, -6), new THREE.Vector3(6, 2, 6));
    const to = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    const narrow = Math.min(1, this.camera.aspect);
    const range = (size * 0.72 + 2.6) / narrow;
    if (!smooth || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.target.copy(to);
      this.range = range;
      this.placeCamera();
    } else this.pan = { from: this.target.clone(), to, range: [this.range, range], start: performance.now() };
  }

  stopPan(): void {
    this.pan = null;
  }

  private stepPan(now: number): void {
    const p = this.pan!;
    const u = Math.min(1, (now - p.start) / 380);
    const e = 1 - (1 - u) ** 4;
    this.target.lerpVectors(p.from, p.to, e);
    this.range = p.range[0] + (p.range[1] - p.range[0]) * e;
    this.placeCamera();
    if (u >= 1) this.pan = null;
  }

  // -------------------------------------------------------------------------------------------

  showOverlay(on: boolean): void {
    this.overlay.visible = on;
    this.redraw();
  }
}

export const makeView = (canvas: HTMLCanvasElement): View => {
  const view = new View(canvas);
  view.setShadows(store.settings.shadows);
  view.setCoarse(store.settings.coarse);
  return view;
};

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The 3D view: ground, light, camera and the structures of the project.

import * as THREE from "three";
import { ScallionError, generate, pickPart, validateShape } from "../../src/index.ts";
import type { FaceShape, Kit, Layout, LineShape, Shape, SpotShape, Terrain, Vec3 } from "../../src/index.ts";
import { usesHeights } from "../../src/project/index.ts";
import { forgetMeshes, trianglesOf, mirror, mirrorFrom, NOTHING, ownPicture } from "./assets.ts";
import { Glide, GLIDE, nearestTurn } from "./camera.ts";
import type { Pose } from "./camera.ts";
import { isSoftware, Pace, rendererName } from "./graphics.ts";
import { addLoad, isFull, loadOf, noLoad } from "./load.ts";
import type { Load } from "./load.ts";
import { RoadNet, curveOf, isRoad } from "./roads.ts";
import { findKit, ready } from "./project.ts";
import type { Item, Project } from "./project.ts";
import { style } from "./look.ts";
import { Picture } from "./picture.ts";
import { Scenery } from "./scenery.ts";
import { store } from "./store.ts";
import { footprint, groundBelow, houseGround, onGround, terrainOf } from "./terrain.ts";

const GROUND = 480;
/** Flat ground goes on beyond that and fades into the haze, so that no edge of it can be seen. */
const HORIZON = 1480;
/** Milliseconds to build at once: when something changes, and in every frame while a project is built. */
const SLICE_NOW = 60;
const SLICE_FRAME = 30;
/** Milliseconds between two pictures while a project is built. */
const PICTURE_PAUSE = 250;
/** Milliseconds without a change until a structure shares its parts with the others again. */
const SETTLE = 500;
/** With more structures than this to build, they are not being dragged but loaded. */
const FEW = 4;
/** Milliseconds without a picture until nothing moves any more. */
const REST = 160;
/** Milliseconds between two shadow pictures while something is dragged on a slow computer. */
const SHADOW_PAUSE = 100;
/** Half the width of the ground that has shadows, in metres. */
const SHADOW_SIZES = [14, 16.9, 20.3, 24.5, 29.5, 35.6, 43, 55, 70, 90, 115, 150];
/** Height above the ground the camera looks at. */
const LOOK = 0.6;
/** What is being drawn and not yet part of the project: its name in the scenery, and its place after everything else. */
const DRAFT = "draft";
const LAST = Number.MAX_SAFE_INTEGER;

export type Built = {
  item: Item;
  kit: Kit;
  terrain: string;
  base: number | undefined;
  /** A road with its junctions. */
  road: LineShape | undefined;
  layout: Layout;
  load: Load;
};

/** Why a structure is not shown: its shape, its kit is unknown, the project is too large, or it waits. */
export type Failure = { why: "shape" | "kit" | "many" | "held"; detail: string };

/** What a structure is built from. */
type Source = Pick<Built, "item" | "kit" | "terrain" | "base" | "road">;

const sameSource = (a: Source, b: Source): boolean => a.road === b.road && a.base === b.base && a.kit === b.kit && a.terrain === b.terrain && a.item.shape === b.item.shape && a.item.params === b.item.params && a.item.seed === b.item.seed;

export type Handle = {
  position: THREE.Vector3;
  kind: "point" | "add" | "opening" | "turn" | "size";
  active?: boolean;
  /** For screen readers and tooltips the editor has its own controls; this is only for dragging. */
  drag: { on: string; index: number };
};

const HANDLE_COLOR = { point: 0xf6f2e4, add: 0x9fc3d6, opening: 0xeab84f, turn: 0xeccb85, size: 0xf6f2e4 };

/** An end stands free, belongs to a junction, or is left out because another road is in the way. */
export type RoadEnd = "free" | "joined" | "lost";

export class View {
  readonly canvas: HTMLCanvasElement;
  readonly built = new Map<string, Built>();
  /** Structures that could not be built, with the reason. */
  readonly failed = new Map<string, Failure>();
  /** Set while a project is built over several frames. */
  progress: { done: number; total: number } | null = null;
  /** Building over several frames goes on, or has ended if `progress` is null. */
  onProgress: () => void = () => {};
  readonly camera = new THREE.PerspectiveCamera(48, 1, 0.15, 1500);
  terrain: Terrain = terrainOf("flat");
  /** Called before every picture. Returns whether something has moved. */
  onFrame: ((seconds: number) => boolean) | null = null;
  /** Called first in every frame, to work through what the pointer did. */
  onInput: ((now: number) => void) | null = null;
  /** Fewer calls are needed for the picture now, because a change has ended. */
  onSettled: () => void = () => {};
  handles: Handle[] = [];

  /** The graphics card is not used: the processor draws everything, slowly. */
  readonly software: boolean;

  readonly target = new THREE.Vector3(0, LOOK, 0);
  yaw = -0.6;
  pitch = 0.62;
  range = 19;
  /** Eye and target set from outside, for pictures. */
  free: number[][] | null = null;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly photo: Picture;
  private unseen = true;
  private trianglesDrawn = 0;
  private readonly scene = new THREE.Scene();
  private readonly sun = new THREE.DirectionalLight();
  private readonly sky = new THREE.HemisphereLight();
  private readonly dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 24), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false }));
  private readonly scenery = new Scenery();
  private readonly overlay = new THREE.Group();
  private readonly guide = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
  private readonly handleMesh: THREE.InstancedMesh;
  private readonly marker: THREE.Mesh;
  private ground: THREE.Mesh | null = null;
  private readonly grid = { value: 0 };
  private readonly haze = { value: 0 };
  private readonly grass: { value: THREE.Texture | null } = { value: null };
  private readonly grassOn = { value: 0 };
  private readonly gridSize = { value: 0.5 };
  /** The road that is being drawn takes a piece from another one. */
  draftHarms = false;
  private draft: { layout: Layout; kit: Kit } | null = null;
  private terrainKind = "";
  private houses = new Map<Shape, number>();
  private readonly net = new RoadNet();
  /** Roads that are shown with a junction they do not have yet. */
  private readonly lent = new Set<string>();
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
  private readonly glide = new Glide({ x: 0, y: LOOK, z: 0, yaw: this.yaw, pitch: this.pitch, range: this.range }, GROUND * 0.6, (x, z) => this.terrain.height(x, z) + LOOK);
  /** A place on the ground that stays at the same place on the screen while the camera moves. */
  private grip: { at: THREE.Vector3; x: number; y: number } | null = null;
  /** The pointer holds the ground, so the grip stays even if nothing moves. */
  private holding = false;
  private hand = { x: 0, y: 0 };
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly pace = new Pace();
  private pixels = 0;
  /** Structures drawn on their own because they are being changed, with the time of the last change. */
  private readonly live = new Map<string, number>();
  private shadows = { stale: true, time: 0, size: 0, light: "" };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.software = isSoftware(rendererName(this.renderer.getContext()));
    this.photo = new Picture(this.renderer);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.sun.shadow.mapSize.set(4096, 4096);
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
    this.scene.add(this.dome, this.scenery.object, this.overlay, this.sun, this.sun.target, this.sky);
    canvas.addEventListener("webglcontextrestored", () => this.redraw(true));
    // A new size empties the canvas, so it is filled again before the page is shown.
    new ResizeObserver(() => {
      this.resize();
      this.draw(performance.now());
    }).observe(canvas);
    this.resize();
    requestAnimationFrame(this.tick);
  }

  // -------------------------------------------------------------------------------------------
  // Drawing on demand

  redraw(shadows = false): void {
    this.dirty = true;
    if (shadows) this.shadows.stale = this.unseen = true;
  }

  private readonly tick = (now: number): void => {
    requestAnimationFrame(this.tick);
    const started = performance.now();
    const gap = now - this.last;
    const seconds = Math.min(0.1, gap / 1000);
    this.last = now;
    if (document.hidden) return;
    this.onInput?.(now);
    if (this.onFrame?.(seconds)) this.dirty = true;
    // The walk has the camera for itself.
    if (this.glide.moving && !this.onFrame) this.follow(seconds);
    if (this.queue.length) this.carryOn();
    // Changes by the pointer reach the picture in a microtask (see Store.notify), so that this comes after them.
    queueMicrotask(() => this.picture(now, gap, started));
  };

  /** Draw if something has changed. */
  private picture(now: number, gap: number, started: number): void {
    this.settle(now);
    if (this.shadows.stale && now - this.shadows.time >= SHADOW_PAUSE) this.dirty = true;
    // A picture of a large project takes a while, so there are few of them while it is built.
    if (this.progress && now - this.lastPicture < PICTURE_PAUSE) return;
    if (!this.dirty) {
      // At rest the picture always has all its pixels.
      if (now - this.lastPicture < REST || !this.pace.rest()) return;
      this.resize();
    }
    const follows = !this.progress && now - this.lastPicture < gap * 1.5;
    this.draw(now);
    if (follows) this.pace.picture(gap, performance.now() - started, now);
  }

  private draw(now: number): void {
    this.dirty = false;
    this.lastPicture = now;
    if (!this.coarse && this.pixels !== this.ratio()) this.resize();
    this.dirty = false;
    this.scenery.flush();
    this.placeSun(now);
    this.placeHandles();
    this.dome.position.copy(this.camera.position);
    // What glass mirrors is taken again when the place looked at has been built.
    if (!this.progress && this.unseen) {
      this.unseen = false;
      this.overlay.visible = false;
      mirror.value = NOTHING;
      mirrorFrom.value.set(this.camera.position.x * 0.5 + this.target.x * 0.5, 3, this.camera.position.z * 0.5 + this.target.z * 0.5);
      this.photo.look(this.scene, mirrorFrom.value);
      mirror.value = this.photo.mirror.texture;
      this.overlay.visible = true;
    }
    this.photo.render(this.scene, this.camera);
    this.trianglesDrawn = this.photo.triangles;
  }

  /** Everything is built and has its surfaces. For pictures. */
  ready(): boolean {
    return !this.progress && !this.queue.length && style.state === "ready" && !!this.project?.items.length;
  }

  cost(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.trianglesDrawn };
  }

  private ratio(): number {
    return this.coarse ? Math.min(1, 300 / this.canvas.clientHeight) : Math.min(2, devicePixelRatio) * this.pace.share;
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: height } = this.canvas;
    if (!w || !height) return;
    this.pixels = this.ratio();
    this.renderer.setPixelRatio(this.pixels);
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

  /** The preview picture has copies of the colours for the day, see src/preview/render.ts. Change both together. */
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
    this.scene.fog = new THREE.FogExp2(day ? 0xb9cbdc : 0xb08a7c, day ? 0.0011 : 0.002);
    this.dome.visible = false;
    this.scene.background = null;
    this.photo.setSky(this.scene, new THREE.Vector3(day ? 44 : -46, day ? 36 : 14, day ? 24 : 26), day);
    this.sun.color.set(day ? 0xffedd2 : 0xffa565);
    this.sun.intensity = day ? 4.9 : 3.4;
    this.scene.environmentIntensity = day ? 0.78 : 0.5;
    this.sky.color.set(day ? 0xdde9ee : 0x9297bd);
    this.sky.groundColor.set(day ? 0x7d7355 : 0x5a4c50);
    this.sky.intensity = 0;
    this.redraw(true);
  }

  /** The haze hides the edge of the ground. From further away it begins behind what is looked at. */
  private clear(): void {
    const { fog } = this.scene;
    if (!(fog instanceof THREE.Fog)) return;
    const day = this.light === "day";
    fog.far = Math.max(day ? 150 : 110, Math.hypot(this.camera.position.y, 150));
    fog.near = Math.min(Math.max(day ? 45 : 24, this.range * 1.2), fog.far - 30);
  }

  /**
   * The shadow picture covers the surroundings of the place looked at. It is only made again when a
   * structure changes or the camera has gone on a good way. It then moves by whole points, so that
   * the edges of the shadows stay where they are.
   */
  private placeSun(now: number): void {
    if (!this.sun.castShadow) {
      this.shadows.stale = false;
      if (this.shadows.light === this.light) return;
    }
    const day = this.light === "day";
    const wanted = Math.max(14, Math.min(150, this.range * 1.1));
    const { shadows } = this;
    let { size } = shadows;
    if (!size || wanted > size * 1.14 || wanted < size / 1.14) size = SHADOW_SIZES.reduce((a, b) => (Math.abs(Math.log(b / wanted)) < Math.abs(Math.log(a / wanted)) ? b : a));
    const { position: middle } = this.sun.target;
    const moved = size !== shadows.size || this.light !== shadows.light || Math.hypot(middle.x - this.target.x, middle.z - this.target.z) > size / 8;
    if (moved) {
      const from = new THREE.Vector3(day ? 44 : -46, day ? 36 : 14, day ? 24 : 26).multiplyScalar(Math.max(1, size / 40));
      const back = from.clone().normalize();
      const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
      const up = back.clone().cross(right);
      const point = (2 * size) / this.sun.shadow.mapSize.x;
      const at = new THREE.Vector3(this.target.x, 0, this.target.z);
      const [a, b, c] = [Math.round(at.dot(right) / point) * point, Math.round(at.dot(up) / point) * point, at.dot(back)];
      middle.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(back, c);
      this.sun.position.copy(middle).add(from);
      const cam = this.sun.shadow.camera;
      Object.assign(cam, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 160 * Math.max(1, size / 40) });
      cam.updateProjectionMatrix();
      this.sun.target.updateMatrixWorld();
      Object.assign(shadows, { size, light: this.light, stale: true });
    }
    // On a slow computer the shadow follows a dragged structure in larger steps. At rest it is always right.
    if (!shadows.stale || (!moved && this.pace.slow && now - shadows.time < SHADOW_PAUSE)) return;
    shadows.stale = false;
    shadows.time = now;
    this.renderer.shadowMap.needsUpdate = true;
  }

  private setTerrain(kind: "flat" | "hills"): void {
    if (kind === this.terrainKind) return;
    this.terrainKind = kind;
    this.terrain = this.scenery.terrain = terrainOf(kind);
    this.ground?.geometry.dispose();
    const cells = kind === "hills" ? GROUND : 1;
    const wide = kind === "hills" ? GROUND : HORIZON;
    this.haze.value = kind === "hills" ? 0 : 1;
    const g = new THREE.PlaneGeometry(wide * 2, wide * 2, cells * (kind === "hills" ? 2 : 1), cells * (kind === "hills" ? 2 : 1)).rotateX(-Math.PI / 2);
    const p = g.getAttribute("position");
    if (kind === "hills") {
      for (let i = 0; i < p.count; i++) p.setY(i, this.terrain.height(p.getX(i), p.getZ(i)));
      g.computeVertexNormals();
    }
    if (!this.ground) {
      const m = new THREE.MeshStandardMaterial({ roughness: 1, color: 0x66703f, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
      m.onBeforeCompile = (shader) => {
        shader.uniforms.gridOn = this.grid;
        shader.uniforms.gridSize = this.gridSize;
        shader.uniforms.haze = this.haze;
        shader.uniforms.grass = this.grass;
        shader.uniforms.grassOn = this.grassOn;
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGround;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position;");
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
            varying vec3 vGround;
            uniform float gridOn;
            uniform float gridSize;
            uniform float haze;
            uniform sampler2D grass;
            uniform float grassOn;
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
            if (grassOn > 0.5) {
              // Two sizes of the same picture, one of them turned: so nobody sees it repeat.
              vec2 g = vGround.xz;
              vec3 near = texture2D(grass, g / 3.4).rgb;
              // The large one only for its tone: sharp, its blades would be as long as an arm.
              vec3 wide = texture2D(grass, vec2(g.x * 0.8 - g.y * 0.6, g.x * 0.6 + g.y * 0.8) / 23.0, 5.0).rgb;
              // The blades near the eye: the picture once more and smaller, measured against its own mean.
              float blades = texture2D(grass, vec2(g.x * 0.6 + g.y * 0.8, g.y * 0.6 - g.x * 0.8) / 1.5).g / max(texture2D(grass, g, 12.0).g, 0.01);
              float broad = patches(g * 0.045) * 0.6 + patches(g * 0.16) * 0.4;
              diffuseColor.rgb = mix(near, wide, 0.3) * mix(1.0, blades, 0.55) * mix(vec3(0.74, 0.82, 0.56), vec3(1.06, 1.0, 0.76), broad);
            }
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.93, 0.8), gridOn * (gridLine(vGround.xz, gridSize) * 0.1 + gridLine(vGround.xz, 5.0) * 0.12));
            // Whoever looks at a place from far outside sees its ground all the same: then the haze begins farther away.
            float off = min(length(cameraPosition.xz), 480.0);
            diffuseColor.a = 1.0 - haze * max(smoothstep(620.0 + off, 1380.0 + off * 0.2, length(vViewPosition)), smoothstep(1000.0, 1440.0, length(vGround.xz)) * smoothstep(100.0, 200.0, off));
            if (diffuseColor.a < 0.02) discard;`,
          );
      };
      this.ground = new THREE.Mesh(g, m);
      this.ground.receiveShadow = true;
      // See-through only far away: it is drawn before paths and glass.
      this.ground.renderOrder = -1;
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

    const roads = this.net.update(project, this.terrain);
    for (const item of project.items) {
      const kit = findKit(project, item.kit);
      if (!kit) {
        this.failed.set(item.id, { why: "kit", detail: item.kit });
        continue;
      }
      const source: Source = { item, kit, terrain: project.terrain, base: this.houses.get(item.shape), road: roads.get(item.id) };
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
    const few = !this.progress && this.queue.length <= FEW;
    do {
      const source = this.queue.shift()!;
      const { item, kit, base, road } = source;
      const old = this.built.get(item.id);
      if (isFull(this.load) && !old) {
        this.failed.set(item.id, { why: "many", detail: "" });
        continue;
      }
      try {
        const layout = generate(ready(kit), road ?? onGround(item.shape, this.terrain, base, usesHeights(kit)), { seed: item.seed, params: item.params, terrain: this.terrain });
        if (old) addLoad(this.load, old.load, -1);
        const built: Built = { ...source, layout, load: loadOf(layout, trianglesOf(layout, kit)) };
        this.built.set(item.id, built);
        addLoad(this.load, built.load);
        // Something that is changed again probably changes once more soon.
        if (old && few) this.live.set(item.id, performance.now());
        else this.live.delete(item.id);
        if (!item.hidden) this.scenery.set(item.id, layout, kit, this.order.get(item.id) ?? 0, this.live.has(item.id));
        this.lent.delete(item.id);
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
    const { id } = b.item;
    const hidden = b.item.hidden === true;
    const order = this.order.get(id) ?? 0;
    if (this.scenery.has(id) !== hidden) {
      if (!hidden) this.scenery.place(id, order);
      return false;
    }
    if (hidden) this.scenery.remove(id);
    else this.scenery.set(id, b.layout, b.kit, order, false);
    this.live.delete(id);
    return true;
  }

  private remove(id: string): void {
    const old = this.built.get(id);
    if (!old) return;
    this.scenery.remove(id);
    this.live.delete(id);
    addLoad(this.load, old.load, -1);
    this.built.delete(id);
  }

  /** Show everything with other meshes. The layouts stay as they are. */
  restyle(): void {
    const free = forgetMeshes();
    this.grass.value = ownPicture("lawn");
    this.grassOn.value = this.grass.value ? 1 : 0;
    for (const id of this.built.keys()) this.scenery.remove(id);
    this.live.clear();
    for (const [id, b] of this.built) {
      addLoad(this.load, b.load, -1);
      b.load = loadOf(b.layout, trianglesOf(b.layout, b.kit));
      addLoad(this.load, b.load);
      if (!b.item.hidden) this.scenery.set(id, b.layout, b.kit, this.order.get(id) ?? 0, false);
    }
    this.lent.clear();
    if (this.draft) {
      this.scenery.remove(DRAFT);
      this.scenery.set(DRAFT, this.draft.layout, this.draft.kit, LAST, true);
    }
    free();
    this.redraw(true);
  }

  /** Structures that have not changed for a while share their parts again. */
  private settle(now: number): void {
    let any = false;
    for (const [id, time] of this.live) {
      if (now - time < SETTLE) continue;
      this.live.delete(id);
      this.scenery.settle(id);
      any = true;
    }
    if (any) this.onSettled();
  }

  /** Whether another road loses a piece only because of this one. */
  harms(id: string): boolean {
    return this.net.harms(id);
  }

  layoutOf(id: string): Layout | null {
    return this.built.get(id)?.layout ?? null;
  }

  /** What became of the start and the end of a road. Only free ones show their own look. */
  roadEnds(id: string): [RoadEnd, RoadEnd] {
    const b = this.built.get(id);
    const joins = b?.road?.joins ?? [];
    const c = b?.road && curveOf(b.road);
    const [before, after] = b?.road?.stretch ?? [0, 0];
    if (!c || c.closed) return ["free", "free"];
    // Entries without a length only carry a message.
    const state = (there: (j: { from: number; to: number }) => boolean): RoadEnd => {
      const found = joins.filter((j) => j.to - j.from > 0.001 && there(j));
      return found.some((j) => j.tight) ? "lost" : found.length ? "joined" : "free";
    };
    return [state((j) => j.from <= 0.001), state((j) => j.to >= c.total + before + after - 0.001)];
  }

  /** The neighbours of a road that is being drawn already show the junction. */
  private lend(changed: ReadonlyMap<string, LineShape>): void {
    for (const id of [...this.lent]) {
      if (changed.has(id)) continue;
      this.lent.delete(id);
      const b = this.built.get(id);
      if (b && !b.item.hidden) this.scenery.set(id, b.layout, b.kit, this.order.get(id) ?? 0, false);
    }
    for (const [id, shape] of changed) {
      const b = this.built.get(id);
      if (!b || b.item.hidden) continue;
      const layout = generate(ready(b.kit), shape, { seed: b.item.seed, params: b.item.params, terrain: this.terrain });
      this.scenery.set(id, layout, b.kit, this.order.get(id) ?? 0, true);
      this.lent.add(id);
    }
  }

  /** Show something that is not yet part of the project. Returns the layout, or null if nothing can be built. */
  showDraft(kit: Kit | null, shape?: Shape, options: { seed?: number; params?: Item["params"] } = {}): Layout | null {
    const old = this.draft;
    this.draft = null;
    this.draftHarms = false;
    let changed: ReadonlyMap<string, LineShape> = new Map();
    if (kit && shape) {
      try {
        let place = onGround(shape, this.terrain, undefined, usesHeights(kit));
        if (isRoad(kit) && this.project && validateShape(shape).ok) {
          const net = this.net.with(this.project, { id: DRAFT, kit, params: options.params ?? {}, shape }, this.terrain);
          place = net.draft;
          changed = net.changed;
          this.draftHarms = net.harms;
        }
        const layout = generate(ready(kit), place, { ...options, terrain: this.terrain });
        // Together with everything else, so that its surfaces already lie where they will stay.
        this.scenery.set(DRAFT, layout, kit, LAST, true);
        this.draft = { layout, kit };
      } catch (e) {
        if (!(e instanceof ScallionError)) throw e;
      }
    }
    if (old && !this.draft) this.scenery.remove(DRAFT);
    this.lend(changed);
    if (old || this.draft) this.redraw(true);
    return this.draft?.layout ?? null;
  }

  /** Numbers for everything visible. */
  counts(): { parts: number; triangles: number; draws: number } {
    let [parts, triangles] = [0, 0];
    for (const b of this.built.values()) {
      if (b.item.hidden) continue;
      parts += b.layout.stats.instances;
      triangles += b.load.triangles;
    }
    return { parts, triangles, draws: this.scenery.draws };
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
    if (this.marker.visible) this.marker.scale.setScalar(this.pixel(this.marker.position) * 12);
    this.handleMesh.visible = this.handles.length > 0;
    if (!this.handles.length) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    this.handleMesh.count = Math.min(1600, this.handles.length);
    this.handles.slice(0, 1600).forEach((handle, i) => {
      const r = this.pixel(handle.position) * (handle.active ? 10 : handle.kind === "add" ? 5 : 7.5);
      this.handleMesh.setMatrixAt(i, m.compose(handle.position, q, new THREE.Vector3(r, r, r)));
      this.handleMesh.setColorAt(i, color.set(handle.active ? 0x2f6d93 : HANDLE_COLOR[handle.kind]));
    });
    for (const attribute of [this.handleMesh.instanceMatrix, this.handleMesh.instanceColor!]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.handleMesh.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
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

  /** Go at once to where `target`, `yaw`, `pitch` and `range` say. */
  placeCamera(): void {
    this.grip = null;
    this.glide.jump({ x: this.target.x, z: this.target.z, yaw: this.yaw, pitch: this.pitch, range: this.range });
    this.show(this.glide.now);
  }

  private show(p: Pose): void {
    this.target.set(p.x, p.y, p.z);
    this.yaw = p.yaw;
    this.pitch = p.pitch;
    this.range = p.range;
    const flat = Math.cos(p.pitch) * p.range;
    const [x, z] = [p.x + Math.sin(p.yaw) * flat, p.z + Math.cos(p.yaw) * flat];
    this.camera.position.set(x, Math.max(p.y + Math.sin(p.pitch) * p.range, this.terrain.height(x, z) + 0.4), z);
    this.camera.lookAt(this.target);
    if (this.free) {
      const [eye, to] = this.free;
      this.camera.position.set(eye[0], eye[1], eye[2]);
      this.camera.lookAt(to[0], to[1], to[2]);
      this.target.set(to[0], 0.6, to[2]);
    }
    // From high up nothing is close to the eye: a near plane farther away leaves enough depth to tell a wall from the timber just in front of it.
    const near = Math.min(2, Math.max(0.15, (this.camera.position.y - 20) * 0.02));
    if (Math.abs(near - this.camera.near) > 0.02 * near) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
    this.clear();
    this.redraw();
  }

  /** One step of a gliding camera. */
  private follow(seconds: number): void {
    this.glide.smooth = !this.calm.matches;
    this.glide.step(seconds);
    this.show(this.glide.now);
    if (this.grip) this.keepGrip();
    if (!this.glide.moving && !this.holding) this.grip = null;
  }

  /** Move the camera so that the gripped place is where it belongs on the screen. */
  private keepGrip(): boolean {
    const grip = this.grip!;
    // On hills the lowest height of the camera can change on the way, so look a few times.
    for (let i = 0; i < 4; i++) {
      const { origin: o, direction: d } = this.ray(grip.x, grip.y);
      const far = (grip.at.y - o.y) / d.y;
      // Near the horizon a pixel is many metres wide.
      if (!(d.y < 0) || !(far > 0) || far > Math.max(60, this.range * 8)) return false;
      const [x, z] = [grip.at.x - o.x - d.x * far, grip.at.z - o.z - d.z * far];
      if (Math.hypot(x, z) < this.range * 1e-4) break;
      const [beforeX, beforeZ, moving] = [this.target.x, this.target.z, this.glide.moving];
      this.glide.push({ x, z });
      this.show(this.glide.now);
      if (this.target.x === beforeX && this.target.z === beforeZ) {
        // The edge of the world is reached.
        this.glide.moving = moving;
        break;
      }
    }
    return true;
  }

  /** The place on the ground under the pointer. Far away it is brought closer, or the camera would fly off. */
  private gripAt(x: number, y: number): void {
    const at = this.groundAt(x, y);
    this.grip = null;
    if (!at) return;
    const place = new THREE.Vector3(at[0], this.terrain.height(at[0], at[2]), at[2]);
    const away = Math.hypot(place.x - this.target.x, place.z - this.target.z);
    if (away > this.range * 2) {
      const share = (this.range * 2) / away;
      place.x = this.target.x + (place.x - this.target.x) * share;
      place.z = this.target.z + (place.z - this.target.z) * share;
      place.y = this.terrain.height(place.x, place.z);
      const rect = this.canvas.getBoundingClientRect();
      const on = place.clone().project(this.camera);
      [x, y] = [rect.left + ((on.x + 1) / 2) * rect.width, rect.top + ((1 - on.y) / 2) * rect.height];
    }
    this.grip = { at: place, x, y };
  }

  /** Turn the view with the hand, in pixels. */
  orbit(dx: number, dy: number): void {
    this.glide.push({ yaw: -dx * 0.006, pitch: dy * 0.005 });
    this.show(this.glide.now);
    this.glide.track(performance.now());
  }

  private across(dx: number, dy: number): { x: number; z: number } {
    const k = this.pixel(this.target);
    const across = dx * k;
    const deep = (dy * k) / Math.max(0.35, Math.sin(this.pitch));
    return { x: -Math.cos(this.yaw) * across - Math.sin(this.yaw) * deep, z: Math.sin(this.yaw) * across - Math.cos(this.yaw) * deep };
  }

  /** Move the view at once, in pixels. */
  shift(dx: number, dy: number): void {
    this.grip = null;
    this.glide.push(this.across(dx, dy));
    this.show(this.glide.now);
  }

  /** Glide sideways, in pixels. */
  slide(dx: number, dy: number): void {
    this.grip = null;
    const { x, z } = this.across(dx, dy);
    this.glide.aim({ x: this.glide.goal.x + x, z: this.glide.goal.z + z }, GLIDE.key);
  }

  /** Take hold of the ground at a place on the screen, to drag it from there. */
  grab(x: number, y: number): void {
    this.stopPan();
    this.gripAt(x, y);
    // Beyond the point where the ground can be held, the view moves along by pixels.
    if (this.grip && Math.hypot(this.grip.x - x, this.grip.y - y) > 1) this.grip = null;
    this.holding = this.grip !== null;
    this.hand = { x, y };
    this.glide.track(performance.now());
  }

  /** Drag the ground to another place on the screen. Two fingers also turn and zoom around it. */
  drag(x: number, y: number, zoom = 1, turn = 0): void {
    if (zoom !== 1 || turn) {
      this.glide.push({ range: zoom, yaw: turn });
      this.show(this.glide.now);
    }
    if (this.grip) Object.assign(this.grip, { x, y });
    if (!this.grip || !this.keepGrip()) {
      this.holding = false;
      this.shift(x - this.hand.x, y - this.hand.y);
    }
    this.hand = { x, y };
    this.glide.track(performance.now());
  }

  /** The hand lets go of the view, which runs out a little. */
  release(): void {
    this.holding = false;
    this.grip = null;
    this.glide.smooth = !this.calm.matches;
    this.glide.release(performance.now());
  }

  /** Glide closer or further away, towards a place on the screen or the middle. */
  zoom(factor: number, at?: { x: number; y: number }, seconds = GLIDE.key): void {
    const { now, goal } = this.glide;
    if (at && !this.holding) {
      // The same place as before still is under the pointer.
      if (!this.grip || Math.hypot(this.grip.x - at.x, this.grip.y - at.y) > 0.5) this.gripAt(at.x, at.y);
      this.glide.aim({ x: now.x, z: now.z }, seconds);
    } else if (!at) this.grip = null;
    this.glide.aim({ range: goal.range * factor }, seconds);
  }

  /** Glide to another direction. */
  look(yaw: number, pitch: number): void {
    this.grip = null;
    this.glide.aim({ yaw: nearestTurn(yaw, this.glide.now.yaw), pitch }, GLIDE.view);
  }

  /** The direction the camera is going to have. */
  get heading(): { yaw: number; pitch: number } {
    return { yaw: this.glide.goal.yaw, pitch: this.glide.goal.pitch };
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
    this.grip = null;
    if (!smooth) {
      this.target.copy(to);
      this.range = range;
      this.placeCamera();
    } else this.glide.aim({ x: to.x, z: to.z, range }, GLIDE.view);
  }

  /** Show at least this much, from further away. */
  widen(range: number): void {
    if (this.glide.goal.range < range) this.glide.aim({ range }, GLIDE.view);
  }

  /** Stop where the camera is. */
  stopPan(): void {
    this.grip = null;
    this.holding = false;
    this.glide.stop();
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

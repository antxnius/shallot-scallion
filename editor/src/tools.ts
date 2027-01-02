// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// What the pointer does in the 3D view: drawing, selecting, moving points, openings and the camera.

import * as THREE from "three";
import { sampleCurve } from "../../src/core/curve.ts";
import { defaultParams } from "../../src/index.ts";
import type { AreaShape, FaceOpening, FaceShape, Kit, Layout, LineOpening, LineShape, Params, Shape, SpotShape, Vec3 } from "../../src/index.ts";
import { wheelZoom } from "./camera.ts";
import { setTouch, t } from "./i18n.ts";
import type { Key } from "./i18n.ts";
import { findKit, makeItem, MAX_ITEMS, newSeed, ready } from "./project.ts";
import type { Item, Project } from "./project.ts";
import { aroundHere, between, carried, curveOf, dock, dockSelf, endOf, follow, isLoop, isRoad, nextParams, pulledBack, retune, roadShape, withPoint, withoutPoint } from "./roads.ts";
import { findHouses, houseOver, houseSeen, isRoof, roofFor, roofParams } from "./roof.ts";
import type { House } from "./roof.ts";
import { angleOf, distance, insideArea, measureOf, moveShape, nearestOn, rectangle, roomBeside, sampleShape, turnPlace, turnShape, wallBetween } from "./shapes.ts";
import { store } from "./store.ts";
import type { Focus } from "./store.ts";
import { directionOf, faceEnd, footprint, groundBelow, spotPoint } from "./terrain.ts";
import type { Handle, View } from "./view.ts";

export type OpeningKind = "gate" | "gap" | "door" | "window";

export type Mode =
  | { type: "select" }
  | { type: "draw"; kit: Kit; params: Params; seed: number; points: Vec3[]; how: "rectangle" | "polygon"; angle: number }
  | { type: "opening"; kind: OpeningKind }
  | { type: "hole"; start: Vec3 | null }
  | { type: "walk" };

/** The layout with the panels below the view, and devices without keys. */
const small = matchMedia("(max-width: 899px)");
const touch = matchMedia("(hover: none) and (pointer: coarse)");
setTouch(() => touch.matches);

/** A road that is not shown as it was drawn. */
const troubleOf = (layout: Layout | null): Key | null => (layout?.warnings.some((w) => w.code === "road-tight") ? "w_road" : layout?.warnings.some((w) => w.code === "sharp-corner") ? "w_corner" : layout?.warnings.some((w) => w.code === "road-turn") ? "w_turn" : null);

const SELECT: Mode = { type: "select" };
const BLUE = 0x9fd0ea;
const YELLOW = 0xf2c25c;
/** The drawn points of a road, which runs past them in bends. */
const PALE = 0x8fa3ad;
const cm = (v: number): number => Math.round(v * 100) / 100 || 0;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

type Press = {
  id: number;
  x: number;
  y: number;
  moved: boolean;
  touch: boolean;
  /** What a drag does. */
  action: "camera" | "pan" | "handle" | "move" | "draw";
  handle?: Handle;
  item?: Item;
  start?: Vec3 | null;
  /** The project when it began, and the roads that have come along since. */
  before?: Project;
  focus?: Focus;
  along?: Set<string>;
};

/** Give a structure a new shape. Ends of roads that lie on it come along, in the same undo step. */
export function setShape(id: string, next: Shape, key = "", map?: (x: number, z: number) => [number, number], params?: (p: Params) => Params): boolean {
  const old = store.project.items.find((i) => i.id === id)?.shape;
  const shapes = follow(store.project, id, old ? retune(old, next) : next, map);
  return store.update((p) => ({ ...p, items: p.items.map((i) => (shapes.has(i.id) ? { ...i, shape: shapes.get(i.id)!, ...(params && i.id === id ? { params: params(i.params) } : {}) } : i)) }), key && `${id}:${key}`);
}

export class Tools {
  mode: Mode = SELECT;
  /** Length or size of what is being drawn, for the hint line. */
  measure: { value: number; unit: "m" | "m²" } | null = null;
  onMessage: (key: Key, values?: Record<string, number>) => void = () => {};
  /** A whole structure was deleted right after its last opening or hole. */
  onGone: () => void = () => {};
  private cleared: Project | null = null;
  onFinished: (items: number) => void = () => {};

  private readonly view: View;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private press: Press | null = null;
  private pinch: { x: number; y: number; size: number; angle: number } | null = null;
  private cursor: Vec3 | null = null;
  private pending: { x: number; y: number } | null = null;
  private free = false;
  /** The pointer is on another road, which the one being drawn will join. */
  private docked = false;
  /** After a step back the picture ends at the last point, not at the pointer, until that moves. */
  private resting = false;
  /** Points taken back while drawing, the last one first to return. */
  private undone: Vec3[] = [];
  /** What is wrong with the road being drawn. */
  private trouble: Key | null = null;
  /** Settings of the last road, for the next one. */
  private lastRoad: Params | null = null;
  /** The house the drawn roof sits on, and by how many quarters it is turned there. */
  private house: House | null = null;
  private quarter = 0;
  private known: { items: readonly Item[]; terrain: View["terrain"]; houses: House[] } | null = null;
  /** Milliseconds the last preview took, and when. Heavy previews are made less often. */
  private cost = 0;
  private drawnAt = 0;

  constructor(view: View) {
    this.view = view;
    view.onInput = (now) => this.step(now);
    const c = view.canvas;
    c.addEventListener("pointerdown", (e) => this.down(e));
    c.addEventListener("pointermove", (e) => this.move(e));
    c.addEventListener("pointerup", (e) => this.up(e));
    c.addEventListener("pointercancel", (e) => this.cancel(e));
    c.addEventListener("pointerleave", () => {
      if (!this.press && this.mode.type !== "walk") this.hover(null);
    });
    c.addEventListener("contextmenu", (e) => e.preventDefault());
    c.addEventListener(
      "wheel",
      (e) => {
        if (this.mode.type === "walk") return;
        e.preventDefault();
        const { factor, glide } = wheelZoom(e);
        view.zoom(factor, { x: e.clientX, y: e.clientY }, glide);
      },
      { passive: false },
    );
  }

  // -------------------------------------------------------------------------------------------
  // Modes

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.press = null;
    this.measure = null;
    this.house = null;
    this.undone = [];
    this.resting = false;
    this.trouble = null;
    this.view.showDraft(null);
    this.view.setMarker(null);
    this.refresh();
    store.notify();
  }

  select(): void {
    if (this.mode.type !== "select") this.setMode(SELECT);
  }

  draw(kit: Kit, like: Params | null = this.lastRoad): void {
    this.keep();
    // Roads are long. In an empty project more of the ground has to be seen for the first one.
    if (isRoad(kit) && !store.project.items.length) this.view.widen(45);
    store.select(null);
    this.cursor = null;
    this.quarter = 0;
    this.setMode({ type: "draw", kit, params: isRoad(kit) ? nextParams(kit, like) : defaultParams(ready(kit).kit), seed: newSeed(), points: [], how: "rectangle", angle: 0 });
  }

  opening(kind: OpeningKind): void {
    this.setMode({ type: "opening", kind });
  }

  hole(): void {
    this.setMode({ type: "hole", start: null });
  }

  /** What has been drawn so far stays when another tool is chosen. */
  private keep(): void {
    if (this.mode.type === "draw" && this.canFinish) this.finish();
  }

  walk(): void {
    this.keep();
    store.select(null);
    this.setMode({ type: "walk" });
    this.view.setHandles([]);
    this.view.setGuides([]);
  }

  how(how: "rectangle" | "polygon"): void {
    if (this.mode.type !== "draw") return;
    this.undone = [];
    this.mode = { ...this.mode, how, points: [] };
    this.preview();
    store.notify();
  }

  /** Stop dragging and put everything back. Returns false if nothing is being dragged. */
  private abort(): boolean {
    const p = this.press;
    if (!p?.moved || (p.action !== "handle" && p.action !== "move" && p.action !== "draw")) return false;
    this.press = null;
    this.pending = null;
    this.view.setMarker(null);
    if (p.before) store.drop(p.before, p.focus ?? null);
    this.refresh();
    return true;
  }

  /** Escape: first let go of what is being dragged, then drop what is half drawn, then leave the tool, then the selection. */
  escape(): void {
    if (this.abort()) return;
    const m = this.mode;
    if (m.type === "draw" && m.points.length) {
      this.undone.push(...[...m.points].reverse());
      this.mode = { ...m, points: [] };
      this.preview();
      store.notify();
    } else if (m.type !== "select") this.select();
    else if (store.focus) store.select(store.selected);
    else store.select(null);
  }

  /** Take back the last point that was set. */
  back(): void {
    if (this.mode.type !== "draw" || !this.mode.points.length) return;
    this.undone.push(this.mode.points.at(-1)!);
    this.mode = { ...this.mode, points: this.mode.points.slice(0, -1) };
    this.resting = true;
    this.preview();
    store.notify();
  }

  /** While something is being drawn, undo and redo go through its points, otherwise through the project. */
  get canUndo(): boolean {
    return this.drawing || store.canUndo;
  }

  get canRedo(): boolean {
    return this.undone.length > 0 || (!this.drawing && store.canRedo);
  }

  private get drawing(): boolean {
    return this.mode.type === "draw" && this.mode.points.length > 0;
  }

  undo(): void {
    if (this.abort()) return;
    if (this.drawing) return this.back();
    this.undone = [];
    store.undo();
  }

  redo(): void {
    const m = this.mode;
    const p = m.type === "draw" ? this.undone.pop() : undefined;
    if (p && m.type === "draw") {
      this.mode = { ...m, points: [...m.points, p] };
      this.resting = true;
      this.preview();
      store.notify();
    } else if (!this.drawing) store.redo();
  }

  get canFinish(): boolean {
    const m = this.mode;
    if (m.type !== "draw") return false;
    if (m.kit.shape === "line") return m.points.length >= 2;
    return m.kit.shape === "area" && m.how === "polygon" && m.points.length >= 3;
  }

  /** Keep what has been drawn. */
  finish(closed = false): void {
    const m = this.mode;
    if (m.type !== "draw") return;
    if (this.canFinish) {
      if (isRoad(m.kit)) this.add(roadShape(m.points, closed));
      else if (m.kit.shape === "line") this.add({ type: "line", points: m.points, ...(closed ? { closed: true } : {}) });
      else this.add({ type: "area", points: m.points });
    } else if (!m.points.length || m.kit.shape === "face") this.select();
    else this.onMessage("needMorePoints");
  }

  private add(shape: Shape, params?: Params): void {
    const m = this.mode;
    if (m.type !== "draw") return;
    if (store.project.items.length >= MAX_ITEMS) {
      this.onMessage("tooMany", { n: MAX_ITEMS });
      return;
    }
    const item = makeItem(m.kit, shape, m.seed, params ?? m.params);
    if (!store.update((p) => ({ ...p, items: [...p.items, item] }))) return;
    store.selected = item.id;
    if (isRoad(m.kit)) this.lastRoad = item.params;
    // A house gets one roof, so a second click must not put another one into it.
    if (this.house) this.setMode(SELECT);
    else if (shape.type === "spot") {
      // Spots are often placed several times in a row.
      this.mode = { ...m, seed: newSeed() };
      this.preview();
    } else if (shape.type === "face") {
      const [x, z] = faceEnd(shape);
      this.mode = { ...m, points: [[cm(x), 0, cm(z)]], seed: newSeed() };
      this.preview();
    } else this.setMode(SELECT);
    store.notify();
    this.onFinished(store.project.items.length);
  }

  /** Place a ready-made example at the middle of the view, without drawing. Also works by keyboard. */
  placeSample(): void {
    const m = this.mode;
    if (m.type !== "draw") return;
    const { x, z } = this.view.target;
    this.house = isRoof(m.kit) ? houseOver(this.houses(), x, z) : null;
    if (this.house) {
      this.addRoof(m.kit, m.params, this.house);
      this.select();
      return;
    }
    const shape = sampleShape(m.kit, Math.round(x * 2) / 2, Math.round(z * 2) / 2);
    const [dx, dz] = shape.type === "line" && isRoad(m.kit) ? aroundHere(store.project, m.kit.id, m.params, shape) : [0, 0];
    this.add(shape.type === "spot" ? { ...shape, angle: m.angle } : moveShape(shape, dx, dz));
    this.select();
  }

  turn(degrees: number): void {
    const m = this.mode;
    if (m.type === "draw" && m.kit.shape === "spot") {
      // On a house only quarter turns fit.
      if (this.house) this.quarter = (this.quarter + Math.sign(degrees) + 4) % 4;
      else this.mode = { ...m, angle: (m.angle + degrees + 360) % 360 };
      this.preview();
      store.notify();
    } else if (store.item) setShape(store.item.id, turnShape(store.item.shape, degrees), "turn", turnPlace(store.item.shape, degrees));
  }

  // -------------------------------------------------------------------------------------------
  // Roofs on houses

  private houses(): House[] {
    const { project } = store;
    const { terrain } = this.view;
    if (this.known?.items !== project.items || this.known.terrain !== terrain) {
      this.known = { items: project.items, terrain, houses: findHouses(project.items, (id) => findKit(project, id), terrain) };
    }
    return this.known.houses;
  }

  /** The house under the pointer. What counts is what is seen there, not the ground behind it. */
  private houseAt(x: number, y: number, ground: Vec3 | null): House | null {
    const { origin: o, direction: d } = this.view.ray(x, y);
    const far = ground ? o.distanceTo(this.place(ground, 0)) + 0.01 : Infinity;
    return houseSeen(this.houses(), o, d, far);
  }

  private roofOn(kit: Kit, house: House): SpotShape {
    return roofFor(kit, house, store.project.items.map((i) => i.shape), this.view.terrain, this.quarter);
  }

  private addRoof(kit: Kit, params: Params, house: House): void {
    this.add(this.roofOn(kit, house), roofParams(kit, house, params));
  }

  // -------------------------------------------------------------------------------------------
  // Snapping

  private snapPoints(except: string | null): [number, number][] {
    const out: [number, number][] = [];
    for (const item of store.project.items) {
      if (item.hidden || item.id === except) continue;
      const s = item.shape;
      // The corners of a road do not even lie on it.
      if (s.type === "line" && s.bends) {
        if (!isLoop(s)) for (const p of [s.points[0], s.points[s.points.length - 1]]) out.push([p[0], p[2]]);
      } else if (s.type === "line" || s.type === "area") for (const p of s.points) out.push([p[0], p[2]]);
      else for (const p of footprint(s)) out.push([p[0], p[2]]);
      if (out.length > 4000) break;
    }
    return out;
  }

  /** Bring a place on the ground to the nearest end, angle or grid point. Alt switches this off. */
  private snap(p: Vec3, from: Vec3 | null, except: string | null = null, own: Vec3[] = [], road: "end" | "middle" | null = null, self: ((even: Vec3, reach: number) => { x: number; z: number } | null) | null = null, still: ReadonlySet<string> = new Set()): Vec3 {
    const { snap } = store.settings;
    this.view.setMarker(null);
    this.docked = false;
    if (this.free) return [cm(p[0]), 0, cm(p[2])];
    const reach = clamp(this.view.pixel(new THREE.Vector3(p[0], this.view.terrain.height(p[0], p[2]), p[2])) * 14, 0.1, 1.5);
    if (snap.ends || own.length) {
      let best: [number, number] | null = null;
      let near = reach;
      for (const q of snap.ends && !road ? this.snapPoints(except) : []) {
        const d = distance(p[0], p[2], q[0], q[1]);
        if (d < near) {
          near = d;
          best = q;
        }
      }
      // The first point went to the grid itself, so clicking the same spot again must find it.
      if (!best && snap.grid) near = Math.max(reach, snap.gridSize * 0.72);
      // Roads are wide, and a last piece of a few steps would only be a crooked end.
      if (road) near = Math.max(near, 1.5);
      for (const o of own) {
        const d = distance(p[0], p[2], o[0], o[2]);
        if (d < near) {
          near = d;
          best = [o[0], o[2]];
        }
      }
      if (best) {
        this.view.setMarker(best[0], best[1]);
        return [cm(best[0]), 0, cm(best[1])];
      }
    }
    const even = this.even(p, from);
    const to = road === "end" && snap.ends ? (dock(store.project, p, even, reach, still) ?? self?.(even, reach) ?? null) : null;
    if (!to) return even;
    this.docked = true;
    this.view.setMarker(to.x, to.z);
    return [to.x, 0, to.z];
  }

  /** The nearest place on the grid or at an even angle. */
  private even(p: Vec3, from: Vec3 | null): Vec3 {
    const { snap } = store.settings;
    const grid = (v: number): number => (snap.grid ? Math.round(v / snap.gridSize) * snap.gridSize : v);
    if (snap.angle && from) {
      const l = distance(from[0], from[2], p[0], p[2]);
      const angle = angleOf(from[0], from[2], p[0], p[2]);
      const nearest = Math.round(angle / 15) * 15;
      // Close enough in degrees, and never far from where the pointer is.
      if (l > 0.3 && Math.abs(angle - nearest) < 4 && (Math.abs(angle - nearest) * Math.PI * l) / 180 < 0.45) {
        const [dx, dz] = directionOf(nearest % 360);
        const length = Math.max(snap.grid ? snap.gridSize : 0.1, grid(l));
        return [cm(from[0] + dx * length), 0, cm(from[2] + dz * length)];
      }
    }
    return [cm(grid(p[0])), 0, cm(grid(p[2]))];
  }

  // -------------------------------------------------------------------------------------------
  // Pointer

  private down(e: PointerEvent): void {
    if (this.mode.type === "walk") return;
    // A movement from before the press is no drag.
    this.pending = null;
    this.view.stopPan();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      this.view.canvas.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone.
    }
    if (this.pointers.size === 2) {
      // A second finger always moves the camera.
      if (this.press?.moved && (this.press.action === "handle" || this.press.action === "move")) store.seal();
      this.press = null;
      this.pinch = this.pinchState();
      this.view.grab(this.pinch.x, this.pinch.y);
      this.view.setMarker(null);
      return;
    }
    if (this.pointers.size > 2) return;
    this.free = e.altKey;
    const touch = e.pointerType === "touch";
    const base = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, touch };
    if (e.button === 1 || (e.button === 2 && e.shiftKey)) this.press = { ...base, action: "pan" };
    else if (e.button === 2) this.press = { ...base, action: "camera" };
    else if (this.mode.type !== "select") {
      this.press = { ...base, action: "draw", start: null };
      this.hover(e);
      this.press.start = this.cursor;
    } else {
      const handle = this.view.handleAt(e.clientX, e.clientY, touch ? 30 : 16);
      const item = store.item ?? undefined;
      if (handle && item) this.press = { ...base, action: "handle", handle, item, before: store.project, focus: store.focus };
      else {
        const hit = item ? this.view.pick(e.clientX, e.clientY) : null;
        const start = this.view.groundAt(e.clientX, e.clientY);
        this.press = item && hit === item.id && start ? { ...base, action: "move", item, start, before: store.project, focus: store.focus } : { ...base, action: "camera" };
      }
    }
  }

  private move(e: PointerEvent): void {
    if (this.mode.type === "walk") return;
    this.free = e.altKey;
    const known = this.pointers.get(e.pointerId);
    const before = known ? { ...known } : null;
    if (known) {
      known.x = e.clientX;
      known.y = e.clientY;
    }
    if (this.pinch && this.pointers.size >= 2) {
      const now = this.pinchState();
      let turn = now.angle - this.pinch.angle;
      if (turn > Math.PI) turn -= 2 * Math.PI;
      if (turn < -Math.PI) turn += 2 * Math.PI;
      this.view.drag(now.x, now.y, this.pinch.size / now.size, turn);
      this.pinch = now;
      return;
    }
    const p = this.press;
    if (!p) {
      if (e.pointerType !== "touch") this.later(e.clientX, e.clientY);
      return;
    }
    if (p.id !== e.pointerId) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < (p.touch ? 10 : 4)) return;
    if (!p.moved && p.action === "pan") this.view.grab(p.x, p.y);
    p.moved = true;
    if (p.action === "camera" && before) this.view.orbit(e.clientX - before.x, e.clientY - before.y);
    else if (p.action === "pan") this.view.drag(e.clientX, e.clientY);
    else this.later(e.clientX, e.clientY);
  }

  /** Handle pointer movements at most once per picture, slower if the preview is heavy. */
  private later(x: number, y: number): void {
    this.pending = { x, y };
  }

  private step(now: number): void {
    if (!this.pending || (this.cost > 24 && now - this.drawnAt < this.cost * 2)) return;
    this.flush();
  }

  private flush(): void {
    const at = this.pending;
    this.pending = null;
    if (!at) return;
    const started = performance.now();
    const p = this.press;
    if (p?.action === "handle") this.dragHandle(p, at.x, at.y);
    else if (p?.action === "move") this.dragItem(p, at.x, at.y);
    else this.hover({ clientX: at.x, clientY: at.y });
    // The structures are built in a microtask that was asked for before this one (see Store.notify).
    queueMicrotask(() => {
      this.drawnAt = performance.now();
      this.cost = this.drawnAt - started;
    });
  }

  private up(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) {
        this.pinch = null;
        this.view.release();
      }
      return;
    }
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    this.flush();
    this.press = null;
    this.free = e.altKey;
    if (p.action === "handle" || p.action === "move") {
      this.view.setMarker(null);
      if (p.moved) store.seal();
      else if (p.handle) this.clickHandle(p.handle);
      else store.select(store.selected);
      return;
    }
    if (p.moved && (p.action === "camera" || p.action === "pan")) {
      this.view.release();
      return;
    }
    if (p.action === "camera") {
      if (this.mode.type !== "select") {
        this.canFinish ? this.finish() : this.escape();
        return;
      }
      if (e.button === 0) store.select(this.view.pick(e.clientX, e.clientY));
      return;
    }
    if (p.action === "draw") {
      this.hover(e);
      if (this.mode.type === "draw") this.drawUp(p);
      else if (this.mode.type === "opening") this.placeOpening(e.clientX, e.clientY);
      else if (this.mode.type === "hole") this.holeUp(p);
      if (p.touch && this.mode.type === "draw" && this.mode.kit.shape !== "line") this.hover(null);
    }
  }

  private cancel(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.press?.id === e.pointerId) {
      if (this.press.before) store.seal();
      this.press = null;
    }
    this.view.stopPan();
    this.view.setMarker(null);
  }

  private pinchState(): { x: number; y: number; size: number; angle: number } {
    const [a, b] = [...this.pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), angle: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  // -------------------------------------------------------------------------------------------
  // Drawing

  private hover(at: { clientX: number; clientY: number } | null): void {
    const m = this.mode;
    if (m.type === "select" || m.type === "walk") {
      if (at) this.view.canvas.style.cursor = this.view.handleAt(at.clientX, at.clientY, 16) ? "grab" : "";
      return;
    }
    if (m.type === "opening") {
      this.showOpening(at ? this.openingAt(at.clientX, at.clientY, m.kind) : null);
      return;
    }
    const ground = at ? this.view.groundAt(at.clientX, at.clientY) : null;
    if (m.type === "hole") {
      this.cursor = ground ? this.snap(ground, null) : null;
      this.showHole();
      return;
    }
    const house = at && !this.free && isRoof(m.kit) ? this.houseAt(at.clientX, at.clientY, ground) : null;
    if (house || this.house) {
      const same = house === this.house;
      this.house = house;
      this.cursor = house ? [cm(house.x), 0, cm(house.z)] : null;
      this.view.setMarker(null);
      if (same) return;
      if (house) return this.preview();
    }
    const from = m.kit.shape === "line" || m.kit.shape === "face" || m.how === "polygon" ? (m.points.at(-1) ?? null) : null;
    const before = this.cursor;
    this.cursor = ground ? this.snap(ground, from, null, isRoad(m.kit) ? [...m.points.slice(0, 1), ...m.points.slice(-1)] : m.points.slice(0, m.kit.shape === "face" ? 0 : 1), isRoad(m.kit) ? "end" : null, ground && ((even, reach) => dockSelf(m.kit, m.params, m.points, false, ground, even, reach))) : null;
    const rested = this.resting;
    this.resting = false;
    // On the grid the pointer often moves without anything changing.
    if (rested || !before || !this.cursor || before[0] !== this.cursor[0] || before[2] !== this.cursor[2]) this.preview();
  }

  private isSame(a: Vec3 | undefined | null, b: Vec3 | null): boolean {
    return !!a && !!b && distance(a[0], a[2], b[0], b[2]) < 0.05;
  }

  private drawUp(p: Press): void {
    const m = this.mode;
    const at = this.cursor;
    if (m.type !== "draw" || !at) return;
    const start = p.moved && p.start && !this.isSame(p.start, at) ? p.start : null;
    const { shape } = m.kit;
    if (this.house) {
      this.addRoof(m.kit, m.params, this.house);
      return;
    }
    if (shape === "spot") {
      this.add(this.spotAt(m.kit, at, m.angle));
      return;
    }
    let points = m.points;
    // Pulling starts where the pointer went down, if nothing has been drawn yet.
    if (!points.length && start) points = [start];
    const last = points.at(-1);
    if (shape === "face") {
      if (last && !this.isSame(last, at)) this.add(wallBetween(last, at, m.kit.defaultSize?.[1] ?? 2.4));
      else if (last) this.select();
      else this.setPoints([at]);
      return;
    }
    if (shape === "area" && m.how === "rectangle") {
      if (last && Math.abs(last[0] - at[0]) > 0.1 && Math.abs(last[2] - at[2]) > 0.1) this.add({ type: "area", points: rectangle(last, at) });
      else if (!last) this.setPoints([at]);
      return;
    }
    if (this.isSame(last, at)) {
      if (this.canFinish) this.finish();
      return;
    }
    if (points.length >= 3 && this.isSame(points[0], at)) {
      this.finish(true);
      return;
    }
    if (points.length >= 200) return this.onMessage("tooManyPoints");
    this.setPoints([...points, at]);
    // A road that has reached another one is finished.
    if (points.length && this.docked) this.finish();
  }

  private setPoints(points: Vec3[]): void {
    if (this.mode.type !== "draw") return;
    this.undone = [];
    this.mode = { ...this.mode, points };
    this.preview();
    store.notify();
  }

  private spotAt(kit: Kit, at: Vec3, angle: number): SpotShape {
    return { ...(sampleShape(kit, at[0], at[2]) as SpotShape), angle };
  }

  private preview(): void {
    const m = this.mode;
    if (m.type !== "draw") return;
    const at = this.resting && m.points.length ? null : this.cursor;
    const points = at && !this.isSame(m.points.at(-1), at) ? [...m.points, at] : m.points;
    let shape: Shape | null = null;
    let path = points;
    const { house } = this;
    if (house) shape = this.roofOn(m.kit, house);
    else if (m.kit.shape === "spot") shape = at ? this.spotAt(m.kit, at, m.angle) : null;
    else if (m.kit.shape === "face") shape = m.points.length && at && !this.isSame(m.points[0], at) ? wallBetween(m.points[0], at, m.kit.defaultSize?.[1] ?? 2.4) : null;
    else if (m.kit.shape === "line") {
      const closing = m.points.length >= 3 && this.isSame(m.points[0], at);
      if (points.length >= 2 && isRoad(m.kit)) shape = roadShape(closing ? m.points : points, closing);
      else if (points.length >= 2) shape = closing ? { type: "line", points: m.points, closed: true } : { type: "line", points };
    } else if (m.how === "rectangle") {
      if (m.points.length && at && Math.abs(m.points[0][0] - at[0]) > 0.1 && Math.abs(m.points[0][2] - at[2]) > 0.1) {
        path = rectangle(m.points[0], at);
        shape = { type: "area", points: path };
        path = [...path, path[0]];
      }
    } else if (points.length >= 3) shape = { type: "area", points };
    // The draft is put on its own ground, but the house may stand on a lower one.
    const draft = house && shape?.type === "spot" ? { ...shape, position: [shape.position[0], house.top - groundBelow(shape, this.view.terrain), shape.position[2]] as Vec3 } : shape;
    const layout = this.view.showDraft(draft ? m.kit : null, draft ?? undefined, { seed: m.seed, params: house ? roofParams(m.kit, house, m.params) : m.params });
    const measure = shape && layout ? measureOf(shape) : null;
    const trouble = isRoad(m.kit) ? (troubleOf(layout) ?? (this.view.draftHarms ? "w_roadOther" : null)) : null;
    if (measure?.value !== this.measure?.value || trouble !== this.trouble) {
      this.trouble = trouble;
      this.measure = measure;
      store.notify();
    }
    this.view.setGuides(shape?.type === "spot" || shape?.type === "face" ? this.view.outline(shape, BLUE) : shape?.type === "line" && shape.bends ? this.roadGuides(shape) : path.length > 1 ? [{ points: path, color: BLUE }] : []);
    this.view.setHandles([...m.points, ...(at && !house ? [at] : [])].map((p, i) => ({ position: this.place(p), kind: "point", active: i === m.points.length, drag: { on: "none", index: i } })));
  }

  /** The middle of a road, and the line through its points, to which the bends belong. */
  private roadGuides(shape: LineShape): { points: Vec3[]; color: number }[] {
    return [...(shape.points.length > 2 ? [{ points: shape.closed ? [...shape.points, shape.points[0]] : shape.points, color: PALE }] : []), ...this.view.outline(shape, BLUE)];
  }

  private place(p: Vec3, lift = 0.05): THREE.Vector3 {
    return new THREE.Vector3(p[0], p[1] + this.view.terrain.height(p[0], p[2]) + lift, p[2]);
  }

  // -------------------------------------------------------------------------------------------
  // Holes and openings

  private showHole(): void {
    const m = this.mode;
    if (m.type !== "hole") return;
    const corners = m.start && this.cursor ? rectangle(m.start, this.cursor) : null;
    const item = store.item;
    this.view.setGuides([...(item ? this.view.outline(item.shape, BLUE) : []), ...(corners ? [{ points: [...corners, corners[0]], color: YELLOW }] : [])]);
    this.view.setHandles(this.cursor ? [{ position: this.place(this.cursor), kind: "point", active: true, drag: { on: "none", index: 0 } }] : []);
  }

  private holeUp(p: Press): void {
    const m = this.mode;
    const at = this.cursor;
    const item = store.item;
    if (m.type !== "hole" || !at || item?.shape.type !== "area") return;
    const start = m.start ?? (p.moved ? p.start : null);
    if (!start) {
      this.mode = { type: "hole", start: at };
      this.showHole();
      store.notify();
      return;
    }
    if (Math.abs(start[0] - at[0]) < 0.1 || Math.abs(start[2] - at[2]) < 0.1) return;
    const hole = rectangle(start, at);
    const shape = item.shape;
    if (!hole.some((q) => insideArea(shape, q[0], q[2]))) {
      this.mode = { type: "hole", start: null };
      this.onMessage("holeOutside");
      return;
    }
    const holes = [...(shape.holes ?? []), hole];
    if (store.changeItem(item.id, (i) => ({ ...i, shape: { ...shape, holes } }))) store.focus = { kind: "hole", index: holes.length - 1 };
    this.setMode(SELECT);
  }

  /** Distance along a wall and height above its foot under the pointer. */
  private onWall(shape: FaceShape, x: number, y: number): { along: number; up: number } | null {
    const { origin: o, direction: d } = this.view.ray(x, y);
    const [dx, dz] = directionOf(shape.angle ?? 0);
    const [nx, nz] = [-dz, dx];
    const speed = d.x * nx + d.z * nz;
    if (Math.abs(speed) < 1e-4) return null;
    const s = ((shape.origin[0] - o.x) * nx + (shape.origin[2] - o.z) * nz) / speed;
    if (s <= 0) return null;
    const foot = shape.origin[1] + this.view.groundOf(shape);
    return { along: (o.x + d.x * s - shape.origin[0]) * dx + (o.z + d.z * s - shape.origin[2]) * dz, up: o.y + d.y * s - foot };
  }

  private openingAt(x: number, y: number, kind: OpeningKind): { shape: LineShape; opening: LineOpening } | { shape: FaceShape; opening: FaceOpening } | null {
    const shape = store.item?.shape;
    if (shape?.type === "line" && (kind === "gate" || kind === "gap")) {
      const g = this.view.groundAt(x, y);
      if (!g) return null;
      const near = nearestOn(shape, g[0], g[2]);
      const total = measureOf(shape).value;
      const width = Math.min(kind === "gate" ? 1.4 : 1.2, total * 0.8);
      if (near.away > 4) return null;
      return { shape, opening: { at: cm(clamp(near.at, width / 2, total - width / 2)), width: cm(width), kind } };
    }
    if (shape?.type === "face" && kind !== "gate") {
      const at = this.onWall(shape, x, y);
      if (!at || at.along < -1.5 || at.along > shape.length + 1.5 || at.up < -2 || at.up > shape.height + 1.5) return null;
      const width = Math.min(kind === "window" ? 0.9 : 1, shape.length * 0.8);
      const height = Math.min(kind === "window" ? 0.9 : 2, shape.height - 0.2);
      const side = Math.min(this.besideOpenings(), (shape.length - width) / 2);
      const left = clamp(at.along - width / 2, side, shape.length - width - side);
      const low = kind === "window" ? clamp(at.up - height / 2, 0.2, Math.max(0.2, shape.height - height - 0.2)) : 0;
      return { shape, opening: { x: cm(left), y: cm(low), width: cm(width), height: cm(height), kind } };
    }
    return null;
  }

  /** Metres of wall that the kit of the selected wall needs beside a door or window. */
  private besideOpenings(): number {
    const item = store.item;
    const kit = item && findKit(store.project, item.kit);
    return kit ? roomBeside(kit, item.params) : 0.1;
  }

  private openingGuide(shape: LineShape | FaceShape, o: LineOpening | FaceOpening): Vec3[] {
    if (shape.type === "face" && "x" in o) {
      const foot = shape.origin[1] + this.view.groundOf(shape);
      const corner = (along: number, up: number): Vec3 => {
        const [x, z] = faceEnd(shape, along);
        return [x, foot + up - this.view.terrain.height(x, z), z];
      };
      return [corner(o.x, o.y), corner(o.x + o.width, o.y), corner(o.x + o.width, o.y + o.height), corner(o.x, o.y + o.height), corner(o.x, o.y)];
    }
    if (shape.type !== "line" || !("at" in o)) return [];
    const curve = curveOf(shape);
    if (!curve) return [];
    const [a, b] = [o.at - o.width / 2, o.at + o.width / 2].map((s) => sampleCurve(curve, clamp(s, 0, curve.total)));
    return [[a.x, 0, a.z], [a.x, 1.2, a.z], [b.x, 1.2, b.z], [b.x, 0, b.z]];
  }

  private showOpening(found: ReturnType<Tools["openingAt"]>): void {
    const item = store.item;
    this.view.setHandles([]);
    this.view.setGuides([...(item ? this.view.outline(item.shape, BLUE) : []), ...(found ? [{ points: this.openingGuide(found.shape, found.opening), color: YELLOW }] : [])]);
  }

  private placeOpening(x: number, y: number): void {
    const m = this.mode;
    const item = store.item;
    if (m.type !== "opening" || !item) return;
    const found = this.openingAt(x, y, m.kind);
    if (!found) {
      this.onMessage(item.shape.type === "line" ? "openingOffLine" : "openingOffWall");
      return;
    }
    const { shape, opening } = found;
    const span = (o: LineOpening | FaceOpening): [number, number] => ("at" in o ? [o.at - o.width / 2, o.at + o.width / 2] : [o.x, o.x + o.width]);
    const [a, b] = span(opening);
    const list: (LineOpening | FaceOpening)[] = shape.openings ?? [];
    // Half a centimetre less, as places are rounded.
    const apart = shape.type === "face" ? this.besideOpenings() - 0.005 : 0.05;
    if (list.some((o) => span(o)[0] < b + apart && span(o)[1] > a - apart)) {
      this.onMessage("openingTaken");
      return;
    }
    const openings = [...list, opening];
    if (store.changeItem(item.id, (i) => ({ ...i, shape: { ...shape, openings } as Shape }))) store.focus = { kind: "opening", index: openings.length - 1 };
    this.setMode(SELECT);
  }

  // -------------------------------------------------------------------------------------------
  // Editing the selected structure

  /** Handles and outline of the selection. Called whenever the project or selection changes. */
  refresh(): void {
    const m = this.mode;
    if (m.type === "draw") return this.preview();
    if (m.type !== "select") {
      if (m.type === "hole") this.showHole();
      else if (m.type === "opening") this.showOpening(null);
      return;
    }
    const item = store.item;
    if (!item || item.hidden) {
      this.view.setHandles([]);
      this.view.setGuides([]);
      return;
    }
    const { shape } = item;
    const { focus } = store;
    const handles: Handle[] = [];
    const guides = shape.type === "line" && shape.bends ? this.roadGuides(shape) : this.view.outline(shape, BLUE);
    const isFocus = (kind: "point" | "opening" | "hole", index: number): boolean => focus?.kind === kind && focus.index === index;
    if (shape.type === "line" || shape.type === "area") {
      const loop = shape.type === "area" || shape.closed === true;
      const n = shape.points.length;
      shape.points.forEach((p, index) => handles.push({ position: this.place(p), kind: "point", active: isFocus("point", index), drag: { on: "point", index } }));
      if (n <= 80) for (let index = 0; index < (loop ? n : n - 1); index++) handles.push({ position: this.place(between(shape, index)), kind: "add", drag: { on: "add", index } });
    }
    if (shape.type === "area") {
      (shape.holes ?? []).forEach((hole, h) => hole.forEach((p, index) => handles.push({ position: this.place(p), kind: "point", active: isFocus("hole", h), drag: { on: `hole:${h}`, index } })));
    }
    if (shape.type === "line" && shape.openings) {
      const curve = curveOf(shape);
      shape.openings.forEach((o, index) => {
        if (!curve) return;
        const p = sampleCurve(curve, clamp(o.at, 0, curve.total));
        handles.push({ position: this.place([p.x, 1.35, p.z]), kind: "opening", active: isFocus("opening", index), drag: { on: "opening", index } });
        if (isFocus("opening", index)) guides.push({ points: this.openingGuide(shape, o), color: YELLOW });
      });
    }
    if (shape.type === "face") {
      const foot = shape.origin[1] + this.view.groundOf(shape);
      const at = (along: number, up: number): THREE.Vector3 => {
        const [x, z] = faceEnd(shape, along);
        return new THREE.Vector3(x, foot + up, z);
      };
      handles.push({ position: at(0, 0.05), kind: "point", drag: { on: "start", index: 0 } });
      handles.push({ position: at(shape.length, 0.05), kind: "point", drag: { on: "end", index: 1 } });
      handles.push({ position: at(shape.length / 2, shape.height + 0.15), kind: "size", drag: { on: "height", index: 0 } });
      (shape.openings ?? []).forEach((o, index) => {
        handles.push({ position: at(o.x + o.width / 2, o.y + o.height / 2), kind: "opening", active: isFocus("opening", index), drag: { on: "opening", index } });
        if (isFocus("opening", index)) guides.push({ points: this.openingGuide(shape, o), color: YELLOW });
      });
    }
    if (shape.type === "spot") {
      const foot = shape.position[1] + this.view.groundOf(shape);
      const at = (u: number, v: number, up: number): THREE.Vector3 => {
        const [x, z] = spotPoint(shape, u, v);
        return new THREE.Vector3(x, foot + up, z);
      };
      const [a, b] = [shape.size[0] / 2, shape.size[2] / 2];
      ([[a, b], [-a, b], [a, -b], [-a, -b]] as const).forEach(([u, v], index) => handles.push({ position: at(u, v, 0.05), kind: "size", drag: { on: "size", index } }));
      handles.push({ position: at(0, b + 0.9, 0.05), kind: "turn", drag: { on: "turn", index: 0 } });
      const [x0, z0] = spotPoint(shape, 0, b);
      const [x1, z1] = spotPoint(shape, 0, b + 0.9);
      guides.push({ points: [[x0, shape.position[1], z0], [x1, shape.position[1], z1]], color: YELLOW });
    }
    this.view.setHandles(handles);
    this.view.setGuides(guides);
  }

  private clickHandle(handle: Handle): void {
    const { on, index } = handle.drag;
    if (on === "add") this.insertPoint(index);
    else if (on === "point") store.select(store.selected, { kind: "point", index });
    else if (on === "opening") store.select(store.selected, { kind: "opening", index });
    else if (on.startsWith("hole:")) store.select(store.selected, { kind: "hole", index: Number(on.slice(5)) });
  }

  private insertPoint(index: number): void {
    const item = store.item;
    if (!item || (item.shape.type !== "line" && item.shape.type !== "area")) return;
    const { points } = item.shape;
    const p = between(item.shape, index);
    const shape = item.shape.type === "line" ? withPoint(item.shape, index + 1, p) : { ...item.shape, points: [...points.slice(0, index + 1), p, ...points.slice(index + 1)] };
    if (setShape(item.id, shape)) store.focus = { kind: "point", index: index + 1 };
  }

  private dragItem(p: Press, x: number, y: number): void {
    const at = this.view.groundAt(x, y);
    if (!at || !p.start || !p.item) return;
    let [dx, dz] = [at[0] - p.start[0], at[2] - p.start[2]];
    if (!this.free) {
      const { snap } = store.settings;
      let end = false;
      this.view.setMarker(null);
      const { shape } = p.item;
      const road = shape.type === "line" && isRoad(findKit(store.project, p.item.kit)) ? shape : null;
      if (road && snap.ends && !isLoop(road)) {
        // Bring one of the ends onto another road.
        const along = carried(p.before ?? store.project, p.item, null);
        for (const q of [road.points[0], road.points[road.points.length - 1]]) {
          const there: Vec3 = [q[0] + dx, 0, q[2] + dz];
          const to = end ? null : dock(store.project, there, this.even(there, null), 0.1, along);
          if (!to) continue;
          end = true;
          [dx, dz] = [to.x - q[0], to.z - q[2]];
          this.view.setMarker(to.x, to.z);
        }
      } else if (snap.ends && !road) {
        // If one of the own corners comes close to a foreign one, both meet.
        const others = this.snapPoints(p.item.id);
        let near = clamp(this.view.pixel(this.view.target) * 14, 0.1, 1);
        for (const q of footprint(p.item.shape).slice(0, 200)) {
          for (const o of others) {
            const d = distance(q[0] + at[0] - p.start[0], q[2] + at[2] - p.start[2], o[0], o[1]);
            if (d < near) {
              near = d;
              end = true;
              [dx, dz] = [o[0] - q[0], o[1] - q[2]];
              this.view.setMarker(o[0], o[1]);
            }
          }
        }
      }
      if (!end && snap.grid) [dx, dz] = [Math.round(dx / snap.gridSize) * snap.gridSize, Math.round(dz / snap.gridSize) * snap.gridSize];
    }
    const to = moveShape(p.item.shape, dx, dz);
    this.reshape(p, to, "move");
  }

  /** A new shape while something is dragged. With Alt the side roads stay where they are. */
  private reshape(p: Press, next: Shape, key: string): boolean {
    const { id } = p.item!;
    const before = p.before ?? store.project;
    const shapes = this.free ? new Map([[id, next]]) : follow(before, id, next);
    // Roads that came along a moment ago and no longer do go back.
    for (const other of p.along ?? []) {
      const old = before.items.find((i) => i.id === other);
      if (old && !shapes.has(other)) shapes.set(other, old.shape);
    }
    p.along = new Set([...shapes.keys()].filter((k) => k !== id));
    return store.update((project) => ({ ...project, items: project.items.map((i) => (shapes.has(i.id) ? { ...i, shape: this.unlessSame(i.shape, shapes.get(i.id)!) } : i)) }), `${id}:${key}`, true);
  }

  /** On the grid the pointer often moves without anything changing. The old shape is not built again. */
  private unlessSame(old: Shape, next: Shape): Shape {
    return JSON.stringify(old) === JSON.stringify(next) ? old : next;
  }

  private dragHandle(p: Press, x: number, y: number): void {
    const item = p.item!;
    const drag = p.handle!.drag;
    // The shape as it was when the drag began; points keep their heights.
    let { shape } = item;
    const set = (next: Shape, focus?: Focus): void => {
      if (this.reshape(p, next, "drag") && focus !== undefined) store.focus = focus;
    };
    if (drag.on === "height" && shape.type === "face") {
      const height = shape.height + (p.y - y) * this.view.pixel(p.handle!.position);
      const step = store.settings.snap.grid && !this.free ? 0.1 : 0.01;
      set({ ...shape, height: cm(clamp(Math.round(height / step) * step, 0.3, 30)) });
      return;
    }
    if (drag.on === "opening") {
      if (shape.type === "face") {
        const at = this.onWall(shape, x, y);
        const o = shape.openings![drag.index];
        if (!at) return;
        const left = cm(clamp(at.along - o.width / 2, 0, Math.max(0, shape.length - o.width)));
        const low = o.kind === "door" ? o.y : cm(clamp(at.up - o.height / 2, 0, Math.max(0, shape.height - o.height)));
        set({ ...shape, openings: shape.openings!.map((q, i) => (i === drag.index ? { ...q, x: left, y: low } : q)) }, { kind: "opening", index: drag.index });
      } else if (shape.type === "line") {
        const g = this.view.groundAt(x, y);
        const o = shape.openings![drag.index];
        if (!g) return;
        const total = measureOf(shape).value;
        const at = cm(clamp(nearestOn(shape, g[0], g[2]).at, Math.min(o.width, total) / 2, total - Math.min(o.width, total) / 2));
        set({ ...shape, openings: shape.openings!.map((q, i) => (i === drag.index ? { ...q, at } : q)) }, { kind: "opening", index: drag.index });
      }
      return;
    }
    const ground = this.view.groundAt(x, y);
    if (!ground) return;
    if (shape.type === "line" || shape.type === "area") {
      if (drag.on.startsWith("hole:") && shape.type === "area") {
        const h = Number(drag.on.slice(5));
        const to = this.snap(ground, null, item.id);
        const holes = shape.holes!.map((hole, i) => (i === h ? hole.map((q, k): Vec3 => (k === drag.index ? to : q)) : hole));
        set({ ...shape, holes }, { kind: "hole", index: h });
        return;
      }
      let index = drag.index;
      if (drag.on === "add") {
        const fresh = between(shape, index);
        index += 1;
        shape = shape.type === "line" ? withPoint(shape, index, fresh) : { ...shape, points: [...shape.points.slice(0, index), fresh, ...shape.points.slice(index)] };
      }
      const { points } = shape;
      const loop = shape.type === "area" || shape.closed === true;
      const from = index > 0 ? points[index - 1] : loop ? points[points.length - 1] : (points[1] ?? null);
      const kit = findKit(store.project, item.kit);
      const end = endOf(shape, index);
      const to = this.snap(ground, from, item.id, [], isRoad(kit) ? (end ? "end" : "middle") : null, (even, reach) => dockSelf(kit!, item.params, points.filter((_, i) => i !== index), end === "start", ground, even, reach), end ? carried(p.before ?? store.project, item, index) : undefined);
      to[1] = points[index][1];
      const moved = points.map((q, i) => (i === index ? to : q));
      set(retune(shape, { ...shape, points: moved } as LineShape | AreaShape), { kind: "point", index });
      return;
    }
    if (shape.type === "face") {
      const [ex, ez] = faceEnd(shape);
      const start = shape.origin;
      const end: Vec3 = [ex, shape.origin[1], ez];
      const fixed = drag.on === "start" ? end : start;
      const to = this.snap(ground, fixed, item.id);
      to[1] = shape.origin[1];
      if (distance(to[0], to[2], fixed[0], fixed[2]) < 0.2) return;
      const wall = drag.on === "start" ? wallBetween(to, end, shape.height) : wallBetween(start, to, shape.height);
      const shift = drag.on === "start" ? wall.length - shape.length : 0;
      const openings = shape.openings?.map((o) => ({ ...o, x: cm(Math.max(0, o.x + shift)) }));
      set({ ...wall, ...(openings ? { openings } : {}) });
      return;
    }
    const [cx, cz] = [shape.position[0], shape.position[2]];
    if (drag.on === "turn") {
      let angle = angleOf(cx, cz, ground[0], ground[2]) + 90;
      if (store.settings.snap.angle && !this.free) angle = Math.round(angle / 15) * 15;
      set({ ...shape, angle: ((angle % 360) + 360) % 360 });
    } else if (drag.on === "size") {
      const [dx, dz] = directionOf(shape.angle ?? 0);
      const [px, pz] = [ground[0] - cx, ground[2] - cz];
      const step = store.settings.snap.grid && !this.free ? 0.1 : 0.01;
      const size = (v: number): number => cm(clamp(Math.round((Math.abs(v) * 2) / step) * step, 0.2, 60));
      shape = { ...shape, size: [size(px * dx + pz * dz), shape.size[1], size(-px * dz + pz * dx)] };
      set(shape);
    }
  }

  /** Pull the end of a road back until it no longer touches the one it is joined to. */
  separate(id: string, end: "start" | "end"): void {
    const shape = pulledBack(store.project, id, end);
    if (!shape) return this.onMessage("separateShort");
    // Other roads stay where they are, or they would come along and still be joined.
    store.seal();
    store.changeItem(id, (i) => ({ ...i, shape }));
    store.seal();
    store.focus = { kind: "point", index: end === "start" ? 0 : shape.points.length - 1 };
  }

  /** Delete the chosen point, opening or hole, otherwise the whole structure. */
  remove(): void {
    const item = store.item;
    if (!item) return;
    const { focus } = store;
    const { shape } = item;
    if (focus?.kind === "point" && (shape.type === "line" || shape.type === "area")) {
      if (shape.points.length <= (shape.type === "line" ? 2 : 3)) {
        this.onMessage("lastPoints");
        return;
      }
      const left = shape.points.length - 1;
      if (!setShape(item.id, shape.type === "line" ? withoutPoint(shape, focus.index) : { ...shape, points: shape.points.filter((_, i) => i !== focus.index) })) return;
      // Its neighbour is chosen next. Otherwise pressing the key again would delete everything.
      store.focus = { kind: "point", index: Math.min(focus.index, left - 1) };
    } else if (focus?.kind === "opening" && (shape.type === "line" || shape.type === "face")) {
      store.focus = this.nextOf("opening", focus.index, shape.openings!.length);
      const openings = (shape.openings as (LineOpening | FaceOpening)[]).filter((_, i) => i !== focus.index);
      store.changeItem(item.id, (i) => ({ ...i, shape: { ...shape, openings } as Shape }));
    } else if (focus?.kind === "hole" && shape.type === "area") {
      store.focus = this.nextOf("hole", focus.index, shape.holes!.length);
      store.changeItem(item.id, (i) => ({ ...i, shape: { ...shape, holes: shape.holes!.filter((_, k) => k !== focus.index) } }));
    } else {
      const unsure = store.project === this.cleared;
      if (store.update((p) => ({ ...p, items: p.items.filter((i) => i.id !== item.id) })) && unsure) this.onGone();
    }
  }

  /** What is chosen after one of `count` parts is deleted. */
  private nextOf(kind: "opening" | "hole", index: number, count: number): Focus {
    if (count > 1) return { kind, index: Math.min(index, count - 2) };
    // The next press would delete the whole structure, which may not be meant.
    queueMicrotask(() => (this.cleared = store.project));
    return null;
  }

  /** Move the chosen point, otherwise the whole structure. */
  nudge(dx: number, dz: number): void {
    const item = store.item;
    if (!item) return;
    const { shape } = item;
    const at = store.focus?.kind === "point" && (shape.type === "line" || shape.type === "area") ? store.focus.index : null;
    if (at === null) setShape(item.id, moveShape(shape, dx, dz), "nudge");
    else setShape(item.id, { ...shape, points: (shape as LineShape | AreaShape).points.map((p, i): Vec3 => (i === at ? [cm(p[0] + dx), p[1], cm(p[2] + dz)] : p)) } as Shape, `nudge ${at}`);
  }

  /** One sentence for the current step. */
  hint(): string {
    const m = this.mode;
    if (m.type === "walk") return t("hintWalk");
    if (m.type === "hole") return t(m.start ? "hintHoleEnd" : "hintHole");
    if (m.type === "opening") return t(store.item?.shape.type === "face" ? "hintOpeningWall" : "hintOpeningLine");
    if (m.type === "draw") {
      const n = m.points.length;
      if (m.kit.shape === "spot") return t(isRoof(m.kit) ? "hintRoof" : touch.matches ? "hintSpotTouch" : "hintSpot");
      if (m.kit.shape === "face") return t(n ? "hintFaceEnd" : "hintFace");
      if (isRoad(m.kit) && this.trouble) return t(this.trouble);
      if (isRoad(m.kit)) return t(this.docked && n ? "hintRoadDock" : n === 0 ? "hintRoad" : n === 1 ? "hintRoadNext" : "hintRoadMore");
      if (m.kit.shape === "line") return t(n === 0 ? "hintLine" : n === 1 ? "hintLineNext" : "hintLineMore");
      if (m.how === "rectangle") return t(n ? "hintRectangleEnd" : "hintRectangle");
      return t(n === 0 ? "hintPolygon" : n < 3 ? "hintPolygonNext" : "hintPolygonMore");
    }
    if (!store.project.items.length) return t(small.matches ? "hintEmptySmall" : "hintEmpty");
    if (!store.item) return t("hintSelect");
    const road = isRoad(findKit(store.project, store.item.kit));
    const trouble = road ? (troubleOf(this.view.layoutOf(store.item.id)) ?? (this.view.harms(store.item.id) ? "w_roadOther" : null)) : null;
    if (trouble) return t(trouble);
    if (road && store.focus?.kind === "point") {
      const end = endOf(store.item.shape, store.focus.index);
      if (!end) return t(small.matches ? "hintRoadPointSmall" : "hintRoadPoint");
      if (this.view.roadEnds(store.item.id)[end === "start" ? 0 : 1] !== "joined") return t(touch.matches ? "hintRoadEndTouch" : "hintRoadEnd");
      if (carried(store.project, store.item, store.focus.index).size < 2) return t("hintRoadJoined");
      return t(touch.matches ? "hintRoadPairTouch" : "hintRoadPair");
    }
    if (road && !store.focus) return t("hintRoadSelected");
    return t(store.focus?.kind === "point" ? (touch.matches ? "hintPointTouch" : "hintPoint") : store.focus?.kind === "opening" ? (small.matches ? "hintOpeningSmall" : "hintOpening") : store.item.shape.type === "face" ? "hintSelectedWall" : store.item.shape.type === "spot" ? "hintSelectedSpot" : "hintSelected");
  }
}

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// First-person walk through the project with collision against the boxes of all structures.

import * as THREE from "three";
import { qconj, qrot } from "../../src/index.ts";
import type { Collider, Quat } from "../../src/index.ts";
import type { View } from "./view.ts";

const RADIUS = 0.28;
const HEIGHT = 1.75;
const EYE = 1.62;
const STEP = 0.42;
const CELL = 4;
/** Seconds of one step of the calculation. */
const TICK = 1 / 120;

type Box = { c: Collider; inverse: Quat };

export class Walk {
  active = false;
  onEnd: () => void = () => {};

  private readonly view: View;
  private readonly keys = new Set<string>();
  private readonly cells = new Map<string, Box[]>();
  private readonly at = new THREE.Vector3();
  private speedY = 0;
  private onFloor = true;
  private yaw = 0;
  private pitch = 0;
  private readonly fingers = new Map<number, { x: number; y: number; startX: number; startY: number; move: boolean }>();
  private readonly stick = { x: 0, y: 0 };
  private jump = false;
  /** Where the body was one step of the calculation ago, and the time that is still to be calculated. */
  private readonly before = new THREE.Vector3();
  private rest = 0;
  private shown = "";

  constructor(view: View) {
    this.view = view;
    const c = view.canvas;
    addEventListener("keydown", (e) => {
      if (!this.active || e.ctrlKey || e.metaKey) return;
      if (e.code === "Escape") this.end();
      else if (/^(Key[WASD]|Arrow|Space|Shift)/.test(e.code)) {
        this.keys.add(e.code);
        e.preventDefault();
      }
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.keys.clear());
    document.addEventListener("mousemove", (e) => {
      if (this.active && document.pointerLockElement === c) this.look(e.movementX, e.movementY);
    });
    document.addEventListener("pointerlockchange", () => {
      if (this.active && this.locked && !document.pointerLockElement) this.end();
      this.locked = document.pointerLockElement === c;
    });
    c.addEventListener("pointerdown", (e) => {
      if (!this.active) return;
      if (e.pointerType === "mouse" && !this.locked) this.lock();
      const rect = c.getBoundingClientRect();
      const move = e.pointerType !== "mouse" && e.clientX < rect.left + rect.width * 0.45;
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, move });
    });
    c.addEventListener("pointermove", (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!this.active || !f || this.locked) return;
      if (f.move) {
        this.stick.x = Math.max(-1, Math.min(1, (e.clientX - f.startX) / 50));
        this.stick.y = Math.max(-1, Math.min(1, (e.clientY - f.startY) / 50));
      } else this.look((e.clientX - f.x) * 1.6, (e.clientY - f.y) * 1.6);
      f.x = e.clientX;
      f.y = e.clientY;
    });
    const lift = (e: PointerEvent): void => {
      if (this.fingers.get(e.pointerId)?.move) this.stick.x = this.stick.y = 0;
      this.fingers.delete(e.pointerId);
    };
    c.addEventListener("pointerup", lift);
    c.addEventListener("pointercancel", lift);
  }

  private locked = false;

  private lock(): void {
    // Without permission for the pointer, looking around still works by dragging.
    try {
      const wait = this.view.canvas.requestPointerLock() as Promise<void> | undefined;
      wait?.catch(() => {});
    } catch {
      // See above.
    }
  }

  get position(): THREE.Vector3 {
    return this.at;
  }

  start(): void {
    this.active = true;
    this.keys.clear();
    this.index();
    // Start a few steps in front of the middle, looking the way the camera looked.
    const { target, yaw } = this.view;
    this.yaw = yaw;
    this.pitch = 0;
    let away = Math.min(9, this.view.range * 0.5);
    for (let i = 0; i < 12; i++, away += 1) {
      this.at.set(target.x + Math.sin(yaw) * away, 0, target.z + Math.cos(yaw) * away);
      this.at.y = this.floor(this.at.x, this.at.z, 100);
      if (!this.blocked(this.at.x, this.at.y, this.at.z)) break;
    }
    this.at.y = this.view.terrain.height(this.at.x, this.at.z);
    this.speedY = 0;
    this.before.copy(this.at);
    this.rest = 0;
    this.shown = "";
    this.view.stopPan();
    this.view.showOverlay(false);
    this.view.camera.near = 0.1; // after a look from high up it lies farther away
    this.view.camera.updateProjectionMatrix();
    if (matchMedia("(pointer: fine)").matches) this.lock();
    this.view.onFrame = (seconds) => this.frame(seconds);
  }

  end(): void {
    if (!this.active) return;
    this.active = false;
    this.locked = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.view.onFrame = null;
    this.view.showOverlay(true);
    this.view.placeCamera();
    this.onEnd();
  }

  hop(): void {
    this.jump = true;
  }

  private look(dx: number, dy: number): void {
    this.yaw -= Math.max(-200, Math.min(200, dx)) * 0.0023;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - Math.max(-200, Math.min(200, dy)) * 0.0023));
  }

  /** Sort all boxes into squares on the ground, so that only near ones are tested. */
  private index(): void {
    this.cells.clear();
    for (const b of this.view.built.values()) {
      if (b.item.hidden) continue;
      for (const c of b.layout.colliders) {
        const [x, y, z] = [qrot(c.rotation, c.half[0], 0, 0), qrot(c.rotation, 0, c.half[1], 0), qrot(c.rotation, 0, 0, c.half[2])];
        const rx = Math.abs(x[0]) + Math.abs(y[0]) + Math.abs(z[0]) + RADIUS;
        const rz = Math.abs(x[2]) + Math.abs(y[2]) + Math.abs(z[2]) + RADIUS;
        const box: Box = { c, inverse: qconj(c.rotation) };
        const [x0, x1, z0, z1] = [c.center[0] - rx, c.center[0] + rx, c.center[2] - rz, c.center[2] + rz].map((v) => Math.floor(v / CELL));
        for (let i = x0; i <= Math.min(x1, x0 + 200); i++) {
          for (let k = z0; k <= Math.min(z1, z0 + 200); k++) {
            const key = `${i} ${k}`;
            const list = this.cells.get(key);
            if (list) list.push(box);
            else this.cells.set(key, [box]);
          }
        }
      }
    }
  }

  private near(x: number, z: number): Box[] {
    return this.cells.get(`${Math.floor(x / CELL)} ${Math.floor(z / CELL)}`) ?? [];
  }

  /** Height range of a box above a place, slightly widened by the body, or null beside it. */
  private span(box: Box, x: number, z: number, radius: number): [number, number] | null {
    const { c, inverse } = box;
    const o = qrot(inverse, x - c.center[0], -c.center[1], z - c.center[2]);
    const d = qrot(inverse, 0, 1, 0);
    let [lo, hi] = [-Infinity, Infinity];
    for (let i = 0; i < 3; i++) {
      // Widen only sideways: directions that point up get less.
      const half = c.half[i] + radius * Math.sqrt(Math.max(0, 1 - d[i] * d[i]));
      if (Math.abs(d[i]) < 1e-6) {
        if (Math.abs(o[i]) > half) return null;
        continue;
      }
      const a = (-half - o[i]) / d[i];
      const b = (half - o[i]) / d[i];
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
      if (lo > hi) return null;
    }
    return [lo, hi];
  }

  /** Highest ground or walkable box not above the given height. */
  private floor(x: number, z: number, below: number): number {
    let top = this.view.terrain.height(x, z);
    for (const box of this.near(x, z)) {
      const s = this.span(box, x, z, 0.1);
      if (s && s[1] <= below && s[1] > top) top = s[1];
    }
    return top;
  }

  private blocked(x: number, y: number, z: number): boolean {
    for (const box of this.near(x, z)) {
      const s = this.span(box, x, z, RADIUS);
      if (!s || s[0] >= y + HEIGHT || s[1] <= y + (box.c.walkable ? STEP : 0.25)) continue;
      return true;
    }
    return false;
  }

  /**
   * Walking is calculated in even steps, however often pictures are drawn, and the picture shows the
   * place between the last two. So the way does not depend on the computer. Returns whether to draw.
   */
  private frame(seconds: number): boolean {
    this.rest += seconds;
    for (; this.rest >= TICK; this.rest -= TICK) {
      this.before.copy(this.at);
      this.step(TICK);
    }
    const { camera, target } = this.view;
    camera.position.lerpVectors(this.before, this.at, this.rest / TICK);
    camera.position.y += EYE;
    const { x, y, z } = camera.position;
    const shown = [x, y, z, this.yaw, this.pitch].map((v) => v.toFixed(4)).join();
    if (shown === this.shown) return false;
    this.shown = shown;
    camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    camera.updateMatrixWorld();
    target.set(x, target.y, z);
    return true;
  }

  private step(seconds: number): void {
    const k = (code: string): number => (this.keys.has(code) ? 1 : 0);
    let side = k("KeyD") + k("ArrowRight") - k("KeyA") - k("ArrowLeft") + this.stick.x;
    let ahead = k("KeyW") + k("ArrowUp") - k("KeyS") - k("ArrowDown") - this.stick.y;
    const l = Math.hypot(side, ahead);
    if (l > 1) {
      side /= l;
      ahead /= l;
    }
    const speed = (k("ShiftLeft") || k("ShiftRight") ? 6.5 : 3.6) * seconds;
    const dx = (Math.cos(this.yaw) * side - Math.sin(this.yaw) * ahead) * speed;
    const dz = (-Math.sin(this.yaw) * side - Math.cos(this.yaw) * ahead) * speed;
    // Each axis on its own, so that one slides along walls. A stuck start may always leave.
    const parts = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    for (let i = 0; i < parts; i++) {
      const stuck = this.blocked(this.at.x, this.at.y, this.at.z);
      if (stuck || !this.blocked(this.at.x + dx / parts, this.at.y, this.at.z)) this.at.x += dx / parts;
      if (stuck || !this.blocked(this.at.x, this.at.y, this.at.z + dz / parts)) this.at.z += dz / parts;
    }
    this.at.x = Math.max(-140, Math.min(140, this.at.x));
    this.at.z = Math.max(-140, Math.min(140, this.at.z));
    if ((k("Space") || this.jump) && this.onFloor) this.speedY = 4.6;
    this.jump = false;
    this.speedY -= 13 * seconds;
    const y = this.at.y + this.speedY * seconds;
    const floor = this.floor(this.at.x, this.at.z, this.at.y + STEP);
    this.onFloor = y <= floor + (this.speedY <= 0 && this.onFloor ? 0.25 : 0.001);
    if (this.onFloor && this.speedY <= 0) {
      this.at.y += (floor - this.at.y) * Math.min(1, seconds * 18);
      if (this.at.y < floor - STEP) this.at.y = floor;
      this.speedY = 0;
    } else this.at.y = y;
  }
}

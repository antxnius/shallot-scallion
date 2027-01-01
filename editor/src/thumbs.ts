// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Small pictures of kits, drawn with a second, hidden 3D view.

import * as THREE from "three";
import { generate } from "../../src/index.ts";
import type { Kit, Layout, Params } from "../../src/index.ts";
import { buildObject, disposeObject } from "./assets.ts";
import { isBuiltin, ready } from "./project.ts";
import { sampleShape } from "./shapes.ts";
import { store } from "./store.ts";

let stage: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;

function setup(): NonNullable<typeof stage> {
  if (stage) return stage;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff1d6, 3);
  sun.position.set(4, 7, 6);
  scene.add(sun, new THREE.HemisphereLight(0xe8eef0, 0x8a7d60, 1.9));
  stage = { renderer, scene, camera: new THREE.PerspectiveCamera(26, 1, 0.1, 300) };
  return stage;
}

/** Draw a kit with a typical shape. Throws ScallionError if the kit cannot be built. */
export function drawKit(canvas: HTMLCanvasElement, kit: Kit, options: { seed?: number; params?: Params; turn?: number } = {}): Layout {
  const { renderer, scene, camera } = setup();
  const layout = generate(ready(kit), sampleShape(kit, 0, 0, kit.shape === "line"), { seed: options.seed ?? 7, params: options.params });
  const object = buildObject(layout, kit);
  scene.add(object);
  const [w, h] = [canvas.width, canvas.height];
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const b = layout.bounds ?? { min: [-1, 0, -1], max: [1, 1, 1] };
  const [min, max] = [new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)];
  const middle = min.clone().add(max).multiplyScalar(0.5);
  const turn = 0.55 + (options.turn ?? 0);
  const up = kit.shape === "area" ? 0.75 : 0.42;
  const away = new THREE.Vector3(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up));
  camera.position.copy(middle).add(away);
  camera.lookAt(middle);
  camera.updateMatrixWorld();
  // Move back until all corners of the bounds are in the picture.
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const top = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  let range = 1;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).sub(middle);
    range = Math.max(range, p.dot(away) + Math.max(Math.abs(p.dot(right)) / camera.aspect, Math.abs(p.dot(top))) / tan);
  }
  camera.position.copy(middle).addScaledVector(away, range * 1.06);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const context = canvas.getContext("2d")!;
  context.clearRect(0, 0, w, h);
  context.drawImage(renderer.domElement, 0, 0);
  scene.remove(object);
  disposeObject(object);
  return layout;
}

let done = new WeakMap<Kit, HTMLCanvasElement>();
const queue: { kit: Kit; canvas: HTMLCanvasElement }[] = [];
let running = false;

function work(): void {
  const next = queue.shift();
  if (!next) {
    running = false;
    return;
  }
  // A kit of the user, or from a file of somebody else, may be too much for the page.
  const risky = isBuiltin(next.kit.id) ? null : ready(next.kit).hash;
  if (risky === null || store.mayDraw(risky)) {
    if (risky !== null) store.drawing(risky);
    try {
      drawKit(next.canvas, next.kit);
    } catch (e) {
      console.warn(`no picture for ${next.kit.id}`, e);
    }
    if (risky !== null) store.drawing(null);
  }
  setTimeout(work, 8);
}

/** Draw all pictures again when they are asked for, because the kits look different now. */
export function forgetThumbnails(): void {
  done = new WeakMap();
  queue.length = 0;
}

/** The picture for the gallery. It is drawn when the page has time. */
export function thumbnail(kit: Kit): HTMLCanvasElement {
  const old = done.get(kit);
  if (old) return old;
  const canvas = document.createElement("canvas");
  canvas.width = 264;
  canvas.height = 176;
  canvas.setAttribute("aria-hidden", "true");
  done.set(kit, canvas);
  queue.push({ kit, canvas });
  if (!running) {
    running = true;
    setTimeout(work, 60);
  }
  return canvas;
}

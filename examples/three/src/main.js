// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// A farm from a .scallion file, drawn with plain three.js. You can draw fences of your own into it.
// In your game, write "@antxnius/scallion/three" and so on instead of the paths to the source.

/// <reference types="vite/client" />

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import modelsUrl from "../../../models/models.glb?url";
import { LayoutView, ThreeAssets } from "../../../src/adapters/three.ts";
import { partLooks } from "../../../src/export/index.ts";
import { Collection, createPlacement } from "../../../src/index.ts";
import { builtinKit, builtinKits } from "../../../src/kits/index.ts";
import { readModels } from "../../../src/models/index.ts";
import { createPartLibrary } from "../../../src/parts/index.ts";
import { loadProject } from "../../../src/project/index.ts";
import farmUrl from "./farm.scallion?url";

/** @template {HTMLElement} T @param {string} id */
const element = (id) => /** @type {T} */ (document.getElementById(id));

const canvas = /** @type {HTMLCanvasElement} */ (element("canvas"));
const drawButton = /** @type {HTMLButtonElement} */ (element("draw"));
const removeButton = /** @type {HTMLButtonElement} */ (element("remove"));

async function start() {
  // ---- Renderer, light and ground. Without tone mapping the colours are those of the Scallion program.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xc9d3cf);
  scene.fog = new THREE.Fog(0xc9d3cf, 45, 150);
  scene.add(new THREE.HemisphereLight(0xdde9ee, 0x7d7355, 1.7));

  const sun = new THREE.DirectionalLight(0xfff1d6, 3);
  sun.position.set(33, 48, 35);
  sun.target.position.set(5, 0, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 120 });
  scene.add(sun, sun.target);

  // polygonOffset moves the ground back a little, so that it never shows through the paths on it.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 320).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x7c8a55, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }),
  );
  ground.receiveShadow = true;
  scene.add(ground);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
  camera.position.set(-8, 10, 23);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(5, 1, 5);
  controls.maxPolarAngle = 1.5;
  controls.maxDistance = 60;
  controls.update();

  // ---- The farm: `collection` knows what is built, every structure has a view that shows it.
  const models = readModels(new Uint8Array(await (await fetch(modelsUrl)).arrayBuffer()));
  const farm = loadProject(await (await fetch(farmUrl)).json(), builtinKits);
  for (const p of farm.problems) console.warn(p.message);

  const collection = new Collection({ kits: farm.kits, terrain: farm.terrain });
  const assets = new ThreeAssets({ library: createPartLibrary({ models }), looks: partLooks({ models }) });
  /** @type {Map<string, LayoutView>} */
  const views = new Map();

  /** Generates what has changed in the collection and shows it. */
  function sync() {
    const { added, changed, removed, failed } = collection.update();
    for (const { id, error } of failed) console.warn(id, error.message);
    for (const { id } of removed) {
      views.get(id)?.dispose();
      views.delete(id);
    }
    for (const { id, layout } of [...added, ...changed]) {
      const kit = collection.kit(layout.kit);
      if (!kit) continue;
      let view = views.get(id);
      if (!view) {
        view = new LayoutView(assets, { terrain: farm.terrain });
        views.set(id, view);
        scene.add(view.object);
      }
      view.update(layout, kit);
    }
  }

  for (const { id, placement } of farm.placements) collection.set(id, placement);
  sync();
  await assets.ready();

  // ---- Own fences: press the button, then drag over the ground.
  const fence = builtinKit("wattle-fence");
  if (!fence) throw new Error("the kit for the fence is missing");
  /** @type {string[]} */
  const fences = [];
  /** @type {{ pointer: number, id: string, seed: number, from: [number, number, number] } | null} */
  let drawing = null;
  let count = 0;

  const raycaster = new THREE.Raycaster();
  /** The place on the ground under the pointer. @param {PointerEvent} e @returns {[number, number, number] | null} */
  function groundUnder(e) {
    raycaster.setFromCamera(new THREE.Vector2((e.offsetX / canvas.clientWidth) * 2 - 1, 1 - (e.offsetY / canvas.clientHeight) * 2), camera);
    const [hit] = raycaster.intersectObject(ground);
    return hit && hit.point.length() < 60 ? [hit.point.x, hit.point.y, hit.point.z] : null;
  }

  /** @param {boolean} on */
  function setDrawing(on) {
    controls.enabled = !on;
    drawButton.setAttribute("aria-pressed", String(on));
    removeButton.disabled = !fences.length;
    element("help").textContent = on ? "Drag over the ground to draw a fence." : "Drag to look around, use the wheel or two fingers to come closer.";
  }

  canvas.addEventListener("pointerdown", (e) => {
    const from = controls.enabled || drawing || e.button ? null : groundUnder(e);
    if (!from) return;
    canvas.setPointerCapture(e.pointerId);
    drawing = { pointer: e.pointerId, id: `own-${++count}`, seed: count, from };
  });
  canvas.addEventListener("pointermove", (e) => {
    // A second finger must not move the fence.
    const to = drawing?.pointer === e.pointerId && groundUnder(e);
    if (!drawing || !to || Math.hypot(to[0] - drawing.from[0], to[2] - drawing.from[2]) < 0.5) return;
    collection.set(drawing.id, createPlacement(fence, { type: "line", points: [drawing.from, to] }, { seed: drawing.seed }));
    sync();
  });
  /** @param {PointerEvent} e @param {boolean} keep */
  function finish(e, keep) {
    if (drawing?.pointer !== e.pointerId) return;
    const { id } = drawing;
    drawing = null;
    if (!keep) collection.remove(id);
    sync();
    if (!collection.get(id)) return;
    fences.push(id);
    setDrawing(false);
  }
  canvas.addEventListener("pointerup", (e) => finish(e, true));
  canvas.addEventListener("pointercancel", (e) => finish(e, false));

  drawButton.addEventListener("click", () => setDrawing(controls.enabled));
  removeButton.addEventListener("click", () => {
    const id = fences.pop();
    if (id) collection.remove(id);
    sync();
    setDrawing(false);
  });
  setDrawing(false);

  // ---- Pictures
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();
  renderer.setAnimationLoop(() => renderer.render(scene, camera));
}

start().catch((e) => {
  const error = element("error");
  error.hidden = false;
  error.textContent = `This example could not start: ${e instanceof Error ? e.message : e}`;
  throw e;
});

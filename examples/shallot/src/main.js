// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// A small walkable field with structures from Scallion.
// Add ?view=overview to the address for a fixed camera from above.

/// <reference types="vite/client" />

import * as shallot from "@dylanebert/shallot";
import { flushMeshes } from "@dylanebert/shallot/mesh";
import { ShallotStructures } from "../../../src/adapters/shallot.ts";
import { partLooks } from "../../../src/export/index.ts";
import { Collection } from "../../../src/index.ts";
import { builtinKits } from "../../../src/kits/index.ts";
import { readModels } from "../../../src/models/index.ts";
import { createPartLibrary } from "../../../src/parts/index.ts";
import { groundMesh, terrain } from "./ground.js";
import { place, village } from "./village.js";
import { addWalker, Walker, walkerSystems } from "./walker.js";

const overview = new URLSearchParams(location.search).get("view") === "overview";

/** @typedef {import("@dylanebert/shallot").World} World */

/** The models made in Blender. Without them everything is built from plain meshes. */
async function loadModels() {
  const [address] = Object.values(import.meta.glob("../../../models/models.glb", { eager: true, query: "?url", import: "default" }));
  if (!address) return null;
  try {
    return readModels(new Uint8Array(await (await fetch(String(address))).arrayBuffer()));
  } catch (e) {
    console.warn("The models cannot be used.", e);
    return null;
  }
}
const models = await loadModels();

/** Everything that is built: `collection` knows what, `structures` puts it into the world. */
const Building = {
  create: () => ({
    collection: new Collection({ kits: builtinKits, terrain }),
    /** @type {ShallotStructures | null} */
    structures: null,
    /** @type {{ id: string, from: [number, number, number] } | null} */
    drawing: null,
    count: 0,
  }),
};

/** @param {World} world */
function setup(world) {
  const { Body, BodyType, Camera, DirectionalLight, GlobalAmbientLight, HeightFields, lookAtRotation, Materials, Meshes, MeshInstance, MeshMaterial, Shape, ShapeKind, StandardMaterial, StandardRenderer, Transform } = shallot;

  const field = groundMesh();
  const ground = world.create();
  world.add(ground, Transform);
  world.add(ground, MeshInstance, { mesh: world.resource(Meshes).add(field.mesh) });
  world.add(ground, MeshMaterial, world.resource(Materials).add(StandardMaterial({ perceptualRoughness: 1 })));
  const half = ((field.n - 1) * field.step) / 2;
  const solid = world.create();
  world.add(solid, Transform, { translation: [-half, 0, -half] });
  world.add(solid, Body, { type: BodyType.Static });
  world.add(solid, Shape, {
    kind: ShapeKind.HeightField,
    geometry: world.resource(HeightFields).add({ name: "ground", heights: field.heights, scale: [field.step, 1, field.step], countX: field.n, countZ: field.n, globalMinimumHeight: field.low, globalMaximumHeight: field.high }),
  });

  const ambient = world.resource(GlobalAmbientLight);
  ambient.color = 0xd4e2ff;
  ambient.brightness = 700;
  const sun = world.create();
  world.add(sun, Transform, { rotation: lookAtRotation(0, 0, 0, 0.7, -0.9, -0.6) });
  world.add(sun, DirectionalLight, { color: 0xfff0d8, illuminance: 8000, shadowMapsEnabled: 1, numCascades: 2, maximumDistance: 90, firstCascadeFarBound: 25, shadowNormalBias: 1.8 });

  const camera = world.create();
  world.add(camera, Camera, { fov: 60, far: 400, clearColor: 0xb9c7cf });
  world.add(camera, StandardRenderer);
  if (overview) world.add(camera, Transform, { translation: [14, 20, 38], rotation: lookAtRotation(14, 20, 38, 6, 0, 0) });
  else {
    world.add(camera, Transform);
    addWalker(world, camera, [2, terrain.height(2, 7), 7], 0.7);
    shallot.requirePointerLock(world, true);
  }

  const building = world.resource(Building);
  building.structures = new ShallotStructures(world, { ...shallot, flushMeshes }, { library: createPartLibrary({ models }), looks: partLooks({ models }), colliders: true, terrain });
  for (const [id, placement] of village()) building.collection.set(id, placement);
  sync(world);
}

/** Generate what has changed and show it. @param {World} world @param {"instances" | "merged"} [mode] */
function sync(world, mode) {
  const { collection, structures } = world.resource(Building);
  const changes = collection.update();
  structures?.apply(changes, (id) => collection.kit(id), { mode });
}

/** Press B to start a fence where you stand, walk, press B again to finish it. @type {import("@dylanebert/shallot").System} */
const drawFence = {
  name: "draw-fence",
  group: "simulation",
  update(world) {
    const building = world.resource(Building);
    const { now, started } = world.resource(Walker);
    if (!started) return;
    /** @type {[number, number, number]} */
    const feet = [now[0], 0, now[2]];
    const pressed = world.resource(shallot.Devices).keys.pressed.has("KeyB");
    if (pressed && building.drawing) {
      const { id } = building.drawing;
      building.drawing = null;
      // Finished: join it with everything else in its map square.
      const layout = building.collection.layout(id);
      const kit = layout && building.collection.kit(layout.kit);
      if (kit) building.structures?.set(id, layout, kit, { mode: "merged" });
      building.structures?.flush();
      return;
    }
    if (pressed) building.drawing = { id: `own-${++building.count}`, from: feet };
    if (!building.drawing) return;
    const { id, from } = building.drawing;
    if (Math.abs(from[0] - feet[0]) + Math.abs(from[2] - feet[2]) < 0.5) return;
    building.collection.set(id, place("wattle-fence", { type: "line", points: [from, feet] }, building.count));
    // One entity per part while it changes every frame.
    sync(world, "instances");
  },
};

/** @type {import("@dylanebert/shallot").Plugin} */
const Field = {
  name: "ScallionField",
  dependencies: [shallot.CharacterPlugin, shallot.InputPlugin, shallot.StandardPhysicsPlugin, shallot.MeshPlugin],
  recovery: "stateless",
  initialize(world) {
    setup(world);
    Object.assign(globalThis, { scallion: { world, building: world.resource(Building), walker: world.resource(Walker), sync: () => sync(world) } });
  },
  systems: [...walkerSystems, drawFence],
};

const help = /** @type {HTMLElement} */ (document.querySelector("#help"));
const error = /** @type {HTMLElement} */ (document.querySelector("#error"));
help.textContent = overview ? "Overview" : "Click to look around\nW A S D walk, Shift run, Space jump\nB starts a fence, B again finishes it";
try {
  await shallot.runApp({ plugins: [Field] });
} catch (e) {
  error.hidden = false;
  error.textContent = `This example could not start: ${e instanceof Error ? e.message : e} It needs a browser with WebGPU.`;
  throw e;
}

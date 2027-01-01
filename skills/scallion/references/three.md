<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Into a three.js game

Tested with three.js 0.188 and `WebGLRenderer`. The adapter needs 0.160 or newer; that lower limit comes from reading the
source of 0.160, it was not run there. The recommended way is to load the `.scallion` file itself: after a change you only save
the file again, and the game can build and change structures while it runs.

The code is TypeScript for Vite. The types of three.js come from `@types/three`. Each block is a file of its own; the name
stands in its first line. The page itself, `index.html`, only loads `game.ts`:

```html
<!doctype html>
<meta charset="utf-8" />
<style>body { margin: 0; } canvas { display: block; }</style>
<body><script type="module" src="./game.ts"></script></body>
```

## The ground

Scallion builds no ground. The game needs one, and the same height function must shape what is drawn and where things stand.

```ts
// ground.ts
import { Mesh, MeshLambertMaterial, PlaneGeometry } from "three";
import type { Terrain } from "@antxnius/scallion";

/** The height of your ground at every place. Here it is flat. */
export const ground: Terrain = { height: (_x, _z) => 0 };

/** A square of ground around the middle, with a point every `step` metres. */
export function groundMesh(size = 320, step = 1): Mesh {
  const cells = Math.round(size / step);
  const geometry = new PlaneGeometry(size, size, cells, cells).rotateX(-Math.PI / 2);
  const places = geometry.getAttribute("position");
  for (let i = 0; i < places.count; i++) places.setY(i, ground.height(places.getX(i), places.getZ(i)));
  geometry.computeVertexNormals();
  // Moved back a little, so that it does not show through the paths and meadows that lie on it.
  const material = new MeshLambertMaterial({ color: 0x7c8a55, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}
```

- For hills, change only `height`, for example to `Math.sin(x * 0.06) * Math.cos(z * 0.05) * 1.5`. Heights in the file count
  from the ground, so the same yard fits. Fences and paths follow the ground, a house stays level on its lowest place.
- Paths lie only 1 to 3 cm above the ground. Keep `step` at 1 m or less on hills, otherwise the ground cuts through them.
- `Math.sin` may differ in its last digits from browser to browser. If all players must get the same, use `dmath.sin` from
  `@antxnius/scallion`.

## The project file

```ts
// structures.ts
/// <reference types="vite/client" />
import { Group } from "three";
import { Collection } from "@antxnius/scallion";
import { partLooks } from "@antxnius/scallion/export";
import { builtinKits } from "@antxnius/scallion/kits";
import { readModels } from "@antxnius/scallion/models";
import modelsUrl from "@antxnius/scallion/models/models.glb?url";
import { createPartLibrary } from "@antxnius/scallion/parts";
import { loadProject } from "@antxnius/scallion/project";
import { LayoutView, ThreeAssets } from "@antxnius/scallion/three";
import { ground } from "./ground.ts";
import yardUrl from "./yard.scallion?url";

const models = readModels(new Uint8Array(await (await fetch(modelsUrl)).arrayBuffer()));
const yard = loadProject(await (await fetch(yardUrl)).json(), builtinKits, { terrain: ground });
for (const p of yard.problems) console.warn(p.message); // what was left out or changed, and why

/** What is built. */
export const collection = new Collection({ kits: yard.kits, terrain: yard.terrain });
/** Geometry, materials and textures, shared by all views. */
export const assets = new ThreeAssets({ library: createPartLibrary({ models }), looks: partLooks({ models }) });
/** One view for every structure. */
export const views = new Map<string, LayoutView>();
/** Add this to the scene. */
export const structures = new Group();

/** Shows what has changed in the collection since the last call. */
export function sync(): void {
  const { added, changed, removed, failed } = collection.update();
  for (const { id, error } of failed) console.warn(id, error.message);
  for (const { id } of removed) {
    views.get(id)?.dispose();
    views.delete(id);
  }
  for (const { id, layout } of [...added, ...changed]) {
    let view = views.get(id);
    if (!view) {
      view = new LayoutView(assets, { terrain: yard.terrain });
      views.set(id, view);
      structures.add(view.object);
    }
    view.update(layout, collection.kit(layout.kit)!);
  }
}

for (const { id, placement } of yard.placements) collection.set(id, placement);
sync();
await assets.ready();
```

- `assets.ready()` waits until the textures can be drawn. Without it everything is there at once, and the models show a
  plain colour for a moment. If you do not draw all the time, hand `onTexture` to `ThreeAssets` and draw again when it is called.
- Always hand on `yard.terrain`, also if it is flat.
- Make one `ThreeAssets` for the whole game. Create the views in the order of the file, as above: of two paths at the same
  height, the one whose view was made later is on top.
- Structures hidden in the program are left out.
- `?url` is for Vite. With another bundler serve both files yourself. If it does not know the ending, copy
  `node_modules/@antxnius/scallion/models/models.glb` into your public folder. Without `models` everything works too, with plain shapes.

## Light and colours

These values give the look of the Scallion program and its pictures.

```ts
// game.ts
import { Color, DirectionalLight, Fog, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { groundMesh } from "./ground.ts";
import { structures } from "./structures.ts";

const renderer = new WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);

const scene = new Scene();
scene.background = new Color(0xc9d3cf);
scene.fog = new Fog(0xc9d3cf, 45, 150);
scene.add(new HemisphereLight(0xdde9ee, 0x7d7355, 1.7));

const sun = new DirectionalLight(0xfff1d6, 3);
sun.position.set(28, 48, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
// Shadows reach 25 m to each side. Move `sun` and `sun.target` along with the player in a larger world.
Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 130 });
scene.add(sun, sun.target);

scene.add(groundMesh(), structures);

const camera = new PerspectiveCamera(48, 1, 0.1, 500);
camera.position.set(-10, 10, 22);
camera.lookAt(4, 1, 4);

function resize(): void {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
renderer.setAnimationLoop(() => renderer.render(scene, camera));
```

- Leave `outputColorSpace` and `toneMapping` as they are. Tone mapping is off by default; if your game uses it, the colours
  become paler or darker than in the program, and the light has to be adjusted.
- Without a hemisphere light or an environment map, everything in the shade is black.
- Structures cast and receive shadows by themselves; `{ castShadow: false }` in the options of `LayoutView` turns it off.
- See-through surfaces (paths with soft edges, meadows, water) have a negative `renderOrder`. Your own smoke and glass keep 0
  and are drawn over them.

## Building while the game runs

```ts
// build.ts
import { createPlacement } from "@antxnius/scallion";
import { builtinKit } from "@antxnius/scallion/kits";
import { onGround } from "@antxnius/scallion/project";
import { ground } from "./ground.ts";
import { assets, collection, sync, views } from "./structures.ts";

type Point = [number, number, number];

/** Builds a fence, or changes the one with this id. Fast enough to be called on every move of the pointer. */
export function setFence(id: string, from: Point, to: Point): void {
  collection.set(id, createPlacement(builtinKit("wattle-fence")!, { type: "line", points: [from, to] }, { params: { height: 1.2 }, seed: 7 }));
  sync();
}

/** Builds a wall from the left to the right, seen from its front. */
export function setWall(id: string, origin: Point, angle: number, length: number): void {
  const shape = onGround({ type: "face", origin, angle, length, height: 2.4 }, ground);
  collection.set(id, createPlacement(builtinKit("timber-frame-wall")!, shape, { seed: 7 }));
  sync();
}

/** Opens or closes a gate. `number` is its place in the openings of the line, from 0. */
export function setGate(id: string, number: number, open: boolean): void {
  const shape = collection.get(id)?.shape;
  if (shape?.type !== "line") return;
  const openings = shape.openings?.map((o, i) => (i === number ? { ...o, kind: open ? ("gap" as const) : ("gate" as const) } : o));
  collection.change(id, { shape: { ...shape, openings } });
  sync();
}

export function remove(id: string): void {
  collection.remove(id);
  sync();
}

/** Frees everything, for example when the level ends. The views come first, then what they share. */
export function clear(): void {
  for (const id of collection.ids()) collection.remove(id);
  sync();
  views.clear();
  assets.dispose();
}
```

- `setFence` with the same `id` changes the fence: `LayoutView.update()` keeps its buffers where the size allows it.
- three.js frees no memory of the graphics card by itself. `LayoutView.dispose()` takes the view out of the scene and frees its
  buffers, `ThreeAssets.dispose()` the shared geometry, materials and textures.
- Here the heights are real ones, they do not count from the ground as in the file. Lines follow the ground by themselves.
  Walls, areas and spots do not: `onGround()` lifts them, as in `setWall`.
- There is no gate that swings open. `setGate` turns it into a gap, so its leaf disappears, and back again.
- Structures from the file are called `structure-1`, `structure-2` and so on, by their place in the file.
- Over a network only the placement is sent: [examples/multiplayer.md](https://github.com/antxnius/shallot-scallion/blob/main/examples/multiplayer.md).

A complete small page in which you draw fences with the pointer:
[examples/three](https://github.com/antxnius/shallot-scallion/tree/main/examples/three).

## What is under the pointer

```ts
// pick.ts
import type { Raycaster } from "three";
import { structures, views } from "./structures.ts";

/** The structure, the part and the place the ray hits first. Call raycaster.setFromCamera() before. */
export function pick(raycaster: Raycaster) {
  const [hit] = raycaster.intersectObject(structures);
  if (!hit) return null;
  for (const [id, view] of views) {
    const found = view.identify(hit);
    if (found) return { id, part: found.name, point: hit.point };
  }
  return null;
}
```

This tests the real triangles. `collection.pick({ origin, direction })` is quicker for large places and needs no three.js, but
takes the box around every part.

## Collision

three.js has no collision, and the adapter adds none: without more code the player walks through walls. Scallion tells
where the solid boxes are. Every one has a `center`, half sizes `half`, a `rotation` as quaternion `[x, y, z, w]`, and
`walkable` if it is made to stand on.

With a physics library, make one fixed box of each; most libraries take exactly these numbers. Make them again for a
structure when it changes. This was not tried with a certain library.

Without one, this is enough for a person who walks around:

```ts
// walk.ts
import { Quaternion, Vector3 } from "three";
import type { Collection, Collider } from "@antxnius/scallion";
import { ground } from "./ground.ts";

/** All solid boxes. Ask again after something was built or removed. */
export function solids(collection: Collection): Collider[] {
  return collection.ids().flatMap((id) => collection.layout(id)?.colliders ?? []);
}

const middle = new Vector3();
const local = new Vector3();
const nearest = new Vector3();
const turn = new Quaternion();

/** Moves a ball out of a box if it touches it. */
function pushOut(ball: Vector3, radius: number, { center, half, rotation }: Collider): void {
  local.copy(ball).sub(middle.fromArray(center));
  if (local.length() >= radius + Math.hypot(...half)) return;
  // The ball as seen from the box, which then stands straight.
  turn.fromArray(rotation).invert();
  local.applyQuaternion(turn);
  nearest.set(...half).negate().max(local);
  nearest.set(Math.min(nearest.x, half[0]), Math.min(nearest.y, half[1]), Math.min(nearest.z, half[2]));
  const distance = nearest.distanceTo(local);
  if (distance >= radius) return;
  if (distance > 0) local.sub(nearest).multiplyScalar(radius / distance).add(nearest);
  else {
    // The middle of the ball is inside of the box: out through the nearest side.
    const sides = ([0, 1, 2] as const).map((i) => half[i] - Math.abs(local.getComponent(i)));
    const axis = sides.indexOf(Math.min(...sides));
    local.setComponent(axis, (local.getComponent(axis) < 0 ? -1 : 1) * (half[axis] + radius));
  }
  ball.copy(local.applyQuaternion(turn.invert())).add(middle);
}

const ball = new Vector3();

/** Moves a standing person, a pile of balls, out of everything solid. `feet` is changed. */
export function keepOut(feet: Vector3, boxes: readonly Collider[], radius = 0.3, height = 1.7): void {
  // Twice, because leaving one wall may lead into the next one at a corner.
  for (let round = 0; round < 2; round++) {
    for (let i = 1; i < height / radius; i++) {
      const y = Math.min(i * radius, height - radius);
      ball.set(feet.x, feet.y + y, feet.z);
      for (const box of boxes) pushOut(ball, radius, box);
      feet.set(ball.x, ball.y - y, ball.z);
    }
  }
}

/** `feet` is the place, `fall` the speed downwards. */
export type Person = { feet: Vector3; fall: number };

/** Moves a person for a moment, at most 12 m/s fast. `x` and `z` are the speed in metres per second. */
export function walk(person: Person, x: number, z: number, seconds: number, boxes: readonly Collider[]): void {
  const { feet } = person;
  // In steps below 0.3 m, or a fast player gets through a thin wall.
  const steps = Math.ceil(seconds * 60);
  const time = seconds / steps;
  for (let i = 0; i < steps; i++) {
    person.fall = Math.min(person.fall + 9.81 * time, 12);
    feet.add(ball.set(x, -person.fall, z).multiplyScalar(time));
    const low = feet.y;
    keepOut(feet, boxes);
    const floor = ground.height(feet.x, feet.z);
    // Something carries the person. If the fall went on, it would hold them fast at the edge of a low floor.
    if (feet.y > low + 1e-6 || feet.y <= floor) person.fall = 0;
    feet.y = Math.max(feet.y, floor);
  }
}
```

```ts
// player.ts
import { Vector3 } from "three";
import type { Camera } from "three";
import { collection } from "./structures.ts";
import { solids, walk } from "./walk.ts";
import type { Person } from "./walk.ts";

export const player: Person = { feet: new Vector3(0, 0, 14), fall: 0 };
let boxes = solids(collection);
/** Call this after every sync(). */
export const refresh = (): void => void (boxes = solids(collection));

const keys = new Set<string>();
addEventListener("keydown", (e) => keys.add(e.code));
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());
const pressed = (code: string): number => (keys.has(code) ? 1 : 0);

const ahead = new Vector3();
let before = 0;

/** Walks with W, A, S and D to where the camera looks. `time` comes from setAnimationLoop(), in milliseconds. */
export function play(camera: Camera, time: number): void {
  const seconds = Math.min((time - before) / 1000, 0.1);
  before = time;
  camera.getWorldDirection(ahead).setY(0).normalize();
  const [forward, right] = [pressed("KeyW") - pressed("KeyS"), pressed("KeyD") - pressed("KeyA")];
  const speed = 4 / (Math.hypot(forward, right) || 1);
  walk(player, (ahead.x * forward - ahead.z * right) * speed, (ahead.z * forward + ahead.x * right) * speed, seconds, boxes);
  camera.position.copy(player.feet).setY(player.feet.y + 1.6);
}
```

In `game.ts`, call `play(camera, time)` before every picture:
`renderer.setAnimationLoop((time) => { play(camera, time); renderer.render(scene, camera); })`. `PointerLockControls` of
three.js turns the camera with the mouse.

Ground, paths and meadows are not among the boxes. House doors stand open. Gates are closed and solid: call `setGate` and
then `refresh` when the player opens one, or use a `gap` in the file. The head is round: below a beam that is up to 15 cm too
low for a height of 1.7 m, a fast person may still slip through.

## The simple way: a GLB file

`scallion build yard.scallion --out yard.glb --strict`, then load it like any other model. Only for looks: nothing is solid, and
after every change the file has to be built again.

```ts
// model.ts
import { Mesh } from "three";
import type { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export async function loadYard(url: string): Promise<Group> {
  const { scene } = await new GLTFLoader().loadAsync(url);
  // A GLB file says nothing about shadows.
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.receiveShadow = true;
    o.castShadow = !o.material.transparent;
  });
  return scene;
}
```

- `GLTFLoader` of three.js reads both kinds. The merged one, the default, needs the fewest draw calls. The instanced one
  (`--mode instanced`) is much smaller. For the farm of the example that was 56 calls and 9.0 MB against 162 calls and 1.3 MB;
  the adapter needs about as many calls as the instanced file. Shadows are counted in.
- The command builds on flat ground. Put the model at the height of your ground, or use the project file on hills.

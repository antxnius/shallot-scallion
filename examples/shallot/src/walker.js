// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// A person to walk around with: a capsule moved by Shallot's Character, seen through its eyes.

import { Body, BodyType, Character, CharacterPlugin, Devices, GlobalTransform, GroundState, Shape, ShapeKind, Transform } from "@dylanebert/shallot";

const EYE = 0.7; // above the middle of the capsule
const SPEED = 4;

/** @typedef {import("@dylanebert/shallot").World} World */

export const Walker = {
  create: () => ({ eid: 0, camera: 0, yaw: 0, pitch: -0.08, jump: false, before: [0, 0, 0], now: [0, 0, 0], started: false }),
};

/** @param {World} world @param {number} camera @param {[number, number, number]} feet @param {number} yaw */
export function addWalker(world, camera, feet, yaw) {
  const w = world.resource(Walker);
  w.camera = camera;
  w.yaw = yaw;
  w.eid = world.create();
  world.add(w.eid, Transform, { translation: [feet[0], feet[1] + 1.3, feet[2]] });
  world.add(w.eid, Body, { type: BodyType.Kinematic });
  world.add(w.eid, Shape, { kind: ShapeKind.Capsule, capsuleCenter1: [0, -0.4, 0], capsuleCenter2: [0, 0.4, 0], radius: 0.3 });
  world.add(w.eid, Character, { maxSlope: (50 * Math.PI) / 180, pogoRest: 2, steepWalls: 1 });
}

/** @type {import("@dylanebert/shallot").System} */
const look = {
  name: "walker-look",
  group: "setup",
  update(world) {
    const w = world.resource(Walker);
    const { pointer, keys } = world.resource(Devices);
    if (pointer.lock.status === "locked") {
      w.yaw -= pointer.deltaX * 0.002;
      w.pitch = Math.max(-1.5, Math.min(1.5, w.pitch - pointer.deltaY * 0.002));
    }
    if (keys.pressed.has("Space")) w.jump = true;
  },
};

/** @type {import("@dylanebert/shallot").System} */
const walk = {
  name: "walker-walk",
  group: "fixed",
  before: CharacterPlugin.systems,
  update(world) {
    const w = world.resource(Walker);
    if (!w.eid) return;
    const { held } = world.resource(Devices).keys;
    const key = (/** @type {string} */ code) => (held.has(code) ? 1 : 0);
    const forward = key("KeyW") - key("KeyS");
    const side = key("KeyD") - key("KeyA");
    const speed = (SPEED * (held.has("ShiftLeft") ? 2 : 1)) / (Math.sqrt(forward * forward + side * side) || 1);
    const sin = Math.sin(w.yaw);
    const cos = Math.cos(w.yaw);
    const character = world.storage(Character);
    const grounded = character.groundState.get(w.eid) === GroundState.OnGround;
    let up = grounded ? 0 : character.velocity.y.get(w.eid) - 20 / 60;
    if (w.jump && grounded) up = 6;
    w.jump = false;
    character.velocity.set(w.eid, (-forward * sin + side * cos) * speed, up, (-forward * cos - side * sin) * speed);
  },
};

/** @type {import("@dylanebert/shallot").System} */
const remember = {
  name: "walker-remember",
  group: "fixed",
  after: CharacterPlugin.systems,
  update(world) {
    const w = world.resource(Walker);
    if (!w.eid || !world.has(w.eid, GlobalTransform)) return;
    const { x, y, z } = world.storage(GlobalTransform).translation;
    w.before = w.now;
    w.now = [x.get(w.eid), y.get(w.eid), z.get(w.eid)];
    if (!w.started) w.before = w.now;
    w.started = true;
  },
};

/** @type {import("@dylanebert/shallot").System} */
const follow = {
  name: "walker-camera",
  group: "simulation",
  update(world) {
    const w = world.resource(Walker);
    if (!w.started) return;
    // The body moves 60 times a second; the picture is drawn in between.
    const a = world.time.fixedAlpha;
    const p = w.now.map((v, i) => w.before[i] + (v - w.before[i]) * a);
    const t = world.storage(Transform);
    t.translation.set(w.camera, p[0], p[1] + EYE, p[2]);
    const [sy, cy, sp, cp] = [Math.sin(w.yaw / 2), Math.cos(w.yaw / 2), Math.sin(w.pitch / 2), Math.cos(w.pitch / 2)];
    t.rotation.set(w.camera, cy * sp, sy * cp, -sy * sp, cy * cp);
  },
};

export const walkerSystems = [look, walk, remember, follow];

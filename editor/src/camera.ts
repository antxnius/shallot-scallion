// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Lets the camera glide to its goal. Works without a page, so that it can be tested.

/** Where the camera looks (x, y, z), from which direction, and from how far away. */
export type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; range: number };

const KEYS = ["x", "y", "z", "yaw", "pitch", "range"] as const;
/** Seconds after which about two thirds of the way are done. */
export const GLIDE = { wheel: 0.075, key: 0.1, view: 0.12, release: 0.11, height: 0.12 };
/** Only movements of the last milliseconds before letting go count, and only if they were not over. */
const TRAIL = 90;
const PAUSE = 45;

export const LIMITS = { pitch: [0.06, 1.56], range: [1.5, 120] } as const;
const clamp = (v: number, [lo, hi]: readonly [number, number]): number => Math.max(lo, Math.min(hi, v));

/** The same direction as `yaw`, reached from `from` by the short way round. */
export function nearestTurn(yaw: number, from: number): number {
  return yaw + Math.round((from - yaw) / (2 * Math.PI)) * 2 * Math.PI;
}

/** How much closer or further one wheel event brings the camera, and how softly. */
export function wheelZoom(e: { deltaY: number; deltaMode: number; ctrlKey: boolean }): { factor: number; glide: number } {
  const delta = Math.max(-300, Math.min(300, e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 300 : 1)));
  // Trackpads send many small steps that are already smooth, so they are followed closely.
  const fine = Math.abs(delta) < 40;
  // Two fingers on a trackpad arrive as a wheel with the Ctrl key, in much smaller numbers.
  return { factor: Math.exp(delta * (e.ctrlKey && fine ? 0.01 : 0.0011)), glide: fine ? 0.03 : GLIDE.wheel };
}

export class Glide {
  /** Where the camera is and where it is going. The height follows the ground by itself. */
  readonly now: Pose;
  readonly goal: Pose;
  /** False jumps to every goal at once, for people who do not want movement. */
  smooth = true;
  moving = false;

  private readonly edge: number;
  private readonly ground: (x: number, z: number) => number;
  private seconds = GLIDE.view;
  private trail: { time: number; pose: Pose }[] = [];

  constructor(pose: Pose, edge: number, ground: (x: number, z: number) => number) {
    this.now = { ...pose };
    this.goal = { ...pose };
    this.edge = edge;
    this.ground = ground;
  }

  private limit(p: Pose): void {
    p.pitch = clamp(p.pitch, LIMITS.pitch);
    p.range = clamp(p.range, LIMITS.range);
    p.x = clamp(p.x, [-this.edge, this.edge]);
    p.z = clamp(p.z, [-this.edge, this.edge]);
  }

  /** Be there at once. */
  jump(pose: Partial<Pose>): void {
    Object.assign(this.now, pose);
    this.limit(this.now);
    this.now.y = this.ground(this.now.x, this.now.z);
    Object.assign(this.goal, this.now);
    this.moving = false;
  }

  /** Follow the hand at once. What is still gliding goes on. */
  push(by: Partial<Pose>): void {
    for (const p of [this.now, this.goal]) {
      p.x += by.x ?? 0;
      p.z += by.z ?? 0;
      p.yaw += by.yaw ?? 0;
      p.pitch += by.pitch ?? 0;
      p.range *= by.range ?? 1;
      this.limit(p);
    }
    this.moving = true;
  }

  /** Glide there. */
  aim(goal: Partial<Pose>, seconds: number): void {
    Object.assign(this.goal, goal);
    this.limit(this.goal);
    this.seconds = seconds;
    this.moving = true;
  }

  /** Stay where the camera is, also in its height. */
  stop(): void {
    Object.assign(this.goal, this.now);
    this.moving = false;
    this.trail = [];
  }

  /** Remember the movement of the hand for release(). */
  track(time: number): void {
    this.trail.push({ time, pose: { ...this.now } });
    while (this.trail.length > 2 && time - this.trail[0].time > TRAIL) this.trail.shift();
  }

  /** The hand lets go: run out a little. */
  release(time: number): void {
    const { trail } = this;
    this.trail = [];
    if (!this.smooth || trail.length < 2) return;
    const [a, b] = [trail[0], trail[trail.length - 1]];
    const passed = Math.max(16, b.time - a.time);
    if (time - b.time > PAUSE) return;
    // Easing towards a goal at speed * seconds starts with just this speed.
    const run = (GLIDE.release * 1000) / passed;
    const far = this.now.range * 0.7;
    const way = (v: number, most: number): number => clamp(v * run, [-most, most]);
    const p = b.pose;
    this.aim({ x: this.now.x + way(p.x - a.pose.x, far), z: this.now.z + way(p.z - a.pose.z, far), yaw: this.now.yaw + way(p.yaw - a.pose.yaw, 0.7), pitch: this.now.pitch + way(p.pitch - a.pose.pitch, 0.4) }, GLIDE.release);
  }

  /** Go on for some seconds. Two short steps lead to the same place as a long one. Returns whether anything moved. */
  step(seconds: number): boolean {
    if (!this.moving) return false;
    const { now, goal } = this;
    const share = this.smooth ? 1 - Math.exp(-seconds / this.seconds) : 1;
    for (const key of ["x", "z", "yaw", "pitch"] as const) now[key] += (goal[key] - now[key]) * share;
    // Distances are felt as ratios.
    now.range *= (goal.range / now.range) ** share;
    goal.y = this.ground(now.x, now.z);
    now.y += (goal.y - now.y) * (this.smooth ? 1 - Math.exp(-seconds / GLIDE.height) : 1);
    // Less than half a pixel is left.
    const small = now.range * 3e-4;
    if (Math.abs(goal.x - now.x) + Math.abs(goal.z - now.z) < small && Math.abs(goal.y - now.y) < small && Math.abs(goal.yaw - now.yaw) + Math.abs(goal.pitch - now.pitch) < 3e-4 && Math.abs(goal.range / now.range - 1) < 3e-4) {
      for (const key of KEYS) now[key] = goal[key];
      this.moving = false;
    }
    return true;
  }
}

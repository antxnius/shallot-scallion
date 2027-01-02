// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Runs a kit over a shape. Every node gets a context with its position, size, variables and a
// random key; containers create new contexts for the nodes inside them.

import { Builder, MeshData, toleranceOf } from "./builder.ts";
import { ScallionError, unwrap } from "./check.ts";
import { bendAt, buildCurve, cornersOf, mapDistance, offsetCurve, sampleCurve, straight } from "./curve.ts";
import type { Curve } from "./curve.ts";
import { clamp, cosDeg, hypot2, hypot3, sinDeg, tanDeg } from "./dmath.ts";
import { evaluate, ExpressionError } from "./expression.ts";
import type { Scope, Value } from "./expression.ts";
import { mix, random01, randomSigned } from "./hash.ts";
import { resolveLimits } from "./limits.ts";
import { resolveParams } from "./params.ts";
import { cleanLoop, cutInterval, distanceToLoops, insideLoops, intersectIntervals, loopArea, refine, rowIntervals, triangulate } from "./polygon.ts";
import type { Loop, PolyPoint, Triangulation } from "./polygon.ts";
import { endStyle, roadCurve, roadLine, roadSize, roadValue } from "./road-kit.ts";
import { buildRoad } from "./road-mesh.ts";
import type { BuiltRoad } from "./road-mesh.ts";
import { validateShape } from "./shape.ts";
import type {
  AlongNode,
  AreaShape,
  FaceOpening,
  FillNode,
  GenerateOptions,
  GridNode,
  Kit,
  Layout,
  LineOpening,
  LineSource,
  Node,
  Num,
  Params,
  PartNode,
  LineShape,
  RepeatNode,
  RoadNode,
  RoofNode,
  ScatterNode,
  Shape,
  StackNode,
  StripNode,
  SurfaceLook,
  Terrain,
  Vec3,
} from "./types.ts";
import { prepareKit } from "./validate.ts";
import type { PreparedKit } from "./validate.ts";
import { IDENTITY, qalong, qeuler, qmul, qnorm, qrot, qyaw } from "./vec.ts";
import type { Quat } from "./vec.ts";

/** Opening on the wall plane of a box: x from the centre, y from the bottom. */
interface WallOpening {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  kind: "gate" | "gap" | "door" | "window";
  /** Place in the list of the shape. */
  id: number;
}

interface Region {
  /** Outline in the wall plane, or null for the full rectangle. */
  outline: Loop | null;
  openings: WallOpening[];
}

interface Context {
  space: "line" | "area" | "box";
  /** Frame: bottom centre, rotation and uniform scale. */
  p: Vec3;
  q: Quat;
  s: number;
  /** Collected offset while still on a line (y, z) or area (x, y, z). */
  shift: Vec3;
  region: Region | null;
  tint: Vec3;
  key: number;
  node: number;
  vars: ReadonlyMap<string, Value> | null;
  index: number;
  count: number;
  t: number;
  length: number;
  height: number;
  width: number;
  segment: number;
  drop: number;
  /** Degrees by which the line turns at a post, positive to the left. */
  bend: number;
  /** Which hole of the area a line follows. */
  hole: number;
  row: number;
  column: number;
  rows: number;
  columns: number;
  edge: number;
}

interface Opening {
  a: number;
  b: number;
  y0: number;
  y1: number;
  kind: WallOpening["kind"];
  id: number;
  /** One of the two halves of an opening across the start of a closed line. */
  seam?: boolean;
  /** Not on the line at all. Reported once, not by every node. */
  outside?: boolean;
  /** A junction or a built end of a road. Nothing is said about it. */
  quiet?: boolean;
  /** Only on this side of a road, and only further away from its middle than `free`. */
  side?: 1 | -1;
  free?: number;
}

/** A line to follow, in the coordinates of a frame. */
interface LineRef {
  curve: Curve;
  p: Vec3;
  q: Quat;
  s: number;
  lift: number;
  /** Root lines and areas stand on the terrain. */
  world: boolean;
  openings: Opening[];
}

interface AreaData {
  /** Loops as [x, z, y]; the first is the outline. */
  loops: Loop[];
  avoid: Vec3[];
  flat: boolean;
  mesh: Triangulation | null;
}

/** Where the parts of an opening are measured: a point of the line, its directions and the half width. */
interface Measure {
  id: number;
  p: Vec3;
  along: Vec3;
  across: Vec3;
  half: number;
  scale: number;
}

/** What the kit puts into the wall beside an opening, in metres from its edge. */
interface Beside {
  /** Parts of the opening itself, such as the frame of a door. */
  frame: number;
  /** Posts that stand on the edge. */
  post: number;
  /** A part did not fit into the short piece between this opening and the next one or the end. */
  tight: boolean;
}

/** The piece of a drawn line between an opening and the next one, a corner or the end of the line. */
interface Piece {
  /** Openings before and after it, by their place in the list of the shape. */
  ids: [number | null, number | null];
  /** What else ends it. */
  end: "start" | "end" | "corner" | null;
  /** Metres of the drawn line. */
  size: number;
  /** Length at which a node in which a part did not fit has its full spacing. 0 if everything fitted. */
  spacing: number;
  /** One for every node that fills the piece: builds it again with another length. */
  trials: ((size: number) => void)[];
}

// Channels for keyed random numbers.
const R_CHANCE = 1;
const R_VARIABLE = 2;
const R_POSITION = 3;
const R_ROTATION = 6;
const R_SCALE = 9;
const R_SHADE = 10;
const R_CHOICE = 11;
const R_PLACE = 12;
const R_FALLOFF = 14;
const R_TURN = 15;
const R_CUT = 16;
const R_USER = 1000;

const MIN_SPACING = 0.01;
const JOIN = 0.02;
/** Distances below this come from rounding: the edges of an opening given by its middle lie on half centimetres. */
const ROUNDING = 0.0075;
/** Shorter pieces beside an opening are blamed on the opening if something does not fit there. */
const SHORT = 0.3;
/** Distances to keep are searched and named in steps of this size. */
const NOTCH = 0.05;
/** A distance counts if this many longer steps are fine too. */
const RUN = 5;
/** Lengths tried for one piece, pieces of one shape and nodes in one piece that are looked at. */
const MAX_TRIES = 64;
const MAX_PIECES = 64;

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

class Generator implements Scope {
  readonly kit: PreparedKit;
  out: Builder;
  readonly params: Params;
  readonly terrain: Terrain | null;
  curve: Curve | null = null;
  lineOpenings: Opening[] = [];
  area: AreaData | null = null;
  /** The drawn road, if the kit makes one. */
  road: LineShape | null = null;
  readonly marks = new Map<string, Vec3[]>();
  /** What stands beside each opening, by its place in the list of the shape. */
  private readonly beside = new Map<number, Beside>();
  /** Openings of a wall that had to give way to one above or below them. */
  private readonly trimmed = new Set<number>();
  private measure: Measure | null = null;
  /** The openings beside the short piece that is being built. */
  private short: readonly number[] = [];
  private readonly pieces = new Map<string, Piece>();
  /** Set by every part that does not fit. */
  private misfit = false;
  private current!: Context;

  constructor(kit: PreparedKit, out: Builder, params: Params, terrain: Terrain | null) {
    this.kit = kit;
    this.out = out;
    this.params = params;
    this.terrain = terrain;
  }

  // --- numbers -------------------------------------------------------------------------------

  get(name: string): Value | undefined {
    const c = this.current;
    switch (name) {
      case "index":
        return c.index;
      case "count":
        return c.count;
      case "t":
        return c.t;
      case "length":
        return c.length;
      case "height":
        return c.height;
      case "width":
        return c.width;
      case "random":
        return random01(c.key, R_VARIABLE);
      case "segment":
        return c.segment;
      case "drop":
        return c.drop;
      case "bend":
        return c.bend;
      case "row":
        return c.row;
      case "column":
        return c.column;
      case "rows":
        return c.rows;
      case "columns":
        return c.columns;
      case "edge":
        return c.edge;
    }
    const own = c.vars?.get(name);
    if (own !== undefined) return own;
    const key = name.startsWith("param.") ? name.slice(6) : name;
    if (!Object.hasOwn(this.params, key)) return undefined;
    const v = this.params[key];
    return typeof v === "boolean" ? (v ? 1 : 0) : v;
  }

  rand(channel: number): number {
    return random01(this.current.key, R_USER + channel);
  }

  value(v: Num, c: Context): Value {
    if (typeof v === "number") return v;
    const ast = this.kit.expressions.get(v);
    this.out.charge(c.node, v.length);
    this.current = c;
    try {
      const r = ast ? evaluate(ast, this) : 0;
      if (typeof r === "string" || Number.isFinite(r)) return r;
      this.out.warn("expression", c.node, () => `"${v}" has no finite result, using 0`);
    } catch (e) {
      if (!(e instanceof ExpressionError)) throw e;
      this.out.warn("expression", c.node, () => `"${v}": ${e.message}, using 0`);
    }
    return 0;
  }

  num(v: Num | undefined, c: Context, fallback = 0): number {
    if (v === undefined) return fallback;
    if (typeof v === "number") return v;
    const r = this.value(v, c);
    if (typeof r === "number") return clamp(r, -1e6, 1e6);
    this.out.warn("expression", c.node, () => `"${v}" is text, a number is needed; using 0`);
    return 0;
  }

  vec(v: [Num, Num, Num], c: Context): Vec3 {
    return [this.num(v[0], c), this.num(v[1], c), this.num(v[2], c)];
  }

  // --- contexts ------------------------------------------------------------------------------

  /** Shift a context by a vector in its own directions. */
  move(c: Context, v: Vec3): void {
    const d = qrot(c.q, v[0] * c.s, v[1] * c.s, v[2] * c.s);
    c.p = add(c.p, d);
    if (c.space !== "box") c.shift = add(c.shift, c.space === "line" ? [0, v[1], v[2]] : v);
  }

  /** Context of a box placed at a local position of a frame. */
  box(c: Context, frame: { p: Vec3; q: Quat; s: number }, local: Vec3, q: Quat, key: number, more: Partial<Context>): Context {
    const d = qrot(frame.q, local[0] * frame.s, local[1] * frame.s, local[2] * frame.s);
    return { ...c, space: "box", p: add(frame.p, d), q: frame.q === IDENTITY ? q : qmul(frame.q, q), s: frame.s, shift: [0, 0, 0], region: null, key, ...more };
  }

  mark(id: string, p: Vec3): void {
    const list = this.marks.get(id);
    if (list) list.push(p);
    else this.marks.set(id, [p]);
  }

  visit(node: Node, parent: Context): void {
    const id = this.kit.nodeIndex.get(node);
    if (id === undefined || !this.out.step(id)) return;
    const c: Context = { ...parent, node: id, key: mix(parent.key, this.kit.nodeHashes[id]) };
    if (node.type === "road") return this.buildRoad(node, c);
    if (node.vars) {
      const vars = new Map(parent.vars ?? []);
      this.out.charge(id, vars.size * 5);
      c.vars = vars;
      for (const name of Object.keys(node.vars)) vars.set(name, this.value(node.vars[name], c));
    }
    if (node.when !== undefined) {
      const on = this.value(node.when, c);
      if (on === 0 || on === "") return;
    }
    if (node.chance !== undefined && random01(c.key, R_CHANCE) >= this.num(node.chance, c)) return;
    if (node.offset) this.move(c, this.vec(node.offset, c));
    const j = node.jitter;
    if (j?.position) {
      const a = this.vec(j.position, c);
      this.move(c, [a[0] * randomSigned(c.key, R_POSITION), a[1] * randomSigned(c.key, R_POSITION + 1), a[2] * randomSigned(c.key, R_POSITION + 2)]);
    }
    if (node.rotate) c.q = qmul(c.q, qeuler(...this.vec(node.rotate, c)));
    if (j?.rotate) {
      const a = this.vec(j.rotate, c);
      c.q = qmul(c.q, qeuler(a[0] * randomSigned(c.key, R_ROTATION), a[1] * randomSigned(c.key, R_ROTATION + 1), a[2] * randomSigned(c.key, R_ROTATION + 2)));
    }
    if (node.scale !== undefined) c.s *= clamp(this.num(node.scale, c), 0.01, 100);
    if (j?.scale !== undefined) c.s *= Math.max(0.05, 1 + clamp(this.num(j.scale, c), 0, 1) * randomSigned(c.key, R_SCALE));
    // Nested nodes multiply, so the product needs a bound of its own.
    c.s = clamp(c.s, 0.001, 1000);
    if (node.tint) {
      const t = this.vec(node.tint, c);
      c.tint = [c.tint[0] * clamp(t[0], 0, 4), c.tint[1] * clamp(t[1], 0, 4), c.tint[2] * clamp(t[2], 0, 4)];
    }
    if (j?.shade !== undefined) {
      const f = 1 + clamp(this.num(j.shade, c), 0, 1) * randomSigned(c.key, R_SHADE);
      c.tint = [c.tint[0] * f, c.tint[1] * f, c.tint[2] * f];
    }
    if (node.tint || j?.shade !== undefined) c.tint = [Math.min(c.tint[0], 16), Math.min(c.tint[1], 16), Math.min(c.tint[2], 16)];
    const items = node.type === "along" || node.type === "grid" || node.type === "scatter";
    if (!items && node.id !== undefined && this.kit.marked.has(node.id)) this.mark(node.id, c.p);

    switch (node.type) {
      case "part":
        return this.part(node, c);
      case "group":
        if (node.collider) {
          const size = this.vec(node.collider.size, c);
          const at = node.collider.offset ? this.vec(node.collider.offset, c) : [0, 0, 0];
          if (size[0] > 0 && size[1] > 0 && size[2] > 0) {
            this.out.box(c.p, qnorm(c.q), at.map((v) => v * c.s) as Vec3, size.map((v) => v * c.s) as Vec3, node.collider.walkable === true, id);
          }
        }
        for (const child of node.children) this.visit(child, c);
        return;
      case "choice": {
        const weights = node.options.map((o) => Math.max(0, this.num(o.weight, c, 1)));
        let r = random01(c.key, R_CHOICE) * weights.reduce((a, b) => a + b, 0);
        for (let i = 0; i < weights.length; i++) {
          r -= weights[i];
          if (r < 0) return this.visit(node.options[i].node, c);
        }
        return;
      }
      case "repeat":
        return this.repeat(node, c);
      case "stack":
        return this.stack(node, c);
      case "along":
        for (const k of this.perHole(node.on, c)) this.along(node, k);
        return;
      case "grid":
        return this.grid(node, c);
      case "scatter":
        return this.scatter(node, c);
      case "strip":
        for (const k of this.perHole(node.on, c)) this.strip(node, k);
        return;
      case "fill":
        return this.fill(node, c);
      case "roof":
        return this.roof(node, c);
    }
  }

  // --- simple nodes --------------------------------------------------------------------------

  part(node: PartNode, c: Context): void {
    const names = Array.isArray(node.part) ? node.part : [node.part];
    const wanted = [node.length, node.height, node.width].map((v) => (v === undefined ? null : this.num(v, c)));
    if (wanted.some((v) => v !== null && v <= 0)) {
      this.misfit = true;
      this.out.warn("skipped-part", c.node, () => `${names[0]}: wanted size is not above 0`);
      return;
    }
    // Choose the part and number of pieces with the least change in size.
    let best = { name: names[0], n: 1, axis: 0, miss: Infinity, change: Infinity, scale: [1, 1, 1] as Vec3 };
    let why = "";
    for (const name of names) {
      const def = this.kit.kit.parts[name];
      const ranges = toleranceOf(def);
      const axis = def.axis === "y" ? 1 : def.axis === "z" ? 2 : 0;
      const target = wanted[axis];
      const pieces = [1];
      if (node.tile && target !== null) {
        const n = target / def.size[axis];
        pieces[0] = Math.max(1, Math.floor(n + 1e-9));
        pieces.push(pieces[0] + 1);
      }
      for (const n of pieces) {
        const scale: Vec3 = [1, 1, 1];
        let miss = 0;
        let change = 0;
        for (let i = 0; i < 3; i++) {
          const want = wanted[i];
          if (want === null) continue;
          const ratio = want / def.size[i] / (i === axis ? n : 1);
          scale[i] = clamp(ratio, ranges[i][0], ranges[i][1]);
          const off = Math.abs(ratio - scale[i]);
          // Differences below a tenth of a millimetre are rounding, not misfit.
          if (off * def.size[i] > 1e-4) miss = Math.max(miss, off);
          change += Math.abs(ratio - 1);
        }
        const better = miss < best.miss - 1e-9 || (miss <= best.miss + 1e-9 && (n < best.n || (n === best.n && change < best.change - 1e-9)));
        if (best.miss === Infinity || better) {
          best = { name, n, axis, miss, change, scale };
          if (miss > 0) why = `${name} (${def.size.join(" x ")} m) cannot be fitted to ${wanted.map((v) => (v === null ? "-" : Math.round(v * 1000) / 1000)).join(" x ")} m`;
        }
      }
    }
    if (best.miss > 0) {
      this.misfit = true;
      for (const id of this.short) this.besideOf(id).tight = true;
      if (node.misfit === "skip") {
        this.out.warn("skipped-part", c.node, () => `${why}, left out`);
        return;
      }
      this.out.warn("stretch", c.node, () => `${why}, using the nearest allowed size`);
    }
    const { n, axis, scale } = best;
    const q = qnorm(c.q);
    const s: Vec3 = [scale[0] * c.s, scale[1] * c.s, scale[2] * c.s];
    if (n === 1) {
      this.out.instance(best.name, c.p, q, s, c.tint, c.node);
      if (this.measure) this.reach(this.measure, best.name, c.p, q, s);
      return;
    }
    const piece = this.kit.kit.parts[best.name].size[axis] * s[axis];
    for (let i = 0; i < n && this.out.step(c.node); i++) {
      const d = axis === 1 ? i * piece : (i - (n - 1) / 2) * piece;
      const v = qrot(c.q, axis === 0 ? d : 0, axis === 1 ? d : 0, axis === 2 ? d : 0);
      this.out.instance(best.name, add(c.p, v), q, s, c.tint, c.node);
      if (this.measure) this.reach(this.measure, best.name, add(c.p, v), q, s);
    }
  }

  repeat(node: RepeatNode, c: Context): void {
    const count = Math.floor(this.num(node.count, c) + 1e-9);
    const step = node.step ? this.vec(node.step, c) : ([0, 0, 0] as Vec3);
    const ring = node.ring === undefined ? null : this.num(node.ring, c);
    const first = node.center === false || ring !== null ? 0 : (count - 1) / 2;
    for (let i = 0; i < count && !this.out.stopped; i++) {
      const k: Context = { ...c, key: mix(c.key, i), index: i, count, t: count > 1 ? i / (count - 1) : 0 };
      const d = i - first;
      this.move(k, [step[0] * d, step[1] * d, step[2] * d]);
      if (ring !== null) {
        const a = (360 * i) / count;
        this.move(k, [cosDeg(a) * ring, 0, -sinDeg(a) * ring]);
        if (c.space === "box") k.q = qmul(k.q, qeuler(0, a, 0));
      }
      this.visit(node.node, k);
    }
  }

  stack(node: StackNode, c: Context): void {
    const count = node.count === undefined ? node.items.length : Math.floor(this.num(node.count, c) + 1e-9);
    let y = 0;
    for (let i = 0; i < count && !this.out.stopped; i++) {
      const item = node.items[i % node.items.length];
      const k: Context = { ...c, key: mix(c.key, i), index: i, count, t: count > 1 ? i / (count - 1) : 0 };
      const rise = Math.max(0, this.num(item.rise, k));
      this.move(k, [0, y, 0]);
      k.height = rise;
      this.visit(item.node, k);
      y += rise;
    }
  }

  // --- lines ---------------------------------------------------------------------------------

  /** A node on the line "holes" runs once for every hole of the area. */
  perHole(on: LineSource | undefined, c: Context): Context[] {
    if (on !== "holes" || c.space !== "area" || !this.area) return [c];
    return this.area.loops.slice(1).map((_, i) => ({ ...c, hole: i + 1, key: mix(c.key, i) }));
  }

  /** The line a node follows. Returns null if there is none (degenerate shape). */
  line(on: LineSource | undefined, c: Context): LineRef | null {
    if (c.space === "box") {
      const l = c.length / 2;
      const w = c.width / 2;
      const frame = { p: c.p, q: c.q, s: c.s, lift: 0, world: false, openings: [] as Opening[] };
      if (on === "outline") {
        const curve = buildCurve([[-l, 0, w], [l, 0, w], [l, 0, -w], [-l, 0, -w]], true, false);
        return curve ? { ...frame, curve } : null;
      }
      const y = on === "top" ? c.height : 0;
      const ends: [Vec3, Vec3] =
        on === "front" ? [[-l, 0, w], [l, 0, w]]
        : on === "back" ? [[l, 0, -w], [-l, 0, -w]]
        : on === "left" ? [[-l, 0, -w], [-l, 0, w]]
        : on === "right" ? [[l, 0, w], [l, 0, -w]]
        : [[-l, y, 0], [l, y, 0]];
      const curve = straight(ends[0], ends[1]);
      if (curve.total <= 0) return null;
      if (c.region && (on === undefined || on === "base")) {
        frame.openings = c.region.openings.map((o) => ({ a: o.x0 + l, b: o.x1 + l, y0: o.y0, y1: o.y1, kind: o.kind, id: o.id }));
      }
      return { ...frame, curve };
    }
    const world = { p: [0, 0, 0] as Vec3, q: IDENTITY, s: 1, lift: c.shift[1], world: true };
    if (c.space === "area") {
      if (!this.area) return null;
      const loop = this.area.loops[on === "holes" ? c.hole : 0];
      this.out.charge(c.node, loop.length * 30);
      // Outside on the right of travel, always starting at the first drawn point.
      const pts = loopArea(loop) > 0 === (on !== "holes") ? [loop[0], ...loop.slice(1).reverse()] : loop;
      const curve = buildCurve(pts.map((p): Vec3 => [p[0] + c.shift[0], p[2], p[1] + c.shift[2]]), true, false);
      return curve ? { ...world, curve, openings: [] } : null;
    }
    if (!this.curve) return null;
    const from = this.curve;
    this.out.charge(c.node, from.points.length * (c.shift[2] === 0 ? 1 : 30) + this.lineOpenings.length * 20);
    const curve = offsetCurve(from, c.shift[2]);
    const beside = c.shift[2];
    const openings = this.lineOpenings.filter((o) => !o.side || (o.side * beside > 0 && Math.abs(beside) + 0.25 > (o.free ?? 0))).map((o) => ({ ...o, a: mapDistance(from, curve, o.a), b: mapDistance(from, curve, o.b) }));
    return { ...world, curve, openings };
  }

  groundAt(x: number, z: number): number {
    const y = this.terrain ? this.terrain.height(x, z) : 0;
    return Number.isFinite(y) ? y : 0;
  }

  /** Point on a line including terrain, lift and arch. */
  pointAt(line: LineRef, s: number, ground: string | undefined, arch: number): Vec3 {
    const p = sampleCurve(line.curve, s);
    const base = line.world && this.terrain && ground !== "shape" ? this.groundAt(p.x, p.z) : p.y;
    const t = s / line.curve.total;
    return [p.x, base + line.lift + 4 * arch * t * (1 - t), p.z];
  }

  /** Clip openings to the line and remove overlaps. */
  openingsOf(line: LineRef, from: number, to: number, node: number): Opening[] {
    const out: Opening[] = [];
    // Junctions and ends of a road come first and may overlap each other.
    const quiet = line.openings.filter((o) => o.quiet);
    for (const o of [...line.openings].sort((p, q) => p.a - q.a || p.b - q.b)) {
      const last = out[out.length - 1];
      const a = Math.max(from, o.a, last ? last.b : from);
      if (last && !line.world && last.b - o.a > ROUNDING) this.trimmed.add(last.id).add(o.id);
      const b = Math.min(to, o.b);
      if (b - a >= 0.05) out.push({ ...o, a, b });
      else if (quiet.length) continue;
      // Beside the drawn line the inside of a corner is shorter, so that nothing is left of it there.
      else if (line.world && !o.outside && !o.seam && o.b - o.a < 0.05) this.out.warn("skipped-part", node, () => `openings[${o.id}] (${o.kind}) is too close to a corner, this side of it has no opening`, String(o.id));
      else if (!o.outside && (!o.seam || o.b - o.a >= 0.05)) this.out.warn("skipped-part", node, () => "an opening lies outside the line or behind another one");
    }
    return out;
  }

  along(node: AlongNode, c: Context): void {
    const line = this.line(node.on, c);
    if (!line) return;
    const { curve } = line;
    const arch = this.num(node.arch, c);
    const margin: [number, number] = node.margin && !curve.closed ? [Math.max(0, this.num(node.margin[0], c)), Math.max(0, this.num(node.margin[1], c))] : [0, 0];
    const from = margin[0];
    const to = curve.total - margin[1];
    if (to - from < JOIN) return;
    let spacing = this.num(node.spacing, c);
    if (spacing < MIN_SPACING) {
      const got = spacing;
      this.out.warn("spacing", c.node, () => `spacing ${got} is too small, using ${MIN_SPACING}`);
      spacing = MIN_SPACING;
    }
    const inset = Math.max(0, this.num(node.inset, c));
    const height = this.num(node.height, c, c.height);
    const width = this.num(node.width, c, c.width);
    const nodes = node.openings ?? {};
    const openings = this.openingsOf(line, from, to, c.node);
    // Two halves that meet at the start of a closed line are one opening.
    const head = openings[0];
    const tail = openings[openings.length - 1];
    const wrap = curve.closed && openings.length > 1 && head.seam === true && tail.seam === true && head.a - from < 1e-9 && to - tail.b < 1e-9;

    // Fixed points of the line: ends, corners and edges of openings.
    type Role = "start" | "end" | "corner" | "edge" | "post";
    type Stop = { s: number; role: Role; corner: number };
    const stops: Stop[] = [];
    const corners = cornersOf(curve, cosDeg(clamp(this.num(node.cornerAngle, c, 20), 0, 180)));
    if (!this.out.charge(c.node, curve.points.length * 5 + (corners.length + openings.length) * (openings.length + 20))) return;
    corners.forEach((i, k) => {
      const s = curve.at[i];
      if (s > from + JOIN && s < to - JOIN && !openings.some((o) => s > o.a - JOIN && s < o.b + JOIN)) stops.push({ s, role: "corner", corner: k + 1 });
    });
    for (const o of openings) for (const s of [o.a, o.b]) stops.push({ s, role: "edge", corner: 0 });
    if (!openings.some((o) => o.a < from + JOIN)) stops.push({ s: from, role: !curve.closed ? "start" : corners[0] === 0 ? "corner" : "post", corner: 0 });
    if (!openings.some((o) => o.b > to - JOIN)) stops.push({ s: to, role: "end", corner: 0 });
    stops.sort((a, b) => a.s - b.s);

    // One section from each stop to the next. Posts and spans are worked out while visiting them: a
    // long line with a small spacing has millions, far more than the limits let through.
    type Section = { stop: Stop; end: number; n: number; gap: number; key: number; opening: Opening | null; post: boolean; bend: number };
    const sections: Section[] = [];
    const count = (size: number): number => Math.max(1, node.fit === "fixed" ? Math.ceil(size / spacing - 0.05) : Math.round(size / spacing));
    let postCount = 0;
    let spanCount = 0;
    let corner = 0;
    let part = 0;
    for (let i = 0; i < stops.length; i++) {
      const stop = stops[i];
      if (stop.role === "corner" && stop.corner > 0) {
        corner = stop.corner;
        part = 0;
      }
      // Numbered from the last corner: changes further along never affect earlier sections.
      const section = mix(mix(c.key, corner), part++);
      const next = stops[i + 1];
      const size = next ? next.s - stop.s : 0;
      const twin = i > 0 && stop.s - stops[i - 1].s < 1e-9;
      const opening = next ? (openings.find((o) => Math.abs(o.a - stop.s) < 1e-9 && Math.abs(o.b - next.s) < 1e-9) ?? null) : null;
      let n = 1;
      let gap = size;
      if (!opening && size > 0) {
        n = count(size);
        gap = node.fit === "fixed" ? spacing : size / n;
      }
      if (!next || size < JOIN) n = 0;
      // No post inside an opening across the start, and none twice where a closed line ends.
      const post = !twin && !(!next && curve.closed) && !(wrap && i === 0);
      sections.push({ stop, end: next ? next.s : stop.s, n, gap, key: section, opening, post, bend: stop.role === "corner" ? bendAt(curve, corners[stop.corner > 0 ? stop.corner - 1 : 0]) : 0 });
      postCount += (post ? 1 : 0) + Math.max(0, n - 1);
      if (!(wrap && opening === head)) spanCount += n;
    }

    const own = node.id !== undefined && this.kit.marked.has(node.id);
    let index = 0;
    const placePost = (s: number, role: Role, key: number, segment: number, spacing: number, bend: number): void => {
      const i = index++;
      const child =
        role === "corner" ? (node.corner ?? node.post)
        : role === "start" ? (node.start ?? node.post)
        : role === "end" ? (node.end ?? node.post)
        : role === "edge" ? (node.edge ?? node.post)
        : node.post;
      if (!child) return;
      const at = this.pointAt(line, s, node.ground, arch);
      if (this.astray(c, at[0], at[2])) return;
      const dir = sampleCurve(curve, s);
      const k = this.box(c, line, at, qyaw(dir.dx, dir.dz), key, {
        index: i,
        count: postCount,
        t: s / curve.total,
        segment,
        bend,
        drop: line.world && this.terrain && node.ground === "shape" ? at[1] - this.groundAt(at[0], at[2]) : 0,
        length: spacing,
        height,
        width,
      });
      if (node.upright) {
        const x = qrot(k.q, 1, 0, 0);
        const l = hypot2(x[0], x[2]);
        if (l > 1e-6) k.q = qyaw(x[0] / l, x[2] / l);
      }
      if (own) this.mark(node.id!, k.p);
      const beside = role === "edge" ? openings.find((o) => Math.abs(o.a - s) < 1e-9 || Math.abs(o.b - s) < 1e-9) : undefined;
      if (beside) this.measured(beside, k, 0, () => this.visit(child, k));
      else this.visit(child, k);
    };
    sections.forEach(({ stop, n, gap, key, post, bend }, segment) => {
      if (this.out.stopped) return;
      if (post) placePost(stop.s, stop.role, key, segment, gap, bend);
      if (!node.post) index += Math.max(0, n - 1);
      else for (let k = 1; k < n && !this.out.stopped; k++) placePost(stop.s + k * gap, "post", mix(key, k), segment, gap, 0);
    });

    index = 0;
    const placeSpan = (from: number, to: number, n: number, key: number, segment: number, o: Opening | null, short: readonly number[] = [], piece: Piece | null = null, k = 0): void => {
      const i = index++;
      if (!this.out.charge(c.node, 30)) return;
      let a = this.pointAt(line, from, node.ground, arch);
      let b = this.pointAt(line, to, node.ground, arch);
      const tilt = node.follow !== "step" && !o;
      const flat = hypot2(b[0] - a[0], b[2] - a[2]);
      if (flat < 1e-6) return;
      const drop = Math.abs(b[1] - a[1]);
      if (!tilt) {
        const y = Math.min(a[1], b[1]);
        a = [a[0], y, a[2]];
        b = [b[0], y, b[2]];
      }
      const slanted = tilt ? hypot3(flat, drop, 0) : flat;
      const length = slanted - (o ? 0 : 2 * inset);
      if (length < JOIN || this.astray(c, (a[0] + b[0]) / 2, (a[2] + b[2]) / 2)) return;
      const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const q = qalong(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const half = (to < from ? from + to + curve.total : from + to) / 2;
      const base = { index: i, count: spanCount, t: (half >= curve.total ? half - curve.total : half) / curve.total, segment, length, height, width, drop: tilt ? 0 : drop };
      if (!o) {
        const before = this.short;
        const earlier = this.misfit;
        if (short.length) this.short = short;
        this.misfit = false;
        this.visit(node.between!, this.box(c, line, mid, q, key, base));
        this.short = before;
        const misfit = this.misfit;
        this.misfit ||= earlier;
        if (!piece || k > 0) return;
        const scale = slanted / (to - from);
        const build = (size: number): void => {
          const length = size * scale - 2 * inset;
          if (length >= JOIN) this.visit(node.between!, this.box(c, line, mid, q, key, { ...base, length }));
        };
        // On a line drawn beside this one the piece has another length.
        const more = sections[segment].end - sections[segment].stop.s - piece.size;
        if (misfit && n === 1 && to - from < spacing) piece.spacing = Math.max(piece.spacing, spacing - more);
        if (piece.trials.length < MAX_PIECES) {
          piece.trials.push((size) => {
            const pieces = count(size + more);
            if (node.fit !== "fixed") build((size + more) / pieces);
            else for (const last of pieces > 1 ? [spacing, size + more - spacing * (pieces - 1)] : [size + more]) build(last);
          });
        }
        return;
      }
      const top = Math.min(height, o.y1);
      const place = (child: Node | undefined, y0: number, y1: number): void => {
        if (!child || y1 - y0 <= JOIN) return;
        const k = this.box(c, line, [mid[0], mid[1] + y0, mid[2]], q, key, { ...base, height: y1 - y0 });
        this.measured(o, k, length / 2, () => this.visit(child, k));
      };
      // Openings in a drawn line have no height of their own: the kit decides.
      const inside = nodes[o.kind];
      if (line.world) {
        const k = this.box(c, line, mid, q, key, base);
        if (inside) this.measured(o, k, length / 2, () => this.visit(inside, k));
        return;
      }
      place(nodes.under, 0, o.y0);
      place(inside, o.y0, top);
      place(nodes.over, top, height);
    };
    sections.forEach(({ stop, end, n, gap, key, opening }, segment) => {
      if (this.out.stopped || (wrap && opening === head)) return;
      if (!opening && !node.between) {
        index += n;
        return;
      }
      const next = stops[segment + 1];
      const free = (s: Stop | undefined): boolean => s !== undefined && (s.role === "edge" || s.role === "start" || s.role === "end");
      const short = !opening && end - stop.s < SHORT - ROUNDING && free(stop) && free(next) ? openings.filter((o) => Math.abs(o.b - stop.s) < 1e-9 || Math.abs(o.a - end) < 1e-9).map((o) => o.id) : [];
      const piece = !opening && n > 0 && line.world ? this.pieceBeside(openings, line, stop.s, end, corners) : null;
      for (let k = 0; k < n && !this.out.stopped; k++) {
        const a = stop.s + k * gap;
        const b = wrap && opening === tail ? head.b : k === n - 1 ? end : a + gap;
        placeSpan(a, b, n, mix(mix(key, k), 0x5a), segment, opening, short, piece, k);
      }
    });
  }

  // --- openings that do not fit --------------------------------------------------------------

  /** Build something that belongs to an opening and note how far it reaches beside it. */
  private measured(o: Opening, c: Context, half: number, build: () => void): void {
    const before = this.measure;
    // Inside an opening the outermost node counts.
    this.measure ??= { id: o.id, p: c.p, along: qrot(c.q, 1, 0, 0), across: qrot(c.q, 0, 0, 1), half, scale: c.s };
    build();
    this.measure = before;
  }

  private besideOf(id: number): Beside {
    let beside = this.beside.get(id);
    if (!beside) this.beside.set(id, (beside = { frame: 0, post: 0, tight: false }));
    return beside;
  }

  /** What a piece of a drawn line lies between, if there is an opening beside it. All nodes share it. */
  private pieceBeside(openings: readonly Opening[], line: LineRef, from: number, to: number, corners: readonly number[]): Piece | null {
    const before = openings.find((o) => Math.abs(o.b - from) < 1e-9);
    const after = openings.find((o) => Math.abs(o.a - to) < 1e-9);
    if (!before && !after) return null;
    const ids: Piece["ids"] = [before?.id ?? null, after?.id ?? null];
    const drawn = this.curve!;
    const other = before ? to : from;
    const corner = before && after ? undefined : corners.find((i) => i > 0 && Math.abs(line.curve.at[i] - other) < 1e-9);
    const end = before && after ? null : corner !== undefined || (drawn.closed && corners[0] === 0) ? "corner" : before ? "end" : "start";
    const key = `${ids.join(" ")} ${end}`;
    let piece = this.pieces.get(key) ?? null;
    if (piece || this.pieces.size >= MAX_PIECES) return piece;
    const place = (s: number): number => mapDistance(line.curve, drawn, s);
    const edge = corner !== undefined ? drawn.at[corner] : before ? drawn.total : 0;
    piece = { ids, end, size: (after ? place(to) : edge) - (before ? place(from) : edge), spacing: 0, trials: [] };
    this.pieces.set(key, piece);
    return piece;
  }

  /**
   * The pieces that are too short for what the kit wants to put there, and the length they need.
   * Found by trying, as the expressions of the kit decide how long a part becomes. If a longer piece
   * does not fit either, the opening is not to blame. The trials build into a layout of their own,
   * with little to spend, and come last: nothing here changes what was built.
   */
  private tightPieces(): (Piece & { need: number })[] {
    const tight = [...this.pieces.values()].filter((p) => p.spacing > 0);
    if (!tight.length) return [];
    const real = this.out;
    this.out = new Builder(this.kit.kit, this.kit.nodeIds, { ...real.limits, maxSteps: Math.min(real.limits.maxSteps, 20000) });
    const needed = ({ size, spacing, trials }: Piece): number => {
      const step = NOTCH * Math.max(1, Math.ceil((spacing - size) / NOTCH / (MAX_TRIES - RUN - 1)));
      const first = Math.floor(size / step + 1e-6) + 1;
      for (let i = first, run = 0; i < first + MAX_TRIES && i * step <= spacing + (RUN + 1) * step; i++) {
        this.misfit = false;
        for (const build of trials) build(i * step);
        if (this.out.stopped) return 0;
        run = this.misfit ? 0 : run + 1;
        if (run === RUN) return (i - RUN + 1) * step;
      }
      return 0;
    };
    const found = tight.map((p) => ({ ...p, need: needed(p) })).filter((p) => p.need > 0);
    this.out = real;
    return found;
  }

  /** Only parts in the middle of the wall count. Open shutters in front of it need no room inside. */
  private reach(m: Measure, name: string, p: Vec3, q: Quat, s: Vec3): void {
    const { size } = this.kit.kit.parts[name];
    const axes = [qrot(q, (size[0] * s[0]) / 2, 0, 0), qrot(q, 0, (size[1] * s[1]) / 2, 0), qrot(q, 0, 0, (size[2] * s[2]) / 2)];
    const d = add(add(p, axes[1]), [-m.p[0], -m.p[1], -m.p[2]]);
    const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const extent = (way: Vec3): number => axes.reduce((sum, a) => sum + Math.abs(dot(a, way)), 0);
    if (Math.abs(dot(d, m.across)) >= extent(m.across)) return;
    const out = (Math.abs(dot(d, m.along)) + extent(m.along)) / m.scale - m.half;
    const beside = this.besideOf(m.id);
    if (m.half > 0) beside.frame = Math.max(beside.frame, out);
    else beside.post = Math.max(beside.post, out);
  }

  /**
   * Report openings that were cut, lie on each other or have too little wall beside them. Nothing
   * here changes what was built. How much wall is needed follows from what the kit really put there:
   * - A frame set into the wall needs its own width and half a post, in steps of 0.1 m. That gives the
   *   0.3 m of the framed walls and the 0.4 m of the stone wall.
   * - Posts on the edges must not stand in each other.
   * - Where a part did not fit into the piece in between, 0.3 m are needed. On a drawn line the
   *   length from which on everything fits is found by trying, also towards a corner.
   * A kit whose openings have none of this may place them as near as it likes.
   */
  checkOpenings(shape: Shape): void {
    if (!("openings" in shape) || !shape.openings) return;
    const face = shape.type === "face";
    const closed = shape.type === "line" && shape.closed === true;
    const total = face ? shape.length : (this.curve?.total ?? 0);
    const metres = (v: number): string => `${Math.round(v * 100) / 100} m`;
    type Span = { id: number; name: string; a: number; b: number; y0: number; y1: number };
    const spans: Span[] = [];
    (shape.openings as (LineOpening | FaceOpening)[]).forEach((o, id) => {
      const name = `openings[${id}] (${o.kind})`;
      const upright = "x" in o;
      const a = upright ? o.x : o.at - o.width / 2;
      const b = a + o.width;
      const top = upright ? o.y + o.height : 0;
      if (a >= total || (!closed && b <= 0) || (face && (o as FaceOpening).y >= shape.height)) return;
      const span: Span = { id, name, a: closed ? a : Math.max(0, a), b: closed ? b : Math.min(total, b), y0: upright ? o.y : 0, y1: face ? Math.min(shape.height, top) : 0 };
      spans.push(span);
      const wall = face ? "wall" : "line";
      const over: string[] = [];
      if (closed) {
        if (o.width - total > ROUNDING) over.push(`is ${metres(o.width)} wide, the whole line is only ${metres(total)} long`);
      } else {
        if (-a > ROUNDING) over.push(`reaches ${metres(-a)} beyond the start of the ${wall}`);
        if (b - total > ROUNDING) over.push(`reaches ${metres(b - total)} beyond the end of the ${wall}`);
      }
      if (face && top - shape.height > ROUNDING) over.push(`reaches ${metres(top - shape.height)} above the wall`);
      if (!over.length) return;
      const left = Math.min(span.b - span.a, total);
      this.out.warn("opening-cut", 0, () => `${name} ${over.join(" and ")}; only ${metres(left)}${face ? ` x ${metres(span.y1 - span.y0)}` : ""} of it was used`, String(id));
    });

    const need = (s: Span): number => {
      const beside = this.beside.get(s.id);
      if (!beside) return 0;
      const frame = beside.frame > 0.01 ? Math.min(0.4, Math.ceil((beside.frame + 0.12) * 10 - 1e-6) / 10) : 0;
      return Math.max(frame, Math.min(0.4, 2 * beside.post - JOIN), beside.tight ? SHORT : 0);
    };
    // A post on the edge also serves as the end of the wall or as the post of the next opening. The
    // frame of a door does not: it would stand outside the wall or inside the other opening.
    const shared = (s: Span): boolean => !face || (this.beside.get(s.id)?.frame ?? 0) <= 0.01;
    const ahead = (d: number): number => d - total * Math.floor(d / total + 1e-9);
    const between = (s: Span, o: Span): number => (closed ? Math.min(ahead(o.a - s.a) - (s.b - s.a), ahead(s.a - o.a) - (o.b - o.a)) : Math.max(o.a - s.b, s.a - o.b));
    const tight = this.tightPieces();
    const room = (test: (p: Piece) => boolean): number => tight.reduce((most, p) => (test(p) ? Math.max(most, p.need) : most), 0);
    spans.forEach((s, i) => {
      const own = need(s);
      let most = 0;
      let covered: Span | null = null;
      let stacked = false;
      const close: string[] = [];
      for (let k = 0; k < i; k++) {
        const o = spans[k];
        const d = between(s, o);
        if (d < -ROUNDING) {
          const apart = face && Math.min(s.y1, o.y1) - Math.max(s.y0, o.y0) <= ROUNDING;
          // One above the other is fine unless this kit had to cut one of them.
          if (covered || (apart && !(this.trimmed.has(s.id) && this.trimmed.has(o.id)))) continue;
          covered = o;
          stacked = apart;
          continue;
        }
        const wanted = Math.max(own, need(o), room(({ ids: [a, b] }) => (a === s.id && b === o.id) || (a === o.id && b === s.id)));
        if (d >= wanted - ROUNDING || (d <= ROUNDING && shared(s) && shared(o))) continue;
        most = Math.max(most, wanted);
        if (close.length < 3) close.push(`${metres(Math.max(0, d))} from openings[${o.id}]`);
      }
      if (!closed) {
        for (const [d, where] of [[s.a, "start"], [total - s.b, "end"]] as const) {
          // What was cut at this end has its own warning.
          const raw = shape.openings![s.id];
          const outside = where === "start" ? ("x" in raw ? raw.x : raw.at - raw.width / 2) < -ROUNDING : ("x" in raw ? raw.x + raw.width : raw.at + raw.width / 2) > total + ROUNDING;
          const wanted = Math.max(own, room(({ ids, end }) => end === where && ids.includes(s.id)));
          if (outside || d >= wanted - ROUNDING || (d < JOIN && shared(s))) continue;
          most = Math.max(most, wanted);
          close.push(`${metres(d)} from the ${where} of the ${face ? "wall" : "line"}`);
        }
      }
      const corner = tight.find((p) => p.end === "corner" && p.ids.includes(s.id) && p.need > p.size + ROUNDING);
      if (corner) {
        most = Math.max(most, room((p) => p.end === "corner" && p.ids.includes(s.id)));
        close.push(`${metres(corner.size)} from a corner`);
      }
      if (covered) {
        const other = covered;
        this.out.warn("opening-overlap", 0, () => (stacked ? `${s.name} lies above or below ${other.name}; this kit can only place openings side by side` : `${s.name} overlaps ${other.name}`), String(s.id));
      }
      if (close.length) this.out.warn("opening-close", 0, () => `${s.name} is only ${close.join(" and ")}; this kit needs ${metres(most)}`, String(s.id));
    });
  }

  // --- faces and areas -----------------------------------------------------------------------

  /** Height of the drawn area at a point, for areas whose corners are not level. */
  areaHeight(x: number, z: number, ground: string | undefined): number {
    if (this.terrain && ground !== "shape") return this.groundAt(x, z);
    const area = this.area!;
    if (area.flat) return area.loops[0][0][2];
    const mesh = (area.mesh ??= triangulate(area.loops));
    this.out.charge(0, mesh.indices.length / 3);
    let best = -Infinity;
    let y = area.loops[0][0][2];
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const a = mesh.points[mesh.indices[i]];
      const b = mesh.points[mesh.indices[i + 1]];
      const d = mesh.points[mesh.indices[i + 2]];
      const det = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      if (det === 0) continue;
      const wb = ((x - a[0]) * (d[1] - a[1]) - (z - a[1]) * (d[0] - a[0])) / det;
      const wd = ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / det;
      const inside = Math.min(wb, wd, 1 - wb - wd);
      if (inside > best) {
        best = inside;
        const cb = clamp(wb, 0, 1);
        const cd = clamp(wd, 0, 1);
        const sum = Math.max(1, cb + cd);
        y = a[2] + ((b[2] - a[2]) * cb + (d[2] - a[2]) * cd) / sum;
        if (inside >= 0) break;
      }
    }
    return y;
  }

  grid(node: GridNode, c: Context): void {
    const area = c.space === "area" ? this.area : null;
    if (c.space === "area" && !area) return;
    const wall = !area && node.plane !== "floor";
    const angle = this.num(node.angle, c);
    let loops: Loop[];
    let origin: Vec3 = [0, 0, 0];
    let turn = 0;
    let spin: Quat = IDENTITY;
    // Plane axes: u to the right, v up the wall or across the floor.
    let ux = 1;
    let uz = 0;
    if (wall) {
      const l = c.length / 2;
      loops = [c.region?.outline ?? [[-l, 0, 0], [l, 0, 0], [l, c.height, 0], [-l, c.height, 0]]];
    } else {
      const l = c.length / 2;
      const w = c.width / 2;
      let flat: Loop[] = [[[-l, -w, 0], [l, -w, 0], [l, w, 0], [-l, w, 0]]];
      if (area) {
        flat = area.loops;
        if (node.align !== "world") {
          const a = flat[0][0];
          const b = flat[0][1];
          const d = hypot2(b[0] - a[0], b[1] - a[1]);
          origin = [a[0], 0, a[1]];
          ux = (b[0] - a[0]) / d;
          uz = (b[1] - a[1]) / d;
        }
      }
      turn = angle;
      if (turn !== 0) {
        const cos = cosDeg(turn);
        const sin = sinDeg(turn);
        [ux, uz] = [ux * cos + uz * sin, uz * cos - ux * sin];
      }
      spin = qyaw(ux, uz);
      loops = flat.map((loop) => loop.map((p): PolyPoint => [(p[0] - origin[0]) * ux + (p[1] - origin[2]) * uz, (p[1] - origin[2]) * ux - (p[0] - origin[0]) * uz, 0]));
    }
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (const p of loops[0]) {
      u0 = Math.min(u0, p[0]);
      u1 = Math.max(u1, p[0]);
      v0 = Math.min(v0, p[1]);
      v1 = Math.max(v1, p[1]);
    }
    if (!(u1 - u0 > MIN_SPACING && v1 - v0 > MIN_SPACING)) return;

    const gu = node.gap ? Math.max(0, this.num(node.gap[0], c)) : 0;
    const gv = node.gap ? Math.max(0, this.num(node.gap[1], c)) : 0;
    let cu = Math.max(MIN_SPACING, this.num(node.cell[0], c));
    let cv = Math.max(MIN_SPACING, this.num(node.cell[1], c));
    const adjust = (node.fit ?? (area ? "fixed" : "adjust")) === "adjust";
    const rowsMode = node.mode === "rows";
    // A fixed grid on an area hangs on its origin, so moving a far corner changes nothing here.
    const anchored = area !== null && !adjust;
    let firstRow = 0;
    let rows: number;
    let columns: number;
    if (adjust) {
      rows = Math.max(1, Math.round((v1 - v0 + gv) / (cv + gv)));
      cv = (v1 - v0 - gv * (rows - 1)) / rows;
      columns = Math.max(1, Math.round((u1 - u0 + gu) / (cu + gu)));
      if (!rowsMode) cu = (u1 - u0 - gu * (columns - 1)) / columns;
    } else if (anchored) {
      firstRow = Math.floor(v0 / (cv + gv) + 1e-6);
      rows = Math.max(1, Math.ceil(v1 / (cv + gv) - 1e-6) - firstRow);
      columns = Math.max(1, Math.ceil((u1 - u0) / (cu + gu) - 1e-6));
    } else {
      rows = Math.floor((v1 - v0 + gv) / (cv + gv) + 1e-6);
      columns = Math.floor((u1 - u0 + gu) / (cu + gu) + 1e-6);
    }
    if (cu <= 0 || cv <= 0 || rows < 1) return;
    if (rows * Math.max(1, columns) > this.out.limits.maxSteps * 2) {
      this.out.warn("limit-steps", c.node, () => `${rows} x ${columns} cells are too many`);
      return;
    }
    const pu = cu + gu;
    const pv = cv + gv;
    const u00 = anchored ? 0 : u0;
    const v00 = anchored ? 0 : v0;
    const stagger = this.num(node.stagger, c);
    const vary = clamp(this.num(node.vary, c), 0, 0.45);
    const minPiece = this.num(node.minPiece, c, cu * 0.25);
    const openings = wall && node.openings !== "ignore" ? (c.region?.openings ?? []) : [];
    const own = node.id !== undefined && this.kit.marked.has(node.id);
    let index = 0;
    // A row must be free over its whole depth. Between two corners the outline is straight, so it
    // is enough to look at the edges of the row and just before and after each corner inside it.
    const corners = loops.flatMap((loop) => loop.map((p) => p[1]));
    const rowAt = (v: number): [number, number][] => (this.out.charge(c.node, corners.length * 4) ? rowIntervals(loops, v) : []);

    for (let r = firstRow; r < firstRow + rows && !this.out.stopped; r++) {
      if (!this.out.charge(c.node, 50 + corners.length + openings.length * 10)) return;
      const lo = v00 + r * pv;
      const hi = lo + cv;
      const eps = Math.min(0.002, cv / 4);
      let spans = rowAt((lo + hi) / 2);
      if (rowsMode || node.edge !== "center") {
        spans = intersectIntervals(spans, rowAt(lo + eps));
        spans = intersectIntervals(spans, rowAt(hi - eps));
        for (const v of corners) {
          if (v <= lo + eps || v >= hi - eps || spans.length === 0) continue;
          spans = intersectIntervals(spans, rowAt(Math.max(lo + eps, v - 1e-4)));
          spans = intersectIntervals(spans, rowAt(Math.min(hi - eps, v + 1e-4)));
        }
      }
      for (const o of openings) if (o.y0 < hi - 0.005 && o.y1 > lo + 0.005) spans = cutInterval(spans, o.x0, o.x1);
      const odd = r - 2 * Math.floor(r / 2);
      const shift = odd * (stagger - Math.floor(stagger));
      const rowKey = mix(c.key, r);
      const place = (a: number, size: number, column: number): void => {
        const u = a + size / 2;
        const v = wall ? lo : (lo + hi) / 2;
        const key = mix(rowKey, column);
        const more: Partial<Context> = {
          index: index++,
          count: rows * columns,
          t: rows > 1 ? (r - firstRow) / (rows - 1) : 0,
          row: r,
          column,
          rows,
          columns,
          length: size,
          height: wall ? cv : c.height,
          width: wall ? c.width : cv,
        };
        let k: Context;
        if (wall) k = this.box(c, c, [u, v, 0], IDENTITY, key, more);
        else {
          const x = origin[0] + u * ux - v * uz;
          const z = origin[2] + u * uz + v * ux;
          if (area) {
            const wx = x + c.shift[0];
            const wz = z + c.shift[2];
            const wy = this.areaHeight(wx, wz, node.ground) + c.shift[1];
            if (this.terrain && node.ground === "shape") more.drop = wy - this.groundAt(wx, wz);
            k = this.box(c, { p: [0, 0, 0], q: IDENTITY, s: 1 }, [wx, wy, wz], spin, key, more);
          } else k = this.box(c, c, [x, 0, z], spin, key, more);
        }
        if (own) this.mark(node.id!, k.p);
        this.visit(node.node, k);
      };

      for (const [a, b] of spans) {
        if (!rowsMode) {
          const center = node.edge === "center" ? cu / 2 : 0;
          const k0 = Math.ceil((a - center - u00) / pu - shift - 1e-6);
          const k1 = Math.floor((b - cu + center - u00) / pu - shift + 1e-6);
          for (let k = k0; k <= k1 && !this.out.stopped; k++) place(u00 + (k + shift) * pu, cu, k);
          continue;
        }
        const size = b - a;
        if (size < MIN_SPACING) continue;
        // Cuts between the pieces, as [position, number].
        let start = a;
        let unit = pu;
        let k0: number;
        let k1: number;
        if (adjust) {
          const n = Math.max(1, Math.round((size + gu) / pu));
          unit = (size + gu) / n;
          k0 = shift > 0 ? 0 : 1;
          k1 = n - 1;
        } else {
          start = u00;
          k0 = Math.floor((a - u00) / pu - shift + 1e-6) + 1;
          k1 = Math.ceil((b - u00) / pu - shift - 1e-6) - 1;
        }
        if (!this.out.charge(c.node, Math.max(0, k1 - k0 + 1) * 5)) return;
        const cuts: [number, number][] = [];
        for (let k = k0; k <= k1; k++) {
          const at = start + (k + shift) * unit + vary * unit * randomSigned(mix(rowKey, k), R_CUT);
          if (at > a + minPiece && at < b + gu - minPiece) cuts.push([at, k]);
        }
        let from = a;
        let id = cuts.length ? cuts[0][1] - 1 : k0 - 1;
        for (const [at, k] of [...cuts, [b + gu, 0] as [number, number]]) {
          if (this.out.stopped) break;
          if (at - gu - from > 0.001) place(from, at - gu - from, id);
          from = at;
          id = k;
        }
      }
    }
  }

  scatter(node: ScatterNode, c: Context): void {
    const density = this.num(node.density, c);
    if (density <= 0) return;
    const minDistance = Math.max(0, this.num(node.minDistance, c));
    const margin = Math.max(0, this.num(node.margin, c));
    const falloff = Math.max(0, this.num(node.falloff, c));
    const turn = this.num(node.turn, c, 180);
    const avoid = (node.avoid ?? []).map((a) => ({ d: this.num(a.distance, c), near: this.nearby(this.marks.get(a.node) ?? [], this.num(a.distance, c), c.node) }));

    let loops: Loop[];
    let line: LineRef | null = null;
    let circles: Vec3[] = [];
    if (c.space === "line") {
      line = this.line("path", c);
      if (!line) return;
      const w = Math.max(0, this.num(node.width, c)) / 2;
      const l = line.curve.total;
      loops = [[[0, -w, 0], [l, -w, 0], [l, w, 0], [0, w, 0]]];
    } else if (c.space === "area") {
      if (!this.area) return;
      loops = this.area.loops;
      circles = this.area.avoid;
    } else {
      const l = c.length / 2;
      const w = c.width / 2;
      loops = [[[-l, -w, 0], [l, -w, 0], [l, w, 0], [-l, w, 0]]];
    }
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (const p of loops[0]) {
      u0 = Math.min(u0, p[0]);
      u1 = Math.max(u1, p[0]);
      v0 = Math.min(v0, p[1]);
      v1 = Math.max(v1, p[1]);
    }
    if (!(u1 > u0 && v1 > v0)) return;

    // One candidate per cell of a fixed lattice. Of two candidates that are too close, the one
    // with the lower key goes. Both rules only look at neighbours, so edits stay local.
    let cell = Math.max(1 / Math.sqrt(density), minDistance, 0.01);
    const budget = this.out.limits.maxSteps * 2;
    const wanted = ((u1 - u0) / cell + 1) * ((v1 - v0) / cell + 1);
    if (wanted > budget) {
      cell *= Math.sqrt(wanted / budget) * 1.05;
      this.out.warn("density-reduced", c.node, () => "the area is too large for this density");
    }
    const spread = clamp(1.3 - minDistance / cell, 0.35, 0.9);
    const keyOf = (i: number, k: number): number => mix(mix(c.key, i), k);
    const spot = (i: number, k: number, key: number): [number, number] => [
      (i + 0.5 + (spread / 2) * randomSigned(key, R_PLACE)) * cell,
      (k + 0.5 + (spread / 2) * randomSigned(key, R_PLACE + 1)) * cell,
    ];
    const own = node.id !== undefined && this.kit.marked.has(node.id);
    const effort = 10 + loops.reduce((n, loop) => n + loop.length, circles.length) * 0.6;
    let index = 0;
    for (let k = Math.floor(v0 / cell); k * cell < v1; k++) {
      for (let i = Math.floor(u0 / cell); i * cell < u1; i++) {
        if (!this.out.charge(c.node, effort)) return;
        const key = keyOf(i, k);
        const [u, v] = spot(i, k, key);
        if (!insideLoops(loops, u, v)) continue;
        if (this.road && line?.openings.some((o) => u > o.a && u < o.b)) continue;
        let edge = distanceToLoops(loops, u, v);
        for (const a of circles) edge = Math.min(edge, hypot2(u - a[0], v - a[1]) - a[2]);
        if (edge < margin || edge < 0) continue;
        const strength = falloff > 0 ? Math.min(1, (edge - margin) / falloff) : 1;
        if (strength < 1 && random01(key, R_FALLOFF) >= strength) continue;
        let free = true;
        for (let dk = -1; free && dk <= 1 && minDistance > 0; dk++) {
          for (let di = -1; free && di <= 1; di++) {
            if (di === 0 && dk === 0) continue;
            const other = keyOf(i + di, k + dk);
            if (other < key || (other === key && (dk < 0 || (dk === 0 && di < 0)))) continue;
            const [ou, ov] = spot(i + di, k + dk, other);
            if (hypot2(ou - u, ov - v) < minDistance) free = false;
          }
        }
        if (!free) continue;

        const more: Partial<Context> = { index, count: 0, t: strength, edge, length: cell, width: cell };
        const yaw = turn === 0 ? IDENTITY : qeuler(0, turn * randomSigned(key, R_TURN), 0);
        let b: Context;
        if (line) {
          const p = sampleCurve(line.curve, u);
          const x = p.x - p.dz * v;
          const z = p.z + p.dx * v;
          if (this.astray(c, x, z)) continue;
          const y = this.terrain && node.ground !== "shape" ? this.groundAt(x, z) : p.y;
          b = this.box(c, line, [x, y + line.lift, z], qmul(qyaw(p.dx, p.dz), yaw), key, more);
        } else if (c.space === "area") {
          const x = u + c.shift[0];
          const z = v + c.shift[2];
          b = this.box(c, { p: [0, 0, 0], q: IDENTITY, s: 1 }, [x, this.areaHeight(x, z, node.ground) + c.shift[1], z], yaw, key, more);
        } else b = this.box(c, c, [u, 0, v], yaw, key, more);
        if (avoid.some((a) => a.near(b.p))) continue;
        index++;
        if (own) this.mark(node.id!, b.p);
        this.visit(node.node, b);
      }
    }
  }

  /** Test whether a point is closer than `distance` to any point of a list. */
  nearby(points: Vec3[], distance: number, node: number): (p: Vec3) => boolean {
    if (points.length === 0 || distance <= 0 || !this.out.charge(node, points.length * 10)) return () => false;
    const cells = new Map<number, Vec3[]>();
    const size = Math.max(distance, 0.05);
    const key = (x: number, z: number): number => x * 67108864 + z;
    for (const p of points) {
      const k = key(Math.floor(p[0] / size), Math.floor(p[2] / size));
      const list = cells.get(k);
      if (list) list.push(p);
      else cells.set(k, [p]);
    }
    return (p) => {
      const x = Math.floor(p[0] / size);
      const z = Math.floor(p[2] / size);
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          const list = cells.get(key(x + i, z + j)) ?? [];
          this.out.charge(node, 2 + list.length);
          for (const o of list) if (hypot2(o[0] - p[0], o[2] - p[2]) < distance) return true;
        }
      }
      return false;
    };
  }

  // --- surfaces ------------------------------------------------------------------------------

  look(node: SurfaceLook, c: Context): { color: Vec3; uv: [number, number] } {
    const color = node.color ? this.vec(node.color, c) : ([1, 1, 1] as Vec3);
    const uv = node.uv ? [this.num(node.uv[0], c), this.num(node.uv[1], c)] : [1, 1];
    return {
      color: [clamp(color[0], 0, 4) * c.tint[0], clamp(color[1], 0, 4) * c.tint[1], clamp(color[2], 0, 4) * c.tint[2]],
      uv: [Math.max(0.001, uv[0]), Math.max(0.001, uv[1])],
    };
  }

  strip(node: StripNode, c: Context): void {
    const line = this.line(node.on, c);
    if (!line) return;
    const { curve } = line;
    const { color, uv } = this.look(node, c);
    const arch = this.num(node.arch, c);
    let profile: [number, number][];
    if (node.profile) profile = node.profile.map((p) => [this.num(p[0], c), this.num(p[1], c)]);
    else {
      const w = this.num(node.width, c) / 2;
      if (w <= 0) return;
      profile = [[-w, 0], [w, 0]];
    }
    const outline = profile;
    let left = Infinity;
    let right = -Infinity;
    let top = -Infinity;
    let bottom = Infinity;
    for (const [z, y] of profile) {
      left = Math.min(left, z);
      right = Math.max(right, z);
      top = Math.max(top, y);
      bottom = Math.min(bottom, y);
    }
    const soft = Math.min(Math.max(0, this.num(node.soft, c)), (right - left) / 2.01);
    if (soft > 0) {
      const cut: [number, number][] = [];
      profile.forEach((p, i) => {
        cut.push(p);
        const q = profile[i + 1];
        if (!q || q[0] <= p[0]) return;
        for (const z of [left + soft, right - soft]) {
          if (z > p[0] + 1e-6 && z < q[0] - 1e-6) cut.push([z, p[1] + ((q[1] - p[1]) * (z - p[0])) / (q[0] - p[0])]);
        }
      });
      profile = cut;
    }
    const alpha = (z: number): number => (soft > 0 ? clamp(Math.min(z - left, right - z) / soft, 0, 1) : 1);
    const along: number[] = [0];
    for (let i = 1; i < profile.length; i++) along.push(along[i - 1] + hypot2(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
    const groups: number[][] = node.smooth === false ? profile.slice(1).map((_, i) => [i, i + 1]) : [profile.map((_, i) => i)];

    const step = Math.max(0.05, this.num(node.step, c, 1));
    const half = Math.max(Math.abs(left), Math.abs(right), 1e-6);
    const amount = node.wobble ? this.num(node.wobble.amount, c) : 0;
    let wave = node.wobble ? Math.max(0.05, this.num(node.wobble.scale, c, 2)) : 1;
    const waves = curve.closed ? Math.max(1, Math.round(curve.total / wave)) : 0;
    if (waves) wave = curve.total / waves;
    const noise = (side: number, s: number): number => {
      const i = Math.floor(s / wave);
      const f = s / wave - i;
      const at = (k: number): number => randomSigned(mix(mix(c.key, side), waves ? k % waves : k), R_CUT);
      return at(i) + (at(i + 1) - at(i)) * f * f * (3 - 2 * f);
    };

    if (half > 0.3 && cornersOf(curve, cosDeg(120)).length) this.out.warn("sharp-corner", c.node, () => "the line turns back so sharply that the surface overlaps itself");

    // Ranges between openings.
    let ranges: [number, number][] = [[0, curve.total]];
    if (node.openings !== "ignore") for (const o of line.openings) ranges = cutInterval(ranges, o.a, o.b);
    const drape = line.world && this.terrain !== null && node.ground !== "shape";
    if (!this.out.charge(c.node, curve.points.length * (5 + ranges.length))) return;

    for (const [from, to] of ranges) {
      if (to - from < JOIN) continue;
      const stations: number[] = [from];
      const until = (s: number): void => {
        const last = stations[stations.length - 1];
        const n = Math.max(1, Math.ceil((s - last) / step - 1e-6));
        if (stations.length + n > 1e6) return;
        for (let k = 1; k <= n; k++) stations.push(k === n ? s : last + ((s - last) * k) / n);
      };
      const roomFor = (this.out.room / (groups.length * 2)) | 0;
      if ((to - from) / step + curve.points.length > roomFor) {
        this.out.warn("limit-vertices", c.node, () => `more than ${this.out.limits.maxVertices} surface vertices`);
        return;
      }
      for (const s of curve.at) if (s > from + 1e-6 && s < to - 1e-6) until(s);
      until(to);

      const mesh = new MeshData();
      const seams: [number, number][] = [];
      const point = (s: number, z: number, y: number): Vec3 => {
        const p = sampleCurve(curve, s);
        const e = amount !== 0 ? (z / half) * 0.5 * amount * (1 + noise(z < 0 ? 1 : 2, s)) : 0;
        const side = (z - e) * p.miter;
        const x = p.x - p.dz * side;
        const w = p.z + p.dx * side;
        const base = !drape ? p.y : node.drape === "level" ? this.groundAt(p.x, p.z) : this.groundAt(x, w);
        const t = s / curve.total;
        const v = qrot(line.q, x * line.s, (base + line.lift + y + 4 * arch * t * (1 - t)) * line.s, w * line.s);
        return add(line.p, v);
      };
      for (const group of groups) {
        const base = mesh.count;
        const w = group.length;
        for (const s of stations) for (const i of group) mesh.vertex(point(s, profile[i][0], profile[i][1]), along[i] / uv[0], s / uv[1], color, alpha(profile[i][0]));
        for (let r = 0; r + 1 < stations.length; r++) {
          for (let i = 0; i + 1 < w; i++) {
            const a = base + r * w + i;
            mesh.indices.push(a, a + 1, a + w + 1, a, a + w + 1, a + w);
          }
        }
        if (curve.closed && from === 0 && to === curve.total) for (let i = 0; i < w; i++) seams.push([base + i, base + (stations.length - 1) * w + i]);
      }
      if (node.caps && !(curve.closed && from === 0 && to === curve.total)) {
        const loop = cleanLoop(outline.map(([z, y]): PolyPoint => [z, y, 0]));
        const flat = loop.length >= 3 ? triangulate([loop], 1000) : null;
        for (const [s, flip] of [[from, false], [to, true]] as [number, boolean][]) {
          if (!flat) break;
          const ids = flat.points.map((p) => mesh.vertex(point(s, p[0], p[1]), p[0] / uv[0], p[1] / uv[1], color));
          for (let i = 0; i < flat.indices.length; i += 3) {
            const [a, b, d] = [ids[flat.indices[i]], ids[flat.indices[i + 1]], ids[flat.indices[i + 2]]];
            if (flip) mesh.indices.push(a, d, b);
            else mesh.indices.push(a, b, d);
          }
        }
      }
      this.out.mesh(mesh, node.material, c.node, seams);

      if (node.collider) {
        const stretch = Math.ceil((to - from) / 4) + curve.points.length;
        if (!this.out.charge(c.node, stretch * 60)) return;
        const marks = [from, ...curve.at.filter((s) => s > from + JOIN && s < to - JOIN), to];
        const height = Math.max(0.1, top - bottom);
        for (let i = 0; i + 1 < marks.length; i++) {
          const n = Math.max(1, Math.ceil((marks[i + 1] - marks[i]) / 4 - 1e-6));
          for (let k = 0; k < n; k++) {
            const a = this.pointAt(line, marks[i] + ((marks[i + 1] - marks[i]) * k) / n, node.ground, arch);
            const b = this.pointAt(line, marks[i] + ((marks[i + 1] - marks[i]) * (k + 1)) / n, node.ground, arch);
            const l = hypot3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
            if (l < JOIN || this.out.stopped) continue;
            const f = this.box(c, line, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], qalong(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 0, {});
            this.out.box(f.p, qnorm(f.q), [0, (top - height) * f.s, ((left + right) / 2) * f.s], [l * f.s, height * f.s, (right - left) * f.s], node.walkable === true, c.node);
          }
        }
      }
    }
  }

  fill(node: FillNode, c: Context): void {
    const area = c.space === "area" ? this.area : null;
    if (c.space === "area" && !area) return;
    const { color, uv } = this.look(node, c);
    const l = c.length / 2;
    const w = c.width / 2;
    if (!area && !(l > 0 && w > 0)) return;
    const loops: Loop[] = area ? area.loops : [[[-l, -w, 0], [l, -w, 0], [l, w, 0], [-l, w, 0]]];
    const limit = Math.max(0, Math.min(20000, Math.floor(this.out.room / 3)));
    const corners = loops.reduce((n, loop) => n + loop.length, 0);
    const flat = area ? (area.mesh ??= triangulate(loops)) : triangulate(loops);
    if (flat.truncated || flat.indices.length / 3 > limit) {
      this.out.warn("limit-vertices", c.node, () => "the outline is too complicated for the surface limit");
      return;
    }
    const soft = Math.max(0, this.num(node.soft, c));
    let detail = Math.max(0, this.num(node.detail, c));
    if (soft > 0) detail = detail > 0 ? Math.min(detail, soft) : soft;
    let points = flat.points;
    let indices = flat.indices;
    if (detail > 0) {
      const size = Math.max(0.1, detail);
      const most = this.out.room / 2;
      // A triangle with no side above `size` covers at most 0.4331 * size * size, and there are about
      // two triangles per point: tells hopeless cases apart without trying them.
      const least = Math.abs(loops.reduce((sum, loop, i) => sum + (i ? -1 : 1) * Math.abs(loopArea(loop)), 0)) / (0.4331 * size * size) / 2 - loops.length;
      const fine = least > most ? null : refine(points, indices, size, most, (n) => this.out.charge(c.node, n * 40));
      if (this.out.stopped) return;
      if (fine) ({ points, indices } = fine);
      else this.out.warn("limit-vertices", c.node, () => `detail ${detail} needs too many vertices, using large triangles`);
    }
    if (!this.out.charge(c.node, points.length * (10 + (soft > 0 ? corners * 0.5 : 0)) + indices.length * 5)) return;
    const turn = this.num(node.angle, c);
    const cos = cosDeg(turn);
    const sin = sinDeg(turn);
    const mesh = new MeshData();
    const world = (p: PolyPoint, y: number): Vec3 => {
      if (!area) return add(c.p, qrot(c.q, p[0] * c.s, y * c.s, p[1] * c.s));
      const x = p[0] + c.shift[0];
      const z = p[1] + c.shift[2];
      const base = this.terrain && node.ground !== "shape" ? this.groundAt(x, z) : p[2];
      return [x, base + c.shift[1] + y, z];
    };
    for (const p of points) {
      const alpha = soft > 0 ? clamp(distanceToLoops(loops, p[0], p[1]) / soft, 0, 1) : 1;
      mesh.vertex(world(p, 0), (p[0] * cos - p[1] * sin) / uv[0], (p[1] * cos + p[0] * sin) / uv[1], color, alpha);
    }
    // Counter-clockwise in (x, z) faces down, so turn every triangle around.
    for (let i = 0; i < indices.length; i += 3) mesh.indices.push(indices[i], indices[i + 2], indices[i + 1]);
    const thickness = this.num(node.thickness, c);
    if (thickness > 0) {
      const size = points.length + 1;
      const edges = new Map<number, [number, number]>();
      for (let i = 0; i < indices.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          const a = indices[i + ((k + 1) % 3)];
          const b = indices[i + k];
          if (!edges.delete(b * size + a)) edges.set(a * size + b, [a, b]);
        }
      }
      for (const [a, b] of edges.values()) {
        const d = hypot2(points[b][0] - points[a][0], points[b][1] - points[a][1]);
        const ids = [
          mesh.vertex(world(points[a], -thickness), 0, 0, color),
          mesh.vertex(world(points[b], -thickness), d / uv[0], 0, color),
          mesh.vertex(world(points[b], 0), d / uv[0], thickness / uv[1], color),
          mesh.vertex(world(points[a], 0), 0, thickness / uv[1], color),
        ];
        mesh.indices.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
      }
    }
    this.out.mesh(mesh, node.material, c.node);
  }

  // --- road ------------------------------------------------------------------------------------

  buildRoad(node: RoadNode, c: Context): void {
    const shape = this.road;
    const size = shape && roadSize(this.kit, this.params);
    const line = size && roadLine(shape, size);
    if (!line || !size) return;
    const params = (v: Num): Value => roadValue(this.kit, this.params, v);
    const on = (when: Num | undefined): boolean => when === undefined || (params(when) !== 0 && params(when) !== "");
    const surface = node.surfaces.find((s) => on(s.when)) ?? node.surfaces[node.surfaces.length - 1];
    const look = (s: SurfaceLook): SurfaceLook & { color: Vec3; uv: [number, number] } => ({ ...s, ...this.look(s, c) });
    if (!this.out.charge(c.node, line.curve.points.length * 20)) return;
    const built = buildRoad({
      out: this.out,
      node: c.node,
      key: c.key,
      line,
      ...size,
      surface: { ...look(surface), fringe: clamp(surface.fringe === undefined ? 0 : this.num(surface.fringe, c), 0, 2) },
      pavement: look(node.pavement),
      kerb: look(node.kerb),
      dashes: node.line && on(node.line.when) ? look(node.line) : null,
      start: endStyle(this.kit, this.params, "start"),
      end: endStyle(this.kit, this.params, "end"),
      joins: shape.joins ?? [],
      room: shape.room ?? [],
      gaps: this.roadGaps,
      ground: this.terrain ? (x, z) => this.groundAt(x, z) : null,
    });
    for (const [a, b, side, free] of built.busy) this.leaveOut(a, b, side === undefined ? {} : { side, free });
    this.built = { ...built, left: size.half + size.left, right: size.half + size.right };
  }

  private built: (BuiltRoad & { left: number; right: number }) | null = null;

  /** Something that belongs beside the road would stand on it, as in a sharp bend, where the road comes back. */
  private astray(c: Context, x: number, z: number): boolean {
    const o = c.shift[2];
    return this.built !== null && (o > this.built.right || -o > this.built.left) && this.built.covers(x, z);
  }

  /** Openings of a road: it stops and goes on behind them. */
  readonly roadGaps: [number, number][] = [];

  /** Keep other nodes of the kit out of a stretch of the road. */
  private leaveOut(a: number, b: number, only: Pick<Opening, "side" | "free">): void {
    const total = this.curve!.total;
    const part = (from: number, to: number): void => void (to > from && this.lineOpenings.push({ a: from, b: to, y0: 0, y1: Infinity, kind: "gap", id: -1, quiet: true, ...only }));
    part(Math.max(0, a), Math.min(total, b));
    if (b > total) part(0, Math.min(a, b - total));
  }

  // --- roof ----------------------------------------------------------------------------------

  roof(node: RoofNode, start: Context): void {
    let c = start;
    if (c.space === "area") {
      if (!this.area) return;
      // Rectangle around the area, along its first edge.
      const loop = this.area.loops[0];
      const dx = loop[1][0] - loop[0][0];
      const dz = loop[1][1] - loop[0][1];
      const d = hypot2(dx, dz);
      const [ux, uz] = [dx / d, dz / d];
      let u0 = Infinity;
      let u1 = -Infinity;
      let v0 = Infinity;
      let v1 = -Infinity;
      for (const p of loop) {
        const u = p[0] * ux + p[1] * uz;
        const v = p[1] * ux - p[0] * uz;
        u0 = Math.min(u0, u);
        u1 = Math.max(u1, u);
        v0 = Math.min(v0, v);
        v1 = Math.max(v1, v);
      }
      const size = (u1 - u0) * (v1 - v0);
      if (Math.abs(Math.abs(loopArea(loop)) - size) > size * 0.02) this.out.warn("not-rectangular", c.node, () => "a roof needs a rectangle, using the box around the area");
      const u = (u0 + u1) / 2;
      const v = (v0 + v1) / 2;
      const x = u * ux - v * uz + c.shift[0];
      const z = u * uz + v * ux + c.shift[2];
      c = this.box(c, { p: [0, 0, 0], q: IDENTITY, s: 1 }, [x, this.areaHeight(x, z, "shape") + c.shift[1], z], qyaw(ux, uz), c.key, { length: u1 - u0, width: v1 - v0 });
    }
    let length = c.length;
    let width = c.width;
    if (!(length > JOIN && width > JOIN)) return;
    const swap = node.style === "hip" ? length < width : node.ridgeAxis === "z" || (node.ridgeAxis !== "x" && node.style === "gable" && length < width);
    let q = c.q;
    if (swap) {
      [length, width] = [width, length];
      q = qmul(q, qeuler(0, 90, 0));
    }
    const frame = { p: c.p, q, s: c.s };
    const pitch = clamp(this.num(node.pitch, c, 45), 1, 80);
    const tan = tanDeg(pitch);
    const cos = cosDeg(pitch);
    const eaves = node.overhang ? Math.max(0, this.num(node.overhang[1], c)) : 0;
    const ends = node.style === "hip" ? eaves : node.overhang ? Math.max(0, this.num(node.overhang[0], c)) : 0;
    const thickness = node.surface ? Math.max(0, this.num(node.surface.thickness, c, 0.1)) : 0;
    const base = this.num(node.base, c, c.height);
    // The underside rests on the outer top edge of the wall.
    const foot = base + thickness / cos - eaves * tan;
    const eaveLength = length + 2 * ends;
    const span = width + 2 * eaves;
    const shed = node.style === "shed";
    const hip = node.style === "hip";
    const rise = shed ? width * tan : (width / 2) * tan;
    const run = shed ? span : span / 2;
    const up = run / cos;
    const e = eaveLength / 2;
    const r = hip ? Math.max(0, (eaveLength - span) / 2) : e;

    type Slope = { yaw: number; out: number; outline: Loop; length: number; middle: number };
    const main: Loop = r > 1e-6 ? [[-e, 0, 0], [e, 0, 0], [r, up, 0], [-r, up, 0]] : [[-e, 0, 0], [e, 0, 0], [0, up, 0]];
    const slopes: Slope[] = [{ yaw: 0, out: span / 2, outline: main, length: eaveLength, middle: e + r }];
    if (!shed) slopes.push({ yaw: 180, out: span / 2, outline: main, length: eaveLength, middle: e + r });
    if (hip) {
      const side: Loop = [[-span / 2, 0, 0], [span / 2, 0, 0], [0, up, 0]];
      for (const yaw of [90, -90]) slopes.push({ yaw, out: e, outline: side, length: span, middle: span / 2 });
    }
    const at = (yaw: number, out: number, y: number): Vec3 => [sinDeg(yaw) * out, y, cosDeg(yaw) * out];

    slopes.forEach((slope, i) => {
      const tilt = qmul(qeuler(0, slope.yaw, 0), qeuler(pitch - 90, 0, 0));
      const k = this.box(c, frame, at(slope.yaw, slope.out, foot), tilt, mix(c.key, i), {
        index: i,
        count: slopes.length,
        segment: i,
        length: slope.length,
        height: up,
        region: { outline: slope.outline, openings: [] },
      });
      if (node.surface) this.slab(node.surface, k, slope.outline, thickness);
      if (node.collider) {
        const t = Math.max(0.1, thickness) * k.s;
        this.out.box(k.p, qnorm(k.q), [0, 0, -t / 2], [slope.middle * k.s, up * k.s, t], node.walkable === true, c.node);
      }
      if (node.slope) this.visit(node.slope, k);
    });

    if (node.gable && !hip) {
      const h = width / 2;
      const l = length / 2;
      const walls: { yaw: number; out: number; length: number; outline: Loop }[] = shed
        ? [
            { yaw: 90, out: l, length: width, outline: [[-h, 0, 0], [h, 0, 0], [h, rise, 0]] },
            { yaw: -90, out: l, length: width, outline: [[-h, 0, 0], [h, 0, 0], [-h, rise, 0]] },
            { yaw: 180, out: h, length, outline: [[-l, 0, 0], [l, 0, 0], [l, rise, 0], [-l, rise, 0]] },
          ]
        : [90, -90].map((yaw) => ({ yaw, out: l, length: width, outline: [[-h, 0, 0], [h, 0, 0], [0, rise, 0]] as Loop }));
      walls.forEach((wall, i) => {
        const k = this.box(c, frame, at(wall.yaw, wall.out, base), qeuler(0, wall.yaw, 0), mix(c.key, 16 + i), {
          index: i,
          count: walls.length,
          segment: i,
          length: wall.length,
          height: rise,
          region: { outline: wall.outline, openings: [] },
        });
        this.visit(node.gable!, k);
      });
    }
    if (node.ridge) {
      const y = foot + run * tan;
      const k = this.box(c, frame, [0, y, shed ? -span / 2 : 0], IDENTITY, mix(c.key, 32), { index: 0, count: 1, segment: 0, length: 2 * r });
      if (r > JOIN) this.visit(node.ridge, k);
    }
  }

  /** Flat slab with the outline on its upper side, thickness going inwards. */
  slab(look: SurfaceLook, c: Context, outline: Loop, thickness: number): void {
    const { color, uv } = this.look(look, c);
    const mesh = new MeshData();
    const at = (p: PolyPoint, z: number): Vec3 => add(c.p, qrot(c.q, p[0] * c.s, p[1] * c.s, z * c.s));
    const face = (z: number, flip: boolean): void => {
      const base = mesh.count;
      for (const p of outline) mesh.vertex(at(p, z), p[0] / uv[0], p[1] / uv[1], color);
      for (let i = 1; i + 1 < outline.length; i++) mesh.indices.push(base, base + (flip ? i + 1 : i), base + (flip ? i : i + 1));
    };
    face(0, false);
    if (thickness > 0) {
      face(-thickness, true);
      outline.forEach((a, i) => {
        const b = outline[(i + 1) % outline.length];
        const d = hypot2(b[0] - a[0], b[1] - a[1]);
        const base = mesh.vertex(at(a, -thickness), 0, 0, color);
        mesh.vertex(at(b, -thickness), d / uv[0], 0, color);
        mesh.vertex(at(b, 0), d / uv[0], thickness / uv[1], color);
        mesh.vertex(at(a, 0), 0, thickness / uv[1], color);
        mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
    }
    this.out.mesh(mesh, look.material, c.node);
  }
}

function sizeFromParams(params: Params, name: string, fallback: number): number {
  const v = Object.hasOwn(params, name) ? params[name] : undefined;
  return typeof v === "number" ? v : fallback;
}

/** Prepare the root context for a shape. Returns null if the shape has no extent. */
function setUp(g: Generator, shape: Shape, seed: number): Context | null {
  const base: Context = {
    space: "box",
    p: [0, 0, 0],
    q: IDENTITY,
    s: 1,
    shift: [0, 0, 0],
    region: null,
    tint: [1, 1, 1],
    key: mix(0x6b61, seed),
    node: 0,
    vars: null,
    index: 0,
    count: 1,
    t: 0,
    length: 0,
    height: sizeFromParams(g.params, "height", 0),
    width: sizeFromParams(g.params, "width", 0),
    segment: 0,
    drop: 0,
    bend: 0,
    hole: 0,
    row: 0,
    column: 0,
    rows: 0,
    columns: 0,
    edge: 0,
  };
  if (shape.type === "line") {
    const isRoad = g.kit.road !== null;
    const curve = isRoad ? roadCurve(shape) : buildCurve(shape.points, shape.closed === true, shape.smooth === true, shape.bends);
    if (!curve || curve.total < 0.05) return null;
    g.curve = curve;
    if (isRoad) {
      g.road = shape;
      for (const o of shape.openings ?? []) {
        g.roadGaps.push([Math.max(0, o.at - o.width / 2), Math.min(curve.total, o.at + o.width / 2)]);
      }
    } else
    g.lineOpenings = (shape.openings ?? []).flatMap((o, id): Opening[] => {
      const a = o.at - o.width / 2;
      const b = o.at + o.width / 2;
      const { total } = curve;
      const rest = { y0: 0, y1: Infinity, kind: o.kind, id };
      if (a >= total || (!curve.closed && b <= 0)) {
        g.out.warn("skipped-part", 0, () => `openings[${id}] (${o.kind}) lies outside the line`, String(id));
        return [{ a, b, ...rest, outside: true }];
      }
      if (!curve.closed || (a >= 0 && b <= total)) return [{ a, b, ...rest }];
      if (o.width >= total) return [{ a: 0, b: total, ...rest }];
      // Across the start of a closed line: one half at its end, one at its beginning.
      return [
        { a: a < 0 ? a + total : a, b: total, ...rest, seam: true },
        { a: 0, b: a < 0 ? b : b - total, ...rest, seam: true },
      ];
    });
    const p = sampleCurve(curve, 0);
    const y = g.terrain ? g.groundAt(p.x, p.z) : p.y;
    return { ...base, space: "line", p: [p.x, y, p.z], q: qyaw(p.dx, p.dz), length: curve.total };
  }
  if (shape.type === "area") {
    const area = readArea(shape);
    if (!area) return null;
    g.area = area;
    const outline = area.loops[0];
    area.mesh = triangulate(area.loops);
    if (area.mesh.crossing) g.out.warn("self-crossing", 0, () => "the outline or a hole crosses itself; enclosed parts may count as outside");
    const [x, z] = outline[0];
    const xs = outline.map((p) => p[0]);
    const zs = outline.map((p) => p[1]);
    return {
      ...base,
      space: "area",
      p: [x, g.areaHeight(x, z, undefined), z],
      length: sizeFromParams(g.params, "length", Math.max(...xs) - Math.min(...xs)),
      width: sizeFromParams(g.params, "width", Math.max(...zs) - Math.min(...zs)),
    };
  }
  const angle = shape.angle ?? 0;
  const q = qeuler(0, angle, 0);
  if (shape.type === "spot") {
    const [length, height, width] = shape.size;
    return { ...base, p: shape.position, q, length, height, width };
  }
  const { length, height, origin } = shape;
  const half = qrot(q, length / 2, 0, 0);
  const openings: WallOpening[] = [];
  (shape.openings ?? []).forEach((o, id) => {
    const x1 = Math.min(length, o.x + o.width);
    const y1 = Math.min(height, o.y + o.height);
    if (x1 - o.x > JOIN && y1 - o.y > JOIN) openings.push({ x0: o.x - length / 2, x1: x1 - length / 2, y0: o.y, y1, kind: o.kind, id });
    else g.out.warn("skipped-part", 0, () => `openings[${id}] (${o.kind}) lies outside the wall`, String(id));
  });
  return { ...base, p: add(origin, half), q, length, height, region: { outline: null, openings } };
}

function readArea(shape: AreaShape): AreaData | null {
  const read = (pts: Vec3[]): Loop => cleanLoop(pts.map((p): PolyPoint => [p[0], p[2], p[1]]));
  const outline = read(shape.points);
  if (outline.length < 3 || distinctHeight(outline) < 0.01) return null;
  const holes = (shape.holes ?? []).map(read).filter((h) => h.length >= 3 && distinctHeight(h) >= 0.01);
  const loops = [outline, ...holes];
  const flat = loops.every((l) => l.every((p) => p[2] === outline[0][2]));
  return { loops, avoid: shape.avoid ?? [], flat, mesh: null };
}

/** Largest distance of any point from the line through the two farthest points: 0 for a flat line. */
function distinctHeight(loop: Loop): number {
  const a = loop[0];
  let far = a;
  let most = 0;
  for (const p of loop) {
    const d = hypot2(p[0] - a[0], p[1] - a[1]);
    if (d > most) {
      most = d;
      far = p;
    }
  }
  let out = 0;
  for (const p of loop) out = Math.max(out, Math.abs((far[0] - a[0]) * (p[1] - a[1]) - (far[1] - a[1]) * (p[0] - a[0])) / most);
  return out;
}

export function checkSeed(seed: number): void {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) {
    throw new ScallionError("invalid seed", [{ path: "seed", message: "expected a whole number from 0 to 4294967295" }]);
  }
}

export function checkShapeType(ready: PreparedKit, shape: Shape): void {
  if (shape.type === ready.kit.shape) return;
  throw new ScallionError("invalid shape", [{ path: "type", message: `the kit "${ready.kit.id}" needs a ${ready.kit.shape}, got a ${shape.type}` }]);
}

/**
 * Generate all parts, surfaces and colliders for a shape.
 *
 * Accepts a kit as plain JSON (validated on every call) or the result of prepareKit() (fast).
 * Throws ScallionError if kit, shape or seed are not valid. Everything that merely does not fit
 * is reported in layout.warnings instead.
 */
export function generate(kit: Kit | PreparedKit, shape: Shape, options: GenerateOptions = {}): Layout {
  const ready = prepareKit(kit);
  const seed = options.seed ?? 0;
  checkSeed(seed);
  const limits = resolveLimits(options.limits, ready.kit.limits);
  const clean = unwrap("invalid shape", validateShape(shape, limits));
  checkShapeType(ready, clean);
  const { params, notes } = resolveParams(ready.kit, options.params);
  const out = new Builder(ready.kit, ready.nodeIds, limits);
  for (const note of notes) out.warn("param-adjusted", 0, () => note);
  const g = new Generator(ready, out, params, options.terrain ?? null);
  const root = setUp(g, clean, seed);
  if (root) {
    g.visit(ready.kit.root, root);
    g.checkOpenings(clean);
  } else out.warn("degenerate-shape", 0, () => "the shape has no usable extent, nothing was placed");
  return out.finish({ kit: ready.kit.id, kitVersion: ready.kit.version, kitHash: ready.hash, seed, shape: clean, params });
}

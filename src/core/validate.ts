// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { Checker, isSafeId, shorten, unwrap } from "./check.ts";
import type { Result } from "./check.ts";
import { ExpressionError, parseExpression, variablesOf } from "./expression.ts";
import type { Ast } from "./expression.ts";
import { hashString, hex8 } from "./hash.ts";
import { HARD_LIMITS, KIT_LIMITS } from "./limits.ts";
import type { Kit, Limits, LineSource, Node, NodeType, Param, PartDef, RoadNode, ShapeType, Tolerance } from "./types.ts";

/** Variables that exist in every expression, besides the parameters of the kit. */
export const LOCALS = [
  "index",
  "count",
  "t",
  "length",
  "height",
  "width",
  "random",
  "segment",
  "drop",
  "bend",
  "row",
  "column",
  "rows",
  "columns",
  "edge",
] as const;

/** Local sizes that come from the shape. The others may start as a parameter of the same name. */
const FROM_SHAPE: Record<ShapeType, readonly string[]> = {
  line: ["length"],
  face: ["length", "height"],
  area: [],
  spot: ["length", "height", "width"],
};

/** A validated kit, ready for generation. Create it with prepareKit(). */
export interface PreparedKit {
  /** Clean, frozen copy. */
  readonly kit: Kit;
  /** Content hash without names and descriptions, 8 hex digits. */
  readonly hash: string;
  readonly expressions: ReadonlyMap<string, Ast>;
  readonly nodeIds: readonly string[];
  readonly nodeIndex: ReadonlyMap<Node, number>;
  readonly nodeHashes: readonly number[];
  /** Ids that some scatter node wants to avoid. */
  readonly marked: ReadonlySet<string>;
  /** The node that builds a road, if there is one. Such kits join each other. */
  readonly road: RoadNode | null;
}

type Space = "line" | "area" | "box";

const prepared = new WeakSet<object>();

const BASE = ["type", "id", "when", "chance", "vars", "offset", "rotate", "scale", "tint", "jitter"];
const LOOK = ["material", "color", "uv", "cost"];
const FIELDS: Record<NodeType, readonly string[]> = {
  part: ["part", "length", "height", "width", "tile", "misfit"],
  group: ["children", "collider"],
  choice: ["options"],
  repeat: ["count", "step", "center", "ring", "node"],
  stack: ["items", "count"],
  along: ["on", "spacing", "fit", "post", "corner", "start", "end", "edge", "between", "openings", "cornerAngle", "margin", "inset", "follow", "ground", "arch", "upright", "height", "width"],
  grid: ["plane", "cell", "mode", "fit", "gap", "stagger", "vary", "minPiece", "edge", "angle", "align", "openings", "ground", "node"],
  scatter: ["density", "minDistance", "margin", "falloff", "width", "turn", "avoid", "ground", "node"],
  strip: [...LOOK, "on", "width", "profile", "step", "wobble", "soft", "smooth", "caps", "drape", "openings", "ground", "arch", "collider", "walkable"],
  fill: [...LOOK, "detail", "soft", "thickness", "angle", "ground"],
  roof: ["style", "pitch", "base", "overhang", "ridgeAxis", "surface", "slope", "gable", "ridge", "collider", "walkable"],
  road: ["width", "left", "right", "surfaces", "pavement", "kerb", "line", "start", "end"],
};
const NODE_TYPES = Object.keys(FIELDS) as NodeType[];
const SOURCES: Record<Space, readonly LineSource[]> = {
  line: ["path"],
  area: ["outline", "holes"],
  box: ["base", "front", "back", "left", "right", "top", "outline"],
};
const OPENING_NODES = ["gate", "gap", "door", "window", "over", "under"] as const;

type Out = Record<string, unknown>;

class KitReader extends Checker {
  readonly expressions = new Map<string, Ast>();
  readonly nodeIds: string[] = [];
  readonly nodeIndex = new Map<Node, number>();
  readonly usedIds = new Set<string>();
  readonly avoided: { path: string; id: string }[] = [];
  road: { node: RoadNode; path: string } | null = null;
  parts: ReadonlySet<string> = new Set();
  params: ReadonlySet<string> = new Set();
  nodeCount = 0;

  num(value: unknown, path: string, scope: ReadonlySet<string>): number | string {
    if (typeof value !== "string") {
      if (typeof value === "number") return this.number(value, path, -1e6, 1e6);
      this.fail(path, `expected a number or an expression, got ${shorten(value)}`, "not-number", { got: shorten(value) });
      return 0;
    }
    try {
      let ast = this.expressions.get(value);
      if (!ast) this.expressions.set(value, (ast = parseExpression(value)));
      for (const name of variablesOf(ast)) {
        const known = name.startsWith("param.") ? this.params.has(name.slice(6)) : scope.has(name);
        if (!known) this.fail(path, `unknown name "${name}" in "${value}"`, "unknown-variable", { name });
      }
    } catch (e) {
      if (!(e instanceof ExpressionError)) throw e;
      this.fail(path, `bad expression ${shorten(value)}: ${e.message}`, "bad-expression", { got: shorten(value) });
    }
    return value;
  }

  nums(value: unknown, path: string, size: number, scope: ReadonlySet<string>): (number | string)[] {
    const list = this.list(value, path, size, size) ?? [];
    return list.map((v, i) => this.num(v, `${path}[${i}]`, scope));
  }

  cost(value: unknown, path: string): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.entries(value, path, KIT_LIMITS.maxOptions)) out[k] = this.number(v, `${path}.${k}`, 0, 1e6);
    return out;
  }

  localized(value: unknown, path: string): { en: string; de?: string } {
    const f = this.fields(value, path, ["en", "de"]);
    const out: { en: string; de?: string } = { en: f ? this.text(f.en, `${path}.en`, KIT_LIMITS.maxText) : "" };
    if (f?.de !== undefined) out.de = this.text(f.de, `${path}.de`, KIT_LIMITS.maxText);
    return out;
  }

  param(value: unknown, path: string): Param | null {
    const type = this.oneOf((value as { type?: unknown } | null)?.type, `${path}.type`, ["number", "integer", "boolean", "choice"] as const);
    const own = type === "boolean" ? [] : type === "choice" ? ["options"] : ["min", "max", "step", "unit"];
    const f = this.fields(value, path, ["type", "label", "default", ...own]);
    if (!f) return null;
    const label = f.label === undefined ? {} : { label: this.localized(f.label, `${path}.label`) };
    if (type === "boolean") return { type, ...label, default: this.bool(f.default, `${path}.default`) };
    if (type === "choice") {
      const options = (this.list(f.options, `${path}.options`, 1, KIT_LIMITS.maxOptions) ?? []).map((o, i) => {
        const g = this.fields(o, `${path}.options[${i}]`, ["value", "label"]);
        const choice = { value: g ? this.id(g.value, `${path}.options[${i}].value`) : "" };
        return g?.label === undefined ? choice : { ...choice, label: this.localized(g.label, `${path}.options[${i}].label`) };
      });
      const fallback = this.text(f.default, `${path}.default`, 64);
      if (!options.some((o) => o.value === fallback)) this.fail(`${path}.default`, `${shorten(fallback)} is not one of the options`);
      if (new Set(options.map((o) => o.value)).size !== options.length) this.fail(`${path}.options`, "values must be different");
      return { type, ...label, options, default: fallback };
    }
    const read = (key: string): number => {
      const v = this.number(f[key], `${path}.${key}`, -1e6, 1e6);
      if (Math.abs(v * 10000 - Math.round(v * 10000)) > 1e-4) this.fail(`${path}.${key}`, "at most 4 decimals");
      if (type === "integer" && !Number.isInteger(v)) this.fail(`${path}.${key}`, "must be a whole number");
      return v;
    };
    const min = read("min");
    const max = read("max");
    const fallback = read("default");
    if (max < min) this.fail(`${path}.max`, "must not be below min");
    if (fallback < min || fallback > max) this.fail(`${path}.default`, "must lie between min and max");
    const out: Param = { type, ...label, min, max, default: fallback };
    if (f.step !== undefined) {
      out.step = read("step");
      if (out.step < 0.001) this.fail(`${path}.step`, "must be at least 0.001");
    }
    if (f.unit !== undefined) out.unit = this.text(f.unit, `${path}.unit`, 16);
    return out;
  }

  part(value: unknown, path: string): PartDef | null {
    const f = this.fields(value, path, ["mesh", "size", "axis", "tolerance", "options", "material", "tint", "collider", "walkable", "cost", "name"]);
    if (!f) return null;
    const out: PartDef = {
      mesh: this.id(f.mesh, `${path}.mesh`),
      size: this.vector(f.size, `${path}.size`, 3, 0.001, 1000) as [number, number, number],
    };
    if (f.axis !== undefined) out.axis = this.oneOf(f.axis, `${path}.axis`, ["x", "y", "z"] as const);
    if (f.tolerance !== undefined) {
      const range = (v: unknown, p: string): [number, number] => {
        const [lo, hi] = this.vector(v, p, 2, 0.1, 10);
        if (lo > 1 || hi < 1) this.fail(p, "must include 1");
        return [lo, hi];
      };
      if (Array.isArray(f.tolerance)) out.tolerance = range(f.tolerance, `${path}.tolerance`);
      else {
        const g = this.fields(f.tolerance, `${path}.tolerance`, ["length", "height", "width"]);
        const t: Exclude<Tolerance, unknown[]> = {};
        for (const key of ["length", "height", "width"] as const) if (g?.[key] !== undefined) t[key] = range(g[key], `${path}.tolerance.${key}`);
        out.tolerance = t;
      }
    }
    if (f.options !== undefined) {
      const options: Record<string, number | string | boolean> = {};
      for (const [k, v] of this.entries(f.options, `${path}.options`, KIT_LIMITS.maxOptions)) {
        const p = `${path}.options.${k}`;
        if (typeof v === "boolean") options[k] = v;
        else if (typeof v === "string") options[k] = this.text(v, p, 64);
        else options[k] = this.number(v, p, -1e6, 1e6);
      }
      out.options = options;
    }
    if (f.material !== undefined) out.material = this.id(f.material, `${path}.material`);
    if (f.tint !== undefined) out.tint = this.vector(f.tint, `${path}.tint`, 3, 0, 4) as [number, number, number];
    if (f.collider !== undefined) {
      if (typeof f.collider === "string") out.collider = this.oneOf(f.collider, `${path}.collider`, ["none", "box"] as const);
      else {
        const g = this.fields(f.collider, `${path}.collider`, ["size", "offset"]);
        if (g) {
          out.collider = { size: this.vector(g.size, `${path}.collider.size`, 3, 0.001, 1000) as [number, number, number] };
          if (g.offset !== undefined) out.collider.offset = this.vector(g.offset, `${path}.collider.offset`, 3, -1000, 1000) as [number, number, number];
        }
      }
    }
    if (f.walkable !== undefined) out.walkable = this.bool(f.walkable, `${path}.walkable`);
    if (f.cost !== undefined) out.cost = this.cost(f.cost, `${path}.cost`);
    if (f.name !== undefined) out.name = this.localized(f.name, `${path}.name`);
    return out;
  }

  node(value: unknown, path: string, space: Space, outer: ReadonlySet<string>, depth: number): Node | null {
    if (++this.nodeCount > KIT_LIMITS.maxNodes) {
      if (this.nodeCount === KIT_LIMITS.maxNodes + 1) this.fail(path, `more than ${KIT_LIMITS.maxNodes} nodes`);
      return null;
    }
    if (depth > KIT_LIMITS.maxNesting) {
      this.fail(path, `nested deeper than ${KIT_LIMITS.maxNesting}`);
      return null;
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      this.fail(path, `expected a node, got ${shorten(value)}`, "not-object", { got: shorten(value) });
      return null;
    }
    const wanted = (value as { type?: unknown }).type;
    if (!NODE_TYPES.includes(wanted as NodeType)) {
      this.fail(`${path}.type`, `expected one of ${NODE_TYPES.join(", ")}, got ${shorten(wanted)}`, "bad-option", { options: NODE_TYPES.join(", "), got: shorten(wanted) });
      return null;
    }
    const type = wanted as NodeType;
    const f = this.fields(value, path, [...(type === "road" ? ["type", "id"] : BASE), ...FIELDS[type]]);
    if (!f) return null;
    const out: Out = { type };
    const node = out as unknown as Node;

    // Register before the children so that ids follow the reading order.
    let id = path;
    if (f.id !== undefined) {
      id = this.id(f.id, `${path}.id`);
      if (this.usedIds.has(id)) this.fail(`${path}.id`, `"${id}" is used twice`, "duplicate", { name: id });
      this.usedIds.add(id);
      out.id = id;
    }
    this.nodeIndex.set(node, this.nodeIds.length);
    this.nodeIds.push(id);

    let scope = outer;
    if (f.vars !== undefined) {
      const inner = new Set(outer);
      const vars: Out = {};
      for (const [name, v] of this.entries(f.vars, `${path}.vars`, KIT_LIMITS.maxOptions)) {
        const p = `${path}.vars.${name}`;
        if ((LOCALS as readonly string[]).includes(name) || this.params.has(name) || name === "param") this.fail(p, "this name is already taken");
        if (name.includes("-")) this.fail(p, "variable names must not contain -");
        vars[name] = this.num(v, p, inner);
        inner.add(name);
      }
      out.vars = vars;
      scope = inner;
    }

    const at = (key: string): string => `${path}.${key}`;
    const has = (key: string): boolean => f[key] !== undefined;
    const need = (key: string): void => {
      if (!has(key)) this.fail(at(key), "is required", "missing");
    };
    const num = (...keys: string[]): void => {
      for (const key of keys) if (has(key)) out[key] = this.num(f[key], at(key), scope);
    };
    const nums = (size: number, ...keys: string[]): void => {
      for (const key of keys) if (has(key)) out[key] = this.nums(f[key], at(key), size, scope);
    };
    const flag = (...keys: string[]): void => {
      for (const key of keys) if (has(key)) out[key] = this.bool(f[key], at(key));
    };
    const pick = (key: string, options: readonly string[]): void => {
      if (has(key)) out[key] = this.oneOf(f[key], at(key), options);
    };
    const child = (key: string, inside: Space): void => {
      if (has(key)) out[key] = this.node(f[key], at(key), inside, scope, depth + 1);
    };
    const look = (from: Out, to: Out, p: string): void => {
      if (from.material === undefined) this.fail(`${p}.material`, "is required", "missing");
      else to.material = this.id(from.material, `${p}.material`);
      if (from.color !== undefined) to.color = this.nums(from.color, `${p}.color`, 3, scope);
      if (from.uv !== undefined) to.uv = this.nums(from.uv, `${p}.uv`, 2, scope);
      if (from.cost !== undefined) to.cost = this.cost(from.cost, `${p}.cost`);
    };

    num("when", "chance", "scale");
    nums(3, "offset", "rotate", "tint");
    if (has("jitter")) {
      const g = this.fields(f.jitter, at("jitter"), ["position", "rotate", "scale", "shade"]);
      const jitter: Out = {};
      for (const key of ["position", "rotate"]) if (g?.[key] !== undefined) jitter[key] = this.nums(g[key], at(`jitter.${key}`), 3, scope);
      for (const key of ["scale", "shade"]) if (g?.[key] !== undefined) jitter[key] = this.num(g[key], at(`jitter.${key}`), scope);
      out.jitter = jitter;
    }
    // Lines and areas live in world space: only parts can be turned or resized there.
    const jitter = out.jitter as Out | undefined;
    if (space !== "box" && type !== "part") {
      for (const [name, v] of [["rotate", out.rotate], ["scale", out.scale], ["jitter.rotate", jitter?.rotate], ["jitter.scale", jitter?.scale]]) {
        if (v !== undefined) this.fail(at(name as string), `not possible directly on ${space === "line" ? "a line" : "an area"}; put it on the nodes inside`);
      }
    }
    if ((type === "strip" || type === "along") && space === "line" && Array.isArray(out.offset) && out.offset[0] !== 0) {
      this.fail(at("offset[0]"), "must be 0 on a line; use margin to shorten it");
    }

    switch (type) {
      case "part": {
        need("part");
        const names = Array.isArray(f.part) ? (this.list(f.part, at("part"), 1, 16) ?? []) : [f.part];
        names.forEach((name, i) => {
          const p = Array.isArray(f.part) ? at(`part[${i}]`) : at("part");
          if (name !== undefined && !(isSafeId(name) && this.parts.has(name))) this.fail(p, `the kit has no part ${shorten(name)}`, "unknown-part", { name: shorten(name) });
        });
        out.part = Array.isArray(f.part) ? [...names] : f.part;
        num("length", "height", "width");
        flag("tile");
        pick("misfit", ["clamp", "skip"]);
        break;
      }
      case "group": {
        need("children");
        const list = has("children") ? (this.list(f.children, at("children"), 0, KIT_LIMITS.maxListLength) ?? []) : [];
        out.children = list.map((v, i) => this.node(v, at(`children[${i}]`), space, scope, depth + 1));
        if (has("collider")) {
          const g = this.fields(f.collider, at("collider"), ["size", "offset", "walkable"]);
          const c: Out = {};
          if (g) {
            c.size = this.nums(g.size, at("collider.size"), 3, scope);
            if (g.offset !== undefined) c.offset = this.nums(g.offset, at("collider.offset"), 3, scope);
            if (g.walkable !== undefined) c.walkable = this.bool(g.walkable, at("collider.walkable"));
          }
          out.collider = c;
        }
        break;
      }
      case "choice":
      case "stack": {
        const key = type === "choice" ? "options" : "items";
        const value2 = type === "choice" ? "weight" : "rise";
        need(key);
        const list = has(key) ? (this.list(f[key], at(key), 1, KIT_LIMITS.maxListLength) ?? []) : [];
        out[key] = list.map((v, i) => {
          const p = at(`${key}[${i}]`);
          const g = this.fields(v, p, [value2, "node"]);
          const item: Out = {};
          if (!g) return item;
          if (g[value2] !== undefined) item[value2] = this.num(g[value2], `${p}.${value2}`, scope);
          else if (type === "stack") this.fail(`${p}.rise`, "is required", "missing");
          item.node = this.node(g.node, `${p}.node`, space, scope, depth + 1);
          return item;
        });
        if (type === "stack") num("count");
        break;
      }
      case "repeat":
        need("count");
        need("node");
        num("count", "ring");
        nums(3, "step");
        flag("center");
        child("node", space);
        break;
      case "along": {
        need("spacing");
        num("spacing", "cornerAngle", "inset", "arch", "height", "width");
        nums(2, "margin");
        pick("on", SOURCES[space]);
        pick("fit", ["adjust", "fixed"]);
        pick("follow", ["tilt", "step"]);
        pick("ground", ["terrain", "shape"]);
        flag("upright");
        for (const key of ["post", "corner", "start", "end", "edge", "between"]) child(key, "box");
        if (has("openings")) {
          const g = this.fields(f.openings, at("openings"), OPENING_NODES);
          const o: Out = {};
          for (const key of OPENING_NODES) if (g?.[key] !== undefined) o[key] = this.node(g[key], at(`openings.${key}`), "box", scope, depth + 1);
          out.openings = o;
        }
        break;
      }
      case "grid":
        if (space === "line") this.fail(path, "grid needs a face, an area or a box; on a line put it inside along.between");
        need("cell");
        need("node");
        nums(2, "cell", "gap");
        num("stagger", "vary", "minPiece", "angle");
        pick("plane", ["wall", "floor"]);
        if (space === "area" && out.plane === "wall") this.fail(at("plane"), "an area is always a floor");
        pick("mode", ["cells", "rows"]);
        pick("fit", ["adjust", "fixed"]);
        pick("edge", ["inside", "center"]);
        pick("align", ["edge", "world"]);
        pick("openings", ["skip", "ignore"]);
        pick("ground", ["terrain", "shape"]);
        child("node", "box");
        break;
      case "scatter":
        need("density");
        need("node");
        num("density", "minDistance", "margin", "falloff", "width", "turn");
        if (space === "line") need("width");
        pick("ground", ["terrain", "shape"]);
        if (has("avoid")) {
          out.avoid = (this.list(f.avoid, at("avoid"), 0, 16) ?? []).map((a, i) => {
            const p = at(`avoid[${i}]`);
            const g = this.fields(a, p, ["node", "distance"]);
            const item: Out = {};
            if (!g) return item;
            item.node = this.id(g.node, `${p}.node`);
            this.avoided.push({ path: `${p}.node`, id: item.node as string });
            item.distance = this.num(g.distance, `${p}.distance`, scope);
            return item;
          });
        }
        child("node", "box");
        break;
      case "strip":
        look(f, out, path);
        if (has("width") === has("profile")) this.fail(path, "needs either width or profile");
        num("width", "step", "soft", "arch");
        if (has("profile")) {
          out.profile = (this.list(f.profile, at("profile"), 2, KIT_LIMITS.maxListLength) ?? []).map((p, i) => this.nums(p, at(`profile[${i}]`), 2, scope));
        }
        if (has("wobble")) {
          const g = this.fields(f.wobble, at("wobble"), ["amount", "scale"]);
          const w: Out = {};
          if (g) {
            w.amount = this.num(g.amount, at("wobble.amount"), scope);
            if (g.scale !== undefined) w.scale = this.num(g.scale, at("wobble.scale"), scope);
          }
          out.wobble = w;
        }
        pick("on", SOURCES[space]);
        pick("drape", ["each", "level"]);
        pick("openings", ["skip", "ignore"]);
        pick("ground", ["terrain", "shape"]);
        flag("smooth", "caps", "collider", "walkable");
        break;
      case "fill":
        if (space === "line") this.fail(path, "fill needs an area or a box");
        look(f, out, path);
        num("detail", "soft", "thickness", "angle");
        pick("ground", ["terrain", "shape"]);
        break;
      case "roof":
        if (space === "line") this.fail(path, "roof needs an area or a box");
        need("style");
        pick("style", ["gable", "hip", "shed"]);
        num("pitch", "base");
        nums(2, "overhang");
        pick("ridgeAxis", ["auto", "x", "z"]);
        flag("collider", "walkable");
        if (has("surface")) {
          const g = this.fields(f.surface, at("surface"), [...LOOK, "thickness"]);
          const s: Out = {};
          if (g) {
            look(g, s, at("surface"));
            if (g.thickness !== undefined) s.thickness = this.num(g.thickness, at("surface.thickness"), scope);
          }
          out.surface = s;
        }
        for (const key of ["slope", "gable", "ridge"]) child(key, "box");
        break;
      case "road": {
        if (space !== "line") this.fail(path, "road needs a line");
        else if (!/^root(\.children\[\d+\])?$/.test(path)) this.fail(path, "road must be the root or a direct child of the root group");
        if (this.road) this.fail(path, "a kit can have only one road");
        // Other roads have to know its size before it is built.
        const own = new Set(this.params);
        need("width");
        need("surfaces");
        need("pavement");
        need("kerb");
        for (const key of ["width", "left", "right", "start", "end"]) if (has(key)) out[key] = this.num(f[key], at(key), own);
        const part = (from: unknown, p: string, more: readonly string[]): Out => {
          const g = this.fields(from, p, [...LOOK, ...more]);
          const s: Out = {};
          if (!g) return s;
          look(g, s, p);
          for (const key of more) if (g[key] !== undefined) s[key] = this.num(g[key], `${p}.${key}`, own);
          return s;
        };
        if (has("surfaces")) out.surfaces = (this.list(f.surfaces, at("surfaces"), 1, 16) ?? []).map((s, i) => part(s, at(`surfaces[${i}]`), ["when", "fringe"]));
        if (has("pavement")) out.pavement = part(f.pavement, at("pavement"), []);
        if (has("kerb")) out.kerb = part(f.kerb, at("kerb"), []);
        if (has("line")) out.line = part(f.line, at("line"), ["when"]);
        this.road = { node: node as RoadNode, path };
        break;
      }
    }
    return node;
  }
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Out)[key]);
  }
  return value;
}

/**
 * JSON with sorted keys, so that field order does not matter. Parts keep theirs: it is the output
 * order. So do the variables of a node: each may use, and hide, those before it.
 */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value !== "object" || value === null) return JSON.stringify(value) ?? "null";
  const keys = Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${keys.map((k) => {
    const v = (value as Out)[k];
    return `${JSON.stringify(k)}:${canonical(k === "vars" && typeof v === "object" && v !== null ? Object.entries(v) : v)}`;
  }).join(",")}}`;
}

function contentHash(kit: Kit): string {
  const params = Object.entries(kit.params ?? {}).map(([name, p]) => {
    const { label: _label, ...rest } = p;
    return [name, rest.type === "choice" ? { ...rest, options: rest.options.map((o) => o.value) } : rest];
  });
  const parts = Object.entries(kit.parts).map(([name, { name: _name, ...rest }]) => [name, rest]);
  return hex8(hashString(canonical([kit.id, kit.version, kit.shape, params, parts, kit.root, kit.limits ?? {}])));
}

function read(value: unknown): { reader: KitReader; kit: Kit } {
  const c = new KitReader();
  const kit = { id: "", version: "", name: { en: "" }, shape: "line", parts: {}, root: { type: "group", children: [] } } as Kit;
  const f = c.fields(value, "", ["id", "version", "name", "description", "shape", "tags", "defaultSize", "params", "parts", "root", "limits"]);
  if (!f) return { reader: c, kit };
  kit.id = c.id(f.id, "id");
  kit.version = c.text(f.version, "version", 32);
  if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(kit.version)) c.fail("version", `expected MAJOR.MINOR.PATCH, got ${shorten(f.version)}`, "bad-version", { got: shorten(f.version) });
  kit.name = c.localized(f.name, "name");
  if (f.description !== undefined) kit.description = c.localized(f.description, "description");
  kit.shape = c.oneOf(f.shape, "shape", ["line", "face", "area", "spot"] as const);
  if (f.tags !== undefined) kit.tags = (c.list(f.tags, "tags", 0, KIT_LIMITS.maxListLength) ?? []).map((t, i) => c.id(t, `tags[${i}]`));
  if (f.defaultSize !== undefined) kit.defaultSize = c.vector(f.defaultSize, "defaultSize", 3, 0.01, 2000) as [number, number, number];

  const scope = new Set<string>(LOCALS);
  const reserved = (LOCALS as readonly string[]).filter((n) => !["length", "height", "width"].includes(n) || FROM_SHAPE[kit.shape].includes(n));
  if (f.params !== undefined) {
    const params: Record<string, Param> = {};
    for (const [name, v] of c.entries(f.params, "params", KIT_LIMITS.maxParams)) {
      if (reserved.includes(name) || name === "param") c.fail(`params.${name}`, "this name is already taken by a built-in variable");
      if (name.includes("-")) c.fail(`params.${name}`, "parameter names must not contain -");
      const p = c.param(v, `params.${name}`);
      if (p) params[name] = p;
      scope.add(name);
    }
    kit.params = params;
    c.params = new Set(Object.keys(params));
  }
  for (const [name, v] of c.entries(f.parts, "parts", KIT_LIMITS.maxParts)) {
    const p = c.part(v, `parts.${name}`);
    if (p) kit.parts[name] = p;
  }
  c.parts = new Set(Object.keys(kit.parts));
  const space = kit.shape === "line" || kit.shape === "area" ? kit.shape : "box";
  const root = c.node(f.root, "root", space, scope, 1);
  if (root) kit.root = root;
  if (c.road && root && root.type !== "road") {
    for (const key of ["when", "chance", "vars", "offset", "tint", "jitter"]) if ((root as unknown as Out)[key] !== undefined) c.fail(`root.${key}`, "not possible around a road");
  }
  for (const a of c.avoided) if (!c.usedIds.has(a.id)) c.fail(a.path, `no node has the id "${a.id}"`);
  if (f.limits !== undefined) {
    const keys = Object.keys(HARD_LIMITS) as (keyof Limits)[];
    const g = c.fields(f.limits, "limits", keys);
    const limits: Partial<Limits> = {};
    for (const key of keys) if (g?.[key] !== undefined) limits[key] = Math.floor(c.number(g[key], `limits.${key}`, 0, HARD_LIMITS[key]));
    kit.limits = limits;
  }
  return { reader: c, kit };
}

/** Check a kit from outside. The returned kit is a clean copy with known fields only. */
export function validateKit(value: unknown): Result<Kit> {
  const { reader, kit } = read(value);
  return reader.result(kit);
}

/**
 * Validate and index a kit once, then generate from it as often as needed.
 * Throws ScallionError with all problems if the kit is not valid.
 */
export function prepareKit(value: unknown): PreparedKit {
  if (typeof value === "object" && value !== null && prepared.has(value)) return value as PreparedKit;
  const { reader, kit } = read(value);
  unwrap("invalid kit", reader.result(kit));
  const out: PreparedKit = Object.freeze({
    kit: deepFreeze(kit),
    hash: contentHash(kit),
    expressions: reader.expressions,
    nodeIds: reader.nodeIds,
    nodeIndex: reader.nodeIndex,
    nodeHashes: reader.nodeIds.map((id) => hashString(id)),
    marked: new Set(reader.avoided.map((a) => a.id)),
    road: reader.road?.node ?? null,
  });
  prepared.add(out);
  return out;
}

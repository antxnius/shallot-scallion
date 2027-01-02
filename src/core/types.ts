// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The public data model. Everything in a Kit, Shape and Placement is plain JSON.

import type { Quat, Vec3 } from "./vec.ts";

export type { Quat, Vec2, Vec3 } from "./vec.ts";

/** A number or an expression such as "height * 0.5". */
export type Num = number | string;
export type NumVec3 = [Num, Num, Num];
/** Text in several languages. English is required, German is used by the bundled editor. */
export type Localized = { en: string; de?: string };

// ---------------------------------------------------------------------------------------------
// Shapes: what the player draws. Distances in metres, angles in degrees.

export type LineOpening = { at: number; width: number; kind: "gate" | "gap" };
export type LineShape = {
  type: "line";
  points: Vec3[];
  closed?: boolean;
  smooth?: boolean;
  /**
   * Wanted radius of the curve at every point in metres, 0 for a sharp corner. The line then consists of
   * straight pieces and arcs that run into each other without a kink; an arc takes no more room than
   * there is. Not together with `smooth`.
   */
  bends?: number[];
  /** `at` is the middle of the opening, measured horizontally from the start of the line. */
  openings?: LineOpening[];
  /** Junctions with other roads. Worked out by joinRoads(), never drawn or stored in a project. */
  joins?: LineJoin[];
  /** Metres by which a short road is longer at its start and end, so that it reaches out of a junction. Also from joinRoads(). */
  stretch?: [number, number];
  /**
   * Room for the pavements where another road runs close by: [distance, left, right], sorted by distance
   * from the stretched start. Between two entries it changes evenly. More than the
   * pavement is wide is room for the grass behind it. Worked out by joinRoads().
   */
  room?: [number, number, number][];
};

/** One road where it leaves a junction. */
export type RoadArm = {
  /** Middle of the road at the edge of the junction. */
  at: Vec3;
  /** Horizontal direction [x, z] away from the junction. */
  dir: [number, number];
  /** Width of the carriageway. */
  width: number;
  /** Width of the pavements, seen along `dir`. 0 for none. */
  left: number;
  right: number;
  /**
   * The way from there to where the corner on that side begins, if it begins further in. Cross-sections
   * [x, z, direction x, direction z, width of the pavement], from the edge of the junction inwards.
   */
  inLeft?: [number, number, number, number, number][];
  inRight?: [number, number, number, number, number][];
  /**
   * The next arm leaves the same side of a third road a bit further on: the stretch of that road between
   * them as cross-sections in the direction of the next arm, and the width of its carriageway.
   */
  bay?: [number, number, number, number, number][];
  bayWidth?: number;
};

/** A stretch of a road that belongs to a junction. Distances along the line, from the stretched start. */
export type LineJoin = {
  from: number;
  /** On a closed line it may lie before `from`. */
  to: number;
  /** All roads of the junction, in turn around it. Only the one road that builds the junction has them. */
  arms?: RoadArm[];
  /** There is no clean junction here: this road gives way to another one. Without a length it only tells of a problem. */
  tight?: boolean;
};

/** x, y is the lower left corner, measured from the start of the wall. */
export type FaceOpening = { x: number; y: number; width: number; height: number; kind: "door" | "window" | "gap" };
export type FaceShape = {
  type: "face";
  /** Lower corner where the wall starts. */
  origin: Vec3;
  /** Direction the wall runs, degrees about +Y; 0 runs along +X, 90 along -Z. */
  angle?: number;
  /** Alternative to angle: horizontal direction [x, z]. */
  direction?: [number, number];
  length: number;
  height: number;
  openings?: FaceOpening[];
};

export type AreaShape = {
  type: "area";
  points: Vec3[];
  holes?: Vec3[][];
  /** Circles [x, z, radius] that scatter nodes keep free. */
  avoid?: Vec3[];
};

export type SpotShape = {
  type: "spot";
  /** Bottom centre. */
  position: Vec3;
  angle?: number;
  /** [length along X, height, width along Z] */
  size: Vec3;
};

export type Shape = LineShape | FaceShape | AreaShape | SpotShape;
export type ShapeType = Shape["type"];

// ---------------------------------------------------------------------------------------------
// Kits

export type NumberParam = { type: "number" | "integer"; label?: Localized; min: number; max: number; step?: number; default: number; unit?: string };
export type BooleanParam = { type: "boolean"; label?: Localized; default: boolean };
export type ChoiceParam = { type: "choice"; label?: Localized; options: { value: string; label?: Localized }[]; default: string };
export type Param = NumberParam | BooleanParam | ChoiceParam;
export type ParamValue = number | boolean | string;
export type Params = Record<string, ParamValue>;

export type Range = [number, number];
export type Axis = "x" | "y" | "z";
/** Allowed scale per axis: x = length, y = height, z = width. */
export type Tolerance = Range | { length?: Range; height?: Range; width?: Range };
/** "box" uses the part's size. offset moves the bottom centre of the box. */
export type PartCollider = "none" | "box" | { size: Vec3; offset?: Vec3 };

export type PartDef = {
  /** Name of the mesh in the part library. */
  mesh: string;
  /** Size in metres [length along X, height along Y, width along Z] at scale 1. */
  size: Vec3;
  /** Main axis, the one that may be fitted. Default "x"; posts use "y". */
  axis?: Axis;
  /** How far the part may be scaled. A plain range is for the main axis; default 0.85 to 1.15. */
  tolerance?: Tolerance;
  /** Passed to the part library, e.g. { "sides": 6 }. */
  options?: Record<string, number | string | boolean>;
  material?: string;
  tint?: Vec3;
  collider?: PartCollider;
  /** Characters can stand on the collider. */
  walkable?: boolean;
  /** Building cost of one piece, e.g. { "wood": 2 }. */
  cost?: Record<string, number>;
  name?: Localized;
};

export type Jitter = {
  /** Random shift up to plus or minus these metres. */
  position?: NumVec3;
  /** Random rotation up to plus or minus these degrees. */
  rotate?: NumVec3;
  /** Random uniform size change, 0.1 means 0.9 to 1.1. */
  scale?: Num;
  /** Random brightness change, 0.1 means 0.9 to 1.1. */
  shade?: Num;
};

export type NodeBase = {
  id?: string;
  /** Skip the node if this is 0. */
  when?: Num;
  /** Probability 0 to 1. */
  chance?: Num;
  /** Local variables, usable in this node and everything inside it. */
  vars?: Record<string, Num>;
  offset?: NumVec3;
  /** Degrees about X, Y, Z. */
  rotate?: NumVec3;
  /** Uniform scale. */
  scale?: Num;
  /** Colour multiplier [r, g, b]. */
  tint?: NumVec3;
  jitter?: Jitter;
};

export type PartNode = NodeBase & {
  type: "part";
  /** Name in kit.parts, or several: the one that fits the wanted size best is used. */
  part: string | string[];
  /** Wanted size in metres. Fitted within the tolerance of the part. */
  length?: Num;
  height?: Num;
  width?: Num;
  /** Use several pieces in a row along the main axis if one is too short. */
  tile?: boolean;
  /** What to do when nothing fits: use the nearest allowed size (default) or leave it out. */
  misfit?: "clamp" | "skip";
};

export type GroupNode = NodeBase & {
  type: "group";
  children: Node[];
  /** One box for the whole group. */
  collider?: { size: NumVec3; offset?: NumVec3; walkable?: boolean };
};

export type ChoiceNode = NodeBase & { type: "choice"; options: { weight?: Num; node: Node }[] };

export type RepeatNode = NodeBase & {
  type: "repeat";
  count: Num;
  /** Distance between two items. */
  step?: NumVec3;
  /** Centre the row on the origin. Default true. */
  center?: boolean;
  /** Place the items on a circle with this radius instead, each turned outwards. */
  ring?: Num;
  node: Node;
};

export type StackNode = NodeBase & {
  type: "stack";
  /** Layers from bottom to top; `rise` is the height of the layer. */
  items: { rise: Num; node: Node }[];
  /** Number of layers; the items are used in turn. Default: every item once. */
  count?: Num;
};

/** Which line a node follows. Lines use "path", areas "outline" or "holes", boxes and faces the rest. */
export type LineSource = "path" | "outline" | "holes" | "base" | "front" | "back" | "left" | "right" | "top";

export type OpeningNodes = {
  /** Fills the opening itself, by kind. */
  gate?: Node;
  gap?: Node;
  door?: Node;
  window?: Node;
  /** Wall above and below a door or window. */
  over?: Node;
  under?: Node;
};

export type AlongNode = NodeBase & {
  type: "along";
  on?: LineSource;
  spacing: Num;
  /** "adjust" stretches the spacing to end exactly; "fixed" keeps it and leaves a shorter rest. */
  fit?: "adjust" | "fixed";
  post?: Node;
  /** Default: post. */
  corner?: Node;
  start?: Node;
  end?: Node;
  /** Posts beside openings. Default: post. */
  edge?: Node;
  between?: Node;
  openings?: OpeningNodes;
  /** Turns sharper than this many degrees are corners. Default 20. */
  cornerAngle?: Num;
  /** Free distance at the start and end of the line. */
  margin?: [Num, Num];
  /** Spans end this far before the post centres. */
  inset?: Num;
  /** How spans follow a slope: tilted, or level at the lower ("step") end. */
  follow?: "tilt" | "step";
  /** "terrain" (default) stands on the ground if there is one, "shape" on the drawn heights. */
  ground?: "terrain" | "shape";
  /** Height of an arch in the middle of the line; negative values sag. */
  arch?: Num;
  /** Keep posts vertical inside a tilted box. */
  upright?: boolean;
  /** Size handed to the children as "height" and "width". */
  height?: Num;
  width?: Num;
};

export type GridNode = NodeBase & {
  type: "grid";
  /** "wall": length by height. "floor": length by width. Areas are always floors. */
  plane?: "wall" | "floor";
  /** Wanted cell size [along, up or across]. */
  cell: [Num, Num];
  /** "cells" places equal cells, "rows" cuts pieces to the ends of every row. */
  mode?: "cells" | "rows";
  /** "adjust" (default on boxes) fills the face exactly, "fixed" (default on areas) keeps the cell. */
  fit?: "adjust" | "fixed";
  /** Gap between cells. */
  gap?: [Num, Num];
  /** Shift of every second row as a part of a cell, e.g. 0.5. */
  stagger?: Num;
  /** Random change of piece lengths in "rows" mode, 0 to 0.45. */
  vary?: Num;
  /** Rows mode: shorter pieces are joined to their neighbour (metres). */
  minPiece?: Num;
  /** Cells mode: keep a cell if it is completely "inside" or if its "center" is. */
  edge?: "inside" | "center";
  /** Direction of the rows on a floor, in degrees. */
  angle?: Num;
  /** Areas: measure the angle from the first edge (default) or from the world X axis. */
  align?: "edge" | "world";
  openings?: "skip" | "ignore";
  ground?: "terrain" | "shape";
  node: Node;
};

export type ScatterNode = NodeBase & {
  type: "scatter";
  /** Wanted items per square metre. */
  density: Num;
  minDistance?: Num;
  /** Free distance to the edge, to holes and to avoid zones. */
  margin?: Num;
  /** Over this distance from the edge the density rises from 0 to full. */
  falloff?: Num;
  /** Width of the band when scattering along a line. */
  width?: Num;
  /** Random turn about Y, plus or minus degrees. Default 180. */
  turn?: Num;
  /** Keep a distance to everything placed by nodes with these ids (earlier in the kit). */
  avoid?: { node: string; distance: Num }[];
  ground?: "terrain" | "shape";
  node: Node;
};

export type SurfaceLook = {
  material: string;
  color?: NumVec3;
  /** Metres covered by one texture tile [across, along]. */
  uv?: [Num, Num];
  /** Building cost per square metre. */
  cost?: Record<string, number>;
};

export type StripNode = NodeBase &
  SurfaceLook & {
    type: "strip";
    on?: LineSource;
    width?: Num;
    /** Cross-section from left to right as [side, up]; replaces width. */
    profile?: [Num, Num][];
    /** Distance between cross-sections. Default 1. */
    step?: Num;
    /** Uneven left and right edge: up to `amount` metres, changing every `scale` metres. */
    wobble?: { amount: Num; scale?: Num };
    /** Fade the alpha at both sides over this many metres. */
    soft?: Num;
    /** Smooth shading across the profile. Default true. */
    smooth?: boolean;
    /** Close both ends of a profile that encloses a cross-section. */
    caps?: boolean;
    /** Every edge follows the ground (default) or the cross-section stays level. */
    drape?: "each" | "level";
    openings?: "skip" | "ignore";
    ground?: "terrain" | "shape";
    arch?: Num;
    collider?: boolean;
    walkable?: boolean;
  };

export type FillNode = NodeBase &
  SurfaceLook & {
    type: "fill";
    /** Longest triangle edge; needed to follow uneven ground. 0 keeps triangles as large as possible. */
    detail?: Num;
    /** Fade the alpha towards the edge over this many metres. */
    soft?: Num;
    /** Adds side walls of this height below the surface. */
    thickness?: Num;
    /** Texture direction in degrees. */
    angle?: Num;
    ground?: "terrain" | "shape";
  };

export type RoofNode = NodeBase & {
  type: "roof";
  style: "gable" | "hip" | "shed";
  /** Degrees. Default 45. */
  pitch?: Num;
  /** Height of the eaves above the origin. Default: height of the box. */
  base?: Num;
  /** [at the gable ends, at the eaves]. A hip roof uses the second value on all sides. */
  overhang?: [Num, Num];
  /** Direction of the ridge. Default "auto": along the longer side. */
  ridgeAxis?: "auto" | "x" | "z";
  /** Closed slabs for the slopes. Leave out if `slope` places the covering. */
  surface?: SurfaceLook & { thickness?: Num };
  /** Runs once per slope in a box lying on it: length = eaves, height = eaves to ridge. */
  slope?: Node;
  /** Runs for every upright wall piece under the roof, clipped to its outline. */
  gable?: Node;
  /** Runs once in a box along the ridge. */
  ridge?: Node;
  /** Box colliders for the slopes. */
  collider?: boolean;
  walkable?: boolean;
};

export type RoadSurface = SurfaceLook & {
  /** The first surface whose condition is not 0 is used. */
  when?: Num;
  /** Soft outer edge of this width where there is no pavement, instead of an upright one. */
  fringe?: Num;
};

/**
 * A road with kerbs, pavements, junctions and ends, along the whole line. It is the root of the kit or
 * a direct child of the root group. Sizes and ends may only use parameters, so that other roads can
 * find out how wide it is.
 */
export type RoadNode = { [K in Exclude<keyof NodeBase, "id">]?: undefined } & {
  type: "road";
  id?: string;
  /** Width of the carriageway. */
  width: Num;
  /** Width of the pavements with their kerbs, 0 for none. */
  left?: Num;
  right?: Num;
  surfaces: RoadSurface[];
  pavement: SurfaceLook;
  kerb: SurfaceLook;
  /** Dashes along the middle. */
  line?: SurfaceLook & { when?: Num };
  /** "straight", "round" or "turn" for a turning place. Used where the road is not joined. */
  start?: Num;
  end?: Num;
};

export type Node = PartNode | GroupNode | ChoiceNode | RepeatNode | AlongNode | GridNode | ScatterNode | StackNode | StripNode | FillNode | RoofNode | RoadNode;
export type NodeType = Node["type"];

export type Kit = {
  id: string;
  /** MAJOR.MINOR.PATCH */
  version: string;
  name: Localized;
  description?: Localized;
  shape: ShapeType;
  tags?: string[];
  /** Suggested size for a new spot or face [length, height, width]. */
  defaultSize?: Vec3;
  params?: Record<string, Param>;
  parts: Record<string, PartDef>;
  root: Node;
  /** May only lower the general limits. */
  limits?: Partial<Limits>;
};

// ---------------------------------------------------------------------------------------------
// Limits

export type Limits = {
  /** Points of a line, or of an area including its holes. */
  maxPoints: number;
  maxOpenings: number;
  /** Largest length, width or height of a shape in metres. */
  maxDimension: number;
  maxInstances: number;
  maxVertices: number;
  maxColliders: number;
  /** Nodes visited during generation. */
  maxSteps: number;
};

// ---------------------------------------------------------------------------------------------
// Result

export type WarningCode =
  | "degenerate-shape"
  | "self-crossing"
  | "not-rectangular"
  | "stretch"
  | "skipped-part"
  | "spacing"
  | "sharp-corner"
  | "expression"
  | "density-reduced"
  | "param-adjusted"
  | "opening-cut"
  | "opening-overlap"
  | "opening-close"
  | "road-tight"
  | "road-turn"
  | "road-many"
  | "limit-instances"
  | "limit-vertices"
  | "limit-colliders"
  | "limit-steps";

export type Warning = { code: WarningCode; node: string; message: string; count: number };

/** All instances of one part. Arrays are packed: 3 values per position, 4 per rotation, 3 per scale and tint. */
export type LayoutPart = {
  /** Name in kit.parts. */
  part: string;
  mesh: string;
  size: Vec3;
  count: number;
  positions: Float32Array;
  rotations: Float32Array;
  scales: Float32Array;
  /** Linear RGB multiplier. */
  tints: Float32Array;
  /** Index into layout.nodes for every instance. */
  nodes: Uint16Array;
};

export type LayoutMesh = {
  /** Index into layout.nodes. */
  node: number;
  material: string;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  /** Linear RGBA, 4 values per vertex. */
  colors: Float32Array;
  indices: Uint32Array;
  /** Some alpha values are below 1. */
  transparent: boolean;
  /** Surface in square metres. */
  area: number;
};

/** Oriented box given by its centre and half sizes. */
export type Collider = { center: Vec3; half: Vec3; rotation: Quat; walkable: boolean; node: number };

export type Bounds = { min: Vec3; max: Vec3 };

export type Layout = {
  kit: string;
  kitVersion: string;
  /** Content hash of the kit, 8 hex digits. */
  kitHash: string;
  seed: number;
  /** Shape and params exactly as used, after rounding. */
  shape: Shape;
  params: Params;
  /** Only parts that occur, in the order of kit.parts. */
  parts: LayoutPart[];
  meshes: LayoutMesh[];
  colliders: Collider[];
  /** Ids of the kit nodes. */
  nodes: string[];
  /** null if nothing was placed. */
  bounds: Bounds | null;
  stats: { instances: number; vertices: number; triangles: number; colliders: number; steps: number };
  warnings: Warning[];
  /** 16 hex digits over everything visible and solid. */
  hash: string;
};

/** Height of the ground. Every client must use exactly the same terrain. */
export type Terrain = { height(x: number, z: number): number };

export type GenerateOptions = {
  /** Whole number from 0 to 4294967295. Default 0. */
  seed?: number;
  params?: Params;
  terrain?: Terrain;
  limits?: Partial<Limits>;
};

/** Everything that has to be stored or sent to rebuild a structure. */
export type Placement = {
  kit: string;
  kitVersion: string;
  kitHash: string;
  shape: Shape;
  params: Params;
  seed: number;
};

// ---------------------------------------------------------------------------------------------
// Part library interface (implemented in src/parts)

/**
 * Geometry of one part at scale 1. Right-handed, Y up, metres. The bounding box is
 * [size.x, size.y, size.z] with the origin at the bottom centre: x and z are centred, y starts at 0.
 */
export type PartMesh = {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  /** Linear RGB, 3 values per vertex. */
  colors: Float32Array;
  indices: Uint32Array;
  /** Name in the material palette. */
  material: string;
  size: Vec3;
  /** Main axis; see PartDef.axis. */
  axis: Axis;
  /** Allowed scale along the main axis. */
  tolerance: Range;
  collider?: PartCollider;
};

/** Builds the geometry for a part definition. Must be deterministic. */
export type PartLibrary = { build(def: PartDef): PartMesh; has(mesh: string): boolean };

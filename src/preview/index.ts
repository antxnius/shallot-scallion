// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// A picture of structures without a browser, a graphics card or other packages. Only for Node.

import { ScallionError } from "../core/check.ts";
import type { Bounds, Terrain, Vec3 } from "../core/types.ts";
import type { Structure } from "../export/geometry.ts";
import type { ModelLibrary } from "../models/index.ts";
import type { PartLook } from "../parts/index.ts";
import { enlarged, parallel, perspective, project } from "./camera.ts";
import type { Camera, Points } from "./camera.ts";
import { pixelsOf, placeLabels, textSize, write } from "./labels.ts";
import type { Box, Label } from "./labels.ts";
import { packPng } from "./png.ts";
import { TooMuch } from "./raster.ts";
import type { Budget } from "./raster.ts";
import { renderView, Shadows } from "./render.ts";
import type { Grid, Picture } from "./render.ts";
import { boundsOf, buildScene, terrainOf } from "./scene.ts";
import type { Drawable, Scene } from "./scene.ts";

export { findFloating } from "./floating.ts";
export type { Floating, FloatingOptions } from "./floating.ts";
export type { Label } from "./labels.ts";

/** "front" looks from +Z, "side" from +X, "top" straight down with X to the right and Z downwards. */
export type PreviewView = "corner" | "back" | "top" | "front" | "side";
export const PREVIEW_VIEWS: readonly PreviewView[] = ["corner", "back", "top", "front", "side"];
/** Width and height of a picture, in pixels. */
export const PREVIEW_SIZE = { width: 1232, height: 924, min: 160, max: 4096, maxPixels: 4_200_000 } as const;

export type PreviewStructure = Structure & {
  /** Number in the picture. Default: the place in the list, starting with 1. */
  number?: number;
};

export type PreviewOptions = {
  /** Models from readModels(). Without them the plain meshes are drawn. */
  models?: ModelLibrary | null;
  look?: PartLook;
  /** Height of the ground, or hills. The same as the structures were made for. Default 0. */
  ground?: number | Terrain;
  /** One view for the whole picture. Without it corner, top, front and back are shown together. */
  view?: PreviewView;
  /** Number of the structure to look at. The others are drawn too. */
  focus?: number;
  width?: number;
  height?: number;
  /** Numbers on the structures, titles of the views, and lines and metres of the plan. Default true. */
  labels?: boolean;
};

export type Preview = {
  /** The file. */
  png: Uint8Array;
  width: number;
  height: number;
  /** Where each view lies in the picture, and the numbers in it with the pixels they point at. */
  views: { view: PreviewView; x: number; y: number; width: number; height: number; labels: Label[] }[];
  /** What is not drawn as it is, in English. */
  notes: string[];
};

/** Direction the editor looks from when it is opened, in radians. */
const YAW = -0.6;
const VIEWS: Record<Exclude<PreviewView, "top">, { yaw: number; pitch: number; title: string }> = {
  corner: { yaw: YAW, pitch: 0.5, title: "corner from -x +z" },
  back: { yaw: YAW + Math.PI, pitch: 0.5, title: "back from +x -z" },
  front: { yaw: 0, pitch: 0.2, title: "front from +z" },
  side: { yaw: Math.PI / 2, pitch: 0.2, title: "side from +x" },
};
const TOP_TITLE = "top x right, z down";
/** Pixels that may be looked at for one picture, a few seconds of work. A farm needs about a tenth of it. */
const WORK = 1_500_000_000;
/** Up to this size a view is drawn with four samples per pixel. */
const FINE = 1_300_000;
/** Empty pixels between the views. */
const GAP = 2;

const bad = (path: string, message: string): ScallionError => new ScallionError("no picture", [{ path, message }]);

/** Round metres for the lines of the plan, so that they do not lie too close together. */
function gridOf(scale: number): Grid {
  for (let step = 1; ; step *= 10) {
    if (step * scale >= 7) return { step, strong: step * 5 };
    if (step * 5 * scale >= 7) return { step: step * 5, strong: step * 10 };
  }
}

/** Metres along the left and the lower edge of the plan. Returns the places they take. */
function ruler(picture: Picture, camera: Camera, grid: Grid): Box[] {
  const { width, height } = picture;
  const taken: Box[] = [];
  const at = (x: number, z: number): [number, number] => project(camera, [x, 0, z]) ?? [0, 0];
  const origin = at(0, 0);
  const put = (text: string, x: number, y: number): void => {
    const [w, h] = textSize(text);
    // The first one that has room stays.
    if (x < 1 || y < 1 || x + w >= width || y + h >= height || taken.some((b) => x < b[0] + b[2] + 3 && b[0] < x + w + 3 && y < b[1] + b[3] + 3 && b[1] < y + h + 3)) return;
    write(picture, text, x, y);
    taken.push([x, y, w, h]);
  };
  const title = textSize(TOP_TITLE);
  taken.push([0, 0, title[0] + 4, title[1] + 4]);
  const [, h] = textSize("X");
  put("x", width - textSize("x")[0] - 2, height - h - 2);
  put("z", 2, height - h - 2);
  const step = grid.strong;
  for (let k = Math.ceil(-origin[0] / camera.scale / step); k * step * camera.scale + origin[0] < width; k++) {
    const text = String(k * step);
    put(text, Math.round(k * step * camera.scale + origin[0] - textSize(text)[0] / 2), height - h - 2);
  }
  for (let k = Math.ceil(-origin[1] / camera.scale / step); k * step * camera.scale + origin[1] < height; k++) put(String(k * step), 2, Math.round(k * step * camera.scale + origin[1] - h / 2));
  return taken;
}

/** All corners of what should fill the picture. What is below the ground does not count. */
function pointsOf(scene: Scene, wanted: ReadonlySet<number>): Points {
  const list = [...scene.solid, ...scene.flat].filter((d) => wanted.has(d.structure));
  return (visit) => {
    for (const { mesh: { positions: p } } of list) {
      for (let i = 0; i < p.length; i += 3) visit(p[i], scene.level === null ? p[i + 1] : Math.max(scene.level, p[i + 1]), p[i + 2]);
    }
  };
}

/** Structures that are more than a surface on the ground. Their surroundings may be cut off at the edge. */
function upright(scene: Scene): Set<number> {
  const low = new Set(scene.flat.filter((d) => d.kind === "soft").map((d) => d.structure));
  return new Set(scene.solid.filter((d) => d.structure >= 0 && !low.has(d.structure)).map((d) => d.structure));
}

function checkSize(name: "width" | "height", value: number | undefined): number {
  if (value === undefined) return PREVIEW_SIZE[name];
  if (!Number.isInteger(value) || value < PREVIEW_SIZE.min || value > PREVIEW_SIZE.max) throw bad(name, `must be a whole number from ${PREVIEW_SIZE.min} to ${PREVIEW_SIZE.max}, got ${value}`);
  return value;
}

/** Draws structures that were already generated. Throws ScallionError if that is not possible. */
export function renderPreview(structures: readonly PreviewStructure[], options: PreviewOptions = {}): Preview {
  const { view, focus, ground = 0, labels = true } = options;
  const width = checkSize("width", options.width);
  const height = checkSize("height", options.height);
  if (width * height > PREVIEW_SIZE.maxPixels) throw bad("width", `${width} x ${height} are too many pixels, at most ${PREVIEW_SIZE.maxPixels} are allowed`);
  if (view !== undefined && !PREVIEW_VIEWS.includes(view)) throw bad("view", `must be one of ${PREVIEW_VIEWS.join(", ")}, got "${view}"`);
  if (typeof ground === "number" && !Number.isFinite(ground)) throw bad("ground", "must be a finite number");
  const numbers = structures.map((s, i) => s.number ?? i + 1);
  const at = focus === undefined ? null : numbers.indexOf(focus);
  if (at === -1) throw bad("focus", `there is no structure number ${focus}${numbers.length ? `, the numbers are ${numbers.length > 12 ? `${numbers[0]} to ${numbers[numbers.length - 1]}` : numbers.join(", ")}` : ""}`);
  const bounds = boundsOf(at === null ? structures : [structures[at]]);
  if (!bounds) throw bad("structures", at === null ? "nothing was placed, so there is nothing to draw" : `structure ${focus} has no parts, so there is nothing to draw`);

  const notes: string[] = [];
  const scene = buildScene(structures, { models: options.models, look: options.look, ground, focus: at }, notes);
  const everything = new Set(at === null ? structures.keys() : [at]);
  const tall = at === null ? upright(scene) : everything;
  const points = pointsOf(scene, everything);
  const near = tall.size ? pointsOf(scene, tall) : points;

  const terrain = terrainOf(ground);
  const shown: PreviewView[] = view ? [view] : ["corner", "top", "front", "back"];
  const [w, h] = view ? [width, height] : [Math.floor((width - GAP) / 2), Math.floor((height - GAP) / 2)];
  const cameraOf = (v: PreviewView): Camera => {
    if (v === "top") return parallel(points, { right: [1, 0, 0], up: [0, 0, -1], back: [0, 1, 0] }, w, h, { left: 34, right: 14, top: 26, bottom: 24 });
    const edge = Math.round(Math.min(w, h) * 0.04);
    const camera = perspective(near, VIEWS[v].yaw, VIEWS[v].pitch, w, h, { left: edge, right: edge, top: edge + 18, bottom: edge });
    // Not inside a hill.
    const { eye } = camera;
    const lowest = terrain.height(eye[0], eye[2]) + 0.4;
    return eye[1] < lowest ? { ...camera, eye: [eye[0], lowest, eye[2]] } : camera;
  };
  // Haze belongs to the distances of the editor. Large places are seen from further away.
  const middle = bounds.min.map((v, k) => (v + bounds.max[k]) / 2) as Vec3;
  const fogOf = ({ eye }: Camera): number => Math.max(1, Math.hypot(eye[0] - middle[0], eye[1] - middle[1], eye[2] - middle[2]) / 45);

  const cameras = shown.map(cameraOf);
  const grids = shown.map((v, i) => (labels && v === "top" ? gridOf(cameras[i].scale) : undefined));
  // Shadows from around it reach what the picture is about.
  const around = at === null ? 0 : 12;
  const lit: Bounds = { min: [bounds.min[0] - around, bounds.min[1], bounds.min[2] - around], max: [bounds.max[0] + around, bounds.max[1] + around, bounds.max[2] + around] };
  const draw = (samples: number): Picture[] => {
    const budget: Budget = { left: WORK };
    const shadows = new Shadows(scene, lit, budget);
    hidden = [];
    return cameras.map((camera, i) => {
      const paint = (what: Scene): Picture => renderView(what, shadows, camera, enlarged(camera, samples), budget, { fog: fogOf(camera), grid: grids[i] });
      const picture = paint(scene);
      if (at === null || (pixelsOf(picture).get(at) ?? 0) > w * h * 0.1) return picture;
      // Something may stand in front of it. Then the picture is of use only without the others.
      const keep = (d: Drawable): boolean => d.structure === at || d.structure < 0 || d.kind === "soft";
      const alone = paint({ ...scene, solid: scene.solid.filter(keep), flat: scene.flat.filter(keep) });
      if ((pixelsOf(picture).get(at) ?? 0) * 3 > (pixelsOf(alone).get(at) ?? 0)) return picture;
      hidden.push(shown[i]);
      return alone;
    });
  };
  /** Views in which the others would hide the structure to look at. */
  let hidden: PreviewView[] = [];
  const samples = w * h > FINE ? 1 : 2;
  let pictures: Picture[] = [];
  for (let n = samples; !pictures.length; n--) {
    try {
      pictures = draw(n);
      if (n < samples) notes.push("the structures are so large and dense that the edges are drawn less smoothly");
    } catch (e) {
      if (!(e instanceof TooMuch)) throw e;
      if (n === 1) throw new ScallionError("no picture", [{ path: "structures", message: `too many large parts lie in front of each other${structures.length > 1 ? "; draw fewer structures at once" : ""}`, code: "too-large" }]);
    }
  }

  if (hidden.length) notes.push(`structure ${focus} stands behind or inside others, so they are left out of: ${hidden.join(", ")}`);

  const most = new Map<number, number>();
  for (const picture of pictures) for (const [id, n] of pixelsOf(picture)) most.set(id, Math.max(n, most.get(id) ?? 0));
  const data = new Uint8Array(width * height * 4).fill(255);
  const views = pictures.map((picture, i): Preview["views"][number] => {
    const title = shown[i] === "top" ? TOP_TITLE : VIEWS[shown[i] as keyof typeof VIEWS].title;
    const [tw, th] = textSize(title);
    const grid = grids[i];
    const taken: Box[] = grid ? ruler(picture, cameras[i], grid) : [[0, 0, tw + 4, th + 4]];
    const found = labels ? placeLabels(picture, numbers, taken, most) : [];
    if (labels) write(picture, title, 2, 2, true);
    const [x, y] = [(i % 2) * (w + GAP), (i >> 1) * (h + GAP)];
    for (let v = 0; v < h; v++) {
      for (let u = 0; u < w; u++) for (let k = 0; k < 3; k++) data[((y + v) * width + x + u) * 4 + k] = picture.color[(v * w + u) * 3 + k];
    }
    return { view: shown[i], x, y, width: w, height: h, labels: found.map((l) => ({ ...l, x: x + l.x, y: y + l.y })) };
  });
  return { png: packPng({ width, height, data }), width, height, views, notes };
}

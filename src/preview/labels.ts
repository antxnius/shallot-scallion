// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Small texts on the picture: names of the views, metres along the plan, and the number of every structure.

import type { Picture } from "./render.ts";

/** Rows of three pixels from top to bottom, each as a number from 0 to 7. */
const GLYPHS: Readonly<Record<string, string>> = {
  0: "75557", 1: "26227", 2: "71747", 3: "71717", 4: "55711", 5: "74717", 6: "74757", 7: "71122", 8: "75757", 9: "75717",
  A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553", H: "55755", I: "72227", J: "11152", K: "55655", L: "44447", M: "57755",
  N: "65555", O: "25552", P: "65644", Q: "25563", R: "65655", S: "34216", T: "72222", U: "55557", V: "55552", W: "55775", X: "55255", Y: "55222", Z: "71247",
  "-": "00700", "+": "02720", ".": "00002", ",": "00024", ":": "02020", " ": "00000",
};

type Color = readonly [number, number, number];
const INK: Color = [43, 36, 30];
const PAPER: Color = [246, 242, 228];

const SIZE = 2;
/** Size of a text with its border, in pixels. */
export const textSize = (text: string): [number, number] => [(text.length * 4 - 1) * SIZE + 6, 5 * SIZE + 6];

function dot({ width, height, color }: Picture, x: number, y: number, c: Color): void {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const i = (y * width + x) * 3;
  for (let k = 0; k < 3; k++) color[i + k] = c[k];
}

/** Text in a box; x and y are its top left corner. */
export function write(picture: Picture, text: string, x: number, y: number, dark = false): void {
  const [w, h] = textSize(text);
  const [ink, paper] = dark ? [PAPER, INK] : [INK, PAPER];
  x = Math.round(x);
  y = Math.round(y);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const edge = !i || !j || i === w - 1 || j === h - 1;
      const [u, v] = [Math.floor((i - 3) / SIZE), Math.floor((j - 3) / SIZE)];
      const row = u >= 0 && v >= 0 && v < 5 && u % 4 < 3 ? Number(GLYPHS[text[u >> 2]?.toUpperCase()]?.[v] ?? 0) : 0;
      dot(picture, x + i, y + j, edge ? INK : (row >> (2 - (u % 4))) & 1 ? ink : paper);
    }
  }
}

function line(picture: Picture, x0: number, y0: number, x1: number, y1: number): void {
  const steps = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const [x, y] = [Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps)];
    dot(picture, x + 1, y, PAPER);
    dot(picture, x, y, INK);
  }
}

export type Box = [x: number, y: number, width: number, height: number];
/** Number of a structure and the pixel it points at. */
export type Label = { number: number; x: number; y: number };

const CELL = 4;
/** With more numbers than this nothing could be seen any more. */
const MOST = 60;

/** How many pixels show each structure. */
export function pixelsOf({ owner }: Picture): Map<number, number> {
  const counts = new Map<number, number>();
  for (const id of owner) if (id >= 0) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

/**
 * Puts the number of every visible structure on a part of it that is in sight, or next to it with a
 * line if it is too small for that. `numbers` belongs to the structures in their order; `taken` are
 * places that stay free. With `most`, the pixels of each structure in the view that shows most of it,
 * numbers for mere slivers are left to that view.
 */
export function placeLabels(picture: Picture, numbers: readonly number[], taken: Box[], most: ReadonlyMap<number, number> = new Map()): Label[] {
  const { width, height, owner } = picture;
  const columns = Math.floor(width / CELL);
  const lines = Math.floor(height / CELL);
  const cells = new Int16Array(columns * lines);
  const places = new Map<number, number[]>();
  for (let y = 0; y < lines; y++) {
    for (let x = 0; x < columns; x++) {
      const id = owner[(y * CELL + CELL / 2) * width + x * CELL + CELL / 2];
      cells[y * columns + x] = id;
      if (id < 0) continue;
      const list = places.get(id);
      if (list) list.push(y * columns + x);
      else places.set(id, [y * columns + x]);
    }
  }
  for (const [id, list] of places) if (list.length < 40 && list.length * CELL * CELL < (most.get(id) ?? 0) / 4) places.delete(id);
  const out: Label[] = [];
  const boxes: [string, number, number][] = [];
  // The large ones can move aside for the small ones. If there are too many, the large ones matter more.
  const order = [...places].sort((a, b) => b[1].length - a[1].length).slice(0, MOST).reverse();
  const blocked = [...taken];
  const free = (x: number, y: number, w: number, h: number): boolean => x >= 1 && y >= 1 && x + w < width && y + h < height && !blocked.some((b) => x < b[0] + b[2] + 1 && b[0] < x + w + 1 && y < b[1] + b[3] + 1 && b[1] < y + h + 1);
  /** Cells in a box that belong to this structure, to another one, and to something small. */
  const count = (id: number, x: number, y: number, w: number, h: number): [number, number, number] => {
    let [own, other, small] = [0, 0, 0];
    for (let v = Math.floor(y / CELL); v <= (y + h - 1) / CELL && v < lines; v++) {
      for (let u = Math.floor(x / CELL); u <= (x + w - 1) / CELL && u < columns; u++) {
        const at = cells[v * columns + u];
        if (at === id) own++;
        else if (at >= 0) {
          other++;
          if ((places.get(at)?.length ?? 60) < 60) small++;
        }
      }
    }
    return [own, other, small];
  };
  for (const [id, list] of order) {
    const [w, h] = textSize(String(numbers[id]));
    const area = Math.ceil(w / CELL) * Math.ceil(h / CELL);
    let [mx, my] = [0, 0];
    for (const at of list) {
      mx += (at % columns) * CELL + CELL / 2;
      my += Math.floor(at / columns) * CELL + CELL / 2;
    }
    mx /= list.length;
    my /= list.length;
    let best: [number, number] | null = null;
    let cost = Infinity;
    const step = Math.max(1, Math.floor(list.length / 400));
    // Something this small would be hidden by its own number.
    const fits = list.length >= area * 5;
    if (fits) {
      for (let k = 0; k < list.length; k += step) {
        const [cx, cy] = [(list[k] % columns) * CELL + CELL / 2, Math.floor(list[k] / columns) * CELL + CELL / 2];
        const [x, y] = [Math.round(cx - w / 2), Math.round(cy - h / 2)];
        if (!free(x, y, w, h)) continue;
        const [own, other, small] = count(id, x, y, w, h);
        const c = Math.hypot(cx - mx, cy - my) + (other + Math.max(0, area - own)) * 12 + small * 40;
        if (c < cost) [cost, best] = [c, [x, y]];
      }
    }
    // The cell nearest to the middle is certain to be seen.
    let point = list[0];
    let far = Infinity;
    for (const at of list) {
      const d = Math.hypot((at % columns) * CELL + CELL / 2 - mx, Math.floor(at / columns) * CELL + CELL / 2 - my);
      if (d < far) [far, point] = [d, at];
    }
    const [px, py] = [(point % columns) * CELL + CELL / 2, Math.floor(point / columns) * CELL + CELL / 2];
    let leader = false;
    if (!best) {
      for (let ring = 14; ring <= 70; ring += 8) {
        for (let k = 0; k < 16; k++) {
          const angle = (k * Math.PI) / 8;
          const [x, y] = [Math.round(px + Math.cos(angle) * (ring + w / 2) - w / 2), Math.round(py - Math.sin(angle) * (ring + h / 2) - h / 2)];
          if (!free(x, y, w, h)) continue;
          const [own, other, small] = count(id, x, y, w, h);
          const c = ring + own * 30 + other * 3 + small * 40 + Math.abs(k - 4);
          if (c < cost) [cost, best] = [c, [x, y]];
        }
      }
      leader = best !== null;
    }
    if (!best) continue;
    const [x, y] = best;
    const label: Label = { number: numbers[id], x: leader ? px : x + w / 2, y: leader ? py : y + h / 2 };
    blocked.push([x, y, w, h]);
    out.push(label);
    if (leader) line(picture, Math.max(x, Math.min(x + w - 1, px)), Math.max(y, Math.min(y + h - 1, py)), px, py);
    boxes.push([String(numbers[id]), x, y]);
  }
  // No line may cross a number.
  for (const [text, x, y] of boxes) write(picture, text, x, y);
  return out.sort((a, b) => a.number - b.number);
}

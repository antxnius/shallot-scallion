// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// State of the editor with undo and redo. Views subscribe and compare what they need.

import type { PartLook } from "../../src/parts/index.ts";
import { emptyProject, fromFile, MAX_FILE, refuse, toFile } from "./project.ts";
import type { Item, Loaded, Project, Refusal } from "./project.ts";

export type Snap = { grid: boolean; gridSize: number; angle: boolean; ends: boolean };
/** `look`: the models made in Blender, or plain meshes. */
export type Settings = { snap: Snap; look: PartLook; coarse: boolean; shadows: boolean; welcomed: boolean };

/** Which detail of the selected structure is being edited. */
export type Focus = { kind: "point"; index: number } | { kind: "opening"; index: number } | { kind: "hole"; index: number } | null;

const HISTORY = 200;
const PROJECT_KEY = "scallion.project";
const PREVIOUS_KEY = "scallion.previous";
const UNREAD_KEY = "scallion.unread";
const BUILDING_KEY = "scallion.building";
const DRAWING_KEY = "scallion.drawing";
const UNDRAWN_KEY = "scallion.undrawn";
const MAX_UNDRAWN = 50;
const MAX_PREVIOUS = 5;
const SETTINGS_KEY = "scallion.settings";

export const DEFAULT_SETTINGS: Settings = { snap: { grid: true, gridSize: 0.5, angle: true, ends: true }, look: "game", coarse: false, shadows: true, welcomed: false };

function readSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>;
    const snap = { ...DEFAULT_SETTINGS.snap };
    for (const key of ["grid", "angle", "ends"] as const) if (typeof raw.snap?.[key] === "boolean") snap[key] = raw.snap[key];
    if ([0.25, 0.5, 1].includes(raw.snap?.gridSize ?? 0)) snap.gridSize = raw.snap!.gridSize;
    return { snap, look: raw.look === "plain" ? "plain" : "game", coarse: raw.coarse === true, shadows: raw.shadows !== false, welcomed: raw.welcomed === true };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** An earlier project that something else took the place of. */
export type Previous = { time: number; project: unknown };

function readPrevious(): Previous[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(PREVIOUS_KEY) ?? "[]");
    return (Array.isArray(list) ? list : []).filter((p: Partial<Previous> | null): p is Previous => typeof p?.time === "number" && typeof p.project === "object" && p.project !== null).slice(0, MAX_PREVIOUS);
  } catch {
    return [];
  }
}

export class Store {
  project: Project = emptyProject();
  settings: Settings = readSettings();
  selected: string | null = null;
  focus: Focus = null;
  /** False if the browser refuses to store the project. */
  saved = true;
  /** Another tab has saved a different project. Nothing is saved here until resolve() is called. */
  conflict = false;
  /** A change was not made because the project could not be opened again with it. */
  onRefused: (why: Refusal) => void = () => {};

  /** False for a project from a link, a file or the examples that was not changed since. */
  private own = true;
  /** There are changes that are not stored yet. */
  private changed = false;
  /** The stored text as this tab last read or wrote it. */
  private seen: string | null = null;
  private past: Project[] = [];
  private future: Project[] = [];
  private lastKey = "";
  private lastTime = 0;
  private readonly listeners = new Set<() => void>();
  private pending = 0;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  subscribe(listener: () => void): void {
    this.listeners.add(listener);
  }

  /** Tell all views once before the next frame, however many changes there were. */
  notify(): void {
    if (this.pending) return;
    this.pending = 1;
    queueMicrotask(() => {
      this.pending = 0;
      for (const l of this.listeners) l();
    });
  }

  /**
   * Change the project. Changes in quick succession with the same key become one undo step, with `held`
   * (something is being dragged) however long a break is. Returns false if the change was refused.
   */
  update(change: (p: Project) => Project, key = "", held = false): boolean {
    const next = change(this.project);
    if (next === this.project) return true;
    const why = refuse(this.project, next);
    if (why) {
      this.onRefused(why);
      return false;
    }
    this.own = true;
    this.advance(next, key, held);
    return true;
  }

  /**
   * Put another project in place of the current one, as an undo step. If the current one is the
   * user's own work, a copy is kept; returns false if there is no room for it.
   */
  replace(project: Project, own = false): boolean {
    const kept = this.keepPrevious();
    this.seal();
    this.own = own;
    this.advance(project, "");
    return kept;
  }

  private advance(next: Project, key: string, held = false): void {
    const now = performance.now();
    const merge = key !== "" && key === this.lastKey && (held || now - this.lastTime < 1500) && this.past.length > 0;
    if (!merge) {
      this.past.push(this.project);
      if (this.past.length > HISTORY) this.past.shift();
    }
    this.future = [];
    this.lastKey = key;
    this.lastTime = now;
    this.project = next;
    this.clean();
    this.save();
    this.notify();
  }

  /** The next change starts a new undo step, even with the same key. */
  seal(): void {
    this.lastKey = "";
  }

  /** Go back to how it was before something was dragged, as if that had never happened. */
  drop(before: Project, focus: Focus): void {
    const at = this.past.lastIndexOf(before);
    if (this.project === before || at < 0) return;
    this.past.length = at;
    this.project = before;
    this.focus = focus;
    this.seal();
    this.clean();
    this.save();
    this.notify();
  }

  /** Whether the project holds work of the user. */
  get owned(): boolean {
    return this.own;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(): void {
    this.step(this.past, this.future);
  }

  redo(): void {
    this.step(this.future, this.past);
  }

  private step(from: Project[], to: Project[]): void {
    const next = from.pop();
    if (!next) return;
    to.push(this.project);
    this.project = next;
    this.own = true;
    this.seal();
    this.clean();
    this.save();
    this.notify();
  }

  private clean(): void {
    if (this.selected && !this.item) this.selected = null;
    if (!this.selected) this.focus = null;
    const shape = this.item?.shape;
    if (!shape || !this.focus) return;
    const f = this.focus;
    const size = f.kind === "point" ? ("points" in shape ? shape.points.length : 0) : f.kind === "opening" ? ("openings" in shape ? (shape.openings?.length ?? 0) : 0) : shape.type === "area" ? (shape.holes?.length ?? 0) : 0;
    if (f.index >= size) this.focus = null;
  }

  get item(): Item | null {
    return this.project.items.find((i) => i.id === this.selected) ?? null;
  }

  select(id: string | null, focus: Focus = null): void {
    if (this.selected === id && JSON.stringify(this.focus) === JSON.stringify(focus)) return;
    this.selected = id;
    this.focus = focus;
    this.seal();
    this.notify();
  }

  changeItem(id: string, change: (i: Item) => Item, key = ""): boolean {
    return this.update((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? change(i) : i)) }), key && `${id}:${key}`);
  }

  set(settings: Partial<Settings>): void {
    this.settings = { ...this.settings, ...settings };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // The settings are only lost, nothing the user built.
    }
    this.notify();
  }

  // -------------------------------------------------------------------------------------------
  // Automatic saving

  private save(): void {
    this.changed = true;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 400);
  }

  private text(): string {
    return JSON.stringify({ ...(toFile(this.project) as object), ...(this.own ? {} : { untouched: true }) });
  }

  /** Store the project if it has changed, but never over the newer work of another tab. */
  saveNow(): void {
    clearTimeout(this.saveTimer);
    if (!this.changed || this.conflict) return;
    const before = this.saved;
    try {
      const text = this.text();
      // More could be stored, but not read again.
      if (text.length > MAX_FILE) throw new Error("too large");
      const stored = localStorage.getItem(PROJECT_KEY);
      if (stored !== null && stored !== this.seen && stored !== text) {
        this.conflict = true;
        this.notify();
        return;
      }
      localStorage.setItem(PROJECT_KEY, text);
      this.seen = text;
      this.changed = false;
      this.saved = true;
    } catch {
      this.saved = false;
    }
    if (before !== this.saved) this.notify();
  }

  /** The page is about to go away. */
  leave(): void {
    this.saveNow();
    // The other tab has the word, but what was changed here is not lost either.
    if (this.conflict && this.changed) this.keepPrevious();
    this.building(false);
  }

  /** The browser reports that another tab has stored something. */
  otherTab(key: string | null, text: string | null): void {
    if (key !== PROJECT_KEY || text === null || text === this.seen || this.conflict) return;
    this.conflict = true;
    this.notify();
  }

  /** End a conflict between two tabs. The version that is not chosen is kept as an earlier project. */
  resolve(use: "mine" | "other"): Loaded | null {
    const raw = this.stored(PROJECT_KEY);
    let other: Loaded | null = null;
    try {
      other = raw === null ? null : this.parse(raw);
    } catch {
      this.keepUnread(raw!);
    }
    if (use === "other" && !other) return null;
    this.conflict = false;
    this.seen = raw;
    if (use === "mine") {
      if (raw !== null && (other?.project.items.length || other?.project.kits.length)) this.remember(JSON.parse(raw));
      this.changed = true;
      this.saveNow();
    } else {
      this.keepPrevious();
      this.past = [];
      this.future = [];
      this.seal();
      this.start(other!.project, this.isOwn(raw!));
    }
    this.notify();
    return other;
  }

  /** Keep a copy of the user's own work before something else takes its place. */
  private keepPrevious(): boolean {
    return (!this.project.items.length && !this.project.kits.length) || !this.own || this.remember(toFile(this.project));
  }

  private remember(project: unknown): boolean {
    const text = JSON.stringify(project);
    const list = [{ time: Date.now(), project }, ...readPrevious().filter((p) => JSON.stringify(p.project) !== text)].slice(0, MAX_PREVIOUS);
    // If there is no room for all, the oldest go first.
    for (; list.length; list.pop()) {
      try {
        localStorage.setItem(PREVIOUS_KEY, JSON.stringify(list));
        return true;
      } catch {
        // Try with one less.
      }
    }
    return false;
  }

  /** Earlier projects, the latest first. */
  previous(): { time: number; name: string; count: number; open: () => Loaded }[] {
    return readPrevious().map(({ time, project }) => {
      const { name, structures } = project as { name?: unknown; structures?: unknown };
      return { time, name: typeof name === "string" ? name.slice(0, 80) : "", count: Array.isArray(structures) ? structures.length : 0, open: () => fromFile(project) };
    });
  }

  private stored(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private parse(raw: string): Loaded {
    if (raw.length > MAX_FILE) throw new Error("too large");
    return fromFile(JSON.parse(raw));
  }

  private isOwn(raw: string): boolean {
    return (JSON.parse(raw) as { untouched?: unknown }).untouched !== true;
  }

  /**
   * Take over the stored project at start. If not all of it can be read, the text is put aside
   * before anything is stored over it: `kept` tells whether that worked.
   */
  open(): { loaded: Loaded | null; raw: string; damaged: boolean; kept: boolean } {
    const raw = this.stored(PROJECT_KEY);
    this.seen = raw;
    if (raw === null) return { loaded: null, raw: "", damaged: false, kept: true };
    let loaded: Loaded | null = null;
    try {
      loaded = this.parse(raw);
      this.start(loaded.project, this.isOwn(raw));
    } catch {
      loaded = null;
    }
    const damaged = !loaded || loaded.skipped > 0;
    const kept = !damaged || this.keepUnread(raw);
    // Store what could be read, so that the same message does not come at every start.
    if (kept && (damaged || loaded!.changedKits.length)) this.save();
    return { loaded, raw, damaged, kept };
  }

  private keepUnread(raw: string): boolean {
    try {
      localStorage.setItem(UNREAD_KEY, raw);
      return true;
    } catch {
      return false;
    }
  }

  /** Stored text that could not be read completely, if there was any. */
  unread(): string | null {
    return this.stored(UNREAD_KEY);
  }

  /**
   * Remember that a project is being built. If the page is killed meanwhile, the mark stays, and the
   * next start does not run into the same project at once.
   */
  building(on: boolean): void {
    try {
      if (on) localStorage.setItem(BUILDING_KEY, "1");
      else localStorage.removeItem(BUILDING_KEY);
    } catch {
      // Without storage there is nothing to start with either.
    }
  }

  wasBuilding(): boolean {
    return this.stored(BUILDING_KEY) !== null;
  }

  /**
   * Remember which kit a small picture is being drawn of. If the page is killed meanwhile, that kit
   * gets no picture any more, until it is changed.
   */
  drawing(hash: string | null): void {
    try {
      if (hash !== null) localStorage.setItem(DRAWING_KEY, hash);
      else localStorage.removeItem(DRAWING_KEY);
    } catch {
      // Without storage the same kits do not come back at the next start either.
    }
  }

  private undrawn: string[] | null = null;

  /** Whether the page has survived drawing this kit so far. */
  mayDraw(hash: string): boolean {
    if (!this.undrawn) {
      this.undrawn = (this.stored(UNDRAWN_KEY) ?? "").split(" ").filter(Boolean);
      const last = this.stored(DRAWING_KEY);
      if (last !== null) {
        this.undrawn = [...new Set([last, ...this.undrawn])].slice(0, MAX_UNDRAWN);
        try {
          localStorage.setItem(UNDRAWN_KEY, this.undrawn.join(" "));
        } catch {
          // It still holds for this time.
        }
        this.drawing(null);
      }
    }
    return !this.undrawn.includes(hash);
  }

  /** Take over a stored project, without an undo step. */
  private start(project: Project, own: boolean): void {
    this.project = project;
    this.own = own;
    this.changed = false;
    this.clean();
    this.notify();
  }
}

export const store = new Store();

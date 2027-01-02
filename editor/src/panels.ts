// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The panels beside the view: gallery of kits, settings of the selection, layers and materials.

import { addCost, cost, defaultParams, emptyCost } from "../../src/index.ts";
import type { Cost, FaceOpening, Kit, LineOpening, LineShape, Param, Params, ParamValue, Shape, ShapeType, Vec3 } from "../../src/index.ts";
import { isMaterial, materials as palette } from "../../src/parts/index.ts";
import { usesHeights } from "../../src/project/index.ts";
import { hasMesh, meshName, style } from "./look.ts";
import { button, h, icon, iconButton, mark } from "./dom.ts";
import type { IconName } from "./dom.ts";
import { language, loc, number, t } from "./i18n.ts";
import type { Key } from "./i18n.ts";
import { allKits, findKit, isBuiltin, newId, newSeed, ready } from "./project.ts";
import type { Item } from "./project.ts";
import { asRoad, autoBend, bendAt, besideRoad, canBecomeRoad, endOf, idle, isRoad, swapEnds, withBend } from "./roads.ts";
import { lineLength, measureOf, mirrorPlace, mirrorShape, moveShape, reverseShape } from "./shapes.ts";
import { store } from "./store.ts";
import { thumbnail } from "./thumbs.ts";
import { setShape } from "./tools.ts";
import type { OpeningKind, Tools } from "./tools.ts";
import type { View } from "./view.ts";
import { explain } from "./warnings.ts";

const FAMILIES: { shape: ShapeType; label: Key }[] = [
  { shape: "line", label: "familyLine" },
  { shape: "face", label: "familyFace" },
  { shape: "area", label: "familyArea" },
  { shape: "spot", label: "familySpot" },
];

const RESOURCE_NAMES: Record<string, string> = {
  wood: "Holz", stone: "Stein", straw: "Stroh", clay: "Lehm", rope: "Seil", iron: "Eisen", cloth: "Stoff", reed: "Schilf", nails: "Nägel",
  dirt: "Erde", gravel: "Schotter", plaster: "Putz", seeds: "Saatgut", seed: "Saatgut", plants: "Pflanzen", plant: "Pflanzen", fiber: "Fasern", sand: "Sand", daub: "Lehmbewurf", sapling: "Setzlinge",
};

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1).replaceAll(/[-_]/g, " ");
const resourceName = (id: string): string => (language() === "de" && Object.hasOwn(RESOURCE_NAMES, id) ? RESOURCE_NAMES[id] : capital(id));

export const kitName = (kit: Kit | undefined, id = ""): string => loc(kit?.name, id);
export const itemName = (item: Item): string => item.name || kitName(findKit(store.project, item.kit), item.kit);

// ---------------------------------------------------------------------------------------------
// Actions shared by buttons and keys

export function duplicate(): void {
  const item = store.item;
  if (!item) return;
  const [dx, dz] = item.shape.type === "spot" ? [Math.max(1, Math.ceil(item.shape.size[0])), 0] : besideRoad(store.project, item);
  const copy: Item = { ...item, id: newId(), shape: moveShape(item.shape, dx, dz), seed: keepSeed ? item.seed : newSeed() };
  if (!store.update((p) => ({ ...p, items: [...p.items, copy] }))) return;
  store.selected = copy.id;
  store.focus = null;
}

/** Duplicates look the same instead of getting their own random look. */
let keepSeed = false;

export function changeShape(change: (s: Shape) => Shape, key = ""): void {
  const item = store.item;
  if (item) setShape(item.id, change(item.shape), key);
}

/** A mirrored or reversed road keeps the look of its ends at their places. */
export function turnRound(change: (s: Shape) => Shape, place?: (s: Shape) => (x: number, z: number) => [number, number]): void {
  const item = store.item;
  if (!item) return;
  const road = isRoad(findKit(store.project, item.kit));
  const params = (p: Params): Params => (road ? swapEnds(p) : p);
  if (place) setShape(item.id, change(item.shape), "", place(item.shape), params);
  else store.changeItem(item.id, (i) => ({ ...i, shape: change(i.shape), params: params(i.params) }));
}

export function newVariant(tools: Tools): void {
  const m = tools.mode;
  if (m.type === "draw") {
    m.seed = newSeed();
    tools.refresh();
    store.notify();
  } else if (store.item) store.changeItem(store.item.id, (i) => ({ ...i, seed: newSeed() }));
}

// ---------------------------------------------------------------------------------------------
// Gallery

export class Gallery {
  readonly root: HTMLElement;
  onChoose: (kit: Kit) => void = () => {};
  onWorkshop: () => void = () => {};
  private readonly search: HTMLInputElement;
  private readonly chips: HTMLElement;
  private readonly list: HTMLElement;
  private family: ShapeType | "own" | "all" = "all";
  private active = "";
  private key = "";

  constructor() {
    this.search = h("input", { type: "search", placeholder: t("search"), "aria-label": t("search"), autocomplete: "off", spellcheck: "false", oninput: () => this.render(true) });
    this.chips = h("div", { class: "chips", role: "group", "aria-label": t("kits") });
    this.list = h("div", { class: "kits scroll" });
    this.root = h(
      "section",
      { class: "gallery", "aria-label": t("kits") },
      h("div", { class: "search" }, icon("search"), this.search),
      this.chips,
      this.list,
      h("div", { class: "panel-foot" }, button(t("workshopOpen"), { class: "quiet wide", onclick: () => this.onWorkshop() }, "hammer")),
    );
  }

  focusSearch(): void {
    this.search.focus();
    this.search.select();
  }

  render(force = false, active = this.active): void {
    const own = store.project.kits;
    const key = `${language()} ${own.map((k) => ready(k).hash + k.name.en + k.name.de).join()}`;
    if (!force && key === this.key && active === this.active) return;
    if (active !== this.active && key === this.key && !force) {
      this.active = active;
      for (const el of this.list.querySelectorAll<HTMLElement>("[data-kit]")) el.setAttribute("aria-pressed", String(el.dataset.kit === active));
      return;
    }
    this.key = key;
    this.active = active;
    if (this.family === "own" && !own.length) this.family = "all";
    const chip = (family: typeof this.family, label: string): HTMLElement =>
      h("button", { type: "button", class: "chip", "aria-pressed": String(this.family === family), text: label, onclick: () => { this.family = family; this.render(true); this.list.scrollTop = 0; } });
    this.chips.replaceChildren(chip("all", t("familyAll")), ...(own.length ? [chip("own", t("familyOwn"))] : []), ...FAMILIES.map((f) => chip(f.shape, t(f.label))));

    const words = this.search.value.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const fits = (kit: Kit): boolean => {
      const text = [kit.name.en, kit.name.de, kit.description?.en, kit.description?.de, kit.id, ...(kit.tags ?? [])].join(" ").toLocaleLowerCase();
      return words.every((w) => text.includes(w));
    };
    const card = (kit: Kit): HTMLElement =>
      h("button", { type: "button", class: "kit", "data-kit": kit.id, "aria-pressed": String(kit.id === active), title: loc(kit.description), onclick: () => this.onChoose(kit) }, h("span", { class: "picture" }, thumbnail(kit)), h("span", { class: "kit-name", text: kitName(kit) }));
    const groups: [string, Kit[]][] = [];
    const kits = allKits(store.project).filter(fits);
    const mine = kits.filter((k) => !isBuiltin(k.id));
    if (mine.length && (this.family === "own" || this.family === "all")) groups.push([t("familyOwn"), mine]);
    for (const f of FAMILIES) {
      if (this.family !== "all" && this.family !== f.shape) continue;
      const found = kits.filter((k) => k.shape === f.shape && (this.family !== "all" || isBuiltin(k.id)));
      if (found.length) groups.push([t(f.label), found]);
    }
    this.list.replaceChildren(
      ...(groups.length
        ? groups.map(([label, found]) => h("section", {}, h("h3", { text: label }), h("div", { class: "kit-grid" }, ...found.map(card))))
        : [
            h("div", { class: "empty" }, h("p", { text: t("noHits", { q: this.search.value.trim() }) }), button(t("clearSearch"), { onclick: () => { this.search.value = ""; this.family = "all"; this.render(true); this.search.focus(); } })),
          ]),
    );
  }
}

// ---------------------------------------------------------------------------------------------
// Controls

type Range = { label: string; unit?: string; min: number; max: number; step: number; get: () => number; set: (v: number) => void; hint?: string };

/** A choice is an undo step of its own, however quickly the next one follows. */
function decide(change: () => void): void {
  store.seal();
  change();
  store.seal();
}

class Form {
  readonly syncs: (() => void)[] = [];

  /** Slider and number field for the same value. */
  range(o: Range): HTMLElement {
    const id = `f${Math.random().toString(36).slice(2)}`;
    const digits = Math.max(0, Math.ceil(-Math.log10(o.step) - 1e-9));
    const slider = h("input", { type: "range", min: o.min, max: o.max, step: o.step, id, "aria-describedby": o.hint ? `${id}h` : undefined });
    const field = h("input", { type: "number", min: o.min, max: o.max, step: o.step, inputmode: "decimal", "aria-label": o.unit ? `${o.label} (${o.unit})` : o.label });
    const fill = (v: number): void => slider.style.setProperty("--at", `${((Math.max(o.min, Math.min(o.max, v)) - o.min) / (o.max - o.min || 1)) * 100}%`);
    const take = (): void => {
      field.value = slider.value;
      fill(Number(slider.value));
      o.set(Number(slider.value));
    };
    // A finger on a slider often only wants to scroll. Nothing changes until it moves sideways or is lifted.
    let finger: { x: number; y: number } | null = null;
    slider.addEventListener("pointerdown", (e) => void (finger = e.pointerType === "touch" ? { x: e.clientX, y: e.clientY } : null));
    slider.addEventListener("pointermove", (e) => {
      if (!finger || Math.abs(e.clientX - finger.x) < 8 || Math.abs(e.clientX - finger.x) < Math.abs(e.clientY - finger.y)) return;
      finger = null;
      take();
    });
    slider.addEventListener("pointerup", (e) => {
      if (!finger) return;
      const tapped = Math.hypot(e.clientX - finger.x, e.clientY - finger.y) < 10;
      finger = null;
      if (tapped) take();
      else sync();
    });
    slider.addEventListener("pointercancel", () => {
      if (!finger) return;
      finger = null;
      sync();
    });
    slider.addEventListener("input", () => {
      if (!finger) take();
    });
    slider.addEventListener("change", () => {
      if (!finger) store.seal();
    });
    // Marked while it holds something that is typed but not taken yet.
    let shown = "";
    field.addEventListener("input", () => field.toggleAttribute("data-typed", field.value !== shown));
    field.addEventListener("change", () => {
      field.removeAttribute("data-typed");
      const v = Number(field.value);
      if (field.value !== "" && Number.isFinite(v)) o.set(Math.max(o.min, Math.min(o.max, v)));
      store.seal();
      sync(true);
    });
    const sync = (all = false): void => {
      const v = o.get();
      if (Number(slider.value) !== v) slider.value = String(v);
      if (all || !field.hasAttribute("data-typed")) field.value = shown = String(Number(v.toFixed(Math.max(digits, 0))));
      fill(v);
    };
    sync(true);
    this.syncs.push(sync);
    return h("div", { class: "field" }, h("label", { for: id, text: o.label }), h("span", { class: "value" }, field, o.unit && h("span", { class: "unit", text: o.unit })), slider, o.hint && h("p", { class: "hint", id: `${id}h`, text: o.hint }));
  }

  toggle(label: string, get: () => boolean, set: (v: boolean) => void, hint?: string): HTMLElement {
    const box = h("input", { type: "checkbox", role: "switch", onchange: () => decide(() => set(box.checked)) });
    const sync = (): void => void (box.checked = get());
    sync();
    this.syncs.push(sync);
    return h("label", { class: "toggle" }, h("span", {}, h("span", { text: label }), hint && h("span", { class: "hint", text: hint })), box);
  }

  /** A few options as buttons, many as a list. */
  choice(label: string, options: { value: string; label: string }[], get: () => string, set: (v: string) => void): HTMLElement {
    // Buttons only if all of them fit into one line of the panel.
    if (options.length > 4 || options.reduce((sum, o) => sum + o.label.length + 3, 0) > 36) {
      const select = h("select", { "aria-label": label, onchange: () => decide(() => set(select.value)) }, ...options.map((o) => h("option", { value: o.value, text: o.label })));
      const sync = (): void => void (select.value = get());
      sync();
      this.syncs.push(sync);
      return h("label", { class: "field select" }, h("span", { text: label }), select);
    }
    const buttons = options.map((o) => h("button", { type: "button", role: "radio", text: o.label, onclick: () => { if (get() !== o.value) decide(() => set(o.value)); } }));
    const sync = (): void => {
      const now = get();
      buttons.forEach((b, i) => {
        const on = options[i].value === now;
        b.setAttribute("aria-checked", String(on));
        b.tabIndex = on ? 0 : -1;
      });
      if (!options.some((o) => o.value === now)) buttons[0].tabIndex = 0;
    };
    const group = h("div", { class: "segments", role: "radiogroup", "aria-label": label }, ...buttons);
    group.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      e.stopPropagation();
      const at = (buttons.indexOf(document.activeElement as HTMLButtonElement) + step + buttons.length) % buttons.length;
      buttons[at].focus();
      buttons[at].click();
    });
    sync();
    this.syncs.push(sync);
    return h("div", { class: "field" }, h("span", { class: "label", text: label }), group);
  }

  /** `hide` tells for each setting whether it does nothing for now. */
  params(kit: Kit, get: () => Params, set: (name: string, v: ParamValue) => void, hide: (name: string) => boolean = () => false): HTMLElement[] {
    const control = ([name, p]: [string, Param]): HTMLElement => {
      const label = loc(p.label, capital(name));
      if (p.type === "boolean") return this.toggle(label, () => get()[name] === true, (v) => set(name, v));
      if (p.type === "choice") return this.choice(label, p.options.map((o) => ({ value: o.value, label: loc(o.label, capital(o.value)) })), () => String(get()[name]), (v) => set(name, v));
      return this.range({ label, unit: p.unit, min: p.min, max: p.max, step: p.step ?? (p.type === "integer" ? 1 : 0.01), get: () => Number(get()[name]), set: (v) => set(name, v) });
    };
    return Object.entries(kit.params ?? {}).map((entry) => {
      const el = control(entry);
      const sync = (): void => void (el.hidden = hide(entry[0]));
      sync();
      this.syncs.push(sync);
      return el;
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Settings of the selection

export class Inspector {
  readonly root = h("div", { class: "scroll", id: "tab-adjust", role: "tabpanel" });
  onEditKit: (kit: Kit) => void = () => {};
  private readonly view: View;
  private readonly tools: Tools;
  private form = new Form();
  private key = "";
  private notes = h("div");

  constructor(view: View, tools: Tools) {
    this.view = view;
    this.tools = tools;
  }

  render(): void {
    const m = this.tools.mode;
    const item = store.item;
    const kit = m.type === "draw" ? m.kit : item ? findKit(store.project, item.kit) : undefined;
    const shape = m.type === "draw" ? undefined : item?.shape;
    const openings = shape && "openings" in shape ? (shape.openings?.length ?? 0) : 0;
    const key = JSON.stringify([language(), style.state, m.type === "draw", m.type === "opening" && m.kind, m.type === "hole", kit && ready(kit).hash, kit?.name, item?.id, store.focus, openings, shape?.type === "line" && isRoad(kit) && store.focus?.kind === "point" && [Math.floor((bendAt(shape, store.focus.index)?.most ?? -1) * 2), shape.closed], shape?.type === "area" && shape.holes?.length, shape && "points" in shape && shape.points.length]);
    if (key !== this.key) {
      this.key = key;
      const label = (document.activeElement as HTMLElement | null)?.closest("#tab-adjust") ? document.activeElement?.getAttribute("aria-label") : null;
      const top = this.root.scrollTop;
      this.form = new Form();
      this.notes = h("div", { "aria-live": "polite" });
      this.root.replaceChildren(...(m.type === "draw" ? this.beforeDrawing(m.kit) : item && kit ? this.settings(item, kit) : this.nothing()));
      this.root.scrollTop = top;
      if (label) [...this.root.querySelectorAll<HTMLElement>("[aria-label]")].find((e) => e.getAttribute("aria-label") === label)?.focus();
    } else for (const s of this.form.syncs) s();
    this.warnings();
  }

  private nothing(): HTMLElement[] {
    return [h("div", { class: "empty" }, h("h2", { text: t("nothingSelected") }), h("p", { text: t("nothingSelectedText") }))];
  }

  private beforeDrawing(kit: Kit): HTMLElement[] {
    const now = (): Params => (this.tools.mode.type === "draw" ? this.tools.mode.params : {});
    const set = (name: string, v: ParamValue): void => {
      const m = this.tools.mode;
      if (m.type !== "draw") return;
      m.params = { ...m.params, [name]: v };
      this.tools.refresh();
      store.notify();
    };
    const controls = this.form.params(kit, now, set, (name) => idle(kit, now(), name));
    return [
      h("header", { class: "kit-head" }, h("h2", { text: kitName(kit) }), kit.description && h("p", { text: loc(kit.description) })),
      h("section", {}, h("h3", { text: t("before") }), h("p", { class: "hint", text: t("beforeText") }), ...controls, button(t("variant"), { class: "wide", onclick: () => newVariant(this.tools) }, "dice")),
      this.notes,
    ];
  }

  private settings(item: Item, kit: Kit): HTMLElement[] {
    const f = this.form;
    const { shape } = item;
    const now = (): Item => store.item ?? item;
    const road = isRoad(kit);
    const params = f.params(kit, () => ready(kit) && { ...defaultParams(ready(kit).kit), ...now().params }, (name, v) => store.changeItem(item.id, (i) => ({ ...i, params: { ...i.params, [name]: v } }), `param ${name}`), (name) => idle(kit, now().params, name) || (road && this.unused(now(), name)));
    const name = h("input", { type: "text", class: "name", maxlength: 80, "aria-label": t("name"), placeholder: kitName(kit), oninput: () => store.changeItem(item.id, (i) => ({ ...i, name: name.value.trim() || undefined }), "name") });
    const syncName = (): void => {
      if (document.activeElement !== name) name.value = now().name ?? "";
    };
    syncName();
    f.syncs.push(syncName);
    const missing = Object.values(kit.parts).filter((p) => !hasMesh(p.mesh));
    return [
      h("header", { class: "kit-head" }, name, h("p", { text: now().name ? `${kitName(kit)}. ${loc(kit.description)}` : loc(kit.description) })),
      this.notes,
      h(
        "div",
        { class: "actions" },
        button(t("duplicate"), { onclick: duplicate }, "copy"),
        button(t("mirror"), { onclick: () => turnRound(mirrorShape, mirrorPlace) }, "mirror"),
        shape.type === "area" ? null : button(t("flip"), { onclick: () => turnRound(reverseShape) }, "flip"),
        button(t("delete"), { class: "danger", onclick: () => { store.focus = null; this.tools.remove(); } }, "trash"),
      ),
      ...(road ? [h("section", {}, button(t("anotherRoad"), { class: "wide", onclick: () => this.tools.draw(kit, now().params) }, "plus"))] : []),
      ...(canBecomeRoad(kit) ? [h("section", {}, button(t("becomeRoad"), { class: "wide", onclick: () => this.becomeRoad(item.id) }), h("p", { class: "hint", text: t("becomeRoadHint") }))] : []),
      ...this.detail(item),
      ...(road && !(shape.type === "line" && shape.openings?.length) ? [] : this.openings(item)),
      h(
        "section",
        {},
        h("h3", { text: t("look") }),
        ...params,
        button(t("variant"), { class: "wide", onclick: () => newVariant(this.tools) }, "dice"),
        f.toggle(t("keepSeed"), () => keepSeed, (v) => void (keepSeed = v), t("keepSeedHint")),
        button(t("reset"), { class: "quiet wide", onclick: () => store.changeItem(item.id, (i) => ({ ...i, params: defaultParams(ready(kit).kit) })) }),
      ),
      this.size(item, kit),
      ...missing.slice(0, 3).map((p) => h("p", { class: "hint", text: t(style.state === "loading" ? "loadingMesh" : "missingMesh", { name: p.mesh }) })),
      h("div", { class: "panel-end" }, button(t("editKit"), { class: "quiet wide", onclick: () => this.onEditKit(kit) }, "hammer")),
    ];
  }

  private becomeRoad(id: string): void {
    const kit = findKit(store.project, "town-road");
    if (!kit) return;
    store.focus = null;
    store.changeItem(id, (i) => asRoad(i, kit));
  }

  /** The look of an end that is joined or missing, or that a closed road does not have. */
  private unused(item: Item, name: string): boolean {
    if (name !== "start" && name !== "end") return false;
    return (item.shape.type === "line" && item.shape.closed === true) || this.view.roadEnds(item.id)[name === "start" ? 0 : 1] !== "free";
  }

  /** How round the road is at the chosen point, or how it ends there. */
  private roadPoint(item: Item, kit: Kit, index: number): (HTMLElement | null)[] {
    const f = this.form;
    const now = (): Item => store.item ?? item;
    const end = endOf(item.shape, index);
    if (end) {
      const p = kit.params?.[end];
      const note = h("p", { class: "hint" });
      const look = p?.type === "choice" ? f.choice(loc(p.label), p.options.map((o) => ({ value: o.value, label: loc(o.label) })), () => String(now().params[end]), (v) => store.changeItem(item.id, (i) => ({ ...i, params: { ...i.params, [end]: v } }), `param ${end}`)) : null;
      const part = button(t("separate"), { class: "wide", onclick: () => this.tools.separate(item.id, end) }, "gap");
      const sync = (): void => {
        const state = this.view.roadEnds(item.id)[end === "start" ? 0 : 1];
        note.hidden = state === "free";
        note.textContent = t(state === "lost" ? "lostEnd" : "joinedEnd");
        if (look) look.hidden = state !== "free";
        part.hidden = state !== "joined";
      };
      sync();
      f.syncs.push(sync);
      return [look, note, part];
    }
    const line = (): LineShape => now().shape as LineShape;
    const wanted = (): number => line().bends?.[index] ?? 0;
    const bend = bendAt(line(), index);
    if (!bend) return [h("p", { class: "hint", text: t("noBend") })];
    const set = (v: number): void => changeShape((s) => (s.type === "line" ? withBend(s, index, v) : s), "bend");
    const slider = f.range({ label: t("radius"), unit: "m", min: 0.5, max: Math.max(2, Math.floor(bend.most * 2) / 2), step: 0.5, get: () => Math.max(0.5, Math.round((bendAt(line(), index)?.radius ?? 0) * 2) / 2), set, hint: t("radiusHint") });
    const sync = (): void => void (slider.hidden = wanted() === 0);
    sync();
    f.syncs.push(sync);
    return [f.choice(t("corner"), [{ value: "round", label: t("round") }, { value: "sharp", label: t("sharp") }], () => (wanted() > 0 ? "round" : "sharp"), (v) => set(v === "sharp" ? 0 : wanted() || autoBend(line().points, line().closed === true, index))), slider];
  }

  /** The chosen point, if any. */
  private detail(item: Item): HTMLElement[] {
    const { focus } = store;
    const { shape } = item;
    if (focus?.kind !== "point" || (shape.type !== "line" && shape.type !== "area")) return [];
    const kit = findKit(store.project, item.kit);
    const { index } = focus;
    const at = (): Vec3 => {
      const s = store.item?.shape;
      return (s && "points" in s && s.points[index]) || [0, 0, 0];
    };
    const setY = (y: number): void => changeShape((s) => ("points" in s ? { ...s, points: s.points.map((p, i): Vec3 => (i === index ? [p[0], y, p[2]] : p)) } : s), "point height");
    return [
      h(
        "section",
        { class: "chosen" },
        h("h3", { text: t("point", { n: index + 1 }) }),
        kit && usesHeights(kit) ? this.form.range({ label: t("pointHeight"), unit: "m", min: -5, max: 10, step: 0.05, get: () => at()[1], set: setY }) : null,
        ...(kit && isRoad(kit) && shape.type === "line" ? this.roadPoint(item, kit, index) : []),
        button(t("deletePoint"), { class: "wide", onclick: () => this.tools.remove() }, "trash"),
      ),
    ];
  }

  private openings(item: Item): HTMLElement[] {
    const { shape } = item;
    const m = this.tools.mode;
    const add = (label: Key, name: IconName, pressed: boolean, go: () => void): HTMLElement => button(t(label), { "aria-pressed": String(pressed), onclick: () => (pressed ? this.tools.select() : go()) }, name);
    const kind = (label: Key, k: OpeningKind): HTMLElement => add(label, k, m.type === "opening" && m.kind === k, () => this.tools.opening(k));
    if (shape.type === "area") {
      const holes = shape.holes ?? [];
      return [
        h(
          "section",
          {},
          h("h3", { text: t("openings") }),
          h("div", { class: "actions" }, add("addHole", "hole", m.type === "hole", () => this.tools.hole())),
          ...holes.map((_, index) => {
            const chosen = store.focus?.kind === "hole" && store.focus.index === index;
            return h("div", { class: `opening ${chosen ? "chosen" : ""}` }, button(`${t("hole")} ${index + 1}`, { class: "quiet", onclick: () => store.select(item.id, { kind: "hole", index }) }, "hole"), iconButton(t("remove"), "trash", { onclick: () => { store.focus = { kind: "hole", index }; this.tools.remove(); } }));
          }),
        ),
      ];
    }
    if (shape.type === "spot") return [];
    const list: (LineOpening | FaceOpening)[] = shape.openings ?? [];
    return [
      h(
        "section",
        {},
        h("h3", { text: t("openings") }),
        h("div", { class: "actions" }, ...(shape.type === "line" ? [kind("addGate", "gate"), kind("addGap", "gap")] : [kind("addDoor", "door"), kind("addWindow", "window"), kind("addGap", "gap")])),
        ...list.map((o, index) => this.opening(item, o, index)),
      ),
    ];
  }

  private opening(item: Item, o: LineOpening | FaceOpening, index: number): HTMLElement {
    const chosen = store.focus?.kind === "opening" && store.focus.index === index;
    const head = h(
      "div",
      { class: "opening" },
      button(`${t(o.kind)} ${index + 1}`, { class: "quiet", "aria-expanded": String(chosen), onclick: () => store.select(item.id, chosen ? null : { kind: "opening", index }) }, o.kind),
      iconButton(t("remove"), "trash", { onclick: () => { store.focus = { kind: "opening", index }; this.tools.remove(); } }),
    );
    if (!chosen) return head;
    const now = (): Record<string, number> => {
      const s = store.item?.shape;
      return ((s && "openings" in s && s.openings?.[index]) || {}) as unknown as Record<string, number>;
    };
    const set = (name: string, v: number): void => changeShape((s) => ("openings" in s ? ({ ...s, openings: (s.openings as object[]).map((q, i) => (i === index ? { ...q, [name]: v } : q)) } as Shape) : s), `opening ${name}`);
    const range = (label: Key, name: string, min: number, max: number): HTMLElement => this.form.range({ label: t(label), unit: "m", min, max: Math.max(min + 0.1, Math.round(max * 100) / 100), step: 0.05, get: () => now()[name] ?? 0, set: (v) => set(name, v) });
    const { shape } = item;
    const controls =
      shape.type === "face"
        ? [range("position", "x", 0, shape.length), range("width", "width", 0.3, Math.min(6, shape.length)), range("height", "height", 0.3, shape.height), ...(o.kind === "door" ? [] : [range("sill", "y", 0, shape.height)])]
        : [range("position", "at", 0, shape.type === "line" ? lineLength(shape) : 1), range("width", "width", 0.4, 6)];
    return h("div", { class: "chosen" }, head, ...controls);
  }

  private size(item: Item, kit: Kit): HTMLElement {
    const f = this.form;
    const { shape } = item;
    const now = (): Shape => store.item?.shape ?? shape;
    const info = h("p", { class: "measure" });
    const sync = (): void => {
      const s = now();
      const m = measureOf(s);
      info.textContent = `${t(m.unit === "m" ? "length" : "area")}: ${number(m.value, 2)} ${m.unit}`;
    };
    sync();
    f.syncs.push(sync);
    const controls: (HTMLElement | null)[] = [];
    if (shape.type === "line") {
      controls.push(info);
      if (shape.points.length > 2) controls.push(f.toggle(t("closed"), () => (now() as typeof shape).closed === true, (v) => changeShape((s) => (s.type === "line" ? { ...s, closed: v } : s))));
      if (isRoad(kit)) {
        const all = (label: Key, round: boolean): HTMLElement => button(t(label), { onclick: () => changeShape((s) => (s.type === "line" ? { ...s, bends: s.points.map((_, i) => (round ? autoBend(s.points, s.closed === true, i) : 0)), smooth: false } : s)) });
        if (shape.points.length > 2) controls.push(h("div", { class: "field" }, h("span", { class: "label", text: t("bends") }), h("div", { class: "actions" }, all("allRound", true), all("allSharp", false))));
      } else controls.push(f.toggle(t("smooth"), () => (now() as typeof shape).smooth === true, (v) => changeShape((s) => (s.type === "line" ? { ...s, smooth: v, bends: undefined } : s))));
    } else if (shape.type === "area") controls.push(info);
    else if (shape.type === "face") {
      const face = (): typeof shape => now() as typeof shape;
      const set = (name: "length" | "height" | "angle") => (v: number): void => changeShape((s) => (s.type === "face" ? { ...s, [name]: v } : s), name);
      controls.push(
        f.range({ label: t("length"), unit: "m", min: 0.5, max: Math.max(20, Math.ceil(shape.length)), step: 0.05, get: () => face().length, set: set("length") }),
        f.range({ label: t("height"), unit: "m", min: 0.5, max: Math.max(8, Math.ceil(shape.height)), step: 0.05, get: () => face().height, set: set("height") }),
        f.range({ label: t("angle"), unit: "°", min: 0, max: 359, step: 1, get: () => Math.round(face().angle ?? 0), set: set("angle") }),
        f.range({ label: t("lift"), unit: "m", min: -2, max: 30, step: 0.05, get: () => face().origin[1], set: (v) => changeShape((s) => (s.type === "face" ? { ...s, origin: [s.origin[0], v, s.origin[2]] } : s), "lift") }),
      );
    } else {
      const spot = (): typeof shape => now() as typeof shape;
      const set = (axis: number) => (v: number): void => changeShape((s) => (s.type === "spot" ? { ...s, size: s.size.map((q, i) => (i === axis ? v : q)) as Vec3 } : s), `size ${axis}`);
      const base = kit.defaultSize ?? [3, 2.4, 3];
      (["length", "height", "depth"] as const).forEach((label, axis) => controls.push(f.range({ label: t(label), unit: "m", min: 0.2, max: Math.max(Math.ceil(base[axis] * 3), Math.ceil(shape.size[axis]), 2), step: 0.05, get: () => spot().size[axis], set: set(axis) })));
      controls.push(
        f.range({ label: t("angle"), unit: "°", min: 0, max: 359, step: 1, get: () => Math.round(spot().angle ?? 0), set: (v) => changeShape((s) => (s.type === "spot" ? { ...s, angle: v } : s), "angle") }),
        f.range({ label: t("lift"), unit: "m", min: -2, max: 30, step: 0.05, get: () => spot().position[1], set: (v) => changeShape((s) => (s.type === "spot" ? { ...s, position: [s.position[0], v, s.position[2]] } : s), "lift") }),
      );
    }
    return h("section", {}, h("h3", { text: t("size") }), ...controls);
  }

  private noteKey = "";
  private warnings(): void {
    const item = this.tools.mode.type === "draw" ? null : store.item;
    const built = item ? this.view.built.get(item.id) : null;
    const failed = item ? this.view.failed.get(item.id) : undefined;
    const list = built ? explain(built.layout) : [];
    if (failed) list.unshift({ text: t(({ many: "w_pieces", held: "w_held", kit: "w_kit", shape: "w_failed" } as const)[failed.why]), detail: failed.detail });
    const key = this.key + JSON.stringify(list);
    if (key === this.noteKey) return;
    this.noteKey = key;
    this.notes.replaceChildren(
      ...(list.length ? [h("section", { class: "notes" }, h("h3", { text: t("warnings") }), h("ul", {}, ...list.map((w) => h("li", { title: w.detail }, icon("warning"), h("span", { text: w.text })))))] : []),
    );
  }
}

// ---------------------------------------------------------------------------------------------
// Layers and materials

export class Layers {
  readonly root = h("div", { class: "scroll", id: "tab-layers", role: "tabpanel" });
  onSelect: () => void = () => {};
  private readonly view: View;
  private key = "";

  constructor(view: View) {
    this.view = view;
  }

  render(): void {
    const { items } = store.project;
    const noted = (i: Item): boolean => this.view.failed.has(i.id) || (this.view.built.get(i.id)?.layout.warnings.length ?? 0) > 0;
    const key = JSON.stringify([language(), store.selected, items.map((i) => [i.id, itemName(i), i.hidden, noted(i)])]);
    if (key === this.key) return;
    this.key = key;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.row;
    if (!items.length) {
      this.root.replaceChildren(h("div", { class: "empty" }, h("p", { text: t("noLayers") })));
      return;
    }
    const row = (item: Item, index: number): HTMLElement =>
      h(
        "li",
        { class: `${item.id === store.selected ? "chosen" : ""} ${item.hidden ? "hidden-item" : ""}`.trim() },
        h("button", { type: "button", class: "layer", "data-row": item.id, "aria-pressed": String(item.id === store.selected), onclick: () => { store.select(item.id); this.onSelect(); }, ondblclick: () => this.view.frame(item.id) }, h("span", { class: "tally" }, mark(index + 1)), h("span", { class: "layer-name", text: itemName(item) }), noted(item) && h("span", { class: "noted", title: t("warnings") }, icon("warning"))),
        iconButton(t(item.hidden ? "show" : "hide"), item.hidden ? "eyeOff" : "eye", { "data-row": `${item.id} eye`, onclick: () => store.changeItem(item.id, (i) => ({ ...i, hidden: !i.hidden })) }),
        iconButton(t("delete"), "trash", { onclick: () => store.update((p) => ({ ...p, items: p.items.filter((i) => i.id !== item.id) })) }),
      );
    this.root.replaceChildren(h("ol", { class: "layers" }, ...items.map(row).reverse()));
    if (focused) [...this.root.querySelectorAll<HTMLElement>("[data-row]")].find((e) => e.dataset.row === focused)?.focus();
  }
}

export class Costs {
  readonly root = h("div", { class: "scroll", id: "tab-material", role: "tabpanel" });
  private readonly view: View;

  constructor(view: View) {
    this.view = view;
  }

  render(): void {
    const chosen = store.item && this.view.built.get(store.item.id);
    const list = chosen ? [chosen] : [...this.view.built.values()].filter((b) => !b.item.hidden);
    const total: Cost = emptyCost();
    const pieces = new Map<string, number>();
    for (const b of list) {
      const c = cost(b.layout, ready(b.kit));
      addCost(total, c);
      for (const [part, n] of Object.entries(c.parts)) {
        const name = loc(b.kit.parts[part]?.name ?? meshName(b.kit.parts[part]?.mesh ?? ""), capital(part));
        pieces.set(name, (pieces.get(name) ?? 0) + n);
      }
    }
    const table = (label: Key, rows: [string, string][]): HTMLElement | null =>
      rows.length ? h("section", {}, h("h3", { text: t(label) }), h("table", {}, h("tbody", {}, ...rows.map(([name, value]) => h("tr", {}, h("th", { scope: "row", text: name }), h("td", { text: value })))))) : null;
    const byAmount = (a: [string, number], b: [string, number]): number => b[1] - a[1];
    const tables = [
      table("resources", Object.entries(total.resources).sort(byAmount).map(([id, n]) => [resourceName(id), number(Math.ceil(n))])),
      table("pieces", [...pieces].sort(byAmount).map(([name, n]) => [name, number(n)])),
      table("surfaces", Object.entries(total.surfaces).sort(byAmount).map(([id, n]) => [isMaterial(id) ? loc(palette[id].name) : capital(id), `${number(n, 1)} m²`])),
    ].filter((x) => x !== null);
    this.root.replaceChildren(...(tables.length ? [h("p", { class: "hint lead", text: chosen ? `${t("costOne")}: ${itemName(chosen.item)}` : t("costAll") }), ...tables] : [h("div", { class: "empty" }, h("p", { text: t("noCost") }))]));
  }
}

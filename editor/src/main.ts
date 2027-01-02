// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Puts the editor together: layout of the page, menus, keys, files and links.

import { fromShareCode, matchKit, toShareCode, createPlacement } from "../../src/index.ts";
import { resolveParams } from "../../src/index.ts";
import type { Kit } from "../../src/index.ts";
import { withoutJoins } from "../../src/project/index.ts";
import { demoProject } from "./demo.ts";
import { button, commitField, h, icon, iconButton, mark } from "./dom.ts";
import type { IconName } from "./dom.ts";
import type { Desktop } from "./desktop.ts";
import { exportAs, fileName, saveAs } from "./exporting.ts";
import type { Format } from "./exporting.ts";
import { language, number, setLanguage, t } from "./i18n.ts";
import type { Key } from "./i18n.ts";
import { chooseLook, loadModels, style } from "./look.ts";
import { Costs, duplicate, Gallery, Inspector, itemName, kitName, Layers, newVariant, turnRound } from "./panels.ts";
import { emptyProject, findKit, fragmentIn, fromFile, fromFragment, isBuiltin, makeItem, MAX_FILE, MAX_ITEMS, projectText, ready, toFragment } from "./project.ts";
import type { Loaded, Project } from "./project.ts";
import { mirrorPlace, mirrorShape } from "./shapes.ts";
import { store } from "./store.ts";
import { forgetThumbnails } from "./thumbs.ts";
import { Tools } from "./tools.ts";
import { makeView } from "./view.ts";
import type { View } from "./view.ts";
import { Walk } from "./walk.ts";
import { Workshop } from "./workshop.ts";

const app = document.getElementById("app")!;
const touch = matchMedia("(pointer: coarse)");
const small = matchMedia("(max-width: 899px)");

/** Small notes of this browser that are not worth a setting. */
const readFlag = (key: string): boolean => {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
};
const writeFlag = (key: string): void => {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // Then the note comes again next time.
  }
};

/** The address of the models, if this copy was built with them. */
const [PACK] = Object.values(import.meta.glob<string>("../../models/models.glb", { eager: true, query: "?url", import: "default" }));
/** Models of the Herborn work in models/local, which git leaves out. They take the place of the pack. */
const [LOCAL] = Object.values(import.meta.glob<string>("../../models/local/models.glb", { eager: true, query: "?url", import: "default" }));
const MODELS = LOCAL ?? PACK;
/** Pictures of surfaces by the name of the material, "grass" for grass.jpg. */
const SURFACES = Object.fromEntries(Object.entries(import.meta.glob<string>("../../models/local/surfaces/*.jpg", { eager: true, query: "?url", import: "default" })).map(([path, from]) => [path.replace(/^.*\/|\.jpg$/g, ""), from]));

type Tab = "adjust" | "layers" | "material";

/** Files and window of the desktop program. In a browser this is null, and the code is not even loaded. */
const desk: Desktop | null = import.meta.env.MODE === "desktop" ? (await import("./desktop.ts")).desktop : null;

class Editor {
  private readonly canvas = h("canvas", { class: "view", tabindex: "0" });
  private readonly view: View = makeView(this.canvas);
  private readonly tools = new Tools(this.view);
  private readonly walk = new Walk(this.view);
  private readonly inspector = new Inspector(this.view, this.tools);
  private readonly layers = new Layers(this.view);
  private readonly costs = new Costs(this.view);
  private gallery = new Gallery();
  private workshop = new Workshop();
  private tab: Tab = "adjust";
  private sheet: "kits" | "panel" | null = null;
  private lastSelected: string | null = null;
  private fromAbove: { yaw: number; pitch: number } | null = null;
  private barKey = "";
  private exportScope: "all" | "one" = "all";

  // Parts of the page that are updated in place.
  private undo!: HTMLButtonElement;
  private redo!: HTMLButtonElement;
  private project!: HTMLInputElement;
  private bar!: HTMLElement;
  private counts!: HTMLElement;
  private tabs!: HTMLElement;
  private welcome!: HTMLElement;
  private snapButton!: HTMLButtonElement;
  private unsaved!: HTMLElement;
  private notice!: HTMLElement;
  private noticeKey = "";
  private messages!: HTMLElement;
  /** Structures left out because the project is too large, as last reported. */
  private leftOut = 0;
  /** Buttons in messages, with a test whether they still make sense. */
  private readonly actions = new Map<HTMLElement, () => boolean>();
  private readonly toasts = h("div", { class: "toasts", role: "status", "aria-live": "polite" });

  constructor() {
    this.build();
    store.subscribe(() => this.update());
    this.tools.onMessage = (key, values) => this.toast(t(key, values));
    this.tools.onGone = () => {
      const now = store.project;
      this.toast(t("pieceGone"), { label: t("undo"), go: () => this.tools.undo(), valid: () => store.project === now });
    };
    store.onRefused = ({ key, n }) => this.toast(t(key, { n }));
    this.view.onProgress = () => this.progress();
    this.view.onSettled = () => this.showCounts();
    this.tools.onFinished = () => {
      if (small.matches) this.sheet = null;
    };
    this.layers.onSelect = () => {
      if (store.selected) this.view.frame(store.selected);
    };
    this.walk.onEnd = () => {
      this.tools.select();
      document.body.classList.remove("walking");
      this.barKey = "";
      this.update();
    };
    this.keys();
    this.dropping();
    small.addEventListener("change", () => this.update());
    addEventListener("pagehide", () => {
      commitField();
      store.leave();
    });
    addEventListener("storage", (e) => store.otherTab(e.key, e.newValue));
    addEventListener("hashchange", () => void this.openLink());
    this.view.placeCamera();
  }

  // -------------------------------------------------------------------------------------------
  // Page

  private build(): void {
    document.documentElement.lang = language();
    document.title = t("title");
    this.canvas.setAttribute("aria-label", t("view"));
    const wasOpen = this.workshop.root.open;
    this.workshop.root.remove();
    for (const old of document.querySelectorAll(".menu")) old.remove();
    this.gallery = new Gallery();
    this.gallery.onChoose = (kit) => this.choose(kit);
    this.gallery.onWorkshop = () => this.workshop.open();
    this.inspector.onEditKit = (kit) => this.workshop.open(kit);
    this.workshop = new Workshop();
    this.workshop.toast = (text) => this.toast(text);
    this.barKey = "";

    this.undo = iconButton(t("undo"), "undo", { onclick: () => this.tools.undo() });
    this.redo = iconButton(t("redo"), "redo", { onclick: () => this.tools.redo() });
    this.project = h("input", { type: "text", class: "project-name", maxlength: 80, "aria-label": t("projectName"), placeholder: t("unnamed"), oninput: () => store.update((p) => ({ ...p, name: this.project.value }), "project name") });
    this.unsaved = h("p", { class: "unsaved", hidden: true }, icon("warning"), h("span", { text: t("notSaved") }));
    this.notice = h("div", { class: "notice", hidden: true });
    this.noticeKey = "";
    this.messages = h("div", { class: "messages" }, this.unsaved, this.notice, this.slowHint(), this.toasts);
    this.bar = h("div", { class: "bar" });
    this.counts = h("dl", { class: "counts" });
    this.tabs = h("div", { class: "tabs", role: "tablist" });
    this.welcome = h("div", { class: "welcome" }, h("p", { text: t(small.matches ? "hintEmptySmall" : "hintEmpty") }), button(t("startDemo"), { class: "primary", onclick: () => this.leave(() => this.demo()) }));

    const tab = (id: Tab, label: Key, name: IconName): HTMLElement => h("button", { type: "button", role: "tab", id: `t-${id}`, "data-tab": id, "aria-controls": `tab-${id}`, onclick: () => { this.tab = id; this.update(); } }, icon(name), h("span", { text: t(label) }));
    this.tabs.append(tab("adjust", "adjust", "sliders"), tab("layers", "layers", "layers"), tab("material", "material", "shelf"));
    this.tabs.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      const all = [...this.tabs.querySelectorAll<HTMLElement>("[role=tab]")];
      const next = all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length];
      next.focus();
      next.click();
      e.stopPropagation();
    });
    const { root: adjust } = this.inspector;
    adjust.setAttribute("aria-labelledby", "t-adjust");
    this.layers.root.setAttribute("aria-labelledby", "t-layers");
    this.costs.root.setAttribute("aria-labelledby", "t-material");

    this.snapButton = this.menu(t("snap"), "snap", () => this.snapMenu(), "chip-button", true);
    const sheetTab = (id: "kits" | "panel", label: Key, name: IconName, open?: Tab): HTMLElement =>
      h("button", { type: "button", "data-sheet": open ?? id, onclick: () => { const same = this.sheet === id && (!open || this.tab === open); this.sheet = same ? null : id; if (open) this.tab = open; this.update(); } }, icon(name), h("span", { text: t(label) }));

    app.replaceChildren(
      h(
        "header",
        { class: "top" },
        h("div", { class: "brand" }, h("span", { class: "logo" }, mark(8)), h("h1", { text: "Scallion" })),
        this.project,
        h("div", { class: "group" }, this.undo, this.redo),
        h("div", { class: "group end" }, this.menu(t("view"), "day", () => this.viewMenu()), button(t("walk"), { class: "on-dark", onclick: () => this.startWalk() }, "walk"), this.menu(t("file"), "menu", () => this.fileMenu()), this.menu(t("share"), "share", () => this.shareMenu()), iconButton(t("help"), "help", { onclick: () => this.help() }), h("button", { type: "button", class: "on-dark lang", title: t("languageHint"), "aria-label": t("language"), lang: language() === "de" ? "en" : "de", onclick: () => { setLanguage(language() === "de" ? "en" : "de"); this.toasts.replaceChildren(); this.build(); this.update(); } }, h("span", { class: "long", text: t("language") }), h("span", { class: "short", "aria-hidden": "true", text: language() === "de" ? "EN" : "DE" }))),
      ),
      h("aside", { class: "left" }, this.gallery.root),
      h(
        "main",
        { class: "stage" },
        this.canvas,
        this.messages,
        this.welcome,
        h("div", { class: "camera", role: "group", "aria-label": t("view") }, iconButton(t("zoomIn"), "plus", { onclick: () => this.view.zoom(0.8) }), iconButton(t("zoomOut"), "minus", { onclick: () => this.view.zoom(1.25) }), iconButton(t("topView"), "top", { onclick: () => this.toggleTop() }), iconButton(t("frameAll"), "target", { onclick: () => this.view.frame(null) })),
        h("div", { class: "snapping" }, this.snapButton),
        this.bar,
      ),
      h("aside", { class: "right", "aria-label": t("adjust") }, this.tabs, adjust, this.layers.root, this.costs.root, this.counts),
      h("nav", { class: "sheets", "aria-label": t("kits") }, sheetTab("kits", "kits", "shelf"), sheetTab("panel", "adjust", "sliders", "adjust"), sheetTab("panel", "layers", "layers", "layers"), sheetTab("panel", "material", "hammer", "material")),
      this.workshop.root,
    );
    if (wasOpen) this.workshop.open();
  }

  private update(): void {
    this.view.sync(store.project);
    this.view.setCoarse(store.settings.coarse);
    this.view.setShadows(store.settings.shadows);
    const mode = this.tools.mode;
    this.view.setGrid(store.settings.snap.grid && mode.type !== "walk" && (mode.type !== "select" || store.item !== null), store.settings.snap.gridSize);
    if (mode.type === "select") this.tools.refresh();
    if (store.selected !== this.lastSelected) {
      if (store.selected && this.tab === "material") this.tab = "adjust";
      if (store.selected && this.tab === "layers" && !this.layers.root.contains(document.activeElement)) this.tab = "adjust";
      this.lastSelected = store.selected;
    }
    if (mode.type === "draw") this.tab = "adjust";
    this.gallery.render(false, mode.type === "draw" ? mode.kit.id : "");
    this.inspector.render();
    this.layers.render();
    if (this.tab === "material") this.costs.render();
    for (const id of ["adjust", "layers", "material"] as const) document.getElementById(`tab-${id}`)!.hidden = this.tab !== id;
    for (const el of this.tabs.querySelectorAll<HTMLElement>("[role=tab]")) {
      const on = el.dataset.tab === this.tab;
      el.setAttribute("aria-selected", String(on));
      el.tabIndex = on ? 0 : -1;
    }
    app.dataset.sheet = this.sheet ?? "";
    for (const el of app.querySelectorAll<HTMLElement>("[data-sheet][type=button]")) el.setAttribute("aria-pressed", String(this.sheet === "kits" ? el.dataset.sheet === "kits" : this.sheet === "panel" && el.dataset.sheet === this.tab));
    this.undo.disabled = !this.tools.canUndo;
    this.redo.disabled = !this.tools.canRedo;
    this.unsaved.hidden = store.saved;
    for (const [el, valid] of this.actions) {
      if (valid() && el.isConnected) continue;
      el.remove();
      this.actions.delete(el);
    }
    this.showNotice();
    if (!this.view.progress) {
      const n = this.view.missing("many");
      if (n > this.leftOut) this.toast(t("w_manyLeft", { n: number(n) }));
      this.leftOut = n;
    }
    this.welcome.hidden = store.project.items.length > 0 || mode.type !== "select";
    if (document.activeElement !== this.project) this.project.value = store.project.name;
    const { snap } = store.settings;
    const label = snap.grid || snap.angle || snap.ends ? t("snap") : t("snapOff");
    this.snapButton.querySelector("span")!.textContent = label;
    this.showCounts();
    this.showBar();
  }

  /** Tells once that the graphics card is not used, until it is closed. */
  private slowHint(): HTMLElement | null {
    const key = "scallion.slowHint";
    if (!this.view.software || readFlag(key)) return null;
    const text = h("p", { text: t("slowGraphics") });
    // What to do about it is long, and on a phone it would cover the view.
    const more = button(t("slowGraphicsMore"), { onclick: () => { text.textContent = t("slowGraphicsHelp"); more.remove(); } });
    const el = h("div", { class: "toast", role: "status" }, text, more, iconButton(t("close"), "close", { onclick: () => { writeFlag(key); el.remove(); } }));
    return el;
  }

  private showCounts(): void {
    const c = this.view.counts();
    const row = (label: Key, v: number, hint?: Key): HTMLElement => h("div", { title: hint && t(hint) }, h("dt", { text: t(label) }), h("dd", { text: number(v) }));
    this.counts.replaceChildren(row("parts", c.parts), row("triangles", c.triangles), row("draws", c.draws, "drawsHint"));
  }

  /** Building goes on or has ended. */
  private progress(): void {
    if (this.view.progress) store.building(true);
    else this.built();
    this.showNotice();
    if (!this.view.progress) store.notify();
  }

  /** Everything is built. The mark may only go once the picture has been drawn as well. */
  private built(): void {
    requestAnimationFrame(() => setTimeout(() => {
      if (!this.view.progress) store.building(false);
    }));
  }

  /** The box on top: another tab has changed the project, or it is not built completely. */
  private showNotice(): void {
    const { progress } = this.view;
    const held = this.view.missing("held");
    const kind = store.conflict ? "conflict" : progress ? "building" : held ? `held ${held}` : "";
    const key = `${language()} ${kind}`;
    if (key !== this.noticeKey) {
      this.noticeKey = key;
      const text = store.conflict ? t("otherTab") : progress ? t("building") : t(this.unfinished ? "heldStart" : "heldBack", { n: number(held) });
      const actions = store.conflict
        ? [button(t("takeOther"), { class: "primary", onclick: () => this.settle("other") }), button(t("keepMine"), { onclick: () => this.settle("mine") })]
        : progress
          ? [button(t("stop"), { onclick: () => this.view.stop() })]
          : [button(t("buildOn"), { class: "primary", onclick: () => { this.unfinished = false; this.view.resume(); } })];
      this.notice.hidden = !kind;
      this.notice.replaceChildren(...(kind ? [h("p", { role: "status" }, h("span", { text }), progress && !store.conflict && h("span", { class: "count", "aria-hidden": "true" })), h("div", { class: "actions" }, ...actions)] : []));
    }
    const count = this.notice.querySelector(".count");
    if (count && progress) count.textContent = t("buildingCount", { done: number(progress.done), total: number(progress.total) });
  }

  private unfinished = false;

  private settle(use: "mine" | "other"): void {
    this.tools.select();
    const loaded = store.resolve(use);
    if (use === "mine") return;
    if (!loaded) return this.toast(t("badFile"));
    this.view.sync(store.project);
    this.view.frame(null, false);
    this.report(loaded);
  }

  /** The line at the bottom: what to do now, and the buttons for it. */
  private showBar(): void {
    const m = this.tools.mode;
    const measure = this.tools.measure && m.type === "draw" ? `${number(this.tools.measure.value, 2)} ${this.tools.measure.unit}` : "";
    const hint = m.type === "walk" && touch.matches ? t("hintWalkTouch") : this.tools.hint();
    const key = JSON.stringify([language(), m.type, m.type === "draw" && [m.kit.id, m.how, m.points.length > 0, this.tools.canFinish], hint, store.project.items.length === 0]);
    if (key !== this.barKey) {
      this.barKey = key;
      const actions: (HTMLElement | null)[] = [];
      if (m.type === "draw") {
        if (m.kit.shape === "area") {
          for (const how of ["rectangle", "polygon"] as const) actions.push(button(t(how), { "aria-pressed": String(m.how === how), onclick: () => this.tools.how(how) }, how));
        }
        if (m.kit.shape === "spot") actions.push(button(t("turnIt"), { onclick: () => this.tools.turn(15) }, "turn"));
        if (m.points.length && (m.kit.shape === "line" || m.how === "polygon")) actions.push(button(t("removeLast"), { onclick: () => this.tools.back() }, "undo"));
        if (!m.points.length) actions.push(button(t("placeIt"), { onclick: () => this.tools.placeSample() }, "target"));
        actions.push(this.tools.canFinish ? button(t("done"), { class: "primary", onclick: () => this.tools.finish() }, "check") : button(m.kit.shape === "spot" || m.kit.shape === "face" ? t("done") : t("cancel"), { onclick: () => this.tools.select() }, m.kit.shape === "spot" || m.kit.shape === "face" ? "check" : "close"));
      } else if (m.type === "opening" || m.type === "hole") actions.push(button(t("cancel"), { onclick: () => this.tools.select() }, "close"));
      else if (m.type === "walk") {
        if (touch.matches) actions.push(button(t("jump"), { onclick: () => this.walk.hop() }));
        actions.push(button(t("walkEnd"), { class: "primary", onclick: () => this.walk.end() }, "close"));
      }
      const focused = this.bar.contains(document.activeElement) ? document.activeElement!.textContent : null;
      this.bar.replaceChildren(h("p", { role: "status" }, h("span", { text: hint }), h("output", { class: "size" })), ...actions.filter((a) => a !== null));
      this.bar.hidden = m.type === "select" && store.project.items.length === 0;
      // The button with the focus is gone: go to the same one in the new line, or on to the view.
      if (focused !== null) ([...this.bar.querySelectorAll("button")].find((b) => b.textContent === focused) ?? this.canvas).focus({ preventScroll: true });
    }
    const size = this.bar.querySelector(".size");
    if (size) size.textContent = measure;
  }

  private choose(kit: Kit): void {
    if (this.tools.mode.type === "draw" && this.tools.mode.kit.id === kit.id) this.tools.select();
    else this.tools.draw(kit);
    if (small.matches) {
      this.sheet = null;
      this.update();
    }
  }

  private toggleTop(): void {
    const { yaw, pitch } = this.view.heading;
    if (this.fromAbove && pitch > 1.4) this.view.look(this.fromAbove.yaw, this.fromAbove.pitch);
    else {
      this.fromAbove = { yaw, pitch: Math.min(0.9, pitch) };
      this.view.look(0, 1.56);
    }
  }

  private startWalk(): void {
    this.sheet = null;
    this.tools.walk();
    document.body.classList.add("walking");
    this.barKey = "";
    this.walk.start();
  }

  // -------------------------------------------------------------------------------------------
  // Messages and menus

  toast(text: string, action?: { label: string; go: () => void; valid?: () => boolean }): void {
    const act = action && button(action.label, { onclick: () => { if (action.valid?.() !== false) action.go(); el.remove(); } });
    if (act && action.valid) this.actions.set(act, action.valid);
    const el = h("div", { class: "toast" }, h("p", { text }), act, iconButton(t("close"), "close", { onclick: () => el.remove() }));
    // The same message again replaces the old one instead of piling up.
    for (const old of [...this.toasts.children]) if (old.querySelector("p")?.textContent === text) old.remove();
    while (this.toasts.children.length > 2) this.toasts.firstElementChild!.remove();
    // A modal dialog hides everything below it, so messages go inside while one is open.
    const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].at(-1);
    (open ?? this.messages).append(this.toasts);
    this.toasts.append(el);
    setTimeout(() => el.remove(), Math.max(4500, text.length * 85) + (action ? 4000 : 0));
  }

  private menu(label: string, name: IconName, content: () => HTMLElement[], look = "on-dark", above = false): HTMLButtonElement {
    const panel = h("div", { class: "menu", popover: "auto" });
    const opener = button(label, { class: look, "aria-haspopup": "true", "aria-expanded": "false" }, name);
    opener.title = label;
    // The browser links both, so that a click on the open button closes the menu.
    opener.popoverTargetElement = panel;
    panel.addEventListener("beforetoggle", (e) => {
      if ((e as ToggleEvent).newState === "open") panel.replaceChildren(...content());
    });
    panel.addEventListener("toggle", (e) => {
      const open = (e as ToggleEvent).newState === "open";
      opener.setAttribute("aria-expanded", String(open));
      if (!open) {
        if (!panel.contains(document.activeElement) && document.activeElement !== document.body) return;
        opener.focus();
        return;
      }
      const r = opener.getBoundingClientRect();
      const w = panel.offsetWidth;
      panel.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left))}px`;
      panel.style.top = above ? `${Math.max(8, r.top - panel.offsetHeight - 8)}px` : `${r.bottom + 6}px`;
      // Not a text field: on a phone the keyboard would cover the menu.
      panel.querySelector<HTMLElement>("button, input:not([type=text]), select")?.focus();
    });
    panel.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-close]")) panel.hidePopover();
    });
    document.body.append(panel);
    return opener;
  }

  private entry(label: string, name: IconName | undefined, go: () => void, hint?: string): HTMLElement {
    return h("button", { type: "button", class: "entry", "data-close": true, onclick: go }, name && icon(name), h("span", {}, h("span", { text: label }), hint && h("span", { class: "hint", text: hint })));
  }

  private switch(label: string, get: () => boolean, set: (v: boolean) => void): HTMLElement {
    const box = h("input", { type: "checkbox", role: "switch", checked: get(), onchange: () => set(box.checked) });
    return h("label", { class: "toggle" }, h("span", { text: label }), box);
  }

  private pair<T extends string | number>(label: string, options: [T, string, IconName?][], get: () => T, set: (v: T) => void): HTMLElement {
    const buttons = options.map(([v, text, name]) => button(text, { "aria-pressed": String(get() === v), onclick: () => { set(v); buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === v))); } }, name));
    return h("div", { class: "field" }, h("span", { class: "label", text: label }), h("div", { class: "segments", role: "group", "aria-label": label }, ...buttons));
  }

  private viewMenu(): HTMLElement[] {
    return [
      this.pair<"day" | "evening">(t("light"), [["day", t("day"), "day"], ["evening", t("evening"), "evening"]], () => store.project.light, (light) => store.update((p) => ({ ...p, light }))),
      this.pair<"flat" | "hills">(t("ground"), [["flat", t("flat"), "flat"], ["hills", t("hills"), "hills"]], () => store.project.terrain, (terrain) => store.update((p) => ({ ...p, terrain }))),
      ...(style.state === "absent" ? [] : [this.pair<"game" | "plain">(t("style"), [["game", t("styleGame")], ["plain", t("stylePlain")]], () => store.settings.look, (look) => this.setLook(look))]),
      ...(style.state === "loading" || style.state === "failed" ? [h("p", { class: "hint", text: t(style.state === "loading" ? "styleLoading" : "styleFailed") })] : []),
      this.switch(t("coarse"), () => store.settings.coarse, (coarse) => store.set({ coarse })),
      this.switch(t("shadows"), () => store.settings.shadows, (shadows) => store.set({ shadows })),
    ];
  }

  private setLook(look: "game" | "plain"): void {
    if (chooseLook(look)) this.restyle();
    store.set({ look });
  }

  /** The same structures with other meshes: draw everything again that shows them. */
  private restyle(): void {
    this.view.restyle();
    forgetThumbnails();
    this.gallery.render(true);
    this.workshop.redraw();
  }

  /** Fetch the models while the page can already be used. */
  private async fetchModels(): Promise<void> {
    if (await loadModels(MODELS, SURFACES)) this.restyle();
    store.notify();
  }

  private snapMenu(): HTMLElement[] {
    const set = (change: Partial<typeof store.settings.snap>): void => store.set({ snap: { ...store.settings.snap, ...change } });
    return [
      this.switch(t("snapGrid"), () => store.settings.snap.grid, (grid) => set({ grid })),
      this.pair(t("snapSize"), [0.25, 0.5, 1].map((v): [number, string] => [v, `${number(v, 2)} m`]), () => store.settings.snap.gridSize, (gridSize) => set({ gridSize })),
      this.switch(t("snapAngle"), () => store.settings.snap.angle, (angle) => set({ angle })),
      this.switch(t("snapEnds"), () => store.settings.snap.ends, (ends) => set({ ends })),
      h("p", { class: "hint", text: t("snapHint") }),
    ];
  }

  private fileMenu(): HTMLElement[] {
    const name = h("input", { type: "text", maxlength: 80, value: store.project.name, placeholder: t("unnamed"), oninput: () => store.update((p) => ({ ...p, name: name.value }), "project name") });
    const unread = store.unread();
    const earlier = store.previous();
    const when = (time: number): string => new Date(time).toLocaleString(language(), { dateStyle: "medium", timeStyle: "short" });
    return [
      // On small screens the field in the top line is hidden.
      ...(small.matches ? [h("label", { class: "field rename" }, h("span", { text: t("projectName") }), name), h("hr")] : []),
      this.entry(t("openFile"), undefined, () => this.pickFile()),
      this.entry(t("saveFile"), undefined, () => this.saveFile()),
      ...(desk ? [this.entry(t("saveFileAs"), undefined, () => this.saveFile(true))] : []),
      h("hr"),
      this.entry(t("demo"), undefined, () => this.leave(() => this.demo())),
      this.entry(t("newProject"), undefined, () => this.leave(() => this.replace(emptyProject(), t("loadedNew")))),
      ...(earlier.length ? [h("hr"), h("h3", { text: t("previous") })] : []),
      ...earlier.map((p) =>
        this.entry(p.name || t("unnamed"), undefined, () => this.leave(() => {
          try {
            this.take(p.open(), t("loadedPrevious"), true);
          } catch {
            this.toast(t("badFile"));
          }
        }), t("previousHint", { time: when(p.time), n: number(p.count) })),
      ),
      ...(unread === null ? [] : [h("hr"), this.entry(t("unreadSave"), undefined, () => this.saveUnread(unread))]),
      h("p", { class: "hint", text: store.saved ? t("autosave") : t("notSaved") }),
    ];
  }

  private shareMenu(): HTMLElement[] {
    const item = store.item;
    if (!item) this.exportScope = "all";
    const code = h("input", { type: "text", "aria-label": t("codeLabel"), placeholder: t("codeLabel"), autocomplete: "off", spellcheck: "false" });
    const insert = (): void => {
      if (this.insert(code.value)) code.closest<HTMLElement>("[popover]")?.hidePopover();
    };
    code.addEventListener("keydown", (e) => {
      if (e.key === "Enter") insert();
    });
    const file = (label: Key, format: Format): HTMLElement => this.entry(t(label), undefined, () => void this.export(format));
    return [
      // A link would lead into the program, where nobody else can follow it.
      ...(desk
        ? [this.entry(t("shareFile"), "share", () => this.saveFile(true), t("shareFileHint")), this.entry(t("copyProject"), "copy", () => void this.copyLink(), t("copyProjectHint"))]
        : [this.entry(t("copyLink"), "share", () => void this.copyLink(), t("copyLinkHint"))]),
      item ? this.entry(t("copyCode"), "copy", () => void this.copyCode(), t("codeHint")) : null,
      h("form", { class: "code", onsubmit: (e: Event) => { e.preventDefault(); insert(); } }, code, button(t("insert"), { onclick: insert })),
      h("hr"),
      h("h3", { text: t("exportTitle") }),
      item ? this.pair<"all" | "one">(t("exportScope"), [["all", t("scopeAll")], ["one", t("scopeOne")]], () => this.exportScope, (v) => void (this.exportScope = v)) : null,
      file("exportGlb", "glb"),
      file("exportGlbSmall", "glb-small"),
      file("exportObj", "obj"),
      file("exportJson", "json"),
      file("exportCsv", "csv"),
    ].filter((e) => e !== null);
  }

  private help(): void {
    const key = (...names: string[]): HTMLElement => h("dt", {}, ...names.map((n) => h("kbd", { text: n })));
    const row = (keys: HTMLElement, label: Key): HTMLElement => h("div", {}, keys, h("dd", { text: t(label) }));
    const plain = (label: Key, how: Key): HTMLElement => h("div", {}, h("dt", { text: t(label) }), h("dd", { text: t(how) }));
    const [ctrl, shift] = [t("keyCtrl"), t("keyShift")];
    const dialog = h(
      "dialog",
      { class: "help", "aria-labelledby": "help-title" },
      h("header", { class: "ws-head" }, h("h2", { id: "help-title", text: t("helpTitle") }), iconButton(t("close"), "close", { autofocus: true, onclick: () => dialog.close() })),
      h(
        "div",
        { class: "help-body" },
        h("section", {}, h("h3", { text: t("helpStart") }), h("p", { text: t("helpStart1") }), h("p", { text: t("helpStart2") }), h("p", { text: t("helpStart3") }), h("p", { text: t("helpStart4") }), h("p", { class: "hint", text: t("helpHistory") })),
        h("section", {}, h("h3", { text: t("helpMouse") }), h("dl", { class: "ways" }, plain("kTurnView", "kTurnViewDo"), plain("kPan", "kPanDo"), plain("kZoom", "kZoomDo"), plain("kTouch", "kTouchDo"))),
        h(
          "section",
          {},
          h("h3", { text: t("helpKeys") }),
          h("dl", { class: "keys" }, row(key(t("keyEnter")), "kFinish"), row(key("Esc"), "kEscape"), row(key(t("keyBack")), "kLast"), row(key(t("keyDelete")), "kDelete"), row(key(ctrl, "Z"), "undo"), row(key(ctrl, "Y"), "redo"), row(key(ctrl, "D"), "duplicate"), row(key(ctrl, "O"), "openFile"), row(key(ctrl, "S"), "saveFile"), desk && row(key(ctrl, shift, "S"), "saveFileAs"), row(key("R"), "kTurn"), row(key("M"), "mirror"), row(key("N"), "variant"), row(key(t("keyArrows")), "kNudge"), row(key("F"), "kFrame"), row(key("T"), "kTop"), row(key("G"), "kGrid"), row(key("/"), "kSearch"), row(key("?"), "help"), row(key(shift, "W"), "walk")),
        ),
        desk?.about(),
      ),
    );
    dialog.addEventListener("close", () => dialog.remove());
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  // -------------------------------------------------------------------------------------------
  // Projects

  /** Go on to another project. The desktop program asks first if changes are in no file yet. */
  private leave(go: () => void): void {
    commitField();
    if (desk) desk.leave(go);
    else go();
  }

  /** Put another project in place of the current one. It can be undone. */
  private replace(project: Project, message: string, own = false): void {
    const had = store.project.items.length > 0 || store.project.kits.length > 0;
    this.tools.select();
    store.select(null);
    const kept = store.replace(project, own);
    desk?.replaced(project, own);
    store.building(true);
    // Build at once, so that the camera knows where everything is.
    this.view.sync(store.project);
    if (!this.view.progress) this.built();
    this.view.frame(null, false);
    // Only as long as nothing else was changed: undo would take that back instead.
    this.toast(message, had ? { label: t("back"), go: () => store.undo(), valid: () => store.project === project } : undefined);
    if (!kept) this.toast(t("notKept"));
  }

  private take(loaded: Loaded, message: string, own = false): void {
    this.replace(loaded.project, message, own);
    this.report(loaded);
  }

  private saveUnread(text: string): void {
    void this.written(saveAs("unread", "scallion-unread.json", text));
  }

  private report(loaded: Loaded): void {
    if (loaded.skipped) this.toast(t("skipped", { n: loaded.skipped }));
    if (loaded.changedKits.length) this.toast(t("kitsChanged", { names: loaded.changedKits.map((id) => kitName(findKit(loaded.project, id), id)).join(", ") }));
  }

  /** Only for checking the work while developing. */
  async openFrom(address: string, ask: URLSearchParams): Promise<void> {
    const loaded = fromFile(await (await fetch(address)).json());
    console.info("LOADED", loaded.project.items.length, "structures,", loaded.skipped, "left out", loaded.changedKits.join());
    this.replace(loaded.project, "");
    const list = (name: string): number[] => (ask.get(name) ?? "").split(",").map(Number);
    if (ask.has("eye")) {
      this.view.free = [list("eye"), list("to")];
    }
    if (ask.has("pose")) {
      const [x, z, yaw, pitch, range] = list("pose");
      this.view.target.set(x, 0, z);
      Object.assign(this.view, { yaw, pitch, range });
    }
    this.view.placeCamera();
  }

  demo(): void {
    this.replace(demoProject(language() === "de" ? "Beispielhof" : "Sample yard"), t("loadedDemo"));
    this.view.yaw = 0.5;
    this.view.pitch = 0.5;
    this.view.range = 27 / Math.min(1, this.view.camera.aspect);
    this.view.target.set(1, 0, 1.5);
    this.view.placeCamera();
  }

  private pickFile(): void {
    if (desk) return desk.open();
    // Phones do not know the ending and would not let the file be chosen.
    const input = h("input", { type: "file", accept: touch.matches ? undefined : ".scallion,.json,application/json" });
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (file) void this.openFile(file);
    });
    input.click();
  }

  private async openFile(file: File): Promise<void> {
    if (file.size > MAX_FILE) return this.toast(t("bigFile"));
    try {
      const loaded = fromFile(JSON.parse(await file.text()));
      this.leave(() => this.take(loaded, t("loaded")));
    } catch {
      this.toast(t("badFile"));
    }
  }

  private saveFile(as = false): void {
    commitField();
    if (desk) return void desk.save(as);
    const text = projectText(store.project);
    if (text === null) return this.toast(t("bigFile"));
    void this.written(saveAs("project", `${fileName(store.project.name || t("unnamed"))}.scallion`, text));
  }

  /** Report the files that were written, if the user did not change their mind. */
  private async written(files: Promise<string[] | null>): Promise<boolean> {
    try {
      const names = await files;
      if (names) this.toast(t("exported", { name: names.join(", ") }));
      return names !== null;
    } catch (e) {
      this.toast(t("exportFailed", { why: e instanceof Error ? e.message : String(e) }));
      return false;
    }
  }

  private dropping(): void {
    const isFile = (e: DragEvent): boolean => e.dataTransfer?.types.includes("Files") === true;
    addEventListener("dragover", (e) => {
      if (!isFile(e)) return;
      e.preventDefault();
      document.body.dataset.drop = t("dropFile");
    });
    addEventListener("dragleave", (e) => {
      if (!e.relatedTarget) delete document.body.dataset.drop;
    });
    addEventListener("drop", (e) => {
      if (!isFile(e)) return;
      e.preventDefault();
      delete document.body.dataset.drop;
      const file = e.dataTransfer?.files[0];
      if (file && !this.workshop.root.open) void this.openFile(file);
    });
  }

  /** Open the project in the address, if there is one. */
  async openLink(): Promise<boolean> {
    if (!location.hash.startsWith("#p=")) return false;
    const fragment = location.hash;
    // Take it out of the address, or reloading would bring back the old state.
    history.replaceState(null, "", location.pathname + location.search);
    return this.openFragment(fragment);
  }

  private async openFragment(fragment: string): Promise<boolean> {
    try {
      const loaded = await fromFragment(fragment);
      if (loaded) this.leave(() => this.take(loaded, t("loadedLink")));
      return loaded !== null;
    } catch {
      this.toast(t("badLink"));
      return false;
    }
  }

  private async copy(text: string, message: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast(message);
    } catch {
      const box = h("textarea", { readonly: true, rows: 5, "aria-label": t("copyByHand") });
      box.value = text;
      const dialog = h("dialog", { class: "ask" }, h("h2", { text: t("copyByHand") }), box, h("div", { class: "actions" }, button(t("close"), { class: "primary", onclick: () => dialog.close() })));
      dialog.addEventListener("close", () => dialog.remove());
      document.body.append(dialog);
      dialog.showModal();
      box.select();
    }
  }

  private async copyLink(): Promise<void> {
    if (!store.project.items.length) return this.toast(t("nothingToExport"));
    // In the desktop program the part after "#" is enough; it can be pasted here and in a browser.
    const url = (desk ? "" : location.href.split("#")[0]) + (await toFragment(store.project));
    await this.copy(url, url.length > 8000 ? t("longLink", { n: number(url.length) }) : t("copied"));
  }

  private async copyCode(): Promise<void> {
    const item = store.item;
    const kit = item && findKit(store.project, item.kit);
    if (!item || !kit) return;
    const code = toShareCode(createPlacement(ready(kit), item.shape, { seed: item.seed, params: item.params }));
    await this.copy(code, isBuiltin(kit.id) ? t("copied") : t("codeOwnKit", { name: kitName(kit) }));
  }

  /** Take over pasted text: a link or code of a whole project, or the code of one structure. */
  private insert(text: string): boolean {
    const fragment = fragmentIn(text);
    if (fragment === null) return this.insertCode(text);
    void this.openFragment(fragment);
    return true;
  }

  private insertCode(text: string): boolean {
    const result = fromShareCode(text);
    const fail = (message: string): boolean => {
      this.toast(message);
      return false;
    };
    if (!result.ok) return fail(t("badCode"));
    const placement = result.value;
    const kit = findKit(store.project, placement.kit);
    if (!kit) return fail(t("codeUnknownKit", { name: placement.kit }));
    if (kit.shape !== placement.shape.type) return fail(t("badCode"));
    if (store.project.items.length >= MAX_ITEMS) return fail(t("tooMany", { n: MAX_ITEMS }));
    this.tools.select();
    const item = makeItem(kit, withoutJoins(placement.shape), placement.seed, resolveParams(ready(kit).kit, placement.params).params);
    if (!store.update((p) => ({ ...p, items: [...p.items, item] }))) return false;
    store.select(item.id);
    this.view.sync(store.project);
    this.view.frame(item.id);
    this.toast(matchKit(ready(kit), placement) === "same" ? t("codeInserted") : t("codeOtherVersion"));
    return true;
  }

  private async export(format: Format): Promise<void> {
    const one = this.exportScope === "one" && store.selected;
    const list = [...this.view.built.values()].filter((b) => (one ? b.item.id === store.selected : !b.item.hidden));
    if (this.view.progress) return this.toast(t("stillBuilding"));
    if (!list.length) return this.toast(t("nothingToExport"));
    const missing = one ? 0 : this.view.missing("many") + this.view.missing("held") + this.view.missing("shape");
    const files = exportAs(format, one ? itemName(list[0].item) : store.project.name || t("unnamed"), list.map((b) => ({ layout: b.layout, kit: ready(b.kit), name: itemName(b.item) })), this.view.terrain);
    if ((await this.written(files)) && missing) this.toast(t("exportPart", { n: number(missing) }));
  }

  // -------------------------------------------------------------------------------------------
  // Keys

  private keys(): void {
    addEventListener("keydown", (e) => {
      const target = e.target as HTMLElement;
      const typing = target.closest("textarea, input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=color])") !== null;
      const choosing = target.closest("select") !== null;
      if (document.querySelector("dialog[open]") || this.walk.active) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const act = (go: () => void): void => {
        e.preventDefault();
        go();
      };
      if (ctrl && key === "s") return act(() => this.saveFile(e.shiftKey));
      if (ctrl && key === "o") return act(() => this.pickFile());
      if (typing) {
        const field = target instanceof HTMLInputElement && target.type === "number" ? target : null;
        // Enter takes what was typed and is done with the field, so that the next key is for the program again.
        if (key === "Escape" || (key === "Enter" && field)) target.blur();
        // A number that is already taken is a step of the project, not one of the field.
        if (!field || field.hasAttribute("data-typed") || !ctrl || (key !== "z" && key !== "y")) return;
      }
      // A list takes letters, arrows and the keys that open and close it. All it leaves are steps back and removing.
      if (choosing && !ctrl && key !== "Delete") {
        if (key === "Escape") target.blur();
        return;
      }
      if (ctrl) {
        if (key === "z") act(() => (e.shiftKey ? this.tools.redo() : this.tools.undo()));
        else if (key === "y") act(() => this.tools.redo());
        else if (key === "d") act(duplicate);
        return;
      }
      if (e.altKey) return;
      const onControl = target.closest("button, input, [popover]") !== null;
      if (key === "Escape" && !target.closest("[popover]")) return act(() => this.tools.escape());
      // Enter and arrows belong to the control that has the focus.
      if (onControl && ["Enter", " ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)) return;
      const step = e.shiftKey ? 1 : store.settings.snap.grid ? store.settings.snap.gridSize : 0.1;
      const nudge = (right: number, down: number): void => {
        // Along the world axis that comes closest to the direction on screen.
        const quarter = Math.round(this.view.yaw / (Math.PI / 2)) * (Math.PI / 2);
        const [c, s] = [Math.round(Math.cos(quarter)), Math.round(Math.sin(quarter))];
        if (store.item) this.tools.nudge((right * c + down * s) * step, (-right * s + down * c) * step);
        else this.view.slide(-right * 60, -down * 60);
      };
      const list: Record<string, () => void> = {
        Enter: () => this.tools.finish(),
        Backspace: () => (this.tools.mode.type === "draw" ? this.tools.back() : this.tools.remove()),
        Delete: () => this.tools.remove(),
        r: () => this.tools.turn(e.shiftKey ? -15 : 15),
        m: () => turnRound(mirrorShape, mirrorPlace),
        n: () => newVariant(this.tools),
        f: () => this.view.frame(store.selected),
        t: () => this.toggleTop(),
        g: () => store.set({ snap: { ...store.settings.snap, grid: !store.settings.snap.grid } }),
        "/": () => { if (small.matches) { this.sheet = "kits"; this.update(); } this.gallery.focusSearch(); },
        "?": () => this.help(),
        "+": () => this.view.zoom(0.85),
        "-": () => this.view.zoom(1.18),
        ArrowLeft: () => nudge(-1, 0),
        ArrowRight: () => nudge(1, 0),
        ArrowUp: () => nudge(0, -1),
        ArrowDown: () => nudge(0, 1),
      };
      if (key === "w" && e.shiftKey) return act(() => this.startWalk());
      if (Object.hasOwn(list, key)) act(list[key]);
    });
  }

  async start(): Promise<void> {
    chooseLook(store.settings.look);
    void this.fetchModels();
    const { loaded, raw, damaged, kept } = store.open();
    if (loaded && store.wasBuilding()) {
      this.unfinished = true;
      this.view.hold(loaded.project);
    }
    store.building(true);
    this.view.sync(store.project);
    if (!this.view.progress) this.built();
    if (damaged) {
      const text = !kept ? t("unreadLost") : loaded ? t("unreadPart", { n: loaded.skipped }) : t("unreadFound");
      this.toast(text, { label: t("saveFile"), go: () => this.saveUnread(raw) });
    }
    if (loaded) this.report({ ...loaded, skipped: 0 });
    if (!(await this.openLink()) && store.project.items.length) this.view.frame(null, false);
    store.notify();
    await desk?.begin({
      toast: (text) => this.toast(text),
      show: (project, message) => this.take(project, message),
      settle: (go) => {
        this.walk.end();
        this.workshop.settle(go);
      },
    });
  }
}

try {
  const editor = new Editor();
  void editor.start().then(async () => {
    if (!import.meta.env.DEV) return;
    // Pictures for checking the work: ?file=/hb/town.scallion&eye=x,y,z&to=x,y,z&bare
    const ask = new URLSearchParams(location.search);
    const file = ask.get("file");
    if (ask.has("bare")) document.body.classList.add("bare");
    if (file) await editor.openFrom(file, ask);
  });
  // For trying things out in the console while developing.
  if (import.meta.env.DEV) Object.assign(window, { scallion: editor });
} catch (e) {
  console.error(e);
  app.replaceChildren(h("p", { class: "fatal", role: "alert", text: t("webgl") }));
}
// The window of the desktop program stays hidden until there is something to see.
void desk?.show();

// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The workshop: the rules of a kit as text, checked and drawn while typing.

import { ScallionError, validateKit } from "../../src/index.ts";
import type { Kit, Problem } from "../../src/index.ts";
import { ask, button, h, icon, iconButton } from "./dom.ts";
import { fileName, saveAs } from "./exporting.ts";
import { loc, t } from "./i18n.ts";
import { locate, pretty, scan } from "./json.ts";
import { kitName } from "./panels.ts";
import { allKits, findKit, freeKitId, isBuiltin, MAX_OWN_KITS, ready } from "./project.ts";
import { store } from "./store.ts";
import { problemLine, problemText } from "./problems.ts";
import { drawKit } from "./thumbs.ts";
import { explain } from "./warnings.ts";

const MAX_TEXT = 500_000;

export class Workshop {
  readonly root = h("dialog", { class: "workshop", "aria-labelledby": "ws-title" });
  toast: (text: string) => void = () => {};
  private kit: Kit | null = null;
  /** The kit as last typed, if it is valid. */
  private draft: Kit | null = null;
  private problems: Problem[] = [];
  private seed = 7;
  private turn = 0;
  private timer = 0;
  private readonly text = h("textarea", { spellcheck: "false", autocomplete: "off", autocapitalize: "off", wrap: "off", "aria-describedby": "ws-status" });
  private readonly status = h("div", { class: "ws-status", id: "ws-status", role: "status" });
  private readonly canvas = h("canvas", { width: "880", height: "620", role: "img" });
  private readonly bar = h("div", { class: "ws-bar" });
  private readonly note = h("p", { class: "hint" });

  constructor() {
    this.text.addEventListener("input", () => {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.check(), 220);
    });
    this.text.addEventListener("keydown", (e) => {
      // Tab moves on as everywhere else; Ctrl+Enter applies.
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this.apply();
      }
    });
    this.root.addEventListener("cancel", (e) => {
      e.preventDefault();
      this.leave(() => this.root.close());
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!e.buttons) return;
      this.turn -= e.movementX * 0.01;
      this.draw();
    });
  }

  open(kit?: Kit): void {
    this.kit = kit ?? this.kit ?? allKits(store.project)[0];
    this.build();
    this.load();
    if (!this.root.open) this.root.showModal();
  }

  private get dirty(): boolean {
    return this.kit !== null && !isBuiltin(this.kit.id) && this.text.value !== pretty(this.kit);
  }

  /** Close the workshop if it is open, after asking if typed text would be lost. */
  settle(go: () => void): void {
    if (!this.root.open) return go();
    this.leave(() => {
      this.root.close();
      go();
    });
  }

  /** Continue, after asking if typed text would be lost. */
  private leave(go: () => void): void {
    if (!this.dirty) return go();
    ask(t("wsUnsaved"), t("wsUnsavedText"), t("wsKeep"), t("wsDiscard"), go);
  }

  private build(): void {
    const own = !!this.kit && !isBuiltin(this.kit.id);
    const kits = allKits(store.project);
    const select = h(
      "select",
      {
        "aria-label": t("wsKit"),
        onchange: () => {
          const next = findKit(store.project, select.value);
          select.value = this.kit?.id ?? "";
          this.leave(() => {
            this.kit = next ?? this.kit;
            this.build();
            this.load();
          });
        },
      },
      ...(["own", "builtin"] as const).map((group) => {
        const list = kits.filter((k) => isBuiltin(k.id) === (group === "builtin"));
        return list.length ? h("optgroup", { label: t(group === "own" ? "familyOwn" : "kits") }, ...list.map((k) => h("option", { value: k.id, text: kitName(k) }))) : null;
      }),
    );
    select.value = this.kit?.id ?? "";
    const upload = h("input", { type: "file", accept: ".json,application/json", class: "visually-hidden", tabindex: "-1", "aria-hidden": "true", onchange: () => { const f = upload.files?.[0]; if (f) void this.upload(f); upload.value = ""; } });
    this.bar.replaceChildren(
      select,
      button(t("wsCopy"), { class: own ? "" : "primary", onclick: () => this.copy() }, "copy"),
      button(t("wsUpload"), { onclick: () => upload.click() }),
      button(t("wsDownload"), { onclick: () => this.save() }),
      ...(own ? [button(t("wsDelete"), { class: "danger", onclick: () => this.remove() }, "trash")] : []),
      upload,
    );
    this.note.textContent = own ? t("wsIntro") : t("wsBuiltin");
    this.text.readOnly = !own;
    this.text.setAttribute("aria-label", t("wsText"));
    this.canvas.setAttribute("aria-label", t("wsPreview"));
    this.root.replaceChildren(
      h("header", { class: "ws-head" }, h("h2", { id: "ws-title", text: t("wsTitle") }), iconButton(t("close"), "close", { onclick: () => this.leave(() => this.root.close()) })),
      this.bar,
      this.note,
      h(
        "div",
        { class: "ws-main" },
        h("div", { class: "ws-text" }, this.text),
        h("div", { class: "ws-side" }, h("div", { class: "ws-preview" }, this.canvas, iconButton(t("wsNewSeed"), "dice", { onclick: () => { this.seed = Math.floor(Math.random() * 1e6); this.draw(); } })), this.status, h("p", { class: "hint", text: t("wsReference") })),
      ),
      ...(own ? [h("footer", { class: "ws-foot" }, button(t("wsApply"), { class: "primary", onclick: () => this.apply() }, "check"))] : []),
    );
  }

  private load(): void {
    this.text.value = this.kit ? pretty(this.kit) : "";
    this.text.scrollTop = 0;
    this.check();
  }

  private check(): void {
    clearTimeout(this.timer);
    const { places, error } = scan(this.text.value.slice(0, MAX_TEXT));
    this.draft = null;
    this.problems = [];
    if (error !== null) {
      const before = this.text.value.slice(0, error).split("\n");
      this.showProblems([{ path: `${before.length}:${before.at(-1)!.length + 1}`, message: t("wsSyntax") }], () => error);
      return;
    }
    const result = validateKit(JSON.parse(this.text.value));
    if (!result.ok) {
      this.showProblems(result.errors, (path) => locate(places, path));
      return;
    }
    const other = findKit(store.project, result.value.id);
    if (other && other.id !== this.kit?.id) {
      this.showProblems([{ path: "id", message: t("wsSameId", { id: other.id }) }], (path) => locate(places, path));
      return;
    }
    this.draft = result.value;
    this.draw();
  }

  private showProblems(problems: Problem[], place: (path: string) => number): void {
    this.problems = problems;
    this.status.replaceChildren(
      h("p", { class: "bad" }, icon("warning"), h("span", { text: t("wsErrors", { n: problems.length }) })),
      h(
        "ul",
        {},
        ...problems.map((p) => {
          const { text, detail } = problemText(p);
          return h("li", {}, h("button", { type: "button", title: p.message, onclick: () => this.jump(place(p.path)) }, p.path && h("code", { text: p.path }), h("span", { text }), detail && h("code", { text: detail })));
        }),
      ),
    );
  }

  private jump(offset: number): void {
    const line = this.text.value.slice(0, offset).split("\n").length - 1;
    const end = this.text.value.indexOf("\n", offset);
    this.text.focus();
    this.text.setSelectionRange(offset, end < 0 ? this.text.value.length : end);
    const height = Number.parseFloat(getComputedStyle(this.text).lineHeight) || 20;
    this.text.scrollTop = Math.max(0, line * height - this.text.clientHeight / 3);
  }

  /** Draw the picture again, because kits look different now. */
  redraw(): void {
    if (this.root.open && !this.problems.length) this.draw();
  }

  private draw(): void {
    if (!this.draft) return;
    try {
      const layout = drawKit(this.canvas, this.draft, { seed: this.seed, turn: this.turn });
      const notes = explain(layout);
      this.status.replaceChildren(
        h("p", { class: "good" }, icon("check"), h("span", { text: t("wsOk", { parts: layout.stats.instances }) })),
        ...(notes.length ? [h("ul", { class: "plain" }, ...notes.map((n) => h("li", {}, h("span", { text: n.text }), h("code", { text: n.detail }))))] : []),
      );
    } catch (e) {
      if (!(e instanceof ScallionError)) throw e;
      this.showProblems(e.errors.length ? e.errors : [{ path: "", message: e.message }], () => 0);
    }
  }

  /** Take over what was typed. */
  private apply(confirmed = false): void {
    this.check();
    const old = this.kit;
    let next = this.draft;
    if (!next || !old || isBuiltin(old.id) || this.problems.length) return;
    // Pieces keep their shape, and a line cannot become an area.
    const { shape } = next;
    const lost = store.project.items.filter((i) => i.kit === old.id && i.shape.type !== shape).length;
    if (lost && !confirmed) return ask(t("wsReshape"), t("wsReshapeText", { n: lost }), t("cancel"), t("wsReshapeGo"), () => this.apply(true));
    const done = lost ? t("wsAppliedLess", { n: lost }) : t("wsApplied");
    let message = done;
    // A changed result needs a new version, or games could not tell the kits apart.
    if (ready(next).hash !== ready(old).hash && next.version === old.version) {
      const [a, b, c] = next.version.split(".").map(Number);
      const version = `${a}.${b}.${c + 1}`;
      next = { ...next, version };
      message = `${done} ${t("wsVersion", { v: version })}`;
    }
    const kit = next;
    store.update((p) => ({ ...p, kits: p.kits.map((k) => (k.id === old.id ? kit : k)), items: p.items.filter((i) => i.kit !== old.id || i.shape.type === kit.shape).map((i) => (i.kit === old.id ? { ...i, kit: kit.id } : i)) }));
    this.kit = kit;
    const top = this.text.scrollTop;
    this.build();
    this.load();
    this.text.scrollTop = top;
    this.toast(message);
  }

  private add(kit: Kit): void {
    if (store.project.kits.length >= MAX_OWN_KITS) return this.toast(t("tooManyKits", { n: MAX_OWN_KITS }));
    store.update((p) => ({ ...p, kits: [...p.kits, kit] }));
    this.kit = kit;
    this.build();
    this.load();
  }

  private copy(): void {
    // Copy what is on screen, so that unsaved changes are not lost.
    const from = this.draft ?? this.kit;
    if (!from) return;
    const de = from.name.de ?? from.name.en;
    this.add({ ...from, id: freeKitId(store.project, from.id), version: "0.0.1", name: { en: `${from.name.en} (copy)`, de: `${de} (Kopie)` } });
    // Start at the name and the first settings, not at the closing brackets.
    this.text.setSelectionRange(0, 0);
    this.text.focus({ preventScroll: true });
    this.text.scrollTop = this.text.scrollLeft = 0;
  }

  private save(): void {
    const kit = this.draft ?? this.kit;
    if (kit) saveAs("kit", `${fileName(kit.id)}.kit.json`, `${pretty(kit)}\n`).catch((e: unknown) => this.toast(t("exportFailed", { why: e instanceof Error ? e.message : String(e) })));
  }

  private async upload(file: File): Promise<void> {
    if (file.size > MAX_TEXT) return this.toast(t("bigFile"));
    let value: unknown;
    try {
      value = JSON.parse(await file.text());
    } catch {
      return this.toast(t("badFile"));
    }
    const result = validateKit(value);
    if (!result.ok) return this.toast(t("exportFailed", { why: result.errors.slice(0, 2).map(problemLine).join(" ") }));
    const kit = result.value;
    this.leave(() => this.add(findKit(store.project, kit.id) ? { ...kit, id: freeKitId(store.project, kit.id) } : kit));
  }

  private remove(): void {
    const kit = this.kit;
    if (!kit) return;
    const used = store.project.items.filter((i) => i.kit === kit.id).length;
    if (used) return this.toast(t("wsDeleteUsed", { n: used }));
    store.update((p) => ({ ...p, kits: p.kits.filter((k) => k.id !== kit.id) }));
    this.toast(`${loc(kit.name)}: ${t("remove")}.`);
    this.kit = allKits(store.project)[0];
    this.build();
    this.load();
  }
}

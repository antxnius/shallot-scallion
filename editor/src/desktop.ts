// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The editor inside the desktop program: files through the dialogs of Windows, the title of the
// window, and the question before something is lost. Only loaded there; the page in a browser does
// not contain any of this.

import { Channel, invoke } from "@tauri-apps/api/core";
import "./desktop.css";
import { Documents } from "./documents.ts";
import type { FileInfo } from "./documents.ts";
import { button, commitField, h, iconButton } from "./dom.ts";
import { setDelivery } from "./exporting.ts";
import type { FileKind, Make } from "./exporting.ts";
import { language, setApp, t } from "./i18n.ts";
import type { Key } from "./i18n.ts";
import { fromFile, MAX_FILE, projectText, toFile } from "./project.ts";
import type { Loaded, Project } from "./project.ts";
import { store } from "./store.ts";

type Opened = FileInfo & { text: string; missed: string[] };
/** How long the start waits for the file that was used last. It may be on a drive that does not answer. */
const LOOKUP = 1500;

type Begun = { name: string; materials: string | null };
type Trouble = "tooLarge" | "notAProject" | "notFound" | "noAccess" | "diskFull" | "changedElsewhere" | "busy" | "failed";

/** What the desktop program needs from the editor. */
export type Page = {
  toast(text: string): void;
  /** Show a project that was read from a file. */
  show(loaded: Loaded, message: string): void;
  /** End what is open on top of the project, after asking if something typed would be lost. */
  settle(go: () => void): void;
};

const TROUBLE: Record<Trouble, Key> = { tooLarge: "bigFile", notAProject: "badFile", notFound: "fileGone", noAccess: "fileDenied", diskFull: "diskFull", changedElsewhere: "askChangedText", busy: "dialogOpen", failed: "fileFailed" };

const words = (e: unknown): string => t(TROUBLE[e as Trouble] ?? "fileFailed");

/** The program refused: the reason in plain words. */
class Refused extends Error {
  readonly why: unknown;
  constructor(message: string, why?: unknown) {
    super(message);
    this.why = why;
  }
}

const call = async <T>(command: string, data?: Record<string, unknown>): Promise<T> => {
  try {
    return await invoke<T>(command, data);
  } catch (e) {
    throw new Refused(words(e), e);
  }
};

const bytes = (data: string | Uint8Array): Uint8Array => (typeof data === "string" ? new TextEncoder().encode(data) : data);

async function deliver(kind: FileKind, name: string, make: Make): Promise<string[] | null> {
  const place = await call<Begun | null>("begin_export", { kind, name });
  if (!place) return null;
  return desktop.writing(() => hand(place, make));
}

async function hand(place: Begun, make: Make): Promise<string[]> {
  const made = make(place.materials ?? undefined);
  const write = async (data: string | Uint8Array, part: string): Promise<void> => {
    try {
      await invoke("write_export", bytes(data), { headers: { part } });
    } catch (e) {
      throw new Refused(words(e));
    }
  };
  if (made.materials !== undefined && place.materials) await write(made.materials, "materials");
  await write(made.data, "file");
  // The casing has no place for a third file yet.
  if (made.plain) desktop.note(t("exportedPlain"));
  return made.materials !== undefined && place.materials ? [place.name, place.materials] : [place.name];
}

class Desktop {
  /** Null until the editor is ready, and for good if it could not start. */
  private page: Page | null = null;
  private documents!: Documents;
  private version = "";
  private reported = "";
  /** Something with files is going on. */
  private busy = false;
  /** A question is open. */
  private asking = false;
  private waiting: (() => void)[] = [];
  /** Exports that are being written, and whether they worked. */
  private readonly exports = new Set<Promise<boolean>>();
  /** The search for the file that was used last. */
  private lookup: Promise<unknown> = Promise.resolve();

  /** Connect the page. Called once, when the editor is ready. */
  async begin(page: Page): Promise<void> {
    this.page = page;
    this.documents = new Documents(store.project, store.owned);
    const first = store.project;
    store.subscribe(() => {
      this.documents.follow(store.project);
      this.report();
    });
    this.report();
    // Is this still what is in the file that was used last? Then saving goes there again, and there is
    // nothing to ask before another file is opened.
    this.lookup = Promise.race([this.findAgain(first), new Promise((go) => setTimeout(go, LOOKUP))]);
    await this.openWaiting(page);
  }

  /** Show the window. Also needed if the editor could not start, so that its message can be seen. */
  async show(): Promise<void> {
    const news = new Channel<"open" | "close">();
    news.onmessage = (what) => {
      if (!this.page) {
        // What was double-clicked is opened as soon as the editor is ready.
        if (what === "close") void invoke("closing", { answer: "quit" });
      } else if (what === "open") void this.openWaiting(this.page);
      else void this.close(this.page);
    };
    this.version = await invoke<string>("start", { news });
  }

  /** The window stays open until this is done. */
  async writing<T>(go: () => Promise<T>): Promise<T> {
    const work = go();
    const end = work.then(
      () => true,
      () => false,
    );
    this.exports.add(end);
    try {
      return await work;
    } finally {
      this.exports.delete(end);
    }
  }

  note(text: string): void {
    this.toast(text);
  }

  private toast(text: string): void {
    this.page?.toast(text);
  }

  /** Another project was put in place of the current one. */
  replaced(project: Project, own: boolean): void {
    this.documents.begin(project, own);
  }

  private report(): void {
    const name = store.project.name.trim() || this.documents.doc.name || (store.project.items.length ? t("unnamed") : "");
    const state = { name, changed: this.documents.changed(store.project), lang: language(), file: this.documents.doc.file };
    const key = JSON.stringify(state);
    if (key === this.reported) return;
    this.reported = key;
    void invoke("report", state);
  }

  // -------------------------------------------------------------------------------------------
  // Files

  private take(opened: Opened): boolean {
    try {
      if (opened.text.length > MAX_FILE) throw new Refused(t("bigFile"));
      const loaded = fromFile(JSON.parse(opened.text));
      this.page?.show(loaded, t("loaded"));
      // If parts are missing, saving must not take them out of the file: ask for a new one then.
      if (!loaded.skipped) this.documents.begin(loaded.project, false, opened);
      this.report();
      return true;
    } catch (e) {
      this.toast(e instanceof Refused ? e.message : t("badFile"));
      return false;
    }
  }

  /** Run one thing with files at a time and put problems into words. */
  private async once(go: () => Promise<boolean>): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    try {
      return await go();
    } catch (e) {
      this.toast(e instanceof Refused ? e.message : t("fileFailed"));
      return false;
    } finally {
      this.busy = false;
      this.settled();
    }
  }

  /** Wait until no question is open and no file is being read or written. */
  private async quiet(): Promise<void> {
    while (this.busy || this.asking) await new Promise<void>((go) => this.waiting.push(go));
  }

  private settled(): void {
    if (!this.busy && !this.asking) for (const go of this.waiting.splice(0)) go();
  }

  open(): void {
    this.leave(
      () =>
        void this.once(async () => {
          const opened = await call<Opened | null>("open_project");
          return opened !== null && this.take(opened);
        }),
    );
  }

  /** Open what was double-clicked, if anything was. */
  private async openWaiting(page: Page): Promise<void> {
    let opened: Opened | null;
    // Another question may be open. The file then waits for the answer.
    await this.lookup;
    await this.quiet();
    const { stamp } = this.documents;
    try {
      opened = await call<Opened | null>("take_pending");
    } catch (e) {
      page.toast(e instanceof Refused ? e.message : t("fileFailed"));
      return;
    }
    if (!opened) return;
    const { file } = opened;
    if (opened.missed.length) page.toast(t("filesMissed", { names: opened.missed.join(", ") }));
    await this.quiet();
    page.settle(() =>
      this.leave(() => {
        // If the answer was to save into this very file, what was read before is the old version.
        if (!this.documents.writtenSince(file, stamp)) this.take(opened);
      }),
    );
  }

  private async findAgain(first: Project): Promise<void> {
    if (!first.items.length) return;
    const { doc } = this.documents;
    const last = await invoke<Opened | null>("last_project").catch(() => null);
    if (!last || doc !== this.documents.doc || doc.file !== null || last.text.length > MAX_FILE) return;
    try {
      const loaded = fromFile(JSON.parse(last.text));
      if (loaded.skipped || JSON.stringify(toFile(loaded.project)) !== JSON.stringify(toFile(first))) return;
    } catch {
      return;
    }
    this.documents.saved(doc, first, last);
    this.report();
  }

  /** Save the project. Returns false if it is not in a file now. */
  save(as = false): Promise<boolean> {
    commitField();
    return this.once(async () => {
      const { project } = store;
      const { doc } = this.documents;
      const text = projectText(project);
      if (text === null) throw new Refused(t("bigFile"));
      const name = project.name.trim() || doc.name || t("unnamed");
      const write = (file: number | null, stamp: string | null): Promise<FileInfo | null> => call("save_project", { file, stamp, name, text });
      const saved = await write(as ? null : doc.file, this.documents.stamp).catch(async (e: unknown) => {
        if (!(e instanceof Refused) || e.why !== "changedElsewhere") throw e;
        const answer = await this.askChanged(doc.name || name);
        return answer === "stay" ? null : write(answer === "as" ? null : doc.file, null);
      });
      if (!saved) return false;
      this.documents.saved(doc, project, saved);
      this.toast(t("exported", { name: saved.name }));
      this.report();
      return true;
    });
  }

  // -------------------------------------------------------------------------------------------
  // Before something is lost

  /** Go on, after asking if the project has changes that are in no file. */
  leave(go: () => void): void {
    commitField();
    if (!this.documents.changed(store.project)) return go();
    this.ask(t("askSaveOpen"), go);
  }

  private ask(text: string, go: () => void, stay: () => void = () => {}): void {
    const save = (): void => void this.save().then((done) => (done ? go() : stay()));
    const name = store.project.name.trim() || this.documents.doc.name || t("unnamed");
    this.question(t("askSave", { name }), text, [t("saveFile"), save], [t("askDiscard"), go], stay);
  }

  /** The file was changed by somebody else. What should happen to it? */
  private askChanged(name: string): Promise<"as" | "over" | "stay"> {
    return new Promise((answer) => this.question(t("askChanged", { name }), t("askChangedText"), [t("saveFileAs"), () => answer("as")], [t("askOverwrite"), () => answer("over")], () => answer("stay")));
  }

  /** A question with a safe answer, a risky one and a way back. Only one can be open. */
  private question(title: string, text: string, safe: [string, () => void], risky: [string, () => void], stay: () => void): void {
    if (this.asking) return stay();
    this.asking = true;
    let then = stay;
    const choose = (next: () => void) => (): void => {
      then = next;
      dialog.close();
    };
    const dialog = h(
      "dialog",
      { class: "ask leaving", "aria-labelledby": "leaving-title" },
      h("h2", { id: "leaving-title", text: title }),
      h("p", { text }),
      h("div", { class: "actions" }, button(safe[0], { class: "primary", autofocus: true, onclick: choose(safe[1]) }), button(risky[0], { class: "danger", onclick: choose(risky[1]) }), button(t("cancel"), { onclick: () => dialog.close() })),
    );
    dialog.addEventListener("close", () => {
      dialog.remove();
      this.asking = false;
      then();
      this.settled();
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  /** The user wants to close the window. */
  private async close(page: Page): Promise<void> {
    const stay = (): void => void invoke("closing", { answer: "stay" });
    await invoke("closing", { answer: "heard" });
    if (this.exports.size) {
      this.toast(t("closeWaits"));
      const worked = await Promise.all(this.exports);
      // The message about what went wrong has to be seen.
      if (worked.includes(false)) return stay();
    }
    let decided = false;
    const quit = (): void => {
      store.leave();
      void invoke("closing", { answer: "quit" });
    };
    commitField();
    page.settle(() => {
      decided = true;
      if (this.documents.changed(store.project)) this.ask(t("askSaveClose"), quit, stay);
      else quit();
    });
    // Another question is open now. The next click on the cross starts anew.
    if (!decided) stay();
  }

  // -------------------------------------------------------------------------------------------
  // About

  /** The part of the help that only the program has. */
  about(): HTMLElement {
    const link = (label: Key, to: string): HTMLElement => button(t(label), { onclick: () => void invoke("open_link", { link: to }).catch(() => this.toast(t("linkFailed"))) });
    return h(
      "section",
      { class: "about" },
      h("h3", { text: t("about") }),
      h("p", { text: t("aboutText", { version: this.version }) }),
      h("div", { class: "actions" }, link("aboutSource", "source"), link("aboutShallot", "shallot"), button(t("aboutLicences"), { onclick: () => void this.licences() })),
    );
  }

  private async licences(): Promise<void> {
    const read = async (file: string): Promise<string> => (await fetch(file)).text();
    const text = (await Promise.all([read("./LICENSE"), read("./THIRD-PARTY-LICENSES.txt")]).catch(() => [t("fileFailed")])).join(`\n\n${"=".repeat(80)}\n\n`);
    const dialog = h("dialog", { class: "licences", "aria-labelledby": "licences-title" }, h("header", { class: "ws-head" }, h("h2", { id: "licences-title", text: t("aboutLicences") }), iconButton(t("close"), "close", { autofocus: true, onclick: () => dialog.close() })), h("pre", { tabindex: "0", text }));
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }
}

setApp();
setDelivery(deliver);
// The menu of the web view offers things like "Reload". Where text can be typed, it helps with pasting.
if (!import.meta.env.DEV) {
  addEventListener("contextmenu", (e) => {
    if (!(e.target as Element).closest?.("input:not([type=range]):not([type=checkbox]), textarea, pre")) e.preventDefault();
  });
}

export const desktop = new Desktop();
export type { Desktop };

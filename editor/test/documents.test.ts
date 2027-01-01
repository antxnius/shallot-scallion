// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Files and codes, as the desktop program uses them. Run: node --test editor/test/documents.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { demoProject as yard } from "../src/demo.ts";
import { Documents } from "../src/documents.ts";
import { setApp, setLanguage, t } from "../src/i18n.ts";
import { emptyProject, fragmentIn, fromFile, fromFragment, MAX_FILE, projectText, toFile, toFragment } from "../src/project.ts";
import type { Project } from "../src/project.ts";
import { Store } from "../src/store.ts";

/** The sample yard, as it comes out of a file. */
const demoProject = (name: string): Project => fromFile(toFile(yard(name))).project;

const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

test("only work that is in no file counts as changed", () => {
  const empty = emptyProject();
  const files = new Documents(empty, true);
  assert.equal(files.changed(empty), false, "an empty meadow");
  const demo = demoProject("a");
  files.begin(demo, false);
  assert.equal(files.changed(demo), false, "the sample yard");
  const mine = { ...demo, name: "b" };
  files.follow(mine);
  assert.equal(files.changed(mine), true, "a changed sample yard");
  files.saved(files.doc, mine, { file: 1, name: "b.scallion", stamp: "x" });
  assert.equal(files.changed(mine), false, "saved");
  assert.equal(files.doc.name, "b");
  const cleared = { ...mine, items: [] };
  files.follow(cleared);
  assert.equal(files.changed(cleared), true, "everything deleted from a saved project");
});

test("undo past opening a file does not save into that file", async () => {
  const store = new Store();
  store.replace(demoProject("first"), true);
  const files = new Documents(store.project, true);
  store.subscribe(() => files.follow(store.project));
  store.update((p) => ({ ...p, name: "first, changed" }));
  await settle();
  files.saved(files.doc, store.project, { file: 1, name: "first.scallion", stamp: "x" });
  store.update((p) => ({ ...p, name: "first, changed again" }));
  await settle();

  store.replace(demoProject("second"));
  files.begin(store.project, false, { file: 2, name: "second.scallion.json", stamp: "y" });
  await settle();
  assert.deepEqual([files.doc.file, files.doc.name, files.changed(store.project)], [2, "second", false]);
  store.update((p) => ({ ...p, name: "second, changed" }));
  await settle();
  assert.equal(files.doc.file, 2);

  store.undo();
  store.undo();
  await settle();
  assert.equal(store.project.name, "first, changed again");
  assert.deepEqual([files.doc.file, files.changed(store.project)], [1, true]);
  store.undo();
  await settle();
  assert.equal(files.changed(store.project), false, "back at what was saved");
  store.redo();
  store.redo();
  await settle();
  assert.deepEqual([files.doc.file, files.changed(store.project)], [2, false]);
});

test("a file that was saved after it was read is known to be newer", () => {
  const project = demoProject("a");
  const files = new Documents(project, false);
  files.begin(project, false, { file: 1, name: "a.scallion", stamp: "old" });
  const { stamp } = files;
  assert.equal(files.writtenSince(1, stamp), false);
  files.saved(files.doc, project, { file: 1, name: "a.scallion", stamp: "new" });
  assert.equal(files.writtenSince(1, stamp), true);
  assert.equal(files.writtenSince(2, stamp), false, "another file");
});

test("the last known content belongs to the file, also after undo", async () => {
  const store = new Store();
  store.replace(demoProject("a"));
  const files = new Documents(store.project, false);
  assert.equal(files.stamp, null);
  store.subscribe(() => files.follow(store.project));
  files.begin(store.project, false, { file: 1, name: "a.scallion", stamp: "read" });
  store.replace(demoProject("b"));
  files.begin(store.project, false, { file: 2, name: "b.scallion", stamp: "other" });
  assert.equal(files.stamp, "other");
  store.replace(demoProject("a"));
  files.begin(store.project, false, { file: 1, name: "a.scallion", stamp: "read" });
  files.saved(files.doc, store.project, { file: 1, name: "a.scallion", stamp: "written" });
  store.undo();
  await settle();
  assert.equal(files.stamp, "other");
  store.undo();
  await settle();
  assert.equal(files.stamp, "written", "the older document knows what was written since");
});

test("a project file can be read again, also a large one", () => {
  const demo = demoProject("a");
  const text = projectText(demo)!;
  assert.ok(text.includes("\n"));
  assert.deepEqual(toFile(fromFile(JSON.parse(text)).project), toFile(demo));
  const large = { ...demo, items: Array.from({ length: 24_000 }, () => demo.items[0]) };
  const packed = projectText(large);
  assert.ok(packed === null || packed.length <= MAX_FILE);
  assert.equal(projectText({ ...demo, items: Array.from({ length: 60_000 }, () => demo.items[0]) }), null);
});

test("a pasted link, a bare code and a broken line give the same project", async () => {
  const demo = demoProject("a");
  const code = await toFragment(demo);
  const wrapped = `Look:\nhttps://example.org/editor/${code.slice(0, 70)}\n${code.slice(70)}\n`;
  for (const text of [code, `https://example.org/editor/${code}`, wrapped]) {
    const loaded = await fromFragment(fragmentIn(text)!);
    assert.deepEqual(toFile(loaded!.project), toFile(demo));
  }
  assert.equal(fragmentIn("AbC123"), null);
});

test("the desktop program does not talk about the browser", () => {
  // Only the attribute for the language is set there.
  Object.assign(globalThis, { document: { documentElement: {} } });
  setLanguage("en");
  assert.match(t("autosave"), /browser/);
  setApp();
  for (const lang of ["de", "en"] as const) {
    setLanguage(lang);
    for (const key of ["autosave", "notSaved", "notKept", "unreadLost", "webgl", "slowGraphics", "slowGraphicsHelp"] as const) assert.doesNotMatch(t(key), /browser/i, key);
  }
});

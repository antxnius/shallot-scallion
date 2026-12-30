// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Collects the licences of everything from others that ships with Scallion. Vite calls it while
// building and writes THIRD-PARTY-LICENSES.txt next to the page. Fails if a licence is missing.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const tidy = (text) => text.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n").replace(/[ \t]+$/gm, "").trim();

/** The licence texts in a folder, by file name. */
function textsIn(folder) {
  const files = readdirSync(folder, { withFileTypes: true }).filter((f) => f.isFile() && /^(licen[cs]e|copying|copyright|notice|unlicense)/i.test(f.name) && !/\.(rs|js|ts|toml|json)$/i.test(f.name));
  return files.map((f) => tidy(readFileSync(join(folder, f.name), "utf8"))).filter((t) => t.length > 0);
}

/** npm packages by folder, as they were bundled into the page. */
export function npmPackages(folders) {
  return folders.map((folder) => {
    const info = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    const texts = textsIn(folder);
    if (!texts.length) throw new Error(`no licence text for ${info.name}`);
    return { name: info.name, version: info.version, licence: info.license, link: info.homepage ?? "", texts };
  });
}

/** The Rust crates that end up in the program, without tools that only run while building. */
export function rustCrates() {
  const run = (command, args) => execFileSync(command, args, { cwd: join(root, "src-tauri"), encoding: "utf8", maxBuffer: 1 << 28, windowsHide: true });
  const meta = JSON.parse(run("cargo", ["metadata", "--format-version", "1", "--locked", "--filter-platform", "x86_64-pc-windows-msvc"]));
  const packages = new Map(meta.packages.map((p) => [p.id, p]));
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  const found = new Set();
  const visit = (id) => {
    if (found.has(id) || packages.get(id).targets.some((t) => t.kind.includes("proc-macro"))) return;
    found.add(id);
    for (const dep of nodes.get(id).deps) if (dep.dep_kinds.some((k) => k.kind === null)) visit(dep.pkg);
  };
  visit(meta.resolve.root);
  found.delete(meta.resolve.root);

  const list = [...found].map((id) => {
    const p = packages.get(id);
    const folder = join(p.manifest_path, "..");
    const texts = textsIn(folder);
    if (p.license_file && !texts.length) texts.push(tidy(readFileSync(join(folder, p.license_file), "utf8")));
    if (existsSync(join(folder, "LICENSES"))) texts.push(...readdirSync(join(folder, "LICENSES")).map((f) => tidy(readFileSync(join(folder, "LICENSES", f), "utf8"))));
    return { name: p.name, version: p.version, licence: p.license ?? "see the text", link: p.repository ?? "", authors: p.authors, texts };
  });

  // Some crates only name their licence. The Rust toolchain has the standard texts; else the text is
  // that of a crate from the same place, or of one with the same MPL, which names no owner.
  const complete = list.filter((c) => c.texts.length);
  const sysroot = run("rustc", ["--print", "sysroot"]).trim();
  const docs = join(sysroot, "share", "doc", "rust");
  const standard = (id) => {
    const file = join(docs, "licenses", `${id}.txt`);
    return existsSync(file) ? tidy(readFileSync(file, "utf8")) : null;
  };
  for (const crate of list) {
    if (crate.texts.length) continue;
    const ids = crate.licence.split(/\s+OR\s+|\s+AND\s+|\/|[()]/).map((s) => s.trim()).filter(Boolean);
    const text = ["MIT", "Apache-2.0", ...ids].filter((id) => ids.includes(id)).map(standard).find((t) => t !== null);
    const twin = text ? undefined : complete.find((c) => c.licence === crate.licence && (c.link === crate.link || c.licence === "MPL-2.0"));
    if (twin) {
      crate.texts.push(...twin.texts);
      continue;
    }
    if (!text) throw new Error(`no licence text for ${crate.name} (${crate.licence})`);
    crate.texts.push(crate.authors.length ? `Copyright (c) ${crate.authors.map((a) => a.replace(/\s*<.*>/, "")).join(", ")}\n\n${text}` : text);
  }
  if (list.some((c) => c.name === "webview2-com-sys")) {
    list.push({ name: "Microsoft WebView2 loader", version: "", licence: "BSD-3-Clause", link: "https://www.nuget.org/packages/Microsoft.Web.WebView2", texts: [tidy(readFileSync(join(root, "src-tauri", "notices", "webview2-loader.txt"), "utf8"))] });
  }
  const library = readFileSync(join(docs, "COPYRIGHT-library.html"), "utf8")
    .replace(/<head>[\s\S]*?<\/head>/, "")
    .replace(/<[^>]+>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#34;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
  list.push({ name: "Rust standard library", version: run("rustc", ["--version"]).split(" ")[1], licence: "MIT OR Apache-2.0", link: "https://github.com/rust-lang/rust", texts: [tidy(library).replace(/^[ \t]+/gm, "").replace(/\n{3,}/g, "\n\n")] });
  return list;
}

/** One text. Packages that come with the same licence text share it. */
export function noticesText(packages) {
  const groups = new Map();
  for (const p of [...packages].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    for (const text of new Set(p.texts)) {
      const key = text.replace(/\s+/g, " ");
      if (!groups.has(key)) groups.set(key, { text, names: [] });
      groups.get(key).names.push(`${p.name} ${p.version}`.trim() + ` (${p.licence})${p.link ? ` ${p.link}` : ""}`);
    }
  }
  const line = "-".repeat(80);
  const parts = [...groups.values()].map((g) => `${line}\n${[...new Set(g.names)].join("\n")}\n${line}\n\n${g.text}\n`);
  return `Scallion contains software from others. These are their licences.\n\n${parts.join("\n")}`;
}

if (basename(process.argv[1] ?? "") === "notices.mjs") process.stdout.write(noticesText([...npmPackages(process.argv.slice(2)), ...rustCrates()]));

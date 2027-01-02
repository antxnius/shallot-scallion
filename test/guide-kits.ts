// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The list of kits at the end of the guide for AI agents. It is made from the kits, never by hand; a
// test compares it. After a change to a kit: node test/guide-kits.ts

import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { Param } from "../src/core/index.ts";
import { builtinKits } from "../src/kits/index.ts";

/** Words always; limits and unit only where the name alone would be misunderstood. */
function setting(name: string, p: Param): string {
  if (p.type === "boolean") return `${name}?`;
  if (p.type === "choice") return `${name} ${p.options.map((o) => o.value).join("|")}`;
  const text = `${p.label?.en ?? ""} ${p.unit ?? ""}`;
  const per = /per 100 m²/.test(text) ? "/100m²" : /per square metre|\/m²/.test(text) ? "/m²" : "";
  if (per) return `${name} ${p.min}-${p.max}${per}`;
  return p.min === 0 && p.max === 1 && !p.unit ? `${name} 0-1` : name;
}

export const kitList = (): string =>
  ["line", "face", "area", "spot"]
    .map((shape) => `- ${shape}: ${builtinKits.filter((k) => k.shape === shape).map((k) => `**${k.id}** (${Object.entries(k.params ?? {}).map(([n, p]) => setting(n, p)).join(", ")})`).join("; ")}`)
    .join("\n");

/** The guide without its list, and the list. */
export function split(text: string): [string, string] {
  const at = text.indexOf("\n- line: **") + 1;
  if (!at) throw new Error("the guide has no list of kits");
  return [text.slice(0, at), text.slice(at).trimEnd()];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const file = new URL("../skills/scallion/SKILL.md", import.meta.url);
  writeFileSync(file, `${split(readFileSync(file, "utf8"))[0]}${kitList()}\n`);
}

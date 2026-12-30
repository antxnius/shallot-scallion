// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Parts list for spreadsheets.

import { cost } from "../core/query.ts";
import { prepareKit } from "../core/validate.ts";
import { asList, structureName } from "./geometry.ts";
import type { Structure } from "./geometry.ts";

export type CsvOptions = {
  /** Language of the labels. The headings are always English. */
  language?: "en" | "de";
  /** Default ",". Use ";" for spreadsheets with German settings; numbers then get a decimal comma. */
  separator?: "," | ";" | "\t";
};

/**
 * One row per kind of part, surface and resource of every structure.
 * Columns: structure, kind, id, name, amount, unit, length, height, width.
 */
export function toCsv(structures: Structure | readonly Structure[], options: CsvOptions = {}): string {
  const separator = options.separator ?? ",";
  const cell = (v: string | number): string => {
    if (typeof v === "number") return separator === ";" ? String(v).replace(".", ",") : String(v);
    // A leading = + - @ would run as a formula in a spreadsheet; kits may come from strangers.
    const text = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /["\r\n,;\t]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const rows: (string | number)[][] = [["structure", "kind", "id", "name", "amount", "unit", "length", "height", "width"]];
  for (const s of asList(structures)) {
    const { kit } = prepareKit(s.kit);
    const label = options.language === "de" ? (s.name ?? kit.name.de ?? kit.name.en) : structureName(s);
    for (const p of s.layout.parts) {
      const name = kit.parts[p.part]?.name;
      rows.push([label, "part", p.part, (options.language === "de" && name?.de) || name?.en || p.part, p.count, "pcs", ...p.size]);
    }
    const total = cost(s.layout, kit);
    for (const [id, area] of Object.entries(total.surfaces)) rows.push([label, "surface", id, id, area, "m2", "", "", ""]);
    for (const [id, amount] of Object.entries(total.resources)) rows.push([label, "resource", id, id, amount, "", "", "", ""]);
  }
  return `${rows.map((r) => r.map(cell).join(separator)).join("\r\n")}\r\n`;
}

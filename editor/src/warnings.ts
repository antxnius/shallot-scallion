// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Warnings of the core in plain words.

import type { Layout, WarningCode } from "../../src/index.ts";
import { t } from "./i18n.ts";
import type { Key } from "./i18n.ts";

const WORDS: Record<WarningCode, Key> = {
  "degenerate-shape": "w_degenerate",
  "self-crossing": "w_crossing",
  "not-rectangular": "w_rectangular",
  stretch: "w_stretch",
  "skipped-part": "w_skipped",
  spacing: "w_spacing",
  "sharp-corner": "w_corner",
  "road-tight": "w_road",
  "road-turn": "w_turn",
  "road-many": "w_many",
  expression: "w_expression",
  "density-reduced": "w_density",
  "param-adjusted": "w_param",
  "opening-cut": "w_cut",
  "opening-overlap": "w_overlap",
  "opening-close": "w_close",
  "limit-instances": "w_limit",
  "limit-vertices": "w_limit",
  "limit-colliders": "w_limit",
  "limit-steps": "w_limit",
};

/** One sentence per kind of problem, with the technical details for those who want them. */
export function explain(layout: Layout): { text: string; detail: string }[] {
  const out = new Map<string, string[]>();
  for (const w of layout.warnings) {
    const text = t(WORDS[w.code]);
    const detail = `${w.node}: ${w.message}${w.count > 1 ? ` (${w.count} x)` : ""}`;
    const list = out.get(text);
    if (list) list.push(detail);
    else out.set(text, [detail]);
  }
  return [...out].map(([text, details]) => ({ text, detail: details.join("\n") }));
}

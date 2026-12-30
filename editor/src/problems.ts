// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Mistakes found by the core, in the language of the user.

import type { Problem, ProblemCode } from "../../src/index.ts";
import { language, t } from "./i18n.ts";
import type { Key } from "./i18n.ts";

const WORDS: Record<ProblemCode, Key> = {
  "not-object": "p_object",
  "not-list": "p_list",
  "not-number": "p_number",
  "not-boolean": "p_boolean",
  "not-text": "p_text",
  "unknown-field": "p_field",
  "bad-name": "p_name",
  "bad-option": "p_option",
  "bad-version": "p_version",
  "bad-expression": "p_expression",
  "unknown-variable": "p_variable",
  "unknown-part": "p_part",
  "out-of-range": "p_range",
  "too-few": "p_few",
  "too-many": "p_many",
  "too-long": "p_long",
  "too-large": "p_large",
  missing: "p_missing",
  duplicate: "p_duplicate",
};

/** One sentence for a mistake. The core speaks English; rare mistakes keep that text as a detail. */
export function problemText(p: Problem): { text: string; detail: string } {
  if (language() === "en") return { text: p.message, detail: "" };
  if (!p.code) return { text: t("p_other"), detail: p.message };
  // Only this one says more than its translation: what is wrong inside the expression.
  return { text: t(WORDS[p.code], p.values), detail: p.code === "bad-expression" ? p.message : "" };
}

export function problemLine(p: Problem): string {
  const { text, detail } = problemText(p);
  return `${p.path ? `${p.path}: ` : ""}${text}${detail ? ` (${detail})` : ""}`;
}

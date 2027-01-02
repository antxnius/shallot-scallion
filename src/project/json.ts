// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/** The value on one line, or null if that takes more than `room` characters. */
function flat(value: unknown, room: number): string | null {
  if (typeof value !== "object" || value === null) {
    const text = JSON.stringify(value) ?? "null";
    return text.length <= room ? text : null;
  }
  const list = Array.isArray(value);
  const parts: string[] = [];
  let left = room - 2;
  for (const [key, v] of list ? value.map((v) => ["", v] as const) : Object.entries(value).filter(([, v]) => v !== undefined)) {
    const name = list ? "" : `${JSON.stringify(key)}: `;
    const text = flat(v, left - name.length);
    if (text === null) return null;
    parts.push(name + text);
    left -= name.length + text.length + 2;
  }
  if (!parts.length) return list ? "[]" : "{}";
  const text = list ? `[${parts.join(", ")}]` : `{ ${parts.join(", ")} }`;
  return text.length <= room ? text : null;
}

/** Like JSON.stringify with two spaces, but short lists and objects stay on one line. */
export function pretty(value: unknown, indent = "", width = 100): string {
  const line = flat(value, width - indent.length);
  if (line !== null) return line;
  if (typeof value !== "object" || value === null) return JSON.stringify(value) ?? "null";
  const inner = `${indent}  `;
  if (Array.isArray(value)) return `[\n${value.map((v) => inner + pretty(v, inner, width)).join(",\n")}\n${indent}]`;
  const rows = Object.entries(value).filter(([, v]) => v !== undefined);
  return `{\n${rows.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${pretty(v, inner, width)}`).join(",\n")}\n${indent}}`;
}

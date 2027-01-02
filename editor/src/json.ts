// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Readable JSON text and finding places in it.

export { pretty } from "../../src/project/json.ts";

/** Start of every value by path ("root.children[2].spacing"), and where the text stops being JSON. */
export function scan(text: string): { places: Map<string, number>; error: number | null } {
  const places = new Map<string, number>();
  let at = 0;
  const blank = (): void => {
    while (/\s/.test(text[at] ?? "")) at++;
  };
  const fail = (): never => {
    throw new RangeError("not JSON");
  };
  const token = (pattern: RegExp): string => {
    pattern.lastIndex = at;
    const hit = pattern.exec(text);
    if (!hit) return fail();
    at = pattern.lastIndex;
    return hit[0];
  };
  const string = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
  const value = (path: string, depth: number): void => {
    if (depth > 200) fail();
    blank();
    places.set(path, at);
    const c = text[at];
    if (c === "{" || c === "[") {
      const end = c === "{" ? "}" : "]";
      at++;
      blank();
      if (text[at] === end) {
        at++;
        return;
      }
      for (let i = 0; ; i++) {
        blank();
        let next = `${path}[${i}]`;
        if (c === "{") {
          const key = JSON.parse(token(string)) as string;
          next = path ? `${path}.${key}` : key;
          blank();
          if (text[at] !== ":") fail();
          at++;
        }
        value(next, depth + 1);
        blank();
        if (text[at] === end) {
          at++;
          return;
        }
        if (text[at] !== ",") fail();
        at++;
      }
    }
    if (c === '"') token(string);
    else token(/true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y);
  };
  try {
    value("", 0);
    blank();
    if (at < text.length) fail();
    return { places, error: null };
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    return { places, error: at };
  }
}

/** Offset of a path, or of the nearest thing around it. */
export function locate(places: Map<string, number>, path: string): number {
  for (let p = path; ; ) {
    const hit = places.get(p);
    if (hit !== undefined) return hit;
    const cut = Math.max(p.lastIndexOf("."), p.lastIndexOf("["));
    if (cut < 0) return 0;
    p = p.slice(0, cut);
  }
}

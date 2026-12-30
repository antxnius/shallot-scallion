// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Small helpers to build the page. All text goes in as text nodes, never as HTML.

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/**
 * Create an element. Keys starting with "on" are listeners, "class" and "text" are shortcuts,
 * true sets an empty attribute, false, null and undefined leave the attribute out.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = String(value);
    else if (key === "text") el.textContent = String(value);
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2), value as EventListener);
    else if (key === "value") (el as unknown as { value: string }).value = String(value);
    else if (key === "checked") (el as unknown as { checked: boolean }).checked = Boolean(value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return el;
}

/** Ask before something is lost. The first button only closes the question. */
export function ask(title: string, text: string, keep: string, go: string, action: () => void): void {
  const dialog = h(
    "dialog",
    { class: "ask", "aria-labelledby": "ask-title" },
    h("h2", { id: "ask-title", text: title }),
    h("p", { text }),
    h("div", { class: "actions" }, button(keep, { class: "primary", autofocus: true, onclick: () => dialog.close() }), button(go, { class: "danger", onclick: () => { dialog.close(); action(); } })),
  );
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

/**
 * Take over what is being typed. A field only reports its value when it is left, but saving with the
 * keyboard or closing the window does not leave it. The field keeps the focus.
 */
export function commitField(): void {
  const field = document.activeElement;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
  field.blur();
  field.focus({ preventScroll: true });
}

/** Drawn icons on a 24 x 24 field, one stroke weight. */
const ICONS = {
  undo: "M4 9h10a5.5 5.5 0 0 1 0 11H8M8 5 4 9l4 4",
  redo: "M20 9H10a5.5 5.5 0 0 0 0 11h6M16 5l4 4-4 4",
  walk: "M13 4.5a1.4 1.4 0 1 0 0-.01M12.5 8 10 14l3.5 2.5L14 21M10 14l-2.5 7M12.5 8 8 10v3M12.5 8l3 3.5 3 .5",
  day: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  evening: "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z",
  hills: "M2.5 18.5 8.5 9l4 6 2.5-3.5 6.5 7Z",
  flat: "M2.5 15.5h19M6 11.5h3M14 11.5h4",
  coarse: "M4 4h6v6H4zM14 14h6v6h-6zM14 4h6v6h-6zM4 14h6v6H4z",
  menu: "M4 7h16M4 12h16M4 17h16",
  help: "M9 9.2a3.1 3.1 0 1 1 4.6 2.7c-1 .6-1.6 1.2-1.6 2.4M12 18v.1",
  share: "M12 15V4M8 7.5 12 3.5l4 4M5 12v7.5h14V12",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5 10 17.5 19.5 7",
  trash: "M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5.5M13.5 11v5.5",
  copy: "M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4",
  mirror: "M12 3.5v17M9 8 4 16.5h5ZM15 8l5 8.5h-5Z",
  flip: "M4 8.5h14M14.5 5l3.5 3.5-3.5 3.5M20 15.5H6M9.5 12 6 15.5 9.5 19",
  dice: "M5 5h14v14H5zM9 9v.1M15 9v.1M12 12v.1M9 15v.1M15 15v.1",
  eye: "M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6M12 9.7a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6",
  eyeOff: "M4 4l16 16M9.5 6.4A9 9 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-2.8 3.4M6.2 7.9A16 16 0 0 0 2.5 12S6 18 12 18a9 9 0 0 0 4-.9",
  gate: "M4 20V7M20 20V7M7 18V10M17 18V10M7 11.5h10M7 16.5h10M7 16.5l10-5",
  gap: "M3 20V8M7 20V8M17 20V8M21 20V8M3 11h4M17 11h4M3 16h4M17 16h4",
  door: "M6 20.5v-17h12v17M4 20.5h16M14.5 12v.1",
  window: "M5 5h14v13H5zM12 5v13M5 11.5h14M3.5 20h17",
  hole: "M3.5 5h17v14h-17zM9 9.5h6v5H9z",
  rectangle: "M4 6h16v12H4z",
  polygon: "M5 17 3.5 8.5 11 4l9.5 5L17 19.5Z",
  target: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M12 3v3M12 18v3M3 12h3M18 12h3",
  top: "M5 5h14v14H5zM12 9v6M9 12h6",
  snap: "M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4ZM6 8h4M14 8h4",
  hammer: "M13.5 7.5 4.5 17l2.5 2.5 9.5-9M11 5.5l5-2 5 5-2.5 3-2-1.5-2 .5-2-2 .5-1.5Z",
  search: "M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15 15l5 5",
  point: "M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9",
  turn: "M19 12a7 7 0 1 1-2.2-5.1M19.5 3.5v4h-4",
  layers: "M12 4 3 9l9 5 9-5ZM4 13.5l8 4.5 8-4.5",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4",
  shelf: "M4 4v16M20 4v16M4 9.5h16M4 16h16M7 9.5V6h3v3.5M13 16v-4h4v4",
  warning: "M12 4 2.8 19.5h18.4ZM12 10v4.5M12 17v.1",
} as const;

export type IconName = keyof typeof ICONS;

const SVG = "http://www.w3.org/2000/svg";

export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

/**
 * The scratched assembly marks with which carpenters number their timbers, here for the layer list:
 * a stroke is one, a V five, a cross ten.
 */
export function mark(n: number): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  let x = 2;
  let d = "";
  let rest = Math.max(1, Math.floor(n)) % 40 || 40;
  while (rest >= 10) {
    d += `M${x} 2l8 14M${x + 8} 2l-8 14`;
    x += 11;
    rest -= 10;
  }
  if (rest >= 5) {
    d += `M${x} 2l4 14 4-14`;
    x += 11;
    rest -= 5;
  }
  for (; rest > 0; rest--) {
    d += `M${x + 0.6} 2l-.6 14`;
    x += 4;
  }
  svg.setAttribute("viewBox", `0 0 ${x} 18`);
  svg.setAttribute("class", "mark");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}

export function button(label: string, props: Props = {}, iconName?: IconName): HTMLButtonElement {
  return h("button", { type: "button", ...props }, iconName && icon(iconName), h("span", { text: label }));
}

export function iconButton(label: string, iconName: IconName, props: Props = {}): HTMLButtonElement {
  return h("button", { type: "button", "aria-label": label, title: label, ...props, class: `icon-only ${props.class ?? ""}`.trim() }, icon(iconName));
}

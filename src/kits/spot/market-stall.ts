// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit, Node, PartDef } from "../../core/types.ts";
import { family, group, names } from "../face/parts.ts";
import type { Parts } from "../face/parts.ts";

const wood: [string, number] = ["wood", 0.02];
const LONG = { sizes: [0.28, 0.5, 0.9, 1.6, 2.8], tolerance: [0.7, 1.35] as [number, number] };
const COLOURS = ["red", "blue", "green", "ochre"] as const;

const post = family("post", { mesh: "squarePost", axis: "y", variants: 3, cost: wood }, 0.11, LONG, 0.11);
const bar = family("bar", { mesh: "beam", variants: 3, cost: wood }, LONG, 0.09, 0.08);
const top = family("top", { mesh: "plank", variants: 3, cost: wood }, LONG, 0.05, { sizes: [0.24], tolerance: [0.6, 1.5] });
const front = family("front", { mesh: "plank", variants: 3, cost: wood }, LONG, { sizes: [0.2], tolerance: [0.65, 1.5] }, 0.03);

const awnings: Record<string, Parts> = {};
for (const colour of COLOURS) {
  awnings[colour] = family(
    `${colour}Awning`,
    { mesh: "awning", options: { stripes: colour }, variants: 2, cost: ["cloth", 0.4] },
    { sizes: [0.8, 1.4, 2.4], tolerance: [0.74, 1.32] },
    0.5,
    { sizes: [0.9, 1.5, 2.4], tolerance: [0.76, 1.3] },
  );
}

const goods: Record<string, PartDef> = {
  apples: { mesh: "produce", size: [0.42, 0.2, 0.36], options: { kind: "apples" } },
  bread: { mesh: "produce", size: [0.42, 0.18, 0.36], options: { kind: "bread", variant: 1 } },
  cabbage: { mesh: "produce", size: [0.44, 0.24, 0.38], options: { kind: "cabbage" } },
  turnips: { mesh: "produce", size: [0.42, 0.2, 0.36], options: { kind: "turnips", variant: 1 } },
  basket: { mesh: "basket", size: [0.4, 0.28, 0.4], axis: "y", options: { filled: "apples" } },
  basketBread: { mesh: "basket", size: [0.38, 0.26, 0.38], axis: "y", options: { filled: "bread", variant: 1 } },
  potA: { mesh: "pot", size: [0.26, 0.34, 0.26], axis: "y" },
  potB: { mesh: "pot", size: [0.24, 0.26, 0.24], axis: "y", options: { variant: 1 } },
  potC: { mesh: "pot", size: [0.3, 0.18, 0.3], axis: "y", options: { variant: 2 } },
  crate: { mesh: "crate", size: [0.55, 0.42, 0.42], collider: "box" },
  sack: { mesh: "sack", size: [0.4, 0.55, 0.36], axis: "y" },
};
const pick = (...parts: string[]): Node => ({ type: "choice", options: parts.map((part) => ({ node: { type: "part", part } })) });

/** Corner posts and, on long stalls, more between them. */
const row = (side: "front" | "back", height: string): Node => ({
  type: "along",
  on: side,
  spacing: 2.6,
  margin: [0.06, 0.06],
  offset: [0, 0, side === "front" ? -0.06 : 0.06],
  height,
  post: { type: "group", collider: { size: [0.11, "height", 0.11] }, children: [{ type: "part", part: names(post), height: "height", tile: true, jitter: { shade: 0.08 } }] },
  between: { type: "part", part: names(bar), when: "length >= 0.2", offset: [0, "height - 0.1", 0], length: "length", tile: true, jitter: { shade: 0.08 } },
});

export const marketStall: Kit = {
  id: "market-stall",
  version: "1.0.0",
  name: { en: "Market stall", de: "Marktstand" },
  description: {
    en: "Posts, a counter with goods and a cloth awning. The front, where the customers stand, is +Z. Best 2 to 6 m long and 1.4 to 3 m deep.",
    de: "Pfosten, Theke mit Waren und ein Stoffdach. Vorn, wo die Kundschaft steht, ist +Z. Am besten 2 bis 6 m lang und 1,4 bis 3 m tief.",
  },
  shape: "spot",
  tags: ["town", "market", "wood"],
  defaultSize: [3, 2.5, 2],
  params: {
    colour: {
      type: "choice",
      label: { en: "Awning", de: "Stoffdach" },
      options: [
        { value: "red", label: { en: "Red", de: "Rot" } },
        { value: "blue", label: { en: "Blue", de: "Blau" } },
        { value: "green", label: { en: "Green", de: "Grün" } },
        { value: "ochre", label: { en: "Ochre", de: "Ocker" } },
        { value: "none", label: { en: "No awning", de: "Ohne Stoffdach" } },
      ],
      default: "red",
    },
    wares: {
      type: "choice",
      label: { en: "Goods", de: "Waren" },
      options: [
        { value: "food", label: { en: "Food", de: "Lebensmittel" } },
        { value: "pottery", label: { en: "Pottery", de: "Töpferware" } },
        { value: "mixed", label: { en: "Mixed", de: "Gemischt" } },
      ],
      default: "food",
    },
    stock: { type: "number", label: { en: "Stock", de: "Füllung" }, min: 0, max: 1, step: 0.05, default: 0.85 },
    counterHeight: { type: "number", label: { en: "Counter height", de: "Thekenhöhe" }, min: 0.6, max: 1.1, step: 0.05, default: 0.85, unit: "m" },
  },
  parts: { ...post, ...bar, ...top, ...front, ...goods, ...awnings.red, ...awnings.blue, ...awnings.green, ...awnings.ochre },
  root: {
    type: "group",
    when: "height >= 0.5",
    vars: { low: "max(height * 0.6, height - 0.5)", deep: "clamp(width * 0.4, 0.35, 0.8)" },
    children: [
      row("back", "height - 0.12"),
      row("front", "low - 0.02"),
      {
        type: "group",
        id: "counter",
        when: "low > counterHeight + 0.5 && width >= 0.6 && length >= 0.6",
        offset: [0, 0, "(width - deep) / 2 - 0.14"],
        collider: { size: ["length - 0.04", "counterHeight", "deep"] },
        children: [
          {
            type: "repeat",
            count: "max(1, round(deep / 0.24))",
            vars: { boards: "max(1, round(deep / 0.24))" },
            step: [0, 0, "deep / boards"],
            node: { type: "part", part: names(top), offset: [0, "counterHeight - 0.05", 0], length: "length - 0.02", width: "deep / boards - 0.008", tile: true, jitter: { shade: 0.1 } },
          },
          {
            type: "stack",
            count: "max(1, round((counterHeight - 0.12) / 0.2))",
            offset: [0, 0.05, "deep / 2 - 0.05"],
            items: [{ rise: "(counterHeight - 0.12) / count", node: { type: "part", part: names(front), length: "length - 0.06", height: "height - 0.01", tile: true, jitter: { shade: 0.14 } } }],
          },
          {
            type: "repeat",
            count: "max(1, floor((length - 0.2) / 0.52))",
            vars: { places: "max(1, floor((length - 0.2) / 0.52))" },
            step: ["(length - 0.2) / places", 0, 0],
            node: {
              type: "group",
              id: "goods",
              chance: "stock",
              offset: [0, "counterHeight", 0],
              scale: "min(1, deep / 0.48)",
              jitter: { rotate: [0, 12, 0], shade: 0.08 },
              children: [
                { type: "group", when: "wares == 'food'", children: [pick("apples", "bread", "cabbage", "turnips", "basket", "basketBread")] },
                { type: "group", when: "wares == 'pottery'", children: [pick("potA", "potB", "potC")] },
                { type: "group", when: "wares == 'mixed'", children: [pick("apples", "bread", "cabbage", "basket", "potA", "potB", "potC")] },
              ],
            },
          },
        ],
      },
      {
        type: "group",
        id: "store",
        when: "width >= 1.5 && length >= 1.6 && height >= 0.8 && stock > 0",
        offset: [0, 0, "-width / 2 + 0.36"],
        children: [
          { type: "part", part: "crate", offset: ["-length / 2 + 0.48", 0, 0], jitter: { rotate: [0, 8, 0], shade: 0.1 } },
          { type: "part", part: "sack", when: "length >= 2.2", offset: ["-length / 2 + 1.05", 0, 0], jitter: { rotate: [0, 40, 0], shade: 0.1 } },
          { type: "part", part: "crate", when: "length >= 2.8", offset: ["length / 2 - 0.48", 0, 0], jitter: { rotate: [0, 8, 0], shade: 0.1 } },
        ],
      },
      group(
        ...COLOURS.map(
          (colour): Node => ({
            type: "part",
            part: names(awnings[colour]),
            when: `colour == '${colour}' && height >= 1 && length >= 0.6`,
            offset: [0, "height - 0.5", 0],
            length: "length + 0.2",
            width: "clamp(width + 0.3, 0.7, 3.1)",
            tile: true,
          }),
        ),
      ),
    ],
  },
};

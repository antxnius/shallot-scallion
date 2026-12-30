// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import type { Kit } from "../../core/types.ts";
import { mixed, number, select, variants, whole } from "./helpers.ts";

const R = 0.02;

export const ropeLine: Kit = {
  id: "rope-line",
  version: "1.0.0",
  name: { en: "Rope line", de: "Seilabsperrung" },
  description: { en: "Posts with sagging ropes, plain or with pennants or lanterns.", de: "Pfosten mit durchhängenden Seilen, schlicht oder mit Wimpeln oder Laternen." },
  shape: "line",
  tags: ["fence", "rope", "market"],
  params: {
    height: number("Height", "Höhe", 0.7, 3.4, 0.1, 1.1),
    spacing: number("Post distance", "Pfostenabstand", 1.2, 5, 0.1, 2.4),
    ropes: whole("Ropes", "Seile", 1, 3, 1),
    sag: number("Sag", "Durchhang", 0, 0.8, 0.05, 0.2),
    hanging: select("Decoration", "Schmuck", [["none", "None", "Keiner"], ["pennants", "Pennants", "Wimpel"], ["lanterns", "Lanterns", "Laternen"]], "none"),
  },
  parts: {
    ...variants("post", 3, { mesh: "post", size: [0.12, 1.25, 0.12], axis: "y", tolerance: [0.6, 1.4], collider: "box", cost: { wood: 1 } }),
    ...variants("postHigh", 3, { mesh: "post", size: [0.15, 2.6, 0.15], axis: "y", tolerance: [0.65, 1.4], collider: "box", cost: { wood: 2 } }),
    lashing: { mesh: "ropeCoil", size: [0.18, 0.1, 0.18], axis: "y", cost: { rope: 1 } },
    ...variants("pennant", 3, { mesh: "pennant", size: [0.2, 0.26, 0.02], axis: "y", cost: { cloth: 1 } }),
    lantern: { mesh: "lantern", size: [0.18, 0.3, 0.18], axis: "y", cost: { iron: 1 } },
  },
  root: {
    type: "group",
    vars: { drop1: "(height - 0.1) / ropes * 0.85" },
    children: [
      {
        type: "along",
        id: "line",
        spacing: "spacing",
        post: {
          type: "group",
          children: [
            mixed("post", ["post", "postHigh"], 3, { height: "height + 0.14", jitter: { rotate: [0, 180, 0], shade: 0.1 } }, { offset: [0, -0.02, 0] }),
            { type: "repeat", id: "lashings", count: "ropes", step: [0, "-drop1", 0], center: false, offset: [0, "height - 0.07", 0], node: { type: "part", id: "lashing", part: "lashing", jitter: { rotate: [4, 180, 4] } } },
          ],
        },
      },
      {
        type: "repeat",
        id: "ropes",
        count: "ropes",
        center: false,
        node: {
          type: "along",
          id: "ropeLine",
          spacing: "spacing",
          offset: [0, "height - 0.02 - index * drop1", 0],
          vars: { rope: "index" },
          between: {
            type: "group",
            vars: { hang: "-sag * length / spacing" },
            children: [
              {
                type: "strip",
                id: "rope",
                material: "rope",
                arch: "hang * (rope == 0 ? 1 : 0.85 + 0.3 * random)",
                step: 0.3,
                profile: [[-R, 0], [0, R], [R, 0], [0, -R], [-R, 0]],
                uv: [0.25, 0.25],
                cost: { rope: 4 },
              },
              {
                type: "along",
                id: "pennants",
                when: "rope == 0 && hanging == 'pennants'",
                offset: [0, -0.27, 0],
                arch: "hang",
                spacing: 0.36,
                margin: [0.2, 0.2],
                upright: true,
                post: mixed("pennant", "pennant", 3, { jitter: { rotate: [9, 6, 0], shade: 0.08 } }),
              },
              {
                type: "along",
                id: "lanterns",
                when: "rope == 0 && hanging == 'lanterns'",
                offset: [0, -0.31, 0],
                arch: "hang",
                spacing: 1.2,
                margin: ["min(0.6, length * 0.25)", "min(0.6, length * 0.25)"],
                upright: true,
                post: { type: "part", id: "lantern", part: "lantern", jitter: { rotate: [0, 40, 0] } },
              },
            ],
          },
        },
      },
    ],
  },
};

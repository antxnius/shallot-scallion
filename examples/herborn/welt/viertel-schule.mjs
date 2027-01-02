// The Hohe Schule (Schulhofstraße 3): a rubble house with a steep timber gable and a stone oriel, the timber wing across the yard, a stair tower, a corner tower and the wall with its gate.
// Two kits for everybody: "stone-gable-house" and "stair-turret". Walls and roofs are surfaces, few triangles. Used by viertel.mjs.
import { lin, num, pick, P, group, colour } from "./stadthaus.mjs"; import { PAINT, TIMBER, slice } from "./viertel-kits.mjs";
const C = (v) => [v + "r", v + "g", v + "b"], yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def }), part = (p, more) => ({ type: "part", part: p, ...more }), any = { length: [0.15, 9], height: [0.15, 9], width: [0.15, 9] }, PL = [3, 3], ONE = [1, 1, 1];
const SAND = lin("#cba08a"), OCHRE = [0.62, 0.52, 0.38], WHITE = [0.93, 0.92, 0.89];
const ring = (material, color, uv, profile, more = {}) => ({ type: "strip", on: "outline", material, color, uv, step: 1000, smooth: false, profile, ...more });
const face = (material, color, uv, profile, more = {}) => ({ type: "strip", material, color, uv, step: 1000, smooth: false, profile, ...more });
/** A timber lying on the wall: front, top, underside. */
const rail = (y, h, d, more = {}) => face("plasterSide", C("k"), PL, [[0, `${y} + ${h}`], [d, `${y} + ${h}`], [d, y], [0, y]], { caps: true, ...more });
/** A box of its own on one side of the house: x from the middle, w wide, h high, d deep, standing out to `z`. */
const box = (on, x0, x1, y, h, d, z, ...children) => ({ type: "along", on, spacing: 1000, margin: [x0, x1], height: h, width: d, between: { type: "group", offset: [0, y, z], children } });
const names = { oxblood: ["Ochsenblut", "Oxblood"], red: ["Rot", "Red"], brown: ["Braun", "Brown"], black: ["Schwarzbraun", "Black brown"], grey: ["Grau", "Grey"] };
let nth = 0;
const bars = (x, y, w, h, tint = WHITE, when) => ({ type: "choice", id: "bars" + nth++, ...(when ? { when } : {}), options: [3, 2, 1, 2].map((weight, v) => ({ weight, node: part("bars" + v, { length: w, height: h, width: 0.1, offset: [x, y, 0.03], tint }) })) });
/** A window in a frame of stone. */
const stoneWindow = (x, y, w, h, when) => group(part("surround", { ...(when ? { when } : {}), length: `${w} + 0.36`, height: `${h} + 0.36`, width: 0.14, offset: [x, `${y} - 0.17`, 0.02], tint: OCHRE }), bars(x, y, w, h, WHITE, when));

export const stoneHouse = { id: "stone-gable-house", version: "0.1.0", name: { en: "Stone house with timber gable", de: "Steinhaus mit Fachwerkgiebel" }, shape: "spot", tags: ["house", "town", "landmark"], defaultSize: [9, 15.6, 20],
  description: { en: "Rubble walls, a steep timber gable with rows of crosses to the street, an oriel of sandstone below it and cross gables over the yard. The height is the ridge.", de: "Mauern aus Bruchstein, zur Straße ein steiler Fachwerkgiebel mit Kreuzen in den Brüstungen, darunter ein Erker aus Sandstein, zum Hof Zwerchhäuser. Die Höhe ist die Firsthöhe." },
  params: { pitch: num(30, 72, 1, 61, "Dachneigung", "Roof pitch", "°"), floors: num(1, 4, 1, 2, "Geschosse aus Stein", "Storeys of stone"), stone: pick("grey", "Stein", "Stone", [["grey", "Grau", "Grey"], ["warm", "Warm", "Warm"], ["dark", "Dunkel", "Dark"]]), wood: pick("oxblood", "Farbe des Holzes", "Timber colour", Object.keys(names).map((k) => [k, ...names[k]])),
    oriel: yes(true, "Erker", "Oriel"), orielAt: num(-1, 1, 0.01, 0.25, "Lage des Erkers", "Place of the oriel"), cross: num(0, 5, 1, 3, "Zwerchhäuser", "Cross gables"), crossSide: pick("right", "Zwerchhäuser auf Seite", "Cross gables on the side", [["right", "rechts", "right"], ["left", "links", "left"]]), crossTo: num(0, 20, 0.1, 0, "Zwerchhäuser: hinten frei", "Cross gables: free at the back", "m"),
    axisYard: num(2, 8, 0.05, 3.4, "Fensterachsen am Hof", "Window axes on the yard", "m"), axisBack: num(2, 12, 0.05, 5.4, "Fensterachsen gegenüber", "Window axes on the other side", "m") },
  parts: { ...Object.fromEntries([0, 1, 2, 3].map((v) => ["bars" + v, P("rhWindow", [0.85, 1.3, 0.12], "x", { variant: v }, any)])), surround: P("csSurround", [1.3, 1.8, 0.16], "x", undefined, any), post: P("vkPfosten", [0.18, 2, 0.14], "y", undefined, any), cross: P("vkBrace", [1, 1, 0.04], "x", { variant: 0 }, any), strut: P("vkBrace", [1, 1, 0.04], "x", { variant: 1 }, any), lean: P("vkBrace", [1, 1, 0.04], "x", { variant: 2 }, any), beam: P("vkLeisteLang", [6, 0.18, 0.14], "x", { variant: 1 }, { length: [0.1, 10], height: [0.2, 9], width: [0.2, 9] }), hatch: P("vkLeiste", [1, 0.18, 0.14], "x", { variant: 0 }, { length: [0.1, 10], height: [0.2, 10], width: [0.2, 9] }), corbel: P("vkPfosten", [0.18, 2, 0.14], "y", undefined, any) },
  root: { type: "group", vars: { a: "length / 2", hp: "pitch", ev: "max(3, height - a * tan(pitch))", rise: "height - ev", fh: "ev / floors", sr: "stone == 'warm' ? 1.75 : stone == 'dark' ? 0.9 : 1.5", sg: "stone == 'warm' ? 1.55 : stone == 'dark' ? 0.9 : 1.45", sb: "stone == 'warm' ? 1.3 : stone == 'dark' ? 0.9 : 1.4", ...colour("k", "wood", TIMBER) }, collider: { size: ["length", "ev", "width"], offset: [0, 0, 0] }, children: [
    { type: "along", on: "outline", spacing: 1000, between: face("rubbleSide", C("s"), [2.6, 2.6], [[0, "ev"], [0, 0]]) },
    // the roof and its boards
    { type: "roof", style: "gable", ridgeAxis: "z", pitch: "hp", base: "ev", overhang: [0.35, 0.3], surface: { material: "slate", color: ONE, uv: [2.4, 2.4], thickness: 0.12 }, slope: part("beam", { tile: true, length: "length", height: 0.1, width: 0.12, offset: [0, -0.1, -0.05], tint: [0.34, 0.36, 0.38] }) },
    slice("back", "slateWall", ONE, PL, [["-a", "ev - 0.01"], [0, "height - 0.05"], ["a", "ev - 0.01"]]), slice("front", "plaster", WHITE, PL, [["-a", "ev - 0.01"], [0, "height - 0.05"], ["a", "ev - 0.01"]]),
    { type: "along", on: "front", spacing: 1000, between: { type: "group", offset: [0, 0, 0.3], children: [{ type: "repeat", id: "verge", count: 2, step: [0, 0, 0], node: { type: "group", vars: { q: "index * 2 - 1" }, offset: ["q * a / 2", "ev + rise / 2 - 0.14 / cos(hp)", 0], rotate: [0, 0, "0 - q * hp"], children: [part("beam", { length: "a / cos(hp) + 0.3", height: 0.3, width: 0.08, tint: C("k") })] } }] } },
    // the street gable: three storeys of timber, each with a row of crosses
    { type: "along", on: "front", spacing: 1000, between: { type: "group", offset: [0, "ev", 0], vars: { l1: "rise * 0.40", l2: "rise * 0.70" }, children: [
      ...[["0", "l1", 0.16], ["l1", "l2 - l1", 0.13], ["l2", "rise - l2", 0.1]].map(([y, h, d], i) => ({ type: "group", vars: { y0: y, hh: h, w0: `2 * a * (1 - (${y}) / rise)`, w1: `2 * a * (1 - (${y} + 0.95) / rise)`, m: ["8", "6", "2"][i], p: "w1 / m" }, offset: [0, y, 0], children: [
        box("base", "a - w0 / 2", "a - w0 / 2", 0, 1, 0.1, 0, rail("-0.16", 0.34, d)), box("base", "a - w1 / 2 + 0.05", "a - w1 / 2 + 0.05", 0, 1, 0.1, 0, rail("0.86", 0.13, 0.05)),
        { type: "repeat", id: "cells" + i, count: "m", step: ["p", 0, 0], node: { type: "choice", id: "figure" + i, options: [{ weight: 3, node: part("cross", { length: "p - 0.14", height: 0.66, width: 0.05, offset: [0, 0.19, 0.012], tint: C("k") }) }, { weight: 1, node: part("strut", { length: "p - 0.14", height: 0.66, width: 0.05, offset: [0, 0.19, 0.012], tint: C("k") }) }] } },
        { type: "repeat", id: "posts" + i, count: "m + 1", step: ["p", 0, 0], node: part("post", { length: 0.15, width: 0.09, height: "max(0.3, min(hh, rise - y0 - abs(index - m / 2) * p * rise / a - 0.12))", offset: [0, 0, 0], tint: C("k") }) },
        ...(i < 2 ? [{ type: "repeat", id: "corner" + i, count: 2, step: [0, 0, 0], node: { type: "group", vars: { q: "index * 2 - 1" }, offset: ["q * (w0 + w1) / 4", 0.18, 0], children: [] } }] : []),
      ] })),
      // two windows below, shutters above
      { type: "repeat", id: "gableWindow", count: 2, step: ["2 * 2 * a * (1 - 0.95 / rise) / 8", 0, 0], node: bars(0, 1.0, 0.82, "l1 - 1.3") },
      part("hatch", { length: "2 * a * (1 - (l1 + 0.95) / rise) / 3 - 0.12", height: "l2 - l1 - 1.2", width: 0.08, offset: [0, "l1 + 1.0", 0.02], tint: ["kr * 1.15", "kg * 1.1", "kb * 1.1"] }),
      part("hatch", { length: 0.55, height: 0.8, width: 0.08, offset: [0, "l2 + 1.0", 0.02], tint: ["kr * 1.15", "kg * 1.1", "kb * 1.1"] }),
    ] } },
    // the street wall below: two windows in stone on each floor, the oriel in place of one
    { type: "along", on: "front", spacing: 1000, between: { type: "group", vars: { ox: "orielAt * (a - 1.4)" }, children: [
      { type: "repeat", id: "rows", count: "floors", center: false, step: [0, "fh", 0], node: { type: "repeat", id: "row", count: 2, step: ["length * 0.46", 0, 0], node: { type: "group", vars: { up: "index" }, children: [stoneWindow("length * 0", 1.35, 0.85, "min(1.5, fh - 1.9)", "1")] } } },
      // the oriel
      { type: "group", when: "oriel", vars: { oy: "ev - fh + 0.35", oh: "fh - 0.75" }, children: [
        { type: "along", on: "base", spacing: 1000, margin: ["a + ox - 1.3", "a - ox - 1.3"], height: "oh", width: 1, between: { type: "group", offset: [0, "oy", 0.5], children: [
          ring("plasterSide", SAND, PL, [[0, "height"], [0, 0]]), ring("plasterSide", SAND.map((c) => c * 0.9), PL, [[0, 0.16], [0.07, 0.14], [0.07, 0], [0, -0.06]]), ring("plasterSide", SAND.map((c) => c * 0.9), PL, [[0, 1.02], [0.05, 1.0], [0.05, 0.9], [0, 0.88]]), ring("plasterSide", SAND.map((c) => c * 0.9), PL, [[0, "height + 0.1"], [0.1, "height + 0.1"], [0.1, "height - 0.1"], [0, "height - 0.22"]]),
          ring("slateSide", ONE, [2.4, 2.4], [[-0.5, "height + 0.75"], [0.2, "height + 0.08"], [0.2, "height"]]), { type: "fill", material: "plaster", color: SAND.map((c) => c * 0.45), uv: PL, offset: [0, 0.01, 0], thickness: 0.02 },
          { type: "along", on: "front", spacing: 1000, between: { type: "repeat", id: "orielFront", count: 2, step: [1.12, 0, 0], node: bars(0, 1.08, 0.8, "height - 1.35") } }, ...["left", "right"].map((on) => ({ type: "along", on, spacing: 1000, between: bars(0, 1.08, 0.55, "height - 1.35") })),
        ] } },
        { type: "repeat", id: "corbels", count: 3, step: [1.02, 0, 0], offset: ["ox", 0, 0], node: group(...[0, 1, 2].map((i) => part("corbel", { length: 0.32, height: 0.36, width: R2(0.95 - i * 0.28), offset: [0, `oy - ${R2(0.36 * (i + 1))}`, R2((0.95 - i * 0.28) / 2)], tint: SAND.map((c) => c * R2(0.95 - i * 0.06)) }))) },
      ] },
    ] } },
    // the long sides
    ...["right", "left"].map((on) => ({ type: "along", on, spacing: 1000, between: { type: "group", vars: { yard: `crossSide == '${on}'`, n: "max(1, round(length / (yard ? axisYard : axisBack)))" }, children: [
      { type: "repeat", id: "columns" + on, count: "n", step: ["length / n", 0, 0], node: { type: "group", vars: { ix: "index" }, children: [{ type: "repeat", id: "storeys" + on, count: "floors", center: false, step: [0, "fh", 0], node: { type: "group", when: "rand(4) > (yard ? 0.1 : 0.3)", children: [stoneWindow(0, 1.25, 0.85, "min(1.45, fh - 1.75)")] } }] } },
      { type: "group", when: "yard && cross > 0", children: [{ type: "along", on: "base", spacing: 1000, margin: [`'${on}' == 'right' ? 1.5 : crossTo`, `'${on}' == 'right' ? crossTo : 1.5`], between: { type: "repeat", id: "crossGables" + on, count: "cross", step: ["length / cross", 0, 0], node: { type: "along", on: "base", spacing: 1000, margin: ["length / 2 - 1.6", "length / 2 - 1.6"], height: 2.5, width: "(2.5 + 0.2) / tan(hp)", between: { type: "group", offset: [0, "ev - 0.05", "0 - width / 2 + 0.06"], children: [
        ...["front", "left", "right"].map((s) => ({ type: "along", on: s, spacing: 1000, between: face("slateWallSide", ONE, PL, [[0, "height"], [0, 0]]) })),
        slice("front", "slateWall", ONE, PL, [[-1.6, 2.49], [0, 4.0], [1.6, 2.49]]), { type: "along", on: "front", spacing: 1000, between: { type: "repeat", id: "crossWindow" + on, count: 2, step: [0.86, 0, 0], node: bars(0, 0.75, 0.72, 1.3) } },
        { type: "along", on: "front", spacing: 1000, between: { type: "repeat", id: "crossVerge" + on, count: 2, step: [0, 0, 0], node: { type: "group", vars: { q: "index * 2 - 1" }, offset: ["q * 0.93", 3.17, 0.2], rotate: [0, 0, "0 - q * 43.2"], children: [part("beam", { length: 2.62, height: 0.18, width: 0.06, tint: C("k") })] } } },
        // its roof runs back into the big one
        { type: "along", on: "base", spacing: 1000, height: 1, width: "width + 1.5 / tan(hp) + 0.25", between: { type: "group", offset: [0, 0, "0 - 0.75 / tan(hp) + 0.12"], children: [{ type: "roof", style: "gable", ridgeAxis: "z", pitch: 43.2, base: 2.5, overhang: [0, 0.22], surface: { material: "slate", color: ONE, uv: [2.4, 2.4], thickness: 0.1 } }] } },
      ] } } } }] },
    ] } })),
  ] } };
function R2(v) { return Math.round(v * 100) / 100; }

// ---- a stair turret: rubble below, slate above, a curved cap -----------------------------------------------------------------
const T8 = 0.4142;
export const turret = { id: "stair-turret", version: "0.1.0", name: { en: "Stair turret with curved cap", de: "Treppenturm mit Haube" }, shape: "spot", tags: ["town", "tower"], defaultSize: [4.2, 11.5, 4.2],
  description: { en: "An eight-sided turret for the corner of a yard: stone, plaster or timber below, a slated storey with windows and a curved cap above.", de: "Ein achteckiger Turm für die Ecke eines Hofes: unten Stein, Putz oder Fachwerk, darüber ein Geschoss aus Schiefer mit Fenstern und eine geschwungene Haube." },
  params: { low: pick("stone", "Unten", "Below", [["stone", "Bruchstein", "Rubble"], ["timber", "Fachwerk", "Timber"]]), lowHeight: num(1, 20, 0.05, 6, "Höhe bis zum Schiefer", "Height below the slate", "m"), capHeight: num(1, 6, 0.05, 2.9, "Höhe der Haube", "Height of the cap", "m"), jut: num(0, 0.5, 0.01, 0.12, "Auskragung", "Projection", "m"), wood: pick("red", "Farbe des Holzes", "Timber colour", Object.keys(names).map((k) => [k, ...names[k]])), windows: num(0, 4, 1, 2, "Kleine Fenster unten", "Small windows below"), turn: num(0, 45, 1, 0, "Drehung", "Turn", "°") },
  parts: { ...Object.fromEntries([0, 1, 2, 3].map((v) => ["bars" + v, P("rhWindow", [0.85, 1.3, 0.12], "x", { variant: v }, any)])), post: P("vkPfosten", [0.18, 2, 0.14], "y", undefined, any), strut: P("vkBrace", [1, 1, 0.04], "x", { variant: 1 }, any), finial: P("csFinial", [0.34, 1.5, 0.34], "y", undefined, any) },
  root: { type: "group", vars: { a: "min(length, width) / 2", b: "a + jut", cap: "height - capHeight", ...colour("k", "wood", TIMBER) }, collider: { size: ["length", "cap", "width"], offset: [0, 0, 0] }, children: [
    { type: "repeat", id: "side", count: 8, step: [0, 0, 0], node: { type: "group", vars: { s: "index" }, rotate: [0, "turn + index * 45", 0], children: [
      // one of eight sides, each in a box as wide as the side
      { type: "along", on: "base", spacing: 1000, margin: [`length / 2 - a * ${T8}`, `length / 2 - a * ${T8}`], height: "lowHeight", width: 0.1, between: { type: "group", offset: [0, 0, "a"], children: [
        face("rubbleSide", [1.5, 1.45, 1.4], [2.6, 2.6], [[0, "low == 'stone' ? lowHeight + 0.1 : 0.5"], [0, 0]]),
        { type: "group", when: "low == 'timber'", children: [face("plasterSide", WHITE, PL, [[0, "lowHeight + 0.1"], [0, 0.5]]), part("post", { length: 0.15, width: 0.1, height: "lowHeight - 0.5", offset: ["length / 2 - 0.05", 0.5, 0], tint: C("k") }), part("post", { length: 0.15, width: 0.1, height: "lowHeight - 0.5", offset: ["0.05 - length / 2", 0.5, 0], tint: C("k") }),
          ...[0.4, "lowHeight / 2 - 0.1", "lowHeight - 0.25"].map((y) => rail(y, 0.24, 0.06, { caps: false })), ...["0.64", "lowHeight / 2 + 0.14"].map((y) => group(part("strut", { length: "length - 0.3", height: 0.55, width: 0.05, offset: [0, y, 0.01], tint: C("k") }), rail(`${y} + 0.55`, 0.1, 0.035, { caps: false }), bars(0, `${y} + 0.68`, "min(0.75, length - 0.4)", "max(0.4, lowHeight / 2 - 1.75)", WHITE, "s % 2 == 0")))] },
        { type: "group", when: "low == 'stone'", children: [{ type: "repeat", id: "small", count: "windows", center: false, step: [0, "(lowHeight - 2) / max(1, windows)", 0], node: group(bars(0, 2, 0.5, 0.75, [0.62, 0.52, 0.38], "(s + index * 3) % 8 == 6 || (s + index * 3) % 8 == 2")) }] },
      ] } },
      { type: "along", on: "base", spacing: 1000, margin: [`length / 2 - b * ${T8}`, `length / 2 - b * ${T8}`], height: "cap", width: 0.1, between: { type: "group", offset: [0, 0, "b"], children: [
        face("slateWallSide", ONE, PL, [[0, "cap"], [0, "lowHeight + 0.35"], [0.1, "lowHeight + 0.02"], ["0 - jut - 0.02", "lowHeight - 0.02"]]), rail("lowHeight - 0.14", 0.13, 0.03, { caps: false }), bars(0, "lowHeight + 0.85", "min(0.8, length - 0.5)", "max(0.5, min(1.15, cap - lowHeight - 1.15))", WHITE, "s % 2 == 0"),
        rail("cap - 0.16", 0.16, 0.14, { caps: false }),
      ] } },
      // the cap: three courses, steep, round and steep again
      ...[[1.16, 0, 1.02, 0.18], [1.02, 0.18, 0.62, 0.62], [0.62, 0.62, 0.0, 1.0]].map(([r0, h0, r1, h1]) => ({ type: "along", on: "base", spacing: 1000, margin: [`length / 2 - b * ${r0 * T8}`, `length / 2 - b * ${r0 * T8}`], width: 0.1, between: slice8(r0, h0, r1, h1) })),
    ] } },
    part("finial", { offset: [0, "height - 0.15", 0], length: 0.3, width: 0.3, height: 1.1, tint: [0.16, 0.17, 0.18] }),
  ] } };
/** One side of a course of the cap between the radii r0 and r1 (shares of b) and the heights h0 and h1 (shares of the cap): a flat upright end of a strip, leant back. */
function slice8(r0, h0, r1, h1) { return { type: "group", vars: { ra: `b * ${r0}`, rb: `max(0.02, b * ${r1})`, ya: `cap + capHeight * ${h0}`, yb: `cap + capHeight * ${h1}`, run: "ra - rb", up: "yb - ya", sl: "sqrt(run * run + up * up)", q: "run < up ? run / up : up / run", lean: "run < up ? 57.3 * q / (1 + 0.281 * q * q) : 90 - 57.3 * q / (1 + 0.281 * q * q)" }, offset: [0, "ya", "ra"], rotate: ["0 - lean", 0, 0], children: [{ type: "along", on: "front", spacing: 1000, width: 0.02, between: { type: "strip", on: "left", offset: ["length / 2", 0, -0.06], material: "slateWall", color: ONE, uv: PL, step: 1000, smooth: false, caps: true, profile: [[`0 - ra * ${T8}`, 0], [`0 - rb * ${T8}`, "sl"], [`rb * ${T8}`, "sl"], [`ra * ${T8}`, 0]] } }] }; }

const spot = (kit, name, position, angle, size, params, seed = 1) => ({ kit, name, seed, shape: { type: "spot", position, angle, size }, params });
import { wall } from "./kirche.mjs";
export const kits = [stoneHouse, turret, wall];
export const structures = [
  spot("stone-gable-house", "Hohe Schule", [-30.83, 0, 36.33], -176.3, [9.01, 15.66, 31.2], { pitch: 61, floors: 2, oriel: true, orielAt: 0.3, cross: 3, crossSide: "right", crossTo: 9.5 }, 7),
  spot("stair-turret", "Hohe Schule, Treppenturm", [-37.28, 0, 46.0], 3, [4.1, 12, 4.1], { low: "stone", lowHeight: 6.2, capHeight: 2.9, windows: 2 }, 3),
  spot("stair-turret", "Hohe Schule, Eckturm", [-49.36, 0, 49.9], 3, [3.1, 10.6, 3.1], { low: "timber", lowHeight: 5.7, capHeight: 2.3, wood: "red" }, 4),
  // the wall to the street: low, high with the round gate, low again
  ...[["Hohe Schule, Hofmauer 1", [-36.45, 21.55], [-38.5, 21.75], 2.9], ["Hohe Schule, Tor", [-38.5, 21.75], [-42.5, 22.15], 3.5, 2], ["Hohe Schule, Hofmauer 2", [-42.5, 22.15], [-49.45, 22.85], 2.9]].map(([name, a, b, height, at], i) => ({ kit: "rubble-wall", name, seed: 11 + i, shape: { type: "line", closed: false, smooth: false, points: [[a[0], 0, a[1]], [b[0], 0, b[1]]], ...(at ? { openings: [{ at, width: 2.7, kind: "gate" }] } : {}) }, params: { height, thick: 0.6, stone: "warm", coping: at ? "rough" : "slate", spring: 1.75, arch: 1.15 } })),
  // a last course and the slate roof over the arch
  { kit: "rubble-wall", name: "Hohe Schule, Tordach", seed: 15, shape: { type: "line", closed: false, smooth: false, points: [[-38.4, 3.48, 21.74], [-42.6, 3.48, 22.16]] }, params: { height: 0.4, thick: 0.66, stone: "warm", coping: "slate" } },
];
export const covers = [344], replaces = ["Schulhofstraße 3"];

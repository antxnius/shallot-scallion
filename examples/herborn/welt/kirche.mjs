// The town church, and the kits for the towers and the wall of the town.
// Kits: town-church, town-tower, rubble-wall. Every flat piece of any outline is the closed end of a short strip ("poly").
import { num, pick, P, lin, colour } from "./stadthaus.mjs"; import { tree } from "./platz.mjs";
const yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def }), group = (...children) => ({ type: "group", children }), R = (v) => Math.round(v * 1000) / 1000, N = (v) => (typeof v === "number" ? R(v) : v);
const any = { length: [0.3, 3.2], height: [0.3, 3.2], width: [0.3, 3.2] }, part = (p, more) => ({ type: "part", part: p, ...more });
const STONE = { grey: [1.28, 1.27, 1.26], warm: [1.5, 1.3, 1.04], dark: [0.85, 0.84, 0.85], red: lin("#c08a78") }, PLASTER = { white: [1.16, 1.15, 1.12], cream: lin("#f0e2bf"), ochre: lin("#dcb877"), grey: lin("#c9c9c4"), rose: lin("#dfb3a2") };
const S = (k) => ["sr", "sg", "sb"].map((e) => (k ? `${e} * ${k}` : e)), M = (k) => ["mr", "mg", "mb"].map((e) => (k ? `${e} * ${k}` : e)),
  // s: tone of cut stone and small parts; m: the same tone on the picture castleStone, which is warm by itself.
  MASONRY = { grey: [0.52, 0.65, 0.97], warm: [0.62, 0.64, 0.68], dark: [0.34, 0.42, 0.6], red: [0.48, 0.41, 0.5] }, SV = { ...colour("s", "stone", STONE), ...colour("m", "stone", MASONRY) }, W = (k) => ["wr", "wg", "wb"].map((e) => (k ? `${e} * ${k}` : e));
const stone = (def) => pick(def, "Stein", "Stone", [["grey", "Grau", "Grey"], ["warm", "Warm", "Warm"], ["dark", "Dunkel", "Dark"], ["red", "Rötlich", "Reddish"]]);
const UV = { castleStone: [3.2, 3.2], castleStoneSide: [3.2, 3.2], slate: [3.2, 3.2], slateSide: [3.2, 3.2], slateWall: [2.6, 2.6], slateWallSide: [2.6, 2.6], plaster: [3, 3], plasterSide: [3, 3], ashlar: [2.4, 2.4], ashlarSide: [2.4, 2.4], slabs: [1.8, 1.8], lawn: [3, 3] };
/** A smaller box in the middle of the present one, X along it. */
const box = (L, node, { height, width, ...more } = {}) => ({ type: "along", spacing: 1000, margin: [`max(0, length / 2 - (${L}) / 2)`, `max(0, length / 2 - (${L}) / 2)`], ...(height === undefined ? {} : { height }), ...(width === undefined ? {} : { width }), ...more, between: node });
/** A box of the same place whose X runs along Z: for things pushed through from front to back. Its length is the width. */
const through = (node, more = {}) => ({ type: "along", on: "right", spacing: 1000, offset: ["-length / 2", 0, 0], ...more, between: node });
const strip = (material, color, profile, more = {}) => ({ type: "strip", on: "base", material, color, uv: UV[material], step: 1000, smooth: false, profile, ...more });
const around = (material, color, profile, more = {}) => ({ type: "along", on: "outline", spacing: 1000, ...more, between: strip(material, color, profile) });
/** A flat piece of any outline [[z, y] ...] that looks along +X, `thick` deep behind x = 0. Name the points clockwise. */
export const poly = (material, color, points, { thick = 0.06, uv, ...more } = {}) => ({ type: "group", ...more, children: [box(thick, strip(material, color, points.map((p) => p.map((v) => (typeof v === "string" ? v.replace(/\bindex\b/g, "ri") : v))), { caps: true, ...(uv ? { uv } : {}) }), { offset: [typeof thick === "number" ? -thick / 2 : `-(${thick}) / 2`, 0, 0] })] });
const rect = (w, y0, y1) => [[`-(${w}) / 2`, y0], [`-(${w}) / 2`, y1], [`(${w}) / 2`, y1], [`(${w}) / 2`, y0]];
/** Ring of `n` flat sides; +X of each points outwards. */
const ring = (n, node, more = {}) => ({ type: "repeat", count: n, ring: 0, ...more, node: { type: "group", vars: { ri: "index" }, children: [node] } });
/** One course of a many-sided roof: from the apothem a0 at the height y0 inwards to a1 with a pitch. */
const course = (n, a0, a1, y0, pitch, material, color, more = {}) => ring(n, poly(material, color, [[`-(${a0}) * ${T(n)}`, 0], [`-(${a1}) * ${T(n)}`, `((${a0}) - (${a1})) / cos(${pitch})`], [`(${a1}) * ${T(n)}`, `((${a0}) - (${a1})) / cos(${pitch})`], [`(${a0}) * ${T(n)}`, 0]], { offset: [a0, y0, 0], rotate: [0, 0, `90 - (${pitch})`] }), more);
const T = (n) => (typeof n === "number" ? R(Math.tan(Math.PI / n)) : `tan(180 / ${n})`);
/** Points of a round arch from right to left. */
const arc = (r, y, n, rise = r, c = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n, q = (v, f) => (typeof v === "number" ? R(v * f) : `(${v}) * ${R(f)}`); return [c === 0 ? q(r, Math.cos(a)) : `${c} + ${q(r, Math.cos(a))}`, `${y} + ${q(rise, Math.sin(a))}`]; });
/** The same flat piece on the front and on the back, `out` from the middle. */
const bothSides = (material, color, points, out, { thick = 0.3, ...more } = {}) => ({ type: "repeat", count: 2, ring: 0, rotate: [0, -90, 0], ...more, node: poly(material, color, points, { offset: [out, 0, 0], thick }) });
const gateRing = (r, r2, y, rise = r, rise2 = r2) => [[`-(${r2})`, 0], ...arc(r2, y, 10, rise2).reverse(), [r2, 0], [r, 0], ...arc(r, y, 10, rise), [`-(${r})`, 0]];
// The model is bright red; on a weathered roof it is a dark oxblood.
const OXBLOOD = [0.62, 0.6, 0.6], DARKHOLE = [0.035, 0.035, 0.04], IRON = [0.11, 0.115, 0.12], LEAF = { type: "choice", options: [{ node: part("ivy0", { tint: [1.5, 1.6, 1.1], length: 2.15, height: 1.95, width: 0.5 }) }, { node: part("ivy1", { tint: [1.5, 1.6, 1.1], length: 2.15, height: 1.95, width: 0.5 }) }] };

// Inside `poly` the number of the side is `ri`, because its own box counts anew.

// ---- tower ----------------------------------------------------------------------------------------
export const tower = {
  id: "town-tower", version: "0.1.0", name: { en: "Town tower", de: "Stadtturm" }, shape: "spot", tags: ["town", "tower", "wall"], defaultSize: [6, 20, 6],
  description: { en: "Tower of a town wall, round, eight-sided or square, with or without a gate. The height goes to the tip of the roof.", de: "Turm einer Stadtmauer, rund, achteckig oder viereckig, mit oder ohne Tor. Die Höhe reicht bis zur Dachspitze." },
  params: {
    plan: pick("round", "Grundriss", "Plan", [["round", "Rund", "Round"], ["eight", "Achteckig", "Eight-sided"], ["square", "Viereckig", "Square"]]), stone: stone("grey"),
    roof: pick("spire", "Dach", "Roof", [["spire", "Spitze, achteckig", "Spire, eight-sided"], ["cone", "Kegel", "Cone"], ["hip", "Walmdach (viereckig)", "Hipped (square)"], ["none", "Ruine ohne Dach", "Ruin without a roof"]]),
    pitch: num(10, 80, 1, 66, "Dachneigung", "Roof pitch", "°"), flare: num(0, 1.5, 0.05, 0.6, "Dachfuß, flacher", "Flared foot", "m"), overhang: num(0, 0.8, 0.05, 0.3, "Dachüberstand", "Overhang", "m"),
    head: pick("stone", "Oberstes Geschoss", "Top storey", [["none", "Ohne", "None"], ["stone", "Stein auf Rundbogenfries", "Stone on round arches"], ["band", "Stein auf Kragsteinen", "Stone on corbels"], ["slate", "Schiefer mit Fenstern", "Slate with windows"]]),
    headHeight: num(1, 5, 0.1, 2.6, "Höhe des obersten Geschosses", "Height of the top storey", "m"), jut: num(0, 0.8, 0.05, 0.25, "Auskragung", "Projection", "m"),
    slits: num(0, 5, 1, 2, "Reihen Schießscharten", "Rows of slits"), door: yes(false, "Tür", "Door"), finial: num(0, 1.8, 0.1, 1, "Wetterfahne, Größe", "Weather vane, size"),
    gate: num(0, 5, 0.1, 0, "Torweite (viereckig)", "Width of the gate (square)", "m"), gateHeight: num(2, 6, 0.1, 3.7, "Torhöhe", "Height of the gate", "m"), filling: yes(false, "Fachwerk im Spitzbogen", "Timber in a pointed arch"),
    dormers: num(0, 2, 1, 0, "Gauben", "Dormers"), ivy: num(0, 1, 0.05, 0, "Efeu, Höhe", "Ivy, height"), ivyWide: num(0.1, 1, 0.05, 0.6, "Efeu, Umfang", "Ivy, girth"), ivyAt: num(0, 1, 0.05, 0, "Efeu, Seite", "Ivy, side"),
  },
  parts: {
    window: P("rwFar", [1, 1.5, 0.1], "x", { variant: 0 }), door: P("townDoor", [1.15, 2.5, 0.16], "y", { variant: 1 }, any), corbel: P("townHead", [0.17, 0.17, 0.24], "x", undefined, { length: [0.3, 4], height: [0.3, 4], width: [0.3, 4] }),
    finial: P("kwFinial", [1, 2.6, 0.36], "y", undefined, { length: [0.2, 3], height: [0.2, 3], width: [0.2, 3] }), dormer: P("kwDormer", [1.3, 1.9, 1.5], "x", { variant: 0 }, any), timber: P("kwTimber", [4.3, 5.9, 0.16], "x", undefined, any), ...Object.fromEntries([0, 1].map((v) => ["ivy" + v, P("kwIvy", [1.95, 1.72, 0.44], "x", { variant: v }, any)])),
  },
  root: { type: "group", vars: { ...SV,
    sq: "plan == 'square'", n: "plan == 'round' ? 24 : 8", a: "min(length, width) / 2", top: "head == 'none' ? 0 : headHeight", ah: "a + (head == 'none' ? 0 : jut)", m: "roof == 'cone' ? 16 : 8", ae: "ah + overhang", am: "max(0.2, ae - flare)", low: "pitch * 0.62",
    ev: "roof == 'none' ? height : sq ? height - a * tan(pitch) : height - (ae - am) * tan(low) - am * tan(pitch) + overhang * tan(low)", hs: "ev - top", f: "2 * a * tan(180 / n)", ue: "n * f / max(1, round(n * f / 3.2))", gr: "gate / 2", gs: "gateHeight - gr", stretch: "1" },
    collider: { size: ["length", "ev", "width"], offset: [0, 0, 0] }, children: [
      // round or eight-sided: the picture of the stones goes on from side to side
      { type: "group", when: "!sq", children: [
        ring("n", poly("castleStone", M(), [["index * f", -0.02], ["index * f", "hs + (top > 0 ? 0.3 : roof == 'none' ? 0 : -0.12)"], ["(index + 1) * f", "hs + (top > 0 ? 0.3 : roof == 'none' ? 0 : -0.12)"], ["(index + 1) * f", -0.02]], { offset: ["a", 0, "-(index + 0.5) * f"], uv: ["ue", 3.2] })),
        ring("n", poly("castleStone", M(0.8), [["-ft", -0.02], ["-ft", 0.5], ["ft", 0.5], ["ft", -0.02]], { offset: ["a + 0.12", 0, 0], uv: [3.2, 3.2], thick: 0.2, vars: { ft: "(a + 0.12) * tan(180 / n)" } })),
        // slits, one above the other, turned a little from row to row
        { type: "repeat", when: "slits > 0", count: "slits", center: false, step: [0, "(hs - 3) / max(1, slits)", 0], node: { type: "group", vars: { up: "index" }, children: [ring(4, { type: "group", children: [poly("plaster", DARKHOLE, rect(0.2, 0, 0.95), { offset: ["a + 0.025", 2.6, 0] }), poly("ashlar", S(0.5), rect(0.42, -0.14, 1.12), { offset: ["a + 0.015", 2.6, 0] })] }, { rotate: [0, "up * 45", 0] })] } },
        // top storey of stone: small round arches or corbels carry it
        { type: "group", when: "head == 'stone'", vars: { fh: "2 * ah * tan(180 / n)", q: "fh / 4" }, children: [
          ring("n", poly("castleStone", M(1.06), [["-fh / 2", 0], ["-fh / 2", "ev - hs + 0.35"], ["fh / 2", "ev - hs + 0.35"], ["fh / 2", 0], ...arc("q * 0.74", 0.28, 4, "q * 0.74", "q"), ["q * 0.26", 0], ["-q * 0.26", 0], ...arc("q * 0.74", 0.28, 4, "q * 0.74", "-q"), ["-fh / 2 + q * 0.26", 0]], { offset: ["ah", "hs - 0.35", 0], thick: "jut + 0.05", uv: ["ue", 3.2] })),
        ] },
        { type: "group", when: "head == 'band'", vars: { fh: "2 * ah * tan(180 / n)" }, children: [
          ring("n", poly("castleStone", M(0.95), [["index * fh", 0], ["index * fh", "ev - hs"], ["(index + 1) * fh", "ev - hs"], ["(index + 1) * fh", 0]], { offset: ["ah", "hs", "-(index + 0.5) * fh"], thick: "jut + 0.05", uv: ["ue", 3.2] })),
          ring("n * 3", part("corbel", { rotate: [0, 90, 0], length: 0.2, height: 0.24, width: "jut + 0.1", offset: ["a + jut / 2", "hs - 0.24", 0], tint: S(0.3) })),
        ] },
        ring("n", { type: "group", when: "mod(index, 2) == 0", children: [poly("plaster", DARKHOLE, rect(0.42, 0, 0.75), { offset: ["ah + 0.012", "ev - min(1.45, headHeight * 0.62)", 0] })] }, { when: "head == 'stone'" }),
        ring("n", { type: "group", when: "mod(index, 2) == 0", children: [poly("plaster", DARKHOLE, rect(0.5, 0, 0.55), { offset: ["ah + 0.012", "ev - 0.95", 0] })] }, { when: "head == 'band'" }),
        // top storey of slate, always eight-sided, on a slated skirt
        { type: "group", when: "head == 'slate'", vars: { s8: R(Math.tan(Math.PI / 8)) }, children: [
          ring(8, poly("slateWall", [1, 1, 1], rect("2 * ah * s8", "hs + 1.15", "ev + 0.02"), { offset: ["ah", 0, 0] })),
          ring(8, poly("slateWall", [0.9, 0.9, 0.92], [["-(a + 0.1) * s8", 0], ["-(ah + 0.13) * s8", 1.3], ["(ah + 0.13) * s8", 1.3], ["(a + 0.1) * s8", 0]], { offset: ["a + 0.07", "hs - 0.1", 0], rotate: [0, 0, "-asinish"], thick: 0.05 }), { vars: { asinish: "jut * 44" } }),
          ring(8, part("window", { rotate: [0, 90, 0], length: "min(1, ah * 0.33)", height: "min(1.55, ev - hs - 1.6)", offset: ["ah + 0.05", "hs + 1.5", 0] })),
        ] },
        // roof
        { type: "group", when: "roof == 'spire' || roof == 'cone'", vars: { y1: "ev - overhang * tan(low)" }, children: [
          course("m", "ae", "am", "y1", "low", "slate", [1, 1, 1]), course("m", "am", "0.02", "y1 + (ae - am) * tan(low)", "pitch", "slate", [1, 1, 1]), course("m", "ae - 0.02", "a - 0.2", "y1 - 0.05", 3, "slate", [0.35, 0.3, 0.28]),
        ] },
        { type: "group", when: "roof == 'none'", children: [course("n", "a + 0.01", "0.05", "hs - 0.02", 4, "castleStone", M(0.8)), ring("n", poly("castleStone", M(0.95), rect("f", 0, "0.15 + 0.35 * rand(index + 5)"), { offset: ["a + 0.002", "hs", 0], thick: 0.55 }))] },
        { type: "group", when: "ivy > 0", children: [ring("n", { type: "group", vars: { side: "index", far: "abs(mod(index / n - ivyAt + 0.5, 1) - 0.5) * 2" }, when: "far < ivyWide", children: [{ type: "repeat", count: "floor((hs + top * 0.4) * ivy * (1 - 0.55 * pow2) / 1.4 * (0.85 + 0.3 * rand(side)))", vars: { pow2: "far * far / (ivyWide * ivyWide)" }, center: false, step: [0, 1.4, 0], node: { type: "group", id: "leaf", offset: ["(index * 1.4 > hs - 1.2 ? ah : a) + 0.18", 0, 0], rotate: [0, 90, 0], jitter: { shade: 0.15 }, children: [LEAF] } }] })] },
        { type: "group", when: "door", offset: [0, 0, "a + 0.02"], children: [part("door", { length: 1.1, height: 2.2, tint: lin("#6b3d27") })] },
      ] },
      // square, if wanted with a gate from front to back
      { type: "group", when: "sq", children: [
        { type: "group", when: "gate > 0", children: [
          through(strip("castleStone", M(), [["-wide / 2 + 0.01", 0], ["-wide / 2 + 0.01", "ev"], ["wide / 2 - 0.01", "ev"], ["wide / 2 - 0.01", 0], ["gr", 0], ...arc("gr", "gs", 10), ["-gr", 0]], { caps: true }), { vars: { wide: "length" } }),
          bothSides("ashlar", S(0.72), gateRing("gr - 0.02", "gr + 0.42", "gs"), "width / 2 + 0.05"),
        ] },
        { type: "along", on: "front", when: "gate == 0", spacing: 1000, between: strip("castleStoneSide", M(), [[0, "ev"], [0, 0]]) }, { type: "along", on: "back", when: "gate == 0", spacing: 1000, between: strip("castleStoneSide", M(), [[0, "ev"], [0, 0]]) },
        ...["left", "right"].map((on) => ({ type: "along", on, spacing: 1000, between: strip("castleStoneSide", M(0.94), [[0, "ev"], [0, 0]]) })),
        { type: "roof", when: "roof != 'none'", style: "hip", pitch: "pitch", base: "ev - 0.1", overhang: [0, "overhang"], surface: { material: "slate", uv: [3.2, 3.2], thickness: 0.14 } },
        around("plasterSide", lin("#5b3a2c"), [[0, "ev - 0.02"], [0.1, "ev - 0.03"], [0.1, "ev - 0.25"], [0, "ev - 0.3"]]),
        part("timber", { when: "filling", offset: [0, "gateHeight + 0.75", "width / 2 + 0.09"], length: "min(length * 0.63, 5)", height: "min(ev - gateHeight - 1.9, length * 0.92)" }),
        { type: "repeat", when: "slits > 0", count: 4, ring: 0, node: { type: "group", when: "index != 3 || !filling", vars: { e: "(mod(index, 2) == 0 ? length : width) / 2" }, children: [{ type: "repeat", count: "slits", center: false, step: [0, "(ev - gateHeight - 2.5) / max(1, slits)", 0], node: poly("plaster", DARKHOLE, rect(0.26, 0, 1), { offset: ["e + 0.015", "gateHeight + 1.6", "0.25 * (mod(index, 2) - 0.5)"] }) }] } },
        { type: "repeat", when: "dormers > 0", count: "dormers", ring: 0, rotate: [0, -90, 0], node: { type: "group", offset: ["width / 2 - 0.75", "ev + 0.75 * tan(pitch) - 0.15", 0], rotate: [0, 90, 0], children: [part("dormer", { length: 1.5, height: 2.1, width: 1.1 })] } },
        { type: "group", when: "ivy > 0", children: [{ type: "along", on: "right", spacing: 1.6, between: { type: "repeat", count: "floor(ev * ivy / 1.4 * (0.75 + 0.5 * rand(index)))", center: false, step: [0, 1.4, 0], node: { type: "group", id: "leafs", offset: [0, 0, 0.18], jitter: { shade: 0.15 }, children: [LEAF] } } }] },
      ] },
      part("finial", { when: "finial > 0 && roof != 'none'", offset: [0, "height - 0.35 * finial", 0], length: "finial", height: "2.6 * finial", width: "0.36 * finial" }),
    ] },
};

// ---- wall -----------------------------------------------------------------------------------------
export const wall = {
  id: "rubble-wall", version: "0.2.0", name: { en: "Town wall", de: "Stadtmauer" }, shape: "line", tags: ["town", "wall"],
  description: { en: "Wall of rubble, from a low garden wall to a town wall. Gates get a round arch; the drawn heights count.", de: "Mauer aus Bruchstein, von der niedrigen Brüstung bis zur Stadtmauer. Tore bekommen einen Rundbogen; es gilt die gezeichnete Höhe." },
  params: { height: num(0.4, 9, 0.1, 4, "Höhe", "Height", "m"), thick: num(0.25, 3, 0.05, 1, "Dicke", "Thickness", "m"), stone: stone("grey"), coping: pick("slabs", "Mauerkrone", "Top", [["rough", "Roh", "Rough"], ["slabs", "Platten", "Slabs"], ["slate", "Schieferdach", "Slate roof"], ["walk", "Wehrgang mit Brüstung", "Wall walk with parapet"]]), ragged: num(0, 2, 0.1, 0, "Abgebrochen", "Broken off", "m"), spring: num(0.3, 4, 0.1, 1.6, "Torbogen beginnt bei", "Arch begins at", "m"), arch: num(0.3, 3, 0.1, 1.2, "Stich des Bogens", "Rise of the arch", "m"), piers: num(0, 60, 1, 0, "Abstand der Stützpfeiler (0: keine)", "Spacing of the buttresses (0: none)", "m"), ivy: num(0, 1, 0.05, 0, "Efeu", "Ivy") },
  parts: { ivy0: P("rhIvy", [2.1, 2.1, 0.36], "y", { variant: 0 }, any), ivy1: P("rhIvy", [2.1, 2.1, 0.36], "y", { variant: 1 }, any) },
  root: { type: "group", vars: { ...SV, half: "thick / 2", hh: "param.height" }, children: [
    strip("castleStoneSide", M(), [["-half", -0.02], ["-half", "hh"], ["half", "hh"], ["half", -0.02]], { on: "path", ground: "shape", caps: true, collider: true }),
    strip("slabs", [0.8, 0.8, 0.8], [["-half - 0.06", "hh - 0.01"], ["-half - 0.06", "hh + 0.1"], ["half + 0.06", "hh + 0.1"], ["half + 0.06", "hh - 0.01"]], { on: "path", ground: "shape", caps: true, when: "coping == 'slabs'" }),
    strip("slateSide", [1, 1, 1], [["-half - 0.15", "hh - 0.06"], ["-half - 0.15", "hh"], [0, "hh + 0.15 + half * 0.7"], ["half + 0.15", "hh"], ["half + 0.15", "hh - 0.06"]], { on: "path", ground: "shape", caps: true, when: "coping == 'slate'" }),
    strip("castleStoneSide", M(0.95), [["-half - 0.02", "hh - 0.1"], ["-half - 0.02", "hh + 1.5"], ["-half + 0.45", "hh + 1.5"], ["-half + 0.45", "hh"]], { on: "path", ground: "shape", caps: true, when: "coping == 'walk'" }),
    { type: "along", when: "ragged > 0", on: "path", ground: "shape", spacing: 1.3, width: "thick", height: 1, id: "broken", between: { type: "group", vars: { up: "hh + ragged * (0.15 + 0.85 * random)" }, children: [strip("castleStoneSide", M(), [["-half + 0.01", "hh - 0.02"], ["-half + 0.06", "up"], ["half - 0.05", "up"], ["half - 0.01", "hh - 0.02"]], { caps: true })] } },
    { type: "along", on: "path", ground: "shape", spacing: 1000, height: "hh", width: "thick", openings: { gate: { type: "group", vars: { gl: "length / 2" }, children: [
      through(strip("castleStoneSide", M(), [["-gl", "spring"], ["-gl", "hh"], ["gl", "hh"], ["gl", "spring"], ...arc("gl", "spring", 10, "arch")], { caps: true })),
      bothSides("castleStone", M(0.72), [["-gl", "spring"], ["-gl", "min(hh, spring + 0.5)"], ...arc("gl", "spring + 0.42", 10, "arch").reverse().slice(1, -1), ["gl", "min(hh, spring + 0.5)"], ["gl", "spring"], ...arc("gl", "spring", 10, "arch")], "thick / 2 + 0.04", { when: "hh > spring + arch + 0.5", thick: 0.045 }),
      // Above the ring the same courses as in the wall, and the darker stones of the arch go down to the ground on both sides.
      strip("castleStoneSide", M(), [["-half - 0.012", "spring + arch + 0.25"], ["-half - 0.012", "hh - 0.01"], ["half + 0.012", "hh - 0.01"], ["half + 0.012", "spring + arch + 0.25"]], { when: "hh > spring + arch + 0.5" }),
      { type: "repeat", count: 2, step: ["length + 0.59", 0, 0], node: { type: "along", spacing: 1000, margin: ["length / 2 - 0.3", "length / 2 - 0.3"], width: "thick + 0.08", between: strip("castleStoneSide", M(0.72), [[0, "spring"], [0, 0]], { on: "outline" }) } },
      // The top of the wall goes on over the gate.
      strip("slateSide", [1, 1, 1], [["-half - 0.15", "hh - 0.06"], ["-half - 0.15", "hh"], [0, "hh + 0.15 + half * 0.7"], ["half + 0.15", "hh"], ["half + 0.15", "hh - 0.06"]], { when: "coping == 'slate'" }),
      strip("slabs", [0.8, 0.8, 0.8], [["-half - 0.06", "hh - 0.01"], ["-half - 0.06", "hh + 0.1"], ["half + 0.06", "hh + 0.1"], ["half + 0.06", "hh - 0.01"]], { when: "coping == 'slabs'" }),
    ] } } },
    // Buttresses stand on the left of the line, outside the town.
    { type: "along", id: "piers", when: "piers > 0", on: "path", ground: "shape", spacing: "max(2, piers)", margin: ["piers / 2", "piers / 2"], cornerAngle: 90, post: { type: "group", when: "rand(1) < 0.85", children: [box("0.9 + 0.5 * rand(2)", group(strip("castleStoneSide", M(0.96), [["-half - 0.95", -0.02], ["-half - 0.8", "hh * 0.5"], ["0 - half", "hh * 0.78"], ["0 - half", -0.02]], { caps: true })))] } },
    { type: "along", id: "ivy", when: "ivy > 0", on: "path", ground: "shape", spacing: 3.4, cornerAngle: 90, margin: [3, 3], post: { type: "repeat", count: 2, step: [0, 0, 0], node: { type: "group", vars: { s: "index", grow: "0.9 + 0.9 * rand(4 + index)" }, when: "rand(1 + index) < ivy", rotate: [0, "s * 180", 0], children: [0, 1].map((v) => part("ivy" + v, { when: `(rand(8 + index) < 0.5) == ${v}`, length: "2.1 * grow", height: "min(hh + 0.1, 2.3 * grow)", offset: [0, 0, "half + 0.14"], tint: [1.2, 1.25, 1.05], jitter: { shade: 0.12 } })) } } },
  ] },
};

// ---- church ---------------------------------------------------------------------------------------
const LANTERN = [[2.28, 0], [2.14, 0.55], [1.78, 1.15], [1.15, 1.7], [0.62, 1.98], [0.44, 2.3], [0.34, 3.1], [0.5, 3.22], [0.46, 3.42], [0.1, 3.6]], deg = (v) => R((v * 180) / Math.PI), t8 = R(Math.tan(Math.PI / 8));
const dome = LANTERN.slice(1).map(([a1, y1], i) => { const [a0, y0] = LANTERN[i], l = Math.hypot(a0 - a1, y1 - y0); return ring(8, poly("slate", [1, 1, 1], [[-R(a0 * t8), 0], [-R(a1 * t8), R(l)], [R(a1 * t8), R(l)], [R(a0 * t8), 0]], { offset: [a0, y0, 0], rotate: [0, 0, deg(Math.atan2(a0 - a1, y1 - y0))], thick: 0.04 })); });
const buttress = (top, deep, wide = 0.95) => box(wide, group(strip("plaster", W(0.97), [[-0.6, 0], [-0.6, top], [0, top], [`${deep} * 0.55`, `${top} - 0.55`], [`${deep} * 0.55`, `${top} * 0.5`], [deep, `${top} * 0.5 - 0.35`], [deep, 0]], { caps: true }),
  box(wide + 0.14, group(strip("slateSide", [1, 1, 1], [[-0.6, `${top} + 0.06`], [0, `${top} + 0.06`], [`${deep} * 0.55 + 0.1`, `${top} - 0.5`], [`${deep} * 0.55 + 0.1`, `${top} - 0.58`]]), strip("slateSide", [1, 1, 1], [[`${deep} * 0.55 - 0.02`, `${top} * 0.5 + 0.08`], [`${deep} + 0.08`, `${top} * 0.5 - 0.32`], [`${deep} + 0.08`, `${top} * 0.5 - 0.4`]])))));
export const church = {
  id: "town-church", version: "0.1.0", name: { en: "Town church", de: "Stadtkirche" }, shape: "spot", tags: ["town", "church"], defaultSize: [43.4, 20, 19],
  description: { en: "Hall church with a west tower (-X) and a narrower choir with five sides of an octagon (+X). The height is the ridge of the nave, the width the nave.", de: "Saalkirche mit Westturm (-X) und schmalerem Chor mit fünf Seiten eines Achtecks (+X). Die Höhe ist der First des Langhauses, die Breite das Langhaus." },
  params: {
    wall: pick("white", "Putz", "Plaster", [["white", "Weiß", "White"], ["cream", "Creme", "Cream"], ["ochre", "Ocker", "Ochre"], ["grey", "Grau", "Grey"], ["rose", "Rosa", "Rose"]]),
    tower: num(0, 12, 0.1, 7.2, "Turm, Länge (0: keiner)", "Tower, length (0: none)", "m"), towerWide: num(3, 12, 0.1, 8, "Turm, Breite", "Tower, width", "m"), towerHeight: num(8, 40, 0.1, 20.9, "Turm, Höhe der Mauer", "Tower, height of the wall", "m"), lantern: num(0, 2, 0.05, 1, "Laterne auf dem Turm, Größe", "Lantern on the tower, size"), clock: yes(true, "Turmuhr", "Clock"),
    nave: num(6, 50, 0.1, 19.7, "Langhaus, Länge", "Nave, length", "m"), pitch: num(25, 65, 0.5, 39.5, "Dach des Langhauses", "Roof of the nave", "°"), hip: num(0, 0.7, 0.05, 0.4, "Abgewalmter Giebel", "Hipped gable"), bays: num(1, 8, 1, 3, "Fenster je Seite", "Windows on each side"), piers: yes(true, "Strebepfeiler hinten", "Buttresses at the back"), crossGable: yes(true, "Zwerchhaus hinten", "Cross gable at the back"), door: yes(true, "Seitentür", "Side door"), gallery: yes(true, "Emporentür am Turm", "Gallery door at the tower"),
    choir: num(5, 20, 0.1, 13.4, "Chor, Breite", "Choir, width", "m"), choirPitch: num(30, 65, 0.5, 48.5, "Dach des Chors", "Roof of the choir", "°"), choirDrop: num(0, 6, 0.1, 0.5, "First des Chors tiefer", "Ridge of the choir lower", "m"), buttress: num(0, 2, 0.1, 0.9, "Strebepfeiler am Chor", "Buttresses of the choir", "m"), sacristy: num(0, 5, 0.1, 3.6, "Sakristei, Größe", "Sacristy, size", "m"), dormers: yes(true, "Dachgauben", "Dormers"),
  },
  parts: {
    grid: P("kwPointed", [1.7, 5.6, 0.14], "x", { variant: 1 }, any), tracery: P("kwPointed", [1.7, 5.6, 0.14], "x", { variant: 0 }, any), round: P("kwRound", [1.2, 1.75, 0.12], "x", { variant: 0 }, any), louvre: P("kwRound", [1.2, 1.75, 0.12], "x", { variant: 1 }, any), clock: P("kwClock", [1.6, 1.6, 0.11], "x", undefined, any), door: P("kwDoor", [2.1, 3.4, 0.2], "y", undefined, any),
    dormer: P("kwDormer", [1.3, 1.9, 1.5], "x", { variant: 0 }, any), vent: P("kwDormer", [0.9, 0.75, 0.9], "x", { variant: 1 }, any), finial: P("kwFinial", [1, 2.6, 0.36], "y", undefined, { length: [0.2, 3], height: [0.2, 3], width: [0.2, 3] }), far: P("rwFar", [1, 1.5, 0.1], "x", { variant: 0 }), plain: P("townDoor", [1.15, 2.5, 0.16], "y", { variant: 1 }, any),
  },
  root: { type: "group", vars: { ...colour("w", "wall", PLASTER), hw: "width / 2", tp: "tan(pitch)", ev: "height - hw * tp", rise: "height - ev", ym: "height - rise * hip", hm: "rise * hip / tp", x0: "-length / 2 + tower", x1: "x0 + nave", cw: "choir / 2", xc: "length / 2 - cw", xe: "xc + cw * 0.4142", tq: "tan(choirPitch)", ce: "height - choirDrop - cw * tq", H: "height", oc: 0.4 }, collider: { size: ["length", "ev", "choir"], offset: [0, 0, 0] }, children: [
    // ---- nave
    box("nave", group(
      around("plasterSide", W(), [[0, "ev"], [0, 0]]), around("plasterSide", W(0.72), [[0, 0.55], [0.05, 0.5], [0.05, 0]]), around("plasterSide", W(0.95), [[0, "ev - 0.05"], [0.28, "ev - 0.08"], [0.28, "ev - 0.2"], [0.1, "ev - 0.45"], [0, "ev - 0.5"]]),
      strip("slateWall", [1.05, 1.05, 1.05], [["-hw", "ev"], ["-hm", "ym - 0.03"], ["hm", "ym - 0.03"], ["hw", "ev"]], { caps: true }),
      // windows: the side to the front has the door, the other one buttresses and the cross gable
      { type: "repeat", count: 2, ring: 0, rotate: [0, -90, 0], node: { type: "group", vars: { back: "index", b: "nave / bays" }, offset: ["hw + 0.01", 0, 0], rotate: [0, 90, 0], children: [
        { type: "repeat", count: "bays", step: ["b * 0.97", 0, 0], node: { type: "group", vars: { mid: "index == floor(bays / 2)" }, children: [part("grid", { length: 1.75, height: "min(ev * 0.49, 7)", offset: [0, "ev * 0.37", 0.07] }), part("round", { when: "!(mid && door && !back)", length: 1.6, height: 2.2, offset: [0, 1.15, 0.06] }), part("door", { when: "mid && door && !back", offset: [0, 0.14, 0.1] })] } },
        { type: "group", when: "back && piers", offset: [0, 0, -0.03], children: [{ type: "repeat", count: "bays + 1", step: ["b * 0.97", 0, 0], node: { type: "group", when: "index != 1 || !crossGable", offset: ["index == 0 ? 0.35 : index == count - 1 ? -0.35 : 0", 0, 0], children: [box(1.3, buttress("(ev * (index == count - 1 ? 0.92 : 0.8))", 1.45, 1.3))] } }] },
        { type: "repeat", when: "dormers", count: "bays", step: ["b * 0.85", 0, 0], node: group(part("dormer", { when: "!(back && crossGable) || index < bays - 1", tint: OXBLOOD, length: 1.3, height: 1.95, width: 2.3, offset: [0, "ev + 1.5 * tp - 0.12", -2.65] }), part("vent", { tint: OXBLOOD.map((v) => R(v * 0.7)), length: 1.45, height: 0.75, width: 1, offset: ["b * 0.4 * (index < count - 1)", "ev + hw * 0.62 * tp - 0.05", "-hw * 0.62 - 0.5"] })) },
        { type: "group", when: "back && crossGable", offset: ["nave / 2 - 3.3", 0, 0], children: [
          ...[-2.5, 2.5].map((x) => box("min(0.06, 1)", strip("slateWall", [1, 1, 1], [["-hw * 0.7", "ev - 0.1"], ["-hw * 0.7", "ev + 3.1"], [0.3, "ev + 3.1"], [0.3, "ev - 0.1"]], { caps: true }), { offset: [x, 0, 0] })),
          { type: "group", offset: [0, 0, 0.33], rotate: [0, -90, 0], children: [poly("slateWall", [1, 1, 1], [[-2.53, "ev - 0.1"], [-2.53, "ev + 3.1"], [0, "ev + 5.6"], [2.53, "ev + 3.1"], [2.53, "ev - 0.1"]])] },
          ...[0, 1].map((s) => ({ type: "group", offset: [0, "ev + 5.66", 0], children: [{ type: "group", rotate: [0, s * 180, 0], children: [{ type: "group", rotate: [0, 0, -44.6], children: [{ type: "group", offset: ["1.95", 0, 0], children: [box(3.9, strip("slate", [1, 1, 1], s ? [["-0.62", 0], ["-0.62", 0.1], ["hw * 0.8", 0.1], ["hw * 0.8", 0]] : [["-hw * 0.8", 0], ["-hw * 0.8", 0.1], [0.62, 0.1], [0.62, 0]], { caps: true }))] }] }] }] })),
          around("plasterSide", W(0.97), [[0, 0], [0, 0]], { when: "0" }),
          box(5.2, strip("plasterSide", W(0.95), [[0.02, "ev - 0.06"], [0.42, "ev - 0.08"], [0.42, "ev - 0.22"], [0.15, "ev - 0.5"], [0, "ev - 0.55"]], { caps: true })),
          { type: "repeat", count: 3, step: [1.35, 0, 0], node: part("far", { length: 1, height: 1.5, offset: [0, "ev + 1.1", 0.36] }) }, part("far", { length: 0.6, height: 0.8, offset: [0, "ev + 3.5", 0.36] }),
          { type: "repeat", count: 2, step: [5.1, 0, 0], node: part("far", { length: 0.95, height: 1.5, offset: [0, "ev + 1.1", -0.9], rotate: [0, "index ? 90 : -90", 0] }) },
        ] },
      ] } },
    ), { offset: ["(x0 + x1) / 2", 0, 0] }),
    box("nave + 0.3", group(
      strip("slateSide", [1, 1, 1], [["-hw - 0.45", "ev - 0.22"], ["-hw - 0.45", "ev - 0.1"], ["-hw + 1.1", "ev + 1.1 * tp"], ["-hm", "ym"], ["hm", "ym"], ["hw - 1.1", "ev + 1.1 * tp"], ["hw + 0.45", "ev - 0.1"], ["hw + 0.45", "ev - 0.22"]]),
      { type: "roof", when: "hip > 0", style: "hip", pitch: "pitch", base: "ym - 0.08 / cos(pitch)", surface: { material: "slate", uv: [3.2, 3.2], thickness: 0.08 } },
    ), { offset: ["(x0 + x1) / 2", 0, 0], width: "2 * hm" }),
    { type: "group", when: "gallery && tower > 0", offset: ["x0 - 0.02", 2.35, "towerWide / 2 + 0.95"], rotate: [0, -90, 0], children: [part("plain", { length: 1.05, height: 2.2, tint: lin("#7d8783") }), box(1.7, strip("slateSide", [1, 1, 1], [[0, 3], [1, 2.55], [1, 2.48], [0, 2.9]], { caps: true }))] },
    // ---- choir
    box("xe - x1", group(
      ...["front", "back"].map((on) => ({ type: "along", on, spacing: 1000, between: group(strip("plasterSide", W(), [[0, "ce"], [0, 0]]), strip("plasterSide", W(0.72), [[0, 0.55], [0.05, 0.5], [0.05, 0]]), strip("plasterSide", W(0.95), [[0, "ce - 0.05"], [0.24, "ce - 0.24 * tq - 0.05"], [0.24, "ce - 0.24 * tq - 0.2"], [0, "ce - 0.24 * tq - 0.45"]])) })),
      { type: "repeat", count: 2, ring: 0, rotate: [0, -90, 0], node: { type: "group", offset: ["cw + 0.01", 0, 0], rotate: [0, 90, 0], vars: { s: "index ? -1 : 1" }, children: [
        part("dormer", { when: "dormers", tint: OXBLOOD, length: 1.15, height: 1.6, width: 1.9, offset: ["-s * length * 0.26", "ce + cw * 0.35 * tq - 0.1", "-cw * 0.35 - 0.95"] }), part("dormer", { when: "dormers", tint: OXBLOOD, length: 1.15, height: 1.6, width: 1.9, offset: ["s * length * 0.08", "ce + cw * 0.35 * tq - 0.1", "-cw * 0.35 - 0.95"] }),
        part("tracery", { length: 1.6, height: "min(6, ce * 0.5)", offset: ["s * (length / 2 - 3.0)", "ce * 0.38", 0.07] }), part("tracery", { when: "length > 8", length: 1.6, height: "min(6, ce * 0.5)", offset: ["s * (length / 2 - 8.1)", "ce * 0.38", 0.07] }),
        { type: "group", when: "buttress > 0 && length > 8", offset: ["s * (length / 2 - 5.55)", 0, -0.03], children: [buttress("(ce - 1.2)", "buttress")] },
      ] } },
    ), { offset: ["(x1 + xe) / 2", 0, 0], width: "choir" }),
    box("xc - x1 + 1.5", strip("slateSide", [1, 1, 1], [["-cw - oc", "ce - oc * tq - 0.1"], ["-cw - oc", "ce - oc * tq"], [0, "H - choirDrop"], ["cw + oc", "ce - oc * tq"], ["cw + oc", "ce - oc * tq - 0.1"]]), { offset: ["(x1 + xc) / 2 - 0.75", 0, 0] }),
    { type: "group", offset: ["xc", 0, 0], children: [
      ring(8, { type: "group", when: "index < 2 || index == 7", children: [
        poly("plaster", W(), rect(`choir * ${t8}`, 0, "ce"), { offset: ["cw", 0, 0] }), poly("plaster", W(0.72), rect(`(choir + 0.1) * ${t8}`, 0, 0.5), { offset: ["cw + 0.05", 0, 0] }), poly("plaster", W(0.95), rect(`(choir + 0.4) * ${t8}`, "ce - 0.24 * tq - 0.3", "ce - 0.24 * tq - 0.05"), { offset: ["cw + 0.2", 0, 0], thick: 0.25 }),
        part("tracery", { rotate: [0, 90, 0], length: 1.7, height: "min(6, ce * 0.5)", offset: ["cw + 0.08", "ce * 0.38", 0] }),
      ] }),
      // five sides of the roof; the two at the sides only by half, behind them the roof goes on
      ring(8, { type: "group", when: "index < 3 || index > 5", vars: { k: `(cw + oc) * ${t8}`, sl: "(cw + oc) / cos(choirPitch)" }, children: [poly("slate", [1, 1, 1], [["index == 2 ? -0.05 : -k", 0], [0, "sl"], ["index == 6 ? 0.05 : k", 0]], { offset: ["cw + oc", "ce - oc * tq", 0], rotate: [0, 0, "90 - choirPitch"], thick: 0.08 })] }),
      { type: "repeat", when: "buttress > 0", count: 8, ring: 0, rotate: [0, 22.5, 0], node: { type: "group", when: "index < 2 || index > 5", offset: [`cw * ${R(1 / Math.cos(Math.PI / 8))} - 0.08`, 0, 0], rotate: [0, 90, 0], children: [buttress("(ce - 1.2)", "buttress")] } },
      part("finial", { offset: [0, "H - choirDrop - 0.25", 0], length: 0.4, height: 0.85, width: 0.16 }),
    ] },
    { type: "group", when: "sacristy > 0", offset: ["xc - 1.1", 0, "cw + sacristy * 0.42"], vars: { a: "sacristy", sh: "min(ce * 0.52, 6.3)" }, children: [
      ring(8, { type: "group", when: "index > 3 || index == 0", children: [poly("plaster", W(), rect(`2 * a * ${t8}`, 0, "sh"), { offset: ["a", 0, 0] }), poly("plaster", W(0.72), rect(`2 * (a + 0.05) * ${t8}`, 0, 0.5), { offset: ["a + 0.05", 0, 0] }), part("round", { when: "index > 4 && index < 8", rotate: [0, 90, 0], length: 1.3, height: 2.3, offset: ["a + 0.07", 1.9, 0] })] }), course(8, "a + 0.3", "0.05", "sh - 0.15", 34, "slate", [1, 1, 1]),
    ] },
    // ---- tower
    { type: "group", when: "tower > 0", offset: ["-length / 2 + tower / 2", 0, 0], children: [box("tower", group(
      around("plasterSide", W(), [[0, "towerHeight"], [0, 0]]), around("plasterSide", W(0.72), [[0, 0.6], [0.05, 0.55], [0.05, 0]]), around("plasterSide", W(0.93), [[0, "towerHeight - 6.3"], [0.07, "towerHeight - 6.35"], [0.07, "towerHeight - 6.5"], [0, "towerHeight - 6.55"]]), around("plasterSide", W(0.95), [[0, "towerHeight - 0.02"], [0.25, "towerHeight - 0.05"], [0.25, "towerHeight - 0.2"], [0, "towerHeight - 0.45"]]),
      { type: "roof", style: "hip", pitch: 27, base: "towerHeight - 0.05", overhang: [0, 0.42], surface: { material: "slate", uv: [3.2, 3.2], thickness: 0.12 } },
      { type: "repeat", count: 4, ring: 0, node: { type: "group", vars: { e: "(mod(index, 2) == 0 ? length : width) / 2" }, offset: ["e + 0.01", 0, 0], rotate: [0, 90, 0], children: [
        { type: "repeat", count: 2, step: [2.05, 0, 0], node: group(part("louvre", { length: 1.25, height: 1.65, offset: [0, "towerHeight - 2.95", 0.06] }), part("round", { length: 1.25, height: 1.65, offset: [0, "towerHeight - 5.55", 0.06] })) } ] } },
    ), { width: "towerWide" }),
      { type: "group", when: "lantern > 0", offset: [0, "towerHeight + 0.5", 0], scale: "lantern", children: [
        ring(8, group(poly("slateWall", [0.9, 0.9, 0.93], rect(3.7 * t8, 0, 4.4), { offset: [1.85, 0, 0] }), poly("plaster", W(0.97), rect(4.14 * t8, 4.05, 4.6), { offset: [2.07, 0, 0], thick: 0.3 }), poly("plaster", W(0.9), rect(3.86 * t8, 3.75, 4.1), { offset: [1.93, 0, 0], thick: 0.2 }),
          part("clock", { when: "clock && mod(index, 2) == 0", rotate: [0, 90, 0], length: 1.5, height: 1.5, offset: [1.91, 1.95, 0] }), part("louvre", { when: "!clock || mod(index, 2) == 1", rotate: [0, 90, 0], length: 1.15, height: 2.5, offset: [1.91, 1.15, 0] }))),
        { type: "group", offset: [0, 4.6, 0], children: [...dome, part("finial", { offset: [0, 3.4, 0], length: 1, height: 2.3, width: 0.3 })] },
      ] },
    ] },
  ] },
};

// ---- Herborn --------------------------------------------------------------------------------------
const spot = (kit, name, position, angle, size, params = {}, seed = 1) => ({ kit, name, seed, shape: { type: "spot", position, angle, size }, params });
export const kits = [church, tower, wall, tree];
/** The church stands on flat ground inside the town wall, nearer to the old town than the real one. */
export const structures = [
  spot("town-church", "Stadtkirche", [-100.25, 0, -27.83], 10.4, [42.6, 20, 19], { buttress: 0.8, gallery: false }),
  ...[[-114, 7, 7.6], [-100, 9.2, 8.2], [-86, 4.5, 7.8]].map(([x, z, tall], i) => spot("square-tree", "Linde am Kirchplatz", [x, 0, z], 70 * i, [5.6, 8, 5.6], { form: "round", tall, grate: false }, i + 1)),
];

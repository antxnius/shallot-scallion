// The town house: one rule for timber framing, slate, plaster and brick, from one storey to six.
// X along the street, +Z to the street. The height of the spot is the height of the ridge.
export const lin = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return Math.round((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * 1000) / 1000; });
export const num = (min, max, step, def, de, en, unit) => ({ type: step === 1 ? "integer" : "number", label: { en, de }, min, max, ...(step === 1 ? {} : { step }), default: def, ...(unit ? { unit } : {}) });
export const pick = (def, de, en, options) => ({ type: "choice", label: { en, de }, options: options.map(([value, d, e]) => ({ value, label: { en: e, de: d } })), default: def });
const yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def });
const any = (a, b) => ({ length: [a, b], height: [a, b], width: [a, b] });
export const P = (mesh, size, axis = "x", options, tolerance = any(0.15, 4)) => ({ mesh, size, axis, tolerance, ...(options ? { options } : {}) });
export const group = (...children) => ({ type: "group", children });
const part = (p, more) => ({ type: "part", part: p, ...more });

export const WOOD = { oxblood: lin("#6e2a2a"), red: lin("#9c3a33"), brown: lin("#5d3f2e"), black: lin("#37302c"), grey: lin("#8d8f94"), ochre: lin("#a9793f"), green: lin("#4d6152") };
export const WALL = { white: [1, 1, 0.99], cream: lin("#f0e2bf"), yellow: lin("#ead08c"), ochre: lin("#d3a768"), rose: lin("#dfb3a2"), green: lin("#bccbad"), blue: lin("#aebdca"), grey: lin("#c5c5c0"), sand: lin("#d8cab0"), brick: lin("#b88a74") };
export const TRIM = { white: [0.97, 0.97, 0.95], brown: lin("#6b3d27"), grey: lin("#9aa0a4"), anthracite: lin("#3c4045"), green: lin("#4a6a55"), red: lin("#7d2f2b") };
export const CLOTH = { none: [1, 1, 1], white: [0.95, 0.93, 0.88], red: lin("#a5362c"), green: lin("#3f6b4a"), blue: lin("#3d5f86"), orange: lin("#d9793a"), grey: lin("#85878a") };
/** "name == 'a' ? 0.1 : name == 'b' ? 0.2 : 0.3" for one channel of a table of colours. */
export const shade = (name, table, k) => { const e = Object.entries(table); return e.map(([n, c], i) => (i === e.length - 1 ? `${c[k]}` : `${name}=='${n}'?${c[k]}:`)).join(""); };
export const colour = (v, name, table) => Object.fromEntries([0, 1, 2].map((k) => [v + "rgb"[k], shade(name, table, k)]));
const C = (v) => [v + "r", v + "g", v + "b"];
const LOOKS = { plaster: 0, timber: 1, slate: 2, brick: 3, rubble: 4, ashlar: 5, yellowbrick: 6 };
const number = (name, table, other) => { const e = Object.entries(table); return e.map(([n, v]) => `${name}=='${n}'?${v}:`).join("") + other; };
/** Degrees of the angle whose tangent is a / b, good to a third of a degree. */
const atan = (a, b) => `(${a} < ${b} ? 57.3*(${a}/${b})/(1+0.281*(${a}/${b})*(${a}/${b})) : 90-57.3*(${b}/${a})/(1+0.281*(${b}/${a})*(${b}/${a})))`;

/** One upright surface over the whole box, in the material that `look` asks for. */
const skin = (top = "height", low = 0, extra = "1", v = "w", on) => [
  ["plaster", "look < 2", C(v), [3, 3]], ["slateWallSide", "look == 2", [1, 1, 1], [2, 2]], ["brickSide", "look == 3", [1, 1, 1], [1.5, 2]], ["rubbleSide", "look == 4", [1, 1, 1], [2.6, 2.6]], ["ashlarSide", "look == 5", [1, 1, 1], [2.4, 2.4]], ["brickYellowSide", "look == 6", [1, 1, 1], [1.5, 2]],
].map(([material, when, color, uv]) => ({ type: "strip", ...(on ? { on } : {}), when: extra === "1" ? when : `${when} && ${extra}`, material, color, uv, step: 1000, smooth: false, profile: [[0, top], [0, low]] }));

const tint = C("k");                                        // colour of the timber
const beam = (more) => part(["beam", "beamShort"], { tile: true, tint, jitter: { shade: 0.07 }, ...more });
const post = (more) => part(["post", "postShort"], { tile: true, tint, jitter: { shade: 0.07 }, ...more });
/** A slanting timber from (x0, y0) to (x1, y1), both expressions; x1 > x0 if lean is 1, x1 < x0 if it is -1. */
const strut = (run, rise, lean, x, y, more = {}) => ({ type: "group", vars: { bw: run, bh: rise }, when: "bh > 0.25 && bw > 0.15", offset: [x, y, 0.008], children: [{ type: "group", vars: { ba: atan("bw", "bh") }, children: [post({ rotate: [0, 0, `${lean === 1 ? "-" : ""}ba`], height: "sqrt(bw*bw+bh*bh)", width: 0.13, length: 0.15, ...more })] }] });

const windows = (y, w, h, when, glass = 0) => ({ type: "group", when, offset: [0, y, 0.028], children: [
  part("window", { when: `${w} >= 0.72 && ${h} >= 1.1 && bars`, length: w, height: h, tint: C("c") }),
  part("windowPlain", { when: `${w} >= 0.72 && ${h} >= 1.1 && !bars`, length: w, height: h, tint: C("c") }),
  part("windowSmall", { when: `${w} < 0.72 || ${h} < 1.1`, length: w, height: h, tint: C("c") }),
  { type: "choice", id: "glass" + glass, options: [5, 3, 3, 1].map((weight, v) => ({ weight, node: part("glass" + v, { length: `${w} - 0.13`, height: `${h} - 0.13`, offset: [0, 0.06, 0.006] }) })) },
] });

const SILL = 0.19, PLATE = 0.17;
/** The wall of one storey on one side of the house. */
const facade = {
  type: "group",
  vars: {
    s: "segment",
    kd: "s == 0 ? 2 : s == 1 ? eR : s == 2 ? eB : eL",
    tim: "look == 1 && kd > 0",
    shop: "s == 0 && f == 0 && ground == 'shop'",
    n: "max(1, round((length - 0.3) / bay))",
    yS: "max(0.55, min(0.95, h * 0.33))",
    wh: "min(windowHeight, h - yS - 0.3)",
    yH: "yS + wh",
    dr: "f == 0 && s == 0 && !shop ? floor(door * (n - 0.01)) : -1",
  },
  children: [
    ...skin("height", 0, "!shop"),
    { type: "strip", when: "s == 0 && f > 0 && jetty > 0.01", material: "plaster", color: tint, step: 1000, profile: [[0.02, 0], ["-jetty - 0.02", 0]], uv: [2, 2] },
    { type: "strip", when: "f == 0 && foot > 0 && kd > 0 && !shop && look != 4", material: "rubbleSide", color: [0.9, 0.9, 0.9], step: 1000, smooth: false, profile: [[0, "foot"], [0.05, "foot - 0.03"], [0.05, 0]], uv: [2.6, 2.6] },
    { type: "group", when: "tim", children: [
      beam({ length: "length + 0.05", height: SILL, offset: [0, 0, -0.022] }),
      beam({ length: "length + 0.03", height: PLATE, offset: [0, `h - ${PLATE}`, -0.03] }),
      beam({ length: "length", height: 0.13, width: 0.12, offset: [0, "yS - 0.1", -0.034] }),
      beam({ when: `h - yH > ${PLATE} + 0.16`, length: "length", height: 0.13, width: 0.12, offset: [0, "yH", -0.034] }),
    ] },
    { type: "repeat", when: "s == 0 && f > 0 && jetty > 0.01 && (look == 1 || style == 'timber')", count: "max(2, round(length / 0.85))", step: ["(length - 0.2) / max(1, round(length / 0.85) - 1)", 0, 0], node: part("head", { width: "jetty + 0.14", tint, offset: [0, -0.17, "-jetty / 2 - 0.03"] }) },
    { type: "along", when: "kd > 0 && !shop", spacing: "(length - 0.18) / n", margin: [0.09, 0.09], height: "h",
      post: post({ when: "tim", height: `h - ${SILL} - ${PLATE} + 0.02`, length: "index == 0 || index == count - 1 ? 0.22 : 0.17", offset: [0, SILL - 0.01, -0.03] }),
      between: { type: "group",
        vars: { p: "length", ix: "index", blank: "kd == 1 || ends && n > 3 && (ix == 0 || ix == n - 1) || n > 8 && ix == floor(n / 2)", dd: "ix == dr", w: "min(windowWidth, p - (tim ? 0.17 : 0.3))", lf: "ix == 0 || ix > 0 && ix * 2 < n - 1" },
        children: [
          windows("yS + 0.01", "w", "wh", "!blank && !dd"),
          part("sill", { when: "!blank && !dd && look != 1", length: "w + 0.12", height: 0.06, width: 0.16, offset: [0, "yS - 0.05", 0.06], tint: [0.55, 0.53, 0.5] }),
          { type: "repeat", when: "shutters && !blank && !dd && p > w + 0.9", count: 2, step: ["w + 0.47", 0, 0], node: part("shutter", { height: "wh", offset: [0, "yS", 0.03], tint: C("u") }) },
          part("flowers", { when: "flowers && s == 0 && f > 0 && f < 3 && !blank", length: "w + 0.05", offset: [0, "yS - 0.18", 0.16] }),
          { type: "group", when: "dd", children: [part(["door0", "door1"], { length: 1.15, height: "min(2.6, h - 0.35)", offset: [0, 0, 0.03], tint: C("u") }), part("sill", { length: 1.5, height: 0.14, width: 0.5, offset: [0, 0, 0.24], tint: [0.5, 0.48, 0.45] })] },
          // Below the windows: a short post, struts, curved crosses
          { type: "group", when: "tim && !blank && !dd", vars: { ph: `yS - 0.1 - ${SILL}`, kind: "ornament == 'rich' ? (ix + f) % 3 : ornament == 'crosses' ? 1 : ornament == 'struts' ? 0 : 3" }, offset: [0, SILL - 0.01, 0], children: [
            part("cross", { when: "kind == 1", length: "p - 0.16", height: "ph + 0.02", tint, offset: [0, 0, -0.022] }),
            part("crossBoss", { when: "kind == 2", length: "p - 0.16", height: "ph + 0.02", tint, offset: [0, 0, -0.02] }),
            post({ when: "kind == 3", height: "ph", length: 0.14, offset: [0, 0, -0.03] }),
            { type: "group", when: "kind == 0", children: [strut("p / 2 - 0.13", "ph", 1, "-p / 2 + 0.11", 0, { offset: [0, 0, -0.035] }), strut("p / 2 - 0.13", "ph", -1, "p / 2 - 0.11", 0, { offset: [0, 0, -0.035] })] },
          ] },
          // Bracing in the fields without a window
          { type: "group", when: "tim && blank && !dd", offset: [0, SILL - 0.02, 0], children: [
            { type: "group", when: "ix == 0", children: [strut("p - 0.2", `(h - ${SILL} - ${PLATE}) * 0.78`, -1, "p / 2 - 0.1", 0, { offset: [0, 0, -0.036] })] },
            { type: "group", when: "ix == n - 1 && n > 1", children: [strut("p - 0.2", `(h - ${SILL} - ${PLATE}) * 0.78`, 1, "-p / 2 + 0.1", 0, { offset: [0, 0, -0.036] })] },
            { type: "group", when: "n > 8 && ix == floor(n / 2) && kd == 2", children: [post({ height: `h - ${SILL} - ${PLATE}`, length: 0.15, offset: [0, 0, -0.03] }), strut("p / 2 - 0.12", "h * 0.6", 1, "-p / 2 + 0.1", 0, { offset: [0, 0, -0.036] }), strut("p / 2 - 0.12", "h * 0.6", -1, "p / 2 - 0.1", 0, { offset: [0, 0, -0.036] })] },
          ] },
        ] } },
    // A shop takes the whole ground floor: piers, windows with goods behind them, a board above, perhaps an awning
    { type: "group", when: "shop", vars: { ns: "max(1, round(length / 2.3))", ds: "floor(door * (max(1, round(length / 2.3)) - 0.01))", sh: "h - 0.5" }, children: [
      { type: "strip", material: "plaster", color: C("w"), step: 1000, profile: [[-0.02, "h"], [-0.02, "h - 0.6"]], uv: [3, 3] },
      beam({ length: "length + 0.06", height: 0.42, width: 0.2, offset: [0, "h - 0.52", 0.02], tint: C("u") }),
      beam({ length: "length + 0.14", height: 0.08, width: 0.3, offset: [0, "h - 0.11", 0.04], tint: C("u") }),
      { type: "strip", material: "plaster", color: [0.05, 0.05, 0.05], step: 1000, profile: [[-0.55, "sh"], [-0.55, 0]], uv: [3, 3] },
      { type: "along", spacing: "(length - 0.3) / ns", margin: [0.15, 0.15], height: "sh",
        post: post({ height: "sh", length: 0.3, width: 0.34, offset: [0, 0, -0.1], tint: C("u") }),
        between: { type: "group", vars: { q: "length - 0.3", dd: "index == ds" }, children: [
          { type: "group", when: "!dd", children: [part("shopFrame", { length: "q", height: "sh", offset: [0, 0, -0.1], tint: C("u") }), { type: "choice", id: "goods", options: [0, 1, 2].map((v) => ({ node: part("goods" + v, { length: "q - 0.06", height: "sh - 0.5", offset: [0, 0.46, -0.28] }) })) }] },
          { type: "group", when: "dd", children: [
            part("doorShop", { length: "min(1.25, q)", height: "sh", offset: ["-max(0, q - 1.25) / 2", 0.02, -0.12], tint: C("u") }),
            { type: "group", when: "q > 1.6", offset: ["0.625", 0, 0], children: [part("shopFrame", { length: "q - 1.25", height: "sh", offset: [0, 0, -0.1], tint: C("u") }), part("goods1", { length: "q - 1.3", height: "sh - 0.5", offset: [0, 0.46, -0.28] })] },
          ] },
          part("awning", { when: "awning != 'none'", length: "length", offset: [0, "h - 1.14", 0.72], tint: C("a") }),
        ] } },
    ] },
    part("pipe", { when: "s == 0 && f == floors - 1 && roof != 'flat'", height: "ev - 0.1", length: 0.1, width: 0.1, offset: ["length / 2 - 0.12", "h - ev", 0.09], tint: [0.34, 0.36, 0.38] }),
  ],
};

/** What stands on a gable: windows, and timbers if it is framed. The box is as long as the gable, `height` its rise. */
const gable = (turn) => ({
  type: "group",
  vars: { gk: turn === "z" ? "index == 1 ? 2 : eB" : "index == 0 ? eR : eL", look: "gl", G: "length", R: "height", lv: "max(1, floor((R - 0.3) / 2.3))", bg: "min(bay, 1.5)" },
  when: "height > 1.2 && (turnSame)".replace("(turnSame)", "gl >= 0"),
  children: [{ type: "repeat", id: "levels" + turn, when: "gk > 0", count: "lv", center: false, step: [0, 2.35, 0], node: { type: "group",
    vars: { y0: "index * 2.35", hw: "G / 2 * (1 - y0 / R)", lh: "min(2.35, R - y0)", ys: 0.62, wg: "min(windowHeight, 1.25)", half: "G / 2 * (1 - (y0 + ys + wg + 0.12) / R)", np: "max(0, 2 * floor((hw - 0.25) / bg) + (floor(half * 2 / bg) % 2))", ww: "min(windowWidth, bg - 0.17)" },
    children: [
      { type: "group", when: "look == 1", children: [
        beam({ when: "hw > 0.5", length: "2 * hw - 0.1", height: 0.19, offset: [0, 0, -0.02] }),
        beam({ when: "G / 2 * (1 - (y0 + ys) / R) > 0.5", length: "G * (1 - (y0 + ys) / R) - 0.1", height: 0.13, width: 0.12, offset: [0, "ys - 0.1", -0.034] }),
        beam({ when: "half > 0.45", length: "2 * half", height: 0.13, width: 0.12, offset: [0, "ys + wg", -0.034] }),
        { type: "repeat", count: "np + 1", step: ["bg", 0, 0], node: { type: "group", vars: { px: "abs((index - np / 2) * bg)", top: "min(lh, R * (1 - px / (G / 2)) - y0 - 0.12)" }, children: [post({ when: "top > 0.5", height: "top - 0.17", offset: [0, 0.17, -0.03] })] } },
        { type: "repeat", count: 2, step: ["hw", 0, 0], node: { type: "group", when: "hw > 1.6", vars: { mir: "index == 0 ? 1 : -1" }, children: [strut("min(0.9, hw * 0.25)", "min(1.5, hw * 0.4)", -1, "0.45", 0.17, { offset: [0, 0, -0.036], when: "mir > 0" }), strut("min(0.9, hw * 0.25)", "min(1.5, hw * 0.4)", 1, "-0.45", 0.17, { offset: [0, 0, -0.036], when: "mir < 0" })] } },
      ] },
      { type: "repeat", when: "gk == 2 && np > 0", count: "np", step: ["bg", 0, 0], node: { type: "group", vars: { wx: "abs((index - (np - 1) / 2) * bg) + bg / 2 - 0.05" }, children: [windows("ys + 0.01", "ww", "wg", "wx < half + 0.06 && !(np > 4 && look != 1 && index % 2 == 1)", turn === "z" ? 1 : 2)] } },
    ] } }],
});

const verge = { type: "repeat", when: "height > 0.4", count: 2, step: ["length - 0.02", 0, 0], node: post({ height: "height", length: 0.06, width: 0.24, offset: [0, 0, -0.07], tint: C("v") }) };
const cover = (style, axis, when, cov) => ({
  type: "roof", style, when: `${when} && covering == '${cov}'`, pitch: "pitch", base: "ev", overhang: ["overG", "overE"], ...(axis ? { ridgeAxis: axis } : {}),
  surface: { material: cov === "slate" ? "slate" : "tiles", thickness: 0.09, uv: cov === "slate" ? [2.4, 2.4] : [2.4, 2.7] },
  slope: group(
    ...(style === "gable" ? [verge, { type: "strip", when: "kick && height > 2", material: cov === "slate" ? "slateSide" : "tilesSide", uv: cov === "slate" ? [2.4, 2.4] : [2.7, 2.4], step: 1000, smooth: false, caps: true, profile: [[0, 1.15], [0.2, 0], [0, -0.02]] }] : []),
    beam({ length: "length - 0.1", height: 0.1, width: 0.11, offset: [0, "-0.09", "kick ? 0.1 : -0.02"], tint: [0.34, 0.36, 0.38] }),
  ),
  ridge: beam({ length: "length", height: 0.12, width: 0.24, offset: [0, -0.06, 0], tint: cov === "slate" ? [0.10, 0.115, 0.14] : [0.27, 0.085, 0.05] }),
});
const prism = (axis, when) => [["plaster", "gl < 2", C("w"), [3, 3]], ["slateWall", "gl == 2", [1, 1, 1], [2, 2]], ["brick", "gl == 3", [1, 1, 1], [2, 1.5]], ["rubble", "gl == 4", [1, 1, 1], [2.6, 2.6]], ["ashlar", "gl == 5", [1, 1, 1], [2.4, 2.4]], ["brickYellow", "gl == 6", [1, 1, 1], [2, 1.5]]].map(([material, w, color, uv]) => ({
  type: "strip", when: `${when} && ${w}`, on: axis === "x" ? "base" : "left", offset: [axis === "x" ? 0 : "length / 2", 0, 0], material, color, uv, step: 1000, smooth: false, caps: true,
  profile: [["-span / 2", "ev"], [0, "ev + rise - 0.02"], ["span / 2", "ev"]],
}));

/** Dormers on both slopes, each a small slate house of its own. */
const dormers = {
  type: "repeat", id: "dormers", when: "dormers > 0 && (roof == 'front' || roof == 'side') && rise > 2.2", count: 2, node: {
    type: "group", vars: { el: "roof == 'front' ? D : length", setb: 0.75 }, rotate: [0, "index * 180 + (roof == 'front' ? 90 : 0)", 0], children: [{
      type: "repeat", count: "dormers", step: ["el / dormers", 0, 0], offset: [0, "ev + setb * tan(pitch) - 0.1", "span / 2 - setb"], node: {
        type: "group", vars: { dh: 1.35, dp: "min(span / 2 - setb, 1.9 / tan(pitch) + 0.3)" }, offset: [0, 0, "-dp / 2"], children: [{
          type: "along", spacing: 1000, margin: ["(length - 1.2) / 2", "(length - 1.2) / 2"], height: "dh", width: "dp", between: group(
            { type: "strip", on: "outline", material: "slateWallSide", uv: [3, 3], step: 1000, smooth: false, profile: [[0, "height"], [0, 0]] },
            { type: "strip", on: "left", offset: ["length / 2", 0, 0], material: "slateWall", uv: [3, 3], step: 1000, smooth: false, caps: true, profile: [[-0.6, "height"], [0, "height + 0.42"], [0.6, "height"]] },
            { type: "along", on: "front", spacing: 1000, height: "height", between: group(windows(0.12, 0.84, 1.14, "1", 3)) },
            { type: "roof", style: "gable", ridgeAxis: "z", pitch: 35, overhang: [0.14, 0.14], surface: { material: "slate", thickness: 0.06, uv: [4, 4] } },
          ) }] } }] },
};

export const stadthaus = {
  id: "town-house", version: "0.1.0",
  name: { en: "Town house", de: "Stadthaus" },
  description: { en: "A whole house for a street: timber framing, slate, plaster or brick. The front looks to the blue side.", de: "Ein ganzes Haus für die Straße: Fachwerk, Schiefer, Putz oder Backstein. Die Höhe der Fläche ist die Firsthöhe." },
  shape: "spot", tags: ["house", "town"], defaultSize: [7, 14, 10],
  params: {
    floors: num(1, 7, 1, 4, "Geschosse", "Storeys"),
    ground: pick("plaster", "Erdgeschoss", "Ground floor", [["shop", "Laden", "Shop"], ["plaster", "Putz", "Plaster"], ["timber", "Fachwerk", "Timber"], ["rubble", "Bruchstein", "Rubble"], ["ashlar", "Quader", "Ashlar"], ["brick", "Backstein", "Brick"], ["slate", "Schiefer", "Slate"], ["yellowbrick", "Gelber Backstein", "Yellow brick"]]),
    groundHeight: num(2.2, 5, 0.1, 3.2, "Höhe Erdgeschoss", "Ground floor height", "m"),
    style: pick("timber", "Obergeschosse", "Upper storeys", [["timber", "Fachwerk", "Timber"], ["plaster", "Putz", "Plaster"], ["slate", "Schiefer", "Slate"], ["brick", "Backstein", "Brick"], ["rubble", "Bruchstein", "Rubble"], ["ashlar", "Quader", "Ashlar"], ["yellowbrick", "Gelber Backstein", "Yellow brick"]]),
    slateFrom: num(0, 7, 1, 0, "Schiefer ab Obergeschoss (0 = nie)", "Slate from upper storey (0 = never)"),
    gable: pick("same", "Giebel", "Gable", [["same", "wie darunter", "as below"], ["timber", "Fachwerk", "Timber"], ["slate", "Schiefer", "Slate"], ["plaster", "Putz", "Plaster"], ["brick", "Backstein", "Brick"]]),
    roof: pick("front", "Dach", "Roof", [["front", "Giebel zur Straße", "Gable to the street"], ["side", "Traufe zur Straße", "Eaves to the street"], ["hip", "Walmdach", "Hipped"], ["flat", "Flachdach", "Flat"]]),
    pitch: num(8, 72, 1, 50, "Dachneigung", "Roof pitch", "°"),
    covering: pick("slate", "Deckung", "Covering", [["slate", "Schiefer", "Slate"], ["tiles", "Ziegel", "Tiles"]]),
    kick: yes(true, "Aufschiebling (Knick an der Traufe)", "Flared eaves"),
    jetty: num(0, 0.5, 0.01, 0.12, "Auskragung je Geschoss", "Jetty per storey", "m"),
    bay: num(0.7, 4, 0.05, 1.05, "Abstand der Fenster", "Window spacing", "m"),
    windowWidth: num(0.5, 2.4, 0.05, 0.85, "Fensterbreite", "Window width", "m"),
    windowHeight: num(0.6, 2.2, 0.05, 1.3, "Fensterhöhe", "Window height", "m"),
    bars: yes(true, "Sprossen", "Glazing bars"),
    ends: yes(true, "Eckfelder geschlossen", "Closed corner fields"),
    ornament: pick("struts", "Zierwerk unter den Fenstern", "Ornament below windows", [["none", "schlicht", "plain"], ["struts", "Streben", "Struts"], ["crosses", "Kreuze", "Crosses"], ["rich", "reich", "Rich"]]),
    door: num(0, 1, 0.01, 0.5, "Lage der Tür", "Place of the door"),
    right: pick("plain", "Rechte Seite", "Right side", [["closed", "zugebaut", "covered"], ["plain", "ohne Fenster", "no windows"], ["windows", "mit Fenstern", "windows"]]),
    left: pick("plain", "Linke Seite", "Left side", [["closed", "zugebaut", "covered"], ["plain", "ohne Fenster", "no windows"], ["windows", "mit Fenstern", "windows"]]),
    back: pick("windows", "Rückseite", "Back", [["closed", "zugebaut", "covered"], ["plain", "ohne Fenster", "no windows"], ["windows", "mit Fenstern", "windows"]]),
    wood: pick("oxblood", "Farbe des Holzes", "Timber colour", [["oxblood", "Ochsenblut", "Oxblood"], ["red", "Rot", "Red"], ["brown", "Braun", "Brown"], ["black", "Schwarzbraun", "Black brown"], ["grey", "Grau", "Grey"], ["ochre", "Ocker", "Ochre"], ["green", "Grün", "Green"]]),
    wall: pick("white", "Farbe des Putzes", "Plaster colour", [["white", "Weiß", "White"], ["cream", "Creme", "Cream"], ["yellow", "Gelb", "Yellow"], ["ochre", "Ocker", "Ochre"], ["rose", "Altrosa", "Rose"], ["green", "Graugrün", "Grey green"], ["blue", "Graublau", "Grey blue"], ["grey", "Grau", "Grey"], ["sand", "Sand", "Sand"], ["brick", "Ziegelrot", "Brick red"]]),
    trim: pick("white", "Farbe der Fenster", "Window colour", [["white", "Weiß", "White"], ["brown", "Braun", "Brown"], ["grey", "Grau", "Grey"], ["anthracite", "Anthrazit", "Anthracite"], ["green", "Grün", "Green"], ["red", "Rot", "Red"]]),
    paint: pick("brown", "Farbe von Tür, Laden, Läden", "Colour of door, shop, shutters", [["white", "Weiß", "White"], ["brown", "Braun", "Brown"], ["grey", "Grau", "Grey"], ["anthracite", "Anthrazit", "Anthracite"], ["green", "Grün", "Green"], ["red", "Rot", "Red"]]),
    shutters: yes(false, "Fensterläden", "Shutters"),
    flowers: yes(false, "Blumenkästen", "Flower boxes"),
    awning: pick("none", "Markise", "Awning", [["none", "keine", "none"], ["white", "Weiß", "White"], ["red", "Rot", "Red"], ["green", "Grün", "Green"], ["blue", "Blau", "Blue"], ["orange", "Orange", "Orange"], ["grey", "Grau", "Grey"]]),
    dormers: num(0, 6, 1, 0, "Gauben je Dachseite", "Dormers per side"),
    chimneys: num(0, 2, 1, 1, "Schornsteine", "Chimneys"),
    overhang: num(0, 0.9, 0.05, 0.35, "Dachüberstand", "Overhang", "m"),
    foot: num(0, 1.5, 0.05, 0.3, "Sockel", "Plinth", "m"),
  },
  parts: {
    beam: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }), beamShort: P("townBeam", [1, 0.18, 0.14], "x", { variant: 1 }),
    post: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }), postShort: P("townPost", [0.18, 1, 0.14], "y", { variant: 1 }),
    head: P("townHead", [0.17, 0.17, 0.24]), cross: P("townCross", [1, 0.8, 0.1], "x", { variant: 0 }), crossBoss: P("townCross", [1, 0.8, 0.1], "x", { variant: 1 }),
    window: P("townWindow", [0.9, 1.35, 0.1], "x", { variant: 0 }), windowPlain: P("townWindow", [0.9, 1.35, 0.1], "x", { variant: 1 }), windowSmall: P("townWindow", [0.62, 0.95, 0.1], "x", { variant: 2 }),
    ...Object.fromEntries([0, 1, 2, 3].map((v) => ["glass" + v, P("townGlass", [0.76, 1.2, 0.012], "x", { variant: v })])),
    sill: P("townBeam", [1, 0.18, 0.14], "x", { variant: 1 }), slab: P("townBeam", [1, 0.18, 0.14], "x", { variant: 1 }, { length: [0.5, 2], height: [0.3, 4], width: [0.5, 8] }), shutter: P("townShutter", [0.45, 1.35, 0.05], "y"), flowers: P("townFlowers", [1, 0.345, 0.31], "x", { variant: 0 }),
    door0: P("townDoor", [1.15, 2.5, 0.16], "y", { variant: 0 }), door1: P("townDoor", [1.15, 2.5, 0.16], "y", { variant: 1 }), doorShop: P("townDoor", [1.15, 2.5, 0.16], "y", { variant: 2 }),
    shopFrame: P("townShop", [2, 2.5, 0.3], "x", { variant: 0 }), ...Object.fromEntries([0, 1, 2].map((v) => ["goods" + v, P("townGoods", [1.9, 2.1, 0.5], "x", { variant: v })])),
    awning: P("townAwning", [2, 0.75, 1.3], "x", { variant: 0 }), pipe: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }, { length: [0.3, 2], height: [0.3, 10], width: [0.3, 2] }),
  },
  root: {
    type: "group",
    vars: {
      D: "width + jetty * (floors - 1)", span: "roof == 'front' ? length : roof == 'side' ? D : min(length, D)", rise: "roof == 'flat' ? 0.5 : span / 2 * tan(pitch)", ev: "max(2.2, height - rise)",
      g: "floors == 1 ? ev : min(groundHeight, ev * 0.6)", fh: "(ev - g) / max(1, floors - 1)",
      lg: number("ground", LOOKS, 0), lu: number("style", LOOKS, 0), lt: "floors == 1 ? lg : slateFrom > 0 && floors - 1 >= slateFrom ? 2 : lu", gl: `gable == 'same' ? lt : ${number("gable", { timber: 1, slate: 2, brick: 3 }, 0)}`,
      eR: "right == 'windows' ? 2 : right == 'plain' ? 1 : 0", eL: "left == 'windows' ? 2 : left == 'plain' ? 1 : 0", eB: "back == 'windows' ? 2 : back == 'plain' ? 1 : 0",
      ...colour("k", "wood", WOOD), ...colour("w", "wall", WALL), ...colour("c", "trim", TRIM), ...colour("u", "paint", TRIM), ...colour("a", "awning", CLOTH),
    },
    children: [{ type: "group", vars: {
      fr: "style == 'timber' || gl == 1", vr: "fr ? kr : cr * 0.8", vg: "fr ? kg : cg * 0.8", vb: "fr ? kb : cb * 0.8",
      overE: "min(overhang, 0.6)", overG: "overhang",
    },
    children: [
      { type: "repeat", id: "storeys", count: "floors", node: { type: "group", vars: { f: "index", h: "f == 0 ? g : fh", look: "f == 0 ? lg : slateFrom > 0 && f >= slateFrom ? 2 : lu" }, offset: [0, "f == 0 ? 0 : g + (f - 1) * fh", "f * jetty / 2"],
        children: [{ type: "along", spacing: 1000, height: "h", width: "width + f * jetty", between: { type: "along", on: "outline", spacing: 1000, height: "h", between: facade } }] } },
      { type: "group", offset: [0, 0, "(floors - 1) * jetty / 2"], children: [{ type: "along", spacing: 1000, height: "height", width: "D", between: group(
        ...prism("z", "roof == 'front'"), ...prism("x", "roof == 'side'"),
        cover("gable", "z", "roof == 'front'", "slate"), cover("gable", "z", "roof == 'front'", "tiles"), cover("gable", "x", "roof == 'side'", "slate"), cover("gable", "x", "roof == 'side'", "tiles"), cover("hip", null, "roof == 'hip'", "slate"), cover("hip", null, "roof == 'hip'", "tiles"),
        { type: "roof", style: "gable", ridgeAxis: "z", when: "roof == 'front'", pitch: "pitch", base: "ev", gable: gable("z") },
        { type: "roof", style: "gable", ridgeAxis: "x", when: "roof == 'side'", pitch: "pitch", base: "ev", gable: gable("x") },
        dormers,
        { type: "group", vars: { look: "lt" }, when: "roof == 'flat'", offset: [0, "ev", 0], children: [{ type: "fill", material: "gravel", uv: [3, 3], offset: [0, 0.15, 0] }, { type: "along", on: "outline", spacing: 1000, height: 0.5, between: group(...skin("height - 0.1", 0), part(["beam"], { tile: true, length: "length + 0.2", height: 0.1, width: 0.34, offset: [0, "height - 0.1", -0.08], tint: [0.4, 0.42, 0.44] })) }] },
        { type: "repeat", id: "chimneys", when: "roof != 'flat'", count: "chimneys", step: ["roof == 'side' ? length * 0.5 : 0", 0, "roof == 'side' ? 0 : D * 0.5"], node: { type: "group", offset: ["roof == 'side' ? length * 0.12 : 0.55", "height - 1.3", "roof == 'side' ? -0.5 : D * 0.1"], children: [{ type: "along", spacing: 1000, margin: ["length / 2 - 0.32", "length / 2 - 0.32"], height: 2.1, width: 0.52, between: group({ type: "strip", on: "outline", material: "brickSide", color: [0.8, 0.78, 0.76], uv: [1.5, 2], step: 1000, smooth: false, profile: [[0, "height"], [0, 0]] }, part("slab", { length: 0.78, height: 0.1, width: 0.66, offset: [0, "height", 0], tint: [0.3, 0.3, 0.3] })) }] } },
      ) }] },
    ] }],
  },
};

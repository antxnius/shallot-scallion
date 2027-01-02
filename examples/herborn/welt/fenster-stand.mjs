// Windows, glass, shutters, flower boxes and dormers for old town houses, and the rules that build walls with real openings for them.
// X along the wall, +Z to the street. A window part has its middle at the offset; its wood lies 0.036 in front of the middle, the nose of the sill 0.08.
export const lin = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return Math.round((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * 1000) / 1000; });
const num = (min, max, step, def, de, en, unit) => ({ type: step === 1 ? "integer" : "number", label: { en, de }, min, max, ...(step === 1 ? {} : { step }), default: def, ...(unit ? { unit } : {}) });
const pick = (def, de, en, options) => ({ type: "choice", label: { en, de }, options: options.map(([value, d, e]) => ({ value, label: { en: e, de: d } })), default: def });
const yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def });
const any = (a, b) => ({ length: [a, b], height: [a, b], width: [a, b] });
const P = (mesh, size, axis = "x", options, more = {}) => ({ mesh, size, axis, tolerance: any(0.5, 2), ...(options ? { options } : {}), ...more });
const part = (p, more) => ({ type: "part", part: p, ...more });
const group = (...children) => ({ type: "group", children });
const shade = (name, table, k) => { const e = Object.entries(table); return e.slice(0, -1).map(([n, v]) => `${name}=='${n}'?${v[k]}:`).join("") + e.at(-1)[1][k]; };
const colour = (v, name, table) => Object.fromEntries([0, 1, 2].map((k) => [v + "rgb"[k], shade(name, table, k)]));
const C = (v) => [v + "r", v + "g", v + "b"];

export const WALL = { white: [1, 1, 0.99], cream: lin("#eee0bd"), yellow: lin("#ead08c"), ochre: lin("#d3a768"), rose: lin("#dfb3a2"), green: lin("#bccbad"), blue: lin("#aebdca"), grey: lin("#c5c5c0"), sand: lin("#d8cab0") };
export const TRIM = { white: [0.93, 0.93, 0.9], ochre: lin("#a9793f"), brown: lin("#5d3626"), grey: lin("#9aa0a4"), anthracite: lin("#3c4045"), green: lin("#40604c"), red: lin("#7d2f2b") };
export const WOOD = { oxblood: lin("#6e2a2a"), red: lin("#9c3a33"), brown: lin("#5d3f2e"), black: lin("#37302c"), grey: lin("#8d8f94") };

// ---- the windows as parts ----------------------------------------------------------------------------
const SIZES = { M: ["rwWindow", "rwGlass", 0.85, 1.3], L: ["rwWindowLarge", "rwGlassLarge", 1, 1.55], S: ["rwWindowSmall", "rwGlassSmall", 0.6, 0.9] };
const GLASS = { tint: [4, 4, 4] };
export const windowParts = {
  ...Object.fromEntries(Object.entries(SIZES).flatMap(([k, [f, g, w, h]]) => [
    ...[0, 1, 2, 3].map((v) => [`w${k}${v}`, P(f, [w, h, v % 2 ? 0.56 : 0.16], "x", { variant: v })]),
    ...Array.from({ length: 10 }, (_, v) => [`g${k}${v}`, P(g, [w, h, 0.56], "x", { variant: v }, GLASS)]),
  ])),
  ...Object.fromEntries([0, 1, 2].map((v) => [`wT${v}`, P("rwWindowTop", [0.85, 1.45, v ? 0.56 : 0.16], "x", { variant: v })])),
  ...Object.fromEntries(Array.from({ length: 11 }, (_, v) => [`gT${v}`, P("rwGlassTop", [0.85, 1.45, 0.56], "x", { variant: v }, GLASS)])),
  ...Object.fromEntries([0, 1, 2].map((v) => [`wH${v}`, P("rwWindowTall", [1.05, 1.7, v === 1 ? 0.56 : 0.18], "x", { variant: v })])),
  ...Object.fromEntries(Array.from({ length: 10 }, (_, v) => [`gH${v}`, P("rwGlassTall", [1.05, 1.7, 0.56], "x", { variant: v }, GLASS)])),
};

/** What one sees behind the panes, in an order in which no two neighbours are alike; 12 windows make a round. */
const CHAIN = [1, 3, 0, 2, 1, 5, 4, 3, 7, 1, 6, 2];
const PLACES = (v) => CHAIN.flatMap((k, i) => (k === v ? [i] : []));
/** One window. Around it there must be: `seen` (number of the window plus a start by chance) and `chance` of one that stands ajar.
 *  size { length, height }, tint of the wood, closed and ajar [[frame, glass]] as names of parts. The glass needs the tint 2.5 on the node. */
export function windowNode(k, { size, offset, tint, closed, ajar = [], id = k }) {
  const clear = { ...size, tint: [2.5, 2.5, 2.5] };
  return { type: "group", id: "win" + id, offset, vars: { lk: "mod(seen, 12)", aj: `mod(seen, 2) == 1 && random < 2 * chance ? 1 + floor(min(0.999, random / max(0.0001, 2 * chance)) * ${ajar.length}) : 0` }, children: [
    { type: "group", when: "aj == 0", children: [part(closed, { ...size, tint }), ...[0, 1, 2, 3, 4, 5, 6, 7].map((v) => part(`g${k}${v}`, { ...clear, when: PLACES(v).map((i) => `lk == ${i}`).join(" || ") }))] },
    ...ajar.map(([frame, glass], i) => ({ type: "group", when: `aj == ${i + 1}`, children: [part(frame, { ...size, tint }), part(glass, clear)] })),
  ] };
}
/** All kinds of windows; `kind` 0 casement, 1 large, 2 small, 3 top light, 4 tall with casing; `bars`. */
export const anyWindow = (size, tint, offset = [0, 0, 0]) => group(
  { type: "group", when: "kind == 0 && bars", children: [windowNode("M", { size, tint, offset, closed: "wM0", ajar: [["wM1", "gM9"]], id: "Ma" })] },
  { type: "group", when: "kind == 0 && !bars", children: [windowNode("M", { size, tint, offset, closed: "wM2", ajar: [["wM3", "gM9"]], id: "Mb" })] },
  { type: "group", when: "kind == 1 && bars", children: [windowNode("L", { size, tint, offset, closed: "wL0", ajar: [["wL1", "gL9"]], id: "La" })] },
  { type: "group", when: "kind == 1 && !bars", children: [windowNode("L", { size, tint, offset, closed: "wL2", ajar: [["wL3", "gL9"]], id: "Lb" })] },
  { type: "group", when: "kind == 2", children: [windowNode("S", { size, tint, offset, closed: "wS0", ajar: [["wS1", "gS9"]] })] },
  { type: "group", when: "kind == 3", children: [windowNode("T", { size, tint, offset, closed: "wT0", ajar: [["wT1", "gT9"], ["wT2", "gT10"], ["wT1", "gT9"]] })] },
  { type: "group", when: "kind == 4 && !bars", children: [windowNode("H", { size, tint, offset, closed: "wH0", ajar: [["wH1", "gH9"]], id: "Ha" })] },
  { type: "group", when: "kind == 4 && bars", children: [windowNode("H", { size, tint, offset, closed: "wH2", ajar: [["wH1", "gH9"]], id: "Hb" })] },
);
export const otherParts = {
  sillWood: P("rwSill", [1, 0.07, 0.16], "x", { variant: 0 }), sillStone: P("rwSill", [1, 0.09, 0.2], "x", { variant: 1 }), sillZinc: P("rwSill", [1, 0.05, 0.2], "x", { variant: 2 }),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((v) => ["shutter" + v, P("rwShutter", [0.43, 1.3, 0.06], "y", { variant: v })])),
  ...Object.fromEntries([[0.56, 0.42], [0.57, 0.42], [0.47, 0.38], [0.71, 0.42]].flatMap((s, v) => [[...s, v], [...s, v + 4]]).map(([h, w, v]) => ["flowers" + v, P("rwFlowers", [1, h, w], "x", { variant: v })])),
  beam: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }), beamShort: P("townBeam", [1, 0.18, 0.14], "x", { variant: 1 }),
  board: P("townBeam", [2, 0.18, 0.14], "x", { variant: 2 }, { tolerance: any(0.15, 3) }), boardUp: P("townPost", [0.18, 2, 0.14], "y", { variant: 2 }, { tolerance: any(0.15, 3) }),
  post: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }), postShort: P("townPost", [0.18, 1, 0.14], "y", { variant: 1 }),
};

/** A piece of wall from (x0, y0) to (x1, y1) with one opening and real reveals. All numbers are places in the box around it, so the picture runs on from piece to piece. */
export const holed = (material, { x0, x1, y0, y1, a, b, c, d, color = [1, 1, 1], uv = [3, 3], when }) => ({
  type: "strip", on: "left", offset: ["length / 2", 0, 0], ...(when ? { when } : {}), material, color, uv, step: 1000, smooth: false, caps: true,
  profile: [[x0, y0], [`(${a} + ${b}) / 2`, y0], [`(${a} + ${b}) / 2`, c], [a, c], [a, d], [b, d], [b, c], [`(${a} + ${b}) / 2 + 0.0004`, c], [`(${a} + ${b}) / 2 + 0.0004`, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].reverse(),
});

const names = (t) => ({ white: "Weiß", cream: "Creme", yellow: "Gelb", ochre: "Ocker", rose: "Altrosa", green: "Grün", blue: "Graublau", grey: "Grau", sand: "Sand", brown: "Braun", anthracite: "Anthrazit", red: "Rot", oxblood: "Ochsenblut", black: "Schwarzbraun" })[t];
const colours = (def, de, en, table) => pick(def, de, en, Object.keys(table).map((k) => [k, names(k), k[0].toUpperCase() + k.slice(1)]));
const beam = (more) => part(["beam", "beamShort"], { tile: true, tint: C("t"), jitter: { shade: 0.06 }, ...more });
const post = (more) => part(["post", "postShort"], { tile: true, tint: C("t"), jitter: { shade: 0.06 }, ...more });
const wall = {
  id: "window-wall", version: "0.1.0", name: { en: "Storey with windows", de: "Geschoss mit Fenstern" },
  description: { en: "One storey of an old house with real openings: every window has depth and something behind it. The front looks to the blue side.", de: "Ein Geschoss eines alten Hauses mit echten Öffnungen: Jedes Fenster hat Tiefe, und dahinter ist etwas zu sehen." },
  shape: "spot", tags: ["house", "window"], defaultSize: [6, 2.9, 0.3],
  params: {
    look: pick("plaster", "Wand", "Wall", [["plaster", "Putz", "Plaster"], ["timber", "Fachwerk", "Timber"]]),
    window: pick("casement", "Fenster", "Windows", [["casement", "Zwei Flügel", "Two wings"], ["large", "Zwei Flügel, groß", "Two wings, large"], ["small", "Zwei Flügel, klein", "Two wings, small"], ["toplight", "Mit Oberlicht", "With top light"], ["tall", "Hoch mit Bekleidung", "Tall with casing"]]),
    bars: yes(true, "Sprossen", "Glazing bars"),
    bay: num(0.8, 4, 0.05, 1.5, "Abstand der Fenster", "Window spacing", "m"),
    sill: num(0, 2, 0.05, 0.85, "Brüstungshöhe", "Height of the sill", "m"),
    chance: num(0, 1, 0.05, 0.15, "Anteil offener Fenster", "Share of open windows"),
    shutters: pick("none", "Klappläden", "Shutters", [["none", "keine", "none"], ["slats", "Lamellen", "Slats"], ["panel", "Lamellen und Füllung", "Slats and panel"], ["boards", "Bretter", "Boards"]]),
    flowers: pick("none", "Blumenkästen", "Flower boxes", [["none", "keine", "none"], ["scarlet", "Rot", "Scarlet"], ["pink", "Rosa", "Pink"], ["mixed", "Gemischt", "Mixed"], ["dark", "Dunkelrot, hängend", "Dark red, hanging"]]),
    wall: colours("cream", "Farbe der Wand", "Wall colour", WALL), trim: colours("white", "Farbe der Fenster", "Window colour", TRIM),
    wood: colours("oxblood", "Farbe des Holzes", "Timber colour", WOOD), paint: colours("green", "Farbe der Läden", "Shutter colour", TRIM),
  },
  parts: { ...windowParts, ...otherParts },
  root: { type: "group", vars: {
    ...colour("w", "wall", WALL), ...colour("c", "trim", TRIM), ...colour("t", "wood", WOOD), ...colour("u", "paint", TRIM),
    tim: "look == 'timber'", kind: "window == 'casement' ? 0 : window == 'large' ? 1 : window == 'small' ? 2 : window == 'toplight' ? 3 : 4",
    ww: "kind == 0 ? 0.85 : kind == 1 ? 1 : kind == 2 ? 0.6 : kind == 3 ? 0.85 : 1.05", wh: "min(height - sill - 0.25, kind == 0 ? 1.3 : kind == 1 ? 1.55 : kind == 2 ? 0.9 : kind == 3 ? 1.45 : 1.7)",
    n: "max(1, round(length / max(bay, ww + 0.14)))", p: "length / n", ho: "kind == 4 ? 0.06 : tim ? -min(0.03, (p - ww) / 2 - 0.02) : 0.008", begin: "floor(rand(1) * 12)",
    sh: "shutters == 'slats' ? 0 : shutters == 'panel' ? 1 : shutters == 'boards' ? 2 : -1", fl: "flowers == 'scarlet' ? 0 : flowers == 'pink' ? 1 : flowers == 'mixed' ? 2 : flowers == 'dark' ? 3 : -1",
    jw: "min(0.14, (p - ww - (p - ww > 0.34 ? 0.2 : p - ww)) / 2 + 0.03)", pw: "p - ww > 0.34 ? 0.2 : p - ww + 0.004", zw: "kind == 4 ? 0.03 : tim ? -0.07 : -0.13",
  }, children: [
    { type: "repeat", id: "holes", count: "n", step: [0, 0, 0], node: { type: "group", vars: { q: "-length / 2 + (index + 0.5) * p" }, children: [
      holed("plaster", { x0: "q - p / 2", x1: "q + p / 2", y0: 0, y1: "height", a: "q - ww / 2 + ho", b: "q + ww / 2 - ho", c: "sill + ho * 0.3", d: "sill + wh - ho", color: C("w") }),
    ] } },
    { type: "group", when: "tim", offset: [0, 0, "width / 2 - 0.056"], children: [
      beam({ length: "length", height: 0.2 }), beam({ length: "length", height: 0.17, offset: [0, "height - 0.17", 0] }),
      beam({ length: "length", height: 0.13, width: 0.135, offset: [0, "sill - 0.13", -0.004] }),
      beam({ when: "height - sill - wh > 0.3", length: "length", height: 0.13, width: 0.135, offset: [0, "sill + wh", -0.004] }),
      { type: "repeat", count: "n + 1", step: ["p", 0, 0], node: post({ length: "pw", height: "height - 0.35", offset: ["index == 0 ? pw / 2 : index == count - 1 ? -pw / 2 : 0", 0.19, 0.002] }) },
      { type: "repeat", when: "p - ww > 0.34", count: "n", step: ["p", 0, 0], node: { type: "repeat", count: 2, step: ["ww + jw", 0, 0], node: post({ length: "jw", height: "wh + 0.02", offset: [0, "sill - 0.01", 0] }) } },
    ] },
    { type: "repeat", id: "windows", count: "n", step: ["p", 0, 0], node: { type: "group", vars: { seen: "index + begin" }, offset: [0, "sill", "width / 2"], children: [
      { type: "group", offset: [0, 0, "zw"], children: [anyWindow({ length: "ww", height: "wh" }, C("c"))] },
      part("sillWood", { when: "tim && kind < 4", length: "ww + 0.05", height: 0.06, offset: [0, -0.048, -0.022], tint: C("t") }),
      part("sillStone", { when: "!tim && kind < 4", length: "ww + 0.16", height: 0.075, offset: [0, -0.068, -0.055] }),
      { type: "repeat", when: "sh >= 0 && p > ww + 0.95", count: 2, step: ["ww + (kind == 4 ? 0.08 : 0.03)", 0, 0], node: { type: "group", vars: { side: "index", sw: "ww / 2 - 0.03" }, offset: [0, "kind == 4 ? 0.09 : 0.015", "kind == 4 ? 0.055 : 0.045"], jitter: { rotate: [0, 3, 0] }, rotate: [0, "side ? -7 : 7", 0], children: [0, 1, 2].flatMap((v) => [
        part("shutter" + (v + 3), { when: `sh == ${v} && !side`, length: "sw", height: "kind == 4 ? wh - 0.18 : wh - 0.03", offset: ["-sw / 2", 0, 0], tint: C("u") }),
        part("shutter" + v, { when: `sh == ${v} && side`, length: "sw", height: "kind == 4 ? wh - 0.18 : wh - 0.03", offset: ["sw / 2", 0, 0], tint: C("u") }),
      ]) } },
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((v) => part("flowers" + v, { when: `fl == ${v % 4} && mod(index, 2) == ${v > 3 ? 1 : 0}`, length: "ww + 0.1", offset: [0, [-0.30, -0.32, -0.20, -0.46][v % 4], "0.23 + (kind == 4 ? 0.1 : tim ? 0.01 : 0.04)"], tint: [1.25, 1.25, 1.25], jitter: { shade: 0.1 } })),
    ] } },
  ] },
};
// ---- dormers -------------------------------------------------------------------------------------------
const DORMER = [{ w: 1.1, q: 42, wins: [[0, 0.8]] }, { w: 1.56, q: 38, wins: [[-0.35, 0.62], [0.35, 0.62]] }].map((d) => { const t = Math.tan((d.q * Math.PI) / 180), top = 1.43 + (d.w / 2 + 0.012) * t; return { ...d, top, depth: 0.15 + top / 1.4 + 0.03 }; });
const r3 = (x) => Math.round(x * 1000) / 1000;
const SLATE = {};
export const dormerParts = Object.fromEntries(DORMER.flatMap((d, v) => [
  ["dormerSlate" + v, P("rwDormerSlate", [r3(d.w + 1.28), r3(d.top + 0.045), r3(d.depth)], "x", { variant: v }, { ...SLATE, tolerance: any(0.15, 3) })],
  ["dormerWood" + v, P("rwDormerWood", [r3(d.w + 0.24), r3(d.top + 0.01), 0.3], "x", { variant: v })],
]).concat([0, 1].map((v) => ["cheek" + v, P("rwCheek", [0.72, 2.7, 1.08], "y", { variant: v }, { ...SLATE, tolerance: any(0.2, 3) })])));
/** A dormer on a roof that climbs by `slope` metres per metre (an expression). Its foot is the origin, z to the street. v: 0 one window, 1 two. wood, trim: tints. Needs `seen`. */
export const dormer = (v, slope, wood, trim, more = {}) => {
  const d = DORMER[v], k = `1.4 / (${slope})`;
  return { type: "group", ...more, children: [
    part("dormerSlate" + v, { width: `${r3(d.depth)} * ${k}`, offset: [0, 0, `-${r3(d.depth / 2 - 0.165)} * ${k}`], jitter: { shade: 0.05 } }),
    part("dormerWood" + v, { tint: wood }),
    ...d.wins.map(([x, w], i) => ({ type: "group", offset: [x, 0.2, -0.081], children: [
      part(v ? "wS0" : "wM0", { length: w + 0.01, height: 1.085, tint: trim }),
      ...[1, 8].map((g, j) => part((v ? "gS" : "gM") + g, { when: `mod(seen + ${i}, 2) == ${j}`, length: w + 0.01, height: 1.085, tint: [2.5, 2.5, 2.5] })),
    ] })),
  ] };
};

const bands = (profile, more = {}) => ({ type: "strip", material: "slateWallSide", uv: [2.4, 2.4], step: 1000, smooth: false, profile, ...more });
const mansard = {
  id: "mansard", version: "0.1.0", name: { en: "Mansard roof with dormers", de: "Mansarddach mit Gauben" },
  description: { en: "Slated roof with a steep lower and a flat upper part, dormers on every side and a cross gable.", de: "Verschiefertes Dach, unten steil, oben flach, mit Gauben an jeder Seite und einem Zwerchhaus." },
  shape: "spot", tags: ["house", "roof"], defaultSize: [12, 5, 10],
  params: {
    pitch: num(45, 78, 1, 68, "Neigung unten", "Lower pitch", "°"), upper: num(15, 45, 1, 32, "Neigung oben", "Upper pitch", "°"), lower: num(2, 4, 0.1, 2.9, "Höhe des steilen Teils", "Height of the steep part", "m"),
    front: num(0, 8, 1, 2, "Gauben vorn", "Dormers in front", ""), sides: num(0, 8, 1, 3, "Gauben an den Seiten", "Dormers at the sides", ""), two: yes(false, "Gauben mit zwei Fenstern", "Dormers with two windows"),
    cross: yes(true, "Zwerchhaus", "Cross gable"), place: num(0, 1, 0.01, 0.35, "Lage des Zwerchhauses", "Place of the cross gable"),
    wood: colours("oxblood", "Farbe des Holzes", "Timber colour", WOOD), trim: colours("ochre", "Farbe der Fenster", "Window colour", TRIM),
  },
  parts: { ...windowParts, ...otherParts, ...dormerParts },
  root: { type: "group", vars: { ...colour("t", "wood", WOOD), ...colour("c", "trim", TRIM), tp: "tan(pitch)", a: "lower / tan(pitch)", begin: "floor(rand(2) * 12)", chance: 0.1 }, children: [
    { type: "strip", on: "outline", material: "slateSide", uv: [2.4, 2.4], step: 1000, smooth: false, profile: [["-a", "lower"], ["-0.42 / tp", 0.42], [0.1, -0.02], [0.06, -0.06]] },
    { type: "along", spacing: 1000, margin: ["a - 0.16", "a - 0.16"], height: "height", width: "width - 2 * a + 0.32", between: group(
      { type: "along", on: "outline", spacing: 1000, height: 0.3, between: group(beam({ length: "length + 0.1", height: 0.2, width: 0.16, offset: [0, "lower - 0.12", -0.06] }), part("board", { tile: true, tint: C("t"), length: "length + 0.2", height: 0.07, width: 0.22, offset: [0, "lower + 0.07", -0.04] })) },
      { type: "roof", style: "hip", pitch: "upper", base: "lower + 0.13", overhang: [0.1, 0.1], surface: { material: "slate", thickness: 0.06, uv: [2.4, 2.4] } },
    ) },
    { type: "along", on: "outline", spacing: 1000, height: "lower", between: { type: "group", vars: { sd: "segment", nd: "segment % 2 ? sides : front", gx: "cross && segment == 0 ? (place - 0.5) * (length - 4.6) : 1000" }, children: [
      beam({ length: "length + 0.3", height: 0.1, width: 0.13, offset: [0, -0.1, 0.13], tint: [0.34, 0.36, 0.38] }),
      { type: "repeat", id: "dormers", count: "nd", step: ["(length - 1.6) / nd", 0, 0], node: { type: "group", vars: { seen: "index + begin", dx: "(index - (nd - 1) / 2) * (length - 1.6) / nd" }, when: "abs(dx - gx) > 2.5", offset: [0, 0.5, "-0.5 / tp"], children: [dormer(0, "tp", C("t"), C("c"), { when: "!two" }), dormer(1, "tp", C("t"), C("c"), { when: "two" })] } },
      { type: "group", when: "gx < 900", vars: { gw: 3.2, gh: "lower - 0.25", gr: "1.6 * tan(42)", course: 2.4 / 21, wn: "min(13, floor((lower - 1.1) * 21 / 2.4))", wt: "lower - 0.25 - 4 * 2.4 / 21" }, offset: ["gx", 0.3, "-0.3 / tp - 0.10"], children: [
        { type: "along", spacing: 1000, margin: ["(length - gw) / 2", "(length - gw) / 2"], height: "gh", width: 0.3, between: group(
          bands([["0.15", "gh"], ["0.15", "wt"]]), bands([["0.15", "wt - wn * course"], ["0.15", 0]]),
          bands([[0, "gh"], [0, 0]], { on: "left" }), bands([[0, "gh"], [0, 0]], { on: "right" }),
          { type: "repeat", count: 2, step: ["gw - 0.62", 0, 0], node: { type: "along", spacing: 1000, margin: ["(length - 0.62) / 2", "(length - 0.62) / 2"], height: "height", width: "width", between: bands([["0.15", "wt"], ["0.15", "wt - wn * course"]]) } },
          { type: "along", spacing: 1000, margin: ["(length - 0.3) / 2", "(length - 0.3) / 2"], height: "height", width: "width", between: bands([["0.15", "wt"], ["0.15", "wt - wn * course"]]) },
          { type: "repeat", count: "floor(gr / course)", step: [0, 0, 0], node: { type: "along", vars: { nth: "index" }, spacing: 1000, margin: ["(nth + 0.15) * course / tan(42)", "(nth + 0.15) * course / tan(42)"], height: "height", width: "width", between: bands([["0.15 - course * (20 - nth)", "gh + (nth + 1) * course"], [0.15, "gh + (nth + 1) * course"], [0.15, "gh + nth * course"]]) } },
          { type: "repeat", id: "crossWindows", count: 2, step: [1.12, 0, 0], node: { type: "group", vars: { seen: "index + begin + 3" }, offset: [0, "wt - wn * course + 0.06", 0.15], children: [
            windowNode("T", { size: { length: 0.86, height: "wn * course - 0.07" }, offset: [0, 0, -0.05], tint: C("c"), closed: "wT0", ajar: [["wT1", "gT9"]], id: "Tc" }),
            part("sillWood", { length: 0.98, height: 0.06, offset: [0, -0.05, 0.0], tint: C("t") }),
            { type: "repeat", count: 2, step: [0.90, 0, 0], node: part("boardUp", { length: 0.07, height: "wn * course - 0.07", width: 0.06, offset: [0, 0, 0.0], tint: C("t") }) },
            part("board", { length: 0.97, height: 0.07, width: 0.07, offset: [0, "wn * course - 0.07 - 0.01", 0.0], tint: C("t") }),
          ] } },
          beam({ length: "gw + 0.3", height: 0.14, width: 0.2, offset: [0, "gh - 0.06", 0.17] }), part("board", { tile: true, tint: C("t"), length: "gw + 0.36", height: 0.05, width: 0.26, offset: [0, "gh + 0.08", 0.18] }),
        ) },
        ...[0, 1].map((v) => part("cheek" + v, { height: "gh", width: "1.08 * gh / tp / 1.04", offset: [v ? "-gw / 2 - 0.36" : "gw / 2 + 0.36", 0, "0.10 - (0.54 - 0.02) * gh / tp / 1.04"], jitter: { shade: 0.05 } })),
        { type: "group", offset: [0, 0, -1.55], children: [{ type: "along", spacing: 1000, margin: ["(length - gw) / 2", "(length - gw) / 2"], height: "gh", width: 3.4, between: { type: "roof", style: "gable", ridgeAxis: "z", pitch: 42, base: "gh + 0.05", overhang: [0.2, 0.22], surface: { material: "slate", thickness: 0.05, uv: [2.4, 2.4] },
          slope: { type: "repeat", count: 2, step: ["length - 0.05", 0, 0], node: part("boardUp", { tile: true, height: "height", length: 0.05, width: 0.2, offset: [0, 0, -0.12], tint: C("t") }) },
          ridge: part("board", { tile: true, length: "length", height: 0.07, width: 0.2, offset: [0, -0.02, 0], tint: [0.10, 0.115, 0.14] }) } }] },
      ] },
    ] } },
  ] },
};
// two nodes of a kit may not carry the same name
const seen = new Map();
const own = (n) => { if (Array.isArray(n)) n.forEach(own); else if (n && typeof n === "object") { if (typeof n.id === "string" && n.type) { const k = seen.get(n.id) ?? 0; seen.set(n.id, k + 1); if (k) n.id += "x" + k; } for (const v of Object.values(n)) own(v); } };
own(wall.root); seen.clear(); own(mansard.root);

export const kits = [wall, mansard];
const spot = (x, y, z, l, h, w, angle = 0) => ({ type: "spot", position: [x, y, z], angle, size: [l, h, w] });
export const structures = [
  { kit: "mansard", shape: spot(0, 5.8, -5, 12.2, 5, 10), params: { front: 3, cross: false, trim: "white", wood: "brown" }, seed: 4 },
  { kit: "mansard", shape: spot(13, 5.8, -5, 12.6, 5, 10), params: {}, seed: 4 },
  { kit: "window-wall", shape: spot(0, 0, 0, 12, 2.9, 0.3), params: { shutters: "slats", bay: 2, flowers: "scarlet", chance: 0.2 }, seed: 3 },
  { kit: "window-wall", shape: spot(0, 2.9, 0, 12, 2.9, 0.3), params: { window: "tall", bay: 2.4, shutters: "panel", bars: false }, seed: 5 },
  { kit: "window-wall", shape: spot(13, 0, 0, 12, 2.95, 0.3), params: { look: "timber", window: "toplight", wall: "white", trim: "ochre", bay: 1.1, flowers: "dark", chance: 0.2 }, seed: 3 },
  { kit: "window-wall", shape: spot(13, 2.9, 0, 12, 2.9, 0.3), params: { look: "timber", window: "casement", wall: "white", bay: 1.3, flowers: "pink" }, seed: 5 },
  ...[[-5.85, -90, {}], [5.85, 90, {}]].flatMap(([x, a, p]) => [0, 2.9].map((y) => ({ kit: "window-wall", shape: spot(x, y, -5.15, 9.7, 2.9, 0.3, a), params: { window: y ? "small" : "casement", bay: 3, ...p }, seed: y + 2 }))),
  ...[[7.15, -90], [18.85, 90]].flatMap(([x, a]) => [0, 2.9].map((y) => ({ kit: "window-wall", shape: spot(x, y, -5.15, 9.7, 2.9, 0.3, a), params: { look: "timber", window: "casement", wall: "white", trim: "ochre", bay: 1.9 }, seed: y + 4 }))),
  { kit: "window-wall", shape: spot(6, 0, 16, 24, 6, 0.3, 180), params: { window: "large", wall: "rose", trim: "brown", bay: 1.5 }, seed: 5 },
];
export const covers = [];

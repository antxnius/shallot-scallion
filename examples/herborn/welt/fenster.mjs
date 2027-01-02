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
/** The rooms are stored at a quarter of their brightness; 1.6 here times the 2.5 of the nodes gives their real colours. */
const GLASS = { tint: [1.6, 1.6, 1.6] };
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

// ---- real panes ----------------------------------------------------------------------------------------
// The same numbers as class Lay in real_fenster.py: where the wings and their panes lie, by the model of the frame.
const FRAME = 0.052, WING = 0.042, FOOT = 0.056, MEET = 0.034, BAR = 0.023, Y_BACK = 0.03;
const LAY = {
  M: { W: 0.85, H: 1.3 }, L: { W: 1, H: 1.55 }, S: { W: 0.6, H: 0.9 }, T: { W: 0.85, H: 1.45, one: true, top: 0.66 }, H: { W: 1.05, H: 1.7, case: 0.11, top: 0.7 },
};
const BARS = { wM0: 2, wM1: 2, wM2: 0, wM3: 0, wL0: 2, wL1: 2, wL2: 0, wL3: 0, wS0: 1, wS1: 1, wS2: 0, wS3: 0, wT0: 2, wT1: 2, wT2: 2, wH0: 0, wH1: 0, wH2: 1 };
/** Wing that stands open and its angle. */
const OPEN = { wM1: [1, 27], wM3: [1, 27], wL1: [1, 27], wL3: [1, 27], wS1: [1, 27], wS3: [1, 27], wT1: [0, 24], wT2: [1, 9], wH1: [2, 27] };
const wings = (k, bars) => {
  const { W, H, case: c = 0, top, one } = LAY[k], f = c + FRAME, x0 = -W / 2 + f, x1 = W / 2 - f, z0 = FRAME + 0.012 + c * 0.55, z1 = H - f, out = [];
  const wing = (a, b, low, high, hinge, columns, n, stile, meet) => {
    const g0 = a + (meet && hinge === "r" ? meet : stile), g1 = b - (meet && hinge === "l" ? meet : stile), b0 = low + (high - low > 0.5 ? FOOT : stile), b1 = high - stile;
    const cells = (p, q, m, i) => [p + ((q - p - BAR * (m - 1)) / m) * i + BAR * i, p + ((q - p - BAR * (m - 1)) / m) * (i + 1) + BAR * i];
    out.push({ a, b, low, high, hinge, columns: Array.from({ length: columns }, (_, i) => cells(g0, g1, columns, i)), rows: Array.from({ length: n + 1 }, (_, i) => cells(b0, b1, n + 1, i)) });
  };
  let high = z1;
  if (top) { const bar = z0 + (z1 - z0) * top; wing(x0, x1, bar + 0.052, z1, "b", 2, 0, 0.04); high = bar; }
  if (one) wing(x0, x1, z0, high, "b", 2, bars, WING); else { wing(x0, 0, z0, high, "l", 1, bars, WING, MEET); wing(0, x1, z0, high, "r", 1, bars, WING, MEET); }
  return out;
};
const r4 = (x) => Math.round(x * 1e4) / 1e4;
/** Real panes for a frame ("wM0", "wT1" ...), to be put where the frame is: double glazing, every pane a little out of true, so that each mirrors its own piece
 *  of the square; an open wing takes its panes with it. `size` is that of the frame: { length, height }. */
export const windowPanes = (frame, size, more = {}) => {
  const k = frame[1], { W, H } = LAY[k], sx = `(${size.length}) / ${W}`, sy = `(${size.height}) / ${H}`, E = 0.004;
  return { type: "group", ...more, vars: { ...(more.vars ?? {}), sx, sy }, children: wings(k, BARS[frame]).map((w, n) => {
    const angle = OPEN[frame]?.[0] === n ? OPEN[frame][1] : 0, hx = w.hinge === "l" ? w.a : w.hinge === "r" ? w.b : 0, hy = w.hinge === "b" ? w.low : 0;
    const turn = w.hinge === "l" ? [0, angle, 0] : w.hinge === "r" ? [0, -angle, 0] : [-angle, 0, 0];
    const rows = w.rows.toReversed(), q = (i) => `(rand(${i + 1}) - 0.5) * 0.007`;
    const profile = rows.flatMap(([lo, hi], i) => [[q(2 * i), `${r4((i ? (hi + rows[i - 1][0]) / 2 - 0.0005 : hi + E) - hy)} * sy`], [q(2 * i + 1), `${r4((i < rows.length - 1 ? (lo + rows[i + 1][1]) / 2 + 0.0005 : lo - E) - hy)} * sy`]]);
    return { type: "group", offset: [`${r4(hx)} * sx`, `${r4(hy)} * sy`, -Y_BACK], ...(angle ? { rotate: turn } : {}), children: w.columns.flatMap(([c0, c1]) => [0.0015, -0.0125].map((back) => ({
      type: "along", spacing: 1000, offset: [`${r4((c0 + c1) / 2 - hx)} * sx`, 0, Y_BACK + back], jitter: { rotate: [0.25, 0.4, 0] }, margin: [0, 1].map(() => `(length - ${r4(c1 - c0 + 2 * E)} * sx) / 2`),
      between: { type: "strip", material: "ladenGlasA", color: [1, 1, 1], uv: [2.6, 2.6], step: 1000, smooth: false, soft: 0.0039, profile },
    }))) };
  }) };
};

/** What one sees behind the panes, in an order in which no two neighbours are alike; 12 windows make a round. */
const CHAIN = [1, 3, 0, 2, 1, 5, 4, 3, 7, 1, 6, 2];
const PLACES = (v) => CHAIN.flatMap((k, i) => (k === v ? [i] : []));
/** One window with its panes. Around it there must be: `seen` (number of the window plus a start by chance) and `chance` of one that stands ajar.
 *  size { length, height }, tint of the wood, closed and ajar [[frame, room]] as names of parts. */
export function windowNode(k, { size, offset, tint, closed, ajar = [], id = k }) {
  const clear = { ...size, tint: [2.5, 2.5, 2.5] };
  return { type: "group", id: "win" + id, offset, vars: { lk: "mod(seen, 12)", aj: `mod(seen, 2) == 1 && random < 2 * chance ? 1 + floor(min(0.999, random / max(0.0001, 2 * chance)) * ${ajar.length}) : 0` }, children: [
    { type: "group", when: "aj == 0", children: [part(closed, { ...size, tint }), windowPanes(closed, size), ...[0, 1, 2, 3, 4, 5, 6, 7].map((v) => part(`g${k}${v}`, { ...clear, when: PLACES(v).map((i) => `lk == ${i}`).join(" || ") }))] },
    ...ajar.map(([frame, glass], i) => ({ type: "group", when: `aj == ${i + 1}`, children: [part(frame, { ...size, tint }), windowPanes(frame, size), part(glass, clear)] })),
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
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((v) => ["shutter" + v, P("rwShutter", [0.43, 1.3, 0.09], "y", { variant: v })])), ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((v) => ["iron" + v, P("rwShutterIron", [0.43, 1.3, 0.09], "y", { variant: v })])),
  ...Object.fromEntries([[0.56, 0.42], [0.57, 0.42], [0.47, 0.38], [0.71, 0.42]].flatMap((s, v) => [[...s, v], [...s, v + 4], ...(v === 2 ? [[...s, 8]] : [])]).map(([h, w, v]) => ["flowers" + v, P("rwFlowers", [1, h, w], "x", { variant: v })])),
  beam: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }), beamShort: P("townBeam", [1, 0.18, 0.14], "x", { variant: 1 }),
  board: P("townBeam", [2, 0.18, 0.14], "x", { variant: 2 }, { tolerance: any(0.15, 3) }), boardUp: P("townPost", [0.18, 2, 0.14], "y", { variant: 2 }, { tolerance: any(0.15, 3) }),
  post: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }), postShort: P("townPost", [0.18, 1, 0.14], "y", { variant: 1 }),
};
/** Hewn timbers, casing and struts; the models belong to the timber framing (real_fachwerk.py). */
const timberParts = {
  ...Object.fromEntries([0, 1, 2].flatMap((v) => [["rail" + v, P("rfBeam", [2, 0.2, 0.16], "x", { variant: v * 2 })], ["railShort" + v, P("rfBeam", [1, 0.2, 0.16], "x", { variant: v * 2 + 1 })], ["stud" + v, P("rfPost", [0.2, 2, 0.16], "y", { variant: v * 2 }, { tolerance: any(0.5, 2.2) })], ["studShort" + v, P("rfPost", [0.2, 1, 0.16], "y", { variant: v * 2 + 1 }, { tolerance: any(0.5, 2.2) })]])),
  caseL: P("rfCaseSide", [0.13, 1.5, 0.06], "y", { variant: 0 }), caseR: P("rfCaseSide", [0.13, 1.5, 0.06], "y", { variant: 1 }), caseHead: P("rfCaseHead", [1, 0.14, 0.08]), caseSill: P("rfCaseSill", [1, 0.115, 0.17]),
  ...Object.fromEntries([0, 1, 2, 3].map((v) => ["strutV" + v, P("rfStrutV", [0.9, 0.75, 0.12], "x", { variant: v })])), ...Object.fromEntries([0, 1, 2, 3].map((v) => ["strutX" + v, P("rfStrutX", [0.9, 0.75, 0.12], "x", { variant: v })])),
  ...Object.fromEntries([0, 1, 2, 3].map((v) => ["brace" + v, P("rfStrutLong", [0.9, 2.4, 0.14], "y", { variant: v })])),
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
/** Three sorts of timber take turns by chance. */
const sorts = (id, name, { when, offset, ...more }) => ({ type: "group", id, ...(when ? { when } : {}), ...(offset ? { offset } : {}), vars: { qs: "random", so: "qs < 0.55 ? 0 : qs < 0.8 ? 1 : 2" }, children: [0, 1, 2].map((v) => part([name + v, name + "Short" + v], { when: `so == ${v}`, tile: true, tint: C("t"), jitter: { shade: 0.08 }, ...more })) });
const TF = 0.014;                                           // the timbers stand this far before the plaster
const timbers = { type: "group", id: "timbers", when: "tim", offset: [0, 0, `width / 2 + ${TF} - 0.08`], children: [
  sorts("sole", "rail", { length: "length", height: 0.2, offset: [0, 0, 0.004] }), sorts("plate", "rail", { length: "length", height: 0.18, offset: [0, "height - 0.18", 0.004] }),
  sorts("low", "rail", { length: "length", height: 0.15, offset: [0, "sill - 0.17", -0.003] }), sorts("lintel", "rail", { when: "height - sill - wh > 0.42", length: "length", height: 0.13, offset: [0, "sill + wh + 0.09", -0.003] }),
  { type: "repeat", id: "ends", count: 2, step: ["length - we", 0, 0], node: sorts("end", "stud", { length: "we", height: "height - 0.36", offset: [0, 0.19, 0.001] }) },
  { type: "repeat", id: "jambs", count: "n", step: [0, 0, 0], node: { type: "group", vars: VARS(), offset: ["cx", 0, 0], children: [
    sorts("jambA", "stud", { when: "kk == 0", length: 0.18, height: "height - 0.36", offset: ["-ww / 2 - 0.09", 0.19, 0] }), sorts("jambB", "stud", { when: "kk == g - 1", length: 0.18, height: "height - 0.36", offset: ["ww / 2 + 0.09", 0.19, 0] }),
    sorts("jambC", "stud", { when: "kk < g - 1", length: "gp - ww", height: "height - 0.36", offset: ["gp / 2", 0.19, 0] }),
    // struts below the sills, in turn
    { type: "group", vars: { ap: "mod(index + begin, 4)", ah: "sill - 0.17 - 0.2 + 0.03" }, when: "ah > 0.25", children: [[0, "ap == 0"], [1, "ap == 2"], [2, "ap == 1 && kk < g / 2 || ap == 3 && kk < g / 2"], [3, "ap == 1 && kk >= g / 2 || ap == 3 && kk >= g / 2"]].map(([v, when]) => part("strutV" + v, { when, length: "ww + 0.04", height: "ah", offset: [0, 0.185, 0.018], tint: C("t"), jitter: { shade: 0.08 } })) },
  ] } },
  // broad fields between the groups: a stud in the middle and long braces
  { type: "repeat", id: "fields", when: "fw > 0.3", count: "G - 1", step: ["Gp", 0, 0], node: { type: "group", vars: { half: "fw > 0.9 ? (fw - 0.18) / 2 : fw" }, children: [
    sorts("middle", "stud", { when: "fw > 0.9", length: 0.18, height: "height - 0.36", offset: [0, 0.19, -0.001] }),
    part("brace0", { when: "fw > 0.9 || mod(index, 2) == 0", length: "max(0.45, half + 0.05)", height: "height - 0.34", offset: ["fw > 0.9 ? -half / 2 - 0.09 : 0", 0.18, 0.008], tint: C("t"), jitter: { shade: 0.08 } }), part("brace1", { when: "fw > 0.9 || mod(index, 2) == 1", length: "max(0.45, half + 0.05)", height: "height - 0.34", offset: ["fw > 0.9 ? half / 2 + 0.09 : 0", 0.18, 0.008], tint: C("t"), jitter: { shade: 0.08 } }),
  ] } },
  ...[[1, -1], [0, 1]].map(([v, s]) => part("brace" + v, { when: "fe > 0.3", length: "max(0.45, fe + 0.05)", height: "height - 0.34", offset: [`${s} * (length / 2 - 0.24 - fe / 2)`, 0.18, 0.008], tint: C("t"), jitter: { shade: 0.08 } })),
] };
/** Boards around a window in timber: a finger thick on the posts, moulded, with a sill that throws off the rain. */
const cased = { type: "group", id: "cased", when: "tim && kind < 4", offset: [0, 0, TF], children: [
  part("caseL", { height: "wh + 0.02", offset: ["-ww / 2 - 0.053", -0.005, 0.005], tint: C("t"), jitter: { shade: 0.05 } }), part("caseR", { height: "wh + 0.02", offset: ["ww / 2 + 0.053", -0.005, 0.005], tint: C("t"), jitter: { shade: 0.05 } }),
  part("caseHead", { length: "ww + 0.25", offset: [0, "wh - 0.012", 0.008], tint: C("t"), jitter: { shade: 0.05 } }), part("caseSill", { length: "ww + 0.27", offset: [0, -0.103, 0.02], tint: C("t"), jitter: { shade: 0.05 } }),
] };
/** Which group a window belongs to, its place in it, and the middle of the window. */
function VARS() { return { nr: "index", gi: "floor(index / g)", kk: "mod(index, g)", cx: "-length / 2 + (gi + 0.5) * Gp + (kk - (g - 1) / 2) * gp" }; }
const wall = {
  id: "window-wall", version: "0.2.0", name: { en: "Storey with windows", de: "Geschoss mit Fenstern" },
  description: { en: "One storey of an old house with real openings: every window has depth, glass and something behind it. Windows may stand in groups with broad fields between them. The front looks to the blue side.", de: "Ein Geschoss eines alten Hauses mit echten Öffnungen: Jedes Fenster hat Tiefe, Glas und einen Raum dahinter. Fenster können in Gruppen stehen, mit breiten Feldern dazwischen. Die Schauseite liegt auf der blauen Seite." },
  shape: "spot", tags: ["house", "window"], defaultSize: [6, 2.9, 0.3],
  params: {
    look: pick("plaster", "Wand", "Wall", [["plaster", "Putz", "Plaster"], ["timber", "Fachwerk", "Timber"]]),
    window: pick("casement", "Fenster", "Windows", [["casement", "Zwei Flügel", "Two wings"], ["large", "Zwei Flügel, groß", "Two wings, large"], ["small", "Zwei Flügel, klein", "Two wings, small"], ["toplight", "Mit Oberlicht", "With top light"], ["tall", "Hoch mit Bekleidung", "Tall with casing"]]),
    bars: yes(true, "Sprossen", "Glazing bars"),
    bay: num(0.8, 4, 0.05, 1.5, "Abstand der Fenster", "Window spacing", "m"),
    group: num(1, 4, 1, 1, "Fenster je Gruppe", "Windows per group"), field: num(0.5, 5, 0.05, 1.3, "Wand zwischen den Gruppen", "Wall between the groups", "m"),
    sill: num(0, 2, 0.05, 0.85, "Brüstungshöhe", "Height of the sill", "m"),
    chance: num(0, 1, 0.05, 0.15, "Anteil offener Fenster", "Share of open windows"),
    shutters: pick("none", "Klappläden", "Shutters", [["none", "keine", "none"], ["slats", "Lamellen", "Slats"], ["panel", "Lamellen und Füllung", "Slats and panel"], ["boards", "Bretter", "Boards"]]),
    flowers: pick("none", "Blumenkästen", "Flower boxes", [["none", "keine", "none"], ["scarlet", "Rot", "Scarlet"], ["pink", "Rosa", "Pink"], ["mixed", "Gemischt", "Mixed"], ["dark", "Dunkelrot, hängend", "Dark red, hanging"]]),
    share: num(0, 1, 0.05, 0.4, "Anteil der Fenster mit Blumen", "Share of windows with flowers"),
    band: yes(false, "Gesims oben", "Moulding at the top"),
    wall: colours("cream", "Farbe der Wand", "Wall colour", WALL), trim: colours("white", "Farbe der Fenster", "Window colour", TRIM),
    wood: colours("oxblood", "Farbe des Holzes", "Timber colour", WOOD), paint: colours("green", "Farbe der Läden", "Shutter colour", TRIM),
  },
  parts: { ...windowParts, ...otherParts, ...timberParts },
  root: { type: "group", vars: {
    ...colour("w", "wall", WALL), ...colour("c", "trim", TRIM), ...colour("t", "wood", WOOD), ...colour("u", "paint", TRIM),
    tim: "look == 'timber'", kind: "window == 'casement' ? 0 : window == 'large' ? 1 : window == 'small' ? 2 : window == 'toplight' ? 3 : 4",
    ww: "kind == 0 ? 0.85 : kind == 1 ? 1 : kind == 2 ? 0.6 : kind == 3 ? 0.85 : 1.05", wh: "min(height - sill - (tim ? 0.32 : 0.25), kind == 0 ? 1.3 : kind == 1 ? 1.55 : kind == 2 ? 0.9 : kind == 3 ? 1.45 : 1.7)",
    g: "length < 2 * ww + 1.2 ? 1 : group", gp: "tim ? ww + clamp(bay - ww, 0.3, 0.42) : max(bay, ww + 0.14)", gw: "(g - 1) * gp + ww", fd: "g == 1 ? max(bay - ww, tim ? 0.4 : 0.14) : field",
    G: "max(1, min(round(length / (gw + fd)), floor(length / (gw + (tim ? 0.38 : 0.14)))))", Gp: "length / G", n: "G * g", fw: "Gp - gw - 0.36", fe: "(Gp - gw) / 2 - 0.18 - 0.24", we: "fe > 0 && fe < 0.16 ? 0.25 + fe : 0.24", room: "g == 1 ? Gp - ww : min(gp, Gp - gw + ww) - ww",
    ho: "kind == 4 ? 0.06 : tim ? -0.02 : 0.008", begin: "floor(rand(1) * 12)",
    sh: "shutters == 'slats' ? 0 : shutters == 'panel' ? 1 : shutters == 'boards' ? 2 : -1", fl: "flowers == 'scarlet' ? 0 : flowers == 'pink' ? 1 : flowers == 'mixed' ? 2 : flowers == 'dark' ? 3 : -1",
    zw: "kind == 4 ? 0.03 : tim ? -0.048 : -0.10",
  }, children: [
    { type: "repeat", id: "holes", count: "n", step: [0, 0, 0], node: { type: "group", vars: { ...VARS(), xl: "kk == 0 ? -length / 2 + gi * Gp : cx - gp / 2", xr: "kk == g - 1 ? -length / 2 + (gi + 1) * Gp : cx + gp / 2" }, children: [
      holed("plaster", { x0: "xl", x1: "xr", y0: 0, y1: "height", a: "cx - ww / 2 + ho", b: "cx + ww / 2 - ho", c: "sill + ho * 0.3", d: "sill + wh - ho", color: C("w") }),
    ] } },
    timbers,
    { type: "strip", when: "band && !tim", on: "front", material: "plasterSide", color: ["wr * 0.93", "wg * 0.92", "wb * 0.90"], uv: [2, 2], step: 1000, smooth: false, caps: true, profile: [[-0.02, "height"], [0.075, "height - 0.012"], [0.085, "height - 0.022"], [0.085, "height - 0.050"], [0.070, "height - 0.062"], [0.052, "height - 0.074"], [0.040, "height - 0.095"], [0.030, "height - 0.105"], [0.030, "height - 0.175"], [0.022, "height - 0.185"], [-0.02, "height - 0.19"]] },
    { type: "repeat", id: "windows", count: "n", step: [0, 0, 0], node: { type: "group", vars: { ...VARS(), seen: "index + begin" }, offset: ["cx", "sill", "width / 2"], children: [
      { type: "group", offset: [0, 0, "zw"], children: [anyWindow({ length: "ww", height: "wh" }, C("c"))] },
      cased,
      part("sillStone", { when: "!tim && kind < 4", length: "ww + 0.16", height: 0.075, offset: [0, -0.068, -0.035] }),
      { type: "repeat", when: "sh >= 0 && room > ww - 0.02", count: 2, step: ["ww + (kind == 4 ? 0.09 : 0.05)", 0, 0], node: { type: "group", vars: { side: "index", sw: "ww / 2 - 0.03", hh: "kind == 4 ? wh - 0.18 : wh - 0.03" }, offset: [0, "kind == 4 ? 0.09 : 0.015", 0.046], jitter: { rotate: [0, 1, 0] }, rotate: [0, "side ? -1.6 : 1.6", 0], children: [0, 1, 2].flatMap((v) => [
        group(...["shutter", "iron"].map((p) => part(p + (v + 3), { when: `sh == ${v} && !side`, length: "sw", height: "hh", offset: ["-sw / 2", 0, 0], ...(p === "iron" ? {} : { tint: C("u") }) }))),
        group(...["shutter", "iron"].map((p) => part(p + v, { when: `sh == ${v} && side`, length: "sw", height: "hh", offset: ["sw / 2", 0, 0], ...(p === "iron" ? {} : { tint: C("u") }) }))),
      ]) } },
      { type: "group", id: "blooms", vars: { lot: "random", fv: "rand(5) < 0.12 ? 8 : fl + (rand(6) < 0.45 ? 4 : 0)", fh: "0.88 + 0.2 * rand(7)" }, when: "fl >= 0 && lot < share", children: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((v) => part("flowers" + v, { when: `fv == ${v}`, length: "ww - 0.04", height: `${[0.56, 0.57, 0.47, 0.71][v === 8 ? 2 : v % 4]} * fh`, offset: ["0.03 * (rand(8) - 0.5)", `${[-0.30, -0.32, -0.20, -0.46][v === 8 ? 2 : v % 4]} * fh`, "0.25 + (kind == 4 ? 0.1 : tim ? 0.05 : 0.01)"], tint: [1.45, 1.45, 1.45], jitter: { shade: 0.1 } })) },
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
      part(v ? "wS0" : "wM0", { length: w + 0.01, height: 1.085, tint: trim }), windowPanes(v ? "wS0" : "wM0", { length: w + 0.01, height: 1.085 }),
      ...["M1", "M8", "L1", "L8"].map((g, j) => part("g" + g, { when: `mod(seen + ${i}, 4) == ${j}`, length: w + 0.01, height: 1.085, tint: [2.5, 2.5, 2.5] })),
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
      { type: "repeat", id: "dormers", count: "nd", step: ["(length - 1.6) / max(1, nd)", 0, 0], node: { type: "group", vars: { seen: "index + begin", dx: "(index - (nd - 1) / 2) * (length - 1.6) / max(1, nd)" }, when: "abs(dx - gx) > 2.5", offset: [0, 0.5, "-0.5 / tp"], children: [dormer(0, "tp", C("t"), C("c"), { when: "!two" }), dormer(1, "tp", C("t"), C("c"), { when: "two" })] } },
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
const test = process.env.FE_TEST ? { two: true } : {};
const W = (shape, params, seed) => ({ kit: "window-wall", shape, params, seed });
/** Houses across the square: the panes mirror them. */
const across = [[-4, "rose", "white", "side"], [9, "white", "brown", "timber"], [21.5, "yellow", "white", "side"]].flatMap(([x, c, trim, look], i) => [
  ...[0, 2.9, 5.8].map((y, f) => W(spot(x, y, 27, 12, 2.9, 0.3, 180), { look: look === "timber" ? "timber" : "plaster", window: i ? "casement" : "large", wall: c, trim, bay: 1.9, chance: 0 }, i * 3 + f)),
  { kit: "mansard", shape: spot(x, 8.7, 32, 12.3, 4.6, 10, 180), params: { front: i === 1 ? 3 : 0, sides: 0, cross: false }, seed: i },
]);
export const structures = [
  { kit: "mansard", shape: spot(0, 5.8, -5, 12.2, 5, 10), params: { front: 3, cross: false, trim: "white", wood: "brown", ...test }, seed: 4 },
  { kit: "mansard", shape: spot(13, 5.8, -5, 12.6, 5, 10), params: {}, seed: 4 },
  W(spot(0, 0, 0, 12, 2.9, 0.3), { shutters: "slats", bay: 2, flowers: "scarlet", share: 0.55, chance: 0.2, band: true, ...(process.env.FE_TEST ? { shutters: "boards", flowers: "mixed", window: "large", paint: "grey" } : {}) }, 3),
  W(spot(0, 2.9, 0, 12, 2.9, 0.3), { window: "tall", bay: 2.4, shutters: "panel", bars: false }, 5),
  W(spot(13, 0, 0, 12, 2.95, 0.3), { look: "timber", window: "toplight", wall: "white", trim: "ochre", bay: 1.15, group: 3, field: 1.5, chance: 0.3, ...(process.env.FE_TEST ? { flowers: "pink", share: 1 } : {}) }, 3),
  W(spot(13, 2.9, 0, 12, 2.9, 0.3), { look: "timber", window: "casement", wall: "white", bay: 1.15, group: 2, field: 1.4, flowers: "dark", share: 0.45 }, 5),
  ...[[-5.85, -90, {}], [5.85, 90, {}]].flatMap(([x, a, p]) => [0, 2.9].map((y) => W(spot(x, y, -5.07, 9.85, 2.9, 0.3, a), { window: y ? "small" : "casement", bay: 3, ...p }, y + 2))),
  ...[[7.15, -90], [18.85, 90]].flatMap(([x, a]) => [0, 2.9].map((y) => W(spot(x, y, -5.07, 9.85, 2.9, 0.3, a), { look: "timber", window: "casement", wall: "white", trim: "ochre", bay: 1.9 }, y + 4))),
  ...across,
];
export const covers = [];

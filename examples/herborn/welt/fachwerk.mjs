// Timber framing with its carving: a wall of any length, one to four storeys, each a little further out than the one below.
// +Z (the right side of the drawn line) is the front. Timber faces lie on the line, the plaster a finger's breadth behind.
import { num, pick, P, colour } from "./stadthaus.mjs"; import { windowParts, windowNode, dormer, dormerParts } from "./fenster.mjs";
const lin = (hex, k = 1) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return Math.round((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * k * 1000) / 1000; });
const C = (v) => [v + "r", v + "g", v + "b"], k = C("k"), part = (p, more) => ({ type: "part", part: p, ...more }), group = (...children) => ({ type: "group", children }), yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def });
/** Made for the strip `paint` of these timbers: multiplied with about 0.8 they give the named colour. oxblood is the red of the carving. */
export const TIMBER = { oxblood: lin("#8f4a42"), red: lin("#93443a"), brown: lin("#5f4633"), black: lin("#3f3630"), grey: lin("#85837d"), ochre: lin("#9a7342") };
export const INFILL = { white: lin("#f7f5ee"), cream: lin("#eadfbe"), yellow: lin("#e0cd94"), ochre: lin("#c9a46c"), rose: lin("#d3ab98"), grey: lin("#bdbcb5"), sand: lin("#cfc2a8") };
const TRIM = { ochre: lin("#a88447"), white: [0.9, 0.9, 0.87], brown: lin("#5f3d28"), grey: lin("#8f9496") };
const Z = -0.08, each = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/** Three sorts of timber take turns by chance, so that no two neighbours are the same: smooth, hewn all over, old and split. */
const sort = (id, name, { offset, when, ...more }) => ({ type: "group", id, ...(when ? { when } : {}), ...(offset ? { offset } : {}), vars: { qs: "random", so: "hew == 0 ? (qs < 0.72 ? 0 : 2) : hew == 1 ? (qs < 0.5 ? 0 : qs < 0.76 ? 1 : 2) : (qs < 0.82 ? 1 : 2)" }, children: [0, 1, 2].map((v) => part([name + v, name + "Short" + v], { id: id + v, when: `so == ${v}`, tile: true, tint: k, ...more })) });
/** A long beam of pieces of about two metres that do not lie quite in line. */
const beam = (id, { length, offset, when, ...more }) => ({ type: "repeat", id: id + "s", ...(when ? { when } : {}), vars: { lb: length, nb: "max(1, round(lb / 1.9))" }, count: "nb", step: ["lb / nb", 0, 0], offset, jitter: { position: [0, 0.003, 0.0015] }, node: sort(id, "beam", { length: "lb / nb + 0.003", jitter: { shade: 0.08 }, ...more }) });
const rail = (id, more) => sort(id, "beam", { jitter: { shade: 0.08, rotate: [0, 0, 0.45], position: [0, 0.006, 0.001] }, ...more });
const post = (id, more) => sort(id, "post", { jitter: { shade: 0.08, rotate: [0, 0, 0.35] }, ...more });

/** One plastered field from y0 to y1, as wide as the gap between two posts. `dirt`: which sort of panel. */
const PL = ["Low", "Square", "Tall"];
const panel = (id, { x = 0, wide = "p - bw + 0.04", y0, y1, when, sorts = [0, 0, 1, 2, 3] }) => ({ type: "choice", id, ...(when ? { when } : {}), options: sorts.map((s, i) => ({ weight: 1, node: part(PL.map((n) => "panel" + n + s), { id: `${id}x${i}`, vars: { to: "0.96 + 0.08 * random", wa: "0.03 * (rand(2) - 0.5)" }, length: wide, height: `${y1} - (${y0})`, offset: [x, y0, -0.038], tint: ["wr * to * (1 + wa)", "wg * to", "wb * to * (1 - wa)"] }) })) });

const SLOPE = 2.55, windowOf = () => windowNode("T", { size: { length: "ww", height: "wh" }, tint: C("t"), offset: [0, "yS", "cased ? -0.062 : -0.045"], closed: "wT0", ajar: [["wT1", "gT8"], ["wT2", "gT9"], ["wT1", "gT8"]] }), dormerOf = () => dormer(0, String(SLOPE), k, C("t"));
/** Only those parts that these nodes name. */
const needed = (parts, nodes) => { const names = new Set(), walk = (v) => { if (typeof v === "string") names.add(v); else if (v && typeof v === "object") Object.values(v).forEach(walk); }; walk(nodes); return Object.fromEntries(Object.entries(parts).filter(([n]) => names.has(n))); };
const SILL = 0.22, RAIL = 0.2;
const isWindow = (i) => `((n < 3 || ${i} > 0 && ${i} < n - 1) && ${i} != fg && (wm == 1 || wm == 2 && mod(${i}, 3) != mod(f, 2) * 2))`;
/** Casing of red boards around a window, a finger thick, and the moulded sill. The sash lies a hand's breadth behind. */
const casing = { type: "group", id: "casing", when: "cased", children: [
  part("caseL", { height: "wh + 0.02", offset: ["-ww / 2 - 0.053", "yS - 0.005", 0.005], tint: k, jitter: { shade: 0.05 } }), part("caseR", { height: "wh + 0.02", offset: ["ww / 2 + 0.053", "yS - 0.005", 0.005], tint: k, jitter: { shade: 0.05 } }),
  part("caseHead", { length: "ww + 0.25", offset: [0, "yS + wh - 0.012", 0.008], tint: k, jitter: { shade: 0.05 } }),
  part("caseSill", { length: "ww + 0.30", offset: [0, "yS - 0.103", 0.02], tint: k, jitter: { shade: 0.05, rotate: [0, 0, 0.25] } }),
] };

/** What stands in the low field under a window. kd: 0 nothing, 1 plain struts, 2 cross, 3 carved strut, 4 carved strut beside a plain one. */
const low = { y: SILL - 0.015, h: `yS - ${RAIL} - ${SILL} + 0.03` };
const carved = (when, x, wide, side) => group(...each(5, (d) => part("carved" + (d * 2 + side), { when: `(${when}) && dv == ${d}`, length: wide, height: low.h, offset: [x, low.y, -0.054] })));
const apron = { type: "group", id: "apron", when: "!end && ix != fg", vars: { r5: "mod(ix * 2 + f + r0, 5)", kd: "orn == 0 ? 0 : orn == 1 ? 1 : orn == 2 ? 2 : orn == 3 ? (mod(ix + f, 2) ? 3 : 1) : r5 == 0 || r5 == 3 ? 2 : r5 == 1 ? 4 : r5 == 2 ? 1 : 3", dv: "mod(ix * 2 + f * 3 + r0, 5)", cv: "orn == 2 ? 4 : mod(ix + f * 2 + r0, 3)", sv: "mod(ix + f * 2 + r0, 5)" }, children: [
  ...each(10, (v) => part("strut" + v, { when: `kd == 1 && sv + 5 * (hew == 2) == ${v}`, length: v % 5 === 4 ? "(p - bw) * 0.52" : "p - bw + 0.03", height: low.h, offset: [0, low.y, -0.06], tint: k, jitter: { shade: 0.08 } })),
  ...each(5, (v) => part("cross" + v, { when: `kd == 2 && cv == ${v}`, length: "p - bw + 0.03", height: low.h, offset: [0, low.y, v === 4 ? -0.06 : -0.054], ...(v === 4 ? { tint: k, jitter: { shade: 0.08 } } : {}) })),
  carved("kd == 3 && ix < n / 2", 0, "min(0.5, p - bw - 0.1)", 0), carved("kd == 3 && ix >= n / 2", 0, "min(0.5, p - bw - 0.1)", 1),
  { type: "group", when: "kd == 4", vars: { hw: "(p - bw + 0.03) / 2" }, children: [carved("ix < n / 2", "hw / 2 - 0.03", "min(0.46, hw + 0.04)", 1), carved("ix >= n / 2", "0.03 - hw / 2", "min(0.46, hw + 0.04)", 0),
    ...[0, 5].flatMap((q) => [part("strut" + (2 + q), { when: `ix < n / 2 && hew ${q ? "==" : "!="} 2`, length: "hw + 0.06", height: low.h, offset: ["-hw / 2 + 0.02", low.y, -0.061], tint: k }), part("strut" + (3 + q), { when: `ix >= n / 2 && hew ${q ? "==" : "!="} 2`, length: "hw + 0.06", height: low.h, offset: ["hw / 2 - 0.02", low.y, -0.061], tint: k })])] },
] };

/** The field at the end of a wall: a long brace to the corner, two rails, at a corner a carved strut and a head brace. */
const ends = { type: "group", id: "endField", when: "end && ix != fg", vars: { lf: "ix == 0", sd: "lf ? -1 : 1", near: "lf && cs || !lf && ce", ea: "near ? 0.19 : 0.11", xm: "-sd * ea / 2", wd: "p - bw / 2 - ea", yU: "yP - 0.56" }, children: [
  panel("endLow", { x: "xm", wide: "wd + 0.03", y0: SILL - 0.01, y1: `yS - ${RAIL} + 0.01`, sorts: [0, 1, 3] }), panel("endMid", { x: "xm", wide: "wd + 0.03", y0: "yS - 0.01", y1: "yU + 0.01" }), panel("endTop", { x: "xm", wide: "wd + 0.03", y0: "yU + 0.16", y1: "yP + 0.01", sorts: [1, 2] }),
  rail("endRailA", { length: "wd + 0.03", height: RAIL, offset: ["xm", `yS - ${RAIL}`, Z - 0.007] }), rail("endRailB", { length: "wd + 0.03", height: 0.17, offset: ["xm", "yU", Z - 0.004] }),
  ...each(4, (v) => part("long" + v, { when: `${v % 2 ? "!" : ""}lf && hew ${v > 1 ? "==" : "!="} 2`, length: "wd", height: "yU - 0.19", offset: ["xm", 0.2, -0.066], tint: k, jitter: { shade: 0.08 } })),
  { type: "group", when: "orn > 2 && near", vars: { dv: "mod(f * 2 + r0 + 1, 5)", kn: "mod(f + r0, 2)" }, children: [
    carved("lf", "xm - wd / 2 + 0.19", "0.36", 1), carved("!lf", "xm + wd / 2 - 0.19", "0.36", 0),
    ...[0, 1].flatMap((d) => [part("knee" + (d * 2 + 1), { when: `lf && kn == ${d}`, length: 0.32, height: "yP - yU - 0.15", offset: ["xm - wd / 2 + 0.155", "yU + 0.16", -0.050] }), part("knee" + d * 2, { when: `!lf && kn == ${d}`, length: 0.32, height: "yP - yU - 0.15", offset: ["xm + wd / 2 - 0.155", "yU + 0.16", -0.050] })]),
  ] },
] };
const figure = { type: "group", id: "figure", when: "ix == fg", vars: { gr: "orn > 2 ? 1 + mod(f + r0, 2) : mod(f + r0, 2) * 3" }, children: [
  panel("figLow", { y0: SILL - 0.01, y1: `yS - ${RAIL} + 0.01`, sorts: [0, 1, 3] }), panel("figTop", { y0: "yS - 0.01", y1: "yP + 0.01" }), rail("figRail", { length: "p - bw + 0.03", height: RAIL, offset: [0, `yS - ${RAIL}`, Z - 0.007] }),
  ...each(4, (v) => part("mann" + v, { when: `gr == ${v}`, length: "p - bw + 0.05", height: "yP - 0.2", offset: [0, 0.21, "gr % 3 == 0 ? -0.064 : -0.056"], ...(v % 3 ? {} : { tint: k }) })),
] };
/** A field between two posts. */
const field = { type: "group", id: "field", vars: { p: "length", ix: "index", end: "n > 2 && (ix == 0 || ix == n - 1)", win: isWindow("ix"), vl: "vines && mod(ix - mod(f, 2), 4) == 2 && win && " + isWindow("(ix - 1)"), vr: "vines && mod(ix + 1 - mod(f, 2), 4) == 2 && win && " + isWindow("(ix + 1)"), ww: "min(cased ? 0.92 : 1.1, p - (cased ? 0.31 : bw - 0.02)) - (vl + vr) * 0.09", sh: "(vl - vr) * 0.03", gp: "(p - bw - ww) / 2 - (cased ? 0.118 : 0)" }, children: [
  ends, figure,
  { type: "group", id: "middle", when: "!end && ix != fg", children: [
    panel("low", { y0: SILL - 0.01, y1: `yS - ${RAIL} + 0.01`, sorts: [0, 1, 1, 3] }), rail("rail", { length: "p - bw + 0.03", height: RAIL, offset: [0, `yS - ${RAIL}`, Z - 0.007] }),
    { type: "group", id: "blind", when: "!win", vars: { hi: "mod(ix + f, 2)" }, children: [panel("tall", { when: "!hi", y0: "yS - 0.01", y1: "yP + 0.01" }), panel("tallA", { when: "hi", y0: "yS - 0.01", y1: "yP - 0.55" }), panel("tallB", { when: "hi", y0: "yP - 0.42", y1: "yP + 0.01", sorts: [1, 2] }), rail("railB", { when: "hi", length: "p - bw + 0.03", height: 0.16, offset: [0, "yP - 0.56", Z - 0.004] })] },
  ] },
  apron,
  // Window posts close what is left between the casing and the next timber of a wide field.
  ...[-1, 1].map((e) => part(["post0", "postShort0"], { id: e < 0 ? "jambL" : "jambR", when: `win && gp ${e < 0 ? "+" : "-"} sh > 0.001`, tile: true, tint: k, height: "yP - yS + 0.03", length: `gp ${e < 0 ? "+" : "-"} sh + 0.05`, offset: [`${e} * ((p - bw - gp) / 2 - 0.005) + sh / 2`, "yS - 0.01", Z - 0.003] })),
  { type: "group", id: "opening", when: "win", offset: ["sh", 0, 0], vars: { seen: "ix * 5 + f * 7 + floor(r0)", chance: "ajar" }, children: [
    windowOf(), casing,
  ] },
  part("coat", { when: "coat && f == 1 && ix == (fg > 1 ? fg - 1 : mid) && !end && !win", offset: [0, "yS + 0.40", 0.034] }),
] };
/** Downpipe at the free ends of the wall: straight on each storey, a slanting piece under each jetty and up to the gutter. */
const pipes = each(2, (e) => ({ type: "group", id: "pipe" + e, when: `pipes && roof != 'none' && ${e ? "!ce" : "!cs"}`, offset: [e ? "length / 2 - 0.11" : "0.11 - length / 2", 0, 0.155], vars: { lo: "f ? -0.36 : -foot", hi: "f < storeys - 1 ? h - (jetty > 0 ? 0.64 : 0.36) : h - 0.50" }, children: [
  part("pipe", { offset: [0, "lo", 0], height: "hi - lo" }),
  part("pipe", { when: "f < storeys - 1 && jetty > 0", offset: [0, "hi - 0.01", 0], height: "sqrt(0.0784 + jetty * jetty) + 0.02", rotate: ["57.3 * (jetty / 0.28 - jetty * jetty * jetty / 0.079)", 0, 0] }),
  part("pipe", { when: "f == storeys - 1", offset: [0, "hi - 0.02", 0], height: 0.72, rotate: [38, 0, 0] }),
] }));
const section = { type: "group", vars: { cs: "index > 0", ce: "index < count - 1", n: "max(1, round(length / panel))", bw: "0.2 * stout", yS: 0.94, mid: "floor(n / 2)", fg: "figures && n > 4 ? mid : -9", wm: "windows == 'many' || windows == 'front' && index == 0 ? 1 : windows == 'none' ? 0 : 2", r0: "floor(rand(7) * 5)", under: "f < storeys - 1 ? mouldings == 'rich' || mouldings == 'plain' : roof != 'none'",
  yP: "under ? h - 0.40 : h - 0.2", wh: "min(1.55, yP - yS - (cased ? 0.1 : -0.01))", orn: "ornament == 'none' ? 0 : ornament == 'struts' ? 1 : ornament == 'crosses' ? 2 : ornament == 'carved' ? 3 : 4", hew: "hewn == 'none' ? 0 : hewn == 'some' ? 1 : hewn == 'left' ? index == 0 ? 2 : 0 : hewn == 'right' ? index == 0 ? 0 : 2 : 2", bare: "under ? 0.16 : 0.2" }, children: [
  beam("sill", { length: "length", height: SILL, offset: [0, 0, Z + 0.006] }), beam("plate", { length: "length", height: "bare", offset: [0, "yP", Z + 0.004] }),
  { type: "group", when: "f > 0 && mouldings != 'none' && mouldings != 'heads'", offset: ["(cs - ce) * 0.115", -0.3, -0.06], children: [
    part("mould", { when: "mouldings == 'rich' && !(rope && f == 1)", length: "length - 0.23 * (cs + ce)", tile: true }), part("mouldRope", { when: "mouldings == 'rich' && rope && f == 1", length: "length - 0.23 * (cs + ce)", tile: true }), part("mouldPlain", { when: "mouldings == 'plain'", length: "length - 0.23 * (cs + ce)", tile: true, tint: k }),
  ] },
  { type: "repeat", when: "f > 0 && mouldings == 'heads'", count: "n * 2 + 1", step: ["(length - 0.2) / (n * 2)", 0, 0], node: { type: "choice", id: "heads", options: [0, 1].map((v) => ({ weight: 1, node: part("head" + v, { height: 0.2, width: "jetty + 0.24", tint: k, jitter: { shade: 0.1, position: [0.01, 0, 0.006], rotate: [0, 1, 0.6] }, offset: [0, -0.2, "0.03 - (jetty + 0.24) / 2"] }) })) } },
  ...pipes,
  { type: "along", spacing: "length / n", height: "h",
    post: { type: "group", vars: { ip: "index", last: "count - 1", wa: isWindow("ip"), wb: isWindow("(ip - 1)"), vi: "vines && ip > 1 && ip < last - 1 && mod(ip - mod(f, 2), 4) == 2 && wa && wb", hp: `yP - ${SILL} + 0.03`, wv: "bw * (0.93 + 0.14 * random)" }, children: [
      post("posts", { when: "!vi && ip > 0 && ip < last", height: "hp", length: "wv", offset: [0, SILL - 0.01, Z + 0.002] }), post("ends", { when: "ip == 0 && !cs || ip == last && !ce", height: "hp", length: "bw + 0.03", offset: ["ip == 0 ? 0.12 : -0.12", SILL - 0.01, Z + 0.003] }),
      { type: "group", when: "vi", vars: { vv: "mod(ip + f * 2 + r0, 3)" }, children: each(3, (v) => part("vine" + v, { when: `vv == ${v}`, height: "hp", length: "max(0.24, bw)", offset: [0, SILL - 0.01, -0.050] })) },
    ] },
    between: field },
] };

// ---- roof and base -------------------------------------------------------------------------------------------
const skin = (material, color, uv, profile, more = {}) => ({ type: "strip", material, color, uv, step: 1000, smooth: false, openings: "ignore", profile, ...more });
const nothing = { type: "group", children: [] };
const turn = (children, rest) => ({ type: "along", spacing: 1000, height: "h", width: 0.16, cornerAngle: 20, start: nothing, end: nothing, corner: { type: "group", rotate: [0, "-bend / 2", 0], when: "bend > 45", children }, between: rest });
const roofTop = { type: "group", when: "roof != 'none'", vars: { j: "(storeys - 1) * jetty" }, offset: [0, "foot + storeys * h", "j"], children: [
  turn([part("mouldCorner", { when: "mouldings == 'rich'", offset: [0.02, -0.3, 0.02] }), part("mouldCornerPlain", { when: "mouldings != 'rich'", tint: k, offset: [0.02, -0.3, 0.02] }), part("gutterCorner", { offset: [0.431, 0.059, 0.431] })],
    { type: "group", vars: { cs: "index > 0", ce: "index < count - 1" }, children: [
      { type: "group", offset: ["(cs - ce) * 0.075", -0.3, 0.02], children: [part("mould", { when: "mouldings == 'rich'", length: "length - 0.15 * (cs + ce)", tile: true }), part("mouldPlain", { when: "mouldings != 'rich'", length: "length - 0.15 * (cs + ce)", tile: true, tint: k })] },
      part("gutter", { offset: ["(ce - cs) * 0.093", 0.055, 0.60], length: "length + 0.186 * (cs + ce)", tile: true }),
      { type: "repeat", id: "dormers", when: "roof == 'mansard' && dormers", vars: { nd: "max(1, round((length - 1) / 2.7))", first: "floor(rand(4) * 12)" }, count: "nd", step: ["(length - 1.2) / nd", 0, 0], node: { type: "group", vars: { seen: "index + first" }, offset: ["(cs - ce) * 0.25", 0.84, 0.01], children: [dormerOf()] } },
    ] }),
  skin("plasterSide", ["kr * 0.8", "kg * 0.8", "kb * 0.8"], [2, 2], [[0.50, 0.075], [0.10, 0.04]]),                  // soffit
  skin("plasterSide", ["kr * 0.8", "kg * 0.8", "kb * 0.8"], [2, 2], [[0.50, 0.16], [0.515, 0.155], [0.515, 0.075], [0.50, 0.075]]),
  skin("slateSide", [1, 1, 1], [3.2, 3.2], [[-1.00, 3.22], [-0.985, 3.14], [-0.60, 2.16], [-0.20, 1.14], [0.06, 0.58], [0.28, 0.31], [0.57, 0.17], [0.57, 0.15], [0.50, 0.15]], { when: "roof == 'mansard'", smooth: true }),
  skin("slateSide", [1, 1, 1], [3.2, 3.2], [["-1.17 - j", "3.4 + j / 2"], [-0.93, 3.28], [-0.93, 3.25]], { when: "roof == 'mansard'" }),
  skin("plasterSide", ["kr * 0.9", "kg * 0.9", "kb * 0.9"], [2, 2], [[-0.90, 3.26], [-0.885, 3.25], [-0.885, 3.19], [-0.93, 3.17], [-0.95, 3.10], [-1.0, 3.09]], { when: "roof == 'mansard'" }),
  skin("plasterSide", ["wr * 0.8", "wg * 0.79", "wb * 0.77"], [3, 3], [["-1.17 - j", 0], ["-1.17 - j", "3.4 + j / 2"]], { when: "roof == 'mansard'", caps: true }),
  skin("slateSide", [1, 1, 1], [3.2, 3.2], [[-0.2, 1.05], [0.0, 0.62], [0.24, 0.33], [0.57, 0.17], [0.57, 0.15], [0.50, 0.15]], { when: "roof == 'eaves'", smooth: true }),
  skin("slateSide", [1, 1, 1], [3.2, 3.2], [[-0.24, 0], [-0.2, 1.05]], { when: "roof == 'eaves'" }),
] };

const choices = (v) => Object.fromEntries(v);
export const fachwerkwand = {
  id: "timber-wall", version: "0.2.0", name: { en: "Timber-framed wall", de: "Fachwerkwand" }, shape: "line", tags: ["wall", "house", "town"],
  description: { en: "Broad timber framing with jetties, cased windows, carved struts and painted mouldings. The front is on the right of the line.", de: "Kräftiges Fachwerk mit vorkragenden Geschossen, bekleideten Fenstern, geschnitzten Streben und bemalten Gesimsen. Die Schauseite liegt rechts der Linie." },
  params: {
    storeys: num(1, 4, 1, 3, "Geschosse", "Storeys"), storeyHeight: num(2.4, 3.4, 0.05, 2.8, "Geschosshöhe", "Storey height", "m"), jetty: num(0, 0.3, 0.01, 0.14, "Auskragung je Geschoss", "Jetty per storey", "m"),
    panel: num(0.85, 1.6, 0.05, 1.1, "Breite der Felder", "Panel width", "m"), stout: num(0.7, 1.6, 0.05, 1.2, "Stärke der Hölzer", "Width of the timbers"), foot: num(0, 4, 0.05, 0.35, "Steinsockel", "Stone plinth", "m"),
    wood: pick("oxblood", "Farbe des Holzes", "Timber colour", [["oxblood", "Ochsenblut", "Oxblood"], ["red", "Rot", "Red"], ["brown", "Braun", "Brown"], ["black", "Schwarzbraun", "Black brown"], ["grey", "Grau", "Grey"], ["ochre", "Ocker", "Ochre"]]),
    hewn: pick("some", "Beilspuren im Holz", "Adze marks", [["none", "kaum", "hardly any"], ["some", "einige Hölzer", "on some timbers"], ["strong", "überall", "all over"], ["right", "nur nach der ersten Ecke", "only after the first corner"]]),
    infill: pick("white", "Farbe der Gefache", "Infill colour", [["white", "Kalkweiß", "Lime white"], ["cream", "Creme", "Cream"], ["yellow", "Gelb", "Yellow"], ["ochre", "Ocker", "Ochre"], ["rose", "Altrosa", "Rose"], ["grey", "Grau", "Grey"], ["sand", "Sand", "Sand"]]),
    ornament: pick("rich", "Schmuck der Felder", "Ornament", [["none", "schlicht", "plain"], ["struts", "Streben", "Struts"], ["crosses", "Kreuze", "Crosses"], ["carved", "geschnitzte Streben", "Carved struts"], ["rich", "reich gemischt", "Rich mix"]]),
    mouldings: pick("rich", "Gesimse", "Mouldings", [["none", "keine", "none"], ["heads", "Balkenköpfe", "Beam heads"], ["plain", "einfarbig", "plain"], ["rich", "profiliert und bemalt", "moulded and painted"]]), rope: yes(false, "Gedrehtes Seil am untersten Gesims", "Twisted rope on the lowest moulding"),
    windows: pick("some", "Fenster", "Windows", [["none", "keine", "none"], ["some", "einige", "some"], ["front", "vorn viele, nach der Ecke einige", "many in front, some after the corner"], ["many", "in jedem freien Feld", "in every free panel"]]), cased: yes(true, "Bekleidung und Fensterbank", "Casing and sill"), trim: pick("ochre", "Farbe der Fenster", "Window colour", [["ochre", "Ocker", "Ochre"], ["white", "Weiß", "White"], ["brown", "Braun", "Brown"], ["grey", "Grau", "Grey"]]), ajar: num(0, 1, 0.05, 0.3, "Anteil offener Fenster", "Share of open windows"),
    roof: pick("mansard", "Dach", "Roof", [["none", "keins", "none"], ["eaves", "nur Traufe", "eaves only"], ["mansard", "steiles Schieferdach", "steep slate roof"]]), dormers: yes(true, "Gauben", "Dormers"), pipes: yes(true, "Fallrohre an den Enden", "Downpipes at the ends"), rooms: yes(true, "Räume hinter den Fenstern", "Rooms behind the windows"),
    figures: yes(true, "Mann-Figur in der Mitte", "Figure in the middle"), vines: yes(true, "Geschnitzte Ranken zwischen Fenstern", "Carved vines between windows"), coat: yes(false, "Wappen", "Coat of arms"),
  },
  parts: {
    ...choices(each(3, (v) => v).flatMap((v) => [["beam" + v, P("rfBeam", [2, 0.2, 0.16], "x", { variant: v * 2 })], ["beamShort" + v, P("rfBeam", [1, 0.2, 0.16], "x", { variant: v * 2 + 1 })], ["post" + v, P("rfPost", [0.2, 2, 0.16], "y", { variant: v * 2 })], ["postShort" + v, P("rfPost", [0.2, 1, 0.16], "y", { variant: v * 2 + 1 })]])),
    ...choices(each(4, (s) => s).flatMap((s) => PL.map((n, i) => ["panel" + n + s, P("rfPanel", [0.9, [0.6, 1, 1.7][i], 0.044], "x", { variant: s * 3 + i })]))),
    mould: P("rfMould", [2, 0.36, 0.34], "x", { variant: 0 }), mouldRope: P("rfMould", [2, 0.36, 0.34], "x", { variant: 1 }), mouldPlain: P("rfMouldPlain", [2, 0.36, 0.34]), mouldCorner: P("rfMouldCorner", [0.34, 0.36, 0.34], "x", { variant: 0 }), mouldCornerPlain: P("rfMouldCorner", [0.34, 0.36, 0.34], "x", { variant: 1 }), mouldCornerRope: P("rfMouldCorner", [0.34, 0.36, 0.34], "x", { variant: 2 }),
    corner: P("rfCorner", [0.34, 2.5, 0.34], "y"), cornerPlain: P("rfCornerPlain", [0.34, 2.5, 0.34], "y"), head0: P("rfHead", [0.18, 0.22, 0.34], "x", { variant: 0 }), head1: P("rfHead", [0.18, 0.22, 0.34], "x", { variant: 1 }),
    ...choices(each(10, (v) => ["strut" + v, P("rfStrutV", [v % 5 === 4 ? 0.47 : 0.9, 0.75, 0.12], "x", { variant: v })])), ...choices(each(5, (v) => ["cross" + v, P("rfStrutX", [0.9, 0.75, 0.12], "x", { variant: v })])), ...choices(each(10, (v) => ["carved" + v, P("rfStrutCarved", [0.45, 0.75, 0.12], "x", { variant: v })])),
    ...choices(each(4, (v) => ["mann" + v, P("rfMann", [0.9, 2.4, 0.14], "y", { variant: v })])), ...choices(each(4, (v) => ["long" + v, P("rfStrutLong", [0.9, 2.4, 0.14], "y", { variant: v })])), ...choices(each(4, (v) => ["knee" + v, P("rfKnee", [0.36, 0.48, 0.12], "y", { variant: v })])), ...choices(each(3, (v) => ["vine" + v, P("rfPostCarved", [0.24, 2.4, 0.16], "y", { variant: v })])),
    caseL: P("rfCaseSide", [0.13, 1.5, 0.06], "y", { variant: 0 }), caseR: P("rfCaseSide", [0.13, 1.5, 0.06], "y", { variant: 1 }), caseHead: P("rfCaseHead", [1, 0.14, 0.08]), caseSill: P("rfCaseSill", [1, 0.115, 0.17]), coat: P("rfCoat", [0.5, 0.7, 0.1], "y"), gutter: P("rfGutter", [2, 0.13, 0.16]), gutterCorner: P("rfGutter", [0.5, 0.08, 0.5], "x", { variant: 1 }), pipe: P("rfPipe", [0.11, 2, 0.14], "y"),
    ...needed({ ...windowParts, ...dormerParts }, [windowOf(), dormerOf()]),
  },
  root: { type: "group", vars: { h: "storeyHeight", ...colour("k", "wood", TIMBER), ...colour("w", "infill", INFILL), ...colour("t", "trim", TRIM) }, children: [
    skin("rubbleSide", [1, 1, 1], [2.5, 2.5], [["rooms ? -1.17 : -0.16", 0], ["rooms ? -1.17 : -0.16", "foot"], [0.03, "foot"], [0.05, "foot - 0.03"], [0.06, 0]], { when: "foot > 0", caps: true }),
    roofTop,
    { type: "repeat", id: "storeys", count: "storeys", node: { type: "group", vars: { f: "index" }, offset: [0, "foot + f * h", "f * jetty"], children: [
      { type: "group", when: "rooms", children: [skin("plasterSide", [0.34, 0.29, 0.24], [3, 3], [[-0.165, "h - 0.04"], [-1.15, "h - 0.04"], [-1.15, 0.02], [-0.165, 0.02]]), skin("plasterSide", ["wr * 0.8", "wg * 0.79", "wb * 0.77"], [3, 3], [["-1.17 - f * jetty", 0], ["-1.17 - f * jetty", "h"], [-0.15, "h"], [-0.15, "h - 0.01"]], { caps: true })] },
      skin("plasterSide", [0.6, 0.58, 0.55], [3, 3], [[-0.16, 0], [-0.16, "h"]], { when: "!rooms && windows == 'none'" }),
      turn([
        part("corner", { when: "mouldings == 'rich'", height: "h", offset: [-0.15, 0, -0.15] }), part("cornerPlain", { when: "mouldings != 'rich'", height: "h", tint: k, offset: [-0.15, 0, -0.15] }),
        part("mouldCorner", { when: "f > 0 && mouldings == 'rich' && !(rope && f == 1)", offset: [-0.06, -0.3, -0.06] }), part("mouldCornerRope", { when: "mouldings == 'rich' && rope && f == 1", offset: [-0.06, -0.3, -0.06] }), part("mouldCornerPlain", { when: "f > 0 && mouldings == 'plain'", tint: k, offset: [-0.06, -0.3, -0.06] }),
      ], section),
    ] } },
  ] },
};
export const kits = [fachwerkwand];
const wall = (points, params, name) => ({ kit: "timber-wall", name, shape: { type: "line", points, closed: false, smooth: false }, params });
export const structures = [
  wall([[-10, 0, 0], [0, 0, 0], [0, 0, -7.6]], { windows: "front", hewn: "right" }, "Fachwerkwand, reich"),
  wall([[8, 0, 0], [15, 0, 0], [15, 0, -5]], { storeys: 2, ornament: "struts", mouldings: "heads", wood: "brown", infill: "cream", trim: "white", vines: false, hewn: "some", roof: "eaves" }, "Fachwerkwand, schlicht"),
];
export const covers = [];

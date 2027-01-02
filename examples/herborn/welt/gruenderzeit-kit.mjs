// Houses of about 1850 to 1930: brick, plaster, stone and slate, with cross gable, oriel, tower, balcony and the roofs of that time.
// X along the street, +Z to the street. The height of the spot is the ridge, `eaves` the height of the eaves: roof pitch follows from both.
import { lin, num, pick, P, group, colour } from "./stadthaus.mjs"; import { WALL2, WOOD2, TRIM2 } from "./altstadt.mjs";
const C = (v) => [v + "r", v + "g", v + "b"], yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def }), part = (p, more) => ({ type: "part", part: p, ...more }), ONE = [1, 1, 1], SKIN = { step: 1000, smooth: false };
export const WALL3 = { ...WALL2, apricot: lin("#dcae82"), light: lin("#f2e0ae"), brickred: lin("#b0705a") };
export const STONE3 = { red: lin("#9c6452"), yellow: lin("#bda274"), grey: lin("#9b978d"), basalt: lin("#5e5a55"), brown: lin("#70503f"), white: lin("#dedace"), pale: lin("#d2c390") };
export const PAINT3 = { ...WOOD2, green: lin("#47604f"), white: [0.85, 0.85, 0.82] };
const strip = (material, color, uv, profile, more = {}) => ({ type: "strip", material, color, uv, ...SKIN, profile, ...more });
const PL = [3, 3], rub = ["qr", "qg", "qb"].map((v) => `min(1, 0.22 + ${v} * 2.8)`), ash = ["qr", "qg", "qb"].map((v, i) => `min(1, 0.28 + ${v} * ${[1.6, 1.75, 1.9][i]})`);
/** All wall materials: number, upright picture, picture for caps, colour, metres per picture upright and lying. */
const LOOKS = [["plaster", "< 2", "plasterSide", "plaster", C("w"), PL, PL], ["slate", "== 2", "slateWallSide", "slateWall", ONE, [2, 2], [2, 2]], ["brick", "== 3", "brickSide", "brick", [0.84, 0.78, 0.78], [1.5, 2], [2, 1.5]], ["rubble", "== 4", "rubbleSide", "rubble", rub, [2.6, 2.6], [2.6, 2.6]], ["ashlar", "== 5", "ashlarSide", "ashlar", ash, [2.4, 2.4], [2.4, 2.4]], ["yellowbrick", "== 6", "brickYellowSide", "brickYellow", ONE, [1.5, 2], [2, 1.5]], ["tilehung", "== 7", "tilesSide", "tiles", [0.42, 0.4, 0.44], [1.9, 1.7], [1.7, 1.9]]];
const CODE = { plaster: 0, timber: 1, slate: 2, brick: 3, rubble: 4, ashlar: 5, yellowbrick: 6, tilehung: 7 };
const code = (name, other = "0", keys = Object.keys(CODE)) => keys.map((k) => `${name}=='${k}'?${CODE[k]}:`).join("") + other;
const skin = (look, profile, more = {}) => group(...LOOKS.map(([, is, side, , color, uv]) => strip(side, color, uv, profile, { when: `${look} ${is}`, ...more })));
/** An upright gable of any outline, drawn by the caps of a strip along the ridge. */
const caps = (look, profile, more = {}) => group(...LOOKS.map(([, is, , flat, color, , uv]) => strip(flat, color, uv, profile, { when: `${look} ${is}`, caps: true, ...more })));
/** A box of another size turned by a quarter: its X runs to the old +Z. */
const quarter = (old, long, wide, ...nodes) => ({ type: "along", spacing: 1000, height: "height", width: long, between: { type: "along", on: "left", spacing: 1000, height: "height", width: wide, between: { type: "group", offset: [0, 0, `-(${old}) / 2`], children: nodes } } });
/** A box of the width w around x. */
const cell = (x, w, deep, node, more = {}) => ({ type: "along", spacing: 1000, margin: [`length / 2 + (${x}) - (${w}) / 2`, `length / 2 - (${x}) - (${w}) / 2`], width: deep, between: node, ...more });
const wood = (y1, y0, out = 0.03) => strip("plasterSide", C("d"), PL, [[0, y1], [out, y1], [out, y0], [0, y0]]);
const stud = (more) => part("post", { tint: C("d"), width: 0.1, ...more });
const pane = (w, h, x = 0, id = "p") => ({ type: "choice", id, options: [2, 2, 1].map((weight, v) => ({ weight, node: part("w" + v, { length: w, height: h, tint: C("c"), offset: [x, 0, 0.012] }) })) });
/** Window with its surround; the foot of the opening is at 0. `sr`: 0 none, 1 frame, 2 flat arch, 3 hood, 4 pediment, 5 shutters. */
const window = (w, h, sr0, pair, id, sr = "sr") => ({ type: "group", vars: { sr: sr0 }, children: [
  { ...pane(w, h, 0, id + "a"), when: `!(${pair})` }, { type: "repeat", when: pair, count: 2, step: [`(${w}) * 0.53`, 0, 0], node: pane(`(${w}) * 0.47`, h, 0, id + "b") },
  ...[[1, 1.78, 0.0], [2, 2.02, 0.0], [3, 2.02, 0.06], [4, 2.24, 0.06]].map(([s, H, z], i) => part("case" + i, { when: `(${sr}) == ${s}`, length: `(${w}) * ${[1.36, 1.36, 1.44, 1.56][i]}`, height: `(${h}) * ${Math.round((H / 1.5) * 1000) / 1000}`, offset: [0, `-0.08 * (${h})`, z + 0.01], tint: C("q") })),
  part("beam", { when: `(${sr}) == 0 || (${sr}) == 5`, length: `(${w}) + 0.16`, height: 0.07, width: 0.16, offset: [0, -0.07, 0.03], tint: C("q") }),
  { type: "repeat", when: `(${sr}) == 5`, count: 2, step: [`(${w}) + 0.5`, 0, 0], node: part("shutter", { length: 0.45, height: h, offset: [0, 0, 0.03], tint: C("d") }) },
] });
/** What every wall of a storey has: its material, timbers, the band between the storeys, the base. Needs look, f, h, yS, wh. */
const storeyWall = group(
  skin("look", [[0, "h"], [0, 0]]),
  { type: "group", when: "look == 1", children: [wood(0.2, 0), wood("h", "h - 0.2"), wood("yS - 0.02", "yS - 0.16"), wood("yS + wh + 0.16", "yS + wh + 0.02")] },
  strip("plasterSide", C("q"), PL, [[0, 0.1], [0.07, 0.07], [0.07, -0.06], [0, -0.1]], { when: "f > 0 && look != 1 && (sur > 0 && sur < 5 || look == 0) && segment != 2" }),
  ...["yS - 0.05", "yS + wh + 0.2", "h - 0.45"].map((y, i) => strip("brickYellowSide", ONE, [1.5, 2], [[0.014, y], [0.014, `${y} - 0.13`]], { when: `look == 3 && ${["(sur == 0 || rG < 0.5)", "sur == 0 && rG < 0.4", "sur == 0"][i]} && segment != 2${i === 2 ? " && f == floors - 1" : ""}` })),
  strip("plasterSide", C("d"), PL, [[0, 0.14], [0.1, 0.1], [0.1, -0.08], [0, -0.1]], { when: "f > 0 && look == 1" }),
  strip("rubbleSide", rub, [2.6, 2.6], [[0, "foot"], [0.07, "foot - 0.04"], [0.07, 0]], { when: "ft && f == 0 && foot > 0.05 && look != 4 && !(segment == 1 && nbR || segment == 3 && nbL)" }),
);
const STOREY = { f: "index", h: "f == 0 ? g : fh", look: "f == 0 ? lg : f == floors - 1 ? lt : lu", yS: "f == 0 ? foot + 0.75 : fh > 2.9 ? 0.85 : 0.72", wh: "min(windowHeight * (f > 1 && f == floors - 1 ? 0.86 : 1), h - yS - (f == floors - 1 && round ? 0.6 : 0.36))" };
const storeys = (node) => ({ type: "repeat", count: "floors", center: false, step: [0, 0, 0], node: { type: "group", vars: STOREY, offset: [0, "f == 0 ? 0 : g + (f - 1) * fh", 0], children: [node] } });

const shop = { type: "group", vars: { ns: "max(1, round(length / 2.4))", sh: "min(3.1, h - 0.5)" }, children: [
  strip("plasterSide", [0.05, 0.05, 0.05], PL, [["0.012", "sh"], ["0.012", 0]]),
  part("beam", { length: "length", tile: true, height: 0.45, width: 0.2, offset: [0, "sh", 0.06], tint: C("d") }), part("beam", { length: "length + 0.1", tile: true, height: 0.09, width: 0.34, offset: [0, "sh + 0.45", 0.08], tint: C("d") }),
  { type: "along", spacing: "length / ns", height: "sh", post: part("post", { height: "sh", length: 0.26, width: 0.2, offset: [0, 0, 0.07], tint: C("d") }), between: group(
    part("shopDoor", { when: "index == floor(door * (ns - 0.01))", length: 1.15, height: "sh - 0.05", offset: [0, 0, 0.07], tint: C("d") }), part("shopFrame", { when: "index != floor(door * (ns - 0.01))", length: "length - 0.2", height: "sh", offset: [0, 0, 0.1], tint: C("d") }),
    { type: "choice", id: "goods", options: [0, 1, 2].map((v) => ({ node: part("goods" + v, { when: "index != floor(door * (ns - 0.01))", length: "length - 0.3", height: "sh - 0.5", width: 0.1, offset: [0, 0.46, 0.07] }) })) }) },
] };
/** Is bay i in front of a cross gable? */
const inCross = (i) => `(cl && ${i} >= xl && ${i} < xl + k || cr0 && ${i} >= n - k - xr && ${i} < n - xr || cm && ${i} >= im && ${i} < im + k)`;
const facade = { type: "group", vars: { s: "segment", look: "look == 7 && segment != 0 ? lu : look", ft: "0", side: "s == 1 ? sR : s == 3 ? sL : 0", kd: "side < 2 || side == 4 || side == 2 && look == 1", few: "side > 0", shopHere: "s == 0 && f == 0 && ground == 'shop'", Lf: "length", nb: "s == 0 ? n : side == 2 ? max(1, round(length / 3)) : few ? (length > 9.5 ? 2 : 1) : max(1, round(length / (clamp(bay, 3, 3.8) * (s == 2 ? 1.25 : 1.12))))", p: "length / nb" }, children: [
  storeyWall,
  { ...shop, when: "shopHere" },
  { type: "along", when: "kd && !shopHere", spacing: "p", height: "h", post: stud({ when: "look == 1", height: "h - 0.3", length: 0.18, offset: [0, 0.15, -0.01] }), between: { type: "group",
    vars: { ix: "index", front: "s == 0", inC: `front && ${inCross("ix")}`, near: "front ? (towerS < 0 ? (ix + 0.5) * p : Lf - (ix + 0.5) * p) : s == 1 && towerS > 0 ? (ix + 0.5) * p : s == 3 && towerS < 0 ? Lf - (ix + 0.5) * p : 99", dd: "front && f == 0 && ix == dr", bal: "front && f == 1 && oriel == 'balcony' && ix == dr",
      h1: "mod(abs(sin((ix * 37 + f * 101 + s * 59 + 7) * (61 + rH * 90))) * 977, 1)", stair: "s == 2 && nb > 1 && floors > 1 && ix == floor(rB * (nb - 0.01)) && lu != 1 && lt != 1", small: "few && h1 > 0.78", wide: "inC && !paired && k == 1 && p > 2.7",
      out: "side == 2 || !front && (stair ? f == floors - 1 : few && f == floors - 1 && ix == floor(rB * (nb - 0.01)) ? 0 : h1 < (few ? (f == 0 ? (floors == 1 ? 0.25 : 0.48) : 0.27) : ix == floor(nb / 2) ? 0 : f == 0 && floors > 1 ? 0.3 : 0.12))",
      gone: "tower != 'none' && near < tw * (towerUp ? 0.71 : 0.62) + 0.15 + (front && paired ? windowWidth / 2 : 0.25) && (f > 0 || !towerUp) || front && hasOr && (oriel == 'ends' ? ix == 1 || ix == n - 2 : ix == ib) && (f > 0 || orielG) || out", bare: "sur == 6 && front && !inC && f < 2", w: "small ? 0.6 : bare ? min(2.5, p - 1) : wide ? min(windowWidth * 1.95, p - 0.9 - 0.75 * (cfL + cfR)) : min(front ? windowWidth : min(windowWidth, 1.15) * 0.92, p - 0.34)", y: "bal ? 0.12 : stair ? h - 0.55 : small ? yS + wh - 0.85 : yS", hw: "stair ? 1.25 : yS + wh - y" },
    offset: ["front && inC && k == 1 ? 0.375 * ((ix == 0 ? cfL : 0) - (ix == n - 1 ? cfR : 0)) : look == 1 || front ? 0 : ((few ? rB : rH) - 0.5) * max(0, p - 2.4)", 0, "inC && !(f == 0 && ground == 'shop') ? pj : 0"], children: [
      { ...window("w", "hw", "s == 2 ? 9 : s > 0 ? 0 : sur == 4 && f != 1 ? 3 : sur == 6 ? (bare ? 2 : 0) : sur", "front && (paired || wide || bare)", "win"), when: "!gone && !dd", offset: [0, "y", 0] },
      part("door0", { when: "stair && f == 0", length: 1, height: 2.15, offset: [0, 0.16, 0.1], tint: C("d") }), part("beam", { when: "stair && f == 0", length: 1.3, height: 0.16, width: 0.5, offset: [0, 0, 0.25], tint: [0.5, 0.49, 0.47] }),
      // a field without a window: one post and two braces
      { type: "group", when: "look == 1 && gone && !dd && out", children: [stud({ height: "h - 0.3", length: 0.15, offset: [0, 0.15, -0.012] }), { type: "repeat", count: 2, step: ["p / 2 - 0.1", 0, 0], node: stud({ height: "h * 0.9 - 0.3", length: 0.13, rotate: [0, 0, "index == 0 ? 18 : -18"], offset: ["index == 0 ? 0.4 : -0.4", 0.16, -0.016] }) }] },
      { type: "repeat", when: "look == 1 && !gone && !dd", count: 2, step: ["w + 0.3", 0, 0], node: stud({ height: "h - 0.3", length: 0.15, offset: [0, 0.15, -0.012] }) },
      { type: "repeat", when: "look == 1 && !gone && !dd && p > w + 0.9", count: 2, step: ["(p + w) / 2 + 0.06", 0, 0], node: stud({ height: "yS * 1.09 - 0.16", length: 0.13, rotate: [0, 0, "index == 0 ? 24 : -24"], offset: ["index == 0 ? 0.18 : -0.18", 0.12, -0.016] }) },
      { type: "group", when: "dd", vars: { dh: "min(2.5, h - 0.75)" }, children: [
        ...[0, 1].map((v) => part("door" + v, { when: `mod(floors, 2) == ${v}`, length: "min(1.3, p - 0.3)", height: "dh", offset: [0, 0.3, 0.1], tint: C("d") })), part("case1", { length: "min(1.3, p - 0.3) * 1.36", height: "dh * 1.347", offset: [0, "0.3 - dh * 0.08", 0.085], tint: C("q") }),
        part("beam", { length: 1.9, height: 0.15, width: 0.75, offset: [0, 0, 0.36], tint: [0.5, 0.49, 0.47] }), part("beam", { length: 1.6, height: 0.16, width: 0.42, offset: [0, 0.14, 0.2], tint: [0.55, 0.54, 0.52] }),
      ] },
      part("balcony", { when: "bal", length: "min(2.6, p + 0.2)", offset: [0, -0.42, 0.5], tint: C("q") }),
    ] } },
] };

/** Windows and timbers of a gable: box as long as the gable; upright up to `gu`, then `gr` up to the point, cut off at `gt`. */
const gableFace = (id) => [
  { type: "group", when: "gl == 1", children: [
    part("beam", { length: "gw - 0.1", tile: true, height: 0.2, width: 0.1, offset: [0, 0, -0.01], tint: C("d") }),
    { type: "repeat", when: "gs == 2", count: 3, step: ["gw / 4", 0, 0], node: stud({ height: "index == 1 ? gt - 0.35 : min(gt, gu + gr / 2) - 0.3", length: 0.16, offset: [0, 0.1, -0.012] }) },
    { type: "repeat", when: "gs != 2 && gw > 5", vars: { gi: "gside ? 1.3 : gw > 10.5 ? 2.2 : 1.45" }, count: "max(2, 2 * floor((gw / 2 - 0.5) / 1.35))", step: [1.35, 0, 0], node: { type: "group", vars: { xa: "abs(index - (count - 1) / 2) * 1.35", hp: "min(gt, gu + gr * (1 - xa / (gw / 2))) - 0.32" }, when: "xa > gi && hp > 0.35", children: [stud({ height: "hp", length: 0.15, offset: [0, 0.1, -0.012] })] } },
  ] },
  { type: "repeat", id, count: "max(1, floor((gt - 0.6) / 2.5))", center: false, step: [0, 2.5, 0], node: { type: "group",
    vars: { gy: "gu > 0.3 ? 0.55 : 0.7", gq: "index > 1 ? !gside : index == 1 ? (gside ? rG > 0.45 : gw > 11 ? 2 : 1) : gside ? (gs == 2 ? 0 : gs == 0 && gw > 9 ? 2 : 1 + (rG > 0.7)) : gw > (sur == 6 ? 10 : 10.5) ? 3 : 2", gh: "min(min(windowHeight, 1.4), max(0.6, gt - 1.1)) * (index > 0 ? 0.75 : 1)", yw: "index * 2.5 + gy + gh", half: "(yw <= gu ? gw / 2 : gw / 2 * (1 - (yw - gu) / gr)) - 0.2", ow1: "min(0.95, windowWidth) * (index > 0 ? 0.82 : 1)", np: "max(0, min(floor(2 * half / (ow1 + 0.35)), gq))" }, children: [
      { type: "repeat", count: "np", step: ["ow1 + 0.42", 0, 0], node: { ...window("ow1", "gh", "gside || gl == 1 ? 9 : sur == 0 || sur == 6 || gl == 2 ? 0 : 1", "0", id + "w"), offset: [0, "gy", 0] } },
      { type: "repeat", when: "gl == 1 && np > 0", count: "np + 1", step: ["ow1 + 0.42", 0, 0], node: stud({ height: "gy + gh + 0.1", length: 0.16, offset: [0, 0.1, -0.012] }) },
      part("beam", { when: "gl == 1 && np > 0", length: "max(0.5, yw + 0.17 <= gu ? gw : gw * (1 - (yw + 0.17 - gu) / gr))", height: 0.15, width: 0.1, offset: [0, "gy + gh + 0.02", -0.01], tint: C("d") }), part("beam", { when: "gl == 1 && np > 0", length: "max(0.5, yw - gh <= gu ? gw : gw * (1 - (yw - gh - gu) / gr))", height: 0.14, width: 0.1, offset: [0, "gy - 0.16", -0.012], tint: C("d") }),
    ] } },
];
const COVER = [["slate", "slateSide", [3, 3]], ["tiles", "tilesSide", [2.7, 2.4]]], TILE = ["tk", "tk * 0.93", "tk * 0.97"], covered = (c) => (c === "slate" ? "covering == 'slate'" : "covering != 'slate'"), hue = (c) => (c === "slate" ? ONE : TILE);
const cover = (profile, more = {}) => group(...COVER.map(([c, m, uv]) => strip(m, hue(c), uv, profile, { ...more, when: `${covered(c)}${more.when ? ` && (${more.when})` : ""}` })));
const FLAT = [["slate", "slate", [3, 3]], ["tiles", "tiles", [2.4, 2.7]]];
const byIndex = (list, k) => list.slice(0, -1).reduceRight((rest, q, i) => `j == ${i} ? ${q[k]} : ${rest}`, String(list.at(-1)[k]));
/** Hipped roof out of flat planes over the box around it. `pts`: [out of the wall, height] from below to above. One strip round the corners would
 *  share its normals there, and the light would run over the flat planes as if they were a cushion. The angle is an arc tangent, halved twice. */
const planes = (pts, count, more = {}) => ({ type: "repeat", count: `4 * (${count})`, center: false, step: [0, 0, 0], ...more, vars: { HL: "length", HW: "width" }, node: { type: "group",
  vars: { sd: "mod(index, 4)", j: "floor(index / 4)", al: "mod(sd, 2) == 0 ? HW : HL", x0: byIndex(pts.slice(0, -1), 0), y0: byIndex(pts.slice(0, -1), 1), x1: byIndex(pts.slice(1), 0), y1: byIndex(pts.slice(1), 1), ou: "(mod(sd, 2) == 0 ? HL / 2 : HW / 2) + x0", sl: "sqrt((x0 - x1) * (x0 - x1) + (y1 - y0) * (y1 - y0))", q1: "(x0 - x1) / (sl + y1 - y0)", q2: "q1 / (1 + sqrt(1 + q1 * q1))", b0: "al / 2 + x0", b1: "max(0.005, al / 2 + x1)" },
  offset: ["sd == 0 ? ou : sd == 2 ? -ou : 0", "y0", "sd == 1 ? -ou : sd == 3 ? ou : 0"], rotate: [0, "sd * 90", "229.183 * (q2 - q2 * q2 * q2 / 3 + q2 * q2 * q2 * q2 * q2 / 5)"],
  children: [cell("0", "0.03", "1", group(...FLAT.map(([c, m, uv]) => strip(m, hue(c), uv, [["-b0", 0], ["-b1", "sl"], ["b1", "sl"], ["b0", 0]], { on: "base", caps: true, when: covered(c) }))))] } });
const both = (half, top) => [...half.map(([x, y]) => [`-(${x})`, y]), ...(top ?? []), ...[...half].reverse()];
/** Flared slope of a roof with the half width `a`, eaves `e`, tangent `t`, overhang `o`. */
const slope = (a, e, t, o, endX, endY) => [[`${a} - 0.06`, `${e} - 0.17`], [`${a} + ${o}`, `${e} - 0.17`], [`${a} + ${o}`, `${e} - 0.05`], [`${a} - 0.05`, `${e} + 0.1 * ${t} + 0.07`], [`${a} - 0.7`, `${e} + 0.7 * ${t} + 0.05`], [endX, endY]];
const atan = (t) => `(${t} < 1 ? 57.3 * ${t} / (1 + 0.281 * ${t} * ${t}) : 90 - 57.3 / ${t} / (1 + 0.281 / ${t} / ${t}))`;
const verges = (pitch, base, share, when) => ({ type: "roof", when, style: "gable", ridgeAxis: "x", pitch, base, slope: { type: "repeat", count: 2, step: ["length - 0.05", 0, 0], node: part("post", { height: `height * (${share})`, tile: true, length: 0.06, width: 0.26, offset: [0, 0, -0.08], tint: VERGE }) }, ridge: part("beam", { when: `(${share}) > 0.99`, length: "length", tile: true, height: 0.1, width: 0.24, offset: [0, 0, 0], tint: [0.12, 0.13, 0.15] }) });
const VERGE = C("v"), LEAD = [0.3, 0.32, 0.33];

// One cross gable: a shallow projection from the ground up, a gable and its roof running back into the main one.
const crossGable = { type: "repeat", id: "cross", count: 3, step: [0, 0, 0], node: { type: "group", when: "index == 0 && cl || index == 1 && cm || index == 2 && cr0", vars: { i0: "index == 0 ? xl : index == 1 ? im : n - k - xr", eL: "i0 == 0 && !nbL ? 0.75 : 0", eR: "i0 + k == n && !nbR ? 0.75 : 0", cx: "(i0 + k / 2) * pp - length / 2 + (eL - eR) / 2", cw: "k * pp - 0.03 - eL - eR", crs: "max(0.4, min(cw / 2 * 1.3, height - 0.2 - cev))", ct: "crs / (cw / 2)", cp: atan("ct"), cd: "min(Db * 0.5 + pj, (cev + crs - ev) / tp + pj + 0.5)" }, children: [
  cell("cx", "cw", "pj + 0.3", storeys({ type: "along", on: "outline", spacing: 1000, height: "h", between: { type: "group", vars: { ft: "1", look: "look == 7 ? lu : look" }, children: [storeyWall], when: "segment != 2 && (f > 0 || ground != 'shop')" } }), { offset: [0, 0, "width / 2 - (pj + 0.3) / 2"] }),
  cell("cx", "cw", "pj + 0.3", strip("plasterSide", C("w"), PL, [[0, 0.02], ["-(pj + 0.3) / 2", 0.02]], { on: "outline", when: "ground == 'shop'" }), { offset: [0, "g", "width / 2 - (pj + 0.3) / 2"] }),
  cell("cx", "cw", "cd", group(
    { type: "along", on: "outline", spacing: 1000, between: skin("glx", [[0, "cev"], [0, "ev - 0.01"]]) },
    cell("0", "cw", "0.06", caps("glx", [["-cw / 2", "cev - 0.02"], [0, "cev + crs"], ["cw / 2", "cev - 0.02"]], { on: "left", offset: ["cw / 2", 0, 0] }), { offset: [0, 0, "width / 2 - 0.03"] }),
    strip("plasterSide", C("v"), PL, [[0, 0.1], [0.08, 0.07], [0.08, -0.08], [0, -0.1]], { on: "front", offset: [0, "ev", 0] }),
    quarter("cw", "cd + 0.3", "cw", { type: "group", offset: [0.15, 0, 0], children: [cover(both(slope("(cw / 2)", "cev", "ct", "0.28", "0.01", "cev + crs + 0.06")), { on: "base" }), verges("cp", "cev", "1", "1"),
      { type: "repeat", count: 2, step: [0, 0, "cw + 0.64"], node: part("beam", { length: "length", tile: true, height: 0.1, width: 0.12, offset: [0, "cev - 0.16", 0], tint: LEAD }) }] }),
    { type: "group", offset: [0, "ev", "width / 2 + 0.005"], vars: { gside: "0", gs: "0", gl: "glx", gw: "cw", gu: "cev - ev", gr: "crs", gt: "cev - ev + crs" }, children: gableFace("gc") },
  ), { offset: [0, 0, "width / 2 - cd / 2"] }),
] } };

// Oriel on one bay: front and two sides, straight or slanted.
const orielNode = { type: "repeat", when: "hasOr", count: "oriel == 'ends' ? 2 : 1", center: false, step: [0, 0, 0], node: { type: "group", vars: { io: "oriel == 'ends' ? (index == 0 ? 1 : n - 2) : ib", xo: "(io + 0.5) * pp - length / 2", zo: `width / 2 - pj + (${inCross("io")} ? pj : 0)`, od: 0.85, ow: "max(1.9, min(2.7, pp * 1.05 + 0.25))", poly: "orielForm == 'polygon' || orielForm == 'polygonGround'", y0: "orielG ? 0 : g", oh1: "floors > 2 && !orielG ? g + fh * 2 - 0.12 : ev - 0.35" }, offset: ["xo", 0, "zo"], children: [
  { type: "repeat", count: 3, center: false, step: [0, 0, 0], node: { type: "group", vars: { side: "index == 0 ? 0 : index == 1 ? 1 : -1", pw: "side == 0 ? (poly ? ow - 2 * od + 0.3 : ow) : poly ? od * 1.42 : od" }, offset: ["side * (poly ? ow / 2 - od / 2 + 0.15 : ow / 2)", 0, "side == 0 ? od : od / 2"], rotate: [0, "side * (poly ? 45 : 90)", 0], children: [
    cell("0", "pw", 0.1, { type: "repeat", count: "floors", center: false, step: [0, 0, 0], node: { type: "group", vars: { ...STOREY, yb: "f == 0 ? 0 : g + (f - 1) * fh", yt: "min(h, oh1 - yb)", look: "f == 0 ? lg : f == floors - 1 && lt != 7 ? lt : lu" }, when: "(f > 0 || orielG) && oh1 - yb > 1", offset: [0, "yb", 0], children: [
      skin("look", [[0, "yt"], [0, 0]]), strip("rubbleSide", rub, [2.6, 2.6], [[0, "foot"], [0.06, "foot - 0.04"], [0.06, 0]], { when: "f == 0" }), strip("plasterSide", C("q"), PL, [[0, 0.1], [0.06, 0.07], [0.06, -0.06], [0, -0.1]], { when: "f > 0" }),
      { type: "group", when: "look == 1", children: [wood("yS - 0.03", "yS - 0.15"), wood("yt", "yt - 0.16"), { type: "repeat", count: 2, step: ["pw - 0.1", 0, 0], node: stud({ height: "yt", length: 0.12, offset: [0, 0, -0.01] }) }] },
      { ...window("pw - (side == 0 ? 0.3 : 0.34)", "min(wh, yt - yS - 0.25)", "0", "side == 0 && pw > 1.5", "ow"), when: "!(sur == 6 && side == 0 && f > 1)", offset: [0, "yS", 0] },
      part("round", { when: "sur == 6 && side == 0 && f > 1", length: "pw - 0.5", height: "yt - yS - 0.3", tint: C("c"), offset: [0, "yS", 0.02] }),
    ] } }),
  ] } },
  cell("0", "ow", "2 * od", group(
    cover([[0.2, -0.06], [0.2, 0.03]], { on: "outline", when: "!poly", offset: [0, "oh1", 0] }), planes([[0.2, 0.03], ["-od", 0.75]], 1, { when: "!poly", offset: [0, "oh1", 0] }),
    strip("plasterSide", C("q"), PL, [[0, 0], [-0.25, -0.35], ["-od * 0.9", -0.75]], { on: "outline", when: "!orielG && !poly", offset: [0, "y0", 0] }))),
  part("spire1", { when: "poly", length: "ow * 1.14", width: "od * 2.5", height: 1.15, offset: [0, "oh1 - 0.02", 0] }),
  part("spire3", { when: "poly && !orielG", length: "ow * 1.1", width: "od * 2.02", height: "ground == 'shop' ? 0.24 : 0.5", rotate: [180, 0, 0], offset: [0, "y0 + 0.02", 0], tint: [2.5, 2.4, 2.3] }),
] } };

// Tower or corner oriel: a ring of upright faces at a front corner.
const towerNode = { type: "group", when: "tower != 'none'", vars: { to: "towerForm == 'square' ? 0.78 : towerUp ? 0.42 : 0.5", N: "towerForm == 'round' ? 12 : towerForm == 'square' ? 4 : 8", r: "tw / 2", bell: "towerRoof == 'bell'", tt: "towerRoof == 'flat' ? ev - 0.3 : ev + (towerUp ? 0.5 : bell ? 0.7 : min(2.7, fh))", pw: "2 * r * tan(180 / N) + 0.012" }, offset: ["towerS * (length / 2 - r * to)", 0, "width / 2 - r * to"], children: [
  { type: "repeat", count: "N", center: false, step: [0, 0, 0], node: { type: "group", vars: { th: "index * 360 / N", sees: "max(sin(th) * towerS, 0 - 0.1) + cos(th) > 0.75 && sin(th) * towerS > -0.3 && cos(th) > -0.1 && (N != 12 || mod(index, 2) == 1 || floors < 2)" }, rotate: [0, "th", 0], children: [{ type: "group", offset: [0, 0, "r"], children: [
    cell("0", "pw", 0.1, { type: "repeat", count: "floors + 1", center: false, step: [0, 0, 0], node: { type: "group", vars: { f: "index", yb: "f == 0 ? 0 : f == floors ? ev : g + (f - 1) * fh", h: "f == 0 ? g : f == floors ? tt - ev : fh", look: "f == 0 ? lg : f >= floors - 1 ? lt : lu", yS: "f == 0 ? foot + 0.75 : 0.75", wh: "min(windowHeight, h - yS - 0.35)" }, when: "(f > 0 || !towerUp) && h > 0.05", offset: [0, "yb", 0], children: [
      skin("look", [[0, "h"], [0, 0]]), strip("rubbleSide", rub, [2.6, 2.6], [[0, "foot"], [0.06, "foot - 0.04"], [0.06, 0]], { when: "f == 0 && look != 4" }), strip("plasterSide", C("q"), PL, [[0, 0.1], [0.07, 0.07], [0.07, -0.06], [0, -0.1]], { when: "f > 0 && look != 1" }), strip("plasterSide", C("q"), PL, [[0, 0], [0.12, -0.03], [0.12, -0.14], [0, -0.3]], { when: "f == floors - (tt < ev)", offset: [0, "h", 0] }),
      { type: "group", when: "look == 1", children: [wood("yS - 0.03", "yS - 0.15"), wood("h", "h - 0.16"), wood(0.16, 0), { type: "repeat", count: 2, step: ["pw - 0.06", 0, 0], node: stud({ height: "h", length: 0.12, offset: [0, 0, -0.01] }) }] },
      { ...window("min(windowWidth, pw - 0.3)", "wh", "N == 4 && sur < 5 ? sur : 0", "0", "tw"), when: "sees && wh > 0.55", offset: [0, "yS", 0] },
    ] } }),
  ] }] } },
  ...[["spire0", "N == 12 && !bell", 1.7], ["spire1", "N == 8 && !bell", 1.55], ["spire2", "N > 4 && bell", 1.75]].map(([p, when, high]) => part(p, { when: `${when} && towerRoof != 'flat'`, length: "tw * 1.17", width: "tw * 1.17", height: `tw * ${high}`, offset: [0, "tt - 0.02", 0] })),
  part("spire3", { when: "towerUp", length: "tw * 1.02", width: "tw * 1.02", height: "min(1.3, tw * 0.5)", rotate: [180, 0, 0], offset: [0, "g + 0.02", 0], tint: [2.5, 2.4, 2.3] }),
  cell("0", "tw", "tw", group(
    cover([["bell ? 0.28 : 0.24", -0.09], [0.24, 0.02]], { on: "outline" }), planes([[0.24, 0.02], ["(bell ? 0.02 : -0.25)", "(bell ? 0.3 : 0.42)"], ["(bell ? -0.12 : -r)", "(bell ? 0.95 : tw * 1.05)"], [-0.42, 1.5], ["-r * 0.55", 1.95], ["-r", 2.25]], "bell ? 5 : 2"),
    strip("plasterSide", C("q"), PL, [[0.24, -0.1], [-0.05, -0.14]], { on: "outline" })), { when: "N == 4", offset: [0, "tt", 0] }),
  part("tip", { when: "N == 4", offset: [0, "tt + (bell ? 2.15 : tw * 1.05 - 0.15)", 0] }),
] };

const roofRound = { type: "group", when: "round", offset: [0, "ev", 0], children: [cell("0", "length", "Db", group(
  cover([["oe", -0.17], ["oe", -0.05]], { on: "outline" }),
  planes([["oe", -0.05], ["(mans ? 0.05 : -0.05)", "(mans ? 0.28 : 0.1 * tp + 0.07)"], ["(mans ? -i1 : -0.7)", "(mans ? r1 : 0.7 * tp + 0.05)"], ["-a", "rise + 0.02"]], "mans ? 2 : 3"), cover([["0.1 - i1", "r1 - 0.02"], ["0.1 - i1", "r1 + 0.08"]], { on: "outline", when: "mans" }), planes([["0.1 - i1", "r1 + 0.08"], ["-a", "rise + 0.02"]], 1, { when: "mans" }),
  strip("plasterSide", C("v"), PL, [["oe", -0.17], [-0.05, -0.2]], { on: "outline" }),
  { type: "along", on: "outline", spacing: 1000, between: part("beam", { length: "length + 2 * oe", tile: true, height: 0.11, width: 0.12, offset: [0, -0.16, "oe + 0.05"], tint: LEAD }) },
  strip("plasterSide", C("q"), PL, [[0, -0.16], ["min(0.3, oe)", -0.2], [0.1, -0.42], [0, -0.55]], { on: "outline" }),
))] };
const roofLong = { type: "group", when: "!round", rotate: [0, "ax ? 0 : 90", 0], children: [quarter("L0", "RL + 2 * og", "S", group(
  cover(both(slope("a", "ev", "tp", "oe", "ac", "ev + yc + 0.05")), { on: "base", when: "!mans" }),
  cover(both([["a - 0.06", "ev - 0.17"], ["a + oe", "ev - 0.17"], ["a + oe", "ev - 0.05"], ["a - 0.05", "ev + 0.28"], ["a - i1", "ev + r1"], ["a - i1 - 0.02", "ev + r1 + 0.05"], ["0.01", "ev + rise + 0.05"]]), { on: "base", when: "mans" }),
  cell("0", "length", "2 * ac", group(cover([[0.12, -0.08], [0.12, 0.03]], { on: "outline" }), planes([[0.12, 0.03], ["-ac", "rise - yc + 0.05"]], 1)), { when: "clip > 0", offset: [0, "ev + yc + 0.03", 0] }),
  verges("pitch", "ev", "1 - clip", "!mans && og > 0.1"),
  { type: "repeat", count: 2, step: [0, 0, "S + 2 * oe + 0.1"], node: part("beam", { length: "length", tile: true, height: 0.11, width: 0.12, offset: [0, "ev - 0.16", 0], tint: LEAD }) },
  cell("0", "RL", "S", group(
    // Only thin slabs at both ends: as one long body its slopes lay 5 cm below the roof and shone through it from far away.
    { type: "repeat", count: 2, step: ["RL - 0.2", 0, 0], node: cell("0", "0.2", "S", caps("gl", both([["a", "ev - 0.02"], ["mans ? a - i1 : (a + ac) / 2", "mans ? ev + r1 - 0.02 : ev + yc / 2 - 0.02"], ["ac", "ev + yc - 0.03"]]), { on: "base" })) },
    { type: "along", on: "outline", spacing: 1000, when: "sur > 0", between: strip("plasterSide", C("q"), PL, [[0, "ev - 0.1"], ["min(0.28, oe)", "ev - 0.18"], [0.1, "ev - 0.4"], [0, "ev - 0.52"]], { when: "segment % 2 == 0 || clip == 0 && ax && sur > 2" }) },
  )),
))] };
const mainGables = { type: "repeat", id: "gables", when: "!round", count: 2, step: [0, 0, 0], node: { type: "group", when: "ax || (index == 0 ? sR : sL) != 3", vars: { gside: "!ax || index == 1", gs: "ax ? 1 : index == 0 ? sR : sL", gw: "mans ? S - 2 * i1 + 1.2 : S", gu: "mans ? r1 * 0.7 : 0", gr: "mans ? rise - r1 * 0.7 : rise", gt: "mans ? rise : yc" }, rotate: [0, "(ax ? 0 : 90) + index * 180", 0], children: [{ type: "group", offset: [0, "ev", "RL / 2 + 0.005"], children: gableFace("gm") }] } };
/** Dormers on both long slopes. The box: front slope to +Z. */
const dormers = { type: "repeat", id: "dormers", when: "dormers > 0", count: 2, step: [0, 0, 0], node: { type: "group", vars: { bk: "index", W1: "ax ? Db : length", dist: "ax ? length / 2 : Db / 2", up: "mans ? 0.35 : min(0.9, rise * 0.18)", dt: "mans ? r1 / i1 : tp", dv: "dormerForm == 'gable' ? 0 : dormerForm == 'pointed' ? 1 : 2", dw: "dv == 2 ? 2.2 : 1.5", st1: "(round && !mans ? W1 - 2 * a * 0.55 : W1 - 0.6) / dormers" }, rotate: [0, "index * 180 + (ax ? 90 : 0)", 0], children: [
  { type: "repeat", count: "dormers", step: ["st1", 0, 0], offset: [0, "ev + up", "dist - up / dt - 0.06"], node: { type: "group", vars: { xd: "(index - (dormers - 1) / 2) * st1", c1: "pp * k / 2 + dw / 2 + (cross == 'three' ? 0.05 : 0.35)", hid: `bk == 0 && !ax && (cm && abs(xd - ((im + k / 2) * pp - length / 2)) < c1 || cl && abs(xd - ((xl + k / 2) * pp - length / 2)) < c1 || cr0 && abs(xd - (length / 2 - (xr + k / 2) * pp)) < c1)`, hid2: "tower != 'none' && !ax && bk == 0 && abs(xd - towerS * (length / 2 - tw * 0.4)) < tw * 0.6 + dw / 2", dd1: "mans ? 1.7 : clamp(2.1 / tp, 1.2, 3.4)" }, when: "!hid && !hid2", children: [
    ...[0, 1, 2].map((v) => part("dormer" + v, { when: `dv == ${v}`, width: "dd1", height: [1.75, 2.5, 1.25][v], offset: [0, -0.1, "0.12 - dd1 / 2"] })),
    // The gable wall lies deeper the longer the dormer is: the window goes with it.
    { type: "group", offset: [0, 0.14, "0.15 - 0.12 * dd1 / (dv == 0 ? 1.7 : dv == 1 ? 1.5 : 1.8)"], children: [{ ...pane(0.9, 0.95, 0, "dp"), when: "dv < 2" }, { type: "repeat", when: "dv == 2", count: 2, step: [0.88, 0, 0], node: pane(0.8, 0.78, 0, "dq") }, part("beam", { length: "dw - 0.4", height: 0.07, width: 0.12, offset: [0, -0.07, 0.03], tint: C("c") })] },
  ] } },
] } };
const chimney = { type: "repeat", id: "chimneys", count: "length * Db > 130 && !round ? 2 : 1", step: ["ax ? 0 : length * 0.42", 0, "ax ? Db * 0.45 : 0"], node: { type: "group", vars: { chh: "round ? min(3, rise * 0.7) : min(1.6, rise * 0.4)" }, offset: ["ax ? 0.7 : round ? length * 0.08 : length * 0.13", "height - chh", "ax ? -Db * 0.1 : -0.7"], children: [cell("0", "0.7", 0.5, group(strip("brickSide", [0.85, 0.82, 0.8], [1.5, 2], [[0, "height"], [0, 0]], { on: "outline" }), part("slab", { length: 0.84, height: 0.1, width: 0.64, offset: [0, "height", 0], tint: [0.35, 0.34, 0.33] })), { height: "chh + 0.9" })] } };

export const haus = {
  id: "historic-villa", version: "0.4.0", name: { en: "House around 1900", de: "Gründerzeithaus" }, shape: "spot", tags: ["house", "town"], defaultSize: [11, 14, 10],
  description: { en: "Villa or town house of about 1850 to 1930 in brick, plaster, stone or slate. The front looks to the blue side, the height is the ridge.", de: "Villa oder Stadthaus von etwa 1850 bis 1930 aus Backstein, Putz, Stein oder Schiefer. Die Höhe der Fläche ist die Firsthöhe." },
  params: {
    floors: num(1, 5, 1, 2, "Geschosse", "Storeys"), eaves: num(2.4, 18, 0.05, 8, "Traufhöhe", "Eaves height", "m"), groundHeight: num(2.6, 7, 0.05, 4.1, "Höhe Erdgeschoss mit Sockel", "Ground floor with base", "m"), foot: num(0, 1.8, 0.05, 0.8, "Sockel", "Base", "m"),
    ...Object.fromEntries([["ground", "brick", "Erdgeschoss", "Ground floor"], ["style", "brick", "Obergeschosse", "Upper storeys"], ["top", "same", "Oberstes Geschoss", "Top storey"], ["gable", "same", "Giebel", "Gables"]].map(([key, def, de, en], i) => [key, pick(def, de, en, [...(i > 1 ? [["same", "wie darunter", "as below"]] : []), ["brick", "Backstein", "Brick"], ["yellowbrick", "Gelber Backstein", "Yellow brick"], ["plaster", "Putz", "Plaster"], ["rubble", "Bruchstein", "Rubble"], ["ashlar", "Quader", "Ashlar"], ["slate", "Schiefer", "Slate"], ["timber", "Fachwerk", "Timber"], ["tilehung", "Ziegelbehang", "Tile hung"], ...(i === 0 ? [["shop", "Laden", "Shop"]] : i === 3 ? [["mixed", "Fachwerk, Zwerchgiebel Schiefer", "Timber, cross gable slate"]] : [])])])),
    wall: pick("cream", "Farbe des Putzes", "Plaster colour", [["white", "Weiß", "White"], ["cream", "Creme", "Cream"], ["yellow", "Gelb", "Yellow"], ["ochre", "Ocker", "Ochre"], ["rose", "Altrosa", "Rose"], ["green", "Graugrün", "Grey green"], ["blue", "Graublau", "Grey blue"], ["grey", "Grau", "Grey"], ["sand", "Sand", "Sand"], ["light", "Hellgelb", "Pale yellow"], ["apricot", "Apricot", "Apricot"], ["brickred", "Ziegelrot", "Brick red"]]),
    stone: pick("yellow", "Farbe der Steinteile", "Colour of the stone", [["red", "Roter Sandstein", "Red sandstone"], ["yellow", "Gelber Sandstein", "Yellow sandstone"], ["grey", "Grau", "Grey"], ["basalt", "Basalt", "Basalt"], ["brown", "Braun", "Brown"], ["white", "Weiß", "White"], ["pale", "Hell, wie heller Putz", "Pale, like light plaster"]]),
    trim: pick("white", "Farbe der Fenster", "Window colour", [["white", "Weiß", "White"], ["ochre", "Ocker", "Ochre"], ["brown", "Braun", "Brown"], ["grey", "Grau", "Grey"], ["green", "Grün", "Green"], ["red", "Rot", "Red"]]),
    wood: pick("brown", "Farbe von Holz und Tür", "Colour of timber and door", [["oxblood", "Ochsenblut", "Oxblood"], ["red", "Rot", "Red"], ["brown", "Braun", "Brown"], ["black", "Schwarzbraun", "Black brown"], ["grey", "Grau", "Grey"], ["ochre", "Ocker", "Ochre"], ["green", "Grün", "Green"], ["white", "Weiß", "White"]]),
    surround: pick("arch", "Fenstergewände", "Window surrounds", [["none", "keine", "none"], ["frame", "schlicht", "plain"], ["arch", "Stichbogen", "Flat arch"], ["hood", "gerade Verdachung", "Straight hood"], ["pediment", "Giebel", "Pediment"], ["shutters", "Klappläden", "Shutters"], ["mixed", "gemischt, breite Fenster zwischen den Giebeln", "mixed, wide windows between the gables"]]), quoins: yes(false, "Eckquader", "Corner stones"),
    bay: num(1.4, 6, 0.05, 3.3, "Abstand der Fenster", "Window spacing", "m"), windowWidth: num(0.6, 2.6, 0.05, 1.05, "Fensterbreite", "Window width", "m"), windowHeight: num(0.8, 2.6, 0.05, 1.75, "Fensterhöhe", "Window height", "m"), paired: yes(false, "Doppelfenster", "Paired windows"), door: num(-0.1, 1, 0.01, 0.5, "Lage der Tür, unter 0 keine", "Place of the door, below 0 none"),
    roof: pick("side", "Dach", "Roof", [["side", "Traufe zur Straße", "Eaves to the street"], ["sideClip", "Traufe, Krüppelwalm", "Eaves, half hip"], ["front", "Giebel zur Straße", "Gable to the street"], ["frontClip", "Giebel, Krüppelwalm", "Gable, half hip"], ["hip", "Walmdach", "Hipped"], ["mansard", "Mansarddach", "Mansard"]]), covering: pick("slate", "Deckung", "Covering", [["slate", "Schiefer", "Slate"], ["tiles", "Ziegel", "Tiles"], ["darktiles", "Dunkle Ziegel", "Dark tiles"]]),
    ...Object.fromEntries([["left", "Linke Seite", "Left side"], ["right", "Rechte Seite", "Right side"]].map(([key, de, en]) => [key, pick("few", de, en, [["open", "frei, mit Fenstern", "free, with windows"], ["few", "frei, wenige Fenster", "free, few windows"], ["blank", "frei, ohne Fenster", "free, no windows"], ["attached", "angebaut", "attached"], ["attachedOpen", "angebaut, wenige Fenster", "attached, few windows"]])])),
    cross: pick("none", "Zwerchgiebel", "Cross gable", [["none", "keiner", "none"], ["left", "links", "left"], ["middle", "Mitte", "middle"], ["right", "rechts", "right"], ["both", "beidseits", "both sides"], ["three", "drei", "three"]]), crossWidth: num(1.5, 12, 0.1, 4, "Breite des Zwerchgiebels", "Width of the cross gable", "m"),
    oriel: pick("none", "Erker oder Balkon", "Bay window or balcony", [["none", "keiner", "none"], ["balcony", "Balkon über der Tür", "Balcony above the door"], ["left", "links", "left"], ["middle", "Mitte", "middle"], ["right", "rechts", "right"], ["ends", "zwei, an den Enden", "two, at the ends"]]), orielForm: pick("square", "Form des Erkers", "Bay window form", [["square", "eckig, ab Obergeschoss", "square, from upper storey"], ["polygon", "schräg, ab Obergeschoss", "slanted, from upper storey"], ["squareGround", "eckig, vom Boden", "square, from the ground"], ["polygonGround", "schräg, vom Boden", "slanted, from the ground"]]),
    tower: pick("none", "Eckturm", "Corner tower", [["none", "keiner", "none"], ["left", "links", "left"], ["right", "rechts", "right"], ["leftUp", "Eckerker links", "corner oriel left"], ["rightUp", "Eckerker rechts", "corner oriel right"]]), towerForm: pick("octagon", "Grundriss des Turms", "Tower plan", [["round", "rund", "round"], ["octagon", "achteckig", "octagonal"], ["square", "quadratisch", "square"]]), towerRoof: pick("spire", "Turmdach", "Tower roof", [["spire", "Spitze", "Spire"], ["bell", "Haube", "Bell"], ["flat", "unter dem Dach", "below the roof"]]),
    dormers: num(0, 6, 1, 0, "Gauben je Dachseite", "Dormers per side"), dormerForm: pick("gable", "Form der Gauben", "Dormer form", [["gable", "Giebel", "Gable"], ["pointed", "Spitzhelm", "Pointed"], ["low", "breit und flach", "Wide and low"]]),
  },
  parts: {
    ...Object.fromEntries([0, 1, 2].map((v) => ["w" + v, P("gzWindow", [1, 1.5, 0.1], "x", { variant: v })])), ...Object.fromEntries([[1.36, 1.78, 0.14], [1.36, 2.02, 0.14], [1.44, 2.02, 0.28], [1.56, 2.24, 0.28]].map((s, v) => ["case" + v, P("gzCase", s, "x", { variant: v })])),
    round: P("bfArchB", [3, 3, 0.1], "x", { variant: 0 }, { length: [0.3, 2], height: [0.3, 2], width: [0.5, 2] }),
    beam: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }, { length: [0.1, 7], height: [0.2, 4], width: [0.2, 6] }), slab: P("townBeam", [1, 0.18, 0.14], "x", { variant: 1 }, { length: [0.5, 2], height: [0.3, 4], width: [0.5, 8] }), post: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }, { length: [0.2, 3], height: [0.1, 8], width: [0.3, 4] }),
    door0: P("townDoor", [1.15, 2.5, 0.16], "y", { variant: 0 }), door1: P("townDoor", [1.15, 2.5, 0.16], "y", { variant: 1 }), shopDoor: P("townDoor", [1.15, 2.5, 0.16], "y", { variant: 2 }), shopFrame: P("townShop", [2, 2.5, 0.3], "x", { variant: 0 }), ...Object.fromEntries([0, 1, 2].map((v) => ["goods" + v, P("townGoods", [1.9, 2.1, 0.5], "x", { variant: v })])),
    shutter: P("townShutter", [0.45, 1.35, 0.05], "y"), balcony: P("gzBalcony", [2.2, 1.45, 1]), quoin: P("gzQuoin", [0.56, 2, 0.56], "y"), tip: P("gzTip", [0.225, 1.3, 0.26], "y"),
    ...Object.fromEntries([0, 1, 2, 3].map((v) => ["spire" + v, P("gzSpire", [1, 1.6, 1], "y", { variant: v }, { length: [0.5, 8], height: [0.1, 8], width: [0.5, 8] })])), ...Object.fromEntries([[1.6, 1.9, 1.7], [1.5, 2.7, 1.5], [2.3, 1.35, 1.8]].map((s, v) => ["dormer" + v, P("gzDormerB", s, "y", { variant: v })])),
  },
  root: { type: "group", collider: { size: ["length", "ev", "width"], offset: [0, 0, 0] }, vars: {
    L0: "length", sL: "left == 'open' ? 0 : left == 'few' ? 1 : left == 'blank' ? 2 : left == 'attached' ? 3 : 4", sR: "right == 'open' ? 0 : right == 'few' ? 1 : right == 'blank' ? 2 : right == 'attached' ? 3 : 4", nbL: "sL > 2", nbR: "sR > 2", pj: "cross == 'none' ? 0 : 0.55", Db: "width - pj", n: "max(1, round(length / bay))", pp: "length / n", k: "clamp(round(crossWidth / pp), 1, n)", im: "floor((n - k) / 2)",
    cl: "cross == 'left' || cross == 'both' || cross == 'three'", cm: "cross == 'middle' || cross == 'three'", cr0: "cross == 'right' || cross == 'both' || cross == 'three'",
    // A cross gable keeps one bay away from a free corner: its roof would otherwise stick out of the side wall.
    xs: "!(cross == 'three' && n < 3 * k + 4) && n - k * (cross == 'three' ? 3 : cross == 'both' ? 2 : 1) >= 2", xl: "xs && !nbL && tower != 'left' && tower != 'leftUp' ? 1 : 0", xr: "xs && !nbR && tower != 'right' && tower != 'rightUp' ? 1 : 0",
    ax: "roof == 'front' || roof == 'frontClip'", mans: "roof == 'mansard'", round: "roof == 'hip' || mans && !nbL && !nbR", S: "ax ? length : round ? min(length, Db) : Db", a: "S / 2", RL: "ax ? Db : length", ev: "clamp(eaves, 2.3, height - 0.3)", rise: "height - ev", tp: "rise / a", clip: "roof == 'sideClip' || roof == 'frontClip' ? 0.3 : 0", yc: "rise * (1 - clip)", ac: "max(0.01, a * clip)",
    i1: "min(1.3, a * 0.3)", r1: "rise * 0.56", oe: "(ax || round) && (nbL || nbR) ? 0.05 : 0.36",
  }, children: [{ type: "group", vars: {
    tk: "covering == 'darktiles' ? 0.5 : 1", pitch: atan("tp"), wiL: "sL == 4", wiR: "sR == 4", og: "!ax && (nbL || nbR) ? 0.02 : 0.34", rH: "rand(1)", rB: "rand(2)", rG: "rand(3)", hasOr: "oriel != 'none' && oriel != 'balcony'", g: "floors == 1 ? ev : min(groundHeight, ev * 0.62)", fh: "floors == 1 ? ev : (ev - g) / (floors - 1)", lg: code("ground"), lu: code("style"), lt: `floors == 1 && top == 'same' ? lg : top == 'same' ? lu : ${code("top")}`, gl: `gable == 'same' ? lt : gable == 'mixed' ? 1 : ${code("gable")}`, glx: "gable == 'mixed' ? 2 : gl", sur: "surround == 'none' ? 0 : surround == 'frame' ? 1 : surround == 'arch' ? 2 : surround == 'hood' ? 3 : surround == 'pediment' ? 4 : surround == 'mixed' ? 6 : 5",
    dr: "floor(door * (n - 0.01))", ib: "oriel == 'left' ? 0 : oriel == 'right' ? n - 1 : floor(n / 2)", orielG: "orielForm == 'squareGround' || orielForm == 'polygonGround'", towerS: "tower == 'left' || tower == 'leftUp' ? -1 : 1", towerUp: "tower == 'leftUp' || tower == 'rightUp'", tw: "towerUp ? 2.5 : clamp(length * 0.3, 2.8, 4.2)",
    // A cross gable at a free corner stays 0.75 m away from it: its roof and gutter would otherwise run over the gable wall of the house.
    cev: "ev + min(1.2, rise * 0.2)", cfL: "(cl && xl == 0 || cm && im == 0) && !nbL ? 1 : 0", cfR: "(cr0 && xr == 0 || cm && im + k == n) && !nbR ? 1 : 0",
  }, children: [{ type: "group", vars: { ...colour("w", "wall", WALL3), ...colour("q", "stone", STONE3), ...colour("c", "trim", TRIM2), ...colour("d", "wood", PAINT3), vr: "gl == 1 ? dr0 : cr * 0.85", vg: "gl == 1 ? dg : cg * 0.85", vb: "gl == 1 ? db : cb * 0.85" }, children: [
    { type: "group", offset: [0, 0, "-pj / 2"], children: [
      { id: "walls", ...storeys({ type: "along", spacing: 1000, height: "h", width: "Db", between: { type: "along", on: "outline", spacing: 1000, height: "h", between: facade } }) },
      // The base runs round the corners; on a side that is built against it stays inside the wall.
      { type: "group", vars: { bl: "nbL && !wiL ? 0.08 : 0", br: "nbR && !wiR ? 0.08 : 0" }, when: "foot > 0.05 && lg != 4", children: [cell("(bl - br) / 2", "length - bl - br", "Db", strip("rubbleSide", rub, [2.6, 2.6], [[0, "foot"], [0.07, "foot - 0.04"], [0.07, 0]], { on: "outline" }))] },
      roofRound, roofLong, mainGables, dormers, chimney,
      { type: "repeat", when: "quoins", count: 2, step: ["length - 0.46", 0, 0], node: { type: "group", vars: { q1: "index" }, offset: [0, "foot", "Db / 2 - 0.23"], rotate: [0, "q1 == 0 ? -90 : 0", 0], children: [part("quoin", { height: "ev - foot - 0.45", tile: true, tint: C("q") })] } },
      { type: "repeat", count: 2, step: ["length - 0.3", 0, 0], node: part("post", { when: "!ax && !(index == 0 ? towerS < 0 && tower != 'none' : towerS > 0 && tower != 'none')", height: "ev - 0.2", tile: true, length: 0.1, width: 0.1, offset: [0, 0, "Db / 2 + 0.1"], tint: LEAD }) },
    ] },
    { ...crossGable, when: "cross != 'none' && !ax" }, orielNode, towerNode,
  ] }] }] },
};
// `dr` is the bay of the door, so the red of the timber colour has a name of its own.
const walk = (n) => { for (const k in n) { const v = n[k]; if (k === "tint" || k === "color") { if (Array.isArray(v)) n[k] = v.map((q) => (q === "dr" ? "dr0" : q)); } else if (v && typeof v === "object") walk(v); } }; { const c = structuredClone(haus.root); walk(c); const V = c.children[0].children[0].vars; V.dr0 = V.dr; delete V.dr; const o = {}; for (const key of ["wr", "wg", "wb", "qr", "qg", "qb", "cr", "cg", "cb", "dr0", "dg", "db", "vr", "vg", "vb"]) o[key] = V[key]; c.children[0].children[0].vars = o; haus.root = c; }

/** Low wall with stone piers and iron or wooden panels in front of a garden, with or without a hedge behind. */
export const zaun = {
  id: "front-garden-fence", version: "0.1.0", name: { en: "Front garden fence", de: "Vorgartenzaun" }, shape: "line", tags: ["fence", "town"],
  description: { en: "Low stone wall with piers, railing and hedge, as in front of villas. A gate leaves its opening.", de: "Niedrige Mauer mit Steinpfeilern, Gitter und Hecke, wie vor Villen." },
  params: { base: num(0, 1.2, 0.05, 0.45, "Höhe der Mauer", "Height of the wall", "m"), spacing: num(1.5, 5, 0.1, 2.6, "Pfeilerabstand", "Distance of the piers", "m"), panel: pick("iron", "Felder", "Panels", [["iron", "Eisengitter", "Iron railing"], ["wood", "Holzlatten", "Wooden pickets"], ["none", "keine", "none"]]), railing: num(0.5, 1.4, 0.05, 0.85, "Höhe der Felder", "Height of the panels", "m"), hedge: num(0, 2.2, 0.05, 0, "Höhe der Hecke", "Height of the hedge", "m"),
    stone: pick("grey", "Farbe der Steine", "Colour of the stone", haus.params.stone.options.map((o) => [o.value, o.label.de, o.label.en])), paint: pick("black", "Farbe der Felder", "Colour of the panels", haus.params.wood.options.map((o) => [o.value, o.label.de, o.label.en])) },
  parts: { pier: P("gzPier", [0.56, 1.5, 0.56], "y", undefined, { length: [0.5, 1.5], height: [0.2, 2], width: [0.5, 1.5] }), iron: P("gzRailing", [2, 0.95, 0.043], "x", { variant: 0 }, { length: [0.2, 2.5], height: [0.4, 2], width: [0.5, 2] }), wood: P("gzRailing", [2, 0.95, 0.043], "x", { variant: 1 }, { length: [0.2, 2.5], height: [0.4, 2], width: [0.5, 2] }) },
  root: { type: "group", vars: { ...colour("q", "stone", STONE3), ...colour("d", "paint", PAINT3), ph: "base + (panel == 'none' ? 0.25 : railing + 0.12)" }, children: [
    strip("rubbleSide", rub, [2.6, 2.6], [[-0.16, 0], [-0.16, "base"], [0, "base + 0.05"], [0.16, "base"], [0.16, 0]], { when: "base > 0.04", caps: true }),
    strip("lawn", [0.42, 0.6, 0.45], [1.3, 1.3], [[-0.95, 0], [-1.0, "hedge * 0.9"], [-0.85, "hedge"], [-0.45, "hedge"], [-0.3, "hedge * 0.9"], [-0.34, 0]], { when: "hedge > 0.1", caps: true, step: 1.2, wobble: { amount: 0.1, scale: 1.5 } }),
    { type: "along", spacing: "spacing", post: part("pier", { length: 0.5, width: 0.5, height: "ph", tint: C("q") }), between: group(...["iron", "wood"].map((w) => part(w, { when: `panel == '${w}'`, length: "length - 0.44", height: "railing", tile: true, offset: [0, "base + 0.05", 0], tint: C("d") }))) },
  ] },
};

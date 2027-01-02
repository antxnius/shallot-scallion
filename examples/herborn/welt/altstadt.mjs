// The old town house: timber frame, slate or plaster on a rectangle, gable, eaves or mansard to the street.
// X along the street, +Z to the street. The height of the spot is the ridge. Real openings in the walls: one looks through the panes into rooms.
// Timber lies 16 cm deep with its face in the plane of the wall, the plaster of the fields a finger's breadth behind it.
import { lin, num, pick, P, group, colour } from "./stadthaus.mjs"; import { windowParts, otherParts, dormer, kits as fensterKits } from "./fenster-stand.mjs"; import { doorParts, DOOR } from "./tueren.mjs"; const SANDSTONE = [0.6, 0.42, 0.33];
const C = (v) => [v + "r", v + "g", v + "b"], part = (p, more) => ({ type: "part", part: p, ...more }), yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def });
const k = C("k"), OLD = { shade: 0.06 }, Z = -0.08, SKIN = { step: 1000, smooth: false };
export const WOOD2 = { oxblood: lin("#7b3834"), red: lin("#93443a"), brown: lin("#5f4633"), black: lin("#3f3630"), grey: lin("#85837d"), ochre: lin("#9a7342") };
export const WALL2 = { white: [0.93, 0.92, 0.88], cream: lin("#eadfbe"), yellow: lin("#e0cd94"), ochre: lin("#c9a46c"), rose: lin("#d3ab98"), green: lin("#b6c2a8"), blue: lin("#a8b4bd"), grey: lin("#bdbcb5"), sand: lin("#cfc2a8") };
export const TRIM2 = { white: [0.9, 0.9, 0.87], ochre: lin("#a88447"), brown: lin("#5f3d28"), grey: lin("#8f9496"), green: lin("#47604f"), red: lin("#743029") };
const beam = (more) => part(["beam", "beamShort"], { tile: true, tint: k, jitter: OLD, ...more });
const post = (more) => part(["post", "postShort"], { tile: true, tint: k, jitter: { shade: 0.06, rotate: [0, 0, 0.3] }, ...more });
const wall = (material, color, uv, profile, more = {}) => ({ type: "strip", material, color, uv, ...SKIN, profile, ...more });
/** One of several carvings of a sort, another one from field to field and storey to storey. */
const many = (name, n, turn, { when, ...more }) => Array.from({ length: n }, (_, v) => part(name + v, { when: `(${when}) && mod(${turn}, ${n}) == ${v}`, ...more }));
const ONE = [1, 1, 1], PL = [3, 3], SL = [3, 3];

/** One pane for a whole window: it mirrors the place, a little askew, so that no two windows mirror the same. */
export const pane = (w, h, more = {}) => ({ type: "along", spacing: 1000, height: h, margin: [`(length - ${w}) / 2 + 0.05`, `(length - ${w}) / 2 + 0.05`], ...more, between: { type: "strip", material: "ladenGlasA", color: [1, 1, 1], uv: [2.6, 2.6], ...SKIN, soft: 0.0039, profile: [["0.002 + (rand(5) - 0.5) * 0.016", `${h} - 0.05`], ["0.002 - (rand(5) - 0.5) * 0.016", 0.05]] } });
/** What fills an opening: casements in timber and slate, tall windows with a casing in plaster. No two neighbours show the same room. */
const CHAIN = [1, 3, 0, 2, 1, 5, 4, 3, 7, 1, 6, 2], CLEAR = [1.2, 1.18, 1.14];
export const windowSet = (w, h, y, when = "1", id = "", kind = "look") => ({ type: "group", when, id: "opening" + id, vars: { lk: "mod(ix * 5 + f * 7 + seg * 3 + floor(random * 3), 12)", aj: "random < 0.13", easy: "seg == 1 && side1 == 'simple' || seg == 2 && side2 == 'simple' || seg == 3 && side3 == 'simple'", tall: `${kind} == 0`, ww0: w, wh0: h }, offset: [0, y, "-0.045 + tall * 0.02"], children: [...[0, 1, 2].map((v) => part("wEasy" + v, { when: `easy && lk % 3 == ${v}`, length: "ww0", height: "wh0", tint: C("c") })), { type: "group", when: "!easy", children:
  [["M", "!tall", "wM0", "wM1"], ["H", "tall", "wH2", "wH1"]].flatMap(([K, is, shut, open]) => { const size = { length: "ww0", height: "wh0" }; return [
    part(shut, { ...size, when: `${is} && !aj`, tint: C("c") }), part(open, { ...size, when: `${is} && aj`, tint: C("c") }), part(`g${K}8`, { ...size, when: `${is} && aj`, tint: CLEAR }),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((v) => part(`g${K}${v}`, { ...size, tint: CLEAR, when: `${is} && !aj && (${CHAIN.flatMap((k, i) => (k === v ? [`lk == ${i}`] : [])).join(" || ")})` })),
  ]; }).concat([pane("ww0", "wh0", { when: "!aj" })]) }, { type: "group", when: "!tall", vars: { tm: `${kind} == 1`, qr: "tm ? kr : cr", qg: "tm ? kg : cg", qb: "tm ? kb : cb" }, children: [
    { type: "repeat", count: 2, step: ["ww0 + 0.055", 0, 0], node: part("casingV", { length: 0.055, height: "wh0", width: 0.05, tint: C("q"), offset: [0, 0, 0.056] }) },
    part("casingH", { length: "ww0 + 0.13", height: 0.065, width: 0.06, tint: C("q"), offset: [0, "wh0", 0.06] }), part("casingH", { length: "ww0 + 0.17", height: 0.07, width: 0.13, tint: C("q"), offset: [0, -0.06, 0.08] }),
  ] }] });
const windowPieces = Object.fromEntries(Object.entries(windowParts).filter(([n]) => /^(wM[01]|gM|wH[12]|gH)/.test(n)));

/** One side of one storey. `seg`: 0 front, 1 right, 2 back, 3 left. */
const facade = { type: "group",
  vars: { s: "seg", kd: "seg == 0 ? 2 : seg == 1 ? e1 : seg == 2 ? e2 : e3", n: "max(1, round(length / bay))", yS: "f == 0 ? 0.95 : max(0.5, min(0.95, h * 0.34))", wh: "min(windowHeight, h - yS - 0.3)", yH: "yS + wh", mid: "floor(n / 2)", rich: "mouldings == 'rich'", out: "s == 0 && (e1 == 0 || e3 == 0) ? -0.01 : 0.06", carvedCorner: "e1 == 2 && mouldings == 'rich'", pp: "length / max(1, round(length / bay))", ww: "min(windowWidth, pp - (look == 1 ? 0.24 : look == 2 ? 0.3 : 0.35))", dr: "f == 0 && s == 0 ? (look == 1 && n > 3 ? clamp(floor(door * (n - 0.01)), 1, n - 2) : floor(door * (n - 0.01))) : -1" },
  when: "kd > 0 && look != 3 && !(f == 0 && s == 0 && (ground == 'open' || ground == 'front')) && !(f == 0 && s == 1 && e1 == 2 && ground == 'open')", children: [
    // Slate and plaster: bands above and below the windows, piers between them
    { type: "group", when: "look != 1", vars: { du: "look == 2 ? 0.02 : 0" }, children: [
      { type: "group", when: "look == 0", children: [
        wall("plasterSide", C("w"), PL, [[0, "h"], [0, "yH"]]), wall("plasterSide", C("w"), PL, [[0, "yS"], [0, 0]]),
        wall("rubbleSide", ONE, [2.5, 2.5], [[-0.05, 0.45], [0.05, 0.42], [0.07, 0], [-0.05, 0]], { when: "f == 0", caps: true }),
      ] },
      { type: "group", when: "look == 2", children: [
        wall("slateWallSide", ONE, SL, [[0.02, "h"], [0.02, "yH"]]), wall("slateWallSide", ONE, SL, [[0.02, "yS"], [0.02, 0.34], [0.1, 0.02], [0.1, -0.02], [-0.06, -0.02]], { when: "!whole" }), wall("slateWallSide", ONE, SL, [[0.02, "yS"], [0.02, 0.34]], { when: "whole" }),
      ] },
    ] },
    { type: "group", when: "look == 1", children: [
      beam({ length: "length", height: 0.2, offset: [0, 0, Z + 0.006] }), beam({ length: "length", height: 0.18, offset: [0, "h - 0.18", Z] }),
      beam({ length: "length", height: 0.15, offset: [0, "yS - 0.15", Z - 0.006] }), beam({ when: "h - yH > 0.3", length: "length", height: "h - yH < 0.45 ? h - yH - 0.17 : 0.14", offset: [0, "yH", Z - 0.006] }),
    ] },
    { type: "group", when: "f > 0 && mouldings != 'none' && mouldings == 'round'", vars: { xr: "(s == 0 ? e1 : s == 1 ? e2 : s == 2 ? e3 : 2) == 0 ? -0.005 : look == 1 ? 0.04 : 0.13", xl: "(s == 0 ? e3 : s == 1 ? 2 : s == 2 ? e1 : e2) == 0 ? -0.005 : look == 1 ? 0.04 : 0.13" }, children: [
      part("mouldPlain", { when: "look == 1", length: "length + xl + xr", tile: true, tint: k, offset: ["(xr - xl) / 2", -0.28, "(s == 0 ? jetty : s == 1 ? jx : 0) > 0.02 ? -0.07 : -0.03"] }),
      part("mouldPlain", { when: "look != 1", length: "length + xl + xr", tile: true, tint: C("c"), height: 0.2, width: 0.22, offset: ["(xr - xl) / 2", -0.2, 0.02] }),
    ] },
    { type: "group", when: "f > 0 && mouldings != 'none' && mouldings != 'round' && (s == 0 || s == 1 && e1 == 2)", children: [
      part("mould", { when: "look == 1 && rich", length: "length + 2 * out", tile: true, offset: [0, -0.28, -0.07] }),
      part("mouldPlain", { when: "look == 1 && !rich", length: "length + out", tile: true, tint: k, offset: [0, -0.28, "(s == 1 ? jx : jetty) > 0.02 ? -0.07 : -0.03"] }),
      part("mouldPlain", { when: "look != 1", length: "length + out", tile: true, tint: C("c"), height: 0.2, width: 0.22, offset: [0, -0.2, 0.02] }),
    ] },
    { type: "along", spacing: "pp", height: "h",
      post: { type: "group", when: "look == 1", children: [
        post({ when: "index > 0 && index < count - 1", height: "h - 0.36", length: 0.19, offset: [0, 0.19, Z + 0.003] }),
        part("corner", { when: "carvedCorner && s == 0 && index == count - 1", height: "h - 0.02", offset: [-0.155, 0, -0.155] }),
        // One post for both sides, a finger's breadth before them: it covers the joint at the corner.
        post({ when: "(mouldings == 'round' || mouldings == 'none') && index == 0", height: "h - 0.02", length: 0.2, width: 0.2, offset: [0.09, 0, -0.09] }),
        post({ when: "index == 0 && !(carvedCorner && s == 1) || index == count - 1 && !(carvedCorner && s == 0)", height: "h - 0.36", length: 0.28, offset: ["index == 0 ? 0.13 : -0.13", 0.19, Z + 0.003] }),
      ] },
      between: { type: "group", id: "field", vars: { p: "length", ix: "index", tone: "0.93 + 0.1 * random", dd: "ix == dr",
        fig: "look == 1 && figures && n > 6 && ix == mid && !(s == 2 && side2 == 'simple')", blank: "fig || kd == 1 || ends && n > 3 && (ix == 0 || ix == n - 1) || s > 0 && (ix % 4 == 0 || ix % 4 == 3 && ix != n - 1)", ph: "yS - 0.34", half: "ix < mid", key: "(ix * 3 + s) % 4", pier: "(p - ww) / 2 + 0.045" }, children: [
        // Skins of the field; they end behind the beams, otherwise light plaster shows in the groove between two storeys
        { type: "group", when: "look == 1", vars: { tr: "wr * tone", tg: "wg * tone", tb: "wb * tone" }, children: [
          wall("plasterSide", ["tr", "tg", "tb"], PL, [[-0.018, "h - 0.06"], [-0.018, 0.06]], { when: "blank" }),
          wall("plasterSide", ["tr", "tg", "tb"], PL, [[-0.018, "h - 0.06"], [-0.018, "yH"]], { when: "!blank" }), wall("plasterSide", ["tr", "tg", "tb"], PL, [[-0.018, "yS"], [-0.018, 0.06]], { when: "!blank" }),
        ] },
        { type: "group", when: "look != 1 && (blank || dd)", children: [wall("plasterSide", C("w"), PL, [[0, "yH"], [0, "yS"]], { when: "look == 0" }), wall("slateWallSide", ONE, SL, [[0.02, "yH"], [0.02, "yS"]], { when: "look == 2" })] },
        { type: "repeat", when: "look != 1 && !blank && !dd", count: 2, step: ["p - pier", 0, 0], node: { type: "along", spacing: 1000, margin: ["(p - pier) / 2", "(p - pier) / 2"], height: "h", between: group(wall("plasterSide", C("w"), PL, [[0, "yH"], [0, "yS"]], { when: "look == 0" }), wall("slateWallSide", ONE, SL, [[0.02, "yH"], [0.02, "yS"]], { when: "look == 2" })) } },
        // Timber with wide fields: plaster between window and post, and a slim post on both sides of the window
        { type: "repeat", id: "infill", when: "look == 1 && !blank && p - (dd ? min(1.1, p - 0.2) : ww) > 0.26", vars: { side: "(p - (dd ? min(1.1, p - 0.2) : ww)) / 2 + 0.045" }, count: 2, step: ["p - side", 0, 0], node: { type: "along", spacing: 1000, margin: ["(p - side) / 2", "(p - side) / 2"], height: "h", between: wall("plasterSide", ["wr * tone", "wg * tone", "wb * tone"], PL, [[-0.018, "yH"], [-0.018, "yS"]]) } },
        { type: "repeat", id: "jambs", when: "look == 1 && !blank && !dd && p - ww > 0.7", count: 2, step: ["ww + 0.24", 0, 0], node: post({ height: "wh", length: 0.14, offset: [0, "yS", Z] }) },
        windowSet("ww", "wh", "yS", "!blank && !dd"),
        { type: "group", when: "dd", vars: { dh: "min(2.4, h - 0.55)", dk: "floor(rand(9) * 3)", ...colour("d", "doorPaint", DOOR), dw: "min(1.1, p - 0.2)", stony: "look != 1" }, children: [
          ...[0, 1, 2].map((v) => part("rd" + v, { when: `dk == ${v}`, length: "dw", height: "dh", offset: [0, 0.15, 0.05], tint: C("d") })),
          ...[0, 1].map((v) => part("rs" + v, { when: `stony && (dk == 1 ? 1 : 0) == ${v}`, length: "1.327 * dw", height: "1.083 * dh", offset: [0, 0.15, 0.03], tint: SANDSTONE })),
          ...[0, 1].map((v) => part("rstep" + v, { when: `(dk == 1 ? 1 : 0) == ${v}`, length: "1.38 * dw", offset: [0, 0, 0.2], tint: [0.9, 0.9, 0.9] })),
        ] },
        { type: "choice", id: "boxes", when: "flowers && s == 0 && f > 0 && f < (plasterTo > 0 ? plasterTo + 1 : 3) && !blank", options: [0, 1, 2, 3].map((v) => ({ weight: [3, 1, 2, 2][v], node: part("flowers" + v, { length: "ww + 0.1", offset: [0, "yS - 0.32", 0.18] }) })) },
        { type: "group", when: "look == 1 && !blank && !dd", offset: [0, 0.195, -0.06], children: [
          ...many("strutX", 4, "ix * 3 + f * 5 + s", { when: "ornament == 'rich' && key == 1 || ornament == 'crosses'", length: "p - 0.19", height: "ph" }),
          ...many("carved", 10, "ix * 3 + f * 7 + s", { when: "ornament == 'rich' && key == 3", length: "min(0.5, p - 0.25)", height: "ph" }),
          part("strutV", { when: "ornament == 'struts' || ornament == 'rich' && key % 2 == 0", length: "p - 0.19", height: "ph", tint: k }),
          post({ when: "ornament == 'none'", height: "ph", length: 0.16, offset: [0, 0, -0.02] }),
        ] },
        // Fields without a window: a wild man in the middle, long braces at the ends, plain panels between them
        part("mann", { when: "fig", length: "p - 0.17", height: "h - 0.36", tint: k, offset: [0, 0.19, -0.065] }),
        { type: "group", when: "look == 1 && blank && !dd && !fig && (ix == 0 || ix == n - 1)", children: [
          part("longL", { when: "half", length: "p - 0.2", height: "h - yS - 0.2", tint: k, offset: [0.03, "yS", -0.065] }), part("longR", { when: "!half", length: "p - 0.2", height: "h - yS - 0.2", tint: k, offset: [-0.03, "yS", -0.065] }),
          part("strutV", { length: "p - 0.24", height: "ph", tint: k, offset: [0, 0.195, -0.06] }),
        ] },
        ...many("carved", 10, "ix * 7 + f * 3 + s", { when: "look == 1 && blank && !fig && ix > 0 && ix < n - 1 && ornament == 'rich'", length: "min(0.5, p - 0.3)", height: "ph", offset: [0, 0.195, -0.06] }),
      ] } },
  ] };

/** A lean timber between two points of a wall, leaning right if dir is 1. */
const lean = (run, rise, dir, x, y) => ({ type: "group", vars: { bw: run, bh: rise }, when: "bh > 0.3 && bw > 0.15", offset: [x, y, Z + 0.002], children: [{ type: "group", vars: { ba: "(bw < bh ? 57.3*(bw/bh)/(1+0.281*(bw/bh)*(bw/bh)) : 90-57.3*(bh/bw)/(1+0.281*(bh/bw)*(bh/bw)))" }, children: [post({ rotate: [0, 0, `${dir === 1 ? "-" : ""}ba`], height: "sqrt(bw*bw+bh*bh)", length: 0.17 })] }] });
/** A flat piece of a gable with any outline, in the material of the gable. Its front lies at z = 0. */
const plate = (outline, more = {}) => ({ type: "group", ...more, children: [["plaster", "gl < 2", C("w"), PL], ["slateWall", "gl == 2", ONE, SL]].map(([material, when, color, uv]) => { const up = material !== "slateWall"; return { type: "strip", when, on: "left", offset: [up ? "length / 2" : "-length / 2", 0, 0], ...(up ? {} : { rotate: [0, 0, 180] }), material, color, uv, ...SKIN, caps: true, profile: up ? outline : outline.map((q) => q.map((v) => (typeof v === "number" ? -v : `-(${v})`))) }; }) });
/** Half the width of the gable at the height y above the floor of the level. */
const at2 = (y) => `G / 2 * (1 - (y0 + ${y}) / R)`;
/** Wall, timbers and windows of one gable; the box is as long as the gable, `height` its rise. */
const gable = (tag) => ({ type: "group", vars: { gs: "roofAxis == 1 ? (index == 1 ? 0 : 2) : index == 0 ? 1 : 3", gk: "roofAxis == 1 ? (index == 1 ? 2 : e2) : (index == 0 ? e1 : e3)", G: "length", R: "height", lv: "R > 1.9 ? max(1, floor((R - 0.5) / 2.3)) : 0", bg: "max(0.85, min(bay, 1.3))", back: "gl == 1 ? -0.118 : -0.1" }, children: [
  { type: "along", spacing: 1000, height: "R", width: 0.2, between: { type: "group", offset: [0, 0, "back"], children: [
    plate([["-G / 2", -0.1], [0, "R - 0.16"], ["G / 2", -0.1]], { when: "gk != 2 || lv == 0" }),
    { type: "repeat", id: "plates" + tag, when: "gk == 2", count: "lv", center: false, step: [0, 2.3, 0], node: { type: "group",
      vars: { y0: "index * 2.3", ys: 0.72, gh: "min(windowHeight, 1.2)", yt: "ys + gh", top: "index == lv - 1 ? R - y0 - 0.16 : 2.3", np: "max(0, floor(G * (1 - (y0 + yt + 0.15) / R) / bg))", nw: "gl == 1 ? np : min(np, max(1, (bay > 1.8 ? 2 : 4) - (bay > 1.8 ? 1 : 2) * index))", st: "gl == 1 ? bg : bg * 1.15", gw: "min(windowWidth, bg - 0.18)", xe: "max(0, nw * st / 2 - (st - gw) / 2)" }, children: [
        plate([[`-(${at2("(index == 0 ? -0.1 : 0)")})`, "index == 0 ? -0.1 : 0"], [`-(${at2("ys")})`, "ys"], [at2("ys"), "ys"], [at2("(index == 0 ? -0.1 : 0)"), "index == 0 ? -0.1 : 0"]]),
        plate([[`-(${at2("yt")})`, "yt"], [`-max(0, ${at2("top")} - 0.04)`, "top"], [`max(0.001, ${at2("top")} - 0.04)`, "top"], [at2("yt"), "yt"]]),
        plate([[`-(${at2("ys")})`, "ys"], [`-(${at2("yt")})`, "yt"], ["-xe", "yt"], ["-xe", "ys"]]), plate([["xe", "ys"], ["xe", "yt"], [at2("yt"), "yt"], [at2("ys"), "ys"]]),
        { type: "repeat", when: "nw > 1", count: "nw - 1", step: ["st", 0, 0], node: plate([["-(st - gw) / 2", "ys"], ["-(st - gw) / 2", "yt"], ["(st - gw) / 2", "yt"], ["(st - gw) / 2", "ys"]]) },
      ] } },
  ] } },
  { type: "repeat", id: "levels" + tag, when: "gk > 0", count: "lv", center: false, step: [0, 2.3, 0], node: { type: "group",
    vars: { y0: "index * 2.3", hw: "G / 2 * (1 - y0 / R)", ys: 0.72, gh: "min(windowHeight, 1.2)", half: "G / 2 * (1 - (y0 + ys + gh + 0.15) / R)", hs: "G / 2 * (1 - (y0 + ys) / R)", np: "max(0, floor(half * 2 / bg))", nw: "gl == 1 ? np : min(np, max(1, (bay > 1.8 ? 2 : 4) - (bay > 1.8 ? 1 : 2) * index))", lo: "index" }, children: [
      { type: "group", when: "gl == 1", children: [
        beam({ when: "hw > 0.5", length: "2 * hw - 0.25", height: 0.2, offset: [0, 0, Z + 0.006] }), beam({ when: "hs > 0.5", length: "2 * hs - 0.25", height: 0.14, offset: [0, "ys - 0.14", Z - 0.004] }), beam({ when: "half > 0.4", length: "2 * half + 0.05", height: 0.14, offset: [0, "ys + gh", Z - 0.004] }),
        { type: "repeat", count: "np + 1", step: ["bg", 0, 0], node: post({ height: "ys + gh - 0.2", length: 0.18, offset: [0, 0.2, Z] }) },
        { type: "repeat", count: "np", step: ["bg", 0, 0], node: group(...many("strutX", 4, "index + y0 * 10", { when: "ornament == 'rich' || ornament == 'crosses'", length: "bg - 0.18", height: "ys - 0.34", offset: [0, 0.2, -0.06] }), part("strutV", { when: "ornament == 'struts'", length: "bg - 0.18", height: "ys - 0.34", tint: k, offset: [0, 0.2, -0.06] })) },
        { type: "group", vars: { free: "hw - np * bg / 2 - 0.1", up: "min(ys + gh - 0.25, free * R / (G / 2) * 0.8)", rn: "min(free * 0.5, 0.9)" }, when: "free > 0.5", children: [lean("rn", "up", 1, "-np * bg / 2 - 0.1 - rn", 0.2), lean("rn", "up", -1, "np * bg / 2 + 0.1 + rn", 0.2)] },
      ] },
      { type: "repeat", when: "gk == 2", count: "nw", step: ["gl == 1 ? bg : bg * 1.15", 0, 0], node: { type: "group", vars: { ix: "index", f: 9, seg: "gs" }, children: [windowSet("min(windowWidth, bg - 0.18)", "gh", "ys", "1", tag, "gl")] } },
    ] } },
  part("lunette", { when: "gk == 2 && gl == 2 && lv == 0 && R > 1.15", length: "min(1.7, G * 0.25)", height: "min(0.9, R * 0.6)", tint: C("c"), offset: [0, "R * 0.14", 0.02] }),
  post({ when: "gl == 1", height: "max(0.4, R - lv * 2.3 + 0.3)", length: 0.18, offset: [0, "max(0, lv * 2.3 - 0.35)", Z] }),
] });

// The first point closes the eaves from below; the skin is seen from one side only, without it one looks through to the sky.
/** Shell of the roof in a box whose Z is the ridge: flared at the eaves, the ridge a hand's breadth lower in the middle. */
const slopeLine = (o) => [["a - 0.06", "ev - 0.17"], [`a + ${o}`, "ev - 0.17"], [`a + ${o}`, "ev - 0.06"], [`a + min(0.18, ${o})`, "ev + 0.05"], ["a - 0.25", "ev + 0.25 * tp + 0.1"], ["a - 0.8", "ev + 0.8 * tp + 0.03"], ["0.02", "ev + a * tp + 0.03"]];
const shell = (cov) => ({ type: "strip", when: `covering == '${cov}'`, on: "left", offset: ["length / 2", 0, 0], material: cov === "slate" ? "slateSide" : "tilesSide", uv: cov === "slate" ? [4, 4] : [2.7, 2.4], step: 2.5, smooth: false, arch: "-min(0.09, width * 0.006)",
  profile: [...slopeLine("oP").map(([x, y]) => [`-(${x})`, y]), ...slopeLine("oN").reverse()] });
/** Boxes whose Z runs along the ridge; `wide` is their width as an expression of R0 (the length of the ridge). */
const ridgeBox = (wide, ...nodes) => group(
  { type: "along", when: "roofAxis == 1", spacing: 1000, height: "height", width: wide("D"), between: { type: "group", offset: [0, 0, "(gP - gN) / 2"], children: nodes } },
  { type: "along", when: "roofAxis == 0", on: "left", spacing: 1000, height: "height", width: wide("L"), between: { type: "group", offset: [0, 0, "(gP - gN) / 2 - length0"], children: nodes } },
);
const VC = ["r", "g", "b"].map((c) => `gl == 1 || look0 == 1 ? k${c} : c${c} * 0.85`);
const edges = { type: "roof", style: "gable", ridgeAxis: "z", pitch: "pitch", base: "ev", slope: group(
  { type: "repeat", count: 2, step: ["length - 0.06", 0, 0], node: part("verge", { when: "((segment == 0) == (index == 0) ? gP : gN) > 0.04", rotate: [0, "index == 0 ? -90 : 90", "index == 0 ? -90 : 90"], length: "height", tile: true, tint: VC, offset: [0, "height / 2", -0.19] }) },
  part("gutter", { when: "(segment == 0 ? oP : oN) > 0.2", length: "length - 0.1", tile: true, height: 0.11, width: 0.12, offset: [0, -0.34, 0.12], tint: [0.3, 0.32, 0.33] }),
) };
/** The ridge: a narrow cap that hangs through exactly like the skin below it, so that no light shows between the two. */
const cap = { type: "strip", on: "left", offset: ["length / 2", 0, 0], material: "slateSide", color: [0.62, 0.64, 0.68], uv: [4, 4], step: 2.5, smooth: false, caps: true, arch: "-min(0.09, width * 0.006)",
  profile: [[-0.15, "ev + (a - 0.15) * tp + 0.03"], [-0.13, "ev + (a - 0.13) * tp + 0.09"], [-0.03, "ev + a * tp + 0.085"], [0.03, "ev + a * tp + 0.085"], [0.13, "ev + (a - 0.13) * tp + 0.09"], [0.15, "ev + (a - 0.15) * tp + 0.03"]] };

/** Steep below, flatter above, all around: the mansard roof as one skin with a worn swing at the eaves. */
const R1 = "min(rise * 0.4, 3.2)", I1 = "min(1.35, a * 0.3)";
const mansard = { type: "group", when: "roof == 'mansard'", offset: [0, "ev", 0], vars: { r1: R1, i1: I1 }, children: [
  { type: "strip", on: "outline", material: "slateSide", uv: [4, 4], step: 1000, smooth: true, profile: [[0.5, -0.1], [0.3, 0.03], [0.06, 0.3], [-0.28, 0.95], [-0.62, "r1 * 0.55"], ["-i1", "r1"]] },
  { type: "strip", on: "outline", material: "slateSide", uv: [4, 4], ...SKIN, profile: [["0.16 - i1", "r1 - 0.05"], ["0 - a", "rise"]] },
  { type: "strip", on: "outline", material: "plasterSide", color: k, uv: PL, ...SKIN, profile: [[0.47, -0.12], [-0.05, -0.16]] },
  { type: "along", on: "outline", spacing: 1000, between: group(
    part("gutter", { length: "length + 1", tile: true, height: 0.12, width: 0.12, offset: [0, -0.17, 0.52], tint: [0.15, 0.165, 0.175] }),
    part("mouldPlain", { length: "length + 0.1", tile: true, tint: k, height: 0.24, width: 0.3, offset: [0, -0.34, 0.03] }),
    part("mouldPlain", { length: "max(0.8, length - 2 * i1 + 0.3)", tile: true, tint: k, height: 0.14, width: 0.18, offset: [0, "r1 - 0.13", "0.1 - i1"] }),
  ) },
] };

const side = (i, def) => pick(def, `Seite ${["", "rechts", "hinten", "links"][i]}`, `Side ${["", "right", "back", "left"][i]}`, [["closed", "zugebaut", "covered"], ["plain", "ohne Fenster", "no windows"], ["windows", "mit Fenstern", "windows"], ["simple", "mit einfachen Fenstern", "simple windows"]]);
export const params = {
  floors: num(1, 6, 1, 4, "Geschosse", "Storeys"), groundHeight: num(2.2, 5, 0.05, 3.3, "Höhe Erdgeschoss", "Ground floor height", "m"),
  ground: pick("plaster", "Erdgeschoss", "Ground floor", [["open", "Laden vorn und rechts", "Shop front and right"], ["front", "Laden vorn", "Shop in front"], ["plaster", "Putz", "Plaster"], ["timber", "Fachwerk", "Timber"], ["slate", "Schiefer", "Slate"]]),
  style: pick("timber", "Obergeschosse", "Upper storeys", [["timber", "Fachwerk", "Timber"], ["plaster", "Putz", "Plaster"], ["slate", "Schiefer", "Slate"], ["open", "offen, für eine eigene Wand", "open, for a wall of its own"]]), slateFrom: num(0, 6, 1, 0, "Schiefer ab Obergeschoss", "Slate from upper storey (0 = never)"),
  gable: pick("same", "Giebel", "Gable", [["same", "wie darunter", "as below"], ["timber", "Fachwerk", "Timber"], ["slate", "Schiefer", "Slate"], ["plaster", "Putz", "Plaster"]]),
  roof: pick("front", "Dach", "Roof", [["front", "Giebel zur Straße", "Gable to the street"], ["side", "Traufe zur Straße", "Eaves to the street"], ["mansard", "Mansarde", "Mansard"]]), pitch: num(10, 70, 1, 50, "Dachneigung", "Roof pitch", "°"), mansardHeight: num(1, 14, 0.05, 7.5, "Höhe der Mansarde", "Height of the mansard", "m"),
  covering: pick("slate", "Deckung", "Covering", [["slate", "Schiefer", "Slate"], ["tiles", "Ziegel", "Tiles"]]), overhang: num(0, 0.9, 0.05, 0.35, "Dachüberstand", "Overhang", "m"),
  jetty: num(0, 0.5, 0.01, 0.12, "Auskragung je Geschoss", "Jetty per storey", "m"), jettySide: yes(false, "Auskragung auch rechts", "Jetty on the right too"),
  bay: num(0.7, 3, 0.05, 0.95, "Breite eines Feldes", "Width of a field", "m"), windowWidth: num(0.5, 1.6, 0.01, 0.8, "Fensterbreite", "Window width", "m"), windowHeight: num(0.6, 2.2, 0.05, 1.25, "Fensterhöhe", "Window height", "m"),
  panels: pick("figure", "Geschlossene Felder", "Closed fields", [["windows", "keine", "none"], ["ends", "an den Ecken", "at the corners"], ["figure", "Ecken und Mann-Figur", "Corners and figure"]]), plasterTo: num(0, 6, 1, 0, "Putz bis Obergeschoss", "Plaster up to upper storey (0 = none)"),
  ornament: pick("struts", "Zierwerk unter den Fenstern", "Ornament below windows", [["none", "schlicht", "plain"], ["struts", "Streben", "Struts"], ["crosses", "Kreuze", "Crosses"], ["rich", "reich", "Rich"]]), mouldings: pick("plain", "Gesimse", "Mouldings", [["none", "keine", "none"], ["plain", "einfarbig", "plain"], ["round", "einfarbig, ringsum", "plain, on all sides"], ["rich", "bunt geschnitzt", "carved and coloured"]]),
  side1: side(1, "plain"), side2: side(2, "plain"), side3: side(3, "plain"),
  wood: pick("oxblood", "Farbe des Holzes", "Timber colour", [["oxblood", "Ochsenblut", "Oxblood"], ["red", "Rot", "Red"], ["brown", "Braun", "Brown"], ["black", "Schwarzbraun", "Black brown"], ["grey", "Grau", "Grey"], ["ochre", "Ocker", "Ochre"]]),
  wall: pick("white", "Farbe des Putzes", "Plaster colour", [["white", "Weiß", "White"], ["cream", "Creme", "Cream"], ["yellow", "Gelb", "Yellow"], ["ochre", "Ocker", "Ochre"], ["rose", "Altrosa", "Rose"], ["green", "Graugrün", "Grey green"], ["blue", "Graublau", "Grey blue"], ["grey", "Grau", "Grey"], ["sand", "Sand", "Sand"]]),
  trim: pick("white", "Farbe der Fenster", "Window colour", [["white", "Weiß", "White"], ["ochre", "Ocker", "Ochre"], ["brown", "Braun", "Brown"], ["grey", "Grau", "Grey"], ["green", "Grün", "Green"], ["red", "Rot", "Red"]]),
  door: num(0, 1, 0.01, 0.5, "Lage der Tür", "Place of the door"), doorPaint: pick("brown", "Farbe der Tür", "Door colour", [["brown", "Braun", "Brown"], ["green", "Grün", "Green"], ["oxblood", "Ochsenblut", "Oxblood"], ["blue", "Blaugrau", "Blue grey"], ["grey", "Grau", "Grey"], ["white", "Weiß", "White"]]), flowers: yes(false, "Blumenkästen", "Flower boxes"), chimneys: num(0, 2, 1, 1, "Schornsteine", "Chimneys"), cross: yes(false, "Zwerchhaus", "Cross gable"), dormers: num(0, 6, 1, 0, "Gauben je Dachseite", "Dormers per side"),
};
export const altstadthaus = {
  id: "old-town-house", version: "0.2.0", name: { en: "Old town house", de: "Altstadthaus" }, shape: "spot", tags: ["house", "town"], defaultSize: [7, 14, 10],
  description: { en: "A timber, slate or plaster house for an old street. The front looks to the blue side, the height is the ridge.", de: "Ein Haus für alte Straßen aus Fachwerk, Schiefer oder Putz. Die Höhe der Fläche ist die Firsthöhe." },
  params,
  parts: {
    beam: P("rfBeam", [2, 0.2, 0.16]), beamShort: P("rfBeam", [1, 0.2, 0.16]), post: P("rfPost", [0.2, 2, 0.16], "y"), postShort: P("rfPost", [0.2, 1, 0.16], "y"),
    mould: P("rfMould", [2, 0.36, 0.34]), mouldPlain: P("rfMouldPlain", [2, 0.36, 0.34]), corner: P("rfCorner", [0.34, 2.5, 0.34], "y"), strutV: P("rfStrutV", [0.9, 0.75, 0.12]), ...Object.fromEntries([0, 1, 2, 3].map((v) => ["strutX" + v, P("rfStrutX", [0.9, 0.75, 0.12], "x", { variant: v })])), ...Object.fromEntries(Array.from({ length: 10 }, (_, v) => ["carved" + v, P("rfStrutCarved", [0.45, 0.75, 0.12], "x", { variant: v })])),
    mann: P("rfMann", [0.9, 2.4, 0.14], "y"), longL: P("rfStrutLong", [0.9, 2.4, 0.14], "y", { variant: 0 }), longR: P("rfStrutLong", [0.9, 2.4, 0.14], "y", { variant: 1 }), verge: P("rfVerge", [2, 0.24, 0.06]),
    ...Object.fromEntries([0, 1, 2].map((v) => ["wEasy" + v, P("rwFar", [1, 1.5, 0.1], "x", { variant: v })])), ...windowPieces, ...Object.fromEntries([0, 1, 2, 3].map((v) => ["flowers" + v, otherParts["flowers" + v]])),
    ...doorParts,
    casingV: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }, { length: [0.2, 2], height: [0.2, 10], width: [0.2, 2] }), casingH: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }, { length: [0.1, 2], height: [0.2, 4], width: [0.2, 4] }),
    lunette: P("rwLunette", [1.7, 0.9, 0.14]),
    edgeBoard: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }, { length: [0.2, 2], height: [0.3, 4], width: [0.3, 4] }),
    gutter: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }), pipe: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }, { length: [0.3, 2], height: [0.3, 10], width: [0.3, 2] }), slab: P("townBeam", [1, 0.18, 0.14], "x", { variant: 1 }, { length: [0.5, 2], height: [0.3, 4], width: [0.5, 8] }),
  },
  root: { type: "group", vars: { length0: "length / 2", jx: "jettySide ? jetty : 0", L: "length + jx * (floors - 1)", D: "width + jetty * (floors - 1)", roofAxis: "roof == 'front'", mans: "roof == 'mansard'", span: "mans ? min(L, D) : roofAxis ? L : D", tp: "tan(pitch)", rs: "mans ? min(mansardHeight, max(2.5, height - groundHeight - 2.35 * (floors - 1))) : span / 2 * tp", ev: "max(2.2, height - rs)", a: "span / 2", ends: "panels != 'windows'", figures: "panels == 'figure'",
    g: "floors == 1 ? ev : min(groundHeight, ev * 0.6)", fh: "(ev - g) / max(1, floors - 1)", lg: "ground == 'timber' ? 1 : ground == 'slate' ? 2 : 0", look0: "style == 'timber' ? 1 : style == 'slate' ? 2 : style == 'open' ? 3 : 0", lt: "floors == 1 ? lg : slateFrom > 0 && floors - 1 >= slateFrom ? 2 : look0", gl: "gable == 'same' ? lt : gable == 'timber' ? 1 : gable == 'slate' ? 2 : 0",
    ...Object.fromEntries([1, 2, 3].map((i) => ["e" + i, `side${i} == 'windows' || side${i} == 'simple' ? 2 : side${i} == 'plain' ? 1 : 0`])), ...colour("k", "wood", WOOD2), ...colour("w", "wall", WALL2), ...colour("c", "trim", TRIM2) }, children: [
    { type: "repeat", id: "storeys", count: "floors", node: { type: "group", vars: { f: "index", h: "f == 0 ? g : fh", look: "f == 0 ? lg : f <= plasterTo ? 0 : slateFrom > 0 && f >= slateFrom ? 2 : look0", whole: "mouldings == 'round' && f > 0 && look == 2 && e1 > 0 && e2 > 0 && e3 > 0", lf: "length + f * jx", df: "width + f * jetty" }, offset: ["f * jx / 2", "f == 0 ? 0 : g + (f - 1) * fh", "f * jetty / 2"], children: [
      { type: "along", spacing: 1000, height: "h", width: "df", between: { type: "along", on: "left", spacing: 1000, height: "h", width: "lf", between: { type: "group", offset: [0, 0, "0 - (length0)"], children: [] } } },
    ] } },
  ] },
};
// The box of a storey: first as deep as the storey, then as long. Its sides are counted from the left, so the front is number 1.
const storey = altstadthaus.root.children[0].node;
storey.children = [{ type: "along", spacing: 1000, height: "h", width: "df", between: { type: "along", on: "left", spacing: 1000, height: "h", width: "lf", between: { type: "group", offset: [0, 0, "-length0"], children: [
  { type: "strip", when: "f > 0 && jetty > 0.01", on: "right", material: "plasterSide", color: k, uv: PL, ...SKIN, profile: [[0.02, 0.01], ["0 - jetty - 0.05", 0.01]] }, { type: "strip", when: "f > 0 && jx > 0.01", on: "back", material: "plasterSide", color: k, uv: PL, ...SKIN, profile: [[0.02, 0.01], ["0 - jx - 0.05", 0.01]] },
  // A dark core: whoever looks through a crack between two walls sees a dark house, not the sky behind it.
  { type: "strip", on: "outline", when: "df > 2.4 && lf > 2.4 && look != 3 && !(f == 0 && (ground == 'open' || ground == 'front'))", material: "plasterSide", color: [0.05, 0.05, 0.05], uv: PL, ...SKIN, profile: [["-min(1, min(df, lf) * 0.3)", "h + 0.02"], ["-min(1, min(df, lf) * 0.3)", "f == 0 ? 0 : -0.3"]] },
  // Slate on all four sides: its foot runs around the house in one piece, and a board closes every corner.
  { type: "strip", on: "outline", when: "whole", material: "slateWallSide", color: ONE, uv: SL, ...SKIN, profile: [[0.02, 0.34], [0.1, 0.02], [0.1, -0.02], [-0.06, -0.02]] },
  { type: "along", on: "outline", when: "whole", spacing: 1000, height: "h", between: part("edgeBoard", { height: "h - 0.3", length: 0.09, width: 0.09, offset: ["length / 2 - 0.012", 0.3, -0.012], tint: [0.27, 0.28, 0.3] }) },
  { type: "along", on: "outline", spacing: 1000, height: "h", between: group({ ...facade, vars: { seg: "(segment + 3) % 4", ...facade.vars } }, { type: "group", when: "(segment == 2 && e1 == 0) || (segment == 3 && e2 == 0) || (segment == 0 && e3 == 0)", children: [ // a wall towards a neighbour: plain, but in the colour of the house and with its plinth, for where a gap stays
      wall("plasterSide", C("w").map((q) => `look == 3 ? 0.54 : 0.94 * ${q}`), PL, [["f == 0 && look != 1 ? 0 : -0.03", "h"], ["f == 0 && look != 1 ? 0 : -0.03", 0]], { when: "look != 2" }), wall("slateWallSide", ONE, SL, [["f == 0 ? 0 : -0.03", "h"], ["f == 0 ? 0 : -0.03", 0]], { when: "look == 2" }), wall("rubbleSide", ONE, [2.5, 2.5], [[0, 0.45], [0.03, 0.42], [0.04, 0]], { when: "f == 0 && look == 0" })] },
    // Boards at both corners of the front: slate and shop fronts stand out a little, without them one looks through behind them
    { type: "group", when: "segment == 1 && (f == 0 ? ground == 'front' || ground == 'open' && e1 != 2 : look == 2 && !whole)", vars: { cw: "f == 0 ? 0.34 : 0.19", cz: "f == 0 ? 0 : 0.01" }, children: ["0.03 - length / 2", "length / 2 - 0.03"].map((x, i) => ({ type: "group", children: [0, 1].map((dark) => part("edgeBoard", { when: `f ${dark ? ">" : "=="} 0`, height: "h", length: 0.06, width: "cw", offset: [x, 0, "cz"], tint: dark ? [0.27, 0.28, 0.3] : C("w") })) })) },
    // The stone foot goes on around the two boards of a shop front.
    ...[["length - 0.09", -0.045], [-0.045, "length - 0.09"]].map((margin) => ({ type: "along", when: "segment == 1 && f == 0 && ground == 'front' && lg == 0", spacing: 1000, margin, width: 0.42, height: 0.45, between: wall("rubbleSide", ONE, [2.5, 2.5], [[-0.02, 0.45], [0.01, 0.42], [0.02, 0]], { on: "outline" }) })) ) },
] } } }];
altstadthaus.root.children.push({ type: "group", vars: { bk: "mans && e2 == 0 ? 0.47 : 0", oe: "overhang < 0.05 ? 0.02 : min(0.45, overhang + 0.1)", og: "overhang", oP: "roofAxis && e1 == 0 ? 0.02 : oe", oN: "(roofAxis ? e3 : e2) == 0 ? 0.02 : oe", gP: "!roofAxis && e3 == 0 ? 0 : og", gN: "(roofAxis ? e2 : e1) == 0 ? 0 : og" }, offset: ["(floors - 1) * jx / 2", 0, "(floors - 1) * jetty / 2"], children: [
  { type: "group", when: "!mans", children: [
    ridgeBox((r) => `${r} + gP + gN`, shell("slate"), shell("tiles"), cap, edges),
    { type: "along", when: "roofAxis == 1", spacing: 1000, height: "height", width: "D", between: { type: "roof", style: "gable", ridgeAxis: "z", pitch: "pitch", base: "ev", gable: gable("f") } },
    { type: "along", when: "roofAxis == 0", on: "left", spacing: 1000, height: "height", width: "L", between: { type: "group", offset: [0, 0, "-length0"], children: [{ type: "roof", style: "gable", ridgeAxis: "z", pitch: "pitch", base: "ev", gable: gable("s") }] } },
  ] },
  part("slab", { when: "bk > 0", length: "L", tile: true, height: 0.1, width: 0.5, offset: [0, "ev - 0.05", "0.25 - D / 2"], tint: [0.3, 0.31, 0.33] }),
  { type: "along", when: "mans", offset: [0, 0, "bk / 2"], spacing: 1000, height: "height", width: "D - bk", between: { type: "along", on: "left", spacing: 1000, height: "height", width: "L", between: { type: "group", vars: { rise: "rs" }, offset: [0, 0, "-length0"], children: [mansard] } } },
  part("pipe", { when: "jetty * (floors - 1) < 0.08", height: "ev - 0.2", length: 0.1, width: 0.1, offset: ["L / 2 - 0.14", 0, "D / 2 + 0.07"], tint: [0.34, 0.36, 0.38] }),
  { type: "repeat", id: "chimneys", count: "chimneys", step: ["roofAxis ? 0 : L * 0.5", 0, "roofAxis ? D * 0.5 : 0"], node: { type: "group", offset: ["roofAxis ? 0.5 : L * 0.1", "height - 1.3", "roofAxis ? -D * 0.1 : -0.45"], children: [{ type: "along", spacing: 1000, margin: ["length / 2 - 0.3", "length / 2 - 0.3"], height: 2, width: 0.5, between: group(wall("slateWallSide", [0.9, 0.9, 0.9], SL, [[0, "height"], [0, 0]], { on: "outline" }), part("slab", { length: 0.74, height: 0.08, width: 0.62, offset: [0, "height", 0], tint: [0.3, 0.3, 0.3] })) }] } },
] });
// Dormers and a cross gable for roofs with their eaves to the street. They are made with the windows; here they get the slope and the colours of this house.
const loft = fensterKits.find((q) => q.id === "mansard");
const find = (n, ok) => { if (!n || typeof n !== "object") return null; if (!Array.isArray(n) && ok(n)) return n; for (const v of Object.values(n)) { const r = find(v, ok); if (r) return r; } return null; };
const fit = (node, words, tag) => { const walk = (v, key) => typeof v === "string" ? (["part", "type", "material", "style", "on", "ridgeAxis"].includes(key) ? v : key === "id" ? v + tag : Object.entries(words).reduce((s, [from, to]) => s.replace(new RegExp(`\\b${from}\\b`, "g"), to), v)) : Array.isArray(v) ? v.map((x) => walk(x, key)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([q, x]) => [key === "vars" && /^\w+$/.test(words[q] ?? "") ? words[q] : q, walk(x, q)])) : v; return walk(node); };
const cross = fit(find(loft.root, (n) => n.when === "gx < 900"), { row: "rowZ", lower: "r1", tp: "sl", begin: "first", chance: "0.1", tr: "kr", tg: "kg", tb: "kb" }, "Z");
cross.offset = ["gx", 0.24, 0.02]; cross.vars = { ...cross.vars, gh: "r1 - 0.05" };
const K = ["kr", "kg", "kb"], CT = ["cr", "cg", "cb"];
const onRoof = { type: "along", on: "outline", spacing: 1000, height: "r1", between: { type: "group", vars: { sd: "(segment + 3) % 4", sl: "mans ? (r1 - 0.95) / (i1 - 0.28) : tp", first: "floor(rand(4) * 12)", gx: "cross && sd == 0 ? -0.2 : 1000", nd: "(sd == 1 && e1 == 0) || (sd == 2 && e2 == 0) || (sd == 3 && e3 == 0) ? 0 : gx < 900 ? 3 : mans ? min(dormers, floor(length / 2.3)) : sd == 0 || (sd == 2 && e2 > 0) ? min(dormers, floor(length / 2.3)) : 0", fy: "mans ? 0.8 : 0.9" }, children: [
  { type: "repeat", id: "dormers", count: "nd", step: ["(length - 1.4) / max(1, nd)", 0, 0], node: { type: "group", vars: { seen: "index + first" }, when: "abs((index - (nd - 1) / 2) * (length - 1.4) / max(1, nd) - gx) > 2.2", offset: [0, "fy", "mans ? -0.23 : 0 - fy / tp"], children: [fit(dormer(0, "sl", K, CT), {}, "D")] } },
  cross,
] } };
altstadthaus.root.children.at(-1).children.push({ type: "along", when: "!roofAxis && (dormers > 0 || cross)", offset: [0, "ev", "bk / 2"], spacing: 1000, height: "height", width: "D - bk", between: { type: "along", on: "left", spacing: 1000, height: "height", width: "L", between: { type: "group", vars: { rise: "rs", r1: R1, i1: I1 }, offset: [0, 0, "-length0"], children: [onRoof] } } });
{ const names = new Set(); const walk = (n) => { if (!n || typeof n !== "object") return; if (n.type === "part" || n.part) for (const q of [n.part].flat()) if (typeof q === "string") names.add(q); Object.values(n).forEach(walk); }; walk(onRoof); for (const q of names) if (!altstadthaus.parts[q]) altstadthaus.parts[q] = loft.parts[q]; }
/** The same house with plain beams, for streets further away. */
const LIGHT = { beam: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }), beamShort: P("townBeam", [1, 0.18, 0.14], "x", { variant: 1 }), post: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }), postShort: P("townPost", [0.18, 1, 0.14], "y", { variant: 1 }), mouldPlain: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }), verge: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }), strutV: P("stStrebe", [0.9, 0.75, 0.12]), longL: P("stStrebe", [0.9, 2.4, 0.12], "y", { variant: 1 }), longR: P("stStrebe", [0.9, 2.4, 0.12], "y", { variant: 2 }), ...Object.fromEntries([0, 1, 2, 3].map((v) => ["strutX" + v, P("townCross", [1, 0.8, 0.1], "x", { variant: v % 2 })])) };
export const altstadthausLeicht = { ...altstadthaus, id: "old-town-house-light", name: { en: "Old town house (light)", de: "Altstadthaus (leicht)" }, parts: { ...altstadthaus.parts, ...LIGHT } };
export const kits = [altstadthaus, altstadthausLeicht];
const at = (x, z, angle, l, h, w) => ({ type: "spot", position: [x, 0, z], angle, size: [l, h, w] });
// Marktplatz 1/2 is the corner house; 3, 4, 5 follow to the south, Schuhmarkt to the west.
export const structures = [
  { kit: "old-town-house", name: "Marktplatz 1/2", shape: at(-13.25, -18.55, 101.6, 9.75, 18.5, 12.15), params: { floors: 4, groundHeight: 3.5, ground: "open", bay: 0.9, windowWidth: 0.72, roof: "mansard", mansardHeight: 7.75, cross: true, dormers: 4, jettySide: true, jetty: 0.12, ornament: "rich", mouldings: "rich", trim: "ochre", side1: "windows", side2: "closed", side3: "plain", chimneys: 0 } },
  { kit: "old-town-house", name: "Marktplatz 3", shape: at(-8.91, -10.22, 103.9, 7.2, 13.9, 8.7), params: { floors: 4, groundHeight: 3.0, ground: "front", plasterTo: 1, flowers: true, pitch: 52, ornament: "rich", mouldings: "plain", jetty: 0.08, side1: "closed", side3: "closed", panels: "ends" } },
  { kit: "old-town-house", name: "Marktplatz 4", shape: at(-7.59, -3.27, 103.9, 6.84, 15.7, 8.9), params: { floors: 5, groundHeight: 3.3, style: "plaster", slateFrom: 3, ground: "plaster", wall: "yellow", pitch: 20, jetty: 0, bay: 1.6, windowWidth: 0.95, windowHeight: 1.45, side1: "closed", side3: "closed", panels: "windows" } },
];
export const covers = [509, 402, 1029, 1222];

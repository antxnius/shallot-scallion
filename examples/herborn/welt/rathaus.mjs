// The town hall of Herborn (1589, timber storeys after 1626): corner block with arms frieze and bell turret, the long wing, and the building of about 1905 that goes on with it.
// Three kits for any old town: a hall in stone and slate, a turret for a roof, a house with a cross gable over arches.
import { lin, num, pick, P, group, colour } from "./stadthaus.mjs"; import { windowNode, windowParts, otherParts } from "./fenster.mjs";
const C = (v) => [v + "r", v + "g", v + "b"], yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def }), part = (p, more) => ({ type: "part", part: p, ...more });
const WOOD = { red: [0.72, 0.15, 0.08], oxblood: lin("#6e2a2a"), brown: lin("#5d3f2e"), black: lin("#37302c"), grey: lin("#8d8f94"), green: lin("#4d6152") };
const WALL = { white: [0.95, 0.94, 0.9], cream: lin("#f0e2bf"), ochre: lin("#d3a768"), grey: lin("#c5c5c0"), sand: lin("#d8cab0"), rose: lin("#dfb3a2") };
const STONE = { red: [1.45, 0.86, 0.62], yellow: [1.35, 1.0, 0.62], grey: [0.95, 0.92, 0.85] };
const named = (t, n) => Object.keys(t).map((k) => [k, ...n[k]]);
const NAMES = { red: ["Rot", "Red"], oxblood: ["Ochsenblut", "Oxblood"], brown: ["Braun", "Brown"], black: ["Schwarzbraun", "Black brown"], grey: ["Grau", "Grey"], green: ["Grün", "Green"], white: ["Weiß", "White"], cream: ["Creme", "Cream"], ochre: ["Ocker", "Ochre"], sand: ["Sand", "Sand"], rose: ["Altrosa", "Rose"], yellow: ["Gelb", "Yellow"] };
const colours = { wood: pick("red", "Farbe des Holzes", "Timber colour", named(WOOD, NAMES)), wall: pick("white", "Farbe des Putzes", "Plaster colour", named(WALL, NAMES)), stone: pick("red", "Sandstein", "Sandstone", named(STONE, NAMES)) };
const TABLES = { ...colour("k", "wood", WOOD), ...colour("w", "wall", WALL), ...colour("q", "stone", STONE) };
const K = C("k"), Q = C("q"), W = C("w"), WHITE = [0.93, 0.93, 0.9], ZINC = [0.34, 0.36, 0.38], SLATE = [3.7, 3.05, 2.3], ROOF = [2.1, 1.85, 1.5], RUBBLE = [0.84, 0.86, 0.93], SAND = ["qr * 0.38", "qg * 0.37", "qb * 0.36"], GATE = [0.055, 0.032, 0.024];
const wide = { length: [0.15, 4], height: [0.15, 4], width: [0.1, 8] };

const parts = {
  ...Object.fromEntries(["wM0", "wT0", ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((v) => ["gM" + v, "gT" + v])].map((n) => [n, { ...windowParts[n], tolerance: { length: [0.5, 2], height: [0.5, 2], width: [0.5, 2] } }])),
  ...Object.fromEntries([0, 7].map((v) => ["flowers" + v, otherParts["flowers" + v]])),
  far0: P("rwFar", [1, 1.5, 0.1], "x", { variant: 0 }), far1: P("rwFar", [1, 1.5, 0.1], "x", { variant: 1 }), far2: P("rwFar", [1, 1.5, 0.1], "x", { variant: 2 }),
  ...Object.fromEntries([0, 1, 2, 3].map((v) => ["light" + v, P("rhWindow", [0.85, 1.3, 0.12], "x", { variant: v })])),
  board: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }, wide), boardUp: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }, wide), head: P("townHead", [0.17, 0.17, 0.24]),
  ledge: P("rwSill", [1, 0.09, 0.2], "x", { variant: 1 }, wide), pipe: P("rfPipe", [0.11, 2, 0.14], "y"),
  arch: P("rhArch", [3.24, 3.65, 0.44], "y"), gate: P("rhGate", [2.3, 3.2, 0.1], "y", { variant: 0 }), gateSmall: P("rhGate", [1.5, 2.55, 0.1], "y", { variant: 1 }), portal: P("rhPortal", [2.9, 3.6, 0.5], "y"),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((v) => ["arms" + v, P("rhShield", [0.7, 0.9, 0.1], "y", { variant: v })])),
  dormer: P("rhDormer", [1.16, 1.42, 0.3], "y"), frame1: P("rhFrame", [1.14, 1.5, 0.24], "x", { variant: 0 }), frame2: P("rhFrame", [1.9, 1.5, 0.24], "x", { variant: 1 }),
  lattice: P("rhLattice", [0.8, 0.7, 0.1]), arcade: P("rhArcade", [2.95, 3.55, 0.36], "y"), arcadeWindow: P("rhArcadeWindow", [2.2, 2.27, 0.12]), oval: P("rhOval", [0.8, 0.9, 0.14], "y"),
  ivy0: P("rhIvy", [2.1, 2.1, 0.36], "y", { variant: 0 }), ivy1: P("rhIvy", [2.1, 2.1, 0.36], "y", { variant: 1 }),
};
const only = (names) => Object.fromEntries(Object.entries(parts).filter(([n]) => names.test(n)));

// ---- pieces of rules ------------------------------------------------------------------------------------
/** A band with one profile around the house or along one side, with closed corners. */
const band = (material, color, uv, profile, more = {}) => ({ type: "strip", on: "outline", material, color, uv, step: 1000, smooth: false, profile, ...more });
/** An upright plate in the plane z = 0 of a wall, its outline in the box of the wall; the stuff behind it is 0.45 thick. */
const plate = (material, color, uv, points, more = {}) => ({ type: "along", spacing: 1000, width: 0.45, offset: [0, 0, -0.225], ...more, between: { type: "strip", on: "left", offset: ["length / 2", 0, 0], material, color, uv, step: 1000, smooth: false, caps: true, profile: points.map(([x, y]) => [typeof x === "number" ? -x : `-(${x})`, y]).reverse() } });
/** Wall from xl to xr, y0 to y1, with one opening [a, b] x [c, d]; `bow`: the opening has a round top of this radius. */
const pierced = ({ a, b, c, d, xl = "xl", xr = "xr", y0, y1 }) => [[xl, y0], [xl, y1], [xr, y1], [xr, y0], ["xm + 0.0004", y0], ["xm + 0.0004", c], [b, c], [b, d], [a, d], [a, c], ["xm", c], ["xm", y0], [xl, y0]];
const bowed = (r, z, y1) => [["xl", 0], ["xl", y1], ["xr", y1], ["xr", 0], [`cx + ${r}`, 0], ...Array.from({ length: 9 }, (_, i) => [`cx + ${(r * Math.cos((Math.PI * i) / 8)).toFixed(3)}`, `${z} + ${(r * Math.sin((Math.PI * i) / 8)).toFixed(3)}`]), [`cx - ${r}`, 0], ["xl", 0]];
const LOOK = { rubble: ["castleStone", RUBBLE, [3.3, 3.3]], plaster: ["plaster", W, [3, 3]], slate: ["slateWall", SLATE, [2.4, 2.4]] };
const low = (points) => ["rubble", "plaster"].map((l) => plate(...LOOK[l], points, { when: `lower == '${l}'` }));
const high = (points) => ["slate", "plaster"].map((l) => plate(...LOOK[l], points, { when: `upper == '${l}'` }));
const lightWindow = (x, y, w, h, z, id) => ({ type: "choice", id: "light" + id, options: [3, 3, 2, 2].map((weight, v) => ({ weight, node: part("light" + v, { length: w, height: h, offset: [x, y, z - 0.01], tint: WHITE }) })) });
const casement = (id, x, y, w, h, z, kind = "M") => { const n = windowNode(kind, { size: { length: w, height: h }, offset: [x, y, z], tint: WHITE, closed: `w${kind}0`, id });
  return group({ ...n, when: "fine", vars: { chance: 0, seen: `index + floor(rand(3) * 12) + ${id.length}`, ...n.vars } }, { ...lightWindow(x, y, w, h, z, id), when: "!fine" }); };
const far = (w, h, offset) => ({ type: "choice", id: "far", options: [3, 2, 1].map((weight, v) => ({ weight, node: part("far" + v, { length: w, height: h, offset, tint: WHITE }) })) });
/** Moulding between stone and timber: red boards, a gold line, a row of beam ends. At y; the wall below stands at j0, the one above at j1. */
const cornice = (y, j0, j1, when) => ({ type: "group", when, children: [
  band("plasterSide", K, [2, 2], [[j1, `${y} + 0.42`], [`${j1} + 0.09`, `${y} + 0.40`], [`${j1} + 0.09`, `${y} + 0.30`], [`${j1} + 0.02`, `${y} + 0.28`], [`${j1} + 0.02`, `${y} + 0.13`], [`${j0} + 0.10`, `${y} + 0.12`], [`${j0} + 0.10`, `${y} + 0.03`], [j0, `${y} - 0.02`]]),
  band("plasterSide", [0.55, 0.33, 0.08], [2, 2], [[`${j1} + 0.03`, `${y} + 0.285`], [`${j1} + 0.095`, `${y} + 0.275`], [`${j1} + 0.095`, `${y} + 0.25`], [`${j1} + 0.02`, `${y} + 0.245`]]),
  { type: "along", on: "outline", spacing: 1000, between: { type: "repeat", vars: { nh: "round(length / 0.62)" }, when: "segment == 0 || segment == 3", count: "nh", step: ["length / nh", 0, 0], node: part("head", { length: 0.26, height: 0.13, offset: [0, `${y} + 0.125`, `${j1} + 0.02`], tint: ["kr * 1.1", "kg * 1.1", "kb * 1.1"] }) } },
] });

// ---- the hall ---------------------------------------------------------------------------------------------
/** What stands on the ground: gate, portal, arches or windows, chosen for the front and for the left side. */
const GROUND = [["gate", "Rundbogentor", "Round arched gate"], ["portal", "Portal", "Portal"], ["arcade", "Bogenfenster", "Arched windows"], ["plain", "nur Fenster", "Windows only"]];
const ground = { type: "group", when: "s == 0 || s == 3", vars: { kind: "s == 0 ? (groundFront == 'gate' ? 1 : groundFront == 'portal' ? 2 : groundFront == 'arcade' ? 3 : 0) : groundLeft == 'gate' ? 1 : groundLeft == 'portal' ? 2 : groundLeft == 'arcade' ? 3 : 0", gx: "(gateAt - 0.5) * length", half: "1.75", nA: "s == 0 ? before : 1", nC: "s == 0 ? after : 1", two: "s == 0" }, children: [
  { type: "group", when: "kind == 1 || kind == 2", vars: { cx: "gx", xl: "gx - half", xr: "gx + half" }, children: [
    { type: "group", when: "kind == 1", children: [...low(bowed(1.32, 2.05, "f1")), part("arch", { offset: ["gx", 0, -0.12], tint: Q, jitter: { shade: 0.03 } }), part("gate", { offset: ["gx", 0, -0.26], tint: GATE }),
      part("ledge", { length: 3.9, height: 0.15, width: 0.26, offset: ["gx - 0.1", 3.86, 0.06], tint: ["qr * 0.8", "qg * 0.9", "qb"] }) ] },
    { type: "group", when: "kind == 2", children: [...low(bowed(0.95, 1.8, "f1")), part("portal", { offset: ["gx", 0, -0.08], tint: Q }), part("gateSmall", { offset: ["gx", 0, -0.2], tint: GATE })] },
  ] },
  { type: "repeat", id: "arcade", when: "kind == 3", vars: { na: "max(1, round(length / 3.1))" }, count: "na", step: ["length / na", 0, 0], node: group(part("arcade", { length: "length / na + 0.002", offset: [0, 0, -0.12], tint: Q }), part("arcadeWindow", { length: "2.2 * length / na / 2.95", offset: [0, 0.78, -0.16], tint: WHITE })) },
  { type: "group", when: "kind == 3", vars: { xl: "-length / 2", xr: "length / 2" }, children: low([["xl", 3.54], ["xl", "f1"], ["xr", "f1"], ["xr", 3.54], ["xl", 3.54]]) },
  // the fields beside the gate, each with its windows
  { type: "repeat", id: "besides", count: 2, step: [0, 0, 0], when: "kind < 3", node: { type: "group", vars: { sd: "index", zl: "sd ? (kind ? gx + half : 0) : -length / 2 + eb", zr: "sd ? length / 2 - eb : kind ? gx - half : 0", nn: "sd ? nC : nA" }, when: "zr - zl > 0.05", children: [
    { type: "group", when: "nn == 0", vars: { xl: "zl", xr: "zr" }, children: low([["xl", 0], ["xl", "f1"], ["xr", "f1"], ["xr", 0], ["xl", 0]]) },
    { type: "repeat", id: "groundWindows", count: "nn", step: [0, 0, 0], node: { type: "group", vars: { xl: "zl + (zr - zl) * index / nn", xr: "zl + (zr - zl) * (index + 1) / nn", xm: "(xl + xr) / 2 + (nn == 1 && two && kind ? (sd ? 0.5 : -0.5) * max(0, xr - xl - 2.6) : 0)", ft: "two ? 1.7 : 1.16", gb: "two ? 1.45 : 1.35", gh: "two ? 1.7 : 2.0" }, children: [
      ...low(pierced({ a: "xm - ft / 2 + 0.05", b: "xm + ft / 2 - 0.05", c: "gb + 0.05", d: "gb + gh - 0.05", y0: 0, y1: "f1" })),
      part("frame2", { when: "two", length: "ft", height: "gh", offset: ["xm", "gb", 0], tint: C("f") }), part("frame1", { when: "!two", length: "ft", height: "gh", offset: ["xm", "gb", 0], tint: C("f") }),
      { type: "repeat", when: "two", count: 2, step: ["ft * 0.48", 0, 0], node: { ...casement("Ga", "xm", "gb + 0.12", "ft * 0.395", "gh - 0.25", -0.03) } }, { type: "group", when: "!two", children: [casement("Gbb", "xm", "gb + 0.14", "ft * 0.8", "gh - 0.30", -0.03, "T")] },
    ] } },
  ] } },
] };
const firstFloor = { type: "repeat", id: "first", when: "levels > 1 && (s == 0 || s == 3)", vars: { nf: "max(1, s == 0 ? lowFront : lowLeft)", fo: "f1 + 0.62", fh: "min(1.58, lowHeight - f1 - 0.72)" }, count: "nf", step: [0, 0, 0], node: { type: "group", vars: { xl: "-length / 2 + length * index / nf + (index == 0) * eb", xr: "-length / 2 + length * (index + 1) / nf - (index == nf - 1) * eb", xm: "(xl + xr) / 2", fw: "min(1.9, length / nf - 0.3)" }, children: [
  ...low(pierced({ a: "xm - fw / 2 + 0.05", b: "xm + fw / 2 - 0.05", c: "fo + 0.05", d: "fo + fh - 0.05", y0: "f1", y1: "lowHeight" })), part("frame2", { length: "fw", height: "fh", offset: ["xm", "fo", 0], tint: C("f") }),
  { type: "repeat", count: 2, step: ["fw * 0.48", 0, 0], node: casement("Fccc", "xm", "fo + fh * 0.082", "fw * 0.395", "fh * 0.838", -0.03) },
  { type: "repeat", id: "bloom", when: "flowers", count: 2, step: [0.98, 0, 0], node: { type: "group", vars: { lot: "floor(rand(4) * 3.99)" }, children: [0, 7].map((v, i) => part("flowers" + v, { when: `(lot == 3) == ${i}`, length: 1.22, height: 0.88, width: 0.60, offset: ["xm", "fo - 0.42", 0.35], tint: [3.2, 2.1, 1.45] })) } },
] } };
/** One upper storey: windows alone or in pairs. i: 0 above the stone, 1 the top one. */
const upper = (i) => { const h = i ? "upHeight2" : "upHeight", y = i ? "y2" : "lowHeight", foot = i ? "(moulding ? 0.41 : 0)" : "(frieze ? 1.54 : moulding ? 0.41 : 0)"; return {
  type: "repeat", id: "up" + i, when: `(s == 0 || s == 3) && upFloors > ${i}`, vars: { LL: "length + 2 * jt", y0: `${y} + ${foot}`, y1: `${y} + ${h} - ${i ? 0 : 0}`, nu: i ? "max(1, s == 0 ? upFront : upLeft + 1)" : "max(1, s == 0 ? upFront : upLeft)", ww: i ? 0.84 : "upHeight > 3.3 ? 0.98 : 0.84", wh: i ? "min(1.5, y1 - y0 - 1.2)" : "min(frieze ? 2.05 : 1.65, y1 - y0 - (frieze ? 0.3 : 1.2))", sl: i ? "y1 - 0.62 - wh" : "frieze ? y0 + 0.05 : y1 - 0.5 - wh" },
  count: "nu", step: [0, 0, 0], offset: [0, 0, "jt"], node: { type: "repeat", id: "pair" + i, vars: { gi: "index", pp: i ? "s == 0 ? 2 : 1" : "s == 0 || gi == (nu - 1) / 2 ? 2 : 1", zl: "-LL / 2 + LL * gi / nu + (gi == 0) * eb", zr: "-LL / 2 + LL * (gi + 1) / nu - (gi == nu - 1) * eb" }, count: "pp", step: [0, 0, 0], node: { type: "group", vars: { xl: "index == 0 ? zl : (zl + zr) / 2", xr: "index == pp - 1 ? zr : (zl + zr) / 2", xm: "(zl + zr) / 2 + (index - (pp - 1) / 2) * (ww + 0.30)" }, children: [
    ...high(pierced({ a: "xm - ww / 2 + 0.02", b: "xm + ww / 2 - 0.02", c: "sl + 0.02", d: "sl + wh - 0.02", y0: "y0", y1: "y1" })),
    { type: "repeat", count: 2, step: ["ww + 0.06", 0, 0], node: part("boardUp", { length: 0.09, height: "wh + 0.06", width: 0.14, offset: ["xm", "sl - 0.03", 0.0], tint: K }) }, { type: "repeat", count: 2, center: false, step: [0, "wh + 0.03", 0], node: part("board", { length: "ww + 0.15", height: 0.06, width: 0.14, offset: ["xm", "sl - 0.045", 0.0], tint: K }) },
    i ? casement("Udddd", "xm", "sl", "ww", "wh", -0.03) : casement("Ueeeee", "xm", "sl", "ww", "wh", -0.03, "T"),
  ] } } }; };
/** Walls one hardly sees: closed, with flat windows. */
const plainSide = { type: "group", when: "s == 1 || s == 2", children: [
  ...["rubble", "plaster"].map((l) => ({ type: "strip", when: `lower == '${l}'`, material: LOOK[l][0] + "Side", color: LOOK[l][1], uv: LOOK[l][2], step: 1000, smooth: false, profile: [[0, "lowHeight"], [0, 0]] })),
  ...["slate", "plaster"].map((l) => ({ type: "strip", when: `upper == '${l}'`, material: (l === "slate" ? "slateWall" : l) + "Side", color: LOOK[l][1], uv: LOOK[l][2], step: 1000, smooth: false, profile: [["jt", "ev"], ["jt", "lowHeight + (moulding ? 0.3 : 0)"]] })),
  // the upper storeys stand out a little: a corner board closes the notch on both ends of the back
  { type: "repeat", when: "s == 2 && moulding", count: 2, step: ["length + 0.17", 0, 0], node: part("boardUp", { length: 0.17, width: 0.17, height: "ev - lowHeight - 0.5", offset: [0, "lowHeight + 0.28", 0.08], tint: [0.27, 0.28, 0.3] }) },
  { type: "repeat", id: "backWindows", when: "s == 2 ? sideWindows != 'none' : sideWindows == 'both'", vars: { nb: "max(1, round(length / 3.2))", fl: "levels + upFloors" }, count: "fl", step: [0, 0, 0], node: { type: "repeat", vars: { f: "index", fy: "f == 0 ? 1.4 : f < levels ? f1 + 0.75 : f == levels ? lowHeight + (frieze ? 1.75 : 1.2) : y2 + 1.1" }, count: "nb", step: ["length / nb", 0, 0], node: { ...far(0.98, 1.45, [0, "fy", "f < levels ? 0.01 : jt + 0.01"]), id: "farBack" } } },
] };
const friezeBand = { type: "group", when: "frieze", children: [
  band("plasterSide", K, [2, 2], [["jt", "lowHeight + 1.56"], ["jt + 0.10", "lowHeight + 1.545"], ["jt + 0.10", "lowHeight + 1.44"], ["jt + 0.03", "lowHeight + 1.42"], ["jt + 0.03", "lowHeight + 0.40"]]),
  { type: "along", on: "outline", spacing: 1000, when: "1", between: { type: "group", when: "segment == 0 || segment == 3", vars: { s: "segment", LL: "length + 2 * jt - 0.5", ns: "max(1, round(LL / 0.80))" }, offset: [0, "lowHeight + 0.42", "jt"], children: [
    { type: "repeat", id: "arms", count: "ns", step: ["LL / ns", 0, 0], node: { type: "group", vars: { v: "mod(index * 5 + (s ? 5 : 2), 8)" }, children: [0, 1, 2, 3, 4, 5, 6, 7].map((v) => part("arms" + v, { when: `v == ${v}`, length: "min(0.72, LL / ns - 0.11)", height: 0.92, offset: [0, 0.045, 0.045] })) } },
    { type: "repeat", count: "ns + 1", step: ["LL / ns", 0, 0], node: part("boardUp", { length: 0.13, height: 1.04, width: 0.12, offset: [0, 0, 0.03], tint: K }) },
    { type: "repeat", count: 2, step: ["length + 2 * jt - 0.14", 0, 0], node: part("boardUp", { length: 0.24, height: 1.04, width: 0.14, offset: [0, 0, 0.04], tint: ["kr * 0.8", "kg * 0.7", "kb * 0.7"] }) },
  ] } },
] };
const RE = "ev + 0.06", AT = (i) => `ev + 0.14 + (0.42 + ${i}) * tp`;       // height of the eaves and of the roof `i` metres inside the wall
const eaves = (on) => [
  band("plasterSide", K, [2, 2], [[0.40, `${RE} + 0.02`], [0.40, `${RE} - 0.10`], ["jt + 0.10", `${RE} - 0.16`], ["jt + 0.10", `${RE} - 0.30`], ["jt", `${RE} - 0.33`]], { on }),
  band("plasterSide", ZINC, [2, 2], [[0.40, `${RE} + 0.06`], [0.55, `${RE} + 0.05`], [0.54, `${RE} - 0.05`], [0.48, `${RE} - 0.09`], [0.40, `${RE} - 0.06`]], { on }),
];
const gableRoof = (end, out = 0.44) => ({ type: "roof", style: "gable", ridgeAxis: "x", pitch: "pitch", base: AT(0) + " - 0.10", overhang: [end, out], surface: { material: "slate", color: ROOF, uv: [3.2, 3.2], thickness: 0.1 } });
/** A small dormer `i` metres inside the wall; its roof and cheeks are slates, prism-shaped, running back into the roof. */
const dormers = (count, more = {}) => ({ type: "repeat", id: "dormers", count, step: [`length / max(1, ${count})`, 0, 0], ...more, node: { type: "group", vars: { ds: "dormerSize", di: "roof == 'tent' ? 0.42 : 0.75", dp: "1.5 / tp + 0.3" }, offset: [0, AT("di") + " - 0.06", "-di"], scale: "ds", children: [
  part("dormer", { tint: K }), { ...far(0.52, 0.74, [0, 0.15, 0.0]), id: "farDormer" },
  { type: "along", spacing: 1000, width: "dp", offset: [0, 0, "0.16 - dp / 2"], between: { type: "strip", on: "left", offset: ["length / 2", 0, 0], material: "slateSide", color: [1.6, 1.52, 1.38], uv: [3.2, 3.2], step: 1000, smooth: false, profile: [[-0.41, 0], [-0.41, 1.0], [-0.62, 1.02], [-0.62, 1.05], [0, 1.47], [0.62, 1.05], [0.62, 1.02], [0.41, 1.0], [0.41, 0]] } },
] } });
export const hall = {
  id: "stone-town-hall", version: "0.1.0", name: { en: "Town hall in stone and slate", de: "Rathaus aus Stein und Schiefer" }, shape: "spot", tags: ["house", "town", "landmark"], defaultSize: [10.3, 18, 10],
  description: { en: "A large old town building: stone storeys with gate and portal, upper storeys with slates, a frieze of painted coats of arms, hipped or gabled roof. Front and left side are the show sides.", de: "Ein großes Haus der Altstadt: Steingeschosse mit Tor und Portal, verschieferte Obergeschosse, ein Fries aus gemalten Wappen, Zelt- oder Satteldach. Vorn und links sind die Schauseiten." },
  params: {
    lower: pick("rubble", "Unten", "Lower walls", [["rubble", "Bruchstein", "Rubble"], ["plaster", "Putz", "Plaster"]]), levels: num(1, 2, 1, 2, "Geschosse unten", "Lower storeys"), lowHeight: num(3, 8, 0.05, 6.1, "Höhe unten", "Height of the lower part", "m"),
    upper: pick("slate", "Oben", "Upper walls", [["slate", "Schiefer", "Slate"], ["plaster", "Putz", "Plaster"]]), upFloors: num(1, 2, 1, 2, "Geschosse oben", "Upper storeys"), upHeight: num(2.6, 4.2, 0.05, 3.9, "Höhe des ersten Obergeschosses", "Height of the first upper storey", "m"), upHeight2: num(2.6, 4.2, 0.05, 3.5, "Höhe des zweiten Obergeschosses", "Height of the second upper storey", "m"),
    frieze: yes(true, "Wappenfries", "Frieze of arms"), moulding: yes(true, "Gesimse mit Balkenköpfen", "Mouldings with beam ends"),
    groundFront: pick("gate", "Erdgeschoss vorn", "Ground floor, front", GROUND), groundLeft: pick("portal", "Erdgeschoss links", "Ground floor, left", GROUND), gateAt: num(0.15, 0.85, 0.01, 0.5, "Platz des Tores", "Place of the gate"), before: num(0, 6, 1, 1, "Fenster links vom Tor", "Windows left of the gate"), after: num(0, 6, 1, 1, "Fenster rechts vom Tor", "Windows right of the gate"),
    lowFront: num(1, 12, 1, 3, "Doppelfenster im ersten Stock, vorn", "Double windows on the first floor, front"), lowLeft: num(1, 12, 1, 3, "Doppelfenster im ersten Stock, links", "Double windows on the first floor, left"), upFront: num(1, 12, 1, 2, "Fensterpaare oben, vorn", "Pairs of windows above, front"), upLeft: num(1, 9, 1, 3, "Fenster oben, links", "Windows above, left"),
    sideWindows: pick("back", "Fenster hinten und rechts", "Windows at the back and right", [["none", "keine", "None"], ["back", "hinten", "Back"], ["both", "hinten und rechts", "Back and right"]]), windows: pick("fine", "Fenster", "Windows", [["fine", "für die Nähe", "For a near view"], ["light", "leicht", "Light"]]), pipe: yes(true, "Fallrohr", "Downpipe"),
    roof: pick("tent", "Dach", "Roof", [["tent", "Zeltdach", "Tent roof"], ["gable", "Satteldach", "Gable roof"]]), pitch: num(20, 65, 1, 40, "Dachneigung", "Roof pitch", "°"), roofLeft: num(0, 9, 0.05, 0, "Dach läuft links weiter um", "Roof goes on to the left by", "m"), dormersFront: num(0, 8, 1, 2, "Gauben vorn", "Dormers, front"), dormersLeft: num(0, 4, 1, 2, "Gauben links", "Dormers, left"), dormerSize: num(0.8, 1.8, 0.05, 1, "Größe der Gauben", "Size of the dormers"),
    flowers: yes(true, "Blumenkästen", "Flower boxes"), ivy: num(0, 1, 0.05, 0, "Efeu", "Ivy"), ...colours,
  },
  parts: only(/^(w|g[MT]|light|flowers[07]|far|board|head|pipe|ledge|arch$|gate|portal|arms|dormer|frame|arcade|ivy)/),
  root: { type: "group", vars: { ...TABLES, fine: "windows == 'fine'", tp: "tan(pitch)", jt: "moulding ? 0.16 : 0.01", f1: "levels > 1 ? min(3.95, lowHeight * 0.6) : lowHeight", y2: "lowHeight + upHeight", ev: "y2 + (upFloors > 1 ? upHeight2 : 0)", fr: "lower == 'rubble' ? kr : qr * 0.38", fg: "lower == 'rubble' ? kg : qg * 0.37", fb: "lower == 'rubble' ? kb : qb * 0.36" }, collider: { size: ["length", "ev", "width"], offset: [0, 0, 0] }, children: [
    { type: "along", id: "sides", on: "outline", spacing: 1000, height: "ev", between: { type: "group", vars: { s: "segment", eb: "s == 3 ? 0.004 : 0" }, offset: [0, 0, "eb"], children: [ground, firstFloor, upper(0), upper(1), plainSide,
      dormers("s == 0 ? dormersFront : s == 3 ? dormersLeft : s == 2 ? dormersFront : dormersLeft", { when: "roof == 'tent' || s == 0" }),
      { type: "repeat", id: "ivy", when: "ivy > 0 && s == 0", vars: { ni: "floor(length / 1.25)" }, count: "ni", step: ["length / ni", 0, 0], node: { type: "group", vars: { mine: "rand(1)", hi: "1 + floor(rand(2) * 1.9)" }, when: "mine < ivy && abs((index - (ni - 1) / 2) * length / ni - (gateAt - 0.5) * length) > 1.9", children: [{ type: "repeat", count: "hi", center: false, step: [0, 1.5, 0], node: part("ivy0", { offset: [0, -0.2, 0.10], rotate: [0, 0, "index * 7"], jitter: { shade: 0.2 } }) }, part("ivy1", { offset: [0, "hi * 1.5 - 0.2", 0.09], jitter: { shade: 0.2 } })] } },
      part("pipe", { when: "s == 0 && pipe", tile: true, height: "ev - 0.2", offset: ["length / 2 - 0.10", 0, "jt + 0.19"], tint: [0.8, 0.8, 0.8] }),
    ] } },
    // a plinth under plaster that has no gate or arcade
    band("rubbleSide", [0.9, 0.9, 0.9], [2.5, 2.5], [[0, 0.55], [0.05, 0.52], [0.05, 0]], { when: "lower == 'plaster' && groundFront == 'plain' && groundLeft == 'plain'" }),
    cornice("lowHeight", 0, "jt", "moulding"), cornice("y2", "jt", "jt", "moulding && upFloors > 1"), friezeBand,
    { type: "group", when: "roof == 'tent'", vars: { mid: "min(length, width) / 2 - 0.02" }, children: [band("slateSide", ROOF, [3.2, 3.2], [["-mid", AT("mid")], [0.44, AT(-0.44)], [0.44, `${RE} + 0.02`]]), ...eaves("outline")] },
    { type: "group", when: "roof == 'gable'", children: [gableRoof(0.14), ...["front", "back"].flatMap((on) => eaves(on)),
      band("slateWall", SLATE, [2.4, 2.4], [["-width / 2 - jt", "ev - 0.05"], [0, AT("width / 2") + " - 0.09"], ["width / 2 + jt", "ev - 0.05"]], { on: "base", caps: true }),
      { type: "along", when: "roofLeft > 0", spacing: 1000, margin: [0, "max(0, length - roofLeft)"], offset: ["-min(length, roofLeft)", 0, 0], between: gableRoof(0, 0) } ] },
  ] },
};

// ---- the turret -------------------------------------------------------------------------------------------
const at = (y) => `base + ${y}`;
export const turret = {
  id: "bell-turret", version: "0.1.0", name: { en: "Bell turret for a roof", de: "Dachreiter mit Uhr und Laterne" }, shape: "area", tags: ["roof", "town", "landmark"],
  description: { en: "Draw the outline (best an octagon): walls with slates rise out of a roof, with clocks, a bent roof with dormers, a bell lantern and a cap with a weather vane.", de: "Den Umriss zeichnen (am besten ein Achteck): Verschieferte Wände wachsen aus einem Dach, mit Uhren, geschweiftem Dach mit Gauben, Glockenlaterne und Haube mit Wetterfahne." },
  params: {
    base: num(0, 40, 0.05, 14.2, "Fuß über dem Boden", "Foot above the ground", "m"), wallHeight: num(1, 8, 0.05, 3.5, "Höhe der Wände", "Height of the walls", "m"), radius: num(1.5, 6, 0.01, 2.95, "Abstand Mitte bis Wand", "Middle to wall", "m"),
    rise: num(0.5, 5, 0.05, 2.1, "Höhe des unteren Dachs", "Rise of the lower roof", "m"), lantern: num(0.4, 2, 0.05, 0.85, "Laterne: Mitte bis Wand", "Lantern: middle to wall", "m"), lanternHeight: num(0.8, 4, 0.05, 1.75, "Höhe der Laterne", "Height of the lantern", "m"), cap: num(0.4, 3, 0.05, 1.25, "Höhe der Haube", "Height of the cap", "m"),
    clocks: pick("every2", "Uhren", "Clocks", [["none", "keine", "None"], ["first", "eine", "One"], ["every2", "auf jeder zweiten Seite", "On every other side"]]), ovals: yes(true, "Runde Öffnungen", "Round openings"), dormers: yes(true, "Gauben", "Dormers"), vane: yes(true, "Wetterfahne", "Weather vane"), wood: colours.wood,
  },
  parts: { clock: P("rhClock", [1.4, 1.4, 0.1], "y"), louvre: P("rhLouvre", [0.52, 1, 0.12], "y"), vane: P("rhVane", [1.25, 2.55, 0.3], "y"), ...only(/^(dormer|oval|far)/) },
  root: { type: "group", vars: { ...colour("k", "wood", WOOD), top: "base + wallHeight", lz: "radius - lantern", tp: "rise / (lz + 0.26)", lt: "top + rise + lanternHeight", pp: "base" }, children: [
    band("slateWallSide", SLATE, [2.4, 2.4], [[0, "top"], [0, "base"]]),
    band("plasterSide", K, [2, 2], [[0.26, "top + 0.02"], [0.26, "top - 0.08"], [0.07, "top - 0.12"], [0.07, "top - 0.27"], [0, "top - 0.29"]]),
    band("slateSide", ROOF, [3.2, 3.2], [["-lz", "top + rise"], ["-lz * 0.72", "top + rise * 0.66"], ["-lz * 0.35", "top + rise * 0.34"], [0.30, "top + 0.08"], [0.30, "top"]]),
    band("slateWallSide", SLATE, [2.4, 2.4], [["-lz", "lt"], ["-lz", "top + rise - 0.3"]]),
    band("plasterSide", K, [2, 2], [["0.22 - lz", "lt + 0.02"], ["0.22 - lz", "lt - 0.07"], ["0.05 - lz", "lt - 0.10"], ["0.05 - lz", "lt - 0.20"], ["-lz", "lt - 0.22"]]),
    band("slateSide", ROOF, [3.2, 3.2], [["-radius + 0.03", "lt + cap"], ["-radius + 0.10", "lt + cap - 0.02"], ["-lz - lantern * 0.55", "lt + cap * 0.80"], ["-lz - lantern * 0.12", "lt + cap * 0.46"], ["0.17 - lz", "lt + cap * 0.17"], ["0.26 - lz", "lt + 0.06"], ["0.26 - lz", "lt"]]),
    { type: "along", id: "faces", on: "outline", spacing: 1000, between: { type: "group", vars: { s: "segment", ck: "clocks == 'every2' ? s % 2 == 0 : clocks == 'first' ? s == 0 : 0" }, children: [
      part("clock", { when: "ck", offset: [0, "top - 1.86", 0.03] }), part("oval", { when: "ovals && !ck", scale: 0.85, offset: [0, "top - 1.65", 0.03], tint: K }),
      { type: "group", when: "dormers", vars: { di: "lz * 0.33", dp: 1.6 }, offset: [0, "top + 0.08 + (di + 0.30) * rise / (lz + 0.3) - 0.24", "-di"], scale: 0.78, children: [part("dormer", { tint: K }), { ...far(0.52, 0.74, [0, 0.15, 0.0]), id: "farDormer" },
        { type: "along", spacing: 1000, width: "dp", offset: [0, 0, "0.16 - dp / 2"], between: { type: "strip", on: "left", offset: ["length / 2", 0, 0], material: "slateSide", color: [1.6, 1.52, 1.38], uv: [3.2, 3.2], step: 1000, smooth: false, profile: [[-0.41, 0], [-0.41, 1.0], [-0.62, 1.02], [-0.62, 1.05], [0, 1.47], [0.62, 1.05], [0.62, 1.02], [0.41, 1.0], [0.41, 0]] } }] },
      part("louvre", { length: "lantern * 0.52", height: "lanternHeight * 0.5", offset: [0, "top + rise + lanternHeight * 0.17", "0.02 - lz"], tint: ["kr * 0.5", "kg * 0.45", "kb * 0.45"] }),
      part("vane", { when: "vane && s == 0", tint: [4.5, 4.5, 4.6], scale: 1.25, offset: [0, "lt + cap - 0.10", "-radius"], rotate: [0, 35, 0] }),
    ] } },
  ] },
};

// ---- the house with the cross gable ----------------------------------------------------------------------
const beam = (x, y, w, h, more = {}) => part("board", { length: w, height: h, width: 0.12, offset: [x, y, "0"], tint: K, jitter: { shade: 0.06 }, ...more }), stud = (x, y, h, w = 0.17, more = {}) => part("boardUp", { length: w, height: h, width: 0.12, offset: [x, y, "0.004"], tint: K, jitter: { shade: 0.06 }, ...more });
/** A slanting timber from (x0, y0) by `run` and `rise`, both numbers in metres. */
const brace = (x, y, run, rise, more = {}) => part("boardUp", { length: 0.15, width: 0.12, height: Math.hypot(run, rise).toFixed(3) * 1, rotate: [0, 0, (-Math.atan2(run, rise) * 180) / Math.PI], offset: [x, y, "0.008"], tint: K, ...more });
export const crossGable = {
  id: "cross-gable-house", version: "0.1.0", name: { en: "House with arches and timber gable", de: "Bogenhaus mit Fachwerkgiebel" }, shape: "spot", tags: ["house", "town"], defaultSize: [7.4, 15, 10],
  description: { en: "About 1905: arched windows in sandstone, a plastered storey, above it timber framing with lozenge nets and a steep gable to the street. The height is the ridge.", de: "Um 1905: Bogenfenster in Sandstein, ein verputztes Geschoss, darüber Fachwerk mit Rautennetzen und ein steiler Giebel zur Straße. Die Höhe ist die Firsthöhe." },
  params: { groundHeight: num(3.3, 4.2, 0.05, 3.55, "Höhe der Bögen", "Height of the arches", "m"), lowHeight: num(5.4, 8, 0.05, 6.1, "Höhe bis zum Fachwerk", "Height below the timber", "m"), upHeight: num(2.8, 3.6, 0.05, 3.1, "Höhe des Fachwerkgeschosses", "Height of the timber storey", "m"), arches: num(1, 4, 1, 2, "Bögen", "Arches"), nets: yes(true, "Rautennetze", "Lozenge nets"), quoins: yes(true, "Eckquader", "Quoins"), ...colours },
  parts: only(/^(light|far|board|head|frame2|lattice|arcade|oval)/),
  root: { type: "group", vars: { ...TABLES, lower: "'plaster'", jt: 0.14, ev: "lowHeight + upHeight", rise: "height - ev", a: "length / 2", g2: "ev + 0.28", g3: "ev + rise * 0.55", slope: "a / rise", u: "length / 7.4" }, collider: { size: ["length", "ev", "width"], offset: [0, 0, 0] }, children: [] },
};
{
  const box = crossGable.root; delete box.vars.lower;
  const plain = (points, more) => plate(...LOOK.plaster, points, more), net = (x, y, w, h) => part("lattice", { when: "nets", length: w, height: h, offset: [x, y, 0.0], tint: K });
  const front = { type: "along", on: "front", spacing: 1000, between: group(
    { type: "repeat", id: "arches", count: "arches", step: ["length / arches", 0, 0], node: group(part("arcade", { length: "length / arches + 0.002", height: "groundHeight", offset: [0, 0, -0.12], tint: Q }), part("arcadeWindow", { length: "2.2 * length / arches / 2.95", height: "2.27 * groundHeight / 3.55", offset: [0, "0.78 * groundHeight / 3.55", -0.16], tint: WHITE })) },
    { type: "repeat", id: "first", count: 2, step: [0, 0, 0], node: { type: "group", vars: { xl: "-length / 2 + index * length / 2", xr: "xl + length / 2", xm: "(xl + xr) / 2", fb: "groundHeight + 0.50" }, children: [
      plain(pierced({ a: "xm - 0.82", b: "xm + 0.82", c: "fb + 0.06", d: "fb + 1.75", y0: "groundHeight - 0.01", y1: "lowHeight" })), part("frame2", { length: 1.76, height: 1.82, offset: ["xm", "fb", 0.0], tint: SAND }), { type: "repeat", count: 2, step: [0.845, 0, 0], node: lightWindow("xm", "fb + 0.15", 0.695, 1.52, -0.03, "Xa") },
      { type: "repeat", when: "quoins", count: 7, center: false, step: [0, "(lowHeight - groundHeight) / 7", 0], node: part("board", { length: "index % 2 ? 0.46 : 0.30", height: "(lowHeight - groundHeight) / 7 - 0.01", width: 0.14, offset: ["xl + (xl < -0.1 ? (index % 2 ? 0.23 : 0.15) : 0)", "groundHeight", -0.02], tint: SAND, jitter: { shade: 0.06 } }) },
    ] } },
    // timber storey
    { type: "group", offset: [0, "lowHeight", "jt"], vars: { h: "upHeight", sb: 1.02, wh: 1.45 }, children: [
      { type: "repeat", id: "up", count: 2, step: [0, 0, 0], node: { type: "group", vars: { xl: "index ? 0 : -length / 2 - jt", xr: "index ? length / 2 + jt : 0", xm: "(index ? 1 : -1) * 2.05 * u" }, children: [
        plain(pierced({ a: "xm - 0.80", b: "xm + 0.80", c: "sb + 0.02", d: "sb + wh - 0.02", y0: 0.3, y1: "h + 0.3" })),
        { type: "repeat", count: 2, step: [0.84, 0, 0], node: { type: "group", children: [lightWindow("xm", "sb", 0.70, "wh", -0.02, "Yb"), net("xm", 0.42, 0.70, 0.48)] } },
        ...[-0.86, 0, 0.86].map((x) => stud(`xm + ${x}`, 0.3, "h - 0.3", x ? 0.16 : 0.13)),
      ] } },
      beam(0, 0.28, "length + 2 * jt", 0.16), beam(0, "h - 0.10", "length + 2 * jt", 0.18), beam(0, "sb - 0.14", "length + 2 * jt", 0.13), beam(0, "sb + wh + 0.02", "length + 2 * jt", 0.13),
      stud("-length / 2 - jt + 0.13", 0.28, "h - 0.3", 0.26), stud("length / 2 + jt - 0.13", 0.28, "h - 0.3", 0.26), stud(0, 0.3, "h - 0.3", 0.16),
      brace(-0.95, 0.42, 0.8, 1.55), brace(0.95, 0.42, -0.8, 1.55), brace("-length / 2 + 0.16", 1.6, 0.5, -1.2, { when: "0" }),
      brace("-length / 2 + 0.62", 0.42, -0.45, 1.25), brace("length / 2 - 0.62", 0.42, 0.45, 1.25),
    ] },
    // gable: a timber storey and slates above
    { type: "group", offset: [0, 0, "jt"], vars: { at: "a + jt", hh: "g3 - g2", w3: "(height - g3) * slope", w2: "(height - g2) * slope", xm: 0, sb: "g2 + 0.72", wh: "min(1.35, hh - 1.0)" }, children: [
      plain([["-at", "ev"], ["-w2", "g2"], ["-w3", "g3"], ["w3", "g3"], ["w2", "g2"], ["at", "ev"], ["0.0004", "ev"], ["0.0004", "sb + 0.02"], [1.10, "sb + 0.02"], [1.10, "sb + wh - 0.02"], [-1.10, "sb + wh - 0.02"], [-1.10, "sb + 0.02"], [0, "sb + 0.02"], [0, "ev"], ["-at", "ev"]]),
      plate(...LOOK.slate, [["-w3 - 0.02", "g3"], [0, "height"], ["w3 + 0.02", "g3"], ["-w3 - 0.02", "g3"]], { offset: [0, 0, -0.17] }),
      beam(0, "ev + 0.22", "2 * w2", 0.18), beam(0, "g3 - 0.14", "2 * w3 + 0.1", 0.16, { width: 0.18 }), beam(0, "sb - 0.13", "2 * (height - sb) * slope", 0.13),
      { type: "repeat", count: 3, step: [0.75, 0, 0], node: group(lightWindow(0, "sb", 0.63, "wh", -0.02, "Zc"), net(0, "g2 + 0.12", 0.62, 0.46)) }, ...[-1.12, -0.375, 0.375, 1.12].map((x) => stud(x, "g2", "hh - 0.1", 0.13)),
      stud(-1.95, "g2", "hh - 0.35", 0.13), stud(1.95, "g2", "hh - 0.35", 0.13), brace(-2.85, "g2 + 0.06", 0.80, 0.95), brace(2.85, "g2 + 0.06", -0.80, 0.95), part("oval", { scale: 0.75, offset: [0, "g3 + 0.35", 0.07], tint: WHITE }),
    ] },
  ) };
  const line = { type: "roof", style: "gable", ridgeAxis: "z", pitch: 45, base: 0, overhang: [0, 0] };
  const RU = "height + 0.10";
  box.children = [front,
    // side and back walls
    { type: "along", on: "outline", spacing: 1000, when: "1", between: { type: "strip", when: "segment > 0", material: "plasterSide", color: W, uv: [3, 3], step: 1000, smooth: false, profile: [[0, "ev"], [0, 0]] } },
    cornice("lowHeight - 0.12", 0, "jt", "1"),
    // back: a plain slate gable and small windows
    { type: "along", on: "back", spacing: 1000, between: { type: "group", children: [
      plate(...LOOK.slate, [["-a", "ev - 0.02"], [0, "height"], ["a", "ev - 0.02"], ["-a", "ev - 0.02"]]),
      { type: "repeat", count: 3, center: false, step: [0, "ev / 3", 0], node: { type: "repeat", count: 2, step: [3, 0, 0], node: far(0.95, 1.45, [0, 1.1, 0.0]) } }, { ...far(0.95, 1.45, [0, "ev + 1.1", 0.0]), id: "farTop" },
    ] } },
    // the roof runs from front to back; its eaves end on the side walls
    { type: "strip", on: "left", offset: ["a", 0, 0.17], material: "slateSide", color: [1.0, 0.98, 0.95], uv: [3.2, 3.2], step: 1000, smooth: false, profile: [["-a - 0.22", "ev - 0.22 / slope - 0.02"], ["-a - 0.22", "ev - 0.22 / slope + 0.12"], [0, RU], ["a + 0.22", "ev - 0.22 / slope + 0.12"], ["a + 0.22", "ev - 0.22 / slope - 0.02"]] },
    { type: "strip", on: "left", offset: ["a", 0, 0.17], material: "plasterSide", color: ["kr * 0.9", "kg * 0.9", "kb * 0.9"], uv: [2, 2], step: 1000, smooth: false, caps: true, profile: [["a + 0.21", "ev - 0.22 / slope + 0.10"], ["a + 0.21", "ev - 0.22 / slope - 0.10"], [0, "height - 0.14"], ["-a - 0.21", "ev - 0.22 / slope - 0.10"], ["-a - 0.21", "ev - 0.22 / slope + 0.10"], [0, "height + 0.07"], ["a + 0.21", "ev - 0.22 / slope + 0.10"]].reverse() },
  ];
}

// ---- Herborn ----------------------------------------------------------------------------------------------
export const kits = [hall, turret, crossGable];
const A = (23.07 * Math.PI) / 180, R = (v) => Math.round(v * 100) / 100;
/** A place in the town hall: x along Bahnhofstrasse from the corner at the market, z out to the street from the front wall. */
const spot = (x, z) => [R(8.81 + x * Math.cos(A) + z * Math.sin(A)), 0, R(-33.61 - x * Math.sin(A) + z * Math.cos(A))];
const D = 9.97, body = (name, x0, x1, h, params, kit = "stone-town-hall") => ({ kit, name, shape: { type: "spot", position: spot((x0 + x1) / 2, -D / 2), angle: 23.07, size: [R(x1 - x0), h, D] }, params });
const T = 10.27, oct = Array.from({ length: 8 }, (_, i) => { const a = ((i * 45 - 90 - 22.5) * Math.PI) / 180, r = 2.95 / Math.cos(Math.PI / 8); return spot(T / 2 + r * Math.cos(a), -D / 2 - r * Math.sin(a)); });
export const structures = [
  body("Rathaus", 0, T, 18, { gateAt: 0.37, before: 0, after: 1 }),
  { kit: "bell-turret", name: "Rathaus, Dachreiter", shape: { type: "area", points: oct }, params: {} },
  body("Rathaus, Flügel", T, T + 19.6, 17.5, { upFloors: 1, upHeight: 3.8, frieze: false, groundFront: "gate", groundLeft: "plain", gateAt: 0.28, before: 0, after: 2, windows: "light", pipe: false, lowFront: 6, upFront: 5, roof: "gable", pitch: 55, roofLeft: 4.6, dormersFront: 4, flowers: false }),
  body("Rathaus, Anbau", T + 19.6, T + 24.3, 17.5, { lower: "plaster", upFloors: 1, upHeight: 3.8, frieze: false, groundFront: "arcade", groundLeft: "plain", lowFront: 2, upFront: 1, windows: "light", pipe: false, roof: "gable", pitch: 55, dormersFront: 1, flowers: false }),
  body("Bahnhofstraße, Giebelhaus", T + 24.3, T + 31.7, 15, {}, "cross-gable-house"),
  body("Bahnhofstraße, Schieferhaus", T + 31.7, T + 42.25, 16, { lower: "plaster", levels: 1, lowHeight: 3.5, upHeight: 2.85, upHeight2: 2.85, moulding: false, frieze: false, groundFront: "plain", groundLeft: "plain", windows: "light", wall: "ochre", pipe: false, before: 2, after: 2, upFront: 3, roof: "gable", pitch: 50, roofLeft: 7.4, dormersFront: 2, dormerSize: 1.5, sideWindows: "both", flowers: false }),
];
export const covers = [1194], replaces = [];

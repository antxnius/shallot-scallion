// Pieces and shop fronts that the light houses share (fern.mjs, schule.mjs).
// X along the street, +Z to the street. Few triangles: walls and roofs are surfaces, windows are pieces of 16 to 24 triangles.
import { lin, num, pick, P, group, colour } from "./stadthaus.mjs";
const C = (v) => [v + "r", v + "g", v + "b"], yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def }), part = (p, more) => ({ type: "part", part: p, ...more });
const wide = (a, b) => ({ length: [a, b], height: [a, b], width: [a, b] });
export const PAINT = { white: [0.93, 0.92, 0.89], cream: lin("#eadfbe"), yellow: lin("#e3d09a"), sand: lin("#cfc2a8"), ochre: lin("#c9a46c"), rose: lin("#d6b3a2"), green: lin("#b9c4ac"), blue: lin("#aab7c0"), grey: lin("#b9b9b4"), stone: lin("#8f8c86"), anthracite: lin("#55585b"), terracotta: lin("#b3735a") };
export const FRAME = { white: [0.9, 0.9, 0.87], brown: lin("#6a4830"), grey: lin("#9aa0a2"), anthracite: lin("#43484c"), green: lin("#47604f"), red: lin("#743029"), blue: lin("#3f566c") };
export const TIMBER = { oxblood: lin("#7b3834"), red: lin("#93443a"), brown: lin("#5f4633"), black: lin("#3f3630"), grey: lin("#85837d") };
const names = { white: ["Weiß", "White"], cream: ["Creme", "Cream"], yellow: ["Gelb", "Yellow"], sand: ["Sand", "Sand"], ochre: ["Ocker", "Ochre"], rose: ["Altrosa", "Rose"], green: ["Graugrün", "Grey green"], blue: ["Graublau", "Grey blue"], grey: ["Hellgrau", "Light grey"], stone: ["Steingrau", "Stone grey"], anthracite: ["Anthrazit", "Anthracite"], terracotta: ["Ziegelrot", "Terracotta"], brown: ["Braun", "Brown"], red: ["Rot", "Red"], oxblood: ["Ochsenblut", "Oxblood"], black: ["Schwarzbraun", "Black brown"] };
const shades = (def, de, en, table) => pick(def, de, en, Object.keys(table).map((k) => [k, ...names[k]]));
const SIDE = (def, de, en) => pick(def, de, en, [["windows", "mit Fenstern", "windows"], ["few", "wenige Fenster", "few windows"], ["fewAbove", "wenige, erst ab dem ersten Stock", "few, from the first floor up"], ["above", "Fenster erst ab dem ersten Stock", "windows from the first floor up"], ["plain", "ohne Fenster", "no windows"], ["closed", "zugebaut", "covered"]]);
/** One surface all around: a strip on the outline. */
const wall = (material, color, uv, profile, { when, ...more } = {}) => ({ type: "strip", on: "outline", material, color, uv, step: 1000, smooth: false, profile, ...(when ? { when } : {}), ...more });
/** The same with sharp corners: one strip for each side. For surfaces that lie in the wall. */
const face = (material, color, uv, profile, { when, ...more } = {}) => ({ type: "along", on: "outline", spacing: 1000, ...(when ? { when } : {}), between: { type: "strip", material, color, uv, step: 1000, smooth: false, profile, ...more } });
const PL = [3, 3], ONE = [1, 1, 1];
const MAT = { plaster: ["plasterSide", "plasterSide", PL, PL], clinker: ["brickSide", "brick", [1.5, 2], [2, 1.5]], slate: ["slateWallSide", "slateWall", PL, PL], wood: ["ladenDielen", "ladenDielen", [2, 2], [2, 2]], stone: ["rubbleSide", "rubble", [2.6, 2.6], [2.6, 2.6]] };

export const pieces = {
  ...Object.fromEntries([0, 1, 2, 3].flatMap((v) => [["w" + v, v], ["w" + v + "d", v + 4]]).map(([n, v]) => [n, P("vkWindowC", [1.1, 1.4, 0.1], "x", { variant: v }, wide(0.25, 4))])), ...Object.fromEntries([0, 1, 2].flatMap((v) => [["b" + v, v], ["b" + v + "d", v + 3]]).map(([n, v]) => [n, P("vkWideC", [2.2, 1.4, 0.1], "x", { variant: v }, wide(0.25, 4))])),
  door0: P("vkDoorC", [1.2, 2.3, 0.14], "y", { variant: 0 }, wide(0.4, 3)), door1: P("vkDoorC", [1.2, 2.3, 0.14], "y", { variant: 1 }, wide(0.4, 3)), garage: P("vkGarage", [2.5, 2.2, 0.1], "x", undefined, wide(0.3, 3)),
  balcony0: P("vkBalconyC", [3, 1.15, 1.3], "x", { variant: 0 }, wide(0.3, 4)), balcony1: P("vkBalconyC", [3, 1.15, 1.3], "x", { variant: 1 }, wide(0.3, 3)), shop: P("vkShop", [2.4, 2.8, 0.3], "x", { variant: 0 }, wide(0.2, 4)), glass: P("vkShop", [2.4, 2.8, 0.3], "x", { variant: 1 }, wide(0.2, 4)), ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((v) => ["goods" + v, P("vkAuslageB", [2.4, 2.8, 0.1], "x", { variant: v }, wide(0.2, 4))])), pane: P("vkScheibeB", [2.4, 2.8, 0.02], "x", undefined, wide(0.2, 9)),
  ...Object.fromEntries([0, 1].flatMap((v) => [["awning" + v, P("vkMarkise", [2.4, 0.8, 1.1], "x", { variant: v }, wide(0.3, 4))], ["sign" + v, P("vkAusleger", [0.068, v ? 0.78 : 0.7, 0.9], "y", { variant: v })]])), bar: P("vkLeisteLang", [6, 0.18, 0.14], "x", { variant: 1 }, { length: [0.1, 10], height: [0.3, 4], width: [0.3, 8] }),
  beam: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }, { length: [0.1, 10], height: [0.2, 9], width: [0.2, 10] }),
};
export const roofPieces = { dormer0: P("vkDormer", [1.5, 1.9, 2], "y", { variant: 0 }, wide(0.2, 6)), dormer1: P("vkDormer", [1.5, 1.9, 2], "y", { variant: 1 }, wide(0.2, 6)), skylight: P("vkSkylightC", [0.9, 1.3, 0.08], "y", undefined, wide(0.4, 3)) };
/** A window, one of the four by chance. y, w, h are expressions. */
const window = (id, set, y, w, h, when = "1") => group(...["", "d"].map((dark) => ({ type: "choice", when: `(${when}) && trim ${dark ? "==" : "!="} 'anthracite'`, id: id + dark, options: set.map(([name, weight]) => ({ weight, node: part(name + dark, { length: w, height: h, width: 0.05, ...(dark ? {} : { tint: C("c") }), offset: [0, y, 0.02] }) })) })));
const SMALL = [["w0", 4], ["w1", 4], ["w2", 1]], ONEPANE = [["w3", 4], ["w2", 1]], BAND = [["b0", 3], ["b1", 3], ["b2", 2]];

/** Chimney on the ridge: a small box with a cap. */
const chimney = { type: "group", when: "chimney && rise > 0.8", offset: ["ridgeZ ? 0 : length * (rand(2) - 0.5) * 0.5", "height - 0.9", "ridgeZ ? width * (rand(2) - 0.5) * 0.5 : 0"], children: [{ type: "along", spacing: 1000, margin: ["length / 2 - 0.3", "length / 2 - 0.3"], height: 1.8, width: 0.5, between: group(face("plasterSide", [0.23, 0.23, 0.24], PL, [[0, "height"], [0, 0]]), part("beam", { length: 0.72, height: 0.09, width: 0.62, offset: [0, "height", 0], tint: [0.3, 0.3, 0.3] })) }] };
/** Roof covering of every form. */
const COVER = { slate: ["slate", [2.4, 2.4], ONE], dark: ["tiles", [2.4, 2.7], [0.42, 0.55, 0.68]], brown: ["tiles", [2.4, 2.7], [0.62, 0.66, 0.68]], red: ["tiles", [2.4, 2.7], ONE] };
const roofs = (forms) => forms.flatMap(([style, axis, when]) => [["slate", "covering == 'slate'", ONE, [2.4, 2.4]], ["tiles", "covering != 'slate'", ["tr", "tg", "tb"], [2.4, 2.7]]].map(([material, w, color, uv]) => ({ type: "roof", style, when: `${when} && ${w}`, pitch: "pitch", base: "ev", overhang: ["ohG", "ohE"], ...(axis ? { ridgeAxis: axis } : {}), surface: { material, color, uv, thickness: 0.12 }, ...(style === "shed" ? {} : { slope: part("bar", { when: "ohE > 0.02", length: "length", height: 0.1, width: 0.12, offset: [0, -0.1, -0.05], tint: [0.34, 0.36, 0.38] }) }) })));
/** An upright piece of wall of any outline on one side of a box, as a slice 3 cm thick. A strip through the whole house would lie right under the roof and shine through it from far away. */
export const slice = (side, material, color, uv, profile, when) => ({ type: "along", on: side, when, spacing: 1000, width: 0.03, between: { type: "strip", on: "left", offset: ["length / 2", 0, -0.015], material, color, uv, step: 1000, smooth: false, caps: true, profile } });
/** The upright triangles under a saddle roof. */
const gables = (mats) => mats.flatMap(([m, when, color]) => [["ridgeZ", ["front", "back"]], ["!ridgeZ", ["left", "right"]]].flatMap(([turn, on]) => on.map((side) => slice(side, MAT[m][1], color, MAT[m][3], [["-half", "ev - 0.01"], [0, "ev + rise - 0.03"], ["half", "ev - 0.01"]], `saddle && ${turn} && ${when}`))));
/** Something on both gables, in a box whose length is the gable and whose height is its rise. `seg` is the side: 0 front, 1 right, 2 back, 3 left. */
const onGables = (when, ...children) => ({ type: "repeat", id: "gables", when: `saddle && rise > 2.4 && (${when})`, count: 2, step: [0, 0, 0], node: { type: "group", vars: { seg: "ridgeZ ? index * 2 : 1 + index * 2", out: "ridgeZ ? width / 2 : length / 2", turn: "ridgeZ ? index * 180 : 90 + index * 180", kd: "seg == 0 ? s0 : seg == 1 ? s1 : seg == 2 ? s2 : s3" }, when: "kd >= 2", rotate: [0, "turn", 0], children: [{ type: "group", offset: [0, "ev", "out"], children }] } });
const gableWindows = (set, w, h) => onGables("1", { type: "repeat", count: "floor((rise - 0.5) / 2.5)", center: false, step: [0, 2.5, 0], node: { type: "group", vars: { lv: "index", hw: `half * (1 - (index * 2.5 + 0.75 + ${h}) / rise)`, gn: "max(hw > 0.6 ? 1 : 0, floor((2 * hw - 0.2) / max(1.35, bay)))" }, children: [{ type: "repeat", id: "gw", count: "gn", when: "gn > 0", step: ["max(1.35, bay)", 0, 0], node: window("gableWindow", set, 0.7, w, h) }] } });
/** Dormers and roof windows on both slopes of a saddle or hipped roof. */
const upstairs = { type: "repeat", id: "slopes", when: "(dormers > 0 || skylights > 0) && rise > 2.4 && saddle", count: 2, step: [0, 0, 0], node: { type: "group", vars: { run: "ridgeZ ? width : length", sl: "index" }, rotate: [0, "index * 180 + (ridgeZ ? 90 : 0)", 0], children: [
  { type: "repeat", when: "dormers > 0", count: "min(dormers, floor(run / 2.2))", step: ["run / max(1, min(dormers, floor(run / 2.2)))", 0, 0], node: { type: "group", vars: { dh: "min(1.9, (half - 0.55) * tan(pitch) - 0.95)", dz: "(dh + 0.06) / tan(pitch)" }, when: "dh >= 1.3", offset: [0, "ev + 0.55 * tan(pitch)", "half - 0.55"], children: [
    { type: "group", vars: { dark: "walls == 'slate' || covering != 'red'" }, children: ["dormer0", "dormer1"].map((d, i) => part(d, { when: `pitch >= 38 == ${1 - i}`, length: 1.5, height: "dh", width: "dz", offset: [0, 0, "-dz / 2"], tint: ["0.13", "0.14", "0.16"] })) },
    part("w0", { length: 0.95, height: "dh * 0.58", offset: [0, "dh * 0.068", -0.05], tint: C("c") }) ] } },
  { type: "repeat", when: "skylights > 0", count: "min(skylights, floor(run / 2.2))", step: ["run / max(1, min(skylights, floor(run / 2.2)))", 0, 0], offset: ["dormers > 0 ? 1.1 : 0", "ev + rise * 0.42", "half * 0.58"], node: part("skylight", { rotate: ["pitch - 90", 0, 0], offset: [0, 0, 0.13] }) } ] } };
const s123 = Object.fromEntries([0, 1, 2, 3].map((i) => ["s" + i, `side${i} == 'windows' || side${i} == 'few' ? 2 : side${i} == 'above' || side${i} == 'fewAbove' ? 3 : side${i} == 'plain' ? 1 : 0`]));
const s4 = Object.fromEntries([0, 1, 2, 3].map((i) => ["f" + i, `side${i} == 'few' || side${i} == 'fewAbove'`])), FEW = "sg == 0 ? f0 : sg == 1 ? f1 : sg == 2 ? f2 : f3";
/** Is this the field of a window? n windows in nb fields, evenly spread. */
const HIT = "ix == round((floor(ix * n / nb) + 0.5) * nb / n - 0.5)";
/** How much of a side a neighbour hides, and from which storey on a side above a low neighbour has windows. */
const FREE = (de, en) => num(-1, 1, 0.01, 0, `Zugebaut ${de} (minus: rechts, plus: links)`, `Covered ${en} (minus: on the right, plus: on the left)`);
const covered = { free0: FREE("vorn", "in front"), free1: FREE("rechts", "on the right"), free2: FREE("hinten", "at the back"), free3: FREE("links", "on the left") }, above = num(1, 8, 1, 1, "„Erst darüber“ beginnt ab Geschoss", "Above a neighbour: windows from storey", "");
const FR = "sg == 0 ? free0 : sg == 1 ? free1 : sg == 2 ? free2 : free3";
/** Fields a neighbour hides drop out: i0 is the first free field, nf the number of free ones. */
const free = { fr: FR, i0: "ceil(max(0, fr) * nb - 0.35)", nf: "max(0, floor((1 - abs(min(0, fr))) * nb + 0.35) - i0)" }, /* the program counts the fields on around the corners */ START = { nx: "max(1, round(LX / bay))", nz: "max(1, round(WX / bay))", ia: "ix - (sg == 0 ? 0 : sg == 1 ? nx : sg == 2 ? nx + nz : 2 * nx + nz)", jx: "ia - i0" }, INSIDE = "jx >= 0 && jx < nf", HITF = "jx == round((floor(jx * n / nf) + 0.5) * nf / n - 0.5)";
const axis = num(1.2, 8, 0.05, 2.7, "Abstand der Fensterachsen", "Distance of the window axes", "m");
const sides = { side0: SIDE("windows", "Vorderseite", "Front"), side1: SIDE("windows", "Rechte Seite", "Right side"), side2: SIDE("windows", "Rückseite", "Back"), side3: SIDE("windows", "Linke Seite", "Left side") };
const tile = { tr: "covering == 'dark' ? 0.36 : covering == 'brown' ? 0.6 : 1", tg: "covering == 'dark' ? 0.75 : covering == 'brown' ? 0.85 : 1", tb: "covering == 'dark' ? 1.1 : covering == 'brown' ? 0.9 : 1" };
const covering = pick("slate", "Deckung", "Covering", [["slate", "Schiefer", "Slate"], ["dark", "Ziegel, dunkel", "Tiles, dark"], ["brown", "Ziegel, braun", "Tiles, brown"], ["red", "Ziegel, rot", "Tiles, red"]]);
/** What a shop shows, by chance: 0 shelves, 1 clothes, 2 baskets, 3 a poster and plants, 9 plain glass. */
const SHOP = "floor(rand(21) * 4)";
export const AWNING = pick("none", "Markise am Laden", "Awning of the shop", [["none", "keine", "none"], ["plain", "einfarbig", "Plain"], ["striped", "gestreift", "Striped"]]);
/** A row of shop windows along one side, with a board above, a sign and an awning. */
export const shopFront = (when, len = "length") => ({ type: "group", when, vars: { gh: "g - 0.55", sk: SHOP }, children: [
  { type: "along", spacing: 2.3, margin: [0.15, 0.15], height: "g", between: { type: "group", vars: { ix: "index", show: "ix == shopDoor ? 2 : sk == 0 ? (ix % 4 == 2 ? 5 : ix % 4 == 3 ? 2 : 0) : sk == 1 ? (ix % 4 == 1 ? 4 : ix % 4 == 3 ? 2 : 1) : sk == 2 ? (ix % 3 == 2 ? 2 : 3) : (ix % 4 == 0 ? 5 : ix % 4 == 1 ? 0 : 2)" }, children: [
    part("shop", { when: "ix != shopDoor", length: "length", height: "gh", width: 0.16, offset: [0, 0, 0.08], tint: C("u") }), part("glass", { when: "ix == shopDoor", length: "length", height: "gh", width: 0.14, offset: [0, 0, 0.07], tint: C("u") }),
    ...[0, 1, 2, 3, 4, 5].map((v) => part("goods" + v, { when: `sk < 9 && show == ${v}`, length: "length - 0.1", height: "gh - 0.06", width: 0.05, offset: [0, 0, 0.075] })), part("pane", { when: "sk == 9", length: "length - 0.1", height: "gh - 0.06", offset: [0, 0, 0.075] }) ] } },
  part("beam", { tile: true, length: "length - 0.1", height: 0.5, width: 0.22, offset: [0, "g - 0.55", 0.1], tint: C("u") }),
  part("beam", { tile: true, length: "length", height: 0.07, width: 0.34, offset: [0, "g - 0.05", 0.15], tint: C("u") }),
  ...["plain", "striped"].map((a, i) => ({ type: "group", when: `aw == ${i + 1}`, vars: { ah: "clamp(g - 2.1, 0.45, 0.8)" }, children: [part("awning" + i, { tile: true, length: "length - 0.3", height: "ah", width: 1.1, offset: [0, "g - 0.06 - ah", 0.72], tint: ["0.1 + ur * 0.95", "0.1 + ug * 0.95", "0.1 + ub * 0.95"] })] })),
  ...[0, 1].map((v) => part("sign" + v, { when: `aw != 0 && floor(rand(22) * 2) == ${v}`, offset: ["length / 2 - 0.3", "g + 0.12", 0.47], tint: C("u") })),
] });

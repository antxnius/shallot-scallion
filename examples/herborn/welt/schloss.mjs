// The castle of Herborn on its built base, with the approach, and the Stockhaus. Six general kits, no kit of its own for the castle.
import { lin, num, pick, P, colour } from "./stadthaus.mjs"; import { TRIM2 } from "./altstadt.mjs";
const R = (v) => Math.round(v * 100) / 100, yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def }), C = (v, k = 1) => ["r", "g", "b"].map((c) => (k === 1 ? v + c : `${v}${c} * ${k}`)), wide = (a, b) => ({ length: [a, b], height: [a, b], width: [a, b] });
/** Stone of the walls and of the frames around windows and gates. */
// surfaces/castleStone.jpg (made by surfaces-schloss.py) is warm by itself, the tones below are laid over it.
const PICTURE = "castleStone", U = 3.2;
const STONE = { ochre: [0.93, 0.94, 0.97], warm: [0.86, 0.9, 0.96], grey: [0.62, 0.8, 1.2], dark: [0.5, 0.56, 0.7], light: [1.15, 1.25, 1.45] };
const FRAME = { grey: lin("#d3d0c5"), sandstone: lin("#a8705c"), sand: lin("#c2ad8a"), slate: lin("#5d6267") };
const keys = (o, names) => Object.keys(o).map((k) => [k, ...(names[k] ?? [k, k])]);
const stonePick = (def) => pick(def, "Ton des Steins", "Tone of the stone", keys(STONE, { ochre: ["Ocker", "Ochre"], warm: ["Warm", "Warm"], grey: ["Grau", "Grey"], dark: ["Dunkel", "Dark"], light: ["Hell", "Light"] }));
const wallPick = (def) => pick(def, "Wand", "Wall", [["rubble", "Bruchstein", "Rubble"], ["ashlar", "Quader", "Ashlar"], ["slate", "Schiefer", "Slate"], ["plaster", "Putz", "Plaster"]]);
const framePick = (def) => pick(def, "Gewände der Fenster", "Window surrounds", [["none", "keines", "none"], ["grey", "Grau", "Grey"], ["sandstone", "Roter Sandstein", "Red sandstone"], ["sand", "Sandstein", "Sandstone"], ["slate", "Dunkel", "Dark"]]);
const FRAMES = { none: [1, 1, 1], ...FRAME }, UV = { rubble: [U, U], ashlar: [2.4, 2.4], slate: [3, 3], plaster: [3, 3] }, PIC = { rubble: PICTURE, ashlar: "ashlar", slate: "slateWall", plaster: "plaster" };
/** One strip for each kind of wall; side: the picture stands upright on it. */
const walls = (make, side = "Side") => Object.keys(PIC).map((k) => make({ when: `wall == '${k}'`, material: PIC[k] + side, color: k === "slate" ? [0.95, 0.95, 0.95] : C("s"), uv: UV[k] }));
const around = (strip, more = {}) => ({ type: "along", on: "outline", spacing: 1000, ...more, between: { type: "strip", step: 1000, smooth: false, ...strip } });
const windowParts = { win0: P("rwFar", [1, 1.5, 0.1], "x", { variant: 0 }, wide(0.3, 3)), win1: P("rwFar", [1, 1.5, 0.1], "x", { variant: 1 }, wide(0.3, 3)), surround: P("csSurround", [1.3, 1.8, 0.16], "x", undefined, wide(0.3, 3)) };
/** A window with its stone surround, standing on y = 0 of the box. */
const windowAt = (w, h) => [{ type: "choice", options: [["win0", 2], ["win1", 1]].map(([p, weight]) => ({ weight, node: { type: "part", part: p, length: w, height: h, width: 0.06, tint: C("c"), offset: [0, 0, 0.022] } })) }, { type: "part", when: "frame != 'none'", part: "surround", length: `${w} * 1.3`, height: `${h} * 1.2`, offset: [0, `-${h} * 0.1`, 0], tint: C("f") }];
const GREY = [0.3, 0.32, 0.33];

// ---- a long stone building with a steep slate roof -------------------------------------------------
/** keep: metres at the left and right end of the side (seen from outside) where something is built against it. */
const side = (on, rows, gap, keep) => ({ type: "along", id: "w_" + on, when: `${rows} > 0`, on, spacing: gap, margin: keep, post: { type: "group", children: [] }, between: { type: "repeat", id: "r_" + on, count: rows, center: false, step: [0, "storey", 0], offset: [0, "sill", 0], node: { type: "group", children: windowAt("ww", "wh") } } });
const SLATE = { material: "slate", color: [1, 1, 1], uv: [4, 4], thickness: 0.14 };
/** The part of the box between the hipped ends. */
const between = (when, a, b, node) => ({ type: "along", when, spacing: 1000, margin: [a, b], post: { type: "group", children: [] }, between: node });
export const range = {
  id: "stone-range", version: "0.1.0", name: { en: "Stone building", de: "Steinbau" }, shape: "spot", tags: ["castle", "house", "town"], defaultSize: [18, 16, 10],
  description: { en: "A long stone building with a steep slate roof, for castles, granaries and old schools. Each end has a gable or a hip. The height is the ridge.", de: "Ein langer Steinbau mit steilem Schieferdach, für Burgen, Speicher und alte Schulen. Jedes Ende hat Giebel oder Walm. Die Höhe ist die Firsthöhe." },
  params: { wall: wallPick("rubble"), stone: stonePick("ochre"), frame: framePick("grey"), trim: pick("white", "Farbe der Fenster", "Window colour", Object.keys(TRIM2).map((k) => [k, k, k])),
    pitch: num(5, 70, 1, 55, "Dachneigung", "Roof pitch", "°"), roof: pick("double", "Dach", "Roof", [["double", "Satteldach", "Two slopes"], ["shed", "Pultdach, vorn niedrig", "One slope, low in front"], ["none", "Ohne Dach", "No roof"]]),
    left: pick("gable", "Linkes Ende", "Left end", [["gable", "Giebel", "Gable"], ["hip", "Walm", "Hip"]]), right: pick("gable", "Rechtes Ende", "Right end", [["gable", "Giebel", "Gable"], ["hip", "Walm", "Hip"]]), slated: yes(false, "Giebel verschiefert", "Slated gables"), overhang: num(0, 0.8, 0.05, 0.3, "Dachüberstand", "Overhang", "m"),
    sill: num(0.5, 14, 0.1, 1.2, "Unterste Fenster ab", "Lowest windows from", "m"), storey: num(2.2, 6, 0.1, 3.4, "Geschosshöhe", "Storey height", "m"), ww: num(0.4, 2.4, 0.05, 1.05, "Fensterbreite", "Window width", "m"), wh: num(0.5, 3, 0.05, 1.55, "Fensterhöhe", "Window height", "m"),
    rowsFront: num(0, 6, 1, 3, "Fensterreihen vorn", "Window rows, front"), rowsBack: num(0, 6, 1, 3, "Fensterreihen hinten", "Window rows, back"), rowsLeft: num(0, 6, 1, 0, "Fensterreihen links", "Window rows, left"), rowsRight: num(0, 6, 1, 0, "Fensterreihen rechts", "Window rows, right"),
    gapFront: num(1, 9, 0.1, 3, "Fensterabstand vorn", "Window spacing, front", "m"), gapBack: num(1, 9, 0.1, 3, "Fensterabstand hinten", "Window spacing, back", "m"), gapSides: num(1, 9, 0.1, 3, "Fensterabstand an den Enden", "Window spacing, ends", "m"),
    ...Object.fromEntries([["fromFront", "vorn links", "front left"], ["toFront", "vorn rechts", "front right"], ["fromBack", "hinten links", "back left"], ["toBack", "hinten rechts", "back right"]].map(([k, de, en]) => [k, num(0, 20, 0.1, 0, `Zugebaut ${de}`, `Covered, ${en}`, "m")])), keepSides: num(-20, 20, 0.1, 0, "Zugebaut an den Enden (plus: vorderer Teil, minus: hinterer)", "Covered at the ends (plus: front part, minus: back part)", "m"),
    dormersFront: num(0, 8, 1, 2, "Gauben vorn", "Dormers, front"), dormersBack: num(0, 8, 1, 2, "Gauben hinten", "Dormers, back"), dormerAt: num(0.05, 0.9, 0.05, 0.2, "Höhe der Gauben im Dach", "Dormers up the slope"),
    chimney: pick("none", "Schornstein", "Chimney", [["none", "keiner", "none"], ["slate", "Verschiefert", "Slated"], ["castle", "Mit Zinnen", "With battlements"]]), chimneyAt: num(0, 1, 0.05, 0.3, "Platz des Schornsteins", "Place of the chimney"), door: pick("none", "Tür", "Door", [["none", "keine", "none"], ["front", "vorn", "front"], ["back", "hinten", "back"]]) },
  parts: { ...windowParts, gutter: P("townBeam", [2, 0.18, 0.14], "x", { variant: 0 }), pipe: P("townPost", [0.18, 2, 0.14], "y", { variant: 0 }), dormer: P("csDormer", [1.3, 1.5, 1.8], "x", undefined, wide(0.5, 2)), door: P("townDoor", [1, 2.1, 0.12], "x", { variant: 0 }, wide(0.5, 2)) },
  root: { type: "group", vars: { a: "width / 2", tp: "tan(pitch)", fall: "roof == 'none' ? 0 : roof == 'shed' ? width * tp : a * tp", ev: "max(1, height - fall)", hl: "roof == 'double' && left == 'hip' ? min(a, length / 2) : 0", hr: "roof == 'double' && right == 'hip' ? min(a, length / 2) : 0", ...colour("s", "stone", STONE), ...colour("f", "frame", FRAMES), ...colour("c", "trim", TRIM2) }, collider: { size: ["length", "ev", "width"], offset: [0, 0, 0] }, children: [
    ...walls((w) => around({ material: w.material, color: w.color, uv: w.uv, profile: [[0, "ev"], [0, 0]] }, { when: w.when })),
    // Gables: one solid body under the roof, as long as the ridge.
    between("roof == 'double'", "hl", "hr", { type: "group", children: [{ type: "strip", when: "slated || wall == 'slate'", material: "slateWall", color: [0.95, 0.95, 0.95], uv: [3, 3], step: 1000, smooth: false, caps: true, profile: [["-a", "ev"], [0, "height - 0.06"], ["a", "ev"]] }, ...["rubble", "ashlar", "plaster"].map((k) => ({ type: "strip", when: `!slated && wall == '${k}'`, material: PIC[k], color: C("s"), uv: UV[k], step: 1000, smooth: false, caps: true, profile: [["-a", "ev"], [0, "height - 0.06"], ["a", "ev"]] })), { type: "roof", style: "gable", ridgeAxis: "x", pitch: "pitch", base: "ev", overhang: ["hl + hr > 0 ? 0 : min(overhang, 0.15)", "overhang"], surface: SLATE }] }),
    ...["hl", "hr"].map((h, i) => between(`${h} > 0`, i ? `length - 2 * ${h}` : 0, i ? 0 : `length - 2 * ${h}`, { type: "roof", style: "hip", pitch: "pitch", base: "ev - 0.012", overhang: [0, "overhang"], surface: SLATE })),
    { type: "strip", when: "roof == 'shed'", on: "base", material: "slateSide", color: [1, 1, 1], uv: [4, 4], step: 1000, smooth: false, caps: true, profile: [["-a", "ev"], ["-a", "height"], ["a + overhang", "ev - overhang * tp + 0.1"], ["a + overhang", "ev - overhang * tp"], ["a", "ev"], ["-a", "ev"]] },
    { type: "fill", when: "roof == 'none'", material: "slate", uv: [4, 4], offset: [0, "ev", 0] },
    ...[["front", "rowsFront", "gapFront", ["fromFront", "toFront"]], ["back", "rowsBack", "gapBack", ["fromBack", "toBack"]], ["left", "rowsLeft", "gapSides", ["max(0, -keepSides)", "max(0, keepSides)"]], ["right", "rowsRight", "gapSides", ["max(0, keepSides)", "max(0, -keepSides)"]]].map((q) => side(...q)),
    { type: "repeat", id: "eaves", when: "roof == 'double' && overhang > 0.05", count: 2, step: [0, 0, "width + 2 * overhang + 0.08"], node: { type: "part", part: "gutter", tile: true, length: "length", height: 0.13, width: 0.14, offset: [0, "ev - overhang * tp - 0.04", 0], tint: GREY } },
    ...[["front", "dormersFront", 0], ["back", "dormersBack", 180]].map(([s, n, turn]) => ({ type: "group", when: `${n} > 0 && roof == 'double'`, rotate: [0, turn, 0], children: [{ type: "repeat", id: "d_" + s, count: n, step: [`(length - hl - hr) / ${n}`, 0, 0], offset: [turn ? "(hr - hl) / 2" : "(hl - hr) / 2", `ev + fall * dormerAt`, "a * (1 - dormerAt) - 0.15"], node: { type: "part", part: "dormer" } }] })),
    { type: "group", when: "chimney != 'none'", offset: ["length * (chimneyAt - 0.5)", "height - 1.6", 0], vars: { cw: "chimney == 'castle' ? 1.5 : 1", ch: "chimney == 'castle' ? 4 : 2.6" }, children: [{ type: "along", spacing: 1000, margin: ["(length - cw) / 2", "(length - cw) / 2"], height: "ch", width: "cw", post: { type: "group", children: [] }, between: { type: "group", children: [
      around({ material: "slateWallSide", color: [0.9, 0.9, 0.9], uv: [3, 3], profile: [[0.1, "height"], [0.1, "height - 0.12"], [0, "height - 0.13"], [0, 0]] }, { when: "chimney == 'slate'" }), around({ material: PICTURE + "Side", color: C("s"), uv: [U, U], profile: [[0.16, "height"], [0.16, "height - 0.75"], [0, "height - 1"], [0, 0]] }, { when: "chimney == 'castle'" }),
      { type: "strip", material: "slate", color: [0.25, 0.25, 0.25], uv: [4, 4], step: 1000, width: "cw + 0.32", offset: [0, "height - 0.02", 0] },
      { type: "repeat", when: "chimney == 'castle'", id: "merlons", count: 2, step: [0, 0, "cw - 0.08"], node: { type: "repeat", id: "merlon", count: 3, step: ["cw / 2 - 0.04", 0, 0], offset: [0, "height - 0.03", 0], node: { type: "along", spacing: 1000, margin: ["(length - 0.4) / 2", "(length - 0.4) / 2"], width: 0.4, post: { type: "group", children: [] }, between: { type: "group", children: [around({ material: PICTURE + "Side", color: C("s"), uv: [U, U], profile: [[0, 0.5], [0, 0]] }), { type: "strip", material: PICTURE, color: C("s", 0.9), uv: [U, U], step: 1000, width: 0.4, offset: [0, 0.5, 0] }] } } } }] } }] },
    { type: "group", when: "door != 'none'", rotate: [0, "door == 'back' ? 180 : 0", 0], children: [{ type: "part", part: "door", length: 1.3, height: 2.5, offset: [0, 0, "width / 2 + 0.04"], tint: lin("#4c3a2c") }, { type: "part", part: "surround", length: 1.66, height: 2.9, offset: [0, -0.25, "width / 2 + 0.05"], tint: C("f") }] },
  ] } };

// ---- a tower drawn as a ring -----------------------------------------------------------------------
export const tower = {
  id: "drawn-tower", version: "0.1.0", name: { en: "Tower along a ring", de: "Turm auf gezeichnetem Grundriss" }, shape: "line", tags: ["castle", "tower", "town"],
  description: { en: "Draw a closed ring against the clock: a round tower, a corner turret or a bay. The pointed roof meets above the middle, so give the radius of the ring. A little taller than wide looks right.", de: "Einen geschlossenen Ring gegen den Uhrzeiger zeichnen: runder Turm, Ecktürmchen oder Erker. Das spitze Dach trifft sich über der Mitte, dafür den Radius des Rings angeben." },
  params: { radius: num(0.4, 8, 0.01, 2.5, "Radius des Rings", "Radius of the ring", "m"), wall: wallPick("rubble"), stone: stonePick("ochre"), frame: framePick("grey"), trim: pick("white", "Farbe der Fenster", "Window colour", Object.keys(TRIM2).map((k) => [k, k, k])),
    foot: num(0, 40, 0.1, 0, "Beginnt in Höhe", "Starts at height", "m"), eaves: num(1, 45, 0.1, 18, "Höhe der Traufe", "Height of the eaves", "m"), cone: num(0, 20, 0.1, 7, "Höhe des Dachs", "Height of the roof", "m"), brim: num(0, 1, 0.05, 0.3, "Dachüberstand", "Overhang", "m"), flare: num(0, 0.5, 0.05, 0.12, "Schwung am Dachfuß", "Curve at the foot of the roof"),
    crown: num(0, 6, 0.1, 2.3, "Höhe des Wehrgangs", "Height of the wall walk", "m"), out: num(0, 0.6, 0.02, 0.22, "Wehrgang steht vor", "Wall walk stands out", "m"), frieze: yes(true, "Rundbogenfries", "Arched frieze"), slits: num(0, 12, 1, 4, "Luken im Wehrgang", "Openings of the wall walk"),
    windows: num(0, 12, 1, 4, "Fenster ringsum", "Windows around"), floors: num(0, 8, 1, 3, "Fensterreihen", "Window floors"), sill: num(0.3, 30, 0.1, 5, "Unterste Fenster ab", "Lowest windows from", "m"), storey: num(2, 8, 0.1, 3.5, "Geschosshöhe", "Storey height", "m"), ww: num(0.3, 1.6, 0.05, 0.75, "Fensterbreite", "Window width", "m"), wh: num(0.4, 2.4, 0.05, 1.3, "Fensterhöhe", "Window height", "m"), finial: yes(true, "Spitze", "Finial"), spread: num(0, 1, 0.01, 0, "Sockel breiter um", "Foot wider by", "m") },
  parts: { ...windowParts, arch: P("csArch", [0.6, 0.55, 0.26], "x", undefined, wide(0.3, 3)), finial: P("csFinial", [0.34, 1.5, 0.34], "y", undefined, wide(0.3, 3)) },
  root: { type: "group", vars: { ledge: "eaves - crown", o: "crown > 0 ? out : 0", b: "brim + o", ur: `length / max(1, round(length / ${U}))`, us: "length / max(1, round(length / 3.6))", ...colour("s", "stone", STONE), ...colour("f", "frame", FRAMES), ...colour("c", "trim", TRIM2) }, children: [
    ...walls((w) => ({ type: "strip", when: w.when, material: w.material, color: w.color, uv: [w.uv[0], "ur"], step: 1000, smooth: false, profile: [[0, "ledge"], [0, "max(foot, foot + (ledge - foot) * 0.3)"], ["spread", "foot"]] })),
    ...walls((w) => ({ type: "strip", when: `(${w.when}) && crown > 0`, material: w.material, color: w.color, uv: [w.uv[0], "ur"], step: 1000, smooth: false, profile: [["out", "eaves"], ["out", "ledge"], [0, "ledge - (frieze ? 0.02 : 0.3)"]] })),
    { type: "along", id: "frieze", when: "frieze && crown > 0", spacing: 0.62, post: { type: "group", children: [] }, between: { type: "part", part: "arch", length: "length * (1 + out / radius)", width: "out + 0.06", height: 0.5, offset: [0, "ledge - 0.5", "(out + 0.06) / 2 - 0.04"], tint: ["sr * 0.6", "sg * 0.46", "sb * 0.3"] } },
    { type: "strip", when: "cone > 0", material: "slateSide", color: [1, 1, 1], uv: [3.6, "us"], step: 1000, smooth: false, profile: [["-radius + 0.02", "eaves + cone"], ["-radius * 0.5", "eaves + cone * (0.5 - flare * 0.4)"], ["-radius * 0.12", "eaves + cone * 0.12 * (1 - flare)"], ["b", "eaves - 0.12"]] },
    { type: "strip", when: "cone > 0", material: "slateSide", color: [0.45, 0.45, 0.45], uv: [3.6, 3.6], step: 1000, smooth: false, profile: [["b", "eaves - 0.12"], ["b", "eaves - 0.22"], [0, "eaves - 0.1"]] },
    { type: "strip", when: "cone == 0", material: "slateSide", color: [0.7, 0.7, 0.7], uv: [3.6, 3.6], step: 1000, smooth: false, profile: [["-radius + 0.02", "eaves"], ["o", "eaves"]] },
    { type: "along", id: "panes", when: "windows > 0 && floors > 0", spacing: "length / max(1, windows)", cornerAngle: 90, post: { type: "repeat", id: "up", count: "floors", center: false, step: [0, "storey", 0], offset: [0, "sill", 0], node: { type: "group", children: windowAt("ww", "wh") } } },
    { type: "along", id: "slits", when: "slits > 0 && crown > 0", spacing: "length / max(1, slits)", cornerAngle: 90, post: { type: "part", part: "win0", length: 0.42, height: 0.75, width: 0.06, offset: [0, "eaves - 1.15", "out + 0.022"], tint: C("c") } },
    // The tip stands in the middle: to the left of the line, one radius away.
    { type: "along", id: "tip", when: "finial && cone > 0", spacing: 1000, cornerAngle: 90, post: { type: "part", part: "finial", when: "index == 0", height: "min(1.5, cone * 0.25 + 0.3)", length: "min(0.34, radius * 0.3)", width: "min(0.34, radius * 0.3)", offset: [0, "eaves + cone - 0.12", "-radius"], tint: [0.55, 0.57, 0.58] } },
  ] } };

export const kits = [range, tower];

// ==== Herborn =======================================================================================
/** The castle stands on flat ground inside the town wall, moved by this much from its real place. */
const DX = 45, DZ = -56;
const spot = (kit, name, x, y, z, angle, size, params, seed = 1) => ({ kit, name, seed, shape: { type: "spot", position: [R(x + DX), R(y), R(z + DZ)], angle, size: size.map(R) }, params });
/** A round tower: a closed line of eight points, drawn as a curve. */
const round = (name, x, z, r, params, n = 18, start = 0, seed = 1) => ({ kit: "drawn-tower", name, seed, shape: { type: "line", closed: true, smooth: true, points: Array.from({ length: 8 }, (_, i) => { const a = ((start + i * 45) * Math.PI) / 180; return [R(x + DX + r * Math.cos(a)), 0, R(z + DZ - r * Math.sin(a))]; }) }, params: { radius: R(r), ...params } });

// Ranges. Ridge and eaves are read from the photo 067 and agree with the official ridges. Angle 90: the front looks to the town.
const rooms = { sill: 4.9, storey: 3.5, ww: 1.2, wh: 1.75, stone: "ochre" };
const ranges = [
  spot("stone-range", "Schloss, Mittelbau", -139.4, 0, 118.4, 90, [18, 22.5, 10.6], { ...rooms, pitch: 56, rowsFront: 3, gapFront: 2.9, fromFront: 5.6, toFront: 2.3, rowsBack: 3, gapBack: 3.6, fromBack: 6, dormersFront: 0, dormersBack: 0, chimney: "slate", chimneyAt: 0.72 }, 11),
  spot("stone-range", "Schloss, Nordbau", -141.8, 0, 103.85, 114.1, [13.6, 22, 10], { ...rooms, pitch: 56, rowsFront: 3, gapFront: 4.6, toFront: 2.7, rowsBack: 3, gapBack: 3, toBack: 7.6, rowsRight: 2, gapSides: 4.4, keepSides: 2.5, dormersFront: 1, dormersBack: 2, chimney: "castle", chimneyAt: 0.95 }, 12),
  spot("stone-range", "Schloss, Südbau", -139.1, 0, 132.5, 90, [11.2, 25.9, 11], { ...rooms, pitch: 54, left: "hip", slated: true, rowsFront: 4, gapFront: 9, rowsBack: 4, gapBack: 3.6, rowsLeft: 4, gapSides: 4.2, keepSides: 2.8, dormersFront: 2, dormersBack: 2, dormerAt: 0.15 }, 13),
  // The square projection with its slated upper storey and the slated rows beside it, on both sides of the roof.
  spot("stone-range", "Schloss, Vorbau", -132.8, 0, 123.9, 90, [4.2, 14.3, 3.6], { ...rooms, roof: "none", rowsFront: 0, rowsBack: 0, rowsLeft: 0, rowsRight: 3, gapSides: 3.6, door: "front" }, 14),
  spot("stone-range", "Schloss, Vorbau oben", -134.4, 14.3, 123.9, 0, [7.3, 5.9, 4.6], { wall: "slate", frame: "none", pitch: 52, rowsFront: 0, rowsBack: 0, rowsRight: 1, gapSides: 2, sill: 0.8, ww: 0.95, wh: 1.3, dormersFront: 0, dormersBack: 0 }, 15),
  spot("stone-range", "Schloss, Schieferzeile zur Stadt", -136, 14.4, 118.3, 90, [6.8, 6, 4.2], { wall: "slate", frame: "none", roof: "shed", pitch: 40, rowsFront: 1, rowsBack: 0, gapFront: 3.2, sill: 0.8, ww: 0.95, wh: 1.3, dormersFront: 0, dormersBack: 0 }, 16),
  spot("stone-range", "Schloss, Schieferzeile zum Hof", -142.8, 14.4, 120.9, -90, [11.6, 6, 4.2], { wall: "slate", frame: "none", roof: "shed", pitch: 40, rowsFront: 1, rowsBack: 0, gapFront: 2.3, sill: 0.8, ww: 0.95, wh: 1.3, dormersFront: 0, dormersBack: 0 }, 17),
  spot("stone-range", "Schloss, Hoferker", -147.2, 0, 108.4, -65.9, [3.8, 14.3, 3.6], { ...rooms, roof: "none", rowsFront: 3, gapFront: 3, rowsBack: 0, rowsLeft: 0, dormersFront: 0, dormersBack: 0 }, 18),
  spot("stone-range", "Schloss, Hoferker oben", -145.85, 14.3, 107.8, -155.9, [7, 5.4, 4.3], { wall: "slate", frame: "none", pitch: 52, right: "hip", rowsFront: 1, rowsBack: 1, rowsRight: 1, gapFront: 3.4, gapBack: 3.4, gapSides: 2, sill: 0.8, ww: 0.95, wh: 1.3, dormersFront: 0, dormersBack: 0, overhang: 0.2 }, 19),
  spot("stone-range", "Schloss, Eingang im Hof", -145.8, 0, 119.4, -90, [2.5, 4.4, 2.4], { roof: "shed", pitch: 30, rowsFront: 0, rowsBack: 0, dormersFront: 0, dormersBack: 0, door: "front", frame: "sandstone" }, 20),
  spot("stone-range", "Schloss, Westbau", -151.6, 0, 133, 16.3, [14.6, 11, 6.6], { pitch: 49, left: "hip", rowsFront: 1, gapFront: 4.8, rowsBack: 2, gapBack: 2.9, sill: 1.1, storey: 3.1, ww: 0.9, wh: 1.35, dormersFront: 0, dormersBack: 3, dormerAt: 0.25, frame: "sandstone", stone: "ochre" }, 21),
  spot("stone-range", "Schloss, Anbau", -148.8, 0, 137.5, 16.3, [5, 6.3, 3.6], { roof: "shed", pitch: 34, rowsFront: 1, gapFront: 2.5, rowsBack: 0, sill: 1.2, ww: 0.6, wh: 0.8, dormersFront: 0, dormersBack: 0, stone: "ochre" }, 22),
  spot("stone-range", "Schloss, Sockel des Mittelturms", -133.5, 0, 108.6, 90, [5.6, 1.9, 5.6], { roof: "none", rowsFront: 0, rowsBack: 0, stone: "ochre" }, 23),
];
const NO = { crown: 0, slits: 0, windows: 0, frieze: false };
const S0 = [-133.4, 137.4], M0 = [-133.3, 108.6];
const towers = [
  round("Schloss, Nordturm", -139.7, 95.6, 2.4, { eaves: 19.3, cone: 7.6, crown: 2.5, windows: 6, floors: 3, sill: 5, storey: 3.9, slits: 6 }, 18, 0, 31),
  round("Schloss, Mittelturm", ...M0, 2.55, { eaves: 18.6, cone: 7.2, crown: 2.3, windows: 3, floors: 4, sill: 4.2, storey: 3.3, slits: 6 }, 18, 0, 32),
  round("Schloss, Südturm", ...S0, 2.3, { eaves: 23.2, cone: 7.1, crown: 2, out: 0.24, flare: 0.25, windows: 4, floors: 4, sill: 5, storey: 3.8, slits: 8 }, 16, 340, 33),
  ...[2.05, -2.05].map((d, i) => round("Schloss, Mittelturm, Verstärkung", M0[0] + 1.75, M0[1] + d, 0.95, { ...NO, eaves: 14.8, cone: 1.5, brim: 0.14, finial: false }, 16, 0, 34 + i)),
  ...[0, 90, 180, 270].map((a, i) => round("Schloss, Südturm, Wichhäuschen", S0[0] + 1.95 * Math.cos((a * Math.PI) / 180), S0[1] - 1.95 * Math.sin((a * Math.PI) / 180), 0.64, { ...NO, wall: "slate", foot: 22.9, eaves: 25.7, cone: 2.7, brim: 0.12, flare: 0.05, frame: "none", windows: 4, floors: 1, sill: 24.4, ww: 0.42, wh: 0.95 }, 8, a, 36 + i)),
  round("Schloss, Rundbau im Hof", -146.4, 112.5, 2.6, { ...NO, eaves: 14.3, cone: 0, windows: 5, floors: 3, sill: 4.9, storey: 3.5, ww: 0.8, wh: 1.4 }, 15, 180, 41),
  round("Schloss, Rundbau im Hof oben", -146.4, 112.5, 2.68, { ...NO, wall: "slate", frame: "none", foot: 14.3, eaves: 16.9, cone: 2.6, flare: 0, brim: 0.25, finial: false, windows: 8, floors: 1, sill: 15.1, ww: 0.95, wh: 1.3 }, 16, 30, 42),
];
export const structures = [...ranges, ...towers];

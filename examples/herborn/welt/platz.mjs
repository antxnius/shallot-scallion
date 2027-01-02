// Market square: fountain, lamps, signpost, benches, planters, bicycles, cafe, tree. General kits with sliders.
// The models stand in pack/blender/pieces/real_platz*.py. Front of every piece is +Z.
import { num, pick, P, group } from "./stadthaus.mjs";
const yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def });
const any = (a, b) => ({ length: [a, b], height: [a, b], width: [a, b] });
const V = (mesh, size, axis, variant = 0, tol = any(0.3, 3.5)) => P(mesh, size, axis, { variant }, tol);
const part = (name, more) => ({ type: "part", part: name, ...more });
const W6 = 1 / Math.cos(Math.PI / 6), r3 = (x) => Math.round(x * 1000) / 1000;
/** Three numbers of a colour, chosen by a param: { red: [..], grey: [..] }. The last one is the rest. */
const shade = (param, table) => [0, 1, 2].map((i) => { const e = Object.entries(table); return e.slice(0, -1).reduceRight((rest, [k, c]) => `${param} == '${k}' ? ${c[i]} : (${rest})`, String(e[e.length - 1][1][i])); });

/** Soft dark ground under a thing: shade and the dirt that gathers there. l, w: footprint; far: how far it reaches beyond it. */
const under = (l, w, far = 0.16, dark = 0.55, more = {}) => ({ type: "group", ...more, children: [0, 45].map((turn) => stain(l, w, far, dark, { rotate: [0, turn, 0], offset: [0, turn ? 0.0165 : 0.0155, 0] })) });
/** One patch with a soft edge in any size: a box takes its length from the shape, so the patch is laid in it and scaled. */
function stain(l, w, far, dark, more = {}, look = { material: "plaster", color: [0.046, 0.043, 0.039] }) {
  return { type: "group", ...more, vars: { bl: `(${l}) + 2 * (${far})`, bk: "bl / max(0.01, length)" }, scale: "bk", children: [
    { type: "along", spacing: 1000, height: 1, width: `((${w}) + 2 * (${far})) / bk`, between: { type: "fill", ...look, soft: `(${far}) / ${dark} / bk` } }] };
}

const STONE = { red: [1.35, 0.86, 0.72], yellow: [1.28, 1.08, 0.78], light: [1.35, 1.32, 1.25], grey: [1.14, 1.13, 1.12] };
const WATER = { turquoise: [0.24, 1.25, 0.82], green: [0.30, 1.05, 0.30], blue: [0.16, 0.85, 1.35], clear: [0.4, 0.55, 0.5] };   // times WET
const WET = [3, 3, 3], DROPS = [4, 4, 4];

export const fountain = {
  id: "market-fountain", version: "0.2.0", name: { en: "Market fountain", de: "Marktbrunnen" }, shape: "spot", defaultSize: [7, 4, 7], tags: ["town", "square"],
  params: {
    sides: pick("eight", "Becken", "Basin", [["eight", "Achteckig", "Octagon"], ["six", "Sechseckig", "Hexagon"], ["round", "Rund", "Round"]]),
    size: num(3, 9, 0.1, 5.5, "Durchmesser", "Diameter", "m"),
    wall: num(0.5, 1.1, 0.02, 0.78, "Beckenhöhe", "Basin height", "m"),
    step: yes(true, "Stufe", "Step"),
    shaft: num(0.4, 2.2, 0.05, 0.95, "Säulenschaft", "Column shaft", "m"),
    figure: yes(true, "Löwe", "Lion"),
    water: pick("turquoise", "Wasser", "Water", [["turquoise", "Türkis (gestrichenes Becken)", "Turquoise (painted basin)"], ["green", "Grün", "Green"], ["blue", "Blau", "Blue"], ["clear", "Dunkel und klar", "Dark and clear"], ["none", "Leer", "Empty"]]),
    jets: yes(true, "Wasser läuft", "Running water"),
    flowers: pick("red", "Blumen", "Flowers", [["none", "Keine", "None"], ["red", "Rote Geranien", "Red geraniums"], ["pink", "Rosa Geranien", "Pink geraniums"]]),
    stone: pick("grey", "Stein", "Stone", [["grey", "Grauer Sandstein", "Grey sandstone"], ["red", "Roter Sandstein", "Red sandstone"], ["yellow", "Gelber Sandstein", "Yellow sandstone"], ["light", "Kalkstein", "Limestone"]]),
  },
  parts: {
    ...Object.fromEntries([0, 1, 2].flatMap((v) => { const w = v === 1 ? W6 : 1; return [["basin" + v, V("rpBasin", [r3(5.5 * w), 0.78, 5.5], "x", v)], ["step" + v, V("rpBasinStep", [r3(7.24 * w), 0.135, 7.24], "x", v)], ["water" + v, { ...V("rpWater", [r3(4.86 * w), 0.03, 4.86], "x", v), tint: WET }], ["still" + v, { ...V("rpWater", [r3(4.86 * w), 0.03, 4.86], "x", v + 3), tint: WET }]]; })),
    foot: V("rpColumnFoot", [1, 0.66, 1], "y"), shaft: V("rpColumnShaft", [0.6, 0.9, 0.6], "y"), head: V("rpColumnHead", [0.87, 0.9, 0.87], "y"), lion: V("rpLion", [0.52, 0.98, 0.68], "y"),
    spout: V("rpSpout", [0.66, 0.125, 0.062], "x"), jet0: { ...V("rpJet", [0.78, 1.3, 0.36], "y", 0), tint: DROPS }, jet1: { ...V("rpJet", [0.78, 1.3, 0.36], "y", 1), tint: DROPS },
    boxRed: { ...V("rpFlowerBox", [0.94, 0.55, 0.5], "x", 0), tint: [1.7, 1.45, 1.4] }, boxPink: { ...V("rpFlowerBox", [0.94, 0.55, 0.5], "x", 1), tint: [1.6, 1.5, 1.5] },

  },
  root: {
    type: "group",
    vars: { s: "size / 5.5", base: "step ? 0.125 : 0", surface: "base + wall - 0.115", c: "0.45 + 0.45 * s", neck: "surface - 0.17 * c + 0.66 * c", top: "neck + shaft", n: "sides == 'eight' ? 0 : sides == 'six' ? 1 : 2", v: 0 },
    children: [
      under("7.1 * s", "7.1 * s", 0.9, 0.5, { when: "step" }), under("5.1 * s", "5.1 * s", 0.5, 0.5, { when: "!step" }),
      ...[0, 1, 2].map((v) => group(
        part("step" + v, { when: "step", length: `${r3(7.24 * (v === 1 ? W6 : 1))} * s`, width: "7.24 * s" }),
        part("basin" + v, { length: `${r3(5.5 * (v === 1 ? W6 : 1))} * s`, width: "5.5 * s", height: "wall", offset: [0, "base", 0], tint: shade("stone", STONE) }),
        ...["water", "still"].map((name, i) => part(name + v, { when: `water != 'none' && ${i ? "!" : ""}jets`, length: `${r3(4.86 * (v === 1 ? W6 : 1))} * s`, width: "4.86 * s", offset: [0, "surface - 0.015", 0], tint: shade("water", WATER) })),
      )).map((g, v) => ({ ...g, when: `n == ${v}` })),
      { ...group(
        part("foot", { length: "c", width: "c", height: "0.66 * c", offset: [0, "surface - 0.17 * c", 0] }),
        part("shaft", { length: "0.6 * c", width: "0.6 * c", height: "shaft", offset: [0, "neck", 0] }),
        part("head", { length: "0.87 * c", width: "0.87 * c", height: "0.9 * c", offset: [0, "top", 0] }),
        part("lion", { when: "figure", length: "0.52 * c", height: "0.98 * c", width: "0.68 * c", offset: [0, "top + 0.893 * c", 0] }),
      ), tint: shade("stone", STONE) },
      { type: "repeat", count: 4, ring: 0, node: group(
        part("spout", { length: "0.66 * c", height: "0.125 * c", width: "0.062 * c", offset: ["(0.335 + 0.315) * c", "top + 0.142 * c", 0] }),
        part("jet0", { when: "jets && water != 'none'", vars: { far: "(1.56 * s - 0.975 * c) / 0.59" }, length: "0.78 * far", width: "0.36 * max(0.7, far)", height: "top + 0.190 * c - surface", offset: ["0.975 * c + 0.39 * far", "surface - 0.002", 0], tint: [3, 3, 3] }),
      ) },
      // four boxes, one on every side of the column: between them the pipes come out
      ...["Red", "Pink"].map((name) => ({ type: "repeat", when: `flowers == '${name.toLowerCase()}'`, count: 4, ring: 0, node: part("box" + name, { length: "0.94 * f", width: "0.5 * f", height: "0.55 * f", offset: ["0.50 * c", "top - 0.62 * c", 0], rotate: [0, 90, 0], vars: { f: "0.80 * c" } }) })),
    ],
  },
};

// ---- street furniture ------------------------------------------------------------------------------

const IRON = { anthracite: [1, 1, 1], green: [0.62, 1.5, 1.05], black: [0.5, 0.5, 0.52], brown: [1.5, 1.0, 0.75] };
const iron = (def = "anthracite") => pick(def, "Anstrich", "Paint", [["anthracite", "Anthrazit", "Anthracite"], ["green", "Dunkelgrün", "Dark green"], ["black", "Schwarz", "Black"], ["brown", "Braun", "Brown"]]);
const LEAF = [1.35, 1.35, 1.25], FALLEN = [2.5, 1.5, 0.9], BOWL = [2.15, 2.05, 1.95];
const GLASS = [1.25, 1.2, 1.1];

export const lamp = {
  id: "old-town-lamp", version: "0.2.0", name: { en: "Old town lamp", de: "Altstadtleuchte" }, shape: "spot", defaultSize: [1.6, 4.8, 1.6], tags: ["town", "square", "light"],
  params: {
    tall: num(2.6, 6.5, 0.1, 3.6, "Höhe des Mastes", "Height of the post", "m"),
    arms: { type: "integer", label: { en: "Arms", de: "Arme" }, default: 2, min: 0, max: 6, step: 1 },
    reach: num(0.7, 1.3, 0.05, 1, "Länge der Arme", "Length of the arms"),
    middle: yes(false, "Laterne in der Mitte", "Lantern in the middle"),
    rise: num(0, 1, 0.05, 0.45, "Mitte höher um", "Middle higher by", "m"),
    lantern: num(0.7, 1.4, 0.05, 1, "Größe der Laternen", "Size of the lanterns"),
    flowers: pick("none", "Blumenampel", "Flower basket", [["none", "Keine", "None"], ["pink", "Rosa", "Pink"], ["red", "Rot", "Red"]]),
    paint: iron(),
  },
  parts: {
    base: V("rpLampBase", [0.46, 1.25, 0.46], "y"), shaft: V("rpLampShaft", [0.15, 2.1, 0.15], "y", 0, any(0.1, 3.5)), arm: V("rpLampArm", [0.638, 0.54, 0.116], "x"), tip: V("rpLampTip", [0.13, 0.46, 0.13], "y"),
    lantern: V("rpLantern", [0.521, 0.98, 0.583], "y"), glass: { ...V("rpLanternGlass", [0.398, 0.41, 0.46], "y"), tint: GLASS },
    pink: { ...V("rpPoleFlowers", [1.126, 0.847, 1.1], "x", 0), tint: [1.5, 1.45, 1.45] }, red: { ...V("rpPoleFlowers", [1.136, 0.806, 1.07], "x", 1), tint: [1.7, 1.45, 1.4] },
  },
  root: {
    type: "group", vars: { foot: "min(1.25, tall * 0.4)", up: "tall - foot", many: "arms" },
    children: [
      under(0.42, 0.42, 0.18, 0.6),
      { ...group(
        part("base", { height: "foot" }),
        part("shaft", { height: "up", offset: [0, "foot", 0] }),
        part("shaft", { when: "middle && rise > 0.02 && many > 0", height: "rise", offset: [0, "tall - 0.01", 0] }),
        part("tip", { when: "!middle", offset: [0, "tall - 0.01", 0] }),
        { type: "repeat", count: "arms", ring: 0, node: part("arm", { length: "0.638 * reach", offset: ["0.041 + 0.319 * reach", "tall - 0.5", 0] }) },
      ), tint: shade("paint", IRON) },
      { type: "repeat", count: "arms", ring: 0, node: { type: "group", vars: { k: "lantern", way: "28 + 4 * rand(index + 3)" }, offset: ["0.041 + 0.579 * reach", "tall + 0.038", 0], children: [
        part("lantern", { scale: "k", rotate: [0, "way", 0], tint: shade("paint", IRON) }), part("glass", { scale: "k", offset: [0, "0.15 * k", 0], rotate: [0, "way", 0] }),
      ] } },
      { type: "group", when: "middle", offset: [0, "tall - 0.012 + (many > 0 ? rise : 0)", 0], children: [
        part("lantern", { scale: "1.08 * lantern", rotate: [0, 30, 0], tint: shade("paint", IRON) }), part("glass", { scale: "1.08 * lantern", rotate: [0, 30, 0], offset: [0, "0.162 * lantern", 0] }),
      ] },
      part("pink", { when: "flowers == 'pink'", scale: 0.85, offset: [0, "foot + up * 0.34", 0], rotate: [0, "360 * rand(7)", 0] }),
      part("red", { when: "flowers == 'red'", scale: 0.85, offset: [0, "foot + up * 0.34", 0], rotate: [0, "360 * rand(7)", 0] }),
    ],
  },
};

export const signpost = {
  id: "town-signpost", version: "0.2.0", name: { en: "Signpost", de: "Wegweiser" }, shape: "spot", defaultSize: [1.5, 3.3, 1.5], tags: ["town", "square"],
  params: {
    tall: num(2.2, 4.5, 0.1, 3.3, "Höhe", "Height", "m"),
    boards: { type: "integer", label: { en: "Boards", de: "Schilder" }, default: 6, min: 1, max: 6, step: 1 },   // six towns, none twice
    spread: num(0, 180, 5, 130, "Streuung der Richtungen", "Spread of the directions", "°"),
    size: num(0.7, 1.5, 0.05, 1, "Größe der Schilder", "Size of the boards"),
  },
  parts: { pole: V("rpSignPole", [0.1, 3.3, 0.1], "y"), ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((v) => ["board" + v, V("rpSignBoard", [0.745, 0.17, 0.075], "x", v)])) },
  root: { ...group(
    under(0.1, 0.1, 0.13, 0.6), part("pole", { height: "tall" }),
    { type: "repeat", id: "boards", count: "boards", step: [0, 0, 0], center: false, node: {
      type: "group", vars: { side: "index % 3 == 1 ? 180 : 0", at: "tall - 0.06 - 0.185 * size * (index + 1)" },
      offset: [0, "at", 0], rotate: [0, "side + (rand(index + 1) - 0.5) * spread", 0],
      children: [0, 1, 2, 3, 4, 5].map((v) => part("board" + v, { when: `mod(index * 5 + order, 6) == ${v}`, scale: "size", offset: ["0.3175 * size", 0, "0.0047 * size"] })),
    } },
  ), vars: { order: "floor(rand(9) * 6)" } },
};

export const furniture = {
  id: "street-furniture", version: "0.2.0", name: { en: "Street furniture", de: "Stadtmöbel" }, shape: "spot", defaultSize: [1.9, 1, 0.8], tags: ["town", "square"],
  params: {
    kind: pick("bench", "Was", "What", [["bench", "Bank", "Bench"], ["planter", "Pflanzkübel", "Planter"], ["bin", "Abfallkorb", "Litter bin"], ["hydrant", "Hydrant", "Hydrant"], ["bollard", "Poller", "Bollard"], ["menu", "Aufsteller mit Tafel", "Menu board"], ["box", "Buchsbaum im Topf", "Box tree in a pot"]]),
    look: pick("one", "Ausführung", "Look", [["one", "Erste", "First"], ["two", "Zweite", "Second"], ["three", "Dritte", "Third"]]),
    size: num(0.7, 1.4, 0.05, 1, "Größe", "Size"),
  },
  parts: {
    bench0: V("rpBench", [1.846, 0.858, 0.695], "x", 0), bench1: V("rpBench", [1.846, 0.858, 0.695], "x", 1), planter0: { ...V("rpPlanter", [1.269, 0.977, 1.246], "x", 0), tint: BOWL }, planter1: { ...V("rpPlanter", [1.294, 0.89, 1.274], "x", 1), tint: BOWL },
    planter2: { ...V("rpPlanter", [1.272, 0.943, 1.268], "x", 2), tint: BOWL }, bin: V("rpBin", [0.44, 1.02, 0.444], "y"), hydrant: V("rpHydrant", [0.31, 0.98, 0.292], "y"), bollard: V("rpBollard", [0.196, 0.98, 0.196], "y"),
    menu0: V("rpMenuBoard", [0.655, 1.133, 0.602], "x", 0), menu1: V("rpMenuBoard", [0.655, 1.133, 0.602], "x", 1), box0: { ...V("rpBoxTree", [0.741, 1.181, 0.712], "y", 0), tint: LEAF }, box1: { ...V("rpBoxTree", [0.682, 1.533, 0.664], "y", 1), tint: LEAF },
  },
  root: { type: "group", vars: { s: "size", n: "look == 'one' ? 0 : look == 'two' ? 1 : 2" }, children: [
    under("1.5 * s", "0.60 * s", 0.18, 0.38, { when: "kind == 'bench'" }), under("0.80 * s", "0.80 * s", 0.22, 0.6, { when: "kind == 'planter'" }), under("0.36 * s", "0.36 * s", 0.14, 0.6, { when: "kind == 'bin' || kind == 'hydrant' || kind == 'box'" }),
    under("0.19 * s", "0.19 * s", 0.14, 0.6, { when: "kind == 'bollard'" }), under("0.6 * s", "0.5 * s", 0.14, 0.4, { when: "kind == 'menu'" }),
    part("bench0", { when: "kind == 'bench' && n == 0", scale: "s" }), part("bench1", { when: "kind == 'bench' && n > 0", scale: "s" }),
    ...[0, 1, 2].map((v) => part("planter" + v, { when: `kind == 'planter' && n == ${v}`, scale: "s" })),
    part("bin", { when: "kind == 'bin'", scale: "s" }), part("hydrant", { when: "kind == 'hydrant'", scale: "s" }), part("bollard", { when: "kind == 'bollard'", scale: "s" }),
    part("menu0", { when: "kind == 'menu' && n == 0", scale: "s" }), part("menu1", { when: "kind == 'menu' && n > 0", scale: "s" }), part("box0", { when: "kind == 'box' && n == 0", scale: "s" }), part("box1", { when: "kind == 'box' && n > 0", scale: "s" }),
  ] },
};

export const bollards = {
  id: "bollard-row", version: "0.2.0", name: { en: "Row of bollards", de: "Pollerreihe" }, shape: "line", defaultSize: [6, 1, 0.3], tags: ["town", "street"],
  params: { spacing: num(0.8, 4, 0.1, 1.6, "Abstand", "Distance", "m"), tall: num(0.6, 1.2, 0.02, 0.95, "Höhe", "Height", "m"), paint: iron() },
  parts: { post: V("rpBollard", [0.196, 0.98, 0.196], "y") },
  root: { type: "along", spacing: "spacing", post: group(under(0.19, 0.19, 0.14, 0.6), part("post", { height: "tall", rotate: [0, "360 * random", 0], jitter: { rotate: [1.2, 0, 1.2], shade: 0.12 }, tint: shade("paint", IRON) })) },
};

export const bikes = {
  id: "bicycle-stands", version: "0.2.0", name: { en: "Bicycle stands", de: "Fahrradständer" }, shape: "line", defaultSize: [4, 1, 1.8], tags: ["town", "street"],
  params: {
    spacing: num(0.7, 2, 0.05, 1.05, "Abstand", "Distance", "m"),
    full: num(0, 1, 0.05, 0.6, "Belegung", "Bicycles"),
    stands: yes(true, "Bügel", "Stands"),
    slant: num(-45, 45, 5, 0, "Schräg gestellt", "Slant", "°"),
  },
  parts: {
    stand: V("rpBikeStand", [0.86, 0.82, 0.1], "x"),
    city0: V("rpBikeCity", [1.793, 1.026, 0.598], "x", 0), city1: V("rpBikeCity", [1.793, 1.026, 0.598], "x", 1), tour0: V("rpBikeTour", [1.799, 0.951, 0.609], "x", 0), tour1: V("rpBikeTour", [1.799, 0.951, 0.609], "x", 1),
  },
  root: { type: "along", id: "stands", spacing: "spacing", post: { type: "group", rotate: [0, "90 + slant", 0], children: [
    under(0.1, 0.1, 0.10, 0.6, { when: "stands", offset: [0.38, 0, 0] }), under(0.1, 0.1, 0.10, 0.6, { when: "stands", offset: [-0.38, 0, 0] }), part("stand", { when: "stands" }),
    { type: "group", id: "bike", chance: "full", vars: { way: "rand(index * 7 + 1) < 0.3 ? 180 : 0", kind: "mod(index * 3 + floor(rand(index * 7 + 2) * 2), 4)" }, offset: ["0.16 * (rand(index * 7 + 3) - 0.5)", 0, "way == 0 ? 0.20 : -0.20"], rotate: [0, "way + 6 * (rand(index * 7 + 4) - 0.5)", 0],
      children: [under(1.15, 0.05, 0.17, 0.42), ...["city0", "tour0", "city1", "tour1"].map((name, v) => part(name, { when: `kind == ${v}`, offset: [0, 0, "0.02"], jitter: { shade: 0.08 } }))] },
  ] } },
};

// ---- cafe -----------------------------------------------------------------------------------------

const CLOTH = { cream: [1.9, 1.9, 1.95], green: [0.95, 1.35, 1.1], red: [0.62, 0.13, 0.15], blue: [0.16, 0.33, 0.85], grey: [0.75, 0.82, 1.0] };
const cloth = (def = "cream") => pick(def, "Stoff", "Cloth", [["cream", "Naturweiß", "Cream"], ["green", "Blassgrün", "Pale green"], ["red", "Weinrot", "Wine red"], ["blue", "Blau", "Blue"], ["grey", "Hellgrau", "Light grey"]]);
const SHADE = {
  cloth0: V("rpParasol", [2.781, 0.772, 2.781], "x", 0), cloth1: V("rpParasol", [0.447, 1.469, 0.421], "x", 1), frame0: V("rpParasolFrame", [2.716, 2.699, 2.716], "y", 0), frame1: V("rpParasolFrame", [0.064, 2.539, 0.064], "y", 1), foot: V("rpParasolFoot", [0.92, 0.418, 0.92], "x"),
};
/** Parasol with its foot. open: expression, k: scale. */
const parasol = (open, k) => [
  under(0.88, 0.88, 0.16, 0.6),
  part("foot"), part("frame0", { when: open, scale: k }), part("cloth0", { when: open, scale: k, offset: [0, `1.8501 * ${k}`, 0], tint: shade("cloth", CLOTH) }),
  part("frame1", { when: `!(${open})`, scale: k }), part("cloth1", { when: `!(${open})`, scale: k, offset: [0, `1.0208 * ${k}`, 0], tint: shade("cloth", CLOTH) }),
];

export const sunshade = {
  id: "market-parasol", version: "0.2.0", name: { en: "Parasol", de: "Sonnenschirm" }, shape: "spot", defaultSize: [2.8, 2.7, 2.8], tags: ["town", "cafe"],
  params: { open: yes(true, "Aufgespannt", "Open"), size: num(0.7, 1.4, 0.05, 1, "Größe", "Size"), cloth: cloth() },
  parts: SHADE,
  root: group(...parasol("open", "size")),
};

const CAFE_PARAMS = {
    spacing: num(1.9, 4, 0.1, 2.35, "Abstand der Tische", "Distance of the tables", "m"),
    seats: { type: "integer", label: { en: "Chairs per table", de: "Stühle je Tisch" }, default: 4, min: 1, max: 6, step: 1 },
    chair: pick("wicker", "Stühle", "Chairs", [["wicker", "Korbstuhl", "Wicker"], ["fold", "Klappstuhl", "Folding"], ["both", "Gemischt", "Mixed"]]),
    colour: pick("one", "Farbe der Stühle", "Colour of the chairs", [["one", "Dunkles Geflecht, Holz", "Dark weave, wood"], ["two", "Helles Geflecht, Grün", "Light weave, green"], ["three", "Helles Geflecht, Weiß", "Light weave, white"]]),
    top: pick("round", "Tische", "Tables", [["round", "Rund", "Round"], ["square", "Eckig", "Square"]]),
    parasols: num(0, 1, 0.05, 0.9, "Sonnenschirme", "Parasols"),
    open: num(0, 1, 0.05, 1, "Davon aufgespannt", "Of these open"),
    cloth: cloth("green"),
    use: num(0, 1, 0.05, 0.6, "Unordnung", "Disorder"),
    laid: num(0, 1, 0.05, 0.7, "Gedeckte Tische", "Laid tables"),
  };
const CAFE_PARTS = {
    table0: V("rpTable", [0.74, 0.735, 0.74], "x", 0), table1: V("rpTable", [0.72, 0.735, 0.72], "x", 1),
    wicker0: V("rpChairWicker", [0.572, 0.879, 0.642], "y", 0), wicker1: V("rpChairWicker", [0.572, 0.879, 0.642], "y", 1),
    fold0: V("rpChairFold", [0.454, 0.851, 0.528], "y", 0), fold1: V("rpChairFold", [0.454, 0.851, 0.528], "y", 1), fold2: V("rpChairFold", [0.454, 0.851, 0.528], "y", 2),
    ware0: V("rpTableware", [0.477, 0.167, 0.389], "x", 0), ware1: V("rpTableware", [0.392, 0.252, 0.346], "x", 1), ...SHADE,
  };
/** One table with its chairs, things on top and, at every second place, a parasol between this table and the next. */
/** One table with its chairs. The parasol has a place of its own (parasolAt) where no chair stands in its foot. */
const tableSet = (COLUMN, ROW, parasolWhen, parasolAt) => ({ type: "group", vars: { c: COLUMN, r: ROW, colour2: "colour == 'one' ? 0 : colour == 'two' ? 1 : 2" }, children: [
    { type: "group", id: "set", offset: ["(rand(1) - 0.5) * 0.3 * use", 0, "(rand(2) - 0.5) * 0.3 * use"], rotate: [0, "(rand(3) - 0.5) * (30 + 90 * use)", 0], vars: { wicker: "chair == 'wicker' ? 1 : chair == 'fold' ? 0 : rand(4) < 0.5", many: "max(1, seats - (rand(5) < 0.45 * use ? 1 : 0))" }, children: [
      under(0.5, 0.5, 0.20, 0.45), part("table0", { when: "top == 'round'" }), part("table1", { when: "top == 'square'" }),
      { type: "group", id: "ware", chance: "laid", offset: [0, 0.7345, 0], rotate: [0, "360 * rand(6)", 0], vars: { one: "rand(7) < 0.5" }, children: [part("ware0", { when: "one" }), part("ware1", { when: "!one" })] },
      { type: "repeat", id: "chairs", count: "many", ring: 0, node: { type: "group",
        vars: { back: "rand(index * 9 + 11) < 0.35 * use ? 0.22 : 0.07 * rand(index * 9 + 12)", turn: "(rand(index * 9 + 13) - 0.5) * (back > 0.1 ? 75 : 22) * use" },
        offset: ["(top == 'round' ? 0.54 : 0.56) + back", 0, "(rand(index * 9 + 14) - 0.5) * 0.16 * use"], rotate: [0, "-90 + turn", 0],
        children: [under(0.42, 0.5, 0.14, 0.30), part("wicker0", { when: "wicker && colour2 == 0", jitter: { shade: 0.06 } }), part("wicker1", { when: "wicker && colour2 > 0", jitter: { shade: 0.06 } }), ...[0, 1, 2].map((v) => part("fold" + v, { when: `!wicker && colour2 == ${v}`, jitter: { shade: 0.06 } }))],
      } },
    ] },
    { type: "group", id: "parasol", when: parasolWhen, chance: "parasols", offset: parasolAt, rotate: [0, "45 * rand(22)", 0], vars: { up: "rand(23) < open" }, children: parasol("up", "1") },
  ] });

export const cafe = {
  id: "cafe-tables", version: "0.2.0", name: { en: "Café tables", de: "Café-Tische" }, shape: "area", defaultSize: [7, 2.7, 5], tags: ["town", "cafe"],
  params: CAFE_PARAMS, parts: CAFE_PARTS,
  root: { type: "grid", id: "tables", cell: ["spacing", "spacing"], fit: "adjust", edge: "center", node: tableSet("column", "row", "mod(c + r, 2) == 0", ["length / 2 - (c >= columns - 1 ? 0.15 : 0)", 0, "width / 2 - (r >= rows - 1 ? 0.15 : 0)"]) },
};

export const cafeRow = {
  id: "cafe-row", version: "0.2.0", name: { en: "Row of café tables", de: "Café-Tische in einer Reihe" }, shape: "line", defaultSize: [7, 2.7, 2], tags: ["town", "cafe"],
  params: CAFE_PARAMS, parts: CAFE_PARTS,
  root: { type: "along", id: "tables", spacing: "spacing", post: tableSet("index", "0", "mod(c, 2) == 0 && (c < count - 1 || count == 1)", ["count == 1 ? 0 : spacing / 2", 0, "count == 1 ? -1.5 : -1.0"]) },
};

// ---- tree -----------------------------------------------------------------------------------------

const FOLIAGE = { spring: [1.65, 1.7, 1.1], autumn: [2.6, 1.55, 0.6], summer: [1.5, 1.55, 1.2] };

// name, size of the leaves, where they begin, size of the wood, its middle x and z, height of the whole tree
const TREES = [["broad", [6.4, 6.711, 6.2], 2.506, [5.403, 8.673, 5.268], -0.002, -0.081, 9.217], ["tall", [5.2, 7.585, 5], 3.015, [4.317, 10.124, 4.036], -0.017, -0.039, 10.6], ["round", [5.6, 6.027, 5.8], 2.182, [4.813, 7.762, 5.066], -0.002, 0.031, 8.209]];

export const tree = {
  id: "square-tree", version: "0.2.0", name: { en: "Tree of a square", de: "Stadtbaum" }, shape: "spot", defaultSize: [6.4, 9.2, 6.2], tags: ["town", "square", "plant"],
  params: {
    form: pick("broad", "Form", "Form", [["broad", "Breit", "Broad"], ["tall", "Hoch", "Tall"], ["round", "Jünger, rund", "Younger, round"]]),
    tall: num(6, 13, 0.1, 9.2, "Höhe", "Height", "m"),
    grate: yes(true, "Baumscheibe aus Eisen", "Iron grate"),
    season: pick("summer", "Laub", "Leaves", [["spring", "Frühling", "Spring"], ["summer", "Sommer", "Summer"], ["autumn", "Herbst", "Autumn"], ["winter", "Winter, kahl", "Winter, bare"]]),
  },
  parts: {
    ...Object.fromEntries(TREES.flatMap(([name, leaves, , wood], v) => [[name, V("rpTree", leaves, "y", v)], [name + "Wood", V("rpTreeWood", wood, "y", v)]])),
    grate: V("rpTreeGrate", [1.98, 0.035, 1.98], "x"), litter0: V("rpLitter", [1.3, 0.022, 1.2], "x", 0), litter1: V("rpLitter", [1.3, 0.022, 1.2], "x", 1),
  },
  root: { type: "group", vars: { way: "360 * rand(1)" }, children: [
    under(1.9, 1.9, 0.5, 0.45, { when: "grate" }), under(0.35, 0.35, 0.35, 0.6, { when: "!grate" }),
    part("grate", { when: "grate" }),
    { type: "repeat", when: "season != 'winter'", count: "season == 'autumn' ? 9 : 3", ring: 0, node: { type: "group", vars: { r: "0.9 + 1.7 * rand(index + 31)" }, offset: ["r", "0.018 + 0.0008 * index", 0], rotate: [0, "360 * rand(index + 51)", 0], children: [part("litter0", { when: "mod(index, 2) == 0", tint: FALLEN }), part("litter1", { when: "mod(index, 2) == 1", tint: FALLEN })] } },
    ...TREES.map(([name, , foot, , x, z, whole]) => ({ type: "group", when: `form == '${name}'`, scale: `tall / ${whole}`, rotate: [0, "way", 0], children: [
      part(name + "Wood", { offset: [x, 0, z] }), part(name, { when: "season != 'winter'", offset: [0, foot, 0], tint: shade("season", FOLIAGE) })] })),
  ] },
};

// ---- paving ---------------------------------------------------------------------------------------

const WEED = [[0.34, 0.3, 0.3], [0.3, 0.16, 0.28]];
const SETTS = { grey: [0.84, 0.835, 0.825], warm: [0.96, 0.84, 0.72], dark: [0.55, 0.55, 0.57] };
const film = (color) => ({ material: "plaster", color });
/** Soft patches that darken, lighten or colour the stones a little: two crossed films, the stones always show through. most: how dense. */
const tone = (id, density, size, k, apart, y, most) => ({ type: "scatter", id, density, minDistance: apart, node: { type: "group", vars: { ps: `${size} * (0.6 + 0.8 * random)` }, children: [[0, 1, 0.6], [55, 0.55, 1]].map(([turn, l, w], i) => stain(`ps * ${l} * 0.2`, `ps * ${w} * 0.2`, `ps * ${Math.min(l, w)} * 0.4`, most, { rotate: [0, turn, 0], offset: [0, y + i * 0.0006, 0] }, film(k))) } });

export const paving = {
  id: "square-paving", version: "0.1.0", name: { en: "Paving of a square", de: "Marktplatz-Pflaster" }, shape: "area", tags: ["town", "square", "ground"],
  params: {
    stone: pick("grey", "Stein", "Stone", [["grey", "Grauer Granit", "Grey granite"], ["warm", "Gelbgrau", "Warm grey"], ["dark", "Basalt", "Basalt"]]),
    wear: num(0, 1, 0.05, 0.6, "Abgelaufen und fleckig", "Worn and stained"),
    moss: num(0, 1, 0.05, 0.4, "Moos in den Fugen", "Moss in the joints"),
    litter: num(0, 1, 0.05, 0.25, "Laub", "Fallen leaves"),
    covers: num(0, 1, 0.05, 0.5, "Kanaldeckel", "Manhole covers"),
    weeds: num(0, 1, 0.05, 0.3, "Gräser am Rand", "Weeds at the edge"),
    border: yes(true, "Randreihe aus großen Steinen", "Edging row of larger stones"),
  },
  parts: {
    row0: V("rpSettRow", [1, 0.035, 0.17], "x", 0, { length: [0.75, 1.3], height: [0.5, 2], width: [0.5, 2] }), row1: V("rpSettRow", [1, 0.035, 0.17], "x", 1, { length: [0.75, 1.3], height: [0.5, 2], width: [0.5, 2] }), row2: V("rpSettRow", [1, 0.035, 0.17], "x", 2, { length: [0.75, 1.3], height: [0.5, 2], width: [0.5, 2] }),
    cover: V("manhole", [0.78, 0.012, 0.78], "x"), leaves0: V("rpLitter", [1.3, 0.022, 1.2], "x", 0), leaves1: V("rpLitter", [1.3, 0.022, 1.2], "x", 1),
    weed0: V("weed", WEED[0], "y", 0), weed1: V("weed", WEED[1], "y", 1),
  },
  root: group(
    { type: "fill", material: "setts", uv: [8, 8], offset: [0, 0.01, 0], color: shade("stone", SETTS) },
    { ...tone("dark", "0.012 * wear + 0.0001", 12, [0.075, 0.07, 0.062], 4.5, 0.0112, 0.42), when: "wear > 0" },
    { ...tone("light", "0.007 * wear + 0.0001", 9, [0.62, 0.59, 0.53], 6, 0.0124, 0.22), when: "wear > 0" },
    { ...tone("dirt", "0.035 * wear + 0.0001", 3.2, [0.05, 0.043, 0.034], 2.2, 0.0136, 0.46), when: "wear > 0" },
    { ...tone("moss", "0.045 * moss + 0.0001", 2.2, [0.075, 0.105, 0.030], 1.6, 0.0148, 0.36), when: "moss > 0" },
    { type: "scatter", id: "covers", when: "covers > 0", density: "0.006 * covers + 0.00001", minDistance: 9, margin: 1.5, node: group(under(0.7, 0.7, 0.16, 0.45), part("cover", { offset: [0, 0.0172, 0], jitter: { shade: 0.1 } })) },
    { type: "scatter", id: "leaves", when: "litter > 0", density: "0.16 * litter + 0.00001", minDistance: 0.8, margin: 0.7, node: { type: "choice", offset: [0, 0.0185, 0], options: [{ node: part("leaves0", { scale: "0.7 + 0.5 * random", tint: FALLEN }) }, { node: part("leaves1", { scale: "0.7 + 0.5 * random", tint: FALLEN }) }] } },
    { type: "along", id: "edge", when: "border", on: "outline", spacing: 1, post: group(), between: { type: "choice", offset: [0, 0.004, -0.08], options: [0, 1, 2].map((v) => ({ node: part("row" + v, { length: "length", jitter: { shade: 0.08 } }) })) } },
    { type: "along", id: "weeds", when: "weeds > 0", on: "outline", spacing: 0.7, post: { type: "group", chance: "weeds * 0.6", offset: ["(random - 0.5) * 0.5", 0, "-0.17 - 0.03 * random"], children: [{ type: "choice", options: [0, 1].map((v) => ({ node: part("weed" + v, { scale: "0.35 + 0.5 * random", rotate: [0, "360 * random", 0], tint: [1.2, 1.25, 1.0] }) })) }] } },
  ),
};

export const gutter = {
  id: "pavement-gutter", version: "0.1.0", name: { en: "Pavement with gutter", de: "Gehweg mit Rinne" }, shape: "line", tags: ["town", "street", "ground"],
  params: {
    wide: num(0.6, 5, 0.1, 2.2, "Breite des Gehwegs", "Width of the pavement", "m"),
    stones: { type: "integer", label: { en: "Rows of the gutter", de: "Steinreihen der Rinne" }, default: 3, min: 1, max: 5, step: 1 },
    drains: num(4, 30, 0.5, 9, "Abstand der Einläufe", "Distance of the drains", "m"),
    dirt: num(0, 1, 0.05, 0.6, "Schmutz in der Rinne", "Dirt in the gutter"),
    ends: { type: "boolean", label: { en: "Stones across both ends", de: "Steine quer an beiden Enden" }, default: false },
  },
  parts: { ...Object.fromEntries([0, 1, 2].map((v) => ["row" + v, V("rpSettRow", [1, 0.035, 0.17], "x", v, { length: [0.6, 1.5], height: [0.5, 2], width: [0.5, 2] })])), drain: V("drainCover", [0.5, 0.03, 0.3], "x") },
  root: group(
    { type: "strip", material: "slabs", uv: [2.4, 2.4], width: "wide", step: 4, smooth: false, color: [0.80, 0.79, 0.77], offset: [0, 0.026, "-wide / 2 - 0.17"] },
    { type: "strip", material: "earth", uv: [2, 2], width: 0.5, soft: 0.24, color: [0.42, 0.40, 0.38], offset: [0, 0.029, "-wide - 0.17 + 0.2"] },
    { type: "strip", material: "earth", uv: [2, 2], width: "0.17 * stones + 0.06", step: 4, color: [0.9, 0.9, 0.9], offset: [0, 0.018, "0.085 * stones - 0.17"] },
    { type: "strip", when: "dirt > 0", material: "earth", uv: [2, 2], width: "0.17 * stones + 0.9", soft: 0.45, step: 2, color: ["0.4", "0.38", "0.35"], offset: [0, 0.0168, "0.085 * stones"] },
    { type: "repeat", id: "rows", count: "stones + 1", step: [0, 0, 0], center: false, node: { type: "group", vars: { nr: "index", deep: "nr == 0 ? 0.010 : 0.004 - 0.004 * (nr > 1 && nr < stones ? 1 : 0)" }, children: [
      { type: "along", spacing: 1, post: group(), offset: [0, "deep", "0.166 * nr - 0.085"], between: { type: "choice", options: [0, 1, 2].map((v) => ({ node: part("row" + v, { length: "length", jitter: { shade: 0.1 }, tint: [0.92, 0.92, 0.9] }) })) } }] } },
    { type: "along", id: "ends", when: "ends", spacing: 1900, cornerAngle: 180, width: "wide + 0.17 * stones + 0.3", offset: [0, 0, "(0.17 * stones - wide - 0.1) / 2"], post: group(), ...Object.fromEntries([["start", "left"], ["end", "right"]].map(([at, on]) => [at, { type: "along", on, offset: [at === "start" ? "length / 2" : 0, 0, 0], spacing: 1000, width: 0.16, between: { type: "strip", on: "base", material: "ashlar", uv: [1.3, 1.3], color: [0.62, 0.6, 0.57], step: 1000, smooth: false, caps: true, profile: [[-0.08, 0], [-0.07, 0.052], [0.07, 0.052], [0.08, 0]] } }])) },
    { type: "along", id: "drains", spacing: "drains", start: group(), end: group(), post: part("drain", { offset: [0, 0.018, "0.166 * (stones + 1) / 2 - 0.02"] }) },
  ),
};

const at = (x, z, angle = 0, size = [1, 1, 1]) => ({ type: "spot", position: [x, 0, z], angle, size });
const line = (...points) => ({ type: "line", points });
const field = (x0, z0, x1, z1) => ({ type: "area", points: [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]] });
export const kits = [paving, gutter, fountain, lamp, signpost, furniture, bollards, bikes, sunshade, cafe, cafeRow, tree];
const put = (kind, x, z, angle, look = "one") => ({ kit: "street-furniture", shape: at(x, z, angle), params: { kind, look }, name: kind });
export const structures = [
  { kit: "square-paving", shape: field(-36, -34, 38, 36), params: { border: false, weeds: 0 }, name: "Marktplatz-Pflaster", seed: 4 },
  { kit: "pavement-gutter", shape: { type: "line", points: [[-18.3, 0, -11.3], [19.3, 0, -11.3], [19.3, 0, 16.8], [-18.3, 0, 16.8]], closed: true }, params: {}, name: "Gehweg mit Rinne", seed: 3 },
  { kit: "market-fountain", shape: at(0, 0, 0, [7, 4, 7]), params: {}, name: "Marktbrunnen" },
  { kit: "old-town-lamp", shape: at(-5.2, -3.4, 20), params: { arms: 2, flowers: "pink" }, name: "Altstadtleuchte" },
  { kit: "old-town-lamp", shape: at(7.2, -4.2, 10), params: { arms: 3, middle: true, tall: 3.9 }, name: "Altstadtleuchte, vier Laternen", seed: 3 },
  { kit: "town-signpost", shape: at(4.9, 1.8, -20), params: {}, name: "Wegweiser", seed: 4 },
  put("bench", -4.6, 1.6, 62), put("bench", -4.9, -1.0, 84, "two"), put("planter", -4.9, 3.6, 0), put("bin", -5.4, 0.3, 0), put("hydrant", 4.3, 3.1, -30), put("planter", 6.4, -2.2, 40, "two"),
  { kit: "bicycle-stands", shape: line([1.6, 0, -6.2], [6, 0, -6.2]), params: { full: 0.8 }, name: "Fahrradständer", seed: 5 },
  { kit: "bollard-row", shape: line([-6.5, 0, 7.5], [6.5, 0, 7.5]), params: { spacing: 1.9 }, name: "Pollerreihe" },
  { kit: "cafe-tables", shape: field(-15.5, -8.5, -8.2, -3.6), params: {}, name: "Café-Tische", seed: 2 },
  { kit: "cafe-tables", shape: field(9.5, 0.5, 14.3, 5.4), params: { chair: "fold", colour: "two", top: "square", cloth: "cream" }, name: "Café-Tische, Klappstühle", seed: 6 },
  put("menu", -7.6, -3.1, 35), put("box", -7.9, -4.6, 0), put("box", -7.9, -7.9, 0, "two"), put("menu", 9.0, 0.2, -40, "two"),
  { kit: "square-tree", shape: at(-8.6, 2.2, 0, [6.4, 9.2, 6.2]), params: {}, name: "Stadtbaum", seed: 1 },
  { kit: "square-tree", shape: at(9.6, -5.4, 0, [5.2, 10.6, 5]), params: { form: "tall", tall: 10.4 }, name: "Stadtbaum, hoch", seed: 2 },
];
export const covers = [];

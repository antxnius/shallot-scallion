// Shop fronts: joinery, stone, panes one can look through, a shop behind them with goods, lamps, signs and awnings.
// Kit "shop-front": a line with the street to the right of travel (+Z). The building above is somebody else's work.
import { lin, num, pick, P, group, colour } from "./stadthaus.mjs";
import { models } from "./check.mjs";
const yes = (def, de, en) => ({ type: "boolean", label: { en, de }, default: def });
const any = (a, b) => ({ length: [a, b], height: [a, b], width: [a, b] });
const part = (p, more) => ({ type: "part", part: p, ...more });
const C = (v) => [v + "r", v + "g", v + "b"];
const inner = (left, right, between, more) => ({ type: "along", spacing: 1000, margin: [left, right], between, ...more });   // a shorter box
const strip = (material, color, uv, profile, more) => ({ type: "strip", material, color, uv, step: 1000, profile, ...more });
const round = (x) => Math.max(0.002, Math.round(x * 10000) / 10000);
/** Parts for some variants of a mesh, in the size they were made in: { name0, name1 ... }. */
const set = (name, mesh, variants, tolerance = any(0.4, 1.8)) => Object.fromEntries(variants.map((v) => { const m = models.models(mesh)[v]; if (!m) throw new Error(`no ${mesh} ${v}`); return [name + v, P(mesh, m.size.map(round), m.axis, { variant: v }, tolerance)]; }));
const wide = (mesh, v) => models.models(mesh)[v].size[0];

export const PAINT = { oxblood: lin("#83403a"), brown: lin("#68503e"), green: lin("#475c4e"), sage: lin("#8a9482"), blue: lin("#506372"), anthracite: lin("#4a4d50"), cream: lin("#ddd3bc"), white: [0.90, 0.89, 0.85], grey: lin("#8b8f8e") };
export const STONE = { grey: [1.02, 1.03, 1.03], sand: [1.28, 1.13, 0.88], red: [1.2, 0.88, 0.74] };
export const LETTER = { gold: [0.86, 0.60, 0.21], cream: lin("#e6dcc2").map((x) => x * 1.35), white: [1.3, 1.29, 1.24], black: [0.045, 0.045, 0.048] };
const TEXTS = [["none", "keine", "None"], ["auto", "passend zur Ware", "To suit the goods"], ["t0", "Mode am Markt", "Mode am Markt"], ["t1", "Buchhandlung", "Buchhandlung"], ["t2", "Bäckerei", "Bäckerei"], ["t3", "Blumenhaus", "Blumenhaus"], ["t4", "Porzellan & Glas", "Porzellan & Glas"], ["t5", "Café", "Café"], ["t6", "Gasthaus", "Gasthaus"], ["t7", "Lederwaren", "Lederwaren"], ["t8", "Tee & Gewürze", "Tee & Gewürze"], ["t9", "Geschenke", "Geschenke"]];
const GOODS = [["empty", "leer", "empty"], ["fashion", "Mode", "fashion"], ["books", "Bücher", "books"], ["bakery", "Bäckerei", "bakery"], ["flowers", "Blumen", "flowers"], ["china", "Geschirr", "china"]];
const HEAD = 0.62, FLOOR = 0.14, COL = 0.13, DOOR = 1.42;      // cornice beam, shop floor, column, width of a door bay from post to post

// ---- joinery ------------------------------------------------------------------------------------------------
const h = (d) => `height - ${d}`;
const cornice = [
  strip("ladenLack", C("p"), [1, 1], [[-0.05, h(0.005)], [0.298, h(0.03)], [0.305, h(0.038)], [0.305, h(0.066)], [0.298, h(0.073)], [0.284, h(0.078)], [0.272, h(0.096)], [0.246, h(0.114)], [0.214, h(0.124)], [0.200, h(0.136)], [0.196, h(0.142)], [0.196, h(0.168)], [0.190, h(0.174)], [0.172, h(0.18)], [0.152, h(0.196)], [0.140, h(0.22)], [0.137, h(0.236)], [0.130, h(0.241)], [0.108, h(0.243)],
    [0.103, h(0.25)], [0.1, h(0.262)], [0.1, h(0.508)], [0.103, h(0.516)], [0.113, h(0.521)], [0.12, h(0.534)], [0.113, h(0.547)], [0.104, h(0.551)], [0.102, h(0.558)], [0.102, h(0.608)], [0.096, h(0.616)], [0.086, h(HEAD)], [-0.2, h(HEAD)]], { id: "cornice", caps: true }),
  strip("ladenLack", [0.16, 0.17, 0.18], [1, 1], [[-0.06, h(-0.03)], [0.308, h(0.018)], [0.322, h(0.022)], [0.322, h(0.046)], [0.314, h(0.046)]], { id: "flashing" }),
];
const tint = C("p"), frame = C("f");
const bar = (len, more) => part("bar", { length: len, tint: frame, ...more });
/** Two stiles and two rails around an opening of the box: from y0 to y1, as wide as the box. */
const ring = (y0, y1) => [
  bar("length", { offset: [0, y0, 0] }), bar("length", { offset: [0, y1, 0], rotate: [0, 0, 180] }),
  bar(`${y1} - (${y0})`, { offset: ["-length / 2", `(${y0} + ${y1}) / 2`, 0], rotate: [0, 0, -90] }), bar(`${y1} - (${y0})`, { offset: ["length / 2", `(${y0} + ${y1}) / 2`, 0], rotate: [0, 0, 90] }),
];
/** Panes: two layers like double glazing, so that one sees sky and houses in them also from straight ahead. Every layer leans by 0.2 to 0.5 degrees
 * of its own. The picture ladenGlas*_n reaches from the top (0) to the foot (1) of the pane: its lower part looks up, so that the street stays out.
 * k: size of the lean, layers: 1 for small panes, flat: lies so high that it only mirrors sky. */
const glass = (y0, y1, odd, more = {}, { k = 1, layers = 2, flat = false } = {}) => {
  const tall = `(${y1} - (${y0}))`, across = flat ? 9 : tall;
  const layer = (name, when, n) => { const e = `(rand(i * 17 + s * 29 + index * 7 + ${n * 41 + (name === "B" ? 5 : 0)}) - 0.5) * ${round(0.013 * k)} * ${tall}`; return strip("ladenGlas" + name, [1, 1, 1], [across, "gs"], [[e, y1], [`0 - ${e}`, y0]], { ...(when ? { when } : {}), soft: 0.0039, offset: [0, 0, -0.011 - 0.016 * n], ...more }); };
  const both = (name, when) => Array.from({ length: layers }, (_, n) => layer(name, when, n));
  return odd === "A" || odd === "B" ? both(odd) : [...both("A", `!(${odd})`), ...both("B", odd)];
};
const SILL = strip("ladenLack", tint, [1, 1], [[-0.06, "yS"], [0.070, "yS - 0.006"], [0.082, "yS - 0.011"], [0.086, "yS - 0.020"], [0.082, "yS - 0.030"], [0.070, "yS - 0.034"], [0.062, "yS - 0.040"], [0.054, "yS - 0.052"], [0.036, "yS - 0.060"], [0.018, "yS - 0.062"]], { caps: true });
/** Everything between two posts: riser, sill, frame, pane. The box is exactly the opening. */
const window = (odd, full) => group(
  ...(full ? [part(["kerb0", "kerb1", "kerb2", "kerb3"], { length: "length + 0.06", tile: true, offset: [0, -0.016, 0.163], tint: ["0.75 + sr * 0.16", "0.75 + sg * 0.15", "0.75 + sb * 0.13"] }),
    ...[0, 1, 2, 3].map((v) => part("weed" + v, { when: `floor(rand(i * 7 + s * 3 + 11) * 7) == ${v}`, offset: ["(rand(i * 5 + s + 2) - 0.5) * (length - 0.3)", 0.012, 0.100], rotate: [0, v === 2 ? 0 : 40, 0] }))] : []),
  ...(full ? [part(["plinth"], { when: "foot != 'stone'", length: "length", tile: true, height: FLOOR, offset: [0, 0, 0.03], tint: C("s") })] : []),
  part(["riser", "riser2"], { when: "foot == 'panel'", length: "length", tile: true, height: `yS - ${FLOOR} - 0.03`, offset: [0, FLOOR - 0.005, 0], tint }),
  part("riserB", { when: "foot == 'boards'", length: "length", tile: true, height: `yS - ${FLOOR} - 0.03`, offset: [0, FLOOR - 0.005, 0], tint }),
  part("plinthHigh", { when: "foot == 'stone'", length: "length", tile: true, height: "yS - 0.035", offset: [0, 0, 0], tint: C("s") }),
  SILL,
  ...ring("yS", "yR"),
  ...(full ? glass("yS", "yR", odd) : glass("yS", "yR", odd, {}, { layers: 1, k: 2 })),
  { type: "group", when: "transom", children: [
    ...ring("yR", "yT"), ...glass("yR", "yT", odd, {}, { k: 3, layers: 1, flat: true }),
    ...[-90, 90].map((a) => ({ type: "repeat", count: "max(0, round(length / 0.45) - 1)", step: ["length / max(1, round(length / 0.45))", 0, 0], node: bar("yT - yR", { offset: [0, "(yR + yT) / 2", 0], rotate: [0, 0, a], height: 0.016 }) })),
  ] },
);
const columns = [...[0, 1, 2].map((v) => part("column" + v, { when: `kc == ${v}`, height: "yT", tint })), ...[0, 1].map((v) => part("chip" + v, { when: `worn && floor(rand(i * 3 + s * 7 + 5) * 3) == ${v}`, offset: [0, "chipY", "chipZ"] }))];

// ---- entrance. The box is the opening between the two columns ------------------------------------------------
const cheek = (s) => ({ type: "group", when: "rc > 0.45", offset: [`${s} * (length + ${COL}) / 2`, 0, "-(rc + 0.015) / 2"], rotate: [0, s < 0 ? 90 : -90, 0], children: [inner("length / 2 - rc / 2 + 0.0575", "length / 2 - rc / 2 + 0.0575", window("B", false))] });
const entrance = group(
  part("step0", { length: "length + 0.02", height: FLOOR + 0.01, width: 0.5, offset: [0, 0, -0.10], tint: C("s") }),
  strip("slabs", ["sr * 0.66", "sg * 0.58", "sb * 0.47"], [1.3, 1.3], [["-rc - 0.12", FLOOR + 0.004], [-0.33, FLOOR + 0.004]], { when: "rc > 0.3" }),
  strip("ladenLack", C("f"), [1, 1], [["-rc", "yT - 0.01"], [0, "yT - 0.01"]], { when: "rc > 0.1" }),
  cheek(-1), cheek(1),
  { type: "group", offset: [0, 0, "-rc"], vars: { dt: `min(2.14, yT - ${FLOOR} - 0.25) + ${FLOOR} + 0.01` }, children: [
    { type: "repeat", count: 2, step: ["length + 0.01", 0, 0], node: part("column2", { height: `yT - ${FLOOR}`, length: 0.25, width: 0.1, offset: [0, FLOOR, 0], tint }) },
    inner(0.125, 0.125, { type: "group", when: "yT - dt > 0.2", children: [...ring("dt + 0.03", "yT"), ...glass("dt + 0.03", "yT", "A", {}, { k: 3, layers: 1, flat: true })] }),
    { type: "group", vars: { lw: "length - 0.246" }, offset: ["-lw / 2", FLOOR + 0.012, 0], rotate: [0, "open ? 68 : 0", 0], children: [{ type: "group", offset: ["lw / 2", 0, 0], children: [
      part("door0", { when: "!old", length: "lw", height: `dt - ${FLOOR}`, tint }), part("door1", { when: "old", length: "lw", height: `dt - ${FLOOR}`, tint }),
      part("handle0", { when: "!old", offset: ["lw / 2 - 0.055", 0.82, 0.068] }), part("handle1", { when: "old", offset: ["lw / 2 - 0.052", 0.90, 0.062] }),
      part("handle2", { offset: [0, "old ? 0.89 : 0.09", 0.034] }), part("hours1", { when: "hours", offset: ["old ? 0 - lw * 0.19 : 0", 1.38, 0.002] }),
      inner("length / 2 - lw / 2 + 0.11", "length / 2 - lw / 2 + 0.11", group(...glass("old ? 1.0 : 0.25", `dt - ${FLOOR} - 0.12`, "B", {}, { k: 2 }))),
    ] }] },
    part("mat0", { offset: [0, FLOOR + 0.004, "rc > 0.7 ? 0.40 : -0.5"] }),
  ] },
  { type: "group", when: "board", offset: ["(i == N - 1 && N > 1 ? -1 : 1) * (length / 2 + 0.55 + 0.25 * rand(s + 8))", 0, "0.66 + 0.25 * rand(s + 9)"], rotate: [0, "(i == N - 1 && N > 1 ? -1 : 1) * (6 + 24 * rand(s + 3))", 0], children: [0, 1, 2, 3, 4, 5].map((v) => part("board" + v, { when: `gb == ${v}` })) },
);

// ---- the shop behind the glass -------------------------------------------------------------------------------
// No real lamp burns here. The light is in the colours: the pool of every spot is painted into the wall (rlWall), goods in the window get a tint far above 1
// (lr lg lb), the shop behind them less (mr mg mb), lampshades and bulbs the most.
const room = [
  strip("plaster", ["ir * wk * 1.05", "ig * wk * 0.97", "ib * wk * 0.84"], [3, 3], [[-0.04, "yC"], ["-room", "yC"], ["-room", 0], [-0.04, 0]], { id: "walls", smooth: false, caps: true }),
  strip("ladenDielen", ["mr * 0.62", "mg * 0.72", "mb * 0.84"], [1.1, 1.1], [["-room + 0.005", FLOOR], [-0.34, FLOOR]], { id: "floor" }),
];
const lit = ["lr", "lg", "lb"], dim = ["mr", "mg", "mb"];
/** Goods in a row along the window: one of the parts at every place, a little turned and moved. at: [y, z]. */
let rows = 0;
const row = (names, spacing, y, z, more = {}) => { const { turn = 14, gap = 0.16, play = 0.05, slip = 0.02 } = more, k = ++rows * 37, r = (n) => `rand(i * 101 + index * 7 + ${k + n} + s * 13)`;
  const m = names.length, options = names.map((n, j) => (typeof n === "string" ? part(n, { when: `k == ${j}`, tint: lit }) : { type: "group", when: `k == ${j}`, children: [n] }));   // neighbours are never the same
  const many = `max(1, floor((length - ${gap}) / ${spacing} * amount))`;
  return { type: "repeat", count: many, step: [`(length - ${gap}) / ${many}`, 0, 0], node: { type: "group", vars: { k: `(index * ${[3, 2, 5, 1].find((q) => q < m && m % q && q % m) ?? 1} + i * 2 + s * 3 + zz + ${k}) % ${m}` }, offset: [`(${r(1)} - 0.5) * ${play * 2}`, y, `${z} + (${r(2)} - 0.5) * ${slip}`], rotate: [0, `(${r(3)} - 0.5) * ${turn * 2}`, 0], children: options } };
};
const names = (n, ...v) => v.map((x) => n + x);
const on = (name, top, y, more = {}) => group(part(name, { tint: lit, ...more }), { type: "group", offset: [0, y, 0], children: [{ type: "choice", options: top.map((n) => ({ node: part(n, { tint: lit }) })) }] });
const STEP1 = "yP + 0.145", STEP2 = "yP + 0.325";
/** Steps in the window: front edge of the first at za, of the second at zb; bakery and florist have deeper ones (see root). laden-tmp/tiefe.mjs checks that the goods fit. */
const steps = [
  strip("ladenDielen", ["lr * 0.56", "lg * 0.67", "lb * 0.78"], [1.1, 1.1], [["-za", "yP"], ["-za", "yP + 0.135"], ["-za - 0.01", STEP1], ["-zb", STEP1], ["-zb", "yP + 0.315"], ["-zb - 0.01", STEP2], ["-pd", STEP2]].reverse(), { when: "gk >= 2", caps: true }),
];
/** Something hangs from the ceiling in the upper third of the window. y: its height, it ends 2 cm below the ceiling, or on a thread of that length. */
const hang = (names, spacing, z, more = {}) => { const { thread = 0, turn = 24, gaps = 0 } = more; const m = names.length, k = ++rows * 37;
  const one = (n) => { const d = tallOf(n); return group(part(n, { offset: [0, `yC - ${round(d + 0.015 + thread)} - dy`, 0], rotate: [0, `(rand(index * 3 + i + ${k}) - 0.5) * ${turn * 2}`, 0], tint: lit }),
    ...(thread ? [part("hang8", { offset: [0, `yC - ${round(thread + 0.02)} - dy`, 0], height: `${round(thread + 0.03)} + dy`, length: 0.004, width: 0.004 })] : [])); };
  const many = gaps ? `max(1, floor((length - 0.16) / ${gaps} * amount))` : `max(1, round((length - 0.2) / ${spacing}))`;   // gaps: between the things of a row with that spacing
  return { type: "repeat", count: gaps ? `${many} - 1` : many, step: [`(length - 0.2) / ${many}`, 0, 0], node: { type: "group", vars: { k: `(index + i * 2 + s + zz) % ${m}`, dy: `0.16 * rand(${k})` }, offset: [0, 0, z], children: names.map((n, j) => ({ type: "group", when: `k == ${j}`, children: [one(n)] })) } }; };
const MESH = { hang: "rlHang", hanger: "rlHanger" };
const tallOf = (n) => { const [, a, b] = n.match(/^([a-z]+)(\d+)$/); return models.models(MESH[a])[+b].size[1]; };
/** Small cards with prices along a step: at height y, close to its front edge z. */
const cards = (y, z, every, ...v) => row(names("tag", ...v), every, y, z, { turn: 9, gap: 0.10, play: 0.05 });
const display = { type: "group", children: [
  strip("ladenLack", ["dr", "dg", "db"], [1, 1], [["-pd", FLOOR], ["-pd", "yP - 0.02"], ["-pd + 0.01", "yP"], [-0.035, "yP"]], { when: "gk > 0" }),
  ...steps,
  { type: "group", when: "gk == 1", children: [
    row([...names("figure", 0, 2), "bust0", ...names("figure", 1, 3), "bust2"], 0.92, "yP", -0.61, { turn: 20 }),
    row([...names("shoes", 0, 1, 2, 3), ...names("bag", 0, 1, 2), ...names("fold", 0, 1, 2), on("stand2", ["shoes0", "bag2", "bag0"], 0.27, { height: 0.27, length: 0.30, width: 0.30 }), ...names("hat", 0, 1)], 0.46, "yP", -0.232, { turn: 26 }),
    cards("yP", -0.075, 0.42, 3, 1, 4),
    hang([...names("hanger", 1, 3, 0), "hang4", "hanger2"], 1.35, -0.62, { thread: 0.10, gaps: 0.92 }),
  ] },
  { type: "group", when: "gk == 2", children: [
    row([...names("show", 0, 1, 2, 3, 4)], 0.25, "yP", -0.187, { turn: 9, play: 0.02 }),
    row([...names("pile", 0, 1, 2), ...names("show", 1, 4)], 0.36, STEP1, -0.475, { turn: 7 }),
    row([...names("show", 0, 2, 3, 4), ...names("pile", 0, 2)], 0.29, STEP2, -0.745, { turn: 8, play: 0.02 }),
    cards("yP", -0.075, 0.30, 1, 0, 3),
    hang(["hang5", "hang3"], 1.1, -0.60, { turn: 5 }),
  ] },
  { type: "group", when: "gk == 3", children: [
    row([...names("bread", 0, 3, 7, 4), "cake2"], 0.56, "yP", -0.222, { turn: 2, play: 0.02 }),
    row([...names("bread", 5, 0, 1), ...names("cake", 0, 1)], 0.52, STEP1, -0.61, { turn: 3, play: 0.02 }),
    row([...names("bread", 1, 2, 6, 4), "cake0"], 0.52, STEP2, -0.985, { turn: 4, play: 0.02 }),
    cards("yP", -0.060, 0.30, 2, 0, 1), cards(STEP1, -0.435, 0.52, 0, 2),
    hang(["hang6", "hang6", "hang7"], 0.95, -0.42, { thread: 0.14 }),
  ] },
  { type: "group", when: "gk == 4", children: [
    row([...names("pot", 0, 2, 3, 4)], 0.40, "yP", -0.222, { turn: 180, play: 0.02 }),
    row([...names("pot", 3, 2, 0), ...names("bucket", 0)], 0.42, STEP1, -0.61, { turn: 180, play: 0.02 }),
    row([...names("pot", 5, 1), ...names("bucket", 1, 3, 2)], 0.48, STEP2, -0.985, { turn: 180, play: 0.02 }),
    cards("yP", -0.060, 0.40, 1, 0, 2),
    hang(["hang0", "hang1", "hang0"], 0.55, -0.50),
  ] },
  { type: "group", when: "gk == 5", children: [
    row([...names("china", 2, 4, 6, 7)], 0.37, "yP", -0.187, { turn: 18 }),
    row([...names("china", 0, 1, 5, 7)], 0.34, STEP1, -0.475, { turn: 8 }),
    row([...names("china", 0, 3, 1, 5)], 0.36, STEP2, -0.75, { turn: 14 }),
    cards("yP", -0.070, 0.34, 1, 0, 3),
    hang(["hang2", "hang3"], 1.0, -0.44, { turn: 8 }),
  ] },
  { type: "repeat", count: "max(1, round(length / 0.8))", step: ["length / max(1, round(length / 0.8))", 0, 0], node: { type: "group", offset: [0, "yC - 0.2", -0.30], rotate: [0, 180, 0], children: [part("lamp2"), part("glow1", { when: "lights", offset: [0, 0.046, -0.020], rotate: [24, 0, 0], tint: [5, 4.7, 4.1] })] } },
] };
const back = (name, node, every, z, more) => ({ type: "repeat", count: `max(0, floor((length - 0.1) / ${every}))`, step: [`(length - 0.1) / max(1, floor((length - 0.1) / ${every}))`, 0, 0], ...more, node: { type: "group", offset: [0, 0, z], children: [].concat(node) } });
/** Shelves along a stretch of the back wall: layouts v by chance, never the same beside each other, a little out of line. */
const shelves = (v) => ({ type: "repeat", count: "max(0, floor((length + 0.02) / 1.02))", step: ["length / max(1, floor((length + 0.02) / 1.02))", 0, 0], node: { type: "group", vars: { q: `(index + zz + s) % ${v.length}` }, offset: [0, FLOOR, 0], rotate: [0, "(rand(index * 3 + s) - 0.5) * 1.6", 0], children: v.map((x, k) => part("shelf" + x, { when: `q == ${k}`, height: "min(2.1, yC - 0.25)", tint: dim })) } });
const NOOK = 1.64;
// It faces down: what lies and faces up is drawn a little in front like paving, and then it showed through the side wall.
// The ceiling ends a hand before the side walls of the house, else its edge shows outside as a hairline.
const ceiling = inner("cl ? 0 : 0.1", "cr ? 0 : 0.1", strip("plaster", ["(ir + 1) * wk * 0.62", "(ig + 1) * wk * 0.58", "(ib + 1) * wk * 0.50"], [3, 3], [[0.05, "yC - 0.006"], ["-room - 0.5", "yC - 0.006"]], { id: "ceiling" }));
const behind = inner("cl ? room + 0.03 : 0.03", "cr ? room + 0.03 : 0.03", { type: "group", when: "length > 0.6", children: [
  ...[0, 1, 2, 3].map((v) => part("wall" + v, { when: `kw == ${v}`, length: "length", tile: true, height: `yC - ${FLOOR}`, offset: [0, FLOOR, "-room + 0.014"], tint: ["ir * wl * 1.05", "ig * wl * 0.97", "ib * wl * 0.84"] })),
  { type: "group", when: "gk > 0 && length > 2.2 && room > pd + 0.62", vars: { a: `(length - ${NOOK}) * (0.30 + 0.45 * rand(s * 5 + gk + 2))` }, children: [   // furniture of the trade, shelves on both sides of it
    { type: "group", offset: [`a + ${NOOK / 2} - length / 2`, FLOOR, "-room"], children: [0, 1, 2, 3, 4].map((v) => part("nook" + v, { when: `gk == ${[1, 3, 4, 2, 5][v]}`, offset: [0, 0, round(models.models("rlNook")[v].size[2] / 2 + 0.028)], tint: dim })) },
    ...[["0", `length - a + 0.04`], [`a + ${NOOK + 0.04}`, "0"]].map(([l, r]) => inner(l, r, { type: "group", when: "length > 1.0", offset: [0, 0, "-room + 0.205"], children: [[1, [2, 11, 6]], [2, [1, 12, 5]], [3, [3, 7]], [4, [9, 10]], [5, [4, 8]]].map(([g, v]) => ({ type: "group", when: `gk == ${g}`, children: [shelves(v)] })) })),
  ] },
  back("rail", { type: "choice", options: [0, 1].map((v) => ({ node: part("rail" + v, { rotate: [0, "(rand(index + s) - 0.5) * 24", 0], offset: [0, FLOOR, 0], tint: dim }) })) }, 2.6, "-(room + pd) / 2 + 0.16", { when: "gk == 1 && room > 2.1" }),
  back("pendant", [
    part("lamp0", { when: "gk < 3", offset: [0, "yC - 0.8", 0], tint: [1.25, 1.25, 1.25] }), part("lamp1", { when: "gk > 2", offset: [0, "yC - 0.8", 0], tint: ["lights ? 2.9 : 1.1", "lights ? 2.6 : 1.08", "lights ? 2.1 : 1"] }),
    part("glow0", { when: "lights && gk < 3", offset: [0, "yC - 0.78", 0], tint: [5, 4.5, 3.5] }), part("glow2", { when: "lights && gk < 3", offset: [0, "yC - 0.792", 0], tint: [2.6, 2.25, 1.65] }),
  ], 1.7, "-(room + pd) / 2 + 0.05", {}),
] });

// ---- awning, lettering, hanging sign -------------------------------------------------------------------------
const AW = "max(1, round(length / 2.2))";
// The cloth is built 2 m wide with its own sag, folds and dirt; drawn sizes: wall at z = 0, front rail 1.37 m in front of it.
const AZ = 0.815, AY = "yT - 0.745";
const awning = inner("mL", "mR", { type: "group", when: "awning != 'none'", vars: { na: AW, aw: `length / ${AW}` }, children: [
  { type: "group", when: "awning == 'out'", offset: [0, AY, AZ], children: [
    { type: "repeat", count: "na", step: ["aw", 0, 0], node: group(
      ...[0, 1, 2, 3, 4].flatMap((v) => [part("awning" + v, { when: `ka == ${v}`, length: "aw", tint: C("c") }), part("low" + v, { when: `ka == ${v}`, length: "aw", offset: [0, 0.230, 0.030], tint: ["cr1 * 1.9", "cg1 * 1.8", "cb1 * 1.6"] })]),
      part("arm0", { offset: ["0 - aw / 2 + 0.36", 0, 0] }), part("arm1", { offset: ["aw / 2 - 0.36", 0, 0] })) },
    ...[["arm2", "0 - length / 2 - 0.008"], ["arm3", "length / 2 + 0.008"]].flatMap(([n, x]) => [part(n, { offset: [x, 0.186, 0.664], height: 0.052, width: 0.084 }), part(n, { offset: [x, 0.667, -0.640], height: 0.10, width: 0.16 })]),
  ] },
  { type: "repeat", when: "awning == 'rolled'", count: "na", step: ["aw", 0, 0], node: group(...[0, 1, 2, 3, 4].map((v) => part("rolled" + v, { when: `ka == ${v}`, length: "aw", offset: [0, "yT - 0.30", 0.226], tint: C("c") }))) },
  { type: "group", when: "awning == 'rolled'", children: [["arm2", "0 - length / 2 - 0.008"], ["arm3", "length / 2 + 0.008"]].map(([n, x]) => part(n, { offset: [x, "yT - 0.09", 0.226], height: 0.125, width: 0.235 })) },
] });
const text = (k, more) => TEXTS.slice(2).map((_, v) => part("text" + v, { when: `tx == ${v}`, length: `${round(wide("rlText", v))} * ${k}`, height: `0.2 * ${k}`, width: 0.007, tint: C("t"), ...more }));
// The name on the fascia: its own letters and order for every trade (rlName). On the panes something else, smaller (rlGlassText).
const NAMES = TEXTS.slice(2).map((_, v) => round(wide("rlName", v))), TALL = TEXTS.slice(2).map((_, v) => round(models.models("rlName")[v].size[1]));
const signboard = { type: "group", when: "tx >= 0 && nk > 0.45", vars: { nk: "min(0.228 / nh, (L - mL - mR - 0.5) / nw_)" }, offset: ["(mL - mR) / 2", h(0.385), 0.1055], children: NAMES.map((w, v) => part("name" + v, { when: `tx == ${v}`, offset: [0, `0 - nh * nk / 2`, 0], length: `${w} * nk`, height: `${TALL[v]} * nk`, width: 0.0095, tint: C("t") })) };
const paneText = { type: "group", when: "onGlass && tx >= 0 && gk > 0 && length > 1", vars: { gt: "min(1.15, (length - 0.35) / 0.95)", gq: "(i + s) % 3 == 1 && gk == 1 ? 5 : gk == 1 ? 0 : gk == 2 ? 1 : gk == 3 ? 2 : gk == 4 ? 3 : 4" }, offset: [0, "yS + 0.55 + (yR - yS) * 0.10", 0.0060], children: [0, 1, 2, 3, 4, 5].map((v) => { const [a, b] = models.models("rlGlassText")[v].size; return part("pane" + v, { when: `gq == ${v}`, length: `${round(a)} * gt`, height: `${round(b)} * gt`, width: 0.002, tint: ["letters == 'black' ? 0.06 : 0.98", "letters == 'black' ? 0.06 : letters == 'gold' ? 0.76 : 0.97", "letters == 'black' ? 0.06 : letters == 'gold' ? 0.36 : 0.92"] }); }) };
const hanging = { type: "group", when: "hanging && s == 0", offset: ["-L / 2 + 0.55", "height + 0.08", "-out + 0.56"], children: [0, 1, 2, 3, 4].map((v) => part("sign" + v, { when: `gs == ${v}` })) };
const outdoors = { type: "group", when: "outside && !isD && i % 2 == 0 && length > 1.2", offset: ["(rand(i + 5) - 0.5) * (length - 1.2)", 0, 0.50], children: [
  { type: "group", when: "gk == 1", offset: [0, 0, 0.1], rotate: [0, "rand(i) * 8 - 4", 0], children: [part("rail1")] },
  { type: "group", when: "gk == 2", children: [part("stand1", { offset: [-0.05, 0, 0] }), part("stand1", { offset: [0.47, 0, 0.03], rotate: [0, 7, 0] }), part("pile0", { offset: [-0.14, 0.30, 0], rotate: [0, 8, 0] }), part("pile1", { offset: [0.14, 0.30, 0.01], rotate: [0, -11, 0] }), part("pile2", { offset: [0.46, 0.30, 0.02], rotate: [0, 15, 0] })] },
  { type: "group", when: "gk == 4", children: [part("bucket0", { offset: [-0.42, 0, 0.02] }), part("bucket2", { offset: [-0.02, 0, 0.06], rotate: [0, 70, 0] }), part("bucket1", { offset: [0.36, 0, 0], rotate: [0, 20, 0] }), part("stand1", { offset: [0.02, 0, -0.30] }), part("pot3", { offset: [-0.12, 0.30, -0.30] }), part("pot2", { offset: [0.14, 0.30, -0.28] })] },
  { type: "group", when: "gk == 5", children: [part("stand1", { rotate: [0, -5, 0] }), part("china5", { offset: [-0.12, 0.30, 0.02], rotate: [0, 40, 0] }), part("china4", { offset: [0.10, 0.30, 0] }), part("china3", { offset: [0.42, 0, 0.05], height: 0.52, length: 0.27, width: 0.27 })] },
] };

// ---- one side of the building --------------------------------------------------------------------------------
const X0 = "mL + 0.065 + nb * dw + (i - nb) * ww";
const count = { i: "index", nb: "nD > 0 ? max(0, min(nD, ceil((i - fi) / st))) : 0", x0: X0 };
const section = { type: "group",
  vars: {
    L: "length", s: "index", cl: "index > 0", cr: "index < count - 1", me: "ends == 'stone' ? 0.42 : 0", mc: "corner == 'stone' ? 0.56 : 0", mL: "cl ? mc : me", mR: "cr ? mc : me",
    A: `L - mL - mR - ${COL}`, dw: DOOR, nD: "side == s + 1 && A > dw + 0.8 ? min(doors, floor(A / (dw + 0.8))) : 0", nw: "max(1, round((A - nD * dw) / bay))", ww: "(A - nD * dw) / nw",
    N: "nw + nD", sp: "nD > 0 ? N / nD : 1", fi: "floor(doorAt * (sp - 0.01))", st: "max(1, floor(sp))",
  },
  children: [
    { type: "repeat", id: "columns", count: "N + 1", step: [0, 0, 0], node: { type: "group", vars: count, offset: ["x0 - L / 2", 0, 0], children: columns } },
    { type: "repeat", id: "bays", count: "N", step: [0, 0, 0], node: { type: "group", vars: { ...count, kd: "(i - fi) / st", isD: "nD > 0 && i >= fi && kd == floor(kd) && kd < nD", w: "isD ? dw : ww", gs: "6.5 + 4 * rand(i + s * 7)" }, children: [
      inner(`x0 + ${COL / 2}`, `L - x0 - w + ${COL / 2}`, window("(i + s) % 2 == 1", true), { when: "!isD" }),
      inner(`x0 + ${COL / 2}`, `L - x0 - w + ${COL / 2}`, paneText, { when: "!isD" }),
      inner("x0", "L - x0 - w", display, { when: "!isD" }),
      inner("x0", "L - x0 - w", outdoors, { when: "!isD" }),
      inner(`x0 + ${COL / 2}`, `L - x0 - w + ${COL / 2}`, entrance, { when: "isD" }),
    ] } },
    ceiling, behind, awning, signboard, hanging,
  ] };
/** Small things old houses collect, on the stone of a pier (its front at z = 0): bell plate and number beside the door, letter box, alarm box, cable. */
const fittings = (w) => ({ type: "group", when: "worn", children: [
  part("fit1", { offset: [`0 - ${w} * 0.20`, 1.28, 0.010] }), ...[2, 6, 7].map((v, k) => part("fit" + v, { when: `zz % 3 == ${k}`, offset: [`${w} * 0.14`, 1.62, 0.006] })),
  part("fit4", { offset: [`${w} * 0.40`, 0.62, 0.026], height: `height - ${HEAD} - 0.64` }), part("fit3", { offset: [`0 - ${w} * 0.16`, `height - ${HEAD} - 0.42`, 0.043] }),
] });
const NC = `max(1, round((height - ${HEAD}) / 0.46))`;
/** A pier of courses: sandstone with uneven courses, smooth painted render with fine grooves, or plain plaster. Every course is another one and turned by a quarter. */
const courses = (name, w, d) => ({ type: "repeat", count: NC, center: false, step: [0, `(height - ${HEAD}) / ${NC}`, 0], node: { type: "group", vars: { ph: `(height - ${HEAD}) / ${NC}`, kq: `floor(rand(index * 7 + s * 3 + ${name.length}) * 3)`, half: `kp == 0 && index > 0 && rand(index * 11 + s + ${name.length * 3}) < 0.42` }, children: [0, 1, 2].flatMap((t) => { const one = (v, more) => part("pier" + (t * 4 + v), { length: w, width: d, tint: t ? ["sr * 0.5 + 0.5", "sg * 0.5 + 0.5", "sb * 0.5 + 0.5"] : C("s"), ...more, when: `kp == ${t} && (${more.when})` });
  return [one(3, { when: "index == 0", height: "ph" }), ...[0, 1, 2].flatMap((v) => [one(v, { when: `index > 0 && !half && kq == ${v}`, height: "ph", rotate: [0, `90 * floor(rand(index * 5 + s) * 4)`, 0] }), one(v, { when: `half && kq == ${v}`, height: "ph * 0.40", rotate: [0, 90, 0] }), one((v + 1) % 3, { when: `half && kq == ${v}`, height: "ph * 0.60", offset: [0, "ph * 0.40", 0], rotate: [0, 180, 0] })])]; }) } });
const TW = TEXTS.slice(2).map((_, v) => round(wide("rlText", v)));

const general = {
  id: "shop-front", version: "0.1.0", name: { en: "Shop front", de: "Ladenfront" },
  description: { en: "A timber shop front with panes, entrance, goods, signs and awnings. Draw it along the wall, the street on the blue side.", de: "Eine Ladenfront aus Holz mit Schaufenstern, Eingang, Auslage, Schildern und Markise. An der Hauswand entlang zeichnen, die Straße auf der blauen Seite." },
  shape: "line", tags: ["shop", "town", "house"],
  params: {
    height: num(2.8, 4.6, 0.05, 3.4, "Höhe mit Gesims", "Height with cornice", "m"),
    bay: num(1.2, 3, 0.1, 2.1, "Breite der Schaufenster", "Width of the panes", "m"),
    sill: num(0.25, 1, 0.05, 0.5, "Höhe der Brüstung", "Height of the riser", "m"),
    out: num(0, 0.5, 0.05, 0.1, "Abstand vor der Hauswand", "Distance from the wall", "m"),
    room: num(0.9, 3.5, 0.1, 1.9, "Tiefe des Raums dahinter", "Depth of the room behind", "m"),
    doors: num(0, 3, 1, 1, "Türen", "Doors"),
    side: num(1, 8, 1, 1, "Türen in Seite Nr.", "Doors in side no."),
    doorAt: num(0, 1, 0.05, 0.5, "Lage der Tür", "Place of the door"),
    recess: num(0, 1.3, 0.05, 0.85, "Eingang zurückgesetzt", "Recessed entrance", "m"),
    open: yes(true, "Tür steht offen", "Door stands open"),
    old: yes(false, "Alte Sprossentür", "Old door with glazing bars"),
    pillar: pick("fluted", "Säulen", "Columns", [["fluted", "kanneliert", "Fluted"], ["turned", "gedrechselt", "Turned"], ["plain", "schlicht", "Plain"]]),
    transom: yes(false, "Oberlichter", "Transom lights"),
    foot: pick("panel", "Brüstung", "Riser", [["panel", "Füllungen", "Panels"], ["boards", "Bretter", "Boards"], ["stone", "Stein", "Stone"]]),
    ends: pick("none", "Enden", "Ends", [["none", "Säule", "Column"], ["stone", "Steinpfeiler", "Stone pier"]]),
    corner: pick("stone", "Ecken", "Corners", [["stone", "Steinpfeiler", "Stone pier"], ["wood", "Säule", "Column"]]),
    paint: pick("oxblood", "Anstrich", "Paint", [["oxblood", "Ochsenblut", "Oxblood"], ["brown", "Braun", "Brown"], ["green", "Dunkelgrün", "Dark green"], ["sage", "Salbei", "Sage"], ["blue", "Blaugrau", "Blue grey"], ["anthracite", "Anthrazit", "Anthracite"], ["cream", "Creme", "Cream"], ["white", "Weiß", "White"], ["grey", "Grau", "Grey"]]),
    frames: pick("same", "Fensterrahmen", "Window frames", [["same", "wie Anstrich", "as the paint"], ["white", "Weiß", "White"], ["cream", "Creme", "Cream"], ["anthracite", "Anthrazit", "Anthracite"]]),
    stone: pick("grey", "Stein", "Stone", [["grey", "Grau", "Grey"], ["sand", "Gelb", "Yellow"], ["red", "Rot", "Red"]]),
    lights: yes(true, "Licht im Laden", "Lights on"),
    amount: num(0.3, 1.5, 0.05, 1, "Menge der Ware", "Amount of goods"),
    text: pick("auto", "Schrift am Gesims", "Lettering on the cornice", TEXTS),
    letters: pick("gold", "Farbe der Schrift", "Colour of the lettering", [["gold", "Gold", "Gold"], ["cream", "Creme", "Cream"], ["white", "Weiß", "White"], ["black", "Schwarz", "Black"]]),
    pier: pick("auto", "Mauer an Ecke und Ende", "Wall at corner and end", [["auto", "nach Zufall", "By chance"], ["sandstone", "Sandstein", "Sandstone"], ["render", "glatt verputzt mit Fugen", "Smooth render with joints"], ["plaster", "schlichter Putz", "Plain plaster"]]),
    worn: yes(true, "Spuren der Zeit, Klingel, Kabel", "Wear, bell, cable"),
    onGlass: yes(false, "Schrift auch auf den Scheiben", "Lettering on the panes too"),
    hanging: yes(true, "Ausleger", "Hanging sign"),
    awning: pick("none", "Markise", "Awning", [["none", "keine", "None"], ["rolled", "eingerollt", "Rolled in"], ["out", "ausgefahren", "Out"]]),
    cloth: pick("plain", "Stoff der Markise", "Cloth of the awning", [["plain", "naturweiß", "Off-white"], ["straight", "naturweiß, gerade Kante", "Off-white, straight edge"], ["beige", "beige gestreift", "Beige stripes"], ["red", "rot gestreift", "Red stripes"], ["green", "grün gestreift", "Green stripes"], ["allred", "rot", "Red"]]),
    board: yes(true, "Tafel vor der Tür", "Blackboard by the door"),
    hours: yes(true, "Öffnungszeiten an der Tür", "Opening hours on the door"),
    outside: yes(false, "Ware auch draußen", "Goods outside too"),
  },
  parts: {
    ...set("column", "rlColumn", [0, 1, 2], any(0.3, 2.2)),
    bar: P("rlBar", [1, 0.045, 0.06], "x", undefined, { length: [0.1, 8], height: [0.3, 2], width: [0.5, 2] }),
    riser: P("rlRiser", [0.9, 0.36, 0.05], "x", { variant: 0 }, { length: [0.6, 1.35], height: [0.2, 2.5], width: [0.5, 2] }), riser2: P("rlRiser", [0.9, 0.36, 0.05], "x", { variant: 2 }, { length: [0.9, 1.7], height: [0.2, 2.5], width: [0.5, 2] }), riserB: P("rlRiser", [0.9, 0.36, 0.038], "x", { variant: 1 }, { length: [0.5, 1.5], height: [0.2, 2.5], width: [0.5, 2] }),
    plinth: P("rlPlinth", [0.9, 0.16, 0.11], "x", { variant: 0 }, { length: [0.5, 1.5], height: [0.3, 8], width: [0.5, 2] }), plinthHigh: P("rlPlinth", [0.9, 0.16, 0.11], "x", { variant: 1 }, { length: [0.5, 1.5], height: [0.3, 8], width: [0.5, 2] }),
    ...set("step", "rlStep", [0], any(0.4, 2)), ...set("mat", "rlMat", [0]), ...set("door", "rlDoor", [0, 1], any(0.7, 1.3)), ...set("handle", "rlHandle", [0, 1, 2]), ...set("pier", "rlPier", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], any(0.3, 1.6)), ...set("kerb", "rlKerb", [0, 1, 2, 3], any(0.5, 1.6)), ...set("weed", "rlWeed", [0, 1, 2, 3]), ...set("chip", "rlChip", [0, 1, 2, 3], any(0.2, 5)), ...set("fit", "rlFit", [1, 2, 3, 4, 6, 7]),
    ...set("awning", "rlAwning", [0, 1, 2, 3, 4]), ...set("low", "rlAwningLow", [0, 1, 2, 3, 4]), ...set("rolled", "rlAwningIn", [0, 1, 2, 3, 4]), ...set("arm", "rlAwningArm", [0, 1, 2, 3]),
    ...set("name", "rlName", NAMES.map((_, v) => v), any(0.3, 2)), ...set("pane", "rlGlassText", [0, 1, 2, 3, 4, 5], any(0.2, 3)), ...set("sign", "rlSign", [0, 1, 2, 3, 4]), ...set("board", "rlBoard", [0, 1, 2, 3, 4, 5]), ...set("hours", "rlHours", [1]),
    ...set("lamp", "rlLamp", [0, 1, 2]), ...set("glow", "rlGlow", [0, 1, 2]), ...set("wall", "rlWall", [0, 1, 2, 3], any(0.3, 2)), ...set("nook", "rlNook", [0, 1, 2, 3, 4]), ...set("hang", "rlHang", [0, 1, 2, 3, 4, 5, 6, 7]), hang8: P("rlHang", [0.004, 1, 0.004], "y", { variant: 8 }, { length: [0.5, 2], width: [0.5, 2], height: [0.1, 3] }), ...set("hanger", "rlHanger", [0, 1, 2, 3]), ...set("tag", "rlTag", [0, 1, 2, 3, 4]), ...set("stand", "rlStand", [1, 2]), ...set("shelf", "rlShelf", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], any(0.5, 1.5)),
    ...set("figure", "rlFigure", [0, 1, 2, 3]), ...set("bust", "rlBust", [0, 2]), ...set("rail", "rlRail", [0, 1]), ...set("shoes", "rlShoes", [0, 1, 2, 3]), ...set("bag", "rlBag", [0, 1, 2]), ...set("fold", "rlFold", [0, 1, 2]), ...set("hat", "rlHat", [0, 1]),
    ...set("show", "rlBookShow", [0, 1, 2, 3, 4]), ...set("pile", "rlBookPile", [0, 1, 2]), ...set("bread", "rlBread", [0, 1, 2, 3, 4, 5, 6, 7]), ...set("cake", "rlCake", [0, 1, 2]),
    ...set("pot", "rlPot", [0, 1, 2, 3, 4, 5]), ...set("bucket", "rlBucket", [0, 1, 2, 3]), ...set("china", "rlChina", [0, 1, 2, 3, 4, 5, 6, 7]),
  },
  root: { type: "group",
    vars: {
      yT: `height - ${HEAD}`, yS: "min(sill, yT - 1)", yR: "transom ? yT - 0.44 : yT", yC: `height - ${HEAD} + 0.1`, yP: "yS - 0.03", gk: "0", pd: "min(gk == 3 || gk == 4 ? 1.16 : 0.9, room - 0.05)", za: "gk == 3 || gk == 4 ? 0.41 : 0.34", zb: "gk == 3 || gk == 4 ? 0.80 : 0.60",  rc: "min(recess, room - 0.2)", kc: "pillar == 'fluted' ? 0 : pillar == 'turned' ? 1 : 2",
      ...colour("p", "paint", PAINT), ...colour("q", "frames", { same: [0, 0, 0], white: PAINT.white, cream: PAINT.cream, anthracite: PAINT.anthracite }), fr: "frames == 'same' ? pr : qr", fg: "frames == 'same' ? pg : qg", fb: "frames == 'same' ? pb : qb",
      ...colour("s", "stone", STONE),
    },
    children: [{ type: "group", offset: [0, 0, "out"],
      vars: {
        
        ...Object.fromEntries([["ir", [0.66, 0.95, 0.46, 1.00, 0.70, 0.86]], ["ig", [0.61, 0.80, 0.54, 0.85, 0.78, 0.66]], ["ib", [0.53, 0.62, 0.44, 0.62, 0.64, 0.54]]].map(([n, v]) => [n, v.slice(0, -1).map((x, q) => `gk == ${q} ? ${x}`).join(" : ") + ` : ${v.at(-1)}`])),
        zz: "floor(rand(77) * 59.9)", wl: "lights ? (awning == 'out' ? 3.1 : 2.6) : 0.85", wk: "lights ? (awning == 'out' ? 1.45 : 1.22) : 0.6", kw: "gk == 3 ? 2 : gk == 2 ? 3 : gk == 5 ? 1 : 0", lr: "lights ? (awning == 'out' ? 3.35 : 2.70) : 1.05", lg: "lights ? (awning == 'out' ? 3.04 : 2.45) : 1.04", lb: "lights ? (awning == 'out' ? 2.50 : 2.02) : 1", mr: "lights ? (awning == 'out' ? 2.60 : 2.10) : 0.8", mg: "lights ? (awning == 'out' ? 2.28 : 1.84) : 0.79", mb: "lights ? (awning == 'out' ? 1.78 : 1.44) : 0.76", dr: "0.27 * lr", dg: "0.255 * lg", db: "0.235 * lb",
        gs: "gk > 0 ? gk - 1 : -1", gb: "text == 't5' || text == 't6' ? 1 : gk == 3 ? 0 : gk == 2 ? 3 : gk > 3 ? gk : 2",
        tx: `text == 'none' ? -1 : text == 'auto' ? gk - 1 : ${TEXTS.slice(3).map(([id], v) => `text == '${id}' ? ${v + 1}`).join(" : ")} : 0`, nw_: `${NAMES.slice(0, -1).map((w, v) => `tx == ${v} ? ${w}`).join(" : ")} : ${NAMES.at(-1)}`, nh: `${TALL.slice(0, -1).map((w, v) => `tx == ${v} ? ${w}`).join(" : ")} : ${TALL.at(-1)}`, kp: "pier == 'sandstone' ? 0 : pier == 'render' ? 1 : pier == 'plaster' ? 2 : floor(rand(41) * 2.999)", chipY: `foot == 'stone' ? yS + 0.01 : ${FLOOR} + 0.012`, chipZ: "kc == 2 ? 0.0662 : 0.0665",
        ...colour("t", "letters", LETTER), ka: "cloth == 'plain' || cloth == 'allred' ? 0 : cloth == 'beige' ? 1 : cloth == 'red' ? 2 : cloth == 'green' ? 3 : 4", cr_: "1", ...Object.fromEntries([["cr", 0.50], ["cg", 0.12], ["cb", 0.09]].map(([n, x]) => [n + "1", `cloth == 'allred' ? ${x} : 1`])),
      },
      children: [
      ...cornice, ...room,
      { type: "along", id: "sides", spacing: 1000, height: "height", between: section,
        corner: { type: "group", children: [
          { type: "group", when: "corner == 'stone'", offset: [0, 0, "-0.25 / cos(bend / 2)"], rotate: [0, "-bend / 2", 0], vars: { s: "index" }, children: [courses("courseCorner", 0.62, 0.62), { type: "group", children: [{ type: "group", offset: [0, 0, 0.311], children: [fittings(0.62)] }] }] },
        ] },
        ...Object.fromEntries([["start", 1], ["end", -1]].map(([k, s]) => [k, { type: "group", when: "ends == 'stone'", offset: [s * 0.21, 0, -0.13], vars: { s: s > 0 ? 3 : 8 }, children: [courses("course" + k, 0.42, 0.42), ...(k === "end" ? [{ type: "group", when: "count < 2", offset: [0, 0, 0.211], children: [fittings(0.42)] }] : [])] }])) },
    ] }] },
};
// cleaner names for the colour of the cloth
Object.assign(general, JSON.parse(JSON.stringify(general).replaceAll('["cr","cg","cb"]', '["cr1","cg1","cb1"]').replace('"cr_":"1",', "")));
/** The front for one trade (number in GOODS): the general one without everything that belongs to the others. A kit may have 128 parts and 32 settings. */
const trade = (g) => {
  const [id, de, en] = GOODS[g], kit = structuredClone(general), may = { gk: [g], gs: [g - 1], kw: [{ 3: 2, 2: 3, 5: 1 }[g] ?? 0], gq: g === 1 ? [5, 0] : [g - 1], gb: [1, g === 3 ? 0 : g === 2 ? 3 : g > 3 ? g : 2] };
  const sure = (clause) => { const m = clause.match(/^\s*(gk|gs|kw|gq|gb)\s*(==|>=|<=|<|>)\s*(\d+)\s*$/); if (!m) return null;
    const ok = may[m[1]].map((v) => ({ "==": v === +m[3], ">=": v >= +m[3], "<=": v <= +m[3], "<": v < +m[3], ">": v > +m[3] })[m[2]]); return ok.every(Boolean) ? true : ok.some(Boolean) ? null : false; };
  const prune = (n) => { if (Array.isArray(n)) return n.map(prune).filter((x) => x !== undefined); if (!n || typeof n !== "object") return n;
    if (typeof n.when === "string" && !n.when.includes("||")) { const c = n.when.split("&&").map((x) => [x.trim(), sure(x)]); if (c.some(([, x]) => x === false)) return undefined;
      const rest = c.filter(([, x]) => x === null).map(([x]) => x); if (rest.length) n = { ...n, when: rest.join(" && ") }; else { n = { ...n }; delete n.when; } }
    const out = {}; for (const [k, v] of Object.entries(n)) { const q = prune(v); if (q === undefined) { if (k === "node" || k === "between") return undefined; continue; } out[k] = q; }
    return Array.isArray(out.children) && out.type === "group" && !out.children.length ? undefined : out; };
  kit.root = prune(kit.root);
  const used = new Set(); JSON.stringify(kit.root, (k, v) => { if (k === "part") [].concat(v).forEach((x) => used.add(typeof x === "string" ? x : x.part)); return v; });
  kit.parts = Object.fromEntries(Object.entries(general.parts).filter(([n]) => used.has(n)));
  kit.root.vars.gk = String(g);
  kit.id = "shop-front-" + id; kit.name = { en: `Shop front, ${en}`, de: `Ladenfront, ${de}` };
  if (!g) { kit.params.text.default = "none"; for (const k of ["amount", "outside", "onGlass"]) delete kit.params[k]; }
  return kit;
};
export const ladenfronten = GOODS.map((_, g) => trade(g));
const ladenfront = general;

// ---- signs and goods one by one -----------------------------------------------------------------------------
const SANS = TEXTS.slice(2).map((_, v) => round(wide("rlTextSans", v)));
const KINDS = [["letters", "Schrift an der Wand", "Lettering on the wall"], ["hanging", "Ausleger", "Hanging sign"], ["board", "Kreidetafel", "Blackboard"], ["hours", "Öffnungszeiten", "Opening hours"], ["menu", "Speisekarte", "Menu case"]];
const again = (q) => q.options.map((o) => [o.value, o.label.de, o.label.en]);
const nth = (list, name) => list.slice(0, -1).map((w, v) => `${name} == ${v} ? ${w}`).join(" : ") + ` : ${list.at(-1)}`;
const top = (d) => `tall * 1.75 + ${d}`, low = (d) => `${d} - tall * 0.75`;
export const ladenschild = {
  id: "shop-sign", version: "0.1.0", name: { en: "Shop sign", de: "Ladenschild" }, shape: "spot", tags: ["shop", "town", "sign"], defaultSize: [3, 0.5, 0.3],
  description: { en: "Lettering, hanging sign, blackboard, opening hours or menu case. The wall is at the back, the blackboard stands on the ground.", de: "Schrift, Ausleger, Kreidetafel, Öffnungszeiten oder Speisekarte. Die Wand ist hinten, die Tafel steht auf dem Boden." },
  params: {
    kind: pick("letters", "Art", "Kind", KINDS), up: num(0, 12, 0.05, 2.6, "Höhe über dem Boden", "Height above the ground", "m"),
    text: pick("t0", "Schrift", "Lettering", TEXTS.slice(2)), face: pick("own", "Schriftart", "Typeface", [["own", "eigene Schrift mit Namen", "Own letters with a name"], ["serif", "mit Serifen", "Serif"], ["sans", "ohne Serifen", "Sans serif"]]),
    tall: num(0.06, 0.6, 0.01, 0.2, "Höhe der Buchstaben", "Height of the letters", "m"), letters: pick("gold", "Farbe der Schrift", "Colour of the lettering", again(ladenfront.params.letters)),
    plate: yes(true, "Brett hinter der Schrift", "Board behind the lettering"), paint: pick("green", "Farbe des Bretts", "Colour of the board", again(ladenfront.params.paint)),
    sort: pick("fashion", "Bild", "Picture", [["fashion", "Mode", "Fashion"], ["books", "Bücher", "Books"], ["bakery", "Bäckerei", "Bakery"], ["flowers", "Blumen", "Flowers"], ["china", "Geschirr", "China"], ["cafe", "Café", "Café"]]),
  },
  parts: { ...set("text", "rlText", TW.map((_, v) => v), any(0.25, 3.5)), ...set("sans", "rlTextSans", SANS.map((_, v) => v), any(0.25, 3.5)), ...set("name", "rlName", NAMES.map((_, v) => v), any(0.25, 3.5)), ...set("sign", "rlSign", [0, 1, 2, 3, 4, 5]), ...set("board", "rlBoard", [0, 1, 2, 3, 4, 5]), ...set("hours", "rlHours", [0]), ...set("menu", "rlMenu", [0]) },
  root: { type: "group", vars: { k: "tall / 0.2", sf: "face == 'sans'", of: "face == 'own'", gs: "sort == 'fashion' ? 0 : sort == 'books' ? 1 : sort == 'bakery' ? 2 : sort == 'flowers' ? 3 : sort == 'china' ? 4 : 5", gb: "gs == 0 ? 2 : gs == 1 ? 3 : gs == 2 ? 0 : gs == 3 ? 4 : gs == 4 ? 5 : 1",
    tx: TEXTS.slice(2, -1).map(([id], v) => `text == '${id}' ? ${v}`).join(" : ") + " : 9", tw: nth(TW, "tx"), td: nth(SANS, "tx"), tn: nth(NAMES, "tx"), ...colour("t", "letters", LETTER), ...colour("p", "paint", PAINT) }, children: [
    { type: "group", when: "kind == 'letters'", vars: { lw: "(of ? tn : sf ? td : tw) * k" }, offset: [0, "up", 0], children: [
      { type: "along", when: "plate", spacing: 1000, margin: ["(length - lw) / 2 - tall * 0.9", "(length - lw) / 2 - tall * 0.9"], height: 1, width: 0.05, between: group(strip("ladenLack", C("p"), [1, 1],
        [[-0.02, top(0.03)], [0.014, top(0.022)], [0.021, top(0.014)], [0.021, top(0.004)], [0.011, top(-0.006)], [0.001, top(-0.012)], [0.001, low(0.012)], [0.011, low(0.006)], [0.021, low(-0.004)], [0.021, low(-0.014)], [0.014, low(-0.022)], [-0.02, low(-0.03)]], { caps: true })) },
      { type: "group", offset: [0, 0, "plate ? 0.0295 : 0.0035"], children: [...NAMES.map((w, v) => part("name" + v, { when: `of && tx == ${v}`, offset: [0, "tall * 0.5 - " + `${TALL[v]} * k / 2`, 0], length: `${w} * k`, height: `${TALL[v]} * k`, width: 0.0095, tint: C("t") })), ...TW.map((w, v) => part("text" + v, { when: `!sf && !of && tx == ${v}`, length: `${w} * k`, height: "tall", width: 0.007, tint: C("t") })), ...SANS.map((w, v) => part("sans" + v, { when: `sf && tx == ${v}`, length: `${w} * k`, height: "tall", width: 0.007, tint: C("t") }))] },
    ] },
    { type: "group", when: "kind == 'hanging'", offset: [0, "up", 0.43], children: [0, 1, 2, 3, 4, 5].map((v) => part("sign" + v, { when: `gs == ${v}` })) },
    { type: "group", when: "kind == 'board'", children: [0, 1, 2, 3, 4, 5].map((v) => part("board" + v, { when: `gb == ${v}` })) },
    part("hours0", { when: "kind == 'hours'", offset: [0, "up", 0.006] }), part("menu0", { when: "kind == 'menu'", offset: [0, "up", 0.056] }),
  ] },
};
/** Every single piece of goods and shop furniture: what it is, which mesh, how many variants. */
const WARE = [["figure", "Schaufensterpuppe", "Mannequin", "rlFigure", 4], ["bust", "Schneiderbüste", "Tailor's bust", "rlBust", 3], ["hanger", "Kleidung am Bügel", "Clothes on a hanger", "rlHanger", 6], ["rail", "Kleiderständer", "Clothes rail", "rlRail", 2], ["fold", "gefaltete Kleidung", "Folded clothes", "rlFold", 3], ["shoes", "Schuhe", "Shoes", "rlShoes", 4], ["bag", "Tasche", "Bag", "rlBag", 3], ["hat", "Hut", "Hat", "rlHat", 2],
  ["books", "Bücher, stehend", "Books, standing", "rlBooks", 4], ["pile", "Bücherstapel", "Pile of books", "rlBookPile", 4], ["show", "Buch, aufgestellt", "Book on a stand", "rlBookShow", 5], ["bread", "Brot und Brötchen", "Bread and rolls", "rlBread", 8], ["cake", "Kuchen", "Cake", "rlCake", 3], ["pot", "Topfpflanze", "Potted plant", "rlPot", 6], ["bucket", "Eimer mit Blumen", "Bucket of flowers", "rlBucket", 4], ["china", "Geschirr", "Tableware", "rlChina", 8],
  ["stand", "Tisch, Kiste, Podest", "Table, crate, plinth", "rlStand", 5], ["shelf", "Regal", "Shelf", "rlShelf", 13], ["nook", "Ladeneinrichtung", "Shop furnishing", "rlNook", 5], ["hang", "Hängende Dekoration", "Hanging decoration", "rlHang", 8], ["tag", "Preisschild", "Price tag", "rlTag", 5], ["fit", "Kleines an der Hauswand", "Small things on the wall", "rlFit", 8], ["lamp", "Ladenlampe", "Shop lamp", "rlLamp", 3]];
const upto = (n) => Array.from({ length: n }, (_, v) => v);
export const ladenware = {
  id: "shop-goods", version: "0.1.0", name: { en: "Shop goods", de: "Ware und Ladenmöbel" }, shape: "spot", tags: ["shop", "town", "goods"], defaultSize: [1, 1, 1],
  description: { en: "One piece of goods or shop furniture: clothes, books, bread, flowers, tableware, tables, shelves.", de: "Ein einzelnes Stück Ware oder Ladenmöbel: Kleidung, Bücher, Brot, Blumen, Geschirr, Tische, Regale." },
  params: { kind: pick("figure", "Was", "What", WARE.map(([id, de, en]) => [id, de, en])), look: num(0, 13, 1, 0, "Ausführung (0 = nach Zufall)", "Version (0 = by chance)"), up: num(0, 6, 0.01, 0, "Höhe über dem Boden", "Height above the ground", "m") },
  parts: Object.assign({}, ...WARE.map(([id, , , mesh, n]) => set(id, mesh, upto(n)))),
  root: { type: "group", offset: [0, "up", 0], vars: { pickd: "look > 0 ? look - 1 : floor(rand(3) * 359.9)" }, children: WARE.map(([id, , , , n]) => ({ type: "group", when: `kind == '${id}'`, vars: { v: `mod(pickd, ${n})` }, children: upto(n).map((v) => part(id + v, { when: `v == ${v}` })) })) },
};

// ---- the sample: shops in houses of the old town, with the other side of the street for the glass to mirror -------
const line = (...points) => ({ type: "line", points: points.map(([x, z]) => [x, 0, z]), closed: false });
const box = (x0, x1, h, d, z = 0, angle = 0) => ({ type: "spot", position: [(x0 + x1) / 2, 0, angle ? z + d / 2 : z - d / 2], angle, size: [x1 - x0, h, d] });
const { altstadthaus, altstadthausLeicht } = await import("./altstadt.mjs");
const house = (x0, x1, h, d, params) => ({ kit: "old-town-house", shape: box(x0, x1, h, d), params: { groundHeight: 3.5, jetty: 0.1, side1: "closed", side3: "closed", ground: "front", ...params } });
const over = (x0, x1, h, params) => ({ kit: "old-town-house-light", shape: box(x0, x1, h, 8, 15, 180), params: { groundHeight: 3.3, side1: "closed", side3: "closed", side2: "closed", ...params } });
const shop = (points, { goods = "empty", ...params }, name) => ({ kit: "shop-front-" + (goods === "none" ? "empty" : goods), shape: line(...points), params, name });
export const kits = [...ladenfronten, ladenschild, ladenware, altstadthaus, altstadthausLeicht];
export const covers = [];
export const structures = [
  shop([[0.03, 0], [7.17, 0], [7.17, -4.9]], { goods: "fashion", ends: "stone", hanging: true, onGlass: true }, "Ecke"), house(0, 7.2, 12.5, 7, { floors: 3, ground: "open", side1: "windows" }),
  shop([[11.03, 0], [16.97, 0]], { goods: "bakery", paint: "green", pillar: "turned", transom: true, awning: "out", cloth: "red", ends: "stone", stone: "sand", old: true, open: false, foot: "boards", letters: "cream" }, "Bäckerei"), house(11, 17, 13.5, 8, { pitch: 42, floors: 3, style: "plaster", wall: "yellow", ground: "front", roof: "side", dormers: 2 }),
  shop([[17.03, 0], [22.47, 0]], { goods: "books", paint: "blue", doorAt: 0, outside: true }, "Bücher"), house(17, 22.5, 13, 8, { floors: 3, wood: "brown", wall: "cream" }),
  shop([[22.53, 0], [27.97, 0]], { goods: "flowers", paint: "sage", doorAt: 1, awning: "out", cloth: "straight", foot: "stone", outside: true, letters: "white", pillar: "plain" }, "Blumen"), house(22.5, 28, 12, 8, { floors: 3, style: "slate" }),
  shop([[28.03, 0], [33.47, 0]], { goods: "china", paint: "cream", awning: "rolled", cloth: "green", letters: "black" }, "Porzellan"), house(28, 33.5, 13.5, 8, { floors: 4, wall: "white", wood: "black" }),
  over(-12, -5.5, 13, { pitch: 42, floors: 3, style: "plaster", wall: "cream", roof: "side" }), over(-5.5, 1.5, 12.5, { floors: 3, wood: "oxblood" }), over(1.5, 7, 10.5, { floors: 3, style: "slate" }), over(7, 13.5, 13, { floors: 4, wall: "yellow", wood: "brown" }), over(13.5, 19, 13, { pitch: 42, floors: 3, style: "plaster", wall: "rose", roof: "side" }),
  over(19, 26, 12.5, { floors: 3, wood: "red" }), over(26, 32, 11, { floors: 3, style: "plaster", wall: "white" }), over(32, 39, 12.5, { floors: 3, wood: "black", wall: "cream" }),
];

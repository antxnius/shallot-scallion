// Sample of the front doors: node look.mjs tueren ground
import { lin, num, pick, P, group, colour } from "./stadthaus.mjs";
const part = (p, more) => ({ type: "part", part: p, ...more }), any = { length: [0.3, 3], height: [0.5, 2], width: [0.3, 3] };
export const DOOR = { brown: lin("#6b4630"), green: lin("#37503f"), oxblood: lin("#74302b"), blue: lin("#41586b"), grey: lin("#7d8285"), white: [0.9, 0.9, 0.87] };
export const SAND = { red: lin("#c3a596", 1.1), grey: [0.9, 0.9, 0.88], yellow: lin("#d6c8ab", 1.1), white: [1.25, 1.24, 1.2] };
export const doorParts = { ...Object.fromEntries([0, 1, 2].map((v) => ["rd" + v, P("rdDoor", [1.1, 2.4, v === 1 ? 0.17 : 0.153], "y", { variant: v }, any)])), ...Object.fromEntries([0, 1].map((v) => ["rs" + v, P("rdDoorStone", [1.46, 2.6, v ? 0.234 : 0.174], "y", { variant: v }, any)])), rstep0: P("rdDoorStep", [1.5, 0.15, 0.42], "x", { variant: 0 }, any), rstep1: P("rdDoorStep", [1.5, 0.15, 0.42], "x", { variant: 1 }, any) };
const sample = { id: "door-sample", version: "0.1.0", name: { en: "Front door", de: "Haustür" }, shape: "spot", defaultSize: [1.5, 2.8, 0.5], params: { kind: num(0, 2, 1, 0, "Art", "Kind"), stoneKind: num(0, 1, 1, 0, "Gewände", "Surround"), paint: pick("brown", "Farbe", "Colour", Object.keys(DOOR).map((k) => [k, k, k])), stone: pick("red", "Stein", "Stone", Object.keys(SAND).map((k) => [k, k, k])) }, parts: { ...doorParts },
  root: { type: "group", vars: { ...colour("d", "paint", DOOR), ...colour("s", "stone", SAND) }, children: [
    { type: "along", spacing: 1000, height: "height", width: 0.3, offset: [0, 0, -0.15], between: { type: "strip", on: "outline", material: "plasterSide", uv: [3, 3], step: 1000, smooth: false, profile: [[0, 3.2], [0, 0]] } },
    { type: "group", offset: [0, 0.15, 0], children: [...[0, 1, 2].map((v) => part("rd" + v, { when: `kind == ${v}`, offset: [0, 0, 0.04], tint: ["dr", "dg", "db"] })), ...[0, 1].map((v) => part("rs" + v, { when: `stoneKind == ${v}`, tint: ["sr", "sg", "sb"] }))] },
    ...[0, 1].map((v) => part("rstep" + v, { when: `stoneKind == ${v}`, offset: [0, 0, 0.21], tint: [0.9, 0.9, 0.9] })),
  ] } };
export const kits = [sample], covers = [];
export const structures = [[0, 0, "brown", "red"], [1, 1, "green", "grey"], [2, 0, "oxblood", "yellow"], [1, 0, "blue", "red"], [0, 1, "white", "white"]].map(([kind, stoneKind, paint, stone], i) => ({ kit: "door-sample", shape: { type: "spot", position: [(i - 2) * 2.2, 0, 0], angle: 0, size: [2.2, 3.2, 0.5] }, params: { kind, stoneKind, paint, stone } }));

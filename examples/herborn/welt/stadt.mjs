// The small Herborn: the market and the old town around it, town hall, Hohe Schule, church and castle inside a town wall, and the land outside.
import * as markt from "./markt.mjs"; import * as rathaus from "./rathaus.mjs"; import * as schule from "./schule.mjs"; import * as kirche from "./kirche.mjs"; import * as schloss from "./schloss.mjs"; import * as mauer from "./mauer.mjs"; import * as umland from "./umland.mjs";
/** Houses of the market module that stand in the way of the wall, the church or the castle, or lonely at the edge. Schulhofstraße 3 is the Hohe Schule. */
const AWAY = /^(Schulberg [46]|Schulhofstraße 3|Haus (140|1189|1015|17|494|112|815|901|314|453)|Nebenhaus (1087|979|396|415|588|126|266|649|134|1016|1155|302|52|290|132|1199|228))$/;
/** Kornmarkt 22 closes the square to the south. */
const MOVED = { "Kornmarkt 22": { position: [5, 0, 57], angle: -170 } };
/** Sides that were hidden by a neighbour who is gone: they get windows, see werkzeug/FENSTER-REGEL.md. Sides: 1 right, 2 back, 3 left. */
const FREE = { "Schuhmarkt 1a": [2], "Marktplatz 5": [3], "Hauptstraße 44": [2], "Hauptstraße 57": [2], "Mühlgasse 30": [2], "Hauptstraße 63": [1, 2], "Hauptstraße 59": [2], "Kornmarkt 2": [2], "Hauptstraße 60": [3], "Hauptstraße 53": [2], "Kornmarkt 5": [2], "Schuhmarkt 2": [2], "Hauptstraße 50": [2, 3], "Kornmarkt 3": [2], "Hauptstraße 55": [2], "Haus 448": [2, 3], "Haus 553": [1], "Hauptstraße 38": [2], "Schulhofstraße 2": [2], "Mühlgasse 25": [1], "Hauptstraße 47": [2], "Schuhmarkt 4": [3], "Mühlgasse 32": [2], "Mühlgasse 34": [3], "Mühlgasse 21": [2, 3], "Bahnhofstraße 25": [3], "Kornmarkt 10": [2], "Hauptstraße 49A": [1], "Hauptstraße 65": [1, 2, 3], "Hauptstraße 58": [3], "Hauptstraße 35": [2], "Haus 1242": [1], "Kornmarkt 7": [3], "Mühlgasse 29": [3] };
/** The large houses at the edge get wider fields: fewer windows, quieter timber. */
const CALM = { bay: 1.15, ornament: "struts" };
const LOOKS = { "Mühlgasse 29": { overhang: 0.1 }, "Mühlgasse 24": CALM, "Hauptstraße 38": CALM, "Hauptstraße 29": CALM, "Hauptstraße 58": CALM, "Kornmarkt 22": { style: "slate", wall: "white", wood: "oxblood", trim: "white", axes0: 5, axes1: 2, axes2: 4, axes3: 2, attic: 1, dormers: 3, ornament: "none", ground: "door", door: 0.5 }, "Hauptstraße 25": { axes2: 3, axes1: 1 }, "Hauptstraße 27": { axes1: 1 }, "Kornmarkt 15": { axes0: 4 }, "Hauptstraße 32": { axes1: 2, axes3: 2 } };
const fit = (s) => ({ ...s, shape: { ...s.shape, ...MOVED[s.name] }, params: { ...s.params, ...Object.fromEntries((FREE[s.name] ?? []).map((i) => ["side" + i, "windows"])), ...LOOKS[s.name] } });
const town = markt.structures.filter((s) => !AWAY.test(s.name)).map(fit);
const parts = [{ kits: markt.kits, structures: town }, rathaus, schule, kirche, schloss, mauer, umland];
const all = parts.flatMap((p) => p.structures), used = new Set(all.map((s) => s.kit));
export const structures = all, kits = [...new Map(parts.flatMap((p) => p.kits).filter((k) => used.has(k.id)).map((k) => [k.id, k])).values()];

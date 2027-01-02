// What one bumps into. solid(kit) gives the pieces of a kit their boxes: a house is one block up to its eaves, things get a box as slim as they are.
const SLIM = { rpLampBase: [0.34, 3, 0.34], rpSignPole: [0.14, 3, 0.14], rpTreeWood: [0.4, 2.6, 0.4], rpParasolFoot: [0.5, 1, 0.5], rpTable: [0.6, 0.75, 0.6], rpBollard: "box", rpBench: "box", rpPlanter: "box", rpBin: "box", rpHydrant: "box", rpBoxTree: "box", rpBikeStand: "box", rpMenuBoard: "box", rpBasin: "box", rpChairWicker: [0.45, 0.8, 0.45], rpChairFold: [0.4, 0.8, 0.4] };
export function solid(kit) {
  const k = structuredClone(kit);
  for (const p of Object.values(k.parts ?? {})) { const c = SLIM[p.mesh.replace(/\.\d+$/, "")]; if (c && !p.collider) p.collider = c === "box" ? "box" : { size: c, offset: [0, 0, 0] }; }
  if (k.id.startsWith("old-town-house")) k.root.collider = { size: ["length", "max(2, ev)", "width"], offset: [0, 0, 0] };
  return k;
}

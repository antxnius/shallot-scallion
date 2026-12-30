// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// List of all meshes in the part library. The shapes themselves are in meshes.ts.

import type { Axis, Localized, Range, Vec3 } from "../core/types.ts";
import type { MaterialName } from "./materials.ts";

export type PartGroup = "timber" | "wall" | "stone" | "roof" | "plant" | "goods" | "misc";

export type PartInfo = {
  mesh: string;
  group: PartGroup;
  name: Localized;
  /** Suggested size [length X, height Y, width Z]; every other size works as well. */
  size: Vec3;
  /** Natural main axis (grain). Kits must repeat it in PartDef.axis unless it is "x". */
  axis: Axis;
  material: MaterialName;
  /** Suggested scale range along the main axis. */
  tolerance: Range;
  /** Number of different looks: options.variant from 0 to variants - 1. */
  variants: number;
  /** Orientation and options. */
  notes: string;
  /** Extra options besides `variant`, with their default. */
  options?: Record<string, number | string | boolean>;
};

const def = (
  group: PartGroup,
  mesh: string,
  en: string,
  de: string,
  size: Vec3,
  axis: Axis,
  material: MaterialName,
  tolerance: Range,
  variants: number,
  notes: string,
  options?: Record<string, number | string | boolean>,
): PartInfo => ({ mesh, group, name: { en, de }, size, axis, material, tolerance, variants, notes, ...(options ? { options } : {}) });

export const partCatalog: readonly PartInfo[] = [
  // Timber
  def("timber", "post", "Round post", "Rundpfosten", [0.14, 1.3, 0.14], "y", "wood", [0.7, 1.3], 3, "Hewn trunk. `top`: `flat`, `point` or `bevel`.", { top: "bevel" }),
  def("timber", "squarePost", "Square post", "Kantpfosten", [0.18, 2.4, 0.18], "y", "wood", [0.7, 1.3], 3, "Squared timber, upright, cut flat at both ends."),
  def("timber", "stake", "Pointed log", "Spitzpfahl", [0.24, 2.8, 0.24], "y", "bark", [0.75, 1.25], 3, "Bark with a pale sharpened tip; for palisades."),
  def("timber", "picket", "Picket", "Zaunlatte", [0.12, 1.1, 0.03], "y", "wood", [0.7, 1.3], 3, "Flat board. `top`: `point`, `slant`, `round` or `flat`.", { top: "point" }),
  def("timber", "plank", "Plank", "Brett", [2, 0.04, 0.2], "x", "wood", [0.6, 1.4], 3, "Works in any orientation: set `size` and `axis` (`y` for upright boards). For a wall board running along X use e.g. size [2, 0.2, 0.03]."),
  def("timber", "beam", "Beam", "Balken", [2, 0.18, 0.18], "x", "wood", [0.6, 1.4], 3, "Squared timber. Use `axis` `y` for a stud."),
  def("timber", "brace", "Curved brace", "Kopfband", [1.2, 0.3, 0.14], "x", "wood", [0.7, 1.3], 2, "Curved timber lying along X, bulging upwards. Rotate about Z for a diagonal."),
  def("timber", "rail", "Split rail", "Spaltstange", [2.2, 0.1, 0.07], "x", "wood", [0.75, 1.25], 3, "Cleft, slightly crooked, thinner towards the ends."),
  def("timber", "pole", "Pole", "Stange", [2, 0.07, 0.07], "x", "bark", [0.7, 1.3], 3, "Thin round branch, slightly crooked. `axis` `y` for upright ones."),
  def("timber", "log", "Log", "Baumstamm", [2, 0.26, 0.26], "x", "bark", [0.75, 1.25], 3, "Bark and pale sawn ends."),
  def("timber", "firewood", "Split firewood", "Holzscheit", [0.4, 0.13, 0.15], "x", "wood", [0.8, 1.2], 3, "Cleft quarter log, pale."),
  def("timber", "stump", "Tree stump", "Baumstumpf", [0.6, 0.4, 0.6], "y", "bark", [0.7, 1.3], 2, "Flared roots, pale top."),
  def("timber", "ladder", "Ladder", "Leiter", [0.5, 2.4, 0.08], "y", "wood", [0.85, 1.15], 1, "Upright; rungs run along X."),
  // Walls, doors, fittings
  def("wall", "wattle", "Wattle panel", "Flechtwerk", [1, 1, 0.12], "x", "bark", [0.75, 1.25], 3, "Rods woven around upright sticks. Both sides alike."),
  def("wall", "panel", "Plaster panel", "Lehmputz-Feld", [1, 1, 0.1], "x", "plaster", [0.6, 1.5], 3, "Uneven plaster. Allow height as well: tolerance { length, height }."),
  def("wall", "door", "Plank door", "Brettertür", [1, 2, 0.09], "y", "wood", [0.85, 1.15], 2, "Front +Z, hinges at -X. Battens, iron bands and ring."),
  def("wall", "shutter", "Shutter", "Fensterladen", [0.45, 0.9, 0.05], "y", "wood", [0.8, 1.2], 2, "Front +Z, hinges at -X."),
  def("wall", "window", "Lattice window", "Gitterfenster", [0.9, 0.9, 0.1], "x", "wood", [0.8, 1.2], 2, "Frame with crossing bars, open in between."),
  def("wall", "gate", "Field gate", "Gattertor", [1.4, 1.1, 0.1], "x", "wood", [0.75, 1.3], 2, "Rails, uprights and a diagonal. Hinges at -X, front +Z."),
  def("wall", "bracket", "Shelf bracket", "Regalkonsole", [0.05, 0.28, 0.3], "z", "wood", [0.8, 1.2], 1, "Wall at -Z, carries at the top."),
  // Stone
  def("stone", "stone", "Boulder", "Findling", [0.5, 0.4, 0.45], "x", "stone", [0.7, 1.3], 3, "Rounded, flat below. For rubble, banks, scattered stones."),
  def("stone", "fieldStone", "Wall stone", "Bruchstein", [0.42, 0.2, 0.3], "x", "stone", [0.6, 1.5], 3, "Blocky rough stone for walls. Allow height as well."),
  def("stone", "block", "Dressed block", "Quader", [0.6, 0.3, 0.3], "x", "stone", [0.6, 1.5], 3, "Nearly square with chipped corners."),
  def("stone", "coping", "Coping stone", "Deckstein", [0.12, 0.26, 0.34], "y", "stone", [0.75, 1.3], 3, "Flat stone standing on edge, on top of dry stone walls."),
  def("stone", "cobble", "Cobble", "Kopfstein", [0.24, 0.1, 0.2], "x", "stone", [0.65, 1.5], 3, "Domed top; sink it about half into the ground."),
  def("stone", "slab", "Paving slab", "Gehwegplatte", [0.6, 0.07, 0.6], "x", "stone", [0.65, 1.5], 3, "Flat with broken corners. Allow width as well."),
  // Roof
  def("roof", "shingle", "Shingle", "Holzschindel", [0.2, 0.42, 0.035], "x", "wood", [0.6, 1.5], 3, "Lies in a slope box: height up the slope, thick butt at the bottom, +Z outwards."),
  def("roof", "thatch", "Thatch bundle", "Strohbündel", [0.6, 0.7, 0.16], "x", "straw", [0.6, 1.5], 3, "Like shingle; ragged lower edge."),
  def("roof", "roofTile", "Clay tile", "Dachziegel", [0.2, 0.38, 0.06], "x", "clay", [0.7, 1.4], 2, "Like shingle; curved."),
  def("roof", "ridge", "Thatch ridge", "Strohfirst", [0.8, 0.28, 0.6], "x", "straw", [0.7, 1.4], 2, "Saddle over the ridge, open below; slopes about 45 degrees."),
  def("roof", "ridgeBoard", "Ridge boards", "Firstbretter", [1.6, 0.14, 0.3], "x", "wood", [0.6, 1.4], 2, "Two boards in a flat V upside down."),
  // Plants
  def("plant", "tuft", "Grass tuft", "Grasbüschel", [0.35, 0.3, 0.35], "y", "leaf", [0.7, 1.4], 3, "7 to 9 blades."),
  def("plant", "reed", "Reeds", "Schilf", [0.45, 1.2, 0.45], "y", "leaf", [0.7, 1.4], 2, "Tall blades and brown heads."),
  def("plant", "flower", "Wild flowers", "Wildblumen", [0.35, 0.35, 0.35], "y", "leaf", [0.7, 1.4], 3, "Variants: yellow, white, blue."),
  def("plant", "crop", "Crop plant", "Feldpflanze", [0.4, 0.35, 0.4], "y", "leaf", [0.7, 1.4], 2, "`kind`: `cabbage` or `grain`.", { kind: "cabbage" }),
  def("plant", "bush", "Bush", "Busch", [1, 0.9, 1], "y", "leaf", [0.7, 1.4], 3, "Clumps of leaves."),
  def("plant", "hedge", "Hedge section", "Heckenstück", [1, 1.4, 0.7], "x", "leaf", [0.75, 1.3], 3, "Full to both ends, so sections close up. Allow height as well."),
  def("plant", "tree", "Broadleaf tree", "Laubbaum", [3, 4.6, 3], "y", "leaf", [0.7, 1.4], 3, "Trunk in the centre. Collider about [0.4, 2, 0.4]."),
  def("plant", "conifer", "Conifer", "Nadelbaum", [2.2, 5.2, 2.2], "y", "leaf", [0.7, 1.4], 2, "Trunk in the centre."),
  // Goods
  def("goods", "crate", "Crate", "Kiste", [0.6, 0.5, 0.5], "x", "wood", [0.8, 1.2], 2, "Boards with corner battens. `open`: no lid, visible inside.", { open: false }),
  def("goods", "barrel", "Barrel", "Fass", [0.56, 0.8, 0.56], "y", "wood", [0.85, 1.15], 2, "Upright, dark hoops. Rotate 90 degrees about Z to lay it down."),
  def("goods", "basket", "Basket", "Korb", [0.45, 0.3, 0.45], "y", "straw", [0.8, 1.2], 2, "Open, visible inside. `filled`: `none`, `apples`, `bread`, `cabbage`.", { filled: "none" }),
  def("goods", "sack", "Sack", "Sack", [0.42, 0.6, 0.36], "y", "cloth", [0.8, 1.2], 3, "Tied neck, slumped."),
  def("goods", "bucket", "Bucket", "Eimer", [0.32, 0.34, 0.32], "y", "wood", [0.85, 1.15], 1, "Open, dark hoops."),
  def("goods", "pot", "Clay pot", "Tontopf", [0.28, 0.34, 0.28], "y", "clay", [0.8, 1.2], 3, "Jug, jar and bowl shapes."),
  def("goods", "produce", "Heap of goods", "Warenhäufchen", [0.4, 0.2, 0.35], "x", "leaf", [0.8, 1.2], 2, "`kind`: `apples`, `bread`, `cabbage`, `turnips`.", { kind: "apples" }),
  // Misc
  def("misc", "awning", "Cloth awning", "Stoffdach", [2.4, 0.5, 1.6], "x", "cloth", [0.8, 1.25], 2, "High edge at -Z, sags to the low edge at +Z, scalloped. `stripes`: colour `red`, `blue`, `green`, `ochre` or `none`.", { stripes: "red" }),
  def("misc", "cloth", "Hanging cloth", "Tuchbahn", [0.8, 1, 0.06], "x", "cloth", [0.8, 1.25], 2, "Hangs in the XY plane. `stripes` as above.", { stripes: "none" }),
  def("misc", "pennant", "Pennant", "Wimpel", [0.22, 0.26, 0.02], "y", "cloth", [0.8, 1.25], 3, "Triangle hanging from the top edge; variants red, ochre, blue."),
  def("misc", "ropeCoil", "Rope lashing", "Seilwicklung", [0.18, 0.12, 0.18], "y", "rope", [0.8, 1.25], 1, "Three turns around a post."),
  def("misc", "lantern", "Lantern", "Laterne", [0.18, 0.3, 0.18], "y", "iron", [0.85, 1.15], 1, "Hangs from the top. The pane is only a pale colour, not a light."),
];

const byName = new Map(partCatalog.map((info) => [info.mesh, info]));

export function partInfo(mesh: string): PartInfo | undefined {
  return byName.get(mesh);
}

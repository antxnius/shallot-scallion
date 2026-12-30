# Model list, most useful first

80 models: 50 game-style versions of the present part meshes (same names, sizes and axes) and 30 new
ones. Left out: loose boulders (`stone`, parked by the user), the workbench (exists), the axe (exists).

## Rules for the modeller
- **Stretching:** kits ask for `plank`, `beam`, `squarePost`, `picket`, `log`, `door`, `panel`, `wattle`
  and stones in very different sizes (`plank` from 0.28 to 2.8 m). A finished model that is only scaled
  shows stretched pixels. Keep the middle plain and the wear at the ends, so that only the middle needs to
  be lengthened. If the loader can only scale, export the long timbers in several lengths.
- **`stone` stays in the kits** (rubble, stream bank, meadow, woodland, dirt path). Without a new model the
  plain old one stands next to the new look there. Decide with the user, or map it to `fieldStone`.
- **Variants** count the nodes in total. `crate`, `basket`, `crop`, `produce`, `awning`, `post` and `picket`
  mix the kit options (`open`, `filled`, `kind`, `stripes`, `top`) into the variant number, so the loader needs
  a small table from options to node. Several variants have their own natural size (extras `size`).
- **Material:** plants use `sheet-cut` including their trunk, everything else `sheet`.
- **Moves and faces:** +X length, +Z front. Plough, harrow and cart move towards +X.

## Anachronisms avoided
Iron barrel hoops as standard, iron tyres on farm carts, dished wheels with angled spokes, cast iron pots,
wheelbarrow, treadle grindstone, shaving horse (picture only from 1557), scythe cradle, glass panes in plain
houses, slatted fruit crates, hearts in shutters, potatoes, maize, tomatoes, pumpkins, turkeys.

## Limits of the evidence
Many sources are general lexicon pages without a date, Swiss or English. "Search summary only" means that
the page itself was not read. "(notes)" means that the source comes from the planning notes and was not
checked again. "Not documented, plausible" means just that.

## Reserve, if there is time
`sickle` (https://www.mittelalter-lexikon.de/wiki/Sichel), `beehive` as wicker skep
(https://www.mittelalter-lexikon.de/wiki/Imkerei), `hearth` (open, for the inn), `scale` for the market,
`grindstone` with hand crank (https://en.wikipedia.org/wiki/Grindstone), `hayRack`, `charcoalSack`, `sawhorse`.

## Models

### 1. `plank`: Brett / Plank
replaces part | group timber | size [2, 0.04, 0.2] m | axis x | variants 3

- **Build:** Riven or sawn board, 4 cm thick, grain along X, long edges slightly waney, end faces with the end grain strip. Keep the middle straight and undecorated because kits stretch it from 0.28 to 2.8 m: wear only in the last 15 cm. Variants: straight; one split at an end; one with a worn hollow edge. 12-60 tris.
- **Evidence:** Sawmill Augsburg 1322 and boards in general: notes, maschinen-um-1370.md. Exact form not documented, plausible.

### 2. `beam`: Balken / Beam
replaces part | group timber | size [2, 0.18, 0.18] m | axis x | variants 3

- **Build:** Squared with the broad axe: four flat faces, uneven chamfers where the round trunk shows (wane) on one or two edges, end grain at both ends. No tenon at the ends, because kits butt the pieces together. Variants differ in where the wane sits. 24-80 tris.
- **Evidence:** Timber frame house Hoefstetten 1367/68: https://freilandmuseum.de/besuchen/orientieren-im-museum/baugruppe-mittelalter/bauernhaus-aus-hoefstetten (notes)

### 3. `squarePost`: Kantpfosten / Square post
replaces part | group timber | size [0.18, 2.4, 0.18] m | axis y | variants 3

- **Build:** Same hewn timber as beam, but upright: grain along Y, cut flat at both ends, darker and slightly eaten away in the lowest 20 cm where it stands in the wet. One variant carries two trimmed oak pegs flush in the front, as if a rail were tenoned in. 24-100 tris.
- **Evidence:** Standing timbers of the house Hoefstetten 1367/68: https://freilandmuseum.de/besuchen/orientieren-im-museum/baugruppe-mittelalter/bauernhaus-aus-hoefstetten (notes)

### 4. `post`: Rundpfosten / Round post
replaces part | group timber | size [0.14, 1.3, 0.14] m | axis y | variants 3

- **Build:** Debarked trunk with 6 to 8 uneven sides, slight taper upwards, dark rotting zone at ground level. Top cut slanting with two axe strokes so that rain runs off (kit options bevel, point and flat become variants 0, 1 and 2). No turned or perfectly round look. 24-60 tris.
- **Evidence:** Not documented, plausible.

### 5. `rail`: Spaltstange / Split rail
replaces part | group timber | size [2.2, 0.1, 0.07] m | axis x | variants 3

- **Build:** Cleft from a trunk with wedges: triangular to trapezoid section, one face with bark or pale sapwood, slightly bowed, ends thinned with the axe so that they fit into a post hole. Bow at most 4 cm. 20-50 tris.
- **Evidence:** Not documented, plausible.

### 6. `pole`: Stange / Pole
replaces part | group timber | size [2, 0.07, 0.07] m | axis x | variants 3

- **Build:** Straight young trunk with bark, 5 or 6 sides, thick end and thin end, two or three trimmed branch stubs, slanting axe cut at both ends. The gentle bend is a single curve, not a zigzag. 20-60 tris.
- **Evidence:** Not documented, plausible.

### 7. `picket`: Zaunlatte / Picket
replaces part | group timber | size [0.12, 1.1, 0.03] m | axis y | variants 3

- **Build:** Cleft pale with uneven width, rough faces and grain along Y, bottom slightly narrower. Top cut to a point, slanted or flat (variants 0, 1, 2 for the kit options; round is mapped to slant because nobody rounds a pale with an axe). 12-24 tris.
- **Evidence:** Not documented, plausible.

### 8. `stake`: Spitzpfahl / Pointed log
replaces part | group timber | size [0.24, 2.8, 0.24] m | axis y | variants 3

- **Build:** Trunk with bark, 7 or 8 sides, tapering slightly. The top 35 cm are pointed with four to six long, clearly visible axe facets in fresh or grey wood; bark edge torn below the cut. Variants: grey old point, fresher point, point set off centre. 40-90 tris.
- **Evidence:** Not documented, plausible.

### 9. `log`: Baumstamm / Log
replaces part | group timber | size [2, 0.26, 0.26] m | axis x | variants 3

- **Build:** Trunk with bark strip, 8 sides, one slightly thicker end, one or two branch stubs. Felled with the axe, so two variants have wedge-shaped, faceted ends with pale wood; the third is sawn flat with growth rings. The present part has sawn ends everywhere. 40-100 tris.
- **Evidence:** Felling and cutting by axe as in the game prototype (18-props.md); saw on a sawhorse, Pisa, late 14th c.: https://thomasguild.blogspot.com/2018/10/woodworking-tools-in-medieval-italy.html (notes)

### 10. `firewood`: Holzscheit / Split firewood
replaces part | group timber | size [0.4, 0.13, 0.15] m | axis x | variants 3

- **Build:** Quarter or third of a log: two flat split faces in fresh wood, one curved bark face, end grain at both ends. Variants: quarter, half, thin wedge without bark. 12-24 tris.
- **Evidence:** Not documented, plausible.

### 11. `fieldStone`: Bruchstein / Wall stone
replaces part | group stone | size [0.42, 0.2, 0.3] m | axis x | variants 3

- **Build:** Rough block with flat bed at top and bottom and a broken front: 8 to 14 large facets, front (+Z) and back (-Z) nearly fill the box so that walls close up. No rounded corners, no surface noise in the mesh. Variants: long, wedge-shaped, cracked corner. 20-44 tris.
- **Evidence:** Not documented, plausible.

### 12. `thatch`: Strohbündel / Thatch bundle
replaces part | group roof | size [0.6, 0.7, 0.16] m | axis x | variants 3

- **Build:** Lies in the slope box like the present part: thick cut stalk ends at the bottom, thin at the top, front +Z. Three to four overlapping flat bundles with a stepped lower edge; straw runs down the slope, lower 10 cm darker from rain. Must still look full between 0.32 and 0.75 m width. 40-120 tris.
- **Evidence:** Thatched roof (reconstructed) of the house Hoefstetten 1367/68: https://freilandmuseum.de/besuchen/orientieren-im-museum/baugruppe-mittelalter/bauernhaus-aus-hoefstetten (notes)

### 13. `door`: Brettertür / Plank door
replaces part | group wall | size [1, 2, 0.09] m | axis y | variants 2

- **Build:** Three or four wide upright boards held on the back (-Z) by two broad ledges with clenched nails; hinges at -X. Front with two forged strap hinges ending flat, large square nail heads, a simple iron ring or a wooden pull. Variant 0 as described; variant 1 with an extra diagonal at the back and a bottom edge gnawed by wet. 250-600 tris.
- **Evidence:** Gates with leaves and bolts, late Middle Ages: https://www.uni-muenster.de/Staedtegeschichte/istg_digital/EinfuehrungStaedtegeschichte/Stadtmauer.html (notes). Exact ironwork not documented, plausible.

### 14. `gate`: Gattertor / Field gate
replaces part | group wall | size [1.4, 1.1, 0.1] m | axis x | variants 2

- **Build:** Heavy hanging stile at -X, lighter stile at the other end, four cleft rails in mortises with visible pegs, one diagonal rising from the bottom of the hinge side so that the gate cannot sag. Hung on two withy or iron loops. Variant 1: a mended rail tied with rope. Needed as the open pen gate in scene 1. 250-500 tris.
- **Evidence:** Gate of the pig pen: script, scene 1. Form not documented, plausible.

### 15. `wattle`: Flechtwerk / Wattle panel
replaces part | group wall | size [1, 1, 0.12] m | axis x | variants 3

- **Build:** Four or five upright rods as thick as a thumb; thinner rods woven horizontally in front and behind them in turn, drawn as wavy strips two or three rods wide. Rods end at the panel edge exactly so that panels join. Alike from both sides. Variants differ in the weave and one has loose ends at the top. 200-500 tris.
- **Evidence:** Wattle for lining and enclosing wells: https://www.mittelalter-lexikon.de/wiki/Brunnen . As fence and wall filling not separately documented, plausible.

### 16. `pigTrough`: Schweinetrog / Pig trough
new | group farm | size [1.4, 0.32, 0.42] m | axis x | variants 2

- **Build:** Half a trunk hollowed with axe and adze: outside rounded and grey, inside a flat-bottomed channel with adze facets, both ends left solid and thick. Rests on two short split logs notched to the curve so that it cannot roll. Rim gnawed and polished by the pigs. Variants: empty; with feed. A sleeping player should fit into it (scene 1). 200-450 tris.
- **Evidence:** Pens with a trough in front, pictures from about 1480: https://dolly.jorgensenweb.net/wp-content/uploads/2014/08/Jorgensen_RunningAmuck_postprint.pdf (notes); script, scene 1 and 5

### 17. `bucket`: Eimer / Bucket
replaces part | group goods | size [0.32, 0.34, 0.32] m | axis y | variants 2

- **Build:** Nine or ten staves, slightly wider at the top, held by two hoops of split withy, not iron. Two opposite staves are longer and pierced; a rope or bent rod runs through as handle. Base sits 2 cm up in a groove. Variants: empty and dry; with water or feed close to the rim. 200-400 tris.
- **Evidence:** Wooden buckets for wells: https://www.mittelalter-lexikon.de/wiki/Brunnen ; buckets among finds, Spessart, early 15th c.: https://www.spessartprojekt.de/forschung/ausgrabungen/die-mole-bei-heimbuchenthal/mole-funde/die-mole-funde-hoelzerne-geraetschaften/ (notes)

### 18. `shovel`: Holzschaufel / Wooden shovel
new | group farm | size [0.24, 1.4, 0.09] m | axis y | variants 2

- **Build:** Broad, shallow oak blade with sloping shoulders; ash shaft set into a slot at the back of the blade and fixed with two pegs. Stands upright, blade down, hollow side to +Z. Variant 0 plain wood for dung and grain, tip worn round; variant 1 with a U-shaped iron shoe around the edge as a spade. Grip zone polished. 120-300 tris.
- **Evidence:** Medieval oak shovel from Hen Domen, slotted and pegged, no iron shoe (search summary only, page not readable): https://museum.wales/collections/online/object/1c4f322d-d062-32ff-9436-e79ec55acbc4 ; script, scene 5

### 19. `hayHeap`: Heuhaufen / Hay heap
new | group farm | size [2.6, 1.4, 2.2] m | axis y | variants 2

- **Build:** One big, slumped mound of 40 to 60 large facets with a flattened side where hay was pulled out, plus some 20 flat tufts lying on the surface and at the foot; no floating stalks. Variant 1 is lower with a trough in the middle where someone slept. Straw strip tinted greener than straw. Material sheet, tufts as solid wedges. 400-900 tris.
- **Evidence:** Hay in the barn: https://www.mittelalter-lexikon.de/wiki/Scheune (undated, notes); sleeping place in the hay: script, scene 6 and 7

### 20. `dungHeap`: Misthaufen / Dung heap
new | group farm | size [2.2, 0.8, 1.8] m | axis y | variants 3

- **Build:** Broad low heap with steep sides as thrown up with a shovel, in two or three visible layers, straw sticking out only along the layers; dark wet foot with a flat rim. Variants are the quest stages: a scattered low layer (0.25 high), half (0.5), full (0.8). Same footprint so that the game can swap them. 250-700 tris.
- **Evidence:** Rule for dung when leaving, Sachsenspiegel II 53: https://www.koeblergerhard.de/Fontes/Sachsenspiegel1221-1224.htm (notes); script, scene 5

### 21. `barrel`: Fass / Barrel
replaces part | group goods | size [0.56, 0.8, 0.56] m | axis y | variants 2

- **Build:** Fourteen flat staves with a clear belly, heads set 3 cm below the rim. Hoops are split hazel or willow rods in packs of three at the ends and near the belly, joined by a bound overlap; no iron hoops. Variant 0 with a bung hole and wooden bung in the belly; variant 1 open on top, greyer, one hoop slipped. 350-700 tris.
- **Evidence:** Staves, hoops of wood or metal: https://www.mittelalter-lexikon.de/wiki/Fass ; barrel as common transport pack of the 14th/15th c. (search summary only)

### 22. `sack`: Sack / Sack
replaces part | group goods | size [0.42, 0.6, 0.36] m | axis y | variants 3

- **Build:** Coarse linen or hemp sack that carries weight: broad flat foot, belly sagging to one side, neck gathered and tied with a rope, loose frill above. Eight to ten sides with a few big folds running from the neck. Variants: full, half full and leaning, standing open with rolled rim and grain. 200-450 tris.
- **Evidence:** Sacks as common containers, seed in scene 13: script. Form not documented, plausible.

### 23. `trestleTable`: Schragentisch / Trestle table
new | group furniture | size [2, 0.76, 0.7] m | axis x | variants 2

- **Build:** Two thick boards side by side, held by two cross battens underneath, lying loose on two trestles. Each trestle: a beam with four splayed legs wedged through round holes, wedge ends visible. The top overhangs the trestles by 30 cm. Variants: inn table with worn front edge; rougher market table with a gap between the boards. 300-700 tris.
- **Evidence:** Boards on trestles, cleared away after meals: https://www.mittelalter-lexikon.de/wiki/M%C3%B6bel ; inn: script, scene 11

### 24. `bench`: Bank / Bench
new | group furniture | size [1.8, 0.45, 0.28] m | axis x | variants 2

- **Build:** Half a log or a thick board, flat side up, with four splayed legs through drilled holes, wedged from above; wedges flush and visible in the seat. Seat polished and slightly hollow in two sitting places. Variants: split half log with rounded underside; board. 180-400 tris.
- **Evidence:** Benches and stools as common seats: https://www.mittelalter-lexikon.de/wiki/M%C3%B6bel ; low bench from a half log on four legs, Pisa, late 14th c.: https://thomasguild.blogspot.com/2018/10/woodworking-tools-in-medieval-italy.html (notes)

### 25. `stool`: Schemel / Stool
new | group furniture | size [0.36, 0.42, 0.34] m | axis y | variants 2

- **Build:** Thick round-cornered seat board with three splayed round legs set in drilled holes and wedged; so it stands firm on uneven ground. The Junker sits on it with the lantern in scene 9. Variant 1: seat cut from a log slice with bark edge. 100-250 tris.
- **Evidence:** Stools as common seats: https://www.mittelalter-lexikon.de/wiki/M%C3%B6bel ; script, scene 9. Three legs not documented, plausible.

### 26. `bowl`: Schüssel / Bowl
new | group goods | size [0.18, 0.07, 0.18] m | axis y | variants 3

- **Build:** Thick-walled turned bowl, 10 to 12 sides, small foot, flat rim, inside visible. Variants: turned, empty; turned, with porridge a finger below the rim; cheap stave bowl of small slats bound with one withy. Broken ones can be made by the game from pieces later. 120-300 tris.
- **Evidence:** Turned ware and stave bowls: https://wh1350.at/de/realien/daubenschalen-auch-in-wien-ein-teil-der-esskultur/ and http://www.brandenburg1260.de/alltag-holz.pdf (notes); script, scene 11

### 27. `spoon`: Holzlöffel / Wooden spoon
new | group goods | size [0.17, 0.035, 0.055] m | axis x | variants 3

- **Build:** The first ware of the game. Nearly round, clearly hollow bowl, short angled handle that is held in the fist. Variants are the levels: hacked from a stick, bark left on the handle, bowl crooked; clean maple with knife facets; same shape with a simple notched handle end. Lies with the bowl up, bowl at +X. 80-200 tris.
- **Evidence:** Freiburg, Konstanz: maple, knife marks: http://timmermansche.blogspot.com/2022/01/ausstattung-loffel-das-richtige-holz.html ; shape: https://www.mittelalter-lexikon.de/wiki/L%C3%B6ffel (notes)

### 28. `lantern`: Laterne / Lantern
replaces part | group misc | size [0.18, 0.3, 0.18] m | axis y | variants 1

- **Build:** Round or eight-sided body: wooden base and top disc joined by four thin posts, leather skin around, one or two milky horn panes, a small iron cap with holes as smoke outlet, rope or leather loop on top. A candle stub is visible as a pale shape behind the pane. Hangs from the top, so nothing may stick out below the base. 200-400 tris.
- **Evidence:** Medieval leather and horn lantern of the Darss cog (search summary only, exact date not checked): https://journals.ub.uni-heidelberg.de/index.php/conserva/article/view/108646/104150 ; script, scene 9 and 20

### 29. `plough`: Beetpflug / Mouldboard plough
new | group farm | size [3, 1.05, 0.9] m | axis x | variants 1

- **Build:** Four-sided frame: long beam, sole, upright post in front, left handle running on from the sole as one curved timber; right handle fixed to the wooden mouldboard, which turns the soil to the right. Asymmetric iron share on the sole, iron coulter wedged into the beam ahead of it. Beam rests with a chain or withy on a small two-wheeled fore-carriage (wheels 0.5 m). Moves towards +X. 1200-2500 tris.
- **Evidence:** Four-sided, right-turning plough after an early 14th c. Sachsenspiegel manuscript, fol. 9v, fore-carriage missing on the model: https://agrargeschichte.museum-digital.de/object/4272 ; script, scene 8

### 30. `harrow`: Egge / Harrow
new | group farm | size [1.3, 0.24, 1.2] m | axis x | variants 1

- **Build:** Heavy frame of four long timbers crossed by three to four bars, halved into each other and pegged; 16 to 20 thick wooden or iron tines driven through the crossings, points down, heads on top. Rope or withy loop at one front corner (+X) for pulling. Rests on its tines, tips soil-coloured. 500-1000 tris.
- **Evidence:** Luttrell Psalter f.171, England, about 1325-1340: horse drawing a harrow (search summary only): https://searcharchives.bl.uk/catalog/032-002085986 ; script, scene 13

### 31. `cart`: Karren / Two-wheeled cart
new | group vehicle | size [3.4, 1.35, 1.6] m | axis x | variants 1

- **Build:** Two shafts of whole poles run on under the floor as side beams; floor of loose boards, low sides of upright rungs with two rails or wattle. One wooden axle in blocks under the middle, two wheels as in cartWheel, linch pins outside. Shafts towards +X, propped level by a hinged stick. Dirt up to the hubs, load bed worn pale. 1800-3000 tris.
- **Evidence:** Karren has two wheels, Wagen four: https://hls-dhs-dss.ch/de/articles/048993 . Body not documented in detail, plausible.

### 32. `cartWheel`: Wagenrad / Cart wheel
new | group vehicle | size [1.15, 1.15, 0.24] m | axis y | variants 2

- **Build:** Turned elm hub with two narrow iron rings, ten or twelve straight oak spokes tenoned into it, rim of five or six curved felloes, two spokes each, joints pegged. Nearly flat wheel, no dished spokes and no iron tyre. Axle along Z. Variants: whole; broken with one felloe and two spokes missing, for the barn clutter. 500-900 tris.
- **Evidence:** Wheels set at an angle from the 14th c., angled spokes only from the 15th; iron tyres common only in early modern times: https://hls-dhs-dss.ch/de/articles/048993

### 33. `handBarrow`: Trage / Hand barrow
new | group farm | size [1.9, 0.16, 0.62] m | axis x | variants 1

- **Build:** Two parallel poles with grips shaved round at all four ends, five to seven cross slats let into them and pegged, the outer two thicker. Lies on its poles, middle stained by dung and stone. For two people, which suits co-op, and replaces the wheelbarrow in scene 9, which is rare in this region. 200-400 tris.
- **Evidence:** Not documented, plausible. Wheelbarrow rare until the 15th c.: https://en.wikipedia.org/wiki/Wheelbarrow (notes); script, scene 9 still says Schubkarre

### 34. `oxYoke`: Ochsenjoch / Ox yoke
new | group farm | size [1.5, 0.5, 0.2] m | axis x | variants 1

- **Build:** One hewn beam, thicker in the middle, with two smooth hollows for the necks; under each hollow a U-shaped bent wooden bow pushed up through two holes and held by a peg on top. Iron ring or rope loop in the centre for the plough beam. Oxen stand side by side along X and face +Z. Hollows dark and polished. 250-500 tris.
- **Evidence:** Withers yoke with U-shaped bows and neck yoke, undated: https://www.mittelalter-lexikon.de/wiki/Joch ; oxen in pairs: https://www.mittelalter-lexikon.de/wiki/Rinder (notes)

### 35. `hayFork`: Heugabel / Hay fork
new | group farm | size [0.3, 1.75, 0.12] m | axis y | variants 2

- **Build:** Variant 0: one forked branch, peeled, two or three slightly curved prongs shaved to a point and grown out of the shaft, no joint. Variant 1: dung fork with two flat iron prongs from a socket, held on the shaft by one nail. Stands upright with the prongs up. 100-260 tris.
- **Evidence:** Notes only say that forks are right for hay (gegenstaende-um-1370.md). Form not documented, plausible.

### 36. `hayRake`: Heurechen / Hay rake
new | group farm | size [0.62, 1.8, 0.14] m | axis y | variants 1

- **Build:** All wood: head bar with nine or ten short whittled pegs driven through, the ends visible on the other side. Shaft split at its lower end into two arms that spread into the bar, split stopped with a binding. Stands head down, pegs to +Z, one peg missing. 200-350 tris.
- **Evidence:** Not documented, plausible.

### 37. `flail`: Dreschflegel / Flail
new | group farm | size [0.12, 1.6, 0.1] m | axis y | variants 1

- **Build:** Long smooth hand staff and a shorter, thicker club, joined by a leather loop: strap around the head of the staff and through a leather cap laced on the club. Shown at rest: staff upright, club hanging down beside it from the top. Two separate loose parts with a small gap, only the strap connects them. 150-320 tris.
- **Evidence:** Club hinged to the staff with a leather strap: https://www.mittelalter-lexikon.de/wiki/Dreschen ; picture in the Luttrell Psalter, about 1325-1340: https://etc.usf.edu/clipart/187900/187922/187922-threshing-wheat-with-flails-in-the.htm (search summary only)

### 38. `scythe`: Sense / Scythe
new | group farm | size [1.05, 1.75, 0.4] m | axis y | variants 1

- **Build:** Long, almost straight shaft with two short grips on angled stems, set with wedges. Long curved iron blade with a stiff back rib, its tang bent and held on the shaft by an iron ring and a wedge. Shown leaning-ready: shaft upright, blade at the bottom pointing to +X. Edge pale, body dark. No cradle or rake on the blade. 200-400 tris.
- **Evidence:** Two-handed scythe with two grips, grain from the 13th c., cradle only at the end of the Middle Ages: https://www.mittelalter-lexikon.de/wiki/Sense

### 39. `sheaf`: Garbe / Sheaf
new | group farm | size [0.45, 1.1, 0.45] m | axis y | variants 2

- **Build:** Bundle of cut grain tied a little above the middle with a twisted straw band: foot spreads and is cut flat, waist narrow, ears hang outwards on top. Six to eight broad wedge strands, the ears as thicker bent tips. Variants: standing; slack, as thrown on the barn floor, still upright in its axis. 150-350 tris.
- **Evidence:** Sheaves on several levels in the barn: https://www.mittelalter-lexikon.de/wiki/Scheune (undated, notes); Luttrell Psalter threshing scene (search summary only)

### 40. `shutter`: Fensterladen / Shutter
replaces part | group wall | size [0.45, 0.9, 0.05] m | axis y | variants 2

- **Build:** Two or three boards, two ledges on the front (+Z) nailed through, wooden or iron pintles at -X. Variant 0 plain; variant 1 with a hand hole cut into the edge and one shorter replaced board. No heart or diamond cut-outs, they are much later folklore. 80-200 tris.
- **Evidence:** Sale of goods from the window of the house: https://www.uni-muenster.de/Staedtegeschichte/istg_digital/EinfuehrungStaedtegeschichte/Markt.html (notes). Form not documented, plausible.

### 41. `window`: Gitterfenster / Lattice window
replaces part | group wall | size [0.9, 0.9, 0.1] m | axis x | variants 2

- **Build:** Frame of four hewn pieces, corner joints halved and pegged, sill slightly wider and bleached by rain. Upright square wooden bars set on edge in the frame, open between them, no glass. Variants: two bars and one crossbar; three upright bars. Reads as a black opening from outside. 120-280 tris.
- **Evidence:** Not documented, plausible.

### 42. `panel`: Lehmputz-Feld / Plaster panel
replaces part | group wall | size [1, 1, 0.1] m | axis x | variants 3

- **Build:** Clay daub smoothed by hand between the timbers: a flat field with three or four very shallow big dents, edges drawn back 5 mm to leave a shadow line to the timber. Both faces alike. Variants: whole; crack from one corner; lower corner broken off with wattle rods showing, drawn on the texture. 24-90 tris.
- **Evidence:** Timber-framed houses as the normal case: notes, stadt-um-1370.md, addendum Frankfurt. Surface not documented, plausible.

### 43. `brace`: Kopfband / Curved brace
replaces part | group timber | size [1.2, 0.3, 0.14] m | axis x | variants 2

- **Build:** Cut from a naturally curved trunk: one clear bow upwards, sides hewn flat, grain follows the curve. End faces cut plain because the kits place them against posts; two peg heads near each end on the front. Variants: even bow; bend nearer to one end. 40-110 tris.
- **Evidence:** Not documented, plausible.

### 44. `ladder`: Leiter / Ladder
replaces part | group timber | size [0.5, 2.4, 0.08] m | axis y | variants 1

- **Build:** Two side rails from one trunk split lengthwise, round side outwards, a little closer at the top. Eight cleft hardwood rungs through drilled holes, ends wedged and standing 1 cm proud. Rungs trodden hollow in the middle, one newer and paler. 250-450 tris.
- **Evidence:** Rails of spruce or pine, hardwood rungs, undated: https://www.mittelalter-lexikon.de/wiki/Leiter

### 45. `stump`: Baumstumpf / Tree stump
replaces part | group timber | size [0.6, 0.4, 0.6] m | axis y | variants 2

- **Build:** Trunk foot with four or five strong roots running into the ground, bark outside. Felled with the axe: top is two sloping cut faces meeting in a torn ridge, not a flat disc. Variant 1 old: greyed, bark partly gone, hollow middle, some moss at the foot. Match the oak of the game prototype. 120-300 tris.
- **Evidence:** Tree felling with the axe: 18-props.md, prototype

### 46. `bracket`: Regalkonsole / Shelf bracket
replaces part | group wall | size [0.05, 0.28, 0.3] m | axis z | variants 1

- **Build:** Grown knee: one naturally angled branch piece, hewn flat on both sides, upright leg against the wall (-Z), arm on top as bearing surface. Two peg heads in the upright leg. No separate diagonal strut. 24-70 tris.
- **Evidence:** Not documented, plausible.

### 47. `block`: Quader / Dressed block
replaces part | group stone | size [0.6, 0.3, 0.3] m | axis x | variants 3

- **Build:** Squared stone with flat bed and joint faces, front slightly bossed, one or two chipped corners as big cuts. Edges hard, without an even bevel all round. Variants differ in the chips; one has a flat dressed margin along the front edges. 20-60 tris.
- **Evidence:** Stone houses and stone bridge: notes, stadt-um-1370.md, addendum Frankfurt

### 48. `coping`: Deckstein / Coping stone
replaces part | group stone | size [0.12, 0.26, 0.34] m | axis y | variants 3

- **Build:** Flat slab set on edge across the wall: irregular rounded-off triangle seen along X, broken faces left and right, flat foot. Neighbours stand close, so the sides are plain. Variants with different peak position and height. 16-40 tris.
- **Evidence:** Not documented, plausible.

### 49. `cobble`: Kopfstein / Cobble
replaces part | group stone | size [0.24, 0.1, 0.2] m | axis x | variants 3

- **Build:** River stone with six or seven sides, domed top of three to five facets rubbed smooth, sides falling inwards for the joint. Underside open or a single face, because it sits half in the ground. Variants differ in outline only. 14-30 tris.
- **Evidence:** Frankfurt council had streets paved around 1400, so paving in 1370 was not a matter of course: notes, stadt-um-1370.md

### 50. `slab`: Gehwegplatte / Paving slab
replaces part | group stone | size [0.6, 0.07, 0.6] m | axis x | variants 3

- **Build:** Split sandstone or slate slab with five to seven sides, flat walked-on top, broken rough edges, one corner missing. Variants: nearly square; one corner off; cracked across with a small step in the crack. 18-44 tris.
- **Evidence:** Not documented, plausible.

### 51. `shingle`: Holzschindel / Shingle
replaces part | group roof | size [0.2, 0.42, 0.035] m | axis x | variants 3

- **Build:** Cleft board in the slope box: thick butt at the bottom, wedge-shaped to the top, +Z outwards, grain up the slope. Lower edge slightly slanting or split, face with two broad steps from cleaving. Silver grey, butt darker. Variants: straight, slanting, split. 12-20 tris.
- **Evidence:** Straw, reed and shingles first, tiles later: notes, stadt-um-1370.md; oldest form laid loose and weighted with stones: https://www.baunetzwissen.de/bauen-im-bestand/fachwissen/dach-deckungen/historische-dachdeckungen-2949105

### 52. `roofTile`: Dachziegel / Clay tile
replaces part | group roof | size [0.2, 0.38, 0.06] m | axis x | variants 2

- **Build:** Flat hand-formed plain tile with a slightly warped surface, lower edge rounded or cut to a blunt point, 1.5 cm thick, lying on the tile below in the slope box. Replaces the curved shape, which would be wrong over full roof rows. Variants: round end; pointed end; both with finger drag marks in the texture. 16-40 tris.
- **Evidence:** Plain tiles from the Nuremberg area in the 14th c. (search summary only): https://www.baunetzwissen.de/bauen-im-bestand/fachwissen/dach-deckungen/ziegel-148288 ; how common in 1370 is uncertain (notes)

### 53. `ridge`: Strohfirst / Thatch ridge
replaces part | group roof | size [0.8, 0.28, 0.6] m | axis x | variants 2

- **Build:** Bundles of straw bent over the ridge, open below, both slopes about 45 degrees, ragged lower edges. Held down on each side by one split hazel rod along X with three crossing spars or staples. Ends flush, so that pieces run on. Variant 1 with a mossy side. 100-240 tris.
- **Evidence:** Not documented, plausible.

### 54. `ridgeBoard`: Firstbretter / Ridge boards
replaces part | group roof | size [1.6, 0.14, 0.3] m | axis x | variants 2

- **Build:** Two boards leaning against each other in an upside-down V, the weather side reaching 2 cm over the other so that rain cannot enter. Nail heads every 40 cm, lower edges uneven. Variant 1 with a split in one board. 24-70 tris.
- **Evidence:** Not documented, plausible.

### 55. `crate`: Kiste / Crate
replaces part | group goods | size [0.6, 0.5, 0.5] m | axis x | variants 3

- **Build:** Rough box: four square corner posts inside, two or three broad riven boards per side, nailed with visible square heads or pegged, bottom boards on two runners. Hand holes cut in the short sides. Variants: closed with loose lid boards on two battens; closed, mended; open and hollow (kit option open). No thin slats, no stencil, no diagonal cross. 200-450 tris.
- **Evidence:** Not documented, plausible. Goods usually travelled in barrels, sacks and baskets, so use crates sparingly.

### 56. `basket`: Korb / Basket
replaces part | group goods | size [0.45, 0.3, 0.45] m | axis y | variants 5

- **Build:** Willow basket, 10 to 12 sides, wider at the top, wound thick rim, two loop handles, foot ring; weave in broad visible bands. Inside is modelled down to the floor or the filling. Variants: empty; empty and dented; apples; round loaves; cabbages. Fillings as a few big shapes on a flat base, none floating. 200-500 tris.
- **Evidence:** Willow and hazel rods as the usual material: https://www.mittelalter-lexikon.de/wiki/Korb

### 57. `pot`: Tontopf / Clay pot
replaces part | group goods | size [0.28, 0.34, 0.28] m | axis y | variants 3

- **Build:** Wheel-thrown, unglazed grey or reddish-brown ware with 10 to 12 sides. Variants: jug with one strap handle and a pulled spout; round-bellied cooking jar with thick outward rim, soot on one side; low wide bowl. Slightly uneven rim, one chip, inside visible to the bottom. Bowl keeps its natural height of about 0.18. 180-400 tris.
- **Evidence:** Sherds of about 200 vessels in the pit of the house Hoefstetten: https://freilandmuseum.de/besuchen/orientieren-im-museum/baugruppe-mittelalter/bauernhaus-aus-hoefstetten (notes)

### 58. `produce`: Warenhäufchen / Heap of goods
replaces part | group goods | size [0.4, 0.2, 0.35] m | axis x | variants 4

- **Build:** Small heap as laid out by hand, bottom layer flat on the table, upper pieces resting in the gaps. Variants: small, uneven apples in green and red; round dark loaves, one cut; cabbages with loose outer leaves; white turnips with cut tops. Few big pieces, seven to twelve. 200-600 tris.
- **Evidence:** Bread, porridge and pulses as daily food: https://hls-dhs-dss.ch/de/articles/016224/ (notes); cabbage: script, scene 18. No potatoes, maize, tomatoes, pumpkins.

### 59. `chest`: Stollentruhe / Boarded chest
new | group furniture | size [1.1, 0.62, 0.5] m | axis x | variants 2

- **Build:** Front and back are each one or two broad boards tenoned into wide upright end boards that run on as feet, so the box stands 12 cm off the floor. Short sides set in between, plain lid of one board on two iron strap hinges, hasp in front (+Z). Variants: oak with iron bands; plain without iron, lid split. 300-600 tris.
- **Evidence:** Chests with boards and upright end posts, carpenter-built until about 1400: https://www.mittelalter-lexikon.de/wiki/M%C3%B6bel

### 60. `strawBed`: Strohlager / Straw bed
new | group furniture | size [1.9, 0.36, 0.85] m | axis x | variants 3

- **Build:** The quest object of scene 22. Variants are the steps: loose straw pressed into a hollow; straw kept in place by a frame of four boards on edge, held by stakes or corner pegs; frame with a stuffed coarse sack and a folded grey wool blanket. Head at -X with a thicker straw roll. Loose variant only 0.2 high. 200-600 tris.
- **Evidence:** Straw, wooden frame to hold it, coarse sacks from the 12th c., wool blankets: https://www.mittelalter-lexikon.de/wiki/Bett ; script, scene 22

### 61. `well`: Ziehbrunnen / Draw well
new | group misc | size [1.8, 2.3, 1.6] m | axis x | variants 1

- **Build:** Round knee-high kerb of 10 to 12 fitted stones per course, two courses, rim polished by ropes and hands. Two strong posts outside the ring carry a wooden roller with a crank arm at +X, pegged, and a small two-board roof above. Rope wound on it with a bucket hanging over the opening. Inside dark, with a floor just above the ground. 1500-2800 tris.
- **Evidence:** Knee-high wall, sometimes a roof, crank windlass with rope, or sweep for shallow wells: https://www.mittelalter-lexikon.de/wiki/Brunnen ; script, scene 11

### 62. `anvil`: Amboss auf Klotz / Anvil on block
new | group craft | size [0.5, 0.78, 0.5] m | axis y | variants 1

- **Build:** Small square-shouldered iron block with a flat pale face and at most one short horn, spiked into an upright trunk section with bark. An iron band or rope around the top of the block; block scorched and dented at the working side (+Z). No modern waisted anvil with two horns. 200-450 tris.
- **Evidence:** Soft iron body with steel face on a wooden block, widespread only in the 14th c.: https://www.mittelalter-lexikon.de/wiki/Amboss ; smith Eckart: 19-quests.md

### 63. `cookingPot`: Dreibeintopf / Three-legged pot
new | group goods | size [0.34, 0.32, 0.34] m | axis y | variants 2

- **Build:** Round-bellied pot on three short legs, outward rim, two angular ears at the neck for hanging, stands directly in the embers. Variants: clay with one hollow handle and soot up to the belly; cast bronze with thicker walls and a loose iron bail. Not cast iron, that is later. Inside dark with a porridge crust. 250-450 tris.
- **Evidence:** Three-legged pots of clay or metal from the 12th c.; rare in Upper Franconia, 14th-16th c. (search summary only): https://fis.uni-bamberg.de/bitstreams/bc50fb2a-bc8c-4e04-834c-4db4fb9a56bc/download

### 64. `broom`: Reisigbesen / Besom broom
new | group misc | size [0.34, 1.45, 0.3] m | axis y | variants 1

- **Build:** Birch twigs around a peeled hazel stick, bound tightly with two withies, the stick pointed and driven in. Brush as one faceted, flattened body with eight to twelve twig wedges at the end, worn slanting. Stands brush down. Veit guards the gate with it in scene 15. 120-280 tris.
- **Evidence:** Script, scene 15 and 16. Form not documented, plausible.

### 65. `spear`: Spieß / Spear
new | group misc | size [0.07, 1.9, 0.05] m | axis y | variants 2

- **Build:** Ash shaft, six sides, slim leaf-shaped iron head with a middle ridge and a socket nailed through the shaft; iron point pale only at the edges. Stands upright, plain foot. Variants: whole; with bite marks as cut-in notches and pale splinters on the lower half after the dog. Length is a test value, the script says two paces. 100-220 tris.
- **Evidence:** Script, scene 16. Form not documented, plausible.

### 66. `tallyStick`: Kerbholz / Tally stick
new | group misc | size [0.24, 0.03, 0.025] m | axis x | variants 2

- **Build:** Split hazel stick with bark on the back and one flat pale face up, a hole with a cord at one end. Variant 0 with a dense row of real V notches along one edge; variant 1 with the notched part shaved off and one single notch left. The notches must be readable at arm's length. 100-250 tris.
- **Evidence:** Tallies for debt, known from the 11th c. and spread in the 14th (summary of a search, notes): https://heiup.uni-heidelberg.de/journals/mial/article/download/24667/18693/67740 ; script, scene 4 to 21

### 67. `doorBolt`: Türriegel / Door bolt
new | group misc | size [0.7, 0.14, 0.1] m | axis x | variants 2

- **Build:** Variant 0 bar: squared oak bar with a knob or peg as grip, polished where the hand pushes. Variant 1 holder: two wooden keepers with a cut-out, each pegged to the door with two pegs, to be used with the bar. Two separate nodes with the same origin, so that the game can slide the bar along X. Back at -Z. 60-160 tris.
- **Evidence:** Bars on gates: https://www.uni-muenster.de/Staedtegeschichte/istg_digital/EinfuehrungStaedtegeschichte/Stadtmauer.html (notes); script, scene 6 and 22

### 68. `backBasket`: Rückentrage / Pack basket
new | group goods | size [0.42, 0.62, 0.34] m | axis y | variants 2

- **Build:** Tall willow basket, flat towards the back (-Z), rounded in front, wider at the top, on two runners so that it stands. Two leather straps fixed to the rim and the lowest band. First means of selling in town. Variants: empty; loaded with wooden ware under a cloth. 250-500 tris.
- **Evidence:** Carrying baskets of pedlars, undated: https://www.mittelalter-lexikon.de/wiki/Korb ; goods carried on the back were free of toll in Frankfurt 1329 (notes, stadt-um-1370.md)

### 69. `tuft`: Grasbüschel / Grass tuft
replaces part | group plant | size [0.35, 0.3, 0.35] m | axis y | variants 3

- **Build:** Two or three crossed cards or five to eight bent blades with cut-out grass, growing out of one dark foot; normals pointing up so that it blends with the ground. Occurs in thousands. Variants: short, long and bent, with seed heads. Material sheet-cut. 8-40 tris.
- **Evidence:** Allowed form from the approved look: blender/spiel/baum_vorschau.png

### 70. `bush`: Busch / Bush
replaces part | group plant | size [1, 0.9, 1] m | axis y | variants 3

- **Build:** Several thin stems from the ground, visible below, and five to seven leaf clumps of large bent cards at different heights, with real gaps between them. Dark inside, lighter on top by vertex colour. Variants: hazel, dense and round; loose and one-sided; with a few red hips. Material sheet-cut. 120-350 tris.
- **Evidence:** Hazel rods in common use: https://www.mittelalter-lexikon.de/wiki/Korb . Species mix not documented, plausible.

### 71. `hedge`: Heckenstück / Hedge section
replaces part | group plant | size [1, 1.4, 0.7] m | axis x | variants 3

- **Build:** Laid field hedge: slanting stems and a few stakes visible low down, leaf cards in two layers front and back, upper edge uneven by at most 15 cm. Leaves are cut straight at both ends of X so that sections close up without gaps. No trimmed garden box. Material sheet-cut. 150-400 tris.
- **Evidence:** Hedge as boundary of plots: 07-orte.md. Form not documented, plausible.

### 72. `tree`: Laubbaum / Broadleaf tree
replaces part | group plant | size [3, 4.6, 3] m | axis y | variants 3

- **Build:** Same construction as the approved oak in column 2 of baum_vorschau.png: faceted trunk with root flare in the bark strip, two or three strong forks, big ragged leaf masses of bent cards with clear gaps. Trunk stands at the origin. Variants: young oak, leaning beech, broad one with a dead branch. Everything in sheet-cut because one material is allowed. 900-2200 tris.
- **Evidence:** Oak chosen without a source (18-props.md); acorns and beech nuts as pig food: https://hls-dhs-dss.ch/de/articles/013704/ (notes)

### 73. `conifer`: Nadelbaum / Conifer
replaces part | group plant | size [2.2, 5.2, 2.2] m | axis y | variants 2

- **Build:** Straight trunk with bark, lowest metre bare with short dead stubs. Six to eight whorls of drooping branches, each branch a bent card of needles, longer below, a gap between the whorls so that the trunk shows. Variants: full spruce; thin one from inside the forest, green only on top. Material sheet-cut. 500-1400 tris.
- **Evidence:** Spruce posts of the house Hoefstetten 1367/68: https://freilandmuseum.de/besuchen/orientieren-im-museum/baugruppe-mittelalter/bauernhaus-aus-hoefstetten (notes)

### 74. `crop`: Feldpflanze / Crop plant
replaces part | group plant | size [0.4, 0.35, 0.4] m | axis y | variants 4

- **Build:** Two cabbages: loose heads with six to eight thick outer leaves lying on the ground, the second one bitten as in Gerlind's field. Two grains: tuft of tall thin stalks with bent ears, one green, one ripe. Grain needs its own natural size of about [0.38, 0.75, 0.38] in the extras. Material sheet-cut. Cabbage 80-200, grain 20-60 tris.
- **Evidence:** Cabbage field and winter grain: script, scene 1, 13 and 18

### 75. `reed`: Schilf / Reeds
replaces part | group plant | size [0.45, 1.2, 0.45] m | axis y | variants 2

- **Build:** Eight to twelve tall narrow leaves from one foot, the outer ones bent over, two to four stiff stalks. Heads are brown cylinders for cattail in variant 0 and feathery plumes for reed in variant 1. Lower third darker and wet. Material sheet-cut. 40-120 tris.
- **Evidence:** Reed also used for roofs: notes, stadt-um-1370.md

### 76. `flower`: Wildblumen / Wild flowers
replaces part | group plant | size [0.35, 0.35, 0.35] m | axis y | variants 3

- **Build:** Low leaf foot and four to seven thin stems with small flat flower heads at different heights, drawn as two or three pixels each, muted colours. Variants: yellow (buttercup type), white (daisy type), blue (cornflower type) in the order of the present part. Material sheet-cut. 20-60 tris.
- **Evidence:** Not documented, plausible.

### 77. `awning`: Stoffdach / Cloth awning
replaces part | group misc | size [2.4, 0.5, 1.6] m | axis x | variants 3

- **Build:** Coarse cloth tied with rope loops to a bar at the high rear edge (-Z) and the low front edge (+Z), sagging between the ties; front edge hangs down as a plain hemmed strip with one patch, not scalloped. Variants: undyed; one faded woad blue; broad stripes in one tone. Other kit colours by tint. Double faces modelled with thickness. 120-300 tris.
- **Evidence:** Booths around the market: https://www.uni-muenster.de/Staedtegeschichte/istg_digital/EinfuehrungStaedtegeschichte/Markt.html (notes). Cloth roof and stripes not documented, plausible.

### 78. `cloth`: Tuchbahn / Hanging cloth
replaces part | group misc | size [0.8, 1, 0.06] m | axis x | variants 2

- **Build:** Length of wool or linen hanging in the XY plane from its top edge: three or four big vertical folds, deeper towards the bottom, straight selvedges, lower edge slightly uneven. Variants: undyed linen; heavier grey-brown wool with a hem. Tint for other colours. Both sides modelled. 60-160 tris.
- **Evidence:** Grey, brown and black wool or linen of peasants: https://www.mittelalter-lexikon.de/wiki/Bauernkleidung (notes)

### 79. `ropeCoil`: Seilwicklung / Rope lashing
replaces part | group misc | size [0.18, 0.12, 0.18] m | axis y | variants 1

- **Build:** Four turns of hemp rope tightly around a post, each turn a six-sided ring pressed against the next, crossing once at the front (+Z), ending in a knot with a 6 cm tail. Inner side open, the post fills it. Same look as the binding on the approved axe. 120-260 tris.
- **Evidence:** Approved axe: blender/axt/stile.png, column 2

### 80. `pennant`: Wimpel / Pennant
replaces part | group misc | size [0.22, 0.26, 0.02] m | axis y | variants 3

- **Build:** Small triangle of cloth hanging from a cord sleeve along the top edge, tip slightly turned, seam on the edges, faded towards the tip. Variants: madder red, ochre, woad blue. For the market only, not as general decoration. Both sides modelled. 12-40 tris.
- **Evidence:** A small flag showed market time, no exact year: https://hls-dhs-dss.ch/de/articles/013739/ (notes). Chain of pennants not documented, plausible.

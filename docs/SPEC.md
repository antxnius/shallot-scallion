<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE -->

# Scallion: design contract

Scallion turns a hand-drawn shape into many placed parts by rule.
Draw a line and get a fence, wall or path; draw a wall face, floor area or footprint and get
timber framing, paving, a roof or a market stall. Few parts, few shared textures, rules do the rest.
Target: a coarse, low-poly medieval co-op game on the Shallot engine (WebGPU, TypeScript), weak PC
(GTX 1050 Ti, Ryzen 5 3600). The core must not depend on any engine.

## Hard rules
1. **Same input, same output on every machine.** Generation also runs live in multiplayer: only
   {kit id, kit version, shape, params, seed} crosses the network and each client regenerates.
   In src/core and src/kits: no Math.random, Date, Intl, locale compare, or Math.sin/cos/tan/atan2/
   hypot/pow/exp/log (`**` too). Only + - * / Math.sqrt/floor/round/abs/min/max/imul are safe.
   Own trig lives in core/dmath.ts. A test greps for violations. Golden hashes guard the output.
2. **Nothing is stretched like rubber.** Longer means more parts. A part may be scaled along its
   length only within its declared tolerance (default 0.85 to 1.15); otherwise spacing adapts or the
   piece count changes. Violations are reported in layout.warnings.
3. **Stable while dragging.** Random values are keyed by hash(seed, node id, index), never by a
   running generator, so extending the end does not reshuffle the parts at the start.
4. **Kits are data, not code** (JSON). No eval/Function. Kits and shapes can come from strangers:
   validate everything, enforce limits (points, instances, nesting, expression size, dimensions,
   finite numbers, prototype-pollution keys) and return readable errors with a path. Never hang.
5. Units metres, Y up, right-handed, like glTF. Rotation as quaternion [x,y,z,w]. Forward along a
   line is +X of the part, +Z is to the right of travel, origin at the bottom centre unless noted.
6. Core has zero runtime dependencies. vite is used by the editor and the examples only. Shallot
   and three.js are optional peer dependencies, each of its adapter only.
7. Original shapes and colours. Nothing copied from Valheim, Valve or any other game.
8. No historical claims. Kits are "medieval-looking"; say that historical accuracy is unchecked.

## Layout of the repository
- src/core/      dmath, hash/random, vec/quat, curve, polygon, expression, types, validate, generate, wire
- src/parts/     procedural low-poly part meshes + materials palette (vertex colours, UVs)
- src/models/    reader for the models made in Blender, and fitting them to the sizes in kits
- src/kits/      built-in kits as data; index.ts exports `builtinKits`; one file per kit
- src/project/   the project file (.scallion): read, write, put on a ground. Same hard rule 1 as the core
- src/preview/   picture as PNG without a browser, and the check for floating structures. Picture: Node only
- src/export/    glb.ts (merged and EXT_mesh_gpu_instancing), json, csv, obj
- src/adapters/  shallot.ts, three.ts
- src/cli/       scallion command, the same engine without a window. setup.ts is the only one that writes into a game,
                 and only inside its own block in AGENTS.md
- skills/scallion/  guide for AI agents, printed by `scallion --skill`. A test builds all its examples
- models/        models.glb and sheet.png, made in Blender, with the scripts that make them
- editor/        browser editor (Vite + three), German and English
- src-tauri/     casing of the Windows program (Rust, Tauri): window, file dialogs, nothing else
- scripts/       build of the program, the licence texts, and check-package.mjs: packs, installs and uses the package
- test/, docs/, examples/

The light and the colours in src/preview/render.ts are copies of those in editor/src/view.ts; change both together.

## Core model
Shape = 
  { type:"line",  points:[x,y,z][], closed?, smooth? | bends?: radius per point }
  { type:"face",  origin, direction/angle, length, height, openings?: {x,y,width,height,kind:"door"|"window"|"gap"}[] }
  { type:"area",  points:[x,y,z][], holes? }
  { type:"spot",  position, angle, size:[x,y,z] }
Line shapes may carry openings too: {at, width, kind:"gate"|"gap"} measured along the line.

Kit = { id, version, name:{en,de}, description:{en,de}, shape, tags, params, parts, root, limits? }
params: number (min,max,step,default), integer, boolean, choice. Localised labels.
Node types (all have optional id, when, chance, offset, rotate, scale, jitter):
  part, group, choice (weighted), repeat, along (posts + `between` spans, corners, ends, openings,
  spacing with fit "adjust"|"fixed"), grid (rows/columns on a face, honours openings), scatter
  (deterministic min-distance, density, edge falloff, avoid zones), stack, strip (ribbon mesh along a
  line with cross profile, edge wobble, tiling UVs in metres, soft vertex-alpha edge), fill
  (triangulated polygon with holes), road (carriageway, kerbs, pavements, junctions, ends), roof (gable, hip, shed over a rectangular footprint).
Numbers in nodes may be expressions over params and local variables (index, count, length, height,
t, random): e.g. "height * 0.5". Own small parser with limits.

generate(kit, shape, {seed, params, terrain?, limits?}) -> Layout {
  instances grouped per part in typed arrays (position, rotation, scale, tint), 
  meshes (strips/fills: positions, normals, uvs, colors, indices, material),
  colliders (oriented boxes, walkable flag), bounds, stats, warnings, hash }
Terrain = { height(x,z): number }; posts follow the ground, spans tilt between posts, long pieces are
stepped where the kit says so. Documented caveat: every client needs identical terrain.
wire.ts: compact versioned binary + base64url share code for a placement, quantised to 1 cm;
generation always uses the quantised values, so that sender and receiver agree. Decoder treats
input as hostile. Placement also carries a kit content hash so mismatched kits are detected.
Also provide: pickPart (which part was hit), cost(layout) → parts needed per kind (for building
costs in a game), and a Session/Collection helper to add, change, remove many placements and get
only what changed.

## Openings that do not fit
`checkOpenings` in generate.ts only adds warnings and never changes what is built, so no hash depends on it. On a drawn
line a piece beside an opening can be too short for the parts of a kit. How long it has to be is found by trying longer
pieces in a layout that is thrown away: `opening-close` then names the opening and the distance. If longer pieces do not
fit either, the opening is not blamed.

## Surfaces on the ground
**The height above the ground decides which surface is on top; at equal height the later structure.** The rule is in
src/export/order.ts and used by the editor, the preview picture, GLB and both adapters. On hills they need the terrain.
The height is the average of the upward-facing vertices above the ground, in whole millimetres; `bottomToTop` sorts by it
and keeps the order of the file for equal heights. Opaque surfaces are drawn before see-through ones, so at exactly the
same height a see-through one always wins.

## Roads
A road is a line with `bends` and a kit with a `road` node. Roads join each other without being told to:
- `joinRoads()` (src/project/roads.ts) looks at all roads at once, finds crossings and open ends that touch another
  road, and gives each road the stretches that belong to junctions (`joins`), plus a little more length (`stretch`) if
  it would end inside one. The road that goes through builds the junction in its own surface, of several the widest.
- After that every road is built alone again, so Collection, network and share code stay as they are. Junctions are
  derived: a project file never holds them, and joinRoads() always starts afresh. Call it again after every change,
  with the terrain of the Collection. Without one the drawn heights count and a road may pass above another.
- The core builds from these numbers only (road.ts: shapes seen from above, used by both sides; road-mesh.ts: surfaces).
  Roads and junctions share the points where they meet, so there are no gaps on hills.
- Roads side by side share the room between their carriageways: their pavements get narrower there (`room`, widths
  along the road), and so do those of junctions at flat angles. Up to 0.6 m more than the pavement in `room` tell that
  grass has a place behind it. A junction makes a road at most 2.5 m longer.
- Every corner of a junction begins where it needs to. Up to there the kerb follows the drawn road (`inLeft`, `inRight` of
  an arm, `bay` along a third road between two side roads), so roundabouts stay round and winding roads keep their shape.
- Corners without any room between them, as from many quick clicks, become one soft line (`winding()` in road-mesh.ts).
- Junctions without room for both become one. If that cannot be built, as many of them as possible are, one by one.
  Between two side roads on the same side the edge runs in along the road they leave and out again. Of a crossing where
  one arm lies on another road, the other three are built.
- Where carriageways would lie on each other the weaker road is left out (`road-tight`): the narrower one, then the one
  that could not be joined, then the later one; of one road its later part. Pieces under 10 m that hang on nothing go too,
  but a road never disappears as long as 3 m of it have room. A closed one may become an open one that way,
  the longest piece that does not lie on itself.
- A turning place without room becomes a round end (`road-turn`), also where it would lie on its own road.
- Shapes with `bends`, `joins`, `stretch` or `room` use format 2 of the share code, all others still format 1.
- Work is counted and limited like everywhere else. Every group of roads that touch gets its own share, small groups
  first, so one messy part does not spoil the rest. What is beyond the limit stays without junctions (`road-many`).

## The project file
One reader for the editor, the command line and games: src/project. Only `"format": "scallion-project"` and
`structures` are needed, and of a structure `kit` and `shape`. Heights are measured from the ground, so the terrain
returned by `loadProject()` always belongs to the placements. What is broken is left out and named, never ignored.

The command line puts every kind of input on the same flat ground, also lists, single structures and share codes. It never
writes over a file it reads, not even with `--force`.

## Models made in Blender
`models/models.glb` is optional. Everything works without it, with the meshes made by code.
- Metres, Y up, +X length, +Z front, origin at the bottom centre. One node per variant, called `<mesh>`
  or `<mesh>.<variant>`, neither turned nor scaled. Its place in the file means nothing.
- Node extras: `size` [x,y,z], `axis`, `nameDe`, `nameEn`, `group`, and if wanted `collider`
  ("none", "box", a size or {size, offset}) and `tolerance` [min, max].
- One mesh with one material: `sheet` (opaque) or `sheet-cut` (alpha test 0.5, seen from both sides).
  Both use the same PNG, at most 2048 px. Its strips repeat along U. COLOR_0 (linear) is multiplied.
- No other files, extensions, skeletons or sparse accessors. The reader treats the file as hostile: it
  checks sizes, offsets, counts and every index. `strict` throws at the first problem (tests, `--models`);
  otherwise a bad model is left out and named in `problems` (editor, command line).
- Leaves are lit from above on both sides. Engines would turn their normals round on the back, so the
  reader adds the back as triangles of its own and `sheet-cut` is an ordinary single-sided material.
- **Fitting** (fit.ts). Along the grain the ends keep their shape, the middle gets longer and the texture
  continues. Across it the model is scaled, within limits. Timber may be turned to another axis. If it
  still does not fit, the mesh made by code is used. A model without such a mesh is always scaled.
- **The look is only a look.** `createPartLibrary({ models, look })` with "game" or "plain" changes no
  layout, hash, share code, cost or collider, so players with different looks can play together.

## The Windows program
The page is the same as in the browser; only editor/src/desktop.ts and documents.ts know the program,
and builds for the browser do not contain them.
- The page never sees a path. The program hands out a number per file and only accepts known numbers.
- A file is replaced as a whole or not at all, and never without asking if it was changed elsewhere
  since it was last read or written.
- Every state of the project remembers its file, so that saving after an undo hits the right one.
- What was double-clicked waits while a question is open. One project at a time; others are named.

## Drawing in the editor
- Equal parts of all structures share meshes (scenery.ts); a structure being changed is drawn alone.
- The models are loaded while the editor can already be used (look.ts) and drawn as soon as they are
  there. Changing the look keeps the layouts and only changes meshes and pictures.
- Nothing is drawn at rest. The camera glides by time, not by pictures (camera.ts). Whoever sets the
  camera for every picture, like the walk, stops the gliding first.
- A roof over a closed rectangle of four walls takes its size, direction and height from them (roof.ts). The innermost house pointed at counts;
  plain ground in a yard with houses in it is no house.
- Roads (editor/src/roads.ts): RoadNet joins all visible ones after each change, also with the one being drawn. Ends dock to
  the middle or the end of another road, and follow() takes side roads along in the same undo step.
- Fewer pixels only while something moves and only if it helps (graphics.ts).

## Built-in kits (about 24)
line: dirt path, cobbled street, corduroy (log) road, wattle fence, post-and-rail fence, plank fence,
palisade, hedge, dry stone wall, rampart with battlements, footbridge, stream bank, rope line
face: timber-frame wall, plank wall, barn wall, stone wall
area: paving, plank floor, ploughed field, meadow, woodland, rubble
spot: market stall, wood pile, shelf, clutter heap, gable roof

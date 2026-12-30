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
6. Core has zero runtime dependencies. three/vite are used by the editor only. Shallot is an
   optional peer dependency of its adapter only.
7. Original shapes and colours. Nothing copied from Valheim, Valve or any other game.
8. No historical claims. Kits are "medieval-looking"; say that historical accuracy is unchecked.

## Layout of the repository
- src/core/      dmath, hash/random, vec/quat, curve, polygon, expression, types, validate, generate, wire
- src/parts/     procedural low-poly part meshes + materials palette (vertex colours, UVs)
- src/kits/      built-in kits as data; index.ts exports `builtinKits`; one file per kit
- src/export/    glb.ts (merged and EXT_mesh_gpu_instancing), json, csv, obj
- src/adapters/  shallot.ts, three.ts
- src/cli/       scallion command
- editor/        browser editor (Vite + three), German and English
- src-tauri/     casing of the Windows program (Rust, Tauri): window, file dialogs, nothing else
- scripts/       build of the program and the licence texts
- test/, docs/, examples/

## Core model
Shape = 
  { type:"line",  points:[x,y,z][], closed?, smooth? }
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
  (triangulated polygon with holes), roof (gable, hip, shed over a rectangular footprint).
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
- Nothing is drawn at rest. The camera glides by time, not by pictures (camera.ts). Whoever sets the
  camera for every picture, like the walk, stops the gliding first.
- Fewer pixels only while something moves and only if it helps (graphics.ts).

## Built-in kits (about 24)
line: dirt path, cobbled street, corduroy (log) road, wattle fence, post-and-rail fence, plank fence,
palisade, hedge, dry stone wall, rampart with battlements, footbridge, stream bank, rope line
face: timber-frame wall, plank wall, barn wall, stone wall
area: paving, plank floor, ploughed field, meadow, woodland, rubble
spot: market stall, wood pile, shelf, clutter heap, gable roof

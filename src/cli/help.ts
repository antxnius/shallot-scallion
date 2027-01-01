// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The text of --help. A test builds the examples in it.

export const HELP = `scallion - fences, walls, paths and roofs from a line, a face, an area or a spot

Usage:
  scallion list                         all kits (--shape line|face|area|spot, --tag <tag>)
  scallion info <kit>                   parameters and parts of a kit
  scallion validate <file>              check a project, a structure or a kit
  scallion build <file> --out <f>       write .png, .glb, .obj, .json or .csv; repeat --out for several
  scallion parts                        meshes of the part library
  scallion share encode <file.json>     structure to share code
  scallion share decode <code>          share code to structure (--out <file.json> to save it)
  scallion setup [folder]               note for AI agents in the AGENTS.md of a game: only shows it,
                                        --write adds it, --remove takes it out again

  scallion --skill                      guide for AI agents, also good to read for people

Files:
  A project holds several structures and can also be opened in the program:
  { "format": "scallion-project", "structures": [ <structure>, <structure> ] }
  A single structure, a plain list of them and a share code can be built too.
  Of two surfaces on the ground the higher one is on top, at equal height the later one.

One structure for each of the four shapes. Metres, Y up; "name", "params" and "seed" may be left out:
  line   { "name": "Fence", "kit": "wattle-fence", "params": { "height": 1.2 }, "seed": 1,
           "shape": { "type": "line", "points": [[0,0,6],[10,0,6]],
                      "openings": [{ "kind": "gate", "at": 5, "width": 1.4 }] } }
  face   { "kit": "timber-frame-wall",
           "shape": { "type": "face", "origin": [0,0,4], "angle": 0, "length": 6, "height": 2.5,
                      "openings": [{ "kind": "door", "x": 2.5, "y": 0, "width": 1, "height": 2 }] } }
  area   { "kit": "paving", "shape": { "type": "area", "points": [[0,0,0],[6,0,0],[6,0,4],[0,0,4]] } }
  spot   { "kit": "wood-pile",
           "shape": { "type": "spot", "position": [8,0,2], "angle": 90, "size": [2,1.2,0.6] } }

Openings are measured in two ways:
  "at"  on a line: the MIDDLE of the gap, in metres along the line from its first point
  "x"   on a wall: the LEFT EDGE of the opening, in metres along the wall from "origin"; "y" is its foot
  So a gate with "at": 5, "width": 1.4 goes from 4.3 to 5.7, a door with "x": 2.5, "width": 1 from 2.5 to 3.5.

Options for build:
  --strict             fail if there are warnings, e.g. wrong settings (also for validate)
  --force              overwrite existing files
  --ground <m>         height of the ground in the picture and for the hint about floating structures
                       (also for validate; default 0, below it --ground=-1); nothing is moved
  --view <view>        PNG: one view, corner|back|top|front|side; without it four views in one picture
  --focus <number>     PNG: look at one structure; the numbers are in the picture and in the printed list
  --size <w>x<h>       PNG: pixels, default 1232x924
  --no-labels          PNG: only the picture, without numbers, titles and the scale of the top view
  --mode <mode>        GLB: "merged" (default) or "instanced" (EXT_mesh_gpu_instancing, smaller;
                       three.js loads both, Shallot only merged)
  --no-textures        GLB: plain colours instead of textures
  --look <game|plain>  PNG, GLB, OBJ: models made in Blender (default, if they are there) or plain meshes
  --separator <char>   CSV: "," (default) or ";"

Other options:
  --kits <file.json>   load own kits too (one kit or a list); may be repeated
  --models <file.glb>  use this file with models instead of models/models.glb
  --lang <en|de>       language of kit and part names
  --json               machine-readable output for list, info, parts, validate and build
  --version, --help, --skill

Exit codes: 0 fine, 1 failed or not valid, 2 wrong usage`;

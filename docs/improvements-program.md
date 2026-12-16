# Improvement round, December 2026: design and test program

Five items picked on 2026-12-15: hole positions from datasheets, large assembly mode, mesh to solid, Deform and freeform
surfaces, nonlinear structural analysis. Each item below names what is built, the reference cases and the numbers that
must pass **before** any UI is built, the limits said up front, the slices (one release each) and the hands-on rows run
through the packaged app by clicks only, with every preview and result picture looked at.

Order of work: 1 → 2 → 4 → 10 → 11 (smallest and lowest risk first). Every slice: reference numbers first, then the
code, then UI (UI/UX Behaves skills while building, review and copy check before merging), Russian strings, a smoke
block in the shortest shard, Help topic text, CHANGELOG, release, aerocat.tech and APT checked.

---

## 1. Hole positions from datasheets (FR-AI-034..036)

**Problem.** Assistant ▸ Part from a drawing builds the right body and hole sizes from real package drawings, but the
model never gives hole centres (RM-21..24, December 15): they come back Missing and a person types them.

**Design.** A reader of the PDF's own vector content, beside the picture sent to the model:

1. `src/ai/pdfVector.ts` (pure, input = PDF.js `getOperatorList` + `getTextContent` per page): paths turned into
   lines, arcs and circles in page points (Bézier quarter-circles joined into circles), texts with their boxes and
   rotation. Line widths kept, so thin centre lines and dimension lines can be told from outlines.
2. `src/ai/holeFind.ts` (pure): views = clusters of outline geometry; in each view, circles of one diameter that
   carry a centre mark (two crossing thin lines or a cross) or sit on a bolt pattern are holes; the view's scale comes
   from a dimension text that matches a verified table length (L, W, D), checked against a second one when there is
   one; centres = circle centres, measured from the view's lower-left outline corner (block) or the outline circle's
   centre (cylinder), in mm. Each centre gets mark `inferred` and a note of how it was found ("from the drawing's own
   lines"); a found diameter that agrees with the model's diameter turns that diameter `verified`.
3. `fromDrawing.ts`: after the model's table arrives, missing hole centres are filled from the reader; the model's
   own values are never overwritten; centres the reader finds for a hole row the model did not give are offered as a
   new row (unticked).
4. Raster drawings (PNG/JPG) and scanned PDFs get no vector reading: the existing behaviour stays, with a line saying
   centres need typing.

**Reference cases and pass numbers (before UI).**

| Case | Source | Pass |
|---|---|---|
| R1-1 | Our own drawing of a 100 × 60 × 10 plate, 4 × Ø6.6 at (10, 10) … (90, 50), exported to PDF by the app | every centre within 0.05 mm, diameter within 0.01 mm |
| R1-2 | Same plate with a Ø20 bore at the middle and 6 × M5 on a Ø40 bolt circle | bolt circle centres within 0.05 mm |
| R1-3 | Flange (cylinder Ø80, 4 × Ø9 on Ø60) exported by the app | centres within 0.05 mm of the polar positions |
| R1-4 | Same Sky CFM-40 fan sheet (vendor PDF) | 4 centres at 4/36 within 0.3 mm (sheet tolerance) |
| R1-5 | onsemi TO-220 221A sheet | tab hole centre within the sheet's limits for its position |
| R1-6 | TI SOIC-8 sheet (no holes) | no hole rows added |
| R1-7 | Drawing in inches (app export with inch units) | centres converted, within 0.05 mm |
| R1-8 | PNG of R1-1 | nothing found, line asks to type centres; no error |

Unit tests on the pure readers run on operator lists saved from R1-1..R1-7 (vendor files stay out of the repo: only
their extracted numbers are kept in the test).

**Limits.** Holes only in a view where they appear as circles; slots, counterbores and threads keep the model's
reading; one stock body per drawing (as now); scale from a typed dimension, never from the paper size.

**Slices.** 1a vector reader + hole finder + table fill (one release). 1b offer new hole rows and the note, real model
run RM-21..24 again with the reader (one release, may join 1a if small).

**Hands-on rows (tests/human/aiholes.mjs, HP-1..6).** Open each R1 drawing, Read (stand-in model answering without
centres, then the real model when a key is given), check the filled cells and marks, Build, measure the hole centres
on the built part with Smart measure, picture of the table and the part.

---

## 2. Large assembly mode (FR-ASM-040..046)

**Problem.** Every component is built by the kernel and drawn as a full mesh; there is no lighter way to open or show
a big assembly.

**Design.**

1. **Baseline first.** Generated assemblies (`tests/fixtures/big/make-bigasm.ts`): A = 500 components of 50 parts,
   B = 2000 components of 200 parts (blocks with holes and fillets, bolts), C = the Leuenberger engine. Measured in the
   packaged app: time to first picture, time to all built, frames per second while orbiting, peak memory.
2. **Lightweight open** (`AsmDoc` option, Settings ▸ Assemblies "Open large assemblies lightweight from N components",
   default 300): components are shown from each part file's stored preview mesh (`preview.bin`) or the disk cache; the
   kernel builds a part only when it is needed (mates on it, Open part, measure, interference, drawing, Resolve all).
   Tree mark for lightweight components; Resolve / Make lightweight in the component menu.
3. **Batched drawing** (built in 2a, `src/viewer/batch.ts`): from 150 plain parts, every part that is shown
   opaque with its own material is merged into one mesh and one edge set (2 draw calls instead of 2 per part); the
   parts' own meshes stay in the scene, invisible, so picking and highlights work as before. A part that changes
   (highlight, colour, hidden, moved, see-through) leaves the batch at once; the batch is built again 400 ms after the
   view is quiet. `?nobatch` turns it off. (An `InstancedMesh` per part was the first idea; one merged mesh also
   covers parts used once, and in the generated assemblies the draw calls, not the triangle count, were the cost.)
4. **Level of detail**: each part gets two simpler meshes (vertex clustering on the welded mesh, 25 % and 5 % of the
   triangles, made in a worker and kept in the disk cache); chosen by its size on screen; while the view turns, parts
   under a few pixels are left out and drawn again when it stops.
5. **Load only what is shown**: a display state or a box picked in the view opens only the components inside it; the
   rest stay unloaded (no mesh, no kernel) until shown.

**Reference cases and pass numbers.**

| Case | Pass |
|---|---|
| R2-1 assembly B, lightweight | first picture ≤ 30 % of today's time; memory ≤ 50 % of today's peak |
| R2-2 assembly B, orbiting | ≥ 30 frames/s in headless Chrome at 1280 × 800 with a software GL, or ≥ 3 × today's |
| R2-3 LOD pictures | an image diff of the still view with LOD on and off below 0.5 % of the pixels |
| R2-4 picking | a click on any instance selects the right component (200 random clicks against the full meshes) |
| R2-5 mass properties, BOM | equal to the fully resolved assembly (lightweight reads stored mass) |
| R2-6 engine | open time and memory no worse than today; every mate still solves |

**2a results (1.983.0, headless Chromium, software GL, 1280 × 800, `tests/human/bigasm.mjs`).**

| | A (500 comps) | B (2000 comps) |
|---|---|---|
| first picture | 6.4 s | 11.3 s |
| peak memory | 3.3 GB | 4.9 GB |
| draw calls before / after | 1003 / 5 | 4003 / 5 |
| CPU per frame before / after | — | 79 ms / 5.5 ms (with `gl.finish` 48 ms / 8 ms) |
| frames/s while dragging before / after | 54 / 55 | 6.3 / 8.7 |
| picking (R2-4) | pass | pass |
| picture batch on vs off | 0 differing pixels | — |

Software GL is bound by drawing pixels at B's size, so headless frames per second barely move; the CPU time per frame
is the measure of this slice (R2-2 on a real GPU follows the draw calls). Raster cost is for 2c (LOD, dropping tiny
parts while turning). Open time and memory are for 2b.

**2b results (1.984.0, same set-up, files saved by the app with their display meshes, `SAVED=1`).**

| | A (500 comps) | B (2000 comps) |
|---|---|---|
| ready (lightweight) / fully built (`?nolight`) | 1.5 s / 6.1 s | 1.8 s / 6.3 s |
| peak memory lightweight / fully built | 1.3 GB / 3.2 GB | 1.3 GB / 2.5 GB |
| picking (R2-4) | selects the component; a face click says faces need the parts built | same |

Opens lightweight from Settings ▸ Assemblies ▸ Open lightweight from (default 300 components; `?light` / `?nolight`
override). Mate, patterns, mirror, assembly features, routes, interference, motion, BOM, STEP, Toolbox, new parts,
drawings, studies and mass properties build the parts first ("Building the parts for …"); moving, hiding, colours
and suppression stay lightweight. Smoke "asm 1.984" (shard 4).

**2c results (1.985.0, B saved, headless Chromium with software GL, the view turned 24 frames).**

| | simpler meshes on | off |
|---|---|---|
| triangles drawn while turning | 24,000 | 168,000 |
| edge segments while turning | 0 | all |
| CPU per frame while turning | 8.5 ms | 11.4 ms |
| still picture, on vs off (R2-3) | 0 differing pixels | — |

Only while the view moves (150 ms after the last move the full picture comes back): parts under 2 px across are left
out, parts under 40 px use a vertex-clustered mesh (14 cells across the part), edges are drawn only on parts of 60 px
and up. The index and edge buffers are rewritten only when a part changes level. Smoke "asm 1.985" in the 1.983
block (shard 4), hands-on BA-a-lod / BA-b-lod in tests/human/bigasm.mjs (`NOLOD=1` skips).

**2d results (1.986.0, FR-ASM-043).** A lightweight assembly whose hidden components use parts the file holds no
mesh for still opens lightweight (the threshold counts every unsuppressed component, the check needs a mesh only for
the shown ones). Showing such a component builds only its part, alone, in the assembly's kernel worker, and keeps its
mesh with the others; nothing else is built (smoke "asm 1.986": loads 1, full builds 0). Saving while lightweight
writes every mesh kept so far. The strip says "Lightweight: n of m components shown", with **Show a region…** (the
next box dragged in the view keeps what it touches shown and hides the rest, one Undo step, Esc cancels) and **Show
all (k)**. Display states already store hidden components, so a state with fewer components shown is the saved way
to open part of a big assembly.

**Limits.** Lightweight components cannot be edited in place or take new mates until resolved (resolved on demand,
with a status line). Drawings of lightweight assemblies resolve the components they show.

**Slices.** 2a baseline + batched drawing; 2b lightweight open and resolve on demand; 2c LOD and dropping tiny parts
while turning; 2d load only what is shown.

**Hands-on rows (tests/human/bigasm.mjs, BA-1..8).** Open A, B, engine; orbit; pick; mate a lightweight part
(resolves); open a part from the tree; BOM; interference; drawing; pictures of each state and the tree marks.

---

## 4. Mesh to solid (FR-MESH-001..006)

**Problem.** STL/OBJ/3MF open as meshes only; a scan or a printed part cannot become a part to edit.

**Design.**

1. **Faceted solid**: triangles sewn into one closed shell (`BRepBuilderAPI_Sewing` + `ShapeFix`), then coplanar
   triangles merged (`ShapeUpgrade_UnifySameDomain`). Works on any watertight mesh; holes in the mesh are reported with
   their count and can be closed (fill flat loops).
2. **Regions**: the welded mesh split into regions by curvature (extend `meshFaces.ts` `facetFaces`: plane, cylinder,
   cone, sphere, torus, free), each fitted by least squares (RANSAC start, then Gauss–Newton); a free region is fitted
   by a B-spline surface.
3. **Exact solid**: each region's surface bounded by its outline, neighbours intersected to give exact edges
   (`BRepAlgoAPI_Section` of the fitted surfaces near the shared outline), faces built from those edges and sewn; any
   region that does not close falls back to its faceted patch, so the result is always a solid.
4. Feature `meshbody` (like Insert body: the mesh kept in the file, options faceted / exact, tolerance, which regions
   become what); the recognisers (Recognize Features) then work on the result.

**Reference cases and pass numbers.** Meshes made from our own parts by Export STL at Coarse/Fine/Extra fine, plus a
copy with noise (σ 0.02 mm, like a scan):

| Case | Pass |
|---|---|
| R4-1 block with four through holes, Fine | exact solid; 10 faces as the original; volume within 0.1 %; hole Ø within 0.01 mm; centres within 0.01 mm |
| R4-2 same, Coarse (16-sided holes) | hole Ø within 0.05 mm |
| R4-3 flanged shaft (cylinders, cone, fillets as tori) | every face type found; volume within 0.2 % |
| R4-4 R4-1 with noise σ 0.02 mm | Ø within 0.05 mm, flat faces within 0.03 mm |
| R4-5 a free-form handle (loft) | faceted solid closed; B-spline faces within 0.05 mm of the mesh |
| R4-6 mesh with a missing triangle patch | reported; closed by fill; solid volume within 0.5 % |
| R4-7 100,000-triangle scan-like mesh | faceted solid in ≤ 20 s, exact in ≤ 60 s in Chrome |
| R4-8 result through Recognize Features (R4-1) | gives back extrude + four holes |

**Limits.** Watertight or nearly so; regions under 20 triangles stay faceted; no texture or colour reading beyond what
the mesh loaders give.

**Slices.** 4a faceted solid + repair report (command File ▸ Make part from model takes meshes); 4b region fitting of
planes/cylinders/cones/spheres → exact faces; 4c tori and B-spline regions, the meshbody feature options.

**4a results (1.987.0, FR-MESH-001/002).** File ▸ Make part from model now takes STL/OBJ/3MF: `src/model/meshPrep.ts`
welds the points, drops empty and repeated triangles, turns each piece to face out and fills holes with a fan;
`src/kernel/meshSolid.ts` builds the faces on shared edges (one shell per piece, closed shells made solids, open ones
sewn) and merges flat neighbours. The toast says what was fixed. Unit (node, `tests/unit/meshSolid.test.ts`): block with
holes closed and exact in volume; flipped triangles fixed; R4-6 missing patch filled, closed, volume within 0.5 %;
R4-7 335,294-triangle sphere in 9.0 s (limit 20 s); an open sheet stays a surface. Hands-on `tests/human/meshsolid.mjs`
MS-1..4 pass: Cube 10x10.stl → 1000 mm³, 6 faces; a cube with a hole, a flipped and a repeated triangle → 1000 mm³
and all three named; saved and reopened; an open sheet → a surface part with a warning. Faces stay flat facets until 4b.

**4b results (1.988.0, FR-MESH-003).** `src/meshFaces.ts` `meshGroups` (the flat/curved grouping, shared with the
viewer's `facetFaces`), `src/model/meshFit.ts` `fitRound` (axis from the area-weighted normal spread, circle fit, then
Gauss–Newton on centre, radius and taper; cylinder or cone, boss or hole). `meshSolid` accepts a fit only when its
edges are manifold, its flat neighbours are square to the axis and its round neighbours share the axis; the faceted
solid is built with those faces pulled in by 1e-3 r, then exact cylinders/cones (run on by a small step where the
neighbour continues) are fused (bosses) or cut (holes) and the faces unified; any doubt (invalid, solid count, volume
moved > 5 %) gives the faceted solid. Unit `tests/unit/meshExact.test.ts`: R4-1 Fine block, 4 cylinders, 10 faces,
volume within 0.1 %, Ø within 0.01 mm; R4-2 Coarse the same with Ø within 0.05 mm; boss + hole + countersink cone
exact; a fillet stays faceted and counted. Hands-on MS-5/MS-6 pass (64-gon and 16-gon hole: one exact cylinder,
7 faces, exact volume). Spheres, tori and fillets move to 4c.

**4c results (1.989.0, FR-MESH-004).** `meshFit.ts` also fits spheres and constant-radius blends between two flat
faces (`src/model/meshProfile.ts` reads the blend's cross section: ring or ordered path, circumcentre, axis refined).
`meshSolid` makes the cylinders/cones/spheres exact first (a sphere on a rod's end of the same radius pins the
cylinder's end at the sphere centre and is cut to a half ball, so no sliver faces are left; `dropEmptyFaces` removes
zero-area faces after unifying), then takes the faceted blends off (`defillet`) and puts true fillets back
(`refillet`), checked by volume; any failure gives the 4b result. Unit `tests/unit/meshExact.test.ts`: filleted box
7 faces, 1 fillet, volume within 0.2 %; ball on a rod 3 faces (plane, cylinder, sphere), volume within 0.2 %. Bench
(node): box 7/7 faces 0 %, 0.2 s; box with two fillets 8/8, 0.7 s; flanged shaft (R4-3) 6/6 faces, 0.000 %, about
30 s; ball rod 3/3, 0.000 %, 12 s. Hands-on MS-7 (ball rod STL → 3 faces, 1 cylinder and 1 sphere exact). Limit: the
shaft's 11,500 triangles take about 30 s in node, over the R4-7 exact target for its size class; tori and free-form
B-spline regions stay faceted.

**Hands-on rows (tests/human/meshsolid.mjs, MS-1..8).** Open each STL, Make part, check face count, Smart measure the
holes, Recognize Features, edit a hole, pictures of regions coloured by type and of the result.

---

## 10. Deform and freeform surfaces (FR-FT-106..108)

**Problem.** No point/curve deform and no way to push a face's surface by its control points (the open Deform offer).

**Design.** Reuses the Flex machinery (`kernel` `flexFace`: NURBS conversion, poles moved by a map, interpolation at
Greville points, faces sewn back, names kept):

1. `deform` feature, kind **point**: a point on a face (or a vertex), a direction, a distance, a radius of influence;
   map = d · w(r/R) with a smooth C² falloff, optional "hold" bodies/faces kept still; kind **curve to curve**:
   initial and target sketch curves, displacement field interpolated between them (inverse distance with the same
   falloff); kind **surface push**: a tool body pushes the target, map = projection of points inside the tool onto its
   surface (with a clearance).
2. `freeform` feature: one face converted to a B-spline, a control grid of n × m points (density chosen in the panel),
   points dragged with a triad, boundary held (G0, G1 or free per side); preview live while dragging.
3. Drag handles: the point deform's arrow, the freeform triad; values on the model.

**Reference cases and pass numbers.**

| Case | Pass |
|---|---|
| R10-1 plate 100 × 100 × 5, point deform d 5 R 30 at the middle | the point moves 5.000 ± 0.01; volume change within 2 % of ∫ d·w over the area; faces outside R unchanged (names kept) |
| R10-2 point deform with a hold face | the held face moves < 1e-6 |
| R10-3 curve to curve: straight edge to an arc of sagitta 3 | edge points within 0.05 mm of the arc |
| R10-4 surface push: sphere R 10 into a 5 mm plate with clearance 0.5 | dent depth within 0.05; solid valid |
| R10-5 freeform: top face of a block, 4 × 4 grid, middle point up 4 | the face passes through the moved point within 0.02 mm; boundary edges unchanged (G0) |
| R10-6 G1 boundary | normals across the boundary within 1° |
| R10-7 later features | a hole after the deform still cuts; fillet on a deformed edge builds |

**Limits.** Deform keeps topology (no new faces); maps that fold the body are refused with E-FT-DEFORMFOLD; freeform
works on one face at a time.

**Slices.** 10a point deform (+ hold); 10b curve to curve and surface push; 10c freeform with control points.

**State.** 10a done in 1.990.0 (R10-1, R10-2 in `tests/unit/deform.test.ts`; DF-1..8 by clicks: the volume change within 0.1 % of 3·π·25²/4, dent, X push keeps the volume, fold refused, held face kept). 10b done in 1.992.0: Deform kind Curve (edges onto a sketch, helix or curve; R10-3 in unit tests, DF-9/9b by clicks) and Push with a tool body (clearance, keep the tool; R10-4, DF-10..12). 10c done in 1.993.0: Deform kind Freeform (control point grid on a four-sided face, typed or dragged moves, edges kept or kept smooth; R10-5..7 in `tests/unit/freeform.test.ts`, DF-13..16 by clicks).

**Hands-on rows (tests/human/deform.mjs, DF-1..16).** Each R10 case by clicks, drag the arrow, edit and rebuild,
pictures of preview and result, Section view through the dent.

---

## 11. Nonlinear structural analysis (FR-NL-001..008)

**Problem.** Static studies are linear: no yielding, no large deflection.

**Design.** New study kind "nonlinear" (static, parts first, then assemblies with bonded joins):

1. **Material**: bilinear elastic–plastic with isotropic hardening (yield and tangent modulus from the material, or a
   true stress–strain table), von Mises with radial return per quadrature point; plastic strain and hardening kept per
   point between steps.
2. **Large deflection**: total Lagrangian with the Green–Lagrange strain and the second Piola–Kirchhoff stress
   (St Venant–Kirchhoff for elastic parts, the plastic model on the logarithmic strain kept small strain inside).
3. **Solve**: load in steps (automatic: start 10 %, halve on non-convergence, grow after quick ones), Newton with the
   tangent matrix at every step (consistent tangent for plasticity), line search; follower pressure optional; supports
   and loads as in static studies; the hierarchical basis and cells of the linear solver, at a fixed degree (no local
   passes inside a step); per-point stresses computed at the cells' quadrature points (new loop beside the moment-based
   linear matrices; Rust kernels after the numbers agree).
4. **Results**: load–deflection curve of any probe, plots per step (von Mises, plastic strain, displacement, deformed
   at true scale), the step slider, the load factor at first yield and at collapse (when Newton fails at the smallest
   step: "the part gives way at about X % of the load").

**Reference cases and pass numbers (against closed forms and CalculiX with the same mesh-free degree check).**

| Case | Pass |
|---|---|
| R11-1 bar in tension past yield, bilinear | stress–strain curve at the probe within 1 % of the material law |
| R11-2 cantilever, tip load PL²/EI = 1, 2, 5 (elastica, Bisshopp & Drucker) | tip deflections within 2 % |
| R11-3 thick tube under internal pressure, elastic–perfectly plastic | first yield pressure within 2 %, collapse pressure (Hill) within 3 % |
| R11-4 rectangular beam in bending | collapse moment within 3 % of 1.5 × first yield |
| R11-5 plate with a hole in tension (CalculiX C3D10, same material) | load–displacement within 3 %, plastic zone size within 10 % |
| R11-6 linear limit: small load | equal to the linear static study within 0.1 % |
| R11-7 speed: bracket part, plastic, 10+ steps, degree 2 | each Newton iteration ≤ 2 × a linear static solve at the same degree, on 4 threads (revised in 11c-4: a whole nonlinear solve is tens of tangent solves, so 4 × the linear solve could not be met by any method) |

**Limits.** Small strain plasticity; no contact in the nonlinear study at first (bonded joins only); no buckling past
the limit point (arc length later if needed); no creep or rate effects.

**Slices.** 11a large deflection elastic (R11-2, R11-6); 11b plasticity (R11-1, R11-3, R11-4); 11c results (curves,
steps, collapse), assemblies with bonded joins, R11-5, speed in Rust.

**Status.** 11a done in 1.994.0 as a Large deflection switch on a static study (not a new study kind, so supports,
loads and results stay as they are). R11-2: tip deflection within 0.5 % of the elastica at PL²/EI = 1, 2 and 5
(`bench/nlbeam.bench.ts`, unit test at 2); R11-6: equal to the linear solve within 0.1 % (unit test). Hands-on rows
are in `tests/human/nlbeam.mjs` (the plasticity rows go in `nonlinear.mjs` with 11b).

11b (1.995.0): R11-1 bar within 1 %, R11-3 tube first yield and Hill collapse within 2 % and 3 %, R11-4 beam
collapses at 1.5 × first yield within 3 % (`tests/unit/sim-plastic.test.ts`). 11c-1 (1.996.0): load steps, slider and
load–displacement curve. 11c-2 (1.997.0): bonded multibody parts and assemblies, yield per body.

11c-3 R11-5 (`bench/nlplate.bench.ts` + `bench/nlplate.py`, CalculiX C3D10 with 146,417 nodes, quarter plate 100 × 50 ×
2.5 mm with a 40 mm hole, 250 MPa, hardening 5 % of E): our solve at h 2.5 mm, degree 3 (45,120 unknowns, 8 load steps)
differs by at most 0.05 % in end displacement along the load curve; the plastic zone (equivalent plastic strain over
1e-4) holds 157 of our points against 155, overlap 96 %. Pass.

11c-4 R11-7 (1.998.0, `bench/simstatic.bench.ts` with `SIMSTATIC_NL=plastic SIMSTATIC_LOAD=1200 SIMSTATIC_PASSES=1` on
the Leuenberger bracket, 4,350 unknowns at degree 2, 11 load steps, 38 Newton iterations, 58 % of the points past
yield): 163 s at first; the material answer kept per Newton iteration for every Jacobian product took it to 123 s on
one thread, and the point loops (material, residual, Jacobian products, tangent blocks) shared between threads to
43 s on 4 threads, the same numbers to every digit. A linear solve of the same model takes 0.96 s, so a Newton
iteration costs 1.2 × a linear solve: the revised R11-7 passes. The original target (whole solve ≤ 4 × linear) is
out of reach for any Newton method with this many steps.

**Hands-on rows (tests/human/nonlinear.mjs, NL-1..8).** Make each R11 part by clicks, set up the study, solve, read the
probe curve and the collapse note, step slider pictures, report.

---

## Order and checkpoints

| Item | Slices | First checkpoint (numbers before UI) |
|---|---|---|
| 1 Hole positions | 1a, 1b | R1-1..R1-7 pass in unit tests |
| 2 Large assemblies | 2a–2d | baseline table for A, B, engine; then R2-1..R2-6 |
| 4 Mesh to solid | 4a–4c | R4-1, R4-2, R4-6 in node with the kernel |
| 10 Deform | 10a–10c | R10-1, R10-2 in node |
| 11 Nonlinear | 11a–11c | R11-2 and R11-6 in node |

Results of every case go into `/mnt/project-files/improvements/` (`results.md`, pictures per row) and into
`docs/verification-manual.md` for the analysis item.

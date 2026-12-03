# Structural analysis: validation against CalculiX

FRS-structural NFR-SIM-022. Three real parts of the model steam engine (project files, `.mcadprt`) are solved by
the app's meshless solver and by CalculiX 2.21 on a second-order tetrahedral mesh of the same geometry, with the
same supports, loads and material. The margins are those of NFR-SIM-020: displacements within 3 %, peak stress
away from singularities within 5 %, reactions within 0.1 % of the applied load.

CalculiX and Gmsh are used offline for this comparison only. Nothing of them is shipped with the app.

## Set-up

All three parts are steel (E = 210 000 MPa, ν = 0.3), held on one face (fixed) and loaded by a force spread evenly
over picked faces.

| Part | Held | Loaded | Force, N |
| --- | --- | --- | --- |
| Fork link (2-06.1) | end of the stem | pin holes of the fork (both walls) | 0, 0, −40 |
| Connecting rod (2-03, two bodies) | big end bore | small end bore (both walls) | −400, 60, 0 |
| Bracket (1-01.4) | underside of the foot | bore of the forked lug (both walls) | 0, 80, −200 |

The app: six passes (degrees 2, 3, 4 everywhere, then raised to 6 where the estimated error is highest), about
150 cells. CalculiX: the part written as STEP by the app's kernel, meshed by Gmsh with ten-node tetrahedra
(`C3D10`), the force put on as the consistent nodal loads of a uniform traction.

## Results

| Part | CalculiX mesh | App: unknowns | Largest displacement, mm (CalculiX / app) | Difference | Displacement field, RMS | Peak von Mises, MPa (CalculiX / app) | Difference | Stress field, RMS | Reactions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fork link | 71 014 nodes, 46 028 elements | 22 365 | 0.024887 / 0.024698 | −0.76 % | 0.61 % | 59.13 / 59.23 | +0.18 % | 2.3 % | 1e-7 % |
| Connecting rod | 86 045 nodes, 53 618 elements | 17 052 | 0.14972 / 0.14761 | −1.41 % | 1.48 % | 49.93 / 49.33 | −1.21 % | 3.1 % | 1e-7 % |
| Bracket | 75 187 nodes, 46 668 elements | 20 475 | 0.0046832 / 0.0046013 | −1.75 % | 2.05 % | 14.11 / 14.32 | +1.50 % | 3.1 % | 4e-5 % |

All three are inside the margins.

How the numbers are taken:

- The displacement is compared at CalculiX's corner nodes; the RMS column is the root mean square of the
  difference over the root mean square of the reference.
- The stress is compared at CalculiX's integration points. Points nearer than a tenth of the part's size to the
  support, and points near sharp inside corners (where the exact stress is unbounded and both solvers only grow
  with refinement), are left out. The peak is the highest value among the points that are left, in each solver.
- Reactions: the support's total force against the applied force.

Remarks:

- On the connecting rod the two peaks sit at different points of the loaded bore's rim. At CalculiX's own peak
  point (an integration point 0.1 mm under the loaded surface, where its nodal loads enter) the app reads
  34.8 MPa. The stress field as a whole differs by 3.1 % RMS.
- The app's largest displacement is 1 to 2 % low on all three parts: the method converges from the stiff side, and
  the strain energy was still rising by 0.2 to 0.3 % in the last pass.
- With three passes only, the bracket is 5.3 % low in displacement; the app says so itself (energy change 4.2 %,
  above the 2 % it stops at).

## What the comparison found

Defects, fixed in 1.648.0:

1. The connecting rod is two bodies that stand 0.00002 mm apart in the file. They were not joined, and the study
   refused the part. Bodies up to 0.001 mm apart are now bonded.
2. A bore that a slot cuts in two is one named face with two walls. The view lit both walls and the panel said
   "1 face", but the solver loaded only the first wall. Every wall of a picked face is now used.
3. On the bracket the solver overshot from degree 5 on (strain energy 6 % too high in pass 4) and failed in
   pass 5. A few merged cut cells need a far larger interior penalty than the formula gives once the degree is
   high. The penalty of every cut element is now measured (the largest ratio of its boundary flux energy to its
   strain energy) and raised where the formula falls short.

The test set that followed (an engine stage assembly, `tests/human/set-shaft.mjs`) found a fourth:

4. A component much thinner than the cells (a 6.5 mm base plate among parts 430 mm across) has no cell a quarter
   full, so the scraps of cells at its rim were joined to nothing. One of them, holding next to no material, made
   the stiffness matrix indefinite. Such a component's own fullest cells are now what the scraps join.

## Assemblies (1.798.0)

Two solids of different materials touching over whole faces, bonded. Built with OpenCASCADE by
`bench/simvalasm.bench.ts`, written as one STEP file; Gmsh fragments them (shared nodes on the touching faces, i.e.
bonded) and CalculiX solves them on ten-node tetrahedra. The app solves them as an assembly (one component per solid,
joined where they touch, gap 0.1 mm), six passes for static cases, three for modes.

| Case | What |
| --- | --- |
| lap | Steel plate 100 × 20 × 5 and aluminium plate 100 × 20 × 5 overlapping by 30 mm; the steel plate's end held, the aluminium plate's end loaded by 500, 0, −50 N |
| post | Aluminium post Ø 20 × 60 standing on a steel plate 80 × 80 × 10; the plate's underside held, the post's top loaded by 200, 0, −500 N |
| pin | Steel pin Ø 12 × 50 bonded in the bore of an aluminium lug 50 × 30 × 10; the lug's end held, both pin ends loaded by 0, 300, 0 N in all |
| lap-heat | The lap joint, steel end held, both plates warmed from 20 to 120 °C (α 12 and 23 × 10⁻⁶ /K): they bend like a bimetal strip |
| *-modal | The same three assemblies held as above, first six modes |

Static:

| Case | CalculiX mesh | App: unknowns, time | Largest displacement, mm (CalculiX / app) | Difference | Displacement field, RMS | Peak von Mises per body, MPa (CalculiX / app) | Stress field, RMS | Reactions | Force through the joint |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| lap | 92 573 nodes | 19 509, 15 s | 2.5468 / 2.5451 | −0.07 % | 0.05 % | steel 121.76 / 121.66 (−0.09 %), aluminium 42.89 / 43.49 (+1.39 %) | 0.40 % | 0 % | 0 % |
| post | 78 694 nodes | 31 563, 41 s | 0.030339 / 0.030263 | −0.25 % | 0.30 % | aluminium 14.34 / 14.54 (+1.41 %) | 0.54 % | 0 % | 0 % |
| pin | 84 042 nodes | 22 281, 89 s | 0.0079252 / 0.0079074 | −0.22 % | 0.17 % | aluminium 5.45 / 5.45 (−0.08 %), steel 13.88 / 13.81 (−0.52 %) | 1.38 % | 0 % | 0 % |
| lap-heat | 92 573 nodes | 19 404, 17 s | 0.44980 / 0.45307 | +0.73 % | 0.84 % | steel 126.63 / 127.11 (+0.38 %), aluminium 73.38 / 72.72 (−0.90 %) | 2.45 % | 0 % | — |

The stress peaks leave out points near the support and near the edges where a joint face ends at a free surface
(there the exact stress is unbounded). On the post every point of the steel plate is that near its support, so only
the post is compared. "Force through the joint" is the connection force the app reports against the load that must
pass through it.

Modes, Hz (CalculiX / app):

| Case | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| lap | 218.88 / 219.14 | 842.46 / 840.72 | 960.82 / 962.68 | 2490.6 / 2479.6 | 2725.1 / 2726.9 | 3227.6 / 3272.3 |
| post | 3620.3 / 3641.6 | 3634.6 / 3646.6 | 12793 / 12807 | 17552 / 17728 | 17653 / 17751 | 20751 / 20769 |
| pin | 1881.4 / 1885.1 | 4127.5 / 4149.4 | 5084.9 / 5096.2 | 7657.5 / 7727.6 | 11902 / 11999 | 17573 / 17731 |

All within 1.4 %.

What it found, fixed in 1.798.0:

1. A heated part's reactions were wrong: the reaction left out the thermal part of the stress at the support
   (σ = D ε − β ΔT I). A free bar held at one end and warmed by 100 °C read 126 kN at its support; it now reads 0.
   The stresses and displacements were right before.
2. The pin took 237 s, most of it in the terms joining the two bodies over the bore, whose facets are long thin
   slivers each given a full grid of points. The joins now sum half of each symmetric block, and a sliver gets
   Gauss points along its length and only 3 across: 90 s, the same results.

Run again: `node bench/run.mjs bench/simvalasm.bench.ts <work folder> [case]` (`SIMVAL_REUSE=1` keeps CalculiX's
results, `HOO` = Gmsh's high-order optimisation).

## 3D printed parts (1.801.0)

Two printed parts against CalculiX (`bench/simvalasm.bench.ts`, cases `print-beam` and `print-plate`). CalculiX
gets the same skin/core model as two materials: the skin (walls, top and bottom layers as the app's print field makes
them) in the solid PETG and the core in the infill's effective material (`coreStiffness`), meshed by Gmsh as two
bodies sharing their faces. Here: 600 cells, 6 passes.

| Case | Largest displacement, mm (CalculiX / here) | Displacement field | Peak von Mises skin / core, MPa (CalculiX / here) | Stress field |
| --- | --- | --- | --- | --- |
| print-beam: 60 × 15 × 10 mm, gyroid 15 %, cantilever, 20 N down | 0.9620 / 0.9687 (+0.69 %) | 0.71 % | 5.85 / 6.20 (+6.1 %); 0.17 / 0.16 (−3.4 %) | 2.80 % |
| print-plate: 44 × 20 × 6 mm with a Ø 10 mm hole, grid 30 %, 300 N pull | 0.1488 / 0.1483 (−0.34 %) | 1.89 % | 13.73 / 13.83 (+0.66 %); 1.66 / 1.71 (+3.0 %) | 4.56 % |

The beam's skin peak sits at the held corner, a stress singularity, so it grows with the passes in both solvers.

What it found, fixed in 1.801.0: the printed plate's energy fell from the fourth pass on and went negative, a
matrix no longer positive definite. A cell near the surface that is at most twice the skin deep took the source
points of its skin/core rule from a one-level octree: 4 places a direction, so a degree-5 function could strain
nowhere at all of them and the cell's stiffness was singular; the measured penalty then had nothing to bound. The
octree now has at least two levels (8 places a direction), and the energies rise pass by pass as they should
(`tests/unit/sim-print.test.ts`, thick skin at 5 passes).

## Running it again

```bash
apt install calculix-ccx gmsh && pip install gmsh
node bench/run.mjs bench/simfaces.bench.ts <part.mcadprt>          # the faces, to choose supports and loads
node bench/run.mjs bench/simval.bench.ts <folder of parts> <work folder> [con-rod|bracket|fork-link]
```

`SIMVAL_PASSES` (6), `SIMVAL_CELLS` (150), `SIMVAL_REUSE=1` (keep CalculiX's results in the work folder). The
same three set-ups are run through the UI by `tests/human/set-engine.mjs`.

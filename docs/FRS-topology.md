# Topology optimisation: functional requirements

Status: draft 2, 2026-12-16. Requested by Andrey: "Topology optimisation: lighten a part from its structural study."

## 1. Purpose

The user has a part with a static study (material, supports, loads). They ask the app to find where material can go: it keeps a share of the part's mass, removes the rest where it carries the least load, and shows what is left. Later the result becomes a part again and is checked by the usual meshless study.

It runs in the browser like every other analysis (no server, free tools only). It is a separate optimiser on its own grid, not the meshless solver: topology optimisation needs thousands of stiffness solves on one fixed grid, and a uniform voxel grid with a matrix-free multigrid solver is the established way to do that fast.

Out of scope for now: stress constraints, several load cases weighted together, frequency targets, thermal objectives, assemblies, overhang/printability rules, level-set or lattice methods.

## 2. Method

- Density method (SIMP): each grid element has a density x in [xmin, 1]; Young's modulus E(x) = Emin + x^p (E0 − Emin), p = 3, Emin = 1e-9 E0.
- Objective: least compliance (most stiffness) for the loads of the study; constraint: total density of the design elements = target share of the part's volume.
- Density filter (radius r in elements, cone weights), optimality criteria update (move 0.2, bisection on the Lagrange multiplier). Stop when the largest density change is under 0.01, when the compliance has moved less than `settle` (0.2 % in the app) over the last 10 iterations with the kept share on target, or at the iteration limit. On the app beam the settle stop ends at 46 iterations instead of 164 with a compliance 0.7 % above the full run.
- Grid: cubic elements of size h over the part's box; an element is in the part when its centre is inside the body. Elements outside are not modelled at all (not void elements). 8-node trilinear hexahedra, 3 unknowns per node.
- Solver: conjugate gradients preconditioned by a geometric multigrid V-cycle (each level's operator assembled once per design iteration as a 27-point node stencil, one damped Jacobi sweep (ω 0.5) before and after, coarse levels by Galerkin products PᵀKP of the trilinear prolongation kept per coarse element, a banded Cholesky solve on the coarsest level of at most 900 free unknowns, longest axis outermost). Each design iteration starts from the last displacement and solves to a relative residual of 1e-4: on R1 and R3 that gives the same designs as the direct reference (checked), at a fraction of the time.
- Supports and loads come from the study through `run.ts` `studyProblem`: a node is held when a held face's triangle lies within 1.5 h and the node is in the layer of 0.35 h nearest the face along its normal; a face load is shared by area to the nodes of the elements under each triangle. Elements touching a support or a load stay solid (density 1) and are left out of the design (keep regions).

## 3. Requirements

| ID | Requirement | Slice |
|----|-------------|-------|
| FR-TOP-001 | A Topology study of a part (its own study kind beside Static, Modal and Buckling) takes material, supports and loads like a static study and finds the lightest stiff shape. | TO1 |
| FR-TOP-002 | The user sets the share of mass to keep (10 to 90 %, default 40 %) and an accuracy level (Coarse / Medium / Fine = about 8k / 20k / 40k elements, measured at about 15 s / 1 min / 3 min in node on one thread). | TO1 |
| FR-TOP-003 | Solving shows progress (iteration, compliance, kept share) and can be stopped; it runs off the page's thread. | TO1 |
| FR-TOP-004 | The result is shown on the model as the surface of the kept material at a density threshold the user can move (default 0.5); the part is shown see-through beside it. | TO1 |
| FR-TOP-005 | The results list the kept mass (kg and %), the stiffness change (compliance against the full part on the same grid) and the iterations. | TO1 |
| FR-TOP-006 | Fixed, Fixed directions and Sliding (on faces square to an axis) supports and Force / Pressure loads are taken; supports that do not hold all directions hold only theirs. Hinge, elastic and enforced displacement supports refuse with a reason. Other loads (gravity, moment, torque, bearing, remote, centrifugal, temperature, flow pressure) refuse with a reason naming the load. | TO1 |
| FR-TOP-007 | Faces the user marks Keep stay solid; supported and loaded faces are always kept. | TO1 |
| FR-TOP-008 | Make part from the result: the kept surface becomes a new part through mesh to solid, opened beside the original. | TO2 |
| FR-TOP-009 | The new part can be checked by a static study with the same supports and loads (copied by face position). | TO2 |
| FR-TOP-010 | Smallest member size (mm) sets the filter radius. | TO3 |
| FR-TOP-011 | Symmetry about a plane through the part's middle (X, Y, Z). | TO3 |
| FR-TOP-012 | Pull direction for machining/casting (no undercuts along an axis). | TO3 |
| FR-TOP-013 | Speed: the element loops in Rust (sim kernel) and on all cores. | TO3 |
| FR-TOP-014 | Every new UI string has a Russian text. | all |
| FR-TOP-015 | Round holes on held, loaded and Keep solid faces (fastener holes) stay untouched in every variant of the result: a ring of material half the hole's radius wide (at least one cell) is kept around each, and Make a part leaves their walls exact. The study names round holes that are not marked and offers to keep them all. | TO2 |
| FR-TOP-016 | Made by = Milling (tool along X, Y or Z, cutter diameter 0.5 to 100 mm): the optimiser keeps the material the same all along the tool direction, and Make a part cuts through pockets from the original part with one sketch of lines and arcs whose inside corners have at least the cutter's radius; supports, loads and Keep solid faces keep a wall of three cells. Limits: through pockets only, one tool direction, a large cutter keeps more material than asked (the message says how much), and a result that would fall apart is refused. Pass numbers on the 100 × 40 × 10 plate, 35 % kept, 6 mm cutter along the thickness: one body, planes and cylinders only, kept volume within 8 points of the target, check-study move at most 1.3 × the printed variant's. | TO2 |
| FR-TOP-017 | Milling from several sides: the tool axes are ticked one by one (X, Y, Z; at least one). With two or three, each axis has its own field that is the same all along that axis, the material is their product (it stays only where no cutter takes it), a column that passes through a kept cell stays full for that axis, and Make a part gives one pocket sketch and one through cut per axis ("Pockets X", "Lighten X", …). An axis with nothing to cut is left out. Limits: every pocket still goes through the whole part along its axis, so a blind pocket is not made; the share kept is not known before the part is built. Pass numbers on the angle 80 × 40 × 8 + 8 × 40 × 60, 45 % asked, tools along two axes: one body, pockets from both sides, 40 to 66 % kept, the check study solves. Single axes X and Y on the plate stood up: same pockets as along Z (9, 36 % at a 4 mm cutter), under 3 % of clearly full or empty cells on the wrong side. | TO2 |

## 4. Reference cases and pass numbers

Set before coding; the slice is done when all pass at the grid sizes the app uses.

R1. Cantilever, the classic 3D test (60 × 20 × 4 elements, fixed at x = 0, a line load downwards along the bottom edge at x = 60, target 0.3, p = 3, r = 1.5, density filter). Our optimiser against an independent Python reference of the same algorithm with a direct sparse solver (`bench/topo_ref.py`):
- compliance of the first iteration (uniform density) within 1e-6 relative,
- final compliance within 1 %, final volume share within 0.1 %, iteration count within 20 %,
- density fields: mean absolute difference under 0.02.

R2. Plain stiffness: a full-density bar 80 × 8 × 8 elements, fixed at one end, end load: tip deflection against Timoshenko beam theory within 5 % (trilinear elements are stiff in bending; the size of that error is the point of the check, and it is the same at every density, so ratios between designs are what the app reports).

R3. MBB half beam (60 × 20 × 1 … 3D slab 60 × 20 × 2, symmetry at x = 0, roller at the far bottom corner, load at the top of the symmetry line, target 0.5): final compliance within 1 % of the reference and the known truss shape (four diagonals) visible in the density field.

R4. Solver: a 1e-4 solve takes under 20 CG iterations at uniform density and under 80 on a converged design; the 58k-element cantilever (120 × 40 × 12) takes about 3 s per design iteration in node on one thread (TO1). TO3 target: under 1 s on 4 cores (Rust kernel and threads).

Measured at app sizes (beam 100 × 20 × 20 mm, target 0.4, settle 0.2 %): 8,496 elements 46 iterations 13 s (0.29 s each), 20,480 elements 51 iterations 65 s (1.3 s each); the stiffness stencil is three quarters of the time, so TO3 moves it to Rust and threads.

Measured (TO1 core, 2026-12-16): R1 157 iterations against 156, final compliance 2417.524 against 2417.541 (0.00 %), mean |dx| 0.0000, 56 s; R2 tip −495.583497 = reference (beam theory 503.9: −1.6 %); R3 118 iterations against 118, compliance 890.6326 against 890.6330, 15 s.

R5. App bracket (a part with a hole, fixed at the hole, loaded at the far face): the result is one connected body, kept volume share at the target ± 1 %, and the compliance falls with every level (Coarse > Medium > Fine is not required, but each must be lower than the uniform-density design's).

R6 (TO2). Make a part: the kept surface is grown by 2 grid cells (`PART_GROW`, so thin members survive the cut), made a faceted solid by mesh to solid without exact faces, and cut from the part by a Combine common, so the part's own faces (and the study's supports and loads on them) keep their names.
- Unit: a bar Ø40 × 100 cut by a 50 × 10 slab gives the circular band's volume within 0.2 %, and `f1:start` / `f1:end` are still there (`tests/unit/topoMakePart.test.ts`).
- App beam 100 × 20 × 20 mm, target 0.4, measured in node: Coarse mesh to solid 2.8 s + common 4.0 s, 3,610 faces, volume share 0.378; Fine 6.4 + 8.3 s, 10,521 faces, 0.402. Pass: the made part's share is within 0.05 of the target, every feature builds, and its static study solves with the same supports and loads, moving more than the whole part does.

## 5. Limits named up front

- Results depend on the grid: thin members smaller than two elements disappear; Fine (40k elements) is about 2 mm on a 100 mm × 20 mm × 20 mm part.
- Compliance and stiffness on the voxel grid are relative numbers (trilinear elements, staircase boundary): the meshless study on the made part (TO2) gives the real displacement and stress.
- One load set (all loads of the study at once). Load cases are not combined.
- Stress is not limited: a design can have stress concentrations the original did not.

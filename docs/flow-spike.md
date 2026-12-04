# Flow analysis: FL0 spike report

Phase FL0 of [FRS-flow.md](FRS-flow.md). Code: `src/flow/` (solver), `native/sim-kernel` (Rust loops), `bench/flow*.bench.ts`; tests: `tests/unit/flow-solve.test.ts`, `tests/unit/flow-team.test.ts`. Numbers are from the cloud container (4 cores, node 22 and headless Chrome). Nothing of this is in the app's UI yet.

## Decisions

**D-F1, solver method: Cartesian cut-cell finite volume, steady RANS, double precision on CPU threads.** It meets every accuracy target below and the speed target on four threads, and it works on machines with no usable GPU.

**D-F2, GPU: none for now.** The pressure solve, the part a GPU would take, is down to 4 to 7 conjugate gradient steps per iteration and about a third of an iteration's time, so even a GPU pressure solve that cost nothing would make an iteration 1.5 times faster, short of the 2 times the FRS asks for before shipping it.

**Not measured: WebGPU and lattice Boltzmann timings (AT-FL0-4).** The cloud container has no GPU (headless Chrome renders in software), so a timing made here would say nothing about a desktop. The lattice Boltzmann option stays what the FRS already calls it: a candidate for transient flow (FL4), to be measured on a machine with a GPU before that phase starts.

## What the spike built

| Piece | File | Notes |
|---|---|---|
| Grid | `mesh.ts` | Octree over a box of root cells; a split halves a cell along every direction, 2:1 across faces. Only fluid cells are kept. A cut cell has one wall (area vector, distance) and open shares of its faces. Cells under 2 % full are dropped. |
| Solver | `solve.ts` | Collocated SIMPLEC with Rhie-Chow fluxes, linear upwind convection by deferred correction (clipped between the two cells' values), exact gradients of linear fields across size steps. Starts from the potential flow of the inlets. |
| Walls in cells | `solve.ts` | A cut cell whose centre is at or behind the wall takes its wall shear from a point 0.8 cell off the wall (laminar). Cut cells under half full get a little inertia so slivers settle (1.814.0). |
| Turbulence | `sst.ts` | k-ω SST (2003), wall treatment for any y+ (Reichardt's law), wall distance to the wall elements. |
| Pressure solve | `amg.ts` | Aggregation multigrid (blocks of 8 cells of one parent, strongest links on stretched grids), W-cycle on levels 1 to 5, coloured Gauss-Seidel, preconditioning conjugate gradients. |
| Threads | `team.ts`, `ops.ts` | Every loop is an "op" over items that writes only its own items, run in chunks of 4,096; sums are taken over the chunks in order. The numbers are the same bit for bit on any number of threads (AT-FL0-5). |
| Rust | `native/sim-kernel` | Every op without a hyperbolic tangent has a Rust twin on the shared WebAssembly memory, with the same numbers bit for bit as the TypeScript loop (NFR-FL-035). |
| Browser | `flow.worker.ts`, `bench.ts` | The solver's worker with helper threads; `tests/human/flowtime.mjs` times it in the packaged app. |

## Accuracy

| Benchmark | Result | Target |
|---|---|---|
| Lid-driven cavity, Re 100 / 1000 (Ghia et al.) | centreline velocities within 1 % / 2 % of the lid speed | 2 % |
| Plane channel, also through a patch of smaller cells | pressure drop within 1 %, second order | 1 % |
| Laminar pipe cut out of the grid, Re 100 | friction −0.6 % at 8 cells per radius, −0.13 % at 16 | 1 % |
| Cylinder in a channel, Re 20 (Schäfer & Turek 2D-1) | drag −0.2 %, recirculation within 5 % | 2 %, 5 % |
| Backward-facing step, Re 389 (Armaly et al.) | reattachment within 5 % of 7.94 step heights | 5 % |
| Sphere, Re 100 | drag within 3 % of Schiller-Naumann | 3 % |
| Turbulent channel, Re 50,000 | friction −2 % at y+ 60, +1 % at y+ 30, +7 % at y+ 15 | — |
| Turbulent pipe, Re 100,000 | friction −1.2 % at 8 cells per radius, −2.8 % at 10 | — |
| Turbulent step, Re 5,100 (Jovic & Driver) | 7.1 to 7.2 step heights; OpenFOAM with the same model 7.38; measured 6.0 | 10 % of OpenFOAM |
| Turbulent step, Re 36,000 (Driver & Seegmiller) | 6.2 at 32 cells per step height (5.6 at 16); OpenFOAM 6.48; measured 6.26 | 10 % of OpenFOAM |

The low-Reynolds step's 20 % gap to the experiment is the turbulence model's own: OpenFOAM gives the same answer with the same model.

## Speed (AT-FL0-3)

Turbulent pipe, Re 100,000, 547,840 cube cells (16 per radius, 80 diameters long), residuals down by 1e-4:

| Where | Threads | Grid | First iteration | Per iteration | To convergence |
|---|---|---|---|---|---|
| node, TypeScript loops | 1 | | | 3.0 s | |
| node, Rust loops | 1 | | 7 s | 1.3 s | |
| node, Rust loops | 4 | | | 0.33 s | |
| Chrome, Rust loops | 4 | 3.3 s | 4.3 s | 0.23 to 0.3 s | 1,213 iterations, 6.1 min |

The target (NFR-FL-002) is a first pass within 2 minutes and convergence within 6. The run is at the limit on a grid 10 % above the target's size. The iteration count, not the time per iteration, is what is left: a long duct of cube cells needs about one iteration per two cells of length for the flow to develop from the inlet.

## Known gaps

- **Turbulent pipe at 12 cells per radius is 8 % high on friction**: the first cells sit at y+ 9, in the buffer layer, where the wall treatment is weakest. Grids for turbulent studies should keep the first cells either below y+ 3 or above y+ 25; FL1's grid levels and its y+ plot must say so.
- **Turbulent walls in cut cells** still use the cell's own distance to the wall; the probe point that fixed the laminar pipe did not converge with the turbulent wall treatment.
- **Long ducts take many iterations** (above). Candidates: start from a developed profile, a coarse-grid first pass, a coupled pressure-velocity step.
- **GPU and lattice Boltzmann** not measured (above).
- Boundary faces, walls inside cells and the gradient's size-step corrections are still loops on one thread; they are a small share of an iteration.

## Lessons for FL1

- Check convergence on cube cells. Every benchmark used cells stretched along the flow until the browser timing; the sliver instability showed only on cubes, which is what studies of real parts will have.
- Scaled residuals start from a potential flow that already conserves mass, so the mass residual's scale is small and its value alone says little; the momentum residuals are the ones to watch.
- Time in the packaged app as well as in node: helper threads start differently there.

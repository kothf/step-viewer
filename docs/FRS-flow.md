# MöbiusCAD Flow Analysis: Functional Requirements Specification

| | |
| --- | --- |
| Document | FRS-MCAD-FLOW, Functional Requirements Specification for flow (CFD) and aerodynamic analysis in MöbiusCAD |
| Version | 0.1 (draft) |
| Date | 2026-12-03 |
| Owner | Andrey Dumchin |
| Product baseline | MöbiusCAD 1.796.0 (parametric parts, assemblies, drawings, PCB view, structural analysis SA0–SA4, thermal analysis TH0–TH5, analysis on all cores with Rust/WASM kernels) |
| Status | Draft. Open decisions are listed in section 14. Nothing here is built yet. |

---

## Contents

1. [Introduction](#1-introduction)
2. [Reference approach: CAD-native flow analysis](#2-reference-approach-cad-native-flow-analysis)
3. [Baseline: what MöbiusCAD already has](#3-baseline-what-möbiuscad-already-has)
4. [Product overview and user journeys](#4-product-overview-and-user-journeys)
5. [Phases and release plan](#5-phases-and-release-plan)
6. [UX principles and screen layout](#6-ux-principles-and-screen-layout)
7. [Functional requirements: flow studies and the fluid region](#7-functional-requirements-flow-studies-and-the-fluid-region)
8. [Functional requirements: fluids and flow conditions](#8-functional-requirements-fluids-and-flow-conditions)
9. [Functional requirements: wind tunnel (external flow)](#9-functional-requirements-wind-tunnel-external-flow)
10. [Functional requirements: heat in the flow and coupling](#10-functional-requirements-heat-in-the-flow-and-coupling)
11. [Functional requirements: solving](#11-functional-requirements-solving)
12. [Functional requirements: results, reports and export](#12-functional-requirements-results-reports-and-export)
13. [Non-functional requirements](#13-non-functional-requirements)
14. [Open decisions](#14-open-decisions)
15. [Data model](#15-data-model)
16. [Verification and acceptance](#16-verification-and-acceptance)
17. [Risks](#17-risks)
18. [Appendices](#18-appendices)

---

## 1. Introduction

### 1.1 Purpose

This document specifies what MöbiusCAD must do to compute air and liquid flow through and around parts and assemblies, in the browser, on the CAD geometry and without a meshing step the user has to do: pressure drop through a manifold, air speed through an enclosure, drag and lift of a body in a wind tunnel, and the heat the flow carries away. It is the reference for design, implementation, testing and acceptance of every flow phase, in the same form as `docs/FRS-structural.md` and `docs/FRS-thermal.md`. Both of those listed fluid flow as out of scope; this document is where it lives.

### 1.2 Scope

In scope, in this order (section 5):

1. **Internal flow, steady, incompressible**: liquid or air through the inside of a part or assembly (pipes, valves, manifolds, ducts, coolers), with openings set as inlets and outlets; laminar and turbulent.
2. **External flow (virtual wind tunnel), steady, incompressible**: air or water around a body; forces and moments, drag and lift coefficients, pressure on the surface, the wake.
3. **Heat in the flow**: fluid temperature, conjugate heat transfer between fluid and solids, natural convection driven by buoyancy, fans and vents in enclosures, and coupling with the existing thermal studies (film coefficients and air temperature from a flow study).
4. **Transient flow**: vortex shedding, time-varying inlets, time-averaged forces.
5. **Extras**: rotating regions (fans, impellers, propellers), porous media (filters, heat exchanger cores), flow pressure as a structural load, particle paths.

Out of scope: compressible flow (Mach above 0.3), supersonic flow, free surfaces (sloshing, waves, filling), multiphase flow, combustion and chemistry, non-Newtonian fluids beyond a power law, laminar-turbulent transition models, moving meshes and moving bodies other than rotating regions, any cloud or server solving.

### 1.3 Product principle

Same as the structural and thermal analysis: the engineer picks faces, says where the fluid comes in and goes out (or how fast the wind blows), presses Solve and sees the answer; the grid, the turbulence choice and the stopping point are the solver's job. The first thing on screen after a solve is the number the engineer asked for: pressure drop, flow rate, drag, lift, the hottest component.

The analysis is an original implementation. Public text, Help and the UI describe it as "CAD-native flow analysis"; no other product's name, help text, icons or file formats are reproduced.

Results are engineering estimates. Every result shows how converged it is and which model produced it (laminar, turbulent with wall functions), and reports state the assumptions (FR-FRES-060). Comparing two designs is more reliable than one absolute number, and the UI encourages it (FR-FRES-030).

### 1.4 Definitions and abbreviations

| Term | Meaning |
| --- | --- |
| Fluid region | The space the fluid fills: the inside of the model closed by its openings (internal flow) or a box around it minus the model (external flow). |
| Opening | A face, or a planar loop the app closes with a virtual lid, where fluid enters or leaves: inlet (velocity, flow rate or pressure), outlet (pressure), fan, vent. |
| Lid | A flat face the app puts over an open pipe end so the fluid region is closed, without changing the model. |
| Wall | Any solid face touching the fluid; no slip by default. |
| Wind tunnel | The box around a body in external flow, sized by the app, with the wind entering at one side. |
| Cell | A cube of the Cartesian octree grid; a cut cell is a cell the solid surface passes through. |
| Re | Reynolds number ρ·U·L/μ; decides laminar or turbulent flow. |
| y⁺ | Distance of the first cell centre from a wall in viscous units; decides how the wall is treated. |
| Goal | A quantity the user cares about (pressure drop, drag, outlet temperature) that the solver watches to decide when it has converged. |
| Cp, Cd, Cl | Pressure coefficient (p − p∞)/(½ρU²); drag and lift coefficients F/(½ρU²·A). |
| CHT | Conjugate heat transfer: heat conducted in solids and carried by the fluid, solved together. |
| MRF | Multiple reference frame: a rotating region solved in its own turning frame (steady fan or impeller). |

### 1.5 Requirement notation

As in `FRS-structural.md` 1.5: `FR-<area>-<nnn>` / `NFR-<area>-<nnn>`, priority **M** (must) / **S** (should) / **C** (could), phase FL0 to FL5 (prefix FL so it does not collide with P0–P7, SA0–SA6 or TH0–TH5). Areas: FSTU (studies, fluid region), FMAT (fluids), FBC (openings, walls, flow conditions), FTUN (wind tunnel), FHT (heat in the flow), FCPL (coupling with thermal and structural), FSOL (solving), FRES (results), FREP (reports and export), FUI (user interface), FARC (architecture).

Internal units stay millimetres and radians. The flow solver works in **SI (m, s, kg, Pa, K)** internally, since its quantities span many decades and the turbulence correlations are written in SI; values are converted at the study's edge. Display: velocity m/s (km/h, mph by the units setting), pressure Pa / kPa / bar / psi, flow rate L/min, m³/h, CFM, force N, temperature °C / °F / K.

### 1.6 Related documents

- `docs/FRS-structural.md`, `docs/FRS-thermal.md` (structure, numbering, study UI, materials, threads), `docs/structural-validation.md`, `docs/thermal-validation.md` (how offline validation is run and kept).
- `docs/FRS-modelling.md`, `CLAUDE.md` (code map).
- Public verification sources (section 16.3): the 2D/3D cylinder benchmark of Schäfer and Turek (1996), the backward-facing step of Armaly et al. (1983) and Driver and Seegmiller (1985), the Ahmed body (Ahmed 1984; Lienhart and Becker 2003), the differentially heated cavity of de Vahl Davis (1983), sphere drag (Clift, Grace and Weber), Hagen-Poiseuille and Moody pipe friction.

---

## 2. Reference approach: CAD-native flow analysis

### 2.1 What engineers value

| Trait | Why it matters | Where required |
| --- | --- | --- |
| No meshing step | A general CFD workflow spends most of its time on geometry clean-up and meshing; CAD-embedded tools skip it with an automatic Cartesian grid. | FR-FSOL-001 |
| Openings closed for them | Internal flow needs a closed fluid region; capping pipe ends by hand in the model is tedious and pollutes the design. | FR-FSTU-010 |
| Answers as numbers | "Pressure drop 1.8 kPa at 2 L/min", "Cd 0.31" beat a colour plot. | FR-FRES-002 |
| Convergence they can trust | Stopping when the goal they care about stops changing, shown on a chart, not a residual they cannot read. | FR-FSOL-010 |
| Sensible defaults | Turbulence model, wall treatment, tunnel size, grid size chosen from Re and the model. | FR-FSOL-004, FR-FTUN-002 |
| Heat with the flow | Most enclosure questions are thermal; the flow is how the heat leaves. | Section 10 |
| Set-up survives design changes | Openings, walls and goals stay on their faces after an edit (persistent face names). | FR-FSTU-020 |

### 2.2 Method

Unlike conduction and elasticity, flow at engineering Reynolds numbers is dominated by convection and turbulence. The high-order polynomial cells of the structural and thermal solvers need heavy stabilisation there and have no mature turbulence models, so the flow solver uses the method CAD-embedded CFD tools use and that has decades of validation: a **finite-volume solver on an automatic Cartesian octree grid with cut cells** at the solid surface (immersed boundary), solving the incompressible Reynolds-averaged Navier-Stokes equations.

- **Grid.** The octree of `src/sim/grid.ts` (`makeGrid`, cut cells from the exact surface via `MeshBody`, per-domain maps) is reused, but cells hold one value per variable (low order), are refined 2:1 balanced towards walls, small features, openings, the wake and by the solution (adaptive passes, FR-FSOL-006), and cut cells keep their wetted area, normal and volume fraction.
- **Equations.** Pressure-velocity coupling by SIMPLE (steady) and PISO/PIMPLE (transient) on a collocated grid with Rhie-Chow interpolation; second-order bounded upwind convection (limited linear), central diffusion; Boussinesq buoyancy; energy equation in fluid and solid cells (CHT).
- **Turbulence.** Laminar below the critical Re of the case; above it k-ω SST with automatic wall treatment (wall functions blended to low-Re where y⁺ is small), which tolerates the coarse wall cells of a Cartesian grid.
- **Rust kernels.** The hot loops are written in Rust from the start, compiled to WebAssembly that runs in the browser itself (nothing to install, no server), with 128-bit SIMD and on every core through Web Workers sharing memory where the page is cross-origin isolated, as the structural and thermal element loops are (`native/sim-kernel`, `npm run build:simwasm`, 1.795.0): face flux assembly (convection, diffusion, Rhie-Chow), cell gradient reconstruction, momentum and scalar smoothers, the pressure multigrid's smoothing and restriction, the turbulence source terms and the streamline tracer. The grid, set-up, passes and UI stay in TypeScript. Each kernel has a TypeScript reference loop that gives the same numbers bit for bit (same operations in the same order, no fused multiply-add), checked by a unit test with the Rust kernel turned off (NFR-FL-035); the TypeScript loop is also what runs where a browser cannot load the WebAssembly module.
- **Linear solvers.** Momentum and scalars by Gauss-Seidel/ILU sweeps; pressure by algebraic or geometric multigrid on the octree, preconditioning conjugate gradients. Double precision on the CPU threads (Rust/WASM kernels, `threads.ts` `parallelFor`); a WebGPU path in single precision with double-precision residuals (mixed-precision refinement) is an option measured in the spike (D-F2).
- **Adaptive passes.** As the structural and thermal passes: solve on a coarse grid, refine where velocity gradients, the goals' sensitivity or y⁺ say so, solve again from the interpolated answer, stop when the goals change less than the tolerance.

The choice between this and a lattice Boltzmann solver on the GPU (fast, single precision, transient by nature) is decision D-F1; the spike (FL0) measures both on the benchmark set before FL1 starts.

---

## 3. Baseline: what MöbiusCAD already has

Reusing these is a requirement (NFR-FL-030).

| Area | Existing module | Reuse in flow |
| --- | --- | --- |
| Octree, cut cells, inside tests | `src/sim/grid.ts` (`makeGrid`, `cubeRange`, `domsNear`, aggregation), `body.ts` (`MeshBody`, `inside`, `hitsIn`, `triBox`), `quad.ts` (cut-face points) | Fluid cells, wetted areas and volume fractions; the solid side of CHT. |
| Exact geometry to triangles with face names | `kernel/simgeo.ts` `simGeometry`, `asmSimGeometry`; worker requests `simGeo`/`asmSimGeo` | Walls, openings and solids for the grid; face names for set-up and per-face results. |
| Threads, kernels | `threads.ts` (`parallelFor`, `kernel`, shared memory), `simwasm.ts` + `native/sim-kernel` (Rust, SIMD), `cholwasm.ts` | Flux assembly, gradients, smoothers, multigrid and streamlines as new Rust kernels in the same crate, run on all threads; same isolation rules (COOP/COEP from the service worker). |
| Progress, cancel, memory | `progress.ts`, `#st-sim` status line, `grid.ts` `memoryBytes`, E-SIM-MEMORY | Grid/solve progress, residual line, cancel, memory refusal. |
| Study UI | `src/sim/ui.ts` `SimController`: Structural / Thermal switch, `#sim-tools` bar with flyouts (`MORE`), Study tab tree with foldable sections, `#sim-pm` panels with ✓/✕, legend, probes, paths, section caps, compare, report, summary card (`#sim-summary`), results saved with the model (`.mcadres`) | A third analysis, **Flow**, with the same tree, panels, legend, summary, probes, compare, report and saving. |
| Thermal studies | `thermal.ts`, `run.ts` `thermalSetup`, convection by correlations (`naturalH`, `forcedH` in `thermal.ts`: flat plate from speed and length), `StudySupport.forced` (`ForcedAir` speed/direction/fan), enclosure factors, board studies | Coupling: a flow study hands per-face film coefficients and local air temperature to a thermal study instead of the correlations (FR-FCPL-001); thermal's fan and enclosure items become flow openings. |
| Materials | `tools/materials.ts` (170 solids with k, cp, density, α, `ref` sources), picker `#mat-dlg` | A Fluids category (density, viscosity, k, cp, expansion), with checked public sources. |
| Assemblies | `src/asm/`, `connect.ts` `findConnections`, `Study.comps` (left out) | Components left out of the fluid region, solids in CHT, fans as components. |
| Section planes | `viewer/Section.ts` `SectionManager` (stencil caps, `capHooks`) | Cut plots of velocity, pressure and temperature on section planes. |
| Animation, GIF | `motion/gif.ts`, sim `recordGif`, transient time slider (`.sim-time`) | Animated streamlines, transient flow playback. |
| Structural loads | `static.ts` pressure loads, `StudyLoad.from` pattern of thermal stress | Flow pressure as a structural load (FR-FCPL-010). |
| Offline validation | `bench/simval.bench.ts` + `simval.py` (CalculiX), `bench/thval.bench.ts` + `thval.py` | `bench/flowval.bench.ts` + `flowval.py` (OpenFOAM), run offline, never shipped. |

Gaps to fill: no fluid region or openings, no finite-volume or turbulence code, no vector-field display (streamlines, arrows on planes), no goals and convergence chart, no fluid materials.

---

## 4. Product overview and user journeys

### 4.1 User classes

| User | Needs | Typical study |
| --- | --- | --- |
| Mechanical designer | Pressure drop of a manifold or valve, flow split between outlets, cooling channel flow | Internal, liquid, turbulent |
| Electronics / enclosure designer (amp builder) | Is there enough air over the valves and the board, where to put the vents and the fan | Internal air with heat, natural or fan-forced (with the thermal study) |
| Maker, RC and drone builder | Drag of a fairing, lift of a wing section, which nose shape is better | External, wind tunnel |
| Student | See boundary layers, separation, vortices | External and internal, simple shapes |

### 4.2 Journeys the UI is designed around

Each journey has a click budget; the acceptance tests in section 16 check them.

- **J1 Pressure drop through a part (about 6 clicks).** Simulation tab ▸ Flow ▸ New flow study ▸ Internal. Click the inlet pipe end (a lid appears and the panel opens on Inlet flow rate) and type 2 L/min; click the outlet pipe end ("Outlet: open to atmosphere" is the default); the tree says "Fluid region closed" and the region shows for a moment (water by default for a closed part, air when the user picks it); Solve. The summary card says "Pressure drop 1.8 kPa at 2.0 L/min, max speed 4.1 m/s, turbulent (Re 9,400), converged".
- **J2 Wind tunnel (3 clicks + speed).** New flow study ▸ Wind tunnel. The tunnel box is sized and drawn around the model, wind along −X of the current view's "into the screen" direction or a picked axis; type 30 m/s; Solve. The card says "Drag 12.4 N (Cd 0.31), lift −2.1 N, frontal area 0.041 m², converged".
- **J3 Find the leak (1 click).** When the internal region is not closed (an opening left uncapped, a gap between parts), the study says where: "The fluid leaks out near the arrow" with a path drawn from inside to outside and a button to close that opening with a lid.
- **J4 Cool an enclosure (thermal study + 3 clicks).** In an enclosure assembly with a board study: Flow ▸ New flow study ▸ From thermal study "Board 1" copies the heat sources, solids and fan/vent items; add a fan face (fan curve from the library) and a vent; Solve. The thermal study then shows "Air from flow study" on its convection items and its temperatures follow the solved air.
- **J5 Compare two designs (2 clicks).** Duplicate study, change the model (a bigger vent, a rounder nose), Solve; the compare table shows the goals side by side with their change.
- **J6 Pressure onto the structure (2 clicks).** In a structural study: Loads ▸ Pressure from flow ▸ "Flow 1".

---

## 5. Phases and release plan

Each phase ships as one or more releases through the normal flow. A phase is complete when all its **M** requirements pass their acceptance tests (section 16), including the comparison with OpenFOAM run offline (NFR-FL-021).

| Phase | Name | Content | Exit criteria |
| --- | --- | --- | --- |
| **FL0** | Solver spike | Octree finite-volume SIMPLE solver in TypeScript + Rust kernels; cut-cell walls; laminar benchmarks (channel, lid-driven cavity, cylinder Re 20 and 40, backward-facing step Re 389); k-ω SST on the step and a pipe; speed and memory on the reference desktop; WebGPU and lattice Boltzmann measured for D-F1/D-F2; spike report `docs/flow-spike.md` | AT-FL0-1..5 |
| **FL1** | Internal flow | Flow mode on the Simulation bar; internal flow studies of parts and assemblies; lids and leak finder; fluids library; inlet velocity / flow rate / pressure, pressure outlet, walls (no slip, slip, moving, roughness); laminar/turbulent automatic; goals and convergence chart; adaptive passes; pressure, velocity, streamlines, cut plots, surface plots, flow rates and pressures per opening, pressure drop; summary card; probes; report; saving with the model | AT-FL1-1..9 |
| **FL2** | Wind tunnel | External flow: automatic tunnel, wind speed and direction, ground (none / fixed / moving), symmetry plane, reference area and length (frontal area computed); forces, moments, Cd/Cl/Cs/Cm, pressure coefficient, wall shear and y⁺ plots, wake; force per component; angle-of-attack sweep | AT-FL2-1..7 |
| **FL3** | Heat in the flow and coupling | Energy equation; heated solids (CHT) with the thermal materials; heat loads from thermal items; buoyancy; fans (fan curves), vents and grilles (loss coefficients), porous plates; film coefficient and air temperature handed to thermal studies; enclosure journey J4 | AT-FL3-1..7 |
| **FL4** | Transient flow | Time stepping (PIMPLE), time-varying inlets, vortex shedding, Strouhal number, time-averaged and fluctuating forces, time slider, animation and GIF | AT-FL4-1..4 |
| **FL5** | Extras | Rotating regions (MRF) for fans, impellers and propellers; porous media; flow pressure and wall shear as a structural load; particle paths; parameter sweeps (speed, angle, flow rate) with curves | per item |

Indicative effort with AI assistance: FL0 1–2 weeks, FL1 2–3 weeks, FL2 1–2 weeks, FL3 2 weeks, FL4 1 week, FL5 per item. Planning numbers, not commitments.

---

## 6. UX principles and screen layout

### 6.1 Principles

- **UX-1 Ask what the engineer knows, infer the rest.** The user gives openings with flow rates or pressures, or a wind speed; the app chooses the fluid region, the tunnel size, the grid, the turbulence treatment and the stopping point, and shows what it chose in one line each (FR-FSOL-004).
- **UX-2 Number first, plot second.** After a solve the summary card shows the goals: pressure drop, flow rates, drag, lift, hottest component, with the convergence state. The plots support it.
- **UX-3 Show the invisible.** The fluid region, the lids, the tunnel box, the inlet arrows and the wind direction are drawn in the view while setting up (semi-transparent, never covering the faces being picked), so the user sees what will be solved before solving.
- **UX-4 Same habits as structural and thermal studies.** Same bar layout and flyouts, same tree with foldable sections, panels with ✓/✕, colour-coded selection boxes, legend, probes, section caps, compare, report, saving with the model. A user who knows one study knows the others.
- **UX-5 One place per command.** Flow commands live on the Simulation bar under the Flow switch; the Study tab holds the set-up tree, goals and result tables; the viewport holds the legend, the summary card and the convergence chart. No tool appears in two places (standing rule of 2026-11-11).
- **UX-6 No idle banners over the model.** Hints ("Close the inlet with a lid") go to the status bar's hint area (`#st-hint`); problems go in the tree next to the item, with the fix as a button there.
- **UX-7 Honest convergence and accuracy.** The convergence chart is always one click away; the card says "converged" only when every goal met its tolerance, else "stopped at pass 3, drag still changing 4 %"; y⁺ outside the wall treatment's range is flagged on the faces concerned.
- **UX-8 Progress without freezing.** Grid building and solving run in workers; the status line (`#st-sim`) shows the stage, the pass, the goals' change and a Stop button; the last finished pass stays viewable while the next runs.
- **UX-9 Accessible.** Palettes perceptually even and readable in grey; every colour has a number on hover or probe; streamlines also carry a value on hover; every command reachable by keyboard; EN and RU; axe-core clean in light and dark themes.

### 6.2 Screen layout

```
 ┌ header ──────────────────────────────────────────────────────────────────────────┐
 ├ command bar ─ [Simulation] ───────────────────────────────────────────────────────┤
 │ (Structural|Thermal|Flow) │ New flow study ▾ │ Fluid │ Inlet ▾ Outlet Wall ▾ │     │
 │ Wind tunnel │ Goals │ Solve │ Results ▾ Streamlines Cut plot Probe │ Report     │
 ├───────────────┬──────────────────────────────────────────────────┬───────────────┤
 │ Study tab     │ ┌ summary card ──────────────────┐       navcube │               │
 │ ▸ Fluid: air  │ │ Drag 12.4 N · Cd 0.31          │                │               │
 │ ▸ Tunnel      │ │ Lift −2.1 N · converged        │   legend ▮     │               │
 │ ▸ Openings    │ └────────────────────────────────┘   38 m/s      │               │
 │ ▸ Walls       │      model in the tunnel, streamlines    ▮  0     │               │
 │ ▸ Goals       │ ┌ convergence (folds) ┐                           │               │
 │ ▸ Results     │ │ drag ~~~~___        │                           │               │
 ├───────────────┴──────────────────────────────────────────────────┴───────────────┤
 │ status: hint · Flow: pass 2 of 4, drag changing 1.2 % ▮▮▮▮▯ 64 % 0:41 [Stop]       │
 └───────────────────────────────────────────────────────────────────────────────────┘
```

- The **Simulation bar's analysis switch** becomes Structural | Thermal | Flow (`.sim-mode`, `data-s=mode-flow`). Flow keeps its last study like the other two (`modeFor`).
- The **Study tab** shows the flow study's sections in set-up order: Fluid, Region (internal) or Tunnel (external), Openings, Walls, Heat (FL3), Goals, Accuracy, Results. Sections fold as today (`foldSections`); a section with a problem stays open.
- The **summary card** (`#sim-summary`) shows the goals and the convergence state; the **convergence chart** is a foldable card under it (one line folded: "Converged, pass 3, 1:24").
- The **legend** (`#sim-legend`) gains flow plots and a Streamlines/Arrows/Cut plot row.

### 6.3 Help and learning

- **FR-FUI-001** (FL1, M) Help ▸ Flow analysis has concrete steps for J1–J5, reachable from the Flow bar's empty state and from every error's "How to fix" link; first-use coach cards (`coach.ts`) on the first lid, the first Solve and the convergence chart, shown once each.
- **FR-FUI-002** (FL1, M) Every field shows its unit beside it and a typical range in its tooltip (inlet 0.1–20 m/s for liquids, 1–60 m/s for air); typed values take units (`values.ts` habit: "2 L/min", "30 km/h").
- **FR-FUI-004** (FL1, M) The Flow switch's tooltip says "Flow: air and liquids through and around the model (CFD)", and Ctrl+K command search finds the flow commands by CFD, airflow, pressure drop, wind tunnel, drag, lift, fan, cooling (walkthrough W-1).
- **FR-FUI-003** (FL1, M) Set-up commands follow the order of the tree; a command whose prerequisite is missing is disabled with the reason in its tooltip (`data-why`), never hidden.

### 6.4 States every flow container must have

From the UI/UX behaves (loading, empty, ready, error, warning per container):

| Container | Loading | Empty | Ready | Error | Warning |
| --- | --- | --- | --- | --- | --- |
| Study tab | "Finding the fluid region…" with progress in the status line | New study: Fluid and Goals filled with defaults, Openings section says "Click the faces where the fluid comes in and goes out" | Tree with every item and its value | Item row in error colour with its message and a fix button (E-FL-…) | Leak, y⁺ out of range, Mach above 0.3, blockage above 5 %: the row says it and why it matters |
| Convergence chart | Lines grow pass by pass | "Solve to see how the goals settle" | Goals per iteration, pass marks, tolerance band | Diverged: the chart stays, the card says where it went wrong (FR-FSOL-012) | Stopped before converging: goal changes shown in the card |
| Result tables (openings, forces, components) | Placeholder rows while solving | "No results: Solve" | Sorted values with units | Not available for this pass | Stale results greyed with "Model changed since this result" (as structural) |
| Panels (opening, wall, tunnel, fan) | – | Required box focused first (selection box flow, FR-UI-109 habit) | Values with units, live preview in the view | Field-level message under the field (`aria-invalid`, `aria-describedby`); ✓ disabled with a reason in its tooltip | Value outside a typical range (inlet 200 m/s): message under the field, ✓ still allowed |

---

## 7. Functional requirements: flow studies and the fluid region

### 7.1 Studies

- **FR-FSTU-001** (FL1, M) New flow study ▾ offers **Internal flow** and **Wind tunnel**; from FL3 also **From thermal study…**. Each menu item has a second line in plain words: "Through the part: pipes, valves, ducts, enclosures" and "Around the part: drag and lift" (walkthrough W-2). A flow study lives in `PartDoc.studies` / `AsmDoc.studies` with `kind: "flow"` and `flow.type` internal | external, beside structural and thermal studies, and is saved, undone, duplicated, renamed and compared like them.
- **FR-FSTU-002** (FL1, M) A new study fills defaults so that one opening pair (internal) or one speed (external) is all that is missing: fluid water for internal flow in a part with a closed inner cavity and pipe-like openings, else air; 20 °C; 101.325 kPa; gravity off (on with heat, FL3); goals added automatically for every opening and force (FR-FSOL-010).
- **FR-FSTU-003** (FL1, M) The study works on parts (single and multibody) and assemblies; components can be left out of the fluid region (`Study.comps[id].off`, as structural and thermal) or marked as **fluid-transparent** (a cover the air can pass, FL3 porous).
- **FR-FSTU-020** (FL1, M) Openings, walls, goals and heat items refer to faces by persistent face names (`FaceRef`, re-found by `refindFace` like features) and survive design changes; a face that is gone marks its item with E-SIM-REF and a Pick again button.

### 7.2 Internal fluid region

- **FR-FSTU-010** (FL1, M) **Lids.** Clicking an opening's rim edge, the inner cylindrical face at a pipe end, or a planar end face that is open to the outside closes that opening with a virtual lid: the planar loop (the inner wire of the end) becomes a flat face named `lid:<n>` that belongs to the study, not to the model. The lid is drawn in the view (translucent, opening colour) and listed under Openings. A lid can carry an inlet, an outlet, a fan or a wall.
- **FR-FSTU-011** (FL1, M) **Region finding.** With the lids in place, the fluid region is every cell inside the model's enclosed cavities that connects to at least one opening (flood fill on the octree from the lids). Cavities not connected to any opening are left out and listed ("2 closed pockets are not part of the flow"). The region is drawn as a translucent volume on demand (Show region).
- **FR-FSTU-014** (FL1, M) **Openings by clicking (J1).** In a flow study with no command running, clicking a pipe end (rim edge, inner face at the end, or an open planar end) makes a lid and opens the opening panel at once: the first opening defaults to Inlet flow rate with its value field focused, the second to "Outlet: open to atmosphere (0 Pa)", later ones to Outlet; the type select in the panel changes it (velocity, flow rate, pressure; fan and vent from FL3). The hover cursor shows the lid outline before the click (walkthrough W-3, W-4).
- **FR-FSTU-015** (FL1, M) **Region feedback.** As soon as the openings close a region, the tree's Region row says "Fluid region closed: 12.4 cm³, 2 openings" and the region is shown translucent for 2 s, then fades (Show region keeps it); while it is not closed the row says what is missing (walkthrough W-5).
- **FR-FSTU-012** (FL1, M) **Leak finder (J3).** The region check runs on every set-up change on a coarse grid (not only at Solve), so a leak shows in the Region row as soon as it exists. When the flood fill from the inlets reaches the domain box, the study refuses to solve with E-FL-LEAK and draws the shortest cell path from an inlet to the outside as a line with an arrow at the gap, zooms to it, and offers Close with a lid (when the gap is a planar loop) or, for a gap between parts that no lid can close, Zoom to gap with the gap's width (walkthrough W-6). Gaps narrower than the smallest cell are treated as closed and listed as a warning (FR-FSOL-005).
- **FR-FSTU-013** (FL1, S) An assembly's fluid region spans components: a pipe screwed into a manifold is one region; a gasket left out opens a leak the finder shows.

### 7.3 External fluid region

- **FR-FSTU-030** (FL2, M) The external region is the wind tunnel box (section 9) minus every shown, not-left-out body; internal cavities closed to the outside are not part of it.

---

## 8. Functional requirements: fluids and flow conditions

### 8.1 Fluids

- **FR-FMAT-001** (FL1, M) The material picker gains a **Fluids** category: air (dry, ideal gas density at the study's pressure and temperature, Sutherland viscosity), water, sea water, 50 % ethylene glycol in water, engine oil SAE 30, hydraulic oil ISO VG 32 and VG 46, nitrogen, helium. Each row has density, dynamic viscosity, conductivity, specific heat, expansion coefficient, each as a value at 20 °C plus a temperature table where the source gives one, and a `ref` to the public page its values were checked against (NIST WebBook for gases and water; the library's existing rule: a row without a checked source shows "Not checked against a public reference yet").
- **FR-FMAT-002** (FL1, M) Custom fluids in My materials (same dialog, form fields for the fluid properties, export/import with the existing JSON).
- **FR-FMAT-003** (FL1, M) The study's fluid is set once (Study tab ▸ Fluid, bar ▸ Fluid); FL1–FL4 solve one fluid per study.
- **FR-FMAT-004** (FL3, M) Properties follow temperature (tables, linear between rows, ends held) when the energy equation is on.

### 8.2 Openings

- **FR-FBC-001** (FL1, M) **Inlet velocity**: speed normal to the opening (m/s) or a vector; uniform or fully developed (parabolic for laminar pipes, 1/7 power law for turbulent); turbulence intensity 5 % and length scale 7 % of the hydraulic diameter by default, editable under More.
- **FR-FBC-002** (FL1, M) **Inlet flow rate**: volume flow (L/min, m³/h, CFM) or mass flow (kg/s); the velocity profile as FR-FBC-001.
- **FR-FBC-003** (FL1, M) **Pressure opening**: static pressure (default 0 Pa gauge) as an outlet, or total pressure as an inlet; backflow allowed and reported.
- **FR-FBC-004** (FL1, M) Every study needs a way in and a way out with at least one pressure opening or one flow rate fixed on each side; otherwise E-FL-OPENINGS names what is missing before solving. Flow rates on every opening must balance (E-FL-BALANCE).
- **FR-FBC-005** (FL3, M) **Fan**: on a lid or a face; flow direction; a fan curve (pressure vs flow rate) typed as rows or from a small fan library (40, 60, 80, 92, 120 mm axial fans with curves from public datasheets, with their source); the operating point is part of the results. Replaces the thermal study's fan item (`ForcedAir.fan`) when a flow study drives the thermal one.
- **FR-FBC-006** (FL3, M) **Vent / grille / perforated plate**: an opening or an internal face with a free-area ratio or a loss coefficient K (Δp = K·½ρU²), from a short table of perforation patterns.
- **FR-FBC-007** (FL5, S) **Porous region**: a component or body as a porous medium with Darcy-Forchheimer coefficients (filters, heat exchanger cores), fitted from two typed (flow, pressure drop) points.
- **FR-FBC-008** (FL5, S) **Rotating body** (MRF): a body of the part (fan wheel, impeller, stirrer) turning at a typed speed about an axis along X, Y or Z through its box middle; the fluid in a cylinder around it is solved in the turning frame (frozen rotor, steady), its walls move with it; results give its torque about the axis and the power it gives the fluid. Checked against the exact torque on a sphere turning in a closed spherical cavity (Stokes flow): −3.3 % at grid level 4. Built in 1.854.0.

### 8.3 Walls

- **FR-FBC-020** (FL1, M) Every face touching the fluid is a wall with no slip by default; no item is needed for it.
- **FR-FBC-021** (FL1, M) Wall options on picked faces: slip (frictionless), roughness (sand-grain height, from a table: drawn tube, commercial steel, cast iron, concrete, 3D-printed), moving wall (tangential velocity vector), rotating wall (axis and rpm, for a spinning shaft or disc).
- **FR-FBC-022** (FL3, M) Thermal wall options: fixed temperature, heat flux, heat power, or adiabatic (default), on faces of solids not solved in CHT.

### 8.4 Gravity and reference state

- **FR-FBC-030** (FL1, M) Reference pressure (default 101.325 kPa) and temperature (20 °C). Gravity off for isothermal internal flow; on (−Z of the model, editable) with heat.

---

## 9. Functional requirements: wind tunnel (external flow)

- **FR-FTUN-001** (FL2, M) **Wind direction**: one of ±X, ±Y, ±Z of the model, the current view direction ("Into the screen"), or angles (attack and side-slip) about the model axes; an arrow and the tunnel box are drawn in the view and follow edits live.
- **FR-FTUN-002** (FL2, M) **Tunnel size**: automatic from the model's box along the wind (3 lengths upstream, 8 downstream, 3 sides, top and bottom by default), the blockage ratio shown (frontal area / tunnel cross-section) with a warning above 3 %; editable as distances or by dragging the box faces (drag arrows, `placeArrow` habit).
- **FR-FTUN-003** (FL2, M) **Ground**: none (free air), fixed ground (wall at the model's lowest point or a typed height), moving ground at the wind speed (vehicles); **symmetry plane** on one model plane to halve the grid.
- **FR-FTUN-004** (FL2, M) **Speed**: m/s, km/h, mph; Re and Mach shown under the field; Mach above 0.3 warns (E-FL-MACH) and is solved incompressible with that warning in the report.
- **FR-FTUN-005** (FL2, M) **Reference values**: frontal area computed as the model's projected area along the wind (shown, overridable), reference length (along the wind, overridable), moment centre (the model's centre of mass, a picked point or the origin).
- **FR-FTUN-006** (FL2, S) **Sweep**: angle of attack or speed from–to–step solved as one run (each solve starts from the previous), with Cl, Cd, Cm curves (FR-FRES-012).

---

## 10. Functional requirements: heat in the flow and coupling

### 10.1 Heat in the flow (FL3)

- **FR-FHT-001** (FL3, M) Turning **Heat** on in a flow study adds the energy equation in the fluid and, for every solid body not left out, conduction in the solid with its thermal material (k, cp, density from `materials.ts`; per body and per component as thermal studies do; boards with their along/through conductivity, `StudyComp.board`).
- **FR-FHT-002** (FL3, M) Heat loads reuse the thermal study's items on solids: heat power, heat flux, volume heat, heat from package (`pkgheat`, with its split onto boards); fixed temperatures and radiation to ambient on outer faces of an enclosure.
- **FR-FHT-003** (FL3, M) Buoyancy by the Boussinesq approximation (air and liquids) with gravity; natural convection in a closed enclosure solves with no openings at all (the region is the enclosure's air).
- **FR-FHT-004** (FL3, S) Radiation between solid faces through transparent air reuses the thermal view factors (`viewfactor.ts`) on the solids' surfaces.
- **FR-FHT-005** (FL3, M) **From thermal study…** (J4) makes a flow study with heat from a thermal study of the same model: solids, materials, heat loads, fixed temperatures, the enclosure's air as the internal region (vents and the thermal fan item become openings).

### 10.2 Coupling

- **FR-FCPL-001** (FL3, M) **Film from flow.** A thermal study's convection item gains the source "From flow study <name>": each wall triangle gets the heat transfer coefficient and the near-wall air temperature from the flow result (heat flux / (T_wall − T_air,local)), replacing the correlations (`naturalH`, `forcedH`); stale when the flow study changes, like thermal stress. The thermal study's tree says "Air from flow study" on that item.
- **FR-FCPL-002** (FL3, S) Two-way loop: thermal → flow (heat loads) → thermal (films) repeated until the hottest temperature changes less than 0.5 K (at most 5 rounds), as one command "Solve together".
- **FR-FCPL-010** (FL5, M) **Pressure from flow** in a structural study: the flow's surface pressure (and optionally wall shear) on the solid faces as a load, sampled at the structural quadrature points; stale when the flow study changes.
- **FR-FCPL-011** (FL1, S) A flow study's opening flow rates and pressure drop can be read into equations (`$FLOW@Study`) for design tables and configurations.

---

## 11. Functional requirements: solving

- **FR-FSOL-001** (FL1, M) No meshing step: the octree grid is built from the study's geometry automatically; the user sees "Grid: 412,000 cells, smallest 0.4 mm" and can change one slider, **Grid level** 1–7 (default 4), plus local refinement on picked faces or bodies (as structural Refine). No mesh is exported or edited.
- **FR-FSOL-002** (FL1, M) Grid rules: base cell from the model size and level; refined towards walls by curvature and gap size (at least 3 cells across every channel narrower than the base cell, up to the level's limit), around openings, in the wake region behind external bodies (a cone along the wind) and 2:1 balanced.
- **FR-FSOL-003** (FL1, M) Steady incompressible RANS by SIMPLE with Rhie-Chow interpolation, limited second-order convection, under-relaxation chosen by the solver; FL4 adds PIMPLE time stepping with an adaptive time step from a Courant number.
- **FR-FSOL-004** (FL1, M) Flow regime automatic: Re from the openings' hydraulic diameter and mean speed (internal) or the reference length and wind speed (external); laminar below 2,000 (internal) / 1e5 (external, configurable), else k-ω SST with automatic wall treatment. Shown as "Turbulent (Re 9,400)" in the Accuracy section with Laminar / Turbulent override.
- **FR-FSOL-005** (FL1, M) Thin gaps and walls thinner than a cell: a solid thinner than a cell still blocks the flow (cut cells keep both sides, as the thin-body rules of 1.648.0 and 1.748.0); gaps under the smallest cell are closed and listed.
- **FR-FSOL-006** (FL1, M) **Adaptive passes**: pass 1 on the base grid; later passes refine cells by the velocity-gradient indicator and the goals' adjoint-free sensitivity estimate (gradient jumps weighted by distance to the goal's faces), start from the interpolated previous answer, stop when every goal changed less than its tolerance between passes (default 1 %) or after the pass limit (default 4).
- **FR-FSOL-010** (FL1, M) **Goals**: pressure drop between openings, flow rate and mean pressure/velocity/temperature at each opening, force and moment components on bodies, Cd/Cl/Cm, max/mean velocity or temperature in a body or the region, typed point probes. Goals are added automatically for openings and (external) forces; the user adds others from the Goals section. A pass's iterations stop when every goal's change over the last 50 iterations is below its tolerance and the residuals fell 3 decades.
- **FR-FSOL-011** (FL1, M) **Convergence chart**: goals (normalised) and residuals per iteration, pass marks, tolerance band, the current values; shown live while solving and kept with the result; CSV export.
- **FR-FSOL-012** (FL1, M) **Divergence**: when residuals grow by 4 decades or a value becomes NaN, the solver stops, keeps the last good pass and says where it went wrong (the cells with the largest residual are marked in the view, with the likely cause: an opening pointing the wrong way, an inlet speed with no outlet, a gap of one cell).
- **FR-FSOL-013** (FL1, M) Solving runs in the simulation worker on all cores (`parallelFor`, Rust kernels), is cancellable, shows stage / pass / goal change / time left in `#st-sim`, keeps the last finished pass viewable, refuses beyond the memory estimate (E-SIM-MEMORY with the cell count that fits), and its results go to the disk cache and into `.mcadres`.
- **FR-FSOL-014** (FL1, S) Re-solving after a change starts from the previous result when the grid is the same (only values changed) and from an interpolated one otherwise.
- **FR-FSOL-015** (FL2, M) Mach above 0.3, blockage above 3 %, y⁺ outside 1–5 / 30–300 on more than 20 % of the wetted area: warnings on the result with the faces marked.

---

## 12. Functional requirements: results, reports and export

### 12.1 Results

- **FR-FRES-001** (FL1, M) Plots: on surfaces (pressure, wall shear, y⁺, temperature, heat transfer coefficient), on cut planes (velocity magnitude, velocity component, pressure, total pressure, temperature, vorticity, turbulence intensity), with the legend's range, palette and probe; cut planes are the existing section planes (`SectionManager`, caps coloured as in thermal 1.698.0) plus a free cut plot with its own drag gizmo.
- **FR-FRES-002** (FL1, M) **Summary card**: the goals with units (pressure drop and flow rate for internal flow; drag, lift, Cd, Cl for external; hottest component with heat), convergence state, regime, cell count; each line leads to its plot or table (thermal summary habit).
- **FR-FRES-003** (FL1, M) **Streamlines**: seeded from an opening, a picked face, a line or a plane (count 20–500), coloured by speed, pressure or temperature, drawn as lines or tubes; animated dashes showing direction and speed (on/off); hover shows the value. Computed in a worker from the cell field (RK4 with cell-local interpolation).
- **FR-FRES-004** (FL1, M) **Vector arrows** on a cut plane or surface (count by density), reusing `sim/arrows.ts`.
- **FR-FRES-005** (FL1, M) **Openings table**: per opening flow rate, mean pressure, mean velocity, mean temperature (FL3), backflow share; mass balance in %. **Pressure drop** between any two openings picked in the table.
- **FR-FRES-006** (FL2, M) **Forces table**: force and moment components on each body / component and the total, in model axes and in wind axes (drag, side force, lift), pressure and friction parts, coefficients with the reference values used.
- **FR-FRES-007** (FL1, M) Probes, paths (values along a line, chart, CSV), iso-surfaces (velocity, pressure, temperature, Q-criterion for vortices), hide-by-value as iso-clipping — all as structural and thermal results.
- **FR-FRES-008** (FL3, M) Heat results: per-component temperature, heat to the air per component, heat leaving each opening (mass flow × cp × ΔT), energy balance; the thermal study's tables where they apply.
- **FR-FRES-012** (FL2, S) Sweep curves (Cl, Cd, Cm vs angle or speed; pressure drop vs flow rate = the system curve, with the fan curve when one is set).
- **FR-FRES-030** (FL1, M) **Compare** (J5): goals of a study with its previous result or another study, with change %; ΔPlots for two studies on the same grid level; reuse `sim/compare.ts`.
- **FR-FRES-060** (FL1, M) **Assumptions statement** on results and in reports: incompressible, steady or transient, laminar or turbulence model and wall treatment, grid level and cells, convergence, fluid properties and their source, gravity and buoyancy, what was left out.

### 12.2 Reports and export

- **FR-FREP-001** (FL1, M) Report (PDF / HTML, as structural and thermal): model, fluid, set-up items with values, grid, convergence chart, goals table, pictures of the current plots with highest/lowest marks, openings and forces tables, assumptions.
- **FR-FREP-002** (FL1, M) CSV: goals, convergence history, openings, forces, probes, paths, sweep curves.
- **FR-FREP-003** (FL1, S) Field export as `.vtu` (cell centres or the octree as hexahedra with point data) for ParaView, as the thermal package exports temperatures.
- **FR-FREP-004** (FL4, M) Animation: streamlines' moving dashes and transient playback as GIF/WebM (`motion/gif.ts`, sim `recordGif`).

---

## 13. Non-functional requirements

### 13.1 Performance (reference desktop i7-4770, 4 cores, Chrome)

- **NFR-FL-001** (FL1, M) Laminar internal flow through a manifold of about 30 faces at grid level 3 (about 150,000 cells): converged within 60 s.
- **NFR-FL-002** (FL1, M) Turbulent internal flow at level 4 (about 500,000 cells): first pass within 2 min, converged within 6 min.
- **NFR-FL-003** (FL2, M) Wind tunnel of a car-like body (Ahmed body) at level 4 with a symmetry plane (about 1,000,000 cells): converged within 15 min.
- **NFR-FL-004** (FL3, M) Enclosure with a board, 20 heated parts, a fan and two vents (CHT, about 600,000 cells): converged within 15 min.
- **NFR-FL-005** (FL1, M) Memory: about 0.6 kB per cell for steady RANS; the default budget of 2.5 GB (`MEMORY_LIMIT` habit) gives about 4 million cells; WASM 64-bit memory where the browser has it lifts the 4 GB ceiling (measured in FL0).
- **NFR-FL-006** (FL1, M) Flow code loads on demand; opening a model or a structural or thermal study is not slower.

### 13.2 Accuracy

- **NFR-FL-020** (FL0, M) Laminar benchmarks: Poiseuille pipe pressure drop within 1 %; 2D-1 cylinder (Re 20) drag coefficient 5.58 within 2 %, recirculation length within 5 %; backward-facing step Re 389 reattachment within 5 %; lid-driven cavity Re 1000 centreline velocities within 2 % of Ghia et al.; sphere Re 100 Cd within 3 %.
- **NFR-FL-021** (FL1–FL4, M) **Against OpenFOAM** (simpleFoam, pimpleFoam, buoyantSimpleFoam, chtMultiRegionFoam, run offline in the cloud container with snappyHexMesh, never shipped; `bench/flowval.bench.ts` + `bench/flowval.py`, results in `docs/flow-validation.md`) on the same geometry, fluid and conditions, per phase: FL1 a turbulent elbow and a manifold (pressure drop within 5 %, flow split within 3 %), FL2 the Ahmed body at 25° (Cd within 8 %, also within 10 % of the experiment) and a NACA 0012 section at 0–10° (Cl within 5 %), FL3 a heated channel with fins and a ventilated box (outlet temperature rise within 5 %, hottest solid within 10 % of the rise), FL4 cylinder shedding Re 100 (Strouhal 0.165 within 3 %).
- **NFR-FL-022** (FL1, M) Mass balance at openings within 0.1 %; energy balance within 1 % (FL3).
- **NFR-FL-023** (FL1, M) Determinism: the same study on any thread count gives the same numbers (sums in a fixed order, as the structural and thermal kernels).

### 13.3 Other

- **NFR-FL-030** (FL0, M) Reuse of the modules in section 3; no second study framework, legend, material list or progress line.
- **NFR-FL-031** (FL0, M) Unit tests in node for grid building, region finding, leak path, discretisation (manufactured solutions: second-order convergence on a smooth field), each benchmark of NFR-FL-020 at a small size; smoke checks in the packaged build for a laminar pipe study, a small wind tunnel and their tables; hands-on scenarios in `tests/human/` for J1–J6.
- **NFR-FL-032** (FL0, M) Free libraries only (MIT/BSD/Apache-2.0); OpenFOAM (GPL) and Gmsh are used offline for validation only, never shipped (C-2 of FRS-structural).
- **NFR-FL-033** (FL1, M) Privacy: nothing leaves the browser.
- **NFR-FL-034** (FL1, M) EN and RU for every string; axe-core and layout checks cover the Flow bar, Study tab sections, panels, summary card, convergence chart and legend in light and dark themes, at 1280 and 1024 px.
- **NFR-FL-035** (FL0, M) The solver's hot loops are Rust compiled to WebAssembly (SIMD) in the existing `native/sim-kernel` crate and build (`npm run build:simwasm`), run on every thread; they give the same numbers as the TypeScript reference loops (unit test with `setSimKernel(false)`, as 1.795.0).

---

## 14. Open decisions

| ID | Decision | Options | Recommendation |
| --- | --- | --- | --- |
| D-F1 | Solver method | (a) Cartesian cut-cell finite volume, steady RANS, double precision on CPU threads / (b) lattice Boltzmann on WebGPU, single precision, transient / both | (a) for FL1–FL3: steady answers (pressure drop, drag, film coefficients) are what the journeys need, double precision, works without a GPU, matches how CAD-embedded CFD is validated. (b) measured in FL0 and kept as an FL4/FL5 option for a fast visual wind tunnel if it wins clearly. |
| D-F2 | GPU | none / WebGPU for the pressure solve in single precision with double-precision refinement | Measure in FL0; ship only if it is at least 2× faster on the reference desktop and gives the same goals within 0.1 % (WebGPU has no 64-bit floats, analysis-speed lesson of 2026-11-23). |
| D-F3 | Turbulence model | k-ε realizable with wall functions / k-ω SST automatic wall treatment / Spalart-Allmaras | k-ω SST: the standard for both internal and external flow, tolerant of coarse wall cells with automatic wall treatment. |
| D-F4 | Where flow lives in the UI | Third switch position Flow on the Simulation bar / separate Flow tab | Third switch position: one Simulation tab, same habits (UX-4). |
| D-F5 | Default fluid for internal studies | Always air / water when the model looks like a liquid part | Air for assemblies with a board or fan, else water; shown in the first line of the tree with one click to change. |
| D-F6 | Coupling with thermal | One-way films (FL3 M) / full two-way loop (FL3 S) / conjugate inside the flow solver only | All three in the order given: films first (smallest change to thermal studies), CHT in the flow solver as the accurate route, the loop as a convenience. |
| D-F7 | First phase after FL0 | Internal (FL1) / wind tunnel (FL2) | Internal first: it needs lids and the leak finder, which external flow does not, but its validation cases are simpler and it serves the enclosure journey that couples with thermal. If Andrey's first use is aerodynamics, swap FL1 and FL2. |

---

## 15. Data model

### 15.1 Study additions (schema sketch)

```ts
interface FlowStudy extends Study {
  kind: "flow";
  flow: {
    type: "internal" | "external";
    fluid: MatRef;                           // fluid row of the library or custom
    pRef: Num; tRef: Num;                    // Pa, °C
    gravity?: [number, number, number];      // absent = off
    heat?: boolean;                          // FL3 energy equation + CHT
    regime?: "auto" | "laminar" | "turbulent";
    level: number;                           // grid level 1..7
    refine?: { faces: FaceRef[]; level: number }[];
    lids: { id: string; edges: EdgeRef[]; face?: FaceRef }[];     // virtual lids on openings
    openings: FlowOpening[];  // { id, type: "velocity"|"flow"|"pressure"|"fan"|"vent", on: FaceRef[] | lid ids, value: Num, profile?, turb?, curve?, k? }
    walls: FlowWall[];        // { id, type: "slip"|"rough"|"moving"|"rotating"|"temp"|"flux"|"power", faces, ... }
    tunnel?: { dir: [number, number, number] | "view"; speed: Num; box?: [number, number, number, number, number, number]; ground?: "none" | "fixed" | "moving"; groundAt?: number; symmetry?: "XY" | "YZ" | "ZX"; area?: number; length?: number; centre?: [number, number, number]; sweep?: { what: "angle" | "speed"; from: number; to: number; step: number } };
    goals: FlowGoal[];        // { id, type, on?, tol }
    passes?: number; tol?: number;
    transient?: { end: Num; out: Num };      // FL4
    rotating?: { comp: string; axis: [number, number, number, number, number, number]; rpm: Num }[]; // FL5
  };
}
```

Results (cell centres, velocities, pressures, turbulence and temperature fields, surface values on the display mesh, convergence history, goals) are kept in the disk cache by `cacheKey("sim", …)` and saved in `.mcadres` like structural and thermal results; the cell field is stored at single precision there (display only) and the goals at double precision.

### 15.2 Migration

Documents without flow studies open as before; older MöbiusCAD versions carry `kind: "flow"` studies through untouched and show them as "Study of a newer kind" (FRS-structural 15.3 rule).

---

## 16. Verification and acceptance

### 16.1 Test levels

- Unit tests (node): octree region finding and lids, leak path, face fluxes on cut cells, manufactured solutions (second order), each NFR-FL-020 benchmark at a small grid, turbulence model on a flat plate (skin friction within 5 % of the Schlichting correlation at Re_x = 1e6), fan operating point, Rust kernels equal to TypeScript.
- Offline validation against OpenFOAM and published experiments (NFR-FL-021), kept in `docs/flow-validation.md` with the cases, grids and numbers.
- Smoke test (packaged build, own `inShard(k)` block in the shortest shard): a laminar pipe study set up and solved through the UI, the summary card and openings table; a small wind tunnel solved at level 2 with the forces table.
- Hands-on scenarios (`tests/human/`, real clicks): one per journey J1–J6 with screenshots and `report.md`.

### 16.2 Phase acceptance tests

| ID | Test |
| --- | --- |
| AT-FL0-1 | The laminar benchmarks of NFR-FL-020 pass in node. |
| AT-FL0-2 | Backward-facing step with k-ω SST: reattachment within 10 % of OpenFOAM with the same model on a fine grid (`bench/flowstep-openfoam.sh`). Against the experiments the model itself is 23 % long at Re 5,100 (Jovic & Driver: 7.4 step heights in OpenFOAM, 6.0 measured) and 4 % long at Re 36,000 (Driver & Seegmiller: 6.48, 6.26 measured), so the first draft's "within 10 % of the experiment" holds only for the second. |
| AT-FL0-3 | A 500,000-cell turbulent pipe solves within NFR-FL-002 on the reference desktop in Chrome, on four threads. |
| AT-FL0-4 | WebGPU and lattice Boltzmann measured on the cylinder and the step; D-F1 and D-F2 decided in `docs/flow-spike.md`. Decided 2026-12-04 (1.814.0): D-F1 (a), D-F2 none for now; the GPU timings could not be made in the cloud container (no GPU) and are due on a desktop with a GPU before FL4. |
| AT-FL0-5 | Thread count changes no number (NFR-FL-023). |
| AT-FL1-1 | J1 within 6 clicks after the Flow switch: a straight pipe, a click on each end (no command: lid + panel, FR-FSTU-014), 2 L/min water, Region row says closed before Solve, Solve; pressure drop within 2 % of Hagen-Poiseuille (laminar) or the Moody chart (turbulent). |
| AT-FL1-2 | An uncapped opening shows E-FL-LEAK in the Region row before Solve with the path drawn at that opening; Close with a lid fixes it in one click; a gap between two components offers Zoom to gap (J3). |
| AT-FL1-3 | A tee with two outlets at 0 Pa: flow split and mass balance within 0.1 %; agrees with OpenFOAM within 3 %. |
| AT-FL1-4 | Editing the pipe's length keeps the lids and openings; the summary card shows the new pressure drop after Solve; undo brings the cached result back. |
| AT-FL1-5 | The convergence chart shows the pressure drop settling within the tolerance; Stop keeps the last pass. |
| AT-FL1-6 | Streamlines from the inlet reach the outlets; hover shows speeds matching a probe at the same point. |
| AT-FL1-7 | Report PDF in EN and RU with the goals, convergence chart, openings table and assumptions. |
| AT-FL1-8 | Results saved with the part reopen without solving. |
| AT-FL1-9 | Keyboard-only set-up of J1 and axe-core clean on the Flow screens. |
| AT-FL2-1 | J2 within 3 clicks + speed: sphere at Re 100 and Re 1e4, Cd within 3 % / 10 % of the published curve. |
| AT-FL2-2 | Ahmed body 25° with moving ground: Cd within NFR-FL-021. |
| AT-FL2-3 | NACA 0012 section (extruded, symmetry planes on both ends) at 0°, 5°, 10°: Cl within 5 % of OpenFOAM and the lift slope within 10 % of thin-airfoil theory corrected for thickness. |
| AT-FL2-4 | Symmetry plane halves the cells and gives the same drag within 1 %. |
| AT-FL2-5 | Frontal area computed within 0.5 % of the projected area measured in the drawing module. |
| AT-FL2-6 | Blockage above 3 % warns; enlarging the tunnel clears it. |
| AT-FL2-7 | Angle sweep 0–10° in 2.5° steps gives a Cl curve and CSV. |
| AT-FL3-1 | Differentially heated cavity Ra 1e5: mean Nusselt number within 3 % of de Vahl Davis. |
| AT-FL3-2 | Heated finned block in a channel: outlet temperature rise from the energy balance within 1 %; hottest solid within NFR-FL-021. |
| AT-FL3-3 | J4: From thermal study on a board enclosure copies every heat source; fan + vent solve; the thermal study with Air from flow shows temperatures within 10 % of the CHT result. |
| AT-FL3-4 | Fan operating point lies on both the fan curve and the system curve within 2 %. |
| AT-FL3-5 | Vent loss coefficient: Δp across a perforated plate within 3 % of K·½ρU². |
| AT-FL3-6 | Energy balance within 1 %. |
| AT-FL3-7 | Film from flow is stale after the flow study changes and fresh after it solves again. |
| AT-FL4-1 | Cylinder Re 100: Strouhal 0.165 within 3 %, mean Cd within 5 %. |
| AT-FL4-2 | Time slider and GIF of the shedding. |
| AT-FL4-3 | A sinusoidal inlet gives a periodic outlet flow with the right period. |
| AT-FL4-4 | Time-averaged forces agree with the steady result where the flow is steady. |

### 16.3 Benchmark set

Analytic and classic: Poiseuille pipe and channel, Couette flow, lid-driven cavity (Ghia, Ghia and Shin 1982), 2D-1/2D-2 cylinder (Schäfer and Turek 1996), backward-facing step (Armaly et al. 1983 laminar; Driver and Seegmiller 1985 turbulent), flat plate skin friction, sphere drag curve, differentially heated cavity (de Vahl Davis 1983). Engineering: 90° pipe elbow, tee, manifold with four outlets, Ahmed body (Lienhart and Becker 2003), NACA 0012 section, finned heatsink in a channel, ventilated electronics box with a fan. Real: an amp chassis with a board and valves (with Tube Amp CAD's board STEP when available).

---

## 17. Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Browser memory (4 GB WASM ceiling) limits cell count | External flows at high Re under-resolved | Adaptive refinement where it matters, symmetry planes, wall functions, 64-bit WASM memory when available, honest y⁺ warnings |
| Turbulent results sensitive to the grid and wall treatment | Drag off by 10–20 % in absolute terms | Validation per phase against OpenFOAM and experiment; compare mode emphasised; accuracy line in every result |
| Cut cells with tiny volume fractions destabilise the pressure solve | Divergence on real CAD models | Merge small cut cells into neighbours (the aggregation of `grid.ts`), divergence report with marked cells (FR-FSOL-012) |
| Solve times on a 4-core desktop | Users wait minutes | Level slider defaults low for a first look, re-use of previous results, threads + Rust kernels from day one, optional GPU (D-F2) |
| CAD gaps between parts (leaks) | Internal flow cannot start | Leak finder with the path and one-click lids; gaps under a cell treated as closed |
| Scope growth (compressible, free surface, combustion) | The FRS never finishes | Section 1.2 lists them out of scope; new FRS if ever needed |

---

## 18. Appendices

### Appendix A. Command map

| Place | Commands | Phase |
| --- | --- | --- |
| Simulation bar, switch | Structural, Thermal, **Flow** | FL1 |
| Flow bar, Study | New flow study ▾ (Internal flow, Wind tunnel, From thermal study…), Fluid | FL1–FL3 |
| Flow bar, Openings | Lid, Inlet velocity, Inlet flow rate ▾ (Pressure opening, Fan, Vent) | FL1, FL3 |
| Flow bar, Walls | Wall ▾ (Slip, Roughness, Moving, Rotating, Temperature, Heat flux, Heat power) | FL1, FL3 |
| Flow bar, Tunnel | Wind tunnel (direction, speed, size, ground, symmetry, reference) | FL2 |
| Flow bar, Heat | Heat on/off, heat loads ▾ (as thermal) | FL3 |
| Flow bar, Solve | Goals, Grid level, Refine, Solve, Stop | FL1 |
| Flow bar, Results | Results ▾ (Pressure, Velocity, Temperature, Wall shear, y⁺, Vorticity), Streamlines, Cut plot, Arrows, Probe, Path, Iso-surface | FL1–FL3 |
| Flow bar, Output | Report, CSV ▾, Export field | FL1 |
| Thermal convection panel | Source: From flow study | FL3 |
| Structural loads | Pressure from flow | FL5 |

### Appendix B. Error and notice codes

| Code | Message |
| --- | --- |
| E-FL-LEAK | The fluid leaks out of the model near the arrow: close that opening with a lid. |
| E-FL-OPENINGS | The flow needs a way in and a way out: {missing}. |
| E-FL-BALANCE | The flow rates of the openings do not balance ({in} in, {out} out): set one opening to a pressure. |
| E-FL-NOFLUID | Pick a fluid for the study. |
| E-FL-REGION | No fluid region found: the model has no cavity connected to an opening. |
| E-FL-DIVERGED | The solve diverged at pass {n}; the last good pass is kept. Likely cause: {cause}. |
| E-FL-MACH | The speed is above Mach 0.3 ({mach}); the result treats the air as incompressible. |
| E-FL-BLOCKAGE | The model blocks {pct} % of the tunnel; results are high. Enlarge the tunnel. |
| E-FL-YPLUS | y⁺ is outside the wall treatment's range on {pct} % of the walls. |
| E-FL-FAN | The fan cannot reach the flow the system needs (no operating point on its curve). |

The structural codes E-SIM-REF, E-SIM-EMPTY, E-SIM-MEMORY and E-SIM-STOPPED apply as they are.

### Appendix C0. Cognitive walkthrough of J1 and J3 (2026-12-03, on this spec)

User group: mechanical designer who knows CAD and MöbiusCAD's structural studies, little CFD (assumption from the user classes in 4.1; no user tests yet). Task: "How much pressure does my manifold lose at 2 L/min?" Judged: the planned UI of version 0.1 of this document.

| Step | Right thing | Notice | Connect | Progress | Finding |
| --- | --- | --- | --- | --- | --- |
| 1 Open the Simulation tab | yes | yes | yes | yes | – |
| 2 Click Flow on the switch | yes | yes | no: "Flow" may not read as pressure drop or CFD | yes | W-1 |
| 3 New flow study ▸ Internal flow | yes | yes | no: "internal" is solver jargon | yes | W-2 |
| 4 Click the inlet pipe end, type 2 L/min | no: the spec needed a command first | no: nothing showed where a click makes a lid | yes | yes | W-3 |
| 5 Click the outlet pipe end | yes | yes | no: "pressure opening 0 Pa gauge" is jargon | yes | W-4 |
| 6 See that the region is closed | yes | no: region shown only on demand | yes | no: nothing said it is ready | W-5 |
| 7 Solve, read the card | yes | yes | yes | yes | – |
| J3 Leak | yes | no: the leak appeared only at Solve | yes | no: a gap between parts had no fix | W-6 |

Passed 3 of 8 steps. Findings, all fixed in this version:

| ID | Severity | Principle | Place | Fix |
| --- | --- | --- | --- | --- |
| W-1 | minor | H2 match with the real world | Flow switch | Tooltip and search keywords (FR-FUI-004) |
| W-2 | major | H2, signifier | New flow study menu | Plain second line on each kind (FR-FSTU-001) |
| W-3 | major | signifier, H7 flexibility | Openings | Click a pipe end with no command: lid + opening panel, hover preview (FR-FSTU-014) |
| W-4 | minor | H2 | Outlet default | "Outlet: open to atmosphere (0 Pa)" (FR-FSTU-014) |
| W-5 | major | feedback, H1 visibility of system status | Region | Region row + brief translucent view (FR-FSTU-015) |
| W-6 | major | feedback, H9 recover from errors | Leak | Check on every change; Zoom to gap when no lid fits (FR-FSTU-012) |

Acceptance criteria for the fixes (added to AT-FL1-1/2): (1) Given a new internal study, when the user clicks a pipe end with no command, then a lid appears and the panel opens with the flow rate field focused. (2) Given two openings that close the region, then the Region row says "closed" with the volume within one second, without pressing Solve. (3) Given a gap between two components, then the Region row shows the leak and Zoom to gap frames it. (4) With the keyboard alone (Ctrl+K "pressure drop"), the user reaches New flow study. A test with real users on the built FL1 must confirm these.

### Appendix C. Mapping to existing code (for implementers)

| Need | Existing piece |
| --- | --- |
| Octree, cut cells, inside tests | `src/sim/grid.ts`, `body.ts`, `quad.ts` |
| Geometry with face names | `kernel/simgeo.ts`, worker `simGeo` / `asmSimGeo` |
| Threads and kernels | `src/sim/threads.ts`, `simwasm.ts`, `native/sim-kernel` (Rust) |
| Progress, memory, cancel | `progress.ts`, `#st-sim`, `grid.ts` `memoryBytes` |
| Study UI, switch, flyouts, tree, panels, legend, summary | `src/sim/ui.ts` (`setMode`, `MORE`, `foldSections`, `renderSummary`), `summary.ts` |
| Convergence chart | `sim/report.ts` `chartSvg`, `transient.ts` `timeChartSvg` |
| Arrows, section caps | `sim/arrows.ts`, `viewer/Section.ts` `capHooks` |
| Fluids | `tools/materials.ts` (new category, checked sources), `materialPicker.ts` |
| Thermal coupling | `thermal.ts` `ThermalSink` film terms (per-point h already supported by `filmTerms`), `run.ts` `thermalSetup` (`StudySupport.forced` becomes `from: flow study`) |
| Structural coupling | `run.ts` `studyProblem` pressure loads, the thermal-stress source-study pattern (`tempInput`, `keyOf` with the source's key) |
| Saving results | `sim/resultsFile.ts` `.mcadres` |
| Offline validation | `bench/simval.*`, `bench/thval.*` patterns; OpenFOAM in the cloud container (apt `openfoam` or the ESI image), never shipped |

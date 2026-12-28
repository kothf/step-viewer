# MöbiusCAD Verification Manual

How far the numbers of MöbiusCAD's structural, thermal and flow analyses can be trusted: every check the solvers are
held to, its reference, the settings used, the result, the margin and how to run it again.

| | |
| --- | --- |
| Describes | MöbiusCAD 1.887 and later (until a solver changes; each such release updates this manual) |
| Requirements | [FRS-verification.md](FRS-verification.md) (FR-VER-001..006) |
| Detail reports | [structural-validation.md](structural-validation.md), [thermal-validation.md](thermal-validation.md), [flow-spike.md](flow-spike.md), [flow-naca.md](flow-naca.md) |

## How to read it

- **Reference**: *closed form* (an exact or textbook formula), *CalculiX* (CalculiX 2.21 on a second-order tetrahedral
  Gmsh mesh of the same geometry), *OpenFOAM* (v1912, same turbulence model), *XFOIL* (panel method with boundary
  layer), *benchmark* (published numerical benchmark), *measured* (experiment).
- **Run**: **CI** means a unit test in `tests/unit/` that runs on every commit of `main`
  (`npm run test:unit`). A bench (`node bench/run.mjs bench/<name>.bench.ts …`) or a hands-on script
  (`node tests/human/<name>.mjs`, real clicks in the packaged app) names the release it was last run on.
- **Verdict**: **pass** = within the margin; **limit** = a known shortfall, stated with its numbers in
  [Known limits](#known-limits).
- Reference solvers run offline for comparison only; nothing of them is shipped with the app.

## Summary

| Analysis | What is checked | Typical agreement | Weakest point |
| --- | --- | --- | --- |
| Structural, parts | 3 engine parts against CalculiX; beams, plates, Lamé, thermal stress in closed form | displacement within 1.8 %, peak stress within 1.5 % | stress at sharp inside corners grows with every pass (true singularity) |
| Structural, assemblies | bonded lap, post, pin, heated lap, rigid part, large deflection and plasticity against CalculiX, also at the app's 3 passes; buckling of joined bodies; bolts, welds, connectors in closed form | within 1.4 % at 6 passes, displacement within 1.2 % at 3 passes; nonlinear within 1.2 %; contact and friction within 1 % | a thin part bearing on a small area reads up to 10 % soft; peak stress in a thin plate up to 6 % high at 3 passes |
| Modal | cantilever, free plate benchmark, assemblies against CalculiX | frequencies within 1.4 % | — |
| Thermal, steady | fins, cylinders, slabs in closed form; heatsink and boards against CalculiX | 0.01 to 0.1 % in closed form; hottest body within 4 % (3 passes), 3 % (6 passes) | thin boards at default passes run a few per cent cool |
| Thermal, transient | lumped bodies, Fourier slabs | within 2 % of the rise | — |
| Flow, laminar | cavity, channel, pipe, cylinder, sphere, step, heated cavity | within 1 to 5 % | — |
| Flow, turbulent internal | channel, pipe, steps against measurements and OpenFOAM | friction within 2 to 8 %, reattachment within 10 % of OpenFOAM | first wall cells in the buffer layer (y⁺ 5 to 30) |
| Wind tunnel | sphere, NACA set of 24 profiles against XFOIL, a Cessna 172 | lift within 0.03 (mean), sphere drag within 3 % at Re 100 | **drag of streamlined shapes 15 to 50 % high**; fully turbulent only |

## Structural

### Closed forms and benchmarks (CI)

| ID | Case | Reference | Margin | Run |
| --- | --- | --- | --- | --- |
| VM-S01 | Bar in tension, ν = 0, on cut cells (patch test) | closed form | exact to rounding | CI `sim.test.ts` |
| VM-S02 | Cantilever tip deflection, degrees 2 to 4; round bar on cut cells | Euler-Bernoulli / Timoshenko beam | within the test's margin per degree | CI `sim.test.ts` |
| VM-S03 | Pure bending by a moment load: stress M c / I, end slope M L / E I | closed form | as above | CI `sim.test.ts` |
| VM-S04 | Lamé thick cylinder under pressure, sliding supports, curved cut cells | closed form | as above | CI `sim.test.ts` |
| VM-S05 | Reactions balance the loads; gravity gives the weight | equilibrium | 1e-6 | CI `sim.test.ts` |
| VM-S06 | Strain energy grows with the degree; the error estimate falls and peaks at the clamp | convergence from below | monotone | CI `sim.test.ts` |
| VM-S07 | Enforced displacement E A δ / L, elastic support F / (k A), centrifugal ρ ω² A L² / 2, torque, bearing load, hydrostatic pressure, remote load | closed forms | as in the tests | CI `sim-loads2.test.ts` |
| VM-S08 | Inertia relief: free bar pulled and pushed sideways | beam theory | as in the tests | CI `sim-relief.test.ts` |
| VM-S09 | Rigid block on a cantilever | beam theory | as in the tests | CI `sim-rigid.test.ts` |
| VM-S10 | Bolts: beam stiffness, tension, shear, preload | closed forms | as in the tests | CI `sim-bolts.test.ts` |
| VM-S11 | Welds, spot welds, adhesive layer, rigid and spring connectors, point masses | closed forms | as in the tests | CI `sim-welds`, `sim-spots`, `sim-connectors.test.ts` |
| VM-S12 | Thermal stress: free bar grows by α ΔT L unstressed, held bar pushed by E α ΔT, bimetal strip (Timoshenko) | closed forms | as in the tests | CI `sim-thermostress.test.ts`, `sim-thermostress-asm.test.ts` |
| VM-S13 | Pressure from flow on a thick cylinder (Lamé), varying pressure, tube under a flow | closed form | 3 % | CI `sim-flowp.test.ts` |
| VM-S14 | 3D printed cantilever (transformed section), 100 % infill = solid | closed form | as in the tests | CI `sim-print.test.ts` |
| VM-S15 | Cantilever bending frequencies; free beam's six rigid modes | beam theory | as in the tests | CI `sim-modal.test.ts` |
| VM-S16 | Free thin square plate, first five elastic frequencies | benchmark (AT-SA2-3) | as in the test | CI `sim-plate.test.ts` |
| VM-S17 | Two bonded plates vibrate like one plate; tip mass lowers the first frequency | beam formula | as in the tests | CI `sim-asm-modal.test.ts` |
| VM-S18 | Assembly: two plates 0.05 mm apart carry tension as touching ones; sliding block passes only the normal load; connection forces | closed forms | as in the tests | CI `sim-asm.test.ts` |

### Against CalculiX

| ID | Case | App settings | Largest displacement | Peak von Mises | Verdict | Run |
| --- | --- | --- | --- | --- | --- | --- |
| VM-S20 | Fork link, steel, end held, 40 N on pin holes | 6 passes, ~150 cells | −0.76 % | +0.18 % | pass (3 % / 5 %) | `simval.bench.ts`, 1.648.0 |
| VM-S21 | Connecting rod, two bodies | same | −1.41 % | −1.21 % | pass | same |
| VM-S22 | Bracket | same | −1.75 % | +1.50 % | pass | same |
| VM-S23 | Bracket with only 3 passes | 3 passes | −5.3 % (app reports energy change 4.2 %) | — | limit (stated by the app) | same |
| VM-S24 | Bonded lap joint, steel + aluminium | 6 passes | −0.07 % | −0.09 % / +1.39 % | pass | `simvalasm.bench.ts`, 1.798.0 |
| VM-S25 | Aluminium post on a steel plate | same | −0.25 % | +1.41 % | pass | same |
| VM-S26 | Steel pin bonded in an aluminium lug | same | −0.22 % | −0.08 % / −0.52 % | pass | same |
| VM-S27 | Heated lap joint (bimetal bending) | same | +0.73 % | +0.38 % / −0.90 % | pass | same |
| VM-S28 | Lap, post, pin: first six modes | 3 passes | frequencies within 1.4 %; lap again in 1.1023.0 on a 1.1 mm CalculiX mesh (114,734 nodes): all six within 0.4 % (a 1.5 mm mesh from Gmsh 5 gave the 6th mode 3431 Hz, 5 % off the converged 3264) | | pass | same |
| VM-S29 | Printed beam (gyroid 15 %) and plate (grid 30 %), skin/core model | 6 passes, 600 cells | +0.69 % / −0.34 % | skin +6.1 % at a singular corner / +0.66 % | pass (beam peak: limit) | same, 1.801.0 |
| VM-S30 | Contact: two steel blocks stacked, the upper pressed by 10 kN | CalculiX, penalty contact | top −0.24 % (−0.0011438 vs −0.0011465 mm); whole face closed | | pass (1 %) | CI `sim-contact.test.ts`, `contactcheck.bench.ts`, 1.883.0 |
| VM-S31 | Contact: the same stack pulled apart, upper block held by springs | force through the contact = 0 | < 1 N of 1 kN; opening reported | | pass | CI `sim-contact.test.ts` |
| VM-S32 | Contact: 0.05 mm gap, upper block pushed down 0.1 mm | CalculiX | reaction −0.07 % (431,981 vs 432,271 N); no force at 0.03 mm | | pass (1 %) | same |
| VM-S33 | Lift-off: aluminium bar held at one end, lying on a steel plate, end pushed down by 2 kN | CalculiX | end 7 % softer (−0.00375 vs −0.00351 mm); plate reaction −0.3 %, clamp reaction 33 vs 40 N | | pass (reactions 2 %, end 10 %) | `contactcheck.bench.ts`, 3 passes |
| VM-S34 | Friction, full slip: the stack pressed by 10 kN, μ 0.2, upper block pushed 0.02 mm sideways | CalculiX, `*FRICTION` | side reaction 1999.9 vs 1999.7 N (= μN), cross reaction 22.9 vs 22.9 N | | pass (1 %) | `contactcheck.bench.ts shear-slip`, 3 passes |
| VM-S35 | Friction, partial slip: the same, pushed 0.0005 mm | CalculiX | side reaction 1518 vs 1511 N (+0.5 %), cross 486 vs 478 N (+1.7 %); 40 % of the face stuck | | pass (2 %) | `contactcheck.bench.ts shear-stick`, 3 passes |
| VM-S36 | Friction, mostly slipping: pushed 0.0015 mm | CalculiX | side reaction 1980.1 vs 1979.9 N, cross 277.5 vs 277.4 N | | pass (1 %) | `contactcheck.bench.ts shear-mid`, 3 passes |
| VM-S37 | Side load below μN sticks, above it slips, μ 0 = frictionless | bonded stack; μN; frictionless answer | same as bonded; contact carries μN; same as μ 0 | | pass | CI `sim-friction.test.ts` |
| VM-S38 | Upper block pressed and pushed while the lower block is held at one end only (it bends under the shear) | settles, no error | slip spreads from the most loaded places; 60 % of the face slips at 0.1 μN | | pass | CI `sim-friction.test.ts` |
| VM-S39 | Buckling: fixed-free square column under an end push, degrees 2 to 4; the same column pulled | Euler π² E I / (4 L²) | lowest load factor 11.07, 10.85, 10.82 against 10.80; a pull gives no positive factor | | pass (3 %) | CI `sim-buckling.test.ts` |
| VM-S40 | Fatigue: S-N curves and mean stress on hand values (steel estimate 0.9 Sut / 0.5 Sut, EN 1993-1-9 category 71, a typed table; Goodman, Gerber) | Shigley's Mechanical Engineering Design 11th ed. 6-7, 6-8, 6-12; EN 1993-1-9 7.1 | lives and factors equal to the formulas (1e-9); in the app 217,000 against 216,882 cycles at the stress shown | | pass | CI `sim-fatigue.test.ts`, hands-on `fatigue.mjs` |
| VM-S41 | Lap, post, pin, heated lap at the app's own level (3 passes, stop at 2 %) | CalculiX as VM-S24 to S27 | largest displacement −0.32, −0.84, −1.13, +1.18 %; peaks steel −0.04 %, aluminium +5.1 %, +4.3 % (thin plate and bore) | | pass (displacement 2 %); aluminium peaks: limit (5 %) | `simvalasm.bench.ts` with `SIMVAL_PASSES=3 SIMVAL_TOL=2`, 1.1023.0 |
| VM-S47 | Strip 100 × 40 × 10 mm with a hole of 10 mm (5 mm), 10 MPa at both ends, held by nothing | CalculiX, C3D10, 0.5 mm (0.25 mm) at the hole: 32.35 (29.80) MPa | peak +3.0 % (+3.0 %) after 3 passes, +0.2 % after 5; in the app +1.8 % after 3. Before 1.1063.0: +7 % after 3 passes and +24 to +31 % after 4 to 6 | | pass (4 %) | CI `sim-hollows.test.ts`, `simhole.bench.ts`, `simhole.py`, 1.1063.0 |
| VM-S48 | Torque on a cone, spin about a fillet's axis, tube under pressure, warmed bar between walls, mass on a bar's end, all through the interface | closed forms | twist +0.1 %, disc +0.1 %, tube +0.7 % (displacement) / +2.9 % (stress), bar 0.00 %, frequency +0.4 % | | pass | `tests/human/analysis2.mjs`, 1.1063.0 |
| VM-S49 | The strip of VM-S47 pushed against a block through contact; with large deflection; pulled at 100 MPa past yield (250 MPa, tangent 2100 MPa); 3D printed (20 % gyroid, 0.9 mm walls, 0.7 mm top and bottom) | the plain strip (contact); CalculiX with `NLGEOM`, `*PLASTIC`, two meshed materials: 32.35, 32.39 MPa, plastic strain 0.000487 at the hole, 102.2 MPa | after 3 passes: contact +2.8 % (−20 % before 1.1065.0), large deflection +3.0 % (+15 %), plastic strain +1.7 % (+24 %), printed +8.5 % (+29 to +40 %) | | pass (4 %); printed: limit (10 %, walls thinner than the cells) | CI `sim-hollows.test.ts` (2 passes), `simhole.bench.ts` `HOLE_KIND`, `simhole.py` `KIND`, 1.1065.0 |
| VM-S42 | Lap joint with the aluminium plate rigid | CalculiX `*RIGID BODY` | steel end −0.23 %, field 0.23 %, peak −0.04 % | | pass (3 %) | `simvalasm.bench.ts lap-rigid`, 3 passes |
| VM-S43 | Lap joint pushed down 600 N, large deflection (tip 14 % of the length) | CalculiX `NLGEOM`, dead load | tip −0.29 % (23.255 vs 23.323 mm); small deflection gives 23.59 | | pass (3 %) | `simvalasm.bench.ts lap-large`, 3 passes |
| VM-S44 | Lap joint pushed down 2.5 kN, large deflection (tip about a third of the length) | CalculiX `NLGEOM` | tip −0.22 % (79.71 vs 79.89 mm); small deflection would give 98.6 mm (19 % more) | | pass (3 %) | `simvalasm.bench.ts lap-bend`, 3 passes |
| VM-S45 | Aluminium post (yield 150 MPa, tangent 700 MPa) bonded on a steel plate, 2.5 kN sideways: the foot yields | CalculiX `*PLASTIC`, linear hardening | top −1.12 % (0.3728 vs 0.3770 mm), field 1.32 %, peak −0.02 %; full load in 8 steps, 414 s in node | | pass (5 %) | `simvalasm.bench.ts post-plastic`, 3 passes; CI `sim-nlround.test.ts` |
| VM-S46 | Buckling of a column of two bonded bodies: steel + steel, steel + aluminium | Euler; stepped cantilever tan(k₁a)·tan(k₂b) = k₂/k₁ | 10.803 vs 10.795; 7.675 vs 7.682 | | pass (3 %) | CI `sim-buckling-asm.test.ts` |

Reactions balance the applied loads to 1e-7 % in every CalculiX case.

## Thermal

### Closed forms (CI)

| ID | Case | Reference | Required | Result | Run |
| --- | --- | --- | --- | --- | --- |
| VM-T01 | Slab: fixed temperature + heat power; flux in, convection out; volume heat both ends held | linear, parabola | 0.5 % | < 1e-6 K | CI `thermal.test.ts` |
| VM-T02 | Tube wall, heat through it | logarithm | 1 % | < 2 % at p = 4 (curved faces faceted) | CI `thermal.test.ts` |
| VM-T03 | Pin fin 4 × 4 × 100 mm, aluminium | cosh | 2 % | 0.012 % of the rise | CI `thermal-analytic.test.ts` |
| VM-T04 | Annular fin r 10 to 40 mm | Bessel I₀, I₁, K₀, K₁ | 2 % | 0.012 % | CI `thermal-analytic.test.ts` |
| VM-T05 | Solid cylinder, internal heat | parabola in r | 1 % | 0.011 % | CI `thermal-analytic.test.ts` |
| VM-T06 | Heat balance of each case | heat made = heat leaving | 0.5 % | < 1e-6 | CI |
| VM-T07 | Conductivity rising with temperature | Kirchhoff transform | as in the test | | CI `thermal-kt.test.ts` |
| VM-T08 | View factor of parallel squares; radiation across a gap | closed form; grey-body law | 1 % | | CI `viewfactor.test.ts`, `thermal-radx.test.ts` |
| VM-T09 | Forced air flat plate correlations, per-face film | laminar and turbulent plate correlations | as in the tests | | CI `thermal-forced.test.ts` |
| VM-T10 | Natural convection: plate correlations by tilt; fin channels against Bar-Cohen & Rohsenow | correlations | as in the tests | | CI `thermal.test.ts`, `thermal-fins.test.ts` |
| VM-T11 | Transient: lumped cooling, ramp, energy balance, steady end | exponential, ramp | 2 % of the rise | | CI `thermal-transient-accuracy.test.ts` |
| VM-T12 | Transient: slab with a face suddenly held; film with Bi = 1 | Fourier series | 2 % | | CI `thermal-transient-accuracy.test.ts` |

### Against CalculiX

Hottest body, difference of its rise above ambient. Default = 3 passes.

| ID | Case | Default | 6 passes | Verdict | Run |
| --- | --- | --- | --- | --- | --- |
| VM-T20 | Aluminium heatsink on a 15 W heater | −0.08 % | −0.04 % | pass (3 %) | `thval.bench.ts`, 1.695.0 |
| VM-T21 | Board 100 × 80 × 1.6 mm, five parts, 6 W | U1 −1.95 %, Q1 −3.2 % | −0.76 %, −1.55 % | pass at 6 passes; limit at default (within 4 %) | same |
| VM-T22 | Board on standoffs over a cooled plate | A −4.0 % | −2.4 % | same | same |
| VM-T23 | Board with copper pads, heat through the pads | within 0.35 % | | pass | same, 1.715.0 |

## Flow

### Laminar and turbulent benchmarks

| ID | Case | Reference | Margin | Result | Run |
| --- | --- | --- | --- | --- | --- |
| VM-F01 | Lid-driven cavity Re 100 / 1000 | benchmark (Ghia et al.) | 1 % / 2 % of lid speed | pass | CI `flow-solve.test.ts` |
| VM-F02 | Plane channel, also through smaller cells | closed form | 1 % | pass, second order | CI `flow-solve.test.ts` |
| VM-F03 | Laminar pipe cut out of the grid, Re 100 | 64 / Re | 1 % | −0.6 % at 8 cells per radius, −0.13 % at 16 | CI `flow-solve.test.ts` |
| VM-F04 | Cylinder in a channel, Re 20 | benchmark (Schäfer & Turek 2D-1) | drag 2 %, recirculation 5 % | drag −0.2 % | CI `flow-solve.test.ts` |
| VM-F05 | Backward-facing step, Re 389 | measured (Armaly et al.) | 5 % | pass | CI `flow-solve.test.ts` |
| VM-F06 | Sphere, Re 100, in a channel and in the wind tunnel | Schiller-Naumann | 3 % | pass; tunnel symmetry half within 1 % of whole | CI `flow-solve.test.ts`, `flow-tunnel.test.ts` |
| VM-F07 | Turbulent channel, Re 50,000 | DNS | 4 % | −2 % at y⁺ 60, +1 % at y⁺ 30, +7 % at y⁺ 15 | CI `flow-solve.test.ts`, `flowchannel.bench.ts` |
| VM-F08 | Turbulent channel turned 0 to 45° through the cells | Dean | 20 % | −14, −13, −10, −15 % at 0, 10, 27, 45° | CI `flow-tilt.test.ts` |
| VM-F09 | Turbulent pipe, Re 100,000 | correlation | — | −1.2 % at 8 cells per radius; +8 % at 12 (buffer layer) | `flowpipe.bench.ts` (limit) |
| VM-F10 | Turbulent step, Re 5,100 / 36,000 | OpenFOAM, same model; measured | 10 % of OpenFOAM | 7.1 to 7.2 vs 7.38 (measured 6.0); 6.2 vs 6.48 (measured 6.26) | `flowstep.bench.ts`, `flowstep-openfoam.sh` |
| VM-F11 | Vortex shedding behind a cylinder, Re 100 | benchmark (Schäfer & Turek 2D-2) | Strouhal 3 % | pass; tunnel in time St 0.163 vs 0.165 | CI `flow-transient.test.ts` |
| VM-F12 | Sine inflow between plates | Womersley | amplitude 2 %, phase 2° | pass | CI `flow-transient.test.ts` |
| VM-F13 | d'Alembert: potential pressure on cylinder and sphere sums to no force | closed form | |C| ≤ 0.01 | pass; Euler drag shrinks with the grid | CI `flow-inviscid.test.ts` |
| VM-F14 | Taylor-Couette, solid-body rotation, sphere turning in a cavity | closed form, Stokes | 3 % / 1 % | pass (sphere −3.3 % at level 4) | CI `flow-mrf.test.ts` |
| VM-F15 | Porous slab and plug | Darcy, Forchheimer, Darcy-Brinkman | 1 % / 3 % | pass at levels 1 to 3 | CI `flow-porous.test.ts` |
| VM-F16 | Particles: Stokes relaxation, settling, restitution, sand in a pipe | closed forms | as in the tests | pass (−1.3 % / +0.1 % at levels 2 / 3) | CI `flow-particles.test.ts` |
| VM-F17 | Heated cavity Ra 1e4, 1e5, 1e6 | benchmark (de Vahl Davis) | 3 % | pass | CI `flow-heat.test.ts` |
| VM-F18 | Closed cube Ra 1.1e4; conduction only | benchmark (Fusegi); Nu 1 | 10 % / 3 % | Nu 2.11 vs 2.18 at level 4 | CI `flow-enclosure.test.ts` |
| VM-F19 | Fan on its curve, vent loss, heated channel balance | closed forms | 1 % | pass | CI `flow-run.test.ts` |

| VM-F20 | Flat plate with transition (method M-B, bench only until V5), Tu 0.1 to 6.4 %, 24 + 1 and 48 + 2 cells per length | Blasius; Abu-Ghannam & Shaw and Mayle onset correlations (not measured T3A/T3B data); turbulent correlation from a virtual origin | laminar 10 %, onset in the correlations' band ± 25 %, turbulent 10 % | laminar within 2.5 % (5.9 % at Tu 6.4 % fine), onset pass at every Tu; turbulent 3.5 % at 48 + 2, 10 to 11 % at 24 + 1 (wall treatment, same without transition) | `flowplate.bench.ts`, FRS-verification §9.4 |

### Wind tunnel on streamlined shapes

| ID | Case | Reference | Result | Verdict | Run |
| --- | --- | --- | --- | --- | --- |
| VM-F30 | 24 NACA four-digit profiles at 0, 4, 8°, Re 1e6, 96 cells per chord + 2 wall levels | XFOIL fully turbulent | lift mean \|ΔCl\| 0.033, worst 0.085; **drag +15 to +50 %** (median +26 %) | lift pass; drag **limit** | `flownaca.bench.ts`, 1.830.0; table in [flow-naca.md](flow-naca.md) |
| VM-F31 | NACA 2412 at 4° | same | lift within 6 %, drag 10 to 35 % high | regression guard | CI `flow-naca.test.ts` |
| VM-F32 | Cessna 172, half model, level 6 + wall 2 | published linear model (CL0 0.31, CLα 4.6 to 5.1 /rad, CD0 0.031 with gear and struts) | CL 0.214 / 0.582 / 0.944 at 0 / 4 / 8°, CLα 5.2; CD 0.043 / 0.056 / 0.097 | CLα pass; CL0 limit (model's own ideal 0.20 to 0.22); CD limit | `flowplane.bench.ts`, `tests/human/airplane.mjs`, 1.862.0 |
| VM-F33 | NACA 0012 wing (AR 3) in the app at level 3, 20 m/s | finite-wing theory | lift slope 0.049 /° vs 0.059 (−16 %); drag several times high | limit (level 3) | `tests/human/big-aero.mjs`, 1.876.0 |
| VM-F34 | Same NACA set at 0 and 4° (47 points), free transition, air turbulence 0.07 %, 96 cells per chord + 2 wall levels | XFOIL free transition, Ncrit 9 | drag median +50 %, worst +149 % (fully turbulent against the same reference: median +113 %, worst +228 %); transition point within 0.1 chord on 52 of 94 sides (median miss 0.09); lift mean \|ΔCl\| 0.051 | drag **limit** (target was median 20 %, worst 40 %); transition point **limit** | `flownaca.bench.ts` `NACA_TU=0.07`, 1.903.0; table in [flow-naca.md](flow-naca.md) |
| VM-F35 | NACA 2412 at 4°, free transition | same | Cd 0.0092 against 0.0152 fully turbulent; 67 % of the surface laminar; upper side turns at 0.34 chord | regression guard | CI `flow-naca.test.ts` |
| VM-F36 | Sphere, Re 1e5, level 2, free transition | Cd 0.47 measured | 0.057 (fully turbulent 0.085) | **limit**: bluff bodies below the drag crisis are not predicted; results warn | `flowtunnel.bench.ts` `TUN_TU`, 1.903.0 |
| VM-F37 | Cessna 172, half model, level 6 + wall 1, free transition, air turbulence 0.1 % | fully turbulent run of the same grid | CL 0.181 / 0.470, CD 0.0472 / 0.0714 at 0 / 4° (fully turbulent 0.174 / 0.495, 0.048 / 0.075): no real change at this grid | reported; free transition needs grid level 7 | `flowplane.bench.ts` `PL_TU`, 1.903.0 |
| VM-F38 | NACA 0012, 2412, 4415, 0018 at 0 and 4°, Re 1e6, fully turbulent, 48 cells per chord + 1 wall level (the app's default treatment), with one more level of cells along noses, where the surface curves sharply against its cells (from 1.911.0) | OpenFOAM v1912 k-ω SST on a body-fitted grid, y⁺ 0.2: NACA 0012 Cd 0.01074 at 0° (pressure 0.00208, friction 0.00866), 0.01225 at 4° | NACA 0012: **+29 % at 0°, +13 % at 4°** (before: +45 %, +40 %); pressure drag 0.0059 → 0.0039, friction 0.0100 (+16 %). At 24 cells per chord +59 % / +56 % (before +94 %). At 96 cells + 2 wall levels unchanged (+22 % on NACA 2412 at 4°). NACA 2412 Cd 0.0139 / 0.0151, NACA 4415 0.0145 / 0.0178, NACA 0018 0.0154 / 0.0189 (no OpenFOAM run for these) | **limit**: drag of streamlined bodies stays 15 to 60 % high at app grids; results say so | `bench/flownaca.bench.ts` (`NACA_CELLS`, `NACA_WALL`, `NACA_CURVE`), `bench/flowlayer-openfoam.sh` |
| VM-F39 | Wall friction also read from the wall cell's turbulence (Launder & Spalding), tried and left off | flat plate Re 5e6 against the turbulent correlation; channel turned 27° through the grid; NACA 0012 as VM-F38 | resolved layers get better (turned channel +6.4 % → −5.6 %, NACA 0012 at 48 cells +9 % / −9 %), but where the layer is thinner than the wall cell the friction reads far too low: plate at 12 / 24 / 48 / 96 cells per length −27 / −7 / +5 / +5 % (without it −5 / +3 / +7 / +5 %), Cessna friction drag 0.0105 → 0.0070 | **not used** in the app (an option for benches): the gain on wings was two errors cancelling | `bench/flowplate.bench.ts` (`PL_KWALL`), `bench/flowtilt.bench.ts` (`TILT_KWALL`), CI `flow-tilt.test.ts` |
| VM-F40 | Cessna 172, half model, level 6 + wall 1, fully turbulent, with the finer nose cells (wing and tail noses only: the fuselage, its tail cone and small rounded spots keep their cells) | VM-F32 references; the same grid before | CL 0.184 / 0.529, CD 0.045 / 0.062 at 0 / 4°, both settle in under 400 iterations; lift slope 4.94 per radian (reference 4.6 to 5.1) (before: CL 0.174 / 0.495, CD 0.048 / 0.075) | limit as VM-F32 | `bench/flowplane.bench.ts` |
| VM-F41 | Wall friction rule of the wind tunnel from 1.913.0: the wall law is read at one even distance along a wall that crosses the grid at an angle, and takes the pressure gradient along the wall. Flat plate inside cut cells, Re 1e6, turned 0 / 7 / 27 / 45° through the grid; turbulent channel turned 0 / 27° | turbulent flat plate correlation; Dean's channel friction | plate at 48 cells per length + 1 wall level: +0.5 / +0.4 / +0.1 / +4.5 % (before +0.3 / +9.0 / +12.4 / +17.0 %); at 96 cells −2.0 / +2.0 / +3.4 / +9.0 %; at 24 cells −5.2 / −6.2 / −5.7 / −3.9 %. Channel −3.5 / +1.2 % (before −4.0 / +11.1 %). Plate on a box face (no cut cells) unchanged: 11.3 % at 24 cells, 3.1 % at 48 + 2 | within 5 % up to 27° at 48 and 96 cells; **limit**: walls at 45° to the grid read 5 to 9 % high, and 24 cells per length reads about 6 % low | `bench/flowcutplate.bench.ts` (`CP_TILT`, `CP_CELLS`, `CP_EVEN`, `CP_PGRAD`), `bench/flowtilt.bench.ts`, CI `flow-tilt.test.ts` |
| VM-F42 | NACA 0012 at 0 and 4°, Re 1e6, fully turbulent, with the rule of VM-F41; NACA 2412, 4415, 0018 at 48 cells per chord | OpenFOAM reference of VM-F38 (Cd 0.01074 at 0°: pressure 0.00208, friction 0.00866; 0.01225 at 4°) | 48 cells per chord + 1 wall level: friction 0.00886 (**+2 %**, before +16 %), Cd 0.01265 / 0.01214 = **+18 % / −1 %** (before +29 % / +13 %). 96 cells + 2 wall levels: friction +9 %, Cd +11 % / +9 % (before +19 % / +18 %). 24 cells + 1: friction −13 %, Cd +44 % / +42 % (before +59 % / +56 %). NACA 2412 Cd 0.0125 / 0.0136, NACA 4415 0.0127 / 0.0159, NACA 0018 0.0135 / 0.0169: friction 12 to 16 % lower than before, lift 0.002 to 0.010 higher | **limit**: what is left at 0° is pressure drag of the grid (0.0038 against 0.0021); friction reads 13 % low at 24 cells per chord and 9 % high at 96 | `bench/flownaca.bench.ts` (`NACA_EVEN`, `NACA_PGRAD`) |
| VM-F43 | Cessna 172 as VM-F40, and a sphere at level 3, with the rule of VM-F41 | VM-F32 references; sphere Cd 0.40 at Re 1e4 and 0.47 at Re 1e5, measured | Cessna CL 0.186 / 0.531, CD 0.043 / 0.060 at 0 / 4° (before 0.184 / 0.529, 0.045 / 0.062), both settle in under 400 iterations. Sphere Re 1e4: Cd 0.111 (pressure 0.031, friction 0.080; before 0.167: 0.043 + 0.124); Re 1e5: 0.058 (before 0.073) | airplane as VM-F32. Sphere: **limit**, and further from the measurement than before: the fully turbulent model keeps the flow attached, so the pressure drag is missing; the friction that came off was an over-read that hid part of that. Round bluff bodies between Re 2,000 and the drag crisis are not predicted | `bench/flowplane.bench.ts`, `bench/flowtunnel.bench.ts` (`TUN_GRID`) |

## Coupled and end to end

| ID | Case | Reference | Result | Run |
| --- | --- | --- | --- | --- |
| VM-C01 | Film from flow: walls held warm return the flow's wall heat | energy balance | within the test's margin | CI `flow-film.test.ts` |
| VM-C02 | Solve together (flow + thermal) on a heated tube | balance | flow wall heat ~14 % above the part's at a 3 K spread | `tests/human/flowcht.mjs` (limit) |
| VM-E01 | Bracket by clicks: volume, static, modal, drawing, assembly, motion | hand formulas | volume to 1e-6; deflection 0.274 mm (beam 0.20 to 0.32); first mode 786 Hz vs beam 835 Hz | `tests/human/big-mech.mjs`, 1.876.0 |
| VM-E02 | Power board in a case with a catalogue fan, flow + thermal | heat balance, fan curve | balance 10.22 of 10.22 W; fan at 22.3 m³/h, 11.5 Pa on its curve | `tests/human/big-box.mjs`, 1.876.0 |
| VM-E03 | Air in a Ø 20 mm channel, 1 l/s | Darcy, mass balance | mass to 2e-7; drop 3.6 Pa vs 2.4 Pa developed flow (short channel, entry) | `tests/human/big-aero.mjs`, 1.876.0 |

## Known limits

- **Drag of streamlined shapes** (wings, fairings, bodies with attached flow): 15 to 50 % high against fully
  turbulent references at 96 cells per chord, more at coarser levels (a level-3 wing read drag several times high).
  The excess is pressure drag from the grid around the surface. Real wings at Reynolds numbers under about 10⁷ also
  run laminar over part of the chord, which the fully turbulent model does not represent, so the gap to a real wing is
  larger still. Use drag of streamlined shapes for comparing variants on the same level, not as an absolute number.
  Lift and its slope are within a few per cent. Work under way: transition model and wall layer
  ([FRS-verification.md](FRS-verification.md), V4 to V6).
- **Blunt shapes** (spheres, cubes, blocks on the ground): drag within 3 % at low Reynolds numbers; at high Reynolds
  numbers the fully turbulent model separates late on round bodies (sphere at Re 1e4 reads 0.16 to 0.24 against 0.40
  measured).
- **Turbulent first wall cells in the buffer layer** (y⁺ 5 to 30): friction up to 8 % high. The y⁺ plot and the
  results note show where.
- **Contact**: separating contact is in static studies of assemblies since 1.891.0 and Coulomb friction since
  1.896.0: parts press on each other, open where pulled apart and slip past μ times the pressure. Stick and slip are
  decided per pair of cells, so the border between a stuck and a slipping zone is as coarse as the cells. A modal
  study takes such a pair as sliding, and a temperature load cannot be used with contact. Where a bar bends away from a support the opening edge is
  found per cell, so a thin part bearing on a small area reads up to 10 % soft at the default passes.
- **Stress at sharp inside corners** grows with every pass; it is a true singularity. The app marks such peaks and
  bases the safety factor on the highest real peak.
- **Thin boards at the default 3 passes** run up to 4 % cool on the hottest part; 6 passes bring it within 3 %.
- **Peak stress at 3 passes in thin plates of an assembly** reads up to 6 % high (aluminium plate of the lap joint
  +5.1 %, VM-S41); displacements are within 1.2 %. 6 passes bring the peaks within 1.4 %.
- **Three passes on stiff, complex parts** can leave displacement 5 % low; the app reports the energy change and says
  when it is above 2 %.
- **Solve together** (flow + thermal): the flow's wall heat is about 14 % above the part's at convergence on small
  temperature spreads.

## Running the checks

```bash
npm run test:unit                                   # every CI case
apt install calculix-ccx gmsh && pip install gmsh   # reference solvers, offline
node bench/run.mjs bench/simval.bench.ts <parts folder> <work folder>
node bench/run.mjs bench/simvalasm.bench.ts <work folder> [case]  # SIMVAL_PASSES=3 SIMVAL_TOL=2 = the app's level
python3 bench/contactref.py <work> && node bench/run.mjs bench/contactcheck.bench.ts <work> "" 3
node bench/run.mjs bench/thval.bench.ts <work folder> [case]
node bench/run.mjs bench/flownaca.bench.ts           # NACA=2412 NACA_A=0,4,8
node bench/run.mjs bench/flowplane.bench.ts          # Cessna 172, PL_A, PL_LEVEL
bench/flowstep-openfoam.sh <work>                    # apt install openfoam
```

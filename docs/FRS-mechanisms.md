# MöbiusCAD Mechanisms, Dynamics, DWG Export and Routing: Functional Requirements Specification

| | |
| --- | --- |
| Document | FRS-MCAD-MECH, Functional Requirements Specification for mechanical mates, dynamics in motion studies, DWG export and routing |
| Version | 0.1 (draft) |
| Date | 2026-12-08 |
| Owner | Andrey Dumchin |
| Product baseline | MöbiusCAD 1.880.0 (parametric parts, assemblies with mates and motion studies, drawings with DXF R12/2000, PDF, SVG and PNG export, structural, thermal and flow analysis) |
| Status | MM1 built in 1.885.0, MM2 in 1.890.0. Open decisions in section 10. |

---

## Contents

1. [Introduction](#1-introduction)
2. [Baseline: what MöbiusCAD already has](#2-baseline-what-möbiuscad-already-has)
3. [Phases and release plan](#3-phases-and-release-plan)
4. [UX principles](#4-ux-principles)
5. [Functional requirements: mechanical mates](#5-functional-requirements-mechanical-mates)
6. [Functional requirements: dynamics in motion studies](#6-functional-requirements-dynamics-in-motion-studies)
7. [Functional requirements: DWG export](#7-functional-requirements-dwg-export)
8. [Functional requirements: routing](#8-functional-requirements-routing)
9. [Non-functional requirements](#9-non-functional-requirements)
10. [Open decisions](#10-open-decisions)
11. [Data model](#11-data-model)
12. [Verification and acceptance](#12-verification-and-acceptance)
13. [Risks](#13-risks)
14. [Appendix A. Error and notice codes](#appendix-a-error-and-notice-codes)
15. [Appendix B. Mapping to existing code](#appendix-b-mapping-to-existing-code)

---

## 1. Introduction

### 1.1 Purpose

This document specifies four pieces engineers expect from a mechanical CAD app and MöbiusCAD does not have yet:

1. **Mechanical mates** that couple motion: rack and pinion, linear coupler, path, universal joint, cam follower and profile centre (test list ids B9 to B14).
2. **Dynamics in motion studies**: components that move because of gravity, springs, dampers, applied forces and contact, with the forces, torques and energies as results (test list id E9).
3. **DWG export** of drawing sheets, beside the DXF export that exists.
4. **Routing**: pipes, tubes and cables laid along a path through an assembly, with bends, fittings, lengths and a bill of materials.

It is the reference for design, implementation, testing and acceptance of these pieces, in the same form as `docs/FRS-structural.md`, `docs/FRS-thermal.md` and `docs/FRS-flow.md`.

### 1.2 Scope

In scope: the four areas above, in assemblies (mates, dynamics, routing) and drawings (DWG).

Out of scope: flexible bodies, finite element results inside a motion study (the structural study can take loads from it later, section 10), hydraulic or electrical circuit simulation, electrical schematics and wire lists from a schematic tool, DWG import, DWG versions other than the one chosen in D-M3, 3D solids in DWG (sheets are 2D), HVAC duct routing (rectangular ducts), automatic routing around obstacles (the engineer draws the path; the app checks it).

### 1.3 Product principle

The engineer picks geometry, the app works out the rest and shows it at once: a mate previews while it is being made, a dynamic study plays as soon as Calculate has frames, a route redraws while its path is edited. Results show how they were made (time step, contact settings) and say when they are not to be trusted (energy drift, a mate that could not hold).

All four are original implementations. Public text names no other product. File formats are named by their own names (DWG, DXF).

### 1.4 Definitions

| Term | Meaning |
| --- | --- |
| Pitch radius | The radius on which a pinion rolls; rack travel per pinion turn = 2π × pitch radius. |
| Path | A curve the app can follow: a 3D sketch, a 2D sketch chain, a curve feature or a chain of model edges. |
| Cam | A chain of faces (or edges seen end on) whose profile drives a follower. |
| Follower | The reference that stays on the cam: a point (vertex), a cylinder (roller) or a plane (flat face). |
| Animation study | The existing motion study: positions come from keys and motors through the mate solver; no masses. |
| Dynamic study | A motion study whose positions come from Newton's laws: masses from the parts' materials, forces from gravity, springs, dampers, forces, motors and contact. |
| Generalised coordinates | The few numbers that say where a mated mechanism is (its free motions); the solver works in them. |
| Route | A part made by the route command inside an assembly: a centreline path, a section (pipe, tube or cable) and fittings. |
| Fitting | A part placed at a route's corner or end: elbow, tee, flange, connector. |

### 1.5 Requirement notation

`FR-<area>-<nnn>` with areas MMT (mechanical mates), DYN (dynamics), DWG, RTE (routing). Priority: **P1** = in the first release of its phase, **P2** = in the phase, **P3** = later. Acceptance tests are `AT-<phase>-<n>` (section 12).

### 1.6 Related documents

- `docs/FRS-modelling.md` FR-MATE-001…011 (mates), FR-FT-122 (motion studies), FR-ASM-028 (Toolbox), section 11 (drawings).
- Mates and motion test list: project files `tests/mates-motion-tests.md` (ids B9 to B14 and E9 are the gaps this document closes).
- Open Design Specification for .dwg files (Open Design Alliance, freely published), the format reference for section 7.

---

## 2. Baseline: what MöbiusCAD already has

| Area | Today (1.880.0) |
| --- | --- |
| Mate solver | `src/asm/solver.ts`: damped minimum-norm Gauss-Newton, six unknowns per floating component, residuals per mate, degrees of freedom from the Jacobian null space. Geometry kinds plane, axis (with radius, circle edge flag) and point. |
| Mechanical mates | Hinge, slot, gear (turn ratio, measured from `Mate.t0`), screw (pitch, turn branch kept by the solver). |
| Motion studies | `src/motion/`: keys on mate values, motors (constant, oscillating, distance, data points, segments, expression), explode, look, pose and camera tracks; frames solved in order through `motionSolve`; trace paths with speed and acceleration plots, mate value plots, proximity, interference over a study, sensors; GIF, WebM and PNG sequence output. No masses, no forces. |
| Mass properties | `src/tools/inertia.ts`, `AsmController.partDensity`, per-body materials: mass, centre of mass and inertia tensor of every component. |
| Collision | `src/asm/clash.ts` (`penetrates`, three-mesh-bvh) for interference and collision drags. |
| Paths | 3D sketches (`Sketch3dFeature`, `solve3d`), curve features, sweeps along `{ sketch } | { helix } | { curve }` with circular profiles, `pathWire` in the kernel. |
| Drawings export | `src/drawing/output.ts`: SVG, DXF R12, DXF 2000 (AC1015, handles, tables, checked with an independent DXF reader), PDF, PNG, print. |
| Toolbox | `src/asm/fasteners.ts`: screws, nuts, washers, pins, keys, bearings, fans. No pipe fittings. |

---

## 3. Phases and release plan

Each slice is one release. The order is the order of value: mates first (smallest, unblocks real mechanisms), then dynamics, then DWG, then routing.

| Phase | Slice | Content | Requirements |
| --- | --- | --- | --- |
| MM1 | 1 | Rack and pinion, linear coupler, universal joint, path mate | FR-MMT-001…004, 010…014 |
| MM2 | 2 | Cam follower, profile centre | FR-MMT-005, 006 |
| DY1 | 3 | Dynamic studies: gravity, springs, dampers, forces and torques, motors as drives, results (position, velocity, acceleration, reaction forces, motor torque and power, energy) | FR-DYN-001…020, 030…036 |
| DY2 | 4 | Contact between components (with restitution and friction), joint friction | FR-DYN-021…025 |
| DW1 | 5 | DWG export of drawing sheets | FR-DWG-001…010 |
| DW2 | 6 | DWG export wherever DXF is exported (sketch, section profile, flat pattern); all sheets in one file as layouts | FR-DWG-011…013 |
| RT1 | 7 | Pipe and tube routes: path, section from a size table, bends, elbows, lengths | FR-RTE-001…015 |
| RT2 | 8 | Cables and harnesses, clips, route BOM and route drawings | FR-RTE-020…030 |

---

## 4. UX principles

1. **Mechanical mates live where the other mates are.** The Mate panel's Mechanical group gains the new types; the mate bar by the cursor offers them only when the picks fit (rack and pinion needs an axis and a straight edge or plane; path needs a point and a path; cam needs a follower and a cam face).
2. **One study, a type switch.** A motion study has a Type: Animation (today's) or Dynamics. Switching keeps the tracks that make sense in both (motors, camera, look) and tells which ones are left out (keys on mate values, poses) with a note in the study panel, never silently.
3. **Calculate, then play.** A dynamic study is computed into frames by Calculate (progress in the status bar, Stop); after a change the results are marked stale, not thrown away.
4. **Forces are drawn where they act.** Springs as coils between their two points, dampers as cylinders, forces as arrows, gravity as one arrow by the view corner; each is clickable to edit.
5. **Numbers where the engineer looks.** Plots on the timeline (as trace paths are today), values at the playhead, CSV export.
6. **Export is one more format.** DWG sits beside DXF in the drawing's File ▸ Export dialog, with the same options.
7. **A route is a part you can open.** Route ▸ Start route makes a route part, opens its 3D path for editing in place, and Exit route puts it back; its length and fittings show in the BOM.
8. Every new string has a Russian entry; every new control has a name, a focus ring, a tooltip and, when disabled, the reason (`data-why`).

---

## 5. Functional requirements: mechanical mates

| Id | Priority | Requirement |
| --- | --- | --- |
| FR-MMT-001 | P1 | **Rack and pinion.** References: the pinion's axis (cylindrical face or circular edge) and the rack's direction (a straight edge, a flat face's in-plane direction picked as an edge, or an axis). Value: pitch radius (mm), or pitch diameter, or travel per turn; default = the picked cylinder's radius. The rack's travel along its direction since the mate was made = −pitch radius × the pinion's turn (Reverse flips the sign). The mate couples motion only: it does not place the pinion against the rack (the engineer mates them in place with other mates). |
| FR-MMT-002 | P1 | **Linear coupler.** References: two directions (edges, axes or face normals), one per component. Ratio r (default 1): b's travel along its direction = r × a's travel along its own, measured from when the mate was made; Reverse flips the sign. |
| FR-MMT-003 | P1 | **Universal joint.** References: the input shaft axis (a) and the output shaft axis (b); the axes meet at the joint centre (the mate makes them meet, at their closest points when made, or at a picked point). The output turns with the input as a Cardan joint: tan θb = tan θa / cos β (β = angle between the shafts), measured from when the mate was made, with the right branch kept through whole turns. Option: joint point (a vertex) instead of the axes' crossing. |
| FR-MMT-004 | P1 | **Path mate.** References: a point on the moving component (vertex, sphere centre or a circle edge's centre) and a path (3D sketch, sketch chain, curve feature or chain of tangent model edges). The point stays on the path. Options: Free (slides along), Distance along path (mm), or Percent along path (0…100 %), each measured from the path's start (Flip = from its end); Orientation: free, or follow the path (a picked axis of the component stays along the path's tangent, a second picked direction keeps its twist (rotation-minimising frame)). A closed path wraps. |
| FR-MMT-005 | P2 | **Cam follower.** References: the cam (a face, or a chain of faces tangent to each other, picked once; the chain is found like fillet tangent propagation) and the follower: a point (knife edge), a cylinder (roller: its axis parallel to the cam's axis of turning, surface tangent to the cam) or a flat face (flat follower: tangent). The follower stays in contact; the cam surface is read exactly from its B-rep (planes, cylinders, B-splines), not from the display mesh. A follower that would leave the cam (beyond its edge) makes the mate red with E-MMT-CAMOFF. |
| FR-MMT-006 | P2 | **Profile centre.** References: two faces (flat, each with an outer loop that is a circle, a rectangle or a regular polygon) or two circle edges. b's profile centre lies on a's, faces coincident or at an offset; Lock rotation keeps the profiles' edges lined up. |
| FR-MMT-007 | P3 | Hinge/slot/gear/screw/rack/coupler/universal joint/path/cam as joints in dynamic studies keep their meaning (section 6, FR-DYN-012). |
| FR-MMT-010 | P1 | Each new mate is in the Mate panel's Mechanical group, with its icon, its tree row icon, and an entry in the mate bar when the picks fit (`mechFits`). |
| FR-MMT-011 | P1 | Each new mate previews while being made: dragging or turning one component in the preview moves the other by the coupling. |
| FR-MMT-012 | P1 | Turn on its mate axis (component panel) and motion study motors drive the new mates: a rotary motor on the pinion moves the rack, a linear motor on a coupled slider moves the other, a motor on a path mate's distance/percent runs the point along the path. |
| FR-MMT-013 | P1 | The new mates count in the degrees of freedom (a rack and pinion removes one), are reported red when they cannot hold, follow renamed faces after a part edit (as other mates do) and are kept in the file (`Mate` fields, section 11); files with them open in older versions as an unknown mate shown red, not a crash. |
| FR-MMT-014 | P1 | Mate value plots (trace path results of a mate) work for the new mates: rack travel, coupler travel, output angle of a universal joint, distance along a path. |

---

## 6. Functional requirements: dynamics in motion studies

### 6.1 Study and set-up

| Id | Priority | Requirement |
| --- | --- | --- |
| FR-DYN-001 | P1 | **Study type.** A motion study has Type Animation (default, today's behaviour) or Dynamics. A new dynamic study takes gravity −Z of the assembly (9.80665 m/s²) and the duration and frame rate of the study. |
| FR-DYN-002 | P1 | **Masses.** Each moving component's mass, centre of mass and inertia tensor come from its part's material (per body where bodies have their own) as Mass properties does; a part without material is refused for the study with E-DYN-NOMASS naming it, unless a mass is typed for it in the study (mass override in kg, inertia then that of the part's volume at uniform density scaled to the mass). Fixed components are ground. |
| FR-DYN-003 | P1 | **Joints from mates.** The mates are the joints: every unsuppressed mate is kept exactly (to the solver tolerance) at every step. Limit mates act as one-sided stops (FR-DYN-013). |
| FR-DYN-004 | P1 | **Gravity.** Magnitude and direction (an axis ±X/±Y/±Z or a picked face normal or edge); can be turned off. |
| FR-DYN-005 | P1 | **Springs.** Between two points (vertices, circle centres or a picked point on a face) on two components, or one component and ground: linear (stiffness k N/mm, free length mm (default = the distance when made), preload) or torsional on a hinge/concentric mate (k N·mm/deg, free angle). Optional damping in the same item. Drawn as a coil that follows the points. |
| FR-DYN-006 | P1 | **Dampers.** As springs, with c N·s/mm (linear) or N·mm·s/deg (torsional). |
| FR-DYN-007 | P1 | **Forces and torques.** On a component at a point (face picked: its centre, or a picked point), direction (axis, face normal or edge; fixed in space or moving with the component), magnitude constant or a function of time: same profiles as motors (constant, data points, segments, expression in t). Action only or action and reaction (between two components). |
| FR-DYN-008 | P1 | **Motors as drives.** A motor in a dynamic study prescribes the motion it gives in an animation (constant speed, oscillation, distance, points, segments, expression); the solver reports the torque or force and power it takes (FR-DYN-033). A motor can instead be a torque/force motor (magnitude profile), which the motion then follows. |
| FR-DYN-009 | P1 | **Initial conditions.** Start at the assembly's current pose (or the study's time-zero pose); optional initial speed on a mate (mm/s or deg/s). |
| FR-DYN-010 | P2 | Bushings: six-component spring-damper between two components. |
| FR-DYN-011 | P2 | Gravity, springs, dampers, forces, contacts are timeline rows (kind `dyn`) with on/off, editable from the timeline and from their mark in the view. |
| FR-DYN-012 | P1 | Mechanical mates (gear, screw, rack and pinion, coupler, universal joint, path, cam) transmit force: the solver uses their constraint equations, so a torque on a gear turns the other wheel with the ratio's force. |
| FR-DYN-013 | P1 | Limit distance and limit angle mates are stops: free inside their range, a contact with restitution (default 0) at its ends. |

### 6.2 Contact (DY2)

| Id | Priority | Requirement |
| --- | --- | --- |
| FR-DYN-021 | P1 | **Contact sets.** Contact between picked components (or all moving components with each other and with ground parts): their solids may not pass into each other. Detection on the display meshes refined to the study's contact accuracy (`clash.ts` BVH), response as impulses with restitution e (0…1) and Coulomb friction (static μs, dynamic μk). |
| FR-DYN-022 | P1 | Material pairs: default e and μ from a small table (steel-steel, steel-aluminium, steel-plastic, rubber-steel) with sources, editable per contact set. |
| FR-DYN-023 | P2 | Resting contact: a body at rest on another stays at rest (no jitter beyond 0.01 mm). |
| FR-DYN-024 | P2 | Joint friction on hinge/concentric/slot mates: μ and the joint's radius give a friction torque from the joint's reaction force. |
| FR-DYN-025 | P2 | Contact forces as results: per contact set, magnitude over time, and marks where contact happens at the playhead. |

### 6.3 Solving

| Id | Priority | Requirement |
| --- | --- | --- |
| FR-DYN-030 | P1 | **Calculate** computes the study from 0 to its duration into frames at its frame rate (positions of every component). The integrator chooses its own steps (variable step with error control, smaller around contacts), never fewer than the frames. Progress in the status bar with Stop; a stopped run keeps the frames computed so far. |
| FR-DYN-031 | P1 | Solving stays inside the browser on the study worker thread; the page stays responsive. |
| FR-DYN-032 | P1 | A study whose set-up changes after Calculate shows its results as out of date (note and Calculate highlighted) until calculated again; playback still works on the old frames. |
| FR-DYN-033 | P1 | **Results** (Results ▸ Plot), against time, with CSV: trace path results (position, speed, acceleration, angle, angular speed: exist), and new: reaction force and moment of a mate (in the first reference's component axes or world), motor torque/force and power, spring and damper force and length, applied force, kinetic, potential and spring energy of the study, contact force (DY2). |
| FR-DYN-034 | P1 | **Accuracy shown.** The study panel shows the time step used (smallest, mean), the largest mate error over the run, and, for a study with no damping, friction, contact or motor, the drift of total energy as a % of the largest kinetic energy; a drift over 1 % warns. |
| FR-DYN-035 | P1 | Sensors (exist) work on the new results (motor torque over a limit stops playback there). |
| FR-DYN-036 | P2 | Results kept with the assembly (as analysis results are, `.mcadres`), keyed by the study's set-up. |

---

## 7. Functional requirements: DWG export

| Id | Priority | Requirement |
| --- | --- | --- |
| FR-DWG-001 | P1 | Drawing ▸ File ▸ Export… offers **DWG (this sheet)**: the sheet written as a DWG file of the version decided in D-M3 (recommended R2000, "AC1015", read by every current CAD app that reads DWG). |
| FR-DWG-002 | P1 | Content equals the DXF 2000 export of the same sheet: lines, arcs, circles, polylines, text (with rotation and height), filled areas (shaded views, arrowheads) and images skipped as in DXF; same layers, colours, linetypes (CONTINUOUS, HIDDEN, CENTER, PHANTOM) and coordinates in mm (paper space units 1:1). |
| FR-DWG-003 | P1 | Text in any language: Cyrillic and other non-Latin text is written so that a DWG reader shows it (`\U+XXXX` escapes in the R2000 code page, as the DXF writer does), checked on a sheet whose title block is in Russian. |
| FR-DWG-004 | P1 | The file is valid: an independent DWG reader (LibreDWG `dwgread`, used offline in tests only, never shipped) reads it with no errors, its entity count and coordinates match the DXF of the sheet. |
| FR-DWG-005 | P1 | The writer is written from the published format specification under the app's licence; no third-party DWG library is shipped (D-M4). |
| FR-DWG-006 | P2 | Header variables: units mm (INSUNITS 4), limits = the sheet, drawing extents set, created/updated date, the file's title (document name) in the drawing properties. |
| FR-DWG-010 | P1 | The vault's release outputs (`src/pdm/outputs.ts`) can produce a DWG of a drawing beside its PDF (setting, off by default). |

Built as (DW1, 1.901.0): `src/drawing/dwg.ts` writes R2000 (AC1015) from the published format description. Coordinates are kept as full doubles, so they are finer than the DXF's three decimals (AT-DW1-2 compares within the DXF's rounding). Not written: the second header and the preview picture (readers accept a file without them), and the document title (R2000 has no drawing properties section; FR-DWG-006 otherwise done). A failed export shows the usual "Export failed" message. Limits until DW2: one sheet per file, dimensions as lines and text, images and shaded faces skipped. Checked offline with LibreDWG (`bench/dwgcheck.py`) and a second reader (LibreCAD); neither is shipped.
| FR-DWG-011 | P2 | DWG wherever DXF is offered: sketch ▸ Export, section profile export, sheet metal flat pattern. |
| FR-DWG-012 | P2 | **All sheets** in one DWG, one paper space layout per sheet, named as the sheets. |
| FR-DWG-013 | P3 | Dimensions as DWG dimension entities (associative to nothing, but editable as dimensions in other CAD apps) instead of exploded lines and text. |

Built as (DW2, 1.905.0): FR-DWG-011 for the section's cut profile (Section ▸ Cut profile ▸ DWG) and the sheet metal flat pattern (Flat pattern DWG, Export DWG in the Flat-Pattern panel): `entitiesDwg` writes the same lines, arcs, circles and polylines on the same layers as the DXF. Sketches have no DXF export (only import), so there is no sketch DWG either. FR-DWG-012: Export ▸ DWG (all sheets), `sheetsDwg`: a paper space layout per sheet in sheet order, names made valid and different (`layoutNames`); model space also holds the sheet that was open, and stays the active tab, since some readers show only it. No viewports are written. Vault release outputs stay one DWG per sheet. **Not built: FR-DWG-013** (P3): sheet primitives carry no dimension meaning by the time they are exported, and each DWG dimension needs its own anonymous block; dimensions stay lines and text.

---

## 8. Functional requirements: routing

### 8.1 Pipes and tubes (RT1)

| Id | Priority | Requirement |
| --- | --- | --- |
| FR-RTE-001 | P1 | **Start route** (Assembly tab ▸ Route ▾ ▸ Pipe / Tube) on a start reference: a round hole's or a cylinder's end (the route starts on its axis, along it, out of the part), a circle edge, or a vertex. It makes a route part (a component that is a part document with a `route` feature) and opens its path for editing. |
| FR-RTE-002 | P1 | **Path.** A 3D sketch in the route part, in assembly coordinates: lines (orthogonal by default, snapping to the world axes and to other components' circle centres and axes, as the 3D sketch does today), with an end on another connection point (a hole, a fitting's port) joining it there. Corners get the bend radius automatically (sketch fillets with the route's radius, kept as one relation per corner). |
| FR-RTE-003 | P1 | **Section.** From a size table: pipes (nominal size, outer diameter and wall per a published standard series, D-M6), tubes (outer diameter × wall), or typed OD and wall. Material from the material library (default the table's). |
| FR-RTE-004 | P1 | **Bends.** Pipe routes: elbows at corners (fitting parts from the routing library, radius per its standard, D-M6) or bent pipe (radius = factor × OD, default 3 × OD for pipe, 2 × OD for tube; minimum radius from the table; a smaller sketch fillet is refused with E-RTE-RADIUS). Tube routes: bent. |
| FR-RTE-005 | P1 | **Solid.** The route part's body = the section swept along the path (existing circular sweep), hollow (OD/ID), with straight pipes and elbows as separate bodies when elbows are used (so the BOM can count them). |
| FR-RTE-006 | P1 | **Ends.** At each end: open, a flange (from the library, optional) or a fitting that matches the size; tees where two routes meet on a straight (RT1 P2). |
| FR-RTE-007 | P1 | **Associative.** The route's ends follow the references they start/end on: moving a component (drag, mate, motion frame not included) updates the path's end segment (its fixed points follow) and the route rebuilds. A reference that is gone leaves the end where it was and marks the route red with E-RTE-LOST. |
| FR-RTE-008 | P1 | **Lengths.** Each route reports centreline length, straight pipe pieces (cut lengths, between elbows), bend count and angles; shown in the route panel and as a cut list (as weldments' cut list) with CSV. |
| FR-RTE-009 | P1 | **BOM.** The assembly BOM lists pipe by size and total length (one row per size, "Pipe 33.7 × 3.2, 1 240 mm") and fittings by type and size. |
| FR-RTE-010 | P2 | **Clearance check.** A route that passes through another component (interference of its solid with the others) is marked, with the spots shown (existing `Assembler.interference`). |
| FR-RTE-011 | P2 | Slope: a pipe route can be given a fall (‰ or °) on its horizontal runs. |
| FR-RTE-012 | P2 | Edit route from the tree reopens its path; Delete route removes the part and its fittings. |
| FR-RTE-013 | P2 | Flexible tube (hose): a spline path with a minimum bend radius check (warns where the curvature radius is below it). |
| FR-RTE-014 | P3 | Spool drawings: a drawing of a route with its cut list and bend table. |
| FR-RTE-015 | P1 | Route parts save with the assembly as other parts do (embedded, or as files beside a referenced assembly) and open in older versions as plain parts (their 3D sketch and sweep features). |

Built as (RT1, 1.909.0): a route is a part document (3D sketch `Path1` with corner fillets + a `route` feature) placed fixed at the assembly's origin; `src/route/` holds the size tables with their sources (`sizes.ts`), the pure path, length and cut list code (`route.ts`, `asmRoute.ts`) and the panel (`panel.ts`). The path is laid automatically between the two ends (out of each end along its axis, then along X, Y, Z) and can be edited as a 3D sketch (Edit path). Differences from the rows above: FR-RTE-001 picks both ends before the part is made; FR-RTE-004 elbows are bodies of the route part, not library parts, and the minimum radius of a tube or a typed size is one outer diameter (an app rule, not a standard's); FR-RTE-015 older versions do not know the `route` feature and cannot build such a part. Not built: FR-RTE-006 flanges, fittings and tees (ends are open), FR-RTE-010 clearance check, FR-RTE-011 slope, FR-RTE-013 hose, FR-RTE-014 spool drawings; motion study frames do not move routes; a drawing's BOM table lists a route as a plain part.

### 8.2 Cables and harnesses (RT2)

| Id | Priority | Requirement |
| --- | --- | --- |
| FR-RTE-020 | P1 | **Cable route** from a connection point to one or more others (a hole, a vertex, a connector's port): a spline path (smooth), with a typed or library cable diameter and minimum bend radius (warns below it). |
| FR-RTE-021 | P1 | **Clips.** Pick a hole or a face point to put a clip (a small library part); the path goes through its centre along its axis. |
| FR-RTE-022 | P1 | **Harness.** Several cables share a path segment: the bundle's diameter = the packing of the cables' circles (smallest enclosing circle of a hexagonal packing, from a table up to 61 cables, computed above). |
| FR-RTE-023 | P1 | **Cable lengths** with a service allowance (% or mm per end) in the route panel and a cut list / CSV. |
| FR-RTE-024 | P2 | Cable data (name, colour, conductors, from/to) typed in a table; the colour shows on the cable. |
| FR-RTE-030 | P2 | Route BOM in drawings: a table annotation of route lengths and fittings (as the cut list table). |

Built as (RT2, 1.910.0): a cable route is the same kind of part as a pipe (`route` feature with `kind` "cable", `cables` rows, `minBend`, `allow`, `via` = the clips it passes); the path is one 3D sketch spline. `src/route/cable.ts` holds the bundle packing, the path rule, lengths and the cut list, `asmCable.ts` the panel's draft, `cablePanel.ts` the panel. Path rule: between each pair of fixed points (end, clip middles, end) one cubic piece that leaves along the first's direction and arrives along the second's; of a fixed set of handle lengths the pair with the largest smallest radius is taken. A clip is a generated block part with an opening for the bundle, placed as a fixed component. Limits: one start and one end per route (no branches); clips do not follow the face they were put on; a bundle of mixed diameters is an estimate (marked ≈); the path is not optimised for bend radius beyond the rule above; a bend under the typed or default (6 × diameter) radius warns and is marked, a bend tighter than the cable's own radius is refused. Not built: FR-RTE-024 (cable data and colours), FR-RTE-030 (route table on drawings), a cable library, connector ports.

---

## 9. Non-functional requirements

| Id | Requirement |
| --- | --- |
| NFR-MECH-001 | Mates: a solve with the new mates in an assembly of 50 components takes no longer than 1.5 × the same assembly without them (the mate solver's own timing, packaged app). |
| NFR-MECH-002 | Dynamics: a 4-bar linkage or slider-crank (4 moving bodies), 2 s at 60 fps, calculates in under 3 s on the reference desktop (i7-4770, Chrome); a 20-body study in under 30 s. |
| NFR-MECH-003 | Dynamics never freezes the page: the solve runs in a worker, progress at least every 250 ms. |
| NFR-MECH-004 | DWG: a sheet with 20,000 primitives writes in under 1 s. |
| NFR-MECH-005 | Routing: a route of 20 segments rebuilds in under 2 s (the sweep is the cost). |
| NFR-MECH-006 | Every new UI string in English and Russian; the smoke test's English-left check passes. |
| NFR-MECH-007 | Accessibility as the rest of the app (axe checks in the smoke test pass on the new panels). |

---

## 10. Open decisions

| Id | Question | Recommendation |
| --- | --- | --- |
| D-M1 | Dynamics formulation: maximal coordinates (six per body, mates as constraint forces with stabilisation) or the mate solver's projection (step freely, then project positions and velocities onto the mates)? | Generalised coordinates from the mate solver: positions are projected with the existing solver (`solve`) at each step, velocities onto the null space of its Jacobian, accelerations from the mass matrix reduced onto that null space (Lagrange in the solver's own free directions). Reuses everything mates already do and keeps mates exact; reaction forces come from the multipliers. |
| D-M2 | Integrator | Variable-step RK45 (Dormand-Prince) on the reduced coordinates for smooth motion, falling back to semi-implicit Euler with small steps around impacts; energy checked on the conservative reference cases. |
| D-M3 | DWG version | R2000 (AC1015): oldest version every current reader opens, the format the DXF 2000 export already mirrors, no compression (R2004+ needs LZ77 sections and encrypted headers). |
| D-M4 | DWG writer | Own writer from the Open Design Specification (MIT, like the rest). LibreDWG is GPL-3 and cannot ship in an MIT app; it is used only offline to check files, as CalculiX checks the structural solver. |
| D-M5 | Routing parts in the file | A route is an ordinary part document with a new `route` feature that owns a 3D sketch path and sweeps; elbows and clips are library parts like Toolbox fasteners (`route:<kind>:<size>` ids), so the assembly needs no new kind of component. |
| D-M6 | Pipe and fitting data | Only dimensions from published standards with a cited source per row (as the materials and fans libraries): steel pipe outer diameters and walls (EN 10220 / ISO 4200 series 1), butt-weld elbows 90°/45° (EN 10253 type 3D / 5D radii by nominal size), copper tube EN 1057; rows without a source are not added. |
| D-M7 | Motion study results into structural studies (loads at a frame) | Later (P3); not in these phases. |

---

## 11. Data model

```ts
// src/asm/types.ts (additions)
type MateType = … | "rack" | "coupler" | "ujoint" | "path" | "cam" | "pcentre";
interface Mate {
  // rack: ratio = pitch radius (mm); coupler: ratio = travel of b per travel of a; t0 as gear/screw
  // path: path = the curve; at = "free" | "dist" | "pct" (value mm or %); follow = component axis kept tangent
  path?: PathRef;            // { sketch3d } | { sketch, ents } | { curve } | { edges: EdgeRef[] } of a component
  at?: "free" | "dist" | "pct";
  follow?: MateRef;
  // cam: a = cam face (chain found from it), b = follower; c = cam turning axis (optional)
  chain?: string[];          // cam face names, kept so a renamed face is followed
  // universal joint: centre (optional vertex)
  centre?: MateRef;
}

// src/motion/types.ts (additions)
interface MotionStudy {
  type?: "animation" | "dynamics";
  dyn?: DynSetup;
}
interface DynSetup {
  gravity: { on: boolean; g: number; dir: V3 };           // mm/s², unit vector
  items: DynItem[];                                        // springs, dampers, forces, contacts, bushings
  masses?: Record<string, { kg: number }>;                 // per component override
  init?: Record<string, number>;                           // mate id → initial speed (mm/s or rad/s)
  tol?: number;                                            // integrator relative tolerance, default 1e-6
}
type DynItem =
  | { id; kind: "spring" | "damper"; a: PointRef; b: PointRef | null; k?: number; c?: number; free?: number; off?: boolean }
  | { id; kind: "tspring" | "tdamper"; mate: string; k?: number; c?: number; free?: number; off?: boolean }
  | { id; kind: "force" | "torque"; comp: string; p: V3; dir: V3; moving: boolean; reaction?: string; profile: Profile; off?: boolean }
  | { id; kind: "contact"; comps: string[] | "all"; e: number; mus: number; muk: number; off?: boolean };

// drawings: no data change (DWG is an export).

// src/model/types.ts (additions): RouteFeature
interface RouteFeature {
  id; type: "route"; name;
  kind: "pipe" | "tube" | "cable" | "hose";
  path: string;               // the route part's sketch3d id
  size: { od: number; wall?: number; std?: string; nps?: string };
  bend: { mode: "elbow" | "bent"; r?: number; factor?: number };
  ends: [RouteEnd, RouteEnd];
  material?: MatRef;
  cables?: CableRow[];        // RT2
}
```

Migration: all new fields are optional; a file without them behaves as today. An older version that meets an unknown mate type shows it red (`bad`), an unknown study type as an animation, and a `route` feature as an unknown feature (its sketch stays).

---

## 12. Verification and acceptance

### 12.1 Test levels

1. **Unit tests** (`tests/unit/*.test.ts`, node): each reference case below on the solver or writer directly, with the pass number.
2. **Smoke** (`tests/smoke.mjs`, one block per slice in the shortest shard): the commands exist, a small case solves, the result is in range, the Russian UI has no English left.
3. **Hands-on** (`tests/human/*.mjs`, real clicks on the packaged app, screenshot per step, report in project files): one script per slice, listed per phase below.
4. **Offline reference checks** (benches, not shipped): LibreDWG `dwgread` on DWG output.

### 12.2 Reference cases and pass numbers (set before coding)

**MM1, mechanical mates**

| Test | Case | Pass |
| --- | --- | --- |
| AT-MM1-1 | Rack and pinion, pitch radius 20 mm: pinion turned 90°, 360°, −1000° | rack travel = −r·θ within 1e-3 mm (31.416, 125.664, −349.066 mm) |
| AT-MM1-2 | Rack and pinion on a hinged pinion and a slot-held rack | assembly DOF = 1 (from the solver) |
| AT-MM1-3 | Linear coupler ratio 2.5, a moved 12 mm, then −40 mm | b moved 30 and −100 mm within 1e-3 mm; Reverse gives −30 |
| AT-MM1-4 | Universal joint, β = 30°, input at 0°, 45°, 90°, 135°, 400° | output = atan2(sin θa, cos θa·cos β) unwrapped: 0°, 49.107°, 90°, 130.893°, 404.095° (one whole turn + 44.095°), within 0.01° |
| AT-MM1-5 | Universal joint, β = 0 | output = input within 0.01° |
| AT-MM1-6 | Path mate on a helix (r 50, pitch 20, 3 turns): point free, dragged | point within 1e-3 mm of the helix at every drag step |
| AT-MM1-7 | Path mate, Percent along 0, 25, 50, 100 % on that helix (length 3·√((2π·50)² + 20²) = 944.39 mm) | arc length from the start within 0.1 % of the asked share |
| AT-MM1-8 | Path mate with Follow path on a quarter circle R 100: the component's X axis along the tangent at 50 % | angle to the tangent within 0.05° |
| AT-MM1-9 | A motor (constant 60 rpm, 2 s) on the pinion of AT-MM1-2 | rack position plot = −r·2π·t within 1e-3 mm at every frame |
| AT-MM1-10 | Save, reopen, solve again | same positions bit for bit; mates listed with their icons |

**MM2**

| Test | Case | Pass |
| --- | --- | --- |
| AT-MM2-1 | Eccentric circular cam (disc R 30, offset e 10) turning about its hinge, knife-edge follower on a slot along a line through the turning axis | lift s(θ) = e·cos θ + √(R² − e²·sin² θ) within 0.01 mm at 36 angles |
| AT-MM2-2 | Same cam, roller follower r 8 | s(θ) = e·cos θ + √((R + r)² − e²·sin² θ) within 0.01 mm |
| AT-MM2-3 | Same cam, flat-faced follower square to the slot | s(θ) = e·cos θ + R within 0.01 mm |
| AT-MM2-4 | B-spline cam (extruded spline profile, 12 points): follower lift against the profile's exact polar radius | within 0.02 mm |
| AT-MM2-5 | Profile centre of a 40 × 20 rectangle face on a 60 × 30 one, then of two circle edges | centres coincide within 1e-3 mm; Lock rotation keeps edges parallel within 0.01° |

**DY1, dynamics**

| Test | Case | Pass |
| --- | --- | --- |
| AT-DY1-1 | Physical pendulum: uniform steel bar 300 × 20 × 10 mm hinged 10 mm from one end (pivot on its axis), released at 5° | period vs T = 2π√(I_p / (m·g·d)) (I_p about the pivot from the bar's exact inertia, d pivot to centre of mass) within 0.5 % |
| AT-DY1-2 | Same, released at 90° | period vs the large-amplitude series T·(1 + θ²/16 + 11θ⁴/3072 + 173θ⁶/737280 + …) (≈ 1.1803·T at 90°) within 0.5 % |
| AT-DY1-3 | Same at 90°, no damping, 10 periods | total energy drift < 0.5 % of the largest kinetic energy; hinge reaction at the bottom = m·g + m·ω²·d within 1 % |
| AT-DY1-4 | Block 1 kg (typed mass) on a slot/coincident rail along X, spring k = 1 N/mm to ground, pulled 10 mm | frequency √(k/m)/2π = 5.033 Hz within 0.5 %; amplitude 10 mm held within 0.5 % over 5 cycles |
| AT-DY1-5 | Same with damper c giving ζ = 0.1 (c = 2ζ√(k·m) = 6.325 N·s/m = 0.006325 N·s/mm) | ratio of successive peaks exp(−2πζ/√(1−ζ²)) = 0.5313 within 2 % |
| AT-DY1-6 | Slider-crank (crank 50, rod 150), crank by a 60 rpm motor, constant 100 N force on the slider against its motion, masses typed tiny (0.001 kg) | motor torque = F·ds/dθ (exact slider-crank relation) within 1 % at 36 crank angles |
| AT-DY1-7 | Free body falling under gravity 0.5 s from rest (no mates, not fixed) | drop ½gt² = 1225.83 mm within 0.1 % |
| AT-DY1-8 | Gear pair (ratio 2) with a torque 1 N·m on the input, output inertia only | input angular acceleration = T / (I_in + 4·I_out) within 0.5 % |
| AT-DY1-9 | Change the spring stiffness after Calculate | results marked out of date; Calculate again matches the new frequency |
| AT-DY1-10 | Study type switched Animation → Dynamics → Animation | tracks kept, note lists the ones dynamics ignores; animation plays as before |

**DY2**

| Test | Case | Pass |
| --- | --- | --- |
| AT-DY2-1 | Steel ball (Ø 20) dropped 100 mm onto a fixed plate, e = 0.5 | first impact time √(2h/g) = 0.14278 s within 0.5 %; rebound height 25 mm within 3 % |
| AT-DY2-2 | Block on a 30° incline, μs = 0.7 | stays put (moves < 0.01 mm in 1 s) |
| AT-DY2-3 | Same, μk = 0.2, μs = 0.25 | slides with a = g(sin 30° − μk cos 30°) = 3.205 m/s² within 2 % |
| AT-DY2-4 | Limit distance stop with e = 0: slider hits the end and stays | no penetration beyond 0.01 mm, speed 0 within one step |
| AT-DY2-4b | Hinged arm against a limit angle stop, e = 0 | stops dead at the limit |
| AT-DY2-5 | Hinged arm against a limit angle stop, e = 0.5 (built in place of a 4-bar: the same joint rows plus a stop, and a case whose answer is known) | comes back at half the speed; hinge error under 1e-3 mm |
| AT-DY2-6 | Hinged arm swinging into a block through contact, e = 0.5 | bounces back; hinge error under 1e-3 mm |
| AT-DY2-7 | Flat block 100 × 20 × 20 dropped 40 mm flush onto a like block (edges lined up), e = 0 and 0.6 | rests flat at the top face, carries its weight, rebound 14.4 mm, under 5 s |

Built as in 1.898.0. Not built: joint friction (FR-DYN-024). The material pairs of FR-DYN-022 (steel, aluminium, copper, oiled steel, PTFE, rubber) are typical textbook values, not measured ones; the panel says so and takes typed values.

**DW1, DWG**

| Test | Case | Pass |
| --- | --- | --- |
| AT-DW1-1 | Sheet with lines, arcs, circles, polylines, text, a section view (hatch) and dimensions | `dwgread` reads it with no error; entity counts by type equal the DXF 2000 export's |
| AT-DW1-2 | Same | every entity's coordinates equal the DXF's within 1e-9 mm; layers, colours and linetypes equal |
| AT-DW1-3 | Russian title block | the strings read back by `dwgread` equal the sheet's (after `\U+` decoding) |
| AT-DW1-4 | Empty sheet (frame and title block only) and a sheet with 20,000 primitives | both read back; the large one written in under 1 s |
| AT-DW1-5 | File ▸ Export ▸ DWG in the app (hands-on) | a `.dwg` file is downloaded; the export dialog names DWG; Russian UI has no English left |
| AT-DW2-1 | Three sheets (one with a Russian name, one empty) written as one file | a layout per sheet; each layout's entities equal that sheet's DXF 2000 export; model space holds the sheet that was open |
| AT-DW2-2 | Sheet names that repeat, are empty, hold characters a layout may not, or are "Model" | layout names valid, different from each other and from Model |
| AT-DW2-3 | A flat drawing with lines, arcs (one given with a negative angle, one a full turn), a circle and a polyline on two layers | read back with those entities on those layers; an arc stays an arc; angles within one turn |
| AT-DW2-4 | In the app (hands-on): DWG (all sheets) of a two-sheet drawing, Flat pattern DWG of a bent part, Cut profile ▸ DWG | files read by `dwgread` with no error; two layouts under the sheets' names; outline and bend line on their layers; the cut curves |

**RT1, routing**

| Test | Case | Pass |
| --- | --- | --- |
| AT-RT1-1 | Pipe route L-shape, legs 400 and 300 mm along the centreline corners, OD 33.7 × 3.2, bent R = 3·OD | centreline length 400 + 300 − 2R + πR/2 = 656.61 mm within 0.01 mm |
| AT-RT1-2 | Same | solid volume = π/4·(OD² − ID²)·L within 1e-4 relative |
| AT-RT1-3 | Same with elbows | 2 straight pieces of 400 − R_e and 300 − R_e, 1 elbow 90° in the BOM, cut list totals equal |
| AT-RT1-4 | Move the component the route starts on by 50 mm along the first leg | the first leg is 50 mm shorter/longer, the route rebuilt, no other change |
| AT-RT1-5 | Bend radius below the table's minimum | refused with E-RTE-RADIUS |
| AT-RT1-6 | Save, reopen | route part and lengths equal |

**RT2**

| Test | Case | Pass |
| --- | --- | --- |
| AT-RT2-1 | Cable through 2 clips between two holes | path passes through each clip centre within 1e-3 mm along its axis; length reported = the spline's arc length within 0.1 mm |
| AT-RT2-2 | Bundle of 7 equal cables Ø 4 | bundle Ø 12 (hexagonal packing) within 1e-6 |
| AT-RT2-3 | Bend tighter than the cable's minimum | warned, place shown |

### 12.3 Hands-on scripts

| Phase | Script | What it does by real clicks |
| --- | --- | --- |
| MM1 | `tests/human/mechmates.mjs` | Builds a pinion, a rack, two shafts with a yoke and a helix path part by the UI; makes each new mate from the Mate panel; turns, drags and motors them; reads positions from the screen and `__sv` |
| MM2 | `tests/human/cam.mjs` | Cam disc and slot follower, three follower kinds, plot of the lift |
| DY1 | `tests/human/dynamics.mjs` | Pendulum, spring-mass, slider-crank studies; Calculate; plots and CSV |
| DY2 | `tests/human/dyncontact.mjs` | Two blocks by the UI, one dropped onto the other through a Contact item: friction refused above static, material pairs, rest, contact force, bounce with impacts counted, Russian |
| DW1 | `tests/human/dwg.mjs` | Drawing of a part, Export ▸ DWG, checks the file with `dwgread` when present |
| DW2 | `tests/human/dwg.mjs` (DW-4), `dwg2.mjs` | A second sheet, DWG (all sheets); a bent sheet metal part: Flat pattern DWG, Export DWG in the panel, Cut profile ▸ DWG |
| RT1 | `tests/human/route.mjs` | Two plates with holes, Start route, path, bends, elbows, BOM |
| RT2 | `tests/human/cable.mjs` | Cable with clips and a bundle |

---

## 13. Risks

| Risk | Mitigation |
| --- | --- |
| The projection integrator drifts or stalls where the mechanism locks (toggle positions of a slider-crank) | Reference cases include the toggle; at a lock the solver halves the step and reports E-DYN-LOCK with the time if it cannot pass. |
| Contact by meshes is slow on large parts | Broad phase by boxes, BVH narrow phase only for pairs in contact sets; contact accuracy setting; DY2 is its own slice. |
| DWG readers differ in what they accept | Check with LibreDWG offline on every case; Andrey checks one file in a commercial reader on his desktop before DW1 ships. |
| Pipe/fitting dimensions wrong | Only rows with a cited standard (D-M6); unit test checks every row against the table text kept in the repo. |
| Path mate on a model edge chain that changes after a part edit | Edges kept by face-name pairs as other edge references are; a lost chain = red mate. |

---

## Appendix A. Error and notice codes

| Code | Meaning |
| --- | --- |
| E-MMT-RACKDIR | Rack and pinion: the rack direction is not square to the pinion axis. |
| E-MMT-UJOINT | Universal joint: the shafts do not meet (closest distance over 1e-3 × size) and no centre was picked. |
| E-MMT-PATH | Path mate: the path is missing or not one chain. |
| E-MMT-CAMOFF | Cam: the follower would leave the cam surface. |
| E-MMT-PROFILE | Profile centre: a picked face's outline is not a circle, rectangle or regular polygon. |
| E-DYN-NOMASS | Dynamics: a moving component has no material and no typed mass. |
| E-DYN-LOCK | Dynamics: the mechanism locked at time t (the mates could not be kept). |
| E-DYN-STALE | Dynamics: results are from an older set-up. |
| E-DYN-DRIFT | Dynamics: energy drift over 1 %. |
| E-DWG-WRITE | DWG: the sheet could not be written (entity named). |
| E-RTE-RADIUS | Routing: bend radius below the minimum for the size. |
| E-RTE-LOST | Routing: a start or end reference is gone. |
| E-RTE-SIZE | Routing: no size in the table fits the picked hole. |

## Appendix B. Mapping to existing code

| Area | Where |
| --- | --- |
| New mates | `src/asm/solver.ts` `residuals` (new cases), `mateDefaults`, `typesFor`; `src/asm/types.ts`; `src/asm/controller.ts` `MECH_TYPES`, `mechFits`, `MATE_ICON`, `renderMatePanel`, `dragAxis`; motors in `src/motion/evaluate.ts` `motorAmount` / `axisLock` |
| Path geometry | kernel `pathWire` samples (3D sketch, curve, edges) sent to the controller like face geometry (`learn`) |
| Dynamics | new `src/motion/dynamics.ts` (pure: reduced mass matrix, integrator, results), `src/motion/dyn.worker.ts`; manager `ensure` takes frames from it for dynamic studies; mass properties from `src/tools/inertia.ts` |
| Contact | `src/asm/clash.ts` BVH queries; `three-mesh-bvh` `closestPointToGeometry` |
| DWG | new `src/drawing/dwg.ts` (bit writer, sections, objects), export in `src/drawing/workspace.ts` `exportAs("dwg")` |
| Routing | new `src/route/` (size tables, route feature UI), kernel sweep of circular sections along `{ sketch3d }` paths (exists), Toolbox-like library parts for elbows and clips (`src/asm/fasteners.ts` pattern) |

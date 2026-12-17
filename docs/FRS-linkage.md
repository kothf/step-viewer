# MöbiusCAD Linkage Synthesis: Functional Requirements Specification

| | |
| --- | --- |
| Document | FRS-MCAD-LINK, Functional Requirements Specification for designing a four-bar linkage from the path it should follow |
| Version | 0.1 (draft) |
| Date | 2026-12-16 |
| Owner | Andrey Dumchin |
| Product baseline | MöbiusCAD 1.999.0 (assemblies with mates, motors and motion studies with trace paths, macro API that builds parts and assemblies) |
| Status | LS1 to LS3 built (1.1001.0 to 1.1005.0); LS4 in progress. |

---

## 1. Introduction

### 1.1 Purpose

An engineer often knows the path a point must follow (a gripper lifting a part, a feeder pushing along a line, a walking foot) and wants a mechanism that makes it. This document specifies **path synthesis of a planar four-bar linkage**: the engineer gives the path as points, the app finds a four-bar whose coupler point passes through them, shows how close it comes and builds it as an assembly with a motor and a trace, ready for a motion study.

### 1.2 Scope

In scope: planar four-bar linkages (crank, coupler, rocker, ground) driven by a crank that turns all the way round, a coupler point on the coupler, paths given as points (typed, clicked, a preset), open and closed paths, free timing (the app chooses at which crank angle each point is passed), the result as an assembly of four parts with hinge mates, a motor and a trace path.

Out of scope for now: six-bar linkages, function generation (matching input to output angles), spatial linkages, links sized for strength (the structural study does that), cams (built in 1.890.0).

### 1.3 Product principle

Give the path, get a working mechanism. The app says how far the curve passes from each point, whether the crank turns fully, and the worst transmission angle, before anything is built. Every number is shown in the document units. Public text names no other product.

### 1.4 Definitions

- **Ground pivots** A0 (crank) and B0 (rocker). **Crank** A0–A, length a. **Coupler** A–B, length b, carries the **coupler point** P at distance p from A and angle α from A→B. **Rocker** B0–B, length c. **Ground** A0–B0, length d.
- **Crank-rocker**: the crank is the shortest link and s + l ≤ p + q (Grashof), so the crank turns all the way round.
- **Transmission angle** μ: the angle between coupler and rocker at B. Mechanisms below about 30° bind or run rough.
- **Deviation**: the distance from a target point to the coupler curve; **path deviation**: the largest distance from the part of the curve the point runs along to the target path (the polyline through the points).

## 2. Baseline

Assemblies with hinge mates (`src/asm/solver.ts`), motors and trace paths in motion studies (`src/motion/`), the macro API that builds parts, assemblies and mates (`src/script/api.ts`). No synthesis.

## 3. Phases

| Phase | Content |
| --- | --- |
| LS1 | Solver for four-bar path synthesis, dialog with points and presets, alternatives, Make assembly (parts, hinge mates, motor, trace). |
| LS2 | Path from a sketch in the open part (spline or polyline points), fixed ground pivots or a region for them, link length limits. |
| LS3 | Prescribed timing (crank angle per point), coupler orientation at points (motion generation). |
| LS4 | Slider-crank: search, results, timing and coupler angles, assembly with a rail and a block. |

## 4. Functional requirements (LS1)

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-LS-001 | New ▾ ▸ Linkage from path… opens a window with a drawing area, a point table and options. | P1 |
| FR-LS-002 | Points are added by clicking the drawing area, typed or edited in the table (X, Y in document units), dragged, and removed. At least 5 and at most 40 points. | P1 |
| FR-LS-003 | Presets fill the points: straight line, oval, D-shaped step. | P2 |
| FR-LS-004 | Path kind: closed loop (the point runs round once per crank turn) or open (the points are passed in order within one turn). | P1 |
| FR-LS-005 | Find linkage runs off the page's thread with progress and Stop, and returns up to 5 different linkages, best first. | P1 |
| FR-LS-006 | Each result shows: link lengths a, b, c, d, the coupler point (p, α), the largest deviation at the points, the path deviation, crank-rocker yes/no, the smallest transmission angle; the coupler curve and the linkage drawn over the points; the crank turned by a slider. | P1 |
| FR-LS-007 | A result whose transmission angle falls below 30° says so as a warning. | P1 |
| FR-LS-008 | Make assembly builds a new assembly: Ground, Crank, Coupler and Rocker parts (bars with holes at the pivots, stacked in layers so they do not clash), hinge mates at A0, A, B and B0, a fixed ground, a motion study with a rotary motor on the crank (one turn in the study) and a trace path at P. | P1 |
| FR-LS-009 | The assembly's trace passes through the target points within the result's deviation plus 0.1 % of the path size. | P1 |
| FR-LS-010 | Every string has a Russian entry; Help topic "Linkage from path". | P1 |

## 4a. Functional requirements (LS2)

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-LS-011 | Path from a sketch: the window lists the open part's sketches that hold one chain of curves (lines, arcs, circles, splines, ellipses); picking one fills the points evenly along the chain by length (count chosen, 5 to 40), every point on the curves. A closed chain gives a closed path. | P1 |
| FR-LS-012 | Fixed pivots: the crank pivot A0 and the rocker pivot B0 can each be free or fixed at a typed X, Y. A fixed pivot is held exactly in every result. | P1 |
| FR-LS-013 | Pivot region: a rectangle (X from/to, Y from/to) both ground pivots must lie in. | P1 |
| FR-LS-014 | Length limits: longest bar and shortest bar (any of crank, coupler, rocker, ground). | P1 |
| FR-LS-015 | The pivots, the region and a fixed pivot are drawn on the drawing area. | P1 |
| FR-LS-016 | Limits that cannot hold together (shortest above longest, both pivots fixed on one point, a fixed pivot outside the region, an empty region, a ground between fixed pivots or within the region that breaks a length limit) are refused before Find, at the field, with the reason. | P1 |
| FR-LS-017 | A result that misses a limit says which, and is listed after the results that keep them. | P1 |
| FR-LS-018 | Every new string has a Russian entry; the Help topic covers sketches and limits. | P1 |

Measured while building LS2: a fixed pivot costs accuracy (the D step goes from 2.97 % free to 3.5 to 5.2 % with A0 fixed at four places), and limits cut most random starting shapes, so with any limit set the search tries 10,000 shapes and fits 96 (5.2 → 4.8 % on the worst seed).

| ID | Case | Pass |
| --- | --- | --- |
| AT-LS2-1 | AT-LS1-1's points with A0 fixed at (0, 0) and B0 at (100, 0) | point deviation ≤ 0.2 % D, both pivots within 1e-9 mm |
| AT-LS2-2 | AT-LS1-4's D step with A0 fixed at (40, −60) | point deviation ≤ 6 % D, A0 exact |
| AT-LS2-3 | AT-LS1-3's ellipse with both pivots in the region X −60..60, Y −110..−40 | point deviation ≤ 3 % D, pivots inside within 1e-3 D, no miss |
| AT-LS2-4 | AT-LS1-3's ellipse with the longest bar at most 0.8 D | point deviation ≤ 3 % D, longest bar ≤ 0.8 D (1e-3 D), no miss |
| AT-LS2-5 | a sketch chain line + arc + spline, 16 points | every point within 1e-6 mm of its curve, neighbouring points equally far apart along the chain within 1 % |
| AT-LS2-6 | limits that cannot hold: A0 fixed at (0, 200) with the region X −60..60, Y −110..−40; a 1 × 1 mm region with the shortest bar 30 mm; shortest above longest | refused before Find (E-LS-PIVOTOUT, E-LS-GROUNDSHORT, E-LS-LENS); a result off a limit is named by `limitMisses` and ranked after every result that keeps its limits |

## 4b. Functional requirements (LS3)

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-LS-019 | Crank timing: a switch adds a Crank, ° column; each point is reached at its crank angle (counted from the first point in the turning direction). Switched on, the column is filled evenly. | P1 |
| FR-LS-020 | Crank angles must rise from point to point and span less than one turn; a missing angle or a wrong order is refused before Find, under the table, with the reason. | P1 |
| FR-LS-021 | Coupler angle (motion generation): a switch adds a Coupler, ° column (from the X axis); a blank point takes any angle; at least two given. The coupler's direction at each point is fitted with a tool direction β fixed on the coupler. | P1 |
| FR-LS-022 | Results show the deviation at the crank angles, the coupler angle error and the tool direction; a search that cannot meet them closely says so. | P1 |
| FR-LS-023 | Make assembly with coupler angles marks the tool direction on the coupler part (a slot along β at P). | P2 |
| FR-LS-024 | Every new string has a Russian entry; the Help topic covers timing and coupler angles. | P1 |

Slider-crank moves to LS4 with motion generation by three or more poses only.

| ID | Case | Pass |
| --- | --- | --- |
| AT-LS3-1 | AT-LS1-1's known crank-rocker, 12 points at 30° crank steps | deviation at the crank angles ≤ 0.2 % D, the crank steps exactly as given |
| AT-LS3-2 | straight 100 mm run, 6 points 20° apart, open | deviation at the crank angles ≤ 1 mm |
| AT-LS3-3 | five coupler poses (point + angle) of a known linkage | deviation ≤ 0.2 % D, coupler angle ≤ 0.2° at every pose |
| AT-LS3-4 | AT-LS1-3's ellipse, 16 evenly timed points | deviation at the crank angles ≤ 5 % D |
| AT-LS3-5 | AT-LS3-3's result built with its tool direction | the assembly builds, the coupler holds the slot along β |
| AT-LS3-6 | falling or over-a-turn crank angles, a wrong count, one coupler angle only | refused (E-LS-TIMING, E-LS-ORIENT) |

## 4c. Functional requirements (LS4)

The slider-crank: crank A0–A (length a), rod A–B (length b) carrying the coupler point P, and a block whose pin B runs along a straight line at offset e from A0. It suits paths with a long straight stretch and gives a cheaper mechanism (one fixed pivot, one rail).

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-LS-025 | A Mechanism choice above the points: Four-bar or Slider-crank. The search, the results, the preview and Make assembly follow it. | P1 |
| FR-LS-026 | A slider-crank result has a crank that turns all the way round: a + \|e\| < b with a margin, checked like the Grashof margin. | P1 |
| FR-LS-027 | Results show crank, rod, offset, slider line angle, stroke and the smallest transmission angle (between rod and the slider line's normal), ranked like four-bar results. | P1 |
| FR-LS-028 | Timing (crank angles) and coupler angles work for the slider-crank too; coupler angles need at least three given (two are always met). The rocker pivot limit does not apply and is hidden; the other limits apply. | P1 |
| FR-LS-029 | Make assembly builds ground with a rail, crank, rod and slider block: hinge mates at A0, A and B, the block held on the rail by two coincident mates, a motor on the crank and the trace on the rod. | P1 |
| FR-LS-030 | Every new string has a Russian entry; the Help topic covers the slider-crank. | P1 |

| ID | Case | Pass |
| --- | --- | --- |
| AT-LS4-1 | 12 points on the coupler curve of a known offset slider-crank (crank 30, rod 90, offset 15, p 50, α 40°), closed | point deviation ≤ 0.2 % D, full turn |
| AT-LS4-2 | straight segment 100 mm, 10 even points, open | point deviation ≤ 0.5 % L |
| AT-LS4-3 | AT-LS1-3's ellipse | point deviation ≤ 5 % D |
| AT-LS4-4 | AT-LS4-1's linkage, 12 points at 30° crank steps | deviation at the crank angles ≤ 0.2 % D |
| AT-LS4-5 | five coupler poses of AT-LS4-1's linkage | deviation ≤ 0.2 % D, coupler angle ≤ 0.2° |
| AT-LS4-6 | two coupler angles only with the slider-crank | refused (E-LS-ORIENT3) |
| AT-LS4-7 | AT-LS4-1's result built as an assembly, mates solved at 12 crank angles | the coupler point lies on the solver's curve within 1e-3 D |

## 5. Method

Parameters: A0, ground angle, ln a, ln b, ln c, ln d, ln p, α, the first crank angle and one increment per point (log increments, so the order is kept). Residuals: the coupler point minus the target at each point's crank angle (with timing, the angles are the first angle plus the given steps, and the coupler line plus β minus each given coupler angle is a residual too), plus penalties (Grashof crank-rocker with a margin, assembly, link lengths between 0.02 and 4 path sizes, open path within one turn). Starts: random crank-rockers whose coupler curve, sampled at even crank angles, is placed onto the points by the best similarity (rotation, scale, shift; every cyclic shift for a closed path, both directions). Levenberg–Marquardt with a numeric Jacobian on the best starts, then the best few refined. Final numbers on a 720-sample curve.

## 6. Reference cases and pass numbers

Sizes are the target bounding box diagonal D (or the segment length L). All run in node, seed fixed, within 5 s each.

Measured while building LS1: AT-LS1-4 was first set at 2 %. The best sound linkage found is 2.8 % off; dropping the Grashof margin reaches 1.3 % but with a 1.5° transmission angle, which would not run. The pass number was raised to what a working mechanism reaches (the sharp corners of the D are what no four-bar follows).

| ID | Case | Pass |
| --- | --- | --- |
| AT-LS1-1 | 12 points on the coupler curve of a known crank-rocker (ground 100, crank 30, coupler 90, rocker 80, p 60, α 30°), closed | point deviation ≤ 0.2 % D, crank-rocker |
| AT-LS1-2 | straight segment 100 mm, 10 even points, open | point deviation ≤ 0.5 % L, path deviation ≤ 1 % L, crank-rocker |
| AT-LS1-3 | ellipse 100 × 50, 16 points, closed | point deviation ≤ 3 % D, path deviation ≤ 5 % D |
| AT-LS1-4 | D-shaped step (straight 80 mm stance, arched return 30 mm high), 16 points, closed | point deviation ≤ 3.5 % D, smallest transmission angle ≥ 30° |
| AT-LS1-5 | result of AT-LS1-1 built as an assembly, mates solved at 12 crank angles | the coupler point lies on the solver's curve within 1e-3 D |

## 7. Data model

LS2 adds the limits to the same localStorage entry. No new document data: the result becomes an ordinary assembly (`AsmDoc` with parts, mates and `motions`). The dialog keeps its last points in localStorage `mc:linkagePath`.

## 8. Risks

| Risk | Answer |
| --- | --- |
| Local minima | Many starts placed by similarity before fitting; alternatives shown. |
| A path no four-bar can follow (a sharp corner, a figure eight with three loops) | The deviation is shown honestly; the window says to add points or accept the closest. |
| Branch flip during the motion study | Results are crank-rockers with a margin; the study solves frames in order. |

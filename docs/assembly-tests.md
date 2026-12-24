# Building assemblies: full test list

Every test a person needs to trust MöbiusCAD for building assemblies, from an empty assembly to a released drawing.
Each row has the steps, what must happen and the numbers that decide pass or fail. Tests are run by hand on the
packaged app (`npm run package`, `dist/step-viewer` served on :8123) the way `tests/human/` scripts do it: every action
is a real click, drag or key, `window.__sv` is only read, one screenshot per step.

This list takes in the two earlier lists and links to their rows instead of repeating their history:

- `/mnt/project-files/tests/asm-references-tests.md` (assemblies with part files; scripts `refs.mjs`, `inplace.mjs`),
- `/mnt/project-files/tests/mates-motion-tests.md` (mates and motion; scripts `mates.mjs` … `mates4.mjs`, `motion.mjs`, `motion2.mjs`),
- `/mnt/project-files/tests/app-ux-tests.md` (screens, keyboard, language across the whole app).

## How to read the table

**Covered** says what checks the row today:

| Mark | Meaning |
|---|---|
| H `file` `id` | hands-on script in `tests/human/` with that check id |
| S "block" | smoke block in `tests/smoke.mjs` (state may be set through `__sv`, so it does not prove the clicks work) |
| U `file` | unit test in `tests/unit/` |
| **—** | nothing checks it yet: a hands-on scenario must be written |
| **✗** | the feature is not built; the row says what other CAD apps do |

Rows marked **—** or only **S**/**U** are the ones the next test round must add to `tests/human/`.

## Test parts

Made by hand in the app at the start of a run (as `mates.mjs` `makePart` does), never written as files by a script.
Units mm, density from the material.

| Name | Shape | Volume | Mass (steel 7.85 g/cm³) |
|---|---|---|---|
| Plate | 100 × 60 × 20 block, Ø20 through hole with its axis at x = 25, y = 0 | 113,716.8 mm³ | 0.8927 kg |
| Pin | Ø20 × 60 cylinder, axis on Z, base on z = 0 | 18,849.6 mm³ | 0.1480 kg |
| Block | 40 × 30 × 20 block, origin at a corner | 24,000 mm³ | 0.1884 kg |
| Bracket | L: 60 × 40 × 8 base + 8 × 40 × 50 upright, two Ø9 holes 30 mm apart in the base | 39,617.5 mm³ | 0.3110 kg |
| Shaft | Ø10 × 80 cylinder with a 2 × 45° chamfer on one end | 6,257.1 mm³ | 0.0491 kg |

Tolerances unless a row says otherwise: positions ± 0.01 mm, directions ± 1e-3 (unit vector parts), angles ± 0.05°,
volumes and masses ± 0.1 % (exact kernel), counts exact. A row passes only when the browser console shows no error.

---

## A. Starting an assembly

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| A1 | Start card ▸ New assembly | An empty assembly tab opens; Assembly tab of the command bar shown; tree has an empty Components list and the empty-state line "Insert a part or a STEP model to start."; Mate, Pattern, Interference disabled with a reason on hover | S "1.62: assemblies" ; H `asmbuild.mjs` A1 |
| A2 | New ▾ ▸ New assembly while a part is open | The part tab stays (parked), a new assembly tab opens next to it; both tabs reachable; the part keeps its undo history | S "Document tabs" |
| A3 | With Plate open: File ▸ Make assembly from part | The assembly's first component is Plate<1>, fixed at the origin (tf = identity), marked (f) in the tree | S "1.62: assemblies"; H `mates.mjs` setup |
| A4 | New assembly, then Save without inserting anything | Asks for a folder; writes `Assembly1.mcadasm`; reopening gives the empty assembly with the same name | — |
| A5 | Two new assemblies in a row | Named Assembly1, Assembly2; each its own tab | H `asmbuild.mjs` A5 |

## B. Inserting components

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| B1 | Insert component ▸ Open document: Pin (Pin open in another tab) | Pin<1> follows the pointer as a preview, lands where clicked, in the view's plane; floating (−) | H `mates.mjs` setup; S "exam #63-#73" |
| B2 | Insert component ▸ file picker ▸ `Plate.mcadprt` | Plate inserted; first component of an empty assembly is fixed at the origin, later ones float | S "1.62: assemblies" |
| B3 | Insert the same Pin three times | Pin<1>, Pin<2>, Pin<3>; all three share one evaluated part (one build: `__sv.asm` build log shows one Pin build); BOM quantity 3 | S "Parallel assembly builds" (sharing) ; — (by hand) |
| B4 | Insert a STEP file (CAX-IF `as1` from the occt test files) | Comes in as one rigid component per file with its own name; parts of the STEP shown with their colours | S "1.62: assemblies" (STEP model) |
| B5 | Insert an IGES and a BREP file | Each a rigid component; volume equals the file opened alone (± 0.1 %) | — |
| B6 | Insert a mesh file (STL) | Comes in as a rigid component, or a clear message that meshes cannot be components | — |
| B7 | Insert an SLDPRT (`tests/fixtures/sw` block) | Rigid component, 24,000 mm³, 40 × 30 × 20 | — (open alone: H `exchange.mjs` X6) |
| B8 | Insert an `.mcadasm` (sub-assembly) | Row with ▸, children listed read-only, rigid; its own mates kept inside | S "1.65: sub-assemblies" |
| B9 | Drag a `.mcadprt` file from the file manager onto the viewport of an open assembly | Inserted where dropped; one undo step | S "1.158: toolbox" (McMaster drop) ; — (part file drop) |
| B10 | Insert component ▸ the picker cancelled | Nothing changes, no undo step, no message | H `asmbuild.mjs` B10 |
| B11 | Insert a damaged `.mcadprt` (truncated zip) | Message "could not be read" naming the file; assembly unchanged | H `asmbuild.mjs` B11 |
| B12 | Insert a drawing `.mcaddrw` through the picker | The picker does not offer drawings, or a clear refusal | H `asmbuild.mjs` B12 |
| B13 | Insert a part whose name equals an existing component's part name but another document | Component named `Name<1>` of its own part entry, not mixed with the first; Save writes "Name (2)" | H `refs.mjs` R14 |
| B14 | Esc while the inserted component follows the pointer | Other CAD apps let the new component follow the pointer until a click; here it is placed at once at the insert point and Ctrl+Z takes it out | **✗** |
| B15 | Insert with a part that has several configurations | Component uses the part's active configuration; component menu ▸ Configuration… lists them | S "1.81: assembly configurations" |
| B16 | Insert a part with mate references (part saved with Mate references…) onto a hole | Mates added from the references automatically | S "1.79: fastener library, mate references" |

## C. Insert part in place

Rows IP-1 … IP-7 of `asm-references-tests.md`, script `inplace.mjs`.

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| C1 | New part ▸ name panel | Proposes Part2; a name in use is refused with a message under the field | H `inplace.mjs` IP-1 |
| C2 | Click Plate's top face | Part opens in context with its first sketch on that face; the assembly shown see-through around it | H IP-2, IP-hover |
| C3 | Sketch a 20 × 20 square, extrude 10, Return to assembly | New component fixed in place, its bottom on the plate top (z = 20); Save writes `Part2.mcadprt` beside the assembly | H IP-3 |
| C4 | Ctrl+Z after C3 | The new part goes in one step | H IP-4 |
| C5 | New part, Return without drawing anything | Not added; toast says why | H IP-5 |
| C6 | New part ▸ Top / Front / Right buttons | First sketch on that origin plane of the assembly | H IP-6, IP-7 |
| C7 | Tree mark of the in-context part | `->` on its row; `->*` once its references are locked; `->?` when the face it refers to is gone | S "1.135: edit in context" |

## D. Toolbox and vendor parts

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| D1 | Toolbox ▸ search "M8" | Cards filtered to M8 parts; tiles by category (screws, nuts, washers, pins, keys, bearings, fans) | S "1.158: toolbox" ; — |
| D2 | Drag the ISO 4762 card over Plate's Ø20 hole | Ghost preview sits on the hole, size taken from the hole (M20 for Ø20 when "Size from the hole" is on) | S "1.158: toolbox" |
| D3 | Drop it | Screw inserted on the hole axis, head seat on the face it was dropped on; concentric + coincident mates added; screw (−) only turns | S "1.79: fastener library" |
| D4 | Drop a nut (flush part) on the far side | Nut top flush on the face, aligned coincident mate | S "1.158: toolbox" |
| D5 | Same screw size placed twice | Both share one part (`fastener:` id), BOM quantity 2 | U `fasteners.test.ts` ; — |
| D6 | Insert without a hole | Panel button inserts at the pointer, unmated | — |
| D7 | A 120 mm fan from the Fans tile | Part with frame, bore and four mounting holes, nylon PA66-GF30; specs list on the card | H `fans.mjs` FN-1…FN-3 |
| D8 | McMaster-Carr button | Opens the catalogue in a new tab (no frame); a STEP named with a part number dropped on the assembly comes in with that part number and a "Buy at McMaster-Carr" menu item | S "1.158: toolbox" |
| D9 | Toolbox parts on Save to folder | Stay inside the assembly file (no part file written) | H `refs.mjs` (A5 row); U `asmRefs.test.ts` |

## E. Assemblies that reference part files

All rows of `asm-references-tests.md` (sections A–D and F) belong here: R1, A2, A3, R14, A5, A6 (save), B1, R10, R4,
R2, R13, R12, B7 (read again), R5, R6, R6b, R7, R8 (moved, missing, replaced, damaged), R3, R3b, D2, D3 (edit from
the assembly), R9, R10, R11, F4, F5, F6 (Pack and Go). Covered by `refs.mjs` and the smoke block "references". Added:

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| E1 | Open an assembly saved by 1.700.0 or older (parts embedded) | Opens with all parts; first Save asks for a folder and writes the part files; the old file is not changed until then | — (old files: H `oldfiles.mjs` covers parts only) |
| E2 | Open a referenced assembly in an older app version (≤ 1.705.0) | Opens from the embedded copies (`doc` kept as the last loaded copy) | — |
| E3 | Part file ▸ Make virtual (store in assembly) (component menu), Save | That part file is no longer referenced; the assembly holds it; Keep in its own file or Link to file… makes it referenced again | S "1.74: linked components" |
| E4 | Sub-assembly saved to folder | The sub-assembly is its own `.mcadasm` with its parts beside it; reopening the top reads all levels | U `asmRefs.test.ts` ; — |
| E5 | Two assemblies using one Plate file; change Plate in the first, save, open the second | The second shows the change | — |
| E6 | Assembly in the vault: Save to vault, Check in | The parts go in first as files, the assembly references them; Contains lists them | S "PDM: … an assembly added with its parts" |

## F. Moving and placing components

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| F1 | Drag the free Pin in the view | Moves in the view plane; the plate does not move | H `mates.mjs` (D1 row) |
| F2 | Drag the fixed Plate | Does not move; status says it is fixed | H mates D3 |
| F3 | Move component panel: X 10, Y 20, Z 30, ✓ | Pin origin at (10, 20, 30) ± 0.01 | H mates D4; S "exam #63-#73" |
| F4 | Move panel: rotate 90° about Z, then type 120° about Y | Angles kept as typed past ±90° about Y; orientation matches | S "1.189" (poseAngles) ; — |
| F5 | Move panel "Turn by" 30° on a concentric-mated pin | Turns about the mate's axis, one undo step | S "exam #63-#73" |
| F6 | Fix, then Float the pin | (f) mark comes and goes; one undo step each | S "1.62: assemblies" |
| F7 | Drag with Collision detection on | Stops on contact: pin bottom at z = 20 ± 0.6 | H `mates4.mjs` D5 |
| F8 | Alt-drag the pin's cylinder onto the hole | Concentric mate made on drop | H mates D6; S "1.67: Alt-drag inferred mates" |
| F9 | Drag, Ctrl+Z, Ctrl+Y | Back and forth exactly (tf equal to 1e-9) | H mates D7 |
| F10 | Ctrl+C / Ctrl+V of Pin<1> | Pin<2> placed at the insert point, same part entry | S "1.601" (copyComponents) ; — |

## G. Component properties and menus

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| G1 | Hide component, Show component (menu and Tab key under the cursor) | Gone from the view, still in the tree greyed and in mass properties; Ctrl+Shift+Tab shows hidden ones as ghosts | S "1.62"; `sweep-asm.mjs` ; H `asmbuild.mjs` G1 |
| G2 | Suppress / Unsuppress | Leaves view, BOM, mass and interference; mates to it greyed; back as before | S "1.65: sub-assemblies, suppress" ; H `asmbuild.mjs` G2 |
| G3 | Component colour…, Reset colour | Colour shown; reset gives the part's own colour | S "1.65" ; H `asmbuild.mjs` G3 |
| G4 | Change transparency / Make opaque | Opacity 0.35, then 1 | S "1.65: advanced mates, display states, transparency" ; H `asmbuild.mjs` G4 |
| G5 | Material… on Pin<2> | All Pin instances take it (part material); mass updates; undo restores | S "1.63: … BOM" (Material…) ; H `asmbuild.mjs` G5 |
| G6 | Rename Pin<2> (menu and F2) | New name in the tree (the BOM lists parts by part name, as other CAD apps do); undo restores | S "1.601" (renameState) ; H `asmbuild.mjs` G6 |
| G7 | Delete a component with mates | Its mates go too, asked or toasted; one undo brings both back | H `asmbuild.mjs` G7 |
| G8 | Replace component… with Block | Block in Pin's place; mates whose faces match by name kept, the rest listed red with the reason | S "1.65: sub-assemblies, replace" |
| G9 | Isolate / Make others transparent / Exit Isolate (button and Esc) | Others hidden or at 0.15 opacity; Esc exits | H `asm.mjs` A1, A2 |
| G10 | Every item of the component menu, from the tree row and from the view | Each does something visible; none throws | H `sweep-asm.mjs` |
| G11 | Ctrl+click two components, then the multi menu ▸ Hide | Both hidden in one undo step; status "Selected: 2" | S "1.541" ; H `asmbuild.mjs` G11 |
| G12 | Box select left to right (window) and right to left (crossing); lasso | Window takes only wholly inside components, crossing any touched | U `boxSelect.test.ts` ; — |
| G13 | Click a face: breadcrumbs face › feature › component › assembly; Shift+D puts them at the pointer | Crumbs right; a click on the component crumb selects its row | S "1.371: breadcrumbs" |
| G14 | Buy at … (vendor part) | Opens the vendor page in a new tab | S "1.158" |

## H. Mates

All rows of `mates-motion-tests.md` sections A–D and R1–R3 belong here; they pass on 1.783.0:
A1–A11 (making a mate, every standard type), B1–B8 (limit distance, limit angle, symmetric, width, hinge, gear,
screw, slot), C1–C8 (tree, edit, suppress, delete, conflict, DOF signs, View mates, after a part edit), D1–D7
(dragging), R1–R3 (vertex, origin axis, circular edge). Scripts `mates.mjs`, `mates2.mjs`, `mates3.mjs`, `mates4.mjs`.
Added:

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| H1 | Pin fully mated (concentric, coincident, angle to a plate side) | Row shows no sign (fully defined); dragging moves nothing | — |
| H2 | Add a fourth mate that repeats one already holding (a second coincident of the same faces) | Refused when it adds nothing: the message names the component and says to edit or delete one of the mates; nothing moves | H `asmbuild.mjs` H2 |
| H3 | Distance mate whose value cannot be met with the others (pin 10 mm above the plate while coincident) | Refused, nothing moves, message names both mates | H mates C5; S "AT-P4-3" |
| H4 | Mate to a sub-assembly's child face | Mate holds; the sub-assembly moves as one | — |
| H5 | Mate between two parts of a flexible sub-assembly from the top | Solved inside the parent; Make rigid puts the children back where the sub-assembly has them | S "1.74: flexible sub-assemblies" |
| H6 | Mate on a cone (countersink) and on a sphere | Concentric on the cone's axis; coincident point on the sphere centre | U `mateRefs.test.ts` ; — |
| H7 | Edit a distance mate's value from the Modify box (click the mate row: its value shows on the model; double-click it) | Assembly moves; one undo step | H `asmbuild.mjs` H7 |
| H8 | Mate errors after the referenced face is deleted in the part (Open part, delete the hole, Return) | Mate red, message names the component and the missing face; no crash | H mates4 C8 (renamed); — (deleted) |
| H9 | Rack and pinion | ✗ not built (other CAD apps: yes) | ✗ (B9) |
| H10 | Path mate | ✗ (B10) | ✗ |
| H11 | Linear coupler | ✗ (B11) | ✗ |
| H12 | Universal joint | ✗ (B12) | ✗ |
| H13 | Cam follower | ✗ (B13) | ✗ |
| H14 | Profile centre | ✗ (B14) | ✗ |
| H15 | 40 components in a chain of 39 hinge mates, drag the last | Solves in under 0.5 s per drag step; no component jumps | — |

## I. Patterns and mirror

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| I1 | Pattern ▸ linear: Pin, direction = Plate's long edge, 4 copies 20 mm apart | Pins at x = 25, 45, 65, 85 ± 0.01; instance rows `Pin~…` under the pattern; BOM quantity 4 | S "1.63: component patterns" ; H `asmbuild.mjs` I1 |
| I2 | Second direction, 2 × 3 grid | 6 instances on the grid | — |
| I3 | Circular: 6 copies about a cylinder's axis, equal spacing | 60° apart, same radius ± 0.01 | S "1.63: component patterns" |
| I4 | Edit the pattern (count 4 → 5), then delete it | Instances follow; delete leaves the seed | S ; H `asmbuild.mjs` I4 |
| I5 | A pattern direction picked on a face that is then deleted | Pattern red "The pattern direction is missing or does not fit." | — |
| I6 | Mates on a pattern instance | Instances are driven: mating one is refused, or the message explains | — |
| I7 | Pattern driven by a part's hole pattern | ✗ not built (other CAD apps: pattern driven by a part feature pattern) | ✗ |
| I8 | Mirror components about a plane, with opposite-hand copies | ✗ not built | ✗ |

## J. Sub-assemblies

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| J1 | Assembly A (two blocks, 20 mm apart) inserted into B 50 mm along Y | A's blocks at y = 50; rows `A<1>/Block<1>` read-only | S "1.65: sub-assemblies" |
| J2 | Colour the sub-assembly | Its parts take the colour | S "1.65" |
| J3 | Make flexible / Make rigid | Children move by their own mates; rigid puts them back | S "1.74: flexible sub-assemblies" |
| J4 | Open A from B, move a block in A, save, back to B | B shows the change | — |
| J5 | BOM top level vs parts only | Top: A ×1, Block … ; parts: Block ×3 (one from B) | S "1.65: BOM modes" |
| J6 | Three levels deep (C holds B holds A), Save to folder, reopen | Every level read from its file; positions equal ± 0.01 | — |
| J7 | A sub-assembly inserted twice | Both instances share one build; BOM quantity 2 | — |
| J8 | Dissolve / form a sub-assembly from selected components | ✗ not built (other CAD apps: yes) | ✗ |

## K. Configurations and display states

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| K1 | Configurations folder ▸ Add configuration, suppress Pin in it, switch back | Pin back in Default; each configuration keeps its own suppression | S "1.81: assembly configurations" |
| K2 | Different mate value per configuration | Distance 10 in Default, 25 in Config 2; switching moves the pin | S "1.81" |
| K3 | Component configuration (a part with configurations) per assembly configuration | Each assembly configuration shows its own part configuration | S "1.81" |
| K4 | Delete the last configuration | Refused: "An assembly keeps at least one configuration." | H `asmbuild.mjs` K4 |
| K5 | Display states: add one, hide Pin and colour Plate red in it, switch | Looks follow the state; geometry and BOM do not change | S "1.65: display states" ; H `asmbuild.mjs` K5 |
| K6 | Configurations and states saved and reopened | Same names, active one kept | — |
| K7 | Drawing view of another assembly configuration | View shows that configuration | — |

## L. Edit in context

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| L1 | Pin menu ▸ Edit in context | Part opens with the other components see-through around it, Return to assembly bar | S "1.135: edit in context" |
| L2 | Sketch on Plate's top face from inside the Pin | Sketch plane is a context reference; tree `->` | S "1.135" |
| L3 | Convert Entities on the plate hole edge | Circle follows when the hole moves in Plate | S "1.544: Convert Entities…" |
| L4 | External References dialog: lock one, lock all | Locked references stop following (`->*`) | S "1.135" |
| L5 | Move the plate hole 10 mm, rebuild the assembly | The in-context sketch follows within 3 passes; no endless rebuild | — |
| L6 | Open the in-context part alone (outside the assembly) | References shown `->?` out of context; geometry kept as last seen | — |

## M. Assembly features

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| M1 | Assembly cut ▸ Hole Ø8 through Plate and Block | Hole in both, kept in the assembly only (the part files unchanged) | S "1.81: assembly features" |
| M2 | Cut extrude from a sketch through all | Material removed in every component in the scope | S "1.81" |
| M3 | Feature scope: only Plate | Block untouched | — |
| M4 | Suppress / delete the feature | Components whole again | — |
| M5 | Mass and BOM after the cut | Volumes less the cut (Ø8 × 20 = 1,005.3 mm³ per component) ± 0.1 % | — |

## N. Checks: interference, clearance, mass

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| N1 | Pin pushed 5 mm into Block's side face, Interference | One pair, volume equal to the overlap (computed by hand per run) ± 0.1 %, red overlay | S "1.63: interference" |
| N2 | Pin in the hole (touching wall), Treat coincidence as interference off / on | Off: "No interference."; on: the touching pair listed | S "1.63" ; — (option) |
| N3 | Clearance check with minimum 3 mm, Pin 2 mm from Block | Pair listed with 2.00 mm, orange line | S "1.76: clearance check" |
| N4 | Interference with hidden components | Hidden ones left out unless asked | — |
| N5 | Evaluate ▸ Mass properties of Plate + Pin (steel) | 1.0407 kg ± 0.1 %; centre of mass by hand; hidden components still counted | S "1.63: … BOM", "1.458" |
| N6 | Interference on 37-part engine | Finishes under 30 s; the known pairs only | — |

## O. Exploded views

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| O1 | Explode ▸ add step: Pin 80 mm along Z | Pin moves, animated; step listed | S "explode moves parts apart", "1.63: exploded views" |
| O2 | Auto explode | Every component apart, no overlap | S "1.63" |
| O3 | Explode lines on / off | Dashed lines from assembled to exploded place, one per moved component | H `asm2.mjs` A3 |
| O4 | Collapse from the tree, explode again | Animated both ways, end positions exact | H asm2 A3-collapse |
| O5 | Two named exploded views, switch | Each its own steps | — |
| O6 | Explode a sub-assembly's children | Children move inside the sub-assembly | — |
| O7 | Exploded view in a drawing | Drawing view shows the exploded positions | — |

## P. Motion studies

All rows of `mates-motion-tests.md` sections E and F (E1–E8, F1–F8) belong here; scripts `motion.mjs`, `motion2.mjs`,
and the 60 rpm shaft of `big-mech.mjs` M-5. Not built: E9 physics (gravity, springs, contact).

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| P1 | Motion study on an assembly with a sub-assembly | Children animate with their parent | — |
| P2 | Motion study, save, reopen in a new tab | Same keys, motors, duration | H motion E8 |
| P3 | Gravity, springs, contact | ✗ not built (E9) | ✗ |

## Q. Bill of materials

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| Q1 | BOM of Plate + 4 pins (pattern) + 2 Toolbox screws | Rows: Plate 1, Pin 4, screw 2; item numbers 1..3 stable across reopen | S "1.63: BOM" ; — (by hand) |
| Q2 | Mass column (steel) | Plate 0.893 kg, Pin 0.148 kg each ± 0.5 % | S "1.63" |
| Q3 | Suppress one pin | Pin 3 | S "Drawings: assembly drawing" (associative) |
| Q4 | Part number / description from part properties | Shown in their columns; vendor column for McMaster parts | S "1.158" |
| Q5 | Export CSV | File opens in a spreadsheet; same rows and numbers as the dialog; English headers | S "1.63" ; — |
| Q6 | Body with its own material | BOM weighs it with that material | S "1.458" |
| Q7 | Indented BOM (sub-assembly rows with their children under them) | ✗ only top level / parts only today (FR-ASM-024 asks for indented) | ✗ |

## R. Assembly drawing

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| R1 | New drawing from the open assembly, Standard 3 views | Views from the assembly's own build (no rebuild of the parts) | S "Drawings: assembly drawing" |
| R2 | BOM table on the sheet, Auto balloon | Balloon numbers match the BOM item numbers | S "Drawings: assembly drawing, BOM, balloons" |
| R3 | Suppress Pin<2> in the assembly, back to the drawing | BOM quantity drops; balloons stay | S |
| R4 | Section view: pins excluded from the cut (Exclude: library fasteners) | Pins drawn whole, plate hatched by material | S "1.146" ; — |
| R5 | Alternate position view (pin turned 30°) | Phantom lines at the other position | — |
| R6 | View of one component alone | Only that component, projected views follow | S "Drawings: assembly drawing" |
| R7 | Close and reopen the assembly and its drawing | Views from the file come first as previews, exact lines follow; BOM same | S "drawing file 1.721" |
| R8 | Engine assembly drawing, 4 views | All exact within 60 s; 0.4 s from the cache | H `large.mjs` L6 |

## S. Save, reopen, exchange

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| S1 | Save, close, reopen | Same components, transforms (± 1e-9), mates, patterns, states, configurations, explodes, studies; tab clean | S "1.62: assemblies" |
| S2 | Reopen shows the stored preview first | First picture before the build finishes (engine: under 1.5 s), then the build replaces it without a jump | S "part file 1.719" (assemblies in 1.720) |
| S3 | Save as under another name | New file; the old one unchanged; title follows | — |
| S4 | Unsaved assembly, close the tab / window | Asks to save; Cancel keeps it | S (app ux) ; — |
| S5 | Autosave journal after a crash (reload the page without saving) | Offers the last state | — |
| S6 | Export STEP (Assembly tab ▸ STEP) | One named part per component; reopened: same names, placements ± 0.01 and volumes ± 0.1 % | S "1.63: … assembly STEP", "1.433" |
| S7 | Export STEP with a sub-assembly and a pattern | Structure kept (sub-assembly as a product), every instance present | — |
| S8 | Open a STEP assembly and make it an assembly document (board STEP → simulate path, `fromModel`) | One fixed component per body, names from the file | S "board studies 1.655" ; — (by hand) |
| S9 | Open an SLDASM with its part files | 2 parts, 48,000 mm³, 100 × 40 × 20; a missing part named in a warning | H `exchange.mjs` X6 |
| S10 | Export STL / 3MF of an assembly | Shown components only, placed; triangle count by the mesh quality | — |
| S11 | Pack and Go | See E (F4–F6 rows) | H `refs.mjs` |
| S12 | File ▸ Properties of the assembly | Properties window; edited fields saved | S "Assembly from the part … Properties" |

## T. Undo and redo

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| T1 | One of each: insert, move, mate, edit mate, pattern, explode step, colour, suppress, rename, delete; then Ctrl+Z ten times | Each undone in reverse order, one step each, Undo tip names the step; the assembly equals the start (tf ± 1e-9) | S, H mates C4/D7 (single kinds) ; H `asmbuild.mjs` T1 (four kinds) |
| T2 | Ctrl+Y ten times | Back to the end state exactly | H `asmbuild.mjs` T2 |
| T3 | Undo after Return to assembly from Open part | Takes the part edit back in one step | H refs D3 (smoke) |
| T4 | Undo ▾ history list, pick the 5th step | Goes back five steps at once | — |
| T5 | Undo is per tab | Undo in the assembly does not touch an open part tab | H `asmbuild.mjs` T5 |

## U. Large assemblies and speed

Measured on the packaged build in headless Chromium in the cloud container (4 cores, software rendering) unless noted.
Numbers from the December round (`/mnt/project-files/test-round-dec/6-large-models.md`).

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| U1 | Leuenberger engine (37 parts), first open | Picture under 10 s (7.7 s measured), exact geometry after | H `large.mjs` L4 |
| U2 | Same, second open | Under 2 s from the disk cache (1.3 s measured) | H large L5 |
| U3 | Engine, turn the view | ≥ 30 fps on a GPU (52 measured) | H large L4 |
| U4 | 300 instances of one part (pattern 15 × 20) | Builds once; insert to picture under 5 s; drag a free component at ≥ 10 fps | — |
| U5 | 100 different parts | Built on helper workers in parallel; same result as one worker | S "Parallel assembly builds" ; — (timing) |
| U6 | big-many.step (2000 solids) inserted as a component | Picture under 60 s; memory peak under 5 GB; given back after closing (−1 GB at least) | H large L1/L7 (opened, not inserted) |
| U7 | Mate solve on the engine after one edit | Under 1 s | — |
| U8 | Components beyond 300 load lightweight until edited (FR-ASM-031) | ✗ not built as such (preview + disk cache stand in) | ✗ |
| U9 | Desktop app: engine open and drag | Same numbers or better than U1–U3 | — |

## V. UI, keyboard and language

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| V1 | Every Assembly tab command by keyboard only (Tab, Enter, Esc) | Reachable, focus visible, Esc leaves each panel | — (app-wide: `appux.mjs`) |
| V2 | Picking prompts | Each picking panel puts its prompt in the status bar | S (1.828.0) ; — |
| V3 | Russian UI: insert, mate, pattern, explode, BOM, interference | No English left on screen (check RU-1) | H `russian.mjs` asm |
| V4 | Window 1280 and 768 wide | Panels usable, nothing cut, no sideways scroll | — |
| V5 | axe on the Assembly tab, Mate panel, BOM dialog | No serious or critical violations | — |
| V6 | Disabled commands | Each says why on hover and to a screen reader | — |
| V7 | Messages | No internal names or codes; each names the component and what to do | — |

## W. Analyses on assemblies (pointer only)

Structural and thermal studies of assemblies have their own lists: `/mnt/project-files/tests/analysis-tests.md` and the
scripts `simasm.mjs`, `simasmmodal.mjs`, `simbolt.mjs`, `simweld.mjs`, `thermalasm.mjs`, `thermalstressasm.mjs`,
`transientasm.mjs`. Only the hand-over from assembly building is tested here:

| Id | Steps | Expected / pass | Covered |
|---|---|---|---|
| W1 | Build Plate + Pin, Simulation tab ▸ New static study | The study sees both components; Find connections lists the contact | H `simasm.mjs` |
| W2 | Change a mate, back to the study | Results marked stale | — |

---

## Summary

Counted from the Covered column (a row with a hands-on check counts as hands-on even when smoke covers it too).
Sections E, H and P also take in 78 rows of the earlier lists, all passing with hands-on checks.

| Section | Rows | Hands-on | Smoke/unit only | None | Not built |
|---|---|---|---|---|---|
| A Starting an assembly | 5 | 3 | 1 | 1 | 0 |
| B Inserting components | 16 | 6 | 7 | 2 | 1 |
| C Insert part in place | 7 | 6 | 1 | 0 | 0 |
| D Toolbox and vendor parts | 9 | 2 | 6 | 1 | 0 |
| E Part files | 6 | 1 | 3 | 2 | 0 |
| F Moving and placing | 10 | 6 | 4 | 0 | 0 |
| G Component properties and menus | 14 | 10 | 4 | 0 | 0 |
| H Mates | 15 | 4 | 2 | 3 | 6 |
| I Patterns and mirror | 8 | 2 | 1 | 3 | 2 |
| J Sub-assemblies | 8 | 0 | 4 | 3 | 1 |
| K Configurations and display states | 7 | 2 | 3 | 2 | 0 |
| L Edit in context | 6 | 0 | 4 | 2 | 0 |
| M Assembly features | 5 | 0 | 2 | 3 | 0 |
| N Checks | 6 | 0 | 4 | 2 | 0 |
| O Exploded views | 7 | 2 | 2 | 3 | 0 |
| P Motion studies | 3 | 1 | 0 | 1 | 1 |
| Q Bill of materials | 7 | 0 | 6 | 0 | 1 |
| R Assembly drawing | 8 | 1 | 6 | 1 | 0 |
| S Save, reopen, exchange | 12 | 2 | 6 | 4 | 0 |
| T Undo and redo | 5 | 4 | 0 | 1 | 0 |
| U Large assemblies and speed | 9 | 4 | 1 | 3 | 1 |
| V UI, keyboard and language | 7 | 1 | 1 | 5 | 0 |
| W Analyses on assemblies | 2 | 1 | 0 | 1 | 0 |
| **All** | **182** | **58** | **68** | **43** | **13** |

`tests/human/asmbuild.mjs` (1.878.0) covers 22 of them. The rows still marked **—** and the smoke-only rows are what it should cover next,
section by section, with the test parts above. Rows marked **✗** are features to build, not tests to run.

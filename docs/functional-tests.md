# Functional tests: what each feature does

The sanity list (`docs/sanity-tests.md`) checks that every command opens and gives something. This list checks what
each command **does**: it is used through the interface on a known model and its result (volume, length, position,
count, file) is compared with a number worked out by hand. Every action is a real click, drag or key on the packaged
app; `window.__sv` is only read. Runners: `node tests/human/<runner>.mjs` with `dist/step-viewer` served on :8123
(`ONLY` = row ids or prefixes).

Base models: block = 100 × 60 × 20 centred on the origin, z 0..20 (V = 120,000 mm³); cylinder = Ø40 × 40 on the
origin; plate = sheet metal base flange 120 × 80 × 2 (V = 19,200 mm³).

## P. Part commands (`funcpart.mjs`, deeper runners where named)

| Row | Command | Expected result |
|---|---|---|
| P-scale | Scale | ×2 → 8 × V |
| P-body-copy | Body-Move/Copy (copy) | second body 200 mm away, 2 × V |
| P-body-delete | Body-Delete/Keep | the picked body gone, V |
| SB-1..6 (`savebodies.mjs`) | Save Bodies | split block → two part files of 60,000 mm³ each and an assembly of 2 fixed parts, 120,000 mm³, box 100 × 60 × 20; ZIP where there is no folder dialog |
| P-body-move | Body-Move/Copy (move) | block z 30..50, V |
| P-combine, P-combine-sub | Combine add / subtract | joined 150 mm long; overlap taken out |
| P-intersect | Intersect | the common region of two bodies |
| P-split | Split (plane picked in the tree) | two bodies, total V |
| P-moveface | Move Face | top up 10 → V + 100·60·10 |
| P-draft | Draft | side faces tilted, volume by the taper formula |
| P-dome | Dome | spherical cap volume on the top face |
| P-delface | Delete Face (hole wall only, and wall + floor) | blind hole filled, V again |
| P-rib | Rib | 80 × 20 × 4 rib on the top: + 6,400 |
| P-splitline | Split Line | face count grows, volume the same |
| P-helix | Helix/Spiral | r 20, pitch 5, 4 turns: 503 mm long, 20 high |
| P-xyz | Curve Through XYZ Points | ends at the typed points |
| P-compcurve | Composite Curve | two top edges: 160 mm, one chain |
| P-projcurve | Projected Curve | 20 mm line on the Ø40 cylinder: 60° arc, 20.94 mm |
| P-axis | Axis (cylindrical face) | on the cylinder's axis |
| P-point | Point (centre of face) | (0, 0, 20) |
| P-csys | Coordinate system | origin at the corner, X along the edge, Z up |
| P-sweep | Sweep (circular Ø10) | + π·5²·40 |
| P-cutsweep | Cut-Sweep | − half a Ø6 rod 100 long |
| P-loft | Loft | frustum 40² → 20², h 30: + 28,000 |
| P-loftcut, P-boundarycut | Cut-Loft, Boundary Cut | frustum h 20 removed: − 18,667 |
| P-tpattern | Table driven pattern | two more Ø10 × 5 holes |
| P-fpattern | Fill pattern | Ø5 × 5 hole at the middle of the 100 × 60 top, spacing 10: square = 45 holes and 44 dots, staggered 60° = 67 holes, square with "1,0; -1,0" skipped = 43 holes |
| P-fillet-conic, P-fillet-rhobad, P-fillet-conic8 | Fillet, Conic cross section | R5 on a 90° edge × 100 mm: ρ 0.5 takes 25/6 × 100 = 416.7 mm³, ρ 0.8 less; ρ 0.99 refused under the field, no toast |
| P-fillet-curv | Fillet, Curvature continuous | R5 on a 90° edge × 100 mm: 25/10 × 100 = 250 mm³ |
| P-fillet-hold | Face fillet with a hold line | slot edge 10 mm back from a 90° corner: R10, 1000 + 2146 mm³ taken, no Radius field |
| P-spattern | Sketch driven pattern | a hole at each sketch point |
| P-flex | Flex (bend) | bent body, volume kept |
| P-wrap | Wrap (emboss 1) | 10 × 10 square on Ø40: + 102.5 |
| P-indent | Indent (cut) | overlap 70 × 60 × 5 out of the target, tool kept |
| P-heal | Check-Heal | 0 free edges before and after, V |
| P-insert | Insert body (STEP exported from a block with a hole) | same volume |
| P-recognize | Recognize Features | sketch + extrude + hole, same volume |
| — | Extrude, Cut, Revolve, Plane, up-to ends, thin | `extrude.mjs`, `revaxis.mjs`, `core*.mjs` |
| — | Fillet, Chamfer, Shell, Hole, Mirror, Linear/Circular/Curve driven pattern | `core.mjs`, `core2.mjs`, `core3.mjs`, `holepos.mjs` |
| — | Cosmetic and modelled thread | `threadshaft.mjs` |
| — | Surfaces (planar, extruded, revolved, swept, lofted, offset, filled, knit, thicken, trim, untrim, extend, replace face) | `surface.mjs` |
| — | 3D sketch | `sketch3dmodel.mjs` |
| — | External References | in-context runner `inplace.mjs` |

## M. Sheet metal (`funcsheet.mjs`, `sheetmetal*.mjs`)

| Row | Command | Expected result |
|---|---|---|
| M-bend | Sketched Bend | 40 mm flap folded up, one bend, V kept |
| M-gusset | Sheet Metal Gusset on that bend | one gusset |
| M-jog | Jog (offset 10, outside) | sheet 10 mm high, V kept |
| M-cross | Cross Break | two lines corner to corner (144.2 mm), body unchanged |
| M-cut | Normal Cut Ø20 | − π·10²·2 |
| M-vent | Vent Ø40 with a 2 mm rib | − (π·20² − 2·40)·2 |
| M-break | Break Corner chamfer 10 | − 100 |
| M-closed | Closed Corner | a flange end run on to its neighbour |
| — | Base Flange, Edge Flange, Hem, Corner Relief, Forming Tool, Flatten, DXF, Properties | `sheetmetal.mjs` |
| — | Lofted Bend, Miter/Swept Flange, Unfold/Fold | `sheetmetal2.mjs` |
| — | Convert to Sheet Metal, Insert Bends, Rip, Tab and Slot | `sheetmetal3.mjs` |

## K. Sketch tools (`funcsketch.mjs`, `sketchfull.mjs`, `sketch2.mjs`)

Each row starts a new part and sketches on Top by clicks; values are read from the sketch after the action, and extrude volumes from the rebuilt part.

| Row | What it must make | 1.925.0 |
|---|---|---|
| K-mline | Midpoint line: the first click is the middle, the line runs as far the other way | pass |
| K-pgram | Parallelogram: opposite sides parallel and equal, corners not square | pass |
| K-crect3 | 3-point centre rectangle: square corners, its centre on the first click | pass |
| K-polygon | Polygon with 8 sides: equal sides, corners on the circle; its extrude = 2√2·R²·depth | pass |
| K-slot | Straight slot: two parallel sides tangent to two equal arcs; extrude = (L·2r + π·r²)·depth | pass |
| K-cslot | Centre-point slot: the first click is its middle, the arc centres 2 × 20 apart | pass |
| K-aslot3 | 3-point arc slot: outer and inner arcs share a centre and differ by the cap diameter | pass |
| K-ellipse | Ellipse: extrude = π·a·b·depth | pass |
| K-earc | Partial ellipse: an ellipse with its two ends | pass |
| K-conic | Parabola and conic: one curve of each kind | pass |
| K-fillet | Sketch fillet radius 5 at the 4 corners: arcs of exactly 5 tangent to both sides; extrude = (w·h − (4 − π)·r²)·depth | pass |
| K-chamfer | Sketch chamfer distance 4: a 4√2 line across the corner; extrude = (w·h − 8)·depth | pass |
| K-offset | Offset 5 outward of a rectangle: every side moved exactly 5 out | pass |
| K-mirror | Mirror a line about a vertical centerline: the copy's ends are the exact reflections, held symmetric | pass |
| K-lpattern | Linear sketch pattern, 3 instances 20 apart along X: centres exactly 20 and 40 on, equal radii | pass |
| K-cpattern | Circular sketch pattern, 4 instances about the origin: centres exactly 90° apart on one circle | pass |
| K-rotate | Rotate entities 90° about the origin: each end turns exactly | pass |
| K-scale | Scale entities × 2 about the origin: radius and centre doubled | pass |
| K-stretch | Stretch the right side of a rectangle 10 along X: the rectangle is exactly 10 wider, height kept | pass |
| K-split | Split a line: two pieces that meet and add up to the line | pass |
| K-segment | Segment a line into 4: four equal collinear pieces that add up to it | pass |
| K-jog | Jog line: a line cut into five, two pieces square to it and three along it | pass |
| K-vertical | Vertical on a slanted line: its ends share x exactly | pass |
| K-perpendicular | Perpendicular on two lines: they turn square | pass |
| K-collinear | Collinear on two lines: both on one line | pass |
| K-tangent | Tangent between a line and a circle: the line is exactly a radius from the centre | pass |
| K-equal-circles | Equal on two circles: same radius | pass |
| K-midpoint | Midpoint between a point and a line: the point lands on the middle | pass |
| K-symmetric | Symmetric: two points about a centerline mirror each other exactly | pass |
| K-fix | Fix on a line end: a drag cannot move the fixed end | pass |
| K-dim-angle | Angle dimension 30° between two lines: the angle is exactly 30° | pass |
| K-dim-radius | Radius dimension 12 on an arc: its radius is exactly 12 | pass |
| K-dim-pointline | Distance dimension 15 from a point to a line: exactly 15 square to the line | pass |
| K-dim-rect | Two dimensions on a rectangle (40 × 25): the extrude by 10 is exactly 10000 | pass |
| K-fulldef | Fully define a free rectangle: no freedom left, its size and place unchanged | pass |

## G. Drawings (`funcdrawing.mjs`; deeper: `drwexam.mjs` stages a–e, `drwexam2.mjs`, `drawing.mjs`, `dwg*.mjs`)

The drawings exam plate (100 × 60 × 20, a Ø6.6 hole at x 25, a counterbore at x −25), New drawing ▸ Standard 3 views; sizes are read from the views and the texts on the sheet, files from what the browser downloads.

| Row | What it must make | 1.925.0 |
|---|---|---|
| G-std3 | Standard 3 views: front 100 × 20, top 100 × 60, side 60 × 20, all at the sheet's scale | pass |
| G-align | the projected views line up with the front (same x for the top, same y for the side) and sit on the side the projection method says | pass |
| G-dim-edges | Smart dimension on the top view's long edge reads 100, its short edge 60, the front view's side edge 20 | pass |
| G-dim-centres | a dimension between the two hole centres reads 50 | pass |
| G-hole | the Hole callout on the plain hole reads Ø6.6 THRU | pass |
| G-items | Model items brings the extrude depth 20 (the rectangle was drawn with no dimensions, so nothing else) | pass |
| G-detail | Detail (circle r 10 round the hole) is drawn at 2 × the parent's scale and shows the hole as a circle of Ø6.6 × that scale | pass |
| G-scale | Sheet scale 1:2 draws the views at half size; the dimensions still read the model's 100 | pass |
| G-dxf | the DXF export has a level LINE of the front view's 100 edge at the sheet scale (50 mm) | pass |
| G-pdf | the PDF page is the sheet's size | pass |
| G-follow | after the extrude depth changes to 30 the front and side views are 30 high and the height dimension reads 30 | pass |

## A. Assemblies, mass properties and files (`funcasm.mjs`; deeper: `mates*.mjs`, `asmbuild.mjs`, `materials.mjs`)

A pin Ø20 × 60 and a plate 100 × 60 × 20 with a Ø20 hole at x 25, both made by clicks; the plate fixed in a new
assembly, the pin inserted and typed to 0, 0, 0 with Move component so it passes through the plate's solid part.

| Row | What it must make | 1.925.0 |
|---|---|---|
| A-mass | Mass properties of the plate: volume 120 000 − π·10²·20 = 113 716.81 mm³, centre of mass x −π·10²·20·25 / V = −1.381, z 10 | pass |
| A-move | Move component with 0, 0, 0 typed puts the pin's origin at the assembly origin | pass |
| A-mirror-copy | Mirror the plate about its x = 50 face as a copy: volume 2·113 716.81 + pin = 246 283.19 mm³, centre of mass x 44.898 (the plate turned round: box middle at 100, centre of mass at 100 − 1.381 = 98.619), z 11.531 | pass |
| A-mirror-opposite | The same with Opposite hand ticked: same volume, x 46.173 (mirrored part at 101.381: its hole is mirrored inside the part), a "(mirrored)" part in the tree | pass |
| A-interfere | Interference: one pair, π·10²·20 = 6 283.19 mm³ | pass |
| A-asmmass | Mass properties of the assembly with nothing picked = the parts added: 132 566.37 mm³, centre of mass x −1.185, z 12.844 | pass |
| A-bom | after Ctrl+C / Ctrl+V of the pin the BOM has two rows, quantities 2 and 1 | pass |
| A-step | File ▸ Export… ▸ STEP of the assembly opened again: 3 solids, 151 415.93 mm³ | pass |

## S. Analyses (the hands-on runners named in each row; values against hand formulas)

| Row | What it must make | Result |
|---|---|---|
| S-beam | `sim.mjs` SA1-5: a clamped bar under a tip load: tip deflection and root stress as beam theory, the reaction equals the load | pass |
| S-modal | `modal.mjs` SA2-2/5: the clamped bar's first bending modes near 1.6 kHz; a free bar has six rigid-body modes at 0 Hz | pass |
| S-buckling | `buckling.mjs` BK-1..6: a steel column 20 × 20 × 400 held at its foot under 10 kN: lowest load factor π² E I / (4 L² P) = 4.32, twice (two sideways directions), then about nine times that; 50 kN gives 0.86 and a warning; a pull gives no shapes and the factor of the reversed loads | pass |
| S-fatigue | `fatigue.mjs` FT-1..8: a steel bar 20 × 20 × 200 (S235JR, tensile 360 MPa) held at its foot under 80 kN = 200 MPa. Steel estimate: endurance limit 180 MPa, 324 MPa at 1,000 cycles, life (σ / a)^(1 / b) = 217,000 cycles at the 205 MPa shown, so 1,000,000 are not reached and 100,000 are (no new solve); zero to full: safety factor 1.17 Goodman, 1.45 Gerber, 1.76 uncorrected; detail category 71: 10,400 cycles; typed table 1000 → 400, 1e6 → 100 MPa: 28,000 cycles; a table that does not fall and a stress factor of 0.5 are refused in place; the plot's lowest fatigue safety factor equals the section's | pass |
| S-loads | `loads2.mjs`, `loads3.mjs`: springs balance the pushing force; torque 20 N·m with no net force; bearing 500 N on the facing half of the hole; water 1 m above a face presses ρ·g·h·A | pass |
| S-joints | `simasm.mjs`, `simbolt.mjs`, `simweld.mjs`, `simconn.mjs`: a connection, bolt, weld and connector each pass the whole 100 N; a 1000 N/mm spring gives 0.1 mm; a preload of 2000 N is the bolt's tension | pass |
| S-heat | `thermal.mjs` TH-2/TH-4: 10 W in a block held at 40 °C on one face: hottest P·t / (2·k·A) above 40 °C; on a film of 40 W/(m²·K) the face settles at 25 + P / (h·A) = 150 °C | pass |
| S-heat2 | `thermalasm.mjs`, `thermalradx.mjs`: two blocks in series: P·L/(k·A) + P·L/(2·k·A), a pad adds P·t/(k·A); radiation across a gap carries all 1 W, σ(Ta⁴ − Tb⁴)/R | pass |
| S-warm | `transient.mjs`: a warm-up of 30 min with results every 60 s gives 31 times; the CSV equals the chart | pass |
| S-tstress | `thermalstress.mjs`: 120 °C on a block stress-free at 20 °C grows it about 0.12 mm; from a thermal study it grows less | pass |
| S-flow | `flow.mjs` FL-9, `flowheat.mjs` FH-4, `flowfan.mjs`, `flowenclosure.mjs`: 2 L/min in and out of a bore, drop above the developed-pipe value; wall heat carried out within 5 %; a cavity with every wall at 20 °C stays at 20 °C | pass |
| S-tunnel | `tunnel.mjs`, `tunnelangle.mjs`, `tunnelmoment.mjs`, `tunnelbodies.mjs`: drag, lift and side force with the wind at an angle; moments move by force × distance; the forces of two bodies add up to the model's and the cube in the wake takes less | pass at the default grid level 2 |

## O. PCB view (`funcpcb.mjs`; board `tests/fixtures/pcb`: Gerber X2 top copper, outline, plated and unplated drills)

| Row | What it must make | Result |
|---|---|---|
| O-hole | Drills on top: a click on a pad's centre takes the plated hole Ø0.800 (T1, PTH); a second gives pitch 2.540 and gap 2.54 − 0.8 = 1.740 | pass |
| O-slot | The routed slot Ø1.0 from X5 to X7: length 3.000 end to end | pass |
| O-pad | Drills hidden: a round pad reads Ø1.600, net GND, pin J1 1 (X2 attributes) | pass |
| O-pitch | Second pad: pitch 2.540, clearance 2.54 − 1.6 = 0.940 | pass |
| O-track | The straight track from X15 to X25: 10.000 long, width 0.250 | pass |
| O-arc | The arc track: radius 2.000, sweep 90°, length π = 3.142 | pass |
| O-region | The 2 × 2 dark region: 4.000 mm², perimeter 8.000 (the clear 1 × 1 inside it is its own object) | pass |
| O-clear | Clearance from the 2 × 1.2 pad (top at Y 10.6) to the track (lower edge Y 14.875): 4.275 | pass |
| O-dist | Point–point between the pad centres (10, 10) and (20, 10), snapped: 10.000 | pass |
| O-area | Area through the region's four corners, snapped: 4.000 mm² | pass |
| O-stats | Board 30 × 20, 5 holes in 3 sizes, smallest 0.800, narrowest track 0.250 | pass |

## X. Macros and plugins (`macros.mjs`, `macros2.mjs`, `macros4.mjs` to `macros7.mjs`, `plugins.mjs`)

| Row | What it must make | Result |
|---|---|---|
| X-run | A macro typed in the window: block 60 × 40 × 50 made 35 deep with R5 vertical edges, in one undo step that Ctrl+Z takes back | pass |
| X-record | A block drawn while recording comes back on a new part: sketch + extrude, 120,000 mm³ | pass |
| X-select | Two faces picked in the view are what `mc.selection()` returns (2) | pass |
| X-asm | Pin joint example: Plate<1> + Pin<1>, the pin in the first hole, three pins shown; a missing face fails on its line with the assembly unchanged | pass |
| X-drawing | Drawing example: three views on A3, a one-page PDF and a DXF that passes ezdxf's audit; ANSI B gives third angle and no views | pass |
| X-batch | Run on files saves the two plates it changed in place, names the third with its error and line; an unchanged file is not written | pass |
| X-complete | A plate typed with the suggestions makes 120,000 mm³; every built-in example says what it made | pass |
| X-plugin | A macro exported as a plugin and installed builds the box in one undo step; a value over its limit is refused under the field | pass |

## H. Help (`help.mjs`)

| Row | What it must make | Result |
|---|---|---|
| H-f1 | F1 opens the topic for what is on screen (start = Welcome, model = Moving the view, Macros window = Macros) | pass |
| H-search | Search finds and marks the words (4 topics), no match says so | pass |
| H-try | Try it does the step: Settings at Units, Extrude on a new part, the Vault menu, a flow study, the Macros window | pass |
| H-pictures | Every page's pictures load; demos play when shown and stop on Pause | pass |

## V. Vault (`vault.mjs` to `vault4.mjs`, `vaultusers.mjs`, `vaultux.mjs`)

| Row | What it must make | Result |
|---|---|---|
| V-version | Save to vault = v1 Draft checked out to me; Ctrl+S writes the working copy (no new version); Check in = v2 with its comment, read-only after | pass |
| V-history | History lists v1 and v2 with user, date and comment; Compare opens both | pass |
| V-release | Submit for review → In review; Approve → Released, revision A; a change released again → revision B; a Designer cannot approve | pass |
| V-refs | A drawing saved beside its part: Where used / Contains list each other; a newer part version marks the drawing behind and Update brings it up | pass |
| V-card | Part number and description on the data card reach the part's properties; search by the part number finds it | pass |
| V-files | Rename into a folder keeps the drawing's reference; delete goes to the recycle bin and comes back; ZIP export then import gives the same files and versions | pass |
| V-users | Log ins: a wrong password refused, a turned-off user refused, another user sees my lock and cannot check out | pass |

## W. Weldments (`weldments*.mjs`)

Structural Member, Trim/Extend, End Cap, Gusset, Fillet Bead, Cut List: lengths, masses and cut list rows against hand
numbers in `weldments.mjs`, `weldments2.mjs`, `weldments3.mjs`.

## Rounds

| Date | Version | Result |
|---|---|---|
| 2026-12-10 | 1.925.0 | P 36 of 36, M 8 of 8, K 35 of 35, G 11 of 11, A 6 of 6, S 10 of 10, O 11 of 11, X 8 of 8, H 4 of 4, V 7 of 7 pass after two fixes: Split took no plane picked in the tree; Delete Face on a blind hole's wall said OK and changed nothing (now the walls' floor goes with them, or it says nothing was deleted) |
| 2026-12-11 | 1.926.0 | Visual round (`SHOTS=1` saves each preview before ✓ and each result after, in `$HT_OUT/vis`): every picture looked at. Fixed: Heal on a clean body was a warning; Delete Body showed no preview of what goes; value labels overlapped; Properties called a part being edited empty. All rows pass again |
| 2026-12-11 | 1.934.0 | New rows A-mirror-copy and A-mirror-opposite pass against hand values; previews and results looked at (fixed: a bullet before each Opposite hand row) |
| 2026-12-11 | 1.928.0 | New row P-fpattern (Fill pattern): square, staggered and skipped places pass against hand counts; preview and result pictures looked at |
| 2026-12-12 | 1.935.0 | New rows P-fillet-conic, -rhobad, -conic8, -curv, -hold pass against hand values; pictures looked at (fixed: the Cross section choice was cut off, now on its own line) |

Note on the wind tunnel at grid level 1 (12 cells across the model): the wake between two cubes one behind the other is
not resolved there (the back cube read 0.062 N against 0.043 to 0.047 N at levels 2 and 3), and side force under 15°
of side-slip read 0.019 against 0.038 at level 2 and 0.059 at level 3. The tunnel tests now run at the app's default
level 2; level 1 stays a quick first look.
| 2026-12-12 | 1.936.0 | New row S-buckling passes (4.32 against Euler 4.32); every picture looked at. Fixed on the way: the legend said Mode shape, a label wrapped over three lines, the 3D printed section showed in a buckling study, an empty legend showed for loads that only pull |
| 2026-12-12 | 1.941.0 | New row S-fatigue passes (life 216,636 against 216,882 by hand, 10,383 against 10,386, 27,948 against 27,962); every picture looked at. Fixed on the way: two choice lists were cut off in the narrow tab, the legend explained the fatigue safety factor with the yield text, a refused number was only a toast |
| 2026-12-12 | 1.942.0 | New rows SB-1..6 (Save Bodies) pass: two parts of 60,000 mm³, assembly 120,000 mm³ in the box 100 × 60 × 20, both parts fixed at their places; every picture looked at, nothing to fix |
| 2026-12-21 | 1.1010.0 | Lighten on nine parts (`topology2.mjs`: rod, crane beam, jib, angle, lug, lever, mount, bridge, post): each built by clicks, lightened, made into a part and checked by a static study; kept round holes stay exact; pictures looked at. Fixed: a shape shown on another part, several bodies lightened as one, loose pieces in the made part, fastener holes eaten, the made part far softer than the study said (answer now brought to solid or empty) |
| 2026-12-22 | 1.1011.0 | Lighten for milling (`topologymill.mjs` TM-1..5: plate 100 × 40 × 10, 35 % asked, 6 mm cutter along Z: 39.4 % kept, one body, tip 0.087 mm against 0.084 mm printed and 0.034 mm whole) and the printed variant again (`topology.mjs` TP-1..9); the whole study walked through as a newcomer in English and Russian, 20 pictures each looked at. Fixed: a 0 N load solved to nothing, a typed load value lost on a click into the next field, ✓ needing two clicks, no reason for a greyed Solve or Make a part, no word that a round cutter kept more than asked, "Show the shape" in English in Russian |
| 2026-12-22 | 1.1015.0 | Lighten for milling along every axis and from two sides (`topologymill2.mjs`, 15 checks): the plate stood across X and across Y finds its tool axis, gives the same nine pockets as along Z, 39.1 % kept, one body, check study 0.103 mm; an angle with tools along X and Z gets Pockets X / Lighten X / Pockets Z / Lighten Z, one body, 53 % kept for 45 % asked, check study solves; pictures looked at. Fixed: the optimiser planned cuts along columns that pass through kept faces, so the made part kept far more than the study said (65 % for 45 %) |
| 2026-12-28 | 1.1063.0 | Structural and thermal studies, second round (`analysis2.mjs` A1..A8, B1..B5 against hand values; `analysisux.mjs` C1..C6). Fixed: the peak beside a small hole was 7 to 31 % too high; torque, hinge and spin axis took only cylinders; with a study panel open the view keys did nothing; a lost face was only told at Solve; Undo after a refused Solve did not bring the results back; Russian step names ran into each other; every picture looked at |
| 2026-12-28 | 1.1065.0 | Hole in a strip with contact, large deflection, plasticity and 3D printing against CalculiX (`simhole.bench.ts` `HOLE_KIND`); peaks were off both ways with even cells; smaller cells there too |

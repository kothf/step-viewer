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

## W. Weldments (`weldments*.mjs`)

Structural Member, Trim/Extend, End Cap, Gusset, Fillet Bead, Cut List: lengths, masses and cut list rows against hand
numbers in `weldments.mjs`, `weldments2.mjs`, `weldments3.mjs`.

## Rounds

| Date | Version | Result |
|---|---|---|
| 2026-12-10 | 1.925.0 | P 36 of 36, M 8 of 8 pass after two fixes: Split took no plane picked in the tree; Delete Face on a blind hole's wall said OK and changed nothing (now the walls' floor goes with them, or it says nothing was deleted) |

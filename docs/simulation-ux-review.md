# Simulation UI/UX review (2026-11-30)

A newcomer's walk through the Simulation tab of 1.789.0 (the build with PR #711:
foldable sections, room settings only after Add surroundings, empty click back to the
whole picture). Tasks walked: a static study of a block (material, fixed support, force,
solve, change the force), a modal study, a thermal study of the same part (surroundings,
heat power), a 3D printed part, a board from a thermal package, a warm-up over time,
Probe. Scenario `tests/human/simux.mjs` plus the existing `sim`, `simprint`, `thermal`,
`thermalboard`, `transient` and `simprobe` scenarios; screenshots at 1440, 1280 and
1024 px.

Severity: **high** = a newcomer is misled or stuck, **medium** = extra effort or doubt,
**low** = polish. Each row names the heuristic (H1 to H10) or behave it breaks.

## Findings

| # | Where | What happens | Why it matters | Fix | Sev |
|---|---|---|---|---|---|
| 1 | Bar mode vs study | With a modal study shown, clicking Thermal in the bar shows the thermal commands while the Study tab still shows the modal study (`kind: "modal", barMode: "thermal"`). | H1, mapping: the bar and the panel disagree about what you are working on. | Switching the bar's analysis opens the last study of that analysis, or the empty state for it with one button to start one. | high |
| 2 | Solve with nothing set | Solve on a new study opens the material dialog; the toast that says why sits behind the dialog; support and load are not mentioned until later. The Results section says "Not solved yet." with a Solve button even when solving cannot work. | H1, H9, `form.invalid`: say everything that is missing at once, where the user acts. | Results section shows a short "To solve:" checklist (material, a support, a load / a heat source and a way out for the heat), each item a link that starts that command; Solve still runs and points at the first missing item. | high |
| 3 | Empty item lists | "None yet: pick one in the Simulation tab." while the user is in the Simulation tab. | H2, H8: the hint names no command. | Name the commands: "None yet. Add one from the bar: Fixed support, Sliding, Hinge…" (per section and analysis). | medium |
| 4 | Empty state, no study | Three equal buttons New study / Modal study / Thermal study, whatever the bar's analysis; no word on what each is for. | H6, recognition over recall. | Show only the bar's analysis: Structural = "New static study" (primary) and "New modal study" with one line each on what they answer; Thermal = "New thermal study". | medium |
| 5 | Out-of-date results | The legend disappears and the plot goes, but the old numbers stay at full strength under the red "Out of date" line. | `data.stale`: stale values must look stale. | Grey the old result values (still readable), keep the Solve button next to the notice. | medium |
| 6 | Warm-up legend | With a result over time the legend card's time row and colour scale run past its right edge: the step button and the scale's top value are cut off. | H1, layout. | Let the time row wrap within the card; the scale keeps both end values. | high |
| 7 | Compare section | "Nothing to compare with yet: …" is shown on every first solve. | H8: noise with nothing to act on. | Show the Compare section only when there is something to compare. | low |
| 8 | Study head | "Thermal 1  Thermal", "Static 1  Static": the kind badge repeats the default name. | H8, no stuttering. | Show the kind only when the name does not already say it. | low |
| 9 | Support panel | "Faces" (group title), "Holds: Faces", "Click faces on the model": the same word three times. | Copy check (stutter). | Group title = the picks ("1 face", "No faces yet"), select label "Holds", hint only while empty. | low |
| 10 | Item rows | "Convection 1" / "Heat power 1" wrap their name and value text over three lines in the 270 px tab ("all open surfaces · natural convection, 25 °C"). | Proximity, scanning. | Name on one line, value text below it at full width. | medium |
| 11 | Results buttons | "Deformed shape as STL" sits beside "Report…" as a button. | Buttons are verb + noun. | "Export deformed shape (STL)". | low |
| 12 | Summary card, one part | "Hottest Part1 66.5 °C", then "Hottest point 66.5 °C", "Coolest Part1 66.3 °C": for a single part the head and the first line say the same. | H8. | For one part the head says "Hottest point 66.5 °C" and the lines start with the coolest. | low |
| 13 | Board components | Material names are cut ("ss (borosilicate"), XYZ and k(T) buttons take the row. | Readability. | Material on its own line under the name; XYZ / k(T) after it. | medium |
| 14 | 1024 px bar | Labels drop and the bar shows bare symbols (+, ≈, ◈, ⏚): only tooltips say what they are. | H6. | Keep labels on the Study group and Solve; drop them on the others first. | low |

Checked and fine: Escape and empty clicks (after #711), tooltips on disabled Results /
Probe / Report ("Solve the study first"), probe hover and pins, printed-part verdict in
words at the top of the results, bar without overflow at 1280 and 1024 px, Russian
warm-up UI (`transient` V13).

## Slices

1. Bar and study agree; what is missing before solving; empty states (1, 2, 3, 4, 8). Done in 1.790.0.
2. Results: out of date, legend over time, compare, summary, export label (5, 6, 7, 11, 12). Done in 1.791.0.
3. Layout and copy of the Study tab rows, support panel, board components, narrow bar (9, 10, 13, 14). Done in 1.792.0.

Each slice: Russian strings, `tests/human/simux.mjs` steps, smoke checks, its own release.

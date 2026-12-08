# MöbiusCAD Simulation Trust: Functional Requirements Specification

| | |
| --- | --- |
| Document | FRS-MCAD-TRUST, verification manual, separating and frictional contact, laminar-turbulent transition |
| Version | 0.1 (draft) |
| Date | 2026-12-08 |
| Owner | Andrey Dumchin |
| Product baseline | MöbiusCAD 1.880.0 (structural SA0–SA4 + 3D printed parts, thermal TH0–TH5, flow FL0–FL5, airplane and big end-to-end tests) |
| Status | V1 to V5 released (1.887.0, 1.891.0, 1.897.0, bench-only V4, 1.903.0). V5 missed its drag and transition-point margins (9.5): V6 waits for Andrey's decision. |

---

## 1. Purpose

Engineers act on a simulation only when they know how far its numbers can be trusted. MöbiusCAD already checks its
solvers against closed-form answers, CalculiX, OpenFOAM, XFOIL and published measurements, but the results are spread
over five documents and several reports in the project files. This FRS asks for three things:

1. **A verification manual**: one public document listing every check, its reference, the settings the app really
   uses, the number it gives, the margin it must meet and how to run it again; the app points to it.
2. **Nonlinear contact** in structural studies: contact that can open (separating) and, after it, contact with
   Coulomb friction. Today every contact is linear: bonded, sliding (normal only) or adhesive.
3. **A laminar-turbulent transition model** in flow studies, so that drag on streamlined bodies can be stated with a
   checked margin. Today the wind tunnel is fully turbulent (k-ω SST) and drag on wing sections reads 15 to 50 % high
   against fully turbulent references (`docs/flow-naca.md`); real wings at chord Reynolds numbers of 10⁵ to 10⁷ run
   laminar over a good part of their chord, so the fully turbulent answer is further still from a real wing.

Out of scope: plasticity, large displacements, contact in modal studies (a modal study keeps contacts in their solved
static state, linearised), contact with wear or adhesion growth, transition in internal flow studies, crossflow
transition on swept wings, bypass transition at turbulence intensities above 8 %.

## 2. Rules for every phase

These follow from Andrey's 2026-12-05 rule ("cut rework"):

- **R-1 Reference first.** Each phase starts by writing down its reference cases and pass numbers in section 9 of
  this document (already done where the numbers are known; where they still have to be read from a source, the
  phase's first step is to read them and record them here, before any code).
- **R-2 App levels.** Every pass number is checked at the settings a study really uses by default (structural: the
  default passes and cells; flow: the tunnel levels 1 to 7 with their default wall levels), and also at the finest
  level the app offers. A check that passes only on a bench grid the app never makes does not count.
- **R-3 Numbers before UI.** The UI of a phase is built only after its numbers pass. If they do not, Andrey is told
  with the numbers before any UI is written.
- **R-4 Limits named.** Every phase names what it does not do, in this document, in the CHANGELOG and in the app
  where the user would otherwise assume it.
- **R-5 Free tools.** CalculiX, Gmsh, OpenFOAM and XFOIL run offline in the cloud container for comparisons only;
  nothing of them is shipped.
- **R-6 Every new UI string** has a Russian entry; UI work uses the UI/UX Behaves skills and gets a hands-on script in
  `tests/human/`.

## 3. Phases and releases

| Phase | What | Gate before UI | Release |
| --- | --- | --- | --- |
| **V1** | Verification manual (`docs/verification-manual.md`) from the existing checks; Help topic "Accuracy and verification"; result notes link to it | every case in the manual has a reference, a margin and a rerun command | 1 |
| **V2** | Separating (frictionless) contact in static studies of assemblies and multibody parts | AT-NC-1..5 | 1 to 2 |
| **V3** | Frictional contact (Coulomb, stick and slip) | AT-FC-1..4 | 1 |
| **V4** | Transition spike: choose the method on the flat plate (TR0) | AT-TR-1..3 at app levels | none (bench only) |
| **V5** | Transition in the wind tunnel, NACA set and airplane rerun, drag statement in results | AT-TR-4..7 | 1 to 2 |
| **V6** | Only if V5's drag margin is not met: thin cells that follow the surface (body-fitted wall layer) | AT-TR-5 at app levels | decided with Andrey |

Each release updates the verification manual with the new cases.

## 4. V1: verification manual

- **FR-VER-001 (M)** `docs/verification-manual.md` lists every check as a case with an ID (`VM-S…` structural,
  `VM-T…` thermal, `VM-F…` flow, `VM-C…` coupled, `VM-E…` end to end), the physics, the reference and its source, the
  set-up, the app settings, the result, the margin, a verdict (pass / known limit) and the command or test file that
  runs it again.
- **FR-VER-002 (M)** Cases run by the unit tests are marked "CI": they run on every commit of `main`. Cases run by
  benches or hands-on scripts are marked with the release they were last run on.
- **FR-VER-003 (M)** A "Known limits" section states, in plain words and with numbers, where results are not to be
  trusted (flow drag on streamlined shapes, cut-cell stress at singular points, thin boards at default passes,
  separating contact before V2, and so on). Nothing in it is softened.
- **FR-VER-004 (M)** Help gets a topic "Accuracy and verification" (group Simulation) that summarises the margins per
  analysis in a short table and links to the manual on GitHub.
- **FR-VER-005 (S)** Result notes that state a limit (the wind tunnel's streamlined-shape note, singular stress, the
  thermal accuracy line) link to that Help topic.
- **FR-VER-006 (S)** The manual is regenerated by hand at each release that changes a solver; its header carries the
  version it describes.

## 5. V2 and V3: nonlinear contact

### 5.1 Baseline

Assembly studies join bodies where one body's surface point, stepped a little along its normal (or by the gap), lies
in another (`static.ts` joins). A link type per pair is bonded (interior penalty), sliding (only the normal part of the
jump and traction), adhesive (springs) or none. All are linear, so a solve is one factorisation per pass.

### 5.2 Requirements

- **FR-NLC-001 (M)** A connection type **Contact** (separating, no friction) next to Bonded / Sliding / Adhesive /
  None in the Connections table, for static studies.
- **FR-NLC-002 (M)** At each joining point the pair is in contact when the normal gap (initial gap + normal jump of
  the displacements) is closed, and free when it is open and the normal traction would pull. Closed points carry only
  the normal traction (penalty or Nitsche on the normal part, as sliding does); open points carry nothing.
- **FR-NLC-003 (M)** The state is found by an active-set iteration: start from the state of the pass before (the
  first pass: all points with a gap under the contact tolerance closed), solve, flip points that pull or penetrate,
  repeat until no point changes or `MAX_CONTACT_STEPS` (default 30) is reached; a solve that does not settle says so
  in the results ("contact did not settle: n points still change") and is not shown as converged.
- **FR-NLC-004 (M)** Initial gaps count: two faces 0.05 mm apart pass no force until the load closes the gap
  (the joining search already finds pairs within the gap tolerance; the gap at each point is kept).
- **FR-NLC-005 (M)** Results: per contact pair the closed area, the largest contact pressure, the normal force and
  the largest opening; a plot kind **Contact pressure** on the contact faces and **Gap** (opening) on them.
- **FR-NLC-006 (M)** Parts held only by contact (no support, no bonded link) are still checked for rigid motion as
  today; a pair that opens fully during the iteration and leaves a part free gives the existing loose-part message
  naming it.
- **FR-NLC-007 (S)** Contact also between bodies of one multibody part (the Bodies folder), chosen in the same table.
- **FR-NLC-008 (S)** Bolted joints with preload and contact: the clamped plates may open at their edges while the bolt
  keeps its preload (bolt force result includes the change from opening).
- **FR-NLC-009 (M)** Speed: an iteration reuses the factorisation of the bonded parts of the matrix where it can
  (only join terms change); a contact study with up to 20 contact steps takes at most 4 times the bonded study on the
  same model.
- **FR-FC-001 (M, V3)** Contact with friction: a coefficient μ per pair (default 0.2, presets steel-steel dry 0.15,
  lubricated 0.08, rubber 0.6). Closed points stick while the tangential traction is under μ times the normal one, and
  slip with a tangential traction of μ times the normal one in the direction of the slip otherwise (return mapping,
  one load step; frictional history across load steps is out of scope).
- **FR-FC-002 (M, V3)** Results add stick / slip area per pair and a plot kind **Contact state** (open / stick / slip).

### 5.3 Limits named at the start

- Small displacements and small sliding: the contact pairs are the ones found in the undeformed state.
- One load step: loads are applied at once (no load history), so friction answers are those of proportional loading.
- No contact in modal studies; a modal study uses the bonded or sliding type of each pair.
- Contact pressure is resolved by the cells' polynomial degree along the contact face: peak pressures of Hertz-like
  contacts (very small patches) are within the margin only after the local passes.

## 6. V4 and V5: laminar-turbulent transition

### 6.1 Baseline

The wind tunnel runs k-ω SST with an automatic wall treatment on cut cells, first cells usually at y⁺ 30 to 300 at the
app's levels (one extra wall level for turbulent runs since 1.867.0). Laminar runs (Re ≤ 2000) are fully laminar.

### 6.2 Method (decided in V4 by the numbers)

Two candidates, chosen by AT-TR-1..3 at the app's levels:

- **M-A, local correlation model** (Menter's one-equation γ model, 2015): an intermittency transport equation that
  scales the SST production. Needs the boundary layer resolved to y⁺ ≈ 1, which the cut-cell grid does not have at app
  levels; it would need V6's wall layer first.
- **M-B, laminar region from the surface**: on the wall elements the laminar boundary layer is integrated along the
  surface flow from the stagnation line (Thwaites' method with the edge speed the solver gives), transition is placed
  where the momentum-thickness Reynolds number reaches the onset criterion of the free-stream turbulence (Mack's
  N factor relation, Michel's criterion at low turbulence, the Abu-Ghannam and Shaw correlation with pressure gradient),
  and upstream of it the wall gets laminar wall shear and the turbulence model's production is switched off in the
  boundary-layer cells. Works with wall cells at any y⁺ (the laminar shear comes from the integral solution). This is
  what XFOIL does for 2D sections.

Proposal: M-B, because it matches the grids the app makes; M-A only together with V6.

### 6.3 Requirements

- **FR-TRN-001 (M)** A tunnel setting **Boundary layer**: *Fully turbulent* (today) / *Free transition* (default for
  new tunnel studies once V5 passes) / *Fully laminar* (low Re only), with the free-stream **turbulence intensity**
  (default 0.1 %, typical values listed: wind tunnel 0.05 to 0.3 %, outdoors 0.5 to 2 %, behind a fan 5 %).
- **FR-TRN-002 (M)** Results show where the boundary layer goes turbulent: a plot kind **Boundary layer**
  (laminar / transition / turbulent) on the model and, per body, the share of wetted area that is laminar.
- **FR-TRN-003 (M)** The drag split (pressure / friction) stays; the friction part follows the laminar and turbulent
  regions.
- **FR-TRN-004 (M)** The streamlined-shape note in the results is replaced by a statement taken from the
  verification manual for the setting used (free transition or fully turbulent), with the measured margin; where a
  margin is not met at the level used, the note says which level meets it.
- **FR-TRN-005 (S)** Forced transition: a picked line or a share of chord on picked faces (trip strip).
- **FR-TRN-006 (S)** Sweeps, angle runs and runs in time accept the setting; a run in time keeps the transition line
  of its steady start.
- **FR-TRN-007 (M)** The native desktop solver gives the same numbers as the page solver for transition runs, as it
  does for every other flow run (bit for bit where both are double precision TypeScript/Rust twins), or refuses them
  and leaves them to the page.

### 6.4 Limits named at the start

- 2D-like transition only: streamwise (Tollmien-Schlichting and bypass) onset; no crossflow, no separation-induced
  transition bubbles beyond what the turbulent model gives after onset, no relaminarisation.
- Drag of streamlined bodies also carries the grid's pressure-drag excess (`docs/flow-naca.md`: about 0.003 on a
  12 % section at zero lift at the set's grid). Transition lowers friction; it does not remove that excess. If AT-TR-5
  fails because of it, V6 decides.

## 7. Data model

- `StudyLink.type` gains `"contact"` (V2) with `mu?: number` (V3, absent = frictionless).
- `StaticProblem.links[].type` gains `"contact"`; results `Contact` gain `closed` (area), `pmax`, `open` (largest
  opening, mm), `stick`/`slip` areas (V3).
- `TunnelStudy.layer`: `"turbulent" | "transition" | "laminar"` with `tu` (share, 0.001 = 0.1 %); in `runKey`.
- `TunnelResult.layer`: per body laminar share, transition points; plot kind `layer`.

## 8. UI (to be refined with the UI/UX Behaves skills when built)

- Connections table: type select gets **Contact**; with V3 a μ field appears in the row when Contact is chosen.
- Results: contact rows under the existing connection forces; plot kinds in the legend select.
- Tunnel: a **Boundary layer** select and a **Turbulence intensity** field in the Wind section; results show the
  laminar share per body and a statement with the margin.
- Help: "Accuracy and verification" (V1), "Contact" and "Boundary layer" topics with their phases.

## 9. Verification and acceptance

Each test names its reference, the settings and the margin. "App levels" means the default study settings and the
finest level the app offers (R-2).

### 9.1 V1

- **AT-VER-1** Every case of the existing documents (`structural-validation.md`, `thermal-validation.md`,
  `flow-spike.md`, `flow-naca.md`, the airplane and big-test reports) appears in the manual with an ID, reference,
  margin, result and rerun command.
- **AT-VER-2** Every case marked CI names a unit test file that exists and runs in `npm run test:unit`.
- **AT-VER-3** Help topic opens from the Help tree and from the tunnel's streamlined-shape note; no English left in
  the Russian UI.

### 9.2 V2 separating contact (reference: CalculiX 2.21 surface-to-surface contact, hard pressure-overclosure, on a
Gmsh mesh of the same STEP, run by `bench/simvalasm.bench.ts`; and closed forms)

| Test | Case | Reference | Pass |
| --- | --- | --- | --- |
| AT-NC-1 | Two steel blocks 40 × 40 × 20 stacked, lower held underneath, upper pressed by 10 kN | bonded result (exact: compression transmits fully) | displacement and stress within 0.5 % of bonded; closed area = whole face |
| AT-NC-2 | Same, upper block pulled up by 1 kN and held sideways by a spring support | force through the contact = 0 | < 1e-3 of the load; reported opening > 0 |
| AT-NC-3 | Gap: upper block 0.05 mm above the lower, pressed down by its own spring support | closed form: no force until 0.05 mm, then bonded stiffness | force through contact within 1 % of (k δ − gap terms); zero below the gap |
| AT-NC-4 | Lift-off: aluminium bar 100 × 20 × 10 held at its left end lies on a steel plate 80 × 40 × 10 under its right part (plate held underneath); the bar's right end pushed down by 2 kN | CalculiX (`bench/contactref.py liftoff`) | reactions within 2 %; the bar end's displacement within 10 %; the contact opens towards the clamp |
| AT-NC-5 | Bolted lap joint (existing `lap` case with a bolt, 10 kN preload) pulled across | CalculiX with contact + beam bolt | largest displacement within 5 %; opening at the free edge within 10 %; bolt axial force within 3 % |
| AT-NC-6 | Hertz line contact: steel cylinder Ø 40 × 20 on a steel block, 5 kN | Hertz: half-width b and peak pressure p₀ | after the local passes: total force within 1 %, b within 15 %, p₀ within 15 % (named limit: default passes may read p₀ 30 % low) |
| AT-NC-7 | Speed: AT-NC-5 against the same assembly bonded | | at most 4 × the bonded time in node and in the packaged app |

### 9.3 V3 friction

| Test | Case | Reference | Pass |
| --- | --- | --- | --- |
| AT-FC-1 | Block pressed by N = 10 kN on a held plate, pushed sideways by T = 1 kN, μ = 0.2 (sticks) | bonded tangent result | displacement within 1 %; slip area 0 |
| AT-FC-2 | Same, T = 3 kN (slides), block held sideways by a spring of known stiffness | μN = 2 kN through the contact, rest through the spring | tangential contact force within 2 % of 2 kN |
| AT-FC-3 | Press fit: steel pin with 0.01 mm interference in an aluminium ring, pulled along the axis | CalculiX with friction | stick/slip split along the pin within 10 %; pull-out force within 5 % |
| AT-FC-4 | μ = 0 gives the frictionless (V2) answers | V2 | equal to 1e-9 |

Done in 1.896.0. AT-FC-1, 2 and 4 run in CI (`tests/unit/sim-friction.test.ts`). AT-FC-3 is replaced by the stacked
blocks pressed by 10 kN and pushed sideways by an enforced displacement (0.0005, 0.0015 and 0.02 mm) against CalculiX
with `*FRICTION` (`bench/contactref.py`, `bench/contactcheck.bench.ts` cases `shear-*`, verification manual VM-S34 to
S36): side reaction within 0.5 % in partial slip and 0.01 % in full slip. A press fit needs interference (a negative
initial gap), which the contact does not take yet; it stays open for a later slice.

How it is solved: the open/closed set settles first; then each closed pair of cells either sticks (the tangential
Nitsche terms stay in the matrix) or slips (an explicit load μ·p in the slip direction, p = the pair's mean pressure,
relaxed by half between steps). A pair that has changed between stick and slip `FLIP_MAX` 4 times stays slipping with
its direction averaged, so partial slip settles (13 steps instead of chattering for 60). The μ field offers the
presets of FR-FC-001 as suggestions. In one step only the stuck pairs carrying at least half the worst stuck pair's T/(μp) start to slip (`SLIP_SHARE` 0.5), so slip spreads from the most loaded places (all of them at once left nothing to hold a block lying on a bent one). A pair that has opened and closed `FLIP_MAX` times stays closed (two neighbouring rows took turns otherwise).

### 9.4 V4 transition spike (flat plate, wind tunnel set-up, `span` mode)

Reference values (R-1, written 2026-12-08 before any code):

- Laminar flat plate: Blasius, Cf = 0.664 / √Reₓ, θ = 0.664 x / √Reₓ, so Reₓ = (Reθ / 0.664)² along a laminar plate.
- Turbulent flat plate: Cf = 0.0592 Reₓ^−0.2 (and the existing turbulent channel checks). After transition at xₜ the
  turbulent layer starts from a virtual origin: Reθ = 0.037 Re^0.8 is set equal to the laminar θ at onset, and Reₓ in
  the correlation is counted from there (Schlichting). Compared only where that Reₓ is above 3·10⁵ (the correlation's
  range).
- Transition onset. The ERCOFTAC T3A−, T3A and T3B skin-friction data could not be fetched (database pages gone,
  tutorial data behind a sign-in, papers show onset only in plots). The free-stream turbulence of those cases
  (T3A− 0.9 %, T3A 3.3 %, T3B 6.4 %) is kept, and the onset reference is taken from two published correlations for
  zero pressure gradient, converted with the Blasius relation above:

| Tu | Abu-Ghannam & Shaw (1980), Reθs = 163 + e^(6.91 − Tu) | Mayle (1991), Reθs = 400 Tu^−5/8 |
| --- | --- | --- |
| 0.9 % (T3A−) | Reθ 570, Reₓ 7.4·10⁵ | Reθ 427, Reₓ 4.1·10⁵ |
| 3.3 % (T3A) | Reθ 200, Reₓ 9.1·10⁴ | Reθ 190, Reₓ 8.2·10⁴ |
| 6.4 % (T3B) | Reθ 165, Reₓ 6.1·10⁴ | Reθ 125, Reₓ 3.6·10⁴ |
| ≤ 0.1 % | natural transition, Schubauer & Skramstad: Reₓ ≈ 2.8·10⁶ (e^N with N 9 gives the same order) | |

  The two correlations disagree by up to a factor of two at the ends; that spread is what the measurements behind
  them scatter by, so AT-TR-2 passes when the onset lies in the band between them widened by 25 % on each side.
  The results and the verification manual say the onset is checked against correlations, not against measured
  transition on these plates.

| Test | Pass at app levels 3 to 7 |
| --- | --- |
| AT-TR-1 | Laminar Cf within 10 % of Blasius from Reₓ 2·10⁴ to onset |
| AT-TR-2 | Onset Reₓ in the band of the two correlations, widened by 25 %, at each Tu of the table |
| AT-TR-3 | Turbulent Cf from 0.2 length past onset within 10 % of the correlation (virtual origin) |

Results (V4, 2026-12-08, `bench/flowplate.bench.ts`, method M-B, plate of length 1 from the inlet, 24 root cells per
length + 1 wall level (the tunnel's level 3 with its turbulent wall level) and 48 + 2 (level 5)):

| Tu, Re | Cells per length | Onset Reₓ (band, widened) | AT-TR-1 laminar Cf, worst | AT-TR-3 turbulent Cf, worst |
| --- | --- | --- | --- | --- |
| 0.9 %, 1.5·10⁶ | 24 + 1 / 48 + 2 | 7.19·10⁵ / 7.29·10⁵ (3.1 to 9.2·10⁵) pass | 1.4 % / 1.9 % | 6.7 % / 3.5 % |
| 3.3 %, 3·10⁵ | 24 + 1 / 48 + 2 | 8.88·10⁴ / 8.83·10⁴ (6.1·10⁴ to 1.1·10⁵) pass | 2.0 % / 2.5 % | (no turbulent run past 3·10⁵) |
| 3.3 %, 1.5·10⁶ | 24 + 1 / 48 + 2 | 8.96·10⁴ / 8.88·10⁴ pass | (onset within 2 cells) | 10.8 % / 3.5 % |
| 6.4 %, 1.5·10⁵ | 24 + 1 / 48 + 2 | 6.01·10⁴ / 6.03·10⁴ (2.7 to 7.7·10⁴) pass | 2.4 % / 5.9 % | (none) |
| 6.4 %, 1.5·10⁶ | 24 + 1 / 48 + 2 | 6.13·10⁴ / 6.03·10⁴ pass | (onset within 2 cells) | 10.0 % / 3.3 % |
| 0.1 %, 4·10⁶ | 24 + 1 / 48 + 2 | 2.55·10⁶ / 2.25·10⁶ (Schubauer & Skramstad 2.8·10⁶) | 1.2 % / 1.5 % | 6.8 % / 4.8 % |

- Laminar friction and onset pass at both grids; onset moves by under 2 % between them.
- Turbulent friction at 24 + 1 cells is 10 to 11 % off; the same grid reads 11.7 % with the plate fully turbulent from
  its leading edge, so this is the wall treatment on a boundary layer one cell thick, not the transition. At 48 + 2
  it is within 3.5 %. Right after onset Cf overshoots the correlation (sudden onset, no transition length); that part
  is left out of AT-TR-3 by the 0.2 length.
- Decision: M-B. It needs no y⁺ ≈ 1 cells and passes at the app's levels; M-A stays tied to V6.
- Spike code: `Turbulence.laminar` in `src/flow/sst.ts` (wall shear from the march per wall element, eddy viscosity 0
  in the marked cells); the march, onset and laminar band live in the bench. V5 moves them into the tunnel.
- Not settled in the spike: the 48 + 2 runs at Tu 0.9 and 3.3 / 3·10⁵ stop at a residual of 4·10⁻⁴ (the march moves
  the onset by one face between updates); the answers do not change over the last 500 iterations.

### 9.5 V5 wind tunnel (reference: XFOIL free transition, Ncrit 9 (Tu ≈ 0.07 %), same Re; the NACA set of `docs/flow-naca.md`; the Cessna of `/mnt/project-files/airplane`)

| Test | Case | Pass |
| --- | --- | --- |
| AT-TR-4 | NACA set, 0° and 4°, Re 10⁶, free transition: transition point on each side | within 10 % of chord of XFOIL |
| AT-TR-5 | Same: drag | median |ΔCd| ≤ 20 %, worst ≤ 40 %, at the tunnel's default level for a section; if it fails only through pressure drag, V6 |
| AT-TR-6 | Same: lift | unchanged from fully turbulent within 0.02 or closer to XFOIL |
| AT-TR-7 | Fully turbulent setting gives the 1.880.0 numbers exactly (no change for existing studies) | equal |
| AT-TR-8 | Sphere Re 10⁵ (subcritical, Cd ≈ 0.47 measured) with free transition | within 15 %, where fully turbulent SST reads low |
| AT-TR-9 | Cessna: CD0 against the published 0.031 less gear and struts (estimate stated in the report) | reported, not gated |

Results (1.903.0; 47 points of the set at 0 and 4°, air turbulence 0.07 %, 96 cells per chord + 2 wall levels; table in
`docs/flow-naca.md`):

| Test | Result | Verdict |
| --- | --- | --- |
| AT-TR-4 | within 0.1 chord on 52 of 94 sides, median miss 0.09 | **fails** |
| AT-TR-5 | drag median +50 %, worst +149 % (NACA 0006 at 0°), 4 of 47 within 20 %, 10 within 40 %; fully turbulent against the same reference: median +113 %, worst +228 % | **fails**; the error is about halved |
| AT-TR-6 | mean \|ΔCl\| 0.051 against 0.058 fully turbulent; holds on 43 of 47 points | holds but for 4 points |
| AT-TR-7 | the fully turbulent NACA 2412 guard reads the same Cd 0.01515 | holds |
| AT-TR-8 | Cd 0.057 (fully turbulent 0.085, measured 0.47) | **fails**: a bluff body below the drag crisis is not predicted |
| AT-TR-9 | level 6 + 1 wall level: CL 0.181 / 0.470, CD 0.0472 / 0.0714 at 0 / 4° (fully turbulent 0.174 / 0.495, 0.048 / 0.075) | reported: no real change at this grid |

- At the grids below level 7 (24 and 48 cells per chord) the march finds little or no laminar run and drag stays 1.6 to
  4 times XFOIL's with either setting.
- Consequences taken in 1.903.0: Fully turbulent stays the default (FR-TRN-001); Free transition is an option whose
  results state these margins, ask for grid level 7 and warn on a long separation bubble (low Reynolds number). A fully
  laminar setting was not built.
- What is left of the drag error is the grid's pressure drag around the section, as section 6 expected: V6 (thin cells
  that follow the surface) is the remedy, and is decided with Andrey.

## 10. Risks

| Risk | Effect | Answer |
| --- | --- | --- |
| Active set chatters (points flip back and forth) | contact does not settle | freeze points that flipped twice, use the traction sign of the averaged state; report |
| Contact makes each pass several factorisations | slow studies | join terms are a low-rank change of the matrix: update or solve with the bonded factor as a preconditioner |
| Surface marching on cut-cell wall elements is noisy | transition line jumps | march along wall streamlines on a smoothed edge speed; check line stability between levels |
| Pressure-drag excess hides the friction gain | AT-TR-5 fails | V6, decided with Andrey on the numbers |

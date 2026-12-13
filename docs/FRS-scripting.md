# MöbiusCAD Scripting: Functional Requirements Specification

| | |
| --- | --- |
| Document | FRS-MCAD-SCRIPT, Functional Requirements Specification for the JavaScript scripting API, macros and plugins |
| Version | 0.1 |
| Date | 2026-12-08 |
| Owner | Andrey Dumchin |
| Product baseline | MöbiusCAD 1.880.0 (parametric parts, assemblies, drawings, PCB view, structural, thermal and flow analysis, desktop app) |
| Status | SC1 in work. Later phases are built slice by slice, one release each. |

---

## 1. Introduction

### 1.1 Purpose

Engineers repeat work: the same flange in ten sizes, a plate with a hole pattern read from a table, a check that every fillet is at least 1 mm. Every serious CAD app answers that with a macro language or a feature scripting language, and a community of shared scripts grows around it. This document specifies MöbiusCAD's answer: a small JavaScript API over the part document, a place in the app to write, run, record and keep scripts, and a plugin format to share them.

### 1.2 Scope

In scope: the API (parts first, then assemblies and drawings), the sandbox scripts run in, the Macros window, macro recording, plugins (commands on the command bar), documentation and examples.

Out of scope: scripts that click the user interface (UI automation), scripts that reach the network or the user's files without a file picker, native code plugins, and a store or marketplace for plugins (plugins are files people share as they like).

### 1.3 Terms

| Term | Meaning |
| --- | --- |
| Script | JavaScript code run against the API. Top-level `await` is allowed. |
| Macro | A script saved in the app under a name (Macros window). |
| Recording | A macro written by the app from what the user does in the part. |
| Plugin | A file holding one or more scripts, each shown as a command with its own button, label and parameters. |
| Working copy | The copy of the document a script changes. It replaces the document only when the script ends without an error. |

### 1.4 Design rules

1. **The document is the API.** A part is plain JSON (src/model/types.ts); scripts change it through builders that write exactly what the UI writes. Anything a script makes, the user can open, edit, roll back and save like hand-made work.
2. **One script run is one undo step**, named "Macro: <name>". An error, a stop or a time-out changes nothing.
3. **Safe by default.** Scripts run in their own worker with no page, no network and no storage. A script reaches the outside only through the API.
4. **Same names as the UI.** Methods are named after the commands (sketch, extrude, cut, revolve, fillet, chamfer, plane); values are in the document's units of millimetres and degrees (the document stores radians; the API turns degrees for the user).
5. **Readable references.** Faces and edges are named by what made them (the top of Extrude1, the side made by line L3), never by index, so a script keeps working when sizes change.

---

## 2. Baseline

| What exists | Where | What scripting uses it for |
| --- | --- | --- |
| Part document, JSON, undo by snapshots | src/model/types.ts, src/model/doc.ts `DocStore.change` | The working copy, one undo step |
| Persistent face names `<feature>:end`, `:start`, `:side:<sketch entity>` | src/kernel/model.ts | Faces and edges by name |
| Global variables and expressions | src/model/params.ts `evalVars`, `refreshExprs` | `setVar`, values typed as expressions |
| Kernel worker rebuild | src/model/kernelClient.ts `ModelKernel.rebuild` | `build()`: volume, faces, edges, feature errors |
| Command bar, File menu, Settings | src/commandBar.ts, src/fileMenu.ts | Where macros and plugin commands live |

---

## 3. Phases and release plan

| Phase | Content | Done when |
| --- | --- | --- |
| SC1 | Part API (read, variables, sketches, extrude, cut, revolve, fillet, chamfer, plane, generic add/edit/remove/suppress, build and measure), sandbox, Macros window with editor, console, examples, import/export | AT-SC1-1..12 pass |
| SC2 | Macro recording, `mc.selection()`, Run on the selection, macro buttons on the quick bar | AT-SC2-1..6 pass |
| SC3 | Plugins: file format, install with a trust prompt, commands on a Macros tab of the command bar, parameter dialogs, enable/disable/uninstall | AT-SC3-1..7 pass (done in 1.892.0) |
| SC4a | Assemblies: `mc.asm`, `mc.newAsm`, parts made inside the assembly, insert, move, fix, mate, pattern, remove, suppress, BOM | AT-SC4-1..4 pass (done in 1.895.0) |
| SC4b | Drawings: `mc.drawing()` with standard views and a sheet format, export PDF/DXF | AT-SC4-5..6 pass (done in 1.895.0) |
| SC4c | Run a macro on many files (desktop app: a folder) with a summary | AT-SC4-7..8 pass (done in 1.900.0) |
| SC5 | API reference in Help, TypeScript declarations and completion in the editor, examples library of 12+ scripts | AT-SC5-1..4 pass (done in 1.908.0) |
| SC6 | Document data: custom properties, material, configurations and their table, mass properties with inertia, rename and reorder features | AT-SC6-1..6 pass (done in 1.938.0) |
| SC7 | Sketch relations and dimensions, reading a sketch (entities, solved points, how defined), splines, ellipses, text, offset | AT-SC7-1..6 pass (done in 1.943.0) |
| SC8a | Geometry queries: the feature that made a face, the values that drive it, faces by kind or direction, neighbouring faces, measure between faces, axes and points | AT-SC8a-1..6 pass (done in 1.939.0) |
| SC8b | Typed builders for the common features (hole, shell, draft, linear/circular pattern, mirror, sweep, loft, thread, axis, helix) | AT-SC8b pass (done in 1.944.0) |
| SC9 | Files and events (SC9a files and questions, section 15.5; SC9b event macros, section 15.6): export STEP/STL/3MF/DXF from a run, insert a body from a picked file, event macros (on open, before save, on a variable change; section 15.6), questions during a run (value, pick, yes/no) | AT-SC9-1..7, AT-SC9b-1..5 pass (done in 1.946.0 and 1.947.0) |
| SC10 | Drawings: open and change a drawing, views by name (section, detail, projected), dimensions from the model, notes, balloons and BOM table, sheets | AT-SC10-1..8 pass (done in 1.949.0) |
| SC11 | Custom features: a plugin command kept in the Features tree that runs again on every rebuild with its parameters (editable like any feature) | AT-SC11-1..5 pass (done in 1.950.0) |
| SC12 | Assemblies further: solved placements, interference and mass properties, replace component, sub-assemblies, recording in assemblies; vault and analysis access | AT-SC12-1..8 pass |

Limits named up front:

- Scripts see names and measures of the geometry (faces, edges, volume, area, mass, box), not the kernel's B-rep objects.
- A script runs against one document at a time in SC1 to SC3.
- The editor is a plain code field with line numbers in SC1; completion comes in SC5.
- Time limit 60 s per run by default (Settings can raise it to 10 min); memory is the browser's own limit for a worker.

---

## 4. Functional requirements: the API (SC1)

### 4.1 Entry points

| ID | Requirement |
| --- | --- |
| FR-SC-001 | A script sees one global `mc`. `mc.part` is the working copy of the open part. With no part open, `mc.part` is null and `mc.newPart(name?)` starts one (opened in a new tab when the script ends). |
| FR-SC-002 | `mc.log(...values)` and `console.log/warn/error` write to the Macros console, numbers rounded to the document's decimals plus 3. At most 2,000 lines per run are kept; more are counted. |
| FR-SC-003 | `mc.version` is the app version; `mc.units` is the part's length unit. |

### 4.2 Reading the part

| ID | Requirement |
| --- | --- |
| FR-SC-010 | `part.name`, `part.features()` = `{ id, name, type, suppressed }` in tree order, `part.feature(nameOrId)` = a handle or an error naming the feature that was not found. |
| FR-SC-011 | `part.vars()` = global variables `{ name, expr, value }`; `part.setVar(name, expr)` adds or changes one ("20 mm", "W / 2", "30 deg"); `part.dim("D1@Sketch1")` reads a sketch dimension and `part.setDim(name, value)` changes it. |
| FR-SC-012 | `part.json()` returns a deep copy of the document, for scripts that read anything the API does not wrap. |

### 4.3 Making features

| ID | Requirement |
| --- | --- |
| FR-SC-020 | `part.sketch(plane, name?)` → a sketch handle. `plane` = "XY" / "XZ" / "YZ", a face handle (`ex.face("top")`), or a plane feature. |
| FR-SC-021 | Sketch builders: `point(x, y)`, `line(x1, y1, x2, y2)`, `polyline(points, closed?)`, `rect(cx, cy, w, h)`, `circle(cx, cy, r)`, `arc(cx, cy, r, from°, to°)`, `polygon(cx, cy, r, sides, rotation°?)`, `slot(x1, y1, x2, y2, width)`. Each returns the made entity ids, so later features can name faces by them. Lines share their end points, so closed shapes are profiles. |
| FR-SC-022 | Feature builders write the same JSON as the commands: `extrude(sketch, depth | { depth, end: "blind" \| "through" \| "mid", flip, merge })`, `cut(sketch, depth | { … })`, `revolve(sketch, { axis: "X" \| "Y" \| line, angle° })`, `fillet(edges, r)`, `chamfer(edges, d)`, `plane({ base, offset })`. A number may be a string with a unit or an expression of variables. |
| FR-SC-023 | References: `ex.face("top" \| "bottom" \| entity)` names a face; `ex.edges("sides" \| "top" \| "bottom")` = the edges between neighbouring side faces, or between the side faces and the end face; `part.edge(faceA, faceB)` = one edge. |
| FR-SC-024 | `part.add(featureJson, { before })` adds any feature type the app knows (checked against `FEATURE_TYPES`); it keeps the feature's id and name when they are free in the part, else gives new ones and rewrites later references to the old id in `add` and `edit` calls of the same run; `before` = the feature to put it in front of. `part.edit(name, patch)` merges values (numbers in a patch may be plain: `{ depth: 30 }`; `null` deletes a key; a value object replaces the old one whole); `part.remove(name)`, `part.suppress(name, on)`, `part.rollTo(name \| null)`, `part.setVar(name, value)`, `part.removeVar(name)`. |
| FR-SC-025 | Every builder returns a handle `{ id, name, type }`; names follow the UI (Extrude1, Sketch2). |

### 4.4 Building and measuring

| ID | Requirement |
| --- | --- |
| FR-SC-030 | `await part.build()` builds the working copy in the geometry kernel and returns `{ ok, errors: [{ feature, message }], volume, area, mass, com, box, bodies, faces: [{ name, kind, area, normal?, radius? }], edges: [{ faces, kind, length, radius? }] }`, mm and kg. |
| FR-SC-031 | `part.build()` of an unchanged working copy returns the last result without asking the kernel again. |
| FR-SC-032 | When the script ends, the part is rebuilt as usual; a feature that fails shows in the tree as if made by hand. The run's console says how many features failed. |

---

## 5. Functional requirements: sandbox and safety (SC1)

| ID | Requirement |
| --- | --- |
| FR-SC-040 | A script runs in a dedicated Web Worker started for the run and ended after it. |
| FR-SC-041 | Before the script runs, the worker removes `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, `indexedDB`, `caches`, `BroadcastChannel`, `Worker`, `SharedWorker`, `navigator.storage`, `navigator.sendBeacon` and its own `postMessage`/`onmessage`; they are undefined in a macro. Code made from text (`eval`, `Function`, string timers) is refused, and so is the word `import` (a macro cannot load other code: whatever it needs goes into the macro). |
| FR-SC-042 | A run stops after its time limit (60 s of the macro's own time; the clock stops while the kernel builds for it), on Stop, or on Esc in the Macros window: the worker is ended and the document is unchanged. |
| FR-SC-043 | An error shows its message and the line in the script, and the line is marked in the editor. |
| FR-SC-044 | The working copy replaces the document only after the script ends without an error, as one undo step "Macro: <name>". A script that changes nothing adds no step. |
| FR-SC-045 | The document is checked before it is taken: every feature type known, ids unique, sketches referenced by features exist. A check that fails is reported like an error and nothing changes. |

---

## 6. Functional requirements: the Macros window (SC1)

| ID | Requirement |
| --- | --- |
| FR-SC-050 | File ▸ Macros… opens the Macros window (also from the desktop app's File menu). It is a dialog with a list of saved macros on the left and the editor on the right. |
| FR-SC-051 | The list: name; a click opens the macro; New, Duplicate, Delete (undo by a toast for 10 s), Import… (.js), Export. Macros are kept in the app (localStorage `mc:macros`), across sessions. |
| FR-SC-052 | The editor: name field, code field with line numbers, monospace, Tab inserts two spaces, Ctrl+Enter runs. Changes are kept as typed. |
| FR-SC-053 | Run (Ctrl+Enter) and Stop; while running the status says "Running… n s" and the console fills; at the end the console says what changed ("3 features added") or the error. |
| FR-SC-054 | Examples ▾ inserts a ready example as a new macro: plate with holes, flange from variables, fillet all vertical edges, size table (volume for several widths), list features. |
| FR-SC-055 | Run is disabled with a reason when no part is open and the macro does not call `mc.newPart`. |
| FR-SC-056 | Every string is in English and Russian; keyboard: Tab order, Esc closes (stops a run first), focus returns to the File button. |

---

## 7. Functional requirements: recording (SC2)

| ID | Requirement |
| --- | --- |
| FR-SC-060 | Record in the Macros window starts recording the open part; the status bar shows "Recording macro" with a Stop button. |
| FR-SC-061 | Stop compares the part with the part as it was at Record and writes the difference as API lines: variables as `setVar`/`removeVar`; removed features as `remove` (last first); changed values as `edit(name, patch)`; suppression of a feature (not one suppressed because its parent is) as `suppress`; new features whole as `add(json, { before })`, so their ids, and the face names that use them, stay the same on replay; the roll back position as `rollTo`. Other changes of the document (material, appearances) are listed as not recorded. The macro runs on the open part, or makes a new one when none is open. |
| FR-SC-062 | Stop saves the recording as a new macro "Recording n" and opens it. |
| FR-SC-063 | A recorded macro run on an empty part gives the same features and the same volume as the recording. |
| FR-SC-064 | `mc.selection()` gives `{ faces: [{ face }], edges: [{ faces: [a, b] }] }`: the faces and edges picked in the view (persistent names) at the moment the run started; empty when nothing is picked or a command is open. |
| FR-SC-065 | A macro can be pinned to the quick bar ("On the quick bar" in the Macros window); its button runs it without the window, and the outcome is a toast (an error toast has Show, which opens the macro). The buttons are off while a command is open. |

---

## 8. Functional requirements: plugins (SC3)

| ID | Requirement |
| --- | --- |
| FR-SC-070 | A plugin is a `.mcadplugin` file: JSON `{ format: "mobiuscad-plugin", version: 1, name, release?, author?, description?, commands: [{ id, label, icon?, params?, script }] }`, at most 2 MB, 40 commands and 20 params per command; unknown keys are dropped. |
| FR-SC-071 | Installing (File ▸ Plugins… ▸ Install plugin…, opening the file, or dropping it on the window) shows what it is and its commands, and that it runs in the macro sandbox. Nothing is installed until the user agrees. |
| FR-SC-072 | Installed plugins add a Macros tab on the command bar (parts) with one button per command and a Plugins… button; the buttons are off with the reason while the open document cannot take a macro. |
| FR-SC-073 | `params`: number / length / angle / choice / check fields; a command with params opens a small panel with ✓/✕ before it runs; values reach the script as `mc.params` (frozen; lengths in mm, angles in degrees). A value outside min/max is refused under its field; the last values are offered next time. |
| FR-SC-074 | Plugins can be turned off, updated (same name, newer `release`; an older one asks before replacing) and removed, with Undo in the Plugins window. |
| FR-SC-075 | A macro can be exported as a one-command plugin. |

---

## 9. Functional requirements: assemblies, drawings, batch (SC4)

| ID | Requirement |
| --- | --- |
| FR-SC-080 | `mc.asm` is the working copy of the open assembly (null when a part or nothing is open); `mc.newAsm(name?)` starts one (opened in a new tab when the run ends). With an assembly open, `mc.part` is null and `mc.newPart` refuses: parts are made inside it. |
| FR-SC-081 | Parts of an assembly: `asm.parts()` = `{ key, name, uses }`; `asm.newPart(name)` adds an empty embedded part and returns the same part handle as `mc.part` (sketch, extrude, …, `build()`); `asm.part(nameOrKey)` = the handle of a part already in the assembly (a change reaches every instance). |
| FR-SC-082 | `asm.components()` = `{ id, name, part, fixed, suppressed, at: [x, y, z] mm }`; `asm.insert(part, { at, rotate: [rx, ry, rz] deg about X, then Y, then Z, fixed, name })` → a component handle; the first component is fixed, as in the app. `asm.move(comp, { at, rotate })`, `asm.fix(comp, on)`, `asm.suppress(comp, on)`, `asm.remove(comp)` (its mates and pattern seeds go too). |
| FR-SC-083 | `asm.mate(type, a, b, value | { value, flip, align, name })`: `a`, `b` = `comp.ref(face)` where `face` is a face handle (`ex.face("top")`) or a face name; types coincident, parallel, perpendicular, tangent, concentric, distance (mm), angle (deg), lock. Mates are solved when the assembly is shown after the run, as when they are added by hand. |
| FR-SC-084 | `asm.pattern(seeds, { kind: "linear" \| "circular", dir: comp.ref(face), count, spacing (mm, or deg for circular), equal, flip })`. |
| FR-SC-085 | `asm.bom()` = `{ item, name, qty }` rows, one per part, in the order the parts are first used, counting pattern instances, without suppressed components. |
| FR-SC-086 | `mc.drawing(options?)` (SC4b): a new drawing of the open part or assembly, or of one made in the run, with the standard three views on a sheet format; `exportPdf(name?)` / `exportDxf(name?)` save it. Options: `of` part/asm, `size` A4…A0 / ANSI A…E, `format` iso/ansi/gost, `projection` first/third, `views` standard/none, title block text `title`, `number`, `material`, `author`, and the drawing's `name`. One drawing per run; the sandbox records the request and the page makes the drawing after applying the run, so a drawing cannot be undone with the part. A run with a drawing open is refused (the drawing must be closed first). |
| FR-SC-087 | Run on many files (SC4c): pick files (desktop: a folder); each part or assembly is opened, the macro runs, the file is saved; a summary lists the files that failed and why. |

Limits of SC4a, named up front:

- A script cannot read where the solver put components: mates are solved after the run, when the assembly shows. `asm.components()` gives the positions as written.
- Mate references are faces only (no edges, vertices or origin); advanced and mechanical mates go through `asm.json()` and the Mate panel.
- Parts made in an assembly are embedded; inserting files from the disk is not possible from the sandbox (no file access).

## 10. Documentation (SC5)

| ID | Requirement |
| --- | --- |
| FR-SC-090 | docs/scripting-api.md: every method with an example; a Help topic "Macros and scripting". |
| FR-SC-091 | A TypeScript declaration file of the API drives completion and hover help in the editor. |
| FR-SC-092 | At least 12 examples covering every builder. |

---

## 11. Non-functional requirements

| ID | Requirement |
| --- | --- |
| NFR-SC-001 | Starting a run takes under 300 ms before the first line of the script runs. |
| NFR-SC-002 | The API code without the kernel loads only when the Macros window opens (its own chunk). |
| NFR-SC-003 | Documents made by scripts are ordinary documents: they open in older versions that know the feature types used. |
| NFR-SC-004 | The API is versioned (`mc.apiVersion`, 1); later versions keep version 1 scripts working. |

---

## 12. Verification and acceptance

Reference cases and pass numbers are set before coding. Volumes are compared with the kernel's to 1e-6 relative.

### 12.1 SC1

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC1-1 | Plate: sketch XY rect 100 × 60, extrude 20, sketch on its top with four Ø8 circles at (±40, ±20), cut through | `build().volume` = 120,000 − 4·π·16·20 = 115,978.76 mm³; 4 features |
| AT-SC1-2 | Box 50 × 50 × 50, fillet the four vertical edges r 5 | volume = 125,000 − 4·(25 − 25π/4)·50 = 123,926.99 mm³ |
| AT-SC1-3 | `setVar("W", "80 mm")`, rect width `"W"`; then `setVar("W", "120")` and build | volumes 80·60·20 = 96,000 and 144,000 mm³ |
| AT-SC1-4 | Revolve a 10 × 40 rectangle at x 20..30 about Y by 360° | volume = π·(30² − 20²)·40 = 62,831.85 mm³ |
| AT-SC1-5 | Size table: loop W = 40..100 step 20, build each, log the volumes | four lines, each W·60·20 |
| AT-SC1-6 | Sandbox: `fetch`, `XMLHttpRequest`, `importScripts`, `indexedDB`, `localStorage`, `document`, `postMessage` | each throws or is undefined; document unchanged |
| AT-SC1-7 | `while (true) {}` | stopped by the time limit (set to 2 s in the test) within 2.5 s; document unchanged; app responsive |
| AT-SC1-8 | `throw` on line 3 after adding a feature | console shows the message and "line 3"; document unchanged; no undo step |
| AT-SC1-9 | Successful run | exactly one undo step "Macro: <name>"; Undo restores the document |
| AT-SC1-10 | `part.add({ type: "nosuch" })`, `part.edit("Nope", {})` | clear errors naming the type / feature |
| AT-SC1-11 | Macros window: new, rename, run, delete and undo, export and import the same macro, reopen the app | macro kept; text identical after export and import |
| AT-SC1-12 | Russian UI: the window has no English left; axe-core finds no serious issue | 0 English strings, 0 serious/critical |

### 12.2 SC2 to SC5

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC2-1 | Record: sketch rect, extrude, fillet by hand; run the recording on a new part | same feature types and volume to 1e-6 |
| AT-SC2-2 | Record an edit of a depth | one `part.edit` line |
| AT-SC2-3 | Record a suppress and a delete | `suppress` and `remove` lines |
| AT-SC2-4 | `mc.selection()` with two faces picked | their names |
| AT-SC2-5 | Pin a macro, click its quick bar button | it runs |
| AT-SC2-6 | Recording with nothing done | no macro is saved; the status says so |
| AT-SC3-1..7 | Install, trust prompt, Macros tab, params panel, off/on, update, remove | each as written in section 8 |
| AT-SC4-1 | `mc.newAsm("Pin joint")`; part Plate = rect 100 × 60 extruded 20 with a Ø8 hole at the middle cut through; part Pin = circle r 4 extruded 30; insert Plate (fixed) and Pin at (200, 0, 0); concentric pin side ↔ hole side, coincident pin bottom ↔ plate top | after the run the assembly shows; the Pin's origin at (0, 0, 20) ± 1e-3 mm; no mate reported off |
| AT-SC4-2 | AT-SC4-1 plus a linear pattern of the Pin, 3 instances, 30 mm along the Plate's side face normal | `asm.bom()` = [{1, Plate, 1}, {2, Pin, 3}]; 4 components shown |
| AT-SC4-3 | On an open assembly: `asm.move` a free component by (10, 0, 0); `asm.remove` one with a mate | one undo step; the mate is gone |
| AT-SC4-4 | `mc.newPart` with an assembly open; a mate to a face name that the part does not have; an unknown mate type | errors naming what to use; the assembly is unchanged |
| AT-SC4-5..6 | Drawing with three views of the AT-SC1-1 plate, exported to PDF and DXF | 3 views; the PDF opens with one page, the DXF passes ezdxf's audit |
| AT-SC4-7..8 | Batch on 3 part files, one of which makes the macro throw | 2 saved with the change; the summary names the third and its error |
| AT-SC5-1..4 | Every documented example runs and its stated result is met; completion offers `part.extrude` | as written |

Hands-on tests: tests/human/macros.mjs (SC1), macros2.mjs (SC2), plugins.mjs (SC3), every action a real click or key on the packaged app.

---

## 13. Data model

```ts
interface Macro { id: string; name: string; code: string; at: number }   // localStorage mc:macros
interface PluginFile { format: "mobiuscad-plugin"; version: 1; name: string; release?: string; author?: string; description?: string;
  commands: { id: string; label: string; icon?: string; params?: PluginParam[]; script: string }[] }
interface PluginParam { id: string; label: string; kind: "number" | "length" | "angle" | "choice" | "check";
  default?: number | string | boolean; min?: number; max?: number; options?: string[] }
// localStorage mc:plugins = { file: PluginFile; off?: true; at: number }[]; mc:plgParams:<plugin>/<command> = last values
```

Nothing is added to the part document: scripts write ordinary features.

## 14. Risks

| Risk | Answer |
| --- | --- |
| A plugin from a stranger does harm | Sandbox with no network and no storage; it can only change the open document, and that is one undo step. |
| API changes break shared scripts | `apiVersion`; builders write the documented JSON; tests run every example. |
| Face names change between versions | They are already part of the file contract (CLAUDE.md conventions): scripts use the same names features use. |

## 15. Gap against professional CAD macro APIs (2026-12-12)

Compared with the macro and API interfaces of the large CAD apps: one desktop CAD app's VBA/.NET API, Inventor's iLogic and API, Fusion's API, Onshape FeatureScript, FreeCAD Python, NX Open and CATIA Automation. "Have" = what MöbiusCAD had in 1.935.0.

| Area | What the professional APIs offer | Have | Gap | Slice |
| --- | --- | --- | --- | --- |
| Feature creation | A typed call per feature type (hundreds) | Typed: sketch, extrude, cut, revolve, fillet, chamfer, plane; every other type through `part.add(json)` | Typed builders for hole, shell, draft, patterns, mirror, sweep, loft, thread, axis, helix | SC8 |
| Feature editing | Change values, suppress, delete, rename, reorder, rollback | Edit, suppress, remove, rollTo | Rename, reorder | SC6 |
| Variables, equations | Global variables and equations | Yes | — | — |
| Custom properties | Read and write document properties (the iProperties of iLogic; property managers) | Only through `json()` | `part.props`, custom properties per part | SC6 |
| Material | Set and read the material | Only through `add`/`json` | `part.material` by library name | SC6 |
| Configurations, design tables | Add, activate, read and write configurations; design tables | None | `part.configs()`, `addConfig`, `activate`, configuration table text | SC6 |
| Mass properties | Mass, centre, moments of inertia, principal axes | Volume, area, mass, centre, box | Inertia tensor, principal moments and axes | SC6 |
| Sketch | Entities, relations (constraints), dimensions, read back the solved sketch | Entities (points, lines, rect, circle, arc, polygon, slot); dimensions only from expressions | Relations, dimensions, reading entities, solved state, splines, ellipses, text, offset | SC7 |
| Selection, geometry queries | Selection sets, queries by created feature, geometry kind, parallel planes, adjacency, measure | Picks of the view at start (`mc.selection()`); `build()` lists faces and edges | Filters, adjacency, measure between references | SC8 |
| Assemblies | Insert, mates, patterns, positions, interference, mass, replace, sub-assemblies | Insert, move, fix, suppress, remove, mate, pattern, BOM | Solved positions, interference, mass, replace, sub-assemblies | SC12a (1.951.0) |
| Drawings | Views of every kind, dimensions, notes, tables, sheets, edit existing drawings | Standard three views, title block, PDF/DXF export | Named, section and detail views, model dimensions, notes, balloons, BOM table, sheets, open existing | SC10 |
| Export, import | Save as any format, open files, insert bodies | Drawing PDF/DXF only | STEP, STL, 3MF, DXF of a section/flat pattern; insert body from a file | SC9 |
| Batch | Loop over files and folders | Run on files / folder | — | — |
| Events | Rules run on rebuild, save, open, parameter change (iLogic triggers; event handlers) | None | Event macros | SC9 |
| User interface | Add-in commands with forms and selection inputs | Plugin commands with value parameters, quick bar buttons | Questions during a run (value, pick a face/edge, yes/no) | SC9 |
| Custom parametric features | Onshape FeatureScript features; FreeCAD scripted objects; user features of NX | None: a macro writes ordinary features once | A plugin feature kept in the tree, run again when what it is made from changes | SC11 |
| Recording | Macro recording | Parts, assemblies | None | SC12b (1.954.0) |
| Debugging | Breakpoints, step, watch (VBA editor, IDE) | Console, line of the error, `log` | Not planned: a browser cannot pause a worker; `log` and the error line stay the tools | — |
| PDM / vault | Check in/out, search, properties of vault files | None | Read the open vault: search, properties, check in/out of the open document | SC12 |
| Simulation | Set up and run studies, read results | Parts: static, modal, buckling and thermal studies set up, solved, main results read | Flow studies, assemblies, plots and probes from macros | SC12d (1.958.0) |
| Running from outside | COM/.NET from another program, headless batch | Inside the app only | Not planned now: the desktop app's command line could run a macro later | — |

Rules for every slice below: reference cases and pass numbers are written before code, every new call goes into `apiDocs.ts` (docs and `mc.d.ts` regenerate), every new example runs in `tests/unit/scriptDocs.test.ts`, `apiVersion` stays 1 (only additions).

### 15.1 SC6: document data

| ID | Requirement |
| --- | --- |
| FR-SC-100 | `part.props` = `{ title, partNumber, description, revision, author }` read and write; `part.custom` = custom properties (text values): `get(name)`, `set(name, value)`, `remove(name)`, `all()`. |
| FR-SC-101 | `part.material` = the material's name or null; setting a library or user material name sets it with all its properties; null removes it; an unknown name is an error listing near names. |
| FR-SC-102 | `part.configs()` = names; `part.config` = the active one; `part.addConfig(name)` (copy of the current values, made active), `part.activate(name)`, `part.removeConfig(name)`, `part.configTable()` / `part.setConfigTable(text)` (the CSV of the app's configuration table). |
| FR-SC-103 | `build()` adds `inertia`: `{ atCom: {xx, yy, zz, xy, yz, zx}, principal: [I1, I2, I3], axes }` in kg·mm² when the part has a material (else null). |
| FR-SC-104 | `part.rename(feature, name)` (unique, refused when taken) and `part.move(feature, { before | after })` (refused when it would put a feature before one it uses). |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC6-1 | Set title, part number and custom "Finish" = "Anodised"; read back; `json().props` | all equal |
| AT-SC6-2 | Block 100 × 60 × 20, material "Steel C45 (normalized)" (7.85 g/cm³; "AISI 1045" also finds it) | mass = 0.942 kg ± 1e-6 |
| AT-SC6-3 | Same block: inertia about the centre of mass | Ixx = m(60² + 20²)/12 = 314.0, Iyy = m(100² + 20²)/12 = 816.4, Izz = m(100² + 60²)/12 = 1067.6 kg·mm², products 0 (± 1e-3 relative) |
| AT-SC6-4 | Width from variable W = 80; addConfig "Long", setVar W = 120; activate "Default", build; activate "Long", build | volumes 96,000 and 144,000 mm³ |
| AT-SC6-5 | configTable() of AT-SC6-4, then setConfigTable with a third row "Short" W = 40, activate it | volume 48,000 mm³ |
| AT-SC6-6 | rename Extrude1 → "Base"; move a fillet before the extrude it uses; unknown material | name changed; the move and the material are errors naming the reason; document unchanged after a failed run |

### 15.2 SC8a: geometry queries

Moved ahead of SC7 (2026-12-12): the AI assistant edits what the person picked, so it needs the feature behind a face and the values that drive it first.

| ID | Requirement |
| --- | --- |
| FR-SC-110 | `part.owner(face | edge | name)` = the feature that made the face (a face name starts with its feature's id), or null. |
| FR-SC-111 | `part.drivers(face | edge | name)` = the values that set the face: for a side face of a sketch-based feature, the dimensions on its sketch curve, then those on the curve's end points, then the feature's own values (`depth`, `radius` …); each `{ name, value, unit, expr? }`. `part.setDim` takes those names: `D1@Sketch1` and now `depth@Extrude1`. |
| FR-SC-112 | Faces of `build()` carry `feature` (name), `point` (a flat face's centre of area, the middle of a round face's axis, a sphere's centre) and `axis` (round faces); `kind` is the exact surface (cone, torus) when the kernel knows it. |
| FR-SC-113 | `await part.faces(filter)` / `part.face(filter)` (exactly one, else an error naming the fits) with `kind`, `normal`, `axis` (either way), `radius`, `feature`, `tol` (degrees, default 1); `part.faceInfo(face)`; `part.adjacent(face)` = faces sharing an edge. They build when the part changed since the last build, else reuse it. |
| FR-SC-114 | `await part.measure(a, b)` between flat faces, round faces (axis), spheres (centre) and points: `{ distance, angle }`; distance null where they meet, angle null with a point. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC8a-1 | Block 100 × 60 × 20 from a dimensioned rect, Ø20 hole through at (20, 10): owner of the top face and of an edge; drivers of the top and of a side | Extrude1; top = [depth@Extrude1 = 20]; side starts with a sketch dimension and ends with depth@Extrude1 |
| AT-SC8a-2 | `setDim("depth@Extrude1", 30)`; an unknown feature value | volume 180,000 − π·10²·30 mm³ ± 1; error naming the form |
| AT-SC8a-3 | faces: planes facing +Z; cylinders; axis −Z radius 10; faces of the cut; the one plane facing +X; `face({ kind: "plane" })` | 1, 1, 1, 1, a side face, error "6 faces fit" |
| AT-SC8a-4 | adjacent(top) | 5 (four sides and the hole) |
| AT-SC8a-5 | measure top–bottom, left–right, top–side, hole–side, hole–top, two points, hole–point | 20/180°, 100/180°, null/90°, 30 or 70/0°, null/90°, 5, 10 |
| AT-SC8a-6 | three queries on one state; bad filter, unknown face, a number as a point, a number as a face | one build; each error names the reason |

### 15.3 SC7: sketch relations, dimensions and reading

| ID | Requirement |
| --- | --- |
| FR-SC-120 | `sketch.relate(type, ...items)` adds any relation the sketcher has (coincident, also a point on a curve; horizontal, vertical, parallel, perpendicular, collinear, equal, tangent, concentric, midpoint, fix, symmetric, intersection) and solves; `sketch.dimension(type, items, value?, { driven })` adds length, distance, hdistance, vdistance, radius, diameter or angle (degrees) and gives its name for `setDim`; no value = the size as drawn. A relation or dimension the sketch cannot hold (conflict, a size already set, a curve shrinking to nothing) is refused with the items it fights and leaves the sketch as it was. `removeRelation`, `removeDimension`, `construction`, `sketch.origin`. |
| FR-SC-121 | More entities: `spline(points, closed)`, `ellipse(cx, cy, a, b, angle)`, `text(x, y, text, height, { angle, font, bold, italic })` (the page makes the glyph outlines before a build and before the result is applied, since the sandbox cannot load fonts) and `offset(ids, distance)` (lines, arcs, circles; + = outwards round a closed chain, else to the left along the first curve; line corners mitred, an arc must meet its neighbours tangent; ends at one place count as joined). |
| FR-SC-122 | Reading: `at(point)`, `ends(curve)`, `center(curve)`, `entity(id)` / `entities()` (positions, lengths, radii, angles in degrees), `relations()`, `dimensions()`, `status()` = `{ state: fully | under | over | conflict, dof, free }`. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC7-1 | Line (3, 2)–(30, 9) made horizontal, start on the origin, length 40 | ends (0, 0) and (40, 0); fully defined; D1@Sketch1 = 40 |
| AT-SC7-2 | Rect dimensioned 120 × 70, corner on the origin, extruded 10; `setDim(width, 150)` | fully defined; 84,000 then 105,000 mm³ |
| AT-SC7-3 | Horizontal + vertical on one line; a line pinned at both ends to the origin; a second width on a dimensioned rect, then the same as driven | refused (shrinks to nothing / conflicts / driven hint); two dimensions, the second driven, length still 20 |
| AT-SC7-4 | Two circles concentric and equal, Ø30; a horizontal line tangent to them | both radii 15, one centre, line 15 from it |
| AT-SC7-5 | Ellipse 20 × 30 extruded 10; closed 4-point spline extruded 5; text "MC" 10 high extruded 2 | π·600·10 mm³ ± 0.5, radii [30, 20]; both above 0 |
| AT-SC7-6 | Rect 100 × 60 offset 5, slot 50 × 20 offset 5, extruded 10; circle r 10 offset −3; a line meeting an arc at a corner | rings 17,000 and (50·30 + 225π − 50·20 − 100π)·10 mm³; r 7; error |

### 15.4 SC8b: typed feature builders

Each builder makes the same feature its command makes, with the values a macro gives and the command's defaults for the rest; errors name the field and say what is allowed.

| ID | Requirement |
| --- | --- |
| FR-SC-130 | `part.hole(face, at | [at…], { kind, size, fit, diameter, depth, end, flat, flip })`: centres in the face's axes, sizes from the hole table (clearance, tapped, counterbore, countersink); a blind tapped hole shallower than its thread is refused. |
| FR-SC-131 | `part.shell(faces, t, { outward })`, `part.draft(faces, angle, { plane, flip })`. |
| FR-SC-132 | `part.mirror(plane, features?, { merge })` (no features = the whole body), `part.pattern(features, { dir, count, spacing, dir2, count2, spacing2, flip, skip })`, `part.circularPattern(features, { axis, count, angle, equal, flip, skip })`; directions and axes take "X"/"Y"/"Z", straight edges, flat or round faces and axis features. |
| FR-SC-133 | `part.helix(sketch, two of { pitch, revs, height }, …)`, `part.sweep(profile or { diameter }, path, { cut, orient, twist })`, `part.loft(profiles, { cut, ruled, close })`. |
| FR-SC-134 | `part.thread(edge, { size, diameter, pitch, length, internal, modelled, chamfer })` from the thread table. |
| FR-SC-135 | `part.axis(edge | round face | [plane, plane])`. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC8b-1 | Block 100 × 60 × 20: two M6 clearance holes, a tapped M8 18 deep, an M5 counterbore | Ø6.6 through, centres at the given x, y; tapped Ø6.8 major 8 blind 18; counterbore sizes from the table; M8 10 deep refused |
| AT-SC8b-2 | Shell the top 2 mm; draft the four sides 5° | builds, less volume; 95° refused |
| AT-SC8b-3 | Boss mirrored about YZ; a hole patterned 5 × 3 at 20 mm | volumes as by hand; bad direction and count refused |
| AT-SC8b-4 | Hole patterned 6 round an axis feature; another 4 over 90° not equal | 6 and 4 holes at the expected angles |
| AT-SC8b-5 | Rod swept Ø4 along a line; square to square loft; helix pitch 5 × 4 turns swept Ø2 | volumes as by hand; a one-profile loft refused |
| AT-SC8b-6 | M10 thread on a pin 15 long; axes from a round face and from two planes | thread size, pitch, length; axes along Z |
| AT-SC8b-7 | Modelled M8 thread | the shaft loses volume |

### 15.5 SC9a: files and questions

Split from SC9: files and questions here, event macros in SC9b.

| ID | Requirement |
| --- | --- |
| FR-SC-140 | `await part.export(format, { name, quality })`: `step`, `stl`, `3mf`, or `dxf` (the flat pattern of a sheet metal part, refused otherwise); `await asm.export("step" | "stl" | "3mf", …)`. The file is made from the part as it stands at the call (built first), kept, and saved only when the run ends well (downloads; the desktop app asks where each goes). `quality` = `coarse`, `fine` (default) or `xfine` (the export dialog's presets). Returns `{ name, size }`. Names get the format's extension; two files of one name in a run are refused. |
| FR-SC-141 | `await part.insert(prompt?, { heal })` asks for a STEP, IGES or BREP file and adds it as an Insert body feature (the handle comes back). `await mc.ask.file(prompt, { accept })` reads a text file (CSV, TXT, JSON, TSV; at most 5 MB) as `{ name, text }`. |
| FR-SC-142 | Questions during a run: `mc.ask.value(prompt, default?, { unit: "mm" | "deg" | "none", min, max })` (a typed unit converts: "1 in" = 25.4), `mc.ask.text(prompt, default?)`, `mc.ask.choice(prompt, options, default?)`, `mc.ask.yesNo(prompt)`, `mc.ask.pick(prompt, { kind: "face" | "edge" | "any", count })` (count = a number or "many"; the Macros window steps aside while the person picks in the view and comes back after Done). Cancel ends the run like Stop: nothing is applied or saved. The time limit stops while a question is open. A run on files (batch) cannot ask: the call fails naming why. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC9-1 | Block 100 × 60 × 20 exported as STEP, STL and 3MF | STEP starts with ISO-10303-21 and holds MANIFOLD_SOLID_BREP; STL size = 84 + 50 × its triangle count, every vertex inside the box; 3MF is a ZIP holding 3D/3dmodel.model |
| AT-SC9-2 | Sheet metal base flange 100 × 50 exported as DXF; DXF of the plain block; a name used twice; an unknown format | DXF holds the outline (LINE entities spanning 100 × 50); the other three refused naming the reason |
| AT-SC9-3 | Export then throw; export then end well | no file saved; one file saved |
| AT-SC9-4 | `ask.value("Width", 80)` answered "100", then "2 in"; answered below `min`; cancelled | 100, then 50.8; the window says the limit and keeps the question; the run stops with nothing applied |
| AT-SC9-5 | `ask.choice` and `ask.yesNo` drive which feature a macro makes | the answered branch is built |
| AT-SC9-6 | `part.insert()` with a STEP file of a box 10 × 20 × 30 | an Insert body feature; the part's volume 6000 mm³ |
| AT-SC9-7 | `ask.pick("Edge", { kind: "edge", count: 1 })` then a fillet on it; a question in a run on files | the fillet is made on the picked edge; the batch file fails with "cannot ask" |

### 15.6 SC9b: event macros

| ID | Requirement |
| --- | --- |
| FR-SC-143 | A macro can run on its own when a part opens, before a part is saved (after the file is chosen, before it is packed: its changes go into the file) and after a variable of the open part changes (added, removed, or given another expression; not an undo, redo or opened file). The Macros window sets this per macro under "Run on its own when"; the list marks such macros. Parts only; a run on files starts no events. |
| FR-SC-144 | `mc.event` = `{ kind: "open" | "save" | "vars", part, file?, vars? }` (frozen; `vars` = the names that changed, sorted) in a run an event started, null in a run started by hand. |
| FR-SC-145 | An event run's own changes start no further events (no loops); macros of one event run in list order; none runs while another macro runs or records. What a run changes is one undo step. A toast says what ran and whether the part changed (Undo takes it back); a failure says so with Show; a run that cannot apply says why. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC9b-1 | Macros with and without events, one with empty code | only the macros with code and that event, in list order |
| AT-SC9b-2 | Stored events with an unknown and a repeated name | kept once each, unknown dropped |
| AT-SC9b-3 | Variables changed, added and removed; whitespace only; undo/redo/open | changed names sorted; whitespace is no change; no event on undo, redo or open |
| AT-SC9b-4 | `mc.event` by hand and in a "vars" run | null; the event's kind, part and names, frozen |
| AT-SC9b-5 (hands-on) | A macro on "A variable changes" setting another variable; one on "Before a part is saved" writing a custom property; one on "A part opens" | the second variable follows once (no loop), one Undo takes it back; the saved file holds the property; the toast names the macro on open |

### 15.7 SC10: drawings

| ID | Requirement |
| --- | --- |
| FR-SC-150 | `mc.drawing()` returns a handle that records steps by view name; the page carries them out after the run, after the standard views when those are asked. |
| FR-SC-151 | `mc.activeDrawing` is the open drawing (null with none): its sheets, views (name, kind, letter, sheet), projection and name can be read, and the same steps can be recorded on it. While a drawing is open, `mc.part`/`mc.asm` are null and `mc.newPart`/`mc.newAsm`/`mc.drawing` are refused. |
| FR-SC-152 | Steps: `modelView` (orientation, place, scale, style, name), `projected`, `section` (through a model point, across or up the view), `detail` (model point, radius, scale), `standard`, `move`, `setScale`, `remove` (with the views made from it), `addSheet`/`useSheet`, `setProps`. Names follow the app's own ("Drawing View4", "Section View B-B", "Detail View C"), letters taken on any sheet are skipped. |
| FR-SC-153 | Annotations: `dimensions` (model dimensions of one view or all), `note`, `balloons` (assembly or weldment drawings, or a single part), `bom` (assemblies only, once per sheet). |
| FR-SC-154 | A view without a place goes into free room on the sheet; a section or projected view stays lined up with its parent, past the views already on that side; a section whose side was not given goes to the other side when the first has no room. No room anywhere is an error that says to give a place, a smaller scale or another sheet. |
| FR-SC-155 | All steps of one run on an open drawing are one undo step; a step that fails takes the drawing back to where it was and the Macros window says which step and why. |
| FR-SC-156 | Wrong arguments (unknown view, view on another sheet, detail without a radius, balloons on a detail, BOM of a part) are refused in the run on the macro's line, before anything changes. |
| FR-SC-157 | `exportPdf`/`exportDxf` also work on the open drawing, after its steps. |
| FR-SC-158 | The API reference, completion and `mc.d.ts` cover the drawing and view handles with examples that run. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC10-1 | A new drawing with no standard views, a front view, its projection, a section and a note | the steps in order with the app's names and letters |
| AT-SC10-2 | The open drawing with letters A and B taken | views read by name; the next section takes C; one handle per run |
| AT-SC10-3 | Parts and assemblies with a drawing open | `mc.part`/`mc.asm` null, new part/assembly/drawing refused |
| AT-SC10-4 | Unknown view, missing radius, balloons on a detail, BOM of a part | refused with what to give, on the macro's line |
| AT-SC10-5 | Sheets added, used by name and number | views go on the current sheet |
| AT-SC10-6 | Scales as numbers and ratios; the page's own labels | "1:5", 2 = 2:1; names in the page's words |
| AT-SC10-7 (hands-on) | The plate's drawing open: a detail of a hole, a section, a removed view, dimensions and a note | all on the sheet, the section clear of the other views; one Ctrl+Z takes it all back |
| AT-SC10-8 (hands-on) | A view with no room left after a note | the window says why; the drawing is as it was |

### 15.8 SC11: custom features

A plugin command marked `"feature": true` does not change the part once: it adds one custom feature to the Features tree. The feature keeps the plugin's name, the command and the values typed, and the features its script made (its output). The kernel builds that output in place of the feature; the page runs the script again whenever what the output is made from changes.

| ID | Requirement |
| --- | --- |
| FR-SC-160 | A plugin command may carry `"feature": true`. Run from the Macros tab of a part, it asks its values as before, then adds one custom feature at the rollback bar (named after the command, `Label1`, `Label2`…) as one undo step. |
| FR-SC-161 | The script of a custom feature sees the part as it is before the feature (no rollback bar), `mc.params` = the feature's values. What it adds is the feature's output; its features get the ids `<feature>~0`, `<feature>~1`… by place, so face names stay the same from run to run and later features on them keep working. |
| FR-SC-162 | The script runs again when the features before it, the variables, the units, its values or the plugin's release change (a key over them); not for a comment or who suppressed it. One feature runs at a time; the tree shows ⟳ on it meanwhile. The new output replaces the old one without an undo step of its own, so the edit that started it stays one undo step and Undo brings the old output back without running anything. |
| FR-SC-163 | A run that removes or changes an earlier feature, changes the variables, adds a custom feature, asks a question, runs out of time, fails or makes nothing is refused: the old output stays, the feature shows "Could not run again: why" as a warning and the toast says so; it is not tried again until something changes. A feature with no output yet fails with the reason. |
| FR-SC-164 | A double-click (or Edit feature) opens the plugin's values window with the feature's values; OK is one undo step. A plugin that is not installed, turned off or lost the command says so; the output stays and the part still builds, opens and saves without the plugin. |
| FR-SC-165 | Suppress, rollback, freeze, delete, reorder and parent/child marks work on the custom feature as on any feature: its output is suppressed with it, the bars move past it as one feature, references to faces of its output name it as their parent. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC11-1 | A plugin with a feature command; a boss of r 5, h 20 on an 80 × 40 × 10 block | read and refused right; ids `~0`, `~1`; volume 32,000 + 500π mm³; one status per tree feature |
| AT-SC11-2 | New values, then one Ctrl+Z (smoke) | the script runs again; Undo brings the old output and volume back without a run |
| AT-SC11-3 | A cut on the boss's top face after it; the block made 20 thick | the key changes, ids stay, the cut still works: 64,000 + 455π mm³ |
| AT-SC11-4 | The plugin missing; nothing made; suppressed; rolled back | old output kept with "Could not run again"; E-CUSTOM; suppressed with it; the bar before it leaves its output out |
| AT-SC11-5 (hands-on) | Install the plugin, add the feature, edit by double-click, undo, save and open without the plugin | as above, through the interface |

### 15.9 SC12a: assemblies solved, weighed and changed

Assemblies in macros so far wrote mates and placements but could not see what the solve makes of them. `asm.build()` builds every part once, reads its faces as mate references, solves the mates the way the app does and weighs the result; the solved places are kept on the components. Sub-assemblies are kept inside the assembly (`asm.newSub`) and inserted like parts.

| ID | Requirement |
| --- | --- |
| FR-SC-170 | `asm.build()` solves the mates as the app does: each top-level component's place (mm) and turn (degrees about X, Y, Z), the degrees of freedom left, mates that conflict or whose faces are gone, parts that failed to build. Problems are returned, not thrown. The solved places are written back to the components. |
| FR-SC-171 | It also gives the volume, box, mass (kg), centre of mass and moments of inertia along the assembly's axes over every component counted: pattern copies and the parts inside sub-assemblies, suppressed ones left out. A part with no material leaves mass and inertia null and is listed; the centre is then that of the volume. |
| FR-SC-172 | `asm.interference({ touch })` solves the same way and lists the pairs of components that overlap, by name, with the shared volume in mm³ (`touch` also lists pairs that only touch). |
| FR-SC-173 | `asm.replace(component, part)` puts another part or sub-assembly in a component's place, keeps its place, deletes the mates and patterns on faces the new part lacks (a face is kept when the new part has a feature with the same id) and lists them; the old part goes when nothing else uses it. |
| FR-SC-174 | `asm.newSub(name)` makes a sub-assembly inside the assembly, built with the same calls as an assembly; `asm.sub(name)` gives it back; `insert` places it as one component, which moves as one and cannot be mated as a whole (its parts are mated inside it). `parts()` says which entries are sub-assemblies. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC12-1 | Steel plate 100 × 60 × 20 with a Ø8 through hole; Ø8 × 30 steel pin inserted at (200, 10, −40), mated concentric and coincident | pin at (0, 0, 20) within 1e-5 mm and kept; 1 degree of freedom; volume 120,000 + 160π mm³; mass × 7.85e-6 kg/mm³; centre z = (V_plate·10 + V_pin·35)/V; Izz = the block's m(100² + 60²)/12 − hole + pin (m r²/2), within 0.01 kg·mm² |
| AT-SC12-2 | A distance mate of 5 against the coincident one; the pin with no material | `ok` false, a conflict listed; mass and inertia null, "Pin" unweighed; no error thrown |
| AT-SC12-3 | A second pin fixed through the plate | one pair Plate<1> / Pin<2>, 320π mm³ within 0.5 |
| AT-SC12-4 | The pin replaced by a square peg; then by a copy with the same feature ids | both mates lost and listed, the pin part gone; the copy keeps them |
| AT-SC12-5 | A shelf 200 × 100 × 10 at z 50 on two copies of a "Leg set" sub-assembly (two 10 × 10 × 50 legs) | 5 instances; volume 220,000 mm³; centre z = (200,000·55 + 20,000·25)/220,000; box to the shelf's edge and the second set's legs; a sub-assembly component refuses a face reference |
| AT-SC12-6 (smoke) | The pin joint built in the Macros window of an open assembly | the run's log has the solved pin height and the mass |
| AT-SC12-7 (hands-on) | The pin joint from the Macros window: build, interference, replace; the assembly that opens | values in the log as above; the opened assembly shows the solved places and the replaced part |

### 15.10 SC12b: recording in assemblies

Record now works over an open assembly too. Stop compares the assembly at Record with the assembly at Stop and writes the difference as macro lines that run on the open assembly, or make a new one when none is open.

| ID | Requirement |
| --- | --- |
| FR-SC-175 | Record over an assembly writes, in order: parts added and used by a component (`asm.addPart` with the whole part), changes inside the assembly's parts (the part recorder's lines on `a.part(name)`), mates and patterns removed or changed, components removed, then each component's rename, part, fixed, suppressed state and place (a component held by an unsuppressed mate is not moved: the mates place it), components inserted, mates and patterns added, and mates suppressed or brought back. Mate types and settings a macro cannot write, sub-assembly changes and other assembly settings are named in a "Not recorded" line. |
| FR-SC-176 | `asm.addPart(json)`, `asm.rename(component, name)`, `asm.suppressMate(name, on)` and `asm.removePattern(name)` exist for the recorder and for macros; `component.ref()` takes the app's own edge, vertex, path, cam and origin references (`@e:`, `@v:`, `@p:`, `@c:`, `@o:`). |
| FR-SC-177 | Stopping while a part opened from the assembly is live says to go back to the assembly first; a closed assembly or an assembly with no change saves nothing and says so. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC12b-1 | A plate and two pins; one pin moved, turned, renamed and fixed, the other suppressed, a plate copy inserted; then a component removed | the recorded macro run on a copy of the first assembly gives the same components, parts, places and states |
| AT-SC12b-2 | A coincident mate and a suppressed distance mate added | the same mates, values and states come back |
| AT-SC12b-3 | A linear pattern of three along the plate's X origin axis; the pin's extrude made 45 deep | the same pattern and the same part features come back |
| AT-SC12b-4 | No change; a new washer part inserted | nothing recorded; the washer comes back as a new part |
| AT-SC12b-5 (smoke) | Record in an open assembly, move a component, Stop | a macro with one `a.move` line is saved |
| AT-SC12b-6 (hands-on) | Record in the Pin joint assembly, insert a part from the Insert panel, add a mate by clicks, Stop, undo everything, run the recording | the assembly comes back as it was at Stop |

### 15.11 SC12c: the vault

A macro reads the open vault and checks the open document out and in. Nothing here works without a vault open in the app: `mc.vault` is null then. Reading goes to the page (the sandbox has no storage); check out and check in of the open document are done by the page after the run, in this order: check out, apply the run's changes, save the working copy, check in. A run that fails does none of them.

| ID | Requirement |
| --- | --- |
| FR-SC-180 | `mc.vault` gives the vault's `name`, the `user` working in it, and `current`: the vault file of the document on screen (part, assembly or drawing) or null. A file is described as `{ id, path, name, folder, kind, version, revision, state, checkedOutBy, mine, date, user, comment, card }` (`version` and `date`, `user`, `comment` of its latest version; `card` = data card values). |
| FR-SC-181 | `await mc.vault.search(text | { text, state, kind, revision, checkedOutBy, folder, from, to, fields, content })` gives the files the vault's own search finds, sorted by path; unknown keys and kinds are refused with the list of known ones. `files(folder?)` lists a folder and the folders below it. |
| FR-SC-182 | `file(ref)` takes an id, a path or a file name; a name two files share is refused with both paths, an unknown one with the nearest names. `history(ref)` gives each version (`version`, `revision`, `state`, `date`, `user`, `comment`), `whereUsed(ref)` and `contains(ref)` the reference trees `{ path, version, qty, children }`. |
| FR-SC-183 | `checkOut()` checks the open document out when the run ends well; refused at the call when there is no vault file on screen, it is checked out by someone else, its state cannot be checked out, or the vault has a newer version than the one on screen. Checked out to this user already = nothing to do. |
| FR-SC-184 | `checkIn(comment, { keep })` checks the open document in after the run's changes are applied (the next version, or no new version when nothing changed); refused at the call when the vault wants a comment and gets none, or the document is not checked out to this user and `checkOut()` was not called first. The console says the version made. |
| FR-SC-185 | A run that changes a vault document that is read-only and does not check it out still changes it on screen, and the console says that Save will not reach the vault until it is checked out. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC12c-1 | A vault with Plate.mcadprt, Pin.mcadprt, Box.mcadasm (uses both) and a drawing | `search("plate")` finds Plate; `search({ kind: "assembly" })` finds Box; `search({ colour: "red" })` is refused naming the known keys |
| AT-SC12c-2 | Same vault, Pin checked in twice | `history("Pin.mcadprt")` gives versions 1 to 3 with their comments; `whereUsed("Pin.mcadprt")` gives Box; `contains("Box.mcadasm")` gives Plate and Pin |
| AT-SC12c-3 | Two files named Plate.mcadprt in two folders | `file("Plate.mcadprt")` is refused naming both paths; `file("a/Plate.mcadprt")` works |
| AT-SC12c-4 | A part from the vault, checked in; a macro calls `checkOut()`, adds a feature and `checkIn("Added a hole")` | the vault has a new version with that comment and the feature; the part is checked in again |
| AT-SC12c-5 | The same with the part checked out by someone else | the run stops at `checkOut()` naming the user; nothing changes |
| AT-SC12c-6 (smoke) | A browser vault, a part added and opened from it, a macro with `checkOut()` and `checkIn("x")` | version 2 in the vault |
| AT-SC12c-7 (hands-on) | Vault explorer next to the Macros window: a macro that lists every released part and its revision, then checks the open part out, changes a variable and checks it in | the list matches the explorer; the explorer shows the new version |

### 15.12 SC12d: studies from macros

A macro sets up studies of a part the way the Simulation tab does and solves them. The study lives in the part (`PartDoc.studies`), so the tab shows it after the run and Undo takes it back with the rest. Solving goes to the page (the sandbox has no solver): the page builds the part as the run has it, runs the same passes the tab would in a solver worker, and answers with the main numbers; the run's clock stops meanwhile. Parts only; flow studies, assemblies, loads from other studies and 3D printed sections are refused by name.

| ID | Requirement |
| --- | --- |
| FR-SC-190 | `part.studies()` lists `{ name, kind, supports, loads }`; `part.study(name)` gives a study or null; `part.newStudy(kind = "static", name?)` adds a static, modal, buckling or thermal study (a name in use is refused); `removeStudy(study)`. |
| FR-SC-191 | A study handle adds items named as on the tab: `fixed`, `sliding`, `force` (a number or text with a unit pushes into the faces, `[x, y, z]` N acts along the axes), `pressure`, `gravity` (static, modal, buckling); `temperature`, `convection` (`"all"` = every open face), `radiation`, `heat` (`"body"` = the whole part) (thermal); an item that does not fit the kind is refused naming it. `set({ passes, modes, ambient, accuracy })`, `items()`, `remove(item)`. |
| FR-SC-192 | `await part.solve(study)` gives `{ study, kind, passes, converged, errorPct, seconds }` plus static: `maxStress`, `maxDisplacement`, `safetyFactor`, `reaction`, `cases`; modal: `frequencies`, `rigidModes`, `massKg`; buckling: `factors`, `reversed`; thermal: `maxTemp`, `minTemp`, `heatIn` (and `time` for a warm-up). |
| FR-SC-193 | A solve with no material, a material missing what the study needs, no support or load, or a face that is gone stops the run with a plain message; nothing is applied. A run on files, a custom feature and the assistant cannot solve. |

| ID | Case | Pass |
| --- | --- | --- |
| AT-SC12d-1 | Steel bar 200 × 20 × 10 held at one end, 100 N across the 20 mm side at the other | tip displacement within 8 % of FL³/3EI; reaction 100 N; safety factor = 235 / highest stress |
| AT-SC12d-2 | Same bar, modal | first frequency within 5 % of the cantilever's 1.875² √(EI/ρA) / 2πL² |
| AT-SC12d-3 | Same bar, thermal: 20 °C at one end, 5 W at the other | highest temperature within 3 % of 20 + QL/(kA); heat in 5 W |
| AT-SC12d-4 | Column 10 × 10 × 300 held at its foot, pushed at its top | lowest buckling factor within 6 % of π²EI/(4L²) / load |
| AT-SC12d-5 | Items listed, settings and removal; "2 bar" and gravity stored in the tab's units | 0.2 MPa; [0, 0, −9807] mm/s² |
| AT-SC12d-6 | Refusals | no material, a flow study, a load on a modal study, a run that cannot solve: each a plain message, no solve made |
| AT-SC12d-7 (smoke, hands-on) | The app: a macro makes the bar, sets up the static study and solves it; then a thermal study | stress near 30 MPa and tip near 0.19 mm; the study on the Simulation tab; the thermal rise matches QL/(kA) |

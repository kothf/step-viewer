# Long work on big projects: test list

What a person meets after hours on one project: hundreds of parts, many edits, many undos and redos, several
documents open, saves and reopens, and the memory all of that takes. Every check runs through the interface of the
packaged app (`window.__sv` only read). Runner: `tests/human/longwork.mjs` (`ONLY` = section letters, `HT_OUT` for
the report `longwork.md` and pictures). Fixtures: `tests/fixtures/big/make-bigasm.ts` (big-a = 500 components,
big-b = 2000) and `tests/fixtures/big/make-big.ts` (a plate STEP with many counterbored holes).

Memory is measured two ways: the page's JavaScript heap after a forced garbage collection (Chrome DevTools protocol
`HeapProfiler.collectGarbage` + `Runtime.getHeapUsage`) and the resident memory of all browser processes (workers
included). Speed is wall time in the cloud container's software renderer; frame rates there say little, so only
times of model work (edit, undo, build) are compared.

Pass numbers were set before any fix was written.

First run (2026-12-23, 1.1021.0): A1–A5, B1–B4, C1, C3–C5 at 500 and 2000 components, E1–E3, F2 (part and assembly), G1–G3 pass after the fixes of 1.1021.0. Before them B2 grew by the body's size per step (a 4 MB body: 180 → 912 MB after 200 edits) and B4 failed (a rename on a 5 MB multi-body STEP part took 7.8 s; now about 0.4 s). Second run (same day): B5, C2, D1–D3, F1 and F3 pass too (report `long-work-2/longwork.md`); B5 compares the reopened document by value, since the file keeps its keys in its own order, and Save as gives the part its file's name.

## A. Long part session

| ID | Steps | Pass | When it fails |
|---|---|---|---|
| A1 | New part, sketch a rectangle, extrude, then 120 edits through the Modify box / property panel (depth, sketch dimension, fillet radius in turn) | every edit rebuilds; no page error | find the edit that breaks, make it a unit test, fix |
| A2 | Undo all 120 steps with Ctrl+Z, then Redo all with Ctrl+Y | after undo all the document equals the one after the extrude; after redo all it equals the last one, byte for byte (`JSON.stringify` of `__sv.model.doc()`) | look at which step does not come back; fix the store or the command that changed the document outside it |
| A3 | Undo past 200 steps (make 230 edits, then undo until the button is off) | the last 200 steps come back, the button turns off and says why, nothing else changes | undo depth / label |
| A4 | JavaScript heap after A1–A3 against before A1 | grows by less than 60 MB | heap snapshot, find what holds the steps |
| A5 | Time of one edit (value typed to rebuilt model) at step 1 and at step 120 | step 120 is no more than 1.5 × step 1 | profile what grows with the history |

## B. Part holding imported geometry

A part made from a STEP file (File ▸ Make part from model) keeps the body as BREP text inside the document, so
every undo step that copies the whole document copies the body too.

| ID | Steps | Pass | When it fails |
|---|---|---|---|
| B1 | Make part from the plate STEP; add a sketch and a cut; 50 edits of the cut depth | each edit rebuilds | as A1 |
| B2 | Heap growth over the 50 edits | less than 3 × the document size in total (the steps must not each hold their own copy of the body) | keep large unchanged strings once in the undo history |
| B3 | Undo all, redo all | same documents byte for byte as A2 | as A2 |
| B4 | Time of an edit and of an undo | each under 300 ms of store work (`DocStore` change/undo, measured in node on a 4 MB body) | avoid stringifying the whole document more than once per change |
| B5 | Save, close, reopen; then undo | the reopened part equals the saved one; undo history starts empty; Undo is off | — |

## C. Big assemblies (500 and 2000 components)

| ID | Steps | Pass | When it fails |
|---|---|---|---|
| C1 | Open big-a (500), drag 30 components one after another with the mouse | each drag is one undo step; components land where dropped | — |
| C2 | Hide/show 20 components from the tree, colour 10, suppress 10 | each is one step; the view follows | — |
| C3 | Undo all (70 steps), redo all | the document after undo all equals the opened one, after redo all the last one | as A2 |
| C4 | Time of one move's undo at 500 and at 2000 components | under 3 s at 500, under 8 s at 2000 (it rebuilds the view) | profile `step` → `renderAll` / `rebuild` |
| C5 | Heap after C1–C3 against just after opening | grows less than 80 MB | as A4 |
| C6 | Same on big-b (2000) with 30 moves + undo/redo all | no page error, documents equal | — |

## D. Assemblies of imported parts

An assembly made from a multi-body STEP (File ▸ Simulate board / fromModel, or Insert component of STEP files) keeps
one part with an imported body per component inside the assembly document.

| ID | Steps | Pass | When it fails |
|---|---|---|---|
| D1 | Make an assembly from the as1-oc-214 STEP; 60 moves of its components | each one step | — |
| D2 | Heap growth over D1 | less than 3 × the assembly document size | as B2 |
| D3 | Undo all, redo all | same documents byte for byte | as A2 |

## E. Several documents open

| ID | Steps | Pass | When it fails |
|---|---|---|---|
| E1 | Open a part (session A), big-a, and a second part; switch tabs 30 times | each tab comes back with its own undo history (Undo label unchanged) | park/resume |
| E2 | Undo in each tab after the switches | undoes that tab's last step only | — |
| E3 | Heap after the 30 switches against after the first round | grows less than 40 MB | look for listeners or meshes kept per switch |

## F. Saving after a long session

| ID | Steps | Pass | When it fails |
|---|---|---|---|
| F1 | Save big-a after C1–C3, close it, open the saved file | opens with the same components and placements; no page error | — |
| F2 | The unsaved-changes mark after save, after an edit, after undoing that edit | clean, dirty, clean | — |
| F3 | Close all with an unsaved part | asks once; Cancel keeps it open with its history | — |

## G. Open and close many times

| ID | Steps | Pass | When it fails |
|---|---|---|---|
| G1 | Open and close big-a 6 times | heap after the 6th close within 60 MB of after the 1st; resident memory within 400 MB | heap snapshot of retained viewer/batch objects |
| G2 | Workers alive after G1 | no more kernel workers than after the 1st round | spare/pool hand-back |
| G3 | Open time of the 6th round against the 1st | no slower than 1.5 × | — |

## What to do after a failed run

1. Write the failing check down with its numbers and picture in `longwork.md`.
2. Reproduce it in the smallest place it shows (a node unit test for the store, a bench for the kernel).
3. Fix it, run that unit test, then run the whole section again; a fix that moves another section's numbers is not done.
4. Put the numbers of the run before and after the fix in the release notes.

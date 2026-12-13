# MöbiusCAD AI Engineering Assistant: Functional Requirements Specification

| | |
| --- | --- |
| Document | FRS-MCAD-AI, Functional Requirements Specification for the AI engineering assistant |
| Version | 0.1 |
| Date | 2026-12-12 |
| Owner | Andrey Dumchin |
| Source | Andrey's specification FRS-AI-13.1 "AI Engineering Assistant for MöbiusCAD", rewritten here in the app's own terms |
| Product baseline | MöbiusCAD 1.935.0 (parametric parts, assemblies, drawings, PCB view, analyses, scripting API and macros, desktop app) |
| Status | AI1 in work. Later phases are built slice by slice, one release each. |

---

## 1. Introduction

### 1.1 Purpose

An engineer should be able to say what they want ("a NEMA 17 motor plate, 5 mm thick, with four M3 slots"), see the part it gives, change its sizes, and keep it as ordinary features they can edit by hand. Later the same assistant reads a drawing into a part, lays out drawings and checks a part for manufacturing.

### 1.2 Scope

In scope: language model providers the user brings a key for, an Assistant panel, text to part and edits of the open part through the scripting API (docs/FRS-scripting.md), repair of failed scripts, review before the change is kept, parameters, drawing help, drawing to part, manufacturability checks and board-in-enclosure checks.

Out of scope: a hosted model or any service paid by us (the user brings their own key or runs a local model), training on users' models, and the assistant clicking the user interface.

### 1.3 Design rules

1. **The model writes a macro, never geometry.** Every result is a script for the existing `mc` API, run in the existing sandbox worker (FR-SC-040..045). What it makes are ordinary features: a sketch, an extrude, a fillet, with names in the tree.
2. **The kernel is the judge.** A script that throws or leaves a failed feature is sent back to the model with the error and its line, at most 3 times. The user sees a result only when it builds, or a plain message when it did not.
3. **One undo step.** A kept result is one step named "AI: <request>". Discard leaves the document as it was, with no redo step.
4. **Sizes stay editable.** The model is told to put every main size into a global variable; the Parameters card edits those variables without asking the model again.
5. **The key stays with the user.** Keys are stored on the device only, encrypted with a key the browser keeps non-extractable; requests go only to the provider's address the user set. Nothing is sent until the user presses Send.
6. **Nothing runs until asked.** With the panel never opened, the assistant loads no code and makes no connection.

### 1.4 Terms

| Term | Meaning |
| --- | --- |
| Provider | Where requests go: OpenRouter, OpenAI, Anthropic, Google Gemini, an OpenAI-compatible gateway (OpenPort gateway, LiteLLM and the like) or a local server (Ollama, LM Studio). |
| Fast model / Reasoning model | Two model choices per provider: fast for short edits and chat, reasoning (and vision) for whole parts, drawings and audits. |
| Request | One message of the user in the Assistant panel. |
| Try | One answer of the model and its run in the sandbox. A request makes 1 to 4 tries (the first and up to 3 repairs). |
| Review | The state after a try built: the result is in the document, old geometry is shown as an amber ghost, and Keep / Discard decide. |

---

## 2. Baseline

| What exists | Where | What the assistant uses it for |
| --- | --- | --- |
| Scripting API `mc`, part/assembly/drawing builders | src/script/api.ts | What the model writes |
| API declarations and reference | docs/mc.d.ts, src/script/apiDocs.ts `declarations()` | The model's instructions |
| Sandbox worker, time limit, checks | src/script/runner.ts `runInSandbox` | Runs each try |
| One undo step, discard with no redo | src/model/doc.ts `DocStore.change`, `mark`, `collapse`, `discardSince` | Keep / Discard |
| Global variables and expressions | src/model/params.ts | Parameters card |
| Settings dialog | src/prefsUi.ts | Assistant page (providers, keys, models) |

---

## 3. Phases and release plan

| Phase | Content | Done when |
| --- | --- | --- |
| AI1 | Providers and keys (Settings ▸ Assistant, Test connection), Assistant tab in the right panel with header button and status dot (Ctrl+I), text to part and edits of the open part through macros, up to 3 repairs, review (Keep / Discard, amber ghost of the old geometry with an opacity slider), Parameters card, script drawer with Run my edit, progress stages and Stop | AT-AI1-1..10 pass |
| AI2a | Selection-aware edits (picked faces and edges with their kind, centre, normal or axis, radius and length go with the request; `mc.selection()` gives them to the script), right-click "Edit with Assistant…" and "Round or chamfer with Assistant…" on a face or edge, quick prompt (Alt+Space) by the pointer, context chips above the composer (part, picks with ×, size of the request in tokens) | AT-AI2-1..5 pass |
| AI2b | View picture with the metadata-only lock, slash commands, conversation history per document | AT-AI2-6..8 pass |
| AI3 | Manufacturability audit (FDM, SLA, 3-axis CNC, sheet metal): kernel checks that work without any key (wall thickness, sharp inside vertical corners, overhangs, deep narrow pockets, bend radius), issue cards linked to faces, Locate, Fix with Assistant; the model only explains | AT-AI3-1..6 pass |
| AI4 | Drawing assistant: title block fill (envelope, mass, scale, date; typed fields kept), view layout proposal (standard views plus a section where there are inside bores), dimensions placed without overlaps | AT-AI4-1..3 pass |
| AI5 | Drawing to part: PDF, PNG, JPG and DXF in; page picker; feature table with Verified / Inferred / Missing marks; Build when the missing values are typed; inch drawings scaled by 25.4 and said so; views of the result compared with the drawing | AT-AI5-1..4 pass |
| AI6 | Board in enclosure: a Gerber board outline and drills against an enclosure part: clearance, collisions, standoff positions | AT-AI6-1..2 pass |

Limits named up front:

- The quality of what a model writes depends on the model. Tests use a scripted stand-in server that answers like an OpenAI-compatible provider; real providers are checked by hand when a key is at hand. No claim is made that any model gets a given part right.
- Browsers call providers directly, so a provider must allow cross-origin requests: OpenAI, Anthropic (with its browser header), Gemini and OpenRouter do; Ollama needs `OLLAMA_ORIGINS` to list the app's address, which the Settings page says.
- "OpenPort" is a tool-governance protocol (arXiv 2602.20196), not a model provider. AI1 treats an OpenPort gateway as an OpenAI-compatible base URL; its manifest is read in AI2 only if a gateway really serves one.
- Keys are encrypted at rest with a browser-held key; any code running in the app's own page can still use them, as with every in-browser key. The desktop app's OS keychain is a later step.
- AI1 sends text only (no view pictures). From AI2b a picture is sent only when the user turns it on (Settings ▸ Assistant ▸ Privacy, or the Picture chip above the request box); the metadata-only lock is the default. Old messages are sent without their pictures, and pictures are never kept with the conversation.
- The conversation is kept per part in this browser (localStorage, 20 parts, 40 cards and 60,000 characters of model messages each); assemblies, drawings and an empty window keep none.
- AI1 changes parts. Assemblies, drawings, selection-aware edits, audits and drawings in come in AI2 to AI6.

---

## 4. Functional requirements

### 4.1 Providers and keys (AI1)

| ID | Requirement |
| --- | --- |
| FR-AI-001 | Settings ▸ Assistant lists providers: OpenRouter, OpenAI, Anthropic, Google Gemini, OpenAI-compatible gateway (OpenPort and others), Local (Ollama, LM Studio). Each has a base URL (filled for the cloud ones, editable for gateways and local), a key field (masked, Show toggle; optional for local) and two model fields, Fast and Reasoning. |
| FR-AI-002 | Test connection sends one small request to the provider's model list (or a one-word chat where there is none), shows the round trip in ms or the provider's error in plain words, and fills the model suggestions. |
| FR-AI-003 | Keys are kept only on the device: AES-GCM ciphertext in localStorage `mc:aiKeys`, the AES key a non-extractable CryptoKey in IndexedDB `mc-ai`. Settings files (src/settingsFile.ts) never hold them. Requests go only to the base URL of the chosen provider. Clear key removes it. |
| FR-AI-004 | The request to the model uses the Reasoning model for a new part or a change of several features, the Fast model for one-line edits (fewer than 12 words with a part open); the panel says which model answered. |
| FR-AI-005 | (AI2) Before sending, the panel shows what goes with the request (part summary, selection, picture) and its size in tokens; the lock keeps pictures out. |

### 4.2 Text to part (AI1)

| ID | Requirement |
| --- | --- |
| FR-AI-010 | A request with no part open makes a new part; with a part open it changes it. The model gets: the `mc` API declarations, rules (millimetres and degrees, sizes as global variables, no `import`, end with `await p.build()`), the part's features, variables, box and volume, and the conversation so far. |
| FR-AI-011 | (AI2) Picked faces and edges go with the request by name, kind, centre, normal or axis and radius, so "add a 2 mm lip around this face" changes those. |
| FR-AI-012 | After a try builds, the Parameters card lists the global variables the try added or changed (name, value field with unit). Changing a value changes the variable and the part rebuilds; no request is sent. During review the change joins the "AI:" step. |
| FR-AI-013 | Keep makes the try one undo step "AI: <first words of the request>"; Discard throws it away with no redo step (a new part is closed). Ctrl+Z after Keep brings back the exact document from before the request. |
| FR-AI-014 | A try fails when the script throws, the document check fails or a feature fails to build. The next try sends the script, the error and its line, and the failed features' messages. After 4 tries in all the panel says what the last error was and the document is unchanged. |
| FR-AI-016 | (AI2) A request may start with a command: `/new <request>` makes a new part even with one open, `/fast` and `/deep <request>` choose the model, `/picture` turns the view picture on or off, `/clear` forgets this part's conversation, `/help` lists them. Typing `/` lists the commands (arrows, Tab completes); an unknown command or a missing request is said in the conversation and nothing is sent. |
| FR-AI-017 | (AI2) Each part keeps its own conversation: switching documents shows that document's conversation, reopening the part brings it back, New conversation forgets it. A new part a request made takes the conversation along; Discard gives it back to the part before. |
| FR-AI-015 | Stop (button or Esc in the panel) ends the request at once: the network request is aborted and a running script's worker is ended. |

### 4.3 Manufacturability audit (AI3)

| ID | Requirement |
| --- | --- |
| FR-AI-040 | Process presets FDM, SLA, 3-axis CNC milling and sheet metal, each a set of kernel checks with limits the user can change: minimum wall, inside vertical corner radius against tool radius, overhang angle against the build direction, pocket depth against width, bend radius against thickness. The audit runs without a key. |
| FR-AI-041 | Each finding is a card with its measured value and the limit (e.g. "Wall 0.62 mm, at least 1.00 mm"), grouped Critical / Warning / Advice; Locate turns the view to it and lights the faces; Fix with Assistant fills a request. |
| FR-AI-043 | How the checks measure (AI3): wall = rays from four points of every triangle straight into the material to the first face met facing back (within 60°), faces that face each other across a thin wall make one finding; inside vertical corner = a straight edge along the tool axis between two flat faces meeting concave (sharp = Critical), or a concave part cylinder along the axis with a radius under the tool's (Warning; whole holes are drilled and left out); pocket = a flat floor facing the tool whose neighbours all rise above it, depth = the highest neighbour point, width = its narrowest extent over 12 directions, above 0.75 × the limit Advice, above it Warning; overhang = triangles facing down more than the limit from vertical (0.5° allowed), the bed (lowest faces facing down) left out, under 0.5 mm² not reported; bend = a bend's inside radius under k × the thickness. Limits named at the start: walls of curved shells are measured on their triangles; draft walls, threads and undercuts are not checked. |
| FR-AI-042 | (AI6) Board in enclosure: clearance in mm between the board outline, its tallest parts and the enclosure; collisions lit; standoff positions proposed at the board's mounting holes. |

### 4.4 Drawings (AI4, AI5)

| ID | Requirement |
| --- | --- |
| FR-AI-030 | Propose views: the standard three plus a section through inside bores, placed inside the sheet; dimensions from the model items without overlapping other dimensions or views. |
| FR-AI-031 | Fill empty title block fields (name, envelope L × W × H, mass with the material, scale, date); fields the user typed stay. |
| FR-AI-032 | How the drawing assistant works (AI4), without a key: on an empty sheet it places the standard three views; where the model has inside bores along a standard axis it adds a section whose plane holds the most bore axes (the view the bores are seen end-on from first, else the larger view); it adds the model's dimensions to views that have none; then it checks the sheet (views apart, inside the frame and clear of the title block; dimension texts clear of each other, of other views and of the title block) and when something clashes tries the next smaller scale (two steps at most) and the other section. Name, material, mass and scale already follow the model in the title block and are left so; empty Date, Author and Company are filled (today, Settings ▸ Drawings); an overall size note "Overall size L × W × H mm" goes above the title block. Everything is one Undo step; a second run adds nothing it added before. Limits named at the start: bores off the standard axes get no section; dimensions are the model's own items, not a full dimensioning scheme. |
| FR-AI-020 | Drawing in: PDF, PNG, JPG, DXF; a multi-page PDF shows page thumbnails to pick from. |
| FR-AI-021 | The model reads the drawing into a feature table (stock, extrudes, pockets, holes, fillets, units, projection); each row Verified, Inferred or Missing; Build is enabled when no row is Missing. |
| FR-AI-022 | After Build the part's front, top, right and isometric views are compared with the drawing; a table marks matched and inferred features. |
| FR-AI-033 | How Part from a drawing works (AI5): a PDF page (picked from thumbnails), PNG or JPG goes to the model as a picture; a DXF is read here (lines, circles, arcs, texts, $INSUNITS) and its picture and texts go along. The model answers with a feature table only, never a script: the stock (block L × W × H with its corner at the origin, or cylinder D × H about Z), holes (Ø, depth or through, centres), rectangular pockets (corner, size, depth), a fillet on the block's vertical corners and a chamfer on its top edges, plus units and projection. Every value is marked Verified (a dimension on the drawing), Inferred (read off the picture or a note) or Missing; values typed or changed here are marked Typed. Build is off with its reason while any value is Missing or bad; the table can also be filled by hand with no key. Build makes the part from the table by a fixed script (sizes as global variables, so the Parameters card edits them), in one Undo step "AI: Part from a drawing", with Keep / Discard as for any other request. Inch drawings are multiplied by 25.4 and a note says so. After Build the panel shows the part's box and volume against the table's, a row per feature (made / missing) and the front, top, right and isometric views beside the drawing. Limits named at the start: only the shapes above (other features are left to a follow-up request in words); the model's reading is not checked against the drawing beyond the marks; a drawing with several parts is read as one. |

### 4.5 The Assistant panel (AI1 unless marked)

| ID | Requirement |
| --- | --- |
| FR-AI-UX-001 | A header button "Assistant" (Ctrl+I) opens the Assistant tab of the right panel. Its dot: green = provider set, amber = no provider or key (the panel offers to set one up), blue and moving = a request is running. |
| FR-AI-UX-002 | (AI2) Right-click on a face or edge: Edit with Assistant…, Round or chamfer with Assistant…, Check manufacturability here. |
| FR-AI-UX-003 | (AI2) Alt+Space opens a one-line prompt by the picked item. |
| FR-AI-UX-004 | The panel: head (provider · model, New conversation, Settings), conversation (requests and answers, each result as a card), composer (auto-growing text field, Send on Enter, Shift+Enter = new line, Stop while running, stage line "1/3 Writing the script…", "2/3 Building…", "3/3 Checking…", "Repair 1 of 3…"). |
| FR-AI-UX-010 | Review: the result is in the view, the old geometry as a faint amber ghost with its edges; a bar at the bottom of the view holds Keep (Enter), Discard (Esc) and a slider for the ghost's opacity. |
| FR-AI-UX-011 | Parameters card (FR-AI-012) under the result: name, number field, unit; Reset puts back the values the model gave. |
| FR-AI-UX-012 | Script drawer, folded by default: the script, Copy, an editable copy and Run my edit, which runs it without the model. |

---

## 5. Non-functional requirements

| ID | Requirement |
| --- | --- |
| NFR-AI-001 | Model scripts run in the macro sandbox (no network, no DOM, no storage) with a limit of 10 s of the script's own time per try. |
| NFR-AI-002 | Everything sent and shown is in millimetres and degrees; inch drawings (AI5) are scaled by 25.4 and the panel says so. |
| NFR-AI-003 | With a local provider (http://localhost…), no request leaves the machine. |
| NFR-AI-004 | Until the panel opens, no assistant code is loaded and no connection is made. |
| NFR-AI-005 | Every new string has a Russian entry; model answers are shown as the model wrote them. |

---

## 6. Acceptance tests

Reference part for AI1, an L bracket: base 60 (X) × 40 (Y) × 4, upright 60 × 4 standing on the base's back edge up to height H, two Ø5.5 through holes in the base. By hand, H = 30: 9,600 + 6,240 − 2·π·2.75²·4 = 15,649.934 mm³; H = 40: 9,600 + 8,640 − 2·π·2.75²·4 = 18,049.934 mm³. Limit named here: variables drive sizes and depths; sketch centres are fixed numbers once placed (the scripting API dimensions sizes and fixes centres), so the prompt tells the model to place sketches so that a size change keeps them right.

| ID | Test | Pass |
| --- | --- | --- |
| AT-AI1-1 | Stand-in provider answers with the bracket script; Send "L bracket 60×40×30, 4 mm thick, two M5 holes" | Volume 15,649.934 mm³ within 1e-6; review bar shown; the request carried the API declarations and the rules |
| AT-AI1-2 | First answer fillets a 15 mm plate's edges at 25 mm, second at 5 mm | Second request holds the error and its line; result kept after one repair; with 4 failing answers the panel shows the last error and the document is unchanged (JSON equal) |
| AT-AI1-3 | Parameters card: H 30 → 40 | No request sent; volume 18,049.934 mm³; rebuilt within 1.5 s in headless Chromium |
| AT-AI1-4 | Keep, then Ctrl+Z | One step "AI: …"; document JSON equal to before the request |
| AT-AI1-5 | Discard | Document equal to before, no redo step; a new part made by the request is closed |
| AT-AI1-6 | Each provider's request (unit test with a stand-in fetch) | URL, headers and body as the provider documents: OpenAI-style `Authorization: Bearer`, Anthropic `x-api-key` + `anthropic-version` + browser header, Gemini `x-goog-api-key`; no other address called |
| AT-AI1-7 | Key storage | localStorage holds no plain key; an exported settings file holds none; Clear key removes it |
| AT-AI1-8 | Answers with `while(true){}` and with `fetch(...)` | Stopped at 10 s / "fetch is not defined", sent back as errors, page keeps working |
| AT-AI1-9 | Start-up | No assistant chunk fetched and no worker started before the panel opens |
| AT-AI1-10 | Stop during a slow answer | Request aborted within 0.5 s, document unchanged, panel ready again |
| AT-AI2-1 | Plate 60 × 40 × 10 (extrude of a centred rectangle), one vertical edge picked; stand-in answers `p.fillet(mc.selection().edges, 3)`; Send "round this edge 3 mm" | The request holds the edge's two face names, kind line, length 10; volume 24,000 − 10·(9 − 9π/4) = 23,980.686 mm³ within 1e-6 |
| AT-AI2-2 | Right-click that edge ▸ Round or chamfer with Assistant… | A one-line prompt opens by the pointer with "Round these edges " typed and focus in it; Enter sends with that edge; Esc closes it and the view has focus again |
| AT-AI2-3 | Alt+Space with the top face picked | The prompt opens and names "1 face"; with nothing picked it says "the whole part" |
| AT-AI2-4 | Context chips | Part name and "1 edge" shown; × on the pick chip sends the next request without it (no "Picked" in the request, `mc.selection()` empty); the token estimate equals the request's characters ÷ 4 rounded to 100 |
| AT-AI2-6 | Picture on, Send "make it taller" | The provider gets the request text plus one JPEG of the view (longest side ≤ 1024 px) in its own format (OpenAI image_url, Anthropic image block, Gemini inline_data); the token estimate grows by 1,100; with the lock on no image goes and the card says nothing of a picture |
| AT-AI2-7 | `/` in the box, then `/new plate 20 × 20 × 2` with a part open, `/fast`, `/nope` | The list shows the six commands; `/new` makes a second part and leaves the first unchanged; `/fast` alone says the request is missing; `/nope` says there is no such command; neither sends anything |
| AT-AI2-8 | Ask on part A, open part B, ask, go back to A; reload the page and open A | A shows only its own cards, B only its own; after the reload A's cards and model messages come back; New conversation on A forgets it after a reload too |
| AT-AI2-5 | Russian UI | Every new label, chip and menu item in Russian |
| AT-AI3-1 | FDM, plate 60 × 40 × 4 with a fin 0.6 thick, 20 high, 30 long on top; the plate alone | One Critical "Wall 0.60 mm, at least 0.80 mm" holding both fin sides (0.60 within 0.01); the plate alone: no wall finding; no key set |
| AT-AI3-2 | 3-axis CNC, tool R 3, block 60 × 40 × 20 with a pocket 30 × 20 × 10: sharp corners, then R 2, then R 4 vertical fillets | Sharp: 4 Critical inside corners; R 2: 4 Warnings "Corner radius 2.00 mm, at least 3.00 mm"; R 4: no corner finding |
| AT-AI3-3 | FDM, build direction +Z, a T (post 10 wide, 20 high, bar 30 wide on top) and the same with 45° chamfers under the bar | T: Warnings "Overhang 90°, at most 45° from vertical" on the two undersides of the bar, the bed face not reported; chamfered at 45°: no overhang finding |
| AT-AI3-4 | 3-axis CNC, block 60 × 40 × 60 with a pocket 30 × 10 × 50 | One Warning "Pocket 50.00 mm deep, 10.00 mm wide: 5.0 × the width, at most 4.0 ×"; a pocket 30 × 10 × 35: Advice (3.5 ×) |
| AT-AI3-5 | Sheet metal, thickness 2, bend radius 1; then radius 2 | One Warning "Bend radius 1.00 mm, at least 2.00 mm" lighting the bend's faces; radius 2: none |
| AT-AI3-6 | Panel: Check manufacturability with no key, Locate, Fix with Assistant, the part changed after a check, Russian UI | Cards grouped Critical / Warning / Advice with value and limit; Locate lights the faces and turns the view to them; Fix fills the request with the finding and picks its faces; a change marks the list out of date with Check again; every label in Russian |
| AT-AI4-1 | Plate 120 × 80 × 20 with two Ø10 through holes along Z at (±35, 0); new A3 ISO first-angle drawing, empty sheet; Complete drawing with no key | Front, top and right views and section A-A whose plane is y = 0 (within 0.01 mm), cut from the top view; every view inside the frame, apart from the others and clear of the title block; one Undo step, Ctrl+Z gives the drawing JSON back |
| AT-AI4-2 | Same drawing: dimensions | Model dimensions on the views; 0 dimension texts overlapping each other, another view or the title block; a second run adds no view, dimension or note |
| AT-AI4-3 | Title block: Author typed "A. Test", material AISI 304 (7.93 g/cm³) | Author stays "A. Test"; Date = today; Mass shows 1.498 kg ((120·80·20 − 2·π·5²·20) mm³ × 7.93 g/cm³ = 188,858.41 mm³ → 1.4976 kg); note "Overall size 120 × 80 × 20 mm"; a typed date is kept; the dialog and toast in Russian |
| AT-AI5-1 | PNG of plate R1: 100 × 60 × 10, 4 × Ø8 through at (10, 10), (90, 10), (10, 50), (90, 50), pocket 40 × 20 at (30, 20) whose depth the stand-in model reports Missing | Table shows the rows with their marks; Build is off and says "Pocket 1: depth is missing"; typing 4 turns it Typed and Build on; after Build volume 54,789.38 mm³ (60,000 − 4·π·4²·10 − 40·20·4), box 100 × 60 × 10; a new part tab, kept as one step; Discard closes it |
| AT-AI5-2 | Two-page PDF (page 1 a note, page 2 cylinder R3: Ø50 × 20 with a Ø10 through centre hole) | Two thumbnails; picking page 2 sends page 2's picture (checked at the stand-in server); Build gives 37,699.11 mm³ (π·25²·20 − π·5²·20), box 50 × 50 × 20 |
| AT-AI5-3 | Same plate drawn in inches (4 × 2.4 × 0.4 in, holes Ø0.315 in) | Note "Inch drawing: sizes × 25.4"; table shows mm; box 101.6 × 60.96 × 10.16 |
| AT-AI5-4 | R1 with fillet R5 on the vertical corners, filled by hand with no key; then a DXF of R1 in mm | Volume 54,574.78 mm³ (54,789.38 − (4 − π)·5²·10); compare rows all made, box and volume equal within 0.01 %; four view pictures; the DXF gives the drawing's texts to the model and its units are mm; Russian UI shows no English |

---

## 7. Visual interaction (AIV)

Andrey, 2026-12-13: "How do I interact with what I see on screen in the AI feature? Only with words? Maybe visual also somehow? … think carefully about UX/UI!" The assistant also takes what the user does on the model, and gives back things the user can grab on the model, not only text. Built one slice at a time, each released.

### 7.1 Phases

| Phase | Content | Done when |
| --- | --- | --- |
| AIV1 | Handles on the result under review: every length variable the result added or changed, with a plain value, gets an arrow on the face it moves; dragging it changes the variable (no request), the face follows the pointer, the label shows name and value; click or Enter types a value; arrow keys step it; hovering a handle lights its Parameters row and its face, and the other way round | AT-AIV1-1..6 pass |
| AIV2 | Sketch over the model: a pen to draw a circle, line, rectangle or free stroke on a face; the strokes go with the next request as places on that face ("a hole here", "cut along this") and as `mc.marks()` in the script | AT-AIV2 |
| AIV3 | Point and count: click several spots ("here, here and here"); numbered pins go with the request | AT-AIV3 |
| AIV4 | Variants side by side: "give me 3 options" builds them and shows small 3D views to compare and pick | AT-AIV4 |
| AIV5 | Pins on faces: the answer's remarks sit on the faces they are about, not only in the panel | AT-AIV5 |
| AIV6 | Lasso a region of the model to ask about it or change it | AT-AIV6 |
| AIV7 | Drop a picture (photo, sketch) onto a face as a reference for the request | AT-AIV7 |
| AIV8 | Voice while pointing: speak the request while clicking the model (the AI thread passed voice to this one) | AT-AIV8 |

### 7.2 Requirements (AIV1)

| ID | Requirement |
| --- | --- |
| FR-AIV-001 | While a result is under review, each variable of kind length that the result added or changed and whose value is a plain number (with or without a unit) gets a handle on the model. A variable made from other variables (`W/2`) gets none: it follows the ones it is made from. Angles and plain numbers get none in AIV1 (the Parameters card still takes them). |
| FR-AIV-002 | Where a handle goes is measured, not guessed: the part is built again in a separate kernel with the variable a little larger (10 % of its value, between 0.5 and 10 mm; smaller when that build fails), and faces are matched by name. A flat face that moves along its normal gives an arrow on its centre along that normal; a round face whose radius changes gives an arrow on its rim pointing out. The face that moves most wins; the rate (face travel per unit of the variable, e.g. 0.5 for a width centred on the origin) makes the face follow the pointer. A variable that moves no face gets no handle and its Parameters row says so. |
| FR-AIV-003 | A handle is an arrow in the assistant's own colour (violet, apart from the feature arrows' orange and the ghost's amber), the same size on screen at any zoom, drawn over the model, with a label by its tip: name and value ("H 30 mm"). |
| FR-AIV-004 | Dragging moves the face with the pointer along the arrow; the value snaps to a step that suits the zoom (Shift = finer), never below one step; the label shows the new value at once and the part rebuilds as the pointer moves (at most every 150 ms, and once more on release). No request is sent. All changes made during the review join the one Undo step "AI: …" on Keep; Discard takes them back with the result. |
| FR-AIV-005 | The label is a control: a click or Enter opens the Modify box to type a value (expressions allowed); ↑ / → add one step of 1 (in the value's unit), ↓ / ← take one off, Shift = 0.1, Page Up / Page Down = 10; Esc leaves the label for the Keep button. Screen readers hear "H, 30 mm, drag or use the arrow keys". |
| FR-AIV-006 | Hovering or focusing a handle lights its row in the Parameters card and the face it moves; hovering a Parameters row lights its handle and face. |
| FR-AIV-007 | A value that does not build (a feature fails that did not before) is put back to the last value that built, and the review says so in its status line: "H = 2 mm does not build: Fillet1 … Put back 4 mm." |
| FR-AIV-008 | While handles are being measured the review says "Finding handles on the model…"; then "Drag a violet arrow on the model or type a value." or, with none, nothing. Handles go when the review ends (Keep, Discard, another document). |

Limits named up front: AIV1 handles move flat faces along their normal and round faces radially. A variable that turns a face (an angle) or moves a face sideways only gets no handle. The handle follows the one face that moved most; when two faces move equally (a width centred on the origin moves both ends), the larger face wins.

### 7.3 Acceptance tests (AIV1)

Reference: the L bracket of section 6 under review (W 60, D 40, H 30, T 4 mm; base centred on the origin; upright `rect(0, 18, W, 4)` extruded H from z = 0).

| ID | Test | Pass |
| --- | --- | --- |
| AT-AIV1-1 | Measure the bracket's handles | H: the upright's top face, centre (0, 18, 30) within 0.01, along +Z, rate 1. T: the base's top face, along +Z, rate 1. W: an end face, along ±X, rate 0.5. D: a long side face of the base, along ±Y, rate 0.5 |
| AT-AIV1-2 | Drag the H arrow up by 10 mm | H = 40 mm in the label and the Parameters card; volume 18,049.934 mm³ within 1e-6; no request sent |
| AT-AIV1-3 | Focus the W label, press ↑ | W = 61 mm; volume 61·40·4 + 61·4·(30 − 4) − 2·π·2.75²·4 = 15,913.934 mm³ |
| AT-AIV1-4 | A plate 40 × 40 × 4 with a hole of diameter `Dh` = 10 mm (circle radius `Dh/2`) | The Dh handle sits on the hole's rim, rate 0.5; dragging it 1 mm outward gives Dh = 12 mm, volume 6,400 − π·6²·4 = 5,947.611 mm³ |
| AT-AIV1-5 | A plate 40 × 40 × `T` with its top edges rounded `R` = 2; type R = 30 in the label | The fillet fails, R goes back to 2, the status line says it did not build; the volume is as before |
| AT-AIV1-6 | Hover the H handle; hover the T row; Keep, then Ctrl+Z; Russian UI | H's row lit; T's handle lit; one Undo step gives the part as before the request; every new text in Russian; axe: nothing serious or critical |

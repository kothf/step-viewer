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
| AI6 | Board in enclosure: in an open assembly, the board component and its parts against the enclosure component: clearance, parts through a wall, board edge to wall, tallest part and room above, floor gap, mounting holes and the standoff each needs; works with no key; Add standoffs with Assistant writes the request for the enclosure part | AT-AI6-1..2 pass |
| AI7 | Explain my model: what fails and why, grouped by the feature that started it, with a cause and a next step for each, Show / Edit / Fix with Assistant, warnings, what is not built, a feature-by-feature outline; works with no key; Explain in words asks the model for a short plain explanation, which changes nothing. | AT-AI7-1..4 pass |
| AI8 | Check my study: a simulation study (static, modal, buckling, thermal) checked before and after solving with no key: what blocks the solve, what will give odd answers (singular stress at an edge or point, sliding supports only, gravity without density, a pressure above yield, a film coefficient no one uses), each with the command that fixes it; after solving a verdict in words (holds / thin margin / fails with the same safety factor the results show, large displacement, error), the lowest frequency, the load factor or the hottest point. Set up from words (needs a provider) writes a macro that makes the study, kept as one step. | AT-AI8-1..4 pass |
| AI9 | Tidy up my model: no key needed. Features left with default names get a name from what they do ("Boss 10 mm", "Fillet R3", "Hole M6 ×4"), sketches that are not fully defined get Fully define, the same plain length typed in several places can be linked to one variable, and unused or empty sketches and empty folders are shown. Each fix is one undo step; Clean up all does the safe ones in one step. | AT-AI9-1..4 pass |
| AI10 | Check my assembly: no key needed. In an open assembly, what keeps it from being placed right: nothing fixed, mates that cannot be met or lost their face, the same mate twice, mates between two fixed components, components that can still move (with how many ways) or have no mates, two copies of one part in the same place; Check for clashes lists overlapping pairs with their volume. Each line has Show and the fix (Fix, Mate, Edit, Suppress, Delete), one undo step each. | AT-AI10-1..4 pass |
| AI11 | Vault smart search: no key needed. The vault's search box reads a plain sentence in English or Russian ("released aluminium parts changed last week", "assemblies with bracket", "my drawings") into the conditions the Advanced search dialog has: kind, lifecycle state, checked out, revision, dates, data card values, files used inside, words. What it understood is shown as chips under the box, each one can be taken off; when nothing matches it offers the search without one condition, with how many files that finds. Ask the Assistant (with a provider) reads a sentence the rules could not, sending only the words and the vault's field, state and kind names. Then, one by one: cost and process estimate, generative lightweighting | AT-AI11-1..4 pass |
| AI12 | Cost and process estimate: no key needed. For the open part, what one part and a batch would cost by CNC milling, FDM printing, resin printing and laser cut and bent sheet metal, each with its lines (stock, machine time, set-up shared by the batch, finishing), the cheapest marked; a table of cost per part at 1, 10, 100 and 1000; every rate typed in the section and kept; Copy as CSV; Ask how to make it cheaper fills the request box. Then generative lightweighting | AT-AI12-1..5 pass |
| AI13 | Lighten my part: no key needed. From a solved static study of a part of one material, pockets with a floor (or windows through) in a flat plate face where the stress is low, ribs left round them, each pocket narrow enough that the plate's section keeps the safety factor asked for; cut by a macro as one undo step under review; after Solve the study again the safety factor before → after and the grams saved | AT-AI13-1..5 pass |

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
| FR-AI-042 | (AI6) Board in enclosure: clearance in mm between the board outline, its tallest parts and the enclosure; collisions lit; standoff positions proposed at the board's mounting holes. Built on the assembly, not on Gerber files: the board is the component with one flat plate square to X, Y or Z (guessed, can be changed), the enclosure any other component. Limits: a part wholly inside a wall is not seen as a clash (only parts crossing the wall's surface); distances use the display meshes (about 0.01 mm off on curves); a board at an angle to the axes is refused with a reason. |

### 4.3a Explain my model (AI7)

| ID | Requirement |
| --- | --- |
| FR-AI-050 | Failures are grouped by the feature that started them. A failed feature comes from an earlier failed one when it uses it (sketch, plane, axis, curve), when a face or edge it was picked on was made by it, or, when it has no body, lost a pick or uses a broken item, from the nearest failed feature above it; the chain is followed to the first. Each first cause is a card with the kernel's message and the features it brings down. |
| FR-AI-051 | Each first cause gets a cause from its code (a value that cannot be used, a lost pick, the sketch, too big for the geometry, nothing made, no body, uses a broken item, the kernel) with what it means and one thing to try. Show selects the feature, Edit opens it, Fix with Assistant writes the request into the box and sends nothing. |
| FR-AI-052 | A feature-by-feature outline of the part in plain sentences with its sizes (extrude depths, fillet radii, hole counts), each line marked builds / fails / warning / suppressed / below the rollback bar in words, not by colour alone. Warnings and the count of features not built are listed. |
| FR-AI-053 | Explain in words (needs a provider) sends the outline and the failures, never the model or a picture, and shows the answer in the UI language; the part is not changed. An answer older than the part says so. |
| FR-AI-054 | The What's wrong list in the view offers Explain with Assistant, which opens this section. Limits named at the start: causes come from the kernel's codes, so an unknown code reads "Error" with its message; the grouping is by references and order, not by redoing the build without each feature; the model's words are not checked. |

### 4.3b Check my study (AI8)

| ID | Requirement |
| --- | --- |
| FR-AI-060 | The Assistant panel's Check my study section shows the active study of the open part or assembly (static, modal, buckling, thermal; flow studies are out). It lists, worst first, what blocks the solve (no material, a material without the values the study needs, no support, no load, no heat source, no way out for the heat, an item with nothing picked) and what will give odd answers (a load or support on edges or points, only sliding or partly held supports, gravity on a material with no density, a pressure above the yield strength, a film coefficient outside 1 to 100,000 W/(m²·K), a material without a yield strength so no safety factor). Each line says why in plain words and has a button that runs the command that fixes it (Material, Fixed, Force, Add surroundings, Edit the item, Solve). Works with no key and changes nothing until a button is pressed. |
| FR-AI-061 | After a solve the section reads the results as shown on the Simulation tab, never solving again: static = a verdict from the lowest safety factor the results give (under 1 fails, 1 to 1.5 holds with a thin margin, 1.5 and up holds), the note that a singular peak is left out, a displacement over 1 % of the model's size, an estimated error over 5 %; modal = the lowest natural frequency and the rigid modes; buckling = the lowest load factor (under 1 buckles); thermal = the hottest and coolest temperature. Results older than the model or study say so, with Solve. |
| FR-AI-062 | Set up from words (needs a provider) sends the words with the part's face names and the macro API's study calls; the macro makes or changes a study with `part.newStudy` and its methods, never solves, and is kept or discarded as one undo step "AI: …" like any other request. Limits named at the start: the checks are rules about the set-up, not a check that the supports really hold every rigid motion (the solver says that); verdicts use the yield strength only (no fatigue, buckling or code factors); an assembly's materials come from its components and are not checked here. |

### 4.3c Tidy up my model (AI9)

| ID | Requirement |
| --- | --- |
| FR-AI-070 | The Assistant panel's Tidy up my model section lists, for the open part, with no key: features still named by default (Extrude1, Fillet2) with a name made from what they do (boss or cut and its depth, revolve angle, fillet radius, chamfer size, hole size and count, shell wall, pattern count; a sketch used by one feature is named after it, "Sketch_Boss_10mm", letters, digits and _ only so it still works in expressions like D1@Sketch_Boss_10mm); sketches not fully defined, with the count of free directions; sketches whose relations or dimensions conflict or whose model edges are lost; the same plain length typed in two or more features or sketch dimensions; sketches that nothing uses; empty sketches; empty folders. Each line says why it matters in plain words. |
| FR-AI-071 | Each line has its own fix, one undo step each: Rename (the name can be typed over first), Fully define (the sketch's own Fully define; when it adds nothing the line says to open the sketch), Edit, Link to a variable (a name field checked as typed; adds a global variable holding the value and makes every listed place use it, so the part does not move), Show, Delete (empty or unused sketches), Remove (empty folders). Clean up all = every rename, every Fully define that adds something, empty sketches and empty folders in one undo step "Clean up the model"; linking and deleting sketches that hold curves are left to the user, and the section says so. |
| FR-AI-072 | Name with Assistant (needs a provider) puts a request into the box with the feature list and sends nothing. Limits named at the start: names come from rules, in the UI language at the time they are given, and are never checked by a model; repeated sizes are lengths only (no angles, counts or expressions), within 1e-6 mm; only sketches are checked for being unused; suppressed features and features below the rollback bar are left as they are; renaming changes the names that expressions use (D1@Sketch1) the same way the tree's Rename does. |

### 4.3d Check my assembly (AI10)

| ID | Requirement |
| --- | --- |
| FR-AI-080 | The Assistant panel's Check my assembly section lists for the open assembly, with no key, worst first: nothing fixed (the whole assembly can move); a mate that cannot be met together with the others; a mate whose face is gone; the same mate type on the same two references twice; a mate between two fixed components (it does nothing); top-level components that can still move, with the number of ways the solver finds, or that have no mates at all; two copies of one part at the same place. A summary line says Fully defined, Under defined (n ways left) or Over defined, the same as the tree. Each line says why it matters in plain words. While the assembly builds or is exploded the section says so and lists nothing. |
| FR-AI-081 | Each line has Show (picks the components and fits the view) and its fix, one undo step each: Fix (the first component, or one that can move), Mate (opens the Mate command with the component picked), Edit (opens the mate), Suppress (the mate), Delete (the duplicate mate or the stacked copy, with an Undo toast). Check for clashes runs the kernel's interference check on the shown components on demand and lists each overlapping pair with its volume in mm³ and Show (both picked, the overlap marked); a change to the assembly marks the list out of date. |
| FR-AI-082 | Limits named at the start: ways to move come from the mate solver, which counts directions, so a component held by friction or a fastener's thread is free here; clashes use the kernel's check of exact shapes and leave touching faces out; patterns and sub-assembly children are checked through their top component; mates written from words are left for later (the request box works on parts). |

### 4.3e Vault smart search (AI11)

| ID | Requirement |
| --- | --- |
| FR-AI-090 | Enter in the vault's search box (the Vault panel and the Explorer) reads the sentence, English or Russian, with no key, into one search: kinds (parts, assemblies, drawings, STEP, PDF, DXF, images, spreadsheets), lifecycle states by their names and plain words (released, draft, in review, obsolete), checked out (by me, my, by a user, or at all), revision (rev B), dates of the latest version (today, yesterday, this week, last week = the calendar week before, this month, last month, last N days, a month name, since / before a date), data card values (a word that some vault file has in a card field, such as aluminium in Material, or a field named with its value such as "project gearbox"), files used inside (with X, containing X: a referenced file whose name or any card value has X), text inside files (in quotes). Word forms are matched by their stem (bracket / brackets, алюминий / алюминия). What is left must each be found in the file's name, a card value or the latest comment. Material names match in either language (Aluminium / Алюминий). |
| FR-AI-091 | What was read is shown as chips under the box (Part · Released · Material: aluminium · Changed last week, 1–7 Dec · Words: “gearbox”), each with × that searches again without it, and the box keeps the sentence. With nothing found the list says so and offers, for each condition, the search without it when that finds files, with the count ("Without “Released”: 2 files"); a click runs it. Esc in the box clears the search. Words that matched no rule are shown as word chips, so it is plain what is searched for as text. |
| FR-AI-092 | Ask the Assistant, shown under the chips only when a provider is set up and either nothing was found or some words were not read: sends the sentence, today's date and the vault's state names, card field names and kinds, never file names, card values or contents; the answer (JSON of the same conditions) is checked: unknown states, kinds and fields are left out and said so; it becomes chips like the rules' and runs. A failed call says why and keeps the rules' result. |
| FR-AI-093 | Limits named at the start: no search by meaning (a sentence is read by rules, or by the model when asked); a card value is recognised only when some file in the vault has it; dates are those of each file's latest version; "last week" is the calendar week before this one, and the chip shows its dates; the Explorer's own filters (kind, state, checked out by, text inside) are kept and combined with the sentence. |

### 4.3f Cost and process estimate (AI12)

| ID | Requirement |
| --- | --- |
| FR-AI-100 | Section Cost estimate in the Assistant panel, with no key: for the open part's last build (volume, surface area, box, material density and price class, sheet thickness and bend count), per process the cost per part and of the batch. CNC: box stock + 3 mm per side at the material's price per kg, rough time from removed volume, finish time from area, handling, set-up and programming shared by the batch. FDM and resin: material from volume (FDM: a 0.9 mm wall over the area plus 20 % infill inside; resin: the volume plus supports), print time, post-processing per part, warning for parts larger than the bed and that the part is plastic, not the chosen material. Sheet metal: flat blank with 15 % scrap, laser time from the outline length, bend time per bend, set-up shared; off with a reason for a part that is not sheet metal. Off with a reason when a process needs a material and the part has none. |
| FR-AI-101 | The cheapest process is marked and named in the section's summary. Each process row opens its lines, which add up to its cost per part. A batch size field (whole number 1 to 1,000,000; refused with a message under the field, nothing else changes); a table of cost per part at 1, 10, 100 and 1000 with the cheapest of each row marked. |
| FR-AI-102 | Rates (currency, machine and labour per hour, filament and resin per kg) can be typed and are kept in this browser; a bad value is refused under its field; Use the starting rates puts them back. Copy as CSV puts the table in English on the clipboard. Ask how to make it cheaper (with a provider set up) fills the request box with the figures and sends nothing. |
| FR-AI-103 | Limits named at the start: figures are rough shop estimates from geometry and typed rates, not quotes; no tool paths, nesting or supports are worked out; prices per kg are typical for the material class; times scale with volume, area and outline, so a part with many small features may take longer than shown. |

### 4.3g Lighten my part (AI13)

| ID | Requirement |
| --- | --- |
| FR-AI-110 | Section Lighten my part in the Assistant panel, with no key. It needs a part (not an assembly) of one material with a solved, fresh static study; otherwise it says which of these is missing, and Solve the study solves it. Settings: safety factor to keep (1 or more), cut (pockets with a floor or windows through the plate), rib width and floor (automatic or typed, mm), face (largest free plate face, or any flat face with a parallel face behind it; faces holding a support or a load are offered off with the reason). A bad value is refused under its field and keeps the text. |
| FR-AI-111 | Find where to cut: the plate face is gridded; a cell may be cut where the von Mises stress within a rib width is under yield / (safety factor × 2), 2 being the stress concentration at a pocket edge; the largest rectangles of such cells, shrunk by half a rib, become pockets (up to 12). Each pocket is then narrowed until, across the plate in both directions, the section left (plate minus the pockets crossing that line, with the floor) carries the pocket's highest stress × 2 within the limit (section modulus ratio of the cut section, never less than its area ratio). With nothing left it gives the reason. Windows are refused when the face across holds a support or a load. Find smaller pockets shrinks them again. |
| FR-AI-112 | Cut the pockets runs a macro with the depth as a variable; the result is under review like any Assistant change (Keep = one undo step "AI: …", Discard puts the part back). After Solve the study again the section shows the safety factor before → after and the grams saved, and warns when it fell under the asked value. |
| FR-AI-113 | Limits named at the start: flat plate faces only; the stress is read from the study as it was before the cut, so the study must be solved again to check; one material only; no topology optimisation; pockets are rectangles with straight ribs. |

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
| FR-AI-034 | (1.982.0) A PDF or DXF drawing's own lines are read here (vector paths of the page, DXF lines/circles/arcs): circles are grouped into views by their outline boxes, the view whose box matches the stock's L × W at one scale per axis is taken, and its circles give hole centres in part coordinates, without a key and without the model. |
| FR-AI-035 | Found centres fill holes of the same size in the table, marked Inferred; values already Verified or Typed stay; other circle sizes in that view are offered as "Also drawn: n × Ød mm" with Add as hole. |
| FR-AI-036 | A drawing not to scale (the view's scales disagree), a picture with no lines, or no matching view says so in one line and fills nothing. Limits named at the start: holes seen end on in the top view only; no slots or tapped-thread symbols. |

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
| AT-AI6-1 | Fixture board-box: open box 130 × 90 × 40 with 2 mm walls, board 100 × 60 × 1.6 at z 5 on one post, C1 Ø10 × 20 0.5 mm from a wall, J1 through the +X wall | Board and Box guessed; J1 the only clash (critical), C1 the only close part at 0.5 mm; board edge 2 mm from the wall; tallest C1 20 mm, room above none (box open); floor gap 3 mm; Locate marks the points and picks the components; no key set up |
| AT-AI6-2 | Same fixture, mounting holes | Four Ø3.2 holes, screw M3; the one over the post "Standoff touches the board", the other three "Needs a standoff, 3 mm"; Add standoffs with Assistant opens the enclosure part and writes the request with the three points; Russian UI shows no English |
| AT-AI7-1 | Plate 60 × 40 × 10 (Extrude1), R3 fillet on the top edges, Ø10 cut from the top face; Extrude1 depth set to 0 | One first cause, Extrude1, cause Value (E-FT-ZERO); the fillet (no body), the sketch on the top face (lost pick) and the cut (uses a broken item) listed under it; with depth 10 everything builds |
| AT-AI7-2 | Block 60 × 40 × 10, fillet R25 on the top edges | One first cause, the fillet, cause Too big (E-FT-FILLET), "Try a smaller size" |
| AT-AI7-3 | The plate of AT-AI7-1 built | Outline has one line per feature: "extrudes Sketch1 10 mm", "rounds 4 edges at R 3 mm", "cuts Sketch2 through all"; Russian UI shows no English |
| AT-AI7-4 | Stand-in provider, Explain in words on the failing plate | The request holds the outline and Extrude1's failure and asks for the UI language; the answer is shown; the part's document is unchanged; Stop ends the request |
| AT-AI8-1 | Plate 100 × 20 × 5, Steel S235JR (E 210 GPa, ν 0.3, yield 235 MPa), static study fixed on one 20 × 5 end face, 100 N down (along −Z, across the 5 mm) on the other end face | Before solving: no blocking line, only "Not solved yet" with Solve; after solving: "Holds" with the lowest safety factor equal to the results' (beam check σ = 6FL/(bh²) = 6·100·100/(20·5²) = 120 MPa, SF ≈ 1.96, so ≥ 1.5 whatever the mesh); a changed force marks the verdict out of date |
| AT-AI8-2 | Same plate, new static study, no material, the force put on an edge | Blocking "No material" with Material; a warning that stress at an edge load grows without end; no support = blocking with Fixed; pressing Material opens the material picker |
| AT-AI8-3 | Same plate with a sliding support only and gravity, material with density 0 typed by hand | Warning that sliding supports alone may let the part move; blocking "Gravity needs a density"; a thermal study with a 1,000,000 W/(m²·K) film says that value is not one anyone uses |
| AT-AI8-4 | Stand-in provider, Set up from words "fix the left end and push the right end down with 50 N" | The request holds the words, the face names and `newStudy`; the returned macro makes a study shown on the Simulation tab; one undo step "AI: …" removes it; Russian UI shows no English |
| AT-AI9-1 | Plate 60 × 40 × 10 (Sketch1, Extrude1 blind 10), R3 fillet on the top edges (Fillet1), Ø10 cut from the top face 10 mm deep (Sketch2, Cut-Extrude Cut1), all default names, Sketch1 a rectangle with no dimensions | Renames suggested: Extrude1 "Boss 10 mm", Fillet1 "Fillet R3", Cut1 "Cut 10 mm deep", Sketch1 "Sketch_Boss_10mm"; Sketch1 listed as not fully defined; Rename on Fillet1 is one undo step and the tree shows the new name |
| AT-AI9-2 | Same plate | 10 mm typed in Extrude1 and Cut1 is listed as one repeated size in 2 places; Link with name Thickness adds variable Thickness = 10 and both use it; the part's volume is unchanged; a name like 1abc is refused under the field and nothing changes |
| AT-AI9-3 | Same plate plus an empty Sketch3 and an empty folder | Clean up all renames every feature, fully defines Sketch1 (no free directions left), deletes Sketch3 and removes the folder in one undo step "Clean up the model"; one Undo puts everything back; the repeated size is still listed |
| AT-AI9-4 | Russian UI, then a stand-in provider | Suggested names are in Russian, no English left in the section; Name with Assistant writes a request listing the features into the box and sends nothing; with no provider the button is off and says why |
| AT-AI10-1 | Assembly with Block A and Block B (two 40 × 20 × 10 block parts), A fixed, B inserted with no mates | Summary Under defined; B listed "has no mates" with Mate and Fix; Fix on B is one undo step and the line goes; with A unfixed too the critical "Nothing is fixed" line comes first |
| AT-AI10-2 | Same, B mated to A by a coincident of two faces, then the same coincident added again | The second mate is listed as the same as the first; Delete removes it in one undo step (Undo toast); B still listed as able to move with its count of ways |
| AT-AI10-3 | Two 40 × 20 × 10 blocks, B moved into A by 5 mm along the 40 mm side (overlap 5 × 20 × 10) and Check for clashes | One pair A–B with 1,000 mm³ (±1 %); Show picks both; moving B away marks the list out of date |
| AT-AI10-4 | Russian UI | No English left in the section; with no assembly open the section says it needs one |
| AT-AI11-1 | Vault with Bracket.mcadprt (Released, Material Aluminium 6061), Plate.mcadprt (Draft, Material Steel), Box.mcadasm (Draft, uses Bracket) and Bracket.mcaddrw (Released); search "released aluminium parts" | Only Bracket.mcadprt is listed; chips Part · Released · Material: aluminium; × on Released still lists only Bracket.mcadprt (Plate is steel); × on Part also lists only it (the drawing has no material); × on Material lists only it too (Plate is not released) |
| AT-AI11-2 | Same vault: "assemblies with bracket", then "my drawings" with Bracket.mcaddrw checked out to the user, then "changed today" | Box.mcadasm alone (chips Assembly · Uses: bracket); Bracket.mcaddrw alone (chips Drawing · Checked out by me); all four files (chip Changed today) |
| AT-AI11-3 | Same vault: "released steel parts" | Nothing found; offered "Without “Released”: 1 file" and "Without “Material: steel”: 1 file"; the first click lists Plate.mcadprt with chips Part · Material: steel |
| AT-AI11-4 | Russian UI "выпущенные детали из алюминия"; then a stand-in provider and "the thing for the gearbox job" with Ask the Assistant | Same result as AT-AI11-1 with Russian chips and no English left; the request holds the sentence and the field names but no file name; the answer {"fields": {"Project": "gearbox"}} shows chip Project: gearbox and runs |
| AT-AI12-1 | Block 100 × 60 × 17 (102,000 mm³, 20,200 mm²), Aluminium 6061, starting rates, batch 10 | CNC: stock 2.95 €, machining 10.7 min = 14.27 €, set-up 160 € for the batch; 33.22 € per part, 332.18 € the batch |
| AT-AI12-2 | Same block, FDM and resin | FDM material 1.08 €, printing 6.29 €, 11.37 € per part with the warning that it is printed in plastic, not Aluminium 6061; resin 16.57 € per part; a part larger than the bed is warned |
| AT-AI12-3 | Sheet metal part 2 mm thick with 2 bends; then the block | Blank with 15 % scrap, laser on a 300 mm outline, 2 bends; the block is off with "Not a sheet metal part"; with no material "Pick a material for the part" |
| AT-AI12-4 | Same block, quantity table and CSV; batch 2.5 and a rate of −1 | FDM is cheapest; the table has 1, 10, 100, 1000, CNC per part falls with the batch, 33.22 € at 10; CSV starts with the English heading and has CNC,Total,33.22,332.18; 2.5 and −1 are refused with their messages |
| AT-AI12-5 | Russian UI, hands-on through the panel | No English left in the section, material names in Russian, Tab goes from a changed rate to the next field, axe finds nothing serious |
| AT-AI13-1 | Plate 200 × 120 × 5 with a boss | The plate faces are found with their 5 mm thickness |
| AT-AI13-2 | Same plate held at one end, loaded at the other, solved, safety factor 2 | Pockets only where the stress is low, ribs round them; the section across each pocket keeps it within the limit; one pocket of about 4,400 mm², 30 to 80 g |
| AT-AI13-3 | Cut the pockets | The volume falls by the plan's amount; the depth is a variable |
| AT-AI13-4 | Windows; a busy face across | Windows go through; a face across holding a load refuses windows with the reason to use pockets |
| AT-AI13-5 | No yield, a highly stressed part, Find smaller pockets; hands-on LT-1..9 | The reasons say why; smaller pockets on Find again; after solving again the safety factor stays at or above 2; Russian clean, axe finds nothing serious |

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
| AIV8 | Voice while pointing: speak the request while clicking the model; marks go in where they were made in the sentence | AT-AIV8-1..9 pass |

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

### 7.4 Requirements (AIV2)

| ID | Requirement |
| --- | --- |
| FR-AIV-010 | A pen button "Draw" in the Assistant's "Sent with your request" row turns drawing on and off (`aria-pressed`). While it is on, a small bar at the top of the view offers Circle (C), Line (L), Rectangle (R) and Free (F), Remove last (Ctrl+Z), Clear and Done (Esc); the status bar says what to do. Drawing ends with Done, Esc, another document or a command. |
| FR-AIV-011 | With drawing on, a mark on the face under the pointer is made either way: press and drag (a circle from its centre, a line between press and release, a rectangle between two corners, a free stroke along the pointer), or, for a circle, line or rectangle, click the first point and then click the second (1.979.0). After the first click a tip by the pointer says what to click next, the shape follows the pointer with its size, and Esc drops it while drawing stays on. A press beside the part starts nothing (no box selection while drawing): the pointer there shows "not allowed" and a tip says "Start on the part: press on one of its faces". Middle and right buttons and the wheel keep their view moves. A drag shorter than 4 px counts as a click. Marks are 3 px lines. While drawing, the status bar says "Draw on the model" with the same hint as the draw bar. |
| FR-AIV-012 | On a flat face circles and rectangles stay in its plane (the pointer is carried onto the plane); a rectangle's sides run along the face's sketch axes. On a curved face they lie in the plane touching the face where they were started (1.979.0): such a mark has `flat: false`, no `at` or `uv`, its `r` or `w`/`h`, the `normal` there and its `points`. Lines and free strokes go on any face: their points lie on the model under the pointer (a free stroke is thinned to at most 32 points). |
| FR-AIV-013 | Marks are drawn in the assistant's violet over the model, numbered 1, 2, 3 with a label at their start (a focusable button: "Mark 2, circle Ø6 mm on the top of Extrude1. Delete removes it"). Delete or Backspace on a label removes that mark. |
| FR-AIV-014 | Marks go with the next requests, like picks: a chip "2 marks" with × (× removes the marks from the model too). For a mark on a flat face the request carries its numbers in that face's sketch frame, the frame `p.sketch({ face })` uses (X = the part's X laid onto the face, or its Y on a face square to X; origin = the part origin carried onto the plane): circle centre and radius, rectangle centre, width and height, line ends, stroke points; every mark also carries its points in part coordinates and the face's name and feature. Numbers are rounded to 0.1 mm. |
| FR-AIV-015 | `mc.marks()` in a script gives the same marks: `{ n, kind, face, feature, flat, at?, r?, w?, h?, uv?, points }` (`at` = centre, `uv` = the points in the face frame, `points` = part coordinates). The system prompt tells the model that "here", "this", "along this" mean the marks, and how to use them. |
| FR-AIV-016 | Marks stay on the model until removed, Cleared, the chip's ×, Keep of a result they went with, or another document. Discard keeps them, so the request can be asked again. The card of a request says "With 2 marks". |

Limits named up front: marks are hints in part coordinates, not geometry tied to faces; a mark is not moved when the part changes. Circles and rectangles on curved faces are flat shapes on the touching plane. The pen works on parts only (not on opened STEP files or assemblies). Marks are not saved with the part.

### 7.5 Acceptance tests (AIV2)

Reference: the L bracket of section 6. Base top face: plane z = 4, normal +Z, so its sketch frame is X → u, Y → v. Upright front face: plane y = 16, normal −Y, sketch frame X → u, Z → v, origin (0, 16, 0). Holes at (±15, −5).

| ID | Test | Pass |
| --- | --- | --- |
| AT-AIV2-1 | Pure: face frame of a plane with normal +Z through (3, 7, 4); of normal −Y through (5, 16, 9); of normal +X | o (0, 0, 4), x (1, 0, 0), y (0, 1, 0); o (0, 16, 0), x (1, 0, 0), y (0, 0, 1); x (0, 1, 0), y (0, 0, 1) |
| AT-AIV2-2 | Pure: circle mark centre (0, −10, 4), rim point (3, −10, 4) on the base top; rectangle corners (−25, −18, 4), (−15, −12, 4); stroke of 200 points on a circle of radius 10 | circle at [0, −10], r 3; rectangle at [−20, −15], w 10, h 6, uv of four corners; stroke ≤ 32 points, all within 0.1 mm of the circle |
| AT-AIV2-3 | Draw a circle on the base top from (0, −10) to 3 mm out (by its screen points); stand-in model answers with `const m = mc.marks()[0]; const k = p.sketch({ face: m.face }); k.circle(m.at[0], m.at[1], m.r); p.cut(k);` | request carried the mark (kind circle, at [0, −10] within 0.3, r 3 within 0.3) and the marks prompt; result volume 15,649.934 − π·r²·4 for the r that went (≈ 15,536.837 for r 3) |
| AT-AIV2-4 | Rectangle and line on the upright's front face; Free stroke on a hole's wall; Circle pressed on the hole's wall | rectangle in the front face's frame (u along X, v along Z); line ends on the face; stroke points on the hole's surface (distance to its axis 2.75 within 0.1); circle on the round wall makes a mark with `flat: false`, its radius, the normal there and no `at` (1.979.0) |
| AT-AIV2-5 | Keyboard: C/L/R/F switch tools; Ctrl+Z removes the last mark; Tab to a label, Delete removes it; Esc ends drawing; × on the chip clears | each as stated; focus goes back to the pen button on Esc |
| AT-AIV2-6 | Discard the result: marks stay; send again, Keep: marks go; Russian UI; axe | as stated; every new text in Russian; nothing serious or critical |

### 7.6 Requirements (AIV3)

| ID | Requirement |
| --- | --- |
| FR-AIV-020 | The draw bar offers Point (P) first. In the Point tool each click on the part places a numbered point (1, 2, 3 in the order clicked) on the face under the pointer; a press that is dragged places nothing and the status bar says to click without dragging. After each point the status bar says which number was placed and what to do next. |
| FR-AIV-021 | A point on a flat face lies in its plane and carries `at` in that face's sketch frame; a point on any face carries its part coordinates and the face's outward normal (`normal`, 3 decimals). Points are marks: same label, Delete, Ctrl+Z, Clear and lifetime as AIV2 marks. |
| FR-AIV-022 | When every mark is a point, the chip and the request card count points ("3 points"); the request text tells the model that "here, here and here" or "these" mean the points in order and gives a script example that loops over them. `mc.marks()` gives `kind: "point"`. |

### 7.7 Acceptance tests (AIV3)

| ID | Test | Pass |
| --- | --- | --- |
| AT-AIV3-1 | Pure: point on the base top at (10, −5, 4.03) with normal (0, 0, 1); point on the hole wall | at [10, −5], point z 4, normal [0, 0, 1]; the wall point has no `at`, `flat` false; `pointCount` of 2 points + 1 circle = {n 2, all false} |
| AT-AIV3-2 | Point tool: click three spots on the base top; drag once | three marks 1, 2, 3 of kind point with labels; the drag adds none and the status says to click without dragging; chip "3 points" |
| AT-AIV3-3 | Stand-in model answers with `for (const m of mc.marks()) { const k = p.sketch({ face: m.face }); k.circle(m.at[0], m.at[1], 1.5); p.cut(k); }` | request carried three point marks; result volume 15,649.934 − 3·π·1.5²·4 (≈ 15,565.111) |
| AT-AIV3-4 | P switches to Point; Russian UI; axe | as stated; every new text in Russian; nothing serious or critical |

### 7.8 Requirements (AIV4)

| ID | Requirement |
| --- | --- |
| FR-AIV-030 | A request that asks for two to four options, variants or versions ("give me 3 options", "2 variants", "три варианта") asks the model for that many scripts, each under an "Option k: title" heading. A typed script or a quick one-off request never asks for options. |
| FR-AIV-031 | Each option is run and checked on its own; one that fails gets one repair of its own, which asks for that option only. Each option that builds gets a small picture of the shape and its volume; one that does not says why. If none builds, nothing changes and the reason is shown. |
| FR-AIV-032 | The review shows the options as a group of cards (radio group): number, title, picture, volume. The first one that built is on the model. Clicking a card, pressing its number (1 to 4) or the arrow keys on the group puts that option on the model in place of the shown one, as one review; a card that did not build cannot be chosen and says so. |
| FR-AIV-033 | Keep keeps the shown option as one undo step; Discard puts the part back as before the request. |

### 7.9 Acceptance tests (AIV4)

| ID | Test | Pass |
| --- | --- | --- |
| AT-AIV4-1 | Pure: counting "Give me 3 options for a bracket", "show two different designs", "a couple of versions", "four alternatives", "Сделай три варианта", "make a box with 3 holes", "give me 7 options", "one option" | 3, 2, 2, 4, 3, 0, 0, 0 |
| AT-AIV4-2 | Pure: an answer with "Option 1: …" / "Option 2 — …" headings; two code blocks and no headings; "Вариант 1: …" | titles read from the headings with their scripts; "Option 1", "Option 2"; the Russian title |
| AT-AIV4-3 | Three options: option 2 fails and its repair works; option 3 never builds | option 1 built at once with its picture; option 2 built after one repair whose message names option 2 only; option 3 says why; result ok |
| AT-AIV4-4 | Stop during the options; none builds | stopped, nothing changed; the reason is given |
| AT-AIV4-5 | Bracket, "2 options" with H 35 and H 45: cards, pick the second, Esc | two cards with pictures, the first checked and volume 16,849.934; after picking the second 19,249.934 and that card focused; Esc gives 18,049.934 back |
| AT-AIV4-6 | Digits and arrows, a broken option, Keep, Russian UI, axe | 2 and arrows swap; the broken card says why and its digit toasts; Keep = one undo step "AI: …"; every new text in Russian; nothing serious or critical |

### 7.10 Requirements (AIV5)

| ID | Requirement |
| --- | --- |
| FR-AIV-040 | A question about the part ("which feature is the upright?", "where would a hole fit?") is answered in words: nothing runs, no review opens and no undo step is made. |
| FR-AIV-041 | The model writes the places it talks about in square brackets: a feature name `[Extrude2]`, a drawn mark `[#2]` or a face `[face:<name>]`. Each one the part knows becomes a numbered chip in the answer and a numbered pin on the model (at most 12); a name the part does not know stays plain text. The same place named twice keeps one number. |
| FR-AIV-042 | A pin stands on the largest face of its place (a mark: on the mark), near that face's middle; one hidden by the model from this view is drawn faded and its remark says "Behind the model from here". |
| FR-AIV-043 | Hovering or focusing a chip lights its pin and tints its faces; hovering a pin shows its number, place and remark. Clicking a chip flashes its pin and, when the model hides it, turns the view so it is in sight. |
| FR-AIV-044 | "Hide pins" / "Show pins" under the answer (pressed state announced) hides or shows them without losing them. |
| FR-AIV-045 | A chip whose place is no longer on the model (the edit removed the feature) is off, says "Not on the model now", and a click on it says which pin is gone. Pins belong to the last answer only. |

### 7.11 Acceptance tests (AIV5)

| ID | Test | Expected |
| --- | --- | --- |
| AT-AIV5-1..4 | Pure: tags for features, marks and faces; unknown tags; repeats; more than 12 places; pin spot on the largest face | as FR-AIV-041/042 |
| AT-AIV5-5 | A question answered without a script | nothing runs, no repair is asked, the answer is words |
| AT-AIV5-6 | Bracket, a words answer naming the upright and the holes (hands-on PN-1..3) | 2 pins and 2 chips, no review, no undo step; hovering lights pin and faces; a chip click from the back turns the view |
| AT-AIV5-7 | A drawn point named `[#1]` (PN-4) | pin 1 on the point |
| AT-AIV5-8 | Hide/Show pins; an edit removing the named feature (PN-5) | hidden, "Show pins" not pressed; the chip is off with its reason, a click says "Pin 1 is not on the model now" |
| AT-AIV5-9 | axe, Russian UI (PN-6) | nothing serious or critical; toggle and pin names in Russian |

### 7.12 Requirements (AIV6)

| ID | Requirement |
| --- | --- |
| FR-AIV-050 | The draw bar has a Lasso tool (key A). Dragging draws a dashed loop on the screen, on or off the part; letting go closes it. |
| FR-AIV-051 | The area is what the view shows inside the loop: up to 4000 rays on an even grid find the faces seen there. The mark lists them with their share (largest first, at most 24), the middle and the box of what was seen, and lies on the face with the largest share. Faces behind others are not taken. |
| FR-AIV-052 | Those faces are tinted on the model and the mark gets its number at the middle; the hint says how many faces and which features ("Area 1 marked: 3 faces on Base, Upright"). |
| FR-AIV-053 | A loop smaller than 150 px² is a slip ("Draw a loop round the area, not a dot or a line"); a loop with nothing of the model inside says so; neither makes a mark. Esc while drawing drops the loop. |
| FR-AIV-054 | The chip reads "With 1 area" when every mark is an area; the request and `mc.marks()` carry kind "region" with `faces` and `box`, and the system prompt says "this area" means all of its faces. |

### 7.13 Acceptance tests (AIV6)

| ID | Test | Expected |
| --- | --- | --- |
| AT-AIV6-1..3 | Pure: loop area, spots inside a loop and their cap; region faces by share, middle, box, flat; the request text and `mc.marks()` | as FR-AIV-051/054 |
| AT-AIV6-4 | Bracket: a loop round the base's top face and the upright's front (hands-on LS-1) | one area mark whose faces include both, tinted, label 1, hint names Base and Upright |
| AT-AIV6-5 | A dot-sized loop; a loop beside the part (LS-2) | the slip and nothing-inside hints, no mark |
| AT-AIV6-6 | Send "round the edges in this area" with the area (LS-3) | the request carries the region with its faces; the chip says "With 1 area" |
| AT-AIV6-7 | Undo, Esc while drawing, axe, Russian UI (LS-4, LS-5) | the area goes; the loop goes; nothing serious or critical; Lasso and hints in Russian |

### 7.14 Requirements (AIV7)

| ID | Requirement |
| --- | --- |
| FR-AIV-060 | A picture file (PNG, JPG, WebP, GIF, BMP) dropped on a face of the open part becomes a picture mark on that face: the Assistant opens if it is closed, and the label shows the number and a small copy of the picture. Dropped beside the part, nothing is placed and a toast says to drop it on a face. |
| FR-AIV-061 | The draw bar has a Picture tool (key I): click a face, then choose the file. A picture pasted into the Assistant (Ctrl+V) waits for a click on the face it is for; Esc drops it ("Picture not placed"). |
| FR-AIV-062 | The picture is read in the page, scaled down to at most 1024 px on its longest side and kept as a JPEG in memory only: it is not stored in the part file or anywhere else. Files over 20 MB, other types, and pictures that cannot be read are refused with a sentence that says what to do. |
| FR-AIV-063 | At most 4 pictures go with one request. Each is sent as an image beside the request (also when the view picture is off, since the user chose to send it), with the face it lies on; the token estimate counts them. `mc.marks()` gives kind "picture" with `picture` {image, name, w, h} (image = which picture, from 1). |
| FR-AIV-064 | The chip reads "With 1 picture" when every mark is a picture; Undo, Delete on the label and Clear remove pictures like any mark. |

### 7.15 Acceptance tests (AIV7)

| ID | Test | Expected |
| --- | --- | --- |
| AT-AIV7-1..3 | Pure: picture types, sizes and refusals; picture marks numbered in order; requests carrying several pictures for each provider | as FR-AIV-062/063 |
| AT-AIV7-4 | Drop a PNG on the bracket's top face (hands-on PC-1) | one picture mark on Base with its thumbnail; hint "Picture 1 placed on …" |
| AT-AIV7-5 | Drop beside the part (PC-2) | the toast, no mark |
| AT-AIV7-6 | Send "make a logo like this here" with the picture (PC-3) | the request carries the picture as an image and the mark on its face; the chip says "With 1 picture" |
| AT-AIV7-7 | Picture tool, paste and place, Esc, Undo, axe, Russian UI (PC-4, PC-5) | as FR-AIV-061/064; nothing serious or critical; texts in Russian |

### 7.16 Requirements (AIV8)

| ID | Requirement |
| --- | --- |
| FR-AIV-080 | A Speak button beside Send (and S on the draw bar) listens through the browser's speech recognition in the interface's language. The words go into the request box after what it already holds, words still being heard shown as they come; the request is not sent by itself. Where the browser has none (Firefox, the desktop app on Linux) the button is off and says why; it is also off until the Assistant is set up and while an answer is coming. |
| FR-AIV-081 | Listening turns on the Point tool when the pen is off. Each mark made while listening (point, stroke, lasso, picture) goes into the text as [#n] right after the last word heard when it was made (after the first word when none was), before a comma or full stop: "a hole here [#1], here [#2] and here [#3]". A removed mark drops out; a renumbered one shows its new number. |
| FR-AIV-082 | A status line under the request box says that the app is listening and that the browser's speech service turns the speech into text. Stop listening, Esc, typing in the box, and Send stop it; the words heard so far stay. The browser stopping (silence, an error) keeps the words and leaves it stopped, never restarting by itself. |
| FR-AIV-083 | Errors say what to do: the microphone blocked (allow it in the site settings), no microphone, the speech service not reached, nothing heard, the language not taken. |
| FR-AIV-084 | The system prompt tells the model that [#n] stands right after the words said while mark n was made. |

### 7.17 Acceptance tests (AIV8)

| ID | Test | Expected |
| --- | --- | --- |
| AT-AIV8-1..6 | Pure, with a stand-in recognizer: references after the words, before punctuation; typed text kept; renumbered and removed marks; the browser stopping, Stop, a failed start; error texts | as FR-AIV-080..083 |
| AT-AIV8-7 | Speak, say "a hole here and here" while clicking the top face twice (hands-on VO-1, stand-in recognizer) | Point tool on; the box reads "a hole here [#1] and here [#2]"; two point marks |
| AT-AIV8-8 | Send while listening (VO-2) | listening stops; the request carries the text and both marks |
| AT-AIV8-9 | Microphone blocked, no speech recognition, Esc, typing, axe, Russian UI (VO-3..VO-5) | as FR-AIV-080/082/083; nothing serious or critical; texts in Russian |

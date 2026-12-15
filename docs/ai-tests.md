# Assistant test list

Andrey, 2026-12-15: "Test the AI features. Create a full list for testing." This list covers every Assistant feature in docs/FRS-ai.md (AI1 to AI13 and the visual interaction slices AIV1 to AIV8). Every check goes through the interface of the packaged app (clicks, drags, keys; `window.__sv` only read), with a screenshot per step. Results go to `/mnt/project-files/ai-tests/` (one folder per runner, `report.md` in each, summary in `ai-tests/summary.md`).

There are two parts.

- **Part A, regression with a stand-in model.** The acceptance tests of FRS-ai sections 6 and 7, run by the hands-on runners in `tests/human/`. The model is a stand-in OpenAI-compatible server (`page.route`), so the answers are fixed and the numbers exact. Features that need no model run as they are.
- **Part B, a real model.** The same features with a real provider: OpenRouter, model `deepseek/deepseek-v4.1-flash-1214` (DeepSeek V4.1 Flash 1214) as both the fast and the reasoning model, set up through Settings ▸ Assistant like a user does. Runner `tests/human/aireal.mjs`, which needs the key in the environment variable `OPENROUTER_API_KEY` and types it into the Key field. The key is never written to a report, a screenshot or a file. A real model answers differently each time, so each case passes on the geometry it makes (volume and box against the numbers worked out by hand below), not on the script's text; each case is run once, and a failing one once more to tell a model slip from an app fault.

Run with `dist/step-viewer` served on :8123 (`npx http-server dist/step-viewer -p 8123` or any static server), `HT_OUT=/mnt/project-files/ai-tests/<runner>`.

## Reference parts

| Name | Shape | Volume by hand |
| --- | --- | --- |
| Bracket H30 | Base 60 × 40 × 4, upright 60 × 4 on the back edge up to 30, two Ø5.5 through holes in the base | 9,600 + 6,240 − 2·π·2.75²·4 = 15,649.934 mm³ |
| Bracket H40 | Same, H 40 | 18,049.934 mm³ |
| Plate 60 × 40 × 10 | Centred rectangle extruded 10 | 24,000 mm³; one vertical edge R3: 24,000 − 10·(9 − 9π/4) = 23,980.686 mm³ |
| Plate R1 | 100 × 60 × 10, 4 × Ø8 through at 10 mm from each corner | 60,000 − 4·π·4²·10 = 57,989.38 mm³; with a pocket 40 × 20 × 4: 54,789.38 mm³ |
| Cylinder | Ø40 × 25 | π·20²·25 = 31,415.93 mm³ |
| Plates for options | 50 × 50 × 5 and 50 × 50 × 8 | 12,500 and 20,000 mm³ |
| Steel beam | 100 × 20 × 5, S235JR, fixed at one end, 100 N down at the other | σ = 6·100·100/(20·5²) = 120 MPa, safety factor 1.96 |

## Part A: regression (stand-in model or no model)

| Area | FRS tests | Runner | Model |
| --- | --- | --- | --- |
| Set-up, text to part, repair, Parameters, Keep/Discard, Stop, key storage, picks, quick prompt, chips, picture, slash commands, chats per part, Russian | AT-AI1-1..10, AT-AI2-1..8 | `ai.mjs` (AI-1..13) | stand-in |
| Check manufacturability | AT-AI3-1..6 | `aidfm.mjs` (DF-1..8) | none |
| Complete drawing | AT-AI4-1..3 | `aidraw.mjs` (AD-1..6) | none |
| Part from a drawing | AT-AI5-1..4 | `aidrawin.mjs` (AD5-1..5) | stand-in |
| Board in enclosure | AT-AI6-1..2 | `aienc.mjs` | none |
| Explain my model | AT-AI7-1..4 | `aiexplain.mjs` (XP-1..9) | none / stand-in |
| Check my study | AT-AI8-1..4 | `aistudy.mjs` (ST-1..7) | none / stand-in |
| Tidy up my model | AT-AI9-1..4 | `aiintent.mjs` (IT-1..7) | none / stand-in |
| Check my assembly | AT-AI10-1..4 | `aiasm.mjs` (AC-1..7) | none |
| Vault search by a sentence | AT-AI11-1..4 | `aivault.mjs` (AV-1..6) | none / stand-in |
| Cost estimate | AT-AI12-1..5 | `aicost.mjs` (CE-1..9) | none |
| Lighten my part | AT-AI13-1..5 | `ailight.mjs` (LT-1..9) | none |
| Drag handles | AT-AIV1-1..6 | `aihandles.mjs` | stand-in |
| Draw on the model, click then click | AT-AIV2-3..6 | `aimarks.mjs` (AM-1..10) | stand-in |
| Point and count | AT-AIV3-2..4 | `aipoints.mjs` (AP-1..5) | stand-in |
| Options side by side | AT-AIV4-3..6 | `aivariants.mjs` (AV-1..4) | stand-in |
| Pins on faces | AT-AIV5-5..9 | `aipins.mjs` (PN-1..6) | stand-in |
| Lasso | AT-AIV6-4..7 | `ailasso.mjs` (LS-1..5) | stand-in |
| Picture on a face | AT-AIV7-4..7 | `aipicture.mjs` (PC-1..5) | stand-in |
| Speak while pointing | AT-AIV8-7..9 | `aivoice.mjs` (VO-1..6) | stand-in recognizer |

The pure parts of every slice (AT-AI*-pure, AT-AIV*-1..3) are unit tests in `tests/unit/` and run with `npm run test:unit`.

Pass: every row of every runner passes, as its FRS row states.

## Part B: a real model (DeepSeek V4.1 Flash 1214 on OpenRouter)

Tolerance on volumes: 0.05 % (a real model may round a size it was not told; any size it was told must come out exact). "Review shown" means the Keep/Discard bar with the result on the model. Each request must end within 180 s. The report lists, per case, the time taken, the repairs used and the outcome.

| ID | Steps (through the UI) | Pass |
| --- | --- | --- |
| RM-0 | Settings ▸ Assistant: Provider OpenRouter, type the key, Test connection, Fast and Reasoning model `deepseek/deepseek-v4.1-flash-1214`, OK | Test connection lists models (the DeepSeek one among them); the header dot turns ready; localStorage holds no plain key |
| RM-1 | No part open. Send "L bracket: base 60 × 40 × 4 mm, an upright 60 wide and 4 thick standing on the back edge, 30 mm high, two Ø5.5 through holes in the base" | New part, review shown, volume 15,649.934; the Parameters card lists the sizes |
| RM-2 | In the Parameters card of RM-1 set the height to 40 (if the model named it) | Volume 18,049.934 with no request sent; else the report notes the model gave no height variable |
| RM-3 | Keep, then Ctrl+Z | One undo step "AI: …", the part as before the request |
| RM-4 | New part. Send "Plate 100 × 60 × 10 mm with four Ø8 through holes, 10 mm in from each corner" | Volume 57,989.38; box 100 × 60 × 10 |
| RM-5 | Send "Make a cylinder 40 mm in diameter and 25 mm high" | Volume 31,415.93 |
| RM-6 | Russian UI. Send "Сделай цилиндр диаметром 40 и высотой 25" | Volume 31,415.93; the answer card in Russian or plain numbers, no crash |
| RM-7 | Plate 60 × 40 × 10 built by clicks, one vertical edge picked; right-click ▸ Round or chamfer with Assistant…, type "3 mm", Enter | Volume 23,980.686; only that edge rounded |
| RM-8 | Alt+Space with the plate's top face picked, "add a 10 mm diameter hole 5 mm deep in the middle of this face" | Volume 24,000 − π·5²·5 = 23,607.30 |
| RM-9 | Send "Give me 2 options for a square plate 50 × 50: one 5 mm thick, one 8 mm thick" | Two option cards with pictures; volumes 12,500 and 20,000; picking the second shows 20,000; Keep = one undo step |
| RM-10 | Bracket H30 kept. Ask "Which face is the largest and how big is it?" | Words answer, no review, no undo step; a pin or chip names a face of the base; area named within 5 % of the base top (2,400 − 2·π·2.75² − 240 = 2,112.48 mm² seen from above; the bottom 2,352.48 mm²) |
| RM-11 | Bracket H30. Pen: circle on the base top, centre near (0, −10), radius about 4; send "cut a through hole here, the size of my circle" | One hole through the base: volume falls by π·r²·4 with r the drawn radius (within 0.5 mm of it); the hole's centre within 1 mm of the drawn centre |
| RM-12 | Bracket H30. Point tool: three points on the base top; send "put a Ø3 through hole at each point" | Three holes: volume 15,649.934 − 3·π·1.5²·4 = 15,565.11 |
| RM-13 | Plate 60 × 40 × 10. Send "fillet every edge of this plate at 25 mm" | Either a result that builds (impossible as asked, so the model must change the size and say so) or the panel shows the last error after the repairs; in both cases the document is unchanged until Keep |
| RM-14 | Plate 60 × 40 × 10 with Extrude1 depth set to 0. Explain my model ▸ Explain in words | The answer names Extrude1 and the zero depth; the document is unchanged |
| RM-15 | Steel beam part. Check my study ▸ Set up from words "fix the left end and push the right end down with 100 N" | A static study appears with one fixed support on an end face and a 100 N force on the other end face along −Z; solving gives a lowest safety factor 1.96 within 15 %; one undo step removes it |
| RM-16 | Plate with default names. Tidy up my model ▸ Name with Assistant, then Send | The request lists the features; the answer's names are applied only through the panel's own buttons; nothing changes by itself |
| RM-17 | Vault of AT-AI11-1. Search "the thing made of aluminium that is released" with Ask the Assistant | Chips include Released and Material aluminium; Bracket.mcadprt listed; the request carried no file name |
| RM-18 | From a drawing: PNG of Plate R1 with the pocket's depth written 4 | Table read with the block 100 × 60 × 10, 4 holes Ø8 and the pocket 40 × 20 × 4; Build gives 54,789.38 within 0.05 %; any row the model was unsure of is marked, not invented |
| RM-19 | Send a long request and press Stop after 1 s | The request ends within 0.5 s, nothing changes, the box keeps focus |
| RM-20 | Board in enclosure fixture: Add standoffs with Assistant | The enclosure part opens with the request listing three points; after Send, three standoffs that build |

### Real datasheets (`aidatasheet.mjs`)

Vendor package drawings (kept in project files, never committed) read by Part from a drawing, then built. Hole centres the model leaves missing are typed in, as a person would.

| Id | Sheet | Expect |
|---|---|---|
| RM-21 | onsemi TO-220 (221A) | Tab 9.66 to 10.53 × 14.48 to 15.75 × 4.07 to 4.82 mm, mounting hole Ø3.54 to 4.07 through; builds |
| RM-22 | TI SOIC-8 (D0008A) | Body 3.81 to 3.99 × 4.80 to 5.00 × at most 1.75 mm; builds |
| RM-23 | TI TO-220 (NDG0003F) | Tab and hole within the sheet's limits; builds |
| RM-24 | Same Sky CFM-40 fan | Frame 40 × 40 mm, depth as printed, four Ø4.3 holes on a 32 mm square; builds |
| RM-ds-usage | All | Every request answered, cost per sheet logged |

### 50 datasheets (`aidatasheets.mjs`)

Fifty vendor drawings (TI and onsemi packages, Hammond enclosures, Same Sky fans, jacks and buzzers; kept in project files, never committed), run DS-01 to DS-50. Each passes when the part builds with its box inside the sheet's min/max per axis and, where the sheet gives mounting holes, their diameter, count and spacing within 0.3 mm (centres the model leaves Missing are typed in). `DS` = folder of the PDFs, `ONLY` = ids. Result on 1.990.0: 46 of 50.

## Writing up

`aireal.mjs` and each Part A runner write a `report.md` with a line per check and a screenshot per step. `ai-tests/summary.md` lists every runner and case with pass or fail, the bugs found (what, where, how to see it) and what was fixed.

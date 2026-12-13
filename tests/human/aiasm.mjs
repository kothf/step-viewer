// Check my assembly (docs/FRS-ai.md AI10, FR-AI-080..082): every step is a click or key press on the packaged app.
// Fixture tests/fixtures/ai/two-blocks.mcadasm: blocks 40 × 20 × 10 A (origin), B (+35 mm along X, overlapping A by
// 1,000 mm³) and C exactly on B; nothing fixed, no mates.
// AC-1 no provider: the section shows "Under defined" and the findings, worst first: nothing fixed (critical), C on B,
//      three components with no mates; the badge counts them;
// AC-2 Show on "C sits exactly on B" picks both in the view and highlights the row;
// AC-3 Fix it on "Nothing is fixed": A is fixed as one undo step, the row goes, "Fixed A" is said;
// AC-4 Check for clashes: A–B and A–C 1,000 mm³ each, B–C 8,000 mm³; Show marks the clash's middle;
// AC-5 Delete copy on C: C goes, the clash list says it is out of date, Undo in the message brings C back;
// AC-6 keyboard: Tab reaches the buttons of a row and Enter runs Show;
// AC-7 Russian: no English left in the section, axe finds nothing serious.
import { resolve } from "node:path";
import { open, snap, check, finish, idle, openFiles } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const { browser, pg } = await open("aiasm");
const st = () => pg.evaluate(() => window.__sv.ai().asmCheck);
const rows = () => pg.evaluate(() => [...document.querySelectorAll("[data-ac2-f]")].map(li => ({ crit: li.classList.contains("ai-critical"), text: li.querySelector("[data-v=actext]")?.textContent ?? "" })));
const rowOf = async re => (await rows()).findIndex(r => re.test(r.text));
const comps = () => pg.evaluate(() => window.__sv.asm.doc.components.map(c => ({ name: c.name, fixed: !!c.fixed })));

await openFiles(pg, [resolve("tests/fixtures/ai/two-blocks.mcadasm")]);
await pg.waitForFunction(() => window.__sv.asm.active && !window.__sv.asm.building, null, { timeout: 120000 });
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on");
await pg.click(".ai-asmchk > summary");
await pg.waitForSelector(".ai-asmchk[open] [data-v=acsum]", { timeout: 120000 });
await idle(pg);

// AC-1
const r1 = await rows(), s1 = await st();
const badge = await pg.evaluate(() => document.querySelector("[data-v=account]")?.textContent ?? "");
check("AC-1", /Under defined/.test(await pg.textContent("[data-v=acstate]")) && r1[0]?.crit && /Nothing is fixed/.test(r1[0].text) &&
  r1.some(r => /C sits exactly on B/.test(r.text)) && r1.filter(r => /has no mates/.test(r.text)).length === 3 && badge === `${r1.length} to check`,
  "no provider: under defined, nothing fixed first, C on B, three parts with no mates; the badge counts them", { r1, badge, summary: s1?.summary }, await snap(pg, "found"));

// AC-2
const iStack = await rowOf(/sits exactly/);
await pg.click(`[data-ac2-f="${iStack}"] [data-ac2="show"]`);
await idle(pg);
const p2 = await pg.evaluate(() => ({ picked: window.__sv.asm.selection?.() ?? [], sel: !!document.querySelector(".ai-asmchk .sel") }));
const names2 = await pg.evaluate(ids => ids.map(id => window.__sv.asm.doc.components.find(c => c.id === id)?.name), p2.picked);
check("AC-2", names2.sort().join() === "B,C" && p2.sel, "Show picks B and C in the view and highlights the row", { names2, ...p2 }, await snap(pg, "show"));

// AC-3
const undo0 = await pg.evaluate(() => window.__sv.asm.history?.length ?? null);
await pg.click(`[data-ac2-f="${await rowOf(/Nothing is fixed/)}"] [data-ac2="fix"]`);
await pg.waitForFunction(() => !/Nothing is fixed/.test(document.querySelector(".ai-asmchk")?.textContent ?? ""), null, { timeout: 60000 });
await idle(pg);
const c3 = await comps(), done3 = await pg.evaluate(() => document.querySelector("[data-v=acdone]")?.textContent ?? "");
check("AC-3", c3.filter(c => c.fixed).map(c => c.name).join() === "A" && /Fixed A/.test(done3), "Fix it fixes A, the row goes and the section says so", { c3, done3, undo0 }, await snap(pg, "fixed"));

// AC-4
await pg.click('[data-ac2="clash"]');
await pg.waitForSelector("[data-v=acclash], [data-v=acclashnone], [data-v=acclasherr]", { timeout: 120000 });
await idle(pg);
const cl = await pg.evaluate(() => [...document.querySelectorAll("[data-v=acclash]")].map(e => e.textContent));
const vol = s => +(s.match(/by ([\d,.]+)/)?.[1] ?? "0").replace(/,/g, "");
const ab = cl.filter(s => /A and [BC]/.test(s)).map(vol), bc = cl.filter(s => /B and C/.test(s)).map(vol);
await pg.click('[data-ac2-c="0"] [data-ac2="cshow"]');
await idle(pg);
const marks = await pg.evaluate(() => window.__sv.ai().encMarks);
check("AC-4", cl.length === 3 && ab.length === 2 && ab.every(v => Math.abs(v - 1000) < 15) && bc.length === 1 && Math.abs(bc[0] - 8000) < 80 && marks === 1,
  "three overlaps: A–B and A–C 1,000 mm³, B–C 8,000 mm³ (largest first); Show marks the middle", { cl, marks }, await snap(pg, "clashes"));

// AC-5
await pg.click(`[data-ac2-f="${await rowOf(/sits exactly/)}"] [data-ac2="delcomp"]`);
await pg.waitForFunction(() => window.__sv.asm.doc.components.length === 2, null, { timeout: 30000 });
await pg.waitForSelector("[data-v=acclashstale]", { timeout: 60000 });
const toastAct = await pg.$(".toast .toast-act");
const t5 = await pg.evaluate(() => document.querySelector(".toast")?.textContent ?? "");
await toastAct?.click();
await pg.waitForFunction(() => window.__sv.asm.doc.components.length === 3, null, { timeout: 30000 }).catch(() => {});
const n5 = (await comps()).length;
check("AC-5", !!toastAct && /Deleted C/.test(t5) && n5 === 3, "Delete copy removes C, the clash list says it is out of date, Undo brings C back", { t5, n5 }, await snap(pg, "undo"));

// AC-6 keyboard
await idle(pg);
await pg.focus('[data-ac2="clash"]');
let reached = "";
for (let i = 0; i < 40 && !reached; i++) {
  await pg.keyboard.press("Shift+Tab");
  reached = await pg.evaluate(() => (document.activeElement?.dataset.ac2 === "show" ? document.activeElement.closest("[data-ac2-f]")?.dataset.ac2F ?? "" : ""));
}
if (reached) await pg.keyboard.press("Enter");
await idle(pg);
const sel6 = await pg.evaluate(() => (window.__sv.asm.selection?.() ?? []).length);
check("AC-6", !!reached && sel6 > 0, "the keyboard reaches a row's Show and Enter picks its parts", { reached, sel6 });

// AC-7 Russian
await pg.click("#lang-btn");
await pg.waitForTimeout(500);
if (!(await pg.$(".ai-asmchk[open]"))) await pg.click(".ai-asmchk > summary").catch(() => {});
const ru = await pg.evaluate(() => [...document.querySelectorAll(".ai-asmchk *")].filter(e => e.children.length === 0 && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const ax = await axeOf(pg, ".ai-asmchk");
check("AC-7", !ru.length && !ax.length, "Russian: no English left in the section; axe finds nothing serious", { ru: ru.slice(0, 10), ax }, await snap(pg, "russian"));

await finish(browser, pg);

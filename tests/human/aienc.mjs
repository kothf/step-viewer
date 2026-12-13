// Board in enclosure (docs/FRS-ai.md AI6, FR-AI-042): every step is a click or key press on the packaged app.
// Fixture tests/fixtures/ai/board-box.mcadasm: open box 130 × 90 × 40 (2 mm walls), board 100 × 60 × 1.6 at z 5 on
// one post, C1 Ø10 × 20 0.5 mm from a wall, J1 through the +X wall, four Ø3.2 holes.
// AE-1 no provider: the section opens, Board and Box are guessed, Check runs;
// AE-2 J1 the one clash, C1 the one close part at 0.5 mm, board 1.6 mm, edge 13 mm, tallest C1 20 mm, floor 3 mm;
// AE-3 Locate on a finding marks points on the model and picks the component;
// AE-4 holes: one on its post, three need 3 mm standoffs, M3; Add standoffs is off with a reason while no provider;
// AE-5 a bad clearance ("abc") stays in the field with the message under it and nothing is checked; 0.4 mm drops C1;
// AE-6 with a stand-in provider, Add standoffs opens the enclosure part and writes the request with three points
//      into the composer without sending it;
// AE-7 Russian: no English left in the section, axe finds nothing serious.
import { resolve } from "node:path";
import { open, snap, check, finish, idle, openFiles } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const BASE_URL = "https://standin.example/v1";
const { browser, pg } = await open("aienc");
let calls = 0;
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  calls++;
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: "Nothing." } }] }) });
});
const txt = sel => pg.evaluate(s => document.querySelector(s)?.textContent ?? "", sel);
const findings = () => pg.evaluate(() => [...document.querySelectorAll("[data-enc-f]")].map(li => ({ crit: li.classList.contains("ai-critical"), text: li.querySelector("[data-v=enctext]")?.textContent ?? "" })));

await openFiles(pg, [resolve("tests/fixtures/ai/board-box.mcadasm")]);
await pg.waitForFunction(() => window.__sv.asm.active, null, { timeout: 60000 });
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on");
await pg.click(".ai-enc > summary");
await pg.waitForSelector('.ai-enc[open] [data-enc="run"]:not([disabled])', { timeout: 180000 });

// AE-1
const roles = await pg.evaluate(() => [...document.querySelectorAll(".ai-enc select")].map(s => s.selectedOptions[0]?.textContent));
await pg.click('.ai-enc [data-enc="run"]');
await pg.waitForSelector("[data-enc-f], [data-v=encnone]", { timeout: 60000 });
await idle(pg);
check("AE-1", roles.join() === "Board,Box" && calls === 0, "no provider: Board and Box guessed, the check runs without a model call", { roles, calls }, await snap(pg, "checked"));

// AE-2
const f2 = await findings();
const sum = {};
for (const k of ["encthick", "encnear", "encedge", "enctall", "encroom", "encfloor", "enccount"]) sum[k] = await txt(`[data-v=${k}]`);
check("AE-2", f2.length === 2 && f2[0].crit && /J1/.test(f2[0].text) && !f2[1].crit && /C1/.test(f2[1].text) && /0\.5/.test(f2[1].text) &&
  /1\.6/.test(sum.encthick) && /C1/.test(sum.encnear) && /13(\.0+)? mm/.test(sum.encedge) && /C1/.test(sum.enctall) && /20/.test(sum.enctall) && /3(\.0+)? mm/.test(sum.encfloor),
  "J1 through the wall first (critical), C1 at 0.5 mm; board 1.6 mm, edge 13 mm, tallest C1 20 mm, floor gap 3 mm", { f2, sum });

// AE-3
await pg.click('[data-enc-f="0"] [data-enc="loc"]');
await idle(pg);
const m3 = await pg.evaluate(() => ({ marks: window.__sv.ai().encMarks, picked: window.__sv.asm.selection?.() ?? null, sel: !!document.querySelector('[data-enc-f="0"].sel') }));
check("AE-3", m3.marks > 0 && m3.sel, "Locate marks the clash on the model and highlights the row", m3, await snap(pg, "locate"));

// AE-4
const holes = await pg.evaluate(() => [...document.querySelectorAll("[data-enc-h]")].map(tr => [...tr.querySelectorAll("td")].slice(0, 3).map(td => td.textContent)));
const soOff = await pg.evaluate(() => ({ dis: document.querySelector('[data-enc="standoffs"]')?.disabled, why: document.querySelector("[data-v=encsowhy]")?.textContent ?? "" }));
const seated = holes.filter(h => /touches/.test(h[2])).length, needs = holes.filter(h => /Needs a standoff, 3(\.0+)? mm/.test(h[2])).length;
check("AE-4", holes.length === 4 && holes.every(h => h[0] === "Ø3.2" && h[1] === "M3") && seated === 1 && needs === 3 && soOff.dis && /Settings/.test(soOff.why),
  "four Ø3.2 holes for M3: one on its post, three need 3 mm standoffs; Add standoffs is off and says why", { holes, soOff }, await snap(pg, "holes"));

// AE-5
await pg.fill('[data-enc="limit"]', "abc");
await pg.press('[data-enc="limit"]', "Tab");
await idle(pg);
const bad = await pg.evaluate(() => ({ v: document.querySelector('[data-enc="limit"]').value, inv: document.querySelector('[data-enc="limit"]').getAttribute("aria-invalid"), msg: document.querySelector("[data-v=encbad]")?.textContent ?? "", run: document.querySelector('[data-enc="run"]').disabled }));
await pg.fill('[data-enc="limit"]', "0.4");
await pg.press('[data-enc="limit"]', "Tab");
await idle(pg);
if (await pg.$('.ai-enc [data-enc="run"]:not([disabled])')) await pg.click('.ai-enc [data-enc="run"]');
await idle(pg);
const f5 = await findings();
check("AE-5", bad.v === "abc" && bad.inv === "true" && bad.msg.length > 0 && f5.length === 1 && /J1/.test(f5[0].text),
  "a bad clearance stays in the field with the reason under it; 0.4 mm leaves only J1", { bad, f5 }, await snap(pg, "limit"));

// AE-6 stand-in provider, Add standoffs
await pg.keyboard.press("Control+,");
await pg.click("#pt-assistant");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.fill("#pp-assistant [data-ai=reasoning]", "stand-think");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready");
await idle(pg);
const n6 = calls;
await pg.click('[data-enc="standoffs"]');
await pg.waitForFunction(() => window.__sv.modeller.active, null, { timeout: 60000 }).catch(() => {});
await pg.waitForFunction(() => /standoff/i.test(document.querySelector("#ai-q")?.value ?? ""), null, { timeout: 30000 }).catch(() => {});
const q = await pg.evaluate(() => ({ text: document.querySelector("#ai-q")?.value ?? "", focus: document.activeElement?.id, part: window.__sv.modeller.active }));
const pts = (q.text.split("height:")[1]?.match(/\(\s*-?[\d.]+,\s*-?[\d.]+(,\s*-?[\d.]+)?\s*\)/g) ?? []).length;
check("AE-6", q.part && pts === 3 && q.focus === "ai-q" && calls === n6, "Add standoffs opens the enclosure part and writes the request with three points, not sent", { ...q, pts, sent: calls - n6 }, await snap(pg, "standoffs"));

// AE-7 Russian (back in the assembly)
await pg.evaluate(() => document.querySelector("#mc-ret button, #mc-ret [data-a]")?.click());
await pg.waitForFunction(() => window.__sv.asm.active, null, { timeout: 60000 }).catch(() => {});
await pg.click("#lang-btn");
await pg.waitForTimeout(500);
if (!(await pg.$(".ai-enc[open]"))) await pg.click(".ai-enc > summary").catch(() => {});
const ru = await pg.evaluate(() => [...document.querySelectorAll(".ai-enc *")].filter(e => e.children.length === 0 && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const ax = await axeOf(pg, ".ai-enc");
check("AE-7", !ru.length && !ax.length, "Russian: no English left in the section; axe finds nothing serious", { ru: ru.slice(0, 10), ax }, await snap(pg, "russian"));

await finish(browser, pg);

// Estimate cost by hand (docs/FRS-ai.md AI12, AT-AI12-5): every step is a click or key press; no key and no model.
// CE-1 no part: the section is there before the assistant is set up and says to open a part;
// CE-2 a 100 × 60 × 20 block with no material: CNC and sheet metal are off with their reasons, printing is priced,
//      the note says to pick a material;
// CE-3 Al 6061 from the library: CNC is priced, the cheapest process carries the badge and the summary chip;
// CE-4 a process's breakdown: its lines add up to the per part cost, the button says it is open;
// CE-5 quantity 0 is refused under the field and nothing changes; 100 is taken, the batch column follows and the
//      CNC cost per part falls;
// CE-6 a rate: CNC machine 80 → 160 raises CNC, Tab goes on to the next field; Use the starting rates puts it back;
// CE-7 the quantity table has 1, 10, 100, 1000 with the cheapest of each row marked;
// CE-8 Copy as CSV puts the English table on the clipboard; Ask how to make it cheaper is off and says why;
// CE-9 Russian: no English left in the section, axe finds nothing serious.
import { open, snap, check, finish, makeBlock, idle } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const { browser, pg } = await open("aicost");
await pg.context().grantPermissions(["clipboard-read", "clipboard-write"]);
const st = () => pg.evaluate(() => window.__sv.ai().cost);
const row = id => pg.evaluate(i => {
  const r = document.querySelector(`#rp-ai [data-cost-p="${i}"]`);
  if (!r) return null;
  const v = k => r.querySelector(`[data-v=${k}]`)?.textContent.trim() ?? "";
  return { off: v("costoff"), per: v("costper"), batch: v("costbatch"), best: !!r.querySelector("[data-v=costbest]"), warn: [...r.querySelectorAll("[data-v=costwarn]")].map(x => x.textContent.trim()) };
}, id);
const num = s => parseFloat(String(s).replace(/[^\d.,-]/g, "").replace(",", "."));

// CE-1
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-cost");
await pg.click(".ai-cost > summary");
const c1 = await pg.evaluate(() => ({ why: document.querySelector("#rp-ai [data-v=costwhy]")?.textContent ?? "", table: !!document.querySelector("#rp-ai .ai-costtable") }));
check("CE-1", /Open a part/.test(c1.why) && !c1.table, "no part: the section says to open a part, no table", c1, await snap(pg, "nopart"));

// CE-2
await makeBlock(pg, 100, 60, 20);
await pg.mouse.click(5, 300);
await pg.keyboard.press("Escape");
await idle(pg);
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai .ai-costtable");
const c2 = { cnc: await row("cnc"), fdm: await row("fdm"), sla: await row("sla"), sheet: await row("sheet"), note: await pg.$eval("#rp-ai [data-v=costnomat]", e => e.textContent).catch(() => "") };
check("CE-2", /Pick a material/.test(c2.cnc?.off ?? "") && /Not a sheet metal part/.test(c2.sheet?.off ?? "") && num(c2.fdm?.per) > 0 && num(c2.sla?.per) > 0 && /No material/.test(c2.note),
  "no material: CNC and sheet metal off with reasons, printing priced, note to pick a material", c2, await snap(pg, "nomaterial"));

// CE-3: the material from the library
await pg.locator('#mc-tree [data-id="material"]').first().dblclick();
await pg.waitForTimeout(400);
await pg.click('#mc-pm [data-a="matpick"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.type("#mat-q", "6061", { delay: 20 });
await pg.waitForTimeout(250);
await pg.keyboard.press("ArrowDown");
await pg.keyboard.press("Enter");
await pg.waitForTimeout(300);
await pg.click("#mc-ok");
await idle(pg);
await pg.keyboard.press("Control+i");
await pg.waitForFunction(() => !document.querySelector('#rp-ai [data-cost-p="cnc"] [data-v=costoff]'), null, { timeout: 10000 }).catch(() => {});
const s3 = await st();
const cheapest = s3.estimate?.cheapest;
const c3 = { cnc: await row("cnc"), chip: await pg.$eval("#rp-ai [data-v=costcheap]", e => e.textContent).catch(() => ""), cheapest, best: cheapest ? (await row(cheapest))?.best : false, mat: await pg.$eval("#rp-ai [data-v=costmat]", e => e.textContent).catch(() => "") };
const cncRow = s3.estimate?.rows.find(r => r.id === "cnc");
check("CE-3", num(c3.cnc?.per) > 0 && Math.abs(num(c3.cnc.per) - cncRow.perPart) < 0.006 && c3.best && /from/.test(c3.chip) && /6061/.test(c3.mat),
  "Al 6061: CNC priced as the estimate says, the cheapest process has the badge and the summary chip", c3, await snap(pg, "material"));

// CE-4: the CNC breakdown
await pg.click('#rp-ai [data-cost-p="cnc"] [data-cost=open]');
await pg.waitForSelector("#ai-costwhy ul");
const c4 = await pg.evaluate(() => ({
  lines: [...document.querySelectorAll("#ai-costwhy [data-v=costline]")].map(l => [...l.children].map(c => c.textContent.trim())),
  expanded: document.querySelector('#rp-ai [data-cost-p="cnc"] [data-cost=open]').getAttribute("aria-expanded"),
  focus: document.activeElement?.dataset.cost ?? "",
}));
const sum4 = c4.lines.reduce((a, l) => a + num(l[1]), 0);
check("CE-4", c4.lines.length >= 3 && Math.abs(sum4 - num(c3.cnc.per)) < 0.03 && c4.expanded === "true" && c4.focus === "open",
  "the CNC lines add up to the per part cost; the button says it is open and keeps the focus", { ...c4, sum4 }, await snap(pg, "breakdown"));

// CE-5: quantity
const qty = '#rp-ai [data-cost="qty"]';
await pg.fill(qty, "0");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(200);
const c5a = await pg.evaluate(q => ({ inv: document.querySelector(q).getAttribute("aria-invalid"), msg: document.querySelector("#ai-costbad-qty")?.textContent ?? "" }), qty);
const q5a = (await st()).rates.qty;
await pg.fill(qty, "100");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(300);
const c5b = { head: await pg.$$eval("#rp-ai .ai-costtable thead th", e => e.map(x => x.textContent.trim())), cnc: await row("cnc"), qty: (await st()).rates.qty };
check("CE-5", c5a.inv === "true" && /whole number/.test(c5a.msg) && q5a === 10 && c5b.qty === 100 && c5b.head.some(h => /Batch of 100/.test(h)) && num(c5b.cnc.per) < num(c3.cnc.per),
  "0 refused under the field with nothing changed; 100 taken, batch column and lower CNC per part", { c5a, q5a, c5b }, await snap(pg, "quantity"));

// CE-6: a rate, then the starting rates
await pg.click(".ai-costrates > summary");
const cncRate = '#rp-ai [data-cost-r="cncH"]';
await pg.fill(cncRate, "160");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(300);
const c6a = { cnc: await row("cnc"), focus: await pg.evaluate(() => document.activeElement?.dataset.costR ?? ""), rates: await pg.$eval(".ai-costrates", e => e.open) };
await pg.click('#rp-ai [data-cost="reset"]');
await pg.waitForTimeout(300);
const c6b = { cnc: await row("cnc"), value: await pg.inputValue(cncRate), focus: await pg.evaluate(() => document.activeElement?.dataset.cost ?? "") };
check("CE-6", num(c6a.cnc.per) > num(c5b.cnc.per) && c6a.focus === "printH" && c6a.rates && c6b.value === "80" && num(c6b.cnc.per) === num(c5b.cnc.per) && c6b.focus === "reset",
  "CNC machine 160 raises CNC, Tab goes on to FDM printer; Use the starting rates puts 80 back", { c6a, c6b }, await snap(pg, "rates"));

// CE-7: quantity table
await pg.click(".ai-costqty > summary");
const c7 = await pg.$$eval("#rp-ai .ai-costqty tr[data-cost-q]", rs => rs.map(r => ({ q: r.dataset.costQ, best: r.querySelectorAll("td.best").length })));
check("CE-7", c7.map(r => r.q).join() === "1,10,100,1000" && c7.every(r => r.best >= 1), "quantity table 1 to 1000, cheapest of each row marked", c7, await snap(pg, "quantities"));

// CE-8: CSV, Ask
await pg.click('#rp-ai [data-cost="csv"]');
await pg.waitForTimeout(300);
const clip = await pg.evaluate(() => navigator.clipboard.readText());
const c8 = { head: clip.split("\n")[0], copied: await pg.$eval("[data-v=costcopied]", e => e.textContent), ask: await pg.$eval('#rp-ai [data-cost="ask"]', e => ({ off: e.disabled, why: e.getAttribute("aria-description") ?? "" })) };
check("CE-8", /^Process,Item,Cost per part \(€\),Batch of 100 \(€\)/.test(c8.head) && /CNC milling,Total/.test(clip) && c8.copied === "Copied" && c8.ask.off && c8.ask.why.length > 0,
  "Copy as CSV puts the English table on the clipboard; Ask is off with a reason before set-up", c8, await snap(pg, "csv"));

// CE-9: Russian, axe
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(300);
const ru = await pg.$eval("#rp-ai .ai-cost", e => e.innerText);
const english = ru.split("\n").filter(l => /\b(the|per|part|process|cost|rates|quantity|batch|machining|printing)\b/i.test(l));
const axe = await axeOf(pg, "#rp-ai .ai-cost");
const bad = axe.filter(v => v.impact === "serious" || v.impact === "critical");
check("CE-9", english.length === 0 && bad.length === 0, "Russian: no English left; axe finds nothing serious", { english, bad: bad.map(v => v.id) }, await snap(pg, "russian"));
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());

await finish(browser, pg);

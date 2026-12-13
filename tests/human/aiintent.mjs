// Tidy up my model by hand (docs/FRS-ai.md AI9, AT-AI9-1..4): every step is a click or key press; the plate is made by
// the Assistant through a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// IT-1 no part: the section says to open a part;
// IT-2 the plate: renames suggested (Boss 10 mm, Fillet R3, Cut 10 mm deep, Sketch_Boss_10mm), Sketch1 not fully defined;
// IT-3 Rename on Fillet1 is one undo step and the tree shows the new name; focus moves on;
// IT-4 10 mm repeated in 2 places; 1abc refused under the field; Link as Thickness adds the variable, volume unchanged;
// IT-5 Clean up all = one undo step "Clean up the model" (names, Sketch1 defined, empty Sketch3 gone); one Undo puts it back;
// IT-6 Name with Assistant fills the request and sends nothing;
// IT-7 Russian: suggested names in Russian, no English left in the section, axe finds nothing serious.
import { open, snap, check, finish, idle } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const BASE_URL = "https://standin.example/v1";
const PLATE = `const p = mc.part ?? mc.newPart("Plate");
const s = p.sketch("XY"); s.rect(0, 0, 60, 40);
const base = p.extrude(s, 10);
p.fillet(base.edges("top"), 3);
const h = p.sketch(base.face("top")); h.circle(30, 20, 5);
p.cut(h, 10);
p.sketch("XZ");
await p.build();`;

const { browser, pg } = await open("aiintent");
const seen = []; let replies = [];
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  seen.push({ url: r.url(), body: r.postData() ?? "" });
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }, { id: "stand-think" }] }) });
  const text = replies.shift() ?? "Nothing more.";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 }); await idle(pg); };
const st = () => pg.evaluate(() => window.__sv.ai().intent);
const doc = () => pg.evaluate(() => window.__sv.model.store.doc);
const vol = () => pg.evaluate(() => window.__sv.model.last()?.props?.volume ?? null);
const line = name => pg.locator(".ai-itl").filter({ has: pg.locator(".ai-xhead", { hasText: name }) });

// IT-1
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-intent");
if (!(await pg.$(".ai-intent[open]"))) await pg.click(".ai-intent > summary");
const w1 = await pg.evaluate(() => document.querySelector(".ai-intent [data-v=itwhy]")?.textContent ?? "");
check("IT-1", /Open a part/.test(w1), "no part: the section says to open a part", { w1 }, await snap(pg, "nopart"));

// make the plate through the stand-in
await pg.click(".ai-setup [data-ai=settings]");
await pg.waitForSelector("#prefs-dlg[open] #pp-assistant:not([hidden])");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.fill("#pp-assistant [data-ai=reasoning]", "stand-think");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready");
replies = ["Here it is.\n```js\n" + PLATE + "\n```"];
await pg.click("#ai-q");
await pg.keyboard.type("a 60 x 40 plate, 10 thick, R3 on the top edges, a 10 mm hole 10 deep");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
await pg.waitForSelector(".ai-intent [data-it-f]", { timeout: 20000 });

// IT-2
const s2 = await st();
const names = Object.fromEntries(s2.findings.filter(f => f.kind === "name").map(f => [f.name, f.to]));
const define = s2.findings.filter(f => f.kind === "define").map(f => f.name);
const badge = await pg.evaluate(() => document.querySelector("[data-v=itcount]")?.textContent ?? "");
check("IT-2", names.Extrude1 === "Boss 10 mm" && names.Fillet1 === "Fillet R3" && names.Cut1 === "Cut 10 mm deep" && names.Sketch1 === "Sketch_Boss_10mm" && define.includes("Sketch1") && /to tidy/.test(badge),
  "renames suggested from what each feature does; Sketch1 not fully defined", { names, define, badge }, await snap(pg, "found"));

// IT-3
const steps3 = await pg.evaluate(() => window.__sv.model.store.history(1000).undo.length);
await line("Fillet1").locator("[data-it=rename]").click();
await idle(pg);
const d3 = await pg.evaluate(() => ({
  tree: [...document.querySelectorAll("#mc-tree .ft-row")].map(r => r.textContent).join("|"),
  done: document.querySelector("[data-v=itdone]")?.textContent ?? "",
  focus: document.activeElement?.closest(".ai-intent") ? "intent" : document.activeElement?.tagName,
  steps: window.__sv.model.store.history(1000).undo.length,
}));
check("IT-3", /Fillet R3/.test(d3.tree) && /Renamed Fillet1 to Fillet R3/.test(d3.done) && d3.focus === "intent" && d3.steps === steps3 + 1,
  "Rename on Fillet1 is one undo step; the tree shows Fillet R3; focus stays in the section", d3, await snap(pg, "renamed"));

// IT-4
const rep = line("10 mm");
const field = rep.locator("[data-it-in]");
await field.fill("1abc");
await idle(pg);
const bad4 = await pg.evaluate(() => ({ msg: document.querySelector(".ai-intent [data-v=itbad]:not(:empty)")?.textContent ?? "", off: !!document.querySelector(".ai-intent [data-it=link][disabled]") }));
const v0 = await vol();
await field.fill("Thickness");
await field.press("Enter");
await idle(pg);
const d4 = await doc();
const v1 = await vol();
const uses = d4.features.filter(f => JSON.stringify(f).includes("Thickness")).map(f => f.name);
check("IT-4", /Start with a letter/.test(bad4.msg) && bad4.off && (d4.vars ?? []).some(v => v.name === "Thickness") && uses.length === 2 && v0 && Math.abs(v1 - v0) < 1e-6 * v0,
  "1abc is refused under the field; Link as Thickness adds the variable and both places use it; volume unchanged", { bad4, uses, v0, v1 }, await snap(pg, "linked"));

// IT-5
const before5 = JSON.stringify(await doc());
await pg.click(".ai-intent [data-it=all]");
await idle(pg);
const d5 = await doc();
const s5 = await st();
const step5 = await pg.evaluate(() => window.__sv.model.store.history(1).undo[0] ?? "");
const names5 = d5.features.map(f => f.name);
const ok5 = names5.includes("Boss 10 mm") && names5.includes("Cut 10 mm deep") && !names5.includes("Sketch3") && !s5.findings.some(f => f.kind === "define" || f.kind === "name" || f.kind === "empty");
const img5 = await snap(pg, "cleaned");
await pg.keyboard.press("Escape");
await pg.click("#viewport canvas", { position: { x: 20, y: 20 } }).catch(() => {});
await pg.keyboard.press("Control+z");
await idle(pg);
const back5 = JSON.stringify(await doc()) === before5;
check("IT-5", ok5 && /Clean up the model/.test(JSON.stringify(step5)) && back5,
  "Clean up all renames, defines Sketch1 and deletes the empty sketch in one step; one Undo puts it back", { names5, step5, back5, left: s5.findings.map(f => f.kind) }, img5);

// IT-6
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-intent [data-it=ask]");
const n6 = seen.length;
await pg.click(".ai-intent [data-it=ask]");
await idle(pg);
const d6 = await pg.evaluate(() => ({ q: document.querySelector("#ai-q").value, focus: document.activeElement?.id }));
check("IT-6", /^Give these features names/.test(d6.q) && /Extrude1/.test(d6.q) && d6.focus === "ai-q" && seen.length === n6,
  "Name with Assistant fills the request and sends nothing", d6, await snap(pg, "ask"));
await pg.keyboard.press("Control+a"); await pg.keyboard.press("Delete");

// IT-7
await pg.click("#lang-btn");
await pg.waitForTimeout(500);
const s7 = await st();
const ruNames = s7.findings.filter(f => f.kind === "name").map(f => f.to);
const ru = await pg.evaluate(() => [...document.querySelectorAll(".ai-intent *")].filter(e => e.children.length === 0 && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const ax = await axeOf(pg, ".ai-intent");
check("IT-7", ruNames.length > 0 && ruNames.every(n => /[А-Яа-я]/.test(n)) && !ru.length && !ax.length,
  "Russian: suggested names in Russian, no English left in the section; axe finds nothing serious", { ruNames, ru: ru.slice(0, 10), ax }, await snap(pg, "russian"));

await finish(browser, pg);

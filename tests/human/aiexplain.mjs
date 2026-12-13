// Explain my model by hand (docs/FRS-ai.md AI7, AT-AI7-1..4): every step is a click or key press; the part is made by
// the Assistant through a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// XP-1 no part: the section says to open a part;
// XP-2 the plate builds: "All 5 features build", one outline line per feature with its sizes;
// XP-3 depth T = 0 in Parameters: one first cause (Extrude1, Value) with the three others under it, badge "4 fail";
// XP-4 Show selects Extrude1 in the tree; Edit opens its panel (Esc closes it);
// XP-5 Fix with Assistant fills the request and sends nothing;
// XP-6 What's wrong ▸ Explain with Assistant opens the section;
// XP-7 Explain in words sends the outline and the failure, shows the answer, the part is unchanged;
// XP-8 a change marks the answer as older than the part;
// XP-9 Russian: no English left in the section, axe finds nothing serious.
import { open, snap, check, finish, idle } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const BASE_URL = "https://standin.example/v1";
const PLATE = `const p = mc.part ?? mc.newPart("Plate");
p.setVar("T", "10 mm");
const s = p.sketch("XY"); s.rect(0, 0, 60, 40);
const base = p.extrude(s, "T");
p.fillet(base.edges("top"), 3);
const h = p.sketch(base.face("top")); h.circle(30, 20, 5);
p.cut(h);
await p.build();`;

const { browser, pg } = await open("aiexplain");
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

// XP-1
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-explain");
if (!(await pg.$(".ai-explain[open]"))) await pg.click(".ai-explain > summary");
const w1 = await pg.evaluate(() => document.querySelector("[data-v=xwhy]")?.textContent ?? "");
check("XP-1", /Open a part/.test(w1), "no part: the section says to open a part", { w1 }, await snap(pg, "nopart"));

// set up the stand-in, make the plate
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
await pg.keyboard.type("a 60 x 40 plate, 10 thick, R3 on the top edges, a 10 mm hole in the middle");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);

// XP-2
await pg.click(".ai-xoutline > summary");
await idle(pg);
const o2 = await pg.$$eval(".ai-xoutline li", l => l.map(x => x.textContent.trim()));
const ok2 = await pg.evaluate(() => document.querySelector("[data-v=xok]")?.textContent ?? "");
check("XP-2", /All 5 features build/.test(ok2) && o2.length === 5 && o2.some(x => /extrudes Sketch1 10\smm/.test(x)) && o2.some(x => /rounds 4 edges at R\s3\smm/.test(x)) && o2.some(x => /through all/.test(x)),
  "the plate builds: all 5 features build, one outline line per feature with sizes", { ok2, o2 }, await snap(pg, "builds"));

// XP-3
async function setT(v) {
  await pg.click("#t-features");
  await pg.locator('#mc-tree .ft-row[data-id="equations"]').first().click();
  await pg.waitForSelector('#mc-pm .eq-row [data-e="expr"]');
  const e = pg.locator('#mc-pm .eq-row [data-e="name"][value="T"]').locator("xpath=..").locator('[data-e="expr"]');
  await e.fill(v); await e.press("Enter");
  await pg.click('#mc-pm [data-a="ok"]');
  await idle(pg);
}
await setT("0 mm");
await pg.waitForSelector("[data-x-r]", { timeout: 20000 }).catch(() => {});
const r3 = await pg.evaluate(() => ({
  roots: [...document.querySelectorAll("[data-x-r]")].map(li => ({ name: li.querySelector("b")?.textContent, cause: li.querySelector(".ai-xcause")?.textContent, knock: li.querySelector("[data-v=xknock]")?.textContent ?? "", act: li.querySelector("[data-v=xact]")?.textContent })),
  badge: document.querySelector("[data-v=xcount]")?.textContent ?? "",
  states: [...document.querySelectorAll(".ai-xoutline li .sr-only")].map(s => s.textContent),
}));
check("XP-3", r3.roots.length === 1 && r3.roots[0].name === "Extrude1" && r3.roots[0].cause === "Value" && /3 more fail/.test(r3.roots[0].knock) && /^4 fail/.test(r3.badge) && r3.states.filter(s => /Fails/.test(s)).length === 4,
  "depth 0: one first cause (Extrude1, Value) with three features under it; outline marks the four in words", r3, await snap(pg, "fails"));

// XP-4
await pg.click("[data-x-r] [data-x=show]");
await idle(pg);
const sel4 = await pg.evaluate(() => document.querySelector("#mc-tree .ft-row.sel")?.textContent ?? "");
await pg.click("[data-x-r] [data-x=edit]");
await idle(pg);
const pm4 = await pg.evaluate(() => document.querySelector("#mc-pm h3")?.textContent ?? "");
const img4 = await snap(pg, "edit");
await pg.keyboard.press("Escape");
await idle(pg);
check("XP-4", /Extrude1/.test(sel4) && /Extrude/.test(pm4), "Show selects Extrude1 in the tree; Edit opens its panel", { sel4, pm4 }, img4);

// XP-5
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on [data-x-r]");
const n5 = seen.length;
await pg.click("[data-x-r] [data-x=fix]");
await idle(pg);
const d5 = await pg.evaluate(() => ({ q: document.querySelector("#ai-q").value, focus: document.activeElement?.id }));
check("XP-5", /^Fix Extrude1: /.test(d5.q) && /Try|Edit it and type another value/.test(d5.q) && d5.focus === "ai-q" && seen.length === n5,
  "Fix with Assistant fills the request and sends nothing", d5, await snap(pg, "fix"));
await pg.keyboard.press("Control+a"); await pg.keyboard.press("Delete");

// XP-6
await pg.click(".ai-explain > summary");   // fold it
await idle(pg);
await pg.click("#mc-errors .mc-wrong-h").catch(() => {});
await pg.waitForSelector("#mc-errors [data-a=wexplain]", { timeout: 5000 }).catch(() => {});
await pg.click("#mc-errors [data-a=wexplain]");
await idle(pg);
const d6 = await pg.evaluate(() => ({ open: !!document.querySelector(".ai-explain[open]"), focus: document.activeElement?.closest(".ai-explain") ? "explain" : document.activeElement?.tagName }));
check("XP-6", d6.open && d6.focus === "explain", "What's wrong ▸ Explain with Assistant opens the section and moves focus there", d6, await snap(pg, "wrong"));

// XP-7
const doc7 = await pg.evaluate(() => JSON.stringify(window.__sv.model.store.doc));
const n7 = seen.length;
replies = ["The part is a plate. Extrude1 has a depth of 0, so nothing is made and the rest has no body. Set T back to 10 mm."];
await pg.click("[data-x=words]");
await pg.waitForSelector("[data-v=xwords]", { timeout: 30000 });
const req = JSON.parse(seen[n7]?.body || "{}");
const user = (req.messages ?? []).map(m => typeof m.content === "string" ? m.content : "").join("\n");
const d7 = await pg.evaluate(() => ({ words: document.querySelector("[data-v=xwords]")?.textContent ?? "", focus: document.activeElement?.dataset.x }));
const same7 = doc7 === await pg.evaluate(() => JSON.stringify(window.__sv.model.store.doc));
check("XP-7", seen.length === n7 + 1 && /extrudes Sketch1 0\smm|Extrude1:/.test(user) && /What fails/.test(user) && /Answer in English/.test(user) && /plate/.test(d7.words) && same7 && d7.focus === "words",
  "Explain in words sends the outline and the failure, shows the answer; the part is unchanged", { user: user.slice(0, 400), d7, same7 }, await snap(pg, "words"));

// XP-8
await setT("10 mm");
await pg.waitForSelector("[data-v=xok]", { timeout: 20000 }).catch(() => {});
const d8 = await pg.evaluate(() => ({ stale: document.querySelector("[data-v=xstale]")?.textContent ?? "", ok: document.querySelector("[data-v=xok]")?.textContent ?? "" }));
check("XP-8", /changed since/.test(d8.stale) && /All 5/.test(d8.ok), "back to 10 mm: all builds, the answer says the part changed since", d8, await snap(pg, "stale"));

// XP-9
await setT("0 mm");
await pg.click("#lang-btn");
await pg.waitForTimeout(500);
const ru = await pg.evaluate(() => [...document.querySelectorAll(".ai-explain *")].filter(e => e.children.length === 0 && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const ol = await pg.$$eval(".ai-xoutline li", l => l.map(x => x.textContent.trim()));
const ax = await axeOf(pg, ".ai-explain");
check("XP-9", !ru.length && ol.every(x => /[А-Яа-я]/.test(x)) && !ax.length, "Russian: no English left in the section; axe finds nothing serious", { ru: ru.slice(0, 10), ol, ax }, await snap(pg, "russian"));

await finish(browser, pg);

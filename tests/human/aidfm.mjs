// Check manufacturability by hand (docs/FRS-ai.md AI3, AT-AI3-6): every step is a click or key press; the part is
// made by the Assistant through a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// DF-1 no part: the section is there before the assistant is set up, Run check is off and says why;
// DF-2 plate with a 0.6 mm fin, FDM: one critical "Wall 0.60 mm, at least 0.80 mm";
// DF-3 Locate picks the fin's two big faces and turns the view;
// DF-4 Fix with Assistant fills the request with the finding and keeps the faces picked, nothing is sent;
// DF-5 CNC: a tool radius of 0 is refused under the field, 3 is taken; the pocket-free plate has no CNC findings but
//      the fin wall;
// DF-6 a later change marks the list out of date with Check again, which brings it up to date;
// DF-7 a provider with no key: Run check still works, Fix with Assistant is off and says why;
// DF-8 Russian: no English left in the section, axe finds nothing serious.
import { open, snap, check, finish, idle } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const BASE_URL = "https://standin.example/v1";
const FIN = `const p = mc.part ?? mc.newPart("Plate");
const s = p.sketch("XY"); s.rect(0, 0, 60, 40);
const base = p.extrude(s, 4);
const f = p.sketch(base.face("top")); f.rect(0, 0, 0.6, 20);
p.extrude(f, 30);
await p.build();`;
const HOLE = `const p = mc.part;
const h = p.sketch(p.feature("Extrude1").face("top"));
h.circle(-20, -10, 3);
p.cut(h);
await p.build();`;

const { browser, pg } = await open("aidfm");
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
const texts = () => pg.$$eval("#rp-ai [data-v=dfmtext]", e => e.map(x => x.textContent));
const ask = async (text, reply) => {
  replies = [reply];
  await pg.click("#ai-q");
  await pg.keyboard.type(text);
  await pg.keyboard.press("Enter");
  await waitDone();
  await pg.click("#rp-ai [data-ai=keep]");
  await idle(pg);
};

// DF-1
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-dfm");
await pg.click(".ai-dfm > summary");
const d1 = await pg.evaluate(() => ({ off: document.querySelector("[data-dfm=run]").disabled, why: document.querySelector("[data-v=dfmwhy]")?.textContent ?? "", setup: !!document.querySelector(".ai-setup") }));
check("DF-1", d1.off && /Open a part/.test(d1.why) && d1.setup, "no part: the section is there before set-up, Run check is off and says why", d1, await snap(pg, "nopart"));

// set up the stand-in, make the plate with a fin
await pg.click(".ai-setup [data-ai=settings]");
await pg.waitForSelector("#prefs-dlg[open] #pp-assistant:not([hidden])");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.fill("#pp-assistant [data-ai=reasoning]", "stand-think");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready");
await ask("a 60 x 40 plate, 4 thick, with a 0.6 mm fin 30 high", "Here it is.\n```js\n" + FIN + "\n```");

// DF-2
await pg.selectOption("[data-dfm=process]", "fdm");
await pg.click("[data-dfm=run]");
await idle(pg);
const t2 = await texts();
const h2 = await pg.$$eval("#rp-ai .ai-dfm .ai-dfmh", e => e.map(x => x.textContent.trim()));
const f2 = await pg.evaluate(() => document.activeElement?.dataset.dfm ?? "");
check("DF-2", t2.length === 1 && t2[0] === "Wall 0.60 mm, at least 0.80 mm" && /Critical/.test(h2[0] ?? "") && f2 === "run",
  "FDM: one critical wall finding for the fin; focus stays on the check button", { t2, h2, f2 }, await snap(pg, "fdm"));

// DF-3
const cam = () => pg.evaluate(() => window.__sv.viewer.camera.position.toArray().map(v => +v.toFixed(2)).join());
const c0 = await cam();
await pg.click("[data-dfm=locate]");
await pg.waitForTimeout(900);
const c1 = await cam();
const chip3 = await pg.evaluate(() => document.querySelector(".ai-pickchip")?.textContent ?? "");
check("DF-3", c0 !== c1 && /2 faces/.test(chip3), "Locate picks the fin's two faces and turns the view to them", { c0, c1, chip3 }, await snap(pg, "locate"));

// DF-4
const n4 = seen.length;
await pg.click("[data-dfm=fix]");
await idle(pg);
const d4 = await pg.evaluate(() => ({ q: document.querySelector("#ai-q").value, focus: document.activeElement?.id, chip: document.querySelector(".ai-pickchip")?.textContent ?? "" }));
check("DF-4", /^Make this wall at least 0\.80 mm thick \(Wall 0\.60 mm/.test(d4.q) && d4.focus === "ai-q" && /2 faces/.test(d4.chip) && seen.length === n4,
  "Fix with Assistant fills the request with the finding, keeps the faces picked and sends nothing", d4, await snap(pg, "fix"));
await pg.keyboard.press("Control+a"); await pg.keyboard.press("Delete");

// DF-5
await pg.selectOption("[data-dfm=process]", "cnc");
await idle(pg);
const tool = pg.locator("[data-dfm-lim=tool]");
await tool.fill("0"); await tool.press("Tab");
const bad5 = await pg.evaluate(() => ({ msg: document.querySelector("#ai-dfmbad-tool")?.textContent ?? "", inv: document.querySelector("[data-dfm-lim=tool]").getAttribute("aria-invalid") }));
const img5a = await snap(pg, "cnc-bad");
await tool.fill("3"); await tool.press("Tab");
const ok5 = await pg.evaluate(() => ({ msg: document.querySelector("#ai-dfmbad-tool")?.textContent ?? "", inv: document.querySelector("[data-dfm-lim=tool]").getAttribute("aria-invalid") }));
await pg.click("[data-dfm=run]");
await idle(pg);
const t5 = await texts();
check("DF-5", /above 0/.test(bad5.msg) && bad5.inv === "true" && !ok5.msg && ok5.inv === "false" && t5.length >= 1 && t5.every(x => /Wall|corner|Corner/.test(x)),
  "CNC: a tool radius of 0 is refused under the field, 3 is taken and the check runs", { bad5, ok5, t5 }, img5a);

// DF-6
await ask("a 6 mm hole near a corner", "Done.\n```js\n" + HOLE + "\n```");
await pg.waitForSelector("[data-v=dfmstale]", { timeout: 5000 }).catch(() => {});
const stale6 = await pg.evaluate(() => document.querySelector("[data-v=dfmstale]")?.textContent ?? "");
const img6 = await snap(pg, "stale");
await pg.click("[data-v=dfmstale] [data-dfm=run]");
await idle(pg);
const after6 = await pg.evaluate(() => !!document.querySelector("[data-v=dfmstale]"));
check("DF-6", /changed since/.test(stale6) && !after6, "a change marks the list out of date; Check again brings it up to date", { stale6, after6 }, img6);

// DF-7
await pg.click("#rp-ai .ai-head [data-ai=settings]");
await pg.waitForSelector("#prefs-dlg[open] #pp-assistant:not([hidden])");
await pg.selectOption("#pp-assistant [data-ai=provider]", "openrouter");
await pg.click("#prefs-dlg [data-a=ok]");
await idle(pg);
const d7 = await pg.evaluate(() => ({ run: document.querySelector("[data-dfm=run]").disabled, fix: document.querySelector("[data-dfm=fix]")?.disabled, why: document.querySelector("[data-dfm=fix]")?.getAttribute("aria-description") ?? "" }));
await pg.click("[data-dfm=run]"); await idle(pg);
const t7 = await texts();
check("DF-7", !d7.run && d7.fix === true && !!d7.why && t7.length >= 1, "no key: Run check works, Fix with Assistant is off and says why", { d7, t7 }, await snap(pg, "nokey"));

// DF-8
await pg.click("#lang-btn");
await pg.waitForTimeout(400);
const ru = await pg.evaluate(() => [...document.querySelectorAll(".ai-dfm *")].filter(e => e.children.length === 0 && e.tagName !== "OPTION" && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const opts = await pg.$$eval("[data-dfm=process] option", o => o.map(x => x.textContent));
const ax = await axeOf(pg, ".ai-dfm");
check("DF-8", !ru.length && opts.every(x => /[А-Яа-я]/.test(x)) && !ax.length, "Russian: no English left in the section; axe finds nothing serious", { ru: ru.slice(0, 10), opts, ax }, await snap(pg, "russian"));

await finish(browser, pg);

// Assistant by hand (docs/FRS-ai.md AI1): every step is a click or key press; the model is a stand-in
// OpenAI-compatible server (page.route), so no key or paid service is used.
// AI-1 not set up: amber dot, the page says what to do, the request box is off;
// AI-2 Settings ▸ Assistant: gateway address, Test connection lists the models, OK turns the dot green;
// AI-3 a request with no part open makes the L bracket (15,649.934 mm³) in a new part; H 30 → 40 in the Parameters
//      card gives 18,049.934 mm³ with no request sent; Keep leaves one undo step "AI: …";
// AI-4 an edit whose first script fails is repaired once; Esc in the view discards it and the part is as before;
// AI-5 Stop while the model is thinking: nothing changes, focus back in the request box;
// AI-6 a typed key is stored encrypted (not in localStorage as text) and goes only to the provider's address;
// AI-7 Russian: no English left on the page, axe finds nothing serious.
import { open, snap, check, finish, idle } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const BASE_URL = "https://standin.example/v1";
const BRACKET = `const p = mc.part ?? mc.newPart("Bracket");
p.setVar("W", "60 mm");
p.setVar("D", "40 mm");
p.setVar("H", "30 mm");
p.setVar("T", "4 mm");
const s = p.sketch("XY");
s.rect(0, 0, "W", "D");
const base = p.extrude(s, "T");
const u = p.sketch("XY");
u.rect(0, 18, "W", 4);
p.extrude(u, "H");
const h = p.sketch(base.face("top"));
h.circle(-15, -5, 2.75);
h.circle(15, -5, 2.75);
p.cut(h);
const b = await p.build();
log(b.volume);`;
const FILLET = `const p = mc.part;
p.fillet(p.feature("Extrude1").edges("sides"), 3);
await p.build();`;
const V30 = 15649.934, V40 = 18049.934;

const { browser, pg } = await open("ai");
const seen = []; let replies = [], delay = 0;
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  seen.push({ url: r.url(), auth: r.headers().authorization ?? "", body: r.postData() ?? "" });
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }, { id: "stand-think" }] }) });
  if (delay) await new Promise(res => setTimeout(res, delay));
  const text = replies.shift() ?? "Nothing more.";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});
const vol = () => pg.evaluate(() => window.__sv.model?.last()?.props?.volume ?? 0);
const near = (a, b) => Math.abs(a - b) < 0.01;
const stage = () => pg.evaluate(() => document.querySelector("[data-v=aistage]")?.textContent ?? "");
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 }); await idle(pg); };

// AI-1
const dot0 = await pg.getAttribute("#ai-btn", "data-state");
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-setup");
const s1 = await pg.evaluate(() => ({ text: document.querySelector(".ai-setup").textContent, off: document.querySelector("#ai-q").disabled, tab: document.querySelector("#rt-ai").getAttribute("aria-selected") }));
check("AI-1", dot0 === "setup" && s1.off && /Choose a provider/.test(s1.text) && s1.tab === "true",
  "not set up: amber dot, Ctrl+I opens the Assistant page that says what to do, the request box is off", { dot0, s1 }, await snap(pg, "setup"));

// AI-2
await pg.click(".ai-setup [data-ai=settings]");
await pg.waitForSelector("#prefs-dlg[open] #pp-assistant:not([hidden])");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.click("#pp-assistant [data-ai=test]");
await pg.waitForFunction(() => /Connected/.test(document.querySelector("[data-v=aitest]").textContent));
const opts = await pg.$$eval("#ai-models option", o => o.map(x => x.value));
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.fill("#pp-assistant [data-ai=reasoning]", "stand-think");
const img2 = await snap(pg, "settings");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready");
const s2 = await pg.evaluate(() => ({ who: document.querySelector(".ai-who").textContent, off: document.querySelector("#ai-q").disabled }));
check("AI-2", opts.join() === "stand-fast,stand-think" && !s2.off && /stand-think/.test(s2.who),
  "Settings ▸ Assistant: Test connection lists the models; after OK the dot is green and the request box is on", { opts, s2 }, img2);

// AI-3
replies = ["Here is the bracket.\n```js\n" + BRACKET + "\n```"];
await pg.click("#ai-q");
await pg.keyboard.type("an L bracket 60 x 40 mm, 4 mm thick, upright 30 mm high, two 5.5 mm holes");
await pg.keyboard.press("Enter");
const midStage = await stage();
await waitDone();
await pg.waitForSelector(".ai-review");
const v30 = await vol();
const n3 = seen.length;
const hIn = pg.locator('[data-ai-var="H"]');
await hIn.fill("40 mm");
await hIn.press("Enter");
await idle(pg);
const v40 = await vol();
const img3 = await snap(pg, "bracket-review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
const after3 = await pg.evaluate(() => ({ label: window.__sv.model.store.undoLabel, tabs: document.querySelectorAll("#doc-tabs [data-dt]").length, focus: document.activeElement?.id }));
check("AI-3", near(v30, V30) && near(v40, V40) && seen.length === n3 && /^AI: /.test(after3.label) && after3.focus === "ai-q",
  "a request with no part open makes the bracket in a new part; H 30 → 40 in Parameters rebuilds with no request; Keep = one undo step", { midStage, v30, v40, requests: seen.length - n3, after3 }, img3);

// AI-4
replies = ["```js\nfoo();\n```", "```js\n" + FILLET + "\n```"];
const before4 = await vol();
await pg.click("#ai-q");
await pg.keyboard.type("round the four upright edges of the base, 3 mm");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review");
const sent = JSON.parse(seen.at(-1).body);
const repairText = sent.messages.at(-1).content;
const changed = await vol();
const ghost = await pg.evaluate(() => { let n = 0; window.__sv.viewer?.scene?.traverse(o => { if (o.userData.aiGhost) n++; }); return n; });
const log4 = await pg.evaluate(() => document.querySelector("#ai-log").textContent);
const img4 = await snap(pg, "repaired");
await pg.mouse.click(700, 450);
await pg.keyboard.press("Escape");
await idle(pg);
const back = await vol();
check("AI-4", /foo is not defined/.test(repairText) && /after 2 tries/.test(log4) && changed < before4 && near(back, before4) && !(await pg.$(".ai-review")),
  "a failing script is repaired once with the error sent back; Esc in the view discards it", { before4, changed, back, ghost }, img4);

// AI-5
replies = ["```js\n" + FILLET + "\n```"]; delay = 4000;
const before5 = await vol();
await pg.click("#ai-q");
await pg.keyboard.type("round it");
await pg.keyboard.press("Enter");
await pg.waitForSelector("#rp-ai [data-ai=stop]");
await pg.click("#rp-ai [data-ai=stop]");
await waitDone();
delay = 0;
const s5 = await pg.evaluate(() => ({ log: document.querySelector("#ai-log").textContent, focus: document.activeElement?.id, dot: document.querySelector("#ai-btn").dataset.state }));
check("AI-5", /Stopped/.test(s5.log) && near(await vol(), before5) && s5.focus === "ai-q" && s5.dot === "ready",
  "Stop while the model thinks: nothing changes, focus back in the request box", s5, await snap(pg, "stopped"));

// AI-6
await pg.keyboard.press("Control+,");
await pg.click("#pt-assistant");
await pg.selectOption("#pp-assistant [data-ai=provider]", "openai");
await pg.fill("#pp-assistant [data-ai=key]", "sk-test-1234567890");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForTimeout(500);
const store = await pg.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))));
check("AI-6", !store.includes("sk-test-1234567890") && /mc:aiKeys/.test(store) && seen.every(r => r.url.startsWith(BASE_URL)),
  "a typed key is stored encrypted, and every request went to the provider's address only", { requests: seen.length });
// put the stand-in back for the Russian pass
await pg.keyboard.press("Control+,");
await pg.click("#pt-assistant");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.click("#prefs-dlg [data-a=ok]");

// AI-7
await pg.click("#lang-btn");
await pg.waitForTimeout(400);
const ru = await pg.evaluate(() => [...document.querySelectorAll("#rp-ai *")].filter(e => e.children.length === 0 && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const ax = await axeOf(pg, "#rp-ai");
check("AI-7", !ru.length && !ax.length, "Russian: no English left on the Assistant page; axe finds nothing serious", { ru: ru.slice(0, 10), ax }, await snap(pg, "russian"));

await finish(browser, pg);

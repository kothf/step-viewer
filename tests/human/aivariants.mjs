// Options side by side for the Assistant (docs/FRS-ai.md 7.8, AIV4), every step a real click or key.
// The model is a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// AV-1 "give me 3 options": two build with pictures and volumes, the first is on the model, the broken third says why;
// AV-2 digit 2 / ← swap the option on the model, digit 3 says it did not build;
// AV-3 a click picks option 2, Keep = one undo step "AI: …", Undo gives the part back;
// AV-4 axe on the options; Russian: cards and hint translated.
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
await p.build();`;
const { browser, pg } = await open("aivariants");
const seen = []; let replies = [];
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  seen.push({ url: r.url(), body: r.postData() ?? "" });
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }, { id: "stand-think" }] }) });
  const text = replies.shift() ?? "Nothing more.";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});
const vol = () => pg.evaluate(() => window.__sv.model?.last()?.props?.volume ?? 0);
const near = (a, b, t = 0.01) => Math.abs(a - b) < t;
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 }); await idle(pg); };
async function ask(text, reply) {
  replies = [reply];
  await pg.click("#ai-q");
  await pg.keyboard.type(text);
  await pg.keyboard.press("Enter");
  await waitDone();
  await pg.waitForSelector(".ai-review");
  await idle(pg);
}

await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-setup");
await pg.click(".ai-setup [data-ai=settings]");
await pg.waitForSelector("#prefs-dlg[open] #pp-assistant:not([hidden])");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.fill("#pp-assistant [data-ai=reasoning]", "stand-think");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready");
await ask("an L bracket 60 x 40 mm, 4 mm thick, upright 30 mm high, two 5.5 mm holes", "Here is the bracket.\n```js\n" + BRACKET + "\n```");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
const v0 = await vol();

const opt = (h, title) => `Option ${h}: ${title}\n` + "```js\n" + `mc.part.setVar("H", "${h} mm");\nawait mc.part.build();` + "\n```\n";
const THREE = "Three heights.\n" + opt(35, "Lower upright").replace("Option 35", "Option 1") + opt(45, "Taller upright").replace("Option 45", "Option 2")
  + "Option 3: Broken\n```js\nmc.part.nothingHere();\n```\n";
const cards = () => pg.evaluate(() => [...document.querySelectorAll(".ai-variant")].map(b => ({ k: b.dataset.aiOpt, on: b.getAttribute("aria-checked"), off: b.getAttribute("aria-disabled"), pic: !!b.querySelector("img"), text: b.textContent.trim() })));
const waitVol = w => pg.waitForFunction(w => Math.abs((window.__sv.model?.last()?.props?.volume ?? 0) - w) < 0.01, w, { timeout: 60000 }).then(() => true, () => false);

// AV-1: three options, the third broken (its repair is broken too).
replies = [THREE, "```js\nmc.part.nothingHere();\n```"];
await pg.click("#ai-q");
await pg.keyboard.type("give me 3 options for the upright height");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review .ai-variant");
await idle(pg);
const c1 = await cards(), v1 = await vol();
const info = await pg.evaluate(() => document.querySelector("#ai-log")?.textContent ?? "");
check("AV-1", c1.length === 3 && c1[0].on === "true" && c1[0].pic && c1[1].pic && c1[2].off === "true" && /Did not build/.test(c1[2].text) && near(v1, 16849.934) && /Built 2 of 3 options/.test(info),
  "three options: two built with pictures and volumes, the first on the model; the third says why it did not build", { c1, v1, info: info.slice(-300) }, await snap(pg, "options"));

// AV-2: digit 2 shows the second; the arrow goes back to the first; digit 3 toasts.
await pg.focus(".ai-variant[data-ai-opt='0']");
await pg.keyboard.press("2");
const ok2 = await waitVol(19249.934);
const f2 = await pg.evaluate(() => document.activeElement?.dataset.aiOpt);
await pg.keyboard.press("ArrowLeft");
const okL = await waitVol(16849.934);
await pg.keyboard.press("3");
await pg.waitForTimeout(300);
const toast = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | "));
const still = await vol();
check("AV-2", ok2 && f2 === "1" && okL && /Option 3 did not build/.test(toast) && near(still, 16849.934),
  "digit 2 puts option 2 on the model and focuses its card; the left arrow goes back; digit 3 says it did not build and changes nothing", { ok2, f2, okL, toast, still }, await snap(pg, "picked"));

// AV-3: pick option 2 by a click, Keep = one undo step.
await pg.click(".ai-variant[data-ai-opt='1']");
await waitVol(19249.934);
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
const kept = await pg.evaluate(() => ({ v: window.__sv.model.last()?.props?.volume, label: window.__sv.model.store.undoLabel }));
await pg.click("#mc-quick [data-c=undo]");
await idle(pg);
const undone = await vol();
await pg.click("#mc-quick [data-c=redo]");
await idle(pg);
check("AV-3", near(kept.v, 19249.934) && /^AI: /.test(kept.label) && near(undone, v0),
  "Keep keeps option 2 as one undo step; Undo gives the part before the request", { kept, undone, v0 }, await snap(pg, "kept"));

// AV-4: axe on the options; Russian.
replies = ["Two.\n" + opt(35, "A").replace("Option 35", "Option 1") + opt(40, "B").replace("Option 40", "Option 2")];
await pg.click("#ai-q");
await pg.keyboard.type("2 variants");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review .ai-variant");
const axe = await axeOf(pg, "#rp-ai");
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(400);
const ru = await pg.evaluate(() => [document.querySelector(".ai-variants")?.innerText ?? "", document.querySelector(".ai-opthint")?.textContent ?? ""].join(" | "));
check("AV-4", !axe.length && !/[A-Za-z]{4,}/.test(ru.replace(/\b[A-B]\b/g, "")),
  "axe finds nothing serious on the options; the cards and hint are in Russian", { axe, ru }, await snap(pg, "russian"));

await finish(browser, pg);

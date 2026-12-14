// Voice while pointing for the Assistant (docs/FRS-ai.md 7.16, AIV8), every step a real click or key.
// Speech comes from a stand-in recognizer the test drives (window.__speech.say), since a headless browser has no
// microphone; the model is a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// VO-1 Speak turns listening and the Point tool on; "a hole here and here" with two clicks reads "a hole here [#1] and here [#2]";
// VO-2 Send while listening stops it and the request carries the text and both points; the script cuts two holes;
// VO-3 a blocked microphone stops listening and says how to allow it; the words stay;
// VO-4 Esc in the box and typing stop listening; the text stays as it was;
// VO-5 axe on the panel while listening; Russian: the button and the status line in Russian;
// VO-6 with no speech recognition the button is off and says why.
import { open, snap, check, finish, idle, screenOf } from "./lib.mjs";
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
const HOLES = `const p = mc.part;
for (const m of mc.marks()) {
  const k = p.sketch({ face: m.face });
  k.circle(m.at[0], m.at[1], 1.5);
  p.cut(k, { name: "Spoken hole " + m.n });
}
await p.build();`;

const { browser, pg } = await open("aivoice");
await pg.context().addInitScript(() => {
  if (localStorage.getItem("test:nospeech")) return;
  class Rec {
    lang = ""; continuous = false; interimResults = false; onresult = null; onerror = null; onend = null; all = []; on = false;
    start() { window.__speech = this; this.on = true; }
    stop() { this.on = false; this.onend?.(); }
    abort() { this.on = false; }
    say(i, rs) { rs.forEach(([t, f], k) => { this.all[i + k] = { isFinal: f, 0: { transcript: t } }; }); this.onresult?.({ resultIndex: i, results: this.all }); }
    fail(code) { this.on = false; this.onerror?.({ error: code }); this.onend?.(); }
  }
  window.SpeechRecognition = Rec; window.webkitSpeechRecognition = Rec;
});
await pg.reload();
await pg.waitForFunction(() => window.__sv);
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
const ds = () => pg.evaluate(() => window.__sv.aiDraw());
const say = (i, rs) => pg.evaluate(([i, rs]) => window.__speech?.say(i, rs), [i, rs]);
const voice = () => pg.evaluate(() => ({ on: !!window.__speech?.on, pressed: document.querySelector("#rp-ai [data-ai=voice]")?.getAttribute("aria-pressed"), status: document.querySelector("#rp-ai [data-v=aivoice]")?.textContent ?? "", box: document.querySelector("#ai-q")?.value ?? "" }));
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 }); await idle(pg); };
const click = async p => { await pg.mouse.click(p[0], p[1]); await pg.waitForTimeout(150); };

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
replies = ["Here is the bracket.\n```js\n" + BRACKET + "\n```"];
await pg.click("#ai-q");
await pg.keyboard.type("an L bracket 60 x 40 mm, 4 mm thick, upright 30 mm high, two 5.5 mm holes");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
const v0 = await vol();

// VO-1
await pg.click("#rp-ai [data-ai=voice]");
await pg.waitForTimeout(150);
const v1a = await voice(), d1 = await ds();
await say(0, [["a hole here", false]]);
await click(await screenOf(pg, [-5, -12, 4]));
await say(0, [["a hole here and here", false]]);
await click(await screenOf(pg, [5, -12, 4]));
const mid = await voice();
await say(0, [["a hole here and here", true]]);
const v1 = await voice(), d1b = await ds();
check("VO-1", v1a.on && v1a.pressed === "true" && /Listening/.test(v1a.status) && d1.on && d1.tool === "point"
  && /here \[#1\]/.test(mid.box) && v1.box === "a hole here [#1] and here [#2]" && d1b.marks.length === 2 && d1b.marks.every(m => m.kind === "point"),
  "Speak listens with the Point tool on; two clicks while speaking go in as [#1] and [#2] beside their words", { v1a, tool: d1.tool, mid: mid.box, box: v1.box, marks: d1b.marks.length }, await snap(pg, "listening"));

// VO-2
const n2 = seen.length;
replies = ["Two holes.\n```js\n" + HOLES + "\n```"];
await pg.click("#rp-ai [data-ai=send]");
await waitDone();
await pg.waitForSelector(".ai-review");
await idle(pg);
const body2 = seen.slice(n2).map(x => x.body).join("\n"), v2 = await vol(), want = v0 - 2 * Math.PI * 2.25 * 4, after2 = await voice();
check("VO-2", !after2.on && after2.pressed === "false" && body2.includes("a hole here [#1] and here [#2]") && /kind\\*":\\*"point/.test(body2) && near(v2, want, 0.05),
  "Send stops listening; the request carries the text and both points; the script cuts two holes", { v0, v2, want, after2 }, await snap(pg, "sent"));
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
if (await pg.$("#rp-ai [data-ai=unmark]")) await pg.click("#rp-ai [data-ai=unmark]");

// VO-3
await pg.fill("#ai-q", "");
await pg.click("#rp-ai [data-ai=voice]");
await say(0, [["round the corner", false]]);
await pg.evaluate(() => window.__speech.fail("not-allowed"));
await pg.waitForTimeout(150);
const v3 = await voice();
check("VO-3", !v3.on && v3.pressed === "false" && /microphone is blocked/.test(v3.status) && /site settings/.test(v3.status) && v3.box === "round the corner",
  "a blocked microphone stops listening, says how to allow it, and keeps the words", v3, await snap(pg, "blocked"));

// VO-4
await pg.click("#rp-ai [data-ai=voice]");
await say(0, [["and a slot", false]]);
await pg.focus("#ai-q");
await pg.keyboard.press("Escape");
const v4a = await voice();
await pg.click("#rp-ai [data-ai=voice]");
await say(0, [["wider", false]]);
await pg.focus("#ai-q");
await pg.keyboard.press("End");
await pg.keyboard.type("!");
const v4b = await voice();
check("VO-4", !v4a.on && v4a.box === "round the corner and a slot" && !v4b.on && v4b.box === "round the corner and a slot wider!",
  "Esc in the box and typing stop listening; the words heard stay", { v4a, v4b });

// VO-5
await pg.fill("#ai-q", "");
await pg.click("#rp-ai [data-ai=voice]");
const axe = await axeOf(pg, "#rp-ai");
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(400);
const ru = await pg.evaluate(() => [document.querySelector("#rp-ai [data-ai=voice]")?.textContent ?? "", document.querySelector("#rp-ai [data-v=aivoice]")?.textContent ?? ""].join(" | "));
check("VO-5", !axe.length && !/[A-Za-z]{4,}/.test(ru),
  "axe finds nothing serious on the panel while listening; the button and status are in Russian", { axe, ru }, await snap(pg, "russian"));
await pg.click("#rp-ai [data-ai=voice]");
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());

// VO-6
await pg.evaluate(() => localStorage.setItem("test:nospeech", "1"));
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await pg.evaluate(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on [data-ai=voice]");
const v6 = await pg.evaluate(() => { const b = document.querySelector("#rp-ai [data-ai=voice]"); return { dis: b?.getAttribute("aria-disabled"), why: b?.getAttribute("aria-description") ?? "" }; });
await pg.click("#rp-ai [data-ai=voice]", { force: true });
const toast6 = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | "));
await pg.evaluate(() => localStorage.removeItem("test:nospeech"));
check("VO-6", v6.dis === "true" && /Chrome, Edge or Safari/.test(v6.why) && /Chrome, Edge or Safari/.test(toast6),
  "with no speech recognition Speak is off and says which browsers can", { v6, toast6 }, await snap(pg, "nospeech"));

await finish(browser, pg);

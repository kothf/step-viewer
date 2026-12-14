// Handles on the Assistant's result under review (docs/FRS-ai.md 7, AIV1), every step a real drag, click or key.
// The model is a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// AH-1 the bracket under review shows a violet arrow per length variable (W, D, H, T) with a label, and says how to use them;
// AH-2 dragging the H arrow up by 10 mm makes H = 40 (18,049.934 mm³) in the label and the Parameters card, no request sent;
// AH-3 the W label with ↑ gives W = 61 (15,913.934 mm³); Enter opens the Modify box, 50 Enter gives W = 50;
// AH-4 hovering the H row in Parameters lights the H label; Keep leaves one undo step "AI: …" and the handles go;
// AH-5 a fillet radius R: typing 30 in its label's Modify box does not build, so R goes back to 2 and the status says why;
// AH-6 Russian: no English left in the labels' help, axe finds nothing serious on the review.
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
const FILLET = `const p = mc.part;
p.setVar("R", "2 mm");
p.fillet(p.feature("Extrude1").edges("sides"), "R");
await p.build();`;

const { browser, pg } = await open("aihandles");
const seen = []; let replies = [];
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  seen.push(r.url());
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }, { id: "stand-think" }] }) });
  const text = replies.shift() ?? "Nothing more.";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});
const vol = () => pg.evaluate(() => window.__sv.model?.last()?.props?.volume ?? 0);
const near = (a, b) => Math.abs(a - b) < 0.01;
const hs = () => pg.evaluate(() => window.__sv.aiHandles());
const status = () => pg.evaluate(() => document.querySelector("[data-v=aihdl]")?.textContent ?? "");
const handlesReady = () => pg.waitForFunction(() => { const s = window.__sv.aiHandles(); return s && !s.measuring && s.handles.every(h => h.shown); }, null, { timeout: 120000 });
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 }); await idle(pg); };
async function ask(text, reply) {
  replies = [reply];
  await pg.click("#ai-q");
  await pg.keyboard.type(text);
  await pg.keyboard.press("Enter");
  await waitDone();
  await pg.waitForSelector(".ai-review");
  await handlesReady();
  await idle(pg);
}

// Set up the stand-in provider through Settings, as a person would.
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

// AH-1
await ask("an L bracket 60 x 40 mm, 4 mm thick, upright 30 mm high, two 5.5 mm holes", "Here is the bracket.\n```js\n" + BRACKET + "\n```");
const s1 = await hs();
const labels1 = await pg.$$eval(".ai-hdls .ai-hdl", l => l.filter(x => !x.hidden).map(x => ({ t: x.textContent, r: x.getBoundingClientRect().toJSON() })));
const canvas = await pg.evaluate(() => window.__sv.viewer.renderer.domElement.getBoundingClientRect().toJSON());
const inside = labels1.every(l => l.r.left >= canvas.left - 1 && l.r.right <= canvas.right + 1 && l.r.top >= canvas.top - 1 && l.r.bottom <= canvas.bottom + 1);
check("AH-1", s1.handles.map(h => h.name).sort().join() === "D,H,T,W" && labels1.length === 4 && inside && /Drag a violet arrow/.test(await status()),
  "the bracket under review shows an arrow and a label per length variable, inside the view, and says how to use them", { handles: s1.handles.map(h => [h.name, h.kind, +h.rate.toFixed(3), h.label]), inside }, await snap(pg, "handles"));

// AH-2: drag the H arrow up by 10 mm.
const H = s1.handles.find(h => h.name === "H");
const a0 = await screenOf(pg, H.at), a10 = await screenOf(pg, H.at.map((x, i) => x + H.dir[i] * 10));
const ux = a10[0] - a0[0], uy = a10[1] - a0[1], L = Math.hypot(ux, uy);
const p0 = [a0[0] + ux / L * 30, a0[1] + uy / L * 30];
const n2 = seen.length;
await pg.mouse.move(p0[0], p0[1]);
await pg.mouse.down();
for (let k = 1; k <= 10; k++) { await pg.mouse.move(p0[0] + ux * k / 10, p0[1] + uy * k / 10); await pg.waitForTimeout(60); }
const mid = await snap(pg, "dragging");
await pg.mouse.up();
await idle(pg);
await handlesReady();
const s2 = await hs();
const card2 = await pg.inputValue('[data-ai-var="H"]');
const v2 = await vol();
check("AH-2", near(v2, 18049.934) && /40/.test(card2) && s2.handles.find(h => h.name === "H").label === "H 40 mm" && seen.length === n2,
  "dragging the H arrow up by 10 mm gives H = 40 in the label and Parameters, volume 18,049.934, no request", { v2, card2, label: s2.handles.find(h => h.name === "H").label, requests: seen.length - n2 }, mid);

// AH-3: keys on the W label, then the Modify box.
await pg.focus('.ai-hdl[data-hdl="W"]');
await pg.keyboard.press("ArrowUp");
await idle(pg);
const v3 = await vol();
const w3 = await pg.inputValue('[data-ai-var="W"]');
await pg.focus('.ai-hdl[data-hdl="W"]');
await pg.keyboard.press("Enter");
await pg.waitForSelector(".mod-box .mod-in");
await pg.fill(".mod-box .mod-in", "50");
const img3 = await snap(pg, "modify");
await pg.keyboard.press("Enter");
await idle(pg);
const w3b = await pg.inputValue('[data-ai-var="W"]');
const v3b = await vol();
// W = 50 with H = 40: 50·40·4 + 50·4·36 − holes
const V3B = 8000 + 7200 - 2 * Math.PI * 2.75 ** 2 * 4;
check("AH-3", near(v3, 9760 + 61 * 4 * 36 - 2 * Math.PI * 2.75 ** 2 * 4) && /61/.test(w3),
  "↑ on the W label adds 1 mm (W = 61)", { v3, w3 }, img3);
check("AH-3b", near(v3b, V3B) && /50/.test(w3b), "Enter on the label opens the Modify box; 50 Enter gives W = 50", { v3b, w3b });

// AH-4: hover sync, Keep = one undo step, handles gone.
await pg.hover('.ai-param[data-hdlrow="H"]');
await pg.waitForTimeout(150);
const hot = await pg.evaluate(() => [...document.querySelectorAll(".ai-hdl.hot")].map(x => x.dataset.hdl));
const img4 = await snap(pg, "hover");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
const after4 = await pg.evaluate(() => ({ label: window.__sv.model.store.undoLabel, handles: window.__sv.aiHandles(), layers: document.querySelectorAll(".ai-hdls .ai-hdl").length }));
check("AH-4", hot.join() === "H" && /^AI: /.test(after4.label) && !after4.handles && after4.layers === 0,
  "hovering the H row in Parameters lights the H label; Keep leaves one undo step and the handles go", { hot, after4 }, img4);

// AH-5: a fillet whose radius does not build goes back.
await ask("round the four upright edges of the base with a radius R of 2 mm", "```js\n" + FILLET + "\n```");
const s5 = await hs();
const r5 = s5.handles.find(h => h.name === "R");
let back = "", st5 = "";
if (r5) {
  await pg.focus('.ai-hdl[data-hdl="R"]');
  await pg.keyboard.press("Enter");
  await pg.waitForSelector(".mod-box .mod-in");
  await pg.fill(".mod-box .mod-in", "30");
  await pg.keyboard.press("Enter");
  await idle(pg); await pg.waitForTimeout(400); await idle(pg);
  back = await pg.inputValue('[data-ai-var="R"]');
  st5 = await status();
}
check("AH-5", r5 && r5.kind === "radius" && /^2/.test(back) && /does not build/.test(st5),
  "a fillet radius R has a round handle; 30 does not build, so R goes back to 2 and the status says why", { r5: r5 && [r5.kind, r5.rate], back, st5 }, await snap(pg, "failback"));

// AH-6: axe on the review, then Russian.
const axe = [...await axeOf(pg, "#rp-ai"), ...await axeOf(pg, ".ai-hdls")];
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(300);
const ru = await pg.evaluate(() => ({ desc: document.querySelector(".ai-hdl")?.getAttribute("aria-description") ?? "", status: document.querySelector("[data-v=aihdl]")?.textContent ?? "" }));
check("AH-6", !axe.length && !/[A-Za-z]{4,}/.test(ru.desc.replace(/Enter/g, "")) && /[а-я]{4,}/.test(ru.status),
  "axe finds nothing serious on the review; the labels' help and the status are in Russian", { axe, ru }, await snap(pg, "russian"));

await finish(browser, pg);

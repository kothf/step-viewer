// Drawing on the model for the Assistant (docs/FRS-ai.md 7.4, AIV2), every step a real drag, click or key.
// The model is a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// AM-1 Draw on the bracket opens the draw bar with Circle on, a hint, and a crosshair over the view;
// AM-2 a drag on the base's top face from (0, -10, 4) to (6, -10, 4) makes mark 1, a circle of r ≈ 6 at [0, -10], with a label and a "1 mark" chip;
// AM-3 L, a drag along the base makes mark 2, a line; Ctrl+Z removes it; a drag that starts off the part adds no mark;
// AM-4 Esc ends drawing and gives the focus back to Draw; "hole here" sends the mark with the request and the script's mc.marks() cuts the hole;
// AM-5 Discard keeps the mark; Keep after a second answer clears it;
// AM-6 axe finds nothing serious on the draw bar and labels; Russian: the draw bar has no English left.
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
const HOLE = `const m = mc.marks()[0];
const p = mc.part;
const k = p.sketch({ face: m.face });
k.circle(m.at[0], m.at[1], m.r);
p.cut(k, { name: "Marked hole" });
await p.build();`;

const { browser, pg } = await open("aimarks");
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
async function drag(a, b, steps = 8) {
  await pg.mouse.move(a[0], a[1]); await pg.mouse.down();
  for (let k = 1; k <= steps; k++) { await pg.mouse.move(a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps); await pg.waitForTimeout(30); }
  await pg.mouse.up(); await pg.waitForTimeout(150);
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

// AM-1
await pg.click("#rp-ai [data-ai=draw]");
await pg.waitForSelector("#ai-drawbar:not([hidden])");
const s1 = await ds();
const ui1 = await pg.evaluate(() => ({ pressed: document.querySelector("[data-ai=draw]")?.getAttribute("aria-pressed"), circle: document.querySelector("[data-dt=circle]")?.getAttribute("aria-pressed"), cursor: getComputedStyle(window.__sv.viewer.renderer.domElement).cursor, focus: document.activeElement?.dataset?.dt ?? "" }));
check("AM-1", s1?.on && s1.tool === "circle" && /flat face/.test(s1.hint) && ui1.pressed === "true" && ui1.circle === "true" && ui1.cursor === "crosshair" && ui1.focus === "circle",
  "Draw opens the draw bar with Circle on and focused, a hint, and a crosshair over the view", { s1, ui1 }, await snap(pg, "drawbar"));

// AM-2: circle on the base top face.
const c = await screenOf(pg, [0, -10, 4]), rim = await screenOf(pg, [6, -10, 4]);
await drag(c, rim);
const s2 = await ds();
const m1 = s2.marks[0];
const chip = await pg.evaluate(() => document.querySelector(".ai-markchip")?.textContent ?? "");
const lab = await pg.evaluate(() => { const b = document.querySelector('.ai-mark[data-mark="1"]'); return b ? { t: b.textContent, aria: b.getAttribute("aria-label"), r: b.getBoundingClientRect().toJSON() } : null; });
check("AM-2", s2.marks.length === 1 && m1.kind === "circle" && m1.flat && near(m1.at[0], 0, 0.6) && near(m1.at[1], -10, 0.6) && near(m1.r, 6, 0.6) && /1 mark/.test(chip) && lab && /Mark 1: circle/.test(lab.aria),
  "a drag on the base's top face makes mark 1, a circle of r ≈ 6 at [0, -10], with a label and a chip", { m1, chip, lab }, await snap(pg, "circle"));

// AM-3: a line, Ctrl+Z, a press off the part.
await pg.keyboard.press("l");
const la = await screenOf(pg, [-25, 0, 4]), lb = await screenOf(pg, [25, 0, 4]);
await drag(la, lb);
const n3 = (await ds()).marks.length, k3 = (await ds()).marks[1]?.kind;
const img3 = await snap(pg, "line");
await pg.keyboard.press("Control+z");
await pg.waitForTimeout(150);
const n3b = (await ds()).marks.length;
const cam0 = await pg.evaluate(() => window.__sv.viewer.camera.position.toArray());
const cv = await pg.evaluate(() => window.__sv.viewer.renderer.domElement.getBoundingClientRect().toJSON());
await drag([cv.left + 20, cv.top + cv.height - 30], [cv.left + 120, cv.top + cv.height - 60]);
const cam1 = await pg.evaluate(() => window.__sv.viewer.camera.position.toArray());
const n3c = (await ds()).marks.length;
check("AM-3", n3 === 2 && k3 === "line" && n3b === 1 && n3c === 1,
  "L draws mark 2, a line; Ctrl+Z removes it; a drag off the part adds nothing", { n3, k3, n3b, n3c }, img3);

// AM-4: Esc ends drawing; "hole here" sends the mark, the script cuts it.
await pg.keyboard.press("Escape");
await pg.waitForTimeout(150);
const s4 = await ds();
const f4 = await pg.evaluate(() => document.activeElement?.dataset?.ai ?? "");
const r = (await ds())?.marks?.[0]?.r ?? m1.r;
const n4 = seen.length;
await ask("hole here", "A hole where you drew.\n```js\n" + HOLE + "\n```");
const body = seen.slice(n4).map(x => x.body).join("\n");
const v4 = await vol();
const want = v0 - Math.PI * m1.r ** 2 * 4;
check("AM-4", !s4.on && f4 === "draw" && /Marked on the model/.test(body) && /mc\.marks\(\)/.test(body) && near(v4, want, 0.05),
  "Esc ends drawing and focuses Draw; the request carries the mark and the script cuts the hole there", { on: s4.on, f4, v0, v4, want, r }, await snap(pg, "hole"));

// AM-5: Discard keeps the mark; Keep clears it.
await pg.click(".ai-review [data-ai=discard]");
await idle(pg);
const kept = await pg.evaluate(() => ({ chip: !!document.querySelector(".ai-markchip"), labels: document.querySelectorAll(".ai-mark").length }));
await ask("hole here, please", "```js\n" + HOLE + "\n```");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
const gone = await pg.evaluate(() => ({ chip: !!document.querySelector(".ai-markchip"), labels: document.querySelectorAll(".ai-mark:not([hidden])").length, marks: window.__sv.aiDraw()?.marks.length ?? 0 }));
check("AM-5", kept.chip && kept.labels === 1 && !gone.chip && !gone.labels && !gone.marks && near(await vol(), want, 0.05),
  "Discard keeps the mark; Keep after a second answer clears it", { kept, gone });

// AM-6: axe, Russian.
await pg.click("#rp-ai [data-ai=draw]");
await pg.waitForSelector("#ai-drawbar:not([hidden])");
await drag(await screenOf(pg, [-25, -15, 4]), await screenOf(pg, [-21, -15, 4]));
const axe = [...await axeOf(pg, "#ai-drawbar"), ...await axeOf(pg, ".ai-marks"), ...await axeOf(pg, "#rp-ai")];
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(400);
const ru = await pg.evaluate(() => [document.querySelector("#ai-drawbar")?.innerText ?? "", document.querySelector("[data-ai=draw]")?.textContent ?? ""].join(" | "));
check("AM-6", !axe.length && !/[A-Za-z]{4,}/.test(ru.replace(/Ctrl\+Z|Esc/g, "")),
  "axe finds nothing serious on the draw bar, labels and panel; the draw bar is in Russian", { axe, ru }, await snap(pg, "russian"));

await finish(browser, pg);

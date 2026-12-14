// Drawing on the model for the Assistant (docs/FRS-ai.md 7.4, AIV2), every step a real drag, click or key.
// The model is a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// AM-1 Draw on the bracket opens the draw bar with Circle on, a hint, and a crosshair over the view;
// AM-2 a drag on the base's top face from (0, -10, 4) to (6, -10, 4) makes mark 1, a circle of r ≈ 6 at [0, -10], with a label and a "1 mark" chip;
// AM-3 L, a drag along the base makes mark 2, a line; Ctrl+Z removes it; a drag that starts off the part adds no mark;
// AM-4 Esc ends drawing and gives the focus back to Draw; "hole here" sends the mark with the request and the script's mc.marks() cuts the hole;
// AM-5 Discard keeps the mark; Keep after a second answer clears it;
// AM-6 axe finds nothing serious on the draw bar and labels; Russian: the draw bar has no English left.
// AM-7 a click (no drag) at the centre arms the circle: a tip by the pointer says to click the rim, the size follows the pointer, a second click finishes it;
// AM-8 a press off the part starts no selection box and says "Start on the part" by the pointer; the pointer there is "not allowed";
// AM-9 a click then click draws a line and a rectangle the same way; Esc after the first click drops it and keeps drawing on;
// AM-10 a circle on a hole's wall (a curved face) is accepted; marks are drawn 3 px thick; the status bar says what to do while drawing.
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
check("AM-1", s1?.on && s1.tool === "circle" && /click the centre on the part/.test(s1.hint) && ui1.pressed === "true" && ui1.circle === "true" && ui1.cursor === "crosshair" && ui1.focus === "circle",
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

// AM-7: click, then click.
await pg.click("#rp-ai [data-ai=draw]");
await pg.waitForSelector("#ai-drawbar:not([hidden])");
await pg.keyboard.press("c");
const c7 = await screenOf(pg, [10, -12, 4]), r7 = await screenOf(pg, [15, -12, 4]);
await pg.mouse.click(c7[0], c7[1]);
await pg.waitForTimeout(150);
const a7 = await ds();
const img7 = await snap(pg, "armed");
await pg.mouse.move((c7[0] + r7[0]) / 2, (c7[1] + r7[1]) / 2, { steps: 4 });
await pg.mouse.move(r7[0], r7[1], { steps: 4 });
await pg.waitForTimeout(100);
const b7 = await ds();
const tip7 = await pg.evaluate(() => { const e = document.querySelector("[data-v=drawtip]"); return e && !e.hidden ? e.getBoundingClientRect().toJSON() : null; });
await pg.mouse.click(r7[0], r7[1]);
await pg.waitForTimeout(150);
const d7 = await ds(), m7 = d7.marks.at(-1);
check("AM-7", a7.armed && /click the rim/.test(a7.tip) && /click the rim/.test(a7.hint) && b7.armed && /click to finish/.test(b7.tip) && tip7 && Math.hypot(tip7.left - r7[0], tip7.top - r7[1]) < 80 && !d7.armed && d7.marks.length === a7.marks.length + 1 && m7.kind === "circle" && near(m7.r, 5, 0.6) && near(m7.at[0], 10, 0.6),
  "a click arms the circle with a tip by the pointer, the size follows the pointer, a second click finishes it", { a7: { armed: a7.armed, tip: a7.tip, hint: a7.hint }, b7: b7.tip, tip7, m7 }, img7);

// AM-8: a press off the part.
const cv8 = await pg.evaluate(() => window.__sv.viewer.renderer.domElement.getBoundingClientRect().toJSON());
const o8 = [cv8.left + 30, cv8.top + cv8.height - 40];
await pg.mouse.move(o8[0], o8[1], { steps: 3 });
await pg.waitForTimeout(120);
const cur8 = await pg.evaluate(() => getComputedStyle(window.__sv.viewer.renderer.domElement).cursor);
await pg.mouse.down();
await pg.mouse.move(o8[0] + 60, o8[1] - 30, { steps: 5 });
const box8 = await pg.evaluate(() => !!document.querySelector(".mc-selbox, svg.mc-lasso"));
const s8 = await ds();
const img8 = await snap(pg, "offpart");
await pg.mouse.up();
await pg.waitForTimeout(100);
const n8 = (await ds()).marks.length;
check("AM-8", cur8 === "not-allowed" && !box8 && /Start on the part/.test(s8.tip) && n8 === d7.marks.length,
  "off the part the pointer says no; a press there starts no selection box and a tip says to start on the part", { cur8, box8, tip: s8.tip, n8 }, img8);

// AM-9: line and rectangle by two clicks; Esc after the first click.
await pg.keyboard.press("l");
const l9a = await screenOf(pg, [-25, -17, 4]), l9b = await screenOf(pg, [-5, -17, 4]);
await pg.mouse.click(l9a[0], l9a[1]); await pg.waitForTimeout(100);
const h9 = (await ds()).hint;
await pg.mouse.move(l9b[0], l9b[1], { steps: 5 });
await pg.mouse.click(l9b[0], l9b[1]); await pg.waitForTimeout(120);
const ml9 = (await ds()).marks.at(-1);
await pg.keyboard.press("r");
const r9a = await screenOf(pg, [18, -18, 4]), r9b = await screenOf(pg, [26, -13, 4]);
await pg.mouse.click(r9a[0], r9a[1]); await pg.waitForTimeout(100);
await pg.mouse.move(r9b[0], r9b[1], { steps: 5 });
await pg.mouse.click(r9b[0], r9b[1]); await pg.waitForTimeout(120);
const mr9 = (await ds()).marks.at(-1);
const n9 = (await ds()).marks.length;
await pg.mouse.click(r9a[0], r9a[1] ); await pg.waitForTimeout(100);
const arm9 = (await ds()).armed;
await pg.keyboard.press("Escape"); await pg.waitForTimeout(100);
const e9 = await ds();
check("AM-9", /click the end/.test(h9) && ml9.kind === "line" && mr9.kind === "rect" && arm9 && e9.on && !e9.armed && !e9.tip && e9.marks.length === n9,
  "two clicks draw a line and a rectangle; Esc after a first click drops it and drawing stays on", { h9, ml9: ml9.kind, mr9: mr9.kind, arm9, on: e9.on, n: e9.marks.length, n9 }, await snap(pg, "clicks"));

// AM-10: a circle on a curved face, thick marks, the status bar.
await pg.keyboard.press("c");
let wall = null;
for (const [cx, cy, rr] of [[0, -10, m1.r], [15, -5, 2.75]]) {
  for (const a of [90, 60, 120, 30, 150, 0, 180, 270, 240, 300]) {
    const q = [cx + rr * Math.cos(a * Math.PI / 180), cy + rr * Math.sin(a * Math.PI / 180), 2];
    const s = await screenOf(pg, q);
    const before = (await ds()).marks.length;
    await drag(s, [s[0] + 14, s[1]], 4);
    const st = await ds();
    if (st.marks.length > before && st.marks.at(-1).flat === false) { wall = st.marks.at(-1); break; }
    if (st.marks.length > before) { await pg.keyboard.press("Control+z"); await pg.waitForTimeout(80); }
  }
  if (wall) break;
}
const thick = await pg.evaluate(() => { const out = []; window.__sv.viewer.scene.traverse(o => { if (o.isLine2 && o.visible) out.push(o.material.linewidth); }); return out; });
const st10 = await pg.evaluate(() => document.querySelector("#st-hint")?.textContent ?? "");
check("AM-10", wall && wall.kind === "circle" && thick.length >= 4 && thick.every(w => w >= 3) && /Draw on the model/.test(st10) && !/Smart measure/.test(st10),
  "a circle on a hole's wall is accepted; marks are 3 px lines; the status bar says what to do", { wall, thick, st10 }, await snap(pg, "curved"));

// AM-6: axe, Russian.
await drag(await screenOf(pg, [-25, -15, 4]), await screenOf(pg, [-21, -15, 4]));
const axe = [...await axeOf(pg, "#ai-drawbar"), ...await axeOf(pg, ".ai-marks"), ...await axeOf(pg, "#rp-ai")];
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(400);
const ru = await pg.evaluate(() => [document.querySelector("#ai-drawbar")?.innerText ?? "", document.querySelector("[data-ai=draw]")?.textContent ?? ""].join(" | "));
check("AM-6", !axe.length && !/[A-Za-z]{4,}/.test(ru.replace(/Ctrl\+Z|Esc/g, "")),
  "axe finds nothing serious on the draw bar, labels and panel; the draw bar is in Russian", { axe, ru }, await snap(pg, "russian"));

await finish(browser, pg);

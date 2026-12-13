// Point and count for the Assistant (docs/FRS-ai.md 7.6, AIV3), every step a real click, drag or key.
// The model is a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// AP-1 Draw, then P: the Point tool is on with its hint;
// AP-2 three clicks on the base top make points 1, 2, 3 with labels; the chip says "3 points";
// AP-3 a drag places no point and the status says to click without dragging;
// AP-4 "holes here" sends the three points and the script cuts a hole at each; volume 15,649.934 − 3·π·1.5²·4;
// AP-5 axe on the draw bar and labels; Russian: no English left on the draw bar.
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
  p.cut(k, { name: "Point hole " + m.n });
}
await p.build();`;

const { browser, pg } = await open("aipoints");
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

const click = async p => { await pg.mouse.click(p[0], p[1]); await pg.waitForTimeout(150); };

// AP-1
await pg.click("#rp-ai [data-ai=draw]");
await pg.waitForSelector("#ai-drawbar:not([hidden])");
await pg.keyboard.press("p");
const s1 = await ds();
const ui1 = await pg.evaluate(() => ({ point: document.querySelector("[data-dt=point]")?.getAttribute("aria-pressed"), first: document.querySelector("#ai-drawbar [data-dt]")?.dataset.dt }));
check("AP-1", s1?.on && s1.tool === "point" && /Point: click each spot/.test(s1.hint) && ui1.point === "true" && ui1.first === "point",
  "P turns the Point tool on (first on the bar) with its hint", { s1, ui1 }, await snap(pg, "pointtool"));

// AP-2: three points.
const spots = [[-5, -12, 4], [0, -12, 4], [5, -12, 4]];
for (const s of spots) await click(await screenOf(pg, s));
const s2 = await ds();
const chip = await pg.evaluate(() => document.querySelector(".ai-markchip")?.textContent ?? "");
const labs = await pg.evaluate(() => [...document.querySelectorAll(".ai-mark:not([hidden])")].map(b => b.textContent));
const okPts = s2.marks.length === 3 && s2.marks.every((m, i) => m.kind === "point" && m.n === i + 1 && m.flat && near(m.at[0], spots[i][0], 0.6) && near(m.at[1], spots[i][1], 0.6));
check("AP-2", okPts && /3 points/.test(chip) && labs.length === 3 && /Point 3 placed/.test(s2.hint),
  "three clicks make points 1, 2, 3 on the base top with labels; the chip says 3 points", { marks: s2.marks.map(m => ({ n: m.n, kind: m.kind, at: m.at })), chip, labs, hint: s2.hint }, await snap(pg, "points"));

// AP-3: a drag places nothing.
await drag(await screenOf(pg, [-20, 5, 4]), await screenOf(pg, [-10, 5, 4]));
const s3 = await ds();
check("AP-3", s3.marks.length === 3 && /without dragging/.test(s3.hint),
  "a drag in the Point tool places no point and says to click without dragging", { n: s3.marks.length, hint: s3.hint });

// AP-4: holes at the points.
await pg.keyboard.press("Escape");
await pg.waitForTimeout(150);
const n4 = seen.length;
await ask("holes here, here and here", "Three holes.\n```js\n" + HOLES + "\n```");
const body4 = seen.slice(n4).map(x => x.body).join("\n");
const v4 = await vol(), want = v0 - 3 * Math.PI * 2.25 * 4;
check("AP-4", /kind\\*":\\*"point/.test(body4) && near(v4, want, 0.05),
  "the request carries the three points and the script cuts a hole at each", { v0, v4, want }, await snap(pg, "holes"));
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);

// AP-5: axe, Russian.
await pg.click("#rp-ai [data-ai=draw]");
await pg.waitForSelector("#ai-drawbar:not([hidden])");
await pg.keyboard.press("p");
await click(await screenOf(pg, [-20, 5, 4]));
const axe = [...await axeOf(pg, "#ai-drawbar"), ...await axeOf(pg, ".ai-marks"), ...await axeOf(pg, "#rp-ai")];
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(400);
const ru = await pg.evaluate(() => [document.querySelector("#ai-drawbar")?.innerText ?? "", document.querySelector(".ai-markchip")?.textContent ?? "", window.__sv.aiDraw()?.hint ?? ""].join(" | "));
check("AP-5", !axe.length && !/[A-Za-z]{4,}/.test(ru.replace(/Ctrl\+Z|Esc/g, "")),
  "axe finds nothing serious; the draw bar, chip and hint are in Russian", { axe, ru }, await snap(pg, "russian"));

await finish(browser, pg);

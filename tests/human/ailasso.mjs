// Lasso round an area for the Assistant (docs/FRS-ai.md 7.12, AIV6), every step a real click, drag or key.
// The model is a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// LS-1 Draw, then A: a loop round part of the base top and the upright's front makes area 1 on both faces, tinted, labelled;
// LS-2 a dot-sized loop and a loop beside the part make no mark and say why;
// LS-3 "round the edges in this area" sends the region with its faces; the chip says "1 area";
// LS-4 Esc while drawing drops the loop; Undo on the draw bar removes the area;
// LS-5 axe on the draw bar and labels; Russian: no English left on the draw bar and hint.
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
const base = p.extrude(s, { depth: "T", name: "Base" });
const u = p.sketch("XY");
u.rect(0, 18, "W", 4);
p.extrude(u, { depth: "H", name: "Upright" });
await p.build();`;

const { browser, pg } = await open("ailasso");
const seen = []; let replies = [];
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  seen.push({ url: r.url(), body: r.postData() ?? "" });
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }, { id: "stand-think" }] }) });
  const text = replies.shift() ?? "Nothing more.";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});
const ds = () => pg.evaluate(() => window.__sv.aiDraw());
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 }); await idle(pg); };
async function loop(corners, steps = 6, esc = false) {
  const ring = [];
  for (const c of [...corners, corners[0]]) ring.push(c.length === 2 ? c : await screenOf(pg, c));
  await pg.mouse.move(ring[0][0], ring[0][1]); await pg.mouse.down();
  for (let k = 1; k < ring.length; k++) for (let i = 1; i <= steps; i++) { await pg.mouse.move(ring[k - 1][0] + (ring[k][0] - ring[k - 1][0]) * i / steps, ring[k - 1][1] + (ring[k][1] - ring[k - 1][1]) * i / steps); await pg.waitForTimeout(15); }
  if (esc) await pg.keyboard.press("Escape");
  await pg.mouse.up(); await pg.waitForTimeout(250);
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
replies = ["Here is the bracket.\n```js\n" + BRACKET + "\n```"];
await pg.click("#ai-q");
await pg.keyboard.type("an L bracket 60 x 40 mm, 4 mm thick, upright 30 mm high");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);

// LS-1
await pg.click("#rp-ai [data-ai=draw]");
await pg.waitForSelector("#ai-drawbar:not([hidden])");
await pg.keyboard.press("a");
const tool = await ds();
await loop([[-12, 4, 4], [12, 4, 4], [12, 16, 22], [-12, 16, 22]]);
const s1 = await ds();
const m1 = s1.marks[0];
const tint = (await ds()).tinted;
const lab = await pg.evaluate(() => document.querySelector('.ai-mark[data-mark="1"]')?.getAttribute("aria-label") ?? "");
const feats = new Set((m1?.faces ?? []).map(f => f.feature));
check("LS-1", tool.tool === "region" && /Lasso: draw a loop/.test(tool.hint) && m1?.kind === "region" && feats.has("Base") && feats.has("Upright") && /Area 1 marked/.test(s1.hint) && /Base/.test(s1.hint) && /Upright/.test(s1.hint) && tint >= 1 && /Base/.test(lab),
  "A turns the Lasso on; a loop round the base top and the upright front makes area 1 on both, tinted and labelled", { tool: tool.tool, mark: m1 && { faces: m1.faces, box: m1.box }, hint: s1.hint, tint, lab }, await snap(pg, "area"));

// LS-2: slips.
const c = await screenOf(pg, [0, 0, 4]);
await loop([[c[0], c[1]], [c[0] + 6, c[1]], [c[0] + 6, c[1] + 6]].map(p => [p[0], p[1]]), 2);
const s2a = await ds();
const far = await pg.evaluate(() => { const r = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [r.left + 30, r.top + 30]; });
await loop([[far[0], far[1]], [far[0] + 60, far[1]], [far[0] + 60, far[1] + 40], [far[0], far[1] + 40]], 4);
const s2b = await ds();
check("LS-2", s2a.marks.length === 1 && /not a dot or a line/.test(s2a.hint) && s2b.marks.length === 1 && /Nothing of the model inside the loop/.test(s2b.hint),
  "a dot-sized loop and a loop beside the part make no mark and say why", { a: s2a.hint, b: s2b.hint }, await snap(pg, "slips"));

// LS-3: the request carries the region.
await pg.keyboard.press("Escape");
await pg.waitForTimeout(150);
const chip = await pg.evaluate(() => document.querySelector(".ai-markchip")?.textContent ?? "");
const n3 = seen.length;
replies = ["The area takes in [Base] and [Upright]: [#1]."];
await pg.click("#ai-q");
await pg.keyboard.type("what is in this area?");
await pg.keyboard.press("Enter");
await waitDone();
const body3 = seen.slice(n3).map(x => x.body).join("\n");
check("LS-3", /1 area/.test(chip) && /kind\\*":\\*"region/.test(body3) && /share/.test(body3) && /region mark/.test(body3),
  "the chip says 1 area and the request carries the region with its faces and shares", { chip, sent: body3.length }, await snap(pg, "asked"));

// LS-4: Esc while drawing; Undo.
await pg.click("#rp-ai [data-ai=draw]");
await pg.waitForSelector("#ai-drawbar:not([hidden])");
await pg.keyboard.press("a");
const before = (await ds()).marks.length;
await loop([[-25, -15, 4], [-5, -15, 4], [-5, -5, 4], [-25, -5, 4]], 6, true);
const s4a = await ds();
const svgGone = await pg.evaluate(() => !document.querySelector("svg.ai-lasso"));
await loop([[-25, -15, 4], [-5, -15, 4], [-5, -5, 4], [-25, -5, 4]]);
const s4b = await ds();
await pg.click("#ai-drawbar [data-da=undo]");
const s4c = await ds();
check("LS-4", s4a.marks.length === before && svgGone && s4b.marks.length === before + 1 && s4c.marks.length === before,
  "Esc while drawing drops the loop; Undo removes the last area", { before, esc: s4a.marks.length, svgGone, drawn: s4b.marks.length, undone: s4c.marks.length });

// LS-5: axe, Russian.
await loop([[-25, -15, 4], [-5, -15, 4], [-5, -5, 4], [-25, -5, 4]]);
const axe = [...await axeOf(pg, "#ai-drawbar"), ...await axeOf(pg, ".ai-marks"), ...await axeOf(pg, "#rp-ai")];
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(400);
await pg.keyboard.press("a");
const ru = await pg.evaluate(() => [document.querySelector("#ai-drawbar")?.innerText ?? "", document.querySelector(".ai-markchip")?.textContent ?? "", window.__sv.aiDraw()?.hint ?? "", document.querySelector('.ai-mark[data-mark]')?.getAttribute("aria-label") ?? ""].join(" | "));
check("LS-5", !axe.length && !/[A-Za-z]{4,}/.test(ru.replace(/Ctrl\+Z|Esc|Base|Upright/g, "")),
  "axe finds nothing serious; the draw bar, chip, hint and label are in Russian", { axe, ru }, await snap(pg, "russian"));

await finish(browser, pg);

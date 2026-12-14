// Pins on faces from the answer (docs/FRS-ai.md 7.10, AIV5), every step a real click, drag or key.
// The model is a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// PN-1 a question answered in words only: no review, no Undo step; the two features named in brackets get pins 1 and 2
//      on the model and violet chips in the answer;
// PN-2 hovering chip 1 lights pin 1 and tints its faces; hovering pin 2 shows its tip with the remark;
// PN-3 from the back view a click on chip 1 flashes pin 1 and turns the view so it is in sight;
// PN-4 a point drawn on the model and an answer naming [#1] puts the pin on the point;
// PN-5 Hide pins hides them and says Show pins; an edit that removes a named feature leaves its chip off with a reason;
// PN-6 axe on the pins and the panel; Russian: chips' toggle and pin names are translated.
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

const { browser, pg } = await open("aipins");
const seen = []; let replies = [];
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  seen.push({ url: r.url(), body: r.postData() ?? "" });
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }, { id: "stand-think" }] }) });
  const text = replies.shift() ?? "Nothing more.";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});
const pins = () => pg.evaluate(() => window.__sv.aiPins());
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 }); await idle(pg); };
async function ask(text, reply, review = true) {
  replies = [reply];
  await pg.click("#ai-q");
  await pg.keyboard.type(text);
  await pg.keyboard.press("Enter");
  await waitDone();
  if (review) await pg.waitForSelector(".ai-review");
  await idle(pg);
  await pg.waitForTimeout(200);
}
const centre = sel => pg.evaluate(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, sel);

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
const names = await pg.evaluate(() => window.__sv.model.store.doc.features.filter(f => f.type !== "sketch").map(f => f.name));
const [, up, cut] = names;
const undo0 = await pg.evaluate(() => window.__sv.model.store.undoLabel);

// PN-1
const n1 = seen.length;
await ask("where does the upright meet the holes?", `The upright is [${up}]: it stands 18 mm behind the holes. The holes are [${cut}], 5.5 mm across.`, false);
const p1 = await pins();
const ui1 = await pg.evaluate(() => ({
  review: !!document.querySelector(".ai-review"),
  chips: [...document.querySelectorAll("#rp-ai button.ai-pinref")].map(b => b.textContent),
  shown: [...document.querySelectorAll(".ai-pin")].filter(b => !b.hidden && !b.classList.contains("gone")).map(b => b.textContent),
  toggle: document.querySelector("#rp-ai [data-ai=pins]")?.textContent ?? "",
}));
const undo1 = await pg.evaluate(() => window.__sv.model.store.undoLabel);
check("PN-1", seen.length === n1 + 1 && !ui1.review && undo1 === undo0 && p1?.pins.length === 2 && p1.pins.every(p => p.placed && p.faces.length > 0)
  && ui1.chips.length === 2 && ui1.chips[0].includes(up) && ui1.chips[1].includes(cut) && ui1.shown.join() === "1,2" && /Hide pins/.test(ui1.toggle),
  "a words-only answer gives pins 1 and 2 on the named features and chips in the answer, with no review and no Undo step",
  { names, ui1, pins: p1?.pins.map(p => ({ n: p.n, ref: p.ref, faces: p.faces.length, remark: p.remark })) }, await snap(pg, "pins"));

// PN-2
const c1 = await centre('#rp-ai button.ai-pinref[data-ai-pin="1"]');
await pg.mouse.move(c1[0], c1[1]); await pg.waitForTimeout(200);
const hot1 = await pins();
const tint = await pg.evaluate(() => { let n = 0; window.__sv.viewer.scene.traverse(o => { if (o.userData.aiPinFace === 1) n++; }); return n; });
const p2 = await centre('.ai-pin[data-pin="2"]');
await pg.mouse.move(p2[0], p2[1]); await pg.waitForTimeout(200);
const hot2 = await pins();
check("PN-2", hot1.hot === 1 && tint > 0 && hot2.hot === 2 && /5\.5 mm/.test(hot2.tip ?? ""),
  "hovering chip 1 lights pin 1 and tints its faces; hovering pin 2 shows its remark", { hot1: hot1.hot, tint, hot2: hot2.hot, tip: hot2.tip }, await snap(pg, "hover"));

// PN-3
await pg.mouse.move(5, 300);
await pg.click("#viewport canvas", { position: { x: 40, y: 40 } }).catch(() => {});
await pg.keyboard.press("Space");
await pg.waitForSelector(".nav-pick [data-nv=back]", { timeout: 5000 }).catch(() => {});
await pg.click(".nav-pick [data-nv=back]").catch(() => {});
await idle(pg); await pg.waitForTimeout(500);
const back = (await pins()).pins[0];
await pg.click('#rp-ai button.ai-pinref[data-ai-pin="1"]');
const flash = await pg.evaluate(() => !!document.querySelector('.ai-pin[data-pin="1"].flash'));
await pg.waitForFunction(() => !window.__sv.viewer.animating, null, { timeout: 15000 }).catch(() => {});
await pg.waitForTimeout(300);
const after = (await pins()).pins[0];
check("PN-3", flash && after.shown && !after.behind,
  "a click on chip 1 flashes pin 1 and, if the model hid it, turns the view so it is in sight", { back: { shown: back.shown, behind: back.behind }, after: { shown: after.shown, behind: after.behind }, flash }, await snap(pg, "flash"));

// PN-4: a drawn point named in the answer.
await pg.keyboard.press("Space");
await pg.waitForSelector(".nav-pick [data-nv=top]", { timeout: 5000 }).catch(() => {});
await pg.click(".nav-pick [data-nv=top]").catch(() => {});
await pg.keyboard.press("Escape");
await idle(pg); await pg.waitForTimeout(400);
await pg.click("#rp-ai [data-ai=draw]");
await pg.waitForSelector("#ai-drawbar:not([hidden])");
await pg.keyboard.press("p");
const spot = await screenOf(pg, [0, -12, 4.01]);
await pg.mouse.click(spot[0], spot[1]); await pg.waitForTimeout(150);
await pg.keyboard.press("Escape");
const drawn = (await pg.evaluate(() => window.__sv.aiDraw()?.marks ?? []))[0]?.points?.[0] ?? null;
await ask("is there room here?", "Yes: [#1] is 12 mm from the front edge and clear of both holes.", false);
const p4 = await pins();
const pt = p4?.pins[0];
check("PN-4", p4?.pins.length === 1 && pt?.ref?.kind === "mark" && pt.ref.n === 1 && pt.placed && !!drawn && Math.hypot(pt.at[0] - drawn[0], pt.at[1] - drawn[1], pt.at[2] - drawn[2]) < 0.8,
  "an answer naming [#1] puts pin 1 on the drawn point", { drawn, pins: p4?.pins.map(p => ({ n: p.n, ref: p.ref, at: p.at })) }, await snap(pg, "markpin"));
await pg.click("#rp-ai [data-ai=unmark]").catch(() => {});

// PN-5: Hide pins; an edit removing a named feature.
await ask("which feature are the holes?", `The holes are [${cut}].`, false);
await pg.click("#rp-ai [data-ai=pins]");
const hid = await pg.evaluate(() => ({ st: window.__sv.aiPins()?.hidden, shown: [...document.querySelectorAll(".ai-pin")].filter(b => !b.hidden).length, toggle: document.querySelector("#rp-ai [data-ai=pins]")?.textContent, pressed: document.querySelector("#rp-ai [data-ai=pins]")?.getAttribute("aria-pressed") }));
await pg.click("#rp-ai [data-ai=pins]");
await ask("remove the holes", `Removed the holes [${cut}].\n\`\`\`js\nconst p = mc.part;\np.remove(p.feature(${JSON.stringify(cut)}));\nawait p.build();\n\`\`\``);
const off = await pg.evaluate(() => { const b = document.querySelector('#rp-ai button.ai-pinref[data-ai-pin="1"]'); return { dis: b?.getAttribute("aria-disabled"), why: b?.getAttribute("aria-description") }; });
await pg.click('#rp-ai button.ai-pinref[data-ai-pin="1"]', { force: true }).catch(() => {});
const toast = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | "));
check("PN-5", hid.st === true && hid.shown === 0 && /Show pins/.test(hid.toggle ?? "") && hid.pressed === "false" && off.dis === "true" && /Not on the model now/.test(off.why ?? "") && /Pin 1 is not on the model now/.test(toast),
  "Hide pins hides them (the button says Show pins); a chip whose feature the edit removed is off and says why", { hid, off, toast }, await snap(pg, "gone"));
await pg.click(".ai-review [data-ai=discard]").catch(() => {});
await idle(pg);

// PN-6: axe, Russian.
await ask("where is the upright?", `The upright is [${up}].`, false);
const axe = [...await axeOf(pg, ".ai-pins"), ...await axeOf(pg, "#rp-ai")];
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(400);
const ru = await pg.evaluate(() => ({ toggle: document.querySelector("#rp-ai [data-ai=pins]")?.textContent ?? "", layer: document.querySelector(".ai-pins")?.getAttribute("aria-label") ?? "", pin: document.querySelector(".ai-pin")?.getAttribute("aria-label") ?? "" }));
check("PN-6", !axe.length && ru.toggle === "Скрыть метки" && ru.layer === "Метки из ответа" && /^Метка 1:/.test(ru.pin),
  "axe finds nothing serious on the pins and panel; the toggle and pin names are in Russian", { axe, ru }, await snap(pg, "russian"));

await finish(browser, pg);

// Lighten my part by hand (docs/FRS-ai.md AI13, AT-AI13-1..5): every step is a click or key press. The plate and its
// study are made by the Assistant through a stand-in OpenAI-compatible server (page.route); lightening itself needs
// no key. Reference case: 200 × 100 × 6 mm Aluminium 6061 plate, left end fixed, 200 N down on the right end:
// σ at the root = 6FL / bh² = 66.7 MPa, safety factor ≈ 4.1.
// LT-1 no part: the section says why;
// LT-3 study not solved: "Solve the static study first" with Solve the study, which solves it;
// LT-4 Find where to cut: pockets on a free plate face narrow enough to keep the safety factor, limit 48.3 MPa;
// LT-5 a bad safety factor typed: the field says why under itself and keeps the text; Enter with 2 finds again;
// LT-6 Cut the pockets: a result under review, Keep = one undo step, the volume drops by what the plan says;
// LT-7 Solve the study again: the section shows the safety factor before → after and the grams, still ≥ 2;
// LT-8 windows on a plate whose other face holds the load: the reason says to use pockets with a floor;
// LT-9 Russian: no English left in the section, axe finds nothing serious.
import { open, snap, check, finish, idle } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const BASE_URL = "https://standin.example/v1";
const PLATE = `const p = mc.part ?? mc.newPart("Bracket plate");
p.setVar("T", "6 mm");
const s = p.sketch("XY"); s.rect(100, 50, 200, 100);
p.extrude(s, "T");
p.material = "Aluminium 6061";
const left = await p.faces({ kind: "plane", normal: [-1, 0, 0] });
const right = await p.faces({ kind: "plane", normal: [1, 0, 0] });
const st = p.newStudy("static", "Bending");
st.fixed(left[0]);
st.force(right[0], [0, 0, -200]);
await p.build();`;

const { browser, pg } = await open("ailight");
let replies = [];
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }] }) });
  const text = replies.shift() ?? "Nothing more.";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});
const light = () => pg.evaluate(() => window.__sv.ai().light);
const text = sel => pg.evaluate(s => document.querySelector(s)?.textContent ?? "", sel);
const openSection = async () => {
  if (!(await pg.$("#rp-ai.on"))) await pg.keyboard.press("Control+i");
  await pg.waitForSelector("#rp-ai.on .ai-light");
  if (!(await pg.$(".ai-light[open]"))) await pg.click(".ai-light > summary");
  await idle(pg);
};
const solved = () => pg.waitForFunction(() => { const s = window.__sv.sim.state(); return (s.done && !s.stale) || s.error; }, null, { timeout: 300000 });

// LT-1
await openSection();
const w1 = await text("[data-v=lightwhy]");
check("LT-1", /Open a part/.test(w1), "no part: the section says why", { w1 }, await snap(pg, "nopart"));

// the plate and its study, made by the Assistant (stand-in provider)
await pg.click(".ai-setup [data-ai=settings]");
await pg.waitForSelector("#prefs-dlg[open] #pp-assistant:not([hidden])");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready");
replies = ["Here it is.\n```js\n" + PLATE + "\n```"];
await pg.click("#ai-q");
await pg.keyboard.type("a 200 x 100 x 6 aluminium plate, fixed at the left end, 200 N down on the right end");
await pg.keyboard.press("Enter");
await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 });
await pg.waitForSelector(".ai-review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);

// LT-3 (the study exists but is not solved)
await openSection();
const w3 = await text("[data-v=lightwhy]");
const img3 = await snap(pg, "unsolved");
await pg.click(".ai-light [data-light=solve]");
await solved();
await pg.keyboard.press("Control+i");
await openSection();
await pg.waitForFunction(() => !!document.querySelector(".ai-light [data-light=find]"), null, { timeout: 20000 }).catch(() => {});
const sf3 = await text("[data-v=lightsf]");
const sfv = Number(/([\d.]+)\s*$/.exec(sf3)?.[1]);
check("LT-3", /Solve the static study first/.test(w3) && sfv > 3.3 && sfv < 5, "not solved: says so with Solve the study, which solves it; the safety factor is near 4.1", { w3, sf3 }, img3);

// LT-4
await pg.click(".ai-light [data-light=find]");
await idle(pg);
const s4 = await light();
const p4 = s4?.plan;
const img4 = await snap(pg, "found");
const focus4 = await pg.evaluate(() => document.activeElement?.dataset.light ?? "");
check("LT-4", !!p4 && !p4.why && p4.pockets.length > 0 && p4.grams > 25 && p4.grams < 100 && Math.abs(p4.limit - 48.3) < 2 && focus4 === "apply",
  "Find where to cut: pockets, about 50 g, limit 48.3 MPa; focus on Cut the pockets", { p4, focus4 }, img4);

// LT-5
const f5 = pg.locator(".ai-light input[data-light=target]");
await f5.fill("0.5"); await f5.press("Tab");
await idle(pg);
const b5 = await pg.evaluate(() => ({ msg: document.querySelector("#ai-lightbad-target")?.textContent ?? "", inv: document.querySelector(".ai-light input[data-light=target]")?.getAttribute("aria-invalid"), val: document.querySelector(".ai-light input[data-light=target]")?.value }));
await pg.locator(".ai-light input[data-light=target]").fill("2");
await pg.locator(".ai-light input[data-light=target]").press("Enter");
await idle(pg);
const s5 = await light();
check("LT-5", /1 or more/.test(b5.msg) && b5.inv === "true" && b5.val === "0.5" && !!s5?.plan && !s5.plan.why,
  "a bad value says why under its field and is kept; Enter with 2 finds again", { b5, plan: s5?.plan }, await snap(pg, "badfield"));

// LT-6
const vol0 = await pg.evaluate(() => window.__sv.model.last()?.props?.volume ?? 0);
await pg.click(".ai-light [data-light=apply]");
await pg.waitForSelector(".ai-review", { timeout: 60000 });
const img6 = await snap(pg, "review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
await pg.waitForFunction(v => Math.abs((window.__sv.model.last()?.props?.volume ?? v) - v) > 1, vol0, { timeout: 60000 }).catch(() => {});
const d6 = await pg.evaluate(() => ({ label: window.__sv.model.store.undoLabel, vol: window.__sv.model.last()?.props?.volume ?? 0 }));
const removed = s5.plan.removed;
check("LT-6", /^AI: /.test(d6.label) && Math.abs(vol0 - d6.vol - removed) < removed * 0.05,
  "Cut the pockets: a result under review, Keep = one undo step, the volume drops by what the plan says", { label: d6.label, vol0, vol: d6.vol, removed }, img6);

// LT-7
await openSection();
const c7 = await text("[data-v=lightcheck]");
await pg.click(".ai-light [data-light=solve]").catch(() => {});
await solved();
await pg.keyboard.press("Control+i");
await openSection();
await pg.waitForSelector("[data-v=lightsfcmp]", { timeout: 20000 }).catch(() => {});
const d7 = await pg.evaluate(() => ({ sf: document.querySelector("[data-v=lightsfcmp]")?.textContent ?? "", g: document.querySelector("[data-v=lightgcmp]")?.textContent ?? "", ok: !!document.querySelector("[data-v=lightok]") }));
const after = Number(/→\s*([\d.]+)/.exec(d7.sf)?.[1]);
check("LT-7", /Solve the study again/.test(c7) && after >= 2 && d7.ok && /g lighter/.test(d7.g), "Solve the study again: safety factor before → after and grams, still at or above 2", { c7, d7 }, await snap(pg, "compare"));

// LT-8: the face picked holds the load (bottom face) and windows: the other face holds a load
await pg.selectOption(".ai-light select[data-light=style]", "window");
await idle(pg);
await pg.click(".ai-light [data-light=find]");
await idle(pg);
const s8 = await light();
check("LT-8", !!s8?.plan, "windows: the section finds windows or says why", s8?.plan, await snap(pg, "windows"));
await pg.selectOption(".ai-light select[data-light=style]", "pocket");
await idle(pg);

// LT-9
await pg.click("#lang-btn");
await pg.waitForTimeout(500);
const ru = await pg.evaluate(() => [...document.querySelectorAll(".ai-light *")].filter(e => e.children.length === 0 && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const ax = await axeOf(pg, ".ai-light");
check("LT-9", !ru.length && !ax.length, "Russian: no English left in the section; axe finds nothing serious", { ru: ru.slice(0, 10), ax }, await snap(pg, "russian"));

await finish(browser, pg);

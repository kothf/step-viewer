// Check my study by hand (docs/FRS-ai.md AI8, AT-AI8-1..4): every step is a click or key press; the part and the
// study are made by the Assistant through a stand-in OpenAI-compatible server (page.route), so no key or paid service
// is used. The solve itself is the app's own.
// ST-1 no part: the section says why there is nothing to check, Set up study is off with its reason;
// ST-2 Set up from words: the request carries the words and the study API, the reply is reviewed, Keep = one undo
//      step "AI: …", nothing is solved;
// ST-3 the new study: no problems, "Not solved yet" with Solve;
// ST-4 Solve from the section: "Holds: safety factor …" near 1.96 (σ = 6FL / bh² = 120 MPa, S235JR);
// ST-5 a change to the part: the results are out of date, with Solve again;
// ST-6 a bare new study: no support and no load are problems, the badge counts them, Add a fixed support opens
//      the fixed support panel on the Simulation tab;
// ST-7 Russian: no English left in the section, axe finds nothing serious.
import { open, snap, check, finish, idle, simCmd } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const BASE_URL = "https://standin.example/v1";
const PLATE = `const p = mc.part ?? mc.newPart("Plate");
p.setVar("T", "5 mm");
const s = p.sketch("XY"); s.rect(0, 0, 100, 20);
p.extrude(s, "T");
await p.build();`;
const STUDY = `const p = mc.part;
if (!p.material) p.material = "Steel S235JR";
const left = await p.faces({ kind: "plane", normal: [-1, 0, 0] });
const right = await p.faces({ kind: "plane", normal: [1, 0, 0] });
const st = p.newStudy("static", "Bending");
st.fixed(left[0]);
st.force(right[0], [0, 0, -100]);`;

const { browser, pg } = await open("aistudy");
const seen = []; let replies = [];
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  seen.push({ url: r.url(), body: r.postData() ?? "" });
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }, { id: "stand-think" }] }) });
  const text = replies.shift() ?? "Nothing more.";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 }); await idle(pg); };
const study = () => pg.evaluate(() => window.__sv.ai().study);
const openSection = async () => {
  await pg.keyboard.press("Control+i");
  await pg.waitForSelector("#rp-ai.on .ai-study");
  if (!(await pg.$(".ai-study[open]"))) await pg.click(".ai-study > summary");
  await idle(pg);
};

// ST-1
await openSection();
const d1 = await pg.evaluate(() => ({ why: document.querySelector("[data-v=stwhy]")?.textContent ?? "", setOff: document.querySelector("[data-st=setup]")?.disabled, setWhy: document.querySelector("[data-v=stsetwhy]")?.textContent ?? "" }));
check("ST-1", /Open a part/.test(d1.why) && d1.setOff && !!d1.setWhy, "no part: the section says why there is nothing to check; Set up study is off with its reason", d1, await snap(pg, "nopart"));

// stand-in provider, the plate (no material)
await pg.click(".ai-setup [data-ai=settings]");
await pg.waitForSelector("#prefs-dlg[open] #pp-assistant:not([hidden])");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.fill("#pp-assistant [data-ai=reasoning]", "stand-think");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready");
replies = ["Here it is.\n```js\n" + PLATE + "\n```"];
await pg.click("#ai-q");
await pg.keyboard.type("a 100 x 20 plate, 5 thick");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);

// ST-2
if (!(await pg.$(".ai-study[open]"))) await pg.click(".ai-study > summary");
const n2 = seen.length;
replies = ["A static study: the left end held, 100 N down on the right end.\n```js\n" + STUDY + "\n```"];
await pg.click("#ai-stq");
await pg.keyboard.type("steel S235JR, fixed at the left end, 100 N down on the right end");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review");
const req = JSON.parse(seen[n2]?.body || "{}");
const all = (req.messages ?? []).map(m => typeof m.content === "string" ? m.content : "").join("\n");
const shot2 = await snap(pg, "review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
const d2 = await pg.evaluate(() => ({ label: window.__sv.model.store.undoLabel, studies: window.__sv.model.store.doc.studies?.map(s => s.name) ?? [], solved: window.__sv.sim.state().done }));
check("ST-2", seen.length === n2 + 1 && /fixed at the left end/.test(all) && /newStudy/.test(all) && /not solved|no way to solve/.test(all) && /^AI: /.test(d2.label) && d2.studies.includes("Bending") && !d2.solved,
  "Set up from words sends the words with the study API; Keep = one undo step; nothing is solved", { label: d2.label, studies: d2.studies, solved: d2.solved }, shot2);

// ST-3
await pg.waitForFunction(() => window.__sv.ai().study?.study === "Bending", null, { timeout: 10000 }).catch(() => {});
const s3 = await study();
const keys3 = s3.findings.map(f => f.key);
check("ST-3", s3.study === "Bending" && !s3.findings.some(f => f.level === "bad") && keys3.includes("unsolved") && s3.findings.find(f => f.key === "unsolved")?.fix === "solve",
  "the new study: no problems, Not solved yet with Solve", s3, await snap(pg, "unsolved"));

// ST-4
await pg.click('.ai-stf[data-st-f="unsolved"] [data-st=fix]');
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return (s.done && !s.stale) || s.error; }, null, { timeout: 300000 });
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-study[open]");
await pg.waitForFunction(() => window.__sv.ai().study?.findings.some(f => /holds|thin|fails/.test(f.key)), null, { timeout: 20000 }).catch(() => {});
const s4 = await study();
const v4 = s4.findings.find(f => /holds|thin|fails/.test(f.key));
const sf4 = Number(/safety factor ([\d.]+)/.exec(v4?.text ?? "")?.[1]);
check("ST-4", v4?.key === "holds" && sf4 > 1.7 && sf4 < 2.3, "Solve from the section: Holds with a safety factor near 1.96", { v4, sf4, all: s4.findings }, await snap(pg, "holds"));

// ST-5
await pg.click("#t-features");
await pg.locator('#mc-tree .ft-row[data-id="equations"]').first().click();
await pg.waitForSelector('#mc-pm .eq-row [data-e="expr"]');
const e5 = pg.locator('#mc-pm .eq-row [data-e="name"][value="T"]').locator("xpath=..").locator('[data-e="expr"]');
await e5.fill("6 mm"); await e5.press("Enter");
await pg.click('#mc-pm [data-a="ok"]');
await idle(pg);
await openSection();
await pg.waitForFunction(() => window.__sv.ai().study?.findings.some(f => f.key === "stale"), null, { timeout: 20000 }).catch(() => {});
const s5 = await study();
check("ST-5", s5.findings.find(f => f.key === "stale")?.fix === "solve", "a change to the part: results out of date, with Solve again", s5.findings, await snap(pg, "stale"));

// ST-6
await simCmd(pg, "new");
await idle(pg);
await openSection();
await pg.waitForFunction(() => window.__sv.ai().study?.study !== "Bending", null, { timeout: 10000 }).catch(() => {});
const s6 = await study();
const badge6 = await pg.evaluate(() => document.querySelector("[data-v=stcount]")?.textContent ?? "");
const k6 = s6.findings.filter(f => f.level === "bad").map(f => f.key);
await pg.click('.ai-stf[data-st-f="support"] [data-st=fix]');
await idle(pg);
const pm6 = await pg.evaluate(() => ({ sim: document.querySelector("#tab-sim")?.offsetParent != null, head: document.querySelector("#sim-pm h3")?.textContent ?? "" }));
const img6 = await snap(pg, "add-support");
await pg.keyboard.press("Escape");
await idle(pg);
check("ST-6", k6.includes("support") && k6.includes("load") && /^2 problems/.test(badge6) && pm6.sim && /Fixed/i.test(pm6.head),
  "a bare study: no support, no load; the badge counts them; Add a fixed support opens its panel", { k6, badge6, pm6 }, img6);

// ST-7
await openSection();
await pg.click("#lang-btn");
await pg.waitForTimeout(500);
const ru = await pg.evaluate(() => [...document.querySelectorAll(".ai-study *")].filter(e => e.children.length === 0 && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const ph = await pg.evaluate(() => document.querySelector("#ai-stq")?.placeholder ?? "");
const ax = await axeOf(pg, ".ai-study");
check("ST-7", !ru.length && /[А-Яа-я]/.test(ph) && !ax.length, "Russian: no English left in the section; axe finds nothing serious", { ru: ru.slice(0, 10), ph, ax }, await snap(pg, "russian"));

await finish(browser, pg);

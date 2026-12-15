// The Assistant with a real model (docs/ai-tests.md part B): OpenRouter, DeepSeek V4.1 Flash 1214, set up through
// Settings ▸ Assistant as a person does. Needs OPENROUTER_API_KEY in the environment; the key is typed into the Key
// field and never written to the report, a screenshot or a file. Requests leave the browser through page.route and
// are sent on by Node's fetch (headless Chromium here has no route to the internet), byte for byte.
// RM-0 set-up; RM-1..3 bracket from words, Parameters, Keep/Undo; RM-4..6 plates and cylinders (English, Russian);
// RM-7 round a picked edge; RM-8 a hole in a picked face; RM-9 two options; RM-10 a question answered in words;
// RM-11 a hole where a circle is drawn; RM-12 holes at three points; RM-13 an impossible fillet; RM-14 explain in
// words; RM-19 Stop. ONLY = comma-separated ids to run (RM-0 always runs). MODEL overrides the model id.
import { open, snap, check, finish, idle, screenOf, makeBlock, clickAt } from "./lib.mjs";

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.log("OPENROUTER_API_KEY is not set: nothing to run"); process.exit(2); }
const MODEL = process.env.MODEL || "deepseek/deepseek-v4.1-flash-1214";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const want = id => !ONLY.length || ONLY.includes(id);
const hide = s => String(s).split(KEY).join("<key>");

const { browser, pg } = await open("aireal");
const calls = [];
await pg.route("https://openrouter.ai/**", async route => {
  const r = route.request(), t0 = Date.now();
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  const headers = { ...r.headers() };
  for (const h of ["host", "origin", "referer", "content-length", "accept-encoding"]) delete headers[h];
  const rec = { url: r.url(), size: (r.postData() ?? "").length, body: r.postData() ?? "" };
  try {
    const res = await fetch(r.url(), { method: r.method(), headers, body: r.method() === "GET" ? undefined : r.postDataBuffer() });
    const body = Buffer.from(await res.arrayBuffer());
    rec.status = res.status; rec.ms = Date.now() - t0; rec.reply = body.toString("utf8");
    calls.push(rec);
    return route.fulfill({ status: res.status, headers: { ...cors, "content-type": res.headers.get("content-type") ?? "application/json" }, body }).catch(() => {});
  } catch (e) {
    rec.status = 0; rec.ms = Date.now() - t0; rec.reply = String(e); calls.push(rec);
    return route.abort().catch(() => {});
  }
});

const vol = () => pg.evaluate(() => window.__sv.model?.last()?.props?.volume ?? 0);
const near = (a, b, rel = 5e-4) => Math.abs(a - b) <= rel * Math.abs(b) + 1e-6;
const busy = () => pg.evaluate(() => !!document.querySelector("#rp-ai [data-ai=stop]"));
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 300000 }); await idle(pg); };
const lastLog = () => pg.evaluate(() => [...document.querySelectorAll("#rp-ai .ai-log > *")].slice(-3).map(e => e.innerText.trim()).join(" | ").slice(-900));
const state = () => pg.evaluate(() => ({
  review: !!document.querySelector(".ai-review"), options: document.querySelectorAll(".ai-variant[data-ai-opt]").length,
  params: [...document.querySelectorAll("[data-ai-var]")].map(i => `${i.dataset.aiVar}=${i.value}`),
  steps: window.__sv.model?.store?.history?.length ?? null,
}));
/** Types a request into the box and waits for the answer; returns what the panel shows. */
async function ask(text, opts = {}) {
  const n = calls.length, t0 = Date.now();
  await pg.click("#ai-q");
  await pg.fill("#ai-q", "");
  await pg.keyboard.type(text);
  await pg.keyboard.press("Enter");
  if (opts.stopAfter) { await pg.waitForTimeout(opts.stopAfter); const t1 = Date.now(); await pg.click("#rp-ai [data-ai=stop]"); await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 5000 }).catch(() => {}); return { stopMs: Date.now() - t1 }; }
  await waitDone();
  const mine = calls.slice(n);
  return { s: Math.round((Date.now() - t0) / 100) / 10, requests: mine.length, statuses: mine.map(c => c.status), ...(await state()), log: hide(await lastLog()) };
}
const keep = async () => { if (await pg.$(".ai-review [data-ai=keep]")) { await pg.click(".ai-review [data-ai=keep]"); await idle(pg); } };
const discard = async () => { if (await pg.$(".ai-review [data-ai=discard]")) { await pg.click(".ai-review [data-ai=discard]"); await idle(pg); } };
const BR = 15649.934;
// "30 mm high" reads two ways: the whole bracket 30 high (upright 26 above the base) or the upright itself 30.
const BR2 = 16609.934;
const bracket = v => near(v, BR) || near(v, BR2);

// RM-0 set-up through Settings ▸ Assistant
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-setup");
await pg.click(".ai-setup [data-ai=settings]");
await pg.waitForSelector("#prefs-dlg[open] #pp-assistant:not([hidden])");
await pg.selectOption("#pp-assistant [data-ai=provider]", "openrouter");
await pg.click("#pp-assistant [data-ai=key]");
await pg.keyboard.type(KEY, { delay: 2 });
await pg.click("#pp-assistant [data-ai=test]");
await pg.waitForFunction(() => /model|error|fail|could|refus/i.test(document.querySelector("[data-v=aitest]")?.textContent ?? ""), null, { timeout: 60000 }).catch(() => {});
const test0 = await pg.evaluate(() => ({ text: document.querySelector("[data-v=aitest]")?.textContent ?? "", list: [...document.querySelectorAll("#ai-models option")].map(o => o.value) }));
await pg.fill("#pp-assistant [data-ai=fast]", MODEL);
await pg.fill("#pp-assistant [data-ai=reasoning]", MODEL);
const img0 = await snap(pg, "settings");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready", null, { timeout: 10000 }).catch(() => {});
const ready0 = await pg.getAttribute("#ai-btn", "data-state");
const plain0 = await pg.evaluate(k => Object.keys(localStorage).some(n => (localStorage.getItem(n) ?? "").includes(k)), KEY);
check("RM-0", test0.list.includes(MODEL) && ready0 === "ready" && !plain0, "OpenRouter set up by hand: Test connection lists the DeepSeek model, the dot is ready, no plain key stored",
  { test: hide(test0.text).slice(0, 200), models: test0.list.length, hasModel: test0.list.includes(MODEL), ready0, plain0 }, img0);

// RM-1..3 bracket
let v2k = 0;
if (want("RM-1")) {
  const a1 = await ask("L bracket: base 60 × 40 × 4 mm, an upright 60 wide and 4 thick standing on the back edge, 30 mm high, two Ø5.5 through holes in the base");
  const v1 = await vol();
  const code1 = await pg.evaluate(() => document.querySelector("#ai-code")?.value ?? "");
  console.log("RM-1 script:\n" + code1);
  check("RM-1", a1.review && bracket(v1), "bracket from words: review shown, volume 15,649.934 or 16,609.934 (upright 30 on the base)", { ...a1, v1 }, await snap(pg, "bracket"));
  // RM-2 height in the Parameters card
  const hv = await pg.evaluate(() => [...document.querySelectorAll("[data-ai-var]")].find(i => /^(h|height|upright.?h(eight)?|uh)$/i.test(i.dataset.aiVar) && /30/.test(i.value))?.dataset.aiVar ?? "");
  if (hv) {
    const n = calls.length;
    const f = await pg.$(`[data-ai-var="${hv}"]`);
    await f.click({ clickCount: 3 }); await pg.keyboard.type("40 mm"); await pg.keyboard.press("Enter");
    await idle(pg); await pg.waitForTimeout(800); await idle(pg);
    const v2 = await vol(); v2k = v2;
    check("RM-2", near(v2, v1 + 2400) && calls.length === n, "Parameters: height 30 → 40 adds 2,400 with no request", { hv, v2, sent: calls.length - n }, await snap(pg, "height40"));
  } else check("RM-2", false, "the model named no height variable of 30 in the Parameters card", { params: a1.params });
  await keep();
  const lab = await pg.evaluate(() => window.__sv.model?.store?.history?.(1)?.undo?.[0] ?? null);
  check("RM-3", /^AI: /.test(lab ?? "") && near(await vol(), v2k), "Keep leaves the part as one undo step named AI: …", { lab });
}

for (const [id, text, v, label] of [
  ["RM-4", "/new Plate 100 × 60 × 10 mm with four Ø8 through holes, 10 mm in from each corner", 57989.38, "plate R1 from words"],
  ["RM-5", "/new Make a cylinder 40 mm in diameter and 25 mm high", 31415.93, "cylinder"],
]) {
  if (!want(id)) continue;
  const a = await ask(text);
  const got = await vol();
  check(id, a.review && near(got, v), `${label}: volume ${v}`, { ...a, got }, await snap(pg, id));
  await keep();
}

if (want("RM-6")) {
  await pg.click("#lang-btn"); await pg.waitForTimeout(400);
  const a = await ask("/new Сделай цилиндр диаметром 40 и высотой 25");
  const got = await vol();
  check("RM-6", a.review && near(got, 31415.93), "Russian request: cylinder volume 31,415.93", { ...a, got }, await snap(pg, "RM-6"));
  await keep();
  await pg.click("#lang-btn"); await pg.waitForTimeout(400);
}

// RM-7 / RM-8 on a plate made by hand
if (want("RM-7") || want("RM-8")) {
  await makeBlock(pg, 60, 40, 10);
  const v0 = await vol();
  const menuItem = text => pg.locator("#mc-menu [role=menuitem], #mc-menu button").filter({ hasText: text }).first();
  if (want("RM-7")) {
    let ok = false;
    for (const c of [[30, -20, 5], [-30, -20, 5], [30, 20, 5]]) {
      const at = await screenOf(pg, c);
      await clickAt(pg, at); await idle(pg);
      await pg.mouse.click(at[0], at[1], { button: "right" });
      await pg.waitForSelector("#mc-menu:not([hidden])", { timeout: 3000 }).catch(() => {});
      if (await menuItem("Round or chamfer").count()) { ok = true; await menuItem("Round or chamfer").click(); break; }
      await pg.keyboard.press("Escape");
    }
    let a = {}, got = 0;
    if (ok) {
      await pg.waitForSelector(".ai-quick");
      const n = calls.length, t0 = Date.now();
      await pg.keyboard.type("3 mm"); await pg.keyboard.press("Enter");
      await waitDone();
      a = { s: (Date.now() - t0) / 1000, requests: calls.length - n, ...(await state()), log: hide(await lastLog()) };
      got = await vol();
    }
    check("RM-7", ok && a.review && near(got, 23980.686), "a picked edge ▸ Round or chamfer with Assistant… 3 mm: volume 23,980.686", { v0, ...a, got }, await snap(pg, "RM-7"));
    await discard();
  }
  if (want("RM-8")) {
    const at = await screenOf(pg, [5, 5, 10]);
    await clickAt(pg, at); await idle(pg);
    await pg.keyboard.press("Alt+Space");
    await pg.waitForSelector(".ai-quick");
    const n = calls.length, t0 = Date.now();
    await pg.keyboard.type("add a 10 mm diameter hole 5 mm deep in the middle of this face"); await pg.keyboard.press("Enter");
    await waitDone();
    const a = { s: (Date.now() - t0) / 1000, requests: calls.length - n, ...(await state()), log: hide(await lastLog()) };
    const got = await vol();
    check("RM-8", a.review && near(got, 24000 - Math.PI * 25 * 5), "Alt+Space on the top face: a Ø10 × 5 hole, volume 23,607.30", { ...a, got }, await snap(pg, "RM-8"));
    await discard();
  }
}

if (want("RM-9")) {
  const a = await ask("/new Give me 2 options for a square plate 50 × 50: one 5 mm thick, one 8 mm thick");
  const vols = [];
  for (let k = 0; k < a.options; k++) {
    await pg.click(`.ai-variant[data-ai-opt="${k}"]`).catch(() => {});
    await idle(pg); await pg.waitForTimeout(400); await idle(pg);
    vols.push(Math.round(await vol() * 100) / 100);
  }
  const ok = a.options === 2 && vols.some(v => near(v, 12500)) && vols.some(v => near(v, 20000));
  check("RM-9", ok, "two options with pictures: 12,500 and 20,000", { ...a, vols }, await snap(pg, "RM-9"));
  await keep();
}

// RM-10..12 on a bracket made by the stand-in-free path: ask the model once more (RM-1's words)
if (want("RM-10") || want("RM-11") || want("RM-12")) {
  const a = await ask("/new L bracket: base 60 × 40 × 4 mm centred on the origin, an upright 60 wide and 4 thick standing on the back edge (y from 16 to 20), 30 mm high, two Ø5.5 through holes in the base at (±15, −5)");
  await keep();
  const v0 = await vol();
  check("RM-10a", bracket(v0), "bracket made for RM-10..12", { ...a, v0 });
  if (want("RM-10")) {
    const b = await ask("Which face is the largest and how big is it? Do not change anything.");
    const pins = await pg.evaluate(() => document.querySelectorAll(".ai-pinref, .ai-pinn").length);
    const words = b.log;
    check("RM-10", !b.review && pins >= 1 && /2[,.]?(112|352|400|113)/.test(words.replace(/\s/g, "")), "a question answered in words with a pin, no change", { ...b, pins }, await snap(pg, "RM-10"));
  }
  const ds = () => pg.evaluate(() => window.__sv.aiDraw());
  if (want("RM-11")) {
    await pg.click("#rp-ai [data-ai=draw]");
    await pg.waitForSelector("#ai-drawbar:not([hidden])");
    await pg.keyboard.press("c");
    const c = await screenOf(pg, [0, -10, 4]), rim = await screenOf(pg, [4, -10, 4]);
    await pg.mouse.click(c[0], c[1]); await pg.waitForTimeout(200);
    await pg.mouse.move((c[0] + rim[0]) / 2, (c[1] + rim[1]) / 2, { steps: 4 }); await pg.mouse.move(rim[0], rim[1], { steps: 4 }); await pg.waitForTimeout(100);
    await pg.mouse.click(rim[0], rim[1]); await pg.waitForTimeout(200);
    const dsx = await ds(); console.log("RM-11 draw:", JSON.stringify(dsx).slice(0, 800));
    const m = dsx?.marks?.[0];
    await pg.keyboard.press("Escape");
    const b = await ask("cut a through hole here, the size of my circle");
    const got = await vol(), r = m?.r ?? 4, w = v0 - Math.PI * r * r * 4;
    check("RM-11", b.review && m && Math.abs(got - w) <= Math.PI * 4 * ((r + 0.5) ** 2 - r * r), "a hole where the circle is drawn", { mark: m && { at: m.at, r: m.r }, ...b, got, w }, await snap(pg, "RM-11"));
    await discard();
    await pg.click("#rp-ai [data-ai=draw]").catch(() => {});
    await pg.keyboard.press("Control+z").catch(() => {});
    await pg.keyboard.press("Escape");
  }
  if (want("RM-12")) {
    await pg.click("#rp-ai [data-ai=draw]");
    await pg.waitForSelector("#ai-drawbar:not([hidden])");
    await pg.keyboard.press("p");
    for (const s of [[-10, -12, 4], [0, -12, 4], [10, -12, 4]]) { const at = await screenOf(pg, s); await pg.mouse.click(at[0], at[1]); await pg.waitForTimeout(150); }
    const n = (await ds())?.marks?.filter(m => m.kind === "point").length ?? 0;
    await pg.keyboard.press("Escape");
    const b = await ask("put a Ø3 through hole at each point");
    const got = await vol();
    check("RM-12", b.review && n === 3 && near(got, v0 - 3 * Math.PI * 2.25 * 4), "three Ø3 holes at the points: 15,565.11", { n, ...b, got }, await snap(pg, "RM-12"));
    await discard();
  }
}

if (want("RM-13")) {
  await makeBlock(pg, 60, 40, 10);
  const v0 = await vol();
  const a = await ask("fillet every edge of this plate at 25 mm");
  const after = await vol();
  const okBuilt = a.review && after > 0 && after < v0;
  const okRefused = !a.review && near(after, v0, 1e-9);
  check("RM-13", okBuilt || okRefused, "an impossible fillet: either a changed size that builds or the last error, part unchanged until Keep", { v0, ...a, after }, await snap(pg, "RM-13"));
  await discard();
}

if (want("RM-14")) {
  if (!(await pg.$(".ai-explain[open]"))) await pg.click(".ai-explain > summary").catch(() => {});
  const words = await pg.$("[data-x=words]");
  let txt = "";
  if (words && await words.isEnabled()) {
    await words.click();
    await pg.waitForSelector("[data-v=xwords]", { timeout: 180000 }).catch(() => {});
    await pg.waitForFunction(() => (document.querySelector("[data-v=xwords]")?.textContent ?? "").length > 40, null, { timeout: 180000 }).catch(() => {});
    txt = await pg.evaluate(() => document.querySelector("[data-v=xwords]")?.textContent ?? "");
  }
  check("RM-14", txt.length > 40, "Explain in words gives an answer", { txt: hide(txt).slice(0, 400) }, await snap(pg, "RM-14"));
}

if (want("RM-19")) {
  const r = await ask("/new A gear with 40 teeth, module 2, 10 mm wide, with a keyed bore and four lightening holes", { stopAfter: 1500 });
  const st = await state();
  const focus = await pg.evaluate(() => document.activeElement?.id);
  check("RM-19", r.stopMs < 1500 && !st.review && !(await busy()), "Stop during a request ends it at once and nothing changes", { ...r, ...st, focus }, await snap(pg, "RM-19"));
}

// what was sent and received, without the key
const sum = calls.filter(c => /chat\/completions/.test(c.url)).map(c => {
  let tok = null; try { tok = JSON.parse(c.reply).usage ?? null; } catch {}
  return { status: c.status, ms: c.ms, sent: c.size, tok };
});
check("RM-usage", true, "requests made", { n: sum.length, total_s: Math.round(sum.reduce((a, c) => a + c.ms, 0) / 1000), calls: sum });
await finish(browser, pg);

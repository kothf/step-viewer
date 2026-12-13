// Find in the vault by a sentence (docs/FRS-ai.md AI11, FR-AI-090..093): every step is a click or key press on the
// packaged app; window.__sv only read. A browser vault "Shop" with a block part saved from the screen and two text files.
// AV-1 no provider: "parts changed today" in the panel's search box reads as two chips, Part and Changed today, and
//      finds the part only; no Ask button (nothing is set up);
// AV-2 × on the Part chip: the search runs again without it (three files) and focus goes to the chip left;
// AV-3 "released parts": nothing found; the button "Without “Released”: 1 file" runs the search without it;
// AV-4 with a provider: "the frame things from last spring" leaves loose words, so Ask the Assistant shows; its answer
//      {kinds: [part], states: [Draft, Gold]} becomes chips marked "Assistant:", Gold is said to be left out; the
//      request held the vault's state and kind names but no file name;
// AV-5 the explorer: the same sentence in its search box shows the chips in the bar above the list; × removes one;
// AV-6 Russian: no English left in the chips and the found line; axe finds nothing serious in the vault panel.
import { open, snap, check, finish, idle, makeBlock } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const BASE_URL = "https://standin.example/v1";
const { browser, pg } = await open("aivault");
const seen = []; let replies = [];
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  seen.push({ url: r.url(), body: r.postData() ?? "" });
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }] }) });
  const text = replies.shift() ?? "{}";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});

const vmenu = async id => {
  for (let i = 0; i < 2; i++) if (await pg.isVisible("#vault-menu")) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); }
  await pg.click("#vault-btn");
  await pg.waitForSelector(`#vault-menu [data-v="${id}"]`);
  await pg.click(`#vault-menu [data-v="${id}"]`);
  await pg.waitForTimeout(600);
};
const chips = sel => pg.$$eval(`${sel} .v-qchip`, xs => xs.map(x => x.firstChild?.textContent?.trim() ?? ""));
const found = () => pg.evaluate(() => document.querySelector("#vault-panel .v-found")?.textContent?.replace(/\s+/g, " ").trim() ?? "");
const search = async text => { await pg.fill("#v-q", text); await pg.press("#v-q", "Enter"); await pg.waitForTimeout(500); };

// The vault and its files.
await vmenu("new-ws");
await pg.fill("#v-name", "Shop");
await pg.click('#vault-panel [data-a="new-ws"]');
await pg.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
await makeBlock(pg, 60, 40, 10);
await vmenu("save");
await pg.waitForFunction(() => window.__sv.vault.files.some(f => f.kind === "part"), null, { timeout: 30000 });
await vmenu("panel");
await (await pg.$("#vault-panel input[type=file]")).setInputFiles([
  { name: "frame-notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") },
  { name: "spec.txt", mimeType: "text/plain", buffer: Buffer.from("spec") }]);
await pg.waitForFunction(() => window.__sv.vault.files.length >= 3, null, { timeout: 10000 });
await idle(pg);
const names = await pg.evaluate(() => window.__sv.vault.files.map(f => f.path.split("/").pop()));

// AV-1
await search("parts changed today");
const c1 = await chips("#vault-panel"), f1 = await found(), ask1 = !!(await pg.$("#vault-panel [data-a=askai]"));
check("AV-1", c1.join("|") === "Part|Changed today" && /^1 file found/.test(f1) && !ask1,
  "a sentence reads as Part + Changed today, finds the part only; no Ask button without a provider", { c1, f1, ask1 }, await snap(pg, "chips"));

// AV-2
await pg.click('#vault-panel .v-qchip:first-child .v-qx');
await pg.waitForTimeout(500);
const c2 = await chips("#vault-panel"), f2 = await found();
const foc2 = await pg.evaluate(() => document.activeElement?.closest(".v-qchip")?.firstChild?.textContent?.trim() ?? document.activeElement?.id ?? "");
check("AV-2", c2.join("|") === "Changed today" && /^3 files found/.test(f2) && foc2 === "Changed today",
  "× runs the search without the chip and focus goes to the chip left", { c2, f2, foc2 }, await snap(pg, "removed"));

// AV-3
await search("released parts");
const relax = await pg.$$eval("#vault-panel [data-qrelax]", b => b.map(x => x.textContent.trim()));
const none3 = await pg.evaluate(() => document.querySelector("#vault-panel .v-none")?.textContent ?? "");
const img3 = await snap(pg, "nothing");
let f3 = "";
if (relax.length) { await pg.click("#vault-panel [data-qrelax]"); await pg.waitForTimeout(500); f3 = await found(); }
check("AV-3", /No file matches/.test(none3) && relax.some(s => /Without “Released”: 1 file/.test(s)) && /^1 file found/.test(f3),
  "nothing found offers the search without one condition, with its count, and runs it", { relax, none3, f3 }, img3);

// AV-4 Set up a provider through Settings, as a person would.
await pg.keyboard.press("Control+,");
await pg.waitForSelector("#prefs-dlg[open]");
await pg.click("#pt-assistant");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn")?.dataset.state === "ready");
await vmenu("panel");
await search("the frame things from last spring");
const ask4 = !!(await pg.$("#vault-panel [data-a=askai]"));
replies = [JSON.stringify({ kinds: ["part"], states: ["Draft", "Gold"] })];
const n0 = seen.length;
if (ask4) await pg.click("#vault-panel [data-a=askai]");
await pg.waitForFunction(() => !!document.querySelector("#vault-panel .v-qby"), null, { timeout: 20000 }).catch(() => {});
await idle(pg);
const c4 = await chips("#vault-panel"), f4 = await found();
const drop4 = await pg.evaluate(() => document.querySelector("#vault-panel .v-aidrop")?.textContent ?? "");
const body = seen.slice(n0).map(s => s.body).join("\n");
const leaked = names.filter(n => body.includes(n) || body.includes(n.replace(/\.\w+$/, "")));
check("AV-4", ask4 && c4.join("|") === "Part|Draft" && /^1 file found/.test(f4) && /Gold/.test(drop4) && /Work in progress|Draft/.test(body) && !leaked.length,
  "Ask the Assistant: its answer becomes chips, unknown names are said to be left out, no file name reached the model",
  { ask4, c4, f4, drop4, leaked, names }, await snap(pg, "assistant"));

// AV-5 the explorer
await vmenu("explorer");
await pg.waitForSelector("#vault-ex .vx-q");
await pg.fill("#vault-ex .vx-q", "parts changed today");
await pg.press("#vault-ex .vx-q", "Enter");
await pg.waitForTimeout(700);
const c5 = await chips("#vault-ex .vx-crumbs");
await pg.click("#vault-ex .vx-crumbs .v-qchip:first-child .v-qx").catch(() => {});
await pg.waitForTimeout(600);
const c5b = await chips("#vault-ex .vx-crumbs");
const rows5 = await pg.$$eval("#vault-ex .vx-row", r => r.length);
check("AV-5", c5.join("|") === "Part|Changed today" && c5b.join("|") === "Changed today" && rows5 === 3,
  "the explorer reads the same sentence into chips above the list; × removes one", { c5, c5b, rows5 }, await snap(pg, "explorer"));

// AV-6 Russian
await pg.click('#doc-tabs [data-dtx="@extra"]').catch(() => {});
await vmenu("panel");
await search("parts changed today");
await pg.click("#lang-btn");
await pg.waitForTimeout(600);
const ru = await pg.evaluate(() => [...document.querySelectorAll("#vault-panel .v-qchips *, #vault-panel .v-found")].filter(e => e.children.length === 0 && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()));
const ruChips = await chips("#vault-panel");
const ax = (await axeOf(pg, "#vault-panel"))?.filter?.(v => v.impact === "serious" || v.impact === "critical") ?? [];
check("AV-6", !ru.length && ruChips.length === 2 && ruChips.every(s => /[А-Яа-я]/.test(s)) && !ax.length,
  "Russian: chips and the found line are Russian; axe finds nothing serious", { ru, ruChips, ax: ax.map(v => v.id) }, await snap(pg, "russian"));

await finish(browser, pg);

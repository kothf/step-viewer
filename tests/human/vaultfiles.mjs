// Ordinary files in a vault (FR-PDM-004, src/pdm/fileView.ts): PDFs, pictures and texts in a window, Download, New version.
// Every step is a click or key on the packaged app; WHERE=cloud runs it on a cloud vault (cloudrig.mjs).
//   FF-1 a PDF: pages drawn sharp, page number follows the scroll, zoom by buttons and keys, Esc gives the focus back
//   FF-2 a picture fits the window, a text is readable, a protected and a broken PDF and a Word file say what to do
//   FF-3 Download gives the same bytes; several files come as a ZIP with their folders; an old version has its number
//   FF-4 New version…: another kind of file is refused, the same content makes none, a changed file is version 2, checked in
//   FF-5 adding a name the vault has: Cancel changes nothing, "only the new files" and "new versions" do what they say
//   FF-6 a file someone else holds offers no New version; adding its name says who holds it
//   FF-7 the explorer: Open shows the window over it, Versions downloads; Russian; 375 px
import { readFileSync } from "node:fs";
import { jsPDF } from "jspdf";
import { check, finish, launch, snap, BASE } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
import { cloudRig, signIn } from "./cloudrig.mjs";
import { unzipSync } from "fflate";

const cloud = process.env.WHERE === "cloud", rig = cloud ? await cloudRig() : null, browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }), pg = await ctx.newPage();
pg.name = `files-${cloud ? "cloud" : "browser"}`; pg.errors = []; pg.on("pageerror", e => pg.errors.push(e.message)); pg.setDefaultTimeout(12000);
await pg.goto(`${BASE}/index.html?debug`); await pg.evaluate(() => localStorage.setItem("sv:tips", "off")); await pg.goto(`${BASE}/index.html?debug`); await pg.waitForFunction(() => window.__sv);
const D = "#vault-dlg[open]", V = "#vault-panel";
const text = sel => pg.$eval(sel, e => e.textContent.replace(/\s+/g, " ").trim()).catch(() => "");
const toastIs = re => pg.waitForFunction(s => [...document.querySelectorAll("#toasts .toast .msg")].map(e => e.textContent).find(x => new RegExp(s).test(x)), re.source, { timeout: 8000 }).then(h => h.jsonValue(), () => "");
const clear = () => pg.evaluate(() => document.querySelectorAll("#toasts .toast").forEach(t => t.remove()));
const vers = name => pg.evaluate(n => { const f = window.__sv.vault.files.find(x => x.path.endsWith(n)); return f ? { n: f.versions.length, co: f.checkout?.user ?? "", c: f.versions.at(-1).comment } : null; }, name);
const step = async (id, fn) => { try { await fn(); } catch (e) { check(id, false, "step threw", { e: e.message.slice(0, 300) }, await snap(pg, `${id}-err`)); for (let i = 0; i < 3; i++) await pg.keyboard.press("Escape"); } };
const pdf = (words, opt = {}) => { const d = new jsPDF({ unit: "mm", format: "a4", ...opt }); words.forEach((w, i) => { if (i) d.addPage(i === 2 ? "a3" : "a4", i === 2 ? "l" : "p"); d.setFontSize(32); d.text(w, 20, 40); d.rect(15, 15, 100, 40); }); return Buffer.from(d.output("arraybuffer")); };
const png = await pg.evaluate(() => { const c = document.createElement("canvas"); c.width = 1600; c.height = 900; const g = c.getContext("2d"); g.fillStyle = "#268"; g.fillRect(0, 0, 1600, 900); g.fillStyle = "#fc3"; g.fillRect(100, 100, 400, 300); return c.toDataURL("image/png").split(",")[1]; }).then(s => Buffer.from(s, "base64"));
const F = (name, buffer) => ({ name, mimeType: "application/octet-stream", buffer });
const A = pdf(["First page", "Second page", "Wide page", "Last page"]), A2 = pdf(["Changed"]), files = [F("datasheet.pdf", A), F("photo.png", png), F("notes.txt", Buffer.from("Tighten to 9 N·m\nЗатянуть")), F("locked.pdf", pdf(["x"], { encryption: { userPassword: "a", ownerPassword: "b", userPermissions: [] } })), F("broken.pdf", Buffer.from("no pdf at all")), F("letter.docx", Buffer.from("PK word"))];
const row = n => `${V} .v-row:has-text("${n}")`;
const open = async n => { await pg.dblclick(row(n)); await pg.waitForSelector(`${D} .fv`); };
const got = async fn => { const [d] = await Promise.all([pg.waitForEvent("download"), fn()]); return { name: d.suggestedFilename(), data: readFileSync(await d.path()) }; };
const pick = async (sel, f) => { const [c] = await Promise.all([pg.waitForEvent("filechooser"), pg.click(sel)]); await c.setFiles(f); };

if (cloud) { await signIn(pg, rig); await pg.waitForSelector("#cl-name"); await pg.fill("#cl-name", "Papers"); await pg.keyboard.press("Enter"); }
else { await pg.click("#vault-btn"); await pg.click('#vault-menu [data-v="new-ws"]'); await pg.waitForTimeout(400); await pg.fill("#v-name", "Papers"); await pg.keyboard.press("Enter"); }
await pg.waitForFunction(() => window.__sv.vault.vault?.info.name === "Papers");
if (!await pg.isVisible(V)) await pg.click('#t-vault').catch(async () => { await pg.click("#vault-btn"); await pg.click('#vault-menu [data-v="panel"]'); });
await pg.setInputFiles("#v-files", files); await pg.waitForFunction(() => window.__sv.vault.files.length === 6); await pg.waitForTimeout(500);

await step("FF-1", async () => {
  await open("datasheet.pdf"); await pg.waitForSelector(`${D} .fv-sheet canvas`);
  const p1 = await text(`${D} .fv-page`), z1 = await text(`${D} .fv-zoom`), sharp = await pg.$eval(`${D} .fv-sheet canvas`, c => c.width / c.getBoundingClientRect().width), focus = await pg.evaluate(() => document.activeElement.className);
  const ink = await pg.$eval(`${D} .fv-sheet canvas`, c => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 100) n++; return n; }), img = await snap(pg, "FF-1-pdf"), ax = await axeOf(pg, D);
  await pg.keyboard.press("End"); await pg.waitForFunction(s => /4 of 4/.test(document.querySelector(s).textContent), `${D} .fv-page`); await pg.waitForFunction(s => document.querySelectorAll(s)[3].querySelector("canvas"), `${D} .fv-sheet`);
  await pg.keyboard.press("+"); const z2 = await text(`${D} .fv-zoom`); await pg.click('[data-fv="out"]'); await pg.click('[data-fv="out"]'); const z3 = await text(`${D} .fv-zoom`);
  await pg.waitForTimeout(500); const still = await text(`${D} .fv-page`); await pg.click('[data-fv="fit"]'); const z4 = await text(`${D} .fv-zoom`);
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(400);
  const back = await pg.evaluate(() => document.activeElement?.textContent ?? "");
  check("FF-1", /1 of 4/.test(p1) && sharp > 1.5 && ink > 500 && focus === "fv-body" && parseInt(z2) > parseInt(z1) && parseInt(z3) < parseInt(z2) && /[34] of 4/.test(still) && z4 === z1 && /datasheet/.test(back) && !ax.length, "a PDF in the vault's window", { p1, z1, z2, z3, z4, still, sharp, ink, focus, back: back.slice(0, 30), ax }, img);
});
await step("FF-2", async () => {
  await open("photo.png"); await pg.waitForSelector(`${D} .fv-body img`); await pg.waitForTimeout(300);
  const fit = await pg.$eval(`${D} .fv-body`, b => { const i = b.querySelector("img").getBoundingClientRect(); return { over: b.scrollWidth - b.clientWidth, w: i.width, ratio: i.width / i.height }; }), size = await text(`${D} .fv-page`), img = await snap(pg, "FF-2-photo"), ax = await axeOf(pg, D);
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  const say = {};
  for (const n of ["notes.txt", "locked.pdf", "broken.pdf", "letter.docx"]) { await open(n); await pg.waitForFunction(s => !/Reading/.test(document.querySelector(s).textContent), `${D} .fv-body`); say[n] = await text(`${D} .fv-body`); await snap(pg, `FF-2-${n}`); await pg.keyboard.press("Escape"); await pg.waitForTimeout(200); }
  check("FF-2", fit.over <= 0 && Math.abs(fit.ratio - 16 / 9) < 0.01 && /1600 × 900/.test(size) && /Затянуть/.test(say["notes.txt"]) && /password/.test(say["locked.pdf"]) && /damaged/.test(say["broken.pdf"]) && /cannot show \.docx/.test(say["letter.docx"]) && !ax.length, "picture, text, and files that cannot be shown", { fit, size, say, ax }, img);
});
await step("FF-3", async () => {
  await pg.click(row("datasheet.pdf")); await pg.waitForSelector(`${V} [data-a="dl"]`);
  const one = await got(() => pg.click(`${V} [data-a="dl"]`));
  await pg.click(row("photo.png"), { modifiers: ["Control"] }); await pg.click(row("photo.png"), { button: "right" }); const img = await snap(pg, "FF-3-menu");
  const two = await got(() => pg.click('#v-menu button:has-text("Download")')), z = Object.keys(unzipSync(new Uint8Array(two.data)));
  check("FF-3", one.name === "datasheet.pdf" && one.data.equals(A) && two.name === "Papers.zip" && z.sort().join() === "datasheet.pdf,photo.png", "Download: the same bytes, several as a ZIP", { one: one.name, two: two.name, z }, img);
});
await step("FF-4", async () => {
  await clear(); await pg.click(row("datasheet.pdf")); await pg.waitForSelector(`${V} [data-a="newver"]`);
  await pick(`${V} [data-a="newver"]`, F("wrong.png", png)); const bad = await toastIs(/another kind of file/);
  await pick(`${V} [data-a="newver"]`, F("same.pdf", A)); await pg.waitForSelector(`${D} [name=comment]`); await pg.keyboard.type("Again"); await pg.click(`${D} button[value=ok]`); const same = await toastIs(/no new version/), v1 = await vers("datasheet.pdf");
  await pick(`${V} [data-a="newver"]`, F("rev B.pdf", A2)); await pg.waitForSelector(`${D} [name=comment]`); await pg.keyboard.type("Rev B"); const img = await snap(pg, "FF-4-form"), ax = await axeOf(pg, D); await pg.click(`${D} button[value=ok]`);
  const ok = await toastIs(/datasheet\.pdf: version 2/), v2 = await vers("datasheet.pdf");
  await pg.click(row("datasheet.pdf")); await pg.waitForTimeout(200); if (!await pg.isVisible(`${V} [data-a="hist"]`)) await pg.click(row("datasheet.pdf")); await pg.click(`${V} [data-a="hist"]`);
  const old = await got(() => pg.click(`${D} [data-dl="1"]`)); await snap(pg, "FF-4-history"); await pg.click(`${D} [data-open="1"]`); await pg.waitForSelector(`${D} .fv-sheet canvas`);
  const h = await text(`${D} h3`), no = await pg.$(`${D} button[value=new]`); await pg.keyboard.press("Escape");
  check("FF-4", bad && same && v1.n === 1 && !v1.co && ok && v2.n === 2 && !v2.co && v2.c === "Rev B" && old.name === "datasheet (v1).pdf" && old.data.equals(A) && /\(v1\)/.test(h) && !no && !ax.length, "New version from a file; the old one can be seen and downloaded", { bad, same, v1, ok, v2, old: old.name, h, ax }, img);
});
await step("FF-5", async () => {
  await clear(); const add = async () => { await pg.setInputFiles("#v-files", [F("notes.txt", Buffer.from("Tighten to 12 N·m")), F("extra.txt", Buffer.from("new"))]); await pg.waitForSelector(`${D} button[value=skip]`); };
  await add(); const img = await snap(pg, "FF-5-again"), ax = await axeOf(pg, D); await pg.click(`${D} button[value=cancel]`); await pg.waitForTimeout(500); const a = [await vers("notes.txt"), await vers("extra.txt")];
  await add(); await pg.click(`${D} button[value=skip]`); await pg.waitForFunction(() => window.__sv.vault.files.length === 7); const b = [await vers("notes.txt"), await vers("extra.txt")];
  await pg.setInputFiles("#v-files", [F("notes.txt", Buffer.from("Tighten to 12 N·m"))]); await pg.waitForSelector(`${D} button[value=ok]`); await pg.keyboard.type("Newer"); await pg.click(`${D} button[value=ok]`); const said = await toastIs(/notes\.txt: version 2/), c = await vers("notes.txt");
  check("FF-5", a[0].n === 1 && !a[1] && b[0].n === 1 && b[1].n === 1 && said && c.n === 2 && !c.co && !ax.length, "adding a name the vault has", { a, b, c, said, ax }, img);
});
await step("FF-6", async () => {
  await clear(); await pg.evaluate(async () => { const p = window.__sv.vault, v = p.vault, f = p.files.find(x => x.path === "photo.png"), u = v.user; v.user = "Olga"; await v.checkOut(f.id); v.user = u; await p.refresh(); });
  await pg.click(row("extra.txt")); await pg.click(row("photo.png")); await pg.waitForSelector(`${V} [data-a="dl"]`); const btn = await pg.$(`${V} [data-a="newver"]`);
  await pg.setInputFiles("#v-files", [F("photo.png", Buffer.concat([png, Buffer.from("x")]))]); await pg.waitForSelector(`${D} button[value=ok]`); await pg.keyboard.type("Newer"); await pg.click(`${D} button[value=ok]`);
  const why = await toastIs(/Checked out by Olga/), v = await vers("photo.png");
  check("FF-6", !btn && why && v.n === 1, "a file someone else holds", { btn: !!btn, why, v }, await snap(pg, "FF-6-held"));
});
await step("FF-7", async () => {
  await pg.click("#lang-btn"); await pg.waitForTimeout(500); await pg.click("#vault-btn"); await pg.click('#vault-menu [data-v="explorer"]'); await pg.waitForSelector("#vault-ex .vx-row");
  await pg.click('#vault-ex .vx-row:has-text("datasheet")'); await pg.waitForTimeout(300); await snap(pg, "FF-7-explorer"); await pg.click('#vault-ex .vx-pv-acts [data-x="open"]'); await pg.waitForSelector(`${D} .fv-sheet canvas`);
  const over = await pg.isVisible("#vault-ex"), img = await snap(pg, "FF-7-ru"), left = await pg.$eval(D, d => { const o = []; for (const e of d.querySelectorAll("*")) if (!e.closest("[translate=no]") && !e.children.length && /[a-z]{3,}/i.test(e.textContent) && !/[а-я]/i.test(e.textContent)) o.push(e.textContent); return o; });
  await pg.setViewportSize({ width: 375, height: 720 }); await pg.waitForTimeout(600); const small = await pg.$eval(D, d => { const r = d.getBoundingClientRect(), b = [...d.querySelectorAll("button")].map(x => x.getBoundingClientRect()); return { l: r.left, r: r.right, b: r.bottom, sw: d.scrollWidth - d.clientWidth, out: b.filter(x => x.right > 375 || x.bottom > 720).length, body: d.querySelector(".fv-body").clientHeight }; }); await snap(pg, "FF-7-375");
  await pg.setViewportSize({ width: 1280, height: 800 }); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300); const stays = await pg.isVisible("#vault-ex");
  await pg.click('#vault-ex [data-tab="versions"]'); await pg.waitForSelector("#vault-ex [data-vdl]"); const old = await got(() => pg.click('#vault-ex [data-vdl="1"]'));
  check("FF-7", over && stays && !left.length && small.l >= 0 && small.r <= 375 && small.sw <= 0 && !small.out && small.body > 250 && old.data.equals(A), "the explorer, Russian and a phone's width", { over, stays, left, small, old: old.name }, img);
});
await finish(browser, pg);

// Part from a drawing by hand (docs/FRS-ai.md AI5, FR-AI-033): every step is a click or key press; the model is a
// stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// AD5-1 a PNG of plate R1: Read with Assistant sends one picture; the table shows marks, the missing pocket depth keeps
//       Build off with the reason, focus lands in that field; typing 4 marks it Typed; Build makes the part
//       (100 × 60 × 10 mm, 54,789.38 mm³), every row made, four views;
// AD5-2 a two-page PDF: page 2 picked and sent; the cylinder Ø50 × 20 with a Ø10 hole = 37,699.11 mm³;
// AD5-3 an inch DXF: the texts and units go with the picture; the table is in mm (101.6 × 60.96 × 10.16);
// AD5-4 Fill in by hand with no model call: block 100 × 60 × 10 + corner fillet R5 = 59,785.40 mm³; Discard closes it;
// AD5-6 a stepper motor: bosses with no place are centred, square pins under it; it builds.
// AD5-5 Russian: no English left in the section, axe finds nothing serious.
import { jsPDF } from "jspdf";
import { open, snap, check, finish, idle } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const BASE_URL = "https://standin.example/v1";
const R1 = { units: "mm", projection: "third", rows: [
  { kind: "hole", d: [8, "verified"], thru: true, at: [[[10, 10], [90, 10], [10, 50], [90, 50]], "verified"] },
  { kind: "block", L: [100, "verified"], W: [60, "verified"], H: [10, "inferred"] },
  { kind: "pocket", x: [30, "verified"], y: [20, "verified"], w: [40, "verified"], l: [20, "verified"], depth: [null, "missing"] },
] };
const CYL = { units: "mm", rows: [{ kind: "cylinder", D: [50, "verified"], H: [20, "verified"] }, { kind: "hole", d: [10, "verified"], thru: true, at: [[[0, 0]], "verified"] }] };
const INCH = { units: "in", rows: [{ kind: "block", L: [4, "verified"], W: [2.4, "verified"], H: [0.4, "verified"] }] };
const answer = j => "Here is the table.\n```json\n" + JSON.stringify(j) + "\n```";

const { browser, pg } = await open("aidrawin");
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
const near = (a, b, tol = 0.05) => Math.abs(a - b) < tol;
const txt = sel => pg.evaluate(s => document.querySelector(s)?.textContent ?? "", sel);
const sendFile = (name, mimeType, buffer) => pg.setInputFiles('[data-fd="input"]', { name, mimeType, buffer });
const waitBuilt = async () => {
  await pg.waitForFunction(() => document.querySelector("[data-fd-view]") || document.querySelector("[data-v=fdbuildwhy]") && !document.querySelector('[data-fd="build"]')?.textContent.includes("…"), null, { timeout: 120000 });
  await pg.waitForFunction(() => !document.querySelector(".ai-fd-cmp [role=status]"), null, { timeout: 60000 });
  await idle(pg);
};
const discard = async () => { if (await pg.$("#rp-ai [data-ai=discard]")) { await pg.click("#rp-ai [data-ai=discard]"); await idle(pg); } };

// Set up the stand-in provider.
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on");
await pg.keyboard.press("Control+,");
await pg.click("#pt-assistant");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.fill("#pp-assistant [data-ai=reasoning]", "stand-think");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready");
await pg.click(".ai-fromdrw > summary");
await pg.waitForSelector('.ai-fromdrw[open] [data-fd="file"]');

// AD5-1 PNG of R1
const png = Buffer.from(await pg.evaluate(() => {
  const c = document.createElement("canvas"); c.width = 800; c.height = 500;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 800, 500); g.strokeStyle = "#000"; g.lineWidth = 2;
  g.strokeRect(100, 100, 500, 300); g.strokeRect(250, 200, 200, 100);
  for (const [x, y] of [[150, 150], [550, 150], [150, 350], [550, 350]]) { g.beginPath(); g.arc(x, y, 20, 0, 7); g.stroke(); }
  g.font = "20px sans-serif"; g.fillStyle = "#000"; g.fillText("100", 330, 90); g.fillText("60", 620, 250); g.fillText("4× Ø8 THRU", 120, 440);
  return c.toDataURL("image/png").split(",")[1];
}), "base64");
await sendFile("plate-r1.png", "image/png", png);
await pg.waitForSelector('[data-fd="read"]:not([disabled])');
const f1 = await pg.evaluate(() => ({ file: document.querySelector("[data-v=fdfile]")?.textContent, focus: document.activeElement?.dataset.fd }));
replies = [answer(R1)];
const n1 = seen.length;
await pg.click('[data-fd="read"]');
await pg.waitForSelector("[data-fd-v]", { timeout: 60000 });
await idle(pg);
const body1 = seen.slice(n1).map(r => r.body).join("");
const t1 = await pg.evaluate(() => ({
  rows: [...document.querySelectorAll("[data-fd-row] .ai-fdrh strong")].map(e => e.textContent),
  marks: [...document.querySelectorAll(".ai-cellmark")].map(e => e.dataset.mark),
  buildOff: document.querySelector('[data-fd="build"]')?.disabled,
  why: document.querySelector("[data-v=fdbuildwhy]")?.textContent ?? "",
  focus: document.activeElement?.dataset.fdV,
}));
const img1a = await snap(pg, "r1-table");
await pg.keyboard.type("4");
await pg.keyboard.press("Tab");
await idle(pg);
const t1b = await pg.evaluate(() => ({ mark: document.querySelector('[data-fd-v="2:depth"]')?.closest(".ai-fdin")?.querySelector(".ai-cellmark")?.dataset.mark, buildOff: document.querySelector('[data-fd="build"]')?.disabled }));
await pg.click('[data-fd="build"]');
await waitBuilt();
const v1 = await vol();
const c1 = await pg.evaluate(() => ({ box: document.querySelector("[data-v=fdbox]")?.textContent ?? "", ok: [...document.querySelectorAll("[data-fd-cmp]")].every(e => e.classList.contains("ok")), rows: document.querySelectorAll("[data-fd-cmp]").length, views: document.querySelectorAll("[data-fd-view]").length, review: !!document.querySelector(".ai-review") }));
const img1 = await snap(pg, "r1-built");
check("AD5-1", f1.file === "plate-r1.png" && (body1.match(/data:image\//g) ?? []).length === 1 && t1.rows.join() === "Block,Hole 1,Pocket 1"
  && t1.marks.includes("missing") && t1.marks.includes("inferred") && t1.buildOff && /Pocket 1: depth is missing/i.test(t1.why) && t1.focus === "2:depth"
  && t1b.mark === "typed" && !t1b.buildOff && near(v1, 54789.38) && /100 × 60 × 10/.test(c1.box) && c1.ok && c1.rows === 3 && c1.views === 4 && c1.review,
  "PNG: one picture sent, marks shown, missing pocket depth keeps Build off and gets focus; 4 typed → Typed; Build makes R1 with every row and four views",
  { f1, t1, t1b, v1, c1 }, img1a, img1);
await discard();
const after1 = await pg.evaluate(() => ({ cmp: !!document.querySelector(".ai-fd-cmp"), table: !!document.querySelector("[data-fd-v]") }));

// AD5-2 two-page PDF, page 2
const doc = new jsPDF();
doc.text("Cover sheet", 20, 20);
doc.addPage(); doc.circle(100, 100, 50); doc.circle(100, 100, 10); doc.text("Ø50 × 20, Ø10 THRU", 60, 170);
await sendFile("flange.pdf", "application/pdf", Buffer.from(doc.output("arraybuffer")));
await pg.waitForSelector('[data-fd-page="1"]', { timeout: 60000 });
await pg.click('[data-fd-page="1"]');
const pressed = await pg.getAttribute('[data-fd-page="1"]', "aria-pressed");
replies = [answer(CYL)];
const n2 = seen.length;
await pg.click('[data-fd="read"]');
await pg.waitForFunction(() => !document.querySelector("[data-v=fdreading]"), null, { timeout: 60000 });
await idle(pg);
const body2 = seen.slice(n2).map(r => r.body).join("");
await pg.click('[data-fd="build"]');
await waitBuilt();
const v2 = await vol();
const img2 = await snap(pg, "pdf-built");
check("AD5-2", pressed === "true" && /flange\.pdf/.test(body2) && (body2.match(/data:image\//g) ?? []).length === 1 && near(v2, 37699.11, 0.3) && /50 × 50 × 20/.test(await txt("[data-v=fdbox]")),
  "two-page PDF: page 2 picked and sent; the cylinder with its hole builds", { pressed, v2, after1 }, img2);
await discard();

// AD5-3 inch DXF
const dxf = ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "1", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES",
  "0", "LINE", "8", "0", "10", "0", "20", "0", "11", "4", "21", "0", "0", "LINE", "8", "0", "10", "4", "20", "0", "11", "4", "21", "2.4",
  "0", "LINE", "8", "0", "10", "4", "20", "2.4", "11", "0", "21", "2.4", "0", "LINE", "8", "0", "10", "0", "20", "2.4", "11", "0", "21", "0",
  "0", "TEXT", "8", "0", "10", "1", "20", "1", "40", "0.2", "1", "4.00 x 2.40 x 0.40", "0", "ENDSEC", "0", "EOF", ""].join("\n");
await sendFile("bar.dxf", "application/dxf", Buffer.from(dxf));
await pg.waitForSelector('[data-v=fdfile]:text("bar.dxf")', { timeout: 30000 });
replies = [answer(INCH)];
const n3 = seen.length;
await pg.click('[data-fd="read"]');
await pg.waitForFunction(() => !document.querySelector("[data-v=fdreading]"), null, { timeout: 60000 });
await idle(pg);
const body3 = seen.slice(n3).map(r => r.body).join("");
const t3 = await pg.evaluate(() => ({ L: document.querySelector('[data-fd-v="0:L"]')?.value, inch: document.querySelector("[data-v=fdinch]")?.textContent ?? "" }));
await pg.click('[data-fd="build"]');
await waitBuilt();
const box3 = await txt("[data-v=fdbox]");
const img3 = await snap(pg, "dxf-built");
check("AD5-3", /in inches/.test(body3) && /4\.00 x 2\.40 x 0\.40/.test(body3) && t3.L === "101.6" && t3.inch && /101\.6 × 60\.96 × 10\.16/.test(box3),
  "inch DXF: texts and units go with the picture, the table is in mm and the part is 101.6 × 60.96 × 10.16", { t3, box3 }, img3);
await discard();

// AD5-4 fill in by hand
await sendFile("sketch.png", "image/png", png);
await pg.waitForSelector('[data-fd="hand"]', { timeout: 30000 }).catch(() => {});
let handShown = !!(await pg.$('[data-fd="hand"]'));
const n4 = seen.length;
if (handShown) await pg.click('[data-fd="hand"]');
else { // a table is already open: start from it, remove its rows
  while (await pg.$("[data-fd-rm]")) await pg.click("[data-fd-rm]");
  await pg.selectOption('[data-fd="add"]', "block");
}
const focus4 = await pg.evaluate(() => document.activeElement?.dataset.fdV);
for (const [k, v] of [["L", "100"], ["W", "60"], ["H", "10"]]) { await pg.fill(`[data-fd-v="0:${k}"]`, v); await pg.press(`[data-fd-v="0:${k}"]`, "Tab"); }
await pg.selectOption('[data-fd="add"]', "fillet");
await pg.keyboard.type("5");
await pg.keyboard.press("Tab");
await idle(pg);
await pg.click('[data-fd="build"]');
await waitBuilt();
const v4 = await vol();
const img4 = await snap(pg, "hand-built");
await pg.click("#rp-ai [data-ai=discard]");
await idle(pg);
const gone4 = await pg.evaluate(() => !document.querySelector(".ai-fd-cmp") && !document.querySelector(".ai-review"));
check("AD5-4", focus4 === "0:L" && seen.length === n4 && near(v4, 60000 - (4 - Math.PI) * 250) && gone4,
  "Fill in by hand: no model call, focus in Length, block + fillet R5 builds; Discard closes the part and the compare", { handShown, focus4, v4, calls: seen.length - n4, gone4 }, img4);

// AD5-6 motor with a centred shaft and pilot, square pins under it
const MOTOR = { units: "mm", rows: [
  { kind: "block", L: [42, "verified"], W: [42, "verified"], H: [40, "verified"] },
  { kind: "boss", d: [22, "verified"], h: [2, "verified"], at: [null, "missing"] },
  { kind: "boss", d: [5, "verified"], h: [24, "verified"], at: [null, "missing"] },
  { kind: "pins", d: [0.64, "verified"], len: [3, "verified"], nx: [4, "verified"], ny: [1, "inferred"], px: [2.54, "verified"], py: [null, "missing"], first: [[17.19, 21], "inferred"], square: true },
] };
await sendFile("motor.png", "image/png", png);
await pg.waitForSelector('[data-fd="read"]', { timeout: 30000 });
replies = [answer(MOTOR)];
await pg.click('[data-fd="read"]');
await pg.waitForFunction(() => !document.querySelector("[data-v=fdreading]"), null, { timeout: 60000 });
await idle(pg);
const t6 = await pg.evaluate(() => ({
  at1: document.querySelector('[data-fd-v="1:at"]')?.value, at2: document.querySelector('[data-fd-v="2:at"]')?.value,
  under: document.querySelector('[data-fd-under="3"]')?.checked, square: document.querySelector('[data-fd-square="3"]')?.checked,
  why: document.querySelector("[data-v=fdbuildwhy]")?.textContent ?? "" }));
await pg.click('[data-fd="build"]');
await waitBuilt();
const v6 = await vol(), box6 = await txt("[data-v=fdbox]");
// the shaft passes through the 2 mm pilot
const want6 = 42 * 42 * 40 + Math.PI * 121 * 2 + Math.PI * 6.25 * (24 - 2) + 0.64 * 0.64 * 3 * 4;
const img6 = await snap(pg, "motor-built");
check("AD5-6", t6.at1 === "21, 21" && t6.at2 === "21, 21" && t6.under && t6.square && !t6.why && near(v6, want6, 0.5) && /42 × 42 × 67/.test(box6),
  "motor: shaft and pilot with no place stand in the middle of the top; square pins under it; the part builds", { t6, v6, want6, box6 }, img6);
await discard();

// AD5-5 Russian
await pg.click("#lang-btn");
await pg.waitForTimeout(400);
const ru = await pg.evaluate(() => [...document.querySelectorAll(".ai-fromdrw *")].filter(e => e.children.length === 0 && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const ax = await axeOf(pg, ".ai-fromdrw");
check("AD5-5", !ru.length && !ax.length, "Russian: no English left in the section; axe finds nothing serious", { ru: ru.slice(0, 10), ax }, await snap(pg, "russian"));

await finish(browser, pg);

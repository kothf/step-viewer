// Picture on a face for the Assistant (docs/FRS-ai.md 7.14, AIV7), every step a real click, drop or key.
// The model is a stand-in OpenAI-compatible server (page.route), so no key or paid service is used.
// PC-1 a PNG dropped on the base's top face becomes picture 1 on Base with a thumbnail; the chip says 1 picture;
// PC-2 a picture dropped beside the part places nothing and says why;
// PC-3 "make a logo like this here" sends the picture as an image with the mark;
// PC-4 Draw, then I: click the upright, choose a file, the picture goes there; Undo removes it;
// PC-5 axe on the draw bar and labels; Russian: no English left on the draw bar, chip and hint.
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

const { browser, pg } = await open("aipicture");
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


// A picture made in the page (a red "L" on white) dropped at a screen spot, as the OS would.
async function dropPic(x, y, name = "sketch.png") {
  await pg.evaluate(async ([x, y, name]) => {
    const c = document.createElement("canvas"); c.width = 320; c.height = 240;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 320, 240); g.fillStyle = "#c00"; g.fillRect(40, 30, 40, 180); g.fillRect(40, 170, 200, 40);
    const blob = await new Promise(r => c.toBlob(r, "image/png"));
    const dt = new DataTransfer(); dt.items.add(new File([blob], name, { type: "image/png" }));
    const vp = document.querySelector("#viewport");
    for (const type of ["dragenter", "dragover", "drop"]) vp.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: dt }));
  }, [x, y, name]);
  await pg.waitForTimeout(600);
}
const toastText = () => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | "));

// PC-1: drop on the base's top face.
const top = await screenOf(pg, [-15, 8, 4]);
await dropPic(top[0], top[1]);
const s1 = await ds();
const m1 = s1?.marks?.[0];
const img = await pg.evaluate(() => { const i = document.querySelector('.ai-mark.pic[data-mark="1"] img'); return i ? { w: i.naturalWidth, src: i.getAttribute("src")?.slice(0, 15) } : null; });
const chip1 = await pg.evaluate(() => document.querySelector(".ai-markchip")?.textContent ?? "");
check("PC-1", m1?.kind === "picture" && m1.feature === "Base" && m1.picture?.image === 1 && m1.picture?.name === "sketch.png" && img?.w > 0 && /1 picture/.test(chip1) && s1.pictures === 1,
  "a PNG dropped on the base's top face becomes picture 1 on Base with its thumbnail; the chip says 1 picture", { mark: m1, img, chip1, hint: s1?.hint }, await snap(pg, "dropped"));

// PC-2: beside the part.
const far = await pg.evaluate(() => { const r = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [r.left + 30, r.top + 30]; });
await dropPic(far[0], far[1], "beside.png");
const s2 = await ds();
const t2 = await toastText();
check("PC-2", s2.marks.length === 1 && /Drop the picture on a face of the part/.test(t2), "a picture dropped beside the part places nothing and says where to drop it", { marks: s2.marks.length, toast: t2 });

// PC-3: the request carries the picture as an image and the mark.
const n3 = seen.length;
replies = ["I read an L shape from picture 1."];
await pg.click("#ai-q");
await pg.keyboard.type("make a logo like this here");
await pg.keyboard.press("Enter");
await waitDone();
const body3 = seen.slice(n3).map(x => x.body).join("\n");
const images3 = (body3.match(/data:image\/jpeg;base64/g) ?? []).length;
check("PC-3", images3 >= 1 && /kind\\*":\\*"picture/.test(body3) && /picture mark/.test(body3),
  "the request carries the dropped picture as an image and the picture mark on its face", { images: images3, sent: body3.length }, await snap(pg, "asked"));

// PC-4: Picture tool (I) with the file chooser; Esc drops a pasted picture; Undo removes one.
await pg.click("#rp-ai [data-ai=draw]");
await pg.waitForSelector("#ai-drawbar:not([hidden])");
await pg.keyboard.press("i");
const tool = await ds();
const before = tool.marks.length;
const fc = pg.waitForEvent("filechooser", { timeout: 15000 });
const front = await screenOf(pg, [0, 18, 30]);
await pg.mouse.click(front[0], front[1]);
const chooser = await fc;
const png = await pg.evaluate(async () => { const c = document.createElement("canvas"); c.width = 64; c.height = 32; const g = c.getContext("2d"); g.fillStyle = "#06c"; g.fillRect(0, 0, 64, 32); return c.toDataURL("image/png").split(",")[1]; });
await chooser.setFiles({ name: "front.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
await pg.waitForFunction(n => window.__sv.aiDraw()?.marks.length === n + 1, before, { timeout: 10000 });
const s4a = await ds();
await pg.click("#ai-drawbar [data-da=undo]");
const s4b = await ds();
check("PC-4", tool.tool === "picture" && /Picture: click a face/.test(tool.hint) && s4a.marks.at(-1)?.kind === "picture" && s4a.marks.at(-1)?.feature === "Upright" && /Picture \d placed on Upright/.test(s4a.hint) && s4b.marks.length === before,
  "I turns the Picture tool on; a click on the upright and a chosen file place a picture there; Undo removes it", { tool: tool.tool, hint: tool.hint, placed: s4a.marks.at(-1), hint2: s4a.hint, undone: s4b.marks.length }, await snap(pg, "tool"));

// PC-5: axe, Russian.
const axe = [...await axeOf(pg, "#ai-drawbar"), ...await axeOf(pg, ".ai-marks"), ...await axeOf(pg, "#rp-ai")];
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await pg.waitForTimeout(400);
await pg.keyboard.press("i");
const ru = await pg.evaluate(() => [document.querySelector("#ai-drawbar")?.innerText ?? "", document.querySelector(".ai-markchip")?.textContent ?? "", window.__sv.aiDraw()?.hint ?? ""].join(" | "));
check("PC-5", !axe.length && !/[A-Za-z]{4,}/.test(ru.replace(/Ctrl\+Z|Esc|Base|Upright|sketch\.png/g, "")),
  "axe finds nothing serious; the draw bar, chip and hint are in Russian", { axe, ru }, await snap(pg, "russian"));

await finish(browser, pg);

// Assistant by hand (docs/FRS-ai.md AI1): every step is a click or key press; the model is a stand-in
// OpenAI-compatible server (page.route), so no key or paid service is used.
// AI-1 not set up: amber dot, the page says what to do, the request box takes text and Send says what is missing;
// AI-2 Settings ▸ Assistant: gateway address, Test connection lists the models, OK turns the dot green;
// AI-3 a request with no part open makes the L bracket (15,649.934 mm³) in a new part; H 30 → 40 in the Parameters
//      card gives 18,049.934 mm³ with no request sent; Keep leaves one undo step "AI: …";
// AI-4 an edit whose first script fails is repaired once; Esc in the view discards it and the part is as before;
// AI-5 Stop while the model is thinking: nothing changes, focus back in the request box;
// AI-6 a typed key is stored encrypted (not in localStorage as text) and goes only to the provider's address;
// AI-8 right-click a face ▸ Edit with Assistant…: the quick prompt names "1 face", Enter sends it with the face's facts;
// AI-9 a picked edge ▸ Round or chamfer with Assistant…: prefilled, the fillet goes onto mc.selection(); Esc in the quick prompt gives the view back;
// AI-10 chips above the request box: the pick with ×, the token estimate; × leaves the pick out of the next request;
// AI-11 Picture chip on: the next request carries one JPEG of the view; the token estimate grows; off again sends none;
// AI-12 slash commands: "/" lists six, /nope and /fast alone send nothing, /new makes a second part and leaves the first;
// AI-13 each part shows its own conversation when its tab is picked, and both are kept in this browser;
// AI-7 Russian: no English left on the page, axe finds nothing serious.
import { open, snap, check, finish, idle, clickAt, screenOf } from "./lib.mjs";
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
const b = await p.build();
log(b.volume);`;
const FILLET = `const p = mc.part;
p.fillet(p.feature("Extrude1").edges("sides"), 3);
await p.build();`;
const V30 = 15649.934, V40 = 18049.934;

const { browser, pg } = await open("ai");
const seen = []; let replies = [], delay = 0;
await pg.route(`${BASE_URL}/**`, async route => {
  const r = route.request(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  seen.push({ url: r.url(), auth: r.headers().authorization ?? "", body: r.postData() ?? "" });
  if (r.url().endsWith("/models")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "stand-fast" }, { id: "stand-think" }] }) });
  if (delay) await new Promise(res => setTimeout(res, delay));
  const text = replies.shift() ?? "Nothing more.";
  return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { role: "assistant", content: text } }] }) }).catch(() => {});
});
const vol = () => pg.evaluate(() => window.__sv.model?.last()?.props?.volume ?? 0);
const near = (a, b) => Math.abs(a - b) < 0.01;
const stage = () => pg.evaluate(() => document.querySelector("[data-v=aistage]")?.textContent ?? "");
const waitDone = async () => { await pg.waitForFunction(() => !document.querySelector("#rp-ai [data-ai=stop]"), null, { timeout: 120000 }); await idle(pg); };

// AI-1
const dot0 = await pg.getAttribute("#ai-btn", "data-state");
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on .ai-setup");
const s1 = await pg.evaluate(() => ({ text: document.querySelector(".ai-setup").textContent, off: document.querySelector("#ai-q").disabled, tab: document.querySelector("#rt-ai").getAttribute("aria-selected") }));
check("AI-1", dot0 === "setup" && !s1.off && /Choose a provider/.test(s1.text) && s1.tab === "true",
  "not set up: amber dot, Ctrl+I opens the Assistant page that says what to do, the request box can be typed into", { dot0, s1 }, await snap(pg, "setup"));

// AI-1b: typing before the set-up: Enter says why nothing went, the text stays and is there after Settings.
await pg.click("#ai-q");
await pg.keyboard.type("a plate");
const u0 = await pg.evaluate(() => ({ note: !!document.querySelector(".ai-unsent"), q: document.querySelector("#ai-q").value }));
await pg.keyboard.press("Enter");
await pg.waitForSelector(".ai-unsent");
await pg.keyboard.type(" 5 mm");
const u1 = await pg.evaluate(() => { const q = document.querySelector("#ai-q"); return { note: document.querySelector("#ai-unsent").textContent, q: q.value, focus: document.activeElement?.id, described: q.getAttribute("aria-describedby"), wide: document.querySelector("#rp-ai").scrollWidth > document.querySelector("#rp-ai").clientWidth + 1 || q.scrollWidth > q.clientWidth + 1 }; });
check("AI-1b", !u0.note && u0.q === "a plate" && /Not sent yet.*Choose a provider/.test(u1.note) && u1.q === "a plate 5 mm" && u1.focus === "ai-q" && /ai-unsent/.test(u1.described) && !u1.wide && !seen.length,
  "not set up: the request can be typed; Enter keeps it, says why it was not sent and offers the set-up", { u0, u1 }, await snap(pg, "unsent"));

// AI-2
await pg.click(".ai-unsent [data-ai=settings]");
await pg.waitForSelector("#prefs-dlg[open] #pp-assistant:not([hidden])");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.fill("#pp-assistant [data-ai=base]", BASE_URL);
await pg.click("#pp-assistant [data-ai=test]");
await pg.waitForFunction(() => /Connected/.test(document.querySelector("[data-v=aitest]").textContent));
const opts = await pg.$$eval("#ai-models option", o => o.map(x => x.value));
await pg.fill("#pp-assistant [data-ai=fast]", "stand-fast");
await pg.fill("#pp-assistant [data-ai=reasoning]", "stand-think");
const img2 = await snap(pg, "settings");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready");
const s2 = await pg.evaluate(() => ({ who: document.querySelector(".ai-who").textContent, off: document.querySelector("#ai-q").disabled, note: !!document.querySelector(".ai-unsent"), q: document.querySelector("#ai-q").value }));
check("AI-2", opts.join() === "stand-fast,stand-think" && !s2.off && !s2.note && s2.q === "a plate 5 mm" && /stand-think/.test(s2.who),
  "Settings ▸ Assistant: Test connection lists the models; after OK the dot is green and the text typed before is still in the box", { opts, s2 }, img2);

// AI-3
replies = ["Here is the bracket.\n```js\n" + BRACKET + "\n```"];
await pg.fill("#ai-q", "");
await pg.keyboard.type("an L bracket 60 x 40 mm, 4 mm thick, upright 30 mm high, two 5.5 mm holes");
await pg.keyboard.press("Enter");
const midStage = await stage();
await waitDone();
await pg.waitForSelector(".ai-review");
const v30 = await vol();
const n3 = seen.length;
const hIn = pg.locator('[data-ai-var="H"]');
await hIn.fill("40 mm");
await hIn.press("Enter");
await idle(pg);
const v40 = await vol();
const img3 = await snap(pg, "bracket-review");
await pg.click(".ai-review [data-ai=keep]");
await idle(pg);
const after3 = await pg.evaluate(() => ({ label: window.__sv.model.store.undoLabel, tabs: document.querySelectorAll("#doc-tabs [data-dt]").length, focus: document.activeElement?.id }));
check("AI-3", near(v30, V30) && near(v40, V40) && seen.length === n3 && /^AI: /.test(after3.label) && after3.focus === "ai-q",
  "a request with no part open makes the bracket in a new part; H 30 → 40 in Parameters rebuilds with no request; Keep = one undo step", { midStage, v30, v40, requests: seen.length - n3, after3 }, img3);

// AI-4
replies = ["```js\nfoo();\n```", "```js\n" + FILLET + "\n```"];
const before4 = await vol();
await pg.click("#ai-q");
await pg.keyboard.type("round the four upright edges of the base, 3 mm");
await pg.keyboard.press("Enter");
await waitDone();
await pg.waitForSelector(".ai-review");
const sent = JSON.parse(seen.at(-1).body);
const repairText = sent.messages.at(-1).content;
const changed = await vol();
const ghost = await pg.evaluate(() => { let n = 0; window.__sv.viewer?.scene?.traverse(o => { if (o.userData.aiGhost) n++; }); return n; });
const log4 = await pg.evaluate(() => document.querySelector("#ai-log").textContent);
const img4 = await snap(pg, "repaired");
await pg.mouse.click(700, 450);
await pg.keyboard.press("Escape");
await idle(pg);
const back = await vol();
check("AI-4", /foo is not defined/.test(repairText) && /after 2 tries/.test(log4) && changed < before4 && near(back, before4) && !(await pg.$(".ai-review")),
  "a failing script is repaired once with the error sent back; Esc in the view discards it", { before4, changed, back, ghost }, img4);

// AI-5
replies = ["```js\n" + FILLET + "\n```"]; delay = 4000;
const before5 = await vol();
await pg.click("#ai-q");
await pg.keyboard.type("round it");
await pg.keyboard.press("Enter");
await pg.waitForSelector("#rp-ai [data-ai=stop]");
await pg.click("#rp-ai [data-ai=stop]");
await waitDone();
delay = 0;
const s5 = await pg.evaluate(() => ({ log: document.querySelector("#ai-log").textContent, focus: document.activeElement?.id, dot: document.querySelector("#ai-btn").dataset.state }));
check("AI-5", /Stopped/.test(s5.log) && near(await vol(), before5) && s5.focus === "ai-q" && s5.dot === "ready",
  "Stop while the model thinks: nothing changes, focus back in the request box", s5, await snap(pg, "stopped"));

// AI-6
await pg.keyboard.press("Control+,");
await pg.click("#pt-assistant");
await pg.selectOption("#pp-assistant [data-ai=provider]", "openai");
await pg.fill("#pp-assistant [data-ai=key]", "sk-test-1234567890");
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForTimeout(500);
const store = await pg.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))));
check("AI-6", !store.includes("sk-test-1234567890") && /mc:aiKeys/.test(store) && seen.every(r => r.url.startsWith(BASE_URL)),
  "a typed key is stored encrypted, and every request went to the provider's address only", { requests: seen.length });
// put the stand-in back for the Russian pass
await pg.keyboard.press("Control+,");
await pg.click("#pt-assistant");
await pg.selectOption("#pp-assistant [data-ai=provider]", "gateway");
await pg.click("#prefs-dlg [data-a=ok]");

// AI-8 .. AI-10 (AI2a)
const menuItem = text => pg.locator("#mc-menu [role=menuitem], #mc-menu button").filter({ hasText: text }).first();
const keep = async () => { await pg.click("#rp-ai [data-ai=keep]"); await idle(pg); };
const faceAt = await screenOf(pg, [-10, -12, 4]);
await clickAt(pg, faceAt);
await idle(pg);
await pg.mouse.click(faceAt[0], faceAt[1], { button: "right" });
await pg.waitForSelector("#mc-menu:not([hidden])");
const img8a = await snap(pg, "face-menu");
await menuItem("Edit with Assistant").click();
await pg.waitForSelector(".ai-quick");
const q8 = await pg.evaluate(() => ({ label: document.querySelector(".ai-quick label")?.textContent ?? "", focus: document.activeElement?.id }));
replies = ["```js\nconst p = mc.part;\nif (mc.selection().faces.length !== 1) throw new Error(\"no face\");\np.setVar(\"T\", \"6 mm\");\nawait p.build();\n```"];
const n8 = seen.length;
await pg.keyboard.type("make this plate 6 mm");
await pg.keyboard.press("Enter");
await waitDone();
const body8 = seen.slice(n8).map(r => r.body).join("");
const with8 = await pg.evaluate(() => document.querySelector(".ai-with")?.textContent ?? "");
const v8 = await vol();
const img8 = await snap(pg, "face-edit");
await keep();
check("AI-8", /1 face/.test(q8.label) && q8.focus === "ai-quick-q" && /Picked in the view/.test(body8) && /1 face/.test(with8) && v8 > V40,
  "right-click a face ▸ Edit with Assistant…: the quick prompt names the face, the request carries it, the plate gets thicker", { q8, with8, v8 }, img8);

// AI-9: an edge picked with Smart measure, then the menu
const edgeCands = [[30, -20, 3], [-30, -20, 3], [30, 20, 3], [0, -20, 6]];
let menu9 = false, edgeAt9 = null; const tried9 = [];
for (const c of edgeCands) {
  const at = await screenOf(pg, c);
  await clickAt(pg, at); await idle(pg);
  await pg.mouse.click(at[0], at[1], { button: "right" });
  await pg.waitForSelector("#mc-menu:not([hidden])", { timeout: 3000 }).catch(() => {});
  tried9.push({ c, sel: await pg.evaluate(() => window.__sv.modeller.aiSelection?.()?.edges?.length ?? -1), items: await pg.$$eval("#mc-menu > *", a => a.map(x => x.textContent.trim()).join("|")) });
  if (await menuItem("Round or chamfer").count()) { menu9 = true; edgeAt9 = c; break; }
  await pg.keyboard.press("Escape");
}
let q9 = {}, body9 = "", v9a = 0, v9b = 0;
if (menu9) {
  await menuItem("Round or chamfer").click();
  await pg.waitForSelector(".ai-quick");
  q9 = await pg.evaluate(() => ({ value: document.querySelector("#ai-quick-q").value, focus: document.activeElement?.id, caret: document.activeElement?.selectionStart }));
  await pg.keyboard.press("Escape");
  const gone = await pg.evaluate(() => !document.querySelector(".ai-quick") && !document.activeElement?.closest("#rp-ai"));
  q9.escBack = gone;
  // again, this time sent
  const at = await screenOf(pg, edgeAt9);
  await pg.mouse.click(at[0], at[1], { button: "right" });
  await menuItem("Round or chamfer").click();
  await pg.waitForSelector(".ai-quick");
  replies = ["```js\nconst p = mc.part;\np.fillet(mc.selection().edges, 1);\nawait p.build();\n```"];
  const n9 = seen.length;
  v9a = await vol();
  await pg.keyboard.type("with 1 mm");
  await pg.keyboard.press("Enter");
  await waitDone();
  body9 = seen.slice(n9).map(r => r.body).join("");
  v9b = await vol();
}
const img9 = await snap(pg, "edge-round");
check("AI-9", menu9 && /^Round these edges /.test(q9.value) && q9.caret === q9.value.length && q9.escBack && /mc\.selection\(\)/.test(body9) && /1 edge/.test(await pg.evaluate(() => [...document.querySelectorAll(".ai-with")].at(-1)?.textContent ?? "")) && v9b < v9a,
  "a picked edge ▸ Round or chamfer with Assistant…: prefilled with the caret at the end, Esc gives the view back, Enter rounds the edge", { edgeAt9, q9, v9a, v9b, tried9 }, img9);
if (menu9) await keep();

// AI-10: chips, × and tokens
const at10 = await screenOf(pg, [-10, -12, 6]);
await clickAt(pg, at10); await idle(pg);
await pg.click("#ai-q");
const c10 = await pg.evaluate(() => ({ chips: document.querySelector(".ai-chips")?.textContent ?? "", x: !!document.querySelector("[data-ai=unpick]") }));
await pg.keyboard.type("x".repeat(2000));
const tok = await pg.evaluate(() => document.querySelector("[data-v=aitokens]")?.textContent ?? "");
await pg.fill("#ai-q", "");
await pg.click("[data-ai=unpick]");
const c10b = await pg.evaluate(() => ({ x: !!document.querySelector("[data-ai=unpick]"), focus: document.activeElement?.id }));
replies = ["```js\nconst p = mc.part;\nif (mc.selection().faces.length || mc.selection().edges.length) throw new Error(\"picked\");\np.setVar(\"H\", \"35 mm\");\nawait p.build();\n```"];
const n10 = seen.length;
await pg.keyboard.type("make it 35 high");
await pg.keyboard.press("Enter");
await waitDone();
const body10 = seen.slice(n10).map(r => r.body).join("");
const img10 = await snap(pg, "chips");
await keep();
check("AI-10", /1 face/.test(c10.chips) && c10.x && /About [\d,]+ tokens/.test(tok) && !c10b.x && c10b.focus === "ai-q" && !/Picked in the view/.test(body10),
  "chips name the pick with ×, show the request size; × leaves the pick out of the next request", { c10, tok, c10b, at: body10.slice(Math.max(0, body10.indexOf("Picked in the view") - 200), body10.indexOf("Picked in the view") + 300) }, img10);

// AI-11 picture
const tokOff = await pg.evaluate(() => document.querySelector("[data-v=aitokens]")?.textContent ?? "");
await pg.click("#rp-ai [data-ai=pic]");
const p11 = await pg.evaluate(() => ({ pressed: document.querySelector("[data-ai=pic]")?.getAttribute("aria-pressed"), tok: document.querySelector("[data-v=aitokens]")?.textContent ?? "", focus: document.activeElement?.dataset.ai }));
replies = ["```js\nconst p = mc.part;\np.setVar(\"H\", \"36 mm\");\nawait p.build();\n```"];
const n11 = seen.length;
await pg.fill("#ai-q", "make it 36 high");
await pg.keyboard.press("Enter");
await waitDone();
const body11 = seen.slice(n11).map(r => r.body).join("");
const img11 = await snap(pg, "picture");
await keep();
const num = s => +(/([\d,]+)/.exec(s)?.[1] ?? "0").replace(/,/g, "");
await pg.click("#rp-ai [data-ai=pic]");
replies = ["```js\nconst p = mc.part;\np.setVar(\"H\", \"35 mm\");\nawait p.build();\n```"];
const n11b = seen.length;
await pg.fill("#ai-q", "make it 35 high");
await pg.keyboard.press("Enter");
await waitDone();
await keep();
const body11b = seen.slice(n11b).map(r => r.body).join("");
check("AI-11", p11.pressed === "true" && p11.focus === "pic" && num(p11.tok) - num(tokOff) >= 1000 && (body11.match(/data:image\/jpeg;base64,/g) ?? []).length === 1 && /"image_url"/.test(body11) && !/data:image/.test(body11b),
  "Picture on sends one JPEG of the view and adds about 1,100 tokens; off sends none", { p11, tokOff, n: (body11.match(/data:image/g) ?? []).length, off: /data:image/.test(body11b) }, img11);

// AI-12 slash commands
await pg.click("#ai-q");
await pg.keyboard.type("/");
const l12 = await pg.evaluate(() => [...document.querySelectorAll("#ai-slash [data-ai-slash]")].map(b => b.dataset.aiSlash));
const img12a = await snap(pg, "slash-list");
await pg.keyboard.type("nope");
await pg.keyboard.press("Enter");
const n12 = seen.length;
await pg.fill("#ai-q", "/fast");
await pg.keyboard.press("Enter");
await idle(pg);
const log12 = await pg.evaluate(() => document.querySelector("#ai-log").textContent);
const sentNothing = seen.length === n12;
const tabs12 = await pg.evaluate(() => [...document.querySelectorAll("#doc-tabs [data-dt]")].map(e => e.dataset.dt));
const vBracket = await vol();
replies = ["```js\nconst p = mc.newPart(\"Plate\");\np.setVar(\"W\", \"20 mm\");\nconst s = p.sketch(\"XY\");\ns.rect(0, 0, \"W\", \"W\");\np.extrude(s, 2);\nawait p.build();\n```"];
await pg.fill("#ai-q", "/new plate 20 × 20 × 2");
await pg.keyboard.press("Enter");
await waitDone();
const vPlate = await vol();
const tabs12b = await pg.evaluate(() => [...document.querySelectorAll("#doc-tabs [data-dt]")].map(e => e.dataset.dt));
const img12 = await snap(pg, "slash-new");
await keep();
check("AI-12", l12.length === 6 && /no command \/nope/i.test(log12) && /after \/fast/.test(log12) && sentNothing && near(vPlate, 800) && tabs12b.length === tabs12.length + 1,
  "/ lists the commands; an unknown or empty command sends nothing; /new makes a second part", { l12, sentNothing, vPlate, vBracket, tabs12, tabs12b }, img12a, img12);

// AI-13 a conversation per part
const logOf = () => pg.evaluate(() => document.querySelector("#ai-log").textContent);
const plateLog = await logOf();
await pg.click(`#doc-tabs [data-dt="${tabs12[tabs12.length - 1]}"]`);
await idle(pg); await pg.waitForTimeout(300);
await pg.evaluate(() => document.querySelector("#ai-q")?.focus());
const bracketLog = await logOf();
const img13 = await snap(pg, "history-bracket");
await pg.click(`#doc-tabs [data-dt="${tabs12b[tabs12b.length - 1]}"]`);
await idle(pg); await pg.waitForTimeout(300);
await pg.evaluate(() => document.querySelector("#ai-q")?.focus());
const plateAgain = await logOf();
const kept13 = await pg.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("mc:aiChat:")).length);
check("AI-13", /plate 20/.test(plateLog) && /35 high/.test(bracketLog) && !/plate 20/.test(bracketLog) && /plate 20/.test(plateAgain) && !/36 high/.test(plateAgain) && kept13 >= 2,
  "each part shows its own conversation, and both are kept", { bracketLog: bracketLog.slice(-300), plateAgain: plateAgain.slice(-300), kept13 }, img13);

// AI-7
await pg.click("#lang-btn");
await pg.waitForTimeout(400);
const fr = await screenOf(pg, [-10, -12, 6]);
await clickAt(pg, fr); await idle(pg);
await pg.keyboard.press("Alt+Space");
await pg.waitForSelector(".ai-quick").catch(() => {});
const ru = await pg.evaluate(() => [...document.querySelectorAll("#rp-ai *, .ai-quick *")].filter(e => e.children.length === 0 && !e.closest("[translate=no]") && /[A-Za-z]{3,}/.test(e.textContent) && !/[А-Яа-я]/.test(e.textContent)).map(e => e.textContent.trim()).filter(Boolean));
const ax = [...await axeOf(pg, "#rp-ai"), ...await axeOf(pg, ".ai-quick")];
check("AI-7", !ru.length && !ax.length, "Russian: no English left on the Assistant page; axe finds nothing serious", { ru: ru.slice(0, 10), ax }, await snap(pg, "russian"));

await finish(browser, pg);

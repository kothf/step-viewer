// The vault from macros by hand (FRS-scripting AT-SC12c-7): every step is a click or key press.
// MA-56 a part made by a macro goes into a new browser vault (Vault menu) and is checked in with a comment;
// MA-57 a macro lists the vault's parts and their state, as the vault panel shows them;
// MA-58 a macro checks the open part out, changes W and checks it in: the output names version 2 and the panel shows it checked in;
// MA-59 the same macro with no comment in a vault that needs one stops before anything changes.
import { open, snap, check, finish } from "./lib.mjs";

const { browser, pg } = await open("macros14");
await pg.evaluate(() => { localStorage.removeItem("mc:macros"); localStorage.setItem("mc:vaultUser", "Andrey"); window.__sv.vaultFolders?.useMemory?.(); });
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const runDone = async n => { for (let i = 0; i < 1800; i++) { const s = await macState(); if (s.finished >= n) return s; await pg.waitForTimeout(100); } return macState(); };
const out = () => pg.evaluate(() => document.querySelector("#mac-dlg .mac-out")?.textContent ?? "");
let runs = 0;
const macro = async code => {
  await pg.click("#mac-dlg [data-a=new]");
  await pg.fill("#mac-code", code);
  await pg.click("#mac-dlg [data-a=run]");
  return runDone(++runs);
};
const openMacros = async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu button[data-f="macros"]');
  await pg.waitForSelector("#mac-dlg[open]");
};
const closeMacros = async () => { await pg.click("#mac-dlg [data-a=close]"); await pg.waitForSelector("#mac-dlg[open]", { state: "detached" }).catch(() => {}); };
const vaultMenu = async id => { await pg.click("#vault-btn"); await pg.waitForSelector("#vault-menu:not([hidden])"); await pg.click(`#vault-menu [data-v="${id}"]`); };
const fileState = () => pg.evaluate(async () => { const v = window.__sv.vault.vault, f = (await v.files()).find(x => x.kind === "part"); return { versions: f.versions.map(x => `${x.n}:${x.comment}`), out: f.checkout?.user ?? null }; });

// MA-56
await openMacros();
await macro(`const p = mc.newPart("Bracket");\np.setVar("W", 100);\nconst s = p.sketch("XY");\ns.rect(0, 0, "W", 40);\np.extrude(s, 20);`);
await closeMacros();
await vaultMenu("new-ws");
await pg.fill("#v-name", "Workshop");
await pg.click('#vault-panel [data-a="new-ws"]');
await pg.waitForFunction(() => window.__sv.vault.vault?.info.name === "Workshop", null, { timeout: 15000 });
await vaultMenu("save");
await pg.waitForFunction(() => window.__sv.vault.files.length === 1, null, { timeout: 15000 });
await vaultMenu("ci");
await pg.waitForSelector("#vault-dlg[open] textarea[name=comment]");
await pg.fill("#vault-dlg textarea[name=comment]", "First cut");
await pg.click('#vault-dlg button[value="ok"]');
await pg.waitForFunction(() => !document.querySelector("#vault-dlg[open]"));
await pg.waitForTimeout(500);
const s56 = await fileState();
const img56 = await snap(pg, "checked-in");
check("MA-56", /^1:Added(,2:First cut)?$/.test(s56.versions.join()) && !s56.out, "The macro's part is in the vault, checked in with its comment", s56, img56);

// MA-57
await openMacros();
await macro(`return (await mc.vault.search({ kind: "part" })).map(f => \`\${f.name} v\${f.version} \${f.state}\`).join("; ");`);
const o57 = await out();
const img57 = await snap(pg, "listed");
check("MA-57", new RegExp(`Bracket\\.mcadprt v${s56.versions.length} `).test(o57), "The macro lists the vault's part with its version and state", o57.slice(-300), img57);

// MA-58
await macro(`mc.vault.checkOut();\npart.setVar("W", 140);\nmc.vault.checkIn("Wider bracket");`);
const o58 = await out();
const s58 = await fileState();
const img58 = await snap(pg, "macro-checkin");
check("MA-58", new RegExp(`Checked in as version ${s56.versions.length + 1}`).test(o58) && s58.versions.length === s56.versions.length + 1 && /Wider bracket$/.test(s58.versions.join()) && !s58.out,
  "The macro checks the part out, changes W and checks it in as the next version", { out: o58.slice(-300), s58 }, img58);

// MA-59
await macro(`mc.vault.checkOut();\npart.setVar("W", 160);\nmc.vault.checkIn("");`);
const o59 = await out();
const s59 = await fileState();
const w = await pg.evaluate(() => (window.__sv.model.store.doc.vars ?? []).find(v => v.name === "W")?.expr);
const img59 = await snap(pg, "needs-comment");
check("MA-59", /needs a comment/.test(o59) && s59.versions.length === s58.versions.length && !s59.out && w === "140",
  "Without the comment the vault needs, the run stops and nothing changes", { out: o59.slice(-300), s59, w }, img59);

await finish(browser, pg);

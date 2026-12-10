// CAD UX bug hunt: probes for the bug classes that kept coming back in MöbiusCAD's test rounds and exams
// (list and history: /mnt/project-files/tests/cad-ux-hunt.md). Everything here only reads the page or acts as a
// person does (real clicks and keys); window.__sv is only read.
import { idle } from "./lib.mjs";

/** Records every right-click: whether something took it (an app menu, or the app turning the browser's off). Runs last. */
export async function watchContextMenu(pg) {
  await pg.evaluate(() => {
    if (window.__uxCtx) return;
    window.__uxCtx = [];
    window.addEventListener("contextmenu", e => {
      const t = e.target instanceof Element ? e.target : null;
      window.__uxCtx.push({ prevented: e.defaultPrevented, editable: !!t?.closest("input, textarea, select, [contenteditable=''], [contenteditable=true]"),
        link: !!t?.closest("a[href]"), prose: !!t?.closest("[data-text-menu]"), at: describe(t) });
      function describe(el) {
        if (!el) return "?";
        const path = [];
        for (let e = el; e && e !== document.body && path.length < 4; e = e.parentElement) {
          path.unshift(`${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}${typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : ""}`);
          if (e.id) break;
        }
        return path.join(" > ");
      }
    });
  });
}

/**
 * Right-clicks the middle of every shown element matching `sels` (and a few spots inside big ones). The browser's own
 * menu must never come up over the app's chrome: either the app shows its menu or it turns the browser's off.
 * Text fields, links and marked prose (data-text-menu) keep the browser's menu (copy, paste, open link).
 */
export async function rightClickSweep(pg, sels) {
  await watchContextMenu(pg);
  const spots = await pg.evaluate(sels => {
    const out = [];
    for (const sel of sels) {
      for (const e of document.querySelectorAll(sel)) {
        const r = e.getBoundingClientRect();
        if (!e.offsetParent && getComputedStyle(e).position !== "fixed") continue;
        if (r.width < 4 || r.height < 4 || getComputedStyle(e).visibility === "hidden") continue;
        const pts = [[r.left + r.width / 2, r.top + r.height / 2]];
        if (r.height > 120) pts.push([r.left + r.width / 2, r.bottom - 12], [r.left + 12, r.top + 12]);
        for (const [x, y] of pts) {
          if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
          const hit = document.elementFromPoint(x, y);
          if (hit && (hit === e || e.contains(hit))) out.push({ sel, x, y });
        }
      }
    }
    return out;
  }, sels);
  const bad = [];
  for (const s of spots) {
    const n = await pg.evaluate(() => window.__uxCtx.length);
    await pg.mouse.move(s.x, s.y);
    await pg.mouse.click(s.x, s.y, { button: "right" });
    await pg.waitForTimeout(120);
    const rec = await pg.evaluate(n => window.__uxCtx[n], n);
    if (rec && !rec.prevented && !rec.editable && !rec.link && !rec.prose) bad.push(`${s.sel} → ${rec.at}`);
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
  }
  return { spots: spots.length, bad: [...new Set(bad)] };
}

/**
 * What a command leaves on screen: the mode, open panels, dialogs, menus and things drawn over the view.
 * Esc must bring all of it back to what it was before the command.
 */
export const transient = pg => pg.evaluate(() => {
  const shown = e => !!e && (e.offsetParent || getComputedStyle(e).position === "fixed") && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0;
  const count = sel => [...document.querySelectorAll(sel)].filter(shown).length;
  const sv = window.__sv;
  const m = sv.model?.mode?.();
  const app = document.getElementById("app").className.split(/\s+/).filter(c => ["sketching", "drawing", "asm", "model"].includes(c)).sort().join(" ");
  return {
    mode: m?.kind ?? "", app,
    panel: ["#mc-pm", "#asm-pm", "#sim-pm", "#motion"].filter(s => { const e = document.querySelector(s); return shown(e) && e.children.length > 0 && !e.classList.contains("idle"); }).join(","),
    dialogs: [...document.querySelectorAll("dialog[open]")].map(d => d.id || d.className).join(","),
    menus: count(".mc-menu:not([hidden]), [role=menu]:not([hidden]):not(#file-menu)"),
    overlays: count(".mc-callout, .mc-handle, .mc-vcall, .mc-boxtag, .mc-ival, .mod-box, .sk-input"),
    confirm: shown(document.querySelector("#mc-confirm")) || shown(document.querySelector("#asm-confirm")),
  };
});
export const sameState = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The part document as JSON, less what only the view keeps. */
export const partDoc = pg => pg.evaluate(() => {
  const st = window.__sv.model?.store;
  if (!st?.doc) return "";
  const d = { ...st.doc };
  delete d.views;
  return JSON.stringify(d);
});
export const undoSteps = pg => pg.evaluate(() => window.__sv.model?.store?.history(200).undo.length ?? -1);

/** Status bar hint while something waits for the person. */
export const hintText = pg => pg.evaluate(() => {
  const seen = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  // the status bar's hint, or a command's own prompt line (part #mc-status in the bar over the view)
  return ["#st-hint", "#mc-status", "#asm-status", "#sim-status"].map(s => document.querySelector(s)).filter(seen).map(e => e.textContent.trim()).filter(Boolean).join(" | ");
});

/** Toast texts now on screen. */
export const toasts = pg => pg.evaluate(() => [...document.querySelectorAll("#toasts .toast:not([data-ux-seen]) .msg")].map(e => e.textContent.trim()));
const markToasts = pg => pg.evaluate(() => document.querySelectorAll("#toasts .toast").forEach(e => e.dataset.uxSeen = "1"));

/** Enabled-looking bar buttons that are off but never say why (title, data-why or aria-description). */
export const silentDisabled = (pg, scope) => pg.evaluate(scope => [...document.querySelectorAll(`${scope} button:disabled, ${scope} [aria-disabled=true]`)]
  .filter(b => b.getClientRects().length && !(b.dataset.why || b.getAttribute("aria-description") || /\b(because|first|needs?|when|until|only)\b/i.test(b.title)))
  .map(b => (b.dataset.c || b.dataset.s || b.dataset.ac || b.textContent.trim()).slice(0, 40)), scope);

/**
 * Things written over the 3D view while nothing is going on: they hide geometry and take clicks (Andrey: no idle
 * banners; the prompt lives in the status bar). Small marks (nav cube, heads-up bar, axis tags) are fine.
 */
export const idleBanners = pg => pg.evaluate(() => {
  const vp = document.querySelector("#viewport");
  const c = vp?.querySelector("canvas");
  if (!c) return [];
  const cr = c.getBoundingClientRect();
  const out = [];
  for (const e of vp.querySelectorAll("*")) {
    if (e === c || e.closest("canvas")) continue;
    const st = getComputedStyle(e);
    if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0" || st.pointerEvents === "none") continue;
    const r = e.getBoundingClientRect();
    if (r.width * r.height < 1) continue;
    const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(" ").trim();
    if (own.length < 25) continue;
    // in the middle 60 % of the view and wider than a label
    const mid = r.right > cr.left + cr.width * 0.2 && r.left < cr.right - cr.width * 0.2 && r.bottom > cr.top + cr.height * 0.2 && r.top < cr.bottom - cr.height * 0.2;
    if (mid && r.width > 160) out.push(`${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}.${String(e.className).split(" ")[0]} "${own.slice(0, 60)}"`);
  }
  return out;
});

/** Filled selection boxes (part, study, flow, assembly panels) that offer no way to clear them. */
export const boxesWithoutClear = pg => pg.evaluate(() => {
  const out = [];
  for (const b of document.querySelectorAll(".pm-box, .sim-faces, [data-sbox]")) {
    if (!b.offsetParent) continue;
    const items = b.querySelectorAll("li, .pm-chip, .sim-chip, [data-item]").length;
    const text = b.textContent.trim();
    const filled = items > 0 || /\b(Face|Edge|Body|Sketch|Hole|Extrude|Plane)\w*\s?\d/.test(text);
    if (!filled) continue;
    const box = b.closest(".pm-boxw") ?? b.parentElement;
    if (!box?.querySelector(".pm-boxx, [data-boxx], .box-x, [aria-label^='Clear']")) out.push(text.slice(0, 50));
  }
  return out;
});

/** Runs one command button and checks the CAD command contract. Returns findings (strings) and what happened. */
export async function commandContract(pg, label, click, { doc = partDoc, undo = undoSteps, hint = true, pane = null } = {}) {
  const issues = [];
  const errs0 = pg.errors.length;
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(60);
  await markToasts(pg);
  const s0 = await transient(pg), d0 = await doc(pg), u0 = await undo(pg);
  const dl = []; const onDl = d => dl.push(d.suggestedFilename());
  let picker = 0; const onFc = fc => { picker++; fc.setFiles([]).catch(() => {}); };
  pg.on("download", onDl); pg.on("filechooser", onFc);
  try {
    await click();
  } catch (e) { issues.push(`could not run: ${String(e.message).split("\n")[0]}`); }
  await pg.waitForTimeout(500);
  await idle(pg).catch(() => {});
  const s1 = await transient(pg), d1 = await doc(pg), u1 = await undo(pg);
  const opened = !sameState(s0, s1);
  const said = await toasts(pg);
  // a command may take the user to a field of a panel that was already there (Fluid → the fluid list)
  const field = await pg.evaluate(() => { const a = document.activeElement; return !!a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && !!a.closest("#right, #left, aside, .side, #sim-tree, #mc-pm, #asm-pm, #sim-pm"); });
  let kind = opened ? "opens" : d1 !== d0 ? "action" : dl.length ? "download" : picker ? "file picker" : said.length ? "explains" : field ? "goes to a field" : "nothing";
  // a docked pane (a motion timeline) stays beside the model until its own ✕: not a command, so no Esc or Ctrl+Z rules
  if (pane && opened) {
    kind = "pane";
    await pane();
    await pg.waitForTimeout(300);
    if (!sameState(await transient(pg), s0)) issues.push("the pane's own close button did not close it");
    pg.off("download", onDl); pg.off("filechooser", onFc);
    return { label, kind, escs: 0, issues, notes: [] };
  }
  if (kind === "nothing") issues.push("nothing visible happened (a command opens something or says why it cannot)");
  // a command that cannot run now should say so before it is clicked (off with a reason), not after
  const notes = [];
  if (kind === "explains") notes.push(`only a message after the click: "${said[0].slice(0, 80)}" (better: the button is off and says why)`);
  if (opened && s1.panel) {
    // a command that waits for picks says what to do in the status bar, and its panel has the keyboard
    const h = await hintText(pg);
    if (hint && !h) issues.push("panel open but the status bar gives no hint");
    const focus = await pg.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? "body" : a.closest("#mc-pm, #asm-pm, #sim-pm, #viewport, dialog") ? "ok" : a.id || a.tagName; });
    if (focus !== "ok") issues.push(`the keyboard is not in the panel or the view (${focus})`);
    // Ctrl+Z inside a command steps the command, never the document's history
    if (u1 === u0) {
      await pg.mouse.move(5, 5);
      await pg.keyboard.press("Control+z");
      await pg.waitForTimeout(300);
      await idle(pg).catch(() => {});
      const u2 = await undo(pg);
      if (u2 < u1) {
        issues.push(`Ctrl+Z inside the command undid a document step (${u1} → ${u2})`);
        // put the document back for the next command
        for (let i = u2; i < u1; i++) { await pg.keyboard.press("Escape"); await pg.mouse.move(5, 5); await pg.keyboard.press("Control+y"); await pg.waitForTimeout(500); await idle(pg).catch(() => {}); }
      }
    }
  }
  let escs = 0, dead = 0;
  if (kind === "opens") {
    // Esc steps back one layer at a time (a tool, then the selection, then the command); none may do nothing
    for (; escs < 3; escs++) {
      const before = await transient(pg);
      if (sameState(before, s0)) break;
      const look = await panelLook(pg);
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(250);
      if (sameState(await transient(pg), before) && (await panelLook(pg)) === look) dead++;
    }
    await idle(pg).catch(() => {});
    const s2 = await transient(pg), d2 = await doc(pg), u2 = await undo(pg);
    if (!sameState(s2, s0)) issues.push(`Esc ×3 left: ${JSON.stringify(diff(s0, s2))}`);
    else if (dead) issues.push(`needed ${escs} Esc to get back, ${dead} of them did nothing visible`);
    if (d2 !== d0 || u2 !== u0) {
      issues.push(`Esc did not leave the document as it was (undo steps ${u0} → ${u2})`);
      while ((await undo(pg)) < u0 && (await pg.evaluate(() => window.__sv.model?.store?.history(200).redo.length ?? 0))) { await pg.mouse.move(5, 5); await pg.keyboard.press("Control+y"); await pg.waitForTimeout(400); await idle(pg).catch(() => {}); }
      while ((await undo(pg)) > u0) { await pg.keyboard.press("Control+z"); await pg.waitForTimeout(400); await idle(pg).catch(() => {}); }
    }
  } else if (kind === "action") {
    // a one-shot command changes the document as one undo step that Ctrl+Z takes back
    if (u1 !== u0 + 1) issues.push(`changed the document with ${u1 - u0} undo steps`);
    await pg.mouse.move(5, 5);
    await pg.keyboard.press("Control+z");
    await pg.waitForTimeout(500); await idle(pg).catch(() => {});
    if ((await doc(pg)) !== d0) issues.push("Ctrl+Z did not take the command back");
  }
  pg.off("download", onDl); pg.off("filechooser", onFc);
  const errs = pg.errors.slice(errs0);
  if (errs.length) issues.push(`page errors: ${errs.slice(0, 2).join(" | ").slice(0, 200)}`);
  return { label, kind, escs, issues, notes };
}
/** The open panel's text and the view's overlays, to tell whether an Esc changed anything. */
const panelLook = pg => pg.evaluate(() => ["#mc-pm", "#asm-pm", "#sim-pm", "#mc-status"].map(s => document.querySelector(s)?.textContent ?? "").join("|") + (window.__sv.model?.editor?.()?.tool ?? ""));
function diff(a, b) { const o = {}; for (const k of Object.keys(b)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) o[k] = [a[k], b[k]]; return o; }

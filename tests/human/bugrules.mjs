// The bugs list (Andrey 2026-12-25): every fault found in one command is a rule here, and samefaults.mjs checks every
// rule on every command. A new fault = a new row: what must hold, where it was first seen, and a test that says what is
// wrong ("" = fine). r = { id, label, s (what was selected), a (just opened), b (✓ pressed at once), made, none }.
const PICK = /^(Pick|Click|Select|For a|For the)\b/, READY = /^Set the values/;
const words = t => new Set((t.toLowerCase().match(/[a-z]{4,}/g) ?? []).map(w => w.replace(/s$/, "")));
const alike = (x, y) => { const a = words(x), b = words(y); let n = 0; for (const w of a) if (b.has(w)) n++; return n / Math.max(1, Math.min(a.size, b.size)); };
const lone = t => t.replace(/^⚠\s*/, "");
// BR-15 (samefaults.mjs) and BR-18 (samepoint.mjs) need steps of their own and are checked there.
export const RULES = [
  ["BR-1", "One instruction at a time: the panel does not ask for the same pick twice", "Hole", ({ a }) => { const st = a.step[0]; if (!st || !PICK.test(st)) return ""; const p = a.paras.find(x => x !== st && PICK.test(x) && alike(x, st) > 0.5); return p ? `"${st}" and "${p}"` : ""; }],
  ["BR-2", "✓ with something missing says it once, in the panel, and stays", "Hole", ({ a, b, made }) => !b || made || b.mode === "none" ? "" : !b.err.length ? `no reason in the panel (${b.toasts.join("; ") || "nothing said"})` : b.toasts.some(x => !a.toasts.includes(x) && alike(x, b.err[0]) > 0.5) ? `also as a message: ${b.toasts.at(-1)}` : ""],
  ["BR-3", "The panel never says that the view shows the result beside an error", "Mirror", ({ a, b }) => [a, b].some(x => x?.err.length && READY.test(x.step[0] ?? "")) ? "Set the values… beside an error" : ""],
  ["BR-4", "A command just opened shows no error", "Fillet", ({ s, a }) => s === "face" || s === "edge" ? "" : a.err.map(lone).join("; ")],
  ["BR-5", "A selected sketch is used, or the command says why not", "Hole", ({ s, a, sel }) => (s === "circle" || s === "points") && a.takesSketch && !a.uses.includes(sel) && !a.toasts.length ? "left out without a word" : ""],
  ["BR-6", "Standard planes stand in the view only while a click on one means something", "Hole", ({ id, a }) => a.planes && id !== "plane" && id !== "hole" && !/plane/i.test(`${a.step[0]} ${a.focusText}`) ? "planes in the view" : ""],
  ["BR-7", "✕ leaves the document as it was", "Hole", ({ dirty }) => dirty ? "something stayed" : ""],
  ["BR-8", "No −0 in a value", "Hole", ({ a, b }) => a.zero || b?.zero ? "−0" : ""],
  ["BR-9", "The sketch a feature is made from is listed under it", "Hole", ({ loose }) => loose?.length ? `not nested: ${loose.join(", ")}` : ""],
  ["BR-10", "One Undo takes the whole command back", "Hole", ({ made, undone }) => made && undone === false ? "more than one step" : ""],
  ["BR-11", "What was selected before the command is taken when the command asks for such a thing", "Rib", ({ s, a, b, none, made }) => (s === "edge" || s === "face") && !made && b && none && !/\b(round|corner|members?)\b/.test(a.step[0] ?? "") && a.step[0] === none.a.step[0] && a.text === none.a.text && new RegExp(`\\b${s}s?\\b`, "i").test(a.step[0] ?? "") ? `a selected ${s} is not taken (${a.step[0]})` : ""],
  ["BR-12", "A sketch that cannot serve the command is not taken by itself", "Extrude", ({ s, a }) => (s === "none" || s === "face" || s === "edge") && a.err.some(x => /sketch|curve/i.test(x)) ? a.err.map(lone).join("; ") : ""],
  ["BR-13", "The same thing is asked for in the same words before and after ✓", "Dome", ({ a, b, made }) => !made && b?.err.length && PICK.test(a.step[0] ?? "") && PICK.test(lone(b.err[0])) && alike(a.step[0], b.err[0]) < 0.3 ? `"${a.step[0]}" then "${lone(b.err[0])}"` : ""],
  ["BR-14", "The step line speaks of the box that has the focus, not of another one", "Mirror", ({ a, s }) => { const f = a.focusText, st = a.step[0] ?? ""; if (s !== "none" || !f || !PICK.test(st)) return ""; const plane = /\bplane\b/i.test(st), box = /plane/i.test(f); return plane && !box ? `"${st}" while the click goes to "${f.slice(0, 40)}"` : ""; }],
  ["BR-16", "The status bar says what a click does in the open command, not what it does without one", "Fixed support", ({ id, label, a }) => a.mode !== "none" && !/^Drawing/.test(label) && !/interfere/.test(id) && /^Smart measure/.test(a.hint ?? "") ? "the status bar still talks of Smart measure" : ""],
  ["BR-17", "After ✓ the reason stands alone: the step line does not ask for the same pick under it", "Mirror", ({ b, made }) => !made && b?.err.length && b.step[0] && PICK.test(lone(b.err[0])) && PICK.test(b.step[0]) ? `"${lone(b.err[0])}" over "${b.step[0]}"` : ""],
  ["BR-19", "Every field that holds a number has the up and down arrows (src/numStep.ts)", "Circular pattern", ({ a }) => a.plain?.length ? `no arrows on ${a.plain.join(", ")}` : ""],
];

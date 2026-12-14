// What the assistant sends to the model and how it reads the answer (docs/FRS-ai.md, AI1). Pure.
import type { PartDoc, GlobalVar } from "../model/types";
import type { ChatMessage } from "./providers";

/** Tries after the first: the model sees the error and writes the script again (FR-AI-011). */
export const MAX_REPAIRS = 3;
/** Seconds one script may run, not counting kernel builds (NFR-AI-003). */
export const AI_LIMIT_S = 10;

export interface PartFacts {
  name: string;
  features: { name: string; type: string }[];
  vars: { name: string; expr: string }[];
  /** Box of the built part, mm. */
  box?: [number, number, number] | null;
  volume?: number | null;
}

/** The facts of a part the model may use: names, variables, size. Never the file itself. */
export function partFacts(doc: PartDoc, box?: [number, number, number] | null, volume?: number | null): PartFacts {
  return {
    name: doc.name,
    features: doc.features.map((f) => ({ name: f.name, type: f.type })),
    vars: (doc.vars ?? []).map((v) => ({ name: v.name, expr: v.expr })),
    box: box ?? null,
    volume: volume ?? null,
  };
}

const RULES = `You write macros for the CAD app MöbiusCAD. A macro is JavaScript that runs in a sandbox with these globals:
mc (the API below), part (the open part or null), log(...values). There is no network, no import, no DOM, no timers.

Rules:
- Answer with one JavaScript code block (\`\`\`js … \`\`\`) and at most two short sentences before it. Nothing after it.
- When the user only asks a question and wants nothing changed, answer in words only (at most five short sentences) with no code block.
- When a remark is about a place on the model, put the place in square brackets right after it: a feature by its name [Fillet1],
  a mark the user drew by its number [#2], a face by its name [face:<name>]. Use only names from the facts and marks.
- Numbers are millimetres and degrees.
- Start with: const p = mc.part ?? mc.newPart("<a short name>");  When the user asks for a new part and one is open, use mc.newPart.
- Make every main size a global variable with p.setVar("Name", "40 mm") (angles "30 deg", counts as plain numbers with kind "number"),
  then write sizes as text expressions that use them, such as "W / 2" or "T + 2". Short names: W, L, H, T, D, R, N.
- Variables drive sizes (rect width and height, circle radius, extrude depth). Sketch centres are fixed numbers once placed,
  so centre sketches on the origin or on a face where a size change keeps them right.
- Sketch outlines must be closed for extrude and cut. Holes: circles in a sketch on a face, then p.cut(sketch).
- Fillets and chamfers come last.
- End with: const b = await p.build(); and log the volume. If b.ok is false the script failed.
- When the part is open and the user asks for a change, keep what is there and change or add only what is asked.
- Never use mc.ask or part.insert: nobody can answer questions during an assistant run. Picked faces and edges come from mc.selection().
- A picture of the view may come with the request: use it to see what the user means; sizes still come from the facts and variables.`;

/** The system message: rules, the API declarations, the open part's facts. */
export function systemPrompt(declarations: string, part: PartFacts | null): string {
  const facts = part
    ? `\n\nThe open part:\n${JSON.stringify(part)}`
    : "\n\nNo part is open.";
  return `${RULES}\n\nThe API (TypeScript declarations):\n\`\`\`ts\n${declarations}\n\`\`\`${facts}`;
}

/** The JavaScript in the model's answer: the last fenced block (js/javascript/ts or none), else the whole answer when it looks like code. */
export function extractScript(answer: string): string {
  const blocks = [...answer.matchAll(/```[ \t]*([A-Za-z]*)[^\n]*\n([\s\S]*?)```/g)];
  const code = blocks.filter((b) => !b[1] || /^(js|javascript|ts|typescript|mjs)$/i.test(b[1]));
  if (code.length) return code[code.length - 1][2].trim();
  const t = answer.trim();
  return /\b(mc|part|p)\.[a-zA-Z]+\(/.test(t) ? t : "";
}

/** The words before the code, for the conversation card. */
export function answerNote(answer: string): string {
  const i = answer.indexOf("```");
  return (i < 0 ? "" : answer.slice(0, i)).trim().slice(0, 400);
}

export interface Failure {
  error: string;
  line?: number;
  /** Features that failed to build, by name, with the kernel's message. */
  failed?: { feature: string; message: string }[];
}

/** What a repair try says to the model: its own script, what went wrong and where (FR-AI-011). */
export function repairMessage(script: string, f: Failure): string {
  const lines = script.split("\n");
  const at = f.line && f.line >= 1 && f.line <= lines.length ? `\nLine ${f.line}: ${lines[f.line - 1].trim()}` : "";
  const failed = f.failed?.length ? `\nFeatures that failed to build:\n${f.failed.map((x) => `- ${x.feature}: ${x.message}`).join("\n")}` : "";
  return `The script failed: ${f.error}${at}${failed}\nWrite the whole script again, fixed. Same rules.`;
}

/** Which model a request goes to: Reasoning for a new part or a long request, Fast for a short edit (FR-AI-004). */
export function pickModel(text: string, partOpen: boolean, force?: "fast" | "reasoning"): "fast" | "reasoning" {
  if (force) return force;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (!partOpen) return "reasoning";
  if (/\b(new part|make a|create a|design)\b/i.test(text)) return "reasoning";
  return words < 12 ? "fast" : "reasoning";
}

/** The undo step's name: "AI: " and the first words of the request. */
export function stepLabel(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  const short = t.length > 40 ? t.slice(0, 40).replace(/\s+\S*$/, "") + "…" : t;
  return `AI: ${short}`;
}

/** Variables the run added or changed: what the Parameters card shows (FR-AI-014). */
export function varChanges(before: GlobalVar[] | undefined, after: GlobalVar[] | undefined): GlobalVar[] {
  const old = new Map((before ?? []).map((v) => [v.name, v.expr]));
  return (after ?? []).filter((v) => old.get(v.name) !== v.expr);
}

/** Messages of one request: earlier turns of the conversation, then the new text. */
/** Tokens a picture of the view counts for in the estimate (providers charge about this for a 1024 px picture). */
export const PICTURE_TOKENS = 1100;
/** Longest side of the picture sent, px. */
export const PICTURE_SIDE = 1024;

/** Messages of one request: earlier turns (text only), then the new text with the view picture and the
 *  pictures dropped on faces (AIV7). */
export function turnMessages(history: ChatMessage[], text: string, image?: string | null, images?: string[]): ChatMessage[] {
  const old = history.slice(-8).map(({ role, content }) => ({ role, content }));
  const last: ChatMessage = { role: "user", content: text };
  if (image) last.image = image;
  if (images?.length) last.images = images;
  return [...old, last];
}

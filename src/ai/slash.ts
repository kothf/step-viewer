// Slash commands of the assistant's composer (docs/FRS-ai.md AI2b, FR-AI-016). Pure.

export interface SlashCmd {
  name: string;
  /** The command takes the request after it. */
  args: boolean;
  /** What it does, English (the panel translates). */
  help: string;
}

export const SLASH: SlashCmd[] = [
  { name: "new", args: true, help: "Make a new part, even with one open" },
  { name: "fast", args: true, help: "Send with the Fast model" },
  { name: "deep", args: true, help: "Send with the Reasoning model" },
  { name: "picture", args: false, help: "Send a picture of the view, or stop sending it" },
  { name: "clear", args: false, help: "Start over: forget this part's conversation" },
  { name: "help", args: false, help: "List these commands" },
];

export type Slash =
  | { cmd: SlashCmd; rest: string }
  | { unknown: string }
  | { missing: SlashCmd }
  | null;

/** The command a request starts with: null = plain text (no "/" first, or "//" = a slash typed on purpose). */
export function parseSlash(text: string): Slash {
  const m = /^\/([A-Za-z]+)(?:\s+([\s\S]*))?$/.exec(text.trim());
  if (!m) return null;
  const cmd = SLASH.find(c => c.name === m[1].toLowerCase());
  if (!cmd) return { unknown: m[1] };
  const rest = (m[2] ?? "").trim();
  if (cmd.args && !rest) return { missing: cmd };
  return { cmd, rest: cmd.args ? rest : "" };
}

/** Commands to suggest while the composer holds "/" and the start of a name, nothing after it. */
export function slashMatches(draft: string): SlashCmd[] {
  const m = /^\/([A-Za-z]*)$/.exec(draft);
  if (!m) return [];
  const p = m[1].toLowerCase();
  return SLASH.filter(c => c.name.startsWith(p));
}

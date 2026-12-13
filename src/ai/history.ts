// The assistant's conversation per document (docs/FRS-ai.md AI2b, FR-AI-017): kept in this browser only, by the
// part's id, so reopening a part brings its conversation back. Size-capped; pictures are never kept. Pure but for
// the storage given to it.
import type { ChatMessage } from "./providers";
import type { Pick } from "./pick";

export interface SavedCard { who: "you" | "ai"; text: string; pick?: Pick }
export interface SavedChat { cards: SavedCard[]; history: ChatMessage[]; script: string; at: number }

export const CHAT_PREFIX = "mc:aiChat:";
export const CHAT_INDEX = "mc:aiChats";
/** Parts whose conversations are kept; the oldest goes first. */
export const MAX_CHATS = 20;
export const MAX_CARDS = 40;
/** Characters of model messages kept per part. */
export const MAX_CHARS = 60_000;

type Store = Pick2<Storage, "getItem" | "setItem" | "removeItem">;
type Pick2<T, K extends keyof T> = { [P in K]: T[P] };

/** Messages without pictures, the newest that fit in MAX_CHARS, starting with a user message. */
export function trimChat(c: SavedChat): SavedChat {
  const cards = c.cards.slice(-MAX_CARDS);
  const hist: ChatMessage[] = [];
  let n = 0;
  for (let i = c.history.length - 1; i >= 0; i--) {
    const { role, content } = c.history[i];
    n += content.length;
    if (n > MAX_CHARS) break;
    hist.unshift({ role, content });
  }
  while (hist.length && hist[0].role !== "user") hist.shift();
  return { cards, history: hist, script: c.script.slice(0, MAX_CHARS), at: c.at };
}

function index(s: Store): string[] {
  try { const d = JSON.parse(s.getItem(CHAT_INDEX) ?? "[]"); return Array.isArray(d) ? d.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
}

export function saveChat(s: Store, id: string, c: SavedChat) {
  if (!id) return;
  try {
    if (!c.cards.length && !c.history.length) { dropChat(s, id); return; }
    s.setItem(CHAT_PREFIX + id, JSON.stringify(trimChat(c)));
    const ids = [...index(s).filter(x => x !== id), id];
    while (ids.length > MAX_CHATS) s.removeItem(CHAT_PREFIX + ids.shift()!);
    s.setItem(CHAT_INDEX, JSON.stringify(ids));
  } catch { /* full or private mode: the conversation lives until the page closes */ }
}

export function loadChat(s: Store, id: string): SavedChat | null {
  if (!id) return null;
  try {
    const d = JSON.parse(s.getItem(CHAT_PREFIX + id) ?? "null") as SavedChat | null;
    if (!d || !Array.isArray(d.cards) || !Array.isArray(d.history)) return null;
    return {
      cards: d.cards.filter(k => (k.who === "you" || k.who === "ai") && typeof k.text === "string"),
      history: d.history.filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string").map(m => ({ role: m.role, content: m.content })),
      script: typeof d.script === "string" ? d.script : "",
      at: +d.at || 0,
    };
  } catch { return null; }
}

export function dropChat(s: Store, id: string) {
  try { s.removeItem(CHAT_PREFIX + id); s.setItem(CHAT_INDEX, JSON.stringify(index(s).filter(x => x !== id))); } catch { /* ignore */ }
}

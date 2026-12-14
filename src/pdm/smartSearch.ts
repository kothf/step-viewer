// Vault smart search on the page (FRS-ai AI11, FR-AI-090..093): the reader's context from an open vault, the
// chips' shown words and the search a sentence makes. Shared by the vault panel and the vault explorer.

import { t, tAs, withLang } from "../i18n";
import { MATERIAL_RU } from "../tools/materials";
import { chipLabel, contextFrom, parseVaultQuery, queryOf, withoutChip, type QueryChip, type VaultContext } from "../ai/vaultQuery";
import { WIP } from "./workflow";
import type { FileRec, SearchQuery, Vault } from "./vault";

/** A state's shown name ("Work in progress" shows as "Draft"). */
const shownState = (s: string) => (s === WIP ? tAs("Draft", "Draft (lifecycle state)") : t(s));

/** The names a state or card field may be called by: English, shown, Russian. */
function aliases(name: string): string[] {
  const en = name === WIP ? ["Draft", name] : [name];
  const ru = withLang("ru", () => (name === WIP ? tAs("Draft", "Draft (lifecycle state)") : t(name)));
  return [...new Set([...en, shownState(name), ru])];
}

/** The reader's context: the vault's states and card fields, the values its files carry, now and who is asking. */
export function smartContext(v: Vault, files: readonly FileRec[], now = new Date()): VaultContext {
  return contextFrom(files.map(f => ({ kind: f.kind, state: f.state, card: f.card })), {
    now, user: v.user,
    states: v.workflow.states.map(s => s.name),
    fields: v.cardFields("*").map(f => f.name),
    alias: aliases,
    valueAlias: (field, value) => (field === "Material" && MATERIAL_RU[value] ? [MATERIAL_RU[value]] : []),
  });
}

const localDate = (ymd: string) => new Date(`${ymd}T00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** A chip's words in the UI's language. */
export const chipText = (c: QueryChip) => chipLabel(c, t, shownState, localDate);

/** A sentence read into chips; null when it holds no condition at all (stop words only). */
export function readSentence(text: string, ctx: VaultContext): QueryChip[] | null {
  const chips = parseVaultQuery(text, ctx);
  return chips.length ? chips : null;
}

/** The search of the chips, or a plain text search when the sentence was only loose words (as before AI11). */
export function searchOf(text: string, chips: QueryChip[] | null): SearchQuery {
  if (!chips || chips.every(c => c.t === "word")) return { text };
  return queryOf(chips);
}

/** With nothing found: for each chip, how many files the search finds without it (FR-AI-091). */
export async function relaxCounts(v: Vault, chips: QueryChip[]): Promise<{ key: string; label: string; n: number }[]> {
  if (chips.length < 2) return [];
  const out: { key: string; label: string; n: number }[] = [];
  for (const c of chips) {
    const n = (await v.search(queryOf(withoutChip(chips, c.key)))).length;
    if (n) out.push({ key: c.key, label: chipText(c), n });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, 3);
}

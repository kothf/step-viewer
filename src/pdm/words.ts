// Word forms for vault search (FRS-ai FR-AI-090): a word matches its plural and its Russian case forms by a rough
// stem. Pure; shared by the vault's search and the smart search reader (src/ai/vaultQuery.ts).

/** Lower case, ё as е. */
export const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е");

// Longest first, so "ами" goes before "и".
const RU_END = ["иями", "ями", "ами", "ого", "его", "ому", "ему", "ыми", "ими", "иях", "ях", "ах", "ых", "их", "ий", "ый", "ой", "ая", "яя", "ое", "ее", "ия", "ья", "ие", "ье", "ов", "ев", "ей", "ам", "ям", "ом", "ем", "ую", "юю", "ию", "а", "я", "ы", "и", "у", "ю", "е", "о", "ь", "й"];

/** A rough stem: Russian case endings and English plurals off, at least 3 letters kept. */
export function stem(word: string): string {
  const w = norm(word);
  if (/[а-я]/.test(w)) {
    for (const e of RU_END) if (w.endsWith(e) && w.length - e.length >= 3) return w.slice(0, -e.length);
    return w;
  }
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** The words of a text (letters and digits). */
export const wordsOf = (text: string) => norm(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Whether `text` holds `word` in any form: as typed anywhere, or a word of the text with the same stem or starting with it. */
export function hasWord(text: string | undefined, word: string): boolean {
  const n = norm(word.trim());
  if (!n) return true;
  const t = norm(text ?? "");
  if (t.includes(n)) return true;
  const s = stem(n);
  if (s.length < 3) return false;
  return wordsOf(t).some(x => x.startsWith(s) || stem(x) === s);
}

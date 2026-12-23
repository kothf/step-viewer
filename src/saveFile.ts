// What a failed save says (file safety list S rows); the write itself is in writeHandle.ts.
import { t } from "./i18n";
import { chooseModal } from "./ui";
import { changedSince } from "./writeHandle";
export { writeHandle } from "./writeHandle";

/**
 * Before a save in place: when another program changed the file since it was opened or saved here, asks whether to
 * write over it. "write" = go on, "as" = save under another name instead, null = keep both as they are.
 */
export async function overwriteAsk(handle: object, name: string): Promise<"write" | "as" | null> {
  if (!(await changedSince(handle))) return "write";
  const c = await chooseModal(t("File changed by another program"),
    t("{name} was changed by another program after MöbiusCAD opened or saved it. Saving now replaces those changes.", { name }),
    [{ key: "as", label: t("Save as…") }, { key: "write", label: t("Replace the file") }]);
  return c === "write" || c === "as" ? c : null;
}

/** Errors that mean the disk (or the browser's storage) is full. */
export function isFullError(err: unknown): boolean {
  const e = err as { name?: string; message?: string; code?: number } | null;
  return e?.name === "QuotaExceededError" || e?.code === 22 || /no space|disk full|ENOSPC|quota/i.test(e?.message ?? "");
}

/**
 * What a failed save says, in the person's words: what went wrong when it is known, and always that the file on disk
 * was left as it was (the write goes to a copy first). `known` = messages the app made itself (vault, folders), shown as they are.
 */
export function saveFailText(err: unknown, name: string, known = false): string {
  const e = err as { name?: string; message?: string } | null;
  if (isFullError(err)) return t("Not enough space to save {name}. The file on disk was not changed. Free some space or save it somewhere else.", { name });
  if (e?.name === "NotAllowedError" || e?.name === "SecurityError" || /permission|EACCES|EPERM|read-only/i.test(e?.message ?? ""))
    return t("MöbiusCAD may not write to {name}. The file on disk was not changed. Save it somewhere else.", { name });
  if (known && e?.message) return t("Could not save: {err}", { err: t(e.message) });
  return t("Could not save {name}: the file could not be written. The file on disk was not changed. Try again, or save it somewhere else.", { name });
}

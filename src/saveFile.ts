// Writing a document to a file the person chose (FR-STO-001, file safety list S rows). The browser writes into a
// temporary copy and puts it in place only on close(), so a write that fails leaves the old file as it was; abort()
// throws the half-written copy away at once instead of leaving it to the browser.
import { t } from "./i18n";

type Writable = { write(data: BlobPart): Promise<void>; close(): Promise<void>; abort?(reason?: unknown): Promise<void> };
type WritableHandle = { createWritable(): Promise<Writable> };

/** Writes `data` into a file handle; on any failure the half-written copy is dropped and the error passed on. */
export async function writeHandle(handle: FileSystemFileHandle | WritableHandle, data: BlobPart): Promise<void> {
  const out = await (handle as unknown as WritableHandle).createWritable();
  try {
    await out.write(data);
    await out.close();
  } catch (err) {
    try { await out.abort?.(err); } catch { /* already closed or gone */ }
    throw err;
  }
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

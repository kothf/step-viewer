// Writing into a file the person chose (FR-STO-001). The browser writes into a temporary copy and puts it in place
// only on close(), so a write that fails leaves the old file as it was; abort() throws the half-written copy away at
// once instead of leaving it to the browser. No UI imports here: the assembly reference code (and its node tests) use it.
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
  try { seen.set(handle, await modifiedOf(handle)); } catch { /* the file's time cannot be read: no check next time */ }
}

// The time a file was last read or written through its handle, so a save in place can tell when another program
// changed the file meanwhile (desktop test E10: the app wrote over it without a word).
const seen = new WeakMap<object, number>();
/** Notes the file's modification time as read (a file opened from its handle). */
export function noteModified(handle: object, at: number) { if (at) seen.set(handle, at); }
async function modifiedOf(handle: object): Promise<number> {
  const own = (handle as { modified?: () => Promise<number> }).modified;
  if (own) return own.call(handle);
  return (await (handle as FileSystemFileHandle).getFile()).lastModified;
}
/** True when the file behind the handle changed since this app last read or wrote it. */
export async function changedSince(handle: object): Promise<boolean> {
  const at = seen.get(handle);
  if (at === undefined) return false;
  try { return (await modifiedOf(handle)) !== at; } catch { return false; }
}

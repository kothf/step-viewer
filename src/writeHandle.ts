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
}

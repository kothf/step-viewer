// A save in place notices a file another program changed after it was opened or saved here (desktop test E10).
import { test } from "node:test";
import assert from "node:assert/strict";
import { changedSince, noteModified, writeHandle } from "../../src/writeHandle";

function fakeFile() {
  let at = 1000, bytes = new Uint8Array();
  const h = {
    async modified() { return at; },
    async createWritable() { const parts: Uint8Array[] = []; return { async write(d: Uint8Array) { parts.push(d); }, async close() { bytes = parts[0] ?? new Uint8Array(); at += 10; } }; },
  };
  return { h, touch: () => { at += 5; }, get bytes() { return bytes; } };
}

test("a file never read or written here is not checked", async () => {
  const f = fakeFile();
  assert.equal(await changedSince(f.h), false);
});

test("opened, then changed elsewhere: changed; after our own save: not", async () => {
  const f = fakeFile();
  noteModified(f.h, 1000);
  assert.equal(await changedSince(f.h), false);
  f.touch();
  assert.equal(await changedSince(f.h), true);
  await writeHandle(f.h as never, new Uint8Array([1]) as never);
  assert.equal(await changedSince(f.h), false, "our own write is the new known time");
  f.touch();
  assert.equal(await changedSince(f.h), true);
});

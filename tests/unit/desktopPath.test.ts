// Desktop app paths on Linux, macOS and Windows (FR-DWM-012).
import { test } from "node:test";
import assert from "node:assert/strict";
import { baseOf, dirOf, joinPath } from "../../src/desktopPath";

test("paths with slashes", () => {
  assert.equal(dirOf("/home/a/part.step"), "/home/a");
  assert.equal(dirOf("/part.step"), "/");
  assert.equal(baseOf("/home/a/part.step"), "part.step");
  assert.equal(joinPath("/home/a", "b.step"), "/home/a/b.step");
  assert.equal(joinPath("/", "b.step"), "/b.step");
});

test("Windows paths", () => {
  assert.equal(dirOf("C:\\Users\\a\\part.step"), "C:\\Users\\a");
  assert.equal(dirOf("C:\\part.step"), "C:\\");
  assert.equal(baseOf("C:\\Users\\a\\part.step"), "part.step");
  assert.equal(joinPath("C:\\Users\\a", "b.step"), "C:\\Users\\a\\b.step");
  assert.equal(joinPath("C:\\", "b.step"), "C:\\b.step");
  assert.equal(dirOf("\\\\server\\share\\x\\p.step"), "\\\\server\\share\\x");
  assert.equal(baseOf("D:/mixed\\dir/p.step"), "p.step");
});

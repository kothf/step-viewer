import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

// taken at run time: esbuild cannot be bundled into the test
const { transformSync } = createRequire(join(process.cwd(), "package.json"))("esbuild") as typeof import("esbuild");

// The Linux app stood dead at its first start (1.1064.0, 1.1065.0): the page was drawn, its script never went on after an
// `await` at the top level of a module. esbuild refuses such a module when asked for a plain script.
test("no module waits at its top level", () => {
  const files = (readdirSync("src", { recursive: true }) as string[]).filter(f => /\.ts$/.test(f) && !/\.d\.ts$/.test(f));
  assert.ok(files.length > 100);
  const waits = files.filter(f => {
    const code = readFileSync(join("src", f), "utf8");
    if (!/\bawait\b/.test(code)) return false;
    try { transformSync(code, { loader: "ts", format: "iife", supported: { "import-meta": true }, logLevel: "silent" }); return false; }
    catch (e) { assert.match(String(e), /Top-level await/, f); return true; }
  });
  assert.deepEqual(waits, []);
});

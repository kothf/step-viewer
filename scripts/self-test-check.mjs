// Reads the desktop app's self-test answers (`mobiuscad --self-test <file>`, src/selfTest.ts), prints them and
// fails when a check failed. `soft` = check ids (comma separated, e.g. "ST-4,ST-9") only reported, for runners
// without a GPU or with slow disks.
//   node scripts/self-test-check.mjs <self-test.json> [soft]
import { existsSync, readFileSync } from "node:fs";

const [file, soft = ""] = process.argv.slice(2);
if (!file || !existsSync(file)) {
  console.error(`::error::no self-test answers in ${file}: the app did not finish its self-test`);
  process.exit(1);
}
const r = JSON.parse(readFileSync(file, "utf8"));
const loose = new Set(soft.split(",").map(s => s.trim()).filter(Boolean));
console.log(`MöbiusCAD ${r.version} on ${r.os} ${r.arch}${r.error ? `: ${r.error}` : ""}`);
let bad = r.error ? 1 : 0;
for (const c of r.checks ?? []) {
  const id = c.id.split(" ")[0], mark = c.ok ? "ok  " : loose.has(id) ? "warn" : "FAIL";
  console.log(`${mark} ${c.id} (${c.ms} ms): ${c.detail}`);
  if (!c.ok && !loose.has(id)) bad++;
}
if (!(r.checks ?? []).length) bad++;
if (bad) { console.error(`::error::${bad} self-test check(s) failed`); process.exit(1); }

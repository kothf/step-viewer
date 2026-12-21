// References stress test, node half (docs: /mnt/project-files/tests/references-tests.md, rows R-P*):
// 24 reference-heavy parts (tests/fixtures/refs/parts.mjs) are built from their macros, then every size is changed
// in the built part as the app does (rebuild, take the references the kernel found again, rebuild); the edited part
// must equal the same macro run with the new values: same volume, no failed feature.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { PartDoc } from "../../src/model/types";
import { setSuppressed } from "../../src/model/doc";
import { appBuild, firstOff, fromMacro, redrawn, setVar } from "./refLib";
// @ts-expect-error plain module
import { PARTS } from "../fixtures/refs/parts.mjs";

const only = process.env.REF_ONLY?.split(",");
for (const part of PARTS as { name: string; template: string; vals: Record<string, number> }[]) {
  if (only && !only.some(o => part.name.toLowerCase().includes(o.toLowerCase()))) continue;
  test(`R-P ${part.name}: builds and follows every size`, async () => {
    const { doc, macro } = await fromMacro(part.template, part.name, part.vals);
    assert.ok(macro.ok, `${part.name} macro build: ${JSON.stringify(macro.errors)}`);
    const base = await appBuild(doc);
    assert.deepEqual(base.bad, [], `${part.name} first build`);
    const problems: string[] = [];
    for (const [k, v] of Object.entries(part.vals)) for (const f of [1.15, 0.9]) {
      const nv = Math.round(v * f * 10) / 10;
      const want = await fromMacro(part.template, part.name, { ...part.vals, [k]: nv });
      if (!want.macro.ok) { problems.push(`${k}=${nv}: the macro itself fails (${JSON.stringify(want.macro.errors)})`); continue; }
      const got = await appBuild(setVar(base.doc, k, nv));
      const rel = Math.abs(got.volume - want.macro.volume) / want.macro.volume;
      if (got.bad.length || rel > 1e-6) problems.push(`${k}=${nv}: volume ${got.volume.toFixed(3)} vs ${want.macro.volume.toFixed(3)}${got.bad.length ? "; failed " + got.bad.join(" | ") : ""}; first off: ${await firstOff(got.doc, want.doc)}`);
    }
    assert.deepEqual(problems, [], part.name);
  });
}

for (const part of PARTS as { name: string; template: string; vals: Record<string, number> }[]) {
  if (only && !only.some(o => part.name.toLowerCase().includes(o.toLowerCase()))) continue;
  test(`R-P ${part.name}: sketches drawn again, suppress and unsuppress`, async () => {
    const { doc } = await fromMacro(part.template, part.name, part.vals);
    const base = await appBuild(doc);
    const problems: string[] = [];
    const re = await appBuild(redrawn(base.doc));
    const rel = Math.abs(re.volume - base.volume) / base.volume;
    if (re.bad.length || rel > 1e-6) problems.push(`redrawn: volume ${re.volume.toFixed(3)} vs ${base.volume.toFixed(3)}${re.bad.length ? "; failed " + re.bad.join(" | ") : ""}`);
    for (const f of base.doc.features) {
      if (f.type === "sketch") continue;
      const off: PartDoc = JSON.parse(JSON.stringify(base.doc));
      setSuppressed(off, f.id, true);
      const a = await appBuild(off);
      // A cut left with no body at all says so, as in other CAD apps (it does not use the suppressed feature's faces).
      a.bad = a.bad.filter(x => !x.includes("E-FT-NOBODY"));
      if (a.bad.length) problems.push(`${f.name} suppressed: failed ${a.bad.join(" | ")}`);
      setSuppressed(a.doc, f.id, false);
      const b = await appBuild(a.doc);
      const r2 = Math.abs(b.volume - base.volume) / base.volume;
      if (b.bad.length || r2 > 1e-6) problems.push(`${f.name} back: volume ${b.volume.toFixed(3)} vs ${base.volume.toFixed(3)}${b.bad.length ? "; failed " + b.bad.join(" | ") : ""}`);
    }
    assert.deepEqual(problems, [], part.name);
  });
}

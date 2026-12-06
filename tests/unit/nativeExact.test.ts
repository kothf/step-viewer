// The desktop app's native exact values (src/kernel/nativeExact.ts) give the same patches as the kernel
// worker (src/kernel/occ.ts `Kernel.exact`) on the same file. The fixtures are the native reader's
// `out.exact` (native/occt-import, draft quality 0.002 / 0.5); the meshes here come from occt-import-js,
// the same importer the reader runs natively.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { analyzeMesh } from "../../src/topology";
import { Kernel, type PartPatch } from "../../src/kernel/occ";
import { probe } from "../../src/kernel/patch";
import { nativePatch, type NativeExact } from "../../src/kernel/nativeExact";
import { occ } from "./occ";

const files = join(process.cwd(), "node_modules/occt-import-js/test/testfiles");
const params = { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.002, angularDeflection: 0.5 };
const near = (a: number | undefined, b: number | undefined, tol: number, what: string) => {
  if (a === undefined || b === undefined) return assert.equal(a, b, what);
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${what}: ${a} vs ${b}`);
};
const nearV = (a: number[] | undefined, b: number[] | undefined, tol: number, what: string) => {
  if (!a || !b) return assert.equal(!!a, !!b, what);
  // relative to the vector's size: an entry near zero carries the rounding of the large ones
  const m = Math.max(1, ...a.map(Math.abs), ...b.map(Math.abs));
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= tol * m, `${what}[${i}]: ${v} vs ${b[i]}`));
};

for (const [file, fixture] of [["cax-if/as1_pe_203.stp", "as1_pe_203"], ["conical-surface/conical-surface.step", "conical-surface"]]) {
  test(`native exact values = the kernel worker's: ${fixture}`, async () => {
    const bytes = new Uint8Array(readFileSync(join(files, file)));
    const occt = await createRequire(join(process.cwd(), "x.js"))("occt-import-js")();
    const res = occt.ReadStepFile(bytes, params);
    const parts = res.meshes.map((m: Parameters<typeof analyzeMesh>[0]) => analyzeMesh(m));
    const xs = JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/native", `${fixture}.exact.json`), "utf8")) as NativeExact[];
    assert.equal(xs.length, parts.length);
    const k = new Kernel(await occ());
    assert.equal(k.load(bytes, file).length, parts.length);
    let ok = 0;
    parts.forEach((d: Parameters<typeof probe>[0], i: number) => {
      const pr = probe(d);
      const n: PartPatch = nativePatch(xs[i], pr), w = k.exact(i, pr);
      assert.equal(n.ok, w.ok, `part ${i}: ${n.reason} / ${w.reason}`);
      if (!n.ok) return;
      ok++;
      near(n.volume, w.volume, 1e-9, `part ${i} volume`);
      near(n.area, w.area, 1e-9, `part ${i} area`);
      nearV(n.com, w.com, 1e-9, `part ${i} com`);
      nearV(n.inertia, w.inertia, 1e-9, `part ${i} inertia`);
      n.faces!.forEach((f, j) => {
        const g = w.faces![j];
        assert.equal(f?.type, g?.type, `part ${i} face ${j} type`);
        near(f?.area, g?.area, 1e-9, `part ${i} face ${j} area`);
        near(f?.radius, g?.radius, 1e-9, `part ${i} face ${j} radius`);
        nearV(f?.axis, g?.axis, 1e-9, `part ${i} face ${j} axis`);
      });
      n.edges!.forEach((e, j) => {
        const g = w.edges![j];
        assert.equal(e?.type, g?.type, `part ${i} edge ${j} type`);
        near(e?.length, g?.length, 1e-9, `part ${i} edge ${j} length`);
        near(e?.radius, g?.radius, 1e-9, `part ${i} edge ${j} radius`);
      });
    });
    assert.ok(ok > 0);
  });
}

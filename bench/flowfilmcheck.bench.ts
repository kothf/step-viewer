// Heat the flow's walls give the air against what the films read back on the model's triangles give (solve together):
// node bench/run.mjs bench/flowfilmcheck.bench.ts <file.json> (FD_LEVEL, FD_IT as flowdump).
import { readFileSync } from "node:fs";
import { runFlow, type FlowRunInput } from "../src/flow/run";
import { fieldOf, filmValues, type FlowSolution } from "../src/flow/plots";
import { PointGrid } from "../src/thermal/nearest";
import { filmPieces } from "../src/sim/flowLoad";

{
  const file = process.argv[2] ?? "/tmp/fsflow.json";
  const inp = JSON.parse(readFileSync(file, "utf8"), (_k, v) => v && typeof v === "object" && "__t" in v ? new (globalThis as unknown as Record<string, new (a: number[]) => unknown>)[v.__t](v.a) : v) as FlowRunInput;
  if (process.env.FD_LEVEL) inp.level = +process.env.FD_LEVEL;
  if (process.env.FD_IT) inp.iterations = +process.env.FD_IT;
  let sol: FlowSolution | null = null;
  const t0 = performance.now();
  const r = runFlow(inp, () => true, s => { sol = s; });
  const m = sol!.mesh;
  console.log("done", ((performance.now() - t0) / 1e3).toFixed(1), "s cells", m.nc, "it", r.history.length, "walls", r.heat!.walls.toFixed(2), "carried", r.heat!.carried.toFixed(2), "area grid", r.heat!.wallArea);
  const w = inp.heat!.walls as { pos: Float32Array; t: Float32Array };
  const grid = new PointGrid(w.pos, Uint32Array.from({ length: w.t.length }, (_v, i) => i), 0.5);
  const f = fieldOf(sol!);
  const parts = (inp as unknown as { parts: Float64Array[] }).parts;
  // as the app: one set of pieces for all faces, asked at once
  const allTris = new Float64Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { allTris.set(p, o); o += p.length; }
  const tr = filmPieces(allTris), n = tr.length / 9, pos = new Float32Array(3 * n), nrm = new Float32Array(3 * n), area = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = 9 * i, ux = tr[a + 3] - tr[a], uy = tr[a + 4] - tr[a + 1], uz = tr[a + 5] - tr[a + 2], vx = tr[a + 6] - tr[a], vy = tr[a + 7] - tr[a + 1], vz = tr[a + 8] - tr[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, l = Math.hypot(cx, cy, cz);
    area[i] = l / 2e6; nrm[3 * i] = cx / l; nrm[3 * i + 1] = cy / l; nrm[3 * i + 2] = cz / l;
    for (let k = 0; k < 3; k++) pos[3 * i + k] = (tr[a + k] + tr[a + 3 + k] + tr[a + 6 + k]) / 3 / 1e3;
  }
  {
    const S = sol! as FlowSolution; let pos0 = 0, neg = 0, zeroH = 0;
    for (let c = 0; c < m.nc; c++) if (m.wallA[c] > 0 && S.wq![c] === S.wq![c]) { const q = S.wq![c] * m.wallA[c]; if (q > 0) pos0 += q; else neg += q; }
    console.log("flow walls: giving", pos0.toFixed(2), "taking", neg.toFixed(2));
    void zeroH;
  }
  const tw = new Float64Array(n);
  for (let i = 0; i < n; i++) tw[i] = w.t[grid.nearest(pos[3 * i] * 1e3, pos[3 * i + 1] * 1e3, pos[3 * i + 2] * 1e3)];
  for (const mode of ["plain", "area", "area+tw"]) {
    const fv = mode === "plain" ? filmValues(f, pos, nrm) : filmValues(f, pos, nrm, area, mode === "area" ? undefined : tw);
    let q = 0, Aw = 0, A = 0, qp = 0, qn = 0;
    for (let i = 0; i < n; i++) {
      A += area[i];
      if (!(fv.h[i] === fv.h[i])) continue;
      const v = fv.h[i] * (tw[i] - fv.t[i]) * area[i];
      q += v; Aw += area[i]; if (v > 0) qp += v; else qn += v;
    }
    console.log(mode, "giving", qp.toFixed(2), "taking", qn.toFixed(2));
    console.log(mode, "pieces", n, "area m2", A.toFixed(5), "wetted", Aw.toFixed(5), "films total W", q.toFixed(2), "flow walls W", r.heat!.walls.toFixed(2));
  }
}

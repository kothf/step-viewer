// Run an internal flow from a solve input saved by the app (`__sv.sim.flow.lastInput`, typed arrays as { __t, a }):
// node bench/run.mjs bench/flowdump.bench.ts <file.json>. FD_LEVEL, FD_IT, FD_TUNE (JSON of FlowSettings) override;
// FD_NOHEAT, FD_NOBUOY, FD_FLOW (m³/s in through opening 0), FD_PIN (Pa on opening 0), FD_MU (× viscosity) take parts away.
import { readFileSync } from "node:fs";
import { runFlow, type FlowRunInput } from "../src/flow/run";

{
  const file = process.argv[2] ?? process.env.FD_FILE ?? "/tmp/fsflow.json";
  const inp = JSON.parse(readFileSync(file, "utf8"), (_k, v) => v && typeof v === "object" && "__t" in v ? new (globalThis as unknown as Record<string, new (a: number[]) => unknown>)[v.__t](v.a) : v) as FlowRunInput;
  if (process.env.FD_NOHEAT) delete (inp as { heat?: unknown }).heat;
  if (process.env.FD_NOBUOY && inp.heat) delete (inp.heat as { down?: unknown }).down;
  if (process.env.FD_FLOW) inp.openings[0] = { type: "flow", out: false, value: +process.env.FD_FLOW } as never;
  if (process.env.FD_PIN) inp.openings[0] = { type: "pressure", out: false, value: +process.env.FD_PIN } as never;
  if (process.env.FD_MU) inp.mu *= +process.env.FD_MU;
  if (process.env.FD_LEVEL) inp.level = +process.env.FD_LEVEL;
  if (process.env.FD_TUNE) inp.tune = { ...inp.tune, ...JSON.parse(process.env.FD_TUNE) };
  if (process.env.FD_IT) inp.iterations = +process.env.FD_IT;
  console.log("openings", inp.openings.map(o => [o.type, o.value, (o as { curve?: unknown }).curve ?? ""]), "level", inp.level, "heat", !!inp.heat);
  const t0 = performance.now();
  let last = 0;
  const r = runFlow(inp, p => {
    if (p.stage === "grid") console.log("grid", JSON.stringify(p));
    else if ((p as { iteration?: number }).iteration && ((p as { iteration: number }).iteration % (+(process.env.FD_EVERY ?? 25)) === 0 || performance.now() - last > 5000)) { last = performance.now(); console.log("it", (p as { iteration: number }).iteration, (p as { residual: number }).residual?.toExponential(2)); }
    return true;
  });
  console.log("done", ((performance.now() - t0) / 1000).toFixed(1), "s", JSON.stringify({ retried: r.retried, openings: r.openings, maxSpeed: r.maxSpeed, re: r.re, turbulent: r.turbulent, it: r.history.length, heat: r.heat ? { tmin: r.heat.tmin, tmax: r.heat.tmax, walls: r.heat.walls } : null }));
}

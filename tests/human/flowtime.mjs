// Times the flow solver's turbulent pipe in the packaged app (not a test; AT-FL0-3): node tests/human/flowtime.mjs with
// dist/step-viewer served on :8123. Q = page query (default "&sw"), THREADS (all cores less one),
// NR (16), LEN (80), STRETCH (1), IT (10). Prints the grid time and every iteration's time.
import { open } from "./lib.mjs";
const { browser, pg } = await open("flowtime", process.env.Q ?? "&sw");
await pg.waitForTimeout(3000); await pg.reload(); await pg.waitForFunction(() => window.__sv);
console.log("isolated", await pg.evaluate(() => crossOriginIsolated), "cores", await pg.evaluate(() => navigator.hardwareConcurrency));
const o = { nr: +(process.env.NR ?? 16), len: +(process.env.LEN ?? 80), stretch: +(process.env.STRETCH ?? 1), iterations: +(process.env.IT ?? 10), tol: +(process.env.TOL ?? 1e-9), ...(process.env.THREADS ? { threads: +process.env.THREADS } : {}) };
const t0 = Date.now();
const log = await pg.evaluate(o => window.__sv.flowBench(o), o);
for (const m of log) {
  if (m.grid) console.log("cells", m.grid.cells, "faces", m.grid.faces, "grid", (m.grid.ms / 1000).toFixed(2), "s");
  else if (m.done) console.log("total", (m.ms / 1000).toFixed(2), "s; converged", m.converged, JSON.stringify(m.threads), JSON.stringify(m.team));
  else console.log(String(m.iteration).padStart(4), (m.ms / 1000).toFixed(3), "s", m.u.toExponential(3), m.mass.toExponential(3));
}
console.log("wall", ((Date.now() - t0) / 1000).toFixed(1), "s");
await browser.close();

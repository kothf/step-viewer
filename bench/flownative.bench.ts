// The desktop shell's flow solver (src-tauri/flow) against the page's on the same problems: every field and the
// residual history must agree bit for bit. node bench/run.mjs bench/flownative.bench.ts
// (NATIVE_RUN = the mc-flow-run binary, default src-tauri/flow/target/release/mc-flow-run; ONLY = case names;
// NATIVE_THREADS 0 = one thread in the shell; NATIVE_CARD=1 = the shell solves on the graphics card (build with
// --features gpu; MC_ALLOW_CPU=1 takes a software card such as lavapipe): fields within CARD_TOL of the page's,
// the card's own check passed and nothing was handed back to the processor)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildMesh } from "../src/flow/mesh";
import { flowBlock, nativeJump, readFlowResult, takeCard } from "../src/flow/native";
import { fanRise } from "../src/flow/run";
import { solveFlow, type FlowProblem, type FlowSettings } from "../src/flow/solve";

const bin = process.env.NATIVE_RUN ?? "src-tauri/flow/target/release/mc-flow-run";
const dir = mkdtempSync(join(tmpdir(), "mcfl-"));
const WALL = { kind: "wall" } as const, EMPTY = { kind: "empty" } as const;

function cavity(n: number, Re: number, level = 0): [FlowProblem, FlowSettings] {
  const box = { n: [n, n, 1] as [number, number, number], h: [1 / n, 1 / n, 1 / n] as [number, number, number], o: [0, 0, 0] as [number, number, number] };
  const mesh = level ? buildMesh(box, { maxLevel: level, refine: (x, y, _z, s) => Math.min(x, 1 - x, y, 1 - y) < 4 * s }) : buildMesh(box);
  return [{ mesh, rho: 1, mu: 1 / Re, bc: [WALL, WALL, WALL, { kind: "wall", u: [1, 0, 0] }, EMPTY, EMPTY] }, { iterations: 3000, tol: 1e-6 }];
}
function pipe(nr: number, Re: number, L: number): [FlowProblem, FlowSettings] {
  const h = 0.5 / nr, nx = Math.round(L / (2 * h));
  const mesh = buildMesh({ n: [nx, nr + 1, nr + 1], h: [L / nx, h, h], o: [0, 0, 0] }, { fluid: (_x, y, z) => y * y + z * z < 0.25 });
  return [{ mesh, rho: 1, mu: 1 / Re, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, EMPTY, EMPTY, EMPTY, EMPTY] }, { iterations: 1500, tol: 1e-6 }];
}
const CASES: Record<string, () => [FlowProblem, FlowSettings]> = {
  cavity32: () => cavity(32, 100),
  cavity16l1: () => cavity(16, 100, 1),
  cavity64: () => cavity(64, 1000),
  pipe: () => pipe(6, 100, 6),
  pipeTime: () => {
    const [pb] = pipe(6, 100, 6);
    return [pb, { transient: { dt: 0.05, steps: 30, inner: 15, scale: (k, t) => k === 0 ? 1 + 0.3 * Math.sin(2 * Math.PI * t) : 1 } }];
  },
  pipeFan: () => {
    const [pb, set] = pipe(6, 100, 6), curve: [number, number][] = [[0, 0.4], [0.6, 0]], dir = -1;
    pb.bc = [{ kind: "outlet", p: 0, jump: nativeJump(q => -dir * fanRise(curve, dir * q), { fan: curve, dir }), entry: "even", slope: 0.5 },
      { kind: "outlet", p: 0, jump: nativeJump(q => 4 * 0.5 * (q / 0.8) * Math.abs(q / 0.8), { vent: 4, rho: 1, a: 0.8 }), entry: "total" }, EMPTY, EMPTY, EMPTY, EMPTY];
    return [pb, { ...set, inertia: 0.05, probe: false }];
  },
  porous: () => {
    const [pb, set] = pipe(6, 100, 6), m = pb.mesh, a = new Float64Array(m.nc), b = new Float64Array(m.nc);
    for (let c = 0; c < m.nc; c++) if (Math.abs(m.cx[3 * c] - 3) < 0.5) { a[c] = 200 * m.share[c]; b[c] = 50 * m.share[c]; }
    pb.porous = { a, b };
    return [pb, set];
  },
  turning: () => {
    const [pb, set] = cavity(24, 100), m = pb.mesh, cell = new Uint8Array(m.nc), wv = new Float64Array(3 * m.nc);
    for (let c = 0; c < m.nc; c++) if (Math.hypot(m.cx[3 * c] - 0.5, m.cx[3 * c + 1] - 0.5) < 0.25) cell[c] = 1;
    pb.frames = { cell, list: [{ omega: [0, 0, 2], origin: [0.5, 0.5, 0] }] };
    pb.wallVel = wv;
    return [pb, set];
  },
  turbPipe: () => {
    const [pb, set] = pipe(6, 2e4, 6);
    pb.turbulence = { intensity: 0.05, ratio: 10 };
    return [pb, { ...set, iterations: 400, probe: false }];
  },
  turbKwall: () => {
    const [pb, set] = pipe(6, 2e4, 6);
    pb.turbulence = { intensity: 0.05, ratio: 10, kwall: true };
    return [pb, { ...set, iterations: 400, probe: false }];
  },
  turbEven: () => {
    const [pb, set] = pipe(6, 2e4, 6);
    pb.turbulence = { intensity: 0.05, ratio: 10, link: 0.5, band: 2.5, even: 2.5, pgrad: true };
    return [pb, { ...set, iterations: 400, probe: false }];
  },
  heatPipe: () => {
    const [pb, set] = pipe(6, 100, 6), m = pb.mesh, wallT = new Float64Array(m.nc).fill(NaN);
    for (let c = 0; c < m.nc; c++) if (m.wallA[3 * c] || m.wallA[3 * c + 1] || m.wallA[3 * c + 2]) wallT[c] = 60;
    pb.heat = { cp: 1000, k: 0.026, t0: 20, bc: [{ kind: "temp", T: 20 }, { kind: "open" }], wallT };
    return [pb, set];
  },
  buoyant: () => {
    const [pb, set] = cavity(24, 1000);
    pb.bc = [WALL, WALL, WALL, WALL, EMPTY, EMPTY];
    pb.rho = 1.2; pb.mu = 1.8e-5;
    pb.heat = { cp: 1006, k: 0.026, t0: 20, beta: 1 / 293, g: [0, -9.81, 0], bc: [{ kind: "temp", T: 25 }, { kind: "temp", T: 15 }] };
    return [pb, { ...set, iterations: 600, alphaU: 0.3, inertia: 0.05 }];
  },
  turbHeatTime: () => {
    const [pb] = pipe(6, 2e4, 6), m = pb.mesh, wallQ = new Float64Array(m.nc);
    for (let c = 0; c < m.nc; c++) if (m.wallA[3 * c] || m.wallA[3 * c + 1] || m.wallA[3 * c + 2]) wallQ[c] = 500;
    pb.turbulence = { intensity: 0.05, ratio: 10 };
    pb.heat = { cp: 1000, k: 0.026, t0: 20, bc: [{ kind: "temp", T: 20 }, { kind: "open" }], wallQ };
    return [pb, { probe: false, transient: { dt: 0.05, steps: 10, inner: 10 } }];
  },
  turbBig: () => {
    const [pb, set] = pipe(14, 5e4, 10);
    pb.turbulence = { intensity: 0.05, ratio: 10, band: 2.5, link: 0.5 };
    return [pb, { ...set, iterations: 150, probe: false }];
  },
  // the monitor (tunnel and runs in time): wall loads every 5 iterations, steady and runaway stops, per body, half model
  monSteady: () => {
    const [pb, set] = pipe(6, 100, 6), m = pb.mesh, owner = new Int32Array(m.nc).fill(-1);
    for (let c = 0; c < m.nc; c++) if (m.wallA[c]) owner[c] = m.cx[3 * c] < 3 ? 0 : 1;
    return [pb, { ...set, monitor: { loads: { every: 5, keep: 8, about: [3, -0, 0.1], probe: true, owner, parts: 2 }, runaway: { after: 20, factor: 10 }, steady: { tol: 1e-4, rel: 2e-3, relMean: 5e-4 } } }];
  },
  monSym: () => {
    const [pb, set] = pipe(6, 2e4, 6);
    pb.turbulence = { intensity: 0.05, ratio: 10 };
    return [pb, { ...set, iterations: 200, probe: false, monitor: { loads: { every: 5, keep: 40, about: [0, 0, 0], probe: false, parts: 1, sym: 1 }, steady: { tol: 1e-3, rel: 2e-3, relMean: 5e-4 } } }];
  },
  monAway: () => {
    const [pb, set] = cavity(16, 1e5);
    return [pb, { ...set, alphaU: 1.4, monitor: { runaway: { after: 5, factor: 1.0001 } } }];
  },
  monTime: () => {
    const h = 0.5 / 6, L = 6, nx = Math.round(L / (2 * h)), within = (_x: number, y: number, z: number) => y * y + z * z < 0.25;
    const mesh = buildMesh({ n: [nx, 7, 7], h: [L / nx, h, h], o: [0, 0, 0] }, { fluid: within, openings: [{ o: [0.31, 0, 0], n: [-1, 0, 0], within }, { o: [5.69, 0, 0], n: [1, 0, 0], within }] });
    const owner = new Int32Array(mesh.nc).fill(-1);
    for (let c = 0; c < mesh.nc; c++) if (mesh.wallA[c]) owner[c] = 0;
    const pb: FlowProblem = { mesh, rho: 1, mu: 0.01, bc: [WALL, WALL, EMPTY, EMPTY, EMPTY, EMPTY, { kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }] };
    return [pb, { probe: false, monitor: { loads: { every: 1, keep: 1, about: [1, 2, 3], probe: false, owner, parts: 1 }, openings: { count: 2, pRef: 101325 }, frames: 4 },
      transient: { dt: 0.05, steps: 13, inner: 8, scale: (k, t) => k === 6 ? 1 + 0.3 * Math.sin(2 * Math.PI * t) : 1, onTick: () => true } }];
  },
  pipeBig: () => pipe(Number(process.env.BIG_NR ?? 16), 200, Number(process.env.BIG_L ?? 12)),
};

const only = process.env.ONLY?.split(",");
const card = process.env.NATIVE_CARD === "1", CARD_TOL = Number(process.env.CARD_TOL ?? 2e-3);
const env = card ? { ...process.env, MC_FLOW_CARD: "auto" } : process.env;
let bad = 0;
for (const [name, make] of Object.entries(CASES)) {
  if (only && !only.includes(name)) continue;
  const [pb, set] = make();
  let t = performance.now();
  const ts = solveFlow(pb, set);
  const tsMs = performance.now() - t;
  const pf = join(dir, name + ".mcfl"), rf = join(dir, name + ".res");
  writeFileSync(pf, flowBlock(pb, set));
  t = performance.now();
  execFileSync(bin, [pf, rf, process.env.NATIVE_THREADS ?? "1"], { stdio: ["ignore", "ignore", "inherit"], env });
  const natMs = performance.now() - t;
  const nr = readFlowResult(new Uint8Array(readFileSync(rf)));
  const diffs: string[] = [];
  if (card) {
    const note = takeCard();
    if (!note?.name || note.why || note.redone || note.checked == null || note.checked > CARD_TOL) diffs.push(`card note ${JSON.stringify(note)}`);
    for (const k of ["u", "v", "w", "p", "k", "omega", "mut"] as const) {
      const a = ts[k], b = nr[k];
      if (!a && !b) continue;
      if (!a || !b || a.length !== b.length) { diffs.push(`${k} missing or length ${a?.length}/${b?.length}`); continue; }
      let top = 0, worst = 0;
      for (let i = 0; i < a.length; i++) { top = Math.max(top, Math.abs(a[i])); worst = Math.max(worst, Math.abs(a[i] - b[i])); }
      if (!(worst <= CARD_TOL * top)) diffs.push(`${k} worst ${worst.toExponential(2)} of ${top.toExponential(2)}`);
    }
    if (diffs.length) bad++;
    console.log(`${name}: ${pb.mesh.nc} cells, card ${note?.name}, check ${note?.checked?.toExponential(2)}, page ${(tsMs / 1000).toFixed(2)} s, card ${(natMs / 1000).toFixed(2)} s: ${diffs.length ? "DIFFER\n  " + diffs.join("\n  ") : "within " + CARD_TOL}`);
    continue;
  }
  for (const k of ["u", "v", "w", "p", "flux", "bflux", "muW", "muB"] as const) {
    const a = ts[k], b = nr[k];
    if (a.length !== b.length) { diffs.push(`${k} length ${a.length}/${b.length}`); continue; }
    let n = 0, worst = 0;
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) { n++; worst = Math.max(worst, Math.abs(a[i] - b[i])); }
    if (n) diffs.push(`${k} ${n} differ (worst ${worst.toExponential(2)})`);
  }
  const cmp = (k: string, a?: Float64Array, b?: Float64Array) => {
    if (!a && !b) return;
    if (!a || !b || a.length !== b.length) { diffs.push(`${k} missing or length ${a?.length}/${b?.length}`); return; }
    let n = 0, worst = 0;
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) { n++; worst = Math.max(worst, Math.abs(a[i] - b[i])); }
    if (n) diffs.push(`${k} ${n} differ (worst ${worst.toExponential(2)})`);
  };
  cmp("k", ts.k, nr.k); cmp("omega", ts.omega, nr.omega); cmp("mut", ts.mut, nr.mut); cmp("yPlus", ts.yPlus, nr.yPlus);
  cmp("heat.T", ts.heat?.T, nr.heat?.T); cmp("heat.patch", ts.heat?.patch, nr.heat?.patch); cmp("heat.wq", ts.heat?.wq, nr.heat?.wq); cmp("heat.wt", ts.heat?.wt, nr.heat?.wt);
  if (ts.heat && !Object.is(ts.heat.walls, nr.heat?.walls)) diffs.push(`heat.walls ${ts.heat.walls}/${nr.heat?.walls}`);
  let hd = -1;
  for (let i = 0; i < Math.min(ts.history.length, nr.history.length); i++) {
    const x = ts.history[i], y = nr.history[i];
    if (!(Object.is(x.u, y.u) && Object.is(x.v, y.v) && Object.is(x.w, y.w) && Object.is(x.mass, y.mass) && Object.is(x.t, y.t))) { hd = i; break; }
  }
  if (hd >= 0) diffs.push(`history differs from iteration ${hd}: ${JSON.stringify(ts.history[hd])} / ${JSON.stringify(nr.history[hd])}`);
  const ma = ts.monitor, mb = nr.monitor;
  if (!!ma !== !!mb) diffs.push(`monitor ${!!ma}/${!!mb}`);
  else if (ma && mb) {
    const same = (x: unknown, y: unknown): boolean => {
      if (typeof x === "number" && typeof y === "number") return Object.is(x, y);
      if ((Array.isArray(x) || ArrayBuffer.isView(x)) && (Array.isArray(y) || ArrayBuffer.isView(y))) {
        const a = x as ArrayLike<unknown>, b = y as ArrayLike<unknown>;
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
        return true;
      }
      return x === y;
    };
    for (const k of ["at", "loads", "stop", "worst", "hard", "times", "stepLoads", "open"] as const) if (!same(ma[k], mb[k])) diffs.push(`monitor.${k} differs: ${JSON.stringify(ma[k]).slice(0, 200)} / ${JSON.stringify(mb[k]).slice(0, 200)}`);
    for (const k of ["t", "u", "v", "w", "p"] as const) if (!same(ma.frames[k], mb.frames[k])) diffs.push(`monitor.frames.${k} differs`);
    console.log(`  monitor: ${ma.loads.length} readings, stop "${ma.stop}", ${ma.times.length} steps, ${ma.frames.t.length} frames`);
  }
  if (ts.iterations !== nr.iterations || ts.converged !== nr.converged) diffs.push(`iterations ${ts.iterations}/${nr.iterations} converged ${ts.converged}/${nr.converged}`);
  if (diffs.length) bad++;
  console.log(`${name}: ${pb.mesh.nc} cells, ${ts.iterations} iterations, page ${(tsMs / 1000).toFixed(2)} s, shell ${(natMs / 1000).toFixed(2)} s: ${diffs.length ? "DIFFER\n  " + diffs.join("\n  ") : "equal bit for bit"}`);
}
if (bad) process.exitCode = 1;

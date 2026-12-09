// Flow analysis: NACA four-digit wing sections in the wind tunnel (`runTunnel` with `span`), lift and drag coefficients.
// node bench/run.mjs bench/flownaca.bench.ts   (NACA code, NACA_A angles "0,4,8", NACA_RE, NACA_CELLS per chord, NACA_IT, NACA_SIDE tunnel room in chords, NACA_PNG folder for pictures, NACA_TUNE json)
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { nacaWing } from "../src/flow/cases";
import { fieldOf, planeSlice, rampColor, type FlowSolution } from "../src/flow/plots";
import { gradient } from "../src/flow/solve";
import { runTunnel } from "../src/flow/tunnel";

import { setFlowKernel } from "../src/flow/team";
if (process.env.NACA_TS) setFlowKernel(false);
const env = (k: string, d: number) => Number(process.env[k] ?? d);

function png(w: number, h: number, rgba: Uint8Array): Buffer {
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b: Buffer) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const raw = Buffer.alloc((4 * w + 1) * h);
  for (let j = 0; j < h; j++) Buffer.from(rgba.buffer, 4 * w * (h - 1 - j), 4 * w).copy(raw, (4 * w + 1) * j + 1);
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/** One section at one angle: coefficients, and with `out` a picture of the speed around it. */
export function nacaRun(code: string, attack: number, o: { re?: number; cells?: number; iterations?: number; side?: number; out?: string; tune?: object; log?: boolean } = {}) {
  const chord = 1000, speed = 10, rho = 1.204, re = o.re ?? 3e6, mu = rho * speed * chord * 1e-3 / re, side = o.side ?? 8;
  const tris = nacaWing(code, chord, 4000);
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i++) { lo[i % 3] = Math.min(lo[i % 3], tris[i]); hi[i % 3] = Math.max(hi[i % 3], tris[i]); }
  let sol: FlowSolution | null = null;
  const r = runTunnel({
    tris, lo, hi, wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", span: 1, size: { ahead: side, behind: 1.5 * side, side, above: side },
    angle: attack ? { attack, slip: 0 } : undefined, ...(process.env.NACA_TU ? { transition: { tu: +process.env.NACA_TU } } : {}), speed, rho, mu, level: 7, length: 1, iterations: o.iterations ?? 1500, maxCells: 2e6, about: [250, 0, 0],
    grid: { cells: o.cells ?? 96, wall: +(process.env.NACA_WALL ?? 2), splits: +(process.env.NACA_SPLITS ?? 6), curve: process.env.NACA_CURVE ? +process.env.NACA_CURVE : undefined, zone: process.env.NACA_ZONE ? { box: process.env.NACA_ZONE.split(",").slice(0, 6).map(Number), levels: +process.env.NACA_ZONE.split(",")[6] } : undefined, band: process.env.NACA_BAND ? +process.env.NACA_BAND : undefined, pgrad: process.env.NACA_PGRAD ? process.env.NACA_PGRAD === "1" : undefined, even: process.env.NACA_EVEN ? +process.env.NACA_EVEN : undefined, link: process.env.NACA_LINK ? +process.env.NACA_LINK : undefined, k: process.env.NACA_K ? +process.env.NACA_K : undefined }, tune: o.tune,
  }, p => { if (o.log && p.stage === "solve" && p.iteration % 50 === 0) console.log(`  ${p.iteration} ${p.residual.toExponential(2)} cells ${p.cells}`); }, s => { sol = s; });
  if (process.env.NACA_SAVE && sol) {
    const S = sol as FlowSolution, m = S.mesh;
    writeFileSync(process.env.NACA_SAVE, JSON.stringify(Array.from({ length: m.nc }, (_, c) => [m.cx[3 * c], m.cx[3 * c + 2], m.share[c], S.u[c], S.w[c], S.p[c], m.cs[3 * c], (S.mut?.[c] ?? 0) / mu, S.k?.[c] ?? 0])));
  }
  if (process.env.NACA_DUMP && sol) {
    const S = sol as FlowSolution, m = S.mesh, sp = Array.from({ length: m.nc }, (_, c) => Math.hypot(S.u[c], S.v[c], S.w[c])), idx = sp.map((_, c) => c).sort((x, y) => sp[y] - sp[x]).slice(0, 12);
    for (const c of idx) console.log(`  top speed ${sp[c].toFixed(2)} at x ${m.cx[3 * c].toFixed(4)} z ${m.cx[3 * c + 2].toFixed(4)} level ${m.level[c]} share ${m.share[c].toFixed(3)} wall ${m.wallA[c] ? 1 : 0} p ${S.p[c].toFixed(1)}`);
  }
  if (process.env.NACA_CELLSDUMP && sol) {
    const S = sol as FlowSolution, m = S.mesh, q0 = 0.5 * rho * speed * speed, rows: string[] = [];
    for (let c = 0; c < m.nc; c++) { const x = m.cx[3 * c], z = m.cx[3 * c + 2]; if (x > 0.2 && x < 0.34 && z > 0.045 && z < 0.085) rows.push(`${x.toFixed(4)} ${z.toFixed(4)} share ${m.share[c].toFixed(3)} n ${m.wallN[3 * c].toFixed(2)},${m.wallN[3 * c + 2].toFixed(2)} d ${(m.wallD[c] / m.cs[3 * c]).toFixed(2)} A ${(m.wallA[c] / m.cs[3 * c] / m.cs[3 * c + 1]).toFixed(2)} cp ${(S.p[c] / q0).toFixed(3)} u ${(S.u[c] / speed).toFixed(3)} w ${(S.w[c] / speed).toFixed(3)} cp0 ${((S.p[c] + 0.5 * rho * (S.u[c] ** 2 + S.w[c] ** 2)) / q0).toFixed(3)}`); }
    console.log(rows.sort().join("\n"));
  }
  if (process.env.NACA_CF && sol) {
    // friction drag and wall area by tenth of the chord (to compare with bench/flowlayer-openfoam.sh CFDUMP=1)
    const S = sol as FlowSolution, m = S.mesh, q0 = 0.5 * rho * speed * speed, nb = 20, f = new Float64Array(nb), ar = new Float64Array(nb);
    for (let c = 0; c < m.nc; c++) {
      const A = m.wallA[c]; if (!A) continue;
      const b = Math.min(nb - 1, Math.max(0, Math.floor((m.cx[3 * c] + m.wallD[c] * 0) * nb)));
      f[b] += (S.muW ? S.muW[c] : mu) * A * S.u[c] / m.wallD[c] / q0 / (m.cs[3 * c + 1]); ar[b] += A / m.cs[3 * c + 1];
    }
    for (let b = 0; b < nb; b++) console.log(`  cf x ${(b / nb).toFixed(2)} friction ${f[b].toFixed(6)} area ${ar[b].toFixed(4)}`);
  }
  if (process.env.NACA_CFCELLS && sol) {
    const S = sol as FlowSolution, m = S.mesh, q0 = 0.5 * rho * speed * speed, rows: string[] = [];
    for (let c = 0; c < m.nc; c++) {
      const A = m.wallA[c], x = m.cx[3 * c], z = m.cx[3 * c + 2]; if (!A || x < 0.25 || x > 0.36 || z < 0) continue;
      const h = m.cs[3 * c], n = [m.wallN[3 * c], m.wallN[3 * c + 2]], un = S.u[c] * n[0] + S.w[c] * n[1], ut = Math.hypot(S.u[c] - un * n[0], S.w[c] - un * n[1]);
      rows.push(`${x.toFixed(4)} share ${m.share[c].toFixed(3)} d/h ${(m.wallD[c] / h).toFixed(2)} t/h ${(m.wallT[c] / h).toFixed(2)} A/h ${(A / h / m.cs[3 * c + 1]).toFixed(2)} ut ${(ut / speed).toFixed(3)} un ${(un / speed).toFixed(3)} cf ${(S.muW![c] * ut / m.wallD[c] / q0).toFixed(5)} mut ${((S.mut?.[c] ?? 0) / mu).toFixed(1)}`);
    }
    console.log(rows.sort().join("\n"));
  }
  if (process.env.NACA_PW && sol) {
    const S = sol as FlowSolution, m = S.mesh, al = attack * Math.PI / 180, wd = [Math.cos(al), 0, Math.sin(al)];
    const gp = new Float64Array(3 * m.nc); gradient(m, S.p, null, undefined, gp);
    const sum = [0, 0, 0, 0], area = [0, 0];
    for (let c = 0; c < m.nc; c++) {
      const A = m.wallA[c]; if (!A) continue;
      const n = [m.wallN[3 * c], m.wallN[3 * c + 1], m.wallN[3 * c + 2]], d = m.wallD[c], nd = n[0] * wd[0] + n[2] * wd[2];
      // least squares slope from the neighbours
      const M = [0, 0, 0, 0], rh = [0, 0];
      for (let j = m.ptr[c]; j < m.ptr[c + 1]; j++) { const k = m.adj[j], rx = m.cx[3 * k] - m.cx[3 * c], rz = m.cx[3 * k + 2] - m.cx[3 * c + 2], w = 1 / (rx * rx + rz * rz), dp = S.p[k] - S.p[c]; M[0] += w * rx * rx; M[1] += w * rx * rz; M[3] += w * rz * rz; rh[0] += w * rx * dp; rh[1] += w * rz * dp; }
      const det = M[0] * M[3] - M[1] * M[1]; let gx = 0, gz = 0;
      if (det > 1e-9 * (M[0] + M[3]) ** 2) { gx = (M[3] * rh[0] - M[1] * rh[1]) / det; gz = (M[0] * rh[1] - M[1] * rh[0]) / det; } else if (M[0] > M[3]) gx = rh[0] / M[0]; else if (M[3] > 0) gz = rh[1] / M[3];
      // nearest fuller neighbour's pressure
      let nb = c; for (let j = m.ptr[c]; j < m.ptr[c + 1]; j++) if (m.share[m.adj[j]] > m.share[nb]) nb = m.adj[j];
      sum[0] += (S.p[c] + d * (gp[3 * c] * n[0] + gp[3 * c + 2] * n[2])) * A * nd; sum[1] += S.p[c] * A * nd; sum[2] += (S.p[c] + d * (gx * n[0] + gz * n[2])) * A * nd; sum[3] += S.p[nb] * A * nd;
      area[0] += A * n[0]; area[1] += A * n[2];
    }
    const k = r.cdPressure / sum[0];
    const bins = Array.from({ length: 22 }, () => [0, 0, 0, 1e9, -1e9]);
    for (let c = 0; c < m.nc; c++) {
      const A = m.wallA[c]; if (!A) continue;
      const n = [m.wallN[3 * c], 0, m.wallN[3 * c + 2]], d = m.wallD[c], x = m.cx[3 * c] + d * n[0], b = bins[Math.max(0, Math.min(21, Math.floor(x * 20 + 1)))];
      const pw = S.p[c] + d * (gp[3 * c] * n[0] + gp[3 * c + 2] * n[2]), cp = pw / (0.5 * rho * speed * speed);
      b[0] += k * pw * A * (n[0] * wd[0] + n[2] * wd[2]); b[1] += cp * A; b[2] += A; b[3] = Math.min(b[3], cp); b[4] = Math.max(b[4], cp);
    }
    let run = 0;
    bins.forEach((b, i) => { if (b[2]) { run += b[0]; console.log(`  x ${((i - 1) / 20).toFixed(2)} cd ${b[0].toFixed(5)} sum ${run.toFixed(5)} cp mean ${(b[1] / b[2]).toFixed(3)} min ${b[3].toFixed(3)} max ${b[4].toFixed(3)}`); } });
    console.log(`  pressure drag: gauss carry ${(k * sum[0]).toFixed(5)}, cell value ${(k * sum[1]).toFixed(5)}, lsq carry ${(k * sum[2]).toFixed(5)}, fuller neighbour ${(k * sum[3]).toFixed(5)}; closure ${(area[0] / 1).toExponential(2)} ${area[1].toExponential(2)}`);
  }
  if (o.out && sol) {
    const f = fieldOf(sol), s = planeSlice(f, 1, 0, 1000, { lo: [-0.55, -0.6], hi: [0.55, 1.9] });
    // the slice runs z then x: the picture has x across and z up
    const W = s.nb, H = s.na, px = new Uint8Array(4 * W * H), top = 1.6 * speed;
    for (let j = 0; j < W; j++) for (let i = 0; i < H; i++) { const v = s.speed[j * s.na + i], k = 4 * (i * W + j); if (v === v) rampColor(v / top, px, k, 255); else px[k] = px[k + 1] = px[k + 2] = 245; px[k + 3] = 255; }
    writeFileSync(o.out, png(W, H, px));
    // total pressure lost, 0 to half the wind's
    const q0 = 0.5 * rho * speed * speed;
    for (let j = 0; j < W; j++) for (let i = 0; i < H; i++) { const v = s.speed[j * s.na + i], pp = s.p[j * s.na + i], k = 4 * (i * W + j); if (v === v) rampColor(Math.max(0, Math.min(1, (1 - (pp + 0.5 * rho * v * v) / q0) / 0.5)), px, k, 255); else px[k] = px[k + 1] = px[k + 2] = 245; px[k + 3] = 255; }
    writeFileSync(o.out.replace(".png", "-loss.png"), png(W, H, px));
  }
  // transition x/c of the upper and lower sides (chord along x from 0)
  const xtr = (up: boolean) => { const at = (r.transition?.sides ?? []).filter(x => (x.normal[2] > 0) === up && x.at).map(x => x.at![0] / (chord * 1e-3)); return at.length ? +Math.min(...at).toFixed(3) : 1; };
  const trans = r.transition ? { top: xtr(true), bot: xtr(false), sep: r.transition.sides.filter(x => x.separated).length, lam: +r.transition.laminar.toFixed(3) } : undefined;
  return { code, attack, ...(trans ? { trans } : {}), cl: r.cl, cd: r.cd, cm: r.cm, cdp: r.cdPressure, cdf: r.cdFriction, converged: r.converged, iterations: r.iterations, cells: r.cells, ms: r.ms, yplus: r.yplus, retried: r.retried, averaged: r.averaged };
}

if (process.argv[1]?.includes("flownaca")) {
  const code = process.env.NACA ?? "0012";
  for (const a of (process.env.NACA_A ?? "4").split(",").map(Number)) {
    const r = nacaRun(code, a, { re: env("NACA_RE", 1e6), cells: env("NACA_CELLS", 96), iterations: env("NACA_IT", 6000), side: env("NACA_SIDE", 24), log: true, tune: process.env.NACA_TUNE ? JSON.parse(process.env.NACA_TUNE) : undefined, out: process.env.NACA_PNG ? `${process.env.NACA_PNG}/naca${code}-a${a}.png` : undefined });
    console.log(JSON.stringify(r));
  }
}

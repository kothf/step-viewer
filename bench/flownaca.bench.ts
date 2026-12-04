// Flow analysis: NACA four-digit wing sections in the wind tunnel (`runTunnel` with `span`), lift and drag coefficients.
// node bench/run.mjs bench/flownaca.bench.ts   (NACA code, NACA_A angles "0,4,8", NACA_RE, NACA_CELLS per chord, NACA_IT, NACA_SIDE tunnel room in chords, NACA_PNG folder for pictures, NACA_TUNE json)
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { nacaWing } from "../src/flow/cases";
import { fieldOf, planeSlice, rampColor, type FlowSolution } from "../src/flow/plots";
import { runTunnel } from "../src/flow/tunnel";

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
    angle: attack ? { attack, slip: 0 } : undefined, speed, rho, mu, level: 7, length: 1, iterations: o.iterations ?? 1500, maxCells: 2e6, about: [250, 0, 0],
    grid: { cells: o.cells ?? 96 }, tune: o.tune,
  }, p => { if (o.log && p.stage === "solve" && p.iteration % 50 === 0) console.log(`  ${p.iteration} ${p.residual.toExponential(2)} cells ${p.cells}`); }, s => { sol = s; });
  if (o.out && sol) {
    const f = fieldOf(sol), s = planeSlice(f, 1, 0, 1000, { lo: [-0.55, -0.6], hi: [0.55, 1.9] });
    // the slice runs z then x: the picture has x across and z up
    const W = s.nb, H = s.na, px = new Uint8Array(4 * W * H), top = 1.6 * speed;
    for (let j = 0; j < W; j++) for (let i = 0; i < H; i++) { const v = s.speed[j * s.na + i], k = 4 * (i * W + j); if (v === v) rampColor(v / top, px, k, 255); else px[k] = px[k + 1] = px[k + 2] = 245; px[k + 3] = 255; }
    writeFileSync(o.out, png(W, H, px));
  }
  return { code, attack, cl: r.cl, cd: r.cd, cm: r.cm, cdp: r.cdPressure, cdf: r.cdFriction, converged: r.converged, iterations: r.iterations, cells: r.cells, ms: r.ms, yplus: r.yplus, retried: r.retried, averaged: r.averaged };
}

if (process.argv[1]?.includes("flownaca")) {
  const code = process.env.NACA ?? "0012";
  for (const a of (process.env.NACA_A ?? "4").split(",").map(Number)) {
    const r = nacaRun(code, a, { re: env("NACA_RE", 3e6), cells: env("NACA_CELLS", 96), iterations: env("NACA_IT", 1500), side: env("NACA_SIDE", 8), log: true, tune: process.env.NACA_TUNE ? JSON.parse(process.env.NACA_TUNE) : undefined, out: process.env.NACA_PNG ? `${process.env.NACA_PNG}/naca${code}-a${a}.png` : undefined });
    console.log(JSON.stringify(r));
  }
}

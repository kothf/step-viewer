// Reference problems of docs/FRS-topology.md section 4 (same set-up as bench/topo_ref.py).
import type { TopoProblem } from "./simp";

export type CaseName = "cantilever" | "mbb" | "bar" | "big";

export function referenceCase(name: CaseName): { p: TopoProblem; target: number } {
  const big = name === "big";
  if (big) name = "cantilever";
  const [nx, ny, nz, target] = big ? [120, 40, 12, 0.3] : name === "cantilever" ? [60, 20, 4, 0.3] : name === "mbb" ? [60, 20, 2, 0.5] : [80, 8, 8, 1];
  const nn = (nx + 1) * (ny + 1) * (nz + 1), node = (i: number, j: number, k: number) => i + (nx + 1) * (j + (ny + 1) * k);
  const held = new Uint8Array(3 * nn), f = new Float64Array(3 * nn);
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) {
    if (name === "mbb") held[3 * node(0, j, k)] = 1;
    else { const n = node(0, j, k); held[3 * n] = held[3 * n + 1] = held[3 * n + 2] = 1; }
    if (name === "bar") f[3 * node(nx, j, k) + 1] = -1 / ((ny + 1) * (nz + 1));
  }
  for (let k = 0; k <= nz; k++) {
    if (name === "cantilever") f[3 * node(nx, 0, k) + 1] = -1;
    if (name === "mbb") { held[3 * node(nx, 0, k) + 1] = 1; f[3 * node(0, ny, k) + 1] = -1; }
  }
  if (name === "mbb") for (let n = 0; n < nn; n++) held[3 * n + 2] = 1;
  return { p: { nx, ny, nz, h: 1, E0: 1, nu: 0.3, kind: new Uint8Array(nx * ny * nz).fill(1), held, f }, target };
}

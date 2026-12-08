// A sample sheet for the DWG tests and the offline check (bench/dwg.bench.ts).
import type { Prim } from "../../src/drawing/prims";

export function samplePrims(n = 0): Prim[] {
  const P: Prim[] = [
    { t: "l", p: [10, 10, 200, 10], pen: "thick", layer: "VISIBLE" },
    { t: "l", p: [10, 10, 10, 120.123456789], pen: "hidden", layer: "HIDDEN" },
    { t: "l", p: [20, 60, 180, 60], pen: "center", layer: "CENTER" },
    { t: "a", o: [100, 60], r: 25, a0: 0, a1: Math.PI * 2, pen: "thick", layer: "VISIBLE" },
    { t: "a", o: [100, 60], r: 40, a0: 0.3, a1: 2.1, pen: "thin", layer: "ANNOT" },
    { t: "p", p: [30, 30, 60, 30, 60, 50, 30, 50], pen: "thin", layer: "HATCH", closed: true },
    { t: "p", p: [150, 100, 160, 110, 170, 95, 185, 105], pen: "thin", layer: "ANNOT" },
    { t: "p", p: [200, 10, 197, 11, 197, 9], pen: "thin", layer: "ANNOT", closed: true, fill: true },
    { t: "t", x: 100, y: 130, s: "Section A-A", h: 5, al: "c", layer: "TEXT" },
    { t: "t", x: 20, y: 140, s: "Корпус Ø25 ±0,1", h: 3.5, al: "l", layer: "TEXT" },
    { t: "t", x: 205, y: 60, s: "120", h: 3.5, al: "r", layer: "ANNOT", rot: 90 },
  ];
  for (let i = 0; i < n; i++) P.push({ t: "l", p: [i % 400, (i * 7) % 280, (i % 400) + 3.25, ((i * 7) % 280) + 1.5], pen: "thin", layer: "VISIBLE" });
  return P;
}

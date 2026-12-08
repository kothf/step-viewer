// Writes a sample sheet as DWG (s.dwg, empty.dwg) and DXF 2000 (s.dxf) for the offline check with an independent reader:
//   node bench/run.mjs bench/dwg.bench.ts <out folder> [extra lines]
//   python3 bench/dwgcheck.py <out folder>   (needs LibreDWG's dwgread and dwg2dxf on PATH or in DWGTOOLS, and ezdxf; never shipped)
import { writeFileSync } from "node:fs";
import { entitiesDwg, sheetDwg, sheetsDwg } from "../src/drawing/dwg";
import { sheetDxf2000 } from "../src/drawing/output";
import { samplePrims } from "../tests/unit/dwgLib";

{
  const out = process.argv[2], n = +(process.argv[3] ?? 0);
  const P = samplePrims(n);
  const t0 = performance.now();
  const dwg = sheetDwg(P, 420, 297);
  const ms = performance.now() - t0;
  writeFileSync(`${out}/s.dwg`, dwg);
  writeFileSync(`${out}/s.dxf`, sheetDxf2000(P, 420, 297));
  writeFileSync(`${out}/empty.dwg`, sheetDwg([], 297, 210));
  // DW2: three sheets as layouts (the second one in model space too), and a flat 2D drawing on its own layers.
  const Q = samplePrims(40).slice(3);
  writeFileSync(`${out}/multi.dwg`, sheetsDwg([{ name: "Sheet1", prims: P, W: 420, H: 297 }, { name: "Лист 2", prims: Q, W: 297, H: 210 }, { name: "Model", prims: [], W: 210, H: 297 }], 1));
  writeFileSync(`${out}/multi.1.dxf`, sheetDxf2000(P, 420, 297));
  writeFileSync(`${out}/multi.2.dxf`, sheetDxf2000(Q, 297, 210));
  writeFileSync(`${out}/flat.dwg`, entitiesDwg([
    { kind: "line", a: [-30, -20], b: [50, -20], layer: "OUTLINE" }, { kind: "arc", c: [50, 0], r: 20, a0: -Math.PI / 2, a1: Math.PI / 2, layer: "OUTLINE" },
    { kind: "arc", c: [0, 0], r: 7, a0: 5.5, a1: 0.7, layer: "OUTLINE" },
    { kind: "circle", c: [10, 0], r: 5, layer: "OUTLINE" }, { kind: "poly", pts: [[-30, -20], [-30, 20], [50, 20]], closed: false, layer: "OUTLINE" },
    { kind: "line", a: [0, -20], b: [0, 20], layer: "BEND_UP" }], [-30, -20], [70, 20]));
  console.log(`dwg ${dwg.length} bytes, ${P.length} prims in ${ms.toFixed(1)} ms`);
}

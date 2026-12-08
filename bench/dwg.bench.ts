// Writes a sample sheet as DWG (s.dwg, empty.dwg) and DXF 2000 (s.dxf) for the offline check with an independent reader:
//   node bench/run.mjs bench/dwg.bench.ts <out folder> [extra lines]
//   python3 bench/dwgcheck.py <out folder>   (needs LibreDWG's dwgread and dwg2dxf on PATH or in DWGTOOLS, and ezdxf; never shipped)
import { writeFileSync } from "node:fs";
import { sheetDwg } from "../src/drawing/dwg";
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
  console.log(`dwg ${dwg.length} bytes, ${P.length} prims in ${ms.toFixed(1)} ms`);
}

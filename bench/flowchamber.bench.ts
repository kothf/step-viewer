// The fan test chamber (tests/human/fancat.mjs, a saved .mcadprt) as a flow region: does the region check close it?
// CH_H cell mm (3.1), CH_THIN, CH_ONLY "x,y,z;…" keeps only the lids at those points.
import { Modeller } from "../src/kernel/model";
import { simGeometry } from "../src/kernel/simgeo";
import { faceLids } from "../src/flow/lids";
import { modelRegion, type FlowRegion } from "../src/flow/region";
import { readRegion, regionParts } from "../src/flow/native";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { occ } from "../tests/unit/occ";
import { unpackPart } from "../src/model/file";
import { readFileSync } from "node:fs";

{
  const oc = await occ();
  const b = readFileSync(process.argv[2] ?? "/mnt/project-files/big-test/fans/Chamber.mcadprt");
  const doc = await unpackPart(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const keep = process.env.CH_ONLY?.split(";").map(k => k.split(",").map(Number)), outer = process.env.CH_OUT !== "0";
  const m = new Modeller(oc as never), r = m.evaluate(doc);
  for (const [id, s] of Object.entries(r.status ?? {})) if ((s as { error?: string }).error) console.log(id, s);
  const geo = simGeometry(oc as never, r.body!.shape, r.body!.faces, 0.05, 0.2);
  console.log("box", Array.from(geo.lo), Array.from(geo.hi), "faces", r.body!.names.length);
  const all = [];
  for (let f = 0; f < r.body!.names.length; f++) for (const l of faceLids(geo.tris, geo.face, f, 600).lids) all.push(l);
  const key = (l: { o: readonly number[] }) => l.o.map(v => v.toFixed(1)).join(",");
  const lids = all.filter((l, i) => all.findIndex(q => key(q) === key(l)) === i).filter(l => !outer || [0, 1, 2].some(a => (l.n[a] > 0.9 && Math.abs(l.o[a] - geo.hi[a]) < 0.01) || (l.n[a] < -0.9 && Math.abs(l.o[a] - geo.lo[a]) < 0.01))).filter(l => !keep || keep.some(k => Math.hypot(l.o[0] - k[0], l.o[1] - k[1], l.o[2] - k[2]) < 1));
  console.log("lids", lids.map(l => [l.o.map(v => +v.toFixed(1)), +l.r.toFixed(1), l.n.map(v => +v.toFixed(2))]));
  const h = +(process.env.CH_H ?? 3.1) * 1e-3;
  const t0 = performance.now();
  // CH_NATIVE = the desktop app's grid builder (mc-flow-mesh), far quicker on a big chamber
  let rg: FlowRegion;
  if (process.env.CH_NATIVE) {
    const dir = mkdtempSync(join(tmpdir(), "mcch-")), req = join(dir, "c.in"), res = join(dir, "c.out");
    const parts = regionParts(geo.tris, Array.from(geo.lo), Array.from(geo.hi), lids, h, { h, wallLevel: 1 });
    writeFileSync(req, Buffer.concat(parts.map(q => Buffer.from(q.buffer, q.byteOffset, q.byteLength))));
    execFileSync(process.env.CH_NATIVE, [req, res], { stdio: ["ignore", "ignore", "inherit"] });
    rg = readRegion(new Uint8Array(readFileSync(res)));
  } else rg = modelRegion(geo.tris, geo.lo, geo.hi, lids as never, { h, thin: process.env.CH_THIN ? +process.env.CH_THIN : undefined, close: !!process.env.CH_CLOSE });
  if (rg.leak) console.log("leak", Array.from(rg.leak, v => +(v * 1e3).toFixed(2)).join(" "));
  console.log(`h ${(h * 1e3).toFixed(2)}: cells ${rg.mesh.nc}, leak ${!!rg.leak}, volume ${(rg.volume * 1e3).toFixed(2)} L, lid areas ${rg.lidArea.map(a => (a * 1e6).toFixed(0))}, ${(performance.now() - t0).toFixed(0)} ms`);
}

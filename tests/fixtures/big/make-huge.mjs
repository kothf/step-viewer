// Makes a STEP file of any size for the desktop's native reader (no WebAssembly limit): K copies of a one-block
// STEP file (make-big.ts with N=1 M=1) side by side, each its own top-level product, by renumbering the
// entities and moving every CARTESIAN_POINT (points are absolute; directions stay). No OpenCASCADE needed.
// Run: node tests/fixtures/big/make-huge.mjs <block.step> <out.step> <copies>
import { readFileSync, openSync, writeSync, closeSync } from "node:fs";

const [src, out, kArg] = process.argv.slice(2);
const K = Number(kArg) || 1000;
const text = readFileSync(src, "latin1");
const data = text.slice(text.indexOf("DATA;") + 5, text.lastIndexOf("ENDSEC;"));
const head = text.slice(0, text.indexOf("DATA;") + 5);
const ents = data.split(/;\s*\n/).map(s => s.trim()).filter(s => s.startsWith("#"));
const max = Math.max(...ents.map(e => Number(/^#(\d+)/.exec(e)[1])));
const side = Math.ceil(Math.sqrt(K));
const fd = openSync(out, "w");
writeSync(fd, head + "\n");
for (let k = 0; k < K; k++) {
  const off = k * max, dx = (k % side) * 40, dy = Math.floor(k / side) * 30;
  const lines = [];
  for (const e of ents) {
    let s = e.replace(/#(\d+)/g, (_, n) => "#" + (Number(n) + off));
    s = s.replace(/'Block 1-1'/g, `'Block ${k + 1}'`);
    if (/^#\d+\s*=\s*CARTESIAN_POINT/.test(s)) {
      s = s.replace(/\(([-\d.E+]+),([-\d.E+]+),([-\d.E+]+)\)\)$/, (_, x, y, z) => `(${(Number(x) + dx).toPrecision(15).toUpperCase()},${(Number(y) + dy).toPrecision(15).toUpperCase()},${z}))`);
    }
    lines.push(s + ";");
  }
  writeSync(fd, lines.join("\n") + "\n");
}
writeSync(fd, "ENDSEC;\nEND-ISO-10303-21;\n");
closeSync(fd);
console.log(`${out}: ${K} blocks`);

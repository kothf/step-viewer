// Runs the human-style tests (real clicks, drags and keys on the packaged app, screenshots of each step) and
// writes report.md beside the screenshots. Serve dist/step-viewer first (HT_URL, default http://localhost:8123).
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const dir = dirname(fileURLToPath(import.meta.url));
const out = process.env.HT_OUT || "/mnt/project-files/gap-tests";
mkdirSync(out, { recursive: true });
const lines = [];
let fails = 0;
// `sim-all` = the structural test set: every structural analysis scenario, on made-up and on real models
const SIM_ALL = ["sim", "modal", "bonded", "loads2", "loads3", "refine", "section", "path", "cases", "relief", "bodymats", "thermalbodymats", "thermalinner", "thermaldiesplit", "simasm", "simbolt", "simweld", "simconn", "simasmmodal", "simextras", "simauto", "simprogress", "simprobe", "simprint", "simspot", "simmat", "set-engine", "set-shaft", "analysis2", "analysisux"];
const asked = process.argv.slice(2).flatMap(a => (a === "sim-all" ? SIM_ALL : [a]));
for (const f of (asked.length ? asked : ["sketch", "model", "asm", "asm2", "inplace", "select", "drawing", "keys", "keylayout", "polish", "polish2", "gtol", "attach", "clip", "drwmenu", "cutflow", "convert", "filletdim", "relicons", "vaultusers", "vault", "vault2", "vault3", "vault4", "vaultux", "vaultdrw", "modelpart", "sim", "results", "holepos", "snapref", "arcmeasure", "measure", "materials", "sketch3d", "sketch3dmodel", "mates", "mates2", "mates3", "mates4", "motion", "motion2", "references", "core", "core2", "core3", "extrude", "sketch2", "surface", "sheetmetal", "sheetmetal2", "sheetmetal3", "weldments", "weldments2", "weldments3", "drwexam", "drwexam2"])) {
  const r = spawnSync("node", [join(dir, `${f}.mjs`)], { encoding: "utf8", env: { ...process.env, HT_OUT: out } });
  const rows = (r.stdout + r.stderr).split("\n").filter(l => /^(PASS|FAIL) /.test(l));
  if (r.status) rows.push(`FAIL ${f}: the script stopped: ${(r.stderr.split("\n").find(l => /Error/.test(l)) ?? "").trim()}`);
  fails += rows.filter(l => l.startsWith("FAIL")).length;
  lines.push(`## ${f}`, "", ...rows.map(l => `- ${l.replace(/ \{.*$/, "")}`), "");
}
writeFileSync(join(out, "report.md"), `# Hands-on tests\n\n${lines.join("\n")}`);
console.log(lines.join("\n"));
process.exit(fails ? 1 : 0);

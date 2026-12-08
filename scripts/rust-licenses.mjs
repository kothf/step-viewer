// Writes src-tauri/notices/THIRD-PARTY-RUST.txt: every crate compiled into the desktop
// shell (Linux x86_64, or the target in RUST_TARGET), its version, licence and licence texts, for the .deb's
// /usr/share/doc/mobiuscad. Run after `cargo fetch` (the texts come from the crates' sources).
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(dirname(new URL(import.meta.url).pathname), "..");
const meta = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked",
  "--manifest-path", join(root, "src-tauri/Cargo.toml"), "--filter-platform", process.env.RUST_TARGET || "x86_64-unknown-linux-gnu"],
  { maxBuffer: 1 << 28 }).toString());
const used = new Set(meta.resolve.nodes.map(n => n.id));
const pkgs = meta.packages.filter(p => p.source && used.has(p.id)).sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
const out = [
  "Third-party Rust crates in the MöbiusCAD desktop shell",
  "========================================================",
  "",
  "The mobiuscad program is built from MöbiusCAD's own code (MIT) and the crates below.",
  "Each is listed with its licence as its authors declare it, followed by the licence",
  "and notice files it ships.",
  "",
];
let missing = 0;
for (const p of pkgs) {
  const dir = dirname(p.manifest_path);
  out.push("-".repeat(78), `${p.name} ${p.version}`, `Licence: ${p.license ?? p.license_file ?? "not declared"}`);
  if (p.repository) out.push(`Source: ${p.repository}`);
  const files = readdirSync(dir).filter(f => /^(licen[cs]e|copying|notice|copyright)/i.test(f)).sort();
  if (!files.length) missing++;
  for (const f of files) {
    try { out.push("", `--- ${f} ---`, readFileSync(join(dir, f), "utf8").trimEnd()); } catch { /* a folder */ }
  }
  out.push("");
}
mkdirSync(join(root, "src-tauri/notices"), { recursive: true });
writeFileSync(join(root, "src-tauri/notices/THIRD-PARTY-RUST.txt"), out.join("\n") + "\n");
console.log(`THIRD-PARTY-RUST.txt: ${pkgs.length} crates, ${missing} without a licence file of their own`);

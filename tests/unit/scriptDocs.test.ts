// The macro API reference (docs/FRS-scripting.md SC5, AT-SC5-1..4): the table in apiDocs.ts matches the
// objects a run hands out, every example runs, the examples type-check against the declarations, and
// docs/scripting-api.md and docs/mc.d.ts are what the table makes (UPDATE=1 rewrites them).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import { makeMc, type ScriptHost } from "../../src/script/api";
import { API, CONTEXT, PRELUDE, SECTIONS, declarations, membersOf, reference, type Owner } from "../../src/script/apiDocs";
import { EXAMPLES } from "../../src/script/macros";
import { occ } from "./occ";
import { buildAsmNode } from "./asmHost";

let modeller: Modeller | null = null;
const host: ScriptHost = {
  async build(doc: PartDoc) {
    modeller ??= new Modeller(await occ());
    const r = modeller.evaluate(doc);
    const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller.props(r.body) : null });
  },
  // Questions get their default (or a stand-in answer), so the mc.ask examples run (SC9a).
  async ask(q) {
    switch (q.kind) {
      case "value": return q.def ?? 10;
      case "text": return q.def ?? "text";
      case "choice": return q.def ?? q.options[0];
      case "yesno": return true;
      case "pick": return { faces: [], edges: [] };
      case "file": return { name: "holes.csv", text: "x,y\n10,20\n" };
      case "model": return { name: "box.step", ...(await boxBrep()) };
    }
  },
  async exportFile(r) { return { name: r.name, size: 100 }; },
  buildAsm: buildAsmNode,
  // A stand-in solve, so the study examples run without the solver (SC12d; tests/unit/scriptSim.test.ts solves for real).
  async solve(_doc, study) {
    return { study, kind: "static", passes: 3, converged: true, errorPct: 0.4, seconds: 1, maxStress: 12, maxDisplacement: 0.01, safetyFactor: 19.6, reaction: [0, 0, 100] };
  },
  // A stand-in vault answers every query with the one file (SC12c).
  async vault(r) {
    switch (r.op) {
      case "search": case "files": return [vaultFile];
      case "file": return vaultFile;
      case "history": return [{ version: 1, revision: null, state: "Draft", date: "2026-12-13", user: "Andrey", comment: "First" }];
      default: return [];
    }
  },
};

const vaultFile = { id: "f1", path: "Parts/Bracket.mcadprt", name: "Bracket.mcadprt", folder: "Parts", kind: "part", version: 1, revision: null, state: "Draft", checkedOutBy: null, mine: false, date: "2026-12-13", user: "Andrey", comment: "First", card: {} };
const vaultIntro = { name: "Shop", user: "Andrey", current: vaultFile, latestShown: true, commentRequired: false, canCheckOut: true };

/** A BREP of a 20 mm cube, the stand-in answer to `part.insert()`. */
async function boxBrep() {
  const { mc } = makeMc(null, host, { version: "dev", log: () => {} });
  const q = mc.newPart("Box");
  const k = q.sketch("XY"); k.rect(0, 0, 20, 20);
  q.extrude(k, 20);
  modeller ??= new Modeller(await occ());
  const r = modeller.evaluate(q.json() as PartDoc);
  return modeller.brepText(r.body!);
}

/** Every key of an object a run hands out, own and inherited (not Object's). */
function keysOf(o: object): string[] {
  const out = new Set<string>();
  for (let x: object | null = o; x && x !== Object.prototype; x = Object.getPrototypeOf(x))
    for (const k of Object.getOwnPropertyNames(x)) if (k !== "constructor" && k !== "toString" && k !== "toJSON") out.add(k);
  return [...out].sort();
}

test("AT-SC5-1 the reference names every member a run hands out, and nothing else", () => {
  const { mc } = makeMc(null, host, { version: "dev", log: () => {} });
  const p = mc.newPart("P");
  const s = p.sketch("XY"); s.rect(0, 0, 10, 10);
  const f = p.extrude(s, 5);
  const d = mc.drawing();
  const { mc: mc2 } = makeMc(null, host, { version: "dev", log: () => {} });
  const a = mc2.newAsm("A");
  const c = a.insert(a.newPart("Q"));
  const { mc: mc3 } = makeMc(null, host, { version: "dev", log: () => {}, vault: vaultIntro });
  const handles: [Owner, object][] = [["Vault", mc3.vault!], ["Mc", mc], ["Ask", mc.ask], ["Part", p], ["Sketch", s], ["Feature", f], ["Drawing", d], ["Asm", a], ["Component", c], ["Study", p.newStudy()]];
  for (const [owner, obj] of handles) {
    const documented = membersOf(owner).map(x => x.name).sort();
    const real = keysOf(obj);
    assert.deepEqual(documented, real, owner);
  }
  // Every handle member has an example; every section has members.
  for (const x of API) if (CONTEXT[x.owner] && !x.ex) assert.fail(`${x.owner}.${x.name} has no example`);
  for (const sec of SECTIONS) assert.ok(API.some(x => x.owner === sec.owner), sec.owner);
});

test("AT-SC5-2 every member example runs after its start", async () => {
  const bad: string[] = [];
  for (const x of API) {
    if (!x.ex) continue;
    const code = `${PRELUDE[CONTEXT[x.owner]!]}\n${x.ex}`;
    const r = await runMacro(code, null, host, () => {}, "dev", undefined, undefined, undefined, undefined, undefined, vaultIntro);
    if (!r.ok) bad.push(`${x.owner}.${x.name}: ${r.error} (line ${r.line})`);
  }
  assert.deepEqual(bad, []);
});

const ts = createRequire(import.meta.url)("typescript") as typeof import("typescript");

/** Type errors of snippets compiled against the declarations, each in an async function of its own. */
function typeErrors(snippets: { name: string; code: string }[]) {
  const files = new Map<string, string>([["/mc.d.ts", declarations()]]);
  snippets.forEach((s, i) => files.set(`/s${i}.ts`, `export {};\nasync function run${i}() {\n${s.code}\n}\nvoid run${i};\n`));
  const opts: import("typescript").CompilerOptions = { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, lib: ["lib.es2022.d.ts"], types: [], noImplicitAny: false };
  const base = ts.createCompilerHost(opts);
  const chost: import("typescript").CompilerHost = {
    ...base,
    fileExists: f => files.has(f) || base.fileExists(f),
    readFile: f => files.get(f) ?? base.readFile(f),
    getSourceFile: (f, v) => files.has(f) ? ts.createSourceFile(f, files.get(f)!, v) : base.getSourceFile(f, v),
  };
  const prog = ts.createProgram([...files.keys()], opts, chost);
  return ts.getPreEmitDiagnostics(prog).map(d => {
    const i = d.file ? +d.file.fileName.replace(/\D/g, "") : -1;
    const msg = ts.flattenDiagnosticMessageText(d.messageText, "\n");
    const line = d.file && d.start != null ? d.file.getLineAndCharacterOfPosition(d.start).line - 1 : -1;
    return `${d.file?.fileName === "/mc.d.ts" ? "mc.d.ts" : snippets[i]?.name} line ${line}: ${msg}`;
  });
}

test("AT-SC5-3 the examples type-check against the declarations", () => {
  const snippets = [
    ...API.filter(x => x.ex).map(x => ({ name: `${x.owner}.${x.name}`, code: `${PRELUDE[CONTEXT[x.owner]!]}\n${x.ex}` })),
    ...EXAMPLES.map(e => ({ name: `example ${e.id}`, code: e.code })),
  ];
  assert.deepEqual(typeErrors(snippets), []);
  // A wrong call is an error, so the check above means something.
  assert.ok(typeErrors([{ name: "wrong", code: `mc.part!.extrude(5, "x", 3);` }]).length > 0);
});

test("AT-SC5-4 docs/scripting-api.md and docs/mc.d.ts are made from the table", () => {
  const files: [string, string][] = [["docs/scripting-api.md", reference()], ["docs/mc.d.ts", declarations()]];
  for (const [path, text] of files) {
    if (process.env.UPDATE) writeFileSync(path, text);
    assert.equal(readFileSync(path, "utf8"), text, `${path} is out of date: run UPDATE=1 npm run test:unit -- scriptDocs`);
  }
});

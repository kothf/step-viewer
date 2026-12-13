// Questions and files in macros (docs/FRS-scripting.md SC9a, AT-SC9-1..7): mc.ask with a stand-in person,
// part.export / asm.export with a stand-in page, part.insert, and the pure helpers the page uses.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { PartDoc } from "../../src/model/types";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { readValue, exportFileName, stlBytes, threeMfBytes, type AskRequest, type ExportRequest } from "../../src/script/ask";
import { unzipLimited } from "../../src/model/zip";

const noBuild = async () => { throw new Error("no build here"); };

/** A host whose person answers from a list, and whose page records what it was asked to export. */
function hostOf(answers: unknown[] = []) {
  const asked: AskRequest[] = [], exports: ExportRequest[] = [];
  const host: ScriptHost = {
    build: noBuild as never,
    async ask(q) { asked.push(q); return answers.shift() ?? null; },
    async exportFile(r) { exports.push(r); return { name: r.name, size: 42 }; },
  };
  return { host, asked, exports };
}

const PLATE = `const p = mc.newPart("Plate");
const s = p.sketch("XY");
s.rect(0, 0, 100, 60);
const plate = p.extrude(s, 20);`;

test("AT-SC9-1 a typed value is read with its unit and checked against the limits", () => {
  const q = { kind: "value", prompt: "W?", unit: "mm", min: 5, max: 200 } as const;
  assert.deepEqual(readValue("2 in", q), { value: 50.8 });
  assert.deepEqual(readValue("12", q), { value: 12 });
  assert.deepEqual(readValue("", q), { error: "Enter a value" });
  assert.deepEqual(readValue("abc", q), { error: "Not a number or a size with a unit" });
  assert.deepEqual(readValue("1", q), { error: "At least {n}", params: { n: "5 mm" } });
  assert.deepEqual(readValue("1 m", q), { error: "At most {n}", params: { n: "200 mm" } });
  assert.deepEqual(readValue("30 deg", { kind: "value", prompt: "A?", unit: "deg" }), { value: 30 });
  assert.deepEqual(readValue("0.5 rad", { kind: "value", prompt: "A?", unit: "deg" }), { value: +(0.5 * 180 / Math.PI).toPrecision(12) });
  assert.deepEqual(readValue("3 * 4", { kind: "value", prompt: "N?", unit: "none" }), { value: 12 });
});

test("AT-SC9-2 answers drive the model; a cancelled question stops the run and changes nothing", async () => {
  const { host, asked } = hostOf([35, "Aluminium 6061", true, "PL-7"]);
  const r = await runMacro(`${PLATE}
const t = await mc.ask.value("Thickness?", 20, { min: 1 });
p.edit(plate, { depth: t });
p.material = await mc.ask.choice("Material?", ["Steel C45 (normalized)", "Aluminium 6061"]);
if (await mc.ask.yesNo("Round the corners?")) p.fillet(plate.edges("sides"), 3);
p.props.partNumber = await mc.ask.text("Part number?");`, null, host, () => {});
  assert.ok(r.ok, r.error);
  assert.deepEqual(asked.map(q => q.kind), ["value", "choice", "yesno", "text"]);
  assert.deepEqual(asked[0], { kind: "value", prompt: "Thickness?", unit: "mm", def: 20, min: 1 });
  const doc = r.doc as PartDoc;
  const ex = doc.features.find(f => f.type === "extrude") as { depth: { v: number } };
  assert.equal(ex.depth.v, 35);
  assert.equal(doc.material?.name, "Aluminium 6061");
  assert.ok(doc.features.some(f => f.type === "fillet"));
  assert.equal(doc.props?.partNumber, "PL-7");

  const c = hostOf([]);
  const r2 = await runMacro(`${PLATE}\nconst t = await mc.ask.value("Thickness?");\np.edit(plate, { depth: t });`, null, c.host, () => {});
  assert.equal(r2.ok, false);
  assert.equal(r2.error, "Cancelled");
});

test("AT-SC9-3 questions refuse bad calls before asking, and a run without a person cannot ask", async () => {
  const bad = async (code: string) => {
    const { host, asked } = hostOf(["x"]);
    const r = await runMacro(`${PLATE}\n${code}`, null, host, () => {});
    assert.equal(r.ok, false, code);
    assert.equal(asked.length, 0, code);
    return r.error!;
  };
  assert.match(await bad(`await mc.ask.value("")`), /needs its text/);
  assert.match(await bad(`await mc.ask.value("W?", 5, { unit: "in" })`), /unit "in"/);
  assert.match(await bad(`await mc.ask.value("W?", 5, { min: 9, max: 2 })`), /min is above max/);
  assert.match(await bad(`await mc.ask.value("W?", 5, { step: 1 })`), /unknown option "step"/);
  assert.match(await bad(`await mc.ask.choice("M?", ["A"])`), /2 to 50 options/);
  assert.match(await bad(`await mc.ask.choice("M?", ["A", "A"])`), /listed twice/);
  assert.match(await bad(`await mc.ask.choice("M?", ["A", "B"], "C")`), /not one of the options/);
  assert.match(await bad(`await mc.ask.pick("P?", { count: 0 })`), /count is a whole number/);
  assert.match(await bad(`await mc.ask.file("F?", { accept: ["exe"] })`), /accept lists/);

  const noAsk: ScriptHost = { build: noBuild as never };
  const r = await runMacro(`await mc.ask.yesNo("Go?")`, null, noAsk, () => {});
  assert.equal(r.ok, false);
  assert.equal(r.error, "This run cannot ask questions");

  // An answer that is not one of the options is refused, whatever the page sends.
  const { host } = hostOf(["Z"]);
  const r3 = await runMacro(`await mc.ask.choice("M?", ["A", "B"])`, null, host, () => {});
  assert.equal(r3.error, "The answer is not one of the options");
});

test("AT-SC9-4 picks come back like the selection; a file comes back with its text", async () => {
  const { host, asked } = hostOf([{ faces: ["f1:top", 7], edges: [["f1:top", "f1:side:a"], ["bad"]] }, { name: "holes.csv", text: "x,y\n10,20\n" }]);
  const r = await runMacro(`${PLATE}
const sel = await mc.ask.pick("Pick edges", { kind: "edge", count: 2 });
const f = await mc.ask.file("Holes?", { accept: [".CSV"] });
return [sel, f.name, f.text.split("\\n").length];`, null, host, () => {});
  assert.ok(r.ok, r.error);
  assert.deepEqual(asked[0], { kind: "pick", prompt: "Pick edges", what: "edge", count: 2 });
  assert.deepEqual(asked[1], { kind: "file", prompt: "Holes?", accept: ["csv"] });
  assert.equal(r.value, JSON.stringify([{ faces: [{ face: "f1:top" }], edges: [{ faces: ["f1:top", "f1:side:a"] }] }, "holes.csv", 3]));

  const none = hostOf([]);
  const r2 = await runMacro(`await mc.ask.pick("Pick")`, null, none.host, () => {});
  assert.match(r2.error!, /picking works on a part/);
});

test("AT-SC9-5 exports name their files, refuse a repeated name and a bad format", async () => {
  const { host, exports } = hostOf();
  const r = await runMacro(`${PLATE}
const a = await p.export("step");
const b = await p.export("STL", { name: "plate-coarse", quality: "coarse" });
const c = await p.export("3mf", { name: "Plate.3MF" });
return [a.name, b.name, c.name, a.size];`, null, host, () => {});
  assert.ok(r.ok, r.error);
  assert.equal(r.value, JSON.stringify(["Plate.step", "plate-coarse.stl", "Plate.3MF", 42]));
  assert.deepEqual(exports.map(e => [e.of, e.format, e.quality]), [["part", "step", "fine"], ["part", "stl", "coarse"], ["part", "3mf", "fine"]]);
  // The page gets the part as it was when export() was called.
  assert.ok((exports[0].doc as PartDoc).features.some(f => f.type === "extrude"));

  const bad = async (code: string) => (await runMacro(`${PLATE}\n${code}`, null, hostOf().host, () => {})).error ?? "";
  assert.match(await bad(`await p.export("step"); await p.export("step");`), /saves Plate\.step already/);
  assert.match(await bad(`await p.export("obj")`), /format "obj"/);
  assert.match(await bad(`await p.export("dxf")`), /not sheet metal/);
  assert.match(await bad(`await p.export("stl", { quality: "best" })`), /quality "best"/);
  assert.match(await bad(`await p.export("stl", { name: "a/b" })`), /file name is text without/);

  const asm = hostOf();
  const r2 = await runMacro(`const a = mc.newAsm("Frame");
const q = a.newPart("Pin"); const k = q.sketch("XY"); k.circle(0, 0, 4); q.extrude(k, 30);
a.insert(q);
const f = await a.export("stl");
let msg = ""; try { await a.export("dxf"); } catch (e) { msg = e.message; }
return [f.name, msg];`, null, asm.host, () => {});
  assert.ok(r2.ok, r2.error);
  assert.equal(JSON.parse(r2.value!)[0], "Frame.stl");
  assert.match(JSON.parse(r2.value!)[1], /flat pattern of a sheet metal part/);
  assert.equal(asm.exports[0].of, "asm");

  assert.equal(exportFileName(undefined, "Plate: v2", "step"), "Plate_ v2.step");
  assert.equal(exportFileName(undefined, "", "stl"), "export.stl");
});

test("AT-SC9-6 part.insert adds the chosen file as an Insert body feature", async () => {
  const { host, asked } = hostOf([{ name: "bracket.step", brep: "DBRep_DrawableShape …", solids: 1, faces: 6 }, { name: "skin.igs", brep: "x", solids: 0, faces: 3 }]);
  const r = await runMacro(`${PLATE}
const b = await p.insert(undefined, { name: "Bracket" });
const s2 = await p.insert("Choose the skin");
return [b.name, s2.name];`, null, host, () => {});
  assert.ok(r.ok, r.error);
  assert.equal(asked[0].prompt, "Choose a STEP, IGES or BREP file to insert");
  const feats = (r.doc as PartDoc).features.filter(f => f.type === "import") as { name: string; file: string; heal?: boolean }[];
  assert.deepEqual(feats.map(f => [f.name, f.file, !!f.heal]), [["Bracket", "bracket.step", false], [feats[1].name, "skin.igs", true]]);
});

test("AT-SC9-7 STL and 3MF bytes hold the triangles they were given", async () => {
  const tri = { pos: new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10]), idx: new Uint32Array([0, 2, 1, 0, 1, 3]) };
  const stl = stlBytes([tri, tri], "Plate");
  assert.equal(stl.length, 84 + 50 * 4);
  const dv = new DataView(stl.buffer);
  assert.equal(dv.getUint32(80, true), 4);
  // First triangle (0, 2, 1) faces −Z.
  assert.deepEqual([dv.getFloat32(84, true), dv.getFloat32(88, true), dv.getFloat32(92, true)], [0, 0, -1]);
  assert.match(new TextDecoder().decode(stl.slice(0, 40)), /binary STL from Plate/);

  const mf = await threeMfBytes([tri], "Plate & pin");
  const files = await unzipLimited(mf.buffer.slice(mf.byteOffset, mf.byteOffset + mf.byteLength) as ArrayBuffer);
  assert.ok(files.has("[Content_Types].xml") && files.has("_rels/.rels"));
  const model = new TextDecoder().decode(files.get("3D/3dmodel.model"));
  assert.equal(model.match(/<vertex /g)?.length, 4);
  assert.equal(model.match(/<triangle /g)?.length, 2);
  assert.match(model, /Plate &amp; pin/);
});

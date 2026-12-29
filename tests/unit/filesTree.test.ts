import test from "node:test";
import assert from "node:assert/strict";
import { besideBoard, fileKind, mergeKids, rowsOf, type FileNode } from "../../src/files/tree";

const f = (name: string) => ({ name, handle: { kind: "file", name } as unknown as FileSystemHandle });
const d = (name: string) => ({ name, handle: { kind: "directory", name } as unknown as FileSystemHandle });
const folder = (...kids: ReturnType<typeof f>[]): FileNode => { const n: FileNode = { name: "P", path: "", dir: true, handle: d("P").handle, parent: null, open: true }; mergeKids(n, kids); return n; };
const paths = (r: { rows: { node: FileNode }[] }) => r.rows.map(x => x.node.path);

test("files are told apart by their ending", () => {
  const of = (...n: string[]) => n.map(x => fileKind(x).opens).join();
  assert.equal(of("a.mcadprt", "b.STEP", "c.sldasm", "d.gtl", "e.drl", "f.3mf"), "yes,yes,yes,yes,yes,yes");
  assert.equal(of("readme.txt", "set.zip", "powers.csv", "x.json"), "maybe,maybe,maybe,maybe");
  assert.equal(of("photo.jpg", "a.docx", "noending"), "no,no,no");
});

test("folders come first, 2 before 10; other programs' files are counted, hidden ones are not", () => {
  const p = folder(f("part10.mcadprt"), f("part2.mcadprt"), d("sub"), f("photo.jpg"), f(".secret"), d(".git"), f("readme.txt"));
  const r = rowsOf(p, { all: false, filter: "" });
  assert.deepEqual(paths(r), ["sub", "part2.mcadprt", "part10.mcadprt"]);
  assert.equal(r.left, 2);
  assert.equal(rowsOf(p, { all: true, filter: "" }).rows.length, 7);
});

test("reading a folder again keeps what is unfolded and says whether it changed", () => {
  const p = folder(d("sub"), f("a.step")), sub = p.kids![0];
  sub.open = true; mergeKids(sub, [f("in.step")]);
  assert.equal(mergeKids(p, [d("sub"), f("a.step")]), false);
  assert.equal(mergeKids(p, [d("sub"), f("b.step")]), true);
  assert.equal(p.kids![0], sub);
  assert.deepEqual(paths(rowsOf(p, { all: false, filter: "" })), ["sub", "sub/in.step", "b.step"]);
});

test("a filter shows matches with the folders above them, and folders by their own name", () => {
  const p = folder(d("models"), d("empty"), f("cube.step")), m = p.kids!.find(k => k.name === "models")!;
  mergeKids(m, [f("Bracket.step"), f("pin.step")]);
  assert.deepEqual(paths(rowsOf(p, { all: false, filter: "BRACK" })), ["models", "models/Bracket.step"]);
  assert.deepEqual(paths(rowsOf(p, { all: false, filter: "mod" })), ["models"]);
  assert.deepEqual(paths(rowsOf(p, { all: false, filter: "zzz" })), []);
});

test("a board layer brings the folder's other layers and drill files, nothing else", () => {
  const p = folder(f("b.gtl"), f("b.gbl"), f("b.drl"), f("drill.txt"), f("b.step"), f("old.zip"), f("notes.docx"));
  const top = p.kids!.find(k => k.name === "b.gtl")!, step = p.kids!.find(k => k.name === "b.step")!;
  assert.deepEqual(besideBoard(top).map(k => k.name).sort(), ["b.drl", "b.gbl", "drill.txt"]);
  assert.deepEqual(besideBoard(step), []);
});

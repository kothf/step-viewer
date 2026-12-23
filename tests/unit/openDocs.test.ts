import test from "node:test";
import assert from "node:assert/strict";
import type { DocTab } from "../../src/docTabs";

// The language module reads the page's address and storage when it loads.
Object.assign(globalThis, { location: { search: "?lang=en" }, localStorage: { getItem: () => null, setItem() {} } });
const { docRows, modelWhy, openDocs } = await import("../../src/openDocs");
const { openTypes } = await import("../../src/openTypes");

const tab = (kind: DocTab["kind"], state: unknown) => ({ id: kind, kind, label: "", state }) as DocTab;

test("open documents: parked parts, assemblies and model files, never drawings or the live tab", () => {
  const part = { name: "Pin", features: [{}] }, asm = { name: "Stage", components: [] };
  const docs = openDocs([
    tab("part", { store: { doc: part }, fileName: "" }), tab("asm", { doc: asm, fileName: "stage v2.mcadasm" }),
    tab("model", { name: "gear.stp", data: new ArrayBuffer(4) }), tab("model", { name: "gear.stl", data: new ArrayBuffer(4) }),
    tab("drawing", {}), tab("part", null),
  ]);
  assert.deepEqual(docs.map(d => d.name), ["Pin.mcadprt", "stage v2.mcadasm", "gear.stp", "gear.stl"]);
  const taken: string[] = [];
  const rows = docRows(docs, o => (o.asm ? "the assembly is empty" : ""), o => taken.push(o.name));
  // The ones that can go in come first; the others keep their reason.
  assert.deepEqual(rows.map(r => [r[0], !!r[2].why]), [["Pin.mcadprt", false], ["gear.stp", false], ["stage v2.mcadasm", true], ["gear.stl", true]]);
  rows[1][1]();
  assert.deepEqual(taken, ["gear.stp"]);
  assert.equal(modelWhy("A.IGES"), "");
  assert.match(modelWhy("a.sldprt"), /STEP/);
});

test("the desktop file dialog names the types of a command that reads other files", () => {
  assert.deepEqual(openTypes(".dxf").map(x => Object.values(x.accept!)[0]), [["dxf"], ["*"]]);
  assert.deepEqual(Object.values(openTypes("image/png,image/jpeg,image/svg+xml")[0].accept!)[0], ["png", "jpg", "jpeg", "svg"]);
  assert.deepEqual(openTypes("").length, 1);
  assert.ok(openTypes(".mcadprt,.step").length > 3);
});

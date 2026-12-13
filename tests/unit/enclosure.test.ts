// Board in enclosure (docs/FRS-ai.md AI6, AT-AI6-1..2): clashes, gaps, the board's edge and the mounting holes of
// tests/fixtures/ai/board-box.mcadasm, built the way the app shows it (each part meshed, placed by its component).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import { unpackAsm } from "../../src/asm/file";
import type { PartDoc } from "../../src/model/types";
import { checkEnclosure, guessRoles, screwFor } from "../../src/ai/enclosure";
import type { EncComp, EncResult } from "../../src/ai/enclosure";
import { occ } from "./occ";

async function comps(): Promise<EncComp[]> {
  const buf = readFileSync("tests/fixtures/ai/board-box.mcadasm");
  const d = await unpackAsm(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const m = new Modeller(await occ());
  const out: EncComp[] = [];
  for (const c of d.components) {
    const e = d.parts[c.part];
    const r = m.evaluate(e.doc as PartDoc);
    assert.ok(r.body, `${e.name} builds`);
    const data = analyzeMesh(m.mesh(r.body, e.name, [0.7, 0.7, 0.7]) as never);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
    geo.setIndex(new THREE.BufferAttribute(data.index, 1));
    const t = c.tf;
    const mat = new THREE.Matrix4().set(t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7], t[8], t[9], t[10], t[11], 0, 0, 0, 1);
    out.push({ id: c.id, name: c.name, meshes: [{ geo, m: mat, data }] });
  }
  return out;
}

const all = comps();
const byName = (cs: EncComp[], n: string) => cs.find(c => c.name === n)!.id;

test("AT-AI6-1 roles are guessed and parts entering or near the walls are found", async () => {
  const cs = await all;
  const roles = guessRoles(cs);
  assert.equal(roles.board, byName(cs, "Board"));
  assert.deepEqual(roles.enclosure, [byName(cs, "Box")]);
  const r = checkEnclosure(cs, roles, 1) as EncResult;
  assert.ok(!("problem" in r));
  assert.equal(r.plate.axis, 2);
  assert.ok(Math.abs(r.plate.t - 1.6) < 1e-6);
  assert.equal(r.plate.down, 1, "the floor is under the board");
  assert.ok(r.floor !== null && Math.abs(r.floor - 3) < 0.01, `floor gap ${r.floor}`);
  const crit = r.findings.filter(f => f.level === "critical");
  assert.deepEqual(crit.map(f => f.name), ["J1"], "J1 goes through the wall");
  const at = crit[0].pts?.[0];
  assert.ok(at && Math.abs(Math.abs(at[0]) - 64) < 2, `Locate marks the wall J1 goes through: ${JSON.stringify(at)}`);
  const warn = r.findings.filter(f => f.level === "warning");
  assert.deepEqual(warn.map(f => f.name), ["C1"]);
  assert.ok(Math.abs(warn[0].d! - 0.5) < 0.05, `C1 gap ${warn[0].d}`);
  assert.equal(r.nearest?.name, "C1");
  assert.ok(r.tallest && r.tallest.name === "C1" && Math.abs(r.tallest.h - 20) < 0.01);
  assert.equal(r.tallest.room, null, "the box is open on top");
  // the board's outline comes nearest the post under one corner hole (2 mm), not the walls (13 mm)
  assert.ok(r.edge && Math.abs(r.edge.d - 2) < 0.05, `edge ${r.edge?.d}`);
});

test("AT-AI6-2 mounting holes: one on its post, three need 3 mm standoffs for M3", async () => {
  const cs = await all;
  const r = checkEnclosure(cs, guessRoles(cs), 1) as EncResult;
  assert.equal(r.holes.length, 4);
  for (const h of r.holes) {
    assert.ok(Math.abs(h.d - 3.2) < 0.01);
    assert.equal(h.screw, "M3");
    const onPost = Math.abs(h.at[0] + 45) < 0.01 && Math.abs(h.at[1] + 25) < 0.01;
    if (onPost) assert.equal(h.status, "seated", "hole on the post");
    else { assert.equal(h.status, "needs"); assert.ok(h.h !== null && Math.abs(h.h - 3) < 0.01, `standoff ${h.h}`); }
  }
});

test("screwFor and refusals", async () => {
  assert.equal(screwFor(3.2), "M3");
  assert.equal(screwFor(3.4), "M3");
  assert.equal(screwFor(4.3), "M4");
  assert.equal(screwFor(1), "");
  const cs = await all;
  assert.deepEqual(checkEnclosure(cs, { board: "", enclosure: [] }, 1), { problem: "Choose the board" });
  assert.deepEqual(checkEnclosure(cs, { board: byName(cs, "Board"), enclosure: [] }, 1), { problem: "Choose the enclosure" });
  const r = checkEnclosure(cs, { board: byName(cs, "U1"), enclosure: [byName(cs, "Box")] }, 1);
  assert.ok("problem" in r && r.problem.includes("no flat board"));
});

// Tubes and their sockets in the Toolbox: which socket takes which pins, and that every pin stands in a contact.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FASTENERS, fastenerInfo, fastenerPart, fastenerSizes, type FastenerKind } from "../../src/asm/fasteners";
import { applyPoint } from "../../src/asm/math";
import { panelSteps } from "../../src/asm/panelParts";
import { SOCKET_TABLES, SOCKETS_BELOW } from "../../src/asm/sockets";
import { plugOf, socketTakes, socketsFor, tubeInSocket } from "../../src/asm/socketFit";
import { Modeller } from "../../src/kernel/model";
import { occ } from "./occ";

test("socket fit: each base finds its own sockets and no others", () => {
  const first = (k: FastenerKind, s: string) => socketsFor(k, s)[0];
  for (const [k, s, want] of [["nixt", "ZM1020", "sk13"], ["nixs", "ZM1040", "sk13"], ["nixs", "IN-8", "sk27"], ["nixt", "IN-2", "sk27"], ["nixs", "IN-18", "sk31"], ["nixt", "IN-4", "sk31"], ["nixr", "IN-12A", "sk31a"], ["vfdr", "IV-22", "sk31a"], ["nixr", "ZM1162", "sk136"],
    ["nixbt", "IN-1", "sk11m"], ["nixbt", "CD12", "sk12"], ["e1t", "E1T", "sk12"], ["nixbt", "CD11", "sk14"], ["nixt", "7009", "sk11"], ["nixs", "B-7971", "sk17"], ["nixs", "B-8971", "sk17a"], ["nixs", "CK8754", "sk10"], ["nixs", "B-5440", "sk185"], ["nixs", "B-5750S", "sk207"], ["vfd", "IV-12", "sk10p"],
    ["dekb", "A-101", "sk30"], ["dekb", "OG-4", "sock8"], ["dekg", "A-107", "sk27"], ["eye9", "EM84", "sock9"], ["eyeb", "6E5C", "sock8"], ["eyeb", "6E5", "sk6"], ["tube9", "ECC83", "sock9"], ["tubem", "6P45S", "skm"], ["tube7", "6X4", "sk7"], ["tube4", "300B", "sk4"]] as [FastenerKind, string, string][]) assert.equal(first(k, s), want, `${k} ${s}`);
  assert.ok(!socketTakes("sock8", "eye9", "EM84") && !socketTakes("sk13", "nixt", "IN-4") && !socketTakes("sk31", "nixt", "ZM1020"));
  // Leads are soldered in: no socket is offered.
  for (const [k, s] of [["nixs", "IN-14"], ["nixbar", "IN-9"], ["nixbar", "IN-13"], ["neon", "NE-2"], ["neon", "MTX-90"], ["vfd", "IV-11"], ["tubew8", "6N16B"]] as [FastenerKind, string][]) { assert.equal(plugOf(k, s), null, s); assert.deepEqual(socketsFor(k, s), []); }
});

test("socket fit: in every socket offered, each pin of the tube stands in a contact and its key in the middle hole", () => {
  let n = 0;
  for (const f of FASTENERS.filter(f => ["Indicators", "Tubes"].includes(f.group))) for (const s of fastenerSizes(f.kind)) for (const sock of socketsFor(f.kind, s)) {
    const model = Object.keys(SOCKET_TABLES[sock])[0], x = SOCKET_TABLES[sock][model].x, tf = tubeInSocket(sock, model, f.kind, s), steps = panelSteps(sock, x).filter(q => !q.off);
    const contacts = steps.filter(q => q.name === "Contacts").flatMap(q => q.pins!.at.map(([a, b]) => ({ a, b, d: q.pins!.d as number, z0: q.z.v, z1: q.z.v + q.l.v })));
    // The ceramic jumbo socket is drawn without its contacts.
    if (contacts.length) for (const p of plugOf(f.kind, s)!.pins) {
      const [a, b, z] = applyPoint(tf, [p.x, p.y, -0.3]);
      const hole = contacts.find(c => Math.hypot(c.a - a, c.b - b) + p.d / 2 <= c.d / 2 + 0.25);
      assert.ok(hole && z > hole.z0 - 1e-6 && z < hole.z1 + 1e-6, `${s} in ${model}: pin at ${a.toFixed(2)}, ${b.toFixed(2)}, ${z.toFixed(2)}`);
    }
    // The tube stands off the panel on the side the socket shows.
    assert.ok(SOCKETS_BELOW.includes(sock) ? tf[10] < -0.99 && tf[11] < 0 : tf[10] > 0.99 && tf[11] > 0, `${s} in ${model}`);
    n++;
  }
  assert.ok(n > 300, `${n} pairs`);
});

test("socket fit: a tube and its socket overlap by no more than pins and glass touching", async () => {
  const oc = await occ(), m = new Modeller(oc);
  for (const [k, s] of [["nixt", "ZM1020"], ["nixs", "IN-18"], ["nixr", "IN-12A"], ["nixbt", "IN-1"], ["dekb", "A-101"], ["eyeb", "6E5C"], ["eye9", "EM84"], ["nixs", "B-5750S"], ["nixs", "Z568M"], ["vfd", "IV-12"]] as [FastenerKind, string][]) {
    const sock = socketsFor(k, s)[0], model = fastenerInfo(sock).first ?? fastenerSizes(sock)[0], tf = tubeInSocket(sock, model, k, s);
    const tube = m.evaluate(fastenerPart(k, s)).body!.shape, base = m.evaluate(fastenerPart(sock, model)).body!.shape;
    const T = new oc.gp_Trsf_1(); T.SetValues(...(tf as unknown as [number, number, number, number, number, number, number, number, number, number, number, number]));
    const c = new oc.BRepAlgoAPI_Common_3(base, tube.Moved(new oc.TopLoc_Location_2(T), false), new oc.Message_ProgressRange_1()), g = new oc.GProp_GProps_1();
    oc.BRepGProp.VolumeProperties_1(c.Shape(), g, false, false, false);
    const pins = plugOf(k, s)!.pins, room = pins.reduce((a, p) => a + (Math.PI / 4) * p.d ** 2 * 20, 0);
    assert.ok(g.Mass() < room, `${s} in ${model}: ${g.Mass().toFixed(1)} mm3 shared, pins below their contacts ${room.toFixed(1)}`);
  }
});

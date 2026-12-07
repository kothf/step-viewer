import { test } from "node:test";
import assert from "node:assert/strict";
import { fanHole, withoutFans, type FanComp } from "../../src/flow/fanComps";

/** A round plate Ø120, 2 mm thick (z 0..2), with a Ø76 hole in the middle; faces 0 top, 1 bottom, 2 bore, 3 rim; plus a fan block (face 4) on top. */
function plate(fanAt: number) {
  const N = 64, R0 = 38, R1 = 60, T = 2, out: number[] = [], face: number[] = [];
  const P = (r: number, k: number, z: number) => [r * Math.cos(2 * Math.PI * k / N), r * Math.sin(2 * Math.PI * k / N), z];
  const tri = (a: number[], b: number[], c: number[], f: number) => { out.push(...a, ...b, ...c); face.push(f); };
  for (let k = 0; k < N; k++) {
    const a0 = P(R0, k, T), a1 = P(R0, k + 1, T), b0 = P(R1, k, T), b1 = P(R1, k + 1, T);
    tri(a0, b0, b1, 0); tri(a0, b1, a1, 0);
    const c0 = P(R0, k, 0), c1 = P(R0, k + 1, 0), d0 = P(R1, k, 0), d1 = P(R1, k + 1, 0);
    tri(c0, d1, d0, 1); tri(c0, c1, d1, 1);
    tri(c0, a1, a0, 2); tri(c0, c1, a1, 2);
    tri(d0, b0, b1, 3); tri(d0, b1, d1, 3);
  }
  // the fan's frame: a box 80 × 80 × 25 on the plate (closed: it would block the hole if not left out)
  const z0 = fanAt, z1 = fanAt + 25, h = 40, c = [[-h, -h], [h, -h], [h, h], [-h, h]];
  for (let i = 0; i < 4; i++) {
    const [x0, y0] = c[i], [x1, y1] = c[(i + 1) % 4];
    tri([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], 4); tri([x0, y0, z0], [x1, y1, z1], [x0, y0, z1], 4);
  }
  tri([-h, -h, z0], [h, h, z0], [h, -h, z0], 4); tri([-h, -h, z0], [-h, h, z0], [h, h, z0], 4);
  tri([-h, -h, z1], [h, -h, z1], [h, h, z1], 4); tri([-h, -h, z1], [h, h, z1], [-h, h, z1], 4);
  return { tris: new Float64Array(out), face: new Int32Array(face), names: ["c1@top", "c1@bottom", "c1@bore", "c1@rim", "fan1@frame"] };
}

const fan = (o: number[], z: number[]): FanComp => ({ comp: "fan1", name: "Fan<1>", model: "noctua-nf-a8-pwm", o, z, size: 80, thick: 25 });

test("toolbox fan: its own body is left out of the solid, face numbers kept", () => {
  const p = plate(2), f = fan([0, 0, 2], [0, 0, 1]);
  const w = withoutFans(p.tris, p.face, p.names, [f]);
  assert.equal(w.face.length, p.face.length - 12);
  assert.ok([...w.face].every(i => i < 4));
});

test("toolbox fan on the hole: found, and which way it blows follows the fan", () => {
  const p = plate(2), w = withoutFans(p.tris, p.face, p.names, [fan([0, 0, 2], [0, 0, 1])]);
  // blowing away from the plate's top face, along that face's normal: out
  const up = fanHole(w.tris, w.face, p.names, fan([0, 0, 2], [0, 0, 1]), 120);
  assert.ok(up, "found");
  assert.equal(up!.face, "c1@top");
  assert.ok(Math.abs(up!.lid.r - 38) < 0.5, `r ${up!.lid.r}`);
  assert.equal(up!.out, true);
  // the same fan turned over (frame from z 27 down to 2): blows into the plate's top face
  const down = fanHole(w.tris, w.face, p.names, fan([0, 0, 27], [0, 0, -1]), 120);
  assert.equal(down!.face, "c1@top");
  assert.equal(down!.out, false);
});

test("toolbox fan away from any hole is lost", () => {
  const p = plate(2), w = withoutFans(p.tris, p.face, p.names, [fan([0, 0, 2], [0, 0, 1])]);
  assert.equal(fanHole(w.tris, w.face, p.names, fan([0, 0, 40], [0, 0, 1]), 120), null, "40 mm above: beyond reach");
  assert.equal(fanHole(w.tris, w.face, p.names, fan([30, 0, 2], [0, 0, 1]), 120), null, "off the axis");
  assert.equal(fanHole(w.tris, w.face, p.names, fan([0, 0, 2], [1, 0, 0]), 120), null, "turned sideways");
});

test("every axial fan of the library finds a hole of its bore and has a falling curve to its free flow", async () => {
  const { FANS, fanFrame, fanCurve } = await import("../../src/flow/fans");
  const N = 64;
  for (const m of FANS.filter(f => !f.kind)) {
    const rb = fanFrame(m.size).bore / 2, R1 = m.size, out: number[] = [], face: number[] = [];
    const P = (r: number, k: number, z: number) => [r * Math.cos(2 * Math.PI * k / N), r * Math.sin(2 * Math.PI * k / N), z];
    const tri = (a: number[], b: number[], c: number[], f: number) => { out.push(...a, ...b, ...c); face.push(f); };
    for (let k = 0; k < N; k++) {
      const a0 = P(rb, k, 2), a1 = P(rb, k + 1, 2), b0 = P(R1, k, 2), b1 = P(R1, k + 1, 2);
      tri(a0, b0, b1, 0); tri(a0, b1, a1, 0);
      const c0 = P(rb, k, 0), c1 = P(rb, k + 1, 0), d0 = P(R1, k, 0), d1 = P(R1, k + 1, 0);
      tri(c0, d1, d0, 1); tri(c0, c1, d1, 1);
      tri(c0, a1, a0, 2); tri(c0, c1, a1, 2);
      tri(d0, b0, b1, 3); tri(d0, b1, d1, 3);
    }
    const tris = new Float64Array(out), fc = new Int32Array(face), names = ["c1@top", "c1@bottom", "c1@bore", "c1@rim"];
    const f: FanComp = { comp: "fan1", name: m.id, model: m.id, o: [0, 0, 2 + m.thick], z: [0, 0, -1], size: m.size, thick: m.thick };
    const h = fanHole(tris, fc, names, f, 2 * R1);
    assert.ok(h, `${m.id}: hole found`);
    assert.equal(h!.out, false, `${m.id}: blows in`);
    assert.ok(Math.abs(h!.lid.r / rb - 1) < 0.02, `${m.id}: r ${h!.lid.r} of ${rb}`);
    assert.equal(fanHole(tris, fc, names, { ...f, o: [0, 0, 2], z: [0, 0, 1] }, 2 * R1)!.out, true, `${m.id}: turned over blows out`);
    const c = fanCurve(m);
    assert.ok(Math.abs(c[0][1] - m.pressure) < 1e-9 && c[0][0] === 0, `${m.id}: starts at its pressure`);
    assert.ok(Math.abs(c.at(-1)![0] * 3600 / m.flow - 1) < 1e-5 && c.at(-1)![1] === 0, `${m.id}: ends at its free flow`);
    for (let i = 1; i < c.length; i++) assert.ok(c[i][1] < c[i - 1][1] && c[i][0] > c[i - 1][0], `${m.id}: falls`);
  }
});

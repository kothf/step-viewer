// Plasticity (FR-SOL-041, program R11-1, R11-3, R11-4): J2 with linear hardening against closed forms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solveStatic } from "../../src/sim/static";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}

const E = 210000, nu = 0.3, sy = 250;

test("R11-1: bar pulled past yield follows the bilinear curve", () => {
  const L = 100, S = 10, et = 2100;
  const lo = [0, 0, 0], hi = [L, S, S];
  const inBox = (x: number, y: number, z: number) => x >= -1e-12 && x <= L + 1e-12 && y >= -1e-12 && y <= S + 1e-12 && z >= -1e-12 && z <= S + 1e-12;
  const sig = 300, F = sig * S * S;
  const t0 = Date.now();
  const r = solveStatic({
    lo, hi, inside: inBox, h: 10, p: 2, mat: { E, nu, rho: 7.85e-9 },
    fixed: [
      { tris: rectFace(0, 0, lo, hi, false), mode: "sliding" },
      { tris: rectFace(1, 0, lo, hi, false), mode: "sliding" },
      { tris: rectFace(2, 0, lo, hi, false), mode: "sliding" },
    ],
    loads: [{ tris: rectFace(0, L, lo, hi, true), force: [F, 0, 0] }],
    nonlinear: { geo: false, plastic: { sy, et } },
  });
  const hp = E * et / (E - et);
  const ref = L * (sig / E + (sig - sy) / hp);
  const u = r.disp(L - 1e-6, S / 2, S / 2)[0];
  console.log(`bar u ${u.toFixed(4)} ref ${ref.toFixed(4)}, ${Date.now() - t0} ms`, r.nonlinear?.steps.length, r.nonlinear?.plastic);
  assert.ok(r.nonlinear?.reached === 1 || r.nonlinear?.reached === undefined);
  assert.ok(Math.abs(u - ref) / ref < 0.01, `u ${u} vs ${ref}`);
  const R = r.reactions.reduce((s, q) => s + q.force[0], 0);
  assert.ok(Math.abs(R + F) / F < 0.01, `reaction ${R}`);
});

// quarter of a thick tube, a = 10, b = 20, plane strain (ends held along z): first yield at the bore and collapse
function tube(pr: number, plastic: { sy: number; et?: number }, h = 5, p = 3) {
  const a = 10, b = 20, Lz = 10, N = 48, q = Math.PI / 2;
  const arc = (r: number, inward: boolean) => {
    const t: number[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = (q * i) / N, t1 = (q * (i + 1)) / N;
      const P0 = [r * Math.cos(t0), r * Math.sin(t0), 0], P1 = [r * Math.cos(t1), r * Math.sin(t1), 0];
      const Q0 = [P0[0], P0[1], Lz], Q1 = [P1[0], P1[1], Lz];
      t.push(...(inward ? [...P0, ...Q1, ...P1, ...P0, ...Q0, ...Q1] : [...P0, ...P1, ...Q1, ...P0, ...Q1, ...Q0]));
    }
    return t;
  };
  const ring = (z: number, up: boolean) => {
    const t: number[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = (q * i) / N, t1 = (q * (i + 1)) / N;
      const A0 = [a * Math.cos(t0), a * Math.sin(t0), z], A1 = [a * Math.cos(t1), a * Math.sin(t1), z];
      const B0 = [b * Math.cos(t0), b * Math.sin(t0), z], B1 = [b * Math.cos(t1), b * Math.sin(t1), z];
      t.push(...(up ? [...A0, ...B1, ...B0, ...A0, ...A1, ...B1] : [...A0, ...B0, ...B1, ...A0, ...B1, ...A1]));
    }
    return t;
  };
  const sym = (axis: number) => { const l = [0, 0, 0], h = [0, 0, Lz], o = axis === 0 ? 1 : 0; l[o] = a; h[o] = b; return rectFace(axis, 0, l, h, false); };
  return solveStatic({
    lo: [0, 0, 0], hi: [b, b, Lz], h, p, mat: { E, nu, rho: 7.85e-9 },
    inside: (x: number, y: number, z: number) => { const rr = x * x + y * y; return x >= 0 && y >= 0 && z >= 0 && z <= Lz && rr >= a * a && rr <= b * b; },
    fixed: [{ tris: sym(0), mode: "sliding" }, { tris: sym(1), mode: "sliding" }, { tris: ring(0, false), mode: "sliding" }, { tris: ring(Lz, true), mode: "sliding" }],
    loads: [{ tris: arc(a, true), pressure: pr }],
    nonlinear: { geo: false, plastic },
  });
}

test("R11-3: thick tube, first yield and collapse pressure", () => {
  // first yield at the bore (von Mises, plane strain, ν 0.3): σθ = 5p/3, σr = −p, σz = 0.2p → σvm = 2.313 p
  const pY = sy / Math.sqrt(0.5 * ((8 / 3) ** 2 + 1.2 ** 2 + (1.4 + 2 / 30) ** 2));
  const below = tube(0.97 * pY, { sy });
  const above = tube(1.03 * pY, { sy });
  console.log("first yield", pY.toFixed(1), below.nonlinear?.plastic, above.nonlinear?.plastic);
  assert.equal(below.nonlinear?.plastic?.yielded, 0);
  assert.ok((above.nonlinear?.plastic?.yielded ?? 0) > 0);
  // collapse: p = (2/√3) σy ln(b/a)
  const pc = (2 / Math.sqrt(3)) * sy * Math.log(2), asked = 1.1 * pc;
  const t0 = Date.now();
  const r = tube(asked, { sy }, 2.5, 2);
  const got = (r.nonlinear?.reached ?? 1) * asked;
  console.log(`collapse ${got.toFixed(1)} vs ${pc.toFixed(1)}, ${Date.now() - t0} ms`, r.nonlinear?.steps.length, r.nonlinear?.plastic);
  assert.ok(Math.abs(got - pc) / pc < 0.03, `collapse ${got} vs ${pc}`);
});

// four-point bending, half beam by symmetry (x = 0 middle, z = 0 middle plane), 100 long, 10 deep, 5 of 10 wide:
// the load at x = 40 and the support at x = 97.5 give a constant moment over the middle, where the section
// collapses at Mp = σy b h² / 4, 1.5 × the moment of first yield
test("R11-4: beam in bending collapses at 1.5 × first yield", () => {
  // half of a beam under end moments (symmetry at x = 0 and z = 0): a couple of uniform end tractions,
  // tension on the top half and compression on the bottom half, gives pure bending away from the end
  const L = 60, S = 10, B = 5;
  const lo = [0, 0, 0], hi = [L, S, B];
  const inBox = (x: number, y: number, z: number) => x >= -1e-12 && x <= L + 1e-12 && y >= -1e-12 && y <= S + 1e-12 && z >= -1e-12 && z <= B + 1e-12;
  const Fc = sy * B * S / 2, asked = 1.1 * Fc; // Mp = Fc · S / 2 = sy B S² / 4 = 1.5 My
  const t0 = Date.now();
  const r = solveStatic({
    lo, hi, inside: inBox, h: 2.5, p: 2, mat: { E, nu, rho: 7.85e-9 },
    fixed: [
      { tris: rectFace(0, 0, lo, hi, false), mode: "sliding" },
      { tris: rectFace(2, 0, lo, hi, false), mode: "sliding" },
      { tris: rectFace(1, 0, [0, 0, 0], [0.25, 0, B], false), mode: "sliding" },
    ],
    loads: [
      { tris: rectFace(0, L, [L, S / 2, 0], [L, S, B], true), force: [asked, 0, 0] },
      { tris: rectFace(0, L, [L, 0, 0], [L, S / 2, B], true), force: [-asked, 0, 0] },
    ],
    nonlinear: { geo: false, plastic: { sy } },
  });
  const got = (r.nonlinear?.reached ?? 1) * asked;
  console.log(`beam collapse ${got.toFixed(1)} vs ${Fc.toFixed(1)}, ${Date.now() - t0} ms`, r.nonlinear?.steps.length, r.nonlinear?.plastic);
  assert.ok(Math.abs(got - Fc) / Fc < 0.03, `collapse ${got} vs ${Fc}`);
});

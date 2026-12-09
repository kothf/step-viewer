// Separating contact against CalculiX (FRS-verification V2, AT-NC-1..4), run offline:
//   node bench/run.mjs bench/contactcheck.bench.ts <work folder of bench/contactref.py> [case] [passes]
// The same boxes, supports and loads as bench/contactref.py, solved here as an assembly with a contact link, and
// read at the same places: the top of the stack, the bar's end, the supports' reactions, the closed strip of the
// lift-off. Nothing of this is shipped. Results: docs/verification-manual.md (VM-S30 on).
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { studyProblem, runStatic, type RunInput } from "../src/sim/run";
import { newStudy, type Study } from "../src/sim/types";

type Box = { id: string; lo: number[]; hi: number[]; mat: { name: string; E: number; nu: number } };
const STEEL = { name: "Steel", E: 210000, nu: 0.3 }, ALU = { name: "Aluminium", E: 70000, nu: 0.33 };

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}
export function contactBoxes(list: Box[]) {
  const tris: number[] = [], face: number[] = [], names: string[] = [], parts: Float64Array[] = [];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const b of list) {
    const own: number[] = [];
    for (let a = 0; a < 3; a++) for (const end of [0, 1]) {
      const t = rectFace(a, end ? b.hi[a] : b.lo[a], b.lo, b.hi, !!end);
      names.push(`${b.id}@${"xyz"[a]}${end}`);
      own.push(...t);
      for (let k = 0; k < t.length / 9; k++) face.push(names.length - 1);
    }
    tris.push(...own);
    parts.push(Float64Array.from(own));
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], b.lo[a]); hi[a] = Math.max(hi[a], b.hi[a]); }
  }
  return { body: { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo, hi }, parts };
}

const shear = (dx: number) => ({
  boxes: [{ id: "a", lo: [0, 0, 0], hi: [40, 40, 20], mat: STEEL }, { id: "b", lo: [0, 0, 20], hi: [40, 40, 40], mat: STEEL }], mu: 0.2,
  study: (st: Study) => {
    st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "a@z0" }] }, { id: "s3", type: "dirs", faces: [{ name: "b@y0" }], dirs: [false, true, false] },
      { id: "s4", type: "disp", faces: [{ name: "b@x0" }], dirs: [true, false, false], disp: [dx, 0, 0] });
    st.loads.push({ id: "l1", type: "force", faces: [{ name: "b@z1" }], comp: [{ v: 0 }, { v: 0 }, { v: -10000 }] });
  },
  at: [40, 20, 30],
});
export const CONTACT_CASES: Record<string, { boxes: Box[]; study: (st: Study) => void; at: number[]; mu?: number }> = {
  // AT-FC-3: the stack pressed by 10 kN, the upper block's side pushed along +X, friction 0.2
  "shear-stick": shear(0.0005), "shear-mid": shear(0.0015), "shear-slip": shear(0.02),
  "stack-press": {
    boxes: [{ id: "a", lo: [0, 0, 0], hi: [40, 40, 20], mat: STEEL }, { id: "b", lo: [0, 0, 20], hi: [40, 40, 40], mat: STEEL }],
    study: st => {
      st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "a@z0" }] },
        { id: "s2", type: "dirs", faces: [{ name: "b@x0" }], dirs: [true, false, false] }, { id: "s3", type: "dirs", faces: [{ name: "b@y0" }], dirs: [false, true, false] });
      st.loads.push({ id: "l1", type: "force", faces: [{ name: "b@z1" }], comp: [{ v: 0 }, { v: 0 }, { v: -10000 }] });
    },
    at: [20, 20, 40],
  },
  liftoff: {
    boxes: [{ id: "plate", lo: [20, -10, -10], hi: [100, 30, 0], mat: STEEL }, { id: "bar", lo: [0, 0, 0], hi: [100, 20, 10], mat: ALU }],
    study: st => {
      st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "plate@z0" }] }, { id: "s2", type: "fixed", faces: [{ name: "bar@x0" }] });
      st.loads.push({ id: "l1", type: "force", faces: [{ name: "bar@x1" }], comp: [{ v: 0 }, { v: 0 }, { v: -2000 }] });
    },
    at: [100, 10, 5],
  },
  "stack-gap": {
    boxes: [{ id: "a", lo: [0, 0, 0], hi: [40, 40, 20], mat: STEEL }, { id: "b", lo: [0, 0, 20.05], hi: [40, 40, 40.05], mat: STEEL }],
    study: st => {
      st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "a@z0" }] },
        { id: "s2", type: "dirs", faces: [{ name: "b@x0" }], dirs: [true, false, false] }, { id: "s3", type: "dirs", faces: [{ name: "b@y0" }], dirs: [false, true, false] },
        { id: "s4", type: "disp", faces: [{ name: "b@z1" }], dirs: [false, false, true], disp: [0, 0, -0.1] });
    },
    at: [20, 20, 20.05],
  },
};

export function contactRun(name: string, passes = 3, type: "contact" | "bonded" = "contact") {
  const cs = CONTACT_CASES[name], m = contactBoxes(cs.boxes), st = newStudy([]);
  cs.study(st);
  const inp: RunInput = {
    body: m.body, mat: cs.boxes[0].mat, regions: m.parts.map((tris, i) => ({ tris, mat: cs.boxes[i].mat })),
    asm: { gap: 0.1, links: type === "contact" ? [{ a: 0, b: 1, type: "contact", ...(cs.mu ? { mu: cs.mu } : {}) }] : [] }, problem: studyProblem(st, m.body), passes, energyTol: 0,
    pos: Float32Array.from(cs.at), nrm: Float32Array.from([0, 0, 1]),
  };
  const t0 = Date.now();
  const all = [...runStatic(inp)];
  return { r: all.at(-1)!, ms: Date.now() - t0 };
}

const [work, only, passArg] = process.argv.slice(2);
if (work) for (const name of Object.keys(CONTACT_CASES)) {
  if (only && only !== name) continue;
  const file = join(work, name + ".json");
  const ref = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  for (const type of (process.env.CONTACT_ONLY ? ["contact"] : ["contact", "bonded"]) as ("contact" | "bonded")[]) {
    const { r, ms } = contactRun(name, Number(passArg) || 3, type);
    const c = r.contacts?.[0];
    console.log(`${name} ${type}: u ${Array.from(r.u).map(v => v.toPrecision(5)).join(", ")} reactions ${r.reactions.map(q => q.force.map(v => v.toFixed(1)).join("/")).join("  ")} ` +
      `closed ${c?.closed?.toFixed(1)} of ${c?.area.toFixed(1)} mm², p ${c?.pressure?.toFixed(2)} MPa, open ${c?.opening?.toExponential(2)} mm, gap0 ${c?.gap0?.toFixed(4)}, stick ${c?.stick?.toFixed(1)} slip ${c?.slip?.toFixed(1)} force ${c?.force?.map(v => v.toFixed(1)).join("/")}, steps ${r.contactSteps} ${r.contactSettled}, ${ms} ms`);
  }
  if (ref) {
    const P = ref.pos as number[], U = ref.u as number[], B = ref.body as number[];
    let best = -1, bd = Infinity;
    const at = CONTACT_CASES[name].at;
    for (let i = 0; i < P.length / 3; i++) { const d = Math.hypot(P[3 * i] - at[0], P[3 * i + 1] - at[1], P[3 * i + 2] - at[2]); if (d < bd && B[i] === (name === "liftoff" ? 1 : 1)) { bd = d; best = i; } }
    console.log(`  CalculiX: u at nearest node (${bd.toFixed(2)} mm away) ${U.slice(3 * best, 3 * best + 3).map(v => v.toPrecision(5)).join(", ")}, reactions ${ref.reactions.map((q: number[]) => q.map(v => v.toFixed(1)).join("/")).join("  ")}`);
  }
}

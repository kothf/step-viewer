// Writes a big pipe as an MCFL block for timing the shell's flow solver stage by stage
// (MC_FLOW_PROF=1 mc-flow-run <block> <out>). PROF_NR cells per radius, PROF_L length, PROF_IT iterations,
// PROF_TURB=1 turbulent, PROF_OUT block path.
import { writeFileSync } from "node:fs";
import { buildMesh } from "../src/flow/mesh";
import { flowBlock } from "../src/flow/native";
import type { FlowProblem } from "../src/flow/solve";

const nr = Number(process.env.PROF_NR ?? 48), L = Number(process.env.PROF_L ?? 12), turb = process.env.PROF_TURB === "1";
const h = 0.5 / nr, nx = Math.round(L / (2 * h));
const mesh = buildMesh({ n: [nx, nr + 1, nr + 1], h: [L / nx, h, h], o: [0, 0, 0] }, { fluid: (_x, y, z) => y * y + z * z < 0.25 });
const EMPTY = { kind: "empty" } as const;
const pb: FlowProblem = { mesh, rho: 1, mu: turb ? 1 / 2e4 : 1 / 200, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, EMPTY, EMPTY, EMPTY, EMPTY] };
if (turb) pb.turbulence = { intensity: 0.05, ratio: 10 };
writeFileSync(process.env.PROF_OUT ?? "/tmp/prof.mcfl", flowBlock(pb, { iterations: Number(process.env.PROF_IT ?? 30), tol: 1e-12, probe: false }));
console.log(`cells ${mesh.nc}`);

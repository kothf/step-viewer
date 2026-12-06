// Makes a few boards as the board design app exports them (STEP with named solids + thermal package), bigger and more
// varied than the EL84 fixture of make.ts: a push-pull power amp, a preamp standing upright in a closed box (also as a
// heat-source CSV alone, as newer exports write it), and a regulator board with a finned heatsink and a TO-220 whose die,
// tab and case are separate solids with their own materials. Used by the December test round (tests/human/thermalboards.mjs).
// Run: OUT=<folder> node bench/run.mjs tests/fixtures/thermal/make-boards.ts   (default /mnt/project-files/thermal-boards)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { occ } from "../../unit/occ";
import { Kernel } from "../../../src/kernel/occ";
import { zip } from "../../../src/model/zip";
import { writeVtu, type ThermalMesh } from "../../../src/thermal/vtu";

const out = process.env.OUT || "/mnt/project-files/thermal-boards";
mkdirSync(out, { recursive: true });
type Box = [number, number, number, number, number, number];
type Rgb = [number, number, number];
interface Body { name: string; box: Box; round?: boolean; fins?: { n: number; t: number; base: number }; pocket?: Box }
interface Part {
  id: number; des: string; part: string; bodies: Body[]; path: string; mount: string;
  p: number; pb: number; pa: number; ps: number; t: number; kind: string; limit: number; life?: number; rjc?: number;
  material?: string; bodyMats?: Record<string, string>; heat?: string[];
}
interface Design {
  key: string; title: string; board: Box; ambient: number; enclosure: string; orientation: string;
  stack?: { layers: number; copper_um: number; coverage: number; emissivity?: number };
  materials?: Record<string, { name: string; k_WmK: number; cp_JkgK: number; density_kgm3: number; emissivity?: number }>;
  parts: Part[]; extra?: Body[]; sourcesOnly?: boolean;
}

const tube = (des: string, x: number, y: number, r: number, h: number): Body[] => [{ name: des, box: [x - r, y - r, 1.6, x + r, y + r, 1.6 + h], round: true }];
const box = (des: string, x0: number, y0: number, dx: number, dy: number, h: number, z0 = 1.6): Body[] => [{ name: des, box: [x0, y0, z0, x0 + dx, y0 + dy, z0 + h] }];
const can = (des: string, x: number, y: number, d: number, h: number): Body[] => [{ name: des, box: [x - d / 2, y - d / 2, 1.6, x + d / 2, y + d / 2, 1.6 + h], round: true }];
const P = (id: number, des: string, part: string, bodies: Body[], o: Partial<Part> & { p: number; t: number; limit: number }): Part => {
  const path = o.path ?? (o.pb ? "board" : "air"), pb = o.pb ?? 0, ps = o.ps ?? 0;
  return { id, des, part, bodies, path, mount: o.mount ?? "standing", pb, ps, pa: o.pa ?? +(o.p - pb - ps).toFixed(3), kind: o.kind ?? "case", ...o } as Part;
};

const DESIGNS: Design[] = [
  {
    key: "el34-pp", title: "EL34 push-pull power amp", board: [0, 0, 0, 220, 150, 1.6], ambient: 35, enclosure: "vented", orientation: "horizontal-up",
    stack: { layers: 2, copper_um: 70, coverage: 0.45 },
    parts: [
      P(1, "V1", "ECC83", tube("V1", 30, 115, 11, 48), { p: 1.3, t: 95, kind: "bulb", limit: 200, mount: "socket" }),
      P(2, "V2", "ECC83", tube("V2", 60, 115, 11, 48), { p: 1.3, t: 95, kind: "bulb", limit: 200, mount: "socket" }),
      P(3, "V3", "EL34", tube("V3", 100, 110, 15, 105), { p: 27, pb: 0.8, t: 215, kind: "bulb", limit: 250, mount: "socket" }),
      P(4, "V4", "EL34", tube("V4", 140, 110, 15, 105), { p: 27, pb: 0.8, t: 215, kind: "bulb", limit: 250, mount: "socket" }),
      P(5, "V5", "EL34", tube("V5", 100, 70, 15, 105), { p: 27, pb: 0.8, t: 212, kind: "bulb", limit: 250, mount: "socket" }),
      P(6, "V6", "EL34", tube("V6", 140, 70, 15, 105), { p: 27, pb: 0.8, t: 212, kind: "bulb", limit: 250, mount: "socket" }),
      P(7, "R31", "10R 5W", box("R31", 85, 35, 24, 7, 7, 2), { p: 0.9, pb: 0.5, t: 95, kind: "body", limit: 155, mount: "lying" }),
      P(8, "R32", "10R 5W", box("R32", 125, 35, 24, 7, 7, 2), { p: 0.9, pb: 0.5, t: 95, kind: "body", limit: 155, mount: "lying" }),
      P(9, "R40", "1k5 5W", box("R40", 170, 120, 24, 7, 7, 2), { p: 2.6, pb: 1.3, t: 140, kind: "body", limit: 155, mount: "lying" }),
      P(10, "C20", "220u 450V", can("C20", 190, 70, 35, 50), { p: 0.3, t: 72, limit: 85, life: 5000 }),
      P(11, "C21", "100u 450V", can("C21", 190, 30, 25, 45), { p: 0.15, t: 68, limit: 105, life: 8000 }),
      P(12, "C5", "47u 63V", can("C5", 40, 70, 10, 13), { p: 0.01, t: 64, limit: 105, life: 6000 }),
      P(13, "D1", "UF4007", box("D1", 175, 10, 5, 2.7, 2.7, 2), { p: 0.4, pb: 0.25, t: 85, kind: "junction", limit: 150, mount: "lying", rjc: 20 }),
    ],
  },
  {
    key: "ecc83-pre", title: "ECC83 preamp, upright in a closed box", board: [0, 0, 0, 100, 60, 1.6], ambient: 40, enclosure: "closed", orientation: "vertical",
    sourcesOnly: true,
    parts: [
      P(1, "V1", "ECC83", tube("V1", 20, 38, 11, 48), { p: 1.25, t: 110, kind: "bulb", limit: 200, mount: "socket" }),
      P(2, "V2", "ECC83", tube("V2", 50, 38, 11, 48), { p: 1.25, t: 112, kind: "bulb", limit: 200, mount: "socket" }),
      P(3, "V3", "ECC83", tube("V3", 80, 38, 11, 48), { p: 1.25, t: 110, kind: "bulb", limit: 200, mount: "socket" }),
      P(4, "R1", "100k 0.5W", box("R1", 8, 8, 10, 3.2, 3.2, 2), { p: 0.16, pb: 0.1, t: 62, kind: "body", limit: 155, mount: "lying" }),
      P(5, "R2", "100k 0.5W", box("R2", 38, 8, 10, 3.2, 3.2, 2), { p: 0.16, pb: 0.1, t: 62, kind: "body", limit: 155, mount: "lying" }),
      P(6, "R3", "1k5 0.5W", box("R3", 68, 8, 10, 3.2, 3.2, 2), { p: 0.05, pb: 0.03, t: 52, kind: "body", limit: 155, mount: "lying" }),
      P(7, "C1", "22u 450V", can("C1", 90, 12, 12.5, 25), { p: 0.02, t: 58, limit: 85, life: 3000 }),
      P(8, "C2", "22u 450V", can("C2", 92, 54, 12.5, 25), { p: 0.02, t: 58, limit: 85, life: 3000 }),
    ],
  },
  {
    key: "psu-reg", title: "Heater supply: LM317 on a finned heatsink", board: [0, 0, 0, 90, 70, 1.6], ambient: 30, enclosure: "open", orientation: "horizontal-up",
    stack: { layers: 2, copper_um: 35, coverage: 0.5, emissivity: 0.9 },
    materials: {
      si: { name: "Silicon", k_WmK: 148, cp_JkgK: 700, density_kgm3: 2330, emissivity: 0.7 },
      cu: { name: "Copper, tinned", k_WmK: 390, cp_JkgK: 385, density_kgm3: 8900, emissivity: 0.1 },
      al: { name: "Aluminium, black anodised", k_WmK: 200, cp_JkgK: 900, density_kgm3: 2700, emissivity: 0.85 },
    },
    parts: [
      // TO-220 standing at the board's back edge, tab towards +y, bolted to the heatsink (HS1) behind it
      P(1, "U1", "LM317T", [
        { name: "U1 tab", box: [20, 50, 4, 30, 51.3, 19] },
        { name: "U1 case", box: [20, 46.5, 4, 30, 50, 13], pocket: [23.5, 49.6, 7, 26.5, 50, 10] },
        { name: "U1 die", box: [23.5, 49.6, 7, 26.5, 50, 10] },
      ], { p: 6.3, pb: 0.3, ps: 5.6, path: "heatsink", t: 105, kind: "junction", limit: 125, mount: "ra-on-heatsink", rjc: 5, material: "Nylon PA66-GF30", bodyMats: { "U1 die": "si", "U1 tab": "cu" }, heat: ["U1 die"] }),
      P(2, "D1", "1N5401", box("D1", 50, 20, 9.5, 5.3, 5.3, 2), { p: 0.8, pb: 0.5, t: 95, kind: "junction", limit: 150, mount: "lying", rjc: 15 }),
      P(3, "D2", "1N5401", box("D2", 50, 30, 9.5, 5.3, 5.3, 2), { p: 0.8, pb: 0.5, t: 95, kind: "junction", limit: 150, mount: "lying", rjc: 15 }),
      P(4, "D3", "1N5401", box("D3", 65, 20, 9.5, 5.3, 5.3, 2), { p: 0.8, pb: 0.5, t: 95, kind: "junction", limit: 150, mount: "lying", rjc: 15 }),
      P(5, "D4", "1N5401", box("D4", 65, 30, 9.5, 5.3, 5.3, 2), { p: 0.8, pb: 0.5, t: 95, kind: "junction", limit: 150, mount: "lying", rjc: 15 }),
      P(6, "C1", "4700u 25V", can("C1", 20, 20, 18, 36), { p: 0.6, t: 62, limit: 85, life: 4000 }),
      P(7, "C2", "1000u 16V", can("C2", 75, 55, 10, 20), { p: 0.1, t: 60, limit: 105, life: 5000 }),
      P(8, "R1", "240R 0.6W", box("R1", 40, 45, 6.5, 2.5, 2.5, 2), { p: 0.02, pb: 0.015, t: 55, kind: "body", limit: 155, mount: "lying" }),
    ],
    extra: [{ name: "HS1", box: [12, 51.3, 1.6, 38, 63, 40], fins: { n: 6, t: 1.6, base: 3 } }],
  },
  {
    // Three TO-220 on one dense-fin heatsink (34 fins 1 mm thick, 2 mm gaps) beyond the board's back edge, fins standing up:
    // the B+ regulator, the heater regulator and a bias MOSFET of a tube amp's supply (tests/human/finsink.mjs).
    key: "reg-fins", title: "Tube amp supply: three TO-220 on a dense-fin heatsink", board: [0, 0, 0, 120, 71.3, 1.6], ambient: 30, enclosure: "open", orientation: "horizontal-up",
    stack: { layers: 2, copper_um: 35, coverage: 0.5, emissivity: 0.9 },
    materials: {
      si: { name: "Silicon", k_WmK: 148, cp_JkgK: 700, density_kgm3: 2330, emissivity: 0.7 },
      cu: { name: "Copper, tinned", k_WmK: 390, cp_JkgK: 385, density_kgm3: 8900, emissivity: 0.1 },
      al: { name: "Aluminium, black anodised", k_WmK: 200, cp_JkgK: 900, density_kgm3: 2700, emissivity: 0.85 },
    },
    parts: [
      ...([["U1", "LM317HV", 20, 8, 1.2], ["U2", "LM1084-ADJ", 50, 6, 1.5], ["Q1", "IRF840", 80, 10, 1]] as [string, string, number, number, number][]).map(([des, part, x, p, rjc], i) => P(i + 1, des, part, [
        { name: `${des} tab`, box: [x, 70, 4, x + 10, 71.3, 19] },
        { name: `${des} case`, box: [x, 66.5, 4, x + 10, 70, 13], pocket: [x + 3.5, 69.6, 7, x + 6.5, 70, 10] },
        { name: `${des} die`, box: [x + 3.5, 69.6, 7, x + 6.5, 70, 10] },
      ] as Body[], { p, pb: 0.3, ps: +(p * 0.9).toFixed(2), path: "heatsink", t: 95, kind: "junction", limit: 125, mount: "ra-on-heatsink", rjc, material: "Nylon PA66-GF30", bodyMats: { [`${des} die`]: "si", [`${des} tab`]: "cu" }, heat: [`${des} die`] })),
      P(4, "D1", "UF5408", box("D1", 20, 25, 9.5, 5.3, 5.3, 2), { p: 0.9, pb: 0.5, t: 90, kind: "junction", limit: 150, mount: "lying", rjc: 15 }),
      P(5, "D2", "UF5408", box("D2", 20, 35, 9.5, 5.3, 5.3, 2), { p: 0.9, pb: 0.5, t: 90, kind: "junction", limit: 150, mount: "lying", rjc: 15 }),
      P(6, "C1", "220u 450V", can("C1", 60, 30, 30, 45), { p: 0.4, t: 55, limit: 105, life: 8000 }),
      P(7, "C2", "4700u 25V", can("C2", 100, 30, 18, 36), { p: 0.5, t: 55, limit: 105, life: 6000 }),
      P(8, "R1", "1k 3W", box("R1", 85, 55, 16, 5, 5, 2), { p: 1.2, pb: 0.6, t: 110, kind: "body", limit: 155, mount: "lying" }),
    ],
    extra: [{ name: "HS1", box: [10, 71.3, 0, 110, 100, 40], fins: { n: 34, t: 1, base: 4 } }],
  },
];

const oc = await occ();
const pr = () => new oc.Message_ProgressRange_1();
const pt = (x: number, y: number, z: number) => new oc.gp_Pnt_3(x, y, z);
function solidOf(b: Body) {
  const [x0, y0, z0, x1, y1, z1] = b.box;
  if (b.round) return new oc.BRepPrimAPI_MakeCylinder_3(new oc.gp_Ax2_3(pt((x0 + x1) / 2, (y0 + y1) / 2, z0), new oc.gp_Dir_4(0, 0, 1)), (x1 - x0) / 2, z1 - z0).Shape();
  if (b.fins) {
    // a base plate against the part (low y), fins running up z and out along y
    const { n, t, base } = b.fins;
    let s = new oc.BRepPrimAPI_MakeBox_4(pt(x0, y0, z0), pt(x1, y0 + base, z1)).Shape();
    for (let i = 0; i < n; i++) {
      const x = x0 + (i * (x1 - x0 - t)) / (n - 1);
      const f = new oc.BRepPrimAPI_MakeBox_4(pt(x, y0 + base - 0.5, z0), pt(x + t, y1, z1)).Shape();
      s = new oc.BRepAlgoAPI_Fuse_3(s, f, pr()).Shape();
    }
    const u = new oc.ShapeUpgrade_UnifySameDomain_2(s, true, true, false);
    u.Build();
    return u.Shape();
  }
  const s = new oc.BRepPrimAPI_MakeBox_4(pt(x0, y0, z0), pt(x1, y1, z1)).Shape();
  if (!b.pocket) return s;
  const [a, c, e, d, f, g] = b.pocket;
  return new oc.BRepAlgoAPI_Cut_3(s, new oc.BRepPrimAPI_MakeBox_4(pt(a, c, e), pt(d, f, g)).Shape(), pr()).Shape();
}
const COLORS: Record<string, Rgb> = { V: [0.75, 0.8, 0.85], R: [0.85, 0.82, 0.7], C: [0.1, 0.2, 0.5], D: [0.15, 0.15, 0.17], U: [0.15, 0.15, 0.17], H: [0.7, 0.7, 0.72] };

/** A rough map like the design app's own estimate: a board bump under each part that heats it, parts warmer at the top. */
function mesh(d: Design): ThermalMesh {
  const pos: number[] = [], temp: number[] = [], tri: number[] = [], part: number[] = [], face: number[] = [], power: number[] = [], flux: number[] = [];
  const boardT = (x: number, y: number) => d.parts.reduce((t, p) => {
    const b = bbox(p), cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2;
    return t + 25 * (p.pb + 0.05 * p.p) * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 300);
  }, d.ambient + 5);
  const quad = (a: number[][], ts: number[], id: number, f: number, pw: number, fl: number) => {
    const o = pos.length / 3;
    a.forEach((q, i) => { pos.push(...q); temp.push(ts[i]); });
    tri.push(o, o + 1, o + 2, o, o + 2, o + 3);
    for (let k = 0; k < 2; k++) { part.push(id); face.push(f); power.push(pw); flux.push(fl); }
  };
  const g = 5, [x0, y0, z0, x1, y1, z1] = d.board;
  for (let x = x0; x < x1 - 1e-9; x += g) for (let y = y0; y < y1 - 1e-9; y += g) {
    const xe = Math.min(x + g, x1), ye = Math.min(y + g, y1);
    const c = [[x, y], [xe, y], [xe, ye], [x, ye]], ts = c.map(q => boardT(q[0], q[1]));
    const fl = 9 * (boardT((x + xe) / 2, (y + ye) / 2) - d.ambient);
    quad(c.map(q => [q[0], q[1], z1]), ts, 0, 1, 0, fl);
    quad([c[0], c[3], c[2], c[1]].map(q => [q[0], q[1], z0]), [ts[0], ts[3], ts[2], ts[1]].map(v => v - 1), 0, 2, 0, fl * 0.8);
  }
  const side = (a: number[], b: number[]) => quad([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], [boardT(a[0], a[1]) - 1, boardT(b[0], b[1]) - 1, boardT(b[0], b[1]), boardT(a[0], a[1])], 0, 3, 0, 0);
  side([x0, y0], [x1, y0]); side([x1, y0], [x1, y1]); side([x1, y1], [x0, y1]); side([x0, y1], [x0, y0]);
  for (const p of d.parts) {
    const [a, b, c, dd, e, f] = bbox(p), lo = p.t - 8, hi = p.t;
    const v = (x: number, y: number, z: number) => [x, y, z];
    const q = (pts: number[][]) => quad(pts, pts.map(w => (w[2] === c ? lo : hi)), p.id, 0, p.p, 0);
    q([v(a, b, c), v(a, e, c), v(dd, e, c), v(dd, b, c)]);
    q([v(a, b, f), v(dd, b, f), v(dd, e, f), v(a, e, f)]);
    q([v(a, b, c), v(dd, b, c), v(dd, b, f), v(a, b, f)]);
    q([v(dd, b, c), v(dd, e, c), v(dd, e, f), v(dd, b, f)]);
    q([v(dd, e, c), v(a, e, c), v(a, e, f), v(dd, e, f)]);
    q([v(a, e, c), v(a, b, c), v(a, b, f), v(a, e, f)]);
  }
  const t = Float32Array.from(temp);
  let lo = Infinity, hi = -Infinity;
  for (const x of t) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  return { pos: Float32Array.from(pos), temp: t, tri: Uint32Array.from(tri), part: Int32Array.from(part), face: Int8Array.from(face), power: Float32Array.from(power), flux: Float32Array.from(flux), ambient: d.ambient, gridStep: g, range: [lo, hi] };
}
function bbox(p: Part): Box {
  const b: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const x of p.bodies) for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], x.box[i]); b[i + 3] = Math.max(b[i + 3], x.box[i + 3]); }
  return b;
}

const HEAD = "part_id,designator,step_bodies,part,heat_path,mount,x_mm,y_mm,z_mm,dx_mm,dy_mm,dz_mm,volume_mm3,p_total_W,p_board_W,p_air_W,p_sink_W,t_body_C,t_kind,t_limit_C,margin_C,life_h,source,heat_bodies,material";
const csvOf = (d: Design) => [HEAD, ...[...d.parts].sort((a, b) => b.p - a.p).map(p => {
  const [a, b, c, dd, e, f] = bbox(p);
  return [p.id, p.des, p.bodies.map(x => x.name).join(";"), p.part, p.path, p.mount, (a + dd) / 2, (b + e) / 2, (c + f) / 2, +(dd - a).toFixed(3), +(e - b).toFixed(3), +(f - c).toFixed(3), Math.round((dd - a) * (e - b) * (f - c)),
    p.p, p.pb, p.pa, p.ps, p.t, p.kind, p.limit, p.limit - p.t, p.life ?? "", "dc", (p.heat ?? []).join(";"), p.material ?? ""].join(",");
})].join("\n") + "\n";
const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), c => c.charCodeAt(0));

const only = process.env.ONLY?.split(",");
for (const d of DESIGNS.filter(d => !only || only.includes(d.key))) {
  const k = new Kernel(oc), bodies: { name: string; body: Body }[] = [{ name: "Board", body: { name: "Board", box: d.board } }];
  for (const p of d.parts) for (const b of p.bodies) bodies.push({ name: b.name, body: b });
  for (const b of d.extra ?? []) bodies.push({ name: b.name, body: b });
  k.meshes = bodies.map(({ name, body }) => ({ shape: solidOf(body), faces: [], name, color: name === "Board" ? [0.1, 0.4, 0.2] as Rgb : COLORS[name[0]] ?? [0.5, 0.5, 0.5], solid: true }));
  const stp = k.writeStep(k.meshes.map((_, i) => i)).slice(), stepName = `${d.key}.step`;
  writeFileSync(join(out, stepName), stp);
  const csv = csvOf(d), m = mesh(d), hi = Math.max(...d.parts.map(p => p.t));
  if (d.sourcesOnly) writeFileSync(join(out, `${d.key}-heat-sources.csv`), csv);
  const manifest = JSON.stringify({
    format: "tubecad-thermal", version: 1, app: "Tube Amp CAD 3.267.0", created: "2026-12-03T17:00:00Z", design: d.title,
    units: { length: "mm", temperature: "C", power: "W", flux: "W/m2" },
    frame: "same as the STEP export: x right, y up, z up from the board's bottom face",
    files: { mesh: `${d.key}-thermal.vtu`, sources: `${d.key}-heat-sources.csv`, picture: `${d.key}-thermal.png`, step: stepName },
    settings: { ambient_C: d.ambient, enclosure: d.enclosure, orientation: d.orientation, operating_point: "dc", grid_mm: 5, emissivity: 0.9 },
    accuracy_C: 15, range_C: [d.ambient, hi],
    ...(d.stack ? { board: d.stack } : {}), ...(d.materials ? { materials: d.materials } : {}),
    parts: d.parts.map(p => ({ part_id: p.id, designator: p.des, step_bodies: p.bodies.map(b => b.name), bbox_mm: bbox(p), p_total_W: p.p, p_board_W: p.pb, p_air_W: p.pa, p_sink_W: p.ps,
      t_body_C: p.t, t_kind: p.kind, t_limit_C: p.limit, heat_path: p.path, mount: p.mount, ...(p.life ? { life_h: p.life } : {}), ...(p.rjc ? { rjc_KW: p.rjc } : {}),
      ...(p.material ? { material: p.material } : {}), ...(p.bodyMats ? { body_materials: p.bodyMats } : {}), ...(p.heat ? { heat_bodies: p.heat } : {}), part: p.part, source: "dc" })),
  }, null, 1);
  writeFileSync(join(out, `${d.key}-thermal.zip`), await zip([
    { name: `${d.key}-thermal.vtu`, data: await writeVtu(m, { encoding: "zlib" }) }, { name: `${d.key}-heat-sources.csv`, data: csv }, { name: `${d.key}-thermal.png`, data: png },
    { name: `${d.key}-thermal.json`, data: manifest }, { name: "README-thermal.txt", data: `Thermal map of "${d.title}" (test board). Open it in MöbiusCAD together with ${stepName}.\n` },
  ]));
  const w = d.parts.reduce((s, p) => s + p.p, 0);
  console.log(`${d.key}: ${bodies.length} bodies, ${d.parts.length} parts, ${w.toFixed(2)} W, STEP ${stp.length} bytes, map ${m.temp.length} points`);
}
process.exit(0);

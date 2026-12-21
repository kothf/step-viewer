// Reference-heavy parts for the references stress test (tests/unit/refStress.test.ts, tests/human/references.mjs).
// Each template is a macro: sizes are global variables, and most features stand on faces and edges of earlier ones
// (sketches on faces, holes on faces, fillets and chamfers on edges, planes from faces, patterns, mirrors), so an
// edit of a size moves, renames or splits what they refer to. `code(name, vals)` gives the macro; the same macro
// with other values is the answer the edited part must match.

const head = (name, vals) => [`const p = mc.newPart(${JSON.stringify(name)});`, ...Object.entries(vals).map(([k, v]) => `p.setVar(${JSON.stringify(k)}, "${v} mm");`)].join("\n");

export const TEMPLATES = {
  // Plate with a boss: boss on the top face, fillet at its foot, chamfer on its top, hole in it, notch on a side face, holes patterned.
  plate: {
    vars: { W: 120, D: 80, T: 12, R: 18, H: 15 },
    body: `const s = p.sketch("XY", "Base sketch"); const r = s.rect(0, 0, "W", "D"); const base = p.extrude(s, "T", { name: "Base" });
const s2 = p.sketch(base.face("top"), "Boss sketch"); const c = s2.circle(0, 0, "R"); const boss = p.extrude(s2, "H", { name: "Boss" });
p.fillet(p.edge(base.face("top"), boss.face(c)), 3, "Boss foot");
p.chamfer(boss.edges("top"), 1.5, "Boss top");
p.hole(boss.face("top"), [0, 0], { size: "M10", name: "Bore" });
const s3 = p.sketch(base.face(r[0]), "Notch sketch"); s3.circle(0, 0, "T/2"); p.cut(s3, 8, { name: "Notch" });
const h = p.hole(base.face("top"), ["W/2 - 12", "D/2 - 12"], { size: "M6", name: "Corner hole" });
p.pattern(h, { dir: "X", count: 2, spacing: "W - 24", flip: true, dir2: "Y", count2: 2, spacing2: "D - 24", flip2: true, name: "Corner holes" });
p.fillet(base.edges("sides"), 4, "Plate corners");`,
  },
  // L bracket: wall on the base's top face, fillet in the corner, holes in base and wall, mirrored gusset-like boss.
  bracket: {
    vars: { W: 90, D: 50, T: 8, H: 60 },
    body: `const s = p.sketch("XY", "Base sketch"); const r = s.rect(0, 0, "W", "D"); const base = p.extrude(s, "T", { name: "Base" });
const s2 = p.sketch(base.face("top"), "Wall sketch"); const w = s2.rect("-W/2 + T/2", 0, "T", "D"); const wall = p.extrude(s2, "H", { name: "Wall" });
p.fillet(p.edge(base.face("top"), wall.face(w[1])), 5, "Corner fillet");
const h = p.hole(base.face("top"), ["W/4", "D/4"], { size: "M8", name: "Base hole" });
p.pattern(h, { dir: "Y", count: 2, spacing: "D/2", flip: true, name: "Base holes" });
const s3 = p.sketch(wall.face("top"), "Lug sketch"); s3.circle("-W/2 + T/2", "D/4", "T/2 - 1"); const lug = p.extrude(s3, 6, { name: "Lug" });
p.chamfer(base.edges("bottom"), 1, "Base chamfer");
p.mirror("XZ", [lug], { name: "Lug mirror" });`,
  },
  // Flange: revolved, bolt holes on its face in a circular pattern, chamfer between disc and hub.
  flange: {
    vars: { R1: 60, R2: 25, T: 10, H: 20, B: 8 },
    body: `const s = p.sketch("XZ", "Profile"); const l = s.polyline([["B", 0], ["R1", 0], ["R1", "T"], ["R2", "T"], ["R2", "T + H"], ["B", "T + H"]], true);
const f = p.revolve(s, { axis: "Z", name: "Flange" });
p.chamfer(p.edge(f.face(l[2]), f.face(l[3])), 2, "Hub chamfer");
const h = p.hole(f.face(l[2]), ["(R1 + R2)/2", 0], { size: "M8", name: "Bolt hole" });
p.circularPattern(h, { axis: "Z", count: 6, name: "Bolt circle" });
p.fillet(p.edge(f.face(l[3]), f.face(l[4])), 2, "Hub top");`,
  },
  // Housing: block with rounded corners, shelled from the top, bottom holes, outer chamfer.
  housing: {
    vars: { W: 100, D: 70, H: 50, T: 4 },
    body: `const s = p.sketch("XY", "Box sketch"); s.rect(0, 0, "W", "D"); const box = p.extrude(s, "H", { name: "Box" });
p.fillet(box.edges("sides"), 8, "Box corners");
p.shell(box.face("top"), "T", { name: "Shell" });
const h = p.hole(box.face("bottom"), ["W/2 - 15", "D/2 - 15"], { size: "M5", name: "Foot hole" });
p.pattern(h, { dir: "X", count: 2, spacing: "W - 30", flip: true, dir2: "Y", count2: 2, spacing2: "D - 30", flip2: true, name: "Foot holes" });
p.chamfer(box.edges("bottom"), 1, "Bottom edge");`,
  },
  // Shaft: stepped revolve, chamfered ends, keyway on a plane offset from XZ.
  shaft: {
    vars: { R1: 12, R2: 9, L1: 60, L2: 40 },
    body: `const s = p.sketch("XY", "Profile"); const l = s.polyline([[0, 0], ["R1", 0], ["R1", "L1"], ["R2", "L1"], ["R2", "L1 + L2"], [0, "L1 + L2"]], true);
const f = p.revolve(s, { axis: "Y", name: "Shaft" });
p.chamfer(p.edge(f.face(l[0]), f.face(l[1])), 1, "End chamfer");
p.chamfer(p.edge(f.face(l[3]), f.face(l[4])), 1, "Tip chamfer");
p.fillet(p.edge(f.face(l[2]), f.face(l[3])), 1, "Step fillet");
const pl = p.plane({ base: "YZ", offset: "R1", name: "Key plane" });
const k = p.sketch(pl, "Key sketch"); k.slot("L1/4", 0, "3*L1/4", 0, 6); p.cut(k, 3, { name: "Keyway" });`,
  },
  // Tower: each level sketched on the top face of the one below, fillet at each foot; a deep chain of face references.
  tower: {
    vars: { A: 80, S: 10, H: 12 },
    body: `const s = p.sketch("XY", "Level 1 sketch"); s.rect(0, 0, "A", "A"); let lv = p.extrude(s, "H", { name: "Level 1" });
for (let i = 2; i <= 4; i++) {
  const k = p.sketch(lv.face("top"), "Level " + i + " sketch"); const r = k.rect(0, 0, "A - " + (i - 1) + "*S*2", "A - " + (i - 1) + "*S*2");
  const nx = p.extrude(k, "H", { name: "Level " + i });
  p.fillet(p.edge(lv.face("top"), nx.face(r[0])), 2, "Foot " + i);
  lv = nx;
}
p.chamfer(lv.edges("top"), 1, "Top chamfer");
const pl = p.plane({ base: lv.face("top"), offset: 0, name: "Top plane" });
const k = p.sketch(pl, "Cap sketch"); k.circle(0, 0, "S"); p.cut(k, "H/2", { name: "Cap pocket" });`,
  },
  // Cover: pocket cut from the top, floor fillets, holes in the pocket floor and on the rim.
  cover: {
    vars: { W: 110, D: 70, T: 14, M: 10, P: 6 },
    body: `const s = p.sketch("XY", "Plate sketch"); s.rect(0, 0, "W", "D"); const plate = p.extrude(s, "T", { name: "Plate" });
const k = p.sketch(plate.face("top"), "Pocket sketch"); k.rect(0, 0, "W - 2*M", "D - 2*M"); const pocket = p.cut(k, "P", { name: "Pocket" });
p.fillet(pocket.edges("sides"), 4, "Pocket corners");
p.fillet(pocket.edges("top"), 2, "Floor fillet");
const h = p.hole(pocket.face("top"), [0, 0], { size: "M12", name: "Centre hole" });
const r = p.hole(plate.face("top"), ["W/2 - M/2", 0], { size: "M4", name: "Rim hole" });
p.mirror("YZ", [r], { name: "Rim mirror" });
p.chamfer(plate.edges("top"), 1, "Outer chamfer");`,
  },
  // Lever: slot-shaped arm, bosses on its top face at both ends, holes through the bosses, fillets at their feet.
  lever: {
    vars: { L: 120, W: 36, T: 8, R: 14, H: 10 },
    body: `const s = p.sketch("XY", "Arm sketch"); s.slot("-L/2", 0, "L/2", 0, "W"); const arm = p.extrude(s, "T", { name: "Arm" });
const k = p.sketch(arm.face("top"), "Boss sketch"); const c1 = k.circle("-L/2", 0, "R"); const c2 = k.circle("L/2", 0, "R*0.8"); const boss = p.extrude(k, "H", { name: "Bosses" });
p.fillet([p.edge(arm.face("top"), boss.face(c1)), p.edge(arm.face("top"), boss.face(c2))], 2, "Boss feet");
p.hole(boss.face("top"), ["-L/2", 0], { size: "M10", name: "Pivot" });
p.hole(boss.face("top"), ["L/2", 0], { size: "M6", name: "Pin" });
p.chamfer(boss.edges("top"), 0.8, "Boss chamfer");`,
  },
};

/** Three sizes of each template (24 parts); `scale` grows every value. */
export const PARTS = Object.entries(TEMPLATES).flatMap(([t, tp]) => [1, 1.25, 0.8].map((k, i) => ({
  name: `${t[0].toUpperCase()}${t.slice(1)} ${String.fromCharCode(65 + i)}`, template: t,
  vals: Object.fromEntries(Object.entries(tp.vars).map(([n, v]) => [n, Math.round(v * k * 10) / 10])),
})));

export function code(template, name, vals, tail = "") {
  return `${head(name, vals)}\n${TEMPLATES[template].body}\n${tail}\nconst b = await p.build();\nreturn JSON.stringify({ ok: b.ok, volume: b.volume, errors: b.errors });`;
}

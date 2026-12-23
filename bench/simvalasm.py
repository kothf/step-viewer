# The CalculiX side of bench/simvalasm.bench.ts (FRS-structural NFR-SIM-022, assemblies). Offline only, never shipped.
# Reads a job (STEP file with several solids, each solid's centre and material, the held and loaded faces by area
# and centre, the force), joins the solids in Gmsh where they touch (fragment = shared nodes, i.e. bonded), meshes
# them with second-order tetrahedra, solves with CalculiX (`ccx`): static, or the first modes (`*FREQUENCY`), and
# writes displacements at the corner nodes, von Mises at the integration points (with the body each lies in), and
# the frequencies.
import json, math, os, subprocess, sys
import gmsh
import numpy as np

job = json.load(open(sys.argv[1]))
work, name, kind = job["work"], job["id"], job.get("kind", "static")
gmsh.initialize()
gmsh.option.setNumber("General.Terminal", 0)
occ = gmsh.model.occ
occ.importShapes(job["step"])
occ.synchronize()
vols = [t for _, t in gmsh.model.getEntities(3)]
_, out_map = occ.fragment([(3, v) for v in vols], [])
occ.synchronize()
vols = [t for _, t in gmsh.model.getEntities(3)]
if len(vols) != len(job["bodies"]): raise SystemExit(f"{name}: {len(vols)} volumes after the fragment, {len(job['bodies'])} bodies")
owner = {}
for v in vols:
    c, m = occ.getCenterOfMass(3, v), occ.getMass(3, v)
    # by volume when the job gives them (a printed part's skin and core share their centre), else by centre
    key = (lambda i: abs(m - job["bodies"][i]["vol"])) if "vol" in job["bodies"][0] else (lambda i: math.dist(c, job["bodies"][i]["c"]))
    owner[v] = min(range(len(job["bodies"])), key=key)
if len(set(owner.values())) != len(vols): raise SystemExit(f"{name}: volumes and bodies do not pair up: {owner}")
surfs = [t for _, t in gmsh.model.getEntities(2)]
info = {t: (occ.getMass(2, t), occ.getCenterOfMass(2, t)) for t in surfs}
box = gmsh.model.getBoundingBox(-1, -1)
diag = math.dist(box[:3], box[3:])

def find(face):
    best, at = None, 1e9
    for t, (a, c) in info.items():
        d = math.dist(c, face["at"]) / diag + abs(a - face["area"]) / max(face["area"], 1e-9)
        if d < at: best, at = t, d
    if at > 0.02: raise SystemExit(f"{name}: no face matches {face} (nearest is off by {at:.3f})")
    return best

fixed = [find(f) for f in job["fixed"]]
loaded = [find(f) for f in job["loaded"]]
gmsh.option.setNumber("Mesh.MeshSizeMax", job["size"])
gmsh.option.setNumber("Mesh.MeshSizeMin", job["size"] / 4)
gmsh.option.setNumber("Mesh.MeshSizeFromCurvature", 24)
if "skin" in job:
    # a printed part: elements of `fine` within the skin (thickness `skin`) of the outer surface, `size` from twice it in
    inner = {t for v in vols if owner[v] == 1 for _, t in gmsh.model.getBoundary([(3, v)], oriented=False)}
    outer = [t for v in vols if owner[v] == 0 for _, t in gmsh.model.getBoundary([(3, v)], oriented=False) if t not in inner]
    fd = gmsh.model.mesh.field.add("Distance"); gmsh.model.mesh.field.setNumbers(fd, "SurfacesList", outer)
    gmsh.model.mesh.field.setNumber(fd, "Sampling", 200)
    th = gmsh.model.mesh.field.add("Threshold"); gmsh.model.mesh.field.setNumber(th, "InField", fd)
    for k, v in (("SizeMin", job["fine"]), ("SizeMax", job["size"]), ("DistMin", job["skin"]), ("DistMax", 2.5 * job["skin"])): gmsh.model.mesh.field.setNumber(th, k, v)
    gmsh.model.mesh.field.setAsBackgroundMesh(th)
    gmsh.option.setNumber("Mesh.MeshSizeExtendFromBoundary", 0)
    gmsh.option.setNumber("Mesh.MeshSizeMin", job["fine"] / 2)
gmsh.option.setNumber("Mesh.ElementOrder", 2)
gmsh.option.setNumber("Mesh.HighOrderOptimize", int(os.environ.get("HOO", "2")))
gmsh.model.mesh.generate(3)
tags, xyz, _ = gmsh.model.mesh.getNodes()
xyz = xyz.reshape(-1, 3)
idx = {int(t): i for i, t in enumerate(tags)}
tets, tbody = [], []
for v in vols:
    et, _, en = gmsh.model.mesh.getElements(3, v)
    for t, n in zip(et, en):
        if t == 11:
            a = np.array([idx[int(q)] for q in n]).reshape(-1, 10)[:, [0, 1, 2, 3, 4, 5, 6, 7, 9, 8]]
            tets.append(a); tbody += [owner[v]] * len(a)
tets, tbody = np.vstack(tets), np.array(tbody)

def tri6(surf):
    out = []
    for s in surf:
        t, _, n = gmsh.model.mesh.getElements(2, s)
        for tt, nn in zip(t, n):
            if tt == 9: out.append(np.array([idx[int(v)] for v in nn]).reshape(-1, 6))
    return np.vstack(out)

fix_nodes = sorted(set(tri6(fixed).ravel().tolist()))
load = np.zeros((len(xyz), 3))
if loaded:
    lt = tri6(loaded)
    p = xyz[lt[:, :3]]
    areas = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2
    for tri, a in zip(lt, areas):
        for m in tri[3:]: load[m] += np.array(job["force"]) * a / 3 / areas.sum()
gmsh.finalize()

# a rigid body is tied to a reference node at its centre and a rotation node (CalculiX *RIGID BODY); a load on it goes
# there as its resultant and moment, so nothing depends on how CalculiX treats forces on the body's own nodes
rigid = job.get("rigid", [])
extra = {}
for b in rigid:
    extra[b] = (len(xyz) + 1 + 2 * len(extra), len(xyz) + 2 + 2 * len(extra))
nl = job.get("nlgeom") or job.get("plastic")
inp = os.path.join(work, name + ".inp")
with open(inp, "w") as f:
    f.write("*NODE, NSET=NALL\n")
    for i, q in enumerate(xyz): f.write(f"{i + 1}, {q[0]:.12g}, {q[1]:.12g}, {q[2]:.12g}\n")
    for b, (rn, qn) in extra.items():
        c = job["bodies"][b]["c"]
        for nn in (rn, qn): f.write(f"{nn}, {c[0]:.12g}, {c[1]:.12g}, {c[2]:.12g}\n")
    for b in range(len(job["bodies"])):
        f.write(f"*ELEMENT, TYPE=C3D10, ELSET=E{b}\n")
        for i in np.nonzero(tbody == b)[0]: f.write(f"{i + 1}, " + ", ".join(str(v + 1) for v in tets[i]) + "\n")
    f.write("*ELSET, ELSET=EALL\n" + "".join(f"E{b},\n" for b in range(len(job["bodies"]))))
    f.write("*NSET, NSET=NFIX\n" + "".join(f"{v + 1},\n" for v in fix_nodes))
    for b, body in enumerate(job["bodies"]):
        m = body["mat"]
        f.write(f"*MATERIAL, NAME=M{b}\n*ELASTIC\n{m['E']}, {m['nu']}\n*DENSITY\n{m['rho']}\n")
        pl = (job.get("plastic") or [None] * len(job["bodies"]))[b]
        if pl: f.write(f"*PLASTIC\n{pl['sy']}, 0\n{pl['sy'] + pl['H'] * 0.5}, 0.5\n")
        if "alpha" in m and "temp" in job: f.write(f"*EXPANSION, ZERO={job.get('ref', 20)}\n{m['alpha']}\n")
        f.write(f"*SOLID SECTION, ELSET=E{b}, MATERIAL=M{b}\n")
    if "temp" in job: f.write(f"*INITIAL CONDITIONS, TYPE=TEMPERATURE\nNALL, {job.get('ref', 20)}\n")
    for b, (rn, qn) in extra.items(): f.write(f"*RIGID BODY, ELSET=E{b}, REF NODE={rn}, ROT NODE={qn}\n")
    f.write("*BOUNDARY\nNFIX, 1, 3\n")
    f.write(("*STEP, NLGEOM, INC=2000\n" if job.get("nlgeom") else "*STEP, INC=2000\n") if nl else "*STEP\n")
    if kind == "modal":
        f.write(f"*FREQUENCY\n{job['modes']}\n*NODE PRINT, NSET=NALL\nU\n*END STEP\n")
    else:
        f.write("*STATIC\n0.05, 1.0, 1e-6, 0.1\n" if nl else "*STATIC\n")
        if "temp" in job: f.write(f"*TEMPERATURE\nNALL, {job['temp']}\n")
        rl = {}
        for b, (rn, qn) in extra.items():
            on = np.zeros(len(xyz), dtype=bool); on[np.unique(tets[tbody == b].ravel())] = True
            mask = on & (np.abs(load).sum(axis=1) > 0)
            if mask.any():
                c = np.array(job["bodies"][b]["c"]); F = load[mask].sum(axis=0); M = np.cross(xyz[mask] - c, load[mask]).sum(axis=0)
                load[mask] = 0; rl[rn] = F; rl[qn] = M
        rows = np.nonzero(np.abs(load).sum(axis=1))[0]
        if len(rows):
            f.write("*CLOAD\n")
            for i in rows:
                for k in range(3):
                    if load[i, k]: f.write(f"{i + 1}, {k + 1}, {load[i, k]:.12g}\n")
        if rl:
            f.write("*CLOAD\n")
            for nn, v in rl.items():
                for k in range(3):
                    if v[k]: f.write(f"{nn}, {k + 1}, {v[k]:.12g}\n")
        f.write("*NODE PRINT, NSET=NALL\nU\n*NODE PRINT, NSET=NFIX, TOTALS=ONLY\nRF\n*EL PRINT, ELSET=EALL\nS\n*EL PRINT, ELSET=EALL\nCOORD\n*END STEP\n")
env = dict(os.environ, OMP_NUM_THREADS=str(os.cpu_count() or 2))
r = subprocess.run(["ccx", name], cwd=work, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
if r.returncode or "Job finished" not in r.stdout: raise SystemExit(f"{name}: ccx failed\n{r.stdout[-2000:]}")

corner = sorted(set(tets[:, :4].ravel().tolist()))
if kind == "modal":
    hz, mode = [], None
    for line in open(os.path.join(work, name + ".dat")):
        s = line.split()
        if "E I G E N V A L U E   O U T P U T" in line: mode = "f"; continue
        if "P A R T I C I P" in line or "displacements" in line: mode = None
        if mode == "f" and len(s) == 5:
            try: hz.append(float(s[3]))
            except ValueError: pass
    json.dump({"nodes": len(xyz), "elements": len(tets), "hz": hz}, open(job["out"], "w"))
    print(f"{name}: CalculiX {len(xyz)} nodes, {len(tets)} elements, modes {[round(h, 3) for h in hz]} Hz")
    sys.exit(0)
u = np.zeros((len(xyz) + 2 * len(extra), 3)); S, C, RF = [], [], None
mode = None
for line in open(os.path.join(work, name + ".dat")):
    s = line.split()
    if not s: continue
    if s[0] == "displacements": mode = "u"; continue
    # a nonlinear step prints every increment: keep the last
    if s[0] == "stresses": mode = "s"; S = []; continue
    if s[0] == "total" and s[1] == "force": mode = "rf"; continue
    if s[0] == "forces": mode = None; continue
    if s[0] == "global" or s[0] == "coordinates":
        if "coordinates" in line: mode = "c"; C = []
        continue
    try: v = [float(x) for x in s]
    except ValueError: mode = None; continue
    if mode == "u" and len(v) == 4: u[int(v[0]) - 1] = v[1:]
    elif mode == "s" and len(v) == 8: S.append(v[2:])
    elif mode == "c" and len(v) == 5: C.append(v[2:])
    elif mode == "rf" and len(v) == 3: RF = v
S, C = np.array(S), np.array(C)
# the elements are printed by number, four integration points each
ipbody = np.repeat(tbody, 4)
if len(S) != 4 * len(tets) or len(C) != len(S): raise SystemExit(f"{name}: read {len(S)} stresses and {len(C)} points for {len(tets)} elements")
vm = np.sqrt(0.5 * ((S[:, 0] - S[:, 1]) ** 2 + (S[:, 1] - S[:, 2]) ** 2 + (S[:, 2] - S[:, 0]) ** 2) + 3 * (S[:, 3] ** 2 + S[:, 4] ** 2 + S[:, 5] ** 2))
fx = xyz[fix_nodes]
far = np.ones(len(C), dtype=bool)
for a in range(0, len(C), 4000):
    c = C[a:a + 4000]
    d = np.min(np.linalg.norm(c[:, None, :] - fx[None, ::max(1, len(fx) // 400), :], axis=2), axis=1)
    far[a:a + 4000] = d > 0.1 * diag
json.dump({"nodes": len(xyz), "elements": len(tets), "pos": xyz[corner].ravel().tolist(), "u": u[:len(xyz)][corner].ravel().tolist(), "ip": C.ravel().tolist(), "vm": vm.tolist(), "body": ipbody.tolist(), "far": far.astype(int).tolist(), "reaction": RF}, open(job["out"], "w"))
print(f"{name}: CalculiX {len(xyz)} nodes, {len(tets)} elements, largest displacement {np.linalg.norm(u, axis=1).max():.6g} mm, reaction {RF}")

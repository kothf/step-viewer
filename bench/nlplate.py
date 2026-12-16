# The CalculiX side of bench/nlplate.bench.ts (program R11-5). Offline only, never shipped.
# A quarter of a plate 200 × 100 × 5 mm with a 40 mm hole in the middle, pulled along x past yield (J2, linear
# hardening, small strains), meshed with second-order tetrahedra in Gmsh and solved by CalculiX (`ccx`) in fixed
# load increments. Writes the mean end displacement per increment and the equivalent plastic strain at the sample
# points of the job (nearest integration point).
#   python3 bench/nlplate.py <job.json>   job: {work, F, size, E, nu, sy, et, incs, pts: [x, y, z, …]}
import json, os, subprocess, sys
import gmsh
import numpy as np
from scipy.spatial import cKDTree

job = json.load(open(sys.argv[1]))
work = job["work"]
L, W, T, R = 100.0, 50.0, 2.5, 20.0
gmsh.initialize()
gmsh.option.setNumber("General.Terminal", 0)
box = gmsh.model.occ.addBox(0, 0, 0, L, W, T)
cyl = gmsh.model.occ.addCylinder(0, 0, 0, 0, 0, T, R)
gmsh.model.occ.cut([(3, box)], [(3, cyl)])
gmsh.model.occ.synchronize()
size = job["size"]
# finer at the hole, where the plastic zone starts
f = gmsh.model.mesh.field
d = f.add("Distance")
hole = [t for _, t in gmsh.model.getEntities(2) if abs(gmsh.model.occ.getMass(2, t) - np.pi * R / 2 * T) < 1e-3]
f.setNumbers(d, "SurfacesList", hole)
th = f.add("Threshold")
f.setNumber(th, "InField", d); f.setNumber(th, "SizeMin", size / 2); f.setNumber(th, "SizeMax", size)
f.setNumber(th, "DistMin", 2); f.setNumber(th, "DistMax", 25)
f.setAsBackgroundMesh(th)
gmsh.option.setNumber("Mesh.MeshSizeExtendFromBoundary", 0)
gmsh.option.setNumber("Mesh.MeshSizeFromPoints", 0)
gmsh.option.setNumber("Mesh.MeshSizeFromCurvature", 0)
gmsh.option.setNumber("Mesh.ElementOrder", 2)
gmsh.option.setNumber("Mesh.HighOrderOptimize", 2)
gmsh.model.mesh.generate(3)
tags, xyz, _ = gmsh.model.mesh.getNodes()
xyz = xyz.reshape(-1, 3)
idx = {int(t): i for i, t in enumerate(tags)}
tets = None
for t, n in zip(*gmsh.model.mesh.getElements(3)[::2]):
    if t == 11: tets = np.array([idx[int(v)] for v in n]).reshape(-1, 10)
tets = tets[:, [0, 1, 2, 3, 4, 5, 6, 7, 9, 8]]

def surf_at(axis, at):
    out = []
    for _, s in gmsh.model.getEntities(2):
        b = gmsh.model.getBoundingBox(2, s)
        if abs(b[axis] - at) < 1e-6 and abs(b[axis + 3] - at) < 1e-6: out.append(s)
    return out

def tri6(surfs):
    out = []
    for s in surfs:
        t, _, n = gmsh.model.mesh.getElements(2, s)
        for tt, nn in zip(t, n):
            if tt == 9: out.append(np.array([idx[int(v)] for v in nn]).reshape(-1, 6))
    return np.vstack(out)

sym = [sorted(set(tri6(surf_at(a, 0)).ravel().tolist())) for a in range(3)]
lt = tri6(surf_at(0, L))
p = xyz[lt[:, :3]]
areas = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2
load = np.zeros(len(xyz))
for tri, a in zip(lt, areas):
    for m in tri[3:]: load[m] += job["F"] * a / 3 / areas.sum()
loaded = sorted(set(lt.ravel().tolist()))
gmsh.finalize()

E, et, sy = job["E"], job["et"], job["sy"]
hp = E * et / (E - et)
name = "nlplate"
with open(os.path.join(work, name + ".inp"), "w") as f:
    f.write("*NODE, NSET=NALL\n")
    for i, q in enumerate(xyz): f.write(f"{i + 1}, {q[0]:.12g}, {q[1]:.12g}, {q[2]:.12g}\n")
    f.write("*ELEMENT, TYPE=C3D10, ELSET=EALL\n")
    for i, e in enumerate(tets): f.write(f"{i + 1}, " + ", ".join(str(v + 1) for v in e) + "\n")
    for a, ns in enumerate(sym): f.write(f"*NSET, NSET=S{a}\n" + "".join(f"{v + 1},\n" for v in ns))
    f.write("*NSET, NSET=NLOAD\n" + "".join(f"{v + 1},\n" for v in loaded))
    f.write(f"*MATERIAL, NAME=M\n*ELASTIC\n{E}, {job['nu']}\n*PLASTIC\n{sy}, 0\n{sy + hp * 0.5}, 0.5\n")
    f.write("*SOLID SECTION, ELSET=EALL, MATERIAL=M\n")
    f.write("*BOUNDARY\nS0, 1, 1\nS1, 2, 2\nS2, 3, 3\n")
    inc = 1 / job["incs"]
    f.write(f"*STEP, INC=1000\n*STATIC, DIRECT\n{inc}, 1\n*CLOAD\n")
    for i in np.nonzero(load)[0]: f.write(f"{i + 1}, 1, {load[i]:.12g}\n")
    f.write("*NODE PRINT, NSET=NLOAD\nU\n*EL PRINT, ELSET=EALL\nPEEQ\n*EL PRINT, ELSET=EALL\nCOORD\n*END STEP\n")
env = dict(os.environ, OMP_NUM_THREADS=str(os.cpu_count() or 2))
r = subprocess.run(["ccx", name], cwd=work, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
if r.returncode: raise SystemExit(r.stdout[-3000:])

# .dat: blocks "displacements (vx,vy,vz) for set NLOAD and time  t" then "i ux uy uz" rows
lam, ux, peq, coord = [], [], {}, {}
mode, rows = None, []
for line in open(os.path.join(work, name + ".dat")):
    s = line.split()
    if not s: continue
    if line.strip().startswith("displacements"):
        lam.append(float(s[-1])); mode = "u"; rows = []; ux.append(rows); continue
    if "equivalent plastic strain" in line: mode = "peq"; peq = {}; continue
    if "global coordinates" in line: mode = "c"; coord = {}; continue
    try: vals = [float(v) for v in s]
    except ValueError: mode = None; continue
    if mode == "u": rows.append(vals[1])
    elif mode == "peq": peq[(int(vals[0]), int(vals[1]))] = vals[2]
    elif mode == "c": coord[(int(vals[0]), int(vals[1]))] = vals[2:5]
keys = sorted(coord)
tree = cKDTree(np.array([coord[k] for k in keys]))
pts = np.array(job["pts"]).reshape(-1, 3)
_, near = tree.query(pts)
out = {
    "nodes": len(xyz), "tets": len(tets),
    "lambda": lam, "u": [float(np.mean(u)) for u in ux],
    "peq": [peq.get(keys[i], 0.0) for i in near],
}
json.dump(out, open(os.path.join(work, "ccx.json"), "w"))
print(f"nodes {len(xyz)} tets {len(tets)} increments {len(lam)} end u {out['u'][-1]:.5f}")

# Reference answers for separating contact (FRS-verification V2, AT-NC-1..4), run offline with CalculiX + Gmsh:
#   python3 bench/contactref.py <work folder> [case] [size]
# Each case is a few boxes made here in Gmsh, meshed apart (no shared nodes) with second-order tetrahedra, joined by
# frictionless surface-to-surface penalty contact (linear pressure-overclosure, slope K = 50 E / h), solved by `ccx` in a
# nonlinear static step. Writes <case>.json: corner nodes and displacements, the contact pressure and opening at each
# slave face's integration points, the reactions. Never shipped. Results: docs/verification-manual.md (VM-S30 on).
import json, math, os, subprocess, sys
import gmsh
import numpy as np

STEEL = {"E": 210000.0, "nu": 0.3}
ALU = {"E": 70000.0, "nu": 0.33}
# boxes: lo, hi, material. fixed: (body, face, dofs). loads: (body, face, force N). pairs: (slave body, slave face, master body, master face)
# face = "x0" | "x1" | "y0" | "y1" | "z0" | "z1" of that body's box.
CASES = {
  # AT-NC-1: two blocks stacked, the lower held underneath, the upper's top pressed down; sides of the upper held in x, y
  "stack-press": {"boxes": [([0, 0, 0], [40, 40, 20], STEEL), ([0, 0, 20], [40, 40, 40], STEEL)],
    "fixed": [(0, "z0", [1, 2, 3]), (1, "x0", [1]), (1, "y0", [2])], "loads": [(1, "z1", [0, 0, -10000])], "pairs": [(1, "z0", 0, "z1")]},
  # AT-NC-4: lift-off. An aluminium bar 100 x 20 x 10 held at its left end lies on a steel plate 80 x 40 x 10 under its
  # right part (x 20..100); the plate's underside held; the bar's right end pushed down. The bar bends onto the plate:
  # it bears near the plate's right edge and lifts off towards the left.
  "liftoff": {"boxes": [([20, -10, -10], [100, 30, 0], STEEL), ([0, 0, 0], [100, 20, 10], ALU)],
    "fixed": [(0, "z0", [1, 2, 3]), (1, "x0", [1, 2, 3])], "loads": [(1, "x1", [0, 0, -2000])], "pairs": [(1, "z0", 0, "z1")]},
  # AT-NC-3: as stack-press with the upper block 0.05 mm up, pushed down by an enforced 0.1 mm on its top
  "stack-gap": {"boxes": [([0, 0, 0], [40, 40, 20], STEEL), ([0, 0, 20.05], [40, 40, 40.05], STEEL)],
    "fixed": [(0, "z0", [1, 2, 3]), (1, "x0", [1]), (1, "y0", [2])], "disp": [(1, "z1", 3, -0.1)], "loads": [], "pairs": [(1, "z0", 0, "z1")]},
  # AT-FC-3 (V3): friction. The stack pressed by 10 kN, then the upper block's side pushed along +X by an enforced
  # displacement; Coulomb friction mu 0.2. Small push: sticks (reaction from the blocks' shear); large push: slips
  # (reaction mu N = 2 kN). shear-mid is in between: part of the face slips.
  "shear-stick": {"boxes": [([0, 0, 0], [40, 40, 20], STEEL), ([0, 0, 20], [40, 40, 40], STEEL)], "mu": 0.2,
    "fixed": [(0, "z0", [1, 2, 3]), (1, "y0", [2])], "disp": [(1, "x0", 1, 0.0005)], "loads": [(1, "z1", [0, 0, -10000])], "pairs": [(1, "z0", 0, "z1")]},
  "shear-mid": {"boxes": [([0, 0, 0], [40, 40, 20], STEEL), ([0, 0, 20], [40, 40, 40], STEEL)], "mu": 0.2,
    "fixed": [(0, "z0", [1, 2, 3]), (1, "y0", [2])], "disp": [(1, "x0", 1, 0.0015)], "loads": [(1, "z1", [0, 0, -10000])], "pairs": [(1, "z0", 0, "z1")]},
  "shear-slip": {"boxes": [([0, 0, 0], [40, 40, 20], STEEL), ([0, 0, 20], [40, 40, 40], STEEL)], "mu": 0.2,
    "fixed": [(0, "z0", [1, 2, 3]), (1, "y0", [2])], "disp": [(1, "x0", 1, 0.02)], "loads": [(1, "z1", [0, 0, -10000])], "pairs": [(1, "z0", 0, "z1")]},
}

work = sys.argv[1]; only = sys.argv[2] if len(sys.argv) > 2 else None
size = float(sys.argv[3]) if len(sys.argv) > 3 else 2.5
os.makedirs(work, exist_ok=True)
FACE = {"x0": (0, 0), "x1": (0, 1), "y0": (1, 0), "y1": (1, 1), "z0": (2, 0), "z1": (2, 1)}
TETF = [(0, 1, 2), (0, 3, 1), (1, 3, 2), (2, 3, 0)]   # CalculiX C3D4/C3D10 faces 1..4

for name, cs in CASES.items():
    if only and name != only: continue
    gmsh.initialize(); gmsh.option.setNumber("General.Terminal", 0)
    occ = gmsh.model.occ
    vols = [occ.addBox(*lo, *(h - l for h, l in zip(hi, lo))) for lo, hi, _ in cs["boxes"]]
    occ.synchronize()
    def faceOf(b, f):
        lo, hi, _ = cs["boxes"][b]; ax, side = FACE[f]; at = (hi if side else lo)[ax]
        for _, s in gmsh.model.getBoundary([(3, vols[b])], oriented=False):
            c = occ.getCenterOfMass(2, s)
            bb = gmsh.model.getBoundingBox(2, s)
            if abs(bb[ax] - at) < 1e-4 and abs(bb[3 + ax] - at) < 1e-4: return s
        raise SystemExit(f"{name}: no face {f} on body {b}")
    gmsh.option.setNumber("Mesh.MeshSizeMax", size); gmsh.option.setNumber("Mesh.MeshSizeMin", size / 4)
    gmsh.option.setNumber("Mesh.ElementOrder", 2); gmsh.option.setNumber("Mesh.HighOrderOptimize", 2)
    gmsh.model.mesh.generate(3)
    tags, xyz, _ = gmsh.model.mesh.getNodes(); xyz = xyz.reshape(-1, 3)
    idx = {int(t): i for i, t in enumerate(tags)}
    tets, tb = [], []
    for b, v in enumerate(vols):
        et, _, en = gmsh.model.mesh.getElements(3, v)
        for t, n in zip(et, en):
            if t == 11:
                a = np.array([idx[int(q)] for q in n]).reshape(-1, 10)[:, [0, 1, 2, 3, 4, 5, 6, 7, 9, 8]]
                tets.append(a); tb += [b] * len(a)
    tets, tb = np.vstack(tets), np.array(tb)
    def tri6(s):
        t, _, n = gmsh.model.mesh.getElements(2, s)
        return np.vstack([np.array([idx[int(v)] for v in nn]).reshape(-1, 6) for tt, nn in zip(t, n) if tt == 9])
    # element faces of a surface: the tet of the body holding the triangle's three corners
    def elfaces(b, s):
        tris = tri6(s); out = []
        own = np.nonzero(tb == b)[0]
        by = {}
        for e in own:
            for k, f in enumerate(TETF):
                by[frozenset(tets[e][list(f)].tolist())] = (e, k + 1)
        for t in tris:
            out.append(by[frozenset(t[:3].tolist())])
        return out
    fixsets = [(sorted(set(tri6(faceOf(b, f)).ravel().tolist())), d) for b, f, d in cs["fixed"]]
    dispsets = [(sorted(set(tri6(faceOf(b, f)).ravel().tolist())), d, v) for b, f, d, v in cs.get("disp", [])]
    load = np.zeros((len(xyz), 3))
    for b, f, F in cs["loads"]:
        lt = tri6(faceOf(b, f)); p = xyz[lt[:, :3]]
        ar = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2
        for tri, a in zip(lt, ar):
            for m in tri[3:]: load[m] += np.array(F) * a / 3 / ar.sum()
    pairs = [(elfaces(sb, faceOf(sb, sf)), elfaces(mb, faceOf(mb, mf))) for sb, sf, mb, mf in cs["pairs"]]
    gmsh.finalize()
    E = max(m["E"] for _, _, m in cs["boxes"])
    K = 50 * E / size
    inp = os.path.join(work, name + ".inp")
    with open(inp, "w") as f:
        f.write("*NODE, NSET=NALL\n" + "".join(f"{i + 1}, {q[0]:.12g}, {q[1]:.12g}, {q[2]:.12g}\n" for i, q in enumerate(xyz)))
        for b in range(len(vols)):
            f.write(f"*ELEMENT, TYPE=C3D10, ELSET=E{b}\n" + "".join(f"{i + 1}, " + ", ".join(str(v + 1) for v in tets[i]) + "\n" for i in np.nonzero(tb == b)[0]))
            m = cs["boxes"][b][2]
            f.write(f"*MATERIAL, NAME=M{b}\n*ELASTIC\n{m['E']}, {m['nu']}\n*SOLID SECTION, ELSET=E{b}, MATERIAL=M{b}\n")
        f.write("*ELSET, ELSET=EALL\n" + "".join(f"E{b},\n" for b in range(len(vols))))
        for k, (ns, _) in enumerate(fixsets): f.write(f"*NSET, NSET=F{k}\n" + "".join(f"{v + 1},\n" for v in ns))
        for k, (ns, _, _) in enumerate(dispsets): f.write(f"*NSET, NSET=D{k}\n" + "".join(f"{v + 1},\n" for v in ns))
        for k, (sl, ma) in enumerate(pairs):
            f.write(f"*SURFACE, NAME=S{k}\n" + "".join(f"{e + 1}, S{q}\n" for e, q in sl))
            f.write(f"*SURFACE, NAME=M{k}\n" + "".join(f"{e + 1}, S{q}\n" for e, q in ma))
            f.write(f"*CONTACT PAIR, INTERACTION=SI, TYPE=SURFACE TO SURFACE\nS{k}, M{k}\n")
        f.write(f"*SURFACE INTERACTION, NAME=SI\n*SURFACE BEHAVIOR, PRESSURE-OVERCLOSURE=LINEAR\n{K:.6g}, 0.0, {size / 1000:.6g}\n" + (f"*FRICTION\n{cs['mu']}, {K / 10:.6g}\n" if cs.get("mu") else ""))
        f.write("*BOUNDARY\n" + "".join(f"F{k}, {d}, {d}\n" for k, (_, ds) in enumerate(fixsets) for d in ds))
        f.write("*STEP, INC=200\n*STATIC\n0.1, 1.0, 1e-5, 0.25\n")
        if dispsets: f.write("*BOUNDARY\n" + "".join(f"D{k}, {d}, {d}, {v}\n" for k, (_, d, v) in enumerate(dispsets)))
        rows = np.nonzero(np.abs(load).sum(axis=1))[0]
        if len(rows): f.write("*CLOAD\n" + "".join(f"{i + 1}, {k + 1}, {load[i, k]:.12g}\n" for i in rows for k in range(3) if load[i, k]))
        f.write("*NODE PRINT, NSET=NALL\nU\n" + "".join(f"*NODE PRINT, NSET=F{k}, TOTALS=ONLY\nRF\n" for k in range(len(fixsets))) + "".join(f"*NODE PRINT, NSET=D{k}, TOTALS=ONLY\nRF\n" for k in range(len(dispsets))))
        f.write("*CONTACT PRINT\nCSTR\n*END STEP\n")
    env = dict(os.environ, OMP_NUM_THREADS=str(os.cpu_count() or 2))
    r = subprocess.run(["ccx", name], cwd=work, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if "Job finished" not in r.stdout: raise SystemExit(f"{name}: ccx failed\n{r.stdout[-3000:]}")
    # the last increment's values
    U = np.zeros((len(xyz), 3)); RF = []; CS = []
    mode = None
    for line in open(os.path.join(work, name + ".dat")):
        s = line.split()
        if not s: continue
        if s[0] == "displacements": mode = "u"; U[:] = 0; continue
        if s[0] == "total" and s[1] == "force": mode = "rf"; continue
        if s[0] == "contact": mode = "c"; CS = [] if not RF or len(RF) >= len(fixsets) + len(dispsets) else CS; continue
        if line.startswith(" forces"): RF = [] if len(RF) >= len(fixsets) + len(dispsets) else RF; continue
        try: v = [float(x) for x in s]
        except ValueError: mode = None; continue
        if mode == "u" and len(v) == 4: U[int(v[0]) - 1] = v[1:]
        elif mode == "rf" and len(v) == 3: RF.append(v)
        elif mode == "c" and len(v) >= 4: CS.append(v)
    RF = RF[-(len(fixsets) + len(dispsets)):]
    corner = sorted(set(tets[:, :4].ravel().tolist()))
    nb = np.zeros(len(xyz), dtype=int)
    for e in range(len(tets)): nb[tets[e, :4]] = tb[e]
    out = {"case": name, "nodes": len(xyz), "elements": len(tets), "K": K, "pos": xyz[corner].ravel().tolist(), "u": U[corner].ravel().tolist(), "body": nb[corner].tolist(), "reactions": RF,
           "cstr": CS[-2000:]}
    json.dump(out, open(os.path.join(work, name + ".json"), "w"))
    print(f"{name}: {len(xyz)} nodes, largest displacement {np.linalg.norm(U, axis=1).max():.6g} mm, reactions {RF}, contact rows {len(CS)}")

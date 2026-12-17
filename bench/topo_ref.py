"""Reference SIMP topology optimiser (independent of the app's TypeScript), for docs/FRS-topology.md R1/R3.

Same algorithm as src/sim/topo: 8-node hexahedra (2x2x2 Gauss), density filter with cone weights, optimality
criteria update, direct sparse solve. Node (i, j, k) = i + (nx+1)(j + (ny+1)k); element (i, j, k) = i + nx(j + ny k).

python3 bench/topo_ref.py <case> <out.json> [maxloop]   case = cantilever | mbb | bar
"""
import json, sys, time
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve


def ke_hex(E=1.0, nu=0.3):
    """24x24 stiffness of a unit cube element, dofs = 3 per node, nodes in order (0,0,0),(1,0,0),(0,1,0),(1,1,0),(0,0,1),..."""
    lam = E * nu / ((1 + nu) * (1 - 2 * nu)); mu = E / (2 * (1 + nu))
    D = np.zeros((6, 6))
    D[:3, :3] = lam; D[np.arange(3), np.arange(3)] += 2 * mu; D[3:, 3:] = np.eye(3) * mu
    g = np.array([-1, 1]) / np.sqrt(3) * 0.5 + 0.5
    K = np.zeros((24, 24))
    corners = [(a, b, c) for c in (0, 1) for b in (0, 1) for a in (0, 1)]
    for gx in g:
        for gy in g:
            for gz in g:
                B = np.zeros((6, 24))
                for n, (a, b, c) in enumerate(corners):
                    fx = (1 if a else -1) * (gy if b else 1 - gy) * (gz if c else 1 - gz)
                    fy = (gx if a else 1 - gx) * (1 if b else -1) * (gz if c else 1 - gz)
                    fz = (gx if a else 1 - gx) * (gy if b else 1 - gy) * (1 if c else -1)
                    B[0, 3 * n] = fx; B[1, 3 * n + 1] = fy; B[2, 3 * n + 2] = fz
                    B[3, 3 * n] = fy; B[3, 3 * n + 1] = fx
                    B[4, 3 * n + 1] = fz; B[4, 3 * n + 2] = fy
                    B[5, 3 * n] = fz; B[5, 3 * n + 2] = fx
                K += B.T @ D @ B / 8
    return K


def run(case, maxloop=200):
    if case == "cantilever":
        nx, ny, nz, vf, p, rmin = 60, 20, 4, 0.3, 3.0, 1.5
    elif case == "mbb":
        nx, ny, nz, vf, p, rmin = 60, 20, 2, 0.5, 3.0, 1.5
    else:
        nx, ny, nz, vf, p, rmin = 80, 8, 8, 1.0, 3.0, 1.5
    nn = (nx + 1) * (ny + 1) * (nz + 1); ndof = 3 * nn; ne = nx * ny * nz
    node = lambda i, j, k: i + (nx + 1) * (j + (ny + 1) * k)
    KE = ke_hex()
    edof = np.zeros((ne, 24), dtype=np.int64)
    for k in range(nz):
        for j in range(ny):
            for i in range(nx):
                e = i + nx * (j + ny * k)
                ns = [node(i + a, j + b, k + c) for c in (0, 1) for b in (0, 1) for a in (0, 1)]
                edof[e] = np.array([[3 * n, 3 * n + 1, 3 * n + 2] for n in ns]).ravel()
    iK = np.kron(edof, np.ones((24, 1), dtype=np.int64)).ravel()
    jK = np.kron(edof, np.ones((1, 24), dtype=np.int64)).ravel()
    F = np.zeros(ndof); fixed = []
    if case == "cantilever":
        for k in range(nz + 1):
            for j in range(ny + 1):
                n = node(0, j, k); fixed += [3 * n, 3 * n + 1, 3 * n + 2]
            F[3 * node(nx, 0, k) + 1] = -1.0
    elif case == "mbb":
        for k in range(nz + 1):
            for j in range(ny + 1):
                fixed.append(3 * node(0, j, k))
            fixed.append(3 * node(nx, 0, k) + 1)
            F[3 * node(0, ny, k) + 1] = -1.0
        fixed += [3 * n + 2 for n in range(nn)]
    else:
        for k in range(nz + 1):
            for j in range(ny + 1):
                n = node(0, j, k); fixed += [3 * n, 3 * n + 1, 3 * n + 2]
                F[3 * node(nx, j, k) + 1] = -1.0 / ((ny + 1) * (nz + 1))
    fixed = np.unique(np.array(fixed)); free = np.setdiff1d(np.arange(ndof), fixed)
    # density filter
    rows, cols, vals = [], [], []
    r = int(np.ceil(rmin)) - 1
    for k in range(nz):
        for j in range(ny):
            for i in range(nx):
                e = i + nx * (j + ny * k)
                for kk in range(max(k - r, 0), min(k + r, nz - 1) + 1):
                    for jj in range(max(j - r, 0), min(j + r, ny - 1) + 1):
                        for ii in range(max(i - r, 0), min(i + r, nx - 1) + 1):
                            w = rmin - np.sqrt((i - ii) ** 2 + (j - jj) ** 2 + (k - kk) ** 2)
                            if w > 0:
                                rows.append(e); cols.append(ii + nx * (jj + ny * kk)); vals.append(w)
    H = coo_matrix((vals, (rows, cols)), shape=(ne, ne)).tocsr(); Hs = np.asarray(H.sum(1)).ravel()
    Emin, E0 = 1e-9, 1.0
    x = np.full(ne, vf); xP = x.copy(); hist = []; t0 = time.time(); change = 1.0; it = 0
    while change > 0.01 and it < maxloop:
        it += 1
        sK = (KE.ravel()[None, :] * (Emin + xP ** p * (E0 - Emin))[:, None]).ravel()
        K = coo_matrix((sK, (iK, jK)), shape=(ndof, ndof)).tocsc()
        U = np.zeros(ndof)
        U[free] = spsolve(K[free][:, free], F[free])
        ue = U[edof]
        ce = np.einsum("ij,jk,ik->i", ue, KE, ue)
        c = float(((Emin + xP ** p * (E0 - Emin)) * ce).sum())
        dc = -p * xP ** (p - 1) * (E0 - Emin) * ce
        dv = np.ones(ne)
        dc = np.asarray(H @ (dc / Hs)); dv = np.asarray(H @ (dv / Hs))
        if vf >= 1.0:
            hist.append([c, float(xP.mean()), 0.0]); break
        l1, l2, move = 0.0, 1e9, 0.2
        while (l2 - l1) / (l1 + l2) > 1e-3:
            lm = 0.5 * (l2 + l1)
            xn = np.maximum(0.0, np.maximum(x - move, np.minimum(1.0, np.minimum(x + move, x * np.sqrt(-dc / dv / lm)))))
            xP = np.asarray(H @ xn) / Hs
            if xP.sum() > vf * ne: l1 = lm
            else: l2 = lm
        change = float(np.abs(xn - x).max()); x = xn
        hist.append([c, float(xP.mean()), change])
        print(f"it {it} c {c:.6f} vol {xP.mean():.4f} ch {change:.4f}", flush=True)
    tip = None
    if case == "bar":
        tip = float(np.mean([U[3 * node(nx, j, k) + 1] for k in range(nz + 1) for j in range(ny + 1)]))
    return {"case": case, "n": [nx, ny, nz], "iterations": it, "c": hist[-1][0], "c0": hist[0][0],
            "vol": float(xP.mean()), "hist": hist, "x": xP.tolist(), "tip": tip, "seconds": time.time() - t0}


if __name__ == "__main__":
    res = run(sys.argv[1], int(sys.argv[3]) if len(sys.argv) > 3 else 200)
    json.dump(res, open(sys.argv[2], "w"))
    print(json.dumps({k: v for k, v in res.items() if k not in ("x", "hist")}))

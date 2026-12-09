# Flow analysis (V6 probe): a body-fitted mesh round a NACA four-digit section for bench/flowlayer-openfoam.sh.
# Offline, never shipped.  python3 bench/flowlayer.py <out.msh> <code> <cells per chord> <layer> [splits]
#   layer = 0: no layer, cells of one size at the surface (like the app's cut cells, but fitted to the outline)
#   layer = first cell height in chords: a layer of thin cells along the surface (growth 1.2, up to the outer size)
#   splits: the cells at the surface are 2^splits times smaller than the cells per chord say (the tunnel's wall levels)
# Chord 1 along x, nose at the origin, one cell thick along z, far boundary 24 chords away.
import sys, math, gmsh

out, code, per, first = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
m, p, t = int(code[0]) / 100, int(code[1]) / 10, int(code[2:]) / 100
split = int(sys.argv[5]) if len(sys.argv) > 5 else 0
h, FAR = 1 / per, 24
hs = h / 2 ** split

def side(n, up):
    pts = []
    for i in range(n + 1):
        x = 0.5 * (1 - math.cos(math.pi * i / n))
        yt = 5 * t * (0.2969 * math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
        yc = dy = 0.0
        if m > 0:
            if x < p: yc = m / (p * p) * (2 * p * x - x * x); dy = 2 * m / (p * p) * (p - x)
            else: yc = m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x); dy = 2 * m / ((1 - p) ** 2) * (p - x)
        th = math.atan(dy)
        pts.append((x - yt * math.sin(th), yc + yt * math.cos(th)) if up else (x + yt * math.sin(th), yc - yt * math.cos(th)))
    return pts

gmsh.initialize(); gmsh.option.setNumber("General.Terminal", 0)
g = gmsh.model.geo
N = 200
up, dn = side(N, True), side(N, False)
nose = g.addPoint(0, 0, 0); tail = g.addPoint(1, 0, 0)
pu = [nose] + [g.addPoint(x, y, 0) for x, y in up[1:-1]] + [tail]
pd = [nose] + [g.addPoint(x, y, 0) for x, y in dn[1:-1]] + [tail]
su, sd = g.addSpline(pu), g.addSpline(pd)
c0 = g.addPoint(0.5, 0, 0)
fp = [g.addPoint(0.5 + FAR * math.cos(a), FAR * math.sin(a), 0) for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2)]
arcs = [g.addCircleArc(fp[i], c0, fp[(i + 1) % 4]) for i in range(4)]
foil = g.addCurveLoop([su, -sd]); far = g.addCurveLoop(arcs)
s = g.addPlaneSurface([far, foil])
g.synchronize()
f = gmsh.model.mesh.field
d = f.add("Distance"); f.setNumbers(d, "CurvesList", [su, sd]); f.setNumber(d, "Sampling", 2000)
# the surface size out to 0.75 chord (the tunnel keeps one size above the surface there), then growing to the far boundary
th = f.add("Threshold"); f.setNumber(th, "InField", d); f.setNumber(th, "SizeMin", h); f.setNumber(th, "SizeMax", 3); f.setNumber(th, "DistMin", 0.05); f.setNumber(th, "DistMax", FAR)
fine = f.add("Threshold"); f.setNumber(fine, "InField", d); f.setNumber(fine, "SizeMin", hs); f.setNumber(fine, "SizeMax", 3); f.setNumber(fine, "DistMin", 2 * hs); f.setNumber(fine, "DistMax", 2 * hs + (3 - hs) / 0.35)
near = f.add("Threshold"); f.setNumber(near, "InField", d); f.setNumber(near, "SizeMin", 2 * h); f.setNumber(near, "SizeMax", 3); f.setNumber(near, "DistMin", 0.75); f.setNumber(near, "DistMax", FAR)
wake = f.add("Box"); f.setNumber(wake, "VIn", 2 * h); f.setNumber(wake, "VOut", 3)
for k, v in (("XMin", 1), ("XMax", 3), ("YMin", -0.4), ("YMax", 0.4), ("Thickness", 3)): f.setNumber(wake, k, v)
mn = f.add("Min"); f.setNumbers(mn, "FieldsList", [th, near, wake, fine]); f.setAsBackgroundMesh(mn)
for o in ("MeshSizeExtendFromBoundary", "MeshSizeFromPoints", "MeshSizeFromCurvature"): gmsh.option.setNumber("Mesh." + o, 0)
if first > 0:
    bl = f.add("BoundaryLayer"); f.setNumbers(bl, "CurvesList", [su, sd]); f.setNumbers(bl, "FanPointsList", [tail]); f.setNumbers(bl, "FanPointsSizesList", [9])
    thick, hh, n = 0.0, first, 0
    while hh < hs and n < 60: thick += hh; hh *= 1.2; n += 1
    f.setNumber(bl, "Size", first); f.setNumber(bl, "Ratio", 1.2); f.setNumber(bl, "Thickness", thick); f.setNumber(bl, "Quads", 1)
    f.setAsBoundaryLayer(bl)
gmsh.option.setNumber("Mesh.Algorithm", 6)
ext = gmsh.model.geo.extrude([(2, s)], 0, 0, 1, numElements=[1], recombine=True)
g.synchronize()
vol = [e[1] for e in ext if e[0] == 3]
surf = {e[1] for e in ext if e[0] == 2}
top = ext[0][1]
bnd = [abs(b[1]) for b in gmsh.model.getBoundary([(3, vol[0])], oriented=False)]
wall, farS = [], []
for b in bnd:
    if b in (s, top): continue
    x0, y0, _, x1, y1, _ = gmsh.model.getBoundingBox(2, b)
    (wall if max(abs(x0), abs(x1), abs(y0), abs(y1)) < 2 else farS).append(b)
gmsh.model.addPhysicalGroup(2, wall, name="wing"); gmsh.model.addPhysicalGroup(2, farS, name="far")
gmsh.model.addPhysicalGroup(2, [s, top], name="frontAndBack"); gmsh.model.addPhysicalGroup(3, vol, name="air")
gmsh.model.mesh.generate(3)
gmsh.option.setNumber("Mesh.MshFileVersion", 2.2)
gmsh.write(out)
print("cells", sum(len(x) for x in gmsh.model.mesh.getElements(3)[1]))
gmsh.finalize()

#!/bin/bash
# Flow analysis (V6 probe): what a layer of thin cells along the surface would buy. A NACA section in OpenFOAM
# (simpleFoam, kOmegaSST, wall functions for any y+, the schemes of our solver: linear upwind velocity, upwind k and
# omega) on body-fitted meshes from bench/flowlayer.py, with and without the layer. Offline, never shipped.
#   apt-get install openfoam; pip install gmsh
#   bash bench/flowlayer-openfoam.sh <work folder> <code> <angle deg> <cells per chord> <first cell height, 0 = no layer> [Re] [iterations] [wall splits]
# Chord 1, wind 1, so nu = 1 / Re. Prints Cl, Cd and its pressure and friction parts.
set -e
W=${1:?work folder}; CODE=${2:-0012}; A=${3:-0}; PER=${4:-96}; FIRST=${5:-0}; RE=${6:-1e6}; IT=${7:-4000}; SPLIT=${8:-0}
HERE=$(cd "$(dirname "$0")" && pwd)
source /usr/share/openfoam/etc/bashrc 2>/dev/null || true
mkdir -p "$W/system" "$W/constant" "$W/0"; cd "$W"; rm -rf [1-9]* postProcessing constant/polyMesh
read UX UY NU K OM <<< "$(python3 -c "
import math; a=math.radians($A); re=$RE; k=1.5*0.01**2
print(math.cos(a), math.sin(a), 1/re, k, k*re)")"
hdr() { echo "FoamFile { version 2.0; format ascii; class $1; object $2; }"; }
{ hdr dictionary controlDict; echo "application simpleFoam; startFrom latestTime; startTime 0; stopAt endTime; endTime $IT; deltaT 1; writeControl timeStep; writeInterval $IT; purgeWrite 1; writeFormat ascii; writePrecision 8; timeFormat general; runTimeModifiable false;"; } > system/controlDict
{ hdr dictionary fvSchemes; echo "ddtSchemes { default steadyState; } gradSchemes { default Gauss linear; grad(U) cellLimited Gauss linear 1; } divSchemes { default none; div(phi,U) bounded Gauss linearUpwind grad(U); div(phi,k) bounded Gauss upwind; div(phi,omega) bounded Gauss upwind; div((nuEff*dev2(T(grad(U))))) Gauss linear; } laplacianSchemes { default Gauss linear corrected; } interpolationSchemes { default linear; } snGradSchemes { default corrected; } wallDist { method meshWave; }"; } > system/fvSchemes
{ hdr dictionary fvSolution; echo 'solvers { p { solver GAMG; smoother GaussSeidel; tolerance 1e-9; relTol 0.05; } "(U|k|omega)" { solver smoothSolver; smoother symGaussSeidel; tolerance 1e-11; relTol 0.1; } } SIMPLE { nNonOrthogonalCorrectors 1; consistent yes; residualControl { p 1e-6; U 1e-7; "(k|omega)" 1e-7; } } relaxationFactors { equations { U 0.9; ".*" 0.8; } }'; } > system/fvSolution
{ hdr dictionary transportProperties; echo "transportModel Newtonian; nu $NU;"; } > constant/transportProperties
{ hdr dictionary turbulenceProperties; echo "simulationType RAS; RAS { RASModel kOmegaSST; turbulence on; printCoeffs off; }"; } > constant/turbulenceProperties
fld() { hdr $1 $2; echo "dimensions $3; internalField uniform $4; boundaryField { far { type $5 } wing { type $6 } frontAndBack { type empty; } }"; }
fld volVectorField U "[0 1 -1 0 0 0 0]" "($UX $UY 0)" "freestreamVelocity; freestreamValue uniform ($UX $UY 0);" "noSlip;" > 0/U
fld volScalarField p "[0 2 -2 0 0 0 0]" 0 "freestreamPressure; freestreamValue uniform 0;" "zeroGradient;" > 0/p
fld volScalarField k "[0 2 -2 0 0 0 0]" $K "inletOutlet; inletValue uniform $K; value uniform $K;" "kqRWallFunction; value uniform $K;" > 0/k
fld volScalarField omega "[0 0 -1 0 0 0 0]" $OM "inletOutlet; inletValue uniform $OM; value uniform $OM;" "omegaWallFunction; value uniform $OM;" > 0/omega
fld volScalarField nut "[0 2 -1 0 0 0 0]" 0 "calculated; value uniform 0;" "nutUSpaldingWallFunction; value uniform 0;" > 0/nut
python3 "$HERE/flowlayer.py" mesh.msh "$CODE" "$PER" "$FIRST" "$SPLIT" > log.mesh
gmshToFoam mesh.msh > log.gmshToFoam 2>&1
python3 - <<'E1'
import re
s = open("constant/polyMesh/boundary").read()
s = re.sub(r"(frontAndBack\s*\{\s*type\s+)patch", r"\1empty", s); s = re.sub(r"(wing\s*\{\s*type\s+)patch", r"\1wall", s)
open("constant/polyMesh/boundary", "w").write(s)
E1
simpleFoam > log.simpleFoam 2>&1
# Forces on the wing from the written fields (function objects fail in the packaged v1912): pressure times the face
# areas, and the wall shear (nu + the wall function's nut) x the wall cell's velocity over its distance from the face.
python3 - "$A" "$NU" <<'E2'
import sys, re, os, math
a, nu = math.radians(float(sys.argv[1])), float(sys.argv[2])
t = max((d for d in os.listdir(".") if re.fullmatch(r"[0-9.]+", d) and float(d) > 0), key=float)
VEC = r"\(([-\de.+]+) ([-\de.+]+) ([-\de.+]+)\)"
def listOf(path):
    s = open(path).read(); i = s.index("\n(", s.rindex("}", 0, s.index("\n(\n") if "\n(\n" in s else len(s))); return int(s[:i].split()[-1]), s[i + 2:]
n, pts = listOf("constant/polyMesh/points"); P = [tuple(map(float, m)) for m in re.findall(VEC, pts)][:n]
n, fs = listOf("constant/polyMesh/faces"); F = [list(map(int, m.split())) for m in re.findall(r"\d+\(([\d ]+)\)", fs)][:n]
n, ow = listOf("constant/polyMesh/owner"); own = list(map(int, ow.split(")")[0].split()))
n, nb = listOf("constant/polyMesh/neighbour"); nei = list(map(int, nb.split(")")[0].split()))
b = open("constant/polyMesh/boundary").read()
w = re.search(r"wing\s*\{[^}]*nFaces\s+(\d+);\s*startFace\s+(\d+);", b); nf, start = int(w.group(1)), int(w.group(2))
def centre(f): return [sum(P[i][d] for i in f) / len(f) for d in range(3)]
nc = max(own) + 1; C = [[0, 0, 0, 0] for _ in range(nc)]
for k, f in enumerate(F):
    c = centre(f)
    for cell in (own[k],) + ((nei[k],) if k < len(nei) else ()):
        for d in range(3): C[cell][d] += c[d]
        C[cell][3] += 1
def inner(path):
    s = open(path).read(); i = s.index("(", s.index("internalField")); return [tuple(map(float, m)) for m in re.findall(VEC, s[i : s.index("boundaryField")])]
def patch(path):
    s = open(path).read(); i = s.index("wing", s.index("boundaryField")); j = s.index("(", s.index("nonuniform", i)); return list(map(float, s[j + 1 : s.index(")", j)].split()))
def scalars(path):
    s = open(path).read(); i = s.index("(", s.index("internalField")); return list(map(float, s[i + 1 : s.index(")", i)].split()))
# the wall pressure is the wall cell's (zero gradient)
U, pc, nut = inner(f"{t}/U"), scalars(f"{t}/p"), patch(f"{t}/nut")
fp, fv, yp = [0, 0], [0, 0], []
bins = [[0, 0] for _ in range(20)]; ca0, sa0 = math.cos(a), math.sin(a)
for k in range(nf):
    f = F[start + k]; c = centre(f); S = [0, 0, 0]
    for q in range(len(f)):
        u = [P[f[q]][d] - c[d] for d in range(3)]; v = [P[f[(q + 1) % len(f)]][d] - c[d] for d in range(3)]
        S[0] += 0.5 * (u[1] * v[2] - u[2] * v[1]); S[1] += 0.5 * (u[2] * v[0] - u[0] * v[2]); S[2] += 0.5 * (u[0] * v[1] - u[1] * v[0])
    area = math.sqrt(sum(x * x for x in S)); cell = own[start + k]; cc = [C[cell][d] / C[cell][3] for d in range(3)]
    # the face area vector points out of the air (into the wing): pressure pushes the wing along it
    dist = abs(sum((c[d] - cc[d]) * S[d] for d in range(3))) / area
    un = sum(U[cell][d] * S[d] for d in range(3)) / area
    ut = [U[cell][d] - un * S[d] / area for d in range(2)]
    tau = [(nu + nut[k]) * x / dist for x in ut]
    for d in range(2): fp[d] += pc[cell] * S[d]; fv[d] += tau[d] * area
    bins[min(19, max(0, int(c[0] * 20)))][0] += (tau[0] * ca0 + tau[1] * sa0) * area / 0.5; bins[min(19, max(0, int(c[0] * 20)))][1] += area
    yp.append(dist * math.sqrt(math.hypot(*tau)) / nu)
ca, sa = math.cos(a), math.sin(a)
dp, df = (fp[0] * ca + fp[1] * sa) / 0.5, (fv[0] * ca + fv[1] * sa) / 0.5
cl = ((fp[1] + fv[1]) * ca - (fp[0] + fv[0]) * sa) / 0.5
import os
if os.environ.get('CFDUMP'):
    for b in range(20): print(f'  cf x {b / 20:.2f} friction {bins[b][0] :.6f} area {bins[b][1] :.4f}')
yp.sort()
print(f"iterations {t} cells {nc} cl {cl:.4f} cd {dp + df:.5f} pressure {dp:.5f} friction {df:.5f} y+ median {yp[len(yp) // 2]:.1f} max {yp[-1]:.0f}")
E2

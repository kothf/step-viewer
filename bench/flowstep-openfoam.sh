#!/bin/bash
# Flow analysis (FL0, AT-FL0-2): the turbulent backward-facing steps of bench/flowstept.bench.ts in OpenFOAM
# (simpleFoam, kOmegaSST, walls resolved), to tell the model's error from our solver's. Offline, never shipped.
#   apt-get install openfoam; bash bench/flowstep-openfoam.sh <work folder> [ds]
# Without "ds": Jovic & Driver (1994), Re 5,100, open top (symmetry). With it: Driver & Seegmiller (1985),
# Re 36,000, a wall 8 step heights above the step's top. Lengths in step heights, inlet speed 1.
# Results (v1912): Jovic & Driver 7.38 (6.0 measured, 6.28 DNS; ours 7.1 to 7.2 at 16 cells per step height),
# Driver & Seegmiller 6.48 (6.26 measured; ours 5.6 at 16 and 6.2 at 32 cells per step height).
set -e
W=${1:?work folder}; DS=$2
source /usr/share/openfoam/etc/bashrc 2>/dev/null || true
mkdir -p "$W/system" "$W/constant" "$W/0"; cd "$W"; rm -rf [1-9]*
if [ -n "$DS" ]; then
  LEAD=-110; LEN=40; H=9; NU=2.7777778e-5; OM=4.86; NXL=360; NX=320; NYU=100; NYL=80; GX=40; GLEAD=0.01
  GU="((0.5 0.5 200)(0.5 0.5 0.005))"; GL="((0.5 0.5 30)(0.5 0.5 0.0333333))"; TOPT=wall
  TU="noSlip;"; TP="zeroGradient;"; TK="fixedValue; value uniform 1e-12;"; TO="omegaWallFunction; value uniform 100;"; TN="nutLowReWallFunction; value uniform 0;"
else
  LEAD=-60; LEN=30; H=6; NU=1.9607843e-4; OM=0.6885; NXL=300; NX=300; NYU=70; NYL=60; GX=30; GLEAD=0.02
  GU=100; GL="((0.5 0.5 12)(0.5 0.5 0.0833333))"; TOPT=symmetryPlane
  TU="symmetryPlane;"; TP=$TU; TK=$TU; TO=$TU; TN=$TU
fi
hdr() { echo "FoamFile { version 2.0; format ascii; class $1; object $2; }"; }
{ hdr dictionary blockMeshDict; cat <<E2
scale 1;
vertices
(
 ($LEAD 1 0) (0 1 0) (0 $H 0) ($LEAD $H 0) ($LEAD 1 1) (0 1 1) (0 $H 1) ($LEAD $H 1)
 (0 0 0) ($LEN 0 0) ($LEN 1 0) ($LEN $H 0) (0 0 1) ($LEN 0 1) ($LEN 1 1) ($LEN $H 1)
);
blocks
(
 hex (0 1 2 3 4 5 6 7) ($NXL $NYU 1) simpleGrading ($GLEAD $GU 1)
 hex (8 9 10 1 12 13 14 5) ($NX $NYL 1) simpleGrading ($GX $GL 1)
 hex (1 10 11 2 5 14 15 6) ($NX $NYU 1) simpleGrading ($GX $GU 1)
);
boundary
(
 inlet { type patch; faces ((0 4 7 3)); }
 outlet { type patch; faces ((9 10 14 13) (10 11 15 14)); }
 walls { type wall; faces ((0 1 5 4) (8 12 5 1) (8 9 13 12)); }
 top { type $TOPT; faces ((3 7 6 2) (2 6 15 11)); }
 frontAndBack { type empty; faces ((0 3 2 1) (4 5 6 7) (8 1 10 9) (12 13 14 5) (1 2 11 10) (5 14 15 6)); }
);
E2
} > system/blockMeshDict
{ hdr dictionary controlDict; echo "application simpleFoam; startFrom latestTime; startTime 0; stopAt endTime; endTime 12000; deltaT 1; writeControl timeStep; writeInterval 12000; purgeWrite 1; writeFormat ascii; writePrecision 8; timeFormat general; runTimeModifiable false;"; } > system/controlDict
{ hdr dictionary fvSchemes; echo "ddtSchemes { default steadyState; } gradSchemes { default Gauss linear; } divSchemes { default none; div(phi,U) bounded Gauss linearUpwind grad(U); div(phi,k) bounded Gauss upwind; div(phi,omega) bounded Gauss upwind; div((nuEff*dev2(T(grad(U))))) Gauss linear; } laplacianSchemes { default Gauss linear corrected; } interpolationSchemes { default linear; } snGradSchemes { default corrected; } wallDist { method meshWave; }"; } > system/fvSchemes
{ hdr dictionary fvSolution; echo 'solvers { p { solver GAMG; smoother GaussSeidel; tolerance 1e-8; relTol 0.05; } "(U|k|omega)" { solver smoothSolver; smoother symGaussSeidel; tolerance 1e-10; relTol 0.1; } } SIMPLE { nNonOrthogonalCorrectors 0; consistent yes; residualControl { p 1e-6; U 1e-7; "(k|omega)" 1e-7; } } relaxationFactors { equations { U 0.9; ".*" 0.8; } }'; } > system/fvSolution
{ hdr dictionary transportProperties; echo "transportModel Newtonian; nu $NU;"; } > constant/transportProperties
{ hdr dictionary turbulenceProperties; echo "simulationType RAS; RAS { RASModel kOmegaSST; turbulence on; printCoeffs off; }"; } > constant/turbulenceProperties
fld() { hdr $1 $2; echo "dimensions $3; internalField uniform $4; boundaryField { inlet { type $5 } outlet { type $6 } walls { type $7 } top { type $8 } frontAndBack { type empty; } }"; }
fld volVectorField U "[0 1 -1 0 0 0 0]" "(1 0 0)" "fixedValue; value uniform (1 0 0);" "zeroGradient;" "noSlip;" "$TU" > 0/U
fld volScalarField p "[0 2 -2 0 0 0 0]" 0 "zeroGradient;" "fixedValue; value uniform 0;" "zeroGradient;" "$TP" > 0/p
fld volScalarField k "[0 2 -2 0 0 0 0]" 0.00135 "fixedValue; value uniform 0.00135;" "zeroGradient;" "fixedValue; value uniform 1e-12;" "$TK" > 0/k
fld volScalarField omega "[0 0 -1 0 0 0 0]" $OM "fixedValue; value uniform $OM;" "zeroGradient;" "omegaWallFunction; value uniform 100;" "$TO" > 0/omega
fld volScalarField nut "[0 2 -1 0 0 0 0]" 0 "calculated; value uniform 0;" "calculated; value uniform 0;" "nutLowReWallFunction; value uniform 0;" "$TN" > 0/nut
blockMesh > log.blockMesh 2>&1
simpleFoam > log.simpleFoam 2>&1
# Reattachment: where the streamwise speed of the cells on the floor behind the step changes sign.
python3 - "$NX" "$((NXL * NYU))" "$LEN" "$GX" <<'E3'
import sys, re, os
nx, off, L, G = int(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4])
t = max((d for d in os.listdir(".") if re.fullmatch(r"[0-9.]+", d) and float(d) > 0), key=float)
s = open(f"{t}/U").read(); i = s.index("(", s.index("internalField"))
vals = re.findall(r"\(([-\de.+]+) ([-\de.+]+) ([-\de.+]+)\)", s[i:])
r = G ** (1 / (nx - 1)); dx = L * (r - 1) / (r ** nx - 1); x = 0; xs = []
for k in range(nx): xs.append(x + dx / 2); x += dx; dx *= r
u = [float(vals[off + k][0]) for k in range(nx)]
print("iterations", t, "floor speed changes sign at x =", [round(xs[k - 1] + (xs[k] - xs[k - 1]) * (-u[k - 1]) / (u[k] - u[k - 1]), 3) for k in range(1, nx) if u[k - 1] * u[k] < 0], "(the last is the reattachment)")
E3

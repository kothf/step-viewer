# Wind tunnel check on NACA wing sections

A regression check of the wind tunnel on streamlined shapes: 24 NACA four-digit profiles, each at 0°, 4° and 8° of attack, as wing sections (one layer of cells along the span), chord Reynolds number 1e6, k-ω SST.

Run it with `node bench/run.mjs bench/flownaca.bench.ts` (`NACA` = the four digits, `NACA_A` = angles, `NACA_PNG` = a folder for pictures). The settings of the table: 96 cells per chord at the surface plus two more levels at the wall (`NACA_WALL` 2), the tunnel 24 chords to each side, at most 6000 iterations. One run has about 25,000 cells and takes one to four minutes. `tests/unit/flow-naca.test.ts` keeps NACA 2412 at 4° in the unit tests (lift within 6 %, drag 10 to 35 % high).

Reference: XFOIL, fully turbulent (transition forced at 2 % of the chord on both sides), the same Reynolds number. XFOIL did not converge at 8° for five thin profiles; those rows have no reference.

## What it shows

67 points with a reference. Lift: mean |ΔCl| 0.033, worst 0.085. Drag: mean |Δ| 26.2 %, median 25.6 %, worst 50.2 %. (Before 1.830.0: lift mean 0.091, worst 0.261; drag mean 29.4 %, worst 107.4 %, and erratic.)

- Lift is a few per cent low for every thickness, thin or thick (thick profiles used to lose up to a quarter of it), a little more at higher lift.
- Drag reads evenly high: about 15 % at zero lift, growing with lift to 30 to 50 % at lift coefficients above 1. Friction agrees; the excess is pressure drag.
- 71 of 72 runs settle; none ends on a mean of swinging forces any more.

What changed in 1.830.0. Friction used to depend on how the surface crossed the cells: a sliver of a cut cell stood as a resistor of its own between the wall and the flow. A turbulent channel turned through a grid of cubes showed it (`bench/flowtilt.bench.ts`, `tests/unit/flow-tilt.test.ts`): friction 12 % under Dean's law along the grid, 37 % under at 5° and 10°. Now cut cells less than half full are tied to the neighbour away from their wall and read the wall law at the pair's distance, and ω is held at the wall law within 2.5 cells of the surface: the turned channel reads −14, −13, −10 and −15 % at 0°, 10°, 27° and 45°.

What is left. The drag excess is pressure drag from the grid around the profile, not friction: with twice the cells per chord around NACA 6412 at 8° the pressure part falls from 0.0190 to 0.0134. A tunnel four times larger changes drag by 6 to 10 %; the limiter of the convection scheme changes nothing. A third level at the wall makes results worse (the first cells then sit under y⁺ 30, in the buffer layer). Body-fitted layer cells at the surface are the next step if drag has to be closer than this.

## Table

| Profile | Angle | Cl | Cl ref | ΔCl | Cd | Cd ref | ΔCd | Iterations | Settled |
|---|---|---|---|---|---|---|---|---|---|
| 0006 | 0° | 0.005 | 0.000 | +0.005 | 0.0111 | 0.0096 | +15.3 % | 1730 | yes |
| 0006 | 4° | 0.414 | 0.441 | -0.027 | 0.0135 | 0.0108 | +24.2 % | 745 | yes |
| 0006 | 8° | 0.773 | | | 0.0475 | | | 910 | yes |
| 0009 | 0° | -0.010 | 0.000 | -0.010 | 0.0119 | 0.0103 | +15.5 % | 1550 | yes |
| 0009 | 4° | 0.415 | 0.445 | -0.030 | 0.0124 | 0.0111 | +12.6 % | 950 | yes |
| 0009 | 8° | 0.796 | | | 0.0186 | | | 1105 | yes |
| 0012 | 0° | 0.007 | 0.000 | +0.007 | 0.0128 | 0.0111 | +15.2 % | 1910 | yes |
| 0012 | 4° | 0.433 | 0.445 | -0.012 | 0.0136 | 0.0118 | +14.9 % | 1005 | yes |
| 0012 | 8° | 0.844 | | | 0.0175 | | | 1795 | yes |
| 0015 | 0° | -0.009 | 0.000 | -0.010 | 0.0140 | 0.0119 | +17.1 % | 1360 | yes |
| 0015 | 4° | 0.410 | 0.442 | -0.031 | 0.0146 | 0.0126 | +15.4 % | 955 | yes |
| 0015 | 8° | 0.804 | 0.866 | -0.062 | 0.0179 | 0.0149 | +20.5 % | 2030 | yes |
| 0018 | 0° | 0.006 | 0.000 | +0.005 | 0.0155 | 0.0128 | +20.8 % | 3065 | yes |
| 0018 | 4° | 0.399 | 0.432 | -0.034 | 0.0168 | 0.0135 | +24.1 % | 945 | yes |
| 0018 | 8° | 0.778 | 0.840 | -0.062 | 0.0210 | 0.0158 | +32.6 % | 2195 | yes |
| 0021 | 0° | -0.009 | 0.000 | -0.010 | 0.0167 | 0.0138 | +21.2 % | 850 | yes |
| 0021 | 4° | 0.352 | 0.414 | -0.062 | 0.0186 | 0.0145 | +27.9 % | 1220 | yes |
| 0021 | 8° | 0.702 | 0.777 | -0.074 | 0.0234 | 0.0169 | +38.5 % | 2410 | yes |
| 0024 | 0° | 0.004 | 0.000 | +0.004 | 0.0186 | 0.0149 | +24.6 % | 1320 | yes |
| 0024 | 4° | 0.338 | 0.377 | -0.039 | 0.0202 | 0.0156 | +29.5 % | 1250 | yes |
| 0024 | 8° | 0.679 | 0.700 | -0.021 | 0.0242 | 0.0188 | +29.0 % | 2585 | yes |
| 1408 | 0° | 0.115 | 0.112 | +0.004 | 0.0119 | 0.0101 | +17.1 % | 1075 | yes |
| 1408 | 4° | 0.542 | 0.554 | -0.012 | 0.0128 | 0.0110 | +15.9 % | 1690 | yes |
| 1408 | 8° | 0.871 | | | 0.0205 | | | 820 | yes |
| 1410 | 0° | 0.103 | 0.111 | -0.009 | 0.0122 | 0.0106 | +14.8 % | 1210 | yes |
| 1410 | 4° | 0.528 | 0.555 | -0.027 | 0.0138 | 0.0115 | +19.4 % | 1590 | yes |
| 1410 | 8° | 0.913 | 0.981 | -0.067 | 0.0200 | 0.0144 | +39.3 % | 1620 | yes |
| 1412 | 0° | 0.089 | 0.111 | -0.021 | 0.0131 | 0.0112 | +17.0 % | 1025 | yes |
| 1412 | 4° | 0.511 | 0.553 | -0.043 | 0.0146 | 0.0120 | +21.5 % | 1740 | yes |
| 1412 | 8° | 0.906 | 0.979 | -0.073 | 0.0194 | 0.0146 | +33.2 % | 1940 | yes |
| 2408 | 0° | 0.217 | 0.223 | -0.005 | 0.0123 | 0.0102 | +19.7 % | 545 | yes |
| 2408 | 4° | 0.638 | 0.663 | -0.025 | 0.0135 | 0.0113 | +19.2 % | 1745 | yes |
| 2408 | 8° | 1.015 | 1.072 | -0.057 | 0.0209 | 0.0164 | +27.3 % | 1765 | yes |
| 2410 | 0° | 0.209 | 0.222 | -0.013 | 0.0133 | 0.0107 | +23.4 % | 540 | yes |
| 2410 | 4° | 0.619 | 0.663 | -0.044 | 0.0143 | 0.0118 | +20.6 % | 1795 | yes |
| 2410 | 8° | 0.999 | 1.084 | -0.085 | 0.0191 | 0.0147 | +30.3 % | 1810 | yes |
| 2412 | 0° | 0.217 | 0.221 | -0.003 | 0.0135 | 0.0113 | +19.9 % | 1235 | yes |
| 2412 | 4° | 0.634 | 0.661 | -0.027 | 0.0155 | 0.0124 | +25.6 % | 1895 | yes |
| 2412 | 8° | 1.021 | 1.078 | -0.057 | 0.0210 | 0.0151 | +39.3 % | 1965 | yes |
| 2415 | 0° | 0.193 | 0.215 | -0.022 | 0.0143 | 0.0121 | +18.1 % | 1530 | yes |
| 2415 | 4° | 0.600 | 0.650 | -0.050 | 0.0162 | 0.0132 | +22.7 % | 2160 | yes |
| 2415 | 8° | 0.987 | 1.052 | -0.065 | 0.0208 | 0.0160 | +29.9 % | 2215 | yes |
| 2418 | 0° | 0.197 | 0.206 | -0.009 | 0.0156 | 0.0130 | +19.7 % | 1985 | yes |
| 2418 | 4° | 0.590 | 0.627 | -0.037 | 0.0176 | 0.0142 | +23.9 % | 2395 | yes |
| 2418 | 8° | 0.967 | 0.990 | -0.023 | 0.0224 | 0.0172 | +30.1 % | 2400 | yes |
| 2421 | 0° | 0.163 | 0.189 | -0.026 | 0.0171 | 0.0140 | +22.3 % | 1475 | yes |
| 2421 | 4° | 0.526 | 0.575 | -0.049 | 0.0193 | 0.0152 | +27.6 % | 2565 | yes |
| 2421 | 8° | 0.882 | 0.915 | -0.033 | 0.0247 | 0.0193 | +28.3 % | 2590 | yes |
| 2424 | 0° | 0.143 | 0.158 | -0.015 | 0.0194 | 0.0150 | +29.1 % | 2950 | yes |
| 2424 | 4° | 0.480 | 0.502 | -0.021 | 0.0220 | 0.0167 | +32.2 % | 2770 | yes |
| 2424 | 8° | 0.811 | 0.824 | -0.013 | 0.0284 | 0.0223 | +27.4 % | 2690 | yes |
| 4412 | 0° | 0.433 | 0.437 | -0.004 | 0.0148 | 0.0118 | +26.1 % | 510 | yes |
| 4412 | 4° | 0.821 | 0.868 | -0.047 | 0.0174 | 0.0133 | +30.8 % | 2105 | yes |
| 4412 | 8° | 1.193 | 1.258 | -0.066 | 0.0234 | 0.0165 | +41.4 % | 2200 | yes |
| 4415 | 0° | 0.393 | 0.426 | -0.033 | 0.0158 | 0.0126 | +25.6 % | 1425 | yes |
| 4415 | 4° | 0.782 | 0.845 | -0.063 | 0.0196 | 0.0142 | +37.6 % | 2270 | yes |
| 4415 | 8° | 1.138 | 1.198 | -0.060 | 0.0266 | 0.0179 | +48.5 % | 2335 | yes |
| 4418 | 0° | 0.363 | 0.404 | -0.040 | 0.0170 | 0.0135 | +25.9 % | 1600 | yes |
| 4418 | 4° | 0.735 | 0.789 | -0.054 | 0.0210 | 0.0152 | +37.7 % | 2720 | yes |
| 4418 | 8° | 1.071 | 1.125 | -0.054 | 0.0287 | 0.0203 | +41.5 % | 2730 | yes |
| 4421 | 0° | 0.337 | 0.359 | -0.022 | 0.0183 | 0.0145 | +26.3 % | 2350 | yes |
| 4421 | 4° | 0.686 | 0.721 | -0.036 | 0.0219 | 0.0169 | +29.6 % | 2740 | yes |
| 4421 | 8° | 1.022 | 1.037 | -0.015 | 0.0292 | 0.0237 | +23.1 % | 2675 | yes |
| 4424 | 0° | 0.291 | 0.286 | +0.005 | 0.0198 | 0.0157 | +25.9 % | 2860 | yes |
| 4424 | 4° | 0.637 | 0.639 | -0.003 | 0.0237 | 0.0192 | +23.7 % | 3005 | yes |
| 4424 | 8° | 0.965 | 0.934 | +0.031 | 0.0318 | 0.0284 | +12.2 % | 2890 | yes |
| 6409 | 0° | 0.624 | 0.655 | -0.031 | 0.0148 | 0.0117 | +26.3 % | 1105 | yes |
| 6409 | 4° | 1.026 | 1.078 | -0.051 | 0.0190 | 0.0136 | +39.6 % | 2435 | yes |
| 6409 | 8° | 1.075 | | | 0.0398 | | | 785 | mean |
| 6412 | 0° | 0.612 | 0.646 | -0.033 | 0.0161 | 0.0126 | +28.4 % | 1320 | yes |
| 6412 | 4° | 1.002 | 1.058 | -0.055 | 0.0210 | 0.0146 | +43.5 % | 2340 | yes |
| 6412 | 8° | 1.344 | 1.393 | -0.049 | 0.0287 | 0.0191 | +50.2 % | 2405 | yes |

67 points with a reference. Lift: mean |ΔCl| 0.033, worst 0.085. Drag: mean |Δ| 26.2 %, median 25.6 %, worst 50.2 %.

## Free transition (1.903.0)

The same 24 profiles at 0° and 4°, Re 1e6, 96 cells per chord and two more levels at the surface, with the wind tunnel's
**Free transition** setting at air turbulence 0.07 % (`NACA_TU=0.07`), against XFOIL with free transition (Ncrit 9; polars
from airfoiltools.com). "Turbulent" is the same grid with the fully turbulent setting, against the same reference: what
the drag error of a smooth wing in clean air was before. A transition point of 1 is "laminar to the trailing edge", 0
"turbulent from the nose".

| Profile | Angle | Cl free | Cl turbulent | Cl XFOIL | Cd free | Cd turbulent | Cd XFOIL | ΔCd free | ΔCd turbulent | Upper side turns at x/c: ours / XFOIL | Lower side: ours / XFOIL |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0006 | 0° | 0.008 | 0.005 | 0.0 | 0.0084 | 0.0111 | 0.0034 | +149 % | +228 % | 0.68 / 0.92 | 0.00 / 0.92 |
| 0006 | 4° | 0.42 | 0.425 | 0.4446 | 0.0119 | 0.0149 | 0.0081 | +47 % | +83 % | 0.00 / 0.03 | 1.00 / 1.00 |
| 0009 | 0° | -0.011 | -0.01 | 0.0 | 0.0071 | 0.0119 | 0.0042 | +67 % | +183 % | 0.63 / 0.81 | 0.60 / 0.81 |
| 0009 | 4° | 0.421 | 0.427 | 0.4882 | 0.0079 | 0.0128 | 0.0083 | -4 % | +56 % | 0.27 / 0.09 | 0.95 / 0.99 |
| 0012 | 0° | 0.007 | 0.007 | 0.0 | 0.0078 | 0.0128 | 0.0054 | +45 % | +137 % | 0.55 / 0.69 | 0.57 / 0.69 |
| 0012 | 4° | 0.422 | 0.425 | 0.4276 | 0.0092 | 0.0145 | 0.0073 | +26 % | +99 % | 0.30 / 0.25 | 0.88 / 0.97 |
| 0015 | 4° | 0.439 | 0.44 | 0.4328 | 0.0116 | 0.0155 | 0.0074 | +56 % | +110 % | 0.30 / 0.31 | 0.56 / 0.89 |
| 0018 | 0° | 0.003 | 0.006 | 0.0 | 0.0111 | 0.0155 | 0.0072 | +54 % | +116 % | 0.41 / 0.55 | 0.43 / 0.55 |
| 0018 | 4° | 0.425 | 0.426 | 0.4338 | 0.0112 | 0.0162 | 0.0079 | +42 % | +104 % | 0.31 / 0.33 | 0.58 / 0.80 |
| 0021 | 0° | -0.023 | -0.009 | 0.0 | 0.0118 | 0.0167 | 0.0080 | +48 % | +110 % | 0.41 / 0.52 | 0.42 / 0.52 |
| 0021 | 4° | 0.36 | 0.359 | 0.4279 | 0.0129 | 0.018 | 0.0086 | +50 % | +110 % | 0.32 / 0.34 | 0.53 / 0.73 |
| 0024 | 0° | 0.006 | 0.004 | 0.0 | 0.0132 | 0.0186 | 0.0088 | +51 % | +112 % | 0.41 / 0.49 | 0.39 / 0.49 |
| 0024 | 4° | 0.377 | 0.303 | 0.412 | 0.0138 | 0.0195 | 0.0093 | +49 % | +110 % | 0.29 / 0.35 | 0.57 / 0.66 |
| 1408 | 0° | 0.112 | 0.115 | 0.1147 | 0.0068 | 0.0119 | 0.0039 | +73 % | +201 % | 0.64 / 0.82 | 0.69 / 0.89 |
| 1408 | 4° | 0.536 | 0.544 | 0.5585 | 0.0084 | 0.0136 | 0.0084 | +0 % | +62 % | 0.31 / 0.05 | 0.99 / 1.00 |
| 1410 | 0° | 0.106 | 0.103 | 0.1213 | 0.0071 | 0.0122 | 0.0049 | +45 % | +149 % | 0.59 / 0.74 | 0.70 / 0.72 |
| 1410 | 4° | 0.525 | 0.534 | 0.59 | 0.0071 | 0.0131 | 0.0075 | -6 % | +75 % | 0.39 / 0.22 | 0.96 / 1.00 |
| 1412 | 0° | 0.09 | 0.089 | 0.1209 | 0.0081 | 0.0131 | 0.0054 | +49 % | +140 % | 0.56 / 0.67 | 0.57 / 0.69 |
| 1412 | 4° | 0.515 | 0.523 | 0.58 | 0.0095 | 0.0152 | 0.0073 | +30 % | +107 % | 0.31 / 0.30 | 0.94 / 0.99 |
| 2408 | 0° | 0.221 | 0.217 | 0.2341 | 0.0062 | 0.0123 | 0.0042 | +47 % | +193 % | 0.60 / 0.77 | 0.87 / 0.87 |
| 2408 | 4° | 0.634 | 0.641 | 0.6631 | 0.0082 | 0.0138 | 0.0090 | -9 % | +54 % | 0.35 / 0.04 | 1.00 / 1.00 |
| 2410 | 0° | 0.213 | 0.209 | 0.2392 | 0.0081 | 0.0133 | 0.0049 | +65 % | +169 % | 0.56 / 0.71 | 0.65 / 0.77 |
| 2410 | 4° | 0.651 | 0.651 | 0.6888 | 0.0089 | 0.0146 | 0.0070 | +27 % | +109 % | 0.34 / 0.34 | 1.00 / 1.00 |
| 2412 | 0° | 0.235 | 0.217 | 0.2442 | 0.0086 | 0.0135 | 0.0057 | +51 % | +138 % | 0.49 / 0.66 | 0.69 / 0.66 |
| 2412 | 4° | 0.628 | 0.629 | 0.7153 | 0.0092 | 0.0152 | 0.0071 | +29 % | +113 % | 0.34 / 0.37 | 0.99 / 1.00 |
| 2415 | 0° | 0.21 | 0.193 | 0.2434 | 0.0091 | 0.0143 | 0.0066 | +39 % | +118 % | 0.51 / 0.60 | 0.54 / 0.59 |
| 2415 | 4° | 0.634 | 0.637 | 0.6771 | 0.0105 | 0.0167 | 0.0074 | +43 % | +126 % | 0.32 / 0.40 | 0.93 / 0.97 |
| 2418 | 0° | 0.218 | 0.197 | 0.2416 | 0.0110 | 0.0156 | 0.0074 | +49 % | +111 % | 0.44 / 0.55 | 0.41 / 0.53 |
| 2418 | 4° | 0.627 | 0.57 | 0.6714 | 0.0109 | 0.0171 | 0.0078 | +39 % | +117 % | 0.33 / 0.40 | 0.87 / 0.88 |
| 2421 | 0° | 0.184 | 0.163 | 0.2388 | 0.0123 | 0.0171 | 0.0081 | +51 % | +110 % | 0.43 / 0.52 | 0.36 / 0.48 |
| 2421 | 4° | 0.555 | 0.525 | 0.6608 | 0.0138 | 0.0191 | 0.0086 | +60 % | +121 % | 0.33 / 0.40 | 0.56 / 0.77 |
| 2424 | 0° | 0.184 | 0.143 | 0.0683 | 0.0143 | 0.0194 | 0.0092 | +56 % | +112 % | 0.40 / 0.51 | 0.37 / 0.43 |
| 2424 | 4° | 0.615 | 0.465 | 0.3599 | 0.0146 | 0.0206 | 0.0097 | +51 % | +113 % | 0.34 / 0.41 | 0.68 / 0.68 |
| 4412 | 0° | 0.437 | 0.433 | 0.4833 | 0.0102 | 0.0148 | 0.0068 | +50 % | +119 % | 0.45 / 0.62 | 0.57 / 0.42 |
| 4412 | 4° | 0.864 | 0.824 | 0.921 | 0.0125 | 0.0161 | 0.0072 | +72 % | +123 % | 0.37 / 0.45 | 0.58 / 1.00 |
| 4415 | 0° | 0.413 | 0.393 | 0.4126 | 0.0114 | 0.0158 | 0.0074 | +54 % | +114 % | 0.43 / 0.59 | 0.47 / 0.37 |
| 4415 | 4° | 0.863 | 0.795 | 0.9571 | 0.0119 | 0.0179 | 0.0082 | +46 % | +120 % | 0.35 / 0.44 | 0.99 / 1.00 |
| 4418 | 0° | 0.395 | 0.363 | 0.4799 | 0.0128 | 0.017 | 0.0082 | +56 % | +108 % | 0.42 / 0.55 | 0.33 / 0.38 |
| 4418 | 4° | 0.874 | 0.759 | 0.908 | 0.0166 | 0.0196 | 0.0084 | +97 % | +133 % | 0.33 / 0.43 | 0.53 / 0.99 |
| 4421 | 0° | 0.388 | 0.337 | 0.4646 | 0.0135 | 0.0183 | 0.0088 | +52 % | +107 % | 0.42 / 0.52 | 0.33 / 0.38 |
| 4421 | 4° | 0.755 | 0.699 | 0.8639 | 0.0145 | 0.0206 | 0.0091 | +60 % | +127 % | 0.37 / 0.44 | 0.57 / 0.85 |
| 4424 | 0° | 0.373 | 0.291 | 0.186 | 0.0144 | 0.0198 | 0.0100 | +44 % | +98 % | 0.42 / 0.51 | 0.31 / 0.35 |
| 4424 | 4° | 0.66 | 0.611 | 0.5279 | 0.0179 | 0.024 | 0.0107 | +67 % | +124 % | 0.36 / 0.44 | 0.51 / 0.68 |
| 6409 | 0° | 0.653 | 0.624 | 0.679 | 0.0125 | 0.0148 | 0.0070 | +78 % | +111 % | 0.44 / 0.64 | 0.22 / 0.19 |
| 6409 | 4° | 1.011 | 1.001 | 1.093 | 0.0159 | 0.0177 | 0.0073 | +116 % | +141 % | 0.00 / 0.49 | 1.00 / 1.00 |
| 6412 | 0° | 0.637 | 0.612 | 0.6438 | 0.0125 | 0.0161 | 0.0077 | +61 % | +109 % | 0.44 / 0.59 | 0.25 / 0.21 |
| 6412 | 4° | 1.012 | 0.986 | 1.1026 | 0.0132 | 0.0189 | 0.0080 | +64 % | +136 % | 0.40 / 0.47 | 1.00 / 1.00 |

47 points with a reference. Drag with free transition: median +50 %, worst +149 % (0006 at 0°), best −9 %; 4 of 47
within 20 %, 10 within 40 %. Fully turbulent against the same reference: median +113 %, worst +228 %. The transition
point is within 0.1 chord of XFOIL on 52 of 94 sides (median miss 0.09): at 0° ours is 0.1 to 0.17 chord early, and
on the upper side of thin sections at 4° it is late or the side is taken turbulent from the nose (the nose radius is
under a cell, so the march along the surface loses the layer there). Lift: mean |ΔCl| 0.051 with free transition,
0.058 fully turbulent.

What is left of the drag error is pressure drag of the grid around the profile (see the next section): 2412 at 4° has
friction 0.0054 and pressure 0.0038 against XFOIL's total 0.0071.

At the cell sizes of the app's lower levels (`NACA_CELLS=24` and `48`, one more level at the surface; profiles 0012,
2408, 2412, 4415) free transition changes little: at 24 cells per chord the march finds no laminar run on most
sections and drag reads 3 to 4 times XFOIL's with either setting; at 48 cells it reads +64 to +237 % with free
transition and +114 to +237 % fully turbulent.

## Where the extra drag is (after 1.830.0)

Pressure drag by chord strip (`NACA_PW=1`) and three grid trials on 2412 at 8° and 0012 at 0°:

| Trial | 2412 at 8°: Cd pressure | 0012 at 0°: Cd pressure |
|---|---|---|
| Table grid (96 cells per chord, two more levels at the surface) | 0.0114 | 0.0026 |
| One more level around the leading edge (`NACA_ZONE=…,1`) | 0.0118 | |
| Two more levels around the leading edge | 0.0121 | |
| Surface-size cells in a box around the whole profile and the start of the wake (`NACA_ZONE=…,0`, twice the cells) | 0.0109 | 0.0023 |

So the excess does not come from the leading edge or from the coarser cells just outside the surface layer. Friction is 10 to 20 % high as well. The loss is spread along the surface: the wall law in an adverse pressure gradient and the cut cells' own dissipation. A layer of thin cells that follow the surface is the remedy that remains.

## Nose cells and wall friction at the app's grids (1.911.0)

Against OpenFOAM v1912 with the same model on a body-fitted grid (NACA 0012, Re 1e6, fully turbulent: Cd 0.01074 at
0°, of it pressure 0.00208 and friction 0.00866; 0.01225 at 4°; `bench/flowlayer.py`, `bench/flowlayer-openfoam.sh`)
the section above holds at 96 cells per chord, but not at the grids the app uses. At 48 cells per chord with one wall
level the pressure drag was 0.0059, almost three times the reference, and it comes from the nose: cells of 1/96 chord
are as large as a third of the nose radius.

From 1.911.0 the tunnel grid splits surface cells once more along noses, where the surface curves sharply against its
cells (`src/flow/curved.ts`, `TUNNEL_CURVE` 1). Cd at 0° / 4°, 48 cells per chord + 1 wall level:

| Profile | before | now | Cl now |
|---|---|---|---|
| 0012 | 0.01557 / 0.01717 (+45 % / +40 %) | 0.01390 / 0.01379 (+29 % / +13 %) | 0.00 / 0.419 |
| 2412 | | 0.01386 / 0.01511 | 0.207 / 0.644 |
| 4415 | | 0.01450 / 0.01778 | 0.473 / 0.855 |
| 0018 | | 0.01536 / 0.01890 | 0.036 / 0.396 |

At 24 cells per chord NACA 0012 reads 0.01712 / 0.01913 (+59 % / +56 %; before +94 %). At 96 cells + 2 wall levels
nothing changes (the nose is resolved already).

How the place is found: a smooth surface is fitted through the corners of the facets around each facet, within one
cell; where it bends in one direction with a radius of a few cells and hardly in the other (a ridge, not a dome),
the facet asks for finer cells. Joined facets make a patch, and a patch counts only when it is a ridge as a whole,
open to one side (a tube bent all the way round, such as a fuselage's tail cone, is not a nose) and at least eight
cells long. The first rule, the turn between neighbouring facets, took the long thin facets of a revolved fuselage
for sharp curves: scattered fine spots over the barrel doubled the fuselage's drag and the airplane at 0° read worse
than before (CD 0.056 against 0.048). With the rules above the fuselage alone reads the same with and without them
(CD 0.0060), a sphere keeps its grid, and the airplane (half model, level 6 + wall 1) reads CL 0.184 / 0.529 and
CD 0.045 / 0.062 at 0 / 4° (before 0.174 / 0.495 and 0.048 / 0.075), both settled in under 400 iterations.
`PL_CURVED=<cell mm>` in `bench/flowplane.bench.ts` prints where the rule refines.

What is left at 48 cells is friction 0.0100 against 0.0087 (+16 %) and pressure 0.0039 against 0.0021. A friction rule
that also reads the wall law with the wall cell's own turbulence (`Turbulence.kwall`, Launder & Spalding) brought the
section to +9 % / −9 % and the channel turned 27° through the grid from +6.4 % to −5.6 %, but on a flat plate at
Re 5e6 it reads −27 / −7 / +5 / +5 % at 12 / 24 / 48 / 96 cells per length (without it −5 / +3 / +7 / +5 %) and it cut
the airplane's friction by a third: where the boundary layer is thinner than the wall cell the cell's k is far too
low. The gain on the section was two errors cancelling, so the rule is off in the app. A cap on the reduction lost
the gain on the turned channel. Open: a rule that checks at each wall cell whether the layer is resolved (the
neighbour away from the wall), or body-fitted layer cells.

## Wall friction on walls that cross the grid (1.913.0)

The friction that was still 16 % high on NACA 0012 did not come from a missing term of the wake. A flat plate
inside cut cells (`bench/flowcutplate.bench.ts`) reads right when it lies along the grid and too high when it is
turned: +9 % at 7°, +12 % at 27°, +17 % at 45°, the same at 48 and at 96 cells per length. Along such a wall the cut
cells are a staircase: neighbouring wall cells carry nearly the same speed, but their own distances to the wall differ
several times over, and the wall law read at the small distances gives too much friction.

From 1.913.0 the tunnel reads the wall law of every wall cell at one distance, even along the wall: half of what the
wall cell (with the neighbour a sliver is tied to) reaches along the wall's normal, and the largest of that among the
wall cells within 2.5 cells that face the same way (`Turbulence.even`, `TUNNEL_EVEN`). A wall along the grid keeps its
own distances. The law also takes the pressure gradient along the wall, read two cells off it (`Turbulence.pgrad`):
towards a trailing edge the layer slows down under rising pressure, and the plain law reads that as friction.

| Case | before | now |
|---|---|---|
| plate at 0 / 7 / 27 / 45°, 48 cells + 1 wall level | +0.3 / +9.0 / +12.4 / +17.0 % | +0.5 / +0.4 / +0.1 / +4.5 % |
| the same at 96 cells | | −2.0 / +2.0 / +3.4 / +9.0 % |
| the same at 24 cells | | −5.2 / −6.2 / −5.7 / −3.9 % |
| channel turned 0 / 27° | −4.0 / +11.1 % | −3.5 / +1.2 % |
| NACA 0012 friction at 0°, 48 cells + 1 (OpenFOAM 0.00866) | 0.01003 (+16 %) | 0.00886 (+2 %) |
| NACA 0012 Cd at 0 / 4°, 48 cells + 1 | 0.01390 / 0.01379 (+29 / +13 %) | 0.01265 / 0.01214 (+18 / −1 %) |
| the same at 96 cells + 2 | 0.01281 / 0.01449 | 0.01188 / 0.01331 (+11 / +9 %) |
| the same at 24 cells + 1 | 0.01712 / 0.01913 | 0.01546 / 0.01739 (+44 / +42 %) |
| NACA 2412 Cd at 0 / 4°, 48 cells + 1 | 0.01386 / 0.01511 | 0.01250 / 0.01356 |
| NACA 4415 | 0.01450 / 0.01778 | 0.01273 / 0.01590 |
| NACA 0018 | 0.01536 / 0.01890 | 0.01346 / 0.01686 |
| Cessna 172, level 6: CD at 0 / 4° | 0.045 / 0.062 | 0.043 / 0.060 (lift the same) |

What is left on the wing at 0° is pressure drag of the grid (0.0038 against 0.0021). Friction reads 13 % low at 24
cells per chord, where the wall cell is thicker than the layer near the nose, and 9 % high at 96 cells with two wall
levels. A sphere at Re 1e4 reads Cd 0.11 (before 0.17, measured 0.40): the fully turbulent model keeps the flow
attached, the pressure drag is missing, and the friction that came off was an over-read that hid part of that.

Tried on the way and dropped: reading the law one cell off the wall along the normal (everything 5 to 7 % low, and
far too low where the sample leaves the layer on coarse grids), first-order convection, a least-squares gradient in
cut cells, tying slivers harder.

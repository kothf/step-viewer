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

## Where the extra drag is (after 1.830.0)

Pressure drag by chord strip (`NACA_PW=1`) and three grid trials on 2412 at 8° and 0012 at 0°:

| Trial | 2412 at 8°: Cd pressure | 0012 at 0°: Cd pressure |
|---|---|---|
| Table grid (96 cells per chord, two more levels at the surface) | 0.0114 | 0.0026 |
| One more level around the leading edge (`NACA_ZONE=…,1`) | 0.0118 | |
| Two more levels around the leading edge | 0.0121 | |
| Surface-size cells in a box around the whole profile and the start of the wake (`NACA_ZONE=…,0`, twice the cells) | 0.0109 | 0.0023 |

So the excess does not come from the leading edge or from the coarser cells just outside the surface layer. Friction is 10 to 20 % high as well. The loss is spread along the surface: the wall law in an adverse pressure gradient and the cut cells' own dissipation. A layer of thin cells that follow the surface is the remedy that remains.

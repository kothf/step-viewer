# Import and export tests

What MöbiusCAD must read and write, checked on other people's files against values that no app code
computes. Runner: `tests/human/importexport.mjs` (every file opened with File ▸ Open, every export made with
File ▸ Export…, the drawing's Export menu or the section's Cut profile buttons; `window.__sv` is only read).
Reference values: `tests/human/exchangeref.mjs` (OpenCASCADE called directly: adaptive volume and area,
tight box, centre of each solid, exact section area, gaps and overlaps between solids). Other readers:
trimesh (meshes), ezdxf (DXF), LibreDWG `dwgread` / `dwg2dxf` (DWG), Pillow (PNG), `pdfinfo` (PDF).

```
npm run package && (cd dist/step-viewer && python3 -m http.server 8123) &
NIST=<folder> DWGTOOLS=<libredwg bin> HT_OUT=<report folder> node tests/human/importexport.mjs   # ONLY=I,S,A,E,D,P,K
```

## Files

| Set | Where | Licence |
|---|---|---|
| CAx-IF and cube samples (21 files: STEP AP203/AP214, IGES, BREP; assemblies of 7 and 18 solids; inch, metre and mm files) | `node_modules/occt-import-js/test/testfiles` | shipped with occt-import-js (LGPL) |
| NIST MBE PMI test models: 17 AP242 STEP files (editions 1–3, one tessellated), 11 AP203 geometry-only, 11 CTC/FTC definition STEP | nist.gov "MBE PMI Validation and Conformance Testing", download *NIST PMI STEP files* and *NIST CAD models* | NIST: "can be used without any restrictions" (credit NIST, no NIST logo) |
| NIST models as SLDPRT (11 parts, the CTC/FTC models at the same revision as the definition STEP files) | the same NIST download, CAD-app folder | same |
| NIST MTC box assembly as SLDASM with its 8 SLDPRT files (box, cover, plate, window, screws, nut) | nist.gov "Design, Manufacturing, and Inspection Data for a Box Assembly" | same |

The NIST files are not committed (the repo holds only what the tests generate); the runner reads them from
`NIST` (default `/mnt/project-files/tests/import-export/nist`, folders `pmi-step`, `ctc-step`, `ftc-step`,
`ftc-ctc-sld`, `mtc-assembly-sld`).

## Tolerances

- Exact values (B-rep): volume within 1e-6, area within 1e-4 (1e-3 for IGES), every solid's centre within
  1e-4 × the model's size, box within 0.2 % of the size + 0.05 mm. The reference box is the solids' tight box;
  surfaces and supplemental geometry shown beside the solids are counted apart.
- Meshes written at the Fine quality (0.01 mm, 5°): volume within 0.2 %, box within 0.05 mm, centre within
  1e-3 × size, every body watertight.
- Sections: the cut area shown comes from the display mesh (0.2 %); the profile file's closed loops are compared
  with OpenCASCADE's exact cut at the same plane.
- Drawing views: each view's visible lines span the part's size × the sheet scale within 0.05 mm.

## Checks

Each row: what is checked, what must hold, and what to change when it does not.

### I · Import (STEP, IGES, BREP)

| ID | Check | Must hold | When it fails |
|---|---|---|---|
| I-cax-if/* (9), I-cax-if-brep/* | CAx-IF assemblies and parts (as1 18 solids, dm1 7 solids with threaded bolts, io1, sg1) | solids, volume, area, box, each solid's centre as OpenCASCADE reads them | wrong solid count or centre: look at the XCAF traversal in the import worker / `occ.ts` load; volume or area: `memo.ts` `massOf` / `exactArea` |
| I-conical-surface, rounded-cube, cube-* | analytic faces, IGES box, FreeCAD cubes | the same | |
| I-cube-units/cube-in, -m, -mm | one cube in inch, metre and mm files | all 1000 mm, volume 1e9 mm³ | unit conversion in the reader parameters |
| I-pmi-step/* (17) | NIST AP242 e1/e2/e3 with semantic PMI, supplemental geometry and open shells | the solid as OpenCASCADE reads it; open shells and supplemental discs shown, with no volume | sheets with a volume: `patch.ts` `sheet`; a solid whose tessellation has gaps keeps the exact volume (`patch.ts`) |
| I-pmi-step/nist_ftc_08…-tg | AP242 tessellated geometry only (no B-rep) | the facets open as one part of 272 faces, volume within 0.1 % of the B-rep file's, the right box | `src/stepTess.ts` |
| I-pmi-step/AP203 geometry only/* (11), ctc-step/*, ftc-step/* | the same models written by other exporters | the same as OpenCASCADE | |
| (all) | opening time | every file opens with exact values in under 30 s | the 160 s dm1 case was the full Gauss–Kronrod fallback in `massOf` |

### S · SLDPRT against the STEP of the same model

| ID | Check | Must hold | When it fails |
|---|---|---|---|
| S-nist_ctc_01 … S-nist_ftc_11 (11) | each SLDPRT against the definition STEP of the same revision (another exporter, so placement may differ; NIST's own STEP files of one model differ by up to 6e-4) | one solid, volume within 0.1 %, the three box sizes within 0.1 % | `src/sld/`, `kernel/xtBuild.ts`: missing faces, wrong units or a dropped body. To find where: `bench/sldref.bench.ts` writes the app's STEP of the file; compare faces, mesh volume and per-face area with the reference |

### A · SLDASM

| ID | Check | Must hold | When it fails |
|---|---|---|---|
| A-sldasm-parts | the MTC box assembly opened with its 8 part files | every component shown, no error; a part that cannot be read is named in a warning | `sldFiles.ts` component tree, missing part file warning |
| A-sldasm-places | the assembly exported to STEP, then OpenCASCADE measures every pair of solids | no solid inside another (shared volume over 0.1 % of the smaller), every solid touches another (gap under 0.05 mm) | the COMPINSTANCETREE transform (column-major, metres) |
| A-sldasm-same | each part of the assembly against its SLDPRT opened alone | the same volume (1e-6) | |

### E · Export in every format (as1 assembly, NIST CTC 01 part, dm1 with threaded bolts)

| ID | Check | Must hold | When it fails |
|---|---|---|---|
| E-*-step-occt | STEP written by the app, read by OpenCASCADE | same solids, volume within 1e-9, centres | `Kernel.writeStep` |
| E-*-step-app | the STEP opened again in the app | as the source (I rules) | |
| E-*-step-names | part names after the round trip | the same names | XCAF names in the writer |
| E-*-stl / 3mf / obj / glb -read | trimesh reads the file | volume 0.2 %, centre, box, all bodies watertight | `exporters.ts`, `occ.ts` `exportTriangles` |
| E-*-stl / 3mf / obj / glb -app | the file opened again in the app | volume and box; one part per solid (not STL); GLB in metres (glTF) comes back in millimetres | the mesh loaders' grouping, `meshLoad.ts` |
| E-*-png / pngt | the picture | at least 800 × 400 px, more than 50 colours, the transparent one has a clear corner | `exportPng` |
| E-*-pdf | the report | opens (`pdfinfo`), lists the volume | `report()` |

### D · Drawing of an imported model

| ID | Check | Must hold | When it fails |
|---|---|---|---|
| D-part | File ▸ Make part from model on the NIST CTC 01 STEP | the part has the file's volume (1e-6) | `fromModel` |
| D-views | New drawing, Standard 3 views | three views placed | |
| D-dxf, D-dxf2000 | the sheet as DXF R12 and 2000, read by ezdxf | no audit error; each view's visible lines span the part's size × scale (0.05 mm) | `output.ts` writers |
| D-dwg | the sheet as DWG, read and converted back by LibreDWG | read without errors; same LINE/ARC/CIRCLE/TEXT counts and view sizes as the DXF 2000 | `drawing/dwg.ts` |
| D-pdf | one sheet as PDF | one page of the sheet's size (0.5 mm) | `sheetsPdf` |
| D-svg | SVG | width and height in mm = the sheet; lines present | |
| D-png | PNG 300 dpi | pixels = sheet mm × 300 / 25.4 (±2), 300 dpi stored | `sheetPng` |
| D-part-reopen, D-drawing-reopen | the part and drawing saved and opened again | same volume; same number of views | `.mcadprt` / `.mcaddrw` packing |

### P · Section cut profiles

| ID | Check | Must hold | When it fails |
|---|---|---|---|
| P-x/y/z-shown | the cut area on the Section page | OpenCASCADE's exact cut at the same plane within 0.2 % | `SectionProfile.ts` |
| P-x/y/z-dxf | Cut profile ▸ DXF, closed loops summed (holes by nesting) | the exact area within 0.2 % | `profileExport.ts` (loops not closed, arcs the wrong way) |
| P-x/y/z-dwg | Cut profile ▸ DWG through LibreDWG | the same loops | `entitiesDwg` |
| P-x/y/z-svg | Cut profile ▸ SVG | an SVG in mm | |

### K · DXF into a sketch

| ID | Check | Must hold | When it fails |
|---|---|---|---|
| K-gasket | the gasket DXF imported into a sketch | every LINE, ARC, CIRCLE and SPLINE comes in | `sketch/dxf.ts` |
| K-cutprofile | the section profile DXF the app wrote, imported and extruded 10 mm | volume = cut area × 10 within 0.2 % | the DXF reader's units or loop joining |

## Found and fixed (1.1022.0)

1. Volume and area of spline faces: the quick integration read threaded bolts' area 0.1 % (up to 0.27 % a face)
   large and B-spline nuts' volume 7e-5 off; the volume was judged at 1e-4 only, the area never. Now the
   Gauss–Kronrod volume judges the quick and adaptive volumes to 1e-7 and spline faces take the adaptive area.
2. Opening the CAx-IF dm1 file took 160 s: its threaded bolts fell through to the full Gauss–Kronrod mass
   properties (seven minutes in node). The adaptive integration gives the same values in milliseconds: 2 s now.
3. Open shells and supplemental geometry (NIST AP242 files) got the mesh's signed volume about the origin: CTC 02
   read 6 % heavy, FTC 10 6 %. They now have no volume.
4. A solid whose tessellation left gaps kept the mesh volume (CTC 02 5e-5 light, FTC 06 3e-4) instead of the
   kernel's exact one.
5. A STEP file holding only tessellated geometry (AP242, NIST FTC 08 "-tg") opened empty without a word. Its
   facets are now read (`src/stepTess.ts`); a file with no shape at all says so.
6. A NIST AP242 edition 3 file (STC 07) did not open at all: occt-import-js throws while transferring its PMI. The
   full kernel now reads it without semantic PMI, views and validation properties, and meshes it for the view.
7. SLDPRT: rolling-ball fillets that run all the way round a boss (CTC 02) lost their area on the tube surface's
   join, so the part read 9 % light. The blend surface is now periodic along a closed spine: 4.7 % light, and faces
   that still have no area are named in a warning ("could not be rebuilt exactly").
8. SLDASM: parts that could not be read were left out without a word; now a warning names them.
9. GLB export was in millimetres; glTF is in metres, so web and AR viewers showed models 1000 times too big. It is
   now in metres, and .glb/.gltf files open (scaled back to millimetres).

## Known, not fixed yet

Looked at again after 1.1022.0 (K-cutprofile passes: 182,571.44 mm³ against 182,570.30, 6e-6):

- SLDPRT CTC 02, volume 4.7 % light, with a warning. Cause: the four rolling-ball fillets that run all the way
  round a boss along an intersection curve or an ellipse (near x = ±250 mm). Their blend surface is built as an
  OCCT pipe of the radius round the spine, and round such a spine the pipe neither closes nor trims to the two
  faces' loops, so two faces have no area and two read negative. The fillets round the boss at x = 0 come out
  right. Healing the faces (ShapeFix, seam edges on the ring faces) made the volume worse, not better. A fix means
  building these closed blends from the two faces they join (a real rolling-ball blend, or the pipe cut to the
  contact curves): about one to two days.
- SLDPRT CTC 03, 0.16 % light against the NIST STEP: not a reader fault. All 139 faces are there and each face's
  area is within about 2 mm² of the STEP's; the box differs by about 6 µm and the two NIST STEP files of this part
  differ from each other by 0.056 % in volume. The SLDPRT is a remodel whose sizes differ by microns.
- The catalogue fasteners in the NIST box assembly (four SLDPRT files, a vendor's downloads) are not read; the
  assembly opens with 4 of 8 parts and a warning. Three carry an embedded schema change of node type 184, the last
  type of the 13006 base schema, whose field layout no public source gives: `native/xt-core` refuses to guess it
  (`schema.unknown_base_type`). The nut's stream names node type 2879, above the embedded schema's own maximum
  (`node.invalid_type`). Their other streams hold only one-face sheet bodies, not the parts. Reading them needs the
  layout of type 184 found from such files and checked against parts whose geometry is known: several days, and
  only these vendor files are known to need it.
- The desktop app's native reader (`native/occt-import/main.cpp`) has the same volume and area changes; it is built
  in CI only.


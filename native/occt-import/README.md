# mobiuscad-import

`mobiuscad-import` is the file reader of the MöbiusCAD desktop app
(installed as `/usr/lib/mobiuscad/mobiuscad-import` on Linux, as
`mobiuscad-import.exe` beside `mobiuscad.exe` on Windows and in
`MobiusCAD.app/Contents/MacOS` on macOS). It reads STEP, IGES and
BREP files and writes their meshes and exact face data for the app.

It is a modified version of two LGPL-2.1 libraries, linked statically:

- occt-import-js 0.0.23 by Viktor Kovacs, https://github.com/kovacsv/occt-import-js
  (LGPL-2.1)
- Open CASCADE Technology V7_6_1, https://github.com/Open-Cascade-SAS/OCCT
  (LGPL-2.1 with the Open CASCADE exception)

What was changed and where the source is (all in this repository, at the tag of
the release the package came from, for example `v1.877.0`):

- `native/occt-import/main.cpp`: the command line program (new file).
- `native/occt-import/occt-import-js.patch`: the changes to occt-import-js
  (faces meshed in parallel; a faster shape lookup for files with many parts).
  OCCT itself is not changed.
- `scripts/build-occt-import.sh`: fetches both libraries at those versions,
  applies the patch and builds the program. Running it rebuilds the same
  program, so you can change the libraries and use your own build in place of
  the installed one (the app also reads the `MC_IMPORT` environment variable).

The licence texts are installed beside this file:
`LICENSE.occt.txt` and `LICENSE.occt-import-js.txt`.
These libraries come with no warranty, as their licences say.

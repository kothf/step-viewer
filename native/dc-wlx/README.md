# MöbiusCAD viewer for Double Commander

A lister plugin (WLX) for Double Commander on Linux. Press F3 (or Ctrl+Q for the quick view panel) on a
MöbiusCAD, STEP, IGES, BREP or STL file to see it without opening the app:

- parts (`.mcadprt`) and assemblies (`.mcadasm`): a shaded model with edges. Drag to turn it, Shift+drag
  or the middle button to move it, the wheel or + / − to zoom, the arrow keys to turn it, Home to fit.
- STEP (`.step`, `.stp`), IGES (`.iges`, `.igs`), BREP (`.brep`, `.brp`) and STL (`.stl`, binary or
  text): the same shaded model, in the file's colours. STEP, IGES and BREP are read by the model
  reader that comes with the plugin (`mobiuscad-import`, OpenCASCADE); a big file takes a while, and
  the lister counts the parts read so far. STL needs no reader.
- drawings (`.mcaddrw`): the sheets as drawn in the app. Page Up / Page Down go through the sheets,
  the wheel zooms, a drag moves the sheet, Home fits it.

For MöbiusCAD files it reads the picture MöbiusCAD keeps in each file. Parts and assemblies saved since 1.720.0 carry it;
drawings need 1.927.0 or later (older drawings have no sheet pictures: open them in MöbiusCAD and save
again). Texts follow the system language (English or Russian).

## Install

The plugin is its own package, apart from MöbiusCAD (you do not need the app installed). From the
APT repository (https://kothf.github.io/apt):

    sudo apt install mobiuscad-doublecmd

installs it as `/usr/lib/doublecmd/plugins/wlx/mobiuscad/mobiuscad.wlx` with the reader beside it. Without
APT, take `mobiuscad-doublecmd-<version>-linux-x64.tar.gz` (or the .deb) from a MöbiusCAD release on GitHub
and put `mobiuscad.wlx` and `mobiuscad-import` together in any folder. In Double Commander: Configuration ▸ Options ▸ Plugins ▸ Viewer plugins (WLX) ▸ Add, pick that file and keep
the detect string it offers:

    EXT="MCADPRT" | EXT="MCADASM" | EXT="MCADDRW" | EXT="STEP" | EXT="STP" | EXT="IGES" | EXT="IGS" | EXT="BREP" | EXT="BRP" | EXT="STL"

Added the plugin before 1.930.0? Double Commander keeps the detect string it had then: open the plugin in
that list, press Tweak (or remove and add it again) and paste the line above, or STEP and STL files will not
open in it.

Double Commander must be the GTK2 build (`doublecmd-gtk`, the usual one on Debian, Ubuntu and Mint).
The Qt builds cannot load a GTK plugin.

Not possible on Linux: thumbnails in the file panels (Double Commander takes those from its own code
there, not from plugins).

## Build

    sudo apt-get install libgtk2.0-dev librsvg2-dev zlib1g-dev
    make

gives `mobiuscad.wlx` and `mcad-render`, a command line tool with the same reader and renderer:

    ./mcad-render part.mcadprt out.png [width height] [--yaw deg] [--pitch deg]
    MCAD_READER=/path/to/mobiuscad-import ./mcad-render model.step out.png
    ./mcad-render drawing.mcaddrw out.png --sheet 2

The reader is built by `scripts/build-occt-import.sh` (the same one the desktop app uses); the plugin looks
for it in `MCAD_READER`, beside the plugin, then in `/usr/lib/mobiuscad/`.

`./package.sh <version> <folder> [reader folder]` makes the .deb and the .tar.gz (the Desktop workflow's `doublecmd`
job runs it for every release).

The hands-on test `tests/human/dcwlx.mjs` saves a part, an assembly and a two-sheet drawing from the
packaged app and checks what `mcad-render` makes of them.

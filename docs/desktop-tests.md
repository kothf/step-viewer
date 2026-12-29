# Installed Linux app: test list

What this list covers: the MöbiusCAD **.deb as installed** (`/usr/bin/mobiuscad`, WebKitGTK window, the
shell's own server on `127.0.0.1:48613`, native menus, native dialogs, the native import reader, the
native factor and flow solver). The browser version is covered by `docs/sanity-tests.md`,
`docs/functional-tests.md` and `tests/human/`; this list checks that those features also work in the
installed program, plus everything only the installed program has. Windows and macOS builds are
switched off and not covered.

Runner: `tests/desktop/run.mjs` (tauri-driver + Xvfb + openbox + xdotool; every key and menu click is a
real X event, `window.__sv` is only read). `ONLY=<section letters>` runs some sections. Pictures and
`report.md` go to `OUT` (default `/mnt/project-files/tests/desktop-run`).

## How to read a row

`ID` · **steps** → **expected**. "If it fails" says what has to be done after a failure, beyond fixing
the bug: which other place to check, which test to add, what to document. Every failure gets:

1. a reproduction in this runner (a row that failed must fail before the fix and pass after);
2. the fix in the source, with a smoke or unit check when it can be checked in the browser too;
3. a rerun of the whole section of the failed row in the installed build of the fix
   (build the .deb locally: `npm run package && npx @tauri-apps/cli@2.13.0 build --bundles deb`);
4. a line in CHANGELOG.md and, for behaviour the user sees, a line in Help when Help describes it.

## Environment

| Item | Value |
|---|---|
| OS | Ubuntu 24.04 container (Andrey's desktop: LMDE 7, i7-4770, 15 GB, GTX 950) |
| Display | Xvfb 1600 × 1000 × 24, openbox window manager |
| Package | `mobiuscad_<version>_amd64.deb` from the GitHub release |
| Driver | tauri-driver 2.2 + WebKitWebDriver (`webkit2gtk-driver`), under `dbus-run-session` |
| Offline | `unshare -n` with `lo` up |

---

## A. Package, install, upgrade, remove

- **A1** · `apt-get install ./mobiuscad_<v>_amd64.deb` on a clean system → installs with no errors;
  pulls `libwebkit2gtk-4.1-0`, `libgtk-3-0`, `shared-mime-info`. *If it fails:* fix `depends` in
  `tauri.conf.json`; add the package to desktop.yml's install check.
- **A2** · `dpkg -L mobiuscad` → `/usr/bin/mobiuscad`, `/usr/lib/mobiuscad/mobiuscad-import`,
  `/usr/share/applications/mobiuscad.desktop`, icons 32/128/256/512, `/usr/share/mime/packages/mobiuscad.xml`,
  licence texts in `/usr/share/doc/mobiuscad/`. *If it fails:* add the file to `bundle.linux.deb.files`.
- **A3** · `mobiuscad-import` is executable, stripped, links only system libraries (`ldd`: no "not found").
  *If it fails:* fix `scripts/build-occt-import.sh` static linking.
- **A4** · `desktop-file-validate /usr/share/applications/mobiuscad.desktop` → no errors; `Exec` takes `%F`;
  `MimeType` lists model/step, model/iges, model/x-brep, the three `application/x-mobiuscad-*` types.
  *If it fails:* fix `src-tauri/mobiuscad.desktop`.
- **A5** · `xdg-mime query filetype x.step` = `model/step`; same for `.stp`, `.STEP`, `.iges`, `.igs`, `.brep`,
  `.mcadprt`, `.mcadasm`, `.mcaddrw`. `xdg-mime query default model/step` = `mobiuscad.desktop`.
  *If it fails:* fix `src-tauri/mime/mobiuscad.xml` (globs are case sensitive: add upper case).
- **A6** · The app's About shows the package version; `dpkg -s mobiuscad` Version equals `package.json`.
- **A7** · Upgrade: install the previous release, make settings + a recent document + a browser vault,
  install this one over it → settings, recent list, vault and window place are kept.
  *If it fails:* storage moved between versions: add a migration and a test here.
- **A8** · `apt-get remove mobiuscad` → binary, menu entry and mime XML gone; `~/.config/tech.aerocat.mobiuscad`
  and `~/.local/share/tech.aerocat.mobiuscad` kept (user data). Reinstall → data comes back.
- **A10** · A file of every format in one folder (part, assembly, drawing, results, plugin, sketch block; STEP, STL, IGES,
  BREP, OBJ, 3MF, glTF, SLDPRT, SLDASM, Gerber, drill, DXF, DWG, VTU) in the file manager → each kind has its own icon
  (`scripts/file-icons.mjs`), in icon and list view and in a theme with its own file icons (Adwaita, Papirus). Papirus
  has STL, DXF and DWG icons of its own and keeps them. After `dpkg -r` they are plain files again.
- **A9** · Package size and start: .deb ≤ 60 MB, installed size reported by `dpkg -s` matches.

## B. Start-up

- **B1** · Start from a shell with no arguments → window titled "MöbiusCAD" within 10 s, Start card shown,
  no console errors (`console.error` count 0). *If it fails:* look at `/tmp` WebKit logs; add the case to the self-test.
- **B2** · The page is served from `http://127.0.0.1:48613/`, `crossOriginIsolated` true, `SharedArrayBuffer`
  defined, `html.desktop` set, `navigator.hardwareConcurrency` = cores.
- **B3** · Port 48613 already taken by another program → the app starts on the next free port (48614…).
  *If it fails:* fix `serve.rs` port loop.
- **B4** · Start with a file argument (absolute path) → the model opens, title "<name> — MöbiusCAD",
  status bar shows its stats.
- **B5** · Start with a relative path from another working directory → same as B4.
- **B6** · Path with spaces and Cyrillic letters (`/tmp/Модели и детали/вал 1.step`) → opens, name shown right.
- **B7** · Start with a missing file → the app starts, a toast says the file was not found (no blank window).
- **B8** · Start with two files (`a.step b.mcadprt`) → both open as document tabs.
- **B9** · Second launch with a file while the app runs → the file opens in the running window
  (single instance), no second window. *If it fails:* single-instance needs D-Bus: check the session bus.
- **B10** · Start with an unsupported file (`.txt`) → a toast "not a supported file", nothing else opens.
- **B11** · `mobiuscad --self-test out.json` → JSON written, ST-1..ST-9 pass (`scripts/self-test-check.mjs`).
- **B12** · Start with no network at all (`unshare -n`) → same as B1 (no wait on a network call).
- **B13** · Start time from launch to Start card ≤ 10 s cold, ≤ 5 s warm.
- **B14** · Ten first starts, each with an empty home folder → buttons work and the menus are there every time (`tests/desktop/firststart.sh 10`).

## C. Window

- **C1** · Title follows the live document: new part "Part1 — MöbiusCAD", unsaved mark when changed,
  assembly name, drawing name; back to "MöbiusCAD" when all are closed.
- **C2** · Resize the window to 1280 × 720 and to 900 × 600 → no part of the UI cut off or overlapping;
  status bar visible at the bottom. *If it fails:* check the same width in the browser (breakpoints 1280/768).
- **C3** · Maximise, restore, move; quit; start again → same size and place (window-state plugin).
- **C4** · F11 / View ▸ Full screen → full screen; F11 again → back.
- **C5** · Close with nothing changed → closes at once, process ends.
- **C6** · Close (window ✕ / `wmctrl -c`) with an unsaved part → "Save changes?" prompt; Cancel keeps the
  window and the work; Don't save closes; Save writes the file then closes.
- **C7** · File ▸ Exit and Ctrl+Q behave as C5/C6.
- **C8** · Kill the process with an unsaved part (SIGKILL), start again → autosave journal offers to
  recover the part; Recover gives the same features. *If it fails:* journal storage in WebKit (localStorage).

## D. Menus and keys

- **D1** · Menu bar shows File, Edit, View, Vault, Help (no other copies of them in the page header:
  no ☰ File button, no New ▾, no Settings, theme, language or Help buttons in the header).
- **D2** · File menu: New part, New assembly, New drawing, Open…, Open recent, Save, Save as, Save all,
  Export…, Pack and Go…, Print…, Settings…, Exit; items with nothing to act on are greyed.
- **D3** · Each File item clicked with the mouse does what its name says (one row per item, picture).
- **D4** · Shortcuts through the native menu: Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Shift+S, Ctrl+P, Ctrl+, , Ctrl+Q,
  F1, F11 each act **once** (no double dialog, no double new part).
- **D5** · Ctrl+Z / Ctrl+Y / Ctrl+C / Ctrl+V / Ctrl+A in a text field act on the text; in the model they
  act on the document (undo a feature, copy/paste a feature).
- **D6** · Edit ▸ Undo / Redo from the menu act on the document.
- **D7** · Edit ▸ Copy / Paste in a text field (via the menu) copy and paste the selected text
  (system clipboard: `xclip -o` shows it).
- **D8** · View ▸ Zoom to fit, Left panel, Right panel, theme, language, Full screen work and their labels
  follow the state (theme label says the other theme; language item says the other language).
- **D9** · Switch language to Russian → every menu label in Russian at once, no English left in menus.
- **D10** · Help ▸ Contents (F1) opens Help; Getting started; Keyboard and mouse; About shows version and
  licences; What's new / website / Report a problem open the system browser (`xdg-open` called), the app
  window does not navigate away.
- **D11** · Vault menu: no vault = New vault / Open vault folder; after a vault is open its commands show.
- **D12** · Recent: open 3 files, File ▸ Open recent lists them newest first; clicking one opens it;
  Clear recent empties the list; the list survives a restart.
- **D13** · Right-click on the model, tree, text field: app menus or the text menu, never WebKit's
  "Back / Reload / Inspect" menu.
- **D14** · Every command in the five native menus has the icon the page's menus give it, readable on a
  light and a dark system theme (`GTK_THEME=Adwaita:dark`); headings have none.

## E. Files

- **E1** · File ▸ Open… shows a native GTK dialog with filters (All supported, STEP, IGES, …);
  upper-case `.STEP` files are listed under the STEP filter.
- **E2** · Open each format: STEP, IGES, BREP, STL, OBJ, 3MF, Gerber zip, .mcadprt, .mcadasm, .mcaddrw, DXF
  (into a sketch) → each shows; numbers (volume/area) equal the browser build's for the same file.
- **E3** · STEP open uses the native reader (`/native/info` `import` true, import job seen), exact values
  arrive (Smart measure on a hole gives an exact Ø).
- **E4** · New part → model → Ctrl+S → native Save dialog proposes `Part1.mcadprt` in the last folder;
  saved file exists, unzips, has manifest + document.json; title loses the unsaved mark.
- **E5** · Change and Ctrl+S again → written to the same path without a dialog; no `.mc-saving` file left.
- **E6** · Save as to another name → new file, the title shows the new name, later Ctrl+S writes there.
- **E7** · Save into a folder with no write permission → an error toast naming the folder; the work stays
  unsaved (title keeps the mark); no half file.
- **E8** · Save onto a full disk (small tmpfs) → error toast; the old file on disk is unchanged
  (atomic write: `.mc-saving` then rename).
- **E9** · Overwrite an existing file through Save as → the GTK dialog asks to replace.
- **E10** · Open a part, edit the file on disk with another program, Ctrl+S in the app → the app asks
  "File changed by another program" with Save as… / Replace the file; nothing is written until one is chosen.
  (1.1024.0: before, the app wrote over the other program's change without a word.)
- **E11** · Assembly: new assembly, insert two new parts, Save → asked for a folder once; parts written
  beside it as `.mcadprt`; reopen the assembly from the file manager (argument) → parts load without any
  folder prompt.
- **E12** · Open part from that assembly, change it, Return, Save → part file on disk changed.
- **E13** · Drawing of the part: Save → `.mcaddrw` beside; reopen → views come back.
- **E14** · Export: STEP, STL, 3MF, PNG of a part; PDF, DXF, DWG of a drawing → native Save dialog each time
  with the right extension; files written and non-empty; DXF passes `ezdxf` audit.
- **E15** · Pack and Go → native Save dialog for a .zip; zip holds the assembly and its parts.
- **E16** · Drop a file from a file manager onto the window → opens (GTK drag source + xdotool).
- **E17** · Drop a folder → its supported files open (≤ 2000).
- **E18** · Open a 50 MB STEP → opens (native reader), memory of the WebKit process noted.
- **E19** · A file saved by the app opens in the browser build and the other way round (same document).
- **E20** · Files with Cyrillic names save and reopen.

## F. Offline and links

- **F1** · With no network: start, new part, extrude, save, open STEP, drawing PDF export, Help pages and
  pictures, Settings → all work. *If it fails:* something fetches from the network; find it and bundle it.
- **F2** · No service worker registered in the desktop app (`navigator.serviceWorker.getRegistrations()`
  is empty), so no stale-cache surprise after an upgrade.
- **F3** · Links in Help and About open in the system browser, never inside the app window.
- **F4** · An `<a download>` (e.g. CSV of a table) → native Save dialog.

## G. Storage

- **G1** · Settings changed (units, theme, language, a sketch snap) persist after restart and are written to
  `~/.config/tech.aerocat.mobiuscad/settings.json`.
- **G2** · Editing settings.json by hand while the app is closed → the app uses the new value.
- **G3** · A browser vault (no folder) is kept in `~/.local/share/tech.aerocat.mobiuscad/files` and is
  there after restart.
- **G4** · A folder vault in `/tmp/vault`: add a part, check out, check in → files in the folder;
  restart → Vault ▸ remembered folder reopens it without a prompt.
- **G5** · Save snapshots survive restart.
- **G6** · Material libraries: My materials export/import; a library file appears under `materials/`.
- **G7** · Assistant key kept across restart (encrypted), not in settings.json in plain text.

## H. Native speed parts

- **H1** · `/native/info` answers {threads, mem, import}. 
- **H2** · Structural study of a bracket: solves; `threadStats().native` > 0 for a big enough matrix
  (`__sv.simBench`), energies equal to the page solve.
- **H3** · Flow study (pipe) solves through the shell (`/native/flow`), result equals the page's.
- **H4** · Stop a running flow solve → it stops within 2 s, the app stays usable.

## I. App areas in the installed program (WebKit engine)

Each row: done by clicks/keys, picture of the result, number checked where there is one.

- **I1** · Part: sketch rectangle 100 × 50 with dims, extrude 20 → volume 100 000 mm³.
- **I2** · Fillet an edge R5, hole M6 through, shell → rebuild OK, statuses green.
- **I3** · Smart measure: click two faces → distance shown; readout card values.
- **I4** · Section view: plane, drag arrow, caps visible.
- **I5** · Drawing: new drawing of the part, Standard 3 views, a dimension, PDF export.
- **I6** · Assembly: two parts, a coincident and concentric mate, move drag.
- **I7** · Structural study: fixed face + force, Solve → results plot, von Mises max shown.
- **I8** · Thermal study: heat + convection, Solve → temperatures.
- **I9** · Flow study: tube with two openings, Solve → pressure drop shown.
- **I10** · Macros window: run the first example → part made.
- **I11** · Help: search, Try it button.
- **I12** · Russian UI: Start card, menus, a feature panel in Russian; no English left.
- **I13** · Keyboard in a Russian layout (xdotool with `ru` keymap): Ctrl+Z still undoes.
- **I14** · WebGL: frame rate shown in the status bar ≥ 10 fps on a small model (software GL in Xvfb).
- **I15** · Assembly tree, right-click a component, Component colour… → the system's colour window opens; the colour picked there and Select is on the component.
- **I16** · The same from a right-click on the component in the view.
- **I17** · Esc in the colour window → nothing changes.
- **I18** · Part: right-click a face, Face colour… → window, the face takes the colour.
- **I19** · Part: Feature colour… → window, the feature takes the colour.
- **I20** · Insert component with a part and a STEP model open in other tabs → both are listed.
- **I21** · Insert component, Browse…, pick a part file → the part is inserted.
- **I22** · The same with a STEP file → the model is inserted.
- **I23** · Pick the open part in the list → it is inserted.
- **I24** · Pick the open STEP model in the list → it is inserted.
- **I25** · In a new assembly, pick the open assembly → it goes in as a sub-assembly.
- **I26** · After I20 to I25 → no error message.
- **I27** · Insert part, then the inserted part's file changes while it is not open: back to the window, after a restart,
  in another folder, inserted from an open tab that was closed, with another part of the same name beside → the change
  comes in each time (IL-1 to IL-7).

## J. Long session (short form; the long form is point 7 of the round)

- **J1** · 30 minutes of mixed work: memory of the WebKit process does not grow without limit after
  closing documents (noted after each round). Runner `tests/desktop/long.mjs` (`MIN` minutes): each round opens
  seven files (STEP, IGES, STL, part, assembly, drawing), changes the part and closes everything; growth from the
  early to the late rounds must stay under a quarter.

## Runners

| Rows | Runner |
|---|---|
| A7, A8 | `tests/desktop/upgrade.mjs` (`OLD` = previous release's .deb, `NEW` = this build's) |
| A10 | the Desktop workflow (icons installed, `gio info` names them); the look by eye in a file manager |
| B, C1, C2 | `tests/desktop/start.mjs` |
| C3, C5–C8 | `tests/desktop/window.mjs` |
| D | `tests/desktop/menus.mjs` |
| E1–E9, E14, E20 | `tests/desktop/files.mjs` |
| E10–E13, E15–E19 | `tests/desktop/more.mjs` (E16/E17: a GTK drag source in python3-gi, `/usr/bin/python3.12` in the container) |
| F | `tests/desktop/storage.mjs`, and with no network `tests/desktop/offline.sh` |
| G | `tests/desktop/storage.mjs` |
| B11, H1–H3 | `mobiuscad --self-test out.json` + `scripts/self-test-check.mjs` |
| I | `tests/desktop/areas.mjs`; I15 to I19 `tests/desktop/colour.mjs`; I20 to I26 `tests/desktop/insert.mjs`; I27 `tests/desktop/insertlink.mjs` |
| J1 | `tests/desktop/long.mjs` |

All runners need `bash tests/desktop/rig.sh` first (Xvfb :99, openbox, D-Bus session, tauri-driver on :4444) and
write their reports and pictures to `/mnt/project-files/tests/desktop-run/`.

Rows not run in the container, and what they need: A9's size check is by hand (`ls -l`); H4 (Stop a flow solve)
needs a flow study set up by clicks (covered in the browser by `tests/human/flowux.mjs`; the desktop's own flow
solver is checked by H3); I9 likewise (flow openings are picked by hovering hole rims, which the runner's whole-pixel
pointer cannot do reliably yet).

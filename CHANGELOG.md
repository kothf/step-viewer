# Changelog

All notable changes to MöbiusCAD (formerly STEP Viewer) are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1081.0] - 2027-01-01

### Changed

- Toolbox: the PL30-2p socket is made from a measured drawing: Ø36 mm panel hole, Ø42 mm rim, 21.1 mm high, with its clamp for two M3 screws 44 to 49 mm apart.
- Toolbox: the PL27-1pd socket comes with its steel clamp, for two M3 screws 21.7 to 24.3 mm apart.

### Fixed

- Toolbox: the PL31, PL31-2v and PL31p sockets have the collar that goes through the panel, Ø27.9 x 3.3 mm, and four notches in the rim. Their panel hole is Ø28.5 mm.

## [1.1080.0] - 2026-12-31

### Added

- Toolbox: the PL10-P socket for the IV-12 tube, from its drawing.

### Changed

- Toolbox: leads of the IN-8-2, IN-9, IN-13, IN-14, IN-16, IN-17, IV-12, 1E4A and MTX-90 tubes now stand in their measured places, so these tubes no longer ask you to measure them. IN-14 and IN-16 have 13 leads at equal steps on Ø11.5 and Ø7.5 mm.
- Toolbox: IN-9 and IN-13 have the flat pinched foot of the real tubes, IN-9 is Ø9 x 135 mm with 55 mm leads, MTX-90 Ø12 x 37 mm, 1E4A 36 mm long.
- Toolbox: the PL31a-p socket has its screw ears to either side of the middle line, with holes 33 mm apart along it and 12.7 mm across.

### Fixed

- Toolbox: the PL31-2v socket was drawn too small: Ø28.5 mm in place of Ø23. Its panel hole is Ø25.5 mm.
- Toolbox: the figure of the IV-12 stood 3 mm too low.

## [1.1079.0] - 2026-12-31

### Added

- Toolbox: 150 indicator tubes in a new category, from their data sheets and handbooks. Nixies IN-1 to IN-23, ZM1000 to ZM1230, Z560M to Z870M, Burroughs B-5440 to B-8971 and Rodan CD11 to CD95; bargraphs IN-9, IN-13, IN-20 and IN-26; fluorescent and filament digits IV-1 to IV-22, DR2000, DR2100 and 3015F; dekatrons A-101 to A-201, OG-3 to OG-9, GC10B and GS10C; tuning eyes 6E5C, EM34, EM80 to EM87 and DM160; neon lamps. A coloured mark shows where each one lights up, and its pins stand where the drawing has them.
- Toolbox: 20 sockets for them, among them HSK-106, SK-116A, SK-136, SK-137, SK-185, SK-207, RTS-11, Rodan TSB-12P and the Soviet PL27, PL30, PL31 and PL31a.
- Toolbox: a tube with pins names the sockets it fits and the hole they need. One click on a hole puts in the socket with the tube on it; a click on a socket in the assembly puts the tube in it, and a tube that does not fit is told which socket it needs.

### Changed

- The status bar shows the Toolbox's next step, so it stays in sight when the panel is scrolled.

### Fixed

- Toolbox: sockets put in from below had their contacts the wrong way round.

## [1.1078.0] - 2026-12-29

### Added

- Toolbox: mains outlet C13 on two screws (Schurter 6600-3, Bulgin PX0675), and the rewirable cable connectors that go with it and with the C14 inlets: a C13 cable socket (Schurter 4782) and a C14 cable plug (Bulgin PX0686).

### Fixed

- Toolbox: the opening of the snap-in C13 outlet was drawn too small for a C14 plug.

## [1.1077.0] - 2026-12-29

### Added

- Toolbox: 183 more Hammond transformers and chokes, 330 in all, each with the sizes and mounting holes of its own drawing: the 260, 261, 262, 269, 272 to 278, 282 and 300 power series, the rest of the 270, 290, 291 and 369 to 382 series, guitar output transformers 1750A to 1750Z and 1760C to 1760W, 125FSE and 125GSE, 1608 to 1650WA, heater transformers 166, 167 and 266, and chokes 154 to 159 and 194.
- Toolbox: new ways of mounting for them: an open coil on four slotted feet, four holes through a bare core (290JX to 290PX, 1750P, 1750X) and a potted case on threaded inserts (193CP, 193GP).
- Toolbox search finds parts by their maker (Hammond, Neutrik, Molex).

### Changed

- Toolbox: transformer cards name the way of mounting first, so it is no longer cut off.

## [1.1076.0] - 2026-12-29

### Added

- Toolbox: large electromechanics from their makers' drawings, in five new categories. **Switches**: rocker, toggle (NKK, and Honeywell to MIL-DTL-3950), foot, metal push-button, 22 mm push-button and 12-position rotary switches. **Knobs**: Alcoswitch aluminium and fluted knobs and a turns-counting dial. **Lamps and meters**: LED panel lamps and Hoyt VU meters. **Capacitors**: JJ can capacitors with 1 to 4 sections and the clamps that hold them. **Heatsinks**: Fischer and Aavid.
- Toolbox: 20 Antek toroidal transformers, a rotary encoder and a reverb tank.
- The panel gives each part's hole or cut-out with its key way, pin or studs, names the clamp for each can, and says when only the outside size is the maker's.
- Toolbox search finds a size by the part number in its brackets (CK1030, 43020-0600).

### Changed

- Toolbox: the toggle switches moved from Panel parts to Switches.
- Toolbox: categories show their names in full in a more compact list, and give way to the results while you search.

## [1.1075.0] - 2026-12-29

### Added

- Toolbox: a **Connectors** category with 42 kinds of panel connectors from their makers' drawings, 38 of them new: XLR, speakON, powerCON, USB, HDMI, Ethernet, BNC and phono in the D size; 6.35 mm, DIN, banana and DC power sockets; mains inlets C14 with switch and fuses, C18, C20 and a C13 outlet; SMA, N and UHF; D-sub with 9 to 50 contacts; round MS3102 in 17 shell sizes, M12 and HR10; XT60; and Molex Mini-Fit Jr., Micro-Fit 3.0, Mega-Fit and .093 in with 2 to 24 contacts.
- Toolbox: a **Transformers** category with 147 Hammond models, each with the sizes of its own drawing: power transformers (369 to 374, 270, 290 and 291 series), heater transformers (166, 266), output transformers (125, 125SE, 1608 to 1650, 1627SEA to 1640SEA, 1750, 1760) and chokes (193, 159, 154, 156), on four slotted feet, on two holes or through the chassis on studs.
- The panel gives each part's hole or cut-out and its screw holes.

### Changed

- Toolbox: the mains inlet, XLR, 6.35 mm and phono sockets moved from Panel parts to Connectors.

## [1.1074.0] - 2026-12-29

### Added

- Toolbox: **Tube sockets** has 91 chassis sockets, those Tube Amp CAD lists, in 32 ways of mounting: noval, 7-pin, octal, magnoval, UX4, UX6, jumbo, GU-50, 6S33S and GM-70; with a flange, from below the chassis, with a clamp ring, shield, spring or retaining ring, and as ceramic plates. Cut-outs, screw holes, slots and heights are taken from the makers' drawings.
- The panel gives each socket's cut-out and screw holes, and says when a maker gives only those, or when no drawing was found.

### Changed

- Toolbox: the 4-pin tubes and the GU-50 have their pins where their sockets have the contacts. The two sockets of the last versions gave way to the new ones; assemblies that hold them keep them.

## [1.1073.0] - 2026-12-29

### Added

- Toolbox: **Tubes** now holds more than 150 radio tubes on 30 kinds of base, all those of Tube Amp CAD: noval, octal, 7-pin miniature, 4-pin (300B, 2A3, 45), magnoval, compactron, loctal, transmitting tubes (211, 845, 813, GM-70, GU-50, GU-81M), nuvistors, subminiature tubes and Nutube. Sizes are the largest ones the handbooks and data sheets allow; the panel names the source, and says when a size is only the usual one for the base.
- Toolbox: a tube is found by any of its names (12AX7, ECC83, 6н2п), and its card takes that size at once. The same goes for every part whose size you search: "M6 nut" gives an M6 nut.

### Changed

- Toolbox: tube sockets have a category of their own.

### Fixed

- Toolbox: parts put in without a hole stand close beside the model. Each one went twice as far away as the one before.

## [1.1072.0] - 2026-12-29

### Fixed

- Opening a saved part brings in the changes made to its inserted parts since. They came in only when you returned to a part that was already open.
- Linux app: a part inserted from an open tab is still followed in its own folder after its tab is closed and after a restart.
- Linux app: another part of the same name beside yours no longer stops an inserted part from being followed.

## [1.1071.0] - 2026-12-29

### Added

- **Files panel**: File ▸ Open folder… shows a folder of your computer as a tree at the left edge of the window, beside parts, assemblies, drawings, boards and the start page. Double-click a file to open it, or press Enter or its Open button; drag a part or STEP file onto an assembly to insert it. Files that are open are marked, and Save writes back into the folder.
- The filter finds files in every folder below, also in folders that are not unfolded. Files other programs use are counted and shown on request.
- A board layer opens with the other layers of its folder, an SLDASM with its parts, and an assembly finds its part files without asking.
- The folder comes back at the next start, with the last ones one click away. In Firefox and Safari a folder is read once.
- Every side panel (files, left, right, board layers, board properties, drawing) has a ✕ in its title row, and closes when its edge is dragged very narrow. It comes back at the width it had. Ctrl+Shift+[ shows and hides the Files panel.

### Changed

- Desktop app: the folder window starts in your home folder instead of an empty list of recent files.

### Fixed

- A part or assembly opened beside another document no longer shows that document's name on its tab for the first seconds.

## [1.1070.0] - 2026-12-29

### Added

- Toolbox: Panel parts, sized from their makers' drawings: a C14 mains inlet, a 5 x 20 fuse holder, XLR, 6.35 mm and phono (RCA) sockets, a 17 mm potentiometer and toggle switches with one and two poles. The panel gives the holes to make. For jacks, potentiometers and switches click the hole from the outside: the body goes behind the panel.
- Toolbox: Tubes. Noval and octal sockets, and ECC83, EL84, 6SN7GTB, EL34, 6L6GC and KT88 at the largest size their data sheets allow. Click the middle of a socket to put a tube in it.

### Changed

- The cards of the lock nut, grommet and sockets no longer show their name twice.

## [1.1069.0] - 2026-12-29

### Added

- **Insert part** (it was Insert body) places the inserted part with mates, as in an assembly: click a face, edge or vertex of it, then the one it goes on. Coincident, parallel, perpendicular, tangent, concentric, distance and angle, with Flip alignment, and distances and angles as numbers or expressions. Planes and axes of either part can be picked too. The mates stay with the feature: when the part changes, the inserted part follows its faces.
- Three arrows drag the inserted part along the directions its mates leave free, and its position and turns can be typed.
- An inserted part stays linked to its own file: changes made there come in when you return to the part, and faces keep their names, so fillets and sketches on it hold. A part is followed while it is open in a tab or in the open vault, and in the desktop app also in its folder. Open its part, Break link and Update from file are in the feature's menu and panel.
- The inserted part brings its material and colour.

### Changed

- The feature is named after the inserted file, Cancel leaves nothing behind, and a part that would start inside the other one stands beside it, so its faces can be clicked.

## [1.1068.0] - 2026-12-29

### Added

- Toolbox: Cables. Metric cable glands M12 to M63 (EN 62444, sizes from the LAPP catalogue) with their lock nuts, and MS35489 rubber grommets. The panel says which cables, hole and panel thickness each one is for.
- Toolbox: Hardware. Rubber feet, adhesive bumpers, round handles and threaded angle brackets with the sizes and part numbers of the Keystone catalogue, since no ISO or MIL standard covers them. The BOM shows the maker and the part number.
- Toolbox: Phillips pan head screws to JIS B 1111, and EN and JIS in the Standard filter.
- The mass of a Toolbox part is worked out from its own material (rubber, nylon, brass, aluminium), which the panel names.

### Fixed

- In a thin panel a Toolbox part could go onto the side turned away from you: a click on or beside a small hole now takes the end that faces you.

## [1.1067.0] - 2026-12-29

### Added

- Toolbox: sixteen more kinds of parts, for enclosures and 3D prints. Pan and countersunk screws with Phillips (ISO 7045, 7046) and Torx (ISO 14583, 14581) recesses, self-tapping screws (ISO 7049, 7050), threaded rod (DIN 976), domed cap, wing and thin square nuts (DIN 1587, 315, 562), and brass heat-set inserts M2 to M8.
- Toolbox: MIL and NAS hardware in inch sizes: NAS1351 socket screws, MS51957 pan and MS24693 100° countersunk screws, MS21042 self-locking nuts and NAS1149 washers. Where the standard builds its part number from the size, the BOM shows it (NAS1351-3-12).
- Toolbox: Filter by Type (screws, nuts, washers…) or by Standard (ISO, MIL / NAS, ASME, DIN).

### Changed

- A screw put into the threaded bore of a Toolbox insert, nut or standoff takes the size of that thread. Before, an M3 bore got an M2.5 screw.
- The Hole command's Heat-set insert type follows the inserts of the Toolbox: M2.5 has a Ø4 hole (it was 3.6), and M2.5, M6 and M8 ask for a thicker wall.

### Fixed

- The Toolbox cards jumped back to the top when one further down was picked.

## [1.1066.0] - 2026-12-29

### Fixed

- The Linux app could stand still at its first start: the start page was drawn, but no button worked and the menus were missing until the app was closed and opened again. It came with 1.1064.0 and happened in most first starts after an installation, now and then in later ones too. Safari could be caught by the same fault.

## [1.1065.0] - 2026-12-28

### Fixed

- Studies with contact, large deflection, plasticity or 3D printing have the smaller cells beside small holes and inside fillets too. Before, the peak stress there could read too low as well as too high: in a strip with a 10 mm hole after three passes it was 20 % too low with contact, 15 % too high with large deflection, the plastic strain 24 % too high, and 30 to 40 % too high in a printed part. Now contact, large deflection and plastic strain are within 4 % and a printed part is within 10 % of the reference. Solve such studies again: 1.1063.0 only said that they read too high.
- Parts with smaller cells beside a hole solve faster: the third pass of that strip takes 20 s instead of 53 s.

### Changed

- The note about small holes now shows only for 3D printed parts, whose walls are thinner than the solver's cells.

## [1.1064.0] - 2026-12-28

### Changed

- The first opening is faster. On a 20 Mbit line a first visit downloads 23 MB instead of 41 MB, and a new part is ready after 12 s instead of 19 s. The offline copy no longer downloads the modelling kernel, the app's script and the import engine a second time, and it waits until the kernel has arrived instead of sharing the line with it.
- The modelling kernel starts loading as soon as the app is up, not 2 s later. In the desktop app a first part is ready after 3.8 s instead of 4.6 s.
- The app's script is 13 % smaller at the start and comes as pieces loaded side by side. The Russian texts are loaded only when Russian is shown; otherwise they come in idle time, so the language button still switches at once.
- An update downloads only what changed: about 2 MB instead of 25 MB. Before, each new version downloaded every file again, the 13 MB kernel included; now the kernel, the import engine, the fonts and every other unchanged file are taken from the copy the browser already has.

### Fixed

- After an update that changed the modelling kernel, the page could still be handed the kernel of the version before until the next reload.

## [1.1063.0] - 2026-12-28

### Fixed

- Static studies: the peak stress beside a small hole or inside fillet read 7 % too high at the usual three passes, and 24 to 31 % too high at four to six. The analysis now uses smaller cells where such a place carries a high stress, and holds the stress at a free surface to what acts on it. A strip with a 10 mm hole is within 2 % of a fine CalculiX model at three passes and 0.2 % at five. Solving takes about 20 % longer on parts with such places. Results saved before show as they were; solve again for the new values.
- Torque, Hinge and the axis of a Centrifugal load take any round face: cylinders, cones, fillets round a shaft and other turned faces, not only cylinders. The picked spin axis is drawn on the model.
- With the panel of a support, load or heat source open, the arrow keys turn the view and Space opens the view picker again. A number typed after clicking a face goes into the panel's value.
- A support or load whose face is gone says so in the study at once, not only after Solve, and its step is open again.
- Undo after a refused Solve brings the earlier results back.
- Thermal studies: a fixed temperature with cooling counts as a heat source in the steps, and the summary counts the heat such a face brings in. Temperatures that differ by less than three digits show enough digits to tell them apart.
- Russian: the names of the study's steps no longer run into each other, and the results table fits its column.

### Changed

- Studies with contact, large deflection, plasticity or 3D printing do not have the smaller cells yet: their results and report say that the peak beside small holes can read up to a third too high.
- The highest real stress on a plot is labelled Max. A reversed force or pressure says pull in the study.
- Study panels no longer repeat their own name over the value, and the deformation scale shows its whole number.

## [1.1062.0] - 2026-12-28

### Added

- The Front, Top and Right planes and the origin can be renamed, in a part, in an assembly, and under a component in the assembly tree. The new name is used wherever the plane is named: the view, the panels, mates and Undo. Clear the name to get the first one back.
- Assembly tree: two slow clicks on a name rename the row, as in a part's tree. In a part this now works for planes, bodies and folders as well as features.
- Planes of a sub-assembly can be renamed from the assembly above it.

### Changed

- A feature cannot take the name of another feature of the same part. The field stays open and says why.
- Undo names what was renamed.

### Fixed

- Renaming a sketch with spaces broke the equations that used its dimensions. Such a name is now refused with the reason.

## [1.1061.0] - 2026-12-28

### Fixed

- An assembly is called after its file. Its tree said "Assembly1" while its tab said "FAN_Assy.mcadasm"; now the tree, the tab, the window title, exported files and drawings of it use the file's name, also for assemblies saved before.
- A part file renamed outside the app shows its new name in the tree too, and files exported right after the first save get the new name instead of "Part1".
- A drawing's PDF, DXF, DWG and picture files are named after the drawing's file.

### Changed

- Part properties: the name of a saved part comes from its file. Save as gives it another one.

## [1.1060.0] - 2026-12-28

### Added

- Mates: pick a face inside a rigid sub-assembly and the whole sub-assembly moves to it. Before, it had to be made flexible first.
- Mates: pick a face on a pattern's or mirror's copy. The mated part follows the copy when the pattern moves.
- Mates: faces first, for every mate type. Click a face, Ctrl+click the others, then press Mate: it starts with them and previews the mate. Edges, vertices and planes count too, also a plane Ctrl+clicked in the tree. Three or four picks fill Slot, Symmetric, Width and Hinge, in whatever order they were clicked; another type sorts the same picks its own way.
- Mates: Concentric has Aligned / Anti-aligned, and Tangent has its side: in front of or behind a flat face, outside or inside a larger bore.
- Mates: Angle between an axis and a flat face; Symmetric for two points.
- Mates: the type can be chosen before the faces, and Slot and Width take the pin or tab first as well.
- Mates: values take arithmetic and units, such as 30/2 or 1in.

### Changed

- Mate panel: the next step and any error stand at the top and stay in sight. A mate that does not fit names the mates in its way, a pair of fixed parts says so, and a refused number stays in its field with the reason under it.
- Mate panel: editing a mate keeps its type and value when another face is picked.
- Mates: a part that has to turn over keeps its sides square to the assembly instead of landing askew.

### Fixed

- Mates: Aligned / Anti-aligned and Flip mate alignment did nothing for Parallel, Limit distance and two axes.
- Mates: editing a Path mate lost its place along the path.
- Mates: gears with an uneven ratio, such as 20:13, jumped after three turns.
- Mates: a negative angle was refused when the two faces started parallel.
- Mates: suppressing a component marked its mates and the other parts with errors. They rest now, greyed.
- Mates: deleting a component left broken mates behind when it was only their symmetry plane or second face, or when they were on a part inside a flexible sub-assembly.
- Mates: Flip and Unsuppress in the tree find the same positions as the Mate panel, and say why when there is none.

## [1.1059.0] - 2026-12-28

### Fixed

- Cloud vault: two people checking out one file at the same moment, or over a slow connection, could both be told they had it. The server now decides who was first. The same goes for two people adding a file of one name, or taking a part number, at once.
- Vault in a shared folder: two check-outs in the very same millisecond no longer both succeed.

## [1.1058.0] - 2026-12-28

### Fixed

- Assembly: a component clicked in the tree lights up in the view. So do a part inside a sub-assembly, a pattern and each of its copies, the faces of a mate, the faces an assembly cut made and the parts an exploded view moves. A part covered by others shows through them faintly. Only two or more picked components lit up before.
- Assembly: Ctrl+click on one component lights it as well, and a right-click on a row selects that row for its menu.
- Assembly: the light stays on its part while it is dragged, exploded or played in a motion study, and a section cuts it too.
- Part: sketches, helices, curves, cosmetic threads and the origin light up when picked in the Features tree, also while they are hidden. Move/Copy Body, Scale and Combine light the bodies they work on.
- STEP, IGES and BREP files: a part or sub-assembly clicked in the tree lights up clearly. The old tint could not be seen on coloured parts.

### Changed

- Esc and a click on empty space let go of the row selected in the tree, in assemblies and parts. Hiding the selected item lets go of it too.

## [1.1057.0] - 2026-12-28

### Changed

- Sketch: Offset entities is easier to aim. A click near a line, arc or circle picks it, and the whole chain it belongs to lights up first. The preview then stays and follows the side the cursor is on; click there to make the copy, or press Enter. A double-click on a curve does both.
- Sketch: Offset has its own panel with the picked curves, Select chain (off takes a single line), Reverse, and a distance whose preview follows as you type. Digits typed over the sketch go straight into the distance.

### Added

- Sketch: several curves and chains can be offset together. Curves selected before Offset are all kept, and edges and faces of the model can be offset as well.

### Fixed

- Sketch: offsetting a construction line gives a construction line. Before, it did nothing.
- Sketch: an offset too large for an arc or circle says so in the panel while you choose, not only after the click.

## [1.1056.0] - 2026-12-28

### Added

- Assemblies: the tree lists the features of every part under it, with the sketches and folders as in the part's own tree. Double-click one (or press Enter) to edit it in its place in the assembly; ✓ or ✕ comes back to the assembly. Suppress, Rename and Delete work in the assembly's tree itself, each as one undo step.
- Assemblies: right-click a face in the view to edit the feature or the sketch that made it. A click on a feature's row lights the faces it made.
- Assemblies: parts inside a sub-assembly of a sub-assembly are in the tree, and pattern and mirrored copies open the part they are made from.
- Assemblies: a part with a failed feature is marked in the tree with the reason; before, nothing showed it.
- Assemblies: the tree's filter finds features too.

### Fixed

- Return to assembly after Edit in context no longer leaves see-through copies of the other parts in the view.
- Assemblies: right-click on a pattern copy in the view opens its menu.

## [1.1055.0] - 2026-12-28

### Added

- Sketch: Select chain in the right-click menu now works on every curve with ends, not only on a single line or arc. Splines, elliptical arcs, construction curves and corner points count too, and curves that only touch are joined as well. With several curves selected it takes the chain of each.
- Sketch: right-click a model edge ▸ Select chain picks the edges round the face, ready for Convert entities. It also works with a drawing tool on and inside Convert entities, Mirror and the sketch patterns.

### Changed

- Sketch: a double-click selects the same chain, so it follows splines and curves that only touch too.

## [1.1054.0] - 2026-12-28

### Added

- Up and down arrows on every number field, in all panels and windows. The ↑/↓ keys and the mouse wheel over the field being edited do the same; Shift steps ×10, Alt ×0.1. The steps for lengths, angles and counts are in Settings ▸ Units, with the usual ones in a list, and so is what the wheel does.
- Preview in the panel of feature commands. Off shows the part as it was until ✓. Patterns and mirrors can also outline their copies, which follows every change at once; Automatic does so when the copies take long to build. ✓ then builds them first, and a feature that cannot be made keeps its panel open with the reason. The same choice is in Settings ▸ Modelling.
- Any round face or edge gives an axis: cylinders, holes, cones, fillets round a shaft and turned surfaces. It works in patterns, Revolve, Body-Move/Copy, Axis, Plane, Coordinate system, assembly patterns, sections and rotating bodies of a flow study. A sketch line or a reference axis can be clicked in the view as well, and the axis picked for a circular pattern, a body move or a face move is drawn through the part.
- Explode steps can move along a face or an edge picked on the model.

### Changed

- The Axis command takes its type from what is clicked: a round face, a straight or round edge, or two flat faces.
- The copies of a pattern or mirror are tinted while its panel is open.
- Patterns build faster when their copies run into each other: 12 copies that make a slot of a hole take 4 s instead of 23 s. Rows of bosses that stand apart are joined in one step, about six times as fast.

### Fixed

- Patterns, mirrors and Copy body copy the cosmetic threads of holes and shafts, and Move body takes them along, on the model and in drawings.
- A typed number of instances was lost when the part finished rebuilding while it was being typed.
- The axis of a conical face was wrong on a component that had been moved from the assembly's origin.

## [1.1053.0] - 2026-12-27

### Fixed

- The new app icon now shows in the browser tab, the installed web app and the header at once. Browsers and the site's cache kept an icon for up to a week at the same address, so some still showed the old one. Each icon's address now changes whenever the icon does, and the app's offline copy no longer picks up an old file from the site's cache.

## [1.1052.0] - 2026-12-27

### Added

- Vault: Open shows PDFs, pictures and texts in a window, with zoom and page numbers. For files MöbiusCAD cannot show, such as Word or DWG, the window says so and offers the download.
- Vault: Download saves any file, or an older version of it, to your disk. Several files come as one ZIP with their folders.
- Vault: New version… puts a file you changed in another program in as the next version. Adding a file of a name the vault has already offers the same, instead of refusing it.

## [1.1051.0] - 2026-12-27

### Added

- Results of flow, wind tunnel and topology studies are saved with the part or assembly, as those of the other studies were: opened again, they show their numbers and plots without solving. A thermal study cooled by a flow stays up to date too.
- Saved results at the end of the Study tab: when the study was solved, how much of the model file its results take, and Delete results with Undo.
- Settings ▸ Analysis ▸ Save results with the model. Turned off, files hold the studies without their results.

### Changed

- Saved results take about half the room: values nothing shows again are left out, and equal ones are stored once.
- A model with new results counts as unsaved, so closing it asks first.
- The last results found on this computer survive an update of the app unless the solver itself changed.

### Fixed

- Each of several solved flow studies keeps its results and plots. Solving a second one used to drop the first.
- Saving an assembly wrote changed part files without the results of the parts' own studies. They are kept now, also for parts inside a single assembly file.
- Vault: saving a model again with the same results no longer counts as a change, so no needless version is made.
- A new study made after deleting a solved one could show the deleted study's results as out of date.
- A file whose saved results are damaged opens without them and says so. It could not be opened at all before.

## [1.1050.0] - 2026-12-27

### Added

- Cloud vault: a vault on your own server, beside the ones in a folder or in the browser. Vault ▸ Connect a cloud vault… asks for the server's address; you sign in with Cloudflare in the browser, compare a code and allow the device. The desktop app signs in the same way.
- Every device you sign in on sees the same files, and a part checked out on one computer goes on where you left it on another. Two people can work in one cloud vault, with the usual check-outs and roles.
- The vault panel and the Vault explorer show the room used, a file on its way, and a lost connection. Without a connection a save is refused and your change stays open; the app connects again by itself.
- Vault ▸ Copy vault to the cloud… takes a vault along with all its versions and history. Vault ▸ Manage cloud vaults… deletes a vault (it can be put back for 30 days) and signs out other devices.
- The server program is in `server/vault`: one small Node program that keeps plain folders and holds the size limit (5 GB unless you change it). Equal contents count once.

### Fixed

- Flow studies: a field changed right after another keeps the keyboard. It could be lost while the study was drawn again.

## [1.1049.0] - 2026-12-26

### Added

- Patterns and mirrors take a modelled thread, and the copies have its end chamfers too. Several features picked in the tree with Ctrl go into the command together, such as a hole and its thread.

### Fixed

- Modelled threads: Chamfer the thread ends countersinks both sides of a through hole. It came on the picked side only, or cut a ring inside the hole near the other side. The same with a length typed in that reaches the far side, and on shafts.
- Modelled threads up to the end of the cylinder really reach it. They stopped up to a quarter of the pitch short, and a cross hole or slot in the wall could end them early.

## [1.1048.0] - 2026-12-26

### Fixed

- Drawings: a second click on the same point in Alternate position put a copy exactly on the component, where nobody could see it. The command now waits for another place.
- Drawings: a double-click with Projected view placed two views on top of each other.
- Sketches: a centre point arc clicked three times on one point left an arc with no size.

## [1.1047.0] - 2026-12-26

### Changed

- Every command panel asks for one thing at a time: the line under its title says what a click puts in the box that waits. The other boxes say it in their tooltip, or once they are clicked.
- ✓ with something still missing says what, in red in the panel, once. It came as a message in the corner as well, beside a line that said the view shows the result. The same in assemblies and studies.
- The status bar says what a click does in the open command. It went on describing Smart measure.
- Front, Top and Right stand in the view only while a click on one means something to the command, and come up when an end condition or a pattern takes a plane.
- The sketches of a sweep, loft, helix, rib, split line, wrap, projected curve, surface and sheet metal feature are listed under it, as those of an extrude are.
- Mirror asks for its plane first.
- Weldment commands are found by name with Ctrl+K and can have a keyboard shortcut.

### Fixed

- A revolve could not be made in new parts when its axis runs through the profile, such as a ball from a circle, or when it goes both ways from the sketch.
- Extrude, Cut, Revolve and Sweep took a sketch of points when it was the last one, and opened with an error.
- A selected sketch that a command cannot use was dropped without a word. The command says so now.
- Sketch driven and curve driven patterns took the last sketch instead of the selected one.
- Coordinate system started from an upright edge opened with an error.

## [1.1046.0] - 2026-12-25

### Added

- Phones and small tablets: the model takes the window. Tree, Properties and Assistant slide up from a bar at the bottom, one at a time, and a command brings its own panel up and puts it away again.
- Groups of a command's panel fold on their headings, in parts, assemblies, studies and drawings alike, and stay folded.
- Circuit boards have a command bar like parts and assemblies: tools, 2D and 3D, zoom, units and exports with a picture and a name.

### Changed

- Drawings open under the program's own header: File, New, Vault, the document's name, settings and Help stay where they are. Undo, Save and Export sit in the tab row, as in parts.
- One panel pattern everywhere: the same heading, the same arrow, a thin line between groups, and a field's name beside its box.
- Four text sizes and a small print, three roundings, one spacing scale and named colours. A check stops new ones from creeping in.
- On a small screen the commands are one row to swipe, with the tab's name in front as a menu.

### Fixed

- Commands with panels could not be used on a phone: their panel was hidden.
- An opened model file's display buttons were cut off in a phone's header.
- The status bar of a circuit board no longer shows the point last seen in the 3D view.

## [1.1045.0] - 2026-12-25

### Added

- A study shows its steps at the top: Material, Supports, Loads, Solve, Results, with a tick for each one done. A click on a missing step starts it.
- The start page shows recent documents with large pictures.

### Changed

- Every sketch tool has its name. Mirror, Move and Insert are menus that hold the tools used less often.
- The start page takes the whole window: no empty side panels and one Open button.
- Rarely used sections of a study (Accuracy, Fatigue, 3D printed) start folded.
- Placing holes is part of the Hole command now: the panel keeps its title and its Type and Positions tabs while you place them, and one ✓ makes the holes. It took two, and the panel turned into a sketch's.
- Points sketched just before Hole are taken by themselves, and a click on a sketched point takes its sketch. A second sketch was made on top of the first.
- The Hole panel says in one line what to do next and where the holes are, instead of three repeated paragraphs. Front, Top and Right and the orange face leave the view once the holes have a place.
- A hole's position sketch is listed under the hole in the tree, as an extrude's sketch is.
- ✕ while placing holes leaves the whole command, with one question when points were placed.

### Fixed

- A board opened from the start page did not fit its view, and a board now fits again when a panel opens or the window changes size.
- The tutorial and the Assistant stay in sight when they start a part from the start page.
- A selected sketch without points was silently left out by Hole. It says why now.
- Coordinates no longer read −0.

## [1.1044.0] - 2026-12-25

### Added

- Parts without a colour are drawn in their material's colour. Parts with no material get soft tones of their own, so the parts of an assembly tell apart. Files and exports are not changed; Display ▸ Colour parts by material turns it off.
- A light shadow on the ground under a shaded model (Display ▸ Ground shadow).

### Changed

- The bar above the model has five named buttons instead of 18 unnamed ones: Fit, Views, Section, Style and More. Each menu names its rows and shows their keys.
- Hole, Mirror, Rib and the other commands open with a plain line saying what to pick. It turns red only after ✓. A new study does the same until Solve.
- The sketch colour legend folds to one line after the first sketch.
- The status bar keeps the hint, the selection and the units. Model counts, rebuild time and frames per second are in Settings ▸ Performance.
- With automatic decimals, sizes leave out empty zeros: 40 × 9 × 22.5 mm.
- Properties of a STEP file show its size first; the file's header is folded under File details.
- The interface fonts come with the app, so it looks the same on every computer.

## [1.1043.0] - 2026-12-24

### Changed

- Front, Top and Right leave the view once the part has a body. A command that takes a plane brings them back, pointing at their row in the tree shows them, and the eye in the row keeps one on.
- The right panel starts folded to a strip of icons, so the 3D view gets more room. Click an icon to open its page; Ctrl+] folds it again.
- A command says what to click once, under its title, instead of in three places.
- A clicked edge or face shows its size on the model and in one card, no longer in the status bar too.

### Fixed

- In the dark theme the sketch legend names white for fully defined lines, as they are drawn. It said black.
- The status bar over an assembly no longer shows the numbers of the part opened before.
- A command's tooltip goes away when the command is clicked. It came back over the view.
- A right-click menu opens over the messages at the bottom right, which covered its last rows.

## [1.1042.0] - 2026-12-24

### Fixed

- A click on a face or an edge of a part covered the top of the view with the code of the icons (since 1.1036.0). The selection path shows its pictures again, in parts and in assemblies.
- The sign of a plugin's feature in the tree is always shown as text, so an opened part file cannot put page code there.

## [1.1041.0] - 2026-12-24

### Added

- Plane in parts takes up to three references, as in assemblies: midway between two faces, through three corners or an edge and a corner, parallel through a point, perpendicular to an edge, tangent to a cylinder, on a round edge. Before, it knew only a distance and an angle.
- An arrow drags a plane's distance, in the panel or with the plane selected, and Number of planes makes several at equal steps.
- Planes show their names when they are selected, under the pointer in the tree or while a command picks a plane.
- Drag a corner of the selected plane to resize it. Size to the model in its menu puts it back. In assemblies too.
- Ctrl+drag a plane in an assembly to pull an offset copy off it, as in parts.

### Changed

- The part tree lists Front, Top, Right, in the same order as the assembly tree.

## [1.1040.0] - 2026-12-24

### Added

- Sketch tools draw by press, drag and release as well as by clicks: lines, rectangles, circles, polygons, slots, arcs and ellipses. A dragged line stands alone; clicks still draw a chain.
- Mirror, Dynamic mirror, sketch patterns, Move, Rotate, Scale and Stretch in sketches start with nothing selected: the panel shows what is picked, plain clicks add an item or take it back, and Enter goes on. Selecting first works as before.
- Dimension takes the one or two items selected before it: the dimension follows the cursor at once.
- Ctrl+drag on a component in an assembly drops a copy of it (of all the selected ones when it is one of them).
- Ctrl+click and Shift+click pick several features in the tree; the right-click menu suppresses them, puts them in a folder or deletes them, and Delete works too. Each is one undo step.
- Right-click an edge: Select tangency and Select loop, for Fillet, Chamfer and the like.
- A number typed right after a command opens goes into its first value: edge, Fillet, 4, Enter. A first click in a value field selects the whole value.
- Ctrl+drag a plane makes a plane offset from it.
- Two slow clicks on a feature's name in the tree rename it; a double-click still edits it.
- Mirror takes a plane selected in the tree before it.

### Changed

- The middle button rotates the view, as in other CAD apps; with Ctrl it pans and with Shift it zooms. The right button still pans. Settings ▸ Mouse ▸ Middle drag brings the old panning back.
- Ctrl+B in a sketch keeps it and leaves it.

### Fixed

- Enter in the panel of a sketch pattern, Move, Rotate or Scale applies it; it closed the whole sketch before.
- ✕ leaves a new sketch with nothing drawn in it without asking about changes, and no empty sketch stays in the tree.
- Esc in a changed sketch says how to leave it once, not at every press.
- The status bar no longer talks about measuring while a sketch is open.

## [1.1039.0] - 2026-12-24

### Added

- Planes in assemblies. Front, Top, Right and the Origin stand at the top of the assembly tree. A click on a plane shows it in the view with its name, and its eye keeps it there.
- Plane on the Assembly tab makes reference planes from up to three faces, edges, vertices, cylinders or other planes: at a distance, at an angle, midway, parallel, perpendicular, tangent or through what you pick. The plane shows while you set it up, the arrow drags the distance, and several planes at equal steps are one command.
- A plane moves with the component it stands on. Mates, mirrors, patterns and other planes take it with a click on its row in the tree or on the plane in the view, and follow when it changes.
- The ▸ before a component lists its own Front, Top and Right planes, its origin and its reference planes, to mate to or build on.
- Right-click a plane for Normal to, Offset plane, Section view here and New part on this plane. F2 renames it, a double-click edits it, and Delete says which mates go with it.

### Changed

- Mirror components takes the assembly's own Front, Top or Right plane, no longer the origin planes of the first component.
- The assembly tree works from the keyboard: arrows walk the rows, Enter selects, ← and → fold a component.

## [1.1038.0] - 2026-12-24

### Added

- Pick first, then press the command, in sketches: click a face or an edge of the model with Select (Ctrl adds more), then Convert entities copies it at once, or Intersection curve cuts it. The panel lists what is picked, each with ×, and Esc drops it. The old order, command first, works as before.
- Offset, Fillet and Chamfer in sketches use what is selected too: Offset takes the selected curve, Fillet and Chamfer the selected corners or the lines that meet there. Several corners are one undo step.

### Fixed

- A click on a face in a sketch picks that face. Before, Select took no faces, and in a part edited in its assembly an edge hidden behind the face, or one several pixels away, took the click instead.
- Convert entities makes one curve where two edges of a picked face land on the same place, not two on top of each other.

## [1.1037.0] - 2026-12-24

### Fixed

- Parts drawn before 1.1029.0 also lose the seams between flush faces when their own sketches rest on edges beside a seam, or when another part of the assembly follows one of those edges. Before, such a part kept all its seams. Its features stay exactly as they were, and features added later see one face.
- An assembly joins the flush faces of its older parts when it opens, without opening each part.

## [1.1036.0] - 2026-12-24

### Changed

- New 3D icons all over the app: command bars, menus, trees, side tabs, panels, the view bar, the start screen, Settings, the vault, drawings, simulation, motion studies and the menus of the Linux app. Each is a small shaded solid with the same view, light and colours as the file icons of parts and assemblies.
- The colours say what a command does: cyan is the geometry you make, steel is what is already there, amber is the action, red takes something away, green holds or confirms, violet is a load or a surface.
- Icons on the command bars are 24 px (16 before) and 18 px in menus and trees. A command that is off is grey.
- Tree rows, mates, studies and motion tracks have pictures in place of typed signs. The three standard planes each show which one they are.

## [1.1035.0] - 2026-12-24

### Added

- Select other…: right-click a face or an edge to pick one hidden behind it, as in other CAD apps. The list shows every face and edge under the cursor, front to back, and the row you point at lights up through the model. It works while measuring, inside commands (Fillet, Shell, Sketch, Convert entities and the rest), in assemblies, in the Mate panel and other assembly commands that pick in the view, on the parts around a part edited in context, and on STEP files.
- Alt+click for the face behind works inside part commands too; again at the same spot it takes the next one instead.
- A right-click while an assembly command picks in the view offers OK and Cancel, as in parts.
- A click on a component in an assembly, in the view or the tree, brings up a small toolbar beside it, as in other CAD apps: Open first, then Edit in context, hide, transparency, suppress, fix, View mates and colour. The right-click menu has the same icons on top and is shorter for it.
- Open works on sub-assemblies too. For a part inside a sub-assembly, the arrow beside Open lists the part and the sub-assemblies around it.
- Assemblies show the colours given to a part's bodies, features and faces, also in sub-assemblies, patterns, mirrored parts and lightweight assemblies. A component's own colour covers them; Reset colour brings them back.
- Installed Linux app: every file format the app works with has its own icon now, not only parts, assemblies and drawings: STEP, STL, IGES, BREP, OBJ, 3MF, glTF, SLDPRT, SLDASM, Gerber, drill files, DXF, DWG and VTU, each with its name on a band, and the app's simulation results, plugins and sketch blocks. In small sizes the band is left out.
- Installed Linux app: the file manager offers MöbiusCAD for all the formats it opens (OBJ, 3MF, glTF, SLDPRT, SLDASM, Gerber, drill files, VTU, simulation results and plugins too).

### Changed

- Open part, Edit in context and New part open the part in its own document tab; the assembly stays in its tab. Several parts and sub-assemblies of one assembly can be open together. Showing the assembly takes in the changes as one undo step, and the part stays open.
- Embed in the assembly is now Make virtual (store in assembly), as in other CAD apps, and sits with Link to file and Update links under Part file in the right-click menu; the tree marks such a component “virtual”. Keep in its own file turns it back.
- What the assembly changes in a part (its material, an undo, a newer file) shows in the part's tab.
- Closing a part or sub-assembly opened from an assembly asks nothing: the assembly keeps the changes, and saving it writes them to the files.
- Edit in context shows the assembly as it is now each time the part's tab is opened.
- Save all writes an assembly before its parts, so files the assembly wrote are not written twice.

### Fixed

- A component made virtual stays in the assembly. Before, the next Save wrote it to a file and linked it again.
- A STEP file opened together with a part or drawing gets its tab. Before, only the part opened.
- The first items of a long component menu, Open part among them, were hidden under the header.
- An assembly no longer reports a sub-assembly as changed in its file when only the parts' fingerprints inside it moved on.
- The tab on screen scrolls into sight when many documents are open, and screen readers hear which tabs have unsaved changes.
- A colour picked for a face, feature or body is drawn as picked. It was too pale before, and the rest of the part turned paler with it.

## [1.1034.0] - 2026-12-23

### Fixed

- Shared vault: two people checking out the same file at the same moment could both be told they had it, when the earlier lock record reached the folder only after the other person had read the locks back. A check-out now reads the locks again a moment later, and the one that lost takes its claim back, so it is not listed as a conflict.

## [1.1033.0] - 2026-12-23

### Fixed

- Assistant: you can type a request before a provider is set up. The box was switched off without saying so. Send now keeps the text, says beside the box what is missing and offers the set-up; the text is still there afterwards.
- Assistant: the cursor stays where it was when the panel redraws while you type. It jumped to the start of the text.

## [1.1032.0] - 2026-12-23

### Fixed

- Insert component offers every document open in another tab: parts, STEP, IGES and BREP files, and assemblies (as sub-assemblies). Before, only open parts were listed; with a STEP file open, nothing but a file from disk was offered. An open document that cannot go in stays in the list and says why.
- Linux app: a file picked in Insert component is inserted. Before, the dialog closed and nothing happened, since the browser engine dropped its answer.
- Replace component and Insert body offer the open documents too.
- A replaced component gets the next free number, so two components no longer share one name.
- Commands that read a file (Insert component, Insert body, DXF, pictures, tables, blocks, Gerber) use one file dialog. In the Linux app it names the file types.

## [1.1031.0] - 2026-12-23

### Fixed

- Edit in context: the centre of a hole in another part is caught while sketching. Only its rim was within reach before, so a point placed at the centre stayed loose. It works with every drawing tool, Dimension, quick snaps, the Hole command and 3D sketch points, on a turned view as well as straight on, and also when the edited part hides the hole. The sketch follows when the other part moves.
- The centre of a hole tilted to the sketch plane is caught as well, and so are the ends of tilted arcs and other curved edges. The point is held to that centre and follows it when the hole moves or its tilt changes.
- On a turned view the snaps look at where a vertex, midpoint or centre really is on screen. The ring shows where the point lands on the sketch plane, and a dashed line joins the two.
- A click on an edge of another part picks that edge and lights it up where it is, instead of a copy on the edited part. The nearest edge on screen wins, and the panel names it ("Edge of Fan").
- A loose sketch point dragged onto a vertex, midpoint or hole centre of the model is held there, of the edited part too.
- The Point tool on a hole centre or on the end of a line makes a point there. Before, nothing appeared, so the Hole command got no position.

### Added

- The message line says what a click would take and on which part, for example "Centre point · Fan".

## [1.1030.0] - 2026-12-23

### Added

- Component colour… for several picked components at once, as one undo step; Reset colour takes them all back.

### Fixed

- Component colour…, Face colour… and Feature colour… did nothing in the installed Linux app: its engine opens the colour window only for a field that is on the page and laid out. They open it now, and the colour picked is kept.
- A colour set in Properties for a component of an assembly, or for a part, is saved in the document. Before, it was gone at the next change. Reset look takes a component's colour off again.
- An assembly opened lightweight, or shown while it still builds, draws components in their own colours.

## [1.1029.0] - 2026-12-23

### Fixed

- Merge result joins faces that end up flush: a boss level with the body leaves one face per side with no seam between them, where before the two looked like separate bodies. This covers extrudes, cuts, revolves, sweeps, lofts and ribs, and the copies made by mirrors and patterns.
- Seams left on the body's own faces where a feature runs into it (a wall drawn through its base) go as well. Split lines stay.

### Changed

- Parts made in earlier versions join their flush faces when they are opened. Fillets, sketches, mates, in-context references and drawing annotations follow to the joined faces. A part keeps its seams when something is attached to one: a parting line, a load or a colour on one of the two faces, a mate or a dimension on the seam.

## [1.1028.0] - 2026-12-23

### Added

- Installed Linux app: part, assembly and drawing files have their own icons in the file manager, the desktop and file dialogs. A part is a bracket, an assembly the same bracket with a pin on a plate, a drawing a white sheet with views; small sizes are drawn simpler so the three stay easy to tell apart.

## [1.1027.0] - 2026-12-23

### Changed

- Desktop app: the almost empty row under the menu bar is gone, so the model gets that height. Its buttons (left panel, Vault, Display, Assistant, right panel) sit in the row of tabs under the commands; the file name stays in the window title and the document tab. The browser version keeps its header.
- Desktop app: an opened STEP, IGES or mesh file has its display styles, projection and views in the bar over the model, as parts and assemblies do.
- Desktop app: View menu ▸ Assistant (Ctrl+I).
- In a narrow window the command tab in use scrolls into view.

## [1.1026.0] - 2026-12-23

### Added

- Installed Linux app: every command in the File, Edit, View, Vault and Help menus has an icon, the same one the menus in the browser show. The icons take the text colour of the system theme, so they read on light and dark themes.
- Front, Back, Left, Right, Top and Bottom each have their own icon, a cube with that face filled, in the installed app's View menu, the views menu and a drawing's Model view menu.

## [1.1025.0] - 2026-12-23

### Fixed

- SLDPRT / SLDASM catalogue fasteners (screws and nuts with modelled threads) open. The reader had the two helical thread records, curve and surface, the wrong way round for these files and did not know one of them, so every such screw and nut read as empty. A NIST box assembly now opens with all 36 parts instead of 4, its 32 screws and nuts as valid solids.

## [1.1024.0] - 2026-12-23

### Added

- Installed Linux app tests: the rest of the list now runs too (`tests/desktop/more.mjs` for a file changed by another program, saving an assembly into a folder, editing its part, drawings, Pack and Go, drops from a file manager, a 109 MB STEP and opening the app's files in the browser; `tests/desktop/long.mjs` for 30 minutes of work), and the list says which runner covers each row.

### Fixed

- Saving a part, assembly or drawing in place no longer writes over changes another program made to the file meanwhile without a word: the app asks whether to replace the file or save it under another name.
- Opening a second model file renamed the tab of the model shown before it.
- Several models, parts or drawings opened together (picked, given on the command line or in a dropped folder) open each in its own tab; before, only the first opened. A text file beside them no longer counts as a board's drill file unless its content says so.
- A file dropped on a drawing sheet or a side panel opens, as on the 3D view.
- The window title names the drawing on screen.

## [1.1023.0] - 2026-12-23

### Fixed

- Plasticity in assemblies with round joints: a post bonded on a plate, studied with plasticity, stalled on its third pass and ended with only a quarter of the load and a message that the part gave way (97 minutes for a small model). The yield test was also made at integration points that lie outside the part on faces between cut cells; these points now lie inside the part, as in the cells themselves. The case now reaches its full load in 7 minutes and matches CalculiX within 1.1 %.
- Static studies stopped one pass early when the strain energy settled before the displacements did: a heated joint of steel and aluminium stopped after two passes with its largest displacement 2.5 % off. A study now stops early only when the strain energy and the largest displacement both change by less than the set value (now 1.2 % off on that joint).

### Added

- Verification of assembly analysis (docs/verification-manual.md VM-S41 to VM-S46): the bonded joints checked against CalculiX at the app's own three passes, a rigid component, large deflection and plasticity of bonded assemblies against CalculiX, and buckling of a column made of two bodies against the exact formula. Test list `tests/assembly-analysis-tests.md` in the project files.

## [1.1022.0] - 2026-12-23

### Added

- Opens STEP files whose shape is stored only as facets (AP242 tessellated geometry, such as lightweight exports). Before, such a file opened empty without a word; a file with no shape at all now says so.
- Opens glTF files (.glb, .gltf) as meshes, so a model exported as GLB can be opened again.
- Import and export test list (docs/import-export-tests.md) and its runner: STEP, IGES, BREP, SLDPRT and SLDASM from other people (the NIST MBE PMI models and the CAx-IF files) are checked against OpenCASCADE's own values, and every export is read back by another program (OpenCASCADE, trimesh, ezdxf, LibreDWG, Pillow, pdfinfo).

### Fixed

- Volume and area of parts with spline faces: the quick integration read threaded bolts' area up to 0.27 % large and B-spline nuts' volume 7e-5 off. The volume is now checked to 1e-7 and spline faces take the adaptive area.
- Opening a STEP file with threaded bolts (CAx-IF dm1) took 160 s before its exact values came: 2 s now.
- Surfaces and supplemental geometry in a STEP file (open shells, datum discs in NIST AP242 files) no longer count a volume: one NIST part read 6 % heavy.
- A solid whose display mesh had small gaps kept the mesh's approximate volume instead of the exact one.
- A STEP file with AP242 edition 3 PMI that the reader gave up on (NIST STC 07) now opens: the full geometry kernel reads and shows it.
- SLDPRT: a fillet that runs all the way round a boss lost its area on its surface's join, so a NIST part read 9 % light; it is now 4.7 % light, and faces that still cannot be rebuilt exactly are named in a warning.
- SLDASM: parts that cannot be read are named in a warning instead of being left out silently.
- GLB export is now in metres, as glTF asks: web and AR viewers showed models 1000 times too big.

## [1.1021.0] - 2026-12-23

### Fixed

- Long sessions no longer fill the memory. Every undo step kept its own copy of the whole document, so a part made from a STEP file (whose body sits in the document) or an assembly of such parts grew by the size of that body with every edit: a part with a 4 MB body took 900 MB after 200 edits. Undo steps of parts, assemblies and drawings now share one copy of long unchanged text, and the same part stays at its opening size.
- Renaming a feature and undoing the rename no longer rebuild the model. On a part made from a STEP file a rename took about 8 s; it now takes well under a second, and a rebuild that makes the same body no longer meshes it again.

### Added

- Test list for long work on big projects (`docs/long-work-tests.md`) and its hands-on runner `tests/human/longwork.mjs`: hundreds of edits, undo and redo of all of them, assemblies of 500 and 2000 parts, several open documents and repeated open and close, with the memory measured as it goes.

## [1.1020.0] - 2026-12-23

### Added

- A test list for the installed Linux app (`docs/desktop-tests.md`, about 120 checks on the package, start-up, window, menus, files, offline use, storage, native solvers, app areas and upgrades) and runners in `tests/desktop/` that drive the installed .deb with real input.

### Fixed

- Desktop app: a failed save from the native file dialogs (read-only folder, full disk) said "Could not save: undefined". It now says what went wrong.
- Desktop app: a file given on the command line that is gone or cannot be read now says so instead of opening nothing.
- Desktop app: several model files given on the command line or dropped together open one after another, each in its own tab (only the last one opened before).
- Desktop app: "Saved …" no longer shows while the native save dialog for an export is still open; it shows once the file is written.
- The tip about the board's Gerber files no longer stays over an assembly opened after the board.

## [1.1019.0] - 2026-12-23

### Fixed

- The list of unsaved work on the start screen named an unsaved drawing like its part ("Recover Part1" twice): an assembly or drawing that has no file yet now shows its kind's extension ("Recover Part1.mcaddrw").

## [1.1018.0] - 2026-12-23

### Fixed

- Drawings keep their dimensions and other annotations when the model is changed a lot. Before, an annotation knew its model edge only by the names of the two faces that meet there. Drawing a sketch again or deleting and remaking a hole gives those faces new names, so the annotation was left hanging with a "?". Now each annotation also remembers the edge itself: whether it is a line or a circle, its direction, centre and radius. When the old names are gone, it takes the nearest edge of the same kind. That edge must be clearly the nearest one; when two are about as near, nothing is guessed and the annotation stays hanging. A message says how many annotations found their edges again. This is not an undo step, and a saved drawing stays saved.
- In a shared vault, two people adding the same new file within the same millisecond could both get a record for it. The earlier one now always keeps the file.

## [1.1017.0] - 2026-12-23

### Added

- Unsaved assemblies and drawings are kept for recovery, like parts: after a crash, a reload or a closed window the start screen lists them under "Unsaved work from an earlier session", and Recover opens them as unsaved (a drawing of a STEP file is not kept: its model is too big for the browser's store).
- When the browser has no room left to keep unsaved work, the app says so once per document, so it can be saved to a file in time.

### Fixed

- Closing or reloading the window asked about unsaved work only for a part that was on screen: an unsaved assembly, drawing or a document in another tab could be lost without a question. Now every unsaved document asks and is kept for recovery.
- A recovered part showed as saved, so closing it again lost the work.
- A save that fails (disk full, no permission, the file changed by another program) now says so in plain words, says the file on disk was not changed, offers Save as… and drops the half-written copy. Before, the browser's own technical message was shown. In the desktop app a failed write no longer leaves a `.mc-saving` file beside the document, and a write is on disk before it replaces the old file.
- A drawing now saves into a file chosen in the save dialog and then in place, like parts and assemblies, instead of downloading a new copy on every save.
- Damaged files: a file cut short says "The file is damaged or incomplete."; a changed byte inside is caught by the file's checksums; a broken document, a file with offsets past its end or with an unknown compression now give one plain message instead of a JSON or range error. Parts saved without a schema number open again.

## [1.1016.0] - 2026-12-23

### Fixed

- Vault shared by two people: Get latest on a file someone else has checked out no longer overwrites their unsaved work in the vault folder. It now says who holds it, and Get latest for several files skips those files.
- Vault shared by two people: when both add a file with the same name at the same moment, only one record is kept, and the other person is told it is already in the vault.
- Checking in a document that did not change no longer makes a new version, even though saving it again gives it new time stamps.

### Changed

- A shared vault reads the files list again when you come back to its window, so another person's check-out or check-in shows at once.
- When Check out is unavailable, the Vault menu says who has the file checked out.

## [1.1015.0] - 2026-12-22

### Added

- Topology optimisation for parts milled from several sides. In the Lighten section the tool direction is now three boxes, X, Y and Z: tick two or three and the result keeps material only where no cutter takes it. Make a part then gives one pocket sketch and one through cut per axis (Pockets X, Lighten X, and so on). An angle bracket can have its flat leg cut from above and its upright leg from the side.

### Fixed

- Milling: the optimiser no longer plans to cut along a column that passes through a face kept solid, a support or a load. Before, such material came back when the part was made, so the part kept more than the study said.

## [1.1014.0] - 2026-12-22

### Changed

- Every menu item now has an icon, as the command bar buttons do: the File, New, Vault and views menus, every ▾ menu of the drawing command bar (Section, Detail, Model view, Break, Alignment, Export and the Annotation menus), the right-click menus on the model, in the Features and Assembly trees, on drawing sheets and vault files, and the motion study key menus. Icons follow the item's meaning in English and in Russian. Hands-on check `tests/human/menuicons.mjs` (MI-1..8).

## [1.1013.0] - 2026-12-22

### Changed

- New app icon: a Möbius ribbon, half polished metal and half blue wireframe, on a dark rounded tile. It replaces the old icon everywhere: the browser tab, the installed web app, the logo in the header and in Help ▸ About, and the desktop app's window and menu entry.

## [1.1012.0] - 2026-12-22

### Fixed

- Convert entities no longer seems to pick the wrong face when the face lies off the sketch plane. The curves of a face are copied onto the sketch plane, so a face in front of a sketch on a plate further back used to light up on that plate, at the spot where its curves would land. Now the face under the pointer lights up where it is on the model, and its landing place on the sketch plane is dashed; once picked, the face stays lit on the model beside its green curves on the sketch plane. In-context faces of other parts are also weighed against the part's own faces by their true distance from the eye.

## [1.1011.0] - 2026-12-22

### Added

- Topology optimisation for milled parts. In the Lighten section, Made by = Milling asks for the tool direction (X, Y or Z) and the cutter diameter. The result is then the same all along that direction, and Make a part cuts pockets straight through the original part: one sketch of lines and arcs, inside corners rounded to the cutter's radius, faces with supports, loads and Keep solid left whole. A large cutter keeps more material than asked for; the message after Make a part says how much.
- A topology study that is not ready says what to add (a material, a support, a load) under Results, and a stale one says why Make a part is off.

### Changed

- After Make a part the Simulation tab opens on the new part's check study.
- Keep solid explains that faces with a support or a load stay anyway.
- The results texts no longer repeat "part"; the threshold note reads "Shown: n % of the volume".

### Fixed

- A force of 0 N is refused before a topology solve instead of giving an empty answer.
- A value typed into a load's field was lost when the next field was clicked with the mouse, and the panel's ✓ needed two clicks after typing.
- "Show the shape" was left in English in the Russian interface.

## [1.1010.0] - 2026-12-21

### Added

- Topology optimisation keeps fastener holes. Round holes on held, loaded and Keep solid faces stay untouched: a ring of material half the hole's radius wide (at least one cell) is kept around each, and Make a part leaves their walls exact. The Lighten section names round holes that are not marked yet and offers Keep them all, which adds one Keep solid item with every such hole.
- A set of nine test parts for Lighten (piston connecting rod, crane beam, jib, angle bracket, lug, lever, mount, bridge, post), each built, lightened, made into a part and checked through the interface (`tests/human/topology2.mjs`).

### Changed

- Topology optimisation now brings its answer to "solid or empty" before it reports the stiffness, so the stated stiffness fits the part that Make a part gives. Before, thin half-empty members counted as material in the study and were lost or thinned in the made part: on a connecting rod the made shape was 4.2 times softer than the whole part where the study said 2.1; now the study says 1.6 and the shape gives 1.8. A study takes up to 200 steps (150 before).
- The shown and made shape holds the share of material the study kept (the threshold is matched to the kept volume).
- Make a part leaves one body: only the largest piece of the common volume stays.

### Fixed

- The lightened shape of one part was shown on another part whose study had the same id.
- A part of several bodies is refused with a reason instead of being lightened as one.
## [1.1009.0] - 2026-12-21

### Fixed

- In-context sketches follow faces of parts inside sub-assemblies at any depth (up to the 8 levels an assembly flattens), and parts that are themselves inside a sub-assembly now follow the faces and edges they were drawn on. Before, only parts at the top level were kept up to date.
- Converted edges of a part inside a sub-assembly are now followed when that part moves or changes.
- A face that gives no usable plane (a broken or zero normal) no longer passes a broken plane to the modeller: the reference counts as out of context in the assembly and only that part's feature fails ("The face this sketch stands on in the assembly gives no usable plane."); the rest builds.
- Inserting an assembly that holds the open assembly through other files (A in B in A) is refused, not only an assembly inside itself.

### Added

- Test list R-C (in-context references through sub-assemblies, removed and suppressed parts, pattern instances that go, references both ways, 12 levels of nesting) in project files tests/references-tests.md, unit tests tests/unit/ctxNested.test.ts.

## [1.1008.0] - 2026-12-21

### Added

- Mates find their faces again after a part changes. Each mate reference now remembers where its face, edge or point was and what it was (plane, axis with its radius, point). When a part is edited so that a mated face gets a new name (a sketch deleted and drawn again, a feature remade), the assembly looks for the face of the same kind nearest where it was, takes it and says so: "Mates found their faces again: …". A guess is taken only when one face fits clearly; otherwise the mate stays red as before. Several mates on one face all follow it.
- Reference stress tests: 24 parts from 8 templates (brackets, flanges, housings, shafts with holes, fillets, chamfers, patterns, shells) with every size changed up and down, every sketch drawn again and every feature suppressed and back, and assemblies whose mates sit on faces, edges and axes of other parts. Test list in project files tests/references-tests.md, hands-on tests/human/references.mjs.

### Fixed

- Holes and fillets placed on the flat end faces of a revolve kept their faces when the revolve's sketch changed size (new parts name those faces by the sketch line they come from).
- A fillet or chamfer that OpenCASCADE returned as a broken body (no volume) after a size change is now reported as failed instead of being kept.
- A profile line with no face of its own in a sweep or extrude no longer left later features without names to follow.

## [1.1007.0] - 2026-12-17

### Added

- Linkage from a path: slider-crank. A new Mechanism choice in the window (Four-bar or Slider-crank) searches for slider-crank mechanisms instead: a crank, a connecting rod and a block sliding on a straight line, whose slope and offset from the crank pivot are found with the bars. The results give the slider offset and stroke in place of the rocker; the Limits section drops the rocker pivot, which a slider-crank has not. Crank timing works as for a four-bar; coupler angles need at least three set points. Make assembly builds ground with a rail, crank, connecting rod and slider, with hinge mates, the slider held on the rail, a motor on the crank and the motion study tracing the coupler point. Requirements and pass numbers in docs/FRS-linkage.md (LS4).

## [1.1006.0] - 2026-12-17

### Added

- Topology study ▸ Make a part: the shape a topology study found opens as a new part document. It holds the part's own features, the shape as an inserted body (Kept shape) and a Lighten feature that keeps only the material inside it, so the part's faces, holes and kept faces stay exact. The new part comes with a static study ("… check") that has the same supports and loads, so Solve tells at once how far it bends and how stressed it is. When the shape at the chosen threshold falls into pieces, the largest piece is used. The shape's surface is faceted: model the finished design over it.

## [1.1005.0] - 2026-12-17

### Added

- Linkage from a path: crank timing and coupler angles. Tick Crank timing to give the crank angle at each point (evenly spread to start): the linkage found reaches each point at that crank angle, for a mechanism that must be at a place at a given moment. Tick Coupler angle to give the angle the coupler must have at some points (blank = any): the linkage found also turns the coupler that way there (motion generation, for a gripper or a tool that must face a given way). The results say how far each linkage is off at the crank angles and at the coupler angles, and Make assembly adds a tool slot on the coupler at the angle found. A note says when no four-bar meets the points at those angles closely.
## [1.1004.0] - 2026-12-16

### Added

- Topology study (lighten a part): Simulation ▸ Topology study finds where material can go while the part stays stiff. Hold the part and load it as in a static study (fixed, sliding or held in chosen directions; forces and pressures), mark faces that must stay as they are with Keep solid (bolt holes, mounting faces), type the share of the volume to keep (10 to 90 %, 40 % to start) and pick a grid (coarse, medium or fine). Solve fills the part with small cubes and takes material away step by step where it carries little load (SIMP with a density filter; the same compliance as an independent reference solver to 0.01 % on the test beams in docs/FRS-topology.md). The result is drawn as a smooth shape inside the see-through part, with a threshold slider in the legend; the Study tab gives the share kept, the mass before and after, how stiff the result is against the whole part for these loads, the steps taken and the grid. A changed model or set-up marks the result out of date. Stop ends a solve. Parts only for now; a shape becomes a part in the next release.

## [1.1003.0] - 2026-12-16

### Fixed

- Edit in context: the assembly around the part now follows the display style buttons (Shaded with edges, Shaded, Wireframe, Hidden lines removed, X-ray) and the section view, which left it a see-through grey whatever was chosen. Under Return to assembly a new choice says how the assembly is drawn: See-through (as before), Solid or Off; it is kept for the next time. With Off, or where a section cuts it away, its faces and edges can no longer be picked for sketches or converted.

## [1.1002.0] - 2026-12-16

### Added

- Linkage from a path, limits: a new Limits section in the window fixes the crank pivot or the rocker pivot at a typed place, keeps both pivots inside a region (drawn on the canvas) and sets the longest and the shortest bar. A limit switched off keeps its values. With limits on, the search tries more linkages, and the results table gets a Limits column that says Kept or names what a result misses when none keeps them all. Limits that cannot all hold (the shortest bar longer than the longest, pivots outside their region, pivots farther apart than the longest bar) are named under the section and keep Find off; a word typed as a limit is refused in its field.
- Linkage from a path, points from a sketch: with a part open, Choose a shape also lists its sketches; choosing one spreads the number of points you set evenly along its curves, in the sketch's own axes (a closed outline gives a closed path).

### Fixed

- Linkage from a path says "One linkage found." instead of "1 linkages found."

## [1.1001.0] - 2026-12-16

### Added

- Linkage from a path (New ▾ ▸ Linkage from a path…, also in the File menu): type or click the points a coupler point should pass through (or start from a preset: oval, D-shaped step, straight line, arc), say whether the path is closed, and Find searches for four-bar linkages that follow it. The results come as a table, best first, with how far each is off at the points and along the path, its smallest transmission angle and its longest bar; a linkage with a poor angle (under 30°) or that will not turn fully is marked. The chosen one is drawn over the path and turns with the crank slider or Play. Make assembly builds it: ground, crank, coupler and rocker parts, hinge mates, a motor on the crank and a motion study "Crank turn" that traces the coupler point. A word typed as a coordinate is refused in its field. Help topic "Linkage from a path". Requirements and pass numbers in docs/FRS-linkage.md (LS1; path from a sketch, fixed pivots, timing and slider-crank are the next slices).

## [1.1000.0] - 2026-12-16

### Changed

- Drawings: the view commands now sit on the View Layout tab of the command bar with icons, as in other CAD apps: Broken-out section, Break (vertical or horizontal), Crop, Alternate position, Alignment (Break alignment, Default alignment) and Delete view. Space dimensions moved to the Annotation tab. They work on the selected view; with no view selected, or on a view they do not fit, they are greyed and their tooltip and a click say why. The side panel keeps only the view's state: Cropped and the number of breaks, each with a button to remove them, and the broken-out section's depth.
- Command tooltips of greyed commands always end with the reason, in the shown language.

## [1.999.0] - 2026-12-16

### Added

- Part from a drawing reads motors and connectors: the table has two new kinds of row. Boss = a round or square stub standing out of the top or bottom face (a motor shaft, a pilot ring, a post, a peg), with its diameter, height and centres. Pin grid = rows and columns of pins with their size, length, counts, pitch and the first pin's place (a header, a terminal block, a jack's legs). Both can be added by hand from Add a row, have On the bottom and Square boxes, and build as extrusions with their sizes as variables. A boss the drawing gives no place for stands in the middle of its face, and a pin grid with no first pin is centred (several grids spread across the width, each kept wholly on the part: a two-row grid as wide as the body is centred), all marked Inferred. A threaded panel bushing (M6, M8) is read as a boss of the thread size. A terminal block drawn for a whole family (2 to 24 places) gets its length from the places typed: places × pitch, inferred. Typing a grid's pitch, count or pin size places its inferred first pin again, so the grid stays on the part.

### Fixed

- The Assistant asks once more when the provider's answer comes back cut off (not JSON), as it already did for an empty answer.
- A hole, boss or pin centre that lies off the part is named in the table ("6, -8.8 lies off the part"), where before the build failed without saying which row.

## [1.998.0] - 2026-12-16

### Changed

- Large deflection and Plasticity solve about three times faster on a 4-core computer. The material at each point is worked out once per Newton step instead of for every inner iteration, and the work at the points is shared between all cores, with the same results to every digit. A plastic bracket with 11 load steps went from 163 s to 43 s; each Newton step now costs about 1.2 times a linear solve of the same model.
- Checked against CalculiX: a plate with a hole pulled past yield gives the same end displacement along the load curve within 0.05 % and the same plastic zone within 2 %.

## [1.997.0] - 2026-12-16

### Added

- Large deflection and Plasticity now work on assemblies and on parts with several bodies or materials, as long as the bodies are joined as bonded. Each body flows at the yield strength of its own material, so a weaker part yields first while a stronger one stays elastic; the Plasticity note says so for assemblies. Checked by hand: two steels end to end in one bar give the yield and stretch of each within the expected bound, and a cantilever made of two bonded bodies bends exactly as the same cantilever in one piece. Rigid components and sliding or glued connections are refused with a message that says what to change, and a component whose material has no yield strength is named.

## [1.996.0] - 2026-12-16

### Added

- Studies with Large deflection or Plasticity keep the results at each load step. A slider under the colour scale steps through the loading (Play runs it), and the plot, deformed shape and labels follow the shown step; reactions and the passes table stay at full load, and a note says so. A new section Over the load draws the largest displacement against the share of the load, says at about what share yield starts, and saves the displacement, stress and plastic strain at each step as a CSV file. The report shows the same chart and line.

## [1.995.0] - 2026-12-16

### Added

- Static studies of parts have a Plasticity switch under Accuracy. Past its yield strength the material flows (von Mises yield, with a slope past yield you can type; 0 keeps the stress at yield), so stresses stop near yield and a part that is loaded too far gives way: the results say what share of the material yielded and the largest plastic strain, or at what share of the load the part gave way. It works with Large deflection on or off. Checked by hand: a bar pulled past yield within 0.1 %, a thick tube under pressure yields first and collapses within 0.2 % of the textbook values, and a beam bent to collapse carries 1.5 × its first-yield moment within 0.01 %. The material needs a yield strength; parts with several bodies or materials, assemblies, contact, temperature loads, 3D printed sections and inertia relief are refused with a message.

## [1.994.0] - 2026-12-15

### Added

- Static studies of parts have a Large deflection switch under Accuracy. With it on, the load is put on in steps and the part's shape is followed as it bends and turns, so a slender part that moves a lot no longer reads too much deflection (a bar bent sideways to half its length moves 22 % less than the plain solve says, matching the elastica within 1 %). The support reactions balance the load on the bent shape, and the deformed picture is drawn at true size. The material stays elastic. The results say how many steps it took, or how much of the load was reached when a step would not settle. Not yet for assemblies, bodies of several materials, contact, temperature loads, 3D printed sections or inertia relief: those are refused with a message.

## [1.993.0] - 2026-12-15

### Added

- Deform has a Freeform type: pick a four-sided face and its control points appear on it as a grid (3 to 9 points each way, 5 × 5 to start). Click a point, then drag its arrow or type how far it moves along the normal or along X, Y and Z; the face follows smoothly through the moved points. Border points stay so the face's edges do not move, and Edges can also keep the faces next to it smooth across the border. Reset all points puts the face back.

## [1.992.0] - 2026-12-15

### Added

- Deform has two more types. Along a curve: pick edges of the body and a sketch, 3D curve or helix they should lie on; the edges move onto the curve and the body around them follows smoothly, fading out at the radius. Push with a body: pick a face and a tool body (a separate body, for example an extrude with Merge result off); the face is pressed in round the tool with a clearance you type, and the tool is used up unless Keep the tool body is ticked. Both refuse a move that would fold the body over itself, with a message.

## [1.991.0] - 2026-12-15

### Fixed

- Part from a drawing no longer stops at a fillet or chamfer the drawing gives no size for: such a row is left out of the table and a line under it says so ("Left out a fillet: the drawing gives no radius"), so Build is not blocked. Checked on 50 real datasheets (TO packages, SOIC/SOT/QFN, DIP, enclosures, fans, jacks, buzzers): 7 of them were blocked by this before.
- The Assistant asks the provider once more when an answer comes back empty, instead of stopping with "The provider sent an empty answer" (seen on OpenRouter).

## [1.990.0] - 2026-12-15

### Added

- Deform (Bodies ▾, after Flex): push a face at a point. Click the face where it should move, type how far and over what radius the push fades out; the face bulges smoothly and stays joined to its neighbours. Reverse direction makes a dent; Direction takes the face normal or the X, Y or Z axis. Faces to hold stay where they are. A drag arrow on the model sets the distance and an orange ring shows the radius. A push that would fold the face over itself is refused with a message instead of giving a broken body.

## [1.989.0] - 2026-12-15

### Added

- Spheres and fillets from a mesh come back exact: File ▸ Make part from model now also fits round ends and fillets between flat faces. A ball on the end of a rod gives one flat face, one true cylinder and one true sphere; a fillet along an edge of a block becomes a true rounded face of its own radius, which you can measure and edit like a fillet you made. The message counts spheres and fillets made exact beside cylinders and cones. Checked on a filleted block, a flanged shaft and a ball on a rod: every face found and the volume within 0.01 %. A mesh of about 12,000 triangles with many round faces can take half a minute; anything that cannot be made exact stays faceted.

## [1.988.0] - 2026-12-15

### Added

- Round faces of a mesh come back exact: when File ▸ Make part from model turns an STL, OBJ or 3MF into a part, round holes, bosses and countersinks are fitted and rebuilt as true cylinders and cones, so a hole of 64 facets gives one round face of its own diameter that measures, fillets and exports as a real cylinder. The message says how many cylinders and cones were made exact and how many curved faces (fillets, spheres, free-form shapes) stay faceted. A block with four Ø 8 holes exported at Fine comes back with 10 faces, its volume within 0.1 % and each diameter within 0.01 mm.

## [1.987.0] - 2026-12-15

### Added

- Mesh files become solid parts: File ▸ Make part from model now works on STL, OBJ and 3MF files. Corners are joined, empty and repeated triangles dropped, triangles facing the wrong way turned out and holes in the mesh filled, and flat neighbouring triangles are merged into one face. A message says what was fixed. A closed mesh gives a solid you can cut, fillet, measure and export as STEP; a mesh that is not closed gives a surface and says so. A 335,000-triangle mesh takes about 9 seconds.

## [1.986.0] - 2026-12-15

### Added

- Large assemblies load only what is shown: an assembly saved with some components hidden opens lightweight even when the hidden ones have no saved display mesh, and showing one of them builds only its part. The lightweight strip says how many components are shown and has Show a region… (drag a box in the view: what it touches stays shown, the rest is hidden, one Undo step) and Show all. Saving keeps the meshes loaded so far.

## [1.985.0] - 2026-12-15

### Changed

- Large assemblies turn more smoothly: while you turn, pan or zoom the view, parts too small to see are left out, small parts are drawn with simpler shapes and edges are drawn only on larger parts. As soon as the view stops, every part is drawn in full again, so the picture at rest is exactly as before. On a 2000-component assembly about a seventh of the triangles are drawn while turning.

## [1.984.0] - 2026-12-15

### Added

- Large assemblies open lightweight: an assembly of 300 components or more that was saved with its display meshes opens showing those meshes without building its parts. A 2000-component assembly is ready in under 2 seconds instead of about 6, with half the memory. A strip and the tree say it is lightweight. Moving, hiding and colouring components work at once; mates, measuring, interference, the BOM, drawings, studies and other commands build the parts first and say so, and Build all parts builds them straight away. The size is set in Settings ▸ Assemblies ▸ Open lightweight from (0 = always build).

## [1.983.0] - 2026-12-15

### Changed

- Large assemblies draw much faster: from 150 parts on screen, parts shown plainly are drawn together in one pass instead of one by one. A 2000-component assembly went from about 4000 draw calls a frame to 5, and from 79 ms to 5.5 ms of work per frame. Picking, highlights, colours, hiding and see-through parts work as before: a part that changes is drawn on its own straight away and joins the others again once the view is still.

## [1.982.0] - 2026-12-15

### Added

- Assistant, Part from a drawing: hole centres from the drawing's own lines. After the assistant reads a PDF or DXF drawing, or when you press Find holes in the drawing, MöbiusCAD looks for the view that shows the part's outline at the table's size, measures the circles inside it and fills in the hole centres the table lacks, marked Inferred. Circles the table does not mention are offered as more holes. A drawing that is not to scale, or a picture with no lines, fills nothing and says so. Checked on four makers' datasheets (40 mm fan, two TO-220 drawings, SOIC-8).

### Fixed

- Assistant, Part from a drawing: the count of missing values no longer counts the depth of a through hole.

## [1.981.0] - 2026-12-15

### Fixed

- Assistant, Part from a drawing: opening a second drawing kept the first drawing's table and comparison, so Build made the old part. A new drawing now starts with an empty table.
- Macros and the Assistant: an outline drawn with `polyline` whose corners were typed with variable names (such as `"L - T"`) did not follow the variables: changing the height in the Parameters card left the part as it was. Such corners are now tied to each other and to the origin, so the outline is fully defined and follows every variable.

### Changed

- Assistant, Part from a drawing: the reading request says that a mounting hole through a tab or flange goes through, and that hole centres given by a spacing or symmetry are worked out and marked Inferred.

## [1.980.0] - 2026-12-15

### Fixed

- Assistant, Part from a drawing: the Verified / Inferred / Missing / Typed marks beside each size were drawn as purple badges stuck in the corner of the cell (they shared a style with the marks drawn on the model) and "Typed" was hard to read. They are plain coloured words beside the field again.
- Assistant, Russian: "Open a study on the Simulation tab to check it" was left in English.

### Added

- A full test list of the Assistant (docs/ai-tests.md): every hands-on test of the AI features plus 20 checks against a real model with known answers.

## [1.979.0] - 2026-12-14

### Changed

- Assistant, Draw on the model: marks are much easier to make. A circle, line or rectangle can now be drawn by two clicks (the centre, then the rim; one end, then the other; one corner, then the other) as well as by dragging. After the first click a tip by the pointer says what to click next and shows the size; Esc drops the half-made shape.
- Marks are drawn as thick lines that stay visible on any face.
- Circles and rectangles can be drawn on curved faces too: they lie flat on the face where you start them.
- While drawing, the status bar says what to do next instead of "Smart measure".

### Fixed

- A press just beside the part while drawing started a selection box, so it looked as if the pen did nothing. Now the pointer shows that drawing cannot start there and a tip says "Start on the part: press on one of its faces".

## [1.978.0] - 2026-12-14

### Added

- Assistant: speak while pointing. Speak beside the Send button (or S on the draw bar) listens and turns the Point tool on; say "a hole here and here" while clicking the model, and each point goes into the request as [#1], [#2] right where you were in the sentence. Click Speak again, press Esc, start typing or send to stop listening; the words heard stay in the request box.
- Speech is turned into text by the browser's own speech service (Chrome, Edge or Safari), in the language the app is shown in. In other browsers and in the desktop app Speak is off and says which browsers can. A blocked microphone stops listening and says how to allow it.

## [1.977.1] - 2026-12-14

### Changed

- Settings ▸ Performance: the graphics card switch is now "Use the graphics card" under "Flow solving". Its help says what to expect: it needs a separate card, can be faster on recent cards and is slower than the processor on older ones, and flow results say where each solve ran.

### Fixed

- With Native code off, the graphics card switch did nothing and said nothing. It is now greyed out with "Turn on Native code above to use it."

## [1.977.0] - 2026-12-14

### Added

- Assistant: a picture on a face. Drop a photo or sketch (PNG, JPG, WebP, GIF or BMP) on a face of the part, or paste one and click the face, and it becomes a numbered picture mark there with a small preview. The picture goes to the Assistant with the request, together with the face it is on, so "make a logo like this here" means that shape on that face.
- Picture on the draw bar (key I): click a face, then choose the file for it. Up to 4 pictures go with one request; the chip above the request box counts them, and Undo on the draw bar removes the last one.
- A picture dropped beside the part places nothing and says where to drop it; a file that is not a picture, or one larger than 20 MB, is refused with the reason.
- Macros: `mc.marks()` lists picture marks with the picture's number, file name and size.

## [1.976.0] - 2026-12-14

### Added

- Desktop app: flow on the graphics card (Settings ▸ Performance ▸ Graphics card, off by default). The whole flow iteration, turbulence and the pressure solve, runs on a separate graphics card through Vulkan in single precision. The first solve checks the card against the processor; a card that disagrees, fails part-way or has too little memory hands the solve back to the processor, and the results say which one solved it.
- Tried only on an older card (GTX 950) so far, where the processor is still faster: worth a try on a recent card with plenty of memory.

## [1.975.0] - 2026-12-14

### Added

- Assistant: Lasso on the draw bar (key A). Draw a loop round part of the model, on it or beside it, and everything seen inside becomes one marked area, tinted on the faces and numbered like other marks. The Assistant gets the faces in the area, the feature each belongs to and how much of the area each takes, so "round the edges in this area" means those faces.
- A loop too small, or one with nothing of the model inside, adds no mark and says why. Esc while drawing drops the loop; Undo on the draw bar removes the last area.

### Changed

- Mark labels that would sit on each other on screen now step apart, so each stays easy to click.

## [1.974.0] - 2026-12-14

### Added

- Assistant: pins on the model. Ask a question about the part ("which feature is the upright?") and the answer comes in words, with no change to the part; the places it talks about become numbered chips in the answer and numbered pins on the faces they mean.
- Hover a chip to light its pin and faces, hover a pin to read its remark, click a chip to flash its pin (the view turns if the model hides it). A drawn point named in the answer gets its pin on the point. Hide pins / Show pins under the answer.
- A chip whose place an edit removed is turned off and says it is no longer on the model.

## [1.973.0] - 2026-12-14

### Added

- Lighten my part in the Assistant panel, with no key: from a solved static study it finds where a flat plate can lose material, cuts pockets with a floor or windows through it with ribs left round them, keeps each pocket narrow enough that the plate still has the safety factor you ask for, and after you solve the study again shows the safety factor before and after and the grams saved.

### Fixed

- Assistant panel sections no longer raise an error when one redraws after it was taken off the page.

## [1.972.0] - 2026-12-13

### Added

- Assistant: options side by side. Ask for two to four options ("give me 3 options for the lid") and the Assistant builds each one and shows them as cards with a small picture, a title and the volume.
- The first option is on the model. Click a card, press its number or use the arrow keys to see another on the model in its place; Keep keeps the one shown as one undo step, Discard puts the part back.
- An option that does not build is tried once more on its own; if it still fails, its card says why and the others stay usable.

## [1.971.0] - 2026-12-13

### Added

- Assistant: Cost estimate. For the open part, what one part and a batch would cost by CNC milling, FDM printing, resin printing and laser cut and bent sheet metal, with the cheapest marked. Works with no provider or key.
- Open a process to see its lines: stock or material, machine time, set-up shared by the batch, finishing. They add up to the cost per part.
- Type the batch size, and see the cost per part at 1, 10, 100 and 1000 in a table. Machine, labour and material rates can be typed and are kept; Use the starting rates puts them back.
- Copy as CSV, and Ask how to make it cheaper, which puts the figures in the request box for the Assistant.
- The figures are rough shop estimates from the shape and your rates, not quotes.

## [1.970.0] - 2026-12-13

### Added

- Assistant: Point and count. The draw bar now starts with Point (P): click each spot in turn and they are numbered 1, 2, 3 on the model. Then say what goes there ("holes here, here and here", "a boss at 1 and 3"). The points go with your request in order, each with its face and place on it.
- The chip under the composer says "3 points" when only points go with the request. A drag in the Point tool places nothing and the status bar says to click.
- Macros: a point from `mc.marks()` has `kind: "point"`, `at` on a flat face and the face's `normal`.

## [1.969.0] - 2026-12-13

### Added

- Vault: type what you are looking for as a sentence, such as "released aluminium parts changed last week" or "my drawings", in the search box of the vault panel or the explorer. It is read into conditions shown as chips above the list (Part, Released, Material: aluminium, Changed last week …). × on a chip searches again without it. Works in Russian too, with no provider or key.
- When nothing matches, the list offers the search without one condition at a time, each with how many files it would find.
- With the Assistant set up, words the search could not read offer Ask the Assistant. Only your sentence and the vault's state, field and kind names go to the model, never file names, card values or contents; names it gives that the vault does not have are said to be left out.

## [1.968.0] - 2026-12-13

### Added

- Assistant: Draw on the model. The pen button beside the composer opens a small bar over the view with Circle, Line, Rectangle and Free. Drag on a face to mark where you mean, then say what to do there ("hole here"). Each mark gets a number on the model and goes with your request, sizes and face included.
- Remove last (Ctrl+Z), Clear and Done (Esc) on the bar; the chip under the composer shows how many marks go with the request, and × removes them. Keep clears the marks, Discard keeps them for another try.
- Macros: `mc.marks()` gives the marks drawn on the model, with their face, centre, size and points.

## [1.967.0] - 2026-12-13

### Added

- Assistant: while you review a result, each size it made as a variable gets a violet arrow on the model with a label (W 60 mm). Drag an arrow and the part follows at once, with no new request to the model. Arrow keys on a label change the size by a step, Enter types a value. A length that would not build goes back to the last good value and the status line says why.
- Hovering a row in the Parameters card lights its arrow on the model, and the other way round. Keep turns the whole review, drags included, into one Undo step.

## [1.966.0] - 2026-12-13

### Added

- Assistant ▸ Check my assembly: reads the open assembly and says whether it is fully defined, under defined (with how many ways it can still move) or over defined. No provider or key is needed.
- It lists what to look at, most serious first: nothing fixed, mates that fail or point at faces that are gone, the same mate twice, a mate between two fixed parts, a part placed exactly on another, and parts with no mates or that can still move. Each row has a button that puts it right (Fix it, Edit mate, Suppress, Delete mate, Delete copy, Mate) and Show, which picks the parts in the view.
- Check for clashes lists every pair of parts that overlap, largest first, with the overlap volume; Show marks where they meet. A deleted part comes back with Undo in the message.

## [1.965.0] - 2026-12-13

### Added

- Assistant ▸ Tidy up my model: finds features still called by their default names (Extrude1, Fillet2, Sketch3) and suggests names from what they do, such as "Boss 10 mm" or "Cut 5 deep". Rename takes one suggestion, or type your own name. No provider or key is needed.
- It lists plain sizes that could be variables, and sizes typed the same way in several features: Make variable names one, Link as uses one variable everywhere, so the next change is made in one place.
- It also lists sketches that are not fully defined, empty sketches and empty folders, each with Show, Fully define or Delete.
- Clean up all applies every safe fix at once as one Undo step "Clean up the model". Name with Assistant writes a request for better names into the Assistant's box for you to send.

## [1.964.0] - 2026-12-13

### Added

- Assistant ▸ Check my study: reads the study open on the Simulation tab and lists what it still lacks before a solve: a material (or one without stiffness, conductivity, yield strength or density where the study needs them), a support or a load, items with nothing picked, a thermal study with no heat source or no way out for the heat. No provider or key is needed.
- Each problem has a button that puts it right: Pick a material, Add a fixed support, Add a force, Add surroundings, Pick faces (opens that item) or Solve.
- Warnings for set-ups that often give wrong answers: only sliding or partial supports, loads on edges or points (the stress there grows without end), a pressure above the yield strength (pressures are in MPa) and a film coefficient outside the usual range.
- After the solve it says what the results mean: Holds with the safety factor, Thin margin under 1.5 or Fails; the lowest natural frequency and rigid-body modes; the buckling load factor; the hottest and coolest temperatures. It also notes a highest stress at a sharp corner, a large move for a linear study, a high error estimate, and results that are out of date.
- Set up from words: describe the study ("fixed at the left end, 200 N down on the top face") and the Assistant writes a new study for you to review. Keep adds it as one Undo step; it is never solved for you.

## [1.963.0] - 2026-12-13

### Added

- Assistant ▸ Explain my model: when features fail to rebuild, it names the first one that fails, says in plain words why (a size it cannot use, a lost reference, nothing left to cut and so on) and what to try, and lists the features that fail only because of it. No provider or key is needed.
- Show selects that feature, Edit opens it, and Fix with Assistant writes the request into the Assistant's box for you to send. Warnings are listed too.
- Feature by feature: one line per feature with its main sizes, each marked as building, failing, suppressed or below the rollback bar.
- Explain in words: with a provider set up, the Assistant describes the part and the failure in a few sentences, in the language of the app. It sends only that outline, never the file, and changes nothing; the answer says when the part changed since.
- The What's wrong list under the features has an Explain with Assistant button.

## [1.962.0] - 2026-12-13

### Changed

- Flow studies: the pressure solver's coarsest grid is now solved exactly instead of by 60 relaxation sweeps. Results are the same to the solver's tolerance; the pressure part of each iteration is 15 to 25 % faster on pipes of 140,000 to 550,000 cells and it makes about ten times fewer parallel steps. In the web app and in the desktop app (whose own solver gives the same numbers bit for bit).
- Checked against the other smoothers asked about: Chebyshev and damped Jacobi need fewer iterations (Chebyshev 3 steps: 30 % fewer on a turbulent pipe) but no less time on the CPU, so colour-wise Gauss-Seidel stays. Chebyshev is kept for the coming graphics card path, where it needs far fewer steps.

## [1.961.0] - 2026-12-13

### Added

- Assistant ▸ Board in enclosure: with an assembly open, check a board and its parts against the enclosure, with no provider or key. The board and the enclosure are guessed and can be changed.
- It lists parts that go through a wall and parts closer to a wall than the smallest clearance you set, and shows the board thickness, the nearest part, the board edge to the wall, the tallest part with the room above it and the gap under the board. Locate shows each one on the model.
- Mounting holes are listed with the screw that fits and what is under each: a standoff that touches the board, one that stops short, or the standoff height it needs. Add standoffs with Assistant opens the enclosure part and writes the request with the positions, for you to send.

## [1.960.0] - 2026-12-13

### Added

- Title block fields come from the model: title, part number, description, revision, author and material are read from the part's or assembly's properties until a value is typed in the sheet panel; clearing the field brings the model's value back.
- Custom properties and configuration-specific properties in Part properties; a configuration's own value wins over the part's. Assemblies get Properties… on their root row.
- Properties from view (sheet panel) picks which view's part and configuration the sheet reads; the first model view is the default.
- A cell of your own title block can show any model property (Field: Model property), and a note can link one with $PRPSHEET:"Name"; the note's property list has a Model group with the model's names.
- docs/model-properties.md lists the property and variable names a drawing can read.

## [1.959.0] - 2026-12-13

### Added

- Matching holes in assemblies: once a part sits in a hole (its axis mate and a mate that fixes its depth, or a Toolbox fastener dropped on the hole), the app offers the same part in the other holes of that hole feature, its pattern or mirror, or the same flat face, of the same size and direction. Holes that already hold a part are skipped.
- A washer or nut on the same hole or on the screw is copied with it. A small bar names what will be added and how many holes; green previews show where. Click a preview to leave that hole out, then Add (one Undo step), No (or Esc) or Stop offering. No is remembered for that part and hole until the assembly is closed; Settings ▸ Assemblies ▸ Offer matching holes turns the offer back on.

## [1.958.0] - 2026-12-13

### Added

- Macros can set up studies of a part and solve them: `part.newStudy("static" | "modal" | "buckling" | "thermal")`, then supports, loads and settings on the study (`fixed`, `sliding`, `force`, `pressure`, `gravity`, `temperature`, `convection`, `radiation`, `heat`, `set`). Values take units as typed on the Simulation tab ("2 kN", "2 bar", "5 W"). The study stays in the part, so the Simulation tab shows it after the run and Undo takes it back.
- `await part.solve(study)` runs the study the same way the Simulation tab does and gives its main results: highest stress, displacement, safety factor and reaction force; natural frequencies and mass; buckling factors; highest and lowest temperature and the heat put in. A study the macro cannot solve (no material, a flow study, a load from another study) stops the run with a plain message.
- The macro output now counts added and changed studies as well as features.

## [1.957.0] - 2026-12-13

### Changed

- An assembly shows one tree, the Assembly tab, and a part shows one tree, the Features tab. The Model tree tab (meant for opened STEP files, where it still shows) no longer repeats the same components beside them.
- The right panel's Explode page is gone while an assembly is open: the assembly's own Explode command and Exploded views do that, and the page's drag moved parts without the assembly knowing. Parts and opened files keep it.
- The Assembly tree has a filter box: type a name to see only the matching components, mates, patterns and views, with the folder they sit under. A filter that matches nothing says so in the tree.

### Fixed

- Arrow keys on the left panel tabs no longer land on a tab that is hidden.

## [1.956.0] - 2026-12-13

### Added

- Macros can read the open vault through `mc.vault`: search files by text or by card field, list a folder, and read a file's history, where it is used and what it contains. A file is named by its path, its name or its id; a name two folders share is refused with both paths.
- A macro can check the document on screen out of the vault and check it back in with a comment (`mc.vault.checkOut()`, `mc.vault.checkIn("…")`). The check-in happens after the run, with the macro's changes, and the output says which version it made. A file checked out by someone else, an older version on screen or a missing comment stop the run before anything changes.

## [1.955.0] - 2026-12-13

### Added

- Assistant ▸ Part from a drawing: open a PDF (pick the page), PNG, JPG or DXF and the assistant reads its sizes into a table you can check and edit. Each value is marked Verified, Inferred, Missing or Typed, so you can see what was read off the drawing and what was guessed. Inch drawings are converted to mm. Build part stays off until every value is there and says which one is missing.
- Build part makes the stock (block or round bar), holes, pockets, an edge fillet and a top chamfer with the sizes as named variables, in one Undo step you keep or discard. It then compares the part with the table: overall size, volume and each feature, with front, top, right and iso pictures.
- Fill in by hand builds a part from a drawing without a provider or key: no picture is sent anywhere.

## [1.954.0] - 2026-12-13

### Added

- Record works in assemblies: start it with an assembly open, insert, move, mate, pattern, suppress or rename components and edit their parts, then Stop. The macro it saves makes the same changes on the open assembly, or builds a new one when none is open. What it cannot write yet is named in a comment at the top.
- New assembly macro calls used by the recorder: `asm.addPart()`, `asm.rename()`, `asm.suppressMate()`, `asm.suppressPattern()` and `asm.removePattern()`. `component.ref()` also takes edge, vertex, path, cam and origin references.

## [1.953.0] - 2026-12-13

### Added

- Complete drawing (View Layout tab): one click adds what the sheet is missing, as one Undo step. On an empty sheet it places the standard three views, then a section through the bores (through the plane that holds most hole axes, from a view that sees them end on), the dimensions the model carries, a note with the overall size, and the date, author and company from Settings ▸ Drawings where the title block has none.
- A short window lists each step first; a step the sheet already has, or one that does not apply, is off and says why. Items that would overlap are tried again at a smaller scale and from the other side; if some still overlap, the message says how many.

## [1.952.0] - 2026-12-13

### Added

- Check manufacturability in the Assistant panel: pick how the part will be made (3D printing FDM or resin, CNC milling on 3 axes, sheet metal), adjust the limits if you need to, and Run check lists what will not make well: thin walls, holes too small, overhangs that need supports, sharp or too tight inside corners for the tool, deep narrow pockets and bends tighter than the sheet allows. It measures the part itself, so it needs no key and sends nothing.
- Locate picks the faces of a finding and turns the view to them; Fix with Assistant writes the fix into the request box with those faces picked, for you to send or change.
- The list says when the part changed since the check; Check again brings it up to date.

## [1.951.0] - 2026-12-13

### Added

- Macros see what an assembly does: `asm.build()` solves the mates the way the app does and gives each component's place, the mates that conflict or lost their faces, the freedom left, and the volume, mass, centre of mass and moments of inertia over every component (pattern copies and parts of sub-assemblies counted). The solved places are kept.
- `asm.interference()` lists the components that overlap after the solve, with the shared volume.
- `asm.replace()` puts another part in a component's place and lists the mates it had to drop.
- Sub-assemblies in macros: `asm.newSub()` makes one inside the assembly, `asm.sub()` gives it back, and `insert` places it as one component.

## [1.950.0] - 2026-12-13

### Added

- Custom features from plugins: a plugin command marked `"feature": true` adds one feature to the tree instead of plain steps. It keeps what its script made and its values; double-click it to change the values, and the script runs again as one Undo step. When something before it changes (a dimension, a feature it stands on), the script runs again by itself and the feature keeps its place and the names later features refer to.
- A custom feature whose plugin is missing or turned off keeps the geometry it last made, so the part opens the same on any computer; editing it says why it cannot run. If a new run fails, the old output stays and the tree row shows why.

## [1.949.0] - 2026-12-13

### Added

- Macros change drawings: `mc.activeDrawing` is the open drawing. A macro reads its sheets and views by name and adds model, projected, section and detail views, model dimensions, notes, balloons and a bill of materials, moves, rescales and removes views, adds sheets and fills the title block. What one run changes is one Undo step; a step that fails leaves the drawing as it was and the Macros window says why.
- `mc.drawing()` takes the same steps for a new drawing, so a macro can lay out its own sheet instead of the standard three views.

### Changed

- The Macros window can run with a drawing open (it used to ask to close it first).

## [1.948.0] - 2026-12-13

### Added

- Assistant picture of the view: the Picture chip above the request box (or `/picture`) sends one picture of the model view with the next requests, so the model sees what you see. It is off until you turn it on; Settings ▸ Assistant ▸ Privacy keeps the choice. The request size counts about 1,100 tokens more while it is on.
- Assistant commands: type `/` in the request box for the list. `/new` makes a new part in a conversation of its own, `/fast` and `/deep` pick the model for one request, `/picture` turns the picture on or off, `/clear` starts the conversation over, `/help` lists them. An unknown command or a command with no request sends nothing and says why.
- Assistant conversations are kept per part: switching to another part shows its own conversation, and it is still there when you come back to the part later (the last 20 parts, pictures not kept).

### Changed

- The assistant no longer writes macros that ask questions or insert files: such a run cannot ask while the Assistant runs it.

## [1.947.0] - 2026-12-13

### Added

- Macros that run on their own: in the Macros window tick when a macro runs by itself: when a part opens, before a part is saved (after the file is chosen, so the macro can fill in properties), or when a variable changes. The macro reads what happened from `mc.event` (kind, part, file, the variables that changed). Its changes are one Undo step and start no further events; a ⚡ mark shows such macros in the list, and a toast says when one ran or failed.

## [1.946.0] - 2026-12-13

### Added

- Macros can ask while they run: `mc.ask.value` (a number with units, refused outside its limits with the reason under the field), `text`, `choice`, `yesNo`, `pick` (faces or edges picked in the view, Done in a bar over it) and `file` (a CSV or text file the macro reads). The clock stops while a question is open; Esc or Cancel stops the run.
- Macros save files: `part.export` and `asm.export` write STL, 3MF, STEP or DXF (a sheet metal part's flat pattern), meshes at the quality you choose; each file downloads when the run ends.
- `part.insert("Model to insert?")` asks for a STEP, IGES or BREP file and adds it to the part as a body.

## [1.945.0] - 2026-12-12

### Added

- Assistant with what you picked: faces and edges picked in the view go with the request (what they are, their size and place, the feature that made them), and the macro gets them as `mc.selection()`. Chips above the request box name the part and the picks; × leaves the picks out of the next request, and the box says about how many tokens the request takes.
- Right-click a face or edge ▸ Edit with Assistant… or Round or chamfer with Assistant… (edges): a small request box opens by the pointer, Enter sends, Esc goes back to the view. Alt+Space opens the same box by the pointer for whatever is picked, or the whole part.

### Fixed

- A right-click on a measurement label lying on the part opens the part's menu for the geometry under it (it did nothing before).
- The Assistant page fills the side panel: the conversation scrolls and the request box and Send stay in sight.

## [1.944.0] - 2026-12-12

### Added

- Macros build features by name with plain options instead of JSON: `hole` (sizes from the hole table: clearance, tapped, counterbore, countersink), `shell`, `draft`, `mirror`, `pattern`, `circularPattern`, `helix`, `sweep`, `loft`, `thread` and `axis`.

## [1.943.0] - 2026-12-12

### Added

- Macros draw sketches as you would by hand: `sketch.relate(type, ...items)` adds any relation (horizontal, coincident, tangent, equal, concentric, symmetric …) and `sketch.dimension(type, items, value)` adds a dimension that `setDim` can change later. One that conflicts with the sketch is refused with what it fights, and the sketch stays as it was.
- Macros read a sketch back: `at`, `ends`, `center`, `entity`, `entities`, `relations`, `dimensions` and `status` (fully defined, under or over defined, with what can still move).
- New sketch entities for macros: `spline`, `ellipse`, `text` and `offset` (copies of lines, arcs and circles to one side, corners mitred).

## [1.942.0] - 2026-12-12

### Added

- Save Bodies (Features ▸ Bodies ▾, last command): each solid body of a multibody part becomes a part file of its own, holding the exact solid where it is now with the body's material and colour (else the part's). Tick which bodies to save and name them; with "Also make an assembly that puts them together" an assembly references the new part files, every part fixed in place, and opens when the files are written. You choose the folder, and a file there that belongs to another document is never replaced (the new one gets "(2)"); where the browser has no folder dialog, the files download as one ZIP.
- Limits: the files are copies, so later changes to the source part do not reach them; solid bodies only, as they are at the rollback bar; the new parts hold imported geometry, not the features that made the body.

## [1.941.0] - 2026-12-12

### Added

- Fatigue check in static studies (Study tab ▸ Fatigue ▸ Check repeated loading): says whether the part lasts when its loads are repeated, without solving again. Choose what a cycle is (fully reversed, zero to full, or a load ratio), the S-N curve (an estimate for steels from the tensile strength after Shigley's Mechanical Engineering Design, an EN 1993-1-9 detail category, or your own table), the mean stress rule (Goodman, Gerber, none), a stress factor and the cycles needed. The results give the cycles to failure, the fatigue safety factor and the life used, the legend colours the model by the fatigue safety factor, and the report carries it all with the curve's source.
- Limits: a fatigue life is an estimate, since test lives scatter by a factor of several. The check covers one set of loads at constant size, reads the von Mises stress with its steady part taken as tension, the steel estimate is for steels only, and it is not offered for parts printed with infill.

## [1.940.0] - 2026-12-12

### Added

- Assistant (right panel ▸ Assistant, the ✦ button in the header, Ctrl+I): describe a part in your own words and a model you choose writes it as a macro, which runs in the macro sandbox; when the build fails, the error goes back to the model, up to 3 repairs. The result shows with the shape before it in amber: Keep (Enter) makes it one undo step, Discard (Esc) puts the part back. Sizes come as variables in a Parameters card, so changing them rebuilds without asking the model again. The script is there to read, change and run yourself.
- Settings ▸ Assistant: pick a provider (OpenRouter, OpenAI, Anthropic, Google Gemini, any OpenAI-compatible gateway such as OpenPort or LiteLLM, or a local server such as Ollama or LM Studio), its address, your own key and a fast and a reasoning model; Test connection lists the models the provider offers. The key is kept encrypted in this browser and sent only to that provider. Nothing is paid through MöbiusCAD: you use your own account.

## [1.939.0] - 2026-12-12

### Added

- Macros ask the model questions: `part.owner(face)` (which feature made a face), `part.drivers(id)` (the dimensions and values that drive a feature, ready for `setDim`), `part.faces(filter)` and `part.face(name)` (faces by kind, owner feature, normal or size), `part.faceInfo`, `part.adjacent(face)` and `part.measure(a, b)` (distance and angle between two faces). `setDim` also takes a feature value such as `depth@Extrude1`.

## [1.938.0] - 2026-12-12

### Added

- Macros read and write a part's data: `part.props` (title, part number, description, revision, author), `part.custom` (your own properties), `part.material` (a library or your own material by name, or another designation such as "AISI 1045"; a wrong name lists near ones), configurations (`configs`, `config`, `addConfig`, `activate`, `removeConfig`, `configTable`, `setConfigTable`), `part.rename` and `part.move` (refused when a feature would come before one it uses).
- `build()` also gives the moments of inertia at the centre of mass and the principal moments and axes, in kg·mm², when the part has a material.

## [1.937.0] - 2026-12-12

### Added

- Sketch ▸ Convert entities takes faces: click a face and all its edges are copied into the sketch, holes and other inner loops too (untick Inner loops for the outline only). Pointing at a face lights it up before the click, as edges do.
- Convert entities opens a panel listing what you picked, each with × to drop it, and shows the copies in green before you press ✓ or Enter; ✕ or Esc copies nothing. All picks go in as one undo step.
- Convert entities options, as in other CAD apps: Select chain (an edge click takes the whole chain of edges joined end to end), Inner loops, and For construction.
- Convert entities takes curves of earlier sketches, and the copies follow when that sketch changes. In an assembly's in-context edit it takes faces and curved edges of other components, such as the outline of an imported STEP part.

## [1.936.0] - 2026-12-12

### Added

- Buckling study (Simulation tab ▸ Buckling study): set supports and loads as in a static study and Solve. It finds the lowest load factors, by how much all the loads can grow together before a slender part or assembly gives way sideways, says plainly whether the loads are held, and draws each buckling shape on a click (animated, Record GIF, report, compare with the solve before). Loads that only pull give no shapes; the study then gives the factor the reversed loads would have.
- Limits: this is linear buckling of the perfect shape, so a real part gives way earlier and needs a margin. It takes no temperature load, load cases, inertia relief, local accuracy or 3D-print settings, and contact pairs are taken as sliding. A column checked against Euler's formula is within 3 %.

## [1.935.0] - 2026-12-12

### Added

- Fillet ▸ Cross section: Conic, with a Rho from 0.05 to 0.95 (smaller is flatter, larger runs closer to the corner), or Curvature continuous, which meets both faces with no jump in curvature. For edge fillets with one radius on straight edges between flat faces.
- Face fillet ▸ Hold line: pick an edge on one face set and the fillet runs out to it, so the edge sets the radius.

## [1.934.0] - 2026-12-12

### Added

- Mirror components in assemblies (Assembly tab ▸ Mirror): pick a flat face or an origin plane, then the components. Each mirrored copy is the same part turned round to the other side; tick Opposite hand for a component to get its left- or right-hand version instead, a mirrored part named "(mirrored)" that is made from the original and follows its changes. The copies show see-through until ✓ and then follow their seeds.

## [1.933.0] - 2026-12-12

### Changed

- Desktop app: every command now has one place. The window's own menu bar holds File, Edit, View, Vault and Help, so the page no longer shows its copies of them: New part and New ▾, Settings, the theme and language switches, Help and the name with the version are gone from the header. The Vault button stays only while a vault is open, to show that one is.
- Desktop app: Settings… is in the Edit menu only (it was in File too).
- Desktop app: the menu bar has a Vault menu with the same commands as the page's Vault menu (new or open a vault, check out, check in, history, the vault panel and explorer).
- Desktop app: the Help menu adds Getting started, Keyboard and mouse and Report a problem; its first item is called Contents.
- Desktop app: the theme item says what it switches to (Light theme or Dark theme).
- Desktop app: the window title shows the open document's name, as in the browser tab.

## [1.932.0] - 2026-12-12

### Added

- File ▸ Make part from model: an opened STEP, IGES or BREP file becomes a MöbiusCAD part with one imported body, kept exact. Add features to it, save it as a .mcadprt file, or put it in the vault with Vault ▸ Save to vault. For an STL, OBJ or 3MF file the command is off and says why: a mesh has triangles, not exact faces.
- A drawing kept in the vault shows its vault state beside its name and on its tab, and a drawing or an assembly that is checked in shows the read-only bar with Check out, as parts do.

### Fixed

- Desktop app: the Open dialog lists the file types by kind (all files the app opens; parts, assemblies and drawings; STEP, IGES and BREP; SLDPRT and SLDASM; STL, OBJ and 3MF; PCB files; all files) and shows files whatever the case of their extension. Files named .STEP or .Stp were hidden before.
- Desktop app: the File menu is no longer shown twice. The window's own menu bar has it, so the File button in the header and in the drawing bar is hidden there.
- Model in a drawing opened from the vault opens the vault's part or assembly, tied to the vault, and no longer the copy kept inside the drawing. If the model is not in the vault, a message says that the drawing's own copy is shown.
- A drawing made for a vault part that is not on screen is saved beside that part in the vault, not to a file.
- Desktop app: Open, Save and folder dialogs belong to the app's window, so they no longer appear behind or among other programs' windows.
- Save on a read-only vault file says how to go on (Check out, or Save as for a copy) with a Check out button, for parts, assemblies and drawings.

## [1.931.0] - 2026-12-12

### Removed

- The Double Commander viewer plugin (mobiuscad-doublecmd): its code, its build and its package are gone, and releases no longer carry it. Parts, assemblies and drawings still keep the pictures they save for viewers outside the app.

## [1.930.0] - 2026-12-11

### Added

- The Double Commander viewer (mobiuscad-doublecmd) shows STEP, IGES, BREP and STL files too: F3 draws them shaded with their edges and colours, to turn and zoom like MöbiusCAD parts. The package brings its own model reader (the desktop app's OpenCASCADE reader), so MöbiusCAD need not be installed; a big file reads in the background while the lister says so, and closing it stops the reading. If you added the plugin before, give it the new detect string (see its README) so these files open in it.

## [1.929.0] - 2026-12-11

### Fixed

- The Double Commander viewer package (mobiuscad-doublecmd) is built for releases again: 1.927.0's release passed its version with a leading "v", which the package refused, so neither it nor the MöbiusCAD .deb was attached to that release.

## [1.928.0] - 2026-12-11

### Added

- Fill pattern (Linear pattern ▾): copies a hole or a cut over a flat face, in a square grid or staggered rows (60° gives equal triangles), with spacing, row spacing, direction and a margin kept clear of the face's edges and of holes already in it. Each place shows a dot in the view; click one to leave it out.

## [1.927.0] - 2026-12-11

### Added

- A viewer for Double Commander on Linux: press F3 (or Ctrl+Q) on a part, assembly or drawing file to see it without opening MöbiusCAD. Parts and assemblies show as a shaded model you can turn, move and zoom; drawings show sheet by sheet (Page Up / Page Down). It is a package of its own, apart from the app: `sudo apt install mobiuscad-doublecmd` from the APT repository (or the `mobiuscad-doublecmd-<version>-linux-x64.tar.gz` on the release) puts it at `/usr/lib/doublecmd/plugins/wlx/mobiuscad/mobiuscad.wlx`; add it under Configuration ▸ Options ▸ Plugins ▸ Viewer plugins. It needs the GTK2 build of Double Commander, and cannot add thumbnails to the file panels.

### Changed

- Drawings now keep a picture of every sheet when saved, and assemblies keep where each component sits beside their display mesh, so other programs can show them. Saving a drawing waits up to 4 seconds for views still being drawn. Drawings saved before this release show no sheets in the viewer until saved again.

## [1.926.0] - 2026-12-11

### Changed

- Check and Heal on a body that needs nothing reports it as a note, not a warning: it no longer counts in What's wrong or marks the tree.
- Delete/Keep Body shows the bodies as they were before it, with the bodies to be deleted in red, while its panel is open. The panel says "Picked" and "Clear" instead of repeating "bodies" on every line.
- Value labels on the model move apart when they would overlap.

### Fixed

- The Properties pane said the part was empty while a feature was being edited before any body existed; it now says there are no bodies before that feature, or no solid bodies yet.

## [1.925.0] - 2026-12-10

### Added

- A functional test of the features: `docs/functional-tests.md` lists what each part and sheet metal command must make on a known model (volume, length, position, count) and `tests/human/funcpart.mjs` and `funcsheet.mjs` check it through the interface only, against numbers worked out by hand.

### Fixed

- Split takes a plane picked in the Features tree, as its panel says (only a click in the view worked).
- Delete Face on the wall of a blind hole fills the hole: the floor goes with the wall. When nothing can be deleted it says so instead of reporting success with the body unchanged.

## [1.924.0] - 2026-12-10

### Added

- A sanity test of every feature: `docs/sanity-tests.md` lists 73 checks over all areas of the app (files, view, measuring, sketching, part features, sheet metal, weldments, assemblies, drawings, structural, thermal and flow analysis, PCB view, vault, macros, Russian), and `tests/human/sanity.mjs` runs them through the interface only. Its coverage gate fails when the app shows a command, menu item, setting page or Help topic that the list does not cover.

### Fixed

- Shell with an open face now works on a body that has a fillet running along that face (it failed with a kernel error), and a closed shell of such a body is a proper solid.
- Counts in the status bar, section profiles, mass properties and saved-curve messages read "1 part", "1 face", "1 curve" instead of "1 parts", and use the right Russian forms.

## [1.923.0] - 2026-12-10

### Fixed

- Ctrl+Z while picking the reference of a new plane no longer undoes the feature made before it: it leaves the plane command, as Esc does.
- A command's panel takes the keyboard when it opens (plane, sketch, Edit sketch plane, every study and flow item, and the assembly commands Toolbox, Mate, Move, Pattern, Assembly cut, Explode and Interference), and a screen reader names it by its title.
- Ctrl+Z or Ctrl+Y while a study item, a flow item (opening, wall heat, porous body, rotating body) or an assembly command is open closes that panel instead of undoing the document; before, it could remove the study just made.
- Esc closes the Insert component menu (focus goes back to its button; the arrow keys move between its items) and Interference detection.
- Right-click on toolbars, panels, the tree and the status bar no longer shows the browser's own menu. Text fields, links, selected text and Help pages keep it.

## [1.922.0] - 2026-12-10

### Added

- The rest of the selection boxes can be emptied the same way as in feature panels (× at the box's right end, Delete or Backspace on the focused box, right-click or Shift+F10 for Clear selections and Remove … from the list): the faces, edges and points of every study item (supports, loads, heat and cooling items) and both sides of a connector or of radiation between faces; the faces of a flow study's wall item and the hole of an opening; both selections and the extra faces of a mate; the direction and seeds of a component pattern; the components of an explode step; mate references; the start face of an assembly hole or cut; the start and end of a route or cable.

### Changed

- A study item's faces box no longer has a separate Clear button under it: the box clears itself.
- A click on a filled mate reference box no longer removes what it holds without asking; the × does.

## [1.921.0] - 2026-12-10

### Added

- Every selection box in a feature panel can be emptied, as in other CAD apps: a box that holds something shows an **×** at its right end, and **Delete** or **Backspace** on the focused box does the same. Right-click on a box (or Shift+F10) opens its own menu with **Clear selections**, **Remove … from the list** for each item of a list of two or more, and **Pick with this box**; the browser's menu no longer comes up there. After a clear the box keeps the focus, so the next click in the view fills it, and Ctrl+Z inside the command brings the selection back. This covers the Features box of patterns and mirrors (which could not be emptied before), axes, directions, planes, faces, edges, bodies, instances to skip, up-to references, surfaces and the weldment boxes.

### Fixed

- Esc in a menu opened inside a feature panel (or the OK/Cancel menu) closed the whole command; it now closes only the menu.

## [1.920.0] - 2026-12-10

### Fixed

- Drawings: typing in a title block field of the Sheet panel (Title, Drawing number, Company, Created by and the others) no longer throws the cursor out of the field after every letter, and the side panel no longer jumps up. Every redraw of the side panel now keeps the field being typed into, its cursor and where the panel was scrolled.

## [1.919.0] - 2026-12-09

### Added

- Modelled (helical) thread: **Chamfer the thread ends** cuts a 45° chamfer at each free end of the thread, like the point of a real screw (a countersink at the open end of a tapped hole, like on a nut). The size starts at about two thirds of the pitch (1 mm for M10 × 1.5) and can be typed. An end at a shoulder or at the bottom of a hole gets none.

### Changed

- A long modelled thread is built much faster: its middle is made from one short piece of thread repeated along the shaft, so the time no longer grows with the length. M10 × 1.5 on a shaft: 100 mm about 4 s instead of 11 to 12 s, 200 mm about 5.5 s instead of about 25 s; started at a shoulder it takes the same. The body is the same (volume and area within 0.01 %). Threads shorter than 16 turns, threads in holes and threads on parts of several bodies are built as before.

## [1.918.0] - 2026-12-09

### Fixed

- Keyboard shortcuts work in a Russian (or any non-Latin) keyboard layout: Ctrl+Z, Ctrl+S, Ctrl+K, Ctrl+, , single-letter keys such as N or Shift+C, and your own shortcuts from Settings ▸ Keyboard now go by the key you press, not by the letter the layout gives it. Typing in a text field is unchanged.

## [1.917.0] - 2026-12-09

### Added

- Settings ▸ Assemblies: Collision detection when moving components, Toolbox parts following the hole size, and the bill of materials type (Top level or Parts only). These are the same switches as in the Move panel, the Toolbox and the BOM dialog, so either place changes both.
- Settings ▸ Analysis: what new studies start with: passes, ambient temperature, Solve thermal studies on change, the grid level of internal flow and of the wind tunnel, and the wind speed. Studies you already have keep their own values. All of them go into the settings file and the desktop app's config folder.

## [1.916.0] - 2026-12-09

### Added

- Settings ▸ Drawings: what a new drawing starts with: sheet size, portrait or landscape, sheet format (ISO, ANSI, GOST or one of My formats), projection, text height, arrowheads, line group, decimals for lengths and angles, and the Created by and Company fields of the title block. A drawing's sheet panel has Use for new drawings, which takes that sheet's size, format and style as the defaults. The values go into the settings file and the desktop app's config folder.

## [1.915.0] - 2026-12-09

### Removed

- The Windows installer and the macOS disk image are no longer built or attached to releases, for now. The Linux desktop app (.deb and the APT repository) is unchanged.

## [1.914.0] - 2026-12-09

### Added

- Settings ▸ Performance: Keep built geometry on disk (the disk cache can be turned off), its Size limit (Automatic, 250 MB to 4 GB), Stored now with the size and number of entries and Clear all; Extra kernels (Automatic, Off or 1 to 8), Keep a kernel ready, Analysis threads (Automatic or 1 to all cores), Drawing helper, and in the desktop app Native code. A change to processes or threads offers Reload now. All of them go into the settings file and the desktop app's config folder; the old address options (`?nocache`, `?workers`, `?simthreads`, `?nonative` and the like) still win over them.

## [1.913.0] - 2026-12-09

### Changed

- Wind tunnel: wall friction on surfaces that cross the grid at an angle no longer reads high. On such a surface the cells at the wall form a staircase, and friction used to follow the smallest steps; now it is read at one even distance along the wall and takes the pressure change along the surface into account. A flat plate turned 7°, 27° and 45° through the grid read 9 %, 12 % and 17 % high, now 0.4 %, 0.1 % and 4.5 %. Friction of NACA 0012 against a body-fitted reference: 16 % high before, 2 % now (48 cells per chord), and its drag 18 % above the reference at 0° and 1 % below at 4° (before 29 % and 13 % above). The simple airplane check reads drag coefficient 0.043 and 0.060 at 0° and 4° (before 0.045 and 0.062), lift the same.
- Limits: the rest of a wing's extra drag at 0° is pressure drag of the grid. Friction reads about 13 % low at 24 cells per chord. A sphere between Re 2,000 and 100,000 reads far too little drag, and less than before (0.11 against 0.40 measured at Re 10,000): the turbulent model keeps the flow attached, and the friction that came off had hidden part of that.
- Verification manual: rows VM-F41 to VM-F43.

## [1.912.0] - 2026-12-09

### Added

- Settings ▸ View and selection (was View and performance): Projection (orthographic or perspective), Show tangent edges, Show the view cube, Smooth camera moves, Select with a lasso and Pick distance (5 to 40 px, how close the pointer must come to a point or an edge to snap to it). The view's own switches (P and O keys, Display ▸ Tangent edges, the lasso button) keep the same settings, so Settings always shows what the view does; all of them go into the settings file and the desktop app's config folder.

## [1.911.0] - 2026-12-08

### Changed

- Wind tunnel: the grid is one step finer along the noses of wings and tail surfaces, where the surface curves sharply against its cells. Drag of wing sections comes out closer: NACA 0012 at 48 cells per chord read 45 % and 40 % above a body-fitted reference at 0° and 4°, now 29 % and 13 %; at 24 cells per chord 94 % became 59 %. The simple airplane check reads lift coefficient 0.184 and 0.529 at 0° and 4° (before 0.174 and 0.495) and drag coefficient 0.045 and 0.062 (before 0.048 and 0.075). Round bodies such as a sphere or a fuselage keep their grid. Drag of streamlined bodies is still too high at these grids, and the note in the results stays.
- Verification manual: rows VM-F38 to VM-F40 (wing sections against OpenFOAM at the app's grids, a wall friction rule that was tried and left out, the airplane again).

## [1.910.0] - 2026-12-08

### Added

- Assemblies: Route ▸ Cable lays a cable or a bundle of cables between two connection points as a smooth curve. Type each cable's name, diameter and count; the panel shows the bundle's diameter (seven cables of 4 mm make 12 mm; a bundle of mixed diameters is an estimate, marked ≈).
- Clips: with Add clips on, click flat faces in the order the cable passes them. Each click puts a clip sized for the bundle, and the cable goes through its opening; Turn turns a clip a quarter turn. A cable can also pass a clip that is already there. The cable follows its clips and its ends when components move.
- Smallest bend radius (6 × the diameter, or typed): a tighter bend is marked red in the view and named in the panel, and the cable can still be added.
- Cable lengths with a service allowance (per cent, or mm per end), a cut list with a row per cable and CSV, and BOM rows for cable by diameter with the total length, and for clips.
- Help ▸ Assemblies ▸ Pipes, tubes and cables.

Not in this release: branches (a cable route has one start and one end), clips that follow the face they sit on, a cable library, cable colours, and a cable table on drawings. The curve leaves each end along its hole and passes each clip along its opening; it is not adjusted further for the bend radius, so a low clip close to a hole can give a tight bend.

## [1.909.0] - 2026-12-08

### Added

- Assemblies: Route ▸ Pipe or Tube (Assembly tab) lays a pipe or a tube between two connection points. Click the wall of a hole or boss, a round edge or a vertex on each side; the path is drawn at once, with its centreline length, cut length and bends in the panel. ✓ adds the route as a part of the assembly (steel pipe, copper tube).
- Sizes: steel pipes DN15 to DN100 (EN 10255 medium series), copper tubes 6 × 0.8 to 54 × 2 (EN 1057), or a typed outer diameter and wall. The first hole clicked picks the size that fits it. Pipes get EN 10253-2 type 3D elbows as separate bodies, or are bent; tubes are bent with a typed radius (at least one outer diameter).
- A route's ends follow the components they start on: move or mate a component and the route is laid again. An end whose hole or edge is gone keeps its place and the route shows ⚠ in the tree.
- Right-click a route: Edit route… (size, bends, ends), Edit path (its 3D sketch) and Cut list… (straight pieces or the developed length, elbows, bends, CSV). The assembly BOM lists pipe and tube by size with the total length, and elbows by size and angle.
- Help ▸ Assemblies ▸ Pipes and tubes.

Not in this release: flanges, fittings and tees at route ends, sloped runs, hoses, a clearance check of the route, and route drawings. A route's path runs along X, Y and Z. A drawing's BOM table lists a route as a plain part. Versions before this one cannot build a part that holds a route.

## [1.908.0] - 2026-12-08

### Added

- Help for macros: in the Macros window, typing a dot after `part`, `mc`, a sketch or any other macro value lists what can follow it (Ctrl+Space lists it anywhere), with a line under the editor that shows what the command takes and which value you are typing. Arrow keys move in the list, Enter or Tab puts the command in, Esc closes the list.
- Nine more examples in the Macros window (16 in all): a bracket with fillets and chamfers, a washer and a V-belt pulley from revolves, a hex nut, slots and an open-profile tab, a standoff on an offset plane, editing an existing part (change a dimension, suppress, roll back, remove), working from the selection, and a shaft from macro values. Each example says in the console what it made.
- The Macros help page says how to get suggestions while typing, and the How macros work link in the Macros window opens it.
- The macro API reference (docs/scripting-api.md) lists every command with an example, and Download type declarations in the Macros window saves `mc.d.ts` for completion in other code editors. A test checks that the reference names exactly the commands the app has and that every example in it runs.

### Changed

- Macros: `part.cut(sketch, options)` without a depth or an end cuts through all, as `part.cut(sketch)` does.

## [1.907.0] - 2026-12-08

### Added

- Assemblies: click a distance or angle mate in the tree and its value shows on the model, between the two faces it holds. Double-click the value (or press Enter on it) to change it in the Modify box; the assembly moves when you take the value, in one undo step. A value the other mates cannot reach is refused and nothing moves.
- A hands-on test of building assemblies (`tests/human/asmbuild.mjs`, 25 checks) for 22 rows of the assembly test list that nothing checked by clicks before: hide, suppress, colour, transparency, material, rename, delete, Ctrl+click selection, repeated and edited mates, patterns, configurations, display states, undo and redo, inserting.

### Fixed

- Two new assemblies made in a row were both named Assembly1; each now takes the next free name.
- A part file that could not be inserted said only "could not be read"; the message now names the file.
- Deleting a component with mates did not say its mates go too; the question now does.
- The Undo tip said "Change Part1<1>" for fixing, hiding, suppressing, colouring, renaming and the like; it now names the change ("Fix Part1<1>", "Rename Part1<1> to Shaft pin").
- A click on a round edge of a component (the rim of a pin) in the Mate panel picked the cylinder face when it landed on the circle's seam point; a whole circle is now always taken as the edge.
- A mate that repeated one already holding the component (a second coincident of the same two faces) was added silently. It is now refused with a message that names the component.

## [1.906.0] - 2026-12-08

### Added

- Help: a Macros and plugins group with three pages. Macros covers writing, running, recording and pinning macros; Macro reference lists the whole macro API (start, part, sketch, assembly, drawing) in tables; Plugins covers installing, updating, turning off and making plugins. F1 in the Macros or Plugins window opens its page, and the Macros page has a picture of the window and a Try it button.

### Fixed

- Help: points no longer repeat their bold name right after it ("New drawing: New drawing…", Broken-out section, Dimension, Dual dimensions, Hole table), in English and Russian.

## [1.905.0] - 2026-12-08

### Added

- Drawings: Export ▸ DWG (all sheets) writes every sheet into one DWG file, each as a layout tab named as the sheet (names in any language are kept; a sheet called "Model" becomes "Model (2)", since that name belongs to the model tab). The model tab holds the sheet you are on, so a program that shows only the model still shows a sheet. Dimensions are still lines and text, not dimension objects.
- Sheet metal: Flat pattern DWG on the Sheet Metal tab, and Export DWG beside Export DXF in the Flat-Pattern panel, save the flat pattern with its outline and bend lines on the same layers as the DXF.
- Section: the Cut profile row has a DWG button beside DXF and SVG; it saves the cut curves as a 2D DWG drawing in millimetres.

## [1.904.0] - 2026-12-08

### Fixed

- Modelled (helical) thread on a long shaft: a thread running up to the end of the cylinder on a shaft with a shoulder showed "Kernel error" with a number and cut nothing; threads longer than about 65 turns cut a wrong groove or emptied the body. The thread now builds along the whole shaft, from the free end or from the shoulder, and stops at the shoulder. A 100 mm M10 thread takes about 20 s to build.
- A thread started at an edge with a shoulder beside it now runs along the cylinder, away from the shoulder.
- Springs and other sweeps along a helix of many turns: a 60-turn spring came out with about half its volume and 150 turns failed; a cut sweep along a 60-turn helix took a fraction of its groove. They are now right, and faster (60 turns in about a second).

### Changed

- A feature the geometry kernel fails on no longer shows a number. It says "The geometry kernel could not build this feature. Change its values or the faces and edges it uses, or suppress it."; a thread that cannot be cut says to try a shorter thread or a cosmetic one. Assembly, export, recognition and drawing messages say what failed in words too. The kernel's own text goes to the browser console.

## [1.903.0] - 2026-12-08

### Added

- Wind tunnel: **Boundary layer** in the Wind section. Fully turbulent (the default, as before) treats the layer as turbulent from the nose on. Free transition lets it start laminar and turn turbulent where the flow makes it, as on a smooth clean surface; it takes the **Air turbulence** of the oncoming air in per cent (0.02 to 10, a wind tunnel 0.05 to 0.3 %, outdoors 0.5 to 2 %) and needs grid level 7.
- Results with free transition: the laminar share of the surface, also per body, and **On the model ▸ Boundary layer**, which colours the laminar and the turbulent surface.
- Verification manual: wing sections with free transition against XFOIL (VM-F34, VM-F35), the sphere at Re 100,000 (VM-F36) and the Cessna 172 with free transition (VM-F37).

### Changed

- The drag statement under wind tunnel results now depends on the boundary layer setting and the grid level. Checked on 24 NACA profiles at grid level 7: drag of streamlined shapes reads about twice that of a smooth wing in clean air when fully turbulent and about 1.5 times with free transition; below level 7 it is 2 to 4 times with either setting. The words "Blunt shapes are closer" are gone: round bodies below Re 300,000 read far too low drag, and a free transition result at such a Reynolds number says so.
- Known limit: free transition does not reach the drag margin set for it (median within 20 %): the rest is pressure drag of the grid around the profile, which only cells that follow the surface would remove. A sharp nose at an angle may be taken as turbulent from the front. Not used in runs in time. Solved in the page, also in the desktop app.

## [1.902.0] - 2026-12-08

### Fixed

- Desktop app: hovering a command button showed two tooltips on top of each other, the app's own and the system's (taken from the button's hint text). The hint is now taken off as soon as the pointer reaches the button and put back when it leaves, so only the app's tooltip shows; the drawing command bar gets the same fix.
- A tooltip whose description started with the command's own name ("Shell" over "Shell: hollow the body…") no longer says it twice.

## [1.901.0] - 2026-12-08

### Added

- Drawings: Export ▸ DWG (this sheet) writes the sheet as a DWG file (2000 format) with the same lines, arcs, circles, polylines, text, layers, colours and line types as the DXF 2000 export, in millimetres. Text in any language is kept, Russian title blocks included. Limits for now: one sheet per file, dimensions arrive as lines and text, pictures and shaded faces are left out.
- Vault settings: "On release, also store a DWG of each drawing sheet" (off by default) keeps a DWG beside the PDF when a drawing is released.

## [1.900.0] - 2026-12-08

### Added

- Run a macro on many files: in the Macros window, Run on files… and Run on a folder… run the selected macro on each part and assembly file in turn. A file the macro changes is saved in place (where the browser cannot write it back, the changed copy is downloaded), a file it leaves alone is not written, and the console names every file the macro failed on, with its error and line. Stop leaves the files after the one being run as they were.

## [1.899.0] - 2026-12-08

### Added

- The desktop app for Windows and macOS, beside the Linux one: `MobiusCAD_<version>_x64-setup.exe` (Windows 10 1809 or later and Windows 11, installs for the current user without administrator rights) and `MobiusCAD_<version>_universal.dmg` (macOS 12 or later, one app for Apple silicon and Intel) come with every release. They are the same app as on Linux: files by path with Ctrl+S (⌘S) saving back, the app's own solvers for big structural and thermal factorisations and for flow, no 4 GB limit there, every core for the analyses, and nothing sent anywhere. Requirements and tests: docs/FRS-desktop-win-mac.md.
- Neither package is signed with a paid certificate, so the first start asks once: on Windows, SmartScreen says "Windows protected your PC" (More info ▸ Run anyway); on macOS, the app is signed only ad hoc, so Gatekeeper refuses it until you choose Open Anyway in System Settings ▸ Privacy & Security (or run `xattr -dr com.apple.quarantine /Applications/MobiusCAD.app`).
- On macOS the app menu holds About, Settings and Quit, Window has Minimize and Zoom, View ▸ Enter Full Screen is the system one (⌃⌘F; F11 is Show Desktop there), ⌘C/⌘V/⌘X/⌘A work in text fields through the system's own Edit items, files opened from Finder open in the app, and ⌘Q asks about unsaved documents like closing the window.
- `mobiuscad --self-test <answers.json> [file]` checks an installed app and ends: it is served by itself and cross-origin isolated, finds its cores, WebGL 2 and its own solvers, solves a small structural case and a small flow with its solvers and in the page and compares the numbers bit for bit, opens the file given and times the start. Every release runs it on Linux, Windows and macOS (Intel too, under Rosetta) before attaching the packages.
- Not there yet on Windows and macOS: the native STEP reader (it is in the Linux package): big STEP files open with the reader inside the page, as in a browser. Files dropped on the window on Windows open, but Save then asks where to save (the drop gives no path).

## [1.898.0] - 2026-12-08

### Added

- Dynamic motion studies (FRS-mechanisms DY2): Contact items. Components in a contact set can no longer pass into each other: they hit, bounce with the set's restitution and rub with its static and kinetic friction. A set takes all components or the ones ticked; mated pairs and pairs of fixed components are left out, and the panel says how many pairs it checks. Material pairs (steel, aluminium, copper, oiled steel, PTFE, rubber) fill typical values; typed values are kept as typed.
- Limit distance and limit angle mates are stops in a dynamic study: free inside their range, the component stops at the end and bounces with Limit stops bounce (0 = stops dead).
- Results: the contact force of each set against time (plot and CSV), the touching points drawn on the model at the playhead, and a line with the number of impacts and the deepest overlap.

## [1.897.0] - 2026-12-08

### Changed

- Help: the analysis pages (structural, thermal, flow, wind tunnel, board thermal maps) are rewritten as short points under section headings, with pictures of a stress plot, a mode shape, a heat map, a flow through a tube and a block in the wind tunnel, and a set-up demo. The flow page now covers fans, grilles, air inside a closed case, porous and rotating bodies, heat, flow in time and particles.
- Help: Try it on an analysis page starts a new study of that kind (structural, natural frequencies, thermal, flow, wind tunnel), the analysis switched first; with no part or assembly open it says to open one.

### Fixed

- Desktop app: links inside the app, such as Help's topic links and See also, opened the system browser at the app's own address instead of the Help topic.

## [1.896.0] - 2026-12-08

### Added

- Friction on Contact connections: a Friction μ field in the Connections row (0.2 for a new contact, with the usual values beside it; 0 = no friction). Where the faces press, friction holds them until the side load passes μ times the pressure, then they slip. The row says how much of the touching area is stuck and how much slips.
- Contact state plot in the legend: apart, stuck, slipping and not in contact, each in its own colour.
- When friction cannot hold the parts and nothing else does, the study says so and what to do (add a support, raise the friction or make the connection Bonded).
- Verification manual: three friction cases against CalculiX (all slipping, partly stuck, mostly stuck), within 1.7 %.

### Fixed

- A part pressed on a part that bends under the side load no longer stops the solve: slip now spreads from the most loaded places step by step.

## [1.895.0] - 2026-12-08

### Added

- Macros for assemblies: with an assembly open, `mc.asm` lists and changes it, and `mc.newAsm(name)` makes a new one. A macro can make parts inside the assembly (`asm.newPart`), insert components at a place and turn, move, fix, suppress and remove them, add coincident, parallel, perpendicular, tangent, concentric, distance, angle and lock mates between faces (`comp.ref(face)`), make linear and circular component patterns, and read the bill of materials. The whole run is one undo step; the mates are solved when the assembly rebuilds.
- A new example in the Macros window, Pin joint assembly: a plate with three holes, a pin mated into the first and a row of three pins.
- Macros make drawings: `mc.drawing()` opens a new drawing of the part or assembly the macro left on screen, with the front, top and side views lined up on the sheet, and `exportPdf("name")` / `exportDxf("name")` save it once the views are made. Options set the sheet size (A4 to A0, ANSI A to E), the format (ISO, ANSI, GOST), first or third angle projection, an empty sheet (`views: "none"`) and the title block's title, number, material and author. One drawing per run.
- A new example in the Macros window, Plate with a drawing: a plate with four holes, its drawing on A3, saved as PDF and DXF.

### Changed

- A macro that stops or fails now says whether the part or the assembly is unchanged.

### Fixed

- A vault name typed on the Vault tab just as the tab was shown is no longer wiped, so New vault no longer asks for a name that was typed.

## [1.894.0] - 2026-12-08

### Added

- Dynamic motion studies (FRS-mechanisms DY1): a motion study's Type can now be Dynamics. Components then move by their masses, gravity, springs, dampers, forces and torques, with motors driving as before, and Calculate simulates the whole study. Springs take two clicks on the model (stiffness, damping, free length, preload), a force one click (size, direction, turning with the component or not) and a torque one component; they are drawn on the model. Masses come from the parts' materials and can be typed per component; a component without either is named before the run starts.
- The results of a dynamic study: motor torque and power, spring and load forces, spring lengths, mate reaction forces and moments, and kinetic, potential, spring and total energy, plotted against time and saved as CSV. A line says how closely the mates were kept and how much the total energy drifted.
- Changing anything the run depends on marks the results as old until Calculate is pressed again; Stop simulation keeps what was calculated so far.

## [1.893.0] - 2026-12-08

### Added

- Help: the eight drawing pages show pictures and a demo: the drawing window with its tabs, view palette and tree, a section view made in three clicks, dimensions on the views, a tolerance frame, and an assembly drawing with balloons and a bill of materials. Their Try it buttons start the drawing command itself (Standard 3 views, Section, Detail, Dimension, Model items, Note, Tolerance, Hole callout, Centre marks, Auto balloon, BOM). Over a model, or on an empty sheet, the button says what to do first.
- Help: F1 in a drawing opens the page for the tool in use (views, dimensions, notes and symbols, hole callouts and centre marks, or assembly drawings).
- Help: a new Materials page (the library, your own materials and libraries, a material per body or component, the material of new parts) with a picture of the material picker; it opens Settings ▸ Materials or the Mass page.
- Help: the vault pages are rewritten with steps and pictures (a part saved to a vault, the vault explorer); Try it opens the Vault menu.
- Drawings: a Help button (?) in the drawing window's top bar.

### Fixed

- Help pages that read as one long paragraph (Weldments, Structural analysis, Motion, Sketches and 60 more items) are split into headed sections and short points, in English and Russian.
- Drawings: F1 did nothing while a drawing was open. It now opens Help.

## [1.892.0] - 2026-12-08

### Added

- Plugins: a `.mcadplugin` file holds one or more macro commands to share. Open it (File ▸ Open, a drop on the window, or File ▸ Plugins… ▸ Install plugin…) and a window shows its name, author, release and commands and says that it runs in the macro sandbox; nothing is installed until you choose Install plugin. Its commands then sit on the new Macros tab of the command bar, each with its own button, and each run is one undo step.
- Plugin commands can ask values (numbers, lengths, angles, a choice or a tick box) in a small window with ✓ and ✕ before they run. A value outside its limits is refused under its field; the values you used last are offered next time. Scripts read them as `mc.params`.
- File ▸ Plugins…: turn a plugin off or on, remove it (with Undo in the window) or install another. A newer release of a plugin replaces the older one; an older release asks first.
- Export as plugin… in the Macros window saves a macro as a one-command plugin file to give to others.

## [1.891.0] - 2026-12-08

### Added

- Static studies of assemblies: a new connection type **Contact** in the Study tab's Connections table. The two components press on each other but do not stick: where the loads pull them apart they open, and a gap up to the gap tolerance closes before they press. After a solve the row says how much of the face touches, with the largest opening and the highest pressure. Checked against CalculiX: a pressed stack within 0.3 %, a 0.05 mm gap within 0.1 %, a bar lifting off a plate within 7 % at the bar's end and 0.3 % on the plate's reaction (verification manual VM-S30 to VM-S33). No friction yet; a modal study takes such a pair as sliding, and a temperature load cannot be used with contact.

## [1.890.0] - 2026-12-08

### Added

- Cam follower mate (FRS-mechanisms MM2): pick the cam (a cylinder, or the side of an extruded outline of lines, arcs and splines) and a follower: a vertex or the tip of a knife edge, a roller's axis, or a flat face. The follower stays on the cam's outline as the cam turns, so a slot or guide gives its lift. A flat follower can sit on the other side with Follower on the other side. When the follower cannot reach the cam within its thickness, the Mate panel says so.
- Profile centre mate: puts the centre of one outline on the centre of another (circles, rectangles and regular polygons, as faces or circular edges), with an offset along the face normal, Flip offset and Lock rotation, which lines up their edges.
- Motion studies plot a cam follower's distance from the cam axis.

## [1.889.0] - 2026-12-08

### Added

- Help: the assembly pages show pictures and a short demo (the assembly window, a concentric mate made in three clicks, an exploded view, a motion study, the Toolbox and its fans), and their Try it buttons start the assembly command itself: Insert component, Mate, Explode, Interference, Motion study and Toolbox. Over a part, or in an assembly with too few components, the button says what to do first.
- Help: the Toolbox page now describes the fans (20 to 200 mm axial fans and 51 mm blowers with published ratings) and how a fan on a hole becomes the fan of a flow study.

### Fixed

- Help: from the second time the window was opened, every click in it counted twice. Try it could open a panel and close it again at once (the Toolbox stayed shut), and a group of topics in the tree could not be opened by a click.
- Help in Russian: on several modelling pages some points were shown under the wrong topic (the sheet metal and weldments points sat under other pages) and two points had no Russian text.

## [1.888.0] - 2026-12-08

### Added

- Record a macro: Record… in the Macros window, then work on the part as usual. The status bar says "Recording macro" and has Stop recording. Stop saves what you changed as a new macro "Recording n" and opens it: new features come back whole (so their faces keep their names), changed values as edits, suppressed and deleted features, variables and the roll back position as their own lines. Run it on another part, or on a new one when none is open. A recording with nothing done saves nothing and says so; part settings a macro cannot set yet (material, appearances) are named as not recorded.
- Macros on the quick bar: tick "On the quick bar" in the Macros window and the macro gets a button there. It runs without the window; a message says what it did, what it returned or logged, and an error has Show, which opens the macro.
- `mc.selection()` gives the faces and edges picked in the view (by click, Ctrl+click or a box) when the macro starts, so a macro can work on what you picked.
- Macro API: `part.add` keeps a feature's id and name when they are free (else new ones, and later lines follow) and takes `{ before }`; `part.edit` deletes a value given as null; `part.removeVar`.

## [1.887.0] - 2026-12-08

### Added

- Help ▸ Analysis ▸ **Accuracy and verification**: how close each analysis comes to answers known to be right (closed forms, CalculiX, OpenFOAM, measurements, XFOIL), what is not modelled yet (separating contact, laminar to turbulent transition), and a link to the verification manual. The wind tunnel's note on the drag of streamlined shapes links to it ("How this was checked").
- `docs/verification-manual.md`: every check of the structural, thermal and flow solvers in one place, with the reference, the margin and how to run it again; `docs/FRS-verification.md`: requirements and acceptance tests for the verification manual, separating contact with friction and a transition model in the wind tunnel.

## [1.886.0] - 2026-12-08

### Added

- Material libraries of your own. The material dialog lists My materials and any number of named libraries under the categories: make a new library, rename or delete it, add, edit or copy materials into it, and export it to a file or read one back. A library file keeps its name, so a file from a colleague becomes a library of its own; an older My materials file still goes into My materials.
- Settings ▸ Materials: the material new parts start with (chosen from the whole list, your own libraries included), the libraries you have with how many materials each, and a button that opens them.
- Settings ▸ General ▸ Settings file: Export settings… writes every setting and every material library into one file, and Import settings… reads it in another browser or on another computer. After an import, Undo import puts back the settings and libraries you had; a file that is not a settings file says so under the row.
- Desktop app: settings and material libraries are kept as files in the user's config folder (`~/.config/tech.aerocat.mobiuscad`: `settings.json` and `materials/<library>.json`), so they survive a cleared web cache and can be backed up or shared. A materials file put into that folder is a library the next time the app starts.

### Fixed

- Ctrl+, right after closing Settings with OK did not open it again.

## [1.885.0] - 2026-12-08

### Added

- Mechanical mates in assemblies (FRS-mechanisms MM1): **Rack and pinion** (a pinion's cylinder and a straight edge or axis of the rack; the rack moves 2π × the pitch radius per turn, the radius taken from the cylinder to start with), **Linear coupler** (one part moves along its axis or face normal by a ratio of another's travel), **Universal joint** (an output shaft turns with an input shaft at an angle, faster and slower within a turn as a real cross joint does) and **Path** (a vertex, a round edge's centre or an origin point runs along a curved edge or a chain of tangent edges; Free, a distance or a percent along it, from either end, and Follow path turns a picked axis of the part with the path). Motion studies drive a path mate's distance or percent with a motor or keys and plot the travel of rack, coupler, universal joint and path mates.

### Fixed

- A click near the seam of a round edge in the Mate panel picked the face under it instead of the edge.

## [1.884.0] - 2026-12-08

### Added

- Macros (File ▸ Macros…): write a short JavaScript macro that builds or changes the open part, or makes a new one, and run it with Run macro or Ctrl+Enter. A macro reads the part's features and variables, sets variables and dimensions, draws sketches (lines, rectangles, circles, arcs, polygons, slots), extrudes, cuts, revolves, fillets, chamfers, adds planes, suppresses and removes features, and can build the part to read its volume, mass, faces and errors. What it changes goes in as one undo step "Macro: <name>"; a macro that fails, or is stopped, leaves the part as it was and says which line failed.
- Macros run on their own, cut off from the page: no network, no browser storage, no access to the app's window, and code made from text is refused. A macro is stopped after 60 seconds of its own time, with Stop, or with Esc.
- The Macros window keeps your macros in this browser, starts from five examples (a plate with holes, a flange from variables, rounded edges, a size table, a list of the features), and imports and exports them as .js files. The functional requirements for the scripting work are in docs/FRS-scripting.md.

## [1.883.0] - 2026-12-08

### Changed

- Vault: deleting files no longer asks first. They go to the recycle bin at once, and the message names them and has Undo for 10 seconds (also after deleting several, from the panel or the vault explorer). Focus moves to the neighbouring file.
- Vault menu: every item that is off says why (Check out, Undo check-out, Get latest). Save to vault and Check in… keep the vault on screen instead of going back to Features.
- New browser vault: an empty name is refused at the field with what to type, and a name already taken says so there; nothing is made until the name is good. The message reads "Vault Shop is open".
- Vault dialogs put the first focus on the first field (Workflow no longer starts on a Delete state button) and give focus back to what opened them, or to the Vault button, after they close.
- Empty lists in the panel and the explorer say why they are empty: no files yet, no file matching the search (with Clear search) or the filters, or none in this view.
- History and notifications read as sentences ("Checked in as version 2"), in Russian too. The Workflow dialog shows state names in the UI language and its lists are wide enough for whole names.
- Row menus measure themselves before they are placed, so a menu opened at the right edge stays on screen.

## [1.882.0] - 2026-12-08

### Added

- Thermal study solved together with a flow study: the results now say how much heat the faces pass to the flow and how much of it the flow study itself counts. When the two numbers differ by more than 5 %, a warning says so, since the thermal study's own heat balance cannot show heat lost between the two studies.

## [1.881.0] - 2026-12-08

### Added

- Help: the modelling and sketch pages show pictures and short moving demos of the command at work (sketching a rectangle, dragging an extrude, picking fillet edges, placing a hole), and their Try it buttons start the command itself: with nothing open, a new part starts first.
- Help: sheet metal, weldments and surfaces pages with pictures (base flange with an edge flange and its flat pattern, a frame of structural members and its cut list, a thickened surface) and Try it buttons that start the sketch they need.

## [1.880.0] - 2026-12-08

### Fixed

- Thermal studies of a board in a closed case: with radiation on all open surfaces, the faces shut inside the case radiated straight to the room, as if the case were not there. Half of the test board's 10 W left that way, so the case stayed at room temperature and the parts read 10 K too cool. Faces that cannot see out now exchange with the case's inner walls, and only the outside radiates to the room: the case of the test board reads 34 °C in place of 30 °C, its diodes 104 °C in place of 94 °C. The results name the exchange "Inside the case: the parts to its walls".
- Air inside a closed case solved together with the thermal study: a wall cooler than the air next to it (the case, which the air warms) took almost no heat from the air, so the heat the parts gave the air never reached the case. Such a wall now takes the film from its own temperature difference.

## [1.879.0] - 2026-12-08

### Changed

- Help, the changelog, the documents and the code no longer use another CAD app's name or its own names for parts of its interface; they say "other CAD apps", "property panel", "feature tree", "command bar", "Hole" and so on. File formats keep their names (SLDPRT, SLDASM, X_T). The X_T reader inside is renamed `xt-core` / `xt-wasm`; it is still parasolid-kit's parser, credited under that name.
- Help ▸ About, the README and the LICENSE file say plainly that names of other products and companies belong to their owners, are used only to say which files MöbiusCAD reads, and that MöbiusCAD is independent and not affiliated with them.

### Fixed

- The licence notes said OpenCASCADE is shipped unmodified. They now say what is changed: the WebAssembly is unmodified, the JavaScript glue gets one change at build time, and the desktop app's file reader is built from modified occt-import-js and OpenCASCADE, with its source and changes in this repository.
- The desktop package now carries the notice for its file reader (`README.mobiuscad-import.txt`) and the licences of every Rust crate in the program (`THIRD-PARTY-RUST.txt`) in `/usr/share/doc/mobiuscad`.

## [1.878.0] - 2026-12-08

### Changed

- Help is rewritten as a large window with a topic tree, like the help of other CAD apps. Fifteen groups (getting started, viewing, measuring, sketches, part modelling, sheet metal, weldments, assemblies, drawings, vault, analysis, circuit boards, the desktop app, keyboard and mouse, about) hold 59 topics in English and Russian, with steps, tips and links between topics.
- F1 and the ? button open the topic for what is on screen (the start screen, a model, a part, a sketch, an assembly, a drawing, the analysis or thermal tabs, the circuit board view); opened again over the same thing, Help keeps the page you left.
- Pages show pictures of the app and short moving demos (moving the view, display modes, section, Smart measure). A demo plays while it is in sight and can be paused; pictures open large with a click. Nothing of Help is in the app's first download: it loads the first time Help opens, and each picture the first time it shows (then it works offline).
- Search looks through every topic, marks the words found and opens a topic at them. Back (Alt+←) returns to the page before; Previous and Next walk through the topics in order.
- "Try it" buttons on a page open what it describes: open a file, the tutorial, Settings at the right page, Section, Explode, Mass properties, Export. When one cannot work now, it says why.

## [1.877.0] - 2026-12-08

### Added

- A full test list for building assemblies (`docs/assembly-tests.md`): 182 tests from a new assembly to its drawing, each with steps, the expected result and pass numbers, and what already checks it. It takes in the earlier lists for part files, mates and motion.

## [1.876.0] - 2026-12-07

### Added

- Flow studies of assemblies: a fan from the Toolbox placed over a round hole (its frame within 15 mm of the wall) is the study's fan by itself. Its model, pressure and flow come from the library, the way it blows from how it faces, and its body is left out of the air region, so only the other openings need a click. The Openings section lists it as "Toolbox fan, blows in" or "blows out"; a fan on no hole and a radial blower (which still needs its hole clicked) are named there. All 38 axial models of the library were checked this way.
- Flow solved with heat: the grid gets smaller cells round small parts that make heat (down to a quarter of the part's size, and twice that size out to two part sizes for the air between neighbours), within a quarter of the cell limit. The results say how small the cells went and warn when a part still has under two cells across.

### Fixed

- The film a thermal study takes from a flow read too low on parts smaller than a flow cell: a 5 mm diode on a board with a fan came out 18 K hotter than in still air. The film is now never below natural convection for the face (h³ = h_flow³ + h_natural³), and with the smaller cells the diodes of the test board read 78 to 95 °C in place of 112 °C.
- A flow region with a 2 mm wall in a one-part model was reported open when the cells were larger than the wall ("the air escapes"), in the check and in the solve. Cells holding such a wall are now left out, in the check, the solve and after the grid is coarsened to the cell limit.
- An opening on a long slot let air round its long sides: the plate behind the opening is now the outline grown all round, not scaled from its middle.
- The note about a radial blower in the assembly was never shown.
- Flow results read "out of date" right after Solve together, so their pictures could not be opened.

## [1.875.0] - 2026-12-07

### Fixed

- Mass properties of parts with spline faces were off: a NACA 0012 wing (chord 100 mm, span 300 mm) read 0.4 % light and its centre of mass 0.2 mm aft, because the quick integration takes a fixed number of points per face, which is exact only on planes, cylinders, cones, spheres and tori. A shape with any other face is now also integrated span by span, and that answer is used when the two volumes differ by more than 0.01 % (the wing then lands within 0.03 % of its section's area × span; its ruled loft had read 1.3 % light). Parts made of planes and round faces are measured as before.

## [1.874.0] - 2026-12-07

### Fixed

- Modal studies of thin-walled parts read their frequencies far too high and showed them as the answer. An aluminium case 140 × 110 × 90 mm with 2 mm walls gave 1690 Hz for its lid after the three passes a modal study ran (degree 2 to 4); the frequencies were still falling by 44 % between passes. A modal study now runs up to five passes (degree 2 to 6) and stops as soon as the frequencies settle, so solid parts take no longer: the case gives 1043 Hz. When the last pass still moves a frequency by more than 10 %, the results and the report say so as a warning (set more passes, or the true frequencies are likely lower). Known limit: walls much thinner than the analysis cells (cells about five times the wall here) can still read high at degree 6. Older studies keep the passes they were saved with.

## [1.873.0] - 2026-12-07

### Fixed

- Toolbox: a screw dropped on a hole took the largest size no thicker than the hole, so a Ø10 hole got an M10, which does not pass through it. The size is now the largest screw whose ISO 273 fine clearance hole fits (Ø10 → M8, Ø6.6 → M6, Ø10.5 → M10); a hole drawn at a screw's own size keeps that screw only when no smaller one fits. Nuts and washers follow the same rule.

## [1.872.0] - 2026-12-07

### Fixed

- Structural results: a hot spot on the rim of a hole was flagged as a stress singularity ("value depends on refinement") when its peak still rose between the first passes, so the study's safety factor was read from a lower peak. Stresses in one body of one material can only grow without bound at inside (re-entrant) edges and where supports, loads, connectors or masses end; the flag is now given only to peaks near such places. An L bracket's Ø20 bore under 1000 N: 82.9 MPa, a real peak (flagged before); its sharp inside corner stays flagged. Assemblies and parts with body materials keep the old check (joints between bodies can be singular too).

## [1.871.0] - 2026-12-06

### Fixed

- Solve together (a thermal study cooled by a flow study): films read from the flow did not keep the flow's heat. A finned heatsink's fins in 2 mm gaps that the flow's cells do not resolve each took the film of the whole fin block's outline, over their full area and at their hotter roots, so the thermal study shed about twice the heat the flow carried away (a board making 28 W read 48 W off the flow's walls). Each wall cell's heat is now shared out over the model faces that lean on it, by area and by each face's own temperature above the air. A heated tube keeps the flow's heat within 0.3 %; on the finned board the films read back 75 W where the flow's walls give 89 W at the same temperatures (171 W before).

## [1.870.0] - 2026-12-06

### Added

- Desktop app: big flow models. The grid of an internal flow is now made and kept by the desktop app, and the page gets only what it draws and plots from (cell centres, sizes and shares; the faces stay in the app). Results come back in 8 MB pieces with the plot gradients as 32-bit numbers, so a 1 million cell result reaches the page in about 4 s instead of 88 s. The cell limit follows the machine's memory (40 % of it at about 3 KB per cell: about 2 million cells on a 16 GB machine; the browser keeps 400,000). Measured in the desktop app on 4 cores, laminar pipe, 100 iterations: 0.5 million cells 64 s, 1.4 million 3.2 min (app 2.6 GB, page 2.9 GB), 4 million 12 min (app 6.7 GB, page 4.9 GB).
- Flow grids: lines of sample points along each axis are tested against the model with a body that casts along that axis, so cut cells take one sorted list of crossings per line. A 4 million cell grid takes 55 s instead of 91 s in the desktop app; the page's grid builder does the same, and both still give the same grid bit for bit.

### Limits

- The desktop app holds the grid only for single parts without rotating bodies; assemblies (thin case walls are split in the page) and rotors keep their grid in the page, as do wind tunnel runs. The page itself still holds the cell centres, so past about 5 million cells the page's memory is the limit.

## [1.869.0] - 2026-12-06

### Added

- Flow analysis over assemblies: the air inside a case around a board (internal flow, fans, vents, From a thermal study) now works with an assembly open, each component tested on its own whether a point is inside it. In the desktop app the cells of an assembly's flow are still built in the page (the native grid builder takes single parts).
- Thermal results: the summary card names a component that makes no heat and touches no other part (a case around a board stays at the surroundings' temperature) and says how to see inside it; the legend says when the hottest point lies inside a part, above the top of the colour scale, which shows the surface.

### Fixed

- Flow: a wall thinner than the grid's cells (a 2 mm sheet-metal case checked with 36 mm cells) let the air through, so the region inside a case was never closed and Solve stayed off. Cells holding such a wall are now split further, and a cell that still holds air of both sides is left out. The inside of a 264 × 184 × 149 mm case with 2 mm walls now reads 6.79 L of 6.79 L at every cell size tried.
- Thermal: a heatsink with dense fins in still air read about three times too cool. Each fin was cooled as a lone plate in open air, and each fin face radiated as if it saw open surroundings. Natural convection on an upright face now takes the gap across to the face in front of it (parallel-plate channel correlation for air), and radiation counts only the share that leaves the face's own body. A comb of 20 fins 2 mm apart now reads a rise of 47 K, where a hand estimate gives 39 K and the old treatment gave 15 K.
- Flow: a fan blowing into a model against an outlet at 0 Pa ran away in the first iterations (the solver's hold on every cell took its speed from the openings' pressures, and the fan's rise was not counted, so it held nothing). The fan's rise at standstill now counts, and the fan's cells are held by the curve's mean slope while the flow is far off its operating point.
- Flow: thin gaps of air (0.4 mm under a part standing on a board) split by the thin-wall cells left rows of cells holding a few per cent of air, and the solve ran away even at a fixed inflow. Such cells finer than the wall level are now left out under a fifth full. A board with a finned heatsink in a case with an 80 mm fan now settles at 25 m³/h and 10.8 Pa.

## [1.868.0] - 2026-12-06

### Changed

- Desktop app: the wind tunnel and flows in time (pulsing inlets, a wake shedding behind a body) are now solved by the flow solver built into the app too, on every core and outside the browser. The tunnel's forces read every few iterations, the stop when the forces settle or the flow runs away, the forces at every time step, the flow through each opening and the pictures kept for playback are all made in the app, the same way the browser makes them (checked bit for bit against Chrome's solver on steady, half-model, runaway and pulsing cases). In the desktop app a sphere in the tunnel took 151 s instead of 201 s at 133,000 cells, and a run in time 171 s instead of 225 s at 80,000 cells. A tunnel with a turning body still runs in the browser.

## [1.867.0] - 2026-12-06

### Changed

- Wind tunnel: a turbulent run (Reynolds number above 2,000) now makes the cells at the model's surface twice as fine as its grid level's own, for a thinner boundary layer. A wing's drag at the usual levels was 1.5 to 3 times the reference and is now 10 to 40 % above it, and its lift comes closer too: NACA 4415 at 48 cells per chord gives Cl 0.48 / 0.85 / 1.29 at 0 / 4 / 8° against 0.43 / 0.85 / 1.20 (before 0.37 / 0.79 / 1.20), Cd 0.016 / 0.019 / 0.025 against 0.013 / 0.014 / 0.018 (before 0.024 / 0.031 / 0.041). A run takes 2 to 2.5 times the cells and 3 to 4 times as long at the same level, but a level lower now gives better numbers than the level above did: a simplified Cessna 172 at level 6 (305,000 cells, about 10 minutes per angle) gives CL 0.17 / 0.50 and CD 0.048 / 0.075 at 0 / 4°, where level 7 (760,000 cells, 25 minutes) gave 0.12 / 0.42 and 0.062 / 0.082. Slow (laminar) runs are unchanged.

## [1.866.0] - 2026-12-06

### Changed

- Desktop app: the cells of a flow study (the fluid region inside the part, its cut cells at the walls, the openings, porous shares and air pockets) are now built by the app on every core instead of in the browser. The cells come out exactly as the browser makes them, bit for bit (checked on straight, fine and tilted pipes, a leaking part, a finer level, a porous plug and closed boxes), and much faster: 247,000 cells in 5 s instead of 4 minutes, 1.24 million cells in 25 s. The cells still travel to the page afterwards, so studies of more than about 1.5 million cells wait for a later release that keeps them in the app.

## [1.865.0] - 2026-12-06

### Changed

- Desktop app: turbulent flows (k-ω SST with its wall treatment), heat carried by the flow (walls at a temperature or giving off heat, wall items, temperatures from a thermal study) and buoyancy (natural convection in closed boxes) are now solved by the flow solver built into the app too, on every core and outside the browser's 4 GB memory. Its steps are the browser's, and against Chrome's solver the numbers agree to the last digit (checked on a turbulent pipe, a large turbulent pipe with the wall layer ties, a heated pipe, an air-filled box heated on one side and a pulsing heated turbulent pipe). In the desktop app's own browser engine the last digits can differ, since its exponential and logarithm round differently. The wind tunnel and flows in time still run in the browser for now.

## [1.864.0] - 2026-12-06

### Changed

- Desktop app: flow studies without a turbulence model or heat (laminar internal flow, with fans, grilles, porous bodies and turning zones) are solved by a flow solver built into the app instead of in WebAssembly, on every core and outside the browser's 4 GB memory. It runs the very same steps as the browser's solver and gives the same numbers to the last digit (checked on the lid-driven cavity at Re 100 and 1000, a pipe, a pulsing pipe, a fan with a grille, a porous plug and a turning zone). Turbulent flows, heat and the wind tunnel still run in the browser for now; they follow in the next releases.

## [1.863.0] - 2026-12-06

### Changed

- Desktop app: the native reader also works out the exact faces, edges, areas, volumes and mass properties of an opened STEP, IGES or BREP file, on every core, right after the meshes, so exact measurements no longer wait for the browser's OpenCASCADE to read the file again (that one now reads it only for exports and drawings). A 228 MB file with 4000 parts has exact values about 10 s after the picture; before, they never arrived. The values match the browser kernel's on the test files.
- Desktop app: the reader is given the file's place on disk instead of a copy of its bytes, so it starts at once and the app needs several gigabytes less memory while a big file opens (a 228 MB file: about 5 GB at most instead of 7 to 9 GB).
- Opening a file: its header details (name, author, part counts) are read about seven times faster (a 228 MB file: 13 s → 2 s).

## [1.862.0] - 2026-12-06

### Fixed

- Wind tunnel: a wind at an angle of attack or side-slip is now solved by turning the model in a tunnel whose wind runs along its axis, instead of tilting the wind across the tunnel's faces. The tilted wind settled about ten times slower, and after the usual iterations a wing's lift read about a quarter low: a wing at 4° gave CL 0.42 where it settles at 0.62. Forces, moments, forces per body, cuts, streamlines, particle paths and colours on the model are all still given in the model's own axes. A simplified Cessna 172 (half model, grid level 6 with finer cells at the surface) now gives a lift slope of 5.2 per radian against the published 4.6 to 5.1.

## [1.861.0] - 2026-12-06

### Changed

- Desktop app: STEP, IGES and BREP files are read by a native program that comes with the app (the same OpenCASCADE reader as in the browser, built for Linux instead of WebAssembly), so a file is no longer limited by the browser's memory. The parts, names, colours and faces are the same as in the browser. A 100-part STEP opened in 6 to 8 s instead of 15 s, and files with thousands of parts no longer slow down part by part: a 228 MB file with 4000 parts opens in about 4 minutes (the browser's reader needs about 20). The desktop app reads such a file whole instead of cutting it into pieces first. The browser version is unchanged.

## [1.860.0] - 2026-12-06

### Changed

- Sketch dimensions: a new dimension's value sits centred on its dimension line between the arrows, wherever the cursor is along the line when you place it (the cursor still sets which side and how far out the line runs). When the arrows are outside a short dimension, the value sits just past the arrow on the cursor's side. A value you drag along the line stays where you drop it, and the dimension line now runs on to it, so a value outside the extension lines no longer floats away from its arrows; dragged back near its place it snaps to the middle again.

## [1.859.0] - 2026-12-06

### Changed

- Desktop app: large structural and thermal studies factorise their equations in native code on every core (Rust, outside the browser engine) instead of in WebAssembly. Results are the same bit for bit. The 4 GB limit of WebAssembly no longer caps the factor: the app may use up to 40 % of the computer's memory for a study, so models that had to fall back to the slower iterative solver are now solved directly. A cantilever with 135,000 unknowns went from 162 to 69 s in the desktop app. The browser version is unchanged.

## [1.858.0] - 2026-12-06

### Added

- Desktop app: files and folders dragged in from the file manager open as in the browser, and they keep their place on disk, so Ctrl+S saves back to the same file. A dropped folder opens the models in it (subfolders too, up to 2000 files).
- Desktop app: vaults and part snapshots that the browser keeps in its own storage are kept in the app's own folder on this computer (~/.local/share/tech.aerocat.mobiuscad/files). The Vault menu says "New vault in the app…".

## [1.857.0] - 2026-12-06

### Changed

- Structural studies make better use of several threads: the error estimate after each pass now runs on all threads, the check whether the matrix is the same as last time runs in the analysis kernel (Rust, WebAssembly), and the factorisation is set up without a slow copy loop. Results are the same to the digits shown. In the desktop app a cantilever study on three threads went from 2.8 to 2.7 s (the solve stage 215 to 150 ms); on four threads in Chrome a bracket's solve stage went from 0.4 to 0.2 s.

## [1.856.0] - 2026-12-06

### Fixed

- Revolve: a half profile closed by a line on the axis (a fuselage, a shaft drawn on its centreline) no longer turns into a thin wall of 2 mm when the Revolve opens with another line as its axis and the axis is then changed. When the sketch has no centreline, Revolve now takes a line lying on the sketch's X or Y axis as the axis first.

## [1.855.0] - 2026-12-06

### Changed

- Analyses start solving sooner, in the desktop app and in the browser: cutting the analysis cells by the part's surface (which cells are inside, cut or outside, and the points in each cut cell) now runs in the analysis kernel (Rust, WebAssembly), with the same points as before to the last digit. In the desktop app a thermal study of a small board went from 8.8 to 7.5 s on one thread (6.0 to 4.9 s on three threads) and a structural study of a cantilever from 4.9 to 4.3 s; in Chrome 9.0 to 7.4 s and 5.1 to 4.7 s.

## [1.854.0] - 2026-12-05

### Added

- Flow studies: **Rotating body** (FL5, FR-FBC-008), on the bar in the Bodies group beside Porous body. Pick a body of the part that turns (a fan wheel, an impeller, a stirrer) on the model or in the panel, its axis (X, Y or Z through the middle of the body's box) and its speed in rpm (also rad/s or Hz; a minus speed turns it the other way). The fluid in a cylinder around the body is solved in the turning frame and the body's walls move with it; the results give its torque about the axis and the power it gives the fluid. Checked against the exact torque on a sphere turning in a closed cavity: within 3.3 % at grid level 4, 5.4 % at level 2. Limits: steady frozen rotor (a wheel with few blades can read a few per cent more or less as it is turned); internal flow and parts of two bodies or more; the axis along the model's X, Y or Z; turbulent rotors not checked against measured data yet.

### Fixed

- Flow: forces and moments on walls inside cells are taken at the true surface point, so moments about an axis read right (they read about 7 % low on a turning sphere).
- Flow: an internal flow whose solve runs away is solved again, calmer (less relaxation, then first-order convection with a hold on every cell), instead of failing; the results say so. A shaft standing in a tube ran away before.

## [1.853.0] - 2026-12-05

### Fixed
- A new sketch on a standard plane turns the view to the plane at once, even right after the app starts; before, the turn waited several seconds for the geometry kernel to start. Drawing works straight away.

## [1.852.0] - 2026-12-05

### Changed

- Analyses run faster, most of all in the desktop app: four more inner loops now run in the analysis kernel (Rust, WebAssembly) with the same numbers as before, to the last digit: the first fit of the cells a part's surface cuts, the moments of each element, the surface film and radiation terms of thermal studies, and the fit of points on faces between cells. In the desktop app, a structural study of a cantilever went from 5.4 to 4.0 s on one thread, a thermal study of a small board from 9.5 to 8.0 s (6.3 to 5.5 s on three threads); in Chrome 6.4 to 5.6 s and 8.7 to 8.3 s (6.6 to 5.3 s on three threads).

## [1.851.0] - 2026-12-05

### Added

- Flow studies: **Particles** (FL5, FR-FRES-030), a section at the end of the Study tab. Dust, sand, droplets or smoke (or particles of your own diameter and density) are carried by the solved flow: their paths are drawn on the model in dark grey, the ones a wall caught end in a dot, and a table says what share left by each opening (in a wind tunnel: passed the model), stuck to or came to rest on the walls, or was still moving, with the mean time it took. Pick whether particles stick to a wall or bounce off it (with the share of speed kept), how many to follow, and which way gravity pulls (as in the study by default); the section gives the settling speed in still fluid and the Stokes number, which says how closely the particles follow the flow. The legend's Particle paths box hides and shows them. Checked against the exact relaxation of a particle (within 0.002 %) and sand settling in a laminar pipe (within 1.3 % at grid level 2). Limits: particles ride the mean flow; they do not change it, do not meet each other and are not spread by turbulence; spheres only; in a run in time, the flow of the moment shown, held still.

## [1.850.0] - 2026-12-05

### Changed
- Copies made by a circular or linear sketch pattern stay tied to the pattern, as in other CAD apps: each copy follows the original through a Pattern copy relation (in the Relations list, with its own icon), so the pattern adds no degrees of freedom and a changed original moves every copy. Delete the relation to free a copy.
- Fully define sketch places its dimensions close to the sketch: distances from the origin go in short rows just outside the sketch, a distance to the left of the origin and one to the right share a row, the shortest nearest the sketch; no label lies on a line, a circle or another label, hand-placed ones included.
- Dimension labels added while drawing move off the geometry and off other labels.

### Fixed
- Fully define sometimes moved an earlier label (a slot's radius) far below the sketch when a point level with the origin got a relation instead of a dimension.

## [1.849.0] - 2026-12-05

### Changed
- Sketches keep their shape when a dimension changes or a relation is added. A changed dimension now moves the sketch by the least change of shape, not the least movement of points: an under-defined profile grows or shrinks in proportion, lines keep their direction, arcs keep their sweep, and nothing turns over or crosses itself, even at ×50 or a fiftieth.
- The sketch's only dimension scales the whole sketch about the origin, circles, holes and points apart from the dimensioned shape too, as in other CAD apps.
- Dimensions keep the side the geometry is on: a distance, an angle or a tangent circle never jumps to its mirror solution, and an arc never swaps to its long way round. 3D sketch distances and angles to a plane keep their side too.
- A new relation moves the free item, not the drawn shape: a coincident pulls the loose point onto the rectangle's corner, and the rectangle stays put.
- Symmetric matches the ends of two lines by place, so lines drawn opposite ways round can be made symmetric about a centerline. A relation the sketch already has is accepted with a note instead of being refused as a conflict.
- A profile tied to the origin by a coincident still drags: a line or the whole profile moves as far as it can towards the cursor instead of freezing.

### Added
- Relations on three or more items at once: Horizontal or Vertical on several lines, Parallel, Collinear and Equal on several lines, Equal and Concentric on several circles or arcs, Horizontal, Vertical and Coincident on several points. One undo step; if any of them conflicts, none is added.

### Checked
- A full sketch test: 60 solver cases (shape keeping, sides, every relation and dimension, dragging, definition state) and a hands-on build of a housing plate by real clicks: an outline with a notch, chamfers and fillets, bore, hexagon, slots and holes mirrored about a centerline, symmetric and equal relations, dimensions until fully defined, big changes, extrude, edit, undo and redo, and a bolt circle by circular sketch pattern. List and results in the project's tests folder.

## [1.848.0] - 2026-12-05

### Changed
- Structural studies: the error estimate after each pass (strain energy of what the pass changed) is made by the Rust kernel instead of a script loop. Same results to the last digit. Measured on a 5-pass cantilever: desktop app 9.7 s → 4.5 s on one thread, 9.2 s → 3.8 s on three; Chrome 6.9 s → 5.9 s on one thread, 4.4 s → 3.6 s on three. In the desktop app this step took four times as long as in Chrome.

## [1.847.0] - 2026-12-05

### Changed
- Desktop app: analyses now use every processor core, as in Chrome. Measured in the installed app on 4 cores: a flow iteration of a 548,000-cell pipe takes 0.39 s instead of 0.86 s.
- Flow: a turbulent study's set-up finds each cell's wall distance much faster. In the desktop app the 548,000-cell pipe's first step took 36 s and now takes 4.5 s (Chrome: 5 s before, 5 s now); results are the same to the last digit.
- Desktop app: settings, recent documents and the model cache start empty once after this update (the app's files now come from the computer itself, a new place for stored data). Files on disk are not touched.

### Fixed
- Thermal and structural studies on several threads could stop with "E-SIM-THREADS" in a later pass of a large model (the points a pass no longer needed were missing in the helper threads). Seen in the desktop app; results on one thread and on several are the same.

## [1.846.0] - 2026-12-05

### Added
- Desktop app: a native menu bar (File, Edit, View, Help), in English or Russian as the app is. File holds the same commands as the File button, recent documents and Exit (Ctrl+Q); View has the standard views, the side panels, the theme, the language and Full screen (F11); Help opens Help, What's new, the website and About. Disabled items follow the open documents.
- Desktop app: the window opens at the size and place it had when it was closed, and closing it asks about unsaved documents first (Cancel keeps it open).
- Desktop app: links in Help and About open in the system's web browser.

### Checked
- The installed desktop app works with no network: a STEP file opens with exact geometry and nothing is fetched from outside. After updating from 1.843.0 to 1.845.0 without a network, the new version runs at once and settings and the model cache are kept.

## [1.845.0] - 2026-12-05

### Added

- **Desktop app: real files.** In the Linux desktop app, Open, Save and Save as use the system's own file dialogs and work on the files themselves: Ctrl+S writes the part, assembly or drawing back to the file it came from with no dialog and no download, and an assembly opened from a folder reads and writes its part files beside it without asking for permission. Every export (STEP, STL, PDF, DXF, pictures, reports, CSV) asks where to save it in a system save dialog. STEP, IGES, BREP and MöbiusCAD part, assembly and drawing files open in MöbiusCAD from the file manager (Open with, or as the default app), and a file opened while the app is already running goes to the open window. Limits: files dropped onto the window still have no place on disk, so their first Save asks where to save; vaults kept inside the browser are not available in the desktop app (vaults in a folder are); analyses still run on one core there.

## [1.844.0] - 2026-12-05

### Added

- Flow studies: **Porous body** (FL5, FR-FBC-007) on the Simulation bar's Flow tab. A body of the part, such as a filter, foam or a mesh pad, becomes a region the fluid flows through with a pressure drop. Type the body's thickness along the flow and one measured point (pressure drop at a speed: Darcy, the drop grows with the speed) or two (Darcy-Forchheimer, the drop grows faster at higher speeds); the panel shows the fitted coefficients, and the body is drawn on the model. A plug flow across a slab reads within 1 % of the exact drop, and a plug filling a pipe within 3 % of the Darcy-Brinkman solution at grid levels 1 to 3. Limits: internal flow only; the part needs two bodies or more, with at least one left solid; the medium has the same resistance in every direction; the wall friction inside the porous body is kept (Darcy-Brinkman); a very resistive body in a fast flow that does not settle is solved again with a steadier treatment, which can read the drop about 10 % low.

## [1.843.0] - 2026-12-05

### Added

- **Desktop app for Linux.** Every release now also carries `mobiuscad_<version>_amd64.deb`: the same app in its own window (Tauri on the system WebKit), with every file inside the package, so it starts and works with no network. It is published in the kothf APT repository (`sudo apt install mobiuscad` once the repository is added, see the README) and installs on Ubuntu 22.04 and later, Debian 12 and Linux Mint 21 and later. Limits of this first version: analyses run on one core in the desktop window (the system WebKit gives the page no shared memory between threads), files open and save through the same dialogs as in the browser, there is no native menu bar yet, and there are no Windows or macOS packages.

## [1.842.0] - 2026-12-05

### Added

- Structural studies: a new load, **Pressure from flow** (FL5, FR-FCPL-010), in the Loads menu. It takes the wall pressure of a solved flow study and puts it on every face the fluid touches: no faces to pick. The panel names the flow study and says whether its result is solved and fresh; a change to the flow makes the structural results out of date, and Solve asks for the flow study to be solved first. Checked against Lamé's thick tube and a linear pressure field (within 3 %). Limits: one way (the part's bending does not change the flow), pressure only (no wall friction), parts only, steady flow, and the flow must be solved in this session.

### Fixed

- Flow studies with a pressure opening at a high absolute value (for example 1 bar) no longer fail: the solver now works relative to the lowest opening pressure and adds it back to the results.

## [1.841.0] - 2026-12-05

### Added

- Flow studies: an inlet's flow or speed can change over time. In the opening's panel, Over time offers a sine wave (swing in per cent and a period) or an expression of t. A new Time section steps the flow in time for a set flow time (three periods by default). The results then show each opening's mean flow, the range it swings between and its period over the last whole swings, a chart of the flows over time and a CSV of them. The cut plane and streamlines can be played and saved as a GIF, as in the wind tunnel. Checked against Womersley's solution for flow between plates: amplitude within 1 %, phase within 0.3°.
- A run in time has no temperature yet: with Heat in the flow on, the study says so and Solve waits.

## [1.840.0] - 2026-12-05

### Changed

- Wind tunnel in time: the fine cells behind the model now run four model lengths instead of two, so the swing of the wake keeps its real rate. A cylinder at Re 100 now sheds at a Strouhal number of 0.161 to 0.163 (measured 0.165; 0.145 before).

## [1.839.0] - 2026-12-05

### Added

- Flow analysis: **wind tunnel in time** (FL4, FR-FSOL-020, FR-FRES-020). The Study tab of a wind tunnel has a *Time* section: *Step the flow in time* fills a flow time in which the wind passes the model 60 times and says about how many steps that is. One Solve then steps the flow (second-order in time, the status line counts the flow time and steps); the results give the forces as means over the second half, the Strouhal number and swing frequency of the lift (or *None: the lift does not swing*), how far Cd and Cl swing, and a chart of Cd, Cl and Cs over time, with *Save the forces over time as CSV*. The plots get a time slider, *Play* and *Save as GIF* to step through the run. A run in time and a sweep do not go together. Checked on a cylinder at Re 100 in the tunnel: Strouhal 0.14 to 0.15 (measured 0.164), Cd 1.34 to 1.37 (1.33); a round body sheds its wake only from about 24 cells across it, so at the coarse levels the lift may not swing.
- Flow solver: stepping in time for internal flow too (`FlowSettings.transient`, BDF2), checked against the Schäfer–Turek 2D-2 cylinder.

## [1.838.0] - 2026-12-05

### Added

- Flow analysis: **radiation between faces with the flow** (FR-FHT-004). Once *Heat through the part…* has made the part's thermal study, a gas flow (air, nitrogen, helium) shows *Radiation between faces…* under the link to that study: it opens the part's study with a *Radiation between faces* item started, so faces that see each other across the air also trade heat by radiation, on the thermal analysis's own view factors. Solve runs the flow and the part in turn as before. Liquids get no such link: they absorb infrared.
- Flow analysis: **From thermal study** (FR-FHT-005). With a thermal study of the part, the flow bar's *Study* group and the flow start card offer it: a new flow study of air named *Air of …*, heat on, its walls at that thermal study's temperatures, the air starting at its ambient and gravity pulling its way. Pick the openings, or *Air inside* for a closed box; once the region closes, the thermal study gets convection with this flow's film on the faces the air touches (one undo step), and Solve runs the flow and the part in turn. Fan and grille items of the thermal study are not turned into openings: pick those holes on the flow side.

## [1.837.0] - 2026-12-05

### Added

- Toolbox fans for **DIY builds**: 3D printer fans (Sunon 3010 and 4010 at 12 V, NMB 4010 and Sunon 4020 at 24 V), Noctua NF-A4x20 (also the 5 V version for single-board computers), NF-A6x25 FLX, NF-A8 FLX, NF-R8 redux, NF-B9 redux, NF-A14, NF-P14s redux and the 200 mm NF-A20 5V, and Arctic P8 and P14. Frames now go up to 200 mm.
- Toolbox: **radial blowers 5015** (Delta BFB0512HH and BFB0524HH, Sunon MF50151VX, Mechatronics B5015E24B) with their ratings, as a part with its scroll, inlet and outlet. In a flow study a blower is picked on a fan opening at its outlet; its pressure follows a typical radial blower curve, which holds up longer than an axial fan's.

## [1.836.0] - 2026-12-05

### Added

- Flow analysis: **closed enclosures**. A flow study with no openings can now be the air sealed inside a box (natural convection, FR-FHT-003). *Air inside* at the end of the *Openings* group on the bar: press it and click the box. A click on its outside finds the air behind that wall; a click on an inside face seen through a section finds the air in front of it. An orange dot marks the air found, the *Region* line says *Closed enclosure* with its volume (or that no closed air is there), and the air shows as a row under *Openings* that its × takes away. Solve then asks for what such a study needs: heat on, with gravity, and at least one wall at a set temperature for the heat to leave by. *Starts at* is the air's temperature before the walls warm it. Checked against the 3D cube of Fusegi et al.: at Ra 1.1 × 10⁴ the Nusselt number is 2.11 (2.18 published) at accuracy level 4; the default level 2 reads the heat through the air 15 to 30 % high, so raise the level for a number to rely on.

### Fixed

- Flow analysis: the fluid region is checked again when the model changed on another tab (it kept the region of the model before the change until a study setting changed).

## [1.835.0] - 2026-12-05

### Added

- Toolbox: **fans**. A new *Fans* category holds 22 axial fans in frames from 20 to 140 mm: Noctua (NF-A4x10, NF-A6, NF-A8, NF-A9, NF-A12x15, NF-A12x25 and its G2, NF-F12, NF-S12A, NF-P12 redux, NF-A14x25 G2), Sunon Maglev (20, 25, 30 and 40 mm), Delta AFB0412HHA and Arctic P12. Each card lists airflow, static pressure, speed, noise and power from the maker's data, with its source. The part has the real frame, bore, hub and mounting hole pattern (simplified blades), is glass-filled nylon, and carries the ratings in its custom properties; every model of a frame size is a configuration.
- Flow analysis: a **fan opening can take a fan from the library**. Its highest pressure and free flow are filled in, and its pressure falls along a typical axial fan curve through those two numbers instead of a straight line (makers publish the curve only as a picture). The panel marks the frame size that fits a round hole. Typing a number goes back to your own values.

## [1.834.0] - 2026-12-05

### Added

- Flow analysis: **walls with a heat of their own**. In a flow study with heat, *Wall heat* on the bar (or *Add walls with their own heat…* under *Heat*) opens a panel where you click the faces the fluid touches, then give them a set temperature, a heat in all (shared over those faces by area), a heat per area, or insulation. Each such group is a row under *Heat* that you can open again or delete; the walls condition above it then applies to the *other walls*. Picked faces are shown on the model in orange. A face can belong to one group only, and a click on a picked face takes it out again.
- Flow analysis: **heat through the part**. Under *Heat* in an internal flow study, *Heat through the part…* makes a thermal study of the part that solves with the flow: its convection takes the flow's film on every face the fluid touches (never the outside or the end faces), and the walls' heat conditions move onto the part (a set temperature holds those faces, a heat goes into them). The flow's walls then take the part's temperatures, and the flow's *Solve* opens the part's study and runs the two in turn until they settle. Add the part's heat sources and its outside cooling in that study (*Open the part's heat sources and cooling*).

### Fixed

- Flow and thermal studies solved together: the film is now read along long faces (a bore's faces run its whole length, and one value per face missed the water warming on its way through), and the rounds go on until the hottest point moves less than 2 % of the part's spread of temperatures (at most 0.5 K). A tube a few kelvin over its water now gives the water 11.4 W of the 10 W it makes, where it gave 14.6 W.

## [1.833.0] - 2026-12-05

### Added

- Flow and thermal analysis: **solve the two together**. The walls of a flow study with heat can now take their temperatures from a thermal study (*Walls* ▸ *From a thermal study*): each wall sits at the temperature that study found next to it. When that thermal study's convection takes its film from the same flow study, the thermal study's *Solve* runs both in turn: the flow with the part's temperatures, then the part with the flow's films, round after round until the hottest point moves less than 0.5 K (at most five rounds). The status line says which round is running, and the results say how many rounds it took and whether the temperatures settled. A first round with no flow result yet starts from a plain film of 10 W/(m²·K).

## [1.832.0] - 2026-12-05

### Added

- Thermal analysis: **cooling from a flow study**. Convection in a thermal study can now take its film from a solved flow study of the same part (*Cooling by* ▸ *From a flow study*). Each face gets the film coefficient and the air (or water) temperature next to it from the heat the flow study's walls gave its fluid, so the fluid warms along the way as it did there, where a fixed film coefficient takes it at one ambient temperature everywhere. The flow study needs heat turned on with its walls held at a temperature or given a power. When the flow study or the model changes, the thermal results say they are out of date, and the thermal study asks for the flow study to be solved again first.

## [1.831.0] - 2026-12-04

### Added

- Flow analysis: **fans and grilles**. An opening of an internal flow study can now be a *Fan* (blowing in or drawing out) or a *Grille* (a vent open to the air around). A fan takes the two numbers of its data sheet, the highest pressure and the free flow; between them its pressure falls in a straight line, and the solve finds the flow where that line meets what the model resists with. A grille takes how much of it is open in per cent (or its loss coefficient, typed as `K 4`) and takes that many dynamic pressures from the flow passing it. The results table says what the fan adds and what the grille takes. Both are on the Simulation bar (*Fan*, *Grille*) and in the opening panel's *Type* list.

### Fixed

- Flow analysis: fluid coming **in** through an opening held at a pressure (a study driven by pressures, a fan blowing in) could run away to nonsense or never settle. Three causes are fixed: a thin layer of grid cells left under an opening's plane is now joined to the cells behind it, the distance from a cell to its opening is taken from the middle of the cell's fluid, and turbulence coming in through such an opening is that of the surroundings.

### Changed

- Flow analysis: fluid drawn **in** through a pressure opening or a grille now starts from rest at the pressure typed (a total pressure), so it loses its dynamic pressure on the way in, as air drawn from a room does. Flow leaving through such an opening meets the typed pressure as before. Studies driven by pressures alone give a little less flow than before (about a tenth less in a short tube).

## [1.830.0] - 2026-12-04

### Changed

- Flow analysis, wind tunnel: **wings read much closer**. Wall friction in a turbulent flow no longer depends on how the surface crosses the grid cells: thin slivers of cells at the surface are tied to their neighbours. On the set of 24 NACA profiles the lift is now within 0.033 of the reference on average (0.091 before) and 0.085 at worst (0.261 before); thick profiles no longer lose a quarter of their lift. Drag still reads 15 to 50 % high, now evenly (it was 0 to 107 %), and the note under the results says so. The table is in `docs/flow-naca.md`.

## [1.829.0] - 2026-12-04

### Added

- Flow analysis: **heat in the flow**. An internal flow study has a new *Heat* section: turn on *Solve the temperature too*, say at what temperature the fluid comes in and what the walls do (pass no heat, are held at a temperature, or give a number of watts in all or per area). The results show the heat the walls give the fluid, the coolest, warmest and mean fluid temperature, and the cut plane can be coloured by temperature. With gravity picked, warm fluid rises. The condition is the same on every wall for now.
- Wind tunnel: a note under a turbulent result says how far to trust streamlined shapes at this grid. It comes from a new check on 24 NACA wing profiles (`docs/flow-naca.md`): thin profiles read their lift within 0.04 of the coefficient, thick ones lose up to a quarter of it and drag reads high.

### Fixed

- Flow analysis: curved surfaces are no longer seen as facets by the solver. The open area of every cut cell is now measured exactly, which halved the pressure drag of a wing and made the pressure drop of a round pipe converge faster with the grid (0.6 % off at 12 cells per radius, 0.1 % at 16).
- Wind tunnel: a thin trailing edge is no longer missed by the grid refinement (it stayed in coarse cells and gave erratic drag).
- Wind tunnel: a turbulent run now ends when the forces are steady, not when a residual happens to pass; wall friction is taken at the distance of the fluid's middle in cut cells; very thin cut cells no longer flip.

## [1.828.0] - 2026-12-04

### Changed

- Starting another command while a feature's panel is open no longer throws that feature away: a panel you have picked or typed in is applied as ✓ would apply it, and a message says so; one that is not ready yet stays open and says what is missing. A panel left as it opened just closes. The same goes for a study's support or load panel when you pick another study command or Solve.
- Enter in a study's support or load panel takes the value you typed and closes the panel, as ✓ does; Esc cancels.
- Clicking right on the rim of a small hole picks the round edge, not a quadrant point beside it. A quadrant point that is picked is called so on the measurement card, not "Vertex".
- While sketching, Extrude, Cut, Revolve and Exit sketch keep their names when the command bar runs short of room and shows only icons.
- The sketch's status says when nothing is drawn yet (an empty sketch was called fully defined), and the status bar writes its state in the same words as the sketch panel, with the degrees of freedom left.
- The rectangle, centre rectangle, circle and line prompts say that sizes can be typed after the first click.
- In an assembly, the status bar says what to click while Mate or another command picks in the view, and a measurement left from before the command is cleared.
- Drawing exports say the name of the file saved.

## [1.827.0] - 2026-12-04

### Added

- Help has a **search box**: type a word and every matching line from all the Help tabs is listed; click one to open its tab at that line.

### Changed

- A feature panel takes the keyboard when it opens, so Tab goes on from the panel instead of from the top of the page. The view keys (arrows, F and the rest) still work while the panel itself has the focus.
- The File menu says why a greyed item cannot be used (no document open, a drawing is open, an opened model file is kept as it is).
- After a dialog opened from the File menu closes, the focus goes back to the File button.
- Small buttons (menu arrows, document tab ✕, PCB layer eye and colour, the heads-up view buttons) are at least 24 × 24 px, so they are easier to hit.
- The command bar keeps one height in a part and in its sketch, so the view no longer jumps by a few pixels.
- Clearer wording in Settings (Autosave, mouse wheel, length unit), the Export formats and the Vault menu.
- Notifications are announced by screen readers; the "No material" button of a study has readable contrast.

## [1.826.0] - 2026-12-04

### Added

- Wind tunnel: colours on the model. After a solve the part's own faces are coloured by the **pressure coefficient** (Cp: 1 where the wind stops on the nose, negative where the air speeds up) or by the **wall shear** (Pa). The plot legend has a new choice, *On the model*: Pressure coefficient, Wall shear or Nothing, with its own colour scale beside the cut plane's.
- Wind tunnel: **Moments about**. Reference values has a new choice of the point the roll, yaw and pitch moments are taken about: the middle of the model, the origin, or a point you type (x, y, z in mm). Changing it moves the moments at once, with no new solve; a sweep's table and chart follow.
- Wind tunnel: forces and moments **along the model's X, Y, Z**, in a fold-out under the moments table.
- Wind tunnel: **y⁺ of the wall cells**. A turbulent result says how much of the model's surface has wall cells in the range the wall treatment is weakest in, with a hint to pick a finer grid level, and the colours on the model can show y⁺.

## [1.825.0] - 2026-12-04

### Added

- Wind tunnel: forces per body. When the part has several bodies (a wing and its flap, a car body and its spoiler), the results get a **By body** table with the drag, lift and side force on each body, named as in the Bodies folder. The coefficients, on the study's reference area, are in each row's tooltip; the forces add up to the totals above.

## [1.824.0] - 2026-12-04

### Added

- Wind tunnel: sweeps. The Study tab of a wind tunnel study ends with a **Sweep** section: vary the angle of attack, the side-slip angle or the wind speed from one value to another by a step, and one Solve makes all the runs (up to 25).
  - The section lists the runs before you solve. A step of 0, too many runs, an angle past 45°, an angle of attack over a ground or a side-slip with a symmetry plane are said in the section and on the Solve button, with what to change.
  - While solving, the status line counts the runs. Afterwards a table and a chart show Cd, Cl, Cs and Cm against the swept value, and **Save the curve as CSV** writes them with the forces and the Reynolds number.
  - The force tables and the plots below are of the last run; the study's own angle and speed are not changed.

## [1.823.0] - 2026-12-04

### Added

- Wind tunnel: wind at an angle. The Wind section has two new fields, **Angle of attack** (the wind tilts towards up, so it meets the model from below) and **Side-slip angle** (the wind turns sideways, as a crosswind does), each from −45° to 45°.
  - The wind arrow on the model turns with the angles, and the frontal area, blockage and Reynolds number follow the wind as it really blows.
  - Drag is measured along the wind itself, lift and side force square to it; the results say so and name the angles.
  - The tunnel gets room sideways for the wake of a tilted wind, and the cut plane and streamlines follow it.
  - Over a ground the wind stays level: the angle of attack is switched off there and says why. A symmetry plane is offered only while the wind lies in it, and is removed, with a note, when an angle turns the wind out of it.
  - Checked on a sphere (same drag at any angle, within 3 %) and on a box in a 20° crosswind against the same box turned 20° in a straight wind (drag within 1 %, side force within 8 % on the coarsest grid and 3 % on the fine one).

## [1.822.0] - 2026-12-04

### Changed

- Flow analysis: picking the openings went through its own hands-on test list (a block with a drilled hole, a tiny hole, a square port, a blind hole and a side hole; a tube with a hole across it). What changed:
  - An opening is called a **hole** everywhere, not a "pipe end": any hole in the part will do, a drilled one too.
  - Looking into a hole takes the mouth you look through. Clicking the wall of a hole takes its nearer end. On a flat face a hole is taken only near its rim; a click far from every hole no longer picks the nearest one, it says to click nearer.
  - A blind hole is taken by its mouth, never by its floor.
  - A hole that opens on a curved surface is not taken, and the click says so and what to click instead.
  - The panel says what was picked: **Round hole Ø 12 mm**, or **Hole of 100 mm²** for another shape. After moving an opening to another hole the cursor is back in the value field.
  - An opening that no other opening reaches (a blind hole, a separate passage) is named in the Region line as a dead end, with what to do about it. Before, the study only said the region was not closed.
  - When a model edit removes an opening's hole, the opening says so and offers **Pick again**. Before, it could jump to a neighbouring hole.

## [1.821.0] - 2026-12-04

### Changed

- Flow analysis (through a part and the wind tunnel) went through a full UI/UX test list of 115 rows, by hand on the packaged app; what it found is fixed:
  - A value that cannot be read (density, viscosity, wind speed, tunnel room, reference area and length, an opening's flow, speed or pressure) now stays in its field, marked, with a message under it that says what to type. Before, a note flashed in the corner and the field went back to the old value.
  - In the opening panel **Enter** takes the typed value and accepts the opening, and **Esc** cancels, also while the cursor is in a field.
  - The keyboard stays where the work is: after ✓, ✕, Delete, **Make the tunnel larger** and closing the plot panel the focus goes to the row or the field concerned, not to nowhere. **Ctrl+Z** works straight after such a change.
  - The Flow, Thermal and Structural switch moves with the arrow keys.
  - A click on empty space while an opening is being placed says what to click.
  - For screen readers: the edit and delete buttons name their opening, the results tables have names and headers, a disabled command says why, and help that was only in a tooltip is read with its field.
  - Changing the wind, the up direction or the ground so that the symmetry plane no longer fits now says that the plane was removed.
  - The set-up cannot be changed while a solve runs (fluid and delete buttons were still live).
  - Warnings carry a sign, not only a colour. Long row names in the forces table wrap in Russian.


## [1.820.0] - 2026-12-04

### Added

- Wind tunnel: **Symmetry plane** in the Tunnel section. When the model and the flow are the same on both sides of a plane along the wind (through the origin, or the middle of the model), only the half on the + side is solved: about half the cells and half the time. The plane is drawn in purple on the model, the forces and moments are given for the whole model, and the side force is zero. Half a sphere reads the whole sphere's drag within 0.02 %.

### Fixed

- Wind tunnel: a part on a fixed ground in a turbulent wind read about a third of its drag, and less the more room the tunnel had ahead of it. A slow zone a dozen model heights long grew on the ground ahead of the part. A low block in air at 10 m/s now reads Cd 0.74 on a fixed ground against 0.79 on a moving one (0.25 before).

## [1.819.0] - 2026-12-04

### Added

- Flow analysis: wind tunnel studies in the app. On the Simulation tab pick Flow, then **Wind tunnel**: the study blows air over the part and gives the forces on it. Set the wind speed (10 m/s, 100 km/h, 60 mph) and the model axis it blows towards; a green arrow on the model shows the wind, and the Study tab shows the Reynolds and Mach numbers as you type.
- Ground: none (free air), fixed like a tunnel's floor, or moving with the wind like a road under a vehicle, at the model's lowest point; **Up** is the direction lift is counted along.
- The tunnel is drawn as a box around the model and **Show tunnel** zooms out to it and back. Its room ahead, behind, to the sides and above is typed in model lengths. The Study tab shows the tunnel's size and the blockage; above 3 % it warns and **Make the tunnel larger** moves the walls out.
- Reference area and length for the coefficients; left empty they are the frontal area (the model's shadow along the wind) and the model's length along the wind.
- Results: drag, lift and side force with Cd, Cl and Cs, the roll, yaw and pitch moments with their coefficients, the share of the drag that comes from pressure, the regime, the highest speed and the blockage. When the wake sheds and the flow does not settle, the tab says the forces are means and how far the drag coefficient swings.
- A solve that runs away (a tight tunnel on a coarse grid can) is stopped and made again with more numerical damping, and the results say so.
- The cut plane and the streamlines are drawn around the model: the plane covers one model length ahead and three behind, the streamlines start upstream of the model, and the model hides what lies behind it.

## [1.818.0] - 2026-12-04

### Added

- Flow analysis, wind tunnel, solver side (not in the app yet; its panel comes in the next release). A tunnel is built around the model on its own: 3 model lengths ahead, 8 behind, 3 beside and above, the wind along a model axis. The ground can be absent, fixed, or moving with the wind (the model then stands on it). The air around the model is found from outside, so hollows inside a model hold no air.
- The solve gives the force and moment on the model split into pressure and friction, drag, lift and side force, and the coefficients Cd, Cl, Cs and Cm on the frontal area, which is measured from the model's shadow along the wind (or on an area and length you give). Blockage, the share of the tunnel's section the model fills, is reported.
- A wake that never settles (bluff bodies above a Reynolds number of about 200) gives forces as the mean over the last 200 iterations, with how far the drag swings about it.
- Checked on a sphere: drag at Reynolds 100 within 2.5 % of the published curve on the second grid level of seven (1.8 % on the third); Reynolds 300 and 1,000 within 3 % and 7 %. At Reynolds 10,000 the k-ω SST model reads 10 to 25 % low, since it takes the boundary layer as turbulent from the start (a transition model is the cure, planned as an option).

## [1.817.0] - 2026-12-04

### Added

- Flow analysis: plots. After a solve the model shows a **cut plane** through the fluid coloured by speed and **streamlines**, the paths the fluid follows from the openings it enters through; both are seen through the part. A panel at the bottom right of the view holds the colour scale, switches it between Speed and Pressure, turns the plane square to X, Y or Z and slides it through the model (the arrow keys move it in small steps), and turns the plane or the streamlines off. × hides the plots and **Results** on the bar brings them back; once the study changes they go until it is solved again (FR-FRES-010/011).

## [1.816.0] - 2026-12-04

### Added

- Flow analysis, first step in the app: **Flow** is the third analysis on the Simulation bar, beside Structural and Thermal (parts only for now). **New study** starts a flow study with water; the Study tab lists the fluid (air, water, sea water, glycol, oils, nitrogen, helium, or your own density and viscosity), the fluid region and the openings.
- Openings are made by clicking: point at a pipe end or the end face of a bore and its lid lights up, click and the Opening panel asks for the condition. The first opening starts as an inlet flow rate, the next ones as outlets open to the atmosphere; inlet or outlet velocity, flow rate and pressure are there too. Values take units as typed (2 L/min, 0.5 m³/h, 10 CFM, 1.2 bar).
- The fluid region is checked after every change. While it is not closed, a red line on the model shows where the fluid still gets out, so the missing opening is easy to find. Once closed, the Study tab shows its volume and **Show region** draws it inside the part. The openings are checked as well: a way in and a way out, flow rates that balance.
- **Solve** runs the study in a worker on all cores: the status bar shows the stage, the iteration and how far the solve is, with Stop. From the openings and their conditions it makes the grid and picks laminar or turbulent flow by the Reynolds number. The Study tab then shows the pressure drop, the flow through the part, the highest speed, the regime with its Reynolds number, and each opening's flow rate, mean speed and pressure. **Grid level** (1 to 7) under Accuracy trades time for detail. Results are marked out of date when the study changes.
- A flow driven by two pressures alone, and one with every opening's flow given, solve too: fluid that comes in through a pressure opening brings its momentum, and outflows are trimmed so that they equal the inflows on the grid.
- Plots of the flow (cut planes, streamlines) come in the next releases.

### Fixed

- Flow solver: a pipe near Reynolds 2,000 on cube cells went to infinity or never settled. The cause was the wall shear formula of thin cells at the wall that reads a point further in; studies use the plain formula with a little inertia on every cell, which settles in 30 to 250 iterations at every grid level.

## [1.815.0] - 2026-12-04

### Added

- Flow analysis (solver only, not in the app yet): the fluid inside a model. Lids close the model's openings: a click on a flat end face gives the bore's outline, a click on the bore gives its end circle. The fluid region is what the lids reach inside the model; closed pockets no lid reaches are left out and counted. A region that runs on to the outside is a leak, reported with the path from a lid to the outside through the gap. Lids carry inlets and outlets in any direction, not only along the grid. A tube modelled as a part, with lids on both ends, gives the laminar pressure drop within 2 % of theory, also when the tube is turned against the grid.

## [1.814.0] - 2026-12-04

### Fixed

- Flow analysis (solver only, not in the app yet): a turbulent pipe made of cube cells never settled. The thin slivers of cells that the wall cuts off flipped between flowing forwards and backwards on every iteration. Cut cells less than half full now get a little inertia, which is nothing once the flow has settled, so answers are the same and the slivers come to rest.

### Added

- Flow analysis: the solver runs in its own worker in the browser, with helper threads, so that it can be timed there (`tests/human/flowtime.mjs`). A 548,000-cell turbulent pipe in Chrome on four threads: 3 s for the grid, 4 s for the first iteration, then 0.23 to 0.3 s per iteration; it converges (residuals 10,000 times smaller) in 1,213 iterations, 6.1 minutes.
- Flow analysis: report of the solver spike, `docs/flow-spike.md`: what was built, accuracy on ten benchmarks, speed, known gaps, and the two decisions (finite volume on CPU threads; no GPU for now).

## [1.813.0] - 2026-12-04

### Changed

- Flow analysis (solver only, not in the app yet): the pressure solver's multigrid visits its coarser levels twice (a W-cycle on levels 1 to 5). A pressure solve of a 548,000-cell turbulent pipe now takes 4 to 7 conjugate gradient steps where it took 14 to 25, and the first one 20 where it took 73; an iteration takes about 0.33 s on four cores, against 0.45 s. Results moved in the last digits.

## [1.812.0] - 2026-12-03

### Changed

- Flow analysis (solver only, not in the app yet): the solver's loops now run on all processor cores, and give the same numbers bit for bit whether one thread or several work on them. The loops also exist in Rust / WebAssembly on memory the threads share, again with the same numbers as the TypeScript ones. A 548,000-cell turbulent pipe takes 0.45 s per iteration on four cores, against 3 s before (1.3 s on one core).
- Flow analysis: setting up a turbulent case of that size took 6 minutes (the distance from every cell to the nearest wall); it now takes a few seconds.
- Flow analysis: Gauss-Seidel sweeps go through the cells colour by colour (cells of one colour share no face), which is what lets threads share them. Results moved in the last digits.

## [1.811.0] - 2026-12-03

### Changed

- Big STEP files open about twice as fast on computers with 4 or more cores: a STEP file of 8 MB or more is cut into pieces, one per core (up to 4, one core left for the page), that are read at the same time and joined into the same model one read gives (same tree, names, colours and parts, in the same order). A 108 MB file with 2000 parts showed its picture after 38 s instead of 81 to 98 s. A file whose geometry is mostly one part (one big plate) is still read whole.

## [1.810.0] - 2026-12-03

### Fixed

- Russian UI: the part status line wrote the rebuild time as "ms"; it now says "мс".
- Russian UI: new study items (supports, loads, heat sources, cooling, connections) were named in English ("Fixed 1", "Force 1"); they are now named in the language shown when they are made. Items made before keep their names.

### Tests

- `tests/human/russian.mjs`: opens the start screen, File menu, Help, Settings, every part command and flyout item, the sketch tab, the structural and thermal commands, the assembly tools and a drawing in Russian and lists English text left on screen (report `russian-left.md`). Brand and standard names (McMaster-Carr, ASME) are allowed.

## [1.809.0] - 2026-12-03

### Added

- Flow analysis (solver only, not in the app yet): the turbulent backward-facing steps are now checked against OpenFOAM with the same k-ω SST model (`bench/flowstep-openfoam.sh`). Our reattachment lengths are within 3 % (Re 5,100) and 4 % (Re 36,000, finest grid) of OpenFOAM's; the 20 % gap to the measurement at Re 5,100 is the model's own.

### Changed

- Flow analysis: the pressure solver groups cells along their strongest links on stretched grids, a third fewer steps per solve there.
- Flow analysis: the pressure solver keeps its coarse grids for the whole solve instead of making them again every iteration (a 100,000-cell case went from 0.20 to 0.13 s per iteration). Its sparse loops also exist in Rust / WebAssembly with the same results bit for bit; on one thread they are no faster than the TypeScript ones, they are there so the solver's arrays can be shared between threads next.

## [1.808.0] - 2026-12-03

### Fixed

- A tab left open while a new version was published stopped working: the new version's offline copy replaced the old one at once, so the old tab could no longer load its own parts (opening a drawing failed). The old copy is now kept while another window still uses it, and the tab says "MöbiusCAD 1.808.0 is ready." in the status bar with a **Reload** button.
- Modelling offline failed with "The geometry kernel stopped" when the app had been opened online only briefly: the geometry kernel was kept for offline use only after modelling had been used once. It is now downloaded into the offline copy soon after the first start, and when it is missing offline the message says to connect once.
- A browser that cannot start 3D graphics (WebGL 2) showed an empty page. It now says so and what to try.

### Added

- Hands-on checks in other browsers (`tests/human/browsers.mjs`, `HT_BROWSER=firefox|webkit`) and of the offline copy and updates (`tests/human/pwa.mjs`, `offkernel.mjs`).

## [1.807.0] - 2026-12-03

### Fixed

- **Revolve**: the axis may now run through the profile, as in other CAD apps. The axis line is construction: the profile is cut along it and each side is turned on its own, so a circle revolved about one of its radii (or about any line through it) gives a ball. The same goes for a part turned less than 360° and for **Revolved Surface** (a line crossing the axis gives two cones meeting at it). This used to fail with "The revolve failed. Is the profile crossing the axis?", even when the axis line was drawn outside the circle but pointed through it.
- **Revolve**, **Extrude**, **Cut** and **Revolved Surface**: a sketch holding only one line (an axis drawn on its own) took over as the profile when it was the last sketch, picked in the tree first, or chosen in the Profile list, which then failed with "The sketch has open contours". Such a sketch is now only the axis of a revolve: the profile stays the sketch with a closed outline, and the Profile list of a revolve no longer offers it. Extrude and Cut pick the last sketch with a profile.

## [1.806.0] - 2026-12-03

### Fixed

- A very large file (a STEP of 2000 solids, 108 MB) opened just as slowly the second time: its built geometry was too big to keep in the disk cache, which the browser refused without a word. Large cache entries now keep their numbers as one binary block, so such a file opens again from the cache in about 7 seconds instead of 80.
- Closing a large file now gives its memory back: the helpers that read the file and computed its exact geometry kept their memory (more than 2 GB after a 21 MB plate with 2500 holes). They are now restarted when they hold more than 512 MB and have nothing to do.

### Added

- Hands-on large model checks (`tests/human/large.mjs`, test files from `tests/fixtures/big/make-big.ts`): open time, memory, turning and Smart measure on 2000 solids and on a plate with 2500 counterbored holes, the engine assembly and its drawing, and memory after closing.

## [1.805.0] - 2026-12-03

### Fixed

- **Revolve**: the sketches disappeared while the Revolve was open, and the axis had to be a line of the profile sketch itself. A line drawn on its own in another sketch could not be picked. Now the profile sketch and any sketch the feature uses stay drawn (highlighted) while it is open, construction lines dashed. The axis can be:
  - a line of the profile sketch;
  - a line of another sketch;
  - a straight edge;
  - an axis feature;
  - X, Y or Z.

  Pick it from the Axis list (grouped by sketch) or click it in the view, where it is drawn as an orange dashed line. When an earlier sketch holds only a line, the Revolve takes it as the axis at once. The same goes for **Revolved Surface**.
- Editing any feature (Extrude, Sweep, Loft, Rib…) hid the sketches it uses; they now stay drawn while it is open.

### Added

- While an **Extrude** or **Revolve** is open, clicking a sketch in the view makes it the profile, and clicking a lone line makes it the axis. In the tree, clicking a sketch holding only a line sets the Revolve's axis instead of replacing the profile.
- **Linear** and **circular patterns** take a line of a sketch as their direction or axis.

## [1.804.0] - 2026-12-03

### Fixed

- Flow analysis (solver spike, not in the app yet): walls that cut through cells. A cell whose centre lies at or behind the wall now takes its wall shear from the velocity a little off the wall in the cell further in, not from its own value over a clamped distance. A laminar pipe cut out of the grid was 2 % low on friction at every grid size; it is now 0.6 % low with 8 cells across the radius, 0.25 % with 12 and 0.13 % with 16. The cylinder in a channel at Re 20 with 20 cells across it went from 1.25 % to 0.2 % low on drag.

## [1.803.0] - 2026-12-03

### Fixed

- After **File ▸ Close all** the status bar kept describing the closed model ("Exact geometry", the counts of parts, faces and triangles). It is now cleared once no document is open.

### Added

- Hands-on file exchange checks (`tests/human/exchange.mjs`): parts and drawings saved by older releases (made with `tests/human/oldfiles.mjs`), DXF R12 and 2000 drawing exports, STEP/IGES/BREP/STL samples, units, STEP/STL/3MF/OBJ round trips, SLDPRT/SLDASM and DXF into a sketch.

## [1.802.0] - 2026-12-03

### Added

- Flow analysis, second step of the solver spike (FL0 in `docs/FRS-flow.md`, not in the app yet): the solver now works on an **octree grid**. Cells are split where the walls are, or where asked, with at most one level between neighbours, and the faces between a large cell and its smaller neighbours are corrected by the cells' gradients, so a linear field stays exact across them. A cylinder in a channel at Re 20 with 10 cells across it and 40 at its wall gives the drag of Schäfer and Turek within 0.2 % and the recirculation length within 2.4 % from 10,000 cells in 3.5 s; the grid of equal cells needed 36,000 cells and 31 s for 1.4 %.
- More laminar benchmarks pass: the backward-facing step of Armaly et al. at Re 389 reattaches at 7.91 step heights (7.94 measured), a sphere at Re 100 has a drag coefficient of 1.111 (1.092 on the Schiller-Naumann curve, 1.092 with 12 cells across it), the lid-driven cavity at Re 1000 is within 1.3 % of Ghia et al.
- Flow analysis, turbulence (FL0, not in the app yet): the **k-ω SST** model with one wall treatment for every grid. Each wall's friction comes from Reichardt's law of the wall, so the cell at the wall may lie in the viscous sublayer, in the log layer or between. Developed flow between two plates at Re 50,000 has a friction coefficient within 2 % of the direct simulation with wall cells at y+ 60 and at y+ 30; a round pipe cut out of the grid at Re 100,000 is 2.8 % below Prandtl's friction law with 10 cells across the radius.
- The flow solver starts from the potential flow of the inlets (from rest a fast flow threw the first step far off), keeps the second-order face values of convection between the two cells' values, and gives turbulent flows the other half of the turbulent stress.

## [1.801.0] - 2026-12-03

### Fixed

- Structural studies of **3D printed parts**: with a thick skin (a cell near the surface at most about twice the skin deep), the results went wrong from the fourth pass on, the energy falling and then turning negative. Those cells built their skin and infill rule from too few points, so the highest-degree functions in them had no stiffness. They now take enough points, and a printed plate with a hole agrees with CalculiX within 0.34 % in displacement and 0.7 % in peak stress (docs/structural-validation.md).

## [1.800.0] - 2026-12-03

### Fixed

- **Simulate** on a board package: a body the package does not list (a heatsink, a bracket) kept its STEP name only as "<file> <n>" and was taken for moulded plastic, so a regulator bolted to an aluminium heatsink named HS1 read 289 °C instead of 79 °C. Such bodies now keep their own names, and a body named like a heatsink (HS1, HSK2, "cooler") is taken for aluminium. A part made of several bodies (die, tab and case) shows each by its STEP name.

### Added

- Three test boards in the board design app's export format (`tests/fixtures/thermal/make-boards.ts`: an EL34 push-pull amp, an ECC83 preamp upright in a closed box, a heater supply with a finned heatsink and a TO-220 with its die, tab and case) and a hands-on check that each one opens, simulates and balances (`tests/human/thermalboards.mjs`).

## [1.799.0] - 2026-12-03

### Added

- Flow analysis, first step of the solver spike (FL0 in `docs/FRS-flow.md`): a steady laminar flow solver (finite volumes, SIMPLEC with Rhie-Chow face velocities, second-order convection and walls) with a multigrid pressure solve. Not in the app yet. It matches the lid-driven cavity of Ghia et al. within 0.5 % of the lid speed at Re 100 and 0.8 % at Re 1000, and the pressure drop of a plane channel within 0.2 %. Walls that cut through cells (cut cells) take curved shapes: the drag of a cylinder in a channel at Re 20 (Schäfer and Turek) comes out 1.4 % low at 20 cells across it.

## [1.798.0] - 2026-12-03

### Fixed

- A heated part held on a face showed a reaction force where there is none: a bar held at one end and warmed by 100 °C read about 126 kN at its support instead of 0. The reaction now takes the thermal part of the stress into account, as the stresses already did.

### Changed

- Assemblies solve faster where round faces meet: the joints between bodies sum half of each symmetric block and put fewer points on the long thin facets of a bore. A pin bonded in a lug solves in 91 s instead of 237 s, with the same results.
- Assemblies, their modes and thermal stress in assemblies are now checked against CalculiX (docs/structural-validation.md): displacements and peak stresses within 1.4 %, frequencies within 1.4 %.

## [1.797.0] - 2026-12-03

### Added

- Docs: **functional requirements for flow analysis** (`docs/FRS-flow.md`): air and liquid flow through and around parts and assemblies, in the browser, with no meshing step. Internal flow first (pressure drop through valves, manifolds and ducts, with pipe ends closed by virtual lids and a leak finder), then a virtual wind tunnel (drag, lift, pressure on the surface, the wake), heat carried by the flow (cooling an enclosure with fans and vents, film coefficients handed to thermal studies), transient flow, and extras such as rotating fans and flow pressure as a structural load. Every phase is checked against OpenFOAM and published experiments. The UI is a third position, Flow, on the Simulation bar, planned around journeys with click budgets.

## [1.796.0] - 2026-12-01

### Changed

- Thermal studies are faster: the face terms between elements and the penalty measuring of cut cells now run in the WebAssembly kernel with SIMD as well, with the same temperatures bit for bit. A board made of boxes with film and radiation on every open face solves in 8.1 s instead of 10 s on one thread.

## [1.795.0] - 2026-12-01

### Changed

- Structural studies solve faster: the loops that put each element's equations together (stiffness, the faces between elements, the penalty measuring and the moment fitting of cut cells) now run as WebAssembly with SIMD, written in Rust. A bracket study with 5 passes in Chrome takes 14.6 s instead of 20.7 s on one thread and 10.2 s instead of 12.5 s on three; building the equations is about 3 times faster. Thermal studies gain a little from the faster moment fitting. The results are the same, to the last digit.

## [1.794.0] - 2026-11-30

### Added

- Insert part in place: the panel has Top (XY), Front (XZ) and Right (YZ) buttons that start the new part's first sketch on a plane of the assembly origin, so a part can be made in place in an empty assembly or away from any face.
- The assembly tree marks a part made in context like other CAD apps do: -> in context, ->* when its references are locked, ->? when one points outside this assembly or to a component that is gone. Hovering the mark names the components it references.

## [1.793.0] - 2026-11-30

### Changed

- Study reports list a part made of several bodies once instead of once per body ("BA1 (1)", "BA1 (2)", …). Its row shows its hottest body (thermal) or most stressed body (structural): that body's material, the part's highest temperature or stress, and its heat summed over the bodies. A note under the table says so.
- Connections in a report are listed per pair of parts, with the contacts between one part's own bodies left out.
- The Study tab's component tables (By component, Where the heat goes, the structural By component table) show a part made of several bodies as one row with its highest values and a body count. The row is closed by default; click it, or press Enter on it, to see its bodies.

## [1.792.0] - 2026-11-30

### Changed

- Support and load panels no longer say "faces" three times: the picks are listed **On the model**, with **Click them on the model** only while nothing is picked.
- Study tab rows keep the item's name on one line (long names end in …) and put its values on a line of their own below, at the full width of the tab.
- Thermal component rows of a board study show the whole material name on its own line, with the XYZ and k(T) buttons after it.
- On a narrow window (about 1024 px) the Simulation bar keeps the labels of New study, Solve and Stop when the other buttons drop theirs to icons.

## [1.791.0] - 2026-11-30

### Changed

- Results made out of date by a change to the model or the study stay readable under the **Out of date** notice, greyed, with **Solve** beside the notice, instead of a separate line among the values.
- A study's first result no longer shows an empty Compare section; it appears once there is an earlier result or another study to compare with.
- The warm-up legend keeps Play, the shown time, the speed and GIF on one row with the time slider below them, so nothing runs past the card.
- The STL button says what it exports: **Export deformed shape (STL)**.
- The summary card of a one-part thermal result says **Hottest point** and **Coolest point** without repeating the part's name; **Show where it is** picks the hottest point.

## [1.790.0] - 2026-11-30

### Changed

- The Simulation bar and the Study tab now always agree. Switching the bar between Structural and Thermal while a study of the other kind is open shows that analysis's start choices, with **Back to** the open study; Solve, Results, Probe and Report wait until there is a study of that kind, and the other study's plot and legend step aside.
- With no study yet, the Study tab offers only the bar's analysis: **New static study** (stress, displacement and safety factor) and **New modal study** (natural frequencies and mode shapes) on Structural, **New thermal study** on Thermal, each with one line on what it answers.
- Before a study is solved, its Results section lists everything still missing under **To solve:** (a material, a support, a load; or a heat source and a way out for the heat), ticking each step off as it is done. Each open step is a link that starts the command for it.
- Empty Supports, Loads and Heat sources sections name the commands to use ("None yet. Add one from the bar: Fixed support, Sliding, …") instead of pointing at the Simulation tab you are already in.
- The study's kind no longer repeats its name ("Static 1 Static"): it shows only when the name does not already say it.

## [1.789.0] - 2026-11-30

### Changed

- A thermal study's Cooling section shows Ambient temperature, Enclosure and Down only once the study has surroundings, or convection, radiation or a chassis wall of its own. Until then it shows one line saying the heat has no way out, with **Add surroundings** under it; the two lines that said the same thing are now one. The **Ambient** button on the Thermal bar points at Add surroundings while there is no ambient to set.
- The Study tab of structural and thermal studies is split into sections with a line between them (Material or Components, supports or cooling, loads or heat sources, time, accuracy, results…). Each section folds from its heading, which shows how many items it holds; folded sections stay folded for every study of that kind. A section with a problem, out-of-date results or the item you are editing stays open.

### Fixed

- After showing one component's results alone, or picking a hot spot, a click on empty space beside the model goes back to the whole picture.

## [1.788.0] - 2026-11-30

### Changed

- **Show walls and infill** on a 3D printed part now looks like a slicer's layer preview. The cut lies square to the print direction and shows one layer, with its number and height. It draws the external perimeter, the perimeters, the solid infill under top and bottom faces, and the infill pattern itself at its real line spacing for the chosen infill %: gyroid waves, cubic, grid, rectilinear lines that turn each layer, triangles, honeycomb hexagons and lightning branches. A colour key under the button says which is which. Move the cut to step through the layers.

### Fixed

- With a section plane on, editing a part (or changing a study setting kept in it) no longer leaves the cut face empty.

## [1.787.0] - 2026-11-29

### Added

- Structural analysis of 3D printed parts (FRS-structural 8.4). A static or modal study of a part can be marked **Printed with infill**: the part is then analysed as the slicer prints it, solid walls, top and bottom layers around a sparse infill. Set the infill (%), its pattern (gyroid, cubic, grid, rectilinear, triangles, honeycomb, lightning), walls (count × line width), top and bottom thickness, and the print direction (pick the face that lies on the bed, or ±X/Y/Z); the defaults are the usual slicer profile (2 × 0.45 mm walls, 15 % gyroid) lying on the part's largest flat face.
- **Show walls and infill** cuts the part with a section plane and colours the solid walls and the infill on the cap, before anything is solved.
- The results say in words what gives way first, the solid walls, the infill or the bond between the layers, with each safety factor and the printed mass; the report has them too.
- Printed materials from Prusament's technical data: PLA, PETG, ASA and PC Blend (3D printed), with the new **Layer bond strength** property (strength across the layers). Your own materials can carry it as well; without it the layer bond is taken as half the plastic's strength and marked as an estimate.

## [1.786.0] - 2026-11-29

### Added

- Hands-on tests for sheet metal and weldments, which had none: `tests/human/sheetmetal.mjs`, `sheetmetal2.mjs`, `sheetmetal3.mjs` (base, edge, hem, miter, swept and lofted flanges, tab, corner relief, forming tools, tab and slot, unfold/fold, flatten, flat DXF, properties, convert, rip + insert bends, bend table, edit again, flat pattern drawing) and `weldments.mjs`, `weldments2.mjs`, `weldments3.mjs` (members, corner callouts, Locate profile, rotation, groups, weld gap, merge, undo in the panel, Trim/Extend face/body/end miter, end caps, gussets, fillet beads, custom profile, coped cut, the cut list dialog with stock bars and sub-weldments, a sketch change, suppress, save and reopen).

### Fixed

- Sheet metal: a ripped box with Insert Bends flattened into five bodies: the wall ends that lean through the thickness left thin wedges apart from the flat pattern. They are dropped now, so the flat pattern is one body.
- Weldments: End Cap took any flat face, so a click into a tube's open end landed on its inner wall and capped it with a long plate. A member's side faces are now refused with a message; its end faces are taken as before.

## [1.785.0] - 2026-11-29

### Added

- Thin walls from open sketches: Extrude and Revolve of an open line, arc or spline chain make a wall of the thin thickness on Side 1, Side 2 or centred, with every end condition (Up to face too). Extrude or Revolve started on an open chain turns Thin feature on by itself (2 mm), as other CAD apps do; before, the panel only said the profile was open.
- A sketch dimension takes an equation the way other CAD apps write it: `=D1/2` in the Modify box (the leading `=` is dropped and the sketch's own dimension names work; it is stored as `D1@Sketch1/2`).
- Hands-on tests of extrude and revolve end conditions, sketch entities, relations, dimensions and tools, and every surface command: `tests/human/extrude.mjs`, `sketch2.mjs`, `surface.mjs`, with the test list in the project files.

### Fixed

- Up to face: a click on the target face took the extrude's own sketch plane drawn over it.
- Up to face ignored Thin feature on a closed profile (the result was a full prism).
- Replace Face: the surface usually lies over the faces to replace, so every click took the surface. A click on the picked surface now takes the solid face behind it.

## [1.784.0] - 2026-11-29

### Fixed

- Smart measure: one **Esc** after clicking a face clears the result and the face's context bar together. Before, the first Esc only closed the bar.
- **Mass properties** of a part with no material says which density it uses and points to **Material…**. Before, it silently used the last density.
- The material library finds Russian names (Латунь, Сталь 45) in the English interface too.
- **New material**: a missing name, a wrong density or another number that cannot be read is shown under its field, which is marked and focused. It was only a message at the bottom of the screen.

### Added

- Hands-on tests of the material library and mass properties (`tests/human/materials.mjs`: search, keyboard, apply and undo, mass and moments of a block, My materials new/copy/delete/export/import, colour, override, save and open, Russian, a STEP file's Mass page) and of Smart measure (`tests/human/measure.mjs`: faces, edges, circles, cylinders, vertices, distances, angles, pitch, pin, delete, whole part, units, copy, associative depth, the D/A/B tools). Test list in the project files `tests/materials-measure-tests.md`.

## [1.783.0] - 2026-11-29

### Added

- Assemblies: mates take more than flat and cylindrical faces. A click close to an edge picks the edge (a straight edge works as a line, a round edge as a circle with its axis and centre), close to a corner the vertex, and conical faces (their axis) and spherical faces (their centre) are taken too. The Mate panel's Origin row puts the component's own XY, YZ or ZX plane, X, Y or Z axis or origin point in place of the last pick. The mate types offered follow: a vertex or a component origin point takes Coincident, Distance and Limit distance; a sphere also Tangent and Concentric; an edge against a face starts with Coincident. A round edge coincident with a face lies in it.
- Hands-on tests `tests/human/mates3.mjs` (a vertex with a component's origin point, an origin axis with a hole, a round edge on a face) and unit tests `tests/unit/mateRefs.test.ts`.
- Hands-on tests `tests/human/mates4.mjs` (angle, perpendicular, tangent, parallel, lock, limit angle, symmetric, width, slot, hinge, screw, gear, collision detection while dragging, mates kept after the part is made longer) and `tests/human/motion2.mjs` (linear motor, exploded view, camera and appearance tracks, several studies, interference with a placement track, video/GIF/frames, a motor driving a gear mate, undo of a study change).

### Fixed

- Assemblies: a Hinge mate between a pin and a hole whose flat faces both face the same way (a pin dropped in with its top flush) could not be solved; its faces now touch the nearer way round, and Aligned / Anti-aligned (and Flip mate alignment) work on a hinge as on a coincident mate.
- Assemblies: Width and Slot mates took a second face that is not parallel to the first (an Alt+click behind a face often lands on the bottom) and centred the part on a meaningless plane; such a face is now refused with a message, and the next Alt+click goes on to the face behind it.

## [1.782.0] - 2026-11-29

### Fixed
- Transient thermal: while a warm-up solves, the status line counted the steady passes before it as "Pass 1 of 3" and then "Pass 1 of 2". It now says "of 2" throughout (a warm-up runs at most two steady passes first), and a warm-up with no heat load starts with "Stepping in time…".

### Added
- Hands-on test of transient studies of assemblies in `tests/human/transientasm.mjs`: a steel block heated beside a copper one lags behind with a curve each, and a component material with no specific heat is named in the message. The amp board's one-hour warm-up takes about 18 s in the browser.

## [1.781.0] - 2026-11-29

### Added
- **Probe** on the Simulation bar, beside Results, in both thermal and structural studies: click it, then point at the result plot. The value under the pointer (temperature, stress, displacement or whatever the plot shows) follows it before you click; a click pins it as a label on the model, listed in the Study tab with its place. × on a label removes it, Esc or Probe again ends probing. The button is off until the study is solved and says why. The plot is shown first when it was hidden.
- Hands-on test of the probe in thermal and structural studies in `tests/human/simprobe.mjs`.

## [1.780.0] - 2026-11-29

### Fixed

- Transient thermal: **Over time** on the Thermal bar works with no study open yet: it makes a thermal study and turns it transient (it was greyed out).
- A transient study whose material has no density or specific heat says so in the Time section with a **Pick a material** button. With no material at all, only the Material section says it, once.
- The status line while a warm-up solves reads "Stepping in time…" with a capital, and its bar no longer jumps back between time steps.
- A power table that cannot be read (times going back, a row without two numbers) is refused with a message under the field. It was refused silently.
- An expression power profile that cannot be read names what is wrong. The message showed "{s}" instead.
- The study report of a warm-up holds the time settings (end time, results every, start temperature) and the temperature-over-time chart with the hottest point, probes and the components shown.

### Added

- Accuracy tests of transient thermal studies against closed-form answers: cool-down, a face suddenly held at a temperature, a film at Bi = 1, a ramped heater, the energy over a run, the steady end and a small rise (`tests/unit/thermal-transient-accuracy.test.ts`), and a hands-on test of the whole transient workflow (`tests/human/transient.mjs`).

## [1.779.0] - 2026-11-28

### Added
- **Curve driven pattern** (Features tab, pattern ▾): copies of features, faces or bodies along a sketch curve, a helix or a 3D curve, starting from the point of the curve nearest the seed. Set the number of instances and the spacing along the curve, or tick **Equal spacing** to spread them over the whole curve (a closed curve wraps round). **Align to curve** turns each copy with the curve, so it keeps its pose to it; untick it and the copies only move. **Reverse direction** and **Instances to skip** (click the dots in the view) work as in the linear pattern. Copies that would run past the end of an open curve are left out with a warning.

## [1.778.0] - 2026-11-28

### Added
- Variable radius fillet: radii between the ends of an edge. **+ Point** under an edge adds a point in the middle of its widest gap; type its position (% of the edge length from end a) and its radius, or remove it with ✕. Each point has its own callout on the edge, and the preview follows.

## [1.777.0] - 2026-11-28

### Fixed

- Variable radius fillet: the start (a) and end (b) radius of each edge sit on their own line under the edge's name, so they fit the panel (the end field ran out of it).
- The status line under the command bar says what a click does in every fillet, chamfer and shell mode: the face set or centre faces being picked in a face or full round fillet, the corner of a vertex chamfer, setback corners, faces to leave open or walls with their own thickness in a shell. It said "Click edges" in all of them.

### Added

- Chamfer with two distances, or a distance and an angle: each value shows on the face it is measured on (D1, D2), so Flip direction visibly swaps them, as in other CAD apps. A click on one types it.
- Shell with multi-thickness: each wall with its own thickness shows it on the wall; a click types it.
- Hands-on test of the rest of the core modelling list (a face click adds its edges, variable, face and full round fillets, chamfer modes and vertex chamfer, a pattern of a mirror, multi-thickness shell, hole position by dimensions to the edges, a hole following an upstream edit, the Russian panels) in `tests/human/core2.mjs`.

## [1.776.0] - 2026-11-28

### Added

- 3D sketch: a selected line takes Angle to XY, Angle to YZ or Angle to ZX, a dimension shown in the view and typed in the Modify box.
- 3D sketch: the Arc tool draws a 3-point arc (start, end, then a point it passes through, previewed through the pointer); the chain goes on from its end. An arc takes a Radius dimension and Tangent to the line or arc it joins, and a Sweep follows it with an exact arc edge.
- 3D sketch: points clicked on a model face, edge or vertex are held there (On face, On edge, On model vertex, shown as glyphs) and follow the model when it changes; Ctrl places a point without the relation.
- 3D sketch: **Convert edges** turns each clicked model edge into a line, an arc (a full circle two arcs) or a spline held on that edge, so it follows the model.

### Fixed

- Sweep: a path with a sharp corner next to an arc or spline is refused with a message (make that join tangent) instead of giving a solid of volume 0.

## [1.775.0] - 2026-11-28

### Fixed

- Simulation: every command on the Simulation bar shows its name at 1440 px again (it fell back to bare glyphs). The less used supports, loads and cooling conditions are in ▾ menus beside Fixed support / Sliding / Hinge, Gravity and Convection, as other CAD apps group them.
- Simulation: typing a force's X, Tab, Y, Tab, Z, Tab in a study panel kept only the first values; the panel no longer loses its place in the tab order.
- Simulation: the "Pick a material…" warning goes away once a material is picked.
- Opening an assembly together with its part files (its whole folder) opened one of the parts instead of the assembly, so its results file was not shown either.

### Added

- Hands-on test of setting up studies (first command with no study, edit / suppress / delete from the tree, force direction, a global variable in a load, Solve on change, convection presets, an assembly's results beside it and in Pack and Go) in `tests/human/simsetup2.mjs`.

## [1.774.0] - 2026-11-28

### Fixed

- Shell with no face removed makes a closed hollow body (it gave the inner block before).
- Shell outward keeps the outer corners sharp, as other CAD apps do (they came out rounded).
- Suppress takes the features that use the suppressed one along (a pattern of a hole, a chamfer on its edge) and Unsuppress brings them back; unsuppressing a feature also brings back the suppressed features it needs. A pattern of a suppressed hole no longer fails.
- ✓ on a new or changed feature that the view shows failing (a fillet radius too big for its edges) keeps the panel open with the reason instead of adding a failed feature.
- Alt+↑/↓, Enter and F2 act on a Features tree row right after it is clicked.

### Added

- Linear pattern direction arrows in the view, as other CAD apps show them: an orange arrow per direction from the seed while the pattern is open; drag it to change the spacing, click it to reverse that direction (before, a direction picked from an edge could run off the part with only a checkbox to turn it).
- Hands-on test of core modelling (fillets, chamfers, patterns, mirror, shell, holes, rebuild after edits above) in `tests/human/core.mjs`.

## [1.773.0] - 2026-11-28

### Fixed

- Drawings: a thread of a hole that a section does not cut is no longer drawn as cut. Behind the cut it is hidden like other hidden lines (shown only with Hidden lines visible), and in the part cut away it is gone; this also holds for the uncut half of a half section.
- Drawings: a form tolerance (straightness, flatness, circularity, cylindricity) takes no datum. Picking one clears the datum cells and turns them off, so a new frame no longer keeps datum A after Flatness is picked.

### Added

- Hands-on drawing tests (sections, hole callouts, geometric tolerances, updates after model edits) with a test list that says how other CAD apps behave.

## [1.772.0] - 2026-11-28

### Fixed

- Assemblies: a part opened from its assembly (Open part) and then picked again with File ▸ Open no longer goes to the part's other tab or opens a second copy: the part shown is kept, with Return to assembly.

## [1.771.0] - 2026-11-28

### Added

- Assemblies: **View mates** in a component's right-click menu shows only that component's mates in the Mates folder ("Mates of …"). ✕ on the folder row or Esc shows them all again.
- Test list for mates and motion studies compared with other CAD apps, with hands-on scenarios (`tests/human/mates.mjs`, `mates2.mjs`, `motion.mjs`).

### Fixed

- Motion studies: with a duration that is not a whole number of frames (1.25 s at 30 fps) the end now shows the study's last moment. Before, To end stopped at 1.2417 s, so a 60 rpm motor came out 3° short and mate keys 0.13 mm short, also after saving and opening again.
- Mate panel: picking a second face on the same component says that it replaced the first and asks for a face on another component, instead of "✓ with nothing picked closes the panel."

## [1.770.0] - 2026-11-28

### Added

- Simulation: a right-click on a face offers the study's commands for it (Fixed support, Force, Pressure, Sliding; in a thermal study Heat power, Convection, Fixed temperature, Insulated).
- Simulation: each support and load in the study tree shows its size beside its faces, such as "1 face · 2000 N".

### Fixed

- Simulation: a face picked before Fixed support, Force or another command goes into it.
- Simulation: a part opened with saved results shows the study used last, with its plot drawn at once.
- Simulation: Duplicate study keeps the results of the study it copies.
- Save asks for the file name at once after a solve, instead of packing the results first (parts and assemblies).

## [1.769.0] - 2026-11-28

### Added

- Pack and Go lists every file that goes into the zip, with its folder, and updates the list as you change the options.
- Pack and Go can put every file in one folder and add a prefix or suffix to the file names. An assembly's references to its parts and sub-assemblies are written to the new names, so the packed folder opens with nothing missing.
- Pack and Go ▸ Include drawings adds the drawings of the packed parts and assemblies (and of an assembly's parts) found in open tabs, the open vault and the recent documents.

## [1.768.0] - 2026-11-28

### Added

- 3D sketch: select one point to put it **On XY**, **On YZ** or **On ZX**, or to give its **Distance to** one of those planes. The distance shows in the view and is changed there or in Dimensions, like the other dimensions.
- 3D sketch test list: a sweep of a sketch profile along a 3D sketch (sharp corner and sketch fillet) is now checked.

## [1.767.0] - 2026-11-28

### Fixed

- Vault: logging out, logging in as someone else, or closing the vault no longer cuts the open part off from its vault file. It stays read-only and shows who holds it (or that the vault is closed, or that nobody is logged in), and it is the vault's again once the vault is open and a user is logged in. Before, it became an ordinary part that could be edited and saved as a loose copy.
- Vault: the read-only bar offers Check out only when it would work. In review or Released it says that files in that state cannot be checked out; on a file someone else holds it names them.
- Vault: Change state is not offered on a checked-out file (the panel says to check it in first), and only the transitions your roles allow are shown, so a Designer no longer sees Approve.
- Vault: releasing a drawing writes its revision and the approver into the drawing, so the title block shows Rev A and Approved by. The data card's part number is the drawing number.
- Vault: with "Check-in needs a comment", the Check in window stays open until a comment is typed, instead of closing and losing the choices. Reject and transitions that need a comment work the same way.
- Vault: after a check-in, check-out, state change or data card, the side panel stays on the Vault tab instead of jumping to Features.
- Vault: Update on a drawing whose working copy already uses the latest part says so and asks for a check-in, instead of "up to date" while the drawing still shows as behind. Nothing is reopened when nothing changed.
- Vault panel: a long vault name no longer runs under the Explorer button; it ends with … and shows whole in its tooltip.
- Vault explorer: moving or renaming the folder of a file that is open no longer closes the explorer when the file reloads.

## [1.766.0] - 2026-11-28

### Added

- Assemblies with part files: the bar about a missing, replaced or unreadable part file has **Find file…** (point the component at a file elsewhere in the assembly's folder; a file from outside the folder is copied in, and a file holding another part is taken only after you confirm) and **Suppress** (puts those components aside; a part whose components are all suppressed is no longer asked for).

### Fixed

- A part still open in its own tab saves into the file the assembly wrote for it, without asking where, once the assembly has been saved into its folder; the tab shows that file's name.

## [1.765.0] - 2026-11-28

### Fixed

- Assemblies with part files: a part file that now holds another part (somebody saved a different part under its name) is no longer taken in silently. The bar says "These files now hold another part", the assembly keeps its own copy, and Save writes it under a free name such as "Part2 (2)".
- A part file that cannot be read is reported as unreadable, not as "not found", and Save leaves that file alone.
- Opening an assembly or part that is already open goes to its tab instead of opening another copy; a tab with no unsaved changes takes the file's newer version.
- A new part whose file name is taken by another part's file is saved as "Name (2)", and a message says so.

## [1.764.0] - 2026-11-28

### Added

- 3D sketch: **Fillet** rounds the corner where two lines meet. Select the corner point and click Fillet: the radius is asked at once, R shows on the arc in the view and can be changed there or in Dimensions (also as an expression of global variables). The lines keep their sharp corner, so their dimensions still measure to it. A sweep along the sketch follows the arc; a radius too big for the lines is refused with a message. Structural members still take the lines with sharp corners.
- 3D sketch: **Tangent** between a spline and the line (or spline) it joins, so a path runs on smoothly at that point.

## [1.763.0] - 2026-11-28

### Added

- 3D sketch: a rubber band follows the pointer from the last point before the click (a spline previews through the pointer), and the point under the pointer lights before a click joins it.
- 3D sketch: a line drawn close to X, Y or Z snaps onto that axis and gets Along X/Y/Z; a glyph by the pointer shows the axis. Hold Ctrl to draw the line as it is.
- 3D sketch: relation glyphs show on the lines and points, and dimensions show their value in the view. A click on a glyph selects what it holds; a click on a dimension opens the Modify box, and the sketch follows while you type.
- 3D sketch: drag a point in the view to move it; the relations hold.
- 3D sketch: **Angle** dimension between two lines, **Midpoint** and **On line** relations between a point and a line.
- 3D sketch: hovering a point or line lights it; the status bar says what the tool does and on which plane, and the plane square shows its name (XY, YZ, ZX).
- Test list for the 3D sketch compared with other CAD apps (docs/3d-sketch-tests.md).

### Fixed

- 3D sketch: Esc in Select no longer throws a changed sketch away; it ends the chain, then leaves the tool, then clears the selection, and says that ✓ keeps the changes and ✕ discards them.
- 3D sketch dimensions typed as an expression of global variables now follow the variables (D1@3DSketch1 can also be used in other expressions).
- 3D sketch: a click selects one item; Ctrl/Shift+click adds to the selection (a plain click used to add).
- 3D sketch: a changed dimension moves the later end of the line, not the first point of the sketch.
- Editing a 3D sketch from the tree opens it with the Select tool, without a chain left from the last edit.
- An empty part no longer shows the "Start a sketch on a plane" card over a 3D sketch.

## [1.762.0] - 2026-11-26

### Added

- Thermal studies: **Add surroundings** under Cooling when a study has no way for the heat to leave (no convection, radiation, fixed temperature or chassis wall). One click adds still air (natural convection) and radiation to the room on every open surface; set the ambient and the enclosure beside it. Tube Amp CAD now exports a board's heat sources only and leaves the surroundings to the assembly they go into.

## [1.761.0] - 2026-11-26

### Added

- Thermal studies of assemblies: still air conducts heat between components that face each other across a small gap (FR-TCON-004). A power resistor lying 1 mm over a board now heats the board under it through the air, as it does on a real board; before, it lost that heat only to convection and read about 10 % hot (a 10 W resistor on a Tube Amp CAD export: 167 °C, now 158 °C; Tube Amp CAD's own map says 153 °C). **Air conducts across** under Connections sets the widest gap (2 mm unless changed, 0 = off); the air is taken at the mean temperature of those gaps from the pass before. Such pairs read *through still air* in the Connections table and *Still air* in the report.

### Fixed

- **Heat paths** were missing for Tube Amp CAD exports that carry only the heat (3.260 and later): the board is now the study's Circuit board component. Its note says the solve finds how much heat goes into the board, the air and the heatsinks.
- A pair that both touches and faces across still air shows the sum of the two in the Connections table, not the last one found.

## [1.760.0] - 2026-11-25

### Changed

- In a thermal study of an assembly, the small "Board" button on every component row is gone: one **Circuit board** picker above the Components list says which component is the printed circuit board, with a tooltip and a note saying what that does (its heat spreads through the copper layers you give under its name, far better along it than through it). A new thermal study of an assembly finds its board by itself: a component named board or PCB, of a board material, or a thin flat non-metal plate larger than every other component; the picker is there to correct it or to say None. The conductivity reads "Conducts … W/(m·K) along the board, … W/(m·K) through it".
- Picking another board, or none, says that the copper layers (and a Gerber copper map) were dropped and that Ctrl+Z brings them back.

### Fixed

- The **Copper from Gerber…** button of a board was cut off in the Components list.

## [1.759.0] - 2026-11-25

### Added

- **Insert part in place** in assemblies, as in other CAD apps: **New part** on the Assembly tab makes a new part inside the assembly. Type its name, then click a flat face of a component (it lights up under the pointer): the part opens in the context of the assembly, the other components see-through around it, with its first sketch already on that face. The sketch is an external reference, so it follows the face when that component moves or changes. With no face to pick, **Start at the assembly origin** opens it with its standard planes. The part's origin is the assembly's origin; **Return to assembly** adds it as a component fixed in place, in one undo step, and a part left empty is not added. Saving the assembly into its folder writes the new part beside it as its own `.mcadprt` file, like every other part.

## [1.758.0] - 2026-11-25

### Fixed

- A board study no longer reads a **junction low** when a package part names the bodies its heat is made in and keeps its split. Only the part's power less its board share was made in the die, though all of it leaves the die before it reaches the leads: a TO-18 with 0.3 W, 0.18 W of it into the board, had 0.12 W in its die and read about 13 K low. All the power is now made in the heat bodies, and the share that goes into the board or a heatsink is taken from the part's surface where it meets them. The heat balance and the Heat paths table add up as before; a note under Heat paths says so. Parts without heat bodies are unchanged.

## [1.757.0] - 2026-11-25

### Fixed

- A thermal study of an assembly reports a body's **highest temperature inside it**, not only on its faces. A body heated inside and cooled at its surface (a capacitor's core in its can, a die in its package) is hottest at its middle, and the table showed only what its surface reached: a 0.25 W core with k 1 W/(m·K) read 0.6 K over its can instead of 1.8 K. Each body is now also sampled at points inside it, for steady studies and every time of a warm-up. The Components table says "The hottest point is inside the body." on such a value; part temperatures, junctions read off named bodies, limits and capacitor life use it. The colours on the model are surface temperatures, as before.
- Pressing **Solve** (or Find connections) while an assembly is **still being built**, as in the first half minute after opening a big one, no longer answers "The assembly has no components to analyse yet.": the status bar says *Building the assembly…* and the solve starts by itself when the build ends. Solve on change waits the same way.

## [1.756.0] - 2026-11-25

### Fixed

- The **analysis progress line** in the status bar no longer jumps while a study runs: the per cent and the time keep one width, the stage text takes the room that is left so the bar and Stop stay put, and the snap filters step aside while a solve runs so the whole stage (for example "Pass 5 of 6: solving") fits. Hovering the stage shows it in full. Counters elsewhere (rebuild progress, drawing status, the Study tab's run line) keep their digits one width too.
- A thermal study of an assembly no longer reports a small part as **0 °C** (it showed as the coolest part of a heated board) when none of the plot's points fell on it: it is measured on its own faces instead.
- The assembly bar asking for the **folder of the part files** (and the isolate bar, the tool hint and the empty-part card) no longer runs off the right edge of a narrow view: it stays centred and wraps inside it.

## [1.755.0] - 2026-11-25

### Added

- Materials can carry a **surface emissivity** (0 to 1; a field of its own in My materials). Radiation from all open surfaces in a thermal study of an assembly then uses each body's own emissivity, and the value typed for the study on bodies whose material has none. The heat balance still shows one row for it.
- A board's parts can say **where their heat is made**. A Heat from package row may name bodies of its part (a die, a wound core, a valve's plate): the part's own heat is then made only there, not throughout the part. A junction part with such bodies reports their hottest point as its junction, and its Rjc is no longer used. The load's panel marks these parts with ◆.
- A thermal package may bring its own materials (`materials`, `body_materials`, `material`), the bodies the heat is made in (`heat_bodies`) and the board's emissivity (`board.emissivity`); Simulate then uses them instead of guessing. Written up in `docs/thermal-package-export.md`, together with the same for an assembly written by a design app.

## [1.754.0] - 2026-11-25

### Changed

- A thermal study of an assembly with many bodies finds which surfaces are open to the air on all processor cores, and cuts its cells with shorter look-ups along a board. On a board with 240 bodies three passes take 72 s instead of 77 s, with the same temperatures.

## [1.753.0] - 2026-11-25

### Fixed

- A thermal study of an assembly with more than 127 bodies (a board with all its parts) lost track of which body a surface belongs to for every body past the 127th: those surfaces were looked up point by point, which was slow, and a point on a face shared by two bodies could read the neighbour's temperature. Temperatures on such a board move by up to 0.2 K. Thermal and structural studies of more than 255 bodies no longer mix up the bodies' materials.

### Changed

- The terms that join touching bodies in a thermal study are summed on all cores. Building the equations of a board study with 240 bodies takes 27 s instead of 31 s in the third pass.

## [1.752.0] - 2026-11-25

### Changed

- A thermal study with radiation or natural convection on many surfaces finishes sooner. The loop that settles the surface temperatures now stops when the change between two steps is small and no longer shrinking (rounding in a few badly conditioned elements kept it just above the old limit, so the third pass of a board went round 17 steps of two seconds each instead of 3). A board of 130,000 unknowns: 127 s to 95 s on four cores, same temperatures.

## [1.751.0] - 2026-11-25

### Changed

- A thermal study of a big assembly holds less memory. The memory of a factorisation goes to the next one as soon as it is done with (before, it waited for the garbage collector, so two or three stood side by side in a warm-up, each as big as the matrix or bigger), the cell loop's buffers are let go in full once the fine points are (fitted points that still pointed into them kept 1.1 GB), and the lists of surface points are made on shared memory once instead of being copied for the threads. Same temperatures.

## [1.750.0] - 2026-11-25

### Changed

- An analysis of a model with many cut cells needs far less memory: the fine integration points of the cut cells were kept twice while the cells were made and then for the whole solve. Now they stay in the memory they were made in, the cells' moments are summed to the highest degree in one go, and the points are let go after that. A real board (43 components, 246 bodies): the peak of a three-pass thermal study 6.0 GB → 4.4 GB, the same temperatures in the same time. A browser tab that ran out of memory on such a board was closed by the system.

## [1.749.0] - 2026-11-24

### Changed

- A thermal study reads its geometry several times faster on models with many small holes: small round faces are no longer cut finer than the chord deviation asks. A real board (300 holes, 43 components): reading the geometry 37 s → 4 s, three passes 171 s → 110 s in node on four cores, the same temperatures (hottest 157.5 °C before and after). Structural studies keep their finer facets.

## [1.748.0] - 2026-11-24

### Fixed

- A thermal study of a board with many small parts (a real board export: 43 components, 246 bodies, wire leads 0.6 mm thick) stopped with "nothing holds these bodies" or with a singular matrix in its third pass. A body lying wholly inside another, or touching it over an area far smaller than the cells, is now joined to it from its own surface, and a lead thinner than a quarter of its cell no longer makes the equations singular at the higher degrees. Contacts between a wire end and a big body are found the same way in every pass, so the result settles from pass to pass (the change between passes was 68 %, now 5 to 7 %).

### Changed

- The same study is several times faster: each body is looked for only where its box reaches, the inside test of a body runs along the axis its box is shortest on and rejects points beyond the box at once, small facets get fewer integration points, and the terms between touching bodies are summed per pair of elements. Three passes of that board take about 3 minutes in Chrome, where the first pass alone took longer before.
- A study with **Solve on change** is no longer started by itself right after its file opens: it waits for the first change or for Solve. Opening a big assembly no longer goes straight into a long solve.

## [1.747.0] - 2026-11-24

### Changed

- The energy and error estimate at the end of each pass of a thermal study are summed on all cores, where one core did them: about half a second less in the last pass of a board study. Same numbers.

## [1.746.0] - 2026-11-24

### Changed

- A warm-up (transient thermal study) starts its time steps on the cells and equations its last steady pass has just made, where it made them a second time, and the heat leaving through the surfaces at each output time is summed on all cores. A warm-up of a board over an hour takes about 16 s in place of 17 to 20 s in Chrome on four cores; a steady study gains a little too. Temperatures are the same numbers; heat flows are the same to rounding.

## [1.745.0] - 2026-11-24

### Changed

- A warm-up (transient thermal study) with radiation or natural convection works out its surface terms and its matrix again about half as often: after a part has moved 4 K since the last time, where it was 2 K. Those terms are taken by their tangent, so the temperatures of a board over an hour moved by less than 0.01 K, and the warm-up takes 17 to 20 s in place of 22.5 s in Chrome on four cores. A study whose conductivity depends on temperature keeps the 2 K.

## [1.744.0] - 2026-11-24

### Changed

- Thermal studies with radiation or natural convection no longer copy the whole system of equations each time the surface terms are worked out again, and a warm-up no longer copies it at every time step: only the part those terms change is copied. A warm-up of a board over an hour takes 22.5 s in place of 23.7 s in Chrome on four cores, a steady study about a second less, and both need less memory. The results are the same numbers.

## [1.743.0] - 2026-11-24

### Changed

- Thermal studies put fewer points on curved faces. Each small piece of a face now gets as many points as the accuracy of its own place in the model needs, where every piece used to get what the most refined place needs (16 points instead of 49 in the third pass of a board study), and the points come from rules that need fewer of them for the same exactness. The steady study of the amplifier board takes about 30 s instead of about 32 s in Chrome on four cores, its warm-up over an hour about 23.5 s instead of about 24.5 s. Temperatures did not change in the digits shown.

## [1.742.0] - 2026-11-24

### Added

- Simulation results are saved with the model and come back when it is opened. Every solved structural, modal and thermal study of a part or assembly is written to a results file (`.mcadres`): beside the assembly file when the assembly is saved into its folder, and as its own file beside the model in Pack and Go; a part or assembly saved as a single file (and every file in a vault) carries it inside. Opening the model shows the last results of the active study at once, with the date they were solved; results solved for an earlier state of the model or study open marked out of date, with Solve beside them. A `.mcadres` file can also be opened together with its model, or on its own over that model. A steady thermal study also goes into the results file as a thermal package (the board design app's format: `.vtu` surface temperatures, heat-source table, manifest). The study set-ups stay in the part or assembly file as before; files from older versions open as before.

## [1.741.0] - 2026-11-24

### Changed

- Thermal studies with radiation or natural convection spend less time on their surfaces, most of all a warm-up over time, which works those conditions out again at nearly every time step. What a surface point gives whatever the temperatures are is now made once and kept; the fourth powers of radiation are plain multiplications; natural convection no longer makes a temporary list per point. The warm-up of the amplifier board over an hour takes about 24.5 s instead of about 27 s in Chrome on four cores, its steady study about 32 s instead of about 34 s. Results agree to the last digits shown.

## [1.740.0] - 2026-11-24

### Changed

- Structural, modal and thermal studies fit their cut cells faster. The many sample points of a cell cut by the surface lie on lines; their sums are now made once per line instead of once per point, and the fitted points of a flat face are worked out one direction at a time. The amplifier board thermal study takes about 34 s instead of about 36.5 s in Chrome on four cores, the bracket static study with five passes about 13 s instead of about 15 s. Results agree to the last digits shown.

## [1.739.0] - 2026-11-24

### Changed

- Thermal studies of assemblies and boards build their equations faster. The points on the surfaces were found again for every cooling condition: convection face by face, radiation from all open surfaces and each body's own surface asked for the same triangles two or three times. Now a triangle's points, the answer to "is this point open to the air" and the fitted points of each flat patch are made once while the equations are built and shared. The heat that leaves through each condition is summed without the gradients it never used. The amplifier board study takes about 36 s instead of about 39 s in Chrome on four cores; the temperatures are the same numbers.

## [1.738.0] - 2026-11-24

### Changed

- Structural, modal and thermal studies cut their cells faster: the tests "does this triangle meet this cube" and "is this point inside the body", which run for every cube and every sample point, no longer make temporary lists. The first cutting of the cells of the amplifier board thermal study takes 2.9 s instead of 5.9 s in Chrome on four cores, of the bracket static study 1.3 s instead of 2.3 s, with the same results.

## [1.737.0] - 2026-11-24

### Changed

- Structural and thermal studies spend less time between passes. The moments of the integration points of each cut cell are kept, so a later pass adds only the higher ones instead of summing all of them again, and the cell of every point of the result plot is found once per study instead of in every pass. Bracket static study, five passes, Chrome on four cores: 16.6 s to 14.8 s; amplifier board thermal study, three passes: 42.5 s to 41.4 s, with the same results.

## [1.736.0] - 2026-11-24

### Changed

- Thermal studies build their equations faster. The terms on the faces between elements are summed as two products per entry instead of three, with the symmetric blocks summed once; the penalty measuring sums one triangle of its matrix; whole-body heat sources and the energy of a pass come from the moments of the integration points; the fitting of points on flat faces runs on all cores. Amplifier board study, three passes, Chrome on four cores: 48 s to 42 s with the same temperatures (results differ from 1.735.0 in the last digits).

## [1.735.0] - 2026-11-24

### Changed

- The factorisation of structural, modal and thermal studies, and the solves with it, run their inner loops in WebAssembly with SIMD. The factor now lives in a WebAssembly memory that every thread works on in place; each value is still one sum made the same way on every thread, so results do not depend on the number of threads (they differ from 1.734.0 in the last digits). Amplifier board thermal study, three passes, Chrome on four cores: 66 s to 48 s (factorising the third pass 17.6 s to 4.3 s) with the same temperatures; bracket static study, five passes: 24 s to 17 s.

## [1.734.0] - 2026-11-24

### Changed

- Thermal studies build their conduction, film and radiation matrices from moments. A product of two of an element's functions is a fixed sum of Legendre products, so its integral is a sum of a few hundred moments of the element's integration points instead of a pass over every pair of functions at every point; the matrices are the same to rounding. Amplifier board study, three passes, Chrome on four cores: 72 s to 66 s with the same temperatures (building the equations of the third pass 17 s to 12 s).

## [1.733.0] - 2026-11-24

### Changed

- Thermal studies take fewer points on flat faces and factor bigger systems directly. The points a film, radiation or held temperature uses on one element's part of a flat face are replaced by a few fitted points that integrate the same (a board's open surfaces: 1.08 million points to 0.31 million), and convection and radiation on the same faces share their points. A thermal system is now solved directly up to 1.5 × 10¹¹ multiplications and 7.5 × 10⁷ stored values, since conjugate gradients converge slowly between a board and its copper parts and a radiating study solves several times. The amplifier board's own study, three passes in Chrome on four cores: 97 s to 72 s, with the same temperatures.

## [1.732.0] - 2026-11-24

### Changed
- Static and modal studies with flat held or loaded faces build their equations faster. A flat face is many triangles, each with its own integration points; inside every cell they are now replaced by a few points that integrate the same. The bracket held on the underside of its foot had 240,000 points there on its fifth pass and now has 7,000. Five passes in Chrome on four cores: 32 s before, 24 s now. Results agree to twelve digits.

## [1.731.0] - 2026-11-24

### Fixed
- Analysis used one thread fewer than it started: in Chrome one helper thread got its jobs only after the solve had ended, so on a four-core computer two threads worked instead of three. Every helper now takes its jobs through a channel of its own and joins at once. The bracket study of 1.730.0, five passes, in Chrome on four cores: 42 s before, 32 s now. Results are unchanged.

## [1.730.0] - 2026-11-24

### Changed
- Static and modal studies with a large held face solve faster: the support's terms are summed per element and written once instead of point by point. A bracket held on the underside of its foot, five passes, in Chrome on four cores: 51 s before, 31 s now. Results agree to about ten digits.

## [1.729.0] - 2026-11-24

### Changed

- A static study solved again with other loads only (the next load case, or a force changed with Solve on change) reuses the factorised matrix of the solve before in its whole-body passes. A bracket, three passes: a second load case took 6.2 s before, 4.2 s now on four cores; 16.8 s before, 13.4 s now on one. Results are the same bit for bit.

## [1.728.0] - 2026-11-24

### Changed

- Structural, modal and thermal studies factor their matrix faster: the inner loop of the direct solver now works on four rows at a time. A bracket, five passes: 51.6 s before, 46.4 s now on one core; 16.7 s before, 16.0 s now on four. Results are the same bit for bit.

## [1.727.0] - 2026-11-24

### Changed

- Modal studies solve for all their mode shapes at once on all processor cores: each step of the search needs one solve per vector, and these now go out together. A bracket, three passes on four cores: 10.6 s before, 8.0 s now. Results are the same bit for bit.

## [1.726.0] - 2026-11-24

### Changed

- Static and modal studies measure the penalty of cut elements on all processor cores (it was the largest step still on one thread). A bracket, five passes on four cores: 20 s before, 16.6 s now. Results are the same bit for bit whatever the number of threads.

## [1.725.0] - 2026-11-24

### Changed

- Thermal studies share two more steps between the processor cores: the films, radiation and natural convection on the surfaces (made again at every step of the radiation loop) and the measuring of the penalty of cut elements. The board with five parts, four passes: 14 s before, 12.5 s on four cores. Temperatures are the same bit for bit whatever the number of threads.

## [1.724.0] - 2026-11-24

### Changed

- Thermal studies use all processor cores as well. Their equations (conduction in each element and the terms of the faces between elements) are built on every thread, and they are solved by the direct solver that shares its work between threads, wherever it is the cheaper one (as structural studies decide). With radiation or natural convection a pass now factors its matrix once: the later steps of the loop are solved with that factorisation in a few iterations instead of a new one each. A board with five parts, four passes: 30 s before, 16 s on four cores. Temperatures agree with before to the solver's tolerance, and are the same bit for bit whatever the number of threads.
- The first pass of every study finds its cells on all cores (the cubes the body fills or cuts, and the points inside the cut ones): the longest step of a first pass. A bracket's first pass took 7.5 s and takes 2.7 s on four cores; five passes 24 s → 19 s, the board above 16 s → 14 s.

## [1.723.0] - 2026-11-24

### Changed

- STEP, IGES and BREP files get their exact values sooner on 4-core computers: the exact geometry is read alongside the display mesh, as it already was with 6 or more cores. A 3.9 MB assembly STEP had exact measurements after 5.7 s instead of 8.4 s; its first picture comes 0.2 s later.

## [1.722.0] - 2026-11-24

### Changed

- Assemblies open faster: each part's mass properties are measured once in its own axes and moved with its components (or taken from the part's analysis that the parallel build or the disk cache already holds), where every component was measured again on each build, exact box included. Opening the steam engine assembly again (parts from the disk cache) takes 0.6 s instead of 1.5 s; the first open 5.9 s instead of 6.6 s. The part files beside an assembly are read at the same time instead of one after another.

### Fixed

- The analysis progress line in the status bar goes away as soon as a solve ends, instead of up to half a second later.

## [1.721.0] - 2026-11-24

### Changed

- Saved drawings show their views at once when opened: the drawing file now keeps the lines each view was last drawn with, shown while the model loads and the views are projected again. The steam engine assembly drawing showed its views after 8.9 s and now after 0.3 s. Older versions skip the kept lines.

## [1.720.0] - 2026-11-24

### Changed

- Saved parts and assemblies appear on screen at once when opened, even the first time on a computer: the file now keeps the model's display mesh, which is drawn while the features and parts are built; the built model then takes its place and faces can be picked. The model steam engine assembly showed after 7.2 s and now after about 1 s (its file grows from 44 KB to 540 KB). Files saved this way still open in older versions, which skip the mesh.

## [1.719.0] - 2026-11-23

### Changed

- Parts, assemblies, STEP files and drawings opened before now open from the disk cache after the app updates too. The cache used to be thrown away with every new version (several a day); it is now kept until the modelling kernel itself changes, which none of the last 49 releases did.

## [1.718.0] - 2026-11-23

### Changed

- Building the equations of a structural or modal study uses all processor cores too: fitting the points of the cells the body cuts (thermal studies share this part), each element's stiffness and the terms of the faces between elements. A bracket with five passes took 50 s on one thread and takes 24 s on four; the numbers are the same bit for bit whatever the number of threads.

## [1.717.0] - 2026-11-23

### Added

- While a study is solved the status bar shows what the solver is doing: the pass, the step (reading the geometry, cutting the cells, building the equations, factorising the matrix, solving, reading the results), a bar with per cent, the time so far and a Stop button. The model still turns and the rest of the app still answers while it runs.
- Analysis uses all processor cores for the heaviest step, the factorisation of the equations. This needs shared memory between threads, which the app turns on for itself from the second visit (the page then reloads from its own offline copy with the needed headers); on the first visit, and on machines with fewer than four cores, the solve runs on one thread with the same numbers.

### Changed

- Structural, modal and thermal studies solve faster on one core too: the direct solver now orders the equations to keep the factor small and works on dense blocks. A bracket with six passes went from 154 s to 86 s on one thread and 69 s on four in Chrome; the results agree with the previous solver to about eight digits.

## [1.716.0] - 2026-11-23

### Changed

- Thermal studies with radiation or natural convection are faster: each pass after the first now starts from the pass before's temperatures instead of from the ambient, so it settles in two or three solves instead of five or six. The results are the same. A board study of a 100 × 60 mm board with three parts took 7.5 minutes for two passes and now takes 5.8.

## [1.715.0] - 2026-11-23

### Changed

- Board thermal studies are finer where a part's heat enters the board: the solution starts two degrees higher in the cells under each part's footprint, pads or heatsink faces (one higher around them), and the board's cells follow its thickness. Against CalculiX on a board with copper pads, the hottest parts went from about 5 % too cool to within 0.4 %.

## [1.714.0] - 2026-11-23

### Added

- A thermal study's results have a summary card in the lower left of the view: the hottest temperature and where it is, the coolest, parts over their temperature limits and the shortest electrolytic life on a board, the heat put in with how far it is out of balance, and the estimated error. A click on the hottest line shows the temperature plot with the hottest point picked; the other lines open the matching table in the Study tab. The card folds to one line and stays so.
- Heat power can be typed in BTU/h.

## [1.713.0] - 2026-11-23

### Added

- **Heat from package** can say where each part's board share enters the board: through its pads (discs) and the air gap under its body (rectangles), each with its watts, as a board export may write them. The share then goes into the board at those places instead of spread under the whole part; a place that misses the board puts its watts under the part as before.

## [1.712.0] - 2026-11-23

### Changed

- **Heat from package** always keeps the package's split: each part's board share enters the board under the part, since parts are soldered to the board and never sit in the air. The **Keep the package's split** switch is gone, and a study saved with it off solves with the split kept.

### Fixed

- A board study's **Thermal package** gives each package part its whole power again, not only the share made in the part itself.

## [1.711.0] - 2026-11-23

### Added

- Thermal results list the hottest points (the local maxima of the temperature) in the Study tab; a click on one labels it on the temperature plot. Where the heat turns a sharp inside corner, the heat flux keeps rising as the passes refine, as stress does at such a corner: those corners are listed with a ⚠ and marked on the heat flux plot, whose Max label then names the highest flux away from them. Both lists save as CSV and go into the report.

## [1.710.0] - 2026-11-23

### Added

- A part file renamed or moved within the assembly's folder (into a subfolder too) is found again: opening the assembly looks through the folder for the file that holds the same part and points the reference at it, with a message saying which parts moved; Save keeps the new places. **Pack and Go** keeps the subfolders of an assembly's part files, and **Save to vault** of an assembly adds its part files to the vault at the paths its references name.

## [1.709.0] - 2026-11-23

### Added

- A thermal study made from a board's thermal package is compared with that package's map after Solve: the Study tab shows the hottest point of each, the mean and largest difference over the surface, and every part with its temperature in the map and in the study. **Show the difference on the model** colours it by study − map, red warmer and blue cooler. **Compare with a package map…** compares any thermal study with a package picked by hand (a ZIP or a .vtu); one written in another frame is moved onto the model by its box. The comparison goes into the report too.

## [1.708.0] - 2026-11-23

### Changed

- A thermal study with nothing to take the heat away (no convection, radiation, fixed temperature or heatsink, or all of them turned off) now stops before solving and names what would heat up for ever: the part, or every component of an assembly.

## [1.707.0] - 2026-11-23

### Added

- Board studies with **Keep the package's split**: a part whose heat path is a heatsink now puts its heatsink share into the heatsink body it touches, under the part, instead of making it in the part itself. The heatsink is found in the model as the body against the part that makes no heat of its own, so a transistor bent over onto a heatsink and one standing beside it both work without extra input. The **Heat paths** table gets a **Heatsink** column and a note with the total. With no heatsink body in the model, the share stays in the part as before.

## [1.706.0] - 2026-11-23

### Changed

- Assemblies reference their part files, as in other CAD apps. In Chrome and Edge, **Save** asks once for the assembly's folder and writes the assembly and every part and sub-assembly it uses there as files of their own; the assembly points at them. Opening the assembly again, switching back to its tab or coming back to the window reads the part files, so a part edited and saved in its own file updates every assembly that uses it. **Open part** on a component edits that part's file: the part's Save writes it, and Return to assembly brings the change back. A missing part file is marked ⚠, the component shows the last copy the assembly kept, and a bar over the view offers **Choose folder…**. The assembly still keeps a copy of each part, so it opens alone and in older versions. Older assemblies with their parts inside open as before and become files on their first Save. **Pack and Go** puts an assembly's part files beside it in the zip, where its references point. Toolbox fasteners stay inside the assembly; other browsers save one file with the parts inside, as before.

## [1.705.0] - 2026-11-23

### Added

- **Heat power** per item: with **Power of each face** ticked, every picked face takes the typed power instead of sharing it (two faces at 2 W make 4 W). In an assembly with **Throughout the whole component**, **Power of each component** makes the power in every component the picked faces are on. The study row says "2 W each".

## [1.704.0] - 2026-11-23

### Added

- Thermal results can be compared: the Study tab's **Compare** table (also in the report) sets a thermal result beside the same study's result before the last change, or beside another thermal study of the document. It lists the highest and lowest temperature and each component's highest, with the difference in K, and the heat put in with its change in %. Warm-up studies are compared at their end time, with other warm-up studies only.

## [1.703.0] - 2026-11-23

### Changed

- Thermal studies solve on change by default: a new thermal study (and one made by Simulate in MöbiusCAD) has **Solve on change** ticked, so once it has a heat source and a way for the heat to leave it solves by itself about a second after each change to the heat, cooling, ambient, material or model. Warm-up studies are solved only when you press Solve (the box is greyed for them). The plot picked in the legend (Rise above ambient, Heat flux) stays after every solve instead of going back to Temperature.

## [1.702.0] - 2026-11-23

### Added

- Board thermal studies: the Heat from package load's parts table takes each part's temperature limit and an electrolytic capacitor's rated life (hours at its limit). Part temperatures then marks the parts over their limit and gives each electrolytic's life by the 10 °C rule, marking those under 10,000 h; the report has the same column. Limits, rated lives and Rjc only change the verdicts, so the results stay up to date without solving again.

## [1.701.0] - 2026-11-23

### Added

- Help has a **Simulation** page: structural analysis (with thermal stress and the marked highest and lowest values in reports), thermal studies of parts and assemblies (heat sources, every kind of cooling, warm-ups over time, power cases, boards conducting by their copper, contacts) and board thermal maps (opening a package, the Thermal tab, isolating a part, clipping, board layers, comparing, Simulate). In English and Russian.
- Help covers what came since its last update: the left panel's icon tabs, the status bar's selection sizes, the Export dialog's mesh quality, sketch colours, construction and conflict marks, editing sketch entities in place, model edges and round outlines in sketches, hole positions from a sketch, the selection list and preselection, push/pull, face and feature colours, Hide/Show items, tangent edges, measuring inside a command, feature comments, Settings ▸ Keyboard, the mate bar, Isolate and explode lines, the drawing format painter, dimension alignment and right-click menus, the vault explorer and vault log ins, and new shortcuts (Ctrl+C / Ctrl+V, M in a command, Ctrl+,).
- First-use tips for a thermal map, a new simulation study and the vault explorer.
- With a thermal map shown, the status bar says how to read it (hover a part for its temperature, double-click it to show it alone).

### Fixed

- Help: the 3D model page also showed the Modelling page under it, since both used one tab id.

## [1.700.0] - 2026-11-23

### Added

- Thermal results of an assembly: a "Where the heat goes" table splits each component's heat into what leaves its own surface to the air, by radiation and into fixed temperatures, and what it conducts to its neighbours (hover the cell for each neighbour); the rows add up to the heat each component makes, and a row click shows that component alone. The report and the heat balance CSV carry the same split.

## [1.699.0] - 2026-11-23

### Added

- Warm-up results of an assembly: the chart over time draws each component's highest temperature beside the hottest point and the probes (the three hottest at first; a list under the chart picks which), time to reach a temperature is given for them too, and the CSV has a column for every component's highest temperature.
- A speed choice (×0.25 to ×4) beside Play on the legend of a warm-up.

## [1.698.0] - 2026-11-23

### Added

- Section planes through a board thermal map: the cut faces show the map's surface temperatures in a band along the cut outline, in the map's colours, and stay plain grey inside (a thermal package has no values inside the parts); the legend says so.

## [1.697.0] - 2026-11-23

### Added

- Report of a board thermal map (Thermal bar ▸ Report, PDF or web page): where the temperatures come from (the package and the app that wrote it), the settings, a summary, pictures of the view as shown and of the board from above and from below with the colour scale and hot-spot labels, the problems, every part with its power, temperature, limit, margin and capacitor life, the heat budget, the probes, the comparison with a second map, and the accuracy.

### Fixed

- A click with the thermal map's Probe tool also measured the face under it with Smart measure, whose label then showed in pictures: probe clicks now only probe.

## [1.696.0] - 2026-11-23

### Added

- A thermal study of the bare board STEP that MöbiusCAD writes from a Gerber set: with the board's thermal package, every part the STEP has no body for now stands in as a block (a cylinder for valves and electrolytics) of its package box, standing where the package puts it. Simulate then gives every part's heat, temperature and junction temperature, and the package's board share of each part's heat goes into the board under it.

### Fixed

- A thermal package on a bare board STEP from the PCB view matched nothing, so Simulate made a study with no heat: the board is now found by its outline (the exported board is centred on its mid-plane), and the map goes onto it without a misfit warning.
- A warm-up of a board study failed with "no specific heat" for parts taken as plastic: moulded part bodies are now taken as glass-filled nylon, which has one. A capacitor written as "47u 450V" is taken as an aluminium can.
- A warm-up of an assembly or board study listed no component or part temperatures, in the Study tab or the report: they are now given at the shown time.
- A loose Gerber set is named after what its files share ("amp" for amp-F_Cu.gbr, amp-B_Cu.gbr…), so its board STEP is amp-board.step, not amp-B_Cu-board.step.

## [1.695.0] - 2026-11-23

### Added

- Thermal studies take up to 6 passes. After three passes over every cell, passes 4 to 6 raise the accuracy only in the cells where the temperatures still move, and the Study tab and the report say in how many cells, as structural studies do.

### Changed

- Thermal results where bodies of very different conductivity touch (a part on a board, a board on a standoff) are more accurate: the joint now weighs each side by the other's conductivity. On the CalculiX comparison boards the hottest parts moved from 4 to 13 % too cool to within about 4 % with the default settings.
- A thermal study of an assembly with a thin body (a 1.6 mm board) makes its cells to suit that body rather than the whole assembly, up to 400 cells.
- Passes after the first build faster.

## [1.694.0] - 2026-11-23

### Fixed

- Study results at the edges and faces of a part sitting on a board (or of any body touching a thinner one) could be read from the neighbouring body's field carried past it, so a part's top corner showed a wrong, often much hotter, temperature. Each point is now read from its own body. This also applies to the stresses of assemblies.

### Added

- Thermal solver validation (`docs/thermal-validation.md`): closed-form benchmarks for a pin fin, an annular fin and a heated cylinder (all within 0.02 % of the rise), and a comparison with CalculiX on a heatsink (within 0.14 %) and two boards, with what still limits the boards.

## [1.693.0] - 2026-11-23

### Added

- Junction temperatures in board studies. After solving a study made from a board's thermal package, **Part temperatures** lists each package part's temperature beside its limit: the hottest point of its bodies, or, for a part whose package temperature is a junction (a transistor, a regulator), its case plus power × Rjc. Type Rjc (junction to case, K/W) in the new column of the Parts table of the Heat from package load; without it the case temperature is shown, marked with an asterisk. The package's heat-source table may give it in an `rjc_KW` column. The over-limit count, the report and the exported thermal package use these temperatures.

## [1.692.0] - 2026-11-23

### Added

- Thermal conditions are drawn on the model. In the Simulation tab every heat source, held temperature, convection, radiation, chassis wall and insulated face of a thermal study shows a callout on its faces with its symbol and value ("15 W", "40 °C", "10 W/(m²·K)", "ε 0.9"), in its own colour: red for heat, blue for held temperatures, cyan for convection, amber for radiation. Radiation sends dashed rays from its faces and a heat flux has an arrow into its face. Conditions on the whole body or on all open surfaces sit at the model's centre, and callouts that would cover one another are stacked. They give way to the temperature plot.

## [1.691.0] - 2026-11-23

### Added

- Insulated faces in thermal studies. **Insulated** on the Thermal bar takes faces no heat crosses, such as a face lying on foam, plastic or a part that is not modelled: convection and radiation on all open surfaces leave them out.
- Power by an expression of time in transient thermal studies. A heat load's **Over time** choice **Expression of t** takes the share of its power as an expression of t in seconds, such as `0.5 + 0.5*sin(2*pi*t/60)` or `min(1, t/120)` (sin and cos in radians, below 0 counts as 0); an expression that cannot be read is refused.

## [1.690.0] - 2026-11-23

### Added

- Chassis wall in thermal studies. **Chassis wall** on the Thermal bar takes the faces a part is bolted or wired to and either passes their heat to the room through a thermal resistance (1.5 K/W to begin with, about right for a folded steel or aluminium chassis) or holds them at a temperature. Its faces are left out of "all open surfaces", and the results show the heat it takes away and its mean temperature. In a board study that keeps the thermal package's split, each part's chassis share now enters the model on the chassis walls (shared by area) instead of leaving it; the Heat paths table gets a Chassis column, and a note says how many watts leave the model when there is no chassis wall yet.

## [1.689.0] - 2026-11-23

### Added

- Conductivity by direction in thermal studies. **Conductivity differs by direction…** in a part study's Material section (and an **XYZ** button on each component of an assembly study) takes the thermal conductivity along the model's X, Y and Z axes, for a laminate, a graphite pad or a heat spreader that conducts far better along its layers than through them. The values replace the material's conductivity for that study only; a conductivity table by temperature then scales all three. **Same in every direction** goes back to the material's value. A temperature load that takes its temperatures from such a study uses the same values.

## [1.688.0] - 2026-11-23

### Added

- Warning for electrolytic capacitors beside hot parts. A thermal map's problems list now warns about an electrolytic capacitor within 10 mm of a part using more than 1 W, with the distance, the hot part and how much the capacitor's surface temperature differs from one side to the other: heat from that part runs across it, so its hot side ages faster than its mean temperature says. A click on the warning selects the capacitor. A board study made from the map shows the same warning with its results.

## [1.687.0] - 2026-11-23

### Added

- CSV exports of thermal results. The thermal map's **Parts list** has **Export CSV** (one row per part in the table's order: power, highest and lowest temperature, limit, margin, capacitor life, heat path and whether it is over its limit or missing from the model), and a solved steady thermal study has **Export heat balance CSV** in the Study tab (heat put in, what each cooling item takes away with its mean temperature, area and film coefficient, the balance, radiation between faces, contacts and each component's heat and temperatures). Probes, paths and temperatures over time could already be saved.

## [1.686.0] - 2026-11-23

### Added

- Thermal maps on the model's own faces. **Colour the model's faces** in the map's legend colours the STEP's own surfaces from the nearest point of the thermal package on the same part, in place of the package's surfaces. Coarse model faces (a board top drawn as two triangles) are split down to about the package's spacing first, so the gradients stay. Hover, probes, isolating a part and the isotherm clip work as before, and a section plane cuts the coloured faces like the model.

### Fixed

- A section plane added while a thermal map was shown did not cut the map until the map was redrawn.

## [1.685.0] - 2026-11-23

### Added

- Isotherm clip on thermal maps. **Clip at a temperature** in the map's legend shows only the surfaces hotter (or, with **Cooler than**, cooler) than the temperature typed, in colour, with the rest of the board and the parts see-through, so the hot spots stand out. With **Rise above ambient** the temperature is typed in K above ambient. A saved picture names the clip.

## [1.684.0] - 2026-11-23

### Added

- Thermal overlay in the PCB view. With a board's Gerber set open in the PCB view, **File ▸ Add thermal map…** (or dropping the thermal package on the window) draws the package's board-face temperatures under the layers, which go at half their opacity over it, with a colour scale and the temperature under the pointer. **Bottom view** shows the bottom face. The new **Thermal** button on the PCB view bar hides and shows it. From a board's thermal map whose Gerber layers are under it, **PCB view** on the Thermal bar opens the set in the PCB view with the temperatures on.

## [1.683.0] - 2026-11-22

### Added

- A board's Gerber set travels with its STEP. Open the STEP together with its Gerber files (or a zip of them) and the STEP opens as the model and keeps the set. Its thermal map then gets the board layers under the temperatures at once, **Simulate** gives the board study's board its copper from the set, and Pack and Go puts the set beside the STEP. Gerber files dropped on the view while a board's thermal map or a board study is open go on that board instead of opening the PCB view. In a vault, a `<name>-gerber.zip` in the STEP's folder comes along when the STEP is opened. A thermal package may also carry the set itself in a `gerber/` folder, and its manifest may give the board's copper stack (`board`: layers, copper thickness, coverage), which **Simulate** uses for the board.

## [1.682.0] - 2026-11-22

### Added

- A board's STEP and its thermal package stay together. In a vault, opening the STEP also shows the package kept beside it in the same folder (`<name>-thermal.zip`), and opening the package opens the STEP beside it first, with the map on its bodies. Pack and Go puts the package in the zip next to the STEP.

## [1.681.0] - 2026-11-22

### Added

- Board layers under a thermal map. **Board layers** on the Thermal bar opens the board's Gerber set (files or a zip) and draws its copper, silkscreen and drilled holes under the temperatures, so tracks and silkscreen stay readable on the map. The layers are laid on the board by the outline's box (turned a quarter turn when the sizes fit better that way), each face shows its own side, and the legend has a slider for how strongly they show, an offset in mm for an outline that is not centred on the board, another Gerber set and Remove layers. The button hides and shows them.

## [1.680.0] - 2026-11-22

### Added

- Study reports mark the highest and lowest values. Every picture in a structural or thermal report has an arrow and a label at its maximum and minimum (only the minimum for a safety factor), dashed with "hidden from view" when the point is on the far side of the model, and a table under the picture gives each value and its X, Y, Z position.

## [1.679.0] - 2026-11-22

### Changed

- The side panel tabs fit on one line. Each tab now has an icon and a short name (Features, Study, Thermal, Tree, Measures, Vault) in a smaller font; when the panel is too narrow for all the names, only the open tab keeps its name and the others show their icon, and at the narrowest only icons are left. The full name is in each tab's tooltip, and the Measurements and Thermal count badges stay. The PCB view's Layers / Measurements tabs work the same way.

## [1.678.0] - 2026-11-22

### Added

- A hint for board models. A STEP that looks like a circuit board (a body named board or PCB, three or more parts named by designators such as R12 or C3, or a thin flat body larger than every other) now shows "This looks like a circuit board. Add thermal map…" in the status bar, so the board's thermal package is one click away. It shows once per file and goes when a map is added or × is clicked.

## [1.677.0] - 2026-11-22

### Added

- Temperature maps from other tools. A plain .vtu with no thermal package around it now opens as a map even when it has no Temperature_C array: the temperature is the only one-component point array, or the one whose name says temperature, and when several could be it a short list asks which one. An array whose name ends in K (or says kelvin) is read as kelvin and shown in °C. A file with no PartId gets its connected pieces as parts #1, #2 and so on, largest first, so a map from another simulation tool can be viewed on its own or laid on a STEP. Polygon cells are read too.

## [1.676.0] - 2026-11-22

### Added

- Air gaps and an interface material library in thermal studies. A contact in the Connections table can now be an Air gap: an air layer of a typed thickness (the gap Find connections measured, or 0.1 mm for parts that touch) that conducts by air's conductivity at the joint's own temperature, found by solving again until it settles. Pad or paste now has a Material list of common interface materials (gap pads, thermal grease, phase-change pad, graphite sheet, mica washer, polyimide film) that fills in thickness and conductivity, which stay editable.

## [1.675.0] - 2026-11-22

### Added

- Board copper from Gerber files in thermal studies. On a component marked as a circuit board, Copper from Gerber… reads the board's Gerber set (copper layers, outline and drill files, or a zip of them): each copper layer's coverage is measured on a grid of about 1 mm cells and plated holes add copper through the board where they are. The study then gives the board its conductivity cell by cell, so copper pours spread heat and bare board does not, instead of one even value. The board row shows a picture of the copper with each layer's share; Other Gerber files… reads a new set and Even copper goes back to the plain stack.

## [1.674.0] - 2026-11-22

### Changed

- Thermal studies solve again much faster when only powers, ambient or fixed temperatures change. The study keeps its grid, matrix and factorisation from the solve before, so only the load is made again: on a test block a re-solve took 56 ms instead of 390 ms. The results say when this happened. It applies when nothing depends on the temperatures (no radiation, natural convection or conductivity table); a change to faces, materials, film coefficients or contacts builds everything again.

## [1.673.0] - 2026-11-22

### Added

- Bolted joints in thermal studies. Two parts that a screw and nut (or a tapped hole) from the toolbox clamp together now pass heat through their contact as a bolted joint: a contact conductance of 5000 W/(m²·K) by default instead of a perfect contact, which is closer to two machined faces held by a bolt. The Connections table shows Bolted joint for such a pair with its conductance to type over, and Perfect, a pad or no contact can still be picked. Toolbox screws, nuts and washers now carry steel's thermal conductivity and heat capacity, so they no longer stop a thermal study.

## [1.672.0] - 2026-11-22

### Added

- Heat sources from a CSV alone. A board design app that writes only powers can give a thermal study its heat: open the board's STEP with a heat-source table (a CSV with `designator` or `step_bodies` and `p_total_W`, `part_id` and `t_limit_C` optional), or add the table to an open STEP with File ▸ Add thermal map…. The Thermal tab lists the parts with their power and limit, says which ones are not in the model, and Simulate makes the board assembly and a thermal study with those powers, as it does from a full thermal package.

## [1.671.0] - 2026-11-22

### Added

- Volume heat in thermal studies. Heat sources ▸ Volume heat makes heat throughout the part in W/m³ (type W/cm³, kW/m³ or W/mm³ too), like a resistor, a coil or a chemical reaction, so the power follows the part's volume as it changes. In an assembly it is made throughout the components the picked faces are on. It takes a power profile in studies over time like the other heat sources.

## [1.670.0] - 2026-11-22

### Added

- Power cases in thermal studies. A steady thermal study with two or more heat sources has a Power cases section under Heat sources: add cases (Idle, Full power, With signal…), name them and tick the heat sources each one runs. One Solve runs every case with the same cooling; the results show the hottest of them all at every point, a table with each case's hottest temperature and heat, and any case on its own with a click. The report lists the cases too.

## [1.669.0] - 2026-11-22

### Added

- Temperature rise and heat flow arrows on thermal results. The plot list of a thermal result has Temperature rise: how much hotter than the study's ambient each place is, in K, with the highest and lowest marked. Heat flow arrows (a box under the colour scale) draws arrows spread over the surface that show which way the heat flows, longest where the heat flux is highest; they go with any thermal plot and come off when the box is unticked.

## [1.668.0] - 2026-11-22

### Added

- Thermal results as a thermal package. A solved thermal study has a Thermal package button under its results: it saves a zip with the surface temperatures as a VTK file (opens in ParaView, PyVista or FreeCAD FEM), a heat-source table with each part's power and hottest temperature, the view as a picture, a manifest and a README, in the same layout a board design app writes. In a board study every package part keeps its number and name, so the zip dropped on the board's STEP opens as a thermal map with every part matched, ready to compare with the design app's own map.

## [1.667.0] - 2026-11-22

### Added

- Forced air in thermal studies. The Thermal bar's Forced air button (or Cooling by ▸ Forced air in a Convection item) cools the picked faces, or every open surface, with air blown by a fan. Type the air speed, or tick Speed from a fan's flow and type the fan's flow (m³/h) and the opening it blows through (cm²), and pick the flow direction. Each face gets its own film coefficient from the flat plate correlation (laminar, and laminar then turbulent on long fast runs) with its length along the flow; faces facing the flow are taken by their size. The results show the mean film coefficient it came to.

### Fixed

- The 1.665.0 section of this changelog had lost its heading.

## [1.666.0] - 2026-11-22

### Added

- Radiation between faces in thermal studies. Cooling ▸ Radiation between faces takes two sets of faces, picked by clicking (first faces, then second faces), and an emissivity for each side. The view factor between them is found by ray sampling, with other faces of the model blocking the view, and the heat is exchanged as between two grey surfaces. A valve bulb shining on the board under it, or a heater on a wall, can now be modelled; a part that only radiates to another counts as connected to it. The results list each exchange with its view factor, the heat it carries and the mean temperatures of both sides, also in the report. Steady and transient studies both use it.

### Changed

- When nothing takes the heat from a component, the message now suggests radiation between faces as well.

## [1.665.0] - 2026-11-22

### Added

- Conductivity that changes with temperature in thermal studies. In the Study tab's Material section, Conductivity changes with temperature… opens a small table of temperatures and conductivities (one row per line); over an assembly each component has its own k(T) button. Between the rows the conductivity is linear and beyond them it keeps the end values. The solve is repeated with each place's conductivity at its temperature until no conductivity changes by more than 0.5 %, and the results say how many times; transient studies take it at the temperatures as they change. A thermal stress study fed by such a thermal study uses it too.

### Fixed

- Thermal stress from an assembly's thermal study took the temperature gradient with the first component's conductivity everywhere; each component now uses its own (by direction on a board).

## [1.664.0] - 2026-11-22

### Added

- Thermal stress in assemblies. Loads ▸ Temperature now works in a static study of an assembly, and in a part whose bodies have materials of their own: each component expands by its own material's thermal expansion coefficient, so a steel part bolted or bonded to an aluminium one pushes on it as both warm. The temperatures can be one value everywhere or come from a thermal study of the same assembly, with its components, contacts and boards. A component whose material has no expansion coefficient is named; a rigid component does not expand.
- The Connections table of such a study gives the force each contact passes with the thermal push included.

## [1.663.0] - 2026-11-22

### Added

- Thermal stress. Loads ▸ Temperature in a static study of a part makes it expand with heat: one temperature everywhere, or the temperatures a thermal study of the same part finds (solved again with the static study, so its results go out of date when the thermal study changes). The stress-free temperature is 20 °C unless you type another; the material needs a thermal expansion coefficient. Where the supports stop the part growing, it is stressed.

## [1.662.0] - 2026-11-22

### Added

- Save the warm-up of a transient thermal study as an animated GIF: the GIF button beside the time slider records one frame per kept time from the current view, with the time, the hottest temperature and the colour scale on each frame.

## [1.661.0] - 2026-11-22

### Added

- Transient thermal studies. The clock button on the Thermal bar (or Over time in the study's Time section) turns a thermal study into a warm-up over time: set the end time, how often to keep results and the start temperature (ambient by default). The material needs a density and a specific heat.
- A heat source's power can change over time: switched on later, a duty cycle (on for some seconds in every period) or a table of times and shares of the power.
- Results over time: a time slider and Play in the legend move the plot, probes and labels through the run with one colour scale; the Study tab shows the start and end temperatures, the steady temperature the part would reach at full power, the heat put in, taken away and stored, a chart of the hottest point and every probe over time, Time to reach a temperature, and a CSV of the curves. The solver picks its own time steps.

## [1.660.0] - 2026-11-22

### Added

- Isolate a part of a thermal map. A double-click on a part in the Parts list or on the model (or Isolate on the Thermal bar) shows that part alone in colour with the rest of the board see-through; the legend says which part is shown, its hot spot label stays, and Esc or Show all parts brings everything back.
- Save picture on the Thermal bar, and File ▸ Export PNG while a thermal map is shown, draw the colour scale, the board's name, the hottest part, how many parts are over their limits, the accuracy, the ambient temperature and the hot spot labels into the PNG.

## [1.659.0] - 2026-11-22

### Added

- Compare two thermal maps of one board. Opening a second thermal package for a model that already has a map asks whether to replace the map or keep both and compare them. The map then shows A, B or the temperature change B − A on a diverging scale symmetric about zero (B flips between A and B), and the Thermal tab lists the parts by how much their temperature changed, with the ones found in one map only.
- The Thermal bar's Add button is now "Another map".

## [1.658.0] - 2026-11-22

### Added

- **Natural convection** (FRS-thermal FR-TBC-004): a Convection item can be set to *Natural convection (worked out)*. Each face then gets its own film coefficient from how it is tilted (upright, facing up, facing down), its size and how much hotter it is than the air, by the plate correlations for still air. The study is solved again until those coefficients settle, and the results show the mean film coefficient they came to.
- **Enclosure** (FR-TBC-010): a thermal study sits in an *Open frame* (factor 1, 25 °C), a *Vented chassis* (0.8, 35 °C) or a *Closed chassis* (0.55, 40 °C), or a custom factor. Picking a preset also sets the ambient temperature. The factor scales natural convection.
- **Down** (FR-TBC-011): gravity's direction for natural convection, −Z unless set otherwise.
- A board study made from a thermal package cools by natural convection. It takes its enclosure and its ambient temperature from the package, and works out which way is down from the board's orientation (parts up, parts down or standing upright).

### Fixed

- Long item names and descriptions in the Study tab no longer run into each other.

## [1.657.0] - 2026-11-21

### Added

- **Heat paths** (FRS-thermal TH3, FR-TBRD-003): the results of a board study made from a thermal package list, for each part, the share of its heat conducted into the board, the share leaving its own surface (convection, radiation, or a heatsink resistance on it) and the share going elsewhere (a modelled heatsink, other parts). Hover a row to see the split the package worked out. A cool part on a hot board shows a negative board share: it takes heat in from the board. The table is in the report too.
- **Keep the package's split**, in the Heat from package panel: each part's board share then enters the board under the part as a fixed power, a chassis share leaves the model, and the rest is made in the part. Off (the default), all the heat is made in the parts and goes where the conductances send it.
- The per-component results now know the heat leaving each component's own surface, so the heat balance of every part can be read.

## [1.656.0] - 2026-11-21

### Added

- **A circuit board conducts by its copper** (FRS-thermal TH3, FR-TBRD-010): in a thermal study of an assembly a component can be marked **Board**. Its conductivity then comes from its copper layers, not from a material: along the board the copper carries the heat (7.1 W/(m·K) for 1.6 mm with two layers of 35 µm at 40 % coverage), through it the laminate is in the way (0.31 W/(m·K)). The copper layers, their thickness in µm and the coverage are typed under the component, and both values are shown beside its name. A study made with Simulate from a board's thermal package marks the board by itself.
- The thermal solver takes a conductivity for each axis of a body, so a board lying square to X, Y or Z is analysed by direction; a tilted board gets the in-plane value every way, and the app says so.

### Changed

- A board study made with Simulate now gives higher temperatures for parts that sit on the board than 1.655.0 did, since heat no longer crosses the board's thickness as easily as it spreads along it.

## [1.655.0] - 2026-11-21

### Added

- **Simulate a board from its thermal map** (FRS-thermal TH3, FR-TSTU-004, FR-TBRD-001/002/010/011, FR-TLOAD-004): with a board's STEP and its thermal package open, **Simulate** on the Thermal tab makes an assembly in a new tab, one component per body of the STEP, named after the package's parts. The board gets an effective material (laminate with its copper), the parts get guessed materials (resistors alumina, valves glass, electrolytic cans aluminium, parts made for a heatsink copper, the rest epoxy) that you can change, and a thermal study is set up: ambient from the package, one **Heat from package** load with every part's power, and convection and radiation from every open surface. Press Solve, or first add a heatsink: insert its model as another component and place it on the part.
- **Heat from package** lists the parts with their power: untick a part to leave it out or type another power. Parts under 10 mW make no heat, as in the package.
- Convection and Radiation have **All surfaces open to the air**: every surface of the model except the areas where components lie on each other and the faces that have a condition of their own.
- Convection has **Heatsink (thermal resistance)**: the picked faces pass their heat to the air through a resistance in K/W, for a heatsink known only from its data sheet.
- Results of a board study show each part's highest temperature beside the limit from the package, with the parts over their limit in red and counted above the table.

### Changed

- Long notes in the Study tab's rows wrap onto a second line instead of widening the tab.

## [1.654.0] - 2026-11-21

### Added

- **Thermal studies of assemblies** (FRS-thermal TH3, FR-TCON-001..004): the Thermal button of the Simulation tab now works over an assembly. Every component is analysed as its own body with its material's thermal conductivity, and the components pass heat to each other where they touch or come within the gap tolerance. The Study tab lists the components (untick one to leave it out, or pick another material for the study only) and the connections. A contact is perfect unless you set it to **Pad or paste** (thickness and conductivity of the layer), **Contact resistance** (a contact conductance in W/(m²·K)) or **No contact** (insulated). Fasteners stay in the study as solids, since heat passes through them.
- Heat power has **Throughout the whole component**: click any face of a component and the power is made evenly inside it.
- Results of an assembly: a table by component with its highest and mean temperature and the heat made in it (click a row to show that component alone), and for every connection the heat passing through it and the temperature step across it. Both tables are in the report too.
- A component with no cooling of its own that touches nothing cooled is named instead of being solved.

## [1.653.0] - 2026-11-21

### Added

- **Board thermal maps**: open a board's STEP file together with the thermal package its design app writes (the `…-thermal.json` manifest with its `.vtu` temperatures and heat-source table, loose or as one zip, or a zip that holds the STEP too) and the temperatures are drawn on the 3D board and its parts. File ▸ Add thermal map… puts a package on the model already open, and a package alone opens on its own surface. Parts are matched to the model's bodies by name, then by size and place, and a package made for another version of the board says so. A **Thermal** tab in the command bar (Map on and off, Top and Bottom, Labels, Probe, Parts, Add map, Remove map) and a Thermal side page: where the result came from and how accurate it is, the problems (parts over their limit, short-lived capacitors, a hot board), the parts list sorted by margin with a filter and sortable columns, the power budget, probes with a CSV, and the life and board limits to check against. The legend sets the colours (heat, rainbow, grey), an automatic or fixed range and Rise above ambient; a summary card names the hottest parts; pointing at a part shows its power, temperature, limit and margin. The model stays measurable under the map.

## [1.652.0] - 2026-11-21

### Changed

- Structural analysis: **much faster solves**, modal studies most of all. A 12 000-unknown shaft's modal study went from 5 min 28 s to 25 s in the same browser, with the same frequencies.
  - Slender parts (shafts, strips, plates) stay on the direct solver whatever their size, as long as its factorisation is cheap; the iterative solver suited them badly (the third pass took 163 s with it, 17 s without).
  - The stiffness and mass loops no longer run unoptimised in Chrome (37 s of a 49 s pass), and are summed for half the symmetric matrix only, as are the terms between neighbouring cells.
  - Fitting the quadrature of cut cells takes a quarter of the moments (only those the cell's polynomials need) and evaluates them one direction at a time.
  - The factorisation and its solves run on plain row views with integer offsets (about 1.6 × faster), and a modal pass no longer multiplies the stiffness matrix out for every vector.

## [1.651.0] - 2026-11-21

### Added

- Simulation: **thermal studies of parts**, and a **Structural | Thermal** switch at the left of the Simulation bar. Structural keeps the commands it had; Thermal shows Thermal study, Material, Ambient, the heat sources (Heat power on faces or throughout the whole body, Heat flux) and the cooling (Fixed temperature, Convection with presets for still and moving air and water, Radiation), then Solve, Results and Report. The switch follows the open study, and a command of the other analysis opens the study of that kind used last, or starts one. A thermal study is solved meshless on the exact geometry like the structural ones, in up to three passes that stop once the temperatures settle; radiation is solved again until the surface temperatures stop changing. The Study tab shows the highest and lowest temperature, the heat put in and what each condition takes away with their balance, the estimated error and the passes; the plot shows temperature (°C) or heat flux (W/m²) with probes, a path, section planes and a report (PDF or HTML). A study with nothing to take the heat away, or with a material without a thermal conductivity, says so in plain words. Powers and fluxes take units (mW, W, kW; W/m², W/cm², W/mm²) and global variables.

### Changed

- Simulation bar: a modal study no longer shows the Loads group (it was greyed out).

## [1.650.0] - 2026-11-21

### Added

- Docs: **functional requirements for thermal analysis** (`docs/FRS-thermal.md`). First, opening a board's STEP file together with the thermal package its design app writes (temperatures on the 3D board and parts, a Parts list sorted by margin, problems, capacitor life, comparing two layouts), with the files' layout written down as the contract MöbiusCAD reads. Then steady-state thermal studies of parts and assemblies on the same no-mesh solver as the structural analysis (heat loads, natural and forced convection, radiation, thermal contacts, a board as a layered copper plate with its heat sources taken from the package), transient studies and thermal stress. The UI is planned around journeys with click budgets: opening the files is the whole set-up.

## [1.649.0] - 2026-11-21

### Added

- Smart measure: **arc/circle conditions** for every pair with a round pick, as other CAD apps' Measure tool has them. Whenever an arc, circle, round face, cylinder or sphere is measured against a vertex, a line, a face or another round feature, the result card switches between **Centre** (from the centre, or a cylinder's axis), **Minimum** (the nearest point of the rim) and **Maximum** (the farthest point); the details list all three. Arcs are measured on the arc itself, not the whole circle. With two round picks, **Custom** gives each its own condition. A pinned measurement keeps its condition, and selecting it lets you change it from its card.
- Drawings: **arc conditions on linear dimensions**. A horizontal, vertical or aligned dimension to a circle seen end-on can start at its centre, its near side or its far side (**First / Second arc condition** in the dimension's properties).

## [1.648.0] - 2026-11-21

### Added

- Structural analysis: **validation against CalculiX** on three real parts (FRS-structural NFR-SIM-022). Largest displacements agree within 1.8 %, peak stresses away from singular corners within 1.5 %; the comparison and how to run it again are in `docs/structural-validation.md`.
- A **structural test set**: hands-on scenarios on real parts and a real assembly (`tests/human/set-engine.mjs`, `set-shaft.mjs`), and `node tests/human/run.mjs sim-all` runs every structural scenario and writes one report.

### Fixed

- Structural analysis: the bodies of a multibody part that stand a hair apart (up to 0.001 mm) are joined; such a part was refused as "a body touches nothing".
- Structural analysis: a face that a slot cuts in two (the bore of a fork) was shown picked on both walls but supported or loaded on the first wall only. Every wall of a picked face is now used.
- Structural analysis: on parts with thin leftovers of cells the higher passes could overshoot (strain energy several per cent too high) or stop with "the stiffness matrix is singular". The penalty that joins a cut element to its neighbours is now measured for that element instead of taken from a formula.
- Structural analysis of assemblies: a component much thinner than the others (a plate between thick parts) made the solver stop with "the stiffness matrix is singular" in the first or second pass. The scraps of cells at the rim of such a component are now joined to their neighbours.
## [1.647.0] - 2026-11-21

### Fixed

- Sketches: snapping a point to a model edge (its end, middle or centre), or picking a model edge for a relation or a dimension, no longer draws that edge into the sketch as a dashed construction line. The relation to the model edge is kept, as in other CAD apps; the copy that holds it is shown only under the pointer, while selected or when its edge is gone, and it is removed with the last relation, dimension or curve that uses it. Edges converted on purpose (Convert Entities, Project face edges) are drawn as before.
- Revolve no longer takes such a hidden model edge copy as its default axis.

## [1.646.0] - 2026-11-21

### Changed

- **Hole positions**: only sketch **points** become hole centres, as in other CAD apps. The ends of lines and arcs in a position sketch (or in an existing sketch picked for a hole) no longer get holes, so lines can be drawn there to dimension the points from.

## [1.645.0] - 2026-11-21

### Changed

- Sketch **relations have icons**, as in other CAD apps: the Add Relations buttons of the sketch panel, the Relations list, the K and right-click relation menus, the glyphs beside sketch entities and the inference beside the cursor while drawing all show the relation's icon (horizontal, vertical, coincident, tangent, parallel, perpendicular, equal, midpoint, symmetric, concentric, collinear and the rest) instead of a letter or a text-only button. The 3D sketch's relation buttons and list have them too.

## [1.644.0] - 2026-11-21

### Added

- Structural analysis: a **material for one study only** (FR-SMAT-003). **In this study** under Material picks another material for the part, or for each body of a multibody part, in that study alone; the part keeps its own material, and No material goes back to it.
- Structural analysis of assemblies: **mates guide the connections** (FR-CON-008). A pair of components joined by a hinge or concentric mate is pointed out under the Connections table, and **Make sliding** lets the two turn and slide on each other instead of being bonded.

## [1.643.0] - 2026-11-21

### Added

- Structural analysis of assemblies: **spot welds** (FR-CON-024). **Spot weld** on the Simulation tab takes points clicked on a face and a diameter; each spot goes through that component and joins it to the one behind it over a disc of that size. The results list the number of spots, the largest force of one spot and its stress over the spot's area.
- Structural analysis of assemblies: **adhesive layers** (FR-CON-025). The connection type **Adhesive** joins two components through a thin elastic layer with a thickness and an elastic modulus, instead of bonding them rigidly; the Connections table gives the force the layer carries.

## [1.642.0] - 2026-11-21

### Added

- Structural analysis: **Solve on change** (FR-STU-022). Ticked under Accuracy, a study is solved again by itself a moment after every change to the model or to the study, once it has a support and a load; an open panel or command is waited for.
- Structural analysis: the **memory a pass needs** is worked out before the pass starts (FR-SOL-020). A study whose first pass would take more than 1.5 GB is refused with what it needs and what to do; a later pass that would not fit is not started, and the results say that the passes ended there. Hover the Unknowns of a pass for the memory it took.

## [1.641.0] - 2026-11-21

### Added

- Structural analysis: **modal studies of assemblies** (SA4). **Modal study** on the Simulation tab of an assembly finds the natural frequencies and mode shapes of the components vibrating together, through the same connections, bolts, welds, connectors and masses as a static study.
- Structural analysis: **Compare** (FR-STU-023). The end of a study's results puts them beside another solved study of the same kind, or beside this study's own result before the last change: highest stress, displacement and safety factor, or mass and the first six natural frequencies, with the difference in per cent. The comparison is in the report too.
- **Duplicate study** (⧉ next to the study's name) copies a study with its supports, loads and settings, to try a change and compare. **Rename study** (✎) types its name anew; the study used last is remembered for each document (FR-STU-003).
- Structural analysis results: the reactions **in total** and how far they are **out of balance** with the applied loads, in per cent (FR-RES-006); a reaction's tooltip also gives its moment about the origin.
- **Show only a range of values** in the plot's legend (FR-RES-007): only the places at or above, or at or below, a typed value are drawn in colour, for example a safety factor at or below 2.
- **Export CSV** under the hot spots saves their places and stresses, and **Deformed shape as STL** saves the deformed shape (or the shown mode shape) at the scale drawn (FR-REP-003).

## [1.640.0] - 2026-11-21

### Added

- Structural analysis of assemblies: **welds** (FR-CON-022). **Weld** on the Simulation tab joins two components along edges of one that lie on the other: click the edges on the model and type the throat. The weld is an elastic seam along those edges, so with the components' connection set to Sliding or Not joined it carries the load between them. After a solve the results list each weld's force, its largest force per length and the stress over the throat (hover a row for the welded length and the mean); the report has the same table. Only the part of an edge that lies on the other component is welded. A weld can be left out of a solve like a load.
- Structural analysis: **connectors** (FR-CON-023), in parts and assemblies. **Connector** on the Simulation tab ties two groups of faces together: click the faces of the first side, then of the second. A rigid connector makes the two sides move as one; a spring connector takes a stiffness along X, Y and Z and, when wanted, a turning stiffness. With components set to Not joined a connector carries the load between them, and after a solve the results list each connector's force, moment and, for a spring, its stretch.
- Structural analysis: **masses** on faces (FR-CON-023). **Mass** spreads a mass in kg over the clicked faces without adding stiffness. It counts in gravity, centrifugal loads and inertia relief, and it lowers the natural frequencies of a modal study.
- The Simulation tab groups Weld, Connector and Mass under **Connections**.

## [1.639.0] - 2026-11-21

### Added

- Hole: **positions from sketch points**, as in other CAD apps' Hole command (FR-FT-052). A click on the face (or **Place and dimension positions** on the Positions tab) opens the hole's own position sketch on that face with the Point tool, with a point where you clicked. Place more points, dimension them to edges, the origin or each other, add relations, and the holes preview live as you go; ✓ goes back to the hole panel. The hole and its sketch are one undo step, and ✕ on the hole takes the sketch away again.
- Holes can also use the points of an **existing sketch**: select it before Hole, or pick it in the tree while the hole panel is open. Free points and the ends of lines and arcs that are not construction get a hole.
- The position sketch sits under the hole in the tree. **Edit position sketch** (right-click the hole) or a second double-click on the hole changes the positions later, and the holes follow. Copy and paste of a hole takes its sketch along.
- Older holes with typed positions keep them; their first click on the face turns those positions into a position sketch.

## [1.638.0] - 2026-11-21

### Added

- Sketches take the **outline of a round face** seen side-on as an edge, as other CAD apps do: the side of a fillet, a pin or a rod lying along the sketch plane, a cone, or a sphere seen from any side shows an outline where the model has no edge. Smart Dimension, relations (a click on the model in Select) and Convert Entities now pick it, and the sketch curve made from it stays on that outline when the model changes (a bigger pin moves the line out with it).

### Fixed

- A sketch dimension or relation could not take a round edge seen edge-on (the end arc of a fillet or a pin seen from above shows as a straight line): it is now picked as that line.
- In a sketch, an edge right beside a narrow face's centre or a fillet's corner point could not be clicked for a dimension, a relation or Convert Entities: the point snap won and no edge was taken. The nearest edge is now used.

## [1.637.0] - 2026-11-21

### Added

- Structural analysis of assemblies: **bolts** (FR-CON-020, FR-CON-021, FR-LOAD-010). A toolbox screw placed in an assembly is analysed as a bolt, not as a solid: an elastic beam between the face under its head and the face its nut presses on, or the wall of the tapped hole it is screwed into; washers on its axis go with it. The **Bolts** list in the Study tab shows every screw with what was found for it, its property class (4.6 to 12.9, A2-70, A4-80) and a preload, typed as a tension in N or as a tightening torque in N·m (nut factor 0.2). After a solve the results list each bolt's tension, shear, bending moment and its safety factor against the proof stress of its class; the report has the same table. A preload is left in the bolt exactly once the joint has settled under all the bolts together. Untick a screw to analyse it as a solid as before.

### Fixed

- Toolbox: a click beside a hole seen straight on (Top or Bottom view) now places the fastener on that hole; before, only a click on the hole's wall did.
- Toolbox parts carry steel with its elastic constants, so a study no longer stops on a screw that is analysed as a solid.
- Structural analysis: a long row in the Study tab no longer makes the whole tab scroll sideways.

## [1.636.0] - 2026-11-21

### Added

- Structural analysis of assemblies: **rigid components** (FR-CON-001). **Rigid** beside a component in the Study tab makes it move as a body: it does not deform and shows no stress, its mass still counts (weight, spinning), and it passes loads on to the components it touches. Use it for a motor on a bracket or a stiff fixture. A rigid component needs no elastic modulus, only a density when the study has gravity.
- The results by component and the report say which components were rigid.

## [1.635.0] - 2026-11-21

### Added

- Structural analysis of assemblies: results on **exploded views** (FR-CON-031). With a plot shown, Explode moves the contours apart with their components (animated like the view itself, deformed shape, labels and probes included), and Collapse brings them back. Dragging a component takes its contours along too.
- A component hidden by **Isolate** is left out of the plot, and a see-through component (its own transparency, a display state, or Isolate's *Make others transparent*) is shown as itself, so the results behind it can be read.
- A component's colour and transparency no longer make a study's results out of date.

### Changed

- While components are moved apart, section planes cut the plain model: results on a section are painted for the assembled position only.

## [1.634.0] - 2026-11-21

### Added

- Structural analysis of assemblies: results **By component** (FR-CON-030). The Study tab lists every component with its highest von Mises stress, largest displacement and lowest safety factor against its own yield strength.
- A click on a row shows that component alone: the others fade to ghosts, the colour scale and the Max / Min labels are the component's own. The same click again, or **Show all**, brings the whole assembly back.
- The report has the same table.

### Fixed

- Vault dialogs: a dialog opened right after another one closed could be answered by the closing of the first, and then stayed open doing nothing (seen at the log in after closing Users…).

## [1.633.0] - 2026-11-21

### Added

- Structural analysis of assemblies: a **Components** list in the Study tab. Untick a component to leave it out of the study (FR-CON-001): it stays in view as a ghost, the solver does not see it, and a support or load still on it says so when solving. At least one component always stays.
- A component can be analysed with another material than its part's, for this study only (FR-CON-002): click the material beside its name. The part itself is not changed; **No material** in the dialog goes back to the part's material.
- The report lists the components left out.

## [1.632.0] - 2026-11-21

### Added

- Structural analysis of assemblies: **Find connections**. The button in the Study tab lists the pairs of components that touch, overlap or face each other within the gap tolerance before anything is solved, each with its contact area and its gap, so a pair that is missing or should slide can be set right first (FR-CON-003, FR-CON-004). A solve fills the same list.
- A click on a row of the Connections table shows the contact on the model: orange where the first component lies on the second, blue on the second.
- With four or more pairs the table can be narrowed to one component or one type, and **All shown** sets the type of every listed pair at once.

## [1.631.0] - 2026-11-21

### Added

- Structural analysis of assemblies: **connection forces**. After a static solve each row of the Connections table shows the force the first component passes to the second over the contact and its moment about the centre of the contact (hover a value for its X, Y, Z parts). The report lists them too.

## [1.630.0] - 2026-11-21

### Added

- Structural analysis of **assemblies**. The Simulation tab now works on an assembly: every shown component is analysed with its part's material (or its bodies' own), and components that touch, or come within the gap tolerance (0.1 mm unless changed in the Study tab), are joined, so small modelling gaps need no clean-up. Supports and loads are picked on the components' faces as on a part. After a solve the Study tab lists the pairs found under Connections with their contact areas; each pair can be Bonded, Sliding (free to slide along the joint) or Not joined. A component that nothing holds is named in the message. Static and modal studies, the plots, probes, sections and the report work as for a part.

## [1.629.0] - 2026-11-21

### Added

- Structural analysis: **bodies with their own materials**. A body that has a material of its own (Material… on the body in the Features tree) keeps it in static and modal studies: each body is solved with its own stiffness and density, joined to the others where they touch. The safety factor uses each body's yield strength, and the report lists the bodies' materials.

### Fixed

- Structural analysis: a part whose surface reaches a little way into the next row of solver cells (for example a plate a bit thicker than a whole number of cells) could come out too stiff in bending.

## [1.628.0] - 2026-11-21

### Added

- Structural analysis: **inertia relief**. With Inertia relief ticked under Supports, a static study solves a part that nothing holds: the loads are balanced by the inertia of the acceleration they give it, and the results show that acceleration. The study's supports are left out.

### Fixed

- Structural analysis: very small energy changes and error estimates no longer widen the passes table past the Study tab.

## [1.627.0] - 2026-11-21

### Added

- Structural analysis: **load cases**. A static study with two or more loads can hold up to 8 cases, each with its own ticked loads and the same supports. Solve runs them all; the results show one case or the envelope (at every point the highest stress of any case), with a table of each case's highest stress and displacement, and the report lists them.

## [1.626.0] - 2026-11-21

### Added

- Structural analysis: **results along a path**. Path in the plot's legend takes two clicks on the plot; the Study tab then charts the shown result along the straight line between the points, inside the part too, and saves the places and values as CSV. The path is kept with the study.

## [1.625.0] - 2026-11-21

### Added

- Structural analysis: **results on section planes**. With a section plane on, the cut face of a static study is coloured by the shown result (stress, displacement, safety factor or error estimate) inside the part, on the same scale as the plot, and follows the plane as it is dragged and the deformed shape.

## [1.624.0] - 2026-11-21

### Added

- Structural analysis: **Local accuracy**. Pick faces and a level from 1 to 3, and a static study starts that many steps more accurate where the part meets them, from the first pass on. The items are listed under Accuracy in the Study tab, can be edited, left out or deleted, and go into the report.

## [1.623.0] - 2026-11-21

### Added

- Structural analysis: **Remote load**. A force and a moment act at a point, typed or picked on the model, and are carried to the picked faces as if the point were joined to them: the faces get the force spread evenly plus the moment the offset makes.

## [1.622.0] - 2026-11-21

### Added

- Structural analysis: **Torque**. A moment about the axis of the picked cylindrical faces, spread over them as a traction round the circumference; an arrow shows the axis it turns about.
- Structural analysis: **Bearing load**. A force pressed onto the half of a hole or shaft that faces it, strongest in the middle and fading to nothing at the sides, as a pin or a bearing loads its seat.
- Structural analysis: **Hydrostatic pressure**. A fluid of a given density presses on the picked faces below its surface, growing with depth; faces above the surface carry nothing.

## [1.621.0] - 2026-11-21

### Added

- Structural analysis: **Elastic support**. The picked faces rest on springs, with a stiffness per area along the face normal and in the face (N/mm³); the support's reaction is listed like any other.
- Structural analysis: **Enforced displacement**. Faces, edges or corner points are moved by a given distance along X, Y or Z, the other directions stay free. It loads the part by itself, so such a study needs no force.
- Structural analysis: **Centrifugal load**. The part spins about a world axis through the origin, or about the axis of a clicked cylindrical face, at a speed in rpm (rad/s and Hz are understood too), with an optional angular acceleration.

## [1.620.0] - 2026-11-21

### Added

- Structural analysis: a part made of several bodies is analysed **bonded**. The bodies are joined wherever they touch and solved as one piece of the part's material, for static and modal studies; the Study tab says how many bodies were joined.

### Changed

- Structural analysis: a study of a part with a body that touches no other body, or with bodies that have a material of their own, is refused with a message saying why (it used to say only that one body is supported).

## [1.619.0] - 2026-11-21

### Added

- Structural analysis: a modal study can find **Modes in a frequency range** (From and To, Hz) instead of the lowest N; the modes are found from the lowest up until one lies above the range, and a note says so when the range holds more than a study finds.
- Structural analysis: **Add the effective masses up** in the mode table shows the running total along X, Y and Z, and the report lists it too.
- Structural analysis: **Speed** in the legend of a modal study (×0.25 to ×4) for the mode animation and the recorded GIF.

### Changed

- Structural analysis: a modal study finds up to 50 modes (was 30).
- Structural analysis: checked against the free square plate benchmark (first five elastic frequencies within 2 %).

## [1.618.0] - 2026-11-21

### Added

- Structural analysis: **Record GIF** in the legend of a modal study saves one swing of the shown mode shape, in the current view, as a looping animated GIF.
- Structural analysis: a modal study takes an **Excitation** frequency (for example `3000 rpm` or `50 Hz`). Modes within 10 % of it are marked in the mode table, with a resonance warning in the Study tab and in the report. Changing it does not make the results out of date.

## [1.617.0] - 2026-11-21

### Added
- Structural analysis: **modal studies** (Simulation ▸ **Modal study**): the natural frequencies and mode shapes of a part. A modal study takes supports only (none = a free part) and no loads; pick how many modes to find (6 by default, up to 30) and Solve. Like a static study it works on the part as it is, in up to three passes that stop once no frequency changes by more than the target.
- The Study tab lists the modes with their frequency and **effective mass** along X, Y and Z, and their sums; modes at 0 Hz of a free or partly held part are marked as rigid-body motions. Click a mode to see its shape on the model, **animated** (Animate in the result panel), coloured by displacement, X, Y or Z.
- The report of a modal study holds the mode table and a picture of the first mode shapes; its results are kept between sessions like a static study's.

## [1.616.0] - 2026-11-21

### Added
- Structural analysis: **results are kept between sessions**. A finished solve is stored in the browser's disk cache under the model, the material and the study's set-up; opening the part again shows its results (numbers, hot spots, probes and, with **Results**, the plots) without solving. Any change to the model or the study still asks for a new solve.
- Structural analysis: **load values take expressions**, units and global variables: `2 kN`, `30 psi`, `3 * F + 10`, `1 g` for gravity. The text is kept, and the value follows the variables like a feature's does, so an equation can drive a load.
- Structural analysis: the **probes are listed in the Study tab** with their places, von Mises stress and displacement; a row's × removes that probe, **Export CSV** is there too.

## [1.615.0] - 2026-11-21

### Added
- Structural analysis: a **Fixed support** and **Fixed in directions** can hold **edges** or **corner points** as well as faces (**Holds** in the support's panel), so a part can rest on two edges or stand on three corners. Free motions are still found before solving: an edge alone leaves the turn about itself, a point three turns. The stress right at such a support is a singularity and is marked as one in the hot spots.
- Structural analysis: **probes are kept with the study**. A probe is stored as a point of the model, so it is saved in the part file, comes back after every solve and can be undone. **Export CSV** in the legend saves every probe's place, von Mises stress, displacement with its components and safety factor.

## [1.614.0] - 2026-11-21

### Added
- Structural analysis: **hot spots**. The Study tab and the report list the highest stress peaks of a solved study with their places; the stress plot labels the highest one, and a click on a row labels that peak too. Other plots label their highest (and lowest) value. **Highest and lowest values** in the legend turns the labels off.
- Structural analysis: **stress singularities** are found and marked. A peak that keeps rising with every pass while the strain energy has settled (a sharp inside corner, a point load, the edge of a fixed face) is marked ⚠ "Stress singularity: value depends on refinement" in the list, on the plot and in the report. The Study tab then also shows the highest stress away from singularities, and the safety factor uses it.

## [1.613.0] - 2026-11-21

### Added
- Structural analysis: **local refinement**. A study can run up to **six passes**: the first three raise the accuracy over the whole part as before, and each later pass raises it only in the cells that hold most of the estimated error (at clamped edges, corners and under loads), so the answer keeps improving for a fraction of the unknowns a whole-part pass would need. The Study tab and the report say in how many cells each local pass worked.
- Structural analysis: **Stop at energy change** in the Study tab sets the energy change (in %) at which the passes stop early; it was fixed at 2 %.

## [1.612.0] - 2026-11-21

### Added
- Structural analysis: a **Force** can act on **edges** or on **corner points** as well as on faces (**Acts on** in the Force panel). A force on edges is spread over their length, a force on points is shared equally between them; both are given by X, Y, Z components. Edges and points are kept by the names of the faces that meet there, so the load follows the model through edits. They are drawn on the model and listed in the study tree and the report.

## [1.611.0] - 2026-11-21

### Added
- Structural analysis: **Report** (Simulation tab, and under the results in the Study tab) saves a solved study as a **PDF** or a **web page**: the study and its settings, the material, supports and loads with their values, the results table with reactions, pictures of the stress, displacement and safety factor plots in the current view with their colour scales, pinned probes, the passes with the convergence chart, and the assumptions. The text follows the interface language.
- Structural analysis: the results in the Study tab state the assumptions of the analysis (linear elastic, small displacements).

## [1.610.0] - 2026-11-20

### Added
- Structural analysis: an **estimated error** for every solve. Each pass shows how far the pass before it was from it, in the energy norm; the Study tab gives the result's own error (extrapolated from the passes, or as an upper bound after two passes), a column in the passes table and a small **convergence chart**.
- Structural analysis: the **Error estimate** plot in the results legend shows where the last pass still changed the solution, which is where more accuracy would pay off (usually at clamped edges and sharp corners).

### Fixed
- Structural analysis: a part whose faces fell almost on the middle of the solver's cells (a block drawn by hand, for one) could be solved wrongly at the highest pass: the large uncut pieces of such cells had too few integration points, so the last pass was slow and less accurate than the one before. They now get enough points for every pass, cells are lined up with a part that is within a hair of fitting them, and the coupling between cut cells is stiffer where a cell holds little material.

## [1.609.0] - 2026-11-20

### Added
- Structural analysis: **Probe** in the results legend. With it on, a click on the plot pins the value at that point (stress, displacement or safety factor, whichever is shown); the labels follow the view and the deformed shape, change with the plotted result, and each has its own ×. **Clear probes** removes them all, Esc ends probing.

### Changed
- Structural analysis: the standard and reference planes are no longer drawn over a result plot, where they washed out its colours. They come back when the plot is hidden or goes out of date, and still show while a plane is selected.

## [1.608.0] - 2026-11-20

### Added
- **Structural analysis of parts: static studies** (first release in the app). A part has a new **Simulation** tab: New study, Material, supports (**Fixed support**, **Sliding**, **Hinge**, **Fixed in directions**), loads (**Force**, **Pressure**, **Moment**, **Gravity**), **Solve** and **Results**. A support or load opens a panel with ✓/✕; click faces on the model to add or remove them, and they are shown green (supports) or pink with an arrow (loads). The study is kept in the part file, follows the model through edits by face names, and every change is an undo step.
- The part is solved as it is, with no mesh to make: up to three passes of rising accuracy on the exact geometry, with progress and Stop. The **Study** tab beside the model lists the material, supports, loads and results: largest von Mises stress and displacement, the lowest safety factor against yield, the applied load, the reaction at each support, and a table of passes with the change in strain energy.
- Results on the model: von Mises stress, displacement (total, X, Y, Z) or the safety factor against yield (when the material has a yield strength) as a colour plot with a legend, on the **deformed shape** (automatic or typed scale, the undeformed model stays as a ghost) or on the model as it is. Results go out of date, and the plot comes off, when the model, the material or the study changes.
- Clear messages when a study cannot run: no material with an elastic modulus, no loads, supports that leave the part free to move (with the number of free motions), a face that is gone, more than one solid body.

## [1.607.0] - 2026-11-20

### Added
- Structural analysis, first step (the method spike, not in the app yet): the solver core that later releases build the Simulation tab on. It covers the part's cells, polynomial fields, quadrature on the exact faces, supports and loads, and a direct and an iterative solver. It is checked against beam theory, a thick pressurised cylinder and a real modelled bracket (volume within 0.0002 %). The results are in `docs/structural-spike.md`.

## [1.606.0] - 2026-11-20

### Added
- Docs: **functional requirements for structural analysis** (`docs/FRS-structural.md`). Analysis straight on the exact model with no meshing step, adaptive passes that refine by themselves, and loads and supports that stay on their faces after edits. Phases: a method spike, then linear static analysis of parts, modal analysis of parts, static analysis of assemblies with automatic connections, bolts and welds, and modal analysis of assemblies; buckling, thermal and contact come later. Everything runs in the browser with free tools only.

## [1.605.0] - 2026-11-20

### Added
- Vault: **user accounts and log in**. Vault ▸ Users… (or ⋯ ▸ Users…) lets an Admin turn log ins on with their own password, then add users with a starting password and their roles (Designer, Checker, Approver, Admin), reset a password, turn an account off or remove it. A vault with accounts asks for a user name and password each time it is opened, and a user picks their own password at the first log in. Everyone can change their password (⋯ ▸ User), and Vault ▸ Log out lets another person log in on the same computer. Roles then come from the accounts, and nothing in the vault can be changed before a log in. Accounts are kept in the vault itself (salted PBKDF2 hashes in vault.json), so a vault in a shared or synced folder needs no server. It is a check inside MöbiusCAD, not encryption: anyone who can read the vault folder can read its files. A vault without accounts works as before.

### Fixed
- Vault: **Enter in a vault dialog's field presses its OK button** (log in, New folder, rename and the other small forms). Before, Enter pressed Cancel.

## [1.604.0] - 2026-11-19

### Fixed
- Sketches: **Convert Entities takes any model edge** that is not seen end-on. A spline, an ellipse or a circle on a sloping face becomes a fixed spline along its projection, and an arc or circle seen edge-on becomes a line, as in other CAD apps; each copy follows its edge when the model changes. Before, only straight edges and circles square to the sketch were converted and the rest were refused.
- Vault: **Enter in the vault name box** makes the new browser vault, like its New vault button. Before, Enter did nothing.
- Vault explorer: the **Part number** box on the data card has room for the number; its New number button is a small #+ button.

## [1.603.0] - 2026-11-19

### Fixed
- Parts: **Extrude, Cut and Revolve with no sketch left to use** start a sketch (on the picked flat face, else on the plane you pick) and carry on with the command when you close the sketch, as in other CAD apps. Before, they took the last sketch even when a feature already used it, so Cut cut away the whole part through its own extrude's profile.
- Parts: a **cut that would take the whole body away** says "The cut removes the whole body." Before, the geometry kernel stopped and was restarted.
- Sketches: **Esc ends a spline** at the last point placed and keeps it, as it keeps a chain of lines. Before, the spline was thrown away.

## [1.602.0] - 2026-11-19

### Fixed
- Drawings: **sheets can be renamed** (Name in the sheet's properties, F2 on the sheet, or Rename in its menu); the sheet tab follows. Before, a sheet kept its "Sheet n" name.
- Drawings: **F2 renames** the selected view or sheet.

### Added
- Drawings: **right-click menus** on the sheet and in the drawing tree: a view has Rename and Delete view, an annotation Edit annotation, Copy and Delete, the empty sheet Paste, Rename, Add sheet and Zoom to fit. A right drag still pans.

## [1.601.0] - 2026-11-19

### Fixed
- Drawings: a **datum feature symbol goes on a dimension or a tolerance frame**, not only on a model edge. Click a dimension's text with the Datum feature tool (a feature of size: the triangle sits on its dimension line, past the arrow, or on an extension line, whichever is nearer the letter) or click a tolerance frame (the triangle sits on the frame's edge), then place the letter. It moves with its host; the panel says what it is on.
- Drawings: a **surface finish symbol goes on a dimension** too (on its extension or dimension line, or with a leader to it).
- Drawings: deleting a dimension or frame also deletes the datum and surface finish symbols on it.
- Assemblies: **components, patterns, exploded views and assembly features can be renamed** (Rename in their menu, or F2 on the selected row), not only mates, display states and configurations.
- Parts: F2 renames a selected body row in the tree, as it does a feature or folder, and Delete deletes a selected body (Delete Body) or folder (keeping its features), as their menus do.

### Added
- Drawings: **Ctrl+C / Ctrl+V copy an annotation**: select a note, a frame, a datum, a dimension or another annotation, press Ctrl+C, point where the copy goes and press Ctrl+V. A copy tied to model edges stays in its view; a free one may go on another sheet or drawing.
- Sketches: **Ctrl+C / Ctrl+V copy sketch entities**: select lines, arcs, circles or text, press Ctrl+C, point where the copy goes and press Ctrl+V; the relations and dimensions among them come along, and the copy can go into another sketch or part.
- Assemblies: **Ctrl+C / Ctrl+V copy components**: the selected components come back as new free instances of their parts (also in another assembly).

## [1.600.0] - 2026-11-19

### Fixed
- Drawings: a **geometric tolerance frame attaches under a hole callout or a note**, not only under a dimension. Click the callout or note with the Geometric tolerance tool, or drag a free frame onto it: the frame sits under the text, lined up with its start, and moves with it. A frame left free under "5× Ø5 THRU" no longer happens; the panel says what the frame is attached to and Detach frees it. Deleting the callout or note takes its frames along.
- Drawings: an attached frame **keeps clear of its host's lines**: it moves aside off a diameter's or radius's leader running down past it, and below a dimension line under the text, instead of being cut by them.

### Added
- Drawings: **leader options for radius and diameter dimensions** (Leader in the dimension panel, like in other CAD apps): Bent, on a level shoulder whose **Shoulder length** you can type (Auto = as long as the text, as before; with a length the text stands beside the shoulder's end), Straight with no shoulder, or Text along the leader.

## [1.599.0] - 2026-11-19

### Added
- Sketches: the **Smart Dimension cursor shows the type** a click will place (horizontal, vertical or aligned) while the dimension follows the pointer, and a padlock once a right-click locks it.
- Sketches: a **padlock on fixed points** (and fixed curves), shown even with relation glyphs turned off; click it to select the Fix relation.
- **Feature comments**: right-click a feature in the tree ▸ Add comment…; a 💬 mark on the row shows the text as a tooltip, and a click on it edits it. Comments are undoable and rebuild nothing.
- Double-click a face to show its feature's dimensions, as before; **double-click it again to open its sketch**. A feature with no dimensions to show opens its sketch at once.
- **Measure inside a command**: 📏 in a feature panel's title row (or M) makes clicks in the view measure with Smart measure instead of picking for the feature; Esc or 📏 goes back to picking, and the panel stays open.
- **Feature errors on the model**: a failed feature's sketch is drawn red where it lies, with a ⚠ callout naming the feature; hover it for the error, click it to edit the feature.
- Sketches: **double-click a text to edit it on the canvas**; Enter keeps the new text, Esc the old one.
- Drawings: **rapid dimension targets**. While a horizontal or vertical dimension follows the cursor, small targets stand above and below (or left and right of) the view; click one and the dimension goes to the next row on that side, 10 mm off the view and 8 mm beyond the last one.
- **First-use tips in command panels**: the first time Sketch, Extrude, Cut, Revolve, Fillet, Chamfer, Shell, Hole, Mirror, the patterns, Sweep, Loft, Draft or Plane opens, a short card at the top of its panel says how it is used. Each shows once; Turn off tips (or Settings ▸ General) stops them.

### Changed
- **Normal to** (N, Ctrl+8): pressed again it looks from the other side as before, and a third time it goes back to the view you had before the first press.

## [1.598.0] - 2026-11-19

### Added
- Assemblies: **mate bar by the cursor**. Once two faces are picked for a mate, a small bar beside the last click offers the mate types that fit them, the alignment flip, the distance or angle (type it and press Enter) and ✓; the Mate panel stays for everything else.
- Assemblies: **explode lines**. Tick *Explode lines* in the Explode panel (or right-click an exploded view ▸ Show explode lines) for a dashed line from each moved component's place to where the view puts it.
- Drawings: **format painter**. Select an annotation, press 🖌 in its properties, then click other annotations of the same kind: they take its decimals, tolerance, arrowheads and other display settings (text and place stay). Esc or a click on empty sheet ends it.
- Drawings: **align dimensions**. Select a horizontal or vertical dimension, press ⇉, then click others of the same view: they move onto its line. A view's properties have **Space dimensions evenly**, which puts the dimensions round it in rows 10 mm off the view and 8 mm apart.
- Settings ▸ **Keyboard**: your own shortcut for any part or sketch command (Extrude, Fillet, Shell, patterns, surfaces, sheet metal and the rest). A combination given to a second command moves to it; save, undo, copy, Esc and the other fixed keys stay with the app.

## [1.597.0] - 2026-11-19

### Added
- **Selection sizes in the status bar**: a picked edge shows its length (and radius or arc angle), a picked face its area (and radius); with several picked (Ctrl+click or a box), the count and the summed length or area.
- **Selection list**: with several faces or edges picked in a part, a small list at the bottom left of the view names each one with the feature that made it; × takes one out, Clear empties it.
- **Preselection for more commands**: faces picked before Fillet or Chamfer give every edge of those faces; a flat face before Mirror is the mirror plane; an edge or face before Linear or Circular Pattern is its direction or axis; several faces before Draft, Offset Surface or Split; faces on bodies before the body commands (Delete/Move Body, Scale, Flex, Intersect, Split Body, Combine, Indent) pick those bodies.
- Settings ▸ Sketch ▸ **Project the face's edges**: a new sketch on a model face starts with the face's outline as construction lines tied to the edges, to snap and dimension to (off by default).
- Sketch tools change the cursor: a pencil with the shape for Line, Rectangle, Circle, Arc and the other drawing tools, scissors for Trim, and so on.

### Fixed
- Ctrl+click on a face that was picked alone (for push/pull) grabbed the push/pull arrow instead of adding the face to the selection; the arrow no longer shows while several items are picked.

## [1.596.0] - 2026-11-19

### Added
- Assemblies: **Isolate** and **Make others transparent** on a component's right-click menu (and for several picked components). A bar at the bottom of the view switches the others between hidden and see-through; **Exit Isolate** or Esc brings them back. Only the view changes.
- Sketch: double-click a line or arc to select its whole joined chain.
- Sketch: **Show dimensions** on the sketch quick bar hides every dimension (a selected one still shows) to see the shape.
- Display ▸ **Tangent edges**: off draws only sharp edges, leaving out the edges where faces meet smoothly, such as along fillets.

### Fixed
- Esc did not close the **Hide/Show items** menu after a switch in it had been clicked.
- Push/pull: while the arrow was dragged, the face's distance did not show by the arrow and a stale "Distance: 0 mm" callout stayed on the face.
- Isolate: after picking hidden/transparent in the bar, Esc did not exit Isolate.

## [1.595.0] - 2026-11-18

### Added
- **Vault explorer**: a full file manager for the vault in its own tab at the bottom (Vault ▸ Vault explorer, or Explorer in the vault panel). A folder tree with Checked out to me and Recycle bin, a list you can sort by any column (name, type, checked out by, version, state, revision, part number, description, modified, size) and choose columns for, a preview pane with the file's state, version and quick commands, and tabs for the Data card (edited in place), Versions (open, roll back, compare), Contains, Where used and Bill of materials.
- Ctrl/Shift multi-select, keyboard navigation (arrows, Enter, Backspace, F2, Delete, F5, Ctrl+F), right-click menus on files and folders (check out/in, get latest, change state, rename, move, delete, check out a whole folder), search across the vault with type/state/checked-out-by filters and an inside-files option, New folder, and drag and drop: drag files onto a folder to move them, or drop files from your computer to add them there.
- Parts and assemblies saved to the vault get a thumbnail for the preview pane. The side panel stays as the quick vault view.

## [1.594.0] - 2026-11-18

### Fixed
- **Recent documents from a vault open in the vault again.** A part, assembly or drawing opened from a vault is listed in File ▸ recent documents and on the start screen as *in vault …*; opening it from there opens that vault (a folder vault or a browser vault) and the file in it, checked in or checked out as before, instead of a loose copy. When the vault or the file is no longer there, the copy kept with the recent list opens and a message says so.

## [1.593.0] - 2026-11-18

### Changed
- **Settings** (⚙ in the header, File ▸ Settings… or Ctrl+,): one window for every lasting choice, with categories (General, Units, View and performance, Mouse, Modelling, Sketch), a search over all of them that counts the matches per category, Reset page and Reset all. Language, theme, tips, units and decimals, image and opened-file mesh quality, mouse buttons and gestures, verification, and the sketch options (relations, snaps, grid, shading, dimensions on new curves) are all there.
- The sketch panel no longer lists snapping, relation, grid and shading options; they are in Settings ▸ Sketch, and the sketch quick bar keeps one-click Grid, Snap to grid, Inferences, Add dimensions and Shade toggles plus a ⚙ Settings button. The Display menu keeps view toggles only (origin axes, ambient occlusion, analysis, measurement colour); Show tips moved from Help to Settings ▸ General.

## [1.592.0] - 2026-11-18

### Changed

- **New start screen.** The card shown with nothing open now leads with what a CAD app starts with: **New part**, **New assembly**, **Open…** and the **Tutorial**, each with a one-line description, and lists your **recent documents** beside them (one click opens one again), with unsaved parts to recover and the last vault underneath. The long list of file formats moved behind a **Supported formats** link; files can still be dropped anywhere on the card. The navigation cube is hidden while the start screen shows.

## [1.591.0] - 2026-11-18

### Added
- Parts: an eye menu in the view's heads-up bar hides or shows all planes, axes, points, coordinate systems, sketches or curves at once (Show all / Hide all). Each item's own Hide/Show is kept.
- Parts: right-click a face for **Face colour…** or **Feature colour…** (every face the feature made; also in the Features tree menu). A face's colour beats its feature's, which beats the body's; **Remove appearance** takes it off.
- Parts: click a flat face and drag the arrow on it to push or pull the face; releasing adds a Move Face of that distance (Shift for finer steps).

## [1.590.0] - 2026-11-18

### Added
- Sketch: select one point, line, circle or arc and the sketch panel shows its coordinates and sizes (start and end X/Y, length and angle; centre and radius). Type a value to move it; relations and dimensions still hold, and a value they forbid is refused with a message.
- Sketch: closed regions are shaded light blue while sketching, so an outline that does not close shows at once (Shade closed regions in the sketch panel turns it off).
- Sketch: curve ends joined to nothing else are marked with a bigger orange dot.

## [1.589.0] - 2026-11-18

### Fixed

- **Insert Bends takes the inside face of a wall as the fixed face.** Picking the floor seen inside an open box (or the inside of a U section's web) used to fail with "The face has no sharp edges to other flat walls to bend"; the outside face behind it now stays fixed, so all walls are bent as from outside.
- **Corner relief is about four times quicker.** The flat sides of reliefs wrapped onto bends are now made as planes, so cutting them from the bend zones takes a fraction of a second instead of 1 to 2 s each.

## [1.588.0] - 2026-11-18

### Fixed

- **File ▸ Export… opens an Export dialog.** It used to switch the side panel to its Export page, which looked like nothing happened when that page was already showing or the panel was out of sight. Pick the format (STL, 3MF, STEP, OBJ, glTF, PNG, PDF report) and press Export; the dialog remembers your last format.
- **File ▸ Properties of an assembly or an opened model opens a window** instead of switching the side panel.

### Added

- **Mesh quality for STL, 3MF, OBJ and glTF.** Files are tessellated again from the exact geometry: Coarse, Fine (the default: at most 0.01 mm off the true surface and 5° per facet, so round holes and shafts print round), Extra fine, Custom (deviation and angle), or As shown in the view. Works for modelled parts, assemblies and STEP/IGES/BREP files; the toast says how many triangles were written. The side panel's Export page has the same choice.
## [1.587.0] - 2026-11-18

### Changed

- **Only the items in a conflict turn red.** When a sketch is over defined, the relations and dimensions that conflict, and the lines, arcs and points they hold, are drawn red; the rest keep their blue or black, so you can see where the problem is. Their dimension texts and relation glyphs are red too.
- **A dimension that would over define the sketch asks Make Dimension Driven?** As in other CAD apps you choose: make it a driven (reference) dimension, or leave it driving. Before, it silently became a reference.
- **A driving dimension that adds nothing makes the sketch Over Defined,** even when the values agree, as other CAD apps say. The sketch assistant lists such dimensions with Make driven and Delete.
- **Every sketch tool lights up what a click would take.** Lines, arcs, circles and the rest highlight the point or curve they would snap to, Ordinate dimensions the item under the cursor, as Smart Dimension already did.
- **One clear colour for the cursor.** The item under the cursor is thick turquoise, a selection orange; the colour key in the sketch panel lists both.

## [1.586.0] - 2026-11-18

### Fixed

- **Features keep rebuilding after you edit earlier ones.** A fillet, chamfer, shell, hole, sketch plane, pattern, draft or any other feature used to fail with "Reference lost" as soon as an earlier edit gave the faces it was made on new names (a sketch line drawn again, trimmed or split, for instance), even though the faces and edges themselves were still there. The rebuild now looks for such a face or edge again by where it was and what it was (a straight edge in the same direction, a round one of the same radius, a flat face with the same normal), and the part keeps the reference as found, so the next edits start from it. Every reference also follows its geometry when sizes change, so a later rename is still found. A face or edge that is really gone still gives the error, and nothing is guessed when two candidates are equally near.
- **Measurements pinned to a part** follow the same way when a face or edge comes back under another name at the same place.

## [1.585.0] - 2026-11-18

### Changed

- **Construction lines work the way other CAD apps do.** Construction geometry is drawn dashed in the sketch's definition colour, so a line turned into construction visibly changes. Construction (Q) with nothing selected turns on For construction: the lines, arcs and circles drawn next are construction geometry until it is pressed again; the button stays pressed and the drawing tools' panels have a For construction box. Centerline is still in the Line menu.
- **Sketch colours are explained.** The sketch panel has a colour key (blue under defined, black fully defined, red over defined, dashed construction), and the status bar says Under Defined, Fully Defined or Over Defined in that colour while a sketch is open.
- **New lines, rectangles, circles, arcs and slots are no longer dimensioned automatically.** They stay under defined until you dimension them; Add dimensions in the sketch panel, the quick bar or Preferences turns it back on.
- **Smart Dimension lights up what it would take.** The line, arc, circle or point under the cursor is drawn thicker in the hover colour, before the first pick and before the second.

### Fixed

- **Jog line's second click and other clicks next to a line's middle did nothing,** because the relation glyph (H, V, …) there caught them. Glyphs and dimension texts now let drawing and editing tools' clicks through; Select still picks them.
- **Deleting a line's end point said nothing.** It now explains that the point goes with its curve.

## [1.584.0] - 2026-11-18

### Fixed

- **Louvers placed end to end stay part of the sheet when it is unfolded.** On the exam chassis one of three touching louvers on a flange came out as a body of its own in the unfolded part; pieces that land a few hundred-thousandths of a millimetre apart are now joined.
- **The flattened part shows its forming tools' footprints,** as the flat pattern DXF does, in orange beside the bend lines.

## [1.583.0] - 2026-11-18

### Changed

- **Weldments rebuild in seconds after an early edit.** Members, Trim/Extend cuts and fillet beads whose bodies did not change are taken from the last rebuild instead of being made again, and a hole or cut on a part of several bodies only works on the bodies it reaches (each with the tools near it). On the exam workbench (33 features, 39 bodies), lengthening the top frame in its sketch rebuilt in 20 s and now in 7 s; changing it back takes about 1.5 s. The result is the same as a build from nothing, face for face.

## [1.582.0] - 2026-11-18

### Fixed

- **A sheet metal Tab drawn a hair off the face's edge joins the part.** Corners within a tenth of the thickness of the face's outline are put on it, so the tab fuses into one body (it used to become a separate body, and a Jog on it then lost the base plate). A tab whose edge runs a little past the face's corner, as at a mitred flange, is no longer refused for not touching the edge.
- **A Miter Flange profile drawn on the face the first bend turns towards keeps that face on the sketch.** Starting the profile at a wall's outer top edge and drawing it outwards made the lip one sheet thickness short; now the sheet lies on one side of the sketched line all the way along.
- **Miter Flanges on the top edges of walls round a box's corner are mitred there.** Lips on edges of different flange walls that meet at a corner used to stop short and leave the corner open; they now run on to the corner and meet on the bisecting plane, bends included.
- **The flat pattern view of a drawing survives a restart of the drawing kernel.** After the kernel started over to free memory, the view failed with "Configuration "@flat" is not loaded" and lost its bend lines and notes.
- **Error messages fade after 12 s** (they stayed 20 s).
- **Louvers placed end to end keep the part.** Forming tools whose shapes touch each other are joined to the sheet together; before, a louver formed out of a flange's outer face could replace the whole part with the louvers alone, or quietly leave one out.
- **Sheet Metal Properties and the flat pattern DXF include cuts made by other features while the part is folded.** A window cut by an extrude or a vent used to be left out (cut outs counted 1) until the part was flattened; now a flattened copy is built for them.
- **Flat pattern DXF files have arcs where the part has them,** not thousands of tiny lines, and say "flat pattern" in their header. A hole is no longer counted twice in Sheet Metal Properties.

## [1.581.0] - 2026-11-18

### Changed

- **Weldments rebuild almost twice as fast.** Trim/Extend no longer lengthens a member that already reaches the boundary only to cut the extra off again, finds where a member first meets a body for a planar trim without a full Boolean, and merged tangent segments (a bent tube) are joined in one step. The exam workbench (33 features, 9 Trim/Extends) rebuilds in about 18 s instead of 33 s after a sketch change; the result, face names and volumes are the same as before.

## [1.580.0] - 2026-11-18

### Changed

- **Motion study playback is smooth at any frame rate.** Between two calculated frames each component now moves along its own path (a crank pin stays on its circle), so at 15 fps the crank no longer jumps 12° at a time while the camera moves smoothly. Seeking to a time between frames shows the pose there too.
- **GIF options beside the GIF button:** width (320 to 1280 px) and frame rate (10 to 30 fps), remembered in this browser. The GIF and the video play at the chosen playback speed, and GIF frame times now add up to the study's real time (at 15 fps it played 5 % slow).

### Fixed

- **Videos, GIFs and images of a motion study leave out hover and selection highlights, measurement marks, gizmos, trace paths and the rotation centre.** Section caps stay in.
- **Interference Detection over a motion study is quicker again.** Pairs whose meshes never meet are passed over at once, and a pair keeps its answer for every frame in which the two parts sit the same way to each other (parts turning together).
- **A plain click on a part the motion study moves no longer shows the "drag a part no mate holds" hint;** it shows only when you actually drag.
- **Result plots fit in the motion study pane on smaller screens** (1600×900): the properties area under the timeline scrolls instead of running off the bottom of the window.

## [1.579.0] - 2026-11-18

### Fixed

- **Unfold and Fold are quick again on sheet metal with cuts across bends.** Cuts unrolled from a bend or wrapped back onto one keep their outline as lines, arcs and smooth curves instead of hundreds of tiny flat faces. On a test chassis an Unfold went from 50 s to 13 s and a Fold from over four minutes to 14 s, the part kept about 220 faces instead of 1,400, and the Gussets and Corner Reliefs after them build again instead of stopping the geometry kernel.
- **Round corner reliefs have smooth walls** where they cross a bend, not dozens of facets.
- **Unfold only refuses bends that carry a gusset.** Any other bend of a part with gussets unfolds.
- **The geometry kernel recovers after it runs out of memory.** It is restarted and the part rebuilt; when it runs out again, the message says it was memory and suggests undoing the last change. Before, every feature showed an error until the page was reloaded.
- **Error messages fade after 20 s** (warnings after 10 s), and stay while the pointer is on them.

## [1.578.0] - 2026-11-18

### Changed

- **Slow rebuilds keep the model on screen.** After editing a sketch of a big part (a weldment of 30+ features), the model as it was stays in the view, greyed, until the new one is built, instead of an empty view; the Rebuilding… pill names the feature being built ("Trim/Extend2 (5 of 33)") with a progress bar under it.

## [1.577.0] - 2026-11-18

### Added

- **Cut list table on drawings: Part number column and sub-weldments.** The table's properties gain a Part number column (the numbers typed in the Cut List dialog), each sub-weldment heads its own items with a "Sub-weldment: name" row, and long material names wrap onto a second line instead of widening the table past the sheet.

### Fixed

- **Midpoints snap while drawing.** The Midpoint snap is on by default, so a line drawn from one edge's middle to another's gets two Midpoint relations; a line held horizontal or vertical that ends on an edge now also gets On curve there.
- **3D sketch panel:** clicking a point or line in the lists selects just it (Ctrl+click adds), and the panel shows what is selected, so a second click no longer deselects the line you meant to dimension.
- **Warnings fade.** A yellow warning such as "The sketch already had that relation" goes after 10 seconds instead of staying over the view; errors still stay until closed.
- **A sketch on a reference plane names the plane** in its panel ("Plane: Plane2", not "Plane: Face").
- **Weldment cut list:** "Left over" in Stock lengths takes the saw kerf off every cut, as the cutting plan below it does, so both give one figure.

## [1.576.0] - 2026-11-18

### Fixed

- Parts turned by a motion study or a mate preview are highlighted, snapped to and measured where they are shown. Smart measure, Properties, section profiles and new coordinate systems used to take only the part's position, so a turned part's face lit up and measured somewhere else.
- Interference in motion studies no longer reports parts that only touch, such as a face mated onto a face, or a pin turning in a bore of its own size. A clash now needs an edge of one part to pass through a face of the other, deeper than the meshes' own error.
- A Concentric mate's value result plots its angle by default, not a distance that stays at 0.
- Turning a spin box in the motion study (wheel or arrows) makes one undo step, not one per click.
- Recordings and exports from a motion study are named after the assembly file, not after its internal name.
- A GIF of a study that ends where it starts (a motor turning whole turns) no longer shows that pose twice each time it loops.

## [1.575.0] - 2026-11-18

### Fixed

- **Locate profile is easy to click.** The view now turns to look at the profile face on while it zooms, so its points no longer fall on top of one another, and the mouse wheel zooms the view while the pointer is over a point or a callout.
- **Weldment features have their icons in the tree.** Structural Member, Trim/Extend, End cap, Gusset, Fillet Bead and Check-Heal rows showed "undefined" in place of an icon.
- **A new Structural Member leaves taken segments unticked.** Segments of the path sketch that another member already runs along start unticked, so a second member no longer doubles the first.

## [1.574.0] - 2026-11-18

### Added

- **Trim/Extend against several bodies.** With Trim to Body, more boundary bodies can be picked; each member end stops at the boundary nearest to it, so a rail between two legs is trimmed at both ends in one feature. Clicking a picked body again takes it out.
- **Pick several bodies or cut list items in the tree.** Ctrl+click adds rows of the Bodies and Cut list folders to the selection; the right-click menu then hides or shows, sets the material of, or puts into a sub-weldment every body picked.

### Fixed

- **Zoom to fit sees sketches.** Zoom to fit, the standard views and Normal to take the shown sketches and curves in, so a large frame sketch with no body yet fits the view, and it no longer vanishes while panning.
- **3D sketch points stay on sketch points.** A 3D sketch point clicked on a point of a shown 2D sketch (such as a weldment's frame sketch) is held on it: when that sketch changes, the 3D sketch follows and solves again, so legs and braces drawn from the frame's corners move with it. Unfixing the point or typing its coordinates lets it go.
- **Cut list properties survive a model change.** A description, part number, note, material or Exclude typed for a weldment cut list item stays with that item when its length or end angles change, instead of being lost.
- **Weld table keeps excluded beads.** A fillet bead excluded from the cut list is still listed in the drawing's weld table and still gets its weld symbol from Model items.
- **Title block material for mixed weldments.** When only some bodies have their own material and the part has none, the drawing no longer gives one body's material as the whole part's; the Material field stays empty, as Mass does, until the part's material is set.

## [1.573.0] - 2026-11-18

### Fixed

Fixes from a test of motion studies on a real 57-part steam engine assembly:

- **Dragging a part the study's mates move no longer changes the assembly.** While a motion study is open, such a drag turns the view instead, and a note says to drag a part no mate holds or to close the study. Before, the drag moved the whole mechanism in the assembly itself.
- **✓ in an assembly panel works on the first click after typing a value.** The first click used to only commit the field and leave the panel open.
- **Proximity results no longer freeze the page.** The gaps are measured a few frames at a time with a progress line, frames that place the two parts as an earlier frame did reuse its value, and changing one pair no longer measures the others again.
- **Interference over a study no longer lists parts that only touch and never move against each other** (a bearing seated on a base plate). The mesh test on touching faces flickered from frame to frame; a pair placed as in an earlier frame now takes that frame's answer.
- **The mate value result of a concentric mate** (often the motor's) plots how far the part has turned about the axis, instead of a constant −180°.
- **Camera key Distance in an orthographic view** now changes the zoom as a dolly would; before, it changed nothing you could see.

## [1.572.0] - 2026-11-18

### Added

- Autokey in motion studies now also keys mate values: with Autokey on, typing a new value for a distance or angle mate (and changing nothing else) puts that value as a key on the mate's track at the playhead instead of changing the mate, as Autokey does in other CAD apps. A mate driven by a motor is edited as before.

## [1.571.0] - 2026-11-18

### Fixed

- **Convert to Sheet Metal: lip bends are mitred at the corners.** Where two lips meet at a corner, their bends now meet on the same seam plane as the lips instead of overlapping inside the corner, and the flat pattern leaves out what the seam cuts off, so its volume matches the folded part.

## [1.570.0] - 2026-11-18

### Added

- **Autokey in motion studies.** The new Autokey button in the motion study bar records as you go, as in other CAD apps: turning, panning or zooming the view puts a camera key at the playhead (a new camera track starts with the old view at 0 s, and a view that did not move adds nothing), and dragging a component that no mate holds puts a placement key there, keeping the component's turn at that moment.
- **Camera key properties.** A selected camera key shows its position, target, distance and (in orthographic views) zoom; type a value to change it. Changing the distance moves the camera along its line of sight.

## [1.569.0] - 2026-11-18

### Changed

- **Every body of a weldment is in its cut list.** Bodies made by ordinary features (an extruded base plate, an inserted or imported body) used to be left out of the cut list; now, as in other CAD apps, each one is listed. A flat slab (two parallel faces, the volume of the larger one times the distance between them) is a plate of its thickness, width and length and groups with end caps and gussets of the same size; any other body is listed as *Body L × W × H* by its overall size. They show in the Cut list folder, the Cut List dialog and CSV, and the drawing's cut list table and balloons.

## [1.568.0] - 2026-11-18

### Added

- **Edge Flange: Up to vertex and Offset, as in other CAD apps.** Under Flange length, End condition **Up to vertex** makes the flange's tip pass through a vertex you click (near the end of an edge); the flange follows it when the model changes. Under Flange position, **Offset** runs the face on past the edge by the distance you type and bends the flange there; the flat pattern includes the extra strip.
- **Drag arrows on more sheet metal features.** A Base Flange drawn from an open sketch shows a depth arrow on the sketch (both ways with Mid plane), and a Hem shows a length arrow at its tip, like the Edge Flange's: drag it to change the value with a live preview, or click its label to type it. Selecting the feature in the tree and dragging edits it at once.

### Changed

- **Sheet Metal Properties list what the sheet is made of.** The dialog (and its CSV) now has Material and Density rows, and the mass follows the materials given to bodies: a body with its own material weighs by its density, the rest by the part's. A mass typed under Override mass properties in the part's properties is shown as is. Material names are shown as typed in both languages.

### Fixed

- **Convert to Sheet Metal: a lip next to a wall without one stops at that wall.** A lip picked on one wall's far edge used to run on into the inner half of the wall beside it (when that wall had no lip of its own), so the flat pattern had that material twice. The lip and its bend now stop at the neighbouring wall's inner face (the corner gap short of it), and the flat pattern keeps the part's volume.

## [1.567.0] - 2026-11-18

### Added

- **Weld symbols from the model on weldment drawings.** Model items (Annotation tab) on a drawing of a weldment part now also brings each fillet bead's weld symbol: once per sheet, on the first view that shows the bead, with its leader on the bead. The symbol carries what the Fillet Bead sets: the fillet symbol, leg size z (z5×6 for unequal legs), the weld length and pitch of an intermittent weld (Z when staggered) or a from/to length, both sides, all around and field weld. Running Model items again adds none twice.

## [1.566.0] - 2026-11-18

### Added

- **Material column in the drawing's cut list table.** Select a weldment's cut list table on a drawing and tick **Material column**: each item shows its material (the one picked for it in the Cut List dialog, else its bodies' own materials, else the part's), before the mass column when both are on.

## [1.565.0] - 2026-11-18

### Changed

- **Weldment cut list masses follow body materials.** A cut list item with no material of its own now weighs with its bodies' own materials (Bodies folder → Material…), as the drawing's cut list table already did, and falls back to the part's material only for bodies with none. Its Material list says *Body material (…)* in that case, or *Body materials (mixed)* when the item's bodies differ (the mass then uses their average density); the CSV's Material column names the bodies' material, or *Mixed*.

## [1.564.0] - 2026-11-17

### Changed

- **The geometry kernel starts in about half the time.** Every background worker that runs the full OpenCASCADE kernel (the one for parts, the helpers that build an assembly's parts side by side, the drawing workers, the one that reads a STEP file exactly) used to spend 3 to 5 seconds setting itself up, most of it preparing a call wrapper for each of the kernel's tens of thousands of functions, nearly all of which are never used. The wrappers are now made the first time a function is called. Timed in Chrome: a new kernel worker is ready in 1.9 s instead of 3.4 s, and the model steam engine assembly (42 components) opened right after the app starts shows in 11.3 s instead of 12.7 s. Calculations are the same and run at the same speed.

## [1.563.0] - 2026-11-17

### Changed

- **STEP, IGES, BREP and mesh files opened again open almost at once.** The mesh and faces read from a file, and the exact values the geometry kernel measures on it, are now kept in the browser's disk cache (the same one parts and drawings use since 1.559.0) the first time the file is opened, and read back the next time the same file is opened, in this page, after a restart, or when you switch back to its document tab (which opens the file again). The geometry kernel then reads the file only when something needs its B-rep, such as STEP export or a drawing. Timed in Chrome on a 41-part amplifier (0.6 MB STEP): shown 1.8 s → 0.16 s, exact values 7.1 s → 1.6 s. A stored result is used only for the same file bytes, the same mesh quality and the same build of the app; `?nocache` turns it off.
- The PDF writer is loaded only when an inspection report or a drawing PDF is made, so the app's start-up script is about 360 kB smaller.

## [1.562.0] - 2026-11-12

### Added

- **A geometric tolerance can be attached to a dimension.** With the Geometric tolerance tool, click a dimension's text: the frame is placed centred under the text (and under any earlier frame on that dimension) with no leader, and from then on it moves with the dimension, whether you drag the dimension or the frame. An existing free frame attaches when you drag it onto a dimension's text. Its panel says it is attached and has **Detach from the dimension**, which leaves the frame where it is as a free one. Deleting the dimension deletes its frames. Attached frames are drawn the same in PDF, PNG, DXF and SVG.

## [1.561.0] - 2026-11-12

### Changed

- **Geometric tolerances are made and edited in a dialog, as in other CAD apps.** Placing a frame (Annotation tab ▸ Geometric tolerance) opens it, and so does a double-click on a frame or **Edit…** in its panel. Each frame is one line: the symbol, picked from a palette of the 14 drawn characteristic icons, Tolerance 1, Tolerance 2 and the primary, secondary and tertiary datums. The modifying symbols are buttons above the lines (Ø, SØ, Ⓜ, Ⓛ, Ⓢ, Ⓕ, Ⓟ, Ⓣ, Ⓤ, Ⓘ, Ⓔ, statistical ST, CF, ▷): a press puts the symbol where the cursor is, in a tolerance or in a datum, so a datum can carry Ⓜ or Ⓛ and a tolerance can read `0.1 Ⓟ 12`. **Add frame** adds a line, **Composite** joins it to the one above, and the dialog also holds the text above and below the frame, **All around** and the new **Between two points** (A ↔ B under the frame). A preview shows the frame as it will be drawn; Enter is OK, Cancel on a new frame places nothing. The modifiers are drawn as lines on the sheet, so they come out in PDF, PNG and DXF whatever the font. Frames in older drawings look the same.
- **Hole callouts have a dialog too.** A callout is still placed in one go with the text read from the hole; a double-click on it or **Edit…** opens the dialog: the text read from the hole (ticked **Text from the hole**), or your own, with buttons for Ø, ⌴, ⌵, ↧, ×, °, ±, □, R, M and THRU that go in at the cursor; pressing one on the hole's own text turns it into yours, starting from what the hole gives. The number of holes, the text below and a preview are in the same dialog.
- **Weld symbols have a dialog as well**, laid out like the symbol: the other side above the reference line, the arrow side below it, each weld picked from drawn icons (fillet, square, V and bevel butt, plug, spot, or none) with its size and length; all around, field weld and the tail note sit on the line, and a preview shows the result. It opens when the symbol is placed, on a double-click and from Edit….
- **Surface finish** picks its symbol (any process, material removed, no material removed) and its lay from icon buttons instead of lists; each lay button says what it means.
- A double-click on any other annotation goes to the first field of its panel.
- The side panel of a tolerance frame, a hole callout or a weld symbol now shows what it says, with Edit… and Delete, instead of a second set of fields.

## [1.560.0] - 2026-11-12

### Changed

- **A part opens faster the first time.** Two steps after every first build took longer than they needed. The exact bounding box was measured face by face, and the curved faces (tori, spheres) are slow to box exactly; faces that lie inside the box of the faces already measured cannot change it, so they are no longer measured (a flywheel: 0.47 s → 0.01 s, the same box to the last digit on all 37 parts of the model steam engine). The curvature of free-form faces (text, fillet run-outs) projected each sample point onto the surface from scratch; each now starts from the point before it (a nameplate with embossed text: 0.43 s → 0.09 s, the same values). Over the 37 parts the first build is about 1.2 s shorter in total.

## [1.559.0] - 2026-11-12

### Changed

- **Documents opened again open much faster: built parts and drawing views are kept on disk.** A part's model, each part of an assembly and a drawing's model and exact views are stored in the browser (IndexedDB, at most about 400 MB; the least recently used go first) the first time they are built, and read back the next time the same document is opened, in this page or after a restart of the browser, instead of being built again. Timed in Chrome on the 37-part model steam engine: the flywheel part 2.1 s → 0.26 s, the nameplate 4.2 s → 0.27 s, the whole assembly 11.2 s → 3.1 s, and its new drawing with Standard 3 views 29.7 s → 6.4 s.
- A stored result is used only for exactly the same document (every feature and value), the same file bytes and the same build of the app, so a changed part, a new release or a new geometry kernel never shows an old shape. The kernel still builds the part in the background, so edits, picks and exports right after opening work as before, and if its own build ever differed from the stored one, the stored one is dropped and the part is shown again from the kernel. Rebuild all (Ctrl+Q) always builds every feature. `?nocache` in the address turns the disk cache off.

## [1.558.0] - 2026-11-12

### Changed

- **Rebuilding a part is faster after every change.** After each rebuild the kernel measured every face, the bounding box and the mass of the whole body again, even when the change touched two faces or none; on a part with many faces that took longer than the feature itself. Each value is now kept with the face or body it was measured on, so only what the change really made is measured. On the test set (the 37 parts of a model steam engine): a flywheel's rebuild after changing its last feature 1.95 s → 0.97 s, the same part shown again unchanged (hide a body, switch a display option) 0.67 s → 0.1 s, a nameplate with embossed text 2.1 s → 0.5 s.
- **A pattern of cuts is one Boolean** instead of one per copy (a flywheel's six spokes: 1.0 s → 0.75 s); the result, its face names and the warning about copies that miss the body are the same. A Hole feature joins its holes' tools in one step too.
- **Holes up to the next face and threads through all** find their depth 3 to 4 times faster (a steam chest with such holes: 1.56 s → 0.47 s for the whole part): the solid is prepared for inside/outside tests once, not for every probed point.
- **Section views of parts are about ten times faster on round parts**, and their outlines are whole lines and arcs again. Since 1.491.0 every section was cut 1 µm off the picked plane, which assemblies need; on a part, though, a cut 1 µm beside the axis of a shaft, pulley or flywheel turns every cone and fillet outline into a free-form curve, which the exact hidden-line removal handles very slowly and draws in pieces. A part is now cut exactly on the plane (assemblies and aligned sections keep the 1 µm). A pulley's section through its axis: 13.4 s → 0.6 s, a flywheel's 8.3 s → 0.35 s, all 37 parts together 34 s → 11 s.
- **The view palette no longer holds the drawing's kernel up.** Its seven pictures were made as seven exact projections; on a part with cross holes (where one exact view can take seconds) that kept the worker busy for 20 s after a drawing opened, and far longer on an assembly. The pictures now come from quick previews (or from a view's exact lines when the drawing has them already), one at a time, so a view placed meanwhile waits behind one picture at most.
- **Views of parts with free-form edges show at once.** A cross hole's rim on a shaft, text or a fillet run-out makes the exact hidden-line removal take 2 to 7 s for a view even on a part of a dozen faces. Such parts now get the quick preview first (before, only models with 80 edges or more did), and the exact lines replace it when they are ready.
- **A drawing follows its part faster**: the drawing's kernel keeps the part between updates, so after a change of the part only the changed features are built again, not the whole part.

## [1.557.0] - 2026-11-11

### Added

- **Boundary Boss/Base** and **Boundary Cut** (Sweep ▾): closed profiles in Direction 1 and curves in Direction 2 (3D curves, 3D sketches or open sketches) running from the first profile to the last. Between each pair of neighbouring curves the surface is filled from all four sides (a Coons patch), so the body follows the curves along their whole length, not only where they meet the profiles. The command picks the last two unused closed sketches and the curves made after them; with fewer than two curves it builds a loft.

## [1.556.0] - 2026-11-11

### Changed

- Help (English and Russian) brought up to date: a new Sheet Metal entry (every tool on the Sheet Metal tab, the flat pattern and its drawing view), the Hole command as it is now (standards and sizes, screw types, options, thread class and display, tapered tap, slot types, captive screw, advanced hole, holes on other faces), the Toolbox design library (search, categories, hover preview, drag onto a hole, the new sizes, bearings, spacers and retaining rings) and Recent commands. Fixed stale text: files open from the File menu, new drawings start with an empty sheet and the View palette (Standard 3 views on the View Layout tab), section views follow the sheet's projection angle, and the sheet sketch tools are on the drawing's Sketch tab.

## [1.555.0] - 2026-11-11

### Changed

- The app, its Help (English and Russian), the changelog, the docs and the code comments no longer name another CAD vendor's product: comparisons now say "a CAD app" or "other CAD apps", and the native part and assembly formats are called by their file types, SLDPRT and SLDASM (Help, start page, loading messages, Preferences → Mouse "Rotate (CAD app style)").

## [1.554.0] - 2026-11-11

### Added

- Sketch blocks (FRS 2.2): **Make Block** on the Sketch tab turns the selected entities into one block instance, placed at the middle of their box; the relations among them go into the block definition and the instance moves as one fixed piece (it adds no degrees of freedom). Drag an instance or set its X, Y, angle and scale in the sketch panel; relations and dimensions to its points stay. **Insert Block** places another instance of any block in the part, or one from a `.mcadblk` file (**Save block** writes it). **Edit block** frees one instance in place with the block's relations and dimensions on it; drag, dimension or draw more, and **Finish editing block** (or Exit sketch) updates every copy. **Explode block** gives plain entities back with the block's relations. Trim, fillet, offset and the other editing tools ask to explode a block first, as in other CAD apps.
- Flex: the triad has a drag arrow along each axis while the Flex is open; dragging one moves the triad (and unticks **Triad at the centre of the bodies**), as dragging a CAD app's triad does.
- Sketch dimensions (FR-SK-060): **arc length**: with Dimension, click an arc and both its end points (in any order), then place the value (◠); it drives the arc's sweep. **Arc conditions**: Shift+click a circle or arc for a distance to its near side (clicked on the side towards the other item) or far side (away from it) instead of its centre, as in other CAD apps; right-click the dimension to switch each circle between Centre, Near side (min) and Far side (max), keeping the geometry where it is.

## [1.553.0] - 2026-11-11

### Added

- Flex: each trim plane has a drag arrow in the view, pointing in from the end of the bodies; dragging it sets the plane's offset (from 0 up to the other plane), as a CAD app's trim plane handles do. The selected Flex in the tree shows the arrows too and edits in place. The Triad group can place the triad anywhere: untick **Triad at the centre of the bodies** and type its X, Y and Z (it starts where it was, so nothing jumps); the bend and twist keep that point still.

## [1.552.0] - 2026-11-11

### Added

- Flex (FR-FT-105, in the Bodies menu after Scale): bend, twist, taper or stretch bodies between two trim planes, as a CAD app's Flex does. The trim planes (shown in orange, with the triad) start at the ends of the bodies and move in by their offsets; past them the bodies move along as solid pieces. Bending turns the region through an angle towards a chosen axis about a neutral line through the middle of the bodies (the panel shows the bend radius), twisting turns each section about the flex axis, tapering scales the sections to a factor at the second plane, stretching lengthens the region. Hard edges (on) splits the faces at the trim planes; the moved faces are B-splines fitted to the exact map, so a bent bar keeps its volume to about 1e-6.

## [1.551.0] - 2026-11-11

### Changed

- Drawings: every tool is in one place. The command bar has tabs under it, **View Layout** (Model view, Standard 3 views, Section, Detail, Auxiliary), **Annotation** (every annotation tool as its own icon button; chain, baseline and ordinate dimensions under Dimensions ▾, the tables under Tables ▾) and **Sketch** (line, rectangle, circle, polyline). The side panel no longer repeats the annotation tools: it keeps the view palette, the drawing tree and the properties. Starting a tool from the keyboard switches to its tab, and the tab used last is remembered.

### Fixed

- Drawings: the Section ▾ menu (and Model view ▾, Detail ▾) showed only its first row, the rest was cut off by the command bar. The menus now open over the sheet in full, stay inside the window and scroll when the window is too low.
- Drawings: a hole drilled across a round part (a cross hole in a shaft, also off the axis or blind) could not be dimensioned or annotated where it shows as a circle, because its rim on the cylinder is a saddle curve. Seen along the hole it is now a circle for everything: diameter and location dimensions, hole callout (Ø8 THRU), datum, geometric tolerance, note, hole table and its automatic centre mark; seen from the side, its two lines give the diameter.

## [1.550.0] - 2026-11-11

### Fixed

- Hole command, tapped and tapered tap holes: the blind drill now always goes deeper than the thread, as a CAD app's automatically calculated depth does. A tapped hole made through and then set to Blind kept the through hole's 10 mm depth, equal to the M5 thread depth, which cannot be made (the tap needs room for its lead). The drill depth is now the thread depth plus half the thread diameter (M5: thread 10, drill 12.5; M6: 12 and 15), it follows the thread depth and size while it is at that value, and a typed drill depth shorter than the thread plus two pitches shows a warning under the thread depth. Saved parts keep their values.

## [1.549.0] - 2026-11-11

### Added

- Sketch Picture (FRS 2.2, on the Sketch tab beside DXF): an image (PNG, JPEG, GIF, BMP, WebP, SVG) on the sketch plane under the curves, to trace over. It comes in at 96 dpi with its lower left corner on the origin; the sketch panel sets its X, Y, width and height (aspect ratio locked unless unticked), angle, transparency and flip, or deletes it. Images over 2048 px are scaled down; the picture is saved in the part file and shows while the sketch is edited.

## [1.548.0] - 2026-11-11

### Added

- Wrap (FR-FT-104, in the Bodies menu after Dome): a closed sketch on a plane parallel to a cylinder's axis wraps round the picked cylindrical face without stretching (distance across the axis becomes arc length), then stands out of it by the depth (Emboss) or sinks into it (Deboss). Lines, arcs, circles, ellipses and splines map exactly as B-splines on the cylinder; holes work too (Emboss grows into the hole). Picks the selected or last unused closed sketch and a picked round face, with a live preview.

## [1.547.0] - 2026-11-11

### Added

- Dome (FR-FT-103, in the Bodies menu with Indent): pick flat faces and a distance; each face bulges out by it at its middle, with a live preview and the distance on the model. A round face gets an exact spherical cap, or half an ellipsoid with Elliptical dome; any other outline a smooth surface through its edges, highest over the middle. Reverse direction makes a dent.

## [1.546.0] - 2026-11-11

### Added

- Recognize Features (FR-FT-102): a round rod, wire or tube bent along any 3D curve (an imported cable or pipe run) comes back as a 3D sketch spline through its centreline, a Sweep with a circular profile and Merge result off, and Delete Body of the import. The spline runs through every eighth of 240 centreline samples, so the volume is kept to 0.1 % rather than exactly; straight rods stay extrudes, planar bends and coil springs keep their exact forms.

## [1.545.0] - 2026-11-11

### Changed

- After OK or Cancel of a feature nothing stays selected (FR-SEL-012), as in other CAD apps: the new or edited feature's faces are no longer lit blue and its tree row is not highlighted.

## [1.544.0] - 2026-11-11

### Added

- Converted edges from other components (FR-ASM-030): while editing a part in the context of an assembly, the other components' edges are drawn with their see-through faces, and Convert entities (or a click with Select while sketching, or a snap while drawing) takes their straight edges, circles and arcs into the sketch. Each copy keeps an external reference to that edge: back in the assembly it follows the edge when the component moves or its part changes, unless locked. External References lists them beside the sketch planes (Type: Sketch plane / Converted edge) with the same lock and Lock all; the tree marks the sketch with -> as for planes.

## [1.543.0] - 2026-11-11

### Added

- Hover cursor glyphs (FR-SEL-012): the pointer over the graphics area shows a small icon beside the arrow for what lies under it: a face, an edge, a vertex, another snap point (midpoint, centre, quadrant…), a plane, or in a sketch a sketch curve or point. Drag handles and view tools keep their own cursors.

### Fixed

- After a box or lasso selection drag the hover highlight and snap marks came back only after the next click.

## [1.542.0] - 2026-11-11

### Added

- Lasso selection in parts and assemblies (FR-SEL-008 P2): the lasso button in the heads-up bar makes a left drag from empty space draw a freehand lasso instead of a box. Drawn clockwise it selects the faces and edges (or components) wholly inside it; drawn anticlockwise (dashed green), also those it touches. The filter and Ctrl work as for the box. The setting is kept in the browser.

## [1.541.0] - 2026-11-11

### Added

- Several components at once in assemblies (FR-SEL-007/008): Ctrl+click components in the tree or the view to add or remove them; a left drag from empty space in the view draws a box (left to right: components wholly inside, right to left: those it touches; Ctrl adds). The selected components are tinted blue and the status bar counts them. A right-click on one of them (tree or view) hides, shows, fixes, floats, suppresses or deletes them all as one undo step; Delete deletes them; Esc or a click on empty space clears the selection. A right-click on a component in the view now opens its menu.

## [1.540.0] - 2026-11-11

### Added

- Sketch dimensions draw arrowheads instead of ticks, outside by themselves when the dimension is short (FR-SK-068). A selected dimension shows a dot at its first end (a diameter at its far rim): clicking it flips the arrows inside or outside, as in other CAD apps; Flip arrows is also in the sketch right-click menu.

## [1.539.0] - 2026-11-11

### Added

- Box selection in parts (FR-SEL-008): a left drag from empty space beside the part draws a box. Left to right (solid blue) selects the faces and edges wholly inside it, right to left (dashed green) those it crosses; only what is seen and what the selection filter allows; Ctrl adds to the selection. Commands take the boxed items as they take a Ctrl+click selection. A drag that starts on the part still orbits.

## [1.538.0] - 2026-11-11
### Added
- Hole command: holes on other faces. With the hole open, a click on another face of the part, flat or curved, adds a hole square to that face at the click; the positions list shows them and a × removes one. Threads, callout counts and the Positions box include them.

## [1.537.0] - 2026-11-11

### Added

- Ctrl+click selection in parts (FR-SEL-007): Ctrl+click faces and edges to select several (shown in blue; Ctrl+click again removes one, a plain click or Esc clears them). Fillet and Chamfer start with every selected edge; Shell, Delete Face and Move Face with every selected face.

## [1.536.0] - 2026-11-11

### Added
- Hole command **Captive screw**: a hole for a screw that stays in its cover. Held by a thread in the cover (the screw is turned through it) or by a retaining ring under the cover (a recess is cut for the ring). **Retracted screw** leaves room for the screw's thread inside the cover, so with the screw pulled up the cover sits flat on the box: a short retaining thread over a clearance bore, or a deeper ring recess; the panel shows the cover thickness this needs, and a cover that is too thin gets a warning saying by how much. Optional head counterbore; sizes from the ISO table.

## [1.535.0] - 2026-11-11

### Added

- Right-click menu on geometry (FR-UI-025): a right-click on a face or an edge of the part, with no command running, shows the context toolbar above the pointer and a menu at it headed by the feature that made the face: Edit feature, Edit sketch, Suppress, Hide body, Normal to (flat faces), Zoom to fit and Delete.

## [1.534.0] - 2026-11-11

### Added
- Hole command **Advanced hole**: build a hole from elements stacked from the face down (counterbore, countersink, straight, tapped) and, for holes that come out of the part, from the far face in. Each element takes a size from the ISO table or custom values, can be moved up or down, removed or added; the last near side element is the main hole and runs to the end condition. The callout lists every element (far side ones marked FAR SIDE), the panel picture shows the whole stack, and tapped elements get cosmetic threads.

## [1.533.0] - 2026-11-11

### Added

- Sketch **K** key (FR-UI-054, FR-SK-054): with sketch items selected, K opens **Add relation** at the cursor, listing only the relations valid for the selection (and Merge points when it fits).

## [1.532.0] - 2026-11-11

### Added
- Hole command **Slot type**: a slot can now be Straight, Counterbored or Countersunk. The counterbore or countersink for the chosen screw is swept along the slot like the slot itself, with the same sizes as a round counterbored or countersunk hole; the callout and the panel section show the head pocket.

## [1.531.0] - 2026-11-11

### Added
- Hole command **Tapered tap**: pipe threads ANSI NPT (1/16 to 2) and ISO 7 Rc / BSPT (1/16 to 2). The hole is cut as a 1:16 cone from the thread's diameter at the face over the thread length, never narrower than the tap drill; Remove thread cuts the cone at the major diameter. The callout reads e.g. "1/4-18 NPT ↧10.21", and the panel picture shows the tapered thread.


## [1.530.0] - 2026-11-11

### Added
- Toolbox bearings: deep groove ball bearings now cover 56 sizes (miniatures 623 to 629, series 60, 62, 63 up to 50 mm bore, thin 68 and 69), plus flanged ball bearings F623 to F608, thrust ball bearings 51100 to 51110 (ISO 104), linear ball bearings LM6UU to LM30UU and drawn cup needle roller bearings HK0408 to HK2512, each with its own side view and dimensions. Search finds a size by its start ("lm8", "6204").
- Toolbox sizes: socket head cap screws, hex screws and bolts, hex nuts and plain washers now run from M1.6 to M64 (M14, M24, M30, M36, M42, M48, M56, M64 added), with lengths up to 300 mm. New ANSI inch parts: socket head cap screws #2-56 to 1-8 (ASME B18.3), hex cap screws 1/4-20 to 1-8 (ASME B18.2.1), hex nuts (ASME B18.2.2), machine screw nuts #2 to #10 (ASME B18.6.3) and SAE plain washers (ASME B18.22.1 type A), with lengths in inches ("ASME B18.3 1/4-20 x 3/4") and UNC cosmetic threads. Search "inch" or "unc" lists them.

## [1.529.0] - 2026-11-11

### Changed

- Drawings: the status bar says what the selection takes (drag a view or annotation to move it, Delete removes it, Esc deselects it), and its right end shows the pointer's place on the sheet in mm from the lower left corner, or the dragged view's centre. An annotation under the pointer is outlined before you press, like a view, and the pointer becomes a move cursor over it.

## [1.528.0] - 2026-11-11

### Added
- Hole command screw types: counterbores and counterdrills can be sized for ISO 4762 socket head, DIN 7984 low head, ISO 7380 button head or ISO 1207 cheese head screws, and countersinks for ISO 10642 socket or ISO 2009 / 7046 slotted and cross countersunk screws (each metric size offers the types that have a head of that size).
- Tapped holes: Thread class (6H, 4H, 5H, 7H, 6G; 2B, 1B, 3B for inch) goes into the callout, and Thread display can be Remove thread (the threaded length is cut to the major diameter) or no cosmetic thread.

## [1.527.0] - 2026-11-11

### Added

- Sketch **Segment** (Trim ▾ menu, FR-SK-032): divides a line, arc or circle into equal pieces, marked by sketch points on it or cut into that many lines or arcs; the number of pieces and the mode are set in the panel.
- Sketch **Add dimensions** on creation (FR-UI-052): a new line, rectangle, parallelogram, polygon, circle or arc gets its sizes as dimensions at once and the Modify box opens on each; type a value, or click on to keep the drawn size. On by default; switch it in the sketch quick bar, the sketch panel or Preferences.

## [1.526.0] - 2026-11-11

### Changed

- Drawings: the drawing tree lists the annotations too. Each view has an Annotations group (folded until you open it) under it, and notes, tables and revision clouds on the sheet go under Sheet annotations; each row shows the tool's icon and name, with a note's first line, a datum letter or a balloon's text beside it, and "Dangling" when its model edge is gone. Clicking a row selects the annotation (its properties open and Delete removes it), and selecting one on the sheet opens its group and scrolls to it. Hovering a row outlines the view or annotation on the sheet, and the arrow keys walk the tree (up/down select, right/left open and fold groups).

## [1.525.0] - 2026-11-11

### Added
- Toolbox: Spacers (hex standoffs female-female and male-female M2 to M8 with cosmetic threads, round spacers M2 to M10) and Retaining rings (DIN 471 for shafts 8 to 60 mm, DIN 472 for bores 10 to 80 mm, drawn from above with the opening and the lug holes). Washers add DIN 127 B spring lock washers M3 to M20.

## [1.524.0] - 2026-11-11

### Added
- Hole command panel: a picture of the hole cut in a plate (half section with the counterbore, countersinks, drill point and thread drawn to scale) and the callout it will get on a drawing, both updating as you change the values; the hole types are picture buttons; the panel has Type and Positions tabs as in other CAD apps (clicks in the view place holes from either tab), and Favourites fold away.



## [1.523.0] - 2026-11-11

### Added
- Sketch **Jog line** (Trim ▾ menu, like a CAD app): click a line where the jog starts, then where it ends and how far it steps out; the line becomes five lines, the step parallel to it and its sides square to it, with a live preview.

## [1.522.0] - 2026-11-11

### Added
- Toolbox (assemblies) is now a design library: a search box ("M6 nut", "4762", "6201"), category tiles for screws, nuts, washers, pins, keys and bearings, and a card with a picture for each standard. The picked standard shows a side view with its main dimensions for the chosen size, size buttons, the length, its designation (ISO 4762 M6 x 20) and its mass.
- Toolbox: moving the pointer over a hole shows the part see-through where it would go, already sized to the hole, and the status line names it ("ISO 4762 M6 x 16 on a Ø6.6 hole"). A click places it, as before.
- Toolbox: a card can be dragged from the panel onto a hole in the view. The part is sized to the hole and mated there. Dropped anywhere else, it is inserted where it was dropped.

### Changed
- Toolbox parts look like the real thing: screws have a chamfered tip and a cosmetic thread (thread length b of ISO 4762 / ISO 4014, else up to the head), socket head cap screws a chamfered head, nuts a countersink on both sides and an internal cosmetic thread, pins chamfered ends, and ball bearings chamfered rings and shields. Threads show in the part and in drawings like any cosmetic thread.

## [1.521.0] - 2026-11-11

### Changed

- Drawings: the side panel reads like a CAD app's property panel. A title row with the item's icon, name and kind (Model view, Section view, Note…) stays at the top while the panel scrolls, with ✕ (Esc) to go back to the sheet. Every group (Scale, Display style, Text…) folds by its heading, and the panel remembers which ones you folded for each kind of item. The view palette folds away with the arrow beside its tabs, and its tiles are smaller, so a view's properties start higher.

## [1.520.0] - 2026-11-11

### Added
- Hole command sizes and standards: a Standard box (ISO metric, ISO metric fine, ANSI inch UNC, ANSI inch UNF) above Size. ISO metric now runs from M1.6 to M64 (clearance holes to ISO 273, counterbores for ISO 4762 cap screws, countersinks for ISO 10642 / DIN 7991), ISO fine has 20 common fine pitches (M8x1 to M64x4), and the inch tables have #2 to 1" with 75 % tap drills, close/free/loose clearance, socket head counterbores and 82° flat-head countersinks. Switching the standard keeps the nearest size. Drawing callouts give inch threads the class 2B ("1/4-20 UNC-2B").
- Hole command Options box, as in other CAD apps: Head clearance (deepens a counterbore, or puts a cylinder of the countersink's width above the cone), Near side countersink (at the top of the hole or its counterbore), Under head countersink (from the counterbore's floor into the hole) and Far side countersink (where a hole that is not blind leaves the material). Each countersink has its own diameter and angle; drawing callouts list them ("⌵Ø9 × 90° FAR SIDE").
- Hole end conditions Up to vertex (pick a model corner or a sketch point; the hole stops at its depth) and Offset from surface (a face or plane plus a distance, with Reverse offset), and a Drill angle for blind holes with a drill point (118° by default, any angle up to 180°).

## [1.519.0] - 2026-11-11

### Added

- Sketch: Stretch entities (FR-SK-039), as in other CAD apps. Pick the points at one end of a shape (a box over that end, or points and curves), click Stretch and give Delta X/Y. The picked points move, and the lines and arcs ending on them stretch. A curve picked without any of its points moves whole. Driving dimensions that span moved and fixed points take their new sizes; dimensions typed as an expression keep their expression. Relations stay.

## [1.518.0] - 2026-11-11

### Changed

- Drawings: a new drawing opens with an empty sheet and the View palette, as in other CAD apps: drag the views you want onto the sheet, or use Standard 3 views for front, top and side lined up.

### Fixed

- Drawings: placing a view from the View palette while its pictures were still being drawn restarted the drawing kernel, so the view took seconds to appear (and a palette picture stayed blank). The pictures now wait behind the views and are never thrown away, so a palette view shows at once.
- Drawings: the drawing kernel starts a few seconds after a model opens, so a new drawing's palette and first view no longer wait about 3 s (longer on slower computers) for OpenCASCADE to set itself up.

## [1.517.0] - 2026-11-11

### Changed

- Drawings: the commands above the sheet are a command bar like the 3D one and a CAD app's command bar: icon-over-label buttons in a Views group (Standard 3 views, Model view, Projected, Section, Detail, Auxiliary) and an Annotation group (Smart dimension, Model items, Note, Balloon, Hole callout, Surface finish, Geometric tolerance, Datum, Centerline, Center mark, and Annotate ▾ for the rest), all in one row; the running tool shows pressed, and each button has the rich tooltip. Undo, Redo, Fit, Save and Export moved up to the file name's row. Under 1280 px only the icons show.

## [1.516.0] - 2026-11-11

### Added
- Hole: a tapped hole that is not blind (Through all, Up to next, Up to face or plane) has a Thread end choice, Blind or Through all, as in a CAD app's hole command. Through all runs the cosmetic thread the whole length of the drill in the 3D view and in drawings, and the drawing callout reads "M6-6H THRU" (or no depth for an up-to hole) instead of a thread depth. The Thread rows now sit under End condition.

## [1.515.0] - 2026-11-11

### Fixed
- Drawings: annotations on the side view of a round part. Notes, datums, geometric tolerances, surface finish, weld symbols, datum targets and balloons now pick a face seen edge-on (the top or bottom line of a disc or flange) as well as a cylinder's outline. Their leaders end on the line that was clicked. Before, a datum on an outline stood on the end face's rim, and one on a face line floated beside the part.
- Drawings: a hole callout picked on a hole's hidden line from the side points at that line, not at a point in the air beside the hole.
- Drawings: a cylinder's seam, which the view does not draw, no longer takes clicks from the lines under it.
- Drawings: a chamfer or taper on a turned part, seen from the side, can be picked by its outline. Dimension it against the end face or the shaft's outline to get its angle (45°), or switch the dimension to Chamfer for 2 × 45°. Before, the click did nothing.

## [1.514.0] - 2026-11-11

### Changed

- Vault: the header shows a vault file's status (version, lifecycle state, checked out to you) in its own chip beside the file name, so it is no longer cut off, and its tooltip explains each part.
- Vault: a file's first lifecycle state is shown as Draft (Черновик) instead of Work in progress, which read as if something was still running; stored vaults keep their state names.
- Vault: Save on a drawing whose part or assembly is in the open vault puts the drawing in the vault beside it, checked out to you, instead of downloading it; Save to vault on a part or assembly takes its open drawings along.

### Fixed

- Vault: a browser vault asks the browser to keep the site's storage (persistent storage), since Firefox and Safari may otherwise clear it when space runs short; when the browser refuses, a new vault says how to keep a backup (Export ZIP).

## [1.513.0] - 2026-11-11

### Added

- Centerline and Midpoint line tools in the Line ▾ flyout (FR-SK-012), as in other CAD apps: Centerline chains construction lines; Midpoint line takes the middle first, then one end, and keeps a midpoint relation.
- Dynamic mirror in the sketcher (FR-SK-037): select a line, click Dynamic mirror, then draw; each new entity gets its mirror image about the line with symmetric relations at once, and mirrored chains stay joined.
- Tangent Arc tool in the Arc ▾ flyout (FR-SK-015), as in other CAD apps: click the end of a line or arc, then the arc's end; the arc is tangent to that curve and the next click adds another tangent arc on from it, until Esc or a double-click.

## [1.512.0] - 2026-11-11

### Added

- Auxiliary view from a drawn line (FR-DRW-014), as in other CAD apps from a sketched line: with Auxiliary, click a line drawn with Annotate ▸ Line (or a side of a drawn rectangle or polyline) over a view, and the view folds about it, square to that line.

## [1.511.0] - 2026-11-11

### Changed

- Drawings: the Annotation tab beside the sheet shows its 28 tools as icon buttons in groups (Dimensions, Notes and symbols, Geometric tolerancing, Centerlines, Tables, Sheet sketch), like a CAD app's Annotation tab. Hovering a button shows its name, its shortcut and what to click; the running tool stays highlighted. The Annotate ▾ menu has the same icons, grouped with separators.

## [1.510.0] - 2026-11-11

### Fixed

- Standard 3 views of a big assembly (the engine) finish again, in about 45 s: the quick views mesh at 0.1 rad as before 1.497.0, since at 0.3 rad OCCT's polygonal hidden-line removal never returned on some view directions.

## [1.509.0] - 2026-11-11

### Fixed

- Big assembly drawings no longer stall at "Projecting the views… n to go" when a quick view comes back empty: it is tried again on a finer mesh, then on a coarser one, and on a model too big for the exact view it fails with a message instead of holding up every view behind it for 20+ minutes.

## [1.508.0] - 2026-11-11

### Fixed
- Drawings: a tapped Hole feature shows its cosmetic thread in the views (thin ¾ circle end-on, dashed major-diameter lines from the side, solid in a section), and its callout reads THRU when the thread is as deep as a through hole.
- Drawings: a plain section view no longer draws the cosmetic threads of material its cut took away.
- Drawings: Line (Annotation tab) chains on from each end and Rectangle and Circle stay on for the next shape, until Esc; a double-click also ends a chain of lines.
- Drawings: switching a sheet between first and third angle keeps the views on the sheet: the swapped layout moves back inside the frame, still lined up.

## [1.507.0] - 2026-11-11

### Added

- Tangent arc from the Line tool (FR-SK-011), as in other CAD apps: while a line chain is open, press A, or move back onto its last point and away, to draw an arc tangent to the last line or arc; the next click places its end and the chain goes on as lines. A chain started on the end of an existing line or arc can begin with a tangent arc too.

## [1.506.0] - 2026-11-11

### Added

- Feature scope (FR-FT-007) on swept and lofted cuts and bosses and on Hole features, as on extrudes and revolves.
- Recent commands (FR-UI-113): a right-click on empty space in the view with no command running lists the last five commands, newest first, above Zoom to fit, Isometric and Normal to.

## [1.505.0] - 2026-11-11

### Added

- Feature scope (FR-FT-007), as in other CAD apps: in a part with several bodies, an extruded or revolved cut, or a boss that merges, can act on picked bodies only. Untick All bodies in the Feature scope group and click a face of each body to cut or merge with; the other bodies are left as they are.

## [1.504.0] - 2026-11-11

### Changed

- Section and auxiliary views on a first-angle sheet (ISO, GOST) follow first-angle placement: the view goes on the side the arrows point to, as in ESKD and ISO first angle. Third-angle sheets keep the ANSI rule (the view on the side it looks from). Views already on a sheet keep their direction.

### Fixed

- The thick ends of a cutting line now lie wholly outside the view, 2 mm clear of the outline (ISO 128-44), instead of running over the part's edge.

## [1.503.0] - 2026-11-11

### Added

- Linear pattern (FR-FT-070): Up to reference, as in other CAD apps. Pick a plane or flat face across the direction and the instances spread from the seed's centre so the last one stops at it, or an offset distance short of it; the spacing follows when the reference moves. Each direction has its own reference.

## [1.502.0] - 2026-11-11

### Added

- Linear and Circular pattern (FR-FT-070/071): Instances to skip are picked in the view, as in other CAD apps. Click the Instances to skip box and a dot appears at every instance; a click on a filled dot skips that instance (the preview drops it and the dot turns hollow), a click on a hollow one brings it back. The dot sits on the material the instance changes, so a through-all hole's dot is half way down the plate, not out in space along the cut. Typing instance numbers still works.
- Linear pattern (FR-FT-070): each direction can be set by Up to distance (the distance from the seed to the last instance, shared out equally) instead of the spacing, and Direction 2 has Pattern seed only (it copies the seed alone, not the instances of direction 1).
- Circular pattern (FR-FT-071): Direction 2 turns copies the other way about the same axis, Symmetric (direction 1's count and angle) or with its own count, angle and equal spacing. Its instances are -1, -2… in Instances to skip, and copies that land on direction 1's are left out.

## [1.501.0] - 2026-11-11

### Changed

- A drawing of the assembly open in 3D takes its shape from the parts the assembly has built already instead of building every part again: on the steam engine that step takes about 1.5 s instead of 12 s.

### Fixed

- The Custom… scale box stays the same box while the drawing panel redraws, so typing into it is no longer cut off when a view arrives.

## [1.500.0] - 2026-11-11

### Added

- Recognize Features (FR-FT-102): coil springs on any axis. A spring tilted in a standard plane comes back on a reference plane at an angle about X, Y or Z; one at a compound angle on a plane turned about Z, an axis where it meets XY and a plane turned about that axis, the way cross holes at an angle already do. Angles that come out within 0.002° of a hundredth of a degree are taken as meant (a spring tilted 30° gives a plane at 30°).

## [1.499.0] - 2026-11-11

### Added

- Recognize Features (FR-FT-102): a coil spring (a round wire swept along a helix, so its path does not lie in one plane) comes back as a circle sketch on a standard plane (or a plane offset from one) through the start of the coil, a Helix with its pitch, revolutions, start angle and hand, and a Sweep with a circular profile, which replaces the imported body. The helix is fitted to the middle of the wire, so measured values come back as typed (pitch 5, 3.5 revolutions). The coil's axis must run along X, Y or Z.

## [1.498.0] - 2026-11-11

### Added

- Recognize Features (FR-FT-102): a lofted body, with two flat ends of one outline each (lines, arcs or a circle) and side faces running from one end to the other, comes back as a profile sketch on each end and a Loft with Merge result off, which replaces the imported body. When the plain loft twists, the profiles start at the ends of a straight side edge (Loft connectors). Loft gains Merge result (off adds the lofted body as a new body), like Sweep.

## [1.497.0] - 2026-11-11

### Changed

- Big assembly drawings get their first view about 4 seconds sooner and every later view about a second sooner: the mesh that the fast views of big models are drawn from is no longer refined on small round features far below its own accuracy (the engine assembly: mesh 5.9 s → 1.8 s, each view's hidden-line pass 2.2 s → 1.0 s, with the same lines to within the mesh accuracy).

### Fixed

- A drawing view's quick preview no longer goes missing when the drawing kernel starts over while it is asked for (for example when a section is placed while the exact lines of the other side are being made): it is asked again from the restarted kernel.

## [1.496.0] - 2026-11-11

### Added

- Recognize Features (FR-FT-102): a bent bar of any profile made of lines and arcs (an obround, a square on its corner, a hexagon and so on), bent along straight runs and bends in one plane, comes back as a path sketch, a profile sketch on its first end and a Sweep, like a bent tube does since 1.493.0. A flat bar bent across its width still comes back as an extrude with fillets, which it is.

## [1.495.0] - 2026-11-11

### Changed

- Drawings of big assemblies project each view and each quick preview about a second sooner: the model's bounding box is now found once instead of for every view (on the engine assembly it took about a second each time, so a sheet with its three views, their previews and the view palette saves around ten seconds of work).

## [1.494.0] - 2026-11-11

### Changed

- Section views of a big model show a quick preview with their cut faces hatched as soon as the cut is made, instead of an empty frame until the exact lines are ready (the engine assembly's sections: about 2 to 3 s instead of 5 to 9 s). The exact lines that follow reuse the same cut, so they come at most about half a second later than before.

## [1.493.0] - 2026-11-10

### Added

- Recognize Features (FR-FT-102): a bent round rod or tube (solid or hollow, straight runs and bends in one plane) comes back as a path sketch of lines and arcs on the standard plane holding it, a profile sketch on its first end and a Sweep, so its bends and diameters can be changed. Sweep has a Merge result option for this (off = a new body).

## [1.492.0] - 2026-11-10

### Added

- Rotation centre on an edge (FR-UI-100): a middle click on a straight edge, away from its ends, makes the view turn about the edge's line, shown dashed, as in other CAD apps. Before, the view turned about the clicked point only. A middle click on empty space goes back to turning about the view centre and puts Z up again.

## [1.491.0] - 2026-11-10

### Fixed

- A section view through an axis of a big assembly is ready in seconds instead of never (the engine assembly cut through the crank axis: over 25 minutes to about 12 s). The cutting plane ran exactly through the axes of round parts, a case OpenCASCADE's Boolean handles very slowly, and the whole assembly was cut as one. Now each part is cut on its own (parts wholly behind the plane are kept as they are, parts wholly in front are left out), and the plane is moved 1 µm off, which no drawing can show.
- Deleting a view that is still being projected stops its projection, so the next views no longer wait behind a view that is gone.
- A view switched to another display style (for example Shaded with edges) keeps showing its lines until the new style arrives, instead of an empty frame.
- Auto balloon on a view whose lines are still coming says so instead of placing no balloons without a word.

## [1.490.0] - 2026-11-10

### Fixed

- Drawings: a view clicked in the drawing tree keeps the focus there, so Delete deletes it (drawings exam #36).
- Drawings: Auto balloon keeps the balloons inside the drawing frame and off the title block; with no free room they move in between the view and the frame, clear of each other (drawings exam #39).
- Drawings: with dual dimensions on, a hole table stays in one unit (its Size column took inches while X/Y stayed mm, and the wider table ran over the frame) (drawings exam #41).
- Russian UI: the open arrowhead reads "Открытые" (it said "Открыть"), and the GOST sheet format "ГОСТ 2.104" (drawings exam #42).

## [1.489.0] - 2026-11-10

### Added

- Recognize Fillets and Recognize Features bring back variable radius fillets (FR-FT-102, FR-FT-032): the blend face is removed with Delete Face and comes back as a variable radius Fillet with the radius measured at each end of the edge. Before, such a fillet stayed part of the imported body.

## [1.488.0] - 2026-11-10

### Added

- Recognize Holes and Recognize Features also bring back cross holes at a compound angle, tilted in two directions at once (FR-FT-102): the plane square to the hole is built the way it is in CAD apps, a Plane at an angle about Z, a reference Axis where that plane meets XY, and a Plane at an angle about that axis. Before, such holes stayed part of the imported body.

- Recognize Extrudes and Recognize Features bring back turned bases whose axis is skew, tilted out of every standard plane (FR-FT-102): the half section is sketched on a Plane at an angle about Z that holds the axis's direction, offset up to the axis when needed, then revolved. Before, such bodies stayed imported.

### Fixed

- Recognize Holes counted cross holes and keyways wrongly in its message (each was counted by its number of features).

## [1.487.0] - 2026-11-10

### Fixed

- Big assembly drawings are ready about a third sooner (the engine assembly's Standard 3 views: 60 s to 40 s). The sheet was redrawn once for every time a view had been asked for while it was still coming, 66 times for three views, and each redraw of a big assembly sheet is megabytes of drawing; now it is redrawn once when a view lands.
- The view palette's thumbnails wait until the sheet's own views are asked for, so the quick previews of the sheet's views show about 10 s sooner.

## [1.486.0] - 2026-11-10

### Added

- Recognize Holes and Recognize Features bring back cross holes at an angle (FR-FT-102): a hole right through a shaft or a blind one whose axis is tilted in a standard plane (for example at 45° round the shaft, or at 30° to its end) comes back on a reference Plane at an angle about the standard axis square to it, then a sketch with an Extruded Cut Through All - Both, or an offset Plane through the rim and a Hole feature. Before, only cross holes along X, Y or Z were recognised. Holes tilted in two directions at once are still left.
- Plane at angle turns about a standard axis (X, Y or Z through the origin) or a reference axis too, not only a straight model edge (FR-REF-002): pick it in the new **Axis** list of the Plane panel.

## [1.485.0] - 2026-11-10

### Added

- Recognize Extrudes and Recognize Features also bring back a keyway that runs out through the end of a shaft (FR-FT-102): the outline's open side lies on the shaft's end face, so it is sketched there and the blind Extruded Cut leaves the end open as before. Before, only keyways closed all round were recognised.

## [1.484.0] - 2026-11-10

### Added

- Recognize Holes and Recognize Features bring back blind cross holes in shafts and round bars (FR-FT-102): a hole that comes out on a curved face at one end and stops at a flat bottom or a drill point at the other becomes a reference Plane through the farthest point of its rim (the plane tangent to the shaft) and a Hole feature on it, with its diameter, depth and bottom, when the hole runs along X, Y or Z. Before, such holes stayed part of the imported body.
- Recognize Extrudes and Recognize Features bring back keyways and other closed pockets sunk into a shaft (FR-FT-102): a flat floor whose outline walls rise into curved faces only (no flat face to sketch on) becomes a reference Plane tangent to the shaft, the floor's outline sketched on it and a blind Extruded Cut down to the floor, when the floor faces X, Y or Z. Before, a keyway also stopped the shaft itself from being recognised as a base.
- Hole command: **Reverse direction** under End condition, for holes placed on a reference plane outside the body (on a face the holes still go into the material). The ⇄ button on the depth callout flips it too.

## [1.483.0] - 2026-11-10

### Fixed

- Big assembly drawings get back to work faster still after the drawing kernel frees its memory: the copy of the model kept for the restart is now binary (exact and quicker to read), and after the first fast view it also keeps the model's mesh, so the restart no longer meshes the engine again (about 6 s saved per restart).

## [1.482.0] - 2026-11-10

### Fixed

- Big assembly drawings get back to work much faster after the drawing kernel frees its memory: the restart used to build the whole assembly again (about 12 s for the engine), now it reads a copy of the model's geometry kept from the first load (about 0.3 s). The second drawing worker on smaller models starts the same way.

## [1.481.0] - 2026-11-10

### Fixed

- Big assembly drawings open much sooner: finding the holes for hole callouts took 45 s on the engine assembly (of the ~140 s before Standard 3 views appeared), now about 1 s. Each hole end is checked against its own part with a classifier made once per part.
- Hole callouts on assembly drawings now match each part's own drawing: a pin or bolt sitting in a hole no longer makes it read as blind, and a bolt hole running through two stacked plates is a hole in each plate, not one hole through both.

## [1.480.0] - 2026-11-10

### Fixed

- Big assembly drawings use far less memory per view: each fast view of the engine assembly kept about 100 MB of the drawing kernel's memory, now about 40 MB, so the kernel has to restart (the "Freeing the drawing kernel's memory" pause) less than half as often. The polygonal hidden-line step no longer leaves its edge readers alive and reuses one OpenCASCADE reader, whose memory was never given back when it was deleted.

## [1.479.0] - 2026-11-10

### Fixed (drawings exam, round 3)

- Print (Ctrl+P) gives every sheet its own paper size: a B sheet after an A3 sheet printed on A3 with its right border cut off. The counterbore and countersink symbols print drawn in lines, as in the PDF, instead of depending on a system font.
- Standard 3 views on a sheet that already holds views no longer drops the new set on top of the old one: it goes beside them at the sheet's scale, or onto a new sheet of the same size when there is no room.
- Undoing Add sheet while that sheet was open left no sheet selected, and every later edit failed until the drawing was reopened.
- After going to the model and back to a drawing, the drawing toolbar's menus (Model view, Section, Detail, Annotate, Export) opened and closed at once and other buttons acted twice: each return added the toolbar's listeners again.
- Add sheet keeps the sheet format: a user title block and a custom sheet size went back to the standard ISO block and lost their size on the new sheet.
- The GOST title block's date (10.11.26) no longer runs over its 10 mm cell.

## [1.478.0] - 2026-11-10

### Fixed

- **Drawings of big assemblies ran out of memory (drawings exam round three)**: OpenCASCADE's fast hidden-line pass keeps about 100 MB per view of an engine assembly, so an alternate position after Standard 3 views failed with "malloc failed". The drawing worker is now started over with the same model once its memory passes 1.2 GB (the views already made stay), and a view that still runs out is tried once more on a fresh worker. If even that fails, the message says there was not enough memory for the view instead of quoting OpenCASCADE. The restart loads the model without working out its edges and holes again (the drawing already has them), so it takes less time.

### Changed

- **Drawings say when views are on their way**: while exact views or an alternate position are being projected, the status line under the sheet says "Projecting the views… n to go", and "Freeing the drawing kernel's memory, then projecting…" while the worker starts over, so a slow big-assembly sheet no longer looks stuck.

## [1.477.0] - 2026-11-10

### Added

- **Cross holes through a shaft are recognised (FR-FT-102)**: a round hole right across an imported shaft or round bar, coming out on its curved faces, comes back from Recognize Holes and Recognize Features as a circle sketched on the standard plane square to the hole with an Extruded Cut Through All in both directions, when the hole runs along X, Y or Z. Before, such holes were left in the imported body.

### Fixed

- **Edit sketch shows the whole sketch (Leuenberger exam #96)**: turning normal to a sketch framed only the body, so a sketch reaching past it opened mostly off screen. The view now frames the body and the whole sketch; sketches with one point or none open as before.

## [1.476.0] - 2026-11-10

### Changed

- **Drawings project two views at once**: on a computer with four or more threads a second drawing worker loads the same model and takes every other exact view or section, so Standard 3 views and other sheets with several views finish sooner. Big models (from 1500 edges, which take the fast views) keep one worker, so a second copy cannot run the tab out of memory. It stops after a minute without work; `?drwhelper=0` turns it off.

### Fixed

- **Fast views of big assemblies came out empty (drawings exam round three)**: an older engine copy got Standard 3 views with only centre lines, because the polygonal hidden-line pass returned no lines. A fast view without visible lines now tries again on a fresh, coarser mesh and then falls back to the exact hidden-line removal, and the console says why.
- A view that OpenCASCADE fails on no longer shows a bare "OpenCASCADE error 24": the toast gives the kernel's own message when it has one, else says the model may be too big for the browser's memory.
## [1.475.0] - 2026-11-10

### Fixed

- **Assembly degrees of freedom (Leuenberger exam #94)**: an engine that turned freely could show **Fully defined** in the status bar. Mates that say the same thing twice with directions stored a hair apart (a Lock beside Concentric + Coincident) could be counted as a separate constraint and take the one real freedom away. The count now takes the most independent mate first, so repeats are seen as repeats; a 57-part engine with 148 mates shows its 1 DOF again, and the handwheel's fine screw still counts.
- **Interference detection (exam #95)**: closing the panel while the clearance rows were still being worked out, then opening a part, showed "Interference detection failed: The geometry kernel was stopped." Nothing had failed; the message is no longer shown once the panel is closed.

## [1.474.0] - 2026-11-10

### Added

- **Recognize Holes and Recognize Features find counterbored and countersunk holes (FR-FT-102)**: a counterbored or countersunk hole in an imported body comes back as one Hole of that kind, with its counterbore diameter and depth or its countersink diameter and angle, blind (flat or drilled bottom) or through, as other CAD apps' feature recognition does. Recognize Features no longer takes a countersink for a chamfer on the hole's edge.

### Fixed

- Recognize Holes mixed up the floors of two counterbores side by side (both floors lie in one plane), so one hole kept its faces.

## [1.473.0] - 2026-11-10

### Fixed

- **Drawings of big assemblies (drawings exam retest)**: the fast hidden-line views now start at 1500 edges instead of 4000, so an older 57-part engine whose Top and Right views stayed previews for 8+ minutes gets exact-looking views in seconds too.
- **Standard 3 views** reduces only as far as needed: the views may now fill the room beside the title block (the 85 % margin applies only to enlarged views), so the engine (430 × 187 × 184 mm) gets 1:2 on A3 instead of 1:5.

## [1.472.0] - 2026-11-10

### Changed

- **Recognised sketches dimensioned the way other CAD apps' feature recognition does (FR-FT-102)**: the sketches that Recognize Features and Recognize Extrudes make now get the lengths of their horizontal and vertical edges first, longest first, and only then the distances from the origin that are still needed. A rectangle gets its width and height and one corner's place, instead of four distances from the origin. Fully Define Sketch in the sketcher keeps dimensioning from the origin, as a CAD app does by default.

## [1.471.0] - 2026-11-10

### Added
- Drawings: the bill of materials has a Material column (FR-MAT-001). It shows each part's material, or the materials of its bodies when they have their own; a sub-assembly row stays empty. New BOMs get the column, and a tick box in the BOM's properties adds it to older ones or takes it off.
- My materials can be exported to a file and imported again (FR-MAT-001), to carry your own materials to another browser or computer or share them with colleagues. Import… and Export… sit at the bottom of the material dialog; an imported material replaces one of yours with the same name, and one named like a library material is left out.

### Changed
- Drawings: when a part's bodies have their own materials, the title block lists them all and weighs each body with its own density, instead of the part's material alone.

## [1.470.0] - 2026-11-10

### Added

- **What's behind (FR-PDM-022)**: the Vault tab shows **n behind** when an assembly was checked in against older versions of its parts or sub-assemblies, a drawing against an older version of its model, or a local copy is not the latest version. The view lists each one with what moved on (`plate.mcadprt · v1 → v2`) and an **Update** button, plus **Update all** (sub-assemblies first). Update puts the latest part documents into the assembly, and the latest part or assembly into the drawing's copy of its model, so a drawing now picks up a new part version. A file not checked out is checked out, updated and checked in as a new version in one go; a file checked out to you gets the update in its working copy. Released files say that a change has to be started first. The same Update is on the selected file and in its right-click menu, and **What's behind…** is in the ⋯ menu.
- **Folders in the vault file list (FR-PDM-080)**: files in subfolders (`parts/`, `drawings/`, …) are listed under a header per folder that folds and unfolds (click, or ←/→), with the number of files in it. Folded folders are remembered per vault in this browser.
- **Filter chips** above the list: All, Parts, Assemblies, Drawings, Other files, Checked out to me and Behind, each with its count; they work together with the search.
- The state change dialog says which revision each file will get (**becomes revision B**) before you approve.
- **Reopen vault** on the start card: while no vault is open, the start card offers the vault used last (its folder, or the browser vault).
- **Check-in reminders**: closing a document tab that is checked out to you asks whether to check it in (or, with no changes, to undo the check-out), keep it checked out, or cancel. **Close vault** lists the files with changes not checked in first, and leaving the page with such files makes the browser ask.
- **Details of the selected vault file (FR-PDM-080)**: under its commands, a foldable Details section shows the latest version (who, when, comment), the files it uses (with newer versions marked), the files that use it and its release files. Each is a link that selects that file in the list.

### Changed

- **Release files belong to their part (FR-PDM-036)**: the STEP and PDF a release makes are stored in the released state with the part's revision (they were Work in progress files before), are listed right under the part, assembly or drawing they came from ("Release file of arm.mcadprt · Rev A"), and are made again without a check-out. When the part is made obsolete, its release files of that revision go with it; a change in work leaves them Released.
- The selected assembly's box "Linked components with newer versions" became the general "Uses older versions of:" box, which covers embedded parts and drawings too.

## [1.469.0] - 2026-11-10

### Changed

- **Drawings of big assemblies (drawings exam)**: a model of 4000 edges or more is drawn by a fast hidden-line removal on a fine mesh, then each line is rebuilt from the model: straight edges become exact lines and circles seen end-on become exact arcs (true centre and radius), so dimensions, centre marks and picking work as before; other curves stay polylines within 1/1000 of the model's size. A 57-part engine whose top view never finished now takes seconds per view, and the views queued behind it (alternate positions, sections) no longer wait.
- **Standard 3 views** picks its scale by placing the three views around the title block, using the free room beside it, so a 430 mm engine on A3 is drawn at 1:2 instead of 1:5.

## [1.468.0] - 2026-11-10

### Added

- **Right-click menu on vault files (FR-PDM-080)**: right-click (or long press) a file in the Vault tab for Open, Check out, Check in…, Undo check-out, Get latest, the state changes, History, Where used, Contains, Data card, PDF, Rename / move…, Copy tree… and Delete. The menu key and Shift+F10 open it from the keyboard.
- **Several vault files at once**: Ctrl+click adds or removes a file, Shift+click selects a run, Ctrl+A selects every file shown and Esc goes back to one. With several files selected, the foot of the panel and the right-click menu offer Check out, Check in (one comment for all, files the others use go first), Undo check-out, Get latest, the state changes they have in common, Request change… and Delete (files that use others go to the recycle bin first).

### Changed

- **Slimmer Vault tab top**: Add files…, Add files in this folder…, Save to vault and the search stay; Notifications, Change orders, Release packages, Audit trail, Integrity check, Storage, Export ZIP, Recycle bin, Vault settings, Workflow and the user name moved into a **⋯** menu next to the vault's name (the notification count shows on it). The file list starts about 200 px higher.

## [1.467.0] - 2026-11-10

### Added

- **Recognised sketches are fully defined (FR-FT-102, FR-SK-045)**: Recognize Features and Recognize Extrudes now run Fully define sketch on every sketch they make, as other CAD apps' feature recognition dimensions its sketches. Lines along the axes get horizontal and vertical relations, circles and arcs their diameters and radii, and the points dimensions from the sketch origin, so the base, pocket and revolve sketches can be edited by their dimensions at once. Nothing moves and the body stays the same.

## [1.466.0] - 2026-11-10

### Fixed (drawings exam, round 2)
- The GOST 2.104 title block writes the date as DD.MM.YY (10.11.26), so it fits its 10 mm cell; an ISO date ran over the cell border.

## [1.465.0] - 2026-11-10

### Added

- **Recognize Features (FR-FT-102)**: one command in the Direct menu runs all the recognitions at once, like the automatic feature recognition of other CAD apps. Fillets and chamfers, holes, then pockets, bosses and the base are found, each on the body with the earlier finds taken off, and the tree comes back in modelling order: the base sketch with its Extrude or Revolve, the cuts and bosses, the Hole features, then the Fillets and Chamfers, whose faces and edges are found again on the new body. When the base is found no Delete Face is left in the tree, and chamfers along two directions no longer stop the base from being found. A body the combined way cannot rebuild exactly gets the finds one after another, as the single commands give them.

## [1.464.0] - 2026-11-10

### Fixed (drawings exam, round 2)
- Chain, baseline and ordinate dimensions take a placement click after the second point, like a CAD app: the row goes where you click, its side sets horizontal or vertical, baseline rows stack outwards, and a point level with one already in an ordinate set no longer prints its value twice. Before, the set was dropped beside the view on top of the dimensions already there (#15).
- Centerline accepts a hole's hidden outline lines (cylinder silhouettes) and circles seen edge-on, as Smart dimension does (#16).
- Balloons work on part drawings: the part is item 1, as in other CAD apps (they were refused).
- Auto balloon keeps balloons clear of each other, of the views and of the annotations already on the sheet (on the 57-component Leuenberger engine many balloons were drawn on top of one another and over dimension texts).
- A bill of materials taller than the room above the title block splits into blocks side by side, each with its header, instead of running off the sheet.
- Centre marks and centrelines follow a crop, a profile detail and breaks like the view's edges (a cropped section still drew the axis of a hole the crop left out).
- Bill of materials, Balloon and Auto balloon clicked while the model is loading say so, instead of "only for assemblies".

## [1.463.0] - 2026-11-10

### Changed

- **Selected Contours look like the feature they make**: in a cut (Extrude Cut, Revolve Cut) the picked regions are filled in the cut preview's yellow instead of the boss orange, so a picked region no longer reads as material being added. Each picked region also gets a darker outline, so two picked neighbours stay apart.

## [1.462.0] - 2026-11-10

### Added

- **Body materials in drawings (FR-MAT-001)**: in a section view of a multibody part, each body's cut faces are hatched by its own material (steel, aluminium, titanium and so on get their own pattern), and the bodies of an assembly component are told apart the same way. The cut list table on a weldment drawing weighs an item by its bodies' own materials when the item has no material of its own.

## [1.461.0] - 2026-11-10

### Fixed

- Sketch fillet rounds a corner where a line meets an arc, or two arcs meet, as a CAD app does. It used to accept only two lines (exam #90).
- **Ctrl+A** in a sketch selects every sketch entity instead of the page's text (exam #91).
- A centre-point arc runs the way the mouse went round its centre, so a clockwise arc no longer comes out as the long way round (exam #92).
- While an early sketch of a finished part is edited, Properties says there are no bodies before that feature instead of "This part is empty" (exam #93).

## [1.460.0] - 2026-11-10

### Added

- **Draft for each extrude direction (FR-FT-014)**: as in other CAD apps, a blind Direction 2 has its own Draft on/off, angle and Draft outward. Each direction now tapers away from the sketch plane on its own: drafting Direction 1 leaves Direction 2 straight, or each gets its own angle. Two-way extrudes drafted before keep their shape and face names.

## [1.459.0] - 2026-11-10

### Changed

- **Parts open in a fraction of a second**: opening a part used to start a new geometry kernel (OpenCASCADE, 3–5 s to set itself up) every time, even for a part that rebuilds in 0.1 s. The app now sets one kernel up in the background after it starts, and a closed part's kernel is cleared and kept for the next document. Measured on a 4-core machine: a two-feature part 4.3 s → 0.45 s the first time, 3.3 s → 0.1–0.5 s for the next ones; the exact geometry of the first STEP file is ready after 0.8 s instead of 5 s. Devices with 4 GB of memory or less, and `?nospare`, keep the old behaviour.

## [1.458.0] - 2026-11-10

### Added

- **Body materials in assemblies (FR-MAT-001)**: a component whose part has bodies with their own materials is weighed body by body in the assembly's mass properties (mass, centre of mass, moments of inertia) and in the BOM mass and its CSV. Bodies without their own material take the part's.

## [1.457.0] - 2026-11-10

### Added

- **File ▸ Open drawing**: with a part, assembly or model file open, opens the drawing that belongs to it, in its own tab. It is found wherever it is: the drawing already open in a tab, a drawing in the open vault or one among the recent documents. With several drawings you pick one; with none it offers New drawing. The reverse of the drawing's Model button.

## [1.456.0] - 2026-11-10

### Added

- **Extrude Direction 2 with any end condition (FR-FT-011)**: as in other CAD apps, Direction 2 has its own end condition (Blind, Through all, Up to next, Up to vertex, Up to face or plane, Offset from surface, Up to body) and works with every Direction 1 end condition except Mid plane and Through all - both. A blind Direction 2 gets its own orange drag arrow pointing the other way. Extrudes made before keep their shape and face names.

## [1.455.0] - 2026-11-10

### Added

- **Vault in a project folder takes the files already there** (FR-PDM-003): **Add files in this folder…** (Vault tab and Vault menu) lists the files in the vault folder that are not vault files yet, with their subfolders, and adds them where they are: parts, then assemblies, then drawings. A new vault made in a folder that holds files offers this straight away. Before, Add files… put copies at the top of the folder.
- **Switch to** in the Vault menu (FR-PDM-002): with a vault open, the other vault folders used before and the browser vaults are listed, so one vault per project folder is one click away. **Import vault ZIP…** is in the menu too.
- Opening an assembly from the vault lists the components that have newer versions before you choose As checked in, Latest or Latest released.

### Fixed

- Vault: a drawing now references its model (found by the document id its copy of the model carries), and an assembly finds its parts in a subfolder such as `parts/` by name. **Where used** goes part → assembly → drawing and marks a parent that uses an older version. Files added before the file they use are tied to it when it comes in (vault exam V1-V3).
- Vault: a document tab left open while the vault moved on (a roll back, an approval) showed the new version number over the old content. The title now says `v2 · newer v3 in the vault`, and Check out loads the latest first (V7).
- Vault: roll back, undo check-out, get latest, a state change and a double-click on a file already open opened the file in a second tab; it is now reloaded or shown in its own tab (V8).
- Vault: the selected file's commands stay in view at the foot of the panel, however long the file list (V4); the data card of a file not checked out has a **Check out** button (V9); delete and restore say what they did (V10); adding many files shows a progress message (V12); the list of an assembly's parts to add shows one file per line (V2).

## [1.454.0] - 2026-11-10

### Changed

- Drawings: a diameter dimension whose text is outside the circle now stops its leader at the near rim, with one arrow pointing at the circle from outside, as in other CAD apps. Before, the line ran across the whole circle and on to the text, so hole diameters drew long diagonals over the part. Untick **Arrow outside the circle** in the dimension panel for the old line across the circle with two arrows; radius dimensions are unchanged.

## [1.453.0] - 2026-11-10

### Added

- **Material per body (FR-MAT-001)**: in a part with several bodies, right-click a body in the **Solid Bodies** folder and choose **Material…** to give it its own material from the library; **None** gives it the part's material again. Mass properties then weigh each body with its own density (mass, centre of mass and moments of inertia), and the Density row says "from part materials". One undo step. An assembly still weighs such a part with the part's material.

## [1.452.0] - 2026-11-10

### Fixed

- A plain section view no longer draws centre marks and centrelines for holes and bosses the cut took away (drawings exam #4).
- Scale ▾ **Custom…** is typed into a box under the list instead of a browser prompt (drawings exam #17).

## [1.451.0] - 2026-11-10

### Added

- **Features from the sketch you are editing (FR-SK-004)**: there is no need to exit the sketch first. The Sketch tab ends with **Extrude**, **Cut** and **Revolve**, the sketch's right-click menu has them too, and the Features, Surfaces, Sheet Metal and Weldments tabs keep their commands while you sketch (Ctrl+K finds them as well). Picking one exits the sketch and opens the feature on it with its live preview, as in other CAD apps.

## [1.450.0] - 2026-11-10

### Fixed

- Drawings: a round edge seen edge-on (the top of a boss, the end of a shaft in a side view) can be picked for a dimension as the line it looks like, so a boss height or a shaft's overall length can be dimensioned (drawings exam #3, #10).
- Drawings: two cylinder outline lines picked one after the other give the distance between the lines (a step of 2 between Ø20 and Ø24), not between the centres of the circles at their ends (drawings exam #14).

## [1.449.0] - 2026-11-10

### Fixed

- Drawings: **Ctrl+Z** on a drawing undoes the last drawing step only. It used to undo the last feature of the part behind the drawing as well (drawings exam #1).
- Hole table: one row per hole, with its whole callout as the size (Ø6.6 THRU ⌴Ø11 ↧6.4). A counterbored hole was listed twice, and a boss's rim or a chamfer's circle was listed as a hole (drawings exam #5).
- A datum feature no longer takes a letter that a section, detail or auxiliary view already uses, and new view letters skip datum letters (drawings exam #6).
- PDF, PNG and DXF exports draw the counterbore ⌴ and countersink ⌵ symbols in lines; the embedded font has no glyph for them, so they were missing (drawings exam #7).
- DXF R12 writes Ø, ±, ° and Cyrillic as \U+ codes like DXF 2000, so AutoCAD no longer shows "Ã˜" (drawings exam #8).
- A new note is typed straight into its text box, several lines included, instead of a one-line browser prompt (drawings exam #9).
- Offset and half sections: no line where the cutting plane steps between cut faces, and a half section started on the part's edge is hatched again (drawings exam #12, #13).

## [1.448.0] - 2026-11-10

### Added

- **Open the model from a drawing (FR-DRW-001)**: a drawing file opened by itself carries its part, assembly or STEP model. **Model** in the drawing bar now opens that model in its own tab (or shows its tab when it is open already); back on the drawing's tab, the views follow the model as usual.
- **Diameter from a side view (FR-DRW-021)**: with Dimension, click either outline line of a cylinder seen from the side (a disc's or shaft's side, a hole's hidden line) and place the text: the diameter is drawn as a linear dimension with Ø, the same value as on the round view.

### Fixed

- Drawing dimensions between two edges no longer run their extension lines along the edges or across the part: each extension line starts at the end of its edge nearest the dimension line.
- A new dimension on a hole is a diameter also when the model file stores the circle as two half circles (STEP); a radius stays the default for fillets and other arcs.

## [1.447.0] - 2026-11-10

### Fixed

- Assemblies: inserting or replacing a component with another file makes it its own part, even when the file holds the same content as a part already in the assembly, so editing one no longer changes the other (exam #87).
- Replace component counts mates that lost their faces only once the new part is built, so it no longer warns about mates that solve (exam #88).
- Sketches: a tool picked on the sketch command bar shows its options in the panel at once, such as the Fillet radius (exam #89).

## [1.446.0] - 2026-11-10

### Added

- **Text along the leader (FR-DRW-021)**: a radius or diameter dimension can have its text written along its line (the ISO aligned style) instead of on a level shoulder. Outside the circle the leader runs on under the text.

## [1.445.0] - 2026-11-10

### Added

- **Angle dimension arrows (FR-DRW-021)**: a small angle whose arc has no room for two arrowheads gets them outside the sector, on short tails of the arc, the way narrow linear dimensions do. **Arrows** (Auto, Inside, Outside) and **Extension lines** (hide the first, the second or both) in the dimension panel now work for angles as well.

## [1.444.0] - 2026-11-10

### Fixed

- Assemblies: after a part is edited, a mate on a face whose name went away follows the same surface under its new name (exam #84).
- New sketches and holes on a flat face take their X direction from the part's X laid onto the face, so it stays the same across rebuilds (exam #85).
- **Fully define sketch** adds horizontal and vertical relations instead of near-zero dimensions (exam #86).

## [1.443.0] - 2026-11-10

### Added

- Sheet metal Convert to Sheet Metal and Insert Bends have Auto relief (FR-FT-120): corners where two walls' bends meet get a rectangular, obround, circular or tear relief at once, sized by a relief ratio. New features start with Rectangular, 0.5.

### Fixed

- Mitred sheet metal corners (edge flanges, miter flanges, Convert to Sheet Metal) now meet on the corner's bisector plane, as in other CAD apps. Before, the two walls were cut square and overlapped in a thin strip along the inside of the seam, so the flat pattern had slightly more material than the part.

## [1.442.0] - 2026-11-10

### Added

- **Arrow outside the circle (FR-DRW-021)**: a radius or diameter dimension whose text is outside the circle can stop its leader at the rim, with one arrow pointing at it from outside, instead of crossing the circle.

## [1.441.0] - 2026-11-10

### Added

- **Weld tags on weldment drawings (FR-FT-121)**: placing a **Weld table** on a drawing of a weldment part also tags each fillet bead seen in that view with a box holding the bead's item number in the table, so the beads on the view and the rows of the table match. **Tag the beads** in the table's panel tags beads added later; a tag's panel names its weld table row. Weld tags and cut list balloons number their own lists and don't count against each other in Auto balloon.

## [1.440.0] - 2026-11-10

### Added

- **Hole callout options (FR-DRW-022)**: a hole callout on a drawing can leave the number of equal holes (4×) out of its automatic text and take a line of text below it, such as EQ SP.

### Fixed

- A hole table no longer repeats the number of holes in the size of a Hole feature.

## [1.439.0] - 2026-11-10

### Added

- **Extension line gap and overshoot (FR-DRW-025)**: a drawing's Drafting style sets the gap extension lines leave at the outline (0 to 2 mm; 0 for drawings that touch the outline as ISO 129 allows) and how far they run past the dimension line (1 to 3 mm).

## [1.438.0] - 2026-11-10

### Fixed

- **Slot mate ends (Leuenberger exam #81)**: a Slot mate now keeps the pin between the slot's rounded ends, like a CAD app's free slot mate, instead of letting it run past them. The ends are found from the slot's two end cylinders; inside the slot the pin still slides freely, so the mate takes no extra freedom away.
- **Touching boss joins the body (exam #82)**: a boss extrude standing on the body with a gap of sketch round-off (a few millionths of a millimetre, e.g. from a snapped edge) became a second solid body. When a plain join leaves the new material apart, it is joined again with a 0.00001 mm tolerance.
- **Interference detection (exam #83)**: coincident faces, such as a shaft in a bore of its own size or a foot on a plate, no longer show as interferences of "0 mm³": an overlap thinner than 0.0001 mm on average counts as touching, and shows only with **Treat coincidence as interference**.

## [1.437.0] - 2026-11-10

### Added

- **Arrowheads per dimension (FR-DRW-021)**: a drawing dimension has an **Arrowheads** choice of its own: Document (the drafting style's), Filled, Open, Dot or Oblique stroke, so a tight chain can use dots while the rest keeps arrows.

## [1.436.0] - 2026-11-10

### Added

- **Vault menu** (FR-PDM-002, FR-PDM-080): a **Vault** button in the header, also **File ▸ Vault…** and so reachable from a drawing. With no vault open it offers **New vault in a folder…**, **Open vault folder…**, the vault folders used before and the vaults kept in the browser. With a vault open it has the commands for the document on screen: **Save to vault**, **Check out**, **Check in…**, **Undo check-out**, **Get latest** and **History…**, then Add files, search, the file list, settings and Close vault. The button is lit while a vault is open. Until now the vault was only a small tab in the side panel.
- **Vault folders are remembered**: a vault made or opened in a folder on disk is listed in the Vault menu and on the Vault tab, so it opens again with one click (the browser asks for access to the folder once per session). Keep one vault per project folder and switch between them from the menu. Open vault folder… on a folder without a vault offers to create one there. Folder vaults need Chrome or Edge on a computer; other browsers say so and keep browser vaults with Export ZIP.
- **Assemblies and drawings in the vault** (FR-PDM-010, FR-PDM-081): Save to vault takes the open part, assembly or drawing. An assembly or drawing opened from the vault is tied to its vault file like a part: the title shows version, state and lock, **Save** writes the vault's working copy while it is checked out to you and is refused otherwise, and Check in stores the edits on screen as the next version. Before, only parts could be saved back.
- With the side panel folded away, on a phone or over a drawing, the vault's file list opens in a window.

## [1.435.0] - 2026-11-10

### Added

- **Diameter as a linear dimension (FR-DRW-021)**: a drawing's diameter dimension has a **Display** choice: Diameter, or a linear dimension across the circle, horizontal or vertical, with extension lines from the rim and the Ø kept.

## [1.434.0] - 2026-11-10

### Added

- **Material from the assembly (FR-MAT-001)**: right-click a component and choose **Material…** to pick its part's material from the library without opening the part. Every instance of that part follows, and the BOM and mass properties update. It is one undo step.

## [1.433.0] - 2026-11-10

### Fixed

- **File ▸ Export ▸ STEP for parts and assemblies**: the STEP button in the Export panel said "STEP export needs a STEP, IGES or BREP model" for a part you model or an assembly. It now saves them like the command bar's STEP button does.
- **DXF 2000 of a big drawing sheet**: export failed with "Maximum call stack size exceeded" on sheets with many lines (the Leuenberger engine drawing). It now saves.
- **Export on an empty part**: PNG, mesh and PDF report buttons did nothing when there was no body yet; they now say so.

## [1.432.0] - 2026-11-10

### Added

- **Datum feature options (FR-DRW-023)**: a drawing's datum feature can have an **Open triangle** (an outline instead of the filled one) and a **Bent leader**, which leaves the edge square to it and then runs level to the letter's frame.

## [1.431.0] - 2026-11-10

### Added

- **Balloons on weldment part drawings (FR-FT-121)**: a balloon on a drawing of a weldment part now shows the body's cut list item number, as in other CAD apps: click an edge of a member, plate or weld bead and place the balloon. **Auto balloon** puts one balloon on each cut list item seen in the view, and the balloon's panel names the item and stacks other items under it. The numbers match the Cut List dialog and the cut list table, and follow the part.

## [1.430.0] - 2026-11-10

### Added

- **Tolerance frame text (FR-DRW-023)**: a drawing's geometric tolerance has **Text above the frame** (such as 2×) and **Text below the frame** boxes; the text is written left-aligned over and under the feature control frame and moves with it.

## [1.429.0] - 2026-11-10

### Fixed

- **ASA and PC/ABS (FR-MAT-001)**: both now follow a named general purpose grade's data sheet and show **Checked against:**. ASA (Luran S 778T): modulus 2.5 GPa, yield 54 MPa (were 2.3 GPa and 48 MPa). PC/ABS (Bayblend T65 XF): modulus 2.35 GPa, yield 54 MPa (were 2.2 GPa and 52 MPa). 149 of 170 materials are checked; the other 21 still say they are not.

## [1.428.0] - 2026-11-10

### Added

- **Selected Contours: hover highlight and Planar Surface** (FR-FT-010): while the Selected Contours box has focus, the sketch region under the pointer lights up blue before you click, as in other CAD apps. Planar Surface takes Selected Contours too, so a sketch whose lines cross or branch can fill just the regions you pick.

## [1.427.0] - 2026-11-10

### Added

- **Foreshortened radius (FR-DRW-021)**: a drawing's radius dimension can be **Foreshortened**: its line starts on the arc and stops short of the centre with a jog, for a centre far away or off the sheet.

## [1.426.0] - 2026-11-10

### Fixed

- **Beryllium copper CuBe2 (FR-MAT-001)**: the density of the age hardened alloy is 8.36 g/cm³ (8.25 was the value before hardening), thermal conductivity 97 W/(m·K), specific heat 440 J/(kg·K) and expansion 17.5 · 10⁻⁶/K, after a maker's data sheet. Modulus and strengths already matched, and the material now shows **Checked against:**. 147 of 170 materials are checked; the other 23 still say they are not.

## [1.425.0] - 2026-11-10

### Added
- Bend tables for sheet metal (FR-FT-120): the Base Flange's Bend allowance type has a new choice, Bend table, with K-factors, bend allowances or bend deductions by inside radius (rows) and bend angle (columns), typed or pasted into the panel. Each bend reads its value from the table, interpolated between rows and columns; outside the table the nearest row or column is used. A button fills in DIN 6935 K-factors for the thickness. Sheet Metal Properties shows a K-factor table's value at the default radius.

## [1.424.0] - 2026-11-10

### Fixed

- **Sketch Trim on circles that lines only touch** (Leuenberger exam #76): a circle with tangent lines ending on it was deleted whole ("no crossings"), with its dimensions and relations, and where it was cut the new arc ends were loose points on the lines instead of the lines' own ends. A line end held On curve now cuts the circle there, tangent touches count within the solver's tolerance, and the cut uses the other curve's end, so the outline stays one closed, fully defined loop.
- **Face names of arcs next to a smaller concentric curve** (#77): an extruded arc's side face could take the name of a hole or slot end sharing its centre (and the hole became "…:1"), so mates and references named the wrong face. New parts match each face to its sketch curve by a point on the edge; parts saved before keep their face names, so their mates still find them.
- **Arrow keys after a heads-up view button** (#78): after a click on Front, Top… in the view bar the arrow keys did nothing; they turn the view again.
- **Mate names** (#79): a new mate no longer repeats the name of one still in the assembly after another of its type was deleted.

### Added

- **Rename mates** (#80): **Rename** in a mate's menu in the assembly tree.

## [1.423.0] - 2026-11-10

### Added

- **Surface finish options (FR-DRW-023)**: a drawing's surface finish symbol can carry a **Second requirement** under the first, a **Lay** symbol (=, ⊥, X, M, C, R, P), a **Machining allowance** and the **All around** circle, laid out as in ISO 1302.

## [1.422.0] - 2026-11-10

### Added

- **Cut list table on drawings (FR-FT-121)**: Annotate ▾ **Cut list table** puts a weldment's cut list on the sheet, like a CAD app's Weldment Cut List table: click a view of the weldment, then place the table. It lists each item with the number it has in the Cut List dialog, its quantity, its description (the one typed for the item, else the profile, plate size or weld), the length and both end angles of each member. Select it to leave out the weld beads (they have the weld table) or add a mass column; excluded items are left out, and the table follows the part.

## [1.421.0] - 2026-11-10

### Added

- **Selected Contours for Extrude and Revolve (FR-FT-010)**: a feature can use only some regions of its sketch, as in other CAD apps, and sketches whose lines cross or branch (a rectangle with a line across it, two overlapping circles, a circle inside a shape) now work. Click in the **Selected Contours** box and click the regions in the view: picked ones are filled orange, a second click takes one off, **Use all regions** goes back to the whole sketch. When the sketch has no plain closed outline, the box opens first by itself. Neighbouring regions picked together give one clean body with no seam.

### Fixed

- **Saving names the file (exam #9)**: in a browser without the save dialog, the first Save (and every Save as) of a part or assembly now asks for the file name instead of downloading "Part1.mcadprt"; the part takes that name.

## [1.420.0] - 2026-11-10

### Changed

- **Teak, mahogany and balsa checked (FR-MAT-001)**: these three woods now show **Checked against:** with a link to the USDA Wood Handbook chapter on mechanical properties (modulus 10 700, 10 300 and 3 400 MPa at 12 % moisture). The rows already matched. 146 of 170 materials are checked; the other 24 still say they are not.

## [1.419.0] - 2026-11-10

### Added

- **Balloon styles (FR-DRW-023)**: a drawing balloon's **Style** can be a circle split by a line with the BOM quantity below, a triangle, a hexagon, a rectangle or just an underline; stacked balloons and the leader follow the outline.

## [1.418.0] - 2026-11-10

### Added

- **Note justification and leader options (FR-DRW-023)**: a drawing note's lines can be centred or set to the right (**Justify**), its leader can end in a dot or plainly instead of an arrow (**Leader end**), and **Bent leader** gives it a short level shoulder at the text.

### Changed

- **Release workflow**: the GitHub Pages deployment gives up a stuck first try after 4 minutes and tries once more, instead of failing the run after 10.

## [1.417.0] - 2026-11-10

### Changed

- **PA66-GF30 checked (FR-MAT-001)**: Nylon PA66-GF30 now shows **Checked against:** with a link to a BASF Ultramid A3WG6 data sheet (density 1.36 g/cm³, modulus 10 GPa, 190 MPa, dry as moulded). The row already matched. 143 of 170 materials are checked; the other 27 still say they are not.

## [1.416.0] - 2026-11-10

### Changed

- **PE-LD checked (FR-MAT-001)**: Polyethylene PE-LD now shows **Checked against:** with a link to a maker's stock shape data sheet (density 0.92 g/cm³, modulus 207 MPa, 9.8 MPa at yield). The row already matched. 142 of 170 materials are checked; the other 28 still say they are not.

## [1.415.0] - 2026-11-10

### Added

- **Recognize Extrudes makes turned bases (FR-FT-102)**: an imported body of revolution (a stepped shaft, a bush, a flange, with cones, rounded grooves and ball ends) comes back as a sketch of its half section with a centreline and a Revolve that makes a new body; the imported body is deleted, and recognised pockets and bosses go on the new one. It works when the axis lies in a standard plane or runs parallel to one (a reference plane through the axis is added then). Bodies with a skew axis are handled as before.

## [1.414.0] - 2026-11-10

### Added

- **Recognize Extrudes makes the base too (FR-FT-102)**: when an imported body without its pockets and bosses is a plain prism (a plate, a block, a profile with straight sides, also with round holes through it), it comes back as a sketch on one end with an Extrude, the imported body is deleted, and the recognised cuts and bosses go on the new body. The whole part is then made of sketches and extrudes you can edit, with no Delete Face. Other bodies are handled as before.

## [1.413.0] - 2026-11-10

### Changed

- **Douglas fir and water checked (FR-MAT-001)**: Wood (Douglas fir) and Water now show **Checked against:** with a link. Douglas fir is compared with Oregon State University's table from the USDA Wood Handbook (air-dry weight 545 kg/m³, modulus 13 400 MPa), water with the USGS density table. 141 of 170 materials are checked; the other 29 still say they are not.

## [1.412.0] - 2026-11-10

### Added
- Convert to Sheet Metal (FR-FT-120): a lip ring round an opening (one face shared by several walls) now gives each picked wall its own lip, straight across to the ring's inner edge, and the lips meet mitred at the corners like the walls. Every further wall at a corner is mitred too: in the plane bisecting the two bend edges when both chains have the same walls, else where the walls' mid-planes meet.

### Fixed
- Convert to Sheet Metal: with four walls round a face, a wall's second mitre could keep the wrong side and leave the wall running on past its corner (hidden in the part, where the solid trimmed it, but not in the panel outlines). Each mitre now keeps the side the wall's own bend edge lies on.

## [1.411.0] - 2026-11-10

### Added

- **Recognize Extrudes takes notches cut right through at an edge (FR-FT-102)**: a notch, a cut-off corner or a half-round cut-out in the outline of an imported body that goes through its whole thickness is removed and made again as a sketch on the face with a **Through all** Extruded Cut. When a cut can be read two ways (through from one face, blind from the next), the sketch goes on the larger face.

## [1.410.0] - 2026-11-10

### Added

- **Weld table on drawings (FR-FT-121)**: in a drawing of a weldment part, Annotate ▾ Weld table lists the part's fillet beads: click a view, then place the table. Each kind of bead (continuous, intermittent or staggered, by leg size) gets a row with its item number, ISO 2553 leg (z4, z5×8), total length along the root and how many beads, then a total row. Cut list items marked Exclude are left out, and the table follows the part when it changes.

## [1.409.0] - 2026-11-10

### Added
- Drawings: a linear or arc length dimension can hide its first, second or both extension lines (**Extension lines** in the dimension's panel), for a dimension taken to an edge that already draws the line. **Horizontal text in the dimension line** keeps a linear dimension's text level and puts it in a gap of the dimension line, as ISO 129 method 2 and ASME drawings do (FR-DRW-021).

## [1.408.0] - 2026-11-10

### Added

- **Recognize Extrudes takes cuts open to the side (FR-FT-102)**: a step, a slot running across a face or a notch at an edge of an imported body (a flat floor under straight walls that reach one flat top, open where the floor meets the outside) is removed and made again as a sketch on the top face with a blind Extruded Cut, so its outline and depth can be edited.

## [1.407.0] - 2026-11-10

### Changed

- **Two more plastics checked (FR-MAT-001)**: Nylon PA66 and PMMA (acrylic) now show **Checked against:** with a link to a maker's data sheet. 139 of 170 materials are checked; the other 31 still say they are not. Nylon PA66 follows the stock shape sheet: modulus 3.3 → 2.4 GPa, strength 85 → 83 MPa. PMMA already matched its sheet.

## [1.406.0] - 2026-11-10

### Added

- **Recognize Extrudes takes nested shapes (FR-FT-102)**: a pocket in the floor of another pocket, a cut in the top of a boss or a boss on a pocket floor are now recognised together. The inner shape is removed first and put back last, on the face the outer extrude makes, so each one stays editable on its own.

## [1.405.0] - 2026-11-10

### Changed

- **Four more materials checked (FR-MAT-001)**: POM (Delrin), PEEK, PET (PET-P) and OSB/3 now show **Checked against:** with a link to a stock shape or board maker's data sheet. 137 of 170 materials are checked; the other 33 still say they are not. Values changed to match the sheets: POM (Delrin) modulus 3.1 → 2.4 GPa, strength 70 → 76 MPa and expansion 110 → 120; PEEK modulus 4.0 → 4.5 GPa and strength 98 → 110 MPa; PET density 1.39 → 1.38, modulus 3.5 → 3.2 GPa, strength 90 → 69 MPa, expansion 60 → 70, specific heat added; OSB/3 density 0.65 → 0.6.

## [1.404.0] - 2026-11-10

### Added
- Sheet Metal Properties (FR-FT-120): a new command on the Sheet Metal tab lists the cut-list values of the flat pattern: the smallest bounding box round it (length, width, area), sheet thickness, bend radius and K-factor, the flat pattern's area, the cutting length round the outside and round the openings, the number of cut outs and bends, and the mass when the part has a material. Export CSV saves them in millimetres and kilograms.

### Fixed
- A circle inside a base flange's closed sketch now cuts a hole in the plate; it used to add the disc back on.

## [1.403.0] - 2026-11-10

### Added

- Move component: a "Turn by" box turns the component by a typed angle about the axis of its concentric, hinge or screw mate, and the parts mated to it follow (typed rotations used to be about the world axes only).

### Changed

- Mate: two flat faces that cannot be made Coincident either way round, but can be Parallel (side faces of a part its other mates already hold), start as Parallel instead of showing "over-defined".

## [1.402.0] - 2026-11-10

### Added

- **Recognize Extrudes (FR-FT-102)**: a new command in the Direct flyout, beside Recognize Holes and Recognize Fillets. Pockets and bosses with straight walls on a flat face (blind pockets with a flat floor, cuts through the body, bosses with a flat top; lines and arcs in the outline) are removed with Delete Face and made again as a sketch on that face with an Extruded Cut or Boss, so the outline and the depth of an imported body can be edited. Round pockets stay with Recognize Holes. Only finds that rebuild to the same solid are kept.

## [1.401.0] - 2026-11-10

### Added
- Rip (FR-FT-120): cut a narrow gap along straight edges where two flat walls of a thin-walled solid meet, so Insert Bends can unfold the walls apart. Rip both directions (the gap on the corner's bisector, also on outside edges) or along one wall only, so the other wall keeps the corner (inside corner edges), with a gap of your choice (0.1 mm by default). It works on any solid, before or after the sheet metal base.

## [1.400.0] - 2026-11-10

### Fixed
- Releases were cancelled when main CI had no result for the commit: the Release workflow then ran the whole smoke test in one job, which no longer fits in its 20 minutes. It now runs the smoke test in the same 6 parallel shards as CI, waits only for a CI run that has really started, and publishes in a separate job.

## [1.399.0] - 2026-11-10

### Changed

- **Four plastics checked (FR-MAT-001)**: PLA, PETG, PEI (Ultem 1000) and PE-HD now show **Checked against:** with a link to a maker's or stockist's data sheet. 133 of 170 materials are checked; the other 37 still say they are not. Values changed to match the sheets: PEI modulus 3.2 → 3.6 GPa and strength 105 → 110 MPa, PE-HD modulus 1.0 → 1.1 GPa.

## [1.398.0] - 2026-11-10

### Added

- **Recognize Fillets finds more chamfers (FR-FT-102)**: chamfers on round edges, such as the broken edge of a shaft end or a boss, and chamfers with two different distances now come back as Chamfer features too, with their distances, so they can be changed or deleted on an imported body.

## [1.397.0] - 2026-11-10

### Added
- Text below a dimension (FR-DRW-021): **Text below** in a drawing dimension's panel adds a second line under the dimension line, centred under the value (2 PLACES, for instance).

## [1.396.0] - 2026-11-10

### Added

- **Fillet beads along curved edges (FR-FT-121)**: a Fillet Bead now follows any edge where its two face sets meet, not only straight and round ones: the ellipse where a round tube stands tilted on a plate, the saddle where a tube meets another tube, and edges between curved faces such as cones. The bead's cross-section follows the changing angle between the faces along the edge; a closed run (all round a tube) becomes one ring-shaped bead, and From/to length and intermittent welds work along these edges too. Edges where the faces become tangent are still skipped, with a warning.

## [1.395.0] - 2026-11-10

### Changed

- CI: on main the run in progress finishes and only the newest commit pushed meanwhile waits for a run, so main CI no longer queues behind every merge. A newer push to a PR still cancels its older run.

## [1.394.0] - 2026-11-10

### Added

- **Touch gestures (FR-UI-091)**: on a tablet, holding a finger still for about half a second opens the menu a right-click opens: on a Features tree row, an assembly component, a selection breadcrumb, the rollback bar or a motion study lane. Held on a face it shows the context toolbar, and while a command runs it gives OK and Cancel, the fillet edge helpers or the sketch menu. One finger turns the view and two fingers pan and zoom it, as before; a finger that moves never opens a menu.

## [1.393.0] - 2026-11-10

### Added

- **Weldment defaults (FR-FT-121)**: a new Structural Member starts with the profile, size, corner treatment, weld gap and butt end used last, as in other CAD apps; a new End Cap with the last thickness, inset, direction and corner; a new Gusset with the last leg lengths, thickness, profile, chamfers and location; a new Fillet Bead with the last leg sizes. They are remembered in this browser; picks, paths, positions and descriptions always start empty, and a custom sketch profile is never carried to another part.

## [1.392.0] - 2026-11-10

### Added
- Note borders in drawings (FR-DRW-023): **Border** in the note panel frames the text with a rectangle, a rounded frame or a circle, and the leader starts on the frame.

## [1.391.0] - 2026-11-10

### Added
- Tab and Slot (FR-FT-120): tabs grow out of a straight edge of a sheet face, in its plane, through the face they meet (on another body or the sheet itself), which gets matching slots with a clearance all round. Set the tab length and height, the number of tabs with an edge offset or a fixed spacing, and optionally round the slot corners. The tabs are part of the flat pattern, and slots cut in the sheet show in it like any cut.

## [1.390.0] - 2026-11-10

### Added

- **Recognize Fillets (FR-FT-102)**: the new command beside Recognize Holes finds the fillets and chamfers of a body, an imported one above all, removes them with Delete Face and makes them again as Fillet and Chamfer features, one per size. After that you can change a radius, or delete the fillet, on a STEP part. It finds fillets on straight and round edges with their corner patches, and equal-distance chamfers on straight edges. A fillet that runs round other fillets is taken off first and put back last. Only finds that rebuild to exactly the same solid are kept.

## [1.389.0] - 2026-11-10

### Changed
- Hole callouts in drawings follow the drafting style (FR-DRW-022): their sizes take the drawing's default decimals and, with dual dimensions on, show inches in brackets, as in `Ø5.0 [0.20] ↧12.0 [0.47]`. Angles and thread sizes stay as they are.

## [1.388.0] - 2026-11-10

### Added

- **Cutting plan in the cut list (FR-FT-121)**: with a stock bar length typed, **Cutting plan** under the weldment cut list's Stock lengths table lists the pieces to cut from each bar and what is left of it, equal bars put together. The CSV export ends with the same plan.

## [1.387.0] - 2026-11-10

### Added

- **Selection box colours in more panels (FR-SEL-011)**: Extrude's Start at, Up to and Body boxes, Revolve's Up to, the Hole command's Face and Up to, Mirror's Plane, the faces to mirror or pattern and Split's plane now have their own colours too. The picked face is drawn in its box's colour with a small tag naming the box, so you see which pick went where.

## [1.386.0] - 2026-11-10

### Added
- Dimension arrows by hand in drawings (FR-DRW-021): a linear dimension's **Arrows** can be set to **Inside** or **Outside** the extension lines, instead of following the room there is.

## [1.385.0] - 2026-11-10

### Changed

- **More material values checked (FR-MAT-001)**: ten more library materials now show **Checked against:** with a link (tool steels X153CrMoV12, X40CrMoV5-1 and 90MnCrV8, high speed steel HS6-5-2, bearing steel 100Cr6, stainless 1.4125, titanium Grade 4 and Ti-6Al-4V, ASTM A500 Grade B, C22). 129 of 170 materials are checked; the other 41 still say they are not. One value changed: HS6-5-2 density 8.10 → 8.12 g/cm³.

## [1.384.0] - 2026-11-10

### Added

- **Bars to buy in the cut list (FR-FT-121)**: type a **Stock bar length** (and the **Saw kerf**) under the weldment cut list's Stock lengths table, and each section shows how many bars to buy and what is left of them; members longer than a bar are counted apart. The values are saved with the part and go into the CSV export.

## [1.383.0] - 2026-11-10

### Added
- Reference and basic dimensions in drawings (FR-DRW-021): a dimension's **Display** can be **Reference**, which puts the whole value in parentheses, or **Basic**, which boxes it as a theoretically exact value and leaves out any tolerance, the drawing's default included.

## [1.382.0] - 2026-11-10

### Changed

- **More material values checked (FR-MAT-001)**: 72 more library materials were compared with public pages (EN 10083, EN 10088, EN 10130, EN 10277 and EN 10293 tables, producer datasheets for stainless steels, aluminium, copper alloys, cast irons and plastics, the Wood Database and others), so 119 of the 170 materials now show **Checked against:** with a link. The checks confirmed the values; one changed: bronze CuSn8 elastic modulus 110 → 115 GPa.
- A material that has not been compared with a public page yet says **Not checked against a public reference yet.** in the dialog (51 materials: tool steels, several plastics and rubbers, carbon and aramid composites, four woods, a few others). Its values still name their source.

## [1.381.0] - 2026-11-10

### Added

- **Tutorial "Bracket in 10 steps" (FR-HLP-003)**: the start screen has a tutorial button. It opens a new part named Bracket with a step list at the top of the right panel: sketch the base, size it, extrude it, add the wall, a fillet, a hole, chamfers and a material. Each step ticks itself when the part has it and unticks on undo, the next step shows what to click, and any step can be opened again. The list follows the bracket's document tab and closes with ✕.

## [1.380.0] - 2026-11-10

### Added
- Dual dimensions in drawings (FR-DRW-021): the sheet's drafting style has **Dual dimensions**, which adds every length in inches in brackets after the millimetres (25.4 [1.000]), with its own number of decimals. Tolerances follow (±, limits), angles stay as they are, and one dimension can be switched on or off with its **Dual dimension** box.

## [1.379.0] - 2026-11-10

### Added

- **Stock lengths in the cut list (FR-FT-121)**: under the weldment cut list a **Stock lengths** table sums the members of each section: how many pieces and their total length, so the bar to order is read straight off. Items ticked **Exclude from cut list** are left out, and the CSV export ends with the same table.

## [1.378.0] - 2026-11-10

### Changed
- Model items layout (FR-DRW-020): imported model dimensions are stacked outside the view with the shorter ones nearer the outline, so extension lines no longer cross dimension lines. The gaps (10 mm from the view, 8 mm apart) are sheet millimetres at any view scale, a later import starts beyond the dimensions already on that side, and radius or diameter texts on one centre turn aside instead of sharing a place.

## [1.377.0] - 2026-11-10

### Added

- **Document tabs keep the view (FR-DOC-003)**: a part, an assembly or a model file comes back to its tab with the camera it was left with, and a part with its selected Features row, instead of the fitted isometric view.
- **Section view in the heads-up bar (FR-UI-022)**: the bar at the top of the view has a Section view button: it cuts the model at the selected flat face, or through the middle on the front plane; a second click turns the cut off and keeps its planes, a third brings it back. The bar moves aside when it would reach the ✓ ✕ corner or the view cube.

## [1.376.0] - 2026-11-10

### Added

- **Weld both sides (FR-FT-121)**: a fillet bead's new **Weld both sides** option also welds the other side of each flat plate picked in face set 1, so a plate standing on another gets its two fillets from one pick. Staggered intermittent welds then alternate between the two sides, and the weld symbol shows two triangles (◺◹).

## [1.375.0] - 2026-11-10

### Changed

- **Material values checked (FR-MAT-001)**: the density, elastic modulus, yield and tensile strength of the library's materials were compared with public pages of the standards' tables, producers' data sheets and handbooks. 47 materials now show **Checked against:** with a link to the page in the Material dialog; the others keep only their named source.
- Corrected: die cast aluminium A380 density 2.74 → 2.71 g/cm³; cast bronze CuSn12-C 8.6 → 8.7 g/cm³ and 100 → 97 GPa; gunmetal CuSn5Zn5Pb5-C 8.8 → 8.7 g/cm³; sintered silicon carbide 3.1 → 3.15 g/cm³; gold 79 → 78 GPa; aluminium bronze CuAl10Ni5Fe4 115 → 120 GPa; ASTM A500 Grade B shaped tube yield 315 → 317 MPa (46 ksi); Inconel 718 tensile 1241 → 1276 MPa (185 ksi, ASTM B637).
- Cast aluminium EN AC-42100 T6 is named **sand cast**, which is what its 190 / 230 MPa are. The EN 10083 source says which size each condition is for (normalized ≤ 16 mm, quenched and tempered 16–40 mm), and the EN 10088 source that the sheet values are for hot rolled plate.

## [1.374.0] - 2026-11-09

### Added

- **Gusset profile options (FR-FT-121)**: a polygonal weldment gusset can now have different flats at its two ends, as a CAD app's polygonal profile does. **Other end** in the Gusset panel takes the same width as before, **Its own width** (the flat at face 2), or **By profile angle**, where the sloping edge's angle from face 1 sets it (it starts at the angle the profile already has, so nothing jumps). The inner corner's chamfer can take a **Different distance along face 2**, for a chamfer that clears an unequal leg weld. An angle too shallow for the legs fails the feature with a message saying what to change.

## [1.373.0] - 2026-11-10

### Added
- Slot end axes from the side (FR-DRW-023): a view that looks at a slot from the side draws the axis of each rounded end (half a cylinder with material around it), like a hole's centreline. Rounded bar ends and fillets get none.

## [1.372.0] - 2026-11-09

### Added

- **Material library (FR-MAT-001)**: 170 materials in 14 categories instead of the 14 densities: structural, carbon, alloy and tool steels, stainless steels, cast irons, aluminium, copper, titanium and nickel alloys, magnesium, zinc and other metals, plastics, rubbers, composites, glass and ceramics, woods and wood panels. Each has its density, elastic modulus, Poisson's ratio, yield and tensile strength, thermal conductivity, specific heat, thermal expansion and a colour, with the source named (EN, ASTM and GOST product standards give minimum strengths; handbooks and data sheets typical values). A value the source does not give is left empty.
- **Material dialog**: Part properties ▸ Material and the Mass page open the library: categories on the left, a list with search, the properties on the right. Search takes the name, the grade or another standard's designation (`1.4301`, `AISI 316L`, `Д16Т`, `сталь 45`), in English or Russian. Enter or a double-click applies; **Use the material's colour** also colours the part.
- **My materials**: **New material…** or **Copy to my materials…** keeps your own materials in the browser. A part stores its material's values in its file, so it opens the same on another computer.
- A weldment cut list item's Material list is grouped by category and includes your materials; section hatching in drawings picks its pattern from the material's category.

### Changed

- The part's material is no longer a drop-down; its density can still be typed over under the button.

## [1.371.0] - 2026-11-09

### Added

- **Named views (FR-UI-104)**: the Space orientation picker has a Named views row: type a name and press Save view (or Enter) to store the camera; a click on a named view goes back to it, ✕ deletes it. Parts and assemblies keep their named views in the document (saved with it, left alone by undo and redo); model files keep them for the session.
- **Heads-up view bar (FR-UI-022)**: with a part or an assembly open, the view commands float at the top centre of the view, as in other CAD apps: Zoom to area, Previous view, the standard views, projection and display style. For model files they stay in the header.
- **Assembly selection breadcrumbs (FR-SEL-009)**: a click on a component in an assembly shows the chain face › part feature › component › its sub-assemblies › assembly at the top left of the view; a crumb selects that component as in the tree, a right-click opens its menu, Shift+D brings the bar to the cursor and Esc hides it.
- **Feature values on the model (FR-UI-115)**: a click on a feature in the Features tree shows its dimensions on the model, as a double click on its face does, and both now show the feature's own values too (angle, radius, distance, thickness, spacing, instance count…) in blue labels beside its faces; a click on one opens the Modify box and ✓ changes the feature as one undo step.
- **Modify box options (FR-UI-114)**: the box has an increment field that sets the step of the arrows, ↑/↓ and the wheel (remembered for lengths, angles and counts); a sketch dimension's name in the title can be retyped to rename it; ⇄ Reverse direction flips an extrude depth or another feature value that has a direction, together with the value, as one undo step.

### Fixed

- The heads-up view bar no longer covers the selection filter and the status line at the top left of the view.

## [1.365.0] - 2026-11-09

### Added
- Default tolerance in the drafting style (FR-DRW-025): with nothing selected, the sheet panel's Default tolerance (±) and Default angle tolerance (±°) apply to every dimension without a tolerance of its own. A dimension's Tolerance row then reads Document, and None turns the default off for that dimension.
- Centre marks on spheres (FR-DRW-023): a whole sphere (a ball end, a knob) gets a centre cross from any side, unless a circle seen end-on already marks that centre.

## [1.363.0] - 2026-11-10

### Changed

- Extrude and Revolve open with the cursor in Depth (or Angle), so a typed size goes straight there.
- Extrude seen straight down the sketch's normal turns to a three-quarter view on the sketch's side, so the depth and its arrow can be seen.
- Cut on a sketch beside the part (a reference plane under it): when the whole part lies on the sketch normal's side, the cut starts reversed, towards the part, instead of cutting nothing.
- A new empty part's Properties page says to start a sketch on a plane, not "Open a model to begin."
- The right panel's page tabs show every name when they fit; when they don't, only the open page keeps its name and the others show their icon with a tooltip (the names ran into the next tab).

### Fixed

- Coincident mate between two flat faces: the first guess is face to face; when that cannot be solved and the aligned one can (a part that cannot turn over, such as a die block on a pin), the panel takes Aligned instead of refusing the mate. A choice made in the panel stays.
- Screw mates: moving the nut (a distance mate, a drag) now turns the screw. The solver measured axis offsets × the assembly size, which made its damping swamp the screw's gentle turn, so a handwheel driving a fork could not move; offsets are now in mm, the screw keeps its turn count within a step, and the damping adapts (Levenberg–Marquardt).
- Overall size of a modelled part is taken from the exact geometry (a Ø15 cylinder read 14.995 × 14.998 from its mesh).

## [1.357.0] - 2026-11-09

### Added

- **Sub-weldments in the cut list (FR-FT-121)**: right-click a cut list item or a weldment body in the Features tree and pick **Create sub-weldment** to list that part of the weldment on its own, as a CAD app does. The sub-weldment is a folder in the Cut list with its items under it; rename it with a double-click or F2, add more items or bodies to it with **Add to Sub-weldment1** (or take them out with **Remove from sub-weldment**), and **Dissolve sub-weldment** puts its items back. An item whose bodies sit in different places is split, each part with its own quantity (a weld bead's length and mass share out by its bodies); item properties typed in the Cut List dialog stay shared. Clicking a sub-weldment highlights its bodies, the Cut List dialog heads each one's rows with its name, and the CSV gets a Sub-weldment column.

## [1.356.0] - 2026-11-09

### Added
- Insert Bends and Convert to Sheet Metal follow walls that don't touch the fixed face (FR-FT-120): Insert Bends finds the next wall across each wall's far edge (a hat section's brims, a Z section's flanges) and bends it too, the right way round; Convert to Sheet Metal does the same for each wall far edge you pick, so a box can become a C channel with lips.
- Corner Relief at return flanges and three-bend corners (FR-FT-120): a flange off a flange's end (a return) now makes a corner with that flange's bend, and where it meets a two-bend corner the relief covers all three bend zones. The panel names three-bend corners.
- Sheet Metal Gusset tip shapes (FR-FT-120): a Rounded tip (a half round across the rib's width) or a flat tip with filleted edges; the groove follows, and the flat pattern still leaves the gusset out.

## [1.355.0] - 2026-11-09

### Added
- Thread callouts from geometry (FR-DRW-022): a hole read from the shape with a cosmetic thread on it now adds the thread line ("M6-6H ↧10", or the drill depth or THRU when the thread runs the full length), so a tapped hole cut without the hole command reads like one made with it, and equal tapped holes are counted together.
- Default decimals in the drafting style (FR-DRW-025): with nothing selected, the sheet panel's Linear decimals and Angle decimals set the precision of every dimension that has none of its own; Auto keeps the old behaviour (up to two, trailing zeros dropped).

## [1.354.0] - 2026-11-09

### Added

- **Magnifying glass (FR-SEL-010)**: press G over the view for a round inset showing the area round the cursor magnified 4× (the wheel inside it changes the factor from 2× to 16×). Hovering, snapping and clicks inside the lens act on the magnified point, so small edges and vertices are easy to pick. G or Esc closes it; Esc does not leave the command that is open.
- **Selection box flow (FR-UI-109)**: once a selection box that takes one item (a plane, an axis, an edge, a body) has it, focus moves to the next empty required box of the panel by itself, also back to an earlier one left empty (a linear pattern's direction picked before its seeds); boxes that take many items (fillet edges, faces to draft) keep focus. A panel opens on its first empty required box, also when an existing feature is edited.
- **Selection breadcrumbs (FR-SEL-009)**: after picking a face or an edge of a part, a bar at the top left of the view shows the chain up to the part (face or edge → feature → its sketch → body → part; a picked plane → part). Hovering a crumb lights it up in the view, a click selects it as in the Features tree, a right-click opens its tree menu. Shift+D brings the breadcrumbs, or the ✓/✕ corner while a command is open, to the cursor (D stays the distance tool); Esc hides them.
- **Value callouts (FR-UI-110)**: while a feature panel is open, its main values (thickness, distance, offset, angle, spacing, instances, pitch, height…) show in small labels on the model by the feature's result, as in other CAD apps. A click opens the Modify box; the value goes through the panel field, so the panel and the callout always agree, and a ⇄ beside the first callout reverses the direction when the feature has one. Extrude, revolve, fillet, chamfer, end caps, gussets and flanges keep their drag handles and callouts.

## [1.353.0] - 2026-11-09

### Changed

- **Smart measure's hint no longer covers the model**: the "Smart measure: click a point, edge or face…" prompt moved from the banner over the top of the view into the status bar, as a CAD app shows its prompts. Tools you pick on purpose (Distance, Angle, Section…) still show their pick count banner.

## [1.352.0] - 2026-11-09

### Added

- **Corner callouts and Locate profile for structural members (FR-FT-121)**: while a Structural Member is open, each corner where its segments meet shows a callout in the view with its treatment (End miter, End butt 1, End butt 2 or None), as a CAD app's corner spheres do. Click one to pick a treatment for that corner alone, or *As set for the member*; a corner with its own treatment is shown in bold, and the Corners group in the panel follows. **Profile position** of a custom (sketch) profile now also lists every point of the profile sketch, so any of them can sit on the path, for group 1 and for each group. **Locate profile** beside it zooms to the start of the path and shows the profile's points there (sketch points and the box's anchors); click one and the profile moves so that point lies on the path, as in other CAD apps.

## [1.351.0] - 2026-11-09

### Added

- **Rotation centre (FR-UI-100)**: a middle click without a drag on a vertex, an edge or a face sets the point the view turns about, as in other CAD apps, with a small blue marker; a middle click on empty space goes back to the view centre. Opening another model clears it. An edge gives the clicked point on it (the view still orbits with Z up, so it does not turn about the edge's line).
- **Undo inside a command (FR-UI-108)**: while a feature panel is open, Ctrl+Z / Ctrl+Y and the Undo / Redo buttons step through the panel's own changes (picks, values, options, the box in focus) without leaving it. The document's undo list is not touched until ✓.
- **Units in the status bar (FR-UI-116)**: the unit and decimals show at the right of the status bar; a click picks millimetres, centimetres, metres, inches or feet and the decimals. With a part open the unit is the part's own, saved with it and changed as one undo step (values stay stored in mm), and opening a part shows its unit. Mass still shows in g/kg.
- **Command tooltips (FR-UI-112)**: hovering a command bar button (or focusing it from the keyboard) shows its name, its shortcut key and a one-line description; a disabled button says why (Undo in a command with nothing to undo, Undo while a command runs elsewhere). Inside a feature command the Undo and Redo buttons step the panel's own changes.
- **Hide and show under the cursor (FR-UI-105)**: with the pointer over the view, Tab hides the body (in a part) or the component (in an assembly) under it, Shift+Tab shows a hidden one under it again, and holding Ctrl+Shift+Tab draws the hidden ones see-through so a click shows one, as in other CAD apps. Each is one undo step. Items hidden from the tree work the same way once hidden in this session.
- **Colour-coded selection boxes (FR-SEL-011)**: the selection boxes of a feature panel each have their own colour (orange, blue, green, purple), shown on the box's left edge; the picks of each box are drawn in the view in its colour, with a small tag naming the box ("Faces to draft", "Neutral plane", "Face set 1"…) when a panel has several. Fillet and chamfer edges, face fillet and full round face sets, draft, shell, delete/move/offset/replace face and split line use it.

## [1.350.0] - 2026-11-09

### Added

- **Rollback commands (FR-HIS-012)**: the Features tree's right-click menu has Roll back to here, Roll to previous (back to where the rollback bar was before its last move), Roll forward past this and Roll to end, and right-clicking the rollback bar gives Roll to previous and Roll to end. A part saved rolled back reopens rolled back with a notice above the tree, "The part is rolled back: N features are not shown", and a Roll to end button (AT-UX-14).
- **Tree housekeeping (FR-HIS-013)**: Shift+C folds the whole Features tree (folders, Solid Bodies, the cut list and the sketches under their extrudes and revolves; the ▸ beside a feature or ←/→ unfold it again). Hovering a sketch, plane, axis, point, coordinate system, curve or body row shows an eye button that hides or shows it, and hidden items have an outlined icon, as in other CAD apps.

### Changed

- The FRS gap tables (`docs/FRS-modelling.md`) now mark the habits and features built since 1.85.0 as done, with the release that brought each.

## [1.349.0] - 2026-11-09

### Added
- Hole callouts read from the geometry (FR-DRW-022): on a model with no Hole feature (a STEP file, a cut extrude), a hole callout now counts the holes of that size entered from the same side ("4× Ø6.6 THRU"), and adds the counterbore (⌴Ø11 ↧6.4) or countersink (⌵Ø13.44 × 90°) found from the coaxial cylinders and cones. The depth is measured from the entry face to the end of the drill, without its point; THRU now means open at both ends rather than as long as the part. Hole tables list each hole without the count.

## [1.348.0] - 2026-11-09

### Added

- Sheet Metal → Normal Cut (FR-FT-120): a CAD app's Extruded Cut with Normal cut. A closed sketch is projected along its normal onto the sheet, and every panel and bend it lands on is cut square to the sheet there (radially through bends), so the flat pattern gets clean openings with no slanted walls. End condition Link to thickness (default), Blind or Through all, with Reverse direction.
- Sheet Metal → Convert to Sheet Metal (FR-FT-120): turn a solid into a sheet metal part, as a CAD app's Convert to Sheet Metal. Click the face that stays fixed, then the straight edges of it to bend along; each face across a bend edge becomes a flange as long and at the angle the solid has, with the thickness inside the solid, so the part keeps its outside size. Edges between converted faces are ripped and mitred (Rip gap). Holes and shaped ends of the converted faces carry over, in the flat pattern too. It starts a sheet metal part like a base flange.
- Corner Relief options (FR-FT-120): an Obround relief (rounded as far as it goes, keeping the clearance round the face's own corner) and Add fillet corners with a radius for rectangular reliefs; both follow into the flat pattern.
- Sheet Metal Gusset options (FR-FT-120): a different profile length on the second face, and several gussets along the bend, spaced centre to centre about the position.
- Sheet Metal → Insert Bends (FR-FT-120): turn a thin-walled solid (a shelled box, a bent section) into sheet metal, as a CAD app's Insert Bends. Click an outside face to stay fixed; its sharp edges to other flat walls become bends of the given radius, the thickness is the walls' own, and corners between walls are ripped. Holes in the walls carry over.

## [1.346.0] - 2026-11-09

### Changed

- CI runs the browser smoke test in 6 parallel shards instead of 4, balanced by measured block times, so a CI run takes about 6–7 minutes instead of about 10. The smoke test prints each block's time at the end of a run.

## [1.344.0] - 2026-11-09

### Added

- **Evaluate ▸ Mass properties**, like a CAD app's Mass Properties: a panel beside the view with mass, volume, surface area, centre of mass, the principal axes and principal moments of inertia at the centre of mass (drawn in the view as red, green and blue lines through the centre of mass), the moments and products of inertia at the centre of mass aligned with the output coordinate system (Lxx…) and at its origin (Ixx…), in kg·mm² or g·mm² (following the display unit). Products use positive notation (Lxy = ∫xy dm). It follows the selection, visibility, units and coordinate system while open; **Include hidden bodies**, **Recalculate** and **Copy to clipboard** (FR-MAT-002).
- Your own output axes: **Pick axes** and click a flat face, straight edge, circle, cylinder or point, or **Type axes…** with an origin and the X and Z directions; a part's coordinate system features and the active CSYS are listed too, and the chosen axes are drawn while the panel is open.
- Moments of inertia for every model, not only modelled parts: exact from the B-rep (OpenCASCADE) once the kernel has read the file, from the mesh until then and for STL/OBJ/3MF. Assemblies add their components with each part's own material (the density field for parts without one), like the BOM. The Mass tab and the PDF report list the principal moments and axes and the moments at the centre of mass and at the origin.

### Changed

- A mass override on a modelled part scales the moments of inertia with the mass, as a CAD app does.
- Multibody modelled parts get exact volume and centre of mass too (only single solids did).

## [1.343.0] - 2026-11-09

### Added

- **Coped cuts on structural members (FR-FT-121)**: Structural Member gets a CAD app's choice for butted ends. **Simple cut** keeps the flat end square to the face the member stops at; **Coped cut** makes the end follow the shape of the member it stops at, so a round tube meeting another gets its saddle (fish-mouth) end, ready to weld. A weld gap moves the coped end back along the member.

## [1.342.0] - 2026-11-09

### Added

- **Copy and paste features (FR-HIS-014)**: as in other CAD apps, Ctrl+C on a sketch, an extrude, a revolve or a hole in the Features tree and Ctrl+V with a flat face or a plane selected puts a copy on it (an extrude or revolve brings a copy of its sketch). Ctrl+dragging the tree row onto a face or plane does the same, and the tree's right-click menu has Copy and Paste. The paste is one undo step. References that cannot follow are listed: On edge relations become fixed points, pierce relations are removed, the sketch X axis follows the new plane, and Up to … ends go back to Blind.

## [1.341.0] - 2026-11-09

### Added
- Centrelines on cones and tori in drawings (FR-DRW-023): a cone, torus or revolved face seen from the side (a taper, a countersink, a groove, an O-ring) gets a centreline on its axis, 2 mm past its ends, like cylinders; a part with no cylinder on that axis now gets one too.

## [1.340.0] - 2026-11-09

### Added

- Sheet Metal → Sheet Metal Gusset (FR-FT-120): a stiffening rib pressed across a bend, as a CAD app's Sheet Metal Gusset (flat type). Click the bend to place it, centred or at a distance from the bend's end; the profile length runs along each face from the inside virtual sharp, and the width is the rib's outside width. The rib keeps the sheet's thickness, with the matching groove outside, and the flat pattern leaves it out. Bends with gussets can't be unfolded.

## [1.339.0] - 2026-11-09

### Added

- Angle mates are signed: a new angle mate turns about the direction its two faces make when it is made, so +30° and −30° are different positions and a negative angle can be typed.
- Assembly Undo and Redo tips name the step ("Undo: Move pin<1>", "Undo: Add Coincident2").
- The Delete key deletes the mate, component, pattern, exploded view or feature selected in the assembly tree.

### Changed

- Mate: when a new mate cannot be solved from where the parts stand, the solver tries again with the component turned about its own axes (90°, 180°, 270°), so a mate made half a turn away no longer reads as over-defined. When it still fails, the message says the parts may be too far apart; adding a mate takes down that error.
- Distance mate between flat faces: Aligned / Anti-aligned now picks the side the second face faces, and a negative distance flips the dimension.
- Move component: Enter applies a box and goes on to the next one; on the last box it closes the panel.
- Inserted components go into the view, right of its middle, instead of in a line beside the model; they are numbered by their file name, so the first insert of a file is <1>.
- Save as names the part after its file, so the title, the document tab (without the unsaved mark) and Insert component's list of open documents show that name.

### Fixed

- Save snapshots: a snapshot cut short by closing the page (an empty file) is no longer listed, so Restore no longer fails on it.
- Tree context menus near the bottom of the window open upwards and stay inside it.
- Components fixed or locked inside a closed linkage no longer show 1 DOF from round-off.
- Undo after Move edits shows the restored pose in the Move panel (typed angles of the undone pose are dropped).

## [1.338.0] - 2026-11-09

### Added

- Motion studies: **Key all** adds a key at the playhead to every track that is on, each holding what it shows there, as a CAD app's Place key does, and selects them together so they move as one. Right-clicking the ruler or an empty part of a track offers it at that time (FR-FT-122).

### Fixed

- Motion studies: a key added in the middle of a colour blend on an appearance track keeps the colour shown there instead of dropping it.

## [1.337.0] - 2026-11-09

### Changed

- Assemblies: the mate solver is much faster on big linkages. Each Jacobian column only re-evaluates the mates of the component it moves, the damped step solves the smaller of its two equivalent systems, and the degrees of freedom come from a Gram-Schmidt null space in place of a Jacobi eigen-solve. Motion study frames and constrained drags skip the degrees of freedom altogether. A 50-link hinge chain now solves in about 0.5 s instead of 8 s (exam bug 62: about 57 s per motion frame with the steam engine's link motion).

## [1.336.0] - 2026-11-09

### Added

- **Structural member alignment (FR-FT-121)**: Structural Member gets a CAD app's Alignment. Pick a straight sketch line (any 2D or 3D sketch line, construction lines too) and choose whether the profile's vertical or horizontal axis points along it: every segment turns its profile that way, square to the segment, and the rotation angle turns it on from there. Members of a 3D sketch can now all face one way instead of following world Z.
## [1.335.0] - 2026-11-09

### Added

- **Fly-out feature tree (FR-UI-003)**: while a feature, sketch or plane command is open its panel fills the Features tab (as a CAD app's property panel replaces the feature tree), and the feature tree flies out at the top left of the view, so planes, sketches and features can still be picked from it. As in CAD apps it shows folded to the part name: click the name to open it (remembered). It is see-through until the pointer is over it, and has no suppress or delete buttons, so a click in the view can't remove a feature. Starting a command brings the Features tab forward. On phones the tree stays under the panel.

## [1.334.0] - 2026-11-09

### Added
- Hole rows in drawings (FR-DRW-023): three or more end-on holes of one size evenly spaced on a line (a row, or the rows and columns of a grid) get one centreline through them, 2 mm past the end holes, and a short centre line across each hole in place of the cross. The view panel's Hole rows box turns it off.

## [1.333.0] - 2026-11-09

### Added

- Sheet Metal → Corner Relief (FR-FT-120): cuts a relief where two bends meet at a corner of one face, as a CAD app's Corner Relief for two-bend corners. Rectangular covers both bend zones with a clearance past them, Circular is centred where the bend centre lines cross, Tear is a small round at the inside corner; the size is the relief ratio × thickness or a typed value. Every corner is relieved until some are picked, by ticking them in the panel or clicking near them in the view. The relief comes off the panels and is wrapped onto the bends, so the flat pattern and its DXF show it too.

## [1.332.0] - 2026-11-09

### Added

- Motion studies: appearance keys can carry a **colour**. Tick **Colour** on a key and pick one: the component wears it from that key and blends to the next coloured key, as appearance keys do in a CAD app. Coloured keys show their colour on the timeline, and the component gets its own colour back when the track goes (FR-FT-122).

## [1.331.0] - 2026-11-09

### Added

- **From/to length fillet beads (FR-FT-121)**: Fillet Bead gets a CAD app's Bead length choice. **From/to length** welds only part of each run of edges: from the Start offset for the Length you type, or measured from the other end with Start from the other end. The weld symbol shows the length (◺ z4 50), the cut list gives the welded length, and an intermittent weld fills just that stretch.

## [1.330.0] - 2026-11-09

### Added

- Mate: Alt+click picks the face behind the one under the cursor, and again cycles through every face there, so faces hidden behind others can be mated (Select Other).
- Concentric mate: Lock rotation, which stops the second component turning about the shared axis.
- The assembly status shows the free degrees of freedom of the whole assembly ("Under defined, 1 DOF"; a linkage that moves as one counts once), and the selected component's own.
- Header below 1600 px: a ▾ button beside Fit lists the standard views that no longer fit.

### Changed

- Mate panel: after ✓ adds a mate the panel says what was added and that ✓ again closes it; the Mate button with faces picked starts a new mate instead of closing the panel.
- Assembly tree: the show/hide button is always shown (faint until hovered), so hidden components are easy to find and show.
- Motion study: Play first calculates the frames still to solve a few at a time, showing "Calculating frame k of n" and keeping the page responsive; Play or Pause again cancels. A big assembly's first Play froze the page for minutes.
## [1.329.0] - 2026-11-09

### Added

- **Preferences (FR-UI-080)**: Display ▾ → Preferences… opens one dialog for the settings that were spread over panels and menus, as a CAD app's System Options. **Modelling**: units and decimals, image quality (Coarse rebuilds faster, Fine draws smoother; the exact geometry is the same), **Verification on rebuild** (each feature's body is checked, and a feature that leaves it invalid gets a warning in the tree and What's wrong), how soon unsaved work is kept for recovery (after each change, 10 s … 5 min, or off), and the ↑/↓ and spin arrow steps for lengths and angles. **Sketch**: rotate the view to the sketch plane on opening, automatic relations, relation glyphs, model edge snapping, slot dimensions, grid and grid snap, and a legend of the sketch colours. **Mouse**: middle button pans or rotates (a CAD app), wheel zoom direction, and Mouse gestures. Defaults resets the open page; the sketch panel and quick bar toggles stay in step.

## [1.328.0] - 2026-11-09

### Added

- Sheet Metal → Unfold and Fold (FR-FT-120): Unfold flattens the picked bends (or all of them) with a clicked flat face kept in place, so ordinary features can cut across them; Fold bends them back. Cuts made across a flat bend wrap onto the bend with lengths on the neutral surface kept, cuts in the panels move with them, and forms and other added material go with their panel. Other sheet metal features wait until the bends are folded back; a Flat-Pattern after an Unfold folds back first.

## [1.327.0] - 2026-11-09

### Added
- **File menu like a CAD app (FR-UI-010)**: the blue Open file button is now **File ▾**, and drawings have the same button. It has New part / assembly / drawing, Make assembly from part, Open (Ctrl+O), Close (Ctrl+Alt+W), Close all, Save (Ctrl+S), Save as (Ctrl+Shift+S; for a STEP or mesh model it saves a copy of the file), Save all (Ctrl+Alt+S), Pack and Go, Export, Print (Ctrl+P: the drawing, or the 3D view as shown), Properties, the recent documents and Exit. Commands that don't apply are greyed out.
- **Pack and Go**: the chosen open documents in one .zip, with each assembly's parts as separate files under `parts/` if you like.
- **Recent documents**: the last 8 files you opened or saved are listed at the bottom of the File menu (numbered, so 1–8 open them from the keyboard) and open again without the file picker.

### Changed
- The New part button and its ▾ arrow are as tall as the File button, with a bigger arrow.

## [1.326.0] - 2026-11-09

### Added
- Arc slot centre marks in drawings (FR-DRW-023): an arc slot seen end-on gets a centre-line arc through its end centres, 2 mm past both ends, and a radial centre line across each rounded end.

## [1.325.0] - 2026-11-09

### Fixed

- Sketch relation glyphs sit beside their line, arc or circle (out along its normal, at the middle) instead of on it, so a click on the curve no longer picks its glyph and Delete no longer removes the relation instead of the curve.
- Fully define sketch dimensions arc and circle centres and the ends of construction lines first (a slot's centreline), then other curve points, instead of the derived tangent points of a slot's caps.
- "The sketch is already defined there: added as a reference dimension" is a passing note now, not a warning that stays until closed.
## [1.324.0] - 2026-11-09

### Added

- **Hover link between the Features tree and the view (FR-UI-061)**: point at a feature, body or cut list item in the Features tree and its faces light up see-through blue in the view; point at a face in the view and the tree marks the row of the feature that made it. It works while no command is open, as in other CAD apps.

## [1.323.0] - 2026-11-09

### Added

- Motion studies: a motor's panel now plots its **Displacement**, **Velocity** or **Acceleration** over the study, with the playhead, like a CAD app's motor graph. It works for every profile, so you can check a data point or segments motor for jumps before you play it (FR-FT-122).

## [1.322.0] - 2026-11-09

### Added

- **End cap thickness ratio (FR-FT-121)**: Weldments → End Cap → Offset has a CAD app's Use thickness ratio: the inset is a multiple of the capped member's wall thickness (0.5 on an SHS 40×40×3 = 1.5 mm in from the edges), so caps on tubes of different walls follow them. On a solid section the wall is taken as 2 × area / perimeter (a flat bar's or a channel leg's thickness); Internal caps keep their clearance.

## [1.321.0] - 2026-11-09

### Added

- **Forming tools (FR-FT-120)**: Sheet Metal → Forming Tool presses a library form into a flat face of the sheet, like dropping a CAD app forming tool on a face: a **Dimple** (round, with drafted walls), an **Embossed rib** (a long rounded rib), a **Louver** (a hood open on one side) or an **Extruded hole** (a hole with a collar). Click the face to place a tool, and click again for more; the positions can also be typed. The form keeps the sheet's thickness and stands out of the picked face, or the other one with Reverse direction. The flat pattern leaves forms out, as a CAD app does: their outlines go on a FORM_TOOL layer in the DXF, and an extruded hole leaves its pre-pierce hole.

## [1.320.0] - 2026-11-09

### Added
- Slot centre marks in drawings (FR-DRW-023): a straight slot seen end-on gets a centreline along it, 2 mm past both ends, and a centre line across each rounded end.

### Fixed
- The rounded ends of a slot were marked as full circles, because their arcs on the top and bottom faces added up to 360°.

## [1.319.0] - 2026-11-09

### Added

- **Measured values into input boxes (FR-MEA-002)**: drag a length, diameter, radius or angle from the measurement card onto a box in a feature panel or any other number box, and it goes in as if typed. A box that already shows the value's unit gets the bare number; another gets number and unit (say 1.5 in in a millimetre box), which the box reads as an expression. Clicking a value still copies it.

## [1.318.0] - 2026-11-09

### Added

- Motion studies: a **Motion segments** motor profile, like a CAD app's segments motor. Each row is a segment with its end time, end value and shape (linear, cubic, quintic, harmonic or cycloid), and each segment starts where the last one ended, so a cam-like rise, dwell and return takes three rows (FR-FT-122).

## [1.317.0] - 2026-11-09

### Fixed

- A reference dimension in a sketch follows the geometry: the property panel, equations and drawings showed the value from when it was placed after a driving dimension changed the sketch.
- Midpoint (and other relations between a point and a curve) moves the point, not the curve: a free point given a Midpoint on a line goes to its middle instead of the line and everything on it shifting towards the point.
- Smart Dimension in a sketch takes a model edge clicked at its middle as the edge (it made a midpoint there), so a plate's edges can be dimensioned with one click each.
- The sketch status line at the top of the view no longer swallows clicks on the geometry under it.
- Dragging a mated component that can only turn about an axis (a wheel on a shaft) turns it about that axis; it used to stay put. A drag that leaves every component where it was adds no undo step and doesn't mark the assembly modified.
## [1.316.0] - 2026-11-09

### Added

- **Mouse gestures (FR-UI-024)**: turn them on in Display ▾ → Mouse gestures…, then press the right button in a part or a sketch, drag in a direction and release to run that direction's command. A radial guide around the press point shows the 4 (or 8) commands and lights the one you point at. By default a part offers Top, Right, Front and Normal to (8 directions add Isometric, Sketch, Extrude and Zoom to fit), and a sketch offers Line, Circle, Dimension and Rectangle (plus Arc, Trim, Fillet and Normal to). Every direction's command can be changed. A right-click without a drag still opens the menu, Esc cancels a gesture, and panning moves to the middle button (Ctrl+middle in a sketch) while gestures are on.

## [1.315.0] - 2026-11-09

### Added

- **Unequal leg fillet beads (FR-FT-121).** Fillet Bead gets a CAD app's **Equal leg lengths** box: untick it to give the bead a **Leg on set 1** and a **Leg on set 2** of their own, for a fillet weld that runs further up a tube than along the plate, say. The weld symbol shows both legs (◺ z6×8), and the cut list groups such welds by both legs.

## [1.314.0] - 2026-11-09

### Added

- **Vent (FR-FT-120)**: Sheet Metal → Vent cuts ventilation openings through a flat face of the sheet from one sketch on it, like a CAD app's Vent. The largest closed loop is the boundary; lines that end on it are ribs and circles inside it are spars, both kept as material of the width you set (Rib width, Spar width). The openings show in the flattened part and its DXF like any other cut.

## [1.313.0] - 2026-11-09

### Added
- Bolt circles in drawings (FR-DRW-023): holes of one size evenly spaced on a circle (a full or partial circular pattern, or the corners of a square) get a centre-line circle, or an arc over the holes, with a radial mark on each hole and a cross on the pattern centre, in place of separate crosses. Bolt circles in the view panel turns them off.

## [1.312.0] - 2026-11-09

### Added

- Motion studies: a **Data points** motor chooses how its rows are joined, like a CAD app: **Linear** (as before), **Cubic spline** (a smooth curve through every row) or **Akima** (smooth too, but it keeps flat runs flat next to a step instead of overshooting) (FR-FT-122).

## [1.311.0] - 2026-11-09

### Fixed

- Return to assembly after Open part froze the 3D view when a part feature was still selected: the part's drag-arrow hook ran on every frame without its document and threw. A failing frame hook can no longer stop the view from drawing.
- Centrepoint arc slot: an end click on an existing sketch point now uses that point (it made a new point 0.0004 mm away with no relation).
- Esc in a sketch with nothing left to clear no longer offers to discard a changed sketch (a stray Esc then Enter lost the work); it says how to keep or discard the changes. An unchanged sketch still closes on Esc.
- The sketch origin can be selected with a click (for Midpoint, Coincident or a dimension to it); a drag from it still box-selects.

## [1.310.0] - 2026-11-09

### Added

- **Sketch toggles on the quick access bar (FR-UI-055)**: while sketching, the quick access bar has Grid, Snap to grid and Inferences (automatic relations) buttons next to Quick snaps, so they can be switched without opening the sketch panel. They stay in step with the panel's check boxes and are remembered; turning Snap to grid on also shows the grid.

## [1.309.0] - 2026-11-09

### Added

- **More weldment profiles (FR-FT-121).** The Structural Member library adds UPE parallel flange channels (EN 10365, 80 to 300), HEM heavy H-beams (EN 10365, 100 to 300) and IPN tapered flange I-beams (DIN 1025-1, 80 to 300, 14 % flange slope); cut list items are named UPE, HEM and IPN.

## [1.308.0] - 2026-11-09

### Added

- **Dimensions on section cut faces** (FR-DRW-021): in a section view (straight, offset, half or broken-out, and details of them) Smart dimension, hole callouts, notes and the other annotations can pick the edges of the hatched cut faces, such as the two walls of a cut hole. Each cut edge is named after the model face the plane cuts through, so its dimension follows the part after a rebuild.

## [1.307.0] - 2026-11-09

### Added

- **Cross Break (FR-FT-120)**: Sheet Metal → Cross Break marks flat faces of the sheet with two crossed lines from corner to corner, the shallow stiffening break used on large panels, like a CAD app's Cross-Break. Click the top or bottom faces, set the break radius and angle, and Reverse direction to raise it the other way. The lines are drawn on the model and on the flattened part, and the flat pattern DXF gets them on a CROSS_BREAK layer; the solid itself stays flat, as in other CAD apps.

## [1.306.0] - 2026-11-09

### Added

- Motion studies: motors get a CAD app's **Expression** profile. The angle (degrees) or distance (mm) is typed as a formula in `t`, the seconds after the motor start, such as `30*sin(2*pi*t)` (sin and cos take radians). Text that doesn't give a number is refused with the reason (FR-FT-122).

## [1.305.0] - 2026-11-09

### Added

- **Merge miter trimmed bodies (FR-FT-121).** Structural Member adds **Merge miter trimmed bodies**, as in other CAD apps: the members at each mitred corner are fused into one body, so a welded frame of four mitred tubes is one body, listed once in the cut list with the lengths of its segments added up. With a weld gap the mitred ends don't touch and stay separate bodies. The box shows when a corner of the member is mitred.
## [1.304.0] - 2026-11-09

### Added

- **Quick previews of drawing views** (FR-DRW-016): views of a big model (80 edges or more, or once an exact view took longer than 0.4 s) first show a paler preview from OCCT's polygonal hidden-line removal, then the exact lines replace it. On the CAx-IF test parts the preview comes in about 14 times sooner than the exact view (0.1–0.3 s instead of 1.8–4 s). Dimensions, picking and exports always use the exact lines.

## [1.303.0] - 2026-11-09

### Added

- **Sketch grid and Snap to grid (FR-SK-041)**: the sketch panel's new Grid section shows a grid on the sketch plane (every fifth line and the lines through the origin stronger) and can snap points to it. The spacing follows the zoom in 1-2-5 steps unless you type one. With Snap to grid on, a point that snaps to nothing else (no end point, curve or inference) goes to the nearest grid node; a horizontal or vertical inference keeps its line and snaps the other coordinate; hold Ctrl to place freely. Both are off by default and remembered.
- **Alignment inference (FR-SK-042)**: while drawing, a point whose x or y comes within a few pixels of a sketch point's that the cursor passed over (a CAD app's woken points, the last four) lines up with it exactly, shown by a dotted line from that point, as in other CAD apps. No relation is added. It follows the Horizontal/vertical snap preference, and Ctrl turns it off with the other inferences.

## [1.302.0] - 2026-11-09

### Added

- **Lofted Bend (FR-FT-120)**: Sheet Metal → Lofted Bend joins two open profiles of lines and arcs, each sketched on its own plane, with a sheet of thickness, like a CAD app's Lofted-Bend with the Bent method. The sheet is made of flat facets with sharp folds between them (Facets per arc sets how finely arcs are split), so it unfolds exactly: Flatten and the flat pattern DXF show the developed outline with every fold as a bend line (up or down), and drawings get the flat pattern view and bend table. Facets lying in one plane stay one face. Typical uses are transitions such as square-to-round ducts and hoppers.

## [1.300.0] - 2026-11-09

### Added

- **Exclude from cut list (FR-FT-121).** Each item in the weldment Cut List dialog has an Exclude box, as in other CAD apps: an excluded item stays in the list, struck through, but gets no item number, adds nothing to the total mass and is left out of the CSV. The Cut list folder in the Features tree marks it as excluded.

## [1.298.0] - 2026-11-09

### Added

- **Fully define sketch (FR-SK-045)**: a Fully define sketch button beside an under-defined sketch's status in the sketch panel, and the same item in the right-click menu on empty space. It adds horizontal/vertical relations to lines within 1° of level or plumb, diameters to circles, radii to arcs, then horizontal and vertical dimensions from the origin to the points, keeping only what removes freedom, until the sketch is fully defined. One undo takes it all back.

## [1.297.0] - 2026-11-09

### Added

- **Centre of mass on drawings**: tick Centre of mass in a view's panel to mark the model's centre of mass with the quartered circle symbol, as a CAD app's Center of Mass model item does. It follows the model when it changes, and Dimension picks it like a corner, so you can dimension from the centre of mass to an edge or another point. The symbol prints and exports with the sheet.
## [1.296.0] - 2026-11-09

### Added

- **Swept Flange (FR-FT-120)**: Sheet Metal → Swept Flange runs a sketched profile of lines and tangent arcs along the clicked edges of the sheet, like a CAD app's Swept Flange. Each arc becomes a bend of its own radius (the profile is the outside of the first bend, so an arc on the outside of a bend gives an inner radius of the arc minus the thickness), sharp corners use the bend radius, and flanges on edges meeting at a corner are mitred as in Miter Flange. The flat pattern unrolls every bend.

## [1.295.0] - 2026-11-09

### Added

- **Cut list item material (FR-FT-121).** Each item in the weldment Cut List dialog can have its own material, as in other CAD apps: its mass, the total and the CSV (new Material column) follow that material's density. Items left on Part material use the part's material, as before.

## [1.290.0] - 2026-11-09

### Added

- **Quick snaps (FR-SK-046)**: while drawing in a sketch, pick one snap type for the next point only: End point, Midpoint, Centre point, Quadrant point, Intersection, Tangent, Perpendicular, Parallel, Nearest or Horizontal/vertical. Pick it from the Quick snaps button in the quick access bar or from the right-click menu (Quick snaps ▸). Only that snap works, in a wider radius, and it keeps its relation: a midpoint or crossing gets a midpoint or intersection relation, and a tangent or perpendicular line gets that relation to the curve. The quick snap clears once the point is placed; Esc clears it sooner.
- **Snap preferences**: the sketch panel's Snaps section turns each snap type on or off for automatic snapping, and the choice is remembered. Midpoints, quadrants and intersections can now snap automatically too; they start off.

## [1.286.0] - 2026-11-09

### Added

- Motion studies: **⧉** next to New duplicates the shown study with all its tracks, keys and results, so a variant can be tried without losing the original (a CAD app: Duplicate on the study tab) (FR-FT-122).

## [1.284.0] - 2026-11-09

### Added

- **Bend table on flat pattern drawing views (FR-FT-120)**: Annotate ▾ → Bend table, click a flat pattern view and place the table. The bend lines get tags A, B, … (top to bottom, then left to right) in place of their notes, and the table lists each bend's direction, angle and inner radius, like a CAD app's Bend Table. The table follows the model and the interface language.

## [1.282.0] - 2026-11-09

### Added

- **Dragging a dimension (FR-SK-067)**: a selected driving dimension in a sketch shows a round handle at its moving end. Dragging it changes the value in steps that suit the zoom (Shift: ten times finer), with a ruler of snap ticks along the drag, and the sketch follows as it solves. Releasing is one undo step; Esc during the drag puts the value back. Dimensions given by an equation have no handle.
- **Dimension placement lock (FR-SK-068)**: while placing a dimension, a right-click locks the type it shows (horizontal, vertical or aligned), so the text can be placed anywhere; the preview label turns solid with a lock, and another right-click frees it. Esc still cancels only the placement.

## [1.279.0] - 2026-11-09

### Added

- **Trim/Extend planar trim (FR-FT-121).** Trimming a member against another body now offers a CAD app's **Planar trim** next to **Body trim**: the member gets a flat end square to its axis where it first meets the body, instead of an end shaped like the body. Weld gap works with it too.

## [1.276.0] - 2026-11-09

### Added

- **Sketch on the drawing sheet**: Line, Rectangle, Circle and Polyline on the Annotation tab (and in Annotate ▾) draw on the sheet itself, as a CAD app lets you sketch in a drawing. Clicks snap to the model's corners and circle centres in a view, and run horizontal or vertical when close to it; a polyline ends with Enter or closes on its first point. Select an entity to give it an ISO 128 line type (thin, visible, centre, hidden or phantom) or type its length, width and height, or diameter. Entities export to PDF, SVG and DXF on the layer of their line type.
## [1.275.0] - 2026-11-09

### Added

- **Sketch context menu (FR-SK-045)**: a right-click without moving in a sketch opens a menu with Select chain, Construction geometry on/off, the relations that fit the selection, Merge points, Delete, Zoom to selection, Exit sketch and Discard. An item under the cursor that isn't selected becomes the selection first. While drawing, the menu cancels the shape or ends a spline; with the line tool a right-click ends the chain at once, like a double-click.
- Zoom to selection (the view navigation key) frames the selected sketch items while sketching.

## [1.274.0] - 2026-11-09

### Added

- Motion studies: two more motor profiles, as in other CAD apps. **Distance** turns or moves the mate by a set angle or distance between the motor's start and end, starting and stopping smoothly. **Data points** follows rows of time after the motor start and value, typed or pasted from a spreadsheet, in straight lines between them (the motor ends at the last row) (FR-FT-122).

## [1.271.0] - 2026-11-09

### Added

- **Cuts across bends in the flat pattern (FR-FT-120)**: a cut made by an ordinary feature that crosses a bend now shows in the flat pattern and its DXF. The part of the cut inside the bend is unrolled from the bend's neutral surface, so it keeps its true length across the bend strip; before, only the cut's parts on flat faces appeared.

## [1.269.0] - 2026-11-09

### Added

- Motion studies: **SVG** next to CSV in a trace, mate value or proximity result saves its plot as a stand-alone SVG image (titled with the study and the plotted quantity, no playhead line) (FR-FT-122).

## [1.268.0] - 2026-11-09

### Added

- **Trim/Extend weld gap (FR-FT-121).** Trim/Extend gets a CAD app's **Weld gap**: the trimmed members stop that far short of the face, plane or body they are trimmed to. With End butt the stopping member ends short of the other's side, and an End miter splits the gap between the two ends.

## [1.266.0] - 2026-11-08

### Added

- **Drag to merge (FR-SK-043)**: dragging a sketch point onto another point or the origin joins them with a coincident relation, and onto a curve adds On curve; the glyph by the cursor shows which while you hover the target. Hold Ctrl while releasing to drop the point without a relation.
- **Copy by drag (FR-SK-044)**: Ctrl+drag of selected sketch entities makes copies. Relations and dimensions among the copied entities are copied too; relations to the rest of the sketch are not. A Ctrl+click without moving still deselects.
- **Cursor position while sketching (FR-SK-047)**: the status bar shows the cursor's x, y in sketch coordinates and document units next to the sketch status.

## [1.263.0] - 2026-11-09

### Added

- **Datum targets on drawings (ISO 5459, FR-DRW-023)**: Annotate ▾ Datum target (also on the Annotation tab) marks where a part rests on a datum. Click a point on an edge, then place the frame circle: the lower half shows the target label (A1, A2… after the last datum letter), the upper half the area size. In the panel the target can be a point (a cross), a line (a cross on a phantom line of the length you type) or a hatched area of the diameter you type. The target follows the model like the other annotations and is framed in orange when its edge is gone.
## [1.259.0] - 2026-11-08

### Added

- **Miter flange (FR-FT-120)**: Sheet Metal → **Miter Flange** runs an open profile of lines, sketched on a plane square to an edge and starting at it, along the edges clicked in the view. Each line of the profile becomes a bend and a flat flange, with lengths to the virtual sharps on the profile's side, and flanges on edges that meet at a corner of the face are mitred at every level with the corner gap between them, as in other CAD apps. The flat pattern unfolds them like any other flange.

## [1.256.0] - 2026-11-08

### Added

- Motion studies: **Images** saves every frame of the study at its frame rate as numbered PNG images (up to 1920 px wide) in a ZIP, like a CAD app's Save Animation as a series of images, for editing in a video program (FR-FT-122).

## [1.253.0] - 2026-11-08

### Added

- **Trim/Extend to a plane (FR-FT-121).** With *Face or plane*, the Trimming boundary's new **Plane** list takes Top, Front, Right or any reference plane above the feature, so members can be cut at, or lengthened up to, a plane that isn't a face of the model, as in other CAD apps. Picking a face again goes back to the face.

## [1.252.0] - 2026-11-08

### Added

- Motion studies: a Proximity result is drawn in the view as a dashed line between the two components' nearest points, moving with the playhead (FR-FT-122).

## [1.251.0] - 2026-11-08

### Added

- **Automatic relations while drawing (FR-SK-052)**: besides horizontal and vertical, a line now snaps perpendicular to the line the chain came from, tangent to the arc it came from, and parallel or perpendicular to a line hovered on the way, and keeps that relation. A glyph by the cursor shows the relation the next click adds (also coincident and on curve). Hold Ctrl to place a point with no snapping or relations, as in other CAD apps; **Automatic relations** in the sketch panel turns them off.
- **Relation glyphs (FR-SK-053)**: hovering a relation glyph lights up the entities it ties, and **Show relations** in the sketch panel hides the glyphs (a relation selected in the list still shows its own).

## [1.250.0] - 2026-11-08

### Added

- **Flat pattern views in drawings (FR-FT-120)**: a sheet metal part's drawing now offers a Flat pattern tile in the View palette, and Flat pattern in a model view's Configuration list. The view shows the unfolded part, with each bend line drawn as a centre line and a bend note along it ("UP 90° R2", in the sheet's language), as a CAD app does. Either can be turned off in the view's properties.

## [1.248.0] - 2026-11-08

### Added

- Weld symbols on drawings (ISO 2553 system A, FR-DRW-023, a CAD app's Weld Symbol): Annotation → **Weld symbol** points an arrow at the joint you click (or stands alone) and draws the reference line. The panel sets the arrow-side and other-side welds (fillet, square butt, single V, single bevel, plug, spot) with their size and length, all around, field weld and a tail note; a weld on the other side alone adds the dashed identification line, and a symmetric weld sits across the line. The symbols are drawn from lines, so PDF, SVG and DXF show them the same, and the symbol follows the model like the other annotations.

## [1.247.0] - 2026-11-08

### Added

- **More weldment profiles (FR-FT-121).** Structural Member's library adds EN 10056-1 unequal angles (30x20x3 to 150x100x10, standing on the short leg), EN 10365 HEB beams (100 to 300) and square bars (8 to 60 mm), named L, HEB and SQ in the cut list.
## [1.245.0] - 2026-11-08

### Added

- Motion studies: **Proximity** (in Add track…) plots the smallest distance between two components over the study, or how fast it changes, like a CAD app's proximity sensor. Pick the two components in its panel; the values save as CSV, and Alert below/above with Stop playback work on it as on the other results (FR-FT-122).

## [1.241.0] - 2026-11-08

### Fixed

- **Offline start picks up new versions behind a CDN.** The page registers its service worker as `sw.js?v=<version>` and asks the browser to skip its HTTP cache for it. aerocat.tech's Cloudflare kept `sw.js` for a day, so visitors got the worker of an older release (1.169.0 while 1.219.0 was deployed), which precached that release's files. Every release now has its own worker URL.

## [1.240.0] - 2026-11-08

### Added

- **Linked sketch offsets (FR-SK-034)**: Offset entities now works as in other CAD apps. By default the copy keeps offset relations to its source and gets one distance dimension, so editing that dimension or moving the source moves the copy with it (turn off **Follow the source** for a static copy, as before). **Both sides** offsets to both sides at once, and for an open chain **Cap ends** closes the two copies with arcs about the source ends or with straight lines. Offsets of arcs and circles are dimensioned as the gap between the concentric curves. The relation glyph is ⇉.

## [1.239.0] - 2026-11-08

### Added

- Motion studies: the Interference panel has a **Stop playback** box. With it ticked, playing pauses at the frame where an interference from the last check starts, as a CAD app's interference sensor does (FR-FT-122).

## [1.237.0] - 2026-11-08

### Fixed

- Drawing dimensions: one click on an end-on circle made of several arcs (a revolved part's rim) gave a radius such as R15. The fullest edge now wins, so it gives Ø30.
- Drawing dimensions: a circle smaller than the snap distance (a Ø5 rod at 1:1, a Ø12 bore at 1:2) could not be picked, because its centre point or a nearby line end always won. A circle right under the cursor now beats a point that is not, and a first pick on a circle takes the circle even where another edge ends on it (a cross hole's curve on a shaft).
- Text widths on drawings follow the embedded DejaVu Sans. Fit deviations (Ø12H7 +0.018/0) no longer overlap the dimension text or each other, and long title block values shrink to fit their cell or, in the big cells, break into two lines instead of running past the frame.

## [1.236.0] - 2026-11-08

### Added

- **Closed Corner for sheet metal (FR-FT-120)**: a new Closed Corner command on the Sheet Metal tab closes the open corner between two flanges made separately, like a CAD app's Closed Corner. Click a flange's end face and choose Overlap (it runs over the other flange's end) or Underlap (it stops at the other flange, a gap short of it). The other flange's end moves to meet it, and the flat pattern follows.

## [1.234.0] - 2026-11-08

### Added

- **Pierce relation (FR-SK-051)**: select one sketch point and the relations list offers Pierce, as in other CAD apps. Click a model edge that crosses the sketch plane and the point moves to where the edge pierces the plane, then stays there: when the model changes, the point follows the edge. Straight edges count as infinite lines and arcs as whole circles; when an edge crosses the plane more than once, the point takes the crossing nearest to it. If the edge later disappears or no longer reaches the plane, the relation is marked dangling and can be re-attached to another edge. The relation glyph is ⊕.

## [1.233.0] - 2026-11-08

### Changed

- **Embossed text and other many-region extrudes build several times faster.** The regions of one sketch are now joined in a single boolean operation instead of one after another, and a boss that only stands on the body (its sketch plane is the body's outer face, as with a nameplate's lettering) is glued on without intersecting the faces that lie on each other. The Leuenberger nameplate (a 25-letter emboss, 441 faces) builds in 2.8 s instead of 16 s, with the same faces, names, volume and area. A boss that reaches into the body still takes the full boolean.

## [1.232.0] - 2026-11-08

### Changed

- **Assemblies build on all CPU cores (FR-ARC-016).** WebAssembly runs one thread per instance, so the geometry kernel used to build an assembly's parts one after another on a single core. Opening an assembly now also starts up to 3 helper kernel workers (2 on a 4- or 8-thread CPU; more made builds slower, since every kernel instance competes for the CPU while it starts) that build the distinct parts at the same time, biggest first, while the assembly's own worker takes its share. A helper sends the exact body back as BREP with its named faces, plus its analysed mesh, so measurements, mates, interference and STEP export work as before. Only parts the assembly does not hold yet go to the helpers; editing one part still rebuilds just that part. On a 4-core machine the 23-part Leuenberger valve stage builds its parts in 4.7 s instead of 10.3 s; on a 4-core/8-thread i7 the 34-part engine builds in about 18 s instead of 32 s (one part, the nameplate with its embossed text, takes 15 s of that by itself). Helpers stop after 30 s idle to give their memory back. `?workers=N` sets the number of helpers and `?workers=0` turns it off.

## [1.231.0] - 2026-11-08

### Added

- Motion studies: trace paths and mate value results work as **sensors**, like a CAD app's motion study sensors. Set **Alert below** and/or **Alert above** on the plotted quantity: the out-of-range times show as orange bands in the result's timeline row and the readout says Out of range; with **Stop playback** ticked, playing stops at the frame where the value goes out of range (FR-FT-122).

## [1.229.0] - 2026-11-08

### Fixed

- The 3D view no longer stays blank after the graphics card resets (a lost WebGL context, which can happen while switching between heavy document tabs). The view and the view cube draw again as soon as the browser gives the context back, with the lighting rebuilt; if it does not come back, a message says to save and reload instead of leaving an empty view with only the X/Y/Z labels.
- A part opened after a STEP file in another tab no longer shows that STEP file's header (protocol, author, CAD system) in Properties.

## [1.226.0] - 2026-11-08

### Added

- Motion studies: explode steps can run **one after another**, as a CAD app's animation wizard does. With several steps in the exploded view the Explode wizard moves them in turn (Collapse brings them back in reverse); the **Step by step** box on an explode key turns it on or off for that track (FR-FT-122).

## [1.219.0] - 2026-11-08

### Changed

- **✓ and ✕ are always in reach.** The title row of every property panel (features, sheet metal, weldments, surfaces, assembly commands) stays pinned at the top while the panel scrolls, so accepting no longer needs a scroll back up. The sketch panel, sketch pattern/move/rotate/scale, Sketch plane and Part properties moved their OK/Cancel (and Exit sketch) from the bottom into that row.
- Confirmation corner (FR-UI-021): the ✓/✕ in the view now sit at the top right, beside the view cube, as in other CAD apps, and assembly commands (Mate, Explode, patterns, Toolbox, Interference, assembly features) get one too. In a sketch pattern the corner applies the pattern instead of leaving the sketch.

## [1.215.0] - 2026-11-08

### Added

- **Spline tangent and Equal curvature (FR-SK-050, FR-SK-051)**: select a spline and a line, arc or another spline that meet at an end, and the relations list offers Tangent and Equal curvature, as in other CAD apps. Tangent turns the spline's end along the other curve; Equal curvature also matches the bend on both sides of the joint (a smooth G2 blend), which suits style splines and conics. Ends joined by a coincident relation count as meeting. The relation glyph is κ.
- **Sketch orientation (FR-SK-002)**: Edit sketch plane has an X axis box. Click it, then click a straight model edge, and the sketch turns so its X axis runs along that edge (projected onto the plane); Reverse X axis turns it round, and Use the plane direction goes back. If the edge later disappears or ends up square to the plane, the sketch keeps the plane's own direction and shows a warning.

## [1.211.0] - 2026-11-08

### Added

- Centrelines and centre marks put in by hand on drawings (FR-DRW-023, a CAD app's Centerline and Center Mark). Annotation → **Centerline** takes two parallel edges (the line halfway between them, over the length of both) or two points such as hole centres; **Center mark** puts a cross on a circle or an arc seen end-on, so rounded corners and slot ends can be marked too (the automatic marks cover full circles only). Both follow the model when it changes, are drawn on the CENTER layer in every export, and can be selected on their lines to change how far they run past the geometry.

## [1.208.0] - 2026-11-08

### Added

- Drawings of an assembly: a model view can show **one component alone** (view panel → Components), so part details go on the assembly's own drawing. Its projected and section views follow, and its centre marks, smart dimensions and hole callouts use only that component's edges.

### Fixed

- Switching a drawing between first and third angle projection left the views where they were, so the view under the front view silently became a bottom view. Each projected view now stays the same view and moves across its parent, and a projected view dragged across its parent stops on its own side (as in other CAD apps).

## [1.206.0] - 2026-11-08

### Added

- **Break Corner for sheet metal (FR-FT-120)**: a new Break Corner command on the Sheet Metal tab chamfers or rounds outside corners of the sheet through its thickness, like a CAD app's Break-Corner/Corner-Trim. Click the short edges across the thickness at the corners, pick Chamfer (distance) or Fillet (radius), and the corner is cut in the face's outline, so the flat pattern and its DXF show it too. A flange can then go on the new chamfer edge.

## [1.205.0] - 2026-11-08

### Added

- Motion studies: **Interference** check, as a CAD app's Results → Interference Detection. It poses every frame of the study and lists the pairs of components that enter one another with the times (click a time to go there), marks those times in red on the ruler and saves the list as CSV. Pairs that already touch at the start, such as a pin in its hole, are left out unless **Treat coincidence as interference** is ticked (FR-FT-122).

## [1.202.0] - 2026-11-08

### Added

- Revision clouds on drawing sheets (Annotation → **Revision cloud**): click the corners of the changed area, then the first corner again or Enter. The cloud takes the last revision letter from the revision table (shown in a triangle), its arc size and letter can be changed in the panel, and it is picked on its outline only, so views inside it stay draggable. It goes into every export like the rest of the sheet.

## [1.200.0] - 2026-11-08

### Added

- Drawing model views of a part with configurations can show another configuration (FR-DRW-010): pick it under **Configuration** in the view panel. Projected, section and detail views made from that view follow it, and dimensions on them measure that configuration.

## [1.199.0] - 2026-11-08

### Added

- Motion studies: **Mate value** results (Add track… → Mate value), as a CAD app's Results → Plot of a mate. The distance or the angle between a mate's two faces is plotted over the study, or how fast it changes; the angle keeps counting past full turns, so a crank's angle reads 360, 720 and so on. The values save as CSV (FR-FT-122).

## [1.197.0] - 2026-11-08

### Added

- Drawing notes can link to sheet properties (FR-DRW-023): `$PRP:"Material"` (also `$PRPSHEET:`) shows the title block's value, so the note follows the model and the sheet. The Note panel's **Link to property** list inserts one. Unknown names stay as typed.

## [1.196.0] - 2026-11-08

### Fixed

- **↑ and ↓ did nothing in the Top and Bottom views.** Tilting the view from Top or Bottom (to look down a hole, say) silently did nothing, because the tilt axis was taken from the world's up direction, which has no sideways part when looking straight down. They now tilt about the screen's horizontal axis. Turning up from Front also went over the top and back; it now stops at the top, as intended.

## [1.194.0] - 2026-11-08

### Added

- **Mitred edge flange corners (FR-FT-120)**: when an edge flange is put on edges that meet at a corner of the same face, the flanges now run on past the corner and are mitred where they meet, like a CAD app. A new Corner gap setting, 0.1 mm by default, sets the gap left between them. It works for every flange position and shows in the flat pattern.

## [1.191.0] - 2026-11-08

### Added

- Motion studies: a trace path can be traced **Relative to** another component, as in a CAD app's Trace Path. The path is then the one seen from that component (the shape a cam or slot would need), drawn moving with it, and its plots and CSV are in that component's coordinates (FR-FT-122).

## [1.190.0] - 2026-11-08

### Added

- **DXF 2000 and single-sheet PDF (FR-DRW-030).** Export ▾ DXF 2000 (this sheet) writes an AutoCAD 2000 (AC1015) file in millimetres with the same layers and line types as the R12 export, polylines as LWPOLYLINE and Cyrillic text as Unicode escapes, for programs that no longer read R12. Export ▾ PDF (this sheet) writes only the sheet you are on.

## [1.189.0] - 2026-11-08

### Fixed

- **Move component lost the turn about X at ±90° about Y.** Typing About X, then About Y = 90 or -90, then About Z rebuilt the placement without the X turn: after each box the panel read the angles back from the placement, and at ±90° about Y that reading folds the X turn into Z and shows X as 0. The panel now keeps the angles you typed while they still give the component's rotation.

## [1.187.0] - 2026-11-08

### Added

- Motion studies: trace path results plot more, as a CAD app's Results → Plot. Besides the distance, speed and X/Y/Z of the picked point, the plot shows its **Acceleration** and the component's **angle** (how far it has turned since the start, counted on past a full turn, about the axis it turns most about) and **angular speed**. The CSV gains acceleration and angle columns (FR-FT-122).

## [1.184.0] - 2026-11-08

### Added

- **Gusset offset and thickness side (FR-FT-121).** Gusset's location gets an **Offset** (in from the start or end, or from the middle towards the end) and, at a start or end location, the thickness goes on the **Inner side**, **Both sides** or the **Outer side**, as in other CAD apps.

## [1.183.0] - 2026-11-08

### Added

- **Detail view by profile (FR-DRW-013).** Detail ▾ Profile frames a detail view by corners you click on a view (click the first corner again or press Enter to close it) instead of a circle, as a CAD app's profile detail. The view's lines, hatching and shading are trimmed to the profile, the profile is drawn on the parent with the letter at its top-right corner and around the detail view, and picks inside it work as in a circle detail. Detail ▾ Circle is the circle detail as before.

## [1.181.0] - 2026-11-08

### Added

- **Fit deviations from ISO 286 (FR-DRW-021).** A drawing dimension with a Fit tolerance (H7, g6, js6, K7, P7, s6 and so on) can show the code, its deviations from the ISO 286 tables or both, as a CAD app does ("Ø16H7 +0.018/0"). The panel lists the limits the code gives at that size; letters D to S (d to s for shafts), grades IT3 to IT14, sizes up to 500 mm. A hole/shaft pair such as H7/g6 shows its code.

## [1.180.0] - 2026-11-08

### Added

- **Edge flange length arrow (FR-FT-120)**: an edge flange shows a drag arrow on the tip of its flange, like a CAD app's handle. Dragging it changes the flange length with a live preview, and clicking its label lets you type the length. It also works on a flange selected in the Features tree, which applies the change on release. While the flat pattern shows, the arrow is hidden.

## [1.178.0] - 2026-11-08

### Added

- **Aligned section (FR-DRW-012).** Section ▾ Aligned section takes the end of the first leg, the centre and the end of the second leg on a view. The material on the second leg's side is turned about the centre into the first leg's plane before the cut, so spokes and holes on a bolt circle show at their true distance from the centre, as in other CAD apps. The cutting line shows both legs with arrows at each end, and each component keeps its own hatching.

## [1.177.0] - 2026-11-08

### Added

- **End cap thickness direction (FR-FT-121).** End Cap chooses **Outward** (the plate past the end), **Inward** (the overall length stays: the member is cut back by the plate's thickness, its new end face keeps its name) or **Internal** (the plate fits inside a tube's inner outline with a clearance, flush with the end), as in other CAD apps. The thickness arrow follows the plate.

## [1.176.0] - 2026-11-08

### Added

- **End cap corner fillets (FR-FT-121).** End Cap's corner treatment can round the plate's corners (Fillet, with a radius) as well as chamfer them, as in other CAD apps.

### Fixed

- End cap corner treatment only touches sharp corners: on a tube with a rounded outline it no longer chamfers the seams where the flat sides meet the round corners.

## [1.175.0] - 2026-11-08

### Added

- Motion studies: trace paths, as a CAD app's Results → Trace Path. **Add track… → Trace path…** asks for a click on a moving component; the path of that point over the study is drawn in the view with a marker that follows the playhead. Its row (show/hide, delete) opens a panel that plots the distance from the start, the speed or X/Y/Z against time with the playhead on the plot, shows the position and speed at the playhead and the path length, and saves the points as CSV (time, X, Y, Z, speed) (FR-FT-122).

## [1.174.0] - 2026-11-08

### Fixed

More from modelling the Leuenberger steam engine through the UI:

- Faces the mesh fit misread (a short boss taken for a sphere, a hole cut by a cross hole taken as "other") take the exact cylinder from the B-rep, so they can be measured as cylinders and picked for Concentric mates.
- View keys (arrows, Ctrl+arrows, Z) pressed while a standard view is still turning the camera start from where that move ends, not from the half-way camera.

## [1.173.0] - 2026-11-08

### Added

- **Merge arc segment bodies (FR-FT-121).** Structural Member adds **Merge arc segment bodies**, as in other CAD apps: an arc of the path and the segments that run on tangent from it become one bent body, listed once in the cut list with its whole length along the centreline.

## [1.169.0] - 2026-11-08

### Fixed

- **Russian part names in STEP files** show as Cyrillic in the Model tree and the file info, not as "ÏË31à-ï_÷åðí". Many Russian CAD exports write names as raw Windows-1251 bytes, and OpenCASCADE read them as Latin-1. Names are now decoded again: Windows-1251 when the file's names look Cyrillic (decided once per file, so real Latin-1 names such as "Müller" stay as they are), UTF-8 written through \X\ escapes, and UTF-16 code units written as bytes. The STEP header reader also understands \X4\ and \S\ escapes. Cyrillic text falls back to Noto Sans / DejaVu Sans / Liberation Sans on systems without Segoe UI or Roboto (Linux), for Cyrillic letters only, so Latin text keeps its look.

## [1.168.0] - 2026-11-08

### Added

- **All-around and field weld flags (FR-FT-121).** A fillet bead's panel adds **Weld all around** and **Field weld**: the weld symbol in the view then shows the ISO 2553 circle (○) and the site-weld flag (⚑), as in ○ ⚑ ◺ z4.

## [1.167.0] - 2026-11-08

### Added

- **Perimeter circle (FR-SK-014)**: the Circle ▾ menu adds Perimeter circle, as in other CAD apps. Click three points or curves: the circle passes through the points and touches the lines, circles and arcs you click, with tangent relations, so three sides of a triangle give its inscribed circle (or an outside one, depending on where you click). The preview follows the pointer before the third click.

## [1.166.0] - 2026-11-08

### Added

- **Weld symbols on fillet beads (FR-FT-121).** Every fillet bead shows its weld symbol in the 3D view, in ISO 2553 short form: the fillet triangle, the leg size (z4), and for intermittent welds the weld length, Z when staggered and the pitch in brackets (◺ z4 50 Z (100)). Clicking the symbol opens the bead for editing; **Show weld symbol** in the bead's panel hides it.

## [1.164.0] - 2026-11-08

### Added

- **Style spline (FR-SK-019)**: the Line ▾ menu adds Style spline, as in other CAD apps. Click its control points: the curve starts and ends at the first and last ones and is pulled towards the others without passing through them, with the control polygon drawn while you sketch and when it is selected. Drag a control point to reshape it. The kernel gets the same B-spline (cubic, clamped, uniform knots) as one exact edge, so extrudes, cuts and revolves follow it exactly.

## [1.163.0] - 2026-11-08

### Added

- **Intermittent fillet beads (FR-FT-121).** Fillet Bead gets a CAD app's Intermittent weld option: welds of a set length every pitch (centre to centre) from the start of each run of edges, following round corners; **Staggered** starts every other run half a pitch on, so welds on two sides of a joint alternate. The cut list lists intermittent and staggered welds as their own rows with the weld length and pitch, and the length is the total weld actually laid.

## [1.161.0] - 2026-11-08

### Added

- **Hole position table**: the Hole panel lists every hole centre with typed X/Y positions. On a face square to a world axis the columns are the two world axes in that face, so typed positions match the drawing.

### Fixed

Found while modelling the Leuenberger steam engine through the UI only:

- Assemblies: placed parts never got exact geometry (their faces lost the face type when moved), so axes and radii came from the mesh and valid mates were refused as "over-defined". Parts now get exact faces again, and a solve that stalls within 1e-5 of the model size (mesh-only components) counts as solved.
- Revolve accepts a profile line lying on the axis as the axis, as a CAD app does.
- Hole: counterbore, countersink and counterdrill sizes still at their automatic values follow a typed diameter (a Ø3.2 countersink kept the M6 head). Clicking a curved face says "Pick a flat face or a plane: this one is curved."
- Sketcher: a typed line chain ending on the sketch origin joins it; typed sizes place dimensions clear of the geometry; sketch fillets work on construction corners and virtual sharps; tangency at a shared end counts once, so a fully dimensioned slot shows 0 DOF.
- The arrow keys turn the view while a command button has focus (they did nothing after clicking Mate or Insert).

## [1.160.0] - 2026-11-08

### Added

- **Cut list item properties (FR-FT-121).** In the weldment Cut List dialog each item's description, part number and notes can be typed, like a CAD app's cut list item properties. They are kept with the part (and survive rebuilds while the item stays the same size), rename the item in the Features tree's Cut list folder and go into the CSV as extra columns.

## [1.158.0] - 2026-11-08

### Added

- **Toolbox** (FR-ASM-028): the assembly's Fasteners command is now Toolbox, with standard parts grouped as screws, nuts, washers, pins, keys and bearings. New: countersunk socket screws (ISO 10642), set screws (ISO 4026), thin, nylon insert and flange nuts (ISO 4035, 7040, 4161), small and large washers (ISO 7092, 7093), dowel and spring pins (ISO 2338, 8752), square-ended parallel keys (DIN 6885 B) and deep groove ball bearings (625 to 6306). Every size is a configuration, as before. With Size from the hole on, clicking a hole picks the size that fits it: the largest screw, nut or washer that passes, the pin of that diameter, or the bearing whose outside diameter matches the bore. Countersunk and set screws, pins and bearings go in flush with the face around the hole; the seat is also found past a countersink.
- **McMaster-Carr parts** (FR-ASM-028): the McMaster-Carr button opens their catalogue in a new tab. Download a part's 3-D STEP file there and drop it on the open assembly (dropping parts or STEP/IGES/BREP files on an assembly now inserts them as components). The part number and description come from the file name, and the BOM gets a Vendor column with a link to the product page (also in the CSV). The component menu gets Buy at McMaster-Carr. Nothing is fetched from McMaster-Carr's site, as their terms don't allow it.

## [1.157.0] - 2026-11-08

### Added

- **Conic, parabola and equation driven curve (FR-SK-021)**: the Circle ▾ menu adds Parabola (focus, vertex, then the start and the end) and Conic (start, end, the top vertex where the end tangents meet, then a point that sets rho, shown at the cursor; rho can be changed in the panel). The Line ▾ menu adds Equation driven curve: y = f(x) or x(t), y(t) with a range, typed in the panel, added with fixed ends. Conics reach the kernel as exact rational curves, so their volumes and areas are exact; equation curves follow their two end points when moved, rotated, scaled or mirrored.

## [1.156.0] - 2026-11-08

### Added

- Motion studies: stretch and copy key points by dragging, as in other CAD apps. Alt+drag a key to stretch the timing: several selected keys stretch about the key at the other end of the selection, and a single key stretches the whole study (keys and motors) from 0 so that key lands where you drop it. Keys stop at the study's ends and never pass keys that are not stretched. With several keys selected, the panel's **Time scale** (%) does the same from the keyboard. Ctrl+drag a key, or one of several selected keys, to copy it (them) to the drop point; dashed copies follow the pointer while you drag (FR-FT-122).

## [1.153.0] - 2026-11-08

### Added

- **Trim/Extend End miter and End butt (FR-FT-121).** Trim/Extend has an End miter type, as in other CAD apps: pick a face of one member, then a face of the other. Both are lengthened (or shortened) to where their axes meet and cut on the plane that halves the corner, so two members from separate sketches or features meet in a clean mitre. Members that run parallel are refused with a message. **End butt 1** and **End butt 2** join the same two members square: one stops at the other's side and the other runs on to its far side.

## [1.152.0] - 2026-11-08

### Added

- **3-point rectangles and parallelogram (FR-SK-013)**: the Rectangle ▾ menu adds 3-point corner rectangle (two corners set the first side at any angle, the third click the width), 3-point centre rectangle (centre, middle of a side, then a corner) and Parallelogram (three corners, the fourth follows), all with a live preview and the relations that keep their shape.

## [1.151.0] - 2026-11-08

### Added

- **Cut list folder (FR-FT-121).** A weldment part's Features tree has a Cut list folder under Solid Bodies, as in other CAD apps: one row per cut list item (profile, length and quantity, plates and welds too). Clicking an item highlights its bodies in the view; a double click or the context menu opens the Cut List dialog. Selecting a body in Solid Bodies now highlights it as well.

## [1.150.0] - 2026-11-08

### Added

- Motion studies: select several keys at once, as in other CAD apps. Ctrl+click or Shift+click adds a key to the selection, dragging on an empty part of the tracks draws a box that selects the keys it touches, and Ctrl+A selects every key (Esc clears). Selected keys move together (drag one of them, or Alt+←/→), take an interpolation from the key menu or the panel, delete together, and copy together: keys copied from one track paste onto any track of the same kind at the playhead, keys from several tracks paste back onto their own tracks, keeping their spacing (FR-FT-122).

## [1.147.0] - 2026-11-08

### Added

- **Structural member groups (FR-FT-121).** Each segment in the Structural Member panel has a group list. Segments moved to a new group get their own profile position, rotation angle and mirror, so a frame's rails and posts can face different ways within one feature. Group 1 keeps the settings above.
- **Pick member path segments in the view (FR-FT-121).** While a Structural Member is open, clicking a line or arc of the path sketch (or a face of the member's preview) ticks or unticks that segment, as in other CAD apps; a segment of another sketch starts the selection over with that sketch.

## [1.146.0] - 2026-11-08

### Added

- **Section hatching by material and component** (FR-DRW-012): a section's cut faces are hatched by the material of the part they belong to (ANSI32 steel, ANSI33 brass, bronze and copper, ANSI38 aluminium, ANSI34 plastics and rubber, ANSI37 lead and zinc, ANSI31 anything else), and in an assembly (or a multibody part) neighbouring components are hatched at another angle and spacing so they tell apart. Hatch pattern in the view panel of a section or broken-out section picks one pattern for the whole view instead.

## [1.144.0] - 2026-11-08

### Added

- **Slot tools (FR-SK-017)**: the Slot ▾ menu now has Centerpoint straight slot (centre, one end, width), Centerpoint arc slot (arc centre, start, end, width) and 3-point arc slot (start, end, a point on the arc, width) next to the straight slot, all with a live preview. Every slot gets its width and its length (straight) or centre-line radius (arc) as dimensions, and the Modify box opens on them in turn; Add dimensions in the panel turns that off.

### Fixed

- **Sketch solver**: two arcs joined end to end and tangent there were counted as unconstrained, so such sketches showed too many degrees of freedom; the rank test is also less sensitive to rounding, so redundant relations no longer read as fully defining.

## [1.143.0] - 2026-11-08

### Added

- **Sweep end tangency (FR-FT-080)**: next to Start tangency, End tangency "Path tangent" ends a sweep with the profile square to the path. With Keep normal constant the profile turns gradually from its sketch plane at the start to square at the end. Not with a guide curve or a closed path.

## [1.142.0] - 2026-11-08

### Added

- **Text along a curve (FR-SK-020)**: a selected sketch text can follow a line, arc, circle, spline or ellipse of the sketch (Along curve in the text panel), starting where its start point is nearest. Flip side runs it the other way, so text round a circle stands on top instead of hanging inside. The letters stay closed regions for Extrude and Cut.

## [1.141.0] - 2026-11-08

### Added

- **Geometry pattern option (FR-FT-074)**: linear, circular, sketch/table driven patterns and mirror of features have a Geometry pattern box. On (the default) copies the seed's shape as before; off rebuilds each extrude or revolve where the instance lands, so end conditions such as up to face hold at every instance.

## [1.140.0] - 2026-11-08

### Fixed

- **Assembly stuck on "Rebuilding…"**: switching to another document tab while an assembly was still rebuilding (the first build takes a few seconds while the geometry kernel starts) left the assembly waiting for ever once you came back, so inserting more components did nothing. Parking a document now ends its kernel work cleanly, and the assembly builds again when shown. The same fix covers parts parked mid-rebuild.
- A new part no longer takes the name of a part already open in another tab (two empty parts were both Part1).

### Added

- **Modify box** (FR-UI-114): placing or double-clicking a sketch dimension opens a small box next to it with the dimension name, the value (expressions allowed), spin arrows, ✓, ✕ and ⟲ Rebuild, as in other CAD apps. The sketch follows the value as you type; Enter or ✓ keeps it, Esc or ✕ puts the old value back. ↑/↓ and the mouse wheel step the value (Shift ×10, Alt ×0.1).
- **Feature dimensions on the model** (FR-UI-115): double-click a face to show the dimensions of the feature that made it (its sketch dimensions and extrude depth) on the model. Click one to change it in the Modify box: ⟲ rebuilds with the typed value, ✓ keeps it as one undo step, ✕ goes back. Esc or a click elsewhere hides them.
- **Resizable panels** (FR-UI-002): drag the inner edge of the left and right panels, the drawing side panel or the top of the motion study timeline to resize them; the sizes are remembered, a double-click on the edge restores the default, and the edge also works from the keyboard (arrow keys). Dialogs resize from their corner and open at the size you left them.

## [1.139.0] - 2026-11-08

### Added

- **Section at the sketch plane (FR-SK-006)**: the sketch bar's Section button cuts the model at the sketch plane while you sketch, hiding the material in front of it. It stays on for later sketches until turned off, and the cut goes away when you leave the sketch.
- **Configuration table (FR-CFG-003)**: the Configurations panel exports every configuration as a CSV table, one row per configuration and one column per value: dimensions and feature values (mm, degrees or expressions), pattern counts, suppression (S/U), variables and material. Importing a table (comma or semicolon separated) updates the configurations it names and adds new ones, as one undo step.

## [1.138.0] - 2026-11-08

### Added

- **Cuts in the sheet metal flat pattern (FR-FT-120)**: holes and cuts that ordinary features (extrude cuts, holes) make in the flat faces of a sheet metal part now show in the flat pattern. The material each feature took out of a face is moved onto the pattern with that face, so a hole in a flange lands where the flange lies when unfolded. The flat pattern DXF then takes its outline from the pattern itself, holes included (circles and arcs stay exact). Exported while folded, the DXF has the sheet outline only and says to flatten first. Cuts across a bend aren't unrolled yet.

## [1.137.0] - 2026-11-08

### Added

- **Sketch text (FR-SK-020)**: the Text tool (sketch Point ▾ menu) places text from the bundled DejaVu fonts (sans, serif, monospace, bold and italic) at a capital-letter height. Its letters are closed regions, so Extrude embosses them and Cut engraves them. Select a text to change its words, font, height or angle; drag, dimension or relate its start point like any other point.

## [1.135.0] - 2026-11-08

### Added

- **Edit in context (FR-ASM-030)**: right-click a component and choose Edit in context. Its part opens with the rest of the assembly shown see-through around it.
  - A sketch on a flat face of another component is an external reference, marked -> in the Features tree.
  - Back in the assembly, the sketch follows that face whenever the components move or change.
  - External References (Features → Plane ▾) lists each one with its state: in context, out of context (->?) or locked (->*). You can lock them one by one or all at once.

## [1.134.0] - 2026-11-08

### Added

- **Setback fillets (FR-FT-033)**: an edge fillet's Setback parameters take corners where three or more filleted edges meet. At each one the fillets stop a setback distance from the corner and one smooth patch, tangent to the faces around it, blends the corner instead of the rolling-ball corner. Each corner has its own distance.

## [1.133.0] - 2026-11-08

### Added

- Sheet metal, first slice of FRS P6 (FR-FT-120), on a new **Sheet Metal** tab of the part's command bar:
  - **Base Flange/Tab**: a closed sketch becomes a flat plate; an open chain of lines becomes a bent flange of a given depth, with bends at the corners.
  - Sheet metal parameters on the base flange: thickness, bend radius, K-factor, bend allowance or bend deduction, rectangular bend relief and its ratio, and gauge tables (mild steel, stainless steel, aluminium) that fill in thickness, radius and K-factor.
  - **Edge Flange** on straight edges picked in the view, with a live preview: angle, length to the outer or inner virtual sharp, material inside / material outside / bend outside, a custom bend radius, and offsets from the edge ends (bend reliefs are cut automatically).
  - **Hem**: closed or open (with a gap), material inside or outside.
  - **Flatten** shows the flat pattern on the plane of the base flange, with up and down bend lines; click again to fold it back. The flat pattern is exact: every bend takes its bend allowance.
  - **Flat pattern DXF**: the outline and the bend lines (layers OUTLINE, BEND_UP, BEND_DOWN) as DXF R12 in millimetres.
  - **Sketched Bend**: a line sketched on a flat face folds the face along it: angle, bend centerline / bend starts at the line / bend ends at it, which side folds, direction and a custom radius. The flat pattern keeps the face's size.
  - **Tab**: on a part with a base flange, Base Flange/Tab turns a closed sketch drawn beside a flat face (touching its edge) into a tab of the sheet's thickness that joins the flat pattern.
  - **Jog**: two opposite bends along a sketched line offset the rest of the face, by an outside, inside or face-to-face distance at any angle.

## [1.131.0] - 2026-11-08

### Added

- **Loft connectors (FR-FT-082)**: the Loft panel has a Connectors group with a start point per profile. The loft joins the picked points, so matching corners stop a loft from twisting and a corner further round twists it on purpose. Automatic keeps the old behaviour. This completes the loft options of FR-FT-082.

## [1.129.0] - 2026-11-08

### Added

- **Document tabs** (FR-DOC-003, FR-UI-120): every part, assembly, drawing and model file you open or make gets a tab at the bottom of the window, as in other CAD apps.
  - A click switches documents; each keeps its undo history.
  - A drawing's tab shows the sheet over the model it was made from, and the model's tab takes you back to it.
  - ✕ or a middle click closes a tab and asks first when it has unsaved changes.
  - New drawing on a model whose drawing is already open goes to that drawing's tab.
- **Insert component from open documents**: in an assembly, Insert component lists the parts open in other tabs, then Browse….
- **Make assembly from part** keeps the part open in its own tab.

## [1.126.0] - 2026-11-08

### Added

- **Check-Heal feature (FR-FT-131)** in Features → Bodies ▾: checks every body and heals it in the feature tree. Faces whose edges are closer than the tolerance are sewn, faulty faces are fixed with ShapeFix and closed shells become solids; Merge faces that lie on one surface joins faces split by earlier features. The panel reports free edges, validity and solid bodies before and after, and faces keep their names, so later features stay attached.

## [1.125.0] - 2026-11-08

### Added

- Motion studies: zoom the timeline in and out (⊕ / ⊖, the + and − keys, or Ctrl+wheel about the pointer) to place keys a frame apart in long studies, and ⤢ fits the whole study again, as a CAD app's timeline zoom buttons do. The ruler ticks follow the zoom, and the zoomed timeline scrolls to keep the playhead in view while it plays (FR-FT-122).

## [1.122.0] - 2026-11-08

### Added

- **Shaded drawing views** (FR-DRW-010): a view's Display style can be Shaded (grey faces, no lines) or Shaded with edges (grey faces under the visible edges), lit from over the viewer's left shoulder. Detail, crop and break views follow it. PDF, SVG, PNG and print show the shading; DXF keeps the lines only. Section views stay line drawings.

## [1.121.0] - 2026-11-08

### Added

- **Command bar** (FRS 13.2, FR-UI-010 to FR-UI-013, FR-UI-117 to FR-UI-119): one tabbed bar under the header holds every 3D command, as in a CAD app's command bar.
  - A part shows the tabs **Features**, **Sketch**, **Surfaces**, **Weldments** and **Evaluate**. An assembly shows **Assembly** and **Evaluate**. A plain model shows **Evaluate**.
  - The measuring tools, which had their own row in the header, are now on the **Evaluate** tab.
  - Undo ▾, Redo, Save ▾ and STEP sit at the right end of the tab strip.
  - Entering a sketch switches to the Sketch tab; leaving it goes back to Features.
  - The bar switches to icons only when it is too narrow, and the arrow keys move between tabs.
- **Make assembly from part** (New ▾): a new assembly with the open part as its first component, fixed at the origin, including unsaved changes.
- **Ctrl+K command search** (FR-UI-014): type part of a command's name and press Enter to run it.
- **Check sketch for feature** (FR-SK-073): the sketch panel checks the sketch for an extrude, revolve, loft or sweep profile, sweep path or rib, and points at open ends, overlaps, crossings and zero-length lines.
- **Sizes typed while drawing**: while you draw a line, rectangle or circle, typing a number opens length or size boxes; Enter places the shape with driving dimensions.

### Changed

- The right panel's tabs (Measurements, Section, Display, Properties) moved from the header to the top of the right panel.
- The part and assembly status lines keep their place below the view; the filter bar no longer shifts the view.

## [1.120.0] - 2026-11-08

### Added

- **Curved structural members (FR-FT-121).** Arcs in a Structural Member's path sketch now make bent members: the profile is revolved along the arc, and the cut list gives the arc length. Where a line runs on smoothly from an arc nothing is cut. At a sharp corner the line runs through the arc, and two arcs meet in a mitre. The segment list and the Corners group show arcs as "Arc n" and lines as "Line n".

## [1.119.0] - 2026-11-08

### Added

- **Loft guide curves (FR-FT-082).** The Loft panel has a Guide curves group: pick open sketches or curves that touch every profile, and the loft's sections grow and shrink to pass through them, like a CAD app. One guide scales the sections evenly; two or more stretch them towards each guide, so two guides on the sides of a rectangle widen it without making it taller. A guide that misses a profile is reported.

## [1.118.0] - 2026-11-08

### Added

- Motion studies: the key point menu (right-click a key, the menu key or Shift+F10) sets how the motion runs into the key, as in other CAD apps: Linear, Snap (jump: the value holds, then jumps at the key), Ease in, Ease out or Ease in/out. Keys show it by their shape (FR-FT-122).
- Copy and paste keys: Ctrl+C copies the selected key, Ctrl+V pastes it onto the selected track at the playhead; right-clicking an empty part of a track offers Add key here and Paste here. Keys paste onto tracks of the same kind (a distance key onto distance mates, an angle key onto angle mates).

## [1.116.0] - 2026-11-08

### Added

- **Recognize Holes (FR-FT-102).** Sweep ▾ → Recognize Holes finds the round holes in the body, through or blind with a flat or drilled bottom, like a CAD app's feature recognition. A Delete Face fills them, and they come back as Hole features, one per face and size. An imported STEP body gets holes you can resize, move or delete, and the solid stays the same.

## [1.115.0] - 2026-11-08

### Added

- **Weldments** (FR-FT-121), Structural Member:
  - **Corners**: each corner where the member's lines meet can have its own treatment (mitre, butt 1, butt 2 or none), kept when the member's corner treatment changes, like picking a corner in CAD apps.
  - **Weld gap**: a gap at every corner, split between the two ends of a mitre; a butted member stops that far short of the one running through. The cut list lengths follow.
  - **Description** for the cut list, in place of the profile's name.

## [1.114.0] - 2026-11-08

### Added

- **Offset and half sections** in drawings (FR-DRW-012, Section ▾). Offset section takes a cutting path: after the first leg, each click adds a leg along or square to it (Enter or a second click on the last point ends it). Every leg along the first cuts, the square legs step between them, and the cut faces on all those planes are hatched. Half section takes the start, the centre and the end of the step and cuts only up to the centre, so half the view stays whole. The cutting path is drawn with thick ends and bends, with arrows at its ends (only at the start for a half section).
- **Components left uncut** in assembly sections (FR-DRW-012): a section's panel lists the assembly's components under Don't cut, plus a Fasteners box that ticks every fastener from the library at once. Those components are drawn whole in the section.

## [1.112.0] - 2026-11-08

### Added

- **Hole table** in drawings (FR-DRW-024; Annotate ▾ and the Annotation tab). Click the origin on a view (a corner or a circle centre), then place the table. It lists every hole the view shows end-on with its X and Y from the origin along the view's axes and its size from the hole feature (Ø16 THRU, M6-6H…). Each size gets a letter from the smallest up (A1, A2, B1…), and the tags are written beside the holes, with X and Y arrows at the origin. The table follows the model; select it to set the decimals or to take the holes again after the model changed (Update holes). A hole that disappears frames the table in orange.
- **Inspection dimensions** (FR-DRW-021): tick Inspection dimension in a dimension's panel and its text sits in an obround frame.

## [1.110.0] - 2026-11-08

### Added

- **Weldments** (FR-FT-121):
  - **Gusset**: two arrows in the view, one per leg, change the lengths along face 1 and face 2 by dragging (also from the tree, like extrude depth); click an arrow's value to type it.
  - **Fillet Bead**: **Tangent propagation** (on by default) brings in the faces that run on smoothly from a picked one, so picking one side of a square tube and the plate gives a bead all round it, round corners included.
  - Bead pieces that meet end to end are fused into one bead body; the cut list gives its length along the root.

## [1.108.0] - 2026-11-08

### Added

- **Indent (FR-BODY-007).** Pick a target body and the tool bodies pressed into it. The tools are cut out of the target, grown by the clearance, and a wall of the given thickness follows their shape on the side they press into, like a CAD app's Indent on a stamped plate. **Cut** leaves only the pocket. The tool bodies stay. Find it in Sweep ▾ next to Combine.
- **Sweep start tangency (FR-FT-080).** Start and End Tangency → **Path tangent** turns a profile that is not square to the path so that it starts square to it.

## [1.107.0] - 2026-11-08

### Added

- View navigation as in mechanical CAD (FRS 13.13, FR-UI-101 to FR-UI-104):
  - **Arrow keys** turn the view 15°, **Shift+arrows** 90°, **Ctrl+arrows** pan.
  - **Z** zooms out and **Shift+Z** zooms in.
  - **Alt+Z** goes back to the previous view, through the last 20 view changes. Orbiting, standard views, Normal to and fits all count.
  - A **double middle click** fits the model.
  - **Space** opens the orientation picker at the cursor: the six views laid out as an unfolded cube, plus Isometric, Normal to, Zoom to fit, Zoom to selection, Zoom to area and Previous view.
  - **Zoom to area** frames a box you drag.
  - **Zoom to selection** frames the picked face, edge or parts.
- Part modelling commands (FR-UND-005, FR-UI-043, FR-UI-106, FR-UI-107, FR-UI-111, FR-HIS-022):
  - The **Undo** and **Redo** tooltips name the step ("Undo: Add Extrude1").
  - **Undo ▾** lists the last 20 steps; picking one undoes back to it.
  - **Enter** with no command running repeats the last feature command.
  - The feature panel's **📌 Keep visible** pushpin opens the same command again after OK; **Ctrl+Enter** does it once.
  - A **right-click** without a drag while a command runs offers **OK** and **Cancel** (fillet and chamfer keep their edge helpers below).
  - New feature panels start with the options used last for that command (end condition, merge, chamfer type, shell outward, rib side; never sizes or picked geometry).
  - **What's wrong**: the error count above the feature tree opens a list of the features with errors and warnings. A click selects one; a double click edits it.

### Changed

- Camera moves take 300 ms, down from 450 ms. They apply at once when the system asks for reduced motion.

### Fixed

- New assembly (or opening one) while a part was open left the part modelling bar and the "Start a sketch on a plane" card showing in the assembly.

## [1.106.0] - 2026-11-08

### Added

- Motion studies: placement tracks move and turn a component that no mate holds over the study (keys with a move along X/Y/Z in mm and turns about X/Y/Z in degrees about its own origin), as dragging a component at a time in a CAD app's animator (FR-FT-122).
- Camera keys keep the orthographic zoom, which changes smoothly between keys.

## [1.104.0] - 2026-11-08

### Added

- More dimension types in drawings (FR-DRW-021):
  - **Arc length.** Select a radius dimension on an arc seen end-on and set its Type to Arc length: a dimension arc concentric with the edge, radial extension lines and the value with the arc symbol (◠15.71).
  - **Chamfer.** Select an angle dimension between a chamfer and the edge next to it and set its Type to Chamfer: a leader to the chamfer and "2 × 45°" (the run along the other edge and the angle). Either line can be picked first; the shorter one is the chamfer.
  - **Chain, baseline and ordinate dimensions** (Annotate ▾ and the Annotation tab): click a base point (a corner or a circle centre), then one point after another. Each click adds its dimension at once, above the view for horizontal ones and to its right for vertical ones (the first step decides which). Baseline dimensions stack 7 mm apart; ordinate dimensions start with a 0 at the base and stand their values at the end of each extension line. Enter or Esc ends; every dimension can be dragged and follows the model like any other.

## [1.101.0] - 2026-11-08

### Added

- **Relations to model edges in sketches (FR-SK-064).** In the sketcher, click a model edge in the view (not a sketch item) and it is referenced into the sketch as a construction copy that follows the edge. It joins the selection, so Parallel, Coincident, Equal, Tangent, Concentric and the other relations work straight against model geometry, like picking an edge in a CAD app's Add Relations.

## [1.100.0] - 2026-11-08

### Added

- Chamfer and shell options from FRS Appendix G (FR-FT-041, FR-FT-060):
  - **Offset face chamfer.** Both faces move in by the distance, and the chamfer runs where they meet, so it stays even where the faces are not square.
  - **Vertex chamfer.** Click an edge next to a corner of three straight edges, and the corner is cut off at three distances along its edges.
  - **Multi-thickness shell.** Flat faces picked under Multi-thickness settings get walls of their own thickness, thicker or thinner than the shell.
- Draft and loft options from FRS Appendix G (FR-FT-061, FR-FT-062, FR-FT-082):
  - **Parting line draft.** Pick the direction of pull and the edges of the parting line, and the face on one side of each edge tapers from it.
  - **Rib draft.** A rib normal to its sketch can taper away from the sketch plane, inward or outward.
  - **Loft start and end constraints.** Normal to profile makes the loft leave the first profile and reach the last one square to them, with a tangent length.
- Holes and end conditions from FRS Appendix G (FR-FT-050, FR-FT-012):
  - **New hole types.** Clearance, Counterdrill (a larger drill to a depth with a 118° cone at its bottom) and Slot (length and angle in the face, rounded ends).
  - **Hole end conditions.** Up to next goes through the first wall the hole meets. Up to face or plane stops at a picked plane or flat face.
  - **Extrude Up to body.** Pick any face of another body, and the extrude stops where it meets that body.
- Pattern options from FRS Appendix G (FR-FT-070, FR-FT-071, FR-FT-072, FR-FT-073):
  - **Copy faces or bodies.** Linear pattern, Circular pattern and Mirror can copy faces instead of features. Click all the faces of a boss or a cut, and each copy adds or removes the same shape. They can also copy bodies, and each copy becomes a new body. Mirror's **Merge solids** joins each mirrored body to its original.
  - **Sketch driven pattern** (pattern ▾): a copy at each free point of a sketch, moved from the seed's centroid or a picked reference point.
  - **Table driven pattern** (pattern ▾): copies moved by X, Y offsets typed one row per copy, along the part's axes or a coordinate system.

## [1.99.0] - 2026-11-08

### Added

- **Alternate position views** (FR-DRW-015), in assembly drawings: select a model, projected or auxiliary view and click Add component… under Alternate position in its panel. Click an edge of a component, then where that point goes: the component (with its sub-assembly's parts) is drawn again there in thin phantom lines (ISO 128 long dash, double dot).
  - Move across, Move up and Turn (about the picked point, as seen in the view) can be typed; Remove takes one off. Detail views of the view show it too.
  - The phantom lines are in PDF, SVG, PNG and print, and on their own PHANTOM layer and linetype in DXF.

## [1.98.0] - 2026-11-08

### Added

- Motion studies: appearance tracks fade a component in or out, or hide and show it, over the study (opacity keys 0–100 %, **Hidden** / **Shown** set a key), as a CAD app's component visibility and transparency keys (FR-FT-122).
- Motion timeline: Alt+←/→ moves the selected key one frame (Shift: ten), without passing its neighbours.

## [1.97.0] - 2026-11-08

### Added

- **Weldments** (FR-FT-121):
  - **Custom profile (sketch)** in Structural Member: the largest closed region of a 2D sketch (holes included; lines, arcs and circles kept exact) is the cross-section, with the sketch origin on the path or any of the nine box points. The cut list names it after the sketch.
  - Corners where three or more members meet: the first member runs through (End butt 2: the last) and the others stop square at its faces, so the cut list shows real lengths.
  - **End Cap**: a thickness arrow to drag in the view (also from the tree, like extrude depth) and a **Thickness inward** option.

## [1.96.0] - 2026-11-08

### Added

- **Broken-out section** (FR-DRW-015): select a model, projected or auxiliary view and click Broken-out section in its panel, then click the corners of an area on the view. Enter, or a click on the first corner, cuts the material inside away down to the middle of the model and hatches the cut.
  - Depth from the front (mm) sets how deep it goes; hatch spacing and angle are set as for sections. Redraw the outline and Remove broken-out section are in the same group.
  - Detail views of the view show the cut too, and it is kept in the drawing file and in every export.

## [1.94.0] - 2026-11-08

### Added

- **Motion studies** (FR-FT-122, FRS P6): **Motion study** on the assembly bar opens a timeline under the view, as other CAD apps' motion timelines do.
  - Key tracks on distance and angle mates; select a key to type its time, value and interpolation (linear or ease in/out), drag keys along the timeline, double-click a track to add one.
  - Motors on mates: rotary (rpm) or linear (mm/s), constant speed or oscillating, from a start to an end time, on distance, angle, concentric, hinge and screw mates. The other components follow through the mate solver, frame by frame from the one before, so linkages keep their branch; frames that cannot be solved are reported.
  - Exploded view and camera tracks, and the animation wizard: Explode, Collapse and Rotate model fill a track over the study.
  - Play once, loop or back and forth at 0.25× to 4×; scrub the ruler; Space, ←/→, Home and End in the pane.
  - Record a WebM video of the view in real time, or save an animated GIF.
  - Several named studies per assembly, saved in the `.mcadasm` file, with undo.
## [1.92.0] - 2026-11-08

### Added

- **Weldments** (FR-FT-121), in the new Weldments ▾ menu of the feature bar:
  - **Structural Member**: a standard profile along the lines of a sketch or 3D sketch, one body per line. Profiles: EN 10219 square, rectangular and round tube, EN 10056 equal angle, DIN 1026 UPN channel, EN 10365 IPE and HEA beams, flat and round bar. Corners where two lines meet are mitred, butted (either line runs through) or left alone; the profile can sit on any of nine points of its box, turn and mirror. The view follows every panel change.
  - **Trim/Extend**: members cut back to a flat face's plane or another body, or lengthened up to it.
  - **End Cap** (thickness, inset, corner chamfer), **Gusset** (triangular or polygonal, inner chamfer, at the middle or either end of the corner) and **Fillet Bead** along straight and round edges (flat faces, tubes on plates, the round corners of hollow sections).
  - **Cut List…**: members grouped by profile, length and end angles, plates by size, welds by leg, with quantities and mass (the part's material, else steel), exported as CSV.

## [1.90.0] - 2026-11-08

### Added

- **User sheet formats** (FR-DRW-004): with nothing selected, New title block… (or Edit title block…) in the sheet panel opens a title block editor.
  - It starts from the ISO block. Set the block's size and each cell's position, size, field (any title block field, the scale, sheet, size, units or the projection symbol), label and text size, with a live preview.
  - Add a PNG or JPEG logo (up to 512 KB) and place it.
  - Save and use puts the block on the sheet, which keeps its own copy so the drawing file opens the same anywhere. It also saves the block in this browser's library, listed under My formats in the Sheet format menu for other sheets and drawings.
  - Export format / Import format… share a format as a small JSON file.
  - The logo is drawn on screen and in PDF, SVG and PNG exports; DXF leaves it out.

## [1.89.0] - 2026-11-08

### Added

- **Sketch relations to the model** (FR-SK-042, FR-SK-052): while sketching, points snap to model vertices, edge midpoints and circle centres (projected onto the sketch plane), shown with the usual snap marker.
  - A snapped point is tied to the model through a construction copy of the edge with an On edge relation, so it follows when the model changes.
  - **Smart Dimension** takes model edges and vertices too: click a sketch curve, then a model edge, then where the dimension goes.
  - **Snap to model geometry** in the sketch panel turns it off.

### Changed

- While sketching, the middle mouse button rotates the view (FR-UI-020). It still pans elsewhere.
- Smart Dimension with one item picked: clicking a second item dimensions the pair instead of placing the first item's dimension.
- A new part shows its origin planes at once, without a "Rebuild" step.
## [1.88.0] - 2026-11-08

### Added

- **Intersect** (FR-BODY-007) in Sweep ▾: picked solids and surfaces (or all of them) cut each other into closed regions.
  - The panel lists the regions by volume. Untick the ones to leave out.
  - The kept regions replace the picked solids, merged into one body unless **Merge result** is off.
  - **Consume surfaces** removes the surfaces used. Faces keep the names of the faces they came from, so later features stay attached.
- **Untrim Surface** (FR-FT-100) in Surface ▾: a one-face surface goes back to the bounds of its underlying surface, or only its holes are filled.

## [1.87.0] - 2026-11-08

### Added

- **Drawing view properties** (FR-DRW-017):
  - Cosmetic threads of a part are drawn on its views, ISO 6410 style: thin lines at the thread diameter with a thick limit line from the side (dashed for a tapped hole, unless the view is a section), and a thin ¾ circle end-on. A view's Cosmetic threads box hides them.
  - Sketches: tick Sketches on a view to show the part's visible sketches as thin lines (DXF layer SKETCH).
  - Alignment: Break alignment lets a projected, section or auxiliary view move on its own (and stay put when its parent moves); Default alignment puts it back in line with its parent.

## [1.86.0] - 2026-11-08

### Added

- **Drafting style for drawings** (FR-DRW-025): with nothing selected, the sheet panel's new Drafting style group sets, for the whole drawing:
  - the annotation text height (2.5, 3.5 or 5 mm), with arrows sized to match;
  - the arrowheads (filled, open, dot or oblique stroke);
  - the ISO 128 line group (0.25, 0.35, 0.5 or 0.7 mm visible lines, thin lines half as wide).

  The style is saved in the drawing and used in every export.

## [1.85.0] - 2026-11-08

### Added

- Sweep, loft and helix options from FRS P5 (FR-FT-080, FR-FT-082, FR-FT-083):
  - **Twist along path**: a sweep turns its profile about the path by a set angle from start to end.
  - **Guide curve**: a sweep's profile grows, shrinks and turns so that its edge keeps touching a guide curve (a sketch, helix, curve or 3D sketch).
  - **Centerline**: a loft follows a path between its profiles instead of the straight join.
  - **Variable pitch** helix: a table of height, pitch and diameter rows; pitch and diameter change linearly between rows.

## [1.84.0] - 2026-11-08

### Added

- **Linked components in the vault** (FR-ASM-003, FR-PDM-020/022): a linked assembly component is tied to the exact vault version its file hash names, even when newer versions exist.
  - Contains marks linked components ⛓ and shows when the vault holds a newer version.
  - The selected assembly lists its outdated links. **Update links** on the checked-out assembly brings them to the latest versions; check it in to keep them.
  - Opening an assembly with its latest components updates the link hashes too, and renaming a part rewrites the link path.
- **Crop view and break view** in drawings (FR-DRW-015): select a view for **Crop** (click two corners; only what is inside stays) or a **Vertical / Horizontal break** (click the two ends of the part to leave out). The view closes up to a 6 mm gap with zig-zag break lines. Dimensions and annotations stay on their geometry and keep their true values. **Remove crop** and **Remove breaks** undo them.

## [1.83.0] - 2026-11-08

### Added

- **3D Sketch** (FR-SK-080) in Sweep ▾:
  - Click to place points in space. Each click draws a line, or a spline with the Spline tool, from the last point.
  - Points land on model vertices and faces. Otherwise they go on the sketch plane (XY, YZ or ZX) through the last point. Tab turns the plane and Esc ends the chain.
  - The panel lists the points, which you can edit or fix, and the lines and splines.
  - Select lines or points in the view or the panel to add relations: along X/Y/Z, parallel to a plane, parallel, perpendicular, equal and coincident. You can also add length and distance dimensions, which take expressions.
  - A least-squares solver keeps everything satisfied and says how many degrees of freedom are left. A change that conflicts is undone.
  - One chain of lines and splines is a **Sweep** or **Swept Surface** path.

### Changed

- Sweeps mitre sharp corners of their path instead of stretching the profile round them.

## [1.82.0] - 2026-11-08

### Added

- 3D curves (FR-FT-085) in Sweep ▾:
  - **Curve Through XYZ Points**: a smooth curve through points in part coordinates. Type them in a table, or read them from a CSV or text file with one `x, y, z` per line (semicolon files with decimal commas work too). It can be closed.
  - **Composite Curve**: model edges joined end to end into one curve.
  - **Projected Curve**: a sketch's chain of curves projected along its normal onto faces. It projects onto all faces or only the ones you click, and keeps the nearest piece in front of the sketch. Reverse projection looks the other way first.
  - All three are drawn in the view, can be hidden like a helix, and work as **Sweep** paths. A new sweep picks the last curve as its path.
- **Swept Surface** (FR-FT-100) in Surface ▾: a sketch's chain of curves, open or closed, moved along a path (a sketch, helix or curve) into an open surface. Follow path or Keep normal constant.

## [1.81.0] - 2026-11-08

### Added

- **Assembly features** (FR-ASM-027): the new **Assembly cut** command makes a hole or a rectangular cut extrude that exists only in the assembly.
  - Click a flat face where it starts, then set the size and the depth (or Through all).
  - Under Feature scope, pick which components it may cut; by default it cuts every component it reaches.
  - It moves with the component it starts on, a red preview shows the tool, and the cut faces can be mated to.
  - The tree lists it under Assembly features (edit, suppress, delete), and a feature that cuts nothing is marked.
- **Assembly configurations** (FR-ASM-026): **Add configuration** in the assembly's menu. Each configuration keeps:
  - which components are suppressed;
  - the part configuration each component uses (component menu → **Configuration…**, shown after its name in the tree);
  - mate values and suppression;
  - which assembly features are suppressed.

  Click a configuration in the tree to switch to it.

## [1.80.0] - 2026-11-08

### Added

- **Geometry compare in the vault** (FR-PDM-050): comparing two versions of a part or an assembly builds both. A table gives volume, mass, surface area, size and centre of mass for each, with the change. A 3D view shows material only in the older version in red and only in the newer one in green, over what both share.
- **Check in referenced files too** (FR-PDM-011): checking in an assembly lists the parts and sub-assemblies it uses that you have checked out. Changed ones are ticked, and they go in first.
- The title of a part opened from the vault says when its local copy is **modified** or **outdated** (FR-PDM-016).
- Drawings (FR-UI-072): an **Annotation** tab beside the view palette holds every annotation tool. **Inference lines**: a view you place or drag lines up with another view's centre when it comes close, with an orange guide.

## [1.79.0] - 2026-11-08

### Added

- **Fastener library** (FR-ASM-028): the new **Fasteners** command in the assembly bar. It covers:
  - ISO 4762 socket head, ISO 4017 / 4014 hex head and ISO 7380 button head screws;
  - ISO 4032 hex nuts and ISO 7089 plain washers;
  - sizes M2 to M20, with preferred lengths.

  Pick the standard, size and length, then click the cylindrical face of a hole near the end the fastener goes in. It is inserted on the face there with a concentric and a coincident mate, and the panel stays open for more holes. Each fastener is a parametric part, with every size as a configuration. The same fastener again shares its part, so the BOM counts it.
- **Mate references** (FR-MATE-011): component menu → **Mate references…** names up to three faces of a part, and the reference is stored in the part. Inserting a part that has a reference of the same name mates it to the component that has one, the selected one first: flat faces coincident, cylinders concentric.

## [1.78.0] - 2026-11-08

### Added

- **Surface analyses** (FR-MEA-005) under **Display → Analysis**:
  - **Draft**: colours the model by its draft against a pull direction (an axis or the selected flat face). Green has at least the minimum draft, yellow too little, red faces the other way.
  - **Zebra stripes**: stripes reflected off the surfaces; where they run on smoothly across an edge, the faces are tangent.
  - **Curvature**: blue for flat, through to red for the tightest curves, with the smallest radius on the scale.
  - **Thickness**: a ray into the material from every point finds the opposite wall. Red is thinner than the minimum wall you set.
  - **Undercut**: points that a two-part mould could not release along the pull direction are red.

  A panel in the view sets the direction and limits and gives each colour's share of the area.
- **View palette** in drawings (FR-UI-072): the model's seven standard views, drawn small beside the sheet. Drag one onto the sheet, or click it and then the sheet.

## [1.77.0] - 2026-11-08

### Added

- **Composite feature control frames** (FR-DRW-023): in a geometric tolerance with more than one row, tick Composite with the row above. The rows then share one characteristic cell. **All around** puts the circle at the leader's bend.
- **BOM of one sub-assembly** (FR-DRW-030): select the parts list and choose a sub-assembly under Of. The list and the sheet's balloons then cover just its parts.
- **Release files** (FR-PDM-036): releasing a drawing in the vault stores its PDF beside it, and releasing a part or an assembly stores its STEP, named `<part number>_rev<revision>`. This can be turned off in Vault settings. The new **PDF** button on a drawing makes its PDF; a drawing that is not released gets a faint NOT RELEASED across each sheet.
- STEP files made by the vault carry the **revision** as the product definition formation id, and the part number and description in the product (FR-PDM-034).
- **Full-text search** (FR-PDM-043): Advanced search has Text inside files, which searches drawing notes and tables, document properties, feature and component names, and the text of text files.

## [1.76.0] - 2026-11-08

### Added

- **Mechanical mates** (FR-MATE-005), in a new group of the Mate panel:
  - **Hinge**: concentric plus coincident in one mate. Click the two cylinders, then a flat face on each part.
  - **Slot**: keeps a pin centred between the side faces of a slot, free to slide along it.
  - **Gear**: couples the turns of two cylinders by a ratio. It starts at the radius ratio; Reverse is for internal gears.
  - **Screw**: concentric, and the part moves along the axis by the distance per revolution as it turns.

  Drag a part and the coupled one follows.
- **Clearance check** (FR-ASM-021) in the Interference panel: set a minimum clearance, and every pair of components closer than that, without overlapping, is listed with its distance. An orange line joins the nearest points.

## [1.75.0] - 2026-11-08

### Added

- **Drawing compare** in the vault (FR-PDM-051): comparing two versions of a drawing draws both and overlays them sheet by sheet. Lines only in the older version are red, lines only in the newer one green, and each sheet says how much changed.
- **Assemblies in the vault** (FR-PDM-003/020/022): adding an assembly offers to add the parts it embeds as files of their own. Its parts then count as its references, so Contains, Where used, BOM compare and rename/move work for it. Opening it asks how components resolve: **as checked in**, **latest** or **latest released**. The latter two put those versions of the part files, and of sub-assemblies, in place of the copies saved in the assembly.

## [1.74.0] - 2026-11-08

### Added

- **Flexible sub-assemblies** (FR-ASM-006): right-click a sub-assembly → **Make flexible**. Its own mates then solve inside the parent assembly, and the parent can mate its parts to the sub-assembly's parts (a piston that follows a crank). **Make rigid** puts them back where the sub-assembly has them. Flexible sub-assemblies are marked in the tree.
- **Linked components** (FR-ASM-003, FR-IO-011): right-click a component → **Link to file…**. The assembly keeps the file's path and the SHA-256 of its content, plus the last loaded copy. **Update links…** asks for the project folder, reads again every linked file whose content changed (found by its path, or by its name anywhere in the folder) and marks missing files with ⚠; those components keep showing their last copy. **Embed in the assembly** drops the link.

### Changed

- Faster assemblies with repeated parts (FR-ASM-031): each part is analysed once (B-rep faces, edges and exact values) and every component of it gets a moved copy, instead of analysing each instance's mesh again.

## [1.73.0] - 2026-11-08

### Added

- **Parts-only bill of materials** (FR-ASM-024, FR-DRW-030): select the parts list on an assembly drawing and switch List to Parts only. It then lists the parts inside sub-assemblies instead of the sub-assemblies, with the same part used in several places on one row, and the balloons on that sheet follow its numbering.
- **Stacked balloons**: select a balloon and pick Stack another item. The extra items stack under it in touching circles and share one leader, which leaves from the circle nearest the part. Auto balloon skips items already in a stack.
- The GOST 2.104 title block takes the **technical control** and **standards control** signatures and the **letter** (one character per cell), typed in the sheet panel or by double-clicking the cell.

### Changed

- A surface finish symbol placed on a slanted or vertical edge now stands on that edge, readable from the bottom or the right of the sheet (ISO 1302).

## [1.72.0] - 2026-11-08

### Added

- More surfaces (FRS 9.11, FR-FT-100) in Surface ▾: **Revolved Surface** turns the curves of a sketch about one of its lines (angle, reverse); **Lofted Surface** runs an open surface through profile sketches, open or closed chains, smooth or ruled; **Trim Surface** cuts a surface with a plane, a flat face or another surface and keeps the piece you click (the larger one if you don't).
- **Filled Surface** patches a closed opening of a surface body, the one next to where you click, and sews the patch on unless Merge result is off. **Extend Surface** grows a one-face surface past all its edges by a distance, following its own shape.
- **Delete Face** has a new option, **Delete (leave a surface)**: the faces leave the solid and the rest of it becomes an open surface body, ready to patch, knit or thicken.

### Fixed

- A solid turned into a surface (or deleted) by one feature came back when a later feature was added or edited.

## [1.71.0] - 2026-11-08

### Added

- **Assembly drawings** (FR-DRW-030): New drawing with an assembly open draws the assembly with exact hidden lines, every shown component placed; dimensions and annotations work on it as on a part, and the drawing follows the assembly when it changes.
- **Bill of materials** (Annotate ▾): the parts list goes on top of the title block with the header at the bottom, one row per part or sub-assembly with its part number, description and quantity (pattern instances counted). Its rows come from the assembly, so they update with it; the column headings can be renamed.
- **Balloons**: click an edge of a component, then place the balloon; it shows the part's item number from the BOM and keeps it when the assembly changes. **Auto balloon** numbers every part seen in the selected view, on its longest visible edge, spread around the view.

## [1.70.0] - 2026-11-08

### Added

- Surfaces (FRS 9.11, FR-FT-100), in the new Surface ▾ menu: **Extruded Surface** sweeps every curve of a sketch, open or closed, into open surfaces (depth, mid plane, reverse); **Planar Surface** fills a closed sketch; **Offset Surface** copies faces of solids or surfaces at a distance, or in place at 0. Surface bodies show in the view and can be picked, but have no volume and stay out of mass properties.
- **Knit Surface** sews surface bodies along their shared edges within a tolerance; **Create solid** turns surfaces that close a volume into a new solid body.
- **Thicken** grows a surface body into a solid to side 1, side 2 or both, merged with the body unless Merge result is off. The panels show the result live while you pick and type.
- **Move Face** can now translate faces by X/Y/Z (only the part of the move along each face's normal changes a flat face) or rotate them about an edge of the face, besides offsetting them (FR-FT-101).
- **Replace Face** (Surface ▾) replaces flat faces of a solid with a surface body: the faces around them grow or shrink to meet it, and later features keep the face's name (FR-FT-101).

## [1.69.0] - 2026-11-08

### Added

- **Geometric tolerances** (FR-DRW-023, Annotate ▾): feature control frames to ISO 1101 / ASME Y14.5 with all 14 characteristics, drawn from lines and arcs so they look the same in every export. Click an edge first for a leader, or place the frame on its own. Select it to pick the characteristic, a Ø tolerance zone, the maximum or least material condition, up to three datums, and to add more rows.
- **Datum features**: click an edge (or a hole's circle), then place the framed letter; the filled triangle sits on the edge and the letters run A, B, C… across the drawing.
- **Surface finish** (ISO 1302): click on an edge to put the symbol on it, away from it for a leader, or on empty space for a free symbol; any process, material removed or not removed, with the roughness and the production method.
- **Revision table and general tables** (FR-DRW-024): the revision table goes in the frame's top-right corner and grows to the left; Add revision fills in the next letter and today's date. General tables take any number of rows and columns. Cells are edited in the panel; headers that you leave alone follow the interface language.
- **GOST 2.104** title block (form 1, 185 × 55) and frame, beside ISO and ANSI.
- **PNG export** of the sheet at 300 dpi, with the resolution recorded in the file.
- Annotations whose model edge disappears after a part change are framed in orange on screen (FR-DRW-026); a datum keeps its letter, a hole callout shows "?".

## [1.68.0] - 2026-11-08

### Added

- **Dimensions on drawings** (FR-DRW-021): **Dimension** (D) works like a CAD app's Smart Dimension. Click a line for its length, a circle for its diameter (an arc for its radius), two points (corners or circle centres) for the distance between them, a point and a line or two parallel lines for the square distance, or two lines at an angle for the angle; the dimension follows the cursor as a preview, and the side you move to makes it horizontal, vertical or aligned. Edges highlight under the cursor and corners snap.
- Dimensions are drawn to ISO 129: thin extension lines with a gap, filled arrows (outside when there is no room), 3.5 mm text above the line, reading from the bottom or the right. Select a dimension by its text to drag it, change its direction, decimals, prefix and suffix, type text over the value, or give it a tolerance: ±, deviations (stacked), limits, or an ISO 286 fit such as H7.
- Dimensions are associative (AT-P5-3): they hold on to the model's edges by the names of the faces they join, so after the part changes they find their edges again and show the new values.
- **Model items** (FR-DRW-020, Annotate ▾): the part's driving sketch dimensions and extrude depths go into the view where each reads best (looking square at its sketch, or for a depth, from the side), once each, outside the view.
- **Hole callouts** (FR-DRW-022, Annotate ▾): click a hole's edge, then place the callout. The text comes from the hole feature (count, diameter, depth or THRU, thread, counterbore and countersink), or from the cylinder for other holes; it can be typed over.
- **Centre marks and centrelines** (FR-DRW-023): drawn automatically on round holes and bosses seen end-on and on cylinders seen from the side, in the centre line type; a view setting turns them off.
- **Notes** (Annotate ▾): text on the sheet or on a view (it moves with the view), with a leader when an edge is clicked first.
- Annotations export to PDF, SVG and DXF (ANNOT and CENTER layers) and follow the interface language, with a decimal comma in Russian.

## [1.67.0] - 2026-11-08

### Added

- Collision detection while dragging components: tick it in the Move panel and a drag stops where the component would enter another, even on a fast drag (FR-MATE-002).
- Inferred mates: hold Alt while dragging a component by a face and drop it on a face of another component; a cylinder on a cylinder makes a concentric mate, a flat face on a flat face a coincident one (FR-MATE-007).
- Direct editing on any body, imported ones too (FR-FT-101): **Move Face** pushes flat faces out or in along their normals (the new side faces merge into the faces next to them), and **Delete Face** removes faces and heals the gap from the faces around them. Both are in the Sweep ▾ menu.

## [1.66.0] - 2026-11-08

### Added

- **Section views** (FR-DRW-012, AT-P5-2): Section ▾ in the drawing workspace draws a horizontal, vertical or two-point cutting line on a view; the line follows the cursor and snaps to circle centres, line ends and midpoints. Then the section view follows the cursor on the side it looks from, lined up with its parent, and a click places it. The cut faces are hatched (spacing and angle per view), the parent shows the cutting line with thick ends, arrows and letters, and the view is labelled SECTION A-A. Flip direction looks from the other side.
- **Detail views** (FR-DRW-013): click the centre of a circle on a view (it snaps too), then its radius, then place the view. It shows the parent's lines (and hatching) clipped to the circle at twice the parent's scale, with DETAIL B and its scale under it, and the circle and letter on the parent. The radius can be typed in the view's properties.
- **Auxiliary views** (FR-DRW-014): click a straight edge of a view, then place the view square to it; it stays lined up and the parent gets a lettered arrow.
- Section, detail and auxiliary views are listed under their parent in the drawing tree, drag only along their viewing direction, carry a letter that can be changed (the next free letter, skipping I, O and Q) and export to PDF, SVG and DXF (hatching on its own HATCH layer).

## [1.65.0] - 2026-11-07

### Added

- Advanced mates: limit distance and limit angle (a range, so they keep the freedom inside it), symmetric (two faces or axes mirrored in a plane) and width (a tab centred in a slot, between two faces or on a cylinder's axis), in the Mate panel's Advanced mates group (FR-MATE-004).
- Display states: named sets of visibility, colour and transparency per component, added from the assembly's right-click menu and switched in the tree's Display states folder (FR-ASM-025).
- Component transparency from the right-click menu.
- Open part from an assembly component: the part opens in the modeller with a Return to assembly bar, and the edit comes back to the assembly as one undo step, with its mates kept (FR-ASM-007).
- Sub-assemblies: a saved assembly inserted as a component moves as one rigid piece, with its parts listed under it in the tree, and counts in mass properties, interference and STEP export (FR-ASM-001/006).
- Replace component with another part, assembly or STEP/IGES/BREP model; mates keep the faces they find by name and a warning counts the ones that could not (FR-ASM-008).
- Suppress and unsuppress components, and per-component colour, from the tree's right-click menu.
- BOM as top-level items or parts only; parts only counts parts inside sub-assemblies together with the same parts at the top (FR-ASM-024).

## [1.64.0] - 2026-11-07

### Added
- **Drawings** (FRS section 11, FR-DRW-001/002/003/010/011/016/030/031). **New drawing** in the New ▾ menu opens a drawing of the open part or STEP / IGES / BREP model in its own workspace. It starts with the **standard 3 views** (front, top and side, lined up) at a standard scale that fits the sheet.
- **Model view ▾** places any orientation (the six sides, isometric, or the current 3D view). The view follows the cursor with its real lines as a preview, as in other CAD apps. After the click, moving around it and clicking adds **projected views** in first or third angle (diagonal ones give isometric views); Esc or ✓ ends.
- Views are computed by OpenCASCADE's exact hidden-line removal in a worker. Lines and arcs stay exact, hidden edges are dashed, and back edges that lie under visible ones are left out. Per view: scale (sheet, parent's or own), display style (hidden lines dashed, removed, or wireframe), tangent edges (visible, thin or removed) and an optional label.
- Drag views to move them: projected views follow their parent, and a side or top view only slides along its alignment.
- **Sheets**: A4–A0 and ANSI A–E, landscape or portrait, first angle (ISO) or third angle (ANSI), with a frame, zone marks and an ISO 7200 or ANSI title block. The title block fills itself from the part (title, part number, revision, author, material, mass from the part's material) and from the sheet (scale, size, sheet n/m); every field can be typed over. Double-click the title block to edit it. More sheets go in tabs below the sheet.
- A drawing of a modelled part is associative: change the part and the views update.
- **Save** (Ctrl+S) writes a `.mcaddrw` file that holds the model too, so it opens on its own. **Export**: PDF of all sheets at their real size (vector, with an embedded DejaVu Sans font, so Cyrillic text works), SVG or DXF R12 of a sheet (millimetres, one layer per line type with HIDDEN and CENTER linetypes), and printing at 1:1 through the browser (Ctrl+P). Undo and redo cover every change.

## [1.63.0] - 2026-11-07

### Added
- **Interference detection** (FR-ASM-020, AT-P4-4) in the assembly bar: every pair of shown components whose solids overlap, with the overlap volume, listed in the panel and drawn red in the view (click a pair to pick it out). Option to treat touching faces as interference.
- **Bill of materials** (FR-ASM-024, AT-P4-5): one row per part with item number, part number, description, material, quantity and mass, and CSV export.
- **Assembly STEP export** (AT-P4-6): a STEP assembly with each part once and one named instance per shown component, in place; it reopens in the viewer with the same placements.
- **Component patterns** (FR-ASM-022): **Pattern** makes linear copies of components along a flat face's normal or a cylinder's axis, or circular copies about a cylinder's axis (count, spacing or total angle with equal spacing, reverse). The copies are previewed see-through before ✓, follow their seeds, are listed under the pattern in the tree and counted in the BOM.
- **Exploded views** (FR-ASM-023): **Explode** builds a named view in steps (components, direction, distance), with **Auto explode** to start from; the view explodes and collapses animated from the Exploded views folder in the tree, and is saved in the assembly.

## [1.62.0] - 2026-11-07

### Added
- **Assemblies** (FRS 10: FR-ASM-001..005, FR-MATE-001/002): **New assembly** in the new ▾ menu beside New part, and on the start card. **Insert component** places a MöbiusCAD part or a STEP, IGES or BREP model; the first one is fixed at the origin, the next float beside it, and the same part inserted again shares its source. Drag a floating component in the view, or type its position and rotation in **Move component**. The assembly tree marks fixed (f) and floating (-) components and hides, fixes/floats and deletes them; undo and redo; mass properties of the whole assembly; save and open `.mcadasm` files (the parts are embedded), also from the vault.
- **Mates** (FR-MATE-003/006/008/009, AT-P4-1..3): **Mate** picks a flat or cylindrical face on each of two components and previews the likely mate at once (quick mate). Coincident, parallel, perpendicular, tangent, concentric, lock, distance and angle, with alignment and flip. The mate solver moves components as little as possible, reports each component's remaining degrees of freedom ((f), (-), (+) or fully defined in the tree, and the assembly's state in the bar) and refuses a conflicting mate without moving anything. Mated components drag only along their free directions. The Mates folder edits, flips, suppresses and deletes mates. When a part's geometry changes, its mates are solved again.

## [1.61.0] - 2026-11-07

### Added
- **Insert part** (FR-BODY-005): **Insert body** also takes a MöbiusCAD part (`.mcadprt`). The part is rebuilt on its own and its result goes in as a body, kept in this part's file (a broken link, as in other CAD apps), with Check and heal available.

### Fixed
- Parts that use reference geometry, holes, patterns, sweeps, body features or any feature beyond sketches, extrudes, revolves, fillets and chamfers can be opened again from `.mcadprt` files. Before this, opening them stopped with "Unknown feature type".

## [1.60.0] - 2026-11-07

### Added
- **Solid Bodies folder** (FR-BODY-001) at the top of the Features tree: every body of the part with **show/hide**, **colour** and **delete** (which adds a Body-Delete/Keep feature); double-click to rename. Bodies are named after the feature that made them and keep their settings through later features. Hidden bodies leave the view but still count in the mass properties.

## [1.59.0] - 2026-11-07

### Added
- **Face fillet and full round fillet** (FR-FT-032): the Fillet panel has a **Fillet type**. A face fillet rounds every edge where face set 1 meets face set 2; a full round replaces the centre faces between two parallel side faces with a half round tangent to both (the radius is half the gap). Both preview live.
- **Scale** (FR-BODY-006), in the **Sweep ▾** menu: scales the picked bodies (all when none are picked) about their centroid or the origin, uniformly or per axis. Faces keep their names, so later features still find them.

## [1.58.0] - 2026-11-07

### Added
- **Insert body** (FR-FT-130/131, AT-P3-4), in the **Sweep ▾** menu: a STEP, IGES or BREP file goes into the part as an **Imported** feature (kept in the part file, so it opens without the original). **Check and heal** sews faces whose edges are closer than the tolerance, fixes the shape and closes shells into solids, and reports free edges and validity before and after. A file with faces but no solids is healed from the start. The imported body joins the part as its own body.

## [1.57.0] - 2026-11-07

### Added
- **Multibody parts** (FRS 9.10). Extrude and revolve bosses have **Merge result** (on by default); off makes a new body. New in the **Sweep ▾** menu: **Combine** (add, subtract the tools from a main body, or keep the common part), **Split** (cut bodies by a plane into separate bodies; split and combine back keeps the volume, AT-P3-3), **Body-Move/Copy** (translate and rotate about an axis, or copy) and **Body-Delete/Keep**. Bodies are picked by clicking any face of them, and the panels show how many bodies the part has.
- **Variable radius fillet** (FR-FT-032): each edge goes from a start radius to an end radius, typed in the list or by clicking the callouts at the edge ends.

## [1.56.0] - 2026-11-07

### Added
- **Rib** (FR-FT-062), in the **Sweep ▾** menu. An open line or arc chain sketched beside the part becomes a wall that runs to the body: thickness on the first side, both sides or the second side, **Parallel to sketch** (a corner gusset) or **Normal to sketch** (ribs across a hollow, sketched above it), with **Flip material side**. It goes the way that meets the body and previews live.
- **Split Line** (FR-FT-084), in the **Sweep ▾** menu. A sketch is projected along its normal, both ways, and splits the faces it crosses (or only the faces you click), so each piece can take its own colour, draft or mate. The body keeps its shape.
- **3MF export** (Export → 3MF) for 3D printing: each body as a closed mesh in millimetres with its colour, written in the active coordinate system like the other mesh exports. It reads back into MöbiusCAD as the same solid.

## [1.55.0] - 2026-11-07

### Added
- **Helix/Spiral** (FR-FT-083). In the new **Sweep ▾** menu: a helix on the circle of a sketch, set by pitch and revolutions, height and revolutions, or height and pitch, with start angle, clockwise, reverse direction and taper. It is exact (a line on a cylinder or cone) and drawn in the view while you edit it.
- **Sweep and Cut-Sweep** (FR-FT-080/081). A closed profile sketch, or a **circular profile** of a set diameter that needs no sketch, moved along a helix or a sketch path (lines, arcs, splines joined end to end); Follow path or Keep normal constant. A Ø2 circle along a 10-turn helix gives a spring whose volume matches π·r²·L to 1e-4. The result previews live; a cut shows the material it removes.
- **Loft and Cut-Loft** (FR-FT-082). Through two or more closed profiles in order, smooth or with straight (ruled) sections, optionally closed back to the first. Profiles are picked in the panel; the last two unused sketches are offered first.

## [1.54.1] - 2026-11-07

### Fixed
- The Vault tab could fail to draw for a moment while it re-read the vault (the file list and their status were updated separately). The two are now swapped in together.

## [1.54.0] - 2026-11-07

### Added
- **Converted edges follow the model** (FR-SK-064). Convert entities now adds an **On edge** relation: the copied lines, arcs and circles move with their model edge whenever the part rebuilds, and features made from the sketch follow. When the edge is gone, the relation turns **dangling**: the curve keeps its place and is drawn in olive, the sketch gets a warning in the tree, and the sketch panel offers **Re-attach** (click the new edge, or drag the dangling glyph onto it) or **Delete dangling relations** to keep the curves free.
- **Dimension names** (FR-SK-065). Hovering a dimension shows its full name, such as `D1@Sketch2`, as equations use it. Select one dimension to rename it in the sketch panel; expressions that use it follow, and so do expressions using a renamed sketch. **Show dimension names** puts the names next to the values.
- **Draggable dimension text** (FR-SK-066). Drag a dimension's value to move it; the position is stored with the sketch. Ordinate values move with their row.
- **Edit sketch plane** (FR-SK-007). Right-click a sketch in the tree: pick another plane or flat face, the sketch shows there live in orange, and ✓ moves it. On edge curves on the new plane follow their edges again, or dangle if they no longer resolve.

## [1.53.0] - 2026-11-07

### Added
- **Shared vault on a synced folder** (FR-PDM-070/071). Locks are written as their own records, so two people checking out the same file over a slow sync never overwrite each other. The earlier check-out wins and the later one is shown to both. A check-in over a version someone else checked in meanwhile is refused, and you can **save your work as a new file** or **discard** it. An Admin can **break a lock** (logged with a reason). Shared vaults also keep every file record, so a sync conflict loses nothing.
- **Change requests and change orders** (FR-PDM-053). **Request change…** on a file records a title, the reason, the affected files and who to notify. **Change orders** lists them. **Approve** moves the released files to Change pending, **Reject** needs a comment, and **Close and release** takes every file through review to its next revision together and writes the order number on the released versions.
- **Release packages** (FR-PDM-054). Files released together, or by a change order, are recorded as a package. **Export ZIP** saves those exact versions as `name_revB.ext` files with a list.
- **Notifications** (FR-PDM-061). The **Notifications** button counts what others did since your last visit (check-ins, releases, change orders) and what was addressed to you or your role.
- **Workflow editor** (FR-PDM-035). Edit the states (colour, can be checked out, released, obsolete) and the transitions (next revision, role, comment, released references, required fields), export and import the workflow as JSON, or reset it to the default.

## [1.52.0] - 2026-11-07

### Added
- **Revisions and lifecycle in the vault** (FR-PDM-030..034, 037). Every vault file now has a state: Work in progress, In review, Released, Change pending or Obsolete, shown with a coloured dot in the Vault tab. **Change state** moves a file: Submit for review, Approve, Reject, Change, Submit change and Make obsolete. Approve gives the next revision (A, B, C …) and writes the revision, state, approver and date into a part's properties as a new version. The dialog lists the file and the files it uses in the same state, with what blocks the change and what only warns, before anything is written, so an assembly and its parts can be released together. Only files in Work in progress or Change pending can be checked out. The title shows `v12 · Rev B · Released`.
- **Data cards and numbering** (FR-PDM-040/041). **Data card** edits the part number, description, material, project and any other fields while the file is checked out. Fields can be text, number, date, list, checkbox or user, can be required for release, and map to the part's properties both ways. **New number** takes the next number from the vault's pattern (for example `MC-{YYYY}-{0000}`), and numbers are never reused. New files can be numbered as they are added.
- **References, Contains and Where used** (FR-PDM-020..022, 052). The vault records which files an assembly or drawing uses, and the version each was checked in against. **Contains** shows the tree with quantities, as checked in, latest or latest released, with a bill of materials you can save as CSV. **Where used** shows every file above it.
- **Rename / move, Copy tree and Recycle bin** (FR-PDM-023..025). Renaming or moving a file updates the files that use it, each with a new version. **Copy tree** copies an assembly with the parts you choose into a folder, with a prefix, suffix or find/replace and new part numbers, and points the copies at each other. **Delete** moves a file to the **Recycle bin**, which restores it, and a file still in use cannot be deleted.
- **Search and compare** (FR-PDM-042, 050). Search the vault by name, any data card field, state, revision, who has it checked out, kind, date, or "contains a file with Material = Aluminium 6061", and save searches. **History** compares two versions: data card, added and removed features, changed parameters (old → new), references and BOM changes.
- **Vault settings**: revision scheme (letters with or without I, O, Q, S, X, Z, numbers, ESKD letters or your own list, with optional pre-release revisions X1, X2 …), numbering pattern, data card fields, and user roles for a shared vault (Designer, Checker, Approver, Admin).

## [1.51.0] - 2026-11-07

### Added
- **Ordinate and centerline diameter dimensions** in the sketcher (FR-SK-063). Horizontal and Vertical ordinate, in the Dimension ▾ menu, dimension a row of points from one base: click the base, where the values go, then each point. The base shows 0. A dimension from a centerline to a point or a parallel line, placed on the far side of the centerline, becomes a ⌀ diameter (twice the distance), as a CAD app does for revolve profiles.

### Changed
- Polygon moved into the Rectangle ▾ menu of the sketch toolbar (still on G), so the toolbar keeps to two rows with the new Dimension ▾ menu.

## [1.50.0] - 2026-11-07

### Added
- More sketch relations (FR-SK-051). **Intersection** keeps a point where two curves cross: select the point and two lines, circles, arcs or ellipses. **Merge points** appears when two points are selected and joins them into one. The second point is replaced by the first in every curve, relation and dimension, and a curve left with no length goes. The "along X/Y of another point" relation is the existing Horizontal / Vertical on two points.
- **Heat-set insert** holes in the hole command, for brass threaded inserts melted into 3D-printed plastic. Sizes M2 to M8 fill a straight, flat-bottomed hole at the insert makers' usual diameter (M3: Ø4.0 mm), 1 mm deeper than the insert. The panel shows the insert length and the least wall to leave around the hole.

## [1.49.0] - 2026-11-07

### Added
- **Intersection curve** in the sketcher (FR-SK-036), in the Offset ▾ menu. Click model faces, and the curves where the sketch plane cuts them are added to the sketch, fixed in place like converted edges. Flat faces give lines, and round faces square to the sketch give circles or arcs on their exact radius. Any other face gives a spline through the cut.

## [1.48.0] - 2026-11-07

### Added
- **Sketch assistant** (FR-SLV-009). When a sketch is over-defined, for example after an undo, an equation change or an opened file, the sketch panel now lists the relations and dimensions whose deletion makes it solve again. The conflicting ones are tried first, and pairs are offered only when no single item works. **Show** highlights an option in the sketch, and **Delete** removes it as one undoable step.

## [1.47.0] - 2026-11-07

### Added
- **Offline start** (FR-STO-030). A service worker keeps this version's app files and the STEP reader in the browser after the first visit, so MöbiusCAD starts without a network connection. The full OpenCASCADE build (50 MB, for modelling and exact geometry) is kept the first time it loads. Each release gets its own cache and the old one is removed. The page itself is always fetched fresh when online, so new versions show at once. A one-time note says when offline start is ready.

## [1.46.0] - 2026-11-07

### Added
- **Coordinate system** reference feature (FR-REF-005), under Plane ▾. Pick an origin (a vertex, or a reference point in the tree; the part origin if none), a Z direction and an X direction (a straight or round edge, a flat or round face, or a reference axis). Each direction can be reversed, and X is made square to Z. It shows as a red/green/blue triad. Right-click it in the tree and choose **Use for measurements and export**: positions, ΔX/ΔY/ΔZ, the centre of mass in Mass properties and STL/OBJ/glTF exports are then in that frame. The frame follows the model through rebuilds.
- Mesh exports (STL, OBJ, glTF) now use the active coordinate system, whichever way it was set.

## [1.45.0] - 2026-11-07

### Added
- **Under-defined analysis** in the sketcher (FR-SLV-010). Select a sketch item and orange arrows show the directions it can still move. A point free in the plane gets four arrows, and a point that can only slide along a line or circle gets two. A fully defined item shows none. The solver works these out from the free motions (null space) of its constraint system.

## [1.44.0] - 2026-11-07

### Added
- **Snapshots** (FR-STO-005). Every save of a part outside a vault also keeps a snapshot in this browser, up to the last 20 per part. The new ▾ next to Save opens **Save as…** and **Snapshots…**. Snapshots… lists them by time and size, with **Restore**, which puts the part back to that save as one undoable step, and **Open as copy**. A vaulted part points you to its History instead.

## [1.43.0] - 2026-11-07

### Added
- **Mass property override** (FR-MAT-004). Part properties has a new "Override mass properties" option for purchased or simplified parts. Enter the real mass in kg and, if you like, the centre of mass in mm. Mass properties then shows those values marked "(overridden)", and the centre-of-mass marker moves to the entered point. Any value left empty stays calculated. The override is saved in the part file.

## [1.42.0] - 2026-11-07

### Added
- **Multiple radius fillet** (FR-FT-031). Tick "Multiple radius fillet" in the Fillet panel and each picked edge gets its own radius field in the edge list. Every edge shows its own callout in the view (R1, R2…), which you can click to type that edge's size. Edges you don't change use the default radius. Unticking it puts every edge back on one radius.

## [1.41.0] - 2026-11-07

### Added
- **More extrude end conditions** (FR-FT-012). **Up to next** stops at the next face the profile meets: a boss fills the gap up to the body, and a cut goes through the material until it first opens into a void. **Up to vertex** ends level with a picked vertex (click near the end of an edge) or a reference point, extruding toward it.
- **Start from** for extrudes (FR-FT-013): the sketch plane, an **Offset** from it (the drag arrow moves with it), a parallel **face or plane**, or level with a **vertex**. It works with every end condition.

## [1.40.0] - 2026-11-07

### Added
- **Vault backup and storage** (FR-PDM-007/008).
  - **Export ZIP** saves the whole vault, or only the latest versions: settings, history, audit trail, stored versions and working files.
  - **Import vault ZIP…** on the Vault tab's start screen turns a backup into a new vault in this browser, so a vault moves between computers.
  - **Storage** lists the space each file takes, with every stored version counted once. **Purge old versions** keeps the last *n* versions of each file. Older versions stay in the history, marked "purged", but their content is deleted. Purges are logged in the audit trail.

## [1.39.0] - 2026-11-07

### Added
- **Local vault** (FRS 12.5, FR-PDM-001…016, 060, P2 first slice). The new **Vault** tab in the left panel creates or opens a vault. A vault can live in this browser's private storage, which every browser has, or in a folder on disk (Chromium). It keeps every version of every file in a hidden `.mcadvault/` folder beside the working files. Each version's bytes are stored once, under their SHA-256. Each file has a record, and every action is appended to an audit log.
  - **Save part to vault** puts the open part in as version 1, checked out to you. **Add files…** vaults any file, such as STEP, PDF, DXF or images.
  - **Check out / Check in / Undo check-out**. A vaulted file is read-only until you check it out: a bar above the feature tree offers Check out, and Save refuses to write over the vault copy. Check in asks for a comment and can keep the file checked out; an unchanged file makes no new version. The title shows the version and the lock, and the file list shows the version, a lock badge with the user, and "modified".
  - **History** lists every version with date, user, comment and size, plus the file's events. From there you can open any version read-only, or **Roll back**, which adds a new version with the old content, so history is never rewritten.
  - **Get latest**, the **Audit trail** (with CSV export) and an **Integrity check** for missing or damaged versions and unused objects.
  - Set your user name at the top of the tab; check-outs also record which browser made them.

## [1.38.0] - 2026-11-07

### Added
- **Modelled (helical) threads** (FR-FT-055). Tick "Modelled (helical) thread" in the Cosmetic thread panel to cut the real thread form into the part, for 3D printing. It cuts a 60° V groove along a helix at the size's pitch over the thread length (or up to the end of the cylinder). Internal threads cut from the tap drill out to the major diameter, and external threads cut from the shaft in to the minor diameter. The groove starts one pitch outside the end face so it runs out cleanly. It takes several seconds to rebuild, so leave it off while you are still designing.

## [1.37.0] - 2026-11-07

### Added
- **Main planes in the view.** The Top, Front and Right planes are now always drawn, faintly, so you can pick them in the view as well as in the tree. Click one away from the model to select it; the context toolbar offers Sketch and Normal to. Hide or show each one from its right-click menu in the tree.
- **Show sketches used by features.** A sketch that an extrude or revolve uses is still hidden by default, as in other CAD apps, but Show in its right-click menu draws it over the body again (Hide puts it away).
- **Normal to button and N shortcut.** Normal to, next to the standard views, and the **N** key turn the view square to the selected flat face, the selected plane or the open sketch; pressing again shows the other side. The point/normal measurement moved from N to **V**.
- **Centre and midpoint inference.** Hovering a circle or arc edge shows its centre, and hovering a straight edge its midpoint, as a faint marker (as in other CAD apps). Move onto the marker to pick it, even when the model hides that point, as at the far end of a hole.

- **Shaded cosmetic threads** (FR-FT-054). Cosmetic threads and tapped holes now show a helical thread texture on the cylinder over the thread's length, as a CAD app's shaded cosmetic threads do, as well as the dashed circles. The stripes follow the thread's pitch.
- **Pinned measurements follow the model.** In a part you are modelling, a pinned measurement remembers the faces and edges it was taken on, by their persistent names, and measures them again after every rebuild, like a CAD app's reference dimension. Widen the block, and the pinned edge length changes with it. If the geometry is gone, the measurement keeps its old value and is marked "out of date".

### Fixed
- **Hole command snapping.** A hole clicked near the origin now lands exactly on it (the origin projected onto the hole's face), and clicks also snap to model vertices, arc centres, midpoints and quadrant points lying on the face. Before, the point was rounded from wherever the cursor hit, so it was a little off.

## [1.36.0] - 2026-11-07

### Added
- **Selection helpers for Fillet and Chamfer** (FR-SEL-005). Right-click an edge while picking edges and choose one of three helpers. Select loop takes the boundary of the face under the cursor that runs through the edge. Select tangency takes the smooth chain. The third helper takes every round edge of the same radius, or every straight edge of the same length, such as all the holes of one size.

## [1.35.0] - 2026-11-07

### Added
- **Spline in sketches** (FR-SK-019), in the Line ▾ menu: click the points the curve passes through. A double-click ends it, and clicking the first point again closes it. It is a smooth (C2) cubic interpolating spline, parametrised by chord length. Its points are ordinary sketch points, so dragging, dimensions and relations on them reshape the curve. Closed splines, or open ones joined to other curves, make regions that extrude, revolve and cut as a single exact B-spline face. Splines also work with sketch mirror, patterns, move, rotate, scale and box selection.

## [1.34.0] - 2026-11-07

### Added
- **Ellipse and partial ellipse in sketches** (FR-SK-018), in the Circle ▾ menu. Click the centre, the end of the major axis, then a point on the ellipse; a partial ellipse also takes a start and an end and runs counter-clockwise. The centre and the two axis points are sketch points, so you dimension and relate them like any other: the solver keeps the minor axis square to the major one and the arc ends on the curve. Points can be made coincident with an ellipse or concentric to it. Ellipses extrude, revolve and cut as exact OCCT ellipses, and they follow sketch mirror, patterns, move, rotate, scale and box selection.

## [1.33.0] - 2026-11-07

### Added
- **Hole favourites** (FR-FT-056): in the Hole panel, Save as favourite keeps the current definition under a name. That covers the type, size, fit, diameters, counterbore or countersink, thread depth and end condition. Choosing a favourite applies it in one step, and Delete favourite removes it. Favourites are kept in this browser and work across parts.

## [1.32.0] - 2026-11-07

### Added
- **Cosmetic thread** (FR-FT-054): pick a round edge of a hole or a shaft. The feature works out whether the thread is internal or external, fills in the nearest ISO metric size (matched by tap drill for holes and by nominal diameter for shafts) and draws the thread as dashed circles. Internal threads show the major diameter and external ones the minor diameter. The length runs to the end of the cylinder or is set by a value. The geometry is unchanged.

### Fixed
- A revolve set to Up to face or plane now counts the plane or face as its parent, so reordering and parent marks take it into account.

## [1.31.0] - 2026-11-07

### Added
- **Tangent propagation** for Fillet and Chamfer (FR-SEL-005): clicking an edge also picks the edges that run on smoothly from it, such as the whole rounded outline of a plate. It is on by default, as in other CAD apps, and there is a checkbox for it in the panel.
- **Feature tree filter** (FR-HIS-011): type in the box above the Features tree to show only the features whose name matches. A folder stays visible while any of its features match.

## [1.30.0] - 2026-11-07

### Added
- **Folders in the Features tree** (FR-HIS-009): right-click a feature and choose Add to new folder, or add it to the folder of the feature above or below. A click on the folder opens or closes it (also Enter, ← and →), double-click or F2 renames it, and deleting a folder keeps its features.
- **Freeze bar** (FR-HIS-024): Freeze up to here on a feature's menu keeps that feature and everything above it as built; they are not rebuilt and can't be edited, suppressed, deleted or moved until you choose Unfreeze all. Features below the bar still rebuild on the frozen body.

## [1.29.0] - 2026-11-07

### Added
- **Linear and circular sketch patterns** (FR-SK-038): select sketch entities and click Linear pattern or Circular pattern in the sketch toolbar. A property panel sets spacing, instances and angle for one or two directions, or the centre, instances and total angle (equal spacing or a fixed step); the green preview updates as you type. Each copy keeps an equal relation to its seed (lines in a linear pattern also stay parallel). A lone point selected with the entities is taken as the circular pattern's centre.
- **Move, copy, rotate and scale sketch entities** (FR-SK-039): Move (delta X/Y), Rotate (centre and angle) and Scale (centre and factor) with the same live preview. Copy adds transformed copies; in place, Keep relations decides whether relations and dimensions to the rest of the sketch stay (and pull back) or are removed. Dimensions inside a scaled selection scale with it.
- **Revolve options** (FR-FT-022): Revolve type Blind, Mid plane or **Up to face or plane** (a flat face or plane through the axis; the revolve stops where the profile first meets it), **Direction 2** with its own angle, and **Thin feature** (a wall inside, outside or centred on the profile).

## [1.28.0] - 2026-11-07

### Added
- Extrude end conditions (FR-FT-012): **Offset from surface** stops short of a face or plane by a distance (or goes past it, reversed), and cuts get **Through all - both**.
- **Draft while extruding** (FR-FT-014): the side faces taper inward or outward by an angle, for blind and mid-plane extrudes.
- **Thin feature** (FR-FT-015): an extrude can make a wall of a set thickness along a closed profile, inside it, outside it (rounded outer corners) or centred on it.

## [1.27.0] - 2026-11-07

### Added
- **DXF into a sketch** (FR-SK-040, AT-P2-5): the DXF button in the sketch toolbar imports lines, arcs, circles and polylines (bulges become arcs) into the open sketch, scaled from the file's units. Shared end points join, so closed outlines extrude straight away.
- **Sketch mirror** (FR-SK-037): select entities and the line to mirror about, then click Mirror. The copies are tied to the originals with symmetric relations (circles also equal), so they follow when the originals change.

### Fixed
- A sketch region with a hole inside it (a circle in a rectangle, say) could extrude with the hole's volume added instead of removed. Hole contours are now always wound against the outer one.

## [1.26.0] - 2026-11-07

### Added
- **Configurations** (FR-CFG-001/002): variants of a part from ◇ at the top of the Features tree. Each keeps its own dimension and parameter values, instance counts, variables, suppressed features and material; switching rebuilds the part, and undo can switch back.
- **Reorder features** (FR-HIS-006): drag a feature in the tree onto another, or press Alt+↑/↓. A sketch used only by the moved feature goes with it. A move that would put a feature before something it uses is refused with the reason.
- **Parent/child marks** (FR-HIS-007): with a feature selected, ↑ marks the features it uses and ↓ the ones that use it.

## [1.25.0] - 2026-11-07

### Added
- **Equations** (FR-PAR-001..005): global variables (length, angle or plain number, with a comment) in a panel opened from Σ at the top of the Features tree. Any value box takes a variable's name or an expression of them, like `Width/2 + 5`.
- **Draft** (FR-FT-061): tapers the picked faces by an angle about a neutral plane (a flat face or a plane); the faces keep their size where they cross it, and Reverse direction tapers the other way.
- Sketch dimensions have names (`D1@Sketch1`) that other values and variables can use.
- Expressions are kept with each value and re-evaluated whenever a variable or a referenced dimension changes; sketches whose dimensions change are solved again. Circular references and unknown names are shown as errors next to the variable.

### Fixed
- Hole command: clicks made before the face's frame is ready are no longer lost (only one of two quick clicks became a hole).
- Input errors such as an unknown name are translated in the Russian interface.

## [1.24.0] - 2026-11-07

### Added
- **Hole command** (FR-FT-050..053): simple, counterbore, countersink and tapped holes, blind (with a 118° drill point or a flat bottom) or through all. Click a flat face, then click where each hole goes; click a hole again to remove it.
- ISO metric sizes M2–M24 (FR-FT-051) fill the sizes: ISO 273 clearance holes (close, normal or loose), counterbores for ISO 4762 cap screws, 90° countersinks for ISO 10642, and tap drills. Typing a size makes the hole custom.
- Tapped holes show a dashed **cosmetic thread** at the major diameter and keep the thread size, pitch and depth.
- Holes can be patterned and mirrored like other cuts.

## [1.23.0] - 2026-11-07

### Added
- **Shell** (FR-FT-060): hollows the body to a wall thickness, inward or outward; click the faces to leave open, or none for a closed hollow body.
- **Linear pattern** (FR-FT-070): copies of extrudes, cuts, revolves, mirrors or patterns along one or two directions (an edge, a face's normal or a reference axis), with spacing, instance count and instances to skip.
- **Circular pattern** (FR-FT-071): copies about an axis (a round edge or face, a straight edge or a reference axis), spread equally over an angle or at a set angle apart.
- **Mirror** (FR-FT-072): mirrors the picked features, or the whole body when none are picked, about a plane or flat face.
- Copies that miss the body, or land where material is already gone, are skipped with a warning listing them (FR-FT-075). Pick the features to copy by clicking their faces or their rows in the tree; the pattern tools share a ▾ button on the feature bar.

### Fixed
- The header refits its tools when the text inside it changes (the open file or its status), not only when the window is resized, so it no longer overflows at 1280–1366 px.

## [1.22.0] - 2026-11-07

### Added
- **Context toolbar** (FR-UI-026): clicking a face or an edge of a part opens a small bar by the cursor, as in other CAD apps: Sketch and Normal to on a flat face, Fillet and Chamfer on an edge (they start with that edge), and Edit sketch / Edit feature for the feature that made it. It fades as the pointer moves away.
- **Selection filter** (FR-SEL-003): F5 or the Filter button turns faces, edges or vertices off so clicks pick only what is wanted, in measuring and modelling alike; Clear resets it.
- **Select other** (FR-SEL-004): Alt+click picks the face hidden behind the one under the cursor; Alt+click again at the same spot for the next.

## [1.21.0] - 2026-11-07

### Added
- Reference **Axis** (FR-REF-003) from a straight edge, a cylindrical or conical face, or two planes, and reference **Point** (FR-REF-004) at a vertex, an arc or circle centre, a face centre or an edge midpoint. Both sit under the Plane ▾ flyout, show in the tree and can be hidden.
- **S shortcut bar** (FR-UI-025): press S to open the most-used commands at the cursor, sketch tools in a sketch and features otherwise.
- **Box selection** in sketches (FR-SEL-002): drag left to right to select what lies fully inside, right to left to also catch what the box crosses.

### Changed
- S no longer switches to Select in a sketch; Esc does.

## [1.20.0] - 2026-11-07

### Added
- Sketch **Slot** (W, FR-SK-017): two centres, then the width; two lines and two end arcs, tangent and equal, on a construction centre line.
- Sketch **Extend** (E, FR-SK-031) lengthens a line or arc to the next curve, and **Split** (FR-SK-032) cuts it in two where you click.
- Sketch **Chamfer** (FR-SK-033): bevels the corner of two lines by the distance set in the panel.
- **Offset entities** (O, FR-SK-034): offsets a circle, or a whole chain of joined lines and arcs, to the cursor's side with a live preview; corners are re-joined and arcs stay concentric.
- **Convert entities** (FR-SK-035): copies the model edges you click, or all edges of a face, into the sketch as fixed lines, circles and arcs.

### Changed
- The sketch toolbar groups related tools behind a ▾ flyout, as in other CAD apps (Rectangle, Circle, Arc, Trim/Extend/Split, Fillet/Chamfer, Offset/Convert); each button shows the last tool picked from it, and Dimension sits next to Select. The bar wraps instead of running under the view cube.

## [1.19.4] - 2026-11-07

### Added
- Revolve angle handle: an orange arc about the axis with a grip at the end angle. Drag it round the axis to set the angle (1° steps, Shift for 0.1°, up to a full turn; Mid plane sweeps both ways). Selecting a revolve in the tree and dragging its grip edits it at once as one undo step, like the extrude arrow.
- Cut preview: while a cut (extrude or revolve) is open, the material it removes is shown as a see-through yellow body with its outline, as in other CAD apps.

### Fixed
- Dragging a handle keeps working when the pointer leaves the 3D view; the release is no longer lost.

## [1.19.3] - 2026-11-07

### Changed
- Feature panels are laid out like a CAD app's property panel: ✓/✕ at the top, then titled groups (Extrude: From, Direction 1, Direction 2; Revolve: Axis of revolution, Direction 1, Profile; Fillet and Chamfer: Items, Parameters, Options; Plane: First reference, Placement).
- Fillet and Chamfer list the picked edges ("Edge 1", "Edge 2"…) with a remove button on each, and show the whole new rounded or bevelled face as a see-through yellow ghost over the body.
- An extrude or revolve being edited shows its new faces tinted yellow, as a preview.
- While drawing in a sketch, a label at the cursor gives the live size (length and angle, radius, width × height).

### Fixed
- A value being typed in a feature panel is no longer put back to the old one when a rebuild finishes before Enter is pressed.

## [1.19.2] - 2026-11-06

### Fixed
- Fillet and Chamfer preview live again, CAD app style: while edges are picked on the body, the new faces show in see-through yellow and a callout at the first edge gives the radius or distances; it follows every change of edges or size. A size that does not fit shows its error in the panel at once.

## [1.19.1] - 2026-11-06

### Fixed
- **New part** on the start screen hides the start card at once, instead of leaving it up until the geometry kernel has loaded.

## [1.19.0] - 2026-11-06

### Added
- Drag to extrude or cut: an orange arrow on the model sets the depth of an Extrude or Cut with the mouse while its panel is open, with a live preview and the value beside the arrow (Shift: finer steps). Select an extrude in the tree and drag its arrow to change it at once, as one undo step (FRS FR-FT-017, FR-UI-027).
- Reference planes (**Plane**): offset from a standard plane, a flat face or another plane, or at an angle about a straight edge. Sketches go on them like on the standard planes, and they are drawn in the view (FR-REF-002).
- Extrude and Cut **Up to face or plane**, and **Flip side to cut** to keep the material inside the profile (FR-FT-011, FR-FT-016).
- Chamfer with two distances, or a distance and an angle, with a flip of the measuring face; Fillet **Keep features that fit** skips edges it cannot round and says how many (FR-FT-034, FR-FT-040).
- Sketch tools: 3-point circle, 3-point arc, polygon (3 to 64 sides on a construction circle), trim up to the nearest crossings, and sketch fillet with tangent relations and a radius dimension; the sketch panel lists every relation with select and delete (FR-SK-014..016, 030, 033, 055).
- Feature tree: rollback bar (drag it, or use the arrow keys), F2 rename, a right-click menu (edit, edit sketch, rename, suppress, hide plane, roll back, delete), sketches nested under the feature that uses them, the selected feature's faces highlighted in the view, and warnings shown in amber (FR-HIS-002..008).
- Part properties (double-click the part name): name, title, part number, description, revision, author, material and colour. The material presets the mass panel, which now lists the principal moments and axes of inertia of a modelled part from the exact geometry (FR-DOC-007, FR-MAT-001..003).
- An empty part shows buttons to start a sketch on Top, Front or Right (FR-HLP-005).
- Views: Ctrl+1 to Ctrl+7 for the standard views, Ctrl+8 normal to the sketch or the selected flat face (again for the other side); Ctrl+B rebuilds and Ctrl+Q rebuilds everything with a fresh kernel (FR-UI-030/031, FR-HIS-020).
- Leaving a sketch makes its edits one undo step on the part (FR-UND-003); starting Extrude from inside a sketch leaves the sketch and uses it (FR-SK-004); an edge picked with Smart measure is taken by Fillet and Chamfer (FR-SEL-006).

### Changed
- New sketches and features go in at the rollback bar.
- Clicking a face picks it even where a standard plane is drawn in front of it.

## [1.18.0] - 2026-11-06

### Added
- Part modelling, the first slice of the parametric modeller in [docs/FRS-modelling.md](docs/FRS-modelling.md) (phases P0 and P1). **New part** (the page icon next to Open, or on the start screen) starts a part with a feature history; the **Features** tab lists the origin planes, sketches and features, and a command bar over the view holds the commands, CAD app style, with ✓ / ✕ in the corner of the view.
- Sketcher on Top (XY), Front (XZ), Right (YZ) or any flat face: lines, corner and centre rectangles, circles, arcs and points, with snapping and automatic horizontal, vertical and coincident relations. Smart dimensions take units and arithmetic (`25.4 mm`, `1in`, `100/3`, `30deg`). Relations: coincident, horizontal, vertical, parallel, perpendicular, collinear, equal, tangent, concentric, midpoint, symmetric, fix, plus construction geometry. A constraint solver shows free (blue), fully defined (black) and over-defined (red) geometry and the degrees of freedom left, and geometry can be dragged.
- Features: Extrude and Cut (blind, mid plane, through all, second direction, reverse), Revolve (boss or cut, any angle, around a sketch line), Fillet and Chamfer on edges picked in the view (a face picks all its edges). The view previews the result while values are typed. Faces and edges keep their names through edits, so changing an early feature rebuilds the later ones on the moved faces.
- Edit any feature by double-clicking it, suppress or delete it (dependent features are named first), undo and redo every step (Ctrl+Z / Ctrl+Y, 200 steps).
- Part files: **Save** (Ctrl+S) writes a `.mcadprt` file (a zip with the feature history as JSON, stable for version control), and Open reads it back. **STEP** exports the solid. Unsaved changes are kept in the browser and offered for recovery on the start screen after a crash or a closed tab.
- Modelled parts use the existing tools: Smart measure, sections, mass properties and exports work on them with exact geometry.
- The geometry kernel is full OpenCASCADE (opencascade.js) in a worker, which keeps the part's history cached so edits near the end rebuild fast; a worker that crashes or grows too large is restarted from the document.
- Unit tests for the kernel, the sketch solver, expressions and documents (`npm run test:unit`, run in CI), and modelling checks in the smoke test.
- Help has a Modelling page, and the new interface is in Russian too.

### Changed
- The X_T parser from parasolid-kit is now kept in this repository (`native/xt-core`) instead of being fetched from GitHub at build time, so it can be fixed here. It reads all test files exactly as before.

## [1.17.0] - 2026-11-06

### Added
- Section button: press **Section** in the header and click a face. A flat face puts the plane on that face; a cylinder cuts through its axis, square to the view. The face under the pointer is highlighted while choosing and Esc cancels. The plane's sheet and drag arrows are anchored at the click instead of the model centre.

## [1.16.0] - 2026-11-06

### Added
- SLDPRT parts (.sldprt) and assemblies (.sldasm) open directly, with no other CAD app needed. MöbiusCAD reads the X_T model stored inside each part and rebuilds it as exact geometry (planes, cylinders, cones, spheres, tori, fillets, B-splines and intersection curves), so measurements, sections, mass properties and STEP export all work as on a STEP file. Parts made from imported STEP bodies and files from before 2015 open too.
- Assemblies are put together from their component list with each part's placement, sub-assemblies included, and keep their tree and part names. Drop the assembly with its part files, or drag the whole folder onto the window; parts that are missing are named in a notice and left out.
- When a file has no geometry that can be read, the file's own preview picture is shown instead.
- The X_T reader is parasolid-kit (MIT / Apache-2.0), compiled to WebAssembly (about 190 KB compressed) and loaded only when an SLDPRT/SLDASM file is opened.

## [1.15.0] - 2026-11-06

### Added
- Drag arrows on section planes. A new section plane appears as a see-through sheet with two arrows along its normal, one on each side, at the middle of the cut. Drag either arrow to slide the plane through the model; the caps, cut curves, cut area and the offset in the Section panel follow live, and the camera stays put. The arrows keep the same size on screen at any zoom and turn orange under the pointer. **↕** on a plane brings them back after Esc, and **⟳** swaps them for the rotation rings.

## [1.14.1] - 2026-11-06

### Changed
- One header row. The measuring tools and the right-panel pages (Properties, Section, Explode, Mass, Export) moved from the strip under the header into the header itself, next to the display modes, projection and Fit, which are now icons (hover for the name and key). The header stays one row from 1366 px wide, in English and Russian: when space runs short the page labels fold into icons, then the Display label, then the name beside the logo (the logo's tooltip keeps it). Only narrower windows and phones put the tools on a second row.
- A **Display** menu in the header holds what used to be loose controls: **Origin axes** and **Ambient occlusion** (was Axes and AO, now with a short note on what ambient occlusion does), mesh quality, and the measurement units, decimals and colour.

## [1.14.0] - 2026-11-06

### Changed
- Tools are always in view. A tool strip under the header holds every measuring tool (Smart, point–point, min distance, radius, diameter, centre–centre, edge length, angle, 3-point angle, point / normal, bounding box, note), the right-panel pages (**Properties**, **Section**, **Explode**, **Mass**, **Export**) and the units, decimals and measurement colour, so nothing needs scrolling to reach. The right panel shows one page at a time instead of a long stack of sections; click the open page again to hide the panel. Labels fold into icons on narrower screens (hover for the name and key), and on phones the strip wraps onto two rows. Adding a section plane from anywhere brings up the Section page.

## [1.13.2] - 2026-11-06

### Changed
- The app version is shown under the MöbiusCAD name in the 3D view's header on screens 1360 px wide and up (1366 px laptops included; it used to need 1600 px). On narrower screens the logo's tooltip shows the name and version.

## [1.13.1] - 2026-11-06

### Changed
- STEP, IGES and BREP files open faster. OpenCASCADE now loads and warms up while the page is idle, so the first file no longer waits for it (a 0.6 MB, 41-part assembly shows in 2.4 s instead of 3.5 s; small parts open about twice as fast), and rebuilding faces and edges from the mesh takes about 40% less time.
- Exact values arrive sooner. The exact-geometry kernel is kept running between files instead of being restarted for each one (its start-up took 4–5 s every time), starts as soon as you pick or drag a file, and on machines with 6 or more cores reads the file alongside the import instead of after it. The part's surface area is now the sum of its exact face areas, saving a second integration. On the same assembly exact values now arrive about 10 s after opening the first file (was 15 s) and about 4.3 s after opening each file after that (was 9.3 s).

## [1.13.0] - 2026-11-05

### Added
- Exact geometry: once a STEP, IGES or BREP model is open, a full OpenCASCADE kernel (opencascade.js, WebAssembly, about 15 MB compressed and cached by the browser) reads the file again in the background and matches its faces and edges to the ones on screen. Volume, centre of mass, surface and face areas, edge lengths, circle and arc radii come from the B-rep from then on, cones and tori are recognised, freeform faces get their real curvature, and the Smart card says where the values come from. There is no switch: measurements just become exact, and the status bar shows when the kernel is ready.
- STEP export (**STEP** in Export): the whole model with its assembly, names and colours, or only the visible parts when some are hidden. PCB sets export the board body (outline, cut-outs, slots and holes, at the board thickness) as a STEP solid from the PCB Export panel.
- Section profile to DXF and SVG: **DXF** and **SVG** buttons on each section plane save its cut curves as a 2D drawing in millimetres (DXF R12 for CAD, laser or waterjet; SVG at 1:1), one layer per part. Lines stay lines, holes become true circles and arcs.
- Notes: the **✎ Note** tool (`T`) places a text note with a leader on the model. Drag the note to move it, double-click to edit it. Notes are saved with the measurements and drawn into PNG exports and the PDF report.
- Open STL, OBJ and 3MF mesh files. Their triangles are grouped into planar and curved faces, so planes, holes (cylinders), spheres, edges and circles can be measured like a STEP model, along with sections, mass properties and the other tools.

## [1.12.0] - 2026-11-01

### Added
- About / Credits in Help (the **About** tab): the logo and version, who made it, links to the blog post, the source on GitHub and this changelog, the libraries MöbiusCAD is built on, and a collapsible list of every open-source package in the build with its version, licence and authors, in both languages. The list is generated by the build from the packages that actually end up in the bundle, so it can't go out of date, and the full licence texts ship in `THIRD-PARTY-LICENSES.txt` next to `index.html`. It ends with the MIT licence and a no-warranty note: measurements come from the tessellated model, so check critical dimensions against the original before ordering parts or boards.

## [1.11.0] - 2026-11-01

### Added
- English / Russian interface. The **EN / RU** button in the header switches every label, tooltip, screen-reader name, hint, result card, measurement list and dialog at once, without reloading or losing the open model or board, and the choice is remembered (the first visit follows the browser language; `?lang=ru` or `?lang=en` in the URL also works). Stored measurements switch too. PDF reports and CSV / JSON exports stay in English.
- Help (the **?** button, `F1` or `?`): sections on getting started, the 3D model view, measuring, the PCB view and all keyboard shortcuts, plus an About page, in both languages.
- First-use tips: a short hint the first time you open a model or board, get a Smart result, measure two holes, add a section, use the 3D board or the tree filter. Each shows once; **Turn off tips** stops them and **Show tips** in Help turns them back on.

### Fixed
- The model view header no longer runs off the right edge between 1024 and 1600 px wide (the theme, help and panel buttons were cut off at 1280 px): below 1600 px it shows the logo without the name, a short **Open** and only **Fit** of the standard views (the others stay on the view cube and keys), with tighter buttons below 1280 px.

## [1.10.1] - 2026-10-31

### Fixed
- 3D board no longer flickers or shows streaky traces while rotating. Each side is now one surface with the copper, solder mask and silkscreen composited into its texture (with mipmaps), instead of stacked layers that fought over depth and thin alpha-tested traces that shimmered. Copper under the mask shows as lighter green, exposed copper stays metallic.

## [1.10.0] - 2026-10-31

### Added
- 3D board view for Gerber sets: a 2D / 3D switch in the PCB header (keys `2` and `3`). The board outline is extruded to the board thickness (1.6 mm by default, set under Board) with its cut-outs and drilled holes, plated holes get copper barrels, and copper, solder mask and silkscreen are drawn on both sides in their physical colours (or the colour picked in the layer list). Drag orbits, right or middle drag pans and the wheel zooms, as in the model view; Fit, zoom and Bottom view work in 3D too, and the layer list still shows and hides layers.
- Measuring on the 3D board: Smart, Point–point, Clearance, Polyline and Area work with snapping on the side you look at (only that side's layers, drills and outline are picked), share the measurement list with the flat view, and PNG export captures the 3D view.
- **Measure as 3D model** (Board panel) opens the board body in the model view, so its tools work on the PCB: thickness, hole diameters and pitch, angles, sections, mass properties, STL / OBJ / glTF export. **Back to PCB** returns to the layers.

### Fixed
- README and package homepage link to the app's new address, aerocat.tech/tools/mobiuscad/.

## [1.9.0] - 2026-10-31

### Changed
- The app is now called **MöbiusCAD** (formerly STEP Viewer): new name in the header, page title, help dialog, PDF inspection report and release titles. The repository, archive name and URL path (`/tools/step-viewer/`) stay the same.

### Added
- MöbiusCAD logo in the header, as the favicon (16/32/48 px), Apple touch icon and in a web app manifest (192/512 px icons), so the app can be installed with its own name and icon.

## [1.8.0] - 2026-10-31

### Added
- UI/UX standards, mainly for the PCB view. Header shows the open file with a status badge (loading, open, error) and stays above everything. The side panels collapse with the hamburger / panel buttons or Ctrl+[ and Ctrl+] (⌘ on macOS), and the state is remembered per screen size.
- Responsive PCB layout: full panels from 1280 px; from 768 to 1279 px the layer panel floats over the board and the tool panel stays docked; below 768 px a bottom navigation bar (Board, Layers, Results, Tools) opens the panels as full-screen sheets.
- Toasts stack in the bottom-right corner: information and success close after 4 s, warnings and errors stay until you dismiss them.
- Dialogs have a blurred backdrop, keep keyboard focus inside, close with Esc and return focus. Help also closes on a backdrop click; "Clear all" measurements now asks in a dialog that a stray backdrop click can't dismiss (PCB and 3D).
- Keyboard access: every PCB control is reachable with Tab and shows a 2 px focus ring; layers reorder with Alt+↑ / Alt+↓; measurement lists use real buttons; the 3D model tree works with the arrow keys, Enter and H; tabs switch with ←/→. Icon buttons, swatches and badges have text labels for screen readers, and form fields are linked to their labels.
- Empty states with an illustration and a call to action for the layer list, the measurement lists and the model tree; skeleton placeholders in the panels when loading takes longer than 300 ms; a spinner on PNG/SVG export, PDF report and mass calculation.
- Inline validation for the density field in Mass properties (red message under the field, announced to screen readers).

### Changed
- Colour tokens meet WCAG 2.1 AA contrast in light and dark themes (muted text, accent, error red #D32F2F). Font stack starts with Inter; PCB panels use 14 px body text. Hover, pressed, focus and disabled states on buttons and fields, with 180 ms ease-in-out transitions; export and clear buttons are disabled while there is nothing to export.

## [1.7.1] - 2026-10-31

### Changed
- PCB layer panel is simpler: each layer has only show/hide, colour and drag-to-reorder. The opacity slider, the per-layer remove button and the "+ Add layers" toolbar button are gone; every layer of an opened set is shown.

## [1.7.0] - 2026-10-31

### Added
- PCB / Gerber view. Open Gerber RS-274X and Gerber X2 layers, Excellon drill files (`.drl`, `.txt`, `.xln`) or a `.zip` of a whole set; several files can be dropped at once and more added later. Layer types come from X2 file functions or common file names (KiCad, Altium/Protel, Eagle). Standard and macro apertures, arcs, regions, clear polarity, step and repeat, G85 and routed slots and inch or metric drill formats are read in a worker, so large sets don't freeze the page (a 10 MB, 270,000-object layer opens in a few seconds).
- Layer panel: visibility, colour, opacity, drag-to-reorder stacking, remove; show or hide all. Dark 2D canvas with zoom to cursor, pan (drag, Space+drag, middle drag, pinch), fit, zoom buttons and a mirrored bottom view.
- Measuring on PCB geometry: Smart (one click: pad aperture and size, track width and length, arc radius and sweep, hole diameter and plating, region area, X2 net, pin and pad function; two clicks: pitch and edge-to-edge clearance), point to point with ΔX/ΔY legs, clearance, polyline length and polygon area. Shift+click a pad, region or closed outline such as the board edge for its exact area, arcs included.
- PCB snapping to corners and track ends, midpoints, pad and hole centres, track edges and the perpendicular foot on a track edge, each switchable; a live tooltip at the cursor; units mm, inch or mil with 0 to 4 decimals.
- PCB measurement list (show/hide, delete, clear, CSV), board summary (size, track and pad counts, holes, smallest hole, narrowest track) and PNG or SVG export of the view with the measurements.

## [1.6.1] - 2026-10-31

### Fixed
- The marker on the first pick of a two-click measurement stays the same size on screen when zooming. It was a solid dot sized to the model, so zooming in grew it into a disc that covered the geometry behind it; it is now a small hollow ring that leaves the picked point and its surroundings visible. The centre-of-gravity marker keeps a constant screen size too.

## [1.6.0] - 2026-10-31

### Changed
- Picking respects what you can see. In Shaded, Shaded+Edges and HLR, vertices, edges, centres and faces hidden behind a body (or behind a section cap) are no longer snapped or highlighted; Wire and X-ray still pick through the model.
- Hover and selection edge highlights hide behind the model in opaque modes instead of drawing through it.
- More accurate snapping in dense scenes: faces under a ring of probes around the cursor contribute their edges, so an edge right beside the cursor is found even when the face under the cursor belongs to another part, and an edge half hidden behind its own body snaps on the half that shows. In X-ray every face along the cursor ray contributes.

## [1.5.1] - 2026-10-31

### Fixed
- Smart measure no longer freezes on two big faces, such as the two sides of a PCB with many holes: face-to-face distance now walks both faces' BVHs and stops as soon as it finds the plane gap. Board thickness on a 4,000-triangle face takes milliseconds instead of about 30 seconds.
- Edge-to-face distance uses the face's BVH too, so a long edge against a big face no longer stalls.

## [1.5.0] - 2026-10-31

### Removed
- Draft angle and wall thickness analysis, along with the Analysis panel. Mass properties are unchanged.

## [1.4.0] - 2026-10-30

### Added
- Every two-point distance (point to point, centre to centre and pitch, edge to edge, point or centre to a line or plane, shortest distance) draws thin red, green and blue ΔX, ΔY and ΔZ legs, each with its own dimension label. The legs follow the active CSYS and appear in PNG and PDF snapshots.
- X, Y, Z axes from the model origin (0, 0, 0), with letters at the tips. Toggle them with "Axes" in the toolbar (remembered).

### Changed
- Orthographic projection is the default; the last choice is remembered.
- The readout card is docked in the bottom-left corner by default; ⇱ floats it beside the measurement.
- Releases can be started from GitHub's Actions tab (Release → Run workflow): it tags `main` itself after the tests pass, so no tag push is needed. The release reuses the CI result of the commit instead of testing again, and CI on `main` now runs every commit at once.

## [1.3.0] - 2026-10-30

### Added
- Smart measure covers the full single and two-entity matrix:
  - Straight edge: midpoint alongside length, direction and ΔX/ΔY/ΔZ. Arc: the normal of its plane.
  - Planar face: perimeter (all loops). Cylinder: length along the axis and a point on the axis.
  - Freeform face: smallest and largest radius of curvature, estimated from the tessellation.
  - Whole part ("⬚ Whole part" in the readout): bounding box, volume, surface area and centre of gravity.
  - Point to straight edge or plane: perpendicular distance to the infinite line or plane, with the foot point and whether it lies on the edge or its extension.
  - Parallel edges: alignment offset. Non-parallel straight edges: intersection point, real or on the extension, or the skew distance between the lines. Non-parallel planes: direction of the intersection line and a point on it.
  - Two round features: minimum edge-to-edge and maximum outer span next to centre to centre, with a Centre to centre / Minimum / Maximum switch in the readout that redraws the dimension, and the axis relation (parallel, concentric, perpendicular, skewed).
- Point-to-point distance draws its ΔX, ΔY and ΔZ legs along the axes in red, green and blue.
- The readout card has its own units and decimals switches. Click any value in it to copy it (a single length or angle is copied as the bare number).
- Feet as a display unit, and a Decimals setting (auto or 0 to 6 places).
- JSON export of measurements: raw values in millimetres and radians, world points, every detail row, and the text as displayed.
- User coordinate system: "⌖ CSYS here" in the readout sets a frame on a planar face (Z its normal, X along its longest edge), a straight edge (X along it), a circle or cylinder (Z its axis) or a vertex. Coordinates, directions and ΔX/ΔY/ΔZ everywhere (readout, properties, status bar, the axis legs) re-project at once; "Global CSYS" goes back. Exports keep world values.
- Quadrant snaps (0°, 90°, 180°, 270°) on circles and arcs, ranked with midpoints.
- Intersection snaps (red X): where a face's straight edges would meet past a fillet or chamfer, offered on that face and on the fillet beside it.
- The readout card floats beside the measurement and follows it as the view turns; ⇲ docks it in the corner (remembered).
- Measurements record their component (tree path and part number), shown in a new Component column of the CSV export and PDF report.

### Changed
- Snap markers: vertex a solid orange square, midpoint a green triangle, quadrant a green diamond, centre a cyan circle with crosshair, intersection a red X, face a blue diamond. Snap radius 15 px; circle centres rank with vertices.

## [1.2.0] - 2026-10-30

### Added
- Smart measure, now the default tool: click one point, edge or face for its size (diameter, radius, length, area, position), then a second to measure between them. It chooses the measurement itself: pitch or centre distance for holes, bosses, arcs and cylinders; normal distance for parallel faces and lines; centre to face or line; angle for non-parallel entities; otherwise the shortest distance, with the other values listed as details. Pin keeps a result; clicking empty space or Esc clears it.
- Round planar faces (disc tops, washers) count as circles, and a half-arc of a split circle reads as the full circle.
- Version number under the app name.

### Changed
- Measurement labels on the model are one compact line; details show in a readout card in the corner of the viewport, so results no longer cover the model. The floating toolbar is gone; "Section here" moved to the readout.
- CSV and PDF exports use each measurement's specific title.

### Fixed
- Shortest distance between parallel planar faces returned the plane gap even when the faces do not overlap (two coplanar faces gave 0 mm). It now measures between the faces and lists the plane gap separately.

## [1.1.0] - 2026-10-30

### Added
- Section profiles: where a plane cuts the model, the cut curves are computed, drawn on top of the caps and classified like model edges (line, circle, arc, curve). Cylinders cut square to their axis and spheres give exact circles with the surface's radius and centre.
- Measuring on the cut: snapping to profile curves, their vertices, midpoints and circle centres, and to points on the cap faces. "Snap to cut only" restricts snapping to the section plane; otherwise cut features join the normal 3D snaps.
- Cut area per plane (net of holes), with the number of curves and circles.
- 3-point section plane; planes named XY / YZ / XZ; up to 3 planes at once.
- Plane gizmo: drag the arrow to move or the rings to tilt the plane; numeric offset with a step and −/+ buttons; azimuth and elevation of the normal in degrees.
- ANSI31 hatching on caps (on by default) and caps coloured per part.

## [1.0.0] - 2026-10-30

### Added
- Opens STEP (AP203, AP214, AP242), IGES and BREP files in the browser with OpenCASCADE (occt-import-js, WebAssembly) in a worker; nothing is uploaded.
- B-rep topology rebuilt from the tessellation: faces classified as plane, cylinder or sphere; edges as line, circle, arc or curve, with exact radii, centres, axes and lengths.
- Display modes: shaded with edges, shaded, wireframe, hidden line, X-ray; perspective and orthographic; NavCube with 26 clickable views; view presets; optional ambient occlusion; light and dark themes.
- Measurements with snapping to vertices, midpoints, circle centres, face centres, edges and faces: point to point, shortest distance (point, edge, face in any pair), radius, diameter, centre to centre and hole pitch, edge and arc length, angle between edges/faces, 3-point angle, point coordinates with surface normal, bounding box. Colours, show/hide, saved per file in the browser, CSV and PDF export.
- Contextual floating toolbar for the selected face or edge.
- Multi-plane section (X, Y, Z, from a face, from the view) with solid stencil caps, numeric offsets and flipping.
- Exploded view from the assembly hierarchy and manual part dragging.
- Mass properties (volume, mass with material presets, surface area, centre of mass, bounding box).
- Draft angle and wall thickness heatmaps.
- Model tree with show/hide, isolate, colour and opacity per part or sub-assembly, and filters by name, size and volume.
- STEP header, schema, product revisions, materials and PMI entity counts shown as model metadata.
- Export: PNG (2-4x, optional transparent background, with labels), STL, OBJ, glTF (GLB), PDF inspection report.

[Unreleased]: https://github.com/kothf/step-viewer/compare/v1.1081.0...HEAD
[1.1081.0]: https://github.com/kothf/step-viewer/compare/v1.1080.0...v1.1081.0
[1.1080.0]: https://github.com/kothf/step-viewer/compare/v1.1079.0...v1.1080.0
[1.1079.0]: https://github.com/kothf/step-viewer/compare/v1.1078.0...v1.1079.0
[1.1078.0]: https://github.com/kothf/step-viewer/compare/v1.1077.0...v1.1078.0
[1.1077.0]: https://github.com/kothf/step-viewer/compare/v1.1076.0...v1.1077.0
[1.1076.0]: https://github.com/kothf/step-viewer/compare/v1.1075.0...v1.1076.0
[1.1075.0]: https://github.com/kothf/step-viewer/compare/v1.1074.0...v1.1075.0
[1.1074.0]: https://github.com/kothf/step-viewer/compare/v1.1073.0...v1.1074.0
[1.1073.0]: https://github.com/kothf/step-viewer/compare/v1.1072.0...v1.1073.0
[1.1072.0]: https://github.com/kothf/step-viewer/compare/v1.1071.0...v1.1072.0
[1.1071.0]: https://github.com/kothf/step-viewer/compare/v1.1070.0...v1.1071.0
[1.1070.0]: https://github.com/kothf/step-viewer/compare/v1.1069.0...v1.1070.0
[1.1069.0]: https://github.com/kothf/step-viewer/compare/v1.1068.0...v1.1069.0
[1.1068.0]: https://github.com/kothf/step-viewer/compare/v1.1067.0...v1.1068.0
[1.1067.0]: https://github.com/kothf/step-viewer/compare/v1.1066.0...v1.1067.0
[1.1066.0]: https://github.com/kothf/step-viewer/compare/v1.1065.0...v1.1066.0
[1.1065.0]: https://github.com/kothf/step-viewer/compare/v1.1064.0...v1.1065.0
[1.1064.0]: https://github.com/kothf/step-viewer/compare/v1.1063.0...v1.1064.0
[1.1063.0]: https://github.com/kothf/step-viewer/compare/v1.1062.0...v1.1063.0
[1.1062.0]: https://github.com/kothf/step-viewer/compare/v1.1061.0...v1.1062.0
[1.1061.0]: https://github.com/kothf/step-viewer/compare/v1.1060.0...v1.1061.0
[1.1060.0]: https://github.com/kothf/step-viewer/compare/v1.1059.0...v1.1060.0
[1.1059.0]: https://github.com/kothf/step-viewer/compare/v1.1058.0...v1.1059.0
[1.1058.0]: https://github.com/kothf/step-viewer/compare/v1.1057.0...v1.1058.0
[1.1057.0]: https://github.com/kothf/step-viewer/compare/v1.1056.0...v1.1057.0
[1.1056.0]: https://github.com/kothf/step-viewer/compare/v1.1055.0...v1.1056.0
[1.1055.0]: https://github.com/kothf/step-viewer/compare/v1.1054.0...v1.1055.0
[1.1054.0]: https://github.com/kothf/step-viewer/compare/v1.1053.0...v1.1054.0
[1.1053.0]: https://github.com/kothf/step-viewer/compare/v1.1052.0...v1.1053.0
[1.1052.0]: https://github.com/kothf/step-viewer/compare/v1.1051.0...v1.1052.0
[1.1051.0]: https://github.com/kothf/step-viewer/compare/v1.1050.0...v1.1051.0
[1.1050.0]: https://github.com/kothf/step-viewer/compare/v1.1049.0...v1.1050.0
[1.1049.0]: https://github.com/kothf/step-viewer/compare/v1.1048.0...v1.1049.0
[1.1048.0]: https://github.com/kothf/step-viewer/compare/v1.1047.0...v1.1048.0
[1.1047.0]: https://github.com/kothf/step-viewer/compare/v1.1046.0...v1.1047.0
[1.1046.0]: https://github.com/kothf/step-viewer/compare/v1.1045.0...v1.1046.0
[1.1045.0]: https://github.com/kothf/step-viewer/compare/v1.1044.0...v1.1045.0
[1.1044.0]: https://github.com/kothf/step-viewer/compare/v1.1043.0...v1.1044.0
[1.1043.0]: https://github.com/kothf/step-viewer/compare/v1.1042.0...v1.1043.0
[1.1042.0]: https://github.com/kothf/step-viewer/compare/v1.1041.0...v1.1042.0
[1.1041.0]: https://github.com/kothf/step-viewer/compare/v1.1040.0...v1.1041.0
[1.1040.0]: https://github.com/kothf/step-viewer/compare/v1.1039.0...v1.1040.0
[1.1039.0]: https://github.com/kothf/step-viewer/compare/v1.1038.0...v1.1039.0
[1.1038.0]: https://github.com/kothf/step-viewer/compare/v1.1037.0...v1.1038.0
[1.1037.0]: https://github.com/kothf/step-viewer/compare/v1.1036.0...v1.1037.0
[1.1036.0]: https://github.com/kothf/step-viewer/compare/v1.1035.0...v1.1036.0
[1.1035.0]: https://github.com/kothf/step-viewer/compare/v1.1034.0...v1.1035.0
[1.1034.0]: https://github.com/kothf/step-viewer/compare/v1.1033.0...v1.1034.0
[1.1033.0]: https://github.com/kothf/step-viewer/compare/v1.1032.0...v1.1033.0
[1.1032.0]: https://github.com/kothf/step-viewer/compare/v1.1031.0...v1.1032.0
[1.1031.0]: https://github.com/kothf/step-viewer/compare/v1.1030.0...v1.1031.0
[1.1030.0]: https://github.com/kothf/step-viewer/compare/v1.1029.0...v1.1030.0
[1.1029.0]: https://github.com/kothf/step-viewer/compare/v1.1028.0...v1.1029.0
[1.1028.0]: https://github.com/kothf/step-viewer/compare/v1.1027.0...v1.1028.0
[1.1027.0]: https://github.com/kothf/step-viewer/compare/v1.1026.0...v1.1027.0
[1.1026.0]: https://github.com/kothf/step-viewer/compare/v1.1025.0...v1.1026.0
[1.1025.0]: https://github.com/kothf/step-viewer/compare/v1.1024.0...v1.1025.0
[1.1024.0]: https://github.com/kothf/step-viewer/compare/v1.1023.0...v1.1024.0
[1.1023.0]: https://github.com/kothf/step-viewer/compare/v1.1022.0...v1.1023.0
[1.1022.0]: https://github.com/kothf/step-viewer/compare/v1.1021.0...v1.1022.0
[1.1021.0]: https://github.com/kothf/step-viewer/compare/v1.1020.0...v1.1021.0
[1.1020.0]: https://github.com/kothf/step-viewer/compare/v1.1019.0...v1.1020.0
[1.1019.0]: https://github.com/kothf/step-viewer/compare/v1.1018.0...v1.1019.0
[1.1018.0]: https://github.com/kothf/step-viewer/compare/v1.1017.0...v1.1018.0
[1.1017.0]: https://github.com/kothf/step-viewer/compare/v1.1016.0...v1.1017.0
[1.1016.0]: https://github.com/kothf/step-viewer/compare/v1.1015.0...v1.1016.0
[1.1015.0]: https://github.com/kothf/step-viewer/compare/v1.1014.0...v1.1015.0
[1.1014.0]: https://github.com/kothf/step-viewer/compare/v1.1013.0...v1.1014.0
[1.1013.0]: https://github.com/kothf/step-viewer/compare/v1.1012.0...v1.1013.0
[1.1012.0]: https://github.com/kothf/step-viewer/compare/v1.1011.0...v1.1012.0
[1.1011.0]: https://github.com/kothf/step-viewer/compare/v1.1010.0...v1.1011.0
[1.1010.0]: https://github.com/kothf/step-viewer/compare/v1.1009.0...v1.1010.0
[1.1009.0]: https://github.com/kothf/step-viewer/compare/v1.1008.0...v1.1009.0
[1.1008.0]: https://github.com/kothf/step-viewer/compare/v1.1007.0...v1.1008.0
[1.1007.0]: https://github.com/kothf/step-viewer/compare/v1.1006.0...v1.1007.0
[1.1006.0]: https://github.com/kothf/step-viewer/compare/v1.1005.0...v1.1006.0
[1.1005.0]: https://github.com/kothf/step-viewer/compare/v1.1004.0...v1.1005.0
[1.1004.0]: https://github.com/kothf/step-viewer/compare/v1.1003.0...v1.1004.0
[1.1003.0]: https://github.com/kothf/step-viewer/compare/v1.1002.0...v1.1003.0
[1.1002.0]: https://github.com/kothf/step-viewer/compare/v1.1001.0...v1.1002.0
[1.1001.0]: https://github.com/kothf/step-viewer/compare/v1.1000.0...v1.1001.0
[1.1000.0]: https://github.com/kothf/step-viewer/compare/v1.999.0...v1.1000.0
[1.999.0]: https://github.com/kothf/step-viewer/compare/v1.998.0...v1.999.0
[1.998.0]: https://github.com/kothf/step-viewer/compare/v1.997.0...v1.998.0
[1.997.0]: https://github.com/kothf/step-viewer/compare/v1.996.0...v1.997.0
[1.996.0]: https://github.com/kothf/step-viewer/compare/v1.995.0...v1.996.0
[1.995.0]: https://github.com/kothf/step-viewer/compare/v1.994.0...v1.995.0
[1.994.0]: https://github.com/kothf/step-viewer/compare/v1.993.0...v1.994.0
[1.993.0]: https://github.com/kothf/step-viewer/compare/v1.992.0...v1.993.0
[1.992.0]: https://github.com/kothf/step-viewer/compare/v1.991.0...v1.992.0
[1.991.0]: https://github.com/kothf/step-viewer/compare/v1.990.0...v1.991.0
[1.990.0]: https://github.com/kothf/step-viewer/compare/v1.989.0...v1.990.0
[1.989.0]: https://github.com/kothf/step-viewer/compare/v1.988.0...v1.989.0
[1.988.0]: https://github.com/kothf/step-viewer/compare/v1.987.0...v1.988.0
[1.987.0]: https://github.com/kothf/step-viewer/compare/v1.986.0...v1.987.0
[1.986.0]: https://github.com/kothf/step-viewer/compare/v1.985.0...v1.986.0
[1.985.0]: https://github.com/kothf/step-viewer/compare/v1.984.0...v1.985.0
[1.984.0]: https://github.com/kothf/step-viewer/compare/v1.983.0...v1.984.0
[1.983.0]: https://github.com/kothf/step-viewer/compare/v1.982.0...v1.983.0
[1.982.0]: https://github.com/kothf/step-viewer/compare/v1.981.0...v1.982.0
[1.981.0]: https://github.com/kothf/step-viewer/compare/v1.980.0...v1.981.0
[1.980.0]: https://github.com/kothf/step-viewer/compare/v1.979.0...v1.980.0
[1.979.0]: https://github.com/kothf/step-viewer/compare/v1.978.0...v1.979.0
[1.978.0]: https://github.com/kothf/step-viewer/compare/v1.977.1...v1.978.0
[1.977.1]: https://github.com/kothf/step-viewer/compare/v1.977.0...v1.977.1
[1.977.0]: https://github.com/kothf/step-viewer/compare/v1.976.0...v1.977.0
[1.976.0]: https://github.com/kothf/step-viewer/compare/v1.975.0...v1.976.0
[1.975.0]: https://github.com/kothf/step-viewer/compare/v1.974.0...v1.975.0
[1.974.0]: https://github.com/kothf/step-viewer/compare/v1.973.0...v1.974.0
[1.973.0]: https://github.com/kothf/step-viewer/compare/v1.972.0...v1.973.0
[1.972.0]: https://github.com/kothf/step-viewer/compare/v1.971.0...v1.972.0
[1.971.0]: https://github.com/kothf/step-viewer/compare/v1.970.0...v1.971.0
[1.970.0]: https://github.com/kothf/step-viewer/compare/v1.969.0...v1.970.0
[1.969.0]: https://github.com/kothf/step-viewer/compare/v1.968.0...v1.969.0
[1.968.0]: https://github.com/kothf/step-viewer/compare/v1.967.0...v1.968.0
[1.967.0]: https://github.com/kothf/step-viewer/compare/v1.966.0...v1.967.0
[1.966.0]: https://github.com/kothf/step-viewer/compare/v1.965.0...v1.966.0
[1.965.0]: https://github.com/kothf/step-viewer/compare/v1.964.0...v1.965.0
[1.964.0]: https://github.com/kothf/step-viewer/compare/v1.963.0...v1.964.0
[1.963.0]: https://github.com/kothf/step-viewer/compare/v1.962.0...v1.963.0
[1.962.0]: https://github.com/kothf/step-viewer/compare/v1.961.0...v1.962.0
[1.961.0]: https://github.com/kothf/step-viewer/compare/v1.960.0...v1.961.0
[1.960.0]: https://github.com/kothf/step-viewer/compare/v1.959.0...v1.960.0
[1.959.0]: https://github.com/kothf/step-viewer/compare/v1.958.0...v1.959.0
[1.958.0]: https://github.com/kothf/step-viewer/compare/v1.957.0...v1.958.0
[1.957.0]: https://github.com/kothf/step-viewer/compare/v1.956.0...v1.957.0
[1.956.0]: https://github.com/kothf/step-viewer/compare/v1.955.0...v1.956.0
[1.955.0]: https://github.com/kothf/step-viewer/compare/v1.954.0...v1.955.0
[1.954.0]: https://github.com/kothf/step-viewer/compare/v1.953.0...v1.954.0
[1.953.0]: https://github.com/kothf/step-viewer/compare/v1.952.0...v1.953.0
[1.952.0]: https://github.com/kothf/step-viewer/compare/v1.951.0...v1.952.0
[1.951.0]: https://github.com/kothf/step-viewer/compare/v1.950.0...v1.951.0
[1.950.0]: https://github.com/kothf/step-viewer/compare/v1.949.0...v1.950.0
[1.949.0]: https://github.com/kothf/step-viewer/compare/v1.948.0...v1.949.0
[1.948.0]: https://github.com/kothf/step-viewer/compare/v1.947.0...v1.948.0
[1.947.0]: https://github.com/kothf/step-viewer/compare/v1.946.0...v1.947.0
[1.946.0]: https://github.com/kothf/step-viewer/compare/v1.945.0...v1.946.0
[1.945.0]: https://github.com/kothf/step-viewer/compare/v1.944.0...v1.945.0
[1.944.0]: https://github.com/kothf/step-viewer/compare/v1.943.0...v1.944.0
[1.943.0]: https://github.com/kothf/step-viewer/compare/v1.942.0...v1.943.0
[1.942.0]: https://github.com/kothf/step-viewer/compare/v1.941.0...v1.942.0
[1.941.0]: https://github.com/kothf/step-viewer/compare/v1.940.0...v1.941.0
[1.940.0]: https://github.com/kothf/step-viewer/compare/v1.939.0...v1.940.0
[1.939.0]: https://github.com/kothf/step-viewer/compare/v1.938.0...v1.939.0
[1.938.0]: https://github.com/kothf/step-viewer/compare/v1.937.0...v1.938.0
[1.937.0]: https://github.com/kothf/step-viewer/compare/v1.936.0...v1.937.0
[1.936.0]: https://github.com/kothf/step-viewer/compare/v1.935.0...v1.936.0
[1.935.0]: https://github.com/kothf/step-viewer/compare/v1.934.0...v1.935.0
[1.934.0]: https://github.com/kothf/step-viewer/compare/v1.933.0...v1.934.0
[1.933.0]: https://github.com/kothf/step-viewer/compare/v1.932.0...v1.933.0
[1.932.0]: https://github.com/kothf/step-viewer/compare/v1.931.0...v1.932.0
[1.931.0]: https://github.com/kothf/step-viewer/compare/v1.930.0...v1.931.0
[1.930.0]: https://github.com/kothf/step-viewer/compare/v1.929.0...v1.930.0
[1.929.0]: https://github.com/kothf/step-viewer/compare/v1.928.0...v1.929.0
[1.928.0]: https://github.com/kothf/step-viewer/compare/v1.927.0...v1.928.0
[1.927.0]: https://github.com/kothf/step-viewer/compare/v1.926.0...v1.927.0
[1.926.0]: https://github.com/kothf/step-viewer/compare/v1.925.0...v1.926.0
[1.925.0]: https://github.com/kothf/step-viewer/compare/v1.924.0...v1.925.0
[1.924.0]: https://github.com/kothf/step-viewer/compare/v1.923.0...v1.924.0
[1.923.0]: https://github.com/kothf/step-viewer/compare/v1.922.0...v1.923.0
[1.922.0]: https://github.com/kothf/step-viewer/compare/v1.921.0...v1.922.0
[1.921.0]: https://github.com/kothf/step-viewer/compare/v1.920.0...v1.921.0
[1.920.0]: https://github.com/kothf/step-viewer/compare/v1.919.0...v1.920.0
[1.919.0]: https://github.com/kothf/step-viewer/compare/v1.918.0...v1.919.0
[1.918.0]: https://github.com/kothf/step-viewer/compare/v1.917.0...v1.918.0
[1.917.0]: https://github.com/kothf/step-viewer/compare/v1.916.0...v1.917.0
[1.916.0]: https://github.com/kothf/step-viewer/compare/v1.915.0...v1.916.0
[1.915.0]: https://github.com/kothf/step-viewer/compare/v1.914.0...v1.915.0
[1.914.0]: https://github.com/kothf/step-viewer/compare/v1.913.0...v1.914.0
[1.913.0]: https://github.com/kothf/step-viewer/compare/v1.912.0...v1.913.0
[1.912.0]: https://github.com/kothf/step-viewer/compare/v1.911.0...v1.912.0
[1.911.0]: https://github.com/kothf/step-viewer/compare/v1.910.0...v1.911.0
[1.910.0]: https://github.com/kothf/step-viewer/compare/v1.909.0...v1.910.0
[1.909.0]: https://github.com/kothf/step-viewer/compare/v1.908.0...v1.909.0
[1.908.0]: https://github.com/kothf/step-viewer/compare/v1.907.0...v1.908.0
[1.907.0]: https://github.com/kothf/step-viewer/compare/v1.906.0...v1.907.0
[1.906.0]: https://github.com/kothf/step-viewer/compare/v1.905.0...v1.906.0
[1.905.0]: https://github.com/kothf/step-viewer/compare/v1.904.0...v1.905.0
[1.904.0]: https://github.com/kothf/step-viewer/compare/v1.903.0...v1.904.0
[1.903.0]: https://github.com/kothf/step-viewer/compare/v1.902.0...v1.903.0
[1.902.0]: https://github.com/kothf/step-viewer/compare/v1.901.0...v1.902.0
[1.901.0]: https://github.com/kothf/step-viewer/compare/v1.900.0...v1.901.0
[1.900.0]: https://github.com/kothf/step-viewer/compare/v1.899.0...v1.900.0
[1.899.0]: https://github.com/kothf/step-viewer/compare/v1.898.0...v1.899.0
[1.898.0]: https://github.com/kothf/step-viewer/compare/v1.897.0...v1.898.0
[1.897.0]: https://github.com/kothf/step-viewer/compare/v1.896.0...v1.897.0
[1.896.0]: https://github.com/kothf/step-viewer/compare/v1.895.0...v1.896.0
[1.895.0]: https://github.com/kothf/step-viewer/compare/v1.894.0...v1.895.0
[1.894.0]: https://github.com/kothf/step-viewer/compare/v1.893.0...v1.894.0
[1.893.0]: https://github.com/kothf/step-viewer/compare/v1.892.0...v1.893.0
[1.892.0]: https://github.com/kothf/step-viewer/compare/v1.891.0...v1.892.0
[1.891.0]: https://github.com/kothf/step-viewer/compare/v1.890.0...v1.891.0
[1.890.0]: https://github.com/kothf/step-viewer/compare/v1.889.0...v1.890.0
[1.889.0]: https://github.com/kothf/step-viewer/compare/v1.888.0...v1.889.0
[1.888.0]: https://github.com/kothf/step-viewer/compare/v1.887.0...v1.888.0
[1.887.0]: https://github.com/kothf/step-viewer/compare/v1.886.0...v1.887.0
[1.886.0]: https://github.com/kothf/step-viewer/compare/v1.885.0...v1.886.0
[1.885.0]: https://github.com/kothf/step-viewer/compare/v1.884.0...v1.885.0
[1.884.0]: https://github.com/kothf/step-viewer/compare/v1.883.0...v1.884.0
[1.883.0]: https://github.com/kothf/step-viewer/compare/v1.882.0...v1.883.0
[1.882.0]: https://github.com/kothf/step-viewer/compare/v1.881.0...v1.882.0
[1.881.0]: https://github.com/kothf/step-viewer/compare/v1.880.0...v1.881.0
[1.880.0]: https://github.com/kothf/step-viewer/compare/v1.879.0...v1.880.0
[1.879.0]: https://github.com/kothf/step-viewer/compare/v1.878.0...v1.879.0
[1.878.0]: https://github.com/kothf/step-viewer/compare/v1.877.0...v1.878.0
[1.877.0]: https://github.com/kothf/step-viewer/compare/v1.876.0...v1.877.0
[1.876.0]: https://github.com/kothf/step-viewer/compare/v1.875.0...v1.876.0
[1.875.0]: https://github.com/kothf/step-viewer/compare/v1.874.0...v1.875.0
[1.874.0]: https://github.com/kothf/step-viewer/compare/v1.873.0...v1.874.0
[1.873.0]: https://github.com/kothf/step-viewer/compare/v1.872.0...v1.873.0
[1.872.0]: https://github.com/kothf/step-viewer/compare/v1.871.0...v1.872.0
[1.871.0]: https://github.com/kothf/step-viewer/compare/v1.870.0...v1.871.0
[1.870.0]: https://github.com/kothf/step-viewer/compare/v1.869.0...v1.870.0
[1.869.0]: https://github.com/kothf/step-viewer/compare/v1.868.0...v1.869.0
[1.868.0]: https://github.com/kothf/step-viewer/compare/v1.867.0...v1.868.0
[1.867.0]: https://github.com/kothf/step-viewer/compare/v1.866.0...v1.867.0
[1.866.0]: https://github.com/kothf/step-viewer/compare/v1.865.0...v1.866.0
[1.865.0]: https://github.com/kothf/step-viewer/compare/v1.864.0...v1.865.0
[1.864.0]: https://github.com/kothf/step-viewer/compare/v1.863.0...v1.864.0
[1.863.0]: https://github.com/kothf/step-viewer/compare/v1.862.0...v1.863.0
[1.862.0]: https://github.com/kothf/step-viewer/compare/v1.861.0...v1.862.0
[1.861.0]: https://github.com/kothf/step-viewer/compare/v1.860.0...v1.861.0
[1.860.0]: https://github.com/kothf/step-viewer/compare/v1.859.0...v1.860.0
[1.859.0]: https://github.com/kothf/step-viewer/compare/v1.858.0...v1.859.0
[1.858.0]: https://github.com/kothf/step-viewer/compare/v1.857.0...v1.858.0
[1.857.0]: https://github.com/kothf/step-viewer/compare/v1.856.0...v1.857.0
[1.856.0]: https://github.com/kothf/step-viewer/compare/v1.855.0...v1.856.0
[1.855.0]: https://github.com/kothf/step-viewer/compare/v1.854.0...v1.855.0
[1.854.0]: https://github.com/kothf/step-viewer/compare/v1.853.0...v1.854.0
[1.853.0]: https://github.com/kothf/step-viewer/compare/v1.852.0...v1.853.0
[1.852.0]: https://github.com/kothf/step-viewer/compare/v1.851.0...v1.852.0
[1.851.0]: https://github.com/kothf/step-viewer/compare/v1.850.0...v1.851.0
[1.850.0]: https://github.com/kothf/step-viewer/compare/v1.849.0...v1.850.0
[1.849.0]: https://github.com/kothf/step-viewer/compare/v1.848.0...v1.849.0
[1.848.0]: https://github.com/kothf/step-viewer/compare/v1.847.0...v1.848.0
[1.847.0]: https://github.com/kothf/step-viewer/compare/v1.846.0...v1.847.0
[1.846.0]: https://github.com/kothf/step-viewer/compare/v1.845.0...v1.846.0
[1.845.0]: https://github.com/kothf/step-viewer/compare/v1.844.0...v1.845.0
[1.844.0]: https://github.com/kothf/step-viewer/compare/v1.843.0...v1.844.0
[1.843.0]: https://github.com/kothf/step-viewer/compare/v1.842.0...v1.843.0
[1.842.0]: https://github.com/kothf/step-viewer/compare/v1.841.0...v1.842.0
[1.841.0]: https://github.com/kothf/step-viewer/compare/v1.840.0...v1.841.0
[1.840.0]: https://github.com/kothf/step-viewer/compare/v1.839.0...v1.840.0
[1.839.0]: https://github.com/kothf/step-viewer/compare/v1.838.0...v1.839.0
[1.838.0]: https://github.com/kothf/step-viewer/compare/v1.837.0...v1.838.0
[1.837.0]: https://github.com/kothf/step-viewer/compare/v1.836.0...v1.837.0
[1.836.0]: https://github.com/kothf/step-viewer/compare/v1.835.0...v1.836.0
[1.835.0]: https://github.com/kothf/step-viewer/compare/v1.834.0...v1.835.0
[1.834.0]: https://github.com/kothf/step-viewer/compare/v1.833.0...v1.834.0
[1.833.0]: https://github.com/kothf/step-viewer/compare/v1.832.0...v1.833.0
[1.832.0]: https://github.com/kothf/step-viewer/compare/v1.831.0...v1.832.0
[1.831.0]: https://github.com/kothf/step-viewer/compare/v1.830.0...v1.831.0
[1.830.0]: https://github.com/kothf/step-viewer/compare/v1.829.0...v1.830.0
[1.829.0]: https://github.com/kothf/step-viewer/compare/v1.828.0...v1.829.0
[1.828.0]: https://github.com/kothf/step-viewer/compare/v1.827.0...v1.828.0
[1.827.0]: https://github.com/kothf/step-viewer/compare/v1.826.0...v1.827.0
[1.826.0]: https://github.com/kothf/step-viewer/compare/v1.825.0...v1.826.0
[1.825.0]: https://github.com/kothf/step-viewer/compare/v1.824.0...v1.825.0
[1.824.0]: https://github.com/kothf/step-viewer/compare/v1.823.0...v1.824.0
[1.823.0]: https://github.com/kothf/step-viewer/compare/v1.822.0...v1.823.0
[1.822.0]: https://github.com/kothf/step-viewer/compare/v1.821.0...v1.822.0
[1.821.0]: https://github.com/kothf/step-viewer/compare/v1.820.0...v1.821.0
[1.820.0]: https://github.com/kothf/step-viewer/compare/v1.819.0...v1.820.0
[1.819.0]: https://github.com/kothf/step-viewer/compare/v1.818.0...v1.819.0
[1.818.0]: https://github.com/kothf/step-viewer/compare/v1.817.0...v1.818.0
[1.817.0]: https://github.com/kothf/step-viewer/compare/v1.816.0...v1.817.0
[1.816.0]: https://github.com/kothf/step-viewer/compare/v1.815.0...v1.816.0
[1.815.0]: https://github.com/kothf/step-viewer/compare/v1.814.0...v1.815.0
[1.814.0]: https://github.com/kothf/step-viewer/compare/v1.813.0...v1.814.0
[1.813.0]: https://github.com/kothf/step-viewer/compare/v1.812.0...v1.813.0
[1.812.0]: https://github.com/kothf/step-viewer/compare/v1.811.0...v1.812.0
[1.811.0]: https://github.com/kothf/step-viewer/compare/v1.810.0...v1.811.0
[1.810.0]: https://github.com/kothf/step-viewer/compare/v1.809.0...v1.810.0
[1.809.0]: https://github.com/kothf/step-viewer/compare/v1.808.0...v1.809.0
[1.808.0]: https://github.com/kothf/step-viewer/compare/v1.807.0...v1.808.0
[1.807.0]: https://github.com/kothf/step-viewer/compare/v1.806.0...v1.807.0
[1.806.0]: https://github.com/kothf/step-viewer/compare/v1.805.0...v1.806.0
[1.805.0]: https://github.com/kothf/step-viewer/compare/v1.804.0...v1.805.0
[1.804.0]: https://github.com/kothf/step-viewer/compare/v1.803.0...v1.804.0
[1.803.0]: https://github.com/kothf/step-viewer/compare/v1.802.0...v1.803.0
[1.802.0]: https://github.com/kothf/step-viewer/compare/v1.801.0...v1.802.0
[1.801.0]: https://github.com/kothf/step-viewer/compare/v1.800.0...v1.801.0
[1.800.0]: https://github.com/kothf/step-viewer/compare/v1.799.0...v1.800.0
[1.799.0]: https://github.com/kothf/step-viewer/compare/v1.798.0...v1.799.0
[1.798.0]: https://github.com/kothf/step-viewer/compare/v1.797.0...v1.798.0
[1.797.0]: https://github.com/kothf/step-viewer/compare/v1.796.0...v1.797.0
[1.796.0]: https://github.com/kothf/step-viewer/compare/v1.795.0...v1.796.0
[1.795.0]: https://github.com/kothf/step-viewer/compare/v1.794.0...v1.795.0
[1.794.0]: https://github.com/kothf/step-viewer/compare/v1.793.0...v1.794.0
[1.793.0]: https://github.com/kothf/step-viewer/compare/v1.792.0...v1.793.0
[1.792.0]: https://github.com/kothf/step-viewer/compare/v1.791.0...v1.792.0
[1.791.0]: https://github.com/kothf/step-viewer/compare/v1.790.0...v1.791.0
[1.790.0]: https://github.com/kothf/step-viewer/compare/v1.789.0...v1.790.0
[1.789.0]: https://github.com/kothf/step-viewer/compare/v1.788.0...v1.789.0
[1.788.0]: https://github.com/kothf/step-viewer/compare/v1.787.0...v1.788.0
[1.787.0]: https://github.com/kothf/step-viewer/compare/v1.786.0...v1.787.0
[1.786.0]: https://github.com/kothf/step-viewer/compare/v1.785.0...v1.786.0
[1.785.0]: https://github.com/kothf/step-viewer/compare/v1.784.0...v1.785.0
[1.784.0]: https://github.com/kothf/step-viewer/compare/v1.783.0...v1.784.0
[1.783.0]: https://github.com/kothf/step-viewer/compare/v1.782.0...v1.783.0
[1.782.0]: https://github.com/kothf/step-viewer/compare/v1.781.0...v1.782.0
[1.781.0]: https://github.com/kothf/step-viewer/compare/v1.780.0...v1.781.0
[1.780.0]: https://github.com/kothf/step-viewer/compare/v1.779.0...v1.780.0
[1.779.0]: https://github.com/kothf/step-viewer/compare/v1.778.0...v1.779.0
[1.778.0]: https://github.com/kothf/step-viewer/compare/v1.777.0...v1.778.0
[1.777.0]: https://github.com/kothf/step-viewer/compare/v1.776.0...v1.777.0
[1.776.0]: https://github.com/kothf/step-viewer/compare/v1.775.0...v1.776.0
[1.775.0]: https://github.com/kothf/step-viewer/compare/v1.774.0...v1.775.0
[1.774.0]: https://github.com/kothf/step-viewer/compare/v1.773.0...v1.774.0
[1.773.0]: https://github.com/kothf/step-viewer/compare/v1.772.0...v1.773.0
[1.772.0]: https://github.com/kothf/step-viewer/compare/v1.771.0...v1.772.0
[1.771.0]: https://github.com/kothf/step-viewer/compare/v1.770.0...v1.771.0
[1.770.0]: https://github.com/kothf/step-viewer/compare/v1.769.0...v1.770.0
[1.769.0]: https://github.com/kothf/step-viewer/compare/v1.768.0...v1.769.0
[1.768.0]: https://github.com/kothf/step-viewer/compare/v1.767.0...v1.768.0
[1.767.0]: https://github.com/kothf/step-viewer/compare/v1.766.0...v1.767.0
[1.766.0]: https://github.com/kothf/step-viewer/compare/v1.765.0...v1.766.0
[1.765.0]: https://github.com/kothf/step-viewer/compare/v1.764.0...v1.765.0
[1.764.0]: https://github.com/kothf/step-viewer/compare/v1.763.0...v1.764.0
[1.763.0]: https://github.com/kothf/step-viewer/compare/v1.762.0...v1.763.0
[1.762.0]: https://github.com/kothf/step-viewer/compare/v1.761.0...v1.762.0
[1.761.0]: https://github.com/kothf/step-viewer/compare/v1.760.0...v1.761.0
[1.760.0]: https://github.com/kothf/step-viewer/compare/v1.759.0...v1.760.0
[1.759.0]: https://github.com/kothf/step-viewer/compare/v1.758.0...v1.759.0
[1.758.0]: https://github.com/kothf/step-viewer/compare/v1.757.0...v1.758.0
[1.757.0]: https://github.com/kothf/step-viewer/compare/v1.756.0...v1.757.0
[1.756.0]: https://github.com/kothf/step-viewer/compare/v1.755.0...v1.756.0
[1.755.0]: https://github.com/kothf/step-viewer/compare/v1.754.0...v1.755.0
[1.754.0]: https://github.com/kothf/step-viewer/compare/v1.753.0...v1.754.0
[1.753.0]: https://github.com/kothf/step-viewer/compare/v1.752.0...v1.753.0
[1.752.0]: https://github.com/kothf/step-viewer/compare/v1.751.0...v1.752.0
[1.751.0]: https://github.com/kothf/step-viewer/compare/v1.750.0...v1.751.0
[1.750.0]: https://github.com/kothf/step-viewer/compare/v1.749.0...v1.750.0
[1.749.0]: https://github.com/kothf/step-viewer/compare/v1.748.0...v1.749.0
[1.748.0]: https://github.com/kothf/step-viewer/compare/v1.747.0...v1.748.0
[1.747.0]: https://github.com/kothf/step-viewer/compare/v1.746.0...v1.747.0
[1.746.0]: https://github.com/kothf/step-viewer/compare/v1.745.0...v1.746.0
[1.745.0]: https://github.com/kothf/step-viewer/compare/v1.744.0...v1.745.0
[1.744.0]: https://github.com/kothf/step-viewer/compare/v1.743.0...v1.744.0
[1.743.0]: https://github.com/kothf/step-viewer/compare/v1.742.0...v1.743.0
[1.742.0]: https://github.com/kothf/step-viewer/compare/v1.741.0...v1.742.0
[1.741.0]: https://github.com/kothf/step-viewer/compare/v1.740.0...v1.741.0
[1.740.0]: https://github.com/kothf/step-viewer/compare/v1.739.0...v1.740.0
[1.739.0]: https://github.com/kothf/step-viewer/compare/v1.738.0...v1.739.0
[1.738.0]: https://github.com/kothf/step-viewer/compare/v1.737.0...v1.738.0
[1.737.0]: https://github.com/kothf/step-viewer/compare/v1.736.0...v1.737.0
[1.736.0]: https://github.com/kothf/step-viewer/compare/v1.735.0...v1.736.0
[1.735.0]: https://github.com/kothf/step-viewer/compare/v1.734.0...v1.735.0
[1.734.0]: https://github.com/kothf/step-viewer/compare/v1.733.0...v1.734.0
[1.733.0]: https://github.com/kothf/step-viewer/compare/v1.732.0...v1.733.0
[1.732.0]: https://github.com/kothf/step-viewer/compare/v1.731.0...v1.732.0
[1.731.0]: https://github.com/kothf/step-viewer/compare/v1.730.0...v1.731.0
[1.730.0]: https://github.com/kothf/step-viewer/compare/v1.729.0...v1.730.0
[1.729.0]: https://github.com/kothf/step-viewer/compare/v1.728.0...v1.729.0
[1.728.0]: https://github.com/kothf/step-viewer/compare/v1.727.0...v1.728.0
[1.727.0]: https://github.com/kothf/step-viewer/compare/v1.726.0...v1.727.0
[1.726.0]: https://github.com/kothf/step-viewer/compare/v1.725.0...v1.726.0
[1.725.0]: https://github.com/kothf/step-viewer/compare/v1.724.0...v1.725.0
[1.724.0]: https://github.com/kothf/step-viewer/compare/v1.723.0...v1.724.0
[1.723.0]: https://github.com/kothf/step-viewer/compare/v1.722.0...v1.723.0
[1.722.0]: https://github.com/kothf/step-viewer/compare/v1.721.0...v1.722.0
[1.721.0]: https://github.com/kothf/step-viewer/compare/v1.720.0...v1.721.0
[1.720.0]: https://github.com/kothf/step-viewer/compare/v1.719.0...v1.720.0
[1.719.0]: https://github.com/kothf/step-viewer/compare/v1.718.0...v1.719.0
[1.718.0]: https://github.com/kothf/step-viewer/compare/v1.717.0...v1.718.0
[1.717.0]: https://github.com/kothf/step-viewer/compare/v1.716.0...v1.717.0
[1.716.0]: https://github.com/kothf/step-viewer/compare/v1.715.0...v1.716.0
[1.715.0]: https://github.com/kothf/step-viewer/compare/v1.714.0...v1.715.0
[1.714.0]: https://github.com/kothf/step-viewer/compare/v1.713.0...v1.714.0
[1.713.0]: https://github.com/kothf/step-viewer/compare/v1.712.0...v1.713.0
[1.712.0]: https://github.com/kothf/step-viewer/compare/v1.711.0...v1.712.0
[1.711.0]: https://github.com/kothf/step-viewer/compare/v1.710.0...v1.711.0
[1.710.0]: https://github.com/kothf/step-viewer/compare/v1.709.0...v1.710.0
[1.709.0]: https://github.com/kothf/step-viewer/compare/v1.708.0...v1.709.0
[1.708.0]: https://github.com/kothf/step-viewer/compare/v1.707.0...v1.708.0
[1.707.0]: https://github.com/kothf/step-viewer/compare/v1.706.0...v1.707.0
[1.706.0]: https://github.com/kothf/step-viewer/compare/v1.705.0...v1.706.0
[1.705.0]: https://github.com/kothf/step-viewer/compare/v1.704.0...v1.705.0
[1.704.0]: https://github.com/kothf/step-viewer/compare/v1.703.0...v1.704.0
[1.703.0]: https://github.com/kothf/step-viewer/compare/v1.702.0...v1.703.0
[1.702.0]: https://github.com/kothf/step-viewer/compare/v1.701.0...v1.702.0
[1.701.0]: https://github.com/kothf/step-viewer/compare/v1.700.0...v1.701.0
[1.700.0]: https://github.com/kothf/step-viewer/compare/v1.699.0...v1.700.0
[1.699.0]: https://github.com/kothf/step-viewer/compare/v1.698.0...v1.699.0
[1.698.0]: https://github.com/kothf/step-viewer/compare/v1.697.0...v1.698.0
[1.697.0]: https://github.com/kothf/step-viewer/compare/v1.696.0...v1.697.0
[1.696.0]: https://github.com/kothf/step-viewer/compare/v1.695.0...v1.696.0
[1.695.0]: https://github.com/kothf/step-viewer/compare/v1.694.0...v1.695.0
[1.694.0]: https://github.com/kothf/step-viewer/compare/v1.693.0...v1.694.0
[1.693.0]: https://github.com/kothf/step-viewer/compare/v1.692.0...v1.693.0
[1.692.0]: https://github.com/kothf/step-viewer/compare/v1.691.0...v1.692.0
[1.691.0]: https://github.com/kothf/step-viewer/compare/v1.690.0...v1.691.0
[1.690.0]: https://github.com/kothf/step-viewer/compare/v1.689.0...v1.690.0
[1.689.0]: https://github.com/kothf/step-viewer/compare/v1.688.0...v1.689.0
[1.688.0]: https://github.com/kothf/step-viewer/compare/v1.687.0...v1.688.0
[1.687.0]: https://github.com/kothf/step-viewer/compare/v1.686.0...v1.687.0
[1.686.0]: https://github.com/kothf/step-viewer/compare/v1.685.0...v1.686.0
[1.685.0]: https://github.com/kothf/step-viewer/compare/v1.684.0...v1.685.0
[1.684.0]: https://github.com/kothf/step-viewer/compare/v1.683.0...v1.684.0
[1.683.0]: https://github.com/kothf/step-viewer/compare/v1.682.0...v1.683.0
[1.682.0]: https://github.com/kothf/step-viewer/compare/v1.681.0...v1.682.0
[1.681.0]: https://github.com/kothf/step-viewer/compare/v1.680.0...v1.681.0
[1.680.0]: https://github.com/kothf/step-viewer/compare/v1.679.0...v1.680.0
[1.679.0]: https://github.com/kothf/step-viewer/compare/v1.678.0...v1.679.0
[1.678.0]: https://github.com/kothf/step-viewer/compare/v1.677.0...v1.678.0
[1.677.0]: https://github.com/kothf/step-viewer/compare/v1.676.0...v1.677.0
[1.676.0]: https://github.com/kothf/step-viewer/compare/v1.675.0...v1.676.0
[1.675.0]: https://github.com/kothf/step-viewer/compare/v1.674.0...v1.675.0
[1.674.0]: https://github.com/kothf/step-viewer/compare/v1.673.0...v1.674.0
[1.673.0]: https://github.com/kothf/step-viewer/compare/v1.672.0...v1.673.0
[1.672.0]: https://github.com/kothf/step-viewer/compare/v1.671.0...v1.672.0
[1.671.0]: https://github.com/kothf/step-viewer/compare/v1.670.0...v1.671.0
[1.670.0]: https://github.com/kothf/step-viewer/compare/v1.669.0...v1.670.0
[1.669.0]: https://github.com/kothf/step-viewer/compare/v1.668.0...v1.669.0
[1.668.0]: https://github.com/kothf/step-viewer/compare/v1.667.0...v1.668.0
[1.667.0]: https://github.com/kothf/step-viewer/compare/v1.666.0...v1.667.0
[1.666.0]: https://github.com/kothf/step-viewer/compare/v1.665.0...v1.666.0
[1.665.0]: https://github.com/kothf/step-viewer/compare/v1.664.0...v1.665.0
[1.664.0]: https://github.com/kothf/step-viewer/compare/v1.663.0...v1.664.0
[1.663.0]: https://github.com/kothf/step-viewer/compare/v1.662.0...v1.663.0
[1.662.0]: https://github.com/kothf/step-viewer/compare/v1.661.0...v1.662.0
[1.661.0]: https://github.com/kothf/step-viewer/compare/v1.660.0...v1.661.0
[1.660.0]: https://github.com/kothf/step-viewer/compare/v1.659.0...v1.660.0
[1.659.0]: https://github.com/kothf/step-viewer/compare/v1.658.0...v1.659.0
[1.658.0]: https://github.com/kothf/step-viewer/compare/v1.657.0...v1.658.0
[1.657.0]: https://github.com/kothf/step-viewer/compare/v1.656.0...v1.657.0
[1.656.0]: https://github.com/kothf/step-viewer/compare/v1.655.0...v1.656.0
[1.655.0]: https://github.com/kothf/step-viewer/compare/v1.654.0...v1.655.0
[1.654.0]: https://github.com/kothf/step-viewer/compare/v1.653.0...v1.654.0
[1.653.0]: https://github.com/kothf/step-viewer/compare/v1.652.0...v1.653.0
[1.652.0]: https://github.com/kothf/step-viewer/compare/v1.651.0...v1.652.0
[1.651.0]: https://github.com/kothf/step-viewer/compare/v1.650.0...v1.651.0
[1.650.0]: https://github.com/kothf/step-viewer/compare/v1.649.0...v1.650.0
[1.649.0]: https://github.com/kothf/step-viewer/compare/v1.648.0...v1.649.0
[1.648.0]: https://github.com/kothf/step-viewer/compare/v1.647.0...v1.648.0
[1.647.0]: https://github.com/kothf/step-viewer/compare/v1.646.0...v1.647.0
[1.646.0]: https://github.com/kothf/step-viewer/compare/v1.645.0...v1.646.0
[1.645.0]: https://github.com/kothf/step-viewer/compare/v1.644.0...v1.645.0
[1.644.0]: https://github.com/kothf/step-viewer/compare/v1.643.0...v1.644.0
[1.643.0]: https://github.com/kothf/step-viewer/compare/v1.642.0...v1.643.0
[1.642.0]: https://github.com/kothf/step-viewer/compare/v1.641.0...v1.642.0
[1.641.0]: https://github.com/kothf/step-viewer/compare/v1.640.0...v1.641.0
[1.640.0]: https://github.com/kothf/step-viewer/compare/v1.639.0...v1.640.0
[1.639.0]: https://github.com/kothf/step-viewer/compare/v1.638.0...v1.639.0
[1.638.0]: https://github.com/kothf/step-viewer/compare/v1.637.0...v1.638.0
[1.637.0]: https://github.com/kothf/step-viewer/compare/v1.636.0...v1.637.0
[1.636.0]: https://github.com/kothf/step-viewer/compare/v1.635.0...v1.636.0
[1.635.0]: https://github.com/kothf/step-viewer/compare/v1.634.0...v1.635.0
[1.634.0]: https://github.com/kothf/step-viewer/compare/v1.633.0...v1.634.0
[1.633.0]: https://github.com/kothf/step-viewer/compare/v1.632.0...v1.633.0
[1.632.0]: https://github.com/kothf/step-viewer/compare/v1.631.0...v1.632.0
[1.631.0]: https://github.com/kothf/step-viewer/compare/v1.630.0...v1.631.0
[1.630.0]: https://github.com/kothf/step-viewer/compare/v1.629.0...v1.630.0
[1.629.0]: https://github.com/kothf/step-viewer/compare/v1.628.0...v1.629.0
[1.628.0]: https://github.com/kothf/step-viewer/compare/v1.627.0...v1.628.0
[1.627.0]: https://github.com/kothf/step-viewer/compare/v1.626.0...v1.627.0
[1.626.0]: https://github.com/kothf/step-viewer/compare/v1.625.0...v1.626.0
[1.625.0]: https://github.com/kothf/step-viewer/compare/v1.624.0...v1.625.0
[1.624.0]: https://github.com/kothf/step-viewer/compare/v1.623.0...v1.624.0
[1.623.0]: https://github.com/kothf/step-viewer/compare/v1.622.0...v1.623.0
[1.622.0]: https://github.com/kothf/step-viewer/compare/v1.621.0...v1.622.0
[1.621.0]: https://github.com/kothf/step-viewer/compare/v1.620.0...v1.621.0
[1.620.0]: https://github.com/kothf/step-viewer/compare/v1.619.0...v1.620.0
[1.619.0]: https://github.com/kothf/step-viewer/compare/v1.618.0...v1.619.0
[1.618.0]: https://github.com/kothf/step-viewer/compare/v1.617.0...v1.618.0
[1.617.0]: https://github.com/kothf/step-viewer/compare/v1.616.0...v1.617.0
[1.616.0]: https://github.com/kothf/step-viewer/compare/v1.615.0...v1.616.0
[1.615.0]: https://github.com/kothf/step-viewer/compare/v1.614.0...v1.615.0
[1.614.0]: https://github.com/kothf/step-viewer/compare/v1.613.0...v1.614.0
[1.613.0]: https://github.com/kothf/step-viewer/compare/v1.612.0...v1.613.0
[1.612.0]: https://github.com/kothf/step-viewer/compare/v1.611.0...v1.612.0
[1.611.0]: https://github.com/kothf/step-viewer/compare/v1.610.0...v1.611.0
[1.610.0]: https://github.com/kothf/step-viewer/compare/v1.609.0...v1.610.0
[1.609.0]: https://github.com/kothf/step-viewer/compare/v1.608.0...v1.609.0
[1.608.0]: https://github.com/kothf/step-viewer/compare/v1.607.0...v1.608.0
[1.607.0]: https://github.com/kothf/step-viewer/compare/v1.606.0...v1.607.0
[1.606.0]: https://github.com/kothf/step-viewer/compare/v1.605.0...v1.606.0
[1.605.0]: https://github.com/kothf/step-viewer/compare/v1.604.0...v1.605.0
[1.604.0]: https://github.com/kothf/step-viewer/compare/v1.603.0...v1.604.0
[1.603.0]: https://github.com/kothf/step-viewer/compare/v1.602.0...v1.603.0
[1.602.0]: https://github.com/kothf/step-viewer/compare/v1.601.0...v1.602.0
[1.601.0]: https://github.com/kothf/step-viewer/compare/v1.600.0...v1.601.0
[1.600.0]: https://github.com/kothf/step-viewer/compare/v1.599.0...v1.600.0
[1.599.0]: https://github.com/kothf/step-viewer/compare/v1.598.0...v1.599.0
[1.598.0]: https://github.com/kothf/step-viewer/compare/v1.597.0...v1.598.0
[1.597.0]: https://github.com/kothf/step-viewer/compare/v1.596.0...v1.597.0
[1.596.0]: https://github.com/kothf/step-viewer/compare/v1.595.0...v1.596.0
[1.595.0]: https://github.com/kothf/step-viewer/compare/v1.594.0...v1.595.0
[1.594.0]: https://github.com/kothf/step-viewer/compare/v1.593.0...v1.594.0
[1.593.0]: https://github.com/kothf/step-viewer/compare/v1.592.0...v1.593.0
[1.592.0]: https://github.com/kothf/step-viewer/compare/v1.591.0...v1.592.0
[1.591.0]: https://github.com/kothf/step-viewer/compare/v1.590.0...v1.591.0
[1.590.0]: https://github.com/kothf/step-viewer/compare/v1.589.0...v1.590.0
[1.589.0]: https://github.com/kothf/step-viewer/compare/v1.588.0...v1.589.0
[1.588.0]: https://github.com/kothf/step-viewer/compare/v1.587.0...v1.588.0
[1.587.0]: https://github.com/kothf/step-viewer/compare/v1.586.0...v1.587.0
[1.586.0]: https://github.com/kothf/step-viewer/compare/v1.585.0...v1.586.0
[1.585.0]: https://github.com/kothf/step-viewer/compare/v1.584.0...v1.585.0
[1.584.0]: https://github.com/kothf/step-viewer/compare/v1.583.0...v1.584.0
[1.583.0]: https://github.com/kothf/step-viewer/compare/v1.582.0...v1.583.0
[1.582.0]: https://github.com/kothf/step-viewer/compare/v1.581.0...v1.582.0
[1.581.0]: https://github.com/kothf/step-viewer/compare/v1.580.0...v1.581.0
[1.580.0]: https://github.com/kothf/step-viewer/compare/v1.579.0...v1.580.0
[1.579.0]: https://github.com/kothf/step-viewer/compare/v1.578.0...v1.579.0
[1.578.0]: https://github.com/kothf/step-viewer/compare/v1.577.0...v1.578.0
[1.577.0]: https://github.com/kothf/step-viewer/compare/v1.576.0...v1.577.0
[1.576.0]: https://github.com/kothf/step-viewer/compare/v1.575.0...v1.576.0
[1.575.0]: https://github.com/kothf/step-viewer/compare/v1.574.0...v1.575.0
[1.574.0]: https://github.com/kothf/step-viewer/compare/v1.573.0...v1.574.0
[1.573.0]: https://github.com/kothf/step-viewer/compare/v1.572.0...v1.573.0
[1.572.0]: https://github.com/kothf/step-viewer/compare/v1.571.0...v1.572.0
[1.571.0]: https://github.com/kothf/step-viewer/compare/v1.570.0...v1.571.0
[1.570.0]: https://github.com/kothf/step-viewer/compare/v1.569.0...v1.570.0
[1.569.0]: https://github.com/kothf/step-viewer/compare/v1.568.0...v1.569.0
[1.568.0]: https://github.com/kothf/step-viewer/compare/v1.567.0...v1.568.0
[1.567.0]: https://github.com/kothf/step-viewer/compare/v1.566.0...v1.567.0
[1.566.0]: https://github.com/kothf/step-viewer/compare/v1.565.0...v1.566.0
[1.565.0]: https://github.com/kothf/step-viewer/compare/v1.564.0...v1.565.0
[1.564.0]: https://github.com/kothf/step-viewer/compare/v1.563.0...v1.564.0
[1.563.0]: https://github.com/kothf/step-viewer/compare/v1.562.0...v1.563.0
[1.562.0]: https://github.com/kothf/step-viewer/compare/v1.561.0...v1.562.0
[1.561.0]: https://github.com/kothf/step-viewer/compare/v1.560.0...v1.561.0
[1.560.0]: https://github.com/kothf/step-viewer/compare/v1.559.0...v1.560.0
[1.559.0]: https://github.com/kothf/step-viewer/compare/v1.558.0...v1.559.0
[1.558.0]: https://github.com/kothf/step-viewer/compare/v1.557.0...v1.558.0
[1.557.0]: https://github.com/kothf/step-viewer/compare/v1.556.0...v1.557.0
[1.556.0]: https://github.com/kothf/step-viewer/compare/v1.555.0...v1.556.0
[1.555.0]: https://github.com/kothf/step-viewer/compare/v1.554.0...v1.555.0
[1.554.0]: https://github.com/kothf/step-viewer/compare/v1.553.0...v1.554.0
[1.553.0]: https://github.com/kothf/step-viewer/compare/v1.552.0...v1.553.0
[1.552.0]: https://github.com/kothf/step-viewer/compare/v1.551.0...v1.552.0
[1.551.0]: https://github.com/kothf/step-viewer/compare/v1.550.0...v1.551.0
[1.550.0]: https://github.com/kothf/step-viewer/compare/v1.549.0...v1.550.0
[1.549.0]: https://github.com/kothf/step-viewer/compare/v1.548.0...v1.549.0
[1.548.0]: https://github.com/kothf/step-viewer/compare/v1.547.0...v1.548.0
[1.547.0]: https://github.com/kothf/step-viewer/compare/v1.546.0...v1.547.0
[1.546.0]: https://github.com/kothf/step-viewer/compare/v1.545.0...v1.546.0
[1.545.0]: https://github.com/kothf/step-viewer/compare/v1.544.0...v1.545.0
[1.544.0]: https://github.com/kothf/step-viewer/compare/v1.543.0...v1.544.0
[1.543.0]: https://github.com/kothf/step-viewer/compare/v1.542.0...v1.543.0
[1.542.0]: https://github.com/kothf/step-viewer/compare/v1.541.0...v1.542.0
[1.541.0]: https://github.com/kothf/step-viewer/compare/v1.540.0...v1.541.0
[1.540.0]: https://github.com/kothf/step-viewer/compare/v1.539.0...v1.540.0
[1.539.0]: https://github.com/kothf/step-viewer/compare/v1.538.0...v1.539.0
[1.538.0]: https://github.com/kothf/step-viewer/compare/v1.537.0...v1.538.0
[1.537.0]: https://github.com/kothf/step-viewer/compare/v1.536.0...v1.537.0
[1.536.0]: https://github.com/kothf/step-viewer/compare/v1.535.0...v1.536.0
[1.535.0]: https://github.com/kothf/step-viewer/compare/v1.534.0...v1.535.0
[1.534.0]: https://github.com/kothf/step-viewer/compare/v1.533.0...v1.534.0
[1.533.0]: https://github.com/kothf/step-viewer/compare/v1.532.0...v1.533.0
[1.532.0]: https://github.com/kothf/step-viewer/compare/v1.531.0...v1.532.0
[1.531.0]: https://github.com/kothf/step-viewer/compare/v1.530.0...v1.531.0
[1.530.0]: https://github.com/kothf/step-viewer/compare/v1.529.0...v1.530.0
[1.529.0]: https://github.com/kothf/step-viewer/compare/v1.528.0...v1.529.0
[1.528.0]: https://github.com/kothf/step-viewer/compare/v1.527.0...v1.528.0
[1.527.0]: https://github.com/kothf/step-viewer/compare/v1.526.0...v1.527.0
[1.526.0]: https://github.com/kothf/step-viewer/compare/v1.525.0...v1.526.0
[1.525.0]: https://github.com/kothf/step-viewer/compare/v1.524.0...v1.525.0
[1.524.0]: https://github.com/kothf/step-viewer/compare/v1.523.0...v1.524.0
[1.523.0]: https://github.com/kothf/step-viewer/compare/v1.522.0...v1.523.0
[1.522.0]: https://github.com/kothf/step-viewer/compare/v1.521.0...v1.522.0
[1.521.0]: https://github.com/kothf/step-viewer/compare/v1.520.0...v1.521.0
[1.520.0]: https://github.com/kothf/step-viewer/compare/v1.519.0...v1.520.0
[1.519.0]: https://github.com/kothf/step-viewer/compare/v1.518.0...v1.519.0
[1.518.0]: https://github.com/kothf/step-viewer/compare/v1.517.0...v1.518.0
[1.517.0]: https://github.com/kothf/step-viewer/compare/v1.516.0...v1.517.0
[1.516.0]: https://github.com/kothf/step-viewer/compare/v1.515.0...v1.516.0
[1.515.0]: https://github.com/kothf/step-viewer/compare/v1.514.0...v1.515.0
[1.514.0]: https://github.com/kothf/step-viewer/compare/v1.513.0...v1.514.0
[1.513.0]: https://github.com/kothf/step-viewer/compare/v1.512.0...v1.513.0
[1.512.0]: https://github.com/kothf/step-viewer/compare/v1.511.0...v1.512.0
[1.511.0]: https://github.com/kothf/step-viewer/compare/v1.510.0...v1.511.0
[1.510.0]: https://github.com/kothf/step-viewer/compare/v1.509.0...v1.510.0
[1.509.0]: https://github.com/kothf/step-viewer/compare/v1.508.0...v1.509.0
[1.508.0]: https://github.com/kothf/step-viewer/compare/v1.507.0...v1.508.0
[1.507.0]: https://github.com/kothf/step-viewer/compare/v1.506.0...v1.507.0
[1.506.0]: https://github.com/kothf/step-viewer/compare/v1.505.0...v1.506.0
[1.505.0]: https://github.com/kothf/step-viewer/compare/v1.504.0...v1.505.0
[1.504.0]: https://github.com/kothf/step-viewer/compare/v1.503.0...v1.504.0
[1.503.0]: https://github.com/kothf/step-viewer/compare/v1.502.0...v1.503.0
[1.502.0]: https://github.com/kothf/step-viewer/compare/v1.501.0...v1.502.0
[1.501.0]: https://github.com/kothf/step-viewer/compare/v1.500.0...v1.501.0
[1.500.0]: https://github.com/kothf/step-viewer/compare/v1.499.0...v1.500.0
[1.499.0]: https://github.com/kothf/step-viewer/compare/v1.498.0...v1.499.0
[1.498.0]: https://github.com/kothf/step-viewer/compare/v1.497.0...v1.498.0
[1.497.0]: https://github.com/kothf/step-viewer/compare/v1.496.0...v1.497.0
[1.496.0]: https://github.com/kothf/step-viewer/compare/v1.495.0...v1.496.0
[1.495.0]: https://github.com/kothf/step-viewer/compare/v1.494.0...v1.495.0
[1.494.0]: https://github.com/kothf/step-viewer/compare/v1.493.0...v1.494.0
[1.493.0]: https://github.com/kothf/step-viewer/compare/v1.492.0...v1.493.0
[1.492.0]: https://github.com/kothf/step-viewer/compare/v1.491.0...v1.492.0
[1.491.0]: https://github.com/kothf/step-viewer/compare/v1.490.0...v1.491.0
[1.490.0]: https://github.com/kothf/step-viewer/compare/v1.489.0...v1.490.0
[1.489.0]: https://github.com/kothf/step-viewer/compare/v1.488.0...v1.489.0
[1.488.0]: https://github.com/kothf/step-viewer/compare/v1.487.0...v1.488.0
[1.487.0]: https://github.com/kothf/step-viewer/compare/v1.486.0...v1.487.0
[1.486.0]: https://github.com/kothf/step-viewer/compare/v1.485.0...v1.486.0
[1.485.0]: https://github.com/kothf/step-viewer/compare/v1.484.0...v1.485.0
[1.484.0]: https://github.com/kothf/step-viewer/compare/v1.483.0...v1.484.0
[1.483.0]: https://github.com/kothf/step-viewer/compare/v1.482.0...v1.483.0
[1.482.0]: https://github.com/kothf/step-viewer/compare/v1.481.0...v1.482.0
[1.481.0]: https://github.com/kothf/step-viewer/compare/v1.480.0...v1.481.0
[1.480.0]: https://github.com/kothf/step-viewer/compare/v1.479.0...v1.480.0
[1.479.0]: https://github.com/kothf/step-viewer/compare/v1.478.0...v1.479.0
[1.478.0]: https://github.com/kothf/step-viewer/compare/v1.477.0...v1.478.0
[1.477.0]: https://github.com/kothf/step-viewer/compare/v1.476.0...v1.477.0
[1.476.0]: https://github.com/kothf/step-viewer/compare/v1.475.0...v1.476.0
[1.475.0]: https://github.com/kothf/step-viewer/compare/v1.474.0...v1.475.0
[1.474.0]: https://github.com/kothf/step-viewer/compare/v1.473.0...v1.474.0
[1.473.0]: https://github.com/kothf/step-viewer/compare/v1.472.0...v1.473.0
[1.472.0]: https://github.com/kothf/step-viewer/compare/v1.471.0...v1.472.0
[1.471.0]: https://github.com/kothf/step-viewer/compare/v1.470.0...v1.471.0
[1.470.0]: https://github.com/kothf/step-viewer/compare/v1.469.0...v1.470.0
[1.469.0]: https://github.com/kothf/step-viewer/compare/v1.468.0...v1.469.0
[1.468.0]: https://github.com/kothf/step-viewer/compare/v1.467.0...v1.468.0
[1.467.0]: https://github.com/kothf/step-viewer/compare/v1.466.0...v1.467.0
[1.466.0]: https://github.com/kothf/step-viewer/compare/v1.465.0...v1.466.0
[1.465.0]: https://github.com/kothf/step-viewer/compare/v1.464.0...v1.465.0
[1.464.0]: https://github.com/kothf/step-viewer/compare/v1.463.0...v1.464.0
[1.463.0]: https://github.com/kothf/step-viewer/compare/v1.462.0...v1.463.0
[1.462.0]: https://github.com/kothf/step-viewer/compare/v1.461.0...v1.462.0
[1.461.0]: https://github.com/kothf/step-viewer/compare/v1.460.0...v1.461.0
[1.460.0]: https://github.com/kothf/step-viewer/compare/v1.459.0...v1.460.0
[1.459.0]: https://github.com/kothf/step-viewer/compare/v1.458.0...v1.459.0
[1.458.0]: https://github.com/kothf/step-viewer/compare/v1.457.0...v1.458.0
[1.457.0]: https://github.com/kothf/step-viewer/compare/v1.456.0...v1.457.0
[1.456.0]: https://github.com/kothf/step-viewer/compare/v1.455.0...v1.456.0
[1.455.0]: https://github.com/kothf/step-viewer/compare/v1.454.0...v1.455.0
[1.454.0]: https://github.com/kothf/step-viewer/compare/v1.453.0...v1.454.0
[1.453.0]: https://github.com/kothf/step-viewer/compare/v1.452.0...v1.453.0
[1.452.0]: https://github.com/kothf/step-viewer/compare/v1.451.0...v1.452.0
[1.451.0]: https://github.com/kothf/step-viewer/compare/v1.450.0...v1.451.0
[1.450.0]: https://github.com/kothf/step-viewer/compare/v1.449.0...v1.450.0
[1.449.0]: https://github.com/kothf/step-viewer/compare/v1.448.0...v1.449.0
[1.448.0]: https://github.com/kothf/step-viewer/compare/v1.447.0...v1.448.0
[1.447.0]: https://github.com/kothf/step-viewer/compare/v1.446.0...v1.447.0
[1.446.0]: https://github.com/kothf/step-viewer/compare/v1.445.0...v1.446.0
[1.445.0]: https://github.com/kothf/step-viewer/compare/v1.444.0...v1.445.0
[1.444.0]: https://github.com/kothf/step-viewer/compare/v1.443.0...v1.444.0
[1.443.0]: https://github.com/kothf/step-viewer/compare/v1.442.0...v1.443.0
[1.442.0]: https://github.com/kothf/step-viewer/compare/v1.441.0...v1.442.0
[1.441.0]: https://github.com/kothf/step-viewer/compare/v1.440.0...v1.441.0
[1.440.0]: https://github.com/kothf/step-viewer/compare/v1.439.0...v1.440.0
[1.439.0]: https://github.com/kothf/step-viewer/compare/v1.438.0...v1.439.0
[1.438.0]: https://github.com/kothf/step-viewer/compare/v1.437.0...v1.438.0
[1.437.0]: https://github.com/kothf/step-viewer/compare/v1.436.0...v1.437.0
[1.436.0]: https://github.com/kothf/step-viewer/compare/v1.435.0...v1.436.0
[1.435.0]: https://github.com/kothf/step-viewer/compare/v1.434.0...v1.435.0
[1.434.0]: https://github.com/kothf/step-viewer/compare/v1.433.0...v1.434.0
[1.433.0]: https://github.com/kothf/step-viewer/compare/v1.432.0...v1.433.0
[1.432.0]: https://github.com/kothf/step-viewer/compare/v1.431.0...v1.432.0
[1.431.0]: https://github.com/kothf/step-viewer/compare/v1.430.0...v1.431.0
[1.430.0]: https://github.com/kothf/step-viewer/compare/v1.429.0...v1.430.0
[1.429.0]: https://github.com/kothf/step-viewer/compare/v1.428.0...v1.429.0
[1.428.0]: https://github.com/kothf/step-viewer/compare/v1.427.0...v1.428.0
[1.427.0]: https://github.com/kothf/step-viewer/compare/v1.426.0...v1.427.0
[1.426.0]: https://github.com/kothf/step-viewer/compare/v1.425.0...v1.426.0
[1.425.0]: https://github.com/kothf/step-viewer/compare/v1.424.0...v1.425.0
[1.424.0]: https://github.com/kothf/step-viewer/compare/v1.423.0...v1.424.0
[1.423.0]: https://github.com/kothf/step-viewer/compare/v1.422.0...v1.423.0
[1.422.0]: https://github.com/kothf/step-viewer/compare/v1.421.0...v1.422.0
[1.421.0]: https://github.com/kothf/step-viewer/compare/v1.420.0...v1.421.0
[1.420.0]: https://github.com/kothf/step-viewer/compare/v1.419.0...v1.420.0
[1.419.0]: https://github.com/kothf/step-viewer/compare/v1.418.0...v1.419.0
[1.418.0]: https://github.com/kothf/step-viewer/compare/v1.417.0...v1.418.0
[1.417.0]: https://github.com/kothf/step-viewer/compare/v1.416.0...v1.417.0
[1.416.0]: https://github.com/kothf/step-viewer/compare/v1.415.0...v1.416.0
[1.415.0]: https://github.com/kothf/step-viewer/compare/v1.414.0...v1.415.0
[1.414.0]: https://github.com/kothf/step-viewer/compare/v1.413.0...v1.414.0
[1.413.0]: https://github.com/kothf/step-viewer/compare/v1.412.0...v1.413.0
[1.412.0]: https://github.com/kothf/step-viewer/compare/v1.411.0...v1.412.0
[1.411.0]: https://github.com/kothf/step-viewer/compare/v1.410.0...v1.411.0
[1.410.0]: https://github.com/kothf/step-viewer/compare/v1.409.0...v1.410.0
[1.409.0]: https://github.com/kothf/step-viewer/compare/v1.408.0...v1.409.0
[1.408.0]: https://github.com/kothf/step-viewer/compare/v1.407.0...v1.408.0
[1.407.0]: https://github.com/kothf/step-viewer/compare/v1.406.0...v1.407.0
[1.406.0]: https://github.com/kothf/step-viewer/compare/v1.405.0...v1.406.0
[1.405.0]: https://github.com/kothf/step-viewer/compare/v1.404.0...v1.405.0
[1.404.0]: https://github.com/kothf/step-viewer/compare/v1.403.0...v1.404.0
[1.403.0]: https://github.com/kothf/step-viewer/compare/v1.402.0...v1.403.0
[1.402.0]: https://github.com/kothf/step-viewer/compare/v1.401.0...v1.402.0
[1.401.0]: https://github.com/kothf/step-viewer/compare/v1.400.0...v1.401.0
[1.400.0]: https://github.com/kothf/step-viewer/compare/v1.399.0...v1.400.0
[1.399.0]: https://github.com/kothf/step-viewer/compare/v1.398.0...v1.399.0
[1.398.0]: https://github.com/kothf/step-viewer/compare/v1.397.0...v1.398.0
[1.397.0]: https://github.com/kothf/step-viewer/compare/v1.396.0...v1.397.0
[1.396.0]: https://github.com/kothf/step-viewer/compare/v1.395.0...v1.396.0
[1.395.0]: https://github.com/kothf/step-viewer/compare/v1.394.0...v1.395.0
[1.394.0]: https://github.com/kothf/step-viewer/compare/v1.393.0...v1.394.0
[1.393.0]: https://github.com/kothf/step-viewer/compare/v1.392.0...v1.393.0
[1.392.0]: https://github.com/kothf/step-viewer/compare/v1.391.0...v1.392.0
[1.391.0]: https://github.com/kothf/step-viewer/compare/v1.390.0...v1.391.0
[1.390.0]: https://github.com/kothf/step-viewer/compare/v1.389.0...v1.390.0
[1.389.0]: https://github.com/kothf/step-viewer/compare/v1.388.0...v1.389.0
[1.388.0]: https://github.com/kothf/step-viewer/compare/v1.387.0...v1.388.0
[1.387.0]: https://github.com/kothf/step-viewer/compare/v1.386.0...v1.387.0
[1.386.0]: https://github.com/kothf/step-viewer/compare/v1.385.0...v1.386.0
[1.385.0]: https://github.com/kothf/step-viewer/compare/v1.384.0...v1.385.0
[1.384.0]: https://github.com/kothf/step-viewer/compare/v1.383.0...v1.384.0
[1.383.0]: https://github.com/kothf/step-viewer/compare/v1.382.0...v1.383.0
[1.382.0]: https://github.com/kothf/step-viewer/compare/v1.381.0...v1.382.0
[1.381.0]: https://github.com/kothf/step-viewer/compare/v1.380.0...v1.381.0
[1.380.0]: https://github.com/kothf/step-viewer/compare/v1.379.0...v1.380.0
[1.379.0]: https://github.com/kothf/step-viewer/compare/v1.378.0...v1.379.0
[1.378.0]: https://github.com/kothf/step-viewer/compare/v1.377.0...v1.378.0
[1.377.0]: https://github.com/kothf/step-viewer/compare/v1.376.0...v1.377.0
[1.376.0]: https://github.com/kothf/step-viewer/compare/v1.375.0...v1.376.0
[1.375.0]: https://github.com/kothf/step-viewer/compare/v1.374.0...v1.375.0
[1.374.0]: https://github.com/kothf/step-viewer/compare/v1.373.0...v1.374.0
[1.373.0]: https://github.com/kothf/step-viewer/compare/v1.372.0...v1.373.0
[1.372.0]: https://github.com/kothf/step-viewer/compare/v1.371.0...v1.372.0
[1.371.0]: https://github.com/kothf/step-viewer/compare/v1.365.0...v1.371.0
[1.365.0]: https://github.com/kothf/step-viewer/compare/v1.363.0...v1.365.0
[1.363.0]: https://github.com/kothf/step-viewer/compare/v1.357.0...v1.363.0
[1.357.0]: https://github.com/kothf/step-viewer/compare/v1.356.0...v1.357.0
[1.356.0]: https://github.com/kothf/step-viewer/compare/v1.355.0...v1.356.0
[1.355.0]: https://github.com/kothf/step-viewer/compare/v1.354.0...v1.355.0
[1.354.0]: https://github.com/kothf/step-viewer/compare/v1.353.0...v1.354.0
[1.353.0]: https://github.com/kothf/step-viewer/compare/v1.352.0...v1.353.0
[1.352.0]: https://github.com/kothf/step-viewer/compare/v1.351.0...v1.352.0
[1.351.0]: https://github.com/kothf/step-viewer/compare/v1.350.0...v1.351.0
[1.350.0]: https://github.com/kothf/step-viewer/compare/v1.349.0...v1.350.0
[1.349.0]: https://github.com/kothf/step-viewer/compare/v1.348.0...v1.349.0
[1.348.0]: https://github.com/kothf/step-viewer/compare/v1.346.0...v1.348.0
[1.346.0]: https://github.com/kothf/step-viewer/compare/v1.344.0...v1.346.0
[1.344.0]: https://github.com/kothf/step-viewer/compare/v1.343.0...v1.344.0
[1.343.0]: https://github.com/kothf/step-viewer/compare/v1.342.0...v1.343.0
[1.342.0]: https://github.com/kothf/step-viewer/compare/v1.341.0...v1.342.0
[1.341.0]: https://github.com/kothf/step-viewer/compare/v1.340.0...v1.341.0
[1.340.0]: https://github.com/kothf/step-viewer/compare/v1.339.0...v1.340.0
[1.339.0]: https://github.com/kothf/step-viewer/compare/v1.338.0...v1.339.0
[1.338.0]: https://github.com/kothf/step-viewer/compare/v1.337.0...v1.338.0
[1.337.0]: https://github.com/kothf/step-viewer/compare/v1.336.0...v1.337.0
[1.336.0]: https://github.com/kothf/step-viewer/compare/v1.335.0...v1.336.0
[1.335.0]: https://github.com/kothf/step-viewer/compare/v1.334.0...v1.335.0
[1.334.0]: https://github.com/kothf/step-viewer/compare/v1.333.0...v1.334.0
[1.333.0]: https://github.com/kothf/step-viewer/compare/v1.332.0...v1.333.0
[1.332.0]: https://github.com/kothf/step-viewer/compare/v1.331.0...v1.332.0
[1.331.0]: https://github.com/kothf/step-viewer/compare/v1.330.0...v1.331.0
[1.330.0]: https://github.com/kothf/step-viewer/compare/v1.329.0...v1.330.0
[1.329.0]: https://github.com/kothf/step-viewer/compare/v1.328.0...v1.329.0
[1.328.0]: https://github.com/kothf/step-viewer/compare/v1.327.0...v1.328.0
[1.327.0]: https://github.com/kothf/step-viewer/compare/v1.326.0...v1.327.0
[1.326.0]: https://github.com/kothf/step-viewer/compare/v1.325.0...v1.326.0
[1.325.0]: https://github.com/kothf/step-viewer/compare/v1.324.0...v1.325.0
[1.324.0]: https://github.com/kothf/step-viewer/compare/v1.323.0...v1.324.0
[1.323.0]: https://github.com/kothf/step-viewer/compare/v1.322.0...v1.323.0
[1.322.0]: https://github.com/kothf/step-viewer/compare/v1.321.0...v1.322.0
[1.321.0]: https://github.com/kothf/step-viewer/compare/v1.320.0...v1.321.0
[1.320.0]: https://github.com/kothf/step-viewer/compare/v1.319.0...v1.320.0
[1.319.0]: https://github.com/kothf/step-viewer/compare/v1.318.0...v1.319.0
[1.318.0]: https://github.com/kothf/step-viewer/compare/v1.317.0...v1.318.0
[1.317.0]: https://github.com/kothf/step-viewer/compare/v1.316.0...v1.317.0
[1.316.0]: https://github.com/kothf/step-viewer/compare/v1.315.0...v1.316.0
[1.315.0]: https://github.com/kothf/step-viewer/compare/v1.314.0...v1.315.0
[1.314.0]: https://github.com/kothf/step-viewer/compare/v1.313.0...v1.314.0
[1.313.0]: https://github.com/kothf/step-viewer/compare/v1.312.0...v1.313.0
[1.312.0]: https://github.com/kothf/step-viewer/compare/v1.311.0...v1.312.0
[1.311.0]: https://github.com/kothf/step-viewer/compare/v1.310.0...v1.311.0
[1.310.0]: https://github.com/kothf/step-viewer/compare/v1.309.0...v1.310.0
[1.309.0]: https://github.com/kothf/step-viewer/compare/v1.308.0...v1.309.0
[1.308.0]: https://github.com/kothf/step-viewer/compare/v1.307.0...v1.308.0
[1.307.0]: https://github.com/kothf/step-viewer/compare/v1.306.0...v1.307.0
[1.306.0]: https://github.com/kothf/step-viewer/compare/v1.305.0...v1.306.0
[1.305.0]: https://github.com/kothf/step-viewer/compare/v1.304.0...v1.305.0
[1.304.0]: https://github.com/kothf/step-viewer/compare/v1.303.0...v1.304.0
[1.303.0]: https://github.com/kothf/step-viewer/compare/v1.302.0...v1.303.0
[1.302.0]: https://github.com/kothf/step-viewer/compare/v1.300.0...v1.302.0
[1.300.0]: https://github.com/kothf/step-viewer/compare/v1.298.0...v1.300.0
[1.298.0]: https://github.com/kothf/step-viewer/compare/v1.297.0...v1.298.0
[1.297.0]: https://github.com/kothf/step-viewer/compare/v1.296.0...v1.297.0
[1.296.0]: https://github.com/kothf/step-viewer/compare/v1.295.0...v1.296.0
[1.295.0]: https://github.com/kothf/step-viewer/compare/v1.290.0...v1.295.0
[1.290.0]: https://github.com/kothf/step-viewer/compare/v1.286.0...v1.290.0
[1.286.0]: https://github.com/kothf/step-viewer/compare/v1.284.0...v1.286.0
[1.284.0]: https://github.com/kothf/step-viewer/compare/v1.282.0...v1.284.0
[1.282.0]: https://github.com/kothf/step-viewer/compare/v1.279.0...v1.282.0
[1.279.0]: https://github.com/kothf/step-viewer/compare/v1.276.0...v1.279.0
[1.276.0]: https://github.com/kothf/step-viewer/compare/v1.275.0...v1.276.0
[1.275.0]: https://github.com/kothf/step-viewer/compare/v1.274.0...v1.275.0
[1.274.0]: https://github.com/kothf/step-viewer/compare/v1.271.0...v1.274.0
[1.271.0]: https://github.com/kothf/step-viewer/compare/v1.269.0...v1.271.0
[1.269.0]: https://github.com/kothf/step-viewer/compare/v1.268.0...v1.269.0
[1.268.0]: https://github.com/kothf/step-viewer/compare/v1.266.0...v1.268.0
[1.266.0]: https://github.com/kothf/step-viewer/compare/v1.263.0...v1.266.0
[1.263.0]: https://github.com/kothf/step-viewer/compare/v1.259.0...v1.263.0
[1.259.0]: https://github.com/kothf/step-viewer/compare/v1.256.0...v1.259.0
[1.256.0]: https://github.com/kothf/step-viewer/compare/v1.253.0...v1.256.0
[1.253.0]: https://github.com/kothf/step-viewer/compare/v1.252.0...v1.253.0
[1.252.0]: https://github.com/kothf/step-viewer/compare/v1.251.0...v1.252.0
[1.251.0]: https://github.com/kothf/step-viewer/compare/v1.250.0...v1.251.0
[1.250.0]: https://github.com/kothf/step-viewer/compare/v1.248.0...v1.250.0
[1.248.0]: https://github.com/kothf/step-viewer/compare/v1.247.0...v1.248.0
[1.247.0]: https://github.com/kothf/step-viewer/compare/v1.245.0...v1.247.0
[1.245.0]: https://github.com/kothf/step-viewer/compare/v1.241.0...v1.245.0
[1.241.0]: https://github.com/kothf/step-viewer/compare/v1.240.0...v1.241.0
[1.240.0]: https://github.com/kothf/step-viewer/compare/v1.239.0...v1.240.0
[1.239.0]: https://github.com/kothf/step-viewer/compare/v1.237.0...v1.239.0
[1.237.0]: https://github.com/kothf/step-viewer/compare/v1.236.0...v1.237.0
[1.236.0]: https://github.com/kothf/step-viewer/compare/v1.234.0...v1.236.0
[1.234.0]: https://github.com/kothf/step-viewer/compare/v1.233.0...v1.234.0
[1.233.0]: https://github.com/kothf/step-viewer/compare/v1.232.0...v1.233.0
[1.232.0]: https://github.com/kothf/step-viewer/compare/v1.231.0...v1.232.0
[1.231.0]: https://github.com/kothf/step-viewer/compare/v1.229.0...v1.231.0
[1.229.0]: https://github.com/kothf/step-viewer/compare/v1.226.0...v1.229.0
[1.226.0]: https://github.com/kothf/step-viewer/compare/v1.219.0...v1.226.0
[1.219.0]: https://github.com/kothf/step-viewer/compare/v1.215.0...v1.219.0
[1.215.0]: https://github.com/kothf/step-viewer/compare/v1.211.0...v1.215.0
[1.211.0]: https://github.com/kothf/step-viewer/compare/v1.208.0...v1.211.0
[1.208.0]: https://github.com/kothf/step-viewer/compare/v1.206.0...v1.208.0
[1.206.0]: https://github.com/kothf/step-viewer/compare/v1.205.0...v1.206.0
[1.205.0]: https://github.com/kothf/step-viewer/compare/v1.202.0...v1.205.0
[1.202.0]: https://github.com/kothf/step-viewer/compare/v1.200.0...v1.202.0
[1.200.0]: https://github.com/kothf/step-viewer/compare/v1.199.0...v1.200.0
[1.199.0]: https://github.com/kothf/step-viewer/compare/v1.197.0...v1.199.0
[1.197.0]: https://github.com/kothf/step-viewer/compare/v1.196.0...v1.197.0
[1.196.0]: https://github.com/kothf/step-viewer/compare/v1.194.0...v1.196.0
[1.194.0]: https://github.com/kothf/step-viewer/compare/v1.191.0...v1.194.0
[1.191.0]: https://github.com/kothf/step-viewer/compare/v1.190.0...v1.191.0
[1.190.0]: https://github.com/kothf/step-viewer/compare/v1.189.0...v1.190.0
[1.189.0]: https://github.com/kothf/step-viewer/compare/v1.187.0...v1.189.0
[1.187.0]: https://github.com/kothf/step-viewer/compare/v1.184.0...v1.187.0
[1.184.0]: https://github.com/kothf/step-viewer/compare/v1.183.0...v1.184.0
[1.183.0]: https://github.com/kothf/step-viewer/compare/v1.181.0...v1.183.0
[1.181.0]: https://github.com/kothf/step-viewer/compare/v1.180.0...v1.181.0
[1.180.0]: https://github.com/kothf/step-viewer/compare/v1.178.0...v1.180.0
[1.178.0]: https://github.com/kothf/step-viewer/compare/v1.177.0...v1.178.0
[1.177.0]: https://github.com/kothf/step-viewer/compare/v1.176.0...v1.177.0
[1.176.0]: https://github.com/kothf/step-viewer/compare/v1.175.0...v1.176.0
[1.175.0]: https://github.com/kothf/step-viewer/compare/v1.174.0...v1.175.0
[1.174.0]: https://github.com/kothf/step-viewer/compare/v1.173.0...v1.174.0
[1.173.0]: https://github.com/kothf/step-viewer/compare/v1.169.0...v1.173.0
[1.169.0]: https://github.com/kothf/step-viewer/compare/v1.168.0...v1.169.0
[1.168.0]: https://github.com/kothf/step-viewer/compare/v1.167.0...v1.168.0
[1.167.0]: https://github.com/kothf/step-viewer/compare/v1.166.0...v1.167.0
[1.166.0]: https://github.com/kothf/step-viewer/compare/v1.164.0...v1.166.0
[1.164.0]: https://github.com/kothf/step-viewer/compare/v1.163.0...v1.164.0
[1.163.0]: https://github.com/kothf/step-viewer/compare/v1.161.0...v1.163.0
[1.161.0]: https://github.com/kothf/step-viewer/compare/v1.160.0...v1.161.0
[1.160.0]: https://github.com/kothf/step-viewer/compare/v1.158.0...v1.160.0
[1.158.0]: https://github.com/kothf/step-viewer/compare/v1.157.0...v1.158.0
[1.157.0]: https://github.com/kothf/step-viewer/compare/v1.156.0...v1.157.0
[1.156.0]: https://github.com/kothf/step-viewer/compare/v1.153.0...v1.156.0
[1.153.0]: https://github.com/kothf/step-viewer/compare/v1.152.0...v1.153.0
[1.152.0]: https://github.com/kothf/step-viewer/compare/v1.151.0...v1.152.0
[1.151.0]: https://github.com/kothf/step-viewer/compare/v1.150.0...v1.151.0
[1.150.0]: https://github.com/kothf/step-viewer/compare/v1.147.0...v1.150.0
[1.147.0]: https://github.com/kothf/step-viewer/compare/v1.146.0...v1.147.0
[1.146.0]: https://github.com/kothf/step-viewer/compare/v1.144.0...v1.146.0
[1.144.0]: https://github.com/kothf/step-viewer/compare/v1.143.0...v1.144.0
[1.143.0]: https://github.com/kothf/step-viewer/compare/v1.142.0...v1.143.0
[1.142.0]: https://github.com/kothf/step-viewer/compare/v1.141.0...v1.142.0
[1.141.0]: https://github.com/kothf/step-viewer/compare/v1.140.0...v1.141.0
[1.140.0]: https://github.com/kothf/step-viewer/compare/v1.139.0...v1.140.0
[1.139.0]: https://github.com/kothf/step-viewer/compare/v1.138.0...v1.139.0
[1.138.0]: https://github.com/kothf/step-viewer/compare/v1.137.0...v1.138.0
[1.137.0]: https://github.com/kothf/step-viewer/compare/v1.135.0...v1.137.0
[1.135.0]: https://github.com/kothf/step-viewer/compare/v1.134.0...v1.135.0
[1.134.0]: https://github.com/kothf/step-viewer/compare/v1.133.0...v1.134.0
[1.133.0]: https://github.com/kothf/step-viewer/compare/v1.131.0...v1.133.0
[1.131.0]: https://github.com/kothf/step-viewer/compare/v1.129.0...v1.131.0
[1.129.0]: https://github.com/kothf/step-viewer/compare/v1.126.0...v1.129.0
[1.126.0]: https://github.com/kothf/step-viewer/compare/v1.125.0...v1.126.0
[1.125.0]: https://github.com/kothf/step-viewer/compare/v1.122.0...v1.125.0
[1.122.0]: https://github.com/kothf/step-viewer/compare/v1.121.0...v1.122.0
[1.121.0]: https://github.com/kothf/step-viewer/compare/v1.120.0...v1.121.0
[1.120.0]: https://github.com/kothf/step-viewer/compare/v1.119.0...v1.120.0
[1.119.0]: https://github.com/kothf/step-viewer/compare/v1.118.0...v1.119.0
[1.118.0]: https://github.com/kothf/step-viewer/compare/v1.116.0...v1.118.0
[1.116.0]: https://github.com/kothf/step-viewer/compare/v1.115.0...v1.116.0
[1.115.0]: https://github.com/kothf/step-viewer/compare/v1.114.0...v1.115.0
[1.114.0]: https://github.com/kothf/step-viewer/compare/v1.112.0...v1.114.0
[1.112.0]: https://github.com/kothf/step-viewer/compare/v1.110.0...v1.112.0
[1.110.0]: https://github.com/kothf/step-viewer/compare/v1.108.0...v1.110.0
[1.108.0]: https://github.com/kothf/step-viewer/compare/v1.107.0...v1.108.0
[1.107.0]: https://github.com/kothf/step-viewer/compare/v1.106.0...v1.107.0
[1.106.0]: https://github.com/kothf/step-viewer/compare/v1.104.0...v1.106.0
[1.104.0]: https://github.com/kothf/step-viewer/compare/v1.101.0...v1.104.0
[1.101.0]: https://github.com/kothf/step-viewer/compare/v1.100.0...v1.101.0
[1.100.0]: https://github.com/kothf/step-viewer/compare/v1.99.0...v1.100.0
[1.99.0]: https://github.com/kothf/step-viewer/compare/v1.98.0...v1.99.0
[1.98.0]: https://github.com/kothf/step-viewer/compare/v1.97.0...v1.98.0
[1.97.0]: https://github.com/kothf/step-viewer/compare/v1.96.0...v1.97.0
[1.96.0]: https://github.com/kothf/step-viewer/compare/v1.94.0...v1.96.0
[1.94.0]: https://github.com/kothf/step-viewer/compare/v1.92.0...v1.94.0
[1.92.0]: https://github.com/kothf/step-viewer/compare/v1.90.0...v1.92.0
[1.90.0]: https://github.com/kothf/step-viewer/compare/v1.89.0...v1.90.0
[1.89.0]: https://github.com/kothf/step-viewer/compare/v1.88.0...v1.89.0
[1.88.0]: https://github.com/kothf/step-viewer/compare/v1.87.0...v1.88.0
[1.87.0]: https://github.com/kothf/step-viewer/compare/v1.86.0...v1.87.0
[1.86.0]: https://github.com/kothf/step-viewer/compare/v1.85.0...v1.86.0
[1.85.0]: https://github.com/kothf/step-viewer/compare/v1.84.0...v1.85.0
[1.84.0]: https://github.com/kothf/step-viewer/compare/v1.83.0...v1.84.0
[1.83.0]: https://github.com/kothf/step-viewer/compare/v1.82.0...v1.83.0
[1.82.0]: https://github.com/kothf/step-viewer/compare/v1.81.0...v1.82.0
[1.81.0]: https://github.com/kothf/step-viewer/compare/v1.80.0...v1.81.0
[1.80.0]: https://github.com/kothf/step-viewer/compare/v1.79.0...v1.80.0
[1.79.0]: https://github.com/kothf/step-viewer/compare/v1.78.0...v1.79.0
[1.78.0]: https://github.com/kothf/step-viewer/compare/v1.77.0...v1.78.0
[1.77.0]: https://github.com/kothf/step-viewer/compare/v1.76.0...v1.77.0
[1.76.0]: https://github.com/kothf/step-viewer/compare/v1.75.0...v1.76.0
[1.75.0]: https://github.com/kothf/step-viewer/compare/v1.74.0...v1.75.0
[1.74.0]: https://github.com/kothf/step-viewer/compare/v1.73.0...v1.74.0
[1.73.0]: https://github.com/kothf/step-viewer/compare/v1.72.0...v1.73.0
[1.72.0]: https://github.com/kothf/step-viewer/compare/v1.71.0...v1.72.0
[1.71.0]: https://github.com/kothf/step-viewer/compare/v1.70.0...v1.71.0
[1.70.0]: https://github.com/kothf/step-viewer/compare/v1.69.0...v1.70.0
[1.69.0]: https://github.com/kothf/step-viewer/compare/v1.68.0...v1.69.0
[1.68.0]: https://github.com/kothf/step-viewer/compare/v1.67.0...v1.68.0
[1.67.0]: https://github.com/kothf/step-viewer/compare/v1.66.0...v1.67.0
[1.66.0]: https://github.com/kothf/step-viewer/compare/v1.65.0...v1.66.0
[1.65.0]: https://github.com/kothf/step-viewer/compare/v1.64.0...v1.65.0
[1.64.0]: https://github.com/kothf/step-viewer/compare/v1.63.0...v1.64.0
[1.63.0]: https://github.com/kothf/step-viewer/compare/v1.62.0...v1.63.0
[1.62.0]: https://github.com/kothf/step-viewer/compare/v1.61.0...v1.62.0
[1.61.0]: https://github.com/kothf/step-viewer/compare/v1.60.0...v1.61.0
[1.60.0]: https://github.com/kothf/step-viewer/compare/v1.59.0...v1.60.0
[1.59.0]: https://github.com/kothf/step-viewer/compare/v1.58.0...v1.59.0
[1.58.0]: https://github.com/kothf/step-viewer/compare/v1.57.0...v1.58.0
[1.57.0]: https://github.com/kothf/step-viewer/compare/v1.56.0...v1.57.0
[1.56.0]: https://github.com/kothf/step-viewer/compare/v1.55.0...v1.56.0
[1.55.0]: https://github.com/kothf/step-viewer/compare/v1.54.1...v1.55.0
[1.54.1]: https://github.com/kothf/step-viewer/compare/v1.54.0...v1.54.1
[1.54.0]: https://github.com/kothf/step-viewer/compare/v1.53.0...v1.54.0
[1.53.0]: https://github.com/kothf/step-viewer/compare/v1.52.0...v1.53.0
[1.52.0]: https://github.com/kothf/step-viewer/compare/v1.51.0...v1.52.0
[1.51.0]: https://github.com/kothf/step-viewer/compare/v1.50.0...v1.51.0
[1.50.0]: https://github.com/kothf/step-viewer/compare/v1.49.0...v1.50.0
[1.49.0]: https://github.com/kothf/step-viewer/compare/v1.48.0...v1.49.0
[1.48.0]: https://github.com/kothf/step-viewer/compare/v1.47.0...v1.48.0
[1.47.0]: https://github.com/kothf/step-viewer/compare/v1.46.0...v1.47.0
[1.46.0]: https://github.com/kothf/step-viewer/compare/v1.45.0...v1.46.0
[1.45.0]: https://github.com/kothf/step-viewer/compare/v1.44.0...v1.45.0
[1.44.0]: https://github.com/kothf/step-viewer/compare/v1.43.0...v1.44.0
[1.43.0]: https://github.com/kothf/step-viewer/compare/v1.42.0...v1.43.0
[1.42.0]: https://github.com/kothf/step-viewer/compare/v1.41.0...v1.42.0
[1.41.0]: https://github.com/kothf/step-viewer/compare/v1.40.0...v1.41.0
[1.40.0]: https://github.com/kothf/step-viewer/compare/v1.39.0...v1.40.0
[1.39.0]: https://github.com/kothf/step-viewer/compare/v1.38.0...v1.39.0
[1.38.0]: https://github.com/kothf/step-viewer/compare/v1.37.0...v1.38.0
[1.37.0]: https://github.com/kothf/step-viewer/compare/v1.36.0...v1.37.0
[1.36.0]: https://github.com/kothf/step-viewer/compare/v1.35.0...v1.36.0
[1.35.0]: https://github.com/kothf/step-viewer/compare/v1.34.0...v1.35.0
[1.34.0]: https://github.com/kothf/step-viewer/compare/v1.33.0...v1.34.0
[1.33.0]: https://github.com/kothf/step-viewer/compare/v1.32.0...v1.33.0
[1.32.0]: https://github.com/kothf/step-viewer/compare/v1.31.0...v1.32.0
[1.31.0]: https://github.com/kothf/step-viewer/compare/v1.30.0...v1.31.0
[1.30.0]: https://github.com/kothf/step-viewer/compare/v1.29.0...v1.30.0
[1.29.0]: https://github.com/kothf/step-viewer/compare/v1.28.0...v1.29.0
[1.28.0]: https://github.com/kothf/step-viewer/compare/v1.27.0...v1.28.0
[1.27.0]: https://github.com/kothf/step-viewer/compare/v1.26.0...v1.27.0
[1.26.0]: https://github.com/kothf/step-viewer/compare/v1.25.0...v1.26.0
[1.25.0]: https://github.com/kothf/step-viewer/compare/v1.24.0...v1.25.0
[1.24.0]: https://github.com/kothf/step-viewer/compare/v1.23.0...v1.24.0
[1.23.0]: https://github.com/kothf/step-viewer/compare/v1.22.0...v1.23.0
[1.22.0]: https://github.com/kothf/step-viewer/compare/v1.21.0...v1.22.0
[1.21.0]: https://github.com/kothf/step-viewer/compare/v1.20.0...v1.21.0
[1.20.0]: https://github.com/kothf/step-viewer/compare/v1.19.4...v1.20.0
[1.19.4]: https://github.com/kothf/step-viewer/compare/v1.19.3...v1.19.4
[1.19.3]: https://github.com/kothf/step-viewer/compare/v1.19.2...v1.19.3
[1.19.2]: https://github.com/kothf/step-viewer/compare/v1.19.1...v1.19.2
[1.19.1]: https://github.com/kothf/step-viewer/compare/v1.19.0...v1.19.1
[1.19.0]: https://github.com/kothf/step-viewer/compare/v1.18.0...v1.19.0
[1.18.0]: https://github.com/kothf/step-viewer/compare/v1.17.0...v1.18.0
[1.17.0]: https://github.com/kothf/step-viewer/compare/v1.16.0...v1.17.0
[1.16.0]: https://github.com/kothf/step-viewer/compare/v1.15.0...v1.16.0
[1.15.0]: https://github.com/kothf/step-viewer/compare/v1.14.1...v1.15.0
[1.14.1]: https://github.com/kothf/step-viewer/compare/v1.14.0...v1.14.1
[1.14.0]: https://github.com/kothf/step-viewer/compare/v1.13.2...v1.14.0
[1.13.2]: https://github.com/kothf/step-viewer/compare/v1.13.1...v1.13.2
[1.13.1]: https://github.com/kothf/step-viewer/compare/v1.13.0...v1.13.1
[1.13.0]: https://github.com/kothf/step-viewer/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/kothf/step-viewer/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/kothf/step-viewer/compare/v1.10.1...v1.11.0
[1.10.1]: https://github.com/kothf/step-viewer/compare/v1.10.0...v1.10.1
[1.10.0]: https://github.com/kothf/step-viewer/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/kothf/step-viewer/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/kothf/step-viewer/compare/v1.7.1...v1.8.0
[1.7.1]: https://github.com/kothf/step-viewer/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/kothf/step-viewer/compare/v1.6.1...v1.7.0
[1.6.1]: https://github.com/kothf/step-viewer/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/kothf/step-viewer/compare/v1.5.1...v1.6.0
[1.5.1]: https://github.com/kothf/step-viewer/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/kothf/step-viewer/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/kothf/step-viewer/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/kothf/step-viewer/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/kothf/step-viewer/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/kothf/step-viewer/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/kothf/step-viewer/releases/tag/v1.0.0

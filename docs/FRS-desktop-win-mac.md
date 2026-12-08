# MöbiusCAD Desktop on Windows and macOS: Functional Requirements Specification

| | |
| --- | --- |
| Document | FRS-MCAD-DESKTOP-WM, desktop builds of MöbiusCAD for Windows and macOS |
| Version | 0.1 |
| Date | 2026-12-08 |
| Owner | Andrey Dumchin |
| Product baseline | MöbiusCAD 1.880.0: the Linux desktop app (`src-tauri/`, Tauri 2, `.deb` on every release, APT at kothf.github.io/apt) with native files, menus, the native factorisation (`src-tauri/chol`), the native flow solver and grid (`src-tauri/flow`) and the native STEP/IGES/BREP reader (`native/occt-import`) |
| Status | W1 in progress. Open decisions in section 9. |

---

## 1. Purpose and scope

The Linux desktop app gives the analyses all cores, native solvers and more than 4 GB of memory. Most engineers work on Windows or macOS, so this document specifies the same app for those two systems, built by the same release, on GitHub's free hosted runners.

In scope: a Windows installer and a macOS disk image on every release; everything the Linux app does (files by path, menus, drag and drop, double-click on a file, one window, the close prompt, native solvers, native reader); a self-test the release runs on all three systems; how people get and update the app.

Out of scope: an app store listing (Microsoft Store, Mac App Store), Windows on ARM and Linux on ARM builds (x64 Windows apps run emulated on Windows on ARM), signing with a paid certificate (section 2), a different engine (the page stays the same web app in the system's web view).

## 2. Unsigned apps: what users see

Code signing that the systems trust costs money (Apple Developer Program 99 USD a year; Windows certificates from a certificate authority). The project stays within free tools, so the apps are not signed with a trusted certificate. What that means, said plainly in the download text and in Help:

| System | What happens on first open | What the user does |
| --- | --- | --- |
| Windows 10/11 | SmartScreen: "Windows protected your PC" (an unknown publisher) | **More info** ▸ **Run anyway**. Once per downloaded installer. |
| macOS 13 and later | The app is signed ad hoc (no Apple identity) and not notarised. A downloaded copy is blocked: "MöbiusCAD can't be opened because Apple cannot check it" | Open it once, then **System Settings ▸ Privacy & Security ▸ Open Anyway** (macOS 15 and later have no right-click ▸ Open shortcut). Or in Terminal: `xattr -dr com.apple.quarantine /Applications/MöbiusCAD.app`. Once per installed version. |

A free option that may come later: the SignPath Foundation signs open-source Windows apps without charge after an application (decision D-2). There is no free equivalent for macOS.

## 3. Platforms

| | Windows | macOS |
| --- | --- | --- |
| Versions | Windows 10 (1809 and later) and 11, x64 | macOS 12 Monterey and later |
| CPU | x86-64 | Apple silicon and Intel: one universal app |
| Web view | WebView2 (Chromium; in Windows 11 and in current Windows 10; the installer fetches it when missing) | WKWebView (Safari's engine) |
| Package | `MobiusCAD_<v>_x64-setup.exe` (NSIS installer, per user, no administrator rights) | `MobiusCAD_<v>_universal.dmg` (drag to Applications) |
| Built on | `windows-2022` hosted runner | `macos-latest` hosted runner (Apple silicon), Intel half cross-compiled |

## 4. Phases

| Phase | Content | Release |
| --- | --- | --- |
| **W1 Builds** | Windows installer and macOS disk image from the Release workflow, attached to the GitHub release beside the `.deb`. The shell made portable: paths, opening links, machine memory, the macOS application and Edit menus, files opened by Finder. Native factorisation and native flow solver and grid in both (pure Rust). A self-test of the installed app on all three systems in CI. The STEP reader stays WebAssembly there for now (the app already falls back when the native reader is missing). | one release |
| **W2 Native reader** | `mobiuscad-import` (OCCT 7.6.1 + occt-import-js 0.0.23 with our patch) cross-built for Windows on Linux with MinGW-w64 and linked statically (no runtime DLLs), built on macOS for both CPUs in one file and signed ad hoc, cached between runs like Linux, shipped inside the installer and the app bundle as a Tauri sidecar (`bundle.externalBin`). | one release |
| **W3 Getting it** | A "Desktop app" page in Help with the three downloads, what each system shows (section 2) and how to update. The app checks the latest release once a day when online and offers the download in the status bar (never downloads by itself; nothing when offline). | one release |
| **W4 Fit** | Shortcut labels as each system writes them (⌘ on macOS), files associated per system (Windows registry entries from the installer, macOS document types), open recent in the dock / jump list if cheap. | one release |

## 5. Functional requirements

IDs: `FR-DWM-nnn`. P1 = W1, P2 = W2, P3 = W3/W4.

### 5.1 Builds and release

| ID | Requirement | P |
| --- | --- | --- |
| FR-DWM-001 | The Release workflow builds the Windows installer and the macOS disk image from the same commit and version as the web release and the `.deb`, and attaches them to the GitHub release. A failed desktop build never blocks the web release (as the `.deb` today). | P1 |
| FR-DWM-002 | The builds run on GitHub's free hosted runners only (the repository is public). No paid service, certificate or runner. | P1 |
| FR-DWM-003 | The same workflow runs on pull requests that change the shell or its native code, so a broken build is seen before merging. | P1 |
| FR-DWM-004 | The macOS app is one universal bundle (arm64 + x86_64), signed ad hoc so Apple silicon runs it. | P1 |
| FR-DWM-005 | The Windows installer installs for the current user without administrator rights, adds a Start menu entry and an uninstaller, and installs WebView2 when missing (bootstrapper). | P1 |
| FR-DWM-006 | Licence texts of everything shipped (Rust crates, OCCT and occt-import-js with W2) are inside the installer / bundle, as in the `.deb`. | P1 |

### 5.2 The shell on each system

| ID | Requirement | P |
| --- | --- | --- |
| FR-DWM-010 | The app's files are served on `http://127.0.0.1:<port>` with cross-origin isolation, as on Linux, so `SharedArrayBuffer` and all cores work in WebView2 and WKWebView. | P1 |
| FR-DWM-011 | Files by path work with the system's separators and roots (`C:\…`, `\\server\share\…` on Windows; `/…` on macOS): open, save back, save as, folders of assemblies, drag and drop from Explorer / Finder. | P1 |
| FR-DWM-012 | Links (Help, About) open in the system's browser on every system. | P1 |
| FR-DWM-013 | The machine's memory is known on every system (the desktop memory budget is 40 % of RAM). | P1 |
| FR-DWM-014 | macOS: an application menu (About, Settings…, Hide, Quit) and an Edit menu with the system's Undo/Cut/Copy/Paste/Select All, so ⌘C/⌘V work in text fields; the page's own menus follow. Menus are the app's (macOS has no window menus). | P1 |
| FR-DWM-015 | macOS: a file opened from Finder (double-click, Open With, dropped on the Dock icon) opens in the running app, also when it starts the app. | P1 |
| FR-DWM-016 | Windows: a second launch hands its files to the first window (single instance), as on Linux. | P1 |
| FR-DWM-017 | Closing the window asks about unsaved documents on every system; ⌘Q on macOS does the same. | P1 |
| FR-DWM-018 | The window keeps its size and place between runs. | P1 |
| FR-DWM-019 | The native factorisation and the native flow solver and grid builder run on both systems and give the same numbers as the page, bit for bit (the arm64 factor uses the two-lane fallback, which keeps the order of the SSE2 path). | P1 |
| FR-DWM-020 | Without the native reader (W1 on Windows/macOS), STEP/IGES/BREP files open through the WebAssembly reader with no message. | P1 |
| FR-DWM-021 | The native reader ships in both packages and is found next to the app's executable (Windows) or in the bundle's `Contents/MacOS` (macOS). | P2 |
| FR-DWM-022 | `.step/.stp/.iges/.igs/.brep/.mcadprt/.mcadasm/.mcaddrw` are associated with the app by the installer (Windows) and the bundle's document types (macOS). | P1 |

### 5.3 Getting and updating

| ID | Requirement | P |
| --- | --- | --- |
| FR-DWM-030 | Help has a "Desktop app" topic: the three downloads, system requirements, section 2's first-open steps, how to update. EN and RU. | P3 |
| FR-DWM-031 | The desktop app on Windows and macOS looks for a newer release at most once a day when online and shows "Version X is out" with a Download link in the status bar; it never downloads or installs by itself and says nothing offline. Linux keeps APT. | P3 |
| FR-DWM-032 | Every UI string added has a Russian entry; public text never names another CAD product. | P1 |

## 6. Non-functional requirements

| ID | Requirement |
| --- | --- |
| NFR-DWM-001 | Installer ≤ 80 MB (Windows), disk image ≤ 120 MB (universal macOS). |
| NFR-DWM-002 | The desktop jobs add at most 30 minutes to a release once caches are warm (W2's first OCCT builds may take hours once). |
| NFR-DWM-003 | Start to a drawn start page ≤ 10 s on a CI runner. |
| NFR-DWM-004 | No network access at run time except the once-a-day version check (W3) and links the user clicks. |

## 7. Self-test (what CI runs on each system)

The shell takes `--self-test <out.json> [file]`. It opens the window as usual; the page then runs the checks below in order, writes the answers through the shell to `<out.json>` and the app quits. CI installs the package the way a user does (NSIS installer with `/S`; disk image mounted and the app copied to a folder), runs the self-test, and checks the numbers.

| Check | How | Pass |
| --- | --- | --- |
| ST-1 page | the app's page loaded from `http://127.0.0.1` | `origin` starts with `http://127.0.0.1:` |
| ST-2 isolation | `crossOriginIsolated`, `typeof SharedArrayBuffer` | both true / `"function"` |
| ST-3 cores | `navigator.hardwareConcurrency` | ≥ 2 |
| ST-4 graphics | a WebGL 2 context on a canvas | made |
| ST-5 native | `GET /native/info` | answers, `threads ≥ 2`, `mem > 1 GB` |
| ST-6 factor | `simBench` static cantilever, 3 passes, once with the native factor forced and once without | both finish; energies equal bit for bit |
| ST-7 flow | `flowBench` laminar pipe, 60 iterations, native and page | both finish; last residuals equal bit for bit |
| ST-8 file | the file named on the command line opens | the shown document's name equals the file's |
| ST-9 time | from launch to ST-1 | ≤ 10 s |
| ST-10 reader (W2) | the file of ST-8 was read by the app's own reader (`/native/info` says `import`, the import worker's result carries the reader's job) | read natively, or answered from the disk cache |

## 8. Acceptance tests

| ID | Test | Pass |
| --- | --- | --- |
| AT-DWM-1 | Release run on main | `.exe`, `.dmg` and `.deb` attached to the release; sizes within NFR-DWM-001 |
| AT-DWM-2 | Windows job: install silently, self-test with the warm-up STEP file `src/worker/warmup.step` | ST-1…ST-10 pass |
| AT-DWM-3 | macOS job: mount, copy the app, self-test on Apple silicon | ST-1…ST-10 pass |
| AT-DWM-4 | macOS: the same self-test run on the x86_64 half (`arch -x86_64`, Rosetta on the runner) | ST-1…ST-8 pass |
| AT-DWM-5 | Linux job runs the same self-test on the installed `.deb` | ST-1…ST-10 pass |
| AT-DWM-6 | `cargo test` of `src-tauri/chol` on all three systems | passes |
| AT-DWM-7 | `bench/flownative.bench.ts` and `bench/flowmesh.bench.ts` against the native binaries on Windows and macOS | bit for bit, as on Linux |
| AT-DWM-8 (W2) | native reader on Windows/macOS reads `src/worker/warmup.step`; self-test opens a STEP with it | reader writes its result; ST-10 passes (the launch file was read by the app's own reader) |
| AT-DWM-9 (W3) | Help topic in EN/RU; version notice with a release newer than the app (test hook) | notice shown with the link; nothing offline |
| Hands-on | On a real Windows 11 and macOS machine when one is at hand: install from the release page, first-open steps of section 2, open a STEP by double-click, save a part, run a thermal study | works as on Linux |

CI runners cannot show what a person sees on first open of a downloaded unsigned app (they do not quarantine files they build); section 2 is from the systems' documentation and is checked by hand when a machine is at hand.

## 9. Open decisions

| ID | Question | Default until decided |
| --- | --- | --- |
| D-1 | Also publish to winget (Windows) and a Homebrew cask (macOS)? Both are pull requests to public repositories owned by others, under Andrey's name. | Not done; ask Andrey. |
| D-2 | Apply to SignPath Foundation for free Windows signing? | Not done; ask Andrey. |
| D-3 | Download links on aerocat.tech's MöbiusCAD page? | Links to the GitHub release from Help (W3). |

## 10. Risks

| Risk | What we do |
| --- | --- |
| WKWebView or WebView2 does not give `SharedArrayBuffer` on a `127.0.0.1` origin | ST-2 fails in CI before release; analyses then run on one thread there (the page already handles that) and we say so. |
| OCCT does not build with MinGW or Apple clang with the Linux flags (W2) | W2 builds it with the flags each compiler needs; if it fails, W1 stays (WebAssembly reader). |
| macOS runner minutes or cache size | Public repository: hosted runners are free; caches are kept per OCCT version and evicted ones rebuild. |
| A user cannot get past the unsigned-app warning | Section 2's steps in Help and on the release; D-2. |

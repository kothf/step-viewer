#!/usr/bin/env bash
# Builds the desktop app's native STEP/IGES/BREP reader (native/occt-import/main.cpp) into
# src-tauri/native/mobiuscad-import: occt-import-js and OpenCASCADE at the releases the page's
# WebAssembly reader was made from (package.json occt-import-js 0.0.23 = OCCT V7_6_1), so both read
# a file into the same meshes. native/occt-import/occt-import-js.patch makes two changes that leave the
# result the same: faces are meshed on every core, and the colour/name lookup skips shapes no label holds
# (it walked every part per face). The library takes about 25 minutes on 4 cores the first time; it is kept
# in $OCCT_IMPORT_DIR (CI caches that folder), and only main.cpp is compiled after that.
#
# READER_TARGET picks what to build for (default: this system):
#   linux    g++ on Linux -> src-tauri/native/mobiuscad-import
#   windows  MinGW-w64 (posix threads) on Linux, linked statically, so it needs no runtime DLLs
#            -> src-tauri/native/mobiuscad-import.exe (apt-get install g++-mingw-w64-x86-64-posix)
#   macos    Apple clang on macOS, both CPUs in one file (arm64 + x86_64), macOS 12 and later
#            -> src-tauri/native/mobiuscad-import (signed ad hoc after stripping)
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
dir="${OCCT_IMPORT_DIR:-$HOME/.cache/mobiuscad-occt-import}"
OIJ_TAG=0.0.23
OCCT_TAG=V7_6_1
FLAGS="-O2 -w -include cstdint -fno-strict-aliasing"
case "${READER_TARGET:-$(uname -s)}" in
  linux|Linux) target=linux ;;
  macos|Darwin) target=macos ;;
  windows) target=windows ;;
  *) echo "unknown READER_TARGET ${READER_TARGET:-$(uname -s)}" >&2; exit 2 ;;
esac
jobs="$(getconf _NPROCESSORS_ONLN 2>/dev/null || nproc)"
cmake_extra=()
CXX_TOOL=g++
STRIP=strip
LIBS=(-lpthread -ldl)
OUT_NAME=mobiuscad-import
build="build-$OIJ_TAG"
if [ "$target" = windows ]; then
  # M_PI and friends come from <cmath> only with _USE_MATH_DEFINES on Windows (OCCT's own CMake sets it)
  FLAGS="$FLAGS -D_USE_MATH_DEFINES"
  # WNT_Window uses the touch API, which MinGW's headers show only from Windows 7 on (the app needs Windows 10)
  FLAGS="$FLAGS -D_WIN32_WINNT=0x0A00 -DWINVER=0x0A00"
  CXX_TOOL=x86_64-w64-mingw32-g++-posix
  STRIP=x86_64-w64-mingw32-strip
  LIBS=(-static -static-libgcc -static-libstdc++ -lws2_32 -luser32 -lgdi32 -ladvapi32 -lpsapi -lshell32 -lole32 -loleaut32 -lwinspool -lcomdlg32 -lwindowscodecs -luuid)
  OUT_NAME=mobiuscad-import.exe
  build="build-$OIJ_TAG-windows"
  cmake_extra=(-DCMAKE_SYSTEM_NAME=Windows -DCMAKE_C_COMPILER=x86_64-w64-mingw32-gcc-posix
    -DCMAKE_CXX_COMPILER=x86_64-w64-mingw32-g++-posix -DCMAKE_RC_COMPILER=x86_64-w64-mingw32-windres)
elif [ "$target" = macos ]; then
  FLAGS="$FLAGS -mmacosx-version-min=12.0"
  CXX_TOOL=clang++
  LIBS=(-lpthread -framework CoreFoundation -framework ApplicationServices -framework AppKit)
  build="build-$OIJ_TAG-macos"
  cmake_extra=(-DCMAKE_OSX_ARCHITECTURES="arm64;x86_64" -DCMAKE_OSX_DEPLOYMENT_TARGET=12.0)
fi
mkdir -p "$dir"
src="$dir/occt-import-js-$OIJ_TAG"
if [ ! -d "$src/occt/src" ]; then
  rm -rf "$src"
  git clone -q --depth 1 --branch "$OIJ_TAG" https://github.com/kovacsv/occt-import-js.git "$src"
  rm -rf "$src/occt"
  git clone -q --depth 1 --branch "$OCCT_TAG" https://github.com/Open-Cascade-SAS/OCCT.git "$src/occt"
  git -C "$src" apply "$here/native/occt-import/occt-import-js.patch"
fi
# a build made with other compile flags is not reused (CI restores the last build of a changed script)
if [ "$target" != linux ]; then
  build="$build-$(printf '%s' "$FLAGS ${cmake_extra[*]}" | cksum | cut -d' ' -f1)"
fi
lib="$dir/$build/libocct-import-js.a"
if [ ! -f "$lib" ]; then
  cmake -S "$src" -B "$dir/$build" -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS="$FLAGS" "${cmake_extra[@]}" >/dev/null
  ninja -C "$dir/$build" -j"$jobs" OcctImportJS
  found="$(find "$dir/$build" -name 'libocct-import-js.a' | head -1)"
  [ "$found" = "$lib" ] || cp "$found" "$lib"
  # the object files are not needed once the library is made (keeps the cache small)
  find "$dir/$build" -name '*.o' -delete
  find "$dir/$build" -name '*.obj' -delete
fi
inc=(-I"$src/occt-import-js/src")
for d in "$src"/occt/src/*/; do inc+=(-I"$d"); done
mkdir -p "$here/src-tauri/native"
out="$here/src-tauri/native/$OUT_NAME"
arch=()
[ "$target" = macos ] && arch=(-arch arm64 -arch x86_64)
$CXX_TOOL -std=c++17 "${arch[@]}" $FLAGS -DOCCT_NO_PLUGINS -DUNICODE -D_UNICODE "${inc[@]}" "$here/native/occt-import/main.cpp" "$lib" "${LIBS[@]}" -o "$out"
if [ "$target" = macos ]; then
  strip -x "$out"
  # every arm64 program must carry a signature; stripping drops the linker's own
  codesign -s - -f "$out"
  lipo -archs "$out"
else
  $STRIP "$out"
fi
# Tauri bundles the reader on Windows and macOS as a sidecar (bundle.externalBin), which it looks for
# under the Rust target's name: beside mobiuscad.exe on Windows, in Contents/MacOS on macOS. A universal
# macOS build compiles each CPU's shell on its own, so all three names must be there.
if [ "$target" = windows ]; then
  cp "$out" "$here/src-tauri/native/mobiuscad-import-x86_64-pc-windows-msvc.exe"
elif [ "$target" = macos ]; then
  for t in universal-apple-darwin aarch64-apple-darwin x86_64-apple-darwin; do
    cp "$out" "$here/src-tauri/native/mobiuscad-import-$t"
  done
fi
cp "$src/LICENSE.md" "$here/src-tauri/native/LICENSE.occt-import-js.txt"
cat "$src/occt/LICENSE_LGPL_21.txt" "$src/occt/OCCT_LGPL_EXCEPTION.txt" > "$here/src-tauri/native/LICENSE.occt.txt"
echo "built src-tauri/native/$OUT_NAME"

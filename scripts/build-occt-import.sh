#!/usr/bin/env bash
# Builds the desktop app's native STEP/IGES/BREP reader (native/occt-import/main.cpp) into
# src-tauri/native/mobiuscad-import: occt-import-js and OpenCASCADE at the releases the page's
# WebAssembly reader was made from (package.json occt-import-js 0.0.23 = OCCT V7_6_1), so both read
# a file into the same meshes. native/occt-import/occt-import-js.patch makes two changes that leave the
# result the same: faces are meshed on every core, and the colour/name lookup skips shapes no label holds
# (it walked every part per face). The library takes about 25 minutes on 4 cores the first time; it is kept
# in $OCCT_IMPORT_DIR (CI caches that folder), and only main.cpp is compiled after that.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
dir="${OCCT_IMPORT_DIR:-$HOME/.cache/mobiuscad-occt-import}"
OIJ_TAG=0.0.23
OCCT_TAG=V7_6_1
FLAGS="-O2 -w -include cstdint -fno-strict-aliasing"
mkdir -p "$dir"
src="$dir/occt-import-js-$OIJ_TAG"
if [ ! -d "$src/occt/src" ]; then
  rm -rf "$src"
  git clone -q --depth 1 --branch "$OIJ_TAG" https://github.com/kovacsv/occt-import-js.git "$src"
  rm -rf "$src/occt"
  git clone -q --depth 1 --branch "$OCCT_TAG" https://github.com/Open-Cascade-SAS/OCCT.git "$src/occt"
  git -C "$src" apply "$here/native/occt-import/occt-import-js.patch"
fi
lib="$dir/build-$OIJ_TAG/libocct-import-js.a"
if [ ! -f "$lib" ]; then
  cmake -S "$src" -B "$dir/build-$OIJ_TAG" -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS="$FLAGS" >/dev/null
  ninja -C "$dir/build-$OIJ_TAG" -j"$(nproc)" OcctImportJS
  found="$(find "$dir/build-$OIJ_TAG" -name 'libocct-import-js.a' | head -1)"
  [ "$found" = "$lib" ] || cp "$found" "$lib"
  # the object files are not needed once the library is made (keeps the cache small)
  find "$dir/build-$OIJ_TAG" -name '*.o' -delete
fi
inc=(-I"$src/occt-import-js/src")
for d in "$src"/occt/src/*/; do inc+=(-I"$d"); done
mkdir -p "$here/src-tauri/native"
g++ -std=c++17 $FLAGS -DOCCT_NO_PLUGINS "${inc[@]}" "$here/native/occt-import/main.cpp" "$lib" -lpthread -ldl -o "$here/src-tauri/native/mobiuscad-import"
strip "$here/src-tauri/native/mobiuscad-import"
cp "$src/LICENSE.md" "$here/src-tauri/native/LICENSE.occt-import-js.txt"
cat "$src/occt/LICENSE_LGPL_21.txt" "$src/occt/OCCT_LGPL_EXCEPTION.txt" > "$here/src-tauri/native/LICENSE.occt.txt"
echo "built src-tauri/native/mobiuscad-import"

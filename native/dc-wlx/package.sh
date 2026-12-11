#!/bin/sh
# Packages the Double Commander viewer on its own, apart from the MöbiusCAD app:
#   native/dc-wlx/package.sh <version> <out dir>
# writes <out>/mobiuscad-doublecmd_<version>_amd64.deb (kothf/apt publishes it: apt install
# mobiuscad-doublecmd) and <out>/mobiuscad-doublecmd-<version>-linux-x64.tar.gz (the plugin and its README).
# Run `make` first.
set -eu
v="${1#v}"; out="$2"
here="$(cd "$(dirname "$0")" && pwd)"
test -s "$here/mobiuscad.wlx"
mkdir -p "$out"
out="$(cd "$out" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# the plugin where Double Commander's own packages keep theirs
pkg="$work/deb"
lib="$pkg/usr/lib/doublecmd/plugins/wlx/mobiuscad"
doc="$pkg/usr/share/doc/mobiuscad-doublecmd"
mkdir -p "$lib" "$doc" "$pkg/DEBIAN"
install -m 644 "$here/mobiuscad.wlx" "$lib/mobiuscad.wlx"
install -m 644 "$here/README.md" "$doc/README.md"
{
  echo "Format: https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/"
  echo "Upstream-Name: mobiuscad-doublecmd"
  echo "Source: https://github.com/kothf/step-viewer/tree/main/native/dc-wlx"
  echo
  echo "Files: *"
  echo "Copyright: Andrey Dumchin"
  echo "License: MIT"
} > "$doc/copyright"
size="$(du -sk "$pkg/usr" | cut -f1)"
cat > "$pkg/DEBIAN/control" <<EOF
Package: mobiuscad-doublecmd
Version: $v
Architecture: amd64
Section: utils
Priority: optional
Maintainer: Andrey Dumchin <noreply@aerocat.tech>
Installed-Size: $size
Depends: libgtk2.0-0, librsvg2-2, libcairo2, zlib1g, libc6
Enhances: doublecmd-gtk
Homepage: https://aerocat.tech/tools/mobiuscad/
Description: MöbiusCAD parts, assemblies and drawings in Double Commander
 A lister plugin for Double Commander (GTK2 build): F3 shows MöbiusCAD part and
 assembly files as a shaded model you can turn and zoom, and drawings sheet by sheet.
 Add /usr/lib/doublecmd/plugins/wlx/mobiuscad/mobiuscad.wlx under
 Configuration > Options > Plugins > Viewer plugins.
EOF
dpkg-deb --root-owner-group --build "$pkg" "$out/mobiuscad-doublecmd_${v}_amd64.deb" >/dev/null

# the plugin alone, for any other system
tar="$work/mobiuscad-doublecmd"
mkdir -p "$tar"
cp "$here/mobiuscad.wlx" "$here/README.md" "$tar/"
tar -C "$work" -czf "$out/mobiuscad-doublecmd-${v}-linux-x64.tar.gz" mobiuscad-doublecmd
ls -l "$out"

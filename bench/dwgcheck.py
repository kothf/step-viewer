#!/usr/bin/env python3
"""Offline check of the DWG writer (FRS-mechanisms FR-DWG-004, AT-DW1-1..3): reads <folder>/*.dwg with LibreDWG's
dwgread (no error may be reported), converts s.dwg (or the file named) back to DXF with dwg2dxf and compares it,
entity by entity, with the DXF 2000 export of the same sheet. LibreDWG is GPL: used here only, never shipped.

  python3 bench/dwgcheck.py <folder> [name without extension, default s]
"""
import os, re, subprocess, sys, glob
import ezdxf
from ezdxf import recover

tools = os.environ.get("DWGTOOLS", "")
tool = lambda n: os.path.join(tools, n) if tools else n
folder = sys.argv[1]
name = sys.argv[2] if len(sys.argv) > 2 else "s"
bad = 0

for f in sorted(glob.glob(os.path.join(folder, "*.dwg"))):
    r = subprocess.run([tool("dwgread"), "-v1", f], capture_output=True, text=True)
    out = r.stdout + r.stderr
    # The reader also warns that the next free handle names no object, as it does for files written by other CAD apps.
    warn = [l for l in out.splitlines() if re.search(r"error|warning", l, re.I) and "Object handle not found" not in l]
    ok = r.returncode == 0 and not warn
    print(("ok   " if ok else "FAIL ") + os.path.basename(f), *warn[:5], sep="\n  " if warn else "")
    bad += not ok

def load(p):
    try:
        return ezdxf.readfile(p)
    except Exception:
        return recover.readfile(p)[0]

def dec(s):
    return re.sub(r"\\U\+([0-9A-Fa-f]{4})", lambda m: chr(int(m.group(1), 16)), s)

def key(e):
    t, d = e.dxftype(), e.dxf
    r = lambda v: tuple(round(x, 3) for x in v)  # the DXF writer rounds to 1e-3 mm; the DWG keeps whole doubles
    base = (t, d.layer, d.get("linetype", "BYLAYER"), d.get("color", 256))
    if t == "LINE": return base + (r(d.start), r(d.end))
    if t == "CIRCLE": return base + (r(d.center), round(d.radius, 3))
    if t == "ARC": return base + (r(d.center), round(d.radius, 3), round(d.start_angle, 2), round(d.end_angle, 2))
    if t == "LWPOLYLINE": return base + (tuple(r(p[:2]) for p in e.get_points()), e.closed)
    if t == "SOLID": return base + (r(d.vtx0), r(d.vtx1), r(d.vtx2), r(d.vtx3))
    if t == "TEXT":
        return base + (dec(d.text), round(d.height, 3), round(d.get("rotation", 0), 3), d.get("halign", 0), r(d.insert),
                       r(d.align_point) if d.get("halign", 0) else 0, d.style.upper())
    return base

dwg, dxf, back = (os.path.join(folder, name + x) for x in (".dwg", ".dxf", ".back.dxf"))
if os.path.exists(dxf):
    subprocess.run([tool("dwg2dxf"), "-y", "-o", back, dwg], capture_output=True)
    a, b = load(dxf), load(back)
    A = sorted(repr(key(e)) for e in a.modelspace())
    B = sorted(repr(key(e)) for e in b.modelspace())
    same = A == B
    print(f"entities: {len(A)} in the DXF, {len(B)} read from the DWG, {'equal' if same else 'DIFFERENT'}")
    for x in sorted(set(A) - set(B))[:6]: print("  only DXF:", x)
    for x in sorted(set(B) - set(A))[:6]: print("  only DWG:", x)
    bad += not same
    for n in ("layers", "linetypes", "styles"):
        ta = {x.dxf.name.upper() for x in getattr(a, n)}
        tb = {x.dxf.name.upper() for x in getattr(b, n)}
        print(f"{n}: {'equal' if ta == tb else sorted(ta ^ tb)}")
        bad += ta != tb
    props = lambda doc: {l.dxf.name: (l.dxf.color, l.dxf.linetype.upper(), l.dxf.get("lineweight")) for l in doc.layers}
    print("layer colours, line types, weights:", "equal" if props(a) == props(b) else "DIFFERENT")
    bad += props(a) != props(b)
    errs = b.audit().errors
    print("audit of the DXF made from the DWG:", len(errs), "errors")
    bad += len(errs) > 0
sys.exit(1 if bad else 0)

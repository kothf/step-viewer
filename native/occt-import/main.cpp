// mobiuscad-import: the desktop app's native reader of STEP, IGES and BREP files.
// It runs occt-import-js's importer (same release and same OpenCASCADE 7.6.1 as the
// WebAssembly reader the page uses) as a separate process, so a model is no longer held
// to the 2 GB of the WebAssembly heap, and writes what the page's ReadStepFile returns
// into one binary file:
//   "MCIM" u32 version u32 header bytes, header JSON, then per mesh: positions (f64 × 3n),
//   normals (f64 × 3n, when present), index (u32 × 3t), each block 8-byte aligned.
// Names go as hex of their raw bytes: the page decodes them as UTF-8, as embind does.
// Once the meshes are written ("meshes" on stdout, the page can show the model), the exact values the
// page's kernel worker used to work out in WebAssembly (src/kernel/occ.ts `Kernel.exact`) are worked out
// here per mesh, on every core, into <out>.exact (JSON, one entry per mesh; see `exactOf`): each face's
// exact area and surface, each B-rep edge's faces, length, kind and circle, and the volume, centre of
// mass and inertia of a closed mesh. The page matches them against its own edges (src/kernel/nativeExact.ts).
// Usage: mobiuscad-import <step|iges|brep> <in> <out> <linear deflection> <angular deflection>
// Progress lines go to stdout: "read", "mesh <i>", "meshes", "exact <i> <n>", "done".
#ifdef _WIN32
#define NOMINMAX
#endif
#include "importer-step.hpp"
#include "importer-iges.hpp"
#include "importer-brep.hpp"
#include "importer-utils.hpp"

#include <BRepAdaptor_Curve.hxx>
#include <BRepAdaptor_Surface.hxx>
#include <BRepGProp.hxx>
#include <BRepLProp_SLProps.hxx>
#include <BRep_Builder.hxx>
#include <BRep_Tool.hxx>
#include <GCPnts_AbscissaPoint.hxx>
#include <GProp_GProps.hxx>
#include <Poly_Triangulation.hxx>
#include <ShapeAnalysis_Surface.hxx>
#include <Standard_Failure.hxx>
#include <TopExp_Explorer.hxx>
#include <TopTools_IndexedMapOfShape.hxx>
#include <TopoDS.hxx>
#include <TopoDS_Compound.hxx>
#include <gp_Circ.hxx>
#include <gp_Cone.hxx>
#include <gp_Cylinder.hxx>
#include <gp_Sphere.hxx>
#include <gp_Torus.hxx>

#include <algorithm>
#include <atomic>
#include <cmath>
#include <thread>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <filesystem>
#ifdef _WIN32
#include <windows.h>
#include <shellapi.h>
// OCCT's Standard_Macro.hxx sets NONLS, which leaves the code page functions out of windows.h
#ifndef CP_UTF8
#define CP_UTF8 65001
extern "C" __declspec(dllimport) int WINAPI MultiByteToWideChar(UINT, DWORD, LPCCH, int, LPWSTR, int);
extern "C" __declspec(dllimport) int WINAPI WideCharToMultiByte(UINT, DWORD, LPCWCH, int, LPSTR, int, LPCCH, LPBOOL);
#endif
#include <fcntl.h>
#include <io.h>
#endif

/** A path given as UTF-8 (on Windows the command line is read wide and turned into UTF-8 by `utf8Args`). */
static std::filesystem::path pathOf(const std::string& utf8)
{
#ifdef _WIN32
  int n = MultiByteToWideChar(CP_UTF8, 0, utf8.c_str(), -1, nullptr, 0);
  std::wstring w(n > 0 ? n - 1 : 0, L'\0');
  if (n > 1) MultiByteToWideChar(CP_UTF8, 0, utf8.c_str(), -1, &w[0], n);
  return std::filesystem::path(w);
#else
  return std::filesystem::path(utf8);
#endif
}

static std::string hexOf(const std::string& s)
{
  static const char* d = "0123456789abcdef";
  std::string o;
  o.reserve(s.size() * 2);
  for (unsigned char c : s) { o += d[c >> 4]; o += d[c & 15]; }
  return o;
}

static void num(std::ostringstream& o, double v)
{
  char b[40];
  std::snprintf(b, sizeof b, "%.17g", v);
  o << b;
}

struct MeshOut
{
  std::vector<double> pos, nrm;
  std::vector<uint32_t> idx;
};


// ---------- exact values ----------

/** The B-rep face behind an importer face (the importer's faces are OcctFace objects). */
struct FaceOf : public OcctFace
{
  static TopoDS_Face get(const Face& f) { return static_cast<const FaceOf&>(f).face; }
};

/** One mesh's faces, and per face the triangulation nodes (0-based) at the page's curvature sample points. */
struct ExactJob
{
  std::vector<TopoDS_Face> faces;
  std::vector<std::vector<int>> samples;
};

static void p3(std::ostringstream& o, const gp_Pnt& p)
{
  o << "["; num(o, p.X()); o << ","; num(o, p.Y()); o << ","; num(o, p.Z()); o << "]";
}
static void d3(std::ostringstream& o, const gp_Dir& p)
{
  o << "["; num(o, p.X()); o << ","; num(o, p.Y()); o << ","; num(o, p.Z()); o << "]";
}

/** Principal curvature range at the sample nodes (src/kernel/occ.ts `curvature`). */
static bool curvature(const TopoDS_Face& face, const std::vector<int>& nodes, double& kMin, double& kMax)
{
  TopLoc_Location loc;
  Handle(Poly_Triangulation) tri = BRep_Tool::Triangulation(face, loc);
  if (tri.IsNull() || nodes.empty()) return false;
  BRepAdaptor_Surface ad(face, Standard_True);
  Handle(ShapeAnalysis_Surface) sas;
  kMin = INFINITY; kMax = 0;
  for (int n : nodes) {
    if (n < 0 || n >= tri->NbNodes()) continue;
    gp_Pnt2d uv;
    if (tri->HasUVNodes()) uv = tri->UVNode(n + 1);
    else {
      if (sas.IsNull()) sas = new ShapeAnalysis_Surface(BRep_Tool::Surface(face));
      uv = sas->ValueOfUV(tri->Node(n + 1).Transformed(loc.Transformation()), 1e-6);
    }
    BRepLProp_SLProps pr(ad, uv.X(), uv.Y(), 2, 1e-9);
    if (!pr.IsCurvatureDefined()) continue;
    double a = std::fabs(pr.MinCurvature()), b = std::fabs(pr.MaxCurvature());
    kMin = std::min(kMin, std::min(a, b));
    kMax = std::max(kMax, std::max(a, b));
  }
  return kMin != INFINITY;
}

/** A face as src/kernel/occ.ts `FacePatch`, or null. */
static void facePatch(std::ostringstream& o, const TopoDS_Face& face, const std::vector<int>& nodes)
{
  try {
    GProp_GProps props;
    BRepGProp::SurfaceProperties(face, props);
    std::ostringstream f;
    f << "{\"area\":"; num(f, props.Mass());
    BRepAdaptor_Surface s(face, Standard_True);
    switch (s.GetType()) {
      case GeomAbs_Plane: f << ",\"type\":\"plane\""; break;
      case GeomAbs_Cylinder: {
        gp_Cylinder c = s.Cylinder();
        f << ",\"type\":\"cylinder\",\"radius\":"; num(f, c.Radius());
        f << ",\"axis\":"; d3(f, c.Axis().Direction()); f << ",\"center\":"; p3(f, c.Axis().Location());
        break;
      }
      case GeomAbs_Sphere: {
        gp_Sphere c = s.Sphere();
        f << ",\"type\":\"sphere\",\"radius\":"; num(f, c.Radius()); f << ",\"center\":"; p3(f, c.Location());
        break;
      }
      case GeomAbs_Cone: {
        gp_Cone c = s.Cone();
        f << ",\"type\":\"cone\",\"radius\":"; num(f, c.RefRadius()); f << ",\"angle\":"; num(f, c.SemiAngle());
        f << ",\"axis\":"; d3(f, c.Axis().Direction()); f << ",\"center\":"; p3(f, c.Axis().Location());
        break;
      }
      case GeomAbs_Torus: {
        gp_Torus c = s.Torus();
        f << ",\"type\":\"torus\",\"radius\":"; num(f, c.MajorRadius()); f << ",\"minor\":"; num(f, c.MinorRadius());
        f << ",\"axis\":"; d3(f, c.Axis().Direction()); f << ",\"center\":"; p3(f, c.Axis().Location());
        break;
      }
      default: {
        f << ",\"type\":\"freeform\"";
        double a, b;
        if (curvature(face, nodes, a, b)) { f << ",\"kMin\":"; num(f, a); f << ",\"kMax\":"; num(f, b); }
      }
    }
    f << "}";
    o << f.str();
  } catch (...) {
    o << "null";
  }
}

/** An edge: its faces, length, kind, circle and ends (src/kernel/occ.ts `edgeInfo`), or null. */
static void edgeEntry(std::ostringstream& o, const TopoDS_Edge& edge, const std::vector<int>& faces)
{
  try {
    if (BRep_Tool::Degenerated(edge)) { o << "null"; return; }
    BRepAdaptor_Curve c(edge);
    double u0 = c.FirstParameter(), u1 = c.LastParameter();
    double len = GCPnts_AbscissaPoint::Length(c);
    GeomAbs_CurveType t = c.GetType();
    std::ostringstream e;
    e << "{\"f\":[";
    for (size_t i = 0; i < faces.size(); i++) e << (i ? "," : "") << faces[i];
    e << "],\"l\":"; num(e, len);
    e << ",\"k\":\"" << (t == GeomAbs_Line ? "line" : t == GeomAbs_Circle ? "arc" : t == GeomAbs_Ellipse ? "ellipse" : "curve") << "\"";
    if (t == GeomAbs_Circle) {
      gp_Circ g = c.Circle();
      e << ",\"c\":"; p3(e, g.Location()); e << ",\"r\":"; num(e, g.Radius()); e << ",\"a\":"; d3(e, g.Axis().Direction());
    }
    e << ",\"s\":"; p3(e, c.Value(u0)); e << ",\"e\":"; p3(e, c.Value(u1)); e << "}";
    o << e.str();
  } catch (...) {
    o << "null";
  }
}

/**
 * One mesh's exact values: {"faces": [FacePatch | null], "edges": [{f: face indices, l, k, c?, r?, a?, s, e} | null],
 * "volume"?, "com"?, "tensor"? (the matrix of inertia about the centre of mass, 9 values)}. The volume comes with
 * a closed mesh (every edge met at least twice), as the faces' oriented sum.
 */
static std::string exactOf(const ExactJob& job)
{
  std::ostringstream o;
  o << "{\"faces\":[";
  for (size_t i = 0; i < job.faces.size(); i++) {
    if (i) o << ",";
    facePatch(o, job.faces[i], job.samples[i]);
  }
  o << "],\"edges\":[";
  try {
    TopTools_IndexedMapOfShape map;
    std::vector<std::vector<int>> faceSets;
    std::vector<int> uses;
    for (size_t fi = 0; fi < job.faces.size(); fi++) {
      for (TopExp_Explorer ex(job.faces[fi], TopAbs_EDGE); ex.More(); ex.Next()) {
        int id = map.Add(ex.Current());
        if (id > static_cast<int>(faceSets.size())) { faceSets.resize(id); uses.resize(id, 0); }
        uses[id - 1]++;
        std::vector<int>& fs = faceSets[id - 1];
        if (fs.empty() || fs.back() != static_cast<int>(fi)) fs.push_back(static_cast<int>(fi));
      }
    }
    bool closed = map.Extent() > 0;
    for (int id = 1; id <= map.Extent(); id++) {
      if (id > 1) o << ",";
      const TopoDS_Edge& e = TopoDS::Edge(map.FindKey(id));
      edgeEntry(o, e, faceSets[id - 1]);
      if (uses[id - 1] < 2 && !BRep_Tool::Degenerated(e)) closed = false;
    }
    o << "]";
    if (closed) {
      TopoDS_Compound comp;
      BRep_Builder b;
      b.MakeCompound(comp);
      for (const TopoDS_Face& f : job.faces) b.Add(comp, f);
      GProp_GProps vp;
      BRepGProp::VolumeProperties(comp, vp, Standard_False, Standard_False, Standard_False);
      if (vp.Mass() != 0 && std::isfinite(vp.Mass())) {
        gp_Pnt c = vp.CentreOfMass();
        gp_Mat m = vp.MatrixOfInertia();
        o << ",\"volume\":"; num(o, vp.Mass());
        o << ",\"com\":"; p3(o, c);
        o << ",\"tensor\":[";
        for (int r = 1; r <= 3; r++) for (int k = 1; k <= 3; k++) { if (r + k > 2) o << ","; num(o, m.Value(r, k)); }
        o << "]";
      }
    }
  } catch (...) {
    o << "]";
  }
  o << "}";
  return o.str();
}

/** Every mesh's exact values into `path`, on every core. */
static bool writeExact(const std::vector<ExactJob>& jobs, const std::string& path)
{
  std::vector<std::string> out(jobs.size());
  std::atomic<size_t> next(0), done(0);
  unsigned n = std::max(1u, std::min(16u, std::thread::hardware_concurrency()));
  std::vector<std::thread> team;
  for (unsigned t = 0; t < n; t++) {
    team.emplace_back([&]() {
      for (size_t i; (i = next++) < jobs.size();) {
        out[i] = exactOf(jobs[i]);
        size_t d = ++done;
        if (d % 50 == 0) { std::printf("exact %zu %zu\n", d, jobs.size()); std::fflush(stdout); }
      }
    });
  }
  for (std::thread& t : team) t.join();
  std::ofstream f(pathOf(path), std::ios::binary | std::ios::trunc);
  f << "[";
  for (size_t i = 0; i < out.size(); i++) { if (i) f << ","; f << out[i]; }
  f << "]";
  f.close();
  return static_cast<bool>(f);
}

class Writer
{
public:
  Writer(std::ofstream& data, std::ostringstream& meshes) : data(data), meshes(meshes) {}

  void node(const NodePtr& n, std::ostringstream& o)
  {
    o << "{\"name\":\"" << hexOf(n->GetName()) << "\",\"meshes\":[";
    if (n->IsMeshNode()) {
      bool first = true;
      n->EnumerateMeshes([&](const Mesh& m) {
        if (!first) o << ",";
        first = false;
        o << count;
        mesh(m);
      });
    }
    o << "],\"children\":[";
    std::vector<NodePtr> kids = n->GetChildren();
    for (size_t i = 0; i < kids.size(); i++) {
      if (i) o << ",";
      node(kids[i], o);
    }
    o << "]}";
  }

  int count = 0;
  uint64_t at = 0;
  std::vector<ExactJob> jobs;

private:
  void block(const void* p, uint64_t bytes)
  {
    data.write(static_cast<const char*>(p), static_cast<std::streamsize>(bytes));
    at += bytes;
    static const char zero[8] = {0};
    uint64_t pad = (8 - at % 8) % 8;
    if (pad) { data.write(zero, static_cast<std::streamsize>(pad)); at += pad; }
  }

  void mesh(const Mesh& m)
  {
    std::printf("mesh %d\n", count + 1);
    std::fflush(stdout);
    MeshOut out;
    std::ostringstream faces;
    int nf = 0;
    ExactJob job;
    m.EnumerateFaces([&](const Face& f) {
      uint32_t t0 = static_cast<uint32_t>(out.idx.size() / 3);
      uint32_t v0 = static_cast<uint32_t>(out.pos.size() / 3);
      f.EnumerateVertices([&](double x, double y, double z) { out.pos.push_back(x); out.pos.push_back(y); out.pos.push_back(z); });
      f.EnumerateNormals([&](double x, double y, double z) { out.nrm.push_back(x); out.nrm.push_back(y); out.nrm.push_back(z); });
      f.EnumerateTriangles([&](int a, int b, int c) { out.idx.push_back(v0 + a); out.idx.push_back(v0 + b); out.idx.push_back(v0 + c); });
      // the nodes src/kernel/patch.ts `probe` samples on this face: every step-th index entry, 16 at most
      job.faces.push_back(FaceOf::get(f));
      std::vector<int> nodes;
      size_t n3 = out.idx.size() - static_cast<size_t>(t0) * 3;
      size_t step = std::max<size_t>(1, n3 / 16);
      for (size_t k = 0; k < n3 && nodes.size() < 16; k += step) nodes.push_back(static_cast<int>(out.idx[t0 * 3 + k] - v0));
      job.samples.push_back(std::move(nodes));
      if (nf++) faces << ",";
      faces << "{\"first\":" << t0 << ",\"last\":" << static_cast<long long>(out.idx.size() / 3) - 1 << ",\"color\":";
      Color c;
      if (f.GetColor(c)) { faces << "["; num(faces, c.r); faces << ","; num(faces, c.g); faces << ","; num(faces, c.b); faces << "]"; }
      else faces << "null";
      faces << "}";
    });
    bool normals = out.nrm.size() == out.pos.size();
    if (count) meshes << ",";
    meshes << "{\"name\":\"" << hexOf(m.GetName()) << "\",\"at\":" << at << ",\"nv\":" << out.pos.size() / 3
           << ",\"nt\":" << out.idx.size() / 3 << ",\"normals\":" << (normals ? "true" : "false");
    Color c;
    if (m.GetColor(c)) { meshes << ",\"color\":["; num(meshes, c.r); meshes << ","; num(meshes, c.g); meshes << ","; num(meshes, c.b); meshes << "]"; }
    meshes << ",\"brep_faces\":[" << faces.str() << "]}";
    block(out.pos.data(), out.pos.size() * sizeof(double));
    if (normals) block(out.nrm.data(), out.nrm.size() * sizeof(double));
    block(out.idx.data(), out.idx.size() * sizeof(uint32_t));
    jobs.push_back(std::move(job));
    count++;
  }

  std::ofstream& data;
  std::ostringstream& meshes;
};

/** The arguments as UTF-8: on Windows from the wide command line, so a path in any language opens. */
static std::vector<std::string> utf8Args(int argc, char** argv)
{
  std::vector<std::string> a;
#ifdef _WIN32
  int n = 0;
  LPWSTR* w = CommandLineToArgvW(GetCommandLineW(), &n);
  for (int i = 0; w && i < n; i++) {
    int k = WideCharToMultiByte(CP_UTF8, 0, w[i], -1, nullptr, 0, nullptr, nullptr);
    std::string s(k > 0 ? k - 1 : 0, '\0');
    if (k > 1) WideCharToMultiByte(CP_UTF8, 0, w[i], -1, &s[0], k, nullptr, nullptr);
    a.push_back(s);
  }
  if (w) LocalFree(w);
  // progress lines end in "\n" only, as on the other systems
  _setmode(_fileno(stdout), _O_BINARY);
#else
  for (int i = 0; i < argc; i++) a.push_back(argv[i]);
#endif
  return a;
}

int main(int argc0, char** argv0)
{
  std::vector<std::string> args = utf8Args(argc0, argv0);
  int argc = static_cast<int>(args.size());
  std::vector<const char*> argp;
  for (const std::string& a : args) argp.push_back(a.c_str());
  const char* const* argv = argp.data();
  if (argc < 6) {
    std::fprintf(stderr, "usage: mobiuscad-import <step|iges|brep> <in> <out> <linear> <angular>\n");
    return 2;
  }
  std::string kind = argv[1];
  ImporterPtr importer;
  if (kind == "iges") importer = std::make_shared<ImporterIges>();
  else if (kind == "brep") importer = std::make_shared<ImporterBrep>();
  else importer = std::make_shared<ImporterStep>();

  ImportParams params;
  params.linearUnit = ImportParams::LinearUnit::Millimeter;
  params.linearDeflectionType = ImportParams::LinearDeflectionType::BoundingBoxRatio;
  params.linearDeflection = std::atof(argv[4]);
  params.angularDeflection = std::atof(argv[5]);

  std::printf("read\n");
  std::fflush(stdout);
  // read here rather than by the importer's own path open, which takes the path in the local code page on Windows
  Importer::Result r = Importer::Result::FileNotFound;
  {
    std::ifstream in(pathOf(argv[2]), std::ios::binary);
    if (in.is_open()) {
      std::vector<std::uint8_t> bytes((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
      in.close();
      r = importer->LoadFile(bytes, params);
    }
  }
  if (r != Importer::Result::Success) {
    std::fprintf(stderr, r == Importer::Result::FileNotFound ? "file not found\n" : "import failed\n");
    return 3;
  }

  std::string dataPath = std::string(argv[3]) + ".data";
  std::ofstream data(pathOf(dataPath), std::ios::binary | std::ios::trunc);
  std::ostringstream meshes;
  std::ostringstream root;
  Writer w(data, meshes);
  w.node(importer->GetRootNode(), root);
  data.close();
  if (!data) { std::fprintf(stderr, "could not write the result\n"); return 4; }

  std::string head = "{\"root\":" + root.str() + ",\"meshes\":[" + meshes.str() + "],\"bytes\":" + std::to_string(w.at) + "}";
  std::ofstream out(pathOf(argv[3]), std::ios::binary | std::ios::trunc);
  uint32_t ver = 1, len = static_cast<uint32_t>(head.size());
  out.write("MCIM", 4);
  out.write(reinterpret_cast<const char*>(&ver), 4);
  out.write(reinterpret_cast<const char*>(&len), 4);
  out.write(head.data(), static_cast<std::streamsize>(head.size()));
  out.close();
  if (!out) { std::fprintf(stderr, "could not write the result\n"); return 4; }
  // the page reads the meshes now; the exact values follow
  std::printf("meshes\n");
  std::fflush(stdout);
  if (!writeExact(w.jobs, std::string(argv[3]) + ".exact")) { std::fprintf(stderr, "could not write the exact values\n"); return 5; }
  std::printf("done\n");
  return 0;
}

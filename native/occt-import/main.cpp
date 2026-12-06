// mobiuscad-import: the desktop app's native reader of STEP, IGES and BREP files.
// It runs occt-import-js's importer (same release and same OpenCASCADE 7.6.1 as the
// WebAssembly reader the page uses) as a separate process, so a model is no longer held
// to the 2 GB of the WebAssembly heap, and writes what the page's ReadStepFile returns
// into one binary file:
//   "MCIM" u32 version u32 header bytes, header JSON, then per mesh: positions (f64 × 3n),
//   normals (f64 × 3n, when present), index (u32 × 3t), each block 8-byte aligned.
// Names go as hex of their raw bytes: the page decodes them as UTF-8, as embind does.
// Usage: mobiuscad-import <step|iges|brep> <in> <out> <linear deflection> <angular deflection>
// Progress lines go to stdout: "read", "mesh <i> <n>", "done".
#include "importer-step.hpp"
#include "importer-iges.hpp"
#include "importer-brep.hpp"

#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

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
    m.EnumerateFaces([&](const Face& f) {
      uint32_t t0 = static_cast<uint32_t>(out.idx.size() / 3);
      uint32_t v0 = static_cast<uint32_t>(out.pos.size() / 3);
      f.EnumerateVertices([&](double x, double y, double z) { out.pos.push_back(x); out.pos.push_back(y); out.pos.push_back(z); });
      f.EnumerateNormals([&](double x, double y, double z) { out.nrm.push_back(x); out.nrm.push_back(y); out.nrm.push_back(z); });
      f.EnumerateTriangles([&](int a, int b, int c) { out.idx.push_back(v0 + a); out.idx.push_back(v0 + b); out.idx.push_back(v0 + c); });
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
    count++;
  }

  std::ofstream& data;
  std::ostringstream& meshes;
};

int main(int argc, char** argv)
{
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
  Importer::Result r = importer->LoadFile(std::string(argv[2]), params);
  if (r != Importer::Result::Success) {
    std::fprintf(stderr, r == Importer::Result::FileNotFound ? "file not found\n" : "import failed\n");
    return 3;
  }

  std::string dataPath = std::string(argv[3]) + ".data";
  std::ofstream data(dataPath, std::ios::binary | std::ios::trunc);
  std::ostringstream meshes;
  std::ostringstream root;
  Writer w(data, meshes);
  w.node(importer->GetRootNode(), root);
  data.close();
  if (!data) { std::fprintf(stderr, "could not write the result\n"); return 4; }

  std::string head = "{\"root\":" + root.str() + ",\"meshes\":[" + meshes.str() + "],\"bytes\":" + std::to_string(w.at) + "}";
  std::ofstream out(argv[3], std::ios::binary | std::ios::trunc);
  uint32_t ver = 1, len = static_cast<uint32_t>(head.size());
  out.write("MCIM", 4);
  out.write(reinterpret_cast<const char*>(&ver), 4);
  out.write(reinterpret_cast<const char*>(&len), 4);
  out.write(head.data(), static_cast<std::streamsize>(head.size()));
  out.close();
  if (!out) { std::fprintf(stderr, "could not write the result\n"); return 4; }
  std::printf("done\n");
  return 0;
}

/* MöbiusCAD file viewer core (see mcadview.h).
 *
 * Files are ZIP archives (src/model/zip.ts). A part (.mcadprt) keeps its display mesh in preview.bin
 * (src/model/preview.ts, "MCPV"); an assembly (.mcadasm) keeps one such mesh per part in preview.bin
 * (src/asm/preview.ts, "MCAP") and where each shown component sits in placed.json (from 1.927.0; older files
 * fall back to the top-level components of document.json); a drawing (.mcaddrw) keeps sheets/<n>.svg and
 * sheets/index.json (from 1.927.0). */
#define _GNU_SOURCE
#include "mcadview.h"
#include <librsvg/rsvg.h>
#include <zlib.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <locale.h>
#include <ctype.h>
#include <dlfcn.h>
#include <fcntl.h>
#include <signal.h>
#include <spawn.h>
#include <strings.h>
#include <unistd.h>
#include <sys/wait.h>

/* ---------------------------------------------------------------- ZIP */

typedef struct { char *name; uint32_t method, csize, usize, off; } ZEntry;
typedef struct { FILE *f; ZEntry *e; int n; } Zip;

static uint16_t rd16(const unsigned char *p) { return (uint16_t)(p[0] | p[1] << 8); }
static uint32_t rd32(const unsigned char *p) { return (uint32_t)p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24; }

static void zip_close(Zip *z) {
  if (z->f) fclose(z->f);
  for (int i = 0; i < z->n; i++) free(z->e[i].name);
  free(z->e);
  memset(z, 0, sizeof *z);
}

static int zip_open(Zip *z, const char *path) {
  memset(z, 0, sizeof *z);
  z->f = fopen(path, "rb");
  if (!z->f) return MCAD_E_READ;
  if (fseek(z->f, 0, SEEK_END)) return MCAD_E_READ;
  long size = ftell(z->f);
  if (size < 22) return MCAD_E_FORMAT;
  long tail = size < 65557 ? size : 65557;
  unsigned char *t = malloc((size_t)tail);
  if (!t) return MCAD_E_READ;
  fseek(z->f, size - tail, SEEK_SET);
  if (fread(t, 1, (size_t)tail, z->f) != (size_t)tail) { free(t); return MCAD_E_READ; }
  long eocd = -1;
  for (long i = tail - 22; i >= 0; i--) if (rd32(t + i) == 0x06054b50) { eocd = i; break; }
  if (eocd < 0) { free(t); return MCAD_E_FORMAT; }
  int count = rd16(t + eocd + 10);
  uint32_t cdsize = rd32(t + eocd + 12), cdoff = rd32(t + eocd + 16);
  free(t);
  if ((long)cdoff + (long)cdsize > size || count <= 0) return MCAD_E_FORMAT;
  unsigned char *cd = malloc(cdsize ? cdsize : 1);
  if (!cd) return MCAD_E_READ;
  fseek(z->f, cdoff, SEEK_SET);
  if (fread(cd, 1, cdsize, z->f) != cdsize) { free(cd); return MCAD_E_READ; }
  z->e = calloc((size_t)count, sizeof(ZEntry));
  uint32_t p = 0;
  for (int i = 0; i < count; i++) {
    if (p + 46 > cdsize || rd32(cd + p) != 0x02014b50) break;
    uint32_t nl = rd16(cd + p + 28), xl = rd16(cd + p + 30), cl = rd16(cd + p + 32);
    if (p + 46 + nl > cdsize) break;
    ZEntry *e = &z->e[z->n++];
    e->method = rd16(cd + p + 10);
    e->csize = rd32(cd + p + 20);
    e->usize = rd32(cd + p + 24);
    e->off = rd32(cd + p + 42);
    e->name = strndup((const char *)cd + p + 46, nl);
    p += 46 + nl + xl + cl;
  }
  free(cd);
  return z->n ? MCAD_OK : MCAD_E_FORMAT;
}

/* The entry's bytes (NUL-terminated, length in *len), or NULL when absent or broken. */
static unsigned char *zip_read(Zip *z, const char *name, size_t *len) {
  ZEntry *e = NULL;
  for (int i = 0; i < z->n; i++) if (!strcmp(z->e[i].name, name)) { e = &z->e[i]; break; }
  if (!e || e->usize > (1u << 30)) return NULL;
  unsigned char h[30];
  if (fseek(z->f, e->off, SEEK_SET) || fread(h, 1, 30, z->f) != 30 || rd32(h) != 0x04034b50) return NULL;
  if (fseek(z->f, (long)e->off + 30 + rd16(h + 26) + rd16(h + 28), SEEK_SET)) return NULL;
  unsigned char *c = malloc(e->csize ? e->csize : 1), *u = malloc((size_t)e->usize + 1);
  if (!c || !u || fread(c, 1, e->csize, z->f) != e->csize) { free(c); free(u); return NULL; }
  if (e->method == 0) {
    if (e->csize != e->usize) { free(c); free(u); return NULL; }
    memcpy(u, c, e->usize);
  } else if (e->method == 8) {
    z_stream s; memset(&s, 0, sizeof s);
    if (inflateInit2(&s, -MAX_WBITS) != Z_OK) { free(c); free(u); return NULL; }
    s.next_in = c; s.avail_in = e->csize; s.next_out = u; s.avail_out = e->usize;
    int r = inflate(&s, Z_FINISH);
    inflateEnd(&s);
    if (r != Z_STREAM_END || s.total_out != e->usize) { free(c); free(u); return NULL; }
  } else { free(c); free(u); return NULL; }
  free(c);
  u[e->usize] = 0;
  if (len) *len = e->usize;
  return u;
}

/* ---------------------------------------------------------------- JSON */

enum { J_NULL, J_BOOL, J_NUM, J_STR, J_ARR, J_OBJ };
typedef struct J { int t; double n; char *s; struct J **a; char **k; int len; } J;

static void jfree(J *j) {
  if (!j) return;
  for (int i = 0; i < j->len; i++) { jfree(j->a[i]); if (j->k) free(j->k[i]); }
  free(j->a); free(j->k); free(j->s); free(j);
}

typedef struct { const char *p, *e; int depth; } JP;
static void jws(JP *q) { while (q->p < q->e && (*q->p == ' ' || *q->p == '\n' || *q->p == '\r' || *q->p == '\t')) q->p++; }

static void put_utf8(char **o, unsigned cp) {
  char *d = *o;
  if (cp < 0x80) *d++ = (char)cp;
  else if (cp < 0x800) { *d++ = (char)(0xc0 | cp >> 6); *d++ = (char)(0x80 | (cp & 63)); }
  else if (cp < 0x10000) { *d++ = (char)(0xe0 | cp >> 12); *d++ = (char)(0x80 | (cp >> 6 & 63)); *d++ = (char)(0x80 | (cp & 63)); }
  else { *d++ = (char)(0xf0 | cp >> 18); *d++ = (char)(0x80 | (cp >> 12 & 63)); *d++ = (char)(0x80 | (cp >> 6 & 63)); *d++ = (char)(0x80 | (cp & 63)); }
  *o = d;
}

static int hex4(const char *p, unsigned *v) {
  *v = 0;
  for (int i = 0; i < 4; i++) {
    char c = p[i]; *v <<= 4;
    if (c >= '0' && c <= '9') *v |= (unsigned)(c - '0');
    else if (c >= 'a' && c <= 'f') *v |= (unsigned)(c - 'a' + 10);
    else if (c >= 'A' && c <= 'F') *v |= (unsigned)(c - 'A' + 10);
    else return 0;
  }
  return 1;
}

static char *jstr(JP *q) {
  if (q->p >= q->e || *q->p != '"') return NULL;
  const char *s = ++q->p;
  while (q->p < q->e && *q->p != '"') { if (*q->p == '\\') q->p++; q->p++; }
  if (q->p >= q->e) return NULL;
  char *out = malloc((size_t)(q->p - s) + 4), *o = out;
  for (const char *c = s; c < q->p; c++) {
    if (*c != '\\') { *o++ = *c; continue; }
    c++;
    switch (*c) {
      case 'n': *o++ = '\n'; break; case 't': *o++ = '\t'; break; case 'r': *o++ = '\r'; break;
      case 'b': *o++ = '\b'; break; case 'f': *o++ = '\f'; break;
      case 'u': {
        unsigned cp;
        if (c + 4 >= q->p || !hex4(c + 1, &cp)) break;
        c += 4;
        if (cp >= 0xd800 && cp < 0xdc00 && c + 6 < q->p && c[1] == '\\' && c[2] == 'u') {
          unsigned lo;
          if (hex4(c + 3, &lo) && lo >= 0xdc00 && lo < 0xe000) { cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00); c += 6; }
        }
        put_utf8(&o, cp);
        break;
      }
      default: *o++ = *c;
    }
  }
  *o = 0;
  q->p++;
  return out;
}

static J *jval(JP *q) {
  jws(q);
  if (q->p >= q->e || ++q->depth > 200) return NULL;
  J *j = calloc(1, sizeof *j);
  char c = *q->p;
  if (c == '{' || c == '[') {
    int obj = c == '{';
    j->t = obj ? J_OBJ : J_ARR;
    q->p++;
    int cap = 0;
    jws(q);
    if (q->p < q->e && *q->p == (obj ? '}' : ']')) { q->p++; q->depth--; return j; }
    for (;;) {
      char *key = NULL;
      if (obj) {
        jws(q);
        key = jstr(q);
        jws(q);
        if (!key || q->p >= q->e || *q->p != ':') { free(key); jfree(j); return NULL; }
        q->p++;
      }
      J *v = jval(q);
      if (!v) { free(key); jfree(j); return NULL; }
      if (j->len == cap) {
        cap = cap ? cap * 2 : 8;
        j->a = realloc(j->a, sizeof(J *) * (size_t)cap);
        if (obj) j->k = realloc(j->k, sizeof(char *) * (size_t)cap);
      }
      j->a[j->len] = v;
      if (obj) j->k[j->len] = key;
      j->len++;
      jws(q);
      if (q->p < q->e && *q->p == ',') { q->p++; continue; }
      if (q->p < q->e && *q->p == (obj ? '}' : ']')) { q->p++; break; }
      jfree(j); return NULL;
    }
  } else if (c == '"') {
    j->t = J_STR; j->s = jstr(q);
    if (!j->s) { jfree(j); return NULL; }
  } else if (!strncmp(q->p, "true", 4) || !strncmp(q->p, "false", 5)) {
    j->t = J_BOOL; j->n = c == 't'; q->p += c == 't' ? 4 : 5;
  } else if (!strncmp(q->p, "null", 4)) {
    j->t = J_NULL; q->p += 4;
  } else {
    char *end;
    j->t = J_NUM; j->n = strtod(q->p, &end);
    if (end == q->p) { jfree(j); return NULL; }
    q->p = end;
  }
  q->depth--;
  return j;
}

static J *jparse(const char *s, size_t n) {
  JP q = { s, s + n, 0 };
  return jval(&q);
}
static J *jget(const J *o, const char *key) {
  if (!o || o->t != J_OBJ) return NULL;
  for (int i = 0; i < o->len; i++) if (!strcmp(o->k[i], key)) return o->a[i];
  return NULL;
}
static double jnum(const J *j, double def) { return j && j->t == J_NUM ? j->n : def; }

/* ---------------------------------------------------------------- meshes */

typedef struct {
  int nv, nt, nseg;          /* vertices, triangles, sharp edge points (pairs) */
  float *pos, *nrm, *seg;    /* nv × 3, nv × 3, nseg × 3 */
  unsigned char *col;        /* nv × 3, or NULL */
  uint32_t *idx;             /* nt × 3 */
  float color[3];
} Mesh;

static void mesh_free(Mesh *m) { if (m) { free(m->pos); free(m->nrm); free(m->seg); free(m->col); free(m->idx); free(m); } }

/* One "MCPV" blob (src/model/preview.ts decodePreview). */
static Mesh *mcpv(const unsigned char *b, size_t n) {
  if (n < 8 || rd32(b) != 0x4d435056) return NULL;
  uint32_t hl = rd32(b + 4);
  if (8 + (size_t)hl > n) return NULL;
  J *h = jparse((const char *)b + 8, hl);
  if (!h) return NULL;
  J *mn = jget(h, "min"), *mx = jget(h, "max"), *col = jget(h, "color");
  long verts = (long)jnum(jget(h, "verts"), -1), tris = (long)jnum(jget(h, "tris"), -1), segs = (long)jnum(jget(h, "segs"), -1);
  long sharp = (long)jnum(jget(h, "sharp"), -1);
  J *cl = jget(h, "colors");
  int colors = cl && cl->t == J_BOOL && cl->n;
  if (jnum(jget(h, "v"), 0) != 1 || !mn || !mx || mn->t != J_ARR || mx->t != J_ARR || mn->len != 3 || mx->len != 3 || verts < 0 || tris < 0 || segs < 0) { jfree(h); return NULL; }
  double lo[3], hi[3];
  for (int k = 0; k < 3; k++) { lo[k] = jnum(mn->a[k], 0); hi[k] = jnum(mx->a[k], 0); }
  Mesh *m = calloc(1, sizeof *m);
  m->color[0] = m->color[1] = m->color[2] = 0.75f;
  if (col && col->t == J_ARR && col->len >= 3) for (int k = 0; k < 3; k++) m->color[k] = (float)jnum(col->a[k], 0.75);
  jfree(h);
  size_t o = 8 + hl + ((4 - ((8 + hl) % 4)) % 4);
  int wide = verts > 65535;
  size_t need = o + (size_t)verts * 6 + (size_t)segs * 6 + 2 + (size_t)tris * 3 * (wide ? 4 : 2) + (colors ? (size_t)verts * 3 : 0);
  if (need > n + 2) { free(m); return NULL; }
  m->nv = (int)verts; m->nt = (int)tris;
  m->pos = malloc(sizeof(float) * 3 * (size_t)(verts ? verts : 1));
  for (long i = 0; i < verts * 3; i++) { int k = (int)(i % 3); m->pos[i] = (float)(lo[k] + rd16(b + o + 2 * i) / 65535.0 * (hi[k] - lo[k])); }
  o += (size_t)verts * 6;
  long keep = sharp >= 0 && sharp / 3 <= segs ? sharp / 3 : segs;
  keep -= keep % 2;
  m->nseg = (int)keep;
  m->seg = malloc(sizeof(float) * 3 * (size_t)(keep ? keep : 1));
  for (long i = 0; i < keep * 3; i++) { int k = (int)(i % 3); m->seg[i] = (float)(lo[k] + rd16(b + o + 2 * i) / 65535.0 * (hi[k] - lo[k])); }
  o += (size_t)segs * 6;
  o += o % 4;
  m->idx = malloc(sizeof(uint32_t) * 3 * (size_t)(tris ? tris : 1));
  for (long i = 0; i < tris * 3; i++) {
    uint32_t v = wide ? rd32(b + o + 4 * i) : rd16(b + o + 2 * i);
    m->idx[i] = v < (uint32_t)verts ? v : 0;
  }
  o += (size_t)tris * 3 * (wide ? 4 : 2);
  if (colors && o + (size_t)verts * 3 <= n) { m->col = malloc((size_t)verts * 3); memcpy(m->col, b + o, (size_t)verts * 3); }
  /* normals averaged per vertex, as the app does (B-rep faces have their own vertices) */
  m->nrm = calloc((size_t)(verts ? verts : 1) * 3, sizeof(float));
  for (long t = 0; t < tris; t++) {
    uint32_t a = m->idx[3 * t] * 3, bb = m->idx[3 * t + 1] * 3, c = m->idx[3 * t + 2] * 3;
    float *p = m->pos;
    float ux = p[bb] - p[a], uy = p[bb + 1] - p[a + 1], uz = p[bb + 2] - p[a + 2];
    float vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    float x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    uint32_t w[3] = { a, bb, c };
    for (int k = 0; k < 3; k++) { m->nrm[w[k]] += x; m->nrm[w[k] + 1] += y; m->nrm[w[k] + 2] += z; }
  }
  for (long i = 0; i < verts; i++) {
    float *q = m->nrm + 3 * i, l = sqrtf(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]);
    if (l > 0) { q[0] /= l; q[1] /= l; q[2] /= l; }
  }
  return m;
}

/* An instance: a mesh placed by a 3×4 row-major transform, maybe with its own colour. */
typedef struct { Mesh *m; double tf[12]; int has_color; float color[3]; } Inst;

/* ---------------------------------------------------------------- documents */

typedef struct { char *name; double w, h; RsvgHandle *svg; int partial; } Sheet;

struct McadDoc {
  int kind;
  char kname[16];
  Mesh **meshes; int nmesh;
  Inst *inst; int ninst;
  double lo[3], hi[3];
  Sheet *sheets; int nsheet;
};

void mcad_free(McadDoc *d) {
  if (!d) return;
  for (int i = 0; i < d->nmesh; i++) mesh_free(d->meshes[i]);
  free(d->meshes); free(d->inst);
  for (int i = 0; i < d->nsheet; i++) { free(d->sheets[i].name); if (d->sheets[i].svg) g_object_unref(d->sheets[i].svg); }
  free(d->sheets);
  free(d);
}

static void add_inst(McadDoc *d, Mesh *m, const double *tf, const float *color) {
  d->inst = realloc(d->inst, sizeof(Inst) * (size_t)(d->ninst + 1));
  Inst *in = &d->inst[d->ninst++];
  in->m = m;
  memcpy(in->tf, tf, sizeof in->tf);
  in->has_color = color != NULL;
  if (color) memcpy(in->color, color, sizeof in->color);
}

static void bounds(McadDoc *d) {
  for (int k = 0; k < 3; k++) { d->lo[k] = INFINITY; d->hi[k] = -INFINITY; }
  for (int i = 0; i < d->ninst; i++) {
    Inst *in = &d->inst[i];
    for (int v = 0; v < in->m->nv; v++) {
      const float *p = in->m->pos + 3 * v;
      for (int k = 0; k < 3; k++) {
        double x = in->tf[4 * k] * p[0] + in->tf[4 * k + 1] * p[1] + in->tf[4 * k + 2] * p[2] + in->tf[4 * k + 3];
        if (x < d->lo[k]) d->lo[k] = x;
        if (x > d->hi[k]) d->hi[k] = x;
      }
    }
  }
}

static const double IDENT[12] = { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0 };

static int tf_of(const J *a, double *tf) {
  if (!a || a->t != J_ARR || a->len != 12) return 0;
  for (int k = 0; k < 12; k++) { if (a->a[k]->t != J_NUM) return 0; tf[k] = a->a[k]->n; }
  return 1;
}
static int color_of(const J *a, float *c) {
  if (!a || a->t != J_ARR || a->len < 3) return 0;
  double m = 0;
  for (int k = 0; k < 3; k++) { c[k] = (float)jnum(a->a[k], 0); if (c[k] > m) m = c[k]; }
  if (m > 1) for (int k = 0; k < 3; k++) c[k] /= 255.f;
  return 1;
}

static int open_assembly(McadDoc *d, Zip *z) {
  size_t n;
  unsigned char *b = zip_read(z, "preview.bin", &n);
  if (!b) return MCAD_E_NOMESH;
  if (n < 8 || rd32(b) != 0x4d434150) { free(b); return MCAD_E_NOMESH; }
  uint32_t il = rd32(b + 4);
  J *index = 8 + (size_t)il <= n ? jparse((const char *)b + 8, il) : NULL;
  if (!index || index->t != J_ARR) { jfree(index); free(b); return MCAD_E_NOMESH; }
  char **keys = calloc((size_t)index->len + 1, sizeof(char *));
  d->meshes = calloc((size_t)index->len + 1, sizeof(Mesh *));
  size_t o = 8 + il + ((4 - ((8 + il) % 4)) % 4);
  for (int i = 0; i < index->len; i++) {
    J *e = index->a[i];
    if (e->t != J_ARR || e->len < 2 || e->a[0]->t != J_STR) break;
    size_t len = (size_t)jnum(e->a[1], 0);
    if (o + len > n) break;
    Mesh *m = mcpv(b + o, len);
    o += len + ((4 - (len % 4)) % 4);
    if (!m) continue;
    keys[d->nmesh] = e->a[0]->s;
    d->meshes[d->nmesh++] = m;
  }
  free(b);
  if (!d->nmesh) { jfree(index); free(keys); return MCAD_E_NOMESH; }
  /* places: placed.json, else the top-level components of the document */
  unsigned char *pj = zip_read(z, "placed.json", &n);
  J *placed = pj ? jparse((const char *)pj, n) : NULL;
  free(pj);
  if (placed && placed->t == J_ARR) {
    for (int i = 0; i < placed->len; i++) {
      J *e = placed->a[i];
      double tf[12]; float c[3];
      if (e->t != J_ARR || e->len < 2 || e->a[0]->t != J_STR || !tf_of(e->a[1], tf)) continue;
      for (int m = 0; m < d->nmesh; m++) if (!strcmp(keys[m], e->a[0]->s)) { add_inst(d, d->meshes[m], tf, e->len > 2 && color_of(e->a[2], c) ? c : NULL); break; }
    }
  } else {
    unsigned char *dj = zip_read(z, "document.json", &n);
    J *doc = dj ? jparse((const char *)dj, n) : NULL;
    free(dj);
    J *comps = jget(doc, "components");
    if (comps && comps->t == J_ARR) for (int i = 0; i < comps->len; i++) {
      J *c = comps->a[i], *part = jget(c, "part"), *sup = jget(c, "suppressed"), *hid = jget(c, "hidden");
      double tf[12]; float col[3];
      if (!part || part->t != J_STR || !tf_of(jget(c, "tf"), tf)) continue;
      if ((sup && sup->t == J_BOOL && sup->n) || (hid && hid->t == J_BOOL && hid->n)) continue;
      for (int m = 0; m < d->nmesh; m++) if (!strcmp(keys[m], part->s)) { add_inst(d, d->meshes[m], tf, color_of(jget(c, "color"), col) ? col : NULL); break; }
    }
    jfree(doc);
  }
  jfree(placed);
  jfree(index);
  free(keys);
  return d->ninst ? MCAD_OK : MCAD_E_EMPTY;
}

static int open_drawing(McadDoc *d, Zip *z) {
  size_t n;
  unsigned char *ij = zip_read(z, "sheets/index.json", &n);
  J *index = ij ? jparse((const char *)ij, n) : NULL;
  free(ij);
  if (!index || index->t != J_ARR || !index->len) { jfree(index); return MCAD_E_NOSHEETS; }
  d->sheets = calloc((size_t)index->len, sizeof(Sheet));
  for (int i = 0; i < index->len; i++) {
    J *e = index->a[i], *nm = jget(e, "name");
    char entry[32];
    snprintf(entry, sizeof entry, "sheets/%d.svg", i + 1);
    unsigned char *svg = zip_read(z, entry, &n);
    if (!svg) continue;
    RsvgHandle *h = rsvg_handle_new_from_data(svg, n, NULL);
    free(svg);
    if (!h) continue;
    Sheet *s = &d->sheets[d->nsheet++];
    s->svg = h;
    s->name = strdup(nm && nm->t == J_STR ? nm->s : "");
    s->w = jnum(jget(e, "w"), 297);
    s->h = jnum(jget(e, "h"), 210);
    J *pa = jget(e, "partial");
    s->partial = pa && pa->t == J_BOOL && pa->n;
  }
  jfree(index);
  return d->nsheet ? MCAD_OK : MCAD_E_NOSHEETS;
}

/* ---------------------------------------------------------------- other model files: STL, STEP, IGES, BREP */

/* Sharp edges of a triangle soup: triangles are joined where their corners lie on the same point
 * (exactly, as float); an edge is drawn when one triangle or more than two use it, when its two
 * triangles belong to different groups (B-rep faces), or, with no groups, when they meet at more
 * than 30°. Seams inside one face have both triangles in the same group and stay out. */
typedef struct { float p[3]; int id; } PKey;
static uint64_t phash(const int64_t *u) {
  uint64_t h = 1469598103934665603ull;
  for (int k = 0; k < 3; k++) { h ^= (uint64_t)u[k]; h *= 1099511628211ull; h ^= h >> 29; }
  return h;
}
/* weld[i] = the first vertex at the same place as vertex i, places rounded
   to a millionth of the model's size (exporters leave float noise on seams) */
static int *weld(const float *pos, int nv) {
  int *w = malloc(sizeof(int) * (size_t)(nv ? nv : 1));
  size_t cap = 16; while (cap < (size_t)nv * 2) cap <<= 1;
  int *tab = malloc(sizeof(int) * cap);
  int64_t *key = malloc(sizeof(int64_t) * 3 * (size_t)(nv ? nv : 1));
  if (!w || !tab || !key) { free(w); free(tab); free(key); return NULL; }
  double lo[3] = { 1e300, 1e300, 1e300 }, hi[3] = { -1e300, -1e300, -1e300 };
  for (int i = 0; i < nv; i++) for (int k = 0; k < 3; k++) {
    double v = pos[3 * i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v;
  }
  double diag = 0; for (int k = 0; k < 3; k++) if (hi[k] > lo[k]) diag += (hi[k] - lo[k]) * (hi[k] - lo[k]);
  double q = sqrt(diag) * 1e-6; if (!(q > 0)) q = 1e-9;
  for (size_t i = 0; i < cap; i++) tab[i] = -1;
  for (int i = 0; i < nv; i++) {
    int64_t *u = key + 3 * i;
    for (int k = 0; k < 3; k++) u[k] = (int64_t)llround((pos[3 * i + k] - lo[k]) / q);
    size_t s = (size_t)phash(u) & (cap - 1);
    for (;;) {
      int o = tab[s];
      if (o < 0) { tab[s] = i; w[i] = i; break; }
      const int64_t *r = key + 3 * o;
      if (r[0] == u[0] && r[1] == u[1] && r[2] == u[2]) { w[i] = o; break; }
      s = (s + 1) & (cap - 1);
    }
  }
  free(tab); free(key);
  return w;
}

typedef struct { uint32_t a, b, t; } Edge;
static int edge_cmp(const void *x, const void *y) {
  const Edge *p = x, *q = y;
  if (p->a != q->a) return p->a < q->a ? -1 : 1;
  if (p->b != q->b) return p->b < q->b ? -1 : 1;
  return p->t < q->t ? -1 : p->t > q->t;
}

static void tri_normal(const float *pos, const uint32_t *t, double *n) {
  const float *a = pos + 3 * t[0], *b = pos + 3 * t[1], *c = pos + 3 * t[2];
  double u[3] = { b[0] - a[0], b[1] - a[1], b[2] - a[2] }, v[3] = { c[0] - a[0], c[1] - a[1], c[2] - a[2] };
  n[0] = u[1] * v[2] - u[2] * v[1]; n[1] = u[2] * v[0] - u[0] * v[2]; n[2] = u[0] * v[1] - u[1] * v[0];
}
static double unit_dot(const double *a, const double *b) {
  double la = sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]), lb = sqrt(b[0] * b[0] + b[1] * b[1] + b[2] * b[2]);
  return la > 0 && lb > 0 ? (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb) : 1;
}

#define SHARP_COS 0.866 /* 30° */

/* Fills m->seg from m->pos/m->idx; `group` = the B-rep face of each triangle, or NULL. */
static void sharp_edges(Mesh *m, const int *group) {
  m->nseg = 0;
  m->seg = malloc(sizeof(float) * 3);
  int *w = weld(m->pos, m->nv);
  Edge *e = malloc(sizeof(Edge) * 3 * (size_t)(m->nt ? m->nt : 1));
  if (!w || !e) { free(w); free(e); return; }
  size_t ne = 0;
  for (int t = 0; t < m->nt; t++) for (int k = 0; k < 3; k++) {
    uint32_t a = (uint32_t)w[m->idx[3 * t + k]], b = (uint32_t)w[m->idx[3 * t + (k + 1) % 3]];
    if (a == b) continue;
    e[ne].a = a < b ? a : b; e[ne].b = a < b ? b : a; e[ne].t = (uint32_t)t; ne++;
  }
  qsort(e, ne, sizeof(Edge), edge_cmp);
  size_t cap = 0, n = 0;
  float *seg = NULL;
  for (size_t i = 0; i < ne;) {
    size_t j = i + 1;
    while (j < ne && e[j].a == e[i].a && e[j].b == e[i].b) j++;
    int draw = j - i != 2;
    if (!draw) {
      if (group) draw = group[e[i].t] != group[e[i + 1].t];
      else {
        double na[3], nb[3];
        tri_normal(m->pos, m->idx + 3 * e[i].t, na);
        tri_normal(m->pos, m->idx + 3 * e[i + 1].t, nb);
        draw = unit_dot(na, nb) < SHARP_COS;
      }
    }
    if (draw) {
      if (n + 2 > cap) { cap = cap ? cap * 2 : 1024; seg = realloc(seg, sizeof(float) * 3 * cap); }
      memcpy(seg + 3 * n, m->pos + 3 * e[i].a, sizeof(float) * 3);
      memcpy(seg + 3 * (n + 1), m->pos + 3 * e[i].b, sizeof(float) * 3);
      n += 2;
    }
    i = j;
  }
  free(w); free(e);
  if (seg) { free(m->seg); m->seg = seg; m->nseg = (int)n; }
}

/* STL, ASCII or binary. Each triangle keeps its own three corners; a corner's normal averages the
 * triangles at that point that turn less than 30° from it, so curved faces look smooth and edges stay sharp. */
static Mesh *read_stl(const char *path, int *err) {
  FILE *f = fopen(path, "rb");
  if (!f) { *err = MCAD_E_READ; return NULL; }
  fseek(f, 0, SEEK_END);
  long size = ftell(f);
  fseek(f, 0, SEEK_SET);
  unsigned char head[84];
  size_t got = size >= 84 ? fread(head, 1, 84, f) : 0;
  float *p = NULL; long nt = 0;
  if (got == 84 && 84 + 50 * (long)rd32(head + 80) == size) {
    nt = (long)rd32(head + 80);
    p = malloc(sizeof(float) * 9 * (size_t)(nt ? nt : 1));
    unsigned char rec[50];
    for (long t = 0; t < nt && p; t++) {
      if (fread(rec, 1, 50, f) != 50) { free(p); p = NULL; break; }
      for (int k = 0; k < 9; k++) { uint32_t u = rd32(rec + 12 + 4 * k); memcpy(p + 9 * t + k, &u, 4); }
    }
  } else {
    fseek(f, 0, SEEK_SET);
    char line[512], word[32];
    long cap = 0; int c = 0; float v[9];
    int ascii = 0;
    while (fgets(line, sizeof line, f)) {
      const char *s = line; while (*s == ' ' || *s == '\t') s++;
      if (!ascii) { if (strncmp(s, "solid", 5)) break; ascii = 1; continue; }
      float x, y, z;
      if (sscanf(s, "%31s %f %f %f", word, &x, &y, &z) == 4 && !strcmp(word, "vertex")) {
        if (c < 3) { v[3 * c] = x; v[3 * c + 1] = y; v[3 * c + 2] = z; }
        c++;
      } else if (!strncmp(s, "endfacet", 8)) {
        if (c == 3) {
          if (nt == cap) { cap = cap ? cap * 2 : 4096; p = realloc(p, sizeof(float) * 9 * (size_t)cap); }
          memcpy(p + 9 * nt, v, sizeof v); nt++;
        }
        c = 0;
      } else if (!strncmp(s, "facet", 5)) c = 0;
    }
    if (!ascii) { free(p); p = NULL; }
  }
  fclose(f);
  if (!p) { *err = MCAD_E_FORMAT; return NULL; }
  /* drop triangles with numbers that are not finite */
  long k = 0;
  for (long t = 0; t < nt; t++) {
    int ok = 1;
    for (int j = 0; j < 9; j++) if (!isfinite(p[9 * t + j])) ok = 0;
    if (ok) { if (k != t) memmove(p + 9 * k, p + 9 * t, sizeof(float) * 9); k++; }
  }
  nt = k;
  if (nt > 20000000) { free(p); *err = MCAD_E_READ; return NULL; }
  Mesh *m = calloc(1, sizeof *m);
  m->color[0] = m->color[1] = m->color[2] = 0.75f;
  m->nv = (int)(3 * nt); m->nt = (int)nt;
  m->pos = p;
  m->idx = malloc(sizeof(uint32_t) * 3 * (size_t)(nt ? nt : 1));
  for (long i = 0; i < 3 * nt; i++) m->idx[i] = (uint32_t)i;
  m->nrm = calloc((size_t)(m->nv ? m->nv : 1) * 3, sizeof(float));
  int *w = weld(m->pos, m->nv);
  if (w) {
    /* triangles at each welded point */
    int *cnt = calloc((size_t)m->nv + 1, sizeof(int)), *at = malloc(sizeof(int) * (size_t)(m->nv ? m->nv : 1));
    double *fn = malloc(sizeof(double) * 3 * (size_t)(nt ? nt : 1));
    for (long t = 0; t < nt; t++) tri_normal(m->pos, m->idx + 3 * t, fn + 3 * t);
    for (int i = 0; i < m->nv; i++) cnt[w[i] + 1]++;
    for (int i = 0; i < m->nv; i++) cnt[i + 1] += cnt[i];
    int *fill = malloc(sizeof(int) * ((size_t)m->nv + 1));
    memcpy(fill, cnt, sizeof(int) * ((size_t)m->nv + 1));
    for (int i = 0; i < m->nv; i++) at[fill[w[i]]++] = i / 3;
    for (int i = 0; i < m->nv; i++) {
      const double *own = fn + 3 * (i / 3);
      double s[3] = { 0, 0, 0 };
      for (int q = cnt[w[i]]; q < cnt[w[i] + 1]; q++) {
        const double *o = fn + 3 * at[q];
        if (at[q] == i / 3 || unit_dot(own, o) >= SHARP_COS) { s[0] += o[0]; s[1] += o[1]; s[2] += o[2]; }
      }
      double l = sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
      if (l > 0) for (int j = 0; j < 3; j++) m->nrm[3 * i + j] = (float)(s[j] / l);
    }
    free(cnt); free(at); free(fn); free(fill); free(w);
  }
  sharp_edges(m, NULL);
  *err = nt ? MCAD_OK : MCAD_E_EMPTY;
  return m;
}

/* The STEP / IGES / BREP reader of the desktop app (`mobiuscad-import`, OpenCASCADE), shipped
 * beside the plugin. MCAD_READER names another one. */
static char *reader_path(void) {
  const char *env = getenv("MCAD_READER");
  if (env && *env) return access(env, X_OK) ? NULL : strdup(env);
  Dl_info info;
  if (dladdr((void *)reader_path, &info) && info.dli_fname) {
    char *self = realpath(info.dli_fname, NULL);
    if (self) {
      char *slash = strrchr(self, '/');
      if (slash) {
        *slash = 0;
        size_t n = strlen(self) + 32;
        char *p = malloc(n);
        snprintf(p, n, "%s/mobiuscad-import", self);
        free(self);
        if (!access(p, X_OK)) return p;
        free(p);
      } else free(self);
    }
  }
  const char *sys = "/usr/lib/mobiuscad/mobiuscad-import";
  return access(sys, X_OK) ? NULL : strdup(sys);
}

static int ends_with(const char *s, const char *ext) {
  size_t a = strlen(s), b = strlen(ext);
  return a >= b && !strcasecmp(s + a - b, ext);
}

static void remove_dir(const char *dir) {
  const char *files[] = { "o", "o.data", "o.exact", "o.exact.tmp" };
  char p[4200];
  for (int i = 0; i < 4; i++) { snprintf(p, sizeof p, "%s/%s", dir, files[i]); unlink(p); }
  rmdir(dir);
}

static unsigned char *read_all(const char *path, size_t *len) {
  FILE *f = fopen(path, "rb");
  if (!f) return NULL;
  fseek(f, 0, SEEK_END);
  long n = ftell(f);
  fseek(f, 0, SEEK_SET);
  unsigned char *b = n >= 0 ? malloc((size_t)n + 1) : NULL;
  if (b && fread(b, 1, (size_t)n, f) != (size_t)n) { free(b); b = NULL; }
  fclose(f);
  if (b) { b[n] = 0; *len = (size_t)n; }
  return b;
}

static float byte_col(double v) { return (float)(v < 0 ? 0 : v > 1 ? 1 : v); }
/* pure black in a CAD file nearly always means "no colour": draw it grey */
static void lift(float *c) { if (c[0] < 0.06f && c[1] < 0.06f && c[2] < 0.06f) c[0] = c[1] = c[2] = 0.75f; }

static int open_cad(McadDoc *d, const char *path, const char *kind, McadProgress *pr) {
  char *reader = reader_path();
  if (!reader) return MCAD_E_NOREADER;
  const char *tmp = getenv("TMPDIR");
  char dir[4096];
  snprintf(dir, sizeof dir, "%s/mcad-view-XXXXXX", tmp && *tmp ? tmp : "/tmp");
  if (!mkdtemp(dir)) { free(reader); return MCAD_E_READ; }
  char out[4200];
  snprintf(out, sizeof out, "%s/o", dir);
  int pipefd[2];
  if (pipe(pipefd)) { free(reader); rmdir(dir); return MCAD_E_READ; }
  posix_spawn_file_actions_t fa;
  posix_spawn_file_actions_init(&fa);
  posix_spawn_file_actions_adddup2(&fa, pipefd[1], 1);
  posix_spawn_file_actions_addclose(&fa, pipefd[0]);
  posix_spawn_file_actions_addclose(&fa, pipefd[1]);
  posix_spawn_file_actions_addopen(&fa, 2, "/dev/null", O_WRONLY, 0);
  char *argv[] = { reader, (char *)kind, (char *)path, out, "0.002", "0.5", NULL };
  pid_t pid;
  extern char **environ;
  int sp = posix_spawn(&pid, reader, &fa, NULL, argv, environ);
  posix_spawn_file_actions_destroy(&fa);
  close(pipefd[1]);
  free(reader);
  if (sp) { close(pipefd[0]); remove_dir(dir); return MCAD_E_NOREADER; }
  if (pr) pr->pid = pid;
  FILE *f = fdopen(pipefd[0], "r");
  char line[256];
  int ready = 0;
  while (f && fgets(line, sizeof line, f)) {
    if (!strncmp(line, "mesh ", 5) && pr) pr->meshes = atoi(line + 5);
    if (!strncmp(line, "meshes", 6) || !strncmp(line, "done", 4)) { ready = 1; break; }
    if (pr && pr->cancel) break;
  }
  /* the exact values that follow are not needed here */
  kill(pid, SIGKILL);
  if (pr) pr->pid = 0;
  if (f) fclose(f); else close(pipefd[0]);
  waitpid(pid, NULL, 0);
  int e = MCAD_E_IMPORT;
  if (pr && pr->cancel) e = MCAD_E_READ;
  size_t hn = 0, dn = 0;
  unsigned char *hb = ready ? read_all(out, &hn) : NULL;
  char dpath[4300];
  snprintf(dpath, sizeof dpath, "%s.data", out);
  unsigned char *db = hb ? read_all(dpath, &dn) : NULL;
  remove_dir(dir);
  J *h = NULL;
  if (hb && db && hn >= 12 && !memcmp(hb, "MCIM", 4) && 12 + (size_t)rd32(hb + 8) <= hn) h = jparse((const char *)hb + 12, rd32(hb + 8));
  J *ms = jget(h, "meshes");
  if (ms && ms->t == J_ARR) {
    e = MCAD_E_EMPTY;
    for (int i = 0; i < ms->len; i++) {
      J *mj = ms->a[i];
      long nv = (long)jnum(jget(mj, "nv"), -1), nt = (long)jnum(jget(mj, "nt"), -1);
      double at = jnum(jget(mj, "at"), -1);
      J *hasn = jget(mj, "normals");
      int normals = hasn && hasn->t == J_BOOL && hasn->n;
      if (nv <= 0 || nt <= 0 || at < 0) continue;
      size_t pb = (size_t)nv * 24, nb = normals ? pb : 0, ib = (size_t)nt * 12;
      size_t o = (size_t)at, pad = (pb + 7) & ~(size_t)7, npad = (nb + 7) & ~(size_t)7;
      if (o + pad + npad + ib > dn) continue;
      Mesh *m = calloc(1, sizeof *m);
      m->nv = (int)nv; m->nt = (int)nt;
      m->color[0] = m->color[1] = m->color[2] = 0.75f;
      float mc[3];
      if (color_of(jget(mj, "color"), mc)) { lift(mc); memcpy(m->color, mc, sizeof mc); }
      m->pos = malloc(sizeof(float) * 3 * (size_t)nv);
      m->nrm = calloc((size_t)nv * 3, sizeof(float));
      m->idx = malloc(sizeof(uint32_t) * 3 * (size_t)nt);
      for (long k = 0; k < nv * 3; k++) { double v; memcpy(&v, db + o + 8 * k, 8); m->pos[k] = (float)v; }
      if (normals) for (long k = 0; k < nv * 3; k++) { double v; memcpy(&v, db + o + pad + 8 * k, 8); m->nrm[k] = (float)v; }
      for (long k = 0; k < nt * 3; k++) { uint32_t v = rd32(db + o + pad + npad + 4 * k); m->idx[k] = v < (uint32_t)nv ? v : 0; }
      if (!normals) {
        for (long t = 0; t < nt; t++) {
          double n[3]; tri_normal(m->pos, m->idx + 3 * t, n);
          for (int c = 0; c < 3; c++) for (int k = 0; k < 3; k++) m->nrm[3 * m->idx[3 * t + c] + k] += (float)n[k];
        }
        for (long v = 0; v < nv; v++) {
          float *q = m->nrm + 3 * v, l = sqrtf(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]);
          if (l > 0) { q[0] /= l; q[1] /= l; q[2] /= l; }
        }
      }
      /* B-rep faces: a group per face, and their own colours */
      int *group = malloc(sizeof(int) * (size_t)nt);
      for (long t = 0; t < nt; t++) group[t] = -1;
      J *bf = jget(mj, "brep_faces");
      int coloured = 0;
      if (bf && bf->t == J_ARR) for (int q = 0; q < bf->len; q++) {
        long a = (long)jnum(jget(bf->a[q], "first"), 0), b = (long)jnum(jget(bf->a[q], "last"), -1);
        float fc[3];
        int hc = color_of(jget(bf->a[q], "color"), fc);
        if (hc) lift(fc);
        if (hc && !m->col) { m->col = malloc((size_t)nv * 3); for (long v = 0; v < 3 * nv; v++) m->col[v] = (unsigned char)(m->color[v % 3] * 255 + 0.5f); }
        for (long t = a < 0 ? 0 : a; t <= b && t < nt; t++) {
          group[t] = q;
          if (hc) for (int c = 0; c < 3; c++) for (int k = 0; k < 3; k++) m->col[3 * m->idx[3 * t + c] + k] = (unsigned char)(byte_col(fc[k]) * 255 + 0.5f);
        }
        coloured |= hc;
      }
      (void)coloured;
      sharp_edges(m, group);
      free(group);
      d->meshes = realloc(d->meshes, sizeof(Mesh *) * (size_t)(d->nmesh + 1));
      d->meshes[d->nmesh++] = m;
      add_inst(d, m, IDENT, NULL);
      e = MCAD_OK;
    }
  }
  jfree(h); free(hb); free(db);
  return e;
}

/* The kind of a file by its name: "step", "iges", "brep", "stl", or NULL = a MöbiusCAD file. */
static const char *other_kind(const char *path) {
  if (ends_with(path, ".step") || ends_with(path, ".stp")) return "step";
  if (ends_with(path, ".iges") || ends_with(path, ".igs")) return "iges";
  if (ends_with(path, ".brep") || ends_with(path, ".brp")) return "brep";
  if (ends_with(path, ".stl")) return "stl";
  return NULL;
}

static McadDoc *open_other(const char *path, const char *kind, int *err, McadProgress *pr) {
  McadDoc *d = calloc(1, sizeof *d);
  d->kind = MCAD_MESH;
  snprintf(d->kname, sizeof d->kname, "%s", kind);
  for (char *c = d->kname; *c; c++) *c = (char)toupper((unsigned char)*c);
  int e;
  if (!strcmp(kind, "stl")) {
    Mesh *m = read_stl(path, &e);
    if (m) { d->meshes = malloc(sizeof(Mesh *)); d->meshes[0] = m; d->nmesh = 1; add_inst(d, m, IDENT, NULL); }
  } else e = open_cad(d, path, kind, pr);
  if (!e) bounds(d);
  if (e) { mcad_free(d); if (err) *err = e; return NULL; }
  if (err) *err = MCAD_OK;
  return d;
}

McadDoc *mcad_open_ex(const char *path, int *err, McadProgress *pr) {
  const char *other = other_kind(path);
  if (other) return open_other(path, other, err, pr);
  Zip z;
  int e = zip_open(&z, path);
  if (e) { zip_close(&z); if (err) *err = e; return NULL; }
  size_t n;
  unsigned char *mf = zip_read(&z, "manifest.json", &n);
  J *man = mf ? jparse((const char *)mf, n) : NULL;
  free(mf);
  J *fmt = jget(man, "format"), *kind = jget(man, "kind");
  if (!fmt || fmt->t != J_STR || strcmp(fmt->s, "mobiuscad") || !kind || kind->t != J_STR) {
    jfree(man); zip_close(&z); if (err) *err = MCAD_E_FORMAT; return NULL;
  }
  McadDoc *d = calloc(1, sizeof *d);
  snprintf(d->kname, sizeof d->kname, "%s", kind->s);
  if (!strcmp(kind->s, "drawing")) { d->kind = MCAD_DRAWING; e = open_drawing(d, &z); }
  else if (!strcmp(kind->s, "assembly")) { d->kind = MCAD_MESH; e = open_assembly(d, &z); }
  else {
    d->kind = MCAD_MESH;
    unsigned char *b = zip_read(&z, "preview.bin", &n);
    Mesh *m = b ? mcpv(b, n) : NULL;
    free(b);
    if (!m) e = MCAD_E_NOMESH;
    else {
      d->meshes = malloc(sizeof(Mesh *)); d->meshes[0] = m; d->nmesh = 1;
      add_inst(d, m, IDENT, NULL);
      e = m->nt ? MCAD_OK : MCAD_E_EMPTY;
    }
  }
  jfree(man);
  zip_close(&z);
  if (!e && d->kind == MCAD_MESH) bounds(d);
  if (e) { mcad_free(d); if (err) *err = e; return NULL; }
  if (err) *err = MCAD_OK;
  return d;
}

McadDoc *mcad_open(const char *path, int *err) { return mcad_open_ex(path, err, NULL); }

int mcad_needs_reader(const char *path) { const char *k = other_kind(path); return k && strcmp(k, "stl"); }

int mcad_kind(const McadDoc *d) { return d->kind; }
const char *mcad_kind_name(const McadDoc *d) { return d->kname; }
long mcad_triangles(const McadDoc *d) { long n = 0; for (int i = 0; i < d->ninst; i++) n += d->inst[i].m->nt; return n; }
int mcad_sheet_count(const McadDoc *d) { return d->nsheet; }
const char *mcad_sheet_name(const McadDoc *d, int i) { return i >= 0 && i < d->nsheet ? d->sheets[i].name : ""; }
void mcad_sheet_size(const McadDoc *d, int i, double *w, double *h) {
  *w = i >= 0 && i < d->nsheet ? d->sheets[i].w : 1;
  *h = i >= 0 && i < d->nsheet ? d->sheets[i].h : 1;
}

int mcad_sheet_partial(const McadDoc *d, int i) { return i >= 0 && i < d->nsheet && d->sheets[i].partial; }

int mcad_render_sheet(const McadDoc *d, int i, cairo_t *cr) {
  if (i < 0 || i >= d->nsheet) return 0;
  RsvgRectangle vp = { 0, 0, d->sheets[i].w, d->sheets[i].h };
  return rsvg_handle_render_document(d->sheets[i].svg, cr, &vp, NULL) ? 1 : 0;
}

/* ---------------------------------------------------------------- camera */

typedef struct { double r[3], u[3], e[3]; } Basis;

static Basis basis(const McadCam *c) {
  Basis b;
  double cy = cos(c->yaw), sy = sin(c->yaw), cp = cos(c->pitch), sp = sin(c->pitch);
  b.e[0] = cp * cy; b.e[1] = cp * sy; b.e[2] = sp;          /* towards the eye */
  b.r[0] = -sy; b.r[1] = cy; b.r[2] = 0;                    /* screen right */
  b.u[0] = -sp * cy; b.u[1] = -sp * sy; b.u[2] = cp;        /* screen up = e × r */
  return b;
}

void mcad_cam_fit(const McadDoc *d, McadCam *c, int w, int h, int keep_angles) {
  if (!keep_angles) { c->yaw = atan2(-1, 1); c->pitch = atan2(0.8, sqrt(2.0)); }
  for (int k = 0; k < 3; k++) c->target[k] = (d->lo[k] + d->hi[k]) / 2;
  c->px = c->py = 0;
  Basis b = basis(c);
  double xr = 0, yr = 0;
  for (int i = 0; i < 8; i++) {
    double p[3] = { i & 1 ? d->hi[0] : d->lo[0], i & 2 ? d->hi[1] : d->lo[1], i & 4 ? d->hi[2] : d->lo[2] };
    double x = 0, y = 0;
    for (int k = 0; k < 3; k++) { x += (p[k] - c->target[k]) * b.r[k]; y += (p[k] - c->target[k]) * b.u[k]; }
    if (fabs(x) > xr) xr = fabs(x);
    if (fabs(y) > yr) yr = fabs(y);
  }
  double zx = xr > 0 ? (w * 0.45) / xr : 1e9, zy = yr > 0 ? (h * 0.45) / yr : 1e9;
  c->zoom = zx < zy ? zx : zy;
  if (!(c->zoom > 0) || c->zoom > 1e8) c->zoom = 1;
}

/* ---------------------------------------------------------------- rasteriser */

typedef struct { float x, y, z; float c[3]; } SV;

static void tri(float *zb, float *rgb, int W, int H, const SV *a, const SV *b, const SV *c) {
  float minx = fminf(a->x, fminf(b->x, c->x)), maxx = fmaxf(a->x, fmaxf(b->x, c->x));
  float miny = fminf(a->y, fminf(b->y, c->y)), maxy = fmaxf(a->y, fmaxf(b->y, c->y));
  int x0 = (int)fmaxf(0, floorf(minx)), x1 = (int)fminf((float)W - 1, ceilf(maxx));
  int y0 = (int)fmaxf(0, floorf(miny)), y1 = (int)fminf((float)H - 1, ceilf(maxy));
  if (x0 > x1 || y0 > y1) return;
  float area = (b->x - a->x) * (c->y - a->y) - (b->y - a->y) * (c->x - a->x);
  if (fabsf(area) < 1e-12f) return;
  float inv = 1.f / area;
  for (int y = y0; y <= y1; y++) {
    float py = (float)y + 0.5f;
    for (int x = x0; x <= x1; x++) {
      float px = (float)x + 0.5f;
      float w0 = ((b->x - px) * (c->y - py) - (b->y - py) * (c->x - px)) * inv;
      float w1 = ((c->x - px) * (a->y - py) - (c->y - py) * (a->x - px)) * inv;
      float w2 = 1.f - w0 - w1;
      if (w0 < -1e-5f || w1 < -1e-5f || w2 < -1e-5f) continue;
      float z = w0 * a->z + w1 * b->z + w2 * c->z;
      int i = y * W + x;
      if (z <= zb[i]) continue;
      zb[i] = z;
      for (int k = 0; k < 3; k++) rgb[3 * i + k] = w0 * a->c[k] + w1 * b->c[k] + w2 * c->c[k];
    }
  }
}

static void line(float *zb, float *rgb, int W, int H, float ax, float ay, float az, float bx, float by, float bz, float bias, float width) {
  float dx = bx - ax, dy = by - ay;
  int n = (int)ceilf(fmaxf(fabsf(dx), fabsf(dy))) + 1;
  const float ec[3] = { 0.13f, 0.15f, 0.18f };
  int r = width > 1.5f ? 1 : 0;
  for (int s = 0; s <= n; s++) {
    float t = (float)s / (float)n, x = ax + dx * t, y = ay + dy * t, z = az + (bz - az) * t;
    int cx = (int)x, cy = (int)y;
    for (int oy = 0; oy <= r; oy++) for (int ox = 0; ox <= r; ox++) {
      int px = cx + ox, py = cy + oy;
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      int i = py * W + px;
      if (z + bias < zb[i]) continue;
      for (int k = 0; k < 3; k++) rgb[3 * i + k] = ec[k];
    }
  }
}

void mcad_render_mesh(const McadDoc *d, const McadCam *c, unsigned char *argb, int stride, int w, int h, int ss) {
  if (ss < 1) ss = 1;
  int W = w * ss, H = h * ss;
  float *zb = malloc(sizeof(float) * (size_t)W * (size_t)H);
  float *rgb = malloc(sizeof(float) * 3 * (size_t)W * (size_t)H);
  if (!zb || !rgb) { free(zb); free(rgb); return; }
  /* background: a soft vertical gradient */
  for (int y = 0; y < H; y++) {
    float t = (float)y / (float)(H > 1 ? H - 1 : 1);
    float bg[3] = { 0.965f - 0.10f * t, 0.97f - 0.09f * t, 0.98f - 0.08f * t };
    for (int x = 0; x < W; x++) { int i = y * W + x; zb[i] = -INFINITY; memcpy(rgb + 3 * i, bg, sizeof bg); }
  }
  Basis b = basis(c);
  double zoom = c->zoom * ss, ox = W / 2.0 + c->px * ss, oy = H / 2.0 + c->py * ss;
  /* light from the eye, a little from the upper left */
  double L[3];
  for (int k = 0; k < 3; k++) L[k] = b.e[k] + 0.35 * b.u[k] - 0.25 * b.r[k];
  double ll = sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]);
  for (int k = 0; k < 3; k++) L[k] /= ll;
  float span = 0;
  for (int k = 0; k < 3; k++) span = fmaxf(span, (float)(d->hi[k] - d->lo[k]));
  float bias = span * 2e-3f + 1e-6f;
  SV *sv = NULL; int cap = 0;
  for (int ii = 0; ii < d->ninst; ii++) {
    const Inst *in = &d->inst[ii];
    const Mesh *m = in->m;
    if (m->nv > cap) { cap = m->nv; free(sv); sv = malloc(sizeof(SV) * (size_t)cap); }
    const double *T = in->tf;
    for (int v = 0; v < m->nv; v++) {
      const float *p = m->pos + 3 * v, *n = m->nrm + 3 * v;
      double P[3], N[3];
      for (int k = 0; k < 3; k++) {
        P[k] = T[4 * k] * p[0] + T[4 * k + 1] * p[1] + T[4 * k + 2] * p[2] + T[4 * k + 3] - c->target[k];
        N[k] = T[4 * k] * n[0] + T[4 * k + 1] * n[1] + T[4 * k + 2] * n[2];
      }
      double x = P[0] * b.r[0] + P[1] * b.r[1] + P[2] * b.r[2];
      double y = P[0] * b.u[0] + P[1] * b.u[1] + P[2] * b.u[2];
      double z = P[0] * b.e[0] + P[1] * b.e[1] + P[2] * b.e[2];
      double nl = sqrt(N[0] * N[0] + N[1] * N[1] + N[2] * N[2]);
      double dif = nl > 0 ? fabs(N[0] * L[0] + N[1] * L[1] + N[2] * L[2]) / nl : 0.6;
      double ne = nl > 0 ? fabs(N[0] * b.e[0] + N[1] * b.e[1] + N[2] * b.e[2]) / nl : 0.6;
      double spec = pow(dif, 24) * 0.18;
      double shade = 0.32 + 0.68 * dif;
      const float *base = in->has_color ? in->color : m->color;
      sv[v].x = (float)(ox + x * zoom); sv[v].y = (float)(oy - y * zoom); sv[v].z = (float)z;
      for (int k = 0; k < 3; k++) {
        float cc = m->col && !in->has_color ? m->col[3 * v + k] / 255.f : base[k];
        float val = (float)(cc * shade + spec + 0.04 * (1 - ne));
        sv[v].c[k] = val > 1 ? 1 : val;
      }
    }
    for (int t = 0; t < m->nt; t++) tri(zb, rgb, W, H, &sv[m->idx[3 * t]], &sv[m->idx[3 * t + 1]], &sv[m->idx[3 * t + 2]]);
    for (int s = 0; s + 1 < m->nseg; s += 2) {
      float q[2][3];
      for (int j = 0; j < 2; j++) {
        const float *p = m->seg + 3 * (s + j);
        double P[3];
        for (int k = 0; k < 3; k++) P[k] = T[4 * k] * p[0] + T[4 * k + 1] * p[1] + T[4 * k + 2] * p[2] + T[4 * k + 3] - c->target[k];
        q[j][0] = (float)(ox + (P[0] * b.r[0] + P[1] * b.r[1] + P[2] * b.r[2]) * zoom);
        q[j][1] = (float)(oy - (P[0] * b.u[0] + P[1] * b.u[1] + P[2] * b.u[2]) * zoom);
        q[j][2] = (float)(P[0] * b.e[0] + P[1] * b.e[1] + P[2] * b.e[2]);
      }
      line(zb, rgb, W, H, q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], bias, (float)ss);
    }
  }
  free(sv);
  /* down-sample into the surface */
  float k2 = 1.f / (float)(ss * ss);
  for (int y = 0; y < h; y++) {
    uint32_t *row = (uint32_t *)(argb + (size_t)y * (size_t)stride);
    for (int x = 0; x < w; x++) {
      float s[3] = { 0, 0, 0 };
      for (int sy = 0; sy < ss; sy++) for (int sx = 0; sx < ss; sx++) {
        const float *p = rgb + 3 * ((size_t)(y * ss + sy) * (size_t)W + (size_t)(x * ss + sx));
        s[0] += p[0]; s[1] += p[1]; s[2] += p[2];
      }
      uint32_t r = (uint32_t)(fminf(1, s[0] * k2) * 255 + 0.5f), g = (uint32_t)(fminf(1, s[1] * k2) * 255 + 0.5f), bl = (uint32_t)(fminf(1, s[2] * k2) * 255 + 0.5f);
      row[x] = 0xff000000u | r << 16 | g << 8 | bl;
    }
  }
  free(zb); free(rgb);
}

/* ---------------------------------------------------------------- texts */

static int russian(void) {
  const char *v[] = { getenv("LC_ALL"), getenv("LC_MESSAGES"), getenv("LANG"), getenv("LANGUAGE") };
  for (int i = 0; i < 4; i++) if (v[i] && *v[i]) return !strncmp(v[i], "ru", 2);
  return 0;
}

static const char *TEXTS[][2] = {
  { "The file could not be read.", "Не удалось прочитать файл." },
  { "This is not a MöbiusCAD file, or it is damaged.", "Это не файл MöbiusCAD, или он повреждён." },
  { "This file holds no picture of the model. Open it in MöbiusCAD and save it again.", "В этом файле нет изображения модели. Откройте его в MöbiusCAD и сохраните снова." },
  { "This drawing was saved before MöbiusCAD 1.927 and holds no sheet pictures. Open it in MöbiusCAD and save it again.", "Этот чертёж сохранён до MöbiusCAD 1.927, и в нём нет изображений листов. Откройте его в MöbiusCAD и сохраните снова." },
  { "There is nothing to show in this file.", "В этом файле нечего показать." },
  { "Drag: turn · Shift or middle button: move · Wheel: zoom · Home: fit", "Перетаскивание: вращение · Shift или средняя кнопка: сдвиг · Колесо: масштаб · Home: показать всё" },
  { "Drag: move · Wheel: zoom · Home: fit · Page Up / Page Down: sheets", "Перетаскивание: сдвиг · Колесо: масштаб · Home: показать всё · Page Up / Page Down: листы" },
  { "Drag: move · Wheel: zoom · Home: fit", "Перетаскивание: сдвиг · Колесо: масштаб · Home: показать всё" },
  { "Sheet %d of %d", "Лист %d из %d" },
  { "Some views were still being drawn when this was saved.", "Некоторые виды ещё строились, когда лист сохраняли." },
  { "part", "деталь" },
  { "assembly", "сборка" },
  { "drawing", "чертёж" },
  { "STEP, IGES and BREP files need the model reader that comes with this plugin (mobiuscad-import). Install the plugin package again.", "Для файлов STEP, IGES и BREP нужна программа чтения моделей из пакета плагина (mobiuscad-import). Установите пакет плагина снова." },
  { "The model in this file could not be read.", "Не удалось прочитать модель из этого файла." },
  { "Reading the model…", "Чтение модели…" },
  { "Reading the model… %d parts", "Чтение модели… частей: %d" },
};

const char *mcad_text(const char *en) {
  if (!russian()) return en;
  for (size_t i = 0; i < sizeof TEXTS / sizeof TEXTS[0]; i++) if (!strcmp(TEXTS[i][0], en)) return TEXTS[i][1];
  return en;
}

const char *mcad_error_text(int err) {
  switch (err) {
    case MCAD_E_READ: return mcad_text(TEXTS[0][0]);
    case MCAD_E_FORMAT: return mcad_text(TEXTS[1][0]);
    case MCAD_E_NOMESH: return mcad_text(TEXTS[2][0]);
    case MCAD_E_NOSHEETS: return mcad_text(TEXTS[3][0]);
    case MCAD_E_EMPTY: return mcad_text(TEXTS[4][0]);
    case MCAD_E_NOREADER: return mcad_text(TEXTS[13][0]);
    case MCAD_E_IMPORT: return mcad_text(TEXTS[14][0]);
    default: return "";
  }
}

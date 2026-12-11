/* MöbiusCAD file viewer core: reads .mcadprt / .mcadasm / .mcaddrw files and draws them with cairo.
 * Shared by the Double Commander lister plugin (wlx.c) and the test tool (render.c). */
#ifndef MCADVIEW_H
#define MCADVIEW_H
#include <cairo.h>

enum McadKind { MCAD_MESH = 0, MCAD_DRAWING = 1 };
enum McadError {
  MCAD_OK = 0,
  MCAD_E_READ,      /* the file could not be read */
  MCAD_E_FORMAT,    /* not a MöbiusCAD file, or damaged */
  MCAD_E_NOMESH,    /* a part or assembly saved without a display mesh */
  MCAD_E_NOSHEETS,  /* a drawing saved before sheet pictures were kept */
  MCAD_E_EMPTY,     /* nothing to draw */
  MCAD_E_NOREADER,  /* a STEP / IGES / BREP file, and the model reader is not there */
  MCAD_E_IMPORT     /* the model reader could not read the file */
};

typedef struct McadDoc McadDoc;

/* The view of a part or assembly: turntable about Z (yaw, pitch in radians), `zoom` pixels per mm,
 * the target point at the window's middle shifted by (px, py) pixels. */
typedef struct { double yaw, pitch, zoom, px, py; double target[3]; } McadCam;

McadDoc *mcad_open(const char *path, int *err);
/* While a STEP / IGES / BREP file is read: `meshes` read so far, `pid` of the reader (0 when none);
 * another thread may set `cancel` and kill `pid` to stop it. */
typedef struct { volatile int cancel; volatile int pid; volatile int meshes; } McadProgress;
McadDoc *mcad_open_ex(const char *path, int *err, McadProgress *progress);
/* 1 when the file's name is a kind the viewer opens through the model reader (slow: worth a thread) */
int mcad_needs_reader(const char *path);
void mcad_free(McadDoc *d);
int mcad_kind(const McadDoc *d);
/* "part", "assembly", "drawing", "step", "iges", "brep" or "stl" */
const char *mcad_kind_name(const McadDoc *d);

/* parts and assemblies */
void mcad_cam_fit(const McadDoc *d, McadCam *c, int w, int h, int keep_angles);
/* Draws into an ARGB32 surface of w × h pixels; `ss` = samples per pixel along each side (1 or 2). */
void mcad_render_mesh(const McadDoc *d, const McadCam *c, unsigned char *argb, int stride, int w, int h, int ss);
long mcad_triangles(const McadDoc *d);

/* drawings */
int mcad_sheet_count(const McadDoc *d);
const char *mcad_sheet_name(const McadDoc *d, int i);
void mcad_sheet_size(const McadDoc *d, int i, double *w, double *h);
/* 1 when some views were not projected yet when the drawing was saved */
int mcad_sheet_partial(const McadDoc *d, int i);
/* Draws sheet i with cairo's current transform mapping sheet millimetres (y down, origin top left). */
int mcad_render_sheet(const McadDoc *d, int i, cairo_t *cr);

/* messages in the user's language (English or Russian from LANG / LC_ALL / LC_MESSAGES) */
const char *mcad_text(const char *en);
const char *mcad_error_text(int err);
#endif

/* mcad-render: draws a MöbiusCAD file to a PNG with the same code as the Double Commander plugin.
 *   mcad-render <file> <out.png> [width height] [--sheet n] [--yaw deg] [--pitch deg]
 * Used by tests and to check a file without Double Commander. */
#include "mcadview.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(int argc, char **argv) {
  if (argc < 3) {
    fprintf(stderr, "usage: mcad-render <file> <out.png> [width height] [--sheet n] [--yaw deg] [--pitch deg]\n");
    return 2;
  }
  int w = 800, h = 600, sheet = 0, pos = 0;
  double yaw = NAN, pitch = NAN;
  for (int i = 3; i < argc; i++) {
    if (!strcmp(argv[i], "--sheet") && i + 1 < argc) sheet = atoi(argv[++i]) - 1;
    else if (!strcmp(argv[i], "--yaw") && i + 1 < argc) yaw = atof(argv[++i]) * M_PI / 180;
    else if (!strcmp(argv[i], "--pitch") && i + 1 < argc) pitch = atof(argv[++i]) * M_PI / 180;
    else if (pos == 0) { w = atoi(argv[i]); pos++; }
    else if (pos == 1) { h = atoi(argv[i]); pos++; }
  }
  if (w < 16 || h < 16 || w > 8000 || h > 8000) { fprintf(stderr, "bad size\n"); return 2; }
  int err = 0;
  McadDoc *d = mcad_open(argv[1], &err);
  if (!d) { fprintf(stderr, "%s\n", mcad_error_text(err)); return 1; }
  cairo_surface_t *s = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, w, h);
  int rc = 0;
  if (mcad_kind(d) == MCAD_MESH) {
    McadCam c;
    mcad_cam_fit(d, &c, w, h, 0);
    if (!isnan(yaw) || !isnan(pitch)) {
      if (!isnan(yaw)) c.yaw = yaw;
      if (!isnan(pitch)) c.pitch = pitch;
      mcad_cam_fit(d, &c, w, h, 1);
    }
    cairo_surface_flush(s);
    mcad_render_mesh(d, &c, cairo_image_surface_get_data(s), cairo_image_surface_get_stride(s), w, h, 2);
    cairo_surface_mark_dirty(s);
    printf("%s, %ld triangles\n", mcad_kind_name(d), mcad_triangles(d));
  } else {
    int n = mcad_sheet_count(d);
    if (sheet < 0 || sheet >= n) { fprintf(stderr, "sheet %d of %d\n", sheet + 1, n); rc = 2; }
    else {
      double sw, sh;
      mcad_sheet_size(d, sheet, &sw, &sh);
      cairo_t *cr = cairo_create(s);
      cairo_set_source_rgb(cr, 0.55, 0.57, 0.6);
      cairo_paint(cr);
      double k = fmin((w - 20) / sw, (h - 20) / sh);
      cairo_translate(cr, (w - sw * k) / 2, (h - sh * k) / 2);
      cairo_scale(cr, k, k);
      if (!mcad_render_sheet(d, sheet, cr)) { fprintf(stderr, "the sheet picture could not be drawn\n"); rc = 1; }
      cairo_destroy(cr);
      printf("drawing, sheet %d of %d: %s (%g x %g mm)\n", sheet + 1, n, mcad_sheet_name(d, sheet), sw, sh);
    }
  }
  if (!rc && cairo_surface_write_to_png(s, argv[2]) != CAIRO_STATUS_SUCCESS) rc = 1;
  cairo_surface_destroy(s);
  mcad_free(d);
  return rc;
}

/* Double Commander lister plugin (WLX, GTK2 build) for MöbiusCAD files: F3 / Ctrl+Q shows parts and
 * assemblies as a shaded model you can turn, and drawings sheet by sheet. */
#include "mcadview.h"
#include <gtk/gtk.h>
#include <gdk/gdkkeysyms.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <signal.h>
#include <sys/types.h>

#define EXPORT __attribute__((visibility("default")))
#define LISTPLUGIN_OK 0
#define LISTPLUGIN_ERROR 1

typedef struct View View;

/* A file read on its own thread, so Double Commander does not stop while a big STEP file is read.
 * Only the main thread touches `v`; the view lets go of a job it no longer wants by clearing it. */
typedef struct { char *path; McadProgress pr; McadDoc *doc; int err; View *v; } Job;

struct View {
  GtkWidget *area;
  Job *job;                 /* the read under way, or NULL */
  guint tick;               /* redraws the reading message */
  int ticks;
  McadDoc *doc;
  int err;
  char *name;
  int fitted;
  /* parts and assemblies */
  McadCam cam;
  int fast;                 /* drawn at one sample per pixel while the view moves */
  guint fine;               /* timer that draws it again finely */
  cairo_surface_t *img;     /* the last picture and what it showed */
  McadCam img_cam; int img_w, img_h, img_fast;
  /* drawings */
  int sheet;
  double dz, ox, oy;        /* pixels per mm, screen place of the sheet's top left corner */
  cairo_surface_t *cache;   /* part of the sheet drawn at `cache_dz`, from sheet point (cx, cy) */
  double cache_dz, cx, cy, cw, ch; int cache_sheet;
  /* dragging */
  int drag; double lx, ly;
};

static void let_go(View *v) {
  if (v->tick) { g_source_remove(v->tick); v->tick = 0; }
  if (!v->job) return;
  v->job->pr.cancel = 1;
  int pid = v->job->pr.pid;
  if (pid > 0) kill((pid_t)pid, SIGKILL);
  v->job->v = NULL;
  v->job = NULL;
}

static void view_free(View *v) {
  let_go(v);
  if (v->fine) g_source_remove(v->fine);
  if (v->img) cairo_surface_destroy(v->img);
  if (v->cache) cairo_surface_destroy(v->cache);
  mcad_free(v->doc);
  free(v->name);
  free(v);
}

static void drop_pictures(View *v) {
  if (v->img) { cairo_surface_destroy(v->img); v->img = NULL; }
  if (v->cache) { cairo_surface_destroy(v->cache); v->cache = NULL; }
}

static void redraw(View *v);

static gboolean job_done(gpointer p) {
  Job *j = p;
  View *v = j->v;
  if (v && v->job == j) {
    v->job = NULL;
    if (v->tick) { g_source_remove(v->tick); v->tick = 0; }
    v->doc = j->doc; v->err = j->err;
    v->fitted = 0;
    redraw(v);
  } else mcad_free(j->doc);
  free(j->path);
  free(j);
  return FALSE;
}

static gpointer job_run(gpointer p) {
  Job *j = p;
  j->doc = mcad_open_ex(j->path, &j->err, &j->pr);
  g_idle_add(job_done, j);
  return NULL;
}

static gboolean tick(gpointer p) {
  View *v = p;
  v->ticks++;
  redraw(v);
  return TRUE;
}

static void load(View *v, const char *path) {
  let_go(v);
  mcad_free(v->doc);
  v->doc = NULL;
  v->err = MCAD_OK;
  drop_pictures(v);
  free(v->name);
  const char *slash = strrchr(path, '/');
  v->name = strdup(slash ? slash + 1 : path);
  v->fitted = 0;
  v->sheet = 0;
  Job *j = calloc(1, sizeof *j);
  j->path = strdup(path);
  j->v = v;
  v->job = j;
  v->ticks = 0;
  v->tick = g_timeout_add(250, tick, v);
  GThread *t = g_thread_try_new("mcad-read", job_run, j, NULL);
  if (t) g_thread_unref(t);
  else { v->job = NULL; j->v = NULL; j->doc = mcad_open_ex(path, &j->err, NULL); v->doc = j->doc; v->err = j->err; free(j->path); free(j); g_source_remove(v->tick); v->tick = 0; }
}

static void fit(View *v, int w, int h) {
  if (!v->doc || w < 2 || h < 2) return;
  if (mcad_kind(v->doc) == MCAD_MESH) mcad_cam_fit(v->doc, &v->cam, w, h, v->fitted);
  else {
    double sw, sh;
    mcad_sheet_size(v->doc, v->sheet, &sw, &sh);
    double top = 28, bottom = 22;
    double zx = (w - 24) / sw, zy = (h - top - bottom) / sh;
    v->dz = zx < zy ? zx : zy;
    if (v->dz <= 0) v->dz = 0.1;
    v->ox = (w - sw * v->dz) / 2;
    v->oy = top + (h - top - bottom - sh * v->dz) / 2;
  }
  v->fitted = 1;
}

static void redraw(View *v) { if (v->area) gtk_widget_queue_draw(v->area); }

static gboolean fine_again(gpointer p) {
  View *v = p;
  v->fine = 0;
  v->fast = 0;
  redraw(v);
  return FALSE;
}

static void moving(View *v) {
  v->fast = 1;
  if (v->fine) g_source_remove(v->fine);
  v->fine = g_timeout_add(180, fine_again, v);
  redraw(v);
}

/* ------------------------------------------------------------ drawing */

static void text_at(cairo_t *cr, const char *s, double x, double y, int bold, double size, double alpha, int width, int centre) {
  PangoLayout *l = pango_cairo_create_layout(cr);
  char font[64];
  snprintf(font, sizeof font, "Sans%s %.0fpx", bold ? " Bold" : "", size);
  PangoFontDescription *fd = pango_font_description_from_string(font);
  pango_layout_set_font_description(l, fd);
  pango_font_description_free(fd);
  if (width > 0) { pango_layout_set_width(l, width * PANGO_SCALE); pango_layout_set_wrap(l, PANGO_WRAP_WORD); }
  if (centre) pango_layout_set_alignment(l, PANGO_ALIGN_CENTER);
  pango_layout_set_text(l, s, -1);
  int tw, th;
  pango_layout_get_pixel_size(l, &tw, &th);
  /* a soft plate under the text so it reads on any picture */
  cairo_set_source_rgba(cr, 1, 1, 1, 0.78);
  cairo_rectangle(cr, x - 4, y - 2, (width > 0 ? width : tw) + 8, th + 4);
  cairo_fill(cr);
  cairo_set_source_rgba(cr, 0.1, 0.12, 0.15, alpha);
  cairo_move_to(cr, x, y);
  pango_cairo_show_layout(cr, l);
  g_object_unref(l);
}

static void draw_mesh(View *v, cairo_t *cr, int w, int h) {
  int ok = v->img && v->img_w == w && v->img_h == h && !memcmp(&v->img_cam, &v->cam, sizeof v->cam) && (v->fast || !v->img_fast);
  if (!ok) {
    if (v->img) cairo_surface_destroy(v->img);
    v->img = cairo_image_surface_create(CAIRO_FORMAT_RGB24, w, h);
    cairo_surface_flush(v->img);
    mcad_render_mesh(v->doc, &v->cam, cairo_image_surface_get_data(v->img), cairo_image_surface_get_stride(v->img), w, h, v->fast ? 1 : 2);
    cairo_surface_mark_dirty(v->img);
    v->img_cam = v->cam; v->img_w = w; v->img_h = h; v->img_fast = v->fast;
  }
  cairo_set_source_surface(cr, v->img, 0, 0);
  cairo_paint(cr);
  char head[512];
  snprintf(head, sizeof head, "%s  ·  %s", v->name, mcad_text(mcad_kind_name(v->doc)));
  text_at(cr, head, 10, 8, 1, 13, 0.9, 0, 0);
  text_at(cr, mcad_text("Drag: turn · Shift or middle button: move · Wheel: zoom · Home: fit"), 10, h - 22, 0, 11, 0.7, 0, 0);
}

static void draw_sheet(View *v, cairo_t *cr, int w, int h) {
  double sw, sh;
  mcad_sheet_size(v->doc, v->sheet, &sw, &sh);
  cairo_set_source_rgb(cr, 0.86, 0.88, 0.9);
  cairo_paint(cr);
  /* the shown part of the sheet, in sheet mm */
  double vx0 = fmax(0, -v->ox / v->dz), vy0 = fmax(0, -v->oy / v->dz);
  double vx1 = fmin(sw, (w - v->ox) / v->dz), vy1 = fmin(sh, (h - v->oy) / v->dz);
  if (vx1 > vx0 && vy1 > vy0) {
    int ok = v->cache && v->cache_dz == v->dz && v->cache_sheet == v->sheet
      && vx0 >= v->cx - 1e-9 && vy0 >= v->cy - 1e-9 && vx1 <= v->cx + v->cw + 1e-9 && vy1 <= v->cy + v->ch + 1e-9;
    if (!ok) {
      /* draw a margin of half the window round what is shown, so a pan only moves the picture */
      double mx = (vx1 - vx0) * 0.5, my = (vy1 - vy0) * 0.5;
      double x0 = fmax(0, vx0 - mx), y0 = fmax(0, vy0 - my), x1 = fmin(sw, vx1 + mx), y1 = fmin(sh, vy1 + my);
      if ((x1 - x0) * (y1 - y0) * v->dz * v->dz > 24e6) { x0 = vx0; y0 = vy0; x1 = vx1; y1 = vy1; }
      int pw = (int)ceil((x1 - x0) * v->dz) + 1, ph = (int)ceil((y1 - y0) * v->dz) + 1;
      if (v->cache) cairo_surface_destroy(v->cache);
      v->cache = cairo_image_surface_create(CAIRO_FORMAT_RGB24, pw, ph);
      cairo_t *c = cairo_create(v->cache);
      cairo_set_source_rgb(c, 1, 1, 1);
      cairo_paint(c);
      cairo_scale(c, v->dz, v->dz);
      cairo_translate(c, -x0, -y0);
      mcad_render_sheet(v->doc, v->sheet, c);
      cairo_destroy(c);
      v->cache_dz = v->dz; v->cache_sheet = v->sheet; v->cx = x0; v->cy = y0; v->cw = x1 - x0; v->ch = y1 - y0;
    }
    /* sheet shadow, then the picture */
    cairo_set_source_rgba(cr, 0, 0, 0, 0.18);
    cairo_rectangle(cr, v->ox + 3, v->oy + 3, sw * v->dz, sh * v->dz);
    cairo_fill(cr);
    cairo_set_source_surface(cr, v->cache, round(v->ox + v->cx * v->dz), round(v->oy + v->cy * v->dz));
    cairo_rectangle(cr, v->ox, v->oy, sw * v->dz, sh * v->dz);
    cairo_fill(cr);
  }
  int n = mcad_sheet_count(v->doc);
  char head[640], of[64];
  snprintf(of, sizeof of, mcad_text("Sheet %d of %d"), v->sheet + 1, n);
  const char *sn = mcad_sheet_name(v->doc, v->sheet);
  char dflt[32]; /* a sheet named as the app names a new one ("Sheet 2") adds nothing to "Sheet 2 of 3" */
  snprintf(dflt, sizeof dflt, "Sheet %d", v->sheet + 1);
  if (!strcmp(sn, dflt)) sn = "";
  snprintf(head, sizeof head, "%s  ·  %s%s%s", v->name, of, *sn ? ": " : "", sn);
  text_at(cr, head, 10, 6, 1, 13, 0.9, 0, 0);
  if (mcad_sheet_partial(v->doc, v->sheet)) text_at(cr, mcad_text("Some views were still being drawn when this was saved."), 10, 26, 0, 11, 0.85, 0, 0);
  text_at(cr, mcad_text(n > 1 ? "Drag: move · Wheel: zoom · Home: fit · Page Up / Page Down: sheets" : "Drag: move · Wheel: zoom · Home: fit"), 10, h - 20, 0, 11, 0.7, 0, 0);
}

static gboolean on_expose(GtkWidget *wd, GdkEventExpose *ev, gpointer p) {
  (void)ev;
  View *v = p;
  int w = wd->allocation.width, h = wd->allocation.height;
  if (w < 2 || h < 2) return TRUE;
  cairo_t *cr = gdk_cairo_create(wd->window);
  if (!v->doc && v->job) {
    cairo_set_source_rgb(cr, 0.95, 0.96, 0.97);
    cairo_paint(cr);
    if (v->ticks > 0) {
      int tw = w - 60 < 520 ? w - 60 : 520, n = v->job->pr.meshes;
      char msg[128];
      if (n > 0) snprintf(msg, sizeof msg, mcad_text("Reading the model… %d parts"), n);
      else snprintf(msg, sizeof msg, "%s", mcad_text("Reading the model…"));
      text_at(cr, v->name ? v->name : "", 30 + (w - 60 - tw) / 2.0, h / 2.0 - 40, 1, 14, 0.9, tw, 1);
      text_at(cr, msg, 30 + (w - 60 - tw) / 2.0, h / 2.0 - 12, 0, 13, 0.85, tw, 1);
    }
  } else if (!v->doc) {
    cairo_set_source_rgb(cr, 0.95, 0.96, 0.97);
    cairo_paint(cr);
    int tw = w - 60 < 520 ? w - 60 : 520;
    text_at(cr, v->name ? v->name : "", 30 + (w - 60 - tw) / 2.0, h / 2.0 - 40, 1, 14, 0.9, tw, 1);
    text_at(cr, mcad_error_text(v->err), 30 + (w - 60 - tw) / 2.0, h / 2.0 - 12, 0, 13, 0.85, tw, 1);
  } else {
    if (!v->fitted) fit(v, w, h);
    if (mcad_kind(v->doc) == MCAD_MESH) draw_mesh(v, cr, w, h);
    else draw_sheet(v, cr, w, h);
  }
  cairo_destroy(cr);
  return TRUE;
}

/* ------------------------------------------------------------ input */

static void zoom_at(View *v, double f, double mx, double my) {
  int w = v->area->allocation.width, h = v->area->allocation.height;
  if (mcad_kind(v->doc) == MCAD_MESH) {
    double X = (mx - w / 2.0 - v->cam.px) / v->cam.zoom, Y = (h / 2.0 + v->cam.py - my) / v->cam.zoom;
    v->cam.zoom *= f;
    v->cam.px = mx - w / 2.0 - X * v->cam.zoom;
    v->cam.py = my - h / 2.0 + Y * v->cam.zoom;
    moving(v);
  } else {
    double nz = v->dz * f;
    if (nz > 400 || nz < 0.01) return;
    double sx = (mx - v->ox) / v->dz, sy = (my - v->oy) / v->dz;
    v->dz = nz;
    v->ox = mx - sx * v->dz;
    v->oy = my - sy * v->dz;
    redraw(v);
  }
}

static void pan(View *v, double dx, double dy) {
  if (mcad_kind(v->doc) == MCAD_MESH) { v->cam.px += dx; v->cam.py += dy; moving(v); }
  else { v->ox += dx; v->oy += dy; redraw(v); }
}

static void turn(View *v, double dyaw, double dpitch) {
  v->cam.yaw += dyaw;
  v->cam.pitch += dpitch;
  if (v->cam.pitch > 1.5707) v->cam.pitch = 1.5707;
  if (v->cam.pitch < -1.5707) v->cam.pitch = -1.5707;
  moving(v);
}

static gboolean on_press(GtkWidget *wd, GdkEventButton *ev, gpointer p) {
  View *v = p;
  gtk_widget_grab_focus(wd);
  if (!v->doc || ev->type != GDK_BUTTON_PRESS) return TRUE;
  if (ev->button == 1 || ev->button == 2 || ev->button == 3) {
    int panning = mcad_kind(v->doc) == MCAD_DRAWING || ev->button != 1 || (ev->state & GDK_SHIFT_MASK);
    v->drag = panning ? 2 : 1;
    v->lx = ev->x; v->ly = ev->y;
  }
  return TRUE;
}

static gboolean on_release(GtkWidget *wd, GdkEventButton *ev, gpointer p) {
  (void)wd; (void)ev;
  View *v = p;
  v->drag = 0;
  return TRUE;
}

static gboolean on_motion(GtkWidget *wd, GdkEventMotion *ev, gpointer p) {
  View *v = p;
  int x, y; GdkModifierType st;
  if (ev->is_hint) gdk_window_get_pointer(wd->window, &x, &y, &st);
  else { x = (int)ev->x; y = (int)ev->y; }
  if (!v->doc || !v->drag) return TRUE;
  double dx = x - v->lx, dy = y - v->ly;
  v->lx = x; v->ly = y;
  if (v->drag == 2) pan(v, dx, dy);
  else turn(v, -dx * 0.008, dy * 0.008);
  return TRUE;
}

static gboolean on_scroll(GtkWidget *wd, GdkEventScroll *ev, gpointer p) {
  (void)wd;
  View *v = p;
  if (!v->doc) return TRUE;
  if (ev->direction == GDK_SCROLL_UP) zoom_at(v, 1.2, ev->x, ev->y);
  else if (ev->direction == GDK_SCROLL_DOWN) zoom_at(v, 1 / 1.2, ev->x, ev->y);
  return TRUE;
}

static gboolean on_key(GtkWidget *wd, GdkEventKey *ev, gpointer p) {
  View *v = p;
  if (!v->doc) return FALSE;
  int w = wd->allocation.width, h = wd->allocation.height, mesh = mcad_kind(v->doc) == MCAD_MESH;
  switch (ev->keyval) {
    case GDK_Home: v->fitted = 0; fit(v, w, h); if (mesh) moving(v); else redraw(v); return TRUE;
    case GDK_plus: case GDK_equal: case GDK_KP_Add: zoom_at(v, 1.25, w / 2.0, h / 2.0); return TRUE;
    case GDK_minus: case GDK_KP_Subtract: zoom_at(v, 1 / 1.25, w / 2.0, h / 2.0); return TRUE;
    case GDK_Page_Up: case GDK_Page_Down:
      if (mesh) return FALSE;
      {
        int n = mcad_sheet_count(v->doc), s = v->sheet + (ev->keyval == GDK_Page_Down ? 1 : -1);
        if (s < 0 || s >= n) return TRUE;
        v->sheet = s; v->fitted = 0; redraw(v);
      }
      return TRUE;
    case GDK_Left: case GDK_Right: case GDK_Up: case GDK_Down: {
      double s = ev->keyval == GDK_Left || ev->keyval == GDK_Up ? -1 : 1;
      if (mesh) { if (ev->keyval == GDK_Left || ev->keyval == GDK_Right) turn(v, s * 0.26, 0); else turn(v, 0, -s * 0.26); }
      else if (ev->keyval == GDK_Left || ev->keyval == GDK_Right) pan(v, -s * 40, 0);
      else pan(v, 0, -s * 40);
      return TRUE;
    }
    default: return FALSE;
  }
}

static gboolean on_size(GtkWidget *wd, GdkEventConfigure *ev, gpointer p) {
  (void)wd; (void)ev;
  View *v = p;
  v->fitted = v->doc && mcad_kind(v->doc) == MCAD_MESH && v->fitted ? v->fitted : 0;
  return FALSE;
}

static void on_destroy(GtkWidget *wd, gpointer p) { (void)wd; view_free(p); }

/* ------------------------------------------------------------ WLX entry points */

EXPORT void *ListLoad(void *parent, char *file, int flags) {
  (void)flags;
  View *v = calloc(1, sizeof *v);
  load(v, file);
  GtkWidget *a = gtk_drawing_area_new();
  v->area = a;
  GTK_WIDGET_SET_FLAGS(a, GTK_CAN_FOCUS);
  gtk_widget_add_events(a, GDK_BUTTON_PRESS_MASK | GDK_BUTTON_RELEASE_MASK | GDK_POINTER_MOTION_MASK | GDK_POINTER_MOTION_HINT_MASK | GDK_SCROLL_MASK | GDK_KEY_PRESS_MASK | GDK_STRUCTURE_MASK);
  g_signal_connect(a, "expose-event", G_CALLBACK(on_expose), v);
  g_signal_connect(a, "button-press-event", G_CALLBACK(on_press), v);
  g_signal_connect(a, "button-release-event", G_CALLBACK(on_release), v);
  g_signal_connect(a, "motion-notify-event", G_CALLBACK(on_motion), v);
  g_signal_connect(a, "scroll-event", G_CALLBACK(on_scroll), v);
  g_signal_connect(a, "key-press-event", G_CALLBACK(on_key), v);
  g_signal_connect(a, "configure-event", G_CALLBACK(on_size), v);
  g_signal_connect(a, "destroy", G_CALLBACK(on_destroy), v);
  g_object_set_data(G_OBJECT(a), "mcad-view", v);
  if (parent) gtk_container_add(GTK_CONTAINER(parent), a);
  gtk_widget_show(a);
  return a;
}

EXPORT int ListLoadNext(void *parent, void *win, char *file, int flags) {
  (void)parent; (void)flags;
  View *v = win ? g_object_get_data(G_OBJECT(win), "mcad-view") : NULL;
  if (!v) return LISTPLUGIN_ERROR;
  load(v, file);
  redraw(v);
  return LISTPLUGIN_OK;
}

EXPORT void ListCloseWindow(void *win) { if (win) gtk_widget_destroy(GTK_WIDGET(win)); }

EXPORT void ListGetDetectString(char *s, int max) {
  snprintf(s, (size_t)max, "EXT=\"MCADPRT\" | EXT=\"MCADASM\" | EXT=\"MCADDRW\" | EXT=\"STEP\" | EXT=\"STP\" | EXT=\"IGES\" | EXT=\"IGS\" | EXT=\"BREP\" | EXT=\"BRP\" | EXT=\"STL\"");
}

EXPORT int ListSendCommand(void *win, int cmd, int param) { (void)win; (void)cmd; (void)param; return LISTPLUGIN_ERROR; }

# Double Commander lister plugin for MöbiusCAD files (Linux, GTK2 build of Double Commander).
#   make            -> mobiuscad.wlx (the plugin) and mcad-render (test tool)
# Needs libgtk2.0-dev librsvg2-dev zlib1g-dev.
CC ?= gcc
CFLAGS ?= -O2 -g0
CFLAGS += -std=gnu11 -Wall -Wextra -Wno-unused-parameter -Wno-deprecated-declarations -fPIC
CORE_PKGS = librsvg-2.0 cairo zlib
WLX_PKGS = gtk+-2.0 $(CORE_PKGS)

all: mobiuscad.wlx mcad-render

mobiuscad.wlx: wlx.c mcadview.c mcadview.h
	$(CC) $(CFLAGS) -shared -fvisibility=hidden -Wl,-z,defs -o $@ wlx.c mcadview.c $$(pkg-config --cflags --libs $(WLX_PKGS)) -lm -ldl
	strip --strip-unneeded $@

mcad-render: render.c mcadview.c mcadview.h
	$(CC) $(CFLAGS) -o $@ render.c mcadview.c $$(pkg-config --cflags --libs $(CORE_PKGS)) -lm -ldl

clean:
	$(RM) mobiuscad.wlx mcad-render

.PHONY: all clean

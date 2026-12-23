#!/bin/bash
# Xvfb + openbox + dbus session + tauri-driver on :4444
pkill -f tauri-driver; pkill -f WebKitWebDriver; pkill -x mobiuscad; sleep 1
pgrep -x Xvfb >/dev/null || (Xvfb :99 -screen 0 1600x1000x24 >/tmp/dt/xvfb.log 2>&1 &)
sleep 1
export DISPLAY=:99
pgrep -x openbox >/dev/null || (openbox >/tmp/dt/openbox.log 2>&1 &)
dbus-run-session -- bash -c 'echo $DBUS_SESSION_BUS_ADDRESS > /tmp/dt/dbus.addr; tauri-driver --port 4444 > /tmp/dt/td.log 2>&1' &
sleep 2; echo up

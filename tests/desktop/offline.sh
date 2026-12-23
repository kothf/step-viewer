#!/bin/bash
# Section F with no network: tauri-driver and the runner inside one network namespace with only lo up.
pkill -f tauri-driver; pkill -f WebKitWebDriver; pkill -x mobiuscad; sleep 1
export DISPLAY=:99
unshare -n bash -c '
  ip link set lo up 2>/dev/null || python3 tests/desktop/loup.py
  dbus-run-session -- bash -c "tauri-driver --port 4444 > /tmp/dt/td-off.log 2>&1 & sleep 2; OFFLINE=1 node tests/desktop/storage.mjs"
'

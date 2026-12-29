#!/bin/bash
# First starts of the installed app: N times (default 10) with a home folder it has never seen (KEEP=1 = one folder for
# all of them). The app writes its settings file as soon as its script runs, so a page that is drawn but dead leaves none.
# 1.1064.0 and 1.1065.0 stood dead in most first starts, while the process kept running and one start could pass.
# Needs a display: `xvfb-run -a tests/desktop/firststart.sh 10`. APP = the program, WAIT = seconds per start (15).
n=${1:-10}; app=${APP:-/usr/bin/mobiuscad}; wait=${WAIT:-15}
[ -x "$app" ] || { echo "no $app"; exit 2; }
root=$(mktemp -d); bad=0
for i in $(seq 1 "$n"); do
  h=$root/$([ -n "$KEEP" ] && echo home || echo "$i"); mkdir -p "$h"
  s=$h/.config/tech.aerocat.mobiuscad/settings.json; rm -f "$s"
  env -u XDG_CONFIG_HOME -u XDG_DATA_HOME -u XDG_CACHE_HOME -u MC_CONFIG_DIR HOME="$h" S="$s" A="$app" W="$wait" dbus-run-session -- bash -c '
    "$A" >"$HOME/log" 2>&1 & p=$!
    for t in $(seq 1 $((W * 5))); do sleep 0.2; [ -s "$S" ] && break; done
    [ -s "$S" ]; ok=$?
    [ -n "$SHOT" ] && { sleep 3; import -window root "$SHOT"; }
    kill $p; wait $p; exit $ok' >/dev/null 2>&1
  if [ $? = 0 ]; then echo "start $i: runs"; else echo "start $i: dead after $wait s"; bad=$((bad + 1)); fi
done
sleep 0.5; rm -rf "$root" 2>/dev/null
echo "$((n - bad)) of $n starts ran"
[ $bad = 0 ]

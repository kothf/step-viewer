#!/bin/sh
# Every rule of the bugs list on every part command, in three parts side by side. HT_URL, HT_OUT as for the other runners.
cd "$(dirname "$0")/../.." && O="${HT_OUT:-/tmp/samefaults}" && mkdir -p "$O"
for i in 0 1 2; do HT_OUT="$O" PART=$i/3 node tests/human/samefaults.mjs > "$O/run$i.log" 2>&1 & done; wait
grep -h "^FAIL\|^ERROR\|Error:" "$O"/run?.log | sort -V
grep -h "runs, page errors" "$O"/run?.log

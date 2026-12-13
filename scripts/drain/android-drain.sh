#!/bin/sh
# NOT RUN. Written for the PLAN §12.5 drain test; no physical phone was available (see
# docs/POWER-RESULTS.md). Emulators have no real battery, so a run on one measures nothing.
#
# Plays an hour of 5-minute Sprints on a USB or wireless-debugging Android phone using only
# `adb shell input` and `uiautomator dump`. Each problem is skipped at a steady pace (a skip costs
# nothing, §2.1), so the screen, timer and keypad redraw like real play without needing to solve.
#
# Rig first (by hand, §12.5 steps 1 and 2): release or preview build installed, airplane mode on,
# Bluetooth, auto-brightness and Battery Saver off, fixed brightness recorded, 40-80% battery,
# unplugged (use wireless debugging), the child's home screen showing a saved 5-minute Sprint card.
#
# Usage: scripts/drain/android-drain.sh [serial] [minutes=60] [skip_interval_s=3]
set -eu

SERIAL="${1:-}"
MINUTES="${2:-60}"
INTERVAL="${3:-3}"
OUT="${DRAIN_OUT:-./drain-$(date +%Y%m%d-%H%M%S)}"
ADB="adb"
[ -n "$SERIAL" ] && ADB="adb -s $SERIAL"
mkdir -p "$OUT"

# Prints "x y" for the centre of the first node whose resource-id contains $1, or nothing.
find_node() {
  $ADB shell uiautomator dump /sdcard/drain-ui.xml >/dev/null 2>&1 || return 0
  $ADB exec-out cat /sdcard/drain-ui.xml 2>/dev/null | tr '>' '\n' |
    grep "resource-id=\"[^\"]*$1" | head -n 1 |
    sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' |
    awk '{ printf "%d %d\n", ($1 + $3) / 2, ($2 + $4) / 2 }'
}

tap_id() {
  xy="$(find_node "$1")"
  [ -n "$xy" ] || return 1
  $ADB shell input tap $xy
}

snapshot() {
  {
    echo "== $1 $(date -u +%FT%TZ)"
    $ADB shell dumpsys battery
  } >>"$OUT/battery.txt"
}

$ADB shell dumpsys batterystats --reset >/dev/null
snapshot start
END=$(( $(date +%s) + MINUTES * 60 ))
GAMES=0
while [ "$(date +%s)" -lt "$END" ]; do
  # Start the first card on the child's home screen.
  tap_id "child-card-" || tap_id "child-play-again" || { echo "no card on screen; stopping" >&2; break; }
  GAMES=$((GAMES + 1))
  sleep 5 # the 3-2-1
  GAME_END=$(( $(date +%s) + 5 * 60 + 10 ))
  while [ "$(date +%s)" -lt "$GAME_END" ]; do
    if find_node "results-title" | grep -q .; then break; fi
    tap_id "skip-button" || true
    sleep "$INTERVAL"
  done
  tap_id "results-done" || true
  sleep 2
done
snapshot end
$ADB shell dumpsys batterystats >"$OUT/batterystats.txt"
echo "games=$GAMES minutes=$MINUTES interval=${INTERVAL}s output=$OUT"

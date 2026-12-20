#!/bin/bash
# Runs one Blender job at a time across all agents (a mkdir lock), then rests
# 8 s so the Mac never runs Blender back to back. Usage: run_blender.sh script.py [env...]
LOCK=/private/tmp/claude-501/s/511598467265/scratchpad/blender/.blender.lock
until mkdir "$LOCK" 2>/dev/null; do sleep 4; done
trap 'rmdir "$LOCK"; ' EXIT
cd "$(dirname "$0")"
"$HOME/Applications/Blender.app/Contents/MacOS/Blender" -b -P "$@" 2>&1
sleep 8

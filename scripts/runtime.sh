#!/usr/bin/env bash
set -euo pipefail
if [ -n "${PI_ROAM_DIR:-}" ] && [ -d "$PI_ROAM_DIR" ]; then
	echo "$PI_ROAM_DIR"
	exit 0
fi
node_global="$(npm root -g)/@earendil-works/pi-roam"
if [ -d "$node_global" ]; then
	echo "$node_global"
	exit 0
fi
base="${PI_RUNTIME_ROOT:-$HOME/Library/Application Support/Pi/runtime}"
newest=$(ls -td "$base"/*/ 2>/dev/null | head -1 || true)
if [ -n "$newest" ] && [ -d "${newest%/}/pi-roam" ]; then
	echo "${newest%/}/pi-roam"
	exit 0
fi
echo "no Pi Roam runtime found" >&2
exit 1

#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
roam="$("$root/scripts/runtime.sh")"
rt="$roam/node_modules"
mkdir -p "$root/node_modules"
cd "$root/node_modules"
mkdir -p "@earendil-works"
rm -rf "@earendil-works/pi-roam"
cp -R "$roam" "@earendil-works/pi-roam"
for entry in "$rt"/*; do
	name=$(basename "$entry")
	if [[ $name == @* ]]; then
		mkdir -p "$name"
		for scoped in "$entry"/*; do
			sub=$(basename "$scoped")
			if [ "$name/$sub" = "@earendil-works/pi-roam" ]; then continue; fi
			[ -e "$name/$sub" ] || ln -s "$scoped" "$name/$sub"
		done
	else
		[ -e "$name" ] || ln -s "$entry" "$name"
	fi
done
mkdir -p .bin
ln -sf ../@earendil-works/pi-roam/dist/pi-roam.js .bin/pi-roam
echo "linked $roam"

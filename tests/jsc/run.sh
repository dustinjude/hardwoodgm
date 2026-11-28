#!/bin/sh
# Checks the game with nothing installed: the real app.js and feature files run headless in JavaScriptCore, the engine
# Safari uses, which every Mac has. Run from anywhere:
#   tests/jsc/run.sh                     every check (a few minutes)
#   tests/jsc/run.sh seasons n=5 start=1990 seed=42
#   tests/jsc/run.sh quota | autoswitch | old
# Each check ends with "ERRORS []" like the browser tests. It cannot check layout or taps: that stays with the
# Puppeteer tests. Without jsc (Linux), it runs the same files with Node: JSC=node or nothing to do.
cd "$(dirname "$0")/../.." || exit 2
ROOT=$(pwd)
JSC=${JSC:-/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc}
TMP=$(mktemp -d "${TMPDIR:-/tmp}/hgjsc.XXXXXX") || exit 2
trap 'rm -rf "$TMP"' EXIT
check() {
	name=$1; shift
	if [ -x "$JSC" ]; then "$JSC" tests/jsc/prelude.js "tests/jsc/$name.js" -- "root=$ROOT" "$@"
	else node tests/jsc/node-jsc.mjs tests/jsc/prelude.js "tests/jsc/$name.js" -- "root=$ROOT" "$@"; fi
}
oldsaves() {
	for v in old/v20 old/v21; do
		echo "== old save from $v"
		check old "game=$v" make=1 > "$TMP/make.txt"
		grep '^SAVE ' "$TMP/make.txt" | cut -c6- > "$TMP/old.json"
		if [ ! -s "$TMP/old.json" ]; then echo "ERRORS [\"$v made no save\"]"; tail -3 "$TMP/make.txt"; continue; fi
		check old "file=$TMP/old.json"
	done
}
fails=0
run() { echo "== $*"; out=$("$@" 2>&1); echo "$out"; echo "$out" | grep -q '^ERRORS \[\]$' || fails=$((fails + 1)); }
case "$1" in
	"") run check seasons; run check quota; run check autoswitch; run oldsaves ;;
	old) run oldsaves ;;
	*) run check "$@" ;;
esac
[ "$fails" -eq 0 ] && echo "all passed" || echo "$fails failed"
[ "$fails" -eq 0 ]

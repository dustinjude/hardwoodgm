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
# One older version: make a save with it, then load that save here. Each version is its own check, so one that fails
# is never hidden by the other one passing.
oldsave() {
	check old "game=$1" make=1 > "$TMP/make.txt"
	grep '^SAVE ' "$TMP/make.txt" | cut -c6- > "$TMP/old.json"
	if [ ! -s "$TMP/old.json" ]; then echo "ERRORS [\"$1 made no save\"]"; tail -3 "$TMP/make.txt" | sed 's/^ERRORS /the make step said: ERRORS /'; return 1; fi
	check old "file=$TMP/old.json"
}
fails=0
# A check passes only when it prints "ERRORS []" and no other ERRORS line.
run() {
	echo "== $*"; out=$("$@" 2>&1); echo "$out"
	if ! echo "$out" | grep -q '^ERRORS \[\]$' || echo "$out" | grep '^ERRORS ' | grep -qv '^ERRORS \[\]$'; then fails=$((fails + 1)); fi
}
case "$1" in
	"") run check seasons; run check quota; run check autoswitch; run oldsave old/v20; run oldsave old/v21 ;;
	old) run oldsave old/v20; run oldsave old/v21 ;;
	*) run check "$@" ;;
esac
[ "$fails" -eq 0 ] && echo "all passed" || echo "$fails failed"
[ "$fails" -eq 0 ]

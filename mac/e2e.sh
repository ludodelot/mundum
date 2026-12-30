#!/bin/bash
# Builds the app and drives it against real files. Leaves the installed app and its preferences alone.
set -euo pipefail
cd "$(dirname "$0")/.."
id=io.github.ludodelot.mundum.e2e
t=$(mktemp -d)
clean() { defaults delete "$id" 2>/dev/null || true; rm -rf "$HOME/Library/WebKit/$id" "$HOME/Library/Caches/$id"; }
trap 'rm -rf "$t"; clean' EXIT
clean
# After a crash macOS asks whether to reopen the windows, and the test would wait for an answer
defaults write "$id" ApplePersistenceIgnoreState -bool YES
swiftc -D E2E -swift-version 5 -o "$t/Mundum" mac/Mundum.swift & compiler=$!
./mac/build.sh
wait $compiler
app="$t/E2E.app"
cp -R mac/build/Mundum.app "$app"
mv "$t/Mundum" "$app/Contents/MacOS/Mundum"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier $id" -c 'Delete :CFBundleDocumentTypes' "$app/Contents/Info.plist"
codesign --force --sign - "$app" 2>/dev/null
d="$t/docs"
mkdir -p "$d/img" "$d/Sub folder"
cp icons/mundum-192.png "$d/img/logo.png"
printf '\xef\xbb\xbf# Real file\r\n\r\n- [ ] Bread\r\n* [x] Done\r\n\r\n![Logo](img/logo.png)\r\n' > "$d/Real.md"
printf '# Other note\n' > "$d/Sub folder/Other note.md"
run() { script=$1; shift; E2E_DIR="$d" E2E_SCRIPT="$PWD/mac/$script" E2E_SHOT="${E2E_SHOT:-}" E2E_PDF="$t/out.pdf" perl -e 'alarm 180; exec @ARGV' "$app/Contents/MacOS/Mundum" "$@" 2> >(grep -v sandbox_extension >&2); }
run e2e.js "$d/Real.md" "$d"
[ "$(head -c 4 "$t/out.pdf")" = "%PDF" ] && echo "ok   prints to PDF"
run e2e-restart.js

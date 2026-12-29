#!/bin/bash
# Prueba la app real con archivos reales. No toca la app instalada ni sus preferencias.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d mac/build/Mundum.app ] || ./mac/construir.sh
t=$(mktemp -d); trap 'rm -rf "$t"; defaults delete io.github.ludodelot.mundum.e2e 2>/dev/null || true' EXIT
app="$t/E2E.app"
cp -R mac/build/Mundum.app "$app"
swiftc -D E2E -swift-version 5 -o "$app/Contents/MacOS/Mundum" mac/Mundum.swift
/usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier io.github.ludodelot.mundum.e2e' -c 'Delete :CFBundleDocumentTypes' "$app/Contents/Info.plist"
codesign --force --sign - "$app" 2>/dev/null
d="$t/docs"; mkdir -p "$d/img" "$d/Sub carpeta"
cp iconos/mundum-192.png "$d/img/logo.png"
printf '\xef\xbb\xbf# Prueba real\r\n\r\n- [ ] Pan\r\n* [x] Hecho\r\n\r\n![Logo](img/logo.png)\r\n' > "$d/Real.md"
printf '# Otra nota\n' > "$d/Sub carpeta/Otra nota.md"
E2E_DIR="$d" E2E_SCRIPT="$PWD/mac/e2e.js" E2E_SHOT="${E2E_SHOT:-}" E2E_PDF="$t/salida.pdf" perl -e 'alarm 60; exec @ARGV' "$app/Contents/MacOS/Mundum" "$d/Real.md" "$d"
[ "$(head -c 4 "$t/salida.pdf")" = "%PDF" ] && echo "ok   imprime a PDF"
[ -z "${E2E_KEEP_PDF:-}" ] || cp "$t/salida.pdf" "$E2E_KEEP_PDF"

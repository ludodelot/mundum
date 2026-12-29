#!/bin/bash
# Builds Mundum.app. With --install, copies it to Applications and registers it for "Open With".
# Needs only Apple's command line tools: xcode-select --install
set -euo pipefail
cd "$(dirname "$0")/.."
app="mac/build/Mundum.app"
version=$(sed -nE 's/.*"version": "([^"]+)".*/\1/p' package.json)
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/web"
swiftc -O -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -o "$app/Contents/MacOS/Mundum" mac/Mundum.swift
sed "s/VERSION/$version/" mac/Info.plist > "$app/Contents/Info.plist"
cp mac/Mundum.icns "$app/Contents/Resources/"
cp mac/mundum "$app/Contents/Resources/"
cp -R index.html src vendor fonts icons LICENSE "$app/Contents/Resources/web/"
codesign --force --sign - "$app"
echo "Built $app"
if [ "${1:-}" = "--install" ]; then
  if pgrep -xq Mundum; then echo "Mundum is open. Quit it and run this again." >&2; exit 1; fi
  target="/Applications/Mundum.app"
  rm -rf "$target"
  cp -R "$app" "$target"
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$target"
  echo "Installed in $target"
  for bin in /opt/homebrew/bin /usr/local/bin; do
    if [ -w "$bin" ] && { [ ! -e "$bin/mundum" ] || [ "$(readlink "$bin/mundum")" = "$target/Contents/Resources/mundum" ]; }; then
      ln -sf "$target/Contents/Resources/mundum" "$bin/mundum"
      echo "Added the mundum command"
      break
    fi
  done
fi

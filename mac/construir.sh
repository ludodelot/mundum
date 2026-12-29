#!/bin/bash
# Construye Mundum.app. Con --instalar, la copia a Aplicaciones y la registra para «Abrir con».
# Solo necesita las herramientas de línea de comandos de Xcode: xcode-select --install
set -euo pipefail
cd "$(dirname "$0")/.."
app="mac/build/Mundum.app"
version=$(sed -nE 's/.*"version": "([^"]+)".*/\1/p' package.json)
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/web"
swiftc -O -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -o "$app/Contents/MacOS/Mundum" mac/Mundum.swift
sed "s/VERSION/$version/" mac/Info.plist > "$app/Contents/Info.plist"
cp mac/Mundum.icns "$app/Contents/Resources/"
cp -R index.html app.js nucleo.js estilo.css vendor fuentes iconos LICENSE "$app/Contents/Resources/web/"
codesign --force --sign - "$app"
echo "Lista: $app"
if [ "${1:-}" = "--instalar" ]; then
  destino="/Applications/Mundum.app"
  rm -rf "$destino"
  cp -R "$app" "$destino"
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$destino"
  echo "Instalada en $destino"
fi

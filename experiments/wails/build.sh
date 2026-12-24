#!/bin/sh
set -eu
out="$PWD/release/wails"
mkdir -p "$out"
if [ -d "$out/sdk/usr" ]; then
  export PKG_CONFIG_PATH="$out/sdk/usr/lib/$(gcc -print-multiarch)/pkgconfig:$out/sdk/usr/share/pkgconfig:${PKG_CONFIG_PATH:-}"
fi
pkg-config --exists --print-errors gtk+-3.0 webkit2gtk-4.1
name=githome
if [ "${1:-}" = dev ]; then
  name=githome-dev
  # Go requires at least one file in the embedded directory, even when Vite serves the page.
  mkdir -p experiments/wails/dist
  touch experiments/wails/dist/index.html
else
  pnpm exec tsc --noEmit
  WEB_ONLY=1 pnpm exec vite build --outDir experiments/wails/dist
fi
cd experiments/wails
go build -tags production,webkit2_41 -trimpath -ldflags="-s -w" -o "$out/$name" .

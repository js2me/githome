#!/bin/sh
set -eu
node scripts/native/fixtures.mjs
out="$PWD/release/native"
export CARGO_TARGET_DIR="$out/target"
if [ -d "$out/sdk/usr" ]; then
  export LIBRARY_PATH="$out/sdk/usr/lib/$(gcc -print-multiarch):${LIBRARY_PATH:-}"
  export PKG_CONFIG_PATH="$out/sdk/usr/lib/$(gcc -print-multiarch)/pkgconfig:${PKG_CONFIG_PATH:-}"
fi
(cd experiments/gio && go build -tags 'novulkan' -ldflags='-s -w' -o "$out/gio" .)
(cd experiments/gpui && cargo build --locked --release -j 8)
cp "$CARGO_TARGET_DIR/release/review-gpui" "$out/gpui"

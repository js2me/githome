#!/bin/sh
set -eu
out="$PWD/release/latency"
export REVIEW_RENDERER="${1:-after}" REVIEW_FILES="${2:-255}"
case "$REVIEW_RENDERER" in
  before) export REVIEW_BUNDLE="${BEFORE:-$out/v125}" ;;
  after) export REVIEW_BUNDLE="${AFTER:-$out/timing}" ;;
  search) export REVIEW_BUNDLE="${SEARCH:-$out/search}" ;;
  *) echo 'Выберите before, after или search' >&2; exit 2 ;;
esac
case "$REVIEW_FILES" in
  30|255|3000) ;;
  *) echo 'Выберите 30, 255 или 3000 файлов' >&2; exit 2 ;;
esac
if [ ! -f "$REVIEW_BUNDLE/index.html" ]; then
  echo "Нет сборки в $REVIEW_BUNDLE. См. docs/review-latency.md" >&2
  exit 1
fi

electron=$(node -p "require('electron')")
mkdir -p "$out"
profile=$(mktemp -d "$out/session.XXXXXXXX")
trap 'rm -rf -- "$profile"' EXIT
export HOME="$profile" XDG_CONFIG_HOME="$profile/config" XDG_DATA_HOME="$profile/data" XDG_CACHE_HOME="$profile/cache"
"$electron" --user-data-dir="$profile" --ozone-platform=x11 scripts/latency/demo/main.cjs

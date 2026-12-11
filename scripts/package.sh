#!/usr/bin/env bash
# Usage: bash scripts/package.sh [chrome|firefox|all]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="$ROOT/dist"
TARGET="${1:-all}"

rm -rf "$DIST"
mkdir -p "$DIST/chrome" "$DIST/firefox"

# Files/dirs never shipped to the store
EXCLUDES=(
  --exclude=.git
  --exclude=.github
  --exclude=dist
  --exclude=scripts
  --exclude=node_modules
  --exclude=.gitignore
  --exclude=tests
  --exclude="*.md"
  --exclude="*.zip"
  --exclude=web-ext-artifacts
)

if [[ "$TARGET" == "chrome" || "$TARGET" == "all" ]]; then
  rsync -a "$ROOT/" "$DIST/chrome/" "${EXCLUDES[@]}" \
    --exclude=manifest-firefox.json
  ( cd "$DIST/chrome" && zip -rq "$DIST/chrome-extension.zip" . )
  echo "Built dist/chrome-extension.zip"
fi

if [[ "$TARGET" == "firefox" || "$TARGET" == "all" ]]; then
  rsync -a "$ROOT/" "$DIST/firefox/" "${EXCLUDES[@]}" \
    --exclude=manifest.json
  mv "$DIST/firefox/manifest-firefox.json" "$DIST/firefox/manifest.json"
  ( cd "$DIST/firefox" && zip -rq "$DIST/firefox-extension.zip" . )
  echo "Built dist/firefox-extension.zip"
fi

# Clean up staging dirs, keep only the zips
find "$DIST" -mindepth 1 -maxdepth 1 -type d -exec rm -rf {} +

#!/usr/bin/env bash
# Fetches the WebAssembly utilities behind the /try terminal.
#
#   coreutils.wasm  uutils multicall binary (~60 utilities), from a tagged release
#   grep.wasm       uutils/grep
#   sed.wasm        uutils/sed
#
# uutils only publishes wasm release artifacts for coreutils; grep and sed are
# taken from the builds behind the official playground at uutils.org/playground.
# All are MIT licensed. https://github.com/uutils
set -euo pipefail

COREUTILS_VERSION="${COREUTILS_VERSION:-0.11.0}"
TARGET="static/vendor"
cd "$(dirname "$0")/.."
mkdir -p "$TARGET"

fetch() {
  local name="$1" url="$2"
  if [ -f "$TARGET/$name" ] && [ "${FORCE:-0}" != "1" ]; then
    echo "  $name already present"
    return
  fi
  curl -fsSL --retry 3 --retry-delay 2 -o "$TARGET/$name.tmp" "$url"
  mv "$TARGET/$name.tmp" "$TARGET/$name"
  echo "  $name ($(du -h "$TARGET/$name" | cut -f1))"
}

echo "Fetching shell tools into ${TARGET}/"

if [ -f "$TARGET/coreutils.wasm" ] && [ "${FORCE:-0}" != "1" ]; then
  echo "  coreutils.wasm already present"
else
  NAME="coreutils-${COREUTILS_VERSION}-wasm32-wasip1"
  TMPDIR="$(mktemp -d)"
  trap 'rm -rf "$TMPDIR"' EXIT
  curl -fsSL --retry 3 --retry-delay 2 -o "$TMPDIR/c.tar.gz" \
    "https://github.com/uutils/coreutils/releases/download/${COREUTILS_VERSION}/${NAME}.tar.gz"
  tar -xzf "$TMPDIR/c.tar.gz" -C "$TMPDIR"
  if [ ! -f "$TMPDIR/$NAME/coreutils.wasm" ]; then
    echo "Error: archive did not contain coreutils.wasm" >&2
    exit 1
  fi
  mv "$TMPDIR/$NAME/coreutils.wasm" "$TARGET/coreutils.wasm"
  cp "$TMPDIR/$NAME/LICENSE" "$TARGET/uutils.LICENSE" 2>/dev/null || true
  echo "  coreutils.wasm ($(du -h "$TARGET/coreutils.wasm" | cut -f1))"
fi

fetch grep.wasm "https://uutils.org/wasm/grep.wasm"
fetch sed.wasm  "https://uutils.org/wasm/sed.wasm"

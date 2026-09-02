#!/usr/bin/env bash
# Pulls the latest Doxygen-generated C++ API docs from peterspackman/occ
# (gh-pages branch) and drops them into static/api/cpp/ so they ship as
# part of the getocc build.
set -euo pipefail

REPO="${OCC_DOCS_REPO:-peterspackman/occ}"
BRANCH="${OCC_DOCS_BRANCH:-gh-pages}"
TARGET="static/api/cpp"

cd "$(dirname "$0")/.."

TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

URL="https://codeload.github.com/${REPO}/tar.gz/${BRANCH}"
echo "Fetching ${REPO}@${BRANCH} -> ${TARGET}/"

curl -fsSL --retry 3 --retry-delay 2 -o "$TMPDIR/docs.tar.gz" "$URL"
tar -xzf "$TMPDIR/docs.tar.gz" -C "$TMPDIR"

EXTRACTED="$(find "$TMPDIR" -maxdepth 1 -type d -name 'occ-*' -print -quit)"
if [ -z "$EXTRACTED" ] || [ ! -f "$EXTRACTED/index.html" ]; then
  echo "Error: extracted archive does not contain index.html" >&2
  exit 1
fi

mkdir -p "$(dirname "$TARGET")"
rm -rf "$TARGET"
mv "$EXTRACTED" "$TARGET"

# Drop the .nojekyll marker — Docusaurus serves static/ verbatim, no jekyll involved.
rm -f "$TARGET/.nojekyll"

FILE_COUNT=$(find "$TARGET" -type f | wc -l | tr -d ' ')
echo "Synced ${FILE_COUNT} files to ${TARGET}/"

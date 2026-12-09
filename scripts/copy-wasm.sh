#!/usr/bin/env bash
# Copies occjs's build into static/dist, gzipping the WebAssembly binaries.
#
# Cloudflare Workers serves no single asset over 25 MiB, and occ.wasm is 25.1 MiB
# (occjs.wasm just under). Gzipped they are about 8 MB; static/wasm-gz.js inflates
# them in the browser. What the reader downloads barely changes, since the files
# were compressed on the wire anyway.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p static/dist
cp -R node_modules/@peterspackman/occjs/dist/. static/dist/
for wasm in static/dist/*.wasm; do
  gzip -9 -f "$wasm" # writes $wasm.gz and removes $wasm
done

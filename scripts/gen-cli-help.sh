#!/usr/bin/env bash
# Regenerate docs/cli/_help/*.md from `occ <subcommand> --help`.
#
# Needs a native occ binary: the occjs wasm CLI has no `lua` subcommand.
# Point OCC at it, or have `occ` on PATH:
#
#   OCC=~/git/occ/build/bin/occ bun run gen:cli-help
#
# The output is committed, so the site build doesn't need occ installed.
set -euo pipefail

OCC="${OCC:-occ}"
command -v "$OCC" >/dev/null || { echo "occ binary not found: $OCC (set OCC=...)" >&2; exit 1; }

out_dir="$(cd "$(dirname "$0")/.." && pwd)/docs/cli/_help"
mkdir -p "$out_dir"
rm -f "$out_dir"/*.md

version="$("$OCC" --version | head -n1)"
occ_path="$(command -v "$OCC")"

# CLI11 prints the full binary path in the usage line; show plain `occ`.
write_help() {
  local name="$1"; shift
  {
    echo '```text'
    "$OCC" "$@" --help | sed "s#${occ_path}#occ#g"
    echo '```'
    echo
    echo "<small>From \`${version}\`.</small>"
  } > "$out_dir/$name.md"
}

write_help occ

# Subcommand names: first word of each line under "Subcommands:".
# "dma, population" is an alias pair, so strip the trailing comma.
subcommands="$("$OCC" --help | awk '/^Subcommands:/{on=1; next} on && NF {print $1}' | tr -d ',')"

for cmd in $subcommands; do
  write_help "$cmd" "$cmd"
done

echo "Wrote $(ls "$out_dir" | wc -l | tr -d ' ') files to $out_dir from ${version}"

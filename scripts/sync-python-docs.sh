#!/usr/bin/env bash
# Generates Python API docs for the latest published occpy package and
# drops them into static/api/python/ so they ship with the getocc build.
set -euo pipefail

cd "$(dirname "$0")/.."
TARGET="static/api/python"

# Cloudflare's build image doesn't have uv preinstalled.
if ! command -v uv >/dev/null 2>&1; then
  echo "Installing uv..."
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="$HOME/.local/bin:$PATH"
fi

mkdir -p "$(dirname "$TARGET")"
rm -rf "$TARGET"

# pdoc trips over nanobind's .pyi stub (it emits 'None = 0' which isn't
# valid Python) and, by default, parks all bound classes on a private
# /occpy/_occpy.html submodule page. Strip the stub and re-home every
# public symbol onto the top-level 'occpy' module so pdoc renders the
# full API surface on a single discoverable page.
uv run --with occpy --with pdoc --no-project python - "$TARGET" <<'PY'
import pathlib, sys
import occpy
import occpy._occpy as inner
import pdoc

for stub in pathlib.Path(occpy.__file__).parent.glob("*.pyi"):
    stub.unlink()

public = [n for n in dir(inner) if not n.startswith('_')]
for name in public:
    obj = getattr(inner, name)
    try:
        obj.__module__ = 'occpy'
    except (AttributeError, TypeError):
        pass
occpy.__all__ = sorted(public)

pdoc.pdoc("occpy", output_directory=pathlib.Path(sys.argv[1]))
PY

FILE_COUNT=$(find "$TARGET" -type f | wc -l | tr -d ' ')
echo "Synced ${FILE_COUNT} files to ${TARGET}/"

#!/usr/bin/env bash
# Builds the site into dist/: the start page from public/, and the docs from
# the two code repositories. They are next to this one, or in KIGUMI_DIR and
# KIGUMI_PLUGINS_DIR.
set -euo pipefail
cd "$(dirname "$0")/.."
kigumi=$(realpath "${KIGUMI_DIR:-../kigumi}")
plugins=$(realpath "${KIGUMI_PLUGINS_DIR:-../kigumi-plugins}")

if ! cmp -s docs/requirements.txt .venv/requirements.txt; then
  python3 -m venv --clear .venv
  .venv/bin/pip install --quiet --disable-pip-version-check -r docs/requirements.txt
  cp docs/requirements.txt .venv/
fi
rm -rf build
# Emptied, not removed: npm start watches the folder itself.
mkdir -p dist
find dist -mindepth 1 -delete
.venv/bin/python tools/docs.py "$kigumi" "$plugins"
cp public/favicon.svg build/docs/assets/logo.svg
cp -r docs/theme build/
(cd build && NO_COLOR=1 ../.venv/bin/zensical build)
cp -r public/. dist
cp -r build/site dist/docs

# Diagrams load a library, from this site and not from another.
cp node_modules/mermaid/dist/mermaid.min.js dist/docs/assets/
bundle=(dist/docs/assets/javascripts/bundle.*.js)
sed -i -E 's#https://unpkg\.com/mermaid@[0-9.]+/dist/mermaid\.min\.js#/docs/assets/mermaid.min.js#' "${bundle[@]}"
# Boxes as wide as their text: the docs break lines themselves.
sed -i 's#sequence:{actorFontSize#flowchart:{wrappingWidth:280},&#' "${bundle[@]}"
grep -q 'wrappingWidth:280' "${bundle[@]}" || { echo "build: how the docs set up Mermaid has changed" >&2; exit 1; }
grep -q '/docs/assets/mermaid.min.js' "${bundle[@]}" || { echo "build: where the docs load Mermaid from has changed" >&2; exit 1; }
echo "build: ok, in dist/"

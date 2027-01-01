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
# So do the API pages: the viewer is the portal's, from its plugin.
cp "$plugins/api-docs/web/scalar/standalone.js" dist/docs/assets/scalar.js
bundle=(dist/docs/assets/javascripts/bundle.*.js)
sed -i -E 's#https://unpkg\.com/mermaid@[0-9.]+/dist/mermaid\.min\.js#/docs/assets/mermaid.min.js#' "${bundle[@]}"
# Boxes as wide as their text: the docs break lines themselves.
sed -i 's#sequence:{actorFontSize#flowchart:{wrappingWidth:280},&#' "${bundle[@]}"
grep -q 'wrappingWidth:280' "${bundle[@]}" || { echo "build: how the docs set up Mermaid has changed" >&2; exit 1; }
grep -q '/docs/assets/mermaid.min.js' "${bundle[@]}" || { echo "build: where the docs load Mermaid from has changed" >&2; exit 1; }
# The search marks what it found with a background, as the pages do, and not
# with lines under it. Its styles are in the script, out of a stylesheet's reach.
sed -i 's|\.i mark{background:#0000;color:var(--color-highlight)}\.i mark u{text-decoration:underline 1\.5px}|.i mark{background:var(--md-typeset-mark-color);color:rgb(var(--color-foreground));border-radius:2px}.i mark u{text-decoration:none}|' "${bundle[@]}"
grep -qF '.i mark{background:var(--md-typeset-mark-color)' "${bundle[@]}" || { echo "build: how the docs' search marks what it found has changed" >&2; exit 1; }
# The search stays open when a result goes to another tab, to open more of them.
sed -i -E 's#onClick:(\w+)=>\{(\w+\(\)),(!\1\.button&&!\1\.metaKey&&!\1\.ctrlKey&&!\1\.shiftKey&&!\1\.altKey&&\()#onClick:\1=>{\3\2,#' "${bundle[@]}"
grep -qE '\.altKey&&\(\w+\(\),\w+\.preventDefault\(\)' "${bundle[@]}" || { echo "build: how the docs' search opens a result has changed" >&2; exit 1; }
echo "build: ok, in dist/"

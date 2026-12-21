#!/usr/bin/env bash
# Interface = exactly what web build produces, minus sw.js. Web source untouched.
set -euo pipefail; cd "$(dirname "$0")/.."
DST="$PWD/sur/dist/interface"; rm -rf "$DST"; mkdir -p "$DST"
npm install --no-save --package-lock=false --ignore-scripts purejsimage@0.18.0 esbuild@0.25.12
./node_modules/.bin/esbuild jpeg-engine.src.mjs --bundle --format=esm --platform=browser --target=es2022 --outfile=jpeg-engine.mjs --legal-comments=inline
cp index.html app.js codec.mjs jpeg-engine.mjs manifest.webmanifest icon.svg "$DST/"
cp node_modules/purejsimage/LICENSE "$DST/LICENSE-purejsimage.txt"
test -f "$DST/index.html"; test ! -e "$DST/sw.js"
echo "interface files: $(find "$DST" -type f | wc -l) bytes: $(du -sb "$DST" | cut -f1)"

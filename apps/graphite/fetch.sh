#!/bin/sh
set -eu

origin="https://editor.graphite.art"
dest="${1:-/dist}"
agent="Mozilla/5.0 CommonAuth"

mkdir -p "$dest/assets" "$dest/demo-artwork"

download() {
  url="$1"
  out="$2"
  mkdir -p "$(dirname "$out")"
  curl -fsSL -A "$agent" "$url" -o "$out"
}

# Prefer the official zip for a separate host when the release still publishes it.
if curl -fsSL -A "$agent" -o /tmp/graphite-self-hosted-build.zip \
  "https://github.com/GraphiteEditor/Graphite/releases/download/latest-stable/graphite-self-hosted-build.zip"; then
  unzip -q /tmp/graphite-self-hosted-build.zip -d /tmp/graphite-zip
  folder="$(find /tmp/graphite-zip -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  if [ -n "$folder" ] && [ -f "$folder/index.html" ]; then
    cp -R "$folder"/. "$dest"/
  fi
fi

if [ ! -f "$dest/index.html" ]; then
  download "$origin/" "$dest/index.html"
  download "$origin/service-worker.js" "$dest/service-worker.js"
  # The service worker lists the official static files.
  urls="$(grep -o '"url":"[^"]*"' "$dest/service-worker.js" | sed 's/"url":"//;s/"$//')"
  echo "$urls" > /tmp/graphite-urls
  while IFS= read -r path; do
    [ -n "$path" ] || continue
    [ "$path" = "/index.html" ] && continue
    download "$origin$path" "$dest$path"
  done < /tmp/graphite-urls
fi

if [ ! -f "$dest/index.html" ] || [ ! -f "$dest/service-worker.js" ]; then
  echo "Graphite static files were not downloaded" >&2
  exit 1
fi

wasm="$(find "$dest/assets" -name 'graphite_wasm_wrapper_bg*.wasm' | head -n 1)"
if [ -z "$wasm" ] || [ ! -s "$wasm" ]; then
  echo "Graphite Wasm file is missing" >&2
  exit 1
fi

# The hosted editor injects analytics. The official zip for a separate host leaves that tag empty.
sed -i 's|<script defer data-domain="editor.graphite.art"[^>]*></script>||' "$dest/index.html"

download "https://raw.githubusercontent.com/GraphiteEditor/Graphite/master/LICENSE-MIT" "$dest/LICENSE-MIT"
download "https://raw.githubusercontent.com/GraphiteEditor/Graphite/master/LICENSE-APACHE" "$dest/LICENSE-APACHE"

echo "Graphite static files are ready"

#!/bin/sh
set -eu

version="0.5.4"
bindir="${1:-/opt/mdbook}"
book="${2:-/book}"
dest="${3:-/dist}"
arch="${TARGETARCH:-amd64}"

case "$arch" in
  amd64) triple="x86_64-unknown-linux-musl" ;;
  arm64) triple="aarch64-unknown-linux-musl" ;;
  *)
    echo "mdBook has no official binary for $arch" >&2
    exit 1
    ;;
esac

mkdir -p "$bindir" "$dest"
archive="mdbook-v${version}-${triple}.tar.gz"
url="https://github.com/rust-lang/mdBook/releases/download/v${version}/${archive}"

curl -fsSL "$url" -o "/tmp/${archive}"
tar -xzf "/tmp/${archive}" -C "$bindir"
chmod +x "$bindir/mdbook"

if [ ! -x "$bindir/mdbook" ]; then
  echo "mdBook binary is missing" >&2
  exit 1
fi

"$bindir/mdbook" --version
"$bindir/mdbook" build "$book" --dest-dir "$dest"

if [ ! -f "$dest/index.html" ]; then
  echo "mdBook did not write index.html" >&2
  exit 1
fi

curl -fsSL "https://raw.githubusercontent.com/rust-lang/mdBook/v${version}/LICENSE" -o "$dest/LICENSE"

echo "mdBook pages are ready"

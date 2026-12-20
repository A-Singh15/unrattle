#!/bin/sh
# Assemble only committed files and known release outputs. No node_modules,
# Git credentials, machine-specific caches, or unrelated files.
set -eu
cd "$(dirname "$0")/.."
if [ "$(git branch --show-current)" != main ] || [ -n "$(git status --porcelain)" ]; then
    echo 'Run from a clean main checkout.' >&2
    exit 1
fi
version=$(node -p "require('./package.json').version")
commit=$(git rev-parse HEAD)
npm run release
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git archive --prefix=unrattle/ -o "$work/project.tar" "$commit"
tar -xf "$work/project.tar" -C "$work"
dest="$work/unrattle"
mkdir "$dest/dist"
cp dist/cli.mjs dist/index.html dist/THIRD_PARTY.txt "$dest/dist/"
cp release/Unrattle.html release/Unrattle-Guide.md "release/unrattle-$version.tgz" "$dest/"
git bundle create "$dest/unrattle.bundle" main
git bundle verify "$dest/unrattle.bundle"
test "$(git rev-parse main)" = "$commit"
(cd "$work" && zip -q -r source.zip unrattle)
unzip -tq "$work/source.zip"
mv "$work/source.zip" "release/Unrattle-Source-$version.zip"

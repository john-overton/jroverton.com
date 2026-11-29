#!/bin/sh
# Builds game.js by joining the parts in src/ in filename order. Edit the parts, not game.js.
#   ./build.sh          rebuild game.js
#   ./build.sh --check  exit 1 if game.js is out of date
cd "$(dirname "$0")" || exit 1
if [ "$1" = "--check" ]; then
  cat src/*.js | cmp -s - game.js && echo "game.js is up to date" || { echo "game.js is out of date: run ./build.sh" >&2; exit 1; }
else
  cat src/*.js > game.js && echo "built game.js from $(ls src/*.js | wc -l) parts ($(wc -c < game.js) bytes)"
fi

#!/bin/bash
# Rebuild the demo page's trade bundle from demo-src/trade.js.
#
# esbuild is a build-time-only tool (not a runtime dependency). Install it
# anywhere and point ESBUILD at the binary, e.g.:
#   mkdir -p /tmp/esbuild && cd /tmp/esbuild && npm init -y && npm i esbuild
#   ESBUILD=/tmp/esbuild/node_modules/.bin/esbuild scripts/build-demo-bundle.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ESB="${ESBUILD:-esbuild}"

# Browser bundle (loaded by demo/index.html from GitHub Pages).
"$ESB" demo-src/trade.js --bundle --platform=browser --format=iife \
  --global-name=PmAgent --define:global=globalThis \
  --inject:demo-src/shims.js \
  --alias:fs=./demo-src/empty.cjs \
  --alias:process=./demo-src/process-shim.cjs \
  --outfile=demo/trade.bundle.js

# Node bundle (same source; used by scripts/test-trade-bundle.cjs).
"$ESB" demo-src/trade.js --bundle --platform=node --format=cjs \
  --outfile=demo/trade.node.cjs

echo "built demo/trade.bundle.js and demo/trade.node.cjs"

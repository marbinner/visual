#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
cargo build --locked --release --target wasm32-unknown-unknown --package probability
rm -rf dist
mkdir -p dist/families/probability
cp -R web/. dist/
cp -R scenes dist/
cp target/wasm32-unknown-unknown/release/probability.wasm dist/families/probability/model.wasm
node tools/version.mjs

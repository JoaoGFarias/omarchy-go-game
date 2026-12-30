#!/bin/bash
# Builds src/net.wasm from src/net.rs. Needs Rust with the wasm32-unknown-unknown target.
cd "$(dirname "$0")/.." && rustc --crate-type cdylib --target wasm32-unknown-unknown --edition 2021 -C opt-level=3 -C target-feature=+simd128 -C panic=abort -C strip=symbols src/net.rs -o src/net.wasm && chmod 644 src/net.wasm

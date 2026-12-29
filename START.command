#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.cargo/bin:$PATH"
trap 'code=$?; if [ "$code" -ne 0 ]; then echo "İşlem başarısız (kod $code)."; fi; if [ -t 0 ]; then read -r -p "Kapatmak için Enter… " _ || true; fi' EXIT
command -v cargo >/dev/null || { echo "Rust/Cargo gerekli: https://rustup.rs"; exit 1; }
cargo run --manifest-path src-tauri/Cargo.toml --features custom-protocol

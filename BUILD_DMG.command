#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
trap 'code=$?; if [ "$code" -ne 0 ]; then echo "İşlem başarısız (kod $code)."; fi; if [ -t 0 ]; then read -r -p "Kapatmak için Enter… " _ || true; fi' EXIT
XSUOBSER_OPEN_FINDER=1 XSUOBSER_SMOKE=1 ./scripts/build-macos.sh

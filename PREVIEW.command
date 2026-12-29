#!/bin/bash
set -eu
cd "$(dirname "$0")"
# Only a browser demo; it never accesses the real user archive.
open "$PWD/frontend/index.html"

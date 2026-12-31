#!/bin/bash
# Builds only a new distribution package; reuses Cargo cache, never deletes user files.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
export PATH="$HOME/.cargo/bin:$PATH"
[ "$(uname -s)" = Darwin ] || { echo "macOS required"; exit 1; }
command -v cargo >/dev/null || { echo "Install current stable Rust: https://rustup.rs"; exit 1; }
xcode-select -p >/dev/null 2>&1 || { echo "Run xcode-select --install"; exit 1; }
case "$(uname -m)" in
 arm64) NATIVE=aarch64-apple-darwin;;
 x86_64) NATIVE=x86_64-apple-darwin;;
 *) echo "Unsupported Mac architecture"; exit 1;;
esac
TARGET="${1:-$NATIVE}"
[ "$TARGET" = "$NATIVE" ] || { echo "Use a native runner for $TARGET (host: $NATIVE)."; exit 1; }
case "$TARGET" in aarch64-apple-darwin) ARCH=arm64;; x86_64-apple-darwin) ARCH=x86_64;; esac
VERSION="$(plutil -extract version raw -o - "$ROOT/src-tauri/tauri.conf.json")"
if ! cargo tauri --version >/dev/null 2>&1; then
  cargo install tauri-cli --version 2.13.1 --locked
fi
cargo tauri --version
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$ROOT/src-tauri/target}"
export APPLE_SIGNING_IDENTITY="${APPLE_SIGNING_IDENTITY:--}"
export CARGO_INCREMENTAL=0
cargo test --locked --manifest-path "$ROOT/src-tauri/Cargo.toml" --target "$TARGET" --all-targets
# --locked goes to cargo; no unreviewed lockfile updates during a release build.
cargo tauri build --target "$TARGET" --bundles app,dmg -- --locked
BUNDLE="$CARGO_TARGET_DIR/$TARGET/release/bundle"
APP="$BUNDLE/macos/xSuobser.app"
[ -d "$APP" ] || { echo "App not found: $APP"; exit 1; }
# Select the image for this version only; never copy an older image.
shopt -s nullglob
images=("$BUNDLE"/dmg/*"${VERSION}"*.dmg)
[ "${#images[@]}" -eq 1 ] || { echo "Expected exactly one versioned DMG, got ${#images[@]}"; exit 1; }
DMG="${images[0]}"
hdiutil verify "$DMG"
codesign --verify --deep --strict "$APP"
EXEC_NAME="$(/usr/libexec/PlistBuddy -c "Print :CFBundleExecutable" "$APP/Contents/Info.plist")"
BIN="$APP/Contents/MacOS/$EXEC_NAME"
[ -f "$BIN" ] || { echo "Executable not found: $BIN"; exit 1; }
[ "$(lipo -archs "$BIN")" = "$ARCH" ] || { echo "Incorrect executable arch"; exit 1; }
if [ "${XSUOBSER_SMOKE:-0}" = 1 ]; then
  "$ROOT/scripts/smoke-macos.sh" "$BIN"
fi
mkdir -p "$ROOT/dist"
DEST="$(mktemp -d "$ROOT/dist/xSuobser-$VERSION-$ARCH-XXXXXX")"
NAME="xSuobser-$VERSION-$ARCH.dmg"
cp -p "$DMG" "$DEST/$NAME"
DMG_BYTES="$(stat -f %z "$DEST/$NAME")"
APP_BYTES="$(find "$APP" -type f -exec stat -f %z {} + | awk '{s+=$1} END {printf "%.0f",s}')"
BIN_BYTES="$(stat -f %z "$BIN")"
{
  echo "# xSuobser $VERSION — $ARCH"
  echo "DMG_BYTES=$DMG_BYTES"
  echo "APP_LOGICAL_BYTES=$APP_BYTES"
  echo "BINARY_BYTES=$BIN_BYTES"
  echo "DMG_TARGET_BYTES=5000000"
  echo "APP_TARGET_BYTES=10000000"
  if [ "$DMG_BYTES" -lt 5000000 ]; then echo "DMG_TARGET=PASS"; else echo "DMG_TARGET=OVER"; fi
  if [ "$APP_BYTES" -lt 10000000 ]; then echo "APP_TARGET=PASS"; else echo "APP_TARGET=OVER"; fi
  echo "NATIVE_TESTS=PASS"
  echo "DMG_VERIFY=PASS"
  echo "APP_SIGNATURE_VERIFY=PASS"
  echo "ARCH_VERIFY=PASS"
  if [ "${XSUOBSER_SMOKE:-0}" = 1 ]; then echo "NATIVE_IPC_SMOKE=PASS"; else echo "NATIVE_IPC_SMOKE=NOT_RUN"; fi
} > "$DEST/size-$ARCH.txt"
(cd "$DEST"; shasum -a 256 "$NAME" > "$NAME.sha256")
cargo tree --locked --manifest-path "$ROOT/src-tauri/Cargo.toml" --target "$TARGET" -e normal,build > "$DEST/dependencies-$ARCH.txt"
cat "$DEST/size-$ARCH.txt"
echo "Distribution: $DEST"
if [ -n "${GITHUB_OUTPUT:-}" ]; then printf 'dist=%s\n' "$DEST" >> "$GITHUB_OUTPUT"; fi
if [ "${XSUOBSER_OPEN_FINDER:-0}" = 1 ]; then open "$DEST"; fi

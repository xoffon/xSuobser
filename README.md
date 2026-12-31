# xSuobser 1.2.0 — Multilingual Lightweight Edition

A local-first personal film review application for macOS. Tauri 2, Rust and a plain HTML/CSS/JavaScript frontend. No user account, server, Node runtime, Chromium bundle, CDN, analytics or movie API is needed.

## Install (end users)

The 1.2.0 Apple Silicon package is named `xSuobser-v1.2.0-Multilingual-Lightweight-arm64.dmg`. Published versions are listed on [GitHub Releases](https://github.com/xoffon/xSuobser/releases).

Open the DMG and drag xSuobser.app into Applications. No Rust, Cargo, Node or extra packages are required to run the installed app. The configured minimum is macOS 12.

The DMGs use ad-hoc signing by default and are not notarized. macOS Gatekeeper may block a downloaded build.

## Features

- Three-panel film archive and independent, optional notes/scores for 13 criteria.
- Weighted scoring, custom/default weight profiles, filtering and 14 ranking metrics.
- Compare up to three films with saved scores.
- Export Markdown, CSV and JSON with spoiler control.
- Native file save dialog, unsaved-change confirmation, lock retry and versioned archive backups.
- Resizable panels, no bundled font or external frontend dependency.

## Language

Open **Settings → Language** to choose **English**, **Türkçe** or **System language**. The app follows the system language on first launch and uses English for unsupported languages and missing translations. Explicit choices are saved locally and apply immediately to the current view, with its filters and unsaved draft intact.

The interface, app menus and Markdown exports use the selected language. JSON and CSV keep their stable field names and data values. Apple-provided controls such as the native calendar, save dialog buttons and system menus may use the macOS language.

## Existing data

The original bundle identifier and archive path are used:

`~/Library/Application Support/cine-rust/`

Existing `reviews.json`, `weights.json`, `.lock` and backups remain in place. v1.1.0 archives require no migration. Language preferences live in local WebView storage. Film titles, notes, rating values, custom profile names and criterion IDs stay as entered. Close earlier versions before opening the same archive. The lock prevents concurrent writers.

## Preview (no build)

Double-click `PREVIEW.command`, or open `frontend/index.html`. Uses fictitious demo scores in memory; does not read or alter your archive. This preview is not the native application.

## Build on your Mac

Install current Rust stable and Xcode Command Line Tools, if not installed:
- Rust: https://rustup.rs
- Apple tools: `xcode-select --install`

Double-click `BUILD_DMG.command` or execute:

```bash
./scripts/build-macos.sh
```

The first build downloads compiler dependencies. The CLI is installed only if missing; the script requests version 2.13.1. Existing Tauri 2.4+ CLI is sufficient in principle; current Tauri 2 is recommended. A new checkout may require a current Rust compiler, beyond the declared 1.88 minimum. The script:
1. Uses the dependency versions committed in `src-tauri/Cargo.lock`.
2. Runs native Rust tests.
3. Builds the native release for the host architecture.
4. Validates DMG, signature and CPU architecture.
5. Optionally starts an isolated native IPC smoke test (enabled by BUILD_DMG.command).
6. Copies only the DMG and verification reports into a uniquely named `dist/` directory. Cargo uses the shared `src-tauri/target/` cache; earlier distribution folders remain untouched.

The distribution includes a SHA-256 checksum, measured DMG/app/binary sizes and the resolved dependency tree. Size targets are measured in decimal bytes (5,000,000-byte DMG, 10,000,000-byte app); exceeding a target produces a report, not a false pass. App size is the sum of regular-file lengths, not filesystem block allocation.

To run a development app directly use `START.command`. To avoid opening your real archive:
```bash
TEST_ARCHIVE="$(mktemp -d /tmp/xsuobser-test-XXXXXX)"
CINE_RUST_DATA_DIR="$TEST_ARCHIVE" ./START.command
```

## GitHub Actions

The [macOS builds workflow](https://github.com/xoffon/xSuobser/actions/workflows/macos-release.yml) runs on release tags, relevant pull requests and manual dispatch. Native Apple Silicon (`macos-15`) and Intel (`macos-15-intel`) runners use the same committed Cargo.lock. The workflow runs browser and Rust tests, verifies the DMG, signature and architecture, and runs a packaged IPC smoke test with an isolated archive. Successful jobs upload their DMGs, checksums and build reports as workflow artifacts. Release assets are published separately after review.

## Development and tests
```bash
python3 tests/check_package.py
node tests/test_demo_logic.cjs
cargo test --locked --manifest-path src-tauri/Cargo.toml --all-targets
```
Browser tests (development only):
```bash
python3 -m venv .ui-test-venv
source .ui-test-venv/bin/activate
pip install playwright
python -m playwright install chromium
python tests/test_ui.py
```
No npm or Python dependency ships with the desktop app. To add a language, see [CONTRIBUTING.md](CONTRIBUTING.md). Locale catalogs are bundled with the app and the file preview.

## License

xSuobser is licensed under the GNU General Public License, version 3 only (`GPL-3.0-only`). See [LICENSE](LICENSE) and [Third-party notices](THIRD_PARTY_NOTICES.md). Releases provide the tagged application source and the locked macOS dependency source alongside the installers.

## Türkçe hızlı başlangıç

Apple Silicon DMG’yi aç ve xSuobser.app’i Uygulamalar klasörüne sürükle. Kurulum için Rust veya Cargo gerekmez. **Ayarlar → Dil** bölümünden Türkçe, English veya Sistem dili seçilebilir. Arayüzü örnek verilerle incelemek için `PREVIEW.command` dosyasını aç. Kaynaktan DMG oluşturmak için `BUILD_DMG.command` dosyasına çift tıkla.

# 1.2.0 Multilingual Lightweight Edition

- Add English and Turkish with system language detection, English fallback and a persistent language preference.
- Apply language changes to the current view, filters, scores, dates and application menu while preserving unsaved edits.
- Localize the 13 criteria and their explanations, archive workflows, ranking, comparison, Markdown exports and Rust error messages.
- Keep the existing archive location, data format, criterion codes, JSON and CSV exports, and GPL-3.0 license.
- Add automatic catalog consistency, offline UI, language persistence and v1.1.0 archive compatibility tests.

# 1.1.0 Lightweight Edition
- Remove the obsolete CLI-only clap dependency and derive.
- Explicit minimal macOS Tauri features and static ACL; unused command pruning.
- Disable Linux-specific RFD defaults on macOS; keep native save dialog.
- Compressed frontend, size-focused LTO, stripped release binary, smaller dev artifacts.
- Stop packaging the legacy egui/TUI project and Windows-only icon in the macOS source distribution.
- Shared Cargo build cache; separate, small distribution outputs with actual size report and checksums.
- GitHub CI artifacts for ARM64 and Intel, native IPC smoke test and browser regression tests.
- Keep v1.0 archive model, path, identifiers, scoring, ranking, export behavior and frontend design.

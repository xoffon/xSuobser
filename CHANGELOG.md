# 1.1.0 Lightweight Edition
- Remove the obsolete CLI-only clap dependency and derive.
- Explicit minimal macOS Tauri features and static ACL; unused command pruning.
- Disable Linux-specific RFD defaults on macOS; keep native save dialog.
- Compressed frontend, size-focused LTO, stripped release binary, smaller dev artifacts.
- Stop packaging the legacy egui/TUI project and Windows-only icon in the macOS source distribution.
- Shared Cargo build cache; separate, small distribution outputs with actual size report and checksums.
- GitHub CI artifacts for ARM64 and Intel, native IPC smoke test and browser regression tests.
- Keep v1.0 archive model, path, identifiers, scoring, ranking, export behavior and frontend design.

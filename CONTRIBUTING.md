# Contributing a language

1. Add a UTF-8 JSON file to `frontend/locales/`, named for its locale code (for example, `fr.json`). Copy the keys from `en.json` and translate the values. Keep substitutions such as `{title}`, `{path}` and `{criterion}` exactly as written. You can move them within a sentence.
2. Add an entry to `frontend/locales/manifest.json` with the same locale code, the language’s own name, its decimal separator and a [Chrono date pattern](https://docs.rs/chrono/latest/chrono/format/strftime/) for Markdown exports. The frontend uses the locale code with the built-in `Intl` API.
3. Run `python3 scripts/generate-locales.py` and include the regenerated `frontend/locales/catalogs.js` with the source catalog. The generated bundle is shared by Rust and the frontend and lets the file preview load translations directly without an HTTP server.
4. Run `python3 tests/check_package.py`, `node tests/test_demo_logic.cjs` and the browser checks described in the README. Verify that long labels fit at 1024 × 700 and that a change of language leaves the view, filters and draft intact.

English is the default and fallback catalog. The consistency check requires all committed catalogs to have identical keys and substitutions. The app can still fall back to English at runtime if a translation is missing.

Use `t(key, args)` for plain text and `h(key, args)` when interpolating into HTML. Rust commands return an `AppError` with a catalog key and named parameters. Keep criterion codes `1.1` through `1.13`, stored profile identifiers, export schema keys and user-entered content independent of the selected language.

#!/usr/bin/env python3
"""Build the offline locale bundle used by the file preview and native app."""
import argparse
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1] / "frontend" / "locales"
PLACEHOLDER = re.compile(r"\{([A-Za-z][A-Za-z0-9_]*)\}")


def read_json(path):
    def unique_object(pairs):
        data = {}
        for key, value in pairs:
            if key in data:
                raise ValueError(f"{path.name}: duplicate key {key}")
            data[key] = value
        return data

    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_object)


def generate():
    manifest = read_json(ROOT / "manifest.json")
    default = manifest["default"]
    languages = manifest["languages"]
    codes = [language["code"] for language in languages]
    if len(set(codes)) != len(codes) or default not in codes:
        raise ValueError("Language codes must be unique and include the default language")
    for language in languages:
        if (
            not re.fullmatch(r"[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*", language["code"])
            or not all(isinstance(language[field], str) and language[field].strip()
                       for field in ("name", "decimal", "date"))
        ):
            raise ValueError(f"Invalid language metadata: {language}")
    messages = {code: read_json(ROOT / f"{code}.json") for code in codes}
    if set(ROOT.glob("*.json")) != {ROOT / f"{code}.json" for code in [*codes, "manifest"]}:
        raise ValueError("Every catalog must be listed in the language manifest")
    fallback = messages[default]
    for code, catalog in messages.items():
        if set(catalog) != set(fallback):
            raise ValueError(f"{code}: missing {set(fallback) - set(catalog)}, extra {set(catalog) - set(fallback)}")
        for key, value in catalog.items():
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{code}: {key} must be a non-empty string")
            if set(PLACEHOLDER.findall(value)) != set(PLACEHOLDER.findall(fallback[key])):
                raise ValueError(f"{code}: mismatched placeholders in {key}")
    compiled = json.dumps({**manifest, "messages": messages}, ensure_ascii=False, separators=(",", ":"))
    return f"const XSUOBSER_LOCALES = {compiled};\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify the committed bundle")
    args = parser.parse_args()
    target = ROOT / "catalogs.js"
    bundle = generate()
    if args.check:
        if not target.exists() or target.read_text(encoding="utf-8") != bundle:
            parser.exit(1, "Locale bundle is out of date. Run python3 scripts/generate-locales.py.\n")
    else:
        target.write_text(bundle, encoding="utf-8")

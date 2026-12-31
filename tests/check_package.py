"""Static regression check for this release; never opens user data."""
import hashlib, json, os, pathlib, re, subprocess, sys, tomllib
root=pathlib.Path(__file__).resolve().parent.parent
# The weight defaults and GPL license must remain byte-for-byte compatible with v1.1.0.
baseline = {
    "LICENSE": "3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986",
    "src-tauri/weights.example.json": "500d47f8ea1da837a38669a7fb99783bfccdf11c0329d501329a5aa8f2949ecd",
}
for name, digest in baseline.items():
    assert hashlib.sha256((root/name).read_bytes()).hexdigest() == digest, name
subprocess.run([sys.executable, str(root/"scripts/generate-locales.py"), "--check"], check=True)
c=json.loads((root/"src-tauri/tauri.conf.json").read_text())
assert c["version"]=="1.2.0" and c["identifier"]=="app.cinerust.desktop"
assert c["bundle"]["license"]=="GPL-3.0-only"
assert c["build"]=={"frontendDist":"../frontend","removeUnusedCommands":True}
m=tomllib.loads((root/"src-tauri/Cargo.toml").read_text())
assert m["package"]["version"]=="1.2.0"
assert m["package"]["license"]==c["bundle"]["license"]
assert (root/"LICENSE").is_file()
assert (root/"src-tauri/Cargo.lock").is_file()
assert "clap" not in m["dependencies"]
assert m["dependencies"]["tauri"]["default-features"] is False
assert set(m["dependencies"]["tauri"]["features"])=={"wry","compression"}
assert m["target"]['cfg(target_os = "macos")']["dependencies"]["rfd"]["default-features"] is False
assert m["profile"]["release"]["opt-level"]=="z" and m["profile"]["release"]["lto"]
assert m["profile"]["release"]["strip"]=="symbols"
cap=json.loads((root/"src-tauri/capabilities/default.json").read_text())
assert cap["windows"]==["main"]
assert set(cap["permissions"])=={"archive-workflow","core:event:allow-listen","core:event:allow-unlisten","core:window:allow-destroy"}
policy=tomllib.loads((root/"src-tauri/permissions/archive.toml").read_text())
commands=set(policy["permission"][0]["commands"]["allow"])
rs=(root/"src-tauri/src/main.rs").read_text()
native=set(re.findall(r"#\[tauri::command\]\s*(?:async\s+)?fn (\w+)",rs))
invoke=set(re.search(r"generate_handler!\[(.*?)\]",rs).group(1).split(","))
assert commands==native==invoke and len(commands)==11
assert "Library/Application Support/cine-rust" in (root/"src-tauri/src/storage.rs").read_text()
models = (root/"src-tauri/src/models.rs").read_text()
codes = [f"1.{n}" for n in range(1,14)]
assert re.findall(r'=> "(1\.\d+)"', models) == codes
frontend = root/"frontend"
criteria = json.loads((frontend/"data.js").read_text().splitlines()[0].removeprefix("const CRITERIA = ").removesuffix(";"))
assert [c["code"] for c in criteria] == codes
locale_dir = frontend/"locales"
manifest = json.loads((locale_dir/"manifest.json").read_text())
assert manifest["default"] == "en"
assert {"en", "tr"} <= {language["code"] for language in manifest["languages"]}
fallback = json.loads((locale_dir/"en.json").read_text())
assert all(f"criterion.{code}.{kind}" in fallback for code in codes for kind in ("label", "hint"))
for path in (root/"src-tauri/src").glob("*.rs"):
    keys = re.findall(r'(?:AppError::new|with_context)\("([^"]+)"\)', path.read_text())
    assert set(keys) <= fallback.keys(), path
lock = tomllib.loads((root/"src-tauri/Cargo.lock").read_text())
assert [p["version"] for p in lock["package"] if p["name"] == "xsuobser"] == [m["package"]["version"]]
for path in c["bundle"]["icon"]: assert (root/"src-tauri"/path).is_file()
for path in ["BUILD_DMG.command","START.command","PREVIEW.command","scripts/build-macos.sh","scripts/smoke-macos.sh"]:
    assert os.access(root/path,os.X_OK)
    subprocess.run(["bash","-n",str(root/path)],check=True)
for bad in ["legacy-v0.5.0","src-tauri/icons/icon.ico"]:assert not (root/bad).exists()
workflow=(root/".github/workflows/macos-release.yml").read_text()
assert all(x in workflow for x in ["aarch64-apple-darwin","x86_64-apple-darwin","macos-15-intel","browser-test"])
assert "contents: read" in workflow
assert "Cargo.lock" not in [line.strip() for line in (root/".gitignore").read_text().splitlines() if not line.startswith("#")]
print("PASS: locale catalogs, 11 IPC commands, 13 stable criterion IDs, archive path, versions, dependencies and workflow.")

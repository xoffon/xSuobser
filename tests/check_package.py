"""Static regression check for this release; never opens user data."""
import hashlib, json, os, pathlib, re, subprocess, tomllib
root=pathlib.Path(__file__).resolve().parent.parent
# Baseline hashes from the actual 1.0.0 source. Normalize only the intentional version
# label and unused CLI derive changes, to prove the application logic stayed unchanged.
baseline={
    "src-tauri/src/models.rs":"45f1eecda942783e9ee3d44d4c4bca18efb481dc9972d2ba669ab56a17ce14b8",
    "src-tauri/src/storage.rs":"b0dbd048f3cb623280d32ed1cc2a691b2c8ba1b6521fc3e1b54173615135f1d3",
    "src-tauri/src/ranking.rs":"bf3b700575b7e6fbca056349ed735c75ea2d6643c23fd033892d2cd083cba309",
    "src-tauri/src/main.rs":"f1b684b6425e173bd2516d2106845ac961d9a8f53732b9464ea960fe321234bf",
    "src-tauri/weights.example.json":"500d47f8ea1da837a38669a7fb99783bfccdf11c0329d501329a5aa8f2949ecd",
    "frontend/style.css":"6eb70e9c6154701969fbeec590bd191899f3326a228bc89c1bbd189e94e826ad",
    "frontend/data.js":"ea7535346aa380e0f78fb3b8b550eab47b1e0ea6c22e905f2a375341342b687c",
    "frontend/index.html":"cedfa0728ef3134699d93cbdfa2413a2f7a10a8e58d71c1ee1d3a5e993a8dd1c",
    "frontend/app.js":"c8ddbc354ce979f500c922f9dd9c1a77352bb3d1d89c99b8e53fb832c1f91d5a",
    "src-tauri/src/export.rs":"361842b5721252454f631a38dc505e71e65edc8eedaa9a364eee280bfb482d6f",
}
for f,h in baseline.items():
    data=(root/f).read_bytes()
    if f in ("frontend/index.html","frontend/app.js"):
        data=data.replace("xSuobser · 1.1".encode(),"xSuobser · 1.0".encode())
    if f.endswith("/export.rs"):
        data=data.replace(b"#[derive(Clone,Copy)]",b"use clap::ValueEnum;\n#[derive(Clone,Copy,ValueEnum)]",1)
    assert hashlib.sha256(data).hexdigest()==h, f
c=json.loads((root/"src-tauri/tauri.conf.json").read_text())
assert c["version"]=="1.1.0" and c["identifier"]=="app.cinerust.desktop"
assert c["bundle"]["license"]=="GPL-3.0-only"
assert c["build"]=={"frontendDist":"../frontend","removeUnusedCommands":True}
m=tomllib.loads((root/"src-tauri/Cargo.toml").read_text())
assert m["package"]["version"]=="1.1.0"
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
assert commands==native==invoke and len(commands)==10
assert "Library/Application Support/cine-rust" in (root/"src-tauri/src/storage.rs").read_text()
assert len(re.findall(r'=> \("1\.\d+"',(root/"src-tauri/src/models.rs").read_text()))==13
for path in c["bundle"]["icon"]: assert (root/"src-tauri"/path).is_file()
for path in ["BUILD_DMG.command","START.command","PREVIEW.command","scripts/build-macos.sh","scripts/smoke-macos.sh"]:
    assert os.access(root/path,os.X_OK)
    subprocess.run(["bash","-n",str(root/path)],check=True)
for bad in ["legacy-v0.5.0","src-tauri/icons/icon.ico"]:assert not (root/bad).exists()
workflow=(root/".github/workflows/macos-release.yml").read_text()
assert all(x in workflow for x in ["aarch64-apple-darwin","x86_64-apple-darwin","macos-15-intel","browser-test"])
assert "contents: read" in workflow
assert "Cargo.lock" not in [line.strip() for line in (root/".gitignore").read_text().splitlines() if not line.startswith("#")]
print("PASS: baseline hashes, all 10 IPC commands, 13 criteria, archive schema/path, dependencies, release settings, scripts/workflow.")

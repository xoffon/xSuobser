#!/usr/bin/env python3
"""Count logical source bytes, excluding ignored build output and private archives."""
import pathlib, subprocess
root = pathlib.Path(__file__).resolve().parent.parent
try:
    if not (root / ".git").exists():
        raise RuntimeError("not a standalone git checkout")
    files = [root / pathlib.Path(s.decode()) for s in subprocess.check_output(
        ["git", "-C", str(root), "ls-files", "-z"]).split(b"\0") if s]
except (RuntimeError, OSError, subprocess.SubprocessError):
    files = [x for x in root.rglob("*") if x.is_file() and not (
        set(x.relative_to(root).parts) & {"target", "dist", "gen", ".git", ".ui-test-venv", "__pycache__", ".build-cache"}
    ) and x.name not in {"reviews.json", "weights.json", ".lock"} and x.suffix not in {".bak",".tmp",".dmg",".zip"}]
# Include a CI-generated, untracked lockfile in the measurement.
lock = root / "src-tauri/Cargo.lock"
if lock.is_file() and lock not in files:
    files.append(lock)
size = sum(p.stat().st_size for p in files if p.is_file())
print(f"SOURCE_BYTES={size}")
print("SOURCE_TARGET_BYTES=500000")
print("SOURCE_TARGET=" + ("PASS" if size < 500000 else "OVER"))

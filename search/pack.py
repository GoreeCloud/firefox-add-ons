"""Pack the add-on into one file. The same source always gives the same file.

Usage: pack.py [FOLDER]
"""
import hashlib
import json
import pathlib
import sys
import zipfile

SOURCE = pathlib.Path(__file__).resolve().parent / "src"
version = json.loads((SOURCE / "manifest.json").read_text())["version"]
folder = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
folder.mkdir(parents=True, exist_ok=True)
target = folder / f"goreecloud-search-{version}-unsigned.zip"
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as packed:
    for path in sorted(SOURCE.iterdir()):
        entry = zipfile.ZipInfo(path.name, (2026, 1, 1, 0, 0, 0))
        entry.compress_type = zipfile.ZIP_DEFLATED
        entry.external_attr = 0o644 << 16
        packed.writestr(entry, path.read_bytes())
print(hashlib.sha256(target.read_bytes()).hexdigest(), target)

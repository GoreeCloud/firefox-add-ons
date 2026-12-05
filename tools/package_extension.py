from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import json

root = Path(__file__).resolve().parents[1]
src = root / "extensions/chatgpt-enhancer"
version = json.loads((src / "manifest.json").read_text())["version"]
out = root / "dist" / f"chatgpt-enhancer-{version}-unsigned.xpi"
out.parent.mkdir(exist_ok=True)
with ZipFile(out, "w") as z:
    for p in sorted(src.rglob("*")):
        if p.is_file() and "tests" not in p.relative_to(src).parts and p.suffix != ".md":
            info = ZipInfo(p.relative_to(src).as_posix(), (1980, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            z.writestr(info, p.read_bytes())
    info = ZipInfo("LICENSE", (1980, 1, 1, 0, 0, 0))
    info.compress_type = ZIP_DEFLATED
    z.writestr(info, (root / "LICENSE").read_bytes())
with ZipFile(out) as z:
    assert z.testzip() is None
print(out)

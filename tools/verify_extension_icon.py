"""Verify the approved source pin, safe static SVG and exact packaged manifest paths."""
import hashlib
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
src = root / "extensions/chatgpt-enhancer"
m = json.loads((src / "manifest.json").read_text())
icon = "icons/prompt-mark.svg"
digest = "12d96d847925cbe8dee0c94d0587d0b5e055dabcec73fcebceabbd2cca237077"
data = (src / icon).read_bytes()
assert hashlib.sha256(data).hexdigest() == digest
assert m["icons"] == {str(n): icon for n in (16, 32, 48, 64, 128)}
assert m["action"]["default_icon"] == icon
assert m["permissions"] == ["storage"]
assert m["incognito"] == "not_allowed"
assert len(m["content_scripts"]) == 1
assert m["content_scripts"][0]["matches"] == ["https://chatgpt.com/*"]
assert not m["content_scripts"][0].get("all_frames", False)
assert all(not m.get(k) for k in (
    "host_permissions", "optional_host_permissions", "optional_permissions",
    "externally_connectable", "web_accessible_resources",
))
assert m["browser_specific_settings"]["gecko"]["data_collection_permissions"] == {"required": ["none"]}
svg = ET.fromstring(data)
assert svg.attrib["viewBox"] == "0 0 128 128"
for node in svg.iter():
    assert node.tag.rsplit("}", 1)[-1] in {"svg", "title", "desc", "rect", "g", "path"}
    assert all(not k.lower().startswith("on") and k.rsplit("}", 1)[-1] not in {"href", "src", "style"} for k in node.attrib)
    assert all("url(" not in v.lower() for v in node.attrib.values())
if len(sys.argv) > 1:
    with ZipFile(sys.argv[1]) as package:
        assert package.testzip() is None
        # An explicit release inventory prevents accidental files from leaking into the XPI.
        expected = {
            "background.js", "content.js", "conversation.js", "core.js",
            "icons/LICENSE-GC-UI.txt", "icons/PROVENANCE.txt", icon,
            "manifest.json", "page.css", "project-editor.js", "LICENSE",
        }
        assert len(package.namelist()) == len(expected)
        assert set(package.namelist()) == expected, "Unexpected package entries"
        for path in expected - {"LICENSE"}:
            assert package.read(path) == (src / path).read_bytes(), path
        assert package.read("LICENSE") == (root / "LICENSE").read_bytes()
        assert package.read(icon) == data
        assert json.loads(package.read("manifest.json")) == m
        for path in ("icons/LICENSE-GC-UI.txt", "icons/PROVENANCE.txt"):
            assert package.read(path) == (src / path).read_bytes()
print("PASS pinned official Prompt Mark, manifest, permissions, static SVG and package resources")

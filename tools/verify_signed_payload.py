"""Read-only payload comparison; NOT cryptographic signature verification."""
import argparse
import hashlib
import json
from pathlib import Path
import stat
from zipfile import ZipFile, BadZipFile

PAYLOAD = frozenset({
    "background.js", "content.js", "conversation.js", "core.js",
    "icons/LICENSE-GC-UI.txt", "icons/PROVENANCE.txt", "icons/prompt-mark.svg",
    "manifest.json", "page.css", "project-editor.js", "LICENSE",
})
METADATA = frozenset({
    "META-INF/cose.manifest", "META-INF/cose.sig", "META-INF/manifest.mf",
    "META-INF/mozilla.rsa", "META-INF/mozilla.sf",
})
ADDON = "chatgpt-enhancer@goreecloud.com"
MAX_ARCHIVE = 1024 * 1024
MAX_EXPANDED = 1024 * 1024


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "Duplicate JSON key")
        result[key] = value
    return result


def invalid_constant(value):
    raise ValueError("Non-standard JSON constant")


def manifest(data):
    result = json.loads(data.decode("utf-8"), object_pairs_hook=unique_object,
                        parse_constant=invalid_constant)
    require(isinstance(result, dict), "Manifest must be an object")
    return result


def archive(path, expected):
    path = Path(path)
    require(path.is_file() and path.stat().st_size <= MAX_ARCHIVE,
            "Archive missing or exceeds bound")
    with ZipFile(path) as z:
        infos = z.infolist()
        names = [i.filename for i in infos]
        require(len(names) == len(set(names)), "Duplicate archive member")
        require(set(names) == expected, "Unexpected or missing archive member")
        require(sum(i.file_size for i in infos) <= MAX_EXPANDED,
                "Expanded archive exceeds bound")
        for i in infos:
            kind = stat.S_IFMT(i.external_attr >> 16)
            require(not i.is_dir() and kind in (0, stat.S_IFREG)
                    and not i.flag_bits & 1, "Non-regular or encrypted member")
        return {i.filename: z.read(i) for i in infos}


def compare(unsigned, signed, expected_version, expected_unsigned_sha256):
    unsigned, signed = Path(unsigned), Path(signed)
    require(unsigned.is_file() and unsigned.stat().st_size <= MAX_ARCHIVE,
            "Unsigned archive missing or exceeds bound")
    digest = hashlib.sha256(unsigned.read_bytes()).hexdigest()
    require(digest == expected_unsigned_sha256, "Unsigned digest mismatch")
    a = archive(unsigned, PAYLOAD)
    b = archive(signed, PAYLOAD | METADATA)
    for name in sorted(PAYLOAD - {"manifest.json"}):
        require(a[name] == b[name], "Changed payload member: " + name)
    ma, mb = manifest(a["manifest.json"]), manifest(b["manifest.json"])
    # Canonical JSON preserves distinctions such as true versus 1.
    canonical = lambda m: json.dumps(m, sort_keys=True, ensure_ascii=True,
                                     separators=(",", ":"), allow_nan=False)
    require(canonical(ma) == canonical(mb), "Changed manifest semantics")
    require(ma.get("version") == expected_version, "Unexpected version")
    require(ma.get("browser_specific_settings", {}).get("gecko", {}).get("id")
            == ADDON, "Unexpected extension identity")
    require(all(b[n] for n in METADATA), "Empty signature metadata")
    return {
        "version": expected_version,
        "unsigned_sha256": digest,
        "returned_sha256": hashlib.sha256(signed.read_bytes()).hexdigest(),
        "returned_bytes": signed.stat().st_size,
        "payload_members": len(PAYLOAD),
        "metadata_members": len(METADATA),
        "payload_parity": True,
        "cryptographic_signature_verified": False,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--unsigned", required=True, type=Path)
    parser.add_argument("--returned", required=True, type=Path)
    parser.add_argument("--version", required=True)
    parser.add_argument("--unsigned-sha256", required=True)
    args = parser.parse_args()
    try:
        result = compare(args.unsigned, args.returned, args.version,
                         args.unsigned_sha256)
    except (OSError, ValueError, BadZipFile, RuntimeError, AttributeError) as exc:
        parser.exit(1, "FAIL payload parity: " + str(exc) + "\n")
    print(json.dumps(result, indent=2, sort_keys=True))
    print("PASS payload parity only; require normal browser signature authentication separately.")


if __name__ == "__main__":
    main()

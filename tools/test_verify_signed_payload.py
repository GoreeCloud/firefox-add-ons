"""Synthetic comparison tests; placeholder metadata is NOT a signature."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
import warnings
from zipfile import ZipFile, ZipInfo
from verify_signed_payload import compare, PAYLOAD, METADATA, ADDON, MAX_EXPANDED


class PayloadComparison(unittest.TestCase):
    def setUp(self):
        self.work = tempfile.TemporaryDirectory()
        self.root = Path(self.work.name)
        self.unsigned = self.root / "unsigned.xpi"
        self.returned = self.root / "returned.xpi"
        self.m = {"version": "0.2.13", "manifest_version": 3,
                  "browser_specific_settings": {"gecko": {"id": ADDON}},
                  "permissions": ["storage"]}
        self.payload = {n: b"fixture" for n in PAYLOAD}
        self.payload["manifest.json"] = json.dumps(self.m).encode()
        self.write(self.unsigned, self.payload)
        self.sha = hashlib.sha256(self.unsigned.read_bytes()).hexdigest()
        self.members = {**self.payload, **{n: b"placeholder" for n in METADATA}}
        self.members["manifest.json"] = json.dumps(self.m, indent=2).encode()

    def tearDown(self):
        self.work.cleanup()

    def write(self, path, members):
        with ZipFile(path, "w") as z:
            for key, value in members.items():
                z.writestr(key, value)

    def check(self, members=None, version="0.2.13", digest=None):
        self.write(self.returned, self.members if members is None else members)
        return compare(self.unsigned, self.returned, version, digest or self.sha)

    def test_valid_parity_is_not_signature_authentication(self):
        result = self.check()
        self.assertTrue(result["payload_parity"])
        self.assertFalse(result["cryptographic_signature_verified"])

    def test_changed_runtime(self):
        with self.assertRaisesRegex(ValueError, "Changed payload"):
            self.check({**self.members, "content.js": b"changed"})

    def test_changed_manifest(self):
        with self.assertRaisesRegex(ValueError, "Changed manifest"):
            self.check({**self.members, "manifest.json":
                        json.dumps({**self.m, "permissions": ["tabs"]}).encode()})

    def test_duplicate_json_key(self):
        with self.assertRaisesRegex(ValueError, "Duplicate JSON key"):
            self.check({**self.members, "manifest.json":
                        self.members["manifest.json"].rstrip()[:-1] + b', "version":"0.2.13"}'})

    def test_unexpected_member(self):
        for name in ("extra.js", "../outside", "META-INF/extra"):
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, "Unexpected"):
                self.check({**self.members, name: b"extra"})

    def test_missing_metadata(self):
        members = dict(self.members)
        del members["META-INF/mozilla.rsa"]
        with self.assertRaisesRegex(ValueError, "Unexpected or missing"):
            self.check(members)

    def test_empty_metadata(self):
        with self.assertRaisesRegex(ValueError, "Empty signature"):
            self.check({**self.members, "META-INF/mozilla.rsa": b""})

    def test_duplicate_member(self):
        self.write(self.returned, self.members)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            with ZipFile(self.returned, "a") as z:
                z.writestr("content.js", b"duplicate")
        with self.assertRaisesRegex(ValueError, "Duplicate archive"):
            compare(self.unsigned, self.returned, "0.2.13", self.sha)

    def test_nonregular_member(self):
        members = dict(self.members)
        del members["content.js"]
        self.write(self.returned, members)
        with ZipFile(self.returned, "a") as z:
            info = ZipInfo("content.js")
            info.create_system = 3
            info.external_attr = 0o120777 << 16
            z.writestr(info, b"fixture")
        with self.assertRaisesRegex(ValueError, "Non-regular"):
            compare(self.unsigned, self.returned, "0.2.13", self.sha)

    def test_digest_and_version_binding(self):
        with self.assertRaisesRegex(ValueError, "digest mismatch"):
            self.check(digest="0" * 64)
        with self.assertRaisesRegex(ValueError, "Unexpected version"):
            self.check(version="0.2.14")


if __name__ == "__main__":
    unittest.main()

"""Exercise the update staging checks with and without modified release files."""

import ast
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile


def sha(data):
    return hashlib.sha256(data).hexdigest()


def release(root, version, files):
    for name, content in files.items():
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
    payload = {"format": 2, "frontend": "react", "version": version,
               "files": {name: sha(data) for name, data in files.items()}}
    (root / "scripts").mkdir(exist_ok=True)
    (root / "scripts/release-manifest.json").write_text(json.dumps(payload), encoding="utf-8")


installer = Path("scripts/install-ui-update.sh").read_text(encoding="utf-8")
start = installer.index("import hashlib,json,os,pathlib,re,sys")
validator = installer[start:installer.index("\nPY\n", start)]
old_version = "2026.11.30-postgres-11"
new_version = "2026.11.30-postgres-12"
legacy = "public/styles.css"
updated = "src/pages/time-page.tsx"
changed = next(node.value for node in ast.parse(validator).body if isinstance(node, ast.Assign)
               and any(isinstance(name, ast.Name) and name.id == "changed" for name in node.targets))
changes = dict.fromkeys(ast.literal_eval(changed) | {"dist/web/index.html"}, b"new content")

Path(".qa").mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(dir=".qa", prefix="install-ui-stage-") as folder:
    source, current, staged = [Path(folder) / name for name in ("source", "current", "staged")]
    release(current, old_version, {legacy: b"preserved\r\n", updated: b"previous content"})
    release(source, new_version, {legacy: b"preserved\n", **changes})
    command = [sys.executable, "-c", validator, str(source), str(staged), str(current), new_version]
    subprocess.run(command, check=True, capture_output=True)
    assert (staged / legacy).read_bytes() == b"preserved\r\n"
    assert (staged / updated).read_bytes() == changes[updated]
    for line in (staged / "scripts/release-files.sha256").read_text().splitlines():
        expected, name = line.split("  ", maxsplit=1)
        assert sha((staged / name).read_bytes()) == expected, name

    (source / updated).write_bytes(b"tampered")
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8")
    assert result.returncode and "Empreinte de livraison incorrecte" in result.stderr
    release(source, new_version, {legacy: b"preserved\n", "server/extra.mjs": b"unexpected", **changes})
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8")
    assert result.returncode and "Périmètre de mise à jour incorrect" in result.stderr

print("Paquet vérifié, fichiers existants préservés, altérations refusées.")

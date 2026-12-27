"""Create and audit the portable Windows x64 distribution from pinned inputs."""

import argparse
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import tempfile
from urllib.parse import urlsplit
import zipfile

ROOT = Path(__file__).resolve().parent.parent
ELECTRON_HASH = "995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3"
PYTHON_HASH = "3c01d7cfc666f746a6f064f60fb2156ab0ec464d3d738ab796371a46a9bb24a2"
PYPDF_VERSION = "6.21.4"
BYTECODE_MODULES = ("agents", "carry", "practice")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def unpack(archive, destination):
    with zipfile.ZipFile(archive) as source:
        for name in source.namelist():
            if not (destination / name).resolve().is_relative_to(destination.resolve()):
                raise ValueError("Unsafe archive entry.")
        source.extractall(destination)


def git(*parameters):
    return subprocess.check_output(["git", *parameters], cwd=ROOT, text=True).strip()


def release_metadata(expected_source, tag):
    source = git("rev-parse", "HEAD")
    if source != expected_source or git("status", "--porcelain"):
        raise ValueError("Packaging requires the exact requested commit in a clean checkout.")
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    if tag and (tag != "studypilot-v" + version or git("rev-parse", f"refs/tags/{tag}^{{}}") != source):
        raise ValueError("Release tag, application version and source commit must agree.")
    metadata = {"version": version, "source": source, "tag": tag}
    auth_url = os.environ.get("STUDYPILOT_NEON_AUTH_URL")
    if auth_url:
        parsed = urlsplit(auth_url)
        if (parsed.scheme != "https" or not (parsed.hostname or "").endswith(".neon.tech")
                or parsed.username or parsed.password or parsed.port or parsed.query or parsed.fragment
                or not re.fullmatch(r"/(?:[^/]+/)?auth/?", parsed.path)):
            raise ValueError("Use a public Neon Auth base URL without credentials.")
        metadata["authUrl"] = auth_url
    return metadata


def install_pypdf(python):
    distribution = importlib.metadata.distribution("pypdf")
    if distribution.version != PYPDF_VERSION:
        raise ValueError(f"Install pypdf=={PYPDF_VERSION} before building the release.")
    site = python / "Lib/site-packages"
    for item in distribution.files or ():
        parts = PurePosixPath(item.as_posix()).parts
        if not parts or parts[0] not in {"pypdf", f"pypdf-{PYPDF_VERSION}.dist-info"}:
            continue
        if ("__pycache__" in parts or item.suffix == ".pyc"
                or item.name in {"direct_url.json", "INSTALLER", "REQUESTED"}):
            continue
        source = Path(distribution.locate_file(item))
        if source.is_file():
            output = site / item
            output.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, output)


def compile_modules(python, service):
    # Use the actual embedded interpreter and omit build paths from code-object metadata.
    subprocess.run([
        str(python / "python.exe"), "-B", "-c",
        "import py_compile, sys; from pathlib import Path\n"
        "for module in sys.argv[1:]:\n"
        "    source = Path(module + '.py')\n"
        "    py_compile.compile(str(source), cfile=module + '.pyc', dfile=source.name, "
        "doraise=True, invalidation_mode=py_compile.PycInvalidationMode.UNCHECKED_HASH)\n"
        "    source.unlink()",
        *BYTECODE_MODULES,
    ], cwd=service, check=True)


def stage_application(target, temp, metadata):
    metadata_file = temp / "build-info.json"
    metadata_file.write_text(json.dumps(metadata), encoding="utf-8")
    app = temp / "app"
    script = ROOT / "desktop/stage-release.mjs"
    subprocess.run(["node", str(script), "stage", str(app), str(metadata_file)], cwd=ROOT, check=True)
    compile_modules(target / "resources/python", app / "local-service")
    archive = target / "resources/app.asar"
    inspected = subprocess.check_output(
        ["node", str(script), "archive", str(app), str(archive)], cwd=ROOT, text=True,
    )
    return json.loads(inspected)["entries"]


def write_archive(target, output, metadata, application_entries):
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED, compresslevel=5) as archive:
        for file in sorted(target.rglob("*")):
            if file.is_file():
                archive.write(file, Path("StudyPilot") / file.relative_to(target))
    files = []
    with zipfile.ZipFile(output) as archive:
        names = set(archive.namelist())
        if len(names) != len(archive.infolist()):
            raise ValueError("Duplicate distribution paths.")
        required = {
            "StudyPilot/StudyPilot.exe", "StudyPilot/resources/app.asar",
            "StudyPilot/resources/python/python.exe", "StudyPilot/resources/python/LICENSE.txt",
            "StudyPilot/LICENSE", "StudyPilot/LICENSES.chromium.html",
            "StudyPilot/resources/python/Lib/site-packages/pypdf/__init__.py",
        }
        if required - names:
            raise ValueError("Missing required distribution paths: " + ", ".join(sorted(required - names)))
        app_prefix = "StudyPilot/resources/app.asar.unpacked/"
        expected_unpacked = {
            app_prefix + member["path"]: member["sha256"]
            for member in application_entries if member["unpacked"]
        }
        if {name for name in names if name.startswith(app_prefix)} != set(expected_unpacked):
            raise ValueError("Unpacked distribution does not match the ASAR index.")
        for entry in archive.infolist():
            filename = PurePosixPath(entry.filename).name.lower()
            if (entry.filename.startswith("StudyPilot/resources/app/")
                    or filename.startswith((".env", "smoke_", "test_"))
                    or filename.endswith((".map", ".pdb", ".sqlite", ".db", ".psd", ".blend"))
                    or filename in {"agents.md", "default_app.asar", "model_eval.py"}):
                raise ValueError(f"Disallowed distribution path: {entry.filename}")
            # Reading every entry validates ZIP CRCs without a separate decompression pass.
            with archive.open(entry) as stream:
                checksum = hashlib.file_digest(stream, "sha256").hexdigest()
            if entry.filename in expected_unpacked and checksum != expected_unpacked[entry.filename]:
                raise ValueError(f"ASAR mismatch: {entry.filename}")
            files.append({"path": entry.filename, "bytes": entry.file_size, "sha256": checksum})
    return {"build": metadata, "archiveEntries": files, "applicationEntries": application_entries}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--electron-zip", required=True, type=Path)
    parser.add_argument("--python-zip", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--source-commit", required=True)
    parser.add_argument("--tag")
    args = parser.parse_args()
    metadata = release_metadata(args.source_commit, args.tag)
    if digest(args.electron_zip) != ELECTRON_HASH:
        raise ValueError("Electron archive checksum mismatch.")
    if digest(args.python_zip) != PYTHON_HASH:
        raise ValueError("Python archive checksum mismatch.")
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not npm:
        raise RuntimeError("Install Node and the pinned dependencies before packaging.")
    subprocess.run([npm, "run", "build:renderer"], cwd=ROOT, check=True)
    if release_metadata(args.source_commit, args.tag) != metadata:
        raise ValueError("Release metadata changed while rebuilding the renderer.")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output.parent) as temporary_directory:
        temp = Path(temporary_directory).resolve()
        target = temp / "StudyPilot"
        target.mkdir()
        unpack(args.electron_zip, target)
        (target / "electron.exe").rename(target / "StudyPilot.exe")
        (target / "resources/default_app.asar").unlink(missing_ok=True)
        python = target / "resources/python"
        python.mkdir()
        unpack(args.python_zip, python)
        pth = next(python.glob("python*._pth"))
        pth.write_text(pth.read_text(encoding="utf-8").rstrip() + "\n../app.asar.unpacked/local-service\nLib/site-packages\n",
                       encoding="utf-8")
        install_pypdf(python)
        entries = stage_application(target, temp, metadata)
        (target / "START-HERE.txt").write_text(
            f"StudyPilot Desktop {metadata['version']}\nSource commit {metadata['source']}\n\n"
            "Extract the entire folder and double-click StudyPilot.exe. This unsigned Windows archive "
            "includes a pinned Python runtime. Exit StudyPilot before updating and extract updates to a "
            "separate folder. Your encrypted local profiles stay in the StudyPilot application-data directory.\n\n"
            "Hosted AI requires a configured StudyPilot gateway. See docs/INFERENCE-API-v1.md in the repository.\n",
            encoding="utf-8",
        )
        pending_zip = temp / args.output.name
        manifest = write_archive(target, pending_zip, metadata, entries)
        checksum = digest(pending_zip)
        manifest["archive"] = {"name": args.output.name, "bytes": pending_zip.stat().st_size, "sha256": checksum}
        manifest["inputs"] = {"electronSha256": ELECTRON_HASH, "pythonSha256": PYTHON_HASH, "pypdf": PYPDF_VERSION}
        pending_manifest = temp / (args.output.name + ".manifest.json")
        pending_manifest.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        pending_checksum = temp / (args.output.name + ".sha256")
        pending_checksum.write_text(f"{checksum}  {args.output.name}\n", encoding="ascii")
        for pending in (pending_zip, pending_manifest, pending_checksum):
            pending.replace(args.output.parent / pending.name)
    print(args.output, args.output.stat().st_size, checksum)


if __name__ == "__main__":
    main()

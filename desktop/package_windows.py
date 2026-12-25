"""Build a portable Windows x64 app from verified upstream archives.
No developer dependencies, local databases, credentials, or user files are copied.
"""
import argparse
import hashlib
import importlib.metadata
import json
import pathlib
import shutil
import tempfile
import zipfile

ROOT=pathlib.Path(__file__).resolve().parent.parent
ELECTRON_HASH="995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3"
PYTHON_HASH="3c01d7cfc666f746a6f064f60fb2156ab0ec464d3d738ab796371a46a9bb24a2"
def unpack(archive,dest):
    with zipfile.ZipFile(archive) as z:
        for name in z.namelist():
            target=(dest/name).resolve()
            if not target.is_relative_to(dest.resolve()):raise ValueError("Unsafe archive")
        z.extractall(dest)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--electron-zip",required=True,type=pathlib.Path)
    ap.add_argument("--python-zip",required=True,type=pathlib.Path)
    ap.add_argument("--output",required=True,type=pathlib.Path)
    args=ap.parse_args()
    if hashlib.sha256(args.electron_zip.read_bytes()).hexdigest()!=ELECTRON_HASH:raise ValueError("Electron archive checksum mismatch")
    if hashlib.sha256(args.python_zip.read_bytes()).hexdigest()!=PYTHON_HASH:raise ValueError("Python archive checksum mismatch")
    if not (ROOT/"desktop/mascot.bundle.js").is_file():raise ValueError("Build renderer first")
    with tempfile.TemporaryDirectory() as temp:
        target=pathlib.Path(temp)/"StudyPilot"
        target.mkdir()
        unpack(args.electron_zip,target)
        (target/"electron.exe").rename(target/"StudyPilot.exe")
        app=target/"resources/app";app.mkdir(parents=True,exist_ok=True)
        for filename in ("package.json","server.py","guide.py","desktop_agent.py","studyfiles.py","sources.py","carry.py","practice.py","agents.py","memory.py","privacy.py"):
            shutil.copy2(ROOT/filename,app/filename)
        shutil.copytree(ROOT/"web",app/"web")
        (app/"desktop").mkdir();(app/"hosted").mkdir()
        for filename in ("main.cjs","preload.cjs","workspace.cjs","privacy.cjs","catalog.cjs","catalog.json","AGENTS.md","index.html","style.css","renderer.js","mascot.js","mascot.bundle.js","dialogue.json","dialogue.bundle.js","student.html","student.css","student-theme.css","student-shell.bundle.js","student-shell.bundle.css","student-ui.js","student.cjs","student-preload.cjs","profiles.cjs","learning.cjs","conversation.cjs","studypilot.svg","geist-sans.woff2","geist-mono.woff2","geist-license.txt"):
            shutil.copy2(ROOT/"desktop"/filename,app/"desktop"/filename)
        shutil.copy2(ROOT/"desktop/studypilot.png",app/"desktop/studypilot.png")
        shutil.copytree(ROOT/"desktop/intro",app/"desktop/intro")
        shutil.copy2(ROOT/"webchat/src/react-bits/LICENSE.md",app/"LICENSE-react-bits.md")
        for filename in ("adaptive.cjs","curriculum-approval.cjs","gateway-client.cjs"):
            shutil.copy2(ROOT/"desktop"/filename,app/"desktop"/filename)
        shutil.copy2(ROOT/"hosted/allocate.cjs",app/"hosted/allocate.cjs")
        for dep in ("three","esbuild"):
            lic=ROOT/"node_modules"/dep/"LICENSE"
            if lic.exists():shutil.copy2(lic,app/("LICENSE-"+dep+".txt"))
        py=target/"resources/python";py.mkdir();unpack(args.python_zip,py)
        pth=next(py.glob("python*._pth"))
        pth.write_text(pth.read_text(encoding="utf-8").rstrip()+"\n../app\nLib/site-packages\n",encoding="utf-8")
        site=py/"Lib/site-packages";site.mkdir(parents=True)
        try:
            d=importlib.metadata.distribution("pypdf")
            for item in d.files or []:
                if str(item).startswith(("pypdf/","pypdf-")) and "__pycache__" not in str(item):
                    source=pathlib.Path(d.locate_file(item))
                    if source.is_file():
                        out=site/item;out.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,out)
        except importlib.metadata.PackageNotFoundError:
            raise RuntimeError("Install the pinned pypdf dependency before packaging.")
        version=json.loads((ROOT/"package.json").read_text(encoding="utf-8"))["version"]
        (target/"START-HERE.txt").write_text(
            f"StudyPilot Desktop {version}\n\n"
            "Extract the entire folder and double-click StudyPilot.exe. The portable package is unsigned.\n\n"
            "Create or unlock a local profile to plan a course, ask Pip for lesson help, and keep your progress on this device. "
            "Online help is optional and asks you to review what you share. No model weights are installed.\n",encoding="utf-8")
        args.output.parent.mkdir(parents=True,exist_ok=True)
        with zipfile.ZipFile(args.output,"w",zipfile.ZIP_DEFLATED,compresslevel=5) as z:
            for file in sorted(target.rglob("*")):
                if file.is_file():z.write(file, pathlib.Path("StudyPilot")/file.relative_to(target))
        with zipfile.ZipFile(args.output) as z:
            assert z.testzip() is None
            names=set(z.namelist())
            assert "StudyPilot/StudyPilot.exe" in names and "StudyPilot/resources/python/python.exe" in names and "StudyPilot/resources/app/desktop/mascot.bundle.js" in names
            assert not any(x.endswith((".sqlite",".db",".env")) for x in names)
    print(args.output,args.output.stat().st_size,hashlib.sha256(args.output.read_bytes()).hexdigest())
if __name__=="__main__":main()

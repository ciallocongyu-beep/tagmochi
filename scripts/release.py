"""Build an unsigned Windows x64 release from a clean checkout. No publishing."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
VERSION = re.search(r'const version = "([^"]+)"', (ROOT / "main.go").read_text(encoding="utf-8")).group(1)
RESOURCE = "icon_windows_amd64.syso"


def run(*cmd, folder=ROOT):
    subprocess.run(cmd, cwd=folder, check=True, env={**os.environ, "CGO_ENABLED": "0"})


def build(out, rsrc):
    out.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "src"
        src.mkdir()
        for file in [*ROOT.glob("*.go"), ROOT / "go.mod", ROOT / "go.sum"]:
            shutil.copyfile(file, src / file.name)
        for name in ("ui", "testdata", "docs"):
            shutil.copytree(ROOT / name, src / name)
        run(*rsrc, "-arch", "amd64", "-ico", "ui/tagmochi.ico", "-o", RESOURCE, folder=src)
        args = ["go", "build", "-trimpath", "-buildvcs=false", "-mod=readonly", "-ldflags"]
        for name, flags in (("TagMochi.exe", "-s -w -H windowsgui -X main.desktop=1"),
                            ("tagmochi-cli.exe", "-s -w")):
            run(*args, flags, "-o", str(out / name), ".", folder=src)
    run(str(out / "tagmochi-cli.exe"), "--demo")
    prefix = f"TagMochi-{VERSION}"
    bundle = out / f"{prefix}-Windows-x64.zip"
    files = [out / "TagMochi.exe", out / "tagmochi-cli.exe", ROOT / "LICENSE", ROOT / "NOTICE.md",
             ROOT / "GO-LICENSE.txt", ROOT / "examples/projects.csv", ROOT / "examples/compose.yaml", ROOT / "docs/START.md",
             *sorted((ROOT / "docs").glob("guide.*.md")), *sorted((ROOT / "licenses").glob("*"))]
    with zipfile.ZipFile(bundle, "w") as package:
        for file in files:
            relative = file.name if file.parent == out else file.relative_to(ROOT).as_posix()
            data = file.read_bytes()
            if file.suffix in {".md", ".csv"}:
                data = data.replace(b"\r\n", b"\n")
            info = zipfile.ZipInfo(f"{prefix}/{relative}")
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (0o755 if file.suffix == ".exe" else 0o644) << 16
            package.writestr(info, data)
    with (out / "SHA256SUMS.txt").open("w", encoding="ascii", newline="\n") as handle:
        for file in (bundle, *files[:2]):
            handle.write(f"{hashlib.sha256(file.read_bytes()).hexdigest()}  {file.name}\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", default=f"v{VERSION}")
    parser.add_argument("--rsrc", help="Existing rsrc executable for an offline build")
    parser.add_argument("--out", type=Path, default=ROOT / "dist")
    options = parser.parse_args()
    if options.tag != f"v{VERSION}":
        raise SystemExit(f"Tag must match main.go (v{VERSION})")
    if os.name != "nt" or subprocess.check_output(["go", "env", "GOARCH"]).strip() != b"amd64":
        raise SystemExit("Build the desktop package on Windows amd64.")
    generator = ([str(Path(options.rsrc).resolve())] if options.rsrc else
                 ["go", "run", "github.com/akavel/rsrc@v0.10.2"])
    build(options.out.resolve(), generator)
